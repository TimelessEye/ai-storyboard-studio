import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

import {
  buildStep3AdmissionInvariantResult,
  buildDeferredNarrativeEntityCanonicalGroups,
  canonicalizeKoreanCharacterMention,
  classifyFinalCharacterProjectionCandidate,
  classifyKoreanNarrativeEntityCandidate,
  countStep3ScriptSceneLikeUnits,
  buildStep3AdmissionEvidenceMentions,
  getStep3AdmissionSampleText,
  hasExplicitFinalCharacterPersistenceAuthority,
  hasStrongLatinCharacterContext,
  hasKoreanParticipantMentionContext,
  hasStrongStep3CharacterCandidateEvidence,
  looksLikeKoreanPredicateActionCandidate,
} from '../src/utils/step3CandidateAdmission.js'
import {
  buildSceneBoundedWorldEvidencePackets,
  buildLocationVisualDraftsFromLocationAnchors,
  compactWorldLocationEvidencePayload,
  compactWorldEvidencePayload,
  compactWorldEvidenceMinimalRetryPayload,
  buildWorldReviewCandidatesFromPackets,
  buildWorldReviewCandidatesFromSourceEvidence,
  buildSourceBackedLocationCandidatesFromPackets,
  isConservativeSourceBackedLocationAnchor,
  materializeFinalLocationRecords,
  repairWorldEvidenceSourceTraceFromPackets,
  summarizeWorldEvidencePromptInput,
} from '../src/utils/step3WorldEvidenceInput.js'
import {
  buildWorldEvidenceBlockTextMap,
  buildWorldEntityCandidatesFromRejectedProps,
  classifyWorldPropCandidate,
  filterAndRankWorldPropCandidates,
} from '../src/utils/step3WorldBoundaryPolicy.js'
import {
  buildCharacterVariantContractAudit,
  buildCharacterVariantSceneMatchMatrix,
  buildGroupedSceneWarningSummary,
  buildProjectValidationReport,
  buildRepeatedRefreshFailurePatternReport,
  buildSceneDiagnosticPackage,
  buildProjectSceneDiagnosticDump,
} from '../src/utils/renderValidation.js'
import { getResolvedCharacterPromptDescription, recomputeProjectRenderStates } from '../src/utils/renderState.js'
import {
  computeRefreshFailureState,
  mergeSceneContextArrayField,
  mergeSceneContextStringField,
  shouldEscalateRepeatedRefreshFailure,
  traceSceneContextArrayFieldMerge,
  traceSceneContextStringFieldMerge,
} from '../src/utils/sceneWorkflow.js'
import { parseSceneContextBlocks } from '../src/utils/sceneContextParser.js'
import {
  analyzeRawSceneContextResponse,
  buildSceneRefreshBatches,
  buildParsedSceneTrace,
  buildRefreshRequestTrace,
  classifyRefreshRootCause,
} from '../src/utils/sceneRefreshTrace.js'
import {
  buildProjectStaleSoftContextCandidates,
  buildRefreshPersistenceEntry,
  buildRefreshRunMatrixEntry,
  classifyStaleSoftContextCandidate,
} from '../src/utils/sceneRefreshLifecycle.js'
import {
  buildFinalSceneContextPrompt,
  evaluateSoftSceneContextExpectation,
} from '../src/utils/finalSceneContextPrompt.js'
import {
  buildCharacterSheetReferencePolicyBlock,
  buildCustomStyleReferenceUsageRule,
  buildSceneRenderPackage,
} from '../src/utils/step5PromptComposer.js'
import { assessVariantAuthority } from '../src/utils/variantPolicy.js'
import {
  buildBiometricRecoveryPrompt,
  buildCharacterSheetSynthesisPrompt,
  buildCreativeStylingGenerationPrompt,
  buildSheetPrompt,
  buildContrastiveBiometricRecoveryPrompt,
  buildDescriptionPrompt,
  buildStep3CharacterIndexPrompt,
  buildStep3CharacterEvidencePrompt,
  buildStep3CharacterScopedEvidencePrompt,
  buildStep3CharacterScopedEvidenceMinimalRetryPrompt,
  buildStep3EvidencePrompt,
  buildStep3WorldEvidencePrompt,
  buildStep3WorldLocationEvidencePrompt,
  buildStep3WorldEvidenceMinimalRetryPrompt,
  buildScriptAnalysisPrompt,
  STYLE_PROMPTS_FULL,
  STEP3_WORLD_LOCATION_EVIDENCE_SCHEMA,
  STEP3_WORLD_EVIDENCE_ANALYSIS_SCHEMA,
  STEP3_PASS_VERSIONS,
} from '../src/utils/gemini.js'
import {
  buildCharacterEmotionState,
  composeBiometricDescriptionFromSlots,
  buildCharacterStylingProjectionState,
  buildEvidenceSummary,
  getCharacterSheetApprovedBiometricProse,
  getCharacterSheetApprovedStylingProse,
  getCharacterSheetAuthorityReviewBiometricDisplay,
  getCharacterSheetEditBiometricInitialValue,
  getCharacterSheetEditStylingInitialValue,
  getCharacterSheetReviewBiometricDisplay,
  getCharacterSheetReviewStylingDisplay,
  getCharacterSheetDisplayBiometric,
  getCharacterSheetDisplayStyling,
  getActiveEmotionSelection,
  hasBiometricReviewDisplayHygieneIssue,
  normalizeBiometricReviewOnlyDisplayArtifacts,
  enrichCharacterEquipmentEvidenceFromBlocks,
  applyMaterializedCharacterSheetAuthorityStateful,
  mapAuthorityDecisionToProjectionStateful,
  STYLING_PROJECTION_MODES,
  stabilizeStep3Analysis,
  withCharacterEmotionAuthorIntent,
} from '../src/utils/characterSheetStabilizer.js'
import {
  hasUserProvenancedManualOverride,
  materializeCharacterSheetAuthority,
} from '../src/utils/characterSheetAuthorityV2.js'
import {
  analyzeAppearanceBoundaryText,
  sanitizeAuthorityStylingText,
} from '../src/utils/appearanceBoundaryPolicy.js'
import {
  CREATIVE_STYLING_LANE_PASS_ID,
  buildStep3CastContrastDiagnostics,
  buildCreativeStylingGenerationContext,
  buildCreativeDraftContrastWarnings,
  collectCreativeDraftCandidates,
  createEmptyCharacterSheetCreativeDrafts,
  generateCreativeStylingDraftCandidates,
  getCreativeDraftPrimaryReviewCandidate,
  getSourceBackedReviewDisplayCandidate,
  hasUsefulCreativeStylingReviewFloorForOptionalSkip,
  mergeCharacterSheetCreativeDrafts,
  normalizeCreativeDraftCandidate,
  hasCreativeDraftAuthorityLeak,
} from '../src/utils/characterSheetCreativeDrafts.js'

function createScene(overrides = {}) {
  return {
    id: 'scene_1',
    text: '',
    characters: [],
    props_in_scene: [],
    sceneGroupId: '',
    continuityMode: '',
    variant_assignments: {},
    physical_interactions: [],
    relation_anchors: [],
    containment_anchors: [],
    scenePropOverrides: {},
    prop_visual_content_overrides: {},
    authorityStatus: 'authoritative',
    boundarySource: 'legacy',
    contextDirtyFields: [],
    reviewRequiredFields: [],
    contextRefreshAttemptCount: 0,
    lastRefreshStatus: 'ok',
    ...overrides,
  }
}

function createProject(overrides = {}) {
  return {
    schema_version: '1.9.0',
    style: 'custom',
    ratio: '16:9',
    customImagePreviews: [],
    customPalette: [],
    customStyleDescription: '',
    script: '',
    backgrounds: [],
    characters: [],
    locations: [],
    inferredLocations: [],
    spatialGroups: [],
    props: [],
    scenes: [],
    ...overrides,
  }
}

function stableStringifyForTest(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map((item) => stableStringifyForTest(item)).join(',')}]`
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringifyForTest(value[key])}`).join(',')}}`
}

function simpleHashForTest(value = '') {
  const text = typeof value === 'string' ? value : stableStringifyForTest(value)
  let hash = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16)
}

function assertBiometricSlotCoverage(text) {
  assert.match(text, /face geometry|rounded-soft face|oval face|heart-shaped face|angular face|jawline|cheek planes|simplified planes/i)
  assert.match(text, /\b(eyes?|wide-set|close-set|almond(?:-shaped)?|clean outlines|minimal internal detail|soft-lidded|hooded eyes?|monolids?|double eyelids?)\b/i)
  assert.match(text, /\b(brows?|eyebrows?)\b/i)
  assert.match(text, /nose|mouth|lips?/i)
  assert.match(text, /\b(build|frame|proportions?|head-to-body|petite|slender|compact build|light,?\s*delicate build|broad-shouldered)\b/i)
  assert.match(text, /\b(child|teen|young adult|adult|middle-aged adult|elderly adult)\b/i)
}

function assertBiometricSignaturesDiffer(left, right) {
  assert.notEqual(left, right)
  const signaturePhrases = [
    /rounded-soft face geometry with simplified planes/i,
    /large wide-set(?: dark brown)? eyes with clean outlines and minimal internal detail/i,
    /thin understated brows/i,
    /tiny nose and small mouth treated as minimal marks/i,
    /compact head-to-body proportions with a light, delicate build/i,
  ]
  const shared = signaturePhrases.filter((pattern) => pattern.test(left) && pattern.test(right))
  assert.ok(shared.length < 4, `expected differentiated biometrics, but ${shared.length} signature phrases overlapped`)
}

function recomputeScenes(project) {
  return recomputeProjectRenderStates(project).scenes
}

function findIssue(scene, code) {
  return scene.validation.issues.find((issue) => issue.code === code) || null
}

function findRule(scene, ruleId) {
  return scene.validation.rules.results.find((result) => result.ruleId === ruleId) || null
}

const tests = []

function test(name, fn) {
  tests.push({ name, fn })
}

function extractFunctionSource(source = '', functionName = '') {
  const pattern = new RegExp(`(?:export\\s+)?function\\s+${functionName}\\s*\\(`)
  const match = pattern.exec(source)
  assert.ok(match, `Missing function ${functionName}`)
  const functionStart = source.indexOf('function', match.index)
  const paramsStart = source.indexOf('(', functionStart)
  assert.ok(paramsStart > functionStart, `Missing params for ${functionName}`)
  let paramsDepth = 0
  let paramsEnd = -1
  for (let index = paramsStart; index < source.length; index += 1) {
    const char = source[index]
    if (char === '(') paramsDepth += 1
    if (char === ')') paramsDepth -= 1
    if (paramsDepth === 0) {
      paramsEnd = index
      break
    }
  }
  assert.ok(paramsEnd > paramsStart, `Unclosed params for ${functionName}`)
  const bodyStart = source.indexOf('{', paramsEnd)
  assert.ok(bodyStart > functionStart, `Missing body for ${functionName}`)
  let depth = 0
  for (let index = bodyStart; index < source.length; index += 1) {
    const char = source[index]
    if (char === '{') depth += 1
    if (char === '}') depth -= 1
    if (depth === 0) return source.slice(functionStart, index + 1)
  }
  assert.fail(`Unclosed function ${functionName}`)
}

function buildStep3LocalFloorHarness() {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const harness = [
    `const STEP3_MAX_CHARACTER_ANALYSIS_TARGETS = 6`,
    `const STEP3_GLOBAL_PASS_ITEM = '__global__'`,
    `const STEP3_STRUCTURED_PASS_TIMEOUT_MS = 90000`,
    `function buildSourceBackedLocationCandidatesFromPackets() { return globalThis.__testSourceBackedLocationCandidates || [] }`,
    `function isConservativeSourceBackedLocationAnchor(location = {}) {
      const sourceBlockIds = compactBlockIds(location.sourceBlockIds || location.evidenceBlockIds || [], 8)
      const route = String(location.route || '').trim()
      const sourcePass = String(location.sourcePass || '').trim()
      const candidateRole = String(location.candidateRole || 'location_anchor').trim()
      const sourceText = [location.name || '', location.evidenceSummary || ''].join(' ')
      return candidateRole === 'location_anchor'
        && sourceBlockIds.length > 0
        && (route === 'world_location_review_source_packet_diagnostics' || sourcePass === 'deterministic_scene_packet_world_locations')
        && /\\b(?:room|hallway|aisle|landing|rooftop|field|valley|street|road|path|forest|river|shore|deck|dock)\\b/i.test(sourceText)
    }`,
    `function normalizeNameToken(value = '') { return typeof value === 'string' ? value.trim().toLowerCase() : '' }`,
    `function compactBlockIds(values = [], limit = 8) {
      return [...new Set((Array.isArray(values) ? values : [])
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value >= 0))]
        .sort((left, right) => left - right)
        .slice(0, limit)
    }`,
    `function compactSceneIds(values = [], limit = 6) {
      return [...new Set((Array.isArray(values) ? values : [])
        .map((value) => String(value || '').trim())
        .filter(Boolean))]
        .slice(0, limit)
    }`,
    `function capArray(values = [], limit = 8) {
      return [...new Set((Array.isArray(values) ? values : []).filter(Boolean))].slice(0, limit)
    }`,
    `function repairWorldEvidenceSourceTraceFromPackets(worldEvidence = {}, sceneBoundedEvidencePackets = []) {
      const normalize = (value = '') => String(value || '').replace(/\\s+/g, ' ').trim().toLowerCase()
      const repairItem = (item = {}) => {
        const existing = compactBlockIds(item.sourceBlockIds || item.evidenceBlockIds || [], 8)
        const label = String(item.name || item.label || item.prop_id || '').trim()
        if (existing.length > 0 || !label) return { ...item, sourceBlockIds: existing, sceneIds: compactSceneIds(item.sceneIds || [], 6) }
        const labelKey = normalize(label)
        const matches = (Array.isArray(sceneBoundedEvidencePackets) ? sceneBoundedEvidencePackets : [])
          .filter((packet) => normalize(packet.text || '').includes(labelKey) || (packet.contextLabels || []).some((contextLabel) => normalize(contextLabel).includes(labelKey)))
        return {
          ...item,
          sourceBlockIds: compactBlockIds(matches.flatMap((packet) => packet.blockIds || packet.headingBlockIds || []), 8),
          sceneIds: compactSceneIds([...(item.sceneIds || []), ...matches.map((packet) => packet.sceneId).filter(Boolean)], 6),
        }
      }
      return {
        places: (Array.isArray(worldEvidence.places) ? worldEvidence.places : []).map(repairItem),
        props: (Array.isArray(worldEvidence.props) ? worldEvidence.props : []).map(repairItem),
        worldEntityCandidates: (Array.isArray(worldEvidence.worldEntityCandidates) ? worldEvidence.worldEntityCandidates : []).map(repairItem),
      }
    }`,
    `function hasStrongCharacterCandidateEvidence(entry = {}) { return Boolean(entry && entry.strong === true) }`,
    `function getPassOutputBucket(state, passId) {
      if (!state.passOutputs) state.passOutputs = {}
      if (!state.passOutputs[passId]) state.passOutputs[passId] = {}
      return state.passOutputs[passId]
    }`,
    `function getPassDiagnosticBucket(state, passId) {
      if (!state.passDiagnostics) state.passDiagnostics = {}
      if (!state.passDiagnostics[passId]) state.passDiagnostics[passId] = {}
      return state.passDiagnostics[passId]
    }`,
    `function writePassResult(state, passId, itemKey, cacheKey, payload, diagnostic = {}) {
      getPassOutputBucket(state, passId)[itemKey] = { cacheKey, payload, updatedAt: 'test-now' }
      getPassDiagnosticBucket(state, passId)[itemKey] = { pass_id: passId, itemKey, cacheKey, failureHistory: [], ...diagnostic }
    }`,
    `function isStep3OptionalPass() { return false }`,
    `function getStep3PassTimeoutMs() { return STEP3_STRUCTURED_PASS_TIMEOUT_MS }`,
    `function getStep3PassLabel(passId = '', route = '') { return route || passId }`,
    extractFunctionSource(source, 'buildWorldEvidenceFromExistingState'),
    extractFunctionSource(source, 'buildWorldEvidenceFromLocalCandidates'),
    extractFunctionSource(source, 'mergeWorldEvidenceOutputs'),
    extractFunctionSource(source, 'sourceBackedWorldPlaces'),
    extractFunctionSource(source, 'buildWorldLocationFloor'),
    extractFunctionSource(source, 'hasSufficientSourceBackedLocationFloor'),
    extractFunctionSource(source, 'hasSufficientLocalCharacterIndexFloor'),
    extractFunctionSource(source, 'writeLocalCompletedStructuredPass'),
    `return {
      buildWorldLocationFloor,
      hasSufficientSourceBackedLocationFloor,
      hasSufficientLocalCharacterIndexFloor,
      writeLocalCompletedStructuredPass,
    }`,
  ].join('\n')
  return Function(harness)()
}

function buildStep3ShortSparseCoreFloorHarness() {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const harness = [
    `const STEP3_SHORT_SCRIPT_CORE_ECONOMY_CHARACTER_LIMIT = 3`,
    `const STEP3_SHORT_SCRIPT_CORE_ECONOMY_SCENE_LIMIT = 4`,
    `const STEP3_SHORT_SCRIPT_CORE_ECONOMY_BLOCK_LIMIT = 36`,
    `const STEP3_GLOBAL_PASS_ITEM = '__global__'`,
    `const STEP3_STRUCTURED_PASS_TIMEOUT_MS = 90000`,
    `const STEP3_FAST_FALLBACK_PASS_TIMEOUT_MS = 15000`,
    `const STEP3_OPTIONAL_PASS_IDS = new Set()`,
    `const STEP3_TOKEN_BUDGETS = {
      pass_1a_character_evidence_compact: 2048,
      pass_2_character_synthesis: 4096,
    }`,
    `function getCharacterSheetApprovedBiometricProse(character = {}) {
      return String(
        character?.approvedBiometric
        || character?.characterSheetAuthorityV2?.approvedPrompt?.biometric
        || character?.characterSheetAuthorityV2?.biometric?.selectedValue
        || ''
      ).trim()
    }`,
    `function getCharacterSheetApprovedStylingProse(character = {}) {
      return String(
        character?.approvedStyling
        || character?.characterSheetAuthorityV2?.approvedPrompt?.styling
        || character?.characterSheetAuthorityV2?.styling?.selectedValue
        || ''
      ).trim()
    }`,
    `function truncatePromptText(value = '', maxChars = 600) {
      const text = typeof value === 'string' ? value.trim() : ''
      if (!text || text.length <= maxChars) return text
      return text.slice(0, Math.max(0, maxChars - 3)).trim() + '...'
    }`,
    `function normalizeNameToken(value = '') { return typeof value === 'string' ? value.trim().toLowerCase() : '' }`,
    `function compactBlockIds(values = [], limit = 8) {
      return [...new Set((Array.isArray(values) ? values : [])
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value >= 0))]
        .sort((left, right) => left - right)
        .slice(0, limit)
    }`,
    `function compactSceneIds(values = [], limit = 6) {
      return [...new Set((Array.isArray(values) ? values : [])
        .map((value) => String(value || '').trim())
        .filter(Boolean))]
        .slice(0, limit)
    }`,
    `function sanitizeAliasCandidates(values = [], limit = 4) {
      return [...new Set((Array.isArray(values) ? values : [])
        .map((value) => String(value || '').trim())
        .filter(Boolean))]
        .slice(0, limit)
    }`,
    `function parsePriorEvidenceScenes(evidenceScenes = []) {
      return compactBlockIds((Array.isArray(evidenceScenes) ? evidenceScenes : [])
        .map((sceneId) => {
          const match = /^block_(\\d+)$/i.exec(typeof sceneId === 'string' ? sceneId.trim() : '')
          return match ? Number(match[1]) : null
        }), 8)
    }`,
    extractFunctionSource(source, 'buildPriorRemovableLayerEvidenceCandidates'),
    extractFunctionSource(source, 'buildPriorEquipmentReviewEvidenceCandidates'),
    extractFunctionSource(source, 'mergePriorEvidenceCandidates'),
    extractFunctionSource(source, 'buildShortScriptSourceVisualCandidates'),
    extractFunctionSource(source, 'buildFallbackCharacterEvidenceFromIndex'),
    extractFunctionSource(source, 'buildSameScriptCharacterEvidenceFloorPayload'),
    extractFunctionSource(source, 'buildCharacterSynthesisFallbackDraft'),
    `function getPassOutputBucket(state, passId) {
      if (!state.passOutputs) state.passOutputs = {}
      if (!state.passOutputs[passId]) state.passOutputs[passId] = {}
      return state.passOutputs[passId]
    }`,
    `function getPassDiagnosticBucket(state, passId) {
      if (!state.passDiagnostics) state.passDiagnostics = {}
      if (!state.passDiagnostics[passId]) state.passDiagnostics[passId] = {}
      return state.passDiagnostics[passId]
    }`,
    `function writePassResult(state, passId, itemKey, cacheKey, payload, diagnostic = {}) {
      getPassOutputBucket(state, passId)[itemKey] = { cacheKey, payload, updatedAt: 'test-now' }
      getPassDiagnosticBucket(state, passId)[itemKey] = { pass_id: passId, itemKey, cacheKey, failureHistory: [], ...diagnostic }
    }`,
    `function isStep3OptionalPass() { return false }`,
    `function getStep3PassTimeoutMs(passId = '') {
      if (passId === 'pass_1a_character_evidence') return STEP3_FAST_FALLBACK_PASS_TIMEOUT_MS
      return passId === 'pass_2_character_synthesis' ? STEP3_FAST_FALLBACK_PASS_TIMEOUT_MS : STEP3_STRUCTURED_PASS_TIMEOUT_MS
    }`,
    `function getStep3PassLabel(passId = '', route = '') { return route || passId }`,
    extractFunctionSource(source, 'writeLocalCompletedStructuredPass'),
    extractFunctionSource(source, 'isShortScriptCoreEconomyEligible'),
    extractFunctionSource(source, 'hasApprovedCharacterAuthorityAnchor'),
    extractFunctionSource(source, 'countCharacterEvidenceAppearanceAnchors'),
    extractFunctionSource(source, 'shouldUseShortSparseCharacterEvidenceFloor'),
    extractFunctionSource(source, 'shouldUseShortSparseCharacterSynthesisFloor'),
    `function runShortSparseCoreFloorScenario({
      indexEntry = {},
      priorCharacter = null,
      characterCount = 2,
      sceneCount = 2,
      blockCount = 4,
      options = {},
    } = {}) {
      const explicitForceFullApiRefresh = options && typeof options === 'object' && options.forceFullApiRefresh === true
      const manualReanalysis = options && typeof options === 'object' && options.trigger === 'manual_reanalysis'
      const forceFullApiRefresh = manualReanalysis || explicitForceFullApiRefresh
      const sameScriptCoreFloorEnabled = Boolean(options.sameScriptPriorAvailable) && !forceFullApiRefresh
      const shortScriptCoreEconomy = isShortScriptCoreEconomyEligible({
        characterCount,
        sceneCount,
        blockCount,
        forceFullApiRefresh: explicitForceFullApiRefresh,
      })
      const pipelineState = {}
      const blocks = Array.from({ length: blockCount }, (_, index) => 'Block ' + index)
      let characterEvidence = null
      if (shouldUseShortSparseCharacterEvidenceFloor({ shortScriptCoreEconomy, indexEntry, priorCharacter })) {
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
            ? [{ ...floorCharacter, route: floorRoute }]
            : [],
        }
        writeLocalCompletedStructuredPass({
          pipelineState,
          passId: 'pass_1a_character_evidence',
          itemKey: normalizeNameToken(indexEntry?.name || indexEntry?.label || 'character'),
          cacheKey: 'evidence_cache',
          payload: shortSparseFloorPayload,
          route: floorRoute,
          reason: floorReason,
          forceRefresh: Boolean(options.forceRefresh),
          tokenBudget: STEP3_TOKEN_BUDGETS.pass_1a_character_evidence_compact,
        })
        characterEvidence = shortSparseFloorPayload.characters[0] || null
      }
      if (characterEvidence && shouldUseShortSparseCharacterSynthesisFloor({ shortScriptCoreEconomy, characterEvidence })) {
        const floorDraft = buildCharacterSynthesisFallbackDraft(characterEvidence, priorCharacter)
        writeLocalCompletedStructuredPass({
          pipelineState,
          passId: 'pass_2_character_synthesis',
          itemKey: normalizeNameToken(indexEntry?.name || indexEntry?.label || 'character'),
          cacheKey: 'synthesis_cache',
          payload: floorDraft,
          route: 'character_synthesis_short_sparse_floor',
          reason: 'short_sparse_no_source_backed_synthesis_evidence',
          forceRefresh: Boolean(options.forceRefresh),
          tokenBudget: STEP3_TOKEN_BUDGETS.pass_2_character_synthesis,
        })
      }
      return {
        pipelineState,
        shortScriptCoreEconomy,
        sameScriptCoreFloorEnabled,
        forceFullApiRefresh,
      }
    }`,
    `return {
      isShortScriptCoreEconomyEligible,
      hasApprovedCharacterAuthorityAnchor,
      countCharacterEvidenceAppearanceAnchors,
      shouldUseShortSparseCharacterEvidenceFloor,
      shouldUseShortSparseCharacterSynthesisFloor,
      runShortSparseCoreFloorScenario,
    }`,
  ].join('\n')
  return Function(harness)()
}

test('variant with missing activation evidence emits a warning', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{
      id: 'char_1',
      name: 'Anna',
      variants: [{
        variant_id: 'indoor_cardigan',
        description_en: 'Remove the outdoor coat and wear an indoor cardigan.',
      }],
    }],
    scenes: [createScene({
      text: 'Anna waits indoors.',
      characters: ['Anna'],
    })],
  }))

  const issue = findIssue(scene, 'variant.activation.evidence_missing')
  assert.ok(issue)
  assert.equal(issue.severity, 'warning')
})

test('suggestion scenes emit promotion warning and are not render-safe', () => {
  const [scene] = recomputeScenes(createProject({
    scenes: [createScene({
      text: 'Ella pauses by the window.',
      authorityStatus: 'suggestion',
      setting: '',
      timeOfDay: '',
      visualPromptSeed: '',
    })],
  }))

  const issue = findIssue(scene, 'scene.context.suggestion_not_promoted')
  assert.ok(issue)
  assert.equal(issue.severity, 'warning')
  const diagnosticPackage = buildSceneDiagnosticPackage(scene)
  assert.equal(diagnosticPackage.renderSafe, false)
})

test('missing soft metadata on non-empty scene emits warning instead of blocking error', () => {
  const [scene] = recomputeScenes(createProject({
    scenes: [createScene({
      text: 'Ella pauses by the window.',
      authorityStatus: 'authoritative',
      setting: '',
      timeOfDay: '',
      visualPromptSeed: '',
    })],
  }))

  const issue = findIssue(scene, 'scene.context.soft_metadata_missing')
  assert.ok(issue)
  assert.equal(issue.severity, 'warning')
  const diagnosticPackage = buildSceneDiagnosticPackage(scene)
  assert.equal(diagnosticPackage.renderSafe, true)
})

test('parse label corruption in supporting character arrays emits non-blocking cast-hint warning', () => {
  const [scene] = recomputeScenes(createProject({
    scenes: [createScene({
      text: 'Ella waits inside with a tense pause.',
      authorityStatus: 'authoritative',
      setting: 'Quiet Room',
      timeOfDay: 'dawn',
      visualPromptSeed: 'A quiet room at dawn with Ella waiting by the window in contemplative stillness.',
      supportingCharacters: ['OFFSCREEN_CHARACTERS:'],
    })],
  }))

  const issue = findIssue(scene, 'scene.context.cast_hint_corruption')
  assert.ok(issue)
  assert.equal(issue.severity, 'warning')
  const renderPackage = buildSceneRenderPackage(scene, createProject({ scenes: [scene] }))
  assert.deepEqual(renderPackage.promptContext.values.supportingCharacters, [])
})

test('suggestion scene breaks continuity chain for later authoritative scenes', () => {
  const scenes = recomputeScenes(createProject({
    props: [{
      prop_id: 'prop_letter',
      name: 'Letter',
      kind: 'document',
      propClass: 'portable',
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'Ella holds the letter.',
        props_in_scene: ['prop_letter'],
        scenePropOverrides: { prop_letter: { holder: 'char_1' } },
        authorityStatus: 'authoritative',
      }),
      createScene({
        id: 'scene_2',
        text: 'A manually edited intermediate beat.',
        authorityStatus: 'suggestion',
      }),
      createScene({
        id: 'scene_3',
        text: 'Ella appears in the next beat.',
        authorityStatus: 'authoritative',
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.props.prop_letter.present, true)
  assert.equal(scenes[2].render_state.props.prop_letter.present, false)
})

test('render package ignores non-authoritative suggestion scenes', () => {
  const project = createProject({
    scenes: [createScene({
      text: 'Ella waits by the window.',
      authorityStatus: 'suggestion',
      setting: 'Quiet Room',
      timeOfDay: 'dawn',
      visualPromptSeed: 'A quiet room at dawn with Ella waiting by the window in contemplative stillness.',
    })],
  })

  const [scene] = recomputeScenes(project)
  const renderPackage = buildSceneRenderPackage(scene, { ...project, scenes: [scene] })
  assert.equal(renderPackage.authoritative, false)
  assert.equal(renderPackage.apiPrompt, '')
})

test('authoritative scene uses same-group soft context carry in prompt package', () => {
  const project = createProject({
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'Ella stands in the quiet room.',
        authorityStatus: 'authoritative',
        sceneGroupId: 'home_sequence',
        setting: 'Quiet Room',
        timeOfDay: 'dawn',
        visualPromptSeed: 'A quiet room at dawn with Ella standing by the curtain in stillness.',
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella remains in the same emotional beat.',
        authorityStatus: 'authoritative',
        sceneGroupId: 'home_sequence',
        setting: '',
        timeOfDay: '',
        visualPromptSeed: '',
      }),
    ],
  })

  const scenes = recomputeScenes(project)
  const renderPackage = buildSceneRenderPackage(scenes[1], { ...project, scenes }, { previousScene: scenes[0] })
  assert.equal(renderPackage.promptContext.sources.setting, 'same_group_carry')
  assert.equal(renderPackage.promptContext.sources.timeOfDay, 'same_group_carry')
  assert.equal(renderPackage.promptContext.sources.visualPromptSeed, 'deterministic_rebuild')
  assert.match(renderPackage.basePrompt, /\[SOFT CONTEXT\]/)
})

test('variant hard activation does not reuse carried environment when current scene authority is blank', () => {
  const [firstScene, secondScene] = recomputeScenes(createProject({
    characters: [{
      id: 'char_1',
      name: 'Ella',
      base_styling_core_en: 'Sleeveless soft-pink dress with no outerwear.',
      styling_description_en: 'Sleeveless soft-pink dress with no outerwear.',
      variants: [{
        variant_id: 'morning_cardigan',
        description_en: 'Add a pale cardigan over the dress.',
        activationEvidence: {
          timeOfDay: ['morning'],
        },
      }],
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'Ella wears the cardigan in the morning.',
        authorityStatus: 'authoritative',
        characters: ['Ella'],
        timeOfDay: 'morning',
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella remains in frame, but time metadata is blank.',
        authorityStatus: 'authoritative',
        characters: ['Ella'],
        timeOfDay: '',
      }),
    ],
  }))

  assert.equal(firstScene.render_state.characters.char_1.activeVariantId, 'morning_cardigan')
  assert.equal(secondScene.render_state.characters.char_1.activeVariantId, null)
})

test('legacy provisional base emits a review warning', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{
      id: 'char_1',
      name: 'Ella',
      styling_description_en: 'A pink cardigan over a light top and casual bottoms.',
      baseStyleReviewRequired: true,
      variants: [],
    }],
    scenes: [createScene({
      text: 'Ella pauses indoors.',
      characters: ['Ella'],
    })],
  }))

  const issue = findIssue(scene, 'character.base_style.review_required')
  assert.ok(issue)
  assert.equal(issue.field, 'base_styling_core_en')
})

test('variant authority gate rejects duplicate-base variant and keeps distinct scene-matchable variant', () => {
  const baseDescription = 'Ella has shoulder-length dark hair and a simple light sleeveless dress with flat shoes.'
  const scenes = [
    createScene({
      id: 'scene_1',
      text: 'Ella stands by the window in the quiet room.',
      characters: ['Ella'],
      setting: 'Quiet Room',
      timeOfDay: 'dawn',
    }),
    createScene({
      id: 'scene_2',
      text: 'Ella reaches the pier.',
      characters: ['Ella'],
      setting: 'Dockside',
      timeOfDay: 'early_morning',
    }),
  ]
  const character = { id: 'char_0', name: 'Ella' }

  const duplicateAssessment = assessVariantAuthority({
    variant: {
      variant_id: 'ella_variant_001',
      description_en: 'Ella is dressed in a simple light sleeveless dress.',
      activationEvidence: {
        locationIds: ['quiet_room'],
        timeOfDay: ['morning'],
      },
    },
    baseDescription,
    scenes,
    character,
  })

  const distinctAssessment = assessVariantAuthority({
    variant: {
      variant_id: 'ella_variant_002',
      description_en: 'Ella wears a light pink cardigan over her sleeveless dress.',
      activationEvidence: {
        locationIds: ['quiet_room', 'dockside'],
        timeOfDay: ['morning'],
      },
    },
    baseDescription,
    scenes,
    character,
  })

  assert.equal(duplicateAssessment.eligible, false)
  assert.ok(duplicateAssessment.reasons.includes('duplicate_base'))
  assert.equal(distinctAssessment.eligible, true)
})

test('daybreak activation evidence canonically matches dawn scene metadata', () => {
  const assessment = assessVariantAuthority({
    variant: {
      variant_id: 'ella_cardigan_daybreak',
      description_en: 'Ella wears a light pink cardigan over her sleeveless dress.',
      activationEvidence: {
        locationIds: ['quiet_room'],
        timeOfDay: ['daybreak'],
      },
    },
    baseDescription: 'Ella has shoulder-length dark hair and a simple light sleeveless dress with flat shoes.',
    scenes: [createScene({
      id: 'scene_daybreak',
      text: 'Ella stands by the window before heading out.',
      characters: ['Ella'],
      setting: 'Quiet Room',
      timeOfDay: 'dawn',
    })],
    character: { id: 'char_0', name: 'Ella' },
  })

  assert.equal(assessment.sceneAuthorityMatch, true)
  assert.equal(assessment.eligible, true)
})

test('explicit wardrobe transition plus subsequent carry can satisfy variant authority gate for removable layer states', () => {
  const assessment = assessVariantAuthority({
    variant: {
      variant_id: 'ella_cardigan_transition',
      description_en: 'Ella wears a light pink cardigan over her sleeveless cream dress.',
      activationEvidence: {
        locationIds: ['wrong_place'],
        timeOfDay: ['daybreak'],
        keywords: ['puts on the light pink cardigan'],
      },
    },
    baseDescription: 'Ella has shoulder-length dark hair and a simple light sleeveless dress with flat shoes.',
    scenes: [
      createScene({
        id: 'scene_transition',
        text: 'Ella puts on the light pink cardigan before leaving the quiet room.',
        characters: ['Ella'],
        setting: 'Quiet Room',
        timeOfDay: 'dawn',
      }),
      createScene({
        id: 'scene_carry',
        text: 'Ella hurries outside toward the dock.',
        wardrobeContinuity: 'Ella continues to wear the light pink cardigan.',
        characters: ['Ella'],
        setting: 'Dock Path',
        timeOfDay: 'morning',
      }),
    ],
    character: {
      id: 'char_0',
      name: 'Ella',
      removable_layers: [{
        layer_id: 'ella_cardigan',
        description_en: 'A light pink open-front knit cardigan.',
        category: 'outerwear',
      }],
    },
  })

  assert.equal(assessment.sceneAuthorityMatch, true)
  assert.equal(assessment.eligible, true)
})

test('explicit wardrobe transition without subsequent carry remains ineligible', () => {
  const assessment = assessVariantAuthority({
    variant: {
      variant_id: 'ella_cardigan_oneoff',
      description_en: 'Ella wears a light pink cardigan over her sleeveless cream dress.',
      activationEvidence: {
        locationIds: ['wrong_place'],
        keywords: ['puts on the light pink cardigan'],
      },
    },
    baseDescription: 'Ella has shoulder-length dark hair and a simple light sleeveless dress with flat shoes.',
    scenes: [createScene({
      id: 'scene_transition_only',
      text: 'Ella puts on the light pink cardigan before leaving the quiet room.',
      characters: ['Ella'],
      setting: 'Quiet Room',
      timeOfDay: 'dawn',
    })],
    character: {
      id: 'char_0',
      name: 'Ella',
      removable_layers: [{
        layer_id: 'ella_cardigan',
        description_en: 'A light pink open-front knit cardigan.',
        category: 'outerwear',
      }],
    },
  })

  assert.equal(assessment.sceneAuthorityMatch, false)
  assert.equal(assessment.eligible, false)
  assert.ok(assessment.reasons.includes('no_canonical_scene_match'))
})

test('carry wording without explicit wardrobe transition remains ineligible', () => {
  const assessment = assessVariantAuthority({
    variant: {
      variant_id: 'ella_cardigan_carry_only',
      description_en: 'Ella wears a light pink cardigan over her sleeveless cream dress.',
      activationEvidence: {
        locationIds: ['wrong_place'],
      },
    },
    baseDescription: 'Ella has shoulder-length dark hair and a simple light sleeveless dress with flat shoes.',
    scenes: [
      createScene({
        id: 'scene_carry_1',
        text: 'Ella hurries outside toward the dock.',
        wardrobeContinuity: 'Ella continues to wear the light pink cardigan.',
        characters: ['Ella'],
        setting: 'Dock Path',
        timeOfDay: 'morning',
      }),
      createScene({
        id: 'scene_carry_2',
        text: 'Ella stops at the pier.',
        wardrobeContinuity: 'Ella still wears the light pink cardigan.',
        characters: ['Ella'],
        setting: 'Pier',
        timeOfDay: 'morning',
      }),
    ],
    character: {
      id: 'char_0',
      name: 'Ella',
      removable_layers: [{
        layer_id: 'ella_cardigan',
        description_en: 'A light pink open-front knit cardigan.',
        category: 'outerwear',
      }],
    },
  })

  assert.equal(assessment.sceneAuthorityMatch, false)
  assert.equal(assessment.eligible, false)
  assert.ok(assessment.reasons.includes('no_canonical_scene_match'))
})

test('duplicate-base removable-layer variant stays ineligible even with explicit transition and carry', () => {
  const assessment = assessVariantAuthority({
    variant: {
      variant_id: 'ella_duplicate_base',
      description_en: 'Ella is dressed in a simple light sleeveless dress.',
      activationEvidence: {
        locationIds: ['wrong_place'],
        keywords: ['puts on the light pink cardigan'],
      },
    },
    baseDescription: 'Ella is dressed in a simple light sleeveless dress.',
    scenes: [
      createScene({
        id: 'scene_transition',
        text: 'Ella puts on the light pink cardigan before leaving the quiet room.',
        characters: ['Ella'],
        setting: 'Quiet Room',
        timeOfDay: 'dawn',
      }),
      createScene({
        id: 'scene_carry',
        wardrobeContinuity: 'Ella continues to wear the light pink cardigan.',
        characters: ['Ella'],
        setting: 'Dock Path',
        timeOfDay: 'morning',
      }),
    ],
    character: {
      id: 'char_0',
      name: 'Ella',
      removable_layers: [{
        layer_id: 'ella_cardigan',
        description_en: 'A light pink open-front knit cardigan.',
        category: 'outerwear',
      }],
    },
  })

  assert.equal(assessment.eligible, false)
  assert.ok(assessment.reasons.includes('duplicate_base'))
})

test('sister coat does not promote from carry wording without an explicit wardrobe transition', () => {
  const assessment = assessVariantAuthority({
    variant: {
      variant_id: 'sister_coat_variant',
      description_en: 'Sella wears a long dark navy wool coat over her forest green dress.',
      activationEvidence: {
        locationIds: ['wrong_place'],
      },
    },
    baseDescription: 'Sella wears an elegant long-sleeved midi-length dress in deep forest green.',
    scenes: [
      createScene({
        id: 'scene_boat_1',
        text: 'A woman stands on the boat.',
        wardrobeContinuity: 'Her sister remains in her coat on the boat.',
        characters: ['Sella'],
        setting: 'Dock',
        timeOfDay: 'morning',
      }),
      createScene({
        id: 'scene_boat_2',
        text: 'The boat draws closer.',
        wardrobeContinuity: 'Her sister is still wearing her coat.',
        characters: ['Sella'],
        setting: 'Dock',
        timeOfDay: 'morning',
      }),
    ],
    character: {
      id: 'char_sister',
      name: 'Sella',
      removable_layers: [{
        layer_id: 'sister_coat',
        description_en: 'A long dark navy wool coat.',
        category: 'outerwear',
      }],
    },
  })

  assert.equal(assessment.sceneAuthorityMatch, false)
  assert.equal(assessment.eligible, false)
  assert.ok(assessment.reasons.includes('no_canonical_scene_match'))
})

test('activation-ready wardrobe variant carries forward after explicit on until explicit off', () => {
  const scenes = recomputeScenes(createProject({
    characters: [{
      id: 'char_ella',
      name: 'Ella',
      base_styling_core_en: 'Ella wears a simple sleeveless cream dress with shoulder-length dark hair.',
      removable_layers: [{
        layer_id: 'ella_cardigan',
        description_en: 'A light pink open-front knit cardigan.',
        category: 'outerwear',
      }],
      variants: [{
        variant_id: 'ella_cardigan_variant',
        description_en: 'Ella wears a light pink cardigan over her sleeveless cream dress.',
        activationEvidence: {
          locationIds: ['quiet_room'],
          timeOfDay: ['daybreak'],
          keywords: ['puts on a pink cardigan'],
          continuityModes: ['worn_after_event'],
        },
      }],
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'Ella wakes up in her cream dress and has not yet put on the cardigan.',
        wardrobeContinuity: 'Ella is still without the cardigan.',
        characters: ['Ella'],
        setting: 'Quiet Room',
        timeOfDay: 'dawn',
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella grabs the pink cardigan and puts on a pink cardigan before leaving the room.',
        wardrobeContinuity: 'Ella puts on the cardigan here and will wear it in later scenes.',
        characters: ['Ella'],
        setting: 'Quiet Room',
        timeOfDay: 'dawn',
      }),
      createScene({
        id: 'scene_3',
        text: 'Ella hurries outside toward the dock.',
        wardrobeContinuity: 'Ella continues to wear the light pink cardigan.',
        characters: ['Ella'],
        setting: 'Village Path',
        timeOfDay: 'morning',
      }),
      createScene({
        id: 'scene_4',
        text: 'Ella reaches the pier and still wears the light pink cardigan.',
        wardrobeContinuity: 'Ella remains in the light pink cardigan.',
        characters: ['Ella'],
        setting: 'Pier',
        timeOfDay: 'day',
      }),
      createScene({
        id: 'scene_5',
        text: 'Inside the cabin, Ella removes the pink cardigan and folds it over her arm.',
        characters: ['Ella'],
        setting: 'Boat Cabin',
        timeOfDay: 'day',
      }),
      createScene({
        id: 'scene_6',
        text: 'Ella waits in her cream dress by the window.',
        wardrobeContinuity: 'Ella now wears only the cream dress.',
        characters: ['Ella'],
        setting: 'Boat Cabin',
        timeOfDay: 'evening',
      }),
    ],
  }))

  const state1 = scenes[0].render_state.characters.char_ella
  const state2 = scenes[1].render_state.characters.char_ella
  const state3 = scenes[2].render_state.characters.char_ella
  const state4 = scenes[3].render_state.characters.char_ella
  const state5 = scenes[4].render_state.characters.char_ella
  const state6 = scenes[5].render_state.characters.char_ella

  assert.equal(state1.activeVariantId, null)
  assert.equal(state1.variantResolverReason, 'base')
  assert.equal(state2.activeVariantId, 'ella_cardigan_variant')
  assert.equal(state2.variantResolverReason, 'hard-match')
  assert.equal(state3.activeVariantId, 'ella_cardigan_variant')
  assert.equal(state3.variantResolverReason, 'wardrobe-carry-forward')
  assert.equal(state4.activeVariantId, 'ella_cardigan_variant')
  assert.equal(state4.variantResolverReason, 'wardrobe-carry-forward')
  assert.equal(state5.activeVariantId, null)
  assert.equal(state5.variantResolverReason, 'base')
  assert.equal(state6.activeVariantId, null)
  assert.equal(state6.variantResolverReason, 'base')
})

test('carry-only wardrobe wording does not auto-activate authoritative wardrobe state', () => {
  const scenes = recomputeScenes(createProject({
    characters: [{
      id: 'char_ella',
      name: 'Ella',
      base_styling_core_en: 'Ella wears a simple sleeveless cream dress.',
      removable_layers: [{
        layer_id: 'ella_cardigan',
        description_en: 'A light pink open-front knit cardigan.',
        category: 'outerwear',
      }],
      variants: [{
        variant_id: 'ella_cardigan_variant',
        description_en: 'Ella wears a light pink cardigan over her sleeveless cream dress.',
        activationEvidence: {
          locationIds: ['quiet_room'],
          timeOfDay: ['daybreak'],
          keywords: ['puts on a pink cardigan'],
          continuityModes: ['worn_after_event'],
        },
      }],
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'Ella walks toward the dock.',
        wardrobeContinuity: 'Ella continues to wear the light pink cardigan.',
        characters: ['Ella'],
        setting: 'Village Path',
        timeOfDay: 'morning',
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella reaches the pier.',
        wardrobeContinuity: 'Ella still wears the light pink cardigan.',
        characters: ['Ella'],
        setting: 'Pier',
        timeOfDay: 'day',
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.characters.char_ella.activeVariantId, null)
  assert.equal(scenes[0].render_state.characters.char_ella.variantResolverReason, 'base')
  assert.equal(scenes[1].render_state.characters.char_ella.activeVariantId, null)
  assert.equal(scenes[1].render_state.characters.char_ella.variantResolverReason, 'base')
})

test('duplicate-base removable-layer variant does not auto-activate or carry in render state', () => {
  const scenes = recomputeScenes(createProject({
    characters: [{
      id: 'char_ella',
      name: 'Ella',
      base_styling_core_en: 'Ella wears a simple sleeveless cream dress.',
      removable_layers: [{
        layer_id: 'ella_cardigan',
        description_en: 'A light pink open-front knit cardigan.',
        category: 'outerwear',
      }],
      variants: [{
        variant_id: 'ella_duplicate_variant',
        description_en: 'Ella wears a simple sleeveless cream dress.',
        activationEvidence: {
          locationIds: ['quiet_room'],
          timeOfDay: ['daybreak'],
          keywords: ['puts on a pink cardigan'],
          continuityModes: ['worn_after_event'],
        },
      }],
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'Ella grabs the pink cardigan and puts on a pink cardigan.',
        characters: ['Ella'],
        setting: 'Quiet Room',
        timeOfDay: 'dawn',
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella hurries outside.',
        wardrobeContinuity: 'Ella continues to wear the light pink cardigan.',
        characters: ['Ella'],
        setting: 'Village Path',
        timeOfDay: 'morning',
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.characters.char_ella.activeVariantId, null)
  assert.equal(scenes[1].render_state.characters.char_ella.activeVariantId, null)
})

test('sister coat carry-only wording does not activate or carry a wardrobe variant in render state', () => {
  const scenes = recomputeScenes(createProject({
    characters: [{
      id: 'char_sister',
      name: 'Sella',
      base_styling_core_en: 'Sella wears a long-sleeved forest green dress.',
      removable_layers: [{
        layer_id: 'sister_coat',
        description_en: 'A long dark navy wool coat.',
        category: 'outerwear',
      }],
      variants: [{
        variant_id: 'sister_coat_variant',
        description_en: 'Sella wears a long dark navy wool coat over her forest green dress.',
        activationEvidence: {
          locationIds: ['dock'],
          timeOfDay: ['morning'],
          continuityModes: ['worn_after_event'],
        },
      }],
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'A woman stands on the boat.',
        wardrobeContinuity: 'Her sister remains in her coat on the boat.',
        characters: ['Sella'],
        setting: 'Dock',
        timeOfDay: 'morning',
      }),
      createScene({
        id: 'scene_2',
        text: 'The boat draws closer.',
        wardrobeContinuity: 'Her sister is still wearing her coat.',
        characters: ['Sella'],
        setting: 'Dock',
        timeOfDay: 'morning',
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.characters.char_sister.activeVariantId, null)
  assert.equal(scenes[1].render_state.characters.char_sister.activeVariantId, null)
})

test('canonical scene vocabulary normalization activates matching variant across dawn and early_morning scenes', () => {
  const scenes = recomputeScenes(createProject({
    characters: [{
      id: 'char_0',
      name: 'Ella',
      base_styling_core_en: 'Ella has shoulder-length dark hair, a simple sleeveless dress, and flat shoes.',
      styling_description_en: 'Ella has shoulder-length dark hair, a simple sleeveless dress, and flat shoes.',
      variants: [{
        variant_id: 'ella_variant_002',
        description_en: 'Ella wears a light pink cardigan over her sleeveless dress.',
        activationEvidence: {
          locationIds: ['quiet_room', 'dockside'],
          timeOfDay: ['morning'],
        },
      }],
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'Ella stands by the window before heading out.',
        characters: ['Ella'],
        setting: 'Quiet Room',
        timeOfDay: 'dawn',
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella arrives at the dockside path.',
        characters: ['Ella'],
        setting: 'Dockside',
        timeOfDay: 'early_morning',
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.characters.char_0.activeVariantId, 'ella_variant_002')
  assert.equal(scenes[1].render_state.characters.char_0.activeVariantId, 'ella_variant_002')
})

test('description-only variant emits bundle incomplete warning', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{
      id: 'char_1',
      name: 'Ella',
      base_styling_core_en: 'A sleeveless cream dress with simple flats.',
      styling_description_en: 'A sleeveless cream dress with simple flats.',
      variants: [{
        variant_id: 'home_cardigan',
        variant_name: 'Home cardigan',
        description_en: 'Add a soft pink cardigan over the dress.',
      }],
    }],
    scenes: [createScene({
      text: 'Ella stands at home.',
      characters: ['Ella'],
    })],
  }))

  const issue = findIssue(scene, 'variant.activation.bundle_incomplete')
  assert.ok(issue)
  assert.equal(issue.severity, 'warning')
})

test('variant suggestions stay non-authoritative and do not trigger authoritative variant warnings or activation', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{
      id: 'char_1',
      name: 'Ella',
      base_styling_core_en: 'A sleeveless cream dress with simple flats.',
      styling_description_en: 'A sleeveless cream dress with simple flats.',
      variants: [],
      variantSuggestions: [{
        variant_id: 'suggested_cardigan',
        variant_name: 'Suggested cardigan',
        description_en: 'Add a soft pink cardigan over the dress.',
        reviewStatus: 'review_required',
      }],
    }],
    scenes: [createScene({
      text: 'Ella stands at home.',
      characters: ['Ella'],
    })],
  }))

  assert.equal(findIssue(scene, 'variant.activation.evidence_missing'), null)
  assert.equal(findIssue(scene, 'variant.activation.bundle_incomplete'), null)
  assert.equal(scene.render_state.characters.char_1.activeVariantId, null)
})

test('scene-matching variant suggestions do not create accepted variants, assignments, or activeVariantId', () => {
  const project = createProject({
    characters: [{
      id: 'char_1',
      name: 'Ella',
      base_styling_core_en: 'A sleeveless cream dress with simple flats.',
      styling_description_en: 'A sleeveless cream dress with simple flats.',
      variants: [],
      variantSuggestions: [{
        variant_id: 'suggested_cardigan',
        variant_name: 'Suggested cardigan',
        description_en: 'Add a soft pink cardigan over the dress.',
        activationEvidence: {
          timeOfDay: ['morning'],
          keywords: ['cardigan'],
          priority: 10,
        },
        reviewStatus: 'review_required',
      }],
      emotionMetadata: {
        detected: ['neutral', 'happy'],
        activeSelection: ['neutral', 'happy'],
        selectedValue: ['neutral', 'happy'],
        selectedSource: 'detected',
      },
    }],
    scenes: [createScene({
      text: 'Ella wears the cardigan in the morning.',
      characters: ['Ella'],
      timeOfDay: 'morning',
    })],
  })
  const recomputed = recomputeProjectRenderStates(project)
  const scene = recomputed.scenes[0]

  assert.deepEqual(recomputed.characters[0].variants, [])
  assert.deepEqual(scene.variant_assignments, {})
  assert.equal(scene.render_state.characters.char_1.activeVariantId, null)
  assert.equal(scene.render_state.characters.char_1.variantResolverReason, 'base')
})

test('resolved character prompt prefers base_styling_core_en over legacy styling_description_en', () => {
  const project = createProject({
    characters: [{
      id: 'char_1',
      name: 'Ella',
      biometric_description_en: 'A young woman with delicate features.',
      base_styling_core_en: 'A sleeveless cream dress and simple flats.',
      styling_description_en: 'A pink cardigan over a light top and denim shorts.',
      variants: [],
    }],
    scenes: [createScene({
      text: 'Ella waits.',
      characters: ['Ella'],
    })],
  })

  const [scene] = recomputeScenes(project)
  const description = getResolvedCharacterPromptDescription(project.characters[0], scene)
  assert.match(description, /sleeveless cream dress/i)
  assert.doesNotMatch(description, /pink cardigan/i)
})

test('character description prompt encodes conservative base-anchor taxonomy rules', () => {
  const prompt = buildDescriptionPrompt('Ella', '엘라는 창가에 서 있다.')

  assert.match(prompt, /Hair is almost always a base anchor/i)
  assert.match(prompt, /Include footwear only when it behaves like a stable, visible default/i)
  assert.match(prompt, /A single strong line about a coat\/cardigan\/jacket is NOT enough/i)
  assert.match(prompt, /NEVER use default_outfit_state_en to absorb an explicit on\/off wardrobe transition/i)
})

test('script analysis prompt carries the same wardrobe taxonomy guardrails', () => {
  const prompt = buildScriptAnalysisPrompt('엘라는 창가에 서 있다.')

  assert.match(prompt, /\[WARDROBE TAXONOMY GUARDRAILS\]/)
  assert.match(prompt, /Hair should almost always be explicit in the base/i)
  assert.match(prompt, /Outerwear should default to removable_layers/i)
  assert.match(prompt, /default_outfit_state_en is allowed only for a story-wide recurring default assembly/i)
})

test('step3 base-style quality diagnostics stay internal-only', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{
      id: 'char_1',
      name: 'Ella',
      base_styling_core_en: 'A simple cream dress.',
      styling_description_en: 'A simple cream dress.',
      variants: [{
        variant_id: 'cardigan_state',
        variant_name: 'Cardigan state',
        description_en: 'Add a soft pink cardigan over the dress.',
        activationEvidence: {
          keywords: ['puts on the cardigan'],
          timeOfDay: ['morning'],
        },
      }],
    }],
    scenes: [createScene({
      text: 'Ella waits quietly by the window.',
      characters: ['Ella'],
    })],
  }))

  assert.ok(findIssue(scene, 'character.base_style.hair_underspecified'))
  assert.ok(findIssue(scene, 'character.base_style.silhouette_underspecified'))

  const diagnosticPackage = buildSceneDiagnosticPackage(scene)
  assert.equal(diagnosticPackage.warnings.some((entry) => entry.code === 'character.base_style.hair_underspecified'), false)
  assert.equal(diagnosticPackage.warnings.some((entry) => entry.code === 'character.base_style.silhouette_underspecified'), false)
  assert.ok(diagnosticPackage.internalDiagnostics.some((entry) => entry.code === 'character.base_style.hair_underspecified'))
  assert.ok(diagnosticPackage.internalDiagnostics.some((entry) => entry.code === 'character.base_style.silhouette_underspecified'))
})

test('default outfit cannot absorb explicit on-off outerwear state', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{
      id: 'char_1',
      name: 'Ella',
      base_styling_core_en: 'Long straight dark hair, a sleeveless cream dress, and simple flats with a soft A-line silhouette.',
      styling_description_en: 'Long straight dark hair, a sleeveless cream dress, and simple flats with a soft A-line silhouette.',
      default_outfit_state_en: 'A pink cardigan layered over the cream dress.',
      removable_layers: [{
        layer_id: 'pink_cardigan',
        description_en: 'Pink cardigan',
        category: 'outerwear',
      }],
      variants: [{
        variant_id: 'cardigan_on',
        variant_name: 'Cardigan on',
        description_en: 'Put on the pink cardigan over the dress.',
        activationEvidence: {
          keywords: ['puts on the cardigan'],
          timeOfDay: ['morning'],
        },
      }],
    }],
    scenes: [createScene({
      text: 'Ella waits quietly by the window.',
      characters: ['Ella'],
    })],
  }))

  assert.ok(findIssue(scene, 'character.base_style.outerwear_overpromoted'))
  assert.ok(findIssue(scene, 'character.default_outfit.explicit_state_conflict'))

  const diagnosticPackage = buildSceneDiagnosticPackage(scene)
  assert.equal(diagnosticPackage.warnings.some((entry) => entry.code === 'character.base_style.outerwear_overpromoted'), false)
  assert.equal(diagnosticPackage.warnings.some((entry) => entry.code === 'character.default_outfit.explicit_state_conflict'), false)
  assert.ok(diagnosticPackage.internalDiagnostics.some((entry) => entry.code === 'character.base_style.outerwear_overpromoted'))
  assert.ok(diagnosticPackage.internalDiagnostics.some((entry) => entry.code === 'character.default_outfit.explicit_state_conflict'))
})

test('resolvedAppearanceState is rebuilt from canonical base plus active variant without cross-scene string accumulation', () => {
  const scenes = recomputeScenes(createProject({
    characters: [{
      id: 'char_1',
      name: 'Ella',
      biometric_description_en: 'A young woman with delicate features.',
      base_styling_core_en: 'A sleeveless cream dress and simple flats.',
      styling_description_en: 'A sleeveless cream dress and simple flats.',
      variants: [
        {
          variant_id: 'home_no_cardigan',
          variant_name: 'Home no cardigan',
          description_en: 'Remain in the sleeveless dress with bare arms and no cardigan.',
          activationEvidence: {
            timeOfDay: ['dawn'],
            priority: 10,
          },
        },
        {
          variant_id: 'pink_cardigan',
          variant_name: 'Pink cardigan',
          description_en: 'Add a soft pink cardigan over the sleeveless dress.',
          activationEvidence: {
            timeOfDay: ['morning'],
            priority: 20,
          },
        },
      ],
    }],
    scenes: [
      createScene({
        id: 'scene_dawn_1',
        text: 'Ella waits at home.',
        timeOfDay: 'dawn',
        characters: ['Ella'],
      }),
      createScene({
        id: 'scene_dawn_2',
        text: 'Ella still waits at home.',
        timeOfDay: 'dawn',
        characters: ['Ella'],
      }),
      createScene({
        id: 'scene_morning_1',
        text: 'Ella heads out in the morning.',
        timeOfDay: 'morning',
        characters: ['Ella'],
      }),
      createScene({
        id: 'scene_morning_2',
        text: 'Ella keeps going in the morning.',
        timeOfDay: 'morning',
        characters: ['Ella'],
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.characters.char_1.activeVariantId, 'home_no_cardigan')
  assert.equal(scenes[1].render_state.characters.char_1.activeVariantId, 'home_no_cardigan')
  assert.equal(scenes[2].render_state.characters.char_1.activeVariantId, 'pink_cardigan')
  assert.equal(scenes[3].render_state.characters.char_1.activeVariantId, 'pink_cardigan')

  const dawnState = scenes[1].render_state.characters.char_1.resolvedAppearanceState
  const morningState = scenes[3].render_state.characters.char_1.resolvedAppearanceState

  assert.equal((dawnState.match(/\[CURRENT RESOLVED APPEARANCE\]/g) || []).length, 1)
  assert.equal((dawnState.match(/\[ACTIVE VARIANT DELTA\]/g) || []).length, 1)
  assert.equal((morningState.match(/\[CURRENT RESOLVED APPEARANCE\]/g) || []).length, 1)
  assert.equal((morningState.match(/\[ACTIVE VARIANT DELTA\]/g) || []).length, 1)
  assert.match(morningState, /soft pink cardigan/i)
  assert.doesNotMatch(morningState, /no cardigan\.\n\[RESOLUTION RULE\].*no cardigan/is)
})

test('accepted active variant is represented in Step5 prompt without replacing identity anchor', () => {
  const project = createProject({
    style: 'default',
    characters: [{
      id: 'char_lyra',
      name: 'Lyra',
      biometric_description_en: 'Approved angular face with narrow eyes.',
      base_styling_core_en: 'Approved short black hair and a charcoal jacket.',
      styling_description_en: 'Approved short black hair and a charcoal jacket.',
      variants: [{
        variant_id: 'rain_shell',
        variant_name: 'Rain shell',
        description_en: 'Add a bright yellow rain shell over the charcoal jacket.',
        activationEvidence: {
          timeOfDay: ['morning'],
          priority: 10,
        },
      }],
    }],
    scenes: [createScene({
      id: 'scene_variant_prompt',
      text: 'Lyra enters the station in the morning rain.',
      characters: ['Lyra'],
      timeOfDay: 'morning',
      setting: 'station platform',
      visualPromptSeed: 'Lyra enters the station in the morning rain.',
    })],
  })
  const recomputed = recomputeProjectRenderStates(project)
  const scene = recomputed.scenes[0]
  const renderPackage = buildSceneRenderPackage(scene, { ...project, scenes: [scene] })

  assert.equal(scene.render_state.characters.char_lyra.activeVariantId, 'rain_shell')
  assert.match(renderPackage.apiPrompt, /Approved angular face with narrow eyes/i)
  assert.match(renderPackage.apiPrompt, /\[RESOLVED APPEARANCE STATE\]/i)
  assert.match(renderPackage.apiPrompt, /\[ACTIVE VARIANT DELTA\]: Add a bright yellow rain shell/i)
  assert.match(renderPackage.apiPrompt, /identity anchor governs biometric identity only/i)
})

test('invalid variant assignment emits a blocking error', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{
      id: 'char_1',
      name: 'Anna',
      variants: [{
        variant_id: 'indoor_cardigan',
        description_en: 'Indoor cardigan.',
        activationEvidence: { locationIds: ['home'] },
      }],
    }],
    scenes: [createScene({
      text: 'Anna waits indoors.',
      characters: ['Anna'],
      variant_assignments: { char_1: 'missing_variant' },
    })],
  }))

  const issue = findIssue(scene, 'variant.activation.assignment_invalid')
  assert.ok(issue)
  assert.equal(issue.severity, 'error')
})

test('present photo with required face unresolved emits a blocking error and blocks diagnostics', () => {
  const [scene] = recomputeScenes(createProject({
    props: [{
      prop_id: 'photo_1',
      name: 'family photo',
      kind: 'photo',
      requiresFaceStateWhenPresent: true,
      visualContentKey: 'family portrait',
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [createScene({
      text: 'A family photo rests on the desk.',
      props_in_scene: ['photo_1'],
    })],
  }))

  const issue = findIssue(scene, 'prop.face.required_unresolved')
  assert.ok(issue)
  assert.equal(issue.severity, 'error')

  const rule = findRule(scene, 'rule.photo.carrier_content')
  assert.ok(rule)
  assert.equal(rule.status, 'warning')
  assert.ok(rule.missingInputs.includes('scene.scenePropOverrides[propId].holder | location | locationAnchor'))
  assert.ok(rule.missingInputs.includes('scene.scenePropOverrides[propId].visibleFace'))
  assert.equal(findIssue(scene, 'rule.photo.carrier_content')?.severity, 'warning')

  const diagnosticPackage = buildSceneDiagnosticPackage(scene)
  assert.equal(diagnosticPackage.renderSafe, false)
})

test('present content-bearing prop without visualContentKey emits a warning when content is not front-visible', () => {
  const [scene] = recomputeScenes(createProject({
    props: [{
      prop_id: 'document_1',
      name: 'document',
      kind: 'document',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [createScene({
      text: 'A sealed document rests on the desk.',
      props_in_scene: ['document_1'],
    })],
  }))

  const issue = findIssue(scene, 'prop.content.missing_for_present_content_prop')
  assert.ok(issue)
  assert.equal(issue.severity, 'warning')
})

test('present content-bearing prop without visualContentKey emits an error when the front content is shown', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{ id: 'char_1', name: 'Mina', variants: [] }],
    props: [{
      prop_id: 'document_1',
      name: 'document',
      kind: 'document',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [createScene({
      text: 'Mina holds the document toward camera and shows it.',
      characters: ['Mina'],
      props_in_scene: ['document_1'],
    })],
  }))

  const issue = findIssue(scene, 'prop.content.missing_for_present_content_prop')
  assert.ok(issue)
  assert.equal(issue.severity, 'error')
})

test('scene text can recommend a prop but cannot authoritatively acquire it', () => {
  const [scene] = recomputeScenes(createProject({
    props: [{
      prop_id: 'letter_1',
      name: 'letter',
      kind: 'document',
      requiresFaceStateWhenPresent: false,
      visualContentKey: 'sealed family letter',
      aliases: ['letter'],
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [createScene({
      text: 'Mina lifts the letter and looks it over.',
    })],
  }))

  assert.equal(scene.render_state.props.letter_1.present, false)

  const issue = findIssue(scene, 'prop.entry.explicit_assignment_missing')
  assert.ok(issue)
  assert.equal(issue.severity, 'warning')
})

test('carry-forward across an unclear boundary emits a warning', () => {
  const scenes = recomputeScenes(createProject({
    characters: [{ id: 'char_1', name: 'Ella', variants: [] }],
    props: [{
      prop_id: 'bag_1',
      name: 'travel bag',
      propClass: 'portable',
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'Ella runs with her travel bag in hand.',
        characters: ['Ella'],
        props_in_scene: ['bag_1'],
        physical_interactions: [{
          subject_id: 'Ella',
          target_id: 'bag_1',
          contact_points: 'holding',
          spatial_vector: 'at her side',
        }],
        setting: 'home',
        timeOfDay: 'day',
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella reaches the office lobby still clutching the bag.',
        characters: ['Ella'],
        setting: 'office',
        timeOfDay: 'night',
      }),
    ],
  }))

  const issue = findIssue(scenes[1], 'continuity.break.unclear')
  assert.ok(issue)
  assert.equal(issue.severity, 'warning')
})

test('canonized placed prop persists through later scenes without repeated text matching', () => {
  const scenes = recomputeScenes(createProject({
    props: [{
      prop_id: 'photo_1',
      name: 'family photo',
      kind: 'photo',
      requiresFaceStateWhenPresent: false,
      visualContentKey: 'family portrait',
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: '사진 한 장이 바닥으로 떨어졌다.',
        props_in_scene: ['photo_1'],
        scenePropOverrides: {
          photo_1: {
            location: 'desk',
            locationAnchor: 'home_desk_surface',
          },
        },
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella stares in silence.',
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.props.photo_1.present, true)
  assert.equal(scenes[0].render_state.props.photo_1.eventsApplied[0]?.type, 'INTRODUCE')
  assert.equal(scenes[0].render_state.props.photo_1.enteredCanon, true)
  assert.equal(scenes[1].render_state.props.photo_1.present, true)
  assert.equal(scenes[1].render_state.props.photo_1.continuityCarryForward, true)
  assert.equal(scenes[1].render_state.props.photo_1.eventsApplied.length, 0)
})

test('prop does not enter from scene text alone anymore', () => {
  const [scene] = recomputeScenes(createProject({
    props: [{
      prop_id: 'photo_1',
      name: 'family photo',
      kind: 'photo',
      aliases: ['photo'],
      requiresFaceStateWhenPresent: false,
      visualContentKey: 'family portrait',
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [createScene({
      id: 'scene_1',
      text: 'The family photo falls to the floor.',
    })],
  }))

  assert.equal(scene.render_state.props.photo_1.present, false)
  assert.equal(scene.render_state.props.photo_1.eventsApplied.length, 0)
  assert.ok(findIssue(scene, 'prop.entry.explicit_assignment_missing'))
})

test('handheld portable prop disappearing without an event emits a warning', () => {
  const scenes = recomputeScenes(createProject({
    characters: [{ id: 'char_1', name: 'Ella', variants: [] }],
    props: [{
      prop_id: 'hydrangea_1',
      name: 'blue hydrangea',
      propClass: 'portable',
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'local_only',
        holder: 'local_only',
        location: 'local_only',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'Ella holds the blue hydrangea.',
        characters: ['Ella'],
        props_in_scene: ['hydrangea_1'],
        physical_interactions: [{
          subject_id: 'Ella',
          target_id: 'hydrangea_1',
          contact_points: 'holding',
          spatial_vector: '',
        }],
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella runs toward the pier.',
        characters: ['Ella'],
        setting: 'pier',
      }),
    ],
  }))

  const issue = findIssue(scenes[1], 'prop.portable.handheld_missing')
  assert.ok(issue)
  assert.equal(issue.severity, 'warning')

  const rule = findRule(scenes[1], 'rule.handheld.prop_continuity')
  assert.ok(rule)
  assert.ok(rule.missingInputs.includes('scene.scenePropOverrides[propId].holder | canonical physical interaction holder'))
})

test('prop appearing from a handoff can enter canon without separate acquire evidence', () => {
  const [scene] = recomputeScenes(createProject({
    props: [{
      prop_id: 'book_1',
      name: 'storybook',
      kind: 'book',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [createScene({
      text: "A storybook is suddenly in Mina's hands.",
      scenePropOverrides: {
        book_1: {
          eventType: 'HANDOFF',
          holder: 'Mina',
        },
      },
    })],
  }))

  assert.equal(scene.render_state.props.book_1.present, true)
  assert.equal(scene.render_state.props.book_1.enteredCanon, true)
  assert.equal(scene.render_state.props.book_1.holder, 'Mina')
  assert.equal(scene.render_state.props.book_1.eventsApplied[0]?.type, 'INTRODUCE')
  assert.equal(scene.render_state.props.book_1.eventsApplied[1]?.type, 'HANDOFF')
  assert.equal(findIssue(scene, 'prop.timeline.acquire_evidence_missing'), null)
})

test('holder carry-forward persists from physical interaction when policy allows it', () => {
  const scenes = recomputeScenes(createProject({
    characters: [{ id: 'char_1', name: 'Ella', variants: [] }],
    props: [{
      prop_id: 'hydrangea_1',
      name: 'blue hydrangea',
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'Ella picks up the blue hydrangea.',
        characters: ['Ella'],
        props_in_scene: ['hydrangea_1'],
        physical_interactions: [{
          subject_id: 'Ella',
          target_id: 'hydrangea_1',
          contact_points: 'holding in both hands',
          spatial_vector: 'close to chest',
        }],
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella runs toward the pier.',
        characters: ['Ella'],
      }),
    ],
  }))

  assert.equal(scenes[1].render_state.props.hydrangea_1.continuityCarryForward, true)
  assert.equal(scenes[1].render_state.props.hydrangea_1.holder, 'Ella')
  assert.equal(findIssue(scenes[1], 'prop.continuity.carrier_context_ambiguous'), null)
})

test('set dressing stays within its location boundary and does not leak outside', () => {
  const scenes = recomputeScenes(createProject({
    props: [{
      prop_id: 'vase_1',
      name: 'blue vase',
      propClass: 'set_dressing',
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'local_only',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'A blue vase sits on the window sill.',
        props_in_scene: ['vase_1'],
        setting: 'home',
      }),
      createScene({
        id: 'scene_2',
        text: 'The room stays quiet.',
        setting: 'home',
      }),
      createScene({
        id: 'scene_3',
        text: 'Ella runs toward the pier.',
        setting: 'pier',
      }),
    ],
  }))

  assert.equal(scenes[1].render_state.props.vase_1.present, true)
  assert.equal(scenes[2].render_state.props.vase_1.present, false)
})

test('portable prop without holder or stable placement stays scene-local only and does not carry', () => {
  const scenes = recomputeScenes(createProject({
    props: [{
      prop_id: 'letter_1',
      name: 'letter',
      propClass: 'portable',
      kind: 'document',
      requiresFaceStateWhenPresent: false,
      visualContentKey: 'family letter',
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'A letter rests by the window.',
        props_in_scene: ['letter_1'],
        setting: 'home',
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella reads in the same room.',
        setting: 'home',
      }),
      createScene({
        id: 'scene_3',
        text: 'Ella reaches the pier.',
        setting: 'pier',
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.props.letter_1.present, true)
  assert.equal(scenes[0].render_state.props.letter_1.enteredCanon, false)
  assert.equal(scenes[0].render_state.props.letter_1.localVisibilityOnly, true)
  assert.equal(scenes[1].render_state.props.letter_1.present, false)
  assert.equal(scenes[2].render_state.props.letter_1.present, false)
})

test('portable visible intro without holder or locationAnchor stays pending canon and warns internally', () => {
  const [scene] = recomputeScenes(createProject({
    props: [{
      prop_id: 'letter_1',
      name: 'letter',
      propClass: 'portable',
      kind: 'document',
      requiresFaceStateWhenPresent: false,
      visualContentKey: 'family letter',
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [createScene({
      id: 'scene_1',
      text: 'A letter rests by the window.',
      props_in_scene: ['letter_1'],
      setting: 'home',
    })],
  }))

  assert.equal(scene.render_state.props.letter_1.present, true)
  assert.equal(scene.render_state.props.letter_1.enteredCanon, false)
  assert.equal(scene.render_state.props.letter_1.localVisibilityOnly, true)
  const issue = findIssue(scene, 'prop.visibility.pending_canon')
  assert.ok(issue)
  assert.equal(issue.severity, 'warning')

  const rule = findRule(scene, 'rule.handheld.prop_continuity')
  assert.ok(rule)
  assert.equal(rule.evaluationState, 'evaluated')

  const diagnosticPackage = buildSceneDiagnosticPackage(scene)
  assert.equal(diagnosticPackage.warnings.some((entry) => entry.code === 'prop.visibility.pending_canon'), false)
  assert.equal(diagnosticPackage.warnings.some((entry) => entry.code === 'prop.carrier.state_incomplete'), false)
  assert.ok(diagnosticPackage.internalDiagnostics.some((entry) => entry.code === 'prop.visibility.pending_canon'))
  assert.ok(diagnosticPackage.internalDiagnostics.some((entry) => entry.code === 'prop.carrier.state_incomplete'))
})

test('set-down portable with explicit locationAnchor stays within the same boundary only', () => {
  const scenes = recomputeScenes(createProject({
    props: [{
      prop_id: 'letter_1',
      name: 'letter',
      propClass: 'portable',
      kind: 'document',
      requiresFaceStateWhenPresent: false,
      visualContentKey: 'family letter',
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'A letter rests by the window.',
        props_in_scene: ['letter_1'],
        setting: 'home',
        scenePropOverrides: {
          letter_1: {
            location: 'window sill',
            locationAnchor: 'home_window_sill',
            holder: '',
          },
        },
      }),
      createScene({
        id: 'scene_2',
        text: 'The room stays quiet.',
        setting: 'home',
      }),
      createScene({
        id: 'scene_3',
        text: 'Ella reaches the pier.',
        setting: 'pier',
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.props.letter_1.locationAnchor, 'home_window_sill')
  assert.equal(scenes[1].render_state.props.letter_1.present, true)
  assert.equal(scenes[1].render_state.props.letter_1.locationAnchor, 'home_window_sill')
  assert.equal(findIssue(scenes[1], 'prop.portable.set_down_anchor_missing'), null)
  assert.equal(scenes[2].render_state.props.letter_1.present, false)
})

test('portable physical interaction without subject_id does not count as authoritative first acquire', () => {
  const [scene] = recomputeScenes(createProject({
    props: [{
      prop_id: 'basket_1',
      name: 'basket',
      propClass: 'portable',
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [createScene({
      id: 'scene_1',
      text: 'A basket shifts on the ground.',
      physical_interactions: [{
        subject_id: '',
        target_id: 'basket_1',
        contact_points: 'touching',
        spatial_vector: 'on the ground',
      }],
    })],
  }))

  assert.equal(scene.render_state.props.basket_1.present, false)
  assert.equal(scene.render_state.props.basket_1.eventsApplied.length, 0)
})

test('anchorless portable local visibility does not become same-boundary carry-forward canon', () => {
  const scenes = recomputeScenes(createProject({
    props: [{
      prop_id: 'photo_1',
      name: 'family photo',
      propClass: 'portable',
      kind: 'photo',
      requiresFaceStateWhenPresent: false,
      visualContentKey: 'family portrait',
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'A family photo lies on the desk.',
        props_in_scene: ['photo_1'],
        setting: 'home',
      }),
      createScene({
        id: 'scene_2',
        text: 'The room stays still.',
        setting: 'home',
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.props.photo_1.present, true)
  assert.equal(scenes[0].render_state.props.photo_1.enteredCanon, false)
  assert.equal(scenes[1].render_state.props.photo_1.present, false)
  assert.equal(findIssue(scenes[1], 'prop.portable.set_down_anchor_missing'), null)
})

test('VISIBLE_PENDING state is never used as a carry-forward source', () => {
  const scenes = recomputeScenes(createProject({
    props: [{
      prop_id: 'letter_1',
      name: 'letter',
      propClass: 'portable',
      kind: 'document',
      requiresFaceStateWhenPresent: false,
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'A letter rests by the window.',
        props_in_scene: ['letter_1'],
        setting: 'home',
      }),
      createScene({
        id: 'scene_2',
        text: 'The room remains still.',
        setting: 'home',
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.props.letter_1.continuityState, 'VISIBLE_PENDING')
  assert.equal(scenes[0].render_state.props.letter_1.enteredCanon, false)
  assert.equal(scenes[1].render_state.props.letter_1.continuityCarryForward, false)
  assert.equal(scenes[1].render_state.props.letter_1.present, false)
})

test('scene-local-only prop is marked as local visibility in the Step5 prompt package', () => {
  const project = createProject({
    props: [{
      prop_id: 'letter_1',
      name: 'letter',
      propClass: 'portable',
      kind: 'document',
      requiresFaceStateWhenPresent: false,
    }],
    scenes: [createScene({
      id: 'scene_1',
      text: 'A letter rests by the window.',
      props_in_scene: ['letter_1'],
      setting: 'home',
      timeOfDay: 'morning',
      visualPromptSeed: 'Quiet morning light by the home window.',
    })],
  })

  const [scene] = recomputeScenes(project)
  const renderPackage = buildSceneRenderPackage(scene, { ...project, scenes: [scene] })

  assert.match(renderPackage.basePrompt, /canon=scene_local_only/i)
  assert.match(renderPackage.basePrompt, /Scene-local visible only in this shot/i)
})

test('authoritative carried prop is marked separately from scene-local visibility in the Step5 prompt package', () => {
  const project = createProject({
    props: [{
      prop_id: 'letter_1',
      name: 'letter',
      propClass: 'portable',
      kind: 'document',
      requiresFaceStateWhenPresent: false,
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'A letter rests on the window sill.',
        props_in_scene: ['letter_1'],
        setting: 'home',
        timeOfDay: 'morning',
        visualPromptSeed: 'Quiet morning light by the home window.',
        scenePropOverrides: {
          letter_1: {
            location: 'window sill',
            locationAnchor: 'home_window_sill',
          },
        },
      }),
      createScene({
        id: 'scene_2',
        text: 'The same room remains still.',
        setting: 'home',
        timeOfDay: 'morning',
        visualPromptSeed: 'Quiet morning light by the home window.',
      }),
    ],
  })

  const scenes = recomputeScenes(project)
  const renderPackage = buildSceneRenderPackage(scenes[1], { ...project, scenes }, { previousScene: scenes[0] })

  assert.match(renderPackage.basePrompt, /carryForward=authoritative/i)
  assert.match(renderPackage.basePrompt, /Authoritative continuity carry-forward is active from prior canon state/i)
})

test('vehicle-like prop does not enter handheld portable continuity diagnostics', () => {
  const scenes = recomputeScenes(createProject({
    props: [{
      prop_id: 'bike_1',
      name: 'bicycle',
      asset_type: 'vehicle',
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'A bicycle is parked beside the road.',
        props_in_scene: ['bike_1'],
        setting: 'road',
        scenePropOverrides: {
          bike_1: {
            location: 'roadside',
            locationAnchor: 'roadside_parking',
          },
        },
      }),
      createScene({
        id: 'scene_2',
        text: 'The bicycle remains beside the road.',
        setting: 'road',
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.props.bike_1.propClass, 'vehicle')
  assert.equal(scenes[0].render_state.props.bike_1.enteredCanon, true)
  assert.deepEqual(
    scenes.flatMap((scene) => scene.validation.issues)
      .filter((issue) => issue.entityId === 'bike_1' && String(issue.code || '').startsWith('prop.portable.'))
      .map((issue) => issue.code),
    []
  )
})

test('legacy-style recompute preserves visible scene props while separating canon carry', () => {
  const scenes = recomputeScenes(createProject({
    schema_version: '1.8.1',
    props: [{
      prop_id: 'letter_1',
      name: 'letter',
      propClass: 'portable',
      kind: 'document',
      requiresFaceStateWhenPresent: false,
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'A letter rests by the window.',
        props_in_scene: ['letter_1'],
        setting: 'home',
        render_state: {
          props: {
            letter_1: {
              present: true,
              propClass: 'portable',
            },
          },
        },
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella leaves the room.',
        setting: 'pier',
        render_state: {
          props: {
            letter_1: {
              present: true,
              propClass: 'portable',
              continuityCarryForward: true,
            },
          },
        },
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.props.letter_1.present, true)
  assert.equal(scenes[0].render_state.props.letter_1.enteredCanon, false)
  assert.equal(scenes[0].render_state.props.letter_1.localVisibilityOnly, true)
  assert.equal(scenes[1].render_state.props.letter_1.present, false)
  assert.equal(scenes[1].render_state.props.letter_1.continuityCarryForward, false)
})

test('vehicle prop does not cross into a different boundary without a new anchor', () => {
  const scenes = recomputeScenes(createProject({
    props: [{
      prop_id: 'bike_1',
      name: 'bicycle',
      propClass: 'vehicle',
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'local_only',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'A bicycle rings past on the village road.',
        props_in_scene: ['bike_1'],
        setting: 'road',
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella catches her breath at the pier.',
        setting: 'pier',
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.props.bike_1.present, true)
  assert.equal(scenes[1].render_state.props.bike_1.present, false)
})

test('canonical physical interaction target_id can acquire a prop and carry it forward', () => {
  const scenes = recomputeScenes(createProject({
    characters: [{ id: 'char_1', name: 'Ella', variants: [] }],
    props: [{
      prop_id: 'basket_1',
      name: 'basket',
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: 'Ella lifts the basket.',
        characters: ['Ella'],
        physical_interactions: [{
          subject_id: 'Ella',
          target_id: 'basket_1',
          contact_points: 'holding',
          spatial_vector: 'waist level',
        }],
      }),
      createScene({
        id: 'scene_2',
        text: 'Ella keeps running.',
        characters: ['Ella'],
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.props.basket_1.present, true)
  assert.equal(scenes[0].render_state.props.basket_1.eventsApplied[0]?.evidenceSource, 'physical_interaction')
  assert.equal(scenes[1].render_state.props.basket_1.present, true)
  assert.equal(scenes[1].render_state.props.basket_1.continuityCarryForward, true)
})

test('ambiguous structured prop reference emits a warning and does not acquire either prop', () => {
  const [scene] = recomputeScenes(createProject({
    props: [
      {
        prop_id: 'flower_1',
        name: 'blue hydrangea',
        aliases: ['flower'],
        kind: 'generic',
        requiresFaceStateWhenPresent: false,
        carryForwardPolicy: {
          presence: 'carry_if_unbroken',
          holder: 'carry_if_unbroken',
          location: 'carry_if_unbroken',
          visibleFace: 'local_only',
          visualContent: 'persist_until_replaced',
          condition: 'carry_if_unbroken',
        },
      },
      {
        prop_id: 'flower_2',
        name: 'white lily',
        aliases: ['flower'],
        kind: 'generic',
        requiresFaceStateWhenPresent: false,
        carryForwardPolicy: {
          presence: 'carry_if_unbroken',
          holder: 'carry_if_unbroken',
          location: 'carry_if_unbroken',
          visibleFace: 'local_only',
          visualContent: 'persist_until_replaced',
          condition: 'carry_if_unbroken',
        },
      },
    ],
    scenes: [createScene({
      text: 'Ella grabs the flower.',
      physical_interactions: [{
        subject_id: 'Ella',
        target_id: 'flower',
        contact_points: 'holding',
        spatial_vector: 'close to chest',
      }],
    })],
  }))

  assert.equal(scene.render_state.props.flower_1.present, false)
  assert.equal(scene.render_state.props.flower_2.present, false)
  const issue = findIssue(scene, 'prop.reference.structured_ambiguous')
  assert.ok(issue)
  assert.equal(issue.severity, 'warning')
})

test('scene wardrobe cue warns when base styling and variant authority stay unresolved', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{
      id: 'char_1',
      name: 'Ella',
      styling_description_en: 'Soft brown hair and a gentle silhouette.',
      variants: [{
        variant_id: 'home_no_cardigan',
        description_en: 'At home she wears no cardigan, only a simple top.',
      }],
    }],
    scenes: [createScene({
      text: 'Ella puts on a cardigan before she runs outside.',
      characters: ['Ella'],
    })],
  }))

  const underspecified = findIssue(scene, 'character.base_style.wardrobe_underspecified')
  const conflict = findIssue(scene, 'character.variant.scene_conflict_possible')
  assert.ok(underspecified)
  assert.equal(underspecified.severity, 'warning')
  assert.ok(conflict)
  assert.equal(conflict.severity, 'warning')

  const rule = findRule(scene, 'rule.variant.activation')
  assert.ok(rule)
  assert.ok(rule.missingInputs.includes('character.variants[].activationEvidence'))
  assert.ok(rule.missingInputs.includes('scene.variant_assignments[characterId]'))
  assert.ok(rule.missingInputs.includes('character.base_styling_core_en'))
})

test('focus target on an absent prop emits a warning only', () => {
  const [scene] = recomputeScenes(createProject({
    props: [{
      prop_id: 'prop_1',
      name: 'compass',
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [createScene({
      text: 'The desk is empty.',
      camera_directive: {
        shot_size: 'close_up',
        camera_angle: 'eye_level',
        focus_target_id: 'prop_1',
        focus_target_type: 'prop',
      },
    })],
  }))

  const issue = findIssue(scene, 'focus_target.prop_not_present')
  assert.ok(issue)
  assert.equal(issue.severity, 'warning')

  const rule = findRule(scene, 'rule.gaze.constraint')
  assert.ok(rule)
  assert.equal(rule.status, 'warning')
})

test('camera directive without focus target becomes a non-evaluable gaze rule warning', () => {
  const [scene] = recomputeScenes(createProject({
    scenes: [createScene({
      text: 'Ella runs toward the pier.',
      camera_directive: {
        shot_size: 'medium_shot',
        camera_angle: 'eye_level',
      },
    })],
  }))

  const rule = findRule(scene, 'rule.gaze.constraint')
  assert.ok(rule)
  assert.equal(rule.evaluationState, 'non_evaluable')
  assert.ok(rule.missingInputs.includes('scene.camera_directive.focus_target_id'))
  assert.ok(rule.missingInputs.includes('scene.camera_directive.focus_target_type'))
  assert.equal(findIssue(scene, 'rule.gaze.constraint')?.severity, 'warning')
})

test('visual prompt seed fallback emits a warning only', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{ id: 'char_1', name: 'Anna', variants: [] }],
    scenes: [createScene({
      text: 'Anna waits by the window.',
      characters: ['Anna'],
      visualPromptSeed: 'Anna wears a red coat.',
    })],
  }))

  const issue = findIssue(scene, 'prompt.seed.fallback_used')
  assert.ok(issue)
  assert.equal(issue.severity, 'warning')
})

test('explicit current-scene wardrobe action survives prompt seed scrubbing', () => {
  const project = createProject({
    characters: [{
      id: 'char_ella',
      name: 'Ella',
      base_styling_core_en: 'Simple cream dress.',
    }],
    scenes: [createScene({
      text: 'Ella grabs the pink cardigan and quickly puts it on before leaving the room.',
      characters: ['Ella'],
      setting: 'Quiet Room',
      timeOfDay: 'morning',
      shotRefinement: 'medium shot',
      visualPromptSeed: 'Ella grabs the pink cardigan and quickly puts it on over her cream dress before heading out. Morning light fills the quiet room.',
    })],
  })

  const [scene] = recomputeScenes(project)
  assert.match(scene.visualPromptSeed, /cardigan/i)
  assert.equal(findIssue(scene, 'prompt.appearance.parity_mismatch'), null)
})

test('continuity-only wardrobe wording is scrubbed from prompt seed and kept internal', () => {
  const project = createProject({
    characters: [{
      id: 'char_ella',
      name: 'Ella',
      base_styling_core_en: 'Simple cream dress.',
    }],
    scenes: [createScene({
      text: 'Ella hurries outside toward the dock.',
      characters: ['Ella'],
      setting: 'Village Path',
      timeOfDay: 'morning',
      shotRefinement: 'tracking shot',
      visualPromptSeed: 'Ella, wearing a soft pink cardigan over her cream dress, hurries outside toward the dock. The morning air feels cold.',
    })],
  })

  const [scene] = recomputeScenes(project)
  const issue = findIssue(scene, 'prompt.appearance.parity_mismatch')
  assert.ok(issue)
  assert.doesNotMatch(scene.visualPromptSeed, /cardigan/i)

  const diagnosticPackage = buildSceneDiagnosticPackage(scene)
  assert.equal(diagnosticPackage.warnings.some((entry) => entry.code === 'prompt.appearance.parity_mismatch'), false)
  assert.ok(diagnosticPackage.internalDiagnostics.some((entry) => entry.code === 'prompt.appearance.parity_mismatch'))

  const renderPackage = buildSceneRenderPackage(scene, createProject({ characters: project.characters, scenes: [scene] }))
  assert.doesNotMatch(renderPackage.basePrompt, /cardigan/i)
})

test('default outfit state becomes the authoritative baseline before variants', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{
      id: 'char_ella',
      name: 'Ella',
      base_styling_core_en: 'Shoulder-length soft waves and a simple cream dress.',
      default_outfit_state_en: 'A simple cream dress worn with a light pink cardigan as her recurring default outfit state.',
      variants: [],
    }],
    scenes: [createScene({
      text: 'Ella waits by the doorway.',
      characters: ['Ella'],
      setting: 'Quiet Room',
      timeOfDay: 'morning',
      visualPromptSeed: 'Ella waits by the doorway in the quiet room.',
    })],
  }))

  const state = scene.render_state.characters.char_ella
  assert.match(state.baseAppearanceInit, /cardigan/i)
  assert.match(state.resolvedAppearanceState, /cardigan/i)
  assert.equal(state.activeVariantId, null)
  assert.equal(state.variantResolverReason, 'base')
})

test('historical prompt snapshot can go stale without overriding the current authoritative prompt', () => {
  const project = createProject({
    characters: [{
      id: 'char_ella',
      name: 'Ella',
      base_styling_core_en: 'Simple cream dress.',
      variants: [],
    }],
    scenes: [createScene({
      id: 'scene_snapshot',
      text: 'Ella waits at the dock.',
      characters: ['Ella'],
      setting: 'Dock',
      timeOfDay: 'morning',
      visualPromptSeed: 'Ella waits at the dock in a simple cream dress.',
      prompt: 'Scene Description: Ella wears a pink cardigan while waiting at the dock.',
      generatedImage: 'data:image/png;base64,AAAA',
      historicalPromptSnapshot: {
        prompt: 'Scene Description: Ella wears a pink cardigan while waiting at the dock.',
        authoritySignature: 'legacy_signature',
        promptSource: 'current_authority',
        imageMode: 'full',
      },
    })],
  })

  const [scene] = recomputeScenes(project)
  const issue = findIssue(scene, 'scene.persistence.snapshot_stale')
  assert.ok(issue)

  const diagnosticPackage = buildSceneDiagnosticPackage(scene)
  assert.equal(diagnosticPackage.warnings.some((entry) => entry.code === 'scene.persistence.snapshot_stale'), false)
  assert.ok(diagnosticPackage.internalDiagnostics.some((entry) => entry.code === 'scene.persistence.snapshot_stale'))

  const renderPackage = buildSceneRenderPackage(scene, createProject({ characters: project.characters, scenes: [scene] }))
  assert.ok(renderPackage.historicalPromptSnapshot)
  assert.match(renderPackage.historicalPromptSnapshot.prompt, /cardigan/i)
  assert.doesNotMatch(renderPackage.apiPrompt, /cardigan/i)
})

test('legacy stored prompt/image snapshot stays internal when authority signature is missing', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{
      id: 'char_ella',
      name: 'Ella',
      base_styling_core_en: 'Simple cream dress.',
      variants: [],
    }],
    scenes: [createScene({
      id: 'scene_legacy_snapshot',
      text: 'Ella waits at the dock.',
      characters: ['Ella'],
      setting: 'Dock',
      timeOfDay: 'morning',
      visualPromptSeed: 'Ella waits at the dock in a simple cream dress.',
      prompt: 'Scene Description: Ella wears a pink cardigan while waiting at the dock.',
      generatedImage: 'data:image/png;base64,AAAA',
    })],
  }))

  const issue = findIssue(scene, 'scene.persistence.snapshot_untracked')
  assert.ok(issue)

  const diagnosticPackage = buildSceneDiagnosticPackage(scene)
  assert.equal(diagnosticPackage.warnings.some((entry) => entry.code === 'scene.persistence.snapshot_untracked'), false)
  assert.ok(diagnosticPackage.internalDiagnostics.some((entry) => entry.code === 'scene.persistence.snapshot_untracked'))
})

test('sister coat scene wording is classified as wardrobe authority mismatch without creating coat drift state', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{
      id: 'char_sister',
      name: 'Sella',
      base_styling_core_en: 'An elegant, long-sleeved midi-length dress in deep forest green.',
      removable_layers: [{
        layer_id: 'coat_layer',
        description_en: 'A long dark navy wool coat.',
        category: 'outerwear',
        evidenceScenes: ['scene_boat'],
      }],
      variants: [],
    }],
    scenes: [createScene({
      id: 'scene_boat',
      text: 'A woman in a coat stands on the boat.',
      wardrobeContinuity: 'Her sister remains in her coat on the boat.',
      characters: ['Sella'],
      setting: 'Dock',
      timeOfDay: 'morning',
      visualPromptSeed: 'A small boat approaches the dock.',
      prompt: 'Scene Description: A woman in a coat stands on the boat.',
    })],
  }))

  const issue = findIssue(scene, 'character.wardrobe.authority_mismatch')
  assert.ok(issue)
  assert.equal(scene.render_state.characters.char_sister.activeVariantId, null)
  assert.doesNotMatch(scene.render_state.characters.char_sister.resolvedAppearanceState, /coat/i)

  const diagnosticPackage = buildSceneDiagnosticPackage(scene)
  assert.equal(diagnosticPackage.warnings.some((entry) => entry.code === 'character.wardrobe.authority_mismatch'), false)
  assert.ok(diagnosticPackage.internalDiagnostics.some((entry) => entry.code === 'character.wardrobe.authority_mismatch'))
})

test('clean Korean scene text does not trigger encoding validation', () => {
  const [scene] = recomputeScenes(createProject({
    scenes: [createScene({
      text: '엘라는 창가에서 조용히 기다린다.',
    })],
  }))

  assert.equal(findIssue(scene, 'scene.text.encoding_suspect'), null)
})

test('encoding-suspect scene text emits a warning and does not create prop entry suggestions', () => {
  const [scene] = recomputeScenes(createProject({
    props: [{
      prop_id: 'hydrangea_1',
      name: 'blue hydrangea',
      aliases: ['수국'],
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [createScene({
      text: '\uFFFD\uFFFD hydrangea text',
    })],
  }))

  assert.equal(scene.render_state.props.hydrangea_1.present, false)
  assert.ok(findIssue(scene, 'scene.text.encoding_suspect'))
  assert.equal(findIssue(scene, 'prop.entry.explicit_assignment_missing'), null)
})

test('hydrangea persists after a single explicit entry even when later scenes rely on timeline only', () => {
  const scenes = recomputeScenes(createProject({
    characters: [{ id: 'char_1', name: 'Ella', variants: [] }],
    props: [{
      prop_id: 'hydrangea_1',
      name: 'blue hydrangea',
      aliases: ['수국'],
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: '엘라는 꽃집에서 수국을 품에 안는다.',
        characters: ['Ella'],
        props_in_scene: ['hydrangea_1'],
        physical_interactions: [{
          subject_id: 'Ella',
          target_id: 'hydrangea_1',
          contact_points: 'holding in both hands',
          spatial_vector: 'close to chest',
        }],
      }),
      createScene({
        id: 'scene_2',
        text: '엘라는 선착장을 향해 달린다.',
        characters: ['Ella'],
      }),
      createScene({
        id: 'scene_3',
        text: '엘라는 숨을 고르며 멈춰 선다.',
        characters: ['Ella'],
      }),
    ],
  }))

  assert.equal(scenes[0].render_state.props.hydrangea_1.present, true)
  assert.equal(scenes[1].render_state.props.hydrangea_1.present, true)
  assert.equal(scenes[1].render_state.props.hydrangea_1.holder, 'Ella')
  assert.equal(scenes[2].render_state.props.hydrangea_1.present, true)
  assert.equal(scenes[2].render_state.props.hydrangea_1.continuityCarryForward, true)
})

test('vehicle staging relation anchors attach a character to the boat deck statefully', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{ id: 'char_sister', name: 'Sella', variants: [] }],
    props: [{
      prop_id: 'boat_1',
      name: 'small boat',
      propClass: 'vehicle',
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [createScene({
      id: 'scene_boat',
      text: 'The boat approaches.',
      characters: ['Sella'],
      props_in_scene: ['boat_1'],
      scenePropOverrides: {
        boat_1: {
          locationAnchor: 'pier_docking_edge',
        },
      },
      relation_anchors: [{
        subject_id: 'char_sister',
        relation: 'located_on',
        target_id: 'boat_1',
        target_type: 'vehicle',
        anchor: 'boat_deck',
      }],
    })],
  }))

  const sister = scene.render_state.characters.char_sister
  assert.equal(sister.stagingRelation, 'located_on')
  assert.equal(sister.stagingTargetId, 'boat_1')
  assert.equal(sister.stagingTargetType, 'vehicle')
  assert.equal(sister.stagingAnchor, 'boat_deck')
  assert.equal(findIssue(scene, 'relation.staging.missing'), null)
  assert.equal(findRule(scene, 'rule.staging.anchor').status, 'pass')
})

test('vehicle scene without character staging anchors emits a staging warning', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{ id: 'char_sister', name: 'Sella', variants: [] }],
    props: [{
      prop_id: 'boat_1',
      name: 'small boat',
      propClass: 'vehicle',
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [createScene({
      id: 'scene_boat',
      text: 'The boat approaches.',
      characters: ['Sella'],
      props_in_scene: ['boat_1'],
    })],
  }))

  const issue = findIssue(scene, 'relation.staging.missing')
  assert.ok(issue)
  const rule = findRule(scene, 'rule.staging.anchor')
  assert.ok(rule)
  assert.equal(rule.status, 'warning')
  assert.equal(rule.evaluationState, 'non_evaluable')
})

test('gaze and movement relations require a focus target when the shot target is continuity-critical', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [
      { id: 'char_ella', name: 'Ella', variants: [] },
      { id: 'char_sister', name: 'Sella', variants: [] },
    ],
    scenes: [createScene({
      id: 'scene_run',
      text: 'Ella runs toward Sella.',
      characters: ['Ella', 'Sella'],
      relation_anchors: [
        {
          subject_id: 'char_ella',
          relation: 'moves_toward',
          target_id: 'char_sister',
          target_type: 'character',
          anchor: 'pier_to_reunion',
        },
        {
          subject_id: 'char_ella',
          relation: 'looks_at',
          target_id: 'char_sister',
          target_type: 'character',
          anchor: 'pier_to_reunion',
        },
      ],
    })],
  }))

  const issue = findIssue(scene, 'focus_target.missing_for_relation')
  assert.ok(issue)
  const rule = findRule(scene, 'rule.gaze.constraint')
  assert.ok(rule)
  assert.equal(rule.status, 'warning')
  assert.equal(rule.evaluationState, 'non_evaluable')
})

test('focus target stays consistent with authored movement and gaze relation anchors', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [
      { id: 'char_ella', name: 'Ella', variants: [] },
      { id: 'char_sister', name: 'Sella', variants: [] },
    ],
    scenes: [createScene({
      id: 'scene_run',
      text: 'Ella runs toward Sella.',
      characters: ['Ella', 'Sella'],
      camera_directive: {
        focus_target_id: 'char_sister',
        focus_target_type: 'character',
      },
      relation_anchors: [
        {
          subject_id: 'char_ella',
          relation: 'moves_toward',
          target_id: 'char_sister',
          target_type: 'character',
          anchor: 'pier_to_reunion',
        },
        {
          subject_id: 'char_ella',
          relation: 'looks_at',
          target_id: 'char_sister',
          target_type: 'character',
          anchor: 'pier_to_reunion',
        },
      ],
    })],
  }))

  const ella = scene.render_state.characters.char_ella
  assert.equal(ella.gazeTargetId, 'char_sister')
  assert.equal(ella.movementTargetId, 'char_sister')
  assert.equal(findIssue(scene, 'focus_target.missing_for_relation'), null)
  assert.equal(findIssue(scene, 'focus_target.inconsistent_with_relation'), null)
  assert.equal(findRule(scene, 'rule.gaze.constraint').status, 'pass')
})

test('scene render package includes structured on-deck staging from relation anchors', () => {
  const [scene] = recomputeScenes(createProject({
    characters: [{ id: 'char_sister', name: 'Sella', variants: [] }],
    props: [{
      prop_id: 'boat_1',
      name: 'small boat',
      propClass: 'vehicle',
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [createScene({
      id: 'scene_boat',
      text: 'The boat approaches.',
      characters: ['Sella'],
      props_in_scene: ['boat_1'],
      scenePropOverrides: {
        boat_1: {
          location: 'docked by the pier',
          locationAnchor: 'pier_docking_edge',
        },
      },
      relation_anchors: [{
        subject_id: 'char_sister',
        relation: 'located_on',
        target_id: 'boat_1',
        target_type: 'vehicle',
        anchor: 'boat_deck',
      }],
      camera_directive: {
        focus_target_id: 'char_sister',
        focus_target_type: 'character',
      },
    })],
  }))

  const renderPackage = buildSceneRenderPackage(scene, createProject({
    characters: [{ id: 'char_sister', name: 'Sella', variants: [] }],
    props: [{
      prop_id: 'boat_1',
      name: 'small boat',
      propClass: 'vehicle',
      kind: 'generic',
    }],
    scenes: [scene],
  }))

  assert.match(renderPackage.basePrompt, /\[RELATION STAGING\]/)
  assert.match(renderPackage.basePrompt, /Sella: staging=located_on -> small boat \[vehicle\] via anchor=boat_deck\./)
  assert.match(renderPackage.basePrompt, /camera focus target: Sella \[character\]\./)
  assert.equal(renderPackage.propBlocks.relationStagingBlock?.includes('boat_deck'), true)
})

test('scene render package includes gaze and movement targets from character relation state', () => {
  const project = createProject({
    characters: [
      { id: 'char_ella', name: 'Ella', variants: [] },
      { id: 'char_sister', name: 'Sella', variants: [] },
    ],
    scenes: [createScene({
      id: 'scene_run',
      text: 'Ella runs toward Sella.',
      characters: ['Ella', 'Sella'],
      relation_anchors: [
        {
          subject_id: 'char_ella',
          relation: 'located_at',
          target_id: 'pier_edge',
          target_type: 'location',
          anchor: 'pier_edge',
        },
        {
          subject_id: 'char_ella',
          relation: 'moves_toward',
          target_id: 'char_sister',
          target_type: 'character',
          anchor: 'pier_to_boat_run',
        },
        {
          subject_id: 'char_ella',
          relation: 'looks_at',
          target_id: 'char_sister',
          target_type: 'character',
          anchor: 'pier_to_boat_run',
        },
      ],
      camera_directive: {
        focus_target_id: 'char_sister',
        focus_target_type: 'character',
      },
    })],
  })

  const [scene] = recomputeScenes(project)
  const renderPackage = buildSceneRenderPackage(scene, { ...project, scenes: [scene] })

  assert.match(renderPackage.basePrompt, /Ella: staging=located_at -> pier_edge \[location\] via anchor=pier_edge\./)
  assert.match(renderPackage.basePrompt, /Ella: gaze locked on Sella \[character\]\./)
  assert.match(renderPackage.basePrompt, /Ella: movement vector directed toward Sella \[character\]\./)
})

test('shared sceneGroupId suppresses unclear carry-forward warning across a continuous boundary shift', () => {
  const scenes = recomputeScenes(createProject({
    props: [{
      prop_id: 'hydrangea_1',
      name: 'blue hydrangea',
      propClass: 'portable',
      kind: 'generic',
      requiresFaceStateWhenPresent: false,
      carryForwardPolicy: {
        presence: 'carry_if_unbroken',
        holder: 'carry_if_unbroken',
        location: 'carry_if_unbroken',
        visibleFace: 'local_only',
        visualContent: 'persist_until_replaced',
        condition: 'carry_if_unbroken',
      },
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        setting: 'flower shop',
        sceneGroupId: 'reunion_approach',
        props_in_scene: ['hydrangea_1'],
        physical_interactions: [{
          subject_id: 'Ella',
          target_id: 'hydrangea_1',
          contact_points: 'holding in both hands',
          spatial_vector: 'close to chest',
        }],
      }),
      createScene({
        id: 'scene_2',
        setting: 'pier',
        sceneGroupId: 'reunion_approach',
      }),
    ],
  }))

  assert.equal(findIssue(scenes[1], 'continuity.break.unclear'), null)
})

test('contained photo inherits presence from its letter container and suppresses standalone entry warning', () => {
  const [scene] = recomputeScenes(createProject({
    props: [
      {
        prop_id: 'letter_1',
        name: 'letter',
        propClass: 'portable',
        kind: 'document',
        requiresFaceStateWhenPresent: false,
        carryForwardPolicy: {
          presence: 'carry_if_unbroken',
          holder: 'carry_if_unbroken',
          location: 'carry_if_unbroken',
          visibleFace: 'local_only',
          visualContent: 'persist_until_replaced',
          condition: 'carry_if_unbroken',
        },
      },
      {
        prop_id: 'photo_1',
        name: 'photo',
        propClass: 'portable',
        kind: 'photo',
        requiresFaceStateWhenPresent: false,
        visualContentKey: 'two sisters portrait',
        carryForwardPolicy: {
          presence: 'carry_if_unbroken',
          holder: 'carry_if_unbroken',
          location: 'carry_if_unbroken',
          visibleFace: 'local_only',
          visualContent: 'persist_until_replaced',
          condition: 'carry_if_unbroken',
        },
      },
    ],
    scenes: [createScene({
      id: 'scene_letter',
      text: 'A letter rests on the table with a photo tucked inside.',
      props_in_scene: ['letter_1'],
      scenePropOverrides: {
        letter_1: {
          location: 'tabletop',
          locationAnchor: 'desk_surface',
        },
      },
      containment_anchors: [{
        container_id: 'letter_1',
        contained_id: 'photo_1',
        contained_type: 'prop',
        visibility: 'hidden',
        anchor: 'inside_letter_fold',
      }],
    })],
  }))

  assert.equal(scene.render_state.props.photo_1.present, true)
  assert.equal(scene.render_state.props.photo_1.containerId, 'letter_1')
  assert.equal(findIssue(scene, 'prop.entry.explicit_assignment_missing'), null)
})

test('scene render package includes containment graph and avoids staging contained photo as loose prop', () => {
  const project = createProject({
    props: [
      {
        prop_id: 'letter_1',
        name: 'letter',
        propClass: 'portable',
        kind: 'document',
        requiresFaceStateWhenPresent: false,
      },
      {
        prop_id: 'photo_1',
        name: 'photo',
        propClass: 'portable',
        kind: 'photo',
        requiresFaceStateWhenPresent: false,
        visualContentKey: 'two sisters portrait',
      },
    ],
    scenes: [createScene({
      id: 'scene_letter',
      props_in_scene: ['letter_1'],
      scenePropOverrides: {
        letter_1: {
          location: 'tabletop',
          locationAnchor: 'desk_surface',
        },
      },
      containment_anchors: [{
        container_id: 'letter_1',
        contained_id: 'photo_1',
        contained_type: 'prop',
        visibility: 'hidden',
        anchor: 'inside_letter_fold',
      }],
    })],
  })

  const [scene] = recomputeScenes(project)
  const renderPackage = buildSceneRenderPackage(scene, { ...project, scenes: [scene] })

  assert.match(renderPackage.basePrompt, /\[CONTAINMENT GRAPH\]/)
  assert.match(renderPackage.basePrompt, /letter contains photo via anchor=inside_letter_fold/i)
  assert.doesNotMatch(renderPackage.basePrompt, /- photo: Physical photo carrier object\./i)
})

test('parser ingress strips label tokens from canonical cast and background fields', () => {
  const parsed = parseSceneContextBlocks(`
===SCENE_CONTEXT===
ID: scene_test
CHARACTERS: Ella
SETTING_NAME: Ella's Room
WEATHER_CONDITION: none
SPATIAL_GROUP_ID: room_seq
SPATIAL_ROLE: interior
FOCUS_CHARACTERS: Ella
SUPPORTING_CHARACTERS: OFFSCREEN_CHARACTERS:
OFFSCREEN_CHARACTERS: BACKGROUND_PRESENCE: none
BACKGROUND_PRESENCE: BACKGROUND_PRESENCE: none
TIME_OF_DAY: dawn
[SUMMARY]
summary
[/SUMMARY]
[SPATIAL_CONTINUITY]
continuity
[/SPATIAL_CONTINUITY]
[WARDROBE_CONTINUITY]
wardrobe
[/WARDROBE_CONTINUITY]
[SHOT_REFINEMENT]
shot
[/SHOT_REFINEMENT]
[VISUAL_PROMPT_SEED]
Detailed cinematic seed that is long enough to pass.
[/VISUAL_PROMPT_SEED]
`)

  const scene = parsed.scenes[0]
  assert.deepEqual(scene.focus_characters, ['Ella'])
  assert.deepEqual(scene.supporting_characters, [])
  assert.deepEqual(scene.offscreen_characters, [])
  assert.equal(scene.background_presence, 'none')
})

test('parser ingress preserves raw debug payload while canonical values stay clean', () => {
  const parsed = parseSceneContextBlocks(`
===SCENE_CONTEXT===
ID: scene_test
CHARACTERS: Ella
SETTING_NAME: Ella's Room
WEATHER_CONDITION: none
SPATIAL_GROUP_ID: room_seq
SPATIAL_ROLE: interior
FOCUS_CHARACTERS: Ella
SUPPORTING_CHARACTERS: OFFSCREEN_CHARACTERS:
OFFSCREEN_CHARACTERS: BACKGROUND_PRESENCE: none
BACKGROUND_PRESENCE: BACKGROUND_PRESENCE: none
TIME_OF_DAY: dawn
[SUMMARY]
summary
[/SUMMARY]
[SPATIAL_CONTINUITY]
continuity
[/SPATIAL_CONTINUITY]
[WARDROBE_CONTINUITY]
wardrobe
[/WARDROBE_CONTINUITY]
[SHOT_REFINEMENT]
shot
[/SHOT_REFINEMENT]
[VISUAL_PROMPT_SEED]
Detailed cinematic seed that is long enough to pass.
[/VISUAL_PROMPT_SEED]
`)

  const scene = parsed.scenes[0]
  assert.equal(scene.debug_raw_parser_fields.fields.supporting_characters, 'OFFSCREEN_CHARACTERS:')
  assert.equal(scene.debug_raw_parser_fields.fields.offscreen_characters, 'BACKGROUND_PRESENCE: none')
  assert.equal(scene.debug_raw_parser_fields.fields.background_presence, 'BACKGROUND_PRESENCE: none')
  assert.ok(scene.debug_raw_parser_fields.pollutedFields.includes('supportingCharacters'))
  assert.ok(scene.debug_raw_parser_fields.pollutedFields.includes('offscreenCharacters'))
  assert.ok(scene.debug_raw_parser_fields.pollutedFields.includes('backgroundPresence'))
  assert.deepEqual(scene.supporting_characters, [])
  assert.deepEqual(scene.offscreen_characters, [])
  assert.equal(scene.background_presence, 'none')
})

test('parser preserves field presence when sections arrive out of order or remain blank', () => {
  const parsed = parseSceneContextBlocks(`
===SCENE_CONTEXT===
ID: scene_test
TIME_OF_DAY:
[SHOT_REFINEMENT]
[/SHOT_REFINEMENT]
BACKGROUND_PRESENCE:
SETTING_NAME: Harbor
CHARACTERS: Ella
[SUMMARY]
summary
[/SUMMARY]
[VISUAL_PROMPT_SEED]
Seed text that is long enough to keep.
[/VISUAL_PROMPT_SEED]
`)

  const scene = parsed.scenes[0]
  assert.equal(scene.debug_raw_parser_fields.presence.time_of_day, true)
  assert.equal(scene.debug_raw_parser_fields.presence.shot_refinement, true)
  assert.equal(scene.debug_raw_parser_fields.presence.background_presence, true)
  assert.equal(scene.debug_raw_parser_fields.presence.setting_name, true)
  assert.equal(scene.debug_raw_parser_fields.presence.supporting_characters, false)
})

test('merge preserves same-scene cast hints when refresh payload omits or empties the array section', () => {
  const refreshedOmitted = {
    debug_raw_parser_fields: {
      presence: {
        supporting_characters: false,
      },
    },
  }
  const refreshedEmpty = {
    supporting_characters: [],
    debug_raw_parser_fields: {
      presence: {
        supporting_characters: true,
      },
    },
  }

  assert.deepEqual(
    mergeSceneContextArrayField(['Aunt May'], refreshedOmitted, 'supporting_characters'),
    ['Aunt May']
  )
  assert.deepEqual(
    mergeSceneContextArrayField(['Aunt May'], refreshedEmpty, 'supporting_characters'),
    ['Aunt May']
  )
})

test('refresh prompt requires soft context fields even when scene text is sparse and cues are implicit', () => {
  const prompt = buildFinalSceneContextPrompt(createProject({
    characters: [{ name: 'Ella', description: 'Young woman.' }],
    scenes: [
      createScene({
        id: 'scene_1',
        text: '엘라는 잠시 멈춘다.',
        characters: ['Ella'],
        setting: "Ella's Room",
      }),
      createScene({
        id: 'scene_2',
        text: '그녀는 문 쪽을 바라본다.',
        characters: ['Ella'],
        setting: 'Riverside Dock',
      }),
      createScene({
        id: 'scene_3',
        text: '멀리서 배가 다가온다.',
        characters: ['Ella'],
        setting: 'Riverside Dock',
      }),
    ],
  }), [
    createScene({ id: 'scene_1', text: '엘라는 잠시 멈춘다.', characters: ['Ella'], setting: "Ella's Room" }),
    createScene({ id: 'scene_2', text: '그녀는 문 쪽을 바라본다.', characters: ['Ella'], setting: 'Riverside Dock' }),
    createScene({ id: 'scene_3', text: '멀리서 배가 다가온다.', characters: ['Ella'], setting: 'Riverside Dock' }),
  ])

  assert.match(prompt, /WEATHER_CONDITION: none\|clear\|cloudy\|overcast\|rain\|storm\|snow\|fog/)
  assert.match(prompt, /BACKGROUND_PRESENCE: none\|anonymous_sparse\|occupied_room\|anonymous_group\|crowd/)
  assert.match(prompt, /TIME_OF_DAY: dawn\|morning\|day\|afternoon\|evening\|night/)
  assert.match(prompt, /\[SHOT_REFINEMENT\]/)
  assert.match(prompt, /scene_1/)
  assert.match(prompt, /scene_2/)
  assert.match(prompt, /scene_3/)
})

test('soft-context contract requires time, background, and shot generation even without explicit cues', () => {
  const sparseScene = createScene({
    id: 'scene_sparse',
    text: '엘라는 창가에 멈춰 선다.',
    setting: "Ella's Room",
  })

  const timeExpectation = evaluateSoftSceneContextExpectation('timeOfDay', sparseScene, null)
  const backgroundExpectation = evaluateSoftSceneContextExpectation('backgroundPresence', sparseScene, null)
  const shotExpectation = evaluateSoftSceneContextExpectation('shotRefinement', sparseScene, null)

  assert.equal(timeExpectation.shouldAutoGenerate, true)
  assert.equal(timeExpectation.omissionAcceptable, false)
  assert.equal(backgroundExpectation.shouldAutoGenerate, true)
  assert.equal(backgroundExpectation.omissionAcceptable, false)
  assert.equal(shotExpectation.shouldAutoGenerate, true)
  assert.equal(shotExpectation.omissionAcceptable, false)
})

test('soft-context contract distinguishes weather generation from acceptable omission when cues are absent', () => {
  const interiorScene = createScene({
    id: 'scene_interior',
    text: '엘라는 편지를 내려다본다.',
    setting: "Ella's Room",
    spatialRole: 'interior',
    sceneGroupId: 'home_seq',
  })
  const dockScene = createScene({
    id: 'scene_dock',
    text: '선착장 끝에서 엘라가 숨을 고른다.',
    setting: 'Riverside Dock',
    spatialRole: 'exterior',
    sceneGroupId: 'pier_seq',
  })
  const previousExterior = createScene({
    id: 'scene_prev',
    text: '잔잔한 강가에 안개가 남아 있다.',
    setting: 'Riverside Dock',
    spatialRole: 'exterior',
    sceneGroupId: 'pier_seq',
    weatherCondition: 'fog',
  })

  const interiorExpectation = evaluateSoftSceneContextExpectation('weatherCondition', interiorScene, null)
  const dockExpectation = evaluateSoftSceneContextExpectation('weatherCondition', dockScene, previousExterior)

  assert.equal(interiorExpectation.shouldAutoGenerate, false)
  assert.equal(interiorExpectation.omissionAcceptable, true)
  assert.equal(dockExpectation.shouldAutoGenerate, true)
  assert.equal(dockExpectation.omissionAcceptable, false)
})

test('field absent with no preserved value stays missing and is not fabricated', () => {
  const trace = traceSceneContextStringFieldMerge('', {
    debug_raw_parser_fields: {
      presence: {
        time_of_day: false,
      },
    },
  }, 'time_of_day')

  assert.equal(trace.decision, 'leave-missing')
  assert.equal(trace.resolvedValue, '')
  assert.equal(trace.preservedValueExists, false)
})

test('field present but weak value does not wipe authoritative metadata', () => {
  const trace = traceSceneContextStringFieldMerge('morning', {
    time_of_day: '',
    debug_raw_parser_fields: {
      presence: {
        time_of_day: true,
      },
    },
  }, 'time_of_day')

  assert.equal(trace.weakOrEmpty, true)
  assert.equal(trace.decision, 'preserve')
  assert.equal(trace.resolvedValue, 'morning')
})

test('field present and valid overwrites authoritative metadata', () => {
  const trace = traceSceneContextStringFieldMerge('dawn', {
    time_of_day: 'morning',
    debug_raw_parser_fields: {
      presence: {
        time_of_day: true,
      },
    },
  }, 'time_of_day')

  assert.equal(trace.decision, 'overwrite')
  assert.equal(trace.resolvedValue, 'morning')
})

test('merge preserves same-scene soft metadata on empty-but-present refresh payload and accepts valid refreshed values', () => {
  const refreshedMixed = {
    time_of_day: '',
    shot_refinement: 'A tight over-the-shoulder shot.',
    background_presence: '',
    debug_raw_parser_fields: {
      presence: {
        time_of_day: true,
        shot_refinement: true,
        background_presence: true,
      },
    },
  }

  assert.equal(
    mergeSceneContextStringField('dawn', refreshedMixed, 'time_of_day'),
    'dawn'
  )
  assert.equal(
    mergeSceneContextStringField('Two distant townsfolk.', refreshedMixed, 'background_presence'),
    'Two distant townsfolk.'
  )
  assert.equal(
    mergeSceneContextStringField('A quiet wide shot.', refreshedMixed, 'shot_refinement'),
    'A tight over-the-shoulder shot.'
  )
})

test('mixed valid and invalid refresh fields preserve field-level precedence independently', () => {
  const refreshedMixed = {
    time_of_day: '',
    background_presence: 'anonymous_sparse',
    shot_refinement: '',
    debug_raw_parser_fields: {
      presence: {
        time_of_day: true,
        background_presence: true,
        shot_refinement: true,
      },
    },
  }

  const timeTrace = traceSceneContextStringFieldMerge('morning', refreshedMixed, 'time_of_day')
  const backgroundTrace = traceSceneContextStringFieldMerge('', refreshedMixed, 'background_presence')
  const shotTrace = traceSceneContextStringFieldMerge('A reaction close-up.', refreshedMixed, 'shot_refinement')

  assert.equal(timeTrace.decision, 'preserve')
  assert.equal(backgroundTrace.decision, 'overwrite')
  assert.equal(backgroundTrace.resolvedValue, 'anonymous_sparse')
  assert.equal(shotTrace.decision, 'preserve')
})

test('affected-scene style missing fields remain missing when no preserved value exists', () => {
  const timeTrace = traceSceneContextStringFieldMerge('', {
    debug_raw_parser_fields: {
      presence: {
        time_of_day: false,
      },
    },
  }, 'time_of_day')
  const backgroundTrace = traceSceneContextStringFieldMerge('', {
    debug_raw_parser_fields: {
      presence: {
        background_presence: false,
      },
    },
  }, 'background_presence')
  const shotTrace = traceSceneContextStringFieldMerge('', {
    debug_raw_parser_fields: {
      presence: {
        shot_refinement: false,
      },
    },
  }, 'shot_refinement')

  assert.equal(timeTrace.decision, 'leave-missing')
  assert.equal(backgroundTrace.decision, 'leave-missing')
  assert.equal(shotTrace.decision, 'leave-missing')
})

test('tail scenes omitted from raw model response surface truncation and tail-dropout diagnostics', () => {
  const requestTrace = buildRefreshRequestTrace(
    'scene_1 scene_2 scene_3',
    [{ id: 'scene_1' }, { id: 'scene_2' }, { id: 'scene_3' }],
    8192
  )
  const rawTrace = analyzeRawSceneContextResponse(`
===SCENE_CONTEXT===
ID: scene_1
TIME_OF_DAY: dawn
[VISUAL_PROMPT_SEED]
seed
[/VISUAL_PROMPT_SEED]
===SCENE_CONTEXT===
ID: scene_2
TIME_OF_DAY: morning
`, requestTrace.targetSceneIds)
  const parsedTrace = buildParsedSceneTrace({
    scenes: [{ id: 'scene_1' }, { id: 'scene_2' }],
  }, requestTrace.targetSceneIds)
  const cause = classifyRefreshRootCause({
    requestTrace,
    rawTrace,
    parsedTrace,
    persistenceTrace: [
      { sceneId: 'scene_1', storedRawTrace: true, parsedScenePresent: true },
      { sceneId: 'scene_2', storedRawTrace: true, parsedScenePresent: true },
      { sceneId: 'scene_3', storedRawTrace: false, parsedScenePresent: false },
    ],
  })

  assert.equal(rawTrace.targetTraces.find((entry) => entry.sceneId === 'scene_3')?.rawBlockDetected, false)
  assert.equal(rawTrace.looksTruncated, true)
  assert.equal(rawTrace.suspectedTailSceneDropout, true)
  assert.equal(cause.modelOutputTruncationOrEarlyStop, true)
  assert.equal(cause.batchSizeOrOrderingTailDropout, true)
})

test('raw response containing a target scene still reports persistence omission when raw trace is not stored', () => {
  const requestTrace = buildRefreshRequestTrace(
    'scene_1',
    [{ id: 'scene_1' }],
    8192
  )
  const rawTrace = analyzeRawSceneContextResponse(`
===SCENE_CONTEXT===
ID: scene_1
TIME_OF_DAY: dawn
[VISUAL_PROMPT_SEED]
seed
[/VISUAL_PROMPT_SEED]
`, requestTrace.targetSceneIds)
  const parsedTrace = buildParsedSceneTrace({
    scenes: [{ id: 'scene_1' }],
  }, requestTrace.targetSceneIds)
  const cause = classifyRefreshRootCause({
    requestTrace,
    rawTrace,
    parsedTrace,
    persistenceTrace: [
      { sceneId: 'scene_1', storedRawTrace: false, parsedScenePresent: true },
    ],
  })

  assert.equal(rawTrace.targetTraces[0].rawBlockDetected, true)
  assert.equal(parsedTrace[0].parseResultPresent, true)
  assert.equal(cause.rawResponsePersistenceOmission, true)
})

test('one scene parse failure does not abort later scene persistence and is classified explicitly', () => {
  const requestTrace = buildRefreshRequestTrace(
    'scene_1 scene_2',
    [{ id: 'scene_1' }, { id: 'scene_2' }],
    8192
  )
  const rawTrace = analyzeRawSceneContextResponse(`
===SCENE_CONTEXT===
ID: scene_1
TIME_OF_DAY: dawn
[VISUAL_PROMPT_SEED]
seed
[/VISUAL_PROMPT_SEED]
===SCENE_CONTEXT===
ID: scene_2
TIME_OF_DAY: morning
[VISUAL_PROMPT_SEED]
seed
[/VISUAL_PROMPT_SEED]
`, requestTrace.targetSceneIds)
  const parsedTrace = buildParsedSceneTrace({
    scenes: [{ id: 'scene_2' }],
  }, requestTrace.targetSceneIds)
  const cause = classifyRefreshRootCause({
    requestTrace,
    rawTrace,
    parsedTrace,
    persistenceTrace: [
      { sceneId: 'scene_1', storedRawTrace: false, parsedScenePresent: false },
      { sceneId: 'scene_2', storedRawTrace: true, parsedScenePresent: true },
    ],
  })

  assert.equal(cause.perSceneParsePersistLoopAbort, true)
  assert.equal(cause.rawResponsePersistenceOmission, false)
})

test('request batching or ordering issues mark late-scene dropout even without explicit truncation', () => {
  const requestTrace = buildRefreshRequestTrace(
    'scene_1 scene_2 scene_3',
    [{ id: 'scene_1' }, { id: 'scene_2' }, { id: 'scene_3' }],
    8192
  )
  const rawTrace = analyzeRawSceneContextResponse(`
===SCENE_CONTEXT===
ID: scene_1
TIME_OF_DAY: dawn
[VISUAL_PROMPT_SEED]
seed
[/VISUAL_PROMPT_SEED]
===SCENE_CONTEXT===
ID: scene_2
TIME_OF_DAY: morning
[VISUAL_PROMPT_SEED]
seed
[/VISUAL_PROMPT_SEED]
`, requestTrace.targetSceneIds)
  const cause = classifyRefreshRootCause({
    requestTrace,
    rawTrace: {
      ...rawTrace,
      looksTruncated: false,
    },
    parsedTrace: buildParsedSceneTrace({
      scenes: [{ id: 'scene_1' }, { id: 'scene_2' }],
    }, requestTrace.targetSceneIds),
    persistenceTrace: [
      { sceneId: 'scene_1', storedRawTrace: true, parsedScenePresent: true },
      { sceneId: 'scene_2', storedRawTrace: true, parsedScenePresent: true },
      { sceneId: 'scene_3', storedRawTrace: false, parsedScenePresent: false },
    ],
  })

  assert.equal(cause.batchSizeOrOrderingTailDropout, true)
  assert.equal(cause.modelOutputTruncationOrEarlyStop, false)
})

test('scene refresh batches preserve the requested target order while splitting large refresh sets', () => {
  const allScenes = [
    createScene({ id: 'scene_1' }),
    createScene({ id: 'scene_2' }),
    createScene({ id: 'scene_3' }),
    createScene({ id: 'scene_4' }),
    createScene({ id: 'scene_5' }),
    createScene({ id: 'scene_6' }),
    createScene({ id: 'scene_7' }),
  ]
  const refreshTargets = [
    allScenes[6],
    allScenes[2],
    allScenes[5],
    allScenes[1],
  ]

  const batches = buildSceneRefreshBatches(allScenes, refreshTargets, { maxTargetsPerBatch: 2 })

  assert.deepEqual(
    batches.map((batch) => batch.sceneIds),
    [
      ['scene_7', 'scene_3'],
      ['scene_6', 'scene_2'],
    ]
  )
})

test('scene refresh batching keeps small target-only runs in a single batch', () => {
  const allScenes = [
    createScene({ id: 'scene_1' }),
    createScene({ id: 'scene_2' }),
    createScene({ id: 'scene_3' }),
  ]

  const batches = buildSceneRefreshBatches(allScenes, [allScenes[1], allScenes[2]], { maxTargetsPerBatch: 3 })

  assert.equal(batches.length, 1)
  assert.deepEqual(batches[0].sceneIds, ['scene_2', 'scene_3'])
})

test('truncated raw responses surface explicit omission diagnostics for targeted later scenes', () => {
  const rawTrace = analyzeRawSceneContextResponse(`
===SCENE_CONTEXT===
ID: scene_1
TIME_OF_DAY: dawn
`, ['scene_1', 'scene_2'])

  const sceneTwo = rawTrace.targetTraces.find((entry) => entry.sceneId === 'scene_2')
  assert.equal(rawTrace.looksTruncated, true)
  assert.equal(rawTrace.suspectedTailSceneDropout, true)
  assert.equal(sceneTwo?.rawSceneIdMentioned, false)
  assert.equal(sceneTwo?.rawBlockDetected, false)
})

test('scene id mismatch between request and response blocks is classified separately from truncation', () => {
  const requestTrace = buildRefreshRequestTrace(
    'scene_1 scene_2',
    [{ id: 'scene_1' }, { id: 'scene_2' }],
    8192
  )
  const rawTrace = analyzeRawSceneContextResponse(`
===SCENE_CONTEXT===
ID: scene_1
TIME_OF_DAY: dawn
[VISUAL_PROMPT_SEED]
seed
[/VISUAL_PROMPT_SEED]
===SCENE_CONTEXT===
ID: scene_999
TIME_OF_DAY: morning
[VISUAL_PROMPT_SEED]
seed
[/VISUAL_PROMPT_SEED]
`, requestTrace.targetSceneIds)
  const cause = classifyRefreshRootCause({
    requestTrace,
    rawTrace,
    parsedTrace: buildParsedSceneTrace({
      scenes: [{ id: 'scene_1' }, { id: 'scene_999' }],
    }, requestTrace.targetSceneIds),
    persistenceTrace: [
      { sceneId: 'scene_1', storedRawTrace: true, parsedScenePresent: true },
      { sceneId: 'scene_2', storedRawTrace: false, parsedScenePresent: false },
    ],
  })

  assert.deepEqual(rawTrace.unexpectedSceneIds, ['scene_999'])
  assert.equal(cause.sceneIdBoundaryMismatch, true)
  assert.equal(cause.batchSizeOrOrderingTailDropout, false)
})

test('Ella variant contract audit marks non-activatable variants under current authoritative contract', () => {
  const ella = {
    id: 'char_ella',
    name: 'Ella',
    base_styling_core_en: 'Sleeveless dress.',
    variants: [
      {
        variant_id: 'ella_variant_cardigan',
        variant_name: 'Ella with Cardigan',
        description_en: 'Ella wearing a cardigan.',
        activationEvidence: {
          keywords: ['cardigan'],
          continuityModes: ['always'],
        },
      },
      {
        variant_id: 'ella_variant_assigned',
        variant_name: 'Assigned Ella',
        description_en: 'Explicitly assigned look.',
        activationEvidence: {
          keywords: ['assigned'],
        },
      },
    ],
  }
  const scenes = [
    createScene({
      id: 'scene_1',
      text: 'Ella stands by the window in the morning.',
      characters: ['Ella'],
      setting: "Ella's Room",
      timeOfDay: 'dawn',
      continuityMode: '',
      variant_assignments: {},
    }),
    createScene({
      id: 'scene_2',
      text: 'Ella moves into the alley.',
      characters: ['Ella'],
      setting: 'Residential Alley',
      timeOfDay: 'morning',
      continuityMode: '',
      variant_assignments: { char_ella: 'ella_variant_assigned' },
    }),
  ]

  const audit = buildCharacterVariantContractAudit(ella, scenes)
  const cardigan = audit.variants.find((variant) => variant.variantId === 'ella_variant_cardigan')
  const assigned = audit.variants.find((variant) => variant.variantId === 'ella_variant_assigned')

  assert.equal(cardigan.explicitAssignment, false)
  assert.equal(cardigan.hasActivationEvidence, true)
  assert.equal(cardigan.hasTopLevelAuthorityMatch, false)
  assert.equal(cardigan.hasUsableContinuityMode, false)
  assert.equal(cardigan.verdict, 'non-activatable')

  assert.equal(assigned.explicitAssignment, true)
  assert.equal(assigned.verdict, 'activatable')
})

test('diagnostic package keeps technical scene context issues internal and exposes only neutral info', () => {
  const [scene] = recomputeScenes(createProject({
    scenes: [createScene({
      text: 'Ella waits by the window and listens.',
      authorityStatus: 'authoritative',
      setting: '',
      timeOfDay: '',
      supportingCharacters: ['OFFSCREEN_CHARACTERS:'],
      offscreenCharacters: ['BACKGROUND_PRESENCE: none'],
      backgroundPresence: '',
      shotRefinement: '',
      visualPromptSeed: '',
    })],
  }))

  const diagnosticPackage = buildSceneDiagnosticPackage(scene)
  assert.equal(diagnosticPackage.renderSafe, true)
  assert.equal(diagnosticPackage.warnings.length, 0)
  assert.ok(diagnosticPackage.internalDiagnostics.some((issue) => issue.code === 'scene.context.cast_hint_corruption'))
  assert.ok(diagnosticPackage.internalDiagnostics.some((issue) => issue.code === 'scene.context.soft_metadata_missing'))
  assert.ok(diagnosticPackage.userFacingInfo.some((item) => item.id === 'auto-scene-context'))
  assert.equal(diagnosticPackage.badges.some((badge) => badge.label.includes('Prompt context:')), false)
})

test('project validation report separates internal diagnostics from user-facing info for variant fallback', () => {
  const project = recomputeProjectRenderStates(createProject({
    characters: [{
      id: 'char_ella',
      name: 'Ella',
      biometric_description_en: 'Young woman.',
      base_styling_core_en: 'simple dress',
      variants: [{
        variant_id: 'ella_variant_cardigan',
        variant_name: 'With cardigan',
        description_en: 'pink cardigan',
        activationEvidence: { locationIds: ['pier'], timeOfDay: ['morning'] },
        evidenceScenes: ['scene_1'],
      }],
    }],
    scenes: [createScene({
      id: 'scene_1',
      text: 'Ella waits indoors before dawn.',
      authorityStatus: 'authoritative',
      characters: ['Ella'],
      setting: 'Quiet Room',
      timeOfDay: 'dawn',
      backgroundPresence: '',
      shotRefinement: '',
      visualPromptSeed: '',
    })],
  }))

  const report = buildProjectValidationReport(project)
  assert.equal(report.userFacingIssues.some((issue) => issue.code === 'rule.variant.activation'), false)
  assert.equal(report.internalIssues.some((issue) => issue.code === 'rule.variant.activation'), true)
  assert.ok(report.userFacingInfo.some((item) => item.id === 'project-auto-scene-context'))
})

test('same warning signature across scenes becomes a grouped summary', () => {
  const grouped = buildGroupedSceneWarningSummary([
    {
      code: 'scene.context.refresh_failure_repeated',
      severity: 'warning',
      blocking: false,
      sceneId: 'scene_1',
      sceneLabel: 'scene_1',
      message: 'Repeated refresh failure.',
    },
    {
      code: 'scene.context.refresh_failure_repeated',
      severity: 'warning',
      blocking: false,
      sceneId: 'scene_2',
      sceneLabel: 'scene_2',
      message: 'Repeated refresh failure.',
    },
    {
      code: 'scene.context.cast_hint_corruption',
      severity: 'warning',
      blocking: false,
      sceneId: 'scene_2',
      sceneLabel: 'scene_2',
      message: 'Cast corruption.',
    },
    {
      code: 'scene.context.cast_hint_corruption',
      severity: 'warning',
      blocking: false,
      sceneId: 'scene_3',
      sceneLabel: 'scene_3',
      message: 'Cast corruption.',
    },
  ])

  const refreshGroup = grouped.find((entry) => entry.code === 'scene.context.refresh_failure_repeated')
  const castGroup = grouped.find((entry) => entry.code === 'scene.context.cast_hint_corruption')
  assert.equal(refreshGroup.count, 2)
  assert.equal(refreshGroup.classification, 'presentation noise')
  assert.equal(castGroup.count, 2)
  assert.equal(castGroup.classification, 'parser ingress bug')
})

test('same refresh failure signature escalates after repetition', () => {
  const firstFailure = {
    lastRefreshStatus: 'incomplete',
    ...computeRefreshFailureState({}, 'incomplete', 'setting|timeOfDay'),
  }
  const repeatedFailure = {
    ...firstFailure,
    lastRefreshStatus: 'incomplete',
    ...computeRefreshFailureState(firstFailure, 'incomplete', 'setting|timeOfDay'),
  }

  assert.equal(firstFailure.consecutiveRefreshFailureCount, 1)
  assert.equal(shouldEscalateRepeatedRefreshFailure(firstFailure), false)
  assert.equal(repeatedFailure.consecutiveRefreshFailureCount, 2)
  assert.equal(shouldEscalateRepeatedRefreshFailure(repeatedFailure), true)
})

test('hard success resets refresh failure escalation state', () => {
  const repeatedFailure = {
    lastRefreshStatus: 'incomplete',
    ...computeRefreshFailureState({}, 'incomplete', 'setting|timeOfDay'),
  }
  const escalatedFailure = {
    ...repeatedFailure,
    lastRefreshStatus: 'incomplete',
    ...computeRefreshFailureState(repeatedFailure, 'incomplete', 'setting|timeOfDay'),
  }
  const resetState = {
    ...escalatedFailure,
    lastRefreshStatus: 'ok',
    ...computeRefreshFailureState(escalatedFailure, 'ok', ''),
  }

  assert.equal(shouldEscalateRepeatedRefreshFailure(escalatedFailure), true)
  assert.equal(resetState.consecutiveRefreshFailureCount, 0)
  assert.equal(resetState.lastRefreshFailureSignature, '')
  assert.equal(shouldEscalateRepeatedRefreshFailure(resetState), false)
})

test('different refresh failure signature does not escalate', () => {
  const firstFailure = {
    lastRefreshStatus: 'incomplete',
    ...computeRefreshFailureState({}, 'incomplete', 'setting|timeOfDay'),
  }
  const differentFailure = {
    ...firstFailure,
    lastRefreshStatus: 'incomplete',
    ...computeRefreshFailureState(firstFailure, 'incomplete', 'setting|visualPromptSeed'),
  }

  assert.equal(differentFailure.consecutiveRefreshFailureCount, 1)
  assert.equal(differentFailure.lastRefreshFailureSignature, 'setting|visualPromptSeed')
  assert.equal(shouldEscalateRepeatedRefreshFailure(differentFailure), false)
})

test('scene diagnostic dump includes prompt provenance and per-scene variant audit summary', () => {
  const character = {
    id: 'char_ella',
    name: 'Ella',
    base_styling_core_en: 'Sleeveless dress.',
    variants: [{
      variant_id: 'ella_variant_cardigan',
      variant_name: 'Ella with Cardigan',
      description_en: 'Ella wearing a cardigan.',
      activationEvidence: {
        locationIds: ["Ella's Room"],
        timeOfDay: ['dawn'],
      },
    }],
  }

  const [scene] = recomputeScenes(createProject({
    characters: [character],
    scenes: [createScene({
      id: 'scene_1',
      text: 'Ella waits by the window.',
      authorityStatus: 'authoritative',
      characters: ['Ella'],
      setting: '',
      timeOfDay: '',
      sceneGroupId: 'home_sequence',
      reviewRequiredFields: ['setting', 'timeOfDay'],
      visualPromptSeed: '',
    })],
  }))

  const dump = buildProjectSceneDiagnosticDump({ characters: [character], scenes: [scene] })
  assert.equal(dump.length, 1)
  assert.equal(dump[0].sceneId, 'scene_1')
  assert.equal(dump[0].renderSafe, true)
  assert.ok(Array.isArray(dump[0].promptContextProvenance.environment))
  assert.ok(Array.isArray(dump[0].variantContractAuditSummary))
  assert.equal(dump[0].variantContractAuditSummary[0].variantId, 'ella_variant_cardigan')
})

test('variant scene match matrix reports per-scene authoritative matches', () => {
  const ella = {
    id: 'char_ella',
    name: 'Ella',
    variants: [{
      variant_id: 'ella_variant_cardigan',
      variant_name: 'Ella with Cardigan',
      description_en: 'Ella wearing a cardigan.',
      activationEvidence: {
        locationIds: ["Ella's Room"],
        timeOfDay: ['dawn'],
      },
    }],
  }
  const scenes = [
    createScene({
      id: 'scene_1',
      text: 'Ella waits in her room at dawn.',
      characters: ['Ella'],
      setting: "Ella's Room",
      timeOfDay: 'dawn',
    }),
    createScene({
      id: 'scene_2',
      text: 'Ella steps outside later.',
      characters: ['Ella'],
      setting: 'Residential Alley',
      timeOfDay: 'morning',
    }),
  ]

  const matrix = buildCharacterVariantSceneMatchMatrix(ella, scenes)
  const sceneOne = matrix.variants[0].sceneMatches.find((entry) => entry.sceneId === 'scene_1')
  const sceneTwo = matrix.variants[0].sceneMatches.find((entry) => entry.sceneId === 'scene_2')

  assert.equal(sceneOne.hardMatch, true)
  assert.equal(sceneOne.verdict, 'activatable')
  assert.equal(sceneTwo.hardMatch, false)
  assert.equal(sceneTwo.verdict, 'non-activatable')
})

test('repeated refresh failure pattern report splits root causes by signature pattern', () => {
  const report = buildRepeatedRefreshFailurePatternReport(createProject({
    scenes: [
      createScene({
        id: 'scene_1',
        lastRefreshStatus: 'parse_corrupt',
        lastRefreshFailureSignature: 'parse_corrupt:offscreenCharacters,supportingCharacters',
        consecutiveRefreshFailureCount: 2,
      }),
      createScene({
        id: 'scene_2',
        lastRefreshStatus: 'incomplete',
        lastRefreshFailureSignature: 'incomplete:timeOfDay,backgroundPresence',
        consecutiveRefreshFailureCount: 2,
      }),
      createScene({
        id: 'scene_3',
        lastRefreshStatus: 'ok',
        lastRefreshFailureSignature: '',
        consecutiveRefreshFailureCount: 0,
      }),
    ],
  }))

  const sameFields = report.categories.find((entry) => entry.key === 'same_missing_fields')
  const sameStatus = report.categories.find((entry) => entry.key === 'same_parse_or_refresh_status')
  const noReset = report.categories.find((entry) => entry.key === 'never_hard_success_reset')

  assert.equal(report.scenes.length, 2)
  assert.equal(sameFields.count, 2)
  assert.equal(sameStatus.count, 2)
  assert.equal(noReset.count, 2)
  assert.deepEqual(noReset.sceneIds, ['scene_1', 'scene_2'])
})

test('stale omission candidate classification marks authoritative scenes with missing soft context and no persisted trace', () => {
  const scenes = recomputeScenes(createProject({
    scenes: [
      createScene({
        id: 'scene_prev',
        text: 'Ella sees the dock in the morning.',
        authorityStatus: 'authoritative',
        sceneGroupId: 'dock_sequence',
        setting: 'Riverside Dock',
        timeOfDay: 'morning',
        weatherCondition: 'clear',
        backgroundPresence: 'none',
        shotRefinement: 'wide dock reveal',
        visualPromptSeed: 'Morning on the dock.',
      }),
      createScene({
        id: 'scene_target',
        text: 'Ella stops at the end of the dock and looks at her sister.',
        authorityStatus: 'authoritative',
        sceneGroupId: 'dock_sequence',
        setting: 'Riverside Dock',
        timeOfDay: '',
        weatherCondition: '',
        backgroundPresence: '',
        shotRefinement: '',
        visualPromptSeed: 'Ella stops at the dock edge.',
        debug: {},
      }),
    ],
  }))

  const candidates = buildProjectStaleSoftContextCandidates({ scenes })
  assert.equal(candidates.length, 1)
  assert.equal(candidates[0].sceneId, 'scene_target')
  assert.deepEqual(candidates[0].expectedAxes, ['timeOfDay', 'weatherCondition', 'backgroundPresence', 'shotRefinement'])
  assert.equal(candidates[0].hasPersistedRefreshTrace, false)
})

test('project load keeps stale omission detectable until a fresh refresh stores raw trace', () => {
  const previousScene = createScene({
    id: 'scene_prev',
    text: 'Morning at the dock.',
    authorityStatus: 'authoritative',
    sceneGroupId: 'dock_sequence',
    setting: 'Riverside Dock',
    timeOfDay: 'morning',
    weatherCondition: 'clear',
    backgroundPresence: 'none',
    shotRefinement: 'establishing wide shot',
    visualPromptSeed: 'Morning dock wide shot.',
  })
  const staleScene = createScene({
    id: 'scene_target',
    text: 'Ella stands at the edge of the dock, breathing hard.',
    authorityStatus: 'authoritative',
    sceneGroupId: 'dock_sequence',
    setting: 'Riverside Dock',
    timeOfDay: '',
    weatherCondition: '',
    backgroundPresence: '',
    shotRefinement: '',
    visualPromptSeed: 'Ella stands at the dock edge.',
    debug: {},
  })

  const before = classifyStaleSoftContextCandidate(staleScene, previousScene)
  assert.equal(before.candidate, true)

  const refreshedScene = {
    ...staleScene,
    timeOfDay: 'morning',
    weatherCondition: 'clear',
    backgroundPresence: 'none',
    shotRefinement: 'tense dock-side two-shot',
    debug: {
      refreshPipeline: {
        finalSceneContext: {
          requestTrace: { promptIncluded: true },
          rawTrace: { rawBlockDetected: true },
          parseTrace: { parseResultPresent: true },
          persistenceTrace: { storedRawTrace: true },
        },
      },
    },
  }
  const after = classifyStaleSoftContextCandidate(refreshedScene, previousScene)
  assert.equal(after.candidate, false)
})

test('stale project can remain detectable even though a fresh refresh matrix would regenerate missing soft context', () => {
  const staleEntry = classifyStaleSoftContextCandidate(createScene({
    id: 'scene_target',
    text: 'Ella and her sister face each other across a gap of water.',
    authorityStatus: 'authoritative',
    setting: 'Riverside Dock',
    timeOfDay: '',
    weatherCondition: '',
    backgroundPresence: '',
    shotRefinement: '',
    visualPromptSeed: 'A reunion beat on the dock.',
  }), createScene({
    id: 'scene_prev',
    text: 'The same morning continues.',
    authorityStatus: 'authoritative',
    sceneGroupId: 'dock_sequence',
    setting: 'Riverside Dock',
    timeOfDay: 'morning',
    weatherCondition: 'clear',
    backgroundPresence: 'none',
    shotRefinement: 'dock establishing shot',
    visualPromptSeed: 'Morning dock establishing shot.',
  }))

  const requestTrace = buildRefreshRequestTrace('scene_target', [{ id: 'scene_target' }], 8192)
  const rawTrace = {
    rawLength: 900,
    targetTraces: [{
      sceneId: 'scene_target',
      rawSceneIdMentioned: true,
      rawBlockDetected: true,
    }],
  }
  const parsedTrace = [{
    sceneId: 'scene_target',
    parseResultPresent: true,
  }]
  const persistenceTrace = [buildRefreshPersistenceEntry({
    sceneId: 'scene_target',
    rawTraceEntry: rawTrace.targetTraces[0],
    parseResultPresent: true,
    storedRawTrace: true,
    finalTopLevelValues: {
      timeOfDay: 'morning',
      weatherCondition: 'clear',
      backgroundPresence: 'none',
      shotRefinement: 'dock-edge emotional two-shot',
    },
  })]
  const matrix = buildRefreshRunMatrixEntry({
    label: 'fresh-regeneration',
    targetSceneIds: ['scene_target'],
    requestTrace,
    rawTrace,
    parsedTrace,
    persistenceTrace,
  })

  assert.equal(staleEntry.candidate, true)
  assert.equal(matrix.omissionReproduced, false)
  assert.equal(matrix.sceneResults[0].finalTopLevelValues.timeOfDay, 'morning')
})

test('persist success and failure paths are explicitly recorded in refresh persistence entries', () => {
  const success = buildRefreshPersistenceEntry({
    sceneId: 'scene_success',
    rawTraceEntry: { rawBlockDetected: true, rawSceneIdMentioned: true },
    parseResultPresent: true,
    storedRawTrace: true,
    finalTopLevelValues: {
      timeOfDay: 'morning',
      weatherCondition: 'clear',
      backgroundPresence: 'none',
      shotRefinement: 'reaction close-up',
    },
  })
  const failure = buildRefreshPersistenceEntry({
    sceneId: 'scene_failure',
    rawTraceEntry: { rawBlockDetected: false, rawSceneIdMentioned: false },
    parseResultPresent: false,
    storedRawTrace: false,
    finalTopLevelValues: {},
  })

  assert.equal(success.storedRawTrace, true)
  assert.equal(success.finalTopLevelValues.shotRefinement, 'reaction close-up')
  assert.equal(failure.storedRawTrace, false)
  assert.equal(failure.finalTopLevelValues.timeOfDay, '')
})

test('repeated traced refresh matrix can compare batch size and ordering without fabricating omissions', () => {
  const targetSceneIds = ['scene_a', 'scene_b']
  const currentOrder = buildRefreshRunMatrixEntry({
    label: 'current-order',
    targetSceneIds,
    requestTrace: { promptLength: 1200 },
    rawTrace: {
      rawLength: 800,
      targetTraces: [
        { sceneId: 'scene_a', rawBlockDetected: true },
        { sceneId: 'scene_b', rawBlockDetected: true },
      ],
    },
    parsedTrace: [
      { sceneId: 'scene_a', parseResultPresent: true },
      { sceneId: 'scene_b', parseResultPresent: true },
    ],
    persistenceTrace: [
      buildRefreshPersistenceEntry({
        sceneId: 'scene_a',
        rawTraceEntry: { rawBlockDetected: true },
        parseResultPresent: true,
        storedRawTrace: true,
        finalTopLevelValues: {
          timeOfDay: 'morning',
          weatherCondition: 'clear',
          backgroundPresence: 'none',
          shotRefinement: 'wide dock reveal',
        },
      }),
      buildRefreshPersistenceEntry({
        sceneId: 'scene_b',
        rawTraceEntry: { rawBlockDetected: true },
        parseResultPresent: true,
        storedRawTrace: true,
        finalTopLevelValues: {
          timeOfDay: 'morning',
          weatherCondition: 'clear',
          backgroundPresence: 'none',
          shotRefinement: 'tight reaction two-shot',
        },
      }),
    ],
  })
  const reversedOrder = buildRefreshRunMatrixEntry({
    label: 'reversed-order',
    targetSceneIds: [...targetSceneIds].reverse(),
    requestTrace: { promptLength: 1300 },
    rawTrace: {
      rawLength: 820,
      targetTraces: [
        { sceneId: 'scene_b', rawBlockDetected: true },
        { sceneId: 'scene_a', rawBlockDetected: true },
      ],
    },
    parsedTrace: [
      { sceneId: 'scene_b', parseResultPresent: true },
      { sceneId: 'scene_a', parseResultPresent: true },
    ],
    persistenceTrace: [
      buildRefreshPersistenceEntry({
        sceneId: 'scene_b',
        rawTraceEntry: { rawBlockDetected: true },
        parseResultPresent: true,
        storedRawTrace: true,
        finalTopLevelValues: {
          timeOfDay: 'morning',
          weatherCondition: 'clear',
          backgroundPresence: 'none',
          shotRefinement: 'tight reaction two-shot',
        },
      }),
      buildRefreshPersistenceEntry({
        sceneId: 'scene_a',
        rawTraceEntry: { rawBlockDetected: true },
        parseResultPresent: true,
        storedRawTrace: true,
        finalTopLevelValues: {
          timeOfDay: 'morning',
          weatherCondition: 'clear',
          backgroundPresence: 'none',
          shotRefinement: 'wide dock reveal',
        },
      }),
    ],
  })

  assert.equal(currentOrder.omissionReproduced, false)
  assert.equal(reversedOrder.omissionReproduced, false)
  assert.deepEqual(
    reversedOrder.sceneResults.map((entry) => entry.sceneId),
    ['scene_b', 'scene_a']
  )
})

test('earlier scene parse failure does not silently create later stale omission when later persistence succeeds', () => {
  const requestTrace = buildRefreshRequestTrace(
    'scene_1 scene_2',
    [{ id: 'scene_1' }, { id: 'scene_2' }],
    8192
  )
  const rawTrace = analyzeRawSceneContextResponse(`
===SCENE_CONTEXT===
ID: scene_1
TIME_OF_DAY: dawn
[VISUAL_PROMPT_SEED]
seed
[/VISUAL_PROMPT_SEED]
===SCENE_CONTEXT===
ID: scene_2
TIME_OF_DAY: morning
BACKGROUND_PRESENCE: none
[SHOT_REFINEMENT]
reaction close-up
[/SHOT_REFINEMENT]
[VISUAL_PROMPT_SEED]
seed
[/VISUAL_PROMPT_SEED]
`, requestTrace.targetSceneIds)
  const parsedTrace = buildParsedSceneTrace({
    scenes: [{ id: 'scene_2', time_of_day: 'morning', background_presence: 'none', shot_refinement: 'reaction close-up' }],
  }, requestTrace.targetSceneIds)
  const persistenceTrace = [
    buildRefreshPersistenceEntry({
      sceneId: 'scene_1',
      rawTraceEntry: rawTrace.targetTraces.find((entry) => entry.sceneId === 'scene_1'),
      parseResultPresent: false,
      storedRawTrace: false,
      finalTopLevelValues: {},
    }),
    buildRefreshPersistenceEntry({
      sceneId: 'scene_2',
      rawTraceEntry: rawTrace.targetTraces.find((entry) => entry.sceneId === 'scene_2'),
      parseResultPresent: true,
      storedRawTrace: true,
      finalTopLevelValues: {
        timeOfDay: 'morning',
        weatherCondition: 'clear',
        backgroundPresence: 'none',
        shotRefinement: 'reaction close-up',
      },
    }),
  ]

  const rootCause = classifyRefreshRootCause({
    requestTrace,
    rawTrace,
    parsedTrace,
    persistenceTrace,
  })
  const matrix = buildRefreshRunMatrixEntry({
    label: 'earlier-parse-failure',
    targetSceneIds: requestTrace.targetSceneIds,
    requestTrace,
    rawTrace,
    parsedTrace,
    persistenceTrace,
  })

  assert.equal(rootCause.perSceneParsePersistLoopAbort, true)
  assert.equal(matrix.sceneResults.find((entry) => entry.sceneId === 'scene_2')?.omissionReproduced, false)
})

test('stabilizer promotes majority recurring outfit into default outfit state without variant drift', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Mina',
        biometric_hint_en: 'A young woman with a delicate face.',
        stable_hair_hint_en: 'She has long straight dark hair.',
        stable_silhouette_hint_en: 'Her stable silhouette is a modest midi-length dress.',
        stable_footwear_hint_en: '',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          candidate_id: 'mina_green_dress_default',
          description_en: 'An elegant forest-green long-sleeved midi dress.',
          evidenceBlockIds: [0, 1, 2],
          quoteSnippets: ['forest-green dress'],
        }],
        removableLayerCandidates: [{
          layer_id: 'mina_coat',
          description_en: 'A beige coat.',
          category: 'outerwear',
          evidenceBlockIds: [3],
          quoteSnippets: ['a beige coat'],
        }],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Mina',
      biometric_description_en: 'A young woman with a delicate face.',
      base_styling_core_en: 'She has long straight dark hair and a modest silhouette.',
      default_outfit_state_en: '',
      styling_description_en: 'She has long straight dark hair and a modest silhouette.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [
      createScene({ id: 'scene_1', characters: ['Mina'], start_block_index: 0, end_block_index: 0 }),
      createScene({ id: 'scene_2', characters: ['Mina'], start_block_index: 1, end_block_index: 1 }),
      createScene({ id: 'scene_3', characters: ['Mina'], start_block_index: 2, end_block_index: 2 }),
      createScene({ id: 'scene_4', characters: ['Mina'], start_block_index: 3, end_block_index: 3 }),
    ],
  })

  const character = result.characters[0]
  assert.equal(character.default_outfit_state_en, 'An elegant forest-green long-sleeved midi dress.')
  assert.equal(character.generated_variants.length, 0)
})

test('stabilizer converts explicit on plus carry into removable layer and activation-ready variant', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        biometric_hint_en: 'A young woman with a quiet expression.',
        stable_hair_hint_en: 'She has shoulder-length dark brown hair.',
        stable_silhouette_hint_en: 'Her stable silhouette is a soft sleeveless cream dress.',
        stable_footwear_hint_en: 'She usually wears simple flats.',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [{
          layer_id: 'ella_cardigan',
          description_en: 'A light pink cardigan.',
          category: 'outerwear',
          evidenceBlockIds: [4, 5, 6],
          quoteSnippets: ['light pink cardigan'],
        }],
        activationStateCandidates: [{
          state_id: 'ella_with_cardigan',
          state_label: 'Ella with Cardigan',
          description_en: 'Ella wears a light pink cardigan over her sleeveless dress.',
          related_layer_id: 'ella_cardigan',
          state_type: 'persistent_after_transition',
          transitionBlockIds: [4],
          carryBlockIds: [5, 6],
          quoteSnippets: ['puts on the cardigan'],
        }],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: 'A young woman with a quiet expression.',
      base_styling_core_en: 'She has shoulder-length dark brown hair and a soft sleeveless cream dress with simple flats.',
      default_outfit_state_en: '',
      styling_description_en: 'She has shoulder-length dark brown hair and a soft sleeveless cream dress with simple flats.',
      removable_layers: [],
      generated_variants: [{
        variant_id: 'ella_without_cardigan',
        variant_name: 'Ella Without Cardigan',
        description_en: 'Ella without cardigan.',
        activationEvidence: { locationIds: [], timeOfDay: [], keywords: [], continuityModes: [], priority: 0 },
        evidenceScenes: [],
        generatedBy: 'auto',
        generationConfidence: 0.5,
      }],
      emotions_detected: [],
    }],
    scenes: [
      createScene({ id: 'scene_4', characters: ['Ella'], setting: 'Quiet Room', timeOfDay: 'dawn', start_block_index: 4, end_block_index: 4 }),
      createScene({ id: 'scene_5', characters: ['Ella'], setting: 'Dock', timeOfDay: 'morning', continuityMode: 'start_of_day', start_block_index: 5, end_block_index: 5 }),
      createScene({ id: 'scene_6', characters: ['Ella'], setting: 'Dock', timeOfDay: 'morning', continuityMode: 'start_of_day', start_block_index: 6, end_block_index: 6 }),
    ],
  })

  const character = result.characters[0]
  assert.equal(character.removable_layers.length, 1)
  assert.equal(character.generated_variants.length, 1)
  assert.equal(character.generated_variants[0].variant_name.includes('Without'), false)
  assert.deepEqual(character.generated_variants[0].activationEvidence.locationIds, ['quiet_room'])
})

test('stabilizer does not turn absence-state wardrobe transitions into with-layer variants', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Mina',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [{
          layer_id: 'mina_outer_layer',
          description_en: 'bright rain shell',
          category: 'outerwear',
          evidenceBlockIds: [1, 3],
          quoteSnippets: ['takes off the rain shell'],
        }],
        activationStateCandidates: [{
          state_id: 'mina_without_shell',
          state_label: 'Not Wearing Shell',
          description_en: 'not wearing a bright rain shell',
          related_layer_id: 'mina_outer_layer',
          state_type: 'not_worn',
          transitionBlockIds: [3],
          carryBlockIds: [5],
          quoteSnippets: ['no longer wearing the rain shell'],
          ownerStatus: 'owned',
        }],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Mina',
      base_styling_core_en: 'Mina wears a black dress.',
      styling_description_en: 'Mina wears a black dress.',
      default_outfit_state_en: '',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [
      createScene({ id: 'scene_3', characters: ['Mina'], start_block_index: 3, end_block_index: 3 }),
      createScene({ id: 'scene_5', characters: ['Mina'], start_block_index: 5, end_block_index: 5 }),
    ],
  })

  const character = result.characters[0]
  assert.equal(character.generated_variants.length, 0)
})

test('stabilizer does not let taken-off activation state overwrite a positive with-layer variant', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Mina',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          description_en: 'black dress',
          evidenceBlockIds: [1],
        }],
        removableLayerCandidates: [{
          layer_id: 'mina_outer_layer',
          description_en: 'bright rain shell',
          category: 'outerwear',
          evidenceBlockIds: [1, 3],
        }],
        activationStateCandidates: [
          {
            state_id: 'mina_shell_worn',
            state_label: 'wearing bright rain shell',
            description_en: 'Mina is wearing the bright rain shell.',
            related_layer_id: 'mina_outer_layer',
            state_type: 'worn',
            transitionBlockIds: [1],
            carryBlockIds: [1],
            ownerStatus: 'owned',
          },
          {
            state_id: 'mina_shell_removed',
            state_label: 'off',
            description_en: 'Mina has taken off the bright rain shell.',
            related_layer_id: 'mina_outer_layer',
            state_type: 'removed',
            transitionBlockIds: [3],
            carryBlockIds: [5],
            ownerStatus: 'owned',
          },
        ],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Mina',
      base_styling_core_en: 'Mina has smooth dark hair.',
      styling_description_en: 'Mina has smooth dark hair.',
      default_outfit_state_en: 'black dress',
      removable_layers: [],
      generated_variants: [{
        variant_id: 'mina_with_shell',
        variant_name: 'Mina with Bright Rain Shell',
        description_en: 'Mina wearing a bright rain shell over her black dress.',
        activationEvidence: { locationIds: [], timeOfDay: [], keywords: ['bright rain shell'], continuityModes: [], priority: 1 },
        evidenceScenes: ['scene_1'],
        generatedBy: 'pipeline',
        generationConfidence: 1,
      }],
      emotions_detected: [],
    }],
    scenes: [
      createScene({ id: 'scene_1', characters: ['Mina'], setting: 'Greenhouse', start_block_index: 1, end_block_index: 1 }),
      createScene({ id: 'scene_3', characters: ['Mina'], setting: 'Greenhouse', start_block_index: 3, end_block_index: 3 }),
      createScene({ id: 'scene_5', characters: ['Mina'], setting: 'Landing', start_block_index: 5, end_block_index: 5 }),
    ],
  })

  const character = result.characters[0]
  assert.equal(character.generated_variants.length, 1)
  assert.equal(character.removable_layers.length, 1)
  assert.doesNotMatch(character.default_outfit_state_en, /bright rain shell/i)
  assert.match(character.generated_variants[0].variant_name, /with bright rain shell/i)
  assert.match(character.generated_variants[0].description_en, /wears bright rain shell/i)
  assert.doesNotMatch(character.generated_variants[0].description_en, /taken off|not wearing|no longer wearing/i)
})

test('stabilizer preserves underlying default outfit when comma-separated carried prop is stripped', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Mina',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [{
        prop_id: 'prop_satchel',
        name: 'satchel',
        description_en: 'carried by Mina',
        sceneIds: ['scene_1'],
      }],
    },
    characterDrafts: [{
      name: 'Mina',
      base_styling_core_en: 'Mina has smooth dark hair.',
      styling_description_en: 'Mina has smooth dark hair.',
      default_outfit_state_en: 'Mina in her black dress, carrying her satchel.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Mina'], start_block_index: 0, end_block_index: 0 })],
  })

  const character = result.characters[0]
  assert.match(character.default_outfit_state_en, /black dress/i)
  assert.doesNotMatch(character.default_outfit_state_en, /carrying|satchel/i)
})

test('stabilizer strips carried holder wording from default outfit state', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Mina',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Mina',
      base_styling_core_en: 'Mina wears a black dress.',
      styling_description_en: 'Mina wears a black dress.',
      default_outfit_state_en: 'Mina is wearing a black dress and carrying a satchel.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Mina'], start_block_index: 0, end_block_index: 0 })],
  })

  const character = result.characters[0]
  assert.doesNotMatch(character.default_outfit_state_en, /carrying|satchel/i)
})

test('stabilizer preserves wearable and accessory styling while stripping carried prop clauses', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Mina',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Mina',
      base_styling_core_en: 'Mina has a neat practical look.',
      styling_description_en: 'Mina has a neat practical look.',
      default_outfit_state_en: 'Mina keeps wearing a coat with a clipped hairpin, a wrapped scarf, and carrying a satchel.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Mina'], start_block_index: 0, end_block_index: 0 })],
  })

  const character = result.characters[0]
  assert.match(character.default_outfit_state_en, /keeps wearing a coat/i)
  assert.match(character.default_outfit_state_en, /clipped hairpin/i)
  assert.match(character.default_outfit_state_en, /wrapped scarf/i)
  assert.doesNotMatch(character.default_outfit_state_en, /carrying|satchel/i)
})

test('stabilizer keeps final handled props out of default outfit state', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Mina',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          description_en: 'A cracked ceramic bird.',
          evidenceBlockIds: [2, 3],
        }],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [{
        prop_id: 'prop_cracked_object',
        name: 'cracked ceramic bird',
        description_en: 'carried and studied by Mina',
        sceneIds: ['scene_1'],
      }],
    },
    characterDrafts: [{
      name: 'Mina',
      base_styling_core_en: 'Mina wears a black dress.',
      styling_description_en: 'Mina wears a black dress.',
      default_outfit_state_en: 'A cracked ceramic bird.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Mina'], start_block_index: 0, end_block_index: 3 })],
  })

  const character = result.characters[0]
  assert.equal(character.default_outfit_state_en, '')
})

test('stabilizer removes prop holder relation from default outfit while preserving uniform styling', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Theo',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          description_en: 'Theo wears a faded mechanic uniform with a folded repair map clipped to his belt.',
          evidenceBlockIds: [0, 1],
        }],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [{
        prop_id: 'prop_folded_map',
        name: 'folded repair map',
        description_en: 'clipped to belt, opened',
        sceneIds: ['scene_1'],
      }],
    },
    characterDrafts: [{
      name: 'Theo',
      base_styling_core_en: 'Theo has a practical workwear look.',
      styling_description_en: 'Theo has a practical workwear look.',
      default_outfit_state_en: 'Theo wears a faded mechanic uniform with a folded repair map clipped to his belt.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Theo'], start_block_index: 0, end_block_index: 1 })],
  })

  const character = result.characters[0]
  assert.match(character.default_outfit_state_en, /faded mechanic uniform/i)
  assert.doesNotMatch(character.default_outfit_state_en, /repair map|clipped to|belt/i)
})

test('stabilizer preserves default outfit baseline when holder relation has no known final prop overlap', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Theo',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          description_en: 'Theo wears a faded mechanic uniform with a badge attached to his sleeve.',
          evidenceBlockIds: [0, 1],
        }],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Theo',
      base_styling_core_en: 'Theo has a practical workwear look.',
      styling_description_en: 'Theo has a practical workwear look.',
      default_outfit_state_en: 'Theo wears a faded mechanic uniform with a badge attached to his sleeve.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Theo'], start_block_index: 0, end_block_index: 1 })],
  })

  const character = result.characters[0]
  assert.match(character.default_outfit_state_en, /faded mechanic uniform/i)
  assert.doesNotMatch(character.default_outfit_state_en, /attached to/i)
})

test('stabilizer removes action and performance evidence from default outfit state', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'David',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          description_en: 'David plays a lyre and sings songs about God.',
          evidenceBlockIds: [0, 1],
        }],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'David',
      base_styling_core_en: 'David has a compact young shepherd silhouette.',
      styling_description_en: 'David has a compact young shepherd silhouette.',
      default_outfit_state_en: 'David plays a lyre and sings songs about God.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['David'], start_block_index: 0, end_block_index: 1 })],
  })

  const character = result.characters[0]
  assert.equal(character.default_outfit_state_en, '')
})

test('stabilizer removes weapon and equipment evidence from default outfit state', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Goliath',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          description_en: 'A large spear with an iron spearhead weighing about 40kg.',
          evidenceBlockIds: [0, 1],
        }],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Goliath',
      base_styling_core_en: 'Goliath has a towering warrior silhouette.',
      styling_description_en: 'Goliath has a towering warrior silhouette.',
      default_outfit_state_en: 'A large spear with an iron spearhead weighing about 40kg.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Goliath'], start_block_index: 0, end_block_index: 1 })],
  })

  const character = result.characters[0]
  assert.equal(character.default_outfit_state_en, '')
})

test('stabilizer preserves clothing baseline while stripping attached action or equipment tails', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'David',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          description_en: 'David wears a simple linen tunic and carries a sling.',
          evidenceBlockIds: [0, 1],
        }],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'David',
      base_styling_core_en: 'David has a compact young shepherd silhouette.',
      styling_description_en: 'David has a compact young shepherd silhouette.',
      default_outfit_state_en: 'David wears a simple linen tunic and carries a sling.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['David'], start_block_index: 0, end_block_index: 1 })],
  })

  const character = result.characters[0]
  assert.match(character.default_outfit_state_en, /simple linen tunic/i)
  assert.doesNotMatch(character.default_outfit_state_en, /sling|carries/i)
})

test('stabilizer keeps temporary outerwear as removable layer without forcing a variant suggestion', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Theo',
        firstAppearanceBlockId: 0,
        stable_silhouette_hint_en: 'Theo wears a faded mechanic uniform.',
        stableSilhouetteEvidenceBlockIds: [0],
        recurringDefaultCandidates: [{
          description_en: 'Theo wears a faded mechanic uniform.',
          evidenceBlockIds: [0],
        }],
        removableLayerCandidates: [{
          layer_id: 'gray_work_coat',
          description_en: 'a gray work coat',
          category: 'outerwear',
          evidenceBlockIds: [6],
        }],
        activationStateCandidates: [{
          state_id: 'theo_coat_on',
          state_label: 'Theo with Gray Work Coat',
          description_en: 'Theo puts on a gray work coat over his mechanic uniform.',
          related_layer_id: 'gray_work_coat',
          state_type: 'put_on',
          transitionBlockIds: [6],
          carryBlockIds: [],
          ownerStatus: 'owned',
        }],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Theo',
      base_styling_core_en: 'Theo wears a faded mechanic uniform.',
      styling_description_en: 'Theo wears a faded mechanic uniform.',
      default_outfit_state_en: 'Theo wears a faded mechanic uniform.',
      removable_layers: [{
        layer_id: 'gray_work_coat',
        description_en: 'a gray work coat',
        category: 'outerwear',
      }],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({
      id: 'scene_3',
      characters: ['Theo'],
      start_block_index: 6,
      end_block_index: 6,
      text: 'Theo puts on a gray work coat over his mechanic uniform before they leave.',
    })],
  })

  const character = result.characters[0]
  assert.match(character.default_outfit_state_en, /faded mechanic uniform/i)
  assert.doesNotMatch(character.default_outfit_state_en, /gray work coat|puts on/i)
  assert.equal(character.removable_layers.length, 1)
  assert.match(character.removable_layers[0].description_en, /gray work coat/i)
  assert.deepEqual(character.generated_variants, [])
})

test('stabilizer keeps carried weapons out of removable layers while deduping wearable armor families', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Goliath',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [
          { description_en: 'bronze greaves', category: 'armor', bodySlot: 'legs', evidenceBlockIds: [1] },
          { description_en: 'bronze greaves on his legs', category: 'armor', bodySlot: 'legs', evidenceBlockIds: [2] },
          { description_en: 'bronze helmet', category: 'armor', bodySlot: 'head', evidenceBlockIds: [3] },
          { description_en: 'bronze scale armor covering his torso', category: 'armor', bodySlot: 'torso', evidenceBlockIds: [4] },
          { description_en: 'large spear with an iron spearhead', category: 'weapon', evidenceBlockIds: [4] },
          { description_en: 'javelin slung between his shoulders', category: 'weapon', evidenceBlockIds: [5] },
        ],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Goliath',
      base_styling_core_en: 'Goliath has a towering warrior silhouette.',
      styling_description_en: 'Goliath has a towering warrior silhouette.',
      default_outfit_state_en: '',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Goliath'], start_block_index: 0, end_block_index: 5 })],
  })

  const character = result.characters[0]
  const layerText = character.removable_layers.map((layer) => layer.description_en).join(' | ')
  assert.equal(character.removable_layers.filter((layer) => /greaves/i.test(layer.description_en)).length, 1)
  assert.match(layerText, /bronze greaves/i)
  assert.match(layerText, /bronze helmet/i)
  assert.match(layerText, /scale armor/i)
  assert.doesNotMatch(layerText, /large spear|iron spearhead|javelin/i)
  const equipmentText = character.equipmentReviewCandidates.map((candidate) => candidate.label).join(' | ')
  assert.match(equipmentText, /large spear/i)
  assert.match(equipmentText, /iron spearhead/i)
  assert.match(equipmentText, /javelin/i)
  assert.ok(character.equipmentReviewCandidates.every((candidate) => candidate.reviewStatus === 'diagnostic_only'))
})

test('structured equipment enrichment recovers wearable armor families and diagnostics without final props', () => {
  const blocks = [
    'The army waits in the valley.',
    'Goliath is a very tall giant warrior.',
    'He wore a bronze helmet and bronze scale armor over his torso.',
    'Bronze greaves covered his legs and a bronze javelin was slung over his back.',
    'He carried a large spear with an iron spearhead.',
  ]
  const enriched = enrichCharacterEquipmentEvidenceFromBlocks({
    name: 'Goliath',
    firstAppearanceBlockId: 1,
    ownedIdentityBlockIds: [1, 3],
    bodyFrameHintEn: 'very tall giant',
    bodyFrameEvidenceBlockIds: [1],
    stable_silhouette_hint_en: 'very tall giant',
    stableSilhouetteEvidenceBlockIds: [1],
    removableLayerCandidates: [
      { description_en: 'bronze helmet', category: 'armor', bodySlot: 'head', evidenceBlockIds: [2] },
      { description_en: 'bronze scale armor', category: 'armor', bodySlot: 'torso', evidenceBlockIds: [2] },
      { description_en: 'bronze greaves', category: 'armor', bodySlot: 'legs', evidenceBlockIds: [3] },
    ],
    activationStateCandidates: [
      { description_en: 'bronze javelin', category: 'weapon', evidenceBlockIds: [3] },
      { description_en: 'large spear', category: 'weapon', evidenceBlockIds: [4] },
    ],
    equipmentReviewCandidates: [
      { label: 'iron spearhead', category: 'equipment_weapon_review', reviewStatus: 'diagnostic_only', evidenceBlockIds: [4] },
    ],
  }, blocks)
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [enriched],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Goliath',
      base_styling_core_en: 'Goliath has a towering warrior silhouette.',
      styling_description_en: 'Goliath has a towering warrior silhouette.',
      default_outfit_state_en: '',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Goliath'], start_block_index: 0, end_block_index: 4 })],
  })

  const character = result.characters[0]
  const layerText = character.removable_layers.map((layer) => layer.description_en).join(' | ')
  const equipmentText = character.equipmentReviewCandidates.map((candidate) => candidate.label).join(' | ')
  assert.match(layerText, /bronze helmet/i)
  assert.match(layerText, /bronze scale armor/i)
  assert.match(layerText, /bronze greaves/i)
  assert.doesNotMatch(layerText, /javelin|spear|iron spearhead/i)
  assert.match(equipmentText, /bronze javelin/i)
  assert.match(equipmentText, /large spear/i)
  assert.match(equipmentText, /iron spearhead/i)
  assert.deepEqual(result.props, [])
  assert.ok(character.equipmentReviewCandidates.every((candidate) => candidate.sourceEvidenceKind === 'structured_model_equipment_metadata'))
})

test('stabilizer preserves richer source-backed armor layer over generic synthesis output', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Goliath',
        firstAppearanceBlockId: 1,
        removableLayerCandidates: [
          { description_en: 'bronze helmet', category: 'armor', bodySlot: 'head', evidenceBlockIds: [2] },
          { description_en: 'bronze scale armor', category: 'armor', bodySlot: 'torso', evidenceBlockIds: [2] },
          { description_en: 'bronze greaves', category: 'armor', bodySlot: 'legs', evidenceBlockIds: [3] },
        ],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Goliath',
      base_styling_core_en: 'Wearing a sturdy, knee-length tunic.',
      styling_description_en: 'Wearing a sturdy, knee-length tunic.',
      default_outfit_state_en: '',
      removable_layers: [
        { layer_id: 'generic_torso_armor', description_en: 'Thick armor', category: 'armor' },
      ],
      generated_variants: [],
      emotions_detected: [],
    }],
    existingCharacterPriors: [{
      name: 'Goliath',
      removable_layers: [
        { layer_id: 'prior_torso_armor', description_en: 'bronze scale armor', category: 'armor' },
      ],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Goliath'], start_block_index: 0, end_block_index: 4 })],
  })

  const layerText = result.characters[0].removable_layers.map((layer) => layer.description_en).join(' | ')
  assert.match(layerText, /bronze helmet/i)
  assert.match(layerText, /bronze scale armor/i)
  assert.match(layerText, /bronze greaves/i)
  assert.doesNotMatch(layerText, /\bThick armor\b/i)
  const torsoLayer = result.characters[0].removable_layers.find((layer) => /bronze scale armor/i.test(layer.description_en))
  assert.equal(torsoLayer?.bodySlot, 'torso')
})

test('stabilizer preserves richer prior removable armor layer when draft synthesis is generic', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Goliath',
        firstAppearanceBlockId: 1,
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Goliath',
      base_styling_core_en: 'Wearing battle gear.',
      styling_description_en: 'Wearing battle gear.',
      default_outfit_state_en: '',
      removable_layers: [
        { layer_id: 'generic_torso_armor', description_en: 'Thick armor', category: 'armor' },
      ],
      generated_variants: [],
      emotions_detected: [],
    }],
    existingCharacterPriors: [{
      name: 'Goliath',
      removable_layers: [
        { layer_id: 'prior_torso_armor', description_en: 'bronze scale armor', category: 'armor', evidenceScenes: ['block_43'] },
      ],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Goliath'], start_block_index: 0, end_block_index: 4 })],
  })

  const layerText = result.characters[0].removable_layers.map((layer) => layer.description_en).join(' | ')
  assert.match(layerText, /bronze scale armor/i)
  assert.doesNotMatch(layerText, /\bThick armor\b/i)
})

test('step3 final character record preserves diagnostics-only equipment candidates without prompt leakage', () => {
  const step3Source = readFileSync('src/components/Step3Analysis.jsx', 'utf8')
  const step5Source = readFileSync('src/utils/step5PromptComposer.js', 'utf8')
  const sheetPromptSource = readFileSync('src/utils/gemini.js', 'utf8')
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Armored Guard',
        removableLayerCandidates: [
          { description_en: 'bronze helmet', category: 'armor', bodySlot: 'head', evidenceBlockIds: [0] },
        ],
        equipmentReviewCandidates: [
          { label: 'diagnostic carried equipment', category: 'equipment_weapon_review', reviewStatus: 'diagnostic_only', evidenceBlockIds: [1] },
        ],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Armored Guard',
      base_styling_core_en: 'Armored Guard has a guarded silhouette.',
      styling_description_en: 'Armored Guard has a guarded silhouette.',
      default_outfit_state_en: '',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Armored Guard'], start_block_index: 0, end_block_index: 1 })],
  })
  const character = result.characters[0]
  assert.deepEqual(result.props, [])
  assert.match(character.removable_layers.map((layer) => layer.description_en).join(' | '), /bronze helmet/i)
  assert.doesNotMatch(character.removable_layers.map((layer) => layer.description_en).join(' | '), /diagnostic carried equipment/i)
  assert.match(character.equipmentReviewCandidates.map((candidate) => candidate.label).join(' | '), /diagnostic carried equipment/i)
  assert.ok(character.equipmentReviewCandidates.every((candidate) => candidate.reviewStatus === 'diagnostic_only'))
  assert.ok(character.equipmentReviewCandidates.every((candidate) => candidate.sourceEvidenceKind === 'structured_model_equipment_metadata'))
  assert.doesNotMatch(buildSheetPrompt(character, ['neutral'], 'webtoon'), /diagnostic carried equipment/i)

  assert.match(step3Source, /function buildCharacterRecord\(\{[\s\S]*equipmentReviewCandidates = \[\]/)
  assert.match(step3Source, /equipmentReviewCandidates:\s*Array\.isArray\(equipmentReviewCandidates\)\s*\?\s*equipmentReviewCandidates\.filter\(Boolean\)\s*:\s*\[\]/)
  assert.match(step3Source, /equipmentReviewCandidates:\s*Array\.isArray\(c\.equipmentReviewCandidates\)\s*\?\s*c\.equipmentReviewCandidates\s*:\s*\[\]/)
  assert.doesNotMatch(step5Source, /equipmentReviewCandidates/)
  assert.doesNotMatch(sheetPromptSource, /equipmentReviewCandidates/)
})

test('stabilizer keeps removable layer wording out of grounded base styling while preserving wardrobe notes', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Theo',
        firstAppearanceBlockId: 0,
        stable_silhouette_hint_en: 'mechanic uniform, work coat',
        stableSilhouetteEvidenceBlockIds: [0, 6],
        recurringDefaultCandidates: [{
          description_en: 'Theo wears a faded mechanic uniform.',
          evidenceBlockIds: [0],
        }],
        removableLayerCandidates: [{
          layer_id: 'gray_work_coat',
          description_en: 'a gray work coat',
          category: 'outerwear',
          evidenceBlockIds: [6],
        }],
        activationStateCandidates: [{
          state_id: 'theo_coat_on',
          description_en: 'Theo puts on a gray work coat over his mechanic uniform.',
          related_layer_id: 'gray_work_coat',
          state_type: 'put_on',
          transitionBlockIds: [6],
        }],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Theo',
      base_styling_core_en: 'Theo wears a faded mechanic uniform with a gray work coat.',
      styling_description_en: 'Theo wears a faded mechanic uniform with a gray work coat.',
      default_outfit_state_en: 'Theo wears a faded mechanic uniform.',
      removable_layers: [{
        layer_id: 'gray_work_coat',
        description_en: 'a gray work coat',
        category: 'outerwear',
      }],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Theo'], start_block_index: 0, end_block_index: 6 })],
  })

  const character = result.characters[0]
  const projectionText = [
    character.characterSheetVariantProjection?.primaryHeadline,
    character.characterSheetVariantProjection?.reviewDisplay,
    character.characterSheetVariantProjection?.canonicalInternalView?.selectedValue,
  ].filter(Boolean).join(' ')
  assert.match(character.sheet_grounded_styling_en, /mechanic uniform/i)
  assert.doesNotMatch(character.sheet_grounded_styling_en, /work coat/i)
  assert.match([character.sheet_grounded_styling_en, projectionText].join(' '), /faded mechanic uniform|mechanic uniform/i)
  assert.match(character.sheet_wardrobe_notes_en, /gray work coat/i)
  assert.equal(character.removable_layers.length, 1)
  assert.match(character.removable_layers[0].description_en, /gray work coat/i)
  assert.doesNotMatch(projectionText, /gray work coat|work coat/i)
  assert.equal(character.characterSheetAuthorityV2?.styling?.selectedValue || '', '')
  assert.equal(character.characterSheetAuthorityV2?.styling?.approvedPrompt || '', '')
  assert.equal(character.characterSheetAuthorityV2?.styling?.legacyFields?.base_styling_core_en || '', '')
})

test('styling projection display dedupes repeated color tokens across merged axes', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Mina',
        firstAppearanceBlockId: 0,
        stable_hair_hint_en: '',
        stable_silhouette_hint_en: 'black black dress with a soft A-line silhouette',
        stableSilhouetteEvidenceBlockIds: [1],
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Mina',
      base_styling_core_en: 'black black dress with a soft A-line silhouette',
      styling_description_en: 'black black dress with a soft A-line silhouette',
      default_outfit_state_en: '',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Mina'], start_block_index: 0, end_block_index: 1 })],
  })

  const projection = result.characters[0].characterSheetVariantProjection || {}
  const displayText = [
    projection.primaryHeadline,
    projection.reviewDisplay,
    projection.detectedState?.stylingSummary,
    projection.canonicalState?.selectedValue,
  ].filter(Boolean).join(' ')
  assert.doesNotMatch(displayText, /\bblack\s+black\b/i)
  assert.match(displayText, /black dress/i)
})

test('v2 generated authority prose cleanup dedupes seams without changing approval source', () => {
  const character = {
    id: 'char_prose_cleanup',
    name: 'Mina',
    characterSheetPrincipleState: { detailTier: 'A' },
    base_styling_core_en: [
      'Long long black hair.',
      'Long black hair.',
      'Black black dress with a soft A-line silhouette, black dress with a soft A-line silhouette.',
      'navy palette and and',
    ].join(' '),
    stylingAuthorityCandidateMeta: {
      sourceBacked: true,
      fallbackKind: 'none',
      sourcePass: 'pass_2_character_synthesis',
      sourceKind: 'grounded_synthesis',
      acceptedSlotDerived: true,
      projectionDerived: false,
      creativeDerived: false,
      sourceBackedAxes: {
        hairAxis: true,
        garmentOrSilhouetteAxis: true,
        paletteOrInvariantAxis: true,
      },
    },
  }

  const materialized = materializeCharacterSheetAuthority(character, { detailTier: 'A' })
  assert.equal(materialized.stylingDecision.selectedSource, 'detected_state')
  assert.equal(materialized.stylingDecision.lifecycle, 'approved')
  assert.doesNotMatch(materialized.approvedPrompt.styling, /\b(long|black|and)\s+\1\b/i)
  assert.doesNotMatch(materialized.approvedPrompt.styling, /black dress[^.]*black dress/i)
  assert.match(materialized.approvedPrompt.styling, /black hair/i)
  assert.match(materialized.approvedPrompt.styling, /A-line silhouette/i)
  assert.match(materialized.approvedPrompt.styling, /navy palette/i)
})

test('manual authority prose is preserved when displayed or reopened for editing', () => {
  const manualStyling = 'Black black armor with with bronze trim.'
  const character = {
    id: 'char_manual_prose',
    name: 'Goliath',
    manualOverrides: { styling: manualStyling },
    manualOverridesMeta: { styling: { source: 'user_edit' } },
    characterSheetVariantProjection: {
      selectedSource: 'manual_override',
      selectedValue: manualStyling,
      userFacingDetailView: manualStyling,
    },
  }

  const materialized = materializeCharacterSheetAuthority(character, { detailTier: 'A' })
  assert.equal(materialized.stylingDecision.selectedSource, 'manual_override')
  assert.equal(materialized.approvedPrompt.styling, manualStyling)
  assert.equal(getCharacterSheetDisplayStyling(character), manualStyling)
  assert.equal(getCharacterSheetReviewStylingDisplay(character), manualStyling)
  assert.equal(getCharacterSheetEditStylingInitialValue(character), manualStyling)
  assert.equal(getCharacterSheetApprovedStylingProse(character), manualStyling)
})

test('creative draft read helper cleans review-only prose without promoting it', () => {
  const character = {
    id: 'char_creative_prose',
    name: 'Mina',
    characterSheetCreativeDrafts: {
      schemaVersion: 'creative_drafts_v1',
      characterId: 'char_creative_prose',
      characterName: 'Mina',
      styling: {
        primaryReviewCandidateId: 'styling_repeat',
        candidates: [{
          candidateId: 'styling_repeat',
          slot: 'styling',
          candidateStatus: 'review_only',
          authorityLevel: 'non_canonical',
          sourceKind: 'creative_generation',
          sourcePass: CREATIVE_STYLING_LANE_PASS_ID,
          approvalBlockers: ['review_required'],
          value: {
            detailText: 'Soft soft hair, fitted dress silhouette, navy palette.',
            stylingSlots: {},
          },
          views: {
            reviewSummary: 'Soft soft hair. Soft hair. fitted fitted dress silhouette and and navy palette.',
          },
        }],
      },
      biometric: { candidates: [], primaryReviewCandidateId: '' },
      fullCharacter: { candidates: [], primaryReviewCandidateId: '' },
      diagnostics: { blockedFromAuthority: true },
    },
  }

  const draft = getCreativeDraftPrimaryReviewCandidate(character, 'styling', { detailTier: 'A' })
  const materialized = materializeCharacterSheetAuthority(character, { detailTier: 'A' })
  assert.equal(draft.hasUsefulPrimaryCandidate, true)
  assert.doesNotMatch(draft.reviewSummary, /\b(soft|fitted|and)\s+\1\b/i)
  assert.doesNotMatch(draft.reviewSummary, /Soft hair[^.]*Soft hair/i)
  assert.match(draft.reviewSummary, /dress silhouette/i)
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
})

test('stabilizer replaces directorial base phrasing with stable hair and silhouette anchors', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        biometric_hint_en: 'A young woman with a quiet expression.',
        stable_hair_hint_en: 'She has shoulder-length dark brown hair styled in soft waves.',
        stable_silhouette_hint_en: 'Her stable silhouette is a sleeveless cream midi dress with a soft A-line silhouette.',
        stable_footwear_hint_en: '',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: 'A young woman with a quiet expression.',
      base_styling_core_en: 'Hair that moves with the wind. Sleeveless dress.',
      default_outfit_state_en: '',
      styling_description_en: 'Hair that moves with the wind. Sleeveless dress.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [],
  })

  const base = result.characters[0].base_styling_core_en
  assert.match(base, /shoulder-length dark brown hair/i)
  assert.match(base, /sleeveless cream midi dress/i)
  assert.doesNotMatch(base, /moves with the wind/i)
})

test('stabilizer collapses action-form and state-form cardigan candidates into one canonical wardrobe variant', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        biometric_hint_en: 'A young woman with a quiet expression.',
        stable_hair_hint_en: 'She has shoulder-length dark brown hair.',
        stable_silhouette_hint_en: 'Her stable silhouette is a soft sleeveless cream dress.',
        stable_footwear_hint_en: '',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [{
          layer_id: 'ella_cardigan',
          description_en: 'A light pink cardigan.',
          category: 'outerwear',
          evidenceBlockIds: [4, 5, 6],
          quoteSnippets: ['light pink cardigan'],
        }],
        activationStateCandidates: [{
          state_id: 'ella_cardigan_state',
          state_label: 'Ella with Light Pink Cardigan',
          description_en: 'Ella puts on a light pink cardigan over her cream dress.',
          related_layer_id: 'ella_cardigan',
          state_type: 'persistent_after_transition',
          transitionBlockIds: [4],
          carryBlockIds: [5, 6],
          quoteSnippets: ['puts on the light pink cardigan'],
        }],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: 'A young woman with a quiet expression.',
      base_styling_core_en: 'She has shoulder-length dark brown hair and a soft sleeveless cream dress.',
      default_outfit_state_en: '',
      styling_description_en: 'She has shoulder-length dark brown hair and a soft sleeveless cream dress.',
      removable_layers: [],
      generated_variants: [{
        variant_id: 'ella_puts_on_cardigan',
        variant_name: 'Ella puts on a light pink cardigan',
        description_en: 'Ella puts on a light pink cardigan over her cream dress.',
        activationEvidence: { locationIds: ['quiet_room'], timeOfDay: ['dawn'], keywords: ['morning'], continuityModes: [], priority: 0.9 },
        evidenceScenes: ['scene_4'],
        generatedBy: 'auto',
        generationConfidence: 0.8,
      }],
      emotions_detected: [],
    }],
    scenes: [
      createScene({ id: 'scene_4', characters: ['Ella'], text: 'Ella puts on a light pink cardigan.', setting: 'Quiet Room', timeOfDay: 'dawn', start_block_index: 4, end_block_index: 4 }),
      createScene({ id: 'scene_5', characters: ['Ella'], text: 'Ella runs while holding the cardigan closed.', setting: 'Street', timeOfDay: 'morning', continuityMode: 'start_of_day', start_block_index: 5, end_block_index: 5 }),
      createScene({ id: 'scene_6', characters: ['Ella'], text: 'Ella still wears the cardigan.', setting: 'Dock', timeOfDay: 'morning', continuityMode: 'start_of_day', start_block_index: 6, end_block_index: 6 }),
    ],
  })

  const variants = result.characters[0].generated_variants
  assert.equal(variants.length, 1)
  assert.equal(variants[0].variant_name, 'Ella with Light Pink Cardigan')
  assert.doesNotMatch(variants[0].description_en, /puts on/i)
})

test('stabilizer keeps sister base in the green-dress family and excludes coat from base anchors', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Sister',
        biometric_hint_en: 'A composed woman.',
        stable_hair_hint_en: 'She has long straight dark brown hair.',
        stable_silhouette_hint_en: 'Her stable silhouette is an elegant long-sleeved midi dress with a subtle A-line silhouette.',
        stable_footwear_hint_en: '',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          candidate_id: 'sister_green_dress',
          description_en: 'An elegant, long-sleeved midi-length dress in deep forest green with a subtle A-line silhouette.',
          evidenceBlockIds: [0, 1, 2],
          quoteSnippets: ['forest green dress'],
        }],
        removableLayerCandidates: [{
          layer_id: 'sister_coat',
          description_en: 'A beige coat.',
          category: 'outerwear',
          evidenceBlockIds: [6],
          quoteSnippets: ['woman in a coat'],
        }],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Sister',
      biometric_description_en: 'A composed woman.',
      base_styling_core_en: 'A woman with medium-length hair, wearing a coat.',
      default_outfit_state_en: '',
      styling_description_en: 'A woman with medium-length hair, wearing a coat.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [
      createScene({ id: 'scene_1', characters: ['Sister'], start_block_index: 0, end_block_index: 0 }),
      createScene({ id: 'scene_2', characters: ['Sister'], start_block_index: 1, end_block_index: 1 }),
      createScene({ id: 'scene_3', characters: ['Sister'], start_block_index: 2, end_block_index: 2 }),
      createScene({ id: 'scene_7', characters: ['Sister'], start_block_index: 6, end_block_index: 6 }),
    ],
  })

  const character = result.characters[0]
  assert.match(character.base_styling_core_en, /long straight dark brown hair/i)
  assert.match(character.base_styling_core_en, /dress/i)
  assert.doesNotMatch(character.base_styling_core_en, /coat/i)
  assert.match(character.default_outfit_state_en, /forest green/i)
})

test('stabilizer derives activation evidence from scene metadata instead of vague generic wording', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        biometric_hint_en: '',
        stable_hair_hint_en: 'She has shoulder-length dark brown hair.',
        stable_silhouette_hint_en: 'Her stable silhouette is a soft sleeveless cream dress.',
        stable_footwear_hint_en: '',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [{
          layer_id: 'ella_cardigan',
          description_en: 'A light pink cardigan.',
          category: 'outerwear',
          evidenceBlockIds: [4, 5, 6],
          quoteSnippets: ['light pink cardigan'],
        }],
        activationStateCandidates: [{
          state_id: 'ella_cardigan_state',
          state_label: 'Ella with Cardigan',
          description_en: 'Ella wears a light pink cardigan over her cream dress.',
          related_layer_id: 'ella_cardigan',
          state_type: 'persistent_after_transition',
          transitionBlockIds: [4],
          carryBlockIds: [5, 6],
          quoteSnippets: ['morning', 'dressing up', 'persistent state', 'puts on the light pink cardigan'],
        }],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: '',
      base_styling_core_en: 'She has shoulder-length dark brown hair and a soft sleeveless cream dress.',
      default_outfit_state_en: '',
      styling_description_en: 'She has shoulder-length dark brown hair and a soft sleeveless cream dress.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [
      createScene({ id: 'scene_4', characters: ['Ella'], text: 'Ella puts on a light pink cardigan.', setting: 'Quiet Room', timeOfDay: 'dawn', start_block_index: 4, end_block_index: 4 }),
      createScene({ id: 'scene_5', characters: ['Ella'], text: 'Ella still wears the cardigan while hurrying onward.', setting: 'Street', timeOfDay: 'morning', continuityMode: 'start_of_day', start_block_index: 5, end_block_index: 5 }),
      createScene({ id: 'scene_6', characters: ['Ella'], text: 'Ella reaches the dock in the cardigan.', setting: 'Dock', timeOfDay: 'morning', continuityMode: 'start_of_day', start_block_index: 6, end_block_index: 6 }),
    ],
  })

  const evidence = result.characters[0].generated_variants[0].activationEvidence
  assert.deepEqual(evidence.locationIds, ['quiet_room'])
  assert.deepEqual(evidence.timeOfDay, ['dawn'])
  assert.ok(evidence.keywords.includes('light pink cardigan'))
  assert.ok(!evidence.keywords.includes('morning'))
  assert.ok(!evidence.keywords.includes('dressing up'))
  assert.ok(!evidence.keywords.includes('persistent state'))
})

test('stabilizer does not use ambiguous shared-scene coat wording as sister base evidence and can fall back to prior authority', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: 'Ella',
          roleAliases: ['엘라'],
          biometric_hint_en: '',
          stable_hair_hint_en: 'She has shoulder-length dark brown hair.',
          stableHairEvidenceBlockIds: [0],
          stable_silhouette_hint_en: 'Her stable silhouette is a sleeveless cream midi dress with a soft A-line silhouette.',
          stableSilhouetteEvidenceBlockIds: [0, 1, 2],
          stable_footwear_hint_en: '',
          stableFootwearEvidenceBlockIds: [],
          firstAppearanceBlockId: 0,
          recurringDefaultCandidates: [],
          removableLayerCandidates: [{
            layer_id: 'ella_cardigan',
            description_en: 'A light pink cardigan.',
            category: 'outerwear',
            evidenceBlockIds: [4, 5, 6],
            quoteSnippets: ['연분홍 카디건'],
          }],
          activationStateCandidates: [{
            state_id: 'ella_cardigan_on',
            state_label: 'Ella with Light Pink Cardigan',
            description_en: 'Ella wears a light pink cardigan over her cream dress.',
            related_layer_id: 'ella_cardigan',
            state_type: 'persistent_after_transition',
            transitionBlockIds: [4],
            carryBlockIds: [5, 6],
            quoteSnippets: ['엘라는 연분홍 카디건을 집어 들어 급히 걸친다.'],
            ownerStatus: 'owned',
          }],
        },
        {
          name: 'Sister',
          roleAliases: ['언니'],
          biometric_hint_en: '',
          stable_hair_hint_en: '',
          stableHairEvidenceBlockIds: [],
          stable_silhouette_hint_en: '',
          stableSilhouetteEvidenceBlockIds: [],
          stable_footwear_hint_en: '',
          stableFootwearEvidenceBlockIds: [],
          firstAppearanceBlockId: 6,
          recurringDefaultCandidates: [{
            candidate_id: 'sister_coat_default',
            description_en: 'A woman wearing a coat.',
            evidenceBlockIds: [6],
            quoteSnippets: ['코트를 입은 여자가 서 있다.'],
          }],
          removableLayerCandidates: [{
            layer_id: 'sister_coat',
            description_en: 'A beige coat.',
            category: 'outerwear',
            evidenceBlockIds: [6],
            quoteSnippets: ['코트를 입은 여자가 서 있다.'],
          }],
          activationStateCandidates: [],
        },
      ],
      places: [],
      props: [],
    },
    characterDrafts: [
      {
        name: 'Ella',
        biometric_description_en: '',
        base_styling_core_en: 'Shoulder-length dark hair. A sleeveless midi dress with a soft A-line silhouette.',
        default_outfit_state_en: '',
        styling_description_en: 'Shoulder-length dark hair. A sleeveless midi dress with a soft A-line silhouette.',
        removable_layers: [],
        generated_variants: [],
        emotions_detected: [],
      },
      {
        name: 'Sister',
        biometric_description_en: '',
        base_styling_core_en: 'A woman with medium-length hair, wearing a coat.',
        default_outfit_state_en: '',
        styling_description_en: 'A woman with medium-length hair, wearing a coat.',
        removable_layers: [],
        generated_variants: [],
        emotions_detected: [],
      },
    ],
    existingCharacterPriors: [
      {
        name: '엘라',
        base_styling_core_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress with a soft A-line silhouette.',
        characterSheetVariantProjection: {
          selectedSource: 'trusted_prior',
          selectedValue: 'Shoulder-length dark brown hair and a sleeveless cream midi dress with a soft A-line silhouette.',
          lifecycle: 'approved',
        },
        default_outfit_state_en: '',
        removable_layers: [{ layer_id: 'ella_cardigan', description_en: 'A light pink cardigan.' }],
        generated_variants: [],
      },
      {
        name: '언니',
        base_styling_core_en: 'Long straight dark brown hair and an elegant deep forest green long-sleeved midi dress with a subtle A-line silhouette.',
        characterSheetVariantProjection: {
          selectedSource: 'trusted_prior',
          selectedValue: 'Long straight dark brown hair and an elegant deep forest green long-sleeved midi dress with a subtle A-line silhouette.',
          lifecycle: 'approved',
        },
        default_outfit_state_en: '',
        removable_layers: [{ layer_id: 'sister_coat', description_en: 'A long dark navy wool coat.' }],
        generated_variants: [],
      },
    ],
    scenes: [
      createScene({ id: 'scene_1', characters: ['엘라'], start_block_index: 0, end_block_index: 0, text: '엘라는 잠에서 막 깬 얼굴로 편지를 내려다본다.' }),
      createScene({ id: 'scene_4', characters: ['엘라'], start_block_index: 4, end_block_index: 4, text: '엘라는 연분홍 카디건을 집어 들어 급히 걸친다.' }),
      createScene({ id: 'scene_5', characters: ['엘라'], start_block_index: 5, end_block_index: 5, text: '다른 손으로는 카디건 자락을 붙잡고 있다.' }),
      createScene({ id: 'scene_6', characters: ['엘라'], start_block_index: 6, end_block_index: 6, text: '사진을 카디건 안쪽 주머니에 넣는다.' }),
      createScene({ id: 'scene_7', characters: ['엘라', '언니'], start_block_index: 7, end_block_index: 7, text: '물가에는 작은 배 한 척이 있고, 그 위에는 코트를 입은 여자가 서 있다. 엘라는 그 여자를 향해 달려간다.' }),
    ],
  })

  const ella = result.characters.find((character) => [character.name, ...(character.roleAliases || [])].includes('Ella'))
  const sister = result.characters.find((character) => [character.name, ...(character.roleAliases || [])].includes('Sister'))
  assert.ok(ella)
  assert.ok(sister)
  assert.ok(ella.base_styling_core_en.length > 0)
  assert.equal(ella.removable_layers.filter((layer) => /cardigan/i.test(layer.description_en)).length, 1)
  assert.equal(ella.generated_variants.filter((variant) => /cardigan/i.test(`${variant.variant_name} ${variant.description_en}`)).length, 1)
  assert.equal(ella.generated_variants.filter((variant) => /without/i.test(`${variant.variant_name} ${variant.description_en}`)).length, 0)
  assert.match(sister.base_styling_core_en, /forest green|midi dress|long-sleeved/i)
  assert.doesNotMatch(sister.base_styling_core_en, /coat/i)
  assert.equal(sister.removable_layers.filter((layer) => /coat/i.test(layer.description_en)).length, 1)
  assert.equal(sister.generated_variants.length, 0)
})

test('stabilizer suppresses pronoun-only cross-character wardrobe bleed in shared scenes', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Jisoo',
        roleAliases: ['지수'],
        biometric_hint_en: '',
        stable_hair_hint_en: '',
        stableHairEvidenceBlockIds: [],
        stable_silhouette_hint_en: '',
        stableSilhouetteEvidenceBlockIds: [],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 1,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [{
          layer_id: 'blue_scarf',
          description_en: 'A blue scarf.',
          category: 'outerwear',
          evidenceBlockIds: [1],
          quoteSnippets: ['그녀는 파란 스카프를 고쳐 맨다.'],
        }],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Jisoo',
      biometric_description_en: '',
      base_styling_core_en: 'Short dark hair and a simple charcoal coat.',
      default_outfit_state_en: '',
      styling_description_en: 'Short dark hair and a simple charcoal coat.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [
      createScene({
        id: 'shared_scene',
        characters: ['민아', '지수'],
        start_block_index: 1,
        end_block_index: 1,
        text: '민아와 지수는 마주 선다. 그녀는 파란 스카프를 고쳐 맨다.',
      }),
    ],
  })

  const character = result.characters[0]
  assert.equal(character.removable_layers.length, 0)
  assert.equal(character.generated_variants.length, 0)
})

test('stabilizer preserves an existing character prior when live evidence omits that character entirely', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        roleAliases: ['엘라'],
        biometric_hint_en: '',
        stable_hair_hint_en: 'She has shoulder-length dark brown hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'Her stable silhouette is a sleeveless cream midi dress.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: '',
      base_styling_core_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      default_outfit_state_en: '',
      styling_description_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    existingCharacterPriors: [{
      name: '언니',
      base_styling_core_en: 'Long straight dark brown hair and an elegant deep forest green long-sleeved midi dress with a subtle A-line silhouette.',
      characterSheetVariantProjection: {
        selectedSource: 'trusted_prior',
        selectedValue: 'Long straight dark brown hair and an elegant deep forest green long-sleeved midi dress with a subtle A-line silhouette.',
        lifecycle: 'approved',
      },
      default_outfit_state_en: '',
      removable_layers: [{ layer_id: 'sister_coat', description_en: 'A long dark navy wool coat.' }],
      generated_variants: [],
    }],
    scenes: [],
  })

  const sister = result.characters.find((character) => character.name === '언니')
  assert.ok(sister)
  assert.match(sister.base_styling_core_en, /forest green|midi dress|long-sleeved/i)
})

test('stabilizer suppresses prop-like removable layer candidates', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        biometric_hint_en: '',
        stable_hair_hint_en: 'She has shoulder-length dark brown hair.',
        stable_silhouette_hint_en: 'Her stable silhouette is a soft sleeveless cream dress.',
        stable_footwear_hint_en: '',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [{
          layer_id: 'hydrangea_bundle',
          description_en: 'A bundle of blue hydrangea flowers.',
          category: 'outerwear',
          evidenceBlockIds: [2],
          quoteSnippets: ['blue hydrangea'],
        }],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: '',
      base_styling_core_en: 'She has shoulder-length dark brown hair and a soft sleeveless cream dress.',
      default_outfit_state_en: '',
      styling_description_en: 'She has shoulder-length dark brown hair and a soft sleeveless cream dress.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [],
  })

  assert.equal(result.characters[0].removable_layers.length, 0)
})

test('stabilizer keeps carry-only sister coat removable without variant promotion', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Sister',
        biometric_hint_en: 'A composed woman.',
        stable_hair_hint_en: 'She has long straight dark brown hair.',
        stable_silhouette_hint_en: 'Her stable silhouette is an elegant midi dress.',
        stable_footwear_hint_en: '',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          candidate_id: 'sister_green_dress_default',
          description_en: 'An elegant forest-green long-sleeved midi dress.',
          evidenceBlockIds: [0, 1, 2],
          quoteSnippets: ['forest-green dress'],
        }],
        removableLayerCandidates: [{
          layer_id: 'sister_coat',
          description_en: 'A beige coat.',
          category: 'outerwear',
          evidenceBlockIds: [3, 4],
          quoteSnippets: ['beige coat'],
        }],
        activationStateCandidates: [{
          state_id: 'sister_coat_carry',
          state_label: 'Sister with Coat',
          description_en: 'Sister remains in the beige coat.',
          related_layer_id: 'sister_coat',
          state_type: 'persistent_after_transition',
          transitionBlockIds: [],
          carryBlockIds: [4],
          quoteSnippets: ['still in the coat'],
        }],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Sister',
      biometric_description_en: 'A composed woman.',
      base_styling_core_en: 'She has long straight dark brown hair and an elegant silhouette.',
      default_outfit_state_en: '',
      styling_description_en: 'She has long straight dark brown hair and an elegant silhouette.',
      removable_layers: [],
      generated_variants: [{
        variant_id: 'sister_with_coat',
        variant_name: 'With Coat',
        description_en: 'Wearing a beige coat over her dress.',
        related_layer_id: 'sister_coat',
      }],
      emotions_detected: [],
    }],
    scenes: [
      createScene({ id: 'scene_1', characters: ['Sister'], start_block_index: 0, end_block_index: 0 }),
      createScene({ id: 'scene_2', characters: ['Sister'], start_block_index: 1, end_block_index: 1 }),
      createScene({ id: 'scene_3', characters: ['Sister'], start_block_index: 2, end_block_index: 2 }),
      createScene({ id: 'scene_4', characters: ['Sister'], start_block_index: 3, end_block_index: 3 }),
      createScene({ id: 'scene_5', characters: ['Sister'], start_block_index: 4, end_block_index: 4 }),
    ],
  })

  const character = result.characters[0]
  assert.equal(character.default_outfit_state_en, 'An elegant forest-green long-sleeved midi dress.')
  assert.equal(character.removable_layers.length, 1)
  assert.equal(character.generated_variants.length, 0)
})

test('stabilizer merges a generic outerwear mention into the richer prior removable layer instead of duplicating it', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Sister',
        roleAliases: ['언니'],
        biometric_hint_en: '',
        stable_hair_hint_en: 'She has long straight dark brown hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'Her stable silhouette is an elegant long-sleeved midi dress.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [{
          layer_id: 'sister_coat_generic',
          description_en: 'A coat.',
          category: 'outerwear',
          evidenceBlockIds: [3],
          quoteSnippets: ['코트를 입은 여자가 서 있다'],
          ownerStatus: 'owned',
        }],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Sister',
      biometric_description_en: '',
      base_styling_core_en: 'She has long straight dark brown hair and an elegant long-sleeved midi dress.',
      default_outfit_state_en: '',
      styling_description_en: 'She has long straight dark brown hair and an elegant long-sleeved midi dress.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    existingCharacterPriors: [{
      name: '언니',
      base_styling_core_en: 'An elegant, long-sleeved midi-length dress in a deep forest green, with a subtle A-line silhouette. Her dark brown hair is long and straight, falling past her shoulders.',
      styling_description_en: 'An elegant, long-sleeved midi-length dress in a deep forest green, with a subtle A-line silhouette. Her dark brown hair is long and straight, falling past her shoulders.',
      characterSheetVariantProjection: {
        selectedSource: 'trusted_prior',
        selectedValue: 'An elegant, long-sleeved midi-length dress in a deep forest green, with a subtle A-line silhouette. Her dark brown hair is long and straight, falling past her shoulders.',
        lifecycle: 'approved',
      },
      removable_layers: [{
        layer_id: 'coat_01',
        description_en: 'A long, dark navy wool coat, tailored and reaching below the knee, with a simple collar.',
        category: 'outerwear',
      }],
    }],
    scenes: [createScene({ id: 'scene_7', characters: ['언니'] })],
  })

  const character = result.characters[0]
  assert.equal(character.removable_layers.length, 1)
  assert.match(character.removable_layers[0].description_en, /dark navy wool coat/i)
})

test('stabilizer prefers empty default outfit over a tautological base mirror', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        biometric_hint_en: '',
        stable_hair_hint_en: 'She has shoulder-length dark brown hair.',
        stable_silhouette_hint_en: 'Her stable silhouette is a soft sleeveless cream dress.',
        stable_footwear_hint_en: 'She usually wears simple flats.',
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: '',
      base_styling_core_en: 'She has shoulder-length dark brown hair. Her stable silhouette is a soft sleeveless cream dress. She usually wears simple flats.',
      default_outfit_state_en: 'She has shoulder-length dark brown hair and a soft sleeveless cream dress with simple flats.',
      styling_description_en: 'She has shoulder-length dark brown hair. Her stable silhouette is a soft sleeveless cream dress. She usually wears simple flats.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [],
  })

  assert.equal(result.characters[0].default_outfit_state_en, '')
})

test('stabilizer preserves owned wardrobe state candidates when live scenes omit block coverage', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        roleAliases: ['엘라'],
        biometric_hint_en: '',
        stable_hair_hint_en: '',
        stableHairEvidenceBlockIds: [],
        stable_silhouette_hint_en: 'A sleeveless cream dress.',
        stableSilhouetteEvidenceBlockIds: [3],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 2,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [{
          layer_id: 'ella_cardigan',
          description_en: 'A light pink cardigan.',
          category: 'outerwear',
          evidenceBlockIds: [23],
          quoteSnippets: ['연분홍 카디건을 집어 들어 급히 걸친다'],
          ownerStatus: 'owned',
        }],
        activationStateCandidates: [{
          state_id: 'ella_cardigan_on',
          state_label: 'Ella with Light Pink Cardigan',
          description_en: 'Ella wears a light pink cardigan over her sleeveless dress.',
          related_layer_id: 'ella_cardigan',
          state_type: 'put_on',
          transitionBlockIds: [23],
          carryBlockIds: [25, 26, 28],
          quoteSnippets: [
            '연분홍 카디건을 집어 들어 급히 걸친다',
            '다른 손으로는 카디건 자락을 붙잡고 있다',
          ],
          ownerStatus: 'owned',
        }],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: '',
      base_styling_core_en: 'She has shoulder-length soft dark brown waves and a simple sleeveless cream dress.',
      default_outfit_state_en: '',
      styling_description_en: 'She has shoulder-length soft dark brown waves and a simple sleeveless cream dress.',
      removable_layers: [{
        layer_id: 'ella_cardigan',
        description_en: 'A light pink cardigan.',
        category: 'outerwear',
        evidenceScenes: ['scene_4', 'scene_5'],
      }],
      generated_variants: [{
        variant_id: 'ella_cardigan_on',
        variant_name: 'Ella with Cardigan',
        description_en: 'Ella wears a light pink cardigan over her sleeveless dress.',
        related_layer_id: 'ella_cardigan',
      }],
      emotions_detected: [],
    }],
    scenes: [
      createScene({ id: 'scene_1', characters: ['Ella'] }),
      createScene({ id: 'scene_2', characters: ['Ella'] }),
      createScene({ id: 'scene_3', characters: ['Ella'] }),
    ],
  })

  const character = result.characters[0]
  assert.equal(character.removable_layers.length, 1)
  assert.equal(character.generated_variants.length, 1)
  assert.match(character.generated_variants[0].variant_name, /Ella with/i)
})

test('stabilizer canonicalizes alternate role labels back to the matched prior character name', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Older Sister',
        roleAliases: ['언니', 'Sister'],
        biometric_hint_en: '',
        stable_hair_hint_en: '',
        stableHairEvidenceBlockIds: [],
        stable_silhouette_hint_en: '',
        stableSilhouetteEvidenceBlockIds: [],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 39,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [{
          layer_id: 'sister_coat',
          description_en: 'A coat.',
          category: 'outerwear',
          evidenceBlockIds: [39],
          quoteSnippets: ['코트를 입은 여자가 서 있다'],
          ownerStatus: 'owned',
        }],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Older Sister',
      biometric_description_en: 'A woman with delicate features.',
      base_styling_core_en: '',
      default_outfit_state_en: '',
      styling_description_en: '',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    existingCharacterPriors: [{
      name: '언니',
      base_styling_core_en: 'An elegant, long-sleeved midi-length dress in a deep forest green, with a subtle A-line silhouette. Her dark brown hair is long and straight, falling past her shoulders.',
      styling_description_en: 'An elegant, long-sleeved midi-length dress in a deep forest green, with a subtle A-line silhouette. Her dark brown hair is long and straight, falling past her shoulders.',
      characterSheetVariantProjection: {
        selectedSource: 'trusted_prior',
        selectedValue: 'An elegant, long-sleeved midi-length dress in a deep forest green, with a subtle A-line silhouette. Her dark brown hair is long and straight, falling past her shoulders.',
        lifecycle: 'approved',
      },
      removable_layers: [{
        layer_id: 'coat_01',
        description_en: 'A long, dark navy wool coat, tailored and reaching below the knee, with a simple collar.',
        category: 'outerwear',
      }],
    }],
    scenes: [createScene({ id: 'scene_7', characters: ['언니'] })],
  })

  const character = result.characters[0]
  assert.equal(character.name, '언니')
  assert.match(character.base_styling_core_en, /forest green/i)
  assert.deepEqual(character.roleAliases, ['Older Sister', 'Sister'])
})

test('stabilizer preserves richer prior biometric authority over flatter draft wording', () => {
  const priorBiometric = 'Ella has a rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and a tiny nose and small mouth treated as minimal marks. She reads as a young adult with compact head-to-body proportions and a light, delicate build.'
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        biometric_hint_en: 'A young woman with delicate features.',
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
        ageBandHintEn: 'young adult',
        ageBandEvidenceBlockIds: [0],
        skinToneHintEn: '',
        skinToneEvidenceBlockIds: [],
        distinctiveMarkers: [],
        distinctiveMarkerEvidenceBlockIds: [],
        stable_hair_hint_en: 'She has shoulder-length dark brown hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'Her stable silhouette is a sleeveless cream midi dress.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: 'Ella has a soft, rounded face with large, wide-set eyes and delicate features. She has a light and compact build.',
      base_styling_core_en: 'She has shoulder-length dark brown hair and a sleeveless cream midi dress.',
      default_outfit_state_en: '',
      styling_description_en: 'She has shoulder-length dark brown hair and a sleeveless cream midi dress.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    existingCharacterPriors: [{
      name: 'Ella',
      biometric_description_en: priorBiometric,
      characterSheetBiometricProjection: {
        selectedSource: 'trusted_prior',
        selectedValue: priorBiometric,
        lifecycle: 'approved',
      },
      base_styling_core_en: 'She has shoulder-length dark brown hair and a sleeveless cream midi dress.',
      styling_description_en: 'She has shoulder-length dark brown hair and a sleeveless cream midi dress.',
      removable_layers: [],
      generated_variants: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Ella'], start_block_index: 0, end_block_index: 0 })],
  })

  const biometric = result.characters[0].biometric_description_en
  assert.match(biometric, /rounded-soft face geometry/i)
  assert.match(biometric, /large wide-set eyes/i)
  assert.match(biometric, /thin understated brows/i)
  assert.match(biometric, /tiny nose and small mouth/i)
  assert.match(biometric, /compact head-to-body proportions/i)
  assert.doesNotMatch(biometric, /young adult young adult|; child/i)
  assertBiometricSlotCoverage(biometric)
})

test('stabilizer lets a richer draft biometric replace a generic prior when slot coverage improves', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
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
        ageBandHintEn: 'young adult',
        ageBandEvidenceBlockIds: [0],
        skinToneHintEn: '',
        skinToneEvidenceBlockIds: [],
        distinctiveMarkers: [],
        distinctiveMarkerEvidenceBlockIds: [],
        stable_hair_hint_en: 'Shoulder-length dark brown hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'A sleeveless cream midi dress.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: 'She has rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and a tiny nose and small mouth treated as minimal marks. She reads as a young adult with compact head-to-body proportions and a light, delicate build.',
      biometricAuthorityCandidateMeta: {
        sourceBacked: true,
        derivedOnly: false,
        fallbackKind: 'none',
        sourcePass: 'pass_2_character_synthesis',
        sourceKind: 'grounded_synthesis',
        acceptedSlotDerived: true,
        projectionDerived: false,
        creativeDerived: false,
        sourceBackedAxes: {
          faceStructureAxis: true,
          featurePlacementAxis: true,
          bodyProportionAxis: true,
        },
      },
      base_styling_core_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      default_outfit_state_en: '',
      styling_description_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    existingCharacterPriors: [{
      name: 'Ella',
      biometric_description_en: 'A young adult female with a rounded, gentle face, wide-set eyes, and a light, delicate build.',
      base_styling_core_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      styling_description_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      removable_layers: [],
      generated_variants: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Ella'], start_block_index: 0, end_block_index: 0 })],
  })

  const biometric = result.characters[0].biometric_description_en
  assert.match(biometric, /rounded-soft face geometry/i)
  assert.match(biometric, /simplified planes/i)
  assert.match(biometric, /clean outlines and minimal internal detail/i)
  assert.match(biometric, /thin understated brows/i)
  assert.match(biometric, /tiny nose and small mouth/i)
  assert.match(biometric, /compact head-to-body proportions/i)
  assertBiometricSlotCoverage(biometric)
})

test('stabilizer preserves explicit recovered biometric slots over flatter prior prose', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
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
        stable_hair_hint_en: 'She has shoulder-length dark brown hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'Her stable silhouette is a sleeveless cream midi dress.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: 'She has a soft, rounded face with large, wide-set eyes and delicate features. She has a light and compact build.',
      biometricAuthorityCandidateMeta: {
        sourceBacked: true,
        derivedOnly: false,
        fallbackKind: 'none',
        sourcePass: 'pass_2_character_synthesis',
        sourceKind: 'grounded_synthesis',
        acceptedSlotDerived: true,
        projectionDerived: false,
        creativeDerived: false,
        sourceBackedAxes: {
          faceStructureAxis: true,
          featurePlacementAxis: true,
          bodyProportionAxis: true,
        },
      },
      faceStructureHintEn: 'rounded-soft face geometry with simplified planes',
      eyeConstructionHintEn: 'large wide-set eyes with clean outlines and minimal internal detail',
      browHintEn: 'thin understated brows',
      noseMouthHintEn: 'a tiny nose and small mouth treated as minimal marks',
      bodyFrameHintEn: 'compact head-to-body proportions with a light, delicate build',
      ageBandHintEn: 'young adult',
      skinToneHintEn: 'fair',
      distinctiveMarkers: [],
      base_styling_core_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      default_outfit_state_en: '',
      styling_description_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    existingCharacterPriors: [{
      name: 'Ella',
      biometric_description_en: 'A young adult female in her early twenties with a fair, soft complexion and a light, delicate build. She has a rounded, gentle face with wide-set dark brown eyes, a small nose, and a soft mouth, conveying an innocent and serene impression.',
      base_styling_core_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      styling_description_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      removable_layers: [],
      generated_variants: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Ella'], start_block_index: 0, end_block_index: 0 })],
  })

  const character = result.characters[0]
  const biometric = character.biometric_description_en
  assert.match(biometric, /rounded-soft face geometry/i)
  assert.match(biometric, /clean outlines and minimal internal detail/i)
  assert.match(biometric, /thin understated brows/i)
  assert.match(biometric, /tiny nose and small mouth/i)
  assert.match(biometric, /compact head-to-body proportions/i)
  assert.doesNotMatch(biometric, /rounded,\s*gentle face/i)
  assertBiometricSlotCoverage(biometric)
})

test('stabilizer preserves a rich draft biometric text instead of flattening it during recomposition', () => {
  const richDraft = 'Ella is a young adult female with a fair, soft complexion and a light, delicate build. She has a rounded-soft face geometry with simplified planes, large wide-set dark brown eyes with clean outlines and minimal internal detail, thin understated brows, a tiny nose, and a small mouth treated as minimal marks. Her head-to-body proportion is compact.'
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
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
        stable_hair_hint_en: 'She has shoulder-length dark brown hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'Her stable silhouette is a sleeveless cream midi dress.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: richDraft,
      biometricAuthorityCandidateMeta: {
        sourceBacked: true,
        derivedOnly: false,
        fallbackKind: 'none',
        sourcePass: 'pass_2_character_synthesis',
        sourceKind: 'grounded_synthesis',
        acceptedSlotDerived: true,
        projectionDerived: false,
        creativeDerived: false,
        sourceBackedAxes: {
          faceStructureAxis: true,
          featurePlacementAxis: true,
          bodyProportionAxis: true,
        },
      },
      base_styling_core_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      default_outfit_state_en: '',
      styling_description_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    existingCharacterPriors: [{
      name: 'Ella',
      biometric_description_en: 'A young adult female with a rounded, gentle face, wide-set eyes, and a light, delicate build.',
      base_styling_core_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      styling_description_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      removable_layers: [],
      generated_variants: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Ella'], start_block_index: 0, end_block_index: 0 })],
  })

  const character = result.characters[0]
  const biometric = character.biometric_description_en
  assert.match(biometric, /rounded-soft face geometry with simplified planes/i)
  assert.match(biometric, /thin understated brows/i)
  assert.match(biometric, /head-to-body proportion is compact/i)
  assert.doesNotMatch(biometric, /gentle face with wide-set dark brown eyes/i)
  assert.doesNotMatch(biometric, /complexion complexion/i)
  assertBiometricSlotCoverage(biometric)
})

test('stabilizer does not let unresolved identity evidence populate biometric slots', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        biometric_hint_en: '',
        faceStructureHintEn: 'A rounded-soft face geometry.',
        faceStructureEvidenceBlockIds: [],
        eyeConstructionHintEn: 'Large wide-set eyes with clean outlines and minimal internal detail.',
        eyeConstructionEvidenceBlockIds: [],
        browHintEn: 'Thin understated brows.',
        browEvidenceBlockIds: [],
        noseMouthHintEn: 'A tiny nose and small mouth treated as minimal marks.',
        noseMouthEvidenceBlockIds: [],
        facialFeatureHintEn: 'Large wide-set eyes with thin understated brows.',
        facialFeatureEvidenceBlockIds: [],
        bodyFrameHintEn: 'A light compact build.',
        bodyFrameEvidenceBlockIds: [],
        ageBandHintEn: '',
        ageBandEvidenceBlockIds: [],
        skinToneHintEn: '',
        skinToneEvidenceBlockIds: [],
        distinctiveMarkers: ['freckles'],
        distinctiveMarkerEvidenceBlockIds: [],
        stable_hair_hint_en: 'She has shoulder-length dark brown hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'Her stable silhouette is a sleeveless cream midi dress.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: 'A young woman.',
      base_styling_core_en: 'She has shoulder-length dark brown hair and a sleeveless cream midi dress.',
      default_outfit_state_en: '',
      styling_description_en: 'She has shoulder-length dark brown hair and a sleeveless cream midi dress.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Ella'], start_block_index: 0, end_block_index: 0 })],
  })

  const biometric = result.characters[0].biometric_description_en
  assert.doesNotMatch(biometric, /rounded-soft face geometry/i)
  assert.doesNotMatch(biometric, /large wide-set eyes/i)
  assert.doesNotMatch(biometric, /light compact build/i)
  assert.doesNotMatch(biometric, /freckles/i)
})

test('stabilizer rejects generic-only biometric output when owned slot-specific evidence exists', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        biometric_hint_en: 'A young adult woman.',
        faceStructureHintEn: 'A rounded-soft face geometry with simplified planes.',
        faceStructureEvidenceBlockIds: [0],
        eyeConstructionHintEn: 'Large wide-set eyes with clean outlines and minimal internal detail.',
        eyeConstructionEvidenceBlockIds: [0],
        browHintEn: 'Thin understated brows.',
        browEvidenceBlockIds: [0],
        noseMouthHintEn: 'A tiny nose and small mouth treated as minimal marks.',
        noseMouthEvidenceBlockIds: [0],
        facialFeatureHintEn: '',
        facialFeatureEvidenceBlockIds: [],
        bodyFrameHintEn: 'Compact head-to-body proportions with a light, delicate build.',
        bodyFrameEvidenceBlockIds: [0],
        ageBandHintEn: 'young adult',
        ageBandEvidenceBlockIds: [0],
        skinToneHintEn: '',
        skinToneEvidenceBlockIds: [],
        distinctiveMarkers: [],
        distinctiveMarkerEvidenceBlockIds: [],
        stable_hair_hint_en: 'Shoulder-length dark brown hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'A sleeveless cream midi dress.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: 'Ella has a soft, rounded face with delicate features. She has a light and compact build.',
      base_styling_core_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      default_outfit_state_en: '',
      styling_description_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Ella'], start_block_index: 0, end_block_index: 0 })],
  })

  const biometric = result.characters[0].biometric_description_en
  assert.match(biometric, /rounded-soft face geometry/i)
  assert.match(biometric, /clean outlines and minimal internal detail/i)
  assert.match(biometric, /thin understated brows/i)
  assert.match(biometric, /tiny nose and small mouth/i)
  assert.match(biometric, /compact head-to-body proportions/i)
  assert.match(biometric, /young adult/i)
  assertBiometricSlotCoverage(biometric)
})

test('stabilizer normalizes conflicting age-band strings to one canonical value', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        biometric_hint_en: 'A young adult woman.',
        faceStructureHintEn: 'A rounded-soft face geometry.',
        faceStructureEvidenceBlockIds: [0],
        eyeConstructionHintEn: 'Large wide-set eyes.',
        eyeConstructionEvidenceBlockIds: [0],
        browHintEn: 'Thin understated brows.',
        browEvidenceBlockIds: [0],
        noseMouthHintEn: 'A tiny nose and small mouth treated as minimal marks.',
        noseMouthEvidenceBlockIds: [0],
        facialFeatureHintEn: '',
        facialFeatureEvidenceBlockIds: [],
        bodyFrameHintEn: 'Compact head-to-body proportions with a light, delicate build.',
        bodyFrameEvidenceBlockIds: [0],
        ageBandHintEn: 'young adult',
        ageBandEvidenceBlockIds: [0],
        skinToneHintEn: '',
        skinToneEvidenceBlockIds: [],
        distinctiveMarkers: [],
        distinctiveMarkerEvidenceBlockIds: [],
        stable_hair_hint_en: 'Shoulder-length dark brown hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'A sleeveless cream dress.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: 'Ella is a young adult young adult; child with a rounded-soft face, wide-set eyes, thin brows, a tiny nose and small mouth, and a compact build.',
      base_styling_core_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      default_outfit_state_en: '',
      styling_description_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Ella'], start_block_index: 0, end_block_index: 0 })],
  })

  const biometric = result.characters[0].biometric_description_en
  assert.match(biometric, /\byoung adult\b/i)
  assert.doesNotMatch(biometric, /child/i)
  assert.doesNotMatch(biometric, /young adult young adult/i)
  assertBiometricSlotCoverage(biometric)
})

test('stabilizer treats recurrence alone as insufficient for default outfit when removable contradiction exists', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Mina',
        biometric_hint_en: 'A young woman.',
        faceStructureHintEn: '',
        faceStructureEvidenceBlockIds: [],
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
        stable_hair_hint_en: 'She has long straight dark hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'Her stable silhouette is an elegant midi dress.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          candidate_id: 'mina_coat_default',
          description_en: 'A beige coat.',
          evidenceBlockIds: [0, 1, 2],
          quoteSnippets: ['beige coat'],
        }],
        removableLayerCandidates: [{
          layer_id: 'mina_coat',
          description_en: 'A beige coat.',
          category: 'outerwear',
          evidenceBlockIds: [0, 1, 2],
          quoteSnippets: ['beige coat'],
        }],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Mina',
      biometric_description_en: 'A young woman.',
      base_styling_core_en: 'She has long straight dark hair and an elegant midi dress.',
      default_outfit_state_en: '',
      styling_description_en: 'She has long straight dark hair and an elegant midi dress.',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [
      createScene({ id: 'scene_1', characters: ['Mina'], start_block_index: 0, end_block_index: 0 }),
      createScene({ id: 'scene_2', characters: ['Mina'], start_block_index: 1, end_block_index: 1 }),
      createScene({ id: 'scene_3', characters: ['Mina'], start_block_index: 2, end_block_index: 2 }),
    ],
  })

  assert.equal(result.characters[0].default_outfit_state_en, '')
})

test('stabilizer prevents two principal characters from collapsing to the same biometric template when priors differ', () => {
  const sharedTemplate = 'She has rounded-soft face geometry with simplified planes, large wide-set dark brown eyes with clean outlines and minimal internal detail, thin understated brows, and a tiny nose and small mouth treated as minimal marks. She reads as a young adult with fair, soft complexion and compact head-to-body proportions with a light, delicate build.'
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: 'Ella',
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
          stable_hair_hint_en: 'Shoulder-length dark brown hair.',
          stableHairEvidenceBlockIds: [0],
          stable_silhouette_hint_en: 'A sleeveless cream midi dress.',
          stableSilhouetteEvidenceBlockIds: [0],
          stable_footwear_hint_en: '',
          stableFootwearEvidenceBlockIds: [],
          firstAppearanceBlockId: 0,
          recurringDefaultCandidates: [],
          removableLayerCandidates: [],
          activationStateCandidates: [],
        },
        {
          name: 'Sister',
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
          stable_hair_hint_en: 'Long straight dark brown hair.',
          stableHairEvidenceBlockIds: [1],
          stable_silhouette_hint_en: 'An elegant forest-green long-sleeved midi dress with a subtle A-line silhouette.',
          stableSilhouetteEvidenceBlockIds: [1],
          stable_footwear_hint_en: '',
          stableFootwearEvidenceBlockIds: [],
          firstAppearanceBlockId: 1,
          recurringDefaultCandidates: [],
          removableLayerCandidates: [{
            layer_id: 'sister_coat',
            description_en: 'A dark coat.',
            category: 'outerwear',
            evidenceBlockIds: [2],
            quoteSnippets: ['coat'],
          }],
          activationStateCandidates: [],
        },
      ],
      places: [],
      props: [],
    },
    characterDrafts: [
      {
        name: 'Ella',
        biometric_description_en: sharedTemplate,
        faceStructureHintEn: 'rounded-soft face geometry with simplified planes',
        eyeConstructionHintEn: 'large wide-set dark brown eyes with clean outlines and minimal internal detail',
        browHintEn: 'thin understated brows',
        noseMouthHintEn: 'a tiny nose and small mouth treated as minimal marks',
        bodyFrameHintEn: 'compact head-to-body proportions with a light, delicate build',
        ageBandHintEn: 'young adult',
        skinToneHintEn: 'fair, soft complexion',
        base_styling_core_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
        styling_description_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
        default_outfit_state_en: '',
        removable_layers: [],
        generated_variants: [],
        emotions_detected: [],
      },
      {
        name: 'Sister',
        biometric_description_en: sharedTemplate,
        faceStructureHintEn: 'rounded-soft face geometry with simplified planes',
        eyeConstructionHintEn: 'large wide-set dark brown eyes with clean outlines and minimal internal detail',
        browHintEn: 'thin understated brows',
        noseMouthHintEn: 'a tiny nose and small mouth treated as minimal marks',
        bodyFrameHintEn: 'compact head-to-body proportions with a light, delicate build',
        ageBandHintEn: 'adult',
        skinToneHintEn: 'fair, soft complexion',
        base_styling_core_en: 'Long straight dark brown hair and an elegant forest-green long-sleeved midi dress.',
        styling_description_en: 'Long straight dark brown hair and an elegant forest-green long-sleeved midi dress.',
        default_outfit_state_en: '',
        removable_layers: [],
        generated_variants: [],
        emotions_detected: [],
      },
    ],
    existingCharacterPriors: [
      {
        name: 'Ella',
        biometric_description_en: 'Ella has a rounded-soft face geometry with simplified planes, large wide-set dark brown eyes with clean outlines and minimal internal detail, thin understated brows, and a tiny nose and small mouth treated as minimal marks. She reads as a young adult with fair, soft complexion and compact head-to-body proportions with a light, delicate build.',
        base_styling_core_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
        styling_description_en: 'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
        removable_layers: [],
        generated_variants: [],
      },
      {
        name: 'Sister',
        biometric_description_en: 'Sister has a longer oval face with a calmer jawline. She has narrower almond eyes with heavier lids, soft straight brows, and a neat short nose with a firmer mouth line. She reads as an adult with longer head-to-body proportions and a taller frame.',
        base_styling_core_en: 'Long straight dark brown hair and an elegant forest-green long-sleeved midi dress.',
        styling_description_en: 'Long straight dark brown hair and an elegant forest-green long-sleeved midi dress.',
        removable_layers: [{ layer_id: 'sister_coat', description_en: 'A dark coat.', category: 'outerwear' }],
        generated_variants: [],
      },
    ],
    scenes: [
      createScene({ id: 'scene_1', characters: ['Ella'], start_block_index: 0, end_block_index: 0 }),
      createScene({ id: 'scene_2', characters: ['Sister'], start_block_index: 1, end_block_index: 1 }),
      createScene({ id: 'scene_3', characters: ['Sister'], start_block_index: 2, end_block_index: 2 }),
    ],
  })

  const ella = result.characters.find((character) => character.name === 'Ella')
  const sister = result.characters.find((character) => character.name === 'Sister')
  assert.ok(ella)
  assert.ok(sister)
  assertBiometricSlotCoverage(ella.biometric_description_en)
  assertBiometricSignaturesDiffer(ella.biometric_description_en, sister.biometric_description_en)
  assert.match(sister.biometric_description_en, /narrower almond eyes|soft straight brows|firmer mouth line/i)
})

test('slot differences are reflected in final biometric wording rather than collapsing to one beauty template', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: 'Lead One',
          biometric_hint_en: '',
          faceStructureHintEn: 'rounded-soft face geometry with simplified planes',
          faceStructureEvidenceBlockIds: [0],
          eyeConstructionHintEn: 'large wide-set eyes with clean outlines and minimal internal detail',
          eyeConstructionEvidenceBlockIds: [0],
          browHintEn: 'thin understated brows',
          browEvidenceBlockIds: [0],
          noseMouthHintEn: 'a tiny nose and small mouth treated as minimal marks',
          noseMouthEvidenceBlockIds: [0],
          facialFeatureHintEn: '',
          facialFeatureEvidenceBlockIds: [],
          bodyFrameHintEn: 'compact head-to-body proportions with a light, delicate build',
          bodyFrameEvidenceBlockIds: [0],
          ageBandHintEn: 'young adult',
          ageBandEvidenceBlockIds: [0],
          skinToneHintEn: '',
          skinToneEvidenceBlockIds: [],
          distinctiveMarkers: [],
          distinctiveMarkerEvidenceBlockIds: [],
          stable_hair_hint_en: 'Short dark hair.',
          stableHairEvidenceBlockIds: [0],
          stable_silhouette_hint_en: 'A fitted dark dress.',
          stableSilhouetteEvidenceBlockIds: [0],
          stable_footwear_hint_en: '',
          stableFootwearEvidenceBlockIds: [],
          firstAppearanceBlockId: 0,
          recurringDefaultCandidates: [],
          removableLayerCandidates: [],
          activationStateCandidates: [],
        },
        {
          name: 'Lead Two',
          biometric_hint_en: '',
          faceStructureHintEn: 'a longer oval face with a tapered chin',
          faceStructureEvidenceBlockIds: [1],
          eyeConstructionHintEn: 'narrower almond eyes with heavier lids',
          eyeConstructionEvidenceBlockIds: [1],
          browHintEn: 'soft straight brows',
          browEvidenceBlockIds: [1],
          noseMouthHintEn: 'a compact nose-mouth grouping with a short philtrum',
          noseMouthEvidenceBlockIds: [1],
          facialFeatureHintEn: '',
          facialFeatureEvidenceBlockIds: [],
          bodyFrameHintEn: 'a taller narrow-shouldered frame',
          bodyFrameEvidenceBlockIds: [1],
          ageBandHintEn: 'adult',
          ageBandEvidenceBlockIds: [1],
          skinToneHintEn: '',
          skinToneEvidenceBlockIds: [],
          distinctiveMarkers: [],
          distinctiveMarkerEvidenceBlockIds: [],
          stable_hair_hint_en: 'Long dark hair.',
          stableHairEvidenceBlockIds: [1],
          stable_silhouette_hint_en: 'A long green dress.',
          stableSilhouetteEvidenceBlockIds: [1],
          stable_footwear_hint_en: '',
          stableFootwearEvidenceBlockIds: [],
          firstAppearanceBlockId: 1,
          recurringDefaultCandidates: [],
          removableLayerCandidates: [],
          activationStateCandidates: [],
        },
      ],
      places: [],
      props: [],
    },
    characterDrafts: [
      {
        name: 'Lead One',
        biometric_description_en: 'Lead One has a soft, rounded face with large wide-set eyes, delicate features, and a light compact build.',
        base_styling_core_en: 'Short dark hair and a fitted dark dress.',
        styling_description_en: 'Short dark hair and a fitted dark dress.',
        default_outfit_state_en: '',
        removable_layers: [],
        generated_variants: [],
        emotions_detected: [],
      },
      {
        name: 'Lead Two',
        biometric_description_en: 'Lead Two has a soft, rounded face with large wide-set eyes, delicate features, and a light compact build.',
        base_styling_core_en: 'Long dark hair and a long green dress.',
        styling_description_en: 'Long dark hair and a long green dress.',
        default_outfit_state_en: '',
        removable_layers: [],
        generated_variants: [],
        emotions_detected: [],
      },
    ],
    scenes: [
      createScene({ id: 'scene_1', characters: ['Lead One'], start_block_index: 0, end_block_index: 0 }),
      createScene({ id: 'scene_2', characters: ['Lead Two'], start_block_index: 1, end_block_index: 1 }),
    ],
  })

  const [leadOne, leadTwo] = result.characters
  assertBiometricSlotCoverage(leadOne.biometric_description_en)
  assertBiometricSlotCoverage(leadTwo.biometric_description_en)
  assertBiometricSignaturesDiffer(leadOne.biometric_description_en, leadTwo.biometric_description_en)
  assert.match(leadOne.biometric_description_en, /rounded-soft face geometry with simplified planes/i)
  assert.match(leadTwo.biometric_description_en, /longer oval face|tapered chin/i)
})

test('step3 synthesis prompt tells Gemini to expand generic prior shorthand into slot-specific identity detail', () => {
  const prompt = buildCharacterSheetSynthesisPrompt(
    'Ella',
    'Ella stands by the window.',
    'Evidence summary here.',
    '',
    [],
    '- Prior biometric authority: Ella has a soft, rounded face with delicate features.',
    '- Sister: prior biometric=longer oval face with calmer jawline'
  )

  assert.match(prompt, /expand it into slot-specific detail rather than paraphrasing the shorthand/i)
  assert.match(prompt, /Do not collapse different principal characters into the same beauty template/i)
  assert.match(prompt, /choose a different owned or prior-supported slot configuration for at least two core slots/i)
})

test('contrastive biometric recovery prompt includes target script context and generic-prior upgrade rule', () => {
  const prompt = buildContrastiveBiometricRecoveryPrompt(
    'Ella',
    'Ella slips the cardigan over her cream dress.',
    'Ella has a soft, rounded face with delicate features.',
    'Shoulder-length dark brown hair and a sleeveless cream midi dress.',
    'Evidence summary here.',
    'Sister',
    'Sister has a longer oval face with narrower almond eyes.',
    'Long straight dark brown hair and a forest-green midi dress.',
    '',
    [],
    '- Prior biometric authority: Ella has a soft, rounded face with delicate features.'
  )

  assert.match(prompt, /Character-scoped script excerpt:/i)
  assert.match(prompt, /Ella slips the cardigan over her cream dress\./i)
  assert.match(prompt, /expand it into slot-specific biometric detail instead of repeating the shorthand/i)
  assert.match(prompt, /do not reuse that exact stack here without strong owned evidence/i)
})

test('biometric recovery prompt can target only missing slots and keeps untargeted slots empty', () => {
  const prompt = buildBiometricRecoveryPrompt(
    'Ella',
    'Ella stands by the window.',
    'Evidence summary here.',
    '',
    [],
    '- Prior biometric authority: rounded-soft face geometry with simplified planes.',
    '',
    ['browHintEn', 'ageBandHintEn']
  )

  assert.match(prompt, /Repair only these target slots when supported: browHintEn, ageBandHintEn/i)
  assert.match(prompt, /untargeted or unsupported slot, return an empty string or \[\]/i)
  assert.match(prompt, /Prefer 4-10 words per string/i)
})

test('compact evidence summary drops block id payloads and caps candidate verbosity', () => {
  const summary = buildEvidenceSummary({
    biometric_hint_en: 'young adult woman',
    faceStructureHintEn: 'rounded-soft face geometry',
    faceStructureEvidenceBlockIds: [1, 2, 3],
    coreferenceClusterHints: ['Ella', 'older sister', 'window girl', 'another alias'],
    removableLayerCandidates: [
      { description_en: 'light pink cardigan', evidenceBlockIds: [4, 5] },
      { description_en: 'cream shawl', evidenceBlockIds: [6] },
      { description_en: 'blue coat', evidenceBlockIds: [7] },
    ],
  }, { compact: true, maxCandidates: 2, includeBlockIds: false })

  assert.doesNotMatch(summary, /blocks=/i)
  assert.match(summary, /light pink cardigan/i)
  assert.match(summary, /cream shawl/i)
  assert.doesNotMatch(summary, /blue coat/i)
})

test('step3 evidence prompt requires owned identity clusters and ambiguous bleed quarantine', () => {
  const prompt = buildStep3EvidencePrompt([
    'Ella looks toward her sister.',
    'She adjusts her coat.',
  ])

  assert.match(prompt, /ownedIdentityBlockIds/i)
  assert.match(prompt, /ambiguousIdentityBlockIds/i)
  assert.match(prompt, /coreferenceClusterHints/i)
  assert.match(prompt, /must not populate identity slots/i)
})

test('step3 character evidence prompt formats plain script blocks instead of undefined placeholders', () => {
  const prompt = buildStep3CharacterEvidencePrompt([
    'Ella looks toward her sister.',
    'She adjusts her coat.',
  ])

  assert.match(prompt, /\[#0\] Ella looks toward her sister\./i)
  assert.match(prompt, /\[#1\] She adjusts her coat\./i)
  assert.doesNotMatch(prompt, /\[#undefined\]\s*undefined/i)
})

test('step3 world location and diagnostics prompts format compact local candidates instead of raw numbered blocks', () => {
  const locationPrompt = buildStep3WorldLocationEvidencePrompt({
    places: [
      { name: 'Kitchen', description_en: 'A small kitchen interior.', sceneIds: ['scene_1'] },
    ],
    props: [
      { prop_id: 'prop_letter', name: 'Letter', asset_type: 'prop', description_en: 'A folded letter.', sceneIds: ['scene_1'] },
    ],
  })
  const diagnosticsPrompt = buildStep3WorldEvidencePrompt({
    places: [
      { name: 'Kitchen', description_en: 'A small kitchen interior.', sceneIds: ['scene_1'] },
    ],
    props: [
      { prop_id: 'prop_letter', name: 'Letter', asset_type: 'prop', description_en: 'A folded letter.', sceneIds: ['scene_1'] },
    ],
  })

  assert.match(locationPrompt, /Compact local place candidates:/i)
  assert.match(locationPrompt, /name=Kitchen/i)
  assert.doesNotMatch(locationPrompt, /Compact local prop candidates:/i)
  assert.match(diagnosticsPrompt, /Compact local prop candidates:/i)
  assert.match(diagnosticsPrompt, /name=Letter/i)
  assert.doesNotMatch(locationPrompt, /\[#undefined\]\s*undefined/i)
  assert.doesNotMatch(diagnosticsPrompt, /\[#undefined\]\s*undefined/i)
})

test('step3 world evidence input builder creates capped scene-bounded packets', () => {
  const blocks = [
    'Scene 1',
    'Ivo stands beside a ferry railing with empty hands.',
    'Scene 2',
    'Sera places a sealed red envelope on a small table.',
  ]
  const packets = buildSceneBoundedWorldEvidencePackets({
    blocks,
    scenes: [
      { id: 'scene_1', start_block_index: 0, end_block_index: 1 },
      { id: 'scene_2', start_block_index: 2, end_block_index: 3 },
    ],
    knownCharacters: [{ name: 'Ivo' }, { name: 'Sera' }],
    localWorldCandidates: { places: [], props: [] },
    limits: { maxScenes: 4, maxCharsPerScene: 140, maxBlocksPerScene: 3 },
  })

  assert.equal(packets.length, 2)
  assert.deepEqual(packets.map((packet) => packet.sceneId), ['scene_1', 'scene_2'])
  assert.deepEqual(packets[0].blockIds, [0, 1])
  assert.match(packets[0].text, /ferry railing/i)
  assert.deepEqual(packets[0].knownCharacterNames, ['Ivo'])
  assert.match(packets[1].text, /sealed red envelope|small table/i)
  assert.deepEqual(packets[1].knownCharacterNames, ['Sera'])
})

test('step3 world evidence input splits collapsed one-scene scripts into paragraph scene-like packets', () => {
  const script = [
    'Mina and Theo meet at a rooftop greenhouse before sunrise. Mina wears a yellow rain jacket over a black dress.',
    '',
    'Inside the greenhouse aisle, Mina takes off the yellow rain jacket. Theo opens the repair map on a small potting table.',
    '',
    'Later on the stairwell landing, Mina is no longer wearing the rain jacket. Theo puts on a gray work coat.',
  ].join('\n')
  const blocks = [
    'Mina and Theo meet at a rooftop greenhouse before sunrise.',
    'Mina wears a yellow rain jacket over a black dress.',
    'Inside the greenhouse aisle, Mina takes off the yellow rain jacket.',
    'Theo opens the repair map on a small potting table.',
    'Later on the stairwell landing, Mina is no longer wearing the rain jacket.',
    'Theo puts on a gray work coat.',
  ]
  const packets = buildSceneBoundedWorldEvidencePackets({
    script,
    blocks,
    scenes: [{ id: 'step3_scene_1', start_block_index: 0, end_block_index: 5 }],
    knownCharacters: [{ name: 'Mina' }, { name: 'Theo' }],
    localWorldCandidates: { places: [], props: [] },
    limits: { maxScenes: 6, maxBlocksPerScene: 4, maxCharsPerScene: 240 },
  })

  assert.equal(packets.length, 3)
  assert.deepEqual(packets.map((packet) => packet.blockIds), [[0, 1], [2, 3], [4, 5]])
  assert.match(packets[0].text, /rooftop greenhouse/i)
  assert.match(packets[1].text, /greenhouse aisle/i)
  assert.match(packets[2].text, /stairwell landing/i)
  assert.ok(packets.every((packet) => packet.text.length <= 240))
})

test('step3 world evidence input samples across long collapsed narrative scripts', () => {
  const paragraphs = Array.from({ length: 12 }, (_, index) => (
    `Unit ${index + 1}\nAri crosses story space ${index + 1} and leaves a clear scene anchor behind.`
  ))
  const script = paragraphs.join('\n\n')
  const blocks = paragraphs.flatMap((paragraph) => paragraph.split('\n'))
  const packets = buildSceneBoundedWorldEvidencePackets({
    script,
    blocks,
    scenes: [{ id: 'step3_scene_1', start_block_index: 0, end_block_index: blocks.length - 1 }],
    knownCharacters: [{ name: 'Ari' }],
    localWorldCandidates: { places: [], props: [] },
    limits: { maxScenes: 8, maxBlocksPerScene: 2, maxCharsPerScene: 220 },
  })

  assert.equal(packets.length, 8)
  assert.ok(packets.some((packet) => packet.blockIds.some((blockId) => blockId > 15)))
  assert.match(packets.at(-1).text, /story space 12/i)
  assert.notDeepEqual(packets.map((packet) => packet.sceneId), Array.from({ length: 8 }, (_, index) => `step3_scene_1_unit_${index + 1}`))
})

test('step3 world evidence input preserves hinted units while sampling long scripts', () => {
  const paragraphs = Array.from({ length: 12 }, (_, index) => (
    `Unit ${index + 1}\nAri crosses story space ${index + 1} and leaves a clear scene anchor behind.`
  ))
  const script = paragraphs.join('\n\n')
  const blocks = paragraphs.flatMap((paragraph) => paragraph.split('\n'))
  const packets = buildSceneBoundedWorldEvidencePackets({
    script,
    blocks,
    scenes: [{ id: 'step3_scene_1', start_block_index: 0, end_block_index: blocks.length - 1 }],
    knownCharacters: [{ name: 'Ari' }],
    localWorldCandidates: {
      places: [{ name: 'Hinted Late Anchor', sceneIds: ['step3_scene_1_unit_10'] }],
      props: [],
    },
    limits: { maxScenes: 8, maxBlocksPerScene: 2, maxCharsPerScene: 220 },
  })

  assert.equal(packets.length, 8)
  assert.ok(packets.some((packet) => packet.sceneId === 'step3_scene_1_unit_10'))
  assert.ok(packets.find((packet) => packet.sceneId === 'step3_scene_1_unit_10')?.localHints?.places?.some((place) => place.name === 'Hinted Late Anchor'))
})

test('step3 world evidence input prioritizes Korean place cue units in long narrative scripts', () => {
  const paragraphs = [
    '\uB2E4\uC717\uC740 \uC870\uC6A9\uD55C \uC7A5\uC18C\uC5D0\uC11C \uC591\uC744 \uB3CC\uBCF4\uACE0 \uC788\uC5C8\uC5B4\uC694.',
    '\uB2E4\uC717\uC740 \uB4E4\uD310\uC5D0\uC11C \uC218\uAE08\uC744 \uCF1C\uBA70 \uC591\uB4E4\uC744 \uC9C0\uCF30\uC5B4\uC694.',
    '\uC544\uBC84\uC9C0\uB294 \uB2E4\uC717\uC744 \uD615\uB4E4\uC774 \uC788\uB294 \uACF3\uC73C\uB85C \uBCF4\uB0B4\uC694.',
    '\uD615\uB4E4\uC740 \uBA40\uB9AC \uC804\uC7C1 \uC18C\uC2DD\uC744 \uB4E3\uACE0 \uC788\uC5C8\uC5B4\uC694.',
    '\uC5D8\uB77C \uACE8\uC9DC\uAE30\uC5D0\uB294 \uC774\uC2A4\uB77C\uC5D8 \uAD70\uB300\uC640 \uBE14\uB808\uC14B \uAD70\uB300\uAC00 \uB9C8\uC8FC \uC11C \uC788\uC5C8\uC5B4\uC694.',
    '\uBE14\uB808\uC14B \uC9C4\uC601\uC5D0\uC11C\uB294 \uACE8\uB9AC\uC557\uC774 \uD070 \uC18C\uB9AC\uB85C \uC678\uCCE4\uC5B4\uC694.',
    '\uC774\uC2A4\uB77C\uC5D8 \uBC31\uC131\uC758 \uC9C4\uC740 \uB450\uB824\uC6C0\uC73C\uB85C \uC870\uC6A9\uD574\uC84C\uC5B4\uC694.',
    '\uC804\uC7C1\uD130 \uD55C\uAC00\uC6B4\uB370\uC5D0\uC11C \uACE8\uB9AC\uC557\uC740 \uB2E4\uC2DC \uB3C4\uC804\uD588\uC5B4\uC694.',
    '\uC0AC\uC6B8 \uC655\uC740 \uB2E4\uC717\uC5D0\uAC8C \uAC11\uC637\uC744 \uC785\uD600 \uBCF4\uC558\uC5B4\uC694.',
    '\uB2E4\uC717\uC740 \uC791\uC740 \uB3CC \uB2E4\uC12F \uAC1C\uC640 \uBB3C\uB9E4\uB97C \uCC59\uACBC\uC5B4\uC694.',
    '\uB2E4\uC717\uC740 \uB2E4\uC2DC \uC804\uC7C1\uD130\uB85C \uAC78\uC5B4 \uB098\uAC14\uC5B4\uC694.',
    '\uC0AC\uB78C\uB4E4\uC740 \uACE8\uB9AC\uC557\uC744 \uBC14\uB77C\uBCF4\uBA70 \uC228\uC744 \uC8FD\uC600\uC5B4\uC694.',
  ]
  const script = paragraphs.join('\\n\\n')
  const blocks = paragraphs
  const packets = buildSceneBoundedWorldEvidencePackets({
    script,
    blocks,
    scenes: [{ id: 'step3_scene_1', start_block_index: 0, end_block_index: blocks.length - 1 }],
    knownCharacters: [{ name: '\uB2E4\uC717' }],
    localWorldCandidates: { places: [], props: [] },
  })
  const packetText = packets.map((packet) => packet.text).join(' ')

  assert.ok(packets.length <= 8)
  assert.match(packetText, /\uC870\uC6A9\uD55C \uC7A5\uC18C/u)
  assert.match(packetText, /\uB4E4\uD310/u)
  assert.match(packetText, /\uC5D8\uB77C \uACE8\uC9DC\uAE30/u)
  assert.match(packetText, /\uC9C4/u)
  assert.match(packetText, /\uC804\uC7C1\uD130/u)
  assert.notDeepEqual(packets.map((packet) => packet.sceneId), Array.from({ length: 8 }, (_, index) => 'step3_scene_1_unit_' + (index + 1)))
})

test('step3 world evidence input preserves story text when collapsed paragraphs start with scene labels', () => {
  const script = [
    'Scene 1',
    'Mina and Theo meet at a rooftop greenhouse before sunrise.',
    '',
    'Scene 2',
    'Inside the greenhouse aisle, Mina takes off the yellow rain jacket.',
    '',
    'Scene 3',
    'Later on the stairwell landing, Mina is no longer wearing the rain jacket.',
  ].join('\n')
  const blocks = [
    'Scene 1',
    'Mina and Theo meet at a rooftop greenhouse before sunrise.',
    'Scene 2',
    'Inside the greenhouse aisle, Mina takes off the yellow rain jacket.',
    'Scene 3',
    'Later on the stairwell landing, Mina is no longer wearing the rain jacket.',
  ]
  const packets = buildSceneBoundedWorldEvidencePackets({
    script,
    blocks,
    scenes: [{ id: 'step3_scene_1', start_block_index: 0, end_block_index: 5 }],
    knownCharacters: [{ name: 'Mina' }, { name: 'Theo' }],
    localWorldCandidates: { places: [], props: [] },
  })

  assert.equal(packets.length, 3)
  assert.deepEqual(packets.map((packet) => packet.blockIds), [[1], [3], [5]])
  assert.match(packets[0].text, /rooftop greenhouse/i)
  assert.match(packets[1].text, /greenhouse aisle/i)
  assert.match(packets[2].text, /stairwell landing/i)
  assert.doesNotMatch(packets.map((packet) => packet.text).join(' '), /Scene 1|Scene 2|Scene 3/i)
  assert.deepEqual(packets.map((packet) => packet.contextLabels), [['Scene 1'], ['Scene 2'], ['Scene 3']])
})

test('step3 world evidence input treats standalone headings as context without deleting following body packets', () => {
  const script = [
    'Greenhouse',
    '',
    'Mina waits beside the planter shelf.',
    '',
    'A. Stairwell landing',
    '',
    'Theo stands near the exit door.',
    '',
    'After the meeting',
    '',
    'Mina carries the wrapped object outside.',
  ].join('\n')
  const blocks = [
    'Greenhouse',
    'Mina waits beside the planter shelf.',
    'A.',
    'Stairwell landing',
    'Theo stands near the exit door.',
    'After the meeting',
    'Mina carries the wrapped object outside.',
  ]
  const packets = buildSceneBoundedWorldEvidencePackets({
    script,
    blocks,
    scenes: [{ id: 'step3_scene_1', start_block_index: 0, end_block_index: 6 }],
    knownCharacters: [{ name: 'Mina' }, { name: 'Theo' }],
    localWorldCandidates: { places: [], props: [] },
  })

  assert.equal(packets.length, 3)
  assert.deepEqual(packets.map((packet) => packet.blockIds), [[1], [4], [6]])
  assert.match(packets[0].text, /Mina waits beside the planter shelf/i)
  assert.match(packets[1].text, /Theo stands near the exit door/i)
  assert.match(packets[2].text, /Mina carries the wrapped object outside/i)
  assert.doesNotMatch(packets.map((packet) => packet.text).join(' '), /Greenhouse|Stairwell landing|After the meeting/i)
  assert.deepEqual(packets[0].contextLabels, ['Greenhouse'])
  assert.ok(packets[1].contextLabels.includes('Stairwell landing'))
  assert.deepEqual(packets[2].contextLabels, ['After the meeting'])
})

test('step3 world evidence input uses boundary-aware Latin matching for supplied character hints', () => {
  const packets = buildSceneBoundedWorldEvidencePackets({
    blocks: ['Scene 1', 'Alice walks past while Ivo stands near the railing.'],
    scenes: [{ id: 'scene_1', start_block_index: 0, end_block_index: 1 }],
    knownCharacters: [{ name: 'Ivo' }, { name: 'Al' }],
    localWorldCandidates: { places: [], props: [] },
  })

  assert.deepEqual(packets[0].knownCharacterNames, ['Ivo'])
  assert.equal(packets[0].knownCharacterNames.includes('Al'), false)
})

test('step3 world evidence input builder caps text, scene count, block count, and local hints', () => {
  const blocks = [
    'Scene 1',
    'Mina walks through a very long greenhouse aisle. '.repeat(30),
    'Theo waits by the stairwell landing.',
  ]
  const packets = buildSceneBoundedWorldEvidencePackets({
    blocks,
    scenes: [
      { id: 'scene_1', start_block_index: 0, end_block_index: 2 },
      { id: 'scene_2', start_block_index: 2, end_block_index: 2 },
    ],
    knownCharacters: [{ name: 'Mina' }, { name: 'Theo' }],
    localWorldCandidates: {
      places: [
        { name: 'Hint One', sceneIds: ['scene_1'] },
        { name: 'Hint Two', sceneIds: ['scene_1'] },
      ],
      props: [
        { prop_id: 'prop_one', name: 'Prop One', sceneIds: ['scene_1'] },
        { prop_id: 'prop_two', name: 'Prop Two', sceneIds: ['scene_1'] },
      ],
    },
    limits: { maxScenes: 1, maxBlocksPerScene: 1, maxCharsPerScene: 80, maxHintsPerScene: 1 },
  })

  assert.equal(packets.length, 1)
  assert.deepEqual(packets[0].blockIds, [0])
  assert.ok(packets[0].text.length <= 80)
  assert.equal(packets[0].localHints.places.length, 1)
  assert.equal(packets[0].localHints.props.length, 1)
})

test('step3 pass 1B prompt includes scene packets even when local world candidates are empty', () => {
  const packets = buildSceneBoundedWorldEvidencePackets({
    blocks: ['Scene 1', 'Ivo stands beside a ferry railing.'],
    scenes: [{ id: 'scene_1', start_block_index: 0, end_block_index: 1 }],
    knownCharacters: [{ name: 'Ivo' }],
    localWorldCandidates: { places: [], props: [] },
  })
  const prompt = buildStep3WorldEvidencePrompt(
    { places: [], props: [] },
    '',
    { sceneBoundedEvidencePackets: packets },
  )
  const summary = summarizeWorldEvidencePromptInput({
    localWorldCandidates: { places: [], props: [] },
    sceneBoundedEvidencePackets: packets,
  })

  assert.equal(summary.localPlaceCandidateCount, 0)
  assert.equal(summary.localPropCandidateCount, 0)
  assert.equal(summary.scenePacketCount, 1)
  assert.deepEqual(summary.scenePackets[0].blockIds, [0, 1])
  assert.match(prompt, /Scene-bounded compact evidence packets:/i)
  assert.match(prompt, /ferry railing/i)
  assert.match(prompt, /Selected packet coverage: 1\/1; packet text capped at 220 chars each/i)
  assert.doesNotMatch(prompt, /knownCharacters=Ivo/i)
})

test('step3 world location pass prompt is places-only and source-backed', () => {
  const packets = buildSceneBoundedWorldEvidencePackets({
    blocks: [
      'Mina and Theo meet at a rooftop greenhouse before sunrise.',
      'Theo opens a repair map on a small potting table.',
    ],
    scenes: [{ id: 'scene_1', start_block_index: 0, end_block_index: 1 }],
    knownCharacters: [{ name: 'Mina' }, { name: 'Theo' }],
    localWorldCandidates: { places: [], props: [] },
  })
  const prompt = buildStep3WorldLocationEvidencePrompt(
    { places: [], props: [{ name: 'Repair Map' }] },
    '',
    { sceneBoundedEvidencePackets: packets },
  )

  assert.match(prompt, /PASS 1B-WORLD-LOCATIONS/i)
  assert.match(prompt, /places\[\] only/i)
  assert.match(prompt, /Return at most 8 primary location anchors/i)
  assert.match(prompt, /source-backed/i)
  assert.match(prompt, /rooftop greenhouse/i)
  assert.match(prompt, /Selected packet coverage: 1\/1; packet text capped at 320 chars each/i)
  assert.doesNotMatch(prompt, /Compact local prop candidates/i)
  assert.doesNotMatch(prompt, /propRole|actionEvidence|worldEntityCandidates\[\]/i)
})

test('step3 pass 1B minimal retry prompt uses a reduced schema instead of full world evidence schema', () => {
  const packets = buildSceneBoundedWorldEvidencePackets({
    blocks: [
      'Mina and Theo meet at a rooftop greenhouse before sunrise.',
      'Theo opens a repair map on a small potting table.',
    ],
    scenes: [{ id: 'scene_1', start_block_index: 0, end_block_index: 1 }],
    knownCharacters: [{ name: 'Mina' }, { name: 'Theo' }],
    localWorldCandidates: { places: [], props: [] },
  })
  const prompt = buildStep3WorldEvidenceMinimalRetryPrompt(
    { places: [], props: [] },
    '',
    { sceneBoundedEvidencePackets: packets },
  )

  assert.match(prompt, /minimal retry JSON schema/i)
  assert.match(prompt, /places-only salvage/i)
  assert.match(prompt, /at most 6 places/i)
  assert.equal(STEP3_PASS_VERSIONS.pass_1b_world_locations, 'v4')
  assert.equal(STEP3_PASS_VERSIONS.pass_1b_world_evidence, 'v12')
  assert.match(prompt, /sourceBlockIds/i)
  assert.doesNotMatch(prompt, /"props"/i)
  assert.doesNotMatch(prompt, /propRole/i)
  assert.doesNotMatch(prompt, /actionEvidence/i)
  assert.doesNotMatch(prompt, /prioritize carried\/held\/opened\/studied\/wrapped persistent objects over worn\/taken-off clothing/i)
  assert.match(prompt, /Scene-bounded compact evidence packets:/i)
  assert.doesNotMatch(prompt, /referencedCharacterIds|ownerName|visual_content/i)
  assert.doesNotMatch(prompt, /greenhouse.*allowlist|potting table.*allowlist/i)
})

test('step3 world location pass schema is places-only with source trace required', () => {
  const schema = STEP3_WORLD_LOCATION_EVIDENCE_SCHEMA
  const placeRequired = schema.properties.places.items.required

  assert.deepEqual(schema.required, ['places'])
  assert.ok(!schema.properties.props)
  assert.ok(!schema.properties.worldEntityCandidates)
  assert.deepEqual(placeRequired, ['name', 'description_en', 'sceneIds', 'sourceBlockIds'])
  assert.ok(!placeRequired.includes('evidenceSummary'))
  assert.ok(!placeRequired.includes('sourcePass'))
  assert.ok(!placeRequired.includes('route'))
})

test('step3 world diagnostics pass schema keeps typed diagnostics optional to avoid forcing retry fallback', () => {
  const schema = STEP3_WORLD_EVIDENCE_ANALYSIS_SCHEMA
  const prompt = buildStep3WorldEvidencePrompt({ places: [], props: [] }, '', {
    sceneBoundedEvidencePackets: [{ sceneId: 'scene_1', blockIds: [1], text: 'A cup sits on a table before Mina picks it up.' }],
  })
  const propRequired = schema.properties.props.items.required
  const worldEntityRequired = schema.properties.worldEntityCandidates.items.required

  assert.deepEqual(schema.required, ['props'])
  assert.ok(!schema.properties.places)
  assert.ok(!schema.required.includes('worldEntityCandidates'))
  assert.deepEqual(worldEntityRequired, ['label', 'candidateRole', 'sourceBlockIds'])
  assert.ok(propRequired.includes('propRole'))
  assert.ok(propRequired.includes('actionEvidence'))
  assert.ok(!propRequired.includes('referencedCharacterIds'))
  assert.ok(!propRequired.includes('route'))
  assert.match(prompt, /Return at most 6 props/i)
  assert.match(prompt, /Return at most 12 worldEntityCandidates/i)
  assert.match(prompt, /Selected packet coverage: 1\/1; packet text capped at 220 chars each/i)
})

test('step3 pass 1B minimal retry keeps bounded room for multi-anchor scene locations', () => {
  const prompt = buildStep3WorldEvidenceMinimalRetryPrompt(
    { places: [], props: [] },
    '',
    { sceneBoundedEvidencePackets: [
      { sceneId: 'scene_1', blockIds: [0], knownCharacterNames: ['Ari'], text: '[0] Ari waits in the greenhouse.' },
      { sceneId: 'scene_2', blockIds: [1], knownCharacterNames: ['Ari'], text: '[1] Ari crosses the service hallway.' },
      { sceneId: 'scene_3', blockIds: [2], knownCharacterNames: ['Ari'], text: '[2] Ari stops on the stairwell landing.' },
    ] },
  )
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\utils\\step3WorldEvidenceInput.js', 'utf8')

  assert.match(prompt, /at most 6 places/i)
  assert.match(prompt, /stairwell landing/i)
  assert.match(source, /WORLD_EVIDENCE_MINIMAL_RETRY_PLACE_LIMIT = 6/)
  assert.match(source, /props:\s*\[\]/)
})

test('step3 pass 1B minimal retry prompt uses the bounded selected packet coverage, not only the first three packets', () => {
  const packets = [
    { sceneId: 'scene_1', blockIds: [0], knownCharacterNames: ['David'], text: '[0] David is introduced.' },
    { sceneId: 'scene_2', blockIds: [13], knownCharacterNames: ['David'], text: '[13] David waits in a quiet place.' },
    { sceneId: 'scene_3', blockIds: [21], knownCharacterNames: ['David'], text: '[21] David watches sheep in the field.' },
    { sceneId: 'scene_4', blockIds: [29], knownCharacterNames: ['David'], text: '[29] The armies camp in the Valley of Elah.' },
    { sceneId: 'scene_5', blockIds: [41], knownCharacterNames: ['Goliath'], text: '[41] Goliath steps forward.' },
    { sceneId: 'scene_6', blockIds: [62], knownCharacterNames: ['David'], text: '[62] David remembers earlier danger.' },
    { sceneId: 'scene_7', blockIds: [66], knownCharacterNames: ['David'], text: '[66] David walks toward the battlefield.' },
    { sceneId: 'scene_8', blockIds: [139], knownCharacterNames: ['Saul'], text: '[139] The Israelite army watches.' },
    { sceneId: 'scene_9', blockIds: [180], knownCharacterNames: [], text: `[180] ${'x'.repeat(480)}TAIL_SHOULD_NOT_APPEAR` },
  ]
  const prompt = buildStep3WorldEvidenceMinimalRetryPrompt(
    { places: [], props: [] },
    '',
    { sceneBoundedEvidencePackets: packets },
  )

  assert.ok(prompt.includes('Selected packet coverage: 8/9; packet text capped at 220 chars each'))
  assert.match(prompt, /Valley of Elah/i)
  assert.match(prompt, /battlefield/i)
  assert.match(prompt, /Israelite army/i)
  assert.doesNotMatch(prompt, /TAIL_SHOULD_NOT_APPEAR/i)
  assert.ok(prompt.length < 2600)
})

test('step3 world packet selection preserves adjacent opposing camp evidence within the cap', () => {
  const paragraphs = [
    'David is introduced to the story.',
    'David waits in a quiet place.',
    'David watches sheep in the field.',
    'The Philistine army encamped on one side of the Valley of Elah.',
    'The Israelite army encamped on the other side of the Valley of Elah.',
    'Goliath steps forward with heavy armor.',
    'David remembers earlier danger.',
    'David walks toward the battlefield.',
    'The crowd cheers after the battle.',
  ]
  const script = paragraphs.join('\n\n')
  const packets = buildSceneBoundedWorldEvidencePackets({
    script,
    blocks: paragraphs,
    scenes: [{ id: 'collapsed_scene', start_block_index: 0, end_block_index: paragraphs.length - 1 }],
    knownCharacters: [{ name: 'David' }, { name: 'Goliath' }],
    localWorldCandidates: { places: [], props: [] },
  })
  const packetText = packets.map((packet) => packet.text).join(' ')
  const prompt = buildStep3WorldEvidenceMinimalRetryPrompt(
    { places: [], props: [] },
    '',
    { sceneBoundedEvidencePackets: packets },
  )

  assert.ok(packets.length <= 8)
  assert.match(packetText, /Philistine army encamped/i)
  assert.match(packetText, /Israelite army encamped/i)
  assert.match(prompt, /Selected packet coverage: 8\/8/i)
  assert.match(prompt, /Philistine army encamped/i)
  assert.match(prompt, /Israelite army encamped/i)
  assert.doesNotMatch(prompt, /"props"/i)
  assert.notDeepEqual(packets.map((packet) => packet.blockIds[0]), [0, 1, 2, 3, 4, 5, 6, 7])
})

test('step3 world review candidates preserve animal and creature evidence as diagnostics only', () => {
  const reviewCandidates = buildWorldReviewCandidatesFromPackets([
    {
      sceneId: 'step3_scene_1_unit_1',
      blockIds: [21],
      text: '[21] David watches sheep in the field.',
    },
    {
      sceneId: 'step3_scene_1_unit_2',
      blockIds: [62, 63],
      text: '[62] A lion and a bear threaten the sheep.',
    },
  ])
  const labels = reviewCandidates.map((candidate) => candidate.label)

  assert.ok(labels.includes('sheep'))
  assert.ok(labels.includes('lion'))
  assert.ok(labels.includes('bear'))
  assert.ok(reviewCandidates.every((candidate) => candidate.category === 'animal_creature_review'))
  assert.ok(reviewCandidates.every((candidate) => candidate.reviewStatus === 'diagnostic_only'))
})

test('step3 pass 1B minimal places retry keeps places-only output bounded above three anchors', () => {
  const result = compactWorldEvidenceMinimalRetryPayload({
    places: [
      'Quiet Place',
      'Field',
      'Valley of Elah',
      'Philistine Camp',
      'Israelite Camp',
      'Battlefield',
      'Overflow Place',
    ].map((name, index) => ({
      name,
      description_en: `place ${index + 1}`,
      sourceBlockIds: [index],
    })),
    props: [{ name: 'Sheep', description_en: 'livestock', sourceBlockIds: [1] }],
  }, [createScene({ id: 'scene_all', start_block_index: 0, end_block_index: 10 })])

  assert.equal(result.places.length, 6)
  assert.deepEqual(result.props, [])
  assert.equal(result.places.at(-1).name, 'Battlefield')
})

test('step3 world review diagnostics can preserve animal evidence outside selected packets', () => {
  const blocks = [
    'David watches sheep in the field.',
    'David walks to the next place.',
    'A lion and a bear threaten the flock later in the story.',
  ]
  const script = blocks.join('\n\n')
  const reviewCandidates = buildWorldReviewCandidatesFromSourceEvidence({
    script,
    blocks,
    scenes: [{ id: 'scene_1', start_block_index: 0, end_block_index: 2 }],
    sceneBoundedEvidencePackets: [{
      sceneId: 'step3_scene_1_unit_1',
      blockIds: [0],
      text: '[0] David watches sheep in the field.',
    }],
  })
  const labels = reviewCandidates.map((candidate) => candidate.label.toLowerCase())

  assert.ok(labels.includes('sheep'))
  assert.ok(labels.includes('lion'))
  assert.ok(labels.includes('bear'))
  assert.ok(reviewCandidates
    .filter((candidate) => candidate.category === 'animal_creature_review')
    .every((candidate) => candidate.reviewStatus === 'diagnostic_only'))
})

test('step3 world review diagnostics preserve handled objects and set/holder candidates without item allowlists', () => {
  const blocks = [
    'Mina and Theo meet at a rooftop greenhouse before sunrise.',
    'Mina wears a yellow rain jacket over a black dress and carries a cracked ceramic bird in both hands.',
    'Theo wears a faded mechanic uniform and keeps a folded repair map clipped to his belt.',
    'Inside the greenhouse aisle, Mina takes off the yellow rain jacket and hangs it on a metal chair.',
    'Theo opens the repair map on a small potting table while Mina studies the ceramic bird under a blue grow light.',
    "The ceramic bird stays wrapped in cloth inside Mina's satchel.",
    'Theo puts on a gray work coat over his mechanic uniform before they leave.',
  ]
  const packets = buildSceneBoundedWorldEvidencePackets({
    blocks,
    scenes: [
      createScene({ id: 'scene_1', start_block_index: 0, end_block_index: 2 }),
      createScene({ id: 'scene_2', start_block_index: 3, end_block_index: 5 }),
      createScene({ id: 'scene_3', start_block_index: 6, end_block_index: 6 }),
    ],
    knownCharacters: [{ name: 'Mina' }, { name: 'Theo' }],
    localWorldCandidates: { places: [], props: [] },
  })
  const reviewCandidates = buildWorldReviewCandidatesFromSourceEvidence({
    script: blocks.join('\n'),
    blocks,
    scenes: [
      createScene({ id: 'scene_1', start_block_index: 0, end_block_index: 2 }),
      createScene({ id: 'scene_2', start_block_index: 3, end_block_index: 5 }),
      createScene({ id: 'scene_3', start_block_index: 6, end_block_index: 6 }),
    ],
    sceneBoundedEvidencePackets: packets,
  })
  const labelsByRole = reviewCandidates.map((candidate) => `${candidate.candidateRole}:${candidate.label}`).join('\n')

  assert.match(labelsByRole, /handled_prop:cracked ceramic bird/i)
  assert.match(labelsByRole, /handled_prop:(folded )?repair map/i)
  assert.match(labelsByRole, /set_dressing:small potting table/i)
  assert.match(labelsByRole, /set_dressing:metal chair/i)
  assert.match(labelsByRole, /relation_state:satchel/i)
  assert.match(labelsByRole, /wardrobe_or_worn_equipment:yellow rain jacket/i)
  assert.match(labelsByRole, /wardrobe_or_worn_equipment:gray work coat/i)
  assert.doesNotMatch(labelsByRole, /set_dressing:gray work coat/i)
  assert.ok(reviewCandidates.every((candidate) => Array.isArray(candidate.sourceBlockIds) && candidate.sourceBlockIds.length > 0))
  assert.ok(reviewCandidates.every((candidate) => candidate.route === 'world_review_source_evidence'))
})

test('step3 world review diagnostics preserve Korean handled object evidence without object allowlists', () => {
  const blocks = [
    '\uB2E4\uC717\uC740 \uC791\uC740 \uB3CC \uB2E4\uC12F \uAC1C\uC640 \uBB3C\uB9E4\uB97C \uCC59\uACBC\uC5B4\uC694.',
  ]
  const reviewCandidates = buildWorldReviewCandidatesFromSourceEvidence({
    script: blocks.join('\n'),
    blocks,
    scenes: [createScene({ id: 'scene_1', start_block_index: 0, end_block_index: 0 })],
    sceneBoundedEvidencePackets: [{
      sceneId: 'scene_1',
      blockIds: [0],
      text: `[0] ${blocks[0]}`,
    }],
  })
  const handledLabels = reviewCandidates
    .filter((candidate) => candidate.candidateRole === 'handled_prop')
    .map((candidate) => candidate.label)
    .join(' ')

  assert.match(handledLabels, /\uC791\uC740 \uB3CC \uB2E4\uC12F \uAC1C/u)
  assert.match(handledLabels, /\uBB3C\uB9E4/u)
  assert.ok(reviewCandidates.every((candidate) => candidate.sourceBlockIds.length > 0))
})

test('step3 world review diagnostics remove Korean leading subject markers from handled object labels', () => {
  const blocks = [
    '\uB2E4\uC717\uC774 \uBB3C\uB9E4\uB97C \uB4E4\uACE0 \uACE8\uB9AC\uC557 \uC55E\uC73C\uB85C \uAC78\uC5B4\uAC14\uC5B4\uC694.',
    '\uBBF8\uB098\uAC00 \uB3C4\uC790\uAE30 \uC0C8\uB97C \uB4E4\uACE0 \uC628\uC2E4 \uD1B5\uB85C\uB97C \uAC78\uC5C8\uC5B4\uC694.',
  ]
  const reviewCandidates = buildWorldReviewCandidatesFromSourceEvidence({
    script: blocks.join('\n'),
    blocks,
    scenes: [
      createScene({ id: 'scene_1', start_block_index: 0, end_block_index: 0 }),
      createScene({ id: 'scene_2', start_block_index: 1, end_block_index: 1 }),
    ],
    sceneBoundedEvidencePackets: [
      {
        sceneId: 'scene_1',
        blockIds: [0],
        text: `[0] ${blocks[0]}`,
      },
      {
        sceneId: 'scene_2',
        blockIds: [1],
        text: `[1] ${blocks[1]}`,
      },
    ],
  })
  const handledCandidates = reviewCandidates
    .filter((candidate) => candidate.candidateRole === 'handled_prop')
  const handledLabels = handledCandidates
    .map((candidate) => candidate.label)

  assert.ok(handledLabels.includes('\uBB3C\uB9E4'))
  assert.ok(handledLabels.includes('\uB3C4\uC790\uAE30 \uC0C8'))
  assert.ok(!handledLabels.includes('\uB2E4\uC717\uC774 \uBB3C\uB9E4'))
  assert.ok(!handledLabels.includes('\uBBF8\uB098\uAC00 \uB3C4\uC790\uAE30 \uC0C8'))
  assert.ok(handledCandidates.every((candidate) => candidate.reviewStatus === 'diagnostic_only'))
  assert.ok(handledCandidates.every((candidate) => candidate.sourceBlockIds.length > 0))
})

test('step3 world review diagnostics scan full script evidence when saved projects have no blocks', () => {
  const script = [
    '\uB2E4\uC717\uC740 \uB4E4\uD310\uC5D0\uC11C \uC591\uC744 \uC9C0\uCF30\uC5B4\uC694.',
    '\uD6C4\uBC18\uC5D0\uB294 \uC0AC\uC790\uC640 \uACF0\uC774 \uBB34\uB9AC\uB97C \uC704\uD611\uD588\uC5B4\uC694.',
  ].join('\n\n')
  const reviewCandidates = buildWorldReviewCandidatesFromSourceEvidence({
    script,
    blocks: [],
    scenes: [],
    sceneBoundedEvidencePackets: [],
  })
  const labels = reviewCandidates.map((candidate) => candidate.label || candidate.name || '')

  assert.ok(labels.includes('\uC591'))
  assert.ok(labels.includes('\uC0AC\uC790'))
  assert.ok(labels.includes('\uACF0'))
  assert.ok(reviewCandidates.every((candidate) => candidate.category === 'animal_creature_review'))
  assert.ok(reviewCandidates.every((candidate) => candidate.reviewStatus === 'diagnostic_only'))
})

test('step3 pass 1B minimal places retry adapter ignores schema-outside props', () => {
  const result = compactWorldEvidenceMinimalRetryPayload({
    places: [{
      name: 'Valley of Elah',
      description_en: 'battle valley',
      sourceBlockIds: [4],
    }],
    props: [{
      name: 'Sheep',
      description_en: 'livestock in the field',
      sourceBlockIds: [2],
      propRole: 'persistent_prop',
      actionEvidence: 'grazing',
    }],
  }, [
    createScene({ id: 'scene_1', start_block_index: 0, end_block_index: 3 }),
    createScene({ id: 'scene_2', start_block_index: 4, end_block_index: 8 }),
  ])

  assert.deepEqual(result.props, [])
  assert.equal(result.places.length, 1)
  assert.equal(result.places[0].name, 'Valley of Elah')
  assert.deepEqual(result.places[0].sceneIds, ['scene_2'])
})

test('step3 world location adapter injects location pass trace and ignores diagnostics', () => {
  const result = compactWorldLocationEvidencePayload({
    places: [{
      name: 'Ferry Deck',
      description_en: 'main scene deck',
      sceneIds: ['scene_ferry'],
      sourceBlockIds: [4, 3, 4],
    }],
    props: [{ name: 'Envelope', sourceBlockIds: [5] }],
    worldEntityCandidates: [{ label: 'Railing', candidateRole: 'set_piece_or_structure', sourceBlockIds: [4] }],
  })

  assert.equal(result.places.length, 1)
  assert.deepEqual(result.places[0].sourceBlockIds, [3, 4])
  assert.equal(result.places[0].sourcePass, 'pass_1b_world_locations')
  assert.equal(result.places[0].route, 'world_locations_full')
  assert.deepEqual(result.props, [])
  assert.deepEqual(result.worldEntityCandidates, [])
})

test('step3 full pass 1B adapter preserves source trace and bounded typed diagnostics', () => {
  const result = compactWorldEvidencePayload({
    places: [{
      name: 'Ferry Deck',
      description_en: 'main scene deck',
      sceneIds: ['scene_ferry'],
      sourceBlockIds: [4, 3, 4],
      referencedCharacterIds: ['char_ivo'],
      referencedPropIds: ['prop_envelope'],
      candidateRole: 'location_anchor',
      evidenceSummary: 'characters stand on the ferry deck',
    }],
    props: [{
      prop_id: 'prop_envelope',
      name: 'Sealed Envelope',
      description_en: 'sealed red envelope',
      asset_type: 'prop',
      visual_content: 'red paper envelope',
      sceneIds: ['scene_ferry'],
      sourceBlockIds: [5],
      referencedCharacterIds: ['char_ivo'],
      ownerName: 'Ivo',
      propRole: 'handled_prop',
      actionEvidence: 'Ivo hands the envelope to Sera',
      candidateRole: 'handled_prop',
      evidenceSummary: 'handed between characters',
    }],
    worldEntityCandidates: [
      {
        label: 'Ferry railing',
        normalizedLabel: 'ferry railing',
        candidateRole: 'set_piece_or_structure',
        reviewStatus: 'diagnostic_only',
        reason: 'blocking anchor',
        evidenceSummary: 'characters stand beside the railing',
        sourceBlockIds: [4],
        sceneIds: ['scene_ferry'],
        confidence: 0.72,
      },
      {
        label: 'Atmosphere',
        candidateRole: 'set_dressing',
        sourceBlockIds: [],
      },
      ...Array.from({ length: 30 }, (_, index) => ({
        label: `Review candidate ${index}`,
        candidateRole: 'set_dressing',
        sourceBlockIds: [index + 10],
      })),
    ],
  })

  assert.deepEqual(result.places[0].sourceBlockIds, [3, 4])
  assert.equal(result.places[0].sourcePass, 'pass_1b_world_evidence')
  assert.equal(result.places[0].route, 'world_evidence_full')
  assert.deepEqual(result.props[0].sourceBlockIds, [5])
  assert.equal(result.props[0].propRole, 'handled_prop')
  assert.equal(result.worldEntityCandidates.length, 24)
  assert.ok(result.worldEntityCandidates.every((candidate) => candidate.reviewStatus === 'diagnostic_only'))
  assert.ok(result.worldEntityCandidates.every((candidate) => candidate.sourceBlockIds.length > 0))
  assert.ok(result.worldEntityCandidates.some((candidate) => candidate.label === 'Ferry railing'))
  assert.ok(!result.worldEntityCandidates.some((candidate) => candidate.label === 'Atmosphere'))
})

test('step3 source-trace repair fills missing world evidence block ids from scene packets', () => {
  const repaired = repairWorldEvidenceSourceTraceFromPackets({
    places: [
      { name: 'rooftop greenhouse', description_en: 'source setting', route: 'world_locations_fallback' },
      { name: 'greenhouse aisle', description_en: 'source setting', route: 'world_locations_fallback' },
      { name: 'stairwell landing', description_en: 'source setting', route: 'world_locations_fallback' },
    ],
    props: [
      { name: 'repair map', description_en: 'source prop', route: 'world_diagnostics_fallback' },
    ],
    worldEntityCandidates: [
      { label: 'small potting table', candidateRole: 'set_dressing', route: 'world_diagnostics_fallback' },
    ],
  }, [
    { sceneId: 'scene_1', blockIds: [0], text: '[0] Mina and Theo meet at a rooftop greenhouse before sunrise.' },
    { sceneId: 'scene_2', blockIds: [3, 4], text: '[3] Inside the greenhouse aisle, Mina takes off the jacket. [4] Theo opens the repair map on a small potting table.' },
    { sceneId: 'scene_3', blockIds: [5], text: '[5] Later on the stairwell landing, Mina is no longer wearing the rain jacket.' },
  ])

  assert.deepEqual(repaired.places.map((place) => place.sourceBlockIds), [[0], [3], [5]])
  assert.deepEqual(repaired.places.map((place) => place.sceneIds), [['scene_1'], ['scene_2'], ['scene_3']])
  assert.deepEqual(repaired.props[0].sourceBlockIds, [4])
  assert.deepEqual(repaired.worldEntityCandidates[0].sourceBlockIds, [4])
})

test('step3 prop gate preserves rejected prop candidates as typed diagnostics', () => {
  const packets = [
    { sceneId: 'scene_1', blockIds: [1], text: '[1] Mina wears a yellow rain jacket and carries a cracked ceramic bird.' },
    { sceneId: 'scene_2', blockIds: [2], text: '[2] Theo opens the repair map on a small potting table.' },
    { sceneId: 'scene_3', blockIds: [3], text: '[3] The ceramic bird stays wrapped inside Mina satchel.' },
  ]
  const blockTextById = buildWorldEvidenceBlockTextMap(packets)
  const props = [
    {
      prop_id: 'rain_jacket_candidate',
      name: 'yellow rain jacket',
      propRole: 'wardrobe_or_worn_equipment',
      actionEvidence: 'Mina wears a yellow rain jacket.',
      sourceBlockIds: [1],
    },
    {
      prop_id: 'repair_map_candidate',
      name: 'repair map',
      propRole: 'handled_prop',
      actionEvidence: 'Theo opens the repair map.',
      sourceBlockIds: [2],
    },
    {
      prop_id: 'satchel_candidate',
      name: 'satchel',
      propRole: 'holder_container',
      actionEvidence: 'bird is wrapped inside satchel',
      sourceBlockIds: [3],
    },
  ]
  const materializedEntries = filterAndRankWorldPropCandidates(props, blockTextById, { limit: 1 })
  const diagnostics = buildWorldEntityCandidatesFromRejectedProps(props, materializedEntries, blockTextById)
  const rolesByLabel = Object.fromEntries(diagnostics.map((candidate) => [candidate.label, candidate.candidateRole]))

  assert.equal(materializedEntries.length, 1)
  assert.equal(materializedEntries[0].prop.name, 'repair map')
  assert.equal(rolesByLabel['yellow rain jacket'], 'wardrobe_or_worn_equipment')
  assert.equal(rolesByLabel.satchel, 'relation_state')
  assert.ok(diagnostics.every((candidate) => candidate.route === 'world_prop_gate_review_diagnostics'))
  assert.ok(diagnostics.every((candidate) => candidate.sourceBlockIds.length > 0))
})

test('scenario E world diagnostics preserve handled envelope and separate wardrobe, holder, and staging roles', () => {
  const blocks = [
    'Ivo stands on the ferry deck beside the railing, holding a sealed red envelope with a black wax mark.',
    'He hands the sealed red envelope to Sera.',
    'Sera pockets the sealed red envelope in the outer pocket of her long gray coat.',
    'She is wearing the faded denim jacket under the long gray coat.',
    'Later, Sera removes the envelope and places it on a small table. Both look at the table and say nothing.',
  ]
  const scenes = blocks.map((_, index) => createScene({
    id: `scenario_e_scene_${index + 1}`,
    start_block_index: index,
    end_block_index: index,
  }))
  const packets = buildSceneBoundedWorldEvidencePackets({
    blocks,
    scenes,
    knownCharacters: [{ name: 'Ivo' }, { name: 'Sera' }],
    localWorldCandidates: {},
  })
  const diagnostics = buildWorldReviewCandidatesFromSourceEvidence({
    blocks,
    scenes,
    sceneBoundedEvidencePackets: packets,
  })
  const labels = diagnostics.map((candidate) => candidate.label || '')
  const rolesByLabel = new Map(diagnostics.map((candidate) => [candidate.label, candidate.candidateRole || candidate.category]))
  const envelopeRoles = diagnostics
    .filter((candidate) => candidate.label === 'sealed red envelope')
    .map((candidate) => candidate.candidateRole || candidate.category)

  assert.ok(envelopeRoles.every((role) => role === 'handled_prop'))
  assert.equal(rolesByLabel.get('outer pocket of her long gray coat'), 'relation_state')
  assert.equal(rolesByLabel.get('long gray coat'), 'wardrobe_or_worn_equipment')
  assert.equal(rolesByLabel.get('faded denim jacket'), 'wardrobe_or_worn_equipment')
  assert.equal(rolesByLabel.get('small table'), 'set_dressing')
  assert.ok(!labels.some((label) => /^(?:it|anything|nothing|Sera|envelope|of her long gray coat|nd places it|nything)$/i.test(label)))
  assert.ok(!diagnostics.some((candidate) => /red envelope/i.test(candidate.label || '') && (candidate.candidateRole || candidate.category) === 'wardrobe_or_worn_equipment'))
})

test('world diagnostics use syntax boundaries instead of object allowlists for handled objects and worn layers', () => {
  const blocks = [
    'Ari pockets the brass token in the inner pocket of her blue field coat.',
    'Ari says nothing, then places it on a work table beside the lamp.',
    'Ari is wearing a dark utility jacket throughout the exchange.',
  ]
  const scenes = blocks.map((_, index) => createScene({
    id: `general_world_scene_${index + 1}`,
    start_block_index: index,
    end_block_index: index,
  }))
  const packets = buildSceneBoundedWorldEvidencePackets({
    blocks,
    scenes,
    knownCharacters: [{ name: 'Ari' }],
    localWorldCandidates: {},
  })
  const diagnostics = buildWorldReviewCandidatesFromSourceEvidence({
    blocks,
    scenes,
    sceneBoundedEvidencePackets: packets,
  })
  const labels = diagnostics.map((candidate) => candidate.label || '')
  const rolesByLabel = new Map(diagnostics.map((candidate) => [candidate.label, candidate.candidateRole || candidate.category]))

  assert.equal(rolesByLabel.get('brass token'), 'handled_prop')
  assert.equal(rolesByLabel.get('inner pocket of her blue field coat'), 'relation_state')
  assert.equal(rolesByLabel.get('work table beside the lamp'), 'set_dressing')
  assert.equal(rolesByLabel.get('dark utility jacket throughout the exchange'), 'wardrobe_or_worn_equipment')
  assert.ok(!labels.some((label) => /^(?:it|anything|nothing|of her blue field coat|nd places it|nything)$/i.test(label)))
})

test('world diagnostics preserve remove wardrobe transitions without treating removed story objects as wardrobe', () => {
  const blocks = [
    'Ari removes the blue coat and hangs it on a chair.',
    'Mira removes the bright rain shell before entering the room.',
    'Sera removes the red envelope and places it on a small table.',
  ]
  const scenes = blocks.map((_, index) => createScene({
    id: `remove_transition_scene_${index + 1}`,
    start_block_index: index,
    end_block_index: index,
  }))
  const packets = buildSceneBoundedWorldEvidencePackets({
    blocks,
    scenes,
    knownCharacters: [{ name: 'Ari' }, { name: 'Mira' }, { name: 'Sera' }],
    localWorldCandidates: {},
  })
  const diagnostics = buildWorldReviewCandidatesFromSourceEvidence({
    blocks,
    scenes,
    sceneBoundedEvidencePackets: packets,
  })
  const rolesByLabel = new Map(diagnostics.map((candidate) => [candidate.label, candidate.candidateRole || candidate.category]))

  assert.equal(rolesByLabel.get('blue coat'), 'wardrobe_or_worn_equipment')
  assert.equal(rolesByLabel.get('bright rain shell'), 'wardrobe_or_worn_equipment')
  assert.ok(!diagnostics.some((candidate) => /red envelope/i.test(candidate.label || '') && (candidate.candidateRole || candidate.category) === 'wardrobe_or_worn_equipment'))
})

test('world diagnostics drop pronoun-only down targets while preserving explicit down object labels', () => {
  const blocks = [
    'Mira removes the bright rain shell and sets it down.',
    'Ari places it down before opening the door.',
    'Sera puts it down beside the lamp.',
    'Theo sets the brass compass down beside the lamp.',
  ]
  const scenes = blocks.map((_, index) => createScene({
    id: `pronoun_down_scene_${index + 1}`,
    start_block_index: index,
    end_block_index: index,
  }))
  const packets = buildSceneBoundedWorldEvidencePackets({
    blocks,
    scenes,
    knownCharacters: [{ name: 'Mira' }, { name: 'Ari' }, { name: 'Sera' }, { name: 'Theo' }],
    localWorldCandidates: {},
  })
  const diagnostics = buildWorldReviewCandidatesFromSourceEvidence({
    blocks,
    scenes,
    sceneBoundedEvidencePackets: packets,
  })
  const labels = diagnostics.map((candidate) => candidate.label || '')
  const rolesByLabel = new Map(diagnostics.map((candidate) => [candidate.label, candidate.candidateRole || candidate.category]))

  assert.equal(rolesByLabel.get('bright rain shell'), 'wardrobe_or_worn_equipment')
  assert.equal(rolesByLabel.get('brass compass'), 'handled_prop')
  assert.ok(!labels.some((label) => /^(?:it|it down)$/i.test(label)))
})

test('step3 final location materialization preserves pass 1B trace fields', () => {
  const locations = materializeFinalLocationRecords([{
    name: 'Ferry Deck',
    description_en: 'main scene deck',
    semantic_note_en: 'deck where the handoff happens',
    sceneIds: ['scene_ferry'],
    sourceBlockIds: [2, 5],
    sourcePass: 'pass_1b_world_locations',
    route: 'world_locations_full',
    candidateRole: 'location_anchor',
    referencedCharacterIds: ['char_ivo'],
    referencedPropIds: ['prop_envelope'],
  }])

  assert.equal(locations[0].name, 'Ferry Deck')
  assert.deepEqual(locations[0].sceneIds, ['scene_ferry'])
  assert.deepEqual(locations[0].sourceBlockIds, [2, 5])
  assert.equal(locations[0].sourcePass, 'pass_1b_world_locations')
  assert.equal(locations[0].route, 'world_locations_full')
  assert.equal(locations[0].candidateRole, 'location_anchor')
  assert.deepEqual(locations[0].referencedPropIds, ['prop_envelope'])
})

test('step3 analysis keeps typed world diagnostics out of Step5 and render consumers', () => {
  const step5Source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\utils\\step5PromptComposer.js', 'utf8')
  const renderStateSource = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\utils\\renderState.js', 'utf8')
  const authoritySource = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\utils\\characterSheetAuthorityV2.js', 'utf8')

  assert.doesNotMatch(step5Source, /worldEntityCandidates|worldReviewCandidates|storyActorReviewCandidates|equipmentReviewCandidates/)
  assert.doesNotMatch(renderStateSource, /worldEntityCandidates|worldReviewCandidates|storyActorReviewCandidates|equipmentReviewCandidates/)
  assert.doesNotMatch(authoritySource, /worldEntityCandidates|worldReviewCandidates|storyActorReviewCandidates|equipmentReviewCandidates/)
})

test('world boundary policy filters worn and removed wearable candidates from final prop ranking', () => {
  const blockTextById = buildWorldEvidenceBlockTextMap([{
    text: '[1] Ari wears a bright rain shell over a black dress. [2] Ari takes off the bright rain shell and hangs it on a chair.',
  }])
  const candidate = {
    name: 'Bright Rain Shell',
    description_en: 'A bright rain shell worn and later removed.',
    propRole: 'wearable_or_costume',
    actionEvidence: 'worn, taken off',
    sourceBlockIds: [1, 2],
  }

  const boundary = classifyWorldPropCandidate(candidate, blockTextById)
  const ranked = filterAndRankWorldPropCandidates([candidate], blockTextById)

  assert.equal(boundary.wearableOnly, true)
  assert.equal(ranked.length, 0)
})

test('world boundary policy preserves carried and studied object candidates over worn clothing', () => {
  const blockTextById = buildWorldEvidenceBlockTextMap([{
    text: '[1] Ari wears a bright rain shell. [2] Ari carries a cracked wooden compass case. [3] Ari studies the cracked wooden compass case under the lamp.',
  }])
  const candidates = [
    {
      name: 'Bright Rain Shell',
      description_en: 'A bright rain shell worn by Ari.',
      propRole: 'wearable_or_costume',
      actionEvidence: 'worn',
      sourceBlockIds: [1],
    },
    {
      name: 'Cracked Wooden Compass Case',
      description_en: 'A cracked wooden compass case carried and studied by Ari.',
      propRole: 'handled_prop',
      actionEvidence: 'carried, studied',
      sourceBlockIds: [2, 3],
    },
  ]

  const ranked = filterAndRankWorldPropCandidates(candidates, blockTextById)

  assert.equal(ranked.length, 1)
  assert.equal(ranked[0].prop.name, 'Cracked Wooden Compass Case')
  assert.equal(ranked[0].boundaryRole.handled, true)
})

test('world boundary policy keeps accessory and surface-only clues out of final prop ranking', () => {
  const blockTextById = buildWorldEvidenceBlockTextMap([{
    text: '[1] Ari wears a clipped hairpin and a belt clipped at the waist. [2] Ari places notes on a small work table.',
  }])
  const accessoryOnly = {
    name: 'Clipped Hairpin',
    description_en: 'A clipped hairpin worn in Ari hair.',
    propRole: 'holder_or_accessory',
    actionEvidence: 'clipped',
    sourceBlockIds: [1],
  }
  const setSurfaceOnly = {
    name: 'Small Work Table',
    description_en: 'A small work table used as a staging surface.',
    propRole: 'set_surface_or_dressing',
    actionEvidence: 'surface',
    sourceBlockIds: [2],
  }

  assert.equal(classifyWorldPropCandidate(accessoryOnly, blockTextById).reviewOnly, true)
  assert.equal(classifyWorldPropCandidate(setSurfaceOnly, blockTextById).reviewOnly, true)
  assert.equal(filterAndRankWorldPropCandidates([accessoryOnly, setSurfaceOnly], blockTextById).length, 0)
})

test('world boundary policy does not promote weak container verbs with uncertain roles', () => {
  const blockTextById = buildWorldEvidenceBlockTextMap([{
    text: [
      '[1] Ari wears a wrapped scarf.',
      '[2] Ari wears a clipped hairpin.',
      '[3] Ari keeps wearing a coat.',
      '[4] A wrapped package rests near the door.',
    ].join(' '),
  }])
  const candidates = [
    {
      name: 'Wrapped Scarf',
      description_en: 'A wrapped scarf worn by Ari.',
      propRole: 'uncertain',
      actionEvidence: 'wrapped',
      sourceBlockIds: [1],
    },
    {
      name: 'Clipped Hairpin',
      description_en: 'A clipped hairpin worn by Ari.',
      propRole: '',
      actionEvidence: 'clipped',
      sourceBlockIds: [2],
    },
    {
      name: 'Coat',
      description_en: 'A coat Ari keeps wearing.',
      propRole: 'uncertain',
      actionEvidence: 'keeps wearing',
      sourceBlockIds: [3],
    },
    {
      name: 'Wrapped Package',
      description_en: 'A wrapped package near the door.',
      propRole: 'uncertain',
      actionEvidence: 'wrapped',
      sourceBlockIds: [4],
    },
  ]

  candidates.forEach((candidate) => {
    assert.equal(classifyWorldPropCandidate(candidate, blockTextById).handled, false)
  })
  assert.equal(filterAndRankWorldPropCandidates(candidates, blockTextById).length, 0)
})

test('world boundary policy can retain recurring weak-container objects with persistent prop role', () => {
  const blockTextById = buildWorldEvidenceBlockTextMap([{
    text: '[1] Ari notices a wrapped signal object on the bench. [2] The wrapped signal object stays beside the notebook.',
  }])
  const candidate = {
    name: 'Wrapped Signal Object',
    description_en: 'A wrapped signal object that recurs as a persistent story object.',
    propRole: 'persistent_prop',
    actionEvidence: 'wrapped',
    sourceBlockIds: [1, 2],
  }

  const boundary = classifyWorldPropCandidate(candidate, blockTextById)
  const ranked = filterAndRankWorldPropCandidates([candidate], blockTextById)

  assert.equal(boundary.handled, true)
  assert.equal(ranked.length, 1)
  assert.equal(ranked[0].prop.name, 'Wrapped Signal Object')
})

test('step3 split world prompts preserve existing local candidates in the matching pass', () => {
  const localWorldCandidates = {
    places: [{ name: 'Existing Dock', description_en: 'A known dock.', sceneIds: ['scene_1'] }],
    props: [{ prop_id: 'prop_letter', name: 'Letter', asset_type: 'prop', description_en: 'A known letter.', sceneIds: ['scene_1'] }],
  }
  const packets = buildSceneBoundedWorldEvidencePackets({
    blocks: ['Scene 1', 'Sera places the letter on a small table.'],
    scenes: [{ id: 'scene_1', start_block_index: 0, end_block_index: 1 }],
    knownCharacters: [{ name: 'Sera' }],
    localWorldCandidates,
  })
  const locationPrompt = buildStep3WorldLocationEvidencePrompt(localWorldCandidates, '', { sceneBoundedEvidencePackets: packets })
  const diagnosticsPrompt = buildStep3WorldEvidencePrompt(localWorldCandidates, '', { sceneBoundedEvidencePackets: packets })

  assert.match(locationPrompt, /Compact local place candidates:/i)
  assert.match(locationPrompt, /name=Existing Dock/i)
  assert.doesNotMatch(locationPrompt, /Compact local prop candidates:/i)
  assert.match(diagnosticsPrompt, /Compact local prop candidates:/i)
  assert.match(diagnosticsPrompt, /name=Letter/i)
  assert.match(locationPrompt, /localPlaceHints=Existing Dock/i)
  assert.doesNotMatch(locationPrompt, /localPropHints=Letter/i)
  assert.match(diagnosticsPrompt, /localPropHints=Letter/i)
})

test('step3 character index prompt stays thin and keeps explicit wardrobe indexing', () => {
  const prompt = buildStep3CharacterIndexPrompt([
    {
      label: 'Ella',
      aliasCandidates: ['Ella'],
      mentionBlockIds: [0, 4],
      explicitWardrobeBlockIds: [0],
      mentionCount: 2,
      firstAppearanceBlockId: 0,
      lastAppearanceBlockId: 4,
      sceneIds: ['scene_1'],
      sampleMentions: ['Ella adjusts her cardigan.'],
    },
  ])

  assert.match(prompt, /thin indexer, not a final owner\/coreference judge/i)
  assert.match(prompt, /Compact local candidate list:/i)
  assert.match(prompt, /aliasCandidates may include only character-identifying labels/i)
  assert.match(prompt, /Do not emit biometric slots, wardrobe states/i)
  assert.match(prompt, /\[candidate 1\]/i)
  assert.match(prompt, /label=Ella/i)
})

test('step3 character-scoped evidence prompt preserves explicit clothing in compact tier path', () => {
  const prompt = buildStep3CharacterScopedEvidencePrompt(
    'Sister',
    [
      { index: 12, text: 'Sister puts on a coat before leaving.' },
      { index: 13, text: 'She pauses at the doorway.' },
    ],
    '',
    'tier3',
    ['Older Sister']
  )

  assert.match(prompt, /exactly one character in the output array/i)
  assert.match(prompt, /Explicit clothing evidence like coat, cardigan, jacket, apron, uniform, scarf must survive/i)
  assert.match(prompt, /compact Tier 2\/3 evidence pass/i)
  assert.match(prompt, /\[#12\] Sister puts on a coat before leaving\./i)
})

test('step3 character evidence minimal retry prompt avoids the full character evidence schema', () => {
  const prompt = buildStep3CharacterScopedEvidenceMinimalRetryPrompt(
    'Theo',
    [
      { index: 0, text: 'Theo wears a faded mechanic uniform and keeps a folded repair map clipped to his belt.' },
      { index: 1, text: 'Theo puts on a gray work coat over his mechanic uniform before they leave.' },
      { index: 2, text: 'Theo looks toward Mina.' },
      { index: 3, text: 'Theo waits.' },
      { index: 4, text: 'This block should be capped out.' },
    ],
    '',
    'tier2',
    ['Theo'],
  )

  assert.match(prompt, /MAX_TOKENS truncation/i)
  assert.match(prompt, /minimal retry JSON schema/i)
  assert.match(prompt, /exactly one character/i)
  assert.match(prompt, /no biometric prose, no candidate objects, no variants, no activation states/i)
  assert.doesNotMatch(prompt, /recurringDefaultCandidates|removableLayerCandidates|activationStateCandidates/)
  assert.doesNotMatch(prompt, /This block should be capped out/i)
})

test('step3 character index prompt rejects pronouns as alias candidates', () => {
  const prompt = buildStep3CharacterIndexPrompt([
    {
      label: '엘라',
      aliasCandidates: ['Ella', '그녀'],
      mentionBlockIds: [2, 6],
      explicitWardrobeBlockIds: [],
      mentionCount: 2,
      firstAppearanceBlockId: 2,
      lastAppearanceBlockId: 6,
      sceneIds: ['scene_1'],
      sampleMentions: ['Ella waits by the window.'],
    },
  ])

  assert.match(prompt, /Do not include pronouns like 그녀, 그, he, she, they/i)
})

test('step3 analysis source separates recurring role-label promotion from pronoun suppression', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /STEP3_RECURRING_ROLE_LABELS/)
  assert.match(source, /STEP3_RECURRING_ROLE_LABELS[\s\S]*hasPromotableRecurringRoleCue/)
  assert.match(source, /STEP3_ALIAS_STOPWORDS/)
  assert.match(source, /STEP3_ALIAS_STOPWORDS[\s\S]*woman[\s\S]*man/)
  assert.match(source, /hasPromotableRecurringRoleCue/)
})

test('step3 analysis source keeps a deterministic local place floor for scene-local location phrases', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /STEP3_LOCATION_CANDIDATE_PATTERNS/)
  assert.match(source, /Quiet Room/)
  assert.match(source, /Alley/)
  assert.match(source, /Riverside Path/)
  assert.match(source, /Dock/)
  assert.match(source, /Waterside/)
  assert.match(source, /buildLocalWorldEvidenceCandidates/)
})

test('step3 analysis source adds a recall sanity gate before final success', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /buildStep3RecallSanityErrorMessage/)
  assert.match(source, /multi-scene script yielded 0 places/i)
  assert.match(source, /recurring secondary cues were dropped/i)
  assert.match(source, /countStep3ScriptSceneLikeUnits/)
  assert.match(source, /countStep3ScriptSceneLikeUnitsFromText/)
  assert.match(source, /recallSanityError = buildStep3RecallSanityErrorMessage/)
  assert.match(source, /if \(recallSanityError\)\s*\{\s*throw new Error\(recallSanityError\)/s)
})

test('step3 analysis source suppresses non-entity tokens before character candidate promotion', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /STEP3_CHARACTER_NON_ENTITY_STOPWORDS/)
  assert.match(source, /STEP3_CHARACTER_PREDICATE_SUFFIX_RE/)
  assert.match(source, /shouldAdmitHumanCandidateToken/)
  assert.match(source, /hasStrongLatinCharacterContext/)
  assert.match(source, /hasStrongCharacterCandidateEvidence/)
  assert.match(source, /weak_latin_titlecase_context/)
  assert.match(source, /failed_human_candidate_admission/)
  assert.match(source, /classifyCharacterCandidateLabel/)
  assert.match(source, /entityType:\s*'reject'/)
  assert.match(source, /place_like_surface/)
  assert.match(source, /prop_like_surface/)
})

test('step3 Latin character admission requires participation context instead of Title Case alone', () => {
  const existingAliasMap = new Map()
  const options = {
    existingAliasMap,
    isRecurringRole: () => false,
    hasHumanReferenceContext: () => false,
  }
  const accepted = [
    { label: 'Ivo', sampleMentions: ['Ivo stands beside a ferry railing wearing a faded denim jacket.'], sourceTypes: ['latin_token'] },
    { label: 'Sera', sampleMentions: ['A second character, Sera, waits several steps away with empty hands.'], sourceTypes: ['latin_token'] },
    { label: 'Mina', sampleMentions: ['Mina waits near the greenhouse aisle.'], sourceTypes: ['latin_token'] },
    { label: 'Theo', sampleMentions: ['Later, Theo walks across the stairwell landing.'], sourceTypes: ['latin_token'] },
  ].filter((entry) => hasStrongStep3CharacterCandidateEvidence(entry, options)).map((entry) => entry.label)

  const rejected = [
    { label: 'The', sampleMentions: ['The envelope remains sealed.'], sourceTypes: ['latin_token'] },
    { label: 'Both', sampleMentions: ['Both characters look toward the table.'], sourceTypes: ['latin_token'] },
    { label: 'Later', sampleMentions: ['Later, Theo walks across the stairwell landing.'], sourceTypes: ['latin_token'] },
  ].filter((entry) => !hasStrongStep3CharacterCandidateEvidence(entry, options)).map((entry) => entry.label)

  assert.deepEqual(accepted, ['Ivo', 'Sera', 'Mina', 'Theo'])
  assert.deepEqual(rejected, ['The', 'Both', 'Later'])
  assert.equal(hasStrongLatinCharacterContext('The', ['The envelope remains sealed.']), false)
  assert.equal(hasStrongLatinCharacterContext('Ivo', ['Ivo stands beside a ferry railing.']), true)
})

test('step3 trusted existing aliases remain stronger than Latin surface checks', () => {
  const trustedAliasMap = new Map([['ella', 'Ella'], ['mina', 'Mina'], ['theo', 'Theo']])
  const options = {
    existingAliasMap: trustedAliasMap,
    isRecurringRole: () => false,
    hasHumanReferenceContext: () => false,
  }

  assert.equal(hasStrongStep3CharacterCandidateEvidence({
    label: 'Ella',
    sampleMentions: ['Ella.'],
    sourceTypes: [],
  }, options), true)
  assert.equal(hasStrongStep3CharacterCandidateEvidence({
    label: 'Mina',
    sampleMentions: ['Mina.'],
    sourceTypes: ['approved_prior_match'],
  }, options), true)
  assert.equal(hasStrongStep3CharacterCandidateEvidence({
    label: 'Theo',
    sampleMentions: ['Theo is listed in the prior cast.'],
    sourceTypes: [],
  }, options), true)
  assert.equal(hasStrongStep3CharacterCandidateEvidence({
    label: 'Later',
    sampleMentions: ['Later, Theo walks across the stairwell landing.'],
    sourceTypes: ['latin_token'],
  }, options), false)
  assert.equal(hasStrongStep3CharacterCandidateEvidence({
    label: 'The',
    sampleMentions: ['The envelope remains sealed.'],
    sourceTypes: ['latin_token'],
  }, options), false)
})

test('step3 existing-character trust requires value-backed manual or approved authority', () => {
  const step3Source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const trustedEntryBody = step3Source.slice(
    step3Source.indexOf('function isTrustedExistingCharacterEntry'),
    step3Source.indexOf('function buildExistingCharacterAliasMap'),
  )
  assert.doesNotMatch(step3Source, /Boolean\(character\?\.manualOverride \|\| character\?\.manualOverrides\)/)
  assert.match(step3Source, /hasExplicitFinalCharacterPersistenceAuthority\(character/)
  assert.match(step3Source, /manualOverridesMeta:\s*\{[\s\S]*source:\s*'user_edit'/)
  assert.doesNotMatch(trustedEntryBody, /hasTrustedAuthority/)
  assert.doesNotMatch(trustedEntryBody, /source === 'manual_override'/)

  assert.equal(hasExplicitFinalCharacterPersistenceAuthority({ name: 'Milo', manualOverrides: {} }), false)
  assert.equal(hasExplicitFinalCharacterPersistenceAuthority({ name: 'Milo', manualOverride: {} }), false)
  assert.equal(hasExplicitFinalCharacterPersistenceAuthority({ name: 'Milo', manualOverrides: { styling: '   ' } }), false)
  assert.equal(hasExplicitFinalCharacterPersistenceAuthority({ name: 'Milo', manualOverrides: { styling: 'user-selected silhouette' } }), false)
  assert.equal(hasExplicitFinalCharacterPersistenceAuthority({
    name: 'Milo',
    manualOverrides: { styling: 'user-selected silhouette' },
    manualOverridesMeta: { styling: { source: 'user_edit' } },
  }), true)
  assert.equal(hasExplicitFinalCharacterPersistenceAuthority({
    name: 'Milo',
    manualOverrides: { biometric: 'user-selected face notes' },
    manualOverridesMeta: { biometric: { source: 'user_edit' } },
  }), true)
  assert.equal(hasExplicitFinalCharacterPersistenceAuthority({
    name: 'Milo',
    manualOverride: { styling: 'user-selected legacy styling' },
    manualOverrideMeta: { styling: { source: 'user_edit' } },
  }), true)
  assert.equal(hasExplicitFinalCharacterPersistenceAuthority({
    name: 'Milo',
    characterSheetBiometricProjection: {
      selectedSource: 'manual_override',
      lifecycle: 'approved',
    },
  }), false)
  assert.equal(hasExplicitFinalCharacterPersistenceAuthority({
    name: 'Milo',
    characterSheetBiometricProjection: {
      selectedSource: 'manual_override',
      lifecycle: 'approved',
      selectedValue: 'manual biometric notes',
    },
  }), false)
  assert.equal(hasExplicitFinalCharacterPersistenceAuthority({
    name: 'Milo',
    manualOverrides: { biometric: 'manual biometric notes' },
    manualOverridesMeta: { biometric: { source: 'user_edit' } },
    characterSheetBiometricProjection: {
      selectedSource: 'manual_override',
      lifecycle: 'approved',
      selectedValue: 'manual biometric notes',
    },
  }), true)
  assert.equal(hasExplicitFinalCharacterPersistenceAuthority({
    name: 'Milo',
    characterSheetAuthorityV2: {
      biometric: {
        selectedSource: 'trusted_prior',
        lifecycle: 'approved',
        selectedValue: 'approved prior biometric',
      },
    },
  }), true)

  const weakExistingMention = {
    label: 'Milo',
    sampleMentions: ['Milo.'],
    sourceTypes: ['latin_name_surface'],
  }
  assert.equal(hasStrongStep3CharacterCandidateEvidence(weakExistingMention, {
    existingAliasMap: new Map(),
    isRecurringRole: () => false,
    hasHumanReferenceContext: () => false,
  }), false)
  assert.equal(hasStrongStep3CharacterCandidateEvidence(weakExistingMention, {
    existingAliasMap: new Map([['milo', 'Milo']]),
    isRecurringRole: () => false,
    hasHumanReferenceContext: () => false,
  }), true)
})

test('step3 Korean character admission rejects predicate and action tokens while preserving valid names', () => {
  const david = '\uB2E4\uC717'
  const saul = '\uC0AC\uC6B8'
  const goliath = '\uACE8\uB9AC\uC557'
  const called = '\uBD88\uB800\uC5B4\uC694'
  const fight = '\uC2F8\uC6B8'
  const options = {
    existingAliasMap: new Map(),
    isRecurringRole: () => false,
    hasHumanReferenceContext: (sample = '') => new RegExp([david, saul, goliath, '\uC655', '\uC18C\uB144', '\uAC70\uC778'].join('|'), 'u').test(sample),
  }

  const accepted = [
    { label: david, sampleMentions: [david + '\uC740 \uC591\uC744 \uCE58\uB294 \uC18C\uB144\uC774\uC5C8\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
    { label: saul, sampleMentions: ['\uC774\uC2A4\uB77C\uC5D8 \uC655 ' + saul + '\uC774 ' + david + '\uC744 ' + called + '.'], sourceTypes: ['hangul_token'] },
    { label: goliath, sampleMentions: [goliath + '\uC740 \uD070 \uAC70\uC778\uC73C\uB85C \uC11C \uC788\uC5C8\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
  ].filter((entry) => hasStrongStep3CharacterCandidateEvidence(entry, options)).map((entry) => entry.label)

  const rejected = [
    { label: called, sampleMentions: [david + '\uC744 ' + called + '.', saul + '\uC655\uC774 ' + david + '\uC744 ' + called + '.'], sourceTypes: ['hangul_token'] },
    { label: fight, sampleMentions: [goliath + '\uACFC ' + fight + ' \uC218 \uC788\uB294 \uC6A9\uAE30\uB97C \uC8FC\uC138\uC694.', '\uB098\uC640 ' + fight + ' \uC790\uAC00 \uC788\uB290\uB0D0.', '\uC790\uC2E0\uC758 \uAC11\uC637\uACFC ' + fight + ' \uBB34\uAE30\uB97C \uC8FC\uC5C8\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
  ].filter((entry) => !hasStrongStep3CharacterCandidateEvidence(entry, options)).map((entry) => entry.label)

  assert.deepEqual(accepted, [david, saul, goliath])
  assert.deepEqual(rejected, [called, fight])
  assert.equal(looksLikeKoreanPredicateActionCandidate(called, david + '\uC744 ' + called + '.'), true)
  assert.equal(looksLikeKoreanPredicateActionCandidate(fight, goliath + '\uACFC ' + fight + ' \uC218 \uC788\uB294 \uC6A9\uAE30\uB97C \uC8FC\uC138\uC694.'), true)
  assert.equal(looksLikeKoreanPredicateActionCandidate(fight, '\uB108\uD76C \uC911\uC5D0\uC11C \uB098\uC640 ' + fight + ' \uC790\uAC00 \uC788\uB290\uB0D0?!'), true)
  assert.equal(looksLikeKoreanPredicateActionCandidate(fight, '\uC790\uC2E0\uC758 \uAC11\uC637\uACFC ' + fight + ' \uBB34\uAE30\uB97C \uC8FC\uC5C8\uC5B4\uC694.'), true)
  assert.equal(looksLikeKoreanPredicateActionCandidate(saul, saul + ' \uC655\uC740 ' + david + '\uC744 ' + called + '.'), false)
  assert.equal(looksLikeKoreanPredicateActionCandidate(saul, '\uC655 ' + saul + '\uC740 ' + david + '\uC744 ' + called + '.'), false)
  assert.equal(looksLikeKoreanPredicateActionCandidate(david + '\uC774\uC5D0\uC694', david + '\uC774\uC5D0\uC694.'), true)
  assert.equal(looksLikeKoreanPredicateActionCandidate(saul + '\uC655\uC774', saul + '\uC655\uC774 ' + david + '\uC744 ' + called + '.'), true)
  assert.equal(looksLikeKoreanPredicateActionCandidate(saul, saul + '\uC655\uC774 ' + david + '\uC744 ' + called + '.'), false)
  assert.equal(looksLikeKoreanPredicateActionCandidate(goliath + '\uC774\uC5C8\uC5B4\uC694', goliath + '\uC774\uC5C8\uC5B4\uC694.'), true)
  assert.equal(looksLikeKoreanPredicateActionCandidate(goliath, goliath + '\uC774\uC5C8\uC5B4\uC694.'), false)
})

test('step3 Korean admission uses bounded representative evidence instead of first weak mentions only', () => {
  const david = '\uB2E4\uC717'
  const saul = '\uC0AC\uC6B8'
  const goliath = '\uACE8\uB9AC\uC557'
  const olderBrothers = '\uD615\uB4E4'
  const philistine = '\uBE14\uB808\uC14B'
  const israel = '\uC774\uC2A4\uB77C\uC5D8'
  const fight = '\uC2F8\uC6B8'
  const called = '\uBD88\uB800\uC5B4\uC694'
  const hasHumanReferenceContext = (sample = '') => new RegExp([
    '\uC18C\uB144',
    '\uBAA9\uB3D9',
    '\uC655',
    '\uAC70\uC778',
    '\uB300\uC7A5',
    '\uC804\uC0AC',
    '\uB9D0\uD588',
    '\uBD80\uB974',
    '\uBD88\uB824',
  ].join('|'), 'u').test(sample)
  const options = {
    existingAliasMap: new Map(),
    isRecurringRole: () => false,
    hasHumanReferenceContext,
  }
  const davidSamples = [
    david + '\uC774 \uD558\uB098\uB2D8\uC744 \uC5BC\uB9C8\uB098 \uC0AC\uB791\uD588\uB0D0\uBA74',
    david + '\uC740 \uC218\uAE08\uC774\uB77C\uB294 \uC545\uAE30\uB97C \uCE58\uBA70 \uB178\uB798\uD558\uACE4 \uD588\uB294\uB370,',
    david + '\uC740 \uB9C8\uC74C\uC73C\uB85C \uAE30\uB3C4\uD588\uC5B4\uC694.',
    '\uC544\uBC84\uC9C0\uB294 ' + david + '\uC744 \uD615\uB4E4\uC774 \uC788\uB294 \uACF3\uC73C\uB85C \uBCF4\uB0B4\uC694.',
    '\uC18C\uB144 ' + david + '\uC740 ' + saul + ' \uC655\uC5D0\uAC8C \uBD88\uB824 \uAC14\uC5B4\uC694.',
    david + '\uC740 ' + goliath + '\uACFC \uB9C8\uC8FC \uC11C\uC11C \uB9D0\uD588\uC5B4\uC694.',
    david + '\uC740 \uC791\uC740 \uB3CC \uB2E4\uC12F \uAC1C\uC640 \uBB3C\uB9E4\uB97C \uC900\uBE44\uD588\uC5B4\uC694.',
  ]
  const firstTwoOnly = { label: david, sampleMentions: davidSamples.slice(0, 2), sourceTypes: ['hangul_token'] }
  assert.equal(hasStrongStep3CharacterCandidateEvidence(firstTwoOnly, options), false)

  const admissionEvidenceMentions = buildStep3AdmissionEvidenceMentions({
    label: david,
    sampleMentions: davidSamples,
    sourceTypes: ['hangul_token'],
  }, {
    limit: 5,
    hasHumanReferenceContext,
  })
  assert.ok(admissionEvidenceMentions.length <= 5)
  assert.ok(admissionEvidenceMentions.some((sample) => sample.includes('\uC18C\uB144 ' + david)))
  assert.ok(admissionEvidenceMentions.some((sample) => sample.includes(goliath)))
  const finalFilterSampleText = getStep3AdmissionSampleText({
    sampleMentions: davidSamples.slice(0, 2),
    admissionEvidenceMentions,
  })
  assert.match(finalFilterSampleText, new RegExp('\uC18C\uB144\\s*' + david, 'u'))
  assert.match(finalFilterSampleText, new RegExp(goliath, 'u'))
  assert.equal(hasStrongStep3CharacterCandidateEvidence({
    ...firstTwoOnly,
    admissionEvidenceMentions,
  }, options), true)

  const accepted = [
    { label: david, sampleMentions: davidSamples.slice(0, 2), admissionEvidenceMentions, sourceTypes: ['hangul_token'] },
    { label: saul, sampleMentions: ['\uC655 ' + saul + '\uC774 ' + david + '\uC744 ' + called + '.'], sourceTypes: ['hangul_token'] },
    { label: goliath, sampleMentions: [philistine + ' \uAD70\uB300\uC758 \uB300\uC7A5 ' + goliath + '\uC740 \uD070 \uAC70\uC778\uC774\uC5C8\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
    { label: fight, sampleMentions: ['\uB108\uD76C \uC911\uC5D0\uC11C \uB098\uC640 ' + fight + ' \uC790\uAC00 \uC788\uB290\uB0D0?!'], sourceTypes: ['hangul_token'] },
    { label: olderBrothers, sampleMentions: [david + '\uC758 ' + olderBrothers + '\uC740 \uC804\uC7C1\uD130\uC5D0 \uC788\uC5C8\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
    { label: philistine, sampleMentions: [philistine + ' \uAD70\uB300\uAC00 ' + israel + ' \uC9C4\uC601\uC744 \uD5A5\uD574 \uC678\uCCE4\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
    { label: israel, sampleMentions: [israel + ' \uAD70\uB300\uAC00 \uC804\uC7C1\uD130\uC5D0 \uBAA8\uC600\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
  ].filter((entry) => hasStrongStep3CharacterCandidateEvidence(entry, options)).map((entry) => canonicalizeKoreanCharacterMention(entry.label))
  assert.deepEqual(accepted, [david, saul, goliath])
  assert.equal(classifyKoreanNarrativeEntityCandidate(olderBrothers, david + '\uC758 ' + olderBrothers + '\uC740 \uC804\uC7C1\uD130\uC5D0 \uC788\uC5C8\uC5B4\uC694.').entityType, 'role_group')
  assert.equal(classifyKoreanNarrativeEntityCandidate(philistine, philistine + ' \uAD70\uB300\uAC00 ' + israel + ' \uC9C4\uC601\uC744 \uD5A5\uD574 \uC678\uCCE4\uC5B4\uC694.').entityType, 'group_faction')

  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /const admissionSampleText = getStep3AdmissionSampleText\(entry\)/)
  assert.match(source, /admissionEvidenceMentions:\s*buildStep3AdmissionEvidenceMentions\(/)
  assert.doesNotMatch(source, /shouldAdmitHumanCandidateToken\(entry\.label,\s*\(entry\.sampleMentions\s*\|\|\s*\[\]\)\.join\(' '\)/)
})

test('step3 Korean mention policy canonicalizes particles and defers groups without admitting ordinary targets', () => {
  const david = '\uB2E4\uC717'
  const saul = '\uC0AC\uC6B8'
  const goliath = '\uACE8\uB9AC\uC557'
  const olderBrother = '\uD615'
  const olderBrothers = '\uD615\uB4E4'
  const philistine = '\uBE14\uB808\uC14B'
  const israel = '\uC774\uC2A4\uB77C\uC5D8'
  const fight = '\uC2F8\uC6B8'

  assert.deepEqual(
    [goliath + '\uC740', goliath + '\uC774', goliath + '\uACFC', goliath + '\uB3C4'].map((value) => canonicalizeKoreanCharacterMention(value)),
    [goliath, goliath, goliath, goliath]
  )
  assert.deepEqual(
    [david + '\uC774', david + '\uC740', david + '\uACFC'].map((value) => canonicalizeKoreanCharacterMention(value)),
    [david, david, david]
  )

  const options = {
    existingAliasMap: new Map(),
    isRecurringRole: () => false,
    hasHumanReferenceContext: (sample = '') => new RegExp([david, saul, goliath, '\uC655', '\uC18C\uB144', '\uAC70\uC778', '\uB300\uC7A5', '\uC804\uC0AC', '\uBAA9\uB3D9'].join('|'), 'u').test(sample),
  }
  const accepted = [
    { label: david + '\uC774', sampleMentions: [david + '\uC774 \uC18D\uD55C ' + israel + ' \uBC31\uC131\uB4E4\uACFC \uD568\uAED8 \uC788\uC5C8\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
    { label: david, sampleMentions: ['\uC18C\uB144 ' + david + '\uC740 ' + saul + ' \uC655\uC5D0\uAC8C \uBD88\uB824 \uAC14\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
    { label: saul, sampleMentions: ['\uC655 ' + saul + '\uC774 ' + david + '\uC744 \uBD88\uB800\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
    { label: saul, sampleMentions: [israel + ' \uBC31\uC131\uC744 \uC774\uB044\uB294 \uC655 ' + saul + '\uB3C4 ' + david + '\uC744 \uBCF4\uC558\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
    { label: goliath + '\uC740', sampleMentions: [goliath + '\uC740 \uD070 \uAC70\uC778\uC774\uC790 \uC804\uC0AC\uC600\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
    { label: goliath, sampleMentions: [philistine + ' \uAD70\uB300\uC758 \uB300\uC7A5 ' + goliath + '\uC740 \uD070 \uAC70\uC778\uC774\uC5C8\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
  ].filter((entry) => hasStrongStep3CharacterCandidateEvidence(entry, options)).map((entry) => canonicalizeKoreanCharacterMention(entry.label))
  assert.deepEqual(accepted, [david, david, saul, saul, goliath, goliath])

  assert.equal(classifyKoreanNarrativeEntityCandidate(david, '\uC18C\uB144 ' + david + '\uC740 ' + saul + ' \uC655\uC5D0\uAC8C \uBD88\uB824 \uAC14\uC5B4\uC694.').entityType, 'character')
  assert.equal(classifyKoreanNarrativeEntityCandidate(saul, israel + ' \uBC31\uC131\uC744 \uC774\uB044\uB294 \uC655 ' + saul + '\uB3C4 ' + david + '\uC744 \uBCF4\uC558\uC5B4\uC694.').entityType, 'character')
  assert.equal(classifyKoreanNarrativeEntityCandidate(goliath, philistine + ' \uAD70\uB300\uC758 \uB300\uC7A5 ' + goliath + '\uC740 \uD070 \uAC70\uC778\uC774\uC5C8\uC5B4\uC694.').entityType, 'character')
  assert.equal(classifyKoreanNarrativeEntityCandidate(olderBrother, david + '\uC758 \uB450 ' + olderBrother + '\uC740 \uC804\uC7C1\uD130\uC5D0 \uC788\uC5C8\uC5B4\uC694.').entityType, 'role_group')
  assert.equal(classifyKoreanNarrativeEntityCandidate(olderBrothers, olderBrothers + '\uC740 \uC804\uC7C1\uD130\uC5D0\uC11C \uD568\uAED8 \uC788\uC5C8\uC5B4\uC694.').entityType, 'role_group')
  assert.equal(classifyKoreanNarrativeEntityCandidate(philistine, philistine + ' \uAD70\uB300\uAC00 ' + israel + ' \uC9C4\uC601\uC744 \uD5A5\uD574 \uC678\uCCE4\uC5B4\uC694.').entityType, 'group_faction')
  assert.equal(classifyKoreanNarrativeEntityCandidate(israel, israel + ' \uAD70\uB300\uAC00 \uC804\uC7C1\uD130\uC5D0 \uBAA8\uC600\uC5B4\uC694.').entityType, 'group_faction')
  assert.equal(classifyKoreanNarrativeEntityCandidate(fight, '\uB108\uD76C \uC911\uC5D0\uC11C \uB098\uC640 ' + fight + ' \uC790\uAC00 \uC788\uB290\uB0D0?!').entityType, 'reject')
  assert.equal(classifyKoreanNarrativeEntityCandidate(fight, '\uC790\uC2E0\uC758 \uAC11\uC637\uACFC ' + fight + ' \uBB34\uAE30\uB97C \uC8FC\uC5C8\uC5B4\uC694.').entityType, 'reject')
  assert.equal(hasKoreanParticipantMentionContext(goliath, [goliath + '\uC740 \uD070 \uAC70\uC778\uC774\uC790 ' + philistine + '\uC758 \uB300\uC7A5\uC774\uC5C8\uC5B4\uC694.']), true)
  assert.equal(hasKoreanParticipantMentionContext('\uBB34\uAE30', ['\uC790\uC2E0\uC758 \uAC11\uC637\uACFC ' + fight + ' \uBB34\uAE30\uB97C \uC8FC\uC5C8\uC5B4\uC694.']), false)
})

test('step3 deferred story actor diagnostics groups near-match faction aliases without promoting them', () => {
  const philistine = '\uBE14\uB808\uC14B'
  const philistineTypo = '\uBE0C\uB808\uC14B'
  const israel = '\uC774\uC2A4\uB77C\uC5D8'
  const groups = buildDeferredNarrativeEntityCanonicalGroups([
    {
      label: philistine,
      rawLabel: philistine,
      entityType: 'group_faction',
      rejectReason: 'group_faction_deferred',
      mentionBlockIds: [27, 32, 34],
      sampleMentions: [philistine + ' \uAD70\uB300\uAC00 \uC9C4\uC744 \uCCE4\uC5B4\uC694.'],
    },
    {
      label: philistineTypo,
      rawLabel: philistineTypo,
      entityType: 'group_faction',
      rejectReason: 'group_faction_deferred',
      mentionBlockIds: [29],
      sampleMentions: [philistineTypo + ' \uC0AC\uB78C\uB4E4\uC740 \uACE8\uC9DC\uAE30 \uB108\uBA38\uC5D0 \uC788\uC5C8\uC5B4\uC694.'],
    },
    {
      label: israel,
      rawLabel: israel,
      entityType: 'group_faction',
      rejectReason: 'group_faction_deferred',
      mentionBlockIds: [35, 36],
      sampleMentions: [israel + ' \uAD70\uB300\uB3C4 \uBAA8\uC600\uC5B4\uC694.'],
    },
  ])

  assert.equal(groups.length, 2)
  const philistineGroup = groups.find((group) => group.canonicalLabel === philistine)
  assert.ok(philistineGroup)
  assert.ok(philistineGroup.rawMentionLabels.includes(philistineTypo))
  assert.equal(philistineGroup.possibleAliases[0]?.label, philistineTypo)
  assert.equal(philistineGroup.possibleAliases[0]?.possibleAliasOf, philistine)
  assert.equal(philistineGroup.entityType, 'group_faction')
  assert.equal(groups.some((group) => group.entityType === 'character'), false)
})

test('step3 entity taxonomy cross-genre fixtures keep diagnostics role-based', () => {
  const minsu = '\uBBFC\uC218'
  assert.equal(
    classifyKoreanNarrativeEntityCandidate(minsu, minsu + '\uAC00 \uAD50\uC2E4\uC5D0\uC11C \uCEF5\uC744 \uAC74\uB124\uC5C8\uC5B4\uC694.').entityType,
    'character'
  )

  const creatureCandidates = buildWorldReviewCandidatesFromPackets([{
    sceneId: 'forest_scene',
    blockIds: [4],
    text: '[4] A wolf watches from the trees and threatens the hikers.',
  }])
  assert.equal(creatureCandidates[0]?.category, 'animal_creature_review')
  assert.equal(creatureCandidates[0]?.reviewStatus, 'diagnostic_only')

  const blockTextById = new Map([
    [1, 'Mina hands the cup to Joon.'],
    [2, 'A cup sits on the table as set dressing.'],
  ])
  const handledCup = classifyWorldPropCandidate({
    name: 'cup',
    propRole: 'handled_prop',
    sourceBlockIds: [1],
  }, blockTextById)
  const dressingCup = classifyWorldPropCandidate({
    name: 'cup',
    propRole: 'set_dressing',
    sourceBlockIds: [2],
  }, blockTextById)

  assert.equal(handledCup.handled, true)
  assert.equal(dressingCup.reviewOnly, true)
})

test('final character projection drops stale generated role and faction candidates unless explicit authority exists', () => {
  const david = '\uB2E4\uC717'
  const saul = '\uC0AC\uC6B8'
  const goliath = '\uACE8\uB9AC\uC557'
  const olderBrother = '\uD615'
  const philistine = '\uBE14\uB808\uC14B'
  const israel = '\uC774\uC2A4\uB77C\uC5D8'
  const normalizeSurface = (value = '') => canonicalizeKoreanCharacterMention(String(value || '').trim())
  const normalizeKey = (value = '') => normalizeSurface(value).toLowerCase()
  const baseOptions = {
    analysisTargetNames: [david, saul, goliath],
    localAcceptedEntries: [
      { label: david, sampleMentions: [david + '\uC774 \uC18D\uD55C ' + israel + ' \uBC31\uC131\uB4E4\uACFC \uD568\uAED8 \uC788\uC5C8\uC5B4\uC694.'] },
      { label: saul, sampleMentions: ['\uC655 ' + saul + '\uC774 ' + david + '\uC744 \uBD88\uB800\uC5B4\uC694.'] },
      { label: goliath, sampleMentions: [goliath + '\uC740 \uD070 \uAC70\uC778\uC73C\uB85C \uC11C \uC788\uC5C8\uC5B4\uC694.'] },
    ],
    diagnosticEntries: [
      { label: olderBrother, entityType: 'role_group', rejectReason: 'role_group_deferred', sampleMentions: [david + '\uC758 ' + olderBrother + '\uC740 \uC804\uC7C1\uD130\uC5D0 \uC788\uC5C8\uC5B4\uC694.'] },
      { label: philistine, entityType: 'group_faction', rejectReason: 'group_faction_deferred', sampleMentions: [philistine + ' \uAD70\uB300\uAC00 ' + israel + ' \uC9C4\uC601\uC744 \uD5A5\uD574 \uC678\uCCE4\uC5B4\uC694.'] },
    ],
    worldEvidencePackets: [{
      text: david + '\uC758 ' + olderBrother + '\uC740 \uC804\uC7C1\uD130\uC5D0 \uC788\uC5C8\uC5B4\uC694. ' + philistine + ' \uAD70\uB300\uAC00 ' + israel + ' \uC9C4\uC601\uC744 \uD5A5\uD574 \uC678\uCCE4\uC5B4\uC694.',
    }],
    normalizeSurface,
    normalizeKey,
    classifyNarrativeEntity: classifyKoreanNarrativeEntityCandidate,
    recurringRoleLabels: [olderBrother],
  }

  const names = [david, saul, goliath, olderBrother, philistine]
  const projected = names.map((name) => classifyFinalCharacterProjectionCandidate({
    ...baseOptions,
    character: { name },
    name,
  }))
  assert.deepEqual(
    projected.filter((entry) => entry.retain).map((entry) => entry.normalizedName),
    [david, saul, goliath]
  )
  assert.deepEqual(
    projected.filter((entry) => !entry.retain).map((entry) => entry.rejectReason),
    ['role_group_deferred', 'group_faction_deferred']
  )

  const emptyManualShell = classifyFinalCharacterProjectionCandidate({
    ...baseOptions,
    character: { name: olderBrother, manualOverrides: {} },
    name: olderBrother,
  })
  assert.equal(emptyManualShell.retain, false)
  assert.equal(emptyManualShell.rejectReason, 'role_group_deferred')
  assert.equal(hasExplicitFinalCharacterPersistenceAuthority({ name: olderBrother, manualOverrides: {} }), false)

  const actualManualValue = classifyFinalCharacterProjectionCandidate({
    ...baseOptions,
    character: {
      name: olderBrother,
      manualOverrides: { styling: 'user selected role participant sheet' },
      manualOverridesMeta: { styling: { source: 'user_edit' } },
    },
    name: olderBrother,
  })
  assert.equal(actualManualValue.retain, true)
  assert.equal(actualManualValue.hasExplicitPersistenceAuthority, true)

  const approvedV2 = classifyFinalCharacterProjectionCandidate({
    ...baseOptions,
    character: {
      name: philistine,
      characterSheetAuthorityV2: {
        biometric: {
          selectedSource: 'detected_state',
          lifecycle: 'approved',
          selectedValue: 'approved individual character sheet',
        },
      },
    },
    name: philistine,
  })
  assert.equal(approvedV2.retain, true)

  const trustedPrior = classifyFinalCharacterProjectionCandidate({
    ...baseOptions,
    character: {
      name: olderBrother,
      characterSheetBiometricProjection: {
        selectedSource: 'trusted_prior',
        lifecycle: 'approved',
        selectedValue: 'trusted prior individual sheet',
      },
    },
    name: olderBrother,
  })
  assert.equal(trustedPrior.retain, true)
})

test('step3 diagnostics preserve role and faction story actors outside ordinary character targets', () => {
  const olderBrothers = '\uD615\uB4E4'
  const david = '\uB2E4\uC717'
  const philistine = '\uBE14\uB808\uC14B'
  const israel = '\uC774\uC2A4\uB77C\uC5D8'
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')

  assert.match(source, /deferred:\s*localCharacterCandidateBundle\.deferred/)
  assert.match(source, /storyActorReviewCandidates:\s*buildDeferredStoryActorDiagnostics\(localCharacterCandidateBundle\)/)
  assert.match(source, /deferred_non_individual_story_actor/)
  assert.equal(classifyKoreanNarrativeEntityCandidate(olderBrothers, david + '\uC758 ' + olderBrothers + '\uC740 \uC804\uC7C1\uD130\uC5D0 \uC788\uC5C8\uC5B4\uC694.').entityType, 'role_group')
  assert.equal(classifyKoreanNarrativeEntityCandidate(philistine, philistine + ' \uAD70\uB300\uAC00 ' + israel + ' \uC9C4\uC601\uC744 \uD5A5\uD574 \uC678\uCCE4\uC5B4\uC694.').entityType, 'group_faction')
  assert.equal(classifyKoreanNarrativeEntityCandidate(israel, israel + ' \uAD70\uB300\uAC00 \uC804\uC7C1\uD130\uC5D0 \uBAA8\uC600\uC5B4\uC694.').entityType, 'group_faction')
})

test('biometric scaffold review prose uses neutral wording instead of gendered defaults', () => {
  const prose = composeBiometricDescriptionFromSlots({
    faceStructureHintEn: 'broad angular face',
    eyeConstructionHintEn: 'large forward-facing eyes',
    browHintEn: 'heavy brows',
    noseMouthHintEn: 'strong nose and firm mouth',
    bodyFrameHintEn: 'towering broad frame',
  })

  assert.match(prose, /The character's facial construction reads as/i)
  assert.doesNotMatch(prose, /\bHer\b|\bHis\b/)
})

test('step3 admission invariant ignores dropped local noise but still blocks accepted targets disappearing', () => {
  const david = '\uB2E4\uC717'
  const called = '\uBD88\uB800\uC5B4\uC694'
  const options = {
    existingAliasMap: new Map(),
    isRecurringRole: () => false,
    hasHumanReferenceContext: (sample = '') => new RegExp([david, '\uC18C\uB144'].join('|'), 'u').test(sample),
  }
  const hasStrongCandidate = (entry) => hasStrongStep3CharacterCandidateEvidence(entry, options)
  const normalizeCandidateKey = (value = '') => String(value || '').trim().toLowerCase()
  const localNoiseDroppedByCap = [
    { label: david, sampleMentions: [david + '\uC740 \uC591\uC744 \uCE58\uB294 \uC18C\uB144\uC774\uC5C8\uC5B4\uC694.'], sourceTypes: ['hangul_token'] },
    { label: called, sampleMentions: [david + '\uC744 ' + called + '.'], sourceTypes: ['hangul_token'] },
  ]

  const cleanResult = buildStep3AdmissionInvariantResult({
    analysisCharacterIndexEntries: [localNoiseDroppedByCap[0]],
    finalCharacters: [{ name: david }],
    hasStrongCandidate,
    normalizeCandidateKey,
  })
  assert.equal(cleanResult.message, '')
  assert.deepEqual(cleanResult.acceptedHumanCandidates.map((entry) => entry.label), [david])

  const missingAcceptedTarget = buildStep3AdmissionInvariantResult({
    analysisCharacterIndexEntries: [localNoiseDroppedByCap[0]],
    finalCharacters: [],
    hasStrongCandidate,
    normalizeCandidateKey,
  })
  assert.match(missingAcceptedTarget.message, new RegExp(david, 'u'))

  const structuralRejectResult = buildStep3AdmissionInvariantResult({
    analysisCharacterIndexEntries: [localNoiseDroppedByCap[1]],
    finalCharacters: [],
    hasStrongCandidate,
    normalizeCandidateKey,
  })
  assert.equal(structuralRejectResult.message, '')
})

test('step3 recall sanity treats unlabeled multi-paragraph story input as scene-like for zero-location blocking', () => {
  const unlabeled = [
    'Mina waits near the greenhouse aisle.',
    'Theo walks across the stairwell landing.',
    'The ceramic bird stays wrapped in cloth.',
  ].join('\n\n')
  const labeled = [
    'Scene 1',
    'Mina waits near the greenhouse aisle.',
    'Scene 2',
    'Theo walks across the stairwell landing.',
  ].join('\n\n')

  assert.equal(countStep3ScriptSceneLikeUnits(unlabeled, 1), 3)
  assert.equal(countStep3ScriptSceneLikeUnits(labeled, 2), 2)
})

test('step3 analysis source canonicalizes and dedupes local character candidates before pass 1A', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /buildLocalCharacterIndexCandidateBundle/)
  assert.match(source, /duplicateMerges/)
  assert.match(source, /same_canonical_character_surface/)
  assert.match(source, /normalizeCharacterCandidateKey/)
  assert.match(source, /acceptedMap/)
})

test('step3 analysis source adds a precision sanity gate for duplicate and non-entity outputs', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /buildStep3PrecisionSanityErrorMessage/)
  assert.match(source, /duplicate canonical character candidates remained in final output/i)
  assert.match(source, /non-entity character leakage detected/i)
  assert.match(source, /character\/place\/prop confusion detected/i)
  assert.match(source, /projectFinalCharacterRecordsForPrecision[\s\S]*weak_latin_titlecase_context/)
  assert.match(source, /localAcceptedByKey/)
  assert.match(source, /precisionSanityError = buildStep3PrecisionSanityErrorMessage/)
  assert.match(source, /if \(precisionSanityError\)\s*\{\s*throw new Error\(precisionSanityError\)/s)
})

test('step3 analysis source records per-character route and response preview diagnostics for synthesis failures', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /responseShapePreview/)
  assert.match(source, /route:\s*'character_synthesis'/)
  assert.match(source, /routeBase:\s*'biometric_recovery'/)
  assert.match(source, /routeBase:\s*'contrastive_biometric_recovery'/)
})

test('step3 analysis source hardens biometric recovery with slot groups and smaller retry routes', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /BIOMETRIC_RECOVERY_SLOT_GROUPS/)
  assert.match(source, /runBiometricRecoveryWithRetry/)
  assert.match(source, /_split/)
  assert.match(source, /_minimal/)
  assert.match(source, /recoveryTargets/)
})

test('step3 analysis source keeps biometric recovery non-blocking and surfaces degraded warnings', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /buildStep3NonBlockingWarningMessage/)
  assert.match(source, /pass_2r_biometric_recovery/)
  assert.match(source, /const baseWarningMessage = buildStep3NonBlockingWarningMessage\(pipelineState\) \|\| ''/)
  assert.match(source, /const warningMessage = \[baseWarningMessage, authorityWarning, authoritySummaryWarning\]\.filter\(Boolean\)\.join\(' \| '\) \|\| null/)
  assert.match(source, /setAnalysisWarning\(warningMessage\)/)
  assert.match(source, /const persistedAnalysisWarning = typeof latestStep3RunRecord\?\.warningMessage === 'string'/)
  assert.match(source, /const visibleAnalysisWarning = analysisWarning \|\| persistedAnalysisWarning \|\| null/)
  assert.match(source, /buildStep3HumanDiagnosticsGroups/)
  assert.match(source, /\{humanDiagnosticsGroups\.hasGroups && \(/)
  assert.match(source, /humanDiagnosticsGroups\.rawWarning/)
  assert.match(source, /catch\s*(?:\(\w+\))?\s*\{\s*recoveredBiometricSlots = null/s)
  assert.match(source, /contrastive_biometric_recovery[\s\S]*?catch\s*(?:\(\w+\))?\s*\{[\s\S]*?return\s*\}/)
})

test('step3 character card keeps unknown authority state as UI-only label without promoting it to authority values', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /const authorityDiagnostics = reviewDisplayModel\.diagnostics/)
  assert.match(source, /const biometricUnknownStateLabel = \(/)
  assert.match(source, /const stylingUnknownStateLabel = \(/)
  assert.match(source, /\(authorityDiagnostics\?\.valueState\?\.biometric \|\| ''\) === 'unknown'/)
  assert.match(source, /\(authorityDiagnostics\?\.valueState\?\.styling \|\| ''\) === 'unknown'/)
  assert.match(source, /displayBiometric \|\| biometricUnknownStateLabel \|\| '\(\\uC5C6\\uC74C\)'|displayBiometric \|\| biometricUnknownStateLabel \|\| '\(없음\)'/)
  assert.match(source, /displayStyling \|\| stylingUnknownStateLabel \|\| '\(\\uC5C6\\uC74C\)'|displayStyling \|\| stylingUnknownStateLabel \|\| '\(없음\)'/)
})

test('step3 character card groups representative display before draft diagnostics', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, />대표 표시</)
  assert.match(source, /공식 승인값이 있으면 제작용 설정을 먼저 보여주고/)
  assert.match(source, /검토용 대표 표시/)
  assert.match(source, /공식 설정이 비어 있어 현재 대표 문구는 검토용입니다/)
  assert.match(source, />초안\/진단 보기</)
  assert.match(source, /보조 검토용 AI 초안/)
  assert.match(source, /직접 수정해 저장하기 전까지 제작용 공식 설정이나 Step5\/render에 연결되지 않습니다/)
  assert.match(source, /기술 진단과 AI 초안은 접힌 상태로 두며/)
})

test('step3 character authority edits require explicit manual override save', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const characterCardSource = source.slice(
    source.indexOf('function CharacterCard'),
    source.indexOf('function CharacterVariantsSection')
  )
  const characterPrimarySource = characterCardSource.slice(0, characterCardSource.indexOf('<details className="mt-3'))
  const biometricSaveSource = characterCardSource.slice(
    characterCardSource.indexOf('const handleBiometricSave'),
    characterCardSource.indexOf('const handleBiometricCancel')
  )
  const biometricCancelSource = characterCardSource.slice(
    characterCardSource.indexOf('const handleBiometricCancel'),
    characterCardSource.indexOf('const handleStylingSave')
  )
  const stylingSaveSource = characterCardSource.slice(
    characterCardSource.indexOf('const handleStylingSave'),
    characterCardSource.indexOf('const handleStylingCancel')
  )
  const stylingCancelSource = characterCardSource.slice(
    characterCardSource.indexOf('const handleStylingCancel'),
    characterCardSource.indexOf('const toggleEmotion')
  )

  assert.doesNotMatch(characterPrimarySource, /onBlur=\{handleBiometricSave\}/)
  assert.doesNotMatch(characterPrimarySource, /onBlur=\{handleStylingSave\}/)
  assert.doesNotMatch(characterPrimarySource, /포커스를 벗어나면 자동 저장됩니다/)
  assert.match(characterPrimarySource, /수정 중인 내용은 아직 공식 설정이 아닙니다/)
  assert.match(characterPrimarySource, /'공식 설정으로 저장'을 누를 때만 수동 오버라이드로 반영됩니다/)
  assert.ok((characterPrimarySource.match(/공식 설정으로 저장/g) || []).length >= 2)
  assert.ok((characterPrimarySource.match(/취소/g) || []).length >= 2)
  assert.match(characterPrimarySource, /if \(e\.key==='Escape'\) handleBiometricCancel\(\)/)
  assert.match(characterPrimarySource, /if \(e\.key==='Escape'\) handleStylingCancel\(\)/)
  assert.match(characterPrimarySource, /onClick=\{handleBiometricSave\}/)
  assert.match(characterPrimarySource, /onClick=\{handleStylingSave\}/)
  assert.match(biometricSaveSource, /onUpdate\(buildManualBiometricOverrideCharacter\(character, bioVal\)\)/)
  assert.match(stylingSaveSource, /buildManualStylingOverrideCharacter\(character, stylingVal\)/)
  assert.doesNotMatch(biometricCancelSource, /onUpdate/)
  assert.doesNotMatch(stylingCancelSource, /onUpdate/)
})

test('step3 analysis source records structured actual app-path run diagnostics', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /runRecords:\s*Array\.isArray\(state\?\.runRecords\)/)
  assert.match(source, /function appendStep3RunRecord/)
  assert.match(source, /state\.runRecords = \[\.\.\.existing, record\]\.slice\(-20\)/)
  assert.match(source, /function buildStep3RunRecord/)
  assert.match(source, /maxTokensFailures/)
  assert.match(source, /blockingReason:/)
  assert.match(source, /counts:\s*\{/)
  assert.match(source, /passDiagnosticsSummary:/)
  assert.match(source, /recallSanityGate:/)
  assert.match(source, /precisionSanityGate:/)
})

test('step3 manual reanalysis surfaces analyzing state and bypasses same-script core floors', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /const statusRef = useRef\(status\)/)
  assert.match(source, /statusRef\.current = status/)
  assert.match(source, /if \(runAnalysisInFlightRef\.current\) \{\s*if \(statusRef\.current !== 'analyzing'\) \{\s*setAnalysisClockNow\(Date\.now\(\)\)\s*setStatus\('analyzing'\)\s*\}\s*return runAnalysisInFlightRef\.current\s*\}/s)
  assert.match(source, /const manualReanalysis = options && typeof options === 'object' && options\.trigger === 'manual_reanalysis'/)
  assert.match(source, /const explicitForceFullApiRefresh = options && typeof options === 'object' && options\.forceFullApiRefresh === true/)
  assert.match(source, /const forceFullApiRefresh = manualReanalysis \|\| explicitForceFullApiRefresh/)
  assert.match(source, /const STEP3_MANUAL_REANALYSIS_MIN_VISIBLE_MS = \d+/)
  assert.match(source, /const manualReanalysisVisibleStartedAtMs = Date\.now\(\)/)
  assert.match(source, /const ensureManualReanalysisVisible = async \(\) => \{/)
  assert.match(source, /STEP3_MANUAL_REANALYSIS_MIN_VISIBLE_MS - elapsedMs/)
  assert.match(source, /await ensureManualReanalysisVisible\(\)\s*setStatus\('done'\)/)
  assert.match(source, /await ensureManualReanalysisVisible\(\)\s*setStatus\('error'\)/)
  assert.match(source, /const sameScriptCoreFloorEnabled = sameScriptPriorAvailable && !forceFullApiRefresh/)
  assert.match(source, /const handleManualReanalysis = useCallback/)
  assert.match(source, /event\?\.preventDefault\?\.\(\)/)
  assert.match(source, /event\?\.stopPropagation\?\.\(\)/)
  assert.match(source, /runAnalysis\(\{ trigger: 'manual_reanalysis', forceRefresh: true \}\)/)
  assert.match(source, /onClick=\{handleManualReanalysis\}/)
  assert.match(source, /type="button"[\s\S]*?onClick=\{handleManualReanalysis\}/)
  assert.match(source, /const initialProgress = \{/)
  assert.match(source, /startedAt: runStartedAt/)
  assert.match(source, /completedPassCount: 0/)
  assert.match(source, /analysisProgressRef\.current = initialProgress/)
  assert.match(source, /setAnalysisProgress\(initialProgress\)/)
})

test('step3 analysis source excludes proposal-only max tokens from the close gate record', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /const blockingDiagnostics = diagnostics\.filter\(\(entry\) => entry\.passId !== 'pass_3_recurring_main_proposal'\)/)
  assert.match(source, /const nonBlockingDiagnostics = diagnostics\.filter\(\(entry\) => entry\.passId === 'pass_3_recurring_main_proposal'\)/)
  assert.match(source, /nonBlockingMaxTokensFailures:/)
})

test('step3 analysis source canonicalizes final characters before precision gating', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /function projectFinalCharacterRecordsForPrecision/)
  assert.match(source, /chars = projectFinalCharacterRecordsForPrecision\(chars, authorityInputCharacters, pipelineState\)/)
  assert.match(source, /finalCharacterProjection:/)
  assert.match(source, /analysisTargetKeys/)
  assert.match(source, /classifyFinalCharacterProjectionCandidate/)
  assert.match(source, /deferred,/)
})

test('step3 analysis source sanitizes rerun authority input characters before prior resolution', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /function sanitizeAuthorityInputCharacter/)
  assert.match(source, /function buildAuthorityInputCharacters/)
  assert.match(source, /const authorityInputCharacters = buildAuthorityInputCharacters\(data\.characters \|\| \[\]\)/)
  assert.match(source, /resolveCharacterPrior\(characterEvidence, authorityInputCharacters, analysisScenes\)/)
  assert.match(source, /existingCharacterPriors:\s*authorityInputCharacters/)
})

test('step3 run diagnostics separate raw state, getter display, selected authority, and rerun prior input', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /characterAuthorityDiagnostics/)
  assert.match(source, /rawState:\s*\{/)
  assert.match(source, /getterDisplay:\s*\{/)
  assert.match(source, /selectedAuthority:\s*\{/)
  assert.match(source, /rerunPriorInput:/)
  assert.match(source, /biometricQualityScore:/)
  assert.match(source, /stylingQualityScore:/)
  assert.match(source, /selectedAuthorityRejected,/)
  assert.match(source, /requiresReview,/)
  assert.match(source, /finalAuthorityDisposition:/)
})

test('step3 analysis source blocks generic scene tokens from human candidate admission', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /if \(key === 'scene'\) return true/)
})

test('step3 analysis source uses runAnalysis as the actual app-path verification harness', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /const \[verificationStatus, setVerificationStatus\] = useState\('idle'\)/)
  assert.match(source, /const \[verificationRuns, setVerificationRuns\] = useState\(\[\]\)/)
  assert.match(source, /const runVerificationHarness = useCallback\(async \(\) =>/)
  assert.match(source, /await runAnalysis\(\{\s*trigger:\s*`verification_harness_run_\$\{index \+ 1\}`/s)
  assert.match(source, /Step3 Verification/)
  assert.match(source, /actual app path runAnalysis[\s\S]*3-run close gate/)
})

test('step3 analysis source adds skip rules before optional biometric recovery', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /function shouldRunBiometricRecovery/)
  assert.match(source, /synthesizedBaseStyling/)
  assert.match(source, /if \(!hasPriorAnchor && evidenceStrength === 0\) return false/)
  assert.match(source, /if \(coverageCount >= 4 && hasUsefulBaseFloor && recoveryTargetSlots.length <= 2\) return false/)
})

test('step3 world location prompt accepts compact candidate input and preserves local location floor instructions', () => {
  const prompt = buildStep3WorldLocationEvidencePrompt({
    places: [
      { name: 'Quiet Room', description_en: 'A quiet interior room.', sceneIds: ['scene_1'] },
      { name: 'Dock', description_en: 'A small dock at the water.', sceneIds: ['scene_4'] },
    ],
    props: [
      { prop_id: 'prop_letter', name: 'Letter', asset_type: 'prop', description_en: 'A folded letter.', sceneIds: ['scene_1'] },
    ],
  })

  assert.match(prompt, /Compact local place candidates/i)
  assert.match(prompt, /scene-local location phrases/i)
  assert.match(prompt, /places\[\] only/i)
  assert.doesNotMatch(prompt, /Compact local prop candidates/i)
  assert.doesNotMatch(prompt, /Numbered script blocks/i)
})

test('emotion metadata preserves detected emotions on empty write and keeps compat mirror secondary', () => {
  const state = buildCharacterEmotionState({
    priorCharacter: {
      emotions: ['neutral', 'happy'],
      emotionMetadata: {
        detected: ['neutral', 'happy'],
        authorIntent: [],
        activeSelection: ['neutral', 'happy'],
        version: 2,
        source: { detected: 'detector', authorIntent: '' },
      },
    },
    detected: [],
    detectedSource: 'step3_detection',
  })

  assert.deepEqual(state.emotionMetadata.detected, ['neutral', 'happy'])
  assert.deepEqual(state.emotionMetadata.activeSelection, ['neutral', 'happy'])
  assert.deepEqual(state.emotionMetadata.selectedValue, ['neutral', 'happy'])
  assert.equal(state.emotionMetadata.selectedSource, 'detected')
  assert.deepEqual(state.emotions, ['neutral', 'happy'])
})

test('author intent overrides active emotion selection without erasing detected track', () => {
  const next = withCharacterEmotionAuthorIntent({
    emotions: ['neutral', 'happy'],
    emotionMetadata: {
      detected: ['neutral', 'happy'],
      authorIntent: [],
      activeSelection: ['neutral', 'happy'],
      version: 1,
      source: { detected: 'detector', authorIntent: '' },
    },
  }, ['neutral', 'sad'], 'user')

  assert.deepEqual(next.emotionMetadata.detected, ['neutral', 'happy'])
  assert.deepEqual(next.emotionMetadata.authorIntent, ['neutral', 'sad'])
  assert.deepEqual(next.emotionMetadata.activeSelection, ['neutral', 'sad'])
  assert.deepEqual(next.emotionMetadata.selectedValue, ['neutral', 'sad'])
  assert.equal(next.emotionMetadata.selectedSource, 'authorIntent')
  assert.deepEqual(next.emotions, ['neutral', 'sad'])
  assert.deepEqual(getActiveEmotionSelection(next), ['neutral', 'sad'])
})

test('legacy emotion mirror remains read-only when metadata active selection exists', () => {
  const selection = getActiveEmotionSelection({
    emotions: ['neutral', 'angry'],
    emotionMetadata: {
      detected: ['neutral', 'happy'],
      authorIntent: ['neutral', 'sad'],
      activeSelection: ['neutral', 'sad'],
      version: 3,
      source: { detected: 'detector', authorIntent: 'user' },
    },
  })

  assert.deepEqual(selection, ['neutral', 'sad'])
})

test('manual add paths do not write selected emotions directly into the compat mirror', () => {
  const step3Source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const manageSource = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\CharacterManageModal.jsx', 'utf8')

  assert.doesNotMatch(step3Source, /generated_variants:\s*generatedVariants,\s*[\r\n]+\s*emotions:\s*selectedEmotions/i)
  assert.doesNotMatch(manageSource, /styling_description_en:\s*stylingDesc\s*\|\|\s*'',\s*[\r\n]+\s*emotions:\s*selectedEmotions/i)
})

test('App, Step3Analysis, and CharacterManageModal route authority projection mapping through shared stateful helper', () => {
  const appSource = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\App.jsx', 'utf8')
  const step3Source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const manageSource = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\CharacterManageModal.jsx', 'utf8')

  assert.match(appSource, /mapAuthorityDecisionToProjectionStateful\(\{\s*axis:\s*'styling'[\s\S]*previousProjection:\s*character\?\.characterSheetVariantProjection/s)
  assert.match(step3Source, /return applyMaterializedCharacterSheetAuthorityStateful\(character,\s*context\)/)
  assert.match(manageSource, /return applyMaterializedCharacterSheetAuthorityStateful\(character,\s*context\)/)
  assert.doesNotMatch(step3Source, /function mapAuthorityDecisionToProjection\(/)
  assert.doesNotMatch(manageSource, /function mapAuthorityDecisionToProjection\(/)
})

test('stateful styling projection merge preserves R4 metadata without mutating authority outputs', () => {
  const previousProjection = {
    selectedSource: 'legacy_derived',
    selectedValue: '',
    lifecycle: 'draft',
    projectionMode: STYLING_PROJECTION_MODES.BASE_PLUS_SECONDARY_NOTES,
    headlineSource: 'base_appearance',
    primaryHeadline: 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette',
    activeVariantId: '',
    authorIntent: {
      baseAppearanceClauses: [
        {
          detailText: 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette',
          canonicalLabel: 'a stable dress silhouette',
          canonicalLabels: ['a stable dress silhouette'],
          detailSlots: {
            stylingFamily: 'dress_silhouette_family',
          },
        },
      ],
    },
    canonicalState: {
      baseAppearance: [
        {
          detailText: 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette',
          canonicalLabel: 'a stable dress silhouette',
          canonicalLabels: ['a stable dress silhouette'],
          detailSlots: {
            stylingFamily: 'dress_silhouette_family',
          },
        },
      ],
    },
    detectedState: {
      removableLayerNotes: ['light pink cardigan'],
      generatedVariantNotes: ['Ella wears a light pink cardigan over the sleeveless cream midi dress'],
    },
    diagnostics: {
      stylingProjection: {
        projectionMode: STYLING_PROJECTION_MODES.BASE_PLUS_SECONDARY_NOTES,
        headlineSource: 'base_appearance',
        primaryHeadline: 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette',
        activeVariantId: '',
      },
    },
  }
  const character = {
    name: 'Ella',
    characterSheetVariantProjection: previousProjection,
    generated_variants: [
      {
        variant_id: 'ella_cardigan_on',
        description_en: 'Ella wears a light pink cardigan over the sleeveless cream midi dress.',
      },
    ],
    removable_layers: [{ layer_id: 'ella_cardigan', description_en: 'light pink cardigan' }],
  }

  const materialized = materializeCharacterSheetAuthority(character, { detailTier: 'A' })
  const merged = mapAuthorityDecisionToProjectionStateful({
    axis: 'styling',
    previousProjection,
    decision: materialized.stylingDecision,
    materialized,
    character,
  })

  assert.equal(merged.selectedSource, materialized.stylingDecision.selectedSource)
  assert.equal(merged.selectedValue, materialized.stylingDecision.selectedValue)
  assert.equal(merged.lifecycle, materialized.stylingDecision.lifecycle)
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
  assert.equal(merged.projectionMode, STYLING_PROJECTION_MODES.BASE_PLUS_SECONDARY_NOTES)
  assert.equal(merged.headlineSource, 'base_appearance')
  assert.match(merged.primaryHeadline || '', /sleeveless cream midi dress/i)
  assert.ok(Array.isArray(merged.authorIntent?.baseAppearanceClauses))
  assert.ok(Array.isArray(merged.canonicalState?.baseAppearance))
  assert.ok(Array.isArray(merged.detectedState?.removableLayerNotes))
  assert.ok(Array.isArray(merged.detectedState?.generatedVariantNotes))
  assert.ok(merged.diagnostics?.stylingProjection)
})

test('approved serialization stays blank while review display remains useful for non-approved sheet candidates', () => {
  const character = {
    name: 'Lead One',
    biometric_description_en: 'She has delicate features.',
    sheet_biometric_description_en: 'Lead One has a rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and a tiny nose and small mouth treated as minimal marks. She has compact head-to-body proportions with a light, delicate build.',
    base_styling_core_en: 'A woman with medium-length hair, wearing a coat.',
    styling_description_en: 'A woman with medium-length hair, wearing a coat.',
    sheet_base_styling_en: 'Shoulder-length dark hair and a sleeveless cream dress with a soft A-line silhouette.',
    sheet_wardrobe_notes_en: 'Primary removable layer: a light pink cardigan.',
    sheet_styling_summary_en: 'Shoulder-length dark hair and a sleeveless cream dress with a soft A-line silhouette. Primary removable layer: a light pink cardigan.',
  }

  const materialized = materializeCharacterSheetAuthority(character)
  assert.equal(getCharacterSheetApprovedBiometricProse(character), '')
  assert.equal(getCharacterSheetApprovedStylingProse(character), '')
  assert.equal(
    getCharacterSheetDisplayBiometric(character),
    '',
  )
  assert.equal(
    getCharacterSheetDisplayStyling(character),
    '',
  )
  assert.match(getCharacterSheetReviewBiometricDisplay(character), /rounded-soft face geometry|wide-set eyes|head-to-body/i)
  assert.match(getCharacterSheetReviewStylingDisplay(character), /sleeveless cream dress|a-line silhouette/i)
  assert.equal(getCharacterSheetEditBiometricInitialValue(character), getCharacterSheetReviewBiometricDisplay(character))
  assert.equal(getCharacterSheetEditStylingInitialValue(character), getCharacterSheetReviewStylingDisplay(character))
  assert.equal(materialized.approvedPrompt.biometric, '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.biometric_description_en, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
  assert.equal(character.base_styling_core_en, 'A woman with medium-length hair, wearing a coat.')
})

test('review styling display composes default outfit and separated removable notes when authority is blank', () => {
  const character = {
    name: 'Theo',
    default_outfit_state_en: 'Theo wears a faded mechanic uniform.',
    sheet_grounded_styling_en: 'Hair treated as a cohesive mass with soft internal separation, framing a smooth silhouette.',
    sheet_wardrobe_notes_en: 'Primary removable layer: gray work coat.',
    removable_layers: [{
      layer_id: 'gray_work_coat',
      description_en: 'a gray work coat',
      category: 'outerwear',
    }],
    characterSheetVariantProjection: {
      selectedSource: 'projected',
      selectedValue: '',
      lifecycle: 'needs_review',
      primaryHeadline: 'Hair treated as a cohesive mass with soft internal separation, framing a smooth silhouette.',
      reviewDisplay: 'Hair treated as a cohesive mass with soft internal separation, framing a smooth silhouette.',
      detectedState: {
        stylingSummary: 'Hair treated as a cohesive mass with soft internal separation, framing a smooth silhouette.',
        removableLayerNotes: ['gray work coat'],
      },
    },
  }

  const display = getCharacterSheetReviewStylingDisplay(character)
  const baseSection = display.split(/Removable layer:/i)[0]
  const materialized = materializeCharacterSheetAuthority(character)

  assert.match(display, /faded mechanic uniform/i)
  assert.match(display, /Removable layer: gray work coat/i)
  assert.doesNotMatch(baseSection, /gray work coat|work coat/i)
  assert.equal(getCharacterSheetDisplayStyling(character), '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
  assert.equal(character.removable_layers.length, 1)
})

test('review styling display prefers clean primary headline over noisy raw review display', () => {
  const character = {
    name: 'Mina',
    sheet_wardrobe_notes_en: 'Primary removable layer: yellow rain jacket.',
    removable_layers: [{
      layer_id: 'yellow_rain_jacket',
      description_en: 'A yellow rain jacket.',
      category: 'outerwear',
    }],
    characterSheetVariantProjection: {
      selectedSource: 'projected',
      selectedValue: '',
      lifecycle: 'needs_review',
      primaryHeadline: 'hair kept in a cohesive shape, a dark neutral palette, a stable dress silhouette',
      reviewDisplay: 'hair kept in a cohesive shape, hair kept in a cohesive shape. a dark neutral palette, a stable dress silhouette, a dark neutral palette',
      detectedState: {
        stylingSummary: 'hair kept in a cohesive shape, hair kept in a cohesive shape. a dark neutral palette, a stable dress silhouette, a dark neutral palette',
        removableLayerNotes: ['yellow rain jacket'],
      },
    },
  }

  const display = getCharacterSheetReviewStylingDisplay(character)

  assert.match(display, /hair kept in a cohesive shape/i)
  assert.match(display, /dark neutral palette/i)
  assert.match(display, /stable dress silhouette/i)
  assert.match(display, /Removable layer: yellow rain jacket/i)
  assert.doesNotMatch(display, /hair kept in a cohesive shape,\s*hair kept in a cohesive shape/i)
  assert.doesNotMatch(display, /dark neutral palette[^.]*dark neutral palette/i)
  assert.equal(getCharacterSheetDisplayStyling(character), '')
})

test('review styling display removes malformed adjective-to-outfit joins without authority promotion', () => {
  const character = {
    name: 'David',
    default_outfit_state_en: "David is in his simple shepherd's attire, consisting of a tunic and sandals.",
    characterSheetVariantProjection: {
      selectedSource: 'manual_override',
      selectedValue: '',
      lifecycle: 'needs_review',
      primaryHeadline: 'Hair treated as a cohesive mass with soft internal separation, framing a smooth, uncluttered silhouette',
      reviewDisplay: "Hair treated as a cohesive mass with soft internal separation, framing a smooth, uncluttered silhouette. David is in his simple shepherd's attire, consisting of a tunic and sandals. uncluttered a simple tunic and sandals",
      detectedState: {
        stylingSummary: "Hair treated as a cohesive mass with soft internal separation, framing a smooth, uncluttered silhouette. David is in his simple shepherd's attire, consisting of a tunic and sandals. uncluttered a simple tunic and sandals",
      },
    },
  }
  const display = getCharacterSheetReviewStylingDisplay(character)

  assert.match(display, /tunic and sandals/i)
  assert.doesNotMatch(display, /uncluttered\s+a simple tunic/i)
  assert.equal(getCharacterSheetDisplayStyling(character), '')
})

test('review styling display removes dangling axis labels and malformed fragment joins', () => {
  const character = {
    name: 'Goliath',
    characterSheetVariantProjection: {
      selectedSource: 'projected',
      selectedValue: '',
      lifecycle: 'needs_review',
      primaryHeadline: 'hair. a layered tunic silhouette, presenting a clean clothing silhouette',
      reviewDisplay: 'hair. a layered tunic silhouette, presenting a clean clothing silhouette',
    },
  }
  const display = getCharacterSheetReviewStylingDisplay(character)

  assert.doesNotMatch(display, /^hair\b|\bhair[\s,.]+a layered/i)
  assert.match(display, /layered tunic/i)
  assert.match(display, /silhouette/i)
  assert.equal(getCharacterSheetDisplayStyling(character), '')
})

test('review styling fallback can surface Creative Draft text without authority promotion', () => {
  const stylingDraft = normalizeCreativeDraftCandidate({
    slot: 'styling',
    candidateId: 'saul_style_draft',
    candidateStatus: 'review_only',
    authorityLevel: 'non_canonical',
    value: {
      detailText: 'dark hair, royal robes with a structured silhouette, and a muted palace palette',
      stylingSlots: {
        hairAxis: 'dark hair',
        garmentSilhouette: 'royal robes with a structured silhouette',
        paletteFamily: 'muted palace palette',
      },
    },
    views: { reviewSummary: 'royal robes with a muted palace palette', uiBadge: 'AI draft' },
  })
  const character = {
    name: 'Saul',
    characterSheetCreativeDrafts: {
      styling: {
        primaryReviewCandidateId: 'saul_style_draft',
        candidates: [stylingDraft],
      },
    },
    characterSheetVariantProjection: {
      selectedSource: 'projected',
      selectedValue: '',
      lifecycle: 'needs_review',
    },
  }
  const display = getCharacterSheetReviewStylingDisplay(character)
  const prompt = buildSheetPrompt(character, ['neutral'], 'webtoon')

  assert.match(character.characterSheetCreativeDrafts.styling.candidates[0].value.detailText, /royal robes/i)
  assert.match(display, /royal robes|palace palette/i)
  assert.doesNotMatch(display, /AI draft:/i)
  assert.equal(getCharacterSheetDisplayStyling(character), '')
  assert.doesNotMatch(prompt, /royal robes|palace palette/i)
})

test('review display surfaces useful Creative Draft candidates while approved outputs stay blank', () => {
  const biometricDraft = normalizeCreativeDraftCandidate({
    slot: 'biometric',
    candidateId: 'bio_review_only',
    candidateStatus: 'review_only',
    authorityLevel: 'non_canonical',
    value: {
      detailText: 'Her facial construction reads as rounded-soft face geometry, large forward-facing eyes, thin brows, a small nose and mouth, and a compact body frame. smaller compact impression, smaller compact impression.',
      biometricSlots: {
        faceShape: 'rounded-soft face geometry',
        eyeShapeAndSpacing: 'large forward-facing eyes',
        bodyProportion: 'compact body frame',
      },
    },
    views: {
      reviewSummary: 'AI draft: Her facial construction reads as rounded-soft face geometry, large forward-facing eyes, thin brows, a small nose and mouth, and a compact body frame. smaller compact impression, smaller compact impression.',
    },
  })
  const stylingDraft = normalizeCreativeDraftCandidate({
    slot: 'styling',
    candidateId: 'sty_review_only',
    candidateStatus: 'review_only',
    authorityLevel: 'non_canonical',
    value: {
      detailText: 'Shoulder-length dark hair, a practical linen tunic, muted earth palette, often paired',
      stylingSlots: {
        hairAxis: 'Shoulder-length dark hair',
        garmentSilhouette: 'practical linen tunic',
        paletteFamily: 'muted earth palette',
      },
    },
    views: {
      reviewSummary: 'AI draft: Shoulder-length dark hair, a practical linen tunic, muted earth palette, often paired',
    },
  })
  const character = {
    name: 'Review Only Lead',
    biometric_description_en: '',
    base_styling_core_en: '',
    styling_description_en: '',
    characterSheetCreativeDrafts: {
      biometric: {
        primaryReviewCandidateId: 'bio_review_only',
        candidates: [biometricDraft],
      },
      styling: {
        primaryReviewCandidateId: 'sty_review_only',
        candidates: [stylingDraft],
      },
    },
  }

  const biometricDisplay = getCharacterSheetReviewBiometricDisplay(character)
  const stylingDisplay = getCharacterSheetReviewStylingDisplay(character)
  const materialized = materializeCharacterSheetAuthority(character)
  const prompt = buildSheetPrompt(character, ['neutral'], 'webtoon')

  assert.match(biometricDisplay, /rounded-soft face geometry/i)
  assert.match(stylingDisplay, /Shoulder-length dark hair|practical linen tunic|muted earth palette/i)
  assert.doesNotMatch(`${biometricDisplay}\n${stylingDisplay}`, /Her facial|His facial|AI draft:|smaller compact impression,\s*smaller compact impression|often paired/i)
  assert.equal(getCharacterSheetApprovedBiometricProse(character), '')
  assert.equal(getCharacterSheetApprovedStylingProse(character), '')
  assert.equal(materialized.biometricDecision.selectedValue, '')
  assert.equal(materialized.stylingDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.biometric, '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.biometric_description_en, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
  assert.equal(character.biometric_description_en, '')
  assert.equal(character.base_styling_core_en, '')
  assert.equal(character.styling_description_en, '')
  assert.doesNotMatch(prompt, /rounded-soft face geometry|practical linen tunic|muted earth palette/i)
})

test('review display priority uses approved authority before review-only candidates', () => {
  const manualBiometric = 'rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines, thin understated brows, tiny nose and small mouth, compact head-to-body proportions'
  const manualStyling = 'dark tied-back hair, a structured navy tunic silhouette, and a muted blue palette'
  const character = {
    name: 'Approved Priority Lead',
    manualOverrides: {
      biometric: manualBiometric,
      styling: manualStyling,
    },
    manualOverridesMeta: {
      biometric: { source: 'user_edit' },
      styling: { source: 'user_edit' },
    },
    characterSheetAuthorityV2: {
      diagnostics: {
        reviewDisplay: {
          biometric: 'diagnostic biometric should lose',
          styling: 'diagnostic styling should lose',
        },
      },
    },
    characterSheetCreativeDrafts: {
      biometric: {
        primaryReviewCandidateId: 'bio_draft',
        candidates: [normalizeCreativeDraftCandidate({
          slot: 'biometric',
          candidateId: 'bio_draft',
          candidateStatus: 'review_only',
          authorityLevel: 'non_canonical',
          value: { detailText: 'AI draft biometric should lose' },
          views: { reviewSummary: 'AI draft biometric should lose' },
        })],
      },
      styling: {
        primaryReviewCandidateId: 'sty_draft',
        candidates: [normalizeCreativeDraftCandidate({
          slot: 'styling',
          candidateId: 'sty_draft',
          candidateStatus: 'review_only',
          authorityLevel: 'non_canonical',
          value: { detailText: 'AI draft styling should lose' },
          views: { reviewSummary: 'AI draft styling should lose' },
        })],
      },
    },
  }

  assert.equal(getCharacterSheetReviewBiometricDisplay(character), manualBiometric)
  assert.equal(getCharacterSheetReviewStylingDisplay(character), manualStyling)
  assert.equal(getCharacterSheetApprovedBiometricProse(character), manualBiometric)
  assert.equal(getCharacterSheetApprovedStylingProse(character), manualStyling)
})

test('source-backed detected review display beats Creative Draft display without auto-approval', () => {
  const detectedBiometric = 'rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines, thin understated brows, tiny nose and small mouth, compact head-to-body proportions'
  const detectedStyling = 'dark hair and a structured tunic silhouette'
  const character = {
    name: 'Source Backed Lead',
    characterSheetPrincipleState: { detailTier: 'A' },
    biometric_description_en: detectedBiometric,
    base_styling_core_en: detectedStyling,
    styling_description_en: detectedStyling,
    biometricAuthorityCandidateMeta: {
      sourceBacked: true,
      sourcePass: 'pass_2r_biometric_recovery',
      sourceKind: 'pass_2r_recovery',
      sourceBackedAxes: {
        faceStructureAxis: true,
        featurePlacementAxis: true,
        bodyProportionAxis: true,
      },
    },
    stylingAuthorityCandidateMeta: {
      sourceBacked: true,
      sourcePass: 'pass_1a_character_evidence',
      sourceKind: 'slot_derived_evidence',
      sourceBackedAxes: {
        hairAxis: true,
        garmentOrSilhouetteAxis: true,
        paletteOrInvariantAxis: false,
      },
    },
    characterSheetCreativeDrafts: {
      biometric: {
        primaryReviewCandidateId: 'bio_draft',
        candidates: [normalizeCreativeDraftCandidate({
          slot: 'biometric',
          candidateId: 'bio_draft',
          candidateStatus: 'review_only',
          authorityLevel: 'non_canonical',
          value: { detailText: 'Creative biometric should not override detected review.' },
          views: { reviewSummary: 'Creative biometric should not override detected review.' },
        })],
      },
      styling: {
        primaryReviewCandidateId: 'sty_draft',
        candidates: [normalizeCreativeDraftCandidate({
          slot: 'styling',
          candidateId: 'sty_draft',
          candidateStatus: 'review_only',
          authorityLevel: 'non_canonical',
          value: { detailText: 'Creative styling should not override detected review.' },
          views: { reviewSummary: 'Creative styling should not override detected review.' },
        })],
      },
    },
  }
  const materialized = materializeCharacterSheetAuthority(character, { detailTier: 'A' })

  assert.match(getCharacterSheetReviewBiometricDisplay(character), /rounded-soft face geometry/i)
  assert.match(getCharacterSheetReviewStylingDisplay(character), /structured tunic silhouette/i)
  assert.doesNotMatch(getCharacterSheetReviewBiometricDisplay(character), /Creative biometric/i)
  assert.doesNotMatch(getCharacterSheetReviewStylingDisplay(character), /Creative styling/i)
  assert.equal(materialized.biometricDecision.selectedValue, '')
  assert.equal(materialized.stylingDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.biometric, '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.biometric_description_en, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
})

test('structured diagnostics display beats Creative Draft when source-backed review is absent', () => {
  const character = {
    name: 'Diagnostic Priority Lead',
    characterSheetAuthorityV2: {
      diagnostics: {
        reviewDisplay: {
          biometric: 'diagnostic rounded face and compact frame',
          styling: 'diagnostic dark hair and structured robe silhouette',
        },
      },
    },
    characterSheetCreativeDrafts: {
      biometric: {
        primaryReviewCandidateId: 'bio_draft',
        candidates: [normalizeCreativeDraftCandidate({
          slot: 'biometric',
          candidateId: 'bio_draft',
          candidateStatus: 'review_only',
          authorityLevel: 'non_canonical',
          value: { detailText: 'creative rounded face should lose' },
          views: { reviewSummary: 'creative rounded face should lose' },
        })],
      },
      styling: {
        primaryReviewCandidateId: 'sty_draft',
        candidates: [normalizeCreativeDraftCandidate({
          slot: 'styling',
          candidateId: 'sty_draft',
          candidateStatus: 'review_only',
          authorityLevel: 'non_canonical',
          value: { detailText: 'creative robe should lose' },
          views: { reviewSummary: 'creative robe should lose' },
        })],
      },
    },
  }

  assert.equal(getCharacterSheetReviewBiometricDisplay(character), 'diagnostic rounded face and compact frame')
  assert.match(getCharacterSheetReviewStylingDisplay(character), /diagnostic dark hair and structured robe silhouette/i)
  assert.doesNotMatch(getCharacterSheetReviewBiometricDisplay(character), /creative/i)
  assert.doesNotMatch(getCharacterSheetReviewStylingDisplay(character), /creative/i)
})

test('Creative Draft display is used only when higher-priority review sources are absent', () => {
  const character = {
    name: 'Creative Only Lead',
    characterSheetCreativeDrafts: {
      biometric: {
        primaryReviewCandidateId: 'bio_draft',
        candidates: [normalizeCreativeDraftCandidate({
          slot: 'biometric',
          candidateId: 'bio_draft',
          candidateStatus: 'review_only',
          authorityLevel: 'non_canonical',
          value: { detailText: 'The character has an oval face, wide-set eyes, and a compact frame.' },
          views: { reviewSummary: 'AI draft: His facial construction reads as oval face, wide-set eyes, and compact frame.' },
        })],
      },
      styling: {
        primaryReviewCandidateId: 'sty_draft',
        candidates: [normalizeCreativeDraftCandidate({
          slot: 'styling',
          candidateId: 'sty_draft',
          candidateStatus: 'review_only',
          authorityLevel: 'non_canonical',
          value: {
            detailText: 'dark hair, linen robe silhouette, muted earth palette',
            stylingSlots: {
              hairAxis: 'dark hair',
              garmentSilhouette: 'linen robe silhouette',
              paletteFamily: 'muted earth palette',
            },
          },
          views: { reviewSummary: 'AI draft: dark hair, linen robe silhouette, muted earth palette, often paired' },
        })],
      },
    },
  }

  const biometricDisplay = getCharacterSheetReviewBiometricDisplay(character)
  const stylingDisplay = getCharacterSheetReviewStylingDisplay(character)
  const materialized = materializeCharacterSheetAuthority(character)

  assert.match(biometricDisplay, /oval face|wide-set eyes|compact frame/i)
  assert.match(stylingDisplay, /dark hair|linen robe silhouette|muted earth palette/i)
  assert.doesNotMatch(`${biometricDisplay}\n${stylingDisplay}`, /AI draft:|His facial|often paired/i)
  assert.equal(materialized.biometricDecision.selectedValue, '')
  assert.equal(materialized.stylingDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.biometric, '')
  assert.equal(materialized.approvedPrompt.styling, '')
})

test('Creative Draft primary display derives styling display from rich structured slots when summary is thin', () => {
  const stylingDraft = normalizeCreativeDraftCandidate({
    slot: 'styling',
    candidateId: 'sty_slots_rich',
    candidateStatus: 'review_only',
    authorityLevel: 'non_canonical',
    sourceKind: 'style_default_candidate',
    sourcePass: 'pass_2c_creative_styling_generation',
    value: {
      detailText: 'Humble shepherd attire, practical and earthy.',
      stylingSlots: {
        hairAxis: 'short tousled dark hair kept close to the head',
        garmentSilhouette: 'loose knee-length shepherd tunic with a narrow belt and open stride',
        paletteFamily: 'sun-baked earth neutrals with warm beige accents',
        invariantDesignNotes: 'practical, uncluttered shepherd outline',
        materialTextureNote: 'coarse woven cloth texture',
      },
      removableLayerNotes: ['small sling pouch kept separate from base styling'],
    },
    views: { reviewSummary: 'Humble shepherd attire.' },
  })
  const drafts = mergeCharacterSheetCreativeDrafts(
    null,
    {
      ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_david', name: 'David' }, { sourceScriptHash: 'script_a' }),
      styling: {
        candidates: [stylingDraft],
        primaryReviewCandidateId: stylingDraft.candidateId,
      },
    },
    { sourceScriptHash: 'script_a', detailTier: 'A' }
  )
  const character = {
    id: 'char_david',
    name: 'David',
    characterSheetCreativeDrafts: drafts,
  }

  const draftView = getCreativeDraftPrimaryReviewCandidate(character, 'styling', { detailTier: 'A' })
  const display = getCharacterSheetReviewStylingDisplay(character)
  const materialized = materializeCharacterSheetAuthority(character)
  const prompt = buildSheetPrompt(character, ['neutral'], 'webtoon')

  assert.equal(draftView.displayProvenance, 'derived_from_structured_draft_slots')
  assert.match(display, /short tousled dark hair/i)
  assert.match(display, /loose knee-length shepherd tunic/i)
  assert.match(display, /sun-baked earth neutrals/i)
  assert.match(display, /practical, uncluttered shepherd outline/i)
  assert.match(display, /small sling pouch kept separate/i)
  assert.equal(drafts.diagnostics.thinVisibleSummaryCount, 1)
  assert.equal(materialized.stylingDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
  assert.equal(getCharacterSheetDisplayStyling(character), '')
  assert.doesNotMatch(prompt, /short tousled dark hair|shepherd tunic|sun-baked earth/i)
})

test('Creative Draft primary display derives biometric display from structured axes without role facts', () => {
  const biometricDraft = normalizeCreativeDraftCandidate({
    slot: 'biometric',
    candidateId: 'bio_slots_rich',
    candidateStatus: 'review_only',
    authorityLevel: 'non_canonical',
    sourceKind: 'pass_2r_recovery',
    sourcePass: 'pass_2r_biometric_recovery',
    value: {
      detailText: 'young shepherd context only',
      biometricSlots: {
        faceShape: 'oval face structure with simplified cheek planes',
        eyeShapeAndSpacing: 'large forward-facing eyes with clean outlines',
        noseMouthStructure: 'small straight nose and compact neutral mouth',
        bodyProportion: 'compact head-to-body proportions',
      },
    },
    views: { reviewSummary: 'young shepherd context only' },
  })
  const character = {
    name: 'Role Context Draft',
    roleLabel: 'shepherd',
    characterSheetCreativeDrafts: {
      biometric: {
        primaryReviewCandidateId: 'bio_slots_rich',
        candidates: [biometricDraft],
      },
    },
  }

  const display = getCharacterSheetReviewBiometricDisplay(character)
  const draftView = getCreativeDraftPrimaryReviewCandidate(character, 'biometric')
  const materialized = materializeCharacterSheetAuthority(character)

  assert.equal(draftView.displayProvenance, 'derived_from_structured_draft_slots')
  assert.match(display, /Face structure: oval face structure/i)
  assert.match(display, /Eyes: large forward-facing eyes/i)
  assert.match(display, /Body proportion: compact head-to-body proportions/i)
  assert.doesNotMatch(display, /young shepherd|Identity context/i)
  assert.equal(materialized.biometricDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.biometric, '')
  assert.equal(materialized.legacyFields.biometric_description_en, '')
})

test('role-only review context remains non-authoritative identity context', () => {
  const character = {
    name: 'Role Context Lead',
    roleLabel: 'shepherd',
  }
  const biometricDisplay = getCharacterSheetReviewBiometricDisplay(character)
  const stylingDisplay = getCharacterSheetReviewStylingDisplay(character)
  const materialized = materializeCharacterSheetAuthority(character)
  const prompt = buildSheetPrompt(character, ['neutral'], 'webtoon')

  assert.match(biometricDisplay, /Identity context: shepherd/i)
  assert.equal(stylingDisplay, '')
  assert.equal(materialized.biometricDecision.selectedValue, '')
  assert.equal(materialized.stylingDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.biometric, '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.biometric_description_en, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
  assert.doesNotMatch(prompt, /shepherd/i)
})

test('review styling fallback keeps body scale out of main styling display', () => {
  const character = {
    name: 'Goliath',
    characterSheetVariantProjection: {
      selectedSource: 'projected',
      selectedValue: '',
      lifecycle: 'needs_review',
      primaryHeadline: 'A very tall giant, approximately 3 meters in height',
      reviewDisplay: 'A very tall giant, approximately 3 meters in height',
    },
    characterSheetAuthorityV2: {
      diagnostics: {
        candidateDisplay: {
          biometric: 'The character has a very tall giant body frame, approximately 3 meters in height.',
        },
      },
    },
  }
  const stylingDisplay = getCharacterSheetReviewStylingDisplay(character)
  const biometricDisplay = getCharacterSheetReviewBiometricDisplay(character)

  assert.equal(stylingDisplay, '')
  assert.match(biometricDisplay, /very tall giant body frame/i)
  assert.equal(getCharacterSheetDisplayStyling(character), '')
})

test('review biometric display dedupes repeated age-axis phrases without approving them', () => {
  const character = {
    name: 'Goliath',
    characterSheetAuthorityV2: {
      diagnostics: {
        reviewDisplay: { biometric: '' },
        candidateDisplay: {
          biometric: "large wide-set eyes, young-adult impression, young adult, young-adult impression. The character's young adult and a very tall giant frame",
        },
      },
    },
  }
  const display = getCharacterSheetReviewBiometricDisplay(character)
  const materialized = materializeCharacterSheetAuthority(character)

  assert.equal((display.match(/young-adult impression/gi) || []).length, 1)
  assert.doesNotMatch(display, /young-adult impression,\s*young adult,\s*young-adult impression/i)
  assert.doesNotMatch(display, /young-adult impression,\s*The character's young adult/i)
  assert.match(display, /very tall giant frame/i)
  assert.equal(materialized.approvedPrompt.biometric, '')
})

test('review biometric display removes age-axis sentence seams before usefulness gating', () => {
  const character = {
    name: 'David',
    characterSheetAuthorityV2: {
      diagnostics: {
        reviewDisplay: {
          biometric: 'large wide-set eyes with clean outlines and minimal internal detail, thin understated brows. young adult. compact head-to-body proportions with a light, delicate build',
        },
      },
    },
  }
  const display = getCharacterSheetReviewBiometricDisplay(character)

  assert.ok(display)
  assert.match(display, /thin understated brows,\s*young adult with compact head-to-body proportions/i)
  assert.doesNotMatch(display, /\bbrows?\s*\.\s*young adult/i)
  assert.equal(hasBiometricReviewDisplayHygieneIssue('thin understated brows. young adult'), true)
  assert.equal(
    hasBiometricReviewDisplayHygieneIssue(
      normalizeBiometricReviewOnlyDisplayArtifacts('thin understated brows. young adult. compact head-to-body proportions with a light, delicate build')
    ),
    false
  )
  assert.equal(hasBiometricReviewDisplayHygieneIssue(display), false)
})

test('biometric recovery skip availability excludes stale creative draft UI fallback', () => {
  const staleBiometricDraft = normalizeCreativeDraftCandidate({
    slot: 'biometric',
    candidateId: 'stale_bio_draft',
    candidateStatus: 'review_only',
    authorityLevel: 'non_canonical',
    value: {
      detailText: 'Angular face structure with deep-set eyes, firm straight brows, a prominent nose, compact head-to-body proportions, and a tall sturdy body frame.',
      biometricSlots: {
        faceShape: 'angular face structure',
        eyeShapeAndSpacing: 'deep-set eyes',
        bodyProportion: 'tall sturdy body frame',
      },
    },
    views: {
      reviewSummary: 'Angular face structure with deep-set eyes, firm straight brows, a prominent nose, compact head-to-body proportions, and a tall sturdy body frame.',
    },
  })
  const character = {
    name: 'Stale Draft',
    characterSheetAuthorityV2: {
      diagnostics: {
        reviewDisplay: { biometric: '' },
        candidateDisplay: { biometric: '' },
      },
    },
    characterSheetCreativeDrafts: {
      sourceScriptHash: 'old_script_hash',
      biometric: {
        primaryReviewCandidateId: 'stale_bio_draft',
        candidates: [staleBiometricDraft],
      },
    },
  }

  const uiDisplay = getCharacterSheetReviewBiometricDisplay(character)
  const authorityDisplay = getCharacterSheetAuthorityReviewBiometricDisplay(character)
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const availabilityBody = source.slice(
    source.indexOf('function getBiometricReviewAvailabilityText'),
    source.indexOf('function isUsefulBiometricRecoveryReviewText')
  )

  assert.match(uiDisplay, /Angular face structure/i)
  assert.equal(authorityDisplay, '')
  assert.match(availabilityBody, /getCharacterSheetAuthorityReviewBiometricDisplay\(character\)/)
  assert.doesNotMatch(availabilityBody, /getCharacterSheetReviewBiometricDisplay\(character\)/)
  assert.match(source, /draftScriptHash\s*&&\s*draftScriptHash\s*===\s*sourceScriptHash/)
})

test('same-script detected biometric review display normalizes cleanly for recovery skip availability', () => {
  const character = {
    name: 'Detected Current',
    characterSheetAuthorityV2: {
      diagnostics: {
        reviewDisplay: {
          biometric: 'large wide-set eyes with clean outlines and minimal internal detail, thin understated brows. young adult. compact head-to-body proportions with a light, delicate build',
        },
      },
    },
  }
  const authorityDisplay = getCharacterSheetAuthorityReviewBiometricDisplay(character)

  assert.match(authorityDisplay, /thin understated brows,\s*young adult with compact head-to-body proportions/i)
  assert.doesNotMatch(authorityDisplay, /\bbrows?\s*\.\s*young adult/i)
  assert.equal(hasBiometricReviewDisplayHygieneIssue(authorityDisplay), false)
})

test('review display prose polish repairs broken joins and repeated fragments without authority promotion', () => {
  const biometricDraft = normalizeCreativeDraftCandidate({
    slot: 'biometric',
    candidateId: 'bio_fragment_draft',
    candidateStatus: 'review_only',
    authorityLevel: 'non_canonical',
    value: {
      detailText: 'oval face, wide-set eyes, thin brows, a small nose and mouth, and compact frame',
    },
    views: {
      reviewSummary: 'oval face, wide-set eyes, thin brows, a small nose and mouth, and compact frame',
    },
  })
  const stylingDraft = normalizeCreativeDraftCandidate({
    slot: 'styling',
    candidateId: 'sty_fragment_draft',
    candidateStatus: 'review_only',
    authorityLevel: 'non_canonical',
    value: {
      detailText: 'dark hair, linen robe silhouette, muted earth palette',
      stylingSlots: {
        hairAxis: 'dark hair',
        garmentSilhouette: 'linen robe silhouette',
        paletteFamily: 'muted earth palette',
      },
    },
    views: {
      reviewSummary: 'dark hair, linen robe silhouette, muted earth palette',
    },
  })
  const character = {
    name: 'Fragment Review Lead',
    characterSheetAuthorityV2: {
      diagnostics: {
        candidateDisplay: {
          biometric: 'large forward-facing eyes with clear iris definition, brows, and tiny nose and small neutral mouth, brows. young adult',
          styling: 'A heavy cloak creates a very large. tall silhouette. often used as an outer layer. often worn over a tunic',
        },
      },
    },
    characterSheetCreativeDrafts: {
      biometric: {
        primaryReviewCandidateId: 'bio_fragment_draft',
        candidates: [biometricDraft],
      },
      styling: {
        primaryReviewCandidateId: 'sty_fragment_draft',
        candidates: [stylingDraft],
      },
    },
  }
  const biometricDisplay = getCharacterSheetReviewBiometricDisplay(character)
  const stylingDisplay = getCharacterSheetReviewStylingDisplay(character)
  const materialized = materializeCharacterSheetAuthority(character)
  const prompt = buildSheetPrompt(character, ['neutral'], 'webtoon')

  assert.match(biometricDisplay, /\bbrows?\b/i)
  assert.doesNotMatch(biometricDisplay, /\bbrows?\b[^.]*\bbrows?\b/i)
  assert.match(stylingDisplay, /very large tall silhouette/i)
  assert.doesNotMatch(stylingDisplay, /very large\.\s*tall silhouette/i)
  assert.ok((stylingDisplay.match(/\boften\b/gi) || []).length <= 1)
  assert.match(getCharacterSheetReviewBiometricDisplay({
    characterSheetAuthorityV2: {
      diagnostics: {
        candidateDisplay: {
          biometric: 'oval face, wide-set eyes, thin brows, a small nose and mouth, and compact frame',
        },
      },
    },
  }), /thin brows/i)
  assert.equal(materialized.biometricDecision.selectedValue, '')
  assert.equal(materialized.stylingDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.biometric, '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.biometric_description_en, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
  assert.doesNotMatch(prompt, /linen robe silhouette|muted earth palette|very large tall silhouette|wide-set eyes/i)
})

test('buildSheetPrompt uses approved-only authority and never pulls review candidates into production prompt', () => {
  const prompt = buildSheetPrompt({
    name: 'Lead One',
    biometric_description_en: 'She has delicate features.',
    sheet_biometric_description_en: 'Lead One has a rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and a tiny nose and small mouth treated as minimal marks. She has compact head-to-body proportions with a light, delicate build.',
    base_styling_core_en: 'A woman with medium-length hair, wearing a coat.',
    styling_description_en: 'A woman with medium-length hair, wearing a coat.',
    sheet_base_styling_en: 'Shoulder-length dark hair and a sleeveless cream dress with a soft A-line silhouette.',
    sheet_styling_summary_en: 'Shoulder-length dark hair and a sleeveless cream dress with a soft A-line silhouette. Primary removable layer: a light pink cardigan.',
  }, ['neutral'], 'webtoon')

  assert.doesNotMatch(prompt, /rounded-soft face geometry with simplified planes/i)
  assert.doesNotMatch(prompt, /shoulder-length dark hair and a sleeveless cream dress with a soft a-line silhouette/i)
  assert.doesNotMatch(prompt, /primary removable layer: a light pink cardigan/i)
  assert.doesNotMatch(prompt, /\[BASE STYLING\]: A woman with medium-length hair, wearing a coat\./i)
  assert.match(prompt, /\[BIOMETRIC IDENTITY\]:\s*$/m)
  assert.match(prompt, /\[BASE STYLING\]:\s*$/m)
})

test('step3 world review trace channels are not Step5 production prompt inputs', () => {
  const step5Source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\utils\\step5PromptComposer.js', 'utf8')
  const renderStateSource = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\utils\\renderState.js', 'utf8')

  assert.doesNotMatch(step5Source, /worldMentionCandidates|worldReviewCandidates|worldRelationStates/)
  assert.doesNotMatch(renderStateSource, /worldMentionCandidates|worldReviewCandidates|worldRelationStates/)
})

test('step5 composer source does not consume Step3 review-only display channels', () => {
  const step5Source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\utils\\step5PromptComposer.js', 'utf8')

  assert.doesNotMatch(step5Source, /reviewDisplay|candidateDisplay|characterSheetCreativeDrafts/)
  assert.doesNotMatch(step5Source, /worldReviewCandidates|storyActorDiagnostics|deferredStoryActorDiagnostics/)
})

test('step3 review UI exposes calibrated labels and keeps raw route detail folded', () => {
  const step3Source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const characterCardSource = step3Source.slice(
    step3Source.indexOf('function CharacterCard'),
    step3Source.indexOf('function CharacterVariantsSection')
  )
  const characterPrimarySource = characterCardSource.slice(0, characterCardSource.indexOf('<details className="mt-3'))

  assert.match(characterCardSource, /\uACF5\uC2DD \uC2B9\uC778 \uD3EC\uD568/)
  assert.match(characterCardSource, /\uACF5\uC2DD \uC2B9\uC778/)
  assert.match(characterCardSource, /\uB300\uD45C \uAC80\uD1A0 \uD45C\uC2DC/)
  assert.match(characterCardSource, /\uAC80\uD1A0 \uD45C\uC2DC/)
  assert.match(characterCardSource, /\uACF5\uC2DD \uADFC\uAC70 \uC5C6\uC74C/)
  assert.match(characterCardSource, /\uAC80\uD1A0 \uD544\uC694/)
  assert.match(characterCardSource, /\uC6D0\uBB38 \uADFC\uAC70 \uD6C4\uBCF4/)
  assert.match(characterCardSource, /AI \uCD08\uC548 \u00B7 \uAC80\uD1A0\uC6A9/)
  assert.match(step3Source, /\uACF5\uC2DD\uC131:/)
  assert.match(characterCardSource, /\uC9C4\uB2E8 \uC815\uBCF4/)
  assert.match(characterCardSource, /공식 설정이 비어 있어 현재 대표 문구는 검토용입니다/)
  assert.match(characterPrimarySource, /수정 중인 내용은 아직 공식 설정이 아닙니다/)
  assert.match(characterPrimarySource, /공식 설정으로 저장/)
  assert.doesNotMatch(characterPrimarySource, /포커스를 벗어나면 자동 저장됩니다/)
  assert.doesNotMatch(characterPrimarySource, /source_pass:|sourcePass:|route:/)
  assert.match(step3Source, /검토 필요: 인물/)
  assert.match(step3Source, /보강 생략:/)
  assert.match(characterCardSource, /초안\/진단 보기/)
  assert.match(step3Source, /장소 근거 세부 정보/)
  assert.match(step3Source, /sourceBlockIds:/)
})

test('step3 world UI labels final anchors in Korean and keeps raw trace folded', () => {
  const step3Source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const locationCardSource = step3Source.slice(
    step3Source.indexOf('function LocationCard'),
    step3Source.indexOf('const ASSET_TYPE_LABELS')
  )
  const propCardSource = step3Source.slice(
    step3Source.indexOf('function PropCard'),
    step3Source.indexOf('export default function Step3Analysis')
  )

  assert.match(step3Source, /월드 진단 및 검토용 후보/)
  assert.match(step3Source, /진단\/검토용 자료는 확인용으로만 표시되며 최종 장소, 최종 소품, Step5, render, authority 입력으로 연결되지 않습니다/)
  assert.match(step3Source, /후속 검토용 시각 확장 경로/)
  assert.match(step3Source, /공식 최종 장소 목록/)
  assert.match(step3Source, /공식 최종 소품 목록/)
  assert.match(locationCardSource, /최종 장소 앵커/)
  assert.match(locationCardSource, /원문 근거 간결 앵커/)
  assert.match(locationCardSource, /시각 확장은 후속 검토용 경로이며 최종 authority가 아닙니다/)
  assert.match(locationCardSource, /장소 근거 세부 정보/)
  assert.match(propCardSource, /최종 소품/)
  assert.match(propCardSource, /상호작용\/연속성 근거를 통과한 항목/)
  assert.match(propCardSource, /소품 근거 세부 정보/)
  assert.doesNotMatch(locationCardSource, /final location anchor|source-backed compact|location evidence details/)
  assert.doesNotMatch(propCardSource, /final handled prop|Final props are handled|prop evidence details/)
  assert.match(step3Source, /sourceBlockIds:/)
  assert.match(step3Source, /sourcePass:/)
  assert.match(step3Source, /route:/)
})

function characterHasUserManualAuthority(character = {}) {
  return hasUserProvenancedManualOverride(character, 'biometric')
    || hasUserProvenancedManualOverride(character, 'styling')
}

test('sermon saved characters do not leak unprovenanced manual or review-only text into sheet prompts', () => {
  const sermon = JSON.parse(readFileSync('D:\\06_project\\ai-storyboard-studio\\local_project_saves\\storyboard_sermon_david.json', 'utf8'))
  const locationRoutes = (sermon.locations || []).map((location) => location.route || '').join(' ')
  if (/world_locations_full|pass_1b_world_locations/.test(locationRoutes)) {
    assert.ok((sermon.locations || []).length >= 5)
  } else {
    assert.ok((sermon.locations || []).length >= 3)
  }
  assert.ok((sermon.locations || []).every((location) => Array.isArray(location.sourceBlockIds) && location.sourceBlockIds.length > 0))
  assert.equal((sermon.props || []).length, 0)
  const prompts = (sermon.characters || []).map((character) => buildSheetPrompt(character, ['neutral'], 'webtoon')).join('\n---\n')
  const nonManualPrompts = (sermon.characters || [])
    .filter((character) => !characterHasUserManualAuthority(character))
    .map((character) => buildSheetPrompt(character, ['neutral'], 'webtoon'))
    .join('\n---\n')

  assert.doesNotMatch(prompts, /AI draft:/i)
  assert.doesNotMatch(nonManualPrompts, /large forward-facing eyes with clear iris definition/i)
  assert.doesNotMatch(nonManualPrompts, /simple shepherd's attire/i)
  assert.doesNotMatch(nonManualPrompts, /Rugged giant, primal warrior/i)
  assert.doesNotMatch(nonManualPrompts, /young-adult impression/i)
  assert.doesNotMatch(nonManualPrompts, /uncluttered\s+a simple/i)
})

test('sermon saved character review displays recover useful candidates without authority leakage', () => {
  const sermon = JSON.parse(readFileSync('D:\\06_project\\ai-storyboard-studio\\local_project_saves\\storyboard_sermon_david.json', 'utf8'))
  const finalNames = (sermon.characters || []).map((character) => character.name).sort()
  const david = (sermon.characters || []).find((character) => character.name === '\uB2E4\uC717')
  const goliath = (sermon.characters || []).find((character) => character.name === '\uACE8\uB9AC\uC557')
  const saul = (sermon.characters || []).find((character) => character.name === '\uC0AC\uC6B8')

  assert.deepEqual(finalNames, ['\uACE8\uB9AC\uC557', '\uB2E4\uC717', '\uC0AC\uC6B8'].sort())
  assert.equal((sermon.locations || []).length, 6)
  assert.ok(david)
  assert.ok(goliath)
  assert.ok(saul)

  const displays = [david, goliath, saul].map((character) => ({
    character,
    biometric: getCharacterSheetReviewBiometricDisplay(character),
    styling: getCharacterSheetReviewStylingDisplay(character),
    biometricDraft: getCreativeDraftPrimaryReviewCandidate(character, 'biometric'),
    stylingDraft: getCreativeDraftPrimaryReviewCandidate(character, 'styling'),
    materialized: materializeCharacterSheetAuthority(character),
    prompt: buildSheetPrompt(character, ['neutral'], 'webtoon'),
  }))

  assert.ok(displays.find((entry) => entry.character === david).biometricDraft.usefulCandidateCount > 0)
  assert.ok(displays.find((entry) => entry.character === saul).biometricDraft.usefulCandidateCount > 0)
  assert.ok(displays.find((entry) => entry.character === david).biometric)
  assert.ok(displays.find((entry) => entry.character === saul).biometric)
  assert.ok(displays.find((entry) => entry.character === goliath).biometric)
  assert.ok(displays.find((entry) => entry.character === david).styling)
  assert.ok(displays.find((entry) => entry.character === saul).styling)
  assert.ok(displays.find((entry) => entry.character === goliath).styling)
  assert.match(displays.find((entry) => entry.character === goliath).styling, /Removable layers:/i)
  assert.match(displays.find((entry) => entry.character === goliath).styling, /bronze greaves/i)
  assert.match(displays.find((entry) => entry.character === goliath).styling, /bronze helmet/i)

  const davidDisplay = displays.find((entry) => entry.character === david)
  const goliathDisplay = displays.find((entry) => entry.character === goliath)
  const saulDisplay = displays.find((entry) => entry.character === saul)
  assert.ok(davidDisplay.biometric)
  assert.ok(davidDisplay.styling)
  assert.ok(goliathDisplay.biometric)
  assert.ok(goliathDisplay.styling)
  assert.ok(saulDisplay.biometric)
  assert.ok(saulDisplay.styling)
  assert.doesNotMatch(goliathDisplay.styling, /very large\.\s*tall silhouette/i)
  assert.doesNotMatch(davidDisplay.biometric, /\bbrows?\b[^.]*\bbrows?\b/i)
  assert.doesNotMatch(davidDisplay.biometric, /\bbrows?\s*\.\s*young adult/i)
  assert.ok((davidDisplay.styling.match(/\boften\b/gi) || []).length <= 1)
  assert.equal(davidDisplay.stylingDraft.displayProvenance, 'derived_from_structured_draft_slots')
  assert.equal(goliathDisplay.stylingDraft.displayProvenance, 'derived_from_structured_draft_slots')
  assert.equal(saulDisplay.stylingDraft.displayProvenance, 'derived_from_structured_draft_slots')
  for (const entry of [davidDisplay, goliathDisplay, saulDisplay]) {
    if (hasUserProvenancedManualOverride(entry.character, 'styling')) {
      assert.equal(entry.styling, getCharacterSheetApprovedStylingProse(entry.character))
    } else {
      assert.match(entry.styling, /Hair:|Garment silhouette:|Palette:/i)
    }
  }
  assert.doesNotMatch(davidDisplay.styling, /^Humble shepherd attire, practical and earthy\.?$/i)
  assert.doesNotMatch(goliathDisplay.styling, /^Rugged warrior, practical gear, tribal elements\.?$/i)
  assert.doesNotMatch(saulDisplay.styling, /^Austere, practical, grounded royalty\.?$/i)

  const allReviewDisplay = displays.map((entry) => `${entry.biometric}\n${entry.styling}`).join('\n')
  assert.doesNotMatch(allReviewDisplay, /Her facial|His facial|AI draft:|smaller compact impression,\s*smaller compact impression|often paired/i)

  for (const { character, materialized, prompt } of displays) {
    const manualBiometric = hasUserProvenancedManualOverride(character, 'biometric')
    const manualStyling = hasUserProvenancedManualOverride(character, 'styling')
    if (manualBiometric) {
      assert.equal(materialized.biometricDecision.selectedSource, 'manual_override')
      assert.equal(materialized.biometricDecision.lifecycle, 'approved')
      assert.equal(materialized.approvedPrompt.biometric, getCharacterSheetApprovedBiometricProse(character))
      assert.match(prompt, /\[BIOMETRIC IDENTITY\]:\s*\S/m)
    } else {
      assert.equal(character.characterSheetBiometricProjection?.selectedValue || '', '')
      assert.equal(character.biometric_description_en || '', '')
      assert.equal(materialized.biometricDecision.selectedValue, '')
      assert.equal(materialized.approvedPrompt.biometric, '')
      assert.equal(materialized.legacyFields.biometric_description_en, '')
      assert.match(prompt, /\[BIOMETRIC IDENTITY\]:\s*$/m)
    }
    if (manualStyling) {
      assert.equal(materialized.stylingDecision.selectedSource, 'manual_override')
      assert.equal(materialized.stylingDecision.lifecycle, 'approved')
      assert.equal(materialized.approvedPrompt.styling, getCharacterSheetApprovedStylingProse(character))
      assert.match(prompt, /\[BASE STYLING\]:\s*\S/m)
    } else {
      assert.equal(character.characterSheetVariantProjection?.selectedValue || '', '')
      assert.equal(character.base_styling_core_en || '', '')
      assert.equal(character.styling_description_en || '', '')
      assert.equal(materialized.stylingDecision.selectedValue, '')
      assert.equal(materialized.approvedPrompt.styling, '')
      assert.equal(materialized.legacyFields.base_styling_core_en, '')
      assert.match(prompt, /\[BASE STYLING\]:\s*$/m)
    }
  }

  const finalNameText = finalNames.join(' ')
  assert.doesNotMatch(finalNameText, /\uD615|\uD615\uB4E4|\uBE14\uB808\uC14B|\uC774\uC2A4\uB77C\uC5D8/)
  const deferredLabels = (sermon.step3AnalysisState?.candidateDiagnostics?.characterIndex?.deferred || [])
    .map((candidate) => candidate.label || candidate.rawLabel || '')
    .join(' ')
  assert.match(deferredLabels, /\uD615|\uD615\uB4E4/)
  assert.match(deferredLabels, /\uBE14\uB808\uC14B/)
  assert.match(deferredLabels, /\uC774\uC2A4\uB77C\uC5D8/)
})

test('sermon saved read-path keeps three characters and cast diagnostics out of Step5 authority', () => {
  const sermon = JSON.parse(readFileSync('D:\\06_project\\ai-storyboard-studio\\local_project_saves\\storyboard_sermon_david.json', 'utf8'))
  const finalNames = (sermon.characters || []).map((character) => character.name).sort()
  const diagnostics = buildStep3CastContrastDiagnostics(sermon.characters || [], { detailTier: 'A' })
  const prompts = (sermon.characters || []).map((character) => buildSheetPrompt(character, ['neutral'], 'webtoon')).join('\n---\n')

  assert.deepEqual(finalNames, ['\uACE8\uB9AC\uC557', '\uB2E4\uC717', '\uC0AC\uC6B8'].sort())
  assert.ok(Array.isArray(diagnostics))
  assert.ok(diagnostics.every((entry) => entry.reviewStatus === 'diagnostic_only'))
  assert.ok(diagnostics.every((entry) => entry.blockedFromAuthority === true))

  for (const character of sermon.characters || []) {
    const manualBiometric = hasUserProvenancedManualOverride(character, 'biometric')
    const manualStyling = hasUserProvenancedManualOverride(character, 'styling')
    if (!manualBiometric) {
      assert.equal(character.characterSheetBiometricProjection?.selectedValue || '', '')
      assert.equal(character.biometric_description_en || '', '')
    }
    if (!manualStyling) {
      assert.equal(character.characterSheetVariantProjection?.selectedValue || '', '')
      assert.equal(character.base_styling_core_en || '', '')
      assert.equal(character.styling_description_en || '', '')
    }
    assert.equal(character.activeVariantId || '', '')
  }
  const nonManualPrompts = (sermon.characters || [])
    .filter((character) => !characterHasUserManualAuthority(character))
    .map((character) => buildSheetPrompt(character, ['neutral'], 'webtoon'))
    .join('\n---\n')
  assert.doesNotMatch(prompts, /AI draft:/i)
  assert.doesNotMatch(nonManualPrompts, /large forward-facing eyes with clear iris definition|simple shepherd's attire|Rugged giant, primal warrior/i)
  if (nonManualPrompts) {
    assert.match(nonManualPrompts, /\[BIOMETRIC IDENTITY\]:\s*$/m)
    assert.match(nonManualPrompts, /\[BASE STYLING\]:\s*$/m)
  }
})

test('user-provenanced manual authority remains allowed in sheet prompts', () => {
  const manualBiometric = 'rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines, thin understated brows, tiny nose and small mouth, compact head-to-body proportions'
  const character = {
    name: 'Manual Lead',
    manualOverrides: { biometric: manualBiometric },
    manualOverridesMeta: { biometric: { source: 'user_edit' } },
    characterSheetBiometricProjection: {
      selectedSource: 'manual_override',
      selectedValue: manualBiometric,
      userFacingDetailView: manualBiometric,
    },
  }
  const prompt = buildSheetPrompt(character, ['neutral'], 'webtoon')

  assert.match(prompt, /rounded-soft face geometry/i)
  assert.match(prompt, /\[BIOMETRIC IDENTITY\]: rounded-soft face geometry/i)
})

test('sermon saved world review candidates preserve animals as diagnostics only', () => {
  const sermon = JSON.parse(readFileSync('D:\\06_project\\ai-storyboard-studio\\local_project_saves\\storyboard_sermon_david.json', 'utf8'))
  const worldEvidenceInput = sermon.step3AnalysisState?.candidateDiagnostics?.worldEvidenceInput || {}
  const pass1bLocationPayload = sermon.step3AnalysisState?.passOutputs?.pass_1b_world_locations?.__global__?.payload || {}
  const pass1bGlobalPayload = sermon.step3AnalysisState?.passOutputs?.pass_1b_world_evidence?.__global__?.payload || {}
  const savedPlaces = pass1bLocationPayload.places || pass1bGlobalPayload.places || sermon.locations || []
  const rawSavedLabels = (worldEvidenceInput.worldReviewCandidates || [])
    .map((candidate) => candidate.label || candidate.name || '')
    .join(' ')
  const recomputedLabels = buildWorldReviewCandidatesFromSourceEvidence({
    script: sermon.script || '',
    blocks: sermon.blocks || [],
    scenes: sermon.scenes || [],
    sceneBoundedEvidencePackets: worldEvidenceInput.sceneBoundedEvidencePackets || [],
  })
    .map((candidate) => candidate.label || candidate.name || '')
    .join(' ')

  assert.equal((sermon.props || []).length, 0)
  if (pass1bLocationPayload.places) {
    assert.ok(savedPlaces.length >= 5)
  } else {
    assert.ok(savedPlaces.length >= 3)
  }
  assert.ok(savedPlaces.every((place) => Array.isArray(place.sourceBlockIds) && place.sourceBlockIds.length > 0))
  assert.match(savedPlaces.map((place) => place.name || '').join(' '), /Valley of Elah/)
  assert.match(rawSavedLabels, /\uC591/u)
  assert.match(rawSavedLabels, /\uC0AC\uC790/u)
  assert.match(rawSavedLabels, /\uACF0/u)
  assert.match(recomputedLabels, /\uC591/u)
  assert.match(recomputedLabels, /\uC0AC\uC790/u)
  assert.match(recomputedLabels, /\uACF0/u)
})

test('world diagnostics display helper groups duplicate review candidates without changing saved source shape', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const helperStart = source.indexOf('function getWorldReviewCandidateGroupKey')
  const helperEnd = source.indexOf('function WorldSourceTraceDetails')
  assert.ok(helperStart >= 0)
  assert.ok(helperEnd > helperStart)
  const helperSource = source.slice(helperStart, helperEnd)
  const asArrayForTest = (value) => {
    if (Array.isArray(value)) return value
    if (value === null || value === undefined) return []
    return [value]
  }
  const compactDisplayTextForTest = (value = '') => String(value || '').replace(/\s+/g, ' ').trim()
  const {
    groupWorldReviewCandidatesForDisplay,
    buildWorldDiagnosticsHandoffSummary,
    getWorldDiagnosticsHandoffLane,
  } = new Function(
    'asArray',
    'compactDisplayText',
    `${helperSource}; return { groupWorldReviewCandidatesForDisplay, buildWorldDiagnosticsHandoffSummary, getWorldDiagnosticsHandoffLane };`
  )(asArrayForTest, compactDisplayTextForTest)
  const rawWorldReviewCandidates = [{
    label: '\uC591',
    category: 'animal_creature_review',
    reviewStatus: 'diagnostic_only',
    sourceBlockIds: [10],
    sceneIds: ['scene_a'],
    reason: 'first trace',
    route: 'source_evidence',
  }, {
    label: '\uC591',
    category: 'animal_creature_review',
    reviewStatus: 'diagnostic_only',
    sourceBlockIds: [11, 12],
    sceneIds: ['scene_b'],
    reason: 'second trace',
    route: 'source_evidence',
  }, {
    label: '\uC591',
    category: 'prop_hand_prop',
    reviewStatus: 'diagnostic_only',
    sourceBlockIds: [13],
    sceneIds: ['scene_c'],
    reason: 'different role should remain separate',
    route: 'source_evidence',
  }]
  const rawEquipmentCandidates = [{
    label: 'portable review equipment',
    category: 'equipment_weapon_review',
    reviewStatus: 'diagnostic_only',
    ownerName: 'Owner One',
    sourceLane: 'equipment_review',
    sourceBlockIds: [20],
  }]
  const rawWorldEntityCandidates = [{
    label: 'set structure candidate',
    candidateRole: 'set_piece_or_structure',
    reviewStatus: 'diagnostic_only',
    sourceBlockIds: [30],
  }, {
    label: 'handled object candidate',
    candidateRole: 'prop_hand_prop',
    reviewStatus: 'diagnostic_only',
    sourceBlockIds: [31],
  }]

  const grouped = groupWorldReviewCandidatesForDisplay(rawWorldReviewCandidates)
  const equipmentGrouped = groupWorldReviewCandidatesForDisplay(rawEquipmentCandidates)
  const entityGrouped = groupWorldReviewCandidatesForDisplay(rawWorldEntityCandidates)
  const handoffDisplayCandidates = [...grouped, ...equipmentGrouped, ...entityGrouped]
  const handoffSummary = buildWorldDiagnosticsHandoffSummary(handoffDisplayCandidates)
  const animalGroup = grouped.find((candidate) => candidate.category === 'animal_creature_review')
  const propRoleGroup = grouped.find((candidate) => candidate.category === 'prop_hand_prop')

  assert.equal(rawWorldReviewCandidates.length, 3)
  assert.equal(rawWorldReviewCandidates[0].groupCount, undefined)
  assert.equal(rawWorldReviewCandidates[1].sourceCandidates, undefined)
  assert.equal(grouped.length, 2)
  assert.equal(animalGroup.label, '\uC591')
  assert.equal(animalGroup.groupCount, 2)
  assert.deepEqual(animalGroup.sourceBlockIds, [10, 11, 12])
  assert.deepEqual(animalGroup.sceneIds, ['scene_a', 'scene_b'])
  assert.equal(animalGroup.sourceCandidates.length, 2)
  assert.deepEqual(animalGroup.sourceCandidates.map((candidate) => candidate.sourceBlockIds), [[10], [11, 12]])
  assert.equal(propRoleGroup.groupCount, 1)
  assert.deepEqual(propRoleGroup.sourceBlockIds, [13])
  assert.equal(handoffSummary.totalReviewableCount, 5)
  assert.equal(handoffSummary.animalCreatureCount, 1)
  assert.equal(handoffSummary.portableEquipmentCount, 1)
  assert.equal(handoffSummary.setStructureCount, 1)
  assert.equal(handoffSummary.propCandidateCount, 2)
  assert.equal(getWorldDiagnosticsHandoffLane(rawWorldReviewCandidates[0]), 'animal_creature')
  assert.equal(getWorldDiagnosticsHandoffLane(rawEquipmentCandidates[0]), 'portable_equipment')
})

test('approved prompt path stays strict while edit/review path can use diagnostics display candidates', () => {
  const character = {
    name: 'Lead One',
    biometric_description_en: 'She has delicate features.',
    sheet_biometric_description_en: 'Lead One has a rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and a tiny nose and small mouth treated as minimal marks. She has compact head-to-body proportions with a light, delicate build.',
    sheet_biometric_summary_en: 'Grounded: rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, tiny nose and small mouth treated as minimal marks, compact head-to-body proportions with a light, delicate build.',
    base_styling_core_en: 'A woman with medium-length hair, wearing a coat.',
    styling_description_en: 'A woman with medium-length hair, wearing a coat.',
    sheet_base_styling_en: 'Shoulder-length dark hair and a sleeveless cream dress with a soft A-line silhouette.',
    sheet_styling_summary_en: 'Grounded: shoulder-length dark hair and a sleeveless cream dress with a soft A-line silhouette. Primary removable layer: a light pink cardigan.',
  }

  const materialized = materializeCharacterSheetAuthority(character)
  assert.equal(getCharacterSheetApprovedBiometricProse(character), '')
  assert.equal(getCharacterSheetApprovedStylingProse(character), '')
  assert.equal(getCharacterSheetDisplayBiometric(character), '')
  assert.equal(getCharacterSheetDisplayStyling(character), '')
  assert.match(getCharacterSheetReviewBiometricDisplay(character), /rounded-soft face geometry/i)
  assert.match(getCharacterSheetReviewStylingDisplay(character), /sleeveless cream dress|a-line silhouette/i)
  assert.equal(getCharacterSheetEditBiometricInitialValue(character), getCharacterSheetReviewBiometricDisplay(character))
  assert.equal(getCharacterSheetEditStylingInitialValue(character), getCharacterSheetReviewStylingDisplay(character))
  assert.equal(materialized.approvedPrompt.biometric, '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.biometric_description_en, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')

  const prompt = buildSheetPrompt(character, ['neutral'], 'webtoon')
  assert.match(prompt, /\[BIOMETRIC IDENTITY\]:\s*$/m)
  assert.match(prompt, /\[BASE STYLING\]:\s*$/m)
  assert.doesNotMatch(prompt, /rounded-soft face geometry|sleeveless cream dress|a-line silhouette/i)
  assert.doesNotMatch(prompt, /\[BIOMETRIC IDENTITY\]: She has delicate features\./i)
  assert.doesNotMatch(prompt, /\[BASE STYLING\]: A woman with medium-length hair, wearing a coat\./i)
})

test('approved sheet display sanitizes stale null summary artifacts while keeping the same approved authority', () => {
  const character = {
    name: 'Sister',
    sheet_base_styling_en: 'A woman with medium-length hair.',
    sheet_styling_summary_en: 'A woman with medium-length hair. Common default outfit state: null. Primary removable layer: A coat.',
  }

  assert.equal(
    getCharacterSheetApprovedStylingProse(character),
    '',
  )
  assert.equal(
    getCharacterSheetDisplayStyling(character),
    '',
  )
})

test('styling projection isolates grounded and removable notes from the primary base headline without an active pointer', () => {
  const character = {
    name: 'Ella',
    base_styling_core_en: 'A sleeveless dress A sleeveless dress A sleeveless dress.',
    sheet_styling_summary_en: 'A sleeveless dress A sleeveless dress. Grounded: A sleeveless dress. Primary removable layer: light pink cardigan.',
    sheet_wardrobe_notes_en: 'Primary removable layer: light pink cardigan.',
    removable_layers: [{ layer_id: 'ella_cardigan', description_en: 'light pink cardigan' }],
    generated_variants: [{
      variant_id: 'ella_cardigan_on',
      variant_name: 'Ella with Light Pink Cardigan',
      description_en: 'Ella wears a light pink cardigan over the sleeveless dress.',
    }],
  }

  const projection = buildCharacterStylingProjectionState(character)

  assert.equal(projection.projectionMode, STYLING_PROJECTION_MODES.BASE_PLUS_SECONDARY_NOTES)
  assert.equal(projection.headlineSource, 'base_appearance')
  assert.match(
    projection.selectedSource,
    /^(manual_override|author_intent|detected_state|trusted_prior|projected|legacy_derived|abstained)$/
  )
  assert.equal(projection.selectedValue, '')
  assert.equal(projection.userFacingDetailView, '')
  assert.equal(projection.primaryHeadline, 'A sleeveless dress')
  assert.equal(getCharacterSheetApprovedStylingProse(character), '')
  assert.doesNotMatch(projection.primaryHeadline, /grounded|primary removable layer|cardigan/i)
  assert.equal(projection.authorIntent.baseAppearanceClauses[0]?.detailText, 'A sleeveless dress')
  assert.equal(projection.authorIntent.baseAppearanceClauses[0]?.canonicalLabel, 'a stable dress silhouette')
  assert.equal(projection.canonicalState.baseAppearance[0]?.canonicalLabel, 'a stable dress silhouette')
  assert.match((projection.canonicalState.baseAppearance[0]?.canonicalLabels || []).join(' | '), /stable dress silhouette/i)
  assert.deepEqual(projection.detectedState.removableLayerNotes, ['light pink cardigan'])
  assert.match(projection.detectedState.generatedVariantNotes[0], /light pink cardigan/i)
})

test('biometric state phrase stays non-approved and richer preferred candidate remains review-only', () => {
  const character = {
    sheet_biometric_description_en: 'soft, just-woken-up face',
    biometric_description_en: 'soft, just-woken-up face',
    characterSheetPrincipleState: {
      userFacing: {
        preferredBiometricSummary: 'rounded-soft face geometry, large wide-set eyes. young adult, compact head-to-body proportions',
      },
    },
  }

  const materialized = materializeCharacterSheetAuthority(character)
  assert.equal(getCharacterSheetApprovedBiometricProse(character), '')
  assert.notEqual(materialized.biometricDecision.lifecycle, 'approved')
  assert.equal(materialized.biometricDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.biometric, '')
  assert.equal(materialized.legacyFields.sheet_biometric_summary_en, '')
  assert.match(materialized.diagnostics.candidateDisplay.biometric || '', /rounded-soft face geometry|wide-set eyes|head-to-body/i)
  assert.doesNotMatch(materialized.diagnostics.reviewDisplay.biometric || '', /just[\s-]*wok(?:e|en)|sleepy|tired/i)
  assert.equal(materialized.biometricDecision.selectedSource, 'projected')
})

test('empty manual override shell does not approve biometric projection prose', () => {
  const corruptedBiometric = 'large forward-facing eyes with clear iris definition and sparse lashes, brows, and tiny nose and small neutral mouth, brows. smaller compact impression, smaller compact impression, The character compact head-to-body ratio emphasizing head presence'
  const materialized = materializeCharacterSheetAuthority({
    name: 'David',
    manualOverrides: {},
    biometric_description_en: corruptedBiometric,
    characterSheetBiometricProjection: {
      selectedSource: 'manual_override',
      selectedValue: corruptedBiometric,
      userFacingDetailView: corruptedBiometric,
      lifecycle: 'approved',
    },
  })

  assert.notEqual(materialized.biometricDecision.selectedSource, 'manual_override')
  assert.notEqual(materialized.biometricDecision.lifecycle, 'approved')
  assert.equal(materialized.biometricDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.biometric, '')
  assert.equal(materialized.legacyFields.biometric_description_en, '')
})

test('unprovenanced non-empty manual override remains review-only and out of sheet prompt', () => {
  const contaminatedManual = 'large wide-set eyes, young-adult impression, invented face scaffold'
  const character = {
    name: 'David',
    manualOverrides: { biometric: contaminatedManual },
    biometric_description_en: contaminatedManual,
    characterSheetBiometricProjection: {
      selectedSource: 'manual_override',
      selectedValue: contaminatedManual,
      userFacingDetailView: contaminatedManual,
      lifecycle: 'approved',
    },
  }
  const materialized = materializeCharacterSheetAuthority(character)
  const prompt = buildSheetPrompt(character, ['neutral'], 'webtoon')

  assert.notEqual(materialized.biometricDecision.selectedSource, 'manual_override')
  assert.notEqual(materialized.biometricDecision.lifecycle, 'approved')
  assert.equal(materialized.biometricDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.biometric, '')
  assert.equal(materialized.legacyFields.biometric_description_en, '')
  assert.doesNotMatch(prompt, /invented face scaffold|young-adult impression/i)
})

test('actual manual biometric override still approves through explicit manual value', () => {
  const manualBiometric = 'rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines, thin understated brows, tiny nose and small mouth, compact head-to-body proportions'
  const step3Source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const manageSource = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\CharacterManageModal.jsx', 'utf8')
  const materialized = materializeCharacterSheetAuthority({
    name: 'Ella',
    manualOverrides: { biometric: manualBiometric },
    manualOverridesMeta: { biometric: { source: 'user_edit' } },
    characterSheetBiometricProjection: {
      selectedSource: 'manual_override',
      selectedValue: manualBiometric,
      userFacingDetailView: manualBiometric,
    },
  }, {
    manualOverride: { biometric: manualBiometric },
    manualOverridesMeta: { biometric: { source: 'user_edit' } },
  })

  assert.equal(materialized.biometricDecision.selectedSource, 'manual_override')
  assert.equal(materialized.biometricDecision.lifecycle, 'approved')
  assert.equal(materialized.legacyFields.biometric_description_en, manualBiometric)
  assert.equal(materialized.approvedPrompt.biometric, manualBiometric)
  assert.match(step3Source, /manualOverridesMeta:\s*\{[\s\S]*biometric:\s*\{\s*source:\s*'user_edit'/)
  assert.match(step3Source, /manualOverridesMeta:\s*\{[\s\S]*styling:\s*\{\s*source:\s*'user_edit'/)
  assert.match(manageSource, /manualOverridesMeta:\s*\{[\s\S]*biometric:\s*\{\s*source:\s*'user_edit'/)
  assert.match(manageSource, /manualOverridesMeta:\s*\{[\s\S]*styling:\s*\{\s*source:\s*'user_edit'/)
})

test('explicit manual authority save approves user text without LLM axis quality gates', () => {
  const manualBiometric = '다윗 얼굴을 더 또렷하고 소년답게'
  const manualStyling = 'giant armor'
  const character = {
    name: 'Manual Low Info Lead',
    manualOverrides: {
      biometric: manualBiometric,
      styling: manualStyling,
    },
    manualOverridesMeta: {
      biometric: { source: 'user_edit' },
      styling: { source: 'user_edit' },
    },
  }
  const materialized = materializeCharacterSheetAuthority(character, { detailTier: 'A' })

  assert.equal(materialized.biometricDecision.lifecycle, 'approved')
  assert.equal(materialized.stylingDecision.lifecycle, 'approved')
  assert.equal(materialized.biometricDecision.selectedSource, 'manual_override')
  assert.equal(materialized.stylingDecision.selectedSource, 'manual_override')
  assert.equal(getCharacterSheetApprovedBiometricProse(character), manualBiometric)
  assert.equal(getCharacterSheetApprovedStylingProse(character), manualStyling)
  assert.equal(materialized.approvedPrompt.biometric, manualBiometric)
  assert.equal(materialized.approvedPrompt.styling, manualStyling)
})

test('biometric summary does not duplicate derived compact scale when body frame is present', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'David',
        firstAppearanceBlockId: 0,
        faceStructureHintEn: 'simplified oval-to-round face structure',
        faceStructureEvidenceBlockIds: [0],
        eyeConstructionHintEn: 'large forward-facing eyes',
        eyeConstructionEvidenceBlockIds: [0],
        browHintEn: 'thin understated brows',
        browEvidenceBlockIds: [0],
        noseMouthHintEn: 'tiny nose and small neutral mouth',
        noseMouthEvidenceBlockIds: [0],
        bodyFrameHintEn: 'compact head-to-body ratio emphasizing head presence',
        bodyFrameEvidenceBlockIds: [0],
        ageBandHintEn: 'young boy',
        ageBandEvidenceBlockIds: [0],
      }],
      props: [],
      places: [],
    },
    characterDrafts: [{
      name: 'David',
      biometric_description_en: '',
      base_styling_core_en: '',
      styling_description_en: '',
      removable_layers: [],
      generated_variants: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['David'], start_block_index: 0, end_block_index: 0 })],
  })
  const character = result.characters[0]
  const summary = [
    character.characterSheetPrincipleState?.userFacing?.preferredBiometricSummary || '',
    character.characterSheetBiometricProjection?.reviewDisplay || '',
    character.biometric_description_en || '',
  ].join(' ')

  assert.match(summary, /compact head-to-body ratio emphasizing head presence/i)
  assert.doesNotMatch(summary, /smaller compact impression/i)
  assert.doesNotMatch(summary, /compact impression,\s*compact impression/i)
})

test('biometric candidate sanitizer removes dangling seam artifacts after state phrase stripping', () => {
  const character = {
    biometric_description_en: 'She has oval face with a sleepy expression and slightly heavy eyelids, large wide-set eyes with clean outlines, and compact head-to-body proportions.',
  }

  const materialized = materializeCharacterSheetAuthority(character)
  const candidate = (
    materialized.diagnostics?.candidateDisplay?.biometric
    || materialized.biometricDecision?.selectedValue
    || ''
  )
  assert.ok(candidate)
  assert.doesNotMatch(candidate, /\bwith a and\b/i)
  assert.doesNotMatch(candidate, /\bwith an and\b/i)
  assert.doesNotMatch(candidate, /\b(?:and|or|with)\s*$/i)
})

test('older sister role text does not normalize to elderly adult age band', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Sister',
        roleAliases: ['older sister'],
        ownedIdentityBlockIds: [],
        ambiguousIdentityBlockIds: [],
        coreferenceClusterHints: ['older sister'],
        faceStructureHintEn: 'longer oval face',
        faceStructureEvidenceBlockIds: [0],
        eyeConstructionHintEn: 'narrower almond eyes',
        eyeConstructionEvidenceBlockIds: [0],
        browHintEn: 'defined arched brows',
        browEvidenceBlockIds: [0],
        noseMouthHintEn: 'neat short nose with a firmer mouth line',
        noseMouthEvidenceBlockIds: [0],
      }],
      props: [],
      locations: [],
    },
    characters: [{
      name: 'Sister',
      roleAliases: ['older sister'],
      biometric_description_en: 'She reads as an older sister.',
      base_styling_core_en: 'A woman with medium-length hair.',
    }],
    scenes: [],
    existingCharacterPriors: [],
  })

  const sister = result.characters[0]
  assert.doesNotMatch(sister.sheet_biometric_description_en || '', /elderly adult/i)
  assert.doesNotMatch(sister.sheet_biometric_description_en || '', /\b(?:older sister|elder sister)\b/i)
  assert.doesNotMatch(sister.sheet_biometric_description_en || '', /\badult\b/i)
  assert.match((sister.roleAliases || []).join(' ').toLowerCase(), /older sister/)
})

test('slot-derived styling provenance converges to detected_state while preferred principle base stays projected candidate', () => {
  const character = {
    name: 'Ella',
    base_styling_core_en: 'hair gathered into a contained bun, sleeveless dress, a blue-family palette',
    styling_description_en: '',
    sheet_base_styling_en: '',
    stylingAuthorityCandidateMeta: {
      sourceBacked: true,
      derivedOnly: false,
      fallbackKind: 'none',
      sourcePass: 'pass_2_character_synthesis',
      sourceKind: 'grounded_synthesis',
      acceptedSlotDerived: true,
      projectionDerived: false,
      creativeDerived: false,
      sourceBackedAxes: {
        hairAxis: true,
        garmentOrSilhouetteAxis: true,
        paletteOrInvariantAxis: true,
      },
    },
    characterSheetPrincipleState: {
      userFacing: {
        preferredStylingBase: 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette.',
      },
    },
  }

  const projection = buildCharacterStylingProjectionState(character)
  // V2 contract: slot-derived detail converges to detected_state canonical source.
  assert.equal(projection.selectedSource, 'detected_state')
  assert.doesNotMatch(projection.selectedSource, /slot_derived_styling_detail|author_intent_base_detail/i)
  assert.match(projection.selectedValue, /contained bun|blue-family palette/i)
  assert.doesNotMatch(projection.selectedValue, /sleeveless cream midi dress/i)
  assert.match(projection.projectedState?.selectedValue || '', /sleeveless cream midi dress/i)
})

test('projection-derived saved draft styling and biometric text are ignored as fresh rerun seed input', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        roleAliases: [],
        ownedIdentityBlockIds: [0],
        faceStructureHintEn: 'rounded-soft face geometry with simplified planes',
        faceStructureEvidenceBlockIds: [0],
        eyeConstructionHintEn: 'large wide-set eyes with clean outlines and minimal internal detail',
        eyeConstructionEvidenceBlockIds: [0],
        browHintEn: 'thin understated brows',
        browEvidenceBlockIds: [0],
        noseMouthHintEn: 'tiny nose and small mouth treated as minimal marks',
        noseMouthEvidenceBlockIds: [0],
        bodyFrameHintEn: 'compact head-to-body proportions',
        bodyFrameEvidenceBlockIds: [0],
        ageBandHintEn: 'young adult',
        ageBandEvidenceBlockIds: [0],
        stable_hair_hint_en: 'shoulder-length dark hair',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'sleeveless cream midi dress with a soft A-line silhouette',
        stableSilhouetteEvidenceBlockIds: [0],
      }],
      props: [],
      locations: [],
    },
    characters: [{
      name: 'Ella',
      biometric_description_en: 'Her facial construction reads as soft, just-woken-up face. Her supporting biometric anchors include young adult.',
      sheet_biometric_description_en: 'Her facial construction reads as soft, just-woken-up face. Her supporting biometric anchors include young adult.',
      base_styling_core_en: 'hair gathered into a contained bun, sleeveless dress, a blue-family palette',
      styling_description_en: '',
      sheetSerializationState: 'approved_projection',
      sheetSerializationSource: 'grounded_slots',
    }],
    scenes: [],
    existingCharacterPriors: [],
  })

  const ella = result.characters[0]
  assert.doesNotMatch(ella.sheet_biometric_description_en || '', /just-woken-up/i)
  assert.match(ella.sheet_biometric_description_en || '', /rounded-soft face geometry/i)
  assert.doesNotMatch(ella.base_styling_core_en || '', /contained bun|blue-family palette/i)
  assert.match(ella.base_styling_core_en || '', /shoulder-length/i)
  assert.match(ella.base_styling_core_en || '', /sleeveless cream midi dress/i)
})

test('removable layers and generated variants cannot become the primary styling headline without an active pointer', () => {
  const character = {
    name: 'Ella',
    sheet_base_styling_en: 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette.',
    sheet_styling_summary_en: 'Grounded: shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette. Primary removable layer: light pink cardigan.',
    removable_layers: [{ layer_id: 'ella_cardigan', description_en: 'light pink cardigan' }],
    generated_variants: [{
      variant_id: 'ella_cardigan_on',
      variant_name: 'Ella with Light Pink Cardigan',
      description_en: 'Ella wears a light pink cardigan over the sleeveless cream midi dress.',
    }],
  }

  const projection = buildCharacterStylingProjectionState(character)

  assert.equal(projection.projectionMode, STYLING_PROJECTION_MODES.BASE_PLUS_SECONDARY_NOTES)
  assert.equal(projection.primaryHeadline, 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette')
  assert.doesNotMatch(projection.primaryHeadline, /cardigan/i)
  assert.equal(projection.selectedValue, '')
  assert.equal(getCharacterSheetApprovedStylingProse(character), '')
})

test('an explicit active variant pointer is required before an activation-ready variant becomes the primary styling headline', () => {
  const character = {
    name: 'Ella',
    sheet_base_styling_en: 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette.',
    activeVariantId: 'ella_cardigan_on',
    removable_layers: [{ layer_id: 'ella_cardigan', description_en: 'light pink cardigan' }],
    generated_variants: [{
      variant_id: 'ella_cardigan_on',
      variant_name: 'Ella with Light Pink Cardigan',
      description_en: 'Ella wears a light pink cardigan over the sleeveless cream midi dress.',
    }],
  }

  const projection = buildCharacterStylingProjectionState(character)

  assert.equal(projection.projectionMode, STYLING_PROJECTION_MODES.ACTIVE_VARIANT_PRIMARY)
  assert.equal(projection.headlineSource, 'active_variant')
  assert.match(
    projection.selectedSource,
    /^(manual_override|author_intent|detected_state|trusted_prior|projected|legacy_derived|abstained)$/
  )
  assert.doesNotMatch(projection.selectedSource, /active_variant_detail|slot_derived_styling_detail|author_intent_base_detail/i)
  assert.equal(projection.activeVariantId, 'ella_cardigan_on')
  assert.match(projection.primaryHeadline, /light pink cardigan/i)
  assert.equal(projection.selectedValue, '')
  assert.equal(getCharacterSheetApprovedStylingProse(character), '')
})

test('styling projection structurally dedupes repeated typed base clauses without dropping MVCS axes', () => {
  const character = {
    name: 'Sister',
    roleAliases: ['older sister'],
    sheet_base_styling_en: 'hair gathered into a contained bun, hair gathered into a contained bun, a stable tailored silhouette, a blue-family palette, a blue-family palette.',
  }

  const projection = buildCharacterStylingProjectionState(character)

  assert.equal(
    projection.primaryHeadline,
    'hair gathered into a contained bun, a stable tailored silhouette, a blue-family palette'
  )
  assert.match(projection.primaryHeadline, /contained bun/i)
  assert.match(projection.primaryHeadline, /tailored silhouette/i)
  assert.match(projection.primaryHeadline, /blue-family palette/i)
})

test('styling projection keeps garment detail in the detail channel while storing canonical grouping labels separately', () => {
  const character = {
    name: 'Ella',
    sheet_base_styling_en: 'A sleeveless cream midi dress with a soft A-line silhouette, cream-neutral palette.',
  }

  const projection = buildCharacterStylingProjectionState(character)

  assert.equal(
    projection.primaryHeadline,
    'A sleeveless cream midi dress with a soft A-line silhouette, cream-neutral palette'
  )
  assert.equal(projection.authorIntent.baseAppearanceClauses[0]?.detailText, 'A sleeveless cream midi dress with a soft A-line silhouette')
  assert.equal(projection.authorIntent.baseAppearanceClauses[0]?.detailSlots?.stylingFamily, 'dress_silhouette_family')
  assert.match(projection.canonicalState.baseAppearance[0]?.canonicalLabels?.join(' | ') || '', /a stable dress silhouette/i)
  assert.equal(projection.authorIntent.baseAppearanceClauses[1]?.detailText, 'cream-neutral palette')
  assert.equal(projection.authorIntent.baseAppearanceClauses[1]?.canonicalLabel, 'a cream-neutral palette')
})

test('stabilizer keeps non-approved styling candidate out of legacy fields while preserving unresolved diagnostics', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Sister',
        roleAliases: ['older sister'],
        ownedIdentityBlockIds: [0],
        faceStructureHintEn: 'longer oval face',
        faceStructureEvidenceBlockIds: [0],
        eyeConstructionHintEn: 'narrower almond eyes',
        eyeConstructionEvidenceBlockIds: [0],
        browHintEn: 'defined arched brows',
        browEvidenceBlockIds: [0],
        noseMouthHintEn: 'neat short nose with a firmer mouth line',
        noseMouthEvidenceBlockIds: [0],
        bodyFrameHintEn: 'taller, straighter frame',
        bodyFrameEvidenceBlockIds: [0],
      }],
      props: [],
      locations: [],
    },
    characters: [{
      name: 'Sister',
      roleAliases: ['older sister'],
      biometric_description_en: 'She reads as an adult.',
      base_styling_core_en: 'hair gathered into a contained bun, a stable tailored silhouette, a blue-family palette',
      styling_description_en: 'hair gathered into a contained bun, a stable tailored silhouette, a blue-family palette',
      sheet_base_styling_en: 'hair gathered into a contained bun, a stable tailored silhouette, a blue-family palette',
      sheet_styling_summary_en: 'Grounded: hair gathered into a contained bun, a stable tailored silhouette, a blue-family palette.',
    }],
    scenes: [],
    existingCharacterPriors: [],
  })

  const sister = result.characters.find((character) => character.name === 'Sister')
  assert.ok(sister)
  const materialized = materializeCharacterSheetAuthority(sister, {
    detailTier: sister?.characterSheetPrincipleState?.detailTier || '',
  })
  assert.equal(sister.base_styling_core_en, '')
  assert.equal(sister.styling_description_en, '')
  assert.equal(sister.sheet_base_styling_en, '')
  assert.equal(sister.sheet_styling_summary_en, '')
  assert.notEqual(sister.characterSheetVariantProjection?.lifecycle, 'approved')
  assert.equal(sister.characterSheetVariantProjection?.selectedValue, '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
  assert.equal(getCharacterSheetApprovedStylingProse(sister), '')
  assert.ok(['unknown', 'unresolved', 'candidate'].includes(materialized.diagnostics?.valueState?.styling || ''))
  assert.ok((materialized.stylingDecision?.unresolvedRequiredFields || []).includes('palette_or_invariant_axis'))
})

test('A-tier styling candidate without palette or invariant axis stays review-only and never serializes as approved output', () => {
  const character = {
    name: 'Lead One',
    characterSheetPrincipleState: {
      detailTier: 'A',
    },
    base_styling_core_en: 'hair kept in a cohesive shape, a stable dress silhouette',
    styling_description_en: 'hair kept in a cohesive shape, a stable dress silhouette',
    sheet_base_styling_en: 'hair kept in a cohesive shape, a stable dress silhouette',
    sheet_styling_summary_en: 'Grounded: hair kept in a cohesive shape, a stable dress silhouette',
  }

  const materialized = materializeCharacterSheetAuthority(character, { detailTier: 'A' })

  assert.notEqual(materialized.stylingDecision?.lifecycle, 'approved')
  assert.equal(materialized.display?.styling || '', '')
  assert.equal(materialized.approvedPrompt?.styling || '', '')
  assert.equal(materialized.legacyFields?.base_styling_core_en || '', '')
  assert.match(materialized.diagnostics?.reviewDisplay?.styling || '', /hair kept in a cohesive shape,\s*a stable dress silhouette/i)
  assert.match(materialized.diagnostics?.candidateDisplay?.styling || '', /hair kept in a cohesive shape,\s*a stable dress silhouette/i)
  assert.ok((materialized.stylingDecision?.unresolvedRequiredFields || []).includes('palette_or_invariant_axis'))
})

test('styling projection collapses normalized duplicate clauses to a single typed cue per axis', () => {
  const character = {
    name: 'Sister',
    roleAliases: ['older sister'],
    sheet_base_styling_en: 'low bun hair, hair gathered into a contained bun, straight tailored silhouette, a stable tailored silhouette, navy palette, a blue-family palette.',
  }

  const projection = buildCharacterStylingProjectionState(character)

  assert.equal(
    projection.primaryHeadline,
    'hair gathered into a contained bun, a stable tailored silhouette, a blue-family palette'
  )
  assert.doesNotMatch(projection.primaryHeadline, /low bun hair, hair gathered/i)
  assert.doesNotMatch(projection.primaryHeadline, /navy palette, a blue-family palette/i)
})

test('stabilizer cleans sparse styling artifacts and keeps user-facing sheet above useless sparse output when grounded anchors exist', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        roleAliases: [],
        ownedIdentityBlockIds: [0],
        ambiguousIdentityBlockIds: [],
        coreferenceClusterHints: ['Ella'],
        faceStructureHintEn: 'rounded-soft face geometry with simplified planes',
        faceStructureEvidenceBlockIds: [0],
        eyeConstructionHintEn: 'large wide-set eyes with clean outlines and minimal internal detail',
        eyeConstructionEvidenceBlockIds: [0],
        browHintEn: 'thin understated brows',
        browEvidenceBlockIds: [0],
        noseMouthHintEn: 'a tiny nose and small mouth treated as minimal marks',
        noseMouthEvidenceBlockIds: [0],
        bodyFrameHintEn: 'compact head-to-body proportions with a light, delicate build',
        bodyFrameEvidenceBlockIds: [0],
        ageBandHintEn: 'young adult',
        ageBandEvidenceBlockIds: [0],
        skinToneHintEn: '',
        skinToneEvidenceBlockIds: [],
        distinctiveMarkers: [],
        distinctiveMarkerEvidenceBlockIds: [],
        stable_hair_hint_en: 'Ella has medium-length hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'She wears a sleeveless midi dress with a soft A-line silhouette.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        recurringDefaultCandidates: [],
        removableLayerCandidates: [{
          layer_id: 'cardigan_light_pink',
          description_en: 'A light pink cardigan.',
          evidenceBlockIds: [1],
          ownerStatus: 'owned',
        }],
        activationStateCandidates: [{
          related_layer_id: 'cardigan_light_pink',
          description_en: 'Ella puts on a light pink cardigan.',
          transitionBlockIds: [1],
          carryBlockIds: [2],
          quoteSnippets: ['puts on a light pink cardigan'],
          ownerStatus: 'owned',
        }],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: 'Her facial construction reads as rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and tiny nose and small mouth treated as minimal marks. Her supporting biometric anchors include young adult and compact head-to-body proportions with a light, delicate build.',
      base_styling_core_en: 'Ella has medium-length hair and wears a sleeveless midi dress with a soft A-line silhouette.. a sleeveless dress',
      styling_description_en: 'Ella has medium-length hair and wears a sleeveless midi dress with a soft A-line silhouette.. a sleeveless dress',
      default_outfit_state_en: 'null',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [
      createScene({ id: 'scene_1', characters: ['Ella'], text: 'Ella stands in her sleeveless dress.', setting: 'Quiet Room', timeOfDay: 'Dawn', start_block_index: 0, end_block_index: 0 }),
      createScene({ id: 'scene_2', characters: ['Ella'], text: 'Ella puts on a light pink cardigan before leaving.', setting: 'Quiet Room', timeOfDay: 'Dawn', start_block_index: 1, end_block_index: 1 }),
      createScene({ id: 'scene_3', characters: ['Ella'], text: 'Ella keeps the light pink cardigan on as she walks outside.', setting: 'Street', timeOfDay: 'Morning', continuityMode: 'continuous', start_block_index: 2, end_block_index: 2 }),
    ],
    existingCharacterPriors: [{
      name: 'Ella',
      base_styling_core_en: 'Ella has medium-length hair and wears a sleeveless midi dress with a soft A-line silhouette.',
      styling_description_en: 'Ella has medium-length hair and wears a sleeveless midi dress with a soft A-line silhouette.',
    }],
  })

  const ella = result.characters[0]
  assert.match(ella.base_styling_core_en, /medium-length hair/i)
  assert.match(ella.base_styling_core_en, /dress silhouette|sleeveless midi dress|a-line silhouette/i)
  assert.doesNotMatch(ella.base_styling_core_en, /cardigan|pink|warm pink|soft warm/i)
  assert.doesNotMatch(getCharacterSheetApprovedStylingProse(ella), /cardigan|pink|warm pink|soft warm/i)
  assert.equal(ella.sheet_base_styling_en, '')
  assert.equal(ella.sheet_styling_summary_en, '')
})

test('activation-ready variants inherit scene-derived evidence when owned support exists without scene block indexing', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        roleAliases: [],
        ownedIdentityBlockIds: [0],
        ambiguousIdentityBlockIds: [],
        coreferenceClusterHints: ['Ella'],
        faceStructureHintEn: 'rounded-soft face geometry with simplified planes',
        faceStructureEvidenceBlockIds: [0],
        eyeConstructionHintEn: 'large wide-set eyes with clean outlines and minimal internal detail',
        eyeConstructionEvidenceBlockIds: [0],
        browHintEn: 'thin understated brows',
        browEvidenceBlockIds: [0],
        noseMouthHintEn: 'a tiny nose and small mouth treated as minimal marks',
        noseMouthEvidenceBlockIds: [0],
        bodyFrameHintEn: 'compact head-to-body proportions with a light, delicate build',
        bodyFrameEvidenceBlockIds: [0],
        ageBandHintEn: 'young adult',
        ageBandEvidenceBlockIds: [0],
        skinToneHintEn: '',
        skinToneEvidenceBlockIds: [],
        distinctiveMarkers: [],
        distinctiveMarkerEvidenceBlockIds: [],
        stable_hair_hint_en: 'Ella has medium-length hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'She wears a sleeveless midi dress with a soft A-line silhouette.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        recurringDefaultCandidates: [],
        removableLayerCandidates: [{
          layer_id: 'cardigan_light_pink',
          description_en: 'A light pink cardigan.',
          evidenceBlockIds: [1],
          ownerStatus: 'owned',
        }],
        activationStateCandidates: [{
          related_layer_id: 'cardigan_light_pink',
          description_en: 'Ella puts on a light pink cardigan.',
          transitionBlockIds: [1],
          carryBlockIds: [2],
          quoteSnippets: ['puts on a light pink cardigan'],
          ownerStatus: 'owned',
        }],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: 'Ella has a rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and a tiny nose and small mouth treated as minimal marks. She has compact head-to-body proportions with a light, delicate build.',
      base_styling_core_en: 'Ella has medium-length hair and wears a sleeveless midi dress with a soft A-line silhouette.',
      styling_description_en: 'Ella has medium-length hair and wears a sleeveless midi dress with a soft A-line silhouette.',
      default_outfit_state_en: '',
      removable_layers: [],
      generated_variants: [{
        variant_id: 'ella_cardigan_on',
        variant_name: 'Ella with Light Pink Cardigan',
        description_en: 'Ella wears a light pink cardigan over her sleeveless dress.',
        related_layer_id: 'cardigan_light_pink',
        activationEvidence: {
          locationIds: [],
          timeOfDay: [],
          keywords: ['light pink cardigan'],
          continuityModes: [],
          priority: 0.8,
        },
      }],
      emotions_detected: [],
    }],
    scenes: [
      createScene({
        id: 'scene_1',
        characters: ['Ella'],
        text: 'Ella stands in her sleeveless dress.',
        setting: 'Quiet Room',
        timeOfDay: 'Dawn',
      }),
      createScene({
        id: 'scene_2',
        characters: ['Ella'],
        text: 'Ella puts on a light pink cardigan before leaving the quiet room.',
        summary: 'Ella puts on the cardigan.',
        setting: 'Quiet Room',
        timeOfDay: 'Dawn',
      }),
      createScene({
        id: 'scene_3',
        characters: ['Ella'],
        text: 'Still wearing the light pink cardigan, Ella walks down the village street.',
        summary: 'Ella continues outside in the cardigan.',
        setting: 'Village Street',
        timeOfDay: 'Morning',
        continuityMode: 'continuous',
      }),
    ],
    existingCharacterPriors: [],
  })

  const ella = result.characters[0]
  assert.match(ella.base_styling_core_en, /medium-length hair/i)
  assert.match(ella.base_styling_core_en, /dress silhouette|sleeveless midi dress|a-line silhouette/i)
  assert.doesNotMatch(ella.base_styling_core_en, /cardigan|pink|warm pink|soft warm/i)
  assert.doesNotMatch(getCharacterSheetApprovedStylingProse(ella), /cardigan|pink|warm pink|soft warm/i)
  assert.equal(ella.generated_variants.length, 1)
  assert.deepEqual(ella.generated_variants[0].activationEvidence.locationIds, ['quiet_room'])
  assert.deepEqual(ella.generated_variants[0].activationEvidence.timeOfDay, ['dawn'])
  assert.deepEqual(ella.generated_variants[0].activationEvidence.continuityModes, ['continuous'])
  assert.ok(ella.generated_variants[0].evidenceScenes.includes('scene_2'))
  assert.ok(ella.generated_variants[0].evidenceScenes.includes('scene_3'))
})

test('stabilizer marks a generic shared prior identity as review-needed instead of trusting it', () => {
  const collapsedPrior = 'She has a soft, rounded face with large, wide-set eyes and delicate features. She has a light and compact build.'
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Lead One',
        roleAliases: [],
        ownedIdentityBlockIds: [],
        ambiguousIdentityBlockIds: [0],
        coreferenceClusterHints: ['Lead One'],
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
        stable_hair_hint_en: 'Short dark hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'A plain fitted dress.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Lead One',
      biometric_description_en: collapsedPrior,
      base_styling_core_en: 'Short dark hair and a plain fitted dress.',
      styling_description_en: 'Short dark hair and a plain fitted dress.',
      default_outfit_state_en: '',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Lead One'], start_block_index: 0, end_block_index: 0 })],
    existingCharacterPriors: [
      { name: 'Lead One', biometric_description_en: collapsedPrior },
      { name: 'Lead Two', biometric_description_en: collapsedPrior },
    ],
  })

  const lead = result.characters[0]
  assert.equal(lead.biometricReviewRequired, true)
  assert.ok((lead.biometricReviewReasons || []).includes('generic_prior_identity'))
  assert.equal(lead.biometricFinalizationState, 'needs_review')
})

test('stabilizer composes biometric prose from slot authority instead of preserving generic draft wording', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Lead One',
        roleAliases: [],
        ownedIdentityBlockIds: [0],
        ambiguousIdentityBlockIds: [],
        coreferenceClusterHints: ['Lead One'],
        biometric_hint_en: '',
        faceStructureHintEn: 'rounded-soft face geometry with simplified planes',
        faceStructureEvidenceBlockIds: [0],
        eyeConstructionHintEn: 'large wide-set eyes with clean outlines and minimal internal detail',
        eyeConstructionEvidenceBlockIds: [0],
        browHintEn: 'thin understated brows',
        browEvidenceBlockIds: [0],
        noseMouthHintEn: 'a tiny nose and small mouth treated as minimal marks',
        noseMouthEvidenceBlockIds: [0],
        facialFeatureHintEn: '',
        facialFeatureEvidenceBlockIds: [],
        bodyFrameHintEn: 'compact head-to-body proportions with a light, delicate build',
        bodyFrameEvidenceBlockIds: [0],
        ageBandHintEn: 'young adult',
        ageBandEvidenceBlockIds: [0],
        skinToneHintEn: '',
        skinToneEvidenceBlockIds: [],
        distinctiveMarkers: [],
        distinctiveMarkerEvidenceBlockIds: [],
        stable_hair_hint_en: 'Shoulder-length dark hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'A sleeveless cream dress with a soft A-line silhouette.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Lead One',
      biometric_description_en: 'She has a soft, rounded face with large, wide-set eyes and delicate features. She has a light and compact build.',
      base_styling_core_en: 'Shoulder-length dark hair and a sleeveless cream dress.',
      styling_description_en: 'Shoulder-length dark hair and a sleeveless cream dress.',
      default_outfit_state_en: '',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Lead One'], start_block_index: 0, end_block_index: 0 })],
    existingCharacterPriors: [],
  })

  const lead = result.characters[0]
  assert.match(lead.biometric_description_en, /rounded-soft face geometry with simplified planes/i)
  assert.match(lead.biometric_description_en, /thin understated brows/i)
  assert.doesNotMatch(lead.biometric_description_en, /delicate features/i)
})

test('stabilizer flags shared biometric template overlap for review instead of inventing differences', () => {
  const sharedTemplate = 'She has rounded-soft face geometry with simplified planes, large wide-set dark brown eyes with clean outlines and minimal internal detail, thin understated brows, and a tiny nose and small mouth treated as minimal marks. She reads as a young adult with compact head-to-body proportions with a light, delicate build.'
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: 'Lead One',
          roleAliases: [],
          ownedIdentityBlockIds: [],
          ambiguousIdentityBlockIds: [0],
          coreferenceClusterHints: ['Lead One'],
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
          stable_hair_hint_en: 'Short dark hair.',
          stableHairEvidenceBlockIds: [0],
          stable_silhouette_hint_en: 'A fitted dark dress.',
          stableSilhouetteEvidenceBlockIds: [0],
          stable_footwear_hint_en: '',
          stableFootwearEvidenceBlockIds: [],
          firstAppearanceBlockId: 0,
          recurringDefaultCandidates: [],
          removableLayerCandidates: [],
          activationStateCandidates: [],
        },
        {
          name: 'Lead Two',
          roleAliases: [],
          ownedIdentityBlockIds: [],
          ambiguousIdentityBlockIds: [1],
          coreferenceClusterHints: ['Lead Two'],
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
          stable_hair_hint_en: 'Long dark hair.',
          stableHairEvidenceBlockIds: [1],
          stable_silhouette_hint_en: 'A long green dress.',
          stableSilhouetteEvidenceBlockIds: [1],
          stable_footwear_hint_en: '',
          stableFootwearEvidenceBlockIds: [],
          firstAppearanceBlockId: 1,
          recurringDefaultCandidates: [],
          removableLayerCandidates: [],
          activationStateCandidates: [],
        },
      ],
      places: [],
      props: [],
    },
    characterDrafts: [
      {
        name: 'Lead One',
        biometric_description_en: sharedTemplate,
        base_styling_core_en: 'Short dark hair and a fitted dark dress.',
        styling_description_en: 'Short dark hair and a fitted dark dress.',
        default_outfit_state_en: '',
        removable_layers: [],
        generated_variants: [],
        emotions_detected: [],
      },
      {
        name: 'Lead Two',
        biometric_description_en: sharedTemplate,
        base_styling_core_en: 'Long dark hair and a long green dress.',
        styling_description_en: 'Long dark hair and a long green dress.',
        default_outfit_state_en: '',
        removable_layers: [],
        generated_variants: [],
        emotions_detected: [],
      },
    ],
    scenes: [
      createScene({ id: 'scene_1', characters: ['Lead One'], start_block_index: 0, end_block_index: 0 }),
      createScene({ id: 'scene_2', characters: ['Lead Two'], start_block_index: 1, end_block_index: 1 }),
    ],
    existingCharacterPriors: [],
  })

  assert.ok(result.characters.some((character) => character.biometricReviewRequired))
  assert.ok(
    result.characters.some((character) => (character.biometricReviewReasons || []).includes('shared_biometric_template_overlap'))
  )
  assert.ok(
    result.characters.some((character) => character.biometricFinalizationState === 'needs_review')
  )
})

test('identity slot state machine abstains unresolved slots and rejects generic draft-only fill', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Lead One',
        roleAliases: [],
        ownedIdentityBlockIds: [],
        ambiguousIdentityBlockIds: [0],
        coreferenceClusterHints: ['Lead One'],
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
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Lead One',
      biometric_description_en: 'She has a soft, rounded face with delicate features and a light and compact build.',
      base_styling_core_en: 'A plain dress.',
      styling_description_en: 'A plain dress.',
      default_outfit_state_en: '',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Lead One'], start_block_index: 0, end_block_index: 0 })],
  })

  const lead = result.characters[0]
  assert.equal(lead.biometricSlotStates.faceStructureHintEn.status, 'rejected')
  assert.ok(lead.biometricSlotStates.faceStructureHintEn.reasons.includes('generic_or_unspecified_draft'))
  assert.equal(lead.biometricSlotStates.ageBandHintEn.status, 'abstained')
  assert.ok(lead.biometricSlotStates.ageBandHintEn.reasons.includes('owner_unresolved'))
})

test('biometric prose remains slot-derived and does not replace slot authority with a generic summary', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Lead One',
        roleAliases: [],
        ownedIdentityBlockIds: [0],
        ambiguousIdentityBlockIds: [],
        coreferenceClusterHints: ['Lead One'],
        biometric_hint_en: '',
        faceStructureHintEn: 'rounded-soft face geometry with simplified planes',
        faceStructureEvidenceBlockIds: [0],
        eyeConstructionHintEn: 'large wide-set eyes with clean outlines and minimal internal detail',
        eyeConstructionEvidenceBlockIds: [0],
        browHintEn: 'thin understated brows',
        browEvidenceBlockIds: [0],
        noseMouthHintEn: 'a tiny nose and small mouth treated as minimal marks',
        noseMouthEvidenceBlockIds: [0],
        facialFeatureHintEn: '',
        facialFeatureEvidenceBlockIds: [],
        bodyFrameHintEn: 'compact head-to-body proportions with a light, delicate build',
        bodyFrameEvidenceBlockIds: [0],
        ageBandHintEn: 'young adult',
        ageBandEvidenceBlockIds: [0],
        skinToneHintEn: '',
        skinToneEvidenceBlockIds: [],
        distinctiveMarkers: [],
        distinctiveMarkerEvidenceBlockIds: [],
        stable_hair_hint_en: 'Shoulder-length dark hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'A sleeveless cream dress with a soft A-line silhouette.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Lead One',
      biometric_description_en: 'She has delicate features and a light and compact build.',
      base_styling_core_en: 'A sleeveless cream dress with a soft A-line silhouette.',
      styling_description_en: 'A sleeveless cream dress with a soft A-line silhouette.',
      default_outfit_state_en: '',
      removable_layers: [],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [createScene({ id: 'scene_1', characters: ['Lead One'], start_block_index: 0, end_block_index: 0 })],
  })

  const lead = result.characters[0]
  assert.equal(lead.biometricProseDerivedOnly, true)
  assert.match(lead.biometricScaffold, /rounded-soft face geometry with simplified planes/i)
  assert.match(lead.biometric_description_en, /large wide-set eyes with clean outlines and minimal internal detail/i)
  assert.doesNotMatch(lead.biometric_description_en, /^she has delicate features and a light and compact build\.$/i)
})

test('recurring main sparse script falls back to trusted approved prior for minimum useful sheet serialization', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Sister',
        roleAliases: ['older sister'],
        ownedIdentityBlockIds: [0],
        ambiguousIdentityBlockIds: [],
        coreferenceClusterHints: ['Sister'],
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
        ageBandHintEn: 'young adult',
        ageBandEvidenceBlockIds: [0],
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
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [{
          layer_id: 'sister_coat',
          description_en: 'a dark coat',
          evidenceBlockIds: [0],
          ownerStatus: 'owned',
        }],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Sister',
      biometric_description_en: 'She reads as a young adult.',
      base_styling_core_en: 'A woman with medium-length hair.',
      styling_description_en: 'A woman with medium-length hair.',
      default_outfit_state_en: '',
      removable_layers: [{ layer_id: 'sister_coat', description_en: 'a dark coat' }],
      generated_variants: [],
      emotions_detected: [],
    }],
    scenes: [
      createScene({ id: 'scene_1', characters: ['Sister'], start_block_index: 0, end_block_index: 0 }),
      createScene({ id: 'scene_2', characters: ['Sister'], start_block_index: 1, end_block_index: 1 }),
    ],
    existingCharacterPriors: [{
      name: 'Sister',
      biometric_description_en: 'She has an angular oval face, softly hooded eyes, straight brows, a small neat nose and restrained mouth, and a slim upright frame. She reads as a young adult.',
      base_styling_core_en: 'A green midi dress with a clean fitted waist and straight skirt silhouette, worn with shoulder-length dark hair.',
      styling_description_en: 'A green midi dress with a clean fitted waist and straight skirt silhouette, worn with shoulder-length dark hair.',
      characterSheetBiometricProjection: {
        selectedSource: 'trusted_prior',
        selectedValue: 'She has an angular oval face, softly hooded eyes, straight brows, a small neat nose and restrained mouth, and a slim upright frame. She reads as a young adult.',
        lifecycle: 'approved',
      },
      characterSheetVariantProjection: {
        selectedSource: 'trusted_prior',
        selectedValue: 'A green midi dress with a clean fitted waist and straight skirt silhouette, worn with shoulder-length dark hair.',
        lifecycle: 'approved',
      },
      sheet_biometric_description_en: 'She has an angular oval face, softly hooded eyes, straight brows, a small neat nose and restrained mouth, and a slim upright frame. She reads as a young adult.',
      sheet_base_styling_en: 'A green midi dress with a clean fitted waist and straight skirt silhouette, worn with shoulder-length dark hair.',
      sheet_styling_summary_en: 'A green midi dress with a clean fitted waist and straight skirt silhouette, worn with shoulder-length dark hair.',
      removable_layers: [{ layer_id: 'sister_coat', description_en: 'a dark coat' }],
      generated_variants: [],
      emotions: ['neutral'],
      emotionMetadata: { detected: ['neutral'], authorIntent: [], activeSelection: ['neutral'], version: 1, source: { detected: 'prior', authorIntent: '' } },
    }],
  })

  const sister = result.characters[0]
  assert.match(
    sister.base_styling_core_en || sister.characterSheetAuthorityV2?.diagnostics?.candidateDisplay?.styling || '',
    /green midi dress/i
  )
  assert.match(sister.sheet_biometric_description_en, /angular oval face/i)
  assert.match(sister.sheet_biometric_summary_en, /angular oval face/i)
  assert.doesNotMatch(sister.sheet_biometric_summary_en, /Style-default:/i)
  assert.doesNotMatch(getCharacterSheetApprovedStylingProse(sister), /Style-default:|Grounded:|Primary removable layer:/i)
  assert.doesNotMatch(sister.sheet_styling_summary_en, /^a woman with medium-length hair\.?(?:\s+primary removable layer:.*)?$/i)
  assert.equal(sister.sheetSerializationState, 'approved_projection_from_prior')
})

test('recurring main prior default does not absorb removable activation-ready outerwear into base authority', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Ella',
        roleAliases: [],
        ownedIdentityBlockIds: [0, 1],
        ambiguousIdentityBlockIds: [],
        coreferenceClusterHints: ['Ella'],
        biometric_hint_en: '',
        faceStructureHintEn: 'rounded-soft face geometry with simplified planes',
        faceStructureEvidenceBlockIds: [0],
        eyeConstructionHintEn: 'large wide-set eyes with clean outlines and minimal internal detail',
        eyeConstructionEvidenceBlockIds: [0],
        browHintEn: 'thin understated brows',
        browEvidenceBlockIds: [0],
        noseMouthHintEn: 'a tiny nose and small mouth treated as minimal marks',
        noseMouthEvidenceBlockIds: [0],
        facialFeatureHintEn: '',
        facialFeatureEvidenceBlockIds: [],
        bodyFrameHintEn: 'compact head-to-body proportions with a light, delicate build',
        bodyFrameEvidenceBlockIds: [0],
        ageBandHintEn: 'young adult',
        ageBandEvidenceBlockIds: [0],
        skinToneHintEn: '',
        skinToneEvidenceBlockIds: [],
        distinctiveMarkers: [],
        distinctiveMarkerEvidenceBlockIds: [],
        stable_hair_hint_en: 'Shoulder-length dark hair.',
        stableHairEvidenceBlockIds: [0],
        stable_silhouette_hint_en: 'A sleeveless cream midi dress with a soft A-line silhouette.',
        stableSilhouetteEvidenceBlockIds: [0],
        stable_footwear_hint_en: '',
        stableFootwearEvidenceBlockIds: [],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [],
        removableLayerCandidates: [{
          layer_id: 'ella_cardigan',
          description_en: 'a light pink cardigan',
          evidenceBlockIds: [1],
          ownerStatus: 'owned',
        }],
        activationStateCandidates: [{
          related_layer_id: 'ella_cardigan',
          description_en: 'Ella wears a light pink cardigan over her sleeveless dress.',
          transitionBlockIds: [1],
          carryBlockIds: [2],
          evidenceBlockIds: [1, 2],
          ownerStatus: 'owned',
        }],
      }],
      places: [],
      props: [],
    },
    characterDrafts: [{
      name: 'Ella',
      biometric_description_en: 'She has a rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and a tiny nose and small mouth treated as minimal marks. She has compact head-to-body proportions with a light, delicate build. She reads as a young adult.',
      base_styling_core_en: 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette and a light pink cardigan.',
      styling_description_en: 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette and a light pink cardigan.',
      default_outfit_state_en: '',
      removable_layers: [{ layer_id: 'ella_cardigan', description_en: 'a light pink cardigan' }],
      generated_variants: [{
        variant_id: 'ella_cardigan_variant_1',
        variant_name: 'Ella with Light Pink Cardigan',
        description_en: 'Ella with a light pink cardigan.',
      }],
      emotions_detected: [],
    }],
    scenes: [
      createScene({ id: 'scene_1', characters: ['Ella'], start_block_index: 0, end_block_index: 0 }),
      createScene({ id: 'scene_2', characters: ['Ella'], start_block_index: 1, end_block_index: 1, setting: 'home', timeOfDay: 'morning', continuityMode: 'continuous' }),
      createScene({ id: 'scene_3', characters: ['Ella'], start_block_index: 2, end_block_index: 2, setting: 'home', timeOfDay: 'morning', continuityMode: 'continuous' }),
    ],
    existingCharacterPriors: [{
      name: 'Ella',
      biometric_description_en: 'She has a rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and a tiny nose and small mouth treated as minimal marks. She has compact head-to-body proportions with a light, delicate build. She reads as a young adult.',
      base_styling_core_en: 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette.',
      styling_description_en: 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette.',
      sheet_biometric_description_en: 'She has a rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and a tiny nose and small mouth treated as minimal marks. She has compact head-to-body proportions with a light, delicate build. She reads as a young adult.',
      sheet_base_styling_en: 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette.',
      sheet_styling_summary_en: 'Shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette.',
      removable_layers: [{ layer_id: 'ella_cardigan', description_en: 'a light pink cardigan' }],
      generated_variants: [],
      emotions: ['neutral'],
      emotionMetadata: { detected: ['neutral'], authorIntent: [], activeSelection: ['neutral'], version: 1, source: { detected: 'prior', authorIntent: '' } },
    }],
  })

  const ella = result.characters[0]
  assert.doesNotMatch(ella.base_styling_core_en, /cardigan/i)
  assert.match(ella.base_styling_core_en, /sleeveless cream midi dress/i)
  assert.equal(ella.sheet_base_styling_en, '')
  assert.equal(ella.removable_layers.length, 1)
  assert.match(ella.removable_layers[0].description_en, /light pink cardigan/i)
  assert.equal(ella.generated_variants.length, 1)
  assert.match(ella.generated_variants[0].description_en, /light pink cardigan/i)
})

test('creative drafts only never populate approvedPrompt', () => {
  const drafts = mergeCharacterSheetCreativeDrafts(
    null,
    {
      ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_ella', name: 'Ella' }, { sourceScriptHash: 'script_a' }),
      styling: {
        candidates: [
          normalizeCreativeDraftCandidate({
            slot: 'styling',
            candidateKind: 'weak_hint_candidate',
            sourceKind: 'pass_synthesis',
            sourcePass: 'pass_2_character_synthesis',
            value: { detailText: 'A sleeveless midi dress with a soft silhouette.' },
            evidenceLabels: ['review_only'],
          }),
        ],
        primaryReviewCandidateId: '',
      },
    },
    { sourceScriptHash: 'script_a', detailTier: 'A' }
  )
  const character = {
    name: 'Ella',
    biometric_description_en: '',
    base_styling_core_en: '',
    characterSheetCreativeDrafts: drafts,
  }
  const materialized = materializeCharacterSheetAuthority(character, { detailTier: 'A' })
  assert.equal(materialized.approvedPrompt.biometric, '')
  assert.equal(materialized.approvedPrompt.styling, '')
})

test('creative drafts only never populate legacyFields', () => {
  const drafts = mergeCharacterSheetCreativeDrafts(
    null,
    {
      ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_sister', name: 'Sister' }, { sourceScriptHash: 'script_a' }),
      biometric: {
        candidates: [
          normalizeCreativeDraftCandidate({
            slot: 'biometric',
            candidateKind: 'enrichment_only_candidate',
            sourceKind: 'pass_2r_recovery',
            sourcePass: 'pass_2r_biometric_recovery',
            value: { detailText: 'round face, almond-shaped eyes with defined lids' },
            evidenceLabels: ['review_only', 'enrichment_only'],
          }),
        ],
        primaryReviewCandidateId: '',
      },
    },
    { sourceScriptHash: 'script_a', detailTier: 'A' }
  )
  const materialized = materializeCharacterSheetAuthority({
    name: 'Sister',
    biometric_description_en: '',
    base_styling_core_en: '',
    characterSheetCreativeDrafts: drafts,
  }, { detailTier: 'A' })
  assert.equal(materialized.legacyFields.biometric_description_en, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
})

test('creative drafts are excluded from buildSheetPrompt production path', () => {
  const draftText = 'A sleeveless midi dress with a soft silhouette.'
  const drafts = mergeCharacterSheetCreativeDrafts(
    null,
    {
      ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_ella', name: 'Ella' }, { sourceScriptHash: 'script_a' }),
      styling: {
        candidates: [
          normalizeCreativeDraftCandidate({
            slot: 'styling',
            sourceKind: 'pass_synthesis',
            sourcePass: 'pass_2_character_synthesis',
            value: { detailText: draftText },
          }),
        ],
        primaryReviewCandidateId: '',
      },
    },
    { sourceScriptHash: 'script_a' }
  )
  const character = {
    name: 'Ella',
    biometric_description_en: '',
    base_styling_core_en: '',
    styling_description_en: '',
    sheet_base_styling_en: '',
    sheet_styling_summary_en: '',
    characterSheetCreativeDrafts: drafts,
  }
  const prompt = buildSheetPrompt(character, ['neutral'], 'custom', '', [])
  assert.doesNotMatch(prompt, /sleeveless midi dress with a soft silhouette/i)
})

test('sleeveless dress is retained as weak creative draft and does not become approved styling', () => {
  const pipelineState = {
    passOutputs: {
      pass_1a_character_evidence: {
        Ella: {
          payload: {
            characters: [{
              name: 'Ella',
              recurringDefaultCandidates: [{
                candidate_id: 'sleeveless_dress_001',
                description_en: 'sleeveless dress',
                evidenceBlockIds: [3],
              }],
              removableLayerCandidates: [],
              activationStateCandidates: [],
            }],
          },
        },
      },
    },
  }
  const drafts = collectCreativeDraftCandidates({ name: 'Ella' }, {
    pipelineState,
    characterName: 'Ella',
    characterId: 'char_ella',
    runId: 'run_a',
    sourceScriptHash: 'script_a',
    detailTier: 'A',
  })
  const stylingTexts = (drafts?.styling?.candidates || []).map((candidate) => candidate?.value?.detailText || '')
  assert.ok(stylingTexts.some((value) => /sleeveless dress/i.test(value)))
  assert.ok((drafts?.styling?.candidates || []).some((candidate) => candidate?.strength === 'weak'))
  const materialized = materializeCharacterSheetAuthority({
    name: 'Ella',
    base_styling_core_en: '',
    styling_description_en: '',
    characterSheetCreativeDrafts: drafts,
  }, { detailTier: 'A' })
  assert.equal(materialized.display.styling, '')
  assert.equal(materialized.stylingDecision.lifecycle, 'needs_review')
})

function buildShortSourceDraftCharacter({
  name = 'Ari',
  description = 'Ari wears a red rain jacket over a navy school uniform.',
  blockId = 1,
  sourceEvidenceKind = 'short_script_explicit_visual_block',
  ownerStatus = 'review_only',
  detailTier = 'A',
} = {}) {
  const pipelineState = {
    passOutputs: {
      pass_1a_character_evidence: {
        [name.toLowerCase()]: {
          payload: {
            characters: [{
              name,
              recurringDefaultCandidates: [],
              removableLayerCandidates: [{
                layer_id: `${name.toLowerCase()}_source_visual_block_1`,
                description_en: description,
                category: 'source_visual_context',
                ownerStatus,
                evidenceBlockIds: Number.isInteger(blockId) ? [blockId] : [],
                sceneIds: ['scene_1'],
                sourceEvidenceKind,
              }],
            }],
          },
        },
      },
    },
  }
  const drafts = collectCreativeDraftCandidates({ name }, {
    pipelineState,
    characterName: name,
    characterId: `char_${name.toLowerCase()}`,
    runId: `run_${name.toLowerCase()}`,
    sourceScriptHash: 'short_source_script',
    detailTier,
  })
  return {
    name,
    id: `char_${name.toLowerCase()}`,
    biometric_description_en: '',
    base_styling_core_en: '',
    styling_description_en: '',
    characterSheetPrincipleState: { detailTier },
    characterSheetCreativeDrafts: drafts,
  }
}

test('short-source floor evidence is preserved in review-only read path without authority promotion', () => {
  const character = buildShortSourceDraftCharacter({
    name: 'Ari',
    description: 'Ari wears a red rain jacket over a navy school uniform.',
  })
  const sourceReview = getSourceBackedReviewDisplayCandidate(character, 'styling')
  assert.equal(sourceReview.hasCandidate, true)
  assert.match(sourceReview.reviewSummary, /Source-backed review cue/i)
  assert.match(sourceReview.reviewSummary, /red rain jacket|navy school uniform/i)

  const updated = applyMaterializedCharacterSheetAuthorityStateful(character, { detailTier: 'A' })
  assert.match(updated.characterSheetAuthorityV2?.diagnostics?.reviewDisplay?.styling || '', /red rain jacket|navy school uniform/i)
  assert.match(updated.characterSheetAuthorityV2?.diagnostics?.candidateDisplay?.styling || '', /Source-backed review cue/i)
  assert.equal(updated.characterSheetVariantProjection?.selectedValue || '', '')
  assert.equal(updated.characterSheetAuthorityV2?.styling?.selectedValue || '', '')
  assert.equal(updated.characterSheetAuthorityV2?.approvedPrompt?.styling || '', '')
  assert.equal(updated.base_styling_core_en || '', '')
  assert.equal(updated.styling_description_en || '', '')
  assert.equal(updated.characterSheetAuthorityV2?.diagnostics?.sourceBackedReviewDisplay?.styling?.authorityLevel, 'review_only')
})

test('two-person short-source evidence preserves separate review-only read paths', () => {
  const pipelineState = {
    passOutputs: {
      pass_1a_character_evidence: {
        mina: {
          payload: {
            characters: [{
              name: 'Mina',
              removableLayerCandidates: [{
                layer_id: 'mina_short_source_visual_1',
                description_en: 'Mina wears a saffron rain shell over a plain black dress.',
                category: 'source_visual_context',
                ownerStatus: 'review_only',
                evidenceBlockIds: [11],
                sceneIds: ['scene_1'],
                sourceEvidenceKind: 'short_script_explicit_visual_block',
              }],
            }],
          },
        },
        theo: {
          payload: {
            characters: [{
              name: 'Theo',
              removableLayerCandidates: [{
                layer_id: 'theo_short_source_visual_1',
                description_en: 'Theo wears a slate work jacket over a faded utility shirt.',
                category: 'source_visual_context',
                ownerStatus: 'review_only',
                evidenceBlockIds: [12],
                sceneIds: ['scene_1'],
                sourceEvidenceKind: 'short_script_explicit_visual_block',
              }],
            }],
          },
        },
      },
    },
  }
  const buildCharacter = (name) => {
    const drafts = collectCreativeDraftCandidates({ name }, {
      pipelineState,
      characterName: name,
      characterId: `char_${name.toLowerCase()}`,
      runId: 'run_two_person_short_source',
      sourceScriptHash: 'two_person_short_source_script',
      detailTier: 'A',
    })
    return applyMaterializedCharacterSheetAuthorityStateful({
      name,
      id: `char_${name.toLowerCase()}`,
      biometric_description_en: '',
      base_styling_core_en: '',
      styling_description_en: '',
      characterSheetPrincipleState: { detailTier: 'A' },
      characterSheetCreativeDrafts: drafts,
    }, { detailTier: 'A' })
  }

  const mina = buildCharacter('Mina')
  const theo = buildCharacter('Theo')
  const minaReview = mina.characterSheetAuthorityV2?.diagnostics?.reviewDisplay?.styling || ''
  const theoReview = theo.characterSheetAuthorityV2?.diagnostics?.reviewDisplay?.styling || ''
  assert.match(minaReview, /saffron rain shell|plain black dress/i)
  assert.doesNotMatch(minaReview, /slate work jacket|faded utility shirt/i)
  assert.match(theoReview, /slate work jacket|faded utility shirt/i)
  assert.doesNotMatch(theoReview, /saffron rain shell|plain black dress/i)
  assert.equal(mina.base_styling_core_en || '', '')
  assert.equal(theo.base_styling_core_en || '', '')
  assert.equal(mina.characterSheetAuthorityV2?.approvedPrompt?.styling || '', '')
  assert.equal(theo.characterSheetAuthorityV2?.approvedPrompt?.styling || '', '')
})

test('short-source carried prop plus wardrobe clause stays review-only and off render prompt inputs', () => {
  const character = applyMaterializedCharacterSheetAuthorityStateful(buildShortSourceDraftCharacter({
    name: 'Nora',
    description: 'Nora wears a blue field coat and carries a sealed metal case in both hands.',
  }), { detailTier: 'A' })
  assert.match(character.characterSheetAuthorityV2?.diagnostics?.reviewDisplay?.styling || '', /blue field coat/i)
  assert.match(character.characterSheetAuthorityV2?.diagnostics?.reviewDisplay?.styling || '', /sealed metal case/i)
  assert.equal(character.characterSheetAuthorityV2?.approvedPrompt?.styling || '', '')
  assert.equal(character.characterSheetAuthorityV2?.legacyFields?.base_styling_core_en || '', '')

  const prompt = getResolvedCharacterPromptDescription(character, { id: 'scene_1', render_state: { characters: {} } })
  assert.doesNotMatch(prompt, /blue field coat|sealed metal case/i)
})

test('source-thin short script does not fabricate review display material', () => {
  const character = applyMaterializedCharacterSheetAuthorityStateful(buildShortSourceDraftCharacter({
    name: 'Lio',
    description: 'Lio enters.',
    blockId: null,
    sourceEvidenceKind: '',
  }), { detailTier: 'A' })
  assert.equal(character.characterSheetAuthorityV2?.diagnostics?.reviewDisplay?.styling || '', '')
  assert.equal(character.characterSheetAuthorityV2?.diagnostics?.candidateDisplay?.styling || '', '')
  assert.equal(character.base_styling_core_en || '', '')
})

test('Korean short-source visual evidence is preserved by provenance metadata, not noun allowlists', () => {
  const character = applyMaterializedCharacterSheetAuthorityStateful(buildShortSourceDraftCharacter({
    name: 'Jin',
    description: '진은 비에 젖은 긴 외투를 입고 좁은 계단참에 선다.',
  }), { detailTier: 'A' })
  assert.match(character.characterSheetAuthorityV2?.diagnostics?.reviewDisplay?.styling || '', /진은 비에 젖은 긴 외투/)
  assert.equal(character.characterSheetAuthorityV2?.approvedPrompt?.styling || '', '')
  assert.equal(character.base_styling_core_en || '', '')
})

test('pass_2r recovery candidates remain creative drafts and never become biometric facts', () => {
  const pipelineState = {
    passOutputs: {
      pass_2r_biometric_recovery: {
        'Sister:biometric_recovery:faceStructureHintEn': {
          itemKey: 'Sister:biometric_recovery:faceStructureHintEn',
          payload: {
            faceStructureHintEn: 'round face',
            eyeConstructionHintEn: 'almond-shaped eyes with defined lids',
            browHintEn: 'fuller, gently arched brows',
            noseMouthHintEn: 'straight nose with a slightly wider mouth',
          },
        },
      },
    },
  }
  const drafts = collectCreativeDraftCandidates({ name: 'Sister' }, {
    pipelineState,
    characterName: 'Sister',
    sourceScriptHash: 'script_a',
    runId: 'run_a',
  })
  assert.ok((drafts?.biometric?.candidates || []).some((candidate) => candidate?.candidateKind === 'enrichment_only_candidate'))
  const materialized = materializeCharacterSheetAuthority({
    name: 'Sister',
    biometric_description_en: '',
    characterSheetCreativeDrafts: drafts,
  }, { detailTier: 'A' })
  assert.equal(materialized.display.biometric, '')
  assert.equal(materialized.biometricDecision.lifecycle, 'needs_review')
})

test('relation hint candidate is labeled non_factual_context', () => {
  const candidate = normalizeCreativeDraftCandidate({
    slot: 'biometric',
    candidateKind: 'concept_draft',
    sourceKind: 'context_hint',
    sourcePass: 'pass_1a_character_evidence',
    value: { detailText: 'older sister with calm eyes' },
    basedOn: {
      contextHintKeys: ['narrative_role_hint:older_sister'],
    },
  })
  assert.equal(candidate.authorityLevel, 'non_canonical')
  assert.ok((candidate.evidenceLabels || []).includes('non_factual_context'))
  assert.ok((candidate.evidenceLabels || []).includes('relation_hint_used'))
  assert.ok((candidate.prohibitedUsage || []).includes('age_classification'))
  assert.ok((candidate.prohibitedUsage || []).includes('authority_seed'))
})

test('relation hint candidate does not create age or maturity selectedValue', () => {
  const drafts = mergeCharacterSheetCreativeDrafts(
    null,
    {
      ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_sister', name: 'Sister' }, { sourceScriptHash: 'script_a' }),
      biometric: {
        candidates: [
          normalizeCreativeDraftCandidate({
            slot: 'biometric',
            sourceKind: 'context_hint',
            sourcePass: 'pass_1a_character_evidence',
            value: { detailText: 'older sister' },
            basedOn: { contextHintKeys: ['narrative_role_hint:older_sister'] },
          }),
        ],
        primaryReviewCandidateId: '',
      },
    },
    { sourceScriptHash: 'script_a', detailTier: 'A' }
  )
  const materialized = materializeCharacterSheetAuthority({
    name: 'Sister',
    biometric_description_en: '',
    characterSheetCreativeDrafts: drafts,
  }, { detailTier: 'A' })
  assert.equal(materialized.biometricDecision.selectedValue, '')
  assert.notEqual(materialized.biometricDecision.lifecycle, 'approved')
  assert.equal(materialized.display.biometric, '')
})

test('normalized creative draft authorityLevel stays within allowed catalog', () => {
  const normalized = normalizeCreativeDraftCandidate({
    slot: 'styling',
    authorityLevel: 'non_factual_context',
    sourceKind: 'context_hint',
    sourcePass: 'pass_1a_character_evidence',
    value: { detailText: 'older sister in a calm dress silhouette' },
    basedOn: { contextHintKeys: ['narrative_role_hint:older_sister'] },
  })
  assert.ok(['non_canonical', 'promoted_snapshot'].includes(normalized.authorityLevel))
  assert.equal(normalized.authorityLevel, 'non_canonical')
  assert.ok((normalized.evidenceLabels || []).includes('non_factual_context'))
})

test('appearance boundary strips carried prop bleed and blocks official styling approval', () => {
  const contaminated = 'soft wavy hair, cream A-line dress, muted rose palette, holding a letter'
  const analysis = analyzeAppearanceBoundaryText(contaminated, { destination: 'authority' })
  const sanitized = sanitizeAuthorityStylingText(contaminated, { destination: 'authority' })

  const carriedPropPhrases = ['held letter', 'pocketed object', 'handed bag']
  carriedPropPhrases.forEach((phrase) => {
    const phraseAnalysis = analyzeAppearanceBoundaryText(`soft wavy hair, cream A-line dress, muted rose palette, ${phrase}`, {
      destination: 'authority',
    })
    assert.ok(phraseAnalysis.issues.some((issue) => issue.code === 'carried_prop_bleed'))
  })
  assert.ok(analysis.hasBlockAuthority)
  assert.ok(analysis.issues.some((issue) => issue.code === 'carried_prop_bleed'))
  assert.match(sanitized, /soft wavy hair/i)
  assert.match(sanitized, /cream A-line dress/i)
  assert.doesNotMatch(sanitized, /letter/i)

  const materialized = materializeCharacterSheetAuthority({
    name: 'Ella',
    base_styling_core_en: contaminated,
    styling_description_en: contaminated,
  }, { detailTier: 'A' })

  assert.notEqual(materialized.stylingDecision.lifecycle, 'approved')
  assert.equal(materialized.stylingDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
  assert.ok((materialized.stylingDecision.boundaryIssueCodes || []).includes('carried_prop_bleed'))
})

test('appearance boundary blocks scene wardrobe actions from stable official styling', () => {
  const contaminated = 'soft wavy hair, tailored navy dress silhouette, muted blue palette, puts on cardigan'
  const wardrobeActionPhrases = ['puts on cardigan', 'takes off coat', 'continues wearing scarf']
  wardrobeActionPhrases.forEach((phrase) => {
    const phraseAnalysis = analyzeAppearanceBoundaryText(`soft wavy hair, tailored navy dress silhouette, muted blue palette, ${phrase}`, {
      destination: 'authority',
    })
    assert.ok(phraseAnalysis.issues.some((issue) => issue.code === 'scene_action_bleed'))
  })
  const materialized = materializeCharacterSheetAuthority({
    name: 'Ella',
    base_styling_core_en: contaminated,
    styling_description_en: contaminated,
  }, { detailTier: 'A' })

  assert.notEqual(materialized.stylingDecision.lifecycle, 'approved')
  assert.equal(materialized.stylingDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
  assert.ok((materialized.stylingDecision.boundaryIssueCodes || []).includes('scene_action_bleed'))
})

test('creative styling draft with boundary bleed is retained with review-only warnings', () => {
  const candidate = normalizeCreativeDraftCandidate({
    slot: 'styling',
    candidateKind: 'design_default_candidate',
    sourceKind: 'creative_generation',
    sourcePass: CREATIVE_STYLING_LANE_PASS_ID,
    value: {
      detailText: 'soft wavy hair, cream A-line dress, muted rose palette, holding a letter',
    },
    evidenceLabels: ['review_only'],
    approvalBlockers: ['review_required'],
  })

  assert.equal(candidate.authorityLevel, 'non_canonical')
  assert.ok((candidate.approvalBlockers || []).includes('boundary_review_required'))
  assert.ok((candidate.approvalBlockers || []).includes('carried_prop_in_styling'))
  assert.ok((candidate.evidenceLabels || []).includes('carried_prop_in_styling'))
  assert.match(candidate.views.warningText, /Boundary review required/i)

  const drafts = mergeCharacterSheetCreativeDrafts(
    null,
    {
      ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_ella', name: 'Ella' }, { sourceScriptHash: 'script_a' }),
      styling: {
        candidates: [candidate],
        primaryReviewCandidateId: '',
      },
    },
    { sourceScriptHash: 'script_a', detailTier: 'A' }
  )
  const materialized = materializeCharacterSheetAuthority({
    name: 'Ella',
    characterSheetCreativeDrafts: drafts,
  }, { detailTier: 'A' })

  assert.equal((drafts.styling.candidates || []).length, 1)
  assert.equal(materialized.stylingDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
})

test('creative draft warning text dedupes repeated review warning phrases', () => {
  const candidate = normalizeCreativeDraftCandidate({
    slot: 'styling',
    candidateKind: 'design_default_candidate',
    value: {
      detailText: 'holding a letter while wearing a simple dress',
    },
    views: {
      warningText: 'Boundary review required for review-only candidate. Boundary review required for review-only candidate.',
    },
    approvalBlockers: ['review_required'],
  })
  const repeatedCandidateWarnings = candidate.views.warningText.match(/Boundary review required for review-only candidate/g) || []

  assert.equal(repeatedCandidateWarnings.length, 1)
  assert.equal(candidate.authorityLevel, 'non_canonical')
})

test('creative styling lane output keeps boundary diagnostics without deleting candidate', () => {
  const candidates = generateCreativeStylingDraftCandidates({
    generatedOutput: {
      candidates: [{
        detailText: 'helmet-like sensor crest, armored utility silhouette, teal signal palette, handed the bag',
        reviewSummary: 'helmet-like sensor crest, armored utility silhouette, teal signal palette, handed the bag',
        candidateKind: 'design_default_candidate',
      }],
    },
    sourceModel: 'test-model',
    sourceRunId: 'run_boundary',
    promptVersion: 'v3',
  })

  assert.equal(candidates.length, 1)
  assert.equal(candidates[0].authorityLevel, 'non_canonical')
  assert.ok((candidates[0].approvalBlockers || []).includes('boundary_review_required'))
  assert.ok((candidates[0].approvalBlockers || []).includes('carried_prop_in_styling'))
  assert.match(candidates[0].views.warningText, /Not official authority/i)
  assert.match(candidates[0].views.warningText, /Boundary review required/i)
})

test('equipment-heavy creative styling heuristic remains review-only instead of hard failing', () => {
  const candidate = normalizeCreativeDraftCandidate({
    slot: 'styling',
    candidateKind: 'design_default_candidate',
    sourceKind: 'creative_generation',
    sourcePass: CREATIVE_STYLING_LANE_PASS_ID,
    value: {
      detailText: 'helmet-like sensor crest, structured armored utility silhouette, teal signal palette, uniform trim',
    },
    evidenceLabels: ['review_only'],
  })
  const drafts = mergeCharacterSheetCreativeDrafts(
    null,
    {
      ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_mech', name: 'Mech' }, { sourceScriptHash: 'script_a' }),
      styling: {
        candidates: [candidate],
        primaryReviewCandidateId: '',
      },
    },
    { sourceScriptHash: 'script_a', detailTier: 'A' }
  )
  const view = getCreativeDraftPrimaryReviewCandidate({
    id: 'char_mech',
    name: 'Mech',
    characterSheetCreativeDrafts: drafts,
  }, 'styling')

  assert.equal(view.hasCreativeDraft, true)
  assert.equal(view.hasUsefulPrimaryCandidate, true)
  assert.equal(view.primaryReviewCandidateId, candidate.candidateId)
})

test('selectedSource user_approved_ai_draft is treated as leak', () => {
  const character = {
    name: 'Ella',
    characterSheetBiometricProjection: {
      selectedSource: 'user_approved_ai_draft',
      selectedValue: 'oval face',
    },
    characterSheetCreativeDrafts: createEmptyCharacterSheetCreativeDrafts({ id: 'char_ella', name: 'Ella' }, { sourceScriptHash: 'script_a' }),
  }
  assert.equal(hasCreativeDraftAuthorityLeak(character), true)
})

test('creative draft merge dedupes repeated candidates and caps growth', () => {
  const nextDrafts = createEmptyCharacterSheetCreativeDrafts({ id: 'char_ella', name: 'Ella' }, { sourceScriptHash: 'script_a' })
  nextDrafts.styling.candidates = new Array(24).fill(null).map((_, index) => normalizeCreativeDraftCandidate({
    slot: 'styling',
    candidateId: `dup_${index}`,
    sourceKind: 'pass_synthesis',
    sourcePass: 'pass_2_character_synthesis',
    value: { detailText: 'sleeveless dress' },
  }))
  const merged = mergeCharacterSheetCreativeDrafts(null, nextDrafts, {
    sourceScriptHash: 'script_a',
    detailTier: 'A',
  })
  assert.ok((merged.styling.candidates || []).length <= 30)
  const active = (merged.styling.candidates || []).filter((candidate) => candidate.candidateStatus !== 'retired')
  assert.ok(active.length <= 10)
})

test('render-only override does not mutate selectedValue legacy fields or creative drafts', () => {
  const creativeDrafts = mergeCharacterSheetCreativeDrafts(
    null,
    {
      ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_ella', name: 'Ella' }, { sourceScriptHash: 'script_a' }),
      styling: {
        candidates: [
          normalizeCreativeDraftCandidate({
            slot: 'styling',
            sourceKind: 'pass_synthesis',
            sourcePass: 'pass_2_character_synthesis',
            value: { detailText: 'A sleeveless midi dress with a soft silhouette.' },
          }),
        ],
        primaryReviewCandidateId: '',
      },
    },
    { sourceScriptHash: 'script_a' }
  )
  const character = {
    id: 'char_ella',
    name: 'Ella',
    biometric_description_en: '',
    base_styling_core_en: '',
    sheet_base_styling_en: '',
    characterSheetVariantProjection: {
      selectedSource: 'detected_state',
      selectedValue: '',
      lifecycle: 'needs_review',
    },
    characterSheetCreativeDrafts: creativeDrafts,
    variants: [{ variant_id: 'ella_cardigan', description_en: 'Ella with cardigan' }],
  }
  const project = createProject({
    characters: [character],
    scenes: [
      createScene({
        id: 'scene_1',
        characters: ['Ella'],
        manualOverrides: {
          characters: {
            Ella: {
              activeVariantId: 'ella_cardigan',
            },
          },
        },
      }),
    ],
  })
  const recomputed = recomputeProjectRenderStates(project)
  assert.equal(recomputed.characters[0].characterSheetVariantProjection.selectedValue, '')
  assert.equal(recomputed.characters[0].base_styling_core_en, '')
  assert.deepEqual(recomputed.characters[0].characterSheetCreativeDrafts, creativeDrafts)
})

test('sourceScriptHash mismatch retires non-promoted creative drafts', () => {
  const previous = mergeCharacterSheetCreativeDrafts(
    null,
    {
      ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_ella', name: 'Ella' }, { sourceScriptHash: 'script_old' }),
      styling: {
        candidates: [
          normalizeCreativeDraftCandidate({
            slot: 'styling',
            candidateStatus: 'review_only',
            eligibleForApproval: true,
            sourceKind: 'pass_synthesis',
            sourcePass: 'pass_2_character_synthesis',
            value: { detailText: 'A sleeveless midi dress with a soft silhouette.' },
          }),
        ],
        primaryReviewCandidateId: '',
      },
    },
    { sourceScriptHash: 'script_old' }
  )
  const merged = mergeCharacterSheetCreativeDrafts(previous, null, {
    sourceScriptHash: 'script_new',
  })
  const candidate = merged.styling.candidates[0]
  assert.equal(candidate.eligibleForApproval, false)
  assert.equal(candidate.retiredReason, 'source_script_changed')
})

test('creative draft read helper resolves slot primary review candidate only', () => {
  const primary = normalizeCreativeDraftCandidate({
    slot: 'styling',
    candidateId: 'styling_primary_candidate',
    candidateStatus: 'review_only',
    authorityLevel: 'non_canonical',
    sourceKind: 'pass_synthesis',
    sourcePass: 'pass_2_character_synthesis',
    approvalBlockers: ['review_required'],
    value: { detailText: 'A sleeveless midi dress with a soft silhouette.' },
    views: { reviewSummary: 'A sleeveless midi dress with a soft silhouette.', uiBadge: 'AI draft' },
  })
  const drafts = mergeCharacterSheetCreativeDrafts(
    null,
    {
      ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_ella', name: 'Ella' }, { sourceScriptHash: 'script_a' }),
      styling: {
        candidates: [
          normalizeCreativeDraftCandidate({
            slot: 'styling',
            sourceKind: 'pass_evidence',
            sourcePass: 'pass_1a_character_evidence',
            value: { detailText: 'sleeveless dress' },
          }),
          primary,
        ],
        primaryReviewCandidateId: primary.candidateId,
      },
    },
    { sourceScriptHash: 'script_a' }
  )
  const view = getCreativeDraftPrimaryReviewCandidate({
    id: 'char_ella',
    name: 'Ella',
    characterSheetCreativeDrafts: drafts,
  }, 'styling')
  assert.equal(view.hasCreativeDraft, true)
  assert.equal(view.hasUsefulPrimaryCandidate, true)
  assert.equal(view.usefulCandidateCount, 2)
  assert.equal(view.primaryReviewCandidateId, 'styling_primary_candidate')
  assert.equal(view.reviewSummary, 'A sleeveless midi dress with a soft silhouette.')
  assert.equal(view.sourcePass, 'pass_2_character_synthesis')
  assert.equal(view.authorityLevel, 'non_canonical')
  assert.ok(Array.isArray(view.approvalBlockers))
  assert.ok(view.approvalBlockers.includes('review_required'))
})

test('stale biometric creative draft display neutralizes gendered scaffold pronouns', () => {
  const staleCandidate = normalizeCreativeDraftCandidate({
    slot: 'biometric',
    candidateId: 'stale_biometric_candidate',
    candidateStatus: 'review_only',
    authorityLevel: 'non_canonical',
    sourceKind: 'pass_2r_recovery',
    sourcePass: 'pass_2r_biometric_recovery',
    approvalBlockers: ['enrichment_only_not_authority'],
    value: {
      detailText: 'Her facial construction reads as broad facial planes. Her supporting biometric anchors include compact proportions.',
    },
    views: {
      reviewSummary: 'Her facial construction reads as broad facial planes.',
      uiBadge: 'AI draft',
    },
  })
  const drafts = mergeCharacterSheetCreativeDrafts(
    null,
    {
      ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_david', name: 'David' }, { sourceScriptHash: 'script_a' }),
      biometric: {
        candidates: [staleCandidate],
        primaryReviewCandidateId: staleCandidate.candidateId,
      },
    },
    { sourceScriptHash: 'script_a' }
  )
  const view = getCreativeDraftPrimaryReviewCandidate({
    id: 'char_david',
    name: 'David',
    characterSheetCreativeDrafts: drafts,
  }, 'biometric')
  const normalizedCandidate = drafts.biometric.candidates[0]
  assert.equal(view.hasCreativeDraft, true)
  assert.doesNotMatch(normalizedCandidate.value.detailText, /\bHer facial\b|\bHis facial\b/)
  assert.doesNotMatch(normalizedCandidate.views.reviewSummary, /\bHer facial\b|\bHis facial\b/)
  assert.match(normalizedCandidate.views.reviewSummary, /The character's facial construction/)
  assert.equal(staleCandidate.authorityLevel, 'non_canonical')
  assert.ok(staleCandidate.prohibitedUsage.includes('production_prompt'))
})

test('creative draft read helper returns empty slot snapshot when candidate is missing', () => {
  const view = getCreativeDraftPrimaryReviewCandidate({
    id: 'char_sister',
    name: 'Sister',
    characterSheetCreativeDrafts: createEmptyCharacterSheetCreativeDrafts(
      { id: 'char_sister', name: 'Sister' },
      { sourceScriptHash: 'script_a' }
    ),
  }, 'biometric')
  assert.equal(view.hasCreativeDraft, false)
  assert.equal(view.hasUsefulPrimaryCandidate, false)
  assert.equal(view.usefulCandidateCount, 0)
  assert.equal(view.primaryReviewCandidateId, '')
  assert.equal(view.reviewSummary, '')
  assert.equal(view.sourcePass, '')
})

test('placeholder-only styling draft is never selected as primary useful candidate', () => {
  const drafts = mergeCharacterSheetCreativeDrafts(
    null,
    {
      ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_sister', name: 'Sister' }, { sourceScriptHash: 'script_a' }),
      styling: {
        candidates: [
          normalizeCreativeDraftCandidate({
            slot: 'styling',
            sourceKind: 'pass_synthesis',
            sourcePass: 'pass_2_character_synthesis',
            value: { detailText: 'Styling unobserved.' },
          }),
        ],
        primaryReviewCandidateId: '',
      },
    },
    { sourceScriptHash: 'script_a' }
  )
  const view = getCreativeDraftPrimaryReviewCandidate({
    id: 'char_sister',
    name: 'Sister',
    characterSheetCreativeDrafts: drafts,
  }, 'styling')
  assert.equal(view.hasCreativeDraft, true)
  assert.equal(view.hasUsefulPrimaryCandidate, false)
  assert.equal(view.usefulCandidateCount, 0)
  assert.equal(view.primaryReviewCandidateId, '')
  assert.equal(view.reviewSummary, '')
})

test('creative draft diagnostics tracks usefulCandidateCount and useful primary flags', () => {
  const useful = normalizeCreativeDraftCandidate({
    slot: 'styling',
    sourceKind: 'pass_synthesis',
    sourcePass: 'pass_2_character_synthesis',
    value: { detailText: 'A sleeveless midi dress with a soft silhouette.' },
  })
  const placeholder = normalizeCreativeDraftCandidate({
    slot: 'styling',
    sourceKind: 'pass_synthesis',
    sourcePass: 'pass_2_character_synthesis',
    value: { detailText: 'Styling unobserved.' },
  })
  const drafts = mergeCharacterSheetCreativeDrafts(
    null,
    {
      ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_ella', name: 'Ella' }, { sourceScriptHash: 'script_a' }),
      styling: {
        candidates: [placeholder, useful],
        primaryReviewCandidateId: '',
      },
    },
    { sourceScriptHash: 'script_a' }
  )
  assert.equal(drafts?.diagnostics?.candidateCount, 2)
  assert.equal(drafts?.diagnostics?.usefulCandidateCount, 1)
  assert.equal(drafts?.diagnostics?.usefulCandidateCountBySlot?.styling, 1)
  assert.equal(drafts?.diagnostics?.primaryReviewCandidateIdBySlot?.styling, drafts?.styling?.primaryReviewCandidateId || '')
  assert.equal(drafts?.diagnostics?.hasUsefulPrimaryCandidateBySlot?.styling, true)
})

test('creative draft diagnostics can emit simple same-face or same-style warnings', () => {
  const left = {
    id: 'char_a',
    name: 'Alpha',
    characterSheetCreativeDrafts: mergeCharacterSheetCreativeDrafts(
      null,
      {
        ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_a', name: 'Alpha' }, { sourceScriptHash: 'script_a' }),
        biometric: {
          candidates: [
            normalizeCreativeDraftCandidate({
              slot: 'biometric',
              sourceKind: 'pass_synthesis',
              sourcePass: 'pass_2_character_synthesis',
              value: { detailText: 'oval face, almond eye shape, compact proportions' },
            }),
          ],
          primaryReviewCandidateId: '',
        },
        styling: {
          candidates: [
            normalizeCreativeDraftCandidate({
              slot: 'styling',
              sourceKind: 'pass_synthesis',
              sourcePass: 'pass_2_character_synthesis',
              value: { detailText: 'soft tailored silhouette with cream palette notes' },
            }),
          ],
          primaryReviewCandidateId: '',
        },
      },
      { sourceScriptHash: 'script_a' }
    ),
  }
  const right = {
    id: 'char_b',
    name: 'Beta',
    characterSheetCreativeDrafts: mergeCharacterSheetCreativeDrafts(
      null,
      {
        ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_b', name: 'Beta' }, { sourceScriptHash: 'script_a' }),
        biometric: {
          candidates: [
            normalizeCreativeDraftCandidate({
              slot: 'biometric',
              sourceKind: 'pass_synthesis',
              sourcePass: 'pass_2_character_synthesis',
              value: { detailText: 'oval face, almond eye shape, compact proportions' },
            }),
          ],
          primaryReviewCandidateId: '',
        },
        styling: {
          candidates: [
            normalizeCreativeDraftCandidate({
              slot: 'styling',
              sourceKind: 'pass_synthesis',
              sourcePass: 'pass_2_character_synthesis',
              value: { detailText: 'soft tailored silhouette with cream palette notes' },
            }),
          ],
          primaryReviewCandidateId: '',
        },
      },
      { sourceScriptHash: 'script_a' }
    ),
  }
  const warnings = buildCreativeDraftContrastWarnings([left, right], { detailTier: 'A' })
  assert.ok(warnings.length >= 1)
  assert.ok(warnings.some((warning) => warning.type === 'same_face_risk' || warning.type === 'same_style_risk'))
})

test('cast contrast diagnostics warns on matching biometric structured slots', () => {
  const makeCharacter = (id, name) => ({
    id,
    name,
    characterSheetCreativeDrafts: mergeCharacterSheetCreativeDrafts(
      null,
      {
        ...createEmptyCharacterSheetCreativeDrafts({ id, name }, { sourceScriptHash: 'script_cast' }),
        biometric: {
          candidates: [
            normalizeCreativeDraftCandidate({
              slot: 'biometric',
              sourceKind: 'pass_synthesis',
              sourcePass: 'pass_2_character_synthesis',
              value: {
                detailText: 'Face/body structured draft for review.',
                biometricSlots: {
                  faceShape: 'oval face with smooth jaw planes',
                  eyeShapeAndSpacing: 'almond eyes with balanced spacing',
                  bodyProportion: 'compact head-to-body proportions',
                },
              },
            }),
          ],
          primaryReviewCandidateId: '',
        },
      },
      { sourceScriptHash: 'script_cast', detailTier: 'A' }
    ),
  })

  const diagnostics = buildStep3CastContrastDiagnostics([
    makeCharacter('char_one', 'One'),
    makeCharacter('char_two', 'Two'),
  ], { detailTier: 'A' })

  const warning = diagnostics.find((entry) => entry.type === 'same_face_risk')
  assert.ok(warning)
  assert.equal(warning.severity, 'warning')
  assert.equal(warning.comparedAxis, 'biometric')
  assert.ok(warning.sharedAxes.includes('face_shape_base'))
  assert.ok(warning.sharedAxes.includes('eye_construction_base'))
  assert.deepEqual(warning.characters, ['One', 'Two'])
  assert.equal(warning.blockedFromAuthority, true)
})

test('cast contrast diagnostics does not flag same-face when only palette is shared', () => {
  const makeCharacter = (id, name, bioSlots, stylingSlots) => ({
    id,
    name,
    characterSheetCreativeDrafts: mergeCharacterSheetCreativeDrafts(
      null,
      {
        ...createEmptyCharacterSheetCreativeDrafts({ id, name }, { sourceScriptHash: 'script_palette' }),
        biometric: {
          candidates: [
            normalizeCreativeDraftCandidate({
              slot: 'biometric',
              sourceKind: 'pass_synthesis',
              sourcePass: 'pass_2_character_synthesis',
              value: {
                detailText: 'Structured biometric draft for review.',
                biometricSlots: bioSlots,
              },
            }),
          ],
          primaryReviewCandidateId: '',
        },
        styling: {
          candidates: [
            normalizeCreativeDraftCandidate({
              slot: 'styling',
              sourceKind: 'pass_synthesis',
              sourcePass: 'pass_2_character_synthesis',
              value: {
                detailText: 'Structured styling draft for review.',
                stylingSlots,
              },
            }),
          ],
          primaryReviewCandidateId: '',
        },
      },
      { sourceScriptHash: 'script_palette', detailTier: 'A' }
    ),
  })

  const diagnostics = buildStep3CastContrastDiagnostics([
    makeCharacter(
      'char_left',
      'Left',
      {
        faceShape: 'angular face with high cheek planes',
        eyeShapeAndSpacing: 'hooded eyes with narrow spacing',
        bodyProportion: 'tall long-limbed proportion',
      },
      {
        hairAxis: 'cropped swept-back hair mass',
        garmentSilhouette: 'boxy short jacket over straight trousers',
        paletteFamily: 'neutral graphite palette',
      }
    ),
    makeCharacter(
      'char_right',
      'Right',
      {
        faceShape: 'round face with soft cheek volume',
        eyeShapeAndSpacing: 'wide-set round eyes',
        bodyProportion: 'broad grounded frame',
      },
      {
        hairAxis: 'long low braid silhouette',
        garmentSilhouette: 'long vertical tunic silhouette',
        paletteFamily: 'neutral graphite palette',
      }
    ),
  ], { detailTier: 'A' })

  assert.equal(diagnostics.some((entry) => entry.type === 'same_face_risk'), false)
  assert.equal(diagnostics.some((entry) => entry.type === 'same_style_stack_risk'), false)
})

test('cast contrast diagnostics flags repeated generic Creative Draft summaries as review-only', () => {
  const makeCharacter = (id, name) => ({
    id,
    name,
    characterSheetCreativeDrafts: mergeCharacterSheetCreativeDrafts(
      null,
      {
        ...createEmptyCharacterSheetCreativeDrafts({ id, name }, { sourceScriptHash: 'script_generic' }),
        styling: {
          candidates: [
            normalizeCreativeDraftCandidate({
              slot: 'styling',
              sourceKind: 'style_default',
              sourcePass: 'pass_2c_creative_styling_generation',
              value: {
                detailText: 'Shared style-default draft.',
                stylingSlots: {
                  hairAxis: 'simple contained hair shape',
                  garmentSilhouette: 'plain practical silhouette',
                  paletteFamily: 'neutral palette',
                },
              },
            }),
          ],
          primaryReviewCandidateId: '',
        },
      },
      { sourceScriptHash: 'script_generic', detailTier: 'A' }
    ),
  })

  const diagnostics = buildStep3CastContrastDiagnostics([
    makeCharacter('char_a', 'A'),
    makeCharacter('char_b', 'B'),
  ], { detailTier: 'A' })
  const warning = diagnostics.find((entry) => entry.type === 'shared_generic_creative_draft_risk')

  assert.ok(warning)
  assert.equal(warning.severity, 'warning')
  assert.equal(warning.comparedAxis, 'creativeDraft')
  assert.equal(warning.reviewStatus, 'diagnostic_only')
  assert.equal(warning.blockedFromAuthority, true)
})

test('cast contrast diagnostics are diagnostics-only and do not mutate authority or render state', () => {
  const character = {
    id: 'char_diag',
    name: 'Diagnostics Only',
    characterSheetBiometricProjection: {
      selectedSource: '',
      selectedValue: '',
      approvedPrompt: '',
    },
    characterSheetVariantProjection: {
      selectedSource: '',
      selectedValue: '',
      approvedPrompt: '',
    },
    biometric_description_en: '',
    base_styling_core_en: '',
    styling_description_en: '',
    variants: [],
    activeVariantId: '',
    manualOverrides: {},
    characterSheetCreativeDrafts: mergeCharacterSheetCreativeDrafts(
      null,
      {
        ...createEmptyCharacterSheetCreativeDrafts({ id: 'char_diag', name: 'Diagnostics Only' }, { sourceScriptHash: 'script_no_leak' }),
        biometric: {
          candidates: [
            normalizeCreativeDraftCandidate({
              slot: 'biometric',
              sourceKind: 'pass_synthesis',
              sourcePass: 'pass_2_character_synthesis',
              value: {
                detailText: 'Face/body structured draft for review.',
                biometricSlots: {
                  faceShape: 'oval face',
                  eyeShapeAndSpacing: 'almond eyes',
                  bodyProportion: 'compact body proportion',
                },
              },
            }),
          ],
          primaryReviewCandidateId: '',
        },
      },
      { sourceScriptHash: 'script_no_leak', detailTier: 'A' }
    ),
  }
  const before = JSON.parse(JSON.stringify(character))
  const peer = JSON.parse(JSON.stringify({
    ...character,
    id: 'char_peer',
    name: 'Peer',
  }))

  const diagnostics = buildStep3CastContrastDiagnostics([character, peer], { detailTier: 'A' })
  const prompt = buildSheetPrompt(character, ['neutral'], 'webtoon')

  assert.ok(diagnostics.some((entry) => entry.type === 'same_face_risk'))
  assert.deepEqual(character, before)
  assert.equal(character.characterSheetBiometricProjection.selectedValue, '')
  assert.equal(character.characterSheetVariantProjection.selectedValue, '')
  assert.equal(character.biometric_description_en, '')
  assert.equal(character.base_styling_core_en, '')
  assert.equal(character.styling_description_en, '')
  assert.deepEqual(character.variants, [])
  assert.equal(character.activeVariantId, '')
  assert.match(prompt, /\[BIOMETRIC IDENTITY\]:\s*$/m)
  assert.match(prompt, /\[BASE STYLING\]:\s*$/m)
})

test('creative styling generation context marks sparse styling slots as unknown', () => {
  const context = buildCreativeStylingGenerationContext(
    {
      id: 'char_sister',
      name: 'Sister',
      base_styling_core_en: '',
      styling_description_en: '',
      removable_layers: [],
      generated_variants: [],
    },
    {
      characterName: 'Sister',
      characterId: 'char_sister',
      detailTier: 'A',
      characterEvidence: {
        roleAliases: ['older sister'],
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
      },
      customStyleDescription: 'quiet contemporary memory story',
      backgrounds: [{ description: 'riverside memory' }],
      sourceScriptHash: 'script_a',
      sourceRunId: 'run_a',
      sourceModel: 'gemini-2.5-flash',
      promptVersion: 'v1',
    }
  )
  assert.equal(context.character.tier, 'A')
  assert.ok(Array.isArray(context.unknownStylingSlots))
  assert.ok(context.unknownStylingSlots.includes('hair_axis'))
  assert.ok(context.unknownStylingSlots.includes('garment_silhouette_axis'))
  assert.ok(context.unknownStylingSlots.includes('palette_family'))
  assert.ok(context.unknownStylingSlots.includes('invariant_design_notes'))
})

test('non-approved pass2 or legacy styling prose becomes hint-only and does not lock knownSlots', () => {
  const nonApprovedDraftText = 'A sleeveless midi dress with a soft silhouette.'
  const context = buildCreativeStylingGenerationContext(
    {
      id: 'char_ella',
      name: 'Ella',
      base_styling_core_en: nonApprovedDraftText,
      styling_description_en: nonApprovedDraftText,
      sheet_base_styling_en: nonApprovedDraftText,
      characterSheetVariantProjection: {
        selectedSource: 'projected',
        selectedValue: '',
        lifecycle: 'needs_review',
      },
    },
    {
      characterName: 'Ella',
      characterId: 'char_ella',
      detailTier: 'A',
      characterEvidence: {
        recurringDefaultCandidates: [],
        removableLayerCandidates: [],
      },
      sourceScriptHash: 'script_a',
      sourceRunId: 'run_a',
    }
  )
  assert.equal(context.knownSlots.garment_silhouette_axis, '')
  assert.ok(context.unknownStylingSlots.includes('garment_silhouette_axis'))
  assert.ok((context.lockedKnownFacts || []).every((entry) => entry !== nonApprovedDraftText))
  assert.ok((context.priorDraftHints || []).includes(nonApprovedDraftText))
})

test('creative styling context keeps removable layers out of locked base knownSlots and base hints', () => {
  const context = buildCreativeStylingGenerationContext(
    {
      id: 'char_theo',
      name: 'Theo',
      base_styling_core_en: 'Theo wears a faded mechanic uniform with a gray work coat.',
      styling_description_en: 'Theo wears a faded mechanic uniform with a gray work coat.',
      sheet_base_styling_en: 'faded mechanic uniform, gray work coat',
      sheet_styling_summary_en: 'Grounded: mechanic uniform, work coat. Primary removable layer: gray work coat.',
      removable_layers: [{
        layer_id: 'gray_work_coat',
        description_en: 'a gray work coat',
        category: 'outerwear',
      }],
      characterSheetVariantProjection: {
        selectedSource: 'projected',
        selectedValue: '',
        lifecycle: 'needs_review',
      },
    },
    {
      characterName: 'Theo',
      characterId: 'char_theo',
      detailTier: 'A',
      characterEvidence: {
        stable_silhouette_hint_en: 'mechanic uniform, work coat',
        recurringDefaultCandidates: [{ description_en: 'faded mechanic uniform' }],
        removableLayerCandidates: [{
          layer_id: 'gray_work_coat',
          description_en: 'a gray work coat',
          category: 'outerwear',
        }],
      },
      sourceScriptHash: 'script_a',
      sourceRunId: 'run_a',
    }
  )

  const baseHintText = [
    context.knownSlots.garment_silhouette_axis,
    ...(context.lockedKnownFacts || []),
    ...(context.draftHints || []),
    ...(context.priorDraftHints || []),
  ].join(' ')
  const removableContextText = [
    ...(context.contextHints || []),
    ...(context.candidateHints || []),
  ].join(' ')
  assert.match(baseHintText, /mechanic uniform/i)
  assert.doesNotMatch(baseHintText, /gray work coat|work coat/i)
  assert.match(removableContextText, /gray work coat/i)
  assert.equal(context.currentV2State.stylingSelectedValue, '')
})

test('stabilizer keeps carried weapons out of removable layers while preserving wearable armor diagnostics', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Armored Rival',
        roleAliases: ['warrior'],
        ownedIdentityBlockIds: [0],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          description_en: 'A very tall giant, approximately 3 meters in height, wearing a sturdy, simple tunic, bronze greaves',
          evidenceBlockIds: [0, 1],
          ownerStatus: 'owned',
        }],
        removableLayerCandidates: [
          {
            description_en: 'bronze javelin carried on back',
            category: 'weapon_accessory',
            evidenceBlockIds: [1],
            ownerStatus: 'owned',
          },
          {
            description_en: 'A bronze helmet.',
            category: 'armor',
            bodySlot: 'head',
            evidenceBlockIds: [1],
            ownerStatus: 'owned',
          },
          {
            description_en: 'bronze scale armor',
            category: 'armor',
            bodySlot: 'torso',
            evidenceBlockIds: [1],
            ownerStatus: 'owned',
          },
          {
            description_en: 'bronze greaves',
            category: 'armor',
            bodySlot: 'legs',
            evidenceBlockIds: [1],
            ownerStatus: 'owned',
          },
        ],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    scenes: [
      createScene({ id: 'scene_1', characters: ['Armored Rival'], start_block_index: 0, end_block_index: 1 }),
    ],
  })

  const character = result.characters[0]
  const removableText = character.removable_layers.map((layer) => layer.description_en).join(' ')
  const equipmentText = character.equipmentReviewCandidates.map((candidate) => candidate.label).join(' ')

  assert.doesNotMatch(removableText, /javelin|carried on back/i)
  assert.match(removableText, /bronze helmet/i)
  assert.match(removableText, /bronze scale armor/i)
  assert.match(removableText, /bronze greaves/i)
  assert.match(equipmentText, /bronze javelin carried on back/i)
  assert.equal(result.props?.length || 0, 0)
})

test('stabilizer strips body-scale and equipment bleed from default outfit but preserves clothing baseline', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Tall Warrior',
        roleAliases: ['warrior'],
        ownedIdentityBlockIds: [0],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          description_en: 'A very tall giant, approximately 3 meters in height, wearing a sturdy, simple tunic, bronze greaves',
          evidenceBlockIds: [0, 1],
          ownerStatus: 'owned',
        }],
        removableLayerCandidates: [{
          description_en: 'bronze greaves',
          category: 'armor',
          bodySlot: 'legs',
          evidenceBlockIds: [1],
          ownerStatus: 'owned',
        }],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    scenes: [
      createScene({ id: 'scene_1', characters: ['Tall Warrior'], start_block_index: 0, end_block_index: 1 }),
    ],
  })

  const outfit = result.characters[0].default_outfit_state_en
  assert.match(outfit, /tunic/i)
  assert.doesNotMatch(outfit, /very tall|3 meters|giant|greaves/i)
})

test('stabilizer removes dangling default outfit connector fragments', () => {
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [{
        name: 'Shepherd Lead',
        roleAliases: ['shepherd'],
        ownedIdentityBlockIds: [0],
        firstAppearanceBlockId: 0,
        recurringDefaultCandidates: [{
          description_en: 'A simple, light-colored tunic, often paired',
          evidenceBlockIds: [0, 1],
          ownerStatus: 'owned',
        }],
        removableLayerCandidates: [],
        activationStateCandidates: [],
      }],
      places: [],
      props: [],
    },
    scenes: [
      createScene({ id: 'scene_1', characters: ['Shepherd Lead'], start_block_index: 0, end_block_index: 1 }),
    ],
  })

  assert.equal(result.characters[0].default_outfit_state_en, 'A simple, light-colored tunic')
})

test('admission invariant diagnostics use admission evidence instead of short display samples', () => {
  const entries = [
    {
      label: '다윗',
      sampleMentions: [
        '다윗이 하나님을 얼마나 사랑했냐면',
        '다윗은 수금이라는 악기를 치며 노래하곤 했는데,',
      ],
      admissionEvidenceMentions: [
        '다윗이 하나님을 얼마나 사랑했냐면',
        '다윗은 양을 치는 목동이라서',
        '다윗이 골리앗과 싸우겠어요 하고 나섰어요',
      ],
      sourceTypes: ['hangul_token'],
    },
    {
      label: '골리앗',
      sampleMentions: ['블레셋의 대장 골리앗이었어요.'],
      admissionEvidenceMentions: ['블레셋의 대장 골리앗은 큰 거인이었어요.'],
      sourceTypes: ['hangul_token'],
    },
    {
      label: '사울',
      sampleMentions: ['이스라엘 백성을 이끄는 왕 사울도 겁에 질렸어요.'],
      admissionEvidenceMentions: ['이스라엘 백성을 이끄는 왕 사울도 겁에 질렸어요.'],
      sourceTypes: ['hangul_token'],
    },
  ]
  const invariant = buildStep3AdmissionInvariantResult({
    analysisCharacterIndexEntries: entries,
    finalCharacters: entries.map((entry) => ({ name: entry.label })),
    hasStrongCandidate: (entry) => hasStrongStep3CharacterCandidateEvidence(entry, {
      hasHumanReferenceContext: (sample) => /목동|왕|대장|거인|싸우/.test(Array.isArray(sample) ? sample.join(' ') : sample),
    }),
  })

  assert.deepEqual(
    invariant.acceptedHumanCandidates.map((entry) => entry.label),
    ['다윗', '골리앗', '사울']
  )

  const step3Source = readFileSync('src/components/Step3Analysis.jsx', 'utf8')
  assert.match(step3Source, /getStep3AdmissionSampleText\(localEntry\)/)
  assert.match(step3Source, /admissionEvidenceMentions:\s*Array\.isArray\(localEntry\?\.admissionEvidenceMentions\)/)
})

test('approved or manual styling authority remains in locked knownSlots', () => {
  const approvedValue = 'Hair gathered in a tidy shape, cream midi silhouette, muted rose palette.'
  const approvedContext = buildCreativeStylingGenerationContext(
    {
      id: 'char_ella',
      name: 'Ella',
      characterSheetVariantProjection: {
        selectedSource: 'detected_state',
        selectedValue: approvedValue,
        lifecycle: 'approved',
      },
    },
    {
      characterName: 'Ella',
      characterId: 'char_ella',
      detailTier: 'A',
      characterEvidence: {},
      sourceScriptHash: 'script_a',
      sourceRunId: 'run_a',
    }
  )
  assert.ok((approvedContext.lockedKnownFacts || []).includes(approvedValue))
  assert.equal(approvedContext.knownSlots.hair_axis, approvedValue)
  assert.equal(approvedContext.knownSlots.garment_silhouette_axis, approvedValue)
  assert.equal(approvedContext.knownSlots.palette_family, approvedValue)

  const manualValue = 'Low bun hair, tailored dress silhouette, navy palette.'
  const manualContext = buildCreativeStylingGenerationContext(
    {
      id: 'char_ella',
      name: 'Ella',
      characterSheetVariantProjection: {
        selectedSource: 'manual_override',
        selectedValue: manualValue,
        lifecycle: 'needs_review',
      },
    },
    {
      characterName: 'Ella',
      characterId: 'char_ella',
      detailTier: 'A',
      characterEvidence: {},
      sourceScriptHash: 'script_a',
      sourceRunId: 'run_a',
    }
  )
  assert.ok((manualContext.lockedKnownFacts || []).includes(manualValue))
  assert.equal(manualContext.knownSlots.hair_axis, manualValue)
})

test('draft and context hints appear in creative lane prompt payload but never become authority output', () => {
  const draftHintText = 'A sleeveless midi dress with a soft silhouette.'
  const context = buildCreativeStylingGenerationContext(
    {
      id: 'char_ella',
      name: 'Ella',
      base_styling_core_en: draftHintText,
      styling_description_en: draftHintText,
      characterSheetVariantProjection: {
        selectedSource: 'projected',
        selectedValue: '',
        lifecycle: 'needs_review',
      },
    },
    {
      characterName: 'Ella',
      characterId: 'char_ella',
      detailTier: 'A',
      characterEvidence: {
        recurringDefaultCandidates: [{ description_en: 'light cotton dress baseline' }],
        removableLayerCandidates: [{ description_en: 'light pink cardigan' }],
      },
      sourceScriptHash: 'script_a',
      sourceRunId: 'run_a',
      sourceModel: 'gemini-2.5-flash',
      promptVersion: 'v1',
    }
  )
  const prompt = buildCreativeStylingGenerationPrompt(context)
  assert.match(prompt, /"hints":/)
  assert.match(prompt, /draftHints/)
  assert.match(prompt, /priorDraftHints/)
  assert.match(prompt, /contextHints/)
  assert.match(prompt, /candidateHints/)
  assert.match(prompt, /used, revised, or ignored/i)

  const materialized = materializeCharacterSheetAuthority({
    id: 'char_ella',
    name: 'Ella',
    base_styling_core_en: draftHintText,
    styling_description_en: draftHintText,
    characterSheetVariantProjection: {
      selectedSource: 'projected',
      selectedValue: '',
      lifecycle: 'needs_review',
    },
  }, { detailTier: 'A' })
  assert.equal(materialized.stylingDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
})

test('creative styling generation candidate normalization enforces review-only non-canonical boundary', () => {
  const candidates = generateCreativeStylingDraftCandidates({
    sourceScriptHash: 'script_a',
    sourceRunId: 'run_a',
    sourceModel: 'gemini-2.5-flash',
    promptVersion: 'v1',
    designBrief: {
      styleFamily: 'soft everyday realism',
    },
    generatedOutput: {
      candidates: [{
        proposal_id: 'proposal_1',
        candidateKind: 'style_default_candidate',
        reviewSummary: 'Soft gathered hair with a cream midi silhouette and muted rose accents.',
        detailText: 'Softly gathered hair, a cream midi dress with a gentle waist break, and muted rose trim accents.',
        hairAxis: 'softly gathered hair with tidy contour',
        garmentSilhouetteAxis: 'cream midi dress with gentle waist break',
        paletteFamily: 'warm cream and muted rose',
        invariantDesignNotes: 'keeps a soft uncluttered line',
        removableLayerNotes: ['light pink cardigan'],
        variantNotes: [],
        rationaleEn: 'review-only design default proposal',
        age_impression: 'adult',
      }],
    },
  })
  assert.equal(candidates.length, 1)
  const candidate = candidates[0]
  assert.equal(candidate.sourcePass, CREATIVE_STYLING_LANE_PASS_ID)
  assert.equal(candidate.sourceKind, 'creative_generation')
  assert.equal(candidate.authorityLevel, 'non_canonical')
  assert.equal(candidate.eligibleForApproval, false)
  assert.ok((candidate.approvalBlockers || []).includes('review_required'))
  assert.ok((candidate.prohibitedUsage || []).includes('authority_input'))
  assert.ok((candidate.prohibitedUsage || []).includes('approved_prompt'))
  assert.ok((candidate.prohibitedUsage || []).includes('legacy_field_derivation'))
  assert.ok((candidate.prohibitedUsage || []).includes('production_prompt'))
  assert.equal(candidate?.value?.age_impression, undefined)
  assert.equal(candidate?.value?.stylingSlots?.hairAxis, 'softly gathered hair with tidy contour')
})

test('creative styling lane pass output is collected into creative drafts only', () => {
  const laneCandidate = {
    proposal_id: 'lane_ella_01',
    candidateKind: 'concept_draft',
    reviewSummary: 'Soft gathered hair, cream midi silhouette, and muted rose accents.',
    detailText: 'Soft gathered hair with a clean contour, a cream midi silhouette, and muted rose accent trims.',
    hairAxis: 'soft gathered hair with clean contour',
    garmentSilhouetteAxis: 'cream midi dress with a soft A-line silhouette',
    paletteFamily: 'warm cream and muted rose',
    invariantDesignNotes: 'minimal trim motif',
    removableLayerNotes: ['light pink cardigan'],
    variantNotes: [],
    rationaleEn: 'review-only creative styling proposal',
  }
  const pipelineState = {
    passOutputs: {
      [CREATIVE_STYLING_LANE_PASS_ID]: {
        Ella: {
          payload: {
            generated: { candidates: [laneCandidate] },
            sourceRunId: 'run_lane',
            sourceModel: 'gemini-2.5-flash',
            promptVersion: 'v1',
          },
        },
      },
    },
  }
  const drafts = collectCreativeDraftCandidates({
    id: 'char_ella',
    name: 'Ella',
    base_styling_core_en: '',
    styling_description_en: '',
  }, {
    pipelineState,
    characterName: 'Ella',
    characterId: 'char_ella',
    runId: 'run_lane',
    sourceScriptHash: 'script_lane',
    detailTier: 'A',
  })
  const laneDraft = (drafts?.styling?.candidates || []).find((candidate) => candidate?.sourcePass === CREATIVE_STYLING_LANE_PASS_ID)
  assert.ok(laneDraft)
  assert.equal(laneDraft?.authorityLevel, 'non_canonical')
  const materialized = materializeCharacterSheetAuthority({
    id: 'char_ella',
    name: 'Ella',
    base_styling_core_en: '',
    styling_description_en: '',
    characterSheetCreativeDrafts: drafts,
  }, { detailTier: 'A' })
  assert.equal(materialized.stylingDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt.styling, '')
  assert.equal(materialized.legacyFields.base_styling_core_en, '')
})

test('pass_3 recurring proposal output is not auto-merged into creative drafts without adapter', () => {
  const pass3Styling = 'style-default silhouette from proposal pass'
  const pipelineState = {
    passOutputs: {
      pass_3_recurring_main_proposal: {
        Ella: {
          payload: {
            options: [{
              proposal_id: 'proposal_1',
              styleDefaultStylingEn: pass3Styling,
            }],
          },
        },
      },
    },
  }
  const drafts = collectCreativeDraftCandidates({
    id: 'char_ella',
    name: 'Ella',
  }, {
    pipelineState,
    characterName: 'Ella',
    characterId: 'char_ella',
    runId: 'run_no_merge',
    sourceScriptHash: 'script_no_merge',
  })
  const stylingTexts = (drafts?.styling?.candidates || []).map((candidate) => (candidate?.value?.detailText || '').toLowerCase())
  assert.equal(stylingTexts.some((value) => value.includes(pass3Styling)), false)
})

test('creative styling lane placeholder remains diagnostics-only and never useful primary', () => {
  const pipelineState = {
    passOutputs: {
      [CREATIVE_STYLING_LANE_PASS_ID]: {
        Sister: {
          payload: {
            generated: {
              candidates: [{
                proposal_id: 'lane_sister_placeholder',
                candidateKind: 'concept_draft',
                reviewSummary: 'Styling unobserved.',
                detailText: 'Styling unobserved.',
                hairAxis: '',
                garmentSilhouetteAxis: '',
                paletteFamily: '',
                invariantDesignNotes: '',
                removableLayerNotes: [],
                variantNotes: [],
                rationaleEn: 'insufficient evidence',
              }],
            },
            sourceRunId: 'run_lane',
            sourceModel: 'gemini-2.5-flash',
            promptVersion: 'v1',
          },
        },
      },
    },
  }
  const drafts = collectCreativeDraftCandidates({ id: 'char_sister', name: 'Sister' }, {
    pipelineState,
    characterName: 'Sister',
    characterId: 'char_sister',
    runId: 'run_lane',
    sourceScriptHash: 'script_lane',
    detailTier: 'A',
  })
  const view = getCreativeDraftPrimaryReviewCandidate({
    id: 'char_sister',
    name: 'Sister',
    characterSheetCreativeDrafts: drafts,
  }, 'styling')
  assert.equal(view.hasCreativeDraft, true)
  assert.equal(view.hasUsefulPrimaryCandidate, false)
  assert.equal(view.primaryReviewCandidateId, '')
  assert.equal(view.reviewSummary, '')
})

test('creative styling prompt contract includes review-only and anti-authority constraints', () => {
  const prompt = buildCreativeStylingGenerationPrompt({
    character: {
      id: 'char_ella',
      name: 'Ella',
      tier: 'A',
      knownSlots: {},
      unknownStylingSlots: ['hair_axis', 'garment_silhouette_axis', 'palette_family'],
    },
    designBrief: {
      genreWorldTone: 'quiet contemporary memory story',
      rolePersonalityHints: ['younger sister'],
      sceneContextHints: ['riverside'],
      styleFamily: 'soft everyday realism',
    },
    castContrastBrief: {
      mode: 'generic_diversity_if_unknown',
      avoidOverlapsWith: [],
    },
  })
  assert.match(prompt, /review-only creative styling proposals/i)
  assert.match(prompt, /Do not infer age or maturity from sister\/older sister\/relation\/role\/name/i)
  assert.match(prompt, /Do not emit age_impression, maturityBand, ageBand/i)
  assert.match(prompt, /not official canon/i)
})

test('custom style prompt treats reference image as style role without copying reference-person identity', () => {
  assert.match(STYLE_PROMPTS_FULL.custom, /style_reference only/i)
  assert.match(STYLE_PROMPTS_FULL.custom, /linework, shape language, rendering method, stylization rules/i)
  assert.match(STYLE_PROMPTS_FULL.custom, /Do NOT use any person in the custom reference as identity_reference/i)
  assert.match(STYLE_PROMPTS_FULL.custom, /Do NOT copy the reference person face, body, hairstyle, clothing, age, or proportions/i)
  assert.match(STYLE_PROMPTS_FULL.custom, /unrelated\/supporting characters/i)
  assert.doesNotMatch(STYLE_PROMPTS_FULL.custom, /character proportions and facial style/i)
  assert.doesNotMatch(STYLE_PROMPTS_FULL.custom, /Maintain perfect visual consistency with the reference/i)
})

test('custom reference role helper preserves style fidelity beyond palette while blocking identity copy', () => {
  const rule = buildCustomStyleReferenceUsageRule()
  assert.match(rule, /style_reference/i)
  assert.match(rule, /linework, shape language, rendering method, stylization rules/i)
  assert.match(rule, /palette relationships, texture, lighting finish/i)
  assert.match(rule, /Do NOT use the custom style reference as identity_reference/i)
  assert.match(rule, /unrelated\/supporting characters/i)
  assert.match(rule, /Main or close-family identity inheritance is not automatic/i)

  const policy = buildCharacterSheetReferencePolicyBlock()
  assert.match(policy, /character_sheet_reference inputs for the specific named character only/i)
  assert.match(policy, /Expression\/emotion visible in a character sheet image is a reference delta only/i)
  assert.match(policy, /Custom style reference images govern style_reference only/i)
  assert.match(policy, /Do NOT transfer a person identity from a custom style reference/i)
})

test('Step5 reference packaging prefers neutral sheet over non-neutral expression split', () => {
  const character = {
    id: 'char_lyra',
    name: 'Lyra',
    combinedSheet: {
      splits: {
        happy: 'data:image/png;base64,HAPPY_SHEET',
        neutral: 'data:image/png;base64,NEUTRAL_SHEET',
      },
    },
  }
  const scene = createScene({
    id: 'scene_neutral_reference',
    text: 'Lyra waits quietly.',
    characters: ['Lyra'],
    render_state: {
      characters: {
        char_lyra: {
          name: 'Lyra',
          present: true,
          visibilityRole: 'focus',
          identityAnchor: 'Approved identity.',
          resolvedAppearanceState: 'Approved styling.',
        },
      },
    },
  })
  const renderPackage = buildSceneRenderPackage(scene, createProject({
    style: 'default',
    characters: [character],
    scenes: [scene],
  }))

  assert.deepEqual(renderPackage.refImagePlan.images, ['data:image/png;base64,NEUTRAL_SHEET'])
  assert.equal(renderPackage.refImagePlan.diagnostics.characterSheetReferences[0].sourceRole, 'neutral')
  assert.equal(renderPackage.refImagePlan.diagnostics.characterSheetReferences[0].fallbackUsed, false)
  assert.deepEqual(renderPackage.refImagePlan.diagnostics.warnings, [])
})

test('Step5 character reference fallback for missing neutral split is explicit and diagnosed', () => {
  const character = {
    id: 'char_lyra',
    name: 'Lyra',
    combinedSheet: {
      splits: {
        happy: 'data:image/png;base64,HAPPY_SHEET',
        sad: 'data:image/png;base64,SAD_SHEET',
      },
    },
  }
  const scene = createScene({
    id: 'scene_expression_fallback',
    text: 'Lyra waits quietly.',
    characters: ['Lyra'],
    render_state: {
      characters: {
        char_lyra: {
          name: 'Lyra',
          present: true,
          visibilityRole: 'focus',
          identityAnchor: 'Approved identity.',
          resolvedAppearanceState: 'Approved styling.',
        },
      },
    },
  })
  const renderPackage = buildSceneRenderPackage(scene, createProject({
    style: 'default',
    characters: [character],
    scenes: [scene],
  }))
  const referenceDiagnostic = renderPackage.refImagePlan.diagnostics.characterSheetReferences[0]
  const warning = renderPackage.refImagePlan.diagnostics.warnings[0]

  assert.deepEqual(renderPackage.refImagePlan.images, ['data:image/png;base64,HAPPY_SHEET'])
  assert.equal(referenceDiagnostic.sourceKey, 'happy')
  assert.equal(referenceDiagnostic.sourceRole, 'non_neutral_fallback')
  assert.equal(referenceDiagnostic.fallbackUsed, true)
  assert.equal(warning.code, 'character_sheet_reference.neutral_missing_fallback')
  assert.equal(warning.characterId, 'char_lyra')
})

test('emotion selection stays render/display metadata and does not mutate character authority', () => {
  const character = {
    id: 'char_lyra',
    name: 'Lyra',
    characterSheetBiometricProjection: {
      selectedSource: 'manual_override',
      lifecycle: 'approved',
      selectedValue: 'Angular face and wide-set eyes.',
      approvedPrompt: 'Angular face and wide-set eyes.',
    },
    characterSheetVariantProjection: {
      selectedSource: 'manual_override',
      lifecycle: 'approved',
      selectedValue: 'Short black hair and charcoal jacket.',
      approvedPrompt: 'Short black hair and charcoal jacket.',
    },
    characterSheetAuthorityV2: {
      approvedPrompt: {
        biometric: 'Angular face and wide-set eyes.',
        styling: 'Short black hair and charcoal jacket.',
      },
      legacyFields: {
        biometric_description_en: 'Angular face and wide-set eyes.',
        base_styling_core_en: 'Short black hair and charcoal jacket.',
      },
    },
    biometric_description_en: 'Angular face and wide-set eyes.',
    base_styling_core_en: 'Short black hair and charcoal jacket.',
    variants: [],
    activeVariantId: '',
    combinedSheet: {
      splits: {
        neutral: 'data:image/png;base64,NEUTRAL_SHEET',
      },
    },
  }
  const beforeAuthority = JSON.stringify({
    characterSheetBiometricProjection: character.characterSheetBiometricProjection,
    characterSheetVariantProjection: character.characterSheetVariantProjection,
    characterSheetAuthorityV2: character.characterSheetAuthorityV2,
    biometric_description_en: character.biometric_description_en,
    base_styling_core_en: character.base_styling_core_en,
    variants: character.variants,
    activeVariantId: character.activeVariantId,
    combinedSheet: character.combinedSheet,
  })

  const updated = withCharacterEmotionAuthorIntent(character, ['neutral', 'happy', 'sad'], 'test_expression_delta')

  assert.deepEqual(getActiveEmotionSelection(updated), ['neutral', 'happy', 'sad'])
  assert.equal(JSON.stringify({
    characterSheetBiometricProjection: updated.characterSheetBiometricProjection,
    characterSheetVariantProjection: updated.characterSheetVariantProjection,
    characterSheetAuthorityV2: updated.characterSheetAuthorityV2,
    biometric_description_en: updated.biometric_description_en,
    base_styling_core_en: updated.base_styling_core_en,
    variants: updated.variants,
    activeVariantId: updated.activeVariantId,
    combinedSheet: updated.combinedSheet,
  }), beforeAuthority)
})

test('custom style Step5 packaging separates style reference from approved character identity sheets', () => {
  const character = {
    id: 'char_lyra',
    name: 'Lyra',
    biometric_description_en: 'Approved angular face with narrow eyes.',
    base_styling_core_en: 'Approved short black hair and a charcoal jacket.',
    combinedSheet: { splits: { neutral: 'data:image/png;base64,CHARACTER_SHEET' } },
    characterSheetCreativeDrafts: {
      styling: {
        candidates: [{
          candidateId: 'draft_1',
          candidateStatus: 'review_only',
          authorityLevel: 'non_canonical',
          value: { detailText: 'Review-only turquoise cape from custom reference person.' },
          views: { reviewSummary: 'Review-only turquoise cape.' },
        }],
        primaryReviewCandidateId: 'draft_1',
      },
    },
    characterSheetAuthorityV2: {
      biometric: { selectedValue: '', approvedPrompt: '' },
      styling: { selectedValue: '', approvedPrompt: '', legacyFields: { base_styling_core_en: '' } },
      approvedPrompt: { biometric: '', styling: '' },
      legacyFields: { biometric_description_en: '', base_styling_core_en: '' },
    },
    variants: [],
    activeVariantId: '',
  }
  const scene = createScene({
    id: 'scene_custom_ref_roles',
    text: 'Lyra enters the station.',
    characters: ['Lyra'],
    setting: 'station platform',
    visualPromptSeed: 'Lyra enters the station.',
    render_state: {
      characters: {
        char_lyra: {
          name: 'Lyra',
          present: true,
          visibilityRole: 'focus',
          identityAnchor: 'Approved angular face with narrow eyes.',
          resolvedAppearanceState: 'Approved short black hair and a charcoal jacket.',
        },
      },
    },
  })
  const before = JSON.stringify(character)
  const renderPackage = buildSceneRenderPackage(scene, createProject({
    style: 'custom',
    customImagePreviews: ['data:image/png;base64,CUSTOM_STYLE'],
    customStyleDescription: 'CHARACTER_SHAPE_LANGUAGE: loose ink contours and flat poster shapes',
    characters: [character],
    scenes: [scene],
  }))

  assert.equal(renderPackage.refImagePlan.type, 'custom style + neutral identity sheets')
  assert.deepEqual(renderPackage.refImagePlan.referenceBindings, [
    { index: 0, role: 'style_reference' },
    { index: 1, role: 'character_sheet_reference' },
  ])
  assert.match(renderPackage.apiPrompt, /style_reference/i)
  assert.match(renderPackage.apiPrompt, /character_sheet_reference/i)
  assert.match(renderPackage.apiPrompt, /Do NOT copy the custom reference person face, body, hairstyle, clothing, age, or exact proportions/i)
  assert.match(renderPackage.apiPrompt, /Approved angular face with narrow eyes/i)
  assert.match(renderPackage.apiPrompt, /Approved short black hair and a charcoal jacket/i)
  assert.doesNotMatch(renderPackage.apiPrompt, /Review-only turquoise cape/i)
  assert.equal(JSON.stringify(character), before)
  assert.equal(character.characterSheetAuthorityV2?.biometric?.selectedValue || '', '')
  assert.equal(character.characterSheetAuthorityV2?.styling?.approvedPrompt || '', '')
  assert.deepEqual(character.variants, [])
  assert.equal(character.activeVariantId, '')
})

test('custom and character sheet references preserve active variant resolved state', () => {
  const project = createProject({
    style: 'custom',
    customImagePreviews: ['data:image/png;base64,CUSTOM_STYLE'],
    customStyleDescription: 'CHARACTER_SHAPE_LANGUAGE: loose ink contours and flat poster shapes',
    characters: [{
      id: 'char_lyra',
      name: 'Lyra',
      biometric_description_en: 'Approved angular face with narrow eyes.',
      base_styling_core_en: 'Approved short black hair and a charcoal jacket.',
      styling_description_en: 'Approved short black hair and a charcoal jacket.',
      combinedSheet: {
        splits: {
          neutral: 'data:image/png;base64,NEUTRAL_SHEET',
          happy: 'data:image/png;base64,HAPPY_SHEET',
        },
      },
      variants: [{
        variant_id: 'rain_shell',
        variant_name: 'Rain shell',
        description_en: 'Add a bright yellow rain shell over the charcoal jacket.',
        activationEvidence: {
          timeOfDay: ['morning'],
          priority: 10,
        },
      }],
    }],
    scenes: [createScene({
      id: 'scene_custom_ref_active_variant',
      text: 'Lyra enters the station in the morning rain.',
      characters: ['Lyra'],
      timeOfDay: 'morning',
      setting: 'station platform',
      visualPromptSeed: 'Lyra enters the station in the morning rain.',
    })],
  })
  const recomputed = recomputeProjectRenderStates(project)
  const scene = recomputed.scenes[0]
  const renderPackage = buildSceneRenderPackage(scene, { ...project, scenes: [scene] })

  assert.equal(scene.render_state.characters.char_lyra.activeVariantId, 'rain_shell')
  assert.equal(renderPackage.refImagePlan.type, 'custom style + neutral identity sheets')
  assert.deepEqual(renderPackage.refImagePlan.referenceBindings, [
    { index: 0, role: 'style_reference' },
    { index: 1, role: 'character_sheet_reference' },
  ])
  assert.match(renderPackage.apiPrompt, /Add a bright yellow rain shell over the charcoal jacket/i)
  assert.match(renderPackage.apiPrompt, /Current outfit, hair styling\/state, accessories, body condition, wetness, dirt, fatigue, and any other mutable appearance MUST follow the resolved appearance state/i)
  assert.match(renderPackage.apiPrompt, /Expression\/emotion visible in a character sheet image is a reference delta only/i)
  assert.doesNotMatch(renderPackage.apiPrompt, /HAPPY_SHEET/i)
})

test('creative styling lane prompt version is bumped to v3 for cache separation', () => {
  assert.equal(STEP3_PASS_VERSIONS.pass_2c_creative_styling_generation, 'v3')
})

test('creative styling prompt compact mode enforces single-candidate concise contract', () => {
  const prompt = buildCreativeStylingGenerationPrompt({
    compactMode: true,
    character: {
      id: 'char_sister',
      name: 'Sister',
      tier: 'A',
      knownSlots: {},
      unknownStylingSlots: ['hair_axis', 'garment_silhouette_axis', 'palette_family'],
      lockedKnownFacts: ['stable silhouette anchor that should remain unchanged'],
    },
    draftHints: ['A sleeveless midi dress with a soft silhouette.'],
    priorDraftHints: ['Styling unobserved.'],
    contextHints: ['riverbank daytime scene'],
    candidateHints: ['light pink cardigan'],
    designBrief: {
      genreWorldTone: 'quiet contemporary memory story',
      rolePersonalityHints: ['older sister'],
      sceneContextHints: ['outdoor riverside walk'],
      styleFamily: 'soft everyday realism',
    },
    castContrastBrief: {
      mode: 'generic_diversity_if_unknown',
      avoidOverlapsWith: [{ name: 'Ella', stylingSignature: 'soft gathered hair and cream dress' }],
    },
  })
  assert.match(prompt, /Generate exactly 1 styling candidates\./i)
  assert.match(prompt, /In compact mode, keep rationaleEn minimal/i)
  assert.match(prompt, /Keep rationaleEn <= 5 words\./i)
})

test('creative styling lane cache hash changes when hint channels change', () => {
  const baseContext = buildCreativeStylingGenerationContext(
    {
      id: 'char_ella',
      name: 'Ella',
      characterSheetVariantProjection: {
        selectedSource: 'projected',
        selectedValue: '',
        lifecycle: 'needs_review',
      },
    },
    {
      characterName: 'Ella',
      characterId: 'char_ella',
      detailTier: 'A',
      characterEvidence: {},
      sourceScriptHash: 'script_a',
      sourceRunId: 'run_a',
      promptVersion: 'v2',
    }
  )
  const nextContext = {
    ...baseContext,
    draftHints: [...(baseContext?.draftHints || []), 'new hint'],
  }

  const buildCacheInput = (context, character = 'ella') => ({
    version: STEP3_PASS_VERSIONS.pass_2c_creative_styling_generation,
    character,
    unknownStylingSlots: context?.unknownStylingSlots || [],
    knownSlots: context?.knownSlots || {},
    lockedKnownFacts: context?.lockedKnownFacts || [],
    draftHints: context?.draftHints || [],
    priorDraftHints: context?.priorDraftHints || [],
    contextHints: context?.contextHints || [],
    candidateHints: context?.candidateHints || [],
    designBrief: context?.designBrief || {},
    castContrastBrief: context?.castContrastBrief || {},
    castContrastAvoidOverlapsWith: context?.castContrastBrief?.avoidOverlapsWith || [],
  })

  const baseHash = simpleHashForTest(buildCacheInput(baseContext))
  const nextHash = simpleHashForTest(buildCacheInput(nextContext))
  assert.notEqual(baseHash, nextHash)
})

test('step3 analysis source wires creative styling generation lane as non-blocking review-only pass', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /CREATIVE_STYLING_LANE_PASS_ID/)
  assert.match(source, /buildCreativeStylingGenerationContext\(/)
  assert.match(source, /buildCreativeStylingGenerationPrompt\(/)
  assert.match(source, /STEP3_CREATIVE_STYLING_LANE_SCHEMA/)
  assert.match(source, /maxOutputTokens:\s*STEP3_TOKEN_BUDGETS\.pass_2c_creative_styling_generation/)
  assert.match(source, /lockedKnownFacts:\s*creativeContext\?\.lockedKnownFacts\s*\|\|\s*\[\]/)
  assert.match(source, /draftHints:\s*creativeContext\?\.draftHints\s*\|\|\s*\[\]/)
  assert.match(source, /priorDraftHints:\s*creativeContext\?\.priorDraftHints\s*\|\|\s*\[\]/)
  assert.match(source, /contextHints:\s*creativeContext\?\.contextHints\s*\|\|\s*\[\]/)
  assert.match(source, /candidateHints:\s*creativeContext\?\.candidateHints\s*\|\|\s*\[\]/)
  assert.match(source, /designBrief:\s*creativeContext\?\.designBrief\s*\|\|\s*\{\}/)
  assert.match(source, /castContrastBrief:\s*creativeContext\?\.castContrastBrief\s*\|\|\s*\{\}/)
  assert.match(source, /castContrastAvoidOverlapsWith:\s*creativeContext\?\.castContrastBrief\?\.avoidOverlapsWith\s*\|\|\s*\[\]/)
})

test('step3 analysis source excludes rejected weak character candidates from world packets and creative lane targets', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')

  assert.match(source, /const worldEvidenceKnownCharacters = localIndexCandidates\.map/)
  assert.match(source, /knownCharacters:\s*worldEvidenceKnownCharacters/)
  assert.match(source, /prunePassStateToCharacterKeys\(pipelineState,\s*'pass_1a_character_evidence',\s*analysisTargetKeys\)/)
  assert.match(source, /prunePassStateToCharacterKeys\(pipelineState,\s*'pass_2r_biometric_recovery',\s*analysisTargetKeys\)/)
  assert.match(source, /prunePassStateToItemKeys\(pipelineState,\s*CREATIVE_STYLING_LANE_PASS_ID,\s*creativeLaneTargetKeys\)/)
  assert.match(source, /const creativeLaneCharacters = \(stabilized\.characters \|\| \[\]\)[\s\S]*creativeLaneTargetKeys\.has/)
  assert.match(source, /const castProfilesForCreativeStyling = creativeLaneCharacters\.map/)
})

test('step3 analysis source retries world and character evidence after MAX_TOKENS with minimal schemas', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')

  assert.match(source, /passId:\s*'pass_1b_world_locations'/)
  assert.match(source, /buildStep3WorldLocationEvidencePrompt/)
  assert.match(source, /STEP3_WORLD_LOCATION_EVIDENCE_SCHEMA/)
  assert.match(source, /compactWorldLocationEvidencePayload/)
  assert.match(source, /locationEvidenceOutput/)
  assert.match(source, /worldDiagnosticsOutput/)
  assert.match(source, /locationPassRoute/)
  assert.match(source, /worldDiagnosticsRoute/)
  assert.match(source, /route:\s*'world_evidence_minimal_places_retry'/)
  assert.match(source, /buildStep3WorldEvidenceMinimalRetryPrompt/)
  assert.match(source, /STEP3_WORLD_EVIDENCE_MINIMAL_RETRY_SCHEMA/)
  assert.match(source, /compactWorldEvidenceMinimalRetryPayload/)
  assert.match(source, /route:\s*'character_evidence_minimal_retry'/)
  assert.match(source, /buildStep3CharacterScopedEvidenceMinimalRetryPrompt/)
  assert.match(source, /STEP3_CHARACTER_EVIDENCE_MINIMAL_RETRY_SCHEMA/)
  assert.match(source, /compactCharacterEvidenceMinimalRetryPayload/)
  assert.match(source, /retryMode:\s*'minimal_places_retry'/)
  assert.match(source, /delete outputBucket\[itemKey\]/)
  assert.match(source, /failureHistory:\s*\[\.\.\.priorFailures,\s*failureEntry\]\.slice\(-4\)/)
  assert.match(source, /failureHistory:\s*priorFailures/)
})

test('step3 analysis source passes the in-scope script into world review diagnostics', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')

  assert.doesNotMatch(source, /script:\s*scriptText\b/)
  assert.match(source, /buildWorldReviewCandidatesFromSourceEvidence\(\{\s*script,\s*blocks,\s*scenes:\s*analysisScenes,\s*sceneBoundedEvidencePackets,/)
})

test('source-backed location packet diagnostics extract scene anchors without final prop expansion', () => {
  const packets = [{
    sceneId: 'scene_greenhouse_roof',
    blockIds: [0, 1, 2],
    text: '[0] Aria and Bo meet at a rooftop greenhouse before sunrise. [1] Aria carries a cracked object. [2] Bo keeps a folded note clipped to his belt.',
    knownCharacterNames: ['Aria', 'Bo'],
  }, {
    sceneId: 'scene_aisle',
    blockIds: [3, 4],
    text: '[3] Inside the greenhouse aisle, Aria hangs a jacket on a metal chair. [4] Bo opens the note on a small potting table.',
    knownCharacterNames: ['Aria', 'Bo'],
  }, {
    sceneId: 'scene_landing',
    blockIds: [5, 6],
    text: '[5] Later on the stairwell landing, Aria waits. [6] Bo puts on a gray work coat.',
    knownCharacterNames: ['Aria', 'Bo'],
  }]

  const locations = buildSourceBackedLocationCandidatesFromPackets(packets)

  assert.deepEqual(locations.map((location) => location.name), [
    'rooftop greenhouse',
    'greenhouse aisle',
    'stairwell landing',
  ])
  assert.deepEqual(locations.map((location) => location.sourceBlockIds[0]), [0, 3, 5])
  assert.ok(locations.every((location) => location.route === 'world_location_review_source_packet_diagnostics'))
  assert.ok(!locations.some((location) => /belt|chair|table|coat|object|note/i.test(location.name)))
})

test('source-backed location packet diagnostics support explicit Scene headings and spatial setting prefixes', () => {
  const packets = [{
    sceneId: 'step3_scene_1',
    blockIds: [0, 1, 2],
    text: '[0] Scene 1 [1] At the back of a quiet rooftop greenhouse, Mara kneels beside a cracked clay planter. [2] Juno waits near the water tank.',
    knownCharacterNames: ['Mara', 'Juno'],
  }, {
    sceneId: 'step3_scene_2',
    blockIds: [3, 4],
    text: '[3] Scene 2 [4] Neither of them leaves the greenhouse.',
    knownCharacterNames: ['Mara', 'Juno'],
  }]

  const locations = buildSourceBackedLocationCandidatesFromPackets(packets)

  assert.deepEqual(locations.map((location) => location.name), ['quiet rooftop greenhouse'])
  assert.deepEqual(locations[0].sourceBlockIds, [1])
  assert.equal(locations[0].candidateRole, 'location_anchor')
  assert.equal(locations[0].sourcePass, 'deterministic_scene_packet_world_locations')
})

test('source-backed location packet diagnostics reject set dressing and abstract locatives without noun deny lists', () => {
  const packets = [{
    sceneId: 'scene_table',
    blockIds: [0],
    text: '[0] At the back of a small table, Mara waits and writes labels.',
    knownCharacterNames: ['Mara'],
  }, {
    sceneId: 'scene_line',
    blockIds: [1],
    text: '[1] Juno stands at the edge of a drawn line before speaking.',
    knownCharacterNames: ['Juno'],
  }, {
    sceneId: 'scene_chair',
    blockIds: [2],
    text: '[2] Mara waits at a metal chair while Juno folds the map.',
    knownCharacterNames: ['Mara', 'Juno'],
  }]

  const locations = buildSourceBackedLocationCandidatesFromPackets(packets)

  assert.deepEqual(locations, [])
})

test('free-text packet location candidates do not make the local location floor sufficient', () => {
  const {
    buildWorldLocationFloor,
    hasSufficientSourceBackedLocationFloor,
  } = buildStep3LocalFloorHarness()
  const blocks = [
    'Aria and Bo meet at the line before sunrise.',
    'Inside the marked path, Aria waits.',
    'Later on the upper edge, Bo leaves.',
  ]
  const sceneBoundedEvidencePackets = [
    { sceneId: 'scene_a', blockIds: [0], text: '[0] Aria and Bo meet at the line before sunrise.' },
    { sceneId: 'scene_b', blockIds: [1], text: '[1] Inside the marked path, Aria waits.' },
    { sceneId: 'scene_c', blockIds: [2], text: '[2] Later on the upper edge, Bo leaves.' },
  ]

  const floor = buildWorldLocationFloor({
    data: { locations: [] },
    localWorldCandidates: { places: [], props: [] },
    blocks,
    sceneBoundedEvidencePackets,
    scriptHash: 'new-script',
    priorScriptHash: '',
  })

  assert.deepEqual(floor.places, [])
  assert.equal(hasSufficientSourceBackedLocationFloor(floor), false)
})

test('conservative scene-packet location anchors can satisfy the local location floor', () => {
  const {
    buildWorldLocationFloor,
    hasSufficientSourceBackedLocationFloor,
  } = buildStep3LocalFloorHarness()
  globalThis.__testSourceBackedLocationCandidates = [{
    name: 'quiet rooftop greenhouse',
    description_en: 'source-backed location anchor',
    sceneIds: ['step3_scene_1'],
    sourceBlockIds: [1],
    sourcePass: 'deterministic_scene_packet_world_locations',
    route: 'world_location_review_source_packet_diagnostics',
    candidateRole: 'location_anchor',
    evidenceSummary: 'At the back of a quiet rooftop greenhouse, Mara kneels beside a cracked clay planter.',
  }]
  try {
    const floor = buildWorldLocationFloor({
      data: { locations: [] },
      localWorldCandidates: { places: [], props: [] },
      blocks: [
        'Scene 1',
        'At the back of a quiet rooftop greenhouse, Mara kneels beside a cracked clay planter.',
      ],
      sceneBoundedEvidencePackets: [{
        sceneId: 'step3_scene_1',
        blockIds: [0, 1],
        text: '[0] Scene 1 [1] At the back of a quiet rooftop greenhouse, Mara kneels beside a cracked clay planter.',
      }],
      scriptHash: 'new-script',
      priorScriptHash: '',
    })

    assert.deepEqual(floor.places.map((place) => place.name), ['quiet rooftop greenhouse'])
    assert.equal(hasSufficientSourceBackedLocationFloor(floor), true)
  } finally {
    delete globalThis.__testSourceBackedLocationCandidates
  }
})

test('Scenario A app-path equivalent uses source-backed location floor before world API under retry forceRefresh', () => {
  const {
    buildWorldLocationFloor,
    hasSufficientSourceBackedLocationFloor,
    writeLocalCompletedStructuredPass,
  } = buildStep3LocalFloorHarness()
  const script = [
    'Scene 1',
    'At the back of a quiet rooftop greenhouse, Mara kneels beside a cracked clay planter and writes short labels on strips of masking tape.',
    'Juno waits near the water tank, holding a folded map under one arm.',
    'The two speak very little.',
    'Mara checks the soil with her fingers, while Juno keeps looking at the skyline through the glass wall.',
    '',
    'Scene 2',
    'The lights flicker.',
    'Mara reaches for a hanging bulb and stops when the glass roof rattles.',
    'Juno unfolds the map on a metal bench and points to a route marked in blue pencil.',
    'The map is old and soft at the corners.',
    'Mara wipes dirt from her palms and leans closer.',
    '',
    'Scene 3',
    'Rain begins to tap on the glass roof.',
    'Juno rolls the map and tucks it back under one arm.',
    'Mara moves the clay planter away from the leaking spot.',
    'Neither of them leaves the greenhouse.',
    'The scene ends with both characters standing apart, facing the same patch of rain-dark glass.',
  ].join('\n')
  const blocks = script.split(/\n|(?<=[.?!。])\s+/).map((part) => part.trim()).filter(Boolean)
  const scenes = [
    { id: 'step3_scene_1', start_block_index: 0, end_block_index: 4, characters: ['Mara', 'Juno'] },
    { id: 'step3_scene_2', start_block_index: 5, end_block_index: 10, characters: ['Mara', 'Juno'] },
    { id: 'step3_scene_3', start_block_index: 11, end_block_index: 16, characters: ['Mara', 'Juno'] },
  ]
  const packets = buildSceneBoundedWorldEvidencePackets({
    script,
    blocks,
    scenes,
    knownCharacters: [{ name: 'Mara' }, { name: 'Juno' }],
    localWorldCandidates: { places: [], props: [] },
  })
  const packetLocations = buildSourceBackedLocationCandidatesFromPackets(packets)
  globalThis.__testSourceBackedLocationCandidates = packetLocations
  try {
    const localLocationFloor = buildWorldLocationFloor({
      data: { locations: [] },
      localWorldCandidates: { places: [], props: [] },
      blocks,
      sceneBoundedEvidencePackets: packets,
      scriptHash: 'scenario-a',
      priorScriptHash: '',
    })
    assert.deepEqual(packetLocations.map((location) => location.name), ['quiet rooftop greenhouse'])
    assert.ok(packetLocations.every(isConservativeSourceBackedLocationAnchor))
    assert.equal(hasSufficientSourceBackedLocationFloor(localLocationFloor), true)

    const pipelineState = {}
    const locationEvidenceOutput = {
      places: localLocationFloor.places.map((place) => ({
        ...place,
        sourcePass: 'pass_1b_world_locations',
        route: 'world_locations_local_floor',
        candidateRole: place?.candidateRole || 'location_anchor',
      })),
      props: [],
      worldEntityCandidates: [],
    }
    writeLocalCompletedStructuredPass({
      pipelineState,
      passId: 'pass_1b_world_locations',
      cacheKey: 'scenario_a_location_retry_force_refresh',
      payload: locationEvidenceOutput,
      route: 'world_locations_local_floor',
      reason: 'source_backed_local_floor_sufficient',
      forceRefresh: true,
      tokenBudget: 2048,
      placeCount: locationEvidenceOutput.places.length,
    })
    const diagnostic = pipelineState.passDiagnostics.pass_1b_world_locations.__global__
    assert.equal(diagnostic.status, 'local_completed')
    assert.equal(diagnostic.apiCall, false)
    assert.equal(diagnostic.apiSkipped, true)
    assert.equal(diagnostic.localFloorUsed, true)
    assert.equal(diagnostic.forceRefresh, true)
    assert.equal(diagnostic.route, 'world_locations_local_floor')

    const stabilized = stabilizeStep3Analysis({
      evidenceAnalysis: {
        characters: [
          { name: 'Mara', firstAppearanceBlockId: 1, mentionBlockIds: [1, 4, 7, 10, 14], sceneIds: ['step3_scene_1', 'step3_scene_2', 'step3_scene_3'] },
          { name: 'Juno', firstAppearanceBlockId: 2, mentionBlockIds: [2, 8, 13], sceneIds: ['step3_scene_1', 'step3_scene_2', 'step3_scene_3'] },
        ],
        places: locationEvidenceOutput.places,
        props: [],
      },
      characterDrafts: [
        { name: 'Mara', biometric_description_en: '', base_styling_core_en: '', styling_description_en: '' },
        { name: 'Juno', biometric_description_en: '', base_styling_core_en: '', styling_description_en: '' },
      ],
      scenes,
      existingCharacterPriors: [],
    })
    const finalLocations = materializeFinalLocationRecords(locationEvidenceOutput.places)
    assert.ok((stabilized.characters || []).length >= 2)
    assert.deepEqual((stabilized.characters || []).map((character) => character.name).sort(), ['Juno', 'Mara'])
    assert.ok(finalLocations.length >= 1)
    assert.equal(finalLocations[0].name, 'quiet rooftop greenhouse')
  } finally {
    delete globalThis.__testSourceBackedLocationCandidates
  }
})

test('step3 analysis source retries creative styling lane in compact mode on MAX_TOKENS failure', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /isMaxTokensFailure\s*=\s*\(error\)\s*=>\s*\/MAX_TOKENS\/i\.test/)
  assert.match(source, /retryMode:\s*'compact_retry'/)
  assert.match(source, /compactMode:\s*true/)
  assert.match(source, /creative_styling_generation_lane_compact_retry/)
  assert.match(source, /compactRetryPromptChars/)
  assert.match(source, /creativeCacheBase,\s*[\r\n\s]*retryMode/)
})

test('creative styling lane transform stores generationContext snapshot with hints and locked facts', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /generationContext:\s*\{/)
  assert.match(source, /lockedKnownFacts:\s*creativeContext\?\.lockedKnownFacts\s*\|\|\s*\[\]/)
  assert.match(source, /draftHints:\s*creativeContext\?\.draftHints\s*\|\|\s*\[\]/)
  assert.match(source, /priorDraftHints:\s*creativeContext\?\.priorDraftHints\s*\|\|\s*\[\]/)
  assert.match(source, /contextHints:\s*creativeContext\?\.contextHints\s*\|\|\s*\[\]/)
  assert.match(source, /candidateHints:\s*creativeContext\?\.candidateHints\s*\|\|\s*\[\]/)
  assert.match(source, /primaryPromptChars:\s*primaryPromptChars\s*\|\|\s*promptChars/)
  assert.match(source, /compactRetryPromptChars:\s*compactMode\s*\?\s*promptChars\s*:\s*0/)
})

test('gemini structured text source supports AbortController timeout diagnostics without prompt or key persistence', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\utils\\gemini.js', 'utf8')
  assert.match(source, /timeoutMs\s*=\s*90000/)
  assert.match(source, /new AbortController\(\)/)
  assert.match(source, /setTimeout\(\(\)\s*=>\s*controller\.abort\(\),\s*timeoutMs\)/)
  assert.match(source, /signal:\s*controller\?\.signal/)
  assert.match(source, /timeoutError\.finishReason\s*=\s*'TIMEOUT'/)
  assert.match(source, /timeoutError\.routeTimeout\s*=\s*true/)
  assert.doesNotMatch(source, /timeoutError\.[a-zA-Z0-9_]*\s*=\s*prompt/)
  assert.doesNotMatch(source, /timeoutError\.[a-zA-Z0-9_]*\s*=\s*apiKey/)
})

test('step3 cached pass diagnostics record timeout, timing, cache hits, and API call budget fields', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /timeoutMs:\s*effectiveTimeoutMs/)
  assert.match(source, /durationMs:\s*completedAtMs - startedAtMs/)
  assert.match(source, /apiCall:\s*true/)
  assert.match(source, /cacheHit:\s*true/)
  assert.match(source, /finishReason:\s*timedOut \? 'TIMEOUT'/)
  assert.match(source, /apiCallCount:\s*apiCallEntries\.length/)
  assert.match(source, /coreApiCallCount:/)
  assert.match(source, /optionalApiCallCount:/)
  assert.match(source, /cacheHitCount:\s*cacheHitEntries\.length/)
  assert.match(source, /timeoutCount:\s*timeoutEntries\.length/)
  assert.match(source, /slowestPasses/)
  assert.match(source, /totalDurationMs/)
  assert.match(source, /apiSkippedCount:\s*apiSkippedEntries\.length/)
  assert.match(source, /localFloorCount:\s*localFloorEntries\.length/)
  assert.match(source, /localFloorUsed/)
  assert.match(source, /apiSkipped/)
})

test('step3 fallback-safe core passes use fast timeout ceilings instead of chained 90s waits', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const timeoutBody = source.slice(
    source.indexOf('function getStep3PassTimeoutMs'),
    source.indexOf('function writeLocalCompletedStructuredPass')
  )

  assert.match(source, /const STEP3_FAST_FALLBACK_PASS_TIMEOUT_MS\s*=\s*15\s*\*\s*1000/)
  assert.match(source, /const STEP3_WORLD_FAST_FALLBACK_TIMEOUT_MS\s*=\s*10\s*\*\s*1000/)
  assert.match(timeoutBody, /passId === 'pass_1b_world_locations'/)
  assert.match(timeoutBody, /passId === 'pass_1b_world_evidence'/)
  assert.match(timeoutBody, /return STEP3_WORLD_FAST_FALLBACK_TIMEOUT_MS/)
  assert.match(timeoutBody, /passId === 'pass_1a_character_evidence'/)
  assert.match(timeoutBody, /character_evidence_short_/)
  assert.match(timeoutBody, /passId === 'pass_2_character_synthesis'/)
  assert.match(timeoutBody, /return STEP3_FAST_FALLBACK_PASS_TIMEOUT_MS/)
  assert.match(source, /timeoutMs:\s*shortScriptCoreEconomy\s*\?\s*STEP3_FAST_FALLBACK_PASS_TIMEOUT_MS\s*:\s*null/)
  assert.match(source, /route:\s*'character_evidence_short_api_guard'/)
})

test('step3 core pass latency uses local character and location floors before API', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')

  assert.match(source, /function hasSufficientLocalCharacterIndexFloor/)
  assert.match(source, /localCharacterIndexSufficient/)
  assert.match(source, /route:\s*'local_character_index_floor'/)
  assert.match(source, /reason:\s*'local_index_sufficient'/)
  assert.match(source, /buildCharacterIndexPayloadFromLocalCandidates/)
  assert.match(source, /function buildWorldLocationFloor/)
  assert.match(source, /hasSufficientSourceBackedLocationFloor/)
  assert.match(source, /source_backed_local_floor_sufficient/)
  assert.match(source, /route:\s*'world_locations_local_floor'/)
  assert.match(source, /const deterministicLocationReviewCandidates = buildSourceBackedLocationCandidatesFromPackets\(sceneBoundedEvidencePackets\)/)
  assert.match(source, /locationReviewCandidates:/)
  assert.match(source, /free_text_scene_location_candidate_requires_api_or_existing_source_floor/)
  assert.match(source, /buildSourceBackedLocationCandidatesFromPackets\(sceneBoundedEvidencePackets\)[\s\S]*\.filter\(isConservativeSourceBackedLocationAnchor\)/)
  assert.match(source, /hasConservativePacketAnchor/)
  assert.doesNotMatch(source, /sourcePacketCount:/)
  assert.match(source, /priorScriptHash:\s*priorStep3CacheMetadata\.scriptHash/)
  assert.match(source, /sourceBackedLocationFloor/)
  assert.match(source, /localWorldFallbackForMerge\.places = \[\]/)
  assert.match(source, /writeLocalCompletedStructuredPass/)
  assert.match(source, /equipmentReviewCandidates:\s*asArray\(character\?\.equipmentReviewCandidates\)/)
  assert.match(source, /transitionBlockIds:\s*compactBlockIds\(candidate\?\.transitionBlockIds\)/)
  assert.match(source, /carryBlockIds:\s*compactBlockIds\(candidate\?\.carryBlockIds\)/)
})

test('step3 same-script core floors skip known expensive character and world API passes', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')

  assert.match(source, /forceFullApiRefresh/)
  assert.match(source, /sameScriptPriorAvailable/)
  assert.match(source, /sameScriptCoreFloorEnabled\s*=\s*sameScriptPriorAvailable\s*&&\s*!forceFullApiRefresh/)
  assert.doesNotMatch(source, /function buildSameScriptSourceBackedArmorLayerCandidates/)
  assert.doesNotMatch(source, /same_script_source_block_floor/)
  assert.match(source, /function buildSameScriptCharacterEvidenceFloorPayload/)
  assert.match(source, /function buildPriorRemovableLayerEvidenceCandidates/)
  assert.match(source, /function buildPriorEquipmentReviewEvidenceCandidates/)
  assert.match(source, /buildSameScriptCharacterEvidenceFloorPayload\(indexEntry,\s*blocks,\s*priorCharacter\)/)
  assert.match(source, /equipmentReviewCandidates:\s*buildPriorEquipmentReviewEvidenceCandidates\(priorCharacter\)/)
  assert.match(source, /sourceEvidenceKind:\s*layer\?\.sourceEvidenceKind\s*\|\|\s*'same_script_prior_removable_layer'/)
  assert.match(source, /sourceEvidenceKind:\s*candidate\?\.sourceEvidenceKind\s*\|\|\s*'same_script_prior_structured_equipment_metadata'/)
  assert.match(source, /route:\s*'character_evidence_same_script_floor'/)
  assert.match(source, /reason:\s*'same_script_character_evidence_floor'/)
  assert.match(source, /passId:\s*'pass_1a_character_evidence'[\s\S]*writeLocalCompletedStructuredPass/)
  assert.match(source, /function buildSameScriptWorldDiagnosticsFloorPayload\(\)\s*\{[\s\S]*props:\s*\[\],[\s\S]*worldEntityCandidates:\s*\[\]/)
  assert.match(source, /buildWorldDiagnosticsFloorPayloadFromReviewCandidates/)
  assert.match(source, /world_diagnostics_source_review_floor/)
  assert.match(source, /source_backed_review_diagnostics_floor_sufficient/)
  assert.match(source, /route:\s*'world_diagnostics_same_script_floor'/)
  assert.match(source, /reason:\s*'same_script_world_diagnostics_floor'/)
  assert.match(source, /passId:\s*'pass_1b_world_evidence'[\s\S]*writeLocalCompletedStructuredPass/)
  assert.match(source, /removableLayers\.length\s*>=\s*2/)
})

test('step3 same-script synthesis floor preserves review-only data without writing authority fields', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const helperBody = source.slice(
    source.indexOf('function buildCharacterSynthesisFallbackDraft'),
    source.indexOf('function compactCharacterIndexPayload')
  )
  const floorBody = source.slice(
    source.indexOf('const canUseSameScriptSynthesisFloor'),
    source.indexOf('try {\n          const synthesized')
  )

  assert.match(source, /function hasUsefulSameScriptSynthesisReviewFloor/)
  assert.match(source, /draftScriptHash\s*&&\s*draftScriptHash\s*===\s*sourceScriptHash/)
  assert.match(floorBody, /characterEvidence\?\.route\s*===\s*'character_evidence_same_script_floor'/)
  assert.match(floorBody, /hasUsefulSameScriptSynthesisReviewFloor/)
  assert.match(floorBody, /route:\s*'character_synthesis_same_script_floor'/)
  assert.match(floorBody, /reason:\s*'same_script_character_synthesis_floor'/)
  assert.match(floorBody, /writeLocalCompletedStructuredPass/)
  assert.doesNotMatch(helperBody, /selectedValue/)
  assert.doesNotMatch(helperBody, /approvedPrompt/)
  assert.doesNotMatch(helperBody, /legacyFields/)
  assert.match(helperBody, /getCharacterSheetApprovedBiometricProse/)
  assert.match(helperBody, /getCharacterSheetApprovedStylingProse/)
})

test('step3 local floor helpers accept strong local candidates and source-backed locations', () => {
  const {
    buildWorldLocationFloor,
    hasSufficientSourceBackedLocationFloor,
    hasSufficientLocalCharacterIndexFloor,
    writeLocalCompletedStructuredPass,
  } = buildStep3LocalFloorHarness()
  const strongBundle = {
    accepted: [
      { label: '다윗', entityType: 'character', strong: true },
      { label: '골리앗', entityType: 'character', strong: true },
      { label: '사울', entityType: 'character', strong: true },
    ],
  }
  assert.equal(hasSufficientLocalCharacterIndexFloor(strongBundle, new Map()), true)
  assert.equal(hasSufficientLocalCharacterIndexFloor({
    accepted: [{ label: '형들', entityType: 'role_group', strong: true }],
  }, new Map()), false)

  const blocks = [
    '다윗은 조용한 장소에서 기도했어요.',
    '다윗은 들판에서 양을 지켰어요.',
    '다윗은 엘라 골짜기 근처에 도착했어요.',
  ]
  const floor = buildWorldLocationFloor({
    data: {
      locations: [
        { name: 'Quiet Place', description: 'quiet source place', sceneIds: ['scene_1'], sourceBlockIds: [0], sourcePass: 'pass_1b_world_locations', route: 'world_locations_fallback' },
        { name: 'Field', description: 'field source place', sceneIds: ['scene_2'], sourceBlockIds: [1], sourcePass: 'pass_1b_world_locations', route: 'world_locations_fallback' },
        { name: 'Valley of Elah', description: 'valley source place', sceneIds: ['scene_3'], sourceBlockIds: [2], sourcePass: 'pass_1b_world_locations', route: 'world_locations_fallback' },
      ],
    },
    localWorldCandidates: { places: [], props: [] },
    blocks,
    scriptHash: 'same-script',
    priorScriptHash: 'same-script',
  })
  assert.deepEqual(floor.places.map((place) => place.name), ['Quiet Place', 'Field', 'Valley of Elah'])
  assert.ok(floor.places.every((place) => place.sourceBlockIds.length === 1))
  assert.equal(hasSufficientSourceBackedLocationFloor(floor), true)
  assert.equal(hasSufficientSourceBackedLocationFloor({ places: floor.places.slice(0, 2) }), false)
  assert.deepEqual(buildWorldLocationFloor({
    data: { locations: floor.places },
    localWorldCandidates: { places: [], props: [] },
    blocks,
    scriptHash: 'new-script',
    priorScriptHash: 'old-script',
  }).places, [])

  const pipelineState = {}
  const payload = { places: floor.places, props: [], worldEntityCandidates: [] }
  writeLocalCompletedStructuredPass({
    pipelineState,
    passId: 'pass_1b_world_locations',
    cacheKey: 'cache_key',
    payload,
    route: 'world_locations_local_floor',
    reason: 'source_backed_local_floor_sufficient',
    forceRefresh: true,
    tokenBudget: 2048,
    placeCount: 3,
  })
  const diagnostic = pipelineState.passDiagnostics.pass_1b_world_locations.__global__
  assert.equal(diagnostic.status, 'local_completed')
  assert.equal(diagnostic.apiSkipped, true)
  assert.equal(diagnostic.localFloorUsed, true)
  assert.equal(diagnostic.apiCall, false)
  assert.equal(diagnostic.forceRefresh, true)
  assert.equal(diagnostic.placeCount, 3)
  assert.equal(pipelineState.passOutputs.pass_1b_world_locations.__global__.payload, payload)

  writeLocalCompletedStructuredPass({
    pipelineState,
    passId: 'pass_0_character_index',
    cacheKey: 'character_cache_key',
    payload: { characters: strongBundle.accepted.map((entry) => ({ name: entry.label })) },
    route: 'local_character_index_floor',
    reason: 'local_index_sufficient',
    forceRefresh: true,
    tokenBudget: 1536,
  })
  const characterDiagnostic = pipelineState.passDiagnostics.pass_0_character_index.__global__
  assert.equal(characterDiagnostic.status, 'local_completed')
  assert.equal(characterDiagnostic.apiSkipped, true)
  assert.equal(characterDiagnostic.localFloorUsed, true)
  assert.equal(characterDiagnostic.apiCall, false)
  assert.equal(characterDiagnostic.reason, 'local_index_sufficient')
})

test('step3 progress UI is pass-boundary based and exposes stuck diagnostics', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /analysisProgress/)
  assert.match(source, /currentPassLabel/)
  assert.match(source, /currentPassId/)
  assert.match(source, /currentCharacterName/)
  assert.match(source, /completedPassCount/)
  assert.match(source, /apiCallCount/)
  assert.match(source, /cacheHitCount/)
  assert.match(source, /분석 중: 인물 후보 정리/)
  assert.match(source, /완료된 단계: \{completed\}/)
  assert.match(source, /완료된 API 호출/)
  assert.match(source, /캐시 재사용/)
  assert.doesNotMatch(source, /plannedPassCount/)
  assert.doesNotMatch(source, /completed:\s*\{completed\}\{planned/)
  assert.match(source, /STEP3_SOFT_STUCK_WARNING_MS/)
  assert.match(source, /STEP3_LONG_STUCK_WARNING_MS/)
  assert.match(source, /window\.setInterval\(\(\) => setAnalysisClockNow\(Date\.now\(\)\), 5000\)/)
})

test('step3 short sparse core economy records local evidence and synthesis floors for source-thin characters', () => {
  const harness = buildStep3ShortSparseCoreFloorHarness()
  const result = harness.runShortSparseCoreFloorScenario({
    indexEntry: {
      name: 'Ari',
      label: 'Ari',
      mentionBlockIds: [0, 2],
      sceneIds: ['scene_1', 'scene_2'],
      explicitWardrobeBlockIds: [],
    },
  })

  assert.equal(result.shortScriptCoreEconomy, true)
  const evidenceDiagnostic = result.pipelineState.passDiagnostics.pass_1a_character_evidence.ari
  assert.equal(evidenceDiagnostic.status, 'local_completed')
  assert.equal(evidenceDiagnostic.route, 'character_evidence_short_sparse_floor')
  assert.equal(evidenceDiagnostic.reason, 'short_sparse_no_source_visual_evidence')
  assert.equal(evidenceDiagnostic.apiSkipped, true)
  assert.equal(evidenceDiagnostic.localFloorUsed, true)

  const synthesisDiagnostic = result.pipelineState.passDiagnostics.pass_2_character_synthesis.ari
  assert.equal(synthesisDiagnostic.status, 'local_completed')
  assert.equal(synthesisDiagnostic.route, 'character_synthesis_short_sparse_floor')
  assert.equal(synthesisDiagnostic.reason, 'short_sparse_no_source_backed_synthesis_evidence')
  assert.equal(synthesisDiagnostic.apiSkipped, true)
  assert.equal(synthesisDiagnostic.localFloorUsed, true)
})

test('step3 short sparse core economy keeps explicit wardrobe evidence on a local source floor', () => {
  const harness = buildStep3ShortSparseCoreFloorHarness()
  const indexEntry = {
    name: 'Ari',
    label: 'Ari',
    mentionBlockIds: [0],
    sceneIds: ['scene_1'],
    explicitWardrobeBlockIds: [1],
  }

  assert.equal(harness.shouldUseShortSparseCharacterEvidenceFloor({
    shortScriptCoreEconomy: true,
    indexEntry,
    priorCharacter: null,
  }), true)
  assert.equal(harness.shouldUseShortSparseCharacterSynthesisFloor({
    shortScriptCoreEconomy: true,
    characterEvidence: {
      name: 'Ari',
      removableLayerCandidates: [{ description_en: 'source-backed layer', evidenceBlockIds: [1] }],
    },
  }), false)

  const result = harness.runShortSparseCoreFloorScenario({ indexEntry })
  assert.equal(result.shortScriptCoreEconomy, true)
  const evidenceDiagnostic = result.pipelineState.passDiagnostics.pass_1a_character_evidence.ari
  assert.equal(evidenceDiagnostic.status, 'local_completed')
  assert.equal(evidenceDiagnostic.route, 'character_evidence_short_source_floor')
  assert.equal(evidenceDiagnostic.timeoutMs, 15000)
  assert.equal(evidenceDiagnostic.reason, 'short_script_source_visual_evidence_floor')
  assert.equal(evidenceDiagnostic.apiSkipped, true)
  assert.equal(evidenceDiagnostic.localFloorUsed, true)
  const evidencePayload = result.pipelineState.passOutputs.pass_1a_character_evidence.ari.payload
  assert.equal(evidencePayload.characters[0].removableLayerCandidates[0].sourceEvidenceKind, 'short_script_explicit_visual_block')
  assert.equal(evidencePayload.characters[0].removableLayerCandidates[0].evidenceBlockIds[0], 1)
  const synthesisDiagnostic = result.pipelineState.passDiagnostics.pass_2_character_synthesis.ari
  assert.equal(synthesisDiagnostic.status, 'local_completed')
  assert.equal(synthesisDiagnostic.route, 'character_synthesis_short_sparse_floor')
})

test('step3 short sparse core economy does not use the evidence floor when approved prior authority exists', () => {
  const harness = buildStep3ShortSparseCoreFloorHarness()
  const indexEntry = {
    name: 'Ari',
    label: 'Ari',
    mentionBlockIds: [0],
    sceneIds: ['scene_1'],
    explicitWardrobeBlockIds: [],
  }
  const priorCharacter = {
    name: 'Ari',
    approvedBiometric: 'Approved source-backed biometric authority.',
  }

  assert.equal(harness.hasApprovedCharacterAuthorityAnchor(priorCharacter), true)
  assert.equal(harness.shouldUseShortSparseCharacterEvidenceFloor({
    shortScriptCoreEconomy: true,
    indexEntry,
    priorCharacter,
  }), false)

  const result = harness.runShortSparseCoreFloorScenario({ indexEntry, priorCharacter })
  assert.equal(result.shortScriptCoreEconomy, true)
  assert.equal(result.pipelineState.passDiagnostics?.pass_1a_character_evidence, undefined)
})

test('step3 explicit full API refresh disables short sparse core economy', () => {
  const harness = buildStep3ShortSparseCoreFloorHarness()
  const result = harness.runShortSparseCoreFloorScenario({
    indexEntry: {
      name: 'Ari',
      label: 'Ari',
      mentionBlockIds: [0],
      sceneIds: ['scene_1'],
      explicitWardrobeBlockIds: [],
    },
    options: { forceFullApiRefresh: true },
  })

  assert.equal(result.shortScriptCoreEconomy, false)
  assert.equal(result.pipelineState.passDiagnostics?.pass_1a_character_evidence, undefined)
  assert.equal(result.pipelineState.passDiagnostics?.pass_2_character_synthesis, undefined)
})

test('step3 manual reanalysis bypasses same-script floors but still allows current-script short sparse core economy', () => {
  const harness = buildStep3ShortSparseCoreFloorHarness()
  const result = harness.runShortSparseCoreFloorScenario({
    indexEntry: {
      name: 'Ari',
      label: 'Ari',
      mentionBlockIds: [0],
      sceneIds: ['scene_1'],
      explicitWardrobeBlockIds: [],
    },
    options: {
      trigger: 'manual_reanalysis',
      forceRefresh: true,
      sameScriptPriorAvailable: true,
    },
  })

  assert.equal(result.forceFullApiRefresh, true)
  assert.equal(result.sameScriptCoreFloorEnabled, false)
  assert.equal(result.shortScriptCoreEconomy, true)
  assert.equal(result.pipelineState.passDiagnostics.pass_1a_character_evidence.ari.status, 'local_completed')
  assert.equal(result.pipelineState.passDiagnostics.pass_2_character_synthesis.ari.status, 'local_completed')
})

test('step3 optional review-only passes have timeout and budget skip diagnostics', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  assert.match(source, /STEP3_OPTIONAL_PASS_TIMEOUT_MS/)
  assert.match(source, /STEP3_OPTIONAL_RECOVERY_CHARACTER_LIMIT/)
  assert.match(source, /STEP3_OPTIONAL_RECOVERY_GROUP_LIMIT/)
  assert.match(source, /STEP3_OPTIONAL_CONTRASTIVE_TARGET_LIMIT/)
  assert.match(source, /STEP3_OPTIONAL_PROPOSAL_TARGET_LIMIT/)
  assert.match(source, /STEP3_OPTIONAL_CREATIVE_TARGET_LIMIT/)
  assert.match(source, /STEP3_SHORT_SCRIPT_OPTIONAL_ECONOMY_CHARACTER_LIMIT/)
  assert.match(source, /STEP3_SHORT_SCRIPT_OPTIONAL_ECONOMY_SCENE_LIMIT/)
  assert.match(source, /STEP3_SHORT_SCRIPT_OPTIONAL_ECONOMY_BLOCK_LIMIT/)
  assert.match(source, /STEP3_SHORT_SCRIPT_CORE_ECONOMY_CHARACTER_LIMIT/)
  assert.match(source, /STEP3_SHORT_SCRIPT_CORE_ECONOMY_SCENE_LIMIT/)
  assert.match(source, /STEP3_SHORT_SCRIPT_CORE_ECONOMY_BLOCK_LIMIT/)
  assert.match(source, /recordPassSkipped\(/)
  assert.match(source, /apiSkipped:\s*true/)
  assert.match(source, /skipReason:\s*'optional_budget_exceeded'/)
  assert.match(source, /skipReason:\s*'higher_priority_display_available'/)
  assert.match(source, /skipReason:\s*'short_sparse_no_source_backed_identity_evidence'/)
  assert.match(source, /skipReason:\s*'short_sparse_core_styling_review_floor'/)
  assert.match(source, /forceOptionalRefresh/)
  assert.match(source, /forceRefresh:\s*forceOptionalRefresh/)
  assert.match(source, /shouldDeferStep3OptionalPassesForCoreFailure/)
  assert.match(source, /core_failure_optional_deferred/)
  assert.match(source, /isShortScriptOptionalEconomyEligible/)
  assert.match(source, /shouldSkipShortSparseBiometricRecovery/)
  assert.match(source, /hasUsefulCreativeStylingReviewFloorForOptionalSkip\(creativeContext\)/)
  assert.match(source, /isShortScriptCoreEconomyEligible/)
  assert.match(source, /shouldUseShortSparseCharacterEvidenceFloor/)
  assert.match(source, /shouldUseShortSparseCharacterSynthesisFloor/)
  assert.match(source, /'character_evidence_short_sparse_floor'/)
  assert.match(source, /route:\s*floorRoute/)
  assert.match(source, /'character_evidence_short_source_floor'/)
  assert.match(source, /route:\s*'character_synthesis_short_sparse_floor'/)
  assert.match(source, /분석 중: 인물 증거 간소화/)
  assert.match(source, /분석 중: 인물 시트 간소화/)
  assert.doesNotMatch(source, /Short sparse character evidence floor/)
  assert.doesNotMatch(source, /Short sparse character synthesis floor/)
  assert.match(source, /'short_sparse_no_source_visual_evidence'/)
  assert.match(source, /reason:\s*floorReason/)
  assert.match(source, /'short_script_source_visual_evidence_floor'/)
  assert.match(source, /reason:\s*'short_sparse_no_source_backed_synthesis_evidence'/)
  assert.match(source, /optionalPassesDeferredForCoreFailure\s*=\s*!forceOptionalRefresh\s*&&\s*shouldDeferStep3OptionalPassesForCoreFailure/)
  assert.match(source, /const creativeLaneRunTargets = optionalPassesDeferredForCoreFailure[\s\S]*\?\s*\[\][\s\S]*creativeLaneCharacters\.slice/)
})

test('short sparse optional economy treats useful core styling review as sufficient for creative lane skip', () => {
  const context = buildCreativeStylingGenerationContext({
    name: 'Ari',
    base_styling_core_en: 'Shoulder-length dark hair with grouped masses, a simple fitted long-sleeved top, dark trousers, and flat shoes.',
  }, {
    characterName: 'Ari',
    characterEvidence: {},
    customStyleDescription: 'quiet contemporary style',
  })

  assert.equal(hasUsefulCreativeStylingReviewFloorForOptionalSkip(context), true)

  const weakContext = buildCreativeStylingGenerationContext({
    name: 'Bo',
    base_styling_core_en: 'Styling unobserved.',
  }, {
    characterName: 'Bo',
    characterEvidence: {},
  })

  assert.equal(hasUsefulCreativeStylingReviewFloorForOptionalSkip(weakContext), false)
})

test('step3 optional biometric recovery skips when current review display is already useful', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const availabilityBody = source.slice(
    source.indexOf('function getBiometricReviewAvailabilityText'),
    source.indexOf('function isUsefulBiometricRecoveryReviewText')
  )

  assert.match(source, /function getUsefulBiometricRecoveryReviewAvailability/)
  assert.match(availabilityBody, /getCharacterSheetAuthorityReviewBiometricDisplay\(character\)/)
  assert.doesNotMatch(availabilityBody, /getCharacterSheetReviewBiometricDisplay\(character\)/)
  assert.match(source, /normalizeBiometricReviewOnlyDisplayArtifacts\(text\)/)
  assert.match(source, /hasBiometricReviewDisplayHygieneIssue\(normalized\)/)
  assert.match(source, /same_script_authority_review_display/)
  assert.match(source, /same_script_biometric_creative_draft/)
  assert.match(source, /recordBiometricRecoverySkippedForReview/)
  assert.match(source, /skipReason:\s*'higher_priority_display_available'/)
  assert.match(source, /skipSource/)
  assert.match(source, /priorScriptHash:\s*priorStep3CacheMetadata\?\.scriptHash\s*\|\|\s*''/)
  assert.match(source, /sourceScriptHash:\s*creativeDraftScriptHash/)
  assert.match(source, /shouldRunRecovery\s*&&\s*!forceOptionalRefresh\s*&&\s*primaryRecoveryReviewAvailability\?\.hasUsefulReview/)
  assert.match(source, /!forceOptionalRefresh\s*&&\s*contrastiveRecoveryReviewAvailability\?\.hasUsefulReview/)
  assert.match(source, /apiCall:\s*false/)
})

test('saved sermon David fixture has non-empty review displays while approved fields stay blank', () => {
  const fixturePath = 'D:\\06_project\\ai-storyboard-studio\\local_project_saves\\storyboard_sermon_david.json'
  if (!existsSync(fixturePath)) return
  const project = JSON.parse(readFileSync(fixturePath, 'utf8'))
  const runRecords = project?.step3AnalysisState?.runRecords || []
  const latestRun = runRecords[runRecords.length - 1] || {}

  assert.equal(latestRun.finalCharacterCount, 3)
  assert.equal(latestRun.finalLocationCount, 6)
  assert.equal(latestRun.finalPropCount, 0)
  assert.ok(Number.isFinite(latestRun.timeoutCount || 0))
  assert.ok(Number.isFinite(latestRun.optionalApiCallCount || 0))

  const characters = project.characters || []
  assert.ok(characters.length >= 3)
  assert.ok(characters.some((character) => getCharacterSheetReviewBiometricDisplay(character)))
  characters.forEach((character) => {
    assert.equal(character?.characterSheetAuthorityV2?.biometric?.selectedValue || '', '')
    assert.equal(character?.characterSheetAuthorityV2?.styling?.selectedValue || '', '')
    assert.equal(character?.characterSheetAuthorityV2?.approvedPrompt?.biometric || '', '')
    assert.equal(character?.characterSheetAuthorityV2?.approvedPrompt?.styling || '', '')
    assert.equal(character?.characterSheetAuthorityV2?.legacyFields?.biometric_description_en || '', '')
    assert.equal(character?.characterSheetAuthorityV2?.legacyFields?.base_styling_core_en || '', '')
  })
})

test('location visual drafts stay review-only and do not enter Step5 or render state', () => {
  const draftText = 'DRAFT_ONLY_LOCATION_VISUAL_RICHNESS_SHOULD_NOT_RENDER'
  const project = createProject({
    locations: [{
      id: 'loc_compact_hall',
      name: 'Compact Hall',
      description: 'Compact source-backed hall anchor.',
      sourceBlockIds: [0],
      sourcePass: 'pass_1b_world_locations',
      route: 'world_locations_full',
    }],
    step3AnalysisState: {
      candidateDiagnostics: {
        worldEvidenceInput: {
          locationVisualDrafts: [{
            locationId: 'loc_compact_hall',
            locationName: 'Compact Hall',
            sourceLocationName: 'Compact Hall',
            sourceBlockIds: [0],
            sceneIds: ['scene_1'],
            draftText,
            authorityLevel: 'review_only',
            candidateStatus: 'draft_only',
            sourceKind: 'source_context_visual_draft',
            sourcePass: 'pass_1b_world_locations',
            route: 'location_visual_draft_deterministic_read_path',
          }],
        },
      },
    },
    scenes: [createScene({
      id: 'scene_1',
      text: 'A figure waits in the compact hall.',
      setting: 'Compact Hall',
      visualPromptSeed: 'A figure waits in the compact hall.',
      authorityStatus: 'authoritative',
    })],
  })

  const recomputed = recomputeProjectRenderStates(project)
  const scene = recomputed.scenes[0]
  const renderStateText = JSON.stringify(scene.render_state)
  assert.doesNotMatch(renderStateText, /locationVisualDrafts|DRAFT_ONLY_LOCATION_VISUAL_RICHNESS_SHOULD_NOT_RENDER/)

  const renderPackage = buildSceneRenderPackage(scene, { ...project, scenes: [scene] })
  assert.match(renderPackage.basePrompt, /SETTING: Compact source-backed hall anchor\./)
  assert.doesNotMatch(renderPackage.basePrompt, /locationVisualDrafts|DRAFT_ONLY_LOCATION_VISUAL_RICHNESS_SHOULD_NOT_RENDER/)
  assert.doesNotMatch(renderPackage.apiPrompt, /locationVisualDrafts|DRAFT_ONLY_LOCATION_VISUAL_RICHNESS_SHOULD_NOT_RENDER/)
})

test('location visual draft builder preserves final location anchors while creating review-only metadata', () => {
  const finalLocations = [{
    id: 'loc_glasshouse',
    name: 'Glasshouse Workshop',
    description: 'Compact source-backed workshop anchor.',
    sceneIds: ['scene_workshop'],
    sourceBlockIds: [4],
    sourcePass: 'pass_1b_world_locations',
    route: 'world_locations_full',
  }]
  const drafts = buildLocationVisualDraftsFromLocationAnchors({
    locations: finalLocations,
    sceneBoundedEvidencePackets: [{
      sceneId: 'scene_workshop',
      blockIds: [4],
      text: 'In a rain-spotted glasshouse workshop, a mechanic studies parts beneath suspended work lamps.',
    }],
  })

  assert.equal(finalLocations[0].description, 'Compact source-backed workshop anchor.')
  assert.equal(drafts.length, 1)
  assert.equal(drafts[0].locationId, 'loc_glasshouse')
  assert.equal(drafts[0].sourceLocationName, 'Glasshouse Workshop')
  assert.equal(drafts[0].authorityLevel, 'review_only')
  assert.equal(drafts[0].candidateStatus, 'draft_only')
  assert.equal(drafts[0].sourceKind, 'source_context_visual_draft')
  assert.equal(drafts[0].route, 'location_visual_draft_deterministic_read_path')
  assert.match(drafts[0].draftText, /review-only visual draft|rain-spotted glasshouse workshop|suspended work lamps/i)
})

test('Step3 UI source exposes Korean review-only location visual draft guard', () => {
  const source = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\components\\Step3Analysis.jsx', 'utf8')
  const renderSource = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\utils\\renderState.js', 'utf8')
  const promptSource = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\utils\\step5PromptComposer.js', 'utf8')
  const authoritySource = readFileSync('D:\\06_project\\ai-storyboard-studio\\src\\utils\\characterSheetAuthorityV2.js', 'utf8')
  const worldPanelSource = source.slice(
    source.indexOf('function WorldDiagnosticsPanel'),
    source.indexOf('const STEP3_REVIEW_UI_LABELS')
  )
  const renderCandidateVisibleSource = worldPanelSource.slice(
    worldPanelSource.indexOf('const renderCandidate ='),
    worldPanelSource.indexOf('{asArray(candidate?.sourceCandidates).length > 1')
  )
  const traceDetailsSource = source.slice(
    source.indexOf('function WorldSourceTraceDetails'),
    source.indexOf('function WorldDiagnosticsPanel')
  )

  assert.match(source, /검토용 장소 시각 초안/)
  assert.match(source, /최종 장소 설명이 아니라, 장면화할 때 참고할 검토용 시각 아이디어입니다/)
  assert.match(source, /카드에는 1~2줄만 보이고 전체 초안은 접힘 영역에서 확인합니다/)
  assert.doesNotMatch(worldPanelSource, /review-only 후보/)
  assert.match(source, /candidate\?\.draftText/)
  assert.match(source, /function getWorldCandidateStatusLabel/)
  assert.match(source, /normalized === 'draft_only'\) return '검토용 초안'/)
  assert.match(source, /normalized === 'review_candidate'\) return '검토 후보'/)
  assert.match(source, /normalized === 'diagnostic_only'\) return '진단\/검토용'/)
  assert.match(source, /getWorldCandidateStatusLabel\(candidate\?\.candidateStatus\)/)
  assert.doesNotMatch(source, /<ReviewStatusBadge tone="draft">\{candidate\.candidateStatus\}<\/ReviewStatusBadge>/)
  assert.doesNotMatch(renderCandidateVisibleSource, /draft_only|diagnostic_only|candidateRole:|sourceBlockIds:|sourcePass:|route:/)
  assert.match(traceDetailsSource, /candidateRole:/)
  assert.match(traceDetailsSource, /candidateStatus:/)
  assert.match(source, /function groupWorldReviewCandidatesForDisplay/)
  assert.match(source, /const groupedWorldReviewCandidates = groupWorldReviewCandidatesForDisplay\(worldReviewCandidates\)\.slice\(0, 12\)/)
  assert.match(source, /const groupedWorldEntityCandidates = groupWorldReviewCandidatesForDisplay\(worldEntityCandidates\)\.slice\(0, 12\)/)
  assert.match(source, /const groupedEquipmentReviewCandidates = groupWorldReviewCandidatesForDisplay\(equipmentReviewCandidates\)\.slice\(0, 12\)/)
  assert.match(source, /function buildWorldDiagnosticsHandoffSummary/)
  assert.match(source, /function getWorldDiagnosticsHandoffLane/)
  assert.match(source, /\uBC18\uBCF5 \uADFC\uAC70 \{candidate\.groupCount\}\uAC1C/)
  assert.match(source, /finalPropCount=\{props\.length\}/)
  assert.match(source, /const reviewCandidateCount = handoffDisplayCandidates\.length \+ storyActors\.length/)
  assert.match(source, /const equipmentCandidateCount = portableEquipmentDiagnostics\.length \+ wornEquipmentDiagnostics\.length/)
  assert.match(source, /\uCD5C\uC885 \uC18C\uD488 \{finalPropCount\}\uAC1C/)
  assert.match(source, /\uAC80\uD1A0 \uD6C4\uBCF4 \{reviewCandidateCount\}\uAC1C/)
  assert.match(source, /\uC7A5\uC18C \uC2DC\uAC01 \uCD08\uC548 \{locationVisualDrafts\.length\}\uAC1C/)
  assert.match(source, /\uB3D9\uBB3C\/\uC0DD\uBB3C \uD6C4\uBCF4 \{animalCreatureDiagnostics\.length\}\uAC1C/)
  assert.match(source, /\uC7A5\uBE44\/\uBB34\uAE30 \uD6C4\uBCF4 \{equipmentCandidateCount\}\uAC1C/)
  assert.match(source, /\uC0C1\uC138 \uD6C4\uBCF4\uC640 \uC6D0\uBB38 \uCD94\uC801\uC740 \uAC01 \uC811\uD798 \uC601\uC5ED\uC5D0\uC11C \uD655\uC778\uD569\uB2C8\uB2E4/)
  assert.match(source, /\uC2DC\uAC01\uD654 \uCC38\uACE0 \uCD08\uC548/)
  assert.match(source, /\uC601\uBB38 \uCD08\uC548/)
  assert.match(source, /\uC804\uCCB4 \uCD08\uC548 \uBCF4\uAE30/)
  assert.match(source, /\uAC80\uD1A0\uC6A9 \uC2DC\uAC01 \uC544\uC774\uB514\uC5B4/)
  assert.doesNotMatch(source, /\uAC80\uD1A0\uC6A9 \uCD08\uC548 \uC6D0\uBB38|\uC804\uCCB4 \uC6D0\uBB38 \uBCF4\uAE30|\uC6D0\uBB38 \uADFC\uAC70 \uAE30\uBC18 \uC2DC\uAC01\uD654 \uD6C4\uBCF4/)
  assert.match(source, /<details className="rounded-lg border border-gray-800 bg-black\/20">/)
  assert.match(source, /<ReviewStatusBadge tone="neutral">\{candidates\.length\}\uAC1C<\/ReviewStatusBadge>/)
  assert.match(source, /\uAC80\uD1A0\uC6A9 \uC18C\uD488\/\uC7A5\uBE44 \uD6C4\uBCF4/)
  assert.match(source, /\uD734\uB300 \uC7A5\uBE44\/\uBB34\uAE30 \uC9C4\uB2E8/)
  assert.match(source, /\uCC29\uC6A9 \uC7A5\uBE44 \uC9C4\uB2E8/)
  assert.match(source, /\uC138\uD2B8\uB4DC\uB808\uC2F1\/\uAD6C\uC870\uBB3C \uC9C4\uB2E8/)
  assert.match(source, /\uB3D9\uBB3C\/\uC0DD\uBB3C \uAC80\uD1A0 \uD6C4\uBCF4/)
  assert.match(source, /\uCD5C\uC885 \uC18C\uD488 0\uAC1C/)
  assert.match(source, /\uAC80\uD1A0\uC6A9 \uD6C4\uBCF4\uB294 \uC704 \uC9C4\uB2E8 \uD328\uB110/)
  assert.doesNotMatch(source, /\uC6D4\uB4DC \{worldReviewCandidates\.length \+ worldEntityCandidates\.length\}/)
  assert.doesNotMatch(source, /\uAC80\uD1A0\uC6A9 \uD6C4\uBCF4 \uC788\uC74C/)
  assert.match(source, /\uAC19\uC740 \uD6C4\uBCF4\uAC00 \uC5EC\uB7EC \uC6D0\uBB38 \uADFC\uAC70\uC5D0\uC11C \uBC18\uBCF5 \uAC10\uC9C0\uB418\uC5C8\uC2B5\uB2C8\uB2E4/)
  assert.match(source, /WorldGroupedSourceTraceDetails/)
  assert.match(source, /\uADFC\uAC70 \{index \+ 1\}/)
  assert.match(source, /sourceCandidates\.push\(candidate\)/)
  assert.match(source, /const candidateStatus = compactDisplayText\(item\.candidateStatus \|\| item\.reviewStatus \|\| ''\)/)
  assert.match(source, /<div>candidateStatus: \{candidateStatus \|\| '-'\}<\/div>/)
  assert.match(source, /WorldSourceTraceDetails/)
  assert.doesNotMatch(renderSource, /locationVisualDrafts/)
  assert.doesNotMatch(promptSource, /locationVisualDrafts/)
  assert.doesNotMatch(authoritySource, /locationVisualDrafts/)
})

let failures = 0

for (const { name, fn } of tests) {
  try {
    fn()
    console.log(`PASS ${name}`)
  } catch (error) {
    failures += 1
    console.error(`FAIL ${name}`)
    console.error(error)
  }
}

if (failures > 0) {
  console.error(`\n${failures} validation fixture test(s) failed.`)
  process.exit(1)
}

console.log(`\nAll ${tests.length} validation fixture test(s) passed.`)
