const PROP_FACE_VALUES = new Set([
  'toward_camera',
  'away_from_camera',
  'on_surface_face_up',
  'on_surface_face_down',
  'edge_on',
])

const MUTABLE_APPEARANCE_RE = /\b(outfit|clothing|dress|robe|cloak|hood|uniform|armor|coat|jacket|shirt|pants|skirt|boots|sandals|hair|hairstyle|hairline|braid|ponytail|bun|fringe|bangs|accessor(?:y|ies)|necklace|earring|bracelet|ring|hat|veil|makeup|mud|dirt|dust|wet|soaked|bloody|bloodstained|bandage|bruise|wound|scar|tear-stained|fatigue|tired|sweat|damage)\b/i
const PROP_CONTENT_RE = /\b(photo|photograph|portrait|picture|image|shows|depicts|displayed|content|lettering|written|text|headline|inscription)\b/i
const FACE_VISIBILITY_RE = /\b(front|back|face-up|face-down|toward camera|away from camera|facing the camera|blank back)\b/i
const READABLE_SURFACE_RE = /\b(photo|photograph|portrait|picture|image|letter|letters|document|documents|note|notes|paper|papers|page|pages|postcard|book|books|newspaper|magazine|poster|sign|screen|tablet)\b/i
const FACE_UP_RE = /\b(face[- ]up|front side up)\b/i
const FACE_DOWN_RE = /\b(face[- ]down|back side down)\b/i
const FRONT_VISIBLE_RE = /\b(toward(?:s)? camera|facing the camera|front face visible|front side visible|show(?:s|ing|ed)? the front|holds? up|held up|open(?:s|ed)?|unfold(?:s|ed)?)\b/i
const BACK_VISIBLE_RE = /\b(blank back|back surface|back side|backside|rear side|reverse side|away from camera|back facing|turned away|show(?:s|ing|ed)? the back|flip(?:s|ped|ping)?(?: it)? over)\b/i
const CONTENT_REVEAL_RE = /\b(read(?:ing|s)?|look(?:ing|s)? at|glance(?:s|d|ing)? at|stare(?:s|d)? at|examin(?:e|es|ed|ing)|stud(?:y|ies|ied|ying)|show(?:s|ing|ed)?|reveal(?:s|ed|ing)|recogniz(?:e|es|ed|ing)|identify|identified|readable|visible)\b/i
const SENTENCE_RE = /[^.!?]+[.!?]?/g

function asArray(value) {
  if (!value) return []
  return Array.isArray(value) ? value.filter(Boolean) : [value].filter(Boolean)
}

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeLowerSet(values) {
  return new Set(asArray(values).map((value) => normalizeText(value).toLowerCase()).filter(Boolean))
}

function getCharacterKey(char) {
  return char?.id || char?.name || ''
}

function getSceneRenderState(scene) {
  return scene?.render_state && typeof scene.render_state === 'object' ? scene.render_state : {}
}

function getCharacterStateMap(scene) {
  const characters = getSceneRenderState(scene).characters
  return characters && typeof characters === 'object' ? characters : {}
}

function getPropStateMap(scene) {
  const props = getSceneRenderState(scene).props
  return props && typeof props === 'object' ? props : {}
}

function hasObjectValues(value) {
  return Boolean(value && typeof value === 'object' && Object.keys(value).length > 0)
}

export function isPromptRelevantPropState(propState) {
  return Boolean(propState && (propState.present || propState.continuityCarryForward))
}

function getSceneManualOverrides(scene) {
  const manualOverrides = scene?.manualOverrides
  return manualOverrides && typeof manualOverrides === 'object' ? manualOverrides : {}
}

function getCharacterManualOverride(scene, charKey) {
  const overrides = getSceneManualOverrides(scene).characters
  if (!overrides || typeof overrides !== 'object') return {}
  return overrides[charKey] && typeof overrides[charKey] === 'object' ? overrides[charKey] : {}
}

function getScenePropOverrides(scene) {
  const overrides = scene?.scenePropOverrides
  if (overrides && typeof overrides === 'object') return overrides
  return {}
}

function getPropOverride(scene, propId) {
  const overrides = getScenePropOverrides(scene)
  if (overrides[propId] && typeof overrides[propId] === 'object') return overrides[propId]
  return {}
}

function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function pickVisibilityRole(scene, characterName) {
  if ((scene.focusCharacters || []).includes(characterName)) return 'focus'
  if ((scene.supportingCharacters || []).includes(characterName)) return 'supporting'
  if ((scene.offscreenCharacters || []).includes(characterName)) return 'offscreen'
  return 'present'
}

function getIdentityAnchor(char) {
  return normalizeText(char?.identityAnchor || char?.biometric_description_en || char?.description || '')
}

function getBaseAppearanceInit(char) {
  return normalizeText(char?.baseAppearanceInit || char?.styling_description_en || '')
}

function getVariantMetadata(variant) {
  const metadata = (variant?.metadata && typeof variant.metadata === 'object')
    ? variant.metadata
    : ((variant?.activation && typeof variant.activation === 'object') ? variant.activation : {})

  return {
    locationIds: normalizeLowerSet(metadata.locationIds || metadata.locations || metadata.location_names),
    timeOfDay: normalizeLowerSet(metadata.timeOfDay || metadata.time_of_day || metadata.times),
    keywords: normalizeLowerSet(metadata.keywords || metadata.textIncludes || metadata.text_includes),
    continuityModes: normalizeLowerSet(metadata.continuityModes || metadata.continuity_modes),
    priority: Number(variant?.priority ?? metadata.priority ?? 0) || 0,
  }
}

function evaluateHardActivation(variant, scene, environmentState) {
  const metadata = getVariantMetadata(variant)
  const sceneText = `${scene?.text || ''} ${scene?.summary || ''}`.toLowerCase()
  const locationId = normalizeText(environmentState?.locationId || scene?.setting).toLowerCase()
  const timeOfDay = normalizeText(environmentState?.timeOfDay || scene?.timeOfDay).toLowerCase()

  const checks = [
    metadata.locationIds.size > 0 ? metadata.locationIds.has(locationId) : null,
    metadata.timeOfDay.size > 0 ? metadata.timeOfDay.has(timeOfDay) : null,
    metadata.keywords.size > 0
      ? Array.from(metadata.keywords).some((keyword) => sceneText.includes(keyword))
      : null,
  ].filter((value) => value !== null)

  if (checks.length === 0) return false
  return checks.every(Boolean)
}

function scoreSoftHints(variant, scene) {
  const metadata = getVariantMetadata(variant)
  const haystack = `${scene?.continuityMode || ''} ${scene?.summary || ''} ${scene?.text || ''}`.toLowerCase()
  return Array.from(metadata.continuityModes).reduce((score, hint) => (
    haystack.includes(hint) ? score + 1 : score
  ), 0)
}

function sortVariantCandidates(candidates, scene) {
  return [...candidates].sort((left, right) => {
    const softDelta = scoreSoftHints(right, scene) - scoreSoftHints(left, scene)
    if (softDelta !== 0) return softDelta

    const priorityDelta = getVariantMetadata(right).priority - getVariantMetadata(left).priority
    if (priorityDelta !== 0) return priorityDelta

    return String(left?.variant_id || '').localeCompare(String(right?.variant_id || ''))
  })
}

function resolveActiveVariant(char, scene, previousCharacterState, environmentState) {
  const charKey = getCharacterKey(char)
  const manualOverride = getCharacterManualOverride(scene, charKey)
  const assignments = scene?.variant_assignments && typeof scene.variant_assignments === 'object'
    ? scene.variant_assignments
    : {}
  const assignedVariantId = assignments[char?.id] || assignments[char?.name]
  const variants = Array.isArray(char?.variants) ? char.variants : []

  if (manualOverride.explicitBreak || scene?.explicitBreak === true) {
    return { activeVariantId: null, reason: 'explicit-break' }
  }

  if (manualOverride.activeVariantId) {
    return { activeVariantId: manualOverride.activeVariantId, reason: 'manual-override' }
  }

  if (assignedVariantId) {
    return { activeVariantId: assignedVariantId, reason: 'user-assignment' }
  }

  const hardMatches = variants.filter((variant) => evaluateHardActivation(variant, scene, environmentState))
  if (hardMatches.length === 1) {
    return { activeVariantId: hardMatches[0].variant_id, reason: 'hard-match' }
  }

  if (hardMatches.length > 1) {
    const [winner] = sortVariantCandidates(hardMatches, scene)
    return { activeVariantId: winner?.variant_id || null, reason: 'hard-tiebreak' }
  }

  if (previousCharacterState?.activeVariantId) {
    return { activeVariantId: previousCharacterState.activeVariantId, reason: 'carry-forward' }
  }

  if (variants.length > 1) {
    const softEligible = sortVariantCandidates(variants, scene)
    if (softEligible.length > 0 && scoreSoftHints(softEligible[0], scene) > 0) {
      return { activeVariantId: softEligible[0].variant_id, reason: 'soft-tiebreak' }
    }
  }

  return { activeVariantId: null, reason: 'base' }
}

function buildResolvedAppearanceState(identityAnchor, baselineAppearance, variantDelta) {
  const baseline = normalizeText(baselineAppearance)
  const delta = normalizeText(variantDelta)
  if (!delta) return baseline

  const sections = []
  if (baseline) sections.push(`[CURRENT RESOLVED APPEARANCE]: ${baseline}`)
  sections.push(`[ACTIVE VARIANT DELTA]: ${delta}`)
  sections.push('[RESOLUTION RULE]: Apply the active variant as a delta-only override. Any mutable appearance element not explicitly changed by the active variant MUST stay exactly as already resolved in the current appearance state. Do NOT reset unstated outfit, hair, accessory, or body-condition details to the base sheet.')
  return sections.join('\n')
}

function hasMutableAppearanceOverride(characterState) {
  return Boolean(
    normalizeText(characterState?.activeVariantDelta) ||
    normalizeText(characterState?.resolvedAppearanceState) !== normalizeText(characterState?.baseAppearanceInit)
  )
}

function findCharacterState(scene, charKeyOrName) {
  const stateMap = getCharacterStateMap(scene)
  return stateMap[charKeyOrName]
    || Object.values(stateMap).find((entry) => entry?.name === charKeyOrName)
    || null
}

function findPropState(scene, propId) {
  const stateMap = getPropStateMap(scene)
  return stateMap[propId] || null
}

function extractLegacyPropFace(scene, propId, propName) {
  const physicalInteractions = Array.isArray(scene?.physical_interactions) ? scene.physical_interactions : []
  const match = physicalInteractions.find((entry) => {
    const targetId = normalizeText(entry?.target_id)
    if (!targetId || !entry?.prop_face) return false
    return targetId === propId || targetId.toLowerCase() === normalizeText(propName).toLowerCase()
  })
  return match?.prop_face && PROP_FACE_VALUES.has(match.prop_face) ? match.prop_face : ''
}

function sceneMentionsProp(scene, prop) {
  const haystack = `${scene?.text || ''} ${scene?.summary || ''}`.trim()
  if (!haystack) return false

  const candidates = [prop?.name, prop?.prop_id].map(normalizeText).filter(Boolean)
  return candidates.some((candidate) => new RegExp(`\\b${escapeRegExp(candidate)}\\b`, 'i').test(haystack))
}

function isReadableSurfaceProp(prop, visualContentKey = '') {
  const haystack = [
    prop?.name,
    prop?.description_en,
    prop?.asset_type,
    visualContentKey,
  ].filter(Boolean).join(' ')

  return READABLE_SURFACE_RE.test(haystack) || PROP_CONTENT_RE.test(haystack)
}

function requiresVisibleFace(scene, prop, visualContentKey, explicitlyPresent, continuityCarryForward) {
  if (!explicitlyPresent && !continuityCarryForward) return false

  const sceneText = `${scene?.text || ''} ${scene?.summary || ''}`.trim()
  const focusedPropId = normalizeText(scene?.camera_directive?.focus_target_id)
  return (
    isReadableSurfaceProp(prop, visualContentKey)
    || (sceneMentionsProp(scene, prop) && (CONTENT_REVEAL_RE.test(sceneText) || FACE_VISIBILITY_RE.test(sceneText)))
    || focusedPropId === normalizeText(prop?.prop_id)
  )
}

function resolveVisibleFace(scene, prop, previousState, override, legacyVisibleFace, visualContentKey, explicitlyPresent, continuityCarryForward) {
  const manualFace = normalizeText(override.visibleFace)
  if (PROP_FACE_VALUES.has(manualFace)) {
    return { value: manualFace, source: 'manual-override', required: true, invalid: false }
  }

  const required = requiresVisibleFace(
    scene,
    prop,
    visualContentKey,
    explicitlyPresent,
    continuityCarryForward
  )
  if (!required) {
    return { value: '', source: '', required: false, invalid: false }
  }

  const sceneText = `${scene?.text || ''} ${scene?.summary || ''}`.trim()
  const propMentioned = sceneMentionsProp(scene, prop)
  const focusedPropId = normalizeText(scene?.camera_directive?.focus_target_id)
  const sceneTargetsProp = propMentioned || focusedPropId === normalizeText(prop?.prop_id)

  if (sceneTargetsProp && FACE_DOWN_RE.test(sceneText)) {
    return { value: 'on_surface_face_down', source: 'deterministic-face-down', required: true, invalid: false }
  }

  if (sceneTargetsProp && FACE_UP_RE.test(sceneText)) {
    return { value: 'on_surface_face_up', source: 'deterministic-face-up', required: true, invalid: false }
  }

  if (sceneTargetsProp && BACK_VISIBLE_RE.test(sceneText)) {
    return { value: 'away_from_camera', source: 'deterministic-back-surface', required: true, invalid: false }
  }

  if (sceneTargetsProp && FRONT_VISIBLE_RE.test(sceneText)) {
    return { value: 'toward_camera', source: 'deterministic-front-facing', required: true, invalid: false }
  }

  if (PROP_FACE_VALUES.has(legacyVisibleFace)) {
    return { value: legacyVisibleFace, source: 'legacy-import', required: true, invalid: false }
  }

  const carriedFace = normalizeText(previousState?.visibleFace)
  if (PROP_FACE_VALUES.has(carriedFace)) {
    return { value: carriedFace, source: 'carry-forward', required: true, invalid: false }
  }

  if ((sceneTargetsProp && CONTENT_REVEAL_RE.test(sceneText)) || isReadableSurfaceProp(prop, visualContentKey)) {
    return { value: 'toward_camera', source: 'deterministic-front-readability', required: true, invalid: false }
  }

  return { value: '', source: 'missing-required', required: true, invalid: true }
}

function mirrorPropFaceFromState(physicalInteractions, propStateMap, propsByName) {
  const base = Array.isArray(physicalInteractions) ? physicalInteractions : []
  const mirrored = base.map((entry) => {
    const targetId = normalizeText(entry?.target_id)
    const targetProp = propStateMap[targetId]
      || propsByName.get(targetId.toLowerCase())
      || null
    if (!targetProp) {
      return {
        ...entry,
        prop_face: '',
      }
    }

    return {
      ...entry,
      prop_face: isPromptRelevantPropState(targetProp) ? (targetProp.visibleFace || '') : '',
    }
  })

  Object.values(propStateMap).forEach((propState) => {
    if (!isPromptRelevantPropState(propState) || !propState.visibleFace) return
    const alreadyMirrored = mirrored.some((entry) => (
      normalizeText(entry?.target_id) === propState.propId
      || normalizeText(entry?.target_id).toLowerCase() === normalizeText(propState.name).toLowerCase()
    ))
    if (alreadyMirrored) return

    mirrored.push({
      subject_id: propState.holder || 'unspecified_human',
      target_id: propState.propId,
      contact_points: '',
      spatial_vector: '',
      prop_face: propState.visibleFace,
    })
  })

  return mirrored
}

function splitSentences(text) {
  return normalizeText(text).match(SENTENCE_RE) || []
}

function sentenceMentionsPropContent(sentence, propNames) {
  const lower = sentence.toLowerCase()
  return propNames.some((name) => lower.includes(name)) && PROP_CONTENT_RE.test(lower)
}

function sentenceMentionsFaceVisibility(sentence, propNames) {
  const lower = sentence.toLowerCase()
  return propNames.some((name) => lower.includes(name)) && FACE_VISIBILITY_RE.test(lower)
}

function sentenceMentionsNamedAppearance(sentence, characterNames) {
  const lower = sentence.toLowerCase()
  return characterNames.some((name) => lower.includes(name)) && MUTABLE_APPEARANCE_RE.test(lower)
}

function buildSafeDeterministicFallbackSeed(scene, renderState) {
  const focusNames = Object.values(renderState?.characters || {})
    .filter((entry) => entry.present && entry.visibilityRole !== 'offscreen')
    .map((entry) => entry.name)
    .filter(Boolean)

  const focusLabel = focusNames.length > 0
    ? focusNames.join(' and ')
    : 'the current dramatic beat'

  const settingLabel = normalizeText(scene?.setting) || 'the established setting'
  const timeLabel = normalizeText(scene?.timeOfDay) || 'the established time of day'
  const weatherLabel = normalizeText(scene?.weatherCondition) || 'the established weather'
  const shotLabel = normalizeText(scene?.shotRefinement) || 'the current framing emphasis'

  return [
    `A cinematic shot centered on ${focusLabel}, preserving the current action without restating clothing, hair, or prop contents.`,
    `The framing follows ${shotLabel}, with clear pose, emotion, gaze, and spatial readability.`,
    `The environment remains anchored to ${settingLabel} at ${timeLabel}, staying compatible with ${weatherLabel}.`,
    'Lighting, mood, and atmosphere should support the immediate dramatic beat while keeping the prompt appearance-neutral.',
  ].join(' ')
}

export function sanitizeVisualPromptSeed(seed, scene, renderState) {
  const sentences = splitSentences(seed)
  const characterNames = Object.values(renderState?.characters || {})
    .map((entry) => normalizeText(entry?.name).toLowerCase())
    .filter(Boolean)
  const propNames = Object.values(renderState?.props || {})
    .map((entry) => normalizeText(entry?.name).toLowerCase())
    .filter(Boolean)

  const kept = []
  const removed = []

  sentences.forEach((sentence) => {
    const trimmed = normalizeText(sentence)
    if (!trimmed) return

    if (sentenceMentionsNamedAppearance(trimmed, characterNames)) {
      removed.push({ sentence: trimmed, type: 'named-appearance' })
      return
    }

    if (sentenceMentionsPropContent(trimmed, propNames)) {
      removed.push({ sentence: trimmed, type: 'prop-content' })
      return
    }

    if (sentenceMentionsFaceVisibility(trimmed, propNames)) {
      removed.push({ sentence: trimmed, type: 'prop-face' })
      return
    }

    kept.push(trimmed)
  })

  const scrubbed = kept.join(' ').trim()
  if (scrubbed.length >= 60 && kept.length > 0) {
    return {
      seed: scrubbed,
      removed,
      invalid: false,
      usedFallback: false,
    }
  }

  return {
    seed: buildSafeDeterministicFallbackSeed(scene, renderState),
    removed,
    invalid: true,
    usedFallback: true,
  }
}

export function resolveEnvironmentState(scene, previousScene) {
  const previousEnvironment = getSceneRenderState(previousScene).environment || {}
  const manualOverrides = getSceneManualOverrides(scene).environment || {}

  return {
    locationId: normalizeText(manualOverrides.locationId || scene.setting || previousEnvironment.locationId || ''),
    timeOfDay: normalizeText(manualOverrides.timeOfDay || scene.timeOfDay || previousEnvironment.timeOfDay || ''),
    weatherCondition: normalizeText(manualOverrides.weatherCondition || scene.weatherCondition || previousEnvironment.weatherCondition || ''),
    spatialGroupId: normalizeText(manualOverrides.spatialGroupId || scene.spatialGroupId || previousEnvironment.spatialGroupId || ''),
    spatialRole: normalizeText(manualOverrides.spatialRole || scene.spatialRole || previousEnvironment.spatialRole || ''),
    continuityBreakFlags: {
      explicit: Boolean(scene?.explicitBreak || scene?.continuityBreak === true || manualOverrides.explicitBreak),
      location: Boolean(manualOverrides.locationBreak || scene?.locationBreak),
      time: Boolean(manualOverrides.timeBreak || scene?.timeBreak),
    },
  }
}

export function resolveCharacterState(scene, projectData, previousScene, environmentState) {
  const previousCharacterStates = getCharacterStateMap(previousScene)
  const selectedCharacters = new Set(scene?.characters || [])
  const allCharacters = Array.isArray(projectData?.characters) ? projectData.characters : []

  return allCharacters.reduce((acc, char) => {
    const charKey = getCharacterKey(char)
    const present = selectedCharacters.has(char.name)
    const previousState = previousCharacterStates[charKey] || previousCharacterStates[char.name] || null
    const variantResolution = resolveActiveVariant(char, scene, previousState, environmentState)
    const variants = Array.isArray(char.variants) ? char.variants : []
    const activeVariant = variants.find((variant) => variant.variant_id === variantResolution.activeVariantId) || null
    const identityAnchor = getIdentityAnchor(char)
    const baseAppearanceInit = getBaseAppearanceInit(char)
    const carryForwardBase = previousState?.resolvedAppearanceState
      ? previousState.resolvedAppearanceState
      : baseAppearanceInit
    const resolvedAppearanceState = buildResolvedAppearanceState(
      identityAnchor,
      carryForwardBase || baseAppearanceInit,
      activeVariant?.description_en || ''
    )

    acc[charKey] = {
      id: charKey,
      name: char.name,
      present,
      visibilityRole: present ? pickVisibilityRole(scene, char.name) : 'absent',
      activeVariantId: variantResolution.activeVariantId,
      variantResolverReason: variantResolution.reason,
      identityAnchor,
      baseAppearanceInit,
      activeVariantDelta: normalizeText(activeVariant?.description_en || ''),
      resolvedAppearanceState,
      hasMutableAppearanceOverride: hasMutableAppearanceOverride({
        baseAppearanceInit,
        activeVariantDelta: activeVariant?.description_en || '',
        resolvedAppearanceState,
      }),
    }

    return acc
  }, {})
}

export function resolvePropState(scene, projectData, previousScene) {
  const previousPropStates = getPropStateMap(previousScene)
  const presentPropIds = new Set(Array.isArray(scene?.props_in_scene) ? scene.props_in_scene : [])
  const allProps = Array.isArray(projectData?.props) ? projectData.props : []

  return allProps.reduce((acc, prop) => {
    const previousState = previousPropStates[prop.prop_id] || null
    const override = getPropOverride(scene, prop.prop_id)
    const explicitlyPresent = presentPropIds.has(prop.prop_id)
    const continuityCarryForward = !explicitlyPresent && (
      isPromptRelevantPropState(previousState) || hasObjectValues(override)
    )
    const legacyVisibleFace = extractLegacyPropFace(scene, prop.prop_id, prop.name)
    const visualContentKey = normalizeText(
      override.visualContentKey
      || override.contentOverride
      || override.visual_content
      || scene?.prop_visual_content_overrides?.[prop.prop_id]
      || previousState?.visualContentKey
      || prop.visualContentKey
      || prop.visual_content
      || ''
    )

    const visibleFaceResolution = resolveVisibleFace(
      scene,
      prop,
      previousState,
      override,
      legacyVisibleFace,
      visualContentKey,
      explicitlyPresent,
      continuityCarryForward
    )

    const condition = normalizeText(
      override.condition
      || previousState?.condition
      || prop.condition
      || ''
    )

    acc[prop.prop_id] = {
      propId: prop.prop_id,
      name: prop.name,
      present: explicitlyPresent,
      continuityCarryForward,
      holder: normalizeText(override.holder || previousState?.holder || ''),
      location: normalizeText(override.location || previousState?.location || ''),
      condition,
      appearanceState: {
        foldState: normalizeText(override.foldState || previousState?.appearanceState?.foldState || ''),
        wetness: normalizeText(override.wetness || previousState?.appearanceState?.wetness || ''),
        crease: normalizeText(override.crease || previousState?.appearanceState?.crease || ''),
        tear: normalizeText(override.tear || previousState?.appearanceState?.tear || ''),
        damage: normalizeText(override.damage || previousState?.appearanceState?.damage || ''),
      },
      visibleFace: PROP_FACE_VALUES.has(visibleFaceResolution.value) ? visibleFaceResolution.value : '',
      visibleFaceSource: visibleFaceResolution.source,
      visibleFaceRequired: visibleFaceResolution.required,
      visibleFaceInvalid: visibleFaceResolution.invalid,
      visualContentKey,
      legacyPropFace: legacyVisibleFace,
    }

    return acc
  }, {})
}

export function resolveRelationState(scene) {
  const physicalInteractions = Array.isArray(scene?.physical_interactions) ? scene.physical_interactions : []
  return {
    physicalInteractions: physicalInteractions.map((entry) => ({
      subject_id: normalizeText(entry?.subject_id),
      target_id: normalizeText(entry?.target_id || 'none') || 'none',
      contact_points: normalizeText(entry?.contact_points),
      spatial_vector: normalizeText(entry?.spatial_vector),
      prop_face: normalizeText(entry?.prop_face),
    })).filter((entry) => entry.subject_id || entry.target_id !== 'none'),
  }
}

export function buildDerivedPromptCaches(scene, renderState) {
  const propStateMap = renderState?.props || {}
  const propsByName = new Map(
    Object.values(propStateMap)
      .filter((entry) => normalizeText(entry?.name))
      .map((entry) => [normalizeText(entry.name).toLowerCase(), entry])
  )
  const sanitizedSeed = sanitizeVisualPromptSeed(
    scene?.visualPromptSeed || '',
    scene,
    renderState
  )

  return {
    visualPromptSeed: sanitizedSeed.seed,
    visualPromptSeedMeta: {
      invalid: sanitizedSeed.invalid,
      usedFallback: sanitizedSeed.usedFallback,
      removed: sanitizedSeed.removed,
    },
    camera_directive: scene?.camera_directive || null,
    physical_interactions: mirrorPropFaceFromState(
      scene?.physical_interactions,
      propStateMap,
      propsByName
    ),
  }
}

export function resolveSceneRenderState(scene, projectData, previousScene) {
  const environment = resolveEnvironmentState(scene, previousScene)
  const characters = resolveCharacterState(scene, projectData, previousScene, environment)
  const props = resolvePropState(scene, projectData, previousScene, environment, characters)
  const relations = resolveRelationState(scene, environment, characters, props)
  const renderState = {
    environment,
    characters,
    props,
    relations,
  }
  const derivedCaches = buildDerivedPromptCaches(scene, renderState)

  return {
    ...renderState,
    derivedCaches,
  }
}

export function normalizeSceneAuthoritativeState(scene, projectData, previousScene) {
  const render_state = resolveSceneRenderState(scene, projectData, previousScene)
  const derivedCaches = render_state.derivedCaches || {}

  return {
    ...scene,
    render_state,
    visualPromptSeed: derivedCaches.visualPromptSeed || scene.visualPromptSeed || '',
    camera_directive: derivedCaches.camera_directive || scene.camera_directive || null,
    physical_interactions: Array.isArray(derivedCaches.physical_interactions)
      ? derivedCaches.physical_interactions
      : (scene.physical_interactions || []),
    scenePropOverrides: getScenePropOverrides(scene),
    prop_visual_content_overrides: (scene.prop_visual_content_overrides && typeof scene.prop_visual_content_overrides === 'object')
      ? scene.prop_visual_content_overrides
      : {},
    promptUserEdited: Boolean(scene?.promptUserEdited),
  }
}

export function recomputeProjectRenderStates(projectData) {
  if (!projectData || typeof projectData !== 'object') return projectData
  const nextScenes = []
  const scenes = Array.isArray(projectData.scenes) ? projectData.scenes : []

  scenes.forEach((scene, index) => {
    const previousScene = index > 0 ? nextScenes[index - 1] : null
    nextScenes.push(normalizeSceneAuthoritativeState(scene, projectData, previousScene))
  })

  return {
    ...projectData,
    scenes: nextScenes,
  }
}

export function getResolvedCharacterPromptDescription(char, scene) {
  const charKey = getCharacterKey(char)
  const state = findCharacterState(scene, charKey) || findCharacterState(scene, char.name)
  if (!state) {
    const bio = getIdentityAnchor(char)
    const base = getBaseAppearanceInit(char)
    return [bio, base].filter(Boolean).join(' ').trim()
  }

  const lines = [
    `[IDENTITY ANCHOR]: ${state.identityAnchor || getIdentityAnchor(char)}`,
  ]

  if (state.resolvedAppearanceState) {
    lines.push(`[RESOLVED APPEARANCE STATE]: ${state.resolvedAppearanceState}`)
  }

  lines.push('[AUTHORITY RULE]: The identity anchor governs biometric identity only. Current outfit, hair styling/state, accessories, body condition, wetness, dirt, fatigue, and any other mutable appearance MUST follow the resolved appearance state. If a sheet image is attached, ignore mutable styling from the sheet whenever it conflicts with the resolved appearance state.')
  return lines.filter(Boolean).join('\n')
}

export function getCharacterReferenceCandidates(scene, projectData) {
  const characters = Array.isArray(projectData?.characters) ? projectData.characters : []
  const renderCharacters = Object.values(getCharacterStateMap(scene))
  const visibleNames = renderCharacters
    .filter((entry) => entry.present && entry.visibilityRole !== 'offscreen')
    .sort((left, right) => {
      const order = { focus: 0, supporting: 1, present: 2, offscreen: 3, absent: 4 }
      return (order[left.visibilityRole] ?? 9) - (order[right.visibilityRole] ?? 9)
    })
    .map((entry) => entry.name)

  return visibleNames
    .map((name) => characters.find((char) => char.name === name))
    .filter(Boolean)
}

export function pickNeutralCharacterReference(character) {
  const splits = character?.combinedSheet?.splits
  if (!splits || typeof splits !== 'object') return null
  if (splits.neutral) return splits.neutral

  const neutralLikeEntry = Object.entries(splits).find(([key, value]) => (
    value && /neutral|default|base|plain/i.test(key)
  ))
  if (neutralLikeEntry) return neutralLikeEntry[1]

  return Object.values(splits).find(Boolean) || null
}

export function getPropVisualContentEntries(scene, projectData) {
  const allProps = Array.isArray(projectData?.props) ? projectData.props : []
  const propStateMap = getPropStateMap(scene)
  return allProps
    .map((prop) => {
      const state = propStateMap[prop.prop_id]
      if (!isPromptRelevantPropState(state) || !state.visualContentKey) return null
      return {
        propId: prop.prop_id,
        name: prop.name,
        visualContentKey: state.visualContentKey,
      }
    })
    .filter(Boolean)
}

export function getPropFaceEntries(scene, projectData) {
  const allProps = Array.isArray(projectData?.props) ? projectData.props : []
  const propStateMap = getPropStateMap(scene)
  return allProps
    .map((prop) => {
      const state = propStateMap[prop.prop_id]
      if (!isPromptRelevantPropState(state) || !state.visibleFace) return null
      return {
        propId: prop.prop_id,
        name: prop.name,
        visibleFace: state.visibleFace,
      }
    })
    .filter(Boolean)
}

export function getPromptRelevantPropEntries(scene, projectData) {
  const allProps = Array.isArray(projectData?.props) ? projectData.props : []
  const propStateMap = getPropStateMap(scene)
  return allProps
    .map((prop) => {
      const state = propStateMap[prop.prop_id]
      if (!isPromptRelevantPropState(state)) return null
      return {
        propId: prop.prop_id,
        prop,
        state,
      }
    })
    .filter(Boolean)
}
