// ─── 캐릭터 전체 설명 조립 (biometric + styling 단순 결합) ───────────────────
/**
 * 배리언트 없는 일반 씬/캐릭터 시트용.
 * biometric_description + styling_description을 결합하여 완전한 캐릭터 묘사를 반환.
 * 구형 데이터(description 단일 필드)가 있으면 폴백으로 사용.
 */
export function getFullDescription(char) {
  const bio     = (char.biometric_description_en || '').trim()
  const styling = (char.styling_description_en   || '').trim()
  if (bio || styling) return [bio, styling].filter(Boolean).join(' ')
  // v1.3.0 이전 구형 데이터 폴백 (단일 description 필드)
  return (char.description || '').trim()
}

// ─── 배리언트 계층적 덮어쓰기 (Cascading Override) ──────────────────────────
/**
 * 3단 계층 구조로 배리언트를 병합.
 *
 * [BIOMETRIC IDENTITY]: 불변 생체 특성 앵커 (절대 변경 불가)
 * [BASE STYLING]:       기본 스타일링 (배리언트가 언급하지 않은 요소의 폴백)
 * [VARIANT OVERRIDE]:   이번 배리언트의 변경분 (부분 또는 전체)
 * [CRITICAL MERGE RULE]: 배리언트가 명시한 요소만 교체, 나머지는 BASE STYLING 유지.
 *                         참조 이미지의 의상·헤어는 텍스트 지시보다 낮은 우선순위.
 *
 * 엣지케이스 처리:
 * - 부분 변경 (선글라스 추가): BASE STYLING 의상·헤어 유지
 * - 전체 교체 (가디건→드레스): 드레스만 교체, 헤어는 BASE STYLING 유지
 * - 명시적 삭발: VARIANT OVERRIDE가 명시 → BASE STYLING 헤어 완전 교체
 * - 참조 이미지 의상 지배 방지: CRITICAL MERGE RULE에 명시적 무시 지시 포함
 */
export function buildVariantMergeBlock(biometricDescription, baseStylingDescription, variantDescription) {
  return [
    `[BIOMETRIC IDENTITY]: ${biometricDescription}`,
    `[BASE STYLING]: ${baseStylingDescription}`,
    `[VARIANT OVERRIDE]: ${variantDescription}`,
    `[CRITICAL MERGE RULE]: The [VARIANT OVERRIDE] is a partial update. Apply it strictly for elements it explicitly mentions. [PRESERVATION RULE]: For any styling element (hair color, hairstyle, clothing item, accessory, makeup, body condition) NOT explicitly mentioned in the [VARIANT OVERRIDE], you MUST fallback to and retain the corresponding description from [BASE STYLING]. Silence in the [VARIANT OVERRIDE] means "keep as-is from BASE STYLING" — NOT "remove" or "leave undefined". Never render the character without clothing or hair unless the [VARIANT OVERRIDE] explicitly instructs complete removal. The [BIOMETRIC IDENTITY] is absolute and immutable regardless of any override. If a character reference image is provided, it governs art style only — clothing and hair in the reference image are IGNORED in favor of the text descriptions above.`,
  ].join('\n')
}

/**
 * 씬 내 variant_assignments를 참조하여 캐릭터 설명을 조회.
 * - 배리언트 없음: biometric + styling 단순 결합 (getFullDescription)
 * - 배리언트 있음: 3단 계층 Cascading Override (buildVariantMergeBlock)
 * scene이 null이거나 배리언트 미지정이면 getFullDescription 반환.
 */
export function resolveCharacterForPrompt(char, scene) {
  const assignments = (scene && scene.variant_assignments) || {}
  const variantId = assignments[char.id] || assignments[char.name]
  if (!variantId) return getFullDescription(char)
  const variant = (char.variants || []).find(v => v.variant_id === variantId)
  if (!variant || !variant.description_en) return getFullDescription(char)
  return buildVariantMergeBlock(
    char.biometric_description_en || char.description || '',
    char.styling_description_en   || '',
    variant.description_en,
  )
}

// ─── SceneRenderingSchema → 이미지 프롬프트 조립기 ────────────────────────────

const SHOT_SIZE_LABELS = {
  extreme_close_up:  'Extreme close-up shot',
  close_up:          'Close-up shot',
  medium_shot:       'Medium shot',
  full_shot:         'Full shot',
  establishing_shot: 'Establishing shot',
}

const CAMERA_ANGLE_LABELS = {
  eye_level:           'eye level',
  high_angle:          'high angle',
  low_angle:           'low angle',
  over_the_shoulder:   'over-the-shoulder',
  first_person_pov:    'first-person POV',
}

/**
 * physical_interactions 항목 하나를 문법적으로 완전한 영어 문장으로 직조.
 * e.g. "A young woman, both hands gripping a folded letter, moving rapidly away from
 *       camera along the Z-axis toward her sister."
 */
function weaveInteractionSentence(item) {
  if (!item || !item.subject_id) return null

  const subject = item.subject_id === 'unspecified_human'
    ? 'An unspecified person (implied by scene context)'
    : item.subject_id

  const clauses = [subject]

  // 물리적 접촉 상태 (쉼표 종속절)
  if (item.contact_points) clauses.push(item.contact_points)

  // 상호작용 대상 (전치사구)
  if (item.target_id && item.target_id !== 'none') {
    const connector = item.contact_points ? 'directed toward' : 'interacting with'
    clauses.push(`${connector} ${item.target_id}`)
  }

  // 공간 벡터 (마지막 이동/시선 방향 — 항상 포함)
  if (item.spatial_vector) clauses.push(item.spatial_vector)

  return clauses.join(', ') + '.'
}

/**
 * SceneRenderingSchema 기반 결정론적 프롬프트 조립기.
 * camera_directive를 최우선 접두사로 배치하고, physical_interactions를 문장으로 직조.
 *
 * - camera_directive 없으면 기존 visualPromptSeed 폴백
 * - 두 경로 모두 없으면 null 반환
 *
 * @param {object} scene  — scene 상태 객체 (camera_directive, physical_interactions, visualPromptSeed 포함)
 * @returns {string|null} — "Scene Description" 블록 전체 문자열
 */
export function buildFinalImagePrompt(scene) {
  const cd = scene.camera_directive
  const pi = Array.isArray(scene.physical_interactions) ? scene.physical_interactions : []

  // ── 폴백: 신규 스키마 없는 구형 씬 ─────────────────────────────────────────
  if (!cd) {
    return scene.visualPromptSeed
      ? `Scene Description: ${scene.visualPromptSeed}`
      : null
  }

  // ── [CAMERA] 블록 ────────────────────────────────────────────────────────
  const shotLabel  = SHOT_SIZE_LABELS[cd.shot_size]   || cd.shot_size   || 'Medium shot'
  const angleLabel = CAMERA_ANGLE_LABELS[cd.camera_angle] || cd.camera_angle || 'eye level'

  const focusPart = cd.focus_target_id
    ? `, focused on: ${cd.focus_target_id}${cd.focus_target_type ? ` [${cd.focus_target_type}]` : ''}`
    : ''

  const cameraLine = `[CAMERA] ${shotLabel}, ${angleLabel}${focusPart}.`
  const depthLine  = cd.optical_depth
    ? `Optical depth — ${cd.optical_depth}.`
    : null

  const cameraBlock = [cameraLine, depthLine].filter(Boolean).join(' ')

  // ── [PHYSICAL STAGING] 블록 ──────────────────────────────────────────────
  const sentences = pi.map(weaveInteractionSentence).filter(Boolean)
  const stagingBlock = sentences.length > 0
    ? `[PHYSICAL STAGING]\n${sentences.join('\n')}`
    : null

  // ── 보조 seed (구형 subject/action/lighting/mood — 맥락 참조용) ─────────────
  const seedBlock = scene.visualPromptSeed
    ? `Scene context: ${scene.visualPromptSeed}`
    : null

  // ── 조립 ─────────────────────────────────────────────────────────────────
  return [cameraBlock, stagingBlock, seedBlock].filter(Boolean).join('\n\n')
}

// ─── Issue 1: Prop Visual Content Identity Lock ───────────────────────────────
/**
 * 씬에 등장하는 소품 중 visual_content가 설정된 것들의 내용물을 고정 주입.
 * 씬 레벨 override(prop_visual_content_overrides)가 기본값보다 우선.
 *
 * visual_content가 빈 문자열인 소품은 포함하지 않음:
 * → AI가 내용물을 임의로 추측하지 않도록 프롬프트에서 침묵 처리
 *   (Visual Content Fallback: 빈 문자열 = "외형만 묘사, 내용물 추측 금지")
 */
export function buildPropVisualContentBlock(scene, projectData) {
  const allProps    = projectData?.props || []
  const propsInScene = scene.props_in_scene || []
  const overrides   = scene.prop_visual_content_overrides || {}

  const lines = propsInScene
    .map(pid => allProps.find(p => p.prop_id === pid))
    .filter(Boolean)
    .map(p => {
      const content = (overrides[p.prop_id] || p.visual_content || '').trim()
      if (!content) return null
      return `- ${p.name}: The content/image displayed on or within this prop is FIXED as: "${content}". Do NOT alter, reinterpret, or substitute this content regardless of scene context.`
    })
    .filter(Boolean)

  if (lines.length === 0) return null
  return `[PROP VISUAL CONTENT — IDENTITY LOCK]\n${lines.join('\n')}`
}

// ─── Issue 2: Prop Face Visibility (Physics Constraint) ───────────────────────
/**
 * physical_interactions의 prop_face 값을 기반으로 소품 면 가시성 제약을 주입.
 * target_id가 props 목록에 매칭되는 경우에만 제약 생성.
 * prop_face가 빈 문자열이거나 target_id가 소품이 아니면 무시.
 */
const PROP_FACE_RULES = {
  toward_camera:       (label) => `CRITICAL: The FRONT face of "${label}" is directly facing the camera. Its contents and design are clearly and fully visible.`,
  away_from_camera:    (label) => `CRITICAL: Only the physical blank BACK surface of "${label}" is visible to the camera. The front contents are completely hidden — do NOT render or hint at any front-face imagery.`,
  on_surface_face_up:  (label) => `"${label}" is lying flat, face-up on a surface. Its front contents are visible from above.`,
  on_surface_face_down:(label) => `"${label}" is lying face-down. Only its blank back is visible.`,
  edge_on:             (label) => `"${label}" is seen edge-on. Only the edge/thickness is visible — neither front nor back contents are shown.`,
}

export function buildPropFaceVisibilityBlock(scene, projectData) {
  const allProps = projectData?.props || []
  const pi = Array.isArray(scene.physical_interactions) ? scene.physical_interactions : []

  const lines = pi
    .filter(item => item.prop_face && item.target_id && item.target_id !== 'none')
    .map(item => {
      const rule = PROP_FACE_RULES[item.prop_face]
      if (!rule) return null
      const prop = allProps.find(p =>
        p.prop_id === item.target_id ||
        p.name.toLowerCase() === item.target_id.toLowerCase()
      )
      if (!prop) return null // 소품 목록에 없는 target_id → 적용 안 함
      return rule(prop.name)
    })
    .filter(Boolean)

  if (lines.length === 0) return null
  return `[PROP FACE VISIBILITY — PHYSICS CONSTRAINT]\n${lines.join('\n')}`
}

export function buildPaletteAnchors(projectData) {
  const palette = (projectData.customPalette || []).filter(Boolean)
  if (projectData.style !== 'custom' || palette.length === 0) return null

  return `PALETTE ANCHORS:
- Keep the scene color relationships anchored to these dominant palette colors from the primary custom reference image: ${palette.join(', ')}.
- Use them as overall palette guidance for dominant hues, saturation balance, accent colors, and mood.
- Do NOT force every color equally into the frame, but keep the final image clearly compatible with this palette family.`
}

export const BLOCK_INSERT_SENTINEL = '__BLOCK_INSERT__'

export function insertPromptBlocks(basePrompt, blocks) {
  const filteredBlocks = (blocks || []).filter(Boolean)

  // 센티넬 마커가 있으면 정확한 위치에 주입 (regex 취약점 완전 제거)
  if (basePrompt.includes(BLOCK_INSERT_SENTINEL)) {
    if (filteredBlocks.length === 0) {
      return basePrompt.replace(`\n\n${BLOCK_INSERT_SENTINEL}`, '')
    }
    return basePrompt.replace(BLOCK_INSERT_SENTINEL, filteredBlocks.join('\n\n'))
  }

  // 센티넬 없는 구형 프롬프트(scene.prompt 저장본) 폴백: 끝에 추가
  if (filteredBlocks.length === 0) return basePrompt
  return `${basePrompt}\n\n${filteredBlocks.join('\n\n')}`
}

export function composeApiPrompt(basePrompt, newCharBlock, internalBlocks) {
  const blockRegex = /\n\nCHARACTER (?:CONSISTENCY REQUIREMENTS|INTERACTION):[\s\S]*?(?=\n\n[^\n]|\n*$)/
  let nextPrompt = basePrompt

  if (newCharBlock) {
    if (blockRegex.test(nextPrompt)) {
      nextPrompt = nextPrompt.replace(blockRegex, `\n\n${newCharBlock}`)
    } else {
      nextPrompt = insertPromptBlocks(nextPrompt, [newCharBlock])
    }
  } else {
    nextPrompt = nextPrompt.replace(blockRegex, '')
  }

  return insertPromptBlocks(nextPrompt, internalBlocks)
}

// ─── Camera Override System (Multi-Plane Conflict Resolution) ─────────────────
/**
 * 문제: camera_directive가 close-up/ECU를 지시하는데 scene description에
 *       전경(foreground) + 원경(background) 독립 피사체가 동시에 존재하면
 *       AI가 좁은 화각 안에 두 공간을 억지로 우겨넣어 공간 붕괴가 발생함.
 *
 * 해결: multi-plane 씬이 감지되면 narrow shot을 deep-focus wide-angle shot으로
 *       강제 교체. shot label만 교체하고 angle/focus/optical_depth는 보존.
 *
 * 제외:
 * - first_person_pov: 배경 피사체 포함이 의도적 선택이므로 override 금지
 * - medium_shot 이상: 충분히 넓은 화각이므로 개입 불필요
 * - camera_directive 없는 구형 씬: [CAMERA] 블록 자체가 없어 무해
 */

const OVERRIDE_ELIGIBLE_SHOTS = new Set(['extreme_close_up', 'close_up'])

const SHOT_LABEL_OVERRIDE_MAP = {
  'Extreme close-up shot': 'Deep focus wide-angle shot',
  'Close-up shot':         'Deep focus wide-angle shot',
}

/**
 * Multi-plane 씬 감지: 전경과 원경에 독립 피사체가 동시에 존재하는지 판별.
 * 3개 경로 교차 확인:
 *   1. backgroundPresence — AI가 컨텍스트 리프레시 중 명시적으로 채운 배경 피사체 정보 (가장 신뢰)
 *   2. visualPromptSeed   — 공간 깊이 분리를 암시하는 키워드
 *   3. physical_interactions.spatial_vector — 피사체 간 전/후경 분리 벡터
 */
function detectMultiPlaneScene(scene) {
  // 1순위: backgroundPresence에 내용이 있으면 원경 독립 피사체 존재 확정
  if (scene.backgroundPresence && scene.backgroundPresence.trim()) return true

  // 2순위: seed에서 배경 피사체 키워드 (단순 setting 배경 제외, 독립 피사체 한정)
  const seed = (scene.visualPromptSeed || '').toLowerCase()
  if (/\b(in the (far )?background|approaching from|in the distance|from (the )?distance)\b/.test(seed)) return true

  // 3순위: physical_interactions의 깊이 분리 벡터
  const piVectors = (Array.isArray(scene.physical_interactions) ? scene.physical_interactions : [])
    .map(item => item.spatial_vector || '')
    .join(' ')
    .toLowerCase()
  if (/\b(from the background|from (the )?distance|toward (the )?foreground|moving away from camera)\b/.test(piVectors)) return true

  return false
}

/**
 * 배경 피사체 타입 판별: named_character vs atmospheric
 *
 * Branch A (named_character): scene.characters에 포함된 인물이 배경에 등장.
 *   → 좁은 화각을 넓혀야 스토리 포인트(인물 관계)를 보존할 수 있음.
 *
 * Branch B (atmospheric): 군중·사물·분위기적 배경.
 *   → 화각 유지 + shallow DoF로 전경 인물 집중.
 */
function detectBackgroundSubjectType(scene) {
  const bgVectorRE = /\b(from the background|from (the )?distance|toward (the )?foreground|moving away from camera)\b/i
  const pi = Array.isArray(scene.physical_interactions) ? scene.physical_interactions : []

  // physical_interactions에서 named character(unspecified_human 제외)가 배경 벡터를 가지면 → Branch A
  const hasNamedInBackground = pi.some(item =>
    item.subject_id &&
    item.subject_id !== 'unspecified_human' &&
    bgVectorRE.test(item.spatial_vector || '')
  )
  if (hasNamedInBackground) return 'named_character'

  // backgroundPresence가 enum 외 자유 텍스트이고 scene.characters 이름을 포함하면 → Branch A
  const bp = (scene.backgroundPresence || '').trim()
  const anonymousEnumValues = new Set(['none', 'anonymous_sparse', 'occupied_room', 'anonymous_group', 'crowd'])
  if (bp && !anonymousEnumValues.has(bp.toLowerCase())) {
    const sceneCharNames = scene.characters || []
    if (sceneCharNames.some(name => bp.toLowerCase().includes(name.toLowerCase()))) {
      return 'named_character'
    }
  }

  return 'atmospheric'
}

/**
 * API 전송 직전의 조립된 프롬프트에 camera override를 적용.
 * scene.camera_directive 원본 데이터는 변경하지 않음 (저장본 보존).
 *
 * Branch A (named_character in background):
 *   close-up → Deep focus wide-angle shot (스토리 포인트 보존)
 *
 * Branch B (atmospheric background):
 *   화각 유지 + [DEPTH OF FIELD] shallow DoF 블록 주입
 */
export function applyCameraOverride(prompt, scene) {
  const cd = scene.camera_directive
  if (!cd) return prompt                                    // 구형 씬 — 패스
  if (cd.camera_angle === 'first_person_pov') return prompt // POV — 패스
  if (!OVERRIDE_ELIGIBLE_SHOTS.has(cd.shot_size)) return prompt // 이미 넓은 화각 — 패스
  if (!detectMultiPlaneScene(scene)) return prompt          // single-plane — 패스

  const subjectType = detectBackgroundSubjectType(scene)

  if (subjectType === 'named_character') {
    // Branch A: 배경 인물이 named character → 화각 확대로 스토리 포인트 보존
    let result = prompt
    for (const [from, to] of Object.entries(SHOT_LABEL_OVERRIDE_MAP)) {
      if (result.includes(`[CAMERA] ${from}`)) {
        result = result.replace(`[CAMERA] ${from}`, `[CAMERA] ${to}`)
        console.log(`[CameraOverride] Branch A: "${from}" → "${to}" | scene: ${scene.id?.slice(-6) || '?'}`)
        break
      }
    }
    return result
  }

  // Branch B: 분위기적 배경 → 화각 유지 + shallow DoF 주입
  const dofBlock = `[DEPTH OF FIELD] Shallow depth of field — foreground subject in razor-sharp focus, background deliberately blurred with smooth bokeh. Background presence serves as atmospheric context only and must not compete with the foreground subject for visual clarity.`
  console.log(`[CameraOverride] Branch B: shallow DoF injected | scene: ${scene.id?.slice(-6) || '?'}`)
  return `${prompt}\n\n${dofBlock}`
}

// ─── Controlled Text Rendering ────────────────────────────────────────────────
/**
 * 텍스트가 쓰여 있는 소품(편지, 문서, 두루마리 등)을 클로즈업할 때
 * AI가 무작위 문자를 생성하는 것을 방지.
 * - UI 없이도 TEXT_BEARING_RE로 소품명을 자동 감지해 발동
 * - prop_text_anchors 값이 있으면 지정 단어만 렌더링
 * - 없으면 "판독 불가 필기체" 폴백으로 환각 차단
 *
 * 활성 조건:
 *   - camera_directive.shot_size가 close_up 또는 extreme_close_up
 *   - 소품 이름 또는 영문 설명이 TEXT_BEARING_RE 키워드에 매칭
 */
export const TEXT_BEARING_RE = /\b(letter|letters|document|documents|book|books|scroll|scrolls|note|notes|notebook|notebooks|paper|papers|parchment|papyrus|manuscript|manuscripts|sign|signs|poster|posters|newspaper|newspapers|magazine|magazines|page|pages|tablet|tablets|screen|screens|bible|torah|scripture|scriptures|epistle|epistles|proclamation|proclamations|decree|decrees)\b/i

export function buildTextAnchorBlock(scene, projectData) {
  const cd = scene.camera_directive
  if (!cd) return null

  const eligibleShots = new Set(['close_up', 'extreme_close_up'])
  if (!eligibleShots.has(cd.shot_size)) return null

  const allProps = (projectData?.props || [])
  const propsInScene = scene.props_in_scene || []
  const propTextAnchors = scene.prop_text_anchors || {}

  // prop_orientations 제거 — 모든 소품을 front로 간주하고 TEXT_BEARING_RE 매칭만 체크
  const textProps = propsInScene
    .map(pid => allProps.find(p => p.prop_id === pid))
    .filter(Boolean)
    .filter(p => TEXT_BEARING_RE.test(p.name) || TEXT_BEARING_RE.test(p.description_en || ''))

  if (textProps.length === 0) return null

  const lines = textProps.map(p => {
    const anchor = (propTextAnchors[p.prop_id] || '').trim()
    if (anchor) {
      return [
        `- ${p.name}: Render ONLY these words in a single short line: "${anchor}". Use period-appropriate handwriting or letterform style matching the scene era. NO other words, no decorative borders or frames around the text area, no additional lines of text.`,
        `  SURFACE FOCUS: The "${anchor}" text zone is rendered with razor-sharp optical precision. All adjacent written areas on the same surface — margins, surrounding lines, other text — are rendered with extreme shallow depth-of-field blur on the surface plane, appearing as illegible smudges. This is a lens macro effect localized to the paper/surface itself, independent of scene depth.`,
      ].join('\n')
    }
    return `- ${p.name}: Any visible text on this surface must be rendered as intentionally illegible period-appropriate script. Use plausible cursive or letterform shapes without forming readable words or sentences. Maximum 1-2 short lines. No modern printed fonts.`
  })

  return `[TEXT ANCHOR — CONTROLLED RENDERING]\nRules below override [CRITICAL RULE - NO TEXT] for the listed text-bearing props only:\n${lines.join('\n')}`
}

// ─── Prop Face Sanitizer ──────────────────────────────────────────────────────
/**
 * physical_interactions에서 prop_face가 소품이 아닌 대상에 잘못 할당된 경우 정제.
 *
 * 검증 방법: target_id가 projectData.props의 name 또는 prop_id와 매칭되지 않으면
 * prop_face를 빈 문자열로 초기화.
 * (prop_id 접두사 `prop_` 검사는 target_id가 name 형식이므로 사용 불가)
 */
export function sanitizePhysicalInteractions(physicalInteractions, projectData) {
  if (!Array.isArray(physicalInteractions)) return []
  const allProps = projectData?.props || []
  return physicalInteractions.map(pi => {
    if (!pi.prop_face) return pi
    const targetIsProp = allProps.some(p =>
      p.prop_id === pi.target_id ||
      p.name.toLowerCase() === (pi.target_id || '').toLowerCase()
    )
    if (!targetIsProp) return { ...pi, prop_face: '' }
    return pi
  })
}

// ─── Confirm-Stage Structural Checker ────────────────────────────────────────
/**
 * Step4 → Step5 전환 직전에 프로젝트 구조를 검사하고 경고 메시지 배열을 반환.
 * 데이터를 변경하지 않으며 렌더링을 차단하지도 않음.
 * 반환된 배열이 비어있으면 정상.
 *
 * 경고 항목 (4개 — 사용자가 실제 수정 가능한 항목만):
 * 1. 캐릭터 시트도 없고 설명 텍스트도 모두 비어있는 캐릭터
 * 2. variant_assignments가 존재하지 않는 variantId를 가리킴
 * 3. variant_assignments의 charKey가 characters에 없음
 * 4. prop_visual_content_overrides의 key가 props에 없음
 *
 * 제외된 항목 및 이유:
 * - scene.characters → characters 불일치: 관계형 호칭(언니/셀라 등)으로 인한 오판 경고 과다.
 *   aliases 없이는 구조적으로 해결 불가 — 별도 아키텍처 이슈로 분리.
 * - prop_face 잘못 할당: validateProjectData()가 render-time에 자동 sanitize.
 * - 씬에서 참조하는 소품 ID 불일치: 동일 이유로 제외.
 */
export function validateDataStructure(projectData) {
  if (!projectData || typeof projectData !== 'object') return []

  const warnings = []
  const characters = projectData.characters || []
  const props      = projectData.props      || []
  const scenes     = projectData.scenes     || []

  const propIdSet = new Set(props.map(p => p.prop_id))

  // 1. 캐릭터 시트도 없고 설명도 모두 비어있는 캐릭터
  characters.forEach(c => {
    const hasSheet = !!c.combinedSheet
    const hasDesc  = (c.biometric_description_en || c.styling_description_en || c.description || '').trim()
    if (!hasSheet && !hasDesc) {
      warnings.push(`"${c.name}"의 외형 정보가 비어 있어요. 인물관리에서 설명을 보완하거나 캐릭터 시트를 먼저 만들어 주세요.`)
    }
  })

  scenes.forEach(s => {
    const sceneLabel = s.scene_id || s.id || s.title || '(씬)'
    const assignments = s.variant_assignments || {}

    Object.entries(assignments).forEach(([charKey, variantId]) => {
      const char = characters.find(c => c.id === charKey || c.name === charKey)

      // 3. charKey 자체가 characters에 없음
      if (!char) {
        warnings.push(`${sceneLabel} 장면에서 설정된 인물 "${charKey}"을 찾을 수 없어요. 인물관리에서 이름이 바뀌거나 삭제된 건 아닌지 확인해 주세요.`)
        return
      }

      // 2. variantId가 해당 캐릭터의 variants에 없음
      const found = (char.variants || []).some(v => v.variant_id === variantId)
      if (!found) {
        warnings.push(`${sceneLabel} 장면에서 "${char.name}"에게 적용하려는 의상/상태 설정을 찾을 수 없어요. 인물관리에서 배리언트 목록을 확인해 주세요.`)
      }
    })

    // 4. prop_visual_content_overrides의 key가 props에 없음
    const overrides = s.prop_visual_content_overrides || {}
    Object.keys(overrides).forEach(pid => {
      if (!propIdSet.has(pid)) {
        warnings.push(`${sceneLabel} 장면의 소품 내용 설정 중 연결되지 않은 항목이 있어요. 소품 이름이 변경됐거나 삭제된 건 아닌지 확인해 주세요.`)
      }
    })
  })

  return warnings
}

// ─── Project Data Validator (Render-time Sanitizer) ──────────────────────────
/**
 * 렌더링 직전에 프로젝트 데이터의 구조적 무결성을 검증.
 * 마이그레이션 미완료나 AI 출력 오류로 발생할 수 있는 결함을 사전에 정제.
 *
 * 검증 항목:
 * 1. character.biometric_description_en 누락 시 구형 description에서 이관
 * 2. prop_face가 소품이 아닌 대상에 할당된 경우 빈 문자열로 초기화
 * 3. prop.visual_content 누락 시 빈 문자열로 초기화
 * 4. scene.prop_visual_content_overrides 누락 시 빈 객체로 초기화
 */
export function validateProjectData(projectData) {
  if (!projectData || typeof projectData !== 'object') return projectData

  const characters = (projectData.characters || []).map(c => ({
    ...c,
    // biometric 없으면 구형 description 이관, 그것도 없으면 빈 문자열
    biometric_description_en: c.biometric_description_en || c.description || '',
    styling_description_en:   c.styling_description_en   || '',
  }))

  const props = (projectData.props || []).map(p => ({
    ...p,
    visual_content: p.visual_content ?? '',
  }))

  const scenes = (projectData.scenes || []).map(s => ({
    ...s,
    prop_visual_content_overrides: (s.prop_visual_content_overrides && typeof s.prop_visual_content_overrides === 'object')
      ? s.prop_visual_content_overrides
      : {},
    physical_interactions: sanitizePhysicalInteractions(s.physical_interactions, { props }),
  }))

  return { ...projectData, characters, props, scenes }
}
