import {
  analyzeAppearanceBoundaryText,
  sanitizeAuthorityStylingText,
} from './appearanceBoundaryPolicy.js'
import { normalizeStep3GeneratedProse } from './step3ProseCleanup.js'

function asArray(value) {
  return Array.isArray(value) ? value : []
}

function normalizeText(value = '') {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
}

function isUserManualSource(value = '') {
  const source = normalizeText(value).toLowerCase()
  return ['user_edit', 'manual_edit', 'user', 'explicit_user_edit', 'explicit_manual_override'].includes(source)
}

function manualOverrideMetaForAxis(container = {}, axis = 'biometric') {
  if (!container || typeof container !== 'object') return {}
  const axisMeta = container?.[axis]
  if (axisMeta && typeof axisMeta === 'object') return axisMeta
  return {}
}

export function hasUserProvenancedManualOverride(character = {}, axis = 'biometric') {
  if (!character || typeof character !== 'object') return false
  const metaCandidates = [
    manualOverrideMetaForAxis(character?.manualOverridesMeta, axis),
    manualOverrideMetaForAxis(character?.manualOverrideMeta, axis),
    manualOverrideMetaForAxis(character?.manualMeta, axis),
  ]
  return metaCandidates.some((meta) => (
    isUserManualSource(meta?.source)
    || meta?.userEdited === true
    || meta?.userAuthored === true
    || meta?.isUserEdit === true
  ))
}

function pickUserProvenancedManualOverrideValue(axis = 'biometric', character = {}, context = {}) {
  const sources = [
    {
      value: context?.manualOverride?.[axis],
      meta: manualOverrideMetaForAxis(context?.manualOverridesMeta || context?.manualOverrideMeta, axis),
    },
    {
      value: character?.manualOverrides?.[axis],
      meta: manualOverrideMetaForAxis(character?.manualOverridesMeta, axis),
    },
    {
      value: character?.manualOverride?.[axis],
      meta: manualOverrideMetaForAxis(character?.manualOverrideMeta || character?.manualOverridesMeta, axis),
    },
  ]
  for (const source of sources) {
    const value = normalizeText(source?.value || '')
    if (!value) continue
    if (
      isUserManualSource(source?.meta?.source)
      || source?.meta?.userEdited === true
      || source?.meta?.userAuthored === true
      || source?.meta?.isUserEdit === true
    ) {
      return value
    }
  }
  return ''
}

function splitClauses(value = '') {
  return normalizeText(value)
    .split(/[.;]\s*/g)
    .map((entry) => normalizeText(entry))
    .filter(Boolean)
}

function uniqueClauses(clauses = []) {
  const seen = new Set()
  const ordered = []
  clauses.forEach((entry) => {
    const key = normalizeText(entry).toLowerCase()
    if (!key || seen.has(key)) return
    seen.add(key)
    ordered.push(normalizeText(entry))
  })
  return ordered
}

function joinClauses(clauses = []) {
  return uniqueClauses(clauses).join('. ')
}

export function normalizeAuthoritySourceV2(value = '') {
  const source = normalizeText(value).toLowerCase()
  if (!source) return ''
  if (source === 'manual_override') return 'manual_override'
  if (source === 'author_intent') return 'author_intent'
  if (source === 'detected_state') return 'detected_state'
  if (source === 'trusted_prior') return 'trusted_prior'
  if (source === 'projected') return 'projected'
  if (source === 'legacy_derived') return 'legacy_derived'
  if (/^trusted_prior_/.test(source)) return 'trusted_prior'
  if (/^slot_derived_/.test(source) || source === 'active_variant_detail') return 'detected_state'
  if (/^author_intent_/.test(source)) return 'projected'
  if (/fallback_mvcs_detail|style-default|default/.test(source)) return 'projected'
  if (/projection|grounded_slots|trusted_prior_plus_grounded/.test(source)) return 'projected'
  if (/legacy/.test(source)) return 'legacy_derived'
  return 'detected_state'
}

function normalizeSource(value = '') {
  return normalizeAuthoritySourceV2(value)
}

function normalizeLifecycle(value = '') {
  const lifecycle = normalizeText(value).toLowerCase()
  if (['draft', 'needs_review', 'approved', 'retired'].includes(lifecycle)) return lifecycle
  return ''
}

function legacyDispositionToLifecycle(value = '') {
  const disposition = normalizeText(value).toLowerCase()
  if (disposition === 'accepted') return 'approved'
  if (disposition === 'needs_review') return 'needs_review'
  if (disposition === 'abstained') return 'draft'
  return ''
}

function lifecycleToLegacyDisposition(value = '') {
  const lifecycle = normalizeLifecycle(value)
  if (lifecycle === 'approved') return 'accepted'
  if (lifecycle === 'needs_review') return 'needs_review'
  if (lifecycle === 'retired') return 'abstained'
  return 'abstained'
}

function isATier(character = {}, context = {}) {
  const fromContext = normalizeText(context?.detailTier).toUpperCase()
  const fromCharacter = normalizeText(character?.characterSheetPrincipleState?.detailTier).toUpperCase()
  if (fromContext === 'A' || fromCharacter === 'A') return true
  return Boolean(
    context?.recurringMain
    || character?.recurringMainAuthorityState?.recurringMain
  )
}

function isKeyCharacter(character = {}, context = {}) {
  return isATier(character, context) || Boolean(context?.keyCharacter)
}

const SOURCE_PRIORITY = [
  'manual_override',
  'author_intent',
  'detected_state',
  'trusted_prior',
  'projected',
  'legacy_derived',
]

const SOURCE_WEIGHT = {
  manual_override: 60,
  author_intent: 50,
  detected_state: 40,
  trusted_prior: 35,
  projected: 20,
  legacy_derived: 10,
}

const RELATION_TEXT_RE = /\b(older sister|elder sister|older sibling|younger sister|younger sibling|sister|brother|mother|mom|father|dad|aunt|uncle)\b|\uC5B8\uB2C8|\uB204\uB098|\uC624\uBE60|\uD615|\uC5C4\uB9C8|\uC544\uBE60/i
const SUBJECTIVE_RE = /\b(pretty|beautiful|cute|handsome|attractive|good-looking|lovely)\b/i
const AGE_ONLY_RE = /^(?:a\s+)?(?:child|teen|young adult|adult|middle-aged(?: adult)?|elderly(?: adult)?)\.?$/i
const STATE_PHRASE_RE = /\b(just[\s-]*wok(?:e|en)(?:[\s-]*(?:up|from[\s-]*sleep))?|woken[\s-]*(?:up|from[\s-]*sleep)|sleepy|tired|drowsy|startled|worried|anxious|crying|tearful|angry|sad|happy|surprised|resting affect|expression|mood)\b/i
const BIOMETRIC_STYLE_CONTAMINATION_RE = /\b(hair|bun|ponytail|braid|dress|skirt|blouse|shirt|coat|cardigan|jacket|sleeveless|palette|colorway|wardrobe|outfit|silhouette)\b/i
const BIOMETRIC_AXIS_RE = /\b(face|jaw|jawline|chin|cheekbone|forehead|oval|round|angular|square|planes|eyes?|eyebrows?|brows?|nose|mouth|lips?|philtrum|wide-set|narrow-set|almond|eyelid|bridge|frame|build|proportion|stature|head-to-body|shoulder|torso|body|height|compact|slender|broad)\b/i
const AGE_TOKEN_RE = /\b(child|teen|young adult|adult|middle-aged|elderly)\b/i

const STYLING_LABEL_PREFIX_RE = /^(?:grounded|style-default|unknown|primary removable layer|primary removable layers|common default outfit state)\s*:\s*/i
const STYLING_REMOVABLE_RE = /\b(cardigan|coat|jacket|scarf|shawl|cloak|outerwear|apron|hoodie|blazer|vest|parka)\b/i
const STYLING_BASE_ANCHOR_RE = /\b(dress|skirt|shirt|blouse|trousers|pants|silhouette|a-line|tailored|fitted|midi|maxi|hair|bun|ponytail|braid)\b/i

function cleanBiometricSeamArtifacts(value = '') {
  const normalized = normalizeText(value)
  if (!normalized) return ''
  const cleaned = normalizeText(
    normalized
      .replace(/\bwith\s+(?:a|an)\s+and\b/gi, 'with')
      .replace(/\bwith\s+the\s+and\b/gi, 'with')
      .replace(/\b(?:with|and)\s+(?:a|an|the)\s*$/i, '')
      .replace(/\b(?:and|or|with)\s*$/i, '')
      .replace(/\s*,\s*,+/g, ', ')
      .replace(/\s+,/g, ',')
      .replace(/,\s*([.!?;:])/g, '$1')
      .replace(/([.!?;:])\1+/g, '$1')
      .replace(/\s{2,}/g, ' ')
      .trim()
  ).replace(/^[,;:\s]+|[,;:\s]+$/g, '').trim()

  if (!cleaned) return ''
  const lexicalCore = cleaned
    .replace(/\b(?:a|an|the|and|or|with)\b/gi, '')
    .replace(/[^a-z0-9]+/gi, '')
    .trim()
  return lexicalCore ? normalizeStep3GeneratedProse(cleaned) : ''
}

function sanitizeBiometricCandidate(value = '') {
  const clauses = splitClauses(value)
  const cleaned = clauses.map((clause) => {
    const parts = clause
      .split(',')
      .map((entry) => normalizeText(entry))
      .filter(Boolean)
    const kept = parts.filter((entry) => {
      if (BIOMETRIC_AXIS_RE.test(entry) || AGE_TOKEN_RE.test(entry)) {
        return true
      }
      return false
    }).map((entry) => {
      if (!BIOMETRIC_STYLE_CONTAMINATION_RE.test(entry)) return entry
      if (BIOMETRIC_AXIS_RE.test(entry)) {
        return normalizeText(
          entry
            .replace(/\b(?:a|an|the)?\s*(?:stable|soft|tailored)?\s*(?:dress|skirt|blouse|shirt|coat|cardigan|jacket|outfit|wardrobe|silhouette)\b/gi, '')
            .replace(/\b(?:palette|colorway)\b[^,]*/gi, '')
        )
      }
      return ''
    }).map((entry) => normalizeText(
      entry
        .replace(/\bjust[\s-]*wok(?:e|en)(?:[\s-]*(?:up|from[\s-]*sleep))?\b/gi, '')
        .replace(/\bwoken[\s-]*(?:up|from[\s-]*sleep)\b/gi, '')
        .replace(/\b(?:sleepy|tired|drowsy|startled|worried|anxious|crying|tearful|angry|sad|happy|surprised)\b/gi, '')
        .replace(/\b(?:resting affect|expression|mood)\b/gi, '')
    )).map((entry) => cleanBiometricSeamArtifacts(entry)).filter(Boolean)
    return cleanBiometricSeamArtifacts(kept.join(', '))
  }).filter((entry) => {
    if (!entry) return false
    if (BIOMETRIC_AXIS_RE.test(entry)) return true
    if (AGE_TOKEN_RE.test(entry)) return true
    return false
  })
  return normalizeStep3GeneratedProse(cleanBiometricSeamArtifacts(joinClauses(cleaned)))
}

function sanitizeStylingCandidate(value = '', context = {}) {
  const boundarySanitized = sanitizeAuthorityStylingText(value, {
    ...context,
    destination: 'authority',
  })
  const clauses = splitClauses(boundarySanitized).map((entry) => normalizeText(entry.replace(STYLING_LABEL_PREFIX_RE, '')))
  const cleaned = clauses.map((clause) => {
    const parts = clause.split(',').map((entry) => normalizeText(entry)).filter(Boolean)
    const kept = parts.filter((entry) => {
      if (!entry) return false
      if (STYLING_LABEL_PREFIX_RE.test(entry)) return false
      if (/^primary removable layer/i.test(entry)) return false
      if (/^common default outfit state/i.test(entry)) return false
      if (STYLING_REMOVABLE_RE.test(entry) && !STYLING_BASE_ANCHOR_RE.test(entry)) return false
      return true
    })
    return normalizeText(kept.join(', '))
  }).filter(Boolean)
  return normalizeStep3GeneratedProse(joinClauses(cleaned))
}

function extractBiometricAxisState(value = '') {
  const text = normalizeText(value)
  const faceStructureAxis = /\b(face|jaw|jawline|chin|cheekbone|forehead|oval|round|angular|square|planes|skull|head shape)\b/i.test(text)
  const featurePlacementAxis = /\b(eyes?|eyebrows?|brows?|nose|mouth|lips?|philtrum|wide-set|narrow-set|almond|eyelid|bridge)\b/i.test(text)
  const bodyProportionAxis = /\b(frame|build|proportion|stature|head-to-body|shoulder|torso|body|height|compact|slender|broad)\b/i.test(text)
  const ageHint = AGE_TOKEN_RE.test(text)
  return {
    faceStructureAxis,
    featurePlacementAxis,
    bodyProportionAxis,
    ageHint,
  }
}

function evaluateBiometricQuality(value = '', { tier = 'B' } = {}) {
  const text = sanitizeBiometricCandidate(value)
  const axis = extractBiometricAxisState(text)
  const axisCount = [
    axis.faceStructureAxis,
    axis.featurePlacementAxis,
    axis.bodyProportionAxis,
  ].filter(Boolean).length
  const ageOnly = Boolean(text) && (AGE_ONLY_RE.test(text) || (axis.ageHint && axisCount === 0))
  const relationLeak = RELATION_TEXT_RE.test(text)
  const subjectiveOnly = SUBJECTIVE_RE.test(text) && axisCount === 0
  const statePhraseLeak = STATE_PHRASE_RE.test(normalizeText(value))
  const stateOnly = statePhraseLeak && axisCount === 0
  const styleLeak = BIOMETRIC_STYLE_CONTAMINATION_RE.test(text)
  const genericAnchorOnly = /\bsupporting biometric anchors include\b/i.test(text)
  const unresolvedRequiredFields = [
    axis.faceStructureAxis ? '' : 'face_structure_axis',
    axis.featurePlacementAxis ? '' : 'feature_placement_axis',
    axis.bodyProportionAxis ? '' : 'body_proportion_axis',
  ].filter(Boolean)

  const minAxis = tier === 'A' ? 2 : 2
  const approved = Boolean(
    text
    && axisCount >= minAxis
    && !ageOnly
    && !relationLeak
    && !subjectiveOnly
    && !statePhraseLeak
    && !styleLeak
    && !genericAnchorOnly
  )

  let lifecycle = 'draft'
  if (approved) lifecycle = 'approved'
  else if (tier === 'A' || relationLeak || ageOnly || axisCount <= 1) lifecycle = 'needs_review'

  return {
    approved,
    lifecycle,
    unresolvedRequiredFields: approved ? [] : unresolvedRequiredFields,
    qualityScore: approved ? 4 + axisCount : axisCount,
    biometricLowInfo: !approved,
    biometricAgeOnly: ageOnly,
    roleTextInBiometric: relationLeak,
    statePhraseInBiometric: statePhraseLeak,
    styleLeakInBiometric: styleLeak,
    axisCount,
    sanitizedValue: text,
  }
}

function hasPaletteOrInvariant(text = '') {
  const normalized = normalizeText(text)
  return /\b(palette|colorway|signature|invariant|identity note|design note|core anchor|a-line|cream|ivory|white|beige|pink|rose|red|magenta|blue|navy|indigo|teal|green|olive|forest|brown|black)\b/i.test(normalized)
}

function evaluateStylingQuality(value = '', { tier = 'B', ...context } = {}) {
  const boundaryAnalysis = analyzeAppearanceBoundaryText(value, {
    ...context,
    destination: 'authority',
  })
  const boundaryIssues = asArray(boundaryAnalysis?.issues)
  const boundaryBlockAuthority = boundaryIssues.some((issue) => issue?.severity === 'block_authority')
  const text = sanitizeStylingCandidate(value, context)
  const hairAxis = /\b(hair|bun|ponytail|braid|bob|bangs|fringe|waves?|curly|straight|layered)\b/i.test(text)
  const garmentOrSilhouetteAxis = /\b(dress|skirt|shirt|blouse|trousers|pants|coat|cardigan|jacket|blazer|silhouette|a-line|tailored|fitted|loose|midi|maxi)\b/i.test(text)
  const paletteOrInvariantAxis = hasPaletteOrInvariant(text)
  const axisCount = [hairAxis, garmentOrSilhouetteAxis, paletteOrInvariantAxis].filter(Boolean).length
  const hairBareOnly = /^hair\.?$/i.test(text)
  const sleevelessOnly = /^sleeveless dress\.?$/i.test(text)
  const singleGarmentOnly = Boolean(text)
    && !hairAxis
    && !paletteOrInvariantAxis
    && /\b(dress|skirt|shirt|blouse|trousers|pants|coat|cardigan|jacket|blazer)\b/i.test(text)
    && text.split(/\s+/).filter(Boolean).length <= 3
  const removableOnly = Boolean(text)
    && STYLING_REMOVABLE_RE.test(text)
    && !hairAxis
    && !paletteOrInvariantAxis
    && !/\b(dress|silhouette|tailored|fitted|midi|maxi)\b/i.test(text)
  const unresolvedRequiredFields = [
    hairAxis ? '' : 'hair_axis',
    garmentOrSilhouetteAxis ? '' : 'garment_or_silhouette_axis',
    paletteOrInvariantAxis ? '' : (tier === 'A' ? 'palette_or_invariant_axis' : ''),
    boundaryBlockAuthority ? 'appearance_boundary_bleed' : '',
  ].filter(Boolean)

  const approved = Boolean(
    text
    && !hairBareOnly
    && !sleevelessOnly
    && !singleGarmentOnly
    && !removableOnly
    && !boundaryBlockAuthority
    && (
      tier === 'A'
        ? (hairAxis && garmentOrSilhouetteAxis && paletteOrInvariantAxis)
        : axisCount >= 2
    )
  )

  let lifecycle = 'draft'
  if (approved) lifecycle = 'approved'
  else if (tier === 'A' || hairBareOnly || sleevelessOnly || singleGarmentOnly || removableOnly || boundaryBlockAuthority) lifecycle = 'needs_review'

  return {
    approved,
    lifecycle,
    unresolvedRequiredFields: approved ? [] : unresolvedRequiredFields,
    qualityScore: approved ? 4 + axisCount : axisCount,
    stylingLowInfo: !approved,
    stylingSingleAxisOnly: axisCount <= 1,
    hairBareOnly,
    sleevelessOnly,
    singleGarmentOnly,
    removableOnly,
    boundaryBlockAuthority,
    boundaryIssues,
    boundaryIssueCodes: boundaryIssues.map((issue) => issue.code).filter(Boolean),
    axisCount,
    sanitizedValue: text,
  }
}

function projectionLifecycleCandidate(projection = {}, { keyCharacter = false } = {}) {
  const lifecycle = normalizeLifecycle(projection?.lifecycle)
  if (lifecycle) return { lifecycle, hybridLegacyPrior: false }
  const mappedLegacy = legacyDispositionToLifecycle(projection?.selectedDisposition)
  if (mappedLegacy) return { lifecycle: mappedLegacy, hybridLegacyPrior: false }
  const hasSource = Boolean(normalizeSource(projection?.selectedSource))
  const hasValue = Boolean(normalizeText(projection?.selectedValue || projection?.userFacingDetailView))
  if (hasSource && hasValue) {
    return {
      lifecycle: keyCharacter ? 'needs_review' : 'draft',
      hybridLegacyPrior: true,
    }
  }
  return { lifecycle: 'draft', hybridLegacyPrior: false }
}

function normalizePriorSource(projection = {}) {
  return normalizeSource(projection?.selectedSource)
}

function projectedOrLegacySource(source = '') {
  return source === 'projected' || source === 'legacy_derived'
}

function decideTrustedPriorApproval({
  priorProjection = {},
  selectedValue = '',
  quality = {},
  tier = 'B',
  character = {},
  context = {},
  relationLeak = false,
} = {}) {
  const source = normalizePriorSource(priorProjection)
  const { lifecycle, hybridLegacyPrior } = projectionLifecycleCandidate(priorProjection, {
    keyCharacter: isKeyCharacter(character, context),
  })
  const unresolvedRequiredFields = asArray(quality?.unresolvedRequiredFields)
  const approvedV2TrustedPrior = source === 'trusted_prior' && lifecycle === 'approved'
  const projectionDerived = Boolean(
    !approvedV2TrustedPrior
    && (
      /^approved_projection/i.test(normalizeText(character?.sheetSerializationState))
      || /grounded_slots|trusted_prior_plus_grounded/i.test(normalizeText(character?.sheetSerializationSource))
      || projectedOrLegacySource(source)
    )
  )
  const passes = (
    lifecycle === 'approved'
    && !hybridLegacyPrior
    && Boolean(selectedValue)
    && Boolean(quality?.approved)
    && !projectionDerived
    && !relationLeak
    && unresolvedRequiredFields.length === 0
  )
  if (passes) return { approved: true, lifecycle: 'approved', unresolvedRequiredFields: [] }

  const fallbackLifecycle = tier === 'A' || hybridLegacyPrior ? 'needs_review' : 'draft'
  return {
    approved: false,
    lifecycle: fallbackLifecycle,
    unresolvedRequiredFields,
  }
}

const CANDIDATE_PROVENANCE_META_KEYS = [
  'sourceBacked',
  'derivedOnly',
  'fallbackKind',
  'sourceBackedAxes',
  'provenanceState',
  'provenanceBlockedReason',
  'sourcePass',
  'sourceKind',
  'acceptedSlotDerived',
  'projectionDerived',
  'creativeDerived',
]

function candidateHasProvenanceMeta(candidate = {}) {
  if (!candidate || typeof candidate !== 'object') return false
  return CANDIDATE_PROVENANCE_META_KEYS.some((key) => Object.prototype.hasOwnProperty.call(candidate, key))
}

function normalizeCandidateEntry(candidate = {}, axis = 'biometric') {
  const selectedSource = normalizeSource(candidate?.selectedSource || candidate?.source || '')
  const rawValue = normalizeText(candidate?.selectedValue || candidate?.value || candidate?.text || '')
  const selectedValue = selectedSource === 'manual_override'
    ? rawValue
    : (axis === 'biometric'
      ? sanitizeBiometricCandidate(rawValue)
      : sanitizeStylingCandidate(rawValue))
  const fallbackKind = normalizeText(candidate?.fallbackKind || 'none').toLowerCase()
  const hasProvenanceMetadata = candidateHasProvenanceMeta(candidate)
  const sourceBackedAxes = (
    candidate?.sourceBackedAxes && typeof candidate.sourceBackedAxes === 'object'
      ? { ...candidate.sourceBackedAxes }
      : null
  )
  return {
    selectedSource,
    selectedValue,
    rawSelectedValue: rawValue,
    lifecycleHint: normalizeLifecycle(candidate?.lifecycle || candidate?.lifecycleHint || ''),
    sourceBacked: Object.prototype.hasOwnProperty.call(candidate, 'sourceBacked')
      ? candidate.sourceBacked !== false
      : null,
    derivedOnly: Boolean(candidate?.derivedOnly),
    fallbackKind: fallbackKind || 'none',
    sourceBackedAxes,
    provenanceState: normalizeText(candidate?.provenanceState || '').toLowerCase(),
    provenanceBlockedReason: normalizeText(candidate?.provenanceBlockedReason || ''),
    sourcePass: normalizeText(candidate?.sourcePass || ''),
    sourceKind: normalizeText(candidate?.sourceKind || ''),
    acceptedSlotDerived: candidate?.acceptedSlotDerived === true,
    projectionDerived: candidate?.projectionDerived === true,
    creativeDerived: candidate?.creativeDerived === true,
    hasProvenanceMetadata,
    priorProjection: candidate?.priorProjection && typeof candidate.priorProjection === 'object'
      ? candidate.priorProjection
      : null,
    note: normalizeText(candidate?.note || ''),
  }
}

function loadContextCandidates(axis = 'biometric', context = {}) {
  return asArray(context?.authorityCandidates?.[axis]).map((candidate) => normalizeCandidateEntry(candidate, axis))
}

function hasPrincipleFactEvidence(axis = 'biometric', principleState = {}) {
  if (!principleState || typeof principleState !== 'object') return false
  if (axis === 'biometric') {
    const slots = principleState?.factLayer?.biometricSlots
    if (!slots || typeof slots !== 'object') return false
    return Object.values(slots).some((value) => normalizeText(Array.isArray(value) ? value.join(', ') : value))
  }
  const anchors = principleState?.factLayer?.stylingAnchors
  if (!anchors || typeof anchors !== 'object') return false
  return Object.values(anchors).some((value) => normalizeText(value))
}

function classifyPrinciplePreferredSource(axis = 'biometric', character = {}, projection = {}) {
  const strictAuthorIntent = normalizeText(projection?.authorIntent?.source).toLowerCase() === 'author_intent'
  if (strictAuthorIntent) return 'author_intent'
  const principleState = character?.characterSheetPrincipleState && typeof character.characterSheetPrincipleState === 'object'
    ? character.characterSheetPrincipleState
    : {}
  const carriesTrustedPrior = axis === 'biometric'
    ? Boolean(principleState?.designLayer?.carriesTrustedPriorIdentity)
    : Boolean(principleState?.designLayer?.carriesTrustedPriorStyling)
  if (carriesTrustedPrior) return 'trusted_prior'
  if (hasPrincipleFactEvidence(axis, principleState)) return 'detected_state'
  return 'projected'
}

function normalizeCandidateMeta(meta = {}) {
  if (!meta || typeof meta !== 'object') return {}
  const hasProvenanceMetadata = candidateHasProvenanceMeta(meta)
  return {
    sourceBacked: Object.prototype.hasOwnProperty.call(meta, 'sourceBacked')
      ? meta.sourceBacked !== false
      : null,
    derivedOnly: Boolean(meta.derivedOnly),
    fallbackKind: normalizeText(meta.fallbackKind || 'none').toLowerCase() || 'none',
    sourceBackedAxes: meta.sourceBackedAxes && typeof meta.sourceBackedAxes === 'object'
      ? { ...meta.sourceBackedAxes }
      : null,
    provenanceState: normalizeText(meta.provenanceState || '').toLowerCase(),
    provenanceBlockedReason: normalizeText(meta.provenanceBlockedReason || ''),
    sourcePass: normalizeText(meta.sourcePass || ''),
    sourceKind: normalizeText(meta.sourceKind || ''),
    acceptedSlotDerived: meta.acceptedSlotDerived === true,
    projectionDerived: meta.projectionDerived === true,
    creativeDerived: meta.creativeDerived === true,
    hasProvenanceMetadata,
  }
}

function buildProvenanceUnknownMeta(reason = 'missing_flat_field_provenance') {
  return {
    sourceBacked: false,
    derivedOnly: false,
    fallbackKind: 'none',
    sourceBackedAxes: null,
    provenanceState: 'unknown',
    provenanceBlockedReason: reason,
    sourcePass: '',
    sourceKind: '',
    acceptedSlotDerived: false,
    projectionDerived: false,
    creativeDerived: false,
    hasProvenanceMetadata: true,
  }
}

function inferBiometricDetectedMeta(character = {}) {
  const explicit = normalizeCandidateMeta(character?.biometricAuthorityCandidateMeta)
  if (character?.biometricAuthorityCandidateMeta) {
    return explicit.hasProvenanceMetadata ? explicit : buildProvenanceUnknownMeta()
  }
  const slotStates = character?.biometricSlotStates && typeof character.biometricSlotStates === 'object'
    ? character.biometricSlotStates
    : {}
  const sourceBackedAxes = {
    faceStructureAxis: slotStates.faceStructureHintEn?.selectedSource === 'owned_evidence',
    featurePlacementAxis: Boolean(
      slotStates.eyeConstructionHintEn?.selectedSource === 'owned_evidence'
      || slotStates.browHintEn?.selectedSource === 'owned_evidence'
      || slotStates.noseMouthHintEn?.selectedSource === 'owned_evidence'
    ),
    bodyProportionAxis: slotStates.bodyFrameHintEn?.selectedSource === 'owned_evidence',
  }
  const backedAxisCount = Object.values(sourceBackedAxes).filter(Boolean).length
  const derivedOnly = Boolean(character?.biometricProseDerivedOnly && backedAxisCount < 2)
  if (backedAxisCount === 0 && !derivedOnly) return buildProvenanceUnknownMeta()
  return {
    sourceBacked: !derivedOnly,
    derivedOnly,
    fallbackKind: derivedOnly
      ? (character?.biometricProseFallbackUsed ? 'scaffold' : 'display_fallback')
      : 'none',
    sourceBackedAxes: backedAxisCount > 0 ? sourceBackedAxes : null,
    provenanceState: derivedOnly ? 'derived_only' : 'source_backed',
    provenanceBlockedReason: derivedOnly ? 'fallback_or_scaffold_not_authority' : '',
    sourcePass: 'pass_1a_character_evidence',
    sourceKind: 'slot_derived_evidence',
    acceptedSlotDerived: false,
    projectionDerived: false,
    creativeDerived: false,
    hasProvenanceMetadata: true,
  }
}

function inferStylingDetectedMeta(character = {}) {
  const explicit = normalizeCandidateMeta(character?.stylingAuthorityCandidateMeta)
  if (character?.stylingAuthorityCandidateMeta) {
    return explicit.hasProvenanceMetadata ? explicit : buildProvenanceUnknownMeta()
  }
  return buildProvenanceUnknownMeta()
}

function deriveRecordCandidates(axis = 'biometric', character = {}, context = {}, projection = {}) {
  const manualOverrideValue = normalizeText(
    pickUserProvenancedManualOverrideValue(axis, character, context)
  )
  const projectionSelectedSource = normalizePriorSource(projection)
  const projectionSelectedValueRaw = normalizeText(projection?.selectedValue || projection?.userFacingDetailView || '')
  const projectionSelectedValue = axis === 'biometric'
    ? sanitizeBiometricCandidate(projectionSelectedValueRaw)
    : projectionSelectedValueRaw

  const manualValue = normalizeText(manualOverrideValue)

  const authorIntentValueRaw = normalizeText(
    axis === 'biometric'
      ? (projection?.authorIntent?.biometricSummary || '')
      : (projection?.authorIntent?.baseAppearanceHeadline || '')
  )
  const authorIntentSource = normalizeText(projection?.authorIntent?.source).toLowerCase()
  const authorIntentValue = (
    authorIntentSource === 'author_intent'
      ? (axis === 'biometric' ? sanitizeBiometricCandidate(authorIntentValueRaw) : authorIntentValueRaw)
      : ''
  )

  const detectedValue = axis === 'biometric'
    ? sanitizeBiometricCandidate(character?.biometric_description_en || '')
    : normalizeText(character?.base_styling_core_en || character?.styling_description_en || '')

  const trustedPriorValue = (
    projectionSelectedSource === 'trusted_prior'
      ? projectionSelectedValue
      : ''
  )

  const projectedValue = (
    projectionSelectedSource === 'projected'
      ? projectionSelectedValue
      : ''
  )

  const legacyDerivedValue = (
    projectionSelectedSource === 'legacy_derived'
      ? projectionSelectedValue
      : (axis === 'biometric'
        ? sanitizeBiometricCandidate(character?.sheet_biometric_description_en || '')
        : normalizeText(character?.sheet_base_styling_en || ''))
  )

  const principleState = character?.characterSheetPrincipleState && typeof character.characterSheetPrincipleState === 'object'
    ? character.characterSheetPrincipleState
    : {}
  const preferredValueRaw = normalizeText(
    axis === 'biometric'
      ? (principleState?.userFacing?.preferredBiometricSummary || '')
      : (principleState?.userFacing?.preferredStylingBase || '')
  )
  const preferredValue = axis === 'biometric'
    ? sanitizeBiometricCandidate(preferredValueRaw)
    : preferredValueRaw
  const preferredSource = preferredValue
    ? classifyPrinciplePreferredSource(axis, character, projection)
    : ''
  const preferredLifecycle = preferredSource === 'projected'
    ? (isATier(character, context) ? 'needs_review' : 'draft')
    : ''

  return [
    { selectedSource: 'manual_override', selectedValue: manualValue },
    { selectedSource: 'author_intent', selectedValue: authorIntentValue },
    {
      selectedSource: 'detected_state',
      selectedValue: detectedValue,
      ...(axis === 'biometric' ? inferBiometricDetectedMeta(character) : inferStylingDetectedMeta(character)),
    },
    { selectedSource: 'trusted_prior', selectedValue: trustedPriorValue, priorProjection: projection },
    { selectedSource: 'projected', selectedValue: projectedValue },
    { selectedSource: 'legacy_derived', selectedValue: legacyDerivedValue },
    {
      selectedSource: preferredSource,
      selectedValue: preferredValue,
      lifecycleHint: preferredLifecycle,
      note: 'principle_preferred',
      ...(preferredSource === 'detected_state'
        ? (axis === 'biometric' ? inferBiometricDetectedMeta(character) : inferStylingDetectedMeta(character))
        : {}),
      ...(preferredSource === 'projected'
        ? { sourceBacked: false, derivedOnly: true, fallbackKind: 'principle_reconstruction' }
        : {}),
    },
  ].map((candidate) => normalizeCandidateEntry(candidate, axis))
}

function candidateRank(candidate = {}, quality = {}) {
  return (SOURCE_WEIGHT[candidate.selectedSource] || 0)
    + (Number.isFinite(quality?.qualityScore) ? quality.qualityScore : 0)
    + (normalizeText(candidate?.selectedValue).length / 1000)
}

function hasFallbackDerivedAuthorityRisk(candidate = {}) {
  return Boolean(
    candidate?.sourceBacked === false
    || candidate?.derivedOnly
    || (candidate?.fallbackKind && candidate.fallbackKind !== 'none')
    || candidate?.projectionDerived
    || candidate?.creativeDerived
  )
}

function hasAcceptedSlotDerivedAuthority(candidate = {}) {
  return Boolean(
    candidate?.acceptedSlotDerived === true
    && candidate?.sourcePass === 'pass_2_character_synthesis'
    && candidate?.sourceKind === 'grounded_synthesis'
    && candidate?.projectionDerived !== true
    && candidate?.creativeDerived !== true
    && candidate?.sourceBackedAxes
    && typeof candidate.sourceBackedAxes === 'object'
  )
}

function countTrueAxes(axes = {}, keys = []) {
  if (!axes || typeof axes !== 'object') return null
  return keys.filter((key) => Boolean(axes[key])).length
}

function applyCandidateProvenanceGate(axis = 'biometric', candidate = {}, quality = {}, { tier = 'B' } = {}) {
  const blockedFields = []
  const source = normalizeSource(candidate?.selectedSource || '')
  const selectedValue = normalizeText(candidate?.selectedValue || '')
  if (source === 'manual_override' && selectedValue) {
    return {
      ...quality,
      approved: true,
      lifecycle: 'approved',
      unresolvedRequiredFields: [],
      qualityScore: Math.max(Number.isFinite(quality?.qualityScore) ? quality.qualityScore : 0, 6),
      manualOverrideApproved: true,
    }
  }
  const acceptedSlotDerived = hasAcceptedSlotDerivedAuthority(candidate)
  const hasSourceBackedAxes = Boolean(
    candidate?.sourceBackedAxes
    && typeof candidate.sourceBackedAxes === 'object'
  )
  const provenanceUnknown = (
    source === 'detected_state'
    && !acceptedSlotDerived
    && (
      candidate?.provenanceState === 'unknown'
      || Boolean(candidate?.provenanceBlockedReason)
      || !candidate?.hasProvenanceMetadata
    )
  )
  if (provenanceUnknown) {
    blockedFields.push(candidate?.provenanceBlockedReason || 'provenance_unknown')
  }
  if (
    source === 'detected_state'
    && !acceptedSlotDerived
    && normalizeText(candidate?.sourcePass) === 'pass_2r_biometric_recovery'
  ) {
    blockedFields.push('pass_2r_recovery_review_only')
  }
  const nonAuthoritativeFallback = source === 'detected_state' && hasFallbackDerivedAuthorityRisk(candidate)
  if (nonAuthoritativeFallback) blockedFields.push('source_backed_evidence_required')

  if (
    source === 'detected_state'
    && !hasSourceBackedAxes
    && (
      candidate?.acceptedSlotDerived === true
      || candidate?.sourceBacked === true
      || candidate?.provenanceState === 'source_backed'
    )
  ) {
    blockedFields.push('source_backed_axes_required')
  }

  if (source === 'detected_state' && hasSourceBackedAxes) {
    if (axis === 'biometric') {
      const backedAxisCount = countTrueAxes(candidate.sourceBackedAxes, [
        'faceStructureAxis',
        'featurePlacementAxis',
        'bodyProportionAxis',
      ])
      const requiredAxisCount = tier === 'A' ? 2 : 2
      if (backedAxisCount !== null && backedAxisCount < requiredAxisCount) {
        blockedFields.push('source_backed_biometric_axes_required')
      }
    } else {
      const missingStylingAxes = [
        candidate.sourceBackedAxes.hairAxis ? '' : 'source_backed_hair_axis',
        candidate.sourceBackedAxes.garmentOrSilhouetteAxis ? '' : 'source_backed_garment_or_silhouette_axis',
        tier === 'A' && !candidate.sourceBackedAxes.paletteOrInvariantAxis
          ? 'source_backed_palette_or_invariant_axis'
          : '',
      ].filter(Boolean)
      blockedFields.push(...missingStylingAxes)
    }
  }

  if (blockedFields.length === 0) return quality
  const unresolvedRequiredFields = Array.from(new Set([
    ...asArray(quality?.unresolvedRequiredFields),
    ...blockedFields,
  ]))
  return {
    ...quality,
    approved: false,
    lifecycle: tier === 'A' ? 'needs_review' : 'draft',
    unresolvedRequiredFields,
    qualityScore: Math.min(Number.isFinite(quality?.qualityScore) ? quality.qualityScore : 0, 2),
    sourceBackedEvidenceMissing: true,
    provenanceBlocked: true,
    fallbackKind: candidate?.fallbackKind || 'none',
  }
}

function reviewCandidateRank(axis = 'biometric', candidate = {}, quality = {}) {
  const source = normalizeSource(candidate?.selectedSource || '')
  const axisCount = Number.isFinite(quality?.axisCount) ? quality.axisCount : 0
  let score = axisCount * 100
    + (Number.isFinite(quality?.qualityScore) ? quality.qualityScore : 0)
    + (normalizeText(candidate?.selectedValue).length / 1000)

  if (axis === 'biometric') {
    if (quality?.statePhraseInBiometric) score -= 120
    if (quality?.roleTextInBiometric) score -= 100
    if (quality?.biometricAgeOnly) score -= 90
    if (quality?.styleLeakInBiometric) score -= 90
  } else {
    if (quality?.hairBareOnly) score -= 90
    if (quality?.sleevelessOnly) score -= 90
    if (quality?.singleGarmentOnly) score -= 80
    if (quality?.removableOnly) score -= 80
    if (quality?.stylingSingleAxisOnly) score -= 70
  }

  if (source === 'projected') score -= 5
  if (source === 'legacy_derived') score -= 30
  return score
}

function pickMoreUsefulCandidate(left = {}, right = {}, leftQuality = {}, rightQuality = {}) {
  const leftRank = candidateRank(left, leftQuality)
  const rightRank = candidateRank(right, rightQuality)
  return rightRank > leftRank ? right : left
}

function normalizeComparableValue(value = '') {
  return normalizeText(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

function valuesConflict(left = '', right = '') {
  const normalizedLeft = normalizeComparableValue(left)
  const normalizedRight = normalizeComparableValue(right)
  if (!normalizedLeft || !normalizedRight) return false
  return normalizedLeft !== normalizedRight
}

function mergeRunFlags(biometricDecision = {}, stylingDecision = {}) {
  return {
    sourceLabelMismatch: Boolean(
      biometricDecision?.sourceLabelMismatch
      || stylingDecision?.sourceLabelMismatch
    ),
    selectedAuthorityRejected: Boolean(
      biometricDecision?.lifecycle !== 'approved'
      || stylingDecision?.lifecycle !== 'approved'
    ),
    requiresReview: Boolean(
      biometricDecision?.lifecycle === 'needs_review'
      || stylingDecision?.lifecycle === 'needs_review'
    ),
    unresolvedRequiredFields: Array.from(new Set([
      ...asArray(biometricDecision?.unresolvedRequiredFields),
      ...asArray(stylingDecision?.unresolvedRequiredFields),
    ])),
  }
}

function mergeLifecycle(baseLifecycle = '', hintLifecycle = '') {
  const order = { draft: 1, needs_review: 2, approved: 3, retired: 4 }
  const base = normalizeLifecycle(baseLifecycle) || 'draft'
  const hint = normalizeLifecycle(hintLifecycle)
  if (!hint) return base
  return (order[hint] || 0) > (order[base] || 0) ? hint : base
}

function classifyValueState(decision = {}) {
  if (decision?.lifecycle === 'approved' && decision?.selectedValue) return 'known'
  if (decision?.reviewDisplay && asArray(decision?.unresolvedRequiredFields).length > 0) return 'unresolved'
  if (decision?.reviewDisplay) return 'candidate'
  return 'unknown'
}

function decideAxisAuthority({
  axis = 'biometric',
  character = {},
  context = {},
  evaluator = () => ({ approved: false, lifecycle: 'draft', unresolvedRequiredFields: [] }),
} = {}) {
  const projection = axis === 'biometric'
    ? (character?.characterSheetBiometricProjection && typeof character.characterSheetBiometricProjection === 'object'
      ? character.characterSheetBiometricProjection
      : {})
    : (character?.characterSheetVariantProjection && typeof character.characterSheetVariantProjection === 'object'
      ? character.characterSheetVariantProjection
      : {})

  const tier = isATier(character, context) ? 'A' : 'B'
  const allCandidates = [
    ...deriveRecordCandidates(axis, character, context, projection),
    ...loadContextCandidates(axis, context),
  ].filter((candidate) => candidate?.selectedSource)

  const bySource = new Map()
  const qualityBySource = new Map()

  allCandidates.forEach((candidate) => {
    if (!candidate.selectedSource) return
    const quality = applyCandidateProvenanceGate(
      axis,
      candidate,
      evaluator(candidate.rawSelectedValue || candidate.selectedValue, { tier, candidate }),
      { tier }
    )
    const current = bySource.get(candidate.selectedSource)
    const currentQuality = qualityBySource.get(candidate.selectedSource)
      || applyCandidateProvenanceGate(
        axis,
        current,
        evaluator(current?.rawSelectedValue || current?.selectedValue || '', { tier, candidate: current }),
        { tier }
      )
    if (!current) {
      bySource.set(candidate.selectedSource, candidate)
      qualityBySource.set(candidate.selectedSource, quality)
      return
    }
    const preferred = pickMoreUsefulCandidate(current, candidate, currentQuality, quality)
    const preferredQuality = preferred === candidate ? quality : currentQuality
    bySource.set(candidate.selectedSource, preferred)
    qualityBySource.set(candidate.selectedSource, preferredQuality)
  })

  const manualSelectedValue = normalizeText(bySource.get('manual_override')?.selectedValue || '')
  const authorIntentSelectedValue = normalizeText(bySource.get('author_intent')?.selectedValue || '')
  const detectedStateSelectedValue = normalizeText(bySource.get('detected_state')?.selectedValue || '')
  const authorDetectedConflict = valuesConflict(authorIntentSelectedValue, detectedStateSelectedValue)
  const conflictWithoutManualOverride = authorDetectedConflict && !manualSelectedValue

  const trustedPriorEntry = bySource.get('trusted_prior') || { selectedSource: 'trusted_prior', selectedValue: '' }
  const trustedPriorQuality = qualityBySource.get('trusted_prior') || evaluator('', { tier })
  const relationLeak = Boolean(trustedPriorQuality?.roleTextInBiometric)
  const trustedPriorGate = decideTrustedPriorApproval({
    priorProjection: trustedPriorEntry?.priorProjection || projection,
    selectedValue: trustedPriorEntry?.selectedValue || '',
    quality: trustedPriorQuality,
    tier,
    character,
    context,
    relationLeak,
  })

  const approvedCandidate = SOURCE_PRIORITY
    .map((source) => ({ source, candidate: bySource.get(source), quality: qualityBySource.get(source) }))
    .find(({ source, candidate, quality }) => {
      if (!candidate || !candidate.selectedValue) return false
      if (!quality?.approved) return false
      if (conflictWithoutManualOverride && source !== 'manual_override') return false
      if (projectedOrLegacySource(source)) return false
      if (source === 'trusted_prior') return Boolean(trustedPriorGate.approved)
      return true
    })

  if (approvedCandidate) {
    const source = approvedCandidate.source
    const selectedValue = normalizeText(approvedCandidate.candidate.selectedValue)
    const quality = approvedCandidate.quality || evaluator(selectedValue, { tier })
    return {
      lifecycle: 'approved',
      selectedSource: source,
      selectedValue,
      userFacingDetailView: selectedValue,
      reviewDisplay: selectedValue,
      canonicalInternalView: selectedValue,
      legacyDerivedView: selectedValue,
      selectedDispositionLegacy: lifecycleToLegacyDisposition('approved'),
      selectedDisposition: lifecycleToLegacyDisposition('approved'),
      unresolvedRequiredFields: [],
      requiresReview: false,
      qualityScore: Number.isFinite(quality?.qualityScore) ? quality.qualityScore : 0,
      sourceLabelMismatch: false,
      authorDetectedConflict,
      conflictFlags: {
        author_intent_vs_detected_state: authorDetectedConflict,
      },
      authorIntent: axis === 'biometric'
        ? {
          biometricSummary: authorIntentSelectedValue,
          source: authorIntentSelectedValue ? 'author_intent' : '',
        }
        : {
          baseAppearanceHeadline: authorIntentSelectedValue,
          source: authorIntentSelectedValue ? 'author_intent' : '',
        },
      detectedState: axis === 'biometric'
        ? { biometricSummary: detectedStateSelectedValue }
        : { stylingSummary: detectedStateSelectedValue },
      projectedState: {
        selectedSource: normalizeText(bySource.get('projected')?.selectedSource || bySource.get('legacy_derived')?.selectedSource || ''),
        selectedValue: normalizeText(bySource.get('projected')?.selectedValue || bySource.get('legacy_derived')?.selectedValue || ''),
      },
      canonicalState: {
        selectedSource: source,
        selectedValue,
      },
      ...(axis === 'biometric'
        ? {
          biometricLowInfo: false,
          biometricAgeOnly: false,
          roleTextInBiometric: false,
        }
        : {
          stylingLowInfo: false,
          stylingSingleAxisOnly: false,
        }),
    }
  }

  const reviewCandidate = SOURCE_PRIORITY
    .map((source) => ({ source, candidate: bySource.get(source), quality: qualityBySource.get(source) }))
    .filter(({ candidate }) => normalizeText(candidate?.selectedValue))
    .sort((left, right) => reviewCandidateRank(axis, right.candidate, right.quality) - reviewCandidateRank(axis, left.candidate, left.quality))[0]

  const fallbackCandidate = reviewCandidate?.candidate || { selectedSource: 'detected_state', selectedValue: '' }
  const fallbackSource = fallbackCandidate.selectedSource || 'detected_state'
  const fallbackQuality = reviewCandidate?.quality || evaluator(fallbackCandidate.selectedValue, { tier })
  let lifecycle = fallbackSource === 'trusted_prior'
    ? trustedPriorGate.lifecycle
    : (
      projectedOrLegacySource(fallbackSource)
        ? (tier === 'A' ? 'needs_review' : 'draft')
        : (fallbackQuality?.lifecycle || (tier === 'A' ? 'needs_review' : 'draft'))
    )
  if (conflictWithoutManualOverride) lifecycle = 'needs_review'
  lifecycle = mergeLifecycle(lifecycle, fallbackCandidate?.lifecycleHint)
  lifecycle = normalizeLifecycle(lifecycle) || (tier === 'A' ? 'needs_review' : 'draft')
  if (lifecycle === 'approved') lifecycle = 'needs_review'

  const unresolvedRequiredFields = Array.from(new Set([
    ...asArray(
    fallbackSource === 'trusted_prior'
      ? trustedPriorGate.unresolvedRequiredFields
      : fallbackQuality.unresolvedRequiredFields
    ),
    conflictWithoutManualOverride ? 'author_intent_detected_state_conflict' : '',
  ].filter(Boolean)))
  const reviewDisplay = normalizeStep3GeneratedProse(fallbackCandidate.selectedValue)
  return {
    lifecycle,
    selectedSource: fallbackSource,
    selectedValue: '',
    userFacingDetailView: '',
    reviewDisplay,
    canonicalInternalView: reviewDisplay,
    legacyDerivedView: '',
    selectedDispositionLegacy: lifecycleToLegacyDisposition(lifecycle),
    selectedDisposition: lifecycleToLegacyDisposition(lifecycle),
    unresolvedRequiredFields,
    requiresReview: lifecycle === 'needs_review',
    qualityScore: Number.isFinite(fallbackQuality?.qualityScore) ? fallbackQuality.qualityScore : 0,
    sourceLabelMismatch: false,
    authorDetectedConflict,
    conflictFlags: {
      author_intent_vs_detected_state: authorDetectedConflict,
    },
    authorIntent: axis === 'biometric'
      ? {
        biometricSummary: authorIntentSelectedValue,
        source: authorIntentSelectedValue ? 'author_intent' : '',
      }
      : {
        baseAppearanceHeadline: authorIntentSelectedValue,
        source: authorIntentSelectedValue ? 'author_intent' : '',
      },
    detectedState: axis === 'biometric'
      ? { biometricSummary: detectedStateSelectedValue }
      : { stylingSummary: detectedStateSelectedValue },
    projectedState: {
      selectedSource: normalizeText(bySource.get('projected')?.selectedSource || bySource.get('legacy_derived')?.selectedSource || ''),
      selectedValue: normalizeText(bySource.get('projected')?.selectedValue || bySource.get('legacy_derived')?.selectedValue || ''),
    },
    canonicalState: {
      selectedSource: fallbackSource,
      selectedValue: reviewDisplay,
    },
    ...(axis === 'biometric'
      ? {
        biometricLowInfo: true,
        biometricAgeOnly: Boolean(fallbackQuality?.biometricAgeOnly),
        roleTextInBiometric: Boolean(fallbackQuality?.roleTextInBiometric),
      }
      : {
        stylingLowInfo: true,
        stylingSingleAxisOnly: Boolean(fallbackQuality?.stylingSingleAxisOnly),
        boundaryBlockAuthority: Boolean(fallbackQuality?.boundaryBlockAuthority),
        boundaryIssues: asArray(fallbackQuality?.boundaryIssues),
        boundaryIssueCodes: asArray(fallbackQuality?.boundaryIssueCodes),
      }),
  }
}

export function decideBiometricAuthority(character = {}, context = {}) {
  return decideAxisAuthority({
    axis: 'biometric',
    character,
    context,
    evaluator: (value, { tier } = {}) => evaluateBiometricQuality(value, { tier }),
  })
}

export function decideStylingAuthority(character = {}, context = {}) {
  return decideAxisAuthority({
    axis: 'styling',
    character,
    context,
    evaluator: (value, { tier } = {}) => evaluateStylingQuality(value, { tier }),
  })
}

export function materializeCharacterSheetAuthority(character = {}, context = {}) {
  const biometricDecision = decideBiometricAuthority(character, context)
  const stylingDecision = decideStylingAuthority(character, context)
  const biometricApproved = biometricDecision.lifecycle === 'approved'
  const stylingApproved = stylingDecision.lifecycle === 'approved'
  const display = {
    biometric: biometricApproved ? normalizeText(biometricDecision.selectedValue) : '',
    styling: stylingApproved ? normalizeText(stylingDecision.selectedValue) : '',
  }
  const approvedPrompt = {
    biometric: display.biometric,
    styling: display.styling,
  }
  const legacyFields = {
    biometric_description_en: display.biometric,
    sheet_biometric_description_en: display.biometric,
    sheet_biometric_summary_en: display.biometric,
    sheet_identity_summary_en: display.biometric,
    base_styling_core_en: display.styling,
    styling_description_en: '',
    sheet_base_styling_en: '',
    sheet_styling_summary_en: '',
  }
  const runFlags = mergeRunFlags(biometricDecision, stylingDecision)
  const aggregateLifecycle = (
    biometricDecision.lifecycle === 'approved' && stylingDecision.lifecycle === 'approved'
      ? 'approved'
      : (runFlags.requiresReview ? 'needs_review' : 'draft')
  )
  const diagnostics = {
    lifecycle: aggregateLifecycle,
    selectedSource: {
      biometric: biometricDecision.selectedSource || '',
      styling: stylingDecision.selectedSource || '',
    },
    unresolvedRequiredFields: runFlags.unresolvedRequiredFields,
    requiresReview: runFlags.requiresReview,
    selectedDispositionLegacy: {
      biometric: biometricDecision.selectedDispositionLegacy || lifecycleToLegacyDisposition(biometricDecision.lifecycle),
      styling: stylingDecision.selectedDispositionLegacy || lifecycleToLegacyDisposition(stylingDecision.lifecycle),
      aggregate: lifecycleToLegacyDisposition(aggregateLifecycle),
    },
    reviewDisplay: {
      biometric: biometricDecision.lifecycle === 'approved' ? '' : normalizeStep3GeneratedProse(biometricDecision.reviewDisplay || biometricDecision.canonicalInternalView || ''),
      styling: stylingDecision.lifecycle === 'approved' ? '' : normalizeStep3GeneratedProse(stylingDecision.reviewDisplay || stylingDecision.canonicalInternalView || ''),
    },
    candidateDisplay: {
      biometric: normalizeStep3GeneratedProse(biometricDecision.reviewDisplay || biometricDecision.canonicalInternalView || ''),
      styling: normalizeStep3GeneratedProse(stylingDecision.reviewDisplay || stylingDecision.canonicalInternalView || ''),
    },
    valueState: {
      biometric: classifyValueState(biometricDecision),
      styling: classifyValueState(stylingDecision),
    },
    conflictFlags: {
      biometric: Boolean(biometricDecision?.authorDetectedConflict),
      styling: Boolean(stylingDecision?.authorDetectedConflict),
      aggregate: Boolean(
        biometricDecision?.authorDetectedConflict
        || stylingDecision?.authorDetectedConflict
      ),
    },
    sourceChannels: {
      biometric: {
        authorIntent: normalizeText(biometricDecision?.authorIntent?.biometricSummary || ''),
        detectedState: normalizeText(biometricDecision?.detectedState?.biometricSummary || ''),
      },
      styling: {
        authorIntent: normalizeText(stylingDecision?.authorIntent?.baseAppearanceHeadline || ''),
        detectedState: normalizeText(stylingDecision?.detectedState?.stylingSummary || ''),
      },
    },
  }

  return {
    biometricDecision,
    stylingDecision,
    display,
    approvedPrompt,
    legacyFields,
    diagnostics,
    runFlags,
  }
}
