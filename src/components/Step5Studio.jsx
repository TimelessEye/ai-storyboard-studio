import { useState, useEffect, useRef, useCallback } from 'react'
import JSZip from 'jszip'
import { generateImage, generateText, generateStructuredText, STYLE_PROMPTS_FULL, SCENE_DESCRIPTION_REFRESH_SCHEMA } from '../utils/gemini'
import { buildPaletteAnchors, composeApiPrompt, buildFinalImagePrompt, resolveCharacterForPrompt, BLOCK_INSERT_SENTINEL, applyCameraOverride, buildTextAnchorBlock, TEXT_BEARING_RE, buildPropVisualContentBlock, buildPropFaceVisibilityBlock, validateProjectData } from '../utils/step5PromptComposer'
import CharacterManageModal from './CharacterManageModal'

function repairJson(str) {
  let result = ''
  let inString = false
  let escaped = false

  for (let i = 0; i < str.length; i += 1) {
    const c = str[i]
    if (escaped) { result += c; escaped = false; continue }
    if (c === '\\') { result += c; escaped = true; continue }
    if (c === '"') { inString = !inString; result += c; continue }
    if (inString) {
      if (c === '\n') { result += '\\n'; continue }
      if (c === '\r') { result += '\\r'; continue }
      if (c === '\t') { result += '\\t'; continue }
    }
    result += c
  }

  // Remove trailing commas before closing braces/brackets.
  result = result.replace(/,\s*([}\]])/g, '$1')

  // Repair missing commas between adjacent array/object/string elements.
  result = result
    .replace(/([}\]])\s*(?=[{[])/g, '$1, ')
    .replace(/([}\]"])\s*(?=")/g, '$1, ')
    .replace(/(")\s*(?=[-0-9[{])/g, '$1, ')
    .replace(/(\btrue\b|\bfalse\b|\bnull\b|\d)\s*(?=[{["-]|\btrue\b|\bfalse\b|\bnull\b|\d)/g, '$1, ')

  return result
}

function extractLikelyJsonBlock(str) {
  const start = str.indexOf('{')
  const end = str.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) return str
  return str.slice(start, end + 1)
}

function tryParseWithSeparatorRepair(str, maxAttempts = 8) {
  let current = str

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return JSON.parse(current)
    } catch (error) {
      const message = String(error?.message || '')
      const match = message.match(/position (\d+)/i)
      const pos = match ? Number(match[1]) : -1

      if (pos < 0) throw error

      if (/Expected ',' or '\]' after array element/i.test(message) || /Expected ',' or '}' after property value/i.test(message)) {
        let left = pos - 1
        while (left >= 0 && /\s/.test(current[left])) left -= 1
        let right = pos
        while (right < current.length && /\s/.test(current[right])) right += 1

        const prev = left >= 0 ? current[left] : ''
        const next = right < current.length ? current[right] : ''

        const prevLooksComplete = /["\]}\d]/.test(prev) || /[el]/.test(prev)
        const nextLooksLikeValue = /["[{tfn\-0-9]/.test(next)

        if (prevLooksComplete && nextLooksLikeValue) {
          current = `${current.slice(0, right)}, ${current.slice(right)}`
          continue
        }
      }

      throw error
    }
  }

  return JSON.parse(current)
}

function parseAIJson(raw) {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()
  const extracted = extractLikelyJsonBlock(cleaned)
  try {
    return tryParseWithSeparatorRepair(extracted)
  } catch {
    return tryParseWithSeparatorRepair(repairJson(extracted))
  }
}

function parseField(block, label) {
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = block.match(new RegExp(`^${escapedLabel}:\\s*(.*)$`, 'mi'))
  return match ? match[1].trim() : ''
}

function parseSection(block, sectionName) {
  const escaped = sectionName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = block.match(new RegExp(`\\[${escaped}\\]\\s*([\\s\\S]*?)\\s*\\[/${escaped}\\]`, 'i'))
  return match ? match[1].trim() : ''
}

function parsePipeList(value) {
  return (value || '')
    .split('|')
    .map((entry) => entry.trim())
    .filter(Boolean)
}

function sanitizeWeatherCondition(value) {
  const normalized = (value || '').trim().toLowerCase()
  const allowed = new Set(['none', 'clear', 'cloudy', 'overcast', 'rain', 'storm', 'snow', 'fog'])
  return allowed.has(normalized) ? normalized : ''
}

function hasNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function hasUsablePromptSeed(value) {
  if (typeof value !== 'string') return false
  const normalized = value.trim()
  if (!normalized) return false
  if (/^SPATIAL_GROUP_ID:/i.test(normalized)) return false
  if (/^WEATHER_CONDITION:/i.test(normalized)) return false
  if (normalized.length < 60) return false
  if (!/[.!?]"?$/.test(normalized)) return false
  return true
}

function pickSceneString(nextValue, currentValue) {
  return hasNonEmptyString(nextValue) ? nextValue.trim() : (currentValue || '')
}

function pickSceneArray(nextValue, currentValue) {
  return Array.isArray(nextValue) ? nextValue.filter(Boolean) : (currentValue || [])
}

function buildRefreshedSceneState(scene, parsed, data) {
  const nextCharacters = scene.characterSelectionLocked
    ? (scene.characters || [])
    : (Array.isArray(parsed.characters) && parsed.characters.length > 0
        ? parsed.characters
        : (scene.characters || []))

  const refreshedSeed = hasUsablePromptSeed(parsed.visual_prompt_seed)
    ? parsed.visual_prompt_seed.trim()
    : (scene.visualPromptSeed || '')

  return {
    ...scene,
    summary: pickSceneString(parsed.summary, scene.summary),
    characters: nextCharacters,
    setting: normalizeSceneSetting(pickSceneString(parsed.setting_name, scene.setting), getAllLocations(data)),
    weatherCondition: sanitizeWeatherCondition(parsed.weather_condition) || scene.weatherCondition || '',
    spatialGroupId: pickSceneString(parsed.spatial_group_id, scene.spatialGroupId),
    spatialRole: pickSceneString(parsed.spatial_role, scene.spatialRole),
    spatialContinuity: pickSceneString(parsed.spatial_continuity, scene.spatialContinuity),
    focusCharacters: pickSceneArray(parsed.focus_characters, scene.focusCharacters),
    supportingCharacters: pickSceneArray(parsed.supporting_characters, scene.supportingCharacters),
    offscreenCharacters: pickSceneArray(parsed.offscreen_characters, scene.offscreenCharacters),
    backgroundPresence: pickSceneString(parsed.background_presence, scene.backgroundPresence),
    wardrobeContinuity: pickSceneString(parsed.wardrobe_continuity, scene.wardrobeContinuity),
    shotRefinement: pickSceneString(parsed.shot_refinement, scene.shotRefinement),
    timeOfDay: pickSceneString(parsed.time_of_day, scene.timeOfDay),
    visualPromptSeed: refreshedSeed,
    camera_directive: (parsed.camera_directive && typeof parsed.camera_directive === 'object')
      ? parsed.camera_directive
      : (scene.camera_directive || null),
    physical_interactions: Array.isArray(parsed.physical_interactions)
      ? parsed.physical_interactions
      : (scene.physical_interactions || []),
    sceneContextNeedsRefresh: false,
    characterPromptNeedsRefresh: Boolean(scene.characterPromptNeedsRefresh && !hasUsablePromptSeed(parsed.visual_prompt_seed)),
  }
}

// ─── camera_directive 텍스트 블록 파서 ────────────────────────────────────────
function parseCameraDirectiveBlock(block) {
  const inner = parseSection(block, 'CAMERA_DIRECTIVE')
  if (!inner) return null
  try {
    const shot_size         = parseField(inner, 'SHOT_SIZE') || 'medium_shot'
    const camera_angle      = parseField(inner, 'CAMERA_ANGLE') || 'eye_level'
    const focus_target_id   = parseField(inner, 'FOCUS_TARGET_ID') || ''
    const focus_target_type = parseField(inner, 'FOCUS_TARGET_TYPE') || 'character'
    const optical_depth     = parseField(inner, 'OPTICAL_DEPTH') || ''
    return { shot_size, camera_angle, focus_target_id, focus_target_type, optical_depth }
  } catch {
    return null
  }
}

// ─── physical_interactions 텍스트 블록 파서 ──────────────────────────────────
// 포맷: 줄당 "subject_id | target_id | contact_points | spatial_vector"
function parsePhysicalInteractionsBlock(block) {
  const inner = parseSection(block, 'PHYSICAL_INTERACTIONS')
  if (!inner) return []
  return inner
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split('|').map((s) => s.trim())
      const [subject_id, target_id, contact_points, spatial_vector] = parts
      if (!subject_id || !spatial_vector) return null
      return {
        subject_id,
        target_id: target_id || 'none',
        contact_points: contact_points || '',
        spatial_vector,
      }
    })
    .filter(Boolean)
}

// ─── 장면 컨텍스트 재분석 응답 파서 (try-catch 완전 방어) ─────────────────────
function parseSceneContextRefreshResponse(raw) {
  const EMPTY_RESULT = {
    summary: '', characters: [], setting_name: '', weather_condition: '',
    spatial_group_id: '', spatial_role: '', spatial_continuity: '',
    focus_characters: [], supporting_characters: [], offscreen_characters: [],
    background_presence: '', wardrobe_continuity: '', shot_refinement: '',
    time_of_day: '', visual_prompt_seed: '',
    camera_directive: null, physical_interactions: [],
  }

  try {
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()

    // ── 경로 A: 텍스트 블록 포맷 (===SCENE_CONTEXT===) ─────────────────────────
    const blocks = cleaned
      .split(/^===SCENE_CONTEXT===\s*$/m)
      .map((block) => block.trim())
      .filter(Boolean)

    if (blocks.length > 0) {
      const block = blocks[0]
      return {
        summary:               parseSection(block, 'SUMMARY'),
        characters:            parsePipeList(parseField(block, 'CHARACTERS')),
        setting_name:          parseField(block, 'SETTING_NAME'),
        weather_condition:     sanitizeWeatherCondition(parseField(block, 'WEATHER_CONDITION')),
        spatial_group_id:      parseField(block, 'SPATIAL_GROUP_ID'),
        spatial_role:          parseField(block, 'SPATIAL_ROLE'),
        spatial_continuity:    parseSection(block, 'SPATIAL_CONTINUITY'),
        focus_characters:      parsePipeList(parseField(block, 'FOCUS_CHARACTERS')),
        supporting_characters: parsePipeList(parseField(block, 'SUPPORTING_CHARACTERS')),
        offscreen_characters:  parsePipeList(parseField(block, 'OFFSCREEN_CHARACTERS')),
        background_presence:   parseField(block, 'BACKGROUND_PRESENCE'),
        wardrobe_continuity:   parseSection(block, 'WARDROBE_CONTINUITY'),
        shot_refinement:       parseSection(block, 'SHOT_REFINEMENT'),
        time_of_day:           parseField(block, 'TIME_OF_DAY'),
        visual_prompt_seed:    parseSection(block, 'VISUAL_PROMPT_SEED'),
        // 신규 필드 — 없으면 null/[] 폴백 (이전 포맷 호환)
        camera_directive:      parseCameraDirectiveBlock(block),
        physical_interactions: parsePhysicalInteractionsBlock(block),
      }
    }

    // ── 경로 B: JSON 포맷 ──────────────────────────────────────────────────────
    if (cleaned.startsWith('{')) {
      const parsed = parseAIJson(cleaned)
      return {
        ...EMPTY_RESULT,
        ...parsed,
        weather_condition: sanitizeWeatherCondition(parsed.weather_condition),
        camera_directive: (parsed.camera_directive && typeof parsed.camera_directive === 'object')
          ? parsed.camera_directive
          : null,
        physical_interactions: Array.isArray(parsed.physical_interactions)
          ? parsed.physical_interactions
          : [],
      }
    }

    // ── 경로 C: 인식 불가 포맷 — 빈 결과 반환 (throw 없음) ────────────────────
    console.warn('[parseSceneContextRefreshResponse] 인식할 수 없는 포맷, 빈 결과로 폴백')
    return EMPTY_RESULT
  } catch (err) {
    console.warn('[parseSceneContextRefreshResponse] 파싱 오류, 빈 결과로 폴백:', err.message)
    return EMPTY_RESULT
  }
}

// ─── 방향 자동 배정 (SPEC 7.4, 8.2.3) ────────────────────────────────────────
function autoAssignDirection(scene) {
  const seed = (scene.visualPromptSeed || scene.text || '').toLowerCase()
  const tod  = scene.timeOfDay || 'day'
  const shotNote = (scene.shotRefinement || '').toLowerCase()
  const spatialRole = (scene.spatialRole || '').toLowerCase()
  const backgroundPresence = (scene.backgroundPresence || '').toLowerCase()
  const focusCount = Array.isArray(scene.focusCharacters) && scene.focusCharacters.length > 0
    ? scene.focusCharacters.length
    : Array.isArray(scene.characters)
      ? scene.characters.length
      : 0

  let camera = 'medium shot'
  const isInsertLike = /insert|detail|close detail|object focus/.test(shotNote) || /insert/.test(spatialRole)
  const isReactionLike = /reaction|reaction shot/.test(shotNote) || /reaction/.test(spatialRole)
  const isPovLike = /pov|point of view|over-the-shoulder/.test(shotNote) || /pov/.test(spatialRole)
  const isDialogueLike = /대화|말씀|바라보|쳐다보|말했|tells|says|speaks|conversation|looks at|stares at|glances at/.test(seed)
  const isCrowded = focusCount >= 3 || /occupied_room|anonymous_group|crowd/.test(backgroundPresence)

  if (isInsertLike) {
    camera = 'insert close-up shot'
  } else if (isPovLike) {
    camera = focusCount >= 2 ? 'over-the-shoulder two-shot' : 'point-of-view shot'
  } else if (/울|눈물|슬픔|tear|cry|weep|grief|sob/.test(seed) || (isReactionLike && focusCount <= 1)) {
    camera = 'close-up shot'
  } else if (
    /high angle|bird'?s[- ]eye|overhead|top[- ]down/.test(shotNote) ||
    (
      /기도|엎드|kneel|pray|humble/.test(seed) &&
      focusCount <= 2 &&
      /insert|reaction/.test(spatialRole)
    )
  ) {
    camera = 'high angle shot'
  } else if (/선언|일어|기적|rise|proclaim|authority/.test(seed)) {
    camera = 'low angle shot'
  } else if (/군중|광야|바다|crowd|vast|wide|horizon/.test(seed) || isCrowded) {
    camera = 'wide shot'
  } else if (focusCount === 2 && (isDialogueLike || /two-shot|pair focus|duo/.test(shotNote))) {
    camera = 'two-shot'
  } else if (focusCount === 1 && /approach|corridor|threshold|exterior/.test(spatialRole)) {
    camera = 'medium full shot'
  } else if (focusCount === 0) {
    camera = 'environment shot'
  }

  let composition = 'rule of thirds'
  if (/대화|말씀|tells|says|speaks|conversation/.test(seed))   composition = 'over-the-shoulder'
  else if (/달리|뛰|action|run|chase|dynamic/.test(seed))      composition = 'diagonal'
  else if (/마주|대립|confront|oppose|vs/.test(seed))          composition = 'symmetrical'

  const lightMap = {
    morning: 'soft golden morning light', day: 'soft natural daylight',
    afternoon: 'warm afternoon sunlight', evening: 'warm sunset lighting',
    night: 'moonlit night with soft ambient light', dawn: 'pre-dawn blue hour lighting',
  }
  const lighting = lightMap[tod] || 'soft natural daylight'
  return { camera, composition, lighting }
}

// ─── 인물 인터랙션 묘사 ────────────────────────────────────────────────────────
function describeCharInteraction(text, charNames) {
  if (!charNames || charNames.length < 2) return null
  const t = text || ''
  const pair = charNames.slice(0, 2).join(' and ')
  if (/말|대화|얘기|물었|대답|말씀|전해|부탁|이야기|말하|묻/.test(t))
    return `${pair} facing each other in conversation`
  if (/주|건네|받|드렸|드립|내밀|넘겨/.test(t))
    return `${charNames[0]} handing something to ${charNames[1]}, hands extended toward each other`
  if (/껴안|안아|포옹|안겨|붙잡|잡아/.test(t))
    return `${pair} in close physical contact`
  if (/막|저지|가로막|말렸|소리치|외쳤|다툼/.test(t))
    return `${pair} in a tense confrontation, facing each other`
  if (/따라|뒤따|쫓|따르/.test(t))
    return `${charNames[1]} following ${charNames[0]}`
  return `${charNames.join(', ')} together in the scene, naturally positioned relative to each other`
}

// ─── 캐릭터 이름 부분 매칭 ────────────────────────────────────────────────────
function charNamesMatch(charName, sceneName) {
  if (charName === sceneName) return true
  if (charName.includes(sceneName) || sceneName.includes(charName)) return true
  // 2글자 이상 토큰 단위 포함 여부 (예: "백성" ↔ "이스라엘 백성들")
  const tokens = sceneName.replace(/[,，·\s]+/g, ' ').split(' ').filter(w => w.length >= 2)
  return tokens.some(w => charName.includes(w) || w.includes(charName))
}

function locationNamesMatch(locationName, sceneSetting) {
  if (!locationName || !sceneSetting) return false
  if (locationName === sceneSetting) return true
  if (locationName.includes(sceneSetting) || sceneSetting.includes(locationName)) return true

  const tokens = sceneSetting.replace(/[,/\s]+/g, ' ').split(' ').filter(w => w.length >= 2)
  return tokens.some(w => locationName.includes(w) || w.includes(locationName))
}

function normalizeSceneSetting(settingName, locations = []) {
  if (!settingName) return ''

  const exact = locations.find(l => l.name === settingName)
  if (exact) return exact.name

  const fuzzy = locations.find(l => locationNamesMatch(l.name, settingName))
  if (fuzzy) return fuzzy.name

  return settingName
}

function getAllLocations(projectData) {
  return [...(projectData.locations || []), ...(projectData.inferredLocations || [])]
}

function findDeselectedMentionedCharacters(scene, projectData) {
  const text = scene.text || ''
  const selected = scene.characters || []
  const characters = projectData.characters || []

  return characters
    .filter((char) => !selected.some((name) => charNamesMatch(char.name, name)))
    .filter((char) => isExplicitVisualCharacterMention(text, char.name))
}

function findSelectedMentionedCharacters(scene, projectData) {
  const text = scene.text || ''
  const selected = scene.characters || []
  const characters = projectData.characters || []

  return characters
    .filter((char) => selected.some((name) => charNamesMatch(char.name, name)))
    .filter((char) => isExplicitVisualCharacterMention(text, char.name))
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function isExplicitVisualCharacterMention(text, name) {
  const normalizedText = (text || '').trim()
  const normalizedName = (name || '').trim()
  if (!normalizedText || !normalizedName) return false

  const namePattern = escapeRegExp(normalizedName)
  if (!new RegExp(namePattern).test(normalizedText)) return false

  const narrativeOnlyPatterns = [
    `${namePattern}\\s*의\\s*(편지|소식|목소리|사진|흔적|기억|생각|이야기|이름)`,
    `${namePattern}(?:가|이)?\\s*(돌아온다는|온다는|올 거라는)\\s*소식`,
    `${namePattern}(?:을|를)?\\s*(떠올리|생각하|회상하)`,
    `${namePattern}(?:가|이)?\\s*(쓴|보낸)\\s*(편지|쪽지|메시지)`,
  ]

  if (narrativeOnlyPatterns.some((pattern) => new RegExp(pattern).test(normalizedText))) {
    return false
  }

  return true
}

function buildDeselectedTargetSpecificGuidance(scene, projectData) {
  const mentionedDeselected = findDeselectedMentionedCharacters(scene, projectData)
  if (mentionedDeselected.length === 0) return null

  return `DESELECTED MENTIONED CHARACTER RULES:
- The script explicitly refers to these deselected characters: ${mentionedDeselected.map((char) => char.name).join(', ')}.
- Preserve their narrative role without showing them as identifiable on-screen characters.
- If a selected character is looking at one of them, prefer an off-screen eyeline target first.
- Second choice: imply them through POV or an edge-of-frame silhouette from behind.
- Do NOT replace them with a visible seated anonymous person in the center of the table or in a position that reads like a full on-screen participant.
- Do NOT let custom reference-image people be reused as stand-ins for these deselected mentioned characters.`
}

function buildShotRoleGuidance(scene, projectData, context = {}) {
  const mentionedDeselected = findDeselectedMentionedCharacters(scene, projectData)
  const selectedNames = scene.characters || []
  const previousScene = context.previousScene || null
  const nextScene = context.nextScene || null

  if (mentionedDeselected.length > 0 && selectedNames.length > 0) {
    return `SHOT ROLE:
- Prefer an off-screen eyeline shot.
- A selected on-screen character should direct their gaze toward off-screen space where the deselected mentioned character is implied to be.
- If the deselected mentioned character must be hinted visually, use doorway POV, edge-of-frame silhouette, or a back-of-head fragment only.
- Do NOT stage this as a normal face-to-face seated conversation shot.
- Keep the implied target position spatially clear through gaze direction, framing, and open off-screen space.

Previous scene context:
${previousScene ? JSON.stringify({ text: previousScene.text || '', summary: previousScene.summary || '' }) : 'none'}

Next scene context:
${nextScene ? JSON.stringify({ text: nextScene.text || '', summary: nextScene.summary || '' }) : 'none'}`
  }

  return null
}

function buildCharacterVisibilityGuidance(sceneChars, scene) {
  if (sceneChars.length > 0) {
    return `CHARACTER STAGING RULES:
- Selected characters are relevant to the scene, but they do NOT all need to be large or centered on screen.
- If a selected character can plausibly be present in the current beat without contradicting the script, prefer showing that selected character as a clearly readable on-screen presence first: a small full figure, medium-distant background figure, over-the-shoulder body, or other clearly visible staged presence.
- Use partial visibility only as a secondary option when the cinematic beat is stronger that way. Preferred order for selected characters is: clearly visible small/distant figure first, then readable partial body, and only then silhouette, POV implication, or off-screen presence.
- Do not reduce a selected character to a mere edge fragment or vague trace when the scene could naturally include them as a visible figure.
- Use the most cinematic composition for the beat, but keep selected characters meaningfully readable when they are plausibly part of the moment.
- Keep selected characters visually consistent when they are visible.
- Unselected contextual people may appear only as anonymous, non-identifiable background presence when needed for crowd continuity, room continuity, or cinematic realism.
- Do NOT let unselected background figures become identifiable named characters or steal focus from the selected characters.`
  }

  // 선택 캐릭터 없음 — backgroundPresence로 분기
  // 'none': AI가 이 씬을 인물 없는 씬으로 판단 → 인간 형상 전면 차단
  if ((scene.backgroundPresence || '') === 'none') {
    return `CHARACTER STAGING RULES:
- This is an intentionally unpopulated shot. Do NOT add any human figures, silhouettes, partial bodies, hands, or any implied human presence whatsoever.
- Fill the frame with environment, objects, animals, and non-human scene elements only.
- Even a distant tiny figure or a vague shadow suggesting a person is not allowed.`
  }

  return `CHARACTER STAGING RULES:
- No selected character should appear as an identifiable on-screen character.
- Anonymous cinematic presence is allowed only when it remains non-identifiable: distant tiny figure, backlit silhouette, back view without recognizable features, partial body fragment, hands, clothing edge, or extreme close-up of a non-identifiable body part.
- Do NOT show recognizable face, signature hairstyle, signature costume, or any character-specific traits that would identify a known character.`
}

function buildDeselectedCharacterPolicy(scene, projectData, context = {}) {
  // named character가 실제로 deselected된 경우에만 발동.
  // deselected char가 없는 씬(전원 선택 또는 named char 자체가 없음)에서는
  // 이 정책이 발동되어 자전거·동물·익명 행인까지 억제하는 부작용을 방지.
  const allChars = projectData.characters || []
  const selectedNames = scene.characters || []
  const hasDeselectedNamedChar = allChars.some(
    c => !selectedNames.some(name => charNamesMatch(c.name, name))
  )
  if (!hasDeselectedNamedChar) return null

  const previousScene = context.previousScene || null
  const nextScene = context.nextScene || null

  return `DESELECTED CHARACTER POLICY:
SCOPE: This policy governs only named human characters from the project character list. Vehicles, animals, props, and anonymous passers-by are scene staging elements — they are NOT subject to this policy and must not be omitted on its account.
- A named deselected character must never appear as an identifiable on-screen character.
- If a named deselected character is NOT required by the beat, suppress their identifiable presence completely.
- If the script implies a named deselected character only as the target of someone else's gaze, presence, or attention, prefer off-screen space first.
- If off-screen space alone is not enough, prefer a POV shot or an edge-of-frame hint next.
- If a visible human presence is still needed for continuity, use only a non-identifiable silhouette, back view, cropped shoulder, hand, or distant small figure.
- Lowest priority fallback only: an anonymous stand-in shape that preserves spatial logic without identifiable character traits.
- Never promote a named deselected character into the center of the frame.
- Never let a named deselected character steal focus from selected characters or the main environmental subject.
- If a later scene explicitly says a character enters, sits down, or changes position, do not place that character in that later position too early.
- Use adjacent scene context to decide whether the best treatment is omission, off-screen presence, POV, edge silhouette, or anonymous background continuity.

Preferred priority for named deselected characters:
1. Suppress identifiable presence completely when not required
2. Off-screen presence / eyeline target
3. POV shot or camera-facing implication
4. Edge-of-frame silhouette or partial fragment
5. Anonymous background continuity
6. Anonymous spatial stand-in only as a last resort

Previous scene context:
${previousScene ? JSON.stringify({
  text: previousScene.text || '',
  summary: previousScene.summary || '',
  setting: previousScene.setting || '',
  timeOfDay: previousScene.timeOfDay || '',
}) : 'none'}

Next scene context:
${nextScene ? JSON.stringify({
  text: nextScene.text || '',
  summary: nextScene.summary || '',
  setting: nextScene.setting || '',
  timeOfDay: nextScene.timeOfDay || '',
}) : 'none'}`
}

function buildSpatialDensityGuidance(scene, context = {}) {
  const previousScene = context.previousScene || null
  const nextScene = context.nextScene || null

  return `SPATIAL CONTINUITY AND ROOM DENSITY RULES:
- Preserve the social density of the scene when the setting or adjacent shots imply a populated shared space.
- In meal scenes, meeting scenes, group interiors, and crowd scenes, do NOT isolate the main selected character in an unrealistically empty room unless the script explicitly describes solitude.
- Even when some characters are deselected, keep the room occupancy believable through non-identifiable seated figures, shoulders, backs, silhouettes, hands, or partial bodies.
- Maintain surrounding table presence, neighboring seats, and shared-space density when the beat is clearly part of an ongoing communal scene.
- Prefer non-identifiable extras over empty space when the environment is supposed to feel occupied.
- The goal is focus without collapsing the scene into a lonely portrait.

Previous scene context:
${previousScene ? JSON.stringify({
  text: previousScene.text || '',
  summary: previousScene.summary || '',
}) : 'none'}

Next scene context:
${nextScene ? JSON.stringify({
  text: nextScene.text || '',
  summary: nextScene.summary || '',
}) : 'none'}`
}

function buildActionFidelityGuidance(sceneText) {
  return `ACTION FIDELITY RULES:
- Treat explicitly stated actions, gaze targets, body direction, and relationships in the script as mandatory.
- Do NOT replace a scripted action with a generic pose or a different direction of attention.
- If the script says one character looks at another, the final image must clearly show that directional relationship.
- If the script says a character is looking at a boat, person, object, doorway, letter, or photograph, aim the eyes, head turn, and body attention toward that exact target rather than toward the camera.
- If the script says a character runs, walks, leans, reaches, or turns toward someone or something, the body orientation and movement vector must point toward that target, not toward the viewer, unless the script explicitly calls for a camera-facing move.
- If a scene needs both a reaction face and the thing being seen, prefer profile view, 3/4 view, over-the-shoulder framing, two-plane staging, or a composed diagonal layout before breaking the gaze logic.
- Do NOT make characters front-face the viewer just because the face is prettier or easier to read if that would break who they are looking at or moving toward.
- If the important content of a letter, photograph, note, sign, or similar object matters to the scene, stage the object so its informative front face is readable or credibly visible. Do NOT show only the back side when that hides the key story information.
- If the script reveals who is in a photo or what is written in a letter, choose an angle that lets the audience understand that reveal while still preserving the character's reaction.
- Preserve blocking continuity when the surrounding beat implies it. Do not suddenly restage seated characters as standing, or move them to a different part of the room, unless the script clearly signals that change.
- Cinematic freedom may change framing, distance, or visibility, but must not contradict the scripted action.
  - Script excerpt: ${sceneText || '(none)'}` 
}

function buildWeatherContinuityGuidance(scene, context = {}) {
  const previousScene = context.previousScene || null
  const nextScene = context.nextScene || null
  const currentWeather = scene.weatherCondition || ''
  const adjacentWeather = previousScene?.weatherCondition || nextScene?.weatherCondition || ''
  const effectiveWeather = currentWeather || adjacentWeather

  if (!effectiveWeather || effectiveWeather === 'none' || effectiveWeather === 'clear') return null

  return `WEATHER CONTINUITY:
- Established weather for this beat: ${effectiveWeather}.
- Preserve this weather state unless the script explicitly changes it.
- Weather continuity matters like time-of-day continuity. Keep the scene compatible with the established weather even when weather is not directly shown.
- Do NOT force weather to be visibly depicted in every shot.
- When exterior conditions are visible, they must match the established weather state.
- When exterior conditions are not visible, simply avoid contradicting the established weather.
- Keep weather as supporting continuity, not the dominant subject, unless the script explicitly focuses on it.`
}

function buildCastPlan(scene, projectData) {
  const selected = [...new Set(scene.characters || [])]
  const mentionedDeselected = findDeselectedMentionedCharacters(scene, projectData).map((char) => char.name)
  const includesSelected = (name) => selected.some((selectedName) => charNamesMatch(selectedName, name))

  const focus = [...new Set((scene.focusCharacters || []).filter(includesSelected))]
  const supporting = [...new Set((scene.supportingCharacters || []).filter(includesSelected))]
    .filter((name) => !focus.some((focusName) => charNamesMatch(focusName, name)))
  const offscreen = [...new Set(scene.offscreenCharacters || mentionedDeselected)]
    .filter((name) => !focus.some((focusName) => charNamesMatch(focusName, name)))
    .filter((name) => !supporting.some((supportName) => charNamesMatch(supportName, name)))

  const fallbackFocus = focus.length > 0
    ? focus
    : (selected.length <= 2 ? selected : selected.slice(0, 2))
  const fallbackSupporting = supporting.length > 0
    ? supporting
    : selected.filter((name) => !fallbackFocus.some((focusName) => charNamesMatch(focusName, name)))

  let backgroundPresence = scene.backgroundPresence || ''
  if (!backgroundPresence) {
    if (fallbackSupporting.length >= 2) backgroundPresence = 'occupied_room'
    else if (fallbackSupporting.length === 1) backgroundPresence = 'anonymous_sparse'
    else backgroundPresence = 'none'
  }

  return {
    focus: fallbackFocus,
    supporting: fallbackSupporting,
    offscreen,
    backgroundPresence,
  }
}

function buildCastPlannerGuidance(scene, projectData) {
  const castPlan = buildCastPlan(scene, projectData)

  return `SCENE CAST PLAN:
- Focus characters: ${castPlan.focus.length > 0 ? castPlan.focus.join(', ') : 'none'}
- Supporting visible characters: ${castPlan.supporting.length > 0 ? castPlan.supporting.join(', ') : 'none'}
- Off-screen or implied characters: ${castPlan.offscreen.length > 0 ? castPlan.offscreen.join(', ') : 'none'}
- Background presence: ${castPlan.backgroundPresence}
- Keep focus characters as the clear dramatic center of the frame.
- Supporting visible characters may remain secondary, partially visible, or visually subdued.
- Off-screen or implied characters should remain off-screen, in POV, at the doorway, or as edge-of-frame hints unless the script explicitly moves them on screen.
- Do NOT invent extra identifiable named characters beyond this cast plan.`
}

function buildWardrobeContinuityGuidance(scene, context = {}) {
  const previousScene = context.previousScene || null
  const nextScene = context.nextScene || null
  return `WARDROBE CONTINUITY:
- Preserve distinctive clothing anchors across continuous scenes unless the script explicitly changes them.
- Keep cloaks, hoods, robes, veils, armor, uniforms, wet garments, and other memorable costume states consistent from shot to shot.
- Do NOT let a character suddenly switch into an unrelated outfit or modern clothing.
- Current wardrobe note: ${scene.wardrobeContinuity || 'Maintain any already-established distinctive garments and their condition.'}
- Previous scene wardrobe note: ${previousScene?.wardrobeContinuity || 'none'}
- Next scene wardrobe note: ${nextScene?.wardrobeContinuity || 'none'}`
}

function buildShotRefinementGuidance(scene, projectData) {
  const castPlan = buildCastPlan(scene, projectData)
  const fallback = castPlan.focus.length === 0
    ? 'Prefer an environment-led composition with clear story emphasis.'
    : castPlan.focus.length === 1
      ? 'Prefer a single-subject emphasis while keeping secondary people visually subordinate.'
      : 'Prefer a focused two-character or small-group composition with clear visual hierarchy.'

  return `SHOT REFINEMENT:
- ${scene.shotRefinement || fallback}
- Avoid flattening every scene into the same generic staging.
- Keep the framing specific to the dramatic beat of this exact scene.`
}

// ─── 소품/애셋 블록 빌더 ──────────────────────────────────────────────────────
function buildPropBlock(scene, projectData) {
  const allProps = projectData.props || []
  const propsInScene = scene.props_in_scene || []
  if (allProps.length === 0 || propsInScene.length === 0) return null

  const relevantProps = allProps.filter(p => propsInScene.includes(p.prop_id))
  if (relevantProps.length === 0) return null

  const assignments = scene.variant_assignments || {}

  const lines = relevantProps.map(p => {
    const variantId = assignments[p.prop_id]
    const variant = variantId && Array.isArray(p.variants)
      ? p.variants.find(v => v.variant_id === variantId)
      : null
    const desc = (variant && variant.description_en) ? variant.description_en : p.description_en
    const suffix = variant ? ` [variant: ${variant.variant_name}]` : ''
    return `- ${p.name}${suffix}: ${desc}`
  })

  return `[PROP ANCHOR — STRICT CONSISTENCY REQUIRED]
The following props and key assets appear in this scene. You MUST depict each one EXACTLY as described. Do NOT deviate from the listed appearance, color, shape, or material. Do NOT improvise or substitute a visually similar alternative:
${lines.join('\n')}`
}

// ─── 캐릭터 배리언트 설명 조회 — step5PromptComposer의 resolveCharacterForPrompt 위임 ──
// [IDENTITY ANCHOR] + [STATE OVERRIDE] 병합 로직은 step5PromptComposer에서 관리.
function resolveCharacterDescription(char, scene) {
  return resolveCharacterForPrompt(char, scene)
}

// ─── 전역 세계관 앵커 블록 ────────────────────────────────────────────────────
// backgrounds 데이터를 이미지 프롬프트에 전역 주입.
// [CHARACTER EXCEPTION]으로 타임머신 엣지케이스 자동 방어:
// 캐릭터 description에 명시된 의상/소품은 worldview보다 항상 우선.
function buildWorldviewBlock(projectData) {
  const filled = (projectData.backgrounds || []).filter(b => b.description && b.description.trim())
  if (filled.length === 0) return null
  const worldviewText = filled.map(b => b.description.trim()).join('; ')
  return `[WORLDVIEW CONTEXT]: ${worldviewText}. The overall environment, architecture, and clothing of anonymous background extras MUST match this era and setting.\n[CHARACTER EXCEPTION]: Named character-specific clothing or items explicitly defined in their CHARACTER CONSISTENCY descriptions ALWAYS OVERRIDE the worldview context for those specific characters.`
}

// ─── 장면 이미지 프롬프트 생성 (SPEC 8.2 9단계) ────────────────────────────────
function extractRenderAndMood(customStyleDescription = '') {
  const line = (customStyleDescription || '')
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .find((entry) => /^RENDER_AND_MOOD:/i.test(entry))

  return line
    ? line.replace(/^RENDER_AND_MOOD:\s*/i, '').trim()
    : ''
}

function buildInternalPromptSections(scene, projectData, context = {}) {
  const { characters = [] } = projectData
  const sceneChars = (scene.characters || [])
    .map((name) => characters.find((char) => charNamesMatch(char.name, name)))
    .filter(Boolean)
  const styleOnlyReferenceRule = projectData.style === 'custom'
    ? 'REFERENCE IMAGE USAGE RULES:\n- Use the provided reference image for style, palette, texture, rendering approach, overall visual language, architectural mood, and compositional sensibility.\n- Do NOT directly clone a specific identifiable person from the reference image unless the current scene itself clearly calls for that same subject.\n- You may echo environmental design language, color relationships, and framing feel, but the reference should guide style rather than override the current scene content.'
    : null
  const renderAndMood = extractRenderAndMood(projectData.customStyleDescription || '')
  const renderMoodGuidance = projectData.style === 'custom' && renderAndMood
    ? `RENDER AND MOOD PRIORITY:
- Apply the following scene-level rendering guidance to color behavior, material feel, lighting response, atmosphere, and background finish.
- Keep this guidance strongest at the full-image level rather than changing character identity.
${renderAndMood}`
    : null

  return [
    styleOnlyReferenceRule,
    renderMoodGuidance,
    buildPaletteAnchors(projectData),
    buildActionFidelityGuidance(scene.text),
    buildWeatherContinuityGuidance(scene, context),
    buildCastPlannerGuidance(scene, projectData),
    buildWardrobeContinuityGuidance(scene, context),
    buildShotRefinementGuidance(scene, projectData),
    buildShotRoleGuidance(scene, projectData, context),
    buildCharacterVisibilityGuidance(sceneChars, scene),
    buildDeselectedCharacterPolicy(scene, projectData, context),
    buildDeselectedTargetSpecificGuidance(scene, projectData),
    buildSpatialDensityGuidance(scene, context),
  ].filter(Boolean)
}

// ─── 동적 네거티브 블록 (T1 확장 + POV 제어) ──────────────────────────────────
function buildNegativeAvoidBlock(scene) {
  const cd = scene.camera_directive
  const isPov = cd?.camera_angle === 'first_person_pov'

  const povNegatives = isPov
    ? [
        '- Frontal face portrait of the POV character.',
        '- Character looking directly at the camera or viewer.',
        '- Front-facing full body of the POV subject.',
      ]
    : []

  const lines = [
    '- Blurry, low resolution, pixelated, or noisy output.',
    '- Distorted anatomy, extra limbs, fused fingers, malformed hands, floating body parts.',
    '- Watermarks, signatures, artist stamps, copyright notices.',
    '- White borders, black borders, colored borders, or any decorative frame edges not specified in the scene.',
    '- Vignette overlays or darkened corners as a stylistic choice (unless specified by lighting).',
    '- Multiple art styles or rendering modes mixed within a single image.',
    '- Collage layout, split screen, multi-panel grid, or contact sheet appearance.',
    '- Color palette swatches, color charts, reference thumbnails, or UI overlay elements bled from reference images.',
    '- Text, fonts, letters, numbers, captions, or subtitles anywhere in the image.',
    '- Depth-sorting errors: foreground figures floating above ground, background characters at the same scale as foreground figures.',
    '- Anatomy crowding: characters overlapping so severely that limbs or faces are unreadable.',
    '- Color banding, posterization, or flat gradient fills inconsistent with the chosen art style.',
    ...povNegatives,
  ]

  return `[NEGATIVE / AVOID]\n${lines.join('\n')}`
}


function buildSceneImagePrompt(scene, projectData, mode = 'full', context = {}) {
  const { style, ratio, characters = [] } = projectData
  const locations = getAllLocations(projectData)
  const dir = autoAssignDirection(scene)

  const sceneChars = (scene.characters || [])
    .map(name => characters.find(c => charNamesMatch(c.name, name)))
    .filter(Boolean)

  const normalizedSetting = normalizeSceneSetting(scene.setting, locations)
  const loc = locations.find(l => l.name === normalizedSetting)
  const locDesc = loc?.description || ''

  const interaction = describeCharInteraction(scene.text, scene.characters || [])

  const charBlock = sceneChars.length > 0
    ? `CHARACTER CONSISTENCY REQUIREMENTS:\nThe following characters are relevant to this scene. If they are visible, maintain consistent appearance. Some selected characters may remain off-screen, be shown only partially, or be implied by viewpoint/continuity:\n${sceneChars.map(c => `- ${c.name}: ${resolveCharacterDescription(c, scene)}`).join('\n')}${interaction ? `\nINTERACTION: ${interaction}` : ''}`
    : interaction ? `CHARACTER INTERACTION: ${interaction}` : null

  const qualityNote = mode === 'hd'
    ? 'ULTRA HIGH DEFINITION: Maximum quality, extreme detail, professional commercial illustration finish, crisp sharp lines, richly detailed textures and surfaces.'
    : 'Ultra high quality render. Maximum detail, crisp lines, rich colors, professional illustration finish.'

  const customStyleNotes = style === 'custom' && projectData.customStyleDescription
    ? `Additional style notes from art director: ${projectData.customStyleDescription}`
    : null

  const propBlock = buildPropBlock(scene, projectData)

  const parts = [
    `Create a ${ratio || '16:9'} aspect ratio image. ${qualityNote}`,
    `${STYLE_PROMPTS_FULL[style] || STYLE_PROMPTS_FULL.custom}\n\nAll elements in the image including background, characters, and objects must follow the same art style consistently.`,
    customStyleNotes,
    `Camera: ${dir.camera}. Composition: ${dir.composition}. Lighting: ${dir.lighting}.`,
    buildFinalImagePrompt(scene),
    (scene.spatialRole || scene.spatialContinuity || scene.spatialGroupId)
      ? [
          'SPATIAL CONTINUITY:',
          scene.spatialRole ? `role=${scene.spatialRole}` : null,
          scene.spatialGroupId ? `group=${scene.spatialGroupId}` : null,
          scene.spatialContinuity ? `notes=${scene.spatialContinuity}` : null,
        ].filter(Boolean).join('; ')
      : null,
    scene.weatherCondition ? `WEATHER: ${scene.weatherCondition}` : null,
    charBlock,
    charBlock ? `[REFERENCE IMAGE POLICY]\n- Attached reference images are provided SOLELY for character biometric identity: facial bone structure, skin tone, hair color, and base appearance.\n- Do NOT transfer any background color, white areas, borders, lighting setup, or compositional layout from the reference images into this scene.\n- The scene background, environment, and lighting must be determined ONLY by the SETTING and Scene Description in this prompt.\n- Treat every reference image as a character identity card, not as a scene layout or color palette guide.` : null,
    propBlock,
    buildPropVisualContentBlock(scene, projectData),
    buildPropFaceVisibilityBlock(scene, projectData),
    buildTextAnchorBlock(scene, projectData),
    buildWorldviewBlock(projectData),
    (locDesc || normalizedSetting || scene.setting)
      ? `SETTING: ${locDesc || normalizedSetting || scene.setting}`
      : null,
    BLOCK_INSERT_SENTINEL,
    `[CRITICAL RULE - NO TEXT]\n- The image must be purely visual with ZERO text elements.\n- Do NOT render ANY text, letters, words, numbers, signs, labels, captions, titles, watermarks, signatures, or written characters of any language anywhere in the image.\n- This includes book spines, license plates, newspaper headlines, computer screens, graffiti, street signs, tattoos with lettering, and abstract squiggles that resemble writing.\n- If a sign, book cover, banner, scroll, or screen appears in the scene, leave its surface blank, illegible, or filled with non-linguistic decorative patterns only.\n- EXCEPTION: If a [TEXT ANCHOR — CONTROLLED RENDERING] block appears earlier in this prompt, render ONLY the text explicitly specified there for the listed props. All other surfaces remain text-free.`,
    buildNegativeAvoidBlock(scene),
  ]
  return parts.filter(Boolean).join('\n\n')
}

function buildSceneDescriptionPrompt(scene, projectData, context = {}) {
  const { characters = [] } = projectData
  const locations = getAllLocations(projectData)
  const previousScene = context.previousScene || null
  const nextScene = context.nextScene || null

  const sceneChars = (scene.characters || [])
    .map(name => characters.find(c => charNamesMatch(c.name, name)))
    .filter(Boolean)

  const normalizedSetting = normalizeSceneSetting(scene.setting, locations)
  const loc = locations.find(l => l.name === normalizedSetting)

  const charContext = sceneChars.length > 0
    ? `Active characters:\n${sceneChars.map(c => `- ${c.name}: ${resolveCharacterDescription(c, scene)}`).join('\n')}`
    : 'Active characters: none explicitly selected.'
  const selectedMentioned = findSelectedMentionedCharacters(scene, projectData)
  const deselectedMentioned = findDeselectedMentionedCharacters(scene, projectData)
  const shotRole = buildShotRoleGuidance(scene, projectData, context)

  return `You are an art director for an animated production. Convert the following Korean script excerpt into a rich English visual description for image generation.

Write around 4-6 sentences. Focus on the currently active characters and the immediate cinematic continuity of the surrounding beats. Describe who is visible, what is happening, pose and expression, framing, key visual elements, lighting, mood, and atmosphere. Use setting details only when relevant.

If currently active characters are provided, prefer referring to them by their exact known names inside the description rather than generic labels such as "a young girl" or "a woman".
If currently active characters are provided and the current scene can plausibly include one of them without contradicting the script, make at least one selected character clearly visible or clearly implied as the narrative subject.
If the current beat can naturally include a selected character on screen, prefer a small but clearly visible figure, a medium-distant full body, or another readable on-screen staging before falling back to point of view, silhouette, or an edge fragment.
Do not choose a vague side silhouette, hair fragment, or barely-there body crop if the same beat could be staged more beautifully with the selected character visible in full or near-full form.
If the shot remains object-led or environment-led, tie it explicitly to the selected character through named point of view, named off-screen presence, named hand detail, named gaze direction, or named ownership of the space or object.
Do NOT treat a named character as visually present only because the text mentions that person's letter, news, memory, voice, photo, ownership, or reported speech.
Examples: "sister's letter", "news that sister is returning", or "thinking of mother" should not by themselves force that named character into the frame.

TOGGLE INTERPRETATION:
- When a selected character is explicitly named in the current script text, treat that character as story-visible by default. Keep them readable in the shot unless the text clearly demands POV, concealment, or off-screen staging.
- When a selected character is NOT explicitly named in the current script text but could plausibly be present in this place and moment, you may still include them as a visible figure. Prefer a tasteful small full-body or medium-distant presence before falling back to mere silhouette, edge fragment, or pure POV.
- When a deselected character is explicitly named in the script text, preserve the narrative relationship even if that character should not be fully shown. Use off-screen eyeline, implied target, doorway presence, partial non-identifiable hint, or POV before fully erasing them.
- When a deselected character is not named in the script text, they may be omitted entirely unless continuity strongly benefits from their presence.
- If showing or hiding a character would break the scripted action or relationship, preserve the action logic first and solve visibility through framing rather than contradiction.

TOGGLE PRIORITY SUMMARY:
- selected + explicit in script -> visible by default
- selected + not explicit but plausible -> prefer small readable visible presence
- deselected + explicit in script -> keep relationship through implied or off-screen staging
- deselected + not explicit -> omit by default

Do not contradict explicit scripted actions or gaze direction. If the script says one character is looking at another, preserve that relationship clearly in the description.
If the script says a character is watching a boat, person, object, doorway, letter, or photograph, their gaze and body attention must point toward that target rather than drifting toward the camera.
If the script says a character moves toward a person or target, stage that movement toward the target. Do not convert it into a generic run toward the viewer.
If the scene needs both the viewer's understanding of an object reveal and a character reaction, prefer profile, 3/4, over-the-shoulder, or layered staging before breaking the action logic.
If the content of a letter, photograph, or similar object matters, do not hide the informative front side by showing only the back.
Preserve blocking continuity from the surrounding scene when implied. If this is the same ongoing moment around a table, keep the characters naturally staged around that table unless the script explicitly changes it.
If a selected character is implied to be watching from a doorway, off-screen, or from a point of view, you may keep that character off-screen or only partially visible instead of placing them fully inside the room.
If a later scene explicitly says a character enters or sits down, do not place that character already seated in the current scene unless the current scene text itself says so.
End with complete sentences only. Do not cut off mid-sentence.

If story continuity requires additional people in the space, they may appear only as anonymous, non-identifiable background presence. Keep the selected characters as the clear focus.
Apply this deselected-character policy in priority order:
1. omit deselected characters when not needed
2. use off-screen presence for gaze targets
3. use POV or camera-facing implication
4. use edge-of-frame silhouette or partial fragment
5. use anonymous background continuity only if needed
6. use anonymous spatial stand-in only as a last resort
If the script explicitly names a deselected character, preserve the relationship but keep that named character off-screen, in POV, or as an edge-of-frame non-identifiable hint whenever possible.
Do NOT invent a centered anonymous seated replacement for an explicitly named deselected character.

Preserve believable room density when the scene is clearly part of a populated shared space such as a meal, gathering, or meeting. Keep surrounding non-identifiable presence rather than turning the scene into an empty-room portrait.
${shotRole ? `Use this shot role:\n${shotRole}` : ''}

Return a JSON object with exactly three fields:
- "visual_prompt_seed": the 4-6 sentence English cinematic description as a string. Must end with complete sentences.
- "camera_directive": object with shot_size, camera_angle, focus_target_id, focus_target_type, optical_depth.
  Rules: set camera_angle to "first_person_pov" when a character reads/examines a letter, photo, or document.
  focus_target_id must name a character, prop, or environment element — never blank.
  optical_depth: describe depth layers for POV shots; empty string otherwise.
- "physical_interactions": array of { subject_id, target_id, contact_points, spatial_vector }.
  Rules: subject_id uses character name or "unspecified_human" (e.g. when the script says "자전거가 달려옴", the rider is "unspecified_human").
  spatial_vector is always required: describe camera-relative movement (e.g. "moving away from camera along Z-axis toward 언니") or gaze direction (e.g. "gaze directed downward onto held letter").
  Empty array only when truly no characters or implied humans exist.

Korean script:
"""${scene.text || ''}"""

${charContext}
Current cast plan:
${JSON.stringify({
  focusCharacters: scene.focusCharacters || [],
  supportingCharacters: scene.supportingCharacters || [],
  offscreenCharacters: scene.offscreenCharacters || [],
  backgroundPresence: scene.backgroundPresence || '',
}, null, 2)}
Wardrobe continuity note: ${scene.wardrobeContinuity || 'none'}
Shot refinement note: ${scene.shotRefinement || 'none'}
Selected and explicitly named characters in script: ${selectedMentioned.length > 0 ? selectedMentioned.map((char) => char.name).join(', ') : 'none'}
Deselected but explicitly mentioned characters: ${deselectedMentioned.length > 0 ? deselectedMentioned.map((char) => char.name).join(', ') : 'none'}
${(() => { const filled = (projectData.backgrounds || []).filter(b => b.description && b.description.trim()); return filled.length > 0 ? `Worldview context: ${filled.map(b => b.description.trim()).join('; ')}. The environment, architecture, and clothing of anonymous extras must match this era. Named characters' explicit descriptions override this.\n` : '' })()}Setting: ${loc?.description || normalizedSetting || scene.setting || 'No specific location provided.'}
Spatial role: ${scene.spatialRole || 'unspecified'}
Spatial continuity: ${scene.spatialContinuity || 'none'}
Time of day: ${scene.timeOfDay || 'unspecified'}
Weather: ${scene.weatherCondition || 'unspecified'}
Previous scene context: ${previousScene ? JSON.stringify({
    text: previousScene.text || '',
    summary: previousScene.summary || '',
    setting: previousScene.setting || '',
    weatherCondition: previousScene.weatherCondition || '',
    wardrobeContinuity: previousScene.wardrobeContinuity || '',
    focusCharacters: previousScene.focusCharacters || [],
    backgroundPresence: previousScene.backgroundPresence || '',
    timeOfDay: previousScene.timeOfDay || '',
  }) : 'none'}
Next scene context: ${nextScene ? JSON.stringify({
    text: nextScene.text || '',
    summary: nextScene.summary || '',
    setting: nextScene.setting || '',
    weatherCondition: nextScene.weatherCondition || '',
    wardrobeContinuity: nextScene.wardrobeContinuity || '',
    focusCharacters: nextScene.focusCharacters || [],
    backgroundPresence: nextScene.backgroundPresence || '',
    timeOfDay: nextScene.timeOfDay || '',
  }) : 'none'}`
}

function buildNonCharacterSceneDescriptionPrompt(scene, projectData, context = {}) {
  const locations = getAllLocations(projectData)
  const previousScene = context.previousScene || null
  const nextScene = context.nextScene || null
  const normalizedSetting = normalizeSceneSetting(scene.setting, locations)
  const loc = locations.find(l => l.name === normalizedSetting)

  return `You are an art director creating a non-character-centric storyboard image description.

Write around 4-6 sentences in English only.

The user intentionally selected no characters for this scene. Do not introduce visible named characters unless the current text explicitly requires a person on screen.

Instead, create a cinematic shot that preserves story continuity through environment, objects, traces, empty space, lighting, composition, symbolism, or implied presence.

If you include any human presence, it must remain anonymous and non-identifiable: silhouette, back view, distant tiny figure, cropped fragment, hands only, or an extreme close-up of a non-identifiable body part. Do not show recognizable face, signature hairstyle, or character-specific costume details.

Use this priority for any implied human presence:
1. omit completely if not needed
2. off-screen presence
3. POV implication
4. edge-of-frame silhouette or fragment
5. anonymous background continuity
6. anonymous stand-in only as a last resort

If the scene is part of an occupied shared environment, preserve believable room density through anonymous non-identifiable presence instead of emptying the space too aggressively.

Do not contradict explicit scripted actions or relationships in the text, even when staging the shot symbolically.

Prefer one of these approaches when appropriate:
- environment reveal
- insert shot of a key object or clue
- empty-space tension
- symbolic or metaphorical visual storytelling
- continuity shot connecting the previous and next beat

Keep the shot visually specific, emotionally meaningful, and clearly connected to the surrounding story.

Return a JSON object with exactly three fields:
- "visual_prompt_seed": the 4-6 sentence English visual description as a string. Must end with complete sentences.
- "camera_directive": object with shot_size, camera_angle, focus_target_id, focus_target_type, optical_depth.
  focus_target_id must name a specific prop, architectural element, or environment feature — never blank.
  focus_target_type: "prop" or "environment".
  camera_angle: eye_level by default; use "high_angle" or "low_angle" when dramatically appropriate.
  optical_depth: describe depth layers when the composition has clear foreground/background separation; empty string otherwise.
- "physical_interactions": empty array [] — this scene has no identifiable characters.
  Exception: if a scripted action clearly implies an anonymous human agent (e.g. a vehicle being operated), add one entry with subject_id: "unspecified_human".

Current scene text:
"""${scene.text || ''}"""

Setting:
${loc?.description || normalizedSetting || scene.setting || 'No specific location provided.'}

Time of day:
${scene.timeOfDay || 'unspecified'}

Weather:
${scene.weatherCondition || 'unspecified'}

Spatial role:
${scene.spatialRole || 'unspecified'}

Spatial continuity:
${scene.spatialContinuity || 'none'}

Previous scene context:
${previousScene ? JSON.stringify({
  text: previousScene.text || '',
  summary: previousScene.summary || '',
  setting: previousScene.setting || '',
  weatherCondition: previousScene.weatherCondition || '',
  wardrobeContinuity: previousScene.wardrobeContinuity || '',
  focusCharacters: previousScene.focusCharacters || [],
  backgroundPresence: previousScene.backgroundPresence || '',
  timeOfDay: previousScene.timeOfDay || '',
  visualPromptSeed: previousScene.visualPromptSeed || '',
}) : 'none'}

Next scene context:
${nextScene ? JSON.stringify({
  text: nextScene.text || '',
  summary: nextScene.summary || '',
  setting: nextScene.setting || '',
  weatherCondition: nextScene.weatherCondition || '',
  wardrobeContinuity: nextScene.wardrobeContinuity || '',
  focusCharacters: nextScene.focusCharacters || [],
  backgroundPresence: nextScene.backgroundPresence || '',
  timeOfDay: nextScene.timeOfDay || '',
}) : 'none'}`
}

function buildSceneContextRefreshPrompt(scene, projectData, context = {}) {
  const { characters = [] } = projectData
  const locations = getAllLocations(projectData)
  const previousScene = context.previousScene || null
  const nextScene = context.nextScene || null
  const selectedMentioned = findSelectedMentionedCharacters(scene, projectData)
  const deselectedMentioned = findDeselectedMentionedCharacters(scene, projectData)
  const shotRole = buildShotRoleGuidance(scene, projectData, context)
  const currentSpatialGroup = scene.spatialGroupId || ''
  const adjacentSpatialGroup = previousScene?.spatialGroupId || nextScene?.spatialGroupId || ''

  return `You are refreshing scene metadata for an image generation pipeline.

Analyze the Korean scene text and return ONLY the block format shown below.

Goals:
- identify which known characters are actually present in this scene
- separate who is the dramatic focus, who is secondary visible support, and who should stay off-screen or implied
- choose the best matching known location when possible
- infer the time of day
- infer the weather condition
- assign the best spatial role inside the sequence
- preserve wardrobe continuity for distinctive garments and costume states
- refine the shot so the main beat is visually specific
- write a rich English visual prompt seed for image generation

Rules:
- Prefer names from the provided known character list and known location list.
- If a location matches a known location, return that exact known location name in setting_name.
- Even when the scene text does not literally name the place, infer the best matching known location from the action, props, atmosphere, and surrounding scene context.
- If Current selected characters is an empty array, return an empty characters array.
- If Current selected characters is an empty array, make visual_prompt_seed non-character-centric by focusing on environment, objects, traces, symbolism, empty space, or implied action.
- When no characters are selected, avoid introducing visible named characters unless the current scene text explicitly requires them on screen.
- If Current selected characters is non-empty, keep the output characters within that selected set.
- If Current selected characters is non-empty, prefer using those exact known names in visual_prompt_seed instead of generic phrases like "a young girl" or "a woman".
- If Current selected characters is non-empty and the current scene can plausibly include one of them without contradicting the script, make at least one selected character clearly visible or clearly implied as the narrative subject.
- If Current selected characters is non-empty and the beat can naturally include one of them on screen, prefer a small but clearly visible figure, medium-distant full body, or another readable visible staging before using POV, silhouette, edge fragment, or purely off-screen implication.
- Do not default to a vague side profile, hair fragment, or barely-there silhouette when a selected character could appear more clearly without harming the composition.
- If Current selected characters is non-empty but the shot should remain object-led or environment-led, connect the shot explicitly to the selected character through named POV, named off-screen presence, named hand detail, named gaze target, or named ownership of the object or space.
- Do NOT treat a named character as visually present only because the text mentions that person's letter, news, memory, voice, photo, ownership, or reported speech.
- Examples: "sister's letter", "news that sister is returning", or "thinking about mother" should not by themselves place that named character in CHARACTERS, FOCUS_CHARACTERS, or SUPPORTING_CHARACTERS.
- If Current selected characters is non-empty, visual_prompt_seed may still stage them cinematically with back view, silhouette, over-the-shoulder, distant small figure, cropped body, hands only, hair only, or clothing detail, but only after considering clearer visible staging first when plausible.
- If Current selected characters is non-empty, a selected character does not need to be fully visible on screen, but they should not be reduced to a trace when the scene could naturally support a visible on-screen appearance.
- Interpret toggles with these narrative rules:
  1. selected + explicitly named in current script text -> visible by default
  2. selected + not explicitly named but plausibly present -> prefer a tasteful small readable visible presence before POV, silhouette, or fragment
  3. deselected + explicitly named in current script text -> preserve the relationship through off-screen, implied target, POV, or non-identifiable edge presence before full omission
  4. deselected + not explicitly named -> omit by default unless continuity strongly benefits
- If showing or hiding a character would break the scripted action, preserve the action logic first and solve the visibility through framing rather than contradiction.
- If Current selected characters is non-empty, unselected contextual people may still appear only as anonymous, non-identifiable background presence when needed for crowd continuity, room continuity, or cinematic realism.
- If Current selected characters is non-empty, do not let unselected background people become identifiable named characters or become the shot focus.
- For deselected characters, use this priority: omit completely when not needed, then off-screen presence, then POV implication, then edge-of-frame silhouette/fragment, then anonymous background continuity, and only lastly an anonymous spatial stand-in.
- If a deselected character is only the target of another character's gaze, prefer off-screen space or POV before inventing a visible anonymous replacement.
- If the script explicitly names a deselected character, preserve that relationship but keep the named character off-screen, in POV, or as an edge-of-frame non-identifiable hint whenever possible.
- Do NOT invent a centered anonymous seated replacement for an explicitly named deselected character.
- If Current selected characters is empty, any human presence in visual_prompt_seed must remain anonymous and non-identifiable.
- When no characters are selected, do not describe recognizable face, signature hairstyle, signature costume, or any character-specific identifying traits.
- Preserve believable room density for shared-space scenes such as meals, gatherings, and meetings. Do not collapse a socially populated scene into an empty room around a single selected character unless the script explicitly requires solitude.
- In shared-space scenes, anonymous seated figures, shoulders, backs, silhouettes, hands, and partial bodies may be used to preserve occupancy without violating character selection.
- If the script says a character is looking at a target, that gaze direction must remain physically clear in visual_prompt_seed. Do not front-face the character toward camera if it breaks the gaze target.
- If the script says a character moves toward a person, doorway, boat, or object, keep the movement vector aimed toward that target instead of toward the viewer.
- If both a reaction face and the viewed target matter, prefer profile, 3/4, over-the-shoulder, split-plane, or diagonal staging before breaking the action logic.
- If a letter, note, photograph, or similar object contains story-relevant information, visual_prompt_seed must stage the readable or informative side, not the blank back side.
- Do NOT sacrifice object readability, gaze direction, or motion direction merely to obtain a prettier front-facing portrait.
- Return focus_characters as the named characters the shot should emphasize most strongly.
- Return supporting_characters as named characters who may remain visible but secondary.
- Return offscreen_characters as named characters who should remain implied, off-screen, at the doorway, in POV, or only partially hinted.
- Return background_presence as one of: none, anonymous_sparse, occupied_room, anonymous_group, crowd.
- Return wardrobe_continuity as a short English note that preserves memorable clothing logic across adjacent scenes.
- Return shot_refinement as a short English note describing the intended framing emphasis for this exact beat.
- When the scene implies an off-screen eyeline toward a deselected but explicitly mentioned character, prefer an off-screen eyeline shot over a face-to-face on-screen staging.
- Explicit scripted actions, gaze targets, and character relationships are mandatory and must be preserved.
- Do not let cinematic interpretation contradict a clearly stated action in the script.
- If the current scene text is short or ambiguous, use adjacent scene context to preserve continuity.
- If the previous scene is clearly the same continuous moment, inherit its time_of_day unless the current text explicitly changes it.
- If the previous or next scene clearly establishes weather and the current scene is the same continuous moment, inherit that weather_condition unless the text explicitly changes it.
- Weather continuity matters even indoors. Preserve rain, storm, fog, or overcast conditions through windows, light, dampness, or visible traces when appropriate.
- If a following scene explicitly says a character enters the room, takes a seat, or changes position, do not place that character in that later position too early in the current scene.
- Preserve blocking continuity when adjacent scenes imply the same ongoing moment. If characters were seated at a meal table, keep them seated unless the script explicitly changes the staging.
- If the scene remains in the same setting or spatial group as adjacent shots, preserve core background structure, key props, weather/time continuity, and spatial logic.
- If the scene clearly changes location or spatial group, do NOT carry over unrelated props, furniture, background objects, or room layout from the adjacent scene.
- When character selection changes, re-evaluate focus/support/offscreen roles using the current scene text first, but keep valid place/time/weather continuity when the beat is still in the same ongoing moment.
- Rebuild visual_prompt_seed from the current scene text. Do not reuse an older whole-scene description when this scene was later split into a smaller beat.
- visual_prompt_seed must be detailed and cinematic, around 4-6 sentences.
- Include subjects, action, pose, facial expression, framing, environment, props, lighting, mood, and atmosphere.
- If the scene is a continuation of a previous scene, preserve visual continuity when the text supports it.
- Do not invent unrelated characters or places.
- visual_prompt_seed must end with complete sentences and must never stop mid-sentence.
- For camera_directive:
  · shot_size: one of extreme_close_up | close_up | medium_shot | full_shot | establishing_shot
  · camera_angle: one of eye_level | high_angle | low_angle | over_the_shoulder | first_person_pov
  · MANDATORY: set camera_angle to "first_person_pov" when a character reads, holds, or examines a letter/photo/document/book/screen up close.
  · focus_target_id: character name, prop name, or specific environment element — NEVER leave blank or use "none".
  · focus_target_type: "character" | "prop" | "environment"
  · optical_depth: for first_person_pov shots write e.g. "Extreme foreground letter, blurred soft background". Empty string otherwise.
- For physical_interactions — one entry per active subject:
  · subject_id: character name. If the grammatical subject is a vehicle or object (e.g. "자전거가 달려왔다"), infer the human operator and use "unspecified_human". NEVER omit.
  · target_id: name of person/prop being acted upon, or "none".
  · contact_points: exact grip/hold/touch state (e.g. "hands firmly gripping handlebars, leaning forward over the frame"). Empty string if no physical contact.
  · spatial_vector: ALWAYS required. Camera-relative direction:
    - Character moving away from viewer → "moving away from camera along Z-axis"
    - Character approaching something off-screen → "moving away from camera along Z-axis toward [target]"
    - Side movement → "moving left-to-right across frame" or "moving right-to-left across frame"
    - Gaze at something → "gaze directed off-screen [left/right/down] toward [target]"
    - Looking at held object → "gaze and attention directed downward onto held [object]"
  · Leave physical_interactions empty ([]) only when truly no characters or implied humans are present.
- Do NOT return JSON.
- Do NOT start with { or [.
- Return only this block format:

===SCENE_CONTEXT===
CHARACTERS: character_a | character_b
SETTING_NAME: known location name or concise inferred place
WEATHER_CONDITION: none|clear|cloudy|overcast|rain|storm|snow|fog
SPATIAL_GROUP_ID: stable space group id
SPATIAL_ROLE: interior|threshold|corridor|exterior|approach|insert|pov|reaction
FOCUS_CHARACTERS: character_a | character_b
SUPPORTING_CHARACTERS: character_a | character_b
OFFSCREEN_CHARACTERS: character_a | character_b
BACKGROUND_PRESENCE: none|anonymous_sparse|occupied_room|anonymous_group|crowd
TIME_OF_DAY: dawn|morning|day|afternoon|evening|night
[SUMMARY]
short Korean summary
[/SUMMARY]
[SPATIAL_CONTINUITY]
short Korean continuity note
[/SPATIAL_CONTINUITY]
[WARDROBE_CONTINUITY]
short English wardrobe continuity note
[/WARDROBE_CONTINUITY]
[SHOT_REFINEMENT]
short English shot emphasis note
[/SHOT_REFINEMENT]
[VISUAL_PROMPT_SEED]
detailed English scene description
[/VISUAL_PROMPT_SEED]
[CAMERA_DIRECTIVE]
SHOT_SIZE: medium_shot
CAMERA_ANGLE: eye_level
FOCUS_TARGET_ID: character or prop name
FOCUS_TARGET_TYPE: character
OPTICAL_DEPTH:
[/CAMERA_DIRECTIVE]
[PHYSICAL_INTERACTIONS]
subject_id | target_id | contact_points | spatial_vector
[/PHYSICAL_INTERACTIONS]

Known characters (variant state applied where assigned):
${JSON.stringify(characters.map(c => ({ name: c.name, description: resolveCharacterDescription(c, scene) })))}

Known locations:
${JSON.stringify(locations.map(l => ({ name: l.name, description: l.description })))}

${(() => { const filled = (projectData.backgrounds || []).filter(b => b.description && b.description.trim()); return filled.length > 0 ? `Worldview context: ${filled.map(b => b.description.trim()).join('; ')}. Architecture, environment, and anonymous extras must match this era. Named characters' explicit descriptions take precedence.\n` : '' })()}Current selected characters:
${JSON.stringify(scene.characters || [])}

Current planner state:
${JSON.stringify({
  focusCharacters: scene.focusCharacters || [],
  supportingCharacters: scene.supportingCharacters || [],
  offscreenCharacters: scene.offscreenCharacters || [],
  backgroundPresence: scene.backgroundPresence || '',
  wardrobeContinuity: scene.wardrobeContinuity || '',
  shotRefinement: scene.shotRefinement || '',
}, null, 2)}

Deselected but explicitly mentioned characters:
${JSON.stringify(deselectedMentioned.map((char) => char.name))}

Selected and explicitly mentioned characters:
${selectedMentioned.length > 0 ? JSON.stringify(selectedMentioned.map((char) => char.name)) : 'none'}

Preferred shot role:
${shotRole || 'none'}

Current spatial continuity state:
${JSON.stringify({
  currentSpatialGroup,
  adjacentSpatialGroup,
  currentSetting: scene.setting || '',
  previousSetting: previousScene?.setting || '',
  nextSetting: nextScene?.setting || '',
}, null, 2)}

Previous scene context:
${previousScene ? JSON.stringify({
  text: previousScene.text || '',
  summary: previousScene.summary || '',
  setting: previousScene.setting || '',
  weatherCondition: previousScene.weatherCondition || '',
  spatialRole: previousScene.spatialRole || '',
  spatialContinuity: previousScene.spatialContinuity || '',
  wardrobeContinuity: previousScene.wardrobeContinuity || '',
  focusCharacters: previousScene.focusCharacters || [],
  backgroundPresence: previousScene.backgroundPresence || '',
  timeOfDay: previousScene.timeOfDay || '',
  visualPromptSeed: previousScene.visualPromptSeed || '',
}) : 'none'}

Next scene context:
${nextScene ? JSON.stringify({
  text: nextScene.text || '',
  summary: nextScene.summary || '',
  setting: nextScene.setting || '',
  weatherCondition: nextScene.weatherCondition || '',
  spatialRole: nextScene.spatialRole || '',
  spatialContinuity: nextScene.spatialContinuity || '',
  wardrobeContinuity: nextScene.wardrobeContinuity || '',
  focusCharacters: nextScene.focusCharacters || [],
  backgroundPresence: nextScene.backgroundPresence || '',
  timeOfDay: nextScene.timeOfDay || '',
}) : 'none'}

Scene text:
"""${scene.text || ''}"""`
}

// ─── API 전송용 프롬프트 빌드 (CHARACTER 블록만 활성 캐릭터로 재구성) ────────────
// scene.prompt(사용자 편집본)를 베이스로 쓰고, CHARACTER CONSISTENCY REQUIREMENTS
// 블록만 scene.characters(활성 캐릭터)로 교체. 표시용 프롬프트는 건드리지 않음.
function buildApiPrompt(scene, projectData, mode = 'full', context = {}) {
  const { characters = [] } = projectData

  // 활성 캐릭터 기준 CHARACTER 블록 재구성 (배리언트 설명 우선 적용)
  const sceneChars = (scene.characters || [])
    .map(name => characters.find(c => charNamesMatch(c.name, name)))
    .filter(Boolean)
  const interaction = describeCharInteraction(scene.text, scene.characters || [])

  const newCharBlock = sceneChars.length > 0
    ? `CHARACTER CONSISTENCY REQUIREMENTS:\nThe following characters appear in this scene. Maintain consistent appearance:\n${sceneChars.map(c => `- ${c.name}: ${resolveCharacterDescription(c, scene)}`).join('\n')}${interaction ? `\nINTERACTION: ${interaction}` : ''}`
    : interaction ? `CHARACTER INTERACTION: ${interaction}` : null

  // 베이스: 저장된 프롬프트(사용자 편집 포함) 또는 새로 빌드
  const basePrompt = scene.prompt || buildSceneImagePrompt(scene, projectData, mode, context)
  const internalBlocks = buildInternalPromptSections(scene, projectData, context)
  const assembled = composeApiPrompt(basePrompt, newCharBlock, internalBlocks)
  return applyCameraOverride(assembled, scene)
}

// ─── 참조 이미지 수집 ──────────────────────────────────────────────────────────
// 캐릭터 있는 장면: 캐릭터 시트만 (인물당 1장, 스타일 참조 제외)
// 캐릭터 없는 장면: custom 스타일이면 첫 번째 참조 이미지 1장만
function collectRefImages(scene, projectData) {
  const characters = projectData.characters || []
  const sceneCharNames = scene.characters || []
  const customStyleRefs = projectData.style === 'custom'
    ? (projectData.customImagePreviews || []).slice(0, 1)
    : []

  if (sceneCharNames.length > 0) {
    const charImages = sceneCharNames
      .map(name => {
        const char = characters.find(c => charNamesMatch(c.name, name))
        if (!char?.combinedSheet?.splits) return null
        const splits = char.combinedSheet.splits
        return splits.neutral || Object.values(splits)[0] || null
      })
      .filter(Boolean)

    if (charImages.length > 0 && customStyleRefs.length > 0) {
      return { images: [...customStyleRefs, ...charImages], type: 'custom style + character sheets' }
    }

    if (charImages.length > 0) {
      return { images: charImages, type: '캐릭터 시트' }
    }
  }

  // 캐릭터 없거나 시트 미생성: custom 스타일 참조 이미지 1장
  if (projectData.style === 'custom') {
    const previews = customStyleRefs
    if (previews.length > 0) return { images: [previews[0]], type: '스타일 참조(1장)' }
  }

  return { images: [], type: '없음' }
}

function IconBtn({ onClick, title, children, className = '' }) {
  return (
    <button onClick={onClick} title={title}
      className={`p-1.5 rounded-lg transition-colors text-gray-500 hover:text-gray-200 hover:bg-gray-700 ${className}`}>
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>{children}</svg>
    </button>
  )
}

// ─── 장면 카드 ────────────────────────────────────────────────────────────────
function SceneCard({ scene, index, projectData, onGenerate, onGenerateHD, onUpdate, onDelete, apiKey, isGenerating, onManageChars, onSplit }) {
  const [showPrompt, setShowPrompt]       = useState(false)
  const [promptVal, setPromptVal]         = useState(scene.prompt || '')
  const [promptDirty, setPromptDirty]     = useState(false)
  const [hovered, setHovered]             = useState(false)
  const [editingText, setEditingText]     = useState(false)
  const [textVal, setTextVal]             = useState(scene.text || '')
  const [seedRegenerating, setSeedRegen]  = useState(false)
  const [previewOpen, setPreviewOpen]     = useState(false)
  const textAreaRef = useRef(null)

  // 부모 값 변경 시 동기화 (프롬프트 편집 중이 아닐 때만)
  useEffect(() => {
    if (!showPrompt || !promptDirty) {
      setPromptVal(scene.prompt || '')
      setPromptDirty(false)
    }
  }, [scene.prompt])
  useEffect(() => { setTextVal(scene.text || '') }, [scene.text])

  const ratio = projectData.ratio || '16:9'
  const [rw, rh] = ratio.split(':').map(Number)
  const aspectPct = `${(rh / rw * 100).toFixed(2)}%`

  const hasImage  = !!scene.generatedImage
  const isError   = scene.imageStatus === 'error'

  const handlePropTextAnchor = (propId, text) => {
    const updated = { ...(scene.prop_text_anchors || {}) }
    if (!text.trim()) delete updated[propId]
    else updated[propId] = text.trim()
    onUpdate({ ...scene, prop_text_anchors: updated })
  }

  const handleToggleChar = (name) => {
    const active = (scene.characters || []).includes(name)
    const newChars = active
      ? (scene.characters || []).filter(n => n !== name)
      : [...(scene.characters || []), name]
    const updatedScene = {
      ...scene,
      characters: newChars,
      sceneContextNeedsRefresh: true,
      characterPromptNeedsRefresh: true,
    }
    onUpdate({
      characters: newChars,
      focusCharacters: [],
      supportingCharacters: [],
      offscreenCharacters: [],
      backgroundPresence: '',
      shotRefinement: '',
      visualPromptSeed: scene.visualPromptSeed || '',
      prompt: buildSceneImagePrompt(updatedScene, projectData),
      sceneContextNeedsRefresh: true,
      characterPromptNeedsRefresh: true,
      characterSelectionLocked: true,
    })
  }

  const handleTextSave = async () => {
    const newText = textVal.trim()
    setEditingText(false)
    if (newText === scene.text) return

    // 즉시 텍스트 저장 + 현재 seed로 프롬프트 즉시 재빌드
    onUpdate({
      text: newText,
      textModified: !!scene.generatedImage,
      is_manually_edited: true,
      prompt: buildSceneImagePrompt({ ...scene, text: newText }, projectData),
    })

    // AI로 visualPromptSeed 재생성 → 프롬프트 자동 갱신
    if (apiKey && newText) {
      setSeedRegen(true)
      try {
        const seedPrompt = `You are an art director. Convert this Korean script excerpt to a concise English visual description for image generation (2-3 sentences). Who is present, what is happening, key visuals, mood. English only.\n\n"${newText}"`
        const newSeed = await generateText({ prompt: seedPrompt, apiKey, maxOutputTokens: 512 })
        const updated = { ...scene, text: newText, visualPromptSeed: newSeed }
        onUpdate({
          visualPromptSeed: newSeed,
          prompt: buildSceneImagePrompt(updated, projectData),
          textModified: !!scene.generatedImage,
        })
      } catch {
        const updated = { ...scene, text: newText }
        onUpdate({ prompt: buildSceneImagePrompt(updated, projectData) })
      } finally {
        setSeedRegen(false)
      }
    }
  }

  const handleSplit = () => {
    if (!editingText) {
      // 편집 모드 진입 후 커서 위치 선택 안내
      setEditingText(true)
      return
    }
    // 커서 위치에서 분할
    const pos = textAreaRef.current?.selectionStart ?? Math.floor(textVal.length / 2)
    const firstPart = textVal.slice(0, pos).trimEnd()
    const secondPart = textVal.slice(pos).trimStart()
    if (!firstPart || !secondPart) return
    onSplit(firstPart, secondPart)
    setEditingText(false)
  }

  const handleDownload = () => {
    const a = document.createElement('a')
    a.href = scene.generatedImage
    a.download = `scene_${String(index + 1).padStart(2, '0')}.png`
    a.click()
  }

  const handleSavePrompt = () => {
    onUpdate({ prompt: promptVal.trim(), is_manually_edited: true })
    setPromptDirty(false)
    setShowPrompt(false)
  }

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl flex flex-col sm:flex-row hover:border-gray-700 transition-colors">

      {/* 왼쪽: 이미지 영역 */}
      <div className="sm:w-72 flex-shrink-0 relative bg-gray-800 overflow-hidden rounded-t-2xl sm:rounded-t-none sm:rounded-l-2xl"
        style={{ paddingBottom: `min(${aspectPct}, 180px)` }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <div className="absolute inset-0 flex items-center justify-center">
          {hasImage ? (
            <img
              src={scene.generatedImage}
              alt={`장면 ${index + 1}`}
              className="w-full h-full object-cover cursor-zoom-in"
              onClick={() => setPreviewOpen(true)}
            />
          ) : isGenerating ? (
            <div className="flex flex-col items-center gap-2">
              <div className="relative w-8 h-8">
                <div className="absolute inset-0 rounded-full border-3 border-gray-700" />
                <div className="absolute inset-0 rounded-full border-3 border-brand-500 border-t-transparent animate-spin" style={{borderWidth:'3px'}} />
              </div>
              <span className="text-xs text-gray-500">생성 중...</span>
            </div>
          ) : isError ? (
            <div className="text-center px-4">
              <div className="text-2xl mb-1">⚠️</div>
              <p className="text-xs text-red-400 mb-2">{scene.imageError?.slice(0, 80)}</p>
              <button onClick={onGenerate} className="text-xs px-3 py-1 rounded-lg bg-red-900/30 border border-red-700/40 text-red-400 hover:bg-red-900/50">
                다시 시도
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-xl border-2 border-dashed border-gray-700 flex items-center justify-center text-gray-700">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                </svg>
              </div>
              <button onClick={onGenerate}
                className="text-xs px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-medium transition-colors">
                이미지 생성
              </button>
            </div>
          )}

          {/* hover 오버레이 (이미지 있을 때) */}
          {hasImage && hovered && !isGenerating && (
            <div
              className="absolute inset-0 bg-black/50 flex items-center justify-center gap-2 cursor-zoom-in"
              onClick={() => setPreviewOpen(true)}
            >
              <button onClick={(e) => { e.stopPropagation(); onGenerate() }}
                className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-sm">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                다시 그리기
              </button>
              <button onClick={(e) => { e.stopPropagation(); handleDownload() }}
                className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-sm">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                다운로드
              </button>
            </div>
          )}
        </div>

        {/* 씬 번호 뱃지 */}
        <div className="absolute top-2 left-2 w-6 h-6 rounded-md bg-black/60 flex items-center justify-center text-xs font-bold text-gray-300">
          {index + 1}
        </div>

        {/* 삭제 버튼 */}
        <button
          onClick={onDelete}
          title="장면 삭제"
          className="absolute top-2 right-2 w-6 h-6 rounded-md bg-black/60 flex items-center justify-center text-gray-500 hover:text-red-400 hover:bg-black/80 transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {previewOpen && hasImage && (
          <div
            className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setPreviewOpen(false)}
          >
            <button
              onClick={() => setPreviewOpen(false)}
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-black/50 border border-white/10 text-white hover:bg-black/70 transition-colors flex items-center justify-center"
              aria-label="미리보기 닫기"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <div
              className="relative max-w-[92vw] max-h-[92vh] flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={scene.generatedImage}
                alt={`장면 ${index + 1} 크게 보기`}
                className="max-w-[92vw] max-h-[92vh] w-auto h-auto object-contain rounded-xl shadow-2xl"
              />
            </div>
          </div>
        )}
      </div>

      {/* 오른쪽: 정보 영역 */}
      <div className="flex-1 p-4 flex flex-col gap-3 min-w-0">
        {/* 대본 텍스트 (클릭 편집) */}
        {editingText ? (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-gray-600">커서를 분할할 위치에 클릭한 후 ✂ 분할을 누르세요.</p>
            <textarea
              ref={textAreaRef}
              value={textVal}
              onChange={e => setTextVal(e.target.value)}
              autoFocus
              rows={4}
              className="w-full bg-gray-800 border border-brand-500 rounded-xl px-3 py-2.5 text-sm text-gray-200 leading-relaxed focus:outline-none resize-none"
            />
            <div className="flex gap-2 justify-end">
              <button onClick={() => { setTextVal(scene.text || ''); setEditingText(false) }}
                className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-500 hover:text-gray-300">
                취소
              </button>
              <button onClick={handleSplit}
                className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-brand-300 hover:border-brand-700/50 transition-colors">
                ✂ 분할
              </button>
              <button onClick={handleTextSave}
                className="text-xs px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white">
                저장
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-start justify-between gap-2">
              <p
                onClick={() => setEditingText(true)}
                title="클릭하여 편집"
                className="flex-1 text-sm text-gray-200 leading-relaxed cursor-text hover:bg-gray-800/50 rounded-lg px-1.5 py-1 -mx-1.5 -my-1 transition-colors"
              >{scene.text}</p>
              <button
                onClick={handleSplit}
                title="커서 위치에서 장면 분할"
                className="flex-shrink-0 text-xs text-gray-600 hover:text-brand-400 px-2 py-0.5 rounded border border-gray-800 hover:border-brand-700/50 transition-colors mt-0.5 whitespace-nowrap"
              >✂ 분할</button>
            </div>
            {seedRegenerating && (
              <p className="mt-2 text-xs text-brand-400 flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 animate-spin flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                프롬프트 자동 재생성 중...
              </p>
            )}
            {!seedRegenerating && scene.textModified && hasImage && (
              <p className="mt-2 text-xs text-amber-400 flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z" />
                </svg>
                대본이 수정되었습니다. 다시 그리기를 눌러 이미지를 갱신하세요.
              </p>
            )}
            {scene.sceneContextNeedsRefresh && (
              <p className="mt-2 text-xs text-amber-400 flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0 3.75h.007v.008H12v-.008zm8.25-.75a8.25 8.25 0 11-16.5 0 8.25 8.25 0 0116.5 0z" />
                </svg>
                대본 변경됨 - 장면 설명, 장소, 시간 재분석 필요
              </p>
            )}
            {scene.characterPromptNeedsRefresh && (
              <p className="mt-2 text-xs text-amber-400 flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0 3.75h.007v.008H12v-.008zm8.25-.75a8.25 8.25 0 11-16.5 0 8.25 8.25 0 0116.5 0z" />
                </svg>
                캐릭터 변경됨 - 프롬프트 갱신 필요
              </p>
            )}
          </div>
        )}

        {/* 등장인물 토글 — 전체 인물 표시, 클릭으로 활성/비활성 */}
        {(projectData.characters || []).length > 0 && (
          <div>
            <div className="flex flex-wrap gap-1.5">
              {(projectData.characters || []).map(c => {
                const active = (scene.characters || []).includes(c.name)
                return (
                  <button
                    key={c.id || c.name}
                    onClick={() => handleToggleChar(c.name)}
                    className={`inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full border transition-all duration-150 ${
                      active
                        ? 'bg-brand-700/30 border-brand-500 text-brand-300 hover:bg-brand-700/50'
                        : 'bg-transparent border-gray-700 text-gray-600 hover:border-gray-600 hover:text-gray-500'
                    }`}
                  >
                    {active ? '👤' : '○'} {c.name}
                  </button>
                )
              })}
            </div>
            <button onClick={onManageChars}
              className="mt-1.5 text-xs text-gray-700 hover:text-gray-500 transition-colors">
              인물 관리 →
            </button>
            <p className="mt-1.5 text-xs text-gray-600">
              이미지 프롬프트는 인물 토글을 바꾼 뒤 <span className="text-gray-500">다시 그리기</span>를 누를 때 갱신됩니다.
            </p>
          </div>
        )}

        {/* 텍스트 앵커 입력 — 클로즈업 + TEXT_BEARING_RE 매칭 소품이 있을 때만 표시 */}
        {(() => {
          const textBearingProps = (scene.props_in_scene || [])
            .map(pid => (projectData.props || []).find(p => p.prop_id === pid))
            .filter(Boolean)
            .filter(p => TEXT_BEARING_RE.test(p.name))
          if (textBearingProps.length === 0) return null
          return (
            <div className="flex flex-col gap-1">
              {textBearingProps.map(p => (
                <div key={`anchor-${p.prop_id}`} className="flex items-center gap-1.5">
                  <span className="text-xs text-gray-600 whitespace-nowrap shrink-0">{p.name} 텍스트:</span>
                  <input
                    type="text"
                    value={(scene.prop_text_anchors || {})[p.prop_id] || ''}
                    onChange={e => handlePropTextAnchor(p.prop_id, e.target.value)}
                    placeholder="1-3 English words (e.g. Dear Miriam)"
                    maxLength={40}
                    className="flex-1 text-xs bg-gray-800 border border-gray-700 rounded-lg px-2 py-0.5 text-gray-300 placeholder-gray-600 focus:outline-none focus:border-brand-500 min-w-0"
                  />
                </div>
              ))}
              <p className="text-xs text-gray-700">클로즈업 씬에서 렌더링할 텍스트 앵커. 비워두면 판독 불가 필기체로 처리.</p>
            </div>
          )
        })()}

        {/* 장소 + 시간대 (읽기 전용) */}
        {(scene.setting || scene.timeOfDay || scene.weatherCondition) && (
          <div className="flex items-center gap-2 text-xs text-gray-600">
            {scene.setting && <span>📍 {scene.setting}</span>}
            {scene.setting && scene.timeOfDay && <span>·</span>}
            {scene.timeOfDay && <span>🕐 {scene.timeOfDay}</span>}
            {(scene.setting || scene.timeOfDay) && scene.weatherCondition && <span>·</span>}
            {scene.weatherCondition && <span>☁ {scene.weatherCondition}</span>}
          </div>
        )}

        {/* 프롬프트 보기/편집 */}
        <div>
          <button onClick={() => setShowPrompt(s => !s)}
            className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-gray-400 transition-colors">
            <svg className={`w-3.5 h-3.5 transition-transform ${showPrompt ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
            프롬프트 {showPrompt ? '접기' : '보기/편집'}
          </button>
          {showPrompt && (
            <div className="mt-2 flex flex-col gap-2">
              <textarea
                value={promptVal}
                onChange={e => { setPromptVal(e.target.value); setPromptDirty(true) }}
                rows={8}
                className="w-full bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-xs text-gray-300 font-mono leading-relaxed focus:outline-none focus:border-brand-500 resize-none"
              />
              {promptDirty && (
                <p className="text-xs text-amber-400 flex items-center gap-1.5">
                  <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z" />
                  </svg>
                  프롬프트가 수정되었습니다. 저장 후 다시 그리기를 눌러 이미지를 갱신하세요.
                </p>
              )}
              <div className="flex gap-2 justify-end">
                <button onClick={() => { setPromptVal(scene.prompt || ''); setPromptDirty(false); setShowPrompt(false) }}
                  className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-500 hover:text-gray-300">
                  취소
                </button>
                <button onClick={handleSavePrompt}
                  className="text-xs px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white">
                  저장
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 개별 생성/재생성 버튼 */}
        {!showPrompt && (
          <div className="mt-auto flex items-center justify-between gap-2">
            {hasImage && (
              <button onClick={handleDownload}
                className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-gray-400 transition-colors flex-shrink-0">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                다운로드
              </button>
            )}
            <div className="ml-auto flex items-center gap-2">
              {/* 고화질(2K) 생성 버튼 */}
              {hasImage && !isGenerating && (
                <button onClick={onGenerateHD}
                  className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl font-medium bg-amber-900/30 border border-amber-700/50 text-amber-400 hover:bg-amber-900/50 transition-colors">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                  2K 고화질
                </button>
              )}
              <button onClick={onGenerate} disabled={isGenerating}
                className={`flex items-center gap-1.5 text-xs px-4 py-2 rounded-xl font-medium transition-all
                  ${isGenerating
                    ? 'bg-gray-800 text-gray-600 border border-gray-700 cursor-not-allowed'
                    : hasImage
                      ? 'bg-gray-800 border border-gray-700 text-gray-400 hover:border-gray-600 hover:text-gray-200'
                      : 'bg-brand-600 hover:bg-brand-500 text-white shadow-md shadow-brand-600/20'
                  }`}>
                {isGenerating ? (
                  <><svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>생성 중</>
                ) : hasImage ? '다시 그리기' : '이미지 생성'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── 메인 Step 5 컴포넌트 ─────────────────────────────────────────────────────
export default function Step5Studio({ data, onChange, onPrev, apiKey }) {
  // render-time sanitize: 마이그레이션 미완료·AI 출력 오류 등으로 발생할 수 있는
  // 구조적 결함을 조용히 정제한 뒤 렌더링에 사용. 원본 data는 변경하지 않음.
  const projectData  = validateProjectData(data)
  const scenes       = projectData.scenes || []
  const [generatingIds, setGeneratingIds] = useState(new Set())
  const [showCharModal, setShowCharModal] = useState(false)
  const [isQueueRunning, setIsQueueRunning] = useState(false)
  const shouldStopRef = useRef(false)
  const initialContextRefreshRef = useRef(false)
  const [showExport, setShowExport]       = useState(false)
  const [exportMsg,  setExportMsg]        = useState(null)
  const loadFileRef = useRef(null)

  const generatedCount = scenes.filter(s => s.generatedImage).length

  // 프롬프트 초기화 (마운트 시 prompt가 없는 장면에 자동 생성)
  useEffect(() => {
    const needsInit = scenes.some(s => !s.prompt)
    if (!needsInit) return
    onChange(prev => ({
      ...prev,
      scenes: prev.scenes.map(s => ({
        imageStatus: 'idle',
        imageError: null,
        generatedImage: null,
        ...s,
        prompt: s.prompt || buildSceneImagePrompt(s, prev),
      }))
    }))
  }, []) // eslint-disable-line

  // 씬 업데이트 (함수형 업데이트로 stale closure 방지)
  const updateScene = useCallback((id, updates) => {
    onChange(prev => ({
      ...prev,
      scenes: prev.scenes.map(s => s.id === id ? { ...s, ...updates } : s)
    }))
  }, [onChange])

  const refreshSceneContext = useCallback(async (sceneId) => {
    if (!apiKey) return null
    const scene = projectData.scenes?.find(s => s.id === sceneId)
    if (!scene || !scene.text) return scene || null

    const sceneIndex = projectData.scenes?.findIndex(s => s.id === sceneId) ?? -1
    const sceneContext = {
      previousScene: sceneIndex > 0 ? projectData.scenes?.[sceneIndex - 1] : null,
      nextScene: sceneIndex >= 0 ? projectData.scenes?.[sceneIndex + 1] : null,
    }

    const contextPrompt = buildSceneContextRefreshPrompt(scene, projectData, sceneContext)
    const rawContext = await generateText({ prompt: contextPrompt, apiKey, maxOutputTokens: 3072 })
    const parsed = parseSceneContextRefreshResponse(rawContext)
    const refreshedScene = buildRefreshedSceneState(scene, parsed, projectData)

    updateScene(sceneId, {
      summary: refreshedScene.summary,
      characters: refreshedScene.characters,
      setting: refreshedScene.setting,
      weatherCondition: refreshedScene.weatherCondition,
      spatialGroupId: refreshedScene.spatialGroupId,
      spatialRole: refreshedScene.spatialRole,
      spatialContinuity: refreshedScene.spatialContinuity,
      focusCharacters: refreshedScene.focusCharacters,
      supportingCharacters: refreshedScene.supportingCharacters,
      offscreenCharacters: refreshedScene.offscreenCharacters,
      backgroundPresence: refreshedScene.backgroundPresence,
      wardrobeContinuity: refreshedScene.wardrobeContinuity,
      shotRefinement: refreshedScene.shotRefinement,
      timeOfDay: refreshedScene.timeOfDay,
      visualPromptSeed: refreshedScene.visualPromptSeed,
      prompt: buildSceneImagePrompt(refreshedScene, projectData),
      sceneContextNeedsRefresh: false,
      characterPromptNeedsRefresh: refreshedScene.characterPromptNeedsRefresh,
    })

    return refreshedScene
  }, [apiKey, data, updateScene])

  // 단일 장면 생성
  useEffect(() => {
    if (!apiKey || initialContextRefreshRef.current) return
    const targets = (data.scenes || []).filter(s =>
      s.text && (
        s.sceneContextNeedsRefresh ||
        !s.visualPromptSeed ||
        !s.setting ||
        !s.timeOfDay ||
        !Array.isArray(s.focusCharacters) ||
        !Array.isArray(s.supportingCharacters) ||
        !Array.isArray(s.offscreenCharacters) ||
        !s.backgroundPresence ||
        !s.shotRefinement
      )
    )
    initialContextRefreshRef.current = true
    if (targets.length === 0) return

    let cancelled = false
    ;(async () => {
      for (const scene of targets) {
        if (cancelled) break
        try {
          await refreshSceneContext(scene.id)
        } catch (e) {
          console.warn(`[Scene ${scene.id?.slice?.(-6) || 'unknown'}] initial scene context refresh failed:`, e.message)
        }
      }
    })()

    return () => { cancelled = true }
  }, [apiKey, data.scenes, refreshSceneContext])

  const generateOne = useCallback(async (sceneId, mode = 'full') => {
    if (!apiKey) return
    const scene = projectData.scenes?.find(s => s.id === sceneId)
    if (!scene) return
    const sceneIndex = projectData.scenes?.findIndex(s => s.id === sceneId) ?? -1
    const sceneContext = {
      previousScene: sceneIndex > 0 ? projectData.scenes?.[sceneIndex - 1] : null,
      nextScene: sceneIndex >= 0 ? projectData.scenes?.[sceneIndex + 1] : null,
    }

    setGeneratingIds(prev => new Set([...prev, sceneId]))
    updateScene(sceneId, { imageStatus: 'generating', imageError: null })

    try {
      // 안전망: visualPromptSeed 없으면 AI로 즉석 생성
      let currentScene = scene
      const shouldRefreshSceneContext = !!scene.text && (
        scene.sceneContextNeedsRefresh ||
        !scene.visualPromptSeed ||
        !scene.setting ||
        !scene.timeOfDay ||
        !Array.isArray(scene.focusCharacters) ||
        !Array.isArray(scene.supportingCharacters) ||
        !Array.isArray(scene.offscreenCharacters) ||
        !scene.backgroundPresence ||
        !scene.shotRefinement
      )
      if (shouldRefreshSceneContext) {
        try {
          const contextPrompt = buildSceneContextRefreshPrompt(scene, projectData, sceneContext)
          const rawContext = await generateText({ prompt: contextPrompt, apiKey, maxOutputTokens: 3072 })
          {
            const parsed = parseSceneContextRefreshResponse(rawContext)
            const newSeed = hasUsablePromptSeed(parsed.visual_prompt_seed) ? parsed.visual_prompt_seed.trim() : scene.visualPromptSeed || ''
            const refreshedScene = buildRefreshedSceneState(scene, parsed, projectData)
            const rebuiltPrompt = buildSceneImagePrompt(refreshedScene, projectData, mode)
            updateScene(sceneId, {
              summary: refreshedScene.summary,
              characters: refreshedScene.characters,
              setting: refreshedScene.setting,
              weatherCondition: refreshedScene.weatherCondition,
              spatialGroupId: refreshedScene.spatialGroupId,
              spatialRole: refreshedScene.spatialRole,
              spatialContinuity: refreshedScene.spatialContinuity,
              focusCharacters: refreshedScene.focusCharacters,
              supportingCharacters: refreshedScene.supportingCharacters,
              offscreenCharacters: refreshedScene.offscreenCharacters,
              backgroundPresence: refreshedScene.backgroundPresence,
              wardrobeContinuity: refreshedScene.wardrobeContinuity,
              shotRefinement: refreshedScene.shotRefinement,
              timeOfDay: refreshedScene.timeOfDay,
              visualPromptSeed: refreshedScene.visualPromptSeed,
              prompt: rebuiltPrompt,
              sceneContextNeedsRefresh: false,
              characterPromptNeedsRefresh: refreshedScene.characterPromptNeedsRefresh,
            })
            currentScene = { ...refreshedScene, prompt: rebuiltPrompt }
            console.log(`[Scene ${scene.id.slice(-6)}] Scene Description 즉석 생성: "${newSeed?.slice(0, 80)}"`)
          }
        } catch (e) {
          console.warn(`[Scene ${scene.id.slice(-6)}] Scene Description 생성 실패:`, e.message)
        }
      }

      if (!!currentScene.text && (currentScene.characterPromptNeedsRefresh || !hasUsablePromptSeed(currentScene.visualPromptSeed))) {
        try {
          const seedPrompt = (currentScene.characters || []).length === 0
            ? buildNonCharacterSceneDescriptionPrompt(currentScene, projectData, sceneContext)
            : buildSceneDescriptionPrompt(currentScene, projectData, sceneContext)
          const seedResult = await generateStructuredText({
            prompt: seedPrompt, apiKey,
            schema: SCENE_DESCRIPTION_REFRESH_SCHEMA,
            maxOutputTokens: 1536, thinkingBudget: 0,
          })
          const fallbackSeed = seedResult?.visual_prompt_seed || ''
          if (fallbackSeed) {
            const refreshedScene = {
              ...currentScene,
              visualPromptSeed: fallbackSeed,
              camera_directive: (seedResult?.camera_directive && typeof seedResult.camera_directive === 'object')
                ? seedResult.camera_directive
                : (currentScene.camera_directive || null),
              physical_interactions: Array.isArray(seedResult?.physical_interactions)
                ? seedResult.physical_interactions
                : (currentScene.physical_interactions || []),
              characterPromptNeedsRefresh: false,
            }
            const rebuiltPrompt = buildSceneImagePrompt(refreshedScene, projectData, mode)
            updateScene(sceneId, {
              visualPromptSeed: fallbackSeed,
              camera_directive: refreshedScene.camera_directive,
              physical_interactions: refreshedScene.physical_interactions,
              prompt: rebuiltPrompt,
              characterPromptNeedsRefresh: false,
            })
            currentScene = { ...refreshedScene, prompt: rebuiltPrompt }
            console.log(`[Scene ${scene.id.slice(-6)}] Scene Description fallback 생성: "${fallbackSeed?.slice(0, 80)}"`)
          }
        } catch (e) {
          console.warn(`[Scene ${scene.id.slice(-6)}] Scene Description fallback 실패:`, e.message)
        }
      }

      // API 전송용 프롬프트: scene.prompt 기반 + 활성 캐릭터로 CHARACTER 블록 재구성
      // (scene.prompt가 없으면 buildSceneImagePrompt로 초기 생성)
      if (!!scene.text && scene.characterPromptNeedsRefresh && !shouldRefreshSceneContext) {
        try {
          const seedPrompt = (scene.characters || []).length === 0
            ? buildNonCharacterSceneDescriptionPrompt(scene, projectData, sceneContext)
            : buildSceneDescriptionPrompt(scene, projectData, sceneContext)
          const seedResult = await generateStructuredText({
            prompt: seedPrompt, apiKey,
            schema: SCENE_DESCRIPTION_REFRESH_SCHEMA,
            maxOutputTokens: 1536, thinkingBudget: 0,
          })
          const newSeed = seedResult?.visual_prompt_seed || ''
          if (newSeed) {
            const refreshedScene = {
              ...scene,
              visualPromptSeed: newSeed,
              camera_directive: (seedResult?.camera_directive && typeof seedResult.camera_directive === 'object')
                ? seedResult.camera_directive
                : (scene.camera_directive || null),
              physical_interactions: Array.isArray(seedResult?.physical_interactions)
                ? seedResult.physical_interactions
                : (scene.physical_interactions || []),
              characterPromptNeedsRefresh: false,
            }
            const rebuiltPrompt = buildSceneImagePrompt(refreshedScene, projectData, mode)
            updateScene(sceneId, {
              visualPromptSeed: newSeed,
              camera_directive: refreshedScene.camera_directive,
              physical_interactions: refreshedScene.physical_interactions,
              prompt: rebuiltPrompt,
              characterPromptNeedsRefresh: false,
            })
            currentScene = { ...refreshedScene, prompt: rebuiltPrompt }
          }
        } catch (e) {
          console.warn(`[Scene ${scene.id.slice(-6)}] scene description refresh failed:`, e.message)
        }
      }

      const apiPrompt = buildApiPrompt(currentScene, projectData, mode, sceneContext)

      // 참조 이미지: 활성 캐릭터(scene.characters)에서만 수집
      const { images: refImages, type: refType } = collectRefImages(currentScene, projectData)

      console.log(
        `[Scene ${scene.id.slice(-6)}] 모드: ${mode} | 활성캐릭터: [${(currentScene.characters || []).join(', ')}] | seed: "${currentScene.visualPromptSeed?.slice(0, 80) || '(없음)'}"\n` +
        `참조 이미지: ${refImages.length}개 (${refType})\n\n── API 전송 프롬프트 ──\n${apiPrompt}\n──────────────────`
      )
      const imageUrl = await generateImage({ prompt: apiPrompt, apiKey, referenceImages: refImages, mode })

      // scene.prompt가 없었던 경우에만 초기 프롬프트 저장 (사용자 편집본 보존)
      const rebuiltPrompt = currentScene.prompt || buildSceneImagePrompt(currentScene, projectData, mode)
      updateScene(sceneId, {
        generatedImage: imageUrl,
        imageStatus: 'done',
        imageMode: mode,
        prompt: rebuiltPrompt,
        sceneContextNeedsRefresh: false,
        characterPromptNeedsRefresh: false,
      })
    } catch (e) {
      updateScene(sceneId, { imageStatus: 'error', imageError: e.message })
    } finally {
      setGeneratingIds(prev => { const s = new Set(prev); s.delete(sceneId); return s })
    }
  }, [apiKey, data, updateScene])

  // 전체 큐 생성
  const generateAll = async (mode = 'full', scope = 'pending') => {
    if (!apiKey || isQueueRunning) return
    shouldStopRef.current = false
    setIsQueueRunning(true)

    const pending = scope === 'all'
      ? (data.scenes || [])
      : (data.scenes || []).filter(s => !s.generatedImage)
    const CONCURRENCY = 3

    for (let i = 0; i < pending.length; i += CONCURRENCY) {
      if (shouldStopRef.current) break
      const batch = pending.slice(i, i + CONCURRENCY)
      await Promise.all(batch.map(s => generateOne(s.id, mode)))
    }
    setIsQueueRunning(false)
  }

  const stopQueue = () => { shouldStopRef.current = true; setIsQueueRunning(false) }

  // 장면 삭제
  const deleteScene = useCallback((sceneId) => {
    onChange(prev => ({
      ...prev,
      scenes: prev.scenes.filter(s => s.id !== sceneId),
    }))
  }, [onChange])

  // 장면 분할 (sceneId의 대본을 firstText/secondText 두 장면으로 분리)
  const splitScene = useCallback((sceneId, firstText, secondText) => {
    onChange(prev => {
      const idx = prev.scenes.findIndex(s => s.id === sceneId)
      if (idx === -1) return prev
      const orig = prev.scenes[idx]
      const updatedOrig = {
        ...orig,
        text: firstText,
        summary: '',
        setting: '',
        weatherCondition: '',
        spatialGroupId: '',
        spatialRole: '',
        spatialContinuity: '',
        focusCharacters: [],
        supportingCharacters: [],
        offscreenCharacters: [],
        backgroundPresence: '',
        wardrobeContinuity: '',
        shotRefinement: '',
        timeOfDay: '',
        visualPromptSeed: '',   // 분할 후 firstText 기준으로 재생성
        textModified: !!orig.generatedImage,
        sceneContextNeedsRefresh: true,
        characterPromptNeedsRefresh: false,
        prompt: buildSceneImagePrompt({ ...orig, text: firstText, visualPromptSeed: '' }, prev),
      }
      const newScene = {
        id: `scene_${Date.now()}`,
        text: secondText,
        summary: '분할된 장면',
        characters: [...(orig.characters || [])],
        characterSelectionLocked: !!orig.characterSelectionLocked,
        setting: '',
        weatherCondition: '',
        spatialGroupId: '',
        spatialRole: '',
        spatialContinuity: '',
        focusCharacters: [],
        supportingCharacters: [],
        offscreenCharacters: [],
        backgroundPresence: '',
        wardrobeContinuity: '',
        shotRefinement: '',
        timeOfDay: '',
        visualPromptSeed: '',
        sceneContextNeedsRefresh: true,
        characterPromptNeedsRefresh: false,
        textModified: !!orig.generatedImage,
        backgroundId: orig.backgroundId,
        imageStatus: 'idle',
        imageError: null,
        generatedImage: null,
      }
      newScene.prompt = buildSceneImagePrompt(newScene, prev)
      const next = [...prev.scenes]
      next.splice(idx, 1, updatedOrig, newScene)
      return { ...prev, scenes: next }
    })
  }, [onChange])

  // ── 프로젝트 저장 ──
  const saveProject = () => {
    const payload = JSON.stringify({ ...data, _savedAt: new Date().toISOString(), _version: '1.0' }, null, 2)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }))
    a.download = `storyboard_${Date.now()}.json`
    a.click()
  }

  // ── 프로젝트 불러오기 ──
  const handleLoad = (e) => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      try { onChange(JSON.parse(ev.target.result)) } catch {}
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  // ── ZIP 내보내기 ──
  const exportZip = async () => {
    const generated = scenes.filter(s => s.generatedImage)
    if (!generated.length) { setExportMsg('생성된 이미지가 없습니다.'); return }
    setExportMsg('ZIP 압축 중...')
    const zip = new JSZip()
    generated.forEach((s, i) => {
      const base64 = s.generatedImage.split(',')[1]
      zip.file(`scene_${String(i + 1).padStart(2, '0')}.png`, base64, { base64: true })
    })
    const blob = await zip.generateAsync({ type: 'blob' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `storyboard_${Date.now()}.zip`
    a.click()
    setExportMsg(null)
    setShowExport(false)
  }

  // 진행률
  const total = scenes.length
  const progress = total > 0 ? (generatedCount / total) * 100 : 0

  return (
    <div className="max-w-4xl mx-auto px-4 pb-12">

      {/* ── 상단 컨트롤 바 ── */}
      <div className="sticky top-[105px] z-30 mb-6 bg-gray-950/90 backdrop-blur-sm border border-gray-800 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-3">

          {/* 생성 버튼 그룹 */}
          <div className="flex items-center gap-2">
            {isQueueRunning ? (
              <button onClick={stopQueue}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-red-900/30 border border-red-700/50 text-red-400 hover:bg-red-900/50 transition-colors">
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                생성 중단
              </button>
            ) : (
              <button onClick={() => generateAll('full', generatedCount > 0 ? 'all' : 'pending')} disabled={!apiKey || total === 0}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-brand-600 hover:bg-brand-500 text-white shadow-md shadow-brand-600/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" /></svg>
                {generatedCount > 0 ? '전체 이미지 다시 생성' : '전체 이미지 생성'}
              </button>
            )}
            <button onClick={exportZip} disabled={generatedCount === 0 || isQueueRunning}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-gray-800 border border-gray-700 text-gray-300 hover:border-gray-600 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" /></svg>
              전체 이미지 다운로드
            </button>
          </div>

          {/* 진행률 */}
          {total > 0 && (
            <div className="flex items-center gap-2 flex-1 min-w-[160px]">
              <span className="text-xs text-gray-500 whitespace-nowrap">
                {generatedCount}/{total} {isQueueRunning ? '생성 중...' : '완료'}
              </span>
              <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                <div className="h-full bg-brand-500 rounded-full transition-all duration-500"
                  style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          <div className="ml-auto flex items-center gap-2">
            {/* 내보내기 드롭다운 */}
            <div className="relative">
              <button onClick={() => setShowExport(s => !s)}
                className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:border-gray-600 hover:text-gray-200 transition-colors">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" /></svg>
                내보내기
                <svg className={`w-3 h-3 transition-transform ${showExport ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
              </button>
              {showExport && (
                <div className="absolute right-0 top-full mt-1 w-44 bg-gray-900 border border-gray-700 rounded-xl shadow-xl overflow-hidden z-50">
                  <button onClick={() => setExportMsg('PPT 내보내기 준비 중입니다.')}
                    className="w-full text-left px-4 py-2.5 text-xs text-gray-500 hover:bg-gray-800 flex items-center gap-2">
                    <span>📊</span> PPT <span className="ml-auto text-gray-700">준비 중</span>
                  </button>
                  <button onClick={() => setExportMsg('PDF 내보내기 준비 중입니다.')}
                    className="w-full text-left px-4 py-2.5 text-xs text-gray-500 hover:bg-gray-800 flex items-center gap-2">
                    <span>📄</span> PDF <span className="ml-auto text-gray-700">준비 중</span>
                  </button>
                </div>
              )}
            </div>

            {/* 저장 */}
            <button onClick={saveProject}
              className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:border-gray-600 hover:text-gray-200 transition-colors">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" /></svg>
              저장
            </button>

            {/* 불러오기 */}
            <button onClick={() => loadFileRef.current?.click()}
              className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:border-gray-600 hover:text-gray-200 transition-colors">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5L7.5 3m0 0L12 7.5M7.5 3v13.5m13.5 0L16.5 21m0 0L12 16.5m4.5 4.5V7.5" /></svg>
              불러오기
            </button>
            <input ref={loadFileRef} type="file" accept=".json" className="hidden" onChange={handleLoad} />
          </div>
        </div>

        {/* 메시지 토스트 */}
        {exportMsg && (
          <div className="mt-3 p-2.5 bg-gray-800 border border-gray-700 rounded-xl text-xs text-gray-400 flex items-center justify-between">
            <span>{exportMsg}</span>
            <button onClick={() => setExportMsg(null)} className="text-gray-600 hover:text-gray-400 ml-3">✕</button>
          </div>
        )}

        {!apiKey && (
          <div className="mt-3 p-2.5 bg-amber-900/20 border border-amber-700/40 rounded-xl text-xs text-amber-400">
            API 키를 먼저 설정해주세요 (우상단 버튼)
          </div>
        )}
      </div>

      {/* ── 헤더 ── */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white mb-1">스튜디오</h1>
        <p className="text-gray-500 text-sm">
          총 {total}개 장면 · 생성 완료 {generatedCount}개
          {generatedCount < total && ` · 미생성 ${total - generatedCount}개`}
        </p>
      </div>

      {/* ── 장면 카드 리스트 ── */}
      {scenes.length === 0 ? (
        <div className="text-center py-20 border border-dashed border-gray-800 rounded-2xl text-gray-600 text-sm">
          <div className="text-3xl mb-3">🎬</div>
          <p>장면이 없습니다. Step 4에서 장면을 확정해주세요.</p>
          <button onClick={onPrev} className="mt-4 text-xs px-4 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300">
            ← 대본 편집으로
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {scenes.map((scene, idx) => (
            <SceneCard
              key={scene.id}
              scene={scene}
              index={idx}
              projectData={data}
              isGenerating={generatingIds.has(scene.id)}
              onGenerate={() => generateOne(scene.id)}
              onUpdate={(updates) => updateScene(scene.id, updates)}
              onDelete={() => deleteScene(scene.id)}
              onGenerateHD={() => generateOne(scene.id, 'hd')}
              apiKey={apiKey}
              onManageChars={() => setShowCharModal(true)}
              onSplit={(first, second) => splitScene(scene.id, first, second)}
            />
          ))}
        </div>
      )}

      {/* ── 하단 네비게이션 ── */}
      <div className="mt-8">
        <button onClick={onPrev}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium text-gray-400 bg-gray-800 border border-gray-700 hover:border-gray-600 hover:text-gray-300 transition-all">
          ← 대본 편집
        </button>
      </div>

      {/* 드롭다운 바깥 클릭 닫기 */}
      {showExport && (
        <div className="fixed inset-0 z-40" onClick={() => setShowExport(false)} />
      )}

      {/* 인물 관리 모달 */}
      {showCharModal && (
        <CharacterManageModal
          data={data}
          onChange={onChange}
          apiKey={apiKey}
          onClose={() => setShowCharModal(false)}
        />
      )}
    </div>
  )
}
