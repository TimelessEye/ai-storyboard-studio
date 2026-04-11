function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeToken(value) {
  return normalizeText(value).toLowerCase().replace(/[\s-]+/g, '_')
}

const TIME_OF_DAY_ALIASES = Object.freeze({
  daybreak: 'dawn',
  sunrise: 'dawn',
  dawn: 'dawn',
  early_morning: 'early_morning',
  morning: 'morning',
  midday: 'day',
  noon: 'day',
  daytime: 'day',
  day: 'day',
  afternoon: 'afternoon',
  late_afternoon: 'afternoon',
  sunset: 'evening',
  dusk: 'evening',
  twilight: 'evening',
  evening: 'evening',
  midnight: 'night',
  night: 'night',
})

const TIME_OF_DAY_MATCH_GROUPS = Object.freeze({
  dawn: ['dawn', 'early_morning', 'morning'],
  early_morning: ['dawn', 'early_morning', 'morning'],
  morning: ['dawn', 'early_morning', 'morning'],
  day: ['day', 'afternoon'],
  afternoon: ['day', 'afternoon', 'evening'],
  evening: ['afternoon', 'evening'],
  night: ['night'],
})

const CONTINUITY_MODE_ALIASES = Object.freeze({
  start_of_day: 'start_of_day',
  beginning_of_day: 'start_of_day',
  morning_start: 'start_of_day',
  transition_to_outdoor: 'transition_to_outdoor',
  outdoor_transition: 'transition_to_outdoor',
  going_out: 'transition_to_outdoor',
  arrival: 'arrival',
})

const STYLE_STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'base',
  'be',
  'dress',
  'dressed',
  'for',
  'has',
  'her',
  'hers',
  'his',
  'in',
  'into',
  'is',
  'of',
  'on',
  'outfit',
  'over',
  'she',
  'simple',
  'the',
  'their',
  'them',
  'they',
  'under',
  'wear',
  'wearing',
  'wears',
  'with',
])

const WARDROBE_LAYER_CATEGORY_TOKENS = new Set([
  'outerwear',
  'wardrobe',
  'layer',
  'costume',
])

const WARDROBE_ITEM_HINT_RE = /\b(cardigan|coat|jacket|scarf|apron|hat|gloves|hoodie|sweater|robe|boots|sandals|shoes)\b/i
const EXPLICIT_WARDROBE_TRANSITION_RE = /\b(put(?:s|ting)? on|slip(?:s|ped|ping)? on|throw(?:s|ing)? on|pull(?:s|ing)? on|wear(?:s|ing)? for the first time|remove(?:s|d|ing)?|take(?:s|n)? off|dress(?:es|ed)? in)\b|걸친다|걸쳤다|걸치고|입는다|입었다|벗는다|벗었다|벗고/i
const CARRY_FORWARD_WARDROBE_RE = /\b(continues? to wear|still wears?|keeps wearing|remains in|maintains?|wears? her existing|worn in subsequent scenes)\b|계속|계속해서|여전히|유지|이후 장면|다음 장면/i

function tokenizeStyleDescription(value) {
  return new Set(
    normalizeText(value)
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .map((token) => token.trim())
      .filter((token) => token && !STYLE_STOP_WORDS.has(token))
  )
}

function tokenizeWardrobeDescription(value) {
  return Array.from(tokenizeStyleDescription(value)).filter((token) => token.length >= 3)
}

export function normalizeLocationId(value) {
  return normalizeToken(value)
}

export function normalizeTimeOfDayId(value) {
  const token = normalizeToken(value)
  return TIME_OF_DAY_ALIASES[token] || token
}

export function normalizeContinuityModeId(value) {
  const token = normalizeToken(value)
  return CONTINUITY_MODE_ALIASES[token] || token
}

export function getCharacterDefaultOutfitState(character = {}) {
  return normalizeText(character?.default_outfit_state_en || character?.defaultOutfitState || '')
}

export function getCharacterAppearanceBaseline(character = {}, fallbackBaseDescription = '') {
  return getCharacterDefaultOutfitState(character)
    || normalizeText(character?.base_styling_core_en || character?.styling_description_en || fallbackBaseDescription || '')
}

export function normalizeVariantActivationEvidence(value = {}) {
  const source = value && typeof value === 'object' ? value : {}
  return {
    locationIds: Array.isArray(source.locationIds)
      ? Array.from(new Set(source.locationIds.map(normalizeLocationId).filter(Boolean)))
      : [],
    timeOfDay: Array.isArray(source.timeOfDay)
      ? Array.from(new Set(source.timeOfDay.map(normalizeTimeOfDayId).filter(Boolean)))
      : [],
    keywords: Array.isArray(source.keywords)
      ? Array.from(new Set(source.keywords.map((entry) => normalizeText(entry).toLowerCase()).filter(Boolean)))
      : [],
    continuityModes: Array.isArray(source.continuityModes)
      ? Array.from(new Set(source.continuityModes.map(normalizeContinuityModeId).filter(Boolean)))
      : [],
    priority: Number(source.priority ?? 0) || 0,
  }
}

export function hasActivationEvidence(value) {
  const evidence = value?.activationEvidence
    ? normalizeVariantActivationEvidence(value.activationEvidence)
    : normalizeVariantActivationEvidence(value)

  return evidence.locationIds.length > 0
    || evidence.timeOfDay.length > 0
    || evidence.keywords.length > 0
    || evidence.continuityModes.length > 0
    || evidence.priority !== 0
}

export function variantLooksDistinctFromBase(baseDescription, variantDescription) {
  const normalizedVariant = normalizeText(variantDescription)
  if (!normalizedVariant) return false

  const baseTokens = tokenizeStyleDescription(baseDescription)
  const variantTokens = tokenizeStyleDescription(normalizedVariant)
  if (variantTokens.size === 0) return false

  for (const token of variantTokens) {
    if (!baseTokens.has(token)) return true
  }
  return false
}

export function buildNormalizedVariantBundle(variant = {}, owner = 'user') {
  const hasAuthoredActivationEvidence = Boolean(variant.activationEvidence && typeof variant.activationEvidence === 'object')
    || Boolean(variant.metadata && typeof variant.metadata === 'object')
    || Boolean(variant.activation && typeof variant.activation === 'object')

  const evidenceSource = (variant.activationEvidence && typeof variant.activationEvidence === 'object')
    ? variant.activationEvidence
    : ((variant.metadata && typeof variant.metadata === 'object')
      ? variant.metadata
      : ((variant.activation && typeof variant.activation === 'object') ? variant.activation : {}))

  return {
    ...variant,
    activationEvidence: normalizeVariantActivationEvidence({
      locationIds: evidenceSource.locationIds || evidenceSource.locations || evidenceSource.location_names,
      timeOfDay: evidenceSource.timeOfDay || evidenceSource.time_of_day || evidenceSource.times,
      keywords: evidenceSource.keywords || evidenceSource.textIncludes || evidenceSource.text_includes,
      continuityModes: evidenceSource.continuityModes || evidenceSource.continuity_modes,
      priority: variant.priority ?? evidenceSource.priority ?? 0,
    }),
    generatedBy: typeof variant.generatedBy === 'string' && variant.generatedBy.trim()
      ? variant.generatedBy.trim()
      : owner,
    generationConfidence: Number.isFinite(Number(variant.generationConfidence))
      ? Number(variant.generationConfidence)
      : (owner === 'auto' ? 0.8 : (hasAuthoredActivationEvidence ? 1 : 0)),
    activationBundleReviewRequired: typeof variant.activationBundleReviewRequired === 'boolean'
      ? variant.activationBundleReviewRequired
      : !hasAuthoredActivationEvidence,
  }
}

export function buildNormalizedVariantSuggestion(variant = {}, owner = 'auto') {
  return {
    ...buildNormalizedVariantBundle(variant, owner),
    reviewStatus: typeof variant.reviewStatus === 'string' && variant.reviewStatus.trim()
      ? variant.reviewStatus.trim()
      : 'review_required',
  }
}

function sceneCharactersInclude(scene, character) {
  const sceneCharacters = Array.isArray(scene?.characters) ? scene.characters : []
  if (!character) return sceneCharacters.length === 0
  const characterIds = [character.id, character.char_id, character.name]
    .map(normalizeText)
    .filter(Boolean)
  if (sceneCharacters.length === 0) return true
  return sceneCharacters.some((entry) => characterIds.includes(normalizeText(entry)))
}

export function buildWardrobeAuthorityCandidate(variant, character) {
  const layers = Array.isArray(character?.removable_layers) ? character.removable_layers : []
  const variantTokens = tokenizeWardrobeDescription(variant?.description_en || '')
  if (variantTokens.length === 0) return null

  const matchedLayer = layers.find((layer) => {
    const category = normalizeText(layer?.category).toLowerCase()
    const layerTokens = tokenizeWardrobeDescription(layer?.description_en || layer?.layer_id || '')
    const overlaps = layerTokens.filter((token) => variantTokens.includes(token))
    return overlaps.length > 0 && (WARDROBE_LAYER_CATEGORY_TOKENS.has(category) || WARDROBE_ITEM_HINT_RE.test(layer?.description_en || ''))
  })

  if (!matchedLayer) return null

  const layerTokens = tokenizeWardrobeDescription(matchedLayer?.description_en || matchedLayer?.layer_id || '')
  if (layerTokens.length === 0) return null

  return {
    layer: matchedLayer,
    tokens: layerTokens,
    explicitKeywords: Array.isArray(variant?.activationEvidence?.keywords)
      ? variant.activationEvidence.keywords.map((entry) => normalizeText(entry).toLowerCase()).filter(Boolean)
      : [],
  }
}

function sceneTextBundle(scene) {
  return [
    normalizeText(scene?.text),
    normalizeText(scene?.wardrobeContinuity),
  ].filter(Boolean).join('\n').toLowerCase()
}

function sceneShowsExplicitWardrobeTransition(scene, character, candidate) {
  if (!sceneCharactersInclude(scene, character)) return false
  const text = normalizeText(scene?.text).toLowerCase()
  if (!text) return false
  const mentionsLayer = candidate.tokens.some((token) => text.includes(token))
  const matchesKeyword = candidate.explicitKeywords.some((keyword) => text.includes(keyword))
  if (!mentionsLayer && !matchesKeyword) return false
  return EXPLICIT_WARDROBE_TRANSITION_RE.test(text)
}

function sceneShowsWardrobeCarry(scene, character, candidate) {
  if (!sceneCharactersInclude(scene, character)) return false
  const text = sceneTextBundle(scene)
  if (!text) return false
  const mentionsLayer = candidate.tokens.some((token) => text.includes(token))
  if (!mentionsLayer) return false
  return CARRY_FORWARD_WARDROBE_RE.test(text)
}

function hasExplicitTransitionCarryAuthorityMatch(variant, scenes, character) {
  const candidate = buildWardrobeAuthorityCandidate(variant, character)
  if (!candidate) return false

  const relevantScenes = Array.isArray(scenes)
    ? scenes.filter((scene) => sceneCharactersInclude(scene, character))
    : []

  const explicitSceneIndex = relevantScenes.findIndex((scene) => (
    sceneShowsExplicitWardrobeTransition(scene, character, candidate)
  ))

  if (explicitSceneIndex === -1) return false

  const laterScenes = relevantScenes.slice(explicitSceneIndex + 1)
  if (laterScenes.length === 0) return false

  return laterScenes.some((scene) => sceneShowsWardrobeCarry(scene, character, candidate))
}

export function matchesExplicitTransitionCarryAuthority(variant, scenes = [], character = null) {
  const normalizedVariant = buildNormalizedVariantBundle(variant, variant?.generatedBy || 'user')
  return hasExplicitTransitionCarryAuthorityMatch(normalizedVariant, scenes, character)
}

export function matchesActivationLocationValue(sceneSetting, candidate) {
  const sceneLocationId = normalizeLocationId(sceneSetting)
  const candidateLocationId = normalizeLocationId(candidate)
  if (!sceneLocationId || !candidateLocationId) return false
  return candidateLocationId === sceneLocationId
    || sceneLocationId.includes(candidateLocationId)
    || candidateLocationId.includes(sceneLocationId)
}

export function scoreActivationLocationMatch(sceneSetting, candidate) {
  const sceneLocationId = normalizeLocationId(sceneSetting)
  const candidateLocationId = normalizeLocationId(candidate)
  if (!sceneLocationId || !candidateLocationId) return 0
  if (candidateLocationId === sceneLocationId) return 2
  if (sceneLocationId.includes(candidateLocationId) || candidateLocationId.includes(sceneLocationId)) return 1
  return 0
}

export function matchesActivationTimeValue(sceneTimeOfDay, candidate) {
  const sceneTime = normalizeTimeOfDayId(sceneTimeOfDay)
  const candidateTime = normalizeTimeOfDayId(candidate)
  if (!sceneTime || !candidateTime) return false
  if (sceneTime === candidateTime) return true
  const group = TIME_OF_DAY_MATCH_GROUPS[sceneTime] || [sceneTime]
  return group.includes(candidateTime)
}

export function scoreActivationTimeMatch(sceneTimeOfDay, candidate) {
  const rawSceneTime = normalizeToken(sceneTimeOfDay)
  const rawCandidateTime = normalizeToken(candidate)
  if (rawSceneTime && rawCandidateTime && rawSceneTime === rawCandidateTime) return 2
  return matchesActivationTimeValue(sceneTimeOfDay, candidate) ? 1 : 0
}

export function matchesActivationContinuityModeValue(sceneContinuityMode, candidate) {
  const sceneMode = normalizeContinuityModeId(sceneContinuityMode)
  const candidateMode = normalizeContinuityModeId(candidate)
  if (!sceneMode || !candidateMode) return false
  return sceneMode === candidateMode
    || sceneMode.includes(candidateMode)
    || candidateMode.includes(sceneMode)
}

export function variantMatchesCanonicalScene(variant, scene, character = null) {
  const normalizedVariant = buildNormalizedVariantBundle(variant, variant?.generatedBy || 'user')
  const evidence = normalizedVariant.activationEvidence
  const assignments = (scene?.variant_assignments && typeof scene.variant_assignments === 'object')
    ? scene.variant_assignments
    : {}
  const explicitAssignment = character
    ? [character.id, character.char_id, character.name]
        .map(normalizeText)
        .filter(Boolean)
        .some((key) => normalizeText(assignments[key]) === normalizeText(normalizedVariant.variant_id))
    : Object.values(assignments).some((value) => normalizeText(value) === normalizeText(normalizedVariant.variant_id))

  if (explicitAssignment) return true
  if (!sceneCharactersInclude(scene, character)) return false

  const locationMatch = evidence.locationIds.length > 0
    ? evidence.locationIds.some((candidate) => matchesActivationLocationValue(scene?.setting, candidate))
    : null
  const timeMatch = evidence.timeOfDay.length > 0
    ? evidence.timeOfDay.some((candidate) => matchesActivationTimeValue(scene?.timeOfDay, candidate))
    : null
  const keywordMatch = evidence.keywords.length > 0
    ? evidence.keywords.some((candidate) => normalizeText(scene?.text).toLowerCase().includes(candidate))
    : null
  const continuityModeMatch = evidence.continuityModes.length > 0
    ? evidence.continuityModes.some((candidate) => matchesActivationContinuityModeValue(scene?.continuityMode, candidate))
    : null

  const hardChecks = [locationMatch, timeMatch, keywordMatch].filter((value) => value !== null)
  const hardMatch = hardChecks.length > 0 ? hardChecks.every(Boolean) : false
  return hardMatch || Boolean(continuityModeMatch)
}

export function assessVariantAuthority({
  variant,
  baseDescription = '',
  scenes = [],
  character = null,
}) {
  const normalizedVariant = buildNormalizedVariantBundle(variant, variant?.generatedBy || 'user')
  const reasons = []
  const baselineDescription = getCharacterAppearanceBaseline(character, baseDescription)

  if (!variantLooksDistinctFromBase(baselineDescription, normalizedVariant.description_en || '')) {
    reasons.push('duplicate_base')
  }

  if (!hasActivationEvidence(normalizedVariant)) {
    reasons.push('activation_evidence_missing')
  }

  const relevantScenes = Array.isArray(scenes)
    ? scenes.filter((scene) => sceneCharactersInclude(scene, character))
    : []
  const hardAuthorityMatch = relevantScenes.length > 0
    ? relevantScenes.some((scene) => variantMatchesCanonicalScene(normalizedVariant, scene, character))
    : null
  const transitionCarryAuthorityMatch = (
    !reasons.includes('duplicate_base')
    && hasActivationEvidence(normalizedVariant)
    && relevantScenes.length > 0
  )
    ? hasExplicitTransitionCarryAuthorityMatch(normalizedVariant, relevantScenes, character)
    : false
  const sceneAuthorityMatch = hardAuthorityMatch === null
    ? (transitionCarryAuthorityMatch ? true : null)
    : (hardAuthorityMatch || transitionCarryAuthorityMatch)

  if (relevantScenes.length > 0 && sceneAuthorityMatch === false) {
    reasons.push('no_canonical_scene_match')
  }

  return {
    normalizedVariant,
    sceneAuthorityMatch,
    eligible: reasons.length === 0,
    reasons,
  }
}
