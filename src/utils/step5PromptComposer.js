// Prompt composition helpers for Step 5.
import {
  getPromptRelevantPropEntries,
  getPropFaceEntries as getResolvedPropFaceEntries,
  getPropVisualContentEntries as getResolvedPropVisualContentEntries,
  getResolvedCharacterPromptDescription as getResolvedCharacterStateDescription,
} from './renderState'

const NON_READABLE_VISIBLE_FACES = new Set(['away_from_camera', 'on_surface_face_down', 'edge_on'])

function getSceneCharacterState(scene, char) {
  const stateMap = scene?.render_state?.characters
  if (!stateMap || typeof stateMap !== 'object') return null
  return stateMap[char?.id]
    || stateMap[char?.name]
    || Object.values(stateMap).find((entry) => entry?.name === char?.name)
    || null
}

function getScenePropStates(scene) {
  const propMap = scene?.render_state?.props
  return propMap && typeof propMap === 'object' ? Object.values(propMap) : []
}

function getResolvedCharacterPromptDescription(char, scene) {
  const state = getSceneCharacterState(scene, char)
  if (!state) return getFullDescription(char)

  const lines = [
    `[IDENTITY ANCHOR]: ${state.identityAnchor || char.biometric_description_en || char.description || ''}`,
  ]

  if (state.resolvedAppearanceState) {
    lines.push(`[RESOLVED APPEARANCE STATE]: ${state.resolvedAppearanceState}`)
  }

  lines.push('[AUTHORITY RULE]: The identity anchor governs biometric identity only. Current outfit, hair styling/state, accessories, body condition, wetness, dirt, fatigue, and other mutable appearance MUST follow the resolved appearance state. If a sheet image is attached, ignore mutable styling from the sheet whenever it conflicts with the resolved appearance state.')
  return lines.join('\n')
}

function getPropVisualContentEntries(scene, projectData) {
  const props = projectData?.props || []
  const propStates = getScenePropStates(scene)
  return props
    .map((prop) => {
      const state = propStates.find((entry) => entry?.propId === prop.prop_id)
      if (!state?.present || !state.visualContentKey) return null
      return {
        name: prop.name,
        visualContentKey: state.visualContentKey,
      }
    })
    .filter(Boolean)
}

function getPropFaceEntries(scene, projectData) {
  const props = projectData?.props || []
  const propStates = getScenePropStates(scene)
  return props
    .map((prop) => {
      const state = propStates.find((entry) => entry?.propId === prop.prop_id)
      if (!state?.present || !state.visibleFace) return null
      return {
        name: prop.name,
        visibleFace: state.visibleFace,
      }
    })
    .filter(Boolean)
}

export function getFullDescription(char) {
  const bio     = (char.biometric_description_en || '').trim()
  const styling = (char.styling_description_en   || '').trim()
  if (bio || styling) return [bio, styling].filter(Boolean).join(' ')
  // Fall back to legacy description when biometric/styling text is missing.
  return (char.description || '').trim()
}

export function buildVariantMergeBlock(biometricDescription, baseStylingDescription, variantDescription) {
  return [
    `[BIOMETRIC IDENTITY]: ${biometricDescription}`,
    `[BASE STYLING]: ${baseStylingDescription}`,
    `[VARIANT OVERRIDE]: ${variantDescription}`,
    `[CRITICAL MERGE RULE]: The [VARIANT OVERRIDE] is a partial update. Apply it strictly for elements it explicitly mentions. [PRESERVATION RULE]: For any styling element (hair color, hairstyle, clothing item, accessory, makeup, body condition) NOT explicitly mentioned in the [VARIANT OVERRIDE], you MUST fallback to and retain the corresponding description from [BASE STYLING]. Silence in the [VARIANT OVERRIDE] means "keep as-is from BASE STYLING" - NOT "remove" or "leave undefined". Never render the character without clothing or hair unless the [VARIANT OVERRIDE] explicitly instructs complete removal. The [BIOMETRIC IDENTITY] is absolute and immutable regardless of any override. If a character reference image is provided, it governs art style only - clothing and hair in the reference image are IGNORED in favor of the text descriptions above.`,
  ].join('\n')
}

/**
 * Resolve the final character description used in Step 5 prompts.
 * The source of truth is the shared resolved state, not legacy variant text.
 */
export function resolveCharacterForPrompt(char, scene) {
  return getResolvedCharacterStateDescription(char, scene)
}

// Scene rendering schema labels for final prompt assembly.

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
 * Convert one physical interaction entry into a compact staging sentence.
 */
function weaveInteractionSentence(item) {
  if (!item || !item.subject_id) return null

  const subject = item.subject_id === 'unspecified_human'
    ? 'An unspecified person (implied by scene context)'
    : item.subject_id

  const clauses = [subject]

  // Contact or grip details come first.
  if (item.contact_points) clauses.push(item.contact_points)

  // Then describe the interaction target when present.
  if (item.target_id && item.target_id !== 'none') {
    const connector = item.contact_points ? 'directed toward' : 'interacting with'
    clauses.push(`${connector} ${item.target_id}`)
  }

  // Spatial motion or placement comes last.
  if (item.spatial_vector) clauses.push(item.spatial_vector)

  return clauses.join(', ') + '.'
}

/**
 * Build the descriptive scene block consumed by the image prompt.
 * Falls back to the visual prompt seed when no camera directive exists.
 */
export function buildFinalImagePrompt(scene) {
  const cd = scene.camera_directive
  const pi = Array.isArray(scene.physical_interactions) ? scene.physical_interactions : []

  // Legacy-safe fallback when the scene has no structured camera data yet.
  if (!cd) {
    return scene.visualPromptSeed
      ? `Scene Description: ${scene.visualPromptSeed}`
      : null
  }

  // Structured camera line.
  const shotLabel = SHOT_SIZE_LABELS[cd.shot_size] || cd.shot_size || 'Medium shot'
  const angleLabel = CAMERA_ANGLE_LABELS[cd.camera_angle] || cd.camera_angle || 'eye level'
  const focusPart = cd.focus_target_id
    ? `, focused on: ${cd.focus_target_id}${cd.focus_target_type ? ` [${cd.focus_target_type}]` : ''}`
    : ''
  const cameraLine = `[CAMERA] ${shotLabel}, ${angleLabel}${focusPart}.`
  const depthLine = cd.optical_depth ? `Optical depth: ${cd.optical_depth}.` : null
  const cameraBlock = [cameraLine, depthLine].filter(Boolean).join(' ')

  // Physical staging lines derived from interaction entries.
  const sentences = pi.map(weaveInteractionSentence).filter(Boolean)
  const stagingBlock = sentences.length > 0
    ? `[PHYSICAL STAGING]\n${sentences.join('\n')}`
    : null

  // Keep the seed as neutral scene context.
  const seedBlock = scene.visualPromptSeed
    ? `Scene context: ${scene.visualPromptSeed}`
    : null

  // Join only the blocks that exist.
  return [cameraBlock, stagingBlock, seedBlock].filter(Boolean).join('\n\n')
}

/**
 * Lock the canonical visual identity of content-bearing props such as photos.
 */
export function buildPropVisualContentBlock(scene, projectData) {
  const propStateMap = new Map(
    getPromptRelevantPropEntries(scene, projectData)
      .map((entry) => [entry.propId, entry.state])
  )

  const lines = getResolvedPropVisualContentEntries(scene, projectData)
    .map((entry) => {
      const content = (entry.visualContentKey || '').trim()
      if (!content) return null

      const propState = propStateMap.get(entry.propId)
      if (NON_READABLE_VISIBLE_FACES.has(propState?.visibleFace)) {
        return `- ${entry.name}: The front-face content/image for this prop is FIXED as: "${content}". This canonical content remains hidden in this shot because prop-face visibility authoritatively restricts the visible side. Do NOT reveal, hint at, or leak the hidden front content when the resolved face visibility says only the back, face-down surface, or edge is visible.`
      }

      return `- ${entry.name}: The content/image displayed on or within this prop is FIXED as: "${content}". Do NOT alter, reinterpret, or substitute this content regardless of scene context.`
    })
    .filter(Boolean)

  if (lines.length === 0) return null
  return `[PROP VISUAL CONTENT - IDENTITY LOCK]\n${lines.join('\n')}`
}

/**
 * Build a hard front/back visibility block from resolved prop state.
 */
const PROP_FACE_RULES = {
  toward_camera:       (label) => `CRITICAL: The FRONT face of "${label}" is directly facing the camera. Its contents and design are clearly and fully visible.`,
  away_from_camera:    (label) => `CRITICAL: Only the physical blank BACK surface of "${label}" is visible to the camera. The front contents are completely hidden - do NOT render or hint at any front-face imagery.`,
  on_surface_face_up:  (label) => `"${label}" is lying flat, face-up on a surface. Its front contents are visible from above.`,
  on_surface_face_down:(label) => `"${label}" is lying face-down. Only its blank back is visible.`,
  edge_on:             (label) => `"${label}" is seen edge-on. Only the edge/thickness is visible - neither front nor back contents are shown.`,
}

export function buildPropFaceVisibilityBlock(scene, projectData) {
  const resolvedLines = getResolvedPropFaceEntries(scene, projectData)
    .map((entry) => {
      const rule = PROP_FACE_RULES[entry.visibleFace]
      if (!rule) return null
      return rule(entry.name)
    })
    .filter(Boolean)

  if (resolvedLines.length > 0) {
    return `[PROP FACE VISIBILITY - PHYSICS CONSTRAINT]\n${resolvedLines.join('\n')}`
  }

  return null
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

  // Replace the existing insertion sentinel when present.
  if (basePrompt.includes(BLOCK_INSERT_SENTINEL)) {
    if (filteredBlocks.length === 0) {
      return basePrompt.replace(`\n\n${BLOCK_INSERT_SENTINEL}`, '')
    }
    return basePrompt.replace(BLOCK_INSERT_SENTINEL, filteredBlocks.join('\n\n'))
  }

  // Otherwise append the internal blocks to the assembled prompt.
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

/**
 * Adjust close-up prompts when the scene clearly needs multi-plane staging.
 */
const OVERRIDE_ELIGIBLE_SHOTS = new Set(['extreme_close_up', 'close_up'])

const SHOT_LABEL_OVERRIDE_MAP = {
  'Extreme close-up shot': 'Deep focus wide-angle shot',
  'Close-up shot':         'Deep focus wide-angle shot',
}

/**
 * Detect whether a scene contains both foreground and background subject cues.
 */
function detectMultiPlaneScene(scene) {
  // 1. Explicit backgroundPresence metadata.
  if (scene.backgroundPresence && scene.backgroundPresence.trim()) return true

  // 2. Narrative depth cues inside the visual prompt seed.
  const seed = (scene.visualPromptSeed || '').toLowerCase()
  if (/\b(in the (far )?background|approaching from|in the distance|from (the )?distance)\b/.test(seed)) return true

  // 3. Physical interaction vectors that imply depth movement.
  const piVectors = (Array.isArray(scene.physical_interactions) ? scene.physical_interactions : [])
    .map(item => item.spatial_vector || '')
    .join(' ')
    .toLowerCase()
  if (/\b(from the background|from (the )?distance|toward (the )?foreground|moving away from camera)\b/.test(piVectors)) return true

  return false
}

/**
 * Distinguish a named background subject from anonymous atmospheric background presence.
 */
function detectBackgroundSubjectType(scene) {
  const bgVectorRE = /\b(from the background|from (the )?distance|toward (the )?foreground|moving away from camera)\b/i
  const pi = Array.isArray(scene.physical_interactions) ? scene.physical_interactions : []

  // Named character moving in depth cues counts as Branch A.
  const hasNamedInBackground = pi.some(item =>
    item.subject_id &&
    item.subject_id !== 'unspecified_human' &&
    bgVectorRE.test(item.spatial_vector || '')
  )
  if (hasNamedInBackground) return 'named_character'

  // A named backgroundPresence hint also counts as Branch A.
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
 * Apply camera overrides for multi-plane scenes.
 */
export function applyCameraOverride(prompt, scene) {
  const cd = scene.camera_directive
  if (!cd) return prompt
  if (cd.camera_angle === 'first_person_pov') return prompt
  if (!OVERRIDE_ELIGIBLE_SHOTS.has(cd.shot_size)) return prompt
  if (!detectMultiPlaneScene(scene)) return prompt

  const subjectType = detectBackgroundSubjectType(scene)

  if (subjectType === 'named_character') {
    // Branch A: keep the background subject legible by widening the shot semantics.
    let result = prompt
    for (const [from, to] of Object.entries(SHOT_LABEL_OVERRIDE_MAP)) {
      if (result.includes(`[CAMERA] ${from}`)) {
        result = result.replace(`[CAMERA] ${from}`, `[CAMERA] ${to}`)
        console.log(`[CameraOverride] Branch A: "${from}" -> "${to}" | scene: ${scene.id?.slice(-6) || '?'}`)
        break
      }
    }
    return result
  }

  // Branch B: preserve the foreground subject and push the background into atmosphere.
  const dofBlock = `[DEPTH OF FIELD] Shallow depth of field - foreground subject in razor-sharp focus, background deliberately blurred with smooth bokeh. Background presence serves as atmospheric context only and must not compete with the foreground subject for visual clarity.`
  console.log(`[CameraOverride] Branch B: shallow DoF injected | scene: ${scene.id?.slice(-6) || '?'}`)
  return `${prompt}\n\n${dofBlock}`
}

// Controlled text rendering for text-bearing props in close shots.
export const TEXT_BEARING_RE = /\b(letter|letters|document|documents|book|books|scroll|scrolls|note|notes|notebook|notebooks|paper|papers|parchment|papyrus|manuscript|manuscripts|sign|signs|poster|posters|newspaper|newspapers|magazine|magazines|page|pages|tablet|tablets|screen|screens|bible|torah|scripture|scriptures|epistle|epistles|proclamation|proclamations|decree|decrees)\b/i

export function buildTextAnchorBlock(scene, projectData) {
  const cd = scene.camera_directive
  if (!cd) return null

  const eligibleShots = new Set(['close_up', 'extreme_close_up'])
  if (!eligibleShots.has(cd.shot_size)) return null

  const allPropEntries = getPromptRelevantPropEntries(scene, projectData)
  const propTextAnchors = scene.prop_text_anchors || {}
  const visibleTextProps = allPropEntries
    .filter(({ prop, state }) => {
      const descriptor = `${prop?.name || ''} ${prop?.description_en || ''}`
      if (!TEXT_BEARING_RE.test(descriptor)) return false
      return !NON_READABLE_VISIBLE_FACES.has(state?.visibleFace)
    })
    .map(({ prop }) => prop)

  if (visibleTextProps.length === 0) return null

  const visibleTextLines = visibleTextProps.map((p) => {
    const anchor = (propTextAnchors[p.prop_id] || '').trim()
    if (anchor) {
      return [
        `- ${p.name}: Render ONLY these words in a single short line: "${anchor}". Use period-appropriate handwriting or letterform style matching the scene era. NO other words, no decorative borders or frames around the text area, no additional lines of text.`,
        `  SURFACE FOCUS: The "${anchor}" text zone is rendered with razor-sharp optical precision. All adjacent written areas on the same surface - margins, surrounding lines, and other text - are rendered with extreme shallow depth-of-field blur on the surface plane, appearing as illegible smudges. This is a lens macro effect localized to the paper or surface itself, independent of scene depth.`,
      ].join('\n')
    }
    return `- ${p.name}: Any visible text on this surface must be rendered as intentionally illegible period-appropriate script. Use plausible cursive or letterform shapes without forming readable words or sentences. Maximum 1-2 short lines. No modern printed fonts.`
  })

  return `[TEXT ANCHOR - CONTROLLED RENDERING]\nRules below override [CRITICAL RULE - NO TEXT] for the listed text-bearing props only:\n${visibleTextLines.join('\n')}`
}

/**
/**
 * Remove prop_face values from interactions that do not actually target a known prop.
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

/**
 * Validate project structure for common Step 4 / Step 5 consistency issues.
 */
export function validateDataStructure(projectData) {
  if (!projectData || typeof projectData !== 'object') return []

  const warnings = []
  const characters = projectData.characters || []
  const props      = projectData.props || []
  const scenes     = projectData.scenes || []

  const propIdSet = new Set(props.map(p => p.prop_id))

  characters.forEach(c => {
    const hasSheet = !!c.combinedSheet
    const hasDesc = (c.biometric_description_en || c.styling_description_en || c.description || '').trim()
    if (!hasSheet && !hasDesc) {
      warnings.push(`"${c.name}" has neither a combined sheet nor any English description text. Step 5 can still run, but character consistency may be unstable.`)
    }
  })

  scenes.forEach(s => {
    const sceneLabel = s.scene_id || s.id || s.title || '(unnamed scene)'
    const assignments = s.variant_assignments || {}

    Object.entries(assignments).forEach(([charKey, variantId]) => {
      const char = characters.find(c => c.id === charKey || c.name === charKey)
      if (!char) {
        warnings.push(`${sceneLabel} references character key "${charKey}" in variant_assignments, but no matching character exists in projectData.characters.`)
        return
      }

      const found = (char.variants || []).some(v => v.variant_id === variantId)
      if (!found) {
        warnings.push(`${sceneLabel} assigns variant "${variantId}" to "${char.name}", but that variant id does not exist on the character.`)
      }
    })

    const overrides = s.prop_visual_content_overrides || {}
    Object.keys(overrides).forEach(pid => {
      if (!propIdSet.has(pid)) {
        warnings.push(`${sceneLabel} contains a prop_visual_content_overrides entry for "${pid}", but no prop with that id exists in projectData.props.`)
      }
    })
  })

  return warnings
}

/**
 * Render-time sanitizer for legacy or partial project data.
 */
export function validateProjectData(projectData) {
  if (!projectData || typeof projectData !== 'object') return projectData

  const characters = (projectData.characters || []).map(c => ({
    ...c,
    // Fall back to description when biometric text is missing.
    biometric_description_en: c.biometric_description_en || c.description || '',
    styling_description_en: c.styling_description_en || '',
  }))

  const props = (projectData.props || []).map(p => ({
    ...p,
    visual_content: p.visual_content ?? '',
  }))

  const scenes = (projectData.scenes || []).map(s => ({
    ...s,
    scenePropOverrides: (s.scenePropOverrides && typeof s.scenePropOverrides === 'object')
      ? s.scenePropOverrides
      : {},
    prop_visual_content_overrides: (s.prop_visual_content_overrides && typeof s.prop_visual_content_overrides === 'object')
      ? s.prop_visual_content_overrides
      : {},
    physical_interactions: sanitizePhysicalInteractions(s.physical_interactions, { props }),
  }))

  return { ...projectData, characters, props, scenes }
}
