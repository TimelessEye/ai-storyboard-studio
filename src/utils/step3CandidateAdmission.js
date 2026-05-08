export const STEP3_LATIN_NAME_SURFACE_RE = /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?$/

const STEP3_LATIN_CHARACTER_ACTION_RE = /\b(?:stands?|waits?|wears?|holds?|carries?|walks?|hands?|slips?|keeps?|removes?|places?|looks?|meets?|takes?|puts?|kneels?|writes?|checks?|reaches?|unfolds?|points?|wipes?|leans?|rolls?|tucks?|moves?|leaves?|speaks?|inspects?|clips?|pulls?|bobs?|waddles?|shines?|turns?)\b/i
const STEP3_LATIN_CAST_CONTEXT_RE = /\b(?:character|person|woman|man|girl|boy|child|chief|doctor|teacher|student|worker|guard|officer|mascot|creature)\b/i
const STEP3_KOREAN_NAME_SURFACE_RE = /^[가-힣]{2,5}$/u
const STEP3_KOREAN_FINITE_PREDICATE_RE = /(?:[가-힣]+(?:어요|아요|이에요|예요|했어요|였어요|었습니다|였습니다|습니다|니다|죠|네요))$/u
const STEP3_KOREAN_PREDICATE_STEM_RE = /(?:이었|였|했)$/u
const STEP3_KOREAN_ADNOMINAL_ACTION_FOLLOW_RE = /^(?:수|자|때|것|거|듯|만큼|려고|러|텐데|까|무기)$/u
const STEP3_KOREAN_ATTACHED_ROLE_TITLE_RE = /^[가-힣]{2,4}(?:왕|장군|군대|사람|사람들)$/u
const STEP3_KOREAN_PARTICLE_SUFFIX_RE = /(은|는|이|가|을|를|와|과|도|만|에|의|로|으로|에서|에게|께서|한테|처럼|부터|까지)$/u
const STEP3_KOREAN_COPULA_SUFFIX_RE = /(이에요|예요|이었어요|였어요|입니다|였습니다)$/u
const STEP3_KOREAN_TITLE_SUFFIX_RE = /(왕|장군|대장)$/u
const STEP3_KOREAN_ROLE_GROUP_CONTEXT_RE = /(형들|자매들|형제들|누나들|언니들|오빠들|동생들|두\s*(?:형|자매|형제|누나|언니|오빠|동생)|여러\s*(?:형|자매|형제|누나|언니|오빠|동생))/u
const STEP3_KOREAN_GROUP_FACTION_CONTEXT_RE = /(군대|백성|사람들|민족|부대|진영|병사|군사|족속|무리)/u
const STEP3_KOREAN_ROLE_GROUP_LABEL_RE = /^(형|형들|자매|자매들|형제|형제들|누나|누나들|언니|언니들|오빠|오빠들|동생|동생들)$/u

export function escapeRegExpLiteral(value = '') {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function hasExplicitKoreanPersonCue(canonicalLabel = '', sampleText = '') {
  if (!canonicalLabel || !sampleText) return false
  const escaped = escapeRegExpLiteral(canonicalLabel)
  const personDescriptor = '(?:왕|대장|장군|전사|거인|소년|소녀|아이|목동)'
  const appositive = new RegExp(`${personDescriptor}\\s*${escaped}|${escaped}\\s*${personDescriptor}`, 'u')
  const titledSubject = new RegExp(`${escaped}(?:왕|대장|장군)(?:은|는|이|가|도)`, 'u')
  const subjectWithPersonCue = new RegExp(`${escaped}(?:은|는|이|가|도)[^.!?。\\n]{0,28}(?:속한|이끄는|${personDescriptor})`, 'u')
  return appositive.test(sampleText) || titledSubject.test(sampleText) || subjectWithPersonCue.test(sampleText)
}

function hasLabelBoundKoreanGroupFactionCue(canonicalLabel = '', sampleText = '') {
  if (!canonicalLabel || !sampleText) return false
  const escaped = escapeRegExpLiteral(canonicalLabel)
  const groupCue = '(?:군대|백성|사람들|민족|부대|진영|병사|군사|족속|무리)'
  const labelBoundGroup = new RegExp(`${escaped}\\s*${groupCue}|${escaped}${groupCue}`, 'u')
  return labelBoundGroup.test(sampleText)
}

export function canonicalizeKoreanCharacterMention(value = '') {
  const raw = String(value || '').trim()
  if (!/^[가-힣]{2,8}$/u.test(raw)) return raw
  let normalized = raw
    .replace(STEP3_KOREAN_COPULA_SUFFIX_RE, '')
    .replace(STEP3_KOREAN_PARTICLE_SUFFIX_RE, '')
  if (/^[가-힣]{2,4}(?:왕|장군|대장)$/u.test(normalized)) {
    normalized = normalized.replace(STEP3_KOREAN_TITLE_SUFFIX_RE, '')
  }
  return normalized || raw
}

export function classifyKoreanNarrativeEntityCandidate(label = '', sample = '') {
  const raw = String(label || '').trim()
  if (!/^[가-힣]{1,8}$/u.test(raw)) {
    return { entityType: 'character', canonicalLabel: raw, rejectReason: '' }
  }
  const sampleText = (Array.isArray(sample) ? sample : [sample])
    .map((part) => (typeof part === 'string' ? part : ''))
    .filter(Boolean)
    .join(' ')
  const canonicalLabel = canonicalizeKoreanCharacterMention(raw)
  if (STEP3_KOREAN_ROLE_GROUP_LABEL_RE.test(raw) || STEP3_KOREAN_ROLE_GROUP_LABEL_RE.test(canonicalLabel)) {
    if (/들$/u.test(raw) || STEP3_KOREAN_ROLE_GROUP_CONTEXT_RE.test(sampleText)) {
      return { entityType: 'role_group', canonicalLabel: canonicalLabel.replace(/들$/u, ''), rejectReason: 'role_group_deferred' }
    }
    return { entityType: 'character', canonicalLabel, rejectReason: '' }
  }
  if (!canonicalLabel || !STEP3_KOREAN_NAME_SURFACE_RE.test(canonicalLabel)) {
    return { entityType: 'reject', canonicalLabel: canonicalLabel || raw, rejectReason: 'weak_korean_surface' }
  }
  const titleChunkCanonicalized = STEP3_KOREAN_ATTACHED_ROLE_TITLE_RE.test(raw.replace(STEP3_KOREAN_PARTICLE_SUFFIX_RE, ''))
  if (looksLikeKoreanPredicateActionCandidate(raw, sampleText) && !titleChunkCanonicalized) {
    return { entityType: 'reject', canonicalLabel, rejectReason: 'non_entity_predicate' }
  }
  if (hasExplicitKoreanPersonCue(canonicalLabel, sampleText)) {
    return { entityType: 'character', canonicalLabel, rejectReason: '' }
  }
  if (hasLabelBoundKoreanGroupFactionCue(canonicalLabel, sampleText) && !STEP3_KOREAN_ROLE_GROUP_LABEL_RE.test(canonicalLabel)) {
    return { entityType: 'group_faction', canonicalLabel, rejectReason: 'group_faction_deferred' }
  }
  return { entityType: 'character', canonicalLabel, rejectReason: '' }
}

export function hasKoreanParticipantMentionContext(label = '', samples = []) {
  const canonicalLabel = canonicalizeKoreanCharacterMention(label)
  if (!STEP3_KOREAN_NAME_SURFACE_RE.test(canonicalLabel)) return false
  const escaped = escapeRegExpLiteral(canonicalLabel)
  const sampleTexts = (Array.isArray(samples) ? samples : [samples])
    .map((sample) => (typeof sample === 'string' ? sample : ''))
    .filter(Boolean)
  if (sampleTexts.length === 0) return false
  const subjectOrTopic = new RegExp(`${escaped}(?:은|는|이|가|도)`, 'u')
  const titledSubject = new RegExp(`${escaped}(?:왕|대장|장군)(?:은|는|이|가|도)`, 'u')
  const appositive = new RegExp(`(?:왕|대장|장군|전사|거인|소년|소녀|아이|목동)\\s*${escaped}|${escaped}\\s*(?:왕|대장|장군|전사|거인|소년|소녀|아이|목동)`, 'u')
  const subjectWithDescriptor = new RegExp(`${escaped}(?:은|는|이|가|도)[^.!?。\\n]{0,24}(?:왕|대장|장군|전사|거인|소년|소녀|아이|목동)`, 'u')
  const subjectWithParticipantCue = new RegExp(`${escaped}(?:은|는|이|가|도)[^.!?。\\n]{0,24}(?:속한|이끄는)`, 'u')
  if (sampleTexts.some((sample) => appositive.test(sample) || titledSubject.test(sample))) return true
  if (sampleTexts.some((sample) => subjectOrTopic.test(sample) && subjectWithDescriptor.test(sample))) return true
  if (sampleTexts.some((sample) => subjectOrTopic.test(sample) && subjectWithParticipantCue.test(sample))) return true
  return false
}

export function hasStrongLatinCharacterContext(label = '', samples = []) {
  const normalizedLabel = String(label || '').trim()
  if (!STEP3_LATIN_NAME_SURFACE_RE.test(normalizedLabel)) return false
  const escaped = escapeRegExpLiteral(normalizedLabel)
  const sampleTexts = (Array.isArray(samples) ? samples : [samples])
    .map((sample) => (typeof sample === 'string' ? sample : ''))
    .filter(Boolean)
  if (sampleTexts.length === 0) return false

  const ownSubjectAction = new RegExp(`\\b${escaped}\\b\\s+(?:and\\s+[A-Z][a-z]+\\s+)?${STEP3_LATIN_CHARACTER_ACTION_RE.source}`, 'i')
  const pairedSubjectAction = new RegExp(`\\b[A-Z][a-z]+\\s+and\\s+${escaped}\\b\\s+${STEP3_LATIN_CHARACTER_ACTION_RE.source}`, 'i')
  const explicitCastAppositive = new RegExp(`(?:${STEP3_LATIN_CAST_CONTEXT_RE.source})\\s*,?\\s+\\b${escaped}\\b|\\b${escaped}\\b\\s*,\\s*(?:a|an|the)?\\s*(?:${STEP3_LATIN_CAST_CONTEXT_RE.source})`, 'i')

  return sampleTexts.some((sample) => (
    ownSubjectAction.test(sample)
    || pairedSubjectAction.test(sample)
    || explicitCastAppositive.test(sample)
  ))
}

export function buildStep3AdmissionEvidenceMentions(entry = {}, {
  limit = 6,
  hasHumanReferenceContext = () => false,
} = {}) {
  const rawSamples = Array.isArray(entry?.sampleMentions) ? entry.sampleMentions : []
  const samples = rawSamples
    .map((sample) => (typeof sample === 'string' ? sample.trim() : ''))
    .filter(Boolean)
    .filter((sample, index, array) => array.indexOf(sample) === index)
  const maxSamples = Math.max(1, Number(limit) || 6)
  if (samples.length <= maxSamples) return samples

  const label = entry?.label || entry?.name || entry?.rawLabel || ''
  const canonicalLabel = canonicalizeKoreanCharacterMention(label)
  const scoreSample = (sample = '') => {
    let score = 0
    const classification = classifyKoreanNarrativeEntityCandidate(canonicalLabel || label, sample)
    if (classification.entityType === 'character') score += 2
    if (classification.entityType === 'reject') score -= 4
    if (classification.entityType === 'role_group' || classification.entityType === 'group_faction') score -= 2
    if (hasKoreanParticipantMentionContext(canonicalLabel || label, [sample])) score += 8
    if (hasHumanReferenceContext(sample)) score += 4
    if ((canonicalLabel || label) && sample.includes(canonicalLabel || label)) score += 1
    return score
  }

  const selectedIndexes = new Set()
  const addIndex = (index) => {
    if (index >= 0 && index < samples.length && selectedIndexes.size < maxSamples) selectedIndexes.add(index)
  }

  addIndex(0)
  addIndex(Math.floor(samples.length / 2))
  addIndex(samples.length - 1)

  samples
    .map((sample, index) => ({ index, score: scoreSample(sample) }))
    .sort((left, right) => (right.score - left.score) || (left.index - right.index))
    .forEach(({ index }) => addIndex(index))

  return [...selectedIndexes]
    .sort((left, right) => left - right)
    .map((index) => samples[index])
}

export function getStep3AdmissionSampleText(entry = {}) {
  const samples = Array.isArray(entry?.admissionEvidenceMentions) && entry.admissionEvidenceMentions.length > 0
    ? entry.admissionEvidenceMentions
    : (Array.isArray(entry?.sampleMentions) ? entry.sampleMentions : [])
  return samples
    .map((sample) => (typeof sample === 'string' ? sample.trim() : ''))
    .filter(Boolean)
    .join(' ')
}

export function looksLikeKoreanPredicateActionCandidate(label = '', sample = '') {
  const rawLabel = String(label || '').trim()
  if (!/^[가-힣]+$/u.test(rawLabel)) return false
  if (STEP3_KOREAN_FINITE_PREDICATE_RE.test(rawLabel)) return true
  const normalizedLabel = rawLabel.replace(STEP3_KOREAN_PARTICLE_SUFFIX_RE, '')
  if (!STEP3_KOREAN_NAME_SURFACE_RE.test(normalizedLabel)) return false
  if (STEP3_KOREAN_PREDICATE_STEM_RE.test(normalizedLabel)) return true
  if (STEP3_KOREAN_ATTACHED_ROLE_TITLE_RE.test(normalizedLabel)) return true

  const sampleText = (Array.isArray(sample) ? sample : [sample])
    .map((part) => (typeof part === 'string' ? part : ''))
    .filter(Boolean)
    .join(' ')
  if (!sampleText) return false

  const escaped = escapeRegExpLiteral(normalizedLabel)
  const adjectiveModifierPattern = new RegExp(`${escapeRegExpLiteral(rawLabel)}\\s*(?:한\\s*)?(?:왕|대장|장군|전사|거인|소년|소녀|아이|목동|어린이|사람|군대|백성)`, 'u')
  if (/(?:하는|한)$/u.test(rawLabel) && adjectiveModifierPattern.test(sampleText)) return true
  const actionFollowPattern = new RegExp(`(?:^|[^가-힣])${escaped}\\s*([가-힣]{1,3})`, 'gu')
  let match = actionFollowPattern.exec(sampleText)
  while (match) {
    const followingEojeol = String(match[1] || '').replace(STEP3_KOREAN_PARTICLE_SUFFIX_RE, '')
    if (STEP3_KOREAN_ADNOMINAL_ACTION_FOLLOW_RE.test(followingEojeol)) return true
    match = actionFollowPattern.exec(sampleText)
  }
  return false
}

export function hasStrongStep3CharacterCandidateEvidence(entry = {}, {
  normalizeSurface = (value) => String(value || '').trim(),
  normalizeKey = (value) => String(value || '').trim().toLowerCase(),
  existingAliasMap = new Map(),
  isRecurringRole = () => false,
  hasHumanReferenceContext = () => false,
  isKoreanPredicateActionCandidate = looksLikeKoreanPredicateActionCandidate,
  isHangulName = (value) => /^[가-힣]{2,4}$/u.test(String(value || '').trim()),
} = {}) {
  const displaySampleMentions = Array.isArray(entry?.sampleMentions) ? entry.sampleMentions : []
  const admissionEvidenceMentions = Array.isArray(entry?.admissionEvidenceMentions) && entry.admissionEvidenceMentions.length > 0
    ? entry.admissionEvidenceMentions
    : displaySampleMentions
  const narrativeClassification = classifyKoreanNarrativeEntityCandidate(
    entry?.label || entry?.name || entry?.rawLabel || '',
    admissionEvidenceMentions
  )
  if (['reject', 'role_group', 'group_faction'].includes(narrativeClassification.entityType)) return false
  const label = normalizeSurface(narrativeClassification.canonicalLabel || entry?.label || entry?.name || entry?.rawLabel || '')
  const key = normalizeKey(label)
  if (!key) return false

  // Trusted existing/manual/prior aliases are stronger evidence than Title Case shape.
  if (existingAliasMap?.has?.(key)) return true

  const sourceTypes = Array.isArray(entry?.sourceTypes) ? entry.sourceTypes : []
  if (sourceTypes.includes('approved_prior_match')) return true
  if (isRecurringRole(key) || sourceTypes.includes('recurring_role_label')) return true

  if (STEP3_LATIN_NAME_SURFACE_RE.test(label)) {
    return hasStrongLatinCharacterContext(label, admissionEvidenceMentions)
  }

  if (!isHangulName(label)) return false
  if (isKoreanPredicateActionCandidate(label, admissionEvidenceMentions)) return false
  if (!hasKoreanParticipantMentionContext(label, admissionEvidenceMentions)) return false
  return hasHumanReferenceContext(admissionEvidenceMentions.join(' '))
}

export function buildStep3AdmissionInvariantResult({
  analysisCharacterIndexEntries = [],
  finalCharacters = [],
  hasStrongCandidate = () => true,
  normalizeCandidateKey = (value = '') => String(value || '').trim().toLowerCase(),
  getEntryName = (entry = {}) => entry?.label || entry?.name || '',
} = {}) {
  const analysisEntries = Array.isArray(analysisCharacterIndexEntries) ? analysisCharacterIndexEntries : []
  const finalEntries = Array.isArray(finalCharacters) ? finalCharacters : []
  const analyzedKeys = new Set(analysisEntries
    .map((entry) => normalizeCandidateKey(getEntryName(entry)))
    .filter(Boolean))
  const finalKeys = new Set(finalEntries
    .map((character) => normalizeCandidateKey(character?.name || ''))
    .filter(Boolean))
  const acceptedHumanCandidates = analysisEntries.filter((entry) => hasStrongCandidate(entry))
  const missingAnalyzed = acceptedHumanCandidates.filter((entry) => !analyzedKeys.has(normalizeCandidateKey(getEntryName(entry))))
  const missingFinal = acceptedHumanCandidates.filter((entry) => !finalKeys.has(normalizeCandidateKey(getEntryName(entry))))
  const missing = [...new Set([...missingAnalyzed, ...missingFinal].map((entry) => getEntryName(entry)).filter(Boolean))]
  return {
    acceptedHumanCandidates,
    analyzedCandidates: [...analyzedKeys],
    finalCandidates: [...finalKeys],
    missingAnalyzed,
    missingFinal,
    missing,
    message: missing.length > 0
      ? `Step3 admission invariant blocked accepted human candidates from disappearing after admission: ${missing.join(', ')}.`
      : '',
  }
}

function narrativeEntityEvidenceScore(entry = {}) {
  const mentionCount = Number(entry?.mentionCount) || 0
  const blockCount = Array.isArray(entry?.mentionBlockIds) ? entry.mentionBlockIds.length : 0
  const sampleCount = Array.isArray(entry?.sampleMentions) ? entry.sampleMentions.length : 0
  const sourceCount = Array.isArray(entry?.sourceTypes) ? entry.sourceTypes.length : 0
  return mentionCount + blockCount + sampleCount + sourceCount
}

function editDistance(left = '', right = '') {
  const a = Array.from(String(left || ''))
  const b = Array.from(String(right || ''))
  const rows = a.length + 1
  const cols = b.length + 1
  const dp = Array.from({ length: rows }, () => Array(cols).fill(0))
  for (let i = 0; i < rows; i += 1) dp[i][0] = i
  for (let j = 0; j < cols; j += 1) dp[0][j] = j
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      )
    }
  }
  return dp[a.length][b.length]
}

function isHangulSurface(value = '') {
  return /^[\uAC00-\uD7A3]{2,8}$/u.test(String(value || '').trim())
}

function narrativeEntityAliasConfidence(left = '', right = '', entityType = '') {
  const leftLabel = canonicalizeKoreanCharacterMention(left)
  const rightLabel = canonicalizeKoreanCharacterMention(right)
  if (!leftLabel || !rightLabel) return 0
  if (leftLabel === rightLabel) return 1
  if (entityType !== 'group_faction') return 0
  if (!isHangulSurface(leftLabel) || !isHangulSurface(rightLabel)) return 0
  if (Math.min(Array.from(leftLabel).length, Array.from(rightLabel).length) < 3) return 0
  if (Math.abs(Array.from(leftLabel).length - Array.from(rightLabel).length) > 1) return 0
  return editDistance(leftLabel, rightLabel) <= 1 ? 0.85 : 0
}

function mergeUniqueValues(...groups) {
  const values = []
  groups.flat().forEach((value) => {
    if (value === undefined || value === null || value === '') return
    if (!values.includes(value)) values.push(value)
  })
  return values
}

function addUniqueAliasDiagnostic(target = [], diagnostic = {}) {
  const label = String(diagnostic?.label || '').trim()
  const possibleAliasOf = String(diagnostic?.possibleAliasOf || '').trim()
  if (!label || !possibleAliasOf) return target
  const exists = target.some((entry) => (
    String(entry?.label || '').trim() === label
    && String(entry?.possibleAliasOf || '').trim() === possibleAliasOf
  ))
  return exists ? target : [...target, diagnostic]
}

export function buildDeferredNarrativeEntityCanonicalGroups(entries = [], {
  normalizeLabel = canonicalizeKoreanCharacterMention,
  maxAliasDiagnostics = 6,
} = {}) {
  const groups = []
  ;(Array.isArray(entries) ? entries : []).forEach((entry) => {
    const entityType = String(entry?.entityType || 'non_individual_story_actor').trim() || 'non_individual_story_actor'
    const rawLabel = String(entry?.label || entry?.rawLabel || '').trim()
    const label = normalizeLabel(rawLabel)
    if (!label) return
    let matchedGroup = null
    let confidence = 0
    for (const group of groups) {
      if (group.entityType !== entityType) continue
      confidence = narrativeEntityAliasConfidence(group.canonicalLabel, label, entityType)
      if (confidence > 0) {
        matchedGroup = group
        break
      }
    }
    if (!matchedGroup) {
      groups.push({
        entityType,
        canonicalLabel: label,
        canonicalizationConfidence: 1,
        members: [entry],
        rawMentionLabels: mergeUniqueValues(entry?.rawMentionLabels || [], [rawLabel, label]),
        possibleAliases: [],
        evidenceScore: narrativeEntityEvidenceScore(entry),
      })
      return
    }

    const incomingScore = narrativeEntityEvidenceScore(entry)
    const previousCanonical = matchedGroup.canonicalLabel
    matchedGroup.members.push(entry)
    matchedGroup.rawMentionLabels = mergeUniqueValues(matchedGroup.rawMentionLabels, entry?.rawMentionLabels || [], [rawLabel, label])
    if (incomingScore > matchedGroup.evidenceScore) {
      matchedGroup.canonicalLabel = label
      matchedGroup.evidenceScore = incomingScore
    }
    const aliasLabel = matchedGroup.canonicalLabel === label ? previousCanonical : label
    if (aliasLabel && aliasLabel !== matchedGroup.canonicalLabel) {
      matchedGroup.possibleAliases = addUniqueAliasDiagnostic(matchedGroup.possibleAliases, {
        label: aliasLabel,
        possibleAliasOf: matchedGroup.canonicalLabel,
        canonicalizationConfidence: confidence,
        reason: 'near_match_same_entity_type',
      }).slice(0, maxAliasDiagnostics)
    }
    matchedGroup.canonicalizationConfidence = Math.min(matchedGroup.canonicalizationConfidence, confidence)
  })
  return groups.map((group) => ({
    entityType: group.entityType,
    canonicalLabel: group.canonicalLabel,
    rawMentionLabels: group.rawMentionLabels,
    possibleAliases: group.possibleAliases,
    canonicalizationConfidence: group.canonicalizationConfidence,
    members: group.members,
  }))
}

function defaultNormalizeAuthoritySource(value = '') {
  const source = String(value || '').trim().toLowerCase()
  if (source === 'manual_override') return 'manual_override'
  if (source === 'author_intent') return 'author_intent'
  if (source === 'detected_state') return 'detected_state'
  if (source === 'trusted_prior' || /^trusted_prior_/.test(source)) return 'trusted_prior'
  return source
}

function hasNonEmptyPersistenceValue(value) {
  if (typeof value === 'string') return Boolean(value.trim())
  if (Array.isArray(value)) return value.some(hasNonEmptyPersistenceValue)
  if (value && typeof value === 'object') return Object.values(value).some(hasNonEmptyPersistenceValue)
  return false
}

function isUserManualSource(value = '') {
  const source = String(value || '').trim().toLowerCase()
  return ['user_edit', 'manual_edit', 'user', 'explicit_user_edit', 'explicit_manual_override'].includes(source)
}

function manualOverrideMetaForAxis(container = {}, axis = 'biometric') {
  if (!container || typeof container !== 'object') return {}
  const axisMeta = container?.[axis]
  if (axisMeta && typeof axisMeta === 'object') return axisMeta
  return {}
}

function hasUserProvenancedManualOverrideValue(character = {}, axis = 'biometric') {
  if (!character || typeof character !== 'object') return false
  const value = hasNonEmptyPersistenceValue(character?.manualOverrides?.[axis])
    || hasNonEmptyPersistenceValue(character?.manualOverride?.[axis])
  if (!value) return false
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

function hasApprovedPersistenceProjection(projection = {}, normalizeAuthoritySource = defaultNormalizeAuthoritySource, {
  allowManualOverride = false,
} = {}) {
  if (!projection || typeof projection !== 'object') return false
  const source = normalizeAuthoritySource(projection?.selectedSource || '')
  const lifecycle = String(projection?.lifecycle || '').trim().toLowerCase()
  const hasMaterializedValue = hasNonEmptyPersistenceValue([
    projection?.selectedValue,
    projection?.approvedPrompt,
    projection?.userFacingDetailView,
  ])
  if (!hasMaterializedValue) return false
  if (source === 'manual_override') return Boolean(allowManualOverride)
  return (
    lifecycle === 'approved' && ['author_intent', 'detected_state', 'trusted_prior'].includes(source)
  )
}

export function hasExplicitFinalCharacterPersistenceAuthority(character = {}, {
  normalizeAuthoritySource = defaultNormalizeAuthoritySource,
} = {}) {
  if (!character || typeof character !== 'object') return false
  if (character?.userAuthored || character?.user_authored || character?.source === 'user') return true
  const hasManualBiometric = hasUserProvenancedManualOverrideValue(character, 'biometric')
  const hasManualStyling = hasUserProvenancedManualOverrideValue(character, 'styling')
  if (hasManualBiometric || hasManualStyling) return true
  const authorityV2 = character?.characterSheetAuthorityV2 && typeof character.characterSheetAuthorityV2 === 'object'
    ? character.characterSheetAuthorityV2
    : {}
  const projections = [
    character?.characterSheetBiometricProjection,
    character?.characterSheetVariantProjection,
    authorityV2?.biometric,
    authorityV2?.styling,
  ]
  return projections.some((projection, index) => hasApprovedPersistenceProjection(
    projection,
    normalizeAuthoritySource,
    { allowManualOverride: index % 2 === 0 ? hasManualBiometric : hasManualStyling }
  ))
}

function finalProjectionKeyFor(value = '', normalizeSurface = (entry) => String(entry || '').trim(), normalizeKey = (entry) => String(entry || '').trim().toLowerCase()) {
  return normalizeKey(normalizeSurface(value))
}

function deriveFinalProjectionRejectReason({
  rawName = '',
  diagnosticEntries = [],
  worldEvidencePackets = [],
  normalizeSurface = (entry) => String(entry || '').trim(),
  normalizeKey = (entry) => String(entry || '').trim().toLowerCase(),
  classifyNarrativeEntity = classifyKoreanNarrativeEntityCandidate,
  recurringRoleLabels = [],
} = {}) {
  const normalizedName = normalizeSurface(rawName)
  const nameKey = normalizeKey(normalizedName)
  const roleLabelSet = recurringRoleLabels instanceof Set ? recurringRoleLabels : new Set(recurringRoleLabels || [])
  const matchingDiagnostics = (Array.isArray(diagnosticEntries) ? diagnosticEntries : [])
    .filter((entry) => finalProjectionKeyFor(entry?.label || entry?.name || entry?.rawLabel || '', normalizeSurface, normalizeKey) === nameKey)
  for (const entry of matchingDiagnostics) {
    const entityType = String(entry?.entityType || '').trim().toLowerCase()
    const rejectReason = String(entry?.rejectReason || '').trim().toLowerCase()
    const sourceTypes = Array.isArray(entry?.sourceTypes) ? entry.sourceTypes.map((source) => String(source || '').trim().toLowerCase()) : []
    if (entityType === 'role_group' || rejectReason === 'role_group_deferred' || sourceTypes.includes('deferred_role_group')) {
      return { rejectReason: 'role_group_deferred', entityType: 'role_group' }
    }
    if (entityType === 'group_faction' || rejectReason === 'group_faction_deferred' || sourceTypes.includes('deferred_group_faction')) {
      return { rejectReason: 'group_faction_deferred', entityType: 'group_faction' }
    }
  }
  const samples = [
    ...matchingDiagnostics.flatMap((entry) => [
      ...(Array.isArray(entry?.sampleMentions) ? entry.sampleMentions : []),
      entry?.sample,
      entry?.context,
    ]),
    ...(Array.isArray(worldEvidencePackets) ? worldEvidencePackets : [])
      .map((packet) => packet?.text || packet?.excerpt || '')
      .filter((text) => typeof text === 'string' && text.includes(rawName)),
  ].filter(Boolean)
  for (const sample of samples) {
    const classification = classifyNarrativeEntity(normalizedName, sample)
    if (classification.entityType === 'role_group') return { rejectReason: 'role_group_deferred', entityType: 'role_group' }
    if (classification.entityType === 'group_faction') return { rejectReason: 'group_faction_deferred', entityType: 'group_faction' }
  }
  if (roleLabelSet.has(nameKey) || (nameKey.endsWith('들') && roleLabelSet.has(nameKey.replace(/들$/u, '')))) {
    return { rejectReason: 'role_group_deferred', entityType: 'role_group' }
  }
  return { rejectReason: 'stale_non_accepted_character', entityType: 'deferred_review' }
}

export function classifyFinalCharacterProjectionCandidate({
  character = {},
  name = '',
  analysisTargetNames = [],
  localAcceptedEntries = [],
  diagnosticEntries = [],
  worldEvidencePackets = [],
  normalizeSurface = (entry) => String(entry || '').trim(),
  normalizeKey = (entry) => String(entry || '').trim().toLowerCase(),
  classifyNarrativeEntity = classifyKoreanNarrativeEntityCandidate,
  recurringRoleLabels = [],
  normalizeAuthoritySource = defaultNormalizeAuthoritySource,
} = {}) {
  const rawName = name || character?.name || ''
  const normalizedName = normalizeSurface(rawName)
  const key = finalProjectionKeyFor(rawName, normalizeSurface, normalizeKey)
  const targetKeys = new Set((Array.isArray(analysisTargetNames) ? analysisTargetNames : [])
    .map((entry) => finalProjectionKeyFor(entry, normalizeSurface, normalizeKey))
    .filter(Boolean))
  const acceptedKeys = new Set((Array.isArray(localAcceptedEntries) ? localAcceptedEntries : [])
    .map((entry) => finalProjectionKeyFor(entry?.label || entry?.name || entry?.rawLabel || '', normalizeSurface, normalizeKey))
    .filter(Boolean))
  const hasCurrentIndividualSupport = targetKeys.has(key) || acceptedKeys.has(key)
  const hasExplicitPersistenceAuthority = hasExplicitFinalCharacterPersistenceAuthority(character, { normalizeAuthoritySource })
  if (hasCurrentIndividualSupport || hasExplicitPersistenceAuthority) {
    return {
      retain: true,
      normalizedName,
      rejectReason: '',
      entityType: 'character',
      hasCurrentIndividualSupport,
      hasExplicitPersistenceAuthority,
    }
  }
  const reason = deriveFinalProjectionRejectReason({
    rawName,
    diagnosticEntries,
    worldEvidencePackets,
    normalizeSurface,
    normalizeKey,
    classifyNarrativeEntity,
    recurringRoleLabels,
  })
  return {
    retain: false,
    normalizedName,
    rejectReason: reason.rejectReason,
    entityType: reason.entityType,
    hasCurrentIndividualSupport,
    hasExplicitPersistenceAuthority,
  }
}

export function countStep3ScriptSceneLikeUnits(script = '', explicitSceneCount = 1) {
  const paragraphCount = (typeof script === 'string' ? script : '')
    .split(/\n\s*\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !/^scene\s+\d+/i.test(part))
    .length
  return Math.max(Number(explicitSceneCount) || 0, paragraphCount)
}
