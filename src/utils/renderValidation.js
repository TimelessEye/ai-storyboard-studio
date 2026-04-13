import { analyzePhysicalInteractions, analyzeSceneTextEncoding, matchesSceneCandidate } from './propReferenceResolution.js'
import { getContinuityRuleContract } from './continuityRuleContracts.js'
import {
  buildEffectivePromptContext,
  buildPromptContextSourceSummary,
  buildSceneReviewRequiredFields,
  detectCastHintCorruption,
  detectSoftEnvironmentCorruption,
  getMissingSoftMetadataFields,
  inferSceneRefreshStatus,
  isAuthoritativeScene,
  sceneHasText,
  shouldEscalateRepeatedRefreshFailure,
} from './sceneWorkflow.js'
import {
  matchesActivationContinuityModeValue,
  matchesActivationLocationValue,
  matchesActivationTimeValue,
  normalizeContinuityModeId,
  normalizeVariantActivationEvidence,
} from './variantPolicy.js'

const CONTENT_PROP_KINDS = new Set(['photo', 'document', 'book', 'sign', 'screen', 'poster'])
const FRONT_VISIBLE_FACES = new Set(['toward_camera', 'on_surface_face_up'])
const VALID_FACE_VALUES = new Set([
  'toward_camera',
  'away_from_camera',
  'on_surface_face_up',
  'on_surface_face_down',
  'edge_on',
])

const CONTENT_REVEAL_RE = /\b(read(?:ing|s)?|look(?:ing|s)? at|glance(?:s|d|ing)? at|stare(?:s|d)? at|examin(?:e|es|ed|ing)|stud(?:y|ies|ied|ying)|show(?:s|ing|ed)?|reveal(?:s|ed|ing)|recogniz(?:e|es|ed|ing)|identify|identified|readable|visible|display(?:s|ed|ing)?)\b/i
const WARDROBE_SPECIFICITY_RE = /\b(cardigan|dress|one[- ]piece|skirt|pants|trousers|jeans|coat|jacket|shirt|blouse|hoodie|sweater|uniform|robe|apron|boots|sandals|shoes|top)\b/i
const WARDROBE_SCENE_CUE_RE = /\b(cardigan|dress|one[- ]piece|skirt|pants|trousers|jeans|coat|jacket|shirt|blouse|hoodie|sweater|uniform|robe|apron|boots|sandals|shoes|top)\b|가디건|원피스|바지|치마|드레스|코트|자켓|재킷|셔츠|블라우스|니트|후드|원피스|상의|하의/i

const HAIR_ANCHOR_RE = /\b(hair|hairstyle|bob|braid|ponytail|bangs|fringe|bun|wavy|curly|straight|layered|shoulder-length|long hair|short hair)\b/i
const SILHOUETTE_ANCHOR_RE = /\b(silhouette|a-line|fitted|loose|tailored|slim|oversized|midi|maxi|ankle-length|waistline|hemline|straight-cut|flared|pleated)\b/i
const OUTERWEAR_LAYER_RE = /\b(cardigan|coat|jacket|blazer|hoodie|sweater|scarf|shawl|cloak|apron|vest|parka|outerwear)\b/i
const EXPLICIT_WARDROBE_STATE_RE = /\b(puts? on|takes? off|wears? over|removes?|throws? on|pulls? on|slips? on|buttons?|unzips?|drapes?|wraps?|걸치|벗|입고|갈아입|집어 들|걸쳐)\b/i

const TAXONOMY_STOP_WORDS = new Set(['a', 'an', 'and', 'her', 'his', 'the', 'with', 'simple', 'soft', 'long', 'short'])

const WARNING_CLASSIFICATION_BY_CODE = Object.freeze({
  'scene.context.cast_hint_corruption': 'parser ingress bug',
  'scene.context.soft_fallback_applied': 'parser ingress bug',
  'scene.context.refresh_failure_repeated': 'presentation noise',
  'rule.variant.activation': 'variant contract mismatch',
  'variant.activation.evidence_missing': 'variant contract mismatch',
  'character.variant.scene_conflict_possible': 'variant contract mismatch',
  'prompt.appearance.parity_mismatch': 'prompt/state parity',
  'character.wardrobe.authority_mismatch': 'authoring/authority mismatch',
  'character.base_style.hair_underspecified': 'authoring/authority mismatch',
  'character.base_style.silhouette_underspecified': 'authoring/authority mismatch',
  'character.base_style.outerwear_overpromoted': 'authoring/authority mismatch',
  'character.default_outfit.explicit_state_conflict': 'authoring/authority mismatch',
  'scene.persistence.snapshot_stale': 'persistence drift',
  'scene.persistence.snapshot_untracked': 'persistence drift',
})

export const INTERNAL_ONLY_WARNING_CODES = Object.freeze([
  'scene.context.cast_hint_corruption',
  'scene.context.soft_fallback_applied',
  'scene.context.refresh_failed',
  'scene.context.refresh_failure_repeated',
  'scene.context.seed_rebuilt',
  'prompt.seed.fallback_used',
  'rule.variant.activation',
  'variant.activation.evidence_missing',
  'character.variant.scene_conflict_possible',
  'prop.visibility.pending_canon',
  'prop.carrier.state_incomplete',
  'prop.class.policy_mismatch',
  'relation.staging.missing',
  'rule.staging.anchor',
  'prompt.appearance.parity_mismatch',
  'character.wardrobe.authority_mismatch',
  'character.base_style.hair_underspecified',
  'character.base_style.silhouette_underspecified',
  'character.base_style.outerwear_overpromoted',
  'character.default_outfit.explicit_state_conflict',
  'scene.persistence.snapshot_stale',
  'scene.persistence.snapshot_untracked',
])

const TECHNICAL_INFO_WARNING_CODES = new Set([
  'scene.context.soft_metadata_missing',
])

function uniqueById(items = []) {
  const seen = new Set()
  return items.filter((item) => {
    const key = normalizeText(item?.id || item?.label)
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function asArray(value) {
  if (!value) return []
  return Array.isArray(value) ? value.filter(Boolean) : [value].filter(Boolean)
}

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function getAuthoritySignature(scene) {
  return normalizeText(scene?.render_state?.derivedCaches?.authoritySignature)
}

function getHistoricalPromptSnapshot(scene) {
  const snapshot = scene?.historicalPromptSnapshot
  if (snapshot && typeof snapshot === 'object') {
    return {
      prompt: normalizeText(snapshot.prompt),
      authoritySignature: normalizeText(snapshot.authoritySignature),
      promptSource: normalizeText(snapshot.promptSource),
    }
  }
  if (scene?.promptUserEdited) {
    return {
      prompt: '',
      authoritySignature: '',
      promptSource: '',
    }
  }
  return {
    prompt: normalizeText(scene?.prompt),
    authoritySignature: '',
    promptSource: scene?.promptUserEdited ? 'manual_note' : 'legacy_snapshot',
  }
}

function layerTokensFromDescription(layer = {}) {
  return normalizeText(layer?.description_en || layer?.layer_id || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token && !TAXONOMY_STOP_WORDS.has(token))
}

function buildWardrobeAuthorityCorpus(scene, character) {
  return [
    scene?.text,
    scene?.wardrobeContinuity,
    getHistoricalPromptSnapshot(scene).prompt,
    scene?.render_state?.derivedCaches?.visualPromptSeed,
  ].map((value) => normalizeText(value).toLowerCase()).filter(Boolean).join('\n')
}

function authoritativeAppearanceIncludesLayer(character, state, layer) {
  const layerTokens = layerTokensFromDescription(layer)
  if (layerTokens.length === 0) return false
  const authorityText = [
    state?.baseAppearanceInit,
    state?.resolvedAppearanceState,
    state?.activeVariantDelta,
    character?.default_outfit_state_en,
  ].map((value) => normalizeText(value).toLowerCase()).filter(Boolean).join('\n')
  return layerTokens.some((token) => authorityText.includes(token))
}

function normalizeLowerSet(values) {
  return new Set(
    asArray(values)
      .map((value) => normalizeText(value).toLowerCase())
      .filter(Boolean)
  )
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

function buildSceneBoundaryKey(scene) {
  const environment = scene?.render_state?.environment || {}
  const locationId = normalizeText(environment.locationId || scene?.setting)
  const spatialGroupId = normalizeText(environment.spatialGroupId || scene?.spatialGroupId)

  if (locationId && spatialGroupId) return `location:${locationId}|space:${spatialGroupId}`
  if (spatialGroupId) return `space:${spatialGroupId}`
  if (locationId) return `location:${locationId}`
  return 'boundary:unknown'
}

function sceneBoundaryChanged(previousScene, scene) {
  if (!previousScene) return false
  return buildSceneBoundaryKey(previousScene) !== buildSceneBoundaryKey(scene)
}

function normalizeSceneGroupId(scene) {
  return normalizeText(scene?.sceneGroupId || scene?.scene_group_id)
}

function scenesShareContinuityGroup(previousScene, scene) {
  const previousGroup = normalizeSceneGroupId(previousScene)
  const currentGroup = normalizeSceneGroupId(scene)
  return Boolean(previousGroup) && previousGroup === currentGroup
}

function getVariantActivationEvidence(variant) {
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

function hasActivationEvidence(variant) {
  const evidence = getVariantActivationEvidence(variant)
  return (
    evidence.locationIds.size > 0
    || evidence.timeOfDay.size > 0
    || evidence.keywords.size > 0
    || evidence.continuityModes.size > 0
    || evidence.priority !== 0
  )
}

function sceneIncludesCharacter(scene, character) {
  const selectedCharacters = Array.isArray(scene?.characters) ? scene.characters : []
  const assignments = (scene?.variant_assignments && typeof scene.variant_assignments === 'object')
    ? scene.variant_assignments
    : {}

  return (
    selectedCharacters.includes(character?.name)
    || selectedCharacters.includes(character?.id)
    || Boolean(assignments?.[character?.id] || assignments?.[character?.name])
  )
}

function matchesActivationLocation(evidence, scene) {
  if (evidence.locationIds.size === 0) return false
  return Array.from(evidence.locationIds).some((candidate) => matchesActivationLocationValue(scene?.setting, candidate))
}

function matchesActivationTime(evidence, scene) {
  if (evidence.timeOfDay.size === 0) return false
  return Array.from(evidence.timeOfDay).some((candidate) => matchesActivationTimeValue(scene?.timeOfDay, candidate))
}

function matchesContinuityModeHint(evidence, scene) {
  if (evidence.continuityModes.size === 0) return false
  const continuityMode = normalizeContinuityModeId(scene?.continuityMode)
  if (!continuityMode) return false
  return Array.from(evidence.continuityModes).some((candidate) => matchesActivationContinuityModeValue(continuityMode, candidate))
}

export function buildCharacterVariantContractAudit(character, scenes = []) {
  const relevantScenes = (Array.isArray(scenes) ? scenes : []).filter((scene) => sceneIncludesCharacter(scene, character))

  return {
    characterId: character?.id || character?.name || '',
    characterName: character?.name || '',
    variants: (Array.isArray(character?.variants) ? character.variants : [])
      .filter(isMeaningfulVariant)
      .map((variant) => {
        const evidence = getVariantActivationEvidence(variant)
        const explicitAssignmentScenes = relevantScenes
          .map((scene, index) => {
            const assignments = (scene?.variant_assignments && typeof scene.variant_assignments === 'object')
              ? scene.variant_assignments
              : {}
            const assignedVariantId = assignments[character?.id] || assignments[character?.name] || ''
            if (assignedVariantId !== variant.variant_id) return null
            return {
              sceneId: normalizeText(scene?.id || scene?.scene_id) || `scene_${index + 1}`,
              sceneLabel: getSceneLabel(scene, index),
            }
          })
          .filter(Boolean)

        const topLevelMatchScenes = relevantScenes
          .map((scene, index) => ({
            sceneId: normalizeText(scene?.id || scene?.scene_id) || `scene_${index + 1}`,
            sceneLabel: getSceneLabel(scene, index),
            locationMatch: matchesActivationLocation(evidence, scene),
            timeMatch: matchesActivationTime(evidence, scene),
          }))
          .filter((entry) => entry.locationMatch || entry.timeMatch)

        const continuityModeScenes = relevantScenes
          .map((scene, index) => {
            if (!matchesContinuityModeHint(evidence, scene)) return null
            return {
              sceneId: normalizeText(scene?.id || scene?.scene_id) || `scene_${index + 1}`,
              sceneLabel: getSceneLabel(scene, index),
            }
          })
          .filter(Boolean)

        const hasEvidence = hasActivationEvidence(variant)
        const explicitAssignment = explicitAssignmentScenes.length > 0
        const hasTopLevelAuthorityMatch = topLevelMatchScenes.length > 0
        const hasUsableContinuityMode = continuityModeScenes.length > 0
        const activatable = explicitAssignment || (hasEvidence && hasTopLevelAuthorityMatch) || hasUsableContinuityMode

        return {
          variantId: variant?.variant_id || '',
          variantName: variant?.variant_name || '',
          explicitAssignment,
          explicitAssignmentScenes,
          hasActivationEvidence: hasEvidence,
          hasTopLevelAuthorityMatch,
          topLevelMatchScenes,
          hasUsableContinuityMode,
          continuityModeScenes,
          verdict: activatable ? 'activatable' : 'non-activatable',
        }
      }),
  }
}

export function buildProjectVariantContractAudits(projectData) {
  const characters = Array.isArray(projectData?.characters) ? projectData.characters : []
  const scenes = Array.isArray(projectData?.scenes) ? projectData.scenes : []
  return characters
    .filter((character) => Array.isArray(character?.variants) && character.variants.some(isMeaningfulVariant))
    .map((character) => buildCharacterVariantContractAudit(character, scenes))
}

export function classifyWarningIssue(issue) {
  return WARNING_CLASSIFICATION_BY_CODE[issue?.code] || 'other'
}

function buildGroupedWarningMessage(code, count, sceneLabels = []) {
  const labels = sceneLabels.slice(0, 6).join(', ')
  switch (code) {
    case 'scene.context.cast_hint_corruption':
      return `Cast-hint parser corruption repeated across ${count} scenes${labels ? `: ${labels}` : ''}.`
    case 'scene.context.soft_fallback_applied':
      return `Prompt-only fallback context repeated across ${count} scenes${labels ? `: ${labels}` : ''}.`
    case 'scene.context.refresh_failure_repeated':
      return `The same scene-context refresh failure signature repeated across ${count} scenes${labels ? `: ${labels}` : ''}.`
    case 'rule.variant.activation':
      return `Variant activation contract warnings repeated across ${count} scenes${labels ? `: ${labels}` : ''}.`
    case 'prompt.appearance.parity_mismatch':
      return `Prompt/state parity warnings repeated across ${count} scenes${labels ? `: ${labels}` : ''}.`
    default:
      return `${count} scenes repeat warning code "${code}"${labels ? `: ${labels}` : ''}.`
  }
}

export function buildGroupedSceneWarningSummary(issues = []) {
  const groups = new Map()
  ;(Array.isArray(issues) ? issues : [])
    .filter((issue) => issue?.severity === 'warning' && !issue?.blocking)
    .forEach((issue) => {
      const key = issue.code || 'warning'
      const group = groups.get(key) || {
        code: key,
        classification: classifyWarningIssue(issue),
        count: 0,
        sceneIds: [],
        sceneLabels: [],
        exampleMessage: issue.message || '',
      }
      group.count += 1
      if (issue.sceneId && !group.sceneIds.includes(issue.sceneId)) group.sceneIds.push(issue.sceneId)
      if (issue.sceneLabel && !group.sceneLabels.includes(issue.sceneLabel)) group.sceneLabels.push(issue.sceneLabel)
      groups.set(key, group)
    })

  return Array.from(groups.values())
    .filter((group) => group.count > 1)
    .map((group) => ({
      ...group,
      groupedMessage: buildGroupedWarningMessage(group.code, group.count, group.sceneLabels),
    }))
    .sort((left, right) => right.count - left.count || left.code.localeCompare(right.code))
}

export function isInternalOnlyWarningIssue(issue) {
  return INTERNAL_ONLY_WARNING_CODES.includes(issue?.code)
}

export function isUserHiddenDiagnosticIssue(issue) {
  return isInternalOnlyWarningIssue(issue) || TECHNICAL_INFO_WARNING_CODES.has(issue?.code)
}

function buildSceneUserFacingInfoItems(scene, warnings = []) {
  const codes = new Set((Array.isArray(warnings) ? warnings : []).map((issue) => issue?.code).filter(Boolean))
  const items = []

  if (
    codes.has('scene.context.soft_metadata_missing')
    || codes.has('scene.context.soft_fallback_applied')
    || codes.has('scene.context.cast_hint_corruption')
  ) {
    items.push({
      id: 'auto-scene-context',
      tone: 'info',
      label: '장면 정보 일부를 자동 보완하여 진행합니다.',
      detail: '시간대, 배경감, 샷 정보 같은 연출 맥락은 자동 해석 결과를 우선 사용합니다.',
    })
  }

  if (
    codes.has('rule.variant.activation')
    || codes.has('variant.activation.evidence_missing')
    || codes.has('character.variant.scene_conflict_possible')
  ) {
    items.push({
      id: 'base-style-fallback',
      tone: 'info',
      label: '기본 의상으로 진행 중입니다.',
      detail: '장면별 의상 변형이 확정되지 않은 경우 기본 의상 기준으로 계속 진행합니다.',
    })
  }

  if (!isAuthoritativeScene(scene) && sceneHasText(scene)) {
    items.push({
      id: 'suggestion-only-scene',
      tone: 'warning',
      label: '이 장면은 아직 확정 전 초안입니다.',
      detail: 'Step4의 최종 장면 정리를 다시 실행하면 확정 상태로 승격할 수 있습니다.',
    })
  }

  return uniqueById(items)
}

export function buildProjectUserFacingInfoSummary(projectData, report = null) {
  const validationReport = report || buildProjectValidationReport(projectData)
  const infoItems = []
  const issues = Array.isArray(validationReport?.issues) ? validationReport.issues : []
  const variantAudits = Array.isArray(validationReport?.variantAudits) ? validationReport.variantAudits : []

  const autoSceneContextScenes = Array.from(new Set(
    issues
      .filter((issue) => (
        issue?.code === 'scene.context.soft_metadata_missing'
        || issue?.code === 'scene.context.soft_fallback_applied'
        || issue?.code === 'scene.context.cast_hint_corruption'
      ))
      .map((issue) => issue.sceneLabel || issue.sceneId)
      .filter(Boolean)
  ))
  if (autoSceneContextScenes.length > 0) {
    infoItems.push({
      id: 'project-auto-scene-context',
      tone: 'info',
      label: '일부 장면 정보는 자동 보완하여 진행합니다.',
      detail: autoSceneContextScenes.join(', '),
    })
  }

  const fallbackCharacters = variantAudits
    .filter((audit) => (audit.variants || []).some((variant) => variant.verdict === 'non-activatable'))
    .map((audit) => audit.characterName)
    .filter(Boolean)
  if (fallbackCharacters.length > 0) {
    infoItems.push({
      id: 'project-base-style-fallback',
      tone: 'info',
      label: '일부 캐릭터는 기본 의상으로 진행합니다.',
      detail: Array.from(new Set(fallbackCharacters)).join(', '),
    })
  }

  return uniqueById(infoItems)
}

function getBaseStylingCore(character) {
  return normalizeText(character?.base_styling_core_en || character?.styling_description_en || '')
}

function isNonActivatableVariantDraft(variant) {
  return Boolean(normalizeText(variant?.description_en)) && !hasActivationEvidence(variant)
}

function isMeaningfulVariant(variant) {
  return Boolean(
    normalizeText(variant?.variant_name)
    || normalizeText(variant?.description_en)
    || normalizeText(variant?.reference_image)
  )
}

function getSceneLabel(scene, index = null) {
  if (normalizeText(scene?.title)) return scene.title.trim()
  if (normalizeText(scene?.id)) return scene.id.trim()
  if (normalizeText(scene?.scene_id)) return scene.scene_id.trim()
  if (typeof index === 'number') return `Scene ${index + 1}`
  return 'Scene'
}

function hasExplicitSceneBreak(scene) {
  return Boolean(scene?.explicitBreak || scene?.continuityBreak === true)
}

function makeIssue({
  code,
  severity,
  entityType,
  entityId,
  field,
  message,
  evidenceSource = '',
  suggestedAction = '',
}) {
  return {
    code,
    severity,
    entityType,
    entityId,
    field,
    message,
    blocking: severity === 'error',
    evidenceSource,
    suggestedAction,
  }
}

function createValidationRecord(issues = [], extra = {}) {
  const summary = summarizeIssues(issues)
  return {
    status: summary.status,
    issues,
    summary: {
      errorCount: summary.errorCount,
      warningCount: summary.warningCount,
      infoCount: summary.infoCount,
    },
    ...extra,
  }
}

function summarizeIssues(issues = []) {
  const summary = issues.reduce((acc, issue) => {
    if (issue?.severity === 'error') acc.errorCount += 1
    else if (issue?.severity === 'warning') acc.warningCount += 1
    else acc.infoCount += 1
    return acc
  }, { errorCount: 0, warningCount: 0, infoCount: 0 })

  return {
    ...summary,
    status: summary.errorCount > 0
      ? 'error'
      : (summary.warningCount > 0 ? 'warning' : 'ok'),
  }
}

function propTextCandidates(prop) {
  return [prop?.name, ...(prop?.aliases || [])]
    .map(normalizeText)
    .filter(Boolean)
}

function sceneMentionsProp(scene, prop) {
  const sceneText = normalizeText(scene?.text)
  if (!sceneText) return false
  return propTextCandidates(prop).some((candidate) => matchesSceneCandidate(sceneText, candidate))
}

function characterTextCandidates(character) {
  return [character?.name, character?.id, ...(character?.aliases || [])]
    .map(normalizeText)
    .filter(Boolean)
}

function sceneMentionsCharacter(scene, character) {
  const sceneText = normalizeText(scene?.text)
  if (!sceneText) return false
  return characterTextCandidates(character).some((candidate) => matchesSceneCandidate(sceneText, candidate))
}

function sceneContainsWardrobeCueForCharacter(scene, character) {
  const sceneText = normalizeText(scene?.text)
  if (!sceneText) return false
  if (!sceneMentionsCharacter(scene, character)) return false
  return WARDROBE_SCENE_CUE_RE.test(sceneText)
}

function hasWardrobeSpecificity(description) {
  return WARDROBE_SPECIFICITY_RE.test(normalizeText(description))
}

function hasHairAnchor(description) {
  return HAIR_ANCHOR_RE.test(normalizeText(description))
}

function hasSilhouetteAnchor(description) {
  return SILHOUETTE_ANCHOR_RE.test(normalizeText(description))
}

function hasOuterwearAnchor(description) {
  return OUTERWEAR_LAYER_RE.test(normalizeText(description))
}

function collectVariantEvidenceCorpus(character) {
  return [
    ...(Array.isArray(character?.variants) ? character.variants : []),
    ...(Array.isArray(character?.variantSuggestions) ? character.variantSuggestions : []),
  ]
    .map((variant) => {
      const evidence = (variant?.activationEvidence && typeof variant.activationEvidence === 'object')
        ? variant.activationEvidence
        : {}
      return [
        variant?.variant_name,
        variant?.description_en,
        evidence?.keywords,
        evidence?.textIncludes,
      ].flat().filter(Boolean).join(' ')
    })
    .join(' ')
}

function characterHasExplicitWardrobeStateEvidence(character) {
  return EXPLICIT_WARDROBE_STATE_RE.test(collectVariantEvidenceCorpus(character))
}

function removableLayerCorpus(character) {
  return (Array.isArray(character?.removable_layers) ? character.removable_layers : [])
    .map((layer) => normalizeText(layer?.description_en || layer?.layer_id))
    .filter(Boolean)
    .join(' ')
}

function isPrimaryCharacterReviewScene(projectData, scene, character) {
  const scenes = Array.isArray(projectData?.scenes) ? projectData.scenes : []
  const firstRelevantScene = scenes.find((entry) => sceneIncludesCharacter(entry, character))
  if (!firstRelevantScene) return true
  return normalizeText(firstRelevantScene?.id || firstRelevantScene?.scene_id) === normalizeText(scene?.id || scene?.scene_id)
}

function getPropSentenceEvidence(scene, prop) {
  const sceneText = normalizeText(scene?.text)
  if (!sceneText) {
    return {
      hasContentRevealCue: false,
    }
  }

  const relevantText = sceneText
    .split(/[\n.!?]+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .filter((sentence) => sceneMentionsProp({ ...scene, text: sentence }, prop))
    .join(' ')

  return {
    hasContentRevealCue: CONTENT_REVEAL_RE.test(relevantText),
  }
}

function isContentPropKind(kind) {
  return CONTENT_PROP_KINDS.has(normalizeText(kind).toLowerCase())
}

function hasExplicitInteractionEntry(interactionAnalysis = [], propId, { requireHolder = false } = {}) {
  return interactionAnalysis.some((entry) => {
    if (entry.canonicalPropId !== propId) return false
    if (!requireHolder) return true
    const subjectId = normalizeText(entry?.interaction?.subject_id)
    return Boolean(subjectId) && subjectId !== 'unspecified_human'
  })
}

function hasContainmentEntry(scene, propId) {
  const containmentAnchors = Array.isArray(scene?.containment_anchors) ? scene.containment_anchors : []
  return containmentAnchors.some((entry) => normalizeText(entry?.contained_id) === propId)
}

function hasExplicitPropEntry(scene, propId, interactionAnalysis = [], options = {}) {
  if (Array.isArray(scene?.props_in_scene) && scene.props_in_scene.includes(propId)) return true
  if (hasContainmentEntry(scene, propId)) return true

  const override = scene?.scenePropOverrides?.[propId]
  if (override && typeof override === 'object' && Object.keys(override).length > 0) return true

  return hasExplicitInteractionEntry(interactionAnalysis, propId, options)
}

function shouldWarnCarryForwardAmbiguity(scene, previousScene) {
  if (!previousScene || hasExplicitSceneBreak(scene)) return false
  if (scenesShareContinuityGroup(previousScene, scene)) return false

  const previousEnvironment = previousScene?.render_state?.environment || {}
  const currentEnvironment = scene?.render_state?.environment || {}
  const keys = ['locationId', 'timeOfDay', 'weatherCondition', 'spatialGroupId']

  return keys.some((key) => {
    const previousValue = normalizeText(previousEnvironment[key])
    const currentValue = normalizeText(currentEnvironment[key])
    return previousValue && currentValue && previousValue !== currentValue
  })
}

function describeBoundary(scene) {
  const environment = scene?.render_state?.environment || {}
  return normalizeText(environment.locationId || scene?.setting || environment.spatialGroupId || scene?.spatialGroupId || 'the current boundary')
}

function getPreviousPropState(previousScene, propId) {
  const propStates = previousScene?.render_state?.props
  if (!propStates || typeof propStates !== 'object') return null
  return propStates[propId] || null
}

function getRelationAnchors(scene) {
  const anchors = scene?.render_state?.relations?.relationAnchors
  return Array.isArray(anchors) ? anchors : []
}

function getContainmentAnchors(scene) {
  const anchors = scene?.render_state?.relations?.containmentAnchors
  return Array.isArray(anchors) ? anchors : []
}

function getNormalizedCameraDirective(scene) {
  const directive = scene?.render_state?.relations?.cameraDirective || scene?.camera_directive
  return directive && typeof directive === 'object' ? directive : null
}

function findCharacterState(characterStates, characterIdOrName) {
  if (!characterStates || typeof characterStates !== 'object') return null
  return characterStates[characterIdOrName] || null
}

function findCharacterStateByTarget(characterStates, characters, targetId) {
  const direct = findCharacterState(characterStates, targetId)
  if (direct) return direct
  const character = characters.find((entry) => entry.id === targetId || entry.name === targetId)
  if (!character) return null
  return characterStates[character.id] || characterStates[character.name] || null
}

function getPropEvents(state) {
  return Array.isArray(state?.eventsApplied) ? state.eventsApplied : []
}

function hasPropEvent(state, type) {
  return getPropEvents(state).some((event) => event?.type === type)
}

function buildBaseSceneValidation(scene, projectData, previousScene = null) {
  const issues = []
  const characters = Array.isArray(projectData?.characters) ? projectData.characters : []
  const props = Array.isArray(projectData?.props) ? projectData.props : []
  const assignments = (scene?.variant_assignments && typeof scene.variant_assignments === 'object')
    ? scene.variant_assignments
    : {}
  const characterStates = scene?.render_state?.characters && typeof scene.render_state.characters === 'object'
    ? scene.render_state.characters
    : {}
  const propStates = scene?.render_state?.props && typeof scene.render_state.props === 'object'
    ? scene.render_state.props
    : {}
  const seedMeta = scene?.render_state?.derivedCaches?.visualPromptSeedMeta || {}
  const textEncoding = analyzeSceneTextEncoding(scene?.text)
  const interactionAnalysis = analyzePhysicalInteractions(scene?.physical_interactions, props)
  const missingSoftMetadataFields = getMissingSoftMetadataFields(scene)
  const corruptedCastHintFields = uniqueStrings(detectCastHintCorruption(scene))
  const corruptedSoftEnvironmentFields = uniqueStrings(detectSoftEnvironmentCorruption(scene))
  const refreshStatus = inferSceneRefreshStatus(scene)
  const hasSceneText = sceneHasText(scene)
  const reviewRequiredFields = buildSceneReviewRequiredFields(scene)
  const promptContext = buildEffectivePromptContext(scene, previousScene)
  const promptSourceSummary = buildPromptContextSourceSummary(promptContext.sources, [
    'setting',
    'timeOfDay',
    'weatherCondition',
    'spatialGroupId',
    'spatialRole',
    'backgroundPresence',
    'shotRefinement',
    'focusCharacters',
    'supportingCharacters',
    'offscreenCharacters',
    'visualPromptSeed',
  ])

  if (hasSceneText && missingSoftMetadataFields.length > 0) {
    issues.push(makeIssue({
      code: 'scene.context.soft_metadata_missing',
      severity: 'warning',
      entityType: 'scene',
      entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
      field: missingSoftMetadataFields.join(', '),
      message: `Scene text is present, but prompt-quality scene metadata is still missing: ${missingSoftMetadataFields.join(', ')}.`,
      evidenceSource: 'scene text + prompt soft context',
      suggestedAction: 'Refresh scene context or rely on bounded prompt fallback for these soft metadata fields.',
    }))
  }

  if (hasSceneText && corruptedCastHintFields.length > 0) {
    issues.push(makeIssue({
      code: 'scene.context.cast_hint_corruption',
      severity: 'warning',
      entityType: 'scene',
      entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
      field: corruptedCastHintFields.join(', '),
      message: `Scene cast-hint parsing appears corrupted in: ${corruptedCastHintFields.join(', ')}. These values will be ignored during prompt assembly until cleaned.`,
      evidenceSource: 'scene focus/support/offscreen arrays',
      suggestedAction: 'Refresh or edit the cast hint arrays to remove parser labels before relying on local staging hints.',
    }))
  }

  if (hasSceneText && corruptedSoftEnvironmentFields.length > 0) {
    issues.push(makeIssue({
      code: 'scene.context.soft_metadata_corruption',
      severity: 'warning',
      entityType: 'scene',
      entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
      field: corruptedSoftEnvironmentFields.join(', '),
      message: `Soft prompt-context metadata appears corrupted in: ${corruptedSoftEnvironmentFields.join(', ')}.`,
      evidenceSource: 'scene soft environment metadata',
      suggestedAction: 'Repair the corrupted soft metadata or let bounded fallback provide a safe prompt-only replacement.',
    }))
  }

  if (hasSceneText && promptSourceSummary.length > 0) {
    issues.push(makeIssue({
      code: 'scene.context.soft_fallback_applied',
      severity: 'warning',
      entityType: 'scene',
      entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
      field: promptSourceSummary.join(', '),
      message: `Prompt-only fallback context is active for this scene: ${promptSourceSummary.join(', ')}.`,
      evidenceSource: 'effective prompt context',
      suggestedAction: 'Review the carried or rebuilt prompt-only context if the generated image starts drifting from the intended beat.',
    }))
  }

  if (hasSceneText && promptContext.sources.visualPromptSeed === 'deterministic_rebuild') {
    issues.push(makeIssue({
      code: 'scene.context.seed_rebuilt',
      severity: 'warning',
      entityType: 'scene',
      entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
      field: 'visualPromptSeed',
      message: 'Visual prompt seed was deterministically rebuilt from local scene context because no authoritative or preserved seed was available.',
      evidenceSource: 'effective prompt context',
      suggestedAction: 'Provide a scene-local visual prompt seed if you want a more specific shot personality for this beat.',
    }))
  }

  if (hasSceneText && shouldEscalateRepeatedRefreshFailure(scene)) {
    issues.push(makeIssue({
      code: 'scene.context.refresh_failure_repeated',
      severity: 'warning',
      entityType: 'scene',
      entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
      field: 'lastRefreshFailureSignature',
      message: 'The same scene-context refresh failure signature has repeated across consecutive attempts. Review this scene before trusting additional automatic refreshes.',
      evidenceSource: 'scene.lastRefreshStatus + scene.lastRefreshFailureSignature',
      suggestedAction: 'Manually inspect the scene text and parsed context fields, then retry refresh after correcting the persistent issue.',
    }))
  }

  if (hasSceneText && !isAuthoritativeScene(scene)) {
    issues.push(makeIssue({
      code: 'scene.context.suggestion_not_promoted',
      severity: 'warning',
      entityType: 'scene',
      entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
      field: 'authorityStatus',
      message: 'This scene is still a suggestion and has not been promoted to authoritative state yet.',
      evidenceSource: 'scene.authorityStatus',
      suggestedAction: reviewRequiredFields.length > 0
        ? `Resolve review-required fields first: ${reviewRequiredFields.join(', ')}.`
        : 'Complete the Step4 finalize pass to promote this scene.',
    }))
  }

  if (hasSceneText && (refreshStatus === 'fallback' || seedMeta.usedFallback)) {
    issues.push(makeIssue({
      code: 'scene.context.refresh_failed',
      severity: 'warning',
      entityType: 'scene',
      entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
      field: 'visualPromptSeed',
      message: 'Scene context refresh fell back to a generic visual prompt seed, so prompt-quality review is recommended before generation.',
      evidenceSource: 'render_state.derivedCaches.visualPromptSeedMeta',
      suggestedAction: 'Refresh the scene context again or revise the scene text until a non-fallback seed is produced.',
    }))
  }

  if (textEncoding.suspect) {
    issues.push(makeIssue({
      code: 'scene.text.encoding_suspect',
      severity: 'warning',
      entityType: 'scene',
      entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
      field: 'text',
      message: 'Scene text appears encoding-corrupted, so text-derived prop recommendations are unreliable for this scene.',
      evidenceSource: textEncoding.reason || 'scene.text',
      suggestedAction: 'Repair the scene text encoding or rely on explicit props_in_scene / structured prop assignments for this scene.',
    }))
  }

  interactionAnalysis
    .filter((entry) => entry.ambiguous)
    .forEach((entry) => {
      issues.push(makeIssue({
        code: 'prop.reference.structured_ambiguous',
        severity: 'warning',
        entityType: 'scene',
        entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
        field: 'physical_interactions.target_id',
        message: `Physical interaction target "${entry.rawTargetId}" matches multiple props and cannot be resolved authoritatively.`,
        evidenceSource: 'scene.physical_interactions',
        suggestedAction: 'Use a canonical prop_id in target_id or make the authored alias unique for the intended prop.',
      }))
    })

  characters.forEach((character) => {
    if (character?.baseStyleReviewRequired && getBaseStylingCore(character)) {
      issues.push(makeIssue({
        code: 'character.base_style.review_required',
        severity: 'warning',
        entityType: 'character',
        entityId: character.id || character.name,
        field: 'base_styling_core_en',
        message: `Character "${character.name}" still uses a provisional legacy base style. Review base_styling_core_en to remove temporary or scene-specific layers from the canonical default.`,
        evidenceSource: 'migration(base_styling_core_en <- styling_description_en)',
        suggestedAction: 'Rewrite base_styling_core_en as the neutral persistent default and move temporary layers into removable_layers or activation-ready variants.',
      }))
    }

    const variants = Array.isArray(character?.variants) ? character.variants : []
    variants.forEach((variant) => {
      if (!isMeaningfulVariant(variant)) return

      if (isNonActivatableVariantDraft(variant)) {
        issues.push(makeIssue({
          code: 'variant.activation.bundle_incomplete',
          severity: 'warning',
          entityType: 'characterVariant',
          entityId: `${character.id || character.name}:${variant.variant_id || variant.name || 'variant'}`,
          field: 'activationEvidence',
          message: `Variant "${variant.variant_id || variant.name || 'unnamed variant'}" on "${character.name}" is a description-only draft and cannot activate authoritatively.`,
          evidenceSource: 'variant.description_en',
          suggestedAction: 'Add activationEvidence and evidenceScenes, or keep the variant as an explicit scene assignment only.',
        }))
      }

      if (hasActivationEvidence(variant)) return

      issues.push(makeIssue({
        code: 'variant.activation.evidence_missing',
        severity: 'warning',
        entityType: 'characterVariant',
        entityId: `${character.id || character.name}:${variant.variant_id || variant.name || 'variant'}`,
        field: 'activationEvidence',
        message: `Variant "${variant.variant_id || variant.name || 'unnamed variant'}" on "${character.name}" has no author-authored activation evidence.`,
        evidenceSource: 'activationEvidence',
        suggestedAction: 'Add activationEvidence metadata or rely on explicit scene assignment only.',
      }))
    })
  })

  characters.forEach((character) => {
    const characterState = characterStates[character.id]
      || characterStates[character.name]
      || null
    const removableLayers = Array.isArray(character?.removable_layers) ? character.removable_layers : []
    if (!characterState || removableLayers.length === 0) return
    if (sceneContainsWardrobeCueForCharacter(scene, character)) return

    const authorityCorpus = buildWardrobeAuthorityCorpus(scene, character)
    removableLayers.forEach((layer) => {
      const layerTokens = layerTokensFromDescription(layer)
      if (layerTokens.length === 0) return
      const layerMentioned = layerTokens.some((token) => authorityCorpus.includes(token))
      if (!layerMentioned) return
      if (authoritativeAppearanceIncludesLayer(character, characterState, layer)) return

      issues.push(makeIssue({
        code: 'character.wardrobe.authority_mismatch',
        severity: 'warning',
        entityType: 'character',
        entityId: character.id || character.name,
        field: 'removable_layers',
        message: `Wardrobe wording for "${character.name}" references removable layer "${layer.layer_id || layer.description_en || 'layer'}", but the current authoritative appearance state does not carry that layer.`,
        evidenceSource: 'scene.text + wardrobeContinuity + historical prompt snapshot + render_state.characters',
        suggestedAction: 'Review whether this layer should remain removable-only, become a default outfit state, or be promoted into an activation-ready variant.',
      }))
    })
  })

  Object.entries(assignments).forEach(([charKey, variantId]) => {
    const character = characters.find((entry) => entry.id === charKey || entry.name === charKey)
    if (!character || !(Array.isArray(character.variants) && character.variants.some((variant) => variant.variant_id === variantId))) {
      issues.push(makeIssue({
        code: 'variant.activation.assignment_invalid',
        severity: 'error',
        entityType: 'scene',
        entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
        field: 'variant_assignments',
        message: `Scene assignment "${charKey} -> ${variantId}" does not resolve to a valid character variant.`,
        evidenceSource: 'scene.variant_assignments',
        suggestedAction: 'Fix the assignment key or select a variant_id that exists on the target character.',
      }))
    }
  })

  characters.forEach((character) => {
    const variants = Array.isArray(character?.variants) ? character.variants : []
    const characterState = characterStates[character.id]
      || characterStates[character.name]
      || null
    const sceneHasWardrobeCue = sceneContainsWardrobeCueForCharacter(scene, character)
    const baseStyling = getBaseStylingCore(character)
    const defaultOutfit = normalizeText(character?.default_outfit_state_en)
    const reviewScene = isPrimaryCharacterReviewScene(projectData, scene, character)
    const assignedVariantId = assignments[character.id] || assignments[character.name] || ''

    if (!sceneHasWardrobeCue && variants.length === 0) return

    if (reviewScene && baseStyling && !hasHairAnchor(baseStyling)) {
      issues.push(makeIssue({
        code: 'character.base_style.hair_underspecified',
        severity: 'warning',
        entityType: 'character',
        entityId: character.id || character.name,
        field: 'base_styling_core_en',
        message: `Character "${character.name}" base styling is missing a stable hair anchor, which weakens canonical identity continuity.`,
        evidenceSource: 'character.base_styling_core_en',
        suggestedAction: 'Review base_styling_core_en and make stable hair length/style/layering explicit unless the project intentionally abstracts hair.',
      }))
    }

    if (reviewScene && baseStyling && !hasSilhouetteAnchor(baseStyling)) {
      issues.push(makeIssue({
        code: 'character.base_style.silhouette_underspecified',
        severity: 'warning',
        entityType: 'character',
        entityId: character.id || character.name,
        field: 'base_styling_core_en',
        message: `Character "${character.name}" base styling is missing a stable silhouette anchor.`,
        evidenceSource: 'character.base_styling_core_en',
        suggestedAction: 'Add stable silhouette cues such as cut, length, or shape so the base can anchor cross-scene continuity.',
      }))
    }

    if (
      reviewScene
      && ((baseStyling && hasOuterwearAnchor(baseStyling)) || (defaultOutfit && hasOuterwearAnchor(defaultOutfit)))
      && OUTERWEAR_LAYER_RE.test(removableLayerCorpus(character))
    ) {
      issues.push(makeIssue({
        code: 'character.base_style.outerwear_overpromoted',
        severity: 'warning',
        entityType: 'character',
        entityId: character.id || character.name,
        field: defaultOutfit ? 'default_outfit_state_en' : 'base_styling_core_en',
        message: `Character "${character.name}" appears to mix removable outerwear into the canonical base/default outfit state.`,
        evidenceSource: 'character.base_styling_core_en + default_outfit_state_en + removable_layers',
        suggestedAction: 'Keep single-scene or toggled outerwear in removable_layers unless it truly acts as a story-wide recurring default assembly.',
      }))
    }

    if (
      reviewScene
      && defaultOutfit
      && characterHasExplicitWardrobeStateEvidence(character)
      && hasOuterwearAnchor(defaultOutfit)
    ) {
      issues.push(makeIssue({
        code: 'character.default_outfit.explicit_state_conflict',
        severity: 'warning',
        entityType: 'character',
        entityId: character.id || character.name,
        field: 'default_outfit_state_en',
        message: `Character "${character.name}" default outfit state appears to absorb a wardrobe state that also has explicit on/off evidence.`,
        evidenceSource: 'character.default_outfit_state_en + variant activationEvidence',
        suggestedAction: 'Keep story-wide recurring default assemblies in default_outfit_state_en, but move explicit on/off wardrobe states to removable_layers or activation-ready variants.',
      }))
    }

    if (sceneHasWardrobeCue && !hasWardrobeSpecificity(baseStyling)) {
      issues.push(makeIssue({
        code: 'character.base_style.wardrobe_underspecified',
        severity: 'warning',
        entityType: 'character',
        entityId: character.id || character.name,
        field: 'base_styling_core_en',
        message: `Character "${character.name}" has wardrobe-relevant scene text, but the canonical base styling is too weak to anchor the outfit authoritatively.`,
        evidenceSource: 'scene.text + character.base_styling_core_en',
        suggestedAction: 'Strengthen base_styling_core_en with explicit full-body outfit anchors before relying on prompt generation.',
      }))
    }

    if (
      sceneHasWardrobeCue
      && variants.length > 0
      && !assignedVariantId
      && !characterState?.activeVariantId
    ) {
      issues.push(makeIssue({
        code: 'character.variant.scene_conflict_possible',
        severity: 'warning',
        entityType: 'character',
        entityId: character.id || character.name,
        field: 'activationEvidence',
        message: `Scene text adds wardrobe-specific detail for "${character.name}", but no explicit variant is active. Reconcile scene wording, base styling, and variant activation evidence before treating one interpretation as authoritative.`,
        evidenceSource: 'scene.text + render_state.characters + activationEvidence',
        suggestedAction: 'Either keep the scene on base styling intentionally, or add explicit assignment / stronger activationEvidence for the intended variant.',
      }))
    }
  })

  let carryForwardAmbiguityReported = false
  const boundaryChanged = sceneBoundaryChanged(previousScene, scene)

  props.forEach((prop) => {
    const state = propStates[prop.prop_id]
    if (!state) return
    const previousState = getPreviousPropState(previousScene, prop.prop_id)
    const propClass = getPropClass(prop, state)
    const hasAcquireEvent = hasPropEvent(state, 'ACQUIRE')
    const hasIntroduceEvent = hasPropEvent(state, 'INTRODUCE')
    const hasHandoffEvent = hasPropEvent(state, 'HANDOFF')
    const hasBreakEvent = hasPropEvent(state, 'CONTINUITY_BREAK')
    const hasDestroyEvent = hasPropEvent(state, 'DESTROY') || hasPropEvent(state, 'INVALIDATE')
    const hasLeaveEvent = hasPropEvent(state, 'LEAVE') || hasPropEvent(state, 'DROP') || hasPropEvent(state, 'SET_DOWN')
    const hasHolder = Boolean(normalizeText(state.holder))
    const hasLocationAnchor = Boolean(normalizeText(state.locationAnchor))
    const enteredCanon = Boolean(state.enteredCanon)
    const localVisibilityOnly = Boolean(state.localVisibilityOnly)
    const isContained = Boolean(normalizeText(state.containerId))
    const containmentVisibility = normalizeText(state.containmentVisibility)
    const containedFrontVisible = containmentVisibility === 'fully_visible'
    const isPortableFirstAcquire = propClass === 'portable'
      && state.present
      && !previousState?.present
      && hasAcquireEvent
      && !hasBreakEvent

    const overrideFace = normalizeText(scene?.scenePropOverrides?.[prop.prop_id]?.visibleFace)
    if (overrideFace && !VALID_FACE_VALUES.has(overrideFace)) {
      issues.push(makeIssue({
        code: 'prop.face.invalid_value',
        severity: 'error',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'scenePropOverrides.visibleFace',
        message: `Prop "${prop.name}" uses an invalid visibleFace override: "${overrideFace}".`,
        evidenceSource: 'scene.scenePropOverrides',
        suggestedAction: 'Use one of the supported visibleFace enum values.',
      }))
    }

    if (
      state.present
      && prop.requiresFaceStateWhenPresent
      && !normalizeText(state.visibleFace)
      && (!isContained || containedFrontVisible)
    ) {
      issues.push(makeIssue({
        code: 'prop.face.required_unresolved',
        severity: 'error',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'visibleFace',
        message: `Prop "${prop.name}" is present but its visibleFace is unresolved.`,
        evidenceSource: state.visibleFaceSource || 'render_state',
        suggestedAction: 'Set visibleFace explicitly or provide stronger scene evidence in Step4.',
      }))
    }

    if (state.present && localVisibilityOnly && !state.continuityCarryForward) {
      issues.push(makeIssue({
        code: 'prop.visibility.pending_canon',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'holder/locationAnchor',
        message: `Prop "${prop.name}" is visible in this scene but has not entered authoritative cross-scene continuity yet.`,
        evidenceSource: 'render_state.props',
        suggestedAction: 'If this prop must carry across scenes, add holder or stable placement authority. Otherwise it may remain scene-local only.',
      }))
    }

    if (propClass === 'portable' && previousState?.present && previousState?.enteredCanon && normalizeText(previousState?.holder) && !state.present && !hasBreakEvent && !hasDestroyEvent) {
      issues.push(makeIssue({
        code: 'prop.portable.handheld_missing',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'present',
        message: `Portable prop "${prop.name}" was held in the previous scene but is missing here without an explicit drop, leave, or transfer.`,
        evidenceSource: 'render_state.props.timeline',
        suggestedAction: 'Keep the handheld prop with the same holder or author an explicit DROP / LEAVE / HANDOFF / CONTINUITY_BREAK event.',
      }))
    }

    if (isPortableFirstAcquire && enteredCanon && !hasHolder && !hasLocationAnchor) {
      issues.push(makeIssue({
        code: 'prop.portable.first_acquire_anchor_missing',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'holder/locationAnchor',
        message: `Portable prop "${prop.name}" enters continuity without a holder or locationAnchor. This weak acquire is review-required before relying on cross-scene continuity.`,
        evidenceSource: 'render_state.props.eventsApplied',
        suggestedAction: 'Author holder through a canonical physical interaction subject_id, or author a stable scenePropOverrides locationAnchor for the first acquire.',
      }))
    }

    if (propClass === 'portable' && enteredCanon && state.present && !hasHolder && !hasLocationAnchor && (state.continuityCarryForward || hasLeaveEvent)) {
      issues.push(makeIssue({
        code: 'prop.portable.set_down_anchor_missing',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'locationAnchor',
        message: `Portable prop "${prop.name}" is treated as set down without a stable locationAnchor.` ,
        evidenceSource: state.continuityCarryForward ? 'render_state.props.carryForward' : 'render_state.props.eventsApplied',
        suggestedAction: 'Author a scene-local locationAnchor for the set-down portable prop, or keep it attached to a holder.',
      }))
    }

    if (state.present && enteredCanon && previousState && !previousState.present && !hasAcquireEvent && !hasIntroduceEvent && !hasBreakEvent) {
      issues.push(makeIssue({
        code: 'prop.timeline.resurrected',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'present',
        message: `Prop "${prop.name}" reappears after being absent without fresh acquire evidence.`,
        evidenceSource: 'render_state.props.timeline',
        suggestedAction: 'Add explicit acquire evidence for the re-entry or keep the prop absent until the story brings it back.',
      }))
    }

    if (
      state.present
      && enteredCanon
      && !previousState?.present
      && !hasAcquireEvent
      && !hasIntroduceEvent
      && !hasBreakEvent
      && !state.presentViaContainer
      && !hasContainmentEntry(scene, prop.prop_id)
    ) {
      issues.push(makeIssue({
        code: 'prop.timeline.acquire_evidence_missing',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'eventsApplied',
        message: `Prop "${prop.name}" appears in this scene without ACQUIRE evidence.`,
        evidenceSource: 'render_state.props.timeline',
        suggestedAction: 'Add props_in_scene, a canonical physical interaction target_id, or an explicit scene override for the first acquire.',
      }))
    }

    if (
      previousState?.enteredCanon
      && previousState?.present
      && normalizeText(previousState?.holder)
      && normalizeText(state.holder)
      && normalizeText(previousState.holder) !== normalizeText(state.holder)
      && !hasHandoffEvent
      && !hasAcquireEvent
      && !hasBreakEvent
    ) {
      issues.push(makeIssue({
        code: 'prop.timeline.handoff_evidence_missing',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'holder',
        message: `Prop "${prop.name}" changes holder without HANDOFF evidence.`,
        evidenceSource: 'render_state.props.timeline',
        suggestedAction: 'Add a physical interaction or explicit override that records the holder change as a HANDOFF.',
      }))
    }

    if (
      normalizeText(state.propClassSource) === 'relation-anchor'
      && normalizePropClass(prop?.propClass || prop?.prop_class || '') !== 'vehicle'
    ) {
      issues.push(makeIssue({
        code: 'prop.class.policy_mismatch',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'propClass',
        message: `Prop "${prop.name}" is staged with vehicle-like evidence in this scene, but its authored class is not vehicle.`,
        evidenceSource: 'render_state.props.propClassSource',
        suggestedAction: 'Review whether this asset should be authored as vehicle, or keep it scene-local without vehicle continuity assumptions.',
      }))
    }

    if (
      state.present
      && ['photo', 'document'].includes(normalizeText(prop.kind).toLowerCase())
      && !normalizeText(state.visibleFace)
      && !normalizeText(state.holder)
      && !normalizeText(state.location)
      && !isContained
    ) {
      issues.push(makeIssue({
        code: 'prop.carrier.state_incomplete',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'holder/location/visibleFace',
        message: `Carrier prop "${prop.name}" is present, but its carrier state is too thin to stage reliably.`,
        evidenceSource: 'render_state.props',
        suggestedAction: 'Resolve at least one of holder, location, or visibleFace so the carrier can be staged without guessing.',
      }))
    }

    if (state.present && isContentPropKind(prop.kind) && !normalizeText(state.visualContentKey)) {
      const revealEvidence = getPropSentenceEvidence(scene, prop)
      const isFrontVisible = FRONT_VISIBLE_FACES.has(normalizeText(state.visibleFace))
      const severity = isFrontVisible || revealEvidence.hasContentRevealCue ? 'error' : 'warning'
      issues.push(makeIssue({
        code: 'prop.content.missing_for_present_content_prop',
        severity,
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'visualContentKey',
        message: `Content-bearing prop "${prop.name}" is present without a visualContentKey.`,
        evidenceSource: isFrontVisible ? 'render_state.visibleFace' : (revealEvidence.hasContentRevealCue ? 'scene.text' : 'prop.kind'),
        suggestedAction: 'Author a visualContentKey or make the content non-authoritative for this scene.',
      }))
    }

    if (
      !textEncoding.suspect
      && !previousState?.present
      && !state.present
      && sceneMentionsProp(scene, prop)
      && !hasExplicitPropEntry(scene, prop.prop_id, interactionAnalysis, { requireHolder: propClass === 'portable' })
    ) {
      issues.push(makeIssue({
        code: 'prop.entry.explicit_assignment_missing',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'props_in_scene',
        message: `Scene text strongly suggests prop "${prop.name}", but the scene has no explicit prop entry for it.`,
        evidenceSource: 'scene.text',
        suggestedAction: 'If this prop should enter here, add it to props_in_scene or author a canonical structured interaction/override.',
      }))
    }

    if (!carryForwardAmbiguityReported && enteredCanon && state.continuityCarryForward && shouldWarnCarryForwardAmbiguity(scene, previousScene)) {
      carryForwardAmbiguityReported = true
      issues.push(makeIssue({
        code: 'continuity.break.unclear',
        severity: 'warning',
        entityType: 'scene',
        entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
        field: 'continuity',
        message: 'Carry-forward state continues across a scene boundary whose continuity is unclear.',
        evidenceSource: 'render_state.environment',
        suggestedAction: 'Add an explicit break or clarify whether the scene remains in the same continuity chain.',
      }))
    }

    if (enteredCanon && state.continuityCarryForward && propClass === 'set_dressing' && boundaryChanged) {
      issues.push(makeIssue({
        code: 'prop.set_dressing.leak',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'locationAnchor',
        message: `Set dressing "${prop.name}" leaks across a scene boundary into ${describeBoundary(scene)}.`,
        evidenceSource: 'render_state.props',
        suggestedAction: 'Anchor the prop to the original location only or mark a fresh set-dressing placement in the new scene.',
      }))
    }

    if (enteredCanon && state.continuityCarryForward && propClass === 'portable' && boundaryChanged && !hasHolder) {
      issues.push(makeIssue({
        code: 'prop.continuity.cross_boundary_invalid',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'holder/locationAnchor',
        message: `Portable prop "${prop.name}" crosses a scene boundary without a handheld holder anchor.`,
        evidenceSource: 'render_state.props',
        suggestedAction: 'Either keep the prop with a holder or reacquire it explicitly in the new boundary.',
      }))
    }

    if (enteredCanon && state.continuityCarryForward && propClass === 'vehicle' && boundaryChanged && !normalizeText(state.locationAnchor)) {
      issues.push(makeIssue({
        code: 'prop.vehicle.cross_boundary_invalid',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'locationAnchor',
        message: `Vehicle prop "${prop.name}" crosses a scene boundary without a stable vehicle/location anchor.`,
        evidenceSource: 'render_state.props',
        suggestedAction: 'Keep the vehicle anchored to a vehicle/location boundary or reacquire it explicitly in the new scene.',
      }))
    }

    if (state.focusTargetDiagnostic === 'focus-target-prop-not-present') {
      issues.push(makeIssue({
        code: 'focus_target.prop_not_present',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'camera_directive.focus_target_id',
        message: `Camera focus targets "${prop.name}", but the prop is not resolved as present.`,
        evidenceSource: 'camera_directive',
        suggestedAction: 'Point the focus target at a present prop or remove the focus target.',
      }))
    }

    if (state.focusTargetDiagnostic === 'focus-target-prop-face-unresolved') {
      issues.push(makeIssue({
        code: 'focus_target.prop_face_unresolved',
        severity: 'warning',
        entityType: 'prop',
        entityId: prop.prop_id,
        field: 'camera_directive.focus_target_id',
        message: `Camera focus targets "${prop.name}", but the prop face is unresolved.`,
        evidenceSource: 'camera_directive',
        suggestedAction: 'Resolve the prop face before relying on focus-target diagnostics for this shot.',
      }))
    }
  })

  const relationAnchors = getRelationAnchors(scene)
  const containmentAnchors = getContainmentAnchors(scene)
  const cameraDirective = getNormalizedCameraDirective(scene)
  const presentVehicleProps = props.filter((prop) => {
    const state = propStates[prop.prop_id]
    return state?.present && getPropClass(prop, state) === 'vehicle'
  })
  const presentCharacters = Object.values(characterStates).filter((state) => state?.present)

  relationAnchors.forEach((anchor, index) => {
    const subjectId = normalizeText(anchor?.subject_id)
    const relation = normalizeText(anchor?.relation)
    const targetId = normalizeText(anchor?.target_id)
    const targetType = normalizeText(anchor?.target_type)
    const entityId = subjectId || getSceneEntityId(scene)

    if (!subjectId || !relation || !targetId || !targetType) {
      issues.push(makeIssue({
        code: 'relation.anchor.invalid',
        severity: 'warning',
        entityType: 'scene',
        entityId,
        field: `relation_anchors[${index}]`,
        message: 'A relation anchor is missing one or more canonical fields (subject_id, relation, target_id, target_type).',
        evidenceSource: 'scene.relation_anchors',
        suggestedAction: 'Author relation_anchors with canonical subject_id, relation, target_id, and target_type values.',
      }))
      return
    }

    if (targetType === 'character') {
      const targetCharacterState = findCharacterStateByTarget(characterStates, characters, targetId)
      if (!targetCharacterState?.present) {
        issues.push(makeIssue({
          code: 'relation.anchor.target_missing',
          severity: 'warning',
          entityType: 'character',
          entityId,
          field: 'relation_anchors.target_id',
          message: `Relation anchor "${relation}" points at character "${targetId}", but that target is not present in the current scene state.`,
          evidenceSource: 'scene.relation_anchors',
          suggestedAction: 'Point the relation anchor at a present character or make the target character present authoritatively in this scene.',
        }))
      }
    }

    if (targetType === 'prop' || targetType === 'vehicle') {
      const targetState = propStates[targetId]
      if (!targetState?.present) {
        issues.push(makeIssue({
          code: 'relation.anchor.target_missing',
          severity: 'warning',
          entityType: 'character',
          entityId,
          field: 'relation_anchors.target_id',
          message: `Relation anchor "${relation}" points at "${targetId}", but that target prop is not present in the current scene state.`,
          evidenceSource: 'scene.relation_anchors',
          suggestedAction: 'Point the relation anchor at a present prop/vehicle or author the target prop into this scene explicitly.',
        }))
        return
      }

      const targetProp = props.find((prop) => prop.prop_id === targetId)
      if (targetType === 'vehicle' && getPropClass(targetProp, targetState) !== 'vehicle') {
        issues.push(makeIssue({
          code: 'relation.anchor.vehicle_target_invalid',
          severity: 'warning',
          entityType: 'character',
          entityId,
          field: 'relation_anchors.target_type',
          message: `Relation anchor "${relation}" expects vehicle staging on "${targetId}", but the target prop is not classified as vehicle.`,
          evidenceSource: 'scene.relation_anchors + prop.propClass',
          suggestedAction: 'Classify the target prop as vehicle or change the relation anchor target_type to match the authored asset class.',
        }))
      }
    }
  })

  containmentAnchors.forEach((anchor, index) => {
    const containerId = normalizeText(anchor?.container_id)
    const containedId = normalizeText(anchor?.contained_id)
    const containerState = propStates[containerId]
    const containedState = propStates[containedId]

    if (!containerId || !containedId) {
      issues.push(makeIssue({
        code: 'container.anchor.invalid',
        severity: 'warning',
        entityType: 'scene',
        entityId: getSceneEntityId(scene),
        field: `containment_anchors[${index}]`,
        message: 'A containment anchor is missing container_id or contained_id.',
        evidenceSource: 'scene.containment_anchors',
        suggestedAction: 'Author container_id and contained_id canonically for each containment edge.',
      }))
      return
    }

    if (!containerState?.present) {
      issues.push(makeIssue({
        code: 'container.anchor.container_missing',
        severity: 'warning',
        entityType: 'prop',
        entityId: containerId,
        field: 'containment_anchors.container_id',
        message: `Containment anchor references container "${containerId}", but that container prop is not present in this scene state.`,
        evidenceSource: 'scene.containment_anchors',
        suggestedAction: 'Make the container prop present explicitly in this scene or remove the containment edge.',
      }))
    }

    if (containedState?.present && normalizeText(containedState.containerId) === containerId && !normalizeText(containedState.containmentVisibility)) {
      issues.push(makeIssue({
        code: 'container.anchor.visibility_missing',
        severity: 'warning',
        entityType: 'prop',
        entityId: containedId,
        field: 'containment_anchors.visibility',
        message: `Contained prop "${containedId}" has no authoritative containment visibility state.`,
        evidenceSource: 'scene.containment_anchors',
        suggestedAction: 'Author containment visibility as hidden, partially_visible, or fully_visible.',
      }))
    }
  })

  if (presentVehicleProps.length > 0 && presentCharacters.length > 0) {
    presentCharacters.forEach((characterState) => {
      const subjectAnchors = relationAnchors.filter((anchor) => (
        normalizeText(anchor?.subject_id) === normalizeText(characterState.id)
        || normalizeText(anchor?.subject_id) === normalizeText(characterState.name)
      ))
      const stagingAnchors = subjectAnchors.filter((anchor) => ['boards', 'located_on', 'located_at'].includes(normalizeText(anchor?.relation)))

      if (stagingAnchors.length === 0) {
        issues.push(makeIssue({
          code: 'relation.staging.missing',
          severity: 'warning',
          entityType: 'character',
          entityId: characterState.id || characterState.name,
          field: 'relation_anchors',
          message: `Character "${characterState.name}" is present in a vehicle/location staging scene but has no authoritative staging anchor.`,
          evidenceSource: 'render_state.relations + render_state.props',
          suggestedAction: 'Author a relation_anchors entry such as located_at, located_on, or boards for this character.',
        }))
        return
      }

      const uniqueStagingTargets = new Set(stagingAnchors.map((anchor) => `${normalizeText(anchor.relation)}:${normalizeText(anchor.target_type)}:${normalizeText(anchor.target_id)}`))
      if (uniqueStagingTargets.size > 1) {
        issues.push(makeIssue({
          code: 'relation.staging.inconsistent',
          severity: 'warning',
          entityType: 'character',
          entityId: characterState.id || characterState.name,
          field: 'relation_anchors',
          message: `Character "${characterState.name}" has multiple conflicting staging anchors in the same scene.`,
          evidenceSource: 'scene.relation_anchors',
          suggestedAction: 'Keep one authoritative staging relation for the character, or split the beat into separate scenes if the staging truly changes.',
        }))
      }
    })
  }

  const directionalAnchors = relationAnchors.filter((anchor) => ['looks_at', 'moves_toward'].includes(normalizeText(anchor?.relation)))
  const uniqueDirectionalTargets = uniqueStrings(directionalAnchors.map((anchor) => `${normalizeText(anchor?.target_type)}:${normalizeText(anchor?.target_id)}`))

  if (directionalAnchors.length > 0 && !cameraDirective) {
    issues.push(makeIssue({
      code: 'focus_target.missing_for_relation',
      severity: 'warning',
      entityType: 'scene',
      entityId: getSceneEntityId(scene),
      field: 'camera_directive.focus_target_id',
      message: 'Scene relations define a continuity-critical look or movement target, but camera_directive has no authoritative focus target.',
      evidenceSource: 'scene.relation_anchors',
      suggestedAction: 'Author camera_directive.focus_target_id and focus_target_type to align the shot with the relation anchor target.',
    }))
  }

  if (cameraDirective) {
    const focusTargetId = normalizeText(cameraDirective?.focus_target_id)
    const focusTargetType = normalizeText(cameraDirective?.focus_target_type)

    if (focusTargetId && focusTargetType === 'character') {
      const targetCharacterState = findCharacterStateByTarget(characterStates, characters, focusTargetId)
      if (!targetCharacterState?.present) {
        issues.push(makeIssue({
          code: 'focus_target.character_not_present',
          severity: 'warning',
          entityType: 'scene',
          entityId: getSceneEntityId(scene),
          field: 'camera_directive.focus_target_id',
          message: `Camera focus targets character "${focusTargetId}", but that character is not present in the current scene state.`,
          evidenceSource: 'camera_directive',
          suggestedAction: 'Point the focus target at a present character or make the intended target present authoritatively in this scene.',
        }))
      }
    }

    if (directionalAnchors.length > 0 && (!focusTargetId || !focusTargetType)) {
      issues.push(makeIssue({
        code: 'focus_target.missing_for_relation',
        severity: 'warning',
        entityType: 'scene',
        entityId: getSceneEntityId(scene),
        field: 'camera_directive.focus_target_id',
        message: 'Scene relations define a continuity-critical look or movement target, but camera_directive has no authoritative focus target.',
        evidenceSource: 'scene.relation_anchors',
        suggestedAction: 'Author camera_directive.focus_target_id and focus_target_type to align the shot with the relation anchor target.',
      }))
    }

    if (focusTargetId && focusTargetType && uniqueDirectionalTargets.length === 1) {
      const [directionalTarget] = uniqueDirectionalTargets
      const cameraTarget = `${focusTargetType}:${focusTargetId}`
      if (directionalTarget !== cameraTarget) {
        issues.push(makeIssue({
          code: 'focus_target.inconsistent_with_relation',
          severity: 'warning',
          entityType: 'scene',
          entityId: getSceneEntityId(scene),
          field: 'camera_directive.focus_target_id',
          message: 'Camera focus target does not match the scene’s authoritative look/movement relation target.',
          evidenceSource: 'camera_directive + scene.relation_anchors',
          suggestedAction: 'Align camera_directive focus_target_id/type with the continuity-critical relation anchor target.',
        }))
      }
    }
  }

  if (seedMeta.usedFallback) {
    issues.push(makeIssue({
      code: 'prompt.seed.fallback_used',
      severity: 'warning',
      entityType: 'scene',
      entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
      field: 'visualPromptSeed',
      message: 'The visual prompt seed was scrubbed and replaced with a deterministic fallback.',
      evidenceSource: 'render_state.derivedCaches.visualPromptSeedMeta',
      suggestedAction: 'Review Step4 scene wording if the fallback removed important non-authoritative staging detail.',
    }))
  }

  const historicalSnapshot = getHistoricalPromptSnapshot(scene)
  const authoritySignature = getAuthoritySignature(scene)
  if (
    historicalSnapshot.prompt
    && historicalSnapshot.authoritySignature
    && authoritySignature
    && historicalSnapshot.authoritySignature !== authoritySignature
  ) {
    issues.push(makeIssue({
      code: 'scene.persistence.snapshot_stale',
      severity: 'warning',
      entityType: 'scene',
      entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
      field: 'historicalPromptSnapshot',
      message: 'Stored prompt/image snapshot no longer matches the current authoritative scene state and is now historical only.',
      evidenceSource: 'historicalPromptSnapshot.authoritySignature + render_state.derivedCaches.authoritySignature',
      suggestedAction: 'Regenerate if you want the saved image snapshot to reflect the current authoritative state. Historical snapshots must not overwrite current authority.',
    }))
  }
  if (
    historicalSnapshot.prompt
    && scene?.generatedImage
    && !historicalSnapshot.authoritySignature
  ) {
    issues.push(makeIssue({
      code: 'scene.persistence.snapshot_untracked',
      severity: 'warning',
      entityType: 'scene',
      entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
      field: 'historicalPromptSnapshot',
      message: 'Stored prompt/image snapshot predates authority signatures and must be treated as historical only.',
      evidenceSource: 'scene.prompt + scene.generatedImage',
      suggestedAction: 'Regenerate once if you need a tracked snapshot that can be compared against current authority in inspection.',
    }))
  }

  const parityScrubs = Array.isArray(seedMeta.removed)
    ? seedMeta.removed.filter((entry) => (
      entry?.type === 'wardrobe-continuity-only'
      || entry?.type === 'wardrobe-parity-conflict'
    ))
    : []

  if (parityScrubs.length > 0) {
    const itemLabels = uniqueStrings(parityScrubs.flatMap((entry) => (
      Array.isArray(entry?.wardrobeItemIds) ? entry.wardrobeItemIds : []
    )))
    const itemSuffix = itemLabels.length > 0 ? ` (${itemLabels.join(', ')})` : ''
    issues.push(makeIssue({
      code: 'prompt.appearance.parity_mismatch',
      severity: 'warning',
      entityType: 'scene',
      entityId: normalizeText(scene?.id || scene?.scene_id) || 'scene',
      field: 'visualPromptSeed',
      message: `Prompt seed carried wardrobe wording without current-scene authoritative support${itemSuffix}; the prompt package will scrub it before generation.`,
      evidenceSource: 'render_state.derivedCaches.visualPromptSeedMeta',
      suggestedAction: 'Review scene-local wardrobe change evidence or variant activation if this styling should become authoritative.',
    }))
  }

  return createValidationRecord(issues)
}

function getSceneEntityId(scene) {
  return normalizeText(scene?.id || scene?.scene_id) || 'scene'
}

function uniqueStrings(values = []) {
  return [...new Set(values.filter(Boolean))]
}

function getIssueCodesForEntity(baseIssues, codes, entityIds = []) {
  const idSet = new Set(entityIds.filter(Boolean))
  return baseIssues.filter((issue) => (
    codes.includes(issue.code)
    && (idSet.size === 0 || idSet.has(issue.entityId))
  ))
}

function buildRuleGuidance(missingContracts = [], supportingIssues = []) {
  const contractGuidance = uniqueStrings(missingContracts.map((entry) => entry.recommendedAction))
  if (contractGuidance.length > 0) return contractGuidance.join(' ')
  return uniqueStrings(supportingIssues.map((issue) => issue.suggestedAction)).join(' ')
}

function createRuleResult({
  ruleId,
  status = 'pass',
  evaluationState = 'evaluated',
  severity = 'info',
  entityType = 'scene',
  entityIds = [],
  message = '',
  evidenceSource = '',
  missingContracts = [],
  supportingIssues = [],
}) {
  const contract = getContinuityRuleContract(ruleId)
  const requiredInputContracts = Array.isArray(contract?.requiredInputs) ? contract.requiredInputs : []
  const ownerHints = uniqueStrings(
    (missingContracts.length > 0 ? missingContracts : requiredInputContracts).map((entry) => entry.owner)
  )

  return {
    ruleId,
    status,
    evaluationState,
    severity,
    blocking: false,
    entityType,
    entityIds: uniqueStrings(entityIds),
    message,
    evidenceSource,
    missingInputs: uniqueStrings(missingContracts.map((entry) => entry.field)),
    requiredInputContracts,
    guidance: buildRuleGuidance(missingContracts, supportingIssues),
    ownerHints,
  }
}

function makeRuleIssue(result, scene) {
  return {
    code: result.ruleId,
    severity: result.severity,
    entityType: 'continuityRule',
    entityId: getSceneEntityId(scene),
    field: result.missingInputs.join(' | ') || 'continuityRule',
    message: result.message,
    blocking: false,
    evidenceSource: result.evidenceSource,
    suggestedAction: result.guidance,
    ruleId: result.ruleId,
    missingInputs: result.missingInputs,
    requiredInputContracts: result.requiredInputContracts,
    ownerHints: result.ownerHints,
    evaluationState: result.evaluationState,
  }
}

function getRuleContractInput(ruleId, fieldMatcher) {
  const contract = getContinuityRuleContract(ruleId)
  const inputs = Array.isArray(contract?.requiredInputs) ? contract.requiredInputs : []
  return inputs.find(fieldMatcher) || null
}

function evaluatePhotoCarrierContentRule(scene, props, propStates, interactionAnalysis, baseIssues) {
  const ruleId = 'rule.photo.carrier_content'
  const photoProps = props.filter((prop) => normalizeText(prop?.kind).toLowerCase() === 'photo')
  const triggered = []
  const missingContracts = []
  const supportingIssues = []

  photoProps.forEach((prop) => {
    const state = propStates[prop.prop_id]
    if (!state) return
    const isContained = Boolean(normalizeText(state.containerId))
    const containmentVisibility = normalizeText(state.containmentVisibility)
    const propIssues = getIssueCodesForEntity(baseIssues, [
      'prop.carrier.state_incomplete',
      'prop.content.missing_for_present_content_prop',
      'prop.face.required_unresolved',
      'prop.entry.explicit_assignment_missing',
    ], [prop.prop_id])

    const hasEntry = hasExplicitPropEntry(scene, prop.prop_id, interactionAnalysis, {
      requireHolder: getPropClass(prop, state) === 'portable',
    })
    if (propIssues.length === 0) {
      if (!state.present) return
      if (isContained && containmentVisibility !== 'fully_visible') return
      if (!normalizeText(prop?.visualContentKey)) return
    }

    supportingIssues.push(...propIssues)
    triggered.push(prop)

    if (!hasEntry && !state.present) {
      const contract = getRuleContractInput(ruleId, (entry) => entry.field.includes('scene.props_in_scene'))
      if (contract) missingContracts.push(contract)
    }
    if (state.present && !normalizeText(state.holder) && !normalizeText(state.location) && !normalizeText(state.locationAnchor)) {
      const contract = getRuleContractInput(ruleId, (entry) => entry.field.includes('scene.scenePropOverrides[propId].holder'))
      if (contract) missingContracts.push(contract)
    }
    if (
      state.present
      && prop.requiresFaceStateWhenPresent
      && !normalizeText(state.visibleFace)
      && (!isContained || containmentVisibility === 'fully_visible')
    ) {
      const contract = getRuleContractInput(ruleId, (entry) => entry.field.includes('scene.scenePropOverrides[propId].visibleFace'))
      if (contract) missingContracts.push(contract)
    }
    if (state.present && !normalizeText(state.visualContentKey)) {
      const contract = getRuleContractInput(ruleId, (entry) => entry.field === 'prop.visualContentKey')
      if (contract) missingContracts.push(contract)
    }
  })

  if (triggered.length === 0) {
    return createRuleResult({ ruleId })
  }

  const propNames = triggered.map((prop) => prop.name || prop.prop_id)
  return createRuleResult({
    ruleId,
    status: 'warning',
    evaluationState: missingContracts.length > 0 ? 'non_evaluable' : 'evaluated',
    severity: 'warning',
    entityType: 'prop',
    entityIds: triggered.map((prop) => prop.prop_id),
    message: `Photo carrier/content continuity lacks authoritative staging input for ${propNames.join(', ')}.`,
    evidenceSource: 'render_state.props + scene-local prop entry',
    missingContracts,
    supportingIssues,
  })
}

function evaluateHandheldPropContinuityRule(scene, props, propStates, baseIssues) {
  const ruleId = 'rule.handheld.prop_continuity'
  const triggered = []
  const missingContracts = []
  const supportingIssues = []

  props
    .filter((prop) => getPropClass(prop, propStates[prop.prop_id]) === 'portable')
    .forEach((prop) => {
      const state = propStates[prop.prop_id]
      if (!state) return
      const propIssues = getIssueCodesForEntity(baseIssues, [
        'prop.portable.handheld_missing',
        'prop.portable.first_acquire_anchor_missing',
        'prop.portable.set_down_anchor_missing',
        'prop.timeline.handoff_evidence_missing',
        'prop.timeline.acquire_evidence_missing',
        'prop.timeline.resurrected',
        'prop.continuity.cross_boundary_invalid',
      ], [prop.prop_id])
      if (propIssues.length === 0) return

      triggered.push(prop)
      supportingIssues.push(...propIssues)

      if (propIssues.some((issue) => (
        issue.code === 'prop.timeline.acquire_evidence_missing'
        || issue.code === 'prop.timeline.resurrected'
      ))) {
        const contract = getRuleContractInput(ruleId, (entry) => entry.field.includes('scene.props_in_scene'))
        if (contract) missingContracts.push(contract)
      }
      if (propIssues.some((issue) => (
        issue.code === 'prop.portable.handheld_missing'
        || issue.code === 'prop.continuity.cross_boundary_invalid'
        || issue.code === 'prop.portable.first_acquire_anchor_missing'
      )) && !normalizeText(state.holder)) {
        const contract = getRuleContractInput(ruleId, (entry) => entry.field.includes('scene.scenePropOverrides[propId].holder'))
        if (contract) missingContracts.push(contract)
      }
      if (propIssues.some((issue) => issue.code === 'prop.timeline.handoff_evidence_missing')) {
        const contract = getRuleContractInput(ruleId, (entry) => entry.field.includes('scene.scenePropOverrides[propId].eventType'))
        if (contract) missingContracts.push(contract)
      }
      if (propIssues.some((issue) => (
        issue.code === 'prop.continuity.cross_boundary_invalid'
        || issue.code === 'prop.portable.first_acquire_anchor_missing'
        || issue.code === 'prop.portable.set_down_anchor_missing'
      )) && !normalizeText(state.locationAnchor)) {
        const contract = getRuleContractInput(ruleId, (entry) => entry.field === 'scene.scenePropOverrides[propId].locationAnchor')
        if (contract) missingContracts.push(contract)
      }
    })

  if (triggered.length === 0) {
    return createRuleResult({ ruleId })
  }

  const propNames = triggered.map((prop) => prop.name || prop.prop_id)
  return createRuleResult({
    ruleId,
    status: 'warning',
    evaluationState: missingContracts.length > 0 ? 'non_evaluable' : 'evaluated',
    severity: 'warning',
    entityType: 'prop',
    entityIds: triggered.map((prop) => prop.prop_id),
    message: `Handheld portable continuity is missing authoritative carry or transition input for ${propNames.join(', ')}.`,
    evidenceSource: 'render_state.props.timeline',
    missingContracts,
    supportingIssues,
  })
}

function evaluateVehicleBoundaryRule(scene, props, propStates, baseIssues) {
  const ruleId = 'rule.vehicle.boundary'
  const triggered = []
  const missingContracts = []
  const supportingIssues = []

  props
    .filter((prop) => getPropClass(prop, propStates[prop.prop_id]) === 'vehicle')
    .forEach((prop) => {
      const state = propStates[prop.prop_id]
      if (!state) return
      const propIssues = getIssueCodesForEntity(baseIssues, [
        'prop.vehicle.cross_boundary_invalid',
        'prop.timeline.resurrected',
        'prop.timeline.acquire_evidence_missing',
      ], [prop.prop_id])
      if (propIssues.length === 0) return

      triggered.push(prop)
      supportingIssues.push(...propIssues)

      if (propIssues.some((issue) => issue.code === 'prop.vehicle.cross_boundary_invalid') && !normalizeText(state.locationAnchor)) {
        const contract = getRuleContractInput(ruleId, (entry) => entry.field === 'scene.scenePropOverrides[propId].locationAnchor')
        if (contract) missingContracts.push(contract)
      }
      if (propIssues.some((issue) => issue.code === 'prop.timeline.resurrected' || issue.code === 'prop.timeline.acquire_evidence_missing')) {
        const contract = getRuleContractInput(ruleId, (entry) => entry.field.includes('scene.props_in_scene'))
        if (contract) missingContracts.push(contract)
      }
    })

  if (triggered.length === 0) {
    return createRuleResult({ ruleId })
  }

  const propNames = triggered.map((prop) => prop.name || prop.prop_id)
  return createRuleResult({
    ruleId,
    status: 'warning',
    evaluationState: missingContracts.length > 0 ? 'non_evaluable' : 'evaluated',
    severity: 'warning',
    entityType: 'prop',
    entityIds: triggered.map((prop) => prop.prop_id),
    message: `Vehicle continuity crosses boundaries without stable vehicle-local input for ${propNames.join(', ')}.`,
    evidenceSource: 'render_state.props.timeline',
    missingContracts,
    supportingIssues,
  })
}

function evaluateVariantActivationRule(scene, characters, characterStates, assignments, baseIssues) {
  const ruleId = 'rule.variant.activation'
  const triggered = []
  const missingContracts = []
  const supportingIssues = []

  characters.forEach((character) => {
    const variants = Array.isArray(character?.variants) ? character.variants : []
    if (variants.length === 0) return

    const characterState = characterStates[character.id] || characterStates[character.name] || null
    const sceneIssues = getIssueCodesForEntity(baseIssues, [
      'variant.activation.evidence_missing',
      'character.variant.scene_conflict_possible',
      'character.base_style.wardrobe_underspecified',
    ], [character.id || character.name])
    const variantIssues = baseIssues.filter((issue) => issue.code === 'variant.activation.evidence_missing' && issue.entityId.startsWith(`${character.id || character.name}:`))
    if (sceneIssues.length === 0 && variantIssues.length === 0 && characterState?.activeVariantId) return

    triggered.push(character)
    supportingIssues.push(...sceneIssues, ...variantIssues)

    if (variantIssues.length > 0) {
      const contract = getRuleContractInput(ruleId, (entry) => entry.field === 'character.variants[].activationEvidence')
      if (contract) missingContracts.push(contract)
    }
    const assignedVariantId = assignments[character.id] || assignments[character.name] || ''
    if (sceneIssues.some((issue) => issue.code === 'character.variant.scene_conflict_possible') && !assignedVariantId && !characterState?.activeVariantId) {
      const contract = getRuleContractInput(ruleId, (entry) => entry.field === 'scene.variant_assignments[characterId]')
      if (contract) missingContracts.push(contract)
    }
    if (sceneIssues.some((issue) => issue.code === 'character.base_style.wardrobe_underspecified')) {
      const contract = getRuleContractInput(ruleId, (entry) => entry.field === 'character.base_styling_core_en')
      if (contract) missingContracts.push(contract)
    }
  })

  if (triggered.length === 0) {
    return createRuleResult({ ruleId })
  }

  const characterNames = triggered.map((character) => character.name || character.id)
  return createRuleResult({
    ruleId,
    status: 'warning',
    evaluationState: missingContracts.length > 0 ? 'non_evaluable' : 'evaluated',
    severity: 'warning',
    entityType: 'character',
    entityIds: triggered.map((character) => character.id || character.name),
    message: `Variant activation lacks authoritative activation input for ${characterNames.join(', ')}.`,
    evidenceSource: 'character variants + render_state.characters',
    missingContracts,
    supportingIssues,
  })
}

function evaluateStagingAnchorRule(scene, characters, props, characterStates, propStates, baseIssues) {
  const ruleId = 'rule.staging.anchor'
  const triggered = []
  const missingContracts = []
  const supportingIssues = []

  Object.values(characterStates)
    .filter((state) => state?.present)
    .forEach((characterState) => {
      const character = characters.find((entry) => entry.id === characterState.id || entry.name === characterState.name)
      const charIssues = getIssueCodesForEntity(baseIssues, [
        'relation.staging.missing',
        'relation.staging.inconsistent',
        'relation.anchor.target_missing',
        'relation.anchor.vehicle_target_invalid',
      ], [characterState.id || characterState.name])

      if (charIssues.length === 0) return

      if (character) triggered.push(character)
      supportingIssues.push(...charIssues)

      if (charIssues.some((issue) => issue.code === 'relation.staging.missing' || issue.code === 'relation.staging.inconsistent' || issue.code === 'relation.anchor.target_missing')) {
        const contract = getRuleContractInput(ruleId, (entry) => entry.field === 'scene.relation_anchors[].subject_id | relation | target_id | target_type')
        if (contract) missingContracts.push(contract)
      }
      if (charIssues.some((issue) => issue.code === 'relation.staging.missing' || issue.code === 'relation.staging.inconsistent')) {
        const contract = getRuleContractInput(ruleId, (entry) => entry.field === 'scene.relation_anchors[].anchor')
        if (contract) missingContracts.push(contract)
      }
      if (charIssues.some((issue) => issue.code === 'relation.anchor.vehicle_target_invalid')) {
        const contract = getRuleContractInput(ruleId, (entry) => entry.field === 'prop.propClass')
        if (contract) missingContracts.push(contract)
      }
    })

  if (triggered.length === 0) {
    return createRuleResult({ ruleId })
  }

  const characterNames = triggered.map((character) => character.name || character.id)
  return createRuleResult({
    ruleId,
    status: 'warning',
    evaluationState: missingContracts.length > 0 ? 'non_evaluable' : 'evaluated',
    severity: 'warning',
    entityType: 'character',
    entityIds: triggered.map((character) => character.id || character.name),
    message: `Character staging lacks authoritative relation anchors for ${characterNames.join(', ')}.`,
    evidenceSource: 'scene.relation_anchors + render_state.props',
    missingContracts,
    supportingIssues,
  })
}

function evaluateGazeConstraintRule(scene, props, baseIssues) {
  const ruleId = 'rule.gaze.constraint'
  const cameraDirective = scene?.camera_directive && typeof scene.camera_directive === 'object'
    ? scene.camera_directive
    : null
  const focusTargetId = normalizeText(cameraDirective?.focus_target_id)
  const focusTargetType = normalizeText(cameraDirective?.focus_target_type)
  const missingContracts = []
  const supportingIssues = []
  const entityIds = []

  if (cameraDirective && !focusTargetId) {
    const contract = getRuleContractInput(ruleId, (entry) => entry.field === 'scene.camera_directive.focus_target_id')
    if (contract) missingContracts.push(contract)
  }
  if (cameraDirective && !focusTargetType) {
    const contract = getRuleContractInput(ruleId, (entry) => entry.field === 'scene.camera_directive.focus_target_type')
    if (contract) missingContracts.push(contract)
  }

  const focusIssues = baseIssues.filter((issue) => (
    issue.code === 'focus_target.prop_not_present'
    || issue.code === 'focus_target.prop_face_unresolved'
    || issue.code === 'focus_target.character_not_present'
    || issue.code === 'focus_target.missing_for_relation'
    || issue.code === 'focus_target.inconsistent_with_relation'
  ))
  supportingIssues.push(...focusIssues)
  focusIssues.forEach((issue) => {
    if (issue.entityId) entityIds.push(issue.entityId)
  })

  if (focusIssues.some((issue) => (
    issue.code === 'focus_target.prop_not_present'
    || issue.code === 'focus_target.prop_face_unresolved'
    || issue.code === 'focus_target.character_not_present'
  ))) {
    const targetProp = props.find((prop) => prop.prop_id === focusTargetId || prop.name === focusTargetId)
    if (targetProp && !focusIssues.some((issue) => issue.code === 'focus_target.prop_not_present')) {
      const contract = getRuleContractInput(ruleId, (entry) => entry.field === 'scene.relation_anchors[] | scene.physical_interactions')
      if (contract) missingContracts.push(contract)
    }
    if (!targetProp && focusIssues.some((issue) => issue.code === 'focus_target.character_not_present')) {
      const contract = getRuleContractInput(ruleId, (entry) => entry.field === 'scene.relation_anchors[] | scene.physical_interactions')
      if (contract) missingContracts.push(contract)
    }
  }

  if (focusIssues.some((issue) => issue.code === 'focus_target.missing_for_relation')) {
    const relationContract = getRuleContractInput(ruleId, (entry) => entry.field === 'scene.relation_anchors[] | scene.physical_interactions')
    if (relationContract) missingContracts.push(relationContract)
    const idContract = getRuleContractInput(ruleId, (entry) => entry.field === 'scene.camera_directive.focus_target_id')
    if (idContract) missingContracts.push(idContract)
    const typeContract = getRuleContractInput(ruleId, (entry) => entry.field === 'scene.camera_directive.focus_target_type')
    if (typeContract) missingContracts.push(typeContract)
  }

  if (focusIssues.some((issue) => issue.code === 'focus_target.inconsistent_with_relation')) {
    const relationContract = getRuleContractInput(ruleId, (entry) => entry.field === 'scene.relation_anchors[] | scene.physical_interactions')
    if (relationContract) missingContracts.push(relationContract)
  }

  if (supportingIssues.length === 0 && missingContracts.length === 0) {
    return createRuleResult({ ruleId })
  }

  return createRuleResult({
    ruleId,
    status: 'warning',
    evaluationState: missingContracts.length > 0 ? 'non_evaluable' : 'evaluated',
    severity: 'warning',
    entityType: 'scene',
    entityIds: entityIds.length > 0 ? entityIds : [getSceneEntityId(scene)],
    message: 'Gaze constraint continuity lacks authoritative target input for this shot.',
    evidenceSource: 'camera_directive',
    missingContracts,
    supportingIssues,
  })
}

function buildRuleValidation(scene, projectData, previousScene, baseValidation) {
  const characters = Array.isArray(projectData?.characters) ? projectData.characters : []
  const props = Array.isArray(projectData?.props) ? projectData.props : []
  const assignments = (scene?.variant_assignments && typeof scene.variant_assignments === 'object')
    ? scene.variant_assignments
    : {}
  const characterStates = scene?.render_state?.characters && typeof scene.render_state.characters === 'object'
    ? scene.render_state.characters
    : {}
  const propStates = scene?.render_state?.props && typeof scene.render_state.props === 'object'
    ? scene.render_state.props
    : {}
  const interactionAnalysis = analyzePhysicalInteractions(scene?.physical_interactions, props)

  const results = [
    evaluatePhotoCarrierContentRule(scene, props, propStates, interactionAnalysis, baseValidation.issues),
    evaluateHandheldPropContinuityRule(scene, props, propStates, baseValidation.issues),
    evaluateVehicleBoundaryRule(scene, props, propStates, baseValidation.issues),
    evaluateVariantActivationRule(scene, characters, characterStates, assignments, baseValidation.issues),
    evaluateStagingAnchorRule(scene, characters, props, characterStates, propStates, baseValidation.issues),
    evaluateGazeConstraintRule(scene, props, baseValidation.issues),
  ]

  const issues = results
    .filter((result) => result.status === 'warning')
    .map((result) => makeRuleIssue(result, scene))

  return createValidationRecord(issues, { results })
}

export function buildSceneValidation(scene, projectData, previousScene = null) {
  const base = buildBaseSceneValidation(scene, projectData, previousScene)
  const rules = buildRuleValidation(scene, projectData, previousScene, base)
  const mergedIssues = [...base.issues, ...rules.issues]
  const merged = createValidationRecord(mergedIssues)

  return {
    base,
    rules,
    status: merged.status,
    issues: merged.issues,
    summary: merged.summary,
  }
}

export function buildProjectValidationReport(projectData) {
  const scenes = Array.isArray(projectData?.scenes) ? projectData.scenes : []
  const flattened = scenes.flatMap((scene, index) => {
    const validation = scene?.validation || { issues: [], summary: { errorCount: 0, warningCount: 0, infoCount: 0 }, status: 'ok' }
    return (validation.issues || []).map((issue) => ({
      ...issue,
      sceneId: normalizeText(scene?.id || scene?.scene_id) || `scene_${index + 1}`,
      sceneLabel: getSceneLabel(scene, index),
    }))
  })
  const summary = summarizeIssues(flattened)
  const groupedWarnings = buildGroupedSceneWarningSummary(flattened)
  const variantAudits = buildProjectVariantContractAudits(projectData)
  const userFacingIssues = flattened.filter((issue) => issue?.blocking || !isUserHiddenDiagnosticIssue(issue))
  const internalIssues = flattened.filter((issue) => !issue?.blocking && isUserHiddenDiagnosticIssue(issue))
  const internalGroupedWarnings = groupedWarnings.filter((group) => (
    INTERNAL_ONLY_WARNING_CODES.includes(group.code)
    || TECHNICAL_INFO_WARNING_CODES.has(group.code)
  ))
  return {
    status: summary.status,
    summary: {
      errorCount: summary.errorCount,
      warningCount: summary.warningCount,
      infoCount: summary.infoCount,
      sceneCount: scenes.length,
    },
    issues: flattened,
    userFacingIssues,
    internalIssues,
    groupedWarnings,
    internalGroupedWarnings,
    variantAudits,
    userFacingInfo: buildProjectUserFacingInfoSummary(projectData, {
      issues: flattened,
      groupedWarnings,
      variantAudits,
    }),
  }
}

export function formatValidationIssue(issue) {
  const prefix = issue?.sceneLabel ? `${issue.sceneLabel}: ` : ''
  return `${prefix}${issue?.message || ''}`.trim()
}

export function formatValidationIssues(issues = []) {
  return issues.map(formatValidationIssue).filter(Boolean)
}

export function buildSceneDiagnosticPackage(scene, context = {}) {
  const validation = scene?.validation || { issues: [], summary: { errorCount: 0, warningCount: 0, infoCount: 0 }, status: 'ok' }
  const issues = Array.isArray(validation.issues) ? validation.issues : []
  const blockingIssues = issues.filter((issue) => issue.blocking)
  const warnings = issues.filter((issue) => issue.severity === 'warning')
  const internalDiagnostics = warnings.filter((issue) => isUserHiddenDiagnosticIssue(issue))
  const userFacingWarnings = warnings.filter((issue) => (
    !isUserHiddenDiagnosticIssue(issue)
  ))
  const info = issues.filter((issue) => issue.severity === 'info')
  const seedMeta = scene?.render_state?.derivedCaches?.visualPromptSeedMeta || {}
  const promptContext = buildEffectivePromptContext(scene, context.previousAuthoritativeScene || null)
  const badges = []
  const internalBadges = []

  if (scene?.sceneContextNeedsRefresh) {
    internalBadges.push({ id: 'scene-context-needs-refresh', tone: 'warning', label: 'Context refresh needed' })
  }
  if (scene?.characterPromptNeedsRefresh) {
    internalBadges.push({ id: 'character-prompt-stale', tone: 'warning', label: 'Character prompt stale' })
  }
  if (seedMeta.usedFallback) {
    internalBadges.push({ id: 'seed-fallback-used', tone: 'warning', label: 'Seed fallback used' })
  }
  if (warnings.some((issue) => issue.code === 'prompt.appearance.parity_mismatch')) {
    internalBadges.push({ id: 'prompt-appearance-parity', tone: 'warning', label: 'Prompt/appearance parity review' })
  }
  if (warnings.some((issue) => issue.code === 'scene.persistence.snapshot_stale')) {
    internalBadges.push({ id: 'historical-snapshot-stale', tone: 'warning', label: 'Historical snapshot stale' })
  }
  if (warnings.some((issue) => issue.code === 'scene.persistence.snapshot_untracked')) {
    internalBadges.push({ id: 'historical-snapshot-untracked', tone: 'warning', label: 'Historical snapshot untracked' })
  }
  if (warnings.some((issue) => issue.code === 'character.wardrobe.authority_mismatch')) {
    internalBadges.push({ id: 'wardrobe-authority-mismatch', tone: 'warning', label: 'Wardrobe authority mismatch' })
  }
  if (blockingIssues.length > 0) {
    badges.push({ id: 'has-blocking-authority-issue', tone: 'error', label: 'Generate blocked' })
  }
  const userFacingInfo = buildSceneUserFacingInfoItems(scene, warnings)
  userFacingInfo.forEach((item) => {
    badges.push({
      id: item.id,
      tone: item.tone === 'warning' ? 'warning' : 'info',
      label: item.label,
    })
  })
  if (userFacingWarnings.length > 0) {
    badges.push({ id: 'has-warning-issues', tone: 'warning', label: `${userFacingWarnings.length} warning${userFacingWarnings.length > 1 ? 's' : ''}` })
  }
  if (!isAuthoritativeScene(scene) && sceneHasText(scene)) {
    badges.push({ id: 'scene-not-authoritative', tone: 'warning', label: 'Suggestion only' })
  }

  buildPromptContextSourceSummary(promptContext.sources, [
    'setting',
    'timeOfDay',
    'weatherCondition',
    'spatialGroupId',
    'spatialRole',
    'backgroundPresence',
    'shotRefinement',
    'focusCharacters',
    'supportingCharacters',
    'offscreenCharacters',
    'visualPromptSeed',
  ]).forEach((entry) => {
    internalBadges.push({
      id: `soft-context-${entry}`,
      tone: 'warning',
      label: `Prompt context: ${entry}`,
    })
  })

  return {
    blockingIssues,
    warnings: userFacingWarnings,
    allWarnings: warnings,
    internalDiagnostics,
    info,
    badges,
    internalBadges,
    userFacingInfo,
    promptContext,
    renderSafe: blockingIssues.length === 0 && (isAuthoritativeScene(scene) || !sceneHasText(scene)),
  }
}

const PROMPT_ENVIRONMENT_PROVENANCE_FIELDS = Object.freeze([
  'setting',
  'timeOfDay',
  'weatherCondition',
  'spatialGroupId',
  'spatialRole',
  'backgroundPresence',
  'shotRefinement',
])

const LOCAL_STAGING_PROVENANCE_FIELDS = Object.freeze([
  'focusCharacters',
  'supportingCharacters',
  'offscreenCharacters',
  'visualPromptSeed',
])

function summarizeVariantEvidence(evidence) {
  return {
    locationIds: Array.from(evidence.locationIds),
    timeOfDay: Array.from(evidence.timeOfDay),
    keywords: Array.from(evidence.keywords),
    continuityModes: Array.from(evidence.continuityModes),
    priority: evidence.priority,
  }
}

function matchesActivationKeyword(evidence, scene) {
  if (evidence.keywords.size === 0) return false
  const sceneText = normalizeText(scene?.text).toLowerCase()
  if (!sceneText) return false
  return Array.from(evidence.keywords).some((keyword) => sceneText.includes(keyword))
}

function hasHardActivationMatch(evidence, scene) {
  const checks = []
  if (evidence.locationIds.size > 0) checks.push(matchesActivationLocation(evidence, scene))
  if (evidence.timeOfDay.size > 0) checks.push(matchesActivationTime(evidence, scene))
  if (evidence.keywords.size > 0) checks.push(matchesActivationKeyword(evidence, scene))
  if (checks.length === 0) return false
  return checks.every(Boolean)
}

function buildVariantSceneEntry(variant, scene, character, index = null) {
  const evidence = getVariantActivationEvidence(variant)
  const assignments = (scene?.variant_assignments && typeof scene.variant_assignments === 'object')
    ? scene.variant_assignments
    : {}
  const assignedVariantId = assignments[character?.id] || assignments[character?.name] || ''
  const explicitAssignment = assignedVariantId === variant?.variant_id
  const locationMatch = evidence.locationIds.size > 0 ? matchesActivationLocation(evidence, scene) : null
  const timeMatch = evidence.timeOfDay.size > 0 ? matchesActivationTime(evidence, scene) : null
  const keywordMatch = evidence.keywords.size > 0 ? matchesActivationKeyword(evidence, scene) : null
  const continuityModeMatch = evidence.continuityModes.size > 0 ? matchesContinuityModeHint(evidence, scene) : null
  const hardMatch = hasHardActivationMatch(evidence, scene)
  const activatable = explicitAssignment || hardMatch || Boolean(continuityModeMatch)

  return {
    sceneId: normalizeText(scene?.id || scene?.scene_id) || `scene_${index + 1}`,
    sceneLabel: getSceneLabel(scene, index),
    setting: normalizeText(scene?.setting),
    timeOfDay: normalizeText(scene?.timeOfDay),
    continuityMode: normalizeText(scene?.continuityMode),
    explicitAssignment,
    locationMatch,
    timeMatch,
    keywordMatch,
    continuityModeMatch,
    hardMatch,
    verdict: activatable ? 'activatable' : 'non-activatable',
  }
}

export function buildCharacterVariantSceneMatchMatrix(character, scenes = []) {
  const relevantScenes = (Array.isArray(scenes) ? scenes : []).filter((scene) => sceneIncludesCharacter(scene, character))
  return {
    characterId: character?.id || character?.name || '',
    characterName: character?.name || '',
    variants: (Array.isArray(character?.variants) ? character.variants : [])
      .filter(isMeaningfulVariant)
      .map((variant) => {
        const evidence = getVariantActivationEvidence(variant)
        const sceneMatches = relevantScenes.map((scene, index) => (
          buildVariantSceneEntry(variant, scene, character, index)
        ))
        return {
          variantId: variant?.variant_id || '',
          variantName: variant?.variant_name || '',
          activationEvidence: summarizeVariantEvidence(evidence),
          sceneMatches,
          verdict: sceneMatches.some((entry) => entry.verdict === 'activatable')
            ? 'activatable'
            : 'non-activatable',
        }
      }),
  }
}

export function buildProjectVariantSceneMatchMatrices(projectData) {
  const characters = Array.isArray(projectData?.characters) ? projectData.characters : []
  const scenes = Array.isArray(projectData?.scenes) ? projectData.scenes : []
  return characters
    .filter((character) => Array.isArray(character?.variants) && character.variants.some(isMeaningfulVariant))
    .map((character) => buildCharacterVariantSceneMatchMatrix(character, scenes))
}

function buildSceneVariantAuditSummary(scene, variantMatrices = []) {
  return variantMatrices
    .flatMap((matrix) => matrix.variants.map((variant) => {
      const sceneMatch = variant.sceneMatches.find((entry) => entry.sceneId === (normalizeText(scene?.id || scene?.scene_id)))
      if (!sceneMatch) return null
      const reasons = []
      if (sceneMatch.explicitAssignment) reasons.push('explicit-assignment')
      if (sceneMatch.hardMatch) reasons.push('hard-match')
      if (sceneMatch.continuityModeMatch) reasons.push('continuity-mode')
      if (reasons.length === 0) reasons.push('no-authoritative-match')
      return {
        characterId: matrix.characterId,
        characterName: matrix.characterName,
        variantId: variant.variantId,
        variantName: variant.variantName,
        verdict: sceneMatch.verdict,
        reasons,
      }
    }))
    .filter(Boolean)
}

export function buildProjectSceneDiagnosticDump(projectData) {
  const scenes = Array.isArray(projectData?.scenes) ? projectData.scenes : []
  const variantMatrices = buildProjectVariantSceneMatchMatrices(projectData)
  let previousAuthoritativeScene = null

  return scenes.map((scene, index) => {
    const diagnostic = buildSceneDiagnosticPackage(scene, { previousAuthoritativeScene })
    const warningCodes = (diagnostic.allWarnings || diagnostic.warnings).map((issue) => issue.code)
    const blockingCodes = diagnostic.blockingIssues.map((issue) => issue.code)
    const promptEnvironmentProvenance = buildPromptContextSourceSummary(
      diagnostic.promptContext.sources,
      PROMPT_ENVIRONMENT_PROVENANCE_FIELDS
    )
    const localStagingProvenance = buildPromptContextSourceSummary(
      diagnostic.promptContext.sources,
      LOCAL_STAGING_PROVENANCE_FIELDS
    )
    const entry = {
      sceneId: normalizeText(scene?.id || scene?.scene_id) || `scene_${index + 1}`,
      sceneLabel: getSceneLabel(scene, index),
      authorityStatus: normalizeText(scene?.authorityStatus) || 'suggestion',
      renderSafe: diagnostic.renderSafe,
      blockingCodes,
      warningCodes,
      refreshStatus: normalizeText(scene?.lastRefreshStatus) || inferSceneRefreshStatus(scene),
      refreshFailureSignature: normalizeText(scene?.lastRefreshFailureSignature),
      missingSoftMetadataFields: getMissingSoftMetadataFields(scene),
      promptContextProvenance: {
        environment: promptEnvironmentProvenance,
        localStaging: localStagingProvenance,
      },
      variantContractAuditSummary: buildSceneVariantAuditSummary(scene, variantMatrices),
      variantAssignments: (scene?.variant_assignments && typeof scene.variant_assignments === 'object')
        ? { ...scene.variant_assignments }
        : {},
      topLevelAuthority: {
        setting: normalizeText(scene?.setting),
        timeOfDay: normalizeText(scene?.timeOfDay),
        continuityMode: normalizeText(scene?.continuityMode),
      },
    }

    if (isAuthoritativeScene(scene)) {
      previousAuthoritativeScene = scene
    }

    return entry
  })
}

function parseRefreshFailureSignature(signature = '') {
  const normalized = normalizeText(signature)
  if (!normalized) {
    return { status: '', fields: [] }
  }
  const [statusPart, fieldPart = ''] = normalized.split(':')
  return {
    status: normalizeText(statusPart),
    fields: fieldPart
      .split(',')
      .map((value) => normalizeText(value))
      .filter(Boolean),
  }
}

export function buildRepeatedRefreshFailurePatternReport(projectData) {
  const scenes = Array.isArray(projectData?.scenes) ? projectData.scenes : []
  const escalatedScenes = scenes
    .map((scene, index) => {
      const sceneId = normalizeText(scene?.id || scene?.scene_id) || `scene_${index + 1}`
      const signature = parseRefreshFailureSignature(scene?.lastRefreshFailureSignature)
      const escalated = shouldEscalateRepeatedRefreshFailure(scene)
      return {
        sceneId,
        sceneLabel: getSceneLabel(scene, index),
        refreshStatus: normalizeText(scene?.lastRefreshStatus),
        signature: normalizeText(scene?.lastRefreshFailureSignature),
        signatureStatus: signature.status,
        signatureFields: signature.fields,
        consecutiveRefreshFailureCount: Number(scene?.consecutiveRefreshFailureCount || 0),
        escalated,
        sameMissingFields: escalated && signature.fields.length > 0,
        sameParseOrRefreshStatus: escalated && Boolean(signature.status || normalizeText(scene?.lastRefreshStatus)),
        neverAchievedHardSuccessReset: escalated && Number(scene?.consecutiveRefreshFailureCount || 0) >= 2,
      }
    })
    .filter((entry) => entry.escalated)

  return {
    scenes: escalatedScenes,
    categories: [
      {
        key: 'same_missing_fields',
        label: 'same signature repeated because same missing fields',
        scenes: escalatedScenes.filter((entry) => entry.sameMissingFields),
      },
      {
        key: 'same_parse_or_refresh_status',
        label: 'same signature repeated because same parse/refresh status',
        scenes: escalatedScenes.filter((entry) => entry.sameParseOrRefreshStatus),
      },
      {
        key: 'never_hard_success_reset',
        label: 'same signature repeated because scene never achieved hard-success reset',
        scenes: escalatedScenes.filter((entry) => entry.neverAchievedHardSuccessReset),
      },
    ].map((category) => ({
      ...category,
      count: category.scenes.length,
      sceneIds: category.scenes.map((entry) => entry.sceneId),
    })),
  }
}

export function buildWarningRootCauseClassification(projectData) {
  const sceneDiagnostics = buildProjectSceneDiagnosticDump(projectData)
  const categories = new Map([
    ['parser ingress bug', { classification: 'parser ingress bug', sceneIds: [], warningCodes: new Set() }],
    ['variant contract mismatch', { classification: 'variant contract mismatch', sceneIds: [], warningCodes: new Set() }],
    ['repeated refresh without hard-success reset', { classification: 'repeated refresh without hard-success reset', sceneIds: [], warningCodes: new Set() }],
    ['genuine soft fallback only', { classification: 'genuine soft fallback only', sceneIds: [], warningCodes: new Set() }],
  ])

  sceneDiagnostics.forEach((entry) => {
    const hasParserIngress = entry.warningCodes.includes('scene.context.cast_hint_corruption')
    const hasVariantContract = entry.warningCodes.includes('rule.variant.activation')
      || entry.warningCodes.includes('variant.activation.evidence_missing')
    const hasRepeatedRefresh = entry.warningCodes.includes('scene.context.refresh_failure_repeated')
    const hasSoftFallback = entry.warningCodes.includes('scene.context.soft_fallback_applied')

    if (hasParserIngress) {
      categories.get('parser ingress bug').sceneIds.push(entry.sceneId)
      entry.warningCodes
        .filter((code) => code === 'scene.context.cast_hint_corruption' || code === 'scene.context.soft_fallback_applied')
        .forEach((code) => categories.get('parser ingress bug').warningCodes.add(code))
    }

    if (hasVariantContract) {
      categories.get('variant contract mismatch').sceneIds.push(entry.sceneId)
      entry.warningCodes
        .filter((code) => code === 'rule.variant.activation' || code === 'variant.activation.evidence_missing')
        .forEach((code) => categories.get('variant contract mismatch').warningCodes.add(code))
    }

    if (hasRepeatedRefresh) {
      categories.get('repeated refresh without hard-success reset').sceneIds.push(entry.sceneId)
      categories.get('repeated refresh without hard-success reset').warningCodes.add('scene.context.refresh_failure_repeated')
    }

    if (hasSoftFallback && !hasParserIngress && !hasVariantContract && !hasRepeatedRefresh) {
      categories.get('genuine soft fallback only').sceneIds.push(entry.sceneId)
      categories.get('genuine soft fallback only').warningCodes.add('scene.context.soft_fallback_applied')
    }
  })

  return Array.from(categories.values()).map((entry) => ({
    classification: entry.classification,
    count: entry.sceneIds.length,
    sceneIds: entry.sceneIds,
    warningCodes: Array.from(entry.warningCodes),
  }))
}
