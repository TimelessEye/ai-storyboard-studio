// Prompt composition helpers for Step 5.
import { STYLE_PROMPTS_FULL } from './gemini.js'
import { formatValidationIssues } from './renderValidation.js'
import {
  buildSceneAuthoritySignature,
  getHistoricalPromptSnapshot,
  getPromptRelevantPropEntries,
  getPropFaceEntries as getResolvedPropFaceEntries,
  getPropVisualContentEntries as getResolvedPropVisualContentEntries,
  getResolvedCharacterPromptDescription as getResolvedCharacterStateDescription,
  getCharacterReferenceCandidates,
  isSceneLocalOnlyPropState,
  pickNeutralCharacterReferenceWithDiagnostics,
  resolveSanitizedVisualPromptSeed,
} from './renderState.js'
import {
  buildEffectivePromptContext,
  buildPromptContextSourceSummary,
  normalizeBoundarySource,
  normalizeDirtyFields,
  normalizeRefreshStatus,
  normalizeReviewRequiredFields,
  normalizeSceneAuthorityStatus,
} from './sceneWorkflow.js'

const NON_READABLE_VISIBLE_FACES = new Set(['away_from_camera', 'on_surface_face_down', 'edge_on'])
const FRONT_VISIBLE_FACES = new Set(['toward_camera', 'on_surface_face_up'])
const READABILITY_SENSITIVE_PROP_RE = /\b(photo|photograph|portrait|picture|image|letter|letters|document|documents|note|notes|book|books|paper|papers|page|pages|sign|signs|screen|screens|newspaper|newspapers|magazine|magazines|poster|posters)\b/i
const SYSTEM_PROMPT_PARAGRAPH_RE = /^(CHARACTER CONSISTENCY REQUIREMENTS:|CHARACTER INTERACTION:|INTERACTION:|\[REFERENCE IMAGE POLICY\]|\[PROP ANCHOR|\[PROP VISUAL CONTENT|\[PROP FACE VISIBILITY|\[WORLDVIEW CONTEXT\]|\[CHARACTER EXCEPTION\]|\[CRITICAL RULE - NO TEXT\]|\[NEGATIVE \/ AVOID\]|REFERENCE IMAGE USAGE RULES:|RENDER AND MOOD PRIORITY:|PALETTE ANCHORS:|ACTION FIDELITY RULES:|WEATHER CONTINUITY:|SCENE CAST PLAN:|WARDROBE CONTINUITY:|SHOT REFINEMENT:|SHOT ROLE:|CHARACTER STAGING RULES:|DESELECTED CHARACTER POLICY:|DESELECTED MENTIONED CHARACTER RULES:|SPATIAL CONTINUITY AND ROOM DENSITY RULES:|SPATIAL CONTINUITY:|\[SOFT CONTEXT\]|SETTING:|Camera:|Create a |ULTRA HIGH DEFINITION:|Ultra high quality render\.|Scene Description:|\[CAMERA\]|\[PHYSICAL STAGING\]|\[RELATION STAGING\]|\[CONTAINMENT GRAPH\]|Scene context:|__BLOCK_INSERT__)/i

export function buildCustomStyleReferenceUsageRule() {
  return [
    'REFERENCE IMAGE USAGE RULES:',
    '- Treat the custom reference image as style_reference: linework, shape language, rendering method, stylization rules, palette relationships, texture, lighting finish, architectural mood, and compositional sensibility.',
    '- Treat attached character sheet images as character_sheet_reference for the specific named character only.',
    '- Do NOT use the custom style reference as identity_reference unless an explicit character-specific binding says so.',
    '- Do NOT copy the custom reference person face, body, hairstyle, clothing, age, or exact proportions into unrelated/supporting characters.',
    '- Preserve each approved character identity and resolved appearance state over all custom style-reference people.',
    '- Main or close-family identity inheritance is not automatic in this phase; if not explicitly bound, keep family resemblance as review-only context, not render identity authority.',
  ].join('\n')
}

export function buildCharacterSheetReferencePolicyBlock() {
  return `[REFERENCE IMAGE POLICY]
- Attached character sheet images are character_sheet_reference inputs for the specific named character only.
- Character sheet images govern biometric identity only: facial structure, skin tone, age impression, and core identity anchor.
- Expression/emotion visible in a character sheet image is a reference delta only; scene emotion, gaze, and acting must follow the current scene prompt/render state.
- Current outfit, hair styling/state, accessories, body condition, wetness, dirt, fatigue, and any other mutable appearance MUST come from each character's resolved appearance state, not from the attached sheet image.
- If a sheet image conflicts with the resolved appearance state for any mutable styling detail, ignore the sheet and follow the resolved appearance state.
- Custom style reference images govern style_reference only: linework, rendering method, shape language, stylization, palette relationships, texture, lighting finish, and background treatment.
- Do NOT transfer a person identity from a custom style reference to any character unless explicit character-specific identity_reference binding exists.
- Do NOT transfer any background color, white areas, borders, lighting setup, or compositional layout from the reference images into this scene.
- The scene background, environment, and lighting must be determined ONLY by the SETTING and Scene Description in this prompt.`
}

function normalizeAliases(value) {
  if (!Array.isArray(value)) return []
  return Array.from(new Set(
    value
      .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
      .filter(Boolean)
  ))
}

function inferPropKind(prop = {}) {
  const explicitKind = typeof prop.kind === 'string' ? prop.kind.trim().toLowerCase() : ''
  if (explicitKind) return explicitKind

  const haystack = [
    prop.name,
    prop.description_en,
    prop.asset_type,
  ].filter(Boolean).join(' ').toLowerCase()

  if (/\b(photo|photograph|portrait|picture|image)\b/.test(haystack)) return 'photo'
  if (/\b(document|letter|note|paper|page|postcard)\b/.test(haystack)) return 'document'
  if (/\b(book|books|journal|diary|notebook)\b/.test(haystack)) return 'book'
  if (/\b(sign|banner|placard)\b/.test(haystack)) return 'sign'
  if (/\b(screen|monitor|display|tablet|phone|television|tv)\b/.test(haystack)) return 'screen'
  if (/\b(poster|flyer)\b/.test(haystack)) return 'poster'
  return 'generic'
}

function normalizeCarryForwardPolicy(value) {
  return {
    presence: 'carry_if_unbroken',
    holder: 'carry_if_unbroken',
    location: 'carry_if_unbroken',
    visibleFace: 'local_only',
    visualContent: 'persist_until_replaced',
    condition: 'carry_if_unbroken',
    ...(value && typeof value === 'object' ? value : {}),
  }
}

function normalizeActivationEvidence(variant = {}) {
  const source = (variant.activationEvidence && typeof variant.activationEvidence === 'object')
    ? variant.activationEvidence
    : ((variant.metadata && typeof variant.metadata === 'object')
      ? variant.metadata
      : ((variant.activation && typeof variant.activation === 'object') ? variant.activation : {}))

  return {
    locationIds: Array.isArray(source.locationIds)
      ? source.locationIds.filter(Boolean)
      : (Array.isArray(source.locations) ? source.locations.filter(Boolean) : (Array.isArray(source.location_names) ? source.location_names.filter(Boolean) : [])),
    timeOfDay: Array.isArray(source.timeOfDay)
      ? source.timeOfDay.filter(Boolean)
      : (Array.isArray(source.time_of_day) ? source.time_of_day.filter(Boolean) : (Array.isArray(source.times) ? source.times.filter(Boolean) : [])),
    keywords: Array.isArray(source.keywords)
      ? source.keywords.filter(Boolean)
      : (Array.isArray(source.textIncludes) ? source.textIncludes.filter(Boolean) : (Array.isArray(source.text_includes) ? source.text_includes.filter(Boolean) : [])),
    continuityModes: Array.isArray(source.continuityModes)
      ? source.continuityModes.filter(Boolean)
      : (Array.isArray(source.continuity_modes) ? source.continuity_modes.filter(Boolean) : []),
    priority: Number(variant.priority ?? source.priority ?? 0) || 0,
  }
}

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

function getSceneRelationState(scene) {
  const relationState = scene?.render_state?.relations
  return relationState && typeof relationState === 'object' ? relationState : {}
}

function isContainedPropState(state) {
  return Boolean(state?.containerId)
}

function getReadabilityLockedProps(scene, projectData) {
  return getPromptRelevantPropEntries(scene, projectData)
    .filter(({ prop, state }) => {
      const descriptor = `${prop?.name || ''} ${prop?.description_en || ''}`
      return READABILITY_SENSITIVE_PROP_RE.test(descriptor) && NON_READABLE_VISIBLE_FACES.has(state?.visibleFace)
    })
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
  const styling = (char.base_styling_core_en || char.styling_description_en || '').trim()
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

function resolveCharacterLabel(targetId, scene, projectData) {
  const stateMap = scene?.render_state?.characters
  if (stateMap && typeof stateMap === 'object') {
    const direct = stateMap[targetId]
    if (direct?.name) return direct.name
    const byStateName = Object.values(stateMap).find((entry) => entry?.id === targetId || entry?.name === targetId)
    if (byStateName?.name) return byStateName.name
  }

  const character = (projectData?.characters || []).find((entry) => entry?.id === targetId || entry?.name === targetId)
  return character?.name || targetId
}

function resolvePropLabel(targetId, scene, projectData) {
  const propState = scene?.render_state?.props?.[targetId]
  if (propState?.name) return propState.name
  const prop = (projectData?.props || []).find((entry) => entry?.prop_id === targetId || entry?.name === targetId)
  return prop?.name || targetId
}

function resolveRelationTargetLabel(targetType, targetId, scene, projectData) {
  if (!targetId) return ''
  if (targetType === 'character') return resolveCharacterLabel(targetId, scene, projectData)
  if (targetType === 'prop' || targetType === 'vehicle') return resolvePropLabel(targetId, scene, projectData)
  return targetId
}

function buildRelationStagingLines(scene, projectData) {
  const characterStates = scene?.render_state?.characters && typeof scene.render_state.characters === 'object'
    ? Object.values(scene.render_state.characters)
    : []

  const lines = []
  characterStates
    .filter((state) => state?.present)
    .forEach((state) => {
      const subjectLabel = state.name || state.id
      if (state.stagingRelation && state.stagingTargetId) {
        const targetLabel = resolveRelationTargetLabel(state.stagingTargetType, state.stagingTargetId, scene, projectData)
        const anchorNote = state.stagingAnchor ? ` via anchor=${state.stagingAnchor}` : ''
        lines.push(`- ${subjectLabel}: staging=${state.stagingRelation} -> ${targetLabel}${state.stagingTargetType ? ` [${state.stagingTargetType}]` : ''}${anchorNote}.`)
      }
      if (state.gazeTargetId) {
        const targetLabel = resolveRelationTargetLabel(state.gazeTargetType, state.gazeTargetId, scene, projectData)
        lines.push(`- ${subjectLabel}: gaze locked on ${targetLabel}${state.gazeTargetType ? ` [${state.gazeTargetType}]` : ''}.`)
      }
      if (state.movementTargetId) {
        const targetLabel = resolveRelationTargetLabel(state.movementTargetType, state.movementTargetId, scene, projectData)
        lines.push(`- ${subjectLabel}: movement vector directed toward ${targetLabel}${state.movementTargetType ? ` [${state.movementTargetType}]` : ''}.`)
      }
    })

  return lines
}

export function buildRelationStagingBlock(scene, projectData) {
  const relationState = getSceneRelationState(scene)
  const relationAnchors = Array.isArray(relationState.relationAnchors) ? relationState.relationAnchors : []
  const cameraDirective = relationState.cameraDirective || scene?.camera_directive || null

  const lines = buildRelationStagingLines(scene, projectData)
  if (cameraDirective?.focus_target_id) {
    const focusLabel = resolveRelationTargetLabel(
      cameraDirective.focus_target_type,
      cameraDirective.focus_target_id,
      scene,
      projectData
    )
    lines.push(`- camera focus target: ${focusLabel}${cameraDirective.focus_target_type ? ` [${cameraDirective.focus_target_type}]` : ''}.`)
  }

  if (lines.length === 0 && relationAnchors.length === 0) return null
  return `[RELATION STAGING]\n${lines.join('\n')}`
}

export function buildContainmentGraphBlock(scene, projectData) {
  const relationState = getSceneRelationState(scene)
  const containmentAnchors = Array.isArray(relationState.containmentAnchors) ? relationState.containmentAnchors : []
  if (containmentAnchors.length === 0) return null

  const lines = containmentAnchors
    .map((entry) => {
      const containerLabel = resolvePropLabel(entry.container_id, scene, projectData)
      const containedLabel = resolveRelationTargetLabel(entry.contained_type, entry.contained_id, scene, projectData)
      if (!containerLabel || !containedLabel) return null
      const visibility = entry.visibility || 'hidden'
      const anchorNote = entry.anchor ? ` via anchor=${entry.anchor}` : ''

      if (visibility === 'hidden') {
        return `- ${containerLabel} contains ${containedLabel}${anchorNote}. Keep the contained item inside the container and do not stage it as a separate loose prop in this shot.`
      }
      if (visibility === 'partially_visible') {
        return `- ${containerLabel} contains ${containedLabel}${anchorNote}. The contained item may be only partially glimpsed while remaining physically inside the container.`
      }
      return `- ${containerLabel} contains ${containedLabel}${anchorNote}. The contained item is visibly associated with the container and must not drift away as an unrelated loose prop.`
    })
    .filter(Boolean)

  if (lines.length === 0) return null
  return `[CONTAINMENT GRAPH]\n${lines.join('\n')}`
}

function buildSoftContextFallbackBlock(promptContext) {
  const summary = buildPromptContextSourceSummary(promptContext?.sources, [
    'setting',
    'timeOfDay',
    'weatherCondition',
    'spatialGroupId',
    'spatialRole',
    'backgroundPresence',
    'shotRefinement',
    'focusCharacters',
    'supportingCharacters',
    'offscreenCharacters',
    'visualPromptSeed',
  ])

  if (summary.length === 0) return null

  return `[SOFT CONTEXT]
- Prompt-only fallback context is active for: ${summary.join(', ')}.
- Use these only as bounded scene-context aids for image quality.
- Do NOT reinterpret them as authoritative variant, prop, holder, relation, or focus-target truth.`
}

function autoAssignDirection(scene) {
  const seed = (scene.visualPromptSeed || scene.text || '').toLowerCase()
  const tod = scene.timeOfDay || 'day'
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
  const isDialogueLike = /(tells|says|speaks|conversation|looks at|stares at|glances at)/i.test(seed)
  const isCrowded = focusCount >= 3 || /occupied_room|anonymous_group|crowd/.test(backgroundPresence)

  if (isInsertLike) camera = 'insert close-up shot'
  else if (isPovLike) camera = focusCount >= 2 ? 'over-the-shoulder two-shot' : 'point-of-view shot'
  else if (/(tear|cry|weep|grief|sob)/i.test(seed) || (isReactionLike && focusCount <= 1)) camera = 'close-up shot'
  else if (/high angle|bird'?s[- ]eye|overhead|top[- ]down/.test(shotNote) || (/(kneel|pray|humble)/i.test(seed) && focusCount <= 2 && /insert|reaction/.test(spatialRole))) camera = 'high angle shot'
  else if (/(rise|proclaim|authority)/i.test(seed)) camera = 'low angle shot'
  else if (/(crowd|vast|wide|horizon)/i.test(seed) || isCrowded) camera = 'wide shot'
  else if (focusCount === 2 && (isDialogueLike || /two-shot|pair focus|duo/.test(shotNote))) camera = 'two-shot'
  else if (focusCount === 1 && /approach|corridor|threshold|exterior/.test(spatialRole)) camera = 'medium full shot'
  else if (focusCount === 0) camera = 'environment shot'

  let composition = 'rule of thirds'
  if (/(tells|says|speaks|conversation)/i.test(seed)) composition = 'over-the-shoulder'
  else if (/(action|run|chase|dynamic)/i.test(seed)) composition = 'diagonal'
  else if (/(confront|oppose|vs)/i.test(seed)) composition = 'symmetrical'

  const lightMap = {
    morning: 'soft golden morning light',
    day: 'soft natural daylight',
    afternoon: 'warm afternoon sunlight',
    evening: 'warm sunset lighting',
    night: 'moonlit night with soft ambient light',
    dawn: 'pre-dawn blue hour lighting',
  }

  return { camera, composition, lighting: lightMap[tod] || 'soft natural daylight' }
}

function describeCharInteraction(text, charNames) {
  if (!charNames || charNames.length < 2) return null
  const pair = charNames.slice(0, 2).join(' and ')
  if (/(conversation|talk|speak|dialogue|look at|stare at|glance at)/i.test(text || '')) return `${pair} facing each other in conversation`
  if (/(hand|pass|give|offer)/i.test(text || '')) return `${charNames[0]} handing something to ${charNames[1]}, hands extended toward each other`
  if (/(hug|embrace|hold|touch)/i.test(text || '')) return `${pair} in close physical contact`
  if (/(confront|argument|tense|angry)/i.test(text || '')) return `${pair} in a tense confrontation, facing each other`
  if (/(follow|chase)/i.test(text || '')) return `${charNames[1]} following ${charNames[0]}`
  return `${charNames.join(', ')} together in the scene, naturally positioned relative to each other`
}

function charNamesMatch(charName, sceneName) {
  if (charName === sceneName) return true
  if (!charName || !sceneName) return false
  if (charName.includes(sceneName) || sceneName.includes(charName)) return true
  const tokens = sceneName.replace(/[,\s/()[\]{}"'`]+/g, ' ').split(' ').filter((word) => word.length >= 2)
  return tokens.some((word) => charName.includes(word) || word.includes(charName))
}

function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function locationNamesMatch(locationName, sceneSetting) {
  if (!locationName || !sceneSetting) return false
  if (locationName === sceneSetting) return true
  if (locationName.includes(sceneSetting) || sceneSetting.includes(locationName)) return true
  const tokens = sceneSetting.replace(/[,/\s]+/g, ' ').split(' ').filter((word) => word.length >= 2)
  return tokens.some((word) => locationName.includes(word) || word.includes(locationName))
}

function normalizeSceneSetting(settingName, locations = []) {
  if (!settingName) return ''
  const exact = locations.find((location) => location.name === settingName)
  if (exact) return exact.name
  const fuzzy = locations.find((location) => locationNamesMatch(location.name, settingName))
  if (fuzzy) return fuzzy.name
  return settingName
}

function getAllLocations(projectData) {
  return [...(projectData.locations || []), ...(projectData.inferredLocations || [])]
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
  const promptSeed = resolveSanitizedVisualPromptSeed(scene, scene?.render_state).seed

  // Legacy-safe fallback when the scene has no structured camera data yet.
  if (!cd) {
    return promptSeed
      ? `Scene Description: ${promptSeed}`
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
  const seedBlock = promptSeed
    ? `Scene context: ${promptSeed}`
    : null

  // Join only the blocks that exist.
  return [cameraBlock, stagingBlock, seedBlock].filter(Boolean).join('\n\n')
}

/**
 * Lock the canonical visual identity of content-bearing props such as photos.
 */
export function buildPropVisualContentBlock(scene, projectData) {
  const propEntryMap = new Map(
    getPromptRelevantPropEntries(scene, projectData)
      .map((entry) => [entry.propId, entry])
  )

  const lines = getResolvedPropVisualContentEntries(scene, projectData)
    .map((entry) => {
      const content = (entry.visualContentKey || '').trim()
      if (!content) return null

      const propEntry = propEntryMap.get(entry.propId)
      const propState = propEntry?.state
      const propKind = inferPropKind(propEntry?.prop || {})

      if (isContainedPropState(propState) && propState?.containmentVisibility !== 'fully_visible') {
        return null
      }

      if (propKind === 'photo' && !FRONT_VISIBLE_FACES.has(propState?.visibleFace)) {
        return null
      }

      if (propKind === 'photo') {
        return `- ${entry.name}: The depicted image inside this physical photo carrier is FIXED as: "${content}". Do NOT alter, reinterpret, or substitute the depicted content.`
      }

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

function extractManualPromptCarrier(rawPrompt, authoritativePrompt) {
  const promptText = (rawPrompt || '').trim()
  if (!promptText) return ''

  const authoritativeParagraphs = new Set(
    (authoritativePrompt || '')
      .split(/\n{2,}/)
      .map((entry) => entry.trim())
      .filter(Boolean)
  )

  const kept = promptText
    .split(/\n{2,}/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .filter((entry) => !authoritativeParagraphs.has(entry))
    .filter((entry) => !SYSTEM_PROMPT_PARAGRAPH_RE.test(entry))

  return [...new Set(kept)].join('\n\n').trim()
}

function buildManualPromptCarrierBlock(scene, authoritativePrompt) {
  if (!scene?.promptUserEdited) return null
  const manualNotes = extractManualPromptCarrier(scene?.prompt || '', authoritativePrompt)
  if (!manualNotes) return null

  return `[MANUAL PROMPT NOTES]
- Treat the notes below as user-authored additions only when they do NOT override authoritative character state, prop face visibility, prop continuity, or other resolved scene state.
- If any note conflicts with resolved state, resolved state wins.
${manualNotes}`
}

function buildActionFidelityGuidance(scene, projectData) {
  const sceneText = scene?.text || ''
  const readabilityLockedProps = getReadabilityLockedProps(scene, projectData)
  const lockedPropNames = readabilityLockedProps.map(({ prop }) => prop?.name).filter(Boolean)
  return `ACTION FIDELITY RULES:
- Treat explicitly stated actions, gaze targets, body direction, and relationships in the script as mandatory.
- Do NOT replace a scripted action with a generic pose or a different direction of attention.
- If the script says one character looks at another, the final image must clearly show that directional relationship.
- If the script says a character is looking at a boat, person, object, doorway, letter, or photograph, aim the eyes, head turn, and body attention toward that exact target rather than toward the camera.
- If the script says a character runs, walks, leans, reaches, or turns toward someone or something, the body orientation and movement vector must point toward that target, not toward the viewer, unless the script explicitly calls for a camera-facing move.
- If a scene needs both a reaction face and the thing being seen, prefer profile view, 3/4 view, over-the-shoulder framing, two-plane staging, or a composed diagonal layout before breaking the gaze logic.
- Do NOT make characters front-face the viewer just because the face is prettier or easier to read if that would break who they are looking at or moving toward.
- Readability guidance is subordinate to authoritative prop-face state. If resolved visibleFace says a prop must stay back-only, face-down, or edge-on in this shot${lockedPropNames.length > 0 ? ` (${lockedPropNames.join(', ')})` : ''}, do NOT rotate or restage it just to make the hidden front readable.
- When a reveal matters but authoritative prop-face state keeps the front hidden in this shot, preserve the locked face visibility and communicate the beat through reaction, framing, context, or downstream continuity instead of showing the hidden front.
- Preserve blocking continuity when the surrounding beat implies it. Do not suddenly restage seated characters as standing, or move them to a different part of the room, unless the script clearly signals that change.
- Cinematic freedom may change framing, distance, or visibility, but must not contradict the scripted action.
  - Script excerpt: ${sceneText || '(none)'}`
}

export function buildPaletteAnchors(projectData) {
  const palette = (projectData.customPalette || []).filter(Boolean)
  if (projectData.style !== 'custom' || palette.length === 0) return null

  return `PALETTE ANCHORS:
- Keep the scene color relationships anchored to these dominant palette colors from the primary custom reference image: ${palette.join(', ')}.
- Use them as overall palette guidance for dominant hues, saturation balance, accent colors, and mood.
- Do NOT force every color equally into the frame, but keep the final image clearly compatible with this palette family.`
}

function buildWeatherContinuityGuidance(scene, context = {}) {
  const currentWeather = scene.weatherCondition || ''
  const effectiveWeather = currentWeather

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

function buildPropBlock(scene, projectData) {
  const relevantPropEntries = getPromptRelevantPropEntries(scene, projectData)
    .filter(({ state }) => !isContainedPropState(state))
  if (relevantPropEntries.length === 0) return null

  const assignments = scene.variant_assignments || {}
  const lines = relevantPropEntries.map(({ prop, state }) => {
    const variantId = assignments[prop.prop_id]
    const variant = variantId && Array.isArray(prop.variants)
      ? prop.variants.find((entry) => entry.variant_id === variantId)
      : null
    const desc = (variant && variant.description_en) ? variant.description_en : prop.description_en
    const suffix = variant ? ` [variant: ${variant.variant_name}]` : ''
    const kind = inferPropKind(prop)
    const carrierDetails = [
      state?.enteredCanon ? `canon=${String(state.continuityState || '').toLowerCase()}` : 'canon=scene_local_only',
      state?.continuityCarryForward ? 'carryForward=authoritative' : null,
      state?.continuityPlacementAuthority ? `authority=${state.continuityPlacementAuthority}` : null,
      state?.holder ? `holder=${state.holder}` : null,
      state?.location ? `location=${state.location}` : null,
      state?.locationAnchor ? `locationAnchor=${state.locationAnchor}` : null,
      state?.visibleFace ? `visibleFace=${state.visibleFace}` : null,
    ].filter(Boolean)
    const continuityNote = isSceneLocalOnlyPropState(state)
      ? ' Scene-local visible only in this shot. Do not infer cross-scene carry unless other authoritative continuity state says so.'
      : (state?.continuityCarryForward
        ? ' Authoritative continuity carry-forward is active from prior canon state.'
        : '')

    if (kind === 'photo') {
      const carrierSuffix = carrierDetails.length > 0 ? ` Carrier state: ${carrierDetails.join(', ')}.` : ''
      return `- ${prop.name}${suffix}: Physical photo carrier object. ${desc}${carrierSuffix}${continuityNote}`
    }

    return `- ${prop.name}${suffix}: ${desc}${carrierDetails.length > 0 ? ` [${carrierDetails.join(', ')}]` : ''}${continuityNote}`
  })

  return `[PROP ANCHOR - STRICT CONSISTENCY REQUIRED]
The following props and key assets are relevant to this shot. Distinguish scene-local visibility from authoritative cross-scene continuity exactly as listed. Do NOT promote a scene-local-only prop into stronger continuity on your own. Do NOT deviate from the listed appearance, color, shape, or material. Do NOT improvise or substitute a visually similar alternative:
${lines.join('\n')}`
}

function buildWorldviewBlock(projectData) {
  const filled = (projectData.backgrounds || []).filter((background) => background.description && background.description.trim())
  if (filled.length === 0) return null
  const worldviewText = filled.map((background) => background.description.trim()).join('; ')
  return `[WORLDVIEW CONTEXT]: ${worldviewText}. The overall environment, architecture, and clothing of anonymous background extras MUST match this era and setting.\n[CHARACTER EXCEPTION]: Named character-specific clothing or items explicitly defined in their CHARACTER CONSISTENCY descriptions ALWAYS OVERRIDE the worldview context for those specific characters.`
}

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
  const styleOnlyReferenceRule = projectData.style === 'custom'
    ? buildCustomStyleReferenceUsageRule()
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
    buildActionFidelityGuidance(scene, projectData),
    buildWeatherContinuityGuidance(scene, context),
  ].filter(Boolean)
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

function buildCharacterConsistencyBlock(scene, projectData, label = 'relevant to this scene. If they are visible, maintain consistent appearance. Some selected characters may remain off-screen, be shown only partially, or be implied by viewpoint/continuity:') {
  const { characters = [] } = projectData
  const sceneChars = (scene.characters || [])
    .map((name) => characters.find((char) => charNamesMatch(char.name, name)))
    .filter(Boolean)
  const interaction = describeCharInteraction(scene.text, scene.characters || [])

  if (sceneChars.length === 0) return interaction ? `CHARACTER INTERACTION: ${interaction}` : null

  return `CHARACTER CONSISTENCY REQUIREMENTS:\nThe following characters are ${label}\n${sceneChars.map((char) => `- ${char.name}: ${resolveCharacterForPrompt(char, scene)}`).join('\n')}${interaction ? `\nINTERACTION: ${interaction}` : ''}`
}

function collectReferenceImages(scene, projectData) {
  const customStyleRefs = projectData.style === 'custom'
    ? (projectData.customImagePreviews || []).slice(0, 1)
    : []
  const characterReferenceSelections = getCharacterReferenceCandidates(scene, projectData)
    .map((character) => pickNeutralCharacterReferenceWithDiagnostics(character))
  const resolvedCharacterSelections = characterReferenceSelections
    .filter((selection) => selection.imageUrl)
  const resolvedCharImages = resolvedCharacterSelections.map((selection) => selection.imageUrl)
  const characterSheetReferenceDiagnostics = characterReferenceSelections.map((selection) => ({
    characterId: selection.characterId,
    characterName: selection.characterName,
    sourceKey: selection.sourceKey,
    sourceRole: selection.sourceRole,
    fallbackUsed: selection.fallbackUsed,
    warningCode: selection.warningCode,
    availableKeys: selection.availableKeys,
  }))
  const referenceWarnings = characterSheetReferenceDiagnostics
    .filter((entry) => entry.warningCode)
    .map((entry) => ({
      code: entry.warningCode,
      characterId: entry.characterId,
      characterName: entry.characterName,
      sourceKey: entry.sourceKey,
      message: 'No neutral/default/base-like character sheet split was available; Step5 used the first available expression split as an identity fallback.',
    }))
  const diagnostics = {
    characterSheetReferences: characterSheetReferenceDiagnostics,
    warnings: referenceWarnings,
  }

  if (customStyleRefs.length > 0 && resolvedCharImages.length > 0) {
    return {
      images: [...customStyleRefs, ...resolvedCharImages],
      type: 'custom style + neutral identity sheets',
      referenceBindings: [
        ...customStyleRefs.map((_, index) => ({ index, role: 'style_reference' })),
        ...resolvedCharacterSelections.map((_, index) => ({ index: customStyleRefs.length + index, role: 'character_sheet_reference' })),
      ],
      diagnostics,
    }
  }
  if (customStyleRefs.length > 0) {
    return {
      images: customStyleRefs,
      type: 'custom style only',
      referenceBindings: customStyleRefs.map((_, index) => ({ index, role: 'style_reference' })),
      diagnostics,
    }
  }
  if (resolvedCharImages.length > 0) {
    return {
      images: resolvedCharImages,
      type: 'neutral identity sheets',
      referenceBindings: resolvedCharacterSelections.map((_, index) => ({ index, role: 'character_sheet_reference' })),
      diagnostics,
    }
  }
  return { images: [], type: 'none', referenceBindings: [], diagnostics }
}

export function buildSceneRenderPackage(scene, projectData, context = {}, mode = 'full') {
  if (normalizeSceneAuthorityStatus(scene?.authorityStatus) !== 'authoritative') {
    return {
      prompt: '',
      apiPrompt: '',
      mode,
      authoritative: false,
      renderBlockedReason: 'scene-not-authoritative',
    }
  }

  const { style, ratio } = projectData
  const promptContext = buildEffectivePromptContext(scene, context.previousScene || null)
  const sanitizedSeedData = resolveSanitizedVisualPromptSeed(scene, scene?.render_state)
  const authoritySignature = scene?.render_state?.derivedCaches?.authoritySignature || buildSceneAuthoritySignature(scene)
  const historicalPromptSnapshot = getHistoricalPromptSnapshot(scene)
  const promptScene = {
    ...scene,
    ...promptContext.values,
    visualPromptSeed: sanitizedSeedData.seed || '',
  }
  const locations = getAllLocations(projectData)
  const dir = autoAssignDirection(promptScene)
  const normalizedSetting = normalizeSceneSetting(promptScene.setting, locations)
  const location = locations.find((entry) => entry.name === normalizedSetting)
  const locationDescription = location?.description || ''
  const qualityNote = mode === 'hd'
    ? 'ULTRA HIGH DEFINITION: Maximum quality, extreme detail, professional commercial illustration finish, crisp sharp lines, richly detailed textures and surfaces.'
    : 'Ultra high quality render. Maximum detail, crisp lines, rich colors, professional illustration finish.'
  const customStyleNotes = style === 'custom' && projectData.customStyleDescription
    ? `Additional style notes from art director: ${projectData.customStyleDescription}`
    : null

  const characterBlock = buildCharacterConsistencyBlock(promptScene, projectData)
  const propAnchorBlock = buildPropBlock(promptScene, projectData)
  const propVisualContentBlock = buildPropVisualContentBlock(promptScene, projectData)
  const propFaceVisibilityBlock = buildPropFaceVisibilityBlock(promptScene, projectData)
  const relationStagingBlock = buildRelationStagingBlock(promptScene, projectData)
  const containmentGraphBlock = buildContainmentGraphBlock(promptScene, projectData)
  const worldviewBlock = buildWorldviewBlock(projectData)
  const softContextBlock = buildSoftContextFallbackBlock(promptContext)
  const basePrompt = [
    `Create a ${ratio || '16:9'} aspect ratio image. ${qualityNote}`,
    `${STYLE_PROMPTS_FULL[style] || STYLE_PROMPTS_FULL.custom}\n\nAll elements in the image including background, characters, and objects must follow the same art style consistently.`,
    customStyleNotes,
    `Camera: ${dir.camera}. Composition: ${dir.composition}. Lighting: ${dir.lighting}.`,
    buildFinalImagePrompt(promptScene),
    (promptScene.spatialRole || promptScene.spatialContinuity || promptScene.spatialGroupId)
      ? [
          'SPATIAL CONTINUITY:',
          promptScene.spatialRole ? `role=${promptScene.spatialRole}` : null,
          promptScene.spatialGroupId ? `group=${promptScene.spatialGroupId}` : null,
          promptScene.spatialContinuity ? `notes=${promptScene.spatialContinuity}` : null,
        ].filter(Boolean).join('; ')
      : null,
    promptScene.weatherCondition ? `WEATHER: ${promptScene.weatherCondition}` : null,
    characterBlock,
    characterBlock ? buildCharacterSheetReferencePolicyBlock() : null,
    relationStagingBlock,
    containmentGraphBlock,
    propAnchorBlock,
    propVisualContentBlock,
    propFaceVisibilityBlock,
    worldviewBlock,
    softContextBlock,
    (locationDescription || normalizedSetting || promptScene.setting)
      ? `SETTING: ${locationDescription || normalizedSetting || promptScene.setting}`
      : null,
    BLOCK_INSERT_SENTINEL,
    `[CRITICAL RULE - NO TEXT]\n- The image must be purely visual with ZERO text elements.\n- Do NOT render ANY text, letters, words, numbers, signs, labels, captions, titles, watermarks, signatures, or written characters of any language anywhere in the image.\n- This includes book spines, license plates, newspaper headlines, computer screens, graffiti, street signs, tattoos with lettering, and abstract squiggles that resemble writing.\n- If a sign, book cover, banner, scroll, or screen appears in the scene, leave its surface blank, illegible, or filled with non-linguistic decorative patterns only.`,
    `[NEGATIVE / AVOID]\n- Blurry, low resolution, pixelated, or noisy output.\n- Distorted anatomy, extra limbs, fused fingers, malformed hands, floating body parts.\n- Watermarks, signatures, artist stamps, copyright notices.\n- White borders, black borders, colored borders, or any decorative frame edges not specified in the scene.\n- Vignette overlays or darkened corners as a stylistic choice (unless specified by lighting).\n- Multiple art styles or rendering modes mixed within a single image.\n- Collage layout, split screen, multi-panel grid, or contact sheet appearance.\n- Color palette swatches, color charts, reference thumbnails, or UI overlay elements bled from reference images.\n- Text, fonts, letters, numbers, captions, or subtitles anywhere in the image.\n- Depth-sorting errors: foreground figures floating above ground, background characters at the same scale as foreground figures.\n- Anatomy crowding: characters overlapping so severely that limbs or faces are unreadable.\n- Color banding, posterization, or flat gradient fills inconsistent with the chosen art style.${promptScene?.camera_directive?.camera_angle === 'first_person_pov' ? '\n- Frontal face portrait of the POV character.\n- Character looking directly at the camera or viewer.\n- Front-facing full body of the POV subject.' : ''}`,
  ].filter(Boolean).join('\n\n')

  const replacementCharacterBlock = buildCharacterConsistencyBlock(promptScene, projectData, 'appear in this scene. Maintain consistent appearance:')
  const internalBlocks = [
    ...buildInternalPromptSections(promptScene, projectData, context),
    buildManualPromptCarrierBlock(promptScene, basePrompt),
  ].filter(Boolean)
  const apiPrompt = applyCameraOverride(composeApiPrompt(basePrompt, replacementCharacterBlock, internalBlocks), promptScene)
  const refImagePlan = collectReferenceImages(promptScene, projectData)

  return {
    basePrompt,
    apiPrompt,
    authoritySignature,
    historicalPromptSnapshot,
    promptContext,
    characterBlock: replacementCharacterBlock,
    propBlocks: {
      relationStagingBlock,
      containmentGraphBlock,
      propAnchorBlock,
      propVisualContentBlock,
      propFaceVisibilityBlock,
      worldviewBlock,
    },
    refImagePlan,
    renderWarnings: formatValidationIssues(scene?.validation?.issues || []),
    manualNoteBlock: buildManualPromptCarrierBlock(promptScene, basePrompt),
  }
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
  return (projectData.scenes || []).flatMap((scene) => formatValidationIssues(scene?.validation?.issues || []))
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
    base_styling_core_en: c.base_styling_core_en || c.styling_description_en || '',
    default_outfit_state_en: c.default_outfit_state_en || '',
    styling_description_en: c.styling_description_en || c.base_styling_core_en || '',
    removable_layers: Array.isArray(c.removable_layers) ? c.removable_layers : [],
    aliases: normalizeAliases(c.aliases),
    variants: (Array.isArray(c.variants) ? c.variants : []).map(v => ({
      ...v,
      aliases: normalizeAliases(v.aliases),
      activationEvidence: normalizeActivationEvidence(v),
      evidenceScenes: Array.isArray(v.evidenceScenes) ? v.evidenceScenes.filter(Boolean) : [],
      generatedBy: v.generatedBy || 'legacy',
      generationConfidence: Number.isFinite(Number(v.generationConfidence)) ? Number(v.generationConfidence) : 0,
    })),
  }))

  const props = (projectData.props || []).map(p => ({
    ...p,
    visual_content: p.visual_content ?? '',
    visualContentKey: p.visualContentKey ?? p.visual_content ?? '',
    aliases: normalizeAliases(p.aliases),
    kind: inferPropKind(p),
    requiresFaceStateWhenPresent: typeof p.requiresFaceStateWhenPresent === 'boolean'
      ? p.requiresFaceStateWhenPresent
      : ['photo', 'document'].includes(inferPropKind(p)),
    carryForwardPolicy: normalizeCarryForwardPolicy(p.carryForwardPolicy),
  }))

  const scenes = (projectData.scenes || []).map(s => ({
    ...s,
    scenePropOverrides: (s.scenePropOverrides && typeof s.scenePropOverrides === 'object')
      ? s.scenePropOverrides
      : {},
    prop_visual_content_overrides: (s.prop_visual_content_overrides && typeof s.prop_visual_content_overrides === 'object')
      ? s.prop_visual_content_overrides
      : {},
    validation: (s.validation && typeof s.validation === 'object')
      ? s.validation
      : null,
    physical_interactions: sanitizePhysicalInteractions(s.physical_interactions, { props }),
    authorityStatus: normalizeSceneAuthorityStatus(
      s.authorityStatus,
      s.sceneContextNeedsRefresh ? 'suggestion' : (s.text ? 'suggestion' : 'authoritative')
    ),
    boundarySource: normalizeBoundarySource(s.boundarySource, 'legacy'),
    contextDirtyFields: normalizeDirtyFields(s.contextDirtyFields),
    reviewRequiredFields: normalizeReviewRequiredFields(s.reviewRequiredFields),
    contextRefreshAttemptCount: Number.isFinite(Number(s.contextRefreshAttemptCount))
      ? Number(s.contextRefreshAttemptCount)
      : 0,
    lastRefreshStatus: normalizeRefreshStatus(s.lastRefreshStatus, 'ok'),
    historicalPromptSnapshot: (s.historicalPromptSnapshot && typeof s.historicalPromptSnapshot === 'object')
      ? s.historicalPromptSnapshot
      : undefined,
  }))

  return { ...projectData, schema_version: '1.9.0', characters, props, scenes }
}
