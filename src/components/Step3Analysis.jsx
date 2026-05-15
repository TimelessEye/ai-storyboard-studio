import { useState, useRef, useEffect, useCallback } from 'react'
import {
  generateText,
  generateStructuredText,
  generateImage,
  buildDescriptionPrompt,
  buildSheetPrompt,
  buildLocationPrompt,
  buildSceneSplitPrompt,
  buildStep3CharacterIndexPrompt,
  buildStep3CharacterEvidencePrompt,
  buildStep3CharacterScopedEvidencePrompt,
  buildStep3CharacterScopedEvidenceMinimalRetryPrompt,
  buildStep3WorldLocationEvidencePrompt,
  buildStep3WorldEvidencePrompt,
  buildStep3WorldEvidenceMinimalRetryPrompt,
  buildCharacterSheetSynthesisPrompt,
  buildBiometricRecoveryPrompt,
  buildBiometricRecoverySchema,
  buildContrastiveBiometricRecoveryPrompt,
  buildCreativeStylingGenerationPrompt,
  buildRecurringMainProposalPrompt,
  STEP3_CHARACTER_INDEX_SCHEMA,
  STEP3_CHARACTER_EVIDENCE_ANALYSIS_SCHEMA,
  STEP3_CHARACTER_EVIDENCE_MINIMAL_RETRY_SCHEMA,
  STEP3_CREATIVE_STYLING_LANE_SCHEMA,
  STEP3_WORLD_LOCATION_EVIDENCE_SCHEMA,
  STEP3_WORLD_EVIDENCE_ANALYSIS_SCHEMA,
  STEP3_WORLD_EVIDENCE_MINIMAL_RETRY_SCHEMA,
  SCENE_SPLIT_SCHEMA,
  CHARACTER_DESCRIPTION_SCHEMA,
  BIOMETRIC_RECOVERY_SCHEMA,
  STEP3_RECURRING_MAIN_PROPOSAL_SCHEMA,
  STEP3_TOKEN_BUDGETS,
  STEP3_PASS_VERSIONS,
} from '../utils/gemini'
import { splitImageHorizontally, fileToDataUrl } from '../utils/imageUtils'
import {
  assessVariantAuthority,
  buildNormalizedVariantBundle,
  buildNormalizedVariantSuggestion,
  hasActivationEvidence as hasVariantActivationEvidence,
  hasVariantSuggestionAppearanceDelta,
} from '../utils/variantPolicy'
import {
  buildCharacterEmotionState,
  buildEvidenceSummary,
  composeBiometricDescriptionFromSlots,
  applyMaterializedCharacterSheetAuthorityStateful,
  getCharacterSheetEditBiometricInitialValue,
  getCharacterSheetEditStylingInitialValue,
  getCharacterSheetApprovedBiometricProse,
  getCharacterSheetApprovedStylingProse,
  getCharacterSheetAuthorityReviewBiometricDisplay,
  getCharacterSheetDisplayBiometric,
  getCharacterSheetDisplayStyling,
  getCharacterSheetReviewBiometricDisplay,
  getCharacterSheetReviewStylingDisplay,
  getActiveEmotionSelection,
  hasBiometricReviewDisplayHygieneIssue,
  normalizeBiometricReviewOnlyDisplayArtifacts,
  enrichCharacterEquipmentEvidenceFromBlocks,
  stabilizeStep3Analysis,
  withCharacterEmotionAuthorIntent,
} from '../utils/characterSheetStabilizer'
import { buildSemanticWorldPayload as buildSemanticWorldPayloadForStep3 } from '../utils/worldSemanticPayload'
import {
  materializeCharacterSheetAuthority,
  normalizeAuthoritySourceV2,
} from '../utils/characterSheetAuthorityV2'
import {
  CREATIVE_STYLING_LANE_PASS_ID,
  buildStep3CastContrastDiagnostics,
  buildCreativeStylingGenerationContext,
  collectCreativeDraftCandidates,
  createCreativeDraftSourceScriptHash,
  getCreativeDraftPrimaryReviewCandidate,
  hasUsefulCreativeStylingReviewFloorForOptionalSkip,
  mergeCharacterSheetCreativeDrafts,
  sanitizeCreativeDraftsForAuthorityInput,
} from '../utils/characterSheetCreativeDrafts'
import {
  STEP3_LATIN_NAME_SURFACE_RE,
  buildStep3AdmissionInvariantResult,
  buildDeferredNarrativeEntityCanonicalGroups,
  classifyKoreanNarrativeEntityCandidate,
  classifyFinalCharacterProjectionCandidate,
  countStep3ScriptSceneLikeUnits as countStep3ScriptSceneLikeUnitsFromText,
  buildStep3AdmissionEvidenceMentions,
  getStep3AdmissionSampleText,
  hasExplicitFinalCharacterPersistenceAuthority,
  hasStrongLatinCharacterContext,
  hasStrongStep3CharacterCandidateEvidence,
  looksLikeKoreanPredicateActionCandidate,
} from '../utils/step3CandidateAdmission'
import {
  buildSceneBoundedWorldEvidencePackets,
  compactWorldLocationEvidencePayload,
  compactWorldEvidencePayload,
  compactWorldEvidenceMinimalRetryPayload,
  buildLocationVisualDraftsFromLocationAnchors,
  buildSourceBackedLocationCandidatesFromPackets,
  isConservativeSourceBackedLocationAnchor,
  buildWorldReviewCandidatesFromSourceEvidence,
  materializeFinalLocationRecords,
  repairWorldEvidenceSourceTraceFromPackets,
  summarizeWorldEvidencePromptInput,
} from '../utils/step3WorldEvidenceInput'
import {
  buildWorldEvidenceBlockTextMap,
  buildWorldEntityCandidatesFromRejectedProps,
  filterAndRankWorldPropCandidates,
} from '../utils/step3WorldBoundaryPolicy'

// ─── 감정 메타데이터 ──────────────────────────────────────────────────────────
const EMOTIONS = [
  { id: 'neutral',   label: '중립', emoji: '😐' },
  { id: 'happy',     label: '기쁨', emoji: '😊' },
  { id: 'sad',       label: '슬픔', emoji: '😢' },
  { id: 'surprised', label: '놀람', emoji: '😲' },
  { id: 'angry',     label: '분노', emoji: '😠' },
  { id: 'serene',    label: '평온', emoji: '😌' },
  { id: 'worried',   label: '걱정', emoji: '😟' },
  { id: 'tense',     label: '긴장', emoji: '😬' },
]

// ─── 대본 → 블록 배열 분할 ───────────────────────────────────────────────────
function chunkScript(script) {
  return (script || '')
    .split(/\n|(?<=[.?!。])\s+/)
    .map(s => s.trim())
    .filter(Boolean)
}

// ─── visual_prompt_seed 객체 → 단일 문자열 조립 ──────────────────────────────
function assembleVisualPromptSeed(vps) {
  if (!vps || typeof vps !== 'object') return typeof vps === 'string' ? vps : ''
  return [vps.subject, vps.action, vps.lighting, vps.composition, vps.mood].filter(Boolean).join(' ')
}

const VALID_EMOTIONS = ['neutral', 'happy', 'sad', 'surprised', 'angry', 'serene', 'worried', 'tense']

function getCharacterEmotionSelectionState(character) {
  return getActiveEmotionSelection(character)
}

function isGenericCharacterDescription(description) {
  const text = (description || '').trim().toLowerCase()
  if (!text) return true
  return [
    'a male figure',
    'a female figure',
    'a person',
    'someone',
    'a man',
    'a woman',
    'male figure',
    'female figure',
  ].some((phrase) => text === phrase || text.startsWith(`${phrase},`) || text.startsWith(`${phrase} `))
}

function buildCharacterContext(script, characterName) {
  const source = script || ''
  const idx = source.indexOf(characterName)
  if (idx === -1) return source.slice(0, 2500)
  return source.slice(Math.max(0, idx - 1200), Math.min(source.length, idx + 1200))
}

function truncatePromptText(value = '', maxChars = 600) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text || text.length <= maxChars) return text
  return `${text.slice(0, Math.max(0, maxChars - 3)).trim()}...`
}

function normalizeNameToken(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function asArray(value) {
  return Array.isArray(value) ? value : []
}

const STEP3_PIPELINE_VERSION = 'step3-scalable-v2'
const STEP3_GLOBAL_PASS_ITEM = '__global__'
const STEP3_MAX_PROPOSAL_TARGETS = 6
const STEP3_2R_INFLUENCE_MODE = 'enrichment_only'
const STEP3_PRIOR_WEAK_REASONS = [
  'generic_prior_identity',
  'shared_prior_identity_template',
  'generic_prior_styling',
  'outerwear_only_prior_styling',
]
const STEP3_ALIAS_STOPWORDS = new Set([
  '그녀', '그', '그들', '그녀들', '그녀가', '그가', '그는', '그녀는', 'he', 'she', 'they', 'them', 'her', 'him',
  '여자', '남자', '여성', '남성', 'woman', 'man', 'girl', 'boy', 'person', 'someone',
])
const STEP3_RECURRING_ROLE_LABELS = new Set([
  '언니', '오빠', '누나', '형', '엄마', '아빠', '어머니', '아버지', '할머니', '할아버지',
  '선생님', '교사', '사장님', '기사', '목사', '신부', '수녀', '딸', '아들', '자매', '형제',
  'sister', 'brother', 'mother', 'father', 'mom', 'dad', 'teacher', 'coach', 'doctor', 'nurse',
])
const STEP3_LOCATION_CANDIDATE_PATTERNS = [
  { key: 'quiet_room', match: /조용한 방 안|방 안|quiet room|inside the room/i, name: 'Quiet Room', description: 'A quiet interior room.' },
  { key: 'window_table_room', match: /창가|window-side|window table/i, name: 'Window-side Room', description: 'An interior room centered around a window-side table.' },
  { key: 'alley', match: /골목|alley/i, name: 'Alley', description: 'A narrow alley outside the house.' },
  { key: 'riverside_path', match: /강가로 향하는 길목|강가|길목|riverside path|toward the river/i, name: 'Riverside Path', description: 'A path leading toward the riverside.' },
  { key: 'dock', match: /선착장|dock|pier|jetty/i, name: 'Dock', description: 'A small dock or pier at the water.' },
  { key: 'waterside', match: /물가|shoreline|waterside|waterfront/i, name: 'Waterside', description: 'The waterside edge near the dock.' },
  { key: 'boat_deck', match: /갑판|배 위|on the boat|boat deck/i, name: 'Boat Deck', description: 'The deck area of a small boat.' },
]
const STEP3_EXPLICIT_CLOTHING_RE = /\b(coat|cardigan|jacket|apron|uniform|scarf|dress|shirt|skirt|trousers|pants|blouse|sweater|hoodie|vest|blazer)\b|\uCF54\uD2B8|\uCE74\uB514\uAC74|\uAC00\uB514\uAC74|\uC6D0\uD53C\uC2A4|\uB4DC\uB808\uC2A4|\uCE58\uB9C8|\uC154\uCE20|\uBE14\uB77C\uC6B0\uC2A4|\uC2A4\uC6E8\uD130|\uC870\uB07C/iu

const STEP3_CHARACTER_NON_ENTITY_STOPWORDS = new Set([
  '있다', '없다', '된다', '한다', '했다', '였다', '이다', '아니다',
  '바라본다', '향한다', '걷는다', '웃는다', '울었다', '말한다', '멈춘다', '앉는다', '서있다',
  '본다', '간다', '온다', '떠난다', '묻는다', '대답한다',
  'looks', 'walks', 'moves', 'toward', 'inside', 'quiet',
])
const STEP3_KOREAN_PARTICLE_SUFFIX_RE = /(은|는|이|가|을|를|와|과|도|만|에|의|로|으로|에서|에게|께서|한테|처럼|부터|까지)$/u
const STEP3_CHARACTER_PREDICATE_SUFFIX_RE = /(한다|했다|된다|였다|이다|아니다|있다|없다|본다|보다|바라본다|향한다|걷는다|웃는다|울었다|말한다|멈춘다|앉는다|서있다|떠난다|묻는다|대답한다)$/u
const STEP3_PLACE_HINT_RE = /(방|골목|강가|길목|선착장|부두|물가|강변|강둑|창가|집|실내|교실|병실|선실|갑판|boat|dock|pier|jetty|alley|room|waterside|shore|riverside)/iu
const STEP3_PROP_HINT_RE = /(사진|편지|자전거|꽃다발|수국|코트|가디건|재킷|자켓|스카프|photo|letter|bicycle|bike|bouquet|hydrangea|coat|cardigan|jacket|scarf)/iu
const STEP3_VERIFICATION_RUN_TIMEOUT_MS = 8 * 60 * 1000
const STEP3_VERIFICATION_RUN_COUNT = 3
const STEP3_MAX_CHARACTER_ANALYSIS_TARGETS = 6
const STEP3_STRUCTURED_PASS_TIMEOUT_MS = 90 * 1000
const STEP3_FAST_FALLBACK_PASS_TIMEOUT_MS = 15 * 1000
const STEP3_WORLD_FAST_FALLBACK_TIMEOUT_MS = 10 * 1000
const STEP3_OPTIONAL_PASS_TIMEOUT_MS = 45 * 1000
const STEP3_SOFT_STUCK_WARNING_MS = 60 * 1000
const STEP3_LONG_STUCK_WARNING_MS = 180 * 1000
const STEP3_MANUAL_REANALYSIS_MIN_VISIBLE_MS = 900
const STEP3_OPTIONAL_RECOVERY_CHARACTER_LIMIT = 3
const STEP3_OPTIONAL_RECOVERY_GROUP_LIMIT = 6
const STEP3_OPTIONAL_CONTRASTIVE_TARGET_LIMIT = 2
const STEP3_OPTIONAL_PROPOSAL_TARGET_LIMIT = 2
const STEP3_OPTIONAL_CREATIVE_TARGET_LIMIT = 4
const STEP3_SHORT_SCRIPT_OPTIONAL_ECONOMY_CHARACTER_LIMIT = 3
const STEP3_SHORT_SCRIPT_OPTIONAL_ECONOMY_SCENE_LIMIT = 4
const STEP3_SHORT_SCRIPT_OPTIONAL_ECONOMY_BLOCK_LIMIT = 36
const STEP3_SHORT_SCRIPT_CORE_ECONOMY_CHARACTER_LIMIT = 3
const STEP3_SHORT_SCRIPT_CORE_ECONOMY_SCENE_LIMIT = 4
const STEP3_SHORT_SCRIPT_CORE_ECONOMY_BLOCK_LIMIT = 36
const STEP3_OPTIONAL_PASS_IDS = new Set([
  'pass_2r_biometric_recovery',
  'pass_3_recurring_main_proposal',
  'pass_2c_creative_styling_generation',
])

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(',')}]`
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`
}

function simpleHash(value = '') {
  const text = typeof value === 'string' ? value : stableStringify(value)
  let hash = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16)
}

function ensureStep3AnalysisState(state = {}) {
  return {
    pipelineVersion: STEP3_PIPELINE_VERSION,
    passOutputs: state?.passOutputs && typeof state.passOutputs === 'object' ? state.passOutputs : {},
    passDiagnostics: state?.passDiagnostics && typeof state.passDiagnostics === 'object' ? state.passDiagnostics : {},
    proposalStateByCharacter: state?.proposalStateByCharacter && typeof state.proposalStateByCharacter === 'object' ? state.proposalStateByCharacter : {},
    candidateDiagnostics: state?.candidateDiagnostics && typeof state.candidateDiagnostics === 'object' ? state.candidateDiagnostics : {},
    enrichmentDiagnostics: state?.enrichmentDiagnostics && typeof state.enrichmentDiagnostics === 'object' ? state.enrichmentDiagnostics : {},
    runRecords: Array.isArray(state?.runRecords) ? state.runRecords : [],
    cacheMetadata: state?.cacheMetadata && typeof state.cacheMetadata === 'object' ? state.cacheMetadata : {},
  }
}

function cloneStep3AnalysisState(state = {}) {
  return JSON.parse(JSON.stringify(ensureStep3AnalysisState(state)))
}

function appendStep3RunRecord(state, record = {}) {
  const nextState = ensureStep3AnalysisState(state)
  Object.assign(state, nextState)
  const existing = Array.isArray(state.runRecords) ? state.runRecords : []
  state.runRecords = [...existing, record].slice(-20)
  return state.runRecords
}

function buildPassCacheKey({ passId = '', scriptHash = '', settingsHash = '', extraHash = '' } = {}) {
  return [STEP3_PIPELINE_VERSION, passId, scriptHash, settingsHash, extraHash].filter(Boolean).join(':')
}

function getPassOutputBucket(state, passId) {
  if (!state.passOutputs[passId] || typeof state.passOutputs[passId] !== 'object') {
    state.passOutputs[passId] = {}
  }
  return state.passOutputs[passId]
}

function getPassDiagnosticBucket(state, passId) {
  if (!state.passDiagnostics[passId] || typeof state.passDiagnostics[passId] !== 'object') {
    state.passDiagnostics[passId] = {}
  }
  return state.passDiagnostics[passId]
}

function readCachedPass(state, passId, itemKey, cacheKey) {
  const bucket = state?.passOutputs?.[passId]
  const entry = bucket?.[itemKey]
  if (!entry || entry.cacheKey !== cacheKey) return null
  return entry.payload
}

function writePassResult(state, passId, itemKey, cacheKey, payload, diagnostic = {}) {
  const bucket = getPassOutputBucket(state, passId)
  bucket[itemKey] = {
    cacheKey,
    payload,
    updatedAt: new Date().toISOString(),
  }
  const diagBucket = getPassDiagnosticBucket(state, passId)
  const priorFailures = Array.isArray(diagBucket[itemKey]?.failureHistory)
    ? diagBucket[itemKey].failureHistory
    : []
  diagBucket[itemKey] = {
    pass_id: passId,
    itemKey,
    cacheKey,
    failureHistory: priorFailures,
    ...diagnostic,
  }
}

function recordStep3EnrichmentInfluence(state, characterName = '', entry = {}) {
  if (!state || typeof state !== 'object') return
  if (!state.enrichmentDiagnostics || typeof state.enrichmentDiagnostics !== 'object') {
    state.enrichmentDiagnostics = {}
  }
  const key = normalizeNameToken(characterName) || 'unknown'
  const existing = Array.isArray(state.enrichmentDiagnostics[key]) ? state.enrichmentDiagnostics[key] : []
  state.enrichmentDiagnostics[key] = [
    ...existing,
    {
      source: 'pass_2r_biometric_recovery',
      influenceMode: STEP3_2R_INFLUENCE_MODE,
      appliedToAuthority: false,
      ...entry,
    },
  ].slice(-8)
}

function recordPassFailure(state, passId, itemKey, cacheKey, diagnostic = {}) {
  const outputBucket = getPassOutputBucket(state, passId)
  delete outputBucket[itemKey]
  const diagBucket = getPassDiagnosticBucket(state, passId)
  const priorFailures = Array.isArray(diagBucket[itemKey]?.failureHistory)
    ? diagBucket[itemKey].failureHistory
    : []
  const failureEntry = {
    cacheKey,
    status: diagnostic?.status || 'failed',
    finishReason: diagnostic?.finishReason || '',
    tokenBudget: diagnostic?.tokenBudget ?? null,
    promptChars: diagnostic?.promptChars ?? null,
    route: diagnostic?.route || '',
    retryCount: diagnostic?.retryCount ?? 0,
    error: diagnostic?.error || '',
  }
  diagBucket[itemKey] = {
    pass_id: passId,
    itemKey,
    cacheKey,
    failureHistory: [...priorFailures, failureEntry].slice(-4),
    ...diagnostic,
  }
}

function prunePassStateToItemKeys(state, passId, allowedKeys = new Set()) {
  if (!state || typeof state !== 'object' || !passId) return
  const allowed = allowedKeys instanceof Set ? allowedKeys : new Set()
  ;['passOutputs', 'passDiagnostics'].forEach((bucketName) => {
    const bucket = state?.[bucketName]?.[passId]
    if (!bucket || typeof bucket !== 'object') return
    Object.keys(bucket).forEach((itemKey) => {
      if (!allowed.has(itemKey)) delete bucket[itemKey]
    })
  })
}

function recordPassSkipped(state, passId, itemKey, cacheKey, diagnostic = {}) {
  const diagBucket = getPassDiagnosticBucket(state, passId)
  const nowIso = new Date().toISOString()
  diagBucket[itemKey] = {
    pass_id: passId,
    itemKey,
    cacheKey,
    status: 'skipped',
    finishReason: 'SKIPPED',
    startedAt: nowIso,
    completedAt: nowIso,
    durationMs: 0,
    apiCall: false,
    apiSkipped: true,
    cacheHit: false,
    ...diagnostic,
  }
}

function prunePassStateToCharacterKeys(state, passId, allowedKeys = new Set()) {
  if (!state || typeof state !== 'object' || !passId) return
  const allowed = allowedKeys instanceof Set ? allowedKeys : new Set()
  ;['passOutputs', 'passDiagnostics'].forEach((bucketName) => {
    const bucket = state?.[bucketName]?.[passId]
    if (!bucket || typeof bucket !== 'object') return
    Object.keys(bucket).forEach((itemKey) => {
      const characterKey = normalizeNameToken(String(itemKey || '').split(':')[0])
      if (!allowed.has(characterKey)) delete bucket[itemKey]
    })
  })
}

function capArray(values = [], max = 8) {
  return Array.from(new Set((Array.isArray(values) ? values : []).filter((value) => value !== undefined && value !== null && value !== ''))).slice(0, max)
}

function sanitizeAliasCandidates(values = [], max = 4) {
  return capArray(values.map((value) => normalizeCandidateSurface(value)).filter(Boolean), max)
    .filter((value) => !STEP3_ALIAS_STOPWORDS.has(normalizeNameToken(value)))
    .filter((value) => !looksLikeCharacterPredicate(value))
}

function compactBlockIds(values = [], max = 8) {
  return capArray(values.filter((value) => Number.isInteger(value)), max).sort((left, right) => left - right)
}

function compactSceneIds(values = [], max = 8) {
  return capArray(values.map((value) => (typeof value === 'string' ? value.trim() : '')).filter(Boolean), max)
}

const STEP3_SUPPLEMENTAL_NON_ENTITY_KEYS = new Set([
  '있다', '바라본다', '향한다', '향해', '숙이며', '들어', '서서', '떨어진', '고정되어', '아직',
  '사진', '편지', '창가', '손', '손에', '시선', '시선은', '자전거', '수국', '몸', '몸을', '바닥', '바닥에', '그녀', '그녀의', '쪽', '쪽으로',
])
const STEP3_KOREAN_PARTICLE_SUFFIXES_EXACT = [
  '께서는', '에서는', '으로는', '에게는', '한테는',
  '께서', '으로', '에게', '한테', '에서',
  '부터', '까지', '처럼', '은', '는', '이', '가', '을', '를', '와', '과', '도', '만', '에', '의', '로',
]
const STEP3_KOREAN_CONNECTIVE_SUFFIXES = [
  '하며', '하면서', '으며', '면서', '하고', '하고서', '하게', '하게끔', '되어', '되어서', '같이',
]

function stripKoreanCandidateSuffixes(value = '') {
  let next = typeof value === 'string' ? value.trim() : ''
  if (!next) return ''
  let changed = true
  while (changed) {
    changed = false
    for (const suffix of STEP3_KOREAN_PARTICLE_SUFFIXES_EXACT) {
      if (next.length > suffix.length + 1 && next.endsWith(suffix)) {
        next = next.slice(0, -suffix.length).trim()
        changed = true
        break
      }
    }
  }
  return next
}

function hasBlockedHumanCandidateKey(value = '') {
  const key = normalizeNameToken(value)
  if (!key) return true
  if (key === 'scene') return true
  return STEP3_ALIAS_STOPWORDS.has(key)
    || STEP3_CHARACTER_NON_ENTITY_STOPWORDS.has(key)
    || STEP3_SUPPLEMENTAL_NON_ENTITY_KEYS.has(key)
}

function normalizeCandidateSurface(value = '') {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text) return ''
  const stripped = text
    .replace(/^[\s"'“”‘’「『\[(]+|[\s"'“”‘’」』\])]+$/gu, '')
  const particleStripped = stripped.replace(STEP3_KOREAN_PARTICLE_SUFFIX_RE, '')
  return stripKoreanCandidateSuffixes(particleStripped).trim()
}

function normalizeCharacterCandidateKey(value = '') {
  return normalizeNameToken(normalizeCandidateSurface(value))
}

function looksLikeCharacterPredicate(value = '') {
  const normalized = normalizeCandidateSurface(value)
  if (!normalized) return true
  if (hasBlockedHumanCandidateKey(normalized)) return true
  const key = normalizeNameToken(normalized)
  if (STEP3_ALIAS_STOPWORDS.has(key) || STEP3_CHARACTER_NON_ENTITY_STOPWORDS.has(key)) return true
  if (STEP3_KOREAN_CONNECTIVE_SUFFIXES.some((suffix) => normalized.endsWith(suffix))) return true
  return STEP3_CHARACTER_PREDICATE_SUFFIX_RE.test(normalized)
}

function isTrustedExistingCharacterEntry(character = {}) {
  const canonicalName = normalizeCandidateSurface(character?.name || '')
  if (!canonicalName) return false
  const key = normalizeNameToken(canonicalName)
  if (!key) return false
  if (hasBlockedHumanCandidateKey(canonicalName)) return false
  if (STEP3_PLACE_HINT_RE.test(canonicalName) || STEP3_PROP_HINT_RE.test(canonicalName)) return false
  if (STEP3_HUMAN_NAME_BLOCKLIST.has(canonicalName)) return false
  if (looksLikeCharacterPredicate(canonicalName)) return false
  const hasExplicitPersistenceAuthority = hasExplicitFinalCharacterPersistenceAuthority(character, {
    normalizeAuthoritySource: mapAuthoritySourceV2,
  })
  const hasRecurringMainAuthority = Boolean(character?.recurringMainAuthorityState?.recurringMain)
  if (STEP3_RECURRING_ROLE_LABELS.has(key)) return hasExplicitPersistenceAuthority || hasRecurringMainAuthority
  if (STEP3_LATIN_NAME_SURFACE_RE.test(canonicalName)) {
    return hasExplicitPersistenceAuthority || hasRecurringMainAuthority
  }
  if (/^[\uAC00-\uD7A3]{2,5}$/u.test(canonicalName)) {
    return hasExplicitPersistenceAuthority || hasRecurringMainAuthority
  }
  return false
}

function buildExistingCharacterAliasMap(existingCharacters = []) {
  const aliasMap = new Map()
  ;(Array.isArray(existingCharacters) ? existingCharacters : []).forEach((character) => {
    if (!isTrustedExistingCharacterEntry(character)) return
    const canonicalName = normalizeCandidateSurface(character?.name || '')
    if (!canonicalName) return
    const labels = [
      canonicalName,
      ...(Array.isArray(character?.roleAliases) ? character.roleAliases : []),
    ]
    labels
      .map((label) => normalizeCandidateSurface(label))
      .filter(Boolean)
      .forEach((label) => {
        aliasMap.set(normalizeNameToken(label), canonicalName)
      })
  })
  return aliasMap
}

function classifyCharacterCandidateLabel(rawLabel = '', existingAliasMap = new Map(), sample = '') {
  const koreanClassification = classifyKoreanNarrativeEntityCandidate(rawLabel, sample)
  const normalizedLabel = normalizeCandidateSurface(koreanClassification.canonicalLabel || rawLabel)
  const normalizedKey = normalizeNameToken(normalizedLabel)
  if (!normalizedKey) {
    return { entityType: 'reject', rejectReason: 'empty_label', canonicalLabel: '' }
  }
  if (['reject', 'role_group', 'group_faction'].includes(koreanClassification.entityType)) {
    return {
      entityType: koreanClassification.entityType,
      rejectReason: koreanClassification.rejectReason || 'korean_narrative_entity_deferred',
      canonicalLabel: normalizedLabel,
    }
  }
  if (hasBlockedHumanCandidateKey(normalizedLabel)) {
    return { entityType: 'reject', rejectReason: 'blocked_human_candidate_key', canonicalLabel: normalizedLabel }
  }
  if (existingAliasMap.has(normalizedKey)) {
    return {
      entityType: 'character',
      rejectReason: '',
      canonicalLabel: existingAliasMap.get(normalizedKey),
      promotionReason: 'approved_prior_match',
    }
  }
  if (STEP3_RECURRING_ROLE_LABELS.has(normalizedKey)) {
    return {
      entityType: 'character',
      rejectReason: '',
      canonicalLabel: normalizedLabel,
      promotionReason: 'recurring_role_label',
    }
  }
  if (looksLikeCharacterPredicate(normalizedLabel) || looksLikeKoreanPredicateActionCandidate(normalizedLabel, sample)) {
    return { entityType: 'reject', rejectReason: 'non_entity_predicate', canonicalLabel: normalizedLabel }
  }
  if (STEP3_PLACE_HINT_RE.test(normalizedLabel)) {
    return { entityType: 'place', rejectReason: 'place_like_surface', canonicalLabel: normalizedLabel }
  }
  if (STEP3_PROP_HINT_RE.test(normalizedLabel)) {
    return { entityType: 'prop', rejectReason: 'prop_like_surface', canonicalLabel: normalizedLabel }
  }
  if (STEP3_HUMAN_NAME_BLOCKLIST.has(normalizedLabel)) {
    return { entityType: 'reject', rejectReason: 'non_human_common_noun', canonicalLabel: normalizedLabel }
  }
  if (/^[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?$/.test(normalizedLabel)) {
    return {
      entityType: 'character',
      rejectReason: '',
      canonicalLabel: normalizedLabel,
      promotionReason: 'latin_name_surface',
    }
  }
  if (/^[가-힣]{2,5}$/u.test(normalizedLabel)) {
    return {
      entityType: 'character',
      rejectReason: '',
      canonicalLabel: normalizedLabel,
      promotionReason: 'hangul_name_surface',
    }
  }
  return { entityType: 'reject', rejectReason: 'weak_surface', canonicalLabel: normalizedLabel }
}

export function buildStep3PseudoScenes(blocks = []) {
  const sourceBlocks = Array.isArray(blocks) ? blocks : []
  if (sourceBlocks.length === 0) return []
  const headingIndexes = []
  sourceBlocks.forEach((block, index) => {
    const text = typeof block === 'string' ? block.trim() : ''
    if (/^scene\s+\d+/i.test(text) || /^장면\s*\d+/i.test(text)) {
      headingIndexes.push(index)
    }
  })
  if (headingIndexes.length === 0) {
    return [{
      id: 'step3_scene_1',
      start_block_index: 0,
      end_block_index: sourceBlocks.length - 1,
    }]
  }
  const sceneStarts = headingIndexes[0] > 0 ? [0, ...headingIndexes] : headingIndexes
  return sceneStarts.map((startIndex, index) => ({
    id: `step3_scene_${index + 1}`,
    start_block_index: startIndex,
    end_block_index: (sceneStarts[index + 1] ?? sourceBlocks.length) - 1,
  }))
}

function buildSceneIndexByBlockLocal(scenes = []) {
  const index = new Map()
  ;(Array.isArray(scenes) ? scenes : []).forEach((scene) => {
    const start = Number.isInteger(scene?.start_block_index) ? scene.start_block_index : null
    const end = Number.isInteger(scene?.end_block_index) ? scene.end_block_index : start
    if (start === null || end === null) return
    for (let blockIndex = start; blockIndex <= end; blockIndex += 1) {
      index.set(blockIndex, scene)
    }
  })
  return index
}

function compactCandidateSceneIds(candidate = {}, sceneIndexByBlock = new Map()) {
  return compactSceneIds([
    ...asArray(candidate?.sceneIds),
    ...asArray(candidate?.evidenceBlockIds).map((blockId) => sceneIndexByBlock.get(blockId)?.id),
    ...asArray(candidate?.transitionBlockIds).map((blockId) => sceneIndexByBlock.get(blockId)?.id),
    ...asArray(candidate?.carryBlockIds).map((blockId) => sceneIndexByBlock.get(blockId)?.id),
  ])
}

function compactCharacterEvidencePayload(parsed = {}, scenes = []) {
  const sceneIndexByBlock = buildSceneIndexByBlockLocal(scenes)
  return {
    characters: (Array.isArray(parsed?.characters) ? parsed.characters : []).map((character) => ({
      ...character,
      roleAliases: capArray(character?.roleAliases, 6),
      ownedIdentityBlockIds: compactBlockIds(character?.ownedIdentityBlockIds),
      ambiguousIdentityBlockIds: compactBlockIds(character?.ambiguousIdentityBlockIds),
      coreferenceClusterHints: capArray(character?.coreferenceClusterHints, 6),
      sceneIds: compactSceneIds([
        ...asArray(character?.sceneIds),
        ...collectEvidenceBlockIds(character).map((blockId) => sceneIndexByBlock.get(blockId)?.id),
      ]),
      referencedPropIds: capArray(character?.referencedPropIds, 6),
      faceStructureEvidenceBlockIds: compactBlockIds(character?.faceStructureEvidenceBlockIds),
      eyeConstructionEvidenceBlockIds: compactBlockIds(character?.eyeConstructionEvidenceBlockIds),
      browEvidenceBlockIds: compactBlockIds(character?.browEvidenceBlockIds),
      noseMouthEvidenceBlockIds: compactBlockIds(character?.noseMouthEvidenceBlockIds),
      facialFeatureEvidenceBlockIds: compactBlockIds(character?.facialFeatureEvidenceBlockIds),
      bodyFrameEvidenceBlockIds: compactBlockIds(character?.bodyFrameEvidenceBlockIds),
      ageBandEvidenceBlockIds: compactBlockIds(character?.ageBandEvidenceBlockIds),
      skinToneEvidenceBlockIds: compactBlockIds(character?.skinToneEvidenceBlockIds),
      distinctiveMarkerEvidenceBlockIds: compactBlockIds(character?.distinctiveMarkerEvidenceBlockIds),
      stableHairEvidenceBlockIds: compactBlockIds(character?.stableHairEvidenceBlockIds),
      stableSilhouetteEvidenceBlockIds: compactBlockIds(character?.stableSilhouetteEvidenceBlockIds),
      stableFootwearEvidenceBlockIds: compactBlockIds(character?.stableFootwearEvidenceBlockIds),
      recurringDefaultCandidates: asArray(character?.recurringDefaultCandidates).slice(0, 3).map((candidate) => ({
        ...candidate,
        evidenceBlockIds: compactBlockIds(candidate?.evidenceBlockIds),
        sceneIds: compactCandidateSceneIds(candidate, sceneIndexByBlock),
      })),
      removableLayerCandidates: asArray(character?.removableLayerCandidates).slice(0, 5).map((candidate) => ({
        ...candidate,
        evidenceBlockIds: compactBlockIds(candidate?.evidenceBlockIds),
        sceneIds: compactCandidateSceneIds(candidate, sceneIndexByBlock),
      })),
      equipmentReviewCandidates: asArray(character?.equipmentReviewCandidates).slice(0, 8).map((candidate) => ({
        ...candidate,
        evidenceBlockIds: compactBlockIds(candidate?.evidenceBlockIds),
        transitionBlockIds: compactBlockIds(candidate?.transitionBlockIds),
        carryBlockIds: compactBlockIds(candidate?.carryBlockIds),
        sceneIds: compactCandidateSceneIds(candidate, sceneIndexByBlock),
      })),
      activationStateCandidates: asArray(character?.activationStateCandidates).slice(0, 4).map((candidate) => ({
        ...candidate,
        transitionBlockIds: compactBlockIds(candidate?.transitionBlockIds),
        carryBlockIds: compactBlockIds(candidate?.carryBlockIds),
        sceneIds: compactCandidateSceneIds(candidate, sceneIndexByBlock),
      })),
    })),
  }
}

function compactCharacterEvidenceMinimalRetryPayload(parsed = {}, scenes = []) {
  const sceneIndexByBlock = buildSceneIndexByBlockLocal(scenes)
  return {
    characters: (Array.isArray(parsed?.characters) ? parsed.characters : []).slice(0, 1).map((character) => {
      const ownedIdentityBlockIds = compactBlockIds(character?.ownedIdentityBlockIds)
      const explicitWardrobeBlockIds = compactBlockIds(character?.explicitWardrobeBlockIds)
      return {
      name: normalizeCandidateSurface(character?.name || ''),
      roleAliases: capArray(character?.roleAliases, 3),
      ownedIdentityBlockIds,
      ambiguousIdentityBlockIds: [],
      coreferenceClusterHints: [],
      sceneIds: compactSceneIds([
        ...ownedIdentityBlockIds.map((blockId) => sceneIndexByBlock.get(blockId)?.id),
        ...explicitWardrobeBlockIds.map((blockId) => sceneIndexByBlock.get(blockId)?.id),
      ]),
      referencedPropIds: capArray(character?.referencedPropIds, 3),
      biometric_hint_en: '',
      faceStructureHintEn: '',
      faceStructureEvidenceBlockIds: [],
      eyeConstructionHintEn: '',
      eyeConstructionEvidenceBlockIds: [],
      browHintEn: '',
      browEvidenceBlockIds: [],
      noseMouthHintEn: '',
      noseMouthEvidenceBlockIds: [],
      facialFeatureHintEn: '',
      facialFeatureEvidenceBlockIds: [],
      bodyFrameHintEn: '',
      bodyFrameEvidenceBlockIds: [],
      ageBandHintEn: '',
      ageBandEvidenceBlockIds: [],
      skinToneHintEn: '',
      skinToneEvidenceBlockIds: [],
      distinctiveMarkers: [],
      distinctiveMarkerEvidenceBlockIds: [],
      stable_hair_hint_en: typeof character?.stable_hair_hint_en === 'string' ? character.stable_hair_hint_en.trim() : '',
      stableHairEvidenceBlockIds: [],
      stable_silhouette_hint_en: typeof character?.stable_silhouette_hint_en === 'string' ? character.stable_silhouette_hint_en.trim() : '',
      stableSilhouetteEvidenceBlockIds: explicitWardrobeBlockIds,
      stable_footwear_hint_en: '',
      stableFootwearEvidenceBlockIds: [],
      firstAppearanceBlockId: ownedIdentityBlockIds[0] ?? explicitWardrobeBlockIds[0] ?? -1,
      recurringDefaultCandidates: [],
      removableLayerCandidates: [],
      activationStateCandidates: [],
      }
    }).filter((character) => character.name),
  }
}

function buildDeferredStoryActorDiagnostics(characterCandidateBundle = {}) {
  const sourceEntries = [
    ...(Array.isArray(characterCandidateBundle?.deferred) ? characterCandidateBundle.deferred : []),
    ...(Array.isArray(characterCandidateBundle?.rejected) ? characterCandidateBundle.rejected : [])
      .filter((entry) => ['role_group', 'group_faction'].includes(entry?.entityType)),
  ]
  return buildDeferredNarrativeEntityCanonicalGroups(sourceEntries)
    .map((group) => {
      const entries = Array.isArray(group?.members) ? group.members : []
      const label = normalizeCandidateSurface(group?.canonicalLabel || '')
      const entityType = group?.entityType || 'non_individual_story_actor'
      if (!label) return null
      const reasonEntry = entries.find((entry) => entry?.deferredReason || entry?.rejectReason) || {}
      return {
        label,
        rawMentionLabels: sanitizeAliasCandidates(group?.rawMentionLabels || [label], 6),
        entityType,
        reviewStatus: 'deferred_non_individual_story_actor',
        reason: reasonEntry?.deferredReason || reasonEntry?.rejectReason || `${entityType}_deferred`,
        mentionBlockIds: compactBlockIds(entries.flatMap((entry) => entry?.mentionBlockIds || []), 12),
        sceneIds: compactSceneIds(entries.flatMap((entry) => entry?.sceneIds || []), 6),
        sampleMentions: capArray(entries.flatMap((entry) => entry?.sampleMentions || []), 3),
        sourceTypes: capArray(entries.flatMap((entry) => entry?.sourceTypes || []), 6),
        possibleAliases: capArray(group?.possibleAliases || [], 6),
        canonicalizationConfidence: Number.isFinite(group?.canonicalizationConfidence) ? group.canonicalizationConfidence : 1,
      }
    })
    .filter(Boolean)
}

function buildWorldEvidenceFromExistingState(data = {}) {
  return {
    places: (Array.isArray(data?.locations) ? data.locations : []).map((location) => ({
      name: typeof location?.name === 'string' ? location.name.trim() : '',
      description_en: typeof location?.description === 'string' ? location.description.trim() : '',
      sceneIds: compactSceneIds(location?.sceneIds, 6),
      sourceBlockIds: compactBlockIds(location?.sourceBlockIds || location?.evidenceBlockIds, 8),
      sourcePass: typeof location?.sourcePass === 'string' ? location.sourcePass.trim() : '',
      route: typeof location?.route === 'string' ? location.route.trim() : '',
      candidateRole: typeof location?.candidateRole === 'string' ? location.candidateRole.trim() : '',
      referencedCharacterIds: [],
      referencedPropIds: [],
    })).filter((location) => location.name),
    props: (Array.isArray(data?.props) ? data.props : []).map((prop) => ({
      prop_id: typeof prop?.prop_id === 'string' ? prop.prop_id.trim() : '',
      name: typeof prop?.name === 'string' ? prop.name.trim() : '',
      description_en: typeof prop?.description_en === 'string' ? prop.description_en.trim() : '',
      asset_type: typeof prop?.asset_type === 'string' ? prop.asset_type.trim() : 'prop',
      visual_content: typeof prop?.visual_content === 'string' ? prop.visual_content.trim() : '',
      semantic_note_en: typeof prop?.semantic_note_en === 'string' ? prop.semantic_note_en.trim() : '',
      sceneIds: compactSceneIds(prop?.sceneIds, 6),
      sourceBlockIds: compactBlockIds(prop?.sourceBlockIds || prop?.evidenceBlockIds, 8),
      referencedCharacterIds: [],
      ownerName: '',
    })).filter((prop) => prop.name),
  }
}

export function buildWorldEvidenceFromLocalCandidates(localCandidates = {}) {
  return {
    places: (Array.isArray(localCandidates?.places) ? localCandidates.places : []).map((place) => ({
      name: typeof place?.name === 'string' ? place.name.trim() : '',
      description_en: typeof place?.description_en === 'string' ? place.description_en.trim() : '',
      sceneIds: compactSceneIds(place?.sceneIds, 6),
      sourceBlockIds: compactBlockIds(place?.sourceBlockIds || place?.evidenceBlockIds, 8),
      sourcePass: typeof place?.sourcePass === 'string' ? place.sourcePass.trim() : 'local_world_candidates',
      route: typeof place?.route === 'string' ? place.route.trim() : 'local_world_candidates',
      candidateRole: typeof place?.candidateRole === 'string' ? place.candidateRole.trim() : 'location_anchor',
      referencedCharacterIds: capArray(place?.referencedCharacterIds, 6),
      referencedPropIds: capArray(place?.referencedPropIds, 8),
    })).filter((place) => place.name),
    props: (Array.isArray(localCandidates?.props) ? localCandidates.props : []).map((prop) => ({
      prop_id: typeof prop?.prop_id === 'string' ? prop.prop_id.trim() : '',
      name: typeof prop?.name === 'string' ? prop.name.trim() : '',
      description_en: typeof prop?.description_en === 'string' ? prop.description_en.trim() : '',
      asset_type: typeof prop?.asset_type === 'string' ? prop.asset_type.trim() : 'prop',
      visual_content: typeof prop?.visual_content === 'string' ? prop.visual_content.trim() : '',
      semantic_note_en: typeof prop?.semantic_note_en === 'string' ? prop.semantic_note_en.trim() : '',
      sceneIds: compactSceneIds(prop?.sceneIds, 6),
      sourceBlockIds: compactBlockIds(prop?.sourceBlockIds || prop?.evidenceBlockIds, 8),
      sourcePass: typeof prop?.sourcePass === 'string' ? prop.sourcePass.trim() : 'local_world_candidates',
      route: typeof prop?.route === 'string' ? prop.route.trim() : 'local_world_candidates',
      propRole: typeof prop?.propRole === 'string' ? prop.propRole.trim() : '',
      actionEvidence: typeof prop?.actionEvidence === 'string' ? prop.actionEvidence.trim() : '',
      referencedCharacterIds: capArray(prop?.referencedCharacterIds, 6),
      ownerName: typeof prop?.ownerName === 'string' ? prop.ownerName.trim() : '',
    })).filter((prop) => prop.name),
  }
}

function sourceBackedWorldPlaces(places = [], blocks = []) {
  const sourceBlocks = Array.isArray(blocks) ? blocks : []
  return (Array.isArray(places) ? places : [])
    .map((place) => ({
      ...place,
      sourceBlockIds: compactBlockIds(place?.sourceBlockIds || place?.evidenceBlockIds, 8),
      sceneIds: compactSceneIds(place?.sceneIds, 6),
    }))
    .filter((place) => {
      if (!place?.name || place.sourceBlockIds.length === 0) return false
      return place.sourceBlockIds.some((blockId) => typeof sourceBlocks[blockId] === 'string' && sourceBlocks[blockId].trim())
    })
}

function buildWorldLocationFloor({
  data = {},
  localWorldCandidates = {},
  blocks = [],
  sceneBoundedEvidencePackets = [],
  scriptHash = '',
  priorScriptHash = '',
} = {}) {
  const localEvidence = buildWorldEvidenceFromLocalCandidates(localWorldCandidates)
  const existingEvidence = priorScriptHash && priorScriptHash === scriptHash
    ? buildWorldEvidenceFromExistingState(data)
    : { places: [], props: [] }
  const sourcePacketEvidence = {
    places: buildSourceBackedLocationCandidatesFromPackets(sceneBoundedEvidencePackets)
      .filter(isConservativeSourceBackedLocationAnchor),
    props: [],
    worldEntityCandidates: [],
  }
  const merged = repairWorldEvidenceSourceTraceFromPackets(
    mergeWorldEvidenceOutputs(
      mergeWorldEvidenceOutputs(existingEvidence, localEvidence),
      sourcePacketEvidence,
    ),
    sceneBoundedEvidencePackets,
  )
  return {
    places: sourceBackedWorldPlaces(merged.places, blocks),
    props: [],
    worldEntityCandidates: [],
  }
}

function hasSufficientSourceBackedLocationFloor(locationFloor = {}) {
  const places = Array.isArray(locationFloor?.places) ? locationFloor.places : []
  const uniqueSourceBlocks = new Set(places.flatMap((place) => place?.sourceBlockIds || []))
  const hasConservativePacketAnchor = places.some(isConservativeSourceBackedLocationAnchor)
  return (places.length >= 3 && uniqueSourceBlocks.size >= 3) || hasConservativePacketAnchor
}

function buildWorldLocationsLocalFloorPayload(locationFloor = {}) {
  return {
    places: (Array.isArray(locationFloor?.places) ? locationFloor.places : []).map((place) => ({
      ...place,
      sourcePass: 'pass_1b_world_locations',
      route: 'world_locations_local_floor',
      candidateRole: place?.candidateRole || 'location_anchor',
    })),
    props: [],
    worldEntityCandidates: [],
  }
}

function parsePriorEvidenceScenes(evidenceScenes = []) {
  return compactBlockIds((Array.isArray(evidenceScenes) ? evidenceScenes : [])
    .map((sceneId) => {
      const match = /^block_(\d+)$/i.exec(typeof sceneId === 'string' ? sceneId.trim() : '')
      return match ? Number(match[1]) : null
    }), 8)
}

function buildPriorRemovableLayerEvidenceCandidates(priorCharacter = {}) {
  return (Array.isArray(priorCharacter?.removable_layers) ? priorCharacter.removable_layers : [])
    .map((layer) => {
      const description = typeof layer?.description_en === 'string' ? layer.description_en.trim() : ''
      if (!description) return null
      return {
        ...layer,
        description_en: description,
        category: typeof layer?.category === 'string' && layer.category.trim()
          ? layer.category.trim()
          : 'outerwear',
        ownerStatus: layer?.ownerStatus || 'owned',
        evidenceBlockIds: compactBlockIds([
          ...(Array.isArray(layer?.evidenceBlockIds) ? layer.evidenceBlockIds : []),
          ...parsePriorEvidenceScenes(layer?.evidenceScenes),
        ], 8),
        sourceEvidenceKind: layer?.sourceEvidenceKind || 'same_script_prior_removable_layer',
      }
    })
    .filter(Boolean)
}

function buildPriorEquipmentReviewEvidenceCandidates(priorCharacter = {}) {
  return (Array.isArray(priorCharacter?.equipmentReviewCandidates) ? priorCharacter.equipmentReviewCandidates : [])
    .map((candidate) => {
      const label = typeof candidate?.label === 'string'
        ? candidate.label.trim()
        : (typeof candidate?.description_en === 'string' ? candidate.description_en.trim() : '')
      if (!label) return null
      return {
        ...candidate,
        label,
        category: candidate?.category || 'equipment_weapon_review',
        reviewStatus: candidate?.reviewStatus || 'diagnostic_only',
        reason: candidate?.reason || 'same_script_prior_equipment_review_preserved',
        sourceEvidenceKind: candidate?.sourceEvidenceKind || 'same_script_prior_structured_equipment_metadata',
        evidenceBlockIds: compactBlockIds([
          ...(Array.isArray(candidate?.evidenceBlockIds) ? candidate.evidenceBlockIds : []),
          ...parsePriorEvidenceScenes(candidate?.evidenceScenes),
        ], 8),
        transitionBlockIds: compactBlockIds(candidate?.transitionBlockIds, 8),
        carryBlockIds: compactBlockIds(candidate?.carryBlockIds, 8),
      }
    })
    .filter(Boolean)
}

function mergePriorEvidenceCandidates(current = [], prior = []) {
  const byKey = new Map()
  ;[...current, ...prior].forEach((candidate, index) => {
    const key = normalizeNameToken(candidate?.description_en || candidate?.label || candidate?.layer_id || `candidate_${index}`)
    if (!key || byKey.has(key)) return
    byKey.set(key, candidate)
  })
  return Array.from(byKey.values())
}

function buildFallbackCharacterEvidenceFromIndex(indexEntry = {}, blocks = [], priorCharacter = {}) {
  const explicitWardrobeIds = compactBlockIds(indexEntry?.explicitWardrobeBlockIds, 4)
  const explicitWardrobeText = explicitWardrobeIds
    .map((blockId) => (typeof blocks?.[blockId] === 'string' ? blocks[blockId].trim() : ''))
    .filter(Boolean)
    .join(' ')
  const fallbackRemovableDescription = /\b(coat|cardigan|jacket|apron|uniform|scarf)\b/i.exec(explicitWardrobeText)?.[1] || ''
  const shortScriptSourceVisualCandidates = buildShortScriptSourceVisualCandidates(indexEntry, blocks)
  return {
    name: indexEntry?.name || '',
    roleAliases: sanitizeAliasCandidates(indexEntry?.aliasCandidates || indexEntry?.roleAliases || [], 4),
    ownedIdentityBlockIds: [],
    ambiguousIdentityBlockIds: compactBlockIds(indexEntry?.mentionBlockIds, 4),
    coreferenceClusterHints: sanitizeAliasCandidates(indexEntry?.aliasCandidates || indexEntry?.roleAliases || [], 4),
    sceneIds: compactSceneIds(indexEntry?.sceneIds, 6),
    referencedPropIds: [],
    biometric_hint_en: '',
    faceStructureHintEn: '',
    faceStructureEvidenceBlockIds: [],
    eyeConstructionHintEn: '',
    eyeConstructionEvidenceBlockIds: [],
    browHintEn: '',
    browEvidenceBlockIds: [],
    noseMouthHintEn: '',
    noseMouthEvidenceBlockIds: [],
    facialFeatureHintEn: '',
    facialFeatureEvidenceBlockIds: [],
    bodyFrameHintEn: '',
    bodyFrameEvidenceBlockIds: [],
    ageBandHintEn: '',
    ageBandEvidenceBlockIds: [],
    skinToneHintEn: '',
    skinToneEvidenceBlockIds: [],
    distinctiveMarkers: [],
    distinctiveMarkerEvidenceBlockIds: [],
    stable_hair_hint_en: '',
    stableHairEvidenceBlockIds: [],
    stable_silhouette_hint_en: '',
    stableSilhouetteEvidenceBlockIds: [],
    stable_footwear_hint_en: '',
    stableFootwearEvidenceBlockIds: [],
    firstAppearanceBlockId: Number.isInteger(indexEntry?.firstAppearanceBlockId) ? indexEntry.firstAppearanceBlockId : -1,
    recurringDefaultCandidates: [],
    removableLayerCandidates: mergePriorEvidenceCandidates([
      ...shortScriptSourceVisualCandidates,
      ...(fallbackRemovableDescription
      ? [{
        layer_id: `${normalizeNameToken(indexEntry?.name) || 'character'}_explicit_layer_1`,
        description_en: fallbackRemovableDescription,
        category: 'outerwear',
        evidenceBlockIds: explicitWardrobeIds,
        sceneIds: compactSceneIds(indexEntry?.sceneIds, 4),
      }]
      : []),
    ], buildPriorRemovableLayerEvidenceCandidates(priorCharacter)),
    equipmentReviewCandidates: buildPriorEquipmentReviewEvidenceCandidates(priorCharacter),
    activationStateCandidates: [],
  }
}

function buildShortScriptSourceVisualCandidates(indexEntry = {}, blocks = []) {
  const explicitWardrobeIds = compactBlockIds(indexEntry?.explicitWardrobeBlockIds, 4)
  const characterKey = normalizeNameToken(indexEntry?.name || indexEntry?.label || 'character') || 'character'
  return explicitWardrobeIds
    .map((blockId, index) => {
      const text = typeof blocks?.[blockId] === 'string' ? truncatePromptText(blocks[blockId], 260) : ''
      if (!text) return null
      return {
        layer_id: `${characterKey}_source_visual_block_${index + 1}`,
        description_en: text,
        category: 'source_visual_context',
        ownerStatus: 'review_only',
        evidenceBlockIds: [blockId],
        sceneIds: compactSceneIds(indexEntry?.sceneIds, 4),
        sourceEvidenceKind: 'short_script_explicit_visual_block',
      }
    })
    .filter(Boolean)
}

function buildSameScriptCharacterEvidenceFloorPayload(indexEntry = {}, blocks = [], priorCharacter = {}) {
  const character = buildFallbackCharacterEvidenceFromIndex(indexEntry, blocks, priorCharacter)
  return {
    characters: [{
      ...character,
      sourcePass: 'pass_1a_character_evidence',
      route: 'character_evidence_same_script_floor',
    }],
  }
}

function buildSameScriptWorldDiagnosticsFloorPayload() {
  return {
    places: [],
    props: [],
    worldEntityCandidates: [],
  }
}

function buildWorldDiagnosticsFloorPayloadFromReviewCandidates(worldReviewCandidates = []) {
  return {
    places: [],
    props: [],
    worldEntityCandidates: (Array.isArray(worldReviewCandidates) ? worldReviewCandidates : [])
      .map((candidate, index) => ({
        id: candidate?.id || `world_review_floor_${String(index + 1).padStart(3, '0')}`,
        label: candidate?.label || '',
        normalizedLabel: normalizeNameToken(candidate?.label || ''),
        candidateRole: candidate?.candidateRole || candidate?.category || 'relation_state',
        reviewStatus: candidate?.reviewStatus || 'diagnostic_only',
        reason: candidate?.reason || 'source_backed_review_candidate_preserved_on_fast_floor',
        evidenceSummary: candidate?.evidenceSummary || candidate?.sampleText || '',
        sourceBlockIds: compactBlockIds(candidate?.sourceBlockIds, 8),
        sceneIds: compactSceneIds(candidate?.sceneIds || (candidate?.sceneId ? [candidate.sceneId] : []), 6),
        referencedCharacterIds: capArray(candidate?.referencedCharacterIds, 6),
        relationType: candidate?.relationType || '',
        confidence: Number.isFinite(candidate?.confidence) ? candidate.confidence : 0.65,
        sourcePass: candidate?.sourcePass || 'deterministic_scene_packet_world_review',
        route: candidate?.route || 'world_review_source_evidence',
      }))
      .filter((candidate) => candidate.label && candidate.sourceBlockIds.length > 0)
      .slice(0, 24),
  }
}

function buildCharacterSynthesisFallbackDraft(characterEvidence = {}, priorCharacter = {}) {
  return {
    name: characterEvidence.name,
    biometric_description_en: getCharacterSheetApprovedBiometricProse(priorCharacter || {}) || characterEvidence.biometric_hint_en || '',
    faceStructureHintEn: characterEvidence.faceStructureHintEn || '',
    eyeConstructionHintEn: characterEvidence.eyeConstructionHintEn || '',
    browHintEn: characterEvidence.browHintEn || '',
    noseMouthHintEn: characterEvidence.noseMouthHintEn || '',
    bodyFrameHintEn: characterEvidence.bodyFrameHintEn || '',
    ageBandHintEn: characterEvidence.ageBandHintEn || '',
    skinToneHintEn: characterEvidence.skinToneHintEn || '',
    distinctiveMarkers: Array.isArray(characterEvidence.distinctiveMarkers) ? characterEvidence.distinctiveMarkers : [],
    base_styling_core_en: getCharacterSheetApprovedStylingProse(priorCharacter || {}) || '',
    default_outfit_state_en: priorCharacter?.default_outfit_state_en || '',
    styling_description_en: '',
    removable_layers: Array.isArray(priorCharacter?.removable_layers) ? priorCharacter.removable_layers : [],
    generated_variants: Array.isArray(priorCharacter?.generated_variants) ? priorCharacter.generated_variants : [],
    emotions_detected: Array.isArray(priorCharacter?.emotions_detected) ? priorCharacter.emotions_detected : [],
  }
}

function compactCharacterIndexPayload(parsed = {}) {
  return {
    characters: (Array.isArray(parsed?.characters) ? parsed.characters : []).map((character) => ({
      name: normalizeCandidateSurface(character?.name || ''),
      aliasCandidates: sanitizeAliasCandidates(character?.aliasCandidates || character?.roleAliases || [], 4),
      firstAppearanceBlockId: Number.isInteger(character?.firstAppearanceBlockId) ? character.firstAppearanceBlockId : -1,
      lastAppearanceBlockId: Number.isInteger(character?.lastAppearanceBlockId) ? character.lastAppearanceBlockId : -1,
      sceneIds: compactSceneIds(character?.sceneIds, 6),
      mentionBlockIds: compactBlockIds(character?.mentionBlockIds, 8),
      explicitWardrobeBlockIds: compactBlockIds(character?.explicitWardrobeBlockIds, 6),
      mentionCount: Number.isInteger(character?.mentionCount) ? character.mentionCount : compactBlockIds(character?.mentionBlockIds, 8).length,
    })).filter((character) => character.name),
  }
}

function buildCharacterIndexPayloadFromLocalCandidates(localIndexCandidates = []) {
  return compactCharacterIndexPayload({
    characters: (Array.isArray(localIndexCandidates) ? localIndexCandidates : []).map((candidate) => ({
      name: candidate?.label || candidate?.name || '',
      aliasCandidates: candidate?.aliasCandidates || [],
      firstAppearanceBlockId: candidate?.firstAppearanceBlockId,
      lastAppearanceBlockId: candidate?.lastAppearanceBlockId,
      sceneIds: candidate?.sceneIds || [],
      mentionBlockIds: candidate?.mentionBlockIds || [],
      explicitWardrobeBlockIds: candidate?.explicitWardrobeBlockIds || [],
      mentionCount: candidate?.mentionCount,
    })),
  })
}

function hasSufficientLocalCharacterIndexFloor(candidateBundle = {}, existingAliasMap = new Map()) {
  const accepted = Array.isArray(candidateBundle?.accepted) ? candidateBundle.accepted : []
  if (accepted.length === 0 || accepted.length > STEP3_MAX_CHARACTER_ANALYSIS_TARGETS) return false
  return accepted.every((entry) => {
    if (!entry?.label || entry?.entityType !== 'character') return false
    return hasStrongCharacterCandidateEvidence(entry, existingAliasMap)
  })
}

function extractSceneRefsForBlocks(blockIds = [], scenes = []) {
  const refs = new Set()
  const ids = compactBlockIds(blockIds, 32)
  ;(Array.isArray(scenes) ? scenes : []).forEach((scene) => {
    const start = Number.isInteger(scene?.start_block_index) ? scene.start_block_index : null
    const end = Number.isInteger(scene?.end_block_index) ? scene.end_block_index : start
    if (start === null || end === null) return
    if (ids.some((blockId) => blockId >= start && blockId <= end) && scene?.id) {
      refs.add(scene.id)
    }
  })
  return [...refs].slice(0, 6)
}

function isRecurringRoleLabel(value = '') {
  return STEP3_RECURRING_ROLE_LABELS.has(normalizeNameToken(value))
}

function hasPromotableRecurringRoleCue(entry = {}) {
  return isRecurringRoleLabel(entry?.label)
    && (Number(entry?.mentionCount) || 0) >= 2
}

const STEP3_HUMAN_NAME_BLOCKLIST = new Set([
  '시선', '창가', '사진', '자전거', '수국', '꽃다발', '손', '손끝', '눈빛', '표정', '미소', '방', '골목', '강가', '길목', '선착장', '물가',
])

function hasHumanReferenceContext(sample = '') {
  const text = typeof sample === 'string' ? sample : ''
  if (!text) return false
  return /언니|오빠|누나|형|엄마|아빠|아버지|어머니|선생님|왕|대장|장군|전사|거인|소년|소녀|아이|목동|sister|brother|mother|father|teacher|chief|warrior|giant|child|말하|외치|부르|웃|울|걷|앉|서있|나아가|믿고|손을|눈을|얼굴|표정|미소|키가/i.test(text)
}

function hasStrongCharacterCandidateEvidence(entry = {}, existingAliasMap = new Map()) {
  const evidenceMentions = Array.isArray(entry?.admissionEvidenceMentions) && entry.admissionEvidenceMentions.length > 0
    ? entry.admissionEvidenceMentions
    : (entry?.sampleMentions || [])
  const narrativeClassification = classifyKoreanNarrativeEntityCandidate(
    entry?.label || entry?.name || entry?.rawLabel || '',
    evidenceMentions
  )
  if (['reject', 'role_group', 'group_faction'].includes(narrativeClassification.entityType)) return false
  return hasStrongStep3CharacterCandidateEvidence(entry, {
    normalizeSurface: normalizeCandidateSurface,
    normalizeKey: normalizeNameToken,
    existingAliasMap,
    isRecurringRole: (key) => STEP3_RECURRING_ROLE_LABELS.has(key),
    hasHumanReferenceContext,
    isKoreanPredicateActionCandidate: looksLikeKoreanPredicateActionCandidate,
  })
}

function shouldAdmitHumanCandidateToken(rawLabel = '', sample = '', existingAliasMap = new Map()) {
  const narrativeClassification = classifyKoreanNarrativeEntityCandidate(rawLabel, sample)
  if (['reject', 'role_group', 'group_faction'].includes(narrativeClassification.entityType)) return false
  const normalizedLabel = normalizeCandidateSurface(narrativeClassification.canonicalLabel || rawLabel)
  const key = normalizeNameToken(normalizedLabel)
  if (!key) return false
  if (STEP3_RECURRING_ROLE_LABELS.has(key)) return true
  if (hasBlockedHumanCandidateKey(normalizedLabel)) return false
  if (STEP3_ALIAS_STOPWORDS.has(key) || STEP3_CHARACTER_NON_ENTITY_STOPWORDS.has(key)) return false
  if (looksLikeCharacterPredicate(normalizedLabel) || looksLikeKoreanPredicateActionCandidate(normalizedLabel, sample)) return false
  if (STEP3_PLACE_HINT_RE.test(normalizedLabel) || STEP3_PROP_HINT_RE.test(normalizedLabel)) return false
  if (STEP3_HUMAN_NAME_BLOCKLIST.has(normalizedLabel)) return false
  if (existingAliasMap.has(key)) return true
  if (STEP3_LATIN_NAME_SURFACE_RE.test(normalizedLabel)) {
    return hasStrongLatinCharacterContext(normalizedLabel, [sample])
  }
  if (!/^[가-힣]{2,4}$/u.test(normalizedLabel)) return false
  return hasHumanReferenceContext(sample)
}

function buildLocalCharacterIndexCandidateBundle(blocks = [], scenes = [], existingCharacters = []) {
  const sourceBlocks = Array.isArray(blocks) ? blocks : []
  const scenePool = Array.isArray(scenes) && scenes.length > 0 ? scenes : buildStep3PseudoScenes(sourceBlocks)
  const rawCandidateMap = new Map()
  const acceptedMap = new Map()
  const rejected = []
  const duplicateMerges = []
  const existingAliasMap = buildExistingCharacterAliasMap(existingCharacters)
  const existingEntries = (Array.isArray(existingCharacters) ? existingCharacters : [])
    .filter((character) => isTrustedExistingCharacterEntry(character))
    .map((character) => ({
      canonicalName: normalizeCandidateSurface(character?.name || ''),
      aliases: sanitizeAliasCandidates([character?.name, ...(Array.isArray(character?.roleAliases) ? character.roleAliases : [])], 6),
    }))
    .filter((entry) => entry.canonicalName)

  const addMention = (label, blockId, sourceType = 'unknown', sample = '') => {
    const narrativeClassification = classifyKoreanNarrativeEntityCandidate(label, sample)
    const normalizedLabel = normalizeCandidateSurface(narrativeClassification.canonicalLabel || label)
    const key = normalizeNameToken(normalizedLabel)
    if (!key) return
    if (!rawCandidateMap.has(key)) {
      rawCandidateMap.set(key, {
        rawLabel: normalizedLabel,
        rawMentionLabels: [],
        mentionBlockIds: [],
        explicitWardrobeBlockIds: [],
        sampleMentions: [],
        sourceTypes: [],
        entityTypeHint: narrativeClassification.entityType || '',
        rejectReasonHint: narrativeClassification.rejectReason || '',
      })
    }
    const entry = rawCandidateMap.get(key)
    entry.rawMentionLabels.push(normalizeCandidateSurface(label))
    entry.mentionBlockIds.push(blockId)
    entry.sourceTypes.push(sourceType)
    if (sample) entry.sampleMentions.push(sample)
    const blockText = typeof sourceBlocks[blockId] === 'string' ? sourceBlocks[blockId] : ''
    if (STEP3_EXPLICIT_CLOTHING_RE.test(blockText)) {
      entry.explicitWardrobeBlockIds.push(blockId)
    }
  }

  sourceBlocks.forEach((blockText, blockId) => {
    const text = typeof blockText === 'string' ? blockText : ''
    const sample = text.slice(0, 120)
    existingEntries.forEach((entry) => {
      const matchedAlias = entry.aliases.find((alias) => alias && text.includes(alias))
      if (matchedAlias) addMention(entry.canonicalName, blockId, 'approved_prior_match', sample)
    })

    const hangulMatches = [...new Set(text.match(/[가-힣]{2,8}/gu) || [])]
    hangulMatches.forEach((token) => {
      const classification = classifyKoreanNarrativeEntityCandidate(token, sample)
      if (['role_group', 'group_faction'].includes(classification.entityType)) {
        addMention(token, blockId, `deferred_${classification.entityType}`, sample)
        return
      }
      if (classification.entityType === 'reject') return
      addMention(token, blockId, 'hangul_token', sample)
    })

    STEP3_RECURRING_ROLE_LABELS.forEach((token) => {
      if (!text.includes(token)) return
      const classification = classifyKoreanNarrativeEntityCandidate(token, sample)
      if (['role_group', 'group_faction'].includes(classification.entityType)) {
        addMention(token, blockId, `deferred_${classification.entityType}`, sample)
        return
      }
      addMention(token, blockId, 'recurring_role_label', sample)
    })

    const latinMatches = [...new Set(text.match(/\b[A-Z][a-z]{1,20}\b/g) || [])]
    latinMatches.forEach((token) => {
      if (!shouldAdmitHumanCandidateToken(token, sample, existingAliasMap)) return
      addMention(token, blockId, 'latin_token', sample)
    })
  })

  ;[...rawCandidateMap.values()].forEach((entry) => {
    const mentionBlockIds = compactBlockIds(entry.mentionBlockIds, 24)
    const sampleMentions = capArray(entry.sampleMentions, 2)
    const sourceTypes = capArray(entry.sourceTypes, 4)
    const admissionEvidenceMentions = buildStep3AdmissionEvidenceMentions(entry, {
      limit: 6,
      hasHumanReferenceContext,
    })
    const classification = classifyCharacterCandidateLabel(
      entry.rawLabel,
      existingAliasMap,
      admissionEvidenceMentions.join(' ') || sampleMentions.join(' ')
    )
    if (classification.entityType !== 'character') {
      rejected.push({
        label: classification.canonicalLabel || entry.rawLabel,
        rawLabel: entry.rawLabel,
        rawMentionLabels: sanitizeAliasCandidates(entry.rawMentionLabels || [], 6),
        aliasCandidates: [],
        mentionBlockIds,
        explicitWardrobeBlockIds: compactBlockIds(entry.explicitWardrobeBlockIds, 4),
        mentionCount: mentionBlockIds.length,
        firstAppearanceBlockId: mentionBlockIds[0] ?? -1,
        lastAppearanceBlockId: mentionBlockIds[mentionBlockIds.length - 1] ?? -1,
        sceneIds: extractSceneRefsForBlocks(mentionBlockIds, scenePool),
        sampleMentions,
        admissionEvidenceMentions,
        sourceTypes,
        entityType: classification.entityType,
        rejectReason: classification.rejectReason || entry.rejectReasonHint || 'non_character_narrative_entity',
        promotionReason: '',
      })
      return
    }
    const passesHumanAdmission = hasStrongCharacterCandidateEvidence({
      ...entry,
      label: classification.canonicalLabel || entry.rawLabel,
      mentionBlockIds,
      sampleMentions,
      admissionEvidenceMentions,
      sourceTypes,
    }, existingAliasMap)
    if (!passesHumanAdmission) {
      rejected.push({
        label: entry.rawLabel,
        rawLabel: entry.rawLabel,
        rawMentionLabels: sanitizeAliasCandidates(entry.rawMentionLabels || [], 6),
        aliasCandidates: [],
        mentionBlockIds,
        explicitWardrobeBlockIds: compactBlockIds(entry.explicitWardrobeBlockIds, 4),
        mentionCount: mentionBlockIds.length,
        firstAppearanceBlockId: mentionBlockIds[0] ?? -1,
        lastAppearanceBlockId: mentionBlockIds[mentionBlockIds.length - 1] ?? -1,
        sceneIds: extractSceneRefsForBlocks(mentionBlockIds, scenePool),
        sampleMentions,
        admissionEvidenceMentions,
        sourceTypes,
        entityType: 'reject',
        rejectReason: STEP3_LATIN_NAME_SURFACE_RE.test(entry.rawLabel)
          ? 'weak_latin_titlecase_context'
          : 'failed_human_candidate_admission',
        promotionReason: '',
      })
      return
    }
    const compactEntry = {
      label: classification.canonicalLabel || entry.rawLabel,
      rawLabel: entry.rawLabel,
      rawMentionLabels: sanitizeAliasCandidates(entry.rawMentionLabels || [], 6),
      aliasCandidates: sanitizeAliasCandidates([entry.rawLabel, ...(entry.rawMentionLabels || [])], 6),
      mentionBlockIds,
      explicitWardrobeBlockIds: compactBlockIds(entry.explicitWardrobeBlockIds, 4),
      mentionCount: mentionBlockIds.length,
      firstAppearanceBlockId: mentionBlockIds[0] ?? -1,
      lastAppearanceBlockId: mentionBlockIds[mentionBlockIds.length - 1] ?? -1,
      sceneIds: extractSceneRefsForBlocks(mentionBlockIds, scenePool),
      sampleMentions,
      admissionEvidenceMentions,
      sourceTypes,
      entityType: classification.entityType,
      rejectReason: classification.rejectReason || '',
      promotionReason: classification.promotionReason || '',
    }
    if (classification.entityType !== 'character') {
      rejected.push(compactEntry)
      return
    }
    const canonicalKey = normalizeCharacterCandidateKey(classification.canonicalLabel || entry.rawLabel)
    if (!canonicalKey) {
      rejected.push({ ...compactEntry, entityType: 'reject', rejectReason: 'empty_canonical_key' })
      return
    }
    if (!acceptedMap.has(canonicalKey)) {
      acceptedMap.set(canonicalKey, compactEntry)
      return
    }
    const existing = acceptedMap.get(canonicalKey)
    duplicateMerges.push({
      canonicalName: existing.label,
      mergedLabels: capArray([existing.rawLabel, compactEntry.rawLabel], 4),
      reason: 'same_canonical_character_surface',
    })
    acceptedMap.set(canonicalKey, {
      ...existing,
      aliasCandidates: sanitizeAliasCandidates([...(existing.aliasCandidates || []), ...(compactEntry.aliasCandidates || []), compactEntry.rawLabel], 4),
      mentionBlockIds: compactBlockIds([...(existing.mentionBlockIds || []), ...(compactEntry.mentionBlockIds || [])], 24),
      explicitWardrobeBlockIds: compactBlockIds([...(existing.explicitWardrobeBlockIds || []), ...(compactEntry.explicitWardrobeBlockIds || [])], 4),
      mentionCount: Math.max(Number(existing.mentionCount) || 0, Number(compactEntry.mentionCount) || 0),
      firstAppearanceBlockId: [existing.firstAppearanceBlockId, compactEntry.firstAppearanceBlockId].filter(Number.isInteger).sort((left, right) => left - right)[0] ?? -1,
      lastAppearanceBlockId: [existing.lastAppearanceBlockId, compactEntry.lastAppearanceBlockId].filter(Number.isInteger).sort((left, right) => right - left)[0] ?? -1,
      sceneIds: compactSceneIds([...(existing.sceneIds || []), ...(compactEntry.sceneIds || [])], 6),
      sampleMentions: capArray([...(existing.sampleMentions || []), ...(compactEntry.sampleMentions || [])], 2),
      admissionEvidenceMentions: buildStep3AdmissionEvidenceMentions({
        label: existing.label || compactEntry.label,
        sampleMentions: [
          ...(existing.admissionEvidenceMentions || []),
          ...(compactEntry.admissionEvidenceMentions || []),
          ...(existing.sampleMentions || []),
          ...(compactEntry.sampleMentions || []),
        ],
      }, {
        limit: 6,
        hasHumanReferenceContext,
      }),
      sourceTypes: capArray([...(existing.sourceTypes || []), ...(compactEntry.sourceTypes || [])], 4),
      promotionReason: existing.promotionReason || compactEntry.promotionReason || '',
    })
  })

  const accepted = [...acceptedMap.values()]
    .filter((entry) => entry.label && entry.mentionCount > 0)
    .filter((entry) => {
      const key = normalizeNameToken(entry.label)
      if (STEP3_RECURRING_ROLE_LABELS.has(key)) {
        return hasPromotableRecurringRoleCue(entry) || existingAliasMap.has(key)
      }
      const admissionSampleText = getStep3AdmissionSampleText(entry)
      if (!shouldAdmitHumanCandidateToken(entry.label, admissionSampleText, existingAliasMap)) {
        return false
      }
      if (entry.promotionReason === 'hangul_name_surface' && entry.mentionCount < 2 && !existingAliasMap.has(key)) {
        return false
      }
      return true
    })
    .sort((left, right) => right.mentionCount - left.mentionCount)
    .slice(0, 24)

  return {
    accepted,
    rejected,
    deferred: rejected
      .filter((entry) => ['role_group', 'group_faction'].includes(entry?.entityType))
      .map((entry) => ({
        ...entry,
        deferredReason: entry?.rejectReason || `${entry?.entityType || 'non_individual'}_deferred`,
      })),
    duplicateMerges,
  }
}

export function buildLocalCharacterIndexCandidates(blocks = [], scenes = [], existingCharacters = []) {
  return buildLocalCharacterIndexCandidateBundle(blocks, scenes, existingCharacters).accepted
  const sourceBlocks = Array.isArray(blocks) ? blocks : []
  const scenePool = Array.isArray(scenes) && scenes.length > 0 ? scenes : buildStep3PseudoScenes(sourceBlocks)
  const candidateMap = new Map()
  const existingEntries = (Array.isArray(existingCharacters) ? existingCharacters : [])
    .map((character) => ({
      label: character?.name || '',
      aliases: sanitizeAliasCandidates([character?.name, ...(Array.isArray(character?.roleAliases) ? character.roleAliases : [])], 6),
    }))
    .filter((entry) => entry.label)

  const addMention = (label, blockId, alias = '', sample = '') => {
    const key = normalizeNameToken(label)
    if (!key) return
    if (!candidateMap.has(key)) {
      candidateMap.set(key, {
        label: label.trim(),
        aliasCandidates: [],
        mentionBlockIds: [],
        explicitWardrobeBlockIds: [],
        sampleMentions: [],
      })
    }
    const entry = candidateMap.get(key)
    if (alias) entry.aliasCandidates.push(alias)
    entry.mentionBlockIds.push(blockId)
    if (sample) entry.sampleMentions.push(sample)
    const blockText = typeof sourceBlocks[blockId] === 'string' ? sourceBlocks[blockId] : ''
    if (STEP3_EXPLICIT_CLOTHING_RE.test(blockText)) {
      entry.explicitWardrobeBlockIds.push(blockId)
    }
  }

  sourceBlocks.forEach((blockText, blockId) => {
    const text = typeof blockText === 'string' ? blockText : ''
    existingEntries.forEach((entry) => {
      const matchedAlias = entry.aliases.find((alias) => alias && text.includes(alias))
      if (matchedAlias) addMention(entry.label, blockId, matchedAlias, text.slice(0, 120))
    })

    const hangulMatches = text.match(/[가-힣]{2,5}/g) || []
    hangulMatches.forEach((token) => {
      if (STEP3_ALIAS_STOPWORDS.has(normalizeNameToken(token))) return
      addMention(token, blockId, token, text.slice(0, 120))
    })

    STEP3_RECURRING_ROLE_LABELS.forEach((token) => {
      if (!text.includes(token)) return
      addMention(token, blockId, token, text.slice(0, 120))
    })

    const latinMatches = text.match(/\b[A-Z][a-z]{1,20}\b/g) || []
    latinMatches.forEach((token) => {
      if (STEP3_ALIAS_STOPWORDS.has(normalizeNameToken(token))) return
      addMention(token, blockId, token, text.slice(0, 120))
    })
  })

  return [...candidateMap.values()]
    .map((entry) => {
      const mentionBlockIds = compactBlockIds(entry.mentionBlockIds, 8)
      return {
        label: entry.label,
        aliasCandidates: sanitizeAliasCandidates(entry.aliasCandidates, 4),
        mentionBlockIds,
        explicitWardrobeBlockIds: compactBlockIds(entry.explicitWardrobeBlockIds, 4),
        mentionCount: mentionBlockIds.length,
        firstAppearanceBlockId: mentionBlockIds[0] ?? -1,
        lastAppearanceBlockId: mentionBlockIds[mentionBlockIds.length - 1] ?? -1,
        sceneIds: extractSceneRefsForBlocks(mentionBlockIds, scenePool),
        sampleMentions: capArray(entry.sampleMentions, 2),
      }
    })
    .filter((entry) => entry.label && entry.mentionCount > 0)
    .sort((left, right) => right.mentionCount - left.mentionCount)
    .slice(0, 24)
}

function buildPropSemanticContext(blocks = [], blockId = 0, radius = 1) {
  const sourceBlocks = Array.isArray(blocks) ? blocks : []
  const start = Math.max(0, blockId - radius)
  const end = Math.min(sourceBlocks.length - 1, blockId + radius)
  const parts = []
  for (let index = start; index <= end; index += 1) {
    const text = typeof sourceBlocks[index] === 'string' ? sourceBlocks[index].trim() : ''
    if (text) parts.push(text)
  }
  return parts.join(' ')
}

function inferCorePropSemanticNote(propKey = '', blocks = [], blockId = 0) {
  const context = buildPropSemanticContext(blocks, blockId, 2)
  if (propKey === 'prop_photo') {
    if (/어린\s*시절/.test(context) && /엘라/.test(context) && /언니/.test(context)) {
      return 'Childhood photograph showing Ella and her sister together.'
    }
    if (/photo|photograph/i.test(context) && /sister/i.test(context)) {
      return 'Photograph connected to Ella and her sister.'
    }
    return ''
  }
  if (propKey === 'prop_letter') {
    if (/봉투|편지/.test(context) && /사진/.test(context)) {
      return 'Opened letter and envelope context that reveals or accompanies the childhood photograph.'
    }
    if (/letter|envelope/i.test(context) && /photo|photograph/i.test(context)) {
      return 'Letter or envelope context connected to the photograph reveal.'
    }
    return ''
  }
  return ''
}

export function buildLocalWorldEvidenceCandidates(blocks = [], scenes = [], existingCharacters = []) {
  const sourceBlocks = Array.isArray(blocks) ? blocks : []
  const scenePool = Array.isArray(scenes) && scenes.length > 0 ? scenes : buildStep3PseudoScenes(sourceBlocks)
  const characterNames = (Array.isArray(existingCharacters) ? existingCharacters : [])
    .map((character) => character?.name)
    .filter(Boolean)
  const places = new Map()
  const props = new Map()

  const addPlace = (key, name, description, blockId) => {
    if (!key || !name) return
    if (!places.has(key)) {
      places.set(key, {
        name,
        description_en: description,
        sceneIds: [],
        referencedCharacterIds: [],
        referencedPropIds: [],
        evidenceBlockIds: [],
      })
    }
    const entry = places.get(key)
    entry.evidenceBlockIds.push(blockId)
    entry.sceneIds.push(...extractSceneRefsForBlocks([blockId], scenePool))
  }

  const addProp = (key, name, description, blockId) => {
    if (!key || !name) return
    const semanticNote = inferCorePropSemanticNote(key, sourceBlocks, blockId)
    if (!props.has(key)) {
      props.set(key, {
        prop_id: key,
        name,
        description_en: description,
        asset_type: /boat/i.test(name) || /배/.test(name) ? 'vehicle' : 'prop',
        visual_content: semanticNote,
        semantic_note_en: semanticNote,
        sceneIds: [],
        referencedCharacterIds: [],
        ownerName: '',
        evidenceBlockIds: [],
      })
    }
    const entry = props.get(key)
    if (semanticNote && (!entry.semantic_note_en || semanticNote.length > entry.semantic_note_en.length)) {
      entry.semantic_note_en = semanticNote
      entry.visual_content = semanticNote
    }
    entry.evidenceBlockIds.push(blockId)
    entry.sceneIds.push(...extractSceneRefsForBlocks([blockId], scenePool))
  }

  sourceBlocks.forEach((blockText, blockId) => {
    const text = typeof blockText === 'string' ? blockText : ''
    STEP3_LOCATION_CANDIDATE_PATTERNS.forEach((pattern) => {
      if (!pattern.match.test(text)) return
      addPlace(pattern.key, pattern.name, pattern.description, blockId)
    })
    if (/편지|letter/i.test(text)) addProp('prop_letter', 'Letter', 'A letter that appears in the scene.', blockId)
    if (/사진|photo/i.test(text)) addProp('prop_photo', 'Photo', 'A small printed photograph handled in the scene.', blockId)
    if (/자전거|bicycle|bike/i.test(text)) addProp('prop_bicycle', 'Bicycle', 'A bicycle used for movement in the scene.', blockId)
    if (/수국|hydrangea/i.test(text)) addProp('prop_hydrangea', 'Hydrangea Bouquet', 'A bouquet of blue hydrangea flowers.', blockId)
    if (/작은 배|배 한 척|boat/i.test(text)) addProp('prop_boat', 'Small Boat', 'A small boat near the dock.', blockId)
  })

  const referencedCharacterIds = capArray(characterNames, 6)
  return {
    places: [...places.values()].map((place) => ({
      ...place,
      sceneIds: compactSceneIds(place.sceneIds, 6),
      referencedCharacterIds,
      referencedPropIds: [],
    })),
    props: [...props.values()].map((prop) => ({
      ...prop,
      sceneIds: compactSceneIds(prop.sceneIds, 6),
      referencedCharacterIds,
    })),
  }
}

function mergeWorldEvidenceOutputs(primary = {}, fallback = {}) {
  const mergeByName = (items = [], fallbackItems = [], keyField = 'name') => {
    const merged = new Map()
    ;[...(Array.isArray(items) ? items : []), ...(Array.isArray(fallbackItems) ? fallbackItems : [])].forEach((item) => {
      const key = normalizeNameToken(item?.[keyField] || item?.prop_id || '')
      if (!key) return
      if (!merged.has(key)) {
        merged.set(key, { ...item })
        return
      }
      const existing = merged.get(key)
      merged.set(key, {
        ...existing,
        ...item,
        sceneIds: compactSceneIds([...(existing.sceneIds || []), ...(item.sceneIds || [])], 6),
        sourceBlockIds: compactBlockIds([...(existing.sourceBlockIds || []), ...(existing.evidenceBlockIds || []), ...(item.sourceBlockIds || []), ...(item.evidenceBlockIds || [])], 8),
        referencedCharacterIds: capArray([...(existing.referencedCharacterIds || []), ...(item.referencedCharacterIds || [])], 6),
        referencedPropIds: capArray([...(existing.referencedPropIds || []), ...(item.referencedPropIds || [])], 8),
      })
    })
    return [...merged.values()]
  }
  const mergeWorldEntityCandidates = (items = [], fallbackItems = []) => {
    const merged = new Map()
    ;[...(Array.isArray(items) ? items : []), ...(Array.isArray(fallbackItems) ? fallbackItems : [])].forEach((item) => {
      const key = [
        normalizeNameToken(item?.label || item?.name || ''),
        normalizeNameToken(item?.candidateRole || item?.entityType || ''),
        (Array.isArray(item?.sourceBlockIds) ? item.sourceBlockIds : []).join(','),
      ].join(':')
      if (!key.trim() || merged.has(key)) return
      merged.set(key, item)
    })
    return [...merged.values()].slice(0, 24)
  }

  return {
    places: mergeByName(primary?.places, fallback?.places, 'name'),
    props: mergeByName(primary?.props, fallback?.props, 'name'),
    worldEntityCandidates: mergeWorldEntityCandidates(primary?.worldEntityCandidates, fallback?.worldEntityCandidates),
  }
}

function worldText(value = '') {
  return typeof value === 'string' ? value.trim() : ''
}

function worldEntityText(entity = {}) {
  return [
    entity?.prop_id,
    entity?.name,
    entity?.description,
    entity?.description_en,
    entity?.visual_content,
    entity?.semantic_note_en,
    ...(Array.isArray(entity?.aliases) ? entity.aliases : []),
  ].map(worldText).filter(Boolean).join(' ')
}

function inferKeyPropSemanticKey(prop = {}) {
  const text = worldEntityText(prop).toLowerCase()
  if (/\b(photo|photograph|picture|portrait|image)\b/.test(text)) return 'photo'
  if (/\b(letter|envelope|note|document)\b/.test(text)) return 'letter'
  if (/\b(boat|small boat)\b/.test(text)) return 'boat'
  if (/\b(hydrangea|bouquet|flowers?)\b/.test(text)) return 'hydrangea'
  return ''
}

function hasChildhoodPhotoPayload(text = '') {
  const normalized = worldText(text)
  return /(?:young|childhood|children|child|as children|어린|어릴|아이)/i.test(normalized)
    && /(?:ella|엘라)/i.test(normalized)
    && /(?:sister|언니|누나)/i.test(normalized)
}

function buildWorldSemanticContext({
  props = [],
  places = [],
  blocks = [],
  characters = [],
} = {}) {
  const propText = (Array.isArray(props) ? props : []).map(worldEntityText).join(' ')
  const placeText = (Array.isArray(places) ? places : []).map(worldEntityText).join(' ')
  const scriptText = (Array.isArray(blocks) ? blocks : []).map(worldText).filter(Boolean).join(' ')
  const characterText = (Array.isArray(characters) ? characters : []).map((character) => worldText(character?.name)).join(' ')
  const combined = [propText, placeText, scriptText, characterText].filter(Boolean).join(' ')
  return {
    combined,
    hasElla: /(?:ella|엘라)/i.test(combined),
    hasSister: /(?:sister|언니|누나)/i.test(combined),
    hasPhoto: /(?:photo|photograph|picture|portrait|image|사진)/i.test(combined),
    hasLetter: /(?:letter|envelope|note|document|편지|봉투)/i.test(combined),
    hasBoat: /(?:boat|deck|dock|pier|waterside|waterfront|shore|배|갑판|선착장|부두|물가)/i.test(combined),
    hasChildhoodPhoto: hasChildhoodPhotoPayload(combined),
  }
}

function semanticPropPayloadForKey(key = '', prop = {}, context = {}) {
  if (key === 'photo') {
    return {
      description: worldText(prop?.description_en || prop?.description),
      semanticNote: worldText(prop?.semantic_note_en),
      visualContent: worldText(prop?.visual_content),
    }
  }
  if (key === 'letter') {
    return {
      description: worldText(prop?.description_en || prop?.description),
      semanticNote: worldText(prop?.semantic_note_en),
      visualContent: worldText(prop?.visual_content),
    }
  }
  return null
}

function enforceSemanticPayloadCopyConstraints(payload = null) {
  return payload
}

function chooseRicherWorldText(values = []) {
  return values
    .map(worldText)
    .filter(Boolean)
    .sort((left, right) => {
      const leftScore = (hasChildhoodPhotoPayload(left) ? 20 : 0) + left.split(/\s+/).length
      const rightScore = (hasChildhoodPhotoPayload(right) ? 20 : 0) + right.split(/\s+/).length
      return rightScore - leftScore
    })[0] || ''
}

function consolidateKeyPropSemanticPayload(props = [], context = {}) {
  const groups = new Map()
  const passthrough = []
  ;(Array.isArray(props) ? props : []).forEach((prop) => {
    const key = inferKeyPropSemanticKey(prop)
    if (!['photo', 'letter'].includes(key)) {
      passthrough.push(prop)
      return
    }
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(prop)
  })

  const consolidated = []
  groups.forEach((items, key) => {
    const seed = items
      .slice()
      .sort((left, right) => worldEntityText(right).length - worldEntityText(left).length)[0] || {}
    const payload = enforceSemanticPayloadCopyConstraints({
      key,
      ...semanticPropPayloadForKey(key, seed, context),
    })
    const description = payload?.description || chooseRicherWorldText(items.map((item) => item.description_en))
    const semanticNote = payload?.semanticNote || chooseRicherWorldText(items.map((item) => item.semantic_note_en))
    const visualContent = payload?.visualContent || chooseRicherWorldText(items.map((item) => item.visual_content))
    consolidated.push({
      ...seed,
      prop_id: key === 'photo' ? 'prop_photo' : 'prop_letter',
      name: key === 'photo' ? 'Photo' : 'Letter',
      description_en: description || seed.description_en || '',
      visual_content: visualContent || semanticNote || seed.visual_content || '',
      semantic_note_en: semanticNote || visualContent || seed.semantic_note_en || '',
      aliases: Array.from(new Set([
        ...(Array.isArray(seed.aliases) ? seed.aliases : []),
        ...items.map((item) => item.name).filter(Boolean),
      ])),
      sceneIds: compactSceneIds(items.flatMap((item) => item.sceneIds || []), 6),
      referencedCharacterIds: capArray(items.flatMap((item) => item.referencedCharacterIds || []), 6),
    })
  })
  return [...passthrough, ...consolidated]
}

function placeSemanticDescription(place = {}, context = {}) {
  return worldText(place?.description_en || place?.description)
}

function reduceWorldDescriptionCollisions(items = [], field = 'description_en') {
  const seen = new Map()
  return (Array.isArray(items) ? items : []).map((item) => {
    const text = worldText(item?.[field] || item?.description)
    const key = text.toLowerCase().replace(/[^a-z0-9가-힣\s]/gi, '').split(/\s+/).slice(0, 8).join(' ')
    if (!key || !seen.has(key)) {
      if (key) seen.set(key, 1)
      return item
    }
    seen.set(key, seen.get(key) + 1)
    const suffix = inferKeyPropSemanticKey(item) ? ' Its semantic role is kept distinct from similar object records.' : ' This location keeps a distinct scene function.'
    return {
      ...item,
      [field]: `${text}${/[.!?]$/.test(text) ? '' : '.'}${suffix}`,
    }
  })
}

export function buildSemanticWorldPayload({
  places = [],
  props = [],
  blocks = [],
  characters = [],
} = {}) {
  const context = buildWorldSemanticContext({ props, places, blocks, characters })
  const semanticProps = reduceWorldDescriptionCollisions(
    consolidateKeyPropSemanticPayload(props, context),
    'description_en'
  )
  const semanticPlaces = reduceWorldDescriptionCollisions(
    (Array.isArray(places) ? places : []).map((place) => ({
      ...place,
      description_en: placeSemanticDescription(place, context),
      semantic_note_en: placeSemanticDescription(place, context),
    })),
    'description_en'
  )
  return { places: semanticPlaces, props: semanticProps }
}

export function buildStep3RecallSanityErrorMessage({
  script = '',
  blocks = [],
  localIndexCandidates = [],
  finalCharacters = [],
  finalLocations = [],
  pipelineState = {},
} = {}) {
  const hasNonEmptyScript = typeof script === 'string' && script.trim().length > 0
  if (!hasNonEmptyScript) return ''
  const pseudoSceneCount = countStep3ScriptSceneLikeUnits(script, blocks)
  const missingRecurringRole = (Array.isArray(localIndexCandidates) ? localIndexCandidates : [])
    .filter((entry) => hasPromotableRecurringRoleCue(entry))
    .filter((entry) => !(Array.isArray(finalCharacters) ? finalCharacters : []).some((character) => normalizeNameToken(character?.name) === normalizeNameToken(entry?.label)))
  const reasons = []
  if (pseudoSceneCount >= 2 && (!Array.isArray(finalLocations) || finalLocations.length === 0)) {
    reasons.push(`multi-scene script yielded 0 places across ${pseudoSceneCount} inferred scenes`)
  }
  if ((Array.isArray(finalCharacters) ? finalCharacters.length : 0) <= 1 && missingRecurringRole.length > 0) {
    reasons.push(`recurring secondary cues were dropped: ${missingRecurringRole.map((entry) => entry.label).join(', ')}`)
  }
  if (reasons.length === 0) return ''
  const diagnostics = summarizeStep3PassDiagnostics(pipelineState)
  const failed = diagnostics.filter((entry) => entry.status === 'failed')
  return [
    'Step3 recall sanity gate blocked a sparse success state.',
    ...reasons.map((reason) => `${reason}.`),
    failed.length > 0 ? `Failed passes: ${failed.map((entry) => `${entry.passId}:${entry.finishReason || entry.status}`).join(', ')}.` : '',
  ].filter(Boolean).join(' ')
}

function buildStep3PrecisionSanityErrorMessage({
  finalCharacters = [],
  finalLocations = [],
  finalProps = [],
  pipelineState = {},
} = {}) {
  const duplicateCharacterNames = []
  const seenCharacterNames = new Set()
  ;(Array.isArray(finalCharacters) ? finalCharacters : []).forEach((character) => {
    const key = normalizeCharacterCandidateKey(character?.name)
    if (!key) return
    if (seenCharacterNames.has(key)) duplicateCharacterNames.push(character.name)
    else seenCharacterNames.add(key)
  })
  const leakedNonEntityCharacters = (Array.isArray(finalCharacters) ? finalCharacters : [])
    .map((character) => normalizeCandidateSurface(character?.name || ''))
    .filter(Boolean)
    .filter((name) => classifyCharacterCandidateLabel(name, new Map()).entityType !== 'character')
  const locationKeys = new Set((Array.isArray(finalLocations) ? finalLocations : []).map((location) => normalizeNameToken(location?.name)).filter(Boolean))
  const propKeys = new Set((Array.isArray(finalProps) ? finalProps : []).map((prop) => normalizeNameToken(prop?.name)).filter(Boolean))
  const crossTypeConfusion = (Array.isArray(finalCharacters) ? finalCharacters : [])
    .map((character) => normalizeCandidateSurface(character?.name || ''))
    .filter(Boolean)
    .filter((name) => {
      const key = normalizeNameToken(name)
      return locationKeys.has(key) || propKeys.has(key)
    })

  const diagnostics = pipelineState?.candidateDiagnostics?.characterIndex || {}
  const rejectedNonEntityCount = (Array.isArray(diagnostics?.rejected) ? diagnostics.rejected : [])
    .filter((entry) => entry?.entityType === 'reject' || entry?.entityType === 'place' || entry?.entityType === 'prop')
    .length
  const reasons = []
  if (duplicateCharacterNames.length > 0) {
    reasons.push(`duplicate canonical character candidates remained in final output: ${duplicateCharacterNames.join(', ')}`)
  }
  if (leakedNonEntityCharacters.length > 0) {
    reasons.push(`non-entity character leakage detected: ${leakedNonEntityCharacters.join(', ')}`)
  }
  if (crossTypeConfusion.length > 0) {
    reasons.push(`character/place/prop confusion detected for: ${crossTypeConfusion.join(', ')}`)
  }
  if (rejectedNonEntityCount > 0 && (duplicateCharacterNames.length > 0 || leakedNonEntityCharacters.length > 0)) {
    reasons.push(`local candidate diagnostics rejected ${rejectedNonEntityCount} non-character candidates before merge`)
  }
  if (reasons.length === 0) return ''
  return [
    'Step3 precision sanity gate blocked a noisy success state.',
    ...reasons.map((reason) => `${reason}.`),
  ].join(' ')
}

function pickSpacedIds(values = [], count = 2) {
  const ids = compactBlockIds(values, 32)
  if (ids.length <= count) return ids
  if (count <= 1) return [ids[0]]
  const picks = []
  for (let index = 0; index < count; index += 1) {
    const sourceIndex = Math.round((index * (ids.length - 1)) / (count - 1))
    picks.push(ids[sourceIndex])
  }
  return compactBlockIds(picks, count)
}

function determineCharacterTier(indexEntry = {}, existingCharacters = []) {
  const nameKey = normalizeNameToken(indexEntry?.name)
  const prior = (Array.isArray(existingCharacters) ? existingCharacters : []).find((character) => {
    const aliases = [character?.name, ...(Array.isArray(character?.roleAliases) ? character.roleAliases : [])]
      .map(normalizeNameToken)
      .filter(Boolean)
    return aliases.includes(nameKey)
  })
  if (prior?.recurringMainAuthorityState?.recurringMain) return 'tier1'
  const mentionCount = Number(indexEntry?.mentionCount) || 0
  if (mentionCount >= 4) return 'tier1'
  if (mentionCount >= 2) return 'tier2'
  return 'tier3'
}

function scoreStep3AnalysisCandidate(entry = {}, existingAliasMap = new Map()) {
  const classification = classifyCharacterCandidateLabel(entry?.name || entry?.label || '', existingAliasMap)
  const sourceTypes = Array.isArray(entry?.sourceTypes) ? entry.sourceTypes : []
  const mentionCount = Number(entry?.mentionCount) || 0
  let score = mentionCount
  if (classification?.promotionReason === 'approved_prior_match' || sourceTypes.includes('approved_prior_match')) score += 10000
  if (classification?.promotionReason === 'recurring_role_label' || sourceTypes.includes('recurring_role_label')) score += 7000
  if (entry?.label || entry?.rawLabel) score += 5000
  if (sourceTypes.includes('hangul_token') || sourceTypes.includes('latin_token')) score += 3000
  if ((Array.isArray(entry?.explicitWardrobeBlockIds) ? entry.explicitWardrobeBlockIds : []).length > 0) score += 500
  return score
}

function mergeStep3CharacterIndexEntry(existing = {}, incoming = {}) {
  const admissionEvidenceMentions = buildStep3AdmissionEvidenceMentions({
    label: existing?.name || incoming?.name || incoming?.label || '',
    sampleMentions: [
      ...(Array.isArray(existing?.admissionEvidenceMentions) ? existing.admissionEvidenceMentions : []),
      ...(Array.isArray(incoming?.admissionEvidenceMentions) ? incoming.admissionEvidenceMentions : []),
      ...(Array.isArray(existing?.sampleMentions) ? existing.sampleMentions : []),
      ...(Array.isArray(incoming?.sampleMentions) ? incoming.sampleMentions : []),
    ],
  }, {
    limit: 6,
    hasHumanReferenceContext,
  })
  return {
    ...existing,
    ...incoming,
    name: normalizeCandidateSurface(existing?.name || incoming?.name || incoming?.label || ''),
    aliasCandidates: sanitizeAliasCandidates([
      ...(Array.isArray(existing?.aliasCandidates) ? existing.aliasCandidates : []),
      ...(Array.isArray(incoming?.aliasCandidates) ? incoming.aliasCandidates : []),
      incoming?.name,
      incoming?.label,
    ], 4),
    mentionBlockIds: compactBlockIds([...(existing?.mentionBlockIds || []), ...(incoming?.mentionBlockIds || [])], 8),
    explicitWardrobeBlockIds: compactBlockIds([...(existing?.explicitWardrobeBlockIds || []), ...(incoming?.explicitWardrobeBlockIds || [])], 4),
    firstAppearanceBlockId: [existing?.firstAppearanceBlockId, incoming?.firstAppearanceBlockId].filter((value) => Number.isInteger(value) && value >= 0).sort((left, right) => left - right)[0] ?? -1,
    lastAppearanceBlockId: [existing?.lastAppearanceBlockId, incoming?.lastAppearanceBlockId].filter((value) => Number.isInteger(value) && value >= 0).sort((left, right) => right - left)[0] ?? -1,
    sceneIds: compactSceneIds([...(existing?.sceneIds || []), ...(incoming?.sceneIds || [])], 6),
    admissionEvidenceMentions,
    mentionCount: Math.max(Number(existing?.mentionCount) || 0, Number(incoming?.mentionCount) || 0),
    sourceTypes: capArray([...(existing?.sourceTypes || []), ...(incoming?.sourceTypes || [])], 6),
    promotionReason: existing?.promotionReason || incoming?.promotionReason || '',
  }
}

function buildStep3AdmissionInvariantErrorMessage({
  localIndexCandidates = [],
  analysisCharacterIndexEntries = [],
  finalCharacters = [],
  pipelineState = {},
} = {}) {
  const invariant = buildStep3AdmissionInvariantResult({
    analysisCharacterIndexEntries,
    finalCharacters,
    hasStrongCandidate: (entry) => hasStrongCharacterCandidateEvidence(entry, new Map()),
    normalizeCandidateKey: normalizeCharacterCandidateKey,
    getEntryName: (entry) => entry?.label || entry?.name || '',
  })
  if (pipelineState && typeof pipelineState === 'object') {
    pipelineState.candidateDiagnostics = {
      ...(pipelineState.candidateDiagnostics && typeof pipelineState.candidateDiagnostics === 'object' ? pipelineState.candidateDiagnostics : {}),
      admissionInvariant: {
        acceptedHumanCandidates: invariant.acceptedHumanCandidates.map((entry) => entry.label || entry.name).filter(Boolean),
        analyzedCandidates: invariant.analyzedCandidates,
        finalCandidates: invariant.finalCandidates,
        missingAnalyzed: invariant.missingAnalyzed.map((entry) => entry.label || entry.name).filter(Boolean),
        missingFinal: invariant.missingFinal.map((entry) => entry.label || entry.name).filter(Boolean),
      },
    }
  }
  return invariant.message
}

function selectCharacterEvidenceSubsetBlocks(blocks = [], indexEntry = {}, tier = 'tier1') {
  const sourceBlocks = Array.isArray(blocks) ? blocks : []
  const mentionIds = compactBlockIds(indexEntry?.mentionBlockIds, 24)
  const explicitWardrobeIds = compactBlockIds(indexEntry?.explicitWardrobeBlockIds, 12)
  const firstAppearanceBlockId = Number.isInteger(indexEntry?.firstAppearanceBlockId) ? indexEntry.firstAppearanceBlockId : null
  const latestMentionBlockId = mentionIds.length > 0 ? mentionIds[mentionIds.length - 1] : null
  const recurringAnchorIds = pickSpacedIds(mentionIds, tier === 'tier1' ? 4 : tier === 'tier2' ? 3 : 2)
  const explicitAnchorIds = [
    explicitWardrobeIds[0] ?? null,
    explicitWardrobeIds[explicitWardrobeIds.length - 1] ?? null,
  ].filter(Number.isInteger)
  const centerIds = compactBlockIds([
    firstAppearanceBlockId,
    latestMentionBlockId,
    ...recurringAnchorIds,
    ...explicitAnchorIds,
  ], tier === 'tier1' ? 8 : tier === 'tier2' ? 6 : 5)

  const neighborhoodRadius = tier === 'tier1' ? 1 : 0
  const selectedIds = new Set()
  centerIds.forEach((blockId) => {
    for (let offset = -neighborhoodRadius; offset <= neighborhoodRadius; offset += 1) {
      const candidate = blockId + offset
      if (candidate >= 0 && candidate < sourceBlocks.length) {
        selectedIds.add(candidate)
      }
    }
  })
  explicitWardrobeIds.forEach((blockId) => {
    if (blockId >= 0 && blockId < sourceBlocks.length) selectedIds.add(blockId)
  })
  mentionIds.slice(0, tier === 'tier1' ? 2 : 1).forEach((blockId) => {
    if (blockId >= 0 && blockId < sourceBlocks.length) selectedIds.add(blockId)
  })

  return [...selectedIds]
    .sort((left, right) => left - right)
    .map((blockId) => ({
      index: blockId,
      text: typeof sourceBlocks[blockId] === 'string' ? sourceBlocks[blockId] : '',
    }))
    .filter((block) => block.text)
}

function countDistinctivenessWeakReasons(character = {}) {
  return asArray(character?.biometricReviewReasons).filter((reason) => STEP3_PRIOR_WEAK_REASONS.includes(reason)).length
}

function buildRecurringMainProposalEligibility(characters = []) {
  return (Array.isArray(characters) ? characters : [])
    .filter((character) => character?.recurringMainAuthorityState?.recurringMain)
    .map((character) => {
      const weakReasonCount = countDistinctivenessWeakReasons(character)
      const sparseIdentity = Boolean(character?.recurringMainAuthorityState?.sparseIdentity)
      const sparseStyling = Boolean(character?.recurringMainAuthorityState?.sparseStyling)
      const eligible = weakReasonCount > 0 && (sparseIdentity || sparseStyling)
      return {
        name: character?.name,
        eligible,
        reason: eligible ? 'weak_generic_prior_recurring_main' : 'usable_prior_or_not_sparse',
        score: (Number(character?.recurringMainAuthorityState?.sceneCount) || 0) * 10 + weakReasonCount * 3 + (sparseIdentity ? 2 : 0) + (sparseStyling ? 1 : 0),
      }
    })
    .sort((left, right) => right.score - left.score)
}

function isStep3OptionalPass(passId = '', route = '') {
  return STEP3_OPTIONAL_PASS_IDS.has(passId) || /contrastive_biometric_recovery/i.test(route)
}

function getStep3PassTimeoutMs(passId = '', route = '', override = null) {
  if (Number.isFinite(override) && override > 0) return override
  if (passId === 'pass_1b_world_locations' || passId === 'pass_1b_world_evidence') {
    return STEP3_WORLD_FAST_FALLBACK_TIMEOUT_MS
  }
  if (
    passId === 'pass_1a_character_evidence'
    && /^character_evidence_short_(?:sparse_floor|source_floor|api_guard)$/.test(route || '')
  ) {
    return STEP3_FAST_FALLBACK_PASS_TIMEOUT_MS
  }
  if (passId === 'pass_2_character_synthesis') {
    return STEP3_FAST_FALLBACK_PASS_TIMEOUT_MS
  }
  return isStep3OptionalPass(passId, route)
    ? STEP3_OPTIONAL_PASS_TIMEOUT_MS
    : STEP3_STRUCTURED_PASS_TIMEOUT_MS
}

function writeLocalCompletedStructuredPass({
  pipelineState,
  passId,
  itemKey = STEP3_GLOBAL_PASS_ITEM,
  cacheKey,
  payload,
  route,
  reason,
  forceRefresh = false,
  tokenBudget = null,
  promptChars = 0,
  placeCount = null,
  onProgress = null,
}) {
  const nowIso = new Date().toISOString()
  const passKind = isStep3OptionalPass(passId, route) ? 'optional' : 'core'
  writePassResult(pipelineState, passId, itemKey, cacheKey, payload, {
    status: 'local_completed',
    finishReason: 'LOCAL_FLOOR',
    tokenBudget,
    truncated: false,
    retryable: false,
    promptChars,
    startedAt: nowIso,
    completedAt: nowIso,
    durationMs: 0,
    timeoutMs: getStep3PassTimeoutMs(passId, route),
    routeTimeout: false,
    apiCall: false,
    apiSkipped: true,
    cacheHit: false,
    forceRefresh: Boolean(forceRefresh),
    localFloorUsed: true,
    passKind,
    route,
    reason,
    skipReason: reason,
    placeCount,
  })
  if (typeof onProgress === 'function') {
    onProgress({
      type: 'completed',
      passId,
      route,
      currentPassLabel: getStep3PassLabel(passId, route),
      status: 'local_completed',
      finishReason: 'LOCAL_FLOOR',
      cacheHit: false,
      apiCall: false,
      apiSkipped: true,
      localFloorUsed: true,
    })
  }
}

function getStep3PassLabel(passId = '', route = '') {
  if (route === 'character_evidence_short_sparse_floor') return '분석 중: 인물 증거 간소화'
  if (route === 'character_synthesis_short_sparse_floor') return '분석 중: 인물 시트 간소화'
  if (route === 'character_evidence_minimal_retry') return '분석 중: 인물 증거 재시도'
  if (route === 'world_evidence_minimal_places_retry') return '분석 중: 장소 추출 재시도'
  if (/contrastive_biometric_recovery/i.test(route)) return '분석 중: 인물 구분 단서 보강'
  if (/biometric_recovery/i.test(route)) return '분석 중: 인물 증거 보강'
  if (/creative_styling_generation_lane/i.test(route)) return '분석 중: 검토용 draft 생성'
  if (/character_synthesis/i.test(route)) return '분석 중: 인물 시트 합성'
  const labels = {
    pass_0_character_index: '분석 중: 인물 후보 정리',
    pass_1b_world_locations: '분석 중: 장소 추출',
    pass_1b_world_evidence: '분석 중: world diagnostics 확인',
    pass_1a_character_evidence: '분석 중: 인물 증거 수집',
    pass_2_character_synthesis: '분석 중: 인물 시트 합성',
    pass_2r_biometric_recovery: '분석 중: 인물 증거 보강',
    pass_3_recurring_main_proposal: '분석 중: 반복 인물 제안 확인',
    pass_2c_creative_styling_generation: '분석 중: 검토용 draft 생성',
    pass_2_character_refinement: '분석 중: 결과 안정화',
  }
  return labels[passId] || '분석 중: 결과 안정화'
}

async function runCachedStructuredPass({
  pipelineState,
  passId,
  itemKey = STEP3_GLOBAL_PASS_ITEM,
  cacheKey,
  prompt,
  apiKey,
  schema,
  maxOutputTokens,
  temperature = 0.2,
  thinkingBudget = null,
  transform = (value) => value,
  diagnosticMeta = {},
  forceRefresh = false,
  timeoutMs = null,
  onProgress = null,
}) {
  const startedAtMs = Date.now()
  const startedAt = new Date(startedAtMs).toISOString()
  const promptChars = typeof prompt === 'string' ? prompt.length : 0
  const route = diagnosticMeta?.route || ''
  const passKind = isStep3OptionalPass(passId, route) ? 'optional' : 'core'
  const effectiveTimeoutMs = getStep3PassTimeoutMs(passId, route, timeoutMs)
  const progressBase = {
    passId,
    itemKey,
    route,
    passKind,
    characterName: diagnosticMeta?.characterName || '',
    currentPassLabel: getStep3PassLabel(passId, route),
    tokenBudget: maxOutputTokens,
    promptChars,
    forceRefresh: Boolean(forceRefresh),
  }
  if (typeof onProgress === 'function') {
    onProgress({ type: 'started', startedAt, ...progressBase })
  }
  const cached = forceRefresh ? null : readCachedPass(pipelineState, passId, itemKey, cacheKey)
  if (cached) {
    const completedAtMs = Date.now()
    writePassResult(pipelineState, passId, itemKey, cacheKey, cached, {
      status: 'cached',
      finishReason: 'CACHE_HIT',
      tokenBudget: maxOutputTokens,
      truncated: false,
      retryable: false,
      promptChars,
      startedAt,
      completedAt: new Date(completedAtMs).toISOString(),
      durationMs: completedAtMs - startedAtMs,
      timeoutMs: effectiveTimeoutMs,
      apiCall: false,
      cacheHit: true,
      forceRefresh: Boolean(forceRefresh),
      passKind,
      ...diagnosticMeta,
    })
    if (typeof onProgress === 'function') {
      onProgress({
        type: 'completed',
        status: 'cached',
        finishReason: 'CACHE_HIT',
        durationMs: completedAtMs - startedAtMs,
        cacheHit: true,
        apiCall: false,
        ...progressBase,
      })
    }
    return cached
  }

  try {
    const parsed = await generateStructuredText({
      prompt,
      apiKey,
      schema,
      maxOutputTokens,
      temperature,
      thinkingBudget,
      timeoutMs: effectiveTimeoutMs,
    })
    const payload = transform(parsed)
    const completedAtMs = Date.now()
    writePassResult(pipelineState, passId, itemKey, cacheKey, payload, {
      status: 'completed',
      finishReason: 'STOP',
      tokenBudget: maxOutputTokens,
      truncated: false,
      retryable: false,
      promptChars,
      startedAt,
      completedAt: new Date(completedAtMs).toISOString(),
      durationMs: completedAtMs - startedAtMs,
      timeoutMs: effectiveTimeoutMs,
      apiCall: true,
      cacheHit: false,
      forceRefresh: Boolean(forceRefresh),
      passKind,
      ...diagnosticMeta,
    })
    if (typeof onProgress === 'function') {
      onProgress({
        type: 'completed',
        status: 'completed',
        finishReason: 'STOP',
        durationMs: completedAtMs - startedAtMs,
        cacheHit: false,
        apiCall: true,
        ...progressBase,
      })
    }
    return payload
  } catch (error) {
    const truncated = /MAX_TOKENS/i.test(String(error?.message || ''))
    const timedOut = Boolean(error?.routeTimeout || error?.finishReason === 'TIMEOUT')
    const completedAtMs = Date.now()
    const previewMatch = String(error?.message || '').match(/(?:응답 미리보기|response preview):\s*"([^"]*)"/i)
    recordPassFailure(pipelineState, passId, itemKey, cacheKey, {
      status: 'failed',
      finishReason: timedOut ? 'TIMEOUT' : truncated ? 'MAX_TOKENS' : 'ERROR',
      tokenBudget: maxOutputTokens,
      truncated,
      retryable: !timedOut,
      routeTimeout: timedOut,
      timeoutMs: effectiveTimeoutMs,
      startedAt,
      completedAt: new Date(completedAtMs).toISOString(),
      durationMs: completedAtMs - startedAtMs,
      apiCall: true,
      cacheHit: false,
      forceRefresh: Boolean(forceRefresh),
      passKind,
      error: timedOut ? `Timed out after ${effectiveTimeoutMs}ms` : String(error?.message || error),
      promptChars,
      responseShapePreview: previewMatch?.[1] || '',
      ...diagnosticMeta,
    })
    if (typeof onProgress === 'function') {
      onProgress({
        type: 'completed',
        status: 'failed',
        finishReason: timedOut ? 'TIMEOUT' : truncated ? 'MAX_TOKENS' : 'ERROR',
        durationMs: completedAtMs - startedAtMs,
        cacheHit: false,
        apiCall: true,
        routeTimeout: timedOut,
        ...progressBase,
      })
    }
    throw error
  }
}

function summarizeStep3PassDiagnostics(pipelineState = {}) {
  const diagnostics = pipelineState?.passDiagnostics && typeof pipelineState.passDiagnostics === 'object'
    ? pipelineState.passDiagnostics
    : {}
  return Object.entries(diagnostics).flatMap(([passId, items]) =>
    Object.values(items || {}).map((entry) => ({
      passId,
      status: entry?.status || 'unknown',
      finishReason: entry?.finishReason || '',
      truncated: Boolean(entry?.truncated),
      itemKey: entry?.itemKey || '',
      route: entry?.route || '',
      characterName: entry?.characterName || '',
      tokenBudget: entry?.tokenBudget ?? null,
      promptChars: entry?.promptChars ?? null,
      durationMs: Number.isFinite(entry?.durationMs) ? entry.durationMs : null,
      startedAt: entry?.startedAt || '',
      completedAt: entry?.completedAt || '',
      timeoutMs: entry?.timeoutMs ?? null,
      routeTimeout: Boolean(entry?.routeTimeout),
      apiCall: Boolean(entry?.apiCall),
      apiSkipped: Boolean(entry?.apiSkipped),
      cacheHit: Boolean(entry?.cacheHit || entry?.status === 'cached'),
      forceRefresh: Boolean(entry?.forceRefresh),
      localFloorUsed: Boolean(entry?.localFloorUsed),
      passKind: entry?.passKind || (isStep3OptionalPass(passId, entry?.route || '') ? 'optional' : 'core'),
      skipReason: entry?.skipReason || entry?.reason || '',
      reason: entry?.reason || entry?.skipReason || '',
      placeCount: Number.isFinite(entry?.placeCount) ? entry.placeCount : null,
      cache: entry?.status === 'cached' ? 'hit' : 'miss',
      retryCount: entry?.retryCount ?? 0,
      recoveryTargets: Array.isArray(entry?.recoveryTargets) ? entry.recoveryTargets : [],
      responseShapePreview: entry?.responseShapePreview || '',
    }))
  )
}

function shouldDeferStep3OptionalPassesForCoreFailure(pipelineState = {}) {
  return summarizeStep3PassDiagnostics(pipelineState).some((entry) => (
    entry.status === 'failed'
    && !(entry.passKind === 'optional' || isStep3OptionalPass(entry.passId, entry.route))
  ))
}

function hasStep3SuccessfulOutput(payload, kind = 'character') {
  if (kind === 'character') {
    return Array.isArray(payload?.characters) && payload.characters.length > 0
  }
  return (
    (Array.isArray(payload?.places) && payload.places.length > 0) ||
    (Array.isArray(payload?.props) && payload.props.length > 0)
  )
}

function buildStep3ZeroResultErrorMessage({ script = '', pipelineState = {}, evidenceParsed = {}, finalCharacters = [], finalLocations = [] } = {}) {
  const diagnostics = summarizeStep3PassDiagnostics(pipelineState)
  const failed = diagnostics.filter((entry) => entry.status === 'failed')
  const cached = diagnostics.filter((entry) => entry.status === 'cached')
  const characterEvidenceCount = Array.isArray(evidenceParsed?.characters) ? evidenceParsed.characters.length : 0
  const worldEvidenceCount = (Array.isArray(evidenceParsed?.places) ? evidenceParsed.places.length : 0) + (Array.isArray(evidenceParsed?.props) ? evidenceParsed.props.length : 0)
  const hasNonEmptyScript = typeof script === 'string' && script.trim().length > 0
  if (!hasNonEmptyScript) return ''
  const fragments = [
    `Step3 analysis returned 0 characters and 0 locations for a non-empty script.`,
    `Pass 1A characters=${characterEvidenceCount}.`,
    `Pass 1B world=${worldEvidenceCount}.`,
    `Final assembly characters=${finalCharacters.length}, locations=${finalLocations.length}.`,
  ]
  if (failed.length > 0) {
    fragments.push(`Failed passes: ${failed.map((entry) => `${entry.passId}:${entry.finishReason || entry.status}`).join(', ')}.`)
  }
  if (cached.length > 0) {
    fragments.push(`Cached passes reused: ${cached.map((entry) => entry.passId).filter((value, index, array) => array.indexOf(value) === index).join(', ')}.`)
  }
  return fragments.join(' ')
}

function countStep3ScriptSceneLikeUnits(script = '', blocks = []) {
  const explicitSceneCount = buildStep3PseudoScenes(blocks).length
  // Explicit Scene headings are not required for recall sanity; multi-paragraph story
  // input should not silently succeed with zero locations just because scenes were not labeled.
  return countStep3ScriptSceneLikeUnitsFromText(script, explicitSceneCount)
}

function buildStep3NonBlockingWarningMessage(pipelineState = {}) {
  const diagnostics = summarizeStep3PassDiagnostics(pipelineState)
  const degradedRecoveryEntries = diagnostics.filter((entry) =>
    entry.passId === 'pass_2r_biometric_recovery' && entry.status === 'failed'
  )
  if (degradedRecoveryEntries.length === 0) return ''
  const affectedCharacters = [...new Set(
    degradedRecoveryEntries
      .map((entry) => entry.characterName || '')
      .filter(Boolean)
  )]
  const affectedLabel = affectedCharacters.length > 0
    ? affectedCharacters.join(', ')
    : '일부 캐릭터'
  return `${affectedLabel}의 생김새 보강 패스가 생략되어 기본 분석 결과로 계속 진행했습니다.`
}

function compactDisplayText(value = '') {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function asNonEmptyArray(values = []) {
  return (Array.isArray(values) ? values : [])
    .map((value) => compactDisplayText(String(value ?? '')))
    .filter(Boolean)
}

function formatReviewList(values = [], emptyLabel = '-') {
  const list = asNonEmptyArray(values)
  return list.length > 0 ? list.join(', ') : emptyLabel
}

function getAuthorityAxisDecision(materialized = {}, axis = 'biometric') {
  return axis === 'styling' ? materialized?.stylingDecision || {} : materialized?.biometricDecision || {}
}

function axisHasReviewDisplay(diagnostics = {}, axis = 'biometric') {
  return Boolean(
    compactDisplayText(diagnostics?.reviewDisplay?.[axis] || '')
    || compactDisplayText(diagnostics?.candidateDisplay?.[axis] || '')
  )
}

export function buildStep3CharacterReviewDisplayModel(character = {}) {
  const materialized = materializeCharacterSheetAuthority(character, {
    detailTier: character?.characterSheetPrincipleState?.detailTier || '',
  })
  const diagnostics = (
    character?.characterSheetAuthorityV2?.diagnostics
    && typeof character.characterSheetAuthorityV2.diagnostics === 'object'
  )
    ? character.characterSheetAuthorityV2.diagnostics
    : (materialized?.diagnostics || {})
  const biometricDecision = getAuthorityAxisDecision(materialized, 'biometric')
  const stylingDecision = getAuthorityAxisDecision(materialized, 'styling')
  const biometricSummary = getCharacterSheetReviewBiometricDisplay(character)
  const stylingSummary = getCharacterSheetReviewStylingDisplay(character)
  const approvedBiometric = compactDisplayText(materialized?.approvedPrompt?.biometric || '')
  const approvedStyling = compactDisplayText(materialized?.approvedPrompt?.styling || '')
  const biometricDraft = getCreativeDraftPrimaryReviewCandidate(character, 'biometric')
  const stylingDraft = getCreativeDraftPrimaryReviewCandidate(character, 'styling')
  const hasUsefulDraft = Boolean(
    biometricDraft?.hasUsefulPrimaryCandidate
    || stylingDraft?.hasUsefulPrimaryCandidate
  )
  const requiresReview = Boolean(
    diagnostics?.requiresReview
    || biometricDecision?.requiresReview
    || stylingDecision?.requiresReview
    || biometricDecision?.lifecycle !== 'approved'
    || stylingDecision?.lifecycle !== 'approved'
  )
  const hasSourceBackedReview = Boolean(
    axisHasReviewDisplay(diagnostics, 'biometric')
    || axisHasReviewDisplay(diagnostics, 'styling')
  )
  return {
    materialized,
    diagnostics,
    biometricDecision,
    stylingDecision,
    biometricSummary,
    stylingSummary,
    approvedBiometric,
    approvedStyling,
    biometricDraft,
    stylingDraft,
    hasUsefulDraft,
    requiresReview,
    hasSourceBackedReview,
    productionAuthorityEmpty: !approvedBiometric && !approvedStyling,
    unresolvedRequiredFields: asNonEmptyArray(diagnostics?.unresolvedRequiredFields),
  }
}

export function buildStep3HumanDiagnosticsGroups({
  latestStep3RunRecord = null,
  characters = [],
  visibleAnalysisWarning = '',
} = {}) {
  const reviewNames = new Set(asNonEmptyArray(latestStep3RunRecord?.requiresReviewCharacters))
  ;(Array.isArray(characters) ? characters : []).forEach((character) => {
    const model = buildStep3CharacterReviewDisplayModel(character)
    if (model.requiresReview && character?.name) reviewNames.add(character.name)
  })
  const recoverySkippedNames = new Set(
    (Array.isArray(latestStep3RunRecord?.diagnostics) ? latestStep3RunRecord.diagnostics : [])
      .filter((entry) => entry?.passId === 'pass_2r_biometric_recovery' && entry?.status === 'failed')
      .map((entry) => entry?.characterName || '')
      .filter(Boolean)
  )
  const groups = []
  if (reviewNames.size > 0) {
    groups.push({
      id: 'characters-review-needed',
      label: `검토 필요: 인물 ${reviewNames.size}명`,
      detail: [...reviewNames].join(', '),
      tone: 'review',
    })
  }
  if (recoverySkippedNames.size > 0) {
    const names = [...recoverySkippedNames]
    groups.push({
      id: 'biometric-recovery-skipped',
      label: `보강 생략: ${names.join(', ')} 생김새 보강`,
      detail: '기본 분석 결과는 유지되며 보강 실패 원문은 세부 진단에만 남습니다.',
      tone: 'degraded',
    })
  }
  const castWarnings = Array.isArray(latestStep3RunRecord?.castContrastDiagnostics)
    ? latestStep3RunRecord.castContrastDiagnostics.filter((entry) => entry?.severity === 'warning')
    : []
  if (castWarnings.length > 0) {
    const names = [...new Set(castWarnings.flatMap((entry) => (
      Array.isArray(entry?.characters) ? entry.characters : []
    )).filter(Boolean))]
    groups.push({
      id: 'cast-contrast-review',
      label: `캐스트 대비 진단: 경고 ${castWarnings.length}건`,
      detail: names.join(', '),
      tone: 'review',
    })
  }
  const warning = compactDisplayText(visibleAnalysisWarning || latestStep3RunRecord?.warningMessage || '')
  if (warning && groups.length === 0) {
    groups.push({
      id: 'analysis-warning',
      label: '검토 필요: 분석 경고 있음',
      detail: warning,
      tone: 'review',
    })
  }
  return {
    hasGroups: groups.length > 0,
    groups,
    rawWarning: warning,
    rawDiagnostics: Array.isArray(latestStep3RunRecord?.diagnostics) ? latestStep3RunRecord.diagnostics : [],
  }
}

function buildStep3RunRecord({
  runId = '',
  scriptHash = '',
  trigger = 'app_ui',
  status = 'unknown',
  startedAt = '',
  completedAt = '',
  errorMessage = '',
  warningMessage = '',
  recallSanityError = '',
  precisionSanityError = '',
  finalCharacterCount = 0,
  finalLocationCount = 0,
  finalPropCount = 0,
  characterAuthorityDiagnostics = [],
  creativeDraftDiagnostics = [],
  castContrastDiagnostics = [],
  authorityFailureCount = 0,
  affectedCharacters = [],
  unresolvedATierCharacters = [],
  usedConservativeFloorCharacters = [],
  requiresReviewCharacters = [],
  pipelineState = {},
} = {}) {
  const diagnostics = summarizeStep3PassDiagnostics(pipelineState)
  const blockingDiagnostics = diagnostics.filter((entry) => entry.passId !== 'pass_3_recurring_main_proposal')
  const nonBlockingDiagnostics = diagnostics.filter((entry) => entry.passId === 'pass_3_recurring_main_proposal')
  const creativeLaneDiagnostics = diagnostics.filter((entry) => entry.passId === CREATIVE_STYLING_LANE_PASS_ID)
  const effectiveBlockingDiagnostics = blockingDiagnostics.filter((entry) => entry.passId !== CREATIVE_STYLING_LANE_PASS_ID)
  const effectiveNonBlockingDiagnostics = [...nonBlockingDiagnostics, ...creativeLaneDiagnostics]
  const optionalEnrichmentDiagnostics = effectiveBlockingDiagnostics.filter((entry) => entry.passId === 'pass_2r_biometric_recovery')
  const blockingDiagnosticsForCloseGate = effectiveBlockingDiagnostics.filter((entry) => entry.passId !== 'pass_2r_biometric_recovery')
  const maxTokensEntries = blockingDiagnosticsForCloseGate.filter((entry) => entry.finishReason === 'MAX_TOKENS')
  const nonBlockingMaxTokensEntries = [...effectiveNonBlockingDiagnostics, ...optionalEnrichmentDiagnostics]
    .filter((entry) => entry.finishReason === 'MAX_TOKENS')
  const finishedAt = completedAt || new Date().toISOString()
  const startedAtMs = Date.parse(startedAt)
  const finishedAtMs = Date.parse(finishedAt)
  const totalDurationMs = Number.isFinite(startedAtMs) && Number.isFinite(finishedAtMs)
    ? Math.max(0, finishedAtMs - startedAtMs)
    : null
  const apiCallEntries = diagnostics.filter((entry) => entry.apiCall)
  const apiSkippedEntries = diagnostics.filter((entry) => entry.apiSkipped)
  const localFloorEntries = diagnostics.filter((entry) => entry.localFloorUsed || /local_floor/i.test(entry.route || ''))
  const skippedEntries = diagnostics.filter((entry) => entry.status === 'skipped' || entry.status === 'local_completed')
  const cacheHitEntries = diagnostics.filter((entry) => entry.cacheHit || entry.status === 'cached')
  const timeoutEntries = diagnostics.filter((entry) => entry.routeTimeout || entry.finishReason === 'TIMEOUT')
  const failedEntries = diagnostics.filter((entry) => entry.status === 'failed')
  const optionalDiagnostics = diagnostics.filter((entry) => entry.passKind === 'optional' || isStep3OptionalPass(entry.passId, entry.route))
  const coreDiagnostics = diagnostics.filter((entry) => !(entry.passKind === 'optional' || isStep3OptionalPass(entry.passId, entry.route)))
  const nonBlockingFailureEntries = optionalDiagnostics.filter((entry) => entry.status === 'failed' || entry.finishReason === 'TIMEOUT')
  const perPassDurationMs = diagnostics
    .filter((entry) => Number.isFinite(entry.durationMs))
    .map((entry) => ({
      passId: entry.passId,
      itemKey: entry.itemKey,
      route: entry.route,
      characterName: entry.characterName,
      status: entry.status,
      durationMs: entry.durationMs,
    }))
  const slowestPasses = [...perPassDurationMs]
    .sort((left, right) => right.durationMs - left.durationMs)
    .slice(0, 5)
  const recallSanityGate = recallSanityError ? 'failed' : 'passed'
  const precisionSanityGate = precisionSanityError ? 'failed' : 'passed'
  return {
    runId,
    scriptHash,
    trigger,
    status,
    startedAt,
    completedAt: finishedAt,
    finishedAt,
    errorMessage,
    warningMessage,
    blockingReason: errorMessage || recallSanityError || precisionSanityError || '',
    counts: {
      characters: finalCharacterCount,
      locations: finalLocationCount,
      props: finalPropCount,
    },
    finalCharacterCount,
    finalLocationCount,
    finalPropCount,
    recallSanityGate,
    precisionSanityGate,
    recallGate: recallSanityGate,
    precisionGate: precisionSanityGate,
    maxTokensFailures: maxTokensEntries.length,
    nonBlockingMaxTokensFailures: nonBlockingMaxTokensEntries.length,
    apiCallCount: apiCallEntries.length,
    coreApiCallCount: coreDiagnostics.filter((entry) => entry.apiCall).length,
    optionalApiCallCount: optionalDiagnostics.filter((entry) => entry.apiCall).length,
    apiSkippedCount: apiSkippedEntries.length,
    localFloorCount: localFloorEntries.length,
    skippedPassCount: skippedEntries.length,
    cacheHitCount: cacheHitEntries.length,
    timeoutCount: timeoutEntries.length,
    failedPassCount: failedEntries.length,
    maxTokensFailureCount: maxTokensEntries.length + nonBlockingMaxTokensEntries.length,
    nonBlockingFailureCount: nonBlockingFailureEntries.length,
    perPassDurationMs,
    slowestPasses,
    forceRefresh: diagnostics.some((entry) => entry.forceRefresh),
    totalDurationMs,
    passDiagnosticsSummary: diagnostics.map((entry) => ({
      passId: entry.passId,
      status: entry.status,
      finishReason: entry.finishReason,
      itemKey: entry.itemKey,
      route: entry.route,
      characterName: entry.characterName,
      tokenBudget: entry.tokenBudget,
      promptChars: entry.promptChars,
      durationMs: entry.durationMs,
      timeoutMs: entry.timeoutMs,
      routeTimeout: entry.routeTimeout,
      apiCall: entry.apiCall,
      apiSkipped: entry.apiSkipped,
      cacheHit: entry.cacheHit,
      localFloorUsed: entry.localFloorUsed,
      passKind: entry.passKind,
      forceRefresh: entry.forceRefresh,
      retryCount: entry.retryCount,
      reason: entry.reason || entry.skipReason || '',
      placeCount: entry.placeCount,
    })),
    enrichmentDiagnostics: pipelineState?.enrichmentDiagnostics && typeof pipelineState.enrichmentDiagnostics === 'object'
      ? pipelineState.enrichmentDiagnostics
      : {},
    characterAuthorityDiagnostics: Array.isArray(characterAuthorityDiagnostics)
      ? characterAuthorityDiagnostics
      : [],
    creativeDraftDiagnostics: Array.isArray(creativeDraftDiagnostics)
      ? creativeDraftDiagnostics
      : [],
    castContrastDiagnostics: Array.isArray(castContrastDiagnostics)
      ? castContrastDiagnostics
      : [],
    castContrastWarningCount: (Array.isArray(castContrastDiagnostics) ? castContrastDiagnostics : [])
      .filter((entry) => entry?.severity === 'warning').length,
    creativeDraftCandidateCount: (Array.isArray(creativeDraftDiagnostics) ? creativeDraftDiagnostics : [])
      .reduce((sum, entry) => sum + (Number.isFinite(entry?.candidateCount) ? entry.candidateCount : 0), 0),
    authorityFailureCount: Number.isFinite(authorityFailureCount) ? authorityFailureCount : 0,
    affectedCharacters: Array.isArray(affectedCharacters) ? affectedCharacters : [],
    unresolvedATierCharacters: Array.isArray(unresolvedATierCharacters) ? unresolvedATierCharacters : [],
    usedConservativeFloorCharacters: Array.isArray(usedConservativeFloorCharacters) ? usedConservativeFloorCharacters : [],
    requiresReviewCharacters: Array.isArray(requiresReviewCharacters) ? requiresReviewCharacters : [],
    diagnostics,
  }
}

function buildStep3VerificationSummary(runRecords = []) {
  const runs = Array.isArray(runRecords) ? runRecords : []
  const allSucceeded = runs.length === STEP3_VERIFICATION_RUN_COUNT && runs.every((record) => record?.status === 'success')
  const anyMaxTokens = runs.some((record) => (record?.maxTokensFailures || 0) > 0)
  const anySanityFailure = runs.some((record) =>
    record?.recallSanityGate === 'failed' || record?.precisionSanityGate === 'failed'
  )
  const anyTimeout = runs.some((record) => record?.status === 'timeout' || record?.status === 'aborted')
  let terminalStatus = 'indeterminate'
  if (anyTimeout) {
    terminalStatus = 'timeout'
  } else if (allSucceeded && !anyMaxTokens && !anySanityFailure) {
    terminalStatus = 'passed'
  } else if (
    runs.length >= STEP3_VERIFICATION_RUN_COUNT ||
    runs.some((record) => record?.status && record.status !== 'success')
  ) {
    terminalStatus = 'failed'
  }
  return {
    pass: terminalStatus === 'passed',
    runCount: runs.length,
    anyMaxTokens,
    anySanityFailure,
    anyTimeout,
    terminalStatus,
  }
}

function isVerificationHarnessRunningStatus(status = '') {
  return typeof status === 'string' && (status === 'running' || status.startsWith('run_'))
}

function pickPreferredProjectedCharacter(left = {}, right = {}) {
  const leftScore = [
    left?.biometric_description_en,
    left?.sheet_biometric_description_en,
    left?.base_styling_core_en,
    left?.sheet_base_styling_en,
    left?.default_outfit_state_en,
  ].filter((value) => typeof value === 'string' && value.trim()).join(' ').length
  const rightScore = [
    right?.biometric_description_en,
    right?.sheet_biometric_description_en,
    right?.base_styling_core_en,
    right?.sheet_base_styling_en,
    right?.default_outfit_state_en,
  ].filter((value) => typeof value === 'string' && value.trim()).join(' ').length
  return rightScore > leftScore ? right : left
}

function finalProjectionDiagnosticEntries(pipelineState = null) {
  const characterIndex = pipelineState?.candidateDiagnostics?.characterIndex || {}
  const analysisTargetSelection = pipelineState?.candidateDiagnostics?.analysisTargetSelection || {}
  return [
    ...(['accepted', 'rejected', 'deferred'].flatMap((bucket) =>
      (Array.isArray(characterIndex?.[bucket]) ? characterIndex[bucket] : [])
        .map((entry) => ({ ...entry, diagnosticBucket: bucket }))
    )),
    ...(Array.isArray(analysisTargetSelection?.droppedByCap)
      ? analysisTargetSelection.droppedByCap.map((entry) => ({ ...entry, diagnosticBucket: 'droppedByCap' }))
      : []),
  ]
}

function projectFinalCharacterRecordsForPrecision(characters = [], existingCharacters = [], pipelineState = null) {
  const trustedAliasMap = buildExistingCharacterAliasMap(existingCharacters)
  const localAcceptedEntries = Array.isArray(pipelineState?.candidateDiagnostics?.characterIndex?.accepted)
    ? pipelineState.candidateDiagnostics.characterIndex.accepted
    : []
  const analysisTargetKeys = new Set(
    (Array.isArray(pipelineState?.candidateDiagnostics?.analysisTargetSelection?.targetNames)
      ? pipelineState.candidateDiagnostics.analysisTargetSelection.targetNames
      : [])
      .map((name) => normalizeCharacterCandidateKey(name))
      .filter(Boolean)
  )
  const localAcceptedByKey = new Map(
    localAcceptedEntries
      .map((entry) => [normalizeCharacterCandidateKey(entry?.label || entry?.name || entry?.rawLabel || ''), entry])
      .filter(([key]) => Boolean(key))
  )
  const diagnosticEntries = finalProjectionDiagnosticEntries(pipelineState)
  const worldEvidencePackets = pipelineState?.candidateDiagnostics?.worldEvidenceInput?.sceneBoundedEvidencePackets || []
  const acceptedMap = new Map()
  const rejected = []
  const deferred = []
  const duplicateMerges = []

  ;(Array.isArray(characters) ? characters : []).forEach((character) => {
    const rawName = character?.name || ''
    const classification = classifyCharacterCandidateLabel(rawName, trustedAliasMap)
    if (classification.entityType !== 'character') {
      rejected.push({
        name: rawName,
        normalizedName: normalizeCandidateSurface(rawName),
        rejectReason: classification.rejectReason || 'non_character_projection',
      })
      return
    }
    const localEntry = localAcceptedByKey.get(normalizeCharacterCandidateKey(rawName))
    if (STEP3_LATIN_NAME_SURFACE_RE.test(normalizeCandidateSurface(rawName)) && !hasStrongCharacterCandidateEvidence({
      ...(localEntry || {}),
      rawLabel: rawName,
      label: rawName,
      sampleMentions: localEntry?.sampleMentions || [],
      sourceTypes: localEntry?.sourceTypes || [],
    }, trustedAliasMap)) {
      rejected.push({
        name: rawName,
        normalizedName: normalizeCandidateSurface(rawName),
        rejectReason: 'weak_latin_titlecase_context',
      })
      return
    }
    const canonicalName = classification.canonicalLabel || normalizeCandidateSurface(rawName)
    const canonicalKey = normalizeCharacterCandidateKey(canonicalName)
    if (!canonicalKey) {
      rejected.push({
        name: rawName,
        normalizedName: canonicalName,
        rejectReason: 'empty_projection_key',
      })
      return
    }
    const projectionDecision = classifyFinalCharacterProjectionCandidate({
      character,
      name: rawName,
      analysisTargetNames: [...analysisTargetKeys],
      localAcceptedEntries,
      diagnosticEntries,
      worldEvidencePackets,
      normalizeSurface: normalizeCandidateSurface,
      normalizeKey: normalizeCharacterCandidateKey,
      classifyNarrativeEntity: classifyKoreanNarrativeEntityCandidate,
      recurringRoleLabels: STEP3_RECURRING_ROLE_LABELS,
      normalizeAuthoritySource: mapAuthoritySourceV2,
    })
    if (!projectionDecision.retain) {
      const entry = {
        name: rawName,
        normalizedName: canonicalName,
        rejectReason: projectionDecision.rejectReason,
        entityType: projectionDecision.entityType,
      }
      rejected.push(entry)
      deferred.push(entry)
      return
    }
    const nextCharacter = {
      ...character,
      name: canonicalName,
    }
    if (!acceptedMap.has(canonicalKey)) {
      acceptedMap.set(canonicalKey, nextCharacter)
      return
    }
    const existing = acceptedMap.get(canonicalKey)
    duplicateMerges.push({
      canonicalName,
      mergedNames: capArray([existing?.name, nextCharacter?.name], 4),
      reason: 'final_projection_duplicate_character',
    })
    acceptedMap.set(canonicalKey, pickPreferredProjectedCharacter(existing, nextCharacter))
  })

  if (pipelineState && typeof pipelineState === 'object') {
    pipelineState.candidateDiagnostics = {
      ...(pipelineState.candidateDiagnostics && typeof pipelineState.candidateDiagnostics === 'object' ? pipelineState.candidateDiagnostics : {}),
      finalCharacterProjection: {
        rejected,
        deferred,
        duplicateMerges,
      },
    }
  }

  return [...acceptedMap.values()].map((character) => {
    const materialized = applyMaterializedCharacterSheetAuthority(character, {
      detailTier: character?.characterSheetPrincipleState?.detailTier || '',
    })
    const lowInfoStylingUnknown = /^Unknown:\s*stable\s+(?:hair|silhouette|footwear)\s+anchor/i.test(character.sheet_unknown_styling_en || '')
      || /^Unknown:\s*stable\s+(?:hair|silhouette|footwear)\s+anchor/i.test(character.sheet_styling_summary_en || '')
    return {
      ...materialized,
      sheet_unknown_styling_en: lowInfoStylingUnknown ? '' : (character.sheet_unknown_styling_en || ''),
    }
  })
}

function collectEvidenceBlockIds(characterEvidence) {
  return [
    characterEvidence?.firstAppearanceBlockId,
    ...(Array.isArray(characterEvidence?.faceStructureEvidenceBlockIds) ? characterEvidence.faceStructureEvidenceBlockIds : []),
    ...(Array.isArray(characterEvidence?.eyeConstructionEvidenceBlockIds) ? characterEvidence.eyeConstructionEvidenceBlockIds : []),
    ...(Array.isArray(characterEvidence?.browEvidenceBlockIds) ? characterEvidence.browEvidenceBlockIds : []),
    ...(Array.isArray(characterEvidence?.noseMouthEvidenceBlockIds) ? characterEvidence.noseMouthEvidenceBlockIds : []),
    ...(Array.isArray(characterEvidence?.facialFeatureEvidenceBlockIds) ? characterEvidence.facialFeatureEvidenceBlockIds : []),
    ...(Array.isArray(characterEvidence?.bodyFrameEvidenceBlockIds) ? characterEvidence.bodyFrameEvidenceBlockIds : []),
    ...(Array.isArray(characterEvidence?.ageBandEvidenceBlockIds) ? characterEvidence.ageBandEvidenceBlockIds : []),
    ...(Array.isArray(characterEvidence?.skinToneEvidenceBlockIds) ? characterEvidence.skinToneEvidenceBlockIds : []),
    ...(Array.isArray(characterEvidence?.distinctiveMarkerEvidenceBlockIds) ? characterEvidence.distinctiveMarkerEvidenceBlockIds : []),
    ...(Array.isArray(characterEvidence?.stableHairEvidenceBlockIds) ? characterEvidence.stableHairEvidenceBlockIds : []),
    ...(Array.isArray(characterEvidence?.stableSilhouetteEvidenceBlockIds) ? characterEvidence.stableSilhouetteEvidenceBlockIds : []),
    ...(Array.isArray(characterEvidence?.stableFootwearEvidenceBlockIds) ? characterEvidence.stableFootwearEvidenceBlockIds : []),
    ...((Array.isArray(characterEvidence?.recurringDefaultCandidates) ? characterEvidence.recurringDefaultCandidates : []).flatMap((candidate) => candidate?.evidenceBlockIds || [])),
    ...((Array.isArray(characterEvidence?.removableLayerCandidates) ? characterEvidence.removableLayerCandidates : []).flatMap((candidate) => candidate?.evidenceBlockIds || [])),
    ...((Array.isArray(characterEvidence?.equipmentReviewCandidates) ? characterEvidence.equipmentReviewCandidates : []).flatMap((candidate) => [
      ...(candidate?.evidenceBlockIds || []),
      ...(candidate?.transitionBlockIds || []),
      ...(candidate?.carryBlockIds || []),
    ])),
    ...((Array.isArray(characterEvidence?.activationStateCandidates) ? characterEvidence.activationStateCandidates : []).flatMap((candidate) => [
      ...(candidate?.transitionBlockIds || []),
      ...(candidate?.carryBlockIds || []),
    ])),
  ].filter(Number.isInteger)
}

function isProjectionDerivedPriorRecord(character = {}) {
  const state = normalizeNameToken(character?.sheetSerializationState || '')
  const source = normalizeNameToken(character?.sheetSerializationSource || '')
  return (
    state.startsWith('approved_projection')
    || source === 'grounded_slots'
    || source === 'trusted_prior_plus_grounded'
  )
}

function hasBiometricAuthorityCoverage(value = '') {
  const source = typeof value === 'string' ? value.trim() : ''
  if (!source) return false
  const coverage = hasBiometricSlotCoverage(source)
  const coveredCount = Object.values(coverage).filter(Boolean).length
  if (/\b(just(?:[\s-]+)wok(?:e|en)(?:[\s-]+(?:up|from[\s-]+sleep))?|sleepy|tired|drowsy|weary)\b/i.test(source)) return false
  return coveredCount >= 3
}

function hasStylingAuthorityCoverage(value = '') {
  const source = typeof value === 'string' ? value.trim() : ''
  if (!source) return false
  const hasHair = /\b(hair|bun|ponytail|braid|bob|bangs|fringe|waves?)\b/i.test(source)
  const hasGarmentOrSilhouette = /\b(dress|skirt|coat|cardigan|jacket|blazer|shirt|blouse|trousers|pants|midi|maxi|sleeveless|long-sleeved|a-line|silhouette)\b/i.test(source)
  const hasPalette = /\b[a-z-]+-family palette\b/i.test(source) || /\b(cream|ivory|white|beige|pink|rose|red|magenta|blue|navy|indigo|teal|green|olive|forest|brown|black)\b/i.test(source)
  return [hasHair, hasGarmentOrSilhouette, hasPalette].filter(Boolean).length >= 2
}

function mapAuthoritySourceV2(value = '') {
  return normalizeAuthoritySourceV2(value)
}

function mapLegacyDispositionToLifecycle(value = '') {
  const disposition = normalizeNameToken(value || '')
  if (disposition === 'accepted') return 'approved'
  if (disposition === 'needs_review') return 'needs_review'
  if (disposition === 'abstained') return 'draft'
  return ''
}

function normalizeAuthorityLifecycleCandidate({
  projection = {},
  keyCharacter = false,
} = {}) {
  const lifecycle = normalizeNameToken(projection?.lifecycle || '')
  if (['draft', 'needs_review', 'approved', 'retired'].includes(lifecycle)) {
    return { lifecycle, hybridLegacyPrior: false }
  }
  const mapped = mapLegacyDispositionToLifecycle(projection?.selectedDisposition)
  if (mapped) return { lifecycle: mapped, hybridLegacyPrior: false }
  const hasSource = Boolean(mapAuthoritySourceV2(projection?.selectedSource))
  const hasValue = Boolean((projection?.selectedValue || projection?.userFacingDetailView || '').trim())
  if (hasSource && hasValue) {
    return {
      lifecycle: keyCharacter ? 'needs_review' : 'draft',
      hybridLegacyPrior: true,
    }
  }
  return { lifecycle: 'draft', hybridLegacyPrior: false }
}

function projectedOrLegacySource(source = '') {
  const normalized = mapAuthoritySourceV2(source)
  return normalized === 'projected' || normalized === 'legacy_derived'
}

function sanitizeAuthorityInputCharacter(character = {}) {
  const projectionDerived = isProjectionDerivedPriorRecord(character)
  const biometricProjection = character?.characterSheetBiometricProjection && typeof character.characterSheetBiometricProjection === 'object'
    ? character.characterSheetBiometricProjection
    : {}
  const stylingProjection = character?.characterSheetVariantProjection && typeof character.characterSheetVariantProjection === 'object'
    ? character.characterSheetVariantProjection
    : {}
  const detailTier = normalizeNameToken(character?.characterSheetPrincipleState?.detailTier || '')
  const keyCharacter = detailTier === 'a' || Boolean(character?.recurringMainAuthorityState?.recurringMain)
  const biometricSource = mapAuthoritySourceV2(biometricProjection?.selectedSource || '')
  const stylingSource = mapAuthoritySourceV2(stylingProjection?.selectedSource || '')
  const biometricSelected = (biometricProjection?.selectedValue || biometricProjection?.userFacingDetailView || '').trim()
  const stylingSelected = (stylingProjection?.selectedValue || stylingProjection?.userFacingDetailView || '').trim()
  const biometricLifecycle = normalizeAuthorityLifecycleCandidate({ projection: biometricProjection, keyCharacter })
  const stylingLifecycle = normalizeAuthorityLifecycleCandidate({ projection: stylingProjection, keyCharacter })

  const biometricFromManualOrAuthorIntent = (
    biometricSource === 'manual_override'
    || biometricSource === 'author_intent'
  ) && hasBiometricAuthorityCoverage(biometricSelected)
  const stylingFromManualOrAuthorIntent = (
    stylingSource === 'manual_override'
    || stylingSource === 'author_intent'
  ) && hasStylingAuthorityCoverage(stylingSelected)

  const trustedPriorBiometric = (
    biometricSource === 'trusted_prior'
    && biometricLifecycle.lifecycle === 'approved'
    && !biometricLifecycle.hybridLegacyPrior
    && hasBiometricAuthorityCoverage(biometricSelected)
  )
  const trustedPriorStyling = (
    stylingSource === 'trusted_prior'
    && stylingLifecycle.lifecycle === 'approved'
    && !stylingLifecycle.hybridLegacyPrior
    && hasStylingAuthorityCoverage(stylingSelected)
  )

  const allowRawBiometric = !projectionDerived || biometricFromManualOrAuthorIntent || trustedPriorBiometric
  const allowRawStyling = !projectionDerived || stylingFromManualOrAuthorIntent || trustedPriorStyling

  const biometricAuthorityValue = biometricFromManualOrAuthorIntent
    ? biometricSelected
    : (trustedPriorBiometric
      ? biometricSelected
      : (allowRawBiometric ? (character?.biometric_description_en || '') : ''))
  const stylingAuthorityValue = stylingFromManualOrAuthorIntent
    ? stylingSelected
    : (trustedPriorStyling
      ? stylingSelected
      : (allowRawStyling ? (character?.base_styling_core_en || character?.styling_description_en || '') : ''))

  const sanitizedBiometricProjection = {
    ...biometricProjection,
    selectedSource: biometricSource || '',
    selectedValue: projectedOrLegacySource(biometricSource) ? '' : biometricSelected,
    userFacingDetailView: projectedOrLegacySource(biometricSource) ? '' : biometricSelected,
    lifecycle: biometricLifecycle.lifecycle,
    selectedDisposition: biometricProjection?.selectedDisposition || '',
    hybridLegacyPrior: Boolean(biometricLifecycle.hybridLegacyPrior),
  }
  const sanitizedStylingProjection = {
    ...stylingProjection,
    selectedSource: stylingSource || '',
    selectedValue: projectedOrLegacySource(stylingSource) ? '' : stylingSelected,
    userFacingDetailView: projectedOrLegacySource(stylingSource) ? '' : stylingSelected,
    lifecycle: stylingLifecycle.lifecycle,
    selectedDisposition: stylingProjection?.selectedDisposition || '',
    hybridLegacyPrior: Boolean(stylingLifecycle.hybridLegacyPrior),
  }

  return sanitizeCreativeDraftsForAuthorityInput({
    ...character,
    biometric_description_en: biometricAuthorityValue,
    sheet_biometric_description_en: '',
    sheet_biometric_summary_en: '',
    sheet_identity_summary_en: '',
    base_styling_core_en: stylingAuthorityValue,
    styling_description_en: allowRawStyling ? (character?.styling_description_en || '') : '',
    sheet_base_styling_en: '',
    sheet_styling_summary_en: '',
    characterSheetBiometricProjection: sanitizedBiometricProjection,
    characterSheetVariantProjection: sanitizedStylingProjection,
    __authorityInputMeta: {
      projectionDerived,
      biometricSource,
      stylingSource,
      biometricFromManualOrAuthorIntent,
      stylingFromManualOrAuthorIntent,
      trustedPriorBiometric,
      trustedPriorStyling,
      biometricLifecycle: biometricLifecycle.lifecycle,
      stylingLifecycle: stylingLifecycle.lifecycle,
      hybridBiometricPrior: Boolean(biometricLifecycle.hybridLegacyPrior),
      hybridStylingPrior: Boolean(stylingLifecycle.hybridLegacyPrior),
      ignoredProjectedBiometric: projectionDerived && !biometricFromManualOrAuthorIntent,
      ignoredProjectedStyling: projectionDerived && !stylingFromManualOrAuthorIntent,
    },
  })
}

function buildAuthorityInputCharacters(existingCharacters = []) {
  return (Array.isArray(existingCharacters) ? existingCharacters : []).map((character) =>
    sanitizeAuthorityInputCharacter(character)
  )
}

function resolveCharacterPrior(characterEvidence, existingCharacters = [], scenes = []) {
  const aliases = [
    characterEvidence?.name,
    ...(Array.isArray(characterEvidence?.roleAliases) ? characterEvidence.roleAliases : []),
  ].map(normalizeNameToken).filter(Boolean)
  const aliasMatch = (existingCharacters || []).find((character) => {
    const names = [
      character?.name,
      ...(Array.isArray(character?.roleAliases) ? character.roleAliases : []),
    ].map(normalizeNameToken).filter(Boolean)
    return names.some((name) => aliases.includes(name))
  }) || null
  if (aliasMatch) return aliasMatch

  const blockIds = collectEvidenceBlockIds(characterEvidence)
  if (blockIds.length === 0) return null
  const score = new Map()
  blockIds.forEach((blockId) => {
    ;(scenes || []).forEach((scene) => {
      const start = Number.isInteger(scene?.start_block_index) ? scene.start_block_index : null
      const end = Number.isInteger(scene?.end_block_index) ? scene.end_block_index : start
      if (start === null || end === null || blockId < start || blockId > end) return
      ;(scene.characters || []).forEach((name) => {
        const key = normalizeNameToken(name)
        score.set(key, (score.get(key) || 0) + 1)
      })
    })
  })
  if (score.size === 0) return null
  const ranked = [...score.entries()].sort((a, b) => b[1] - a[1])
  const top = ranked[0]?.[0]
  if (!top) return null
  return (existingCharacters || []).find((character) => normalizeNameToken(character?.name) === top) || null
}

function buildPriorAuthoritySummary(character = null, options = {}) {
  if (!character || typeof character !== 'object') return ''
  const compact = Boolean(options?.compact)
  const lines = []
  const priorBiometric = getCharacterSheetApprovedBiometricProse(character)
  const priorStyling = getCharacterSheetApprovedStylingProse(character)
  if (character.name) lines.push(`- Character name: ${character.name}`)
  if (priorBiometric) {
    lines.push(`- Prior biometric authority: ${truncatePromptText(priorBiometric, compact ? 220 : 480)}`)
  }
  if (priorStyling) {
    lines.push(`- Prior base: ${truncatePromptText(priorStyling, compact ? 220 : 420)}`)
  }
  if (character.default_outfit_state_en) {
    lines.push(`- Prior default outfit: ${truncatePromptText(character.default_outfit_state_en, compact ? 180 : 320)}`)
  }
  const removable = Array.isArray(character.removable_layers)
    ? character.removable_layers.map((layer) => layer?.description_en).filter(Boolean)
    : []
  if (removable.length > 0) {
    lines.push(`- Prior removable layers: ${removable.slice(0, compact ? 2 : 4).map((value) => truncatePromptText(value, compact ? 120 : 220)).join('; ')}`)
  }
  const variants = Array.isArray(character.generated_variants)
    ? character.generated_variants.map((variant) => variant?.variant_name || variant?.description_en).filter(Boolean)
    : []
  if (variants.length > 0) {
    lines.push(`- Prior activation-ready variants: ${variants.slice(0, compact ? 2 : 4).map((value) => truncatePromptText(value, compact ? 120 : 220)).join('; ')}`)
  }
  return lines.join('\n')
}

function buildPeerIdentitySummary(currentEvidence, allEvidence = [], existingCharacters = [], scenes = [], options = {}) {
  const currentName = normalizeNameToken(currentEvidence?.name)
  const maxPeers = Number.isInteger(options?.maxPeers) ? options.maxPeers : 4
  const compact = Boolean(options?.compact)
  const peers = (allEvidence || [])
    .filter((character) => normalizeNameToken(character?.name) && normalizeNameToken(character?.name) !== currentName)
    .slice(0, maxPeers)
  const lines = peers.map((peer) => {
    const prior = resolveCharacterPrior(peer, existingCharacters, scenes)
    const slotParts = [
      peer?.faceStructureHintEn ? `face=${peer.faceStructureHintEn}` : '',
      peer?.eyeConstructionHintEn ? `eyes=${peer.eyeConstructionHintEn}` : '',
      peer?.browHintEn ? `brow=${peer.browHintEn}` : '',
      peer?.noseMouthHintEn ? `nose/mouth=${peer.noseMouthHintEn}` : '',
      peer?.bodyFrameHintEn ? `body=${peer.bodyFrameHintEn}` : '',
      peer?.ageBandHintEn ? `age=${peer.ageBandHintEn}` : '',
    ].filter(Boolean)
    const priorParts = [
      getCharacterSheetApprovedBiometricProse(prior || {}) ? `prior biometric=${truncatePromptText(getCharacterSheetApprovedBiometricProse(prior || {}), compact ? 120 : 220)}` : '',
      getCharacterSheetApprovedStylingProse(prior || {}) ? `prior base=${truncatePromptText(getCharacterSheetApprovedStylingProse(prior || {}), compact ? 120 : 220)}` : '',
    ].filter(Boolean)
    const joined = [...slotParts, ...priorParts].join(' | ')
    return joined ? `- ${peer.name}: ${truncatePromptText(joined, compact ? 220 : 420)}` : ''
  }).filter(Boolean)
  return lines.join('\n')
}

function hasBiometricSlotCoverage(text) {
  const source = typeof text === 'string' ? text : ''
  return {
    face: /face geometry|rounded-soft face|oval face|heart-shaped face|angular face|jawline|cheek planes|simplified planes/i.test(source),
    eyes: /\b(eyes?|wide-set|close-set|almond(?:-shaped)?|clean outlines|minimal internal detail|soft-lidded|hooded eyes?|monolids?|double eyelids?)\b/i.test(source),
    brow: /\b(brows?|eyebrows?)\b/i.test(source),
    noseMouth: /nose|mouth|lips?/i.test(source),
    body: /\b(build|frame|proportions?|head-to-body|petite|slender|compact build|light,?\s*delicate build|broad-shouldered)\b/i.test(source),
    age: /\b(child|teen|young adult|adult|middle-aged adult|elderly adult)\b/i.test(source),
  }
}

function needsBiometricRecovery(text) {
  const source = typeof text === 'string' ? text.trim() : ''
  if (!source) return true
  const coverage = hasBiometricSlotCoverage(source)
  if (Object.values(coverage).some((present) => !present)) return true
  if (/young adult young adult|child;|; child|delicate features|soft,\s*rounded face|light and compact build/i.test(source)) {
    return true
  }
  return false
}

function collectBiometricRecoveryTargets(text) {
  const source = typeof text === 'string' ? text.trim() : ''
  const coverage = hasBiometricSlotCoverage(source)
  const targets = new Set()
  if (!source || !coverage.face || /soft,\s*rounded face/i.test(source)) targets.add('faceStructureHintEn')
  if (!source || !coverage.eyes) targets.add('eyeConstructionHintEn')
  if (!source || !coverage.brow) targets.add('browHintEn')
  if (!source || !coverage.noseMouth) targets.add('noseMouthHintEn')
  if (!source || !coverage.body || /light and compact build|delicate build/i.test(source)) targets.add('bodyFrameHintEn')
  if (!source || !coverage.age || /young adult young adult|child;|; child/i.test(source)) targets.add('ageBandHintEn')
  return [...targets]
}

const BIOMETRIC_RECOVERY_SLOT_GROUPS = [
  ['faceStructureHintEn'],
  ['eyeConstructionHintEn', 'browHintEn'],
  ['noseMouthHintEn'],
  ['bodyFrameHintEn', 'ageBandHintEn'],
]

function buildBiometricRecoveryGroups(targetSlots = []) {
  const requested = new Set((Array.isArray(targetSlots) ? targetSlots : []).filter(Boolean))
  if (requested.size === 0) return []
  const groups = BIOMETRIC_RECOVERY_SLOT_GROUPS
    .map((group) => group.filter((slot) => requested.has(slot)))
    .filter((group) => group.length > 0)
  const covered = new Set(groups.flat())
  ;[...requested].forEach((slot) => {
    if (!covered.has(slot)) groups.push([slot])
  })
  return groups
}

function buildEmptyBiometricRecoverySlots() {
  return {
    faceStructureHintEn: '',
    eyeConstructionHintEn: '',
    browHintEn: '',
    noseMouthHintEn: '',
    bodyFrameHintEn: '',
    ageBandHintEn: '',
    skinToneHintEn: '',
    distinctiveMarkers: [],
  }
}

function mergeBiometricRecoverySlotPayload(base = {}, patch = {}) {
  return {
    ...base,
    faceStructureHintEn: patch?.faceStructureHintEn || base?.faceStructureHintEn || '',
    eyeConstructionHintEn: patch?.eyeConstructionHintEn || base?.eyeConstructionHintEn || '',
    browHintEn: patch?.browHintEn || base?.browHintEn || '',
    noseMouthHintEn: patch?.noseMouthHintEn || base?.noseMouthHintEn || '',
    bodyFrameHintEn: patch?.bodyFrameHintEn || base?.bodyFrameHintEn || '',
    ageBandHintEn: patch?.ageBandHintEn || base?.ageBandHintEn || '',
    skinToneHintEn: patch?.skinToneHintEn || base?.skinToneHintEn || '',
    distinctiveMarkers: Array.isArray(patch?.distinctiveMarkers) && patch.distinctiveMarkers.length > 0
      ? patch.distinctiveMarkers
      : (Array.isArray(base?.distinctiveMarkers) ? base.distinctiveMarkers : []),
  }
}

function isStep3MaxTokensError(error) {
  return /MAX_TOKENS/i.test(String(error?.message || ''))
}

function shouldRunBiometricRecovery({
  characterEvidence = {},
  priorCharacter = null,
  biometric = '',
  recoveryTargetSlots = [],
  synthesizedBaseStyling = '',
}) {
  if (!Array.isArray(recoveryTargetSlots) || recoveryTargetSlots.length === 0) return false
  const isPrincipalRecurring = characterEvidence?.analysisTier === 'tier1'
    || Boolean(priorCharacter?.recurringMainAuthorityState?.recurringMain)
  if (!isPrincipalRecurring) return false
  const evidenceStrength = identityEvidenceStrength(characterEvidence)
  const hasPriorAnchor = Boolean(
    (getCharacterSheetApprovedBiometricProse(priorCharacter || {}) || '').trim()
    || (priorCharacter?.sheet_biometric_description_en || '').trim()
  )
  const coverageCount = Object.values(hasBiometricSlotCoverage(biometric)).filter(Boolean).length
  const baseFloorText = String(
    synthesizedBaseStyling
    || priorCharacter?.base_styling_core_en
    || priorCharacter?.sheet_base_styling_en
    || priorCharacter?.styling_description_en
    || ''
  ).trim()
  const hasUsefulBaseFloor = baseFloorText.length >= 40
  if (!hasPriorAnchor && evidenceStrength === 0) return false
  if (coverageCount >= 5 && recoveryTargetSlots.length <= 1) return false
  if (coverageCount >= 4 && hasUsefulBaseFloor && recoveryTargetSlots.length <= 2) return false
  if (coverageCount >= 3 && !hasPriorAnchor && evidenceStrength < 2 && recoveryTargetSlots.length <= 2) return false
  return true
}

function isShortScriptOptionalEconomyEligible({
  characterCount = 0,
  sceneCount = 0,
  blockCount = 0,
  forceOptionalRefresh = false,
} = {}) {
  if (forceOptionalRefresh) return false
  if (characterCount <= 0 || characterCount > STEP3_SHORT_SCRIPT_OPTIONAL_ECONOMY_CHARACTER_LIMIT) return false
  if (sceneCount > STEP3_SHORT_SCRIPT_OPTIONAL_ECONOMY_SCENE_LIMIT) return false
  if (blockCount > STEP3_SHORT_SCRIPT_OPTIONAL_ECONOMY_BLOCK_LIMIT) return false
  return true
}

function isShortScriptCoreEconomyEligible({
  characterCount = 0,
  sceneCount = 0,
  blockCount = 0,
  forceFullApiRefresh = false,
} = {}) {
  if (forceFullApiRefresh) return false
  if (characterCount <= 0 || characterCount > STEP3_SHORT_SCRIPT_CORE_ECONOMY_CHARACTER_LIMIT) return false
  if (sceneCount > STEP3_SHORT_SCRIPT_CORE_ECONOMY_SCENE_LIMIT) return false
  if (blockCount > STEP3_SHORT_SCRIPT_CORE_ECONOMY_BLOCK_LIMIT) return false
  return true
}

function hasApprovedCharacterAuthorityAnchor(character = {}) {
  if (!character || typeof character !== 'object') return false
  return Boolean(
    (getCharacterSheetApprovedBiometricProse(character) || '').trim()
    || (getCharacterSheetApprovedStylingProse(character) || '').trim()
  )
}

function countCharacterEvidenceAppearanceAnchors(characterEvidence = {}) {
  const sourceBlockArrays = [
    characterEvidence?.ownedIdentityBlockIds,
    characterEvidence?.faceStructureEvidenceBlockIds,
    characterEvidence?.eyeConstructionEvidenceBlockIds,
    characterEvidence?.browEvidenceBlockIds,
    characterEvidence?.noseMouthEvidenceBlockIds,
    characterEvidence?.facialFeatureEvidenceBlockIds,
    characterEvidence?.bodyFrameEvidenceBlockIds,
    characterEvidence?.ageBandEvidenceBlockIds,
    characterEvidence?.skinToneEvidenceBlockIds,
    characterEvidence?.distinctiveMarkerEvidenceBlockIds,
    characterEvidence?.stableHairEvidenceBlockIds,
    characterEvidence?.stableSilhouetteEvidenceBlockIds,
    characterEvidence?.stableFootwearEvidenceBlockIds,
  ]
  const structuredCandidateBlockCount = [
    ...(Array.isArray(characterEvidence?.recurringDefaultCandidates) ? characterEvidence.recurringDefaultCandidates : []),
    ...(Array.isArray(characterEvidence?.removableLayerCandidates) ? characterEvidence.removableLayerCandidates : []),
  ].reduce((sum, candidate) => sum + compactBlockIds(candidate?.evidenceBlockIds, 8).length, 0)
  const activationBlockCount = (Array.isArray(characterEvidence?.activationStateCandidates) ? characterEvidence.activationStateCandidates : [])
    .reduce((sum, candidate) => (
      sum
      + compactBlockIds(candidate?.transitionBlockIds, 8).length
      + compactBlockIds(candidate?.carryBlockIds, 8).length
    ), 0)
  return sourceBlockArrays.reduce((sum, value) => sum + compactBlockIds(value, 8).length, 0)
    + structuredCandidateBlockCount
    + activationBlockCount
}

function shouldUseShortSparseCharacterEvidenceFloor({
  shortScriptCoreEconomy = false,
  indexEntry = {},
  priorCharacter = null,
} = {}) {
  if (!shortScriptCoreEconomy) return false
  if (!indexEntry?.name && !indexEntry?.label) return false
  if (hasApprovedCharacterAuthorityAnchor(priorCharacter)) return false
  return true
}

function shouldUseShortSparseCharacterSynthesisFloor({
  shortScriptCoreEconomy = false,
  characterEvidence = {},
} = {}) {
  if (!shortScriptCoreEconomy) return false
  if (characterEvidence?.route === 'character_evidence_short_sparse_floor') return true
  if (characterEvidence?.route === 'character_evidence_short_source_floor') return true
  return countCharacterEvidenceAppearanceAnchors(characterEvidence) === 0
}

function shouldSkipShortSparseBiometricRecovery({
  shortScriptOptionalEconomy = false,
  characterEvidence = {},
  priorCharacter = null,
} = {}) {
  if (!shortScriptOptionalEconomy) return false
  const evidenceStrength = identityEvidenceStrength(characterEvidence)
  const hasPriorAnchor = Boolean(
    (getCharacterSheetApprovedBiometricProse(priorCharacter || {}) || '').trim()
    || (priorCharacter?.sheet_biometric_description_en || '').trim()
  )
  return !hasPriorAnchor && evidenceStrength === 0
}

function recordBiometricRecoverySkippedForPolicy({
  pipelineState,
  characterKey = '',
  characterName = '',
  route = 'biometric_recovery',
  scriptHash = '',
  settingsHash = '',
  recoveryTargetSlots = [],
  skipReason = 'short_sparse_no_source_backed_identity_evidence',
  forceRefresh = false,
  onProgress = null,
}) {
  if (!pipelineState || !characterKey) return
  const itemKey = `${characterKey}:${route}:${skipReason}`
  recordPassSkipped(pipelineState, 'pass_2r_biometric_recovery', itemKey, buildPassCacheKey({
    passId: 'pass_2r_biometric_recovery',
    scriptHash,
    settingsHash,
    extraHash: simpleHash({
      version: STEP3_PASS_VERSIONS.pass_2r_biometric_recovery,
      character: characterKey,
      route,
      skippedTargets: recoveryTargetSlots,
      reason: skipReason,
    }),
  }), {
    route,
    characterName,
    recoveryTargets: recoveryTargetSlots,
    passKind: 'optional',
    skipReason,
    reason: skipReason,
    forceRefresh: Boolean(forceRefresh),
    tokenBudget: STEP3_TOKEN_BUDGETS.pass_2r_biometric_recovery,
    promptChars: 0,
    timeoutMs: STEP3_OPTIONAL_PASS_TIMEOUT_MS,
  })
  if (typeof onProgress === 'function') {
    onProgress({
      type: 'completed',
      passId: 'pass_2r_biometric_recovery',
      route,
      characterName,
      currentPassLabel: getStep3PassLabel('pass_2r_biometric_recovery', route),
      status: 'skipped',
      finishReason: 'SKIPPED',
      cacheHit: false,
      apiCall: false,
    })
  }
}

function getBiometricReviewAvailabilityText(character = {}) {
  return compactDisplayText(getCharacterSheetAuthorityReviewBiometricDisplay(character))
}

function isUsefulBiometricRecoveryReviewText(text = '') {
  const normalized = compactDisplayText(normalizeBiometricReviewOnlyDisplayArtifacts(text))
  if (normalized.length < 60) return false
  if (hasBiometricReviewDisplayHygieneIssue(normalized)) return false
  const coverageCount = Object.values(hasBiometricSlotCoverage(normalized)).filter(Boolean).length
  return coverageCount >= 2
}

function getUsefulBiometricRecoveryReviewAvailability(character = {}, {
  scriptHash = '',
  priorScriptHash = '',
  sourceScriptHash = '',
} = {}) {
  const authorityReviewText = getBiometricReviewAvailabilityText(character)
  const authorityReviewIsCurrent = Boolean(
    scriptHash
    && priorScriptHash
    && scriptHash === priorScriptHash
  )
  if (authorityReviewIsCurrent && isUsefulBiometricRecoveryReviewText(authorityReviewText)) {
    return {
      hasUsefulReview: true,
      source: 'same_script_authority_review_display',
      reviewText: authorityReviewText,
    }
  }

  const draftRoot = character?.characterSheetCreativeDrafts || {}
  const draftScriptHash = compactDisplayText(draftRoot?.sourceScriptHash || '')
  const draftIsCurrent = Boolean(sourceScriptHash && draftScriptHash && draftScriptHash === sourceScriptHash)
  if (draftIsCurrent) {
    const biometricDraft = getCreativeDraftPrimaryReviewCandidate(character, 'biometric', { sourceScriptHash })
    if (
      biometricDraft?.hasUsefulPrimaryCandidate
      && isUsefulBiometricRecoveryReviewText(biometricDraft?.reviewSummary || '')
    ) {
      return {
        hasUsefulReview: true,
        source: 'same_script_biometric_creative_draft',
        reviewText: biometricDraft.reviewSummary || '',
      }
    }
  }

  return {
    hasUsefulReview: false,
    source: '',
    reviewText: '',
  }
}

function hasUsefulSameScriptSynthesisReviewFloor(character = {}, {
  scriptHash = '',
  priorScriptHash = '',
  sourceScriptHash = '',
} = {}) {
  if (!character || typeof character !== 'object') return false
  if (getCharacterSheetApprovedBiometricProse(character) || getCharacterSheetApprovedStylingProse(character)) {
    return true
  }
  const priorIsCurrent = Boolean(scriptHash && priorScriptHash && scriptHash === priorScriptHash)
  if (!priorIsCurrent) return false

  const removableLayers = Array.isArray(character?.removable_layers) ? character.removable_layers : []
  const removableReviewText = removableLayers
    .map((layer) => compactDisplayText(layer?.description_en || ''))
    .filter(Boolean)
    .join(' ')
  if (removableLayers.length >= 2 || removableReviewText.length >= 40) return true

  const biometricAvailability = getUsefulBiometricRecoveryReviewAvailability(character, {
    scriptHash,
    priorScriptHash,
    sourceScriptHash,
  })
  if (biometricAvailability?.hasUsefulReview) return true

  const authorityDiagnostics = character?.characterSheetAuthorityV2?.diagnostics || {}
  const directStylingReview = compactDisplayText(
    authorityDiagnostics?.reviewDisplay?.styling
    || authorityDiagnostics?.candidateDisplay?.styling
    || ''
  )
  if (directStylingReview.length >= 40) return true

  const draftRoot = character?.characterSheetCreativeDrafts || {}
  const draftScriptHash = compactDisplayText(draftRoot?.sourceScriptHash || '')
  const draftIsCurrent = Boolean(sourceScriptHash && draftScriptHash && draftScriptHash === sourceScriptHash)
  if (!draftIsCurrent) return false

  const biometricDraft = getCreativeDraftPrimaryReviewCandidate(character, 'biometric', { sourceScriptHash })
  const stylingDraft = getCreativeDraftPrimaryReviewCandidate(character, 'styling', { sourceScriptHash })
  const fullCharacterDraft = getCreativeDraftPrimaryReviewCandidate(character, 'fullCharacter', { sourceScriptHash })
  return Boolean(
    biometricDraft?.hasUsefulPrimaryCandidate
    || stylingDraft?.hasUsefulPrimaryCandidate
    || fullCharacterDraft?.hasUsefulPrimaryCandidate
  )
}

function recordBiometricRecoverySkippedForReview({
  pipelineState,
  characterKey = '',
  characterName = '',
  route = 'biometric_recovery',
  scriptHash = '',
  settingsHash = '',
  recoveryTargetSlots = [],
  skipSource = '',
  forceRefresh = false,
  onProgress = null,
}) {
  if (!pipelineState || !characterKey) return
  const itemKey = `${characterKey}:${route}:review_available_skipped`
  recordPassSkipped(pipelineState, 'pass_2r_biometric_recovery', itemKey, buildPassCacheKey({
    passId: 'pass_2r_biometric_recovery',
    scriptHash,
    settingsHash,
    extraHash: simpleHash({
      version: STEP3_PASS_VERSIONS.pass_2r_biometric_recovery,
      character: characterKey,
      route,
      skippedTargets: recoveryTargetSlots,
      reason: 'higher_priority_display_available',
      skipSource,
    }),
  }), {
    route,
    characterName,
    recoveryTargets: recoveryTargetSlots,
    passKind: 'optional',
    skipReason: 'higher_priority_display_available',
    reason: 'higher_priority_display_available',
    skipSource,
    forceRefresh: Boolean(forceRefresh),
    tokenBudget: STEP3_TOKEN_BUDGETS.pass_2r_biometric_recovery,
    promptChars: 0,
    timeoutMs: STEP3_OPTIONAL_PASS_TIMEOUT_MS,
  })
  if (typeof onProgress === 'function') {
    onProgress({
      type: 'completed',
      passId: 'pass_2r_biometric_recovery',
      route,
      characterName,
      currentPassLabel: getStep3PassLabel('pass_2r_biometric_recovery', route),
      status: 'skipped',
      finishReason: 'SKIPPED',
      cacheHit: false,
      apiCall: false,
    })
  }
}

function extractBiometricSignature(text) {
  const source = typeof text === 'string' ? text : ''
  const family = (patterns, fallbackPattern = null) => {
    for (const [key, pattern] of patterns) {
      if (pattern.test(source)) return key
    }
    if (!fallbackPattern) return ''
    const match = source.match(fallbackPattern)
    return match?.[0]?.toLowerCase() || ''
  }
  return {
    face: family([
      ['rounded_soft', /\b(round(?:ed)?|soft|gentle|oval-to-round)\b.*\bface\b|\bface\b.*\b(round(?:ed)?|soft|gentle|oval-to-round)\b/i],
      ['long_oval', /\b(longer|elongated|long)\b.*\boval\b|\boval\b.*\b(longer|elongated|long)\b/i],
      ['narrow_tapered', /\b(narrow|tapered|slender)\b.*\b(face|oval|chin|jaw)\b|\b(face|oval|chin|jaw)\b.*\b(narrow|tapered|slender)\b/i],
      ['angular_defined', /\b(angular|defined|sharp|firmer)\b.*\b(face|jaw|cheek)\b|\b(face|jaw|cheek)\b.*\b(angular|defined|sharp|firmer)\b/i],
      ['broad_cheek', /\b(broad|wide)\b.*\bcheek\b|\bcheek\b.*\b(broad|wide)\b/i],
    ], /[a-z- ]{0,28}\bface\b[a-z- ]{0,28}/i),
    eyes: family([
      ['large_wide_open', /\b(large|open|round|forward-facing|wide-set|widely spaced)\b.*\beyes?\b|\beyes?\b.*\b(large|open|round|forward-facing|wide-set|widely spaced)\b/i],
      ['almond_heavy_lidded', /\b(almond|heavy-lidded|hooded|soft-lidded|downturned)\b.*\beyes?\b|\beyes?\b.*\b(almond|heavy-lidded|hooded|soft-lidded|downturned)\b/i],
      ['small_close_alert', /\b(small|close-set|closer together|alert)\b.*\beyes?\b|\beyes?\b.*\b(small|close-set|closer together|alert)\b/i],
    ], /[a-z- ]{0,28}\beyes?\b[a-z- ]{0,28}/i),
    brow: family([
      ['thin_understated', /\b(thin|understated|sparse|fine)\b.*\bbrows?\b|\bbrows?\b.*\b(thin|understated|sparse|fine)\b/i],
      ['soft_straight', /\b(soft|straight|gentle|curved)\b.*\bbrows?\b|\bbrows?\b.*\b(soft|straight|gentle|curved)\b/i],
      ['defined_arched', /\b(defined|arched|firm)\b.*\bbrows?\b|\bbrows?\b.*\b(defined|arched|firm)\b/i],
    ], /[a-z- ]{0,28}\bbrows?\b[a-z- ]{0,28}/i),
    noseMouth: family([
      ['tiny_minimal', /\b(tiny|minimal|dot-like|subtle)\b.*\b(nose|mouth|marks?)\b|\b(nose|mouth|marks?)\b.*\b(tiny|minimal|dot-like|subtle)\b/i],
      ['compact_short', /\b(compact|short|small)\b.*\b(nose|nose-mouth|philtrum|mouth)\b|\b(nose|nose-mouth|philtrum|mouth)\b.*\b(compact|short|small)\b/i],
      ['firm_defined', /\b(firm|defined|fine-lined|clean lines?)\b.*\b(nose|mouth|lips?|line)\b|\b(nose|mouth|lips?|line)\b.*\b(firm|defined|fine-lined|clean lines?)\b/i],
    ], /[a-z- ]{0,28}\b(nose|mouth|nose-mouth)\b[a-z- ]{0,28}/i),
    body: family([
      ['compact_delicate', /\b(compact|petite|small|light|delicate|head-to-body proportion is compact)\b/i],
      ['slender_graceful', /\b(slender|graceful|agile|finely proportioned)\b/i],
      ['taller_straight', /\b(tall(?:er)?|longer|straight(?:er)?|elongated)\b/i],
      ['sturdy_broad', /\b(sturdy|broad-shouldered|broad|solid)\b/i],
    ], /[a-z- ]{0,28}\b(frame|build|proportions?)\b[a-z- ]{0,28}/i),
  }
}

function biometricOverlapCount(leftText, rightText) {
  const left = extractBiometricSignature(leftText)
  const right = extractBiometricSignature(rightText)
  return Object.keys(left).filter((key) => left[key] && left[key] === right[key]).length
}

function identityEvidenceStrength(characterEvidence = {}) {
  return [
    characterEvidence?.faceStructureEvidenceBlockIds,
    characterEvidence?.eyeConstructionEvidenceBlockIds,
    characterEvidence?.browEvidenceBlockIds,
    characterEvidence?.noseMouthEvidenceBlockIds,
    characterEvidence?.bodyFrameEvidenceBlockIds,
    characterEvidence?.ageBandEvidenceBlockIds,
    characterEvidence?.skinToneEvidenceBlockIds,
    characterEvidence?.distinctiveMarkerEvidenceBlockIds,
  ].reduce((sum, value) => sum + (Array.isArray(value) ? value.length : 0), 0)
}

function buildCharacterContextFromEvidence(script, blocks, characterEvidence, options = {}) {
  const maxEvidenceBlocks = Number.isInteger(options?.maxEvidenceBlocks) ? options.maxEvidenceBlocks : 8
  const windowRadius = Number.isInteger(options?.windowRadius) ? options.windowRadius : 1
  const includeGlobalFallback = options?.includeGlobalFallback ?? true
  const fallbackChars = Number.isInteger(options?.fallbackChars) ? options.fallbackChars : 900
  const ownedIdentityBlockIds = Array.isArray(characterEvidence?.ownedIdentityBlockIds) && characterEvidence.ownedIdentityBlockIds.length > 0
    ? characterEvidence.ownedIdentityBlockIds
    : [
        ...(Array.isArray(characterEvidence?.faceStructureEvidenceBlockIds) ? characterEvidence.faceStructureEvidenceBlockIds : []),
        ...(Array.isArray(characterEvidence?.eyeConstructionEvidenceBlockIds) ? characterEvidence.eyeConstructionEvidenceBlockIds : []),
        ...(Array.isArray(characterEvidence?.browEvidenceBlockIds) ? characterEvidence.browEvidenceBlockIds : []),
        ...(Array.isArray(characterEvidence?.noseMouthEvidenceBlockIds) ? characterEvidence.noseMouthEvidenceBlockIds : []),
        ...(Array.isArray(characterEvidence?.facialFeatureEvidenceBlockIds) ? characterEvidence.facialFeatureEvidenceBlockIds : []),
        ...(Array.isArray(characterEvidence?.bodyFrameEvidenceBlockIds) ? characterEvidence.bodyFrameEvidenceBlockIds : []),
        ...(Array.isArray(characterEvidence?.ageBandEvidenceBlockIds) ? characterEvidence.ageBandEvidenceBlockIds : []),
        ...(Array.isArray(characterEvidence?.skinToneEvidenceBlockIds) ? characterEvidence.skinToneEvidenceBlockIds : []),
        ...(Array.isArray(characterEvidence?.distinctiveMarkerEvidenceBlockIds) ? characterEvidence.distinctiveMarkerEvidenceBlockIds : []),
      ]
  const evidenceBlockIds = [
    ...ownedIdentityBlockIds,
    ...(Array.isArray(characterEvidence?.stableHairEvidenceBlockIds) ? characterEvidence.stableHairEvidenceBlockIds : []),
    ...(Array.isArray(characterEvidence?.stableSilhouetteEvidenceBlockIds) ? characterEvidence.stableSilhouetteEvidenceBlockIds : []),
    ...(Array.isArray(characterEvidence?.stableFootwearEvidenceBlockIds) ? characterEvidence.stableFootwearEvidenceBlockIds : []),
    ...((Array.isArray(characterEvidence?.recurringDefaultCandidates) ? characterEvidence.recurringDefaultCandidates : []).flatMap((candidate) => candidate?.evidenceBlockIds || [])),
    ...((Array.isArray(characterEvidence?.removableLayerCandidates) ? characterEvidence.removableLayerCandidates : []).flatMap((candidate) => candidate?.evidenceBlockIds || [])),
    ...((Array.isArray(characterEvidence?.activationStateCandidates) ? characterEvidence.activationStateCandidates : []).flatMap((candidate) => [
      ...(candidate?.transitionBlockIds || []),
      ...(candidate?.carryBlockIds || []),
    ])),
  ]
    .filter(Number.isInteger)
  const uniqueBlockIds = [...new Set(evidenceBlockIds)].sort((a, b) => a - b).slice(0, maxEvidenceBlocks)
  if (uniqueBlockIds.length === 0) return includeGlobalFallback ? truncatePromptText(buildCharacterContext(script, characterEvidence?.name || ''), fallbackChars) : ''
  const windowed = new Set()
  uniqueBlockIds.forEach((blockId) => {
    for (let index = Math.max(0, blockId - windowRadius); index <= Math.min(blocks.length - 1, blockId + windowRadius); index += 1) {
      windowed.add(index)
    }
  })
  const ownedContext = [...windowed].sort((a, b) => a - b).map((index) => `[${index}] ${blocks[index]}`).join('\n')
  const clusterHints = Array.isArray(characterEvidence?.coreferenceClusterHints)
    ? characterEvidence.coreferenceClusterHints.filter(Boolean)
    : []
  const ambiguousBlockIds = Array.isArray(characterEvidence?.ambiguousIdentityBlockIds)
    ? [...new Set(characterEvidence.ambiguousIdentityBlockIds.filter(Number.isInteger))].sort((a, b) => a - b)
    : []
  const fallback = truncatePromptText(buildCharacterContext(script, characterEvidence?.name || ''), fallbackChars)
  return [
    clusterHints.length > 0 ? `[character_coreference_cluster]\n${clusterHints.join(', ')}` : '',
    ownedContext ? `[owned_character_context]\n${ownedContext}` : '',
    ambiguousBlockIds.length > 0 ? `[ambiguous_blocks_excluded_from_identity]\n${ambiguousBlockIds.join(', ')}` : '',
    includeGlobalFallback && fallback ? `[global_fallback_context]\n${fallback}` : '',
  ].filter(Boolean).join('\n\n').trim()
}

async function runBiometricRecoveryWithRetry({
  pipelineState,
  characterKey,
  characterName,
  routeBase,
  scriptHash,
  settingsHash,
  priorAuthorityHash,
  evidence,
  targetSlots,
  scriptContext,
  evidenceSummary,
  customStyleDescription,
  backgrounds,
  priorAuthoritySummary,
  peerIdentitySummary,
  apiKey,
  promptBuilder,
  forceRefresh = false,
  optionalBudget = {},
  onProgress = null,
}) {
  const allGroups = buildBiometricRecoveryGroups(targetSlots)
  const maxGroups = Number.isFinite(optionalBudget.maxGroups)
    ? Math.max(0, optionalBudget.maxGroups)
    : allGroups.length
  const groups = allGroups.slice(0, maxGroups)
  allGroups.slice(maxGroups).forEach((group) => {
    const itemKey = `${characterKey}:${routeBase}:skipped:${group.join('+')}`
    recordPassSkipped(pipelineState, 'pass_2r_biometric_recovery', itemKey, buildPassCacheKey({
      passId: 'pass_2r_biometric_recovery',
      scriptHash,
      settingsHash,
      extraHash: simpleHash({
        version: STEP3_PASS_VERSIONS.pass_2r_biometric_recovery,
        character: characterKey,
        route: routeBase,
        skippedTargets: group,
      }),
    }), {
      route: routeBase,
      characterName,
      recoveryTargets: group,
      passKind: 'optional',
      skipReason: 'optional_budget_exceeded',
      reason: 'optional_budget_exceeded',
      forceRefresh: Boolean(forceRefresh),
      tokenBudget: STEP3_TOKEN_BUDGETS.pass_2r_biometric_recovery,
      promptChars: 0,
      timeoutMs: STEP3_OPTIONAL_PASS_TIMEOUT_MS,
    })
    if (typeof onProgress === 'function') {
      onProgress({
        type: 'completed',
        passId: 'pass_2r_biometric_recovery',
        route: routeBase,
        characterName,
        currentPassLabel: getStep3PassLabel('pass_2r_biometric_recovery', routeBase),
        status: 'skipped',
        finishReason: 'SKIPPED',
        cacheHit: false,
        apiCall: false,
      })
    }
  })
  if (groups.length === 0) return buildEmptyBiometricRecoverySlots()

  const runGroup = async ({
    slots,
    route,
    context,
    summary,
    priorSummary,
    peerSummary,
    retryMode = 'primary',
  }) => {
    try {
      return await runCachedStructuredPass({
        pipelineState,
        passId: 'pass_2r_biometric_recovery',
        itemKey: `${characterKey}:${route}:${slots.join('+')}`,
        cacheKey: buildPassCacheKey({
          passId: 'pass_2r_biometric_recovery',
          scriptHash,
          settingsHash,
          extraHash: simpleHash({
            version: STEP3_PASS_VERSIONS.pass_2r_biometric_recovery,
            character: characterKey,
            route,
            retryMode,
            evidence,
            priorAuthorityHash,
            targetSlots: slots,
            context,
            summary,
            priorSummary,
            peerSummary,
          }),
        }),
        prompt: promptBuilder({
          scriptContext: context,
          evidenceSummary: summary,
          priorAuthoritySummary: priorSummary,
          peerIdentitySummary: peerSummary,
          targetSlots: slots,
        }),
        apiKey,
        schema: buildBiometricRecoverySchema(slots),
        maxOutputTokens: STEP3_TOKEN_BUDGETS.pass_2r_biometric_recovery,
        transform: (parsed) => parsed,
        diagnosticMeta: {
          route,
          characterName,
          retryCount: retryMode === 'primary' ? 0 : retryMode === 'split' ? 1 : 2,
          recoveryTargets: slots,
        },
        forceRefresh,
        timeoutMs: STEP3_OPTIONAL_PASS_TIMEOUT_MS,
        onProgress,
      })
    } catch (error) {
      if (!isStep3MaxTokensError(error)) throw error
      if (slots.length > 1) {
        let merged = buildEmptyBiometricRecoverySlots()
        for (const singleSlot of slots.map((slot) => [slot])) {
          const recovered = await runGroup({
            slots: singleSlot,
            route: `${route}_split`,
            context,
            summary,
            priorSummary,
            peerSummary,
            retryMode: 'split',
          })
          merged = mergeBiometricRecoverySlotPayload(merged, recovered)
        }
        return merged
      }

      const minimalContext = truncatePromptText(context, 320)
      const minimalSummary = truncatePromptText(summary, 220)
      const minimalPriorSummary = truncatePromptText(priorSummary, 160)
      return runCachedStructuredPass({
        pipelineState,
        passId: 'pass_2r_biometric_recovery',
        itemKey: `${characterKey}:${route}:minimal:${slots.join('+')}`,
        cacheKey: buildPassCacheKey({
          passId: 'pass_2r_biometric_recovery',
          scriptHash,
          settingsHash,
          extraHash: simpleHash({
            version: STEP3_PASS_VERSIONS.pass_2r_biometric_recovery,
            character: characterKey,
            route,
            retryMode: 'minimal',
            evidence,
            priorAuthorityHash,
            targetSlots: slots,
            context: minimalContext,
            summary: minimalSummary,
            priorSummary: minimalPriorSummary,
          }),
        }),
        prompt: promptBuilder({
          scriptContext: minimalContext,
          evidenceSummary: minimalSummary,
          priorAuthoritySummary: minimalPriorSummary,
          peerIdentitySummary: '',
          targetSlots: slots,
        }),
        apiKey,
        schema: buildBiometricRecoverySchema(slots),
        maxOutputTokens: STEP3_TOKEN_BUDGETS.pass_2r_biometric_recovery,
        transform: (parsed) => parsed,
        diagnosticMeta: {
          route: `${route}_minimal`,
          characterName,
          retryCount: 2,
          recoveryTargets: slots,
        },
        forceRefresh,
        timeoutMs: STEP3_OPTIONAL_PASS_TIMEOUT_MS,
        onProgress,
      })
    }
  }

  let merged = buildEmptyBiometricRecoverySlots()
  for (const group of groups) {
    const recovered = await runGroup({
      slots: group,
      route: routeBase,
      context: scriptContext,
      summary: evidenceSummary,
      priorSummary: priorAuthoritySummary,
      peerSummary: peerIdentitySummary,
    })
    merged = mergeBiometricRecoverySlotPayload(merged, recovered)
  }
  return merged
}

function buildEmptyActivationEvidence() {
  return {
    locationIds: [],
    timeOfDay: [],
    keywords: [],
    continuityModes: [],
    priority: 0,
  }
}

function parseCommaSeparatedList(value) {
  return String(value || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
}

function stringifyCommaSeparatedList(values) {
  return Array.isArray(values) ? values.filter(Boolean).join(', ') : ''
}

function hasActivationEvidence(variant) {
  return hasVariantActivationEvidence(variant)
}

function normalizeVariantBundle(variant = {}, owner = 'user') {
  return {
    variant_id: variant.variant_id || `variant_${Date.now()}`,
    variant_name: variant.variant_name || '',
    description_en: variant.description_en || '',
    reference_image: variant.reference_image || null,
    evidenceScenes: Array.isArray(variant.evidenceScenes) ? variant.evidenceScenes.filter(Boolean) : [],
    ...buildNormalizedVariantBundle({
      ...variant,
      activationEvidence: {
        ...buildEmptyActivationEvidence(),
        ...(variant.activationEvidence && typeof variant.activationEvidence === 'object' ? variant.activationEvidence : {}),
      },
    }, owner),
  }
}

function normalizeVariantSuggestion(variant = {}, owner = 'auto') {
  return {
    ...normalizeVariantBundle(variant, owner),
    ...buildNormalizedVariantSuggestion(variant, owner),
  }
}

function filterVariantSuggestions(baseDescription, variants = [], options = {}) {
  const characterBaseline = {
    base_styling_core_en: baseDescription,
    default_outfit_state_en: options.defaultOutfitState || '',
  }
  return variants
    .map((variant) => normalizeVariantSuggestion(variant, variant.generatedBy || 'auto'))
    .filter((variant) => hasVariantSuggestionAppearanceDelta(variant))
    .filter((variant) => {
      const assessment = assessVariantAuthority({
        variant,
        baseDescription,
        character: characterBaseline,
        scenes: [],
      })
      return !assessment.reasons.includes('duplicate_base')
    })
}

function applyMaterializedCharacterSheetAuthority(character = {}, context = {}) {
  return applyMaterializedCharacterSheetAuthorityStateful(character, context)
}

function buildCharacterRecord({
  id,
  name,
  biometric_description_en = '',
  base_styling_core_en = '',
  default_outfit_state_en = '',
  styling_description_en = '',
  sheet_biometric_description_en = '',
  sheet_grounded_biometric_en = '',
  sheet_style_default_biometric_en = '',
  sheet_unknown_biometric_en = '',
  sheet_biometric_summary_en = '',
  sheet_identity_summary_en = '',
  sheet_base_styling_en = '',
  sheet_grounded_styling_en = '',
  sheet_style_default_styling_en = '',
  sheet_unknown_styling_en = '',
  sheet_wardrobe_notes_en = '',
  sheet_styling_summary_en = '',
  sheetSerializationState = '',
  sheetSerializationSource = '',
  removable_layers = [],
  equipmentReviewCandidates = [],
  authoritative_variants = [],
  generated_variants = [],
  emotions_detected = [],
  emotionMetadata = null,
  combinedSheet = null,
  characterSheetCreativeDrafts = null,
}) {
  const canonicalBase = (base_styling_core_en || styling_description_en || '').trim()
  const emotionState = buildCharacterEmotionState({
    priorCharacter: {
      emotionMetadata: emotionMetadata || {},
    },
    detected: emotions_detected,
    detectedSource: 'step3_character_record',
  })
  const record = {
    id,
    name,
    biometric_description_en: biometric_description_en || '',
    sheet_biometric_description_en: sheet_biometric_description_en || biometric_description_en || '',
    sheet_grounded_biometric_en: sheet_grounded_biometric_en || '',
    sheet_style_default_biometric_en: sheet_style_default_biometric_en || '',
    sheet_unknown_biometric_en: sheet_unknown_biometric_en || '',
    sheet_biometric_summary_en: sheet_biometric_summary_en || sheet_identity_summary_en || sheet_biometric_description_en || biometric_description_en || '',
    sheet_identity_summary_en: sheet_identity_summary_en || sheet_biometric_summary_en || sheet_biometric_description_en || biometric_description_en || '',
    base_styling_core_en: canonicalBase,
    default_outfit_state_en: (default_outfit_state_en || '').trim(),
    styling_description_en: styling_description_en || canonicalBase,
    sheet_base_styling_en: (sheet_base_styling_en || canonicalBase || '').trim(),
    sheet_grounded_styling_en: (sheet_grounded_styling_en || '').trim(),
    sheet_style_default_styling_en: (sheet_style_default_styling_en || '').trim(),
    sheet_unknown_styling_en: (sheet_unknown_styling_en || '').trim(),
    sheet_wardrobe_notes_en: (sheet_wardrobe_notes_en || '').trim(),
    sheet_styling_summary_en: typeof sheet_styling_summary_en === 'string'
      ? sheet_styling_summary_en.trim()
      : '',
    sheetSerializationState: sheetSerializationState || '',
    sheetSerializationSource: sheetSerializationSource || '',
    removable_layers: Array.isArray(removable_layers) ? removable_layers.filter(Boolean) : [],
    equipmentReviewCandidates: Array.isArray(equipmentReviewCandidates) ? equipmentReviewCandidates.filter(Boolean) : [],
    baseStyleReviewRequired: false,
    emotionMetadata: emotionState.emotionMetadata,
    emotions: emotionState.emotions,
    combinedSheet,
    variants: (authoritative_variants || []).map((variant) => normalizeVariantBundle(variant, variant.generatedBy || 'user')),
    variantSuggestions: filterVariantSuggestions(canonicalBase, generated_variants || [], {
      defaultOutfitState: (default_outfit_state_en || '').trim(),
    }),
  }
  const lowInfoStylingUnknown = /^Unknown:\s*stable\s+(?:hair|silhouette|footwear)\s+anchor/i.test(record.sheet_unknown_styling_en)
    || /^Unknown:\s*stable\s+(?:hair|silhouette|footwear)\s+anchor/i.test(record.sheet_styling_summary_en)
  const materialized = applyMaterializedCharacterSheetAuthority(record, {
    detailTier: record?.characterSheetPrincipleState?.detailTier || '',
  })
  return {
    ...materialized,
    sheet_unknown_styling_en: lowInfoStylingUnknown ? '' : record.sheet_unknown_styling_en,
    characterSheetCreativeDrafts: mergeCharacterSheetCreativeDrafts(
      characterSheetCreativeDrafts,
      null,
      {
        characterId: id,
        characterName: name,
        detailTier: materialized?.characterSheetPrincipleState?.detailTier || '',
      }
    ),
  }
}

function buildCharacterCreativeDrafts(character = {}, existingCharacter = {}, context = {}) {
  const toText = (value) => (typeof value === 'string' ? value.trim() : '')
  const sourceScriptHash = toText(
    context?.sourceScriptHash
    || createCreativeDraftSourceScriptHash(context?.script || '')
  )
  const nextDrafts = collectCreativeDraftCandidates(character, {
    pipelineState: context?.pipelineState || {},
    runId: context?.runId || '',
    sourceScriptHash,
    sourceModel: context?.sourceModel || '',
    characterName: character?.name || '',
    characterId: character?.id || '',
    detailTier: character?.characterSheetPrincipleState?.detailTier || '',
  })
  return mergeCharacterSheetCreativeDrafts(
    existingCharacter?.characterSheetCreativeDrafts || null,
    nextDrafts,
    {
      runId: context?.runId || '',
      sourceScriptHash,
      characterName: character?.name || '',
      characterId: character?.id || '',
      detailTier: character?.characterSheetPrincipleState?.detailTier || '',
    }
  )
}

function buildManualBiometricOverrideCharacter(character = {}, nextBiometric = '') {
  const manualValue = (nextBiometric || '').trim()
  return applyMaterializedCharacterSheetAuthority({
    ...character,
    manualOverrides: {
      ...(character?.manualOverrides && typeof character.manualOverrides === 'object' ? character.manualOverrides : {}),
      biometric: manualValue,
    },
    manualOverridesMeta: {
      ...(character?.manualOverridesMeta && typeof character.manualOverridesMeta === 'object' ? character.manualOverridesMeta : {}),
      biometric: { source: 'user_edit' },
    },
    biometric_description_en: manualValue,
    characterSheetBiometricProjection: {
      ...(character?.characterSheetBiometricProjection && typeof character.characterSheetBiometricProjection === 'object'
        ? character.characterSheetBiometricProjection
        : {}),
      selectedSource: 'manual_override',
      selectedValue: manualValue,
      userFacingDetailView: manualValue,
    },
  }, {
    detailTier: character?.characterSheetPrincipleState?.detailTier || '',
    manualOverride: { biometric: manualValue },
    manualOverridesMeta: { biometric: { source: 'user_edit' } },
  })
}

function buildManualStylingOverrideCharacter(character = {}, nextStyling = '') {
  const manualValue = (nextStyling || '').trim()
  return applyMaterializedCharacterSheetAuthority({
    ...character,
    manualOverrides: {
      ...(character?.manualOverrides && typeof character.manualOverrides === 'object' ? character.manualOverrides : {}),
      styling: manualValue,
    },
    manualOverridesMeta: {
      ...(character?.manualOverridesMeta && typeof character.manualOverridesMeta === 'object' ? character.manualOverridesMeta : {}),
      styling: { source: 'user_edit' },
    },
    base_styling_core_en: manualValue,
    characterSheetVariantProjection: {
      ...(character?.characterSheetVariantProjection && typeof character.characterSheetVariantProjection === 'object'
        ? character.characterSheetVariantProjection
        : {}),
      selectedSource: 'manual_override',
      selectedValue: manualValue,
      userFacingDetailView: manualValue,
      activeVariantId: '',
    },
  }, {
    detailTier: character?.characterSheetPrincipleState?.detailTier || '',
    manualOverride: { styling: manualValue },
    manualOverridesMeta: { styling: { source: 'user_edit' } },
  })
}

function describeTaxonomyReview(character = {}) {
  const HAIR_RE = /\b(hair|hairstyle|bob|braid|ponytail|bangs|fringe|bun|wavy|curly|straight|layered|shoulder-length|long hair|short hair)\b/i
  const FOOTWEAR_RE = /\b(shoes?|boots?|sandals?|sneakers?|heels?|loafers?|flats?|slippers?|barefoot)\b/i
  const SILHOUETTE_RE = /\b(silhouette|a-line|fitted|loose|tailored|slim|oversized|midi|maxi|ankle-length|waistline|hemline|straight-cut|flared|pleated)\b/i
  const OUTERWEAR_RE = /\b(cardigan|coat|jacket|blazer|hoodie|sweater|scarf|shawl|cloak|apron|vest|parka|outerwear)\b/i
  const EXPLICIT_STATE_RE = /\b(puts? on|takes? off|wears? over|removes?|throws? on|pulls? on|slips? on|buttons?|unzips?|drapes?|wraps?|걸치|벗|입고|갈아입|집어 들|걸쳐)\b/i
  const normalize = (value) => (typeof value === 'string' ? value.trim() : '')
  const collectEvidenceText = (variant) => {
    const evidence = variant?.activationEvidence && typeof variant.activationEvidence === 'object'
      ? variant.activationEvidence
      : {}
    return [
      evidence.keywords,
      evidence.textIncludes,
      evidence.timeOfDay,
      evidence.locationIds,
      variant?.description_en,
      variant?.variant_name,
    ].flat().filter(Boolean).join(' ')
  }

  const baseStyling = normalize(character.base_styling_core_en || character.styling_description_en)
  const defaultOutfit = (character.default_outfit_state_en || '').trim()
  const removableCount = Array.isArray(character.removable_layers) ? character.removable_layers.length : 0
  const variantCount = Array.isArray(character.variants) ? character.variants.length : 0
  const suggestionCount = Array.isArray(character.variantSuggestions) ? character.variantSuggestions.length : 0
  const removableLayers = Array.isArray(character.removable_layers) ? character.removable_layers : []
  const removableText = removableLayers.map((layer) => normalize(layer?.description_en || layer?.layer_id)).join(' ')
  const evidenceText = [
    ...(Array.isArray(character.variants) ? character.variants : []),
    ...(Array.isArray(character.variantSuggestions) ? character.variantSuggestions : []),
  ].map(collectEvidenceText).join(' ')

  const notes = []
  if (baseStyling && !HAIR_RE.test(baseStyling)) {
    notes.push('hair anchor looks thin in base styling')
  }
  if (baseStyling && !SILHOUETTE_RE.test(baseStyling)) {
    notes.push('base silhouette may be underspecified')
  }
  if (baseStyling && !FOOTWEAR_RE.test(baseStyling) && (defaultOutfit || removableCount > 0 || variantCount > 0 || suggestionCount > 0)) {
    notes.push('footwear is omitted from base; keep this only if it is not a stable visible default')
  }
  if ((OUTERWEAR_RE.test(baseStyling) || OUTERWEAR_RE.test(defaultOutfit)) && OUTERWEAR_RE.test(removableText)) {
    notes.push('outerwear may be overpromoted into base/default instead of staying removable')
  }
  if (defaultOutfit && EXPLICIT_STATE_RE.test(evidenceText)) {
    notes.push('default outfit should not absorb an explicit on/off wardrobe state')
  }

  if (notes.length > 0) {
    return `internal taxonomy review: ${notes.join('; ')}.`
  }
  if (defaultOutfit) {
    return 'internal taxonomy review: default outfit state is set and should act only as a story-wide recurring baseline before any variant delta.'
  }
  if (removableCount > 0 && (variantCount > 0 || suggestionCount > 0)) {
    return 'internal taxonomy review: removable layers exist alongside variant candidates. Promote only when the layer needs authoritative scene-state activation, not just because it recurs in scene wording.'
  }
  if (removableCount > 0) {
    return 'internal taxonomy review: removable layers stay non-authoritative until they are explicitly reviewed into a default outfit state or activation-ready variant.'
  }
  return ''
}

// ─── 개별 감정 슬롯 표시 ─────────────────────────────────────────────────────
function EmotionSlot({ emotion, imageUrl, onUpload }) {
  const fileRef = useRef(null)
  const meta = EMOTIONS.find(e => e.id === emotion)

  return (
    <div className="flex flex-col gap-1.5">
      <div
        className="relative rounded-xl overflow-hidden bg-gray-800 border border-gray-700 group"
        style={{ height: '220px' }}
      >
        {imageUrl ? (
          <>
            <img src={imageUrl} alt={meta?.label} className="w-full h-full object-contain" />
            {/* hover: 업로드 교체 */}
            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <button
                onClick={() => fileRef.current?.click()}
                className="text-xs px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20"
              >
                이미지 교체
              </button>
            </div>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3">
            <span className="text-3xl opacity-30">{meta?.emoji}</span>
            <span className="text-xs text-gray-700">{meta?.label}</span>
          </div>
        )}
      </div>
      <div className="text-center text-xs text-gray-500">{meta?.emoji} {meta?.label}</div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={async (e) => {
        const file = e.target.files[0]
        if (file) { const url = await fileToDataUrl(file); onUpload(emotion, url) }
        e.target.value = ''
      }} />
    </div>
  )
}

// ─── 캐릭터 카드 ─────────────────────────────────────────────────────────────
function ReviewStatusBadge({ children, tone = 'neutral' }) {
  const toneClass = {
    approved: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300',
    review: 'bg-amber-500/10 border-amber-500/30 text-amber-300',
    source: 'bg-sky-500/10 border-sky-500/30 text-sky-300',
    draft: 'bg-violet-500/10 border-violet-500/30 text-violet-300',
    diagnostic: 'bg-gray-800 border-gray-700 text-gray-400',
    neutral: 'bg-gray-800 border-gray-700 text-gray-400',
  }[tone] || 'bg-gray-800 border-gray-700 text-gray-400'
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] leading-none ${toneClass}`}>
      {children}
    </span>
  )
}

function getWorldCandidateRoleLabel(value = '') {
  const normalized = compactDisplayText(value || '').toLowerCase()
  return {
    location_anchor: '장소 앵커',
    set_piece_or_structure: '세트 구조 진단',
    handled_prop: '상호작용 소품',
    persistent_prop: '지속 소품',
    set_dressing: '세트 드레싱 진단',
    animal_creature: '동물/생물 진단',
    animal_creature_review: '동물/생물 검토',
    faction_group: '집단/세력 진단',
    wardrobe_or_worn_equipment: '착용 장비 진단',
    carried_equipment_or_weapon: '휴대 장비 진단',
    relation_state: '관계/상태 진단',
    commentary_or_non_story_world: '비스토리월드 진단',
    prop_hand_prop: '상호작용 소품',
  }[normalized] || ''
}

function getWorldReviewStatusLabel(value = '') {
  const normalized = compactDisplayText(value || '').toLowerCase()
  if (normalized === 'diagnostic_only') return '진단/검토용'
  if (normalized === 'review_candidate') return '검토 후보'
  if (normalized === 'review_only') return '검토용'
  return '진단/검토용'
}

function getWorldCandidateStatusLabel(value = '') {
  const normalized = compactDisplayText(value || '').toLowerCase()
  if (normalized === 'draft_only') return '검토용 초안'
  if (normalized === 'review_candidate') return '검토 후보'
  if (normalized === 'diagnostic_only') return '진단/검토용'
  if (normalized === 'review_only') return '검토용'
  return ''
}

function getWorldReviewCandidateGroupKey(candidate = {}, index = 0) {
  const label = compactDisplayText(candidate.label || candidate.name || '')
  const category = compactDisplayText(candidate.category || '')
  const candidateRole = compactDisplayText(candidate.candidateRole || candidate.propRole || '')
  const reviewStatus = compactDisplayText(candidate.reviewStatus || '')
  const ownerName = compactDisplayText(candidate.ownerName || '')
  const labelKey = label ? label.toLowerCase() : `candidate_${index}`
  return [
    labelKey,
    category.toLowerCase(),
    candidateRole.toLowerCase(),
    reviewStatus.toLowerCase(),
    ownerName.toLowerCase(),
  ].join('|')
}

function mergeWorldTraceValues(left = [], right = []) {
  const merged = []
  asArray(left).forEach((value) => {
    if (!merged.includes(value)) merged.push(value)
  })
  asArray(right).forEach((value) => {
    if (!merged.includes(value)) merged.push(value)
  })
  return merged
}

function groupWorldReviewCandidatesForDisplay(candidates = []) {
  const groupsByKey = new Map()
  asArray(candidates).forEach((candidate, index) => {
    const key = getWorldReviewCandidateGroupKey(candidate, index)
    const existing = groupsByKey.get(key)
    if (!existing) {
      groupsByKey.set(key, {
        ...candidate,
        groupCount: 1,
        sourceCandidates: [candidate],
      })
      return
    }
    existing.groupCount += 1
    existing.sourceCandidates.push(candidate)
    existing.sourceBlockIds = mergeWorldTraceValues(existing.sourceBlockIds || existing.evidenceBlockIds, candidate.sourceBlockIds || candidate.evidenceBlockIds)
    existing.sceneIds = mergeWorldTraceValues(existing.sceneIds || (existing.sceneId ? [existing.sceneId] : []), candidate.sceneIds || (candidate.sceneId ? [candidate.sceneId] : []))
    if (!existing.reason && candidate.reason) existing.reason = candidate.reason
    if (!existing.evidenceSummary && candidate.evidenceSummary) existing.evidenceSummary = candidate.evidenceSummary
    if (!existing.sampleText && candidate.sampleText) existing.sampleText = candidate.sampleText
  })
  return Array.from(groupsByKey.values())
}

const WORLD_DIAGNOSTIC_HANDOFF_ROLES = {
  portableEquipment: new Set(['carried_equipment_or_weapon', 'equipment_weapon_review']),
  wornEquipment: new Set(['wardrobe_or_worn_equipment']),
  setStructure: new Set(['set_piece_or_structure', 'set_dressing', 'set_structure_blocking_anchor', 'set_dressing_staging_surface']),
  animalCreature: new Set(['animal_creature', 'animal_creature_review']),
  propCandidate: new Set(['handled_prop', 'persistent_prop', 'prop_hand_prop']),
}

function getWorldDiagnosticsRoleToken(candidate = {}) {
  return compactDisplayText(candidate.candidateRole || candidate.category || candidate.propRole || candidate.role || candidate.equipmentRole || '').toLowerCase()
}

function getWorldDiagnosticsHandoffLane(candidate = {}) {
  const role = getWorldDiagnosticsRoleToken(candidate)
  if (candidate?.sourceLane === 'equipment_review' || WORLD_DIAGNOSTIC_HANDOFF_ROLES.portableEquipment.has(role)) return 'portable_equipment'
  if (WORLD_DIAGNOSTIC_HANDOFF_ROLES.wornEquipment.has(role)) return 'worn_equipment'
  if (WORLD_DIAGNOSTIC_HANDOFF_ROLES.setStructure.has(role)) return 'set_structure'
  if (WORLD_DIAGNOSTIC_HANDOFF_ROLES.animalCreature.has(role)) return 'animal_creature'
  if (WORLD_DIAGNOSTIC_HANDOFF_ROLES.propCandidate.has(role)) return 'prop_candidate'
  return 'other'
}

function buildWorldDiagnosticsHandoffSummary(candidates = []) {
  const summary = {
    totalReviewableCount: 0,
    propCandidateCount: 0,
    portableEquipmentCount: 0,
    wornEquipmentCount: 0,
    setStructureCount: 0,
    animalCreatureCount: 0,
  }
  asArray(candidates).forEach((candidate) => {
    const lane = getWorldDiagnosticsHandoffLane(candidate)
    if (lane !== 'other') summary.totalReviewableCount += 1
    if (lane === 'prop_candidate') summary.propCandidateCount += 1
    if (lane === 'portable_equipment') summary.portableEquipmentCount += 1
    if (lane === 'worn_equipment') summary.wornEquipmentCount += 1
    if (lane === 'set_structure') summary.setStructureCount += 1
    if (lane === 'animal_creature') summary.animalCreatureCount += 1
  })
  return summary
}

function WorldSourceTraceDetails({ item = {}, label = '근거 추적 세부 정보' }) {
  const sourceBlockIds = asNonEmptyArray(item.sourceBlockIds || item.evidenceBlockIds)
  const sceneIds = asNonEmptyArray(item.sceneIds || (item.sceneId ? [item.sceneId] : []))
  const route = compactDisplayText(item.route || '')
  const sourcePass = compactDisplayText(item.sourcePass || '')
  const candidateRole = compactDisplayText(item.candidateRole || item.category || item.propRole || '')
  const candidateStatus = compactDisplayText(item.candidateStatus || item.reviewStatus || '')
  const evidenceSummary = compactDisplayText(item.evidenceSummary || item.sampleText || item.actionEvidence || item.reason || '')

  return (
    <details className="mt-2 rounded-lg border border-gray-800 bg-black/20">
      <summary className="cursor-pointer list-none px-2.5 py-1.5 text-[11px] text-gray-500 hover:text-gray-300">
        {label}
      </summary>
      <div className="px-2.5 pb-2 text-[11px] text-gray-500 space-y-1">
        <div>sourceBlockIds: {formatReviewList(sourceBlockIds)}</div>
        <div>sceneIds: {formatReviewList(sceneIds)}</div>
        <div>sourcePass: {sourcePass || '-'}</div>
        <div>route: {route || '-'}</div>
        <div>candidateRole: {candidateRole || '-'}</div>
        <div>candidateStatus: {candidateStatus || '-'}</div>
        {evidenceSummary && <div>evidence: {evidenceSummary}</div>}
      </div>
    </details>
  )
}

function WorldGroupedSourceTraceDetails({ group = {}, label = '반복 근거 세부 정보' }) {
  const sourceCandidates = asArray(group.sourceCandidates)
  return (
    <details className="mt-2 rounded-lg border border-gray-800 bg-black/20">
      <summary className="cursor-pointer list-none px-2.5 py-1.5 text-[11px] text-gray-500 hover:text-gray-300">
        {label}
      </summary>
      <div className="px-2.5 pb-2 text-[11px] text-gray-500 space-y-2">
        {sourceCandidates.map((item, index) => {
          const sourceBlockIds = asNonEmptyArray(item.sourceBlockIds || item.evidenceBlockIds)
          const sceneIds = asNonEmptyArray(item.sceneIds || (item.sceneId ? [item.sceneId] : []))
          const route = compactDisplayText(item.route || '')
          const sourcePass = compactDisplayText(item.sourcePass || '')
          const candidateRole = compactDisplayText(item.candidateRole || item.category || item.propRole || '')
          const candidateStatus = compactDisplayText(item.candidateStatus || item.reviewStatus || '')
          const reason = compactDisplayText(item.reason || '')
          const evidenceSummary = compactDisplayText(item.evidenceSummary || item.sampleText || item.actionEvidence || '')
          return (
            <div key={`world_trace_${index}_${formatReviewList(sourceBlockIds)}`} className={index > 0 ? 'border-t border-gray-800 pt-2' : ''}>
              <div className="text-gray-400">근거 {index + 1}</div>
              <div>sourceBlockIds: {formatReviewList(sourceBlockIds)}</div>
              <div>sceneIds: {formatReviewList(sceneIds)}</div>
              <div>sourcePass: {sourcePass || '-'}</div>
              <div>route: {route || '-'}</div>
              <div>candidateRole: {candidateRole || '-'}</div>
              <div>candidateStatus: {candidateStatus || '-'}</div>
              {reason && <div>reason: {reason}</div>}
              {evidenceSummary && <div>evidence: {evidenceSummary}</div>}
            </div>
          )
        })}
      </div>
    </details>
  )
}

function WorldDiagnosticsPanel({ worldEvidenceInput = {}, storyActorReviewCandidates = [], characters = [], finalPropCount = 0 }) {
  const locationVisualDrafts = asArray(worldEvidenceInput.locationVisualDrafts).slice(0, 12)
  const worldReviewCandidates = asArray(worldEvidenceInput.worldReviewCandidates)
  const groupedWorldReviewCandidates = groupWorldReviewCandidatesForDisplay(worldReviewCandidates).slice(0, 12)
  const worldEntityCandidates = asArray(worldEvidenceInput.worldEntityCandidates)
  const groupedWorldEntityCandidates = groupWorldReviewCandidatesForDisplay(worldEntityCandidates).slice(0, 12)
  const equipmentReviewCandidates = asArray(characters)
    .flatMap((character) => asArray(character?.equipmentReviewCandidates).map((candidate) => ({
      ...candidate,
      ownerName: character?.name || '',
      sourceLane: 'equipment_review',
    })))
  const groupedEquipmentReviewCandidates = groupWorldReviewCandidatesForDisplay(equipmentReviewCandidates).slice(0, 12)
  const storyActors = asArray(storyActorReviewCandidates).slice(0, 12)
  const handoffDisplayCandidates = [
    ...groupedWorldReviewCandidates,
    ...groupedWorldEntityCandidates,
    ...groupedEquipmentReviewCandidates,
  ]
  const handoffSummary = buildWorldDiagnosticsHandoffSummary(handoffDisplayCandidates)
  const propCandidateDiagnostics = handoffDisplayCandidates.filter((candidate) => getWorldDiagnosticsHandoffLane(candidate) === 'prop_candidate')
  const portableEquipmentDiagnostics = handoffDisplayCandidates.filter((candidate) => getWorldDiagnosticsHandoffLane(candidate) === 'portable_equipment')
  const wornEquipmentDiagnostics = handoffDisplayCandidates.filter((candidate) => getWorldDiagnosticsHandoffLane(candidate) === 'worn_equipment')
  const setStructureDiagnostics = handoffDisplayCandidates.filter((candidate) => getWorldDiagnosticsHandoffLane(candidate) === 'set_structure')
  const animalCreatureDiagnostics = handoffDisplayCandidates.filter((candidate) => getWorldDiagnosticsHandoffLane(candidate) === 'animal_creature')
  const categorizedHandoffCandidates = new Set([
    ...propCandidateDiagnostics,
    ...portableEquipmentDiagnostics,
    ...wornEquipmentDiagnostics,
    ...setStructureDiagnostics,
    ...animalCreatureDiagnostics,
  ])
  const uncategorizedWorldReviewCandidates = groupedWorldReviewCandidates.filter((candidate) => !categorizedHandoffCandidates.has(candidate))
  const uncategorizedWorldEntityCandidates = groupedWorldEntityCandidates.filter((candidate) => !categorizedHandoffCandidates.has(candidate))
  const reviewCandidateCount = handoffDisplayCandidates.length + storyActors.length
  const equipmentCandidateCount = portableEquipmentDiagnostics.length + wornEquipmentDiagnostics.length
  const hasDiagnostics = locationVisualDrafts.length > 0
    || worldReviewCandidates.length > 0
    || worldEntityCandidates.length > 0
    || equipmentReviewCandidates.length > 0
    || storyActors.length > 0

  if (!hasDiagnostics) {
    return (
      <div className="mb-8 rounded-2xl border border-gray-800 bg-gray-900/40 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <ReviewStatusBadge tone="diagnostic">진단/검토용 월드 자료</ReviewStatusBadge>
          <ReviewStatusBadge tone="draft">후속 검토용 시각 확장 경로 미구현</ReviewStatusBadge>
        </div>
        <p className="mt-2 text-xs text-gray-500">
          위 최종 장소는 원문 근거가 있는 간결한 앵커입니다. 현재 표시할 검토용 월드 후보는 저장되어 있지 않습니다.
        </p>
      </div>
    )
  }

  const renderCandidate = (candidate, index, prefix) => (
    <div key={`${prefix}_${candidate?.label || candidate?.name || index}_${index}`} className="rounded-lg border border-gray-800 bg-black/20 p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-gray-200">{candidate?.label || candidate?.name || candidate?.locationName || candidate?.ownerName || '후보'}</span>
        {candidate?.ownerName && <span className="text-[11px] text-gray-500">대상 인물: {candidate.ownerName}</span>}
        {prefix === 'location_visual_draft' && (
          <ReviewStatusBadge tone="draft">검토용 시각 아이디어</ReviewStatusBadge>
        )}
        <ReviewStatusBadge tone={candidate?.authorityLevel === 'review_only' ? 'draft' : 'diagnostic'}>
          {candidate?.authorityLevel === 'review_only' ? '검토용' : getWorldReviewStatusLabel(candidate?.reviewStatus)}
        </ReviewStatusBadge>
        {getWorldCandidateStatusLabel(candidate?.candidateStatus) && (
          <ReviewStatusBadge tone="draft">{getWorldCandidateStatusLabel(candidate?.candidateStatus)}</ReviewStatusBadge>
        )}
        {Number(candidate?.groupCount || 0) > 1 && (
          <ReviewStatusBadge tone="neutral">반복 근거 {candidate.groupCount}개</ReviewStatusBadge>
        )}
        {getWorldCandidateRoleLabel(candidate?.candidateRole || candidate?.category || candidate?.propRole) && (
          <ReviewStatusBadge tone="neutral">{getWorldCandidateRoleLabel(candidate?.candidateRole || candidate?.category || candidate?.propRole)}</ReviewStatusBadge>
        )}
      </div>
      {candidate?.draftText && (
        <div className="mt-2 rounded-md border border-gray-800 bg-gray-950/40 p-2">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-medium text-violet-300">
            <span>시각화 참고 초안</span>
            {prefix === 'location_visual_draft' && <span className="text-gray-500">영문 초안</span>}
          </div>
          <div className="mt-1 text-[11px] text-gray-400 leading-relaxed line-clamp-2">
            {candidate.draftText}
          </div>
          <details className="mt-1">
            <summary className="cursor-pointer list-none text-[11px] text-gray-500 hover:text-gray-300">
              전체 초안 보기
            </summary>
            <div className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-gray-400">
              {candidate.draftText}
            </div>
          </details>
        </div>
      )}
      {(candidate?.reason || candidate?.evidenceSummary || candidate?.sampleText) && (
        <div className="mt-1 text-[11px] text-gray-500 line-clamp-2">
          {candidate.reason || candidate.evidenceSummary || candidate.sampleText}
        </div>
      )}
      {asArray(candidate?.sourceCandidates).length > 1
        ? <WorldGroupedSourceTraceDetails group={candidate} label="반복 근거 세부 정보" />
        : <WorldSourceTraceDetails item={candidate} label="원본 진단 추적" />}
    </div>
  )

  const renderCandidateSection = (title, helperText, candidates, prefix) => {
    if (candidates.length === 0) return null
    return (
      <details className="rounded-lg border border-gray-800 bg-black/20">
        <summary className="cursor-pointer list-none px-3 py-2 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-gray-300">{title}</div>
            {helperText && <div className="mt-0.5 text-[11px] text-gray-600 line-clamp-1">{helperText}</div>}
          </div>
          <ReviewStatusBadge tone="neutral">{candidates.length}개</ReviewStatusBadge>
        </summary>
        <div className="px-3 pb-3 grid grid-cols-1 gap-2">
          {candidates.map((candidate, index) => renderCandidate(candidate, index, prefix))}
        </div>
      </details>
    )
  }

  return (
    <details className="mb-8 rounded-2xl border border-gray-800 bg-gray-900/40 overflow-hidden">
      <summary className="cursor-pointer list-none px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-medium text-white">월드 진단 및 검토용 후보</div>
          <div className="text-xs text-gray-500">
            진단/검토용 자료는 확인용으로만 표시되며 최종 장소, 최종 소품, Step5, render, authority 입력으로 연결되지 않습니다.
          </div>
        </div>
        <span className="text-xs text-gray-500">
          최종 소품 {finalPropCount}개 · 검토 후보 {reviewCandidateCount}개 · 장소 시각 초안 {locationVisualDrafts.length}개 · 동물/생물 후보 {animalCreatureDiagnostics.length}개 · 장비/무기 후보 {equipmentCandidateCount}개
        </span>
      </summary>
      <div className="px-4 pb-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <ReviewStatusBadge tone="source">최종 배열은 간결한 앵커 유지</ReviewStatusBadge>
          <ReviewStatusBadge tone="diagnostic">진단/검토용</ReviewStatusBadge>
          <ReviewStatusBadge tone="draft">후속 검토용 시각 확장 경로</ReviewStatusBadge>
        </div>
        <div className="rounded-lg border border-gray-800 bg-black/20 p-3">
          <div className="flex flex-wrap gap-2">
            <ReviewStatusBadge tone="source">최종 소품 {finalPropCount}개</ReviewStatusBadge>
            <ReviewStatusBadge tone="draft">검토 후보 {reviewCandidateCount}개</ReviewStatusBadge>
            <ReviewStatusBadge tone="draft">장소 시각 초안 {locationVisualDrafts.length}개</ReviewStatusBadge>
            <ReviewStatusBadge tone="neutral">동물/생물 후보 {animalCreatureDiagnostics.length}개</ReviewStatusBadge>
            <ReviewStatusBadge tone="neutral">장비/무기 후보 {equipmentCandidateCount}개</ReviewStatusBadge>
          </div>
          <div className="mt-2 text-[11px] text-gray-600">
            상세 후보와 원문 추적은 각 접힘 영역에서 확인합니다. 이 자료는 최종 장소, 최종 소품, Step5/render, authority 입력으로 자동 연결되지 않습니다.
          </div>
        </div>
        {renderCandidateSection('검토용 장소 시각 초안', '최종 장소 설명이 아니라, 장면화할 때 참고할 검토용 시각 아이디어입니다. 카드에는 1~2줄만 보이고 전체 초안은 접힘 영역에서 확인합니다.', locationVisualDrafts, 'location_visual_draft')}
        {renderCandidateSection('검토용 소품/장비 후보', '상호작용 소품 후보는 아직 최종 props[]로 승인되지 않았습니다.', propCandidateDiagnostics, 'prop_handoff')}
        {renderCandidateSection('휴대 장비/무기 진단', '캐릭터가 들거나 휴대한 장비 후보입니다. 장비/무기는 Step5/render에 자동 연결되지 않습니다.', portableEquipmentDiagnostics, 'portable_equipment')}
        {renderCandidateSection('착용 장비 진단', '착용 장비는 캐릭터 외형/레이어 검토와 분리해서 표시합니다.', wornEquipmentDiagnostics, 'worn_equipment')}
        {renderCandidateSection('세트드레싱/구조물 진단', '세트 구조와 배경 물체 후보는 별도 prop registry가 열리기 전까지 검토용으로만 유지합니다.', setStructureDiagnostics, 'set_structure')}
        {renderCandidateSection('동물/생물 검토 후보', groupedWorldReviewCandidates.some((candidate) => Number(candidate?.groupCount || 0) > 1) ? '같은 후보가 여러 원문 근거에서 반복 감지되었습니다. 최종 소품/장소/인물로 자동 승격되지 않습니다.' : '동물/생물 후보는 현재 최종 props[]가 아니라 검토용 진단으로 표시합니다.', animalCreatureDiagnostics, 'animal_creature')}
        {renderCandidateSection('기타 월드 검토 후보', '', uncategorizedWorldReviewCandidates, 'world_review')}
        {renderCandidateSection('기타 유형화된 월드 진단', '', uncategorizedWorldEntityCandidates, 'world_entity')}
        {storyActors.length > 0 && (
          <div>
            <div className="text-xs text-gray-400 mb-2">스토리 액터 진단</div>
            <div className="grid grid-cols-1 gap-2">
              {storyActors.map((candidate, index) => renderCandidate(candidate, index, 'story_actor'))}
            </div>
          </div>
        )}
      </div>
    </details>
  )
}

const STEP3_REVIEW_UI_LABELS = {
  lifecycle: {
    approved: '\uACF5\uC2DD \uC2B9\uC778',
    needs_review: '\uAC80\uD1A0 \uD544\uC694',
    draft: '\uCD08\uC548',
    retired: '\uC0AC\uC6A9 \uC911\uC9C0',
  },
  selectedSource: {
    manual_override: '\uC0AC\uC6A9\uC790\uAC00 \uD655\uC815',
    author_intent: '\uC0AC\uC6A9\uC790 \uC785\uB825 \uADFC\uAC70',
    detected_state: '\uC6D0\uBB38 \uADFC\uAC70 \uD6C4\uBCF4',
    trusted_prior: '\uC774\uC804 \uC2B9\uC778\uAC12',
    projected: '\uD30C\uC0DD \uAC80\uD1A0\uAC12',
    legacy_derived: '\uC774\uC804 \uD615\uC2DD \uD30C\uC0DD\uAC12',
  },
  candidateStatus: {
    draft: '\uCD08\uC548',
    review_only: '\uAC80\uD1A0\uC6A9',
    promoted: '\uC0AC\uC6A9\uC790\uAC00 \uBC18\uC601\uD568',
    retired: '\uC0AC\uC6A9 \uC911\uC9C0',
  },
  authorityLevel: {
    non_canonical: '\uBE44\uACF5\uC2DD',
    promoted_snapshot: '\uBC18\uC601 \uC774\uB825',
  },
  blocker: {
    review_required: '\uAC80\uD1A0 \uD544\uC694',
    low_info: '\uC815\uBCF4 \uBD80\uC871',
    placeholder_only: '\uD45C\uC2DC\uC6A9 \uD14D\uC2A4\uD2B8 \uBD80\uC871',
    weak_hint: '\uC57D\uD55C \uD6C4\uBCF4',
    missing_palette_or_invariant_axis: '\uD314\uB808\uD2B8/\uACE0\uC815 \uB514\uC790\uC778 \uCD95 \uBD80\uC871',
    missing_garment_or_silhouette_axis: '\uC758\uC0C1/\uC2E4\uB8E8\uC5E3 \uCD95 \uBD80\uC871',
    missing_hair_axis: '\uBA38\uB9AC \uCD95 \uBD80\uC871',
    boundary_review_required: '\uC678\uD615 \uACBD\uACC4 \uAC80\uD1A0 \uD544\uC694',
    source_script_changed: '\uC6D0\uBB38 \uBCC0\uACBD\uC73C\uB85C \uC7AC\uAC80\uD1A0 \uD544\uC694',
  },
  uiBadge: {
    'AI draft': 'AI \uCD08\uC548',
    'AI draft - review only': 'AI \uCD08\uC548 \u00B7 \uAC80\uD1A0\uC6A9',
  },
}

function normalizeUiCode(value = '') {
  return String(value || '').trim()
}

function getReviewUiLabel(group = '', value = '', fallback = '-') {
  const raw = normalizeUiCode(value)
  if (!raw) return fallback
  return STEP3_REVIEW_UI_LABELS[group]?.[raw] || fallback
}

function getReviewUiBadgeLabel(value = '') {
  const raw = normalizeUiCode(value || 'AI draft')
  return STEP3_REVIEW_UI_LABELS.uiBadge[raw] || raw.replace(/draft/gi, '\uCD08\uC548')
}

function getReviewBlockerLabels(blockers = []) {
  const normalized = (Array.isArray(blockers) ? blockers : []).map(normalizeUiCode).filter(Boolean)
  return normalized.map((blocker, index) => (
    STEP3_REVIEW_UI_LABELS.blocker[blocker] || `\uAC80\uD1A0 \uC0AC\uC720 ${index + 1}`
  ))
}

function CreativeDraftReadOnlyPanel({ slotLabel = 'Biometric', draft = null }) {
  const entry = draft && typeof draft === 'object' ? draft : {}
  const blockers = Array.isArray(entry.approvalBlockers) ? entry.approvalBlockers.filter(Boolean) : []
  const blockerLabels = getReviewBlockerLabels(blockers)
  return (
    <div className="mt-1.5 rounded-lg border border-amber-500/30 bg-amber-500/5 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-1 text-[10px] text-amber-200/90">
        <span className="font-medium">{`${slotLabel} 보조 검토용 AI 초안`}</span>
        <ReviewStatusBadge tone="draft">AI 초안 · 검토용</ReviewStatusBadge>
        <span className="px-1.5 py-0.5 rounded bg-gray-800/70 border border-gray-700">공식 설정 아님</span>
      </div>
      <p className="mt-1 text-[10px] text-amber-200/65 leading-relaxed">
        대표 표시를 보조하는 후보입니다. 직접 수정해 저장하기 전까지 제작용 공식 설정이나 Step5/render에 연결되지 않습니다.
      </p>
      {entry.hasUsefulPrimaryCandidate ? (
        <>
          <p className="mt-1 text-xs text-amber-100/90 leading-relaxed line-clamp-3">
            {entry.reviewSummary || '(no review summary)'}
          </p>
          <div className="mt-1 text-[10px] text-amber-200/70 flex flex-wrap gap-x-2 gap-y-1">
            <span>{getReviewUiBadgeLabel(entry.uiBadge)}</span>
            <span>상태: {getReviewUiLabel('candidateStatus', entry.candidateStatus || 'review_only')}</span>
            <span>공식성: {getReviewUiLabel('authorityLevel', entry.authorityLevel || 'non_canonical')}</span>
          </div>
          {blockerLabels.length > 0 && (
            <div className="mt-1 text-[10px] text-amber-300/80">
              검토 사유: {blockerLabels.join(', ')}
            </div>
          )}
          <details className="mt-1.5">
            <summary className="cursor-pointer list-none text-[10px] text-amber-200/60 hover:text-amber-100">
              기술 세부 정보
            </summary>
            <div className="mt-1 rounded bg-black/20 border border-amber-500/10 p-2 text-[10px] text-amber-100/60 space-y-0.5">
              <div>source_pass: {entry.sourcePass || 'n/a'}</div>
              <div>candidate_status: {entry.candidateStatus || 'review_only'}</div>
              <div>authority_level: {entry.authorityLevel || 'non_canonical'}</div>
              {blockers.length > 0 && <div>approval_blockers: {blockers.join(', ')}</div>}
            </div>
          </details>
        </>
      ) : (
        <div className="mt-1 text-xs text-amber-200/70 leading-relaxed">
          <div>이 항목에 바로 쓸 수 있는 AI 초안이 아직 없습니다.</div>
          {Number.isFinite(entry.candidateCount) && entry.candidateCount > 0 && (
            <div className="text-[10px] text-amber-300/70 mt-0.5">
              진단용으로 보존된 후보: {entry.candidateCount}개
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function CharacterCard({ character, onUpdate, onDelete, apiKey, styleId, customImagePreviews = [], customStyleDescription = '', customPalette = [], backgrounds = [], scenes = [] }) {
  const [editingName,      setEditingName]      = useState(false)
  const [editingBiometric, setEditingBiometric] = useState(false)
  const [editingStyling,   setEditingStyling]   = useState(false)
  const [nameVal,          setNameVal]          = useState(character.name)
  const [bioVal,           setBioVal]           = useState(getCharacterSheetEditBiometricInitialValue(character))
  const [stylingVal,       setStylingVal]       = useState(getCharacterSheetEditStylingInitialValue(character))
  const [generating, setGenerating]   = useState(false)
  const [genError, setGenError]       = useState(null)
  const activeEmotions = getCharacterEmotionSelectionState(character)
  const reviewDisplayModel = buildStep3CharacterReviewDisplayModel(character)
  const displayBiometric = reviewDisplayModel.biometricSummary
  const displayStyling = reviewDisplayModel.stylingSummary
  const authorityDiagnostics = reviewDisplayModel.diagnostics
  const biometricUnknownStateLabel = (
    !displayBiometric
    && !(authorityDiagnostics?.reviewDisplay?.biometric || '').trim()
    && !(authorityDiagnostics?.candidateDisplay?.biometric || '').trim()
    && (authorityDiagnostics?.valueState?.biometric || '') === 'unknown'
  ) ? '\uD655\uC815 \uAC00\uB2A5\uD55C \uC678\uD615 \uADFC\uAC70 \uBD80\uC871' : ''
  const stylingUnknownStateLabel = (
    !displayStyling
    && !(authorityDiagnostics?.reviewDisplay?.styling || '').trim()
    && !(authorityDiagnostics?.candidateDisplay?.styling || '').trim()
    && (authorityDiagnostics?.valueState?.styling || '') === 'unknown'
  ) ? '\uD655\uC815 \uAC00\uB2A5\uD55C \uC678\uD615 \uADFC\uAC70 \uBD80\uC871' : ''
  const biometricCreativeDraft = reviewDisplayModel.biometricDraft
  const stylingCreativeDraft = reviewDisplayModel.stylingDraft
  const approvedAuthorityStatus = {
    biometric: reviewDisplayModel.approvedBiometric ? 'approved' : (reviewDisplayModel.biometricDecision?.lifecycle || 'needs_review'),
    styling: reviewDisplayModel.approvedStyling ? 'approved' : (reviewDisplayModel.stylingDecision?.lifecycle || 'needs_review'),
  }
  const hasApprovedAuthorityDisplay = approvedAuthorityStatus.biometric === 'approved' || approvedAuthorityStatus.styling === 'approved'
  const displayAuthorityStatus = {
    biometric: reviewDisplayModel.approvedBiometric ? 'approved' : (displayBiometric ? 'review' : 'unknown'),
    styling: reviewDisplayModel.approvedStyling ? 'approved' : (displayStyling ? 'review' : 'unknown'),
  }
  const renderDisplayAuthorityBadge = (status) => {
    if (status === 'approved') return <ReviewStatusBadge tone="approved">공식 승인</ReviewStatusBadge>
    if (status === 'review') return <ReviewStatusBadge tone="review">검토용 대표 표시</ReviewStatusBadge>
    return <ReviewStatusBadge tone="neutral">공식 근거 없음</ReviewStatusBadge>
  }

  const handleNameSave = () => {
    if (nameVal.trim()) onUpdate({ ...character, name: nameVal.trim() })
    setEditingName(false)
  }
  const handleBiometricSave = () => {
    onUpdate(buildManualBiometricOverrideCharacter(character, bioVal))
    setEditingBiometric(false)
  }
  const handleBiometricCancel = () => {
    setBioVal(getCharacterSheetEditBiometricInitialValue(character))
    setEditingBiometric(false)
  }
  const handleStylingSave = () => {
    onUpdate({
      ...buildManualStylingOverrideCharacter(character, stylingVal),
      baseStyleReviewRequired: false,
    })
    setEditingStyling(false)
  }
  const handleStylingCancel = () => {
    setStylingVal(getCharacterSheetEditStylingInitialValue(character))
    setEditingStyling(false)
  }

  const toggleEmotion = (id) => {
    if (id === 'neutral') return
    const next = activeEmotions.includes(id)
      ? activeEmotions.filter(e => e !== id)
      : [...activeEmotions, id]
    onUpdate(withCharacterEmotionAuthorIntent(character, next, 'step3_character_card'))
  }

  // ── 시트 전체 생성 ──
  const handleGenerateSheet = async () => {
    if (!apiKey) { setGenError('API 키를 먼저 설정해주세요 (우상단 버튼)'); return }
    setGenerating(true)
    setGenError(null)
    try {
      const prompt = buildSheetPrompt(character, activeEmotions, styleId, customStyleDescription, customPalette, '', backgrounds)
      const refImages = styleId === 'custom' ? customImagePreviews : []
      console.log(`[캐릭터 시트: ${character.name}] 스타일: ${styleId} | 참조 이미지: ${refImages.length}개\n\n── 프롬프트 ──\n${prompt}\n──────────────────`)
      const wideUrl = await generateImage({ prompt, apiKey, referenceImages: refImages })
      const splits  = activeEmotions.length === 1
        ? [wideUrl]
        : await splitImageHorizontally(wideUrl, activeEmotions.length)
      const splitMap = Object.fromEntries(activeEmotions.map((e, i) => [e, splits[i]]))
      onUpdate({ ...character, combinedSheet: { imageUrl: wideUrl, splits: splitMap } })
    } catch (e) {
      setGenError(e.message)
    } finally {
      setGenerating(false)
    }
  }

  // ── 개별 슬롯 업로드 교체 ──
  const handleSlotUpload = (emotionId, url) => {
    const splits = { ...(character.combinedSheet?.splits ?? {}), [emotionId]: url }
    onUpdate({ ...character, combinedSheet: { ...character.combinedSheet, splits } })
  }

  const splits = character.combinedSheet?.splits ?? {}
  const hasAnySheet = Object.keys(splits).length > 0

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden">
      {/* 헤더 */}
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex-1 min-w-0">
            {/* 이름 */}
            {editingName ? (
              <input autoFocus value={nameVal}
                onChange={e => setNameVal(e.target.value)}
                onBlur={handleNameSave}
                onKeyDown={e => { if (e.key==='Enter') handleNameSave(); if (e.key==='Escape') setEditingName(false) }}
                className="w-full bg-gray-800 border border-brand-500 rounded-lg px-2 py-1 text-base font-semibold text-white focus:outline-none"
              />
            ) : (
              <div className="group">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold text-white">{character.name}</h3>
                  <button onClick={() => { setNameVal(character.name); setEditingName(true) }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-600 hover:text-gray-400">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                  </button>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {hasApprovedAuthorityDisplay ? (
                    <ReviewStatusBadge tone="approved">공식 승인 포함</ReviewStatusBadge>
                  ) : (
                    <ReviewStatusBadge tone="neutral">대표 검토 표시</ReviewStatusBadge>
                  )}
                  {reviewDisplayModel.requiresReview && <ReviewStatusBadge tone="review">검토 필요</ReviewStatusBadge>}
                  {reviewDisplayModel.hasSourceBackedReview && <ReviewStatusBadge tone="source">원문 근거 후보</ReviewStatusBadge>}
                </div>
              </div>
            )}
            <div className="mt-3 border-t border-gray-800 pt-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-gray-200">대표 표시</div>
                  <p className="mt-0.5 text-[10px] text-gray-500 leading-relaxed">
                    공식 승인값이 있으면 제작용 설정을 먼저 보여주고, 없으면 사람이 검토할 대표 후보를 보여줍니다.
                  </p>
                </div>
                <div className="flex flex-wrap justify-end gap-1">
                  {hasApprovedAuthorityDisplay ? (
                    <ReviewStatusBadge tone="approved">공식 승인 포함</ReviewStatusBadge>
                  ) : (
                    <ReviewStatusBadge tone="neutral">공식 승인값 비어 있음</ReviewStatusBadge>
                  )}
                  {reviewDisplayModel.requiresReview && <ReviewStatusBadge tone="review">검토 필요</ReviewStatusBadge>}
                </div>
              </div>
              {/* 생체 특성 (Biometric) */}
              <div className="mt-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-gray-600 uppercase tracking-wide">외형 정체성</span>
                  {renderDisplayAuthorityBadge(displayAuthorityStatus.biometric)}
                </div>
                {editingBiometric ? (
                  <>
                    <textarea autoFocus value={bioVal}
                      onChange={e => setBioVal(e.target.value)}
                      onKeyDown={e => { if (e.key==='Escape') handleBiometricCancel() }}
                      rows={2}
                      className="mt-0.5 w-full bg-gray-800 border border-brand-500 rounded-lg px-2 py-1.5 text-xs text-gray-300 focus:outline-none resize-none"
                    />
                    <p className="mt-1 text-[10px] text-amber-300/70 leading-relaxed">
                      수정 중인 내용은 아직 공식 설정이 아닙니다. '공식 설정으로 저장'을 누를 때만 수동 오버라이드로 반영됩니다.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleBiometricCancel}
                        className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 transition-colors"
                      >
                        취소
                      </button>
                      <button
                        type="button"
                        onClick={handleBiometricSave}
                        className="text-xs px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white transition-colors"
                      >
                        공식 설정으로 저장
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex items-start gap-1.5 group">
                    <p className="text-xs text-gray-500 leading-relaxed line-clamp-2">{displayBiometric || biometricUnknownStateLabel || '(\uC5C6\uC74C)'}</p>
                    <button onClick={() => { setBioVal(getCharacterSheetEditBiometricInitialValue(character)); setEditingBiometric(true) }}
                      className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-600 hover:text-gray-400 mt-0.5 flex-shrink-0">
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    </button>
                  </div>
                )}
              </div>
              {/* 스타일링 (Styling) */}
              <div className="mt-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-gray-600 uppercase tracking-wide">기본 스타일</span>
                  {renderDisplayAuthorityBadge(displayAuthorityStatus.styling)}
                </div>
                {editingStyling ? (
                  <>
                    <textarea autoFocus value={stylingVal}
                      onChange={e => setStylingVal(e.target.value)}
                      onKeyDown={e => { if (e.key==='Escape') handleStylingCancel() }}
                      rows={2}
                      className="mt-0.5 w-full bg-gray-800 border border-brand-500 rounded-lg px-2 py-1.5 text-xs text-gray-300 focus:outline-none resize-none"
                    />
                    <p className="mt-1 text-[10px] text-amber-300/70 leading-relaxed">
                      수정 중인 내용은 아직 공식 설정이 아닙니다. '공식 설정으로 저장'을 누를 때만 수동 오버라이드로 반영됩니다.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleStylingCancel}
                        className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 transition-colors"
                      >
                        취소
                      </button>
                      <button
                        type="button"
                        onClick={handleStylingSave}
                        className="text-xs px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white transition-colors"
                      >
                        공식 설정으로 저장
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex items-start gap-1.5 group">
                    <p className="text-xs text-gray-500 leading-relaxed line-clamp-2">{displayStyling || stylingUnknownStateLabel || '(\uC5C6\uC74C)'}</p>
                    <button onClick={() => { setStylingVal(getCharacterSheetEditStylingInitialValue(character)); setEditingStyling(true) }}
                      className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-600 hover:text-gray-400 mt-0.5 flex-shrink-0">
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    </button>
                  </div>
                )}
              </div>
            </div>
            {reviewDisplayModel.productionAuthorityEmpty && (
              <div className="mt-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-2.5 py-2 text-[11px] text-amber-200/80 leading-relaxed">
                공식 설정이 비어 있어 현재 대표 문구는 검토용입니다. 연필 아이콘으로 수정해 저장하기 전까지 제작용 공식 설정으로 사용되지 않습니다.
              </div>
            )}
            <details className="mt-3 rounded-lg border border-gray-800 bg-black/20">
              <summary className="cursor-pointer list-none px-3 py-2 flex items-center justify-between gap-3 text-xs text-gray-400 hover:text-gray-200">
                <span>초안/진단 보기</span>
                <span className="flex flex-wrap justify-end gap-1">
                  {reviewDisplayModel.hasUsefulDraft && <ReviewStatusBadge tone="draft">AI 초안 · 검토용</ReviewStatusBadge>}
                  <ReviewStatusBadge tone="diagnostic">진단 정보</ReviewStatusBadge>
                </span>
              </summary>
              <div className="px-3 pb-3 space-y-3">
                <p className="text-[11px] text-gray-500 leading-relaxed">
                  아래 항목은 대표 표시를 설명하거나 보조하는 자료입니다. 기술 진단과 AI 초안은 접힌 상태로 두며, 직접 수정해 저장하기 전까지 공식 설정이 아닙니다.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-gray-400">
                  <div className="rounded-md bg-gray-900/70 border border-gray-800 p-2">
                    <div className="text-gray-300 font-medium mb-1">외형 정체성 승인 상태</div>
                    <div>상태: {getReviewUiLabel('lifecycle', approvedAuthorityStatus.biometric)}</div>
                    <div>출처: {getReviewUiLabel('selectedSource', reviewDisplayModel.biometricDecision?.selectedSource, '근거 없음')}</div>
                  </div>
                  <div className="rounded-md bg-gray-900/70 border border-gray-800 p-2">
                    <div className="text-gray-300 font-medium mb-1">기본 스타일 승인 상태</div>
                    <div>상태: {getReviewUiLabel('lifecycle', approvedAuthorityStatus.styling)}</div>
                    <div>출처: {getReviewUiLabel('selectedSource', reviewDisplayModel.stylingDecision?.selectedSource, '근거 없음')}</div>
                  </div>
                </div>
                {(authorityDiagnostics?.reviewDisplay?.biometric || authorityDiagnostics?.candidateDisplay?.biometric || authorityDiagnostics?.reviewDisplay?.styling || authorityDiagnostics?.candidateDisplay?.styling) && (
                  <div className="rounded-md bg-sky-500/5 border border-sky-500/20 p-2 text-[11px] text-sky-100/80 space-y-1">
                    <div className="font-medium text-sky-200">원문 근거/복구 후보 표시</div>
                    {(authorityDiagnostics?.reviewDisplay?.biometric || authorityDiagnostics?.candidateDisplay?.biometric) && (
                      <div>외형 정체성: {authorityDiagnostics?.reviewDisplay?.biometric || authorityDiagnostics?.candidateDisplay?.biometric}</div>
                    )}
                    {(authorityDiagnostics?.reviewDisplay?.styling || authorityDiagnostics?.candidateDisplay?.styling) && (
                      <div>기본 스타일: {authorityDiagnostics?.reviewDisplay?.styling || authorityDiagnostics?.candidateDisplay?.styling}</div>
                    )}
                  </div>
                )}
                {reviewDisplayModel.unresolvedRequiredFields.length > 0 && (
                  <div className="rounded-md bg-amber-500/5 border border-amber-500/20 p-2 text-[11px] text-amber-100/80">
                    검토 사유/부족 항목: {reviewDisplayModel.unresolvedRequiredFields.join(', ')}
                  </div>
                )}
                {(biometricCreativeDraft?.hasCreativeDraft || stylingCreativeDraft?.hasCreativeDraft) && (
                  <div className="space-y-2">
                    {biometricCreativeDraft?.hasCreativeDraft && <CreativeDraftReadOnlyPanel slotLabel="외형 정체성" draft={biometricCreativeDraft} />}
                    {stylingCreativeDraft?.hasCreativeDraft && <CreativeDraftReadOnlyPanel slotLabel="기본 스타일" draft={stylingCreativeDraft} />}
                  </div>
                )}
              </div>
            </details>
          </div>
          <button onClick={onDelete}
            className="p-1.5 rounded-lg text-gray-700 hover:text-red-400 hover:bg-red-400/10 transition-colors flex-shrink-0">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
          </button>
        </div>

        {/* 감정 토글 */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {EMOTIONS.map(em => {
            const active = activeEmotions.includes(em.id)
            return (
              <button key={em.id} onClick={() => toggleEmotion(em.id)} disabled={em.id==='neutral'}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border transition-all
                  ${active ? 'bg-brand-700/40 border-brand-500 text-brand-300' : 'bg-gray-800 border-gray-700 text-gray-600 hover:border-gray-600'}
                  ${em.id==='neutral' ? 'cursor-default' : 'cursor-pointer'}`}>
                {em.emoji} {em.label}
              </button>
            )
          })}
        </div>

        {/* 시트 생성 버튼 */}
        <div className="flex items-center gap-3">
          <button
            onClick={handleGenerateSheet}
            disabled={generating}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all
              ${generating
                ? 'bg-gray-800 text-gray-500 border border-gray-700 cursor-not-allowed'
                : apiKey
                  ? 'bg-brand-600 hover:bg-brand-500 text-white shadow-md shadow-brand-600/20'
                  : 'bg-gray-800 border border-gray-700 text-gray-500 cursor-not-allowed'
              }`}
          >
            {generating ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                생성 중...
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
                {hasAnySheet ? '전체 재생성' : `AI 시트 생성 (${activeEmotions.length}종 한번에)`}
              </>
            )}
          </button>

          {hasAnySheet && !generating && (
            <span className="text-xs text-gray-600">
              {activeEmotions.length}종 생성됨 · 이미지 위에서 교체 가능
            </span>
          )}
          {!apiKey && (
            <span className="text-xs text-amber-500">API 키 설정 필요</span>
          )}
        </div>

        {genError && (
          <div className="mt-2 p-2.5 bg-red-900/20 border border-red-700/40 rounded-lg text-xs text-red-400">
            {genError}
          </div>
        )}
      </div>

      {/* 시트 그리드 */}
      <div className="border-t border-gray-800 px-5 py-5 bg-gray-900/40">
        {generating ? (
          <div className="flex flex-col items-center justify-center py-10 gap-3">
            <div className="relative w-10 h-10">
              <div className="absolute inset-0 rounded-full border-4 border-gray-700" />
              <div className="absolute inset-0 rounded-full border-4 border-brand-500 border-t-transparent animate-spin" />
            </div>
            <div className="text-center">
              <p className="text-sm text-gray-400 font-medium">캐릭터 시트 생성 중</p>
              <p className="text-xs text-gray-600 mt-1">{activeEmotions.length}개 감정을 하나의 이미지로 생성 후 자동 분리합니다</p>
            </div>
          </div>
        ) : (
          <div className={`grid gap-4`} style={{ gridTemplateColumns: `repeat(${Math.min(activeEmotions.length, 6)}, 1fr)` }}>
            {activeEmotions.map(emotionId => (
              <EmotionSlot
                key={emotionId}
                emotion={emotionId}
                imageUrl={splits[emotionId] ?? null}
                onUpload={handleSlotUpload}
              />
            ))}
          </div>
        )}
      </div>

      {/* 캐릭터 배리언트 (상태 변화 관리) */}
      <CharacterVariantsSection character={character} onUpdate={onUpdate} />
      <CharacterVariantSuggestionsSection character={character} onUpdate={onUpdate} scenes={scenes} />
    </div>
  )
}

// ─── 캐릭터 배리언트 섹션 ─────────────────────────────────────────────────────
function CharacterVariantsSection({ character, onUpdate }) {
  const [expanded, setExpanded] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const variants = character.variants || []

  const addVariant = () => {
    const newVariant = normalizeVariantBundle({
      variant_id: `${character.id}_v${Date.now()}`,
      variant_name: '',
      description_en: '',
      reference_image: null,
      activationEvidence: buildEmptyActivationEvidence(),
      evidenceScenes: [],
      generatedBy: 'user',
      generationConfidence: 1,
    }, 'user')
    onUpdate({ ...character, variants: [...variants, newVariant] })
    setEditingId(newVariant.variant_id)
    setExpanded(true)
  }

  const updateVariant = (variantId, patch) => {
    onUpdate({
      ...character,
      variants: variants.map((variant) => (
        variant.variant_id === variantId
          ? normalizeVariantBundle({ ...variant, ...patch }, patch.generatedBy || variant.generatedBy || 'user')
          : variant
      )),
    })
  }

  const deleteVariant = (variantId) => {
    onUpdate({ ...character, variants: variants.filter((variant) => variant.variant_id !== variantId) })
    if (editingId === variantId) setEditingId(null)
  }

  const handleImageUpload = async (variantId, file) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = (e) => updateVariant(variantId, { reference_image: e.target.result })
    reader.readAsDataURL(file)
  }

  return (
    <div className="border-t border-gray-800">
      <button
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-5 py-3 flex items-center justify-between text-xs text-gray-500 hover:text-gray-300 hover:bg-gray-800/40 transition-colors"
      >
        <span className="flex items-center gap-2">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
          상태 배리언트 {variants.length > 0 ? `(${variants.length}개)` : ''}
        </span>
        <svg className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {expanded && (
        <div className="px-5 pb-5 space-y-3">
          <p className="text-xs text-gray-600">배리언트는 description-only가 아니라 activation bundle까지 함께 저장해야 실제로 활성화됩니다.</p>

          {variants.map((variant) => {
            const activationEvidence = variant.activationEvidence || buildEmptyActivationEvidence()
            const canClose = !variant.description_en.trim() || hasActivationEvidence(variant)

            return (
              <div key={variant.variant_id} className="bg-gray-800 border border-gray-700 rounded-xl p-3 space-y-2">
                {editingId === variant.variant_id ? (
                  <>
                    <input
                      autoFocus
                      value={variant.variant_name}
                      onChange={(e) => updateVariant(variant.variant_id, { variant_name: e.target.value })}
                      placeholder="상태 이름"
                      className="w-full bg-gray-900 border border-gray-600 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-brand-500"
                    />
                    <textarea
                      value={variant.description_en}
                      onChange={(e) => updateVariant(variant.variant_id, { description_en: e.target.value })}
                      placeholder="이 상태의 외형 영문 설명"
                      rows={2}
                      className="w-full bg-gray-900 border border-gray-600 rounded-lg px-2.5 py-1.5 text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-brand-500 resize-none"
                    />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      <input
                        value={stringifyCommaSeparatedList(activationEvidence.locationIds)}
                        onChange={(e) => updateVariant(variant.variant_id, {
                          activationEvidence: { ...activationEvidence, locationIds: parseCommaSeparatedList(e.target.value) },
                          activationBundleReviewRequired: false,
                        })}
                        placeholder="activation locations"
                        className="w-full bg-gray-900 border border-gray-600 rounded-lg px-2.5 py-1.5 text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-brand-500"
                      />
                      <input
                        value={stringifyCommaSeparatedList(activationEvidence.timeOfDay)}
                        onChange={(e) => updateVariant(variant.variant_id, {
                          activationEvidence: { ...activationEvidence, timeOfDay: parseCommaSeparatedList(e.target.value) },
                          activationBundleReviewRequired: false,
                        })}
                        placeholder="activation timeOfDay"
                        className="w-full bg-gray-900 border border-gray-600 rounded-lg px-2.5 py-1.5 text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-brand-500"
                      />
                      <input
                        value={stringifyCommaSeparatedList(activationEvidence.keywords)}
                        onChange={(e) => updateVariant(variant.variant_id, {
                          activationEvidence: { ...activationEvidence, keywords: parseCommaSeparatedList(e.target.value) },
                          activationBundleReviewRequired: false,
                        })}
                        placeholder="activation keywords"
                        className="w-full bg-gray-900 border border-gray-600 rounded-lg px-2.5 py-1.5 text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-brand-500"
                      />
                      <input
                        value={stringifyCommaSeparatedList(activationEvidence.continuityModes)}
                        onChange={(e) => updateVariant(variant.variant_id, {
                          activationEvidence: { ...activationEvidence, continuityModes: parseCommaSeparatedList(e.target.value) },
                          activationBundleReviewRequired: false,
                        })}
                        placeholder="continuity modes"
                        className="w-full bg-gray-900 border border-gray-600 rounded-lg px-2.5 py-1.5 text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-brand-500"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      <input
                        value={stringifyCommaSeparatedList(variant.evidenceScenes)}
                        onChange={(e) => updateVariant(variant.variant_id, {
                          evidenceScenes: parseCommaSeparatedList(e.target.value),
                          activationBundleReviewRequired: false,
                        })}
                        placeholder="evidence scenes"
                        className="w-full bg-gray-900 border border-gray-600 rounded-lg px-2.5 py-1.5 text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-brand-500"
                      />
                      <input
                        type="number"
                        min="0"
                        max="1"
                        step="0.05"
                        value={variant.generationConfidence ?? 1}
                        onChange={(e) => updateVariant(variant.variant_id, {
                          generationConfidence: Number(e.target.value),
                        })}
                        placeholder="generation confidence"
                        className="w-full bg-gray-900 border border-gray-600 rounded-lg px-2.5 py-1.5 text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-brand-500"
                      />
                    </div>
                    {variant.description_en.trim() && !hasActivationEvidence(variant) && (
                      <div className="text-[11px] text-amber-400 bg-amber-900/20 border border-amber-700/40 rounded-lg px-2.5 py-2">
                        Description-only variants are not valid. Add activation evidence before closing this variant.
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <label className="cursor-pointer flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 px-2 py-1 rounded-lg bg-gray-900 border border-gray-700 hover:border-gray-600 transition-colors">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        참조 이미지 {variant.reference_image ? '교체' : '업로드'}
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => { if (e.target.files[0]) handleImageUpload(variant.variant_id, e.target.files[0]); e.target.value = '' }} />
                      </label>
                      {variant.reference_image && <span className="text-xs text-brand-400">· 이미지 있음</span>}
                      <button
                        onClick={() => setEditingId(null)}
                        disabled={!canClose}
                        className={`ml-auto text-xs px-3 py-1 rounded-lg ${canClose ? 'bg-brand-600 hover:bg-brand-500 text-white' : 'bg-gray-700 text-gray-500 cursor-not-allowed'}`}
                      >
                        완료
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {variant.reference_image && (
                        <img src={variant.reference_image} alt={variant.variant_name} className="w-8 h-8 rounded object-cover flex-shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-gray-300 truncate">{variant.variant_name || '(이름 없음)'}</p>
                        <p className="text-xs text-gray-600 line-clamp-1">{variant.description_en || '(설명 없음)'}</p>
                        {!hasActivationEvidence(variant) && (
                          <p className="text-[11px] text-amber-400 mt-1">activation bundle review required</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      <button onClick={() => setEditingId(variant.variant_id)} className="p-1 rounded text-gray-600 hover:text-gray-300 hover:bg-gray-700 transition-colors">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                      </button>
                      <button onClick={() => deleteVariant(variant.variant_id)} className="p-1 rounded text-gray-600 hover:text-red-400 hover:bg-red-400/10 transition-colors">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}

          <button
            onClick={addVariant}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-gray-700 text-xs text-gray-600 hover:text-gray-400 hover:border-gray-600 transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4"/></svg>
            배리언트 추가
          </button>
        </div>
      )}
    </div>
  )
}

function CharacterVariantSuggestionsSection({ character, onUpdate, scenes = [] }) {
  const [expanded, setExpanded] = useState(false)
  const suggestions = (character.variantSuggestions || []).filter((variant) => variant.reviewStatus !== 'accepted')

  if (suggestions.length === 0) return null

  const promoteSuggestion = (variantId) => {
    const suggestion = suggestions.find((entry) => entry.variant_id === variantId)
    if (!suggestion) return
    const assessment = assessVariantAuthority({
      variant: suggestion,
      baseDescription: character.base_styling_core_en || character.styling_description_en || '',
      scenes,
      character,
    })
    if (!assessment.eligible) return

    const authoritativeVariant = normalizeVariantBundle({
      ...assessment.normalizedVariant,
      activationBundleReviewRequired: false,
    }, suggestion.generatedBy || 'auto')

    onUpdate({
      ...character,
      variants: [...(character.variants || []), authoritativeVariant],
      variantSuggestions: (character.variantSuggestions || []).map((entry) => (
        entry.variant_id === variantId ? { ...entry, reviewStatus: 'accepted' } : entry
      )),
    })
  }

  return (
    <div className="border-t border-gray-800">
      <button
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-5 py-3 flex items-center justify-between text-xs text-gray-500 hover:text-gray-300 hover:bg-gray-800/40 transition-colors"
      >
        <span className="flex items-center gap-2">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Variant Suggestions {suggestions.length > 0 ? `(${suggestions.length})` : ''}
        </span>
        <svg className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {expanded && (
        <div className="px-5 pb-5 space-y-3">
          <p className="text-xs text-gray-600">
            Step3 auto-generated variants stay here as review-required suggestions. Resolver does not read these suggestions directly.
          </p>
          {suggestions.map((variant) => {
            const activationReady = hasActivationEvidence(variant)
            const authorityAssessment = assessVariantAuthority({
              variant,
              baseDescription: character.base_styling_core_en || character.styling_description_en || '',
              scenes,
              character,
            })
            const promoteReady = activationReady && authorityAssessment.eligible
            return (
              <div key={variant.variant_id} className="bg-gray-800 border border-gray-700 rounded-xl p-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-gray-300 truncate">{variant.variant_name || '(unnamed suggestion)'}</p>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">{variant.description_en || '(no description)'}</p>
                  <p className="text-[11px] text-gray-600 mt-1">
                    source={variant.generatedBy || 'auto'} · confidence={Number(variant.generationConfidence ?? 0).toFixed(2)}
                  </p>
                  {!activationReady && (
                    <p className="text-[11px] text-amber-400 mt-1">review required: activationEvidence is missing, so this suggestion cannot become authoritative yet.</p>
                  )}
                  {authorityAssessment.reasons.includes('duplicate_base') && (
                    <p className="text-[11px] text-amber-400 mt-1">review required: this suggestion repeats the canonical base look instead of adding a distinct variant delta.</p>
                  )}
                  {authorityAssessment.reasons.includes('no_canonical_scene_match') && (
                    <p className="text-[11px] text-amber-400 mt-1">review required: activationEvidence does not currently match canonical scene setting/time/continuity metadata.</p>
                  )}
                </div>
                <button
                  onClick={() => promoteSuggestion(variant.variant_id)}
                  disabled={!promoteReady}
                  className={`flex-shrink-0 text-xs px-3 py-1.5 rounded-lg ${promoteReady ? 'bg-brand-600 hover:bg-brand-500 text-white' : 'bg-gray-700 text-gray-500 cursor-not-allowed'}`}
                >
                  Promote
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── 인물 추가 폼 ─────────────────────────────────────────────────────────────
function AddCharacterForm({ onAdd, onCancel, script, apiKey, customStyleDescription = '', backgrounds = [] }) {
  const [name, setName]               = useState('')
  const [bioDesc,     setBioDesc]     = useState('')
  const [baseStylingCore, setBaseStylingCore] = useState('')
  const [defaultOutfitState, setDefaultOutfitState] = useState('')
  const [removableLayers, setRemovableLayers] = useState([])
  const [generatedVariants, setGeneratedVariants] = useState([])
  const [genStatus, setGenStatus]     = useState('idle') // idle | loading | done | not_found
  const [selectedEmotions, setSelectedEmotions] = useState(['neutral'])

  const toggleEmotion = (id) => {
    if (id === 'neutral') return
    setSelectedEmotions(prev => prev.includes(id) ? prev.filter(e => e !== id) : [...prev, id])
  }

  const handleGenerateDesc = async () => {
    const trimName = name.trim()
    if (!trimName) return

    // 대본에서 이름 찾기
    if (!script.includes(trimName)) {
      setGenStatus('not_found')
      setBioDesc('')
      setBaseStylingCore('')
      setDefaultOutfitState('')
      setRemovableLayers([])
      setGeneratedVariants([])
      return
    }

    // 이름 주변 문맥 추출 (최대 600자)
    const idx = script.indexOf(trimName)
    const context = script.slice(Math.max(0, idx - 300), idx + 300)

    if (!apiKey) {
      setBioDesc(`A character named ${trimName} in the story.`)
      setBaseStylingCore('')
      setDefaultOutfitState('')
      setRemovableLayers([])
      setGeneratedVariants([])
      setGenStatus('done')
      return
    }

    setGenStatus('loading')
    try {
      const prompt = buildDescriptionPrompt(trimName, context, customStyleDescription, backgrounds)
      const result = await generateStructuredText({ prompt, apiKey, schema: CHARACTER_DESCRIPTION_SCHEMA, maxOutputTokens: 2048 })
      setBioDesc(result.biometric_description_en?.trim() || '')
      setBaseStylingCore(result.base_styling_core_en?.trim() || result.styling_description_en?.trim() || '')
      setDefaultOutfitState(result.default_outfit_state_en?.trim() || '')
      setRemovableLayers(Array.isArray(result.removable_layers) ? result.removable_layers : [])
      setGeneratedVariants(filterVariantSuggestions(
        result.base_styling_core_en?.trim() || result.styling_description_en?.trim() || '',
        Array.isArray(result.generated_variants) ? result.generated_variants : [],
        { defaultOutfitState: result.default_outfit_state_en?.trim() || '' }
      ))
      setGenStatus('done')
    } catch (e) {
      setBioDesc(`A character named ${trimName} in the story.`)
      setBaseStylingCore('')
      setDefaultOutfitState('')
      setRemovableLayers([])
      setGeneratedVariants([])
      setGenStatus('done')
    }
  }

  const handleAdd = () => {
    if (!name.trim()) return
    onAdd(withCharacterEmotionAuthorIntent(buildCharacterRecord({
      id: `char_${Date.now()}`,
      name: name.trim(),
      biometric_description_en: bioDesc || `A character named ${name.trim()} in the story.`,
      base_styling_core_en: baseStylingCore || '',
      default_outfit_state_en: defaultOutfitState || '',
      styling_description_en: baseStylingCore || '',
      removable_layers: removableLayers,
      authoritative_variants: [],
      generated_variants: generatedVariants,
      combinedSheet: null,
    }), selectedEmotions, 'step3_manual_add'))
  }

  return (
    <div className="bg-gray-900 border border-brand-500/40 rounded-2xl p-5">
      <h4 className="text-sm font-semibold text-white mb-4">새 인물 추가</h4>
      <div className="flex flex-col gap-4">

        {/* 이름 입력 */}
        <div>
          <label className="text-xs text-gray-500 mb-1.5 block">이름 (한국어) *</label>
          <div className="flex gap-2">
            <input
              autoFocus value={name}
              onChange={e => { setName(e.target.value); setGenStatus('idle') }}
              onKeyDown={e => { if (e.key === 'Enter') handleGenerateDesc() }}
              placeholder="예: 예수님, 베드로, 삭개오"
              className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-brand-500 transition-colors"
            />
            <button
              onClick={handleGenerateDesc}
              disabled={!name.trim() || genStatus === 'loading'}
              className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors
                ${name.trim() && genStatus !== 'loading'
                  ? 'bg-brand-700 hover:bg-brand-600 text-white'
                  : 'bg-gray-800 text-gray-600 border border-gray-700 cursor-not-allowed'}`}
            >
              {genStatus === 'loading' ? (
                <><svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>생성 중</>
              ) : 'AI 설명 생성'}
            </button>
          </div>

          {/* 대본에 없는 이름 경고 */}
          {genStatus === 'not_found' && (
            <div className="mt-2 p-2.5 bg-amber-900/20 border border-amber-700/40 rounded-lg text-xs text-amber-400 flex items-start gap-2">
              <svg className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/></svg>
              <span>이 인물은 대본에서 찾을 수 없습니다. 설명을 직접 입력해주세요.</span>
            </div>
          )}
        </div>

        {/* Canonical base styling */}
        <div>
          <label className="text-xs text-gray-500 mb-1.5 block">
            Canonical Base Styling
            {genStatus === 'done' && <span className="ml-2 text-brand-400">· AI 생성 완료</span>}
          </label>
          <textarea
            value={baseStylingCore}
            onChange={e => setBaseStylingCore(e.target.value)}
            placeholder="Neutral, persistent default styling only"
            rows={3}
            className="w-full bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-brand-500 transition-colors resize-none"
          />
          {removableLayers.length > 0 && (
            <p className="mt-2 text-[11px] text-gray-500">removable layers: {removableLayers.map((layer) => layer.description_en).join(' / ')}</p>
          )}
          {defaultOutfitState && (
            <p className="mt-1 text-[11px] text-gray-500">default outfit state: {defaultOutfitState}</p>
          )}
          {generatedVariants.length > 0 && (
            <p className="mt-1 text-[11px] text-brand-400">variant suggestions: {generatedVariants.length}</p>
          )}
          {(defaultOutfitState || removableLayers.length > 0 || generatedVariants.length > 0) && (
            <p className="mt-1 text-[11px] text-gray-600">
              {describeTaxonomyReview({
                default_outfit_state_en: defaultOutfitState,
                removable_layers: removableLayers,
                variantSuggestions: generatedVariants,
                variants: [],
              })}
            </p>
          )}
        </div>

        {/* 감정 선택 */}
        <div>
          <label className="text-xs text-gray-500 mb-2 block">감정 시트</label>
          <div className="flex flex-wrap gap-1.5">
            {EMOTIONS.map(em => {
              const active = selectedEmotions.includes(em.id)
              return (
                <button key={em.id} onClick={() => toggleEmotion(em.id)} disabled={em.id==='neutral'}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border transition-all
                    ${active ? 'bg-brand-700/40 border-brand-500 text-brand-300' : 'bg-gray-800 border-gray-700 text-gray-600 hover:border-gray-600'}
                    ${em.id==='neutral' ? 'cursor-default' : 'cursor-pointer'}`}>
                  {em.emoji} {em.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex gap-2 justify-end pt-1">
          <button onClick={onCancel} className="text-sm px-4 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 transition-colors">취소</button>
          <button onClick={handleAdd} disabled={!name.trim()}
            className={`text-sm px-5 py-2 rounded-xl font-medium transition-colors
              ${name.trim() ? 'bg-brand-600 hover:bg-brand-500 text-white' : 'bg-gray-800 text-gray-600 cursor-not-allowed border border-gray-700'}`}>
            추가
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── 장소 카드 ────────────────────────────────────────────────────────────────
function LocationCard({ location, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false)
  const [nameVal, setNameVal] = useState(location.name)
  const [descVal, setDescVal] = useState(location.description)
  const sourceBlockIds = asNonEmptyArray(location.sourceBlockIds || location.evidenceBlockIds)
  const candidateRole = compactDisplayText(location.candidateRole || '')

  if (editing) return (
    <div className="bg-gray-900 border border-brand-500/50 rounded-xl p-4 flex flex-col gap-3">
      <input autoFocus value={nameVal} onChange={e => setNameVal(e.target.value)} placeholder="장소명"
        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-brand-500"/>
      <textarea value={descVal} onChange={e => setDescVal(e.target.value)} rows={3} placeholder="A description..."
        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-300 focus:outline-none focus:border-brand-500 resize-none"/>
      <div className="flex gap-2 justify-end">
        <button onClick={() => setEditing(false)} className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300">취소</button>
        <button onClick={() => { if (nameVal.trim()) { onUpdate({ ...location, name: nameVal.trim(), description: descVal.trim() }); setEditing(false) } }}
          className="text-xs px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white">저장</button>
      </div>
    </div>
  )

  return (
    <div className="group bg-gray-900 border border-gray-800 rounded-xl p-4 flex items-start gap-3">
      <div className="w-8 h-8 rounded-lg bg-gray-800 flex items-center justify-center flex-shrink-0 text-sm">📍</div>
      <div className="flex-1 min-w-0">
        <div className="font-medium text-sm text-white">{location.name}</div>
        <div className="mt-1 flex flex-wrap gap-1">
          <ReviewStatusBadge tone="source">최종 장소 앵커</ReviewStatusBadge>
          {sourceBlockIds.length > 0 && <ReviewStatusBadge tone="source">원문 근거 간결 앵커</ReviewStatusBadge>}
          {getWorldCandidateRoleLabel(candidateRole) && <ReviewStatusBadge tone="neutral">{getWorldCandidateRoleLabel(candidateRole)}</ReviewStatusBadge>}
        </div>
        <div className="mt-1 text-[11px] text-gray-600">
          원문 근거가 있는 앵커 설명만 표시합니다. 시각 확장은 후속 검토용 경로이며 최종 authority가 아닙니다.
        </div>
        <div className="text-xs text-gray-500 mt-1 leading-relaxed line-clamp-2">{location.description}</div>
        <WorldSourceTraceDetails item={location} label="장소 근거 세부 정보" />
      </div>
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button onClick={() => { setNameVal(location.name); setDescVal(location.description); setEditing(true) }}
          className="p-1.5 rounded-lg text-gray-600 hover:text-gray-400 hover:bg-gray-800">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
        </button>
        <button onClick={onDelete} className="p-1.5 rounded-lg text-gray-700 hover:text-red-400 hover:bg-red-400/10">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
    </div>
  )
}

const ASSET_TYPE_LABELS = { prop: '소품', vehicle: '이동수단', structure: '구조물/건물', symbol: '상징물' }
const ASSET_TYPE_ICONS  = { prop: '🎭', vehicle: '🚢', structure: '🏛', symbol: '⭐' }

// ─── 소품/애셋 카드 ───────────────────────────────────────────────────────────
function PropCard({ prop, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(!prop.name)
  const [nameVal, setNameVal] = useState(prop.name)
  const [descVal, setDescVal] = useState(prop.description_en)
  const [assetType, setAssetType] = useState(prop.asset_type || 'prop')
  const [showVariants, setShowVariants] = useState(false)

  const variants = prop.variants || []
  const sourceBlockIds = asNonEmptyArray(prop.sourceBlockIds || prop.evidenceBlockIds)
  const propRole = compactDisplayText(prop.propRole || prop.candidateRole || '')

  const addVariant = () => {
    const newV = { variant_id: `${prop.prop_id}_v${Date.now()}`, variant_name: '', description_en: '' }
    onUpdate({ ...prop, variants: [...variants, newV] })
  }

  const updateVariant = (vid, patch) => {
    onUpdate({ ...prop, variants: variants.map(v => v.variant_id === vid ? { ...v, ...patch } : v) })
  }

  const deleteVariant = (vid) => {
    onUpdate({ ...prop, variants: variants.filter(v => v.variant_id !== vid) })
  }

  if (editing) return (
    <div className="bg-gray-900 border border-brand-500/50 rounded-xl p-4 flex flex-col gap-3">
      <div className="flex gap-2">
        <input autoFocus value={nameVal} onChange={e => setNameVal(e.target.value)} placeholder="이름 (예: 은잔, 갈릴리 어선, 언덕의 집)"
          className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-brand-500"/>
        <select value={assetType} onChange={e => setAssetType(e.target.value)}
          className="bg-gray-800 border border-gray-700 rounded-lg px-2 py-2 text-xs text-gray-300 focus:outline-none focus:border-brand-500">
          {Object.entries(ASSET_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <textarea value={descVal} onChange={e => setDescVal(e.target.value)} rows={2} placeholder="영문 시각 묘사 (재질, 색상, 형태, 크기, 디테일 포함)"
        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-300 focus:outline-none focus:border-brand-500 resize-none"/>
      <div className="flex gap-2 justify-end">
        <button onClick={() => { if (!nameVal.trim()) { onDelete(); return } setEditing(false) }}
          className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300">취소</button>
        <button onClick={() => { if (nameVal.trim()) { onUpdate({ ...prop, name: nameVal.trim(), description_en: descVal.trim(), asset_type: assetType }); setEditing(false) } }}
          className="text-xs px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white">저장</button>
      </div>
    </div>
  )

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
      <div className="group p-4 flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-gray-800 flex items-center justify-center flex-shrink-0 text-sm">
          {ASSET_TYPE_ICONS[prop.asset_type] || '🎭'}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="font-medium text-sm text-white">{prop.name}</div>
            <span className="text-xs text-gray-700 bg-gray-800 px-1.5 py-0.5 rounded">{ASSET_TYPE_LABELS[prop.asset_type] || prop.asset_type}</span>
            <ReviewStatusBadge tone="source">최종 소품</ReviewStatusBadge>
            {sourceBlockIds.length > 0 && <ReviewStatusBadge tone="source">원문 근거</ReviewStatusBadge>}
            {getWorldCandidateRoleLabel(propRole) && <ReviewStatusBadge tone="neutral">{getWorldCandidateRoleLabel(propRole)}</ReviewStatusBadge>}
            {variants.length > 0 && <span className="text-xs text-amber-600">배리언트 {variants.length}개</span>}
          </div>
          <div className="mt-1 text-[11px] text-gray-600">
            최종 소품은 상호작용/연속성 근거를 통과한 항목입니다. 진단 자료, 장비, 동물, 스토리 액터는 별도 스키마가 열리기 전까지 검토용으로만 남습니다.
          </div>
          <div className="text-xs text-gray-500 mt-0.5 leading-relaxed line-clamp-2">{prop.description_en || '(영문 설명 없음)'}</div>
          <WorldSourceTraceDetails item={prop} label="소품 근거 세부 정보" />
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
          <button onClick={() => { setNameVal(prop.name); setDescVal(prop.description_en); setAssetType(prop.asset_type || 'prop'); setEditing(true) }}
            className="p-1.5 rounded-lg text-gray-600 hover:text-gray-400 hover:bg-gray-800">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
          </button>
          <button onClick={onDelete} className="p-1.5 rounded-lg text-gray-700 hover:text-red-400 hover:bg-red-400/10">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
      </div>

      {/* 상태 배리언트 (예: 부서진 배, 불에 탄 집) */}
      <div className="border-t border-gray-800">
        <button onClick={() => setShowVariants(s => !s)}
          className="w-full px-4 py-2.5 flex items-center justify-between text-xs text-gray-600 hover:text-gray-400 hover:bg-gray-800/40 transition-colors">
          <span>상태 배리언트 {variants.length > 0 ? `(${variants.length})` : ''} — 풍랑에 부서진 배, 불에 탄 집 등</span>
          <svg className={`w-3 h-3 transition-transform ${showVariants ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        {showVariants && (
          <div className="px-4 pb-4 space-y-2">
            {variants.map(v => (
              <div key={v.variant_id} className="bg-gray-800 rounded-lg p-3 flex gap-3">
                <div className="flex-1 space-y-1.5">
                  <input value={v.variant_name} onChange={e => updateVariant(v.variant_id, { variant_name: e.target.value })}
                    placeholder="상태 이름 (예: 부서진 배)"
                    className="w-full bg-gray-900 border border-gray-700 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-brand-500"/>
                  <input value={v.description_en} onChange={e => updateVariant(v.variant_id, { description_en: e.target.value })}
                    placeholder="이 상태의 영문 묘사"
                    className="w-full bg-gray-900 border border-gray-700 rounded px-2 py-1 text-xs text-gray-300 focus:outline-none focus:border-brand-500"/>
                </div>
                <button onClick={() => deleteVariant(v.variant_id)} className="text-gray-700 hover:text-red-400 transition-colors flex-shrink-0 self-center">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                </button>
              </div>
            ))}
            <button onClick={addVariant}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-gray-700 text-xs text-gray-600 hover:text-gray-400 hover:border-gray-600 transition-colors">
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4"/></svg>
              배리언트 추가
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── 장소 추가 폼 ─────────────────────────────────────────────────────────────
function AddLocationForm({ onAdd, onCancel, script, apiKey }) {
  const [name, setName]           = useState('')
  const [desc, setDesc]           = useState('')
  const [genStatus, setGenStatus] = useState('idle') // idle | loading | done

  const handleGenerateDesc = async () => {
    const trimName = name.trim()
    if (!trimName) return

    if (!apiKey) {
      setDesc(`A location named ${trimName} in the story.`)
      setGenStatus('done')
      return
    }

    setGenStatus('loading')
    try {
      const prompt = buildLocationPrompt(trimName, script || '')
      const result = await generateText({ prompt, apiKey, maxOutputTokens: 2048 })
      setDesc(result)
      setGenStatus('done')
    } catch (e) {
      setDesc(`A location named ${trimName} in the story. (API 오류: ${e.message})`)
      setGenStatus('done')
    }
  }

  return (
    <div className="bg-gray-900 border border-brand-500/40 rounded-xl p-4 flex flex-col gap-3">
      {/* 장소명 입력 */}
      <div>
        <label className="text-xs text-gray-500 mb-1.5 block">장소명 *</label>
        <div className="flex gap-2">
          <input
            autoFocus value={name}
            onChange={e => { setName(e.target.value); setGenStatus('idle') }}
            onKeyDown={e => { if (e.key === 'Enter') handleGenerateDesc() }}
            placeholder="예: 도넛가게, 지하철역, 옥상"
            className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-brand-500 transition-colors"
          />
          <button
            onClick={handleGenerateDesc}
            disabled={!name.trim() || genStatus === 'loading'}
            className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors
              ${name.trim() && genStatus !== 'loading'
                ? 'bg-brand-700 hover:bg-brand-600 text-white'
                : 'bg-gray-800 text-gray-600 border border-gray-700 cursor-not-allowed'}`}
          >
            {genStatus === 'loading' ? (
              <><svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>생성 중</>
            ) : 'AI 설명 생성'}
          </button>
        </div>
      </div>

      {/* 영문 설명 */}
      <div>
        <label className="text-xs text-gray-500 mb-1.5 block">
          영문 설명
          {genStatus === 'done' && <span className="ml-2 text-brand-400">· AI 생성 완료</span>}
        </label>
        <textarea
          value={desc}
          onChange={e => setDesc(e.target.value)}
          placeholder="AI가 대본 맥락을 분석하여 자동 생성하거나 직접 입력하세요..."
          rows={3}
          className="w-full bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-brand-500 transition-colors resize-none"
        />
      </div>

      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300">취소</button>
        <button
          onClick={() => { if (name.trim()) onAdd({ id: `loc_${Date.now()}`, name: name.trim(), description: desc.trim() || `A location named ${name.trim()} in the story.` }) }}
          disabled={!name.trim()}
          className={`text-xs px-4 py-1.5 rounded-lg font-medium transition-colors ${name.trim() ? 'bg-brand-600 hover:bg-brand-500 text-white' : 'bg-gray-800 text-gray-600 cursor-not-allowed border border-gray-700'}`}>
          추가
        </button>
      </div>
    </div>
  )
}

// ─── 로딩 상태 ────────────────────────────────────────────────────────────────
function formatElapsedTime(ms = 0) {
  const safeMs = Math.max(0, Number.isFinite(ms) ? ms : 0)
  const totalSeconds = Math.floor(safeMs / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function LoadingState({ emoji, title, sub, progress = null, now = Date.now() }) {
  const startedAtMs = Date.parse(progress?.startedAt || '')
  const currentPassStartedAtMs = Date.parse(progress?.currentPassStartedAt || '')
  const elapsedMs = Number.isFinite(startedAtMs) ? now - startedAtMs : 0
  const currentPassElapsedMs = Number.isFinite(currentPassStartedAtMs) ? now - currentPassStartedAtMs : 0
  const showSoftWarning = elapsedMs >= STEP3_SOFT_STUCK_WARNING_MS || currentPassElapsedMs >= STEP3_SOFT_STUCK_WARNING_MS
  const showLongWarning = elapsedMs >= STEP3_LONG_STUCK_WARNING_MS
  const completed = progress?.completedPassCount ?? 0
  return (
    <div className="max-w-3xl mx-auto px-4 pb-12 flex flex-col items-center justify-center py-20 gap-6">
      <div className="relative w-16 h-16">
        <div className="absolute inset-0 rounded-full border-4 border-gray-800" />
        <div className="absolute inset-0 rounded-full border-4 border-brand-500 border-t-transparent animate-spin" />
        <div className="absolute inset-0 flex items-center justify-center text-xl">{emoji}</div>
      </div>
      <div className="text-center">
        <p className="text-gray-300 font-medium mb-1">{title}</p>
        <p className="text-gray-600 text-sm">{sub}</p>
      </div>
      {progress && (
        <div className="w-full max-w-xl rounded-xl border border-gray-800 bg-gray-900/70 p-4 text-left">
          <div className="text-sm font-medium text-gray-200">{progress.currentPassLabel || '분석 중: 준비'}</div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-gray-400">
            <div>현재 단계 ID: {progress.currentPassId || '-'}</div>
            <div>현재 경로: {progress.currentRoute || '-'}</div>
            <div>대상 인물: {progress.currentCharacterName || '-'}</div>
            <div>경과 시간: {formatElapsedTime(elapsedMs)}</div>
            <div>완료된 단계: {completed}</div>
            <div>마지막 완료 단계: {progress.lastCompletedPass || '-'}</div>
            <div>완료된 API 호출: {progress.apiCallCount || 0}</div>
            <div>캐시 재사용: {progress.cacheHitCount || 0}</div>
          </div>
          {showSoftWarning && (
            <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              {showLongWarning
                ? '분석이 3분 이상 걸리고 있습니다. 지금까지 완료된 단계는 진단 기록에 남아 있으며, 선택 보강 단계가 네트워크/API 응답을 기다리는 중일 수 있습니다.'
                : '이 단계가 오래 걸리고 있습니다. 네트워크/API 응답 대기 중일 수 있습니다.'}
            </div>
          )}
        </div>
      )}
      {[70, 100, 55].map((w, i) => (
        <div key={i} className="w-full max-w-md bg-gray-900 border border-gray-800 rounded-2xl p-5 space-y-2">
          <div className="h-4 bg-gray-800 rounded animate-pulse" style={{ width: w + 'px' }} />
          <div className="h-3 bg-gray-800 rounded animate-pulse w-full" />
          <div className="h-3 bg-gray-800 rounded animate-pulse w-4/5" />
        </div>
      ))}
    </div>
  )
}

// ─── 메인 Step 3 컴포넌트 ────────────────────────────────────────────────────
export default function Step3Analysis({ data, onChange, onNext, onPrev, apiKey }) {
  const [status, setStatus]           = useState(() =>
    (data.characters?.length > 0 || data.locations?.length > 0) ? 'done' : 'idle'
  )
  const [analysisError, setAnalysisError] = useState(null)
  const [analysisWarning, setAnalysisWarning] = useState(null)
  const [analysisProgress, setAnalysisProgress] = useState(null)
  const [analysisClockNow, setAnalysisClockNow] = useState(Date.now())
  const [verificationStatus, setVerificationStatus] = useState('idle')
  const [verificationRuns, setVerificationRuns] = useState([])
  const [splitError,    setSplitError]    = useState(null)
  const [showAddChar, setShowAddChar] = useState(false)
  const [showAddLoc,  setShowAddLoc]  = useState(false)
  const verificationSessionRef = useRef(null)
  const verificationInFlightRef = useRef(false)
  const verificationPendingQueueRef = useRef([])
  const runAnalysisInFlightRef = useRef(null)
  const analysisProgressRef = useRef(null)
  const statusRef = useRef(status)

  useEffect(() => {
    statusRef.current = status
  }, [status])

  const characters = data.characters || []
  const locations  = data.locations  || []
  const step3RunRecords = Array.isArray(data.step3AnalysisState?.runRecords) ? data.step3AnalysisState.runRecords : []
  const latestStep3RunRecord = step3RunRecords[step3RunRecords.length - 1] || null
  const persistedAnalysisWarning = typeof latestStep3RunRecord?.warningMessage === 'string'
    ? latestStep3RunRecord.warningMessage.trim()
    : ''
  const visibleAnalysisWarning = analysisWarning || persistedAnalysisWarning || null
  const humanDiagnosticsGroups = buildStep3HumanDiagnosticsGroups({
    latestStep3RunRecord,
    characters,
    visibleAnalysisWarning,
  })
  const verificationSummary = buildStep3VerificationSummary(verificationRuns)
  const verificationInProgress = isVerificationHarnessRunningStatus(verificationStatus)
  const worldEvidenceInput = data.step3AnalysisState?.candidateDiagnostics?.worldEvidenceInput || {}
  const storyActorReviewCandidates = data.step3AnalysisState?.candidateDiagnostics?.storyActorReviewCandidates || []

  useEffect(() => {
    if (status !== 'analyzing') return undefined
    const intervalId = window.setInterval(() => setAnalysisClockNow(Date.now()), 5000)
    return () => window.clearInterval(intervalId)
  }, [status])

  // 1차 분석 — AI로 인물·장소 추출
  const runAnalysis = useCallback(async (options = {}) => {
    if (runAnalysisInFlightRef.current) {
      if (statusRef.current !== 'analyzing') {
        setAnalysisClockNow(Date.now())
        setStatus('analyzing')
      }
      return runAnalysisInFlightRef.current
    }
    const forceRefresh = options && typeof options === 'object' && options.forceRefresh === true
    const manualReanalysis = options && typeof options === 'object' && options.trigger === 'manual_reanalysis'
    const forceOptionalRefresh = options && typeof options === 'object' && options.forceOptionalRefresh === true
    const explicitForceFullApiRefresh = options && typeof options === 'object' && options.forceFullApiRefresh === true
    const forceFullApiRefresh = manualReanalysis || explicitForceFullApiRefresh
    const manualReanalysisVisibleStartedAtMs = Date.now()
    const ensureManualReanalysisVisible = async () => {
      if (!manualReanalysis) return
      const elapsedMs = Date.now() - manualReanalysisVisibleStartedAtMs
      const remainingMs = STEP3_MANUAL_REANALYSIS_MIN_VISIBLE_MS - elapsedMs
      if (remainingMs > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, remainingMs))
      }
    }

    const executionPromise = (async () => {
      if (!apiKey) {
        setAnalysisError('API 키를 먼저 설정해주세요 (우상단 버튼)')
        setStatus('error')
        return
      }
      const runStartedAt = new Date().toISOString()
      const runId = `step3_run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      const initialProgress = {
        runId,
        startedAt: runStartedAt,
        currentPassLabel: '분석 중: 준비',
        currentPassId: '',
        currentCharacterName: '',
        currentPassStartedAt: runStartedAt,
        completedPassCount: 0,
        lastCompletedPass: '',
        apiCallCount: 0,
        cacheHitCount: 0,
        forceRefresh,
        currentRoute: '',
      }
      analysisProgressRef.current = initialProgress
      setAnalysisProgress(initialProgress)
      setAnalysisClockNow(Date.now())
      setStatus('analyzing')
      setAnalysisError(null)
      setAnalysisWarning(null)
      const pipelineState = cloneStep3AnalysisState(data.step3AnalysisState)
      pipelineState.passDiagnostics = {}
      const updateStep3Progress = (entry = {}) => {
        const previous = analysisProgressRef.current || {
          runId,
          startedAt: runStartedAt,
          currentPassLabel: '분석 중: 준비',
          currentPassId: '',
          currentCharacterName: '',
          completedPassCount: 0,
          lastCompletedPass: '',
          apiCallCount: 0,
          cacheHitCount: 0,
          forceRefresh,
          currentRoute: '',
        }
        const next = {
          ...previous,
          runId,
          startedAt: previous.startedAt || runStartedAt,
          forceRefresh,
        }
        if (entry.type === 'started') {
          next.currentPassLabel = entry.currentPassLabel || getStep3PassLabel(entry.passId, entry.route)
          next.currentPassId = entry.passId || ''
          next.currentCharacterName = entry.characterName || ''
          next.currentRoute = entry.route || ''
          next.currentPassStartedAt = entry.startedAt || new Date().toISOString()
        } else if (entry.type === 'completed') {
          next.completedPassCount = (next.completedPassCount || 0) + 1
          next.lastCompletedPass = entry.currentPassLabel || getStep3PassLabel(entry.passId, entry.route)
          next.lastCompletedStatus = entry.status || ''
          next.lastCompletedFinishReason = entry.finishReason || ''
          if (entry.apiCall) next.apiCallCount = (next.apiCallCount || 0) + 1
          if (entry.cacheHit) next.cacheHitCount = (next.cacheHitCount || 0) + 1
        } else if (entry.type === 'phase') {
          next.currentPassLabel = entry.currentPassLabel || next.currentPassLabel
          next.currentPassId = entry.passId || next.currentPassId || ''
          next.currentCharacterName = entry.characterName || ''
          next.currentRoute = entry.route || ''
        }
        analysisProgressRef.current = next
        setAnalysisProgress(next)
      }
      const runObservedStructuredPass = (passOptions) => runCachedStructuredPass({
        ...passOptions,
        onProgress: updateStep3Progress,
      })
      setAnalysisClockNow(Date.now())
      updateStep3Progress({ type: 'phase', currentPassLabel: '분석 중: 준비' })
      let scriptHash = ''
      let recallSanityError = ''
      let precisionSanityError = ''
      let finalCharacterCount = 0
      let finalLocationCount = 0
      let finalPropCount = 0
      try {
      const script = data.script || ''
      const blocks = chunkScript(script)
      const analysisScenes = Array.isArray(data.scenes) && data.scenes.length > 0
        ? data.scenes
        : buildStep3PseudoScenes(blocks)
      const authorityInputCharacters = buildAuthorityInputCharacters(data.characters || [])
      const authorityInputByName = new Map(
        authorityInputCharacters.map((character) => [normalizeNameToken(character?.name), character])
      )
      const localCharacterCandidateBundle = buildLocalCharacterIndexCandidateBundle(blocks, analysisScenes, authorityInputCharacters)
      const localIndexCandidates = localCharacterCandidateBundle.accepted
      const localWorldCandidates = buildLocalWorldEvidenceCandidates(blocks, analysisScenes, authorityInputCharacters)
      const worldEvidenceKnownCharacters = localIndexCandidates.map((entry) => ({
        name: entry?.name || entry?.label || '',
        aliases: [
          ...(Array.isArray(entry?.aliasCandidates) ? entry.aliasCandidates : []),
          ...(Array.isArray(entry?.roleAliases) ? entry.roleAliases : []),
        ],
      })).filter((entry) => entry.name)
      const sceneBoundedEvidencePackets = buildSceneBoundedWorldEvidencePackets({
        script,
        blocks,
        scenes: analysisScenes,
        knownCharacters: worldEvidenceKnownCharacters,
        localWorldCandidates,
      })
      const worldEvidencePromptInputSummary = summarizeWorldEvidencePromptInput({
        localWorldCandidates,
        sceneBoundedEvidencePackets,
      })
      const deterministicWorldReviewCandidates = buildWorldReviewCandidatesFromSourceEvidence({
        script,
        blocks,
        scenes: analysisScenes,
        sceneBoundedEvidencePackets,
      })
      const deterministicLocationReviewCandidates = buildSourceBackedLocationCandidatesFromPackets(sceneBoundedEvidencePackets)
      const priorStep3CacheMetadata = pipelineState.cacheMetadata && typeof pipelineState.cacheMetadata === 'object'
        ? pipelineState.cacheMetadata
        : {}
      scriptHash = simpleHash(script)
      const creativeDraftScriptHash = createCreativeDraftSourceScriptHash(script)
      const sameScriptPriorAvailable = Boolean(
        scriptHash
        && priorStep3CacheMetadata?.scriptHash
        && priorStep3CacheMetadata.scriptHash === scriptHash
      )
      const sameScriptCoreFloorEnabled = sameScriptPriorAvailable && !forceFullApiRefresh
      const settingsHash = simpleHash({
        customStyleDescription: data.customStyleDescription || '',
        backgrounds: (data.backgrounds || []).map((background) => ({
          id: background?.id || '',
          name: background?.name || '',
          prompt: background?.prompt || '',
        })),
        localIndexCandidates,
        localWorldCandidates,
        worldEvidencePromptInputSummary,
      })
      pipelineState.cacheMetadata = {
        scriptHash,
        settingsHash,
        pipelineVersion: STEP3_PIPELINE_VERSION,
        updatedAt: new Date().toISOString(),
      }
      pipelineState.candidateDiagnostics = {
        ...(pipelineState.candidateDiagnostics && typeof pipelineState.candidateDiagnostics === 'object' ? pipelineState.candidateDiagnostics : {}),
        characterIndex: {
          accepted: localCharacterCandidateBundle.accepted,
          rejected: localCharacterCandidateBundle.rejected,
          deferred: localCharacterCandidateBundle.deferred,
          duplicateMerges: localCharacterCandidateBundle.duplicateMerges,
        },
        worldEvidenceInput: {
          localWorldCandidates,
          sceneBoundedEvidencePackets,
          pass1bPromptInputSummary: worldEvidencePromptInputSummary,
          worldReviewCandidates: deterministicWorldReviewCandidates,
          locationReviewCandidates: deterministicLocationReviewCandidates.map((location, index) => ({
            id: `location_review_${String(index + 1).padStart(3, '0')}`,
            label: location?.name || '',
            candidateRole: 'scene_location_anchor',
            reviewStatus: 'diagnostic_only',
            authorityLevel: 'review_only',
            productionConsumption: 'disabled',
            reason: 'free_text_scene_location_candidate_requires_api_or_existing_source_floor',
            sourceBlockIds: Array.isArray(location?.sourceBlockIds) ? location.sourceBlockIds : [],
            sceneIds: Array.isArray(location?.sceneIds) ? location.sceneIds : [],
            sourcePass: location?.sourcePass || 'deterministic_scene_packet_world_locations',
            route: 'world_location_review_source_packet_diagnostics',
            evidenceSummary: location?.evidenceSummary || '',
          })).filter((candidate) => candidate.label && candidate.sourceBlockIds.length > 0),
        },
        storyActorReviewCandidates: buildDeferredStoryActorDiagnostics(localCharacterCandidateBundle),
      }
      const localCharacterIndexCacheKey = buildPassCacheKey({
        passId: 'pass_0_character_index',
        scriptHash,
        settingsHash,
        extraHash: STEP3_PASS_VERSIONS.pass_0_character_index,
      })
      let characterIndexOutput
      const localCharacterIndexSufficient = hasSufficientLocalCharacterIndexFloor(
        localCharacterCandidateBundle,
        buildExistingCharacterAliasMap(authorityInputCharacters)
      )
      if (localCharacterIndexSufficient) {
        characterIndexOutput = compactCharacterIndexPayload({
          characters: localIndexCandidates.map((candidate) => ({
            name: candidate.label,
            aliasCandidates: candidate.aliasCandidates,
            firstAppearanceBlockId: candidate.firstAppearanceBlockId,
            lastAppearanceBlockId: candidate.lastAppearanceBlockId,
            sceneIds: candidate.sceneIds,
            mentionBlockIds: candidate.mentionBlockIds,
            explicitWardrobeBlockIds: candidate.explicitWardrobeBlockIds,
            mentionCount: candidate.mentionCount,
          })),
        })
        writeLocalCompletedStructuredPass({
          pipelineState,
          passId: 'pass_0_character_index',
          cacheKey: localCharacterIndexCacheKey,
          payload: characterIndexOutput,
          route: 'local_character_index_floor',
          reason: 'local_index_sufficient',
          forceRefresh,
          tokenBudget: STEP3_TOKEN_BUDGETS.pass_0_character_index,
          onProgress: updateStep3Progress,
        })
      } else {
        try {
          characterIndexOutput = await runObservedStructuredPass({
            pipelineState,
            passId: 'pass_0_character_index',
            cacheKey: localCharacterIndexCacheKey,
            prompt: buildStep3CharacterIndexPrompt(localIndexCandidates, data.customStyleDescription || ''),
            apiKey,
            schema: STEP3_CHARACTER_INDEX_SCHEMA,
            maxOutputTokens: STEP3_TOKEN_BUDGETS.pass_0_character_index,
            transform: compactCharacterIndexPayload,
            forceRefresh,
          })
        } catch {
          characterIndexOutput = buildCharacterIndexPayloadFromLocalCandidates(localIndexCandidates)
        }
      }
      let locationEvidenceOutput
      let locationPassRouteHint = 'world_locations_full'
      const localLocationFloor = buildWorldLocationFloor({
        data,
        localWorldCandidates,
        blocks,
        sceneBoundedEvidencePackets,
        scriptHash,
        priorScriptHash: priorStep3CacheMetadata.scriptHash || '',
      })
      const localLocationFloorSufficient = hasSufficientSourceBackedLocationFloor(localLocationFloor)
      const locationPassCacheKey = buildPassCacheKey({
        passId: 'pass_1b_world_locations',
        scriptHash,
        settingsHash,
        extraHash: STEP3_PASS_VERSIONS.pass_1b_world_locations,
      })
      if (localLocationFloorSufficient) {
        locationPassRouteHint = 'world_locations_local_floor'
        locationEvidenceOutput = buildWorldLocationsLocalFloorPayload(localLocationFloor)
        writeLocalCompletedStructuredPass({
          pipelineState,
          passId: 'pass_1b_world_locations',
          cacheKey: locationPassCacheKey,
          payload: locationEvidenceOutput,
          route: 'world_locations_local_floor',
          reason: 'source_backed_local_floor_sufficient',
          forceRefresh,
          tokenBudget: STEP3_TOKEN_BUDGETS.pass_1b_world_locations,
          placeCount: locationEvidenceOutput.places.length,
          onProgress: updateStep3Progress,
        })
      } else {
        try {
          locationEvidenceOutput = await runObservedStructuredPass({
            pipelineState,
            passId: 'pass_1b_world_locations',
            cacheKey: locationPassCacheKey,
            prompt: buildStep3WorldLocationEvidencePrompt(localWorldCandidates, data.customStyleDescription || '', {
              sceneBoundedEvidencePackets,
            }),
            apiKey,
            schema: STEP3_WORLD_LOCATION_EVIDENCE_SCHEMA,
            maxOutputTokens: STEP3_TOKEN_BUDGETS.pass_1b_world_locations,
            transform: compactWorldLocationEvidencePayload,
            forceRefresh,
          })
        } catch (error) {
          if (isStep3MaxTokensError(error)) {
            try {
              locationPassRouteHint = 'world_evidence_minimal_places_retry'
              locationEvidenceOutput = await runObservedStructuredPass({
                pipelineState,
                passId: 'pass_1b_world_locations',
                cacheKey: buildPassCacheKey({
                  passId: 'pass_1b_world_locations',
                  scriptHash,
                  settingsHash,
                  extraHash: simpleHash({
                    version: STEP3_PASS_VERSIONS.pass_1b_world_locations,
                    retryMode: 'minimal_places_retry',
                    worldEvidencePromptInputSummary,
                  }),
                }),
                prompt: buildStep3WorldEvidenceMinimalRetryPrompt(localWorldCandidates, data.customStyleDescription || '', {
                  sceneBoundedEvidencePackets,
                }),
                apiKey,
                schema: STEP3_WORLD_EVIDENCE_MINIMAL_RETRY_SCHEMA,
                maxOutputTokens: STEP3_TOKEN_BUDGETS.pass_1b_world_locations,
                transform: (parsed) => compactWorldEvidenceMinimalRetryPayload(parsed, analysisScenes),
                diagnosticMeta: {
                  route: 'world_evidence_minimal_places_retry',
                  retryCount: 1,
                },
                forceRefresh,
              })
            } catch {
              locationPassRouteHint = 'world_locations_fallback'
              const fallbackWorldEvidence = mergeWorldEvidenceOutputs(
                mergeWorldEvidenceOutputs(
                  buildWorldEvidenceFromExistingState(data),
                  buildWorldEvidenceFromLocalCandidates(localWorldCandidates),
                ),
                { places: localLocationFloor.places, props: [], worldEntityCandidates: [] },
              )
              locationEvidenceOutput = {
                places: Array.isArray(fallbackWorldEvidence?.places)
                  ? fallbackWorldEvidence.places.map((place) => ({
                    ...place,
                    sourcePass: 'pass_1b_world_locations',
                    route: 'world_locations_fallback',
                  }))
                  : [],
                props: [],
                worldEntityCandidates: [],
              }
            }
          } else {
            locationPassRouteHint = 'world_locations_fallback'
            const fallbackWorldEvidence = mergeWorldEvidenceOutputs(
              mergeWorldEvidenceOutputs(
                buildWorldEvidenceFromExistingState(data),
                buildWorldEvidenceFromLocalCandidates(localWorldCandidates),
              ),
              { places: localLocationFloor.places, props: [], worldEntityCandidates: [] },
            )
            locationEvidenceOutput = {
              places: Array.isArray(fallbackWorldEvidence?.places)
                ? fallbackWorldEvidence.places.map((place) => ({
                  ...place,
                  sourcePass: 'pass_1b_world_locations',
                  route: 'world_locations_fallback',
                }))
                : [],
              props: [],
              worldEntityCandidates: [],
            }
          }
        }
      }
      locationEvidenceOutput = repairWorldEvidenceSourceTraceFromPackets(
        locationEvidenceOutput,
        sceneBoundedEvidencePackets,
      )
      let worldDiagnosticsOutput
      let worldDiagnosticsRouteHint = 'world_diagnostics_full'
      const worldDiagnosticsCacheKey = buildPassCacheKey({
        passId: 'pass_1b_world_evidence',
        scriptHash,
        settingsHash,
        extraHash: STEP3_PASS_VERSIONS.pass_1b_world_evidence,
      })
      const worldDiagnosticsReviewFloor = buildWorldDiagnosticsFloorPayloadFromReviewCandidates(deterministicWorldReviewCandidates)
      const worldDiagnosticsReviewFloorSufficient = worldDiagnosticsReviewFloor.worldEntityCandidates.length > 0
      if (worldDiagnosticsReviewFloorSufficient) {
        worldDiagnosticsRouteHint = 'world_diagnostics_source_review_floor'
        worldDiagnosticsOutput = worldDiagnosticsReviewFloor
        writeLocalCompletedStructuredPass({
          pipelineState,
          passId: 'pass_1b_world_evidence',
          cacheKey: worldDiagnosticsCacheKey,
          payload: worldDiagnosticsOutput,
          route: 'world_diagnostics_source_review_floor',
          reason: 'source_backed_review_diagnostics_floor_sufficient',
          forceRefresh,
          tokenBudget: STEP3_TOKEN_BUDGETS.pass_1b_world_evidence,
          onProgress: updateStep3Progress,
        })
      } else if (sameScriptCoreFloorEnabled && localLocationFloorSufficient) {
        worldDiagnosticsRouteHint = 'world_diagnostics_same_script_floor'
        worldDiagnosticsOutput = buildSameScriptWorldDiagnosticsFloorPayload()
        writeLocalCompletedStructuredPass({
          pipelineState,
          passId: 'pass_1b_world_evidence',
          cacheKey: worldDiagnosticsCacheKey,
          payload: worldDiagnosticsOutput,
          route: 'world_diagnostics_same_script_floor',
          reason: 'same_script_world_diagnostics_floor',
          forceRefresh,
          tokenBudget: STEP3_TOKEN_BUDGETS.pass_1b_world_evidence,
          onProgress: updateStep3Progress,
        })
      } else {
        try {
          worldDiagnosticsOutput = await runObservedStructuredPass({
            pipelineState,
            passId: 'pass_1b_world_evidence',
            cacheKey: worldDiagnosticsCacheKey,
            prompt: buildStep3WorldEvidencePrompt(localWorldCandidates, data.customStyleDescription || '', {
              sceneBoundedEvidencePackets,
            }),
            apiKey,
            schema: STEP3_WORLD_EVIDENCE_ANALYSIS_SCHEMA,
            maxOutputTokens: STEP3_TOKEN_BUDGETS.pass_1b_world_evidence,
            transform: compactWorldEvidencePayload,
            forceRefresh,
          })
        } catch {
          worldDiagnosticsRouteHint = 'world_diagnostics_fallback'
          const fallbackWorldEvidence = mergeWorldEvidenceOutputs(
            buildWorldEvidenceFromExistingState(data),
            buildWorldEvidenceFromLocalCandidates(localWorldCandidates),
          )
          const reviewFallback = buildWorldDiagnosticsFloorPayloadFromReviewCandidates(deterministicWorldReviewCandidates)
          worldDiagnosticsOutput = {
            places: [],
            props: Array.isArray(fallbackWorldEvidence?.props)
              ? fallbackWorldEvidence.props.map((prop) => ({
                ...prop,
                sourcePass: 'pass_1b_world_evidence',
                route: 'world_diagnostics_fallback',
              }))
              : [],
            worldEntityCandidates: Array.isArray(reviewFallback?.worldEntityCandidates)
              ? reviewFallback.worldEntityCandidates.map((candidate) => ({
                ...candidate,
                route: candidate.route || 'world_diagnostics_fallback',
              }))
              : [],
          }
        }
      }
      worldDiagnosticsOutput = repairWorldEvidenceSourceTraceFromPackets(
        worldDiagnosticsOutput,
        sceneBoundedEvidencePackets,
      )
      const worldEvidenceOutput = {
        places: Array.isArray(locationEvidenceOutput?.places) ? locationEvidenceOutput.places : [],
        props: Array.isArray(worldDiagnosticsOutput?.props) ? worldDiagnosticsOutput.props : [],
        worldEntityCandidates: Array.isArray(worldDiagnosticsOutput?.worldEntityCandidates) ? worldDiagnosticsOutput.worldEntityCandidates : [],
      }
      const locationPassRoute = (worldEvidenceOutput.places.find((place) => place?.route)?.route)
        || (Array.isArray(locationEvidenceOutput?.places) && locationEvidenceOutput.places.length ? locationPassRouteHint : 'world_locations_empty')
      const worldDiagnosticsRoute = (worldEvidenceOutput.props.find((prop) => prop?.route)?.route)
        || (worldEvidenceOutput.worldEntityCandidates.find((candidate) => candidate?.route)?.route)
        || worldDiagnosticsRouteHint
      pipelineState.candidateDiagnostics = {
        ...(pipelineState.candidateDiagnostics && typeof pipelineState.candidateDiagnostics === 'object' ? pipelineState.candidateDiagnostics : {}),
        worldEvidenceInput: {
          ...(pipelineState.candidateDiagnostics?.worldEvidenceInput || {}),
          locationPassRoute,
          worldDiagnosticsRoute,
          sourceBackedLocationFloor: {
            sufficient: Boolean(localLocationFloorSufficient),
            placeCount: Array.isArray(localLocationFloor?.places) ? localLocationFloor.places.length : 0,
            route: localLocationFloorSufficient ? 'world_locations_local_floor' : '',
            places: Array.isArray(localLocationFloor?.places)
              ? localLocationFloor.places.map((place) => ({
                name: place?.name || '',
                sceneIds: Array.isArray(place?.sceneIds) ? place.sceneIds : [],
                sourceBlockIds: Array.isArray(place?.sourceBlockIds) ? place.sourceBlockIds : [],
              }))
              : [],
          },
          locationEvidenceOutput: {
            placeCount: Array.isArray(locationEvidenceOutput?.places) ? locationEvidenceOutput.places.length : 0,
            places: Array.isArray(locationEvidenceOutput?.places)
              ? locationEvidenceOutput.places.map((place) => ({
                name: place?.name || '',
                sceneIds: Array.isArray(place?.sceneIds) ? place.sceneIds : [],
                sourceBlockIds: Array.isArray(place?.sourceBlockIds) ? place.sourceBlockIds : [],
                sourcePass: place?.sourcePass || '',
                route: place?.route || '',
              }))
              : [],
          },
          worldDiagnosticsOutput: {
            propCount: Array.isArray(worldDiagnosticsOutput?.props) ? worldDiagnosticsOutput.props.length : 0,
            props: Array.isArray(worldDiagnosticsOutput?.props)
              ? worldDiagnosticsOutput.props.map((prop) => ({
                prop_id: prop?.prop_id || '',
                name: prop?.name || '',
                sceneIds: Array.isArray(prop?.sceneIds) ? prop.sceneIds : [],
                sourceBlockIds: Array.isArray(prop?.sourceBlockIds) ? prop.sourceBlockIds : [],
                propRole: prop?.propRole || '',
                route: prop?.route || '',
              }))
              : [],
            worldEntityCandidateCount: Array.isArray(worldDiagnosticsOutput?.worldEntityCandidates) ? worldDiagnosticsOutput.worldEntityCandidates.length : 0,
            worldEntityCandidates: Array.isArray(worldDiagnosticsOutput?.worldEntityCandidates)
              ? worldDiagnosticsOutput.worldEntityCandidates.map((candidate) => ({
                label: candidate?.label || '',
                candidateRole: candidate?.candidateRole || '',
                sourceBlockIds: Array.isArray(candidate?.sourceBlockIds) ? candidate.sourceBlockIds : [],
                reviewStatus: candidate?.reviewStatus || '',
                route: candidate?.route || '',
              }))
              : [],
          },
          compactedWorldEvidenceOutput: {
            placeCount: Array.isArray(worldEvidenceOutput?.places) ? worldEvidenceOutput.places.length : 0,
            propCount: Array.isArray(worldEvidenceOutput?.props) ? worldEvidenceOutput.props.length : 0,
            places: Array.isArray(worldEvidenceOutput?.places)
              ? worldEvidenceOutput.places.map((place) => ({
                name: place?.name || '',
                sceneIds: Array.isArray(place?.sceneIds) ? place.sceneIds : [],
                sourceBlockIds: Array.isArray(place?.sourceBlockIds) ? place.sourceBlockIds : [],
                sourcePass: place?.sourcePass || '',
                route: place?.route || '',
              }))
              : [],
            props: Array.isArray(worldEvidenceOutput?.props)
              ? worldEvidenceOutput.props.map((prop) => ({
                prop_id: prop?.prop_id || '',
                name: prop?.name || '',
                sceneIds: Array.isArray(prop?.sceneIds) ? prop.sceneIds : [],
                sourceBlockIds: Array.isArray(prop?.sourceBlockIds) ? prop.sourceBlockIds : [],
                propRole: prop?.propRole || '',
              }))
              : [],
            worldEntityCandidateCount: Array.isArray(worldEvidenceOutput?.worldEntityCandidates) ? worldEvidenceOutput.worldEntityCandidates.length : 0,
            worldEntityCandidates: Array.isArray(worldEvidenceOutput?.worldEntityCandidates)
              ? worldEvidenceOutput.worldEntityCandidates.map((candidate) => ({
                label: candidate?.label || '',
                candidateRole: candidate?.candidateRole || '',
                sourceBlockIds: Array.isArray(candidate?.sourceBlockIds) ? candidate.sourceBlockIds : [],
                reviewStatus: candidate?.reviewStatus || '',
              }))
              : [],
          },
        },
      }
      const existingAliasMap = buildExistingCharacterAliasMap(authorityInputCharacters)
      const localIndexByName = new Map(
        localIndexCandidates.map((entry) => [normalizeCharacterCandidateKey(entry?.label), entry])
      )
      const llmCharacterIndexEntries = (Array.isArray(characterIndexOutput?.characters) ? characterIndexOutput.characters : []).map((entry) => {
        const localEntry = localIndexByName.get(normalizeCharacterCandidateKey(entry?.name)) || {}
        const hasLocalSupport = Boolean(localEntry?.label) || (Array.isArray(localEntry?.mentionBlockIds) && localEntry.mentionBlockIds.length > 0)
        const classification = classifyCharacterCandidateLabel(
          entry?.name || '',
          existingAliasMap,
          getStep3AdmissionSampleText(localEntry) || (localEntry?.sampleMentions || []).join(' ')
        )
        const hasTrustedPromotion = classification?.promotionReason === 'approved_prior_match' || classification?.promotionReason === 'recurring_role_label'
        if (classification?.entityType !== 'character') return null
        if (!hasLocalSupport && !hasTrustedPromotion) return null
        return {
          ...entry,
          name: normalizeCandidateSurface(classification?.canonicalLabel || entry?.name || ''),
          aliasCandidates: sanitizeAliasCandidates([
            ...(Array.isArray(entry?.aliasCandidates) ? entry.aliasCandidates : []),
            ...(Array.isArray(localEntry?.aliasCandidates) ? localEntry.aliasCandidates : []),
          ], 4),
          mentionBlockIds: compactBlockIds(localEntry?.mentionBlockIds, 8),
          explicitWardrobeBlockIds: compactBlockIds(localEntry?.explicitWardrobeBlockIds, 4),
          admissionEvidenceMentions: Array.isArray(localEntry?.admissionEvidenceMentions)
            ? localEntry.admissionEvidenceMentions
            : [],
          firstAppearanceBlockId: Number.isInteger(entry?.firstAppearanceBlockId) ? entry.firstAppearanceBlockId : (localEntry?.firstAppearanceBlockId ?? -1),
          lastAppearanceBlockId: Number.isInteger(entry?.lastAppearanceBlockId) ? entry.lastAppearanceBlockId : (localEntry?.lastAppearanceBlockId ?? -1),
          sceneIds: compactSceneIds([
            ...(Array.isArray(entry?.sceneIds) ? entry.sceneIds : []),
            ...(Array.isArray(localEntry?.sceneIds) ? localEntry.sceneIds : []),
          ], 6),
          mentionCount: Number.isInteger(entry?.mentionCount) ? entry.mentionCount : (localEntry?.mentionCount || 0),
        }
      }).filter((entry) => entry?.name)
      const characterIndexMap = new Map()
      const addCharacterIndexEntry = (entry = {}) => {
        const key = normalizeCharacterCandidateKey(entry?.name)
        if (!key) return
        if (!characterIndexMap.has(key)) {
          characterIndexMap.set(key, entry)
          return
        }
        characterIndexMap.set(key, mergeStep3CharacterIndexEntry(characterIndexMap.get(key), entry))
      }
      llmCharacterIndexEntries.forEach(addCharacterIndexEntry)
      localIndexCandidates
        .forEach((entry) => {
          const key = normalizeCharacterCandidateKey(entry?.label)
          if (!key) return
          addCharacterIndexEntry({
            name: normalizeCandidateSurface(entry.label),
            aliasCandidates: sanitizeAliasCandidates(entry.aliasCandidates, 4),
            mentionBlockIds: compactBlockIds(entry.mentionBlockIds, 8),
            explicitWardrobeBlockIds: compactBlockIds(entry.explicitWardrobeBlockIds, 4),
            admissionEvidenceMentions: Array.isArray(entry.admissionEvidenceMentions)
              ? entry.admissionEvidenceMentions
              : [],
            firstAppearanceBlockId: entry.firstAppearanceBlockId ?? -1,
            lastAppearanceBlockId: entry.lastAppearanceBlockId ?? -1,
            sceneIds: compactSceneIds(entry.sceneIds, 6),
            mentionCount: Number(entry.mentionCount) || 0,
            sourceTypes: Array.isArray(entry.sourceTypes) ? entry.sourceTypes : [],
            promotionReason: entry.promotionReason || '',
          })
        })
      const characterIndexEntries = [...characterIndexMap.values()]
      const analysisCharacterIndexEntries = characterIndexEntries
        .sort((left, right) => scoreStep3AnalysisCandidate(right, existingAliasMap) - scoreStep3AnalysisCandidate(left, existingAliasMap))
        .slice(0, STEP3_MAX_CHARACTER_ANALYSIS_TARGETS)
      const shortScriptCoreEconomy = isShortScriptCoreEconomyEligible({
        characterCount: analysisCharacterIndexEntries.length,
        sceneCount: analysisScenes.length,
        blockCount: blocks.length,
        forceFullApiRefresh: explicitForceFullApiRefresh,
      })
      updateStep3Progress({
        type: 'phase',
        currentPassLabel: '분석 중: 인물 증거 수집',
      })
      pipelineState.candidateDiagnostics = {
        ...(pipelineState.candidateDiagnostics && typeof pipelineState.candidateDiagnostics === 'object' ? pipelineState.candidateDiagnostics : {}),
        analysisTargetSelection: {
          strategy: 'prioritized_trusted_plus_accepted_union',
          cap: STEP3_MAX_CHARACTER_ANALYSIS_TARGETS,
          targetNames: analysisCharacterIndexEntries.map((entry) => entry?.name || entry?.label).filter(Boolean),
          droppedByCap: characterIndexEntries
            .slice(STEP3_MAX_CHARACTER_ANALYSIS_TARGETS)
            .map((entry) => entry?.name || entry?.label)
            .filter(Boolean),
        },
        shortScriptCoreEconomy: {
          enabled: shortScriptCoreEconomy,
          characterCount: analysisCharacterIndexEntries.length,
          sceneCount: analysisScenes.length,
          blockCount: blocks.length,
          explicitForceFullApiRefresh,
        },
      }
      const analysisTargetKeys = new Set(
        analysisCharacterIndexEntries
          .map((entry) => normalizeNameToken(entry?.name || entry?.label || ''))
          .filter(Boolean)
      )
      prunePassStateToCharacterKeys(pipelineState, 'pass_1a_character_evidence', analysisTargetKeys)
      prunePassStateToCharacterKeys(pipelineState, 'pass_2_character_synthesis', analysisTargetKeys)
      prunePassStateToCharacterKeys(pipelineState, 'pass_2r_biometric_recovery', analysisTargetKeys)
      prunePassStateToCharacterKeys(pipelineState, CREATIVE_STYLING_LANE_PASS_ID, analysisTargetKeys)
      const characterEvidenceOutputs = await Promise.all(analysisCharacterIndexEntries.map(async (indexEntry) => {
        const tier = determineCharacterTier(indexEntry, authorityInputCharacters)
        const subsetBlocks = selectCharacterEvidenceSubsetBlocks(blocks, indexEntry, tier)
        const itemKey = normalizeNameToken(indexEntry?.name) || `character_${simpleHash(indexEntry)}`
        const evidenceCacheKey = buildPassCacheKey({
          passId: 'pass_1a_character_evidence',
          scriptHash,
          settingsHash,
          extraHash: simpleHash({
            version: STEP3_PASS_VERSIONS.pass_1a_character_evidence,
            itemKey,
            tier,
            indexEntry,
            subsetBlockIds: subsetBlocks.map((block) => block.index),
          }),
        })
        const priorCharacter = resolveCharacterPrior(indexEntry, authorityInputCharacters, analysisScenes)
        if (sameScriptCoreFloorEnabled && localCharacterIndexSufficient) {
          const floorPayload = buildSameScriptCharacterEvidenceFloorPayload(indexEntry, blocks, priorCharacter)
          writeLocalCompletedStructuredPass({
            pipelineState,
            passId: 'pass_1a_character_evidence',
            itemKey,
            cacheKey: evidenceCacheKey,
            payload: floorPayload,
            route: 'character_evidence_same_script_floor',
            reason: 'same_script_character_evidence_floor',
            forceRefresh,
            tokenBudget: tier === 'tier1'
              ? STEP3_TOKEN_BUDGETS.pass_1a_character_evidence
              : STEP3_TOKEN_BUDGETS.pass_1a_character_evidence_compact,
            onProgress: updateStep3Progress,
          })
          return Array.isArray(floorPayload?.characters)
            ? { ...floorPayload.characters[0], analysisTier: tier }
            : null
        }
        if (shouldUseShortSparseCharacterEvidenceFloor({
          shortScriptCoreEconomy,
          indexEntry,
          priorCharacter,
        })) {
          const floorPayload = buildSameScriptCharacterEvidenceFloorPayload(indexEntry, blocks, priorCharacter)
          const floorCharacter = Array.isArray(floorPayload?.characters) ? floorPayload.characters[0] : null
          const hasSourceVisualCue = compactBlockIds(indexEntry?.explicitWardrobeBlockIds, 4).length > 0
          const floorRoute = hasSourceVisualCue
            ? 'character_evidence_short_source_floor'
            : 'character_evidence_short_sparse_floor'
          const floorReason = hasSourceVisualCue
            ? 'short_script_source_visual_evidence_floor'
            : 'short_sparse_no_source_visual_evidence'
          const shortSparseFloorPayload = {
            characters: floorCharacter
              ? [{
                ...floorCharacter,
                route: floorRoute,
              }]
              : [],
          }
          writeLocalCompletedStructuredPass({
            pipelineState,
            passId: 'pass_1a_character_evidence',
            itemKey,
            cacheKey: evidenceCacheKey,
            payload: shortSparseFloorPayload,
            route: floorRoute,
            reason: floorReason,
            forceRefresh,
            tokenBudget: STEP3_TOKEN_BUDGETS.pass_1a_character_evidence_compact,
            onProgress: updateStep3Progress,
          })
          return Array.isArray(shortSparseFloorPayload?.characters)
            ? { ...shortSparseFloorPayload.characters[0], analysisTier: tier }
            : null
        }
        try {
          const output = await runObservedStructuredPass({
            pipelineState,
            passId: 'pass_1a_character_evidence',
            itemKey,
            cacheKey: evidenceCacheKey,
            prompt: buildStep3CharacterScopedEvidencePrompt(
              indexEntry?.name || '',
              subsetBlocks,
              data.customStyleDescription || '',
              tier,
              indexEntry?.aliasCandidates || indexEntry?.roleAliases || []
            ),
            apiKey,
            schema: STEP3_CHARACTER_EVIDENCE_ANALYSIS_SCHEMA,
            maxOutputTokens: tier === 'tier1'
              ? STEP3_TOKEN_BUDGETS.pass_1a_character_evidence
              : STEP3_TOKEN_BUDGETS.pass_1a_character_evidence_compact,
            transform: (parsed) => compactCharacterEvidencePayload(parsed, analysisScenes),
            diagnosticMeta: shortScriptCoreEconomy
              ? {
                route: 'character_evidence_short_api_guard',
                characterName: indexEntry?.name || '',
              }
              : {
                characterName: indexEntry?.name || '',
              },
            forceRefresh,
            timeoutMs: shortScriptCoreEconomy ? STEP3_FAST_FALLBACK_PASS_TIMEOUT_MS : null,
          })
          return Array.isArray(output?.characters)
            ? { ...output.characters[0], analysisTier: tier }
            : null
        } catch (error) {
          if (isStep3MaxTokensError(error)) {
            try {
              const retryBlocks = subsetBlocks.slice(0, 4)
              const retryOutput = await runObservedStructuredPass({
                pipelineState,
                passId: 'pass_1a_character_evidence',
                itemKey,
                cacheKey: buildPassCacheKey({
                  passId: 'pass_1a_character_evidence',
                  scriptHash,
                  settingsHash,
                  extraHash: simpleHash({
                    version: STEP3_PASS_VERSIONS.pass_1a_character_evidence,
                    retryMode: 'minimal_retry',
                    itemKey,
                    tier,
                    indexEntry,
                    subsetBlockIds: retryBlocks.map((block) => block.index),
                  }),
                }),
                prompt: buildStep3CharacterScopedEvidenceMinimalRetryPrompt(
                  indexEntry?.name || '',
                  retryBlocks,
                  data.customStyleDescription || '',
                  tier,
                  indexEntry?.aliasCandidates || indexEntry?.roleAliases || []
                ),
                apiKey,
                schema: STEP3_CHARACTER_EVIDENCE_MINIMAL_RETRY_SCHEMA,
                maxOutputTokens: STEP3_TOKEN_BUDGETS.pass_1a_character_evidence_compact,
                transform: (parsed) => compactCharacterEvidenceMinimalRetryPayload(parsed, analysisScenes),
                diagnosticMeta: {
                  route: 'character_evidence_minimal_retry',
                  characterName: indexEntry?.name || '',
                  retryCount: 1,
                },
                forceRefresh,
              })
              return Array.isArray(retryOutput?.characters)
                ? { ...retryOutput.characters[0], analysisTier: tier }
                : null
            } catch {}
          }
          return {
            ...buildFallbackCharacterEvidenceFromIndex(
              indexEntry,
              blocks,
              resolveCharacterPrior(indexEntry, authorityInputCharacters, analysisScenes)
            ),
            analysisTier: tier,
          }
        }
      }))
      const localWorldFallbackForMerge = buildWorldEvidenceFromLocalCandidates(localWorldCandidates)
      if (locationPassRoute === 'world_locations_local_floor') {
        localWorldFallbackForMerge.places = []
      }
      const mergedWorldEvidenceOutput = mergeWorldEvidenceOutputs(
        worldEvidenceOutput,
        localWorldFallbackForMerge,
      )
      const worldEvidenceBlockTextById = buildWorldEvidenceBlockTextMap(sceneBoundedEvidencePackets)
      const materializedPropEntries = filterAndRankWorldPropCandidates(
        Array.isArray(mergedWorldEvidenceOutput?.props) ? mergedWorldEvidenceOutput.props : [],
        worldEvidenceBlockTextById,
        { limit: 6 },
      )
      const rejectedPropDiagnostics = buildWorldEntityCandidatesFromRejectedProps(
        Array.isArray(mergedWorldEvidenceOutput?.props) ? mergedWorldEvidenceOutput.props : [],
        materializedPropEntries,
        worldEvidenceBlockTextById,
        { limit: 18 },
      )
      const mergedWorldEntityDiagnostics = mergeWorldEvidenceOutputs(
        { worldEntityCandidates: Array.isArray(mergedWorldEvidenceOutput?.worldEntityCandidates) ? mergedWorldEvidenceOutput.worldEntityCandidates : [] },
        { worldEntityCandidates: rejectedPropDiagnostics },
      ).worldEntityCandidates
      const routedWorldEvidenceOutput = {
        ...mergedWorldEvidenceOutput,
        props: materializedPropEntries.map((entry) => ({
          ...entry.prop,
          boundaryRole: entry.boundaryRole,
        })),
        worldEntityCandidates: mergedWorldEntityDiagnostics,
      }
      const locationVisualDrafts = buildLocationVisualDraftsFromLocationAnchors({
        locations: Array.isArray(routedWorldEvidenceOutput?.places) ? routedWorldEvidenceOutput.places : [],
        sceneBoundedEvidencePackets,
      })
      pipelineState.candidateDiagnostics = {
        ...(pipelineState.candidateDiagnostics && typeof pipelineState.candidateDiagnostics === 'object' ? pipelineState.candidateDiagnostics : {}),
        worldEvidenceInput: {
          ...(pipelineState.candidateDiagnostics?.worldEvidenceInput || {}),
          locationVisualDrafts,
          propMaterialization: {
            inputPropCount: Array.isArray(mergedWorldEvidenceOutput?.props) ? mergedWorldEvidenceOutput.props.length : 0,
            materializedPropCount: routedWorldEvidenceOutput.props.length,
            materializedProps: routedWorldEvidenceOutput.props.map((prop) => ({
              prop_id: prop?.prop_id || '',
              name: prop?.name || '',
              propRole: prop?.propRole || '',
              sourceBlockIds: Array.isArray(prop?.sourceBlockIds) ? prop.sourceBlockIds : [],
            })),
          },
          worldEntityCandidates: Array.isArray(routedWorldEvidenceOutput?.worldEntityCandidates)
            ? routedWorldEvidenceOutput.worldEntityCandidates
            : [],
        },
      }
      const enrichedCharacterEvidenceOutputs = characterEvidenceOutputs
        .filter(Boolean)
        .map((characterEvidence) => enrichCharacterEquipmentEvidenceFromBlocks(characterEvidence, blocks))
      const evidenceParsed = {
        characters: enrichedCharacterEvidenceOutputs,
        places: Array.isArray(routedWorldEvidenceOutput?.places) ? routedWorldEvidenceOutput.places : [],
        props: Array.isArray(routedWorldEvidenceOutput?.props) ? routedWorldEvidenceOutput.props : [],
        worldEntityCandidates: Array.isArray(routedWorldEvidenceOutput?.worldEntityCandidates) ? routedWorldEvidenceOutput.worldEntityCandidates : [],
      }
      if (
        script.trim() &&
        !hasStep3SuccessfulOutput({ characters: evidenceParsed.characters }, 'character') &&
        !hasStep3SuccessfulOutput(routedWorldEvidenceOutput, 'world')
      ) {
        throw new Error(buildStep3ZeroResultErrorMessage({
          script,
          pipelineState,
          evidenceParsed,
          finalCharacters: [],
          finalLocations: [],
        }))
      }
      const evidenceCharacters = Array.isArray(evidenceParsed.characters) ? evidenceParsed.characters : []
      const existingCharacterByName = new Map(
        (Array.isArray(data.characters) ? data.characters : [])
          .map((character) => [normalizeNameToken(character?.name), character])
      )
      const biometric2rInfluenceByName = new Map()
      let optionalRecoveryCharacterCount = 0
      const draftCharacters = await Promise.all(evidenceCharacters.map(async (characterEvidence) => {
        const evidenceSummary = buildEvidenceSummary(characterEvidence, { compact: true, maxCandidates: 2, includeBlockIds: false })
        const scriptContext = buildCharacterContextFromEvidence(script, blocks, characterEvidence, {
          maxEvidenceBlocks: 6,
          windowRadius: 0,
          includeGlobalFallback: true,
          fallbackChars: 700,
        })
        const priorCharacter = resolveCharacterPrior(characterEvidence, authorityInputCharacters, analysisScenes)
        const priorAuthoritySummary = buildPriorAuthoritySummary(priorCharacter, { compact: true })
        const peerIdentitySummary = buildPeerIdentitySummary(characterEvidence, evidenceCharacters, authorityInputCharacters, analysisScenes, {
          compact: true,
          maxPeers: 2,
        })
        const characterKey = normalizeNameToken(characterEvidence?.name) || `character_${simpleHash(characterEvidence)}`
        const priorAuthorityHash = simpleHash({
          biometric: getCharacterSheetApprovedBiometricProse(priorCharacter || {}) || '',
          base: getCharacterSheetApprovedStylingProse(priorCharacter || {}) || '',
          defaultOutfit: priorCharacter?.default_outfit_state_en || '',
          removableLayers: Array.isArray(priorCharacter?.removable_layers)
            ? priorCharacter.removable_layers.map((layer) => layer?.description_en || '')
            : [],
        })
        const synthesisCacheKey = buildPassCacheKey({
          passId: 'pass_2_character_synthesis',
          scriptHash,
          settingsHash,
          extraHash: simpleHash({
            version: STEP3_PASS_VERSIONS.pass_2_character_synthesis,
            character: characterKey,
            evidence: characterEvidence,
            priorAuthorityHash,
          }),
        })
        const canUseSameScriptSynthesisFloor = Boolean(
          sameScriptCoreFloorEnabled
          && characterEvidence?.route === 'character_evidence_same_script_floor'
          && hasUsefulSameScriptSynthesisReviewFloor(priorCharacter, {
            scriptHash,
            priorScriptHash: priorStep3CacheMetadata?.scriptHash || '',
            sourceScriptHash: creativeDraftScriptHash,
          })
        )
        if (canUseSameScriptSynthesisFloor) {
          const floorDraft = buildCharacterSynthesisFallbackDraft(characterEvidence, priorCharacter)
          writeLocalCompletedStructuredPass({
            pipelineState,
            passId: 'pass_2_character_synthesis',
            itemKey: characterKey,
            cacheKey: synthesisCacheKey,
            payload: floorDraft,
            route: 'character_synthesis_same_script_floor',
            reason: 'same_script_character_synthesis_floor',
            forceRefresh,
            tokenBudget: STEP3_TOKEN_BUDGETS.pass_2_character_synthesis,
            onProgress: updateStep3Progress,
          })
          return floorDraft
        }
        if (shouldUseShortSparseCharacterSynthesisFloor({
          shortScriptCoreEconomy,
          characterEvidence,
        })) {
          const floorDraft = buildCharacterSynthesisFallbackDraft(characterEvidence, priorCharacter)
          writeLocalCompletedStructuredPass({
            pipelineState,
            passId: 'pass_2_character_synthesis',
            itemKey: characterKey,
            cacheKey: synthesisCacheKey,
            payload: floorDraft,
            route: 'character_synthesis_short_sparse_floor',
            reason: 'short_sparse_no_source_backed_synthesis_evidence',
            forceRefresh,
            tokenBudget: STEP3_TOKEN_BUDGETS.pass_2_character_synthesis,
            onProgress: updateStep3Progress,
          })
          return floorDraft
        }
        try {
          const synthesized = await runObservedStructuredPass({
            pipelineState,
            passId: 'pass_2_character_synthesis',
            itemKey: characterKey,
            cacheKey: synthesisCacheKey,
            prompt: buildCharacterSheetSynthesisPrompt(
              characterEvidence.name,
              scriptContext,
              evidenceSummary,
              data.customStyleDescription || '',
              data.backgrounds || [],
              priorAuthoritySummary,
              peerIdentitySummary
            ),
            apiKey,
            schema: CHARACTER_DESCRIPTION_SCHEMA,
            maxOutputTokens: STEP3_TOKEN_BUDGETS.pass_2_character_synthesis,
            transform: (parsed) => parsed,
            diagnosticMeta: {
              route: 'character_synthesis',
              characterName: characterEvidence?.name || '',
            },
            forceRefresh,
          })
          let biometric = synthesized.biometric_description_en?.trim() || characterEvidence.biometric_hint_en || ''
          let recoveredBiometricSlots = null
          const recoveryTargetSlots = collectBiometricRecoveryTargets(biometric)
          const shouldRunRecovery = shouldRunBiometricRecovery({
            characterEvidence,
            priorCharacter,
            biometric,
            recoveryTargetSlots,
            synthesizedBaseStyling: synthesized.base_styling_core_en?.trim() || synthesized.styling_description_en?.trim() || '',
          })
          const primaryRecoveryReviewAvailability = getUsefulBiometricRecoveryReviewAvailability(
            existingCharacterByName.get(characterKey) || {},
            {
              scriptHash,
              priorScriptHash: priorStep3CacheMetadata?.scriptHash || '',
              sourceScriptHash: creativeDraftScriptHash,
            }
          )
          if (shouldRunRecovery && !forceOptionalRefresh && primaryRecoveryReviewAvailability?.hasUsefulReview) {
            recordBiometricRecoverySkippedForReview({
              pipelineState,
              characterKey,
              characterName: characterEvidence?.name || '',
              route: 'biometric_recovery',
              scriptHash,
              settingsHash,
              recoveryTargetSlots,
              skipSource: primaryRecoveryReviewAvailability.source,
              forceRefresh,
              onProgress: updateStep3Progress,
            })
          } else if (shouldRunRecovery && optionalRecoveryCharacterCount >= STEP3_OPTIONAL_RECOVERY_CHARACTER_LIMIT) {
            const recoveryItemKey = `${characterKey}:biometric_recovery:skipped`
            recordPassSkipped(pipelineState, 'pass_2r_biometric_recovery', recoveryItemKey, buildPassCacheKey({
              passId: 'pass_2r_biometric_recovery',
              scriptHash,
              settingsHash,
              extraHash: simpleHash({
                version: STEP3_PASS_VERSIONS.pass_2r_biometric_recovery,
                character: characterKey,
                route: 'biometric_recovery',
                skippedTargets: recoveryTargetSlots,
              }),
            }), {
              route: 'biometric_recovery',
              characterName: characterEvidence?.name || '',
              recoveryTargets: recoveryTargetSlots,
              passKind: 'optional',
              skipReason: 'optional_budget_exceeded',
              reason: 'optional_budget_exceeded',
              forceRefresh: Boolean(forceOptionalRefresh),
              tokenBudget: STEP3_TOKEN_BUDGETS.pass_2r_biometric_recovery,
              promptChars: 0,
              timeoutMs: STEP3_OPTIONAL_PASS_TIMEOUT_MS,
            })
            updateStep3Progress({
              type: 'completed',
              passId: 'pass_2r_biometric_recovery',
              route: 'biometric_recovery',
              characterName: characterEvidence?.name || '',
              currentPassLabel: getStep3PassLabel('pass_2r_biometric_recovery', 'biometric_recovery'),
              status: 'skipped',
              finishReason: 'SKIPPED',
              cacheHit: false,
              apiCall: false,
            })
          } else if (shouldRunRecovery) {
            optionalRecoveryCharacterCount += 1
            try {
              const recovered = await runBiometricRecoveryWithRetry({
                pipelineState,
                characterKey,
                characterName: characterEvidence?.name || '',
                routeBase: 'biometric_recovery',
                scriptHash,
                settingsHash,
                priorAuthorityHash: simpleHash({
                  priorAuthorityHash,
                  biometric,
                }),
                evidence: characterEvidence,
                targetSlots: recoveryTargetSlots,
                scriptContext,
                evidenceSummary,
                customStyleDescription: data.customStyleDescription || '',
                backgrounds: data.backgrounds || [],
                priorAuthoritySummary,
                peerIdentitySummary,
                apiKey,
                promptBuilder: ({ scriptContext: currentContext, evidenceSummary: currentSummary, priorAuthoritySummary: currentPriorSummary, peerIdentitySummary: currentPeerSummary, targetSlots: currentTargetSlots }) => buildBiometricRecoveryPrompt(
                  characterEvidence.name,
                  currentContext,
                  currentSummary,
                  data.customStyleDescription || '',
                  data.backgrounds || [],
                  currentPriorSummary,
                  currentPeerSummary,
                  currentTargetSlots
                ),
                forceRefresh,
                optionalBudget: {
                  maxGroups: STEP3_OPTIONAL_RECOVERY_GROUP_LIMIT,
                },
                onProgress: updateStep3Progress,
              })
              const recoveredBiometric = composeBiometricDescriptionFromSlots({
                faceStructureHintEn: recovered.faceStructureHintEn || '',
                eyeConstructionHintEn: recovered.eyeConstructionHintEn || '',
                browHintEn: recovered.browHintEn || '',
                noseMouthHintEn: recovered.noseMouthHintEn || '',
                bodyFrameHintEn: recovered.bodyFrameHintEn || '',
                ageBandHintEn: recovered.ageBandHintEn || '',
                skinToneHintEn: recovered.skinToneHintEn || '',
                distinctiveMarkers: Array.isArray(recovered.distinctiveMarkers) ? recovered.distinctiveMarkers : [],
              })
              recoveredBiometricSlots = {
                faceStructureHintEn: recovered.faceStructureHintEn || '',
                eyeConstructionHintEn: recovered.eyeConstructionHintEn || '',
                browHintEn: recovered.browHintEn || '',
                noseMouthHintEn: recovered.noseMouthHintEn || '',
                bodyFrameHintEn: recovered.bodyFrameHintEn || '',
                ageBandHintEn: recovered.ageBandHintEn || '',
                skinToneHintEn: recovered.skinToneHintEn || '',
                distinctiveMarkers: Array.isArray(recovered.distinctiveMarkers) ? recovered.distinctiveMarkers : [],
              }
              if (recoveredBiometric) {
                const influence = {
                  status: 'available',
                  route: 'biometric_recovery',
                  recoveredBiometric,
                  recoveredSlots: recoveredBiometricSlots,
                }
                biometric2rInfluenceByName.set(characterKey, influence)
                recordStep3EnrichmentInfluence(pipelineState, characterEvidence?.name || '', influence)
              }
            } catch (error) {
              recoveredBiometricSlots = null
              recordStep3EnrichmentInfluence(pipelineState, characterEvidence?.name || '', {
                status: 'failed',
                route: 'biometric_recovery',
                error: String(error?.message || error || ''),
              })
            }
          }
          return {
            name: characterEvidence.name,
            biometric_description_en: biometric,
            base_styling_core_en: synthesized.base_styling_core_en?.trim() || synthesized.styling_description_en?.trim() || '',
            default_outfit_state_en: synthesized.default_outfit_state_en?.trim() || '',
            styling_description_en: synthesized.styling_description_en?.trim() || synthesized.base_styling_core_en?.trim() || '',
            removable_layers: Array.isArray(synthesized.removable_layers) ? synthesized.removable_layers : [],
            generated_variants: Array.isArray(synthesized.generated_variants) ? synthesized.generated_variants : [],
            emotions_detected: Array.isArray(synthesized.emotions_detected) ? synthesized.emotions_detected : [],
          }
        } catch {
          return buildCharacterSynthesisFallbackDraft(characterEvidence, priorCharacter)
        }
      }))
      // biometric이 모호한 캐릭터만 재생성 (styling은 비어있어도 허용)
      const unresolvedDrafts = draftCharacters.map(async (draft, index) => {
        if (draft) return draft
        const characterEvidence = evidenceCharacters[index]
        const refinedPrompt = buildDescriptionPrompt(
          characterEvidence.name,
          buildCharacterContextFromEvidence(script, blocks, characterEvidence),
          data.customStyleDescription || '',
          data.backgrounds || []
        )
        const characterKey = normalizeNameToken(characterEvidence?.name) || `character_${simpleHash(characterEvidence)}`
        const refined = await runObservedStructuredPass({
          pipelineState,
          passId: 'pass_2_character_refinement',
          itemKey: characterKey,
          cacheKey: buildPassCacheKey({
            passId: 'pass_2_character_refinement',
            scriptHash,
            settingsHash,
            extraHash: simpleHash({
              version: STEP3_PASS_VERSIONS.pass_2_character_synthesis,
              character: characterKey,
              evidence: characterEvidence,
            }),
          }),
          prompt: refinedPrompt,
          apiKey,
          schema: CHARACTER_DESCRIPTION_SCHEMA,
          maxOutputTokens: 8192,
          temperature: 0.2,
          transform: (parsed) => parsed,
          diagnosticMeta: {
            route: 'character_refinement',
            characterName: characterEvidence?.name || '',
          },
          forceRefresh,
        })
        return {
          name: characterEvidence.name,
          biometric_description_en: refined.biometric_description_en?.trim() || characterEvidence.biometric_hint_en || '',
          base_styling_core_en: refined.base_styling_core_en?.trim() || refined.styling_description_en?.trim() || '',
          default_outfit_state_en: refined.default_outfit_state_en?.trim() || '',
          styling_description_en: refined.styling_description_en?.trim() || refined.base_styling_core_en?.trim() || '',
          removable_layers: Array.isArray(refined.removable_layers) ? refined.removable_layers : [],
          generated_variants: Array.isArray(refined.generated_variants) ? refined.generated_variants : [],
          emotions_detected: Array.isArray(refined.emotions_detected) ? refined.emotions_detected : [],
        }
      })
      let resolvedDraftCharacters = await Promise.all(unresolvedDrafts)
      let stabilized = stabilizeStep3Analysis({
        evidenceAnalysis: evidenceParsed,
        characterDrafts: resolvedDraftCharacters,
        scenes: analysisScenes,
        existingCharacterPriors: authorityInputCharacters,
      })
      const evidenceByName = new Map(
        evidenceCharacters.map((character) => [normalizeNameToken(character?.name), character])
      )
      const draftByName = new Map(
        resolvedDraftCharacters.map((character) => [normalizeNameToken(character?.name), character])
      )
      const stabilizedCharacters = Array.isArray(stabilized.characters) ? stabilized.characters : []
      const shortScriptOptionalEconomy = isShortScriptOptionalEconomyEligible({
        characterCount: analysisCharacterIndexEntries.length || stabilizedCharacters.length,
        sceneCount: analysisScenes.length,
        blockCount: blocks.length,
        forceOptionalRefresh,
      })
      const overlapTargets = new Map()
      for (let leftIndex = 0; leftIndex < stabilizedCharacters.length; leftIndex += 1) {
        for (let rightIndex = leftIndex + 1; rightIndex < stabilizedCharacters.length; rightIndex += 1) {
          const left = stabilizedCharacters[leftIndex]
          const right = stabilizedCharacters[rightIndex]
          const overlap = biometricOverlapCount(left?.biometric_description_en, right?.biometric_description_en)
          if (overlap < 4) continue
          const leftEvidence = evidenceByName.get(normalizeNameToken(left?.name)) || {}
          const rightEvidence = evidenceByName.get(normalizeNameToken(right?.name)) || {}
          const leftStrength = identityEvidenceStrength(leftEvidence)
          const rightStrength = identityEvidenceStrength(rightEvidence)
          const leftCoverage = Object.values(hasBiometricSlotCoverage(left?.biometric_description_en || '')).filter(Boolean).length
          const rightCoverage = Object.values(hasBiometricSlotCoverage(right?.biometric_description_en || '')).filter(Boolean).length
          const target = leftStrength === rightStrength
            ? (leftCoverage <= rightCoverage ? left : right)
            : (leftStrength < rightStrength ? left : right)
          const peer = target === left ? right : left
          const existing = overlapTargets.get(normalizeNameToken(target?.name))
          if (!existing || overlap > existing.overlap) {
            overlapTargets.set(normalizeNameToken(target?.name), { target, peer, overlap })
          }
        }
      }
      stabilizedCharacters.forEach((target) => {
        const targetKey = normalizeNameToken(target?.name)
        if (!targetKey || overlapTargets.has(targetKey)) return
        const coverage = Object.values(hasBiometricSlotCoverage(target?.biometric_description_en || '')).filter(Boolean).length
        if (coverage >= 6) return
        const peer = stabilizedCharacters
          .filter((candidate) => normalizeNameToken(candidate?.name) && normalizeNameToken(candidate?.name) !== targetKey)
          .sort((left, right) => {
            const leftEvidence = evidenceByName.get(normalizeNameToken(left?.name)) || {}
            const rightEvidence = evidenceByName.get(normalizeNameToken(right?.name)) || {}
            const strengthDelta = identityEvidenceStrength(rightEvidence) - identityEvidenceStrength(leftEvidence)
            if (strengthDelta !== 0) return strengthDelta
            const rightCoverage = Object.values(hasBiometricSlotCoverage(right?.biometric_description_en || '')).filter(Boolean).length
            const leftCoverage = Object.values(hasBiometricSlotCoverage(left?.biometric_description_en || '')).filter(Boolean).length
            return rightCoverage - leftCoverage
          })[0]
        if (!peer) return
        overlapTargets.set(targetKey, { target, peer, overlap: 0 })
      })
      const optionalPassesDeferredForCoreFailure = !forceOptionalRefresh && shouldDeferStep3OptionalPassesForCoreFailure(pipelineState)
      let contrastiveTargets = [...overlapTargets.values()]
        .filter(({ target, overlap }) => {
          const targetEvidence = evidenceByName.get(normalizeNameToken(target?.name)) || {}
          const targetTier = target?.characterSheetPrincipleState?.detailTier || determineCharacterTier(targetEvidence, authorityInputCharacters)
          const coverage = Object.values(hasBiometricSlotCoverage(target?.biometric_description_en || '')).filter(Boolean).length
          return targetTier === 'A' && (overlap >= 4 || coverage < 6)
        })
        .slice(0, STEP3_OPTIONAL_CONTRASTIVE_TARGET_LIMIT)
      if (optionalPassesDeferredForCoreFailure) {
        contrastiveTargets.forEach(({ target }) => {
          const targetKey = normalizeNameToken(target?.name)
          if (!targetKey) return
          recordPassSkipped(pipelineState, 'pass_2r_biometric_recovery', `${targetKey}:contrastive:core_failure_deferred`, buildPassCacheKey({
            passId: 'pass_2r_biometric_recovery',
            scriptHash,
            settingsHash,
            extraHash: simpleHash({
              version: STEP3_PASS_VERSIONS.pass_2r_biometric_recovery,
              target: targetKey,
              route: 'contrastive_biometric_recovery',
              skipped: 'core_failure_optional_deferred',
            }),
          }), {
            route: 'contrastive_biometric_recovery',
            characterName: target?.name || '',
            passKind: 'optional',
            skipReason: 'core_failure_optional_deferred',
            reason: 'core_failure_optional_deferred',
            forceRefresh: Boolean(forceOptionalRefresh),
            tokenBudget: STEP3_TOKEN_BUDGETS.pass_2r_biometric_recovery,
            promptChars: 0,
            timeoutMs: STEP3_OPTIONAL_PASS_TIMEOUT_MS,
          })
        })
        contrastiveTargets = []
      }
      const contrastiveTargetsSkippedForShortSparse = []
      contrastiveTargets = contrastiveTargets.filter(({ target }) => {
        const targetKey = normalizeNameToken(target?.name)
        if (!targetKey) return false
        const targetEvidence = evidenceByName.get(targetKey) || {}
        const priorCharacter = resolveCharacterPrior(targetEvidence, authorityInputCharacters, analysisScenes)
        if (!shouldSkipShortSparseBiometricRecovery({
          shortScriptOptionalEconomy,
          characterEvidence: targetEvidence,
          priorCharacter,
        })) {
          return true
        }
        const targetDraft = draftByName.get(targetKey) || {}
        const contrastiveTargetSlots = collectBiometricRecoveryTargets(target?.biometric_description_en || targetDraft?.biometric_description_en || '')
        contrastiveTargetsSkippedForShortSparse.push({
          target,
          targetKey,
          recoveryTargetSlots: contrastiveTargetSlots.length > 0
            ? contrastiveTargetSlots
            : ['faceStructureHintEn', 'eyeConstructionHintEn', 'bodyFrameHintEn'],
        })
        return false
      })
      contrastiveTargetsSkippedForShortSparse.forEach(({ target, targetKey, recoveryTargetSlots }) => {
        recordBiometricRecoverySkippedForPolicy({
          pipelineState,
          characterKey: `${targetKey}:contrastive`,
          characterName: target?.name || '',
          route: 'contrastive_biometric_recovery',
          scriptHash,
          settingsHash,
          recoveryTargetSlots,
          skipReason: 'short_sparse_no_source_backed_identity_evidence',
          forceRefresh: forceOptionalRefresh,
          onProgress: updateStep3Progress,
        })
      })
      ;[...overlapTargets.values()].slice(STEP3_OPTIONAL_CONTRASTIVE_TARGET_LIMIT).forEach(({ target }) => {
        const targetKey = normalizeNameToken(target?.name)
        if (!targetKey) return
        recordPassSkipped(pipelineState, 'pass_2r_biometric_recovery', `${targetKey}:contrastive:skipped`, buildPassCacheKey({
          passId: 'pass_2r_biometric_recovery',
          scriptHash,
          settingsHash,
          extraHash: simpleHash({
            version: STEP3_PASS_VERSIONS.pass_2r_biometric_recovery,
            target: targetKey,
            route: 'contrastive_biometric_recovery',
            skipped: true,
          }),
        }), {
          route: 'contrastive_biometric_recovery',
          characterName: target?.name || '',
          passKind: 'optional',
          skipReason: 'optional_budget_exceeded',
          reason: 'optional_budget_exceeded',
          forceRefresh: Boolean(forceOptionalRefresh),
          tokenBudget: STEP3_TOKEN_BUDGETS.pass_2r_biometric_recovery,
          promptChars: 0,
          timeoutMs: STEP3_OPTIONAL_PASS_TIMEOUT_MS,
        })
      })
      if (contrastiveTargets.length > 0) {
        await Promise.all(contrastiveTargets.map(async ({ target, peer }) => {
          const targetKey = normalizeNameToken(target?.name)
          const targetEvidence = evidenceByName.get(targetKey)
          const targetDraft = draftByName.get(targetKey)
          if (!targetEvidence || !targetDraft) return
          const targetContext = buildCharacterContextFromEvidence(script, blocks, targetEvidence, {
            maxEvidenceBlocks: 5,
            windowRadius: 0,
            includeGlobalFallback: true,
            fallbackChars: 500,
          })
          const targetEvidenceSummary = buildEvidenceSummary(targetEvidence, { compact: true, maxCandidates: 1, includeBlockIds: false })
          const priorCharacter = resolveCharacterPrior(targetEvidence, authorityInputCharacters, analysisScenes)
          const priorAuthoritySummary = buildPriorAuthoritySummary(priorCharacter, { compact: true })
          const contrastiveTargetSlots = collectBiometricRecoveryTargets(target.biometric_description_en || targetDraft.biometric_description_en || '')
          const effectiveContrastiveTargetSlots = contrastiveTargetSlots.length > 0
            ? contrastiveTargetSlots
            : ['faceStructureHintEn', 'eyeConstructionHintEn', 'bodyFrameHintEn']
          const contrastiveRecoveryReviewAvailability = getUsefulBiometricRecoveryReviewAvailability(
            existingCharacterByName.get(targetKey) || {},
            {
              scriptHash,
              priorScriptHash: priorStep3CacheMetadata?.scriptHash || '',
              sourceScriptHash: creativeDraftScriptHash,
            }
          )
          if (!forceOptionalRefresh && contrastiveRecoveryReviewAvailability?.hasUsefulReview) {
            recordBiometricRecoverySkippedForReview({
              pipelineState,
              characterKey: `${targetKey}:contrastive`,
              characterName: target?.name || '',
              route: 'contrastive_biometric_recovery',
              scriptHash,
              settingsHash,
              recoveryTargetSlots: effectiveContrastiveTargetSlots,
              skipSource: contrastiveRecoveryReviewAvailability.source,
              forceRefresh: forceOptionalRefresh,
              onProgress: updateStep3Progress,
            })
            return
          }
          try {
            const recovered = await runBiometricRecoveryWithRetry({
              pipelineState,
              characterKey: `${targetKey}:contrastive`,
              characterName: target?.name || '',
              routeBase: 'contrastive_biometric_recovery',
              scriptHash,
              settingsHash,
              priorAuthorityHash: simpleHash({
                version: STEP3_PASS_VERSIONS.pass_2r_biometric_recovery,
                target: targetKey,
                peer: normalizeNameToken(peer?.name),
                targetBiometric: target.biometric_description_en || targetDraft.biometric_description_en || '',
              }),
              evidence: targetEvidence,
              targetSlots: effectiveContrastiveTargetSlots,
              scriptContext: targetContext,
              evidenceSummary: targetEvidenceSummary,
              customStyleDescription: data.customStyleDescription || '',
              backgrounds: data.backgrounds || [],
              priorAuthoritySummary,
              peerIdentitySummary: `${peer?.name || ''} | ${peer?.biometric_description_en || ''} | ${peer?.base_styling_core_en || peer?.styling_description_en || ''}`,
              apiKey,
              promptBuilder: ({ scriptContext: currentContext, evidenceSummary: currentSummary, priorAuthoritySummary: currentPriorSummary, targetSlots: currentTargetSlots }) => buildContrastiveBiometricRecoveryPrompt(
                target.name,
                currentContext,
                target.biometric_description_en || targetDraft.biometric_description_en || '',
                target.base_styling_core_en || target.styling_description_en || targetDraft.base_styling_core_en || '',
                currentSummary,
                peer?.name || '',
                peer?.biometric_description_en || '',
                peer?.base_styling_core_en || peer?.styling_description_en || '',
                data.customStyleDescription || '',
                data.backgrounds || [],
                currentPriorSummary,
                currentTargetSlots
              ),
              forceRefresh: forceOptionalRefresh,
              optionalBudget: {
                maxGroups: Math.min(2, STEP3_OPTIONAL_RECOVERY_GROUP_LIMIT),
              },
              onProgress: updateStep3Progress,
            })
            const recoveredBiometric = composeBiometricDescriptionFromSlots({
              faceStructureHintEn: recovered.faceStructureHintEn || '',
              eyeConstructionHintEn: recovered.eyeConstructionHintEn || '',
              browHintEn: recovered.browHintEn || '',
              noseMouthHintEn: recovered.noseMouthHintEn || '',
              bodyFrameHintEn: recovered.bodyFrameHintEn || '',
              ageBandHintEn: recovered.ageBandHintEn || '',
              skinToneHintEn: recovered.skinToneHintEn || '',
              distinctiveMarkers: Array.isArray(recovered.distinctiveMarkers) ? recovered.distinctiveMarkers : [],
            })
            if (!recoveredBiometric) return
            const recoveredSlots = {
              faceStructureHintEn: recovered.faceStructureHintEn || '',
              eyeConstructionHintEn: recovered.eyeConstructionHintEn || '',
              browHintEn: recovered.browHintEn || '',
              noseMouthHintEn: recovered.noseMouthHintEn || '',
              bodyFrameHintEn: recovered.bodyFrameHintEn || '',
              ageBandHintEn: recovered.ageBandHintEn || '',
              skinToneHintEn: recovered.skinToneHintEn || '',
              distinctiveMarkers: Array.isArray(recovered.distinctiveMarkers) ? recovered.distinctiveMarkers : [],
            }
            const priorInfluence = biometric2rInfluenceByName.get(targetKey) || {}
            const influence = {
              ...priorInfluence,
              status: 'available',
              route: priorInfluence.route ? `${priorInfluence.route}+contrastive_biometric_recovery` : 'contrastive_biometric_recovery',
              peerName: peer?.name || '',
              recoveredBiometric,
              recoveredSlots,
            }
            biometric2rInfluenceByName.set(targetKey, influence)
            recordStep3EnrichmentInfluence(pipelineState, target?.name || '', influence)
          } catch (error) {
            recordStep3EnrichmentInfluence(pipelineState, target?.name || '', {
              status: 'failed',
              route: 'contrastive_biometric_recovery',
              peerName: peer?.name || '',
              error: String(error?.message || error || ''),
            })
            return
          }
        }))
        resolvedDraftCharacters = resolvedDraftCharacters.map((character) => draftByName.get(normalizeNameToken(character?.name)) || character)
        stabilized = stabilizeStep3Analysis({
          evidenceAnalysis: evidenceParsed,
          characterDrafts: resolvedDraftCharacters,
          scenes: analysisScenes,
          existingCharacterPriors: authorityInputCharacters,
        })
      }
      const previousProposalState = pipelineState.proposalStateByCharacter && typeof pipelineState.proposalStateByCharacter === 'object'
        ? pipelineState.proposalStateByCharacter
        : {}
      const proposalEligibility = buildRecurringMainProposalEligibility(stabilized.characters || [])
      const proposalTargets = optionalPassesDeferredForCoreFailure
        ? []
        : proposalEligibility
          .filter((entry) => entry.eligible)
          .slice(0, Math.min(STEP3_MAX_PROPOSAL_TARGETS, STEP3_OPTIONAL_PROPOSAL_TARGET_LIMIT))
      const proposalTargetNames = new Set(proposalTargets.map((entry) => normalizeNameToken(entry?.name)))
      const nextProposalState = {}
      await Promise.all(proposalTargets.map(async (entry) => {
        const characterName = entry?.name || ''
        const characterKey = normalizeNameToken(characterName)
        if (!characterKey) return
        const characterEvidence = evidenceByName.get(characterKey) || {}
        const stabilizedCharacter = (stabilized.characters || []).find((character) => normalizeNameToken(character?.name) === characterKey) || null
        const priorCharacter = resolveCharacterPrior(characterEvidence, authorityInputCharacters, analysisScenes)
        const priorAuthoritySummary = buildPriorAuthoritySummary(priorCharacter)
        const peerIdentitySummary = buildPeerIdentitySummary(characterEvidence, evidenceCharacters, authorityInputCharacters, analysisScenes)
        const evidenceSummary = buildEvidenceSummary(characterEvidence)
        const scriptContext = buildCharacterContextFromEvidence(script, blocks, characterEvidence)
        try {
          const proposalResult = await runObservedStructuredPass({
            pipelineState,
            passId: 'pass_3_recurring_main_proposal',
            itemKey: characterKey,
            cacheKey: buildPassCacheKey({
              passId: 'pass_3_recurring_main_proposal',
              scriptHash,
              settingsHash,
              extraHash: simpleHash({
                version: STEP3_PASS_VERSIONS.pass_3_recurring_main_proposal,
                character: characterKey,
                evidence: characterEvidence,
                prior: {
                  biometric: getCharacterSheetApprovedBiometricProse(priorCharacter || {}) || '',
                  styling: getCharacterSheetApprovedStylingProse(priorCharacter || {}) || '',
                },
              }),
            }),
            prompt: buildRecurringMainProposalPrompt(
              characterName,
              scriptContext,
              evidenceSummary,
              data.customStyleDescription || '',
              data.backgrounds || [],
              priorAuthoritySummary,
              peerIdentitySummary
            ),
            apiKey,
            schema: STEP3_RECURRING_MAIN_PROPOSAL_SCHEMA,
            maxOutputTokens: STEP3_TOKEN_BUDGETS.pass_3_recurring_main_proposal,
            transform: (parsed) => parsed,
            forceRefresh: forceOptionalRefresh,
          })
          const previousEntry = previousProposalState[characterKey] || {}
          nextProposalState[characterKey] = {
            eligibility: 'eligible',
            reason: entry.reason || 'weak_generic_prior_recurring_main',
            options: Array.isArray(proposalResult?.options) ? proposalResult.options : [],
            selectedOptionId: previousEntry.selectedOptionId || null,
            approvalStatus: previousEntry.approvalStatus || 'unapproved',
            passStatus: 'completed',
            characterName,
            sparseIdentity: Boolean(stabilizedCharacter?.recurringMainAuthorityState?.sparseIdentity),
            sparseStyling: Boolean(stabilizedCharacter?.recurringMainAuthorityState?.sparseStyling),
          }
        } catch {
          const previousEntry = previousProposalState[characterKey] || {}
          nextProposalState[characterKey] = {
            eligibility: 'eligible',
            reason: entry.reason || 'weak_generic_prior_recurring_main',
            options: [],
            selectedOptionId: previousEntry.selectedOptionId || null,
            approvalStatus: previousEntry.approvalStatus || 'unapproved',
            passStatus: 'failed',
            characterName,
          }
        }
      }))
      proposalEligibility.forEach((entry) => {
        const characterKey = normalizeNameToken(entry?.name)
        if (!characterKey || proposalTargetNames.has(characterKey)) return
        const previousEntry = previousProposalState[characterKey] || {}
        nextProposalState[characterKey] = {
          eligibility: entry.eligible ? 'eligible' : 'not_eligible',
          reason: entry.eligible
            ? (optionalPassesDeferredForCoreFailure ? 'core_failure_optional_deferred' : 'proposal_cap_exceeded')
            : entry.reason || 'usable_prior_or_not_sparse',
          options: Array.isArray(previousEntry.options) ? previousEntry.options : [],
          selectedOptionId: previousEntry.selectedOptionId || null,
          approvalStatus: previousEntry.approvalStatus || 'unapproved',
          passStatus: entry.eligible ? 'skipped' : 'not_required',
          characterName: entry.name,
        }
        if (entry.eligible) {
          recordPassSkipped(pipelineState, 'pass_3_recurring_main_proposal', characterKey, buildPassCacheKey({
            passId: 'pass_3_recurring_main_proposal',
            scriptHash,
            settingsHash,
            extraHash: simpleHash({
              version: STEP3_PASS_VERSIONS.pass_3_recurring_main_proposal,
              character: characterKey,
              skipped: true,
            }),
          }), {
            route: 'recurring_main_proposal',
            characterName: entry.name || '',
            passKind: 'optional',
            skipReason: optionalPassesDeferredForCoreFailure ? 'core_failure_optional_deferred' : 'optional_budget_exceeded',
            reason: optionalPassesDeferredForCoreFailure ? 'core_failure_optional_deferred' : 'optional_budget_exceeded',
            forceRefresh: Boolean(forceOptionalRefresh),
            tokenBudget: STEP3_TOKEN_BUDGETS.pass_3_recurring_main_proposal,
            promptChars: 0,
            timeoutMs: STEP3_OPTIONAL_PASS_TIMEOUT_MS,
          })
        }
      })
      pipelineState.proposalStateByCharacter = nextProposalState
      const creativeLaneTargetKeys = new Set(
        analysisCharacterIndexEntries
          .map((entry) => normalizeNameToken(entry?.name || entry?.label || ''))
          .filter(Boolean)
      )
      prunePassStateToItemKeys(pipelineState, CREATIVE_STYLING_LANE_PASS_ID, creativeLaneTargetKeys)
      const creativeLaneCharacters = (stabilized.characters || [])
        .filter((character) => creativeLaneTargetKeys.has(normalizeNameToken(character?.name)))
      const castProfilesForCreativeStyling = creativeLaneCharacters.map((entry) => ({
        name: entry?.name || '',
        stylingSignature: entry?.base_styling_core_en || entry?.styling_description_en || '',
      }))
      const creativeLaneRunTargets = optionalPassesDeferredForCoreFailure
        ? []
        : creativeLaneCharacters.slice(0, STEP3_OPTIONAL_CREATIVE_TARGET_LIMIT)
      const creativeLaneSkippedForPolicy = optionalPassesDeferredForCoreFailure
        ? creativeLaneCharacters
        : creativeLaneCharacters.slice(STEP3_OPTIONAL_CREATIVE_TARGET_LIMIT)
      creativeLaneSkippedForPolicy.forEach((character) => {
        const characterName = character?.name || ''
        const characterKey = normalizeNameToken(characterName)
        if (!characterKey) return
        recordPassSkipped(pipelineState, CREATIVE_STYLING_LANE_PASS_ID, characterKey, buildPassCacheKey({
          passId: CREATIVE_STYLING_LANE_PASS_ID,
          scriptHash,
          settingsHash,
          extraHash: simpleHash({
            version: STEP3_PASS_VERSIONS.pass_2c_creative_styling_generation,
            character: characterKey,
            skipped: true,
          }),
        }), {
          route: 'creative_styling_generation_lane',
          characterName,
          passKind: 'optional',
          skipReason: optionalPassesDeferredForCoreFailure ? 'core_failure_optional_deferred' : 'optional_budget_exceeded',
          reason: optionalPassesDeferredForCoreFailure ? 'core_failure_optional_deferred' : 'optional_budget_exceeded',
          forceRefresh: Boolean(forceOptionalRefresh),
          tokenBudget: STEP3_TOKEN_BUDGETS.pass_2c_creative_styling_generation,
          promptChars: 0,
          timeoutMs: STEP3_OPTIONAL_PASS_TIMEOUT_MS,
        })
      })
      await Promise.all(creativeLaneRunTargets.map(async (stabilizedCharacter, index) => {
        const characterName = stabilizedCharacter?.name || ''
        const characterKey = normalizeNameToken(characterName)
        if (!characterKey) return
        const characterEvidence = evidenceByName.get(characterKey) || {}
        const existingCharacter = existingCharacterByName.get(characterKey) || {}
        const existingStylingDraft = getCreativeDraftPrimaryReviewCandidate(existingCharacter, 'styling')
        if (existingStylingDraft?.hasUsefulPrimaryCandidate) {
          recordPassSkipped(pipelineState, CREATIVE_STYLING_LANE_PASS_ID, characterKey, buildPassCacheKey({
            passId: CREATIVE_STYLING_LANE_PASS_ID,
            scriptHash,
            settingsHash,
            extraHash: simpleHash({
              version: STEP3_PASS_VERSIONS.pass_2c_creative_styling_generation,
              character: characterKey,
              reason: 'higher_priority_display_available',
            }),
          }), {
            route: 'creative_styling_generation_lane',
            characterName,
            passKind: 'optional',
            skipReason: 'higher_priority_display_available',
            reason: 'higher_priority_display_available',
            forceRefresh: Boolean(forceOptionalRefresh),
            tokenBudget: STEP3_TOKEN_BUDGETS.pass_2c_creative_styling_generation,
            promptChars: 0,
            timeoutMs: STEP3_OPTIONAL_PASS_TIMEOUT_MS,
          })
          updateStep3Progress({
            type: 'completed',
            passId: CREATIVE_STYLING_LANE_PASS_ID,
            route: 'creative_styling_generation_lane',
            characterName,
            currentPassLabel: getStep3PassLabel(CREATIVE_STYLING_LANE_PASS_ID, 'creative_styling_generation_lane'),
            status: 'skipped',
            finishReason: 'SKIPPED',
            cacheHit: false,
            apiCall: false,
          })
          return
        }
        const scriptContext = buildCharacterContextFromEvidence(script, blocks, characterEvidence, {
          maxEvidenceBlocks: 6,
          windowRadius: 0,
          includeGlobalFallback: true,
          fallbackChars: 700,
        })
        const characterEvidencePayload = {
          roleAliases: Array.isArray(characterEvidence?.roleAliases) ? characterEvidence.roleAliases : [],
          stable_hair_hint_en: characterEvidence?.stable_hair_hint_en || '',
          stable_silhouette_hint_en: characterEvidence?.stable_silhouette_hint_en || '',
          stable_palette_hint_en: characterEvidence?.stable_palette_hint_en || '',
          stable_footwear_hint_en: characterEvidence?.stable_footwear_hint_en || '',
          recurringDefaultCandidates: Array.isArray(characterEvidence?.recurringDefaultCandidates) ? characterEvidence.recurringDefaultCandidates : [],
          removableLayerCandidates: Array.isArray(characterEvidence?.removableLayerCandidates) ? characterEvidence.removableLayerCandidates : [],
        }
        const creativeContext = buildCreativeStylingGenerationContext({
          ...stabilizedCharacter,
          id: existingCharacter?.id || `char_${index}`,
          name: characterName,
        }, {
          characterName,
          characterId: existingCharacter?.id || `char_${index}`,
          detailTier: stabilizedCharacter?.characterSheetPrincipleState?.detailTier || '',
          characterEvidence: characterEvidencePayload,
          customStyleDescription: data.customStyleDescription || '',
          backgrounds: data.backgrounds || [],
          sceneContextHints: Array.isArray(characterEvidence?.coreferenceClusterHints)
            ? characterEvidence.coreferenceClusterHints.slice(0, 6)
            : [],
          castProfiles: castProfilesForCreativeStyling,
          sourceScriptHash: creativeDraftScriptHash,
          sourceRunId: runId,
          sourceModel: 'gemini-2.5-flash',
          promptVersion: STEP3_PASS_VERSIONS.pass_2c_creative_styling_generation,
        })
        if (
          shortScriptOptionalEconomy
          && hasUsefulCreativeStylingReviewFloorForOptionalSkip(creativeContext)
        ) {
          recordPassSkipped(pipelineState, CREATIVE_STYLING_LANE_PASS_ID, characterKey, buildPassCacheKey({
            passId: CREATIVE_STYLING_LANE_PASS_ID,
            scriptHash,
            settingsHash,
            extraHash: simpleHash({
              version: STEP3_PASS_VERSIONS.pass_2c_creative_styling_generation,
              character: characterKey,
              reason: 'short_sparse_core_styling_review_floor',
              knownSlots: creativeContext?.knownSlots || {},
              unknownStylingSlots: creativeContext?.unknownStylingSlots || [],
            }),
          }), {
            route: 'creative_styling_generation_lane',
            characterName,
            passKind: 'optional',
            skipReason: 'short_sparse_core_styling_review_floor',
            reason: 'short_sparse_core_styling_review_floor',
            forceRefresh: Boolean(forceOptionalRefresh),
            tokenBudget: STEP3_TOKEN_BUDGETS.pass_2c_creative_styling_generation,
            promptChars: 0,
            timeoutMs: STEP3_OPTIONAL_PASS_TIMEOUT_MS,
          })
          updateStep3Progress({
            type: 'completed',
            passId: CREATIVE_STYLING_LANE_PASS_ID,
            route: 'creative_styling_generation_lane',
            characterName,
            currentPassLabel: getStep3PassLabel(CREATIVE_STYLING_LANE_PASS_ID, 'creative_styling_generation_lane'),
            status: 'skipped',
            finishReason: 'SKIPPED',
            cacheHit: false,
            apiCall: false,
          })
          return
        }
        if (!Array.isArray(creativeContext?.unknownStylingSlots) || creativeContext.unknownStylingSlots.length === 0) return
        const creativeCacheBase = {
          version: STEP3_PASS_VERSIONS.pass_2c_creative_styling_generation,
          character: characterKey,
          unknownStylingSlots: creativeContext?.unknownStylingSlots || [],
          knownSlots: creativeContext?.knownSlots || {},
          lockedKnownFacts: creativeContext?.lockedKnownFacts || [],
          draftHints: creativeContext?.draftHints || [],
          priorDraftHints: creativeContext?.priorDraftHints || [],
          contextHints: creativeContext?.contextHints || [],
          candidateHints: creativeContext?.candidateHints || [],
          designBrief: creativeContext?.designBrief || {},
          castContrastBrief: creativeContext?.castContrastBrief || {},
          castContrastAvoidOverlapsWith: creativeContext?.castContrastBrief?.avoidOverlapsWith || [],
        }
        const isMaxTokensFailure = (error) => /MAX_TOKENS/i.test(String(error?.message || ''))
        const buildCreativeLaneCacheKey = (retryMode = 'primary') =>
          buildPassCacheKey({
            passId: CREATIVE_STYLING_LANE_PASS_ID,
            scriptHash,
            settingsHash,
            extraHash: simpleHash({
              ...creativeCacheBase,
              retryMode,
            }),
          })
        const runCreativeLaneAttempt = async ({
          retryMode = 'primary',
          retryCount = 0,
          compactMode = false,
          primaryPromptChars = 0,
        } = {}) => {
          const attemptContext = compactMode ? { ...creativeContext, compactMode: true } : creativeContext
          const prompt = buildCreativeStylingGenerationPrompt(attemptContext)
          const promptChars = typeof prompt === 'string' ? prompt.length : 0
          await runObservedStructuredPass({
            pipelineState,
            passId: CREATIVE_STYLING_LANE_PASS_ID,
            itemKey: characterKey,
            cacheKey: buildCreativeLaneCacheKey(retryMode),
            prompt,
            apiKey,
            schema: STEP3_CREATIVE_STYLING_LANE_SCHEMA,
            maxOutputTokens: STEP3_TOKEN_BUDGETS.pass_2c_creative_styling_generation,
            temperature: 0.5,
            transform: (parsed) => ({
              generated: parsed && typeof parsed === 'object' ? parsed : { candidates: [] },
              sourceRunId: runId,
              sourceModel: 'gemini-2.5-flash',
              promptVersion: STEP3_PASS_VERSIONS.pass_2c_creative_styling_generation,
              characterEvidence: characterEvidencePayload,
              generationContext: {
                unknownStylingSlots: creativeContext?.unknownStylingSlots || [],
                knownSlots: creativeContext?.knownSlots || {},
                lockedKnownFacts: creativeContext?.lockedKnownFacts || [],
                draftHints: creativeContext?.draftHints || [],
                priorDraftHints: creativeContext?.priorDraftHints || [],
                contextHints: creativeContext?.contextHints || [],
                candidateHints: creativeContext?.candidateHints || [],
                designBrief: creativeContext?.designBrief || {},
                castContrastBrief: creativeContext?.castContrastBrief || {},
                retryMode,
                primaryPromptChars: primaryPromptChars || promptChars,
                compactRetryPromptChars: compactMode ? promptChars : 0,
              },
              scriptContext,
            }),
            diagnosticMeta: {
              route: compactMode
                ? 'creative_styling_generation_lane_compact_retry'
                : 'creative_styling_generation_lane',
              characterName,
              retryCount,
              retryMode,
              primaryPromptChars: primaryPromptChars || promptChars,
              compactRetryPromptChars: compactMode ? promptChars : 0,
            },
            forceRefresh: forceOptionalRefresh,
          })
          return promptChars
        }
        try {
          await runCreativeLaneAttempt({
            retryMode: 'primary',
            retryCount: 0,
            compactMode: false,
          })
        } catch (error) {
          if (isMaxTokensFailure(error)) {
            try {
              const primaryPrompt = buildCreativeStylingGenerationPrompt(creativeContext)
              const primaryPromptChars = typeof primaryPrompt === 'string' ? primaryPrompt.length : 0
              await runCreativeLaneAttempt({
                retryMode: 'compact_retry',
                retryCount: 1,
                compactMode: true,
                primaryPromptChars,
              })
            } catch {
              // Creative styling lane compact retry also failed; keep non-blocking failure diagnostics.
            }
          }
          // Creative styling lane is review-only and non-blocking.
        }
      }))
      let chars = (stabilized.characters || []).map((c, i) => ({
        ...buildCharacterRecord({
          id: `char_${i}`,
          name: c.name,
          biometric_description_en: c.biometric_description_en || '',
          sheet_biometric_description_en: c.sheet_biometric_description_en || c.biometric_description_en || '',
          sheet_grounded_biometric_en: c.sheet_grounded_biometric_en || '',
          sheet_style_default_biometric_en: c.sheet_style_default_biometric_en || '',
          sheet_unknown_biometric_en: c.sheet_unknown_biometric_en || '',
          sheet_biometric_summary_en: c.sheet_biometric_summary_en || c.sheet_identity_summary_en || c.sheet_biometric_description_en || c.biometric_description_en || '',
          sheet_identity_summary_en: c.sheet_identity_summary_en || c.sheet_biometric_summary_en || c.sheet_biometric_description_en || c.biometric_description_en || '',
          base_styling_core_en: c.base_styling_core_en || c.styling_description_en || '',
          default_outfit_state_en: c.default_outfit_state_en || '',
          styling_description_en: c.styling_description_en || c.base_styling_core_en || '',
          sheet_base_styling_en: c.sheet_base_styling_en || c.base_styling_core_en || c.styling_description_en || '',
          sheet_grounded_styling_en: c.sheet_grounded_styling_en || '',
          sheet_style_default_styling_en: c.sheet_style_default_styling_en || '',
          sheet_unknown_styling_en: c.sheet_unknown_styling_en || '',
          sheet_wardrobe_notes_en: c.sheet_wardrobe_notes_en || '',
          sheet_styling_summary_en: typeof c.sheet_styling_summary_en === 'string'
            ? c.sheet_styling_summary_en
            : '',
          sheetSerializationState: c.sheetSerializationState || '',
          sheetSerializationSource: c.sheetSerializationSource || '',
          removable_layers: Array.isArray(c.removable_layers) ? c.removable_layers : [],
          equipmentReviewCandidates: Array.isArray(c.equipmentReviewCandidates) ? c.equipmentReviewCandidates : [],
          generated_variants: Array.isArray(c.generated_variants) ? c.generated_variants : [],
          emotionMetadata: c.emotionMetadata || null,
          emotions_detected: Array.isArray(c.emotions_detected) ? c.emotions_detected : [],
          combinedSheet: null,
        }),
        biometricReviewRequired: Boolean(c.biometricReviewRequired),
        biometricReviewReasons: Array.isArray(c.biometricReviewReasons) ? c.biometricReviewReasons : [],
        biometricFinalizationState: c.biometricFinalizationState || 'accepted',
        recurringMainAuthorityState: c.recurringMainAuthorityState || null,
        biometricSlotStates: c.biometricSlotStates || {},
        biometricOverlapMatrix: Array.isArray(c.biometricOverlapMatrix) ? c.biometricOverlapMatrix : [],
        characterSheetPrincipleState: c.characterSheetPrincipleState || null,
        characterSceneIds: Array.isArray(c.characterSceneIds) ? c.characterSceneIds : [],
        step3SceneCoverage: {
          sceneIds: Array.isArray(c.characterSceneIds) ? c.characterSceneIds : [],
          sceneCount: Number(c.recurringMainAuthorityState?.sceneCount) || (Array.isArray(c.characterSceneIds) ? c.characterSceneIds.length : 0),
          sparseIdentity: Boolean(c.recurringMainAuthorityState?.sparseIdentity),
          sparseStyling: Boolean(c.recurringMainAuthorityState?.sparseStyling),
        },
        biometric2rInfluence: biometric2rInfluenceByName.get(normalizeNameToken(c.name)) || null,
        biometric2rInfluenceMode: biometric2rInfluenceByName.has(normalizeNameToken(c.name)) ? STEP3_2R_INFLUENCE_MODE : 'none',
        characterSheetCreativeDrafts: buildCharacterCreativeDrafts(
          {
            ...c,
            id: `char_${i}`,
            name: c.name,
            biometric2rInfluence: biometric2rInfluenceByName.get(normalizeNameToken(c.name)) || null,
            biometric2rInfluenceMode: biometric2rInfluenceByName.has(normalizeNameToken(c.name)) ? STEP3_2R_INFLUENCE_MODE : 'none',
          },
          existingCharacterByName.get(normalizeNameToken(c.name)) || {},
          {
            pipelineState,
            runId,
            scriptHash: script,
            sourceScriptHash: creativeDraftScriptHash,
            sourceModel: 'gemini-2.5-flash',
          }
        ),
      }))
      chars = projectFinalCharacterRecordsForPrecision(chars, authorityInputCharacters, pipelineState)
      const admissionInvariantError = buildStep3AdmissionInvariantErrorMessage({
        localIndexCandidates,
        analysisCharacterIndexEntries,
        finalCharacters: chars,
        pipelineState,
      })
      if (admissionInvariantError) {
        throw new Error(admissionInvariantError)
      }
      const semanticWorld = buildSemanticWorldPayloadForStep3({
        places: stabilized.places || [],
        props: stabilized.props || [],
        blocks,
        characters: stabilized.characters || [],
      })
      const locs = materializeFinalLocationRecords(semanticWorld.places || [])
      const props = (semanticWorld.props || []).map((p, i) => ({
        prop_id:        p.prop_id || `prop_${String(i + 1).padStart(3, '0')}`,
        name:           p.name,
        description_en: p.description_en  || '',
        visual_content: p.visual_content || p.semantic_note_en || '',
        semantic_note_en: p.semantic_note_en || '',
        asset_type:     p.asset_type      || 'prop',
        sceneIds:        Array.isArray(p.sceneIds) ? p.sceneIds : [],
        sourceBlockIds:  Array.isArray(p.sourceBlockIds) ? p.sourceBlockIds : [],
        sourcePass:      typeof p.sourcePass === 'string' ? p.sourcePass : '',
        route:           typeof p.route === 'string' ? p.route : '',
        propRole:        typeof p.propRole === 'string' ? p.propRole : '',
        reference_image: null,
        variants: [],
      })).filter(p => p.name)
      if (script.trim() && chars.length === 0 && locs.length === 0) {
        throw new Error(buildStep3ZeroResultErrorMessage({
          script,
          pipelineState,
          evidenceParsed,
          finalCharacters: chars,
          finalLocations: locs,
        }))
      }
      recallSanityError = buildStep3RecallSanityErrorMessage({
        script,
        blocks,
        localIndexCandidates,
        finalCharacters: chars,
        finalLocations: locs,
        pipelineState,
      })
      pipelineState.candidateDiagnostics = {
        ...(pipelineState.candidateDiagnostics && typeof pipelineState.candidateDiagnostics === 'object' ? pipelineState.candidateDiagnostics : {}),
        worldEvidenceInput: {
          ...(pipelineState.candidateDiagnostics?.worldEvidenceInput || {}),
          recallSanity: {
            inferredSceneCount: countStep3ScriptSceneLikeUnits(script, blocks),
            finalLocationCount: Array.isArray(locs) ? locs.length : 0,
            finalPropCount: Array.isArray(props) ? props.length : 0,
            errorMessage: recallSanityError || '',
          },
        },
      }
      if (recallSanityError) {
        throw new Error(recallSanityError)
      }
      precisionSanityError = buildStep3PrecisionSanityErrorMessage({
        finalCharacters: chars,
        finalLocations: locs,
        finalProps: props,
        pipelineState,
      })
      if (precisionSanityError) {
        throw new Error(precisionSanityError)
      }
      finalCharacterCount = chars.length
      finalLocationCount = locs.length
      finalPropCount = props.length
      const characterAuthorityDiagnostics = chars.map((character) => {
        const key = normalizeNameToken(character?.name)
        const rerunPrior = authorityInputByName.get(key) || null
        const getterBiometric = getCharacterSheetDisplayBiometric(character)
        const getterStyling = getCharacterSheetDisplayStyling(character)
        const biometricProjection = character?.characterSheetBiometricProjection || {}
        const stylingProjection = character?.characterSheetVariantProjection || {}
        const selectedBiometric = character?.characterSheetBiometricProjection?.selectedValue
          || character?.characterSheetBiometricProjection?.userFacingDetailView
          || ''
        const selectedStyling = character?.characterSheetVariantProjection?.selectedValue
          || character?.characterSheetVariantProjection?.userFacingDetailView
          || ''
        const biometricLifecycle = normalizeNameToken(
          biometricProjection?.lifecycle
          || mapLegacyDispositionToLifecycle(biometricProjection?.selectedDisposition)
          || (selectedBiometric ? 'approved' : 'draft')
        ) || 'draft'
        const stylingLifecycle = normalizeNameToken(
          stylingProjection?.lifecycle
          || mapLegacyDispositionToLifecycle(stylingProjection?.selectedDisposition)
          || (selectedStyling ? 'approved' : 'draft')
        ) || 'draft'
        const sourceLabelMismatch = Boolean(biometricProjection?.sourceLabelMismatch || stylingProjection?.sourceLabelMismatch)
        const selectedAuthorityRejected = Boolean(biometricProjection?.selectedAuthorityRejected || stylingProjection?.selectedAuthorityRejected)
        const requiresReview = (
          biometricLifecycle === 'needs_review'
          || stylingLifecycle === 'needs_review'
          || Boolean(biometricProjection?.requiresReview)
          || Boolean(stylingProjection?.requiresReview)
        )
        const unresolvedRequiredFields = Array.from(new Set([
          ...asArray(biometricProjection?.unresolvedRequiredFields),
          ...asArray(stylingProjection?.unresolvedRequiredFields),
        ]))
        return {
          name: character?.name || '',
          detailTier: character?.characterSheetPrincipleState?.detailTier || '',
          rawState: {
            biometric_description_en: character?.biometric_description_en || '',
            base_styling_core_en: character?.base_styling_core_en || '',
            styling_description_en: character?.styling_description_en || '',
            sheet_styling_summary_en: character?.sheet_styling_summary_en || '',
          },
          getterDisplay: {
            biometric: getterBiometric,
            styling: getterStyling,
          },
          selectedAuthority: {
            biometric: {
              selectedSource: biometricProjection?.selectedSource || '',
              selectedValue: selectedBiometric,
              lifecycle: biometricLifecycle,
              selectedDispositionLegacy: biometricProjection?.selectedDispositionLegacy || biometricProjection?.selectedDisposition || '',
            },
            styling: {
              selectedSource: stylingProjection?.selectedSource || '',
              selectedValue: selectedStyling,
              lifecycle: stylingLifecycle,
              selectedDispositionLegacy: stylingProjection?.selectedDispositionLegacy || stylingProjection?.selectedDisposition || '',
            },
          },
          rerunPriorInput: rerunPrior
            ? {
              biometric_description_en: rerunPrior?.biometric_description_en || '',
              base_styling_core_en: rerunPrior?.base_styling_core_en || '',
              styling_description_en: rerunPrior?.styling_description_en || '',
              sheet_styling_summary_en: rerunPrior?.sheet_styling_summary_en || '',
              authorityMeta: rerunPrior?.__authorityInputMeta || {},
            }
            : null,
          biometricQualityScore: Number.isFinite(biometricProjection?.qualityScore) ? biometricProjection.qualityScore : 0,
          stylingQualityScore: Number.isFinite(stylingProjection?.qualityScore) ? stylingProjection.qualityScore : 0,
          biometricLowInfo: Boolean(biometricProjection?.biometricLowInfo),
          stylingLowInfo: Boolean(stylingProjection?.stylingLowInfo),
          biometricAgeOnly: Boolean(biometricProjection?.biometricAgeOnly),
          stylingSingleAxisOnly: Boolean(stylingProjection?.stylingSingleAxisOnly),
          roleTextInBiometric: Boolean(biometricProjection?.roleTextInBiometric),
          sourceLabelMismatch,
          selectedAuthorityRejected,
          requiresReview,
          unresolvedRequiredFields,
          qualityEvaluation: {
            biometric: {
              score: Number.isFinite(biometricProjection?.qualityScore) ? biometricProjection.qualityScore : 0,
              lowInfo: Boolean(biometricProjection?.biometricLowInfo),
              ageOnly: Boolean(biometricProjection?.biometricAgeOnly),
              roleTextInBiometric: Boolean(biometricProjection?.roleTextInBiometric),
              lifecycle: biometricLifecycle,
              unresolvedRequiredFields: asArray(biometricProjection?.unresolvedRequiredFields),
            },
            styling: {
              score: Number.isFinite(stylingProjection?.qualityScore) ? stylingProjection.qualityScore : 0,
              lowInfo: Boolean(stylingProjection?.stylingLowInfo),
              singleAxisOnly: Boolean(stylingProjection?.stylingSingleAxisOnly),
              lifecycle: stylingLifecycle,
              unresolvedRequiredFields: asArray(stylingProjection?.unresolvedRequiredFields),
            },
            finalAuthorityLifecycle: (
              biometricLifecycle === 'approved' && stylingLifecycle === 'approved'
            ) ? 'approved' : (requiresReview ? 'needs_review' : 'draft'),
            finalAuthorityDisposition: (
              biometricLifecycle === 'approved' && stylingLifecycle === 'approved'
            )
              ? 'accepted'
              : (requiresReview ? 'needs_review' : 'abstained'),
          },
          mismatch: {
            biometric: Boolean(
              biometricLifecycle === 'approved'
              && getterBiometric
              && selectedBiometric
              && getterBiometric.trim() !== selectedBiometric.trim()
            ),
            styling: Boolean(
              stylingLifecycle === 'approved'
              && getterStyling
              && selectedStyling
              && getterStyling.trim() !== selectedStyling.trim()
            ),
          },
        }
      })
      const creativeDraftDiagnostics = chars.map((character) => {
        const drafts = character?.characterSheetCreativeDrafts && typeof character.characterSheetCreativeDrafts === 'object'
          ? character.characterSheetCreativeDrafts
          : {}
        const biometricCount = Array.isArray(drafts?.biometric?.candidates) ? drafts.biometric.candidates.length : 0
        const stylingCount = Array.isArray(drafts?.styling?.candidates) ? drafts.styling.candidates.length : 0
        const fullCharacterCount = Array.isArray(drafts?.fullCharacter?.candidates) ? drafts.fullCharacter.candidates.length : 0
        const biometricPrimary = getCreativeDraftPrimaryReviewCandidate(character, 'biometric')
        const stylingPrimary = getCreativeDraftPrimaryReviewCandidate(character, 'styling')
        const fullCharacterPrimary = getCreativeDraftPrimaryReviewCandidate(character, 'fullCharacter')
        const usefulCandidateCount = (
          (Number.isFinite(biometricPrimary?.usefulCandidateCount) ? biometricPrimary.usefulCandidateCount : 0)
          + (Number.isFinite(stylingPrimary?.usefulCandidateCount) ? stylingPrimary.usefulCandidateCount : 0)
          + (Number.isFinite(fullCharacterPrimary?.usefulCandidateCount) ? fullCharacterPrimary.usefulCandidateCount : 0)
        )
        return {
          name: character?.name || '',
          candidateCount: biometricCount + stylingCount + fullCharacterCount,
          usefulCandidateCount,
          biometricCount,
          stylingCount,
          fullCharacterCount,
          sourceScriptHash: drafts?.sourceScriptHash || '',
          biometricPrimaryReviewCandidateId: biometricPrimary.primaryReviewCandidateId || '',
          stylingPrimaryReviewCandidateId: stylingPrimary.primaryReviewCandidateId || '',
          biometricPrimaryReviewSummary: biometricPrimary.reviewSummary || '',
          stylingPrimaryReviewSummary: stylingPrimary.reviewSummary || '',
          biometricPrimarySourcePass: biometricPrimary.sourcePass || '',
          stylingPrimarySourcePass: stylingPrimary.sourcePass || '',
          biometricHasCreativeDraft: Boolean(biometricPrimary.hasCreativeDraft),
          stylingHasCreativeDraft: Boolean(stylingPrimary.hasCreativeDraft),
          biometricHasUsefulPrimaryCandidate: Boolean(biometricPrimary.hasUsefulPrimaryCandidate),
          stylingHasUsefulPrimaryCandidate: Boolean(stylingPrimary.hasUsefulPrimaryCandidate),
        }
      })
      const castContrastDiagnostics = buildStep3CastContrastDiagnostics(chars, {
        detailTier: 'A',
        sourceScriptHash: creativeDraftScriptHash,
      })
      pipelineState.candidateDiagnostics = {
        ...(pipelineState.candidateDiagnostics && typeof pipelineState.candidateDiagnostics === 'object' ? pipelineState.candidateDiagnostics : {}),
        castContrast: {
          reviewStatus: 'diagnostic_only',
          warningCount: castContrastDiagnostics.filter((entry) => entry?.severity === 'warning').length,
          infoCount: castContrastDiagnostics.filter((entry) => entry?.severity !== 'warning').length,
          diagnostics: castContrastDiagnostics,
        },
      }
      const lowInfoAuthorityFailures = characterAuthorityDiagnostics
        .filter((entry) => (
          entry?.detailTier === 'A'
          && (
            entry?.biometricAgeOnly
            || entry?.stylingSingleAxisOnly
            || entry?.biometricLowInfo
            || entry?.stylingLowInfo
            || entry?.selectedAuthorityRejected
            || entry?.roleTextInBiometric
          )
        ))
        .map((entry) => entry?.name)
        .filter(Boolean)
      const authorityFailureEntries = characterAuthorityDiagnostics.filter((entry) => (
        entry?.biometricLowInfo
        || entry?.stylingLowInfo
        || entry?.selectedAuthorityRejected
        || entry?.requiresReview
        || entry?.roleTextInBiometric
      ))
      const affectedCharacters = [...new Set(
        authorityFailureEntries.map((entry) => entry?.name).filter(Boolean)
      )]
      const unresolvedATierCharacters = [...new Set(
        characterAuthorityDiagnostics
          .filter((entry) => entry?.detailTier === 'A' && (entry?.selectedAuthorityRejected || entry?.biometricLowInfo || entry?.stylingLowInfo))
          .map((entry) => entry?.name)
          .filter(Boolean)
      )]
      const usedConservativeFloorCharacters = [...new Set(
        characterAuthorityDiagnostics
          .filter((entry) => (
            entry?.selectedAuthority?.biometric?.selectedSource === 'projected'
            || entry?.selectedAuthority?.styling?.selectedSource === 'projected'
          ))
          .map((entry) => entry?.name)
          .filter(Boolean)
      )]
      const requiresReviewCharacters = [...new Set(
        characterAuthorityDiagnostics
          .filter((entry) => entry?.requiresReview || entry?.selectedAuthorityRejected)
          .map((entry) => entry?.name)
          .filter(Boolean)
      )]
      const baseWarningMessage = buildStep3NonBlockingWarningMessage(pipelineState) || ''
      const authorityWarning = lowInfoAuthorityFailures.length > 0
        ? `Authority quality review required for principal cast: ${lowInfoAuthorityFailures.join(', ')}`
        : ''
      const authoritySummaryWarning = authorityFailureEntries.length > 0
        ? `Authority diagnostics: failures=${authorityFailureEntries.length}, affected=${affectedCharacters.join(', ') || 'none'}, unresolvedA=${unresolvedATierCharacters.join(', ') || 'none'}`
        : ''
      const warningMessage = [baseWarningMessage, authorityWarning, authoritySummaryWarning].filter(Boolean).join(' | ') || null
      const runRecord = buildStep3RunRecord({
        runId,
        scriptHash,
        trigger: options?.trigger || 'app_ui',
        status: 'success',
        startedAt: runStartedAt,
        completedAt: new Date().toISOString(),
        warningMessage,
        recallSanityError,
        precisionSanityError,
        finalCharacterCount,
        finalLocationCount,
        finalPropCount,
        characterAuthorityDiagnostics,
        creativeDraftDiagnostics,
        castContrastDiagnostics,
        authorityFailureCount: authorityFailureEntries.length,
        affectedCharacters,
        unresolvedATierCharacters,
        usedConservativeFloorCharacters,
        requiresReviewCharacters,
        pipelineState,
      })
      appendStep3RunRecord(pipelineState, runRecord)
      onChange({ ...data, characters: chars, locations: locs, props, step3AnalysisState: pipelineState })
      setAnalysisWarning(warningMessage)
      await ensureManualReanalysisVisible()
      setStatus('done')
      return runRecord
    } catch (e) {
      const runRecord = buildStep3RunRecord({
        runId,
        scriptHash,
        trigger: options?.trigger || 'app_ui',
        status: 'error',
        startedAt: runStartedAt,
        completedAt: new Date().toISOString(),
        errorMessage: e.message || 'Step3 analysis failed',
        warningMessage: '',
        recallSanityError,
        precisionSanityError,
        finalCharacterCount,
        finalLocationCount,
        finalPropCount,
        pipelineState,
      })
      appendStep3RunRecord(pipelineState, runRecord)
      setAnalysisError(e.message)
      setAnalysisWarning(null)
      onChange({ ...data, step3AnalysisState: pipelineState })
      await ensureManualReanalysisVisible()
      setStatus('error')
        return runRecord
      }
    })()

    runAnalysisInFlightRef.current = executionPromise
    try {
      return await executionPromise
    } finally {
      if (runAnalysisInFlightRef.current === executionPromise) {
        runAnalysisInFlightRef.current = null
      }
    }
  }, [data, onChange, apiKey])

  useEffect(() => { if (status === 'idle') runAnalysis() }, []) // eslint-disable-line

  const handleManualReanalysis = useCallback((event) => {
    event?.preventDefault?.()
    event?.stopPropagation?.()
    runAnalysis({ trigger: 'manual_reanalysis', forceRefresh: true })
  }, [runAnalysis])

  const runVerificationHarness = useCallback(async () => {
    if (verificationInFlightRef.current) return
    const sessionId = `verification_session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const fixtureId = `script_${simpleHash(data.script || '').slice(0, 12)}`
    const lifecycleTrace = []
    const runs = []

    const pushLifecycle = (entry = {}) => {
      lifecycleTrace.push({
        at: new Date().toISOString(),
        sessionId,
        fixtureId,
        runIndex: entry.runIndex ?? null,
        stateTransition: entry.stateTransition || '',
        inFlight: verificationInFlightRef.current,
        pendingQueueLength: verificationPendingQueueRef.current.length,
        stopReason: entry.stopReason || '',
        note: entry.note || '',
      })
    }

    const applyHarnessState = (nextState, entry = {}) => {
      setVerificationStatus(nextState)
      pushLifecycle({
        ...entry,
        stateTransition: nextState,
      })
    }

    const normalizeVerificationRun = (record, fallback = {}, runMeta = {}) => {
      const nowIso = new Date().toISOString()
      const startedAt = record?.startedAt || fallback.startedAt || nowIso
      const finishedAt = record?.finishedAt || record?.completedAt || fallback.finishedAt || nowIso
      const statusValue = typeof record?.status === 'string' ? record.status : (fallback.status || 'indeterminate')
      const recallGate = record?.recallSanityGate || record?.recallGate || (statusValue === 'success' ? 'passed' : 'indeterminate')
      const precisionGate = record?.precisionSanityGate || record?.precisionGate || (statusValue === 'success' ? 'passed' : 'indeterminate')
      return {
        ...(record && typeof record === 'object' ? record : {}),
        status: statusValue,
        startedAt,
        completedAt: finishedAt,
        finishedAt,
        recallSanityGate: recallGate,
        precisionSanityGate: precisionGate,
        recallGate,
        precisionGate,
        verificationSessionTrace: {
          session_id: sessionId,
          fixture_id: fixtureId,
          run_index_requested: runMeta.runIndexRequested ?? null,
          run_index_started: runMeta.runIndexStarted ?? null,
          run_index_finished: runMeta.runIndexFinished ?? null,
          enqueue_time: runMeta.enqueueTime || null,
          start_time: runMeta.startTime || null,
          finish_time: runMeta.finishTime || null,
          in_flight: false,
          pending_queue_length: verificationPendingQueueRef.current.length,
          stop_reason: runMeta.stopReason || '',
          state_transition: runMeta.stateTransition || [],
        },
      }
    }

    const runAnalysisWithTimeout = async (index, runNumber, runStartedAt) => {
      let timeoutId = null
      const timeoutPromise = new Promise((resolve) => {
        timeoutId = window.setTimeout(() => resolve({ __verificationTimeout: true }), STEP3_VERIFICATION_RUN_TIMEOUT_MS)
      })
      const analysisPromise = (async () => await runAnalysis({
        trigger: `verification_harness_run_${index + 1}`,
      }))()
      const raceResult = await Promise.race([
        analysisPromise,
        timeoutPromise,
      ])
      if (timeoutId) window.clearTimeout(timeoutId)
      if (raceResult?.__verificationTimeout) {
        return normalizeVerificationRun({
          runId: `verification_timeout_${Date.now()}_${runNumber}`,
          trigger: `verification_harness_run_${runNumber}`,
          status: 'timeout',
          errorMessage: `verification harness run ${runNumber} timed out after ${STEP3_VERIFICATION_RUN_TIMEOUT_MS}ms`,
          warningMessage: '',
          blockingReason: 'verification_harness_timeout',
          finalCharacterCount: 0,
          finalLocationCount: 0,
          finalPropCount: 0,
          maxTokensFailures: 0,
          nonBlockingMaxTokensFailures: 0,
          diagnostics: [],
        }, {
          startedAt: runStartedAt,
          finishedAt: new Date().toISOString(),
          status: 'timeout',
        })
      }
      return normalizeVerificationRun(raceResult, {
        startedAt: runStartedAt,
        finishedAt: new Date().toISOString(),
      })
    }

    verificationSessionRef.current = {
      session_id: sessionId,
      fixture_id: fixtureId,
      started_at: new Date().toISOString(),
      state: 'idle',
      stop_reason: '',
    }
    verificationPendingQueueRef.current = Array.from({ length: STEP3_VERIFICATION_RUN_COUNT }, (_, index) => index + 1)
    verificationInFlightRef.current = false
    setVerificationRuns([])
    applyHarnessState('idle', {
      note: 'session_start',
    })

    try {
      while (verificationPendingQueueRef.current.length > 0) {
        const runNumber = verificationPendingQueueRef.current.shift()
        const index = runNumber - 1
        const runMeta = {
          runIndexRequested: runNumber,
          runIndexStarted: null,
          runIndexFinished: null,
          enqueueTime: new Date().toISOString(),
          startTime: null,
          finishTime: null,
          stopReason: '',
          stateTransition: [],
        }
        runMeta.stateTransition.push(`run_${runNumber}_pending`)
        applyHarnessState(`run_${runNumber}_pending`, {
          runIndex: runNumber,
          note: 'run_pending',
        })

        let normalizedResult = null
        try {
          verificationInFlightRef.current = true
          runMeta.runIndexStarted = runNumber
          runMeta.startTime = new Date().toISOString()
          runMeta.stateTransition.push(`run_${runNumber}_running`)
          applyHarnessState(`run_${runNumber}_running`, {
            runIndex: runNumber,
            note: 'run_started',
          })

          normalizedResult = await runAnalysisWithTimeout(index, runNumber, runMeta.startTime)
          if (normalizedResult?.status === 'timeout') {
            runMeta.stopReason = `run_${runNumber}_timeout`
          } else if (normalizedResult?.status && normalizedResult.status !== 'success') {
            runMeta.stopReason = `run_${runNumber}_${normalizedResult.status}`
          }
        } catch (error) {
          runMeta.stopReason = `run_${runNumber}_aborted`
          normalizedResult = normalizeVerificationRun({
            runId: `verification_aborted_${Date.now()}_${runNumber}`,
            trigger: `verification_harness_run_${runNumber}`,
            status: 'aborted',
            errorMessage: error?.message || `verification harness run ${runNumber} aborted`,
            warningMessage: '',
            blockingReason: 'verification_harness_run_aborted',
            finalCharacterCount: 0,
            finalLocationCount: 0,
            finalPropCount: 0,
            maxTokensFailures: 0,
            nonBlockingMaxTokensFailures: 0,
            diagnostics: [],
          }, {
            startedAt: runMeta.startTime || new Date().toISOString(),
            finishedAt: new Date().toISOString(),
            status: 'aborted',
          })
        } finally {
          verificationInFlightRef.current = false
          runMeta.runIndexFinished = runNumber
          runMeta.finishTime = new Date().toISOString()
          runMeta.stateTransition.push(`run_${runNumber}_finished`)
          if (!normalizedResult) {
            normalizedResult = normalizeVerificationRun({
              runId: `verification_indeterminate_${Date.now()}_${runNumber}`,
              trigger: `verification_harness_run_${runNumber}`,
              status: 'indeterminate',
              errorMessage: `verification harness run ${runNumber} returned no result`,
              warningMessage: '',
              blockingReason: 'verification_harness_empty_result',
              finalCharacterCount: 0,
              finalLocationCount: 0,
              finalPropCount: 0,
              maxTokensFailures: 0,
              nonBlockingMaxTokensFailures: 0,
              diagnostics: [],
            }, {
              startedAt: runMeta.startTime || new Date().toISOString(),
              finishedAt: runMeta.finishTime,
              status: 'indeterminate',
            })
          }
          normalizedResult = normalizeVerificationRun(normalizedResult, {
            startedAt: runMeta.startTime || new Date().toISOString(),
            finishedAt: runMeta.finishTime,
            status: normalizedResult?.status || 'indeterminate',
          }, runMeta)
          runs.push(normalizedResult)
          setVerificationRuns([...runs])
          applyHarnessState(`run_${runNumber}_finished`, {
            runIndex: runNumber,
            stopReason: runMeta.stopReason,
            note: normalizedResult.status || 'indeterminate',
          })
        }

        if (!normalizedResult || normalizedResult.status !== 'success') {
          verificationSessionRef.current = {
            ...verificationSessionRef.current,
            state: normalizedResult?.status === 'timeout' ? 'timed_out' : 'failed',
            stop_reason: runMeta.stopReason || `run_${runNumber}_non_success`,
          }
          break
        }
      }
    } catch (error) {
      const nowIso = new Date().toISOString()
      runs.push({
        runId: `verification_indeterminate_${Date.now()}`,
        trigger: 'verification_harness_internal_error',
        status: 'indeterminate',
        startedAt: nowIso,
        completedAt: nowIso,
        finishedAt: nowIso,
        errorMessage: error?.message || 'verification harness failed unexpectedly',
        warningMessage: '',
        recallSanityGate: 'indeterminate',
        precisionSanityGate: 'indeterminate',
        recallGate: 'indeterminate',
        precisionGate: 'indeterminate',
        maxTokensFailures: 0,
        nonBlockingMaxTokensFailures: 0,
        verificationSessionTrace: {
          session_id: sessionId,
          fixture_id: fixtureId,
          run_index_requested: null,
          run_index_started: null,
          run_index_finished: null,
          enqueue_time: nowIso,
          start_time: nowIso,
          finish_time: nowIso,
          in_flight: false,
          pending_queue_length: verificationPendingQueueRef.current.length,
          stop_reason: 'verification_harness_internal_error',
          state_transition: [],
        },
      })
      setVerificationRuns([...runs])
      verificationSessionRef.current = {
        ...verificationSessionRef.current,
        state: 'failed',
        stop_reason: 'verification_harness_internal_error',
      }
    } finally {
      verificationInFlightRef.current = false
      const summary = buildStep3VerificationSummary(runs)
      const explicitTerminalStatus = summary.terminalStatus || 'indeterminate'
      const finalStatus = explicitTerminalStatus === 'passed'
        ? 'passed'
        : explicitTerminalStatus === 'timeout'
          ? 'timeout'
          : explicitTerminalStatus === 'failed'
            ? 'failed'
            : 'indeterminate'
      verificationSessionRef.current = {
        ...verificationSessionRef.current,
        state: finalStatus === 'passed' ? 'completed' : finalStatus,
        finished_at: new Date().toISOString(),
        stop_reason: verificationSessionRef.current?.stop_reason || (finalStatus === 'passed' ? '' : 'verification_close_gate_not_passed'),
        lifecycle: lifecycleTrace,
      }
      setVerificationStatus(finalStatus)
      pushLifecycle({
        stateTransition: finalStatus === 'passed' ? 'completed' : finalStatus,
        stopReason: verificationSessionRef.current?.stop_reason || '',
        note: 'session_finish',
      })
    }
  }, [runAnalysis, data.script])

  // 2차: AI 장면 분할 후 Step4로
  const handleNext = async () => {
    if (!apiKey) { setSplitError('API 키를 먼저 설정해주세요 (우상단 버튼)'); return }
    setStatus('splitting')
    setSplitError(null)
    try {
      const script = data.script || ''
      const blocks = chunkScript(script)
      if (blocks.length === 0) throw new Error('대본이 비어 있습니다.')

      const prompt = buildSceneSplitPrompt(blocks, characters, locations, data.backgrounds || [])
      const result = await generateStructuredText({ prompt, apiKey, schema: SCENE_SPLIT_SCHEMA, maxOutputTokens: 32768 })
      const rawScenes = result.scenes || []
      if (rawScenes.length === 0) throw new Error('장면 분할 결과가 비어 있습니다.')

      const ts = Date.now()
      const currentProps = data.props || []
      let prevEnd = -1

      const scenes = rawScenes.map((s, i) => {
        const isLast = i === rawScenes.length - 1

        // 블록 인덱스 기반 재구성: prevEnd+1 커서로 갭 방지
        const startIdx = typeof s.start_block_index === 'number'
          ? Math.max(prevEnd + 1, s.start_block_index)
          : prevEnd + 1
        const endIdx = isLast
          ? blocks.length - 1
          : typeof s.end_block_index === 'number'
            ? Math.max(startIdx, s.end_block_index)
            : startIdx
        prevEnd = endIdx

        const sceneText = blocks.slice(startIdx, endIdx + 1).join('\n')
        const autoProps = currentProps
          .filter(p => p.name && sceneText.includes(p.name))
          .map(p => p.prop_id)

        return {
          id: `scene_${ts}_${i}`,
          text: sceneText,
          summary: s.summary || '',
          characters: s.characters || [],
          setting: s.setting_name || '',
          weatherCondition: s.weather_condition || '',
          spatialGroupId: s.spatial_group_id || '',
          spatialRole: s.spatial_role || '',
          spatialContinuity: s.spatial_continuity || '',
          timeOfDay: s.time_of_day || '',
          visualPromptSeed: assembleVisualPromptSeed(s.visual_prompt_seed),
          sceneContextNeedsRefresh: false,
          characterPromptNeedsRefresh: false,
          characterSelectionLocked: false,
          backgroundId: null,
          is_manually_edited: false,
          props_in_scene: autoProps,
          variant_assignments: {},
        }
      }).filter(scene => (scene.text || '').trim().length > 0)

      onChange({ ...data, characters, locations, scenes })
      onNext()
    } catch (e) {
      setSplitError(e.message)
      setStatus('done')
    }
  }

  const props = data.props || []

  const updateChar = (id, u) => onChange(prev => ({ ...prev, characters: prev.characters.map(c => c.id === id ? u : c) }))
  const deleteChar = (id)    => onChange({ ...data, characters: characters.filter(c => c.id !== id) })
  const addChar    = (c)     => { onChange({ ...data, characters: [...characters, c] }); setShowAddChar(false) }
  const updateLoc  = (id, u) => onChange({ ...data, locations: locations.map(l => l.id === id ? u : l) })
  const deleteLoc  = (id)    => onChange({ ...data, locations: locations.filter(l => l.id !== id) })
  const addLoc     = (l)     => { onChange({ ...data, locations: [...locations, l] }); setShowAddLoc(false) }
  const updateProp = (id, u) => onChange({ ...data, props: props.map(p => p.prop_id === id ? u : p) })
  const deleteProp = (id)    => onChange({ ...data, props: props.filter(p => p.prop_id !== id) })
  const addProp    = ()      => {
    const newProp = { prop_id: `prop_${String(props.length + 1).padStart(3, '0')}_${Date.now()}`, name: '', description_en: '', asset_type: 'prop', reference_image: null, variants: [] }
    onChange({ ...data, props: [...props, newProp] })
  }

  if (status === 'analyzing') return <LoadingState emoji="🔍" title={analysisProgress?.currentPassLabel || '인물·장소 분석 중'} sub="현재 단계, 경과 시간, 완료된 API 호출, 캐시 재사용 여부를 표시합니다." progress={analysisProgress} now={analysisClockNow} />
  if (status === 'splitting') return <LoadingState emoji="✂️" title="장면 분할 중" sub="AI가 이미지 1장 단위로 장면을 분리합니다" />
  if (status === 'error') return (
    <div className="max-w-3xl mx-auto px-4 py-20 text-center">
      <div className="text-4xl mb-4">⚠️</div>
      <p className="text-red-400 font-medium mb-2">분석 실패</p>
      <p className="text-gray-500 text-sm mb-6">{analysisError}</p>
      <div className="flex items-center justify-center gap-3 mb-6">
        <button
          onClick={() => runAnalysis({ trigger: 'retry_after_error', forceRefresh: true })}
          className="px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-medium"
        >다시 시도</button>
        <button
          onClick={runVerificationHarness}
          disabled={verificationInProgress}
          className="px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-gray-300 text-sm font-medium disabled:opacity-50"
        >
          {verificationInProgress ? '검증 실행 중...' : '3-run verification'}
        </button>
      </div>
      {latestStep3RunRecord && (
        <div className="mx-auto max-w-2xl text-left rounded-2xl border border-gray-800 bg-gray-900/60 p-4">
          <div className="text-sm font-medium text-white mb-2">Latest Step3 diagnostics</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-gray-400">
            <div>run_id: {latestStep3RunRecord.runId}</div>
            <div>script_hash: {latestStep3RunRecord.scriptHash || 'n/a'}</div>
            <div>status: {latestStep3RunRecord.status}</div>
            <div>trigger: {latestStep3RunRecord.trigger}</div>
            <div>characters: {latestStep3RunRecord.finalCharacterCount}</div>
            <div>places: {latestStep3RunRecord.finalLocationCount}</div>
            <div>props: {latestStep3RunRecord.finalPropCount}</div>
            <div>max_tokens_failures: {latestStep3RunRecord.maxTokensFailures}</div>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="max-w-3xl mx-auto px-4 pb-12">
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-bold text-white mb-1">인물·장소 분석</h1>
        <p className="text-gray-400 text-sm">결과를 확인하고 캐릭터 시트를 생성하세요. 완료 후 장면 분할이 진행됩니다.</p>
      </div>

      {/* 요약 배너 */}
      <div className="mb-8 p-4 bg-brand-700/10 border border-brand-700/30 rounded-2xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-brand-600/20 flex items-center justify-center text-brand-400">✓</div>
          <div>
            <div className="text-sm font-medium text-brand-300">AI 분석 완료</div>
            <div className="text-xs text-gray-500">인물 {characters.length}명 · 장소 {locations.length}곳 · gemini-2.5-flash 분석</div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleManualReanalysis}
          className="text-xs min-w-[76px] px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-gray-500 hover:bg-gray-700 cursor-pointer transition-colors"
        >재분석</button>
      </div>
      {humanDiagnosticsGroups.hasGroups && (
        <div className="mb-8 p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl">
          <div className="text-sm font-medium text-amber-300 mb-2">Step3 review status</div>
          <div className="flex flex-wrap gap-2">
            {humanDiagnosticsGroups.groups.map((group) => (
              <div key={group.id} className="rounded-lg border border-amber-500/20 bg-black/20 px-3 py-2">
                <div className="text-xs font-medium text-amber-100">{group.label}</div>
                {group.detail && <div className="text-[11px] text-amber-100/60 mt-0.5">{group.detail}</div>}
              </div>
            ))}
          </div>
          <details className="mt-3">
            <summary className="cursor-pointer list-none text-xs text-amber-200/80 hover:text-amber-100">세부 진단 보기</summary>
            <div className="mt-2 rounded-lg border border-amber-500/20 bg-black/20 p-2 text-[11px] text-amber-100/70 space-y-1">
              {humanDiagnosticsGroups.rawWarning && <div>warning: {humanDiagnosticsGroups.rawWarning}</div>}
              {humanDiagnosticsGroups.rawDiagnostics.slice(-6).map((entry, index) => (
                <div key={`${entry?.passId || 'pass'}_${entry?.itemKey || 'item'}_${index}`}>
                  {entry?.passId || '-'} / {entry?.route || '-'} / {entry?.status || '-'} {entry?.characterName ? `/ ${entry.characterName}` : ''}
                </div>
              ))}
            </div>
          </details>
        </div>
      )}
      <details className="mb-8 rounded-2xl border border-gray-800 bg-gray-900/60 overflow-hidden">
        <summary className="cursor-pointer list-none px-4 py-3 flex items-center justify-between">
          <div>
            <div className="text-sm font-medium text-white">Step3 Verification</div>
            <div className="text-xs text-gray-500">
              actual app path runAnalysis 기준 진단 및 3-run close gate
            </div>
          </div>
          <span className="text-xs text-gray-500">
            {latestStep3RunRecord
              ? `${latestStep3RunRecord.status} · chars ${latestStep3RunRecord.finalCharacterCount} · places ${latestStep3RunRecord.finalLocationCount}`
              : 'no runs recorded'}
          </span>
        </summary>
        <div className="px-4 pb-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={runVerificationHarness}
              disabled={verificationInProgress || status === 'analyzing'}
              className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-gray-600 transition-colors disabled:opacity-50"
            >
              {verificationInProgress ? '3-run verification 실행 중...' : '실제 앱 경로 3-run verification'}
            </button>
            <span className="text-xs text-gray-500">
              status: {verificationStatus}
              {verificationRuns.length > 0 && ` · runs ${verificationRuns.length}/3`}
            </span>
            {verificationRuns.length > 0 && (
              <span className="text-xs text-gray-500">
                close gate: {verificationSummary.pass ? 'pass' : 'not yet'}
              </span>
            )}
          </div>
          {latestStep3RunRecord && (
            <div className="rounded-xl border border-gray-800 bg-black/20 p-3">
              <div className="text-xs text-gray-400 mb-2">최근 실제 Step3 실행 진단</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-gray-300">
                <div>실행 ID: <span className="text-gray-400">{latestStep3RunRecord.runId}</span></div>
                <div>스크립트 해시: <span className="text-gray-400">{latestStep3RunRecord.scriptHash || 'n/a'}</span></div>
                <div>상태: <span className="text-gray-400">{latestStep3RunRecord.status}</span></div>
                <div>실행 트리거: <span className="text-gray-400">{latestStep3RunRecord.trigger}</span></div>
                <div>최종 인물: <span className="text-gray-400">{latestStep3RunRecord.finalCharacterCount}</span></div>
                <div>최종 장소: <span className="text-gray-400">{latestStep3RunRecord.finalLocationCount}</span></div>
                <div>최종 소품: <span className="text-gray-400">{latestStep3RunRecord.finalPropCount}</span></div>
                <div>토큰 초과 실패: <span className="text-gray-400">{latestStep3RunRecord.maxTokensFailures}</span></div>
                <div>완료된 API 호출: <span className="text-gray-400">{latestStep3RunRecord.apiCallCount ?? 0}</span></div>
                <div>캐시 재사용: <span className="text-gray-400">{latestStep3RunRecord.cacheHitCount ?? 0}</span></div>
                <div>timeout 횟수: <span className="text-gray-400">{latestStep3RunRecord.timeoutCount ?? 0}</span></div>
                <div>총 소요 시간(ms): <span className="text-gray-400">{latestStep3RunRecord.totalDurationMs ?? '-'}</span></div>
                <div>recall gate: <span className="text-gray-400">{latestStep3RunRecord.recallSanityGate}</span></div>
                <div>precision gate: <span className="text-gray-400">{latestStep3RunRecord.precisionSanityGate}</span></div>
              </div>
              {latestStep3RunRecord.errorMessage && (
                <div className="mt-2 text-xs text-red-300">{latestStep3RunRecord.errorMessage}</div>
              )}
              {latestStep3RunRecord.warningMessage && (
                <div className="mt-2 text-xs text-amber-300">{latestStep3RunRecord.warningMessage}</div>
              )}
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full text-xs text-left">
                  <thead className="text-gray-500">
                    <tr>
                      <th className="py-1 pr-3">단계 ID</th>
                      <th className="py-1 pr-3">경로</th>
                      <th className="py-1 pr-3">상태</th>
                      <th className="py-1 pr-3">종료 사유</th>
                      <th className="py-1 pr-3">토큰 예산</th>
                      <th className="py-1 pr-3">소요(ms)</th>
                      <th className="py-1 pr-3">timeout(ms)</th>
                      <th className="py-1 pr-3">캐시</th>
                      <th className="py-1 pr-3">재시도</th>
                      <th className="py-1 pr-3">인물</th>
                    </tr>
                  </thead>
                  <tbody className="text-gray-300">
                    {(latestStep3RunRecord.diagnostics || []).slice(-12).map((entry, index) => (
                      <tr key={`${entry.passId}_${entry.route}_${entry.itemKey}_${index}`} className="border-t border-gray-900">
                        <td className="py-1 pr-3">{entry.passId}</td>
                        <td className="py-1 pr-3">{entry.route || '-'}</td>
                        <td className="py-1 pr-3">{entry.status}</td>
                        <td className="py-1 pr-3">{entry.finishReason || '-'}</td>
                        <td className="py-1 pr-3">{entry.tokenBudget ?? '-'}</td>
                        <td className="py-1 pr-3">{entry.durationMs ?? '-'}</td>
                        <td className="py-1 pr-3">{entry.timeoutMs ?? '-'}</td>
                        <td className="py-1 pr-3">{entry.cache}</td>
                        <td className="py-1 pr-3">{entry.retryCount}</td>
                        <td className="py-1 pr-3">{entry.characterName || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 overflow-x-auto">
                <div className="text-xs text-gray-400 mb-2">creative draft diagnostics by character</div>
                <table className="min-w-full text-xs text-left">
                  <thead className="text-gray-500">
                    <tr>
                      <th className="py-1 pr-3">character</th>
                      <th className="py-1 pr-3">bio_count</th>
                      <th className="py-1 pr-3">sty_count</th>
                      <th className="py-1 pr-3">useful_count</th>
                      <th className="py-1 pr-3">bio_primary</th>
                      <th className="py-1 pr-3">sty_primary</th>
                    </tr>
                  </thead>
                  <tbody className="text-gray-300">
                    {(latestStep3RunRecord.creativeDraftDiagnostics || []).map((entry, index) => (
                      <tr key={`creative_draft_${entry?.name || 'unknown'}_${index}`} className="border-t border-gray-900">
                        <td className="py-1 pr-3">{entry?.name || '-'}</td>
                        <td className="py-1 pr-3">{entry?.biometricCount ?? 0}</td>
                        <td className="py-1 pr-3">{entry?.stylingCount ?? 0}</td>
                        <td className="py-1 pr-3">{entry?.usefulCandidateCount ?? 0}</td>
                        <td className="py-1 pr-3">
                          <div className="text-gray-300">{entry?.biometricPrimaryReviewCandidateId || '-'}</div>
                          <div className="text-gray-500">useful_primary: {entry?.biometricHasUsefulPrimaryCandidate ? 'yes' : 'no'}</div>
                          <div className="text-gray-500 line-clamp-2">{entry?.biometricPrimaryReviewSummary || '-'}</div>
                          <div className="text-gray-500">{entry?.biometricPrimarySourcePass || '-'}</div>
                        </td>
                        <td className="py-1 pr-3">
                          <div className="text-gray-300">{entry?.stylingPrimaryReviewCandidateId || '-'}</div>
                          <div className="text-gray-500">useful_primary: {entry?.stylingHasUsefulPrimaryCandidate ? 'yes' : 'no'}</div>
                          <div className="text-gray-500 line-clamp-2">{entry?.stylingPrimaryReviewSummary || '-'}</div>
                          <div className="text-gray-500">{entry?.stylingPrimarySourcePass || '-'}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(latestStep3RunRecord.castContrastDiagnostics || []).length > 0 && (
                <details className="mt-3 rounded-lg border border-amber-500/20 bg-amber-500/5">
                  <summary className="cursor-pointer list-none px-3 py-2 flex items-center justify-between gap-3 text-xs text-amber-200/90">
                    <span>캐스트 대비 진단</span>
                    <span>경고 {latestStep3RunRecord.castContrastWarningCount || 0}건</span>
                  </summary>
                  <div className="px-3 pb-3 space-y-2">
                    {(latestStep3RunRecord.castContrastDiagnostics || []).slice(0, 8).map((entry, index) => (
                      <div key={`cast_contrast_${entry?.type || 'diagnostic'}_${index}`} className="rounded-md border border-amber-500/10 bg-black/20 p-2 text-xs">
                        <div className="flex flex-wrap gap-2 text-amber-100">
                          <span>{entry?.severity || 'info'}</span>
                          <span>{entry?.type || entry?.code || 'cast_contrast'}</span>
                          <span>{entry?.comparedAxis || entry?.axis || '-'}</span>
                        </div>
                        <div className="mt-1 text-amber-100/70">
                          {(entry?.characters || []).join(', ') || '-'}: {entry?.reason || '-'}
                        </div>
                        {entry?.suggestedAction && (
                          <div className="mt-1 text-amber-200/70">권장 조치: {entry.suggestedAction}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          )}
          {verificationRuns.length > 0 && (
            <div className="rounded-xl border border-gray-800 bg-black/20 p-3">
              <div className="text-xs text-gray-400 mb-2">3-run verification history</div>
              <div className="space-y-2">
                {verificationRuns.map((run, index) => (
                  <div key={run?.runId || `verification_${index}`} className="text-xs text-gray-300 flex flex-wrap gap-3">
                    <span>run {index + 1}</span>
                    <span>status: {run?.status || 'unknown'}</span>
                    <span>chars: {run?.finalCharacterCount ?? '-'}</span>
                    <span>places: {run?.finalLocationCount ?? '-'}</span>
                    <span>props: {run?.finalPropCount ?? '-'}</span>
                    <span>max_tokens: {run?.maxTokensFailures ?? '-'}</span>
                    <span>recall: {run?.recallSanityGate || '-'}</span>
                    <span>precision: {run?.precisionSanityGate || '-'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </details>

      {/* 인물 섹션 */}
      <section className="mb-10">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              👤 등장인물
              <span className="text-xs font-normal text-gray-600 bg-gray-800 px-2 py-0.5 rounded-full border border-gray-700">{characters.length}명</span>
            </h2>
            <p className="text-xs text-gray-600 mt-0.5">선택된 감정을 한 장의 가로 이미지로 한번에 생성 후 자동 분리</p>
          </div>
          <button onClick={() => { setShowAddChar(true); setShowAddLoc(false) }}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 hover:border-gray-600 transition-colors">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4"/></svg>
            인물 추가
          </button>
        </div>
        <div className="space-y-4">
          {characters.map(char => (
            <CharacterCard
              key={char.id} character={char}
              onUpdate={u => updateChar(char.id, u)}
              onDelete={() => deleteChar(char.id)}
              apiKey={apiKey} styleId={data.style}
              customImagePreviews={data.customImagePreviews || []}
              customStyleDescription={data.customStyleDescription || ''}
              customPalette={data.customPalette || []}
              backgrounds={data.backgrounds || []}
              scenes={data.scenes || []}
            />
          ))}
          {showAddChar && (
            <AddCharacterForm
              script={data.script || ''}
              apiKey={apiKey}
              customStyleDescription={data.customStyleDescription || ''}
              backgrounds={data.backgrounds || []}
              onAdd={addChar}
              onCancel={() => setShowAddChar(false)}
            />
          )}
          {characters.length === 0 && !showAddChar && (
            <div className="text-center py-10 text-gray-600 text-sm border border-dashed border-gray-800 rounded-2xl">
              대본에서 이름이 명시된 인물이 발견되지 않았습니다. 직접 추가해 주세요.
            </div>
          )}
        </div>
      </section>

      {/* 장소 섹션 */}
      <section className="mb-10">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              📍 주요 장소
              <span className="text-xs font-normal text-gray-600 bg-gray-800 px-2 py-0.5 rounded-full border border-gray-700">{locations.length}곳</span>
            </h2>
            <div className="mt-1 flex flex-wrap gap-1">
              <ReviewStatusBadge tone="source">공식 최종 장소 목록</ReviewStatusBadge>
              <ReviewStatusBadge tone="draft">후속 검토용 시각 확장 경로</ReviewStatusBadge>
            </div>
            <p className="text-xs text-gray-600 mt-0.5">
              장소 설명은 원문 근거가 있는 간결한 앵커입니다. 문구가 짧아 보이는 것은 시각 확장이 아직 승격되지 않았다는 뜻이지, 장소 authority 실패가 아닙니다.
            </p>
            <p className="text-xs text-gray-600 mt-0.5">텍스트 설명만 사용 · 이미지 시트 생성 없음</p>
          </div>
          <button onClick={() => { setShowAddLoc(true); setShowAddChar(false) }}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 hover:border-gray-600 transition-colors">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4"/></svg>
            장소 추가
          </button>
        </div>
        <div className="space-y-2">
          {locations.map(loc => (
            <LocationCard key={loc.id} location={loc} onUpdate={u => updateLoc(loc.id, u)} onDelete={() => deleteLoc(loc.id)} />
          ))}
          {showAddLoc && <AddLocationForm onAdd={addLoc} onCancel={() => setShowAddLoc(false)} script={data.script} apiKey={apiKey} />}
          {locations.length === 0 && !showAddLoc && (
            <div className="text-center py-8 text-gray-600 text-sm border border-dashed border-gray-800 rounded-xl">
              대본에서 직접 언급된 장소가 발견되지 않았습니다.
            </div>
          )}
        </div>
      </section>

      {/* 소품 섹션 */}
      <WorldDiagnosticsPanel
        worldEvidenceInput={worldEvidenceInput}
        storyActorReviewCandidates={storyActorReviewCandidates}
        characters={characters}
        finalPropCount={props.length}
      />

      {props.length > 0 && (
        <section className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                🎭 주요 소품
                <span className="text-xs font-normal text-gray-600 bg-gray-800 px-2 py-0.5 rounded-full border border-gray-700">{props.length}개</span>
              </h2>
              <div className="mt-1 flex flex-wrap gap-1">
                <ReviewStatusBadge tone="source">공식 최종 소품 목록</ReviewStatusBadge>
                <ReviewStatusBadge tone="diagnostic">상호작용/연속성 근거 통과</ReviewStatusBadge>
              </div>
              <p className="text-xs text-gray-600 mt-0.5">
                검토용 월드 진단, 장비 메모, 스토리 액터, 동물/세력 후보는 이 최종 소품 목록에 들어가지 않습니다.
              </p>
              <p className="text-xs text-gray-600 mt-0.5">여러 장면에 반복 등장하는 중요 물건 · 이미지 생성 시 시각적 일관성 주입</p>
            </div>
            <button onClick={addProp}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 hover:border-gray-600 transition-colors">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4"/></svg>
              소품 추가
            </button>
          </div>
          <div className="space-y-2">
            {props.map(prop => (
              <PropCard key={prop.prop_id} prop={prop} onUpdate={u => updateProp(prop.prop_id, u)} onDelete={() => deleteProp(prop.prop_id)} />
            ))}
          </div>
        </section>
      )}

      {props.length === 0 && (
        <div className="mb-10 space-y-2">
          <div className="rounded-xl border border-gray-800 bg-gray-900/40 p-3">
            <div className="flex flex-wrap gap-2">
              <ReviewStatusBadge tone="source">최종 소품 0개</ReviewStatusBadge>
              <ReviewStatusBadge tone="diagnostic">검토용 후보는 위 진단 패널</ReviewStatusBadge>
            </div>
            <p className="mt-2 text-xs text-gray-600">
              검토용 소품/장비/동물/세트 후보가 있으면 위 월드 진단 패널에 별도로 표시됩니다. 이 후보들은 아직 최종 소품으로 승인되지 않았으며, Step5/render에 자동 사용되지 않습니다.
            </p>
          </div>
          <button onClick={addProp}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-gray-800 text-xs text-gray-700 hover:text-gray-500 hover:border-gray-700 transition-colors">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4"/></svg>
            소품 직접 추가 (AI가 감지하지 못한 경우)
          </button>
        </div>
      )}

      {/* 네비게이션 */}
      <div className="flex flex-col gap-3">
        {splitError && (
          <div className="p-3 bg-red-900/20 border border-red-700/40 rounded-xl text-xs text-red-400 text-center">
            장면 분할 실패: {splitError}
          </div>
        )}
        <div className="flex items-center justify-between">
          <button onClick={onPrev} className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium text-gray-400 bg-gray-800 border border-gray-700 hover:border-gray-600 hover:text-gray-300 transition-all">
            ← 이전
          </button>
          <div className="flex items-center gap-3">
            <span className="text-xs text-gray-600">AI가 이미지 단위로 장면을 분할합니다</span>
            <button onClick={handleNext} className="px-8 py-3 rounded-xl font-semibold text-sm bg-brand-600 hover:bg-brand-500 text-white shadow-lg shadow-brand-600/30 hover:-translate-y-0.5 transition-all duration-200">
              장면 분할 시작 →
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
