const CREATIVE_DRAFTS_SCHEMA_VERSION = 'creative_drafts_v1'
const CREATIVE_DRAFT_SLOTS = ['biometric', 'styling', 'fullCharacter']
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

function asArray(value) {
  return Array.isArray(value) ? value : []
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

function normalizeCandidateValue(value = {}, slot = 'fullCharacter') {
  const detailText = normalizeText(value?.detailText || value?.text || value?.raw || '')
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

function isUsefulCreativeDraftCandidate(candidate = {}) {
  const text = normalizeText(candidate?.views?.reviewSummary || candidate?.value?.detailText || '')
  if (!text) return false
  if (isPlaceholderOnlyCreativeDraftText(text)) return false
  const evidenceLabels = asArray(candidate?.evidenceLabels).map((entry) => normalizeNameToken(entry))
  if (evidenceLabels.includes('non_factual_context') || evidenceLabels.includes('relation_hint_used')) return false
  const approvalBlockers = asArray(candidate?.approvalBlockers).map((entry) => normalizeNameToken(entry))
  if (approvalBlockers.includes('empty_candidate')) return false
  if (approvalBlockers.includes('low_info') && GENERIC_UNOBSERVED_RE.test(text)) return false
  return true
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
      reviewSummary: normalizeText(candidate?.views?.reviewSummary || detailText),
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
  return addNonFactualLabels(normalized)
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
      evidenceLabels: ['review_only', 'non_canonical', weak ? 'weak_candidate' : 'pass_retained'],
      approvalBlockers: weak
        ? ['low_info', 'missing_palette_or_invariant_axis']
        : ['review_required'],
      detailLevel: weak ? 'low' : '',
      strength: weak ? 'weak' : '',
      evidenceSupport: asArray(candidate?.evidenceBlockIds).length > 0 ? 'direct' : 'indirect',
      eligibleForApproval: false,
      basedOn: {
        contextHintKeys: asArray(candidate?.contextHintKeys),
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
      sourceRunId: normalizeText(context?.runId || ''),
      text,
      evidenceBlockIds: candidate?.evidenceBlockIds,
      evidenceLabels: ['review_only', 'non_canonical', 'removable_layer'],
      approvalBlockers: ['removable_layer_only'],
      evidenceSupport: asArray(candidate?.evidenceBlockIds).length > 0 ? 'direct' : 'indirect',
      eligibleForApproval: false,
      value: {
        removableLayerNotes: [text],
        stylingSlots: {},
      },
      context,
    }))
  })

  return stylingCandidates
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

export function collectCreativeDraftCandidates(character = {}, context = {}) {
  const normalizedContext = {
    ...context,
    characterName: normalizeText(context?.characterName || character?.name || ''),
    characterId: normalizeText(context?.characterId || character?.id || ''),
    sourceScriptHash: normalizeText(context?.sourceScriptHash || ''),
  }
  const base = createEmptyCharacterSheetCreativeDrafts(character, normalizedContext)
  const pass1StylingCandidates = collectPass1Candidates(character, normalizedContext)
  const pass2 = collectPass2Candidates(character, normalizedContext)
  const pass2rCandidates = collectPass2rCandidates(character, normalizedContext)
  const fallback2rCandidates = collectBiometricInfluenceFallback(character, normalizedContext)

  base.biometric.candidates = [
    ...pass2.biometricCandidates,
    ...pass2rCandidates,
    ...fallback2rCandidates,
  ]
  base.styling.candidates = [
    ...pass1StylingCandidates,
    ...pass2.stylingCandidates,
  ]
  base.fullCharacter.candidates = [
    ...pass2.fullCharacterCandidates,
  ]
  return rankCreativeDraftCandidates(base, normalizedContext)
}

function candidateRank(candidate = {}) {
  const status = normalizeCandidateStatus(candidate?.candidateStatus)
  const strength = normalizeNameToken(candidate?.strength || '')
  const detail = normalizeNameToken(candidate?.detailLevel || '')
  const approvalBlockers = asArray(candidate?.approvalBlockers).length
  const usefulBoost = isUsefulCreativeDraftCandidate(candidate) ? 120 : -120
  return (
    (CANDIDATE_STATUS_WEIGHT[status] || 0) * 1000
    + (candidate?.eligibleForApproval ? 400 : 0)
    + (STRENGTH_WEIGHT[strength] || 0) * 40
    + (DETAIL_LEVEL_WEIGHT[detail] || 0) * 30
    + usefulBoost
    - approvalBlockers * 5
    + parseCandidateTimestamp(candidate?.createdAt) / 1000000000000
  )
}

function dedupeCandidates(candidates = []) {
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
    if (!existing || candidateRank(candidate) > candidateRank(existing)) {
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

function clampCandidatesByPolicy(candidates = [], policy = {}) {
  const maxActive = Number.isInteger(policy?.maxActiveCandidatesPerSlot) ? policy.maxActiveCandidatesPerSlot : 10
  const maxRetired = Number.isInteger(policy?.maxRetiredCandidatesPerSlot) ? policy.maxRetiredCandidatesPerSlot : 20
  const ordered = [...candidates].sort((left, right) => candidateRank(right) - candidateRank(left))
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

function pickPrimaryReviewCandidateId(candidates = []) {
  const reviewEligible = candidates
    .filter((candidate) => (
      normalizeCandidateStatus(candidate?.candidateStatus) === 'review_only'
      && isUsefulCreativeDraftCandidate(candidate)
    ))
    .sort((left, right) => candidateRank(right) - candidateRank(left))
  if (reviewEligible.length > 0) return normalizeText(reviewEligible[0]?.candidateId)
  const draftEligible = candidates
    .filter((candidate) => (
      normalizeCandidateStatus(candidate?.candidateStatus) === 'draft'
      && isUsefulCreativeDraftCandidate(candidate)
    ))
    .sort((left, right) => candidateRank(right) - candidateRank(left))
  if (draftEligible.length > 0) return normalizeText(draftEligible[0]?.candidateId)
  return ''
}

export function rankCreativeDraftCandidates(drafts = {}, context = {}) {
  const normalized = normalizeCreativeDraftsRoot(drafts, context)
  const usefulCandidateCountBySlot = {}
  const primaryReviewCandidateIdBySlot = {}
  const hasUsefulPrimaryCandidateBySlot = {}
  CREATIVE_DRAFT_SLOTS.forEach((slot) => {
    const normalizedCandidates = dedupeCandidates(
      asArray(normalized?.[slot]?.candidates)
        .map((candidate) => normalizeCreativeDraftCandidate({
          ...candidate,
          slot,
        }, context))
    )
    const clamped = clampCandidatesByPolicy(normalizedCandidates, normalized?.diagnostics?.storagePolicy)
    const primaryReviewCandidateId = pickPrimaryReviewCandidateId(clamped)
    usefulCandidateCountBySlot[slot] = clamped.filter((candidate) => isUsefulCreativeDraftCandidate(candidate)).length
    primaryReviewCandidateIdBySlot[slot] = primaryReviewCandidateId
    hasUsefulPrimaryCandidateBySlot[slot] = Boolean(primaryReviewCandidateId)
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
    usefulCandidateCountBySlot,
    primaryReviewCandidateIdBySlot,
    hasUsefulPrimaryCandidateBySlot,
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
  const usefulCandidates = candidates.filter((candidate) => isUsefulCreativeDraftCandidate(candidate))
  const primaryReviewCandidateId = normalizeText(slotBucket?.primaryReviewCandidateId)
  let primaryCandidate = primaryReviewCandidateId
    ? usefulCandidates.find((candidate) => normalizeText(candidate?.candidateId) === primaryReviewCandidateId)
    : null
  if (!primaryCandidate) {
    const reviewOnly = usefulCandidates
      .filter((candidate) => normalizeCandidateStatus(candidate?.candidateStatus) === 'review_only')
      .sort((left, right) => candidateRank(right) - candidateRank(left))
    primaryCandidate = reviewOnly[0] || null
  }
  if (!primaryCandidate && usefulCandidates.length > 0) {
    primaryCandidate = [...usefulCandidates].sort((left, right) => candidateRank(right) - candidateRank(left))[0]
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
    reviewSummary: normalizeText(primaryCandidate?.views?.reviewSummary || primaryCandidate?.value?.detailText || ''),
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
