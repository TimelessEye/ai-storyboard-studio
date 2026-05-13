import { buildSceneValidation } from './renderValidation.js'
import { analyzePhysicalInteractions, matchesSceneCandidate } from './propReferenceResolution.js'
import { isAuthoritativeScene } from './sceneWorkflow.js'
import {
  buildWardrobeAuthorityCandidate,
  getCharacterAppearanceBaseline,
  hasActivationEvidence,
  matchesActivationContinuityModeValue,
  matchesActivationLocationValue,
  matchesActivationTimeValue,
  matchesExplicitTransitionCarryAuthority,
  normalizeContinuityModeId,
  normalizeLocationId,
  normalizeTimeOfDayId,
  normalizeVariantActivationEvidence,
  scoreActivationLocationMatch,
  scoreActivationTimeMatch,
  variantLooksDistinctFromBase,
} from './variantPolicy.js'

const PROP_FACE_VALUES = new Set([
  'toward_camera',
  'away_from_camera',
  'on_surface_face_up',
  'on_surface_face_down',
  'edge_on',
])

const CARRY_FORWARD_ENABLED_VALUES = new Set([
  'carry_if_unbroken',
  'persist_until_replaced',
])

const PROP_EVENT_TYPES = new Set([
  'INTRODUCE',
  'ACQUIRE',
  'HANDOFF',
  'SET_DOWN',
  'DROP',
  'LEAVE',
  'OFFCAMERA',
  'DESTROY',
  'INVALIDATE',
  'TIMEJUMP_BREAK',
  'CONTINUITY_BREAK',
])

const PROP_CONTINUITY_STATES = new Set([
  'ABSENT',
  'VISIBLE_PENDING',
  'SET_DRESSED',
  'ON_SURFACE',
  'IN_HAND',
  'ATTACHED_TO_CHARACTER',
  'IN_VEHICLE',
  'PARKED',
  'IN_USE',
  'OFFCAMERA',
  'DESTROYED',
])

const RELATION_TYPES = new Set([
  'located_on',
  'located_at',
  'looks_at',
  'moves_toward',
  'holds',
  'boards',
])

const RELATION_TARGET_TYPES = new Set([
  'character',
  'prop',
  'location',
  'vehicle',
])

const CONTAINMENT_VISIBILITY_VALUES = new Set([
  'hidden',
  'partially_visible',
  'fully_visible',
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
const HUMAN_SUBJECT_RE = /\b(she|her|he|his|they|their|ella|sister|woman|girl|boy|man|female|male|person)\b|엘라|언니|여자|남자|소녀|소년/i
const WARDROBE_STATE_RE = /\b(wearing|wears|wore|dressed|in (?:her|his|their|a|an)\b|still wearing|continues? to wear|remains? in)\b|입고\s*있|입은|걸치고\s*있|걸친|코트를\s*입은|원피스를\s*입은/i
const EXPLICIT_WARDROBE_CHANGE_RE = /\b(puts?(?:\s+\w+){0,2}\s+on|putting(?:\s+\w+){0,2}\s+on|pulls?(?:\s+\w+){0,2}\s+on|slips?(?:\s+\w+){0,2}\s+on|shrugs?(?:\s+\w+){0,2}\s+on|dons?|takes?(?:\s+\w+){0,2}\s+off|removes?(?:\s+\w+){0,2}|slips?(?:\s+\w+){0,2}\s+off|buttons?(?:\s+\w+){0,2}\s+up|zips?(?:\s+\w+){0,2}\s+up)\b|갈아입는다|갈아입었다|입는다|입었다|걸친다|걸쳤다|벗는다|벗었다|두른다|여민다/i
const WARDROBE_ITEM_PATTERNS = Object.freeze([
  { id: 'cardigan', re: /\bcardigan\b|카디건/i },
  { id: 'coat', re: /\bcoat\b|코트/i },
  { id: 'dress', re: /\bdress\b|원피스|드레스/i },
  { id: 'jacket', re: /\bjacket\b|재킷|자켓/i },
  { id: 'shirt', re: /\bshirt\b|\bblouse\b|셔츠|블라우스|상의/i },
  { id: 'pants', re: /\bpants\b|\btrousers\b|\bjeans\b|바지/i },
  { id: 'skirt', re: /\bskirt\b|치마/i },
  { id: 'shoes', re: /\bshoes?\b|신발/i },
  { id: 'boots', re: /\bboots?\b|부츠/i },
  { id: 'sandals', re: /\bsandals?\b|샌들/i },
])
const EXPLICIT_WARDROBE_OFF_RE = /\b(remove(?:s|d|ing)?|take(?:s|n)?(?:\s+\w+){0,2}\s+off|slip(?:s|ped|ping)?(?:\s+\w+){0,2}\s+off|pull(?:s|ed|ing)?(?:\s+\w+){0,2}\s+off|shrug(?:s|ged|ging)?(?:\s+\w+){0,2}\s+off|no longer wears?|stops? wearing|without(?:\s+\w+){0,3}\bwearing)\b|\uBC97\uB294\uB2E4|\uBC97\uC5C8\uB2E4|\uBC97\uACE0|\uBC97\uC5B4/i

function asArray(value) {
  if (!value) return []
  return Array.isArray(value) ? value.filter(Boolean) : [value].filter(Boolean)
}

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeRelationType(value) {
  const normalized = normalizeText(value).toLowerCase().replace(/[\s-]+/g, '_')
  return RELATION_TYPES.has(normalized) ? normalized : ''
}

function normalizeRelationTargetType(value) {
  const normalized = normalizeText(value).toLowerCase()
  return RELATION_TARGET_TYPES.has(normalized) ? normalized : ''
}

function normalizeContainmentVisibility(value) {
  const normalized = normalizeText(value).toLowerCase()
  return CONTAINMENT_VISIBILITY_VALUES.has(normalized) ? normalized : ''
}

function normalizeCameraDirective(cameraDirective) {
  if (!cameraDirective || typeof cameraDirective !== 'object') return null
  return {
    ...cameraDirective,
    focus_target_id: normalizeText(cameraDirective.focus_target_id),
    focus_target_type: normalizeRelationTargetType(cameraDirective.focus_target_type),
  }
}

function normalizeLowerSet(values) {
  return new Set(asArray(values).map((value) => normalizeText(value).toLowerCase()).filter(Boolean))
}

function hasExplicitSceneBreak(scene) {
  return Boolean(scene?.explicitBreak || scene?.continuityBreak === true)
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

export function isCanonicalPropPlacement(propState) {
  return Boolean(propState?.present && propState?.enteredCanon)
}

export function isSceneLocalOnlyPropState(propState) {
  return Boolean(propState?.present && !propState?.enteredCanon)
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

function getSceneRelationAnchors(scene) {
  return Array.isArray(scene?.relation_anchors) ? scene.relation_anchors : []
}

function getSceneContainmentAnchors(scene) {
  return Array.isArray(scene?.containment_anchors) ? scene.containment_anchors : []
}

function hasOwn(object, key) {
  return Boolean(object) && Object.prototype.hasOwnProperty.call(object, key)
}

function normalizePropClass(value) {
  const normalized = normalizeText(value).toLowerCase()
  if (normalized === 'setdressing') return 'set_dressing'
  if (['set_dressing', 'portable', 'vehicle'].includes(normalized)) return normalized
  return 'portable'
}

function getPropClass(prop, state = null) {
  return normalizePropClass(state?.propClass || prop?.propClass || prop?.prop_class || '')
}

function normalizePropContinuityState(value, fallback = 'ABSENT') {
  const normalized = normalizeText(value).toUpperCase()
  return PROP_CONTINUITY_STATES.has(normalized) ? normalized : fallback
}

function buildSceneScopedAnchor(environmentState, scene = null) {
  return buildSceneLocationAnchor(environmentState, scene)
}

function buildSceneLocationAnchor(environmentState, scene = null) {
  const locationId = normalizeText(environmentState?.locationId || scene?.setting)
  const spatialGroupId = normalizeText(environmentState?.spatialGroupId || scene?.spatialGroupId)

  if (locationId && spatialGroupId) return `location:${locationId}|space:${spatialGroupId}`
  if (spatialGroupId) return `space:${spatialGroupId}`
  if (locationId) return `location:${locationId}`
  return ''
}

function buildSceneBoundaryKey(environmentState, scene = null) {
  const locationId = normalizeText(environmentState?.locationId || scene?.setting)
  const spatialGroupId = normalizeText(environmentState?.spatialGroupId || scene?.spatialGroupId)

  if (locationId && spatialGroupId) return `location:${locationId}|space:${spatialGroupId}`
  if (spatialGroupId) return `space:${spatialGroupId}`
  if (locationId) return `location:${locationId}`
  return 'boundary:unknown'
}

function sceneBoundaryMatches(previousEnvironment, currentEnvironment, previousScene = null, currentScene = null) {
  return buildSceneBoundaryKey(previousEnvironment, previousScene) === buildSceneBoundaryKey(currentEnvironment, currentScene)
}

function getPropCarryForwardPolicy(prop) {
  const raw = prop?.carryForwardPolicy && typeof prop.carryForwardPolicy === 'object'
    ? prop.carryForwardPolicy
    : {}
  const propClass = normalizePropClass(prop?.propClass || prop?.prop_class || '')
  const defaultsByClass = {
    portable: {
      presence: 'carry_if_unbroken',
      holder: 'carry_if_unbroken',
      location: 'carry_if_unbroken',
      visibleFace: 'local_only',
      visualContent: 'persist_until_replaced',
      condition: 'carry_if_unbroken',
    },
    set_dressing: {
      presence: 'carry_if_unbroken',
      holder: 'local_only',
      location: 'carry_if_unbroken',
      visibleFace: 'local_only',
      visualContent: 'persist_until_replaced',
      condition: 'carry_if_unbroken',
    },
    vehicle: {
      presence: 'carry_if_unbroken',
      holder: 'local_only',
      location: 'carry_if_unbroken',
      visibleFace: 'local_only',
      visualContent: 'persist_until_replaced',
      condition: 'carry_if_unbroken',
    },
  }

  return {
    ...(defaultsByClass[propClass] || defaultsByClass.portable),
    ...raw,
  }
}

function sceneUsesPropAsVehicle(scene, propId) {
  const relationAnchors = getSceneRelationAnchors(scene)
  return relationAnchors.some((entry) => (
    normalizeText(entry?.target_id) === propId
    && normalizeRelationTargetType(entry?.target_type) === 'vehicle'
  ))
}

function classifyPropForScene(prop, scene, previousState = null, interactionAnalysis = []) {
  const authoredClass = normalizePropClass(prop?.propClass || prop?.prop_class || '')
  const assetType = normalizeText(prop?.asset_type).toLowerCase()
  const override = getPropOverride(scene, prop?.prop_id)
  const hasHolderEvidence = Boolean(
    normalizeText(override?.holder)
    || getPropInteractionHolder(interactionAnalysis, prop)
  )
  const hasVehicleRelationEvidence = sceneUsesPropAsVehicle(scene, prop?.prop_id)

  if (authoredClass && authoredClass !== 'portable') {
    return { propClass: authoredClass, source: 'prop-master' }
  }
  if (assetType === 'vehicle') {
    return { propClass: 'vehicle', source: 'asset-type' }
  }
  if (hasVehicleRelationEvidence) {
    return { propClass: 'vehicle', source: 'relation-anchor' }
  }
  if (normalizeText(previousState?.propClass) === 'vehicle' && previousState?.enteredCanon) {
    return { propClass: 'vehicle', source: 'previous-canon' }
  }
  if (hasHolderEvidence) {
    return { propClass: 'portable', source: 'holder-evidence' }
  }
  return { propClass: authoredClass || 'portable', source: authoredClass ? 'prop-master' : 'default' }
}

function allowsCarryForward(policyValue) {
  return CARRY_FORWARD_ENABLED_VALUES.has(normalizeText(policyValue).toLowerCase())
}

function normalizePropEventType(value) {
  const normalized = normalizeText(value).replace(/[\s-]+/g, '_').toUpperCase()
  if (normalized === 'CONTINUITYBREAK') return 'CONTINUITY_BREAK'
  if (PROP_EVENT_TYPES.has(normalized)) return normalized
  return ''
}

function buildEmptyPropState(prop, carryForwardPolicy) {
  const variantId = normalizeText(prop?.defaultVariantId || '')
  const variants = Array.isArray(prop?.variants) ? prop.variants : []
  const variant = variantId
    ? variants.find((entry) => entry?.variant_id === variantId)
    : null

  return {
    propId: prop?.prop_id,
    name: prop?.name,
    present: false,
    sceneLocalVisible: false,
    localVisibilityOnly: false,
    presentEvidence: '',
    continuityCarryForward: false,
    propClass: getPropClass(prop),
    propClassSource: 'prop-master',
    continuityState: 'ABSENT',
    visibleState: 'ABSENT',
    enteredCanon: false,
    continuityPlacementAuthority: '',
    holder: '',
    location: '',
    locationAnchor: '',
    containerId: '',
    containedPropIds: [],
    containmentVisibility: '',
    containmentAnchor: '',
    presentViaContainer: false,
    condition: normalizeText(prop?.condition || ''),
    activeVariantId: variantId,
    activeVariantDescription: normalizeText(variant?.description_en || ''),
    appearanceState: {
      foldState: '',
      wetness: '',
      crease: '',
      tear: '',
      damage: '',
    },
    visibleFace: '',
    visibleFaceSource: '',
    visibleFaceRequired: false,
    visibleFaceInvalid: false,
    visualContentKey: normalizeText(prop?.visualContentKey || prop?.visual_content || ''),
    legacyPropFace: '',
    isFocusTarget: false,
    focusTargetDiagnostic: '',
    carryForwardPolicy,
    eventsApplied: [],
    stateSource: 'default',
  }
}

function canCarryPropAcrossBoundary(propClass, previousState, carryForwardPolicy, sameBoundary, sameAnchor) {
  switch (propClass) {
    case 'set_dressing':
      return sameBoundary && sameAnchor
    case 'vehicle':
      return sameBoundary && (sameAnchor || !normalizeText(previousState?.locationAnchor))
    case 'portable':
    default:
      if (normalizeText(previousState?.holder) && allowsCarryForward(carryForwardPolicy.holder)) {
        return true
      }
      return sameBoundary
  }
}

function buildCarryForwardBaseline(prop, previousState, carryForwardPolicy, sceneHasBreak, currentEnvironment, previousEnvironment, scene = null, previousScene = null) {
  const baseline = buildEmptyPropState(prop, carryForwardPolicy)
  if (!previousState || sceneHasBreak) return baseline

  const propClass = getPropClass(prop, previousState)
  const currentSceneAnchor = buildSceneLocationAnchor(currentEnvironment, scene)
  const previousSceneAnchor = normalizeText(previousState.locationAnchor)
  const sameBoundary = sceneBoundaryMatches(previousEnvironment, currentEnvironment, previousScene, scene)
  const sameAnchor = previousSceneAnchor
    ? previousSceneAnchor === currentSceneAnchor
    : sameBoundary

  if (
    allowsCarryForward(carryForwardPolicy.presence)
    && previousState.present
    && previousState.enteredCanon
    && canCarryPropAcrossBoundary(propClass, previousState, carryForwardPolicy, sameBoundary, sameAnchor)
  ) {
    baseline.present = true
    baseline.sceneLocalVisible = true
    baseline.presentEvidence = 'carry-forward'
    baseline.continuityCarryForward = true
    baseline.enteredCanon = true
    baseline.localVisibilityOnly = false
    baseline.continuityState = normalizePropContinuityState(previousState.continuityState, 'VISIBLE_PENDING')
    baseline.visibleState = baseline.continuityState
    baseline.continuityPlacementAuthority = normalizeText(previousState.continuityPlacementAuthority)
    baseline.stateSource = 'carry-forward'
  }

  if (!baseline.present) return baseline

  if (allowsCarryForward(carryForwardPolicy.holder)) {
    baseline.holder = normalizeText(previousState.holder)
  }
  if (allowsCarryForward(carryForwardPolicy.location)) {
    baseline.location = normalizeText(previousState.location)
  }
  baseline.locationAnchor = previousSceneAnchor
  if (allowsCarryForward(carryForwardPolicy.condition)) {
    baseline.condition = normalizeText(previousState.condition || baseline.condition)
  }
  if (allowsCarryForward(carryForwardPolicy.visualContent)) {
    baseline.visualContentKey = normalizeText(previousState.visualContentKey || baseline.visualContentKey)
  }
  if (allowsCarryForward(carryForwardPolicy.visibleFace)) {
    baseline.visibleFace = normalizeText(previousState.visibleFace)
    baseline.visibleFaceSource = normalizeText(previousState.visibleFaceSource)
  }

  baseline.activeVariantId = normalizeText(previousState.activeVariantId || baseline.activeVariantId)
  baseline.activeVariantDescription = normalizeText(previousState.activeVariantDescription || baseline.activeVariantDescription)
  baseline.appearanceState = {
    foldState: normalizeText(previousState?.appearanceState?.foldState || ''),
    wetness: normalizeText(previousState?.appearanceState?.wetness || ''),
    crease: normalizeText(previousState?.appearanceState?.crease || ''),
    tear: normalizeText(previousState?.appearanceState?.tear || ''),
    damage: normalizeText(previousState?.appearanceState?.damage || ''),
  }

  return baseline
}

function buildPropEvent(type, evidenceSource, payload = {}) {
  return {
    type,
    evidenceSource,
    ...payload,
  }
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
  return normalizeText(char?.baseAppearanceInit || getCharacterAppearanceBaseline(char))
}

function getVariantMetadata(variant) {
  const metadata = (variant?.activationEvidence && typeof variant.activationEvidence === 'object')
    ? variant.activationEvidence
    : ((variant?.metadata && typeof variant.metadata === 'object')
      ? variant.metadata
      : ((variant?.activation && typeof variant.activation === 'object') ? variant.activation : {}))

  const normalizedEvidence = normalizeVariantActivationEvidence({
    locationIds: metadata.locationIds || metadata.locations || metadata.location_names,
    timeOfDay: metadata.timeOfDay || metadata.time_of_day || metadata.times,
    keywords: metadata.keywords || metadata.textIncludes || metadata.text_includes,
    continuityModes: metadata.continuityModes || metadata.continuity_modes,
    priority: variant?.priority ?? metadata.priority ?? 0,
  })

  return {
    locationIds: new Set(normalizedEvidence.locationIds),
    timeOfDay: new Set(normalizedEvidence.timeOfDay),
    keywords: new Set(normalizedEvidence.keywords),
    continuityModes: new Set(normalizedEvidence.continuityModes),
    priority: normalizedEvidence.priority,
  }
}

function getAuthoritativeVariantActivationContext(scene) {
  return {
    locationId: normalizeLocationId(scene?.setting),
    timeOfDay: normalizeTimeOfDayId(scene?.timeOfDay),
    continuityMode: normalizeContinuityModeId(scene?.continuityMode),
  }
}

function evaluateHardActivation(variant, scene) {
  const metadata = getVariantMetadata(variant)
  const authorityContext = getAuthoritativeVariantActivationContext(scene)
  const sceneText = `${scene?.text || ''}`.toLowerCase()
  const locationId = authorityContext.locationId
  const timeOfDay = authorityContext.timeOfDay
  const locationMatch = metadata.locationIds.size > 0
    ? Array.from(metadata.locationIds).some((candidate) => matchesActivationLocationValue(locationId, candidate))
    : null

  const checks = [
    locationMatch,
    metadata.timeOfDay.size > 0
      ? Array.from(metadata.timeOfDay).some((candidate) => matchesActivationTimeValue(timeOfDay, candidate))
      : null,
    metadata.keywords.size > 0
      ? Array.from(metadata.keywords).some((keyword) => sceneText.includes(keyword))
      : null,
  ].filter((value) => value !== null)

  if (checks.length === 0) return false
  return checks.every(Boolean)
}

function scoreSoftHints(variant, scene) {
  const continuityMode = normalizeContinuityModeId(scene?.continuityMode)
  if (!continuityMode) return 0

  const metadata = getVariantMetadata(variant)
  return Array.from(metadata.continuityModes).reduce((score, hint) => (
    matchesActivationContinuityModeValue(continuityMode, hint)
      ? score + 1
      : score
  ), 0)
}

function scoreHardMatchSpecificity(variant, scene) {
  const metadata = getVariantMetadata(variant)
  const sceneText = `${scene?.text || ''}`.toLowerCase()
  let score = 0

  if (metadata.locationIds.size > 0) {
    score += Math.max(0, ...Array.from(metadata.locationIds).map((candidate) => (
      scoreActivationLocationMatch(scene?.setting, candidate)
    )))
  }

  if (metadata.timeOfDay.size > 0) {
    score += Math.max(0, ...Array.from(metadata.timeOfDay).map((candidate) => (
      scoreActivationTimeMatch(scene?.timeOfDay, candidate)
    )))
  }

  if (metadata.keywords.size > 0 && Array.from(metadata.keywords).some((keyword) => sceneText.includes(keyword))) {
    score += 1
  }

  return score
}

function sortVariantCandidates(candidates, scene) {
  return [...candidates].sort((left, right) => {
    const hardSpecificityDelta = scoreHardMatchSpecificity(right, scene) - scoreHardMatchSpecificity(left, scene)
    if (hardSpecificityDelta !== 0) return hardSpecificityDelta

    const softDelta = scoreSoftHints(right, scene) - scoreSoftHints(left, scene)
    if (softDelta !== 0) return softDelta

    const priorityDelta = getVariantMetadata(right).priority - getVariantMetadata(left).priority
    if (priorityDelta !== 0) return priorityDelta

    return String(left?.variant_id || '').localeCompare(String(right?.variant_id || ''))
  })
}

function metadataMatchesAuthoritativeSceneContext(metadata, scene) {
  const authorityContext = getAuthoritativeVariantActivationContext(scene)
  const locationId = authorityContext.locationId
  const timeOfDay = authorityContext.timeOfDay

  const locationMatches = metadata.locationIds.size === 0
    ? true
    : Array.from(metadata.locationIds).some((candidate) => matchesActivationLocationValue(locationId, candidate))

  const timeMatches = metadata.timeOfDay.size === 0
    ? true
    : Array.from(metadata.timeOfDay).some((candidate) => matchesActivationTimeValue(timeOfDay, candidate))

  return locationMatches && timeMatches
}

function sceneIncludesCharacter(scene, char) {
  const sceneCharacters = Array.isArray(scene?.characters) ? scene.characters : []
  if (sceneCharacters.length === 0) return true
  const characterKeys = [char?.id, char?.char_id, char?.name].map(normalizeText).filter(Boolean)
  return sceneCharacters.some((entry) => characterKeys.includes(normalizeText(entry)))
}

function isDistinctAutoResolvableVariant(char, variant) {
  const baselineDescription = getCharacterAppearanceBaseline(char)
  return variantLooksDistinctFromBase(baselineDescription, variant?.description_en || '')
}

function buildSceneWardrobeText(scene) {
  return [
    normalizeText(scene?.text),
    normalizeText(scene?.wardrobeContinuity),
  ].filter(Boolean).join('\n').toLowerCase()
}

function sceneExplicitlyTurnsOffWardrobeVariant(scene, char, variant) {
  if (!sceneIncludesCharacter(scene, char)) return false

  const text = buildSceneWardrobeText(scene)
  if (!text) return false

  const itemIds = extractWardrobeItemIds(variant?.description_en || '')
  const sceneItemIds = extractWardrobeItemIds(text)
  const explicitKeywords = Array.isArray(variant?.activationEvidence?.keywords)
    ? variant.activationEvidence.keywords.map((entry) => normalizeText(entry).toLowerCase()).filter(Boolean)
    : []
  const mentionsLayer = itemIds.some((itemId) => sceneItemIds.includes(itemId))
    || explicitKeywords.some((keyword) => text.includes(keyword))

  if (!mentionsLayer) return false
  return EXPLICIT_WARDROBE_OFF_RE.test(text)
}

function variantSupportsAuthoritativeWardrobeCarry(variant, char, allScenes = []) {
  if (!variant || !char) return false
  if (!isDistinctAutoResolvableVariant(char, variant)) return false
  if (!hasActivationEvidence(variant)) return false
  if (!buildWardrobeAuthorityCandidate(variant, char)) return false
  return matchesExplicitTransitionCarryAuthority(variant, allScenes, char)
}

function evaluateAutoResolvableHardActivation(variant, scene, char) {
  const wardrobeCandidate = buildWardrobeAuthorityCandidate(variant, char)
  const metadata = getVariantMetadata(variant)
  if (wardrobeCandidate && metadata.keywords.size === 0) return false
  return evaluateHardActivation(variant, scene)
}

function resolveActiveVariant(char, scene, previousCharacterState, allScenes = []) {
  const charKey = getCharacterKey(char)
  const manualOverride = getCharacterManualOverride(scene, charKey)
  const assignments = scene?.variant_assignments && typeof scene.variant_assignments === 'object'
    ? scene.variant_assignments
    : {}
  const assignedVariantId = assignments[char?.id] || assignments[char?.name]
  const variants = Array.isArray(char?.variants) ? char.variants : []
  const autoResolvableVariants = variants.filter((variant) => isDistinctAutoResolvableVariant(char, variant))

  if (manualOverride.explicitBreak || hasExplicitSceneBreak(scene)) {
    return { activeVariantId: null, reason: 'explicit-break' }
  }

  if (manualOverride.activeVariantId) {
    return { activeVariantId: manualOverride.activeVariantId, reason: 'manual-override' }
  }

  if (assignedVariantId) {
    return { activeVariantId: assignedVariantId, reason: 'user-assignment' }
  }

  const hardMatches = autoResolvableVariants.filter((variant) => evaluateAutoResolvableHardActivation(variant, scene, char))
  if (hardMatches.length === 1) {
    return { activeVariantId: hardMatches[0].variant_id, reason: 'hard-match' }
  }

  if (hardMatches.length > 1) {
    const [winner] = sortVariantCandidates(hardMatches, scene)
    return { activeVariantId: winner?.variant_id || null, reason: 'hard-tiebreak' }
  }

  if (previousCharacterState?.activeVariantId) {
    const previousVariant = variants.find((variant) => variant.variant_id === previousCharacterState.activeVariantId)
    const previousMetadata = previousVariant ? getVariantMetadata(previousVariant) : null
    if (previousVariant && previousMetadata && metadataMatchesAuthoritativeSceneContext(previousMetadata, scene)) {
      return { activeVariantId: previousCharacterState.activeVariantId, reason: 'carry-forward' }
    }
    if (
      previousVariant
      && variantSupportsAuthoritativeWardrobeCarry(previousVariant, char, allScenes)
      && !sceneExplicitlyTurnsOffWardrobeVariant(scene, char, previousVariant)
    ) {
      return { activeVariantId: previousCharacterState.activeVariantId, reason: 'wardrobe-carry-forward' }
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
  sections.push('[RESOLUTION RULE]: Apply the active variant as a delta-only override on top of the canonical base appearance for this scene. Any mutable appearance element not explicitly changed by the active variant MUST stay aligned with the canonical base appearance, not with a previously composed scene string.')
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
  const haystack = `${scene?.text || ''}`.trim()
  if (!haystack) return false

  const candidates = [prop?.name, ...(prop?.aliases || [])]
    .map(normalizeText)
    .filter(Boolean)

  return candidates.some((candidate) => matchesSceneCandidate(haystack, candidate))
}

function getPropInteractionMatches(interactionAnalysis, propId) {
  return (Array.isArray(interactionAnalysis) ? interactionAnalysis : []).filter((entry) => entry.canonicalPropId === propId)
}

function sceneHasExplicitPropInteraction(interactionAnalysis, prop) {
  return getPropInteractionMatches(interactionAnalysis, prop?.prop_id).length > 0
}

function sceneHasPortableAcquireInteraction(interactionAnalysis, prop) {
  return Boolean(getPropInteractionHolder(interactionAnalysis, prop))
}

function getPropInteractionHolder(interactionAnalysis, prop) {
  const match = getPropInteractionMatches(interactionAnalysis, prop?.prop_id).find((entry) => (
    normalizeText(entry?.interaction?.subject_id)
    && normalizeText(entry?.interaction?.subject_id) !== 'unspecified_human'
  ))

  return normalizeText(match?.interaction?.subject_id)
}

function getPropInteractionLocation(interactionAnalysis, prop) {
  const match = getPropInteractionMatches(interactionAnalysis, prop?.prop_id).find((entry) => normalizeText(entry?.interaction?.spatial_vector))
  return normalizeText(match?.interaction?.spatial_vector)
}

function getExplicitPropEvent(override) {
  const eventType = normalizePropEventType(override?.eventType || override?.event || '')
  if (eventType) return eventType
  if (override?.destroyed || override?.invalidated) return override.destroyed ? 'DESTROY' : 'INVALIDATE'
  if (override?.continuityBreak || override?.explicitBreak) return 'CONTINUITY_BREAK'
  if (override?.drop || override?.leave) return override.drop ? 'DROP' : 'LEAVE'
  return ''
}

function resolvePropPlacementAuthority({
  propClass,
  holder,
  explicitLocationAnchor,
  explicitLocationValue,
  sceneScopedAnchor,
}) {
  const normalizedHolder = normalizeText(holder)
  const normalizedAnchor = normalizeText(explicitLocationAnchor)
  const normalizedLocation = normalizeText(explicitLocationValue)
  const normalizedScopedAnchor = normalizeText(sceneScopedAnchor)

  if (['portable'].includes(propClass)) {
    if (normalizedHolder) {
      return {
        enteredCanon: true,
        continuityState: 'IN_HAND',
        authority: 'holder',
        locationAnchor: normalizedAnchor,
      }
    }
    if (normalizedAnchor) {
      return {
        enteredCanon: true,
        continuityState: 'ON_SURFACE',
        authority: 'location_anchor',
        locationAnchor: normalizedAnchor,
      }
    }
    return {
      enteredCanon: false,
      continuityState: 'VISIBLE_PENDING',
      authority: '',
      locationAnchor: normalizedAnchor,
    }
  }

  if (propClass === 'set_dressing') {
    if (normalizedAnchor) {
      return {
        enteredCanon: true,
        continuityState: 'SET_DRESSED',
        authority: 'location_anchor',
        locationAnchor: normalizedAnchor,
      }
    }
    if (normalizedLocation || normalizedScopedAnchor) {
      return {
        enteredCanon: true,
        continuityState: 'SET_DRESSED',
        authority: 'boundary_scope',
        locationAnchor: normalizedScopedAnchor || normalizedLocation,
      }
    }
    return {
      enteredCanon: false,
      continuityState: 'VISIBLE_PENDING',
      authority: '',
      locationAnchor: normalizedAnchor,
    }
  }

  if (propClass === 'vehicle') {
    if (normalizedAnchor) {
      return {
        enteredCanon: true,
        continuityState: 'PARKED',
        authority: 'location_anchor',
        locationAnchor: normalizedAnchor,
      }
    }
    if (normalizedLocation || normalizedScopedAnchor) {
      return {
        enteredCanon: true,
        continuityState: 'PARKED',
        authority: 'boundary_scope',
        locationAnchor: normalizedScopedAnchor || normalizedLocation,
      }
    }
    return {
      enteredCanon: false,
      continuityState: 'VISIBLE_PENDING',
      authority: '',
      locationAnchor: normalizedAnchor,
    }
  }

  return {
    enteredCanon: false,
    continuityState: 'VISIBLE_PENDING',
    authority: '',
    locationAnchor: normalizedAnchor,
  }
}

function extractPropEvents(scene, prop, previousState, baselineState, override, sceneHasBreak, presentPropIds, interactionAnalysis, environmentState) {
  const events = []
  const classification = classifyPropForScene(prop, scene, previousState, interactionAnalysis)
  const propClass = classification.propClass
  const isPortable = propClass === 'portable'
  const selectedPresent = presentPropIds.has(prop.prop_id)
  const hasBaselinePresence = Boolean(baselineState?.present)
  const interactionPresent = isPortable
    ? sceneHasPortableAcquireInteraction(interactionAnalysis, prop)
    : sceneHasExplicitPropInteraction(interactionAnalysis, prop)
  const interactionHolder = getPropInteractionHolder(interactionAnalysis, prop)
  const interactionLocation = getPropInteractionLocation(interactionAnalysis, prop)
  const explicitEventType = getExplicitPropEvent(override)
  const hasOverrideState = hasObjectValues(override)
  const explicitHolderValue = hasOwn(override, 'holder') ? normalizeText(override.holder) : null
  const explicitLocationValue = hasOwn(override, 'location') ? normalizeText(override.location) : null
  const explicitLocationAnchor = hasOwn(override, 'locationAnchor')
    ? normalizeText(override.locationAnchor)
    : (hasOwn(override, 'location_anchor') ? normalizeText(override.location_anchor) : null)
  const explicitVariantId = hasOwn(override, 'activeVariantId')
    ? normalizeText(override.activeVariantId)
    : (hasOwn(override, 'variantId') ? normalizeText(override.variantId) : null)
  const explicitCondition = hasOwn(override, 'condition') ? normalizeText(override.condition) : null
  const explicitContent = hasOwn(override, 'visualContentKey')
    ? normalizeText(override.visualContentKey)
    : (hasOwn(override, 'contentOverride') ? normalizeText(override.contentOverride) : null)
  const sceneLocationAnchor = buildSceneScopedAnchor(environmentState, scene)
  const introductionAuthority = resolvePropPlacementAuthority({
    propClass,
    holder: explicitHolderValue ?? interactionHolder,
    explicitLocationAnchor,
    explicitLocationValue,
    sceneScopedAnchor: sceneLocationAnchor,
  })
  const resolvedLocationAnchor = introductionAuthority.locationAnchor

  if (sceneHasBreak || explicitEventType === 'CONTINUITY_BREAK') {
    events.push(buildPropEvent('CONTINUITY_BREAK', explicitEventType === 'CONTINUITY_BREAK' ? 'scene_override_event' : 'scene_break'))
  }

  if (explicitEventType === 'DESTROY' || explicitEventType === 'INVALIDATE') {
    events.push(buildPropEvent(explicitEventType, 'scene_override_event'))
  }

  const postBreakPresent = events.some((event) => event.type === 'CONTINUITY_BREAK')
    ? false
    : hasBaselinePresence

  if (!postBreakPresent) {
    if (explicitEventType === 'ACQUIRE') {
      events.push(buildPropEvent('INTRODUCE', 'scene_override_event', {
        propClass,
        propClassSource: classification.source,
        continuityState: introductionAuthority.continuityState,
        enteredCanon: introductionAuthority.enteredCanon,
        continuityPlacementAuthority: introductionAuthority.authority,
        holder: explicitHolderValue ?? interactionHolder,
        location: explicitLocationValue ?? interactionLocation,
        locationAnchor: resolvedLocationAnchor,
      }))
      events.push(buildPropEvent('ACQUIRE', 'scene_override_event', {
        holder: explicitHolderValue ?? interactionHolder,
        location: explicitLocationValue ?? interactionLocation,
        locationAnchor: resolvedLocationAnchor,
        activeVariantId: explicitVariantId,
        condition: explicitCondition,
        visualContentKey: explicitContent,
      }))
    } else if (explicitEventType === 'HANDOFF' && (explicitHolderValue || interactionHolder)) {
      events.push(buildPropEvent('INTRODUCE', 'scene_override_event', {
        propClass,
        propClassSource: classification.source,
        continuityState: introductionAuthority.continuityState,
        enteredCanon: true,
        continuityPlacementAuthority: 'holder',
        holder: explicitHolderValue || interactionHolder,
        location: explicitLocationValue ?? interactionLocation,
        locationAnchor: resolvedLocationAnchor,
      }))
      events.push(buildPropEvent('HANDOFF', 'scene_override_event', {
        fromHolder: '',
        toHolder: explicitHolderValue || interactionHolder,
        location: explicitLocationValue ?? interactionLocation,
        locationAnchor: resolvedLocationAnchor,
      }))
    } else if ((explicitEventType === 'DROP' || explicitEventType === 'LEAVE') && (explicitLocationValue !== null || interactionLocation)) {
      events.push(buildPropEvent('INTRODUCE', 'scene_override_event', {
        propClass,
        propClassSource: classification.source,
        continuityState: introductionAuthority.enteredCanon ? introductionAuthority.continuityState : 'VISIBLE_PENDING',
        enteredCanon: introductionAuthority.enteredCanon,
        continuityPlacementAuthority: introductionAuthority.authority,
        holder: '',
        location: explicitLocationValue ?? interactionLocation,
        locationAnchor: resolvedLocationAnchor,
      }))
      events.push(buildPropEvent('SET_DOWN', 'scene_override_event', {
        holder: '',
        location: explicitLocationValue ?? interactionLocation,
        locationAnchor: resolvedLocationAnchor,
      }))
    } else if (selectedPresent) {
      events.push(buildPropEvent('INTRODUCE', 'props_in_scene', {
        propClass,
        propClassSource: classification.source,
        continuityState: introductionAuthority.continuityState,
        enteredCanon: introductionAuthority.enteredCanon,
        continuityPlacementAuthority: introductionAuthority.authority,
        holder: explicitHolderValue ?? interactionHolder,
        location: explicitLocationValue ?? interactionLocation,
        locationAnchor: resolvedLocationAnchor,
        activeVariantId: explicitVariantId,
        condition: explicitCondition,
        visualContentKey: explicitContent,
      }))
    } else if (interactionPresent) {
      events.push(buildPropEvent('INTRODUCE', 'physical_interaction', {
        propClass,
        propClassSource: classification.source,
        continuityState: introductionAuthority.continuityState,
        enteredCanon: introductionAuthority.enteredCanon,
        continuityPlacementAuthority: introductionAuthority.authority,
        holder: explicitHolderValue ?? interactionHolder,
        location: explicitLocationValue ?? interactionLocation,
        locationAnchor: resolvedLocationAnchor,
        activeVariantId: explicitVariantId,
        condition: explicitCondition,
        visualContentKey: explicitContent,
      }))
    } else if (hasOverrideState && (
      explicitHolderValue !== null
      || explicitLocationValue !== null
      || explicitVariantId !== null
      || explicitCondition !== null
      || explicitContent !== null
    )) {
      events.push(buildPropEvent('INTRODUCE', 'scene_override', {
        propClass,
        propClassSource: classification.source,
        continuityState: introductionAuthority.continuityState,
        enteredCanon: introductionAuthority.enteredCanon,
        continuityPlacementAuthority: introductionAuthority.authority,
        holder: explicitHolderValue,
        location: explicitLocationValue,
        locationAnchor: resolvedLocationAnchor,
        activeVariantId: explicitVariantId,
        condition: explicitCondition,
        visualContentKey: explicitContent,
      }))
    }
  } else {
    const holderEvidence = explicitHolderValue !== null ? explicitHolderValue : interactionHolder
    const locationEvidence = explicitLocationValue !== null ? explicitLocationValue : interactionLocation

    if (explicitEventType === 'ACQUIRE' && holderEvidence) {
      events.push(buildPropEvent('ACQUIRE', 'scene_override_event', {
        holder: holderEvidence,
        location: locationEvidence,
        locationAnchor: resolvedLocationAnchor,
        activeVariantId: explicitVariantId,
        condition: explicitCondition,
        visualContentKey: explicitContent,
      }))
    } else if (explicitEventType === 'DROP' || explicitEventType === 'LEAVE') {
      events.push(buildPropEvent('SET_DOWN', 'scene_override_event', {
        holder: '',
        location: locationEvidence,
        locationAnchor: resolvedLocationAnchor,
      }))
    } else if (explicitEventType === 'HANDOFF' && holderEvidence) {
      events.push(buildPropEvent('HANDOFF', 'scene_override_event', {
        fromHolder: normalizeText(previousState?.holder),
        toHolder: holderEvidence,
        location: locationEvidence,
        locationAnchor: resolvedLocationAnchor,
      }))
    } else if (holderEvidence && !normalizeText(previousState?.holder)) {
      events.push(buildPropEvent('ACQUIRE', explicitHolderValue !== null ? 'scene_override' : 'physical_interaction', {
        holder: holderEvidence,
        location: locationEvidence,
        locationAnchor: resolvedLocationAnchor,
        activeVariantId: explicitVariantId,
        condition: explicitCondition,
        visualContentKey: explicitContent,
      }))
    } else if (holderEvidence && normalizeText(previousState?.holder) && holderEvidence !== normalizeText(previousState?.holder)) {
      events.push(buildPropEvent('HANDOFF', explicitHolderValue !== null ? 'scene_override' : 'physical_interaction', {
        fromHolder: normalizeText(previousState?.holder),
        toHolder: holderEvidence,
        location: locationEvidence,
        locationAnchor: resolvedLocationAnchor,
      }))
    } else if (explicitHolderValue === '' && (locationEvidence || explicitEventType === 'DROP' || explicitEventType === 'LEAVE')) {
      events.push(buildPropEvent('LEAVE', 'scene_override', {
        holder: '',
        location: locationEvidence,
        locationAnchor: resolvedLocationAnchor,
      }))
    }
  }

  return {
    events,
    propClass,
    propClassSource: classification.source,
    interactionPresent,
    interactionHolder,
    interactionLocation,
    explicitHolderValue,
    explicitLocationValue,
    explicitLocationAnchor,
    explicitVariantId,
    explicitCondition,
    explicitContent,
  }
}

function applyPropEvents(initialState, events, prop, override) {
  const nextState = {
    ...initialState,
    appearanceState: { ...(initialState.appearanceState || {}) },
    eventsApplied: events.map((event) => ({ ...event })),
  }

  events.forEach((event) => {
    switch (event.type) {
      case 'CONTINUITY_BREAK':
        Object.assign(nextState, buildEmptyPropState(prop, nextState.carryForwardPolicy))
        nextState.eventsApplied = events.map((entry) => ({ ...entry }))
        nextState.stateSource = 'event'
        break
      case 'INTRODUCE':
        nextState.present = true
        nextState.sceneLocalVisible = true
        nextState.presentEvidence = event.evidenceSource
        nextState.continuityCarryForward = false
        nextState.propClass = normalizePropClass(event.propClass || nextState.propClass || getPropClass(prop))
        nextState.propClassSource = normalizeText(event.propClassSource || nextState.propClassSource || '')
        nextState.enteredCanon = Boolean(event.enteredCanon)
        nextState.localVisibilityOnly = !nextState.enteredCanon
        nextState.continuityState = normalizePropContinuityState(
          event.continuityState,
          nextState.enteredCanon ? 'ON_SURFACE' : 'VISIBLE_PENDING'
        )
        nextState.visibleState = nextState.continuityState
        nextState.continuityPlacementAuthority = normalizeText(event.continuityPlacementAuthority || '')
        if (event.holder !== undefined && event.holder !== null) nextState.holder = normalizeText(event.holder)
        if (event.location !== undefined && event.location !== null) nextState.location = normalizeText(event.location)
        if (event.locationAnchor !== undefined && event.locationAnchor !== null) nextState.locationAnchor = normalizeText(event.locationAnchor)
        if (event.activeVariantId !== undefined && event.activeVariantId !== null) nextState.activeVariantId = normalizeText(event.activeVariantId)
        if (event.condition !== undefined && event.condition !== null) nextState.condition = normalizeText(event.condition)
        if (event.visualContentKey !== undefined && event.visualContentKey !== null) nextState.visualContentKey = normalizeText(event.visualContentKey)
        nextState.stateSource = 'event'
        break
      case 'DESTROY':
      case 'INVALIDATE':
        nextState.present = false
        nextState.sceneLocalVisible = false
        nextState.presentEvidence = event.evidenceSource
        nextState.continuityCarryForward = false
        nextState.enteredCanon = true
        nextState.localVisibilityOnly = false
        nextState.continuityState = 'DESTROYED'
        nextState.visibleState = 'DESTROYED'
        nextState.holder = ''
        nextState.location = ''
        nextState.locationAnchor = ''
        nextState.visibleFace = ''
        nextState.visibleFaceSource = ''
        nextState.continuityPlacementAuthority = 'event'
        nextState.stateSource = 'event'
        if (event.type === 'DESTROY') {
          nextState.condition = 'destroyed'
        }
        break
      case 'ACQUIRE':
        nextState.present = true
        nextState.sceneLocalVisible = true
        nextState.presentEvidence = event.evidenceSource
        nextState.continuityCarryForward = false
        nextState.enteredCanon = true
        nextState.localVisibilityOnly = false
        nextState.continuityState = 'IN_HAND'
        nextState.visibleState = 'IN_HAND'
        nextState.continuityPlacementAuthority = 'holder'
        if (event.holder !== undefined && event.holder !== null) nextState.holder = normalizeText(event.holder)
        if (event.location !== undefined && event.location !== null) nextState.location = normalizeText(event.location)
        if (event.locationAnchor !== undefined && event.locationAnchor !== null) nextState.locationAnchor = normalizeText(event.locationAnchor)
        if (event.activeVariantId !== undefined && event.activeVariantId !== null) nextState.activeVariantId = normalizeText(event.activeVariantId)
        if (event.condition !== undefined && event.condition !== null) nextState.condition = normalizeText(event.condition)
        if (event.visualContentKey !== undefined && event.visualContentKey !== null) nextState.visualContentKey = normalizeText(event.visualContentKey)
        nextState.stateSource = 'event'
        break
      case 'HANDOFF':
        nextState.present = true
        nextState.sceneLocalVisible = true
        nextState.presentEvidence = event.evidenceSource
        nextState.continuityCarryForward = false
        nextState.enteredCanon = true
        nextState.localVisibilityOnly = false
        nextState.continuityState = 'IN_HAND'
        nextState.visibleState = 'IN_HAND'
        nextState.continuityPlacementAuthority = 'holder'
        nextState.holder = normalizeText(event.toHolder)
        if (event.location !== undefined && event.location !== null) nextState.location = normalizeText(event.location)
        if (event.locationAnchor !== undefined && event.locationAnchor !== null) nextState.locationAnchor = normalizeText(event.locationAnchor)
        nextState.stateSource = 'event'
        break
      case 'SET_DOWN':
      case 'DROP':
      case 'LEAVE':
        nextState.present = true
        nextState.sceneLocalVisible = true
        nextState.presentEvidence = event.evidenceSource
        nextState.continuityCarryForward = false
        nextState.holder = ''
        if (event.location !== undefined && event.location !== null) nextState.location = normalizeText(event.location)
        if (event.locationAnchor !== undefined && event.locationAnchor !== null) nextState.locationAnchor = normalizeText(event.locationAnchor)
        nextState.enteredCanon = Boolean(normalizeText(event.locationAnchor) || normalizeText(event.location))
        nextState.localVisibilityOnly = !nextState.enteredCanon
        nextState.continuityState = nextState.enteredCanon ? 'ON_SURFACE' : 'VISIBLE_PENDING'
        nextState.visibleState = nextState.continuityState
        nextState.continuityPlacementAuthority = nextState.enteredCanon
          ? (normalizeText(event.locationAnchor) ? 'location_anchor' : 'boundary_scope')
          : ''
        nextState.propClass = nextState.propClass || getPropClass(prop)
        nextState.stateSource = 'event'
        break
      case 'OFFCAMERA':
        nextState.present = false
        nextState.sceneLocalVisible = false
        nextState.presentEvidence = event.evidenceSource
        nextState.continuityCarryForward = false
        nextState.enteredCanon = true
        nextState.localVisibilityOnly = false
        nextState.continuityState = 'OFFCAMERA'
        nextState.visibleState = 'OFFCAMERA'
        nextState.continuityPlacementAuthority = 'event'
        nextState.stateSource = 'event'
        break
      default:
        break
    }
  })

  if (hasOwn(override, 'condition')) {
    nextState.condition = normalizeText(override.condition)
  }
  if (hasOwn(override, 'activeVariantId')) {
    nextState.activeVariantId = normalizeText(override.activeVariantId)
  } else if (hasOwn(override, 'variantId')) {
    nextState.activeVariantId = normalizeText(override.variantId)
  }

  nextState.appearanceState = {
    foldState: normalizeText(override.foldState || nextState.appearanceState?.foldState || ''),
    wetness: normalizeText(override.wetness || nextState.appearanceState?.wetness || ''),
    crease: normalizeText(override.crease || nextState.appearanceState?.crease || ''),
    tear: normalizeText(override.tear || nextState.appearanceState?.tear || ''),
    damage: normalizeText(override.damage || nextState.appearanceState?.damage || ''),
  }

  nextState.sceneLocalVisible = Boolean(nextState.present)
  nextState.localVisibilityOnly = Boolean(nextState.present) && !nextState.enteredCanon
  nextState.visibleState = normalizePropContinuityState(
    nextState.visibleState,
    nextState.present ? (nextState.enteredCanon ? nextState.continuityState : 'VISIBLE_PENDING') : 'ABSENT'
  )
  nextState.continuityState = normalizePropContinuityState(
    nextState.continuityState,
    nextState.enteredCanon ? nextState.visibleState : (nextState.present ? 'VISIBLE_PENDING' : 'ABSENT')
  )

  return nextState
}

function getPropSentenceEvidence(scene, prop) {
  const sceneText = `${scene?.text || ''}`.trim()
  if (!sceneText) {
    return {
      hasFaceCue: false,
      hasContentRevealCue: false,
      hasFrontCue: false,
      hasBackCue: false,
      hasFaceUpCue: false,
      hasFaceDownCue: false,
    }
  }

  const relevantText = sceneText
    .split(/[\n.!?]+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .filter((sentence) => sceneMentionsProp({ ...scene, text: sentence }, prop))
    .join(' ')

  if (!relevantText) {
    return {
      hasFaceCue: false,
      hasContentRevealCue: false,
      hasFrontCue: false,
      hasBackCue: false,
      hasFaceUpCue: false,
      hasFaceDownCue: false,
    }
  }

  return {
    hasFaceCue: FACE_VISIBILITY_RE.test(relevantText),
    hasContentRevealCue: CONTENT_REVEAL_RE.test(relevantText),
    hasFrontCue: FRONT_VISIBLE_RE.test(relevantText),
    hasBackCue: BACK_VISIBLE_RE.test(relevantText),
    hasFaceUpCue: FACE_UP_RE.test(relevantText),
    hasFaceDownCue: FACE_DOWN_RE.test(relevantText),
  }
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

function getFocusedTargetDiagnostics(scene, prop, propState, visibleFaceResolution) {
  const targetId = normalizeText(scene?.camera_directive?.focus_target_id)
  const targetType = normalizeText(scene?.camera_directive?.focus_target_type).toLowerCase()
  const candidateIds = [prop?.prop_id, prop?.name, ...(prop?.aliases || [])]
    .map((value) => normalizeText(value).toLowerCase())
    .filter(Boolean)
  const focusTargetMatches = Boolean(targetId) && candidateIds.includes(targetId.toLowerCase())

  if (!focusTargetMatches || (targetType && targetType !== 'prop' && targetType !== 'vehicle')) {
    return {
      isFocusTarget: false,
      diagnostic: '',
    }
  }

  if (!isPromptRelevantPropState(propState)) {
    return {
      isFocusTarget: true,
      diagnostic: 'focus-target-prop-not-present',
    }
  }

  if (visibleFaceResolution.required && !visibleFaceResolution.value) {
    return {
      isFocusTarget: true,
      diagnostic: 'focus-target-prop-face-unresolved',
    }
  }

  return {
    isFocusTarget: true,
    diagnostic: '',
  }
}

function requiresVisibleFace(scene, prop, previousState, explicitlyPresent, continuityCarryForward, canCarryVisibleFace) {
  if (!explicitlyPresent && !continuityCarryForward) return false

  const evidence = getPropSentenceEvidence(scene, prop)
  if (evidence.hasFaceCue || evidence.hasContentRevealCue) return true

  const carriedFace = normalizeText(previousState?.visibleFace)
  return continuityCarryForward && canCarryVisibleFace && PROP_FACE_VALUES.has(carriedFace)
}

function resolveVisibleFace(scene, prop, previousState, override, legacyVisibleFace, visualContentKey, explicitlyPresent, continuityCarryForward, canCarryVisibleFace) {
  const manualFace = normalizeText(override.visibleFace)
  if (PROP_FACE_VALUES.has(manualFace)) {
    return { value: manualFace, source: 'manual-override', required: true, invalid: false }
  }

  const required = requiresVisibleFace(
    scene,
    prop,
    previousState,
    explicitlyPresent,
    continuityCarryForward,
    canCarryVisibleFace
  )
  if (!required) {
    return { value: '', source: '', required: false, invalid: false }
  }

  const evidence = getPropSentenceEvidence(scene, prop)

  if (evidence.hasFaceDownCue) {
    return { value: 'on_surface_face_down', source: 'deterministic-face-down', required: true, invalid: false }
  }

  if (evidence.hasFaceUpCue) {
    return { value: 'on_surface_face_up', source: 'deterministic-face-up', required: true, invalid: false }
  }

  if (evidence.hasBackCue) {
    return { value: 'away_from_camera', source: 'deterministic-back-surface', required: true, invalid: false }
  }

  if (evidence.hasFrontCue) {
    return { value: 'toward_camera', source: 'deterministic-front-facing', required: true, invalid: false }
  }

  if (PROP_FACE_VALUES.has(legacyVisibleFace)) {
    return { value: legacyVisibleFace, source: 'legacy-import', required: true, invalid: false }
  }

  const carriedFace = normalizeText(previousState?.visibleFace)
  if (continuityCarryForward && canCarryVisibleFace && PROP_FACE_VALUES.has(carriedFace)) {
    return { value: carriedFace, source: 'carry-forward', required: true, invalid: false }
  }

  if (evidence.hasContentRevealCue && isReadableSurfaceProp(prop, visualContentKey)) {
    return { value: 'toward_camera', source: 'deterministic-front-reveal', required: true, invalid: false }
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

function extractWardrobeItemIds(text) {
  const normalized = normalizeText(text)
  if (!normalized) return []

  return WARDROBE_ITEM_PATTERNS
    .filter(({ re }) => re.test(normalized))
    .map(({ id }) => id)
}

function sentenceMentionsWardrobeState(sentence, wardrobeItemIds = []) {
  if (!normalizeText(sentence) || wardrobeItemIds.length === 0) return false
  return HUMAN_SUBJECT_RE.test(sentence) || WARDROBE_STATE_RE.test(sentence)
}

function sentenceHasExplicitWardrobeAction(sentence, wardrobeItemIds = []) {
  if (!normalizeText(sentence) || wardrobeItemIds.length === 0) return false
  return EXPLICIT_WARDROBE_CHANGE_RE.test(sentence)
}

function sceneHasExplicitWardrobeCue(scene, wardrobeItemIds = []) {
  if (wardrobeItemIds.length === 0) return false

  return splitSentences(scene?.text || '').some((sentence) => (
    wardrobeItemIds.some((itemId) => extractWardrobeItemIds(sentence).includes(itemId))
    && sentenceHasExplicitWardrobeAction(sentence, wardrobeItemIds)
  ))
}

function classifyWardrobeSentence(sentence, scene) {
  const wardrobeItemIds = extractWardrobeItemIds(sentence)
  if (wardrobeItemIds.length === 0) return null
  if (!sentenceMentionsWardrobeState(sentence, wardrobeItemIds)) return null

  const explicitSceneCue = sceneHasExplicitWardrobeCue(scene, wardrobeItemIds)
  const explicitSentenceAction = sentenceHasExplicitWardrobeAction(sentence, wardrobeItemIds)

  if (explicitSceneCue && explicitSentenceAction) {
    return {
      allow: true,
      type: 'wardrobe-explicit-current-scene',
      wardrobeItemIds,
    }
  }

  return {
    allow: false,
    type: explicitSceneCue ? 'wardrobe-parity-conflict' : 'wardrobe-continuity-only',
    wardrobeItemIds,
  }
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

    const wardrobeClassification = classifyWardrobeSentence(trimmed, scene)
    if (wardrobeClassification && !wardrobeClassification.allow) {
      removed.push({
        sentence: trimmed,
        type: wardrobeClassification.type,
        wardrobeItemIds: wardrobeClassification.wardrobeItemIds,
      })
      return
    }

    if (!wardrobeClassification?.allow && sentenceMentionsNamedAppearance(trimmed, characterNames)) {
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

export function resolveSanitizedVisualPromptSeed(scene, renderState = null) {
  const effectiveRenderState = renderState && typeof renderState === 'object'
    ? renderState
    : getSceneRenderState(scene)

  return sanitizeVisualPromptSeed(
    scene?.visualPromptSeed || '',
    scene,
    effectiveRenderState
  )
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
    const variantResolution = resolveActiveVariant(char, scene, previousState, projectData?.scenes || [])
    const variants = Array.isArray(char.variants) ? char.variants : []
    const activeVariant = variants.find((variant) => variant.variant_id === variantResolution.activeVariantId) || null
    const identityAnchor = getIdentityAnchor(char)
    const baseAppearanceInit = getBaseAppearanceInit(char)
    const resolvedAppearanceState = buildResolvedAppearanceState(
      identityAnchor,
      baseAppearanceInit,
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

export function resolvePropState(scene, projectData, previousScene, environmentState, interactionAnalysis = []) {
  const previousPropStates = getPropStateMap(previousScene)
  const previousEnvironment = getSceneRenderState(previousScene).environment || null
  const presentPropIds = new Set(Array.isArray(scene?.props_in_scene) ? scene.props_in_scene : [])
  const allProps = Array.isArray(projectData?.props) ? projectData.props : []
  const sceneHasBreak = hasExplicitSceneBreak(scene)

  return allProps.reduce((acc, prop) => {
    const previousState = previousPropStates[prop.prop_id] || null
    const override = getPropOverride(scene, prop.prop_id)
    const classification = classifyPropForScene(prop, scene, previousState, interactionAnalysis)
    const carryForwardPolicy = getPropCarryForwardPolicy(prop)
    const baselineState = buildCarryForwardBaseline(
      { ...prop, propClass: classification.propClass },
      previousState,
      carryForwardPolicy,
      sceneHasBreak,
      environmentState,
      previousEnvironment,
      scene,
      previousScene
    )
    const eventBundle = extractPropEvents(
      scene,
      { ...prop, propClass: classification.propClass },
      previousState,
      baselineState,
      override,
      sceneHasBreak,
      presentPropIds,
      interactionAnalysis,
      environmentState
    )
    const nextState = applyPropEvents({
      ...baselineState,
      propClass: classification.propClass,
      propClassSource: classification.source,
    }, eventBundle.events, { ...prop, propClass: classification.propClass }, override)
    const activePropVariant = Array.isArray(prop?.variants)
      ? prop.variants.find((entry) => entry?.variant_id === normalizeText(nextState.activeVariantId))
      : null
    const legacyVisibleFace = extractLegacyPropFace(scene, prop.prop_id, prop.name)
    const visualContentKey = normalizeText(
      override.visualContentKey
      || override.contentOverride
      || override.visual_content
      || scene?.prop_visual_content_overrides?.[prop.prop_id]
      || nextState.visualContentKey
    )

    const visibleFaceResolution = resolveVisibleFace(
      scene,
      prop,
      previousState,
      override,
      legacyVisibleFace,
      visualContentKey,
      nextState.present,
      nextState.continuityCarryForward,
      allowsCarryForward(carryForwardPolicy.visibleFace)
    )

    const condition = normalizeText(
      override.condition
      || nextState.condition
    )

    const provisionalState = {
      present: nextState.present,
      continuityCarryForward: nextState.continuityCarryForward,
    }
    const focusDiagnostics = getFocusedTargetDiagnostics(
      scene,
      prop,
      provisionalState,
      visibleFaceResolution
    )

    acc[prop.prop_id] = {
      propId: prop.prop_id,
      name: prop.name,
      propClass: classification.propClass,
      propClassSource: normalizeText(nextState.propClassSource || classification.source),
      present: nextState.present,
      sceneLocalVisible: Boolean(nextState.sceneLocalVisible),
      localVisibilityOnly: Boolean(nextState.localVisibilityOnly),
      presentEvidence: nextState.presentEvidence,
      continuityCarryForward: nextState.continuityCarryForward,
      continuityState: normalizePropContinuityState(nextState.continuityState, nextState.present ? 'VISIBLE_PENDING' : 'ABSENT'),
      visibleState: normalizePropContinuityState(nextState.visibleState, nextState.present ? 'VISIBLE_PENDING' : 'ABSENT'),
      enteredCanon: Boolean(nextState.enteredCanon),
      continuityPlacementAuthority: normalizeText(nextState.continuityPlacementAuthority),
      holder: normalizeText(nextState.holder),
      location: normalizeText(nextState.location),
      locationAnchor: normalizeText(nextState.locationAnchor),
      containerId: normalizeText(nextState.containerId),
      containedPropIds: Array.isArray(nextState.containedPropIds) ? nextState.containedPropIds : [],
      containmentVisibility: normalizeText(nextState.containmentVisibility),
      containmentAnchor: normalizeText(nextState.containmentAnchor),
      presentViaContainer: Boolean(nextState.presentViaContainer),
      condition,
      activeVariantId: normalizeText(nextState.activeVariantId),
      activeVariantDescription: normalizeText(activePropVariant?.description_en || nextState.activeVariantDescription),
      appearanceState: nextState.appearanceState,
      visibleFace: PROP_FACE_VALUES.has(visibleFaceResolution.value) ? visibleFaceResolution.value : '',
      visibleFaceSource: visibleFaceResolution.source,
      visibleFaceRequired: visibleFaceResolution.required,
      visibleFaceInvalid: visibleFaceResolution.invalid,
      visualContentKey,
      legacyPropFace: legacyVisibleFace,
      isFocusTarget: focusDiagnostics.isFocusTarget,
      focusTargetDiagnostic: focusDiagnostics.diagnostic,
      carryForwardPolicy,
      eventsApplied: nextState.eventsApplied,
      stateSource: nextState.stateSource,
    }

    return acc
  }, {})
}

function pickCharacterRelation(anchors = [], relationTypes = []) {
  for (const relationType of relationTypes) {
    const match = anchors.find((entry) => entry.relation === relationType)
    if (match) return match
  }
  return null
}

function applyCharacterRelationAnchors(characterStates, relationState) {
  const anchorsBySubject = relationState?.anchorsBySubject && typeof relationState.anchorsBySubject === 'object'
    ? relationState.anchorsBySubject
    : {}

  return Object.fromEntries(
    Object.entries(characterStates).map(([charKey, state]) => {
      const subjectAnchors = anchorsBySubject[state.id]
        || anchorsBySubject[state.name]
        || []
      const staging = pickCharacterRelation(subjectAnchors, ['boards', 'located_on', 'located_at'])
      const gaze = pickCharacterRelation(subjectAnchors, ['looks_at'])
      const movement = pickCharacterRelation(subjectAnchors, ['moves_toward'])

      return [charKey, {
        ...state,
        stagingRelation: normalizeText(staging?.relation),
        stagingTargetId: normalizeText(staging?.target_id),
        stagingTargetType: normalizeText(staging?.target_type),
        stagingAnchor: normalizeText(staging?.anchor),
        gazeTargetId: normalizeText(gaze?.target_id),
        gazeTargetType: normalizeText(gaze?.target_type),
        movementTargetId: normalizeText(movement?.target_id),
        movementTargetType: normalizeText(movement?.target_type),
      }]
    })
  )
}

export function resolveRelationState(scene, interactionAnalysis = []) {
  const physicalInteractions = Array.isArray(interactionAnalysis) && interactionAnalysis.length > 0
    ? interactionAnalysis.map((entry) => ({
        ...(entry.interaction || {}),
        target_id: entry.canonicalPropId || normalizeText(entry?.interaction?.target_id || 'none') || 'none',
      }))
    : (Array.isArray(scene?.physical_interactions) ? scene.physical_interactions : [])
  const relationAnchors = getSceneRelationAnchors(scene)
    .map((entry) => ({
      subject_id: normalizeText(entry?.subject_id),
      relation: normalizeRelationType(entry?.relation),
      target_id: normalizeText(entry?.target_id),
      target_type: normalizeRelationTargetType(entry?.target_type),
      anchor: normalizeText(entry?.anchor),
      strength: normalizeText(entry?.strength),
    }))
    .filter((entry) => entry.subject_id || entry.relation || entry.target_id || entry.target_type || entry.anchor)

  const anchorsBySubject = relationAnchors.reduce((acc, entry) => {
    if (!entry.subject_id) return acc
    if (!acc[entry.subject_id]) acc[entry.subject_id] = []
    acc[entry.subject_id].push(entry)
    return acc
  }, {})

  const containmentAnchors = getSceneContainmentAnchors(scene)
    .map((entry) => ({
      container_id: normalizeText(entry?.container_id),
      contained_id: normalizeText(entry?.contained_id),
      contained_type: normalizeRelationTargetType(entry?.contained_type || 'prop') || 'prop',
      visibility: normalizeContainmentVisibility(entry?.visibility),
      anchor: normalizeText(entry?.anchor),
    }))
    .filter((entry) => entry.container_id || entry.contained_id)

  const containedBy = containmentAnchors.reduce((acc, entry) => {
    if (!entry.contained_id) return acc
    acc[entry.contained_id] = entry
    return acc
  }, {})

  const containsMap = containmentAnchors.reduce((acc, entry) => {
    if (!entry.container_id || !entry.contained_id) return acc
    if (!acc[entry.container_id]) acc[entry.container_id] = []
    acc[entry.container_id].push(entry)
    return acc
  }, {})

  return {
    physicalInteractions: physicalInteractions.map((entry) => ({
      subject_id: normalizeText(entry?.subject_id),
      target_id: normalizeText(entry?.target_id || 'none') || 'none',
      contact_points: normalizeText(entry?.contact_points),
      spatial_vector: normalizeText(entry?.spatial_vector),
      prop_face: normalizeText(entry?.prop_face),
    })).filter((entry) => entry.subject_id || entry.target_id !== 'none'),
    relationAnchors,
    anchorsBySubject,
    containmentAnchors,
    containedBy,
    containsMap,
    cameraDirective: normalizeCameraDirective(scene?.camera_directive),
  }
}

function applyContainmentGraph(propStates, relationState) {
  const nextPropStates = Object.fromEntries(
    Object.entries(propStates || {}).map(([propId, state]) => [propId, {
      ...state,
      containedPropIds: Array.isArray(state?.containedPropIds) ? [...state.containedPropIds] : [],
    }])
  )
  const containmentAnchors = Array.isArray(relationState?.containmentAnchors) ? relationState.containmentAnchors : []

  containmentAnchors.forEach((entry) => {
    const containerState = nextPropStates[entry.container_id]
    const containedState = nextPropStates[entry.contained_id]
    if (!containerState || !containedState) return

    containerState.containedPropIds = Array.from(new Set([
      ...(containerState.containedPropIds || []),
      entry.contained_id,
    ]))

    if (!containerState.present) return

    containedState.present = true
    containedState.presentEvidence = containedState.presentEvidence || `contained:${entry.container_id}`
    containedState.stateSource = containedState.stateSource === 'event' ? containedState.stateSource : 'container'
    containedState.containerId = entry.container_id
    containedState.containmentVisibility = entry.visibility
    containedState.containmentAnchor = entry.anchor
    containedState.presentViaContainer = true
    if (!normalizeText(containedState.holder) && normalizeText(containerState.holder)) {
      containedState.holder = normalizeText(containerState.holder)
    }
    if (!normalizeText(containedState.location) && normalizeText(containerState.location)) {
      containedState.location = normalizeText(containerState.location)
    }
    if (!normalizeText(containedState.locationAnchor) && normalizeText(containerState.locationAnchor)) {
      containedState.locationAnchor = normalizeText(containerState.locationAnchor)
    }
  })

  return nextPropStates
}

export function buildDerivedPromptCaches(scene, renderState) {
  const propStateMap = renderState?.props || {}
  const propsByName = new Map(
    Object.values(propStateMap)
      .filter((entry) => normalizeText(entry?.name))
      .map((entry) => [normalizeText(entry.name).toLowerCase(), entry])
  )
  const sanitizedSeed = resolveSanitizedVisualPromptSeed(scene, renderState)

  return {
    visualPromptSeed: sanitizedSeed.seed,
    visualPromptSeedMeta: {
      invalid: sanitizedSeed.invalid,
      usedFallback: sanitizedSeed.usedFallback,
      removed: sanitizedSeed.removed,
    },
    camera_directive: renderState?.relations?.cameraDirective || normalizeCameraDirective(scene?.camera_directive),
    physical_interactions: mirrorPropFaceFromState(
      renderState?.relations?.physicalInteractions,
      propStateMap,
      propsByName
    ),
  }
}

function buildCharacterAuthorityFingerprints(scene) {
  return Object.values(scene?.render_state?.characters || {})
    .map((entry) => ({
      id: normalizeText(entry?.id || entry?.name),
      activeVariantId: normalizeText(entry?.activeVariantId),
      variantResolverReason: normalizeText(entry?.variantResolverReason),
      baseAppearanceInit: normalizeText(entry?.baseAppearanceInit),
      resolvedAppearanceState: normalizeText(entry?.resolvedAppearanceState),
    }))
    .filter((entry) => entry.id)
    .sort((left, right) => left.id.localeCompare(right.id))
}

export function buildSceneAuthoritySignature(scene) {
  const environment = scene?.render_state?.environment || {}
  const payload = {
    setting: normalizeText(environment.locationId || scene?.setting),
    timeOfDay: normalizeText(environment.timeOfDay || scene?.timeOfDay),
    weatherCondition: normalizeText(environment.weatherCondition || scene?.weatherCondition),
    spatialGroupId: normalizeText(environment.spatialGroupId || scene?.spatialGroupId),
    spatialRole: normalizeText(environment.spatialRole || scene?.spatialRole),
    visualPromptSeed: normalizeText(scene?.render_state?.derivedCaches?.visualPromptSeed || scene?.visualPromptSeed),
    characters: buildCharacterAuthorityFingerprints(scene),
  }
  return JSON.stringify(payload)
}

export function getHistoricalPromptSnapshot(scene) {
  const snapshot = scene?.historicalPromptSnapshot
  if (snapshot && typeof snapshot === 'object') {
    return {
      prompt: normalizeText(snapshot.prompt),
      authoritySignature: normalizeText(snapshot.authoritySignature),
      promptSource: normalizeText(snapshot.promptSource),
      imageMode: normalizeText(snapshot.imageMode),
      referenceCount: Number.isFinite(Number(snapshot.referenceCount)) ? Number(snapshot.referenceCount) : 0,
    }
  }

  if (scene?.promptUserEdited) return null
  const legacyPrompt = normalizeText(scene?.prompt)
  if (!legacyPrompt && !scene?.generatedImage) return null
  return {
    prompt: legacyPrompt,
    authoritySignature: '',
    promptSource: scene?.promptUserEdited ? 'manual_note' : 'legacy_snapshot',
    imageMode: normalizeText(scene?.imageMode),
    referenceCount: 0,
  }
}

export function isHistoricalPromptSnapshotStale(scene, authoritySignature = '') {
  const snapshot = getHistoricalPromptSnapshot(scene)
  if (!snapshot || !snapshot.prompt || !snapshot.authoritySignature || !authoritySignature) return false
  return snapshot.authoritySignature !== authoritySignature
}

export function resolveSceneRenderState(scene, projectData, previousScene) {
  const environment = resolveEnvironmentState(scene, previousScene)
  const characters = resolveCharacterState(scene, projectData, previousScene, environment)
  const interactionAnalysis = analyzePhysicalInteractions(
    scene?.physical_interactions,
    Array.isArray(projectData?.props) ? projectData.props : []
  )
  const relations = resolveRelationState(scene, interactionAnalysis)
  const props = applyContainmentGraph(
    resolvePropState(scene, projectData, previousScene, environment, interactionAnalysis),
    relations
  )
  const relationAwareCharacters = applyCharacterRelationAnchors(characters, relations)
  const renderState = {
    environment,
    characters: relationAwareCharacters,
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
  const nextScene = {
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
    historicalPromptSnapshot: scene?.historicalPromptSnapshot && typeof scene.historicalPromptSnapshot === 'object'
      ? scene.historicalPromptSnapshot
      : undefined,
  }
  const authoritySignature = buildSceneAuthoritySignature(nextScene)
  nextScene.render_state = {
    ...render_state,
    derivedCaches: {
      ...derivedCaches,
      authoritySignature,
    },
  }

  return {
    ...nextScene,
    validation: buildSceneValidation(nextScene, projectData, previousScene),
  }
}

export function recomputeProjectRenderStates(projectData) {
  if (!projectData || typeof projectData !== 'object') return projectData
  const nextScenes = []
  const scenes = Array.isArray(projectData.scenes) ? projectData.scenes : []
  let previousAuthoritativeScene = null
  let authoritativeChainIntact = true

  scenes.forEach((scene, index) => {
    const authoritative = isAuthoritativeScene(scene)
    const previousScene = authoritative && authoritativeChainIntact
      ? previousAuthoritativeScene
      : null
    const normalizedScene = normalizeSceneAuthoritativeState(scene, projectData, previousScene)
    nextScenes.push(normalizedScene)

    if (authoritative) {
      previousAuthoritativeScene = normalizedScene
      authoritativeChainIntact = true
    } else {
      authoritativeChainIntact = false
    }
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
  return pickNeutralCharacterReferenceWithDiagnostics(character).imageUrl
}

export function pickNeutralCharacterReferenceWithDiagnostics(character) {
  const splits = character?.combinedSheet?.splits
  const base = {
    characterId: normalizeText(character?.id),
    characterName: normalizeText(character?.name),
    imageUrl: null,
    sourceKey: '',
    sourceRole: 'missing',
    fallbackUsed: false,
    warningCode: '',
    availableKeys: [],
  }
  if (!splits || typeof splits !== 'object') return base

  const entries = Object.entries(splits)
    .filter(([, value]) => Boolean(value))
  const availableKeys = entries.map(([key]) => key)
  if (splits.neutral) {
    return { ...base, imageUrl: splits.neutral, sourceKey: 'neutral', sourceRole: 'neutral', availableKeys }
  }

  const neutralLikeEntry = entries.find(([key, value]) => (
    value && /neutral|default|base|plain/i.test(key)
  ))
  if (neutralLikeEntry) {
    return {
      ...base,
      imageUrl: neutralLikeEntry[1],
      sourceKey: neutralLikeEntry[0],
      sourceRole: 'neutral_like',
      availableKeys,
    }
  }

  const firstEntry = entries[0]
  if (!firstEntry) return { ...base, availableKeys }
  return {
    ...base,
    imageUrl: firstEntry[1],
    sourceKey: firstEntry[0],
    sourceRole: 'non_neutral_fallback',
    fallbackUsed: true,
    warningCode: 'character_sheet_reference.neutral_missing_fallback',
    availableKeys,
  }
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
