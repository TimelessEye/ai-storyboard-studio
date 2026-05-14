import { buildCreativeBoundaryDiagnostics } from './appearanceBoundaryPolicy.js'
import { normalizeStep3ReviewDisplayProse } from './step3ProseCleanup.js'

const CREATIVE_DRAFTS_SCHEMA_VERSION = 'creative_drafts_v1'
const CREATIVE_DRAFT_SLOTS = ['biometric', 'styling', 'fullCharacter']
export const CREATIVE_STYLING_LANE_PASS_ID = 'pass_2c_creative_styling_generation'
const CREATIVE_STYLING_UNKNOWN_SLOT_AXES = [
  'hair_axis',
  'garment_silhouette_axis',
  'palette_family',
  'invariant_design_notes',
  'removable_layer_notes',
  'variant_notes',
]
const CREATIVE_STYLING_GENERATION_ALLOWED_KINDS = new Set([
  'concept_draft',
  'design_default_candidate',
  'style_default_candidate',
  'contrastive_design_candidate',
  'weak_hint_candidate',
])
const ALLOWED_AUTHORITY_LEVELS = ['non_canonical', 'promoted_snapshot']
const REQUIRED_PROHIBITED_USAGE = [
  'authority_input',
  'approved_prompt',
  'legacy_field_derivation',
  'production_prompt',
]

const CANDIDATE_STATUS_WEIGHT = {
  promoted: 5,
  review_only: 4,
  draft: 3,
  retired: 1,
}

const STRENGTH_WEIGHT = {
  strong: 4,
  medium: 3,
  weak: 2,
  trace: 1,
}

const DETAIL_LEVEL_WEIGHT = {
  rich: 4,
  medium: 3,
  low: 2,
  trace: 1,
}

const RELATION_HINT_RE = /\b(older sister|elder sister|older sibling|younger sister|younger sibling|sister|brother|mother|mom|father|dad|aunt|uncle)\b|\uC5B8\uB2C8|\uB204\uB098|\uC624\uBE60|\uD615|\uC5C4\uB9C8|\uC544\uBE60/i
const WEAK_STYLING_RE = /^(?:hair|sleeveless dress|a sleeveless dress|dress|coat|cardigan)\.?$/i
const GENERIC_UNOBSERVED_RE = /\b(unobserved|unknown|unspecified)\b/i
const PLACEHOLDER_ONLY_RE = /^(?:(?:styling|biometric)\s+)?(?:is\s+)?(?:unobserved|unknown|unspecified|none|n\/a)\.?$/i
const HAIR_ONLY_RE = /^(?:a|an|the)?\s*(?:\w+\s+){0,2}hair(?:\s+(?:style|shape|look))?\.?$/i
const SINGLE_GARMENT_ONLY_RE = /^(?:a|an|the)?\s*(?:\w+\s+){0,2}(dress|coat|cardigan|jacket|blouse|shirt|skirt|uniform|outfit)\.?$/i
const SLEEVELESS_DRESS_ONLY_RE = /^(?:a|an|the)?\s*sleeveless\s+dress\.?$/i
const STATE_PHRASE_ONLY_RE = /^(?:a|an|the)?\s*(?:sleepy|tired|drowsy|weary|nervous|anxious|calm|serene|angry|sad|happy|worried|just[\s-]+woken[\s-]+up)(?:\s+(?:face|look|expression|mood|state))?\.?$/i
const GENERIC_ADJECTIVE_ONLY_RE = /^(?:a|an|the)?\s*(?:pretty|handsome|cute|nice|simple|plain|beautiful|attractive|strong|soft|gentle|clean)(?:\s+(?:look|appearance|style|outfit|face))?\.?$/i

const FACE_FAMILY_RE = /\b(round(?:ed)?|oval|heart-shaped|angular|square|long)\b/i
const EYE_FAMILY_RE = /\b(almond|round eyes?|wide-set eyes?|close-set eyes?|hooded eyes?|monolid|double eyelid)\b/i
const BODY_FAMILY_RE = /\b(compact|slender|delicate|broad|tall|short|stocky|lean|head-to-body proportions?)\b/i
const DOMINANT_SHAPE_FAMILY_RE = /\b(soft|angular|tailored|flowing|sharp|minimal)\b/i
const SILHOUETTE_FAMILY_RE = /\b(a-line|silhouette|dress|coat|cardigan|tailored|oversized|fitted)\b/i
const PALETTE_FAMILY_RE = /\b(blue-family|red-family|green-family|earth-tone|neutral|pastel|monochrome|cream|ivory|pink|navy|black|white|beige)\b/i

function asArray(value) {
  return Array.isArray(value) ? value : []
}

function truncateCreativeContextText(value = '', maxChars = 140) {
  const text = normalizeText(value)
  if (!text) return ''
  if (!Number.isInteger(maxChars) || maxChars < 8) return text
  if (text.length <= maxChars) return text
  return `${text.slice(0, maxChars - 3).trim()}...`
}

function capCreativeContextTexts(values = [], maxItems = 4, maxChars = 140) {
  return uniq(
    asArray(values)
      .map((entry) => truncateCreativeContextText(entry, maxChars))
      .filter(Boolean)
  ).slice(0, maxItems)
}

function normalizeText(value = '') {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
}

function normalizeNameToken(value = '') {
  return normalizeText(value).toLowerCase()
}

function uniq(values = []) {
  return Array.from(new Set(asArray(values).filter(Boolean)))
}

function escapeRegExp(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function cleanArticlePrefix(value = '') {
  return normalizeText(value).replace(/^(?:a|an|the)\s+/i, '').trim()
}

function removableLayerBoundaryPhrases(character = {}, step3Context = {}) {
  const rawPhrases = [
    ...asArray(character?.removable_layers).map((layer) => layer?.description_en || layer?.description || layer?.layer_id || ''),
    ...asArray(step3Context?.characterEvidence?.removableLayerCandidates).map((candidate) => (
      candidate?.description_en || candidate?.description || candidate?.layer_id || ''
    )),
  ]
  return uniq(rawPhrases.flatMap((entry) => {
    const raw = cleanArticlePrefix(entry).replace(/[_-]+/g, ' ')
    const words = normalizeText(raw).split(/\s+/).filter(Boolean)
    const suffixes = words.length > 2
      ? words.slice(1, -1).map((_, index) => words.slice(index + 1).join(' ')).filter((value) => value.split(/\s+/).length >= 2)
      : []
    return [raw, ...suffixes].map((value) => cleanArticlePrefix(value)).filter(Boolean)
  })).sort((left, right) => right.length - left.length)
}

function stripRemovableLayerFromBaseHint(value = '', removablePhrases = []) {
  let text = normalizeText(value)
  if (!text) return ''
  let changed = false
  asArray(removablePhrases).forEach((phrase) => {
    const escapedPhrase = escapeRegExp(phrase)
    const before = text
    text = text
      .replace(new RegExp(`\\s*(?:,?\\s*(?:and|with|plus|over)\\s+)?(?:a\\s+|an\\s+|the\\s+)?${escapedPhrase}\\b`, 'gi'), '')
      .replace(/\s{2,}/g, ' ')
      .trim()
    if (text !== before) changed = true
  })
  if (!changed) return normalizeText(value)
  return normalizeText(text
    .replace(/\bPrimary removable layers?:\s*(?=$|[.;])/gi, '')
    .replace(/\s*,\s*(?=[.!?]|$)/g, '')
    .replace(/^[,.;:\s]+|[,.;:\s]+$/g, ''))
}

function splitWarningText(value = '') {
  const normalized = normalizeText(value)
  if (!normalized) return []
  return normalized
    .split(/(?<=[.!?])\s+|;\s*/)
    .map((entry) => normalizeText(entry))
    .filter(Boolean)
}

function joinWarningText(values = []) {
  return uniq(
    asArray(values)
      .flatMap((entry) => splitWarningText(entry))
      .filter(Boolean)
  ).join(' ')
}

function simpleHash(value = '') {
  const input = typeof value === 'string' ? value : JSON.stringify(value || {})
  let hash = 2166136261
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function nowIso(context = {}) {
  return normalizeText(context?.now) || new Date().toISOString()
}

function normalizeSlot(value = '') {
  const slot = normalizeNameToken(value)
  return CREATIVE_DRAFT_SLOTS.includes(slot) ? slot : 'fullCharacter'
}

function toIsoOrNow(value = '', context = {}) {
  const text = normalizeText(value)
  if (text) return text
  return nowIso(context)
}

function parseCandidateTimestamp(value = '') {
  const timestamp = Date.parse(normalizeText(value))
  return Number.isFinite(timestamp) ? timestamp : 0
}

function classifyDetailLevel(text = '') {
  const normalized = normalizeText(text)
  if (!normalized) return 'trace'
  const tokenCount = normalized.split(/\s+/).filter(Boolean).length
  if (tokenCount >= 20 || /,/.test(normalized) || /\./.test(normalized)) return 'rich'
  if (tokenCount >= 10) return 'medium'
  return 'low'
}

function classifyStrength({
  text = '',
  evidenceSupport = 'none',
  detailLevel = 'low',
  weak = false,
} = {}) {
  if (weak) return 'weak'
  if (!normalizeText(text)) return 'trace'
  if (evidenceSupport === 'direct' && detailLevel === 'rich') return 'strong'
  if (evidenceSupport === 'direct' || detailLevel === 'medium' || detailLevel === 'rich') return 'medium'
  return 'weak'
}

function canonicalLabelsFromText(value = '') {
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized) return []
  const compact = normalized.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  if (!compact) return []
  return [compact.slice(0, 64)]
}

function neutralizeBiometricReviewPronouns(text = '') {
  const normalized = normalizeText(text)
  if (!normalized) return ''
  return normalized
    .replace(/\b(?:Her|His)\s+facial\s+construction\s+reads\s+as\b/g, "The character's facial construction reads as")
    .replace(/\b(?:Her|His)\s+facial\s+construction\b/g, "The character's facial construction")
    .replace(/\b(?:Her|His)\s+supporting\s+biometric\s+anchors\s+include\b/g, "The character's supporting biometric anchors include")
    .replace(/\b(?:Her|His)\s+supporting\s+biometric\s+anchors\b/g, "The character's supporting biometric anchors")
}

function normalizeCandidateValue(value = {}, slot = 'fullCharacter') {
  const rawDetailText = normalizeText(value?.detailText || value?.text || value?.raw || '')
  const detailText = slot === 'biometric' ? neutralizeBiometricReviewPronouns(rawDetailText) : rawDetailText
  const canonicalLabels = uniq([
    ...asArray(value?.canonicalLabels).map((entry) => normalizeText(entry).toLowerCase()),
    ...canonicalLabelsFromText(detailText),
  ])
  const removableLayerNotes = uniq(asArray(value?.removableLayerNotes).map((entry) => normalizeText(entry)))
  const variantNotes = uniq(asArray(value?.variantNotes).map((entry) => normalizeText(entry)))
  return {
    detailText,
    biometricSlots: slot === 'biometric' ? (value?.biometricSlots && typeof value.biometricSlots === 'object' ? value.biometricSlots : {}) : {},
    stylingSlots: slot === 'styling' ? (value?.stylingSlots && typeof value.stylingSlots === 'object' ? value.stylingSlots : {}) : {},
    canonicalLabels,
    removableLayerNotes,
    variantNotes,
  }
}

function normalizeBasedOn(basedOn = {}) {
  return {
    scriptBlockIds: asArray(basedOn?.scriptBlockIds).filter(Number.isInteger),
    factualEvidenceKeys: uniq(asArray(basedOn?.factualEvidenceKeys).map((entry) => normalizeText(entry))),
    detectedStateKeys: uniq(asArray(basedOn?.detectedStateKeys).map((entry) => normalizeText(entry))),
    contextHintKeys: uniq(asArray(basedOn?.contextHintKeys).map((entry) => normalizeText(entry))),
    designDefaultVersion: normalizeText(basedOn?.designDefaultVersion),
    styleDefaultProfile: normalizeText(basedOn?.styleDefaultProfile),
  }
}

function withRequiredProhibitedUsage(values = []) {
  return uniq([
    ...REQUIRED_PROHIBITED_USAGE,
    ...asArray(values).map((entry) => normalizeText(entry).toLowerCase()),
  ])
}

function defaultApprovalBlockers(slot = 'fullCharacter', text = '') {
  const blockers = []
  if (!normalizeText(text)) blockers.push('empty_candidate')
  if (GENERIC_UNOBSERVED_RE.test(text)) blockers.push('low_info')
  if (slot === 'styling' && WEAK_STYLING_RE.test(normalizeText(text))) blockers.push('low_info')
  return uniq(blockers)
}

function buildCandidateId(candidate = {}, slot = 'fullCharacter', context = {}) {
  const sourcePass = normalizeText(candidate?.sourcePass || 'unknown_pass').toLowerCase()
  const text = normalizeText(candidate?.value?.detailText || candidate?.views?.reviewSummary || candidate?.value?.text || '')
  const runId = normalizeText(candidate?.sourceRunId || context?.runId || '')
  return `${slot}_${sourcePass}_${simpleHash({ runId, text })}`
}

function normalizeCandidateStatus(value = '') {
  const status = normalizeNameToken(value)
  if (status === 'promoted') return 'promoted'
  if (status === 'retired') return 'retired'
  if (status === 'draft') return 'draft'
  return 'review_only'
}

function normalizeSourceKind(value = '') {
  const sourceKind = normalizeNameToken(value)
  if (!sourceKind) return 'ai_concept_generator'
  return sourceKind
}

function normalizeAuthorityLevel(value = '') {
  const authorityLevel = normalizeNameToken(value)
  return ALLOWED_AUTHORITY_LEVELS.includes(authorityLevel) ? authorityLevel : 'non_canonical'
}

function textTokenCount(value = '') {
  return normalizeText(value).split(/\s+/).filter(Boolean).length
}

function hasStylingAxisFromText(text = '') {
  const normalized = normalizeText(text)
  const hasHairAxis = /\b(hair|bun|ponytail|braid|bob|bangs?|fringe|waves?)\b/i.test(normalized)
  const hasGarmentSilhouetteAxis = /\b(dress|coat|cardigan|jacket|blouse|shirt|skirt|silhouette|a-line|tailored|oversized|fitted)\b/i.test(normalized)
  const hasPaletteAxis = PALETTE_FAMILY_RE.test(normalized)
  const hasInvariantAxis = /\b(ribbon|brooch|glasses|pattern|motif|emblem|trim|lace|uniform)\b/i.test(normalized)
  const hasDetailedGarmentAxis = /\b(with|featuring|structured|layered|pleated|textured|long-sleeved|sleeveless|midi|maxi|a-line|tailored|fitted|oversized)\b/i.test(normalized)
  return {
    hasHairAxis,
    hasGarmentSilhouetteAxis,
    hasPaletteAxis,
    hasInvariantAxis,
    hasDetailedGarmentAxis,
    slotCoverage: [hasHairAxis, hasGarmentSilhouetteAxis, hasPaletteAxis || hasInvariantAxis || hasDetailedGarmentAxis]
      .filter(Boolean)
      .length,
  }
}

function hasBiometricAxisFromText(text = '') {
  const normalized = normalizeText(text)
  const hasHeadShape = /\b(round(?:ed)? face|oval face|heart-shaped face|angular face|square face|face structure|head shape)\b/i.test(normalized)
  const hasEyeConstruction = /\b(almond|wide-set eyes?|close-set eyes?|hooded eyes?|eye construction|eyes with)\b/i.test(normalized)
  const hasBrowCharacter = /\b(brow|brows|eyebrow)\b/i.test(normalized)
  const hasNoseMouthTreatment = /\b(nose|mouth|lips?)\b/i.test(normalized)
  const hasBodyProportion = /\b(body|build|proportions?|head-to-body|frame|shoulder|waist|hip)\b/i.test(normalized)
  return {
    hasHeadShape,
    hasEyeConstruction,
    hasBrowCharacter,
    hasNoseMouthTreatment,
    hasBodyProportion,
    slotCoverage: [hasHeadShape, hasEyeConstruction, hasBrowCharacter, hasNoseMouthTreatment, hasBodyProportion]
      .filter(Boolean)
      .length,
  }
}

function firstSlotText(slots = {}, keys = []) {
  for (const key of keys) {
    const value = slots?.[key]
    if (Array.isArray(value)) {
      const joined = value.map((entry) => normalizeText(entry)).filter(Boolean).join('; ')
      if (joined) return joined
      continue
    }
    const text = normalizeText(value)
    if (text) return text
  }
  return ''
}

function candidateStructuredSlotProfile(candidate = {}, slot = 'fullCharacter') {
  const normalizedSlot = normalizeSlot(slot || candidate?.slot)
  const value = candidate?.value && typeof candidate.value === 'object' ? candidate.value : {}
  if (normalizedSlot === 'styling') {
    const slots = value?.stylingSlots && typeof value.stylingSlots === 'object' ? value.stylingSlots : {}
    const removableLayerNotes = uniq([
      ...asArray(value?.removableLayerNotes).map((entry) => normalizeText(entry)),
      ...asArray(slots?.removableLayerNotes).map((entry) => normalizeText(entry)),
      firstSlotText(slots, ['removableLayerSummary', 'accessoryNotes']),
    ].filter(Boolean))
    const fields = {
      hairAxis: firstSlotText(slots, ['hairAxis', 'hairSilhouette', 'hair', 'hairStyle']),
      garmentSilhouette: firstSlotText(slots, ['garmentSilhouette', 'garmentOrSilhouette', 'outfitSilhouette', 'defaultOutfitState', 'silhouette']),
      paletteFamily: firstSlotText(slots, ['paletteFamily', 'palette', 'colorPalette', 'paletteDirection']),
      invariantDesignNotes: firstSlotText(slots, ['invariantDesignNotes', 'invariantDesignNote', 'designInvariant', 'designNote', 'motifNotes']),
      materialTextureNote: firstSlotText(slots, ['materialTextureNote', 'materialNote', 'textureNote', 'surfaceDetailDensity', 'materialAttitude']),
      removableLayerNotes,
    }
    const coverage = [
      fields.hairAxis,
      fields.garmentSilhouette,
      fields.paletteFamily,
      fields.invariantDesignNotes,
      fields.materialTextureNote,
      fields.removableLayerNotes.length > 0 ? 'removable' : '',
    ].filter(Boolean).length
    return { slot: normalizedSlot, fields, coverage }
  }
  if (normalizedSlot === 'biometric') {
    const slots = value?.biometricSlots && typeof value.biometricSlots === 'object' ? value.biometricSlots : {}
    const fields = {
      faceShape: firstSlotText(slots, ['faceShape', 'faceStructure', 'faceStructureHint', 'faceStructureHintEn']),
      jawAndChin: firstSlotText(slots, ['jawAndChin', 'jawChin', 'jawStructure']),
      featureLayout: firstSlotText(slots, ['featureLayout', 'featurePlacement', 'facialFeatureLayout']),
      eyeShapeAndSpacing: firstSlotText(slots, ['eyeShapeAndSpacing', 'eyeConstruction', 'eyeConstructionHint', 'eyeConstructionHintEn']),
      noseMouthStructure: firstSlotText(slots, ['noseMouthStructure', 'noseMouth', 'noseMouthHint', 'noseMouthHintEn']),
      bodyProportion: firstSlotText(slots, ['bodyProportion', 'bodyFrame', 'bodyFrameHint', 'bodyFrameHintEn']),
      overallSilhouette: firstSlotText(slots, ['overallSilhouette', 'silhouette']),
      distinctiveMarkers: firstSlotText(slots, ['distinctiveMarkers', 'distinctiveMarker', 'markers']),
    }
    const coverage = Object.values(fields).filter(Boolean).length
    return { slot: normalizedSlot, fields, coverage }
  }
  return { slot: normalizedSlot, fields: {}, coverage: 0 }
}

function composeStructuredSlotReviewSummary(candidate = {}, slot = 'fullCharacter') {
  const profile = candidateStructuredSlotProfile(candidate, slot)
  if (profile.slot === 'styling') {
    const fields = profile.fields || {}
    return normalizeText([
      fields.hairAxis ? `Hair: ${fields.hairAxis}` : '',
      fields.garmentSilhouette ? `Garment silhouette: ${fields.garmentSilhouette}` : '',
      fields.paletteFamily ? `Palette: ${fields.paletteFamily}` : '',
      fields.invariantDesignNotes ? `Invariant design note: ${fields.invariantDesignNotes}` : '',
      fields.removableLayerNotes?.length ? `Removable layer: ${fields.removableLayerNotes.join('; ')}` : '',
      fields.materialTextureNote ? `Material/texture: ${fields.materialTextureNote}` : '',
    ].filter(Boolean).join('. '))
  }
  if (profile.slot === 'biometric') {
    const fields = profile.fields || {}
    return normalizeText([
      fields.faceShape ? `Face structure: ${fields.faceShape}` : '',
      fields.jawAndChin ? `Jaw/chin: ${fields.jawAndChin}` : '',
      fields.featureLayout ? `Feature layout: ${fields.featureLayout}` : '',
      fields.eyeShapeAndSpacing ? `Eyes: ${fields.eyeShapeAndSpacing}` : '',
      fields.noseMouthStructure ? `Nose/mouth: ${fields.noseMouthStructure}` : '',
      fields.bodyProportion ? `Body proportion: ${fields.bodyProportion}` : '',
      fields.overallSilhouette ? `Overall silhouette: ${fields.overallSilhouette}` : '',
      fields.distinctiveMarkers ? `Distinctive markers: ${fields.distinctiveMarkers}` : '',
    ].filter(Boolean).join('. '))
  }
  return ''
}

function structuredSlotCoverageFromText(text = '', slot = 'fullCharacter') {
  if (slot === 'styling') return hasStylingAxisFromText(text).slotCoverage
  if (slot === 'biometric') return hasBiometricAxisFromText(text).slotCoverage
  return Math.max(hasStylingAxisFromText(text).slotCoverage, hasBiometricAxisFromText(text).slotCoverage)
}

function shouldPreferStructuredSlotsForDisplay(candidate = {}, slot = 'fullCharacter') {
  const normalizedSlot = normalizeSlot(slot || candidate?.slot)
  const structuredSummary = composeStructuredSlotReviewSummary(candidate, normalizedSlot)
  if (!structuredSummary) return false
  const profile = candidateStructuredSlotProfile(candidate, normalizedSlot)
  const summary = normalizeText(candidate?.views?.reviewSummary || '')
  const detailText = normalizeText(candidate?.value?.detailText || '')
  const visibleText = summary || detailText
  const visibleCoverage = structuredSlotCoverageFromText(visibleText, normalizedSlot)
  const visibleThin = !visibleText
    || isPlaceholderOnlyCreativeDraftText(visibleText)
    || textTokenCount(visibleText) <= 10
    || visibleCoverage + 1 < profile.coverage
  return Boolean(profile.coverage >= 2 && visibleThin)
}

function candidateSignalText(candidate = {}) {
  return normalizeText(
    candidate?.value?.detailText
    || composeStructuredSlotReviewSummary(candidate, candidate?.slot)
    || candidate?.views?.reviewSummary
    || ''
  )
}

function normalizeDetailTier(value = '') {
  const tier = normalizeNameToken(value)
  if (tier === 'a' || tier === 'tier1') return 'A'
  if (tier === 'b' || tier === 'tier2') return 'B'
  return 'C'
}

function detectStylingKnownSlotFlags(text = '') {
  const normalized = normalizeText(text)
  if (!normalized) {
    return {
      hair_axis: false,
      garment_silhouette_axis: false,
      palette_family: false,
      invariant_design_notes: false,
      removable_layer_notes: false,
      variant_notes: false,
    }
  }
  const stylingAxis = hasStylingAxisFromText(normalized)
  return {
    hair_axis: stylingAxis.hasHairAxis,
    garment_silhouette_axis: stylingAxis.hasGarmentSilhouetteAxis,
    palette_family: stylingAxis.hasPaletteAxis,
    invariant_design_notes: stylingAxis.hasInvariantAxis,
    removable_layer_notes: /\b(cardigan|coat|jacket|shawl|scarf|outer layer|removable layer)\b/i.test(normalized),
    variant_notes: /\b(variant|version|activation|toggle|state)\b/i.test(normalized),
  }
}

function collectLockedKnownStylingFacts(character = {}, step3Context = {}) {
  const removablePhrases = removableLayerBoundaryPhrases(character, step3Context)
  const values = []
  const projection = character?.characterSheetVariantProjection && typeof character.characterSheetVariantProjection === 'object'
    ? character.characterSheetVariantProjection
    : {}
  const lifecycle = normalizeNameToken(projection?.lifecycle || '')
  const selectedSource = normalizeNameToken(projection?.selectedSource || '')
  if (lifecycle === 'approved' || selectedSource === 'manual_override') {
    values.push(normalizeText(projection?.selectedValue || ''))
  }
  values.push(
    stripRemovableLayerFromBaseHint(step3Context?.characterEvidence?.stable_hair_hint_en || '', removablePhrases),
    stripRemovableLayerFromBaseHint(step3Context?.characterEvidence?.stable_silhouette_hint_en || '', removablePhrases),
    stripRemovableLayerFromBaseHint(step3Context?.characterEvidence?.stable_palette_hint_en || '', removablePhrases),
    stripRemovableLayerFromBaseHint(step3Context?.characterEvidence?.stable_footwear_hint_en || '', removablePhrases)
  )
  return uniq(values.filter(Boolean))
}

function collectNonAuthorityStylingHints(character = {}, step3Context = {}) {
  const removablePhrases = removableLayerBoundaryPhrases(character, step3Context)
  const priorDraftHints = capCreativeContextTexts([
    stripRemovableLayerFromBaseHint(character?.base_styling_core_en || '', removablePhrases),
    stripRemovableLayerFromBaseHint(character?.styling_description_en || '', removablePhrases),
    stripRemovableLayerFromBaseHint(character?.sheet_base_styling_en || '', removablePhrases),
    stripRemovableLayerFromBaseHint(character?.sheet_styling_summary_en || '', removablePhrases),
  ], 4, 120)

  const draftHints = capCreativeContextTexts([
    stripRemovableLayerFromBaseHint(step3Context?.characterEvidence?.stable_hair_hint_en || '', removablePhrases),
    stripRemovableLayerFromBaseHint(step3Context?.characterEvidence?.stable_silhouette_hint_en || '', removablePhrases),
    stripRemovableLayerFromBaseHint(step3Context?.characterEvidence?.stable_palette_hint_en || '', removablePhrases),
    stripRemovableLayerFromBaseHint(step3Context?.characterEvidence?.stable_footwear_hint_en || '', removablePhrases),
  ], 4, 120)

  const contextHints = []
  asArray(step3Context?.characterEvidence?.recurringDefaultCandidates).forEach((candidate) => {
    contextHints.push(normalizeText(candidate?.description_en || candidate?.description || ''))
  })
  asArray(step3Context?.characterEvidence?.removableLayerCandidates).forEach((candidate) => {
    contextHints.push(normalizeText(candidate?.description_en || candidate?.description || ''))
  })
  const normalizedContextHints = capCreativeContextTexts(contextHints, 6, 120)

  const candidateHints = []
  asArray(character?.removable_layers).forEach((layer) => {
    candidateHints.push(normalizeText(layer?.description_en || layer?.description || ''))
  })
  asArray(character?.generated_variants).forEach((variant) => {
    candidateHints.push(normalizeText(variant?.description_en || variant?.description || ''))
  })
  const normalizedCandidateHints = capCreativeContextTexts(candidateHints, 6, 120)

  return {
    draftHints,
    priorDraftHints,
    contextHints: normalizedContextHints,
    candidateHints: normalizedCandidateHints,
  }
}

function mergeStylingKnownSlotFlags(values = []) {
  return asArray(values).reduce((acc, entry) => {
    const flags = detectStylingKnownSlotFlags(entry)
    return {
      hair_axis: acc.hair_axis || flags.hair_axis,
      garment_silhouette_axis: acc.garment_silhouette_axis || flags.garment_silhouette_axis,
      palette_family: acc.palette_family || flags.palette_family,
      invariant_design_notes: acc.invariant_design_notes || flags.invariant_design_notes,
      removable_layer_notes: acc.removable_layer_notes || flags.removable_layer_notes,
      variant_notes: acc.variant_notes || flags.variant_notes,
    }
  }, {
    hair_axis: false,
    garment_silhouette_axis: false,
    palette_family: false,
    invariant_design_notes: false,
    removable_layer_notes: false,
    variant_notes: false,
  })
}

function inferStyleFamily(step3Context = {}) {
  const styleFromContext = normalizeText(step3Context?.styleFamily || '')
  if (styleFromContext) return styleFromContext
  const customStyle = normalizeText(step3Context?.customStyleDescription || '')
  if (customStyle) return customStyle
  return 'soft everyday realism'
}

export function buildCreativeStylingGenerationContext(character = {}, step3Context = {}) {
  const characterName = normalizeText(step3Context?.characterName || character?.name || '')
  const characterId = normalizeText(step3Context?.characterId || character?.id || '')
  const lockedKnownFacts = collectLockedKnownStylingFacts(character, step3Context)
  const knownSlotFlags = mergeStylingKnownSlotFlags(lockedKnownFacts)
  const hintChannels = collectNonAuthorityStylingHints(character, step3Context)
  const knownSlots = {
    hair_axis: knownSlotFlags.hair_axis ? lockedKnownFacts.find((entry) => detectStylingKnownSlotFlags(entry).hair_axis) || '' : '',
    garment_silhouette_axis: knownSlotFlags.garment_silhouette_axis ? lockedKnownFacts.find((entry) => detectStylingKnownSlotFlags(entry).garment_silhouette_axis) || '' : '',
    palette_family: knownSlotFlags.palette_family ? lockedKnownFacts.find((entry) => detectStylingKnownSlotFlags(entry).palette_family) || '' : '',
    invariant_design_notes: knownSlotFlags.invariant_design_notes ? lockedKnownFacts.find((entry) => detectStylingKnownSlotFlags(entry).invariant_design_notes) || '' : '',
    removable_layer_notes: knownSlotFlags.removable_layer_notes
      ? lockedKnownFacts.filter((entry) => detectStylingKnownSlotFlags(entry).removable_layer_notes).slice(0, 4)
      : [],
    variant_notes: knownSlotFlags.variant_notes
      ? lockedKnownFacts.filter((entry) => detectStylingKnownSlotFlags(entry).variant_notes).slice(0, 4)
      : [],
  }
  const unknownStylingSlots = CREATIVE_STYLING_UNKNOWN_SLOT_AXES.filter((slot) => {
    const value = knownSlots[slot]
    if (Array.isArray(value)) return value.length === 0
    return !normalizeText(value)
  })
  const characterEvidence = step3Context?.characterEvidence && typeof step3Context.characterEvidence === 'object'
    ? step3Context.characterEvidence
    : {}
  const rolePersonalityHints = uniq([
    ...asArray(characterEvidence?.roleAliases).map((entry) => normalizeText(entry)),
    ...asArray(step3Context?.rolePersonalityHints).map((entry) => normalizeText(entry)),
  ].filter(Boolean))
    .map((entry) => truncateCreativeContextText(entry, 80))
    .slice(0, 4)
  const sceneContextHints = uniq([
    ...asArray(step3Context?.sceneContextHints).map((entry) => normalizeText(entry)),
    ...asArray(step3Context?.sceneIds).map((entry) => normalizeText(entry)),
  ].filter(Boolean))
    .map((entry) => truncateCreativeContextText(entry, 80))
    .slice(0, 4)
  const backgroundHints = asArray(step3Context?.backgrounds)
    .map((entry) => truncateCreativeContextText(entry?.description || entry?.name || '', 100))
    .filter(Boolean)
  const genreWorldTone = normalizeText(step3Context?.genreWorldTone || '')
    || normalizeText(step3Context?.customStyleDescription || '')
    || backgroundHints[0]
    || 'quiet contemporary memory story'
  const castProfiles = asArray(step3Context?.castProfiles)
    .filter((entry) => normalizeNameToken(entry?.name) && normalizeNameToken(entry?.name) !== normalizeNameToken(characterName))
    .slice(0, 3)
    .map((entry) => ({
      name: truncateCreativeContextText(entry?.name || '', 48),
      stylingSignature: truncateCreativeContextText(entry?.stylingSignature || entry?.baseStyling || '', 96),
    }))
  const mode = unknownStylingSlots.length >= 3 ? 'generic_diversity_if_unknown' : 'preserve_known_anchor'
  return {
    character: {
      id: characterId,
      name: characterName,
      tier: normalizeDetailTier(step3Context?.detailTier || character?.characterSheetPrincipleState?.detailTier || ''),
      knownSlots,
      lockedKnownFacts,
      draftHints: hintChannels.draftHints,
      priorDraftHints: hintChannels.priorDraftHints,
      contextHints: hintChannels.contextHints,
      candidateHints: hintChannels.candidateHints,
      unknownStylingSlots,
    },
    groundedOutputs: {
      stableHairHint: normalizeText(characterEvidence?.stable_hair_hint_en || ''),
      stableSilhouetteHint: normalizeText(characterEvidence?.stable_silhouette_hint_en || ''),
      stablePaletteHint: normalizeText(characterEvidence?.stable_palette_hint_en || ''),
    },
    currentV2State: {
      stylingLifecycle: normalizeNameToken(character?.characterSheetVariantProjection?.lifecycle || ''),
      stylingSelectedSource: normalizeNameToken(character?.characterSheetVariantProjection?.selectedSource || ''),
      stylingSelectedValue: normalizeText(character?.characterSheetVariantProjection?.selectedValue || ''),
    },
    knownSlots,
    lockedKnownFacts,
    draftHints: hintChannels.draftHints,
    priorDraftHints: hintChannels.priorDraftHints,
    contextHints: hintChannels.contextHints,
    candidateHints: hintChannels.candidateHints,
    unknownStylingSlots,
    designBrief: {
      genreWorldTone,
      rolePersonalityHints,
      sceneContextHints,
      styleFamily: inferStyleFamily(step3Context),
    },
    castContrastBrief: {
      mode,
      avoidOverlapsWith: castProfiles,
    },
    blockedAuthorityFields: ['selectedValue', 'approvedPrompt', 'legacyFields', 'productionPrompt'],
    existingCreativeDraftDiagnostics: (
      character?.characterSheetCreativeDrafts?.diagnostics
      && typeof character.characterSheetCreativeDrafts.diagnostics === 'object'
    )
      ? character.characterSheetCreativeDrafts.diagnostics
      : {},
    tier: normalizeDetailTier(step3Context?.detailTier || character?.characterSheetPrincipleState?.detailTier || ''),
    sourceScriptHash: normalizeText(step3Context?.sourceScriptHash || ''),
    sourceRunId: normalizeText(step3Context?.sourceRunId || step3Context?.runId || ''),
    sourceModel: normalizeText(step3Context?.sourceModel || ''),
    promptVersion: normalizeText(step3Context?.promptVersion || ''),
  }
}

export function hasUsefulCreativeStylingReviewFloorForOptionalSkip(context = {}) {
  const knownSlots = context?.knownSlots && typeof context.knownSlots === 'object'
    ? context.knownSlots
    : (context?.character?.knownSlots && typeof context.character.knownSlots === 'object' ? context.character.knownSlots : {})
  const lockedKnownFacts = asArray(context?.lockedKnownFacts || context?.character?.lockedKnownFacts)
    .map((entry) => normalizeText(entry))
    .filter(Boolean)
  const reviewHints = uniq([
    ...lockedKnownFacts,
    ...asArray(context?.draftHints || context?.character?.draftHints).map((entry) => normalizeText(entry)),
    ...asArray(context?.priorDraftHints || context?.character?.priorDraftHints).map((entry) => normalizeText(entry)),
    ...asArray(context?.candidateHints || context?.character?.candidateHints).map((entry) => normalizeText(entry)),
  ].filter(Boolean))
  const reviewSlotFlags = mergeStylingKnownSlotFlags(reviewHints)
  const reviewText = normalizeText(reviewHints.join(' '))
  const hasHairAxis = Boolean(normalizeText(knownSlots?.hair_axis)) || reviewSlotFlags.hair_axis
  const hasGarmentAxis = Boolean(normalizeText(knownSlots?.garment_silhouette_axis))
    || reviewSlotFlags.garment_silhouette_axis
    || /\bwears?\b/i.test(reviewText)
  const hasPaletteAxis = Boolean(normalizeText(knownSlots?.palette_family)) || reviewSlotFlags.palette_family
  const hasInvariantAxis = Boolean(normalizeText(knownSlots?.invariant_design_notes)) || reviewSlotFlags.invariant_design_notes
  const stableAxisCount = [
    hasHairAxis,
    hasGarmentAxis,
    hasPaletteAxis || hasInvariantAxis,
  ].filter(Boolean).length
  const missingStableAxisCount = 3 - stableAxisCount
  const hasEnoughReviewText = reviewText.length >= 40 && textTokenCount(reviewText) >= 6
  return Boolean(
    hasEnoughReviewText
    && hasGarmentAxis
    && stableAxisCount >= 2
    && missingStableAxisCount <= 1
  )
}

function isPlaceholderOnlyCreativeDraftText(value = '') {
  const text = normalizeText(value).toLowerCase()
  if (!text) return true
  if (PLACEHOLDER_ONLY_RE.test(text)) return true
  const compact = text.replace(/[.,;:!?()[\]{}"'`]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!compact) return true
  if (PLACEHOLDER_ONLY_RE.test(compact)) return true
  const tokens = compact.split(' ').filter(Boolean)
  const placeholderTokens = new Set(['unknown', 'unobserved', 'unspecified', 'none', 'n/a'])
  const ignorableTokens = new Set(['styling', 'biometric', 'is', 'was', 'remains', 'currently', 'state', 'value'])
  const hasPlaceholderToken = tokens.some((token) => placeholderTokens.has(token))
  const meaningfulTokens = tokens.filter((token) => !placeholderTokens.has(token) && !ignorableTokens.has(token))
  return hasPlaceholderToken && meaningfulTokens.length === 0
}

function weakCandidateCategories(candidate = {}, context = {}) {
  const text = candidateSignalText(candidate)
  const slot = normalizeSlot(candidate?.slot || context?.slot || 'fullCharacter')
  const normalizedBlockers = asArray(candidate?.approvalBlockers).map((entry) => normalizeNameToken(entry))
  const normalizedLabels = asArray(candidate?.evidenceLabels).map((entry) => normalizeNameToken(entry))
  const hasRelationHintSignal = RELATION_HINT_RE.test(text)
    || normalizedLabels.includes('relation_hint_used')
    || normalizedLabels.includes('non_factual_context')
  const stylingAxis = hasStylingAxisFromText(text)
  const biometricAxis = hasBiometricAxisFromText(text)
  const visualSlotCoverage = slot === 'styling'
    ? stylingAxis.slotCoverage
    : (slot === 'biometric' ? biometricAxis.slotCoverage : Math.max(stylingAxis.slotCoverage, biometricAxis.slotCoverage))
  const relationOnlyText = (
    hasRelationHintSignal
    && visualSlotCoverage === 0
    && (
      textTokenCount(text) <= 6
      || /(?:\blook\b|\bimpression\b|\bvibe\b|\bstyle\b|\benergy\b|\uC778\uC0C1|\uB290\uB08C)/i.test(text)
    )
  )
  const categories = []
  if (isPlaceholderOnlyCreativeDraftText(text)) categories.push('placeholder_only')
  if (relationOnlyText) categories.push('relation_hint_only')
  if (STATE_PHRASE_ONLY_RE.test(text)) categories.push('state_phrase_only')
  if (GENERIC_ADJECTIVE_ONLY_RE.test(text)) categories.push('generic_adjective_only')
  if (slot === 'styling' && HAIR_ONLY_RE.test(text)) categories.push('hair_only')
  if (slot === 'styling' && SINGLE_GARMENT_ONLY_RE.test(text)) categories.push('single_garment_noun_only')
  if (slot === 'styling' && SLEEVELESS_DRESS_ONLY_RE.test(text)) categories.push('sleeveless_dress_only')
  if (normalizedLabels.includes('removable_layer') || normalizedBlockers.includes('removable_layer_only')) {
    categories.push('removable_layer_only')
  }
  if (normalizeNameToken(candidate?.candidateKind) === 'enrichment_only_candidate' && textTokenCount(text) <= 6) {
    categories.push('fragment_enrichment_only')
  }
  if (textTokenCount(text) <= 2) categories.push('too_short_fragment')
  return uniq(categories)
}

function computeCandidatePrioritySignals(candidate = {}, context = {}) {
  const text = candidateSignalText(candidate)
  const slot = normalizeSlot(candidate?.slot || context?.slot || 'fullCharacter')
  const detailLevel = normalizeNameToken(candidate?.detailLevel || '')
  const normalizedLabels = asArray(candidate?.evidenceLabels).map((entry) => normalizeNameToken(entry))
  const weakCategories = weakCandidateCategories(candidate, context)
  const hasWeakCategory = weakCategories.length > 0
  const stylingAxis = hasStylingAxisFromText(text)
  const stylingSlots = (candidate?.value?.stylingSlots && typeof candidate.value.stylingSlots === 'object')
    ? candidate.value.stylingSlots
    : {}
  const stylingAxisWithSlots = {
    hasHairAxis: stylingAxis.hasHairAxis || Boolean(normalizeText(stylingSlots?.hairAxis)),
    hasGarmentSilhouetteAxis: stylingAxis.hasGarmentSilhouetteAxis || Boolean(normalizeText(stylingSlots?.garmentSilhouette)),
    hasPaletteAxis: stylingAxis.hasPaletteAxis || Boolean(normalizeText(stylingSlots?.paletteFamily)),
    hasInvariantAxis: stylingAxis.hasInvariantAxis || Boolean(normalizeText(stylingSlots?.invariantDesignNotes)),
    hasDetailedGarmentAxis: stylingAxis.hasDetailedGarmentAxis
      || Boolean(normalizeText(stylingSlots?.garmentSilhouette)),
  }
  stylingAxisWithSlots.slotCoverage = [
    stylingAxisWithSlots.hasHairAxis,
    stylingAxisWithSlots.hasGarmentSilhouetteAxis,
    stylingAxisWithSlots.hasPaletteAxis || stylingAxisWithSlots.hasInvariantAxis || stylingAxisWithSlots.hasDetailedGarmentAxis,
  ].filter(Boolean).length
  const biometricAxis = hasBiometricAxisFromText(text)
  const biometricSlots = (candidate?.value?.biometricSlots && typeof candidate.value.biometricSlots === 'object')
    ? candidate.value.biometricSlots
    : {}
  const biometricSlotProfile = candidateStructuredSlotProfile(candidate, 'biometric')
  const biometricAxisWithSlots = {
    hasHeadShape: biometricAxis.hasHeadShape || Boolean(
      normalizeText(biometricSlots?.faceShape)
      || normalizeText(biometricSlots?.faceStructure)
      || normalizeText(biometricSlots?.faceStructureHintEn)
    ),
    hasEyeConstruction: biometricAxis.hasEyeConstruction || Boolean(
      normalizeText(biometricSlots?.eyeShapeAndSpacing)
      || normalizeText(biometricSlots?.eyeConstruction)
      || normalizeText(biometricSlots?.eyeConstructionHintEn)
    ),
    hasBrowCharacter: biometricAxis.hasBrowCharacter || Boolean(
      normalizeText(biometricSlots?.browHint)
      || normalizeText(biometricSlots?.browHintEn)
      || normalizeText(biometricSlots?.featureLayout)
    ),
    hasNoseMouthTreatment: biometricAxis.hasNoseMouthTreatment || Boolean(
      normalizeText(biometricSlots?.noseMouthStructure)
      || normalizeText(biometricSlots?.noseMouth)
      || normalizeText(biometricSlots?.noseMouthHintEn)
    ),
    hasBodyProportion: biometricAxis.hasBodyProportion || Boolean(
      normalizeText(biometricSlots?.bodyProportion)
      || normalizeText(biometricSlots?.bodyFrame)
      || normalizeText(biometricSlots?.bodyFrameHintEn)
      || normalizeText(biometricSlots?.overallSilhouette)
    ),
  }
  biometricAxisWithSlots.slotCoverage = Math.max(
    [
      biometricAxisWithSlots.hasHeadShape,
      biometricAxisWithSlots.hasEyeConstruction,
      biometricAxisWithSlots.hasBrowCharacter,
      biometricAxisWithSlots.hasNoseMouthTreatment,
      biometricAxisWithSlots.hasBodyProportion,
    ].filter(Boolean).length,
    biometricSlotProfile.coverage
  )
  const relationHintRisk = (
    RELATION_HINT_RE.test(text)
    || normalizedLabels.includes('relation_hint_used')
    || normalizedLabels.includes('non_factual_context')
  )
  const slotCoverage = slot === 'styling'
    ? stylingAxisWithSlots.slotCoverage
    : (slot === 'biometric' ? biometricAxisWithSlots.slotCoverage : Math.max(stylingAxisWithSlots.slotCoverage, biometricAxisWithSlots.slotCoverage))
  const detailRich = detailLevel === 'rich' || textTokenCount(text) >= 12 || /,/.test(text)
  const contrastiveDistinctness = (
    (normalizeNameToken(candidate?.candidateKind) === 'contrastive_design_candidate' ? 2 : 0)
    + (slotCoverage >= 3 ? 1 : 0)
    + (detailRich ? 1 : 0)
  )
  const factualConflictPenalty = (
    weakCategories.includes('relation_hint_only')
    || relationHintRisk
    || weakCategories.includes('state_phrase_only')
  ) ? 1 : 0
  const detailTier = normalizeNameToken(
    context?.detailTier
    || context?.character?.characterSheetPrincipleState?.detailTier
    || candidate?.detailTier
    || ''
  )
  const hasHardWeakCategory = weakCategories.some((category) => (
    category !== 'sleeveless_dress_only'
    && category !== 'single_garment_noun_only'
    && category !== 'too_short_fragment'
  ))
  let useful = !hasHardWeakCategory
  if (slot === 'styling') {
    const hasBaseAxis = stylingAxisWithSlots.hasHairAxis || stylingAxisWithSlots.hasGarmentSilhouetteAxis
    const hasSecondaryAxis = stylingAxisWithSlots.hasPaletteAxis || stylingAxisWithSlots.hasInvariantAxis || stylingAxisWithSlots.hasDetailedGarmentAxis
    useful = useful && hasBaseAxis && hasSecondaryAxis
    if (detailTier === 'a') {
      useful = useful
        && !weakCategories.includes('single_garment_noun_only')
        && !weakCategories.includes('hair_only')
        && !weakCategories.includes('sleeveless_dress_only')
    }
  }
  if (slot === 'biometric') {
    const hasFaceOrFeature = biometricAxisWithSlots.hasHeadShape
      || biometricAxisWithSlots.hasEyeConstruction
      || biometricAxisWithSlots.hasBrowCharacter
      || biometricAxisWithSlots.hasNoseMouthTreatment
    const hasBody = biometricAxisWithSlots.hasBodyProportion
    useful = useful && ((hasFaceOrFeature && hasBody) || biometricAxisWithSlots.slotCoverage >= 3)
  }
  return {
    useful,
    weakCategories,
    relationHintRisk,
    detailRich,
    slotCoverage,
    contrastiveDistinctness,
    factualConflictPenalty,
  }
}

function isUsefulCreativeDraftCandidate(candidate = {}, context = {}) {
  const text = candidateSignalText(candidate)
  if (!text) return false
  if (isPlaceholderOnlyCreativeDraftText(text)) return false
  const signals = computeCandidatePrioritySignals(candidate, context)
  return Boolean(signals.useful)
}

function shouldPreferDetailTextForDisplay(summary = '', detailText = '') {
  const normalizedSummary = normalizeText(summary)
  const normalizedDetail = normalizeText(detailText)
  if (!normalizedDetail) return false
  if (!normalizedSummary) return true
  if (isPlaceholderOnlyCreativeDraftText(normalizedSummary)) return true
  const summarySignals = hasStylingAxisFromText(normalizedSummary)
  const detailSignals = hasStylingAxisFromText(normalizedDetail)
  const summaryTokenCount = textTokenCount(normalizedSummary)
  const detailTokenCount = textTokenCount(normalizedDetail)
  const summaryGenericOnly = (
    summarySignals.slotCoverage <= 2
    && summaryTokenCount <= 8
    && !PALETTE_FAMILY_RE.test(normalizedSummary)
  )
  const detailRicher = detailSignals.slotCoverage >= summarySignals.slotCoverage && detailTokenCount >= summaryTokenCount + 3
  return summaryGenericOnly && detailRicher
}

function resolvePrimaryCandidateReviewSummary(candidate = {}) {
  const summary = normalizeText(candidate?.views?.reviewSummary || '')
  const detailText = normalizeText(candidate?.value?.detailText || '')
  const structuredSummary = composeStructuredSlotReviewSummary(candidate, candidate?.slot)
  if (shouldPreferStructuredSlotsForDisplay(candidate, candidate?.slot)) {
    return normalizeStep3ReviewDisplayProse(structuredSummary)
  }
  if (shouldPreferDetailTextForDisplay(summary, detailText)) return normalizeStep3ReviewDisplayProse(detailText)
  return normalizeStep3ReviewDisplayProse(summary || detailText)
}

function addNonFactualLabels(candidate = {}) {
  const detailText = normalizeText(candidate?.value?.detailText || '')
  const contextHintKeys = asArray(candidate?.basedOn?.contextHintKeys)
  const hasRelationHint = RELATION_HINT_RE.test(detailText)
    || contextHintKeys.some((entry) => RELATION_HINT_RE.test(String(entry)))
  if (!hasRelationHint) return candidate
  return {
    ...candidate,
    evidenceLabels: uniq([
      ...asArray(candidate?.evidenceLabels),
      'non_factual_context',
      'design_brief_only',
      'relation_hint_used',
    ]),
    approvalBlockers: uniq([
      ...asArray(candidate?.approvalBlockers),
      'relation_hint_non_factual',
    ]),
    prohibitedUsage: withRequiredProhibitedUsage([
      ...asArray(candidate?.prohibitedUsage),
      'biometric_fact_inference',
      'age_classification',
      'authority_seed',
    ]),
    authorityLevel: normalizeAuthorityLevel(candidate?.authorityLevel),
  }
}

export function normalizeCreativeDraftCandidate(candidate = {}, context = {}) {
  const slot = normalizeSlot(candidate?.slot || context?.slot)
  const normalizedValue = normalizeCandidateValue(candidate?.value || {}, slot)
  const detailText = normalizeText(normalizedValue?.detailText || '')
  const reviewSummary = slot === 'biometric'
    ? neutralizeBiometricReviewPronouns(candidate?.views?.reviewSummary || detailText)
    : normalizeText(candidate?.views?.reviewSummary || detailText)
  const detailLevel = normalizeNameToken(candidate?.detailLevel) || classifyDetailLevel(detailText)
  const evidenceSupport = normalizeNameToken(candidate?.evidenceSupport) || 'none'
  const approvalBlockers = uniq([
    ...defaultApprovalBlockers(slot, detailText),
    ...asArray(candidate?.approvalBlockers).map((entry) => normalizeText(entry)),
  ])
  const weakHint = WEAK_STYLING_RE.test(detailText)
  const strength = normalizeNameToken(candidate?.strength) || classifyStrength({
    text: detailText,
    evidenceSupport,
    detailLevel,
    weak: weakHint,
  })
  const normalized = {
    candidateId: normalizeText(candidate?.candidateId) || buildCandidateId({
      ...candidate,
      value: normalizedValue,
    }, slot, context),
    slot,
    candidateKind: normalizeNameToken(candidate?.candidateKind) || 'concept_draft',
    candidateStatus: normalizeCandidateStatus(candidate?.candidateStatus),
    authorityLevel: normalizeAuthorityLevel(candidate?.authorityLevel),
    eligibleForApproval: Boolean(candidate?.eligibleForApproval),
    approvalBlockers,
    retiredReason: normalizeText(candidate?.retiredReason),
    sourceKind: normalizeSourceKind(candidate?.sourceKind),
    sourcePass: normalizeText(candidate?.sourcePass),
    sourceModel: normalizeText(candidate?.sourceModel),
    sourceRunId: normalizeText(candidate?.sourceRunId || context?.runId),
    createdAt: toIsoOrNow(candidate?.createdAt, context),
    strength,
    detailLevel,
    evidenceSupport,
    evidenceLabels: uniq(asArray(candidate?.evidenceLabels).map((entry) => normalizeText(entry).toLowerCase())),
    basedOn: normalizeBasedOn(candidate?.basedOn || {}),
    prohibitedUsage: withRequiredProhibitedUsage(candidate?.prohibitedUsage),
    value: normalizedValue,
    views: {
      reviewSummary,
      uiBadge: normalizeText(candidate?.views?.uiBadge || 'AI draft'),
      warningText: normalizeText(candidate?.views?.warningText),
    },
    enrichesSlot: normalizeSlot(candidate?.enrichesSlot || slot),
    promotedAt: normalizeText(candidate?.promotedAt),
    promotedBy: normalizeText(candidate?.promotedBy),
    approvedAuthoritySnapshot: candidate?.approvedAuthoritySnapshot && typeof candidate.approvedAuthoritySnapshot === 'object'
      ? candidate.approvedAuthoritySnapshot
      : null,
  }
  const boundaryDiagnostics = buildCreativeBoundaryDiagnostics(normalized, {
    ...context,
    slot,
  })
  const withBoundaryDiagnostics = {
    ...normalized,
    approvalBlockers: uniq([
      ...asArray(normalized.approvalBlockers),
      ...asArray(boundaryDiagnostics.approvalBlockers),
    ]),
    evidenceLabels: uniq([
      ...asArray(normalized.evidenceLabels),
      ...asArray(boundaryDiagnostics.evidenceLabels),
    ]),
    views: {
      ...normalized.views,
      warningText: joinWarningText([
        normalized?.views?.warningText,
        boundaryDiagnostics.warningText,
      ]),
    },
  }
  return addNonFactualLabels(withBoundaryDiagnostics)
}

function normalizeSlotContainer(slot = 'biometric', bucket = {}, context = {}) {
  const candidates = asArray(bucket?.candidates).map((candidate) => normalizeCreativeDraftCandidate({
    ...candidate,
    slot: candidate?.slot || slot,
  }, context))
  return {
    candidates,
    primaryReviewCandidateId: normalizeText(bucket?.primaryReviewCandidateId),
  }
}

export function createCreativeDraftSourceScriptHash(script = '') {
  return simpleHash(normalizeText(script || ''))
}

export function createEmptyCharacterSheetCreativeDrafts(character = {}, context = {}) {
  const timestamp = nowIso(context)
  return {
    schemaVersion: CREATIVE_DRAFTS_SCHEMA_VERSION,
    characterId: normalizeText(context?.characterId || character?.id || ''),
    characterName: normalizeText(context?.characterName || character?.name || ''),
    runId: normalizeText(context?.runId || ''),
    sourceScriptHash: normalizeText(context?.sourceScriptHash || ''),
    createdAt: timestamp,
    updatedAt: timestamp,
    biometric: {
      candidates: [],
      primaryReviewCandidateId: '',
    },
    styling: {
      candidates: [],
      primaryReviewCandidateId: '',
    },
    fullCharacter: {
      candidates: [],
      primaryReviewCandidateId: '',
    },
    diagnostics: {
      candidateCount: 0,
      blockedFromAuthority: true,
      lastPromotion: null,
      storagePolicy: {
        maxActiveCandidatesPerSlot: Number.isInteger(context?.maxActiveCandidatesPerSlot)
          ? context.maxActiveCandidatesPerSlot
          : 10,
        maxRetiredCandidatesPerSlot: Number.isInteger(context?.maxRetiredCandidatesPerSlot)
          ? context.maxRetiredCandidatesPerSlot
          : 20,
      },
    },
  }
}

function normalizeCreativeDraftsRoot(value = null, context = {}) {
  if (!value || typeof value !== 'object') {
    return createEmptyCharacterSheetCreativeDrafts(context?.character || {}, context)
  }
  const empty = createEmptyCharacterSheetCreativeDrafts(context?.character || {}, {
    ...context,
    characterId: value?.characterId || context?.characterId,
    characterName: value?.characterName || context?.characterName,
    runId: value?.runId || context?.runId,
    sourceScriptHash: value?.sourceScriptHash || context?.sourceScriptHash,
    now: value?.createdAt || context?.now,
  })
  return {
    ...empty,
    ...value,
    schemaVersion: CREATIVE_DRAFTS_SCHEMA_VERSION,
    characterId: normalizeText(value?.characterId || empty.characterId),
    characterName: normalizeText(value?.characterName || empty.characterName),
    runId: normalizeText(value?.runId || context?.runId || ''),
    sourceScriptHash: normalizeText(value?.sourceScriptHash || context?.sourceScriptHash || ''),
    createdAt: toIsoOrNow(value?.createdAt, context),
    updatedAt: toIsoOrNow(value?.updatedAt, context),
    biometric: normalizeSlotContainer('biometric', value?.biometric, context),
    styling: normalizeSlotContainer('styling', value?.styling, context),
    fullCharacter: normalizeSlotContainer('fullCharacter', value?.fullCharacter, context),
    diagnostics: {
      ...empty.diagnostics,
      ...(value?.diagnostics && typeof value.diagnostics === 'object' ? value.diagnostics : {}),
      blockedFromAuthority: true,
      storagePolicy: {
        ...empty.diagnostics.storagePolicy,
        ...(value?.diagnostics?.storagePolicy && typeof value.diagnostics.storagePolicy === 'object'
          ? value.diagnostics.storagePolicy
          : {}),
      },
    },
  }
}

function normalizePassOutputEntry(bucket = {}, characterName = '') {
  const token = normalizeNameToken(characterName)
  if (!token || !bucket || typeof bucket !== 'object') return null
  const direct = bucket?.[characterName]
  if (direct && typeof direct === 'object') {
    return {
      key: characterName,
      ...direct,
    }
  }
  const matched = Object.entries(bucket).find(([key]) => normalizeNameToken(key) === token)
  if (matched) {
    return {
      key: matched[0],
      ...(matched[1] && typeof matched[1] === 'object' ? matched[1] : {}),
    }
  }
  return null
}

function findCharacterPayloadByName(payload = {}, characterName = '') {
  const token = normalizeNameToken(characterName)
  if (!token) return {}
  if (payload && typeof payload === 'object' && normalizeNameToken(payload?.name) === token) return payload
  const list = asArray(payload?.characters)
  const matched = list.find((entry) => normalizeNameToken(entry?.name) === token)
  return matched && typeof matched === 'object' ? matched : {}
}

function findPass2RecoveryEntries(bucket = {}, characterName = '') {
  const token = normalizeNameToken(characterName)
  if (!token || !bucket || typeof bucket !== 'object') return []
  return Object.entries(bucket)
    .filter(([key, entry]) => {
      if (normalizeNameToken(key).startsWith(`${token}:`)) return true
      const itemKey = normalizeNameToken(entry?.itemKey || '')
      if (itemKey.startsWith(`${token}:`)) return true
      const payloadCharacterName = normalizeNameToken(entry?.payload?.characterName || entry?.characterName || '')
      return payloadCharacterName === token
    })
    .map(([key, entry]) => ({ key, ...(entry && typeof entry === 'object' ? entry : {}) }))
}

function composeBiometricRecoveryDetail(payload = {}) {
  const face = normalizeText(payload?.faceStructureHintEn)
  const eyes = normalizeText(payload?.eyeConstructionHintEn)
  const brows = normalizeText(payload?.browHintEn)
  const noseMouth = normalizeText(payload?.noseMouthHintEn)
  const body = normalizeText(payload?.bodyFrameHintEn)
  const age = normalizeText(payload?.ageBandHintEn)
  const markers = asArray(payload?.distinctiveMarkers).map((entry) => normalizeText(entry)).filter(Boolean)
  const faceClause = face
  const featureClause = [eyes, brows, noseMouth].filter(Boolean).join(', ')
  const bodyClause = [body, age].filter(Boolean).join(', ')
  return [faceClause, featureClause, bodyClause, markers.join(', ')].filter(Boolean).join('. ')
}

function buildPassCandidate({
  slot = 'fullCharacter',
  candidateKind = 'pass_retained_candidate',
  sourceKind = 'pass_synthesis',
  sourcePass = '',
  sourceModel = '',
  sourceRunId = '',
  text = '',
  evidenceBlockIds = [],
  evidenceLabels = [],
  approvalBlockers = [],
  basedOn = {},
  strength = '',
  detailLevel = '',
  evidenceSupport = 'indirect',
  eligibleForApproval = false,
  enrichesSlot = '',
  context = {},
  value = {},
} = {}) {
  const normalizedText = normalizeText(text)
  const slotName = normalizeSlot(slot)
  return normalizeCreativeDraftCandidate({
    slot: slotName,
    candidateKind,
    candidateStatus: 'review_only',
    authorityLevel: 'non_canonical',
    eligibleForApproval,
    approvalBlockers,
    sourceKind,
    sourcePass,
    sourceModel,
    sourceRunId,
    strength,
    detailLevel,
    evidenceSupport,
    evidenceLabels,
    basedOn: {
      scriptBlockIds: asArray(evidenceBlockIds).filter(Number.isInteger),
      ...basedOn,
    },
    prohibitedUsage: REQUIRED_PROHIBITED_USAGE,
    value: {
      detailText: normalizedText,
      ...value,
    },
    views: {
      reviewSummary: normalizedText,
      uiBadge: 'AI draft',
      warningText: approvalBlockers.length > 0
        ? `Review-only candidate: ${approvalBlockers.join(', ')}`
        : '',
    },
    enrichesSlot: enrichesSlot || slotName,
  }, context)
}

function pass1SourceEvidenceLabels(candidate = {}, baseLabels = []) {
  const sourceEvidenceKind = normalizeNameToken(candidate?.sourceEvidenceKind || '')
  const ownerStatus = normalizeNameToken(candidate?.ownerStatus || '')
  return uniq([
    ...asArray(baseLabels).map((entry) => normalizeText(entry).toLowerCase()),
    sourceEvidenceKind,
    sourceEvidenceKind ? 'source_backed_visual_evidence' : '',
    ownerStatus === 'review_only' ? 'review_only_source_visual' : '',
  ].filter(Boolean))
}

function pass1SourceContextKeys(candidate = {}) {
  const sceneIds = asArray(candidate?.sceneIds || candidate?.evidenceScenes)
    .map((entry) => normalizeText(entry))
    .filter(Boolean)
  return uniq([
    normalizeText(candidate?.sourceEvidenceKind)
      ? `sourceEvidenceKind:${normalizeText(candidate.sourceEvidenceKind)}`
      : '',
    normalizeText(candidate?.ownerStatus)
      ? `ownerStatus:${normalizeText(candidate.ownerStatus)}`
      : '',
    ...sceneIds.map((sceneId) => `sceneId:${sceneId}`),
  ].filter(Boolean))
}

function normalizeCreativeStylingLaneCandidateKind(value = '') {
  const normalized = normalizeNameToken(value)
  if (CREATIVE_STYLING_GENERATION_ALLOWED_KINDS.has(normalized)) return normalized
  return 'concept_draft'
}

function normalizeCreativeStylingLaneRawCandidate(candidate = {}) {
  return {
    candidateKind: normalizeCreativeStylingLaneCandidateKind(candidate?.candidateKind || candidate?.kind || ''),
    reviewSummary: normalizeText(candidate?.reviewSummary || candidate?.summary || ''),
    detailText: normalizeText(candidate?.detailText || candidate?.description || ''),
    hairAxis: normalizeText(candidate?.hairAxis || candidate?.hair_axis || candidate?.stylingSlots?.hairAxis || candidate?.stylingSlots?.hair_axis || ''),
    garmentSilhouetteAxis: normalizeText(
      candidate?.garmentSilhouetteAxis
      || candidate?.garment_silhouette_axis
      || candidate?.garmentSilhouette
      || candidate?.stylingSlots?.garmentSilhouette
      || candidate?.stylingSlots?.garment_silhouette_axis
      || ''
    ),
    paletteFamily: normalizeText(candidate?.paletteFamily || candidate?.palette_family || candidate?.stylingSlots?.paletteFamily || candidate?.stylingSlots?.palette_family || ''),
    invariantDesignNotes: normalizeText(candidate?.invariantDesignNotes || candidate?.invariant_design_notes || candidate?.stylingSlots?.invariantDesignNotes || candidate?.stylingSlots?.invariant_design_notes || ''),
    removableLayerNotes: uniq(
      asArray(candidate?.removableLayerNotes || candidate?.removable_layer_notes).map((entry) => normalizeText(entry)).filter(Boolean)
    ),
    variantNotes: uniq(
      asArray(candidate?.variantNotes || candidate?.variant_notes).map((entry) => normalizeText(entry)).filter(Boolean)
    ),
    rationaleEn: normalizeText(candidate?.rationaleEn || candidate?.rationale || ''),
  }
}

function composeCreativeStylingDetailText(raw = {}) {
  const primary = normalizeText(raw?.detailText || '')
  if (primary) return primary
  const composed = [
    normalizeText(raw?.hairAxis || ''),
    normalizeText(raw?.garmentSilhouetteAxis || ''),
    normalizeText(raw?.paletteFamily || ''),
    normalizeText(raw?.invariantDesignNotes || ''),
  ].filter(Boolean).join(', ')
  if (composed) return composed
  return normalizeText(raw?.reviewSummary || '')
}

export function generateCreativeStylingDraftCandidates(context = {}) {
  const generatedOutput = context?.generatedOutput && typeof context.generatedOutput === 'object'
    ? context.generatedOutput
    : {}
  const rawCandidates = asArray(generatedOutput?.candidates)
  const promptVersion = normalizeText(context?.promptVersion || generatedOutput?.promptVersion || '')
  return rawCandidates
    .map((rawCandidate) => normalizeCreativeStylingLaneRawCandidate(rawCandidate))
    .map((rawCandidate) => {
      const detailText = composeCreativeStylingDetailText(rawCandidate)
      if (!detailText) return null
      const placeholderOnly = isPlaceholderOnlyCreativeDraftText(detailText)
      const weakStyling = weakCandidateCategories({
        slot: 'styling',
        views: { reviewSummary: detailText },
        value: { detailText },
        evidenceLabels: ['style_default'],
        approvalBlockers: [],
      }, { slot: 'styling' })
      const hasSecondaryAxis = Boolean(rawCandidate.paletteFamily || rawCandidate.invariantDesignNotes)
      const approvalBlockers = uniq([
        'review_required',
        placeholderOnly ? 'low_info' : '',
        !hasSecondaryAxis ? 'missing_palette_or_invariant_axis' : '',
        ...weakStyling,
      ])
      const candidate = buildPassCandidate({
        slot: 'styling',
        candidateKind: placeholderOnly ? 'weak_hint_candidate' : rawCandidate.candidateKind,
        sourceKind: 'creative_generation',
        sourcePass: CREATIVE_STYLING_LANE_PASS_ID,
        sourceModel: normalizeText(context?.sourceModel || generatedOutput?.sourceModel || ''),
        sourceRunId: normalizeText(context?.sourceRunId || context?.runId || generatedOutput?.sourceRunId || ''),
        text: detailText,
        evidenceLabels: uniq([
          'review_only',
          'non_canonical',
          'style_default',
          placeholderOnly ? 'weak_hint' : '',
          rawCandidate.candidateKind === 'contrastive_design_candidate' ? 'contrastive_design' : '',
        ]),
        approvalBlockers,
        evidenceSupport: 'none',
        eligibleForApproval: false,
        basedOn: {
          contextHintKeys: uniq([
            'genreWorldTone',
            'rolePersonalityHints',
            'sceneContextHints',
            'castContrastBrief',
          ]),
          designDefaultVersion: promptVersion || 'creative_styling_lane_v1',
          styleDefaultProfile: normalizeText(context?.designBrief?.styleFamily || ''),
        },
        value: {
          stylingSlots: {
            hairAxis: rawCandidate.hairAxis,
            garmentSilhouette: rawCandidate.garmentSilhouetteAxis,
            paletteFamily: rawCandidate.paletteFamily,
            invariantDesignNotes: rawCandidate.invariantDesignNotes,
          },
          removableLayerNotes: rawCandidate.removableLayerNotes,
          variantNotes: rawCandidate.variantNotes,
        },
        context,
      })
      return {
        ...candidate,
        views: {
          reviewSummary: normalizeText(rawCandidate.reviewSummary || candidate?.views?.reviewSummary || detailText),
          uiBadge: 'AI draft - review only',
          warningText: joinWarningText([
            'Creative styling proposal. Not official authority.',
            candidate?.views?.warningText,
          ]),
        },
      }
    })
    .filter(Boolean)
}

function collectPass1Candidates(character = {}, context = {}) {
  const pipelineState = context?.pipelineState && typeof context.pipelineState === 'object'
    ? context.pipelineState
    : {}
  const passBucket = pipelineState?.passOutputs?.pass_1a_character_evidence || {}
  const passEntry = normalizePassOutputEntry(passBucket, context?.characterName || character?.name || '')
  const payloadCharacter = findCharacterPayloadByName(passEntry?.payload || {}, context?.characterName || character?.name || '')
  const recurringDefaultCandidates = asArray(payloadCharacter?.recurringDefaultCandidates)
  const removableLayerCandidates = asArray(payloadCharacter?.removableLayerCandidates)

  const stylingCandidates = []
  recurringDefaultCandidates.forEach((candidate) => {
    const text = normalizeText(candidate?.description_en)
    if (!text) return
    const weak = WEAK_STYLING_RE.test(text) || text.split(/\s+/).filter(Boolean).length <= 4
    stylingCandidates.push(buildPassCandidate({
      slot: 'styling',
      candidateKind: weak ? 'weak_hint_candidate' : 'pass_retained_candidate',
      sourceKind: 'pass_evidence',
      sourcePass: 'pass_1a_character_evidence',
      sourceModel: normalizeText(passEntry?.sourceModel || ''),
      sourceRunId: normalizeText(context?.runId || ''),
      text,
      evidenceBlockIds: candidate?.evidenceBlockIds,
      evidenceLabels: pass1SourceEvidenceLabels(candidate, ['review_only', 'non_canonical', weak ? 'weak_candidate' : 'pass_retained']),
      approvalBlockers: weak
        ? ['low_info', 'missing_palette_or_invariant_axis']
        : ['review_required'],
      detailLevel: weak ? 'low' : '',
      strength: weak ? 'weak' : '',
      evidenceSupport: asArray(candidate?.evidenceBlockIds).length > 0 ? 'direct' : 'indirect',
      eligibleForApproval: false,
      basedOn: {
        contextHintKeys: uniq([
          ...asArray(candidate?.contextHintKeys).map((entry) => normalizeText(entry)),
          ...pass1SourceContextKeys(candidate),
        ]),
      },
      value: {
        stylingSlots: {
          garmentSilhouette: text,
        },
      },
      context,
    }))
  })

  removableLayerCandidates.forEach((candidate) => {
    const text = normalizeText(candidate?.description_en)
    if (!text) return
    stylingCandidates.push(buildPassCandidate({
      slot: 'styling',
      candidateKind: 'pass_retained_candidate',
      sourceKind: 'pass_evidence',
      sourcePass: 'pass_1a_character_evidence',
      sourceModel: normalizeText(passEntry?.sourceModel || ''),
      sourceRunId: normalizeText(context?.runId || ''),
      text,
      evidenceBlockIds: candidate?.evidenceBlockIds,
      evidenceLabels: pass1SourceEvidenceLabels(candidate, ['review_only', 'non_canonical', 'removable_layer']),
      approvalBlockers: ['removable_layer_only'],
      evidenceSupport: asArray(candidate?.evidenceBlockIds).length > 0 ? 'direct' : 'indirect',
      eligibleForApproval: false,
      basedOn: {
        contextHintKeys: pass1SourceContextKeys(candidate),
      },
      value: {
        removableLayerNotes: [text],
        stylingSlots: {},
      },
      context,
    }))
  })

  return stylingCandidates
}

function hasPass1SourceBackedVisualEvidence(candidate = {}) {
  const labels = asArray(candidate?.evidenceLabels).map((entry) => normalizeNameToken(entry))
  const contextHints = asArray(candidate?.basedOn?.contextHintKeys).map((entry) => normalizeText(entry))
  const sourcePass = normalizeText(candidate?.sourcePass)
  const hasSourceKind = labels.includes('short_script_explicit_visual_block')
    || labels.includes('source_backed_visual_evidence')
    || contextHints.some((entry) => /^sourceEvidenceKind:short_script_explicit_visual_block$/i.test(entry))
  const hasScriptEvidence = asArray(candidate?.basedOn?.scriptBlockIds).length > 0
    || normalizeNameToken(candidate?.evidenceSupport) === 'direct'
  const retainedPass1Evidence = labels.some((label) => (
    label === 'removable_layer'
    || label === 'pass_retained'
    || label === 'weak_candidate'
  ))
  return sourcePass === 'pass_1a_character_evidence'
    && hasScriptEvidence
    && (hasSourceKind || retainedPass1Evidence)
}

function sourceBackedVisualReviewScore(candidate = {}) {
  const status = normalizeCandidateStatus(candidate?.candidateStatus)
  const text = normalizeText(candidate?.views?.reviewSummary || candidate?.value?.detailText || '')
  return (
    (status === 'review_only' ? 1000 : (status === 'draft' ? 800 : 200))
    + (hasPass1SourceBackedVisualEvidence(candidate) ? 500 : 0)
    + Math.min(text.length, 240)
    + asArray(candidate?.basedOn?.scriptBlockIds).length * 20
  )
}

function truncateReviewCueText(value = '', maxChars = 220) {
  const text = normalizeStep3ReviewDisplayProse(value)
  if (!text) return ''
  if (text.length <= maxChars) return text
  return `${text.slice(0, Math.max(0, maxChars - 3)).trim()}...`
}

export function getSourceBackedReviewDisplayCandidate(character = {}, slot = 'styling', context = {}) {
  const normalizedSlot = normalizeSlot(slot)
  const drafts = normalizeCreativeDraftsRoot(character?.characterSheetCreativeDrafts, {
    ...context,
    character,
    characterId: context?.characterId || character?.id || '',
    characterName: context?.characterName || character?.name || '',
    detailTier: context?.detailTier || character?.characterSheetPrincipleState?.detailTier || '',
  })
  const candidates = asArray(drafts?.[normalizedSlot]?.candidates)
    .map((candidate) => normalizeCreativeDraftCandidate({
      ...candidate,
      slot: normalizedSlot,
    }, context))
    .filter((candidate) => hasPass1SourceBackedVisualEvidence(candidate))
    .sort((left, right) => sourceBackedVisualReviewScore(right) - sourceBackedVisualReviewScore(left))
  const selected = candidates.slice(0, 2)
  const displayText = selected
    .map((candidate) => truncateReviewCueText(
      resolvePrimaryCandidateReviewSummary(candidate)
      || candidate?.value?.detailText
      || ''
    ))
    .filter(Boolean)
    .join(' ')
  if (!displayText) {
    return {
      hasCandidate: false,
      reviewSummary: '',
      candidates: [],
    }
  }
  return {
    hasCandidate: true,
    reviewSummary: `Source-backed review cue: ${displayText}`,
    displayProvenance: 'pass_1a_source_visual_review_only',
    sourcePass: 'pass_1a_character_evidence',
    candidateIds: selected.map((candidate) => normalizeText(candidate?.candidateId)).filter(Boolean),
    evidenceBlockIds: uniq(selected.flatMap((candidate) => asArray(candidate?.basedOn?.scriptBlockIds))).filter(Number.isInteger),
    candidates: selected,
  }
}

function collectPass2Candidates(character = {}, context = {}) {
  const pipelineState = context?.pipelineState && typeof context.pipelineState === 'object'
    ? context.pipelineState
    : {}
  const passBucket = pipelineState?.passOutputs?.pass_2_character_synthesis || {}
  const passEntry = normalizePassOutputEntry(passBucket, context?.characterName || character?.name || '')
  const payload = passEntry?.payload && typeof passEntry.payload === 'object' ? passEntry.payload : {}
  const characterSheet = payload?.characterSheet && typeof payload.characterSheet === 'object'
    ? payload.characterSheet
    : payload

  const stylingTexts = uniq([
    normalizeText(characterSheet?.base_styling_core_en),
    normalizeText(characterSheet?.styling_description_en),
  ]).filter(Boolean)
  const biometricTexts = uniq([
    normalizeText(characterSheet?.biometric_description_en),
  ]).filter(Boolean)

  const stylingCandidates = stylingTexts.map((text) => {
    const weak = WEAK_STYLING_RE.test(text) || text.split(/\s+/).filter(Boolean).length <= 4
    return buildPassCandidate({
      slot: 'styling',
      candidateKind: 'pass_retained_candidate',
      sourceKind: 'pass_synthesis',
      sourcePass: 'pass_2_character_synthesis',
      sourceRunId: normalizeText(context?.runId || ''),
      text,
      evidenceLabels: ['review_only', 'non_canonical', weak ? 'weak_candidate' : 'pass_retained'],
      approvalBlockers: weak
        ? ['low_info', 'missing_palette_or_invariant_axis']
        : ['review_required'],
      strength: weak ? 'weak' : '',
      detailLevel: weak ? 'low' : '',
      evidenceSupport: 'indirect',
      eligibleForApproval: false,
      value: {
        stylingSlots: {
          garmentSilhouette: text,
        },
      },
      context,
    })
  })

  const biometricCandidates = biometricTexts.map((text) => buildPassCandidate({
    slot: 'biometric',
    candidateKind: 'pass_retained_candidate',
    sourceKind: 'pass_synthesis',
    sourcePass: 'pass_2_character_synthesis',
    sourceRunId: normalizeText(context?.runId || ''),
    text,
    evidenceLabels: ['review_only', 'non_canonical', 'pass_retained'],
    approvalBlockers: defaultApprovalBlockers('biometric', text),
    evidenceSupport: 'indirect',
    eligibleForApproval: false,
    context,
  }))

  const fullCharacterCandidates = (
    stylingTexts.length > 0 && biometricTexts.length > 0
  )
    ? [buildPassCandidate({
      slot: 'fullCharacter',
      candidateKind: 'concept_draft',
      sourceKind: 'pass_synthesis',
      sourcePass: 'pass_2_character_synthesis',
      sourceRunId: normalizeText(context?.runId || ''),
      text: `Biometric: ${biometricTexts[0]} Styling: ${stylingTexts[0]}`,
      evidenceLabels: ['review_only', 'non_canonical', 'concept_draft'],
      approvalBlockers: ['full_character_preview_only'],
      evidenceSupport: 'mixed',
      eligibleForApproval: false,
      context,
    })]
    : []

  return {
    stylingCandidates,
    biometricCandidates,
    fullCharacterCandidates,
  }
}

function collectPass2rCandidates(character = {}, context = {}) {
  const pipelineState = context?.pipelineState && typeof context.pipelineState === 'object'
    ? context.pipelineState
    : {}
  const passBucket = pipelineState?.passOutputs?.pass_2r_biometric_recovery || {}
  const entries = findPass2RecoveryEntries(passBucket, context?.characterName || character?.name || '')
  const candidates = []
  entries.forEach((entry) => {
    const payload = entry?.payload && typeof entry.payload === 'object' ? entry.payload : {}
    const detailText = composeBiometricRecoveryDetail(payload)
    if (!detailText) return
    const isContrastive = normalizeNameToken(entry?.key || '').includes(':contrastive:')
      || normalizeNameToken(payload?.route || '').includes('contrastive')
    const detectedKeys = [
      normalizeText(payload?.faceStructureHintEn) ? 'faceStructureHintEn' : '',
      normalizeText(payload?.eyeConstructionHintEn) ? 'eyeConstructionHintEn' : '',
      normalizeText(payload?.browHintEn) ? 'browHintEn' : '',
      normalizeText(payload?.noseMouthHintEn) ? 'noseMouthHintEn' : '',
      normalizeText(payload?.bodyFrameHintEn) ? 'bodyFrameHintEn' : '',
      normalizeText(payload?.ageBandHintEn) ? 'ageBandHintEn' : '',
    ].filter(Boolean)
    candidates.push(buildPassCandidate({
      slot: 'biometric',
      candidateKind: isContrastive ? 'contrastive_design_candidate' : 'enrichment_only_candidate',
      sourceKind: 'pass_2r_recovery',
      sourcePass: 'pass_2r_biometric_recovery',
      sourceRunId: normalizeText(context?.runId || ''),
      text: detailText,
      evidenceLabels: uniq([
        'review_only',
        'non_canonical',
        'enrichment_only',
        isContrastive ? 'contrastive_design' : '',
      ]),
      approvalBlockers: ['enrichment_only_not_authority'],
      evidenceSupport: 'indirect',
      eligibleForApproval: false,
      enrichesSlot: 'biometric',
      basedOn: {
        detectedStateKeys: detectedKeys,
      },
      value: {
        biometricSlots: {
          faceStructureHintEn: normalizeText(payload?.faceStructureHintEn),
          eyeConstructionHintEn: normalizeText(payload?.eyeConstructionHintEn),
          browHintEn: normalizeText(payload?.browHintEn),
          noseMouthHintEn: normalizeText(payload?.noseMouthHintEn),
          bodyFrameHintEn: normalizeText(payload?.bodyFrameHintEn),
          ageBandHintEn: normalizeText(payload?.ageBandHintEn),
        },
      },
      context,
    }))
  })
  return candidates
}

function collectBiometricInfluenceFallback(character = {}, context = {}) {
  const influence = character?.biometric2rInfluence && typeof character.biometric2rInfluence === 'object'
    ? character.biometric2rInfluence
    : null
  if (!influence) return []
  const detailText = normalizeText(influence?.recoveredBiometric)
  if (!detailText) return []
  return [buildPassCandidate({
    slot: 'biometric',
    candidateKind: 'enrichment_only_candidate',
    sourceKind: 'pass_2r_recovery',
    sourcePass: 'pass_2r_biometric_recovery',
    sourceRunId: normalizeText(context?.runId || ''),
    text: detailText,
    evidenceLabels: ['review_only', 'non_canonical', 'enrichment_only'],
    approvalBlockers: ['enrichment_only_not_authority'],
    evidenceSupport: 'indirect',
    eligibleForApproval: false,
    enrichesSlot: 'biometric',
    basedOn: {
      detectedStateKeys: Object.keys(influence?.recoveredSlots || {}),
      contextHintKeys: normalizeText(influence?.peerName) ? [`contrastive_peer:${normalizeText(influence.peerName)}`] : [],
    },
    value: {
      biometricSlots: influence?.recoveredSlots && typeof influence.recoveredSlots === 'object'
        ? influence.recoveredSlots
        : {},
    },
    context,
  })]
}

function collectCreativeStylingLaneCandidates(character = {}, context = {}) {
  const pipelineState = context?.pipelineState && typeof context.pipelineState === 'object'
    ? context.pipelineState
    : {}
  const passBucket = pipelineState?.passOutputs?.[CREATIVE_STYLING_LANE_PASS_ID] || {}
  const passEntry = normalizePassOutputEntry(passBucket, context?.characterName || character?.name || '')
  const payload = passEntry?.payload && typeof passEntry.payload === 'object' ? passEntry.payload : {}
  const generationContext = buildCreativeStylingGenerationContext(character, {
    ...context,
    characterEvidence: payload?.characterEvidence || context?.characterEvidence || {},
    promptVersion: payload?.promptVersion || context?.promptVersion || '',
  })
  const generatedCandidates = generateCreativeStylingDraftCandidates({
    ...generationContext,
    generatedOutput: payload?.generated && typeof payload.generated === 'object' ? payload.generated : payload,
    sourceRunId: normalizeText(payload?.sourceRunId || context?.runId || ''),
    sourceModel: normalizeText(payload?.sourceModel || context?.sourceModel || ''),
    promptVersion: normalizeText(payload?.promptVersion || generationContext?.promptVersion || ''),
  })
  return generatedCandidates
}

export function collectCreativeDraftCandidates(character = {}, context = {}) {
  const normalizedContext = {
    ...context,
    characterName: normalizeText(context?.characterName || character?.name || ''),
    characterId: normalizeText(context?.characterId || character?.id || ''),
    sourceScriptHash: normalizeText(context?.sourceScriptHash || ''),
    detailTier: normalizeText(context?.detailTier || character?.characterSheetPrincipleState?.detailTier || ''),
  }
  const base = createEmptyCharacterSheetCreativeDrafts(character, normalizedContext)
  const pass1StylingCandidates = collectPass1Candidates(character, normalizedContext)
  const pass2 = collectPass2Candidates(character, normalizedContext)
  const pass2rCandidates = collectPass2rCandidates(character, normalizedContext)
  const fallback2rCandidates = collectBiometricInfluenceFallback(character, normalizedContext)
  const creativeStylingLaneCandidates = collectCreativeStylingLaneCandidates(character, normalizedContext)

  base.biometric.candidates = [
    ...pass2.biometricCandidates,
    ...pass2rCandidates,
    ...fallback2rCandidates,
  ]
  base.styling.candidates = [
    ...pass1StylingCandidates,
    ...pass2.stylingCandidates,
    ...creativeStylingLaneCandidates,
  ]
  base.fullCharacter.candidates = [
    ...pass2.fullCharacterCandidates,
  ]
  return rankCreativeDraftCandidates(base, normalizedContext)
}

function candidateRank(candidate = {}, context = {}) {
  const status = normalizeCandidateStatus(candidate?.candidateStatus)
  const strength = normalizeNameToken(candidate?.strength || '')
  const detail = normalizeNameToken(candidate?.detailLevel || '')
  const approvalBlockers = asArray(candidate?.approvalBlockers).length
  const signals = computeCandidatePrioritySignals(candidate, context)
  const sourceBackedVisualBoost = hasPass1SourceBackedVisualEvidence(candidate) ? 220 : 0
  const usefulBoost = signals.useful ? 160 : -160
  const detailRichBoost = signals.detailRich ? 60 : 0
  const slotCoverageBoost = (Number.isFinite(signals.slotCoverage) ? signals.slotCoverage : 0) * 30
  const contrastiveBoost = (Number.isFinite(signals.contrastiveDistinctness) ? signals.contrastiveDistinctness : 0) * 20
  const factualConflictPenalty = (Number.isFinite(signals.factualConflictPenalty) ? signals.factualConflictPenalty : 0) * 40
  return (
    (CANDIDATE_STATUS_WEIGHT[status] || 0) * 1000
    + (candidate?.eligibleForApproval ? 400 : 0)
    + (STRENGTH_WEIGHT[strength] || 0) * 40
    + (DETAIL_LEVEL_WEIGHT[detail] || 0) * 30
    + sourceBackedVisualBoost
    + usefulBoost
    + detailRichBoost
    + slotCoverageBoost
    + contrastiveBoost
    - factualConflictPenalty
    - approvalBlockers * 5
    + parseCandidateTimestamp(candidate?.createdAt) / 1000000000000
  )
}

function dedupeCandidates(candidates = [], context = {}) {
  const byKey = new Map()
  candidates.forEach((candidate) => {
    const key = [
      normalizeSlot(candidate?.slot),
      normalizeText(candidate?.sourcePass).toLowerCase(),
      normalizeSourceKind(candidate?.sourceKind),
      normalizeText(candidate?.value?.detailText).toLowerCase(),
      normalizeText(candidate?.sourceScriptHash || ''),
    ].join('::')
    const existing = byKey.get(key)
    if (!existing || candidateRank(candidate, context) > candidateRank(existing, context)) {
      byKey.set(key, candidate)
    }
  })
  return [...byKey.values()]
}

function markCandidateAsStale(candidate = {}) {
  const status = normalizeCandidateStatus(candidate?.candidateStatus)
  if (status === 'promoted') return candidate
  return {
    ...candidate,
    candidateStatus: 'retired',
    eligibleForApproval: false,
    retiredReason: 'source_script_changed',
    approvalBlockers: uniq([
      ...asArray(candidate?.approvalBlockers),
      'source_script_changed',
    ]),
  }
}

function clampCandidatesByPolicy(candidates = [], policy = {}, context = {}) {
  const maxActive = Number.isInteger(policy?.maxActiveCandidatesPerSlot) ? policy.maxActiveCandidatesPerSlot : 10
  const maxRetired = Number.isInteger(policy?.maxRetiredCandidatesPerSlot) ? policy.maxRetiredCandidatesPerSlot : 20
  const ordered = [...candidates].sort((left, right) => candidateRank(right, context) - candidateRank(left, context))
  const active = []
  const retired = []
  ordered.forEach((candidate) => {
    const status = normalizeCandidateStatus(candidate?.candidateStatus)
    if (status === 'retired') {
      retired.push(candidate)
      return
    }
    if (active.length < maxActive) {
      active.push(candidate)
      return
    }
    retired.push({
      ...candidate,
      candidateStatus: 'retired',
      eligibleForApproval: false,
      retiredReason: candidate?.retiredReason || 'superseded_by_better_candidate',
      approvalBlockers: uniq([
        ...asArray(candidate?.approvalBlockers),
        'superseded_by_better_candidate',
      ]),
    })
  })
  return [
    ...active,
    ...retired.slice(0, maxRetired),
  ]
}

function pickPrimaryReviewCandidateId(candidates = [], context = {}) {
  const reviewEligible = candidates
    .filter((candidate) => (
      normalizeCandidateStatus(candidate?.candidateStatus) === 'review_only'
      && isUsefulCreativeDraftCandidate(candidate, context)
    ))
    .sort((left, right) => candidateRank(right, context) - candidateRank(left, context))
  if (reviewEligible.length > 0) return normalizeText(reviewEligible[0]?.candidateId)
  const draftEligible = candidates
    .filter((candidate) => (
      normalizeCandidateStatus(candidate?.candidateStatus) === 'draft'
      && isUsefulCreativeDraftCandidate(candidate, context)
    ))
    .sort((left, right) => candidateRank(right, context) - candidateRank(left, context))
  if (draftEligible.length > 0) return normalizeText(draftEligible[0]?.candidateId)
  return ''
}

function collectThinVisibleSummaryDiagnostics(candidates = [], slot = 'biometric') {
  return asArray(candidates)
    .filter((candidate) => shouldPreferStructuredSlotsForDisplay(candidate, slot))
    .map((candidate) => ({
      candidateId: normalizeText(candidate?.candidateId || ''),
      slot: normalizeSlot(slot || candidate?.slot),
      code: 'rich_structured_slots_thin_visible_summary',
      displayProvenance: 'derived_from_structured_draft_slots',
      structuredSlotCoverage: candidateStructuredSlotProfile(candidate, slot).coverage,
    }))
    .filter((entry) => entry.candidateId)
}

export function rankCreativeDraftCandidates(drafts = {}, context = {}) {
  const normalized = normalizeCreativeDraftsRoot(drafts, context)
  const usefulCandidateCountBySlot = {}
  const primaryReviewCandidateIdBySlot = {}
  const hasUsefulPrimaryCandidateBySlot = {}
  const thinVisibleSummaryBySlot = {}
  CREATIVE_DRAFT_SLOTS.forEach((slot) => {
    const normalizedCandidates = dedupeCandidates(
      asArray(normalized?.[slot]?.candidates)
        .map((candidate) => normalizeCreativeDraftCandidate({
          ...candidate,
          slot,
        }, context))
    , context)
    const clamped = clampCandidatesByPolicy(normalizedCandidates, normalized?.diagnostics?.storagePolicy, context)
    const primaryReviewCandidateId = pickPrimaryReviewCandidateId(clamped, context)
    usefulCandidateCountBySlot[slot] = clamped.filter((candidate) => isUsefulCreativeDraftCandidate(candidate, context)).length
    primaryReviewCandidateIdBySlot[slot] = primaryReviewCandidateId
    hasUsefulPrimaryCandidateBySlot[slot] = Boolean(primaryReviewCandidateId)
    thinVisibleSummaryBySlot[slot] = collectThinVisibleSummaryDiagnostics(clamped, slot)
    normalized[slot] = {
      candidates: clamped,
      primaryReviewCandidateId,
    }
  })
  normalized.diagnostics = {
    ...(normalized?.diagnostics && typeof normalized.diagnostics === 'object' ? normalized.diagnostics : {}),
    blockedFromAuthority: true,
    candidateCount: CREATIVE_DRAFT_SLOTS
      .map((slot) => asArray(normalized?.[slot]?.candidates).length)
      .reduce((sum, count) => sum + count, 0),
    usefulCandidateCount: CREATIVE_DRAFT_SLOTS
      .map((slot) => usefulCandidateCountBySlot[slot] || 0)
      .reduce((sum, count) => sum + count, 0),
    hasUsefulPrimaryCandidate: CREATIVE_DRAFT_SLOTS.some((slot) => Boolean(hasUsefulPrimaryCandidateBySlot[slot])),
    usefulCandidateCountBySlot,
    primaryReviewCandidateIdBySlot,
    hasUsefulPrimaryCandidateBySlot,
    thinVisibleSummaryBySlot,
    thinVisibleSummaryCount: CREATIVE_DRAFT_SLOTS
      .map((slot) => asArray(thinVisibleSummaryBySlot[slot]).length)
      .reduce((sum, count) => sum + count, 0),
  }
  normalized.updatedAt = nowIso(context)
  return normalized
}

export function mergeCharacterSheetCreativeDrafts(previousDrafts = null, nextDrafts = null, context = {}) {
  const previous = normalizeCreativeDraftsRoot(previousDrafts, context)
  const next = normalizeCreativeDraftsRoot(nextDrafts, context)
  const currentScriptHash = normalizeText(context?.sourceScriptHash || next?.sourceScriptHash || previous?.sourceScriptHash || '')
  const merged = normalizeCreativeDraftsRoot(previous, {
    ...context,
    sourceScriptHash: currentScriptHash,
    now: nowIso(context),
  })

  CREATIVE_DRAFT_SLOTS.forEach((slot) => {
    const previousCandidates = asArray(previous?.[slot]?.candidates).map((candidate) => normalizeCreativeDraftCandidate({
      ...candidate,
      slot,
    }, context))
    const stalePreviousCandidates = (
      currentScriptHash
      && normalizeText(previous?.sourceScriptHash)
      && normalizeText(previous?.sourceScriptHash) !== currentScriptHash
    )
      ? previousCandidates.map(markCandidateAsStale)
      : previousCandidates
    const nextCandidates = asArray(next?.[slot]?.candidates).map((candidate) => normalizeCreativeDraftCandidate({
      ...candidate,
      slot,
    }, context))
    merged[slot] = {
      candidates: [
        ...stalePreviousCandidates,
        ...nextCandidates,
      ],
      primaryReviewCandidateId: '',
    }
  })

  merged.schemaVersion = CREATIVE_DRAFTS_SCHEMA_VERSION
  merged.characterId = normalizeText(context?.characterId || merged?.characterId || '')
  merged.characterName = normalizeText(context?.characterName || merged?.characterName || '')
  merged.runId = normalizeText(context?.runId || next?.runId || previous?.runId || merged?.runId || '')
  merged.sourceScriptHash = currentScriptHash
  merged.createdAt = toIsoOrNow(previous?.createdAt || next?.createdAt, context)
  merged.updatedAt = nowIso(context)
  merged.diagnostics = {
    ...(merged?.diagnostics && typeof merged.diagnostics === 'object' ? merged.diagnostics : {}),
    blockedFromAuthority: true,
    storagePolicy: {
      maxActiveCandidatesPerSlot: Number.isInteger(context?.maxActiveCandidatesPerSlot)
        ? context.maxActiveCandidatesPerSlot
        : (
          merged?.diagnostics?.storagePolicy?.maxActiveCandidatesPerSlot
          || (normalizeNameToken(context?.detailTier) === 'a' ? 10 : 5)
        ),
      maxRetiredCandidatesPerSlot: Number.isInteger(context?.maxRetiredCandidatesPerSlot)
        ? context.maxRetiredCandidatesPerSlot
        : (merged?.diagnostics?.storagePolicy?.maxRetiredCandidatesPerSlot || 20),
    },
  }

  return rankCreativeDraftCandidates(merged, context)
}

function resolveCreativeDraftPrimaryCandidate(slotBucket = {}, slot = 'biometric', context = {}) {
  const candidates = asArray(slotBucket?.candidates).map((candidate) => normalizeCreativeDraftCandidate({
    ...candidate,
    slot,
  }, context))
  const usefulCandidates = candidates.filter((candidate) => {
    const status = normalizeCandidateStatus(candidate?.candidateStatus)
    return (status === 'review_only' || status === 'draft')
      && isUsefulCreativeDraftCandidate(candidate, context)
  })
  const primaryReviewCandidateId = normalizeText(slotBucket?.primaryReviewCandidateId)
  let primaryCandidate = primaryReviewCandidateId
    ? usefulCandidates.find((candidate) => normalizeText(candidate?.candidateId) === primaryReviewCandidateId)
    : null
  if (!primaryCandidate) {
    const reviewOnly = usefulCandidates
      .filter((candidate) => normalizeCandidateStatus(candidate?.candidateStatus) === 'review_only')
      .sort((left, right) => candidateRank(right, context) - candidateRank(left, context))
    primaryCandidate = reviewOnly[0] || null
  }
  if (!primaryCandidate && usefulCandidates.length > 0) {
    primaryCandidate = [...usefulCandidates].sort((left, right) => candidateRank(right, context) - candidateRank(left, context))[0]
  }
  return {
    primaryCandidate: primaryCandidate || null,
    primaryReviewCandidateId: normalizeText(primaryCandidate?.candidateId || ''),
    candidateCount: candidates.length,
    usefulCandidateCount: usefulCandidates.length,
    hasUsefulPrimaryCandidate: Boolean(primaryCandidate),
  }
}

export function getCreativeDraftPrimaryReviewCandidate(character = {}, slot = 'biometric', context = {}) {
  const normalizedSlot = normalizeSlot(slot)
  const drafts = normalizeCreativeDraftsRoot(character?.characterSheetCreativeDrafts, {
    ...context,
    character,
    characterId: context?.characterId || character?.id || '',
    characterName: context?.characterName || character?.name || '',
    detailTier: context?.detailTier || character?.characterSheetPrincipleState?.detailTier || '',
  })
  const slotBucket = drafts?.[normalizedSlot] && typeof drafts[normalizedSlot] === 'object'
    ? drafts[normalizedSlot]
    : { candidates: [], primaryReviewCandidateId: '' }
  const {
    primaryCandidate,
    primaryReviewCandidateId,
    candidateCount,
    usefulCandidateCount,
    hasUsefulPrimaryCandidate,
  } = resolveCreativeDraftPrimaryCandidate(
    slotBucket,
    normalizedSlot,
    context
  )
  return {
    slot: normalizedSlot,
    hasCreativeDraft: candidateCount > 0,
    hasUsefulPrimaryCandidate,
    reviewSummary: resolvePrimaryCandidateReviewSummary(primaryCandidate),
    displayProvenance: shouldPreferStructuredSlotsForDisplay(primaryCandidate, normalizedSlot)
      ? 'derived_from_structured_draft_slots'
      : (primaryCandidate ? 'candidate_review_summary' : ''),
    uiBadge: normalizeText(primaryCandidate?.views?.uiBadge || (primaryCandidate ? 'AI draft' : '')),
    candidateStatus: primaryCandidate ? normalizeCandidateStatus(primaryCandidate?.candidateStatus) : '',
    authorityLevel: primaryCandidate ? normalizeAuthorityLevel(primaryCandidate?.authorityLevel) : 'non_canonical',
    sourcePass: normalizeText(primaryCandidate?.sourcePass || ''),
    approvalBlockers: uniq(asArray(primaryCandidate?.approvalBlockers).map((entry) => normalizeText(entry))),
    primaryReviewCandidateId: primaryReviewCandidateId || '',
    candidateCount,
    usefulCandidateCount,
  }
}

function extractFamilyToken(text = '', regex = /.^/) {
  const match = normalizeText(text).match(regex)
  return normalizeNameToken(match?.[1] || match?.[0] || '')
}

function normalizeAxisFingerprint(value = '') {
  return normalizeNameToken(value)
    .replace(/\b(a|an|the|with|and|or|of|in|on|for|to|as|kept|treated|shape|family|axis|notes?)\b/g, ' ')
    .replace(/[^a-z0-9가-힣]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function selectProfilePrimaryCandidate(character = {}, slot = 'biometric', context = {}) {
  const normalizedSlot = normalizeSlot(slot)
  const drafts = normalizeCreativeDraftsRoot(character?.characterSheetCreativeDrafts, {
    ...context,
    character,
    characterId: context?.characterId || character?.id || '',
    characterName: context?.characterName || character?.name || '',
    detailTier: context?.detailTier || character?.characterSheetPrincipleState?.detailTier || '',
  })
  const slotBucket = drafts?.[normalizedSlot] && typeof drafts[normalizedSlot] === 'object'
    ? drafts[normalizedSlot]
    : { candidates: [], primaryReviewCandidateId: '' }
  return resolveCreativeDraftPrimaryCandidate(slotBucket, normalizedSlot, context)?.primaryCandidate || null
}

function buildProfileAxisEvidence({
  axis = '',
  value = '',
  source = '',
  evidence = '',
} = {}) {
  const normalizedValue = normalizeAxisFingerprint(value)
  if (!axis || !normalizedValue) return null
  return {
    axis,
    value: normalizedValue,
    source: normalizeText(source),
    evidence: normalizeText(evidence || value),
  }
}

function collectCreativeDraftRepeatedText(profile = {}) {
  return ['biometric', 'styling', 'fullCharacter']
    .map((slot) => {
      const candidate = profile?.creativeCandidates?.[slot]
      const text = normalizeText(
        candidate?.views?.reviewSummary
        || candidate?.value?.detailText
        || composeStructuredSlotReviewSummary(candidate, slot)
        || ''
      )
      const normalized = normalizeAxisFingerprint(text)
      if (!candidate || !normalized || normalized.length < 16) return null
      const blockers = asArray(candidate?.approvalBlockers).map((entry) => normalizeNameToken(entry))
      const sourceKind = normalizeNameToken(candidate?.sourceKind)
      const lowInfo = blockers.includes('low_info')
        || blockers.includes('generic_candidate')
        || sourceKind === 'design_default'
        || sourceKind === 'style_default'
        || isPlaceholderOnlyCreativeDraftText(text)
        || textTokenCount(text) <= 12
      return {
        slot,
        text,
        normalized,
        candidateId: normalizeText(candidate?.candidateId || ''),
        sourcePass: normalizeText(candidate?.sourcePass || ''),
        lowInfo,
      }
    })
    .filter(Boolean)
}

function buildCreativeDraftFamilyProfile(character = {}, context = {}) {
  const biometric = getCreativeDraftPrimaryReviewCandidate(character, 'biometric', context)
  const styling = getCreativeDraftPrimaryReviewCandidate(character, 'styling', context)
  const fullCharacter = getCreativeDraftPrimaryReviewCandidate(character, 'fullCharacter', context)
  const biometricCandidate = selectProfilePrimaryCandidate(character, 'biometric', context)
  const stylingCandidate = selectProfilePrimaryCandidate(character, 'styling', context)
  const fullCharacterCandidate = selectProfilePrimaryCandidate(character, 'fullCharacter', context)
  const biometricProfile = candidateStructuredSlotProfile(biometricCandidate, 'biometric')
  const stylingProfile = candidateStructuredSlotProfile(stylingCandidate, 'styling')
  const authorityDiagnostics = character?.characterSheetAuthorityV2?.diagnostics || {}
  const biometricText = normalizeText(
    authorityDiagnostics?.reviewDisplay?.biometric
    || authorityDiagnostics?.candidateDisplay?.biometric
    || character?.characterSheetBiometricProjection?.reviewDisplay
    || biometric?.reviewSummary
    || ''
  )
  const stylingText = normalizeText(
    authorityDiagnostics?.reviewDisplay?.styling
    || authorityDiagnostics?.candidateDisplay?.styling
    || character?.characterSheetVariantProjection?.reviewDisplay
    || styling?.reviewSummary
    || ''
  )
  const biometricAxes = [
    buildProfileAxisEvidence({
      axis: 'face_shape_base',
      value: biometricProfile?.fields?.faceShape || extractFamilyToken(biometricText, FACE_FAMILY_RE),
      source: biometricProfile?.fields?.faceShape ? 'creativeDraft.structuredSlot' : 'biometric.reviewDisplay',
      evidence: biometricProfile?.fields?.faceShape || biometricText,
    }),
    buildProfileAxisEvidence({
      axis: 'eye_construction_base',
      value: biometricProfile?.fields?.eyeShapeAndSpacing || extractFamilyToken(biometricText, EYE_FAMILY_RE),
      source: biometricProfile?.fields?.eyeShapeAndSpacing ? 'creativeDraft.structuredSlot' : 'biometric.reviewDisplay',
      evidence: biometricProfile?.fields?.eyeShapeAndSpacing || biometricText,
    }),
    buildProfileAxisEvidence({
      axis: 'body_proportion_base',
      value: biometricProfile?.fields?.bodyProportion || extractFamilyToken(biometricText, BODY_FAMILY_RE),
      source: biometricProfile?.fields?.bodyProportion ? 'creativeDraft.structuredSlot' : 'biometric.reviewDisplay',
      evidence: biometricProfile?.fields?.bodyProportion || biometricText,
    }),
  ].filter(Boolean)
  const stylingAxes = [
    buildProfileAxisEvidence({
      axis: 'hair_silhouette',
      value: stylingProfile?.fields?.hairAxis,
      source: 'creativeDraft.structuredSlot',
      evidence: stylingProfile?.fields?.hairAxis,
    }),
    buildProfileAxisEvidence({
      axis: 'garment_silhouette',
      value: stylingProfile?.fields?.garmentSilhouette || extractFamilyToken(stylingText, SILHOUETTE_FAMILY_RE),
      source: stylingProfile?.fields?.garmentSilhouette ? 'creativeDraft.structuredSlot' : 'styling.reviewDisplay',
      evidence: stylingProfile?.fields?.garmentSilhouette || stylingText,
    }),
    buildProfileAxisEvidence({
      axis: 'palette_family',
      value: stylingProfile?.fields?.paletteFamily || extractFamilyToken(stylingText, PALETTE_FAMILY_RE),
      source: stylingProfile?.fields?.paletteFamily ? 'creativeDraft.structuredSlot' : 'styling.reviewDisplay',
      evidence: stylingProfile?.fields?.paletteFamily || stylingText,
    }),
    buildProfileAxisEvidence({
      axis: 'detail_density',
      value: stylingProfile?.fields?.materialTextureNote || stylingProfile?.fields?.invariantDesignNotes,
      source: 'creativeDraft.structuredSlot',
      evidence: stylingProfile?.fields?.materialTextureNote || stylingProfile?.fields?.invariantDesignNotes,
    }),
  ].filter(Boolean)
  return {
    id: normalizeText(character?.id || character?.characterId || ''),
    name: normalizeText(character?.name || ''),
    tier: normalizeText(character?.characterSheetPrincipleState?.detailTier || ''),
    biometric: {
      hasUsefulPrimaryCandidate: Boolean(biometric?.hasUsefulPrimaryCandidate),
      faceShapeFamily: extractFamilyToken(biometricText, FACE_FAMILY_RE),
      eyeShapeFamily: extractFamilyToken(biometricText, EYE_FAMILY_RE),
      bodyProportionFamily: extractFamilyToken(biometricText, BODY_FAMILY_RE),
      axes: biometricAxes,
      reviewText: biometricText,
    },
    styling: {
      hasUsefulPrimaryCandidate: Boolean(styling?.hasUsefulPrimaryCandidate),
      dominantShapeFamily: extractFamilyToken(stylingText, DOMINANT_SHAPE_FAMILY_RE),
      silhouetteFamily: extractFamilyToken(stylingText, SILHOUETTE_FAMILY_RE),
      paletteFamily: extractFamilyToken(stylingText, PALETTE_FAMILY_RE),
      axes: stylingAxes,
      reviewText: stylingText,
    },
    creativeCandidates: {
      biometric: biometricCandidate,
      styling: stylingCandidate,
      fullCharacter: fullCharacterCandidate,
    },
    creativeDrafts: {
      biometric,
      styling,
      fullCharacter,
      repeatedTexts: [],
    },
  }
}

function sharedAxisMatches(leftAxes = [], rightAxes = []) {
  return asArray(leftAxes).flatMap((leftAxis) => {
    const rightAxis = asArray(rightAxes).find((candidate) => (
      candidate?.axis === leftAxis?.axis
      && candidate?.value
      && leftAxis?.value
      && candidate.value === leftAxis.value
    ))
    if (!rightAxis) return []
    return [{
      axis: leftAxis.axis,
      value: leftAxis.value,
      sources: uniq([leftAxis.source, rightAxis.source]),
      evidence: [leftAxis.evidence, rightAxis.evidence].filter(Boolean).slice(0, 2),
    }]
  })
}

function characterRef(profile = {}) {
  return {
    id: profile?.id || '',
    name: profile?.name || profile?.id || '',
  }
}

function buildCastContrastWarning({
  type = 'cast_contrast_review',
  characters = [],
  comparedAxis = '',
  sharedAxes = [],
  severity = 'info',
  reason = '',
  suggestedAction = '',
} = {}) {
  return {
    type,
    code: `step3.cast_contrast.${type}`,
    reviewStatus: 'diagnostic_only',
    axis: comparedAxis,
    comparedAxis,
    characters: asArray(characters).map((entry) => entry?.name || entry).filter(Boolean),
    characterRefs: asArray(characters).map((entry) => (
      typeof entry === 'string' ? { id: '', name: entry } : characterRef(entry)
    )),
    sharedAxes: asArray(sharedAxes).map((entry) => (
      typeof entry === 'string' ? entry : entry?.axis
    )).filter(Boolean),
    evidence: asArray(sharedAxes).filter((entry) => entry && typeof entry === 'object'),
    reason: normalizeText(reason),
    severity: severity === 'warning' ? 'warning' : 'info',
    suggestedAction: normalizeText(suggestedAction || 'Review or edit one character if the similarity is not intentional; approve manually only through the existing authority edit path.'),
    blockedFromAuthority: true,
  }
}

export function buildStep3CastContrastDiagnostics(characters = [], context = {}) {
  const list = asArray(characters).filter((character) => character && typeof character === 'object')
  const profiles = list.map((character) => buildCreativeDraftFamilyProfile(character, context))
  profiles.forEach((profile) => {
    profile.creativeDrafts.repeatedTexts = collectCreativeDraftRepeatedText(profile)
  })
  const warnings = []
  for (let i = 0; i < profiles.length; i += 1) {
    for (let j = i + 1; j < profiles.length; j += 1) {
      const left = profiles[i]
      const right = profiles[j]
      const sharedBiometricAxes = sharedAxisMatches(left?.biometric?.axes, right?.biometric?.axes)
      const sharedStylingAxes = sharedAxisMatches(left?.styling?.axes, right?.styling?.axes)
      const bothHaveBiometricReview = Boolean(left?.biometric?.reviewText || left?.biometric?.hasUsefulPrimaryCandidate)
        && Boolean(right?.biometric?.reviewText || right?.biometric?.hasUsefulPrimaryCandidate)
      const bothHaveStylingReview = Boolean(left?.styling?.reviewText || left?.styling?.hasUsefulPrimaryCandidate)
        && Boolean(right?.styling?.reviewText || right?.styling?.hasUsefulPrimaryCandidate)

      if (sharedBiometricAxes.length >= 2 && bothHaveBiometricReview) {
        warnings.push(buildCastContrastWarning({
          type: 'same_face_risk',
          characters: [left, right],
          comparedAxis: 'biometric',
          sharedAxes: sharedBiometricAxes,
          severity: 'warning',
          reason: `Shared biometric-adjacent axes: ${sharedBiometricAxes.map((entry) => entry.axis).join(', ')}.`,
          suggestedAction: 'Review/edit one character or add source-backed distinguishing face/body detail; if the similarity is intentional, leave it as a diagnostic note or approve manually through the existing authority path.',
        }))
      }
      if (sharedStylingAxes.length >= 3 && bothHaveStylingReview) {
        warnings.push(buildCastContrastWarning({
          type: 'same_style_stack_risk',
          characters: [left, right],
          comparedAxis: 'styling',
          sharedAxes: sharedStylingAxes,
          severity: 'warning',
          reason: `Shared hair/garment/palette-style stack across ${sharedStylingAxes.length} styling axes.`,
          suggestedAction: 'Review/edit one character, add a distinguishing hair, garment silhouette, palette, or detail-density choice, or approve the similarity manually if it is intentional.',
        }))
      } else if (sharedStylingAxes.length === 2 && sharedBiometricAxes.length >= 1 && bothHaveStylingReview) {
        warnings.push(buildCastContrastWarning({
          type: 'same_body_or_silhouette_risk',
          characters: [left, right],
          comparedAxis: 'structuredSlot',
          sharedAxes: [...sharedBiometricAxes.slice(0, 1), ...sharedStylingAxes],
          severity: 'info',
          reason: 'Shared body/face signal plus shared styling silhouette may reduce cast readability.',
          suggestedAction: 'Spot-check whether the characters remain visually distinguishable; add a review-only distinguishing styling cue if needed.',
        }))
      }
    }
  }
  const repeatedByText = new Map()
  profiles.forEach((profile) => {
    profile.creativeDrafts.repeatedTexts.forEach((entry) => {
      const key = `${entry.slot}:${entry.normalized}`
      const existing = repeatedByText.get(key) || { slot: entry.slot, text: entry.text, entries: [] }
      existing.entries.push({ profile, entry })
      repeatedByText.set(key, existing)
    })
  })
  repeatedByText.forEach((bucket) => {
    const uniqueEntries = bucket.entries.filter((entry, index, list) =>
      list.findIndex((candidate) => candidate.profile.id === entry.profile.id || candidate.profile.name === entry.profile.name) === index
    )
    if (uniqueEntries.length < 2) return
    if (!uniqueEntries.some((entry) => entry.entry.lowInfo)) return
    warnings.push(buildCastContrastWarning({
      type: 'shared_generic_creative_draft_risk',
      characters: uniqueEntries.map((entry) => entry.profile),
      comparedAxis: 'creativeDraft',
      sharedAxes: [{
        axis: `${bucket.slot}_review_summary`,
        value: normalizeAxisFingerprint(bucket.text),
        sources: uniqueEntries.map((entry) => entry.entry.sourcePass || 'creativeDraft').filter(Boolean),
        evidence: [bucket.text],
      }],
      severity: 'warning',
      reason: `Repeated low-information Creative Draft ${bucket.slot} summary appears across multiple characters.`,
      suggestedAction: 'Review/edit one character, add distinguishing draft detail, or leave the repeated fallback unapproved if no source-backed distinction exists.',
    }))
  })
  return warnings
}

export function buildCreativeDraftContrastWarnings(characters = [], context = {}) {
  return buildStep3CastContrastDiagnostics(characters, context)
}

export function sanitizeCreativeDraftsForAuthorityInput(character = {}) {
  if (!character || typeof character !== 'object') return character
  const sanitized = { ...character }
  if (Object.prototype.hasOwnProperty.call(sanitized, 'characterSheetCreativeDrafts')) {
    delete sanitized.characterSheetCreativeDrafts
  }
  return sanitized
}

export function hasCreativeDraftAuthorityLeak(character = {}) {
  if (!character || typeof character !== 'object') return false
  const biometricSource = normalizeNameToken(character?.characterSheetBiometricProjection?.selectedSource || '')
  const stylingSource = normalizeNameToken(character?.characterSheetVariantProjection?.selectedSource || '')
  if (biometricSource === 'user_approved_ai_draft' || stylingSource === 'user_approved_ai_draft') return true

  const drafts = normalizeCreativeDraftsRoot(character?.characterSheetCreativeDrafts, {
    character,
  })
  const candidateTexts = new Set(
    CREATIVE_DRAFT_SLOTS.flatMap((slot) =>
      asArray(drafts?.[slot]?.candidates)
        .map((candidate) => normalizeText(candidate?.value?.detailText || candidate?.views?.reviewSummary || '').toLowerCase())
        .filter(Boolean)
    )
  )
  if (candidateTexts.size === 0) return false

  const biometricProjection = character?.characterSheetBiometricProjection || {}
  const stylingProjection = character?.characterSheetVariantProjection || {}
  const selectedBiometric = normalizeText(biometricProjection?.selectedValue || '')
  const selectedStyling = normalizeText(stylingProjection?.selectedValue || '')
  const approvedBiometric = normalizeText(character?.biometric_description_en || '')
  const approvedStyling = normalizeText(character?.base_styling_core_en || '')
  const legacyBiometric = normalizeText(character?.sheet_biometric_description_en || character?.sheet_biometric_summary_en || '')
  const legacyStyling = normalizeText(character?.sheet_base_styling_en || character?.sheet_styling_summary_en || '')
  const leakedTexts = [
    selectedBiometric,
    selectedStyling,
    approvedBiometric,
    approvedStyling,
    legacyBiometric,
    legacyStyling,
  ].map((entry) => normalizeText(entry).toLowerCase()).filter(Boolean)

  return leakedTexts.some((entry) => candidateTexts.has(entry))
}
