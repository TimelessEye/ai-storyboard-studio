import { useState, useRef, useEffect, useCallback } from 'react'
import {
  generateText,
  generateStructuredText,
  generateImage,
  buildDescriptionPrompt,
  buildSheetPrompt,
  buildLocationPrompt,
  buildSceneSplitPrompt,
  buildStep3EvidencePrompt,
  buildCharacterSheetSynthesisPrompt,
  buildBiometricRecoveryPrompt,
  buildContrastiveBiometricRecoveryPrompt,
  STEP3_EVIDENCE_ANALYSIS_SCHEMA,
  SCENE_SPLIT_SCHEMA,
  CHARACTER_DESCRIPTION_SCHEMA,
  BIOMETRIC_RECOVERY_SCHEMA,
} from '../utils/gemini'
import { splitImageHorizontally, fileToDataUrl } from '../utils/imageUtils'
import {
  assessVariantAuthority,
  buildNormalizedVariantBundle,
  buildNormalizedVariantSuggestion,
  hasActivationEvidence as hasVariantActivationEvidence,
} from '../utils/variantPolicy'
import {
  buildCharacterEmotionState,
  buildEvidenceSummary,
  composeBiometricDescriptionFromSlots,
  getCharacterSheetApprovedBiometricProse,
  getCharacterSheetApprovedStylingProse,
  getCharacterSheetDisplayBiometric,
  getCharacterSheetDisplayStyling,
  getActiveEmotionSelection,
  stabilizeStep3Analysis,
  withCharacterEmotionAuthorIntent,
} from '../utils/characterSheetStabilizer'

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

function normalizeNameToken(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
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
    ...((Array.isArray(characterEvidence?.activationStateCandidates) ? characterEvidence.activationStateCandidates : []).flatMap((candidate) => [
      ...(candidate?.transitionBlockIds || []),
      ...(candidate?.carryBlockIds || []),
    ])),
  ].filter(Number.isInteger)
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

function buildPriorAuthoritySummary(character = null) {
  if (!character || typeof character !== 'object') return ''
  const lines = []
  if (character.name) lines.push(`- Character name: ${character.name}`)
  if (character.biometric_description_en) {
    lines.push(`- Prior biometric authority: ${character.biometric_description_en}`)
  }
  if (character.base_styling_core_en || character.styling_description_en) {
    lines.push(`- Prior base: ${character.base_styling_core_en || character.styling_description_en}`)
  }
  if (character.default_outfit_state_en) {
    lines.push(`- Prior default outfit: ${character.default_outfit_state_en}`)
  }
  const removable = Array.isArray(character.removable_layers)
    ? character.removable_layers.map((layer) => layer?.description_en).filter(Boolean)
    : []
  if (removable.length > 0) {
    lines.push(`- Prior removable layers: ${removable.join('; ')}`)
  }
  const variants = Array.isArray(character.generated_variants)
    ? character.generated_variants.map((variant) => variant?.variant_name || variant?.description_en).filter(Boolean)
    : []
  if (variants.length > 0) {
    lines.push(`- Prior activation-ready variants: ${variants.join('; ')}`)
  }
  return lines.join('\n')
}

function buildPeerIdentitySummary(currentEvidence, allEvidence = [], existingCharacters = [], scenes = []) {
  const currentName = normalizeNameToken(currentEvidence?.name)
  const peers = (allEvidence || [])
    .filter((character) => normalizeNameToken(character?.name) && normalizeNameToken(character?.name) !== currentName)
    .slice(0, 4)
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
      prior?.biometric_description_en ? `prior biometric=${prior.biometric_description_en}` : '',
      (prior?.base_styling_core_en || prior?.styling_description_en) ? `prior base=${prior?.base_styling_core_en || prior?.styling_description_en}` : '',
    ].filter(Boolean)
    const joined = [...slotParts, ...priorParts].join(' | ')
    return joined ? `- ${peer.name}: ${joined}` : ''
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

function extractBiometricSignature(text) {
  const source = typeof text === 'string' ? text : ''
  return {
    face: source.match(/rounded-soft face geometry with simplified planes|rounded,\s*gentle face|longer oval face with a calmer jawline|longer oval face|narrow oval face|broad cheek planes|angular face/i)?.[0] || '',
    eyes: source.match(/large wide-set dark brown eyes with clean outlines and minimal internal detail|large wide-set eyes with clean outlines and minimal internal detail|wide-set dark brown eyes|narrower almond eyes with heavier lids|soft-lidded eyes|small alert eyes/i)?.[0] || '',
    brow: source.match(/thin understated brows|soft straight brows|defined arched brows/i)?.[0] || '',
    noseMouth: source.match(/tiny nose and small mouth treated as minimal marks|small nose and soft mouth|small nose and small mouth|neat short nose with a firmer mouth line|compact nose-mouth grouping with a short philtrum/i)?.[0] || '',
    body: source.match(/compact head-to-body proportions with a light, delicate build|light,?\s*delicate build|taller frame|taller, straighter frame|longer head-to-body proportions|narrow-shouldered frame/i)?.[0] || '',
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

function buildCharacterContextFromEvidence(script, blocks, characterEvidence) {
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
  const uniqueBlockIds = [...new Set(evidenceBlockIds)].sort((a, b) => a - b)
  if (uniqueBlockIds.length === 0) return buildCharacterContext(script, characterEvidence?.name || '')
  const windowed = new Set()
  uniqueBlockIds.forEach((blockId) => {
    for (let index = Math.max(0, blockId - 1); index <= Math.min(blocks.length - 1, blockId + 1); index += 1) {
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
  const fallback = buildCharacterContext(script, characterEvidence?.name || '')
  return [
    clusterHints.length > 0 ? `[character_coreference_cluster]\n${clusterHints.join(', ')}` : '',
    ownedContext ? `[owned_character_context]\n${ownedContext}` : '',
    ambiguousBlockIds.length > 0 ? `[ambiguous_blocks_excluded_from_identity]\n${ambiguousBlockIds.join(', ')}` : '',
    `[global_fallback_context]\n${fallback}`,
  ].filter(Boolean).join('\n\n').trim()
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
  authoritative_variants = [],
  generated_variants = [],
  emotions_detected = [],
  emotionMetadata = null,
  combinedSheet = null,
}) {
  const canonicalBase = (base_styling_core_en || styling_description_en || '').trim()
  const emotionState = buildCharacterEmotionState({
    priorCharacter: {
      emotionMetadata: emotionMetadata || {},
    },
    detected: emotions_detected,
    detectedSource: 'step3_character_record',
  })
  return {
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
    sheet_styling_summary_en: (sheet_styling_summary_en || sheet_base_styling_en || canonicalBase || '').trim(),
    sheetSerializationState: sheetSerializationState || '',
    sheetSerializationSource: sheetSerializationSource || '',
    removable_layers: Array.isArray(removable_layers) ? removable_layers.filter(Boolean) : [],
    baseStyleReviewRequired: false,
    emotionMetadata: emotionState.emotionMetadata,
    emotions: emotionState.emotions,
    combinedSheet,
    variants: (authoritative_variants || []).map((variant) => normalizeVariantBundle(variant, variant.generatedBy || 'user')),
    variantSuggestions: filterVariantSuggestions(canonicalBase, generated_variants || [], {
      defaultOutfitState: (default_outfit_state_en || '').trim(),
    }),
  }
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
function CharacterCard({ character, onUpdate, onDelete, apiKey, styleId, customImagePreviews = [], customStyleDescription = '', customPalette = [], backgrounds = [], scenes = [] }) {
  const [editingName,      setEditingName]      = useState(false)
  const [editingBiometric, setEditingBiometric] = useState(false)
  const [editingStyling,   setEditingStyling]   = useState(false)
  const [nameVal,          setNameVal]          = useState(character.name)
  const [bioVal,           setBioVal]           = useState(getCharacterSheetApprovedBiometricProse(character))
  const [stylingVal,       setStylingVal]       = useState(getCharacterSheetApprovedStylingProse(character))
  const [generating, setGenerating]   = useState(false)
  const [genError, setGenError]       = useState(null)
  const activeEmotions = getCharacterEmotionSelectionState(character)
  const displayBiometric = getCharacterSheetDisplayBiometric(character)
  const displayStyling = getCharacterSheetDisplayStyling(character)

  const handleNameSave = () => {
    if (nameVal.trim()) onUpdate({ ...character, name: nameVal.trim() })
    setEditingName(false)
  }
  const handleBiometricSave = () => {
    const nextBiometric = bioVal.trim()
    onUpdate({
      ...character,
      biometric_description_en: nextBiometric,
      sheet_biometric_description_en: nextBiometric,
      sheet_grounded_biometric_en: nextBiometric,
      sheet_style_default_biometric_en: '',
      sheet_unknown_biometric_en: '',
      sheet_biometric_summary_en: nextBiometric,
      sheet_identity_summary_en: nextBiometric,
    })
    setEditingBiometric(false)
  }
  const handleStylingSave = () => {
    const nextStyling = stylingVal.trim()
    const wardrobeNotes = (character.sheet_wardrobe_notes_en || '').trim()
    onUpdate({
      ...character,
      base_styling_core_en: nextStyling,
      styling_description_en: nextStyling,
      sheet_base_styling_en: nextStyling,
      sheet_grounded_styling_en: nextStyling,
      sheet_style_default_styling_en: '',
      sheet_unknown_styling_en: '',
      sheet_styling_summary_en: [nextStyling, wardrobeNotes].filter(Boolean).join(' ').trim() || nextStyling,
      baseStyleReviewRequired: false,
    })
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
              <div className="flex items-center gap-2 group">
                <h3 className="text-base font-semibold text-white">{character.name}</h3>
                <button onClick={() => { setNameVal(character.name); setEditingName(true) }}
                  className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-600 hover:text-gray-400">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                </button>
              </div>
            )}
            {/* 생체 특성 (Biometric) */}
            <div className="mt-1.5">
              <span className="text-[10px] text-gray-600 uppercase tracking-wide">Biometric</span>
              {editingBiometric ? (
                <textarea autoFocus value={bioVal}
                  onChange={e => setBioVal(e.target.value)}
                  onBlur={handleBiometricSave}
                  onKeyDown={e => { if (e.key==='Escape') setEditingBiometric(false) }}
                  rows={2}
                  className="mt-0.5 w-full bg-gray-800 border border-brand-500 rounded-lg px-2 py-1.5 text-xs text-gray-300 focus:outline-none resize-none"
                />
              ) : (
                <div className="flex items-start gap-1.5 group">
                  <p className="text-xs text-gray-500 leading-relaxed line-clamp-2">{displayBiometric || '(없음)'}</p>
                  <button onClick={() => { setBioVal(getCharacterSheetApprovedBiometricProse(character)); setEditingBiometric(true) }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-600 hover:text-gray-400 mt-0.5 flex-shrink-0">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                  </button>
                </div>
              )}
            </div>
            {/* 스타일링 (Styling) */}
            <div className="mt-1">
              <span className="text-[10px] text-gray-600 uppercase tracking-wide">Styling</span>
              {editingStyling ? (
                <textarea autoFocus value={stylingVal}
                  onChange={e => setStylingVal(e.target.value)}
                  onBlur={handleStylingSave}
                  onKeyDown={e => { if (e.key==='Escape') setEditingStyling(false) }}
                  rows={2}
                  className="mt-0.5 w-full bg-gray-800 border border-brand-500 rounded-lg px-2 py-1.5 text-xs text-gray-300 focus:outline-none resize-none"
                />
              ) : (
                <div className="flex items-start gap-1.5 group">
                  <p className="text-xs text-gray-500 leading-relaxed line-clamp-2">{displayStyling || '(없음)'}</p>
                  <button onClick={() => { setStylingVal(getCharacterSheetApprovedStylingProse(character)); setEditingStyling(true) }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-600 hover:text-gray-400 mt-0.5 flex-shrink-0">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                  </button>
                </div>
              )}
            </div>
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
        <div className="text-xs text-gray-500 mt-0.5 leading-relaxed">{location.description}</div>
        <div className="mt-1 text-xs text-gray-700 italic">프롬프트 텍스트에만 사용 · 이미지 생성 없음</div>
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
            {variants.length > 0 && <span className="text-xs text-amber-600">배리언트 {variants.length}개</span>}
          </div>
          <div className="text-xs text-gray-500 mt-0.5 leading-relaxed line-clamp-2">{prop.description_en || '(영문 설명 없음)'}</div>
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
function LoadingState({ emoji, title, sub }) {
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
  const [splitError,    setSplitError]    = useState(null)
  const [showAddChar, setShowAddChar] = useState(false)
  const [showAddLoc,  setShowAddLoc]  = useState(false)

  const characters = data.characters || []
  const locations  = data.locations  || []

  // 1차 분석 — AI로 인물·장소 추출
  const runAnalysis = useCallback(async () => {
    if (!apiKey) { setAnalysisError('API 키를 먼저 설정해주세요 (우상단 버튼)'); return }
    setStatus('analyzing')
    setAnalysisError(null)
    try {
      const script = data.script || ''
      const blocks = chunkScript(script)
      const evidencePrompt = buildStep3EvidencePrompt(blocks, data.customStyleDescription || '')
      const evidenceParsed = await generateStructuredText({
        prompt: evidencePrompt,
        apiKey,
        schema: STEP3_EVIDENCE_ANALYSIS_SCHEMA,
        maxOutputTokens: 8192,
        temperature: 0.2,
      })
      const evidenceCharacters = Array.isArray(evidenceParsed.characters) ? evidenceParsed.characters : []
      const draftCharacters = await Promise.all(evidenceCharacters.map(async (characterEvidence) => {
        const evidenceSummary = buildEvidenceSummary(characterEvidence)
        const scriptContext = buildCharacterContextFromEvidence(script, blocks, characterEvidence)
        const priorCharacter = resolveCharacterPrior(characterEvidence, data.characters || [], data.scenes || [])
        const priorAuthoritySummary = buildPriorAuthoritySummary(priorCharacter)
        const peerIdentitySummary = buildPeerIdentitySummary(characterEvidence, evidenceCharacters, data.characters || [], data.scenes || [])
        try {
          const synthesisPrompt = buildCharacterSheetSynthesisPrompt(
            characterEvidence.name,
            scriptContext,
            evidenceSummary,
            data.customStyleDescription || '',
            data.backgrounds || [],
            priorAuthoritySummary,
            peerIdentitySummary
          )
          const synthesized = await generateStructuredText({
            prompt: synthesisPrompt,
            apiKey,
            schema: CHARACTER_DESCRIPTION_SCHEMA,
            maxOutputTokens: 8192,
            temperature: 0.2,
          })
          let biometric = synthesized.biometric_description_en?.trim() || characterEvidence.biometric_hint_en || ''
          let recoveredBiometricSlots = null
          if (needsBiometricRecovery(biometric)) {
            const recoveryPrompt = buildBiometricRecoveryPrompt(
              characterEvidence.name,
              scriptContext,
              evidenceSummary,
              data.customStyleDescription || '',
              data.backgrounds || [],
              priorAuthoritySummary,
              peerIdentitySummary
            )
            const recovered = await generateStructuredText({
              prompt: recoveryPrompt,
              apiKey,
              schema: BIOMETRIC_RECOVERY_SCHEMA,
              maxOutputTokens: 8192,
              temperature: 0.2,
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
            if (recoveredBiometric) biometric = recoveredBiometric
          }
          return {
            name: characterEvidence.name,
            biometric_description_en: biometric,
            ...(recoveredBiometricSlots ? recoveredBiometricSlots : {}),
            base_styling_core_en: synthesized.base_styling_core_en?.trim() || synthesized.styling_description_en?.trim() || '',
            default_outfit_state_en: synthesized.default_outfit_state_en?.trim() || '',
            styling_description_en: synthesized.styling_description_en?.trim() || synthesized.base_styling_core_en?.trim() || '',
            removable_layers: Array.isArray(synthesized.removable_layers) ? synthesized.removable_layers : [],
            generated_variants: Array.isArray(synthesized.generated_variants) ? synthesized.generated_variants : [],
            emotions_detected: Array.isArray(synthesized.emotions_detected) ? synthesized.emotions_detected : [],
          }
        } catch {
          return null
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
        const refined = await generateStructuredText({
          prompt: refinedPrompt,
          apiKey,
          schema: CHARACTER_DESCRIPTION_SCHEMA,
          maxOutputTokens: 8192,
          temperature: 0.2,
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
        scenes: Array.isArray(data.scenes) ? data.scenes : [],
        existingCharacterPriors: Array.isArray(data.characters) ? data.characters : [],
      })
      const evidenceByName = new Map(
        evidenceCharacters.map((character) => [normalizeNameToken(character?.name), character])
      )
      const draftByName = new Map(
        resolvedDraftCharacters.map((character) => [normalizeNameToken(character?.name), character])
      )
      const stabilizedCharacters = Array.isArray(stabilized.characters) ? stabilized.characters : []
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
      if (overlapTargets.size > 0) {
        await Promise.all([...overlapTargets.values()].map(async ({ target, peer }) => {
          const targetKey = normalizeNameToken(target?.name)
          const targetEvidence = evidenceByName.get(targetKey)
          const targetDraft = draftByName.get(targetKey)
          if (!targetEvidence || !targetDraft) return
          const targetContext = buildCharacterContextFromEvidence(script, blocks, targetEvidence)
          const targetEvidenceSummary = buildEvidenceSummary(targetEvidence)
          const priorCharacter = resolveCharacterPrior(targetEvidence, data.characters || [], data.scenes || [])
          const priorAuthoritySummary = buildPriorAuthoritySummary(priorCharacter)
          const contrastivePrompt = buildContrastiveBiometricRecoveryPrompt(
            target.name,
            targetContext,
            target.biometric_description_en || targetDraft.biometric_description_en || '',
            target.base_styling_core_en || target.styling_description_en || targetDraft.base_styling_core_en || '',
            targetEvidenceSummary,
            peer?.name || '',
            peer?.biometric_description_en || '',
            peer?.base_styling_core_en || peer?.styling_description_en || '',
            data.customStyleDescription || '',
            data.backgrounds || [],
            priorAuthoritySummary
          )
          const recovered = await generateStructuredText({
            prompt: contrastivePrompt,
            apiKey,
            schema: BIOMETRIC_RECOVERY_SCHEMA,
            maxOutputTokens: 4096,
            temperature: 0.2,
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
          draftByName.set(targetKey, {
            ...targetDraft,
            biometric_description_en: recoveredBiometric,
            faceStructureHintEn: recovered.faceStructureHintEn || '',
            eyeConstructionHintEn: recovered.eyeConstructionHintEn || '',
            browHintEn: recovered.browHintEn || '',
            noseMouthHintEn: recovered.noseMouthHintEn || '',
            bodyFrameHintEn: recovered.bodyFrameHintEn || '',
            ageBandHintEn: recovered.ageBandHintEn || '',
            skinToneHintEn: recovered.skinToneHintEn || '',
            distinctiveMarkers: Array.isArray(recovered.distinctiveMarkers) ? recovered.distinctiveMarkers : [],
          })
        }))
        resolvedDraftCharacters = resolvedDraftCharacters.map((character) => draftByName.get(normalizeNameToken(character?.name)) || character)
        stabilized = stabilizeStep3Analysis({
          evidenceAnalysis: evidenceParsed,
          characterDrafts: resolvedDraftCharacters,
          scenes: Array.isArray(data.scenes) ? data.scenes : [],
          existingCharacterPriors: Array.isArray(data.characters) ? data.characters : [],
        })
      }
      const chars = (stabilized.characters || []).map((c, i) => ({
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
          sheet_styling_summary_en: c.sheet_styling_summary_en || c.sheet_base_styling_en || c.base_styling_core_en || c.styling_description_en || '',
          sheetSerializationState: c.sheetSerializationState || '',
          sheetSerializationSource: c.sheetSerializationSource || '',
          removable_layers: Array.isArray(c.removable_layers) ? c.removable_layers : [],
          generated_variants: Array.isArray(c.generated_variants) ? c.generated_variants : [],
          emotionMetadata: c.emotionMetadata || null,
          emotions_detected: Array.isArray(c.emotions_detected) ? c.emotions_detected : [],
          combinedSheet: null,
        }),
        biometricReviewRequired: Boolean(c.biometricReviewRequired),
        biometricReviewReasons: Array.isArray(c.biometricReviewReasons) ? c.biometricReviewReasons : [],
      }))
      const locs = (stabilized.places || []).map((l, i) => ({
        id: `loc_${i}`,
        name: l.name,
        description: l.description_en || '',
      }))
      const props = (stabilized.props || []).map((p, i) => ({
        prop_id:        p.prop_id || `prop_${String(i + 1).padStart(3, '0')}`,
        name:           p.name,
        description_en: p.description_en  || '',
        visual_content: p.visual_content  ?? '',
        asset_type:     p.asset_type      || 'prop',
        reference_image: null,
        variants: [],
      })).filter(p => p.name)
      onChange({ ...data, characters: chars, locations: locs, props })
      setStatus('done')
    } catch (e) {
      setAnalysisError(e.message)
      setStatus('error')
    }
  }, [data, onChange, apiKey])

  useEffect(() => { if (status === 'idle') runAnalysis() }, []) // eslint-disable-line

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

  if (status === 'analyzing') return <LoadingState emoji="🔍" title="인물·장소 분석 중" sub="AI가 대본 전체를 읽고 인물과 장소를 추출합니다" />
  if (status === 'splitting') return <LoadingState emoji="✂️" title="장면 분할 중" sub="AI가 이미지 1장 단위로 장면을 분리합니다" />
  if (status === 'error') return (
    <div className="max-w-3xl mx-auto px-4 py-20 text-center">
      <div className="text-4xl mb-4">⚠️</div>
      <p className="text-red-400 font-medium mb-2">분석 실패</p>
      <p className="text-gray-500 text-sm mb-6">{analysisError}</p>
      <button onClick={runAnalysis} className="px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-medium">다시 시도</button>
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
        <button onClick={runAnalysis} className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 hover:border-gray-600 transition-colors">재분석</button>
      </div>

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
      {props.length > 0 && (
        <section className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                🎭 주요 소품
                <span className="text-xs font-normal text-gray-600 bg-gray-800 px-2 py-0.5 rounded-full border border-gray-700">{props.length}개</span>
              </h2>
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
        <div className="mb-10">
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
