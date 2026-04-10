const AUTHORITY_STATUSES = new Set(['suggestion', 'authoritative'])
const BOUNDARY_SOURCES = new Set(['legacy', 'auto', 'manual_add', 'manual_split', 'manual_merge', 'manual_edit'])
const REFRESH_STATUSES = new Set(['ok', 'fallback', 'parse_corrupt', 'incomplete'])
const FAILURE_REFRESH_STATUSES = new Set(['fallback', 'parse_corrupt', 'incomplete'])

export const DERIVED_SCENE_FIELDS = Object.freeze([
  'summary',
  'setting',
  'weatherCondition',
  'spatialGroupId',
  'spatialRole',
  'spatialContinuity',
  'focusCharacters',
  'supportingCharacters',
  'offscreenCharacters',
  'backgroundPresence',
  'wardrobeContinuity',
  'shotRefinement',
  'timeOfDay',
  'visualPromptSeed',
  'prompt',
  'render_state',
])

export const SOFT_ENVIRONMENT_FIELDS = Object.freeze([
  'setting',
  'timeOfDay',
  'weatherCondition',
  'spatialGroupId',
  'spatialRole',
  'backgroundPresence',
  'shotRefinement',
])

export const LOCAL_STAGING_FIELDS = Object.freeze([
  'focusCharacters',
  'supportingCharacters',
  'offscreenCharacters',
  'visualPromptSeed',
])

export const KEY_SOFT_PROMPT_FIELDS = Object.freeze([
  'setting',
  'timeOfDay',
  'visualPromptSeed',
  'backgroundPresence',
  'shotRefinement',
])

export const CHARACTER_ARRAY_FIELDS = Object.freeze([
  'focusCharacters',
  'supportingCharacters',
  'offscreenCharacters',
])

export const PROMPT_CONTEXT_PROVENANCE_VALUES = Object.freeze([
  'authoritative',
  'preserved_scene_value',
  'same_group_carry',
  'deterministic_rebuild',
  'missing',
])

export const AXIS_TARGET_SEMANTICS = Object.freeze({
  timeOfDay: 'Top-level timeOfDay changes only when refresh returns a non-empty scene-local canonical value; otherwise preserve same-scene authority and let prompt fallback carry soft context without backfilling authority.',
  backgroundPresence: 'Canonical backgroundPresence accepts only parser-clean canonical values; parser labels never persist, and prompt fallback may supply occupancy guidance without masking stored absence.',
  shotRefinement: 'shotRefinement is scene-local prompt metadata: refresh may replace it with a non-empty value, preserved same-scene values remain valid, and prompt seed rebuild may help composition without authoritatively filling the field.',
  weatherCondition: 'weatherCondition stays scene-local authoritative metadata updated only by non-empty canonical refresh values or preserved same-scene values; cross-scene carry is prompt-only, not top-level.',
  variantActivation: 'Variants activate only from explicit assignment or authoritative scene-local setting/timeOfDay/continuityMode matches; carried environment and prompt fallback never activate variants.',
})

const CORRUPTION_LABEL_RE = /^(FOCUS_CHARACTERS|SUPPORTING_CHARACTERS|OFFSCREEN_CHARACTERS|BACKGROUND_PRESENCE)\s*:/i

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function uniqueStrings(values = []) {
  return Array.from(new Set(
    values
      .map((value) => normalizeText(value))
      .filter(Boolean)
  ))
}

function normalizeStringArray(values = []) {
  return uniqueStrings(Array.isArray(values) ? values : [])
}

export function sceneHasText(scene) {
  return Boolean(normalizeText(scene?.text))
}

export function normalizeSceneAuthorityStatus(value, fallback = 'suggestion') {
  const normalized = normalizeText(value).toLowerCase()
  if (AUTHORITY_STATUSES.has(normalized)) return normalized
  return fallback
}

export function normalizeBoundarySource(value, fallback = 'legacy') {
  const normalized = normalizeText(value).toLowerCase()
  if (BOUNDARY_SOURCES.has(normalized)) return normalized
  return fallback
}

export function normalizeRefreshStatus(value, fallback = 'ok') {
  const normalized = normalizeText(value).toLowerCase()
  if (REFRESH_STATUSES.has(normalized)) return normalized
  return fallback
}

export function normalizeDirtyFields(value) {
  return uniqueStrings(Array.isArray(value) ? value : [])
}

export function normalizeReviewRequiredFields(value) {
  return uniqueStrings(Array.isArray(value) ? value : [])
}

export function isAuthoritativeScene(scene) {
  return normalizeSceneAuthorityStatus(scene?.authorityStatus) === 'authoritative'
}

export function isSuggestionScene(scene) {
  return normalizeSceneAuthorityStatus(scene?.authorityStatus) !== 'authoritative'
}

export function detectSceneArrayCorruption(scene) {
  const fields = [
    ...CHARACTER_ARRAY_FIELDS.flatMap((field) => {
      const values = Array.isArray(scene?.[field]) ? scene[field] : []
      return values
        .map((value) => normalizeText(value))
        .filter((value) => CORRUPTION_LABEL_RE.test(value))
        .map(() => field)
    }),
  ]

  const backgroundPresence = normalizeText(scene?.backgroundPresence)
  if (CORRUPTION_LABEL_RE.test(backgroundPresence)) {
    fields.push('backgroundPresence')
  }

  return fields
}

export function detectCastHintCorruption(scene) {
  return uniqueStrings(
    CHARACTER_ARRAY_FIELDS.flatMap((field) => {
      const values = Array.isArray(scene?.[field]) ? scene[field] : []
      const hasCorruption = values
        .map((value) => normalizeText(value))
        .some((value) => CORRUPTION_LABEL_RE.test(value))
      return hasCorruption ? [field] : []
    })
  )
}

export function detectSoftEnvironmentCorruption(scene) {
  const backgroundPresence = normalizeText(scene?.backgroundPresence)
  return CORRUPTION_LABEL_RE.test(backgroundPresence) ? ['backgroundPresence'] : []
}

export function sanitizeCastHintValues(values) {
  const normalized = normalizeStringArray(values)
  if (normalized.some((value) => CORRUPTION_LABEL_RE.test(value))) return []
  return normalized
}

export function sanitizeBackgroundPresence(value) {
  const normalized = normalizeText(value)
  return CORRUPTION_LABEL_RE.test(normalized) ? '' : normalized
}

export function getParsedSceneContextFieldPresence(entry, field) {
  if (!entry || typeof entry !== 'object' || !field) return false

  const debugPresence = entry?.debug_raw_parser_fields?.presence
  if (debugPresence && typeof debugPresence === 'object' && Object.prototype.hasOwnProperty.call(debugPresence, field)) {
    return Boolean(debugPresence[field])
  }

  return Object.prototype.hasOwnProperty.call(entry, field)
}

export function mergeSceneContextStringField(sceneValue, refreshedEntry, field, normalizer = normalizeText) {
  return traceSceneContextStringFieldMerge(sceneValue, refreshedEntry, field, normalizer).resolvedValue
}

export function mergeSceneContextArrayField(sceneValue, refreshedEntry, field, sanitizer = sanitizeCastHintValues) {
  return traceSceneContextArrayFieldMerge(sceneValue, refreshedEntry, field, sanitizer).resolvedValue
}

export function traceSceneContextStringFieldMerge(sceneValue, refreshedEntry, field, normalizer = normalizeText) {
  const normalizedSceneValue = normalizer(sceneValue)
  const presence = getParsedSceneContextFieldPresence(refreshedEntry, field)
  const refreshedRawValue = refreshedEntry?.[field]
  const normalizedRefreshedValue = normalizer(refreshedRawValue)
  const preservedValueExists = Boolean(normalizedSceneValue)

  let decision = 'leave-missing'
  let resolvedValue = normalizedSceneValue

  if (!presence) {
    decision = preservedValueExists ? 'preserve' : 'leave-missing'
  } else if (normalizedRefreshedValue) {
    decision = 'overwrite'
    resolvedValue = normalizedRefreshedValue
  } else {
    decision = preservedValueExists ? 'preserve' : 'leave-missing'
  }

  return {
    field,
    fieldType: 'string',
    rawFieldPresent: presence,
    parserPresence: presence,
    parsedCanonicalValue: normalizedRefreshedValue,
    weakOrEmpty: presence && !normalizedRefreshedValue,
    sameScenePreservedValue: normalizedSceneValue,
    preservedValueExists,
    decision,
    resolvedValue,
  }
}

export function traceSceneContextArrayFieldMerge(sceneValue, refreshedEntry, field, sanitizer = sanitizeCastHintValues) {
  const normalizedSceneValue = sanitizer(Array.isArray(sceneValue) ? sceneValue : [])
  if (!getParsedSceneContextFieldPresence(refreshedEntry, field)) {
    return {
      field,
      fieldType: 'array',
      rawFieldPresent: false,
      parserPresence: false,
      parsedCanonicalValue: [],
      weakOrEmpty: false,
      sameScenePreservedValue: normalizedSceneValue,
      preservedValueExists: normalizedSceneValue.length > 0,
      decision: normalizedSceneValue.length > 0 ? 'preserve' : 'leave-missing',
      resolvedValue: normalizedSceneValue,
    }
  }

  const normalizedRefreshedValue = sanitizer(Array.isArray(refreshedEntry?.[field]) ? refreshedEntry[field] : [])
  const preservedValueExists = normalizedSceneValue.length > 0
  const hasValidRefreshValue = normalizedRefreshedValue.length > 0

  return {
    field,
    fieldType: 'array',
    rawFieldPresent: true,
    parserPresence: true,
    parsedCanonicalValue: normalizedRefreshedValue,
    weakOrEmpty: !hasValidRefreshValue,
    sameScenePreservedValue: normalizedSceneValue,
    preservedValueExists,
    decision: hasValidRefreshValue ? 'overwrite' : (preservedValueExists ? 'preserve' : 'leave-missing'),
    resolvedValue: hasValidRefreshValue ? normalizedRefreshedValue : normalizedSceneValue,
  }
}

export function getMissingSoftMetadataFields(scene) {
  if (!sceneHasText(scene)) return []

  return KEY_SOFT_PROMPT_FIELDS.filter((field) => {
    if (field === 'visualPromptSeed') return !normalizeText(scene?.visualPromptSeed)
    return !normalizeText(scene?.[field])
  })
}

export function inferSceneRefreshStatus(scene) {
  if (detectCastHintCorruption(scene).length > 0 || detectSoftEnvironmentCorruption(scene).length > 0) return 'parse_corrupt'
  if (getMissingSoftMetadataFields(scene).length > 0) return 'incomplete'
  if (scene?.render_state?.derivedCaches?.visualPromptSeedMeta?.usedFallback) return 'fallback'
  return 'ok'
}

export function buildSceneReviewRequiredFields(scene) {
  const fields = [
    ...getMissingSoftMetadataFields(scene),
    ...detectCastHintCorruption(scene),
    ...detectSoftEnvironmentCorruption(scene),
  ]

  if (inferSceneRefreshStatus(scene) === 'fallback') {
    fields.push('visualPromptSeed')
  }

  return uniqueStrings(fields)
}

export function normalizeSceneGroupId(scene) {
  return normalizeText(scene?.sceneGroupId || scene?.scene_group_id)
}

export function hasExplicitSceneBreak(scene) {
  return Boolean(scene?.explicitBreak || scene?.continuityBreak === true)
}

function canCarrySoftEnvironment(previousAuthoritativeScene, scene) {
  if (!previousAuthoritativeScene) return false
  if (hasExplicitSceneBreak(scene)) return false
  const previousGroup = normalizeSceneGroupId(previousAuthoritativeScene)
  const currentGroup = normalizeSceneGroupId(scene)
  return Boolean(previousGroup) && previousGroup === currentGroup
}

function getStoredFieldSource(scene, field) {
  if (!normalizeText(scene?.[field]) && !Array.isArray(scene?.[field])) return 'missing'
  const reviewRequiredFields = normalizeReviewRequiredFields(scene?.reviewRequiredFields)
  if (reviewRequiredFields.includes(field)) return 'preserved_scene_value'
  return 'authoritative'
}

function getStoredArraySource(scene, field, values) {
  if (!Array.isArray(values) || values.length === 0) return 'missing'
  const reviewRequiredFields = normalizeReviewRequiredFields(scene?.reviewRequiredFields)
  if (reviewRequiredFields.includes(field)) return 'preserved_scene_value'
  return 'authoritative'
}

function buildPromptFocusLabels(scene, localStaging) {
  const focusLabels = sanitizeCastHintValues(localStaging.focusCharacters)
  if (focusLabels.length > 0) return focusLabels

  const characterNames = normalizeStringArray(scene?.characters)
  if (characterNames.length > 0) return characterNames.slice(0, 2)

  return []
}

export function buildDeterministicPromptSeed(scene, authorityLocalContext = {}) {
  const focusLabels = buildPromptFocusLabels(scene, authorityLocalContext)
  const focusLabel = focusLabels.length > 0
    ? focusLabels.join(' and ')
    : 'the current dramatic beat'

  const settingLabel = normalizeText(authorityLocalContext.setting) || 'the established setting'
  const timeLabel = normalizeText(authorityLocalContext.timeOfDay) || 'the established time of day'
  const weatherLabel = normalizeText(authorityLocalContext.weatherCondition) || 'the established weather'
  const shotLabel = normalizeText(authorityLocalContext.shotRefinement) || 'the current framing emphasis'
  const backgroundLabel = normalizeText(authorityLocalContext.backgroundPresence)
  const backgroundClause = backgroundLabel
    ? `Background occupancy should stay compatible with ${backgroundLabel}.`
    : 'Background occupancy should stay compatible with the current dramatic beat.'

  return [
    `A cinematic shot centered on ${focusLabel}, preserving the current action without restating clothing, hair, or prop contents.`,
    `The framing follows ${shotLabel}, with clear pose, emotion, gaze, and spatial readability.`,
    `The environment remains anchored to ${settingLabel} at ${timeLabel}, staying compatible with ${weatherLabel}.`,
    `${backgroundClause} Lighting and mood should support the immediate dramatic beat while keeping the prompt appearance-neutral.`,
  ].join(' ')
}

export function getEffectivePromptEnvironment(scene, previousAuthoritativeScene = null) {
  const values = {}
  const sources = {}
  const carryAllowed = canCarrySoftEnvironment(previousAuthoritativeScene, scene)

  SOFT_ENVIRONMENT_FIELDS.forEach((field) => {
    const currentValue = field === 'backgroundPresence'
      ? sanitizeBackgroundPresence(scene?.[field])
      : normalizeText(scene?.[field])

    if (currentValue) {
      values[field] = currentValue
      sources[field] = getStoredFieldSource(scene, field)
      return
    }

    const previousValue = previousAuthoritativeScene
      ? (field === 'backgroundPresence'
          ? sanitizeBackgroundPresence(previousAuthoritativeScene?.[field])
          : normalizeText(previousAuthoritativeScene?.[field]))
      : ''

    if (carryAllowed && previousValue) {
      values[field] = previousValue
      sources[field] = 'same_group_carry'
      return
    }

    values[field] = ''
    sources[field] = 'missing'
  })

  return {
    values,
    sources,
  }
}

export function getEffectiveLocalStaging(scene) {
  const values = {}
  const sources = {}

  CHARACTER_ARRAY_FIELDS.forEach((field) => {
    const rawValues = Array.isArray(scene?.[field]) ? scene[field] : []
    const sanitizedValues = sanitizeCastHintValues(rawValues)
    values[field] = sanitizedValues
    sources[field] = getStoredArraySource(scene, field, sanitizedValues)
  })

  const currentSeed = normalizeText(scene?.visualPromptSeed)
  if (currentSeed) {
    values.visualPromptSeed = currentSeed
    const seedMeta = scene?.render_state?.derivedCaches?.visualPromptSeedMeta || {}
    sources.visualPromptSeed = seedMeta.usedFallback
      ? 'deterministic_rebuild'
      : getStoredFieldSource(scene, 'visualPromptSeed')
  } else {
    values.visualPromptSeed = ''
    sources.visualPromptSeed = 'missing'
  }

  return {
    values,
    sources,
  }
}

export function buildEffectivePromptContext(scene, previousAuthoritativeScene = null) {
  const environment = getEffectivePromptEnvironment(scene, previousAuthoritativeScene)
  const localStaging = getEffectiveLocalStaging(scene)
  const authorityLocalContext = {
    ...environment.values,
    ...localStaging.values,
  }

  let visualPromptSeed = localStaging.values.visualPromptSeed
  let visualPromptSeedSource = localStaging.sources.visualPromptSeed
  if (!visualPromptSeed) {
    visualPromptSeed = buildDeterministicPromptSeed(scene, authorityLocalContext)
    visualPromptSeedSource = visualPromptSeed ? 'deterministic_rebuild' : 'missing'
  }

  const values = {
    ...environment.values,
    ...localStaging.values,
    visualPromptSeed,
  }
  const sources = {
    ...environment.sources,
    ...localStaging.sources,
    visualPromptSeed: visualPromptSeedSource,
  }

  return {
    values,
    sources,
  }
}

export function buildPromptContextSourceSummary(sources = {}, fields = []) {
  return fields
    .filter((field) => sources[field] && sources[field] !== 'authoritative')
    .map((field) => `${field}=${sources[field]}`)
}

export function shouldEscalateRepeatedRefreshFailure(scene) {
  const status = normalizeRefreshStatus(scene?.lastRefreshStatus, 'ok')
  const consecutiveCount = Number(scene?.consecutiveRefreshFailureCount || 0)
  const signature = normalizeText(scene?.lastRefreshFailureSignature)
  return FAILURE_REFRESH_STATUSES.has(status) && Boolean(signature) && consecutiveCount >= 2
}

export function computeRefreshFailureState(scene, nextStatus, signature = '') {
  const normalizedStatus = normalizeRefreshStatus(nextStatus, 'ok')
  const normalizedSignature = normalizeText(signature)
  const previousStatus = normalizeRefreshStatus(scene?.lastRefreshStatus, 'ok')
  const previousSignature = normalizeText(scene?.lastRefreshFailureSignature)
  const previousCount = Number.isFinite(Number(scene?.consecutiveRefreshFailureCount))
    ? Number(scene.consecutiveRefreshFailureCount)
    : 0

  if (!FAILURE_REFRESH_STATUSES.has(normalizedStatus) || !normalizedSignature) {
    return {
      lastRefreshFailureSignature: '',
      consecutiveRefreshFailureCount: 0,
    }
  }

  const consecutiveRefreshFailureCount = (
    FAILURE_REFRESH_STATUSES.has(previousStatus)
    && previousSignature
    && previousSignature === normalizedSignature
  )
    ? previousCount + 1
    : 1

  return {
    lastRefreshFailureSignature: normalizedSignature,
    consecutiveRefreshFailureCount,
  }
}

export function markSceneDirtyFields(scene, dirtyFields = [], overrides = {}, options = {}) {
  const nextDirtyFields = uniqueStrings([
    ...normalizeDirtyFields(scene?.contextDirtyFields),
    ...dirtyFields,
  ])
  const overrideReviewRequiredFields = normalizeReviewRequiredFields(overrides?.reviewRequiredFields)
  const optionReviewRequiredFields = normalizeReviewRequiredFields(options.reviewRequiredFields)
  const reviewRequiredFields = options.resetReviewRequired
    ? uniqueStrings([
        ...overrideReviewRequiredFields,
        ...optionReviewRequiredFields,
      ])
    : (overrides?.reviewRequiredFields !== undefined
        ? uniqueStrings([
            ...overrideReviewRequiredFields,
            ...optionReviewRequiredFields,
          ])
        : uniqueStrings([
            ...normalizeReviewRequiredFields(scene?.reviewRequiredFields),
            ...optionReviewRequiredFields,
          ]))

  return {
    ...scene,
    ...overrides,
    authorityStatus: normalizeSceneAuthorityStatus(
      options.authorityStatus ?? overrides.authorityStatus ?? scene?.authorityStatus,
      'suggestion'
    ),
    boundarySource: normalizeBoundarySource(
      options.boundarySource ?? overrides.boundarySource ?? scene?.boundarySource,
      'manual_edit'
    ),
    contextDirtyFields: nextDirtyFields,
    reviewRequiredFields,
    contextRefreshAttemptCount: Number.isFinite(Number(overrides.contextRefreshAttemptCount))
      ? Number(overrides.contextRefreshAttemptCount)
      : (Number.isFinite(Number(scene?.contextRefreshAttemptCount)) ? Number(scene.contextRefreshAttemptCount) : 0),
    lastRefreshFailureSignature: normalizeText(
      overrides.lastRefreshFailureSignature ?? scene?.lastRefreshFailureSignature
    ),
    consecutiveRefreshFailureCount: Number.isFinite(Number(overrides.consecutiveRefreshFailureCount))
      ? Number(overrides.consecutiveRefreshFailureCount)
      : (Number.isFinite(Number(scene?.consecutiveRefreshFailureCount)) ? Number(scene.consecutiveRefreshFailureCount) : 0),
    lastRefreshStatus: normalizeRefreshStatus(
      options.lastRefreshStatus ?? overrides.lastRefreshStatus ?? scene?.lastRefreshStatus,
      nextDirtyFields.length > 0 ? 'incomplete' : 'ok'
    ),
    sceneContextNeedsRefresh: nextDirtyFields.length > 0,
  }
}
