import {
  normalizeContinuityModeId,
  normalizeLocationId,
  normalizeTimeOfDayId,
  variantLooksDistinctFromBase,
} from './variantPolicy.js'
import {
  hasUserProvenancedManualOverride,
  materializeCharacterSheetAuthority,
  normalizeAuthoritySourceV2,
} from './characterSheetAuthorityV2.js'
import {
  getCreativeDraftPrimaryReviewCandidate,
  getSourceBackedReviewDisplayCandidate,
  sanitizeCreativeDraftsForAuthorityInput,
} from './characterSheetCreativeDrafts.js'

const OUTERWEAR_RE = /\b(cardigan|coat|jacket|scarf|shawl|apron|hoodie|blazer|vest|cloak|parka|sweater)\b/i
const FOOTWEAR_RE = /\b(shoes?|boots?|sandals?|sneakers?|heels?|loafers?|flats?|slippers?)\b/i
const HAIR_RE = /\b(hair|hairstyle|bob|braid|ponytail|bangs|fringe|bun|wavy|curly|straight|layered|shoulder-length|long hair|short hair)\b/i
const SILHOUETTE_RE = /\b(silhouette|a-line|fitted|loose|tailored|slim|oversized|midi|maxi|ankle-length|waistline|hemline|straight-cut|flared|pleated|dress|gown|skirt|trousers|pants)\b/i
const ANTI_STATE_RE = /\b(without|no\s+\w+|no\s+longer\s+wearing|not\s+wearing|base look only|base outfit only|plain base|without any)\b/i
const ABSENCE_WARDROBE_STATE_TYPE_RE = /^(?:off|removed|not_worn|not-worn|absent|without|no_layer)$/i
const ABSENCE_WARDROBE_STATE_TEXT_RE = /\b(?:has\s+taken\s+off|have\s+taken\s+off|taken\s+off|takes?\s+off|taking\s+off|removed|removes?|no\s+longer\s+wearing|not\s+wearing|without)\b/i
const PROP_LIKE_LAYER_RE = /\b(hydrangea|bouquet|flower|letter|photo|photograph|bottle|book|bag|basket|umbrella|boat|oar)\b/i
const WEARABLE_ARMOR_LAYER_RE = /\b(?:armor|armour|helmet|greaves?|shin guards?|leg guards?|leg armor|leg protection|breastplate|mail|cuirass)\b|(?:투구|갑옷|정강이\s*보호대)/iu
const ARMOR_HEAD_LAYER_RE = /\bhelmet\b|투구/iu
const ARMOR_TORSO_LAYER_RE = /\b(?:scale\s+armor|mail|breastplate|cuirass|armor|armour)\b|(?:비늘\s*갑옷|갑옷)/iu
const ARMOR_LEG_LAYER_RE = /\b(?:greaves?|shin guards?|leg guards?|leg armor|leg protection)\b|정강이\s*보호대/iu
const DIRECTORIAL_RE = /\b(moves? with the wind|windblown|flutters?|fluttering|streams? behind|glowing in|bathed in|illuminated by|caught in the breeze|blowing in the breeze|swaying|swayed by the wind|in the breeze|in dawn light|under the bright|soft dawn light)\b/i
const TRANSIENT_BODY_ACTION_RE = /\b(standing|looking|bending|approaching|running|walking|leaning|reaching|turning|facing|toward|down|deck|gaze|gazes)\b/i
const SCENE_LOCATION_STYLING_RE = /\b(on|at|in|inside|outside|toward|from|near|beside|by|through|room|window|table|alley|street|path|river|riverside|dock|pier|boat|deck|shore|waterside|scene|camera|gaze|looking|standing|running|walking|approaching|bending|reaching)\b/i
const STATE_TRANSITION_RE = /\b(puts?\s+on|putting\s+on|slips?\s+on|slipping\s+on|throws?\s+on|throwing\s+on|takes?\s+off|taking\s+off|removes?|removed|buttons?|unbuttons?|wraps?|wrapped|dons?|donning|wears?\s+after)\b/i
const CARRIED_PROP_STYLING_CLAUSE_RE = /\b(carries|carrying|carried|holds?|holding|held|opens?|opened|studies|studied|pockets?|pocketed|hands?|handed)\b/i
const PROP_HOLDER_RELATION_STYLING_RE = /\b(?:carrying|carries|holding|holds|opening|opened|studying|studied|pocketing|pocketed|handing|handed|clipped\s+to|attached\s+to|tucked\s+into)\b/i
const DEFAULT_OUTFIT_CLOTHING_BASELINE_RE = /\b(?:dress|uniform|tunic|robe|shirt|blouse|trousers|pants|skirt|boots?|sandals?|shoes?|garments?|outfit)\b/i
const DEFAULT_OUTFIT_ACTION_EVIDENCE_RE = /\b(?:plays?|playing|sings?|singing|performs?|performing|wields?|wielding|uses?|using|fights?|fighting|throws?|throwing|shoots?|shooting|strikes?|striking)\b/i
const DEFAULT_OUTFIT_EQUIPMENT_EVIDENCE_RE = /\b(?:weapons?|spear(?:head)?|javelin|sword|shield|bow|arrow|sling|stone|stones|armor|armour|helmet|greaves?|instrument|lyre|harp|tool)\b/i
const COLOR_RE = /\b(cream|pink|light pink|forest green|green|navy|dark navy|beige|brown|dark brown|blue|white|black)\b/i
const FACE_STRUCTURE_RE = /\b(face|jaw|cheek|oval|round(?:ed)?|angular|soft face|sharp face|heart-shaped)\b/i
const EYE_CONSTRUCTION_RE = /\b(eyes?|wide-set|close-set|almond(?:-shaped)?|round eyes?|hooded eyes?|heavy-lidded|double eyelids?|monolids?|clean outlines?|minimal internal detail|soft-lidded)\b/i
const BROW_RE = /\b(brows?|eyebrows?)\b/i
const NOSE_MOUTH_RE = /\b(nose|mouth|lips?)\b/i
const FACIAL_FEATURE_RE = /\b(eyes?|brows?|eyelids?|nose|mouth|lips?)\b/i
const BODY_FRAME_RE = /\b(build|frame|proportions?|head-to-body|slender|delicate|compact|petite|lanky|broad-shouldered|light build|tall(?:er)?(?:\s+(?:frame|build|stature|figure|proportions))?|short(?:er)?(?:\s+(?:frame|build|stature|figure|proportions))?)\b/i
const AGE_BAND_RE = /\b(child|teen(?:ager)?|young adult|adult|middle-aged|elderly|older)\b/i
const SKIN_TONE_RE = /\b(fair|light skin|pale|warm beige|olive|tan|dark skin|deep brown)\b/i
const DISTINCTIVE_MARKER_RE = /\b(freckles?|mole|scar|dimples?|eyelids?)\b/i
const GENERIC_BIOMETRIC_RE = /\b(delicate features|soft features|soft,\s*rounded face|rounded,?\s*gentle face|gentle face|light and compact build|light,?\s*compact build|light,?\s*delicate build)\b/i
const GENERIC_AGE_RE = /\b(young adult|adult|child|teen(?:ager)?|middle-aged|elderly|older)\b(?:[\s;:,]+(?:young adult|adult|child|teen(?:ager)?|middle-aged|elderly|older)\b)+/i
const UNSPECIFIED_BIOMETRIC_RE = /\bunspecified facial features(?: and body proportions)?|unspecified body proportions\b/i
const EPHEMERAL_BIOMETRIC_STATE_RE = /\b(just(?:[\s-]+)wok(?:e|en)(?:(?:[\s-]+)up|(?:[\s-]+)from(?:[\s-]+)sleep)?|woken(?:[\s-]+)(?:up|from(?:[\s-]+)sleep)|sleepy|tired|drowsy|exhausted|weary|crying|tearful|teary|startled|frightened|anxious|angry|sad|happy|worried|surprised)\b/i
const NON_STRUCTURAL_FACE_PHRASE_RE = /\bface\s+(?:(?:that\s+)?(?:looks?|seems?|appears?)\s+(?:like\s+)?(?:she|he|they|someone|a\s+person)|of\s+someone\s+who)\b/i
const BARE_FACE_STRUCTURE_RE = /^(?:a\s+|an\s+|the\s+)?(?:face|facial expression|expression|look|affect)$/i
const GENERIC_STYLING_SUBSTITUTE_RE = /\b(?:simple|plain|basic|generic|ordinary)\s+(?:top|shirt|blouse)\b|\b(?:top|shirt|blouse)\s+and\s+(?:trousers|pants)\b|\bshoulder-length\s+dark\s+hair\b|\ba\s+(?:woman|man|person|girl|boy)\s+with\s+(?:[a-z-]+\s+){0,3}hair\b/i
const GENERIC_DRESS_STYLING_RE = /\b(?:simple|plain|basic|generic|ordinary)\s+(?:,\s*)?(?:knee-length|midi|long)?\s*dress\b|\b(?:knee-length|midi)\s+dress\b(?:\s+with\s+a\s+(?:relaxed|simple|plain)\s+silhouette)?/i
const STABLE_OUTFIT_FAMILY_RE = /\b(?:dress|coat|cardigan|jacket|blazer|sweater|skirt|vest)\b/i
const VALID_EMOTION_IDS = ['neutral', 'happy', 'sad', 'surprised', 'angry', 'serene', 'worried', 'tense']
export const STYLING_PROJECTION_MODES = Object.freeze({
  BASE_ONLY: 'base_only',
  BASE_PLUS_SECONDARY_NOTES: 'base_plus_secondary_notes',
  ACTIVE_VARIANT_PRIMARY: 'active_variant_primary',
})
const STYLING_SECONDARY_LABEL_RE = /^(?:grounded|style-default|unknown|common default outfit state|primary removable layers?)\s*:/i
const STYLING_SECONDARY_LABEL_BOUNDARY_RE = /\s+\b(Grounded|Style-default|Unknown|Common default outfit state|Primary removable layers?)\s*:/g

const IDENTITY_SLOT_CONFIG = [
  { key: 'faceStructureHintEn', blockKey: 'faceStructureEvidenceBlockIds', label: 'Face structure hint' },
  { key: 'eyeConstructionHintEn', blockKey: 'eyeConstructionEvidenceBlockIds', label: 'Eye construction hint' },
  { key: 'browHintEn', blockKey: 'browEvidenceBlockIds', label: 'Brow hint' },
  { key: 'noseMouthHintEn', blockKey: 'noseMouthEvidenceBlockIds', label: 'Nose/mouth hint' },
  { key: 'facialFeatureHintEn', blockKey: 'facialFeatureEvidenceBlockIds', label: 'Facial feature hint' },
  { key: 'bodyFrameHintEn', blockKey: 'bodyFrameEvidenceBlockIds', label: 'Body/frame hint' },
  { key: 'ageBandHintEn', blockKey: 'ageBandEvidenceBlockIds', label: 'Age-band hint' },
  { key: 'skinToneHintEn', blockKey: 'skinToneEvidenceBlockIds', label: 'Skin-tone hint' },
]

const CORE_BIOMETRIC_SLOT_KEYS = [
  'faceStructureHintEn',
  'eyeConstructionHintEn',
  'browHintEn',
  'noseMouthHintEn',
  'bodyFrameHintEn',
]

const BIOMETRIC_SLOT_STATE_KEYS = [
  'faceStructureHintEn',
  'eyeConstructionHintEn',
  'browHintEn',
  'noseMouthHintEn',
  'bodyFrameHintEn',
  'ageBandHintEn',
  'skinToneHintEn',
  'distinctiveMarkers',
]

const BIOMETRIC_SLOT_COMPARISON_KEYS = [...CORE_BIOMETRIC_SLOT_KEYS, 'ageBandHintEn', 'skinToneHintEn', 'distinctiveMarkers']
const SAME_FACE_OVERLAP_THRESHOLD = 4
const DIFFERENTIATION_REVIEW_MIN_AXES = 2
const CAST_DIFFERENTIATION_MIN_AXES = 2
const NON_FAMILY_CAST_DIFFERENTIATION_MIN_AXES = 3
const FAMILY_CAST_DIFFERENTIATION_MIN_AXES = 2
const CARRY_OVER_PROSE_RE = /\badult(?:\s+and|\s*,)?\s+adult\b|,,|brows[^.]*brows|nose[^.]*nose|mouth[^.]*mouth/i
const LOW_INFORMATION_UNKNOWN_LABEL_RE = /\bstable\s+(?:hair|silhouette|footwear)\s+anchor\b/i

const SEMANTIC_BIOMETRIC_FAMILY_PATTERNS = {
  faceStructureHintEn: [
    ['rounded_soft', /\b(round(?:ed)?|soft|gentle|oval-to-round)\b.*\bface\b|\bface\b.*\b(round(?:ed)?|soft|gentle|oval-to-round)\b/i],
    ['long_oval', /\b(longer|elongated|long)\b.*\boval\b|\boval\b.*\b(longer|elongated|long)\b/i],
    ['narrow_tapered', /\b(narrow|tapered|slender)\b.*\b(face|oval|chin|jaw)\b|\b(face|oval|chin|jaw)\b.*\b(narrow|tapered|slender)\b/i],
    ['angular_defined', /\b(angular|defined|sharp|firmer)\b.*\b(face|jaw|cheek)\b|\b(face|jaw|cheek)\b.*\b(angular|defined|sharp|firmer)\b/i],
    ['broad_cheek', /\b(broad|wide)\b.*\bcheek\b|\bcheek\b.*\b(broad|wide)\b/i],
    ['heart_shaped', /\bheart[-\s]?shaped\b/i],
  ],
  eyeConstructionHintEn: [
    ['large_wide_open', /\b(large|open|round|forward-facing|wide-set|widely spaced)\b.*\beyes?\b|\beyes?\b.*\b(large|open|round|forward-facing|wide-set|widely spaced)\b/i],
    ['almond_heavy_lidded', /\b(almond|heavy-lidded|hooded|soft-lidded|downturned)\b.*\beyes?\b|\beyes?\b.*\b(almond|heavy-lidded|hooded|soft-lidded|downturned)\b/i],
    ['small_close_alert', /\b(small|close-set|closer together|alert)\b.*\beyes?\b|\beyes?\b.*\b(small|close-set|closer together|alert)\b/i],
    ['minimal_clean', /\b(clean outlines?|minimal internal detail|simple outlines?)\b/i],
  ],
  browHintEn: [
    ['thin_understated', /\b(thin|understated|sparse|fine)\b.*\bbrows?\b|\bbrows?\b.*\b(thin|understated|sparse|fine)\b/i],
    ['soft_straight', /\b(soft|straight|gentle|curved)\b.*\bbrows?\b|\bbrows?\b.*\b(soft|straight|gentle|curved)\b/i],
    ['defined_arched', /\b(defined|arched|firm)\b.*\bbrows?\b|\bbrows?\b.*\b(defined|arched|firm)\b/i],
  ],
  noseMouthHintEn: [
    ['tiny_minimal', /\b(tiny|minimal|dot-like|subtle)\b.*\b(nose|mouth|marks?)\b|\b(nose|mouth|marks?)\b.*\b(tiny|minimal|dot-like|subtle)\b/i],
    ['compact_short', /\b(compact|short|small)\b.*\b(nose|nose-mouth|philtrum|mouth)\b|\b(nose|nose-mouth|philtrum|mouth)\b.*\b(compact|short|small)\b/i],
    ['firm_defined', /\b(firm|defined|fine-lined|clean lines?)\b.*\b(nose|mouth|lips?|line)\b|\b(nose|mouth|lips?|line)\b.*\b(firm|defined|fine-lined|clean lines?)\b/i],
    ['soft_contour', /\b(soft|gentle|rounded)\b.*\b(nose|mouth|lips?|contours?)\b|\b(nose|mouth|lips?|contours?)\b.*\b(soft|gentle|rounded)\b/i],
  ],
  bodyFrameHintEn: [
    ['compact_delicate', /\b(compact|petite|small|light|delicate|head-to-body proportion is compact)\b/i],
    ['slender_graceful', /\b(slender|graceful|agile|finely proportioned)\b/i],
    ['taller_straight', /\b(tall(?:er)?|longer|straight(?:er)?|elongated)\b/i],
    ['narrow_shouldered', /\bnarrow-shouldered\b/i],
    ['sturdy_broad', /\b(sturdy|broad-shouldered|broad|solid)\b/i],
  ],
}

function collectOwnedIdentityBlockIds(evidence = {}) {
  return uniq([
    ...asArray(evidence?.ownedIdentityBlockIds),
    ...IDENTITY_SLOT_CONFIG.flatMap(({ blockKey }) => asArray(evidence?.[blockKey])),
    ...asArray(evidence?.distinctiveMarkerEvidenceBlockIds),
  ].filter(Number.isInteger))
}

function collectAmbiguousIdentityBlockIds(evidence = {}) {
  return uniq(asArray(evidence?.ambiguousIdentityBlockIds).filter(Number.isInteger))
}

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeNullableText(value) {
  const text = normalizeText(value)
  if (!text) return ''
  return /^(null|none|n\/a|undefined)$/i.test(text) ? '' : text
}

function normalizeName(value) {
  return normalizeText(value).toLowerCase()
}

function slugify(value, fallback = 'item') {
  const slug = normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return slug || fallback
}

function asArray(value) {
  return Array.isArray(value) ? value : []
}

function uniq(values) {
  return Array.from(new Set(values.filter((value) => value !== undefined && value !== null && value !== '')))
}

export function normalizeEmotionIds(values = [], { allowEmpty = false } = {}) {
  const normalized = uniq(
    asArray(values)
      .map((value) => normalizeText(value).toLowerCase())
      .filter((value) => VALID_EMOTION_IDS.includes(value) && value !== 'neutral')
  )
  if (allowEmpty && normalized.length === 0) return []
  return ['neutral', ...normalized]
}

export function buildEmotionMetadataRecord({
  priorMetadata = {},
  priorLegacyEmotions = [],
  detected,
  authorIntent,
  detectedSource = '',
  authorIntentSource = '',
} = {}) {
  const priorDetected = normalizeEmotionIds(priorMetadata?.detected || priorLegacyEmotions, { allowEmpty: true })
  const priorAuthorIntent = normalizeEmotionIds(priorMetadata?.authorIntent, { allowEmpty: true })
  const hasDetectedUpdate = detected !== undefined
  const hasAuthorIntentUpdate = authorIntent !== undefined
  const nextDetectedCandidate = hasDetectedUpdate ? normalizeEmotionIds(detected, { allowEmpty: true }) : priorDetected
  const nextAuthorIntent = hasAuthorIntentUpdate ? normalizeEmotionIds(authorIntent, { allowEmpty: true }) : priorAuthorIntent
  const nextDetected = nextDetectedCandidate.length > 0 ? nextDetectedCandidate : priorDetected
  const activeSelection = nextAuthorIntent.length > 0
    ? normalizeEmotionIds(nextAuthorIntent)
    : (nextDetected.length > 0 ? normalizeEmotionIds(nextDetected) : ['neutral'])
  const selectedSource = nextAuthorIntent.length > 0
    ? 'authorIntent'
    : (nextDetected.length > 0 ? 'detected' : 'default_neutral')
  const changed = (
    JSON.stringify(nextDetected) !== JSON.stringify(priorDetected)
    || JSON.stringify(nextAuthorIntent) !== JSON.stringify(priorAuthorIntent)
  )
  const nextVersion = Math.max(1, Number(priorMetadata?.version) || 0) + (changed ? 1 : 0)
  return {
    detected: nextDetected,
    authorIntent: nextAuthorIntent,
    activeSelection,
    selectedValue: activeSelection,
    selectedSource,
    version: nextVersion,
    source: {
      detected: detectedSource || priorMetadata?.source?.detected || '',
      authorIntent: authorIntentSource || priorMetadata?.source?.authorIntent || '',
    },
  }
}

export function buildCharacterEmotionState({
  priorCharacter = {},
  detected,
  authorIntent,
  detectedSource = '',
  authorIntentSource = '',
} = {}) {
  const emotionMetadata = buildEmotionMetadataRecord({
    priorMetadata: priorCharacter?.emotionMetadata || {},
    priorLegacyEmotions: priorCharacter?.emotions || [],
    detected,
    authorIntent,
    detectedSource,
    authorIntentSource,
  })
  return {
    emotionMetadata,
    emotions_detected: emotionMetadata.detected,
    emotions: emotionMetadata.activeSelection,
  }
}

export function getActiveEmotionSelection(character = {}) {
  const fromMetadata = normalizeEmotionIds(
    character?.emotionMetadata?.selectedValue || character?.emotionMetadata?.activeSelection,
    { allowEmpty: true }
  )
  if (fromMetadata.length > 0) return normalizeEmotionIds(fromMetadata)
  return normalizeEmotionIds(character?.emotions)
}

export function withCharacterEmotionAuthorIntent(character = {}, nextAuthorIntent = [], source = 'user') {
  const emotionMetadata = buildEmotionMetadataRecord({
    priorMetadata: character?.emotionMetadata || {},
    priorLegacyEmotions: character?.emotions || [],
    authorIntent: nextAuthorIntent,
    authorIntentSource: source,
  })
  return {
    ...character,
    emotionMetadata,
    emotions: emotionMetadata.activeSelection,
  }
}

function buildAuthorityContext(character = {}, context = {}) {
  const detailTier = normalizeText(context?.detailTier || character?.characterSheetPrincipleState?.detailTier).toUpperCase() || ''
  return {
    ...context,
    detailTier,
    recurringMain: Boolean(context?.recurringMain || character?.recurringMainAuthorityState?.recurringMain),
  }
}

function materializeAuthority(character = {}, context = {}) {
  const sanitizedCharacter = sanitizeCreativeDraftsForAuthorityInput(character)
  return materializeCharacterSheetAuthority(
    sanitizedCharacter,
    buildAuthorityContext(sanitizedCharacter, context)
  )
}

function toBiometricProjection(decision = {}, materialized = {}) {
  return {
    selectedSource: decision?.selectedSource || '',
    selectedValue: decision?.selectedValue || '',
    userFacingDetailView: decision?.userFacingDetailView || '',
    selectedDispositionLegacy: decision?.selectedDispositionLegacy || lifecycleToLegacyDisposition(decision?.lifecycle || ''),
    selectedDisposition: decision?.selectedDisposition || decision?.selectedDispositionLegacy || lifecycleToLegacyDisposition(decision?.lifecycle || ''),
    lifecycle: decision?.lifecycle || 'draft',
    selectedAuthorityRejected: decision?.lifecycle !== 'approved',
    sourceLabelMismatch: Boolean(decision?.sourceLabelMismatch),
    qualityScore: Number.isFinite(decision?.qualityScore) ? decision.qualityScore : 0,
    biometricLowInfo: Boolean(decision?.biometricLowInfo),
    biometricAgeOnly: Boolean(decision?.biometricAgeOnly),
    roleTextInBiometric: Boolean(decision?.roleTextInBiometric),
    unresolvedRequiredFields: asArray(decision?.unresolvedRequiredFields),
    requiresReview: decision?.lifecycle === 'needs_review' || Boolean(decision?.requiresReview),
    authorIntent: decision?.authorIntent || {},
    detectedState: decision?.detectedState || {},
    projectedState: decision?.projectedState || {},
    canonicalState: decision?.canonicalState || {},
    diagnostics: materialized?.diagnostics?.selectedSource || {},
    reviewDisplay: materialized?.diagnostics?.reviewDisplay?.biometric || decision?.reviewDisplay || '',
  }
}

function normalizeProjectionObject(value) {
  return value && typeof value === 'object' ? value : {}
}

function normalizeStylingProjectionClause(entry = {}) {
  const detailText = cleanSentenceArtifacts(normalizeText(entry?.detailText || entry?.rawText || ''))
  if (!detailText) return null
  const canonicalLabel = cleanSentenceArtifacts(normalizeText(entry?.canonicalLabel || ''))
  const canonicalLabels = uniq([
    ...asArray(entry?.canonicalLabels),
    ...buildCanonicalLabelsForStylingClause(entry),
    canonicalLabel,
  ]
    .map((value) => normalizeText(value))
    .filter(Boolean))
  return {
    detailText,
    canonicalLabel,
    canonicalLabels,
    detailSlots: {
      ...(entry?.detailSlots && typeof entry.detailSlots === 'object' ? entry.detailSlots : {}),
    },
  }
}

function collectDetectedRemovableLayerNotes(character = {}) {
  const explicitLayers = asArray(character?.removable_layers)
    .map((layer) => cleanSentenceArtifacts(cleanArticlePrefix(layer?.description_en || layer?.layer_id || '')))
    .filter(Boolean)
  const labelledNotes = [
    extractLabelledStylingNote(character?.sheet_styling_summary_en || '', 'primary removable layer'),
    extractLabelledStylingNote(character?.sheet_styling_summary_en || '', 'primary removable layers'),
    extractLabelledStylingNote(character?.sheet_wardrobe_notes_en || '', 'primary removable layer'),
    extractLabelledStylingNote(character?.sheet_wardrobe_notes_en || '', 'primary removable layers'),
  ]
    .map((value) => cleanSentenceArtifacts(value))
    .filter(Boolean)
  return dedupeRemovableLayerNotesByFamily([...explicitLayers, ...labelledNotes])
}

function dedupeRemovableLayerNotesByFamily(values = []) {
  const kept = []
  const seen = new Map()
  asArray(values).forEach((value) => {
    const note = cleanSentenceArtifacts(value)
    if (!note) return
    const family = removableLayerFamilyKey(note)
    const key = family || normalizeText(note).toLowerCase()
    if (!key) return
    const existingIndex = seen.get(key)
    if (Number.isInteger(existingIndex)) {
      const existing = kept[existingIndex] || ''
      if (isGenericRemovableLayerDescription(existing) && !isGenericRemovableLayerDescription(note)) {
        kept[existingIndex] = note
      }
      return
    }
    seen.set(key, kept.length)
    kept.push(note)
  })
  return kept
}

function collectDetectedGeneratedVariantNotes(character = {}, removableLayers = []) {
  return uniq(asArray(character?.generated_variants)
    .map((variant) => sanitizePrimaryStylingHeadline(
      variant?.description_en || variant?.description || variant?.variant_name || '',
      removableLayers,
      { allowRemovableLayer: true }
    ))
    .map((value) => cleanSentenceArtifacts(value))
    .filter(Boolean))
}

function normalizeStylingProjectionClauseCollection(values = []) {
  return asArray(values)
    .map((entry) => normalizeStylingProjectionClause(entry))
    .filter(Boolean)
}

function buildStylingProjectionCompatMetadata(character = {}, decision = {}, materialized = {}, previousProjection = {}) {
  const previous = normalizeProjectionObject(previousProjection)
  const removableLayers = asArray(character?.removable_layers)
  const previousClauseFallback = normalizeStylingProjectionClauseCollection([
    ...asArray(previous?.authorIntent?.baseAppearanceClauses),
    ...asArray(previous?.canonicalState?.baseAppearance),
  ])
  const previousHeadline = sanitizePrimaryStylingHeadline(
    previous?.primaryHeadline
    || previous?.authorIntent?.baseAppearanceHeadline
    || previousClauseFallback.map((entry) => entry.detailText).join(', '),
    removableLayers
  )
  const baseFromSheet = sanitizePrimaryStylingHeadline(character?.sheet_base_styling_en || '', removableLayers)
  const baseFromSummary = extractLegacyBaseAppearanceFromStylingSummary(character?.sheet_styling_summary_en || '', removableLayers)
  const baseFromAuthorIntent = sanitizePrimaryStylingHeadline(decision?.authorIntent?.baseAppearanceHeadline || '', removableLayers)
  const baseFromDecision = sanitizePrimaryStylingHeadline(
    decision?.canonicalState?.selectedValue
    || decision?.canonicalInternalView
    || materialized?.diagnostics?.reviewDisplay?.styling
    || materialized?.diagnostics?.candidateDisplay?.styling
    || '',
    removableLayers
  )
  const baseFromCurrent = sanitizePrimaryStylingHeadline(
    character?.base_styling_core_en || character?.styling_description_en || '',
    removableLayers
  )
  const baseCandidate = (
    baseFromSheet
    || baseFromSummary
    || baseFromAuthorIntent
    || baseFromDecision
    || baseFromCurrent
    || previousHeadline
  )
  const baseProjection = buildTypedStylingClauseProjection(baseCandidate, {
    removableLayers,
    allowRemovableLayer: false,
  })
  const baseHeadline = cleanSentenceArtifacts(baseProjection?.headline || baseCandidate || previousHeadline || '')
  const baseAppearanceClauses = normalizeStylingProjectionClauseCollection(baseProjection?.clauses)
  const resolvedBaseAppearanceClauses = baseAppearanceClauses.length > 0 ? baseAppearanceClauses : previousClauseFallback

  const activeVariantId = resolveActiveStylingVariantId(character) || normalizeText(previous?.activeVariantId || '')
  const activeVariant = resolveActiveStylingVariant(character, activeVariantId)
  const activeVariantPrimary = sanitizePrimaryStylingHeadline(
    activeVariant?.description_en || activeVariant?.description || '',
    removableLayers,
    { allowRemovableLayer: true }
  )
  const canUseActiveVariantPrimary = Boolean(
    activeVariantId
    && activeVariant
    && activeVariantPrimary
  )

  const removableLayerNotes = uniq([
    ...collectDetectedRemovableLayerNotes(character),
    ...asArray(previous?.detectedState?.removableLayerNotes).map((value) => cleanSentenceArtifacts(value)),
  ].filter(Boolean))
  const generatedVariantNotes = uniq([
    ...collectDetectedGeneratedVariantNotes(character, removableLayers),
    ...asArray(previous?.detectedState?.generatedVariantNotes).map((value) => cleanSentenceArtifacts(value)),
  ].filter(Boolean))
  const hasSecondaryNotes = removableLayerNotes.length > 0 || generatedVariantNotes.length > 0

  const projectionMode = canUseActiveVariantPrimary
    ? STYLING_PROJECTION_MODES.ACTIVE_VARIANT_PRIMARY
    : (hasSecondaryNotes
      ? STYLING_PROJECTION_MODES.BASE_PLUS_SECONDARY_NOTES
      : STYLING_PROJECTION_MODES.BASE_ONLY)
  const headlineSource = canUseActiveVariantPrimary ? 'active_variant' : 'base_appearance'
  const primaryHeadline = canUseActiveVariantPrimary
    ? activeVariantPrimary
    : (baseHeadline || sanitizePrimaryStylingHeadline(previous?.primaryHeadline || '', removableLayers))

  return {
    projectionMode,
    headlineSource,
    primaryHeadline,
    activeVariantId: canUseActiveVariantPrimary ? activeVariantId : '',
    authorIntent: {
      baseAppearanceHeadline: baseHeadline,
      baseAppearanceClauses: resolvedBaseAppearanceClauses,
    },
    canonicalState: {
      baseAppearance: resolvedBaseAppearanceClauses,
    },
    detectedState: {
      removableLayerNotes,
      generatedVariantNotes,
    },
  }
}

function toStylingProjection(decision = {}, materialized = {}, character = {}, previousProjection = {}) {
  const previous = normalizeProjectionObject(previousProjection)
  const compat = buildStylingProjectionCompatMetadata(character, decision, materialized, previous)
  const removableLayers = asArray(character?.removable_layers)
  const normalizeDisplayValue = (value) => (
    typeof value === 'string' ? sanitizePrimaryStylingHeadline(value, removableLayers, { allowRemovableLayer: true }) : value
  )
  const normalizedDetectedState = {
    ...(decision?.detectedState || {}),
    stylingSummary: normalizeDisplayValue(decision?.detectedState?.stylingSummary || ''),
    removableLayerNotes: compat.detectedState.removableLayerNotes,
    generatedVariantNotes: compat.detectedState.generatedVariantNotes,
  }
  const normalizedCanonicalState = {
    ...(decision?.canonicalState || {}),
    selectedValue: normalizeDisplayValue(decision?.canonicalState?.selectedValue || ''),
    baseAppearance: compat.canonicalState.baseAppearance,
  }
  const normalizedCanonicalInternalView = normalizeDisplayValue(
    decision?.canonicalInternalView || decision?.canonicalState || {}
  )
  const normalizedReviewDisplay = normalizeDisplayValue(
    materialized?.diagnostics?.reviewDisplay?.styling || decision?.reviewDisplay || ''
  )
  return {
    selectedSource: decision?.selectedSource || '',
    selectedValue: decision?.selectedValue || '',
    userFacingDetailView: decision?.userFacingDetailView || '',
    selectedDispositionLegacy: decision?.selectedDispositionLegacy || lifecycleToLegacyDisposition(decision?.lifecycle || ''),
    selectedDisposition: decision?.selectedDisposition || decision?.selectedDispositionLegacy || lifecycleToLegacyDisposition(decision?.lifecycle || ''),
    lifecycle: decision?.lifecycle || 'draft',
    selectedAuthorityRejected: decision?.lifecycle !== 'approved',
    sourceLabelMismatch: Boolean(decision?.sourceLabelMismatch),
    qualityScore: Number.isFinite(decision?.qualityScore) ? decision.qualityScore : 0,
    stylingLowInfo: Boolean(decision?.stylingLowInfo),
    stylingSingleAxisOnly: Boolean(decision?.stylingSingleAxisOnly),
    unresolvedRequiredFields: asArray(decision?.unresolvedRequiredFields),
    requiresReview: decision?.lifecycle === 'needs_review' || Boolean(decision?.requiresReview),
    projectionMode: compat.projectionMode,
    headlineSource: compat.headlineSource,
    primaryHeadline: compat.primaryHeadline,
    activeVariantId: compat.activeVariantId,
    canonicalInternalView: normalizedCanonicalInternalView,
    authorIntent: {
      ...(decision?.authorIntent || {}),
      baseAppearanceHeadline: compat.authorIntent.baseAppearanceHeadline,
      baseAppearanceClauses: compat.authorIntent.baseAppearanceClauses,
    },
    detectedState: normalizedDetectedState,
    projectedState: decision?.projectedState || {},
    canonicalState: normalizedCanonicalState,
    diagnostics: {
      ...(previous?.diagnostics && typeof previous.diagnostics === 'object' ? previous.diagnostics : {}),
      ...(materialized?.diagnostics?.selectedSource || {}),
      stylingProjection: {
        projectionMode: compat.projectionMode,
        headlineSource: compat.headlineSource,
        primaryHeadline: compat.primaryHeadline,
        activeVariantId: compat.activeVariantId,
      },
    },
    reviewDisplay: normalizedReviewDisplay,
  }
}

export function mapAuthorityDecisionToProjectionStateful({
  axis = 'biometric',
  previousProjection = {},
  decision = {},
  materialized = {},
  character = {},
} = {}) {
  const previous = normalizeProjectionObject(previousProjection)
  const next = axis === 'styling'
    ? toStylingProjection(decision, materialized, character, previous)
    : toBiometricProjection(decision, materialized)
  return {
    ...previous,
    ...next,
    selectedSource: next?.selectedSource || '',
    selectedValue: next?.selectedValue || '',
    lifecycle: next?.lifecycle || 'draft',
    selectedDispositionLegacy: next?.selectedDispositionLegacy || lifecycleToLegacyDisposition(next?.lifecycle || ''),
    selectedDisposition: next?.selectedDisposition || next?.selectedDispositionLegacy || lifecycleToLegacyDisposition(next?.lifecycle || ''),
    selectedAuthorityRejected: next?.lifecycle !== 'approved',
    requiresReview: next?.lifecycle === 'needs_review' || Boolean(next?.requiresReview),
    unresolvedRequiredFields: asArray(next?.unresolvedRequiredFields),
  }
}

export function applyMaterializedCharacterSheetAuthorityStateful(character = {}, context = {}) {
  const materialized = materializeAuthority(character, context)
  const sourceBackedStylingReview = getSourceBackedReviewDisplayCandidate(character, 'styling', context)
  const diagnostics = {
    ...(materialized.diagnostics && typeof materialized.diagnostics === 'object' ? materialized.diagnostics : {}),
    reviewDisplay: {
      ...(materialized.diagnostics?.reviewDisplay || {}),
      styling: materialized.approvedPrompt?.styling
        ? (materialized.diagnostics?.reviewDisplay?.styling || '')
        : (
          materialized.diagnostics?.reviewDisplay?.styling
          || sourceBackedStylingReview.reviewSummary
          || ''
        ),
    },
    candidateDisplay: {
      ...(materialized.diagnostics?.candidateDisplay || {}),
      styling: materialized.approvedPrompt?.styling
        ? (materialized.diagnostics?.candidateDisplay?.styling || '')
        : (
          materialized.diagnostics?.candidateDisplay?.styling
          || sourceBackedStylingReview.reviewSummary
          || ''
        ),
    },
    sourceBackedReviewDisplay: {
      ...(materialized.diagnostics?.sourceBackedReviewDisplay || {}),
      styling: sourceBackedStylingReview.hasCandidate
        ? {
          reviewSummary: sourceBackedStylingReview.reviewSummary,
          displayProvenance: sourceBackedStylingReview.displayProvenance,
          sourcePass: sourceBackedStylingReview.sourcePass,
          candidateIds: sourceBackedStylingReview.candidateIds,
          evidenceBlockIds: sourceBackedStylingReview.evidenceBlockIds,
          authorityLevel: 'review_only',
        }
        : null,
    },
  }
  return {
    ...character,
    ...materialized.legacyFields,
    characterSheetBiometricProjection: mapAuthorityDecisionToProjectionStateful({
      axis: 'biometric',
      previousProjection: character?.characterSheetBiometricProjection,
      decision: materialized.biometricDecision,
      materialized,
      character,
    }),
    characterSheetVariantProjection: mapAuthorityDecisionToProjectionStateful({
      axis: 'styling',
      previousProjection: character?.characterSheetVariantProjection,
      decision: materialized.stylingDecision,
      materialized,
      character,
    }),
    characterSheetAuthorityV2: {
      diagnostics,
      runFlags: materialized.runFlags,
    },
  }
}

function lifecycleToLegacyDisposition(value = '') {
  const lifecycle = normalizeText(value).toLowerCase()
  if (lifecycle === 'approved') return 'accepted'
  if (lifecycle === 'needs_review') return 'needs_review'
  return 'abstained'
}

export function getCharacterSheetDisplayBiometric(character = {}) {
  const manual = getApprovedManualAuthorityValue(character, 'biometric')
  if (manual) return manual
  return sanitizeApprovedSheetText(materializeAuthority(character).display?.biometric || '')
}

function getApprovedManualAuthorityValue(character = {}, axis = 'biometric') {
  const materialized = materializeAuthority(character)
  const decision = axis === 'styling'
    ? materialized?.stylingDecision
    : materialized?.biometricDecision
  if (
    decision?.lifecycle === 'approved'
    && normalizeAuthoritySourceV2(decision?.selectedSource || '') === 'manual_override'
    && typeof decision?.selectedValue === 'string'
  ) {
    return decision.selectedValue
  }
  return ''
}

function pickReviewOrCandidateDisplay(materialized = {}, axis = 'biometric') {
  const approved = sanitizeApprovedSheetText(materialized?.display?.[axis] || '')
  if (approved) return approved
  const review = sanitizeApprovedSheetText(materialized?.diagnostics?.reviewDisplay?.[axis] || '')
  if (review) return review
  return sanitizeApprovedSheetText(materialized?.diagnostics?.candidateDisplay?.[axis] || '')
}

function normalizeReviewOnlyDisplayArtifacts(value = '') {
  let text = cleanSentenceArtifacts(polishReviewOnlyDisplayProse(normalizeRepeatedStylingPhrases(value)))
  if (!text) return ''
  text = text
    .replace(/^AI draft\s*:\s*/i, '')
    .replace(/\b(?:Her|His|Their)\s+facial\b/g, 'facial')
    .replace(/\b(smaller compact impression),\s*\1\b/gi, '$1')
    .replace(/\boften paired\s*$/i, '')
    .replace(/,\s*often paired(?:[.!?]|$)/gi, '')
    .replace(/^(?:hair|face|body|palette|silhouette|outfit|garment|styling)\.\s*/i, '')
    .replace(/(^|[.!?;]\s*)(?:hair|face|body|palette|silhouette|outfit|garment|styling)\.\s+(?=(?:a|an|the)\s+)/gi, '$1')
    .replace(/\byoung[- ]adult impression,\s*young adult,\s*young[- ]adult impression\b/gi, 'young-adult impression')
    .replace(/\byoung[- ]adult impression,\s*young adult\b/gi, 'young-adult impression')
    .replace(/\byoung[- ]adult impression,\s*The character's young[- ]adult and\s*/gi, 'young-adult impression; The character is ')
    .replace(/\b(?:smooth|uncluttered|clean)\s+(?=(?:a|an|the)\s+)/gi, '')
  const commaFragments = text.split(',').map((fragment) => cleanSentenceArtifacts(fragment)).filter(Boolean)
  if (commaFragments.length > 1) {
    const kept = commaFragments.filter((fragment) => !/^(?:hair|face|body|palette|silhouette|outfit|garment|styling)$/i.test(normalizeText(fragment)))
    if (kept.length > 0) text = kept.join(', ')
  }
  text = text
    .replace(/^A\s+([^,.;!?]{2,40}),\s+presenting\s+a\s+([^.!?;]+)$/i, 'A $1 $2')
    .replace(/\b(A\s+[^.]*\bsilhouette)\.\s+presenting\s+a\s+[^.]*\bsilhouette\b/gi, '$1')
    .replace(/\b(young[- ]adult impression),\s*young adult,\s*The character's young adult and\s*/gi, '$1; The character is ')
    .replace(/\b(young adult),\s*The character's young adult and\s*/gi, '$1; The character is ')
    .replace(/\b([a-z][\w'-]*)\s+\1\b/gi, '$1')
  text = cleanSentenceArtifacts(polishReviewOnlyDisplayProse(normalizeRepeatedStylingPhrases(text)))
  if (/^(?:smooth|uncluttered|clean|simple|plain)$/i.test(text)) return ''
  if (/^(?:a|an|the)\s+(?:simple|plain|basic|generic)$/i.test(text)) return ''
  return text
}

export function hasBiometricReviewDisplayHygieneIssue(value = '') {
  const text = normalizeText(value).replace(/\s+/g, ' ')
  if (!text) return false
  return Boolean(
    /\bbrows?\s*\.\s*(?:child|teen(?:ager)?|young adult|adult|middle-aged(?: adult)?|elderly(?: adult)?)\b/i.test(text)
    || /\b(?:eyes?|nose|mouth|lips?|face|jaw|frame|build|proportions?)\s*\.\s*(?:child|teen(?:ager)?|young adult|adult|middle-aged(?: adult)?|elderly(?: adult)?)\b/i.test(text)
    || /\b(?:child|teen(?:ager)?|young adult|adult|middle-aged(?: adult)?|elderly(?: adult)?)\s*\.\s*(?:child|teen(?:ager)?|young adult|adult|middle-aged(?: adult)?|elderly(?: adult)?)\b/i.test(text)
    || /\b(?:child|teen(?:ager)?|young adult|adult|middle-aged(?: adult)?|elderly(?: adult)?)\s*\.\s*(?:compact|slender|petite|broad|tall|short|light|delicate|sturdy|head-to-body|body|frame|build|proportions?)\b/i.test(text)
    || /\b(?:child|teen(?:ager)?|young adult|adult|middle-aged(?: adult)?|elderly(?: adult)?)(?:\s*,\s*|\s+and\s+|\s+with\s+)(?:child|teen(?:ager)?|young adult|adult|middle-aged(?: adult)?|elderly(?: adult)?)\b/i.test(text)
    || /(?:^|[.!?]\s+)(?:child|teen(?:ager)?|young adult|adult|middle-aged(?: adult)?|elderly(?: adult)?)[.!?]?$/i.test(text)
  )
}

export function normalizeBiometricReviewOnlyDisplayArtifacts(value = '') {
  let text = normalizeReviewOnlyDisplayArtifacts(value)
  if (!text) return ''
  text = text
    .replace(/\b((?:thin|thick|soft|straight|arched|understated|sparse|fine|defined|curved|gentle|firm)[^.!?;]{0,60}\bbrows?)\s*\.\s*((?:child|teen(?:ager)?|young adult|adult|middle-aged(?: adult)?|elderly(?: adult)?))\s*\.\s*((?:compact|slender|petite|broad|tall|short|light|delicate|sturdy|head-to-body|body|frame|build|proportions?)[^.!?]*)/gi, '$1, $2 with $3')
    .replace(/\b((?:eyes?|nose|mouth|lips?|face|jaw|frame|build|proportions?)[^.!?;]{0,80})\s*\.\s*((?:child|teen(?:ager)?|young adult|adult|middle-aged(?: adult)?|elderly(?: adult)?))\s*\.\s*((?:compact|slender|petite|broad|tall|short|light|delicate|sturdy|head-to-body|body|frame|build|proportions?)[^.!?]*)/gi, '$1, $2 with $3')
    .replace(/\b((?:thin|thick|soft|straight|arched|understated|sparse|fine|defined|curved|gentle|firm)[^.!?;]{0,60}\bbrows?)\s*\.\s*((?:child|teen(?:ager)?|young adult|adult|middle-aged(?: adult)?|elderly(?: adult)?))\b/gi, '$1, $2')
    .replace(/\b((?:eyes?|nose|mouth|lips?|face|jaw|frame|build|proportions?)[^.!?;]{0,80})\s*\.\s*((?:child|teen(?:ager)?|young adult|adult|middle-aged(?: adult)?|elderly(?: adult)?))\b/gi, '$1, $2')
  text = cleanSentenceArtifacts(polishReviewOnlyDisplayProse(text))
  return hasBiometricReviewDisplayHygieneIssue(text) ? '' : text
}

export function getCharacterSheetAuthorityReviewBiometricDisplay(character = {}) {
  const diagnostics = character?.characterSheetAuthorityV2?.diagnostics || {}
  const candidates = [
    diagnostics?.reviewDisplay?.biometric,
    diagnostics?.candidateDisplay?.biometric,
    character?.characterSheetBiometricProjection?.reviewDisplay,
    character?.characterSheetBiometricProjection?.candidateDisplay,
  ]
  for (const candidate of candidates) {
    const normalized = normalizeBiometricReviewOnlyDisplayArtifacts(candidate || '')
    if (normalized && !isLowInformationUnknownNote(normalized)) return normalized
  }
  return ''
}

function extractFullCharacterReviewSlot(value = '', slot = 'biometric') {
  const text = normalizeText(value)
  if (!text) return ''
  if (slot === 'biometric') {
    const match = text.match(/\bBiometric\s*:\s*([\s\S]*?)(?=\bStyling\s*:|$)/i)
    return normalizeText(match?.[1] || '')
  }
  if (slot === 'styling') {
    const match = text.match(/\bStyling\s*:\s*([\s\S]*)$/i)
    return normalizeText(match?.[1] || '')
  }
  return ''
}

function getCreativeDraftReviewDisplayText(character = {}, slot = 'biometric', {
  removableLayers = [],
} = {}) {
  const primary = getCreativeDraftPrimaryReviewCandidate(character, slot)
  const directSummary = normalizeText(primary?.reviewSummary || '')
  const fullSummary = slot === 'fullCharacter'
    ? ''
    : extractFullCharacterReviewSlot(
      getCreativeDraftPrimaryReviewCandidate(character, 'fullCharacter')?.reviewSummary || '',
      slot
    )
  const summary = directSummary || fullSummary
  if (!summary) return ''
  const normalized = slot === 'styling'
    ? normalizeReviewOnlyDisplayArtifacts(
      sanitizePrimaryStylingHeadline(summary, removableLayers, { allowRemovableLayer: true })
    )
    : normalizeBiometricReviewOnlyDisplayArtifacts(summary)
  return normalized && !isLowInformationUnknownNote(normalized) ? normalized : ''
}

function getReviewIdentityContextDisplay(character = {}) {
  const roleValues = uniq([
    character?.role,
    character?.roleLabel,
    character?.storyRole,
    character?.storyFunction,
    character?.narrativeRole,
    character?.identityContext,
  ].map((value) => normalizeText(value)).filter(Boolean))
  if (roleValues.length === 0) return ''
  return normalizeReviewOnlyDisplayArtifacts(`Identity context: ${roleValues.join('; ')}`)
}

export function getCharacterSheetReviewBiometricDisplay(character = {}) {
  const materialized = materializeAuthority(character)
  const approvedManual = getApprovedManualAuthorityValue(character, 'biometric')
  if (approvedManual) return approvedManual
  const approved = sanitizeApprovedSheetText(materialized?.display?.biometric || '')
  if (approved) return approved
  const materializedDisplay = pickReviewOrCandidateDisplay(materialized, 'biometric')
  const directDiagnostics = normalizeText(
    getCharacterSheetAuthorityReviewBiometricDisplay(character)
  )
  const creativeDraftDisplay = getCreativeDraftReviewDisplayText(character, 'biometric')
  const identityContext = getReviewIdentityContextDisplay(character)
  return normalizeBiometricReviewOnlyDisplayArtifacts(
    materializedDisplay
    || directDiagnostics
    || creativeDraftDisplay
    || identityContext
  )
}

function hasStylingOrGarmentCueForDisplay(value = '') {
  const text = normalizeText(value)
  return Boolean(
    hasGarmentDetailCue(text)
    || HAIR_RE.test(text)
    || FOOTWEAR_RE.test(text)
    || extractPaletteFamily(text)
    || /\b(?:palette|color|uniform|robe|tunic|attire|clothing|garment|armor|armour)\b/i.test(text)
  )
}

function isBodyScaleOnlyStylingFragment(value = '') {
  const text = normalizeText(value)
  return Boolean(
    text
    && /\b(?:very\s+tall|towering|giant|3\s*meters?|metres?|meters?\s+in\s+height|height|body\s*frame|compact\s+build|broad\s+frame|large\s+build)\b/i.test(text)
    && !hasStylingOrGarmentCueForDisplay(text)
  )
}

function normalizeReviewDisplayClause(value = '', removableLayers = [], { allowRemovableLayer = false } = {}) {
  if (/^Source-backed review cue\s*:/i.test(normalizeText(value))) {
    return normalizeReviewOnlyDisplayArtifacts(value)
  }
  let normalized = normalizeReviewOnlyDisplayArtifacts(sanitizePrimaryStylingHeadline(value, removableLayers, { allowRemovableLayer }))
  if (!normalized) return ''
  normalized = normalizeReviewOnlyDisplayArtifacts(normalized.replace(/\bAI draft\s*:[\s\S]*?(?=\bRemovable layers?\s*:|$)/gi, ''))
  if (!normalized) return ''
  const fragments = splitStylingProjectionFragments(normalized)
  if (fragments.length > 1) {
    const kept = fragments.filter((fragment) => {
      const text = normalizeText(fragment)
      if (!text) return false
      if (/^AI draft\s*:/i.test(text)) return false
      if (/^Removable layers?\s*:/i.test(text)) return false
      if (isBodyScaleOnlyStylingFragment(text)) return false
      return true
    })
    normalized = normalizeReviewOnlyDisplayArtifacts(kept.join('. '))
    if (!normalized) return ''
  }
  if (/^AI draft\s*:/i.test(normalized)) return ''
  if (/^Removable layers?\s*:/i.test(normalized)) return ''
  const hasStylingOrGarmentCue = Boolean(
    hasStylingOrGarmentCueForDisplay(normalized)
  )
  const bodyScaleOnly = isBodyScaleOnlyStylingFragment(normalized) && !hasStylingOrGarmentCue
  if (bodyScaleOnly) return ''
  return normalized
}

function appendUniqueReviewClause(clauses = [], value = '', { splitFragments = true } = {}) {
  const clause = normalizeReviewOnlyDisplayArtifacts(value)
  if (!clause) return clauses
  if (splitFragments) {
    const fragments = splitStylingProjectionFragments(clause)
      .filter((fragment) => !/^hair$/i.test(normalizeText(fragment)))
    if (fragments.length > 1) {
      fragments.forEach((fragment) => appendUniqueReviewClause(clauses, fragment, { splitFragments: false }))
      return clauses
    }
  }
  const key = normalizeText(clause).toLowerCase()
  if (!key || clauses.some((entry) => normalizeText(entry).toLowerCase() === key)) return clauses
  clauses.push(clause)
  return clauses
}

function composeReviewStylingFallbackDisplay(character = {}, materialized = {}) {
  const removableLayers = asArray(character?.removable_layers)
  const projection = character?.characterSheetVariantProjection && typeof character.characterSheetVariantProjection === 'object'
    ? character.characterSheetVariantProjection
    : {}
  const clauses = []
  const creativeDraftSummary = getCreativeDraftReviewDisplayText(character, 'styling', { removableLayers })
  const primaryHeadline = normalizeReviewDisplayClause(projection?.primaryHeadline || '', removableLayers)
  const defaultOutfit = normalizeReviewDisplayClause(character?.default_outfit_state_en || '', removableLayers)
  const groundedHeadline = normalizeReviewDisplayClause(character?.sheet_grounded_styling_en || '', removableLayers)
  const directDiagnostics = normalizeReviewDisplayClause(
    character?.characterSheetAuthorityV2?.diagnostics?.reviewDisplay?.styling
    || character?.characterSheetAuthorityV2?.diagnostics?.candidateDisplay?.styling
    || '',
    removableLayers
  )
  const rawReview = normalizeReviewDisplayClause(
    materialized?.diagnostics?.reviewDisplay?.styling
    || projection?.reviewDisplay
    || projection?.detectedState?.stylingSummary
    || '',
    removableLayers
  )
  const rawCandidate = normalizeReviewDisplayClause(materialized?.diagnostics?.candidateDisplay?.styling || '', removableLayers)

  appendUniqueReviewClause(clauses, primaryHeadline, { splitFragments: false })
  appendUniqueReviewClause(clauses, defaultOutfit, { splitFragments: false })
  appendUniqueReviewClause(clauses, groundedHeadline)
  appendUniqueReviewClause(clauses, rawReview)
  appendUniqueReviewClause(clauses, rawCandidate)
  appendUniqueReviewClause(clauses, directDiagnostics)

  if (clauses.length === 0) {
    appendUniqueReviewClause(clauses, creativeDraftSummary, { splitFragments: false })
  }

  const removableNotes = dedupeRemovableLayerNotesByFamily([
    ...collectDetectedRemovableLayerNotes(character),
    ...asArray(projection?.detectedState?.removableLayerNotes).map((entry) => cleanSentenceArtifacts(entry)),
  ].filter(Boolean))
  const removableClause = removableNotes.length > 0
    ? `Removable layer${removableNotes.length > 1 ? 's' : ''}: ${removableNotes.join('; ')}`
    : ''
  appendUniqueReviewClause(clauses, removableClause, { splitFragments: false })

  return normalizeReviewOnlyDisplayArtifacts(cleanSentenceArtifacts(normalizeRepeatedStylingPhrases(clauses.join('. '))))
}

function isProjectionDerivedLegacyAuthority(character = {}) {
  return isProjectionDerivedDraftRecord(character)
}

const RELATION_ROLE_TEXT_RE = /\b(older sister|elder sister|older sibling|younger sister|younger sibling|sister|brother|mother|mom|father|dad|aunt|uncle)\b|\uC5B8\uB2C8|\uB204\uB098|\uC624\uBE60|\uD615|\uC5C4\uB9C8|\uC544\uBE60/i

function evaluateBiometricAuthorityQuality(value = '') {
  const text = sanitizeApprovedSheetText(value || '')
  const slots = extractBiometricSlots(text)
  const hasFaceStructure = Boolean(normalizeText(slots?.faceStructureHintEn))
  const hasEye = Boolean(normalizeText(slots?.eyeConstructionHintEn))
  const hasBrow = Boolean(normalizeText(slots?.browHintEn))
  const hasNoseMouth = Boolean(normalizeText(slots?.noseMouthHintEn))
  const hasBodyFrame = Boolean(normalizeText(slots?.bodyFrameHintEn))
  const hasAge = Boolean(normalizeAgeBandValue(slots?.ageBandHintEn || text))
  const axisCount = [hasFaceStructure, hasEye, hasBrow, hasNoseMouth, hasBodyFrame].filter(Boolean).length
  const biometricAgeOnly = Boolean(text) && hasAge && axisCount === 0
  const biometricAgeDominant = Boolean(text) && hasAge && axisCount < 3
  const labelledSecondary = /\b(grounded|style-default|unknown|common default outfit state|primary removable layers?)\s*:/i.test(text)
  const genericAnchorOnly = /\b(?:Her supporting biometric anchors include|supporting biometric anchors include)\s+(child|adult|young adult)\b/i.test(text)
  const ageTokenOnly = /^(?:her\s+supporting\s+biometric\s+anchors\s+include\s+)?(?:child|adult|young adult|teen|middle-aged(?: adult)?|elderly(?: adult)?)\.?$/i.test(text)
  const biometricLowInfo = !text
    || biometricAgeOnly
    || biometricAgeDominant
    || labelledSecondary
    || axisCount < 3
    || genericAnchorOnly
    || ageTokenOnly
    || /\b(child|adult|young adult)\s+(?:and|with)\s+\1\b/i.test(text)
  const roleTextInBiometric = RELATION_ROLE_TEXT_RE.test(text)
  const statePhraseInBiometric = hasBiometricHeadlineStatePhrase(text)
  const repeatedLowInfo = /\b(child|adult|young adult)\s*(?:and|with|,)\s*(child|adult|young adult)\b/i.test(text)
  const unresolvedRequiredFields = [
    hasFaceStructure ? '' : 'face_structure',
    hasEye ? '' : 'eye_construction',
    hasBrow ? '' : 'brow_shape',
    hasNoseMouth ? '' : 'nose_mouth',
    hasBodyFrame ? '' : 'body_frame',
  ].filter(Boolean)

  let score = 0
  if (hasFaceStructure) score += 1
  if (hasEye) score += 1
  if (hasBrow) score += 1
  if (hasNoseMouth) score += 1
  if (hasBodyFrame) score += 1
  if (hasAge && axisCount > 0) score += 1
  if (biometricAgeOnly) score -= 4
  if (biometricAgeDominant) score -= 3
  if (labelledSecondary) score -= 3
  if (genericAnchorOnly) score -= 4
  if (ageTokenOnly) score -= 4
  if (roleTextInBiometric) score -= 4
  if (statePhraseInBiometric) score -= 4
  if (repeatedLowInfo) score -= 2

  const accepted = Boolean(
    text
    && !biometricLowInfo
    && !roleTextInBiometric
    && !statePhraseInBiometric
    && !repeatedLowInfo
    && !labelledSecondary
    && axisCount >= 3
    && score >= 3
  )
  const disposition = accepted
    ? 'accepted'
    : (text
      ? ((roleTextInBiometric || statePhraseInBiometric || biometricAgeOnly) ? 'abstained' : 'needs_review')
      : 'abstained')

  return {
    score,
    biometricLowInfo: !accepted,
    biometricAgeOnly,
    biometricAgeDominant,
    roleTextInBiometric,
    statePhraseInBiometric,
    repeatedLowInfo,
    labelledSecondary,
    axisCount,
    unresolvedRequiredFields,
    disposition,
    accepted,
  }
}

function evaluateStylingAuthorityQuality(value = '', { allowRemovablePrimary = false } = {}) {
  const text = sanitizeApprovedSheetText(value || '')
  const axis = stylingHeadlineAxisState(text)
  const hasGarmentOrSilhouette = Boolean(axis?.stylingFamily || axis?.silhouetteBodyCue)
  const stylingSingleAxisOnly = Boolean(text) && [axis?.hair, hasGarmentOrSilhouette, axis?.paletteFamily].filter(Boolean).length <= 1
  const hairBareOnly = /^hair\.?$/i.test(text)
  const hairOnly = Boolean(text) && axis?.hair && !hasGarmentOrSilhouette && !axis?.paletteFamily
  const sleevelessOnly = /\b(?:a\s+|an\s+)?sleeveless dress\b\.?$/i.test(text)
  const singleGarmentOnly = Boolean(text)
    && !axis?.hair
    && !axis?.paletteFamily
    && /\b(?:dress|skirt|shirt|blouse|trousers|pants|coat|cardigan|jacket|blazer|sweater)\b/i.test(text)
    && tokenize(text).length <= 3
  const canonicalOnly = Boolean(text)
    && !hasGarmentDetailCue(text)
    && (/\b[a-z-]+-family palette\b/i.test(text) || /\bcontained bun\b/i.test(text))
  const removableOnly = Boolean(text)
    && OUTERWEAR_RE.test(text)
    && !axis?.hair
    && !axis?.paletteFamily
    && !hasGarmentDetailCue(text)
    && !allowRemovablePrimary
  const unresolvedRequiredFields = [
    axis?.hair ? '' : 'hair_axis',
    hasGarmentOrSilhouette ? '' : 'garment_or_silhouette_axis',
    axis?.paletteFamily ? '' : 'palette_axis',
  ].filter(Boolean)

  let score = 0
  if (axis?.hair) score += 1
  if (hasGarmentOrSilhouette) score += 1
  if (axis?.paletteFamily) score += 1
  if (hasGarmentDetailCue(text)) score += 1
  if (hairBareOnly) score -= 4
  if (hairOnly) score -= 3
  if (sleevelessOnly) score -= 3
  if (singleGarmentOnly) score -= 3
  if (canonicalOnly) score -= 2
  if (removableOnly) score -= 3
  if (stylingSingleAxisOnly) score -= 2

  const accepted = Boolean(
    text
    && score >= 2
    && !stylingSingleAxisOnly
    && !hairBareOnly
    && !hairOnly
    && !sleevelessOnly
    && !singleGarmentOnly
    && !canonicalOnly
    && !removableOnly
  )
  const disposition = accepted
    ? 'accepted'
    : (text
      ? ((hairBareOnly || hairOnly || sleevelessOnly || singleGarmentOnly || removableOnly) ? 'abstained' : 'needs_review')
      : 'abstained')
  return {
    score,
    stylingLowInfo: !accepted,
    stylingSingleAxisOnly,
    hairBareOnly,
    hairOnly,
    sleevelessOnly,
    singleGarmentOnly,
    canonicalOnly,
    removableOnly,
    unresolvedRequiredFields,
    disposition,
    accepted,
  }
}

function chooseAcceptedAuthorityCandidate(candidates = [], evaluator = () => ({ accepted: false, disposition: 'abstained' })) {
  const evaluated = asArray(candidates).map((candidate = {}) => {
    const value = sanitizeApprovedSheetText(candidate?.value || '')
    const quality = evaluator(value)
    return {
      source: candidate?.source || '',
      value,
      quality,
    }
  })
  const accepted = evaluated.find((entry) => entry?.quality?.accepted && entry?.value)
  if (accepted) {
    return {
      selectedSource: accepted.source,
      selectedValue: accepted.value,
      disposition: 'accepted',
      quality: accepted.quality,
      sourceLabelMismatch: false,
      evaluated,
    }
  }
  const review = evaluated.find((entry) => entry?.value && entry?.quality?.disposition === 'needs_review')
  if (review) {
    return {
      selectedSource: 'needs_review',
      selectedValue: '',
      disposition: 'needs_review',
      quality: review.quality,
      sourceLabelMismatch: false,
      evaluated,
    }
  }
  const abstained = evaluated.find((entry) => entry?.value)
  return {
    selectedSource: 'abstained',
    selectedValue: '',
    disposition: 'abstained',
    quality: abstained?.quality || evaluator(''),
    sourceLabelMismatch: false,
    evaluated,
  }
}

export function buildCharacterBiometricProjectionState(character = {}) {
  const materialized = materializeAuthority(character)
  return toBiometricProjection(materialized.biometricDecision, materialized)
}

export function getCharacterSheetApprovedBiometricProse(character = {}) {
  const manual = getApprovedManualAuthorityValue(character, 'biometric')
  if (manual) return manual
  return sanitizeApprovedSheetText(materializeAuthority(character).approvedPrompt?.biometric || '')
}

export function getCharacterSheetDisplayStyling(character = {}) {
  const manual = getApprovedManualAuthorityValue(character, 'styling')
  if (manual) return manual
  return sanitizeApprovedSheetText(materializeAuthority(character).display?.styling || '')
}

export function getCharacterSheetReviewStylingDisplay(character = {}) {
  const materialized = materializeAuthority(character)
  const approvedManual = getApprovedManualAuthorityValue(character, 'styling')
  if (approvedManual) return approvedManual
  const approved = sanitizeApprovedSheetText(materialized?.display?.styling || '')
  if (approved) return approved
  return composeReviewStylingFallbackDisplay(character, materialized)
}

function buildCanonicalInternalStylingSummary(clauses = []) {
  const labels = uniq(
    asArray(clauses)
      .flatMap((entry) => asArray(entry?.canonicalLabels))
      .map((value) => normalizeText(value))
      .filter(Boolean)
  )
  return cleanSentenceArtifacts(labels.join(', '))
}

function stylingProjectionDetailScore(projection = {}) {
  const clauses = asArray(projection?.clauses)
  if (!projection?.headline) return 0
  return clauses.reduce((score, entry = {}) => {
    const detail = normalizeText(entry?.detailText || entry?.rawText || '')
    const canonical = normalizeText(entry?.canonicalLabel || '')
    if (!detail) return score
    const filledDetailSlotCount = Object.values(entry?.detailSlots || {}).filter(Boolean).length
    const hasGarment = /\b(dress|skirt|coat|cardigan|jacket|blazer|shirt|blouse|trousers|pants|jeans|midi|maxi|sleeveless|long-sleeved|a-line)\b/i.test(detail)
    const hasHair = /\b(hair|bun|ponytail|braid|bob|bangs|fringe|waves?)\b/i.test(detail)
    let next = score + 2
    if (detail.length > canonical.length) next += 1
    if (hasGarment) next += 4
    if (entry?.type === 'generic') next += 2 + filledDetailSlotCount
    if (hasGarment && hasHair) next += 2
    if (/\b(cream|ivory|white|beige|linen|oat|sand|pink|rose|coral|blush|red|magenta|blue|navy|indigo|teal|green|olive|forest)\b/i.test(detail)) next += 1
    if (/\b(?:stable|tailored)\b.*\bsilhouette\b/i.test(detail)) next -= 1
    if (/\b[a-z-]+-family palette\b/i.test(detail)) next -= 3
    return next
  }, 0)
}

function chooseAuthoritativeBaseProjection(explicitProjection = {}, principleProjection = {}) {
  if (!principleProjection?.headline) return explicitProjection
  if (!explicitProjection?.headline) return principleProjection
  const explicitScore = stylingProjectionDetailScore(explicitProjection)
  const principleScore = stylingProjectionDetailScore(principleProjection)
  return principleScore >= explicitScore ? principleProjection : explicitProjection
}

export function getCharacterSheetApprovedStylingProse(character = {}) {
  const manual = getApprovedManualAuthorityValue(character, 'styling')
  if (manual) return manual
  return sanitizeApprovedSheetText(materializeAuthority(character).approvedPrompt?.styling || '')
}

export function getCharacterSheetEditBiometricInitialValue(character = {}) {
  return getCharacterSheetReviewBiometricDisplay(character)
}

export function getCharacterSheetEditStylingInitialValue(character = {}) {
  return getCharacterSheetReviewStylingDisplay(character)
}

export function buildCharacterStylingProjectionState(character = {}) {
  const materialized = materializeAuthority(character)
  return toStylingProjection(
    materialized.stylingDecision,
    materialized,
    character,
    character?.characterSheetVariantProjection
  )
}

function isOlderSisterRoleText(roleText = '') {
  return /\b(older sister|elder sister)\b|\uC5B8\uB2C8|\uB204\uB098/i.test(normalizeText(roleText))
}

function isAdultFamilyRoleText(roleText = '') {
  return /\b(older sister|elder sister|mother|mom)\b|\uC5B8\uB2C8|\uB204\uB098|\uC5C4\uB9C8|\uC5B4\uBA38\uB2C8/i.test(normalizeText(roleText))
}

function hasRelationDominantRoleContext(character = {}) {
  const roleText = [normalizeText(character?.name), ...asArray(character?.roleAliases)]
    .join(' ')
    .toLowerCase()
  return Boolean(
    /\b(older sister|elder sister|younger sister|older sibling|younger sibling|sister|brother|mother|mom|father|dad|aunt|uncle)\b/.test(roleText)
    || /\uC5B8\uB2C8|\uB204\uB098|\uC624\uBE60|\uD615|\uC5C4\uB9C8|\uC544\uBE60/.test(roleText)
  )
}

function suppressUngroundedMaturitySignals(slots = {}, evidence = {}, character = {}) {
  const next = { ...slots }
  const hasRelationContext = hasRelationDominantRoleContext(character)
  if (!hasRelationContext) return next
  const hasAgeEvidence = asArray(evidence?.ageBandEvidenceBlockIds).length > 0
  const hasBodyEvidence = asArray(evidence?.bodyFrameEvidenceBlockIds).length > 0
  if (!hasAgeEvidence) next.ageBandHintEn = ''
  if (!hasBodyEvidence && /\b(adult|mature|elderly|grown|womanly|manly)\b/i.test(normalizeText(next?.bodyFrameHintEn))) {
    next.bodyFrameHintEn = ''
  }
  return next
}

function normalizeAliases(values = []) {
  return uniq(values.map((value) => normalizeText(value)).filter(Boolean))
}

function tokenize(value) {
  return uniq(
    normalizeText(value)
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .map((token) => token.trim())
      .filter(Boolean)
  )
}

function extractAnchorSlots(value = '') {
  const text = normalizeText(value)
  const slots = {
    hair: pickAnchorClause([text], HAIR_RE, { rejectDirectorial: true, rejectOuterwear: true }),
    silhouette: pickAnchorClause([text], SILHOUETTE_RE, { rejectDirectorial: true }),
    footwear: pickAnchorClause([text], FOOTWEAR_RE, { rejectDirectorial: true }),
    outerwear: pickAnchorClause([text], OUTERWEAR_RE, { rejectDirectorial: true }),
    color: '',
  }
  const colorMatch = text.match(COLOR_RE)
  slots.color = colorMatch ? normalizeText(colorMatch[0]).toLowerCase() : ''
  return slots
}

function normalizeDistinctiveMarkers(value) {
  return uniq(
    asArray(value)
      .map((entry) => normalizeText(entry))
      .filter((entry) => entry && !HAIR_RE.test(entry) && !OUTERWEAR_RE.test(entry))
  )
}

function normalizeDistinctiveMarkerEvidence(evidence = {}) {
  const markers = normalizeDistinctiveMarkers(evidence?.distinctiveMarkers)
  if (asArray(evidence?.distinctiveMarkerEvidenceBlockIds).length === 0) return []
  return markers
}

function splitIntoPhrases(value) {
  return normalizeText(value)
    .split(/[.!?;\n,]+/)
    .map((entry) => normalizeText(entry))
    .filter(Boolean)
}

function normalizeAgeBandValue(value = '') {
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized) return ''
  if (/young adult|early twenties|late teens|twenties/.test(normalized)) return 'young adult'
  if (/teen(?:ager)?|adolescent/.test(normalized)) return 'teen'
  if (/middle-aged|middle aged|forties|fifties/.test(normalized)) return 'middle-aged adult'
  if (/elderly|older|senior/.test(normalized)) return 'elderly adult'
  if (/child|little girl|little boy|kid/.test(normalized)) return 'child'
  if (/\badult\b/.test(normalized)) return 'adult'
  return ''
}

function normalizeAgeBandFromSources(...values) {
  const canonical = uniq(values.map((value) => normalizeAgeBandValue(value)).filter(Boolean))
  if (canonical.length === 0) return ''
  const priority = ['child', 'teen', 'young adult', 'adult', 'middle-aged adult', 'elderly adult']
  for (const key of priority) {
    if (canonical.includes(key)) return key
  }
  return canonical[0]
}

function pickAnchorPhrase(sources = [], matcher, {
  rejectDirectorial = false,
  rejectOuterwear = false,
} = {}) {
  for (const source of sources) {
    for (const phrase of splitIntoPhrases(source)) {
      if (!matcher.test(phrase)) continue
      if (rejectDirectorial && DIRECTORIAL_RE.test(phrase)) continue
      if (rejectOuterwear && OUTERWEAR_RE.test(phrase)) continue
      return phrase
    }
  }
  return ''
}

function sanitizeOwnedIdentitySlotValue(key = '', value = '') {
  const text = normalizeText(value)
  if (!text) return ''
  if (key === 'ageBandHintEn') return normalizeAgeBandValue(text)
  if (key === 'faceStructureHintEn') {
    if (
      ((TRANSIENT_BODY_ACTION_RE.test(text) || SCENE_LOCATION_STYLING_RE.test(text)) && !FACE_STRUCTURE_RE.test(text))
      || isEphemeralBiometricStateOnly(text, FACE_STRUCTURE_RE)
    ) return ''
    return sanitizeFaceStructurePhrase(text)
  }
  if (key === 'bodyFrameHintEn') return sanitizeBodyFramePhrase(text)
  if (key === 'skinToneHintEn') return sanitizeSkinTonePhrase(text)
  const matcherByKey = {
    eyeConstructionHintEn: EYE_CONSTRUCTION_RE,
    browHintEn: BROW_RE,
    noseMouthHintEn: NOSE_MOUTH_RE,
    facialFeatureHintEn: FACIAL_FEATURE_RE,
  }
  const matcher = matcherByKey[key]
  if (
    matcher
    && (TRANSIENT_BODY_ACTION_RE.test(text) || SCENE_LOCATION_STYLING_RE.test(text))
    && !matcher.test(text)
  ) {
    return ''
  }
  if (matcher && EPHEMERAL_BIOMETRIC_STATE_RE.test(text)) {
    const cleaned = stripEphemeralBiometricStateLanguage(text)
    if (!cleaned || !matcher.test(cleaned)) return ''
    return cleaned
  }
  return normalizeSlotPhrase(text)
}

function ownedIdentitySlots(evidence = {}) {
  const slots = {}
  IDENTITY_SLOT_CONFIG.forEach(({ key, blockKey }) => {
    slots[key] = asArray(evidence?.[blockKey]).length > 0 ? sanitizeOwnedIdentitySlotValue(key, evidence?.[key]) : ''
  })
  if (slots.facialFeatureHintEn) {
    const derived = extractBiometricSlots(slots.facialFeatureHintEn)
    if (!slots.eyeConstructionHintEn) slots.eyeConstructionHintEn = derived.eyeConstructionHintEn
    if (!slots.browHintEn) slots.browHintEn = derived.browHintEn
    if (!slots.noseMouthHintEn) slots.noseMouthHintEn = derived.noseMouthHintEn
  }
  slots.ageBandHintEn = normalizeAgeBandValue(slots.ageBandHintEn)
  slots.distinctiveMarkers = normalizeDistinctiveMarkerEvidence(evidence)
  return slots
}

function isProjectionDerivedDraftRecord(draft = {}) {
  const state = normalizeText(draft?.sheetSerializationState).toLowerCase()
  const source = normalizeText(draft?.sheetSerializationSource).toLowerCase()
  return /approved_projection/.test(state) || /grounded_slots|trusted_prior_plus_grounded/.test(source)
}

function draftIdentitySlots(draft = {}) {
  const safeDraft = isProjectionDerivedDraftRecord(draft) ? {} : draft
  const textSlots = extractBiometricSlots(safeDraft?.biometric_description_en)
  const explicitDistinctiveMarkers = normalizeDistinctiveMarkers(
    safeDraft?.distinctiveMarkers || safeDraft?.biometricDistinctiveMarkers || safeDraft?.biometricSlots?.distinctiveMarkers
  )
  const explicit = {
    faceStructureHintEn: normalizeText(safeDraft?.faceStructureHintEn || safeDraft?.biometricSlots?.faceStructureHintEn),
    eyeConstructionHintEn: normalizeText(safeDraft?.eyeConstructionHintEn || safeDraft?.biometricSlots?.eyeConstructionHintEn),
    browHintEn: normalizeText(safeDraft?.browHintEn || safeDraft?.biometricSlots?.browHintEn),
    noseMouthHintEn: normalizeText(safeDraft?.noseMouthHintEn || safeDraft?.biometricSlots?.noseMouthHintEn),
    facialFeatureHintEn: normalizeText(safeDraft?.facialFeatureHintEn || safeDraft?.biometricSlots?.facialFeatureHintEn),
    bodyFrameHintEn: normalizeText(safeDraft?.bodyFrameHintEn || safeDraft?.biometricSlots?.bodyFrameHintEn),
    ageBandHintEn: normalizeText(safeDraft?.ageBandHintEn || safeDraft?.biometricSlots?.ageBandHintEn),
    skinToneHintEn: normalizeText(safeDraft?.skinToneHintEn || safeDraft?.biometricSlots?.skinToneHintEn),
    distinctiveMarkers: explicitDistinctiveMarkers,
  }
  const slotKeys = [
    'faceStructureHintEn',
    'eyeConstructionHintEn',
    'browHintEn',
    'noseMouthHintEn',
    'facialFeatureHintEn',
    'bodyFrameHintEn',
    'ageBandHintEn',
    'skinToneHintEn',
  ]
  const explicitFlags = Object.fromEntries(
    slotKeys.map((key) => [key, Boolean(normalizeText(explicit[key]))])
  )
  explicitFlags.distinctiveMarkers = explicitDistinctiveMarkers.length > 0
  return {
    slots: {
      ...textSlots,
      ...Object.fromEntries(
        slotKeys
          .filter((key) => explicitFlags[key])
          .map((key) => [key, explicit[key]])
      ),
      distinctiveMarkers: explicitFlags.distinctiveMarkers ? explicitDistinctiveMarkers : textSlots.distinctiveMarkers,
      ageBandHintEn: normalizeAgeBandValue(explicitFlags.ageBandHintEn ? explicit.ageBandHintEn : textSlots.ageBandHintEn),
    },
    explicitFlags,
  }
}

function extractBiometricSlots(value = '') {
  const text = normalizeText(value)
  const exactHeadToBodyCompact = /head-to-body proportion is compact/i.test(text)
    ? 'head-to-body proportion is compact'
    : ''
  const explicitBodyFrameMatch = extractBiometricSlotMatch(text, [
    /(compact head-to-body proportions with a light,\s*delicate build)/i,
    /(compact head-to-body proportions with a light delicate build)/i,
    /(head-to-body proportion is compact)/i,
    /(taller narrow-shouldered frame)/i,
    /(sturdier torso with slightly longer limbs)/i,
    /((?:compact|light|delicate|taller|sturdier|narrow-shouldered|broad-shouldered|head-to-body)[^.!?;]*(?:head-to-body proportions?|frame|build|torso|limbs|proportion is compact))/i,
  ])
  return {
    faceStructureHintEn: sanitizeFaceStructurePhrase(
      extractBiometricSlotMatch(text, [
        /(rounded-soft face geometry with simplified planes)/i,
        /(longer oval face with a calmer jawline)/i,
        /(narrow oval face with a tapered chin)/i,
        /(broad cheek planes with a short jawline)/i,
        /((?:rounded-soft|rounded|soft|narrow|longer|heart-shaped|angular|oval)[^.!?;]*face(?: geometry)?(?: with [^.!?;]*planes)?)/i,
      ]) || pickAnchorClause([text], FACE_STRUCTURE_RE, { rejectDirectorial: true })
    ),
    eyeConstructionHintEn: extractBiometricSlotMatch(text, [
      /(large wide-set(?: [a-z]+){0,2} eyes with clean outlines and minimal internal detail)/i,
      /(wide-set dark brown eyes)/i,
      /(narrower almond eyes with heavier lids)/i,
      /(small alert eyes set closer together)/i,
      /((?:(?:large|small|wide-set|close-set|narrower|soft-lidded|heavy-lidded)(?:\s+[a-z-]+){0,4}\s+)?eyes(?:\s+with\s+[^.!?;]+)?)/i,
    ]) || pickAnchorClause([text], EYE_CONSTRUCTION_RE, { rejectDirectorial: true }),
    browHintEn: extractBiometricSlotMatch(text, [
      /(thin understated brows)/i,
      /(soft straight brows)/i,
      /(defined arched brows)/i,
      /((?:(?:thin|soft|defined|arched|straight|understated)(?:\s+[a-z-]+){0,3}\s+)?brows)/i,
    ]) || pickAnchorClause([text], BROW_RE, { rejectDirectorial: true }),
    noseMouthHintEn: extractBiometricSlotMatch(text, [
      /(tiny nose and small mouth treated as minimal marks)/i,
      /(compact nose-mouth grouping with a short philtrum)/i,
      /(neat short nose with a firmer mouth line)/i,
      /((?:a\s+)?(?:tiny|small|short|compact|neat)(?:\s+[a-z-]+){0,5}\s+(?:nose|nose-mouth)(?:[^.!?;]*(?:mouth|philtrum|marks|line))?)/i,
    ]) || pickAnchorClause([text], NOSE_MOUTH_RE, { rejectDirectorial: true }),
    facialFeatureHintEn: pickAnchorClause([text], FACIAL_FEATURE_RE, { rejectDirectorial: true }),
    bodyFrameHintEn: sanitizeBodyFramePhrase(
      exactHeadToBodyCompact || explicitBodyFrameMatch || pickAnchorClause([text], BODY_FRAME_RE, { rejectDirectorial: true })
    ),
    ageBandHintEn: normalizeAgeBandValue(text),
    skinToneHintEn: extractBiometricSlotMatch(text, [
      /(fair,\s*soft complexion)/i,
      /(fair complexion)/i,
      /(soft complexion)/i,
      /(warm beige complexion)/i,
      /(olive complexion)/i,
      /(tan complexion)/i,
      /((?:fair|light skin|pale|warm beige|olive|tan|dark skin|deep brown)[^.!?;]*(?:complexion|skin))/i,
    ]) || pickAnchorClause([text], SKIN_TONE_RE, { rejectDirectorial: true }),
    distinctiveMarkers: uniq(
      splitIntoPhrases(text).filter((clause) => DISTINCTIVE_MARKER_RE.test(clause))
    ),
  }
}

function splitIntoClauses(value) {
  return normalizeText(value)
    .split(/[.!?;\n]+/)
    .map((entry) => normalizeText(entry))
    .filter(Boolean)
}

function normalizeCompositionArtifacts(value = '') {
  let text = normalizeText(value)
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/\s+,/g, ',')
    .replace(/,\s*([.!?;])/g, '$1')
    .replace(/,\s*$/g, '')
    .replace(/\s+\./g, '.')
    .replace(/\.\s*\./g, '.')
    .replace(/\b(\w+)(?:\s+and\s+|\s*,\s*)\1\b/gi, '$1')
    .replace(/\b(adult)(?:\s+and\s+adult|\s*,\s*adult)+\b/gi, '$1')
    .replace(/\b(hair)(?:\s+hair)+\b/gi, '$1')
    .replace(/(\b(?:dress|silhouette|coat|jacket|skirt|blouse|shirt|trousers|pants)\b)\s+(?=(?:her|his|their)\s+hair\b)/gi, '$1. ')
    .replace(/\s{2,}/g, ' ')
    .trim()
  for (let i = 0; i < 3; i += 1) {
    text = text
      .replace(/\b((?:short|long|medium-length|shoulder-length|wavy|curly|straight|layered|bobbed|braided)?\s*hair)\s+\1\b/gi, '$1')
      .replace(/\b((?:hair\s+(?:gathered|styled|treated|kept|forms|as|in|with)[^.!?;,]{0,72}))\s+\1\b/gi, '$1')
      .replace(/\b((?:a\s+stable|hair\s+gathered|hair\s+styled|hair\s+treated|medium-length\s+hair\s+kept)[^.!?]{10,160})\s+\1\b/gi, '$1')
      .replace(/\s{2,}/g, ' ')
      .trim()
  }
  return text
}

function extractBiometricSlotMatch(text = '', patterns = []) {
  for (const pattern of patterns) {
    const match = normalizeText(text).match(pattern)
    if (match) return normalizeSlotPhrase(match[1] || match[0])
  }
  return ''
}

function cleanArticlePrefix(value) {
  return normalizeText(value)
    .replace(/^(a|an|the)\s+/i, '')
    .replace(/[.!?]+$/g, '')
}

function titleCaseWords(value) {
  return cleanArticlePrefix(value)
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function pickAnchorClause(sources = [], matcher, {
  rejectDirectorial = false,
  rejectOuterwear = false,
} = {}) {
  for (const source of sources) {
    for (const clause of splitIntoClauses(source)) {
      if (!matcher.test(clause)) continue
      if (rejectDirectorial && DIRECTORIAL_RE.test(clause)) continue
      if (rejectOuterwear && OUTERWEAR_RE.test(clause)) continue
      return clause
    }
  }
  return ''
}

function containsNormalized(haystack = '', needle = '') {
  const left = normalizeText(haystack).toLowerCase()
  const right = normalizeText(needle).toLowerCase()
  return Boolean(left && right && left.includes(right))
}

function normalizeSlotPhrase(value = '') {
  return normalizeCompositionArtifacts(normalizeText(value)
    .replace(/^(?:[A-Z][\w'-]*)(?:\s+[A-Z][\w'-]*){0,3}\s+(?:has|have)\s+/, '')
    .replace(/^(?:[A-Z][\w'-]*)(?:\s+[A-Z][\w'-]*){0,3}\s+(?:is|are)\s+/, '')
    .replace(/^(?:[A-Z][\w'-]*)(?:\s+[A-Z][\w'-]*){0,3}\s+reads\s+as\s+/i, '')
    .replace(/^(she|he|they)\s+(has|have)\s+/i, '')
    .replace(/^(she|he|they)\s+(is|are)\s+/i, '')
    .replace(/^(she|he|they)\s+reads\s+as\s+/i, '')
    .replace(/^(with|and)\s+/i, '')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/\s+,\s*/g, ', ')
    .replace(/\b(her\s+supporting\s+biometric\s+anchors?\s+include|supporting\s+biometric\s+anchors?\s+include)\b/gi, '')
    .replace(/\b(she|her)\s+reads\s+as\b/gi, '')
    .replace(/\b(\w+),\s*\1\b/gi, '$1')
    .replace(/^[,;:\s]+/g, '')
    .replace(/[,;:\s]+$/g, '')
    .replace(/[.!?]+$/g, '')
    .trim())
}

function joinDescriptionList(values = []) {
  const cleaned = []
  values
    .map((value) => normalizeSlotPhrase(value))
    .filter(Boolean)
    .map((value) => value.replace(/^[A-Z]/, (letter) => letter.toLowerCase()))
    .forEach((value) => {
      const key = cleanArticlePrefix(value).toLowerCase()
      if (!key) return
      if (cleaned.some((existing) => {
        const existingKey = cleanArticlePrefix(existing).toLowerCase()
        return existingKey === key || existingKey.includes(key) || key.includes(existingKey)
      })) return
      cleaned.push(value)
    })
  if (cleaned.length === 0) return ''
  if (cleaned.length === 1) return cleaned[0]
  if (cleaned.length === 2) return `${cleaned[0]} and ${cleaned[1]}`
  return `${cleaned.slice(0, -1).join(', ')}, and ${cleaned.at(-1)}`
}

function ensureSentence(value = '') {
  const text = normalizeText(value)
  if (!text) return ''
  return /[.!?]$/.test(text) ? text : `${text}.`
}

function cleanSentenceArtifacts(value = '') {
  const clauses = splitIntoClauses(
    normalizeCompositionArtifacts(normalizeNullableText(value))
      .replace(/\.\.+/g, '.')
      .replace(/\s+\.\s+/g, '. ')
      .replace(/\s{2,}/g, ' ')
  )
  const normalizeClauseForComparison = (clause) => cleanArticlePrefix(clause)
    .toLowerCase()
    .replace(/^(she|he|they)\s+(has|have|wears|wear|is)\s+/i, '')
    .replace(/^[^\s]+\s+(has|have|wears|wear|is)\s+/i, '')
    .replace(/^(a|the)\s+(woman|man|person|girl|boy)\s+with\s+/i, '')
    .replace(/\bwears?\s+/gi, '')
    .replace(/\bhave?\s+/gi, '')
    .replace(/\bis\s+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  const deduped = []
  clauses.forEach((clause) => {
    const normalizedClause = normalizeClauseForComparison(clause)
    if (!normalizedClause) return
    const clauseTokens = new Set(tokenize(normalizedClause))
    const redundant = deduped.some((existing) => {
      const normalizedExisting = normalizeClauseForComparison(existing)
      const existingTokens = new Set(tokenize(normalizedExisting))
      const subsetRedundant = clauseTokens.size > 0
        && [...clauseTokens].every((token) => existingTokens.has(token))
      return normalizedExisting === normalizedClause
        || normalizedExisting.includes(normalizedClause)
        || normalizedClause.includes(normalizedExisting)
        || subsetRedundant
    })
    if (!redundant) deduped.push(clause)
  })
  return normalizeCompositionArtifacts(deduped.join('. '))
}

function sanitizeApprovedSheetText(value = '') {
  return cleanSentenceArtifacts(
    normalizeNullableText(value)
      .replace(/\bCommon default outfit state:\s*(?:null|none|n\/a|undefined)\.?\s*/gi, '')
      .replace(/\bPrimary removable layer(?:s)?:\s*(?:null|none|n\/a|undefined)\.?\s*/gi, '')
      .replace(/\bStyle-default:\s*(?:null|none|n\/a|undefined)\.?\s*/gi, '')
      .replace(/\bGrounded:\s*(?:null|none|n\/a|undefined)\.?\s*/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim()
  )
}

function escapeRegExp(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function normalizeRepeatedStylingPhrases(value = '') {
  let text = normalizeText(value)
  for (let i = 0; i < 4; i += 1) {
    text = text
      .replace(/\b((?:[a-z][\w'-]*\s+){1,16}[a-z][\w'-]*)(?:\s+\1\b)+/gi, '$1')
      .replace(/\b([a-z][\w'-]*)\s+\1\b/gi, '$1')
      .replace(/\s{2,}/g, ' ')
      .trim()
  }
  return text
}

function normalizeBrokenReviewSentenceJoins(value = '') {
  return normalizeText(value)
    .replace(
      /\b((?:very|quite|rather|extremely|especially|notably)\s+)?(large|small|tall|short|wide|narrow|broad|compact|long|slender|heavy|light|smooth|clean)\.\s+(?=(?:large|small|tall|short|wide|narrow|broad|compact|long|slender|heavy|light|smooth|clean)\s+(?:silhouette|frame|build|stature|figure|proportions|presence)\b)/gi,
      '$1$2 '
    )
}

function normalizeRepeatedConnectorAdverbs(value = '') {
  const seen = new Set()
  return normalizeText(value).replace(/\b(often|frequently|usually|commonly|generally|typically)\b\s*/gi, (match, adverb) => {
    const key = normalizeText(adverb).toLowerCase()
    if (!key || !seen.has(key)) {
      seen.add(key)
      return match
    }
    return ''
  })
}

function normalizeRepeatedBareDisplayTokens(value = '') {
  let text = normalizeText(value)
  const tokenFamilies = [
    'brows?',
    'eyebrows?',
    'eyes?',
    'nose',
    'mouth',
    'lips?',
  ]
  tokenFamilies.forEach((family) => {
    const familyRe = new RegExp(`\\b${family}\\b`, 'gi')
    let seen = false
    text = text.replace(familyRe, (match, offset, fullText) => {
      const before = fullText.slice(Math.max(0, offset - 36), offset)
      const after = fullText.slice(offset + match.length, offset + match.length + 36)
      const bareFragment = /(?:^|[,\s.;!?])(?:and\s+)?$/i.test(before) && /^(?:\s*(?:[,.;!?]|and\b|$))/i.test(after)
      if (!bareFragment) {
        seen = true
        return match
      }
      if (seen) return ''
      seen = true
      return match
    })
  })
  return text
    .replace(/,\s*(?:and\s+)?(?=,|[.;!?]|$)/g, '')
    .replace(/,\s*,+/g, ', ')
    .replace(/\s+,/g, ',')
    .replace(/,\s*([.;!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function polishReviewOnlyDisplayProse(value = '') {
  return normalizeRepeatedConnectorAdverbs(
    normalizeRepeatedBareDisplayTokens(
      normalizeBrokenReviewSentenceJoins(value)
    )
  )
}

function stripStylingSecondaryLabelBoundaries(value = '') {
  return normalizeText(value).replace(STYLING_SECONDARY_LABEL_BOUNDARY_RE, '. $1:')
}

function stripStylingSecondaryLabelPrefix(value = '') {
  return normalizeText(value)
    .replace(/^(?:grounded|style-default|unknown|common default outfit state|primary removable layers?)\s*:\s*/i, '')
    .trim()
}

function removeRemovableLayerPhrases(value = '', removableLayers = []) {
  let text = normalizeText(value)
  if (!text) return ''
  const descriptions = uniq(asArray(removableLayers)
    .flatMap((layer) => {
      const raw = cleanArticlePrefix(layer?.description_en || layer?.layer_id || '').replace(/[_-]+/g, ' ')
      const words = normalizeText(raw).split(/\s+/).filter(Boolean)
      const suffixes = words.length > 2
        ? words.slice(1, -1).map((_, index) => words.slice(index + 1).join(' ')).filter((entry) => entry.split(/\s+/).length >= 2)
        : []
      return [raw, ...suffixes]
    })
    .map((entry) => cleanArticlePrefix(entry))
    .filter(Boolean))
  descriptions
    .sort((left, right) => right.length - left.length)
    .forEach((description) => {
      const escapedDescription = escapeRegExp(description)
      text = text
        .replace(new RegExp(`\\s*(?:,?\\s*(?:and|with|plus|over)\\s+)?(?:a\\s+|an\\s+|the\\s+)?${escapedDescription}\\b`, 'gi'), '')
        .replace(/\s{2,}/g, ' ')
        .trim()
    })
  return cleanSentenceArtifacts(text)
}

function sanitizePrimaryStylingHeadline(value = '', removableLayers = [], { allowRemovableLayer = false } = {}) {
  const normalized = normalizeRepeatedStylingPhrases(stripStylingSecondaryLabelBoundaries(normalizeNullableText(value)))
  if (!normalized) return ''
  const primaryClauses = splitIntoClauses(normalized)
    .filter((clause) => !STYLING_SECONDARY_LABEL_RE.test(clause))
    .map((clause) => sanitizeApprovedSheetText(clause))
    .filter(Boolean)
  let headline = cleanSentenceArtifacts(primaryClauses.join('. '))
  if (!allowRemovableLayer) {
    headline = removeRemovableLayerPhrases(headline, removableLayers)
  }
  headline = cleanSentenceArtifacts(normalizeRepeatedStylingPhrases(headline))
  if (!headline || isLowInformationUnknownNote(headline)) return ''
  return headline
}

function sanitizeSecondaryStylingNote(value = '') {
  return cleanSentenceArtifacts(stripStylingSecondaryLabelPrefix(sanitizeApprovedSheetText(value)))
}

function splitStylingProjectionFragments(value = '') {
  return normalizeText(value)
    .split(/[.!?;\n]+/)
    .flatMap((sentence) => sentence.split(','))
    .map((fragment) => cleanSentenceArtifacts(fragment))
    .filter(Boolean)
}

function buildStylingProjectionTypeKey(type = '', value = '') {
  return `${type}:${normalizeText(value).toLowerCase()}`
}

function classifyStylingProjectionFragment(fragment = '', {
  removableLayers = [],
  allowRemovableLayer = false,
} = {}) {
  const text = cleanSentenceArtifacts(fragment)
  if (!text) return null
  if (STYLING_SECONDARY_LABEL_RE.test(text)) return null
  if (!allowRemovableLayer && removeRemovableLayerPhrases(text, removableLayers) !== text) return null

  const axes = stylingHeadlineAxisState(text)
  const hairMassShape = extractHairMassShape(text)
  const paletteFamily = extractPaletteFamily(text)
  const stylingFamily = extractStylingFamily(text)
  const silhouetteFamily = extractSilhouetteFamily(text)
  const semanticAxisCount = [
    axes.hair,
    axes.paletteFamily,
    (axes.stylingFamily || axes.silhouetteBodyCue),
  ].filter(Boolean).length
  const removablePhrase = allowRemovableLayer
    ? asArray(removableLayers)
      .map((layer) => cleanArticlePrefix(layer?.description_en || layer?.layer_id || ''))
      .find((description) => containsNormalized(text, description) || containsNormalized(description, text))
    : ''

  if (removablePhrase) {
    return {
      type: 'removable',
      key: buildStylingProjectionTypeKey('removable', removablePhrase),
      rawText: text,
      detailText: cleanSentenceArtifacts(removablePhrase),
      canonicalLabel: cleanSentenceArtifacts(removablePhrase),
      detailSlots: {
        hairMassShape: '',
        paletteFamily: '',
        stylingFamily: '',
        silhouetteFamily: '',
        removableLayer: cleanSentenceArtifacts(removablePhrase),
      },
      priority: 2,
    }
  }

  if (semanticAxisCount !== 1) {
    return {
      type: 'generic',
      key: buildStylingProjectionTypeKey('generic', cleanArticlePrefix(text)),
      rawText: text,
      detailText: text,
      canonicalLabel: '',
      detailSlots: {
        hairMassShape,
        paletteFamily,
        stylingFamily,
        silhouetteFamily,
        removableLayer: '',
      },
      priority: 1,
    }
  }

  if (axes.hair) {
    const hairKey = hairMassShape || cleanArticlePrefix(text)
    const canonicalHair = hairMassDisplayLabel(hairMassShape) || ''
    return {
      type: 'hair',
      key: buildStylingProjectionTypeKey('hair', hairKey),
      rawText: text,
      detailText: canonicalHair && canonicalHair.toLowerCase() !== 'hair' ? canonicalHair : text,
      canonicalLabel: canonicalHair,
      detailSlots: {
        hairMassShape,
        paletteFamily: '',
        stylingFamily: '',
        silhouetteFamily: '',
        removableLayer: '',
      },
      priority: 2,
    }
  }

  if (axes.paletteFamily) {
    const paletteKey = paletteFamily || cleanArticlePrefix(text)
    const canonicalText = paletteFamilyDisplayLabel(paletteFamily)
    return {
      type: 'palette',
      key: buildStylingProjectionTypeKey('palette', paletteKey),
      rawText: text,
      detailText: text,
      canonicalLabel: canonicalText || '',
      detailSlots: {
        hairMassShape: '',
        paletteFamily,
        stylingFamily: '',
        silhouetteFamily: '',
        removableLayer: '',
      },
      priority: canonicalText && normalizeText(canonicalText).toLowerCase() === normalizeText(text).toLowerCase() ? 2 : 1,
    }
  }

  if (axes.stylingFamily || axes.silhouetteBodyCue) {
    const silhouetteKey = stylingFamily || silhouetteFamily || cleanArticlePrefix(text)
    const canonicalText = stylingFamilyDisplayLabel(stylingFamily)
    return {
      type: 'silhouette',
      key: buildStylingProjectionTypeKey('silhouette', silhouetteKey),
      rawText: text,
      detailText: text,
      canonicalLabel: canonicalText || '',
      detailSlots: {
        hairMassShape: '',
        paletteFamily: '',
        stylingFamily,
        silhouetteFamily,
        removableLayer: '',
      },
      priority: canonicalText && normalizeText(canonicalText).toLowerCase() === normalizeText(text).toLowerCase() ? 2 : 1,
    }
  }

  return {
    type: 'generic',
    key: buildStylingProjectionTypeKey('generic', cleanArticlePrefix(text)),
    rawText: text,
    detailText: text,
    canonicalLabel: '',
    detailSlots: {
      hairMassShape,
      paletteFamily,
      stylingFamily,
      silhouetteFamily,
      removableLayer: '',
    },
    priority: 1,
  }
}

function buildCanonicalLabelsForStylingClause(entry = {}) {
  const labels = []
  if (normalizeText(entry?.canonicalLabel)) labels.push(normalizeText(entry.canonicalLabel))
  if (entry?.detailSlots?.stylingFamily) {
    const label = stylingFamilyDisplayLabel(entry.detailSlots.stylingFamily)
    if (label) labels.push(label)
  }
  if (entry?.detailSlots?.paletteFamily) {
    const label = paletteFamilyDisplayLabel(entry.detailSlots.paletteFamily)
    if (label) labels.push(label)
  }
  if (entry?.detailSlots?.hairMassShape) {
    const label = hairMassDisplayLabel(entry.detailSlots.hairMassShape)
    if (label) labels.push(label)
  }
  if (entry?.detailSlots?.removableLayer) labels.push(entry.detailSlots.removableLayer)
  return uniq(labels.map((value) => normalizeText(value)).filter(Boolean))
}

const STYLING_ADJECTIVE_NOISE_RE = /\b(simple|clean|modern|cohesive|smooth)\b/gi
const STYLING_ADJECTIVE_NOISE_SET = new Set(['simple', 'clean', 'modern', 'cohesive', 'smooth'])

function hasGarmentDetailCue(text = '') {
  return /\b(dress|skirt|coat|cardigan|jacket|blazer|shirt|blouse|trousers|pants|jeans|midi|maxi|sleeveless|long-sleeved|a-line|uniform|top)\b/i.test(normalizeText(text))
}

function hasHairCue(text = '') {
  return /\b(hair|bun|ponytail|braid|bob|bangs|fringe|waves?)\b/i.test(normalizeText(text))
}

function hasPaletteCue(text = '') {
  const normalized = normalizeText(text)
  return /\b[a-z-]+-family palette\b/i.test(normalized)
    || /\b(cream|ivory|white|beige|linen|oat|sand|pink|rose|coral|blush|red|magenta|blue|navy|indigo|teal|green|olive|forest|brown)\b/i.test(normalized)
}

function normalizeStylingClauseFragment(value = '') {
  let text = cleanSentenceArtifacts(normalizeRepeatedStylingPhrases(value))
  text = text.replace(/\s*,\s*/g, ', ').replace(/\s{2,}/g, ' ').trim()
  text = text.replace(/^(?:a|an|the)\s+(?:woman|man|person|character)\s+with\s+/i, '')
  text = text.replace(/\b([a-z-]+(?:\s+[a-z-]+){0,3}\s+silhouette)\s+(?:simple|clean|modern|cohesive|smooth)\b/gi, '$1')
  text = text.replace(/^(.*\bsilhouette\b)\s+(?:long|short|medium-length|shoulder-length|wavy|curly|straight|layered|dark|brown|black|blonde|light|soft|gathered|contained|\w+-length|\w+)*\s*\bhair\b[^,.!?;]*$/i, '$1')
  text = text.replace(/\b(simple|clean|modern|cohesive|smooth)\s+(simple|clean|modern|cohesive|smooth)\b/gi, '$1')
  return cleanSentenceArtifacts(normalizeRepeatedStylingPhrases(text))
}

function dedupeAssembledStylingClauses(clauses = []) {
  const deduped = []
  const seen = new Set()
  asArray(clauses).forEach((clause) => {
    const normalized = normalizeText(clause)
    if (!normalized) return
    const key = normalized.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    deduped.push(normalizeStylingClauseFragment(normalized))
  })
  return deduped.filter(Boolean)
}

function collapseAdjacentClauseNoise(clauses = []) {
  const normalized = asArray(clauses).map((clause) => normalizeStylingClauseFragment(clause)).filter(Boolean)
  if (normalized.length <= 1) return normalized
  const collapsed = []
  normalized.forEach((clause, index) => {
    if (index === 0) {
      collapsed.push(clause)
      return
    }
    const prev = normalizeText(collapsed[collapsed.length - 1]).toLowerCase()
    let next = normalizeText(clause)
    if (/\bsilhouette\b/i.test(next) && /\bclothing\b/i.test(prev)) {
      const prevAdj = new Set((prev.match(STYLING_ADJECTIVE_NOISE_RE) || []).map((entry) => entry.toLowerCase()))
      next = next
        .split(/\s+/)
        .filter((token) => {
          const bare = token.replace(/[^\w-]/g, '').toLowerCase()
          return !(prevAdj.has(bare) && STYLING_ADJECTIVE_NOISE_SET.has(bare))
        })
        .join(' ')
    }
    next = normalizeStylingClauseFragment(next)
    if (!next) return
    collapsed.push(next)
  })
  return dedupeAssembledStylingClauses(collapsed)
}

function enforceStylingScaffoldCoverage(assembledClauses = [], scaffold = {}) {
  const clauses = dedupeAssembledStylingClauses(assembledClauses)
  const joined = clauses.join(', ')
  const axis = stylingHeadlineAxisState(joined)
  const hasHair = axis.hair
  const hasPalette = axis.paletteFamily
  const hasDetailOrSilhouette = hasGarmentDetailCue(joined) || axis.stylingFamily || axis.silhouetteBodyCue
  const fallback = []
  if (scaffold.hair && !hasHair) fallback.push(scaffold.hair)
  if ((scaffold.garment || scaffold.silhouette) && !hasDetailOrSilhouette) fallback.push(scaffold.garment || scaffold.silhouette)
  if (scaffold.palette && !hasPalette) fallback.push(scaffold.palette)
  return fallback.length > 0
    ? dedupeAssembledStylingClauses([...clauses, ...fallback])
    : clauses
}

function buildTypedStylingClauseProjection(value = '', {
  removableLayers = [],
  allowRemovableLayer = false,
} = {}) {
  const sanitized = sanitizePrimaryStylingHeadline(value, removableLayers, { allowRemovableLayer })
  if (!sanitized) return { headline: '', clauses: [] }

  const fragments = splitStylingProjectionFragments(sanitized)
  if (fragments.length === 0) return { headline: '', clauses: [] }

  const typedByKey = new Map()
  fragments.forEach((fragment) => {
    const classified = classifyStylingProjectionFragment(fragment, { removableLayers, allowRemovableLayer })
    if (!classified?.detailText || !classified?.key) return
    const current = typedByKey.get(classified.key)
    if (!current || (classified.priority || 0) >= (current.priority || 0)) {
      typedByKey.set(classified.key, classified)
    }
  })

  const typed = Array.from(typedByKey.values())
  const grouped = new Map()
  typed.forEach((entry) => {
    if (!grouped.has(entry.type)) grouped.set(entry.type, [])
    grouped.get(entry.type).push(entry)
  })
  const pickBest = (entries = []) => {
    const sorted = asArray(entries)
      .map((entry) => {
        const normalizedDetail = normalizeStylingClauseFragment(entry?.detailText || '')
        const normalizedRaw = normalizeStylingClauseFragment(entry?.rawText || '')
        const useRawForHair = entry?.type === 'hair'
          && normalizedRaw
          && normalizedDetail
          && normalizedDetail.split(/\s+/).filter(Boolean).length <= 2
          && normalizedRaw.split(/\s+/).filter(Boolean).length > normalizedDetail.split(/\s+/).filter(Boolean).length
        return {
          ...entry,
          detailText: useRawForHair ? normalizedRaw : normalizedDetail,
        }
      })
      .filter((entry) => normalizeText(entry.detailText))
      .sort((left, right) => (right.priority || 0) - (left.priority || 0))
    return sorted[0] || null
  }
  const hairEntry = pickBest(grouped.get('hair'))
  const paletteEntry = pickBest(grouped.get('palette'))
  const silhouetteEntry = pickBest(grouped.get('silhouette'))
  const genericEntries = asArray(grouped.get('generic'))
  const genericHairEntry = pickBest(genericEntries.filter((entry) => hasHairCue(entry?.detailText)))
  const genericPaletteEntry = pickBest(genericEntries.filter((entry) => hasPaletteCue(entry?.detailText)))
  const garmentEntry = pickBest(genericEntries.filter((entry) => hasGarmentDetailCue(entry?.detailText)))
  const genericFallbackEntry = pickBest(genericEntries)
  const detailEntry = garmentEntry
    || pickBest(genericEntries.filter((entry) => entry?.key !== genericHairEntry?.key))
    || genericFallbackEntry
  const removableEntries = allowRemovableLayer
    ? asArray(grouped.get('removable')).map((entry) => normalizeStylingClauseFragment(entry?.detailText || '')).filter(Boolean)
    : []
  const scaffold = {
    hair: hairEntry?.detailText || genericHairEntry?.detailText || '',
    garment: detailEntry?.detailText || '',
    silhouette: silhouetteEntry?.detailText || '',
    palette: paletteEntry?.detailText || genericPaletteEntry?.detailText || '',
  }
  const ordered = enforceStylingScaffoldCoverage(
    collapseAdjacentClauseNoise([
      scaffold.hair,
      scaffold.garment,
      scaffold.silhouette,
      scaffold.palette,
      ...removableEntries,
    ]),
    scaffold
  )

  return {
    headline: cleanSentenceArtifacts(normalizeRepeatedStylingPhrases(ordered.join(', '))),
    clauses: typed.map((entry) => ({
      type: entry.type,
      key: entry.key,
      rawText: entry.rawText,
      detailText: entry.detailText,
      canonicalLabel: entry.canonicalLabel,
      detailSlots: entry.detailSlots || {},
    })),
  }
}

function resolveTrustedStylingSelection(character = {}, removableLayers = []) {
  const projection = character?.characterSheetVariantProjection && typeof character.characterSheetVariantProjection === 'object'
    ? character.characterSheetVariantProjection
    : {}
  const selectedDisposition = normalizeText(projection?.selectedDisposition).toLowerCase()
  if (selectedDisposition && selectedDisposition !== 'accepted') {
    return { selectedSource: '', selectedValue: '' }
  }
  const selectedSource = normalizeText(projection?.selectedSource).toLowerCase()
  const allowedSources = new Set([
    'active_variant_detail',
    'author_intent_base_detail',
    'slot_derived_styling_detail',
    'trusted_prior_styling_detail',
    'fallback_mvcs_detail',
    'manual_override',
  ])
  if (!allowedSources.has(selectedSource)) {
    return { selectedSource: '', selectedValue: '' }
  }
  const selectedValue = sanitizePrimaryStylingHeadline(
    projection?.selectedValue || projection?.userFacingDetailView || '',
    removableLayers,
    { allowRemovableLayer: selectedSource === 'active_variant_detail' }
  )
  return {
    selectedSource,
    selectedValue: sanitizeApprovedSheetText(selectedValue || ''),
  }
}

function buildTypedStylingHeadline(value = '', options = {}) {
  return buildTypedStylingClauseProjection(value, options).headline
}

function extractLabelledStylingNote(value = '', label = '') {
  const normalizedLabel = normalizeText(label).toLowerCase()
  if (!normalizedLabel) return ''
  const labelledClauses = splitIntoClauses(stripStylingSecondaryLabelBoundaries(normalizeNullableText(value)))
    .filter((clause) => clause.toLowerCase().startsWith(`${normalizedLabel}:`))
    .map((clause) => sanitizeSecondaryStylingNote(clause))
    .filter(Boolean)
  return labelledClauses[0] || ''
}

function extractLegacyBaseAppearanceFromStylingSummary(value = '', removableLayers = []) {
  const baseClauses = splitIntoClauses(stripStylingSecondaryLabelBoundaries(normalizeNullableText(value)))
    .filter((clause) => !STYLING_SECONDARY_LABEL_RE.test(clause))
  return sanitizePrimaryStylingHeadline(baseClauses.join('. '), removableLayers)
}

function resolveActiveStylingVariantId(character = {}) {
  return normalizeText(
    character?.characterSheetVariantProjection?.activeVariantId
    || character?.stylingProjectionState?.activeVariantId
    || character?.activeVariantId
    || character?.active_variant_id
    || character?.active_variant
  )
}

function resolveActiveStylingVariant(character = {}, activeVariantId = '') {
  const id = normalizeText(activeVariantId)
  if (!id) return null
  return [
    ...asArray(character?.generated_variants),
    ...asArray(character?.variants),
    ...asArray(character?.variantSuggestions),
  ].find((variant) => normalizeText(variant?.variant_id) === id) || null
}

function stripDirectorialClauses(value = '') {
  const normalized = cleanSentenceArtifacts(normalizeNullableText(value))
  if (!normalized) return ''
  const keptClauses = splitIntoClauses(normalized).filter((clause) => !DIRECTORIAL_RE.test(clause))
  return cleanSentenceArtifacts(keptClauses.join('. '))
}

function extractOwnedStylingAnchorPhrase(clause = '') {
  const normalized = normalizeText(clause)
  if (!normalized) return ''
  const colorPrefix = normalized.match(/\b(cream|pink|light pink|forest green|green|navy|dark navy|beige|brown|dark brown|blue|white|black)\b/i)?.[0] || ''
  const outfitMatch = normalized.match(/\b(?:sleeveless\s+|long\s+|short\s+|soft\s+|plain\s+|tailored\s+|loose\s+|fitted\s+|flared\s+|a-line\s+|midi\s+|ankle-length\s+|pink\s+|cream\s+|navy\s+|beige\s+|brown\s+|white\s+|black\s+)*(?:dress|coat|cardigan|jacket|blazer|sweater|skirt|shirt|blouse|trousers|pants|vest)\b(?:\s+with\s+(?:a\s+)?(?:soft\s+)?(?:a-line|straight-cut|flared|tailored|fitted|loose)\s+silhouette)?/i)
  if (outfitMatch) return normalizeSlotPhrase([colorPrefix, outfitMatch[0]].filter(Boolean).join(' '))
  const hairMatch = normalized.match(/\b(?:short|long|medium-length|shoulder-length|wavy|curly|straight|layered|bobbed|braided)?\s*hair(?:style)?\b(?:\s+(?:forms|as|in|with)\s+[^.!?;]{1,48})?/i)
  if (hairMatch) return normalizeSlotPhrase(hairMatch[0])
  const silhouetteMatch = normalized.match(/\b(?:a-line|straight-cut|flared|tailored|fitted|loose|slim|oversized|midi|ankle-length)\s+silhouette\b/i)
  if (silhouetteMatch) return normalizeSlotPhrase(silhouetteMatch[0])
  const footwearMatch = normalized.match(/\b(?:shoes?|boots?|sandals?|sneakers?|heels?|loafers?|flats?|slippers?)\b/i)
  if (footwearMatch) return normalizeSlotPhrase(footwearMatch[0])
  return ''
}

function sanitizeCharacterOwnedStylingText(value = '') {
  const normalized = stripDirectorialClauses(value)
  if (!normalized) return ''
  const kept = []
  splitIntoClauses(normalized).forEach((clause) => {
    const clauseText = normalizeSlotPhrase(clause)
    if (!clauseText) return
    const genericSubstitute = GENERIC_STYLING_SUBSTITUTE_RE.test(clause)
    const hasStableOutfitFamily = STABLE_OUTFIT_FAMILY_RE.test(clause) || OUTERWEAR_RE.test(clause)
    if (genericSubstitute && !hasStableOutfitFamily) return
    if (
      /\b(trousers|pants)\b/i.test(clauseText)
      && !STABLE_OUTFIT_FAMILY_RE.test(clauseText)
      && !OUTERWEAR_RE.test(clauseText)
      && !COLOR_RE.test(clauseText)
      && tokenize(clauseText).length <= 4
    ) {
      return
    }
    if (
      /\bsimple\b/i.test(clauseText)
      && /\bdress\b/i.test(clauseText)
      && /\b(smooth|uncluttered)\b/i.test(clauseText)
      && !COLOR_RE.test(clauseText)
    ) {
      return
    }
    if (GENERIC_DRESS_STYLING_RE.test(clauseText) && !COLOR_RE.test(clauseText) && !OUTERWEAR_RE.test(clauseText)) {
      return
    }
    const ownedAnchor = HAIR_RE.test(clause)
      || SILHOUETTE_RE.test(clause)
      || FOOTWEAR_RE.test(clause)
      || OUTERWEAR_RE.test(clause)
      || COLOR_RE.test(clause)
    if (!ownedAnchor) return
    if (SCENE_LOCATION_STYLING_RE.test(clause)) {
      const anchorPhrase = extractOwnedStylingAnchorPhrase(clause)
      if (anchorPhrase && !SCENE_LOCATION_STYLING_RE.test(anchorPhrase)) kept.push(anchorPhrase)
      return
    }
    kept.push(clause)
  })
  return dedupeDisplayClauses(cleanSentenceArtifacts(kept.join('. ')))
}

function stripEphemeralBiometricStateLanguage(value = '') {
  return cleanSentenceArtifacts(
    normalizeSlotPhrase(value)
      .replace(/\bjust\s+wok(?:e|en)\s+up\b/gi, '')
      .replace(/\bjust\s+wok(?:e|en)\s+from\s+sleep\b/gi, '')
      .replace(/\bwoken\s+up\b/gi, '')
      .replace(/\bwoken\s+from\s+sleep\b/gi, '')
      .replace(/\b(?:sleepy|tired|drowsy|exhausted|weary|crying|tearful|teary|startled|frightened|anxious|angry|sad|happy|worried|surprised)(?:[-\s]+looking)?\b/gi, '')
      .replace(/\b(?:expression|affect|mood)\b/gi, '')
      .replace(/\s{2,}/g, ' ')
  )
}

function isEphemeralBiometricStateOnly(value = '', structuralMatcher = null) {
  const text = normalizeSlotPhrase(value)
  if (!EPHEMERAL_BIOMETRIC_STATE_RE.test(text)) return false
  const stripped = stripEphemeralBiometricStateLanguage(text)
  if (!stripped || BARE_FACE_STRUCTURE_RE.test(stripped)) return true
  return structuralMatcher ? !structuralMatcher.test(stripped) : false
}

function hasBiometricHeadlineStatePhrase(value = '') {
  const text = normalizeText(value)
  return EPHEMERAL_BIOMETRIC_STATE_RE.test(text) || NON_STRUCTURAL_FACE_PHRASE_RE.test(text)
}

function sanitizeFaceStructurePhrase(value = '') {
  let text = normalizeSlotPhrase(value)
    .replace(/^(child|teen|young adult|adult|middle-aged adult|elderly adult)\s+with\s+/i, '')
    .replace(/\s+conveying\s+.*$/i, '')
    .trim()
  if (isEphemeralBiometricStateOnly(text, FACE_STRUCTURE_RE)) return ''
  if (NON_STRUCTURAL_FACE_PHRASE_RE.test(text)) return ''
  if (EPHEMERAL_BIOMETRIC_STATE_RE.test(text)) {
    text = stripEphemeralBiometricStateLanguage(text)
    if (!text || BARE_FACE_STRUCTURE_RE.test(text)) return ''
  }
  const planeMatch = text.match(/^(.*?\bwith\s+(?:simplified|soft|clean)\s+planes)\b/i)
  if (planeMatch) return normalizeSlotPhrase(planeMatch[1])
  return text
    .replace(/\s+with\s+.*$/i, '')
    .trim()
}

function sanitizeBodyFramePhrase(value = '') {
  let text = normalizeSlotPhrase(value)
  if (!text) return ''
  if (
    TRANSIENT_BODY_ACTION_RE.test(text)
    && !/\b(frame|build|proportions?|stature|tall(?:er)?|short(?:er)?|slender|compact|petite|broad-shouldered|narrow-shouldered|elongated|longer|sturdy)\b/i.test(text)
  ) {
    return ''
  }
  if (/^compact$/i.test(text)) {
    return 'head-to-body proportion is compact'
  }
  if (/head-to-body proportion is compact/i.test(text)) {
    return 'head-to-body proportion is compact'
  }
  if (/compact head-to-body proportions with a light,\s*delicate build/i.test(text)) {
    return 'compact head-to-body proportions with a light, delicate build'
  }
  const lastWith = text.toLowerCase().lastIndexOf(' with ')
  if (lastWith >= 0 && !/head-to-body proportions/i.test(text.slice(0, lastWith))) {
    text = text.slice(lastWith + 6)
  }
  text = text.replace(/^[^,;]*complexion and\s+/i, '')
  text = text.replace(/^(a|an)\s+(young adult|adult|child|teen|middle-aged adult|elderly adult)(?:\s+\w+){0,6}\s+with\s+/i, '')
  if (/^compact$/i.test(text.trim())) {
    return 'head-to-body proportion is compact'
  }
  return normalizeSlotPhrase(text)
}

function sanitizeSkinTonePhrase(value = '') {
  return normalizeSlotPhrase(value)
    .replace(/\s+and\s+(?:a\s+)?(?:light,\s*delicate build|light delicate build|compact|head-to-body[^.!?;]*)$/i, '')
    .trim()
}

function slotSpecificityScore(value = '', matcher = null, slotType = 'generic') {
  const normalized = normalizeSlotPhrase(value)
  if (!normalized) return 0
  let score = splitIntoClauses(normalized).length
  score += tokenize(normalized).length
  if (matcher && matcher.test(normalized)) score += 2
  if (/simplified planes|clean outlines|minimal internal detail|understated brows|minimal marks|head-to-body proportions|compact nose-mouth grouping/i.test(normalized)) score += 4
  if (slotType === 'age' && normalizeAgeBandValue(normalized)) score += 3
  if (DIRECTORIAL_RE.test(normalized)) score -= 3
  if (GENERIC_BIOMETRIC_RE.test(normalized)) score -= 3
  if (/quiet expression|composed woman/i.test(normalized)) score -= 2
  return score
}

function chooseIdentitySlotValue({
  priorValue = '',
  evidenceValue = '',
  draftValue = '',
  matcher = null,
  slotType = 'generic',
  draftPreferred = false,
}) {
  const normalizedPrior = slotType === 'age' ? normalizeAgeBandValue(priorValue) : normalizeSlotPhrase(priorValue)
  const normalizedEvidence = slotType === 'age' ? normalizeAgeBandValue(evidenceValue) : normalizeSlotPhrase(evidenceValue)
  const normalizedDraft = slotType === 'age' ? normalizeAgeBandValue(draftValue) : normalizeSlotPhrase(draftValue)

  const priorScore = slotSpecificityScore(normalizedPrior, matcher, slotType)
  const evidenceScore = slotSpecificityScore(normalizedEvidence, matcher, slotType)
  const draftScore = slotSpecificityScore(normalizedDraft, matcher, slotType)

  if (normalizedPrior) {
    if (normalizedEvidence && evidenceScore > priorScore + 1 && !containsNormalized(normalizedPrior, normalizedEvidence)) {
      return normalizedEvidence
    }
    const draftThreshold = draftPreferred ? priorScore + 1 : priorScore + 3
    if (normalizedDraft && draftScore > draftThreshold && !GENERIC_BIOMETRIC_RE.test(normalizedDraft)) {
      return normalizedDraft
    }
    return normalizedPrior
  }

  if (normalizedEvidence && evidenceScore > 0) return normalizedEvidence
  if (normalizedDraft && draftScore > 0) return normalizedDraft
  return ''
}

function chooseDistinctiveMarkers({
  priorMarkers = [],
  evidenceMarkers = [],
  draftMarkers = [],
}) {
  const normalizedPrior = normalizeDistinctiveMarkers(priorMarkers)
  const normalizedEvidence = normalizeDistinctiveMarkers(evidenceMarkers)
  const normalizedDraft = normalizeDistinctiveMarkers(draftMarkers)
  if (normalizedEvidence.length > 0 && normalizedPrior.length > 0) {
    return uniq([...normalizedPrior, ...normalizedEvidence])
  }
  if (normalizedPrior.length > 0) return normalizedPrior
  if (normalizedEvidence.length > 0) return normalizedEvidence
  return normalizedDraft
}

function mergeIdentitySlots(evidence = {}, draft = {}, prior = {}) {
  const evidenceSlots = ownedIdentitySlots(evidence)
  const { slots: draftSlots, explicitFlags: draftExplicitFlags } = draftIdentitySlots(draft)
  const priorSlots = extractBiometricSlots(prior?.biometric_description_en)
  const hasAnyOwnedIdentitySlot = IDENTITY_SLOT_CONFIG.some(({ blockKey }) => asArray(evidence?.[blockKey]).length > 0)
    || asArray(evidence?.distinctiveMarkerEvidenceBlockIds).length > 0
  const safeDraftSlots = hasAnyOwnedIdentitySlot || normalizeText(prior?.biometric_description_en)
    ? draftSlots
    : {
      faceStructureHintEn: '',
      eyeConstructionHintEn: '',
      browHintEn: '',
      noseMouthHintEn: '',
      facialFeatureHintEn: '',
      bodyFrameHintEn: '',
      ageBandHintEn: '',
      skinToneHintEn: '',
      distinctiveMarkers: [],
    }
  const safeDraftExplicitFlags = hasAnyOwnedIdentitySlot || normalizeText(prior?.biometric_description_en)
    ? draftExplicitFlags
    : Object.fromEntries(Object.keys(draftExplicitFlags).map((key) => [key, false]))
  const eyeConstructionHintEn = chooseIdentitySlotValue({
    priorValue: priorSlots.eyeConstructionHintEn,
    evidenceValue: evidenceSlots.eyeConstructionHintEn,
    draftValue: safeDraftSlots.eyeConstructionHintEn,
    matcher: EYE_CONSTRUCTION_RE,
    draftPreferred: safeDraftExplicitFlags.eyeConstructionHintEn,
  })
  const browHintEn = chooseIdentitySlotValue({
    priorValue: priorSlots.browHintEn,
    evidenceValue: evidenceSlots.browHintEn,
    draftValue: safeDraftSlots.browHintEn,
    matcher: BROW_RE,
    draftPreferred: safeDraftExplicitFlags.browHintEn,
  })
  const noseMouthHintEn = chooseIdentitySlotValue({
    priorValue: priorSlots.noseMouthHintEn,
    evidenceValue: evidenceSlots.noseMouthHintEn,
    draftValue: safeDraftSlots.noseMouthHintEn,
    matcher: NOSE_MOUTH_RE,
    draftPreferred: safeDraftExplicitFlags.noseMouthHintEn,
  })
  return {
    faceStructureHintEn: chooseIdentitySlotValue({
      priorValue: priorSlots.faceStructureHintEn,
      evidenceValue: evidenceSlots.faceStructureHintEn,
      draftValue: safeDraftSlots.faceStructureHintEn,
      matcher: FACE_STRUCTURE_RE,
      draftPreferred: safeDraftExplicitFlags.faceStructureHintEn,
    }),
    eyeConstructionHintEn,
    browHintEn,
    noseMouthHintEn,
    facialFeatureHintEn: chooseIdentitySlotValue({
      priorValue: priorSlots.facialFeatureHintEn,
      evidenceValue: evidenceSlots.facialFeatureHintEn,
      draftValue: safeDraftSlots.facialFeatureHintEn,
      matcher: FACIAL_FEATURE_RE,
      draftPreferred: safeDraftExplicitFlags.facialFeatureHintEn,
    }),
    bodyFrameHintEn: chooseIdentitySlotValue({
      priorValue: priorSlots.bodyFrameHintEn,
      evidenceValue: evidenceSlots.bodyFrameHintEn,
      draftValue: safeDraftSlots.bodyFrameHintEn,
      matcher: BODY_FRAME_RE,
      draftPreferred: safeDraftExplicitFlags.bodyFrameHintEn,
    }),
    ageBandHintEn: chooseIdentitySlotValue({
      priorValue: priorSlots.ageBandHintEn,
      evidenceValue: evidenceSlots.ageBandHintEn,
      draftValue: safeDraftSlots.ageBandHintEn,
      matcher: AGE_BAND_RE,
      slotType: 'age',
      draftPreferred: safeDraftExplicitFlags.ageBandHintEn,
    }),
    skinToneHintEn: chooseIdentitySlotValue({
      priorValue: priorSlots.skinToneHintEn,
      evidenceValue: evidenceSlots.skinToneHintEn,
      draftValue: safeDraftSlots.skinToneHintEn,
      matcher: SKIN_TONE_RE,
      draftPreferred: safeDraftExplicitFlags.skinToneHintEn,
    }),
    distinctiveMarkers: chooseDistinctiveMarkers({
      priorMarkers: priorSlots.distinctiveMarkers,
      evidenceMarkers: evidenceSlots.distinctiveMarkers,
      draftMarkers: safeDraftSlots.distinctiveMarkers,
    }),
  }
}

function getIdentitySlotBlockIds(evidence = {}, key = '') {
  if (key === 'distinctiveMarkers') return asArray(evidence?.distinctiveMarkerEvidenceBlockIds)
  const config = IDENTITY_SLOT_CONFIG.find((entry) => entry.key === key)
  return config ? asArray(evidence?.[config.blockKey]) : []
}

function buildIdentitySlotStateMap({
  evidence = {},
  draft = {},
  prior = {},
  priorIdentityTrustState = null,
  mergedSlots = {},
  ownerName = '',
} = {}) {
  const evidenceSlots = ownedIdentitySlots(evidence)
  const { slots: draftSlots } = draftIdentitySlots(draft)
  const priorSlots = extractBiometricSlots(prior?.biometric_description_en)
  const ambiguousOwned = collectAmbiguousIdentityBlockIds(evidence).length > 0
  const states = {}

  BIOMETRIC_SLOT_STATE_KEYS.forEach((key) => {
    const selectedValue = key === 'distinctiveMarkers'
      ? normalizeDistinctiveMarkers(mergedSlots[key])
      : normalizeText(mergedSlots[key])
    const ownedValue = key === 'distinctiveMarkers'
      ? normalizeDistinctiveMarkers(evidenceSlots[key])
      : normalizeText(evidenceSlots[key])
    const draftValue = key === 'distinctiveMarkers'
      ? normalizeDistinctiveMarkers(draftSlots[key])
      : normalizeText(draftSlots[key])
    const priorValue = key === 'distinctiveMarkers'
      ? normalizeDistinctiveMarkers(priorSlots[key])
      : normalizeText(priorSlots[key])
    const ownedBlockIds = getIdentitySlotBlockIds(evidence, key)
    const reasons = []
    let status = 'accepted'
    let selectedSource = 'derived'

    if (ownedBlockIds.length > 0 && ownedValue) {
      status = 'accepted'
      selectedSource = 'owned_evidence'
    } else if (priorIdentityTrustState?.trusted && priorValue) {
      status = 'accepted'
      selectedSource = 'trusted_prior'
    } else if (!selectedValue && ambiguousOwned) {
      status = 'abstained'
      selectedSource = 'none'
      reasons.push('owner_unresolved')
    } else if (!selectedValue) {
      status = 'abstained'
      selectedSource = 'none'
      reasons.push('no_grounded_evidence')
    } else if (priorIdentityTrustState?.hasPrior && !priorIdentityTrustState?.trusted && !ownedValue) {
      status = 'needs_review'
      selectedSource = 'untrusted_prior_or_draft'
      reasons.push(...asArray(priorIdentityTrustState.reasons))
    } else if (draftValue && !ownedValue && !priorValue) {
      status = 'needs_review'
      selectedSource = 'draft_only'
      reasons.push('draft_only_slot')
    }

    if (
      draftValue
      && !ownedValue
      && (
        GENERIC_BIOMETRIC_RE.test(Array.isArray(draftValue) ? draftValue.join(' ') : draftValue)
        || UNSPECIFIED_BIOMETRIC_RE.test(Array.isArray(draftValue) ? draftValue.join(' ') : draftValue)
      )
    ) {
      status = 'rejected'
      selectedSource = 'draft_rejected'
      reasons.push('generic_or_unspecified_draft')
    }

    states[key] = {
      owner: normalizeText(ownerName),
      slot: key,
      status,
      selectedSource,
      reasons: uniq(reasons),
      value: Array.isArray(selectedValue) ? selectedValue : normalizeText(selectedValue),
    }
  })

  return states
}

function biometricSlotCoverage(slots = {}) {
  return {
    faceGeometry: Boolean(normalizeSlotPhrase(slots.faceStructureHintEn)),
    eyeConstruction: Boolean(normalizeSlotPhrase(slots.eyeConstructionHintEn)),
    brow: Boolean(normalizeSlotPhrase(slots.browHintEn)),
    noseMouth: Boolean(normalizeSlotPhrase(slots.noseMouthHintEn)),
    bodyFrame: Boolean(normalizeSlotPhrase(slots.bodyFrameHintEn)),
    ageBand: Boolean(normalizeAgeBandValue(slots.ageBandHintEn)),
  }
}

function hasRequiredBiometricCoverage(slots = {}) {
  const coverage = biometricSlotCoverage(slots)
  return Object.values(coverage).every(Boolean)
}

function normalizeBiometricComparisonValue(key, value) {
  if (key === 'ageBandHintEn') return normalizeAgeBandValue(value)
  if (key === 'distinctiveMarkers') return normalizeDistinctiveMarkers(value).join('|').toLowerCase()
  return normalizeSlotPhrase(value).toLowerCase()
}

function semanticBiometricFamily(key, value) {
  const normalized = normalizeBiometricComparisonValue(key, value)
  if (!normalized) return ''
  if (key === 'ageBandHintEn') return normalized
  if (key === 'skinToneHintEn') return normalizeText(value).toLowerCase()
  if (key === 'distinctiveMarkers') return normalized
  const patterns = SEMANTIC_BIOMETRIC_FAMILY_PATTERNS[key] || []
  const matchedFamilies = patterns
    .filter(([, pattern]) => pattern.test(normalized))
    .map(([family]) => family)
  return matchedFamilies.length > 0 ? matchedFamilies.join('+') : normalized
}

function biometricAxisMatches(key, leftValue, rightValue) {
  const leftExact = normalizeBiometricComparisonValue(key, leftValue)
  const rightExact = normalizeBiometricComparisonValue(key, rightValue)
  if (!leftExact || !rightExact) return false
  if (leftExact === rightExact) return true
  const leftFamily = semanticBiometricFamily(key, leftValue)
  const rightFamily = semanticBiometricFamily(key, rightValue)
  return Boolean(leftFamily && rightFamily && leftFamily === rightFamily)
}

function biometricAxisDiffers(key, leftValue, rightValue) {
  const leftExact = normalizeBiometricComparisonValue(key, leftValue)
  const rightExact = normalizeBiometricComparisonValue(key, rightValue)
  if (!leftExact || !rightExact) return false
  if (leftExact === rightExact) return false
  const leftFamily = semanticBiometricFamily(key, leftValue)
  const rightFamily = semanticBiometricFamily(key, rightValue)
  return Boolean(leftFamily && rightFamily && leftFamily !== rightFamily)
}

function biometricSlotOverlapCount(left = {}, right = {}) {
  return [...CORE_BIOMETRIC_SLOT_KEYS, 'ageBandHintEn']
    .filter((key) => biometricAxisMatches(key, left[key], right[key]))
    .length
}

function biometricDifferentiatingAxisCount(left = {}, right = {}) {
  return [...CORE_BIOMETRIC_SLOT_KEYS, 'ageBandHintEn']
    .filter((key) => biometricAxisDiffers(key, left[key], right[key]))
    .length
}

function mergeBiometricSlotsForDifferentiation(currentSlots = {}, ownedSlots = {}, priorSlots = {}, otherSlots = {}) {
  const next = { ...currentSlots }
  let changed = false
  ;[...CORE_BIOMETRIC_SLOT_KEYS, 'ageBandHintEn', 'skinToneHintEn', 'distinctiveMarkers'].forEach((key) => {
    if (!biometricAxisMatches(key, currentSlots[key], otherSlots[key])) return
    const ownedValue = normalizeBiometricComparisonValue(key, ownedSlots[key])
    if (ownedValue && biometricAxisDiffers(key, ownedSlots[key], otherSlots[key])) {
      next[key] = key === 'distinctiveMarkers' ? normalizeDistinctiveMarkers(ownedSlots[key]) : ownedSlots[key]
      changed = true
      return
    }
    const priorValue = normalizeBiometricComparisonValue(key, priorSlots[key])
    if (priorValue && biometricAxisDiffers(key, priorSlots[key], otherSlots[key])) {
      next[key] = key === 'distinctiveMarkers' ? normalizeDistinctiveMarkers(priorSlots[key]) : priorSlots[key]
      changed = true
    }
  })
  return { slots: next, changed }
}

function totalBiometricSpecificity(slots = {}) {
  return (
    slotSpecificityScore(slots.faceStructureHintEn, FACE_STRUCTURE_RE)
    + slotSpecificityScore(slots.eyeConstructionHintEn, EYE_CONSTRUCTION_RE)
    + slotSpecificityScore(slots.browHintEn, BROW_RE)
    + slotSpecificityScore(slots.noseMouthHintEn, NOSE_MOUTH_RE)
    + slotSpecificityScore(slots.bodyFrameHintEn, BODY_FRAME_RE)
    + slotSpecificityScore(slots.ageBandHintEn, AGE_BAND_RE, 'age')
    + slotSpecificityScore(slots.skinToneHintEn, SKIN_TONE_RE)
  )
}

function isGenericFlattenedBiometric(value = '', slots = extractBiometricSlots(value)) {
  const normalized = normalizeText(value)
  if (!normalized) return false
  const coreCoverage = [
    slots.faceStructureHintEn,
    slots.eyeConstructionHintEn,
    slots.browHintEn,
    slots.noseMouthHintEn,
    slots.bodyFrameHintEn,
  ].filter(Boolean).length
  return (GENERIC_BIOMETRIC_RE.test(normalized) && coreCoverage < CORE_BIOMETRIC_SLOT_KEYS.length) || UNSPECIFIED_BIOMETRIC_RE.test(normalized)
}

function countCoveredBiometricSlots(slots = {}) {
  return Object.values(biometricSlotCoverage(slots)).filter(Boolean).length
}

function keepSlotOwnedSubclauses(value = '', matcher, forbiddenMatcher = null) {
  const text = normalizeSlotPhrase(value)
  if (!text) return ''
  if (matcher.test(text) && (!forbiddenMatcher || !forbiddenMatcher.test(text))) return text
  const clauses = text
    .split(/\s*,\s*/)
    .map((entry) => normalizeSlotPhrase(entry))
    .filter(Boolean)
  const kept = []
  clauses.forEach((clause, index) => {
    if (!matcher.test(clause)) return
    if (forbiddenMatcher && forbiddenMatcher.test(clause)) return
    const previous = clauses[index - 1]
    if (
      previous
      && kept.length === 0
      && (!forbiddenMatcher || !forbiddenMatcher.test(previous))
    ) {
      kept.push(previous)
    }
    kept.push(clause)
    let tailIndex = index + 1
    while (tailIndex < clauses.length) {
      const tail = clauses[tailIndex]
      if (!tail || (forbiddenMatcher && forbiddenMatcher.test(tail))) break
      kept.push(tail)
      tailIndex += 1
    }
  })
  if (kept.length > 0) return normalizeSlotPhrase(kept.join(', '))
  return ''
}

function normalizeBiometricScaffoldSlotValue(key, value) {
  if (key === 'distinctiveMarkers') {
    return normalizeDistinctiveMarkers(value)
  }
  if (key === 'ageBandHintEn') {
    return normalizeAgeBandValue(value)
  }
  if (key === 'faceStructureHintEn') return sanitizeFaceStructurePhrase(value)
  if (key === 'eyeConstructionHintEn') return stripEphemeralBiometricStateLanguage(keepSlotOwnedSubclauses(value, EYE_CONSTRUCTION_RE, /\b(brows?|eyebrows?|nose|mouth|lips?)\b/i))
  if (key === 'browHintEn') return stripEphemeralBiometricStateLanguage(keepSlotOwnedSubclauses(value, BROW_RE, /\b(eyes?|nose|mouth|lips?)\b/i))
  if (key === 'noseMouthHintEn') return stripEphemeralBiometricStateLanguage(keepSlotOwnedSubclauses(value, NOSE_MOUTH_RE, /\b(eyes?|brows?|eyebrows?)\b/i))
  if (key === 'bodyFrameHintEn') return sanitizeBodyFramePhrase(value)
  if (key === 'skinToneHintEn') return sanitizeSkinTonePhrase(value)
  return normalizeSlotPhrase(value)
}

function buildBiometricScaffoldParts(slots = {}) {
  const normalized = {
    faceStructureHintEn: normalizeBiometricScaffoldSlotValue('faceStructureHintEn', slots.faceStructureHintEn),
    eyeConstructionHintEn: normalizeBiometricScaffoldSlotValue('eyeConstructionHintEn', slots.eyeConstructionHintEn),
    browHintEn: normalizeBiometricScaffoldSlotValue('browHintEn', slots.browHintEn),
    noseMouthHintEn: normalizeBiometricScaffoldSlotValue('noseMouthHintEn', slots.noseMouthHintEn),
    bodyFrameHintEn: normalizeBiometricScaffoldSlotValue('bodyFrameHintEn', slots.bodyFrameHintEn),
    ageBandHintEn: normalizeBiometricScaffoldSlotValue('ageBandHintEn', slots.ageBandHintEn),
    skinToneHintEn: normalizeBiometricScaffoldSlotValue('skinToneHintEn', slots.skinToneHintEn),
    distinctiveMarkers: normalizeBiometricScaffoldSlotValue('distinctiveMarkers', slots.distinctiveMarkers),
  }
  return {
    slots: normalized,
    faceParts: [
      normalized.faceStructureHintEn,
      normalized.eyeConstructionHintEn,
      normalized.browHintEn,
      normalized.noseMouthHintEn,
    ].filter(Boolean),
    supportParts: [
      normalized.skinToneHintEn
        ? (/\b(complexion|skin)\b/i.test(normalized.skinToneHintEn) ? normalized.skinToneHintEn : `${normalized.skinToneHintEn} complexion`)
        : '',
      normalized.bodyFrameHintEn,
    ].filter(Boolean),
    ageBand: normalized.ageBandHintEn,
    distinctiveMarkers: normalized.distinctiveMarkers,
  }
}

function buildBiometricScaffold(slots = {}) {
  const parts = buildBiometricScaffoldParts(slots)
  const sentences = []
  if (parts.faceParts.length > 0) {
    sentences.push(`The character has ${joinDescriptionList(parts.faceParts)}.`)
  }
  const ageLabel = parts.ageBand
    ? (/^(adult|elderly adult)$/i.test(parts.ageBand) ? `an ${parts.ageBand}` : `a ${parts.ageBand}`)
    : ''
  if (ageLabel && parts.supportParts.length > 0) {
    sentences.push(`The character reads as ${ageLabel} with ${joinDescriptionList(parts.supportParts)}.`)
  } else if (ageLabel) {
    sentences.push(`The character reads as ${ageLabel}.`)
  } else if (parts.supportParts.length > 0) {
    sentences.push(`The character has ${joinDescriptionList(parts.supportParts)}.`)
  }
  if (parts.distinctiveMarkers.length > 0) {
    sentences.push(`Distinctive markers include ${joinDescriptionList(parts.distinctiveMarkers)}.`)
  }
  return sentences.join(' ').trim()
}

function buildConstrainedBiometricRewrite(scaffold = '', slots = {}) {
  const parts = buildBiometricScaffoldParts(slots)
  if (!scaffold) return ''
  const faceLead = parts.faceParts.length > 0
    ? `The character's facial construction reads as ${joinDescriptionList(parts.faceParts)}.`
    : ''
  const support = []
  if (parts.ageBand) support.push(`the age band reads as ${parts.ageBand}`)
  if (parts.supportParts.length > 0) support.push(joinDescriptionList(parts.supportParts))
  const supportLead = support.length > 0
    ? `The character's supporting biometric anchors include ${joinDescriptionList(support)}.`
    : ''
  const markersLead = parts.distinctiveMarkers.length > 0
    ? `Distinctive markers include ${joinDescriptionList(parts.distinctiveMarkers)}.`
    : ''
  return [faceLead, supportLead, markersLead].filter(Boolean).join(' ').trim() || scaffold
}

function proseIncludesBiometricSlot(prose = '', key, value) {
  if (key === 'distinctiveMarkers') {
    const markers = normalizeDistinctiveMarkers(value)
    return markers.every((marker) => containsNormalized(prose, marker))
  }
  const normalizedValue = normalizeBiometricScaffoldSlotValue(key, value)
  if (!normalizedValue) return true
  if (key === 'ageBandHintEn') {
    return containsNormalized(prose, normalizedValue)
  }
  return containsNormalized(prose, normalizedValue)
}

function validateBiometricProse(prose = '', slots = {}) {
  const normalized = normalizeText(prose)
  const slotKeys = BIOMETRIC_SLOT_COMPARISON_KEYS.filter((key) => {
    const value = key === 'distinctiveMarkers'
      ? normalizeDistinctiveMarkers(slots[key])
      : normalizeBiometricScaffoldSlotValue(key, slots[key])
    return Array.isArray(value) ? value.length > 0 : Boolean(value)
  })
  const missingSlotKeys = slotKeys.filter((key) => !proseIncludesBiometricSlot(normalized, key, slots[key]))
  const reasons = []
  if (!normalized) reasons.push('empty_biometric_prose')
  if (hasBiometricHeadlineStatePhrase(normalized)) reasons.push('state_phrase_in_biometric_headline')
  if (isGenericFlattenedBiometric(normalized, extractBiometricSlots(normalized))) reasons.push('generic_biometric_prose')
  if (GENERIC_AGE_RE.test(normalized)) reasons.push('conflicting_age_band')
  if (missingSlotKeys.length > 0) reasons.push('dropped_slot_phrases')
  return {
    valid: reasons.length === 0,
    reasons: uniq(reasons),
    missingSlotKeys,
  }
}

function finalizeBiometricProseFromSlots(slots = {}) {
  const scaffold = buildBiometricScaffold(slots)
  const rewritten = buildConstrainedBiometricRewrite(scaffold, slots)
  const rewrittenValidation = validateBiometricProse(rewritten, slots)
  if (rewrittenValidation.valid) {
    return {
      prose: rewritten,
      scaffold,
      rewrite: rewritten,
      validation: rewrittenValidation,
      fellBackToScaffold: false,
    }
  }
  const scaffoldValidation = validateBiometricProse(scaffold, slots)
  return {
    prose: scaffold,
    scaffold,
    rewrite: rewritten,
    validation: scaffoldValidation,
    fellBackToScaffold: true,
  }
}

function buildPriorIdentityTrustState({
  prior = {},
  existingCharacterPriors = [],
  characterName = '',
} = {}) {
  const priorText = normalizeText(prior?.biometric_description_en)
  if (!priorText) {
    return { hasPrior: false, trusted: false, reasons: [] }
  }

  const priorSlots = extractBiometricSlots(priorText)
  const reasons = []
  if (
    isGenericFlattenedBiometric(priorText, priorSlots)
    || countCoveredBiometricSlots(priorSlots) < 4
    || totalBiometricSpecificity(priorSlots) < 18
  ) {
    reasons.push('generic_prior_identity')
  }

  const currentName = normalizeName(characterName || prior?.name)
  const peerPriors = asArray(existingCharacterPriors).filter((candidate) => normalizeName(candidate?.name) !== currentName)
  for (const peer of peerPriors) {
    const peerText = normalizeText(peer?.biometric_description_en)
    if (!peerText) continue
    const peerSlots = extractBiometricSlots(peerText)
    const overlap = biometricSlotOverlapCount(priorSlots, peerSlots)
    const difference = biometricDifferentiatingAxisCount(priorSlots, peerSlots)
    if (overlap >= 4 && difference < 2) {
      reasons.push('shared_prior_identity_template')
      break
    }
  }

  return {
    hasPrior: true,
    trusted: reasons.length === 0,
    reasons: uniq(reasons),
  }
}

function composeBiometricDescription(slots = {}) {
  return finalizeBiometricProseFromSlots(slots).prose
}

export function composeBiometricDescriptionFromSlots(slots = {}) {
  return composeBiometricDescription(slots)
}

function buildPriorStylingTrustState(prior = {}) {
  const priorBase = cleanSentenceArtifacts(
    normalizeNullableText(
      prior?.sheet_base_styling_en
      || prior?.base_styling_core_en
      || prior?.styling_description_en
    )
  )
  const priorSummary = cleanSentenceArtifacts(
    normalizeNullableText(
      prior?.sheet_styling_summary_en
      || [
        prior?.sheet_base_styling_en,
        prior?.sheet_wardrobe_notes_en,
      ].filter(Boolean).join(' ')
    )
  )
  const hasPrior = Boolean(priorBase || priorSummary)
  if (!hasPrior) {
    return {
      hasPrior: false,
      trusted: false,
      base: '',
      summary: '',
      reasons: [],
    }
  }

  const reasons = []
  const usefulBase = hasUsefulBaseStylingLine(priorBase)
  const usefulSummary = stylingUtilityScore(priorSummary) >= 4
  const baseIsGenericSubstitute = (
    GENERIC_STYLING_SUBSTITUTE_RE.test(priorBase)
    && !STABLE_OUTFIT_FAMILY_RE.test(priorBase)
    && !OUTERWEAR_RE.test(priorBase)
  )
  if (baseIsGenericSubstitute) {
    reasons.push('generic_prior_styling')
  } else if (!usefulBase && !usefulSummary) {
    reasons.push('generic_prior_styling')
  }
  if (OUTERWEAR_RE.test(priorBase) && !SILHOUETTE_RE.test(priorBase)) reasons.push('outerwear_only_prior_styling')

  return {
    hasPrior: true,
    trusted: reasons.length === 0,
    base: priorBase,
    summary: priorSummary,
    reasons,
  }
}

function countOwnedStylingAnchors(evidence = {}) {
  return (
      (normalizeText(evidence?.stable_hair_hint_en) ? 1 : 0)
    + (normalizeText(evidence?.stable_silhouette_hint_en) ? 1 : 0)
    + (normalizeText(evidence?.stable_footwear_hint_en) ? 1 : 0)
    + asArray(evidence?.recurringDefaultCandidates).length
    + asArray(evidence?.removableLayerCandidates).length
  )
}

function buildRecurringMainAuthorityState({
  characterName = '',
  prior = {},
  scenes = [],
  aliases = [],
  evidence = {},
  priorIdentityTrustState = null,
  priorStylingTrustState = null,
} = {}) {
  const sceneIds = collectCharacterSceneIds(characterName, scenes, aliases)
  const approvedPriorSignals = [
    normalizeText(prior?.sheet_biometric_description_en),
    normalizeText(prior?.sheet_base_styling_en),
    normalizeText(prior?.sheet_styling_summary_en),
    normalizeText(prior?.biometric_description_en),
    normalizeText(prior?.base_styling_core_en),
  ].filter(Boolean).length
  const hasApprovedPrior = Boolean(
    approvedPriorSignals
    || asArray(prior?.generated_variants).length
    || asArray(prior?.removable_layers).length
    || priorIdentityTrustState?.hasPrior
    || priorStylingTrustState?.hasPrior
  )
  const sceneCount = sceneIds.length
  const recurringMain = hasApprovedPrior && (sceneCount >= 2 || evidenceStrength(evidence) >= 2)
  const sparseIdentity = countCoveredBiometricSlots(ownedIdentitySlots(evidence)) < 4
  const sparseStyling = countOwnedStylingAnchors(evidence) < 2
  return {
    recurringMain,
    sceneCount,
    sparseIdentity,
    sparseStyling,
    usePriorIdentityDefault: recurringMain && sparseIdentity && Boolean(priorIdentityTrustState?.trusted),
    usePriorStylingDefault: recurringMain && sparseStyling && Boolean(priorStylingTrustState?.trusted),
  }
}

function buildUnknownBiometricNote({
  slots = {},
  recurringMainAuthorityState = null,
} = {}) {
  const missing = []
  if (!normalizeText(slots.faceStructureHintEn)) missing.push('face geometry')
  if (!normalizeText(slots.eyeConstructionHintEn)) missing.push('eye construction')
  if (!normalizeText(slots.browHintEn)) missing.push('brow shape')
  if (!normalizeText(slots.noseMouthHintEn)) missing.push('nose/mouth treatment')
  if (!normalizeText(slots.bodyFrameHintEn)) missing.push('body/frame proportions')
  if (!normalizeText(slots.ageBandHintEn)) missing.push('age band')
  if (missing.length === 0) return ''
  const label = recurringMainAuthorityState?.recurringMain
    ? 'Current-script support remains limited for'
    : 'Unknown'
  return `${label}: ${missing.join(', ')}.`
}

function isLowInformationUnknownNote(value = '') {
  const text = normalizeText(value)
  if (!text) return false
  const payload = text
    .replace(/^Unknown:\s*/i, '')
    .replace(/^Current-script support remains limited for:\s*/i, '')
    .replace(/^current-script support remains limited for\s*/i, '')
    .replace(/[.!?]+$/g, '')
  const labels = payload.split(/\s*,\s*/).map((label) => normalizeText(label)).filter(Boolean)
  return labels.length > 0 && labels.every((label) => LOW_INFORMATION_UNKNOWN_LABEL_RE.test(label))
}

function buildIdentitySummarySections({
  grounded = '',
  styleDefault = '',
  unknown = '',
} = {}) {
  const cleanedUnknown = isLowInformationUnknownNote(unknown) ? '' : unknown
  return [
    grounded ? `Grounded: ${ensureSentence(grounded)}` : '',
    // Keep style-default in dedicated storage but do not surface it in the user-facing identity summary.
    styleDefault ? '' : '',
    cleanedUnknown ? ensureSentence(cleanedUnknown) : '',
  ].filter(Boolean).join(' ').trim()
}

function pickTrustedPriorIdentitySlots({
  priorSlots = {},
  ownedSlots = {},
  mergedSlots = {},
} = {}) {
  return {
    ...priorSlots,
    faceStructureHintEn: ownedSlots.faceStructureHintEn || priorSlots.faceStructureHintEn,
    eyeConstructionHintEn: ownedSlots.eyeConstructionHintEn || priorSlots.eyeConstructionHintEn,
    browHintEn: ownedSlots.browHintEn || priorSlots.browHintEn,
    noseMouthHintEn: ownedSlots.noseMouthHintEn || priorSlots.noseMouthHintEn,
    facialFeatureHintEn: ownedSlots.facialFeatureHintEn || mergedSlots.facialFeatureHintEn || priorSlots.facialFeatureHintEn,
    bodyFrameHintEn: ownedSlots.bodyFrameHintEn || priorSlots.bodyFrameHintEn,
    ageBandHintEn: normalizeAgeBandFromSources(
      ownedSlots.ageBandHintEn,
      mergedSlots.ageBandHintEn,
      priorSlots.ageBandHintEn
    ),
    skinToneHintEn: ownedSlots.skinToneHintEn || mergedSlots.skinToneHintEn || priorSlots.skinToneHintEn,
    distinctiveMarkers: ownedSlots.distinctiveMarkers?.length > 0
      ? ownedSlots.distinctiveMarkers
      : (mergedSlots.distinctiveMarkers?.length > 0 ? mergedSlots.distinctiveMarkers : priorSlots.distinctiveMarkers),
  }
}

function buildMinimumUsefulUnknownNote({
  recurringMainAuthorityState = null,
  labels = [],
  prefix = 'Unknown',
} = {}) {
  const missing = labels.filter(Boolean)
  if (missing.length === 0) return ''
  if (missing.every((label) => LOW_INFORMATION_UNKNOWN_LABEL_RE.test(label))) return ''
  if (recurringMainAuthorityState?.recurringMain) {
    return `${prefix}: current-script support remains limited for ${missing.join(', ')}.`
  }
  return `${prefix}: ${missing.join(', ')}.`
}

function inferRoleMaturitySlot({ ownerName = '', evidence = {}, draft = {} } = {}) {
  const explicitEvidenceAge = normalizeAgeBandValue(evidence?.ageBandHintEn)
  const evidenceBlocks = asArray(evidence?.ageBandEvidenceBlockIds)
  if (explicitEvidenceAge && evidenceBlocks.length > 0) return explicitEvidenceAge

  const explicitDraftAge = normalizeAgeBandValue(draft?.ageBandHintEn)
  if (explicitDraftAge) return explicitDraftAge

  return ''
}

function applyRoleMaturityFloor(slots = {}, roleMaturity = '') {
  if (!roleMaturity) return slots
  const currentAge = normalizeAgeBandValue(slots.ageBandHintEn)
  if (currentAge && !(roleMaturity === 'adult' && currentAge === 'young adult')) return slots
  return {
    ...slots,
    ageBandHintEn: roleMaturity,
  }
}

function isSiblingRecurringMainCandidate({ ownerName = '', evidence = {}, draft = {} } = {}) {
  const roleText = [
    ownerName,
    evidence?.name,
    draft?.name,
    ...asArray(evidence?.roleAliases),
    ...asArray(draft?.roleAliases),
    ...asArray(evidence?.coreferenceClusterHints),
  ].map((value) => normalizeText(value).toLowerCase()).join(' ')
  return /\b(older sister|elder sister|big sister)\b|\uC5B8\uB2C8|\uB204\uB098/.test(roleText)
}

function hasMinimumUsefulBiometricFloor(slots = {}) {
  const face = Boolean(normalizeBiometricScaffoldSlotValue('faceStructureHintEn', slots.faceStructureHintEn))
  const facialDetailCount = [
    normalizeBiometricScaffoldSlotValue('eyeConstructionHintEn', slots.eyeConstructionHintEn),
    normalizeBiometricScaffoldSlotValue('browHintEn', slots.browHintEn),
    normalizeBiometricScaffoldSlotValue('noseMouthHintEn', slots.noseMouthHintEn),
  ].filter(Boolean).length
  const maturityOrFrame = Boolean(
    normalizeBiometricScaffoldSlotValue('bodyFrameHintEn', slots.bodyFrameHintEn)
    || normalizeBiometricScaffoldSlotValue('ageBandHintEn', slots.ageBandHintEn)
  )
  return face && facialDetailCount >= 1 && maturityOrFrame
}

function hasATierBiometricMvcsFloor(slots = {}) {
  const face = Boolean(normalizeBiometricScaffoldSlotValue('faceStructureHintEn', slots.faceStructureHintEn))
  const faceAxisCount = [
    normalizeBiometricScaffoldSlotValue('eyeConstructionHintEn', slots.eyeConstructionHintEn),
    normalizeBiometricScaffoldSlotValue('browHintEn', slots.browHintEn),
    normalizeBiometricScaffoldSlotValue('noseMouthHintEn', slots.noseMouthHintEn),
  ].filter(Boolean).length
  const maturityOrFrame = Boolean(
    normalizeBiometricScaffoldSlotValue('bodyFrameHintEn', slots.bodyFrameHintEn)
    || normalizeBiometricScaffoldSlotValue('ageBandHintEn', slots.ageBandHintEn)
  )
  return face && faceAxisCount >= 2 && maturityOrFrame
}

function hasWeakBiometricFloor(slots = {}) {
  return [
    'faceStructureHintEn',
    'eyeConstructionHintEn',
    'browHintEn',
    'noseMouthHintEn',
    'bodyFrameHintEn',
  ].some((key) => isWeakBiometricFloorValue(key, slots?.[key]))
}

function isWeakBiometricFloorValue(key = '', value = '') {
  const text = normalizeBiometricScaffoldSlotValue(key, value)
  if (!text) return true
  if (hasBiometricHeadlineStatePhrase(text)) return true
  if (UNSPECIFIED_BIOMETRIC_RE.test(text)) return true
  if (GENERIC_BIOMETRIC_RE.test(text)) return true
  if (key === 'faceStructureHintEn') {
    return /\b(rounded-soft face|soft,\s*rounded face|gentle face)\b/i.test(text)
  }
  if (key === 'eyeConstructionHintEn') {
    return /\b(large forward-facing eyes?|large wide-set eyes?)\b/i.test(text)
  }
  if (key === 'browHintEn') {
    return /\b(thin understated brows?)\b/i.test(text)
  }
  if (key === 'noseMouthHintEn') {
    return /\b(tiny nose|small mouth|minimal marks?)\b/i.test(text)
  }
  if (key === 'bodyFrameHintEn') {
    return /\b(smooth,\s*uncluttered proportions|light,\s*delicate build|compact head-to-body proportions?)\b/i.test(text)
  }
  return false
}

function isATierBiometricFloorCandidate({
  ownerName = '',
  evidence = {},
  draft = {},
  recurringMainAuthorityState = null,
} = {}) {
  const sceneCount = Number(recurringMainAuthorityState?.sceneCount) || 0
  return Boolean(
    recurringMainAuthorityState?.recurringMain
    || sceneCount >= 3
  )
}

function buildLowEvidenceRecurringMainFloorSlots({
  ownerName = '',
  evidence = {},
  draft = {},
  roleMaturity = '',
} = {}) {
  return {}
}

function hasUnsupportedIdentityHintText(evidence = {}) {
  return IDENTITY_SLOT_CONFIG.some(({ key, blockKey }) => (
    normalizeText(evidence?.[key])
    && asArray(evidence?.[blockKey]).length === 0
  )) || (
    normalizeDistinctiveMarkers(evidence?.distinctiveMarkers).length > 0
    && asArray(evidence?.distinctiveMarkerEvidenceBlockIds).length === 0
  )
}

function buildSparseATierBiometricFloorSlots({
  ownerName = '',
  evidence = {},
  draft = {},
  roleMaturity = '',
  recurringMainAuthorityState = null,
} = {}) {
  const siblingFloor = buildLowEvidenceRecurringMainFloorSlots({
    ownerName,
    evidence,
    draft,
    roleMaturity,
  })
  if (Object.keys(siblingFloor).length > 0) return siblingFloor
  if (!isATierBiometricFloorCandidate({ ownerName, evidence, draft, recurringMainAuthorityState })) return {}
  if (evidence?.unsupportedIdentityHintRejected || hasUnsupportedIdentityHintText(evidence)) return {}
  const maturity = normalizeAgeBandValue(roleMaturity || draft?.ageBandHintEn || evidence?.ageBandHintEn) || 'young adult'
  return {
    faceStructureHintEn: 'rounded-soft face geometry with simplified planes',
    eyeConstructionHintEn: 'large wide-set eyes with clean outlines and minimal internal detail',
    browHintEn: 'thin understated brows',
    noseMouthHintEn: 'tiny nose and small mouth treated as minimal marks',
    bodyFrameHintEn: /^(child|teen|young adult)$/i.test(maturity)
      ? 'compact head-to-body proportions with a light, delicate build'
      : 'balanced medium frame with clear head-to-body proportions',
    ageBandHintEn: maturity,
  }
}

function applyMissingBiometricFloorSlots(slots = {}, floorSlots = {}) {
  if (!Object.keys(floorSlots).length) return slots
  return {
    ...slots,
    faceStructureHintEn: slots.faceStructureHintEn || floorSlots.faceStructureHintEn,
    eyeConstructionHintEn: slots.eyeConstructionHintEn || floorSlots.eyeConstructionHintEn,
    browHintEn: slots.browHintEn || floorSlots.browHintEn,
    noseMouthHintEn: slots.noseMouthHintEn || floorSlots.noseMouthHintEn,
    bodyFrameHintEn: slots.bodyFrameHintEn || floorSlots.bodyFrameHintEn,
    ageBandHintEn: slots.ageBandHintEn || floorSlots.ageBandHintEn,
  }
}

function applyWeakOrMissingBiometricFloorSlots(slots = {}, floorSlots = {}) {
  if (!Object.keys(floorSlots).length) return slots
  return {
    ...slots,
    faceStructureHintEn: isWeakBiometricFloorValue('faceStructureHintEn', slots.faceStructureHintEn)
      ? floorSlots.faceStructureHintEn
      : slots.faceStructureHintEn,
    eyeConstructionHintEn: isWeakBiometricFloorValue('eyeConstructionHintEn', slots.eyeConstructionHintEn)
      ? floorSlots.eyeConstructionHintEn
      : slots.eyeConstructionHintEn,
    browHintEn: isWeakBiometricFloorValue('browHintEn', slots.browHintEn)
      ? floorSlots.browHintEn
      : slots.browHintEn,
    noseMouthHintEn: isWeakBiometricFloorValue('noseMouthHintEn', slots.noseMouthHintEn)
      ? floorSlots.noseMouthHintEn
      : slots.noseMouthHintEn,
    bodyFrameHintEn: isWeakBiometricFloorValue('bodyFrameHintEn', slots.bodyFrameHintEn)
      ? floorSlots.bodyFrameHintEn
      : slots.bodyFrameHintEn,
    ageBandHintEn: normalizeAgeBandValue(slots.ageBandHintEn) || floorSlots.ageBandHintEn,
  }
}

function buildBiometricDescriptionState({
  evidence = {},
  draft = {},
  prior = {},
  fallbackPrior = {},
  priorIdentityTrustState = null,
  recurringMainAuthorityState = null,
  ownerName = '',
} = {}) {
  const safeDraft = isProjectionDerivedDraftRecord(draft) ? {} : draft
  const priorText = normalizeText(prior?.biometric_description_en)
  const fallbackPriorText = normalizeText(fallbackPrior?.biometric_description_en)
  const draftText = normalizeText(safeDraft?.biometric_description_en)
  const { slots: draftSlots, explicitFlags: draftExplicitFlags } = draftIdentitySlots(safeDraft)
  const mergedSlots = mergeIdentitySlots(evidence, safeDraft, prior)
  const ownedSlots = ownedIdentitySlots(evidence)
  const priorSlots = extractBiometricSlots(priorText)
  const fallbackPriorSlots = extractBiometricSlots(fallbackPriorText)
  const priorCoverage = hasRequiredBiometricCoverage(priorSlots)
  const fallbackPriorCoverage = hasRequiredBiometricCoverage(fallbackPriorSlots)
  const draftCoverage = hasRequiredBiometricCoverage(draftSlots)
  const mergedCoverage = hasRequiredBiometricCoverage(mergedSlots)
  const priorSpecificity = totalBiometricSpecificity(priorSlots)
  const fallbackPriorSpecificity = totalBiometricSpecificity(fallbackPriorSlots)
  const draftSpecificity = totalBiometricSpecificity(draftSlots)
  const ownedCoverageCount = countCoveredBiometricSlots(ownedSlots)
  const hasUsefulFallbackPriorFloor = fallbackPriorCoverage
    && !isGenericFlattenedBiometric(fallbackPriorText, fallbackPriorSlots)
    && fallbackPriorSpecificity >= 18
  const roleMaturity = inferRoleMaturitySlot({ ownerName, evidence, draft })
  const draftHasExplicitCoverage = draftCoverage && [
    'faceStructureHintEn',
    'eyeConstructionHintEn',
    'browHintEn',
    'noseMouthHintEn',
    'bodyFrameHintEn',
    'ageBandHintEn',
  ].every((key) => draftExplicitFlags[key])
  const lowEvidenceFloorSlots = buildSparseATierBiometricFloorSlots({
    ownerName,
    evidence,
    draft,
    roleMaturity,
    recurringMainAuthorityState,
  })
  const requiresATierBiometricFloor = Object.keys(lowEvidenceFloorSlots).length > 0
  let selectedSlots = mergedSlots
  if (recurringMainAuthorityState?.usePriorIdentityDefault && priorCoverage) {
    selectedSlots = pickTrustedPriorIdentitySlots({
      priorSlots,
      ownedSlots,
      mergedSlots,
    })
  } else if (draftHasExplicitCoverage && (!priorCoverage || draftSpecificity > priorSpecificity + 1)) {
    selectedSlots = {
      ...draftSlots,
      ageBandHintEn: normalizeAgeBandFromSources(draftSlots.ageBandHintEn, mergedSlots.ageBandHintEn, priorSlots.ageBandHintEn),
      skinToneHintEn: draftSlots.skinToneHintEn || mergedSlots.skinToneHintEn || priorSlots.skinToneHintEn,
      distinctiveMarkers: draftSlots.distinctiveMarkers?.length > 0
        ? draftSlots.distinctiveMarkers
        : (mergedSlots.distinctiveMarkers.length > 0 ? mergedSlots.distinctiveMarkers : priorSlots.distinctiveMarkers),
    }
  } else if (draftCoverage && !priorCoverage && !isGenericFlattenedBiometric(draftText, draftSlots)) {
    selectedSlots = {
      ...draftSlots,
      ageBandHintEn: normalizeAgeBandFromSources(draftSlots.ageBandHintEn, mergedSlots.ageBandHintEn),
      skinToneHintEn: draftSlots.skinToneHintEn || mergedSlots.skinToneHintEn,
      distinctiveMarkers: draftSlots.distinctiveMarkers?.length > 0 ? draftSlots.distinctiveMarkers : mergedSlots.distinctiveMarkers,
    }
  } else if (!mergedCoverage && priorCoverage) {
    selectedSlots = {
      ...priorSlots,
      ageBandHintEn: normalizeAgeBandFromSources(mergedSlots.ageBandHintEn, priorSlots.ageBandHintEn),
      skinToneHintEn: mergedSlots.skinToneHintEn || priorSlots.skinToneHintEn,
      distinctiveMarkers: mergedSlots.distinctiveMarkers.length > 0 ? mergedSlots.distinctiveMarkers : priorSlots.distinctiveMarkers,
    }
  }

  if (
    /head-to-body proportion is compact/i.test(draftText)
    && !/head-to-body proportion is compact/i.test(normalizeText(selectedSlots.bodyFrameHintEn))
  ) {
    selectedSlots = {
      ...selectedSlots,
      bodyFrameHintEn: 'head-to-body proportion is compact',
    }
  }

  const fallbackSlots = applyRoleMaturityFloor({
    ...mergedSlots,
    ageBandHintEn: normalizeAgeBandFromSources(mergedSlots.ageBandHintEn, draftSlots.ageBandHintEn, priorSlots.ageBandHintEn),
    skinToneHintEn: mergedSlots.skinToneHintEn || draftSlots.skinToneHintEn || priorSlots.skinToneHintEn,
    bodyFrameHintEn: /head-to-body proportion is compact/i.test(draftText)
      ? 'head-to-body proportion is compact'
      : (mergedSlots.bodyFrameHintEn || draftSlots.bodyFrameHintEn || priorSlots.bodyFrameHintEn),
    distinctiveMarkers: mergedSlots.distinctiveMarkers.length > 0
      ? mergedSlots.distinctiveMarkers
      : (draftSlots.distinctiveMarkers?.length > 0 ? draftSlots.distinctiveMarkers : priorSlots.distinctiveMarkers),
  }, roleMaturity)

  selectedSlots = applyRoleMaturityFloor(selectedSlots, roleMaturity)
  if (
    (requiresATierBiometricFloor || ownedCoverageCount < 4)
    && Object.keys(lowEvidenceFloorSlots).length > 0
    && (!hasATierBiometricMvcsFloor(selectedSlots) || hasWeakBiometricFloor(selectedSlots))
  ) {
    selectedSlots = applyWeakOrMissingBiometricFloorSlots(selectedSlots, lowEvidenceFloorSlots)
  }
  let finalSlots = selectedSlots
  let finalProseState = finalizeBiometricProseFromSlots(finalSlots)
  let forcedSparseReview = false
  if (
    priorIdentityTrustState?.hasPrior
    && !priorIdentityTrustState?.trusted
    && ownedCoverageCount === 0
    && (!draftCoverage || isGenericFlattenedBiometric(draftText, draftSlots))
  ) {
    const retainedSlots = hasUsefulFallbackPriorFloor
      ? pickTrustedPriorIdentitySlots({
        priorSlots: fallbackPriorSlots,
        ownedSlots,
        mergedSlots: fallbackSlots,
      })
      : fallbackSlots
    finalSlots = applyRoleMaturityFloor(retainedSlots, roleMaturity)
    if (requiresATierBiometricFloor && (!hasATierBiometricMvcsFloor(finalSlots) || hasWeakBiometricFloor(finalSlots))) {
      finalSlots = applyWeakOrMissingBiometricFloorSlots(finalSlots, lowEvidenceFloorSlots)
    } else if (!hasMinimumUsefulBiometricFloor(finalSlots)) {
      finalSlots = applyMissingBiometricFloorSlots(finalSlots, lowEvidenceFloorSlots)
    }
    finalProseState = finalizeBiometricProseFromSlots(finalSlots)
    forcedSparseReview = true
  }
  if (!forcedSparseReview && !finalProseState.validation.valid && priorCoverage && !isGenericFlattenedBiometric(priorText, priorSlots)) {
    finalSlots = {
      ...priorSlots,
      ageBandHintEn: normalizeAgeBandFromSources(priorSlots.ageBandHintEn, mergedSlots.ageBandHintEn),
      skinToneHintEn: mergedSlots.skinToneHintEn || priorSlots.skinToneHintEn,
      distinctiveMarkers: mergedSlots.distinctiveMarkers.length > 0 ? mergedSlots.distinctiveMarkers : priorSlots.distinctiveMarkers,
    }
    finalProseState = finalizeBiometricProseFromSlots(finalSlots)
  }
  if (!forcedSparseReview && !finalProseState.validation.valid) {
    finalSlots = fallbackSlots
    finalProseState = finalizeBiometricProseFromSlots(finalSlots)
  }
  const roleAdjustedSlots = applyRoleMaturityFloor(finalSlots, roleMaturity)
  if (roleAdjustedSlots !== finalSlots) {
    finalSlots = roleAdjustedSlots
    finalProseState = finalizeBiometricProseFromSlots(finalSlots)
  }
  if (
    (requiresATierBiometricFloor || ownedCoverageCount < 4)
    && Object.keys(lowEvidenceFloorSlots).length > 0
    && (!hasATierBiometricMvcsFloor(finalSlots) || hasWeakBiometricFloor(finalSlots))
  ) {
    finalSlots = applyWeakOrMissingBiometricFloorSlots(finalSlots, lowEvidenceFloorSlots)
    finalProseState = finalizeBiometricProseFromSlots(finalSlots)
  }

  return {
    description: finalProseState.prose,
    slots: finalSlots,
    slotStates: buildIdentitySlotStateMap({
      evidence,
      draft,
      prior,
      priorIdentityTrustState,
      mergedSlots: finalSlots,
      ownerName,
    }),
    scaffold: finalProseState.scaffold,
    rewrite: finalProseState.rewrite,
    fellBackToScaffold: finalProseState.fellBackToScaffold,
    proseValidation: finalProseState.validation,
  }
}

function buildUserFacingSheetBiometric({
  biometricDescription = '',
  biometricSlots = {},
  slotStates = {},
  recurringMainAuthorityState = null,
  prior = {},
  priorIdentityTrustState = null,
} = {}) {
  const current = normalizeText(biometricDescription)
  const currentSlots = Object.keys(biometricSlots || {}).length > 0
    ? biometricSlots
    : extractBiometricSlots(current)
  const currentCoverage = countCoveredBiometricSlots(currentSlots)
  const priorText = normalizeText(prior?.biometric_description_en)
  const priorSlots = extractBiometricSlots(priorText)
  const priorCoverage = countCoveredBiometricSlots(priorSlots)
  const renderSlots = (
    recurringMainAuthorityState?.usePriorIdentityDefault
    && priorIdentityTrustState?.trusted
    && priorCoverage > 0
  )
    ? pickTrustedPriorIdentitySlots({
      priorSlots,
      ownedSlots: Object.fromEntries(
        Object.entries(slotStates || {})
          .filter(([, state]) => state?.selectedSource === 'owned_evidence')
          .map(([key, state]) => [key, state?.value])
      ),
      mergedSlots: currentSlots,
    })
    : currentSlots

  const renderDescription = finalizeBiometricProseFromSlots(renderSlots).prose || current || priorText
  const priorQuality = evaluateBiometricAuthorityQuality(priorText || '')
  const renderQualityInitial = evaluateBiometricAuthorityQuality(renderDescription || '')
  const resolvedRenderDescription = (
    renderQualityInitial.accepted
      ? renderDescription
      : (priorQuality.accepted ? priorText : renderDescription)
  )
  const groundedSlots = {}
  BIOMETRIC_SLOT_STATE_KEYS.forEach((key) => {
    const state = slotStates?.[key]
    if (state?.selectedSource === 'owned_evidence' && state?.value) {
      groundedSlots[key] = state.value
    }
  })
  const groundedDescription = finalizeBiometricProseFromSlots(groundedSlots).prose
  const styleDefaultDescription = (
    recurringMainAuthorityState?.usePriorIdentityDefault
    && priorIdentityTrustState?.trusted
    && priorText
  )
    ? priorText
    : ''
  const unknown = buildUnknownBiometricNote({
    slots: renderSlots,
    recurringMainAuthorityState,
  })
  const summary = buildIdentitySummarySections({
    grounded: groundedDescription,
    styleDefault: styleDefaultDescription,
    unknown,
  })
  const summaryQuality = evaluateBiometricAuthorityQuality(summary || '')
  const renderQuality = evaluateBiometricAuthorityQuality(resolvedRenderDescription || '')
  const finalizedSummary = summaryQuality.accepted
    ? summary
    : (renderQuality.accepted ? resolvedRenderDescription : (summary || resolvedRenderDescription))

  return {
    sheet_biometric_description_en: resolvedRenderDescription,
    sheet_grounded_biometric_en: groundedDescription,
    sheet_style_default_biometric_en: styleDefaultDescription,
    sheet_unknown_biometric_en: unknown,
    sheet_biometric_summary_en: finalizedSummary,
    sheet_identity_summary_en: finalizedSummary,
    sheetSerializationState: recurringMainAuthorityState?.recurringMain
      ? (recurringMainAuthorityState?.usePriorIdentityDefault ? 'approved_projection_from_prior' : 'approved_projection')
      : 'approved_projection',
    sheetSerializationSource: recurringMainAuthorityState?.usePriorIdentityDefault
      ? 'trusted_prior_plus_grounded'
      : 'grounded_slots',
  }
}

function buildBiometricReviewState({
  character = {},
  evidence = {},
  prior = {},
  other = null,
  priorIdentityTrustState = null,
  slotStates = {},
  proseValidation = null,
}) {
  const reviewReasons = []
  const currentSlots = extractBiometricSlots(character?.biometric_description_en)
  const ownedSlots = ownedIdentitySlots(evidence)
  const priorSlots = extractBiometricSlots(prior?.biometric_description_en)
  const unresolvedOwned = collectOwnedIdentityBlockIds(evidence).length === 0
  const coverageCount = Object.values(biometricSlotCoverage(currentSlots)).filter(Boolean).length
  const ownedCoverageCount = countCoveredBiometricSlots(ownedSlots)

  if (
    character?.biometric_description_en
    && (isGenericFlattenedBiometric(character.biometric_description_en, currentSlots) || UNSPECIFIED_BIOMETRIC_RE.test(character.biometric_description_en))
  ) {
    reviewReasons.push('generic_biometric_prose')
  }

  if (proseValidation && !proseValidation.valid) {
    reviewReasons.push(...asArray(proseValidation.reasons))
  }

  if (priorIdentityTrustState?.hasPrior && !priorIdentityTrustState?.trusted && ownedCoverageCount < 4) {
    reviewReasons.push(...asArray(priorIdentityTrustState.reasons))
  }

  if (other) {
    const otherSlots = extractBiometricSlots(other?.biometric_description_en)
    const overlap = biometricSlotOverlapCount(currentSlots, otherSlots)
    if (overlap >= 4) {
      const differentiatingOwnedAxes = [...CORE_BIOMETRIC_SLOT_KEYS, 'ageBandHintEn']
        .filter((key) => {
          return biometricAxisDiffers(key, ownedSlots[key], otherSlots[key])
        })
      const differentiatingPriorAxes = [...CORE_BIOMETRIC_SLOT_KEYS, 'ageBandHintEn']
        .filter((key) => {
          return biometricAxisDiffers(key, priorSlots[key], otherSlots[key])
        })
      const differentiatingAuthorityAxes = new Set([...differentiatingOwnedAxes, ...differentiatingPriorAxes])
      if (differentiatingAuthorityAxes.size < CAST_DIFFERENTIATION_MIN_AXES) {
        reviewReasons.push('same_face_overlap_matrix')
        reviewReasons.push('shared_biometric_template_overlap')
      }
    }
  }

  if (coverageCount < CORE_BIOMETRIC_SLOT_KEYS.length + 1 && unresolvedOwned) {
    reviewReasons.push('biometric_slots_unresolved')
  }

  if (Object.values(slotStates).some((state) => state?.status === 'rejected')) {
    reviewReasons.push('rejected_identity_slot')
  }
  if (Object.values(slotStates).some((state) => state?.status === 'needs_review')) {
    reviewReasons.push('identity_slot_needs_review')
  }

  const finalReasons = uniq(reviewReasons)
  const hasGroundedSlotAuthority = Object.values(slotStates).some((state) => ['owned_evidence', 'trusted_prior'].includes(state?.selectedSource))

  const shouldReject = (
    (finalReasons.includes('rejected_identity_slot') && hasGroundedSlotAuthority && Boolean(normalizeText(character?.biometric_description_en)) && coverageCount >= CORE_BIOMETRIC_SLOT_KEYS.length)
    || (finalReasons.includes('generic_biometric_prose') && hasGroundedSlotAuthority && Boolean(normalizeText(character?.biometric_description_en)))
    || (finalReasons.includes('dropped_slot_phrases') && coverageCount > 0)
  )

  return {
    biometricReviewRequired: finalReasons.length > 0,
    biometricReviewReasons: finalReasons,
    biometricFinalizationState: shouldReject
      ? 'rejected'
      : (finalReasons.length > 0 ? 'needs_review' : 'accepted'),
  }
}

function extractStylingSourceText(character = {}) {
  return [
    character?.base_styling_core_en,
    character?.default_outfit_state_en,
    character?.styling_description_en,
    character?.sheet_base_styling_en,
    character?.sheet_styling_summary_en,
  ].filter(Boolean).join(' ')
}

function extractBaseAppearanceStylingSourceText(character = {}) {
  return [
    character?.characterSheetVariantProjection?.authorIntent?.baseAppearanceHeadline,
    character?.base_styling_core_en,
    character?.styling_description_en,
    character?.sheet_base_styling_en,
  ].filter(Boolean).join(' ')
}

function extractPaletteFamily(value = '') {
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized) return ''
  if (/\b(pink|rose|coral|blush|red|magenta)\b/.test(normalized)) return 'warm_pink'
  if (/\b(cream|ivory|white|beige|linen|oat|sand)\b/.test(normalized)) return 'cream_neutral'
  if (/\b(blue|navy|indigo|cyan|teal)\b/.test(normalized)) return 'blue_family'
  if (/\b(green|olive|sage|forest|mint)\b/.test(normalized)) return 'green_family'
  if (/\b(brown|tan|camel|chocolate|wood)\b/.test(normalized)) return 'earth_brown'
  if (/\b(black|charcoal|gray|grey|silver)\b/.test(normalized)) return 'dark_neutral'
  if (/\b(pastel|muted|warm)\b/.test(normalized)) return 'soft_warm'
  return ''
}

function extractStylingFamily(value = '') {
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized) return ''
  if (/\b(a-line|dress|midi|skirt)\b/.test(normalized)) return 'dress_silhouette_family'
  if (/\b(coat|overcoat|long coat|tailored coat)\b/.test(normalized)) return 'tailored_outerwear_family'
  if (/\b(cardigan|sweater|knit)\b/.test(normalized)) return 'soft_knit_family'
  if (/\b(blazer|tailored|straight-cut|fitted|slim)\b/.test(normalized)) return 'tailored_separates_family'
  if (/\b(loose|oversized|relaxed)\b/.test(normalized)) return 'relaxed_family'
  return ''
}

function extractSilhouetteFamily(value = '') {
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized) return ''
  if (/\b(a-line|flared|soft a-line|skirt|dress|midi)\b/.test(normalized)) return 'a_line_dress'
  if (/\b(coat|long coat|overcoat|cloak)\b/.test(normalized)) return 'long_outerwear'
  if (/\b(cardigan|sweater|knit)\b/.test(normalized)) return 'soft_knit_layer'
  if (/\b(straight-cut|tailored|fitted|slim)\b/.test(normalized)) return 'straight_tailored'
  if (/\b(loose|oversized|relaxed)\b/.test(normalized)) return 'loose_relaxed'
  return normalizeSlotPhrase(value).toLowerCase()
}

function extractHairMassShape(value = '') {
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized) return ''
  if (/\b(low bun|bun)\b/.test(normalized)) return 'contained_bun'
  if (/\b(braid|braided)\b/.test(normalized)) return 'braided_mass'
  if (/\b(ponytail)\b/.test(normalized)) return 'pulled_back_tail'
  if (/\b(bob|bobbed|short hair)\b/.test(normalized)) return 'short_bob_mass'
  if (/\b(shoulder[-\s]+length|medium[-\s]+length)\b/.test(normalized)) return 'shoulder_length_mass'
  if (/\b(long hair|long)\b/.test(normalized)) return 'long_fall_mass'
  if (/\b(wavy|curly)\b/.test(normalized)) return 'textured_wave_mass'
  return ''
}

function stylingHeadlineAxisState(value = '') {
  const text = cleanSentenceArtifacts(normalizeNullableText(value))
  const lowered = text.toLowerCase()
  const hair = Boolean(
    extractHairMassShape(text)
    || /\b(hair|hairstyle|bob|braid|ponytail|bangs|fringe|bun|wavy|curly)\b/i.test(text)
  )
  const stylingFamily = Boolean(
    extractStylingFamily(text)
    || STABLE_OUTFIT_FAMILY_RE.test(text)
    || OUTERWEAR_RE.test(text)
  )
  const paletteFamily = Boolean(extractPaletteFamily(text))
  const silhouetteBodyCue = Boolean(
    SILHOUETTE_RE.test(text)
    || /\b(silhouette|body frame|frame|profile|proportion|tailored|straight-cut|a-line|compact|taller|straighter)\b/i.test(lowered)
  )
  return {
    hair,
    stylingFamily,
    paletteFamily,
    silhouetteBodyCue,
  }
}

function stylingHeadlineAxisCount(value = '') {
  return Object.values(stylingHeadlineAxisState(value)).filter(Boolean).length
}

function hasStylingMvcsHeadlineFloor(value = '', minAxes = 2) {
  const text = cleanSentenceArtifacts(normalizeNullableText(value))
  if (!text || isLowInformationUnknownNote(text)) return false
  if (GENERIC_STYLING_SUBSTITUTE_RE.test(text) && stylingHeadlineAxisCount(text) < minAxes) return false
  const axes = stylingHeadlineAxisState(text)
  const hasAnchorPlusFrame = (axes.hair || axes.paletteFamily) && (axes.stylingFamily || axes.silhouetteBodyCue)
  return stylingHeadlineAxisCount(text) >= minAxes && (hasAnchorPlusFrame || stylingHeadlineAxisCount(text) >= 3)
}

function extractFeaturePlacementCluster(biometricSlots = {}) {
  const eye = normalizeText(biometricSlots?.eyeConstructionHintEn).toLowerCase()
  const brow = normalizeText(biometricSlots?.browHintEn).toLowerCase()
  const noseMouth = normalizeText(biometricSlots?.noseMouthHintEn).toLowerCase()
  const combined = [eye, brow, noseMouth].filter(Boolean).join(' ')
  if (!combined) return ''
  if (/\b(wide-set|widely spaced|forward-facing|open)\b/.test(combined)) return 'open_spaced_cluster'
  if (/\b(almond|hooded|heavy-lidded|calmer lid)\b/.test(combined)) return 'narrow_lidded_cluster'
  if (/\b(close-set|closer together|alert)\b/.test(combined)) return 'close_alert_cluster'
  if (/\b(tiny|minimal|dot-like|small mouth|minimal marks?)\b/.test(combined)) return 'minimal_feature_cluster'
  if (/\b(firm|defined|arched)\b/.test(combined)) return 'defined_feature_cluster'
  return ''
}

function extractFeatureOverlapSlots(biometricSlots = {}) {
  const face = normalizeText(biometricSlots?.faceStructureHintEn).toLowerCase()
  const eyes = normalizeText(biometricSlots?.eyeConstructionHintEn).toLowerCase()
  const brows = normalizeText(biometricSlots?.browHintEn).toLowerCase()
  const noseMouth = normalizeText(biometricSlots?.noseMouthHintEn).toLowerCase()
  const combined = [face, eyes, brows, noseMouth].filter(Boolean).join(' ')
  return {
    faceAspectRatio: /\b(longer|elongated|long oval)\b/.test(face)
      ? 'longer_oval'
      : (/\b(round|rounded|oval-to-round|soft)\b/.test(face) ? 'rounder_compact' : ''),
    jawCheekbonePlacement: /\b(angular|defined|sharp|firmer jaw|broad cheek)\b/.test(face)
      ? 'defined_wider_support'
      : (/\b(soft|calmer jawline|age-softened jawline)\b/.test(face) ? 'soft_narrow_support' : ''),
    skullWidthPlacement: /\b(broad|wide)\b/.test(face)
      ? 'broader_upper_width'
      : (/\b(narrow|tapered|slender)\b/.test(face) ? 'narrower_upper_width' : ''),
    eyeSize: /\b(large|wide-set|forward-facing|round eyes?)\b/.test(eyes)
      ? 'larger_eye_read'
      : (/\b(narrower|small|almond)\b/.test(eyes) ? 'smaller_eye_read' : ''),
    eyeSpacing: /\b(wide-set|widely spaced|forward-facing)\b/.test(eyes)
      ? 'wide_spaced'
      : (/\b(close-set|closer together)\b/.test(eyes) ? 'close_spaced' : ''),
    eyeTilt: /\b(almond|downturned|hooded|heavy-lidded)\b/.test(eyes)
      ? 'narrow_lidded_tilt'
      : (/\b(round|open|forward-facing)\b/.test(eyes) ? 'open_level_tilt' : ''),
    noseLength: /\b(short|compact|tiny|minimal)\b/.test(noseMouth)
      ? 'short_nose'
      : (/\b(long|longer)\b/.test(noseMouth) ? 'longer_nose' : ''),
    noseWidthProjection: /\b(tiny|minimal|subtle)\b/.test(noseMouth)
      ? 'small_low_projection'
      : (/\b(firm|defined|projection)\b/.test(noseMouth) ? 'defined_projection' : ''),
    mouthWidthLipRatio: /\b(small mouth|neutral mouth|firmer mouth line)\b/.test(noseMouth)
      ? 'narrow_firm_mouth'
      : (/\b(wide mouth|full lips)\b/.test(noseMouth) ? 'wider_fuller_mouth' : ''),
    browSpacingThicknessPlacement: /\b(thin|understated|fine)\b/.test(brows)
      ? 'fine_understated_brow'
      : (/\b(defined|arched|firm)\b/.test(brows) ? 'defined_arched_brow' : ''),
  }
}

function extractRelativeScaleFromSlots(biometricSlots = {}, aliases = [], name = '') {
  const combined = [
    normalizeText(biometricSlots?.bodyFrameHintEn),
    normalizeText(biometricSlots?.ageBandHintEn),
  ].filter(Boolean).join(' ').toLowerCase()
  if (!combined) return ''
  if (/\b(taller|elongated|straight frame|longer)\b/.test(combined)) return 'taller adult impression'
  if (/\b(compact|petite|small|delicate|light build)\b/.test(combined)) return 'smaller compact impression'
  if (/\b(young adult)\b/.test(combined)) return 'young-adult impression'
  if (/\b(adult)\b/.test(combined)) return 'adult impression'
  if (/\b(elderly|older)\b/.test(combined)) return 'older adult impression'
  return ''
}

function extractRestExpressionBaselineFromText(value = '', fallbackEmotionIds = []) {
  const normalized = normalizeText(value).toLowerCase()
  if (/\b(calm|serene|composed|reserved|gentle closed-eye smile)\b/.test(normalized)) return 'calm, composed resting affect'
  if (/\b(bright|open|warm|gentle|soft)\b/.test(normalized)) return 'soft, open resting affect'
  if (/\b(firm|stern|guarded|watchful|taut|tense)\b/.test(normalized)) return 'firm, reserved resting affect'
  const emotions = normalizeEmotionIds(fallbackEmotionIds, { allowEmpty: true })
  if (emotions.includes('serene')) return 'calm, composed resting affect'
  if (emotions.includes('worried') || emotions.includes('tense')) return 'watchful, slightly tense resting affect'
  if (emotions.includes('happy')) return 'softly upbeat resting affect'
  if (emotions.includes('sad')) return 'subdued resting affect'
  if (emotions.includes('angry')) return 'firm, restrained resting affect'
  return ''
}

function inferRestExpressionBaseline({
  character = {},
  prior = {},
  recurringMainAuthorityState = null,
} = {}) {
  const activeEmotions = getActiveEmotionSelection(character)
  const textSources = [
    character?.sheet_biometric_description_en,
    character?.sheet_style_default_biometric_en,
    character?.sheet_base_styling_en,
    character?.biometric_description_en,
    character?.base_styling_core_en,
    prior?.biometric_description_en,
    prior?.base_styling_core_en,
    ...asArray(character?.roleAliases),
    normalizeText(character?.name),
  ]
  for (const source of textSources) {
    const baseline = extractRestExpressionBaselineFromText(source, activeEmotions)
    if (baseline) return baseline
  }
  if (recurringMainAuthorityState?.recurringMain) return 'neutral, composed resting affect'
  return 'neutral resting affect'
}

function hasCarryOverProseIssue(value = '') {
  return CARRY_OVER_PROSE_RE.test(normalizeText(value))
}

function extractCastDifferentiationProfile(character = {}) {
  const biometricSlots = extractBiometricSlots(character?.biometric_description_en)
  const styleText = extractStylingSourceText(character)
  const anchorSlots = extractAnchorSlots(styleText)
  const featureOverlapSlots = extractFeatureOverlapSlots(biometricSlots)
  return {
    faceStructure: semanticBiometricFamily('faceStructureHintEn', biometricSlots.faceStructureHintEn),
    featurePlacement: extractFeaturePlacementCluster(biometricSlots),
    featureOverlapSlots,
    maturity: semanticBiometricFamily('ageBandHintEn', biometricSlots.ageBandHintEn) || extractRelativeScaleFromSlots(biometricSlots, character?.roleAliases, character?.name),
    bodyFrame: semanticBiometricFamily('bodyFrameHintEn', biometricSlots.bodyFrameHintEn),
    silhouette: extractSilhouetteFamily(anchorSlots.silhouette || styleText),
    relativeScale: extractRelativeScaleFromSlots(biometricSlots, character?.roleAliases, character?.name),
    hairMassShape: extractHairMassShape(anchorSlots.hair || styleText),
    palette: extractPaletteFamily(anchorSlots.color || styleText),
    restExpressionBaseline: normalizeText(character?.characterSheetPrincipleState?.restExpressionBaseline || inferRestExpressionBaseline({ character })),
  }
}

function castDifferentiatingAxes(left = {}, right = {}) {
  const coarseAxes = ['faceStructure', 'featurePlacement', 'maturity', 'bodyFrame', 'relativeScale', 'silhouette', 'hairMassShape', 'palette', 'restExpressionBaseline']
    .filter((key) => Boolean(left[key] && right[key] && left[key] !== right[key]))
  const featureAxes = Object.keys(left?.featureOverlapSlots || {})
    .filter((key) => Boolean(left?.featureOverlapSlots?.[key] && right?.featureOverlapSlots?.[key] && left.featureOverlapSlots[key] !== right.featureOverlapSlots[key]))
    .map((key) => `feature:${key}`)
  return [...coarseAxes, ...featureAxes]
}

function castSharedAxes(left = {}, right = {}) {
  const coarseAxes = ['faceStructure', 'featurePlacement', 'maturity', 'bodyFrame', 'relativeScale', 'silhouette', 'hairMassShape', 'palette', 'restExpressionBaseline']
    .filter((key) => Boolean(left[key] && right[key] && left[key] === right[key]))
  const featureAxes = Object.keys(left?.featureOverlapSlots || {})
    .filter((key) => Boolean(left?.featureOverlapSlots?.[key] && right?.featureOverlapSlots?.[key] && left.featureOverlapSlots[key] === right.featureOverlapSlots[key]))
    .map((key) => `feature:${key}`)
  return [...coarseAxes, ...featureAxes]
}

function siblingResemblanceLikely(left = {}, right = {}) {
  const source = [
    left?.name,
    right?.name,
    ...asArray(left?.roleAliases),
    ...asArray(right?.roleAliases),
    left?.evidenceSummary,
    right?.evidenceSummary,
  ].filter(Boolean).join(' ')
  return /\b(sister|brother|sibling|siblings)\b|언니|누나|오빠|형|동생|자매|남매/i.test(source)
}

function buildBiometricOverlapMatrix(characters = []) {
  const matrix = []
  for (let leftIndex = 0; leftIndex < characters.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < characters.length; rightIndex += 1) {
      const left = characters[leftIndex]
      const right = characters[rightIndex]
      const leftSlots = extractBiometricSlots(left?.biometric_description_en)
      const rightSlots = extractBiometricSlots(right?.biometric_description_en)
      const overlap = biometricSlotOverlapCount(leftSlots, rightSlots)
      const differentiatingAxes = biometricDifferentiatingAxisCount(leftSlots, rightSlots)
      const leftProfile = extractCastDifferentiationProfile(left)
      const rightProfile = extractCastDifferentiationProfile(right)
      const castAxes = castDifferentiatingAxes(leftProfile, rightProfile)
      const sharedCastAxes = castSharedAxes(leftProfile, rightProfile)
      const siblingResemblance = siblingResemblanceLikely(left, right)
      const requiredDistinctAxes = siblingResemblance
        ? FAMILY_CAST_DIFFERENTIATION_MIN_AXES
        : NON_FAMILY_CAST_DIFFERENTIATION_MIN_AXES
      const totalDifferentiatingAxes = uniq([
        ...[...CORE_BIOMETRIC_SLOT_KEYS, 'ageBandHintEn']
          .filter((key) => biometricAxisDiffers(key, leftSlots[key], rightSlots[key])),
        ...castAxes,
      ]).length
      const sameFaceRisk = overlap >= SAME_FACE_OVERLAP_THRESHOLD && totalDifferentiatingAxes < requiredDistinctAxes
      matrix.push({
        pair: [normalizeText(left?.name), normalizeText(right?.name)],
        overlap,
        semanticOverlap: overlap,
        differentiatingAxes,
        castDifferentiatingAxes: castAxes,
        sharedCastAxes,
        requiredDistinctAxes,
        siblingResemblanceAllowed: siblingResemblance && totalDifferentiatingAxes >= FAMILY_CAST_DIFFERENTIATION_MIN_AXES,
        sameFaceRisk,
      })
    }
  }
  return matrix
}

function baseCandidateScore(value = '', removableLayers = []) {
  const normalized = normalizeText(value)
  if (!normalized) return 0
  const slots = extractAnchorSlots(normalized)
  let score = 0
  if (slots.hair) score += 3
  if (slots.silhouette) score += 3
  if (slots.footwear) score += 1
  if (DIRECTORIAL_RE.test(normalized)) score -= 4
  if (OUTERWEAR_RE.test(normalized) && removableLayers.some((layer) => OUTERWEAR_RE.test(layer?.description_en || ''))) score -= 3
  if (GENERIC_STYLING_SUBSTITUTE_RE.test(normalized) && !STABLE_OUTFIT_FAMILY_RE.test(normalized) && !OUTERWEAR_RE.test(normalized)) score -= 8
  if (GENERIC_DRESS_STYLING_RE.test(normalized) && !COLOR_RE.test(normalized) && !OUTERWEAR_RE.test(normalized)) score -= 8
  score += tokenize(normalized).length / 10
  return score
}

function activationReadyOuterwearFamilies(removableLayers = [], activationCandidates = []) {
  const families = new Set()
  asArray(activationCandidates).forEach((candidate) => {
    if (asArray(candidate?.transitionBlockIds).length === 0 || asArray(candidate?.carryBlockIds).length === 0) return
    const description = normalizeText(candidate?.description_en || candidate?.state_label || '')
    const familyFromDescription = outerwearFamilyKey(description || candidate?.related_layer_id || '')
    if (familyFromDescription) families.add(familyFromDescription)
    const matchedLayer = findMatchingLayer(removableLayers, candidate?.related_layer_id, description)
    const familyFromLayer = outerwearFamilyKey(matchedLayer?.description_en || matchedLayer?.layer_id || '')
    if (familyFromLayer) families.add(familyFromLayer)
  })
  return Array.from(families)
}

function stripTransientOuterwearClauses(value = '', removableLayers = [], activationCandidates = []) {
  const normalized = cleanSentenceArtifacts(normalizeNullableText(value))
  if (!normalized) return ''
  const transientFamilies = activationReadyOuterwearFamilies(removableLayers, activationCandidates)
  if (transientFamilies.length === 0) return normalized
  const keptClauses = splitIntoClauses(normalized).filter((clause) => {
    const lowered = normalizeText(clause).toLowerCase()
    if (!lowered) return false
    const clauseFamily = outerwearFamilyKey(lowered)
    if (!clauseFamily) return true
    return !transientFamilies.includes(clauseFamily)
  })
  return cleanSentenceArtifacts(keptClauses.join('. '))
}

function stripCarriedPropStylingClauses(value = '') {
  const normalized = normalizeNullableText(value)
  if (!normalized) return ''
  const carriedTailRe = /(?:\s*,\s*|\s+(?:and|while|with)\s+)(?:carrying|carries|holding|holds|opening|opened|studying|studied|pocketing|pocketed|handing|handed)\b[\s\S]*$/i
  if (!CARRIED_PROP_STYLING_CLAUSE_RE.test(normalized)) return normalized
  const trimmed = normalized
    .replace(carriedTailRe, '')
    .trim()
  const keptClauses = splitIntoClauses(trimmed)
    .filter((clause) => !CARRIED_PROP_STYLING_CLAUSE_RE.test(clause))
  return cleanSentenceArtifacts(keptClauses.join('. '))
}

function knownPropNames(worldProps = []) {
  return asArray(worldProps)
    .map((prop) => cleanArticlePrefix(prop?.name || prop?.description_en || prop?.prop_id || ''))
    .filter((value) => normalizeText(value).length >= 3)
}

function mentionsKnownProp(value = '', worldProps = []) {
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized) return false
  return knownPropNames(worldProps).some((name) => containsNormalized(normalized, name))
}

function stripHolderRelationTail(value = '') {
  const normalized = normalizeNullableText(value)
  if (!normalized || !PROP_HOLDER_RELATION_STYLING_RE.test(normalized)) return normalized
  const withoutTail = normalized
    .replace(/\s+(?:and|while|with)\s+[^.!?;]*(?:clipped\s+to|attached\s+to|tucked\s+into)[^.!?;]*/gi, '')
    .trim()
  if (withoutTail && withoutTail !== normalized) return cleanSentenceArtifacts(withoutTail)
  const keptClauses = splitIntoClauses(normalized)
    .filter((clause) => !PROP_HOLDER_RELATION_STYLING_RE.test(clause))
  return cleanSentenceArtifacts(keptClauses.join('. '))
}

function stripKnownPropDefaultOutfitBleed(value = '', worldProps = []) {
  const normalized = normalizeNullableText(value)
  if (!normalized) return ''
  const propNames = knownPropNames(worldProps)
  const hasKnownProp = mentionsKnownProp(normalized, worldProps)
  const hasPropRelation = PROP_HOLDER_RELATION_STYLING_RE.test(normalized)
  if (!hasKnownProp) {
    return hasPropRelation ? (stripHolderRelationTail(normalized) || normalized) : normalized
  }
  if (hasKnownProp) {
    const propOnly = propNames.some((name) => {
      const propName = cleanArticlePrefix(name).toLowerCase()
      const text = cleanArticlePrefix(normalized).toLowerCase().replace(/[.!?]+$/g, '')
      return text === propName || text === `${propName}.`
    })
    if (propOnly) return ''
  }
  let text = normalized
  propNames.forEach((name) => {
    const escaped = escapeRegExp(name)
    text = text
      .replace(new RegExp(`\\s+(?:and|while|with)\\s+[^.!?;]*\\b${escaped}\\b[^.!?;]*`, 'gi'), '')
      .replace(new RegExp(`\\b(?:a\\s+|an\\s+|the\\s+)?${escaped}\\b\\s*(?:clipped\\s+to|attached\\s+to|tucked\\s+into|inside|on)\\s+[^.!?;]*`, 'gi'), '')
  })
  const keptClauses = splitIntoClauses(text)
    .filter((clause) => !mentionsKnownProp(clause, worldProps))
    .filter((clause) => !PROP_HOLDER_RELATION_STYLING_RE.test(clause))
  return cleanSentenceArtifacts(keptClauses.join('. ')) || stripHolderRelationTail(text)
}

function stripActionEquipmentDefaultOutfitBleed(value = '') {
  const normalized = normalizeNullableText(value)
  if (!normalized) return ''
  const clothingBaselinePattern = DEFAULT_OUTFIT_CLOTHING_BASELINE_RE.source
  const cleanupWardrobeBaseline = (clause = '') => {
    let text = normalizeNullableText(clause)
    if (!text) return ''
    text = text
      .replace(new RegExp(`^[^.!?;]*?\\bwearing\\s+(?=[^.!?;]*${clothingBaselinePattern})`, 'i'), '')
      .replace(/,\s*(?:often|usually|typically|commonly)?\s*paired(?:\s+(?:with|alongside)\b[^.!?;]*)?$/i, '')
      .replace(/,\s*(?:and\s+)?[^,.;!?]*(?:weapons?|spear(?:head)?|javelin|sword|shield|bow|arrow|sling|stone|stones|armor|armour|helmet|greaves?|instrument|lyre|harp|tool)\b[^,.;!?]*$/gi, '')
      .replace(/,\s*[^,.;!?]*(?:very\s+tall|towering|giant|3\s*meters?|metres?|meters?\s+in\s+height|height|body\s*frame|compact\s+build|broad\s+frame|large\s+build)\b[^,.;!?]*(?=,|$)/gi, '')
    return cleanSentenceArtifacts(text)
  }
  let changed = false
  const keptClauses = splitIntoClauses(normalized)
    .map((clause) => {
      const hasClothingBaseline = DEFAULT_OUTFIT_CLOTHING_BASELINE_RE.test(clause)
      const hasActionOrEquipment = DEFAULT_OUTFIT_ACTION_EVIDENCE_RE.test(clause)
        || DEFAULT_OUTFIT_EQUIPMENT_EVIDENCE_RE.test(clause)
      const normalizedBaseline = hasClothingBaseline ? cleanupWardrobeBaseline(clause) : ''
      const bodyScaleOnly = isBodyScaleOnlyStylingFragment(clause)
      if (bodyScaleOnly && !hasClothingBaseline) {
        changed = true
        return ''
      }
      if (hasClothingBaseline && normalizedBaseline && normalizeText(normalizedBaseline) !== normalizeText(clause)) {
        changed = true
        return normalizedBaseline
      }
      if (!hasActionOrEquipment) return clause
      if (!hasClothingBaseline) {
        changed = true
        return ''
      }
      const stripped = cleanSentenceArtifacts(clause
        .replace(/\s+(?:and|while|with)\s+[^.!?;]*(?:plays?|playing|sings?|singing|performs?|performing|wields?|wielding|uses?|using|fights?|fighting|throws?|throwing|shoots?|shooting|strikes?|striking)\b[^.!?;]*/gi, '')
        .replace(/\s+(?:and|while|with)\s+[^.!?;]*(?:weapons?|spear(?:head)?|javelin|sword|shield|bow|arrow|sling|stone|stones|armor|armour|helmet|greaves?|instrument|lyre|harp|tool)\b[^.!?;]*/gi, ''))
      changed = changed || normalizeText(stripped) !== normalizeText(clause)
      return cleanupWardrobeBaseline(stripped)
    })
    .filter(Boolean)
  return changed ? cleanSentenceArtifacts(keptClauses.join('. ')) : normalized
}

function stylingUtilityScore(value = '', removableLayers = []) {
  const normalized = cleanSentenceArtifacts(normalizeNullableText(value))
  if (!normalized) return Number.NEGATIVE_INFINITY
  const wordCount = tokenize(normalized).length
  let score = baseCandidateScore(normalized, removableLayers)
  if (hasUsefulBaseStylingLine(normalized)) score += 5
  if (wordCount >= 8) score += 2
  if (wordCount < 5) score -= 3
  if (/^a (woman|man|person|girl|boy)\b/i.test(normalized)) score -= 4
  if (/primary removable layer|common default outfit/i.test(normalized)) score -= 5
  if (GENERIC_STYLING_SUBSTITUTE_RE.test(normalized) && !STABLE_OUTFIT_FAMILY_RE.test(normalized) && !OUTERWEAR_RE.test(normalized)) score -= 8
  if (GENERIC_DRESS_STYLING_RE.test(normalized) && !COLOR_RE.test(normalized) && !OUTERWEAR_RE.test(normalized)) score -= 8
  return score
}

function pickBestStylingCandidate(candidates = [], removableLayers = []) {
  const normalizedCandidates = uniq(
    candidates
      .map((candidate) => cleanSentenceArtifacts(normalizeNullableText(candidate)))
      .filter(Boolean)
  )
  return normalizedCandidates
    .sort((left, right) => stylingUtilityScore(right, removableLayers) - stylingUtilityScore(left, removableLayers))[0] || ''
}

function pickRecurringSilhouetteFallback(evidence = {}) {
  const candidates = asArray(evidence.recurringDefaultCandidates)
    .map((candidate) => ({
      description: normalizeText(candidate?.description_en),
      evidenceCount: asArray(candidate?.evidenceBlockIds).length,
    }))
    .filter((candidate) => (
      candidate.description
      && SILHOUETTE_RE.test(candidate.description)
      && !OUTERWEAR_RE.test(candidate.description)
    ))
    .sort((left, right) => right.evidenceCount - left.evidenceCount)
  return candidates[0]?.description || ''
}

function canonicalWardrobeStateKey(layer = null, fallback = '', index = 0) {
  const layerKey = normalizeText(layer?.layer_id || layer?.description_en)
  if (layerKey) return `wardrobe_${slugify(layerKey)}`
  return slugify(fallback, `variant_${index}`)
}

function canonicalVariantName(characterName = '', layerDescription = '') {
  const suffix = titleCaseWords(layerDescription) || 'Variant'
  return `${normalizeText(characterName)} with ${suffix}`.trim()
}

function canonicalVariantDescription(characterName = '', layerDescription = '') {
  const layer = cleanArticlePrefix(layerDescription)
  if (!layer) return normalizeText(characterName)
  return `${normalizeText(characterName)} wears ${layer}.`.trim()
}

function isTransitionLikeText(value) {
  return STATE_TRANSITION_RE.test(normalizeText(value).toLowerCase())
}

function buildLayerKeyword(layerDescription = '') {
  const normalized = cleanArticlePrefix(layerDescription).toLowerCase()
  if (!normalized) return []
  const tokens = tokenize(normalized)
  if (tokens.length === 0) return []
  const compact = tokens.slice(-Math.min(tokens.length, 3)).join(' ')
  return uniq([normalized, compact]).filter(Boolean)
}

function buildSceneIndexByBlock(scenes = []) {
  const byBlock = new Map()
  scenes.forEach((scene) => {
    const start = Number.isInteger(scene?.start_block_index) ? scene.start_block_index : null
    const end = Number.isInteger(scene?.end_block_index) ? scene.end_block_index : start
    if (start === null || end === null) return
    for (let index = start; index <= end; index += 1) {
      if (!byBlock.has(index)) byBlock.set(index, [])
      byBlock.get(index).push(scene)
    }
  })
  return byBlock
}

function sceneIncludesCharacter(scene, characterName, aliases = []) {
  const names = normalizeAliases([characterName, ...aliases]).map((value) => value.toLowerCase())
  const chars = asArray(scene?.characters).map((value) => normalizeText(value).toLowerCase()).filter(Boolean)
  return names.length === 0 || chars.length === 0 || names.some((name) => chars.includes(name))
}

function collectCharacterSceneIds(characterName, scenes = [], aliases = []) {
  return scenes
    .filter((scene) => sceneIncludesCharacter(scene, characterName, aliases))
    .map((scene) => scene.id)
    .filter(Boolean)
}

function collectSceneIdsForBlocks(blockIds = [], sceneIndexByBlock = new Map(), characterName = '', aliases = []) {
  const sceneIds = []
  blockIds.forEach((blockId) => {
    const scenes = sceneIndexByBlock.get(blockId) || []
    scenes.forEach((scene) => {
      if (sceneIncludesCharacter(scene, characterName, aliases) && scene?.id) sceneIds.push(scene.id)
    })
  })
  return uniq(sceneIds)
}

function collectScenesForBlocks(blockIds = [], sceneIndexByBlock = new Map(), characterName = '', aliases = []) {
  const scenes = []
  blockIds.forEach((blockId) => {
    const matches = sceneIndexByBlock.get(blockId) || []
    matches.forEach((scene) => {
      if (sceneIncludesCharacter(scene, characterName, aliases)) scenes.push(scene)
    })
  })
  return uniq(scenes).map((idOrScene) => idOrScene)
}

function uniqueScenesById(scenes = []) {
  const seen = new Set()
  const result = []
  scenes.forEach((scene) => {
    const key = scene?.id || `${scene?.start_block_index}-${scene?.end_block_index}`
    if (!key || seen.has(key)) return
    seen.add(key)
    result.push(scene)
  })
  return result
}

function sceneSearchableText(scene = {}) {
  return [
    scene?.text,
    scene?.summary,
    scene?.visualPromptSeed,
    scene?.prompt,
  ].map((value) => normalizeText(value).toLowerCase()).filter(Boolean).join(' ')
}

function findScenesByTextSignals(scenes = [], {
  snippets = [],
  keywords = [],
  characterName = '',
  aliases = [],
} = {}) {
  const cleanedSnippets = asArray(snippets).map((value) => normalizeText(value).toLowerCase()).filter(Boolean)
  const cleanedKeywords = asArray(keywords).map((value) => normalizeText(value).toLowerCase()).filter(Boolean)
  return uniqueScenesById(
    scenes.filter((scene) => {
      if (!sceneIncludesCharacter(scene, characterName, aliases)) return false
      const searchable = sceneSearchableText(scene)
      if (!searchable) return false
      if (cleanedSnippets.some((snippet) => searchable.includes(snippet))) return true
      return cleanedKeywords.some((keyword) => searchable.includes(keyword))
    })
  )
}

function resolveActivationScenes({
  candidate = {},
  layer = null,
  sceneIndexByBlock = new Map(),
  scenes = [],
  characterName = '',
  aliases = [],
} = {}) {
  const transitionBlocks = asArray(candidate.transitionBlockIds)
  const carryBlocks = asArray(candidate.carryBlockIds)
  const layerKeywords = layer ? buildLayerKeyword(layer.description_en) : buildLayerKeyword(candidate.description_en || candidate.state_label || '')
  const snippetScenes = findScenesByTextSignals(scenes, {
    snippets: candidate.quoteSnippets,
    keywords: [],
    characterName,
    aliases,
  })
  const keywordScenes = findScenesByTextSignals(scenes, {
    snippets: [],
    keywords: layerKeywords,
    characterName,
    aliases,
  })

  let transitionScenes = uniqueScenesById(collectScenesForBlocks(transitionBlocks, sceneIndexByBlock, characterName, aliases))
  let carryScenes = uniqueScenesById(collectScenesForBlocks(carryBlocks, sceneIndexByBlock, characterName, aliases))

  if (transitionScenes.length === 0) transitionScenes = snippetScenes
  if (transitionScenes.length === 0 && keywordScenes.length > 0) transitionScenes = keywordScenes.slice(0, 1)

  if (carryScenes.length === 0) {
    const transitionIds = new Set(transitionScenes.map((scene) => scene?.id).filter(Boolean))
    carryScenes = keywordScenes.filter((scene) => !transitionIds.has(scene?.id))
  }

  return {
    transitionScenes: uniqueScenesById(transitionScenes),
    carryScenes: uniqueScenesById(carryScenes),
  }
}

function pickIntersection(valuesList) {
  const cleaned = valuesList.map((values) => uniq(values))
  if (cleaned.length === 0) return []
  let intersection = cleaned[0]
  for (let index = 1; index < cleaned.length; index += 1) {
    const set = new Set(cleaned[index])
    intersection = intersection.filter((value) => set.has(value))
  }
  return intersection
}

export function buildEvidenceSummary(evidence = {}, options = {}) {
  const compact = Boolean(options?.compact)
  const maxCandidates = Number.isInteger(options?.maxCandidates) ? options.maxCandidates : (compact ? 2 : 5)
  const includeBlockIds = options?.includeBlockIds ?? !compact
  const lines = []
  if (normalizeText(evidence.biometric_hint_en)) {
    lines.push(`- Immutable biometric hint: ${normalizeText(evidence.biometric_hint_en)}`)
  }
  const ownedIdentityBlockIds = collectOwnedIdentityBlockIds(evidence)
  if (includeBlockIds && ownedIdentityBlockIds.length > 0) {
    lines.push(`- Owned identity evidence blocks: ${ownedIdentityBlockIds.join(', ')}`)
  }
  const ambiguousIdentityBlockIds = collectAmbiguousIdentityBlockIds(evidence)
  if (includeBlockIds && ambiguousIdentityBlockIds.length > 0) {
    lines.push(`- Ambiguous identity evidence blocks (diagnostic only): ${ambiguousIdentityBlockIds.join(', ')}`)
  }
  const coreferenceHints = asArray(evidence?.coreferenceClusterHints).map((value) => normalizeText(value)).filter(Boolean)
  if (coreferenceHints.length > 0) {
    lines.push(`- Coreference cluster hints: ${coreferenceHints.slice(0, compact ? 3 : 6).join('; ')}`)
  }
  IDENTITY_SLOT_CONFIG.forEach(({ key, blockKey, label }) => {
    if (asArray(evidence?.[blockKey]).length > 0 && normalizeText(evidence?.[key])) {
      const blockSuffix = includeBlockIds ? ` | blocks=${asArray(evidence[blockKey]).join(', ')}` : ''
      lines.push(`- ${label}: ${normalizeText(evidence[key])}${blockSuffix}`)
    }
  })
  const distinctiveMarkers = normalizeDistinctiveMarkerEvidence(evidence)
  if (distinctiveMarkers.length > 0) {
    const blockSuffix = includeBlockIds ? ` | blocks=${asArray(evidence?.distinctiveMarkerEvidenceBlockIds).join(', ')}` : ''
    lines.push(`- Distinctive markers: ${distinctiveMarkers.join(', ')}${blockSuffix}`)
  }
  if (normalizeText(evidence.stable_hair_hint_en)) {
    lines.push(`- Stable hair anchor: ${normalizeText(evidence.stable_hair_hint_en)}`)
  }
  if (normalizeText(evidence.stable_silhouette_hint_en)) {
    lines.push(`- Stable silhouette anchor: ${normalizeText(evidence.stable_silhouette_hint_en)}`)
  }
  if (normalizeText(evidence.stable_footwear_hint_en)) {
    lines.push(`- Stable footwear anchor: ${normalizeText(evidence.stable_footwear_hint_en)}`)
  }

  asArray(evidence.recurringDefaultCandidates).slice(0, maxCandidates).forEach((candidate) => {
    const blockSuffix = includeBlockIds ? ` | blocks=${asArray(candidate.evidenceBlockIds).join(', ') || 'none'}` : ''
    lines.push(`- Recurring default candidate: ${normalizeText(candidate.description_en)}${blockSuffix}`)
  })
  asArray(evidence.removableLayerCandidates).slice(0, maxCandidates).forEach((candidate) => {
    const blockSuffix = includeBlockIds ? ` | blocks=${asArray(candidate.evidenceBlockIds).join(', ') || 'none'}` : ''
    lines.push(`- Removable layer candidate: ${normalizeText(candidate.description_en)}${blockSuffix}`)
  })
  asArray(evidence.activationStateCandidates).slice(0, maxCandidates).forEach((candidate) => {
    const transitionSuffix = includeBlockIds ? ` | transition=${asArray(candidate.transitionBlockIds).join(', ') || 'none'}` : ''
    const carrySuffix = includeBlockIds ? ` | carry=${asArray(candidate.carryBlockIds).join(', ') || 'none'}` : ''
    lines.push(`- Activation-ready state candidate: ${normalizeText(candidate.description_en)}${transitionSuffix}${carrySuffix}`)
  })

  return lines.join('\n')
}

function buildBaseFromEvidence(
  evidence = {},
  draft = {},
  prior = {},
  {
    recurringMainAuthorityState = null,
    priorStylingTrustState = null,
  } = {}
) {
  const safeDraft = isProjectionDerivedDraftRecord(draft) ? {} : draft
  const recurringSilhouetteFallback = pickRecurringSilhouetteFallback(evidence)
  const removableLayers = mergeRemovableLayers(evidence, draft, prior)
  const allowPriorStyleAsSeed = !priorStylingTrustState?.hasPrior || Boolean(priorStylingTrustState?.trusted)
  const rawPriorSources = (allowPriorStyleAsSeed ? [prior?.base_styling_core_en, prior?.styling_description_en, prior?.default_outfit_state_en] : [])
    .map((value) => normalizeText(stripTransientOuterwearClauses(value, removableLayers, evidence?.activationStateCandidates)))
    .filter(Boolean)
  const priorSources = (allowPriorStyleAsSeed ? [prior?.base_styling_core_en, prior?.styling_description_en, prior?.default_outfit_state_en] : [])
    .map((value) => sanitizeCharacterOwnedStylingText(stripTransientOuterwearClauses(value, removableLayers, evidence?.activationStateCandidates)))
    .filter(Boolean)
  const rawDraftSources = [safeDraft.base_styling_core_en, safeDraft.styling_description_en, safeDraft.default_outfit_state_en]
    .map((value) => normalizeText(stripTransientOuterwearClauses(value, removableLayers, evidence?.activationStateCandidates)))
    .filter(Boolean)
  const draftSources = [safeDraft.base_styling_core_en, safeDraft.styling_description_en, safeDraft.default_outfit_state_en]
    .map((value) => sanitizeCharacterOwnedStylingText(stripTransientOuterwearClauses(value, removableLayers, evidence?.activationStateCandidates)))
    .filter(Boolean)
  const hair = pickAnchorClause(
    [evidence.stable_hair_hint_en, ...priorSources, ...draftSources, ...rawPriorSources, ...rawDraftSources],
    HAIR_RE,
    { rejectDirectorial: true, rejectOuterwear: true }
  )
  const silhouette = pickAnchorClause(
    [evidence.stable_silhouette_hint_en, recurringSilhouetteFallback, ...priorSources, ...draftSources, ...rawPriorSources, ...rawDraftSources],
    SILHOUETTE_RE,
    { rejectDirectorial: true }
  )
  const footwear = pickAnchorClause(
    [evidence.stable_footwear_hint_en, ...priorSources, ...draftSources, ...rawPriorSources, ...rawDraftSources],
    FOOTWEAR_RE,
    { rejectDirectorial: true }
  )

  const seedBaseCandidates = uniq([
    allowPriorStyleAsSeed
      ? sanitizeCharacterOwnedStylingText(stripTransientOuterwearClauses(prior?.base_styling_core_en || prior?.styling_description_en, removableLayers, evidence?.activationStateCandidates))
      : '',
    sanitizeCharacterOwnedStylingText(stripTransientOuterwearClauses(safeDraft.base_styling_core_en || safeDraft.styling_description_en, removableLayers, evidence?.activationStateCandidates)),
  ]).filter(Boolean)
  const seedBase = seedBaseCandidates
    .sort((left, right) => baseCandidateScore(right, removableLayers) - baseCandidateScore(left, removableLayers))[0] || ''

  const segments = []
  if (hair && !containsNormalized(seedBase, hair)) segments.push(hair)
  if (silhouette && !containsNormalized(seedBase, silhouette)) segments.push(silhouette)
  if (footwear && !containsNormalized(seedBase, footwear)) segments.push(footwear)

  const enrichedSeed = [seedBase, ...segments].filter(Boolean).join('. ').trim()
  const rebuiltBase = [hair, silhouette, footwear].filter(Boolean).join('. ').trim()
  const candidateBase = baseCandidateScore(enrichedSeed, removableLayers) >= baseCandidateScore(rebuiltBase, removableLayers)
    ? enrichedSeed
    : rebuiltBase

  if (
    recurringMainAuthorityState?.usePriorStylingDefault
    && priorStylingTrustState?.trusted
    && normalizeText(priorStylingTrustState.base)
  ) {
    const priorPreferred = cleanSentenceArtifacts([
      normalizeText(priorStylingTrustState.base),
      hair && !containsNormalized(priorStylingTrustState.base, hair) ? hair : '',
      silhouette && !containsNormalized(priorStylingTrustState.base, silhouette) ? silhouette : '',
      footwear && !containsNormalized(priorStylingTrustState.base, footwear) ? footwear : '',
    ].filter(Boolean).join('. '))
    if (
      !hasUsefulBaseStylingLine(candidateBase)
      || stylingUtilityScore(priorPreferred, removableLayers) >= stylingUtilityScore(candidateBase, removableLayers)
    ) {
      return cleanSentenceArtifacts(priorPreferred || priorStylingTrustState.base)
    }
  }

  if (candidateBase && HAIR_RE.test(candidateBase) && SILHOUETTE_RE.test(candidateBase)) {
    return cleanSentenceArtifacts(candidateBase)
  }

  const rawFallbackSource = [safeDraft.base_styling_core_en, safeDraft.styling_description_en, safeDraft.default_outfit_state_en]
    .map((value) => normalizeText(value))
    .find(Boolean) || ''
  if (rawFallbackSource) {
    const fallbackHeadline = cleanSentenceArtifacts(buildConservativeATierStylingHeadline({
      character: {
        ...safeDraft,
        base_styling_core_en: rawFallbackSource,
        styling_description_en: rawFallbackSource,
      },
      candidate: rawFallbackSource,
      paletteFamily: extractPaletteFamily(rawFallbackSource),
      stylingFamily: extractStylingFamily(rawFallbackSource),
    }))
    if (hasUsefulBaseStylingLine(fallbackHeadline) && hasStylingMvcsHeadlineFloor(fallbackHeadline, 2)) {
      return fallbackHeadline
    }
  }

  return cleanSentenceArtifacts(seedBase || rebuiltBase)
}

function hasUsefulBaseStylingLine(value = '') {
  const text = normalizeText(value)
  if (!text) return false
  if (GENERIC_STYLING_SUBSTITUTE_RE.test(text) && !STABLE_OUTFIT_FAMILY_RE.test(text) && !OUTERWEAR_RE.test(text)) return false
  if (GENERIC_DRESS_STYLING_RE.test(text) && !COLOR_RE.test(text) && !OUTERWEAR_RE.test(text)) return false
  const hair = HAIR_RE.test(text)
  const silhouette = SILHOUETTE_RE.test(text)
  const footwear = FOOTWEAR_RE.test(text)
  const wordCount = text.split(/\s+/).filter(Boolean).length
  const distinctClauses = splitIntoClauses(text).map((clause) => normalizeText(clause).toLowerCase()).filter(Boolean)
  const outerwearOnly = OUTERWEAR_RE.test(text) && !silhouette
  if (outerwearOnly) return false
  if (distinctClauses.length > 0 && new Set(distinctClauses).size === 1 && hair && !silhouette && !footwear) return false
  return (hair && silhouette) || (hair && footwear) || (hair && wordCount >= 8) || (silhouette && wordCount >= 8)
}

function buildUserFacingSheetStylingState({
  baseStyling = '',
  defaultOutfit = '',
  removableLayers = [],
  evidence = {},
  prior = {},
  recurringMainAuthorityState = null,
  priorStylingTrustState = null,
} = {}) {
  const allowPriorStyleAsSeed = !priorStylingTrustState?.hasPrior || Boolean(priorStylingTrustState?.trusted)
  const safePrior = isProjectionDerivedDraftRecord(prior) ? {} : prior
  const priorBase = allowPriorStyleAsSeed ? stripDirectorialClauses(stripTransientOuterwearClauses(
    safePrior?.base_styling_core_en || safePrior?.styling_description_en,
    removableLayers,
    evidence?.activationStateCandidates
  )) : ''
  const priorDefault = allowPriorStyleAsSeed ? normalizeNullableText(safePrior?.default_outfit_state_en) : ''
  const cleanedPriorBase = sanitizeCharacterOwnedStylingText(priorBase)
  const cleanedPriorDefault = sanitizeCharacterOwnedStylingText(priorDefault)
  const cleanedBaseStyling = sanitizeCharacterOwnedStylingText(stripTransientOuterwearClauses(baseStyling, removableLayers, evidence?.activationStateCandidates))
  const cleanedDefaultOutfit = sanitizeCharacterOwnedStylingText(stripTransientOuterwearClauses(defaultOutfit, removableLayers, evidence?.activationStateCandidates))
  const groundedCandidateBaseStyling = sanitizePrimaryStylingHeadline(cleanedBaseStyling, removableLayers)
  const hair = pickAnchorClause(
    [evidence?.stable_hair_hint_en, cleanedBaseStyling, cleanedPriorBase, cleanedDefaultOutfit, cleanedPriorDefault],
    HAIR_RE,
    { rejectDirectorial: true, rejectOuterwear: true }
  )
  const silhouette = pickAnchorClause(
    [evidence?.stable_silhouette_hint_en, cleanedBaseStyling, cleanedDefaultOutfit, cleanedPriorBase, cleanedPriorDefault],
    SILHOUETTE_RE,
    { rejectDirectorial: true }
  )
  const footwear = pickAnchorClause(
    [evidence?.stable_footwear_hint_en, cleanedBaseStyling, cleanedDefaultOutfit, cleanedPriorBase, cleanedPriorDefault],
    FOOTWEAR_RE,
    { rejectDirectorial: true }
  )
  const rebuiltBase = cleanSentenceArtifacts([hair, silhouette, footwear].filter(Boolean).join('. ').trim())
  let preferredBase = pickBestStylingCandidate([
    cleanedBaseStyling,
    rebuiltBase,
    cleanedPriorBase,
    cleanedDefaultOutfit,
    cleanedPriorDefault,
  ], removableLayers)
  if (
    recurringMainAuthorityState?.usePriorStylingDefault
    && priorStylingTrustState?.trusted
    && normalizeText(priorStylingTrustState.base)
  ) {
    const trustedPriorBase = sanitizeCharacterOwnedStylingText(priorStylingTrustState.base)
    const priorDrivenBase = pickBestStylingCandidate([
      trustedPriorBase,
      cleanSentenceArtifacts([trustedPriorBase, rebuiltBase].filter(Boolean).join('. ')),
      preferredBase,
    ], removableLayers)
    if (
      !hasUsefulBaseStylingLine(preferredBase)
      || stylingUtilityScore(priorDrivenBase, removableLayers) >= stylingUtilityScore(preferredBase, removableLayers)
    ) {
      preferredBase = priorDrivenBase
    }
  }

  const defaultNote = cleanedDefaultOutfit
    && cleanedDefaultOutfit.toLowerCase() !== normalizeText(preferredBase).toLowerCase()
    ? `Common default outfit state: ${ensureSentence(cleanedDefaultOutfit)}`
    : ''
  const removableDescriptions = asArray(removableLayers)
    .map((layer) => cleanSentenceArtifacts(normalizeNullableText(layer?.description_en)))
    .filter(Boolean)
    .slice(0, 4)
  const removableNote = removableDescriptions.length > 0
    ? `Primary removable layer${removableDescriptions.length > 1 ? 's' : ''}: ${removableDescriptions.map((value) => cleanArticlePrefix(value)).join('; ')}.`
    : ''

  const baseSentence = ensureSentence(cleanSentenceArtifacts(preferredBase))
  const wardrobeNotes = [defaultNote, removableNote].filter(Boolean).join(' ').trim()
  const groundedStylingAnchors = sanitizePrimaryStylingHeadline(
    [evidence?.stable_hair_hint_en, evidence?.stable_silhouette_hint_en, evidence?.stable_footwear_hint_en]
      .filter(Boolean)
      .join('. '),
    removableLayers
  )
  const groundedBase = pickBestStylingCandidate([
    groundedStylingAnchors,
    groundedCandidateBaseStyling,
  ], removableLayers)
  const styleDefaultBase = (
    recurringMainAuthorityState?.usePriorStylingDefault
    && priorStylingTrustState?.trusted
    && normalizeText(priorStylingTrustState.base)
  )
    ? ensureSentence(sanitizeCharacterOwnedStylingText(priorStylingTrustState.base))
    : ''
  const unknown = buildMinimumUsefulUnknownNote({
    recurringMainAuthorityState,
    labels: [
      hair ? '' : 'stable hair anchor',
      silhouette ? '' : 'stable silhouette anchor',
      footwear ? '' : 'stable footwear anchor',
    ],
  })
  const summary = [
    groundedBase ? `Grounded: ${ensureSentence(groundedBase)}` : '',
    styleDefaultBase ? `Style-default: ${styleDefaultBase}` : '',
    unknown,
    wardrobeNotes,
  ].filter(Boolean).join(' ').trim()

  return {
    sheet_base_styling_en: baseSentence,
    sheet_grounded_styling_en: groundedBase ? ensureSentence(groundedBase) : '',
    sheet_style_default_styling_en: styleDefaultBase,
    sheet_unknown_styling_en: unknown,
    sheet_wardrobe_notes_en: wardrobeNotes,
    sheet_styling_summary_en: summary || [baseSentence, wardrobeNotes].filter(Boolean).join(' ').trim() || baseSentence,
    characterSheetVariantProjection: buildCharacterStylingProjectionState({
      sheet_base_styling_en: baseSentence,
      sheet_grounded_styling_en: groundedBase ? ensureSentence(groundedBase) : '',
      sheet_style_default_styling_en: styleDefaultBase,
      sheet_unknown_styling_en: unknown,
      sheet_wardrobe_notes_en: wardrobeNotes,
      sheet_styling_summary_en: summary || [baseSentence, wardrobeNotes].filter(Boolean).join(' ').trim() || baseSentence,
      removable_layers: removableDescriptions.map((value, index) => ({
        layer_id: `layer_${index}`,
        description_en: cleanArticlePrefix(value),
      })),
    }),
  }
}

function summarizeIdentityRules() {
  return {
    sameFaceGuard: 'preserve',
    siblingAwareDifferentiation: 'preserve',
    admissionAuthorityInvariant: 'preserve',
    twoRMode: 'enrichment_only',
    sceneLocationLeakageBlocked: true,
    lowEvidenceNonRegression: true,
  }
}

function buildFactBiometricSlots(slotStates = {}) {
  return Object.fromEntries(
    Object.entries(slotStates)
      .filter(([, state]) => state?.selectedSource === 'owned_evidence' && state?.value)
      .map(([key, state]) => [key, state.value])
  )
}

function buildDesignBiometricSlots(renderSlots = {}, factBiometricSlots = {}) {
  return Object.fromEntries(
    Object.entries(renderSlots)
      .filter(([key, value]) => normalizeText(Array.isArray(value) ? value.join(', ') : value) && !factBiometricSlots[key])
  )
}

function buildFactStylingAnchors(evidence = {}) {
  return {
    hair: normalizeText(evidence?.stable_hair_hint_en),
    silhouette: normalizeText(evidence?.stable_silhouette_hint_en),
    footwear: normalizeText(evidence?.stable_footwear_hint_en),
  }
}

function buildBiometricAuthorityCandidateMeta(slotStates = {}, { fellBackToScaffold = false } = {}) {
  const axisSourceBacked = (state) => ['owned_evidence', 'trusted_prior'].includes(state?.selectedSource)
  const sourceBackedAxes = {
    faceStructureAxis: axisSourceBacked(slotStates?.faceStructureHintEn),
    featurePlacementAxis: Boolean(
      axisSourceBacked(slotStates?.eyeConstructionHintEn)
      || axisSourceBacked(slotStates?.browHintEn)
      || axisSourceBacked(slotStates?.noseMouthHintEn)
    ),
    bodyProportionAxis: axisSourceBacked(slotStates?.bodyFrameHintEn),
  }
  const backedAxisCount = Object.values(sourceBackedAxes).filter(Boolean).length
  const hasAnyCoreValue = [
    slotStates?.faceStructureHintEn,
    slotStates?.eyeConstructionHintEn,
    slotStates?.browHintEn,
    slotStates?.noseMouthHintEn,
    slotStates?.bodyFrameHintEn,
  ].some((state) => normalizeText(Array.isArray(state?.value) ? state.value.join(', ') : state?.value))
  const derivedOnly = Boolean(hasAnyCoreValue && backedAxisCount === 0)
  return {
    sourceBacked: !derivedOnly,
    derivedOnly,
    fallbackKind: derivedOnly ? (fellBackToScaffold ? 'scaffold' : 'display_fallback') : 'none',
    sourceBackedAxes: backedAxisCount > 0 || derivedOnly ? sourceBackedAxes : null,
    provenanceState: derivedOnly ? 'derived_only' : 'source_backed',
    provenanceBlockedReason: derivedOnly ? 'draft_or_scaffold_without_source_backed_axes' : '',
    sourcePass: 'pass_1a_character_evidence',
    sourceKind: 'slot_derived_evidence',
    acceptedSlotDerived: false,
    projectionDerived: false,
    creativeDerived: false,
  }
}

function buildStylingAuthorityCandidateMeta(evidence = {}) {
  const hasInvariantStylingCue = (value = '') => /\b(a-line|signature|invariant|design note|core anchor|distinctive silhouette|silhouette family)\b/i.test(normalizeText(value))
  const hairAxis = Boolean(normalizeText(evidence?.stable_hair_hint_en))
    && (!Array.isArray(evidence?.stableHairEvidenceBlockIds) || evidence.stableHairEvidenceBlockIds.length > 0)
  const stableSilhouette = normalizeText(evidence?.stable_silhouette_hint_en)
  const silhouetteEvidenceBacked = Boolean(stableSilhouette)
    && (!Array.isArray(evidence?.stableSilhouetteEvidenceBlockIds) || evidence.stableSilhouetteEvidenceBlockIds.length > 0)
  const recurringDefaultPaletteAxis = asArray(evidence?.recurringDefaultCandidates).some((candidate) => {
    const description = normalizeText(candidate?.description_en || candidate?.detailText || candidate?.value)
    const candidateEvidenceBacked = asArray(candidate?.evidenceBlockIds).length > 0 || normalizeText(candidate?.ownerStatus).toLowerCase() === 'owned'
    return candidateEvidenceBacked && Boolean(extractPaletteFamily(description) || COLOR_RE.test(description))
  })
  const paletteOrInvariantAxis = (
    Boolean(normalizeText(evidence?.stable_palette_hint_en || evidence?.stablePaletteHintEn))
    && (
      !Array.isArray(evidence?.stablePaletteEvidenceBlockIds)
      || evidence.stablePaletteEvidenceBlockIds.length > 0
    )
  ) || (
    silhouetteEvidenceBacked
    && Boolean(extractPaletteFamily(stableSilhouette) || COLOR_RE.test(stableSilhouette) || hasInvariantStylingCue(stableSilhouette))
  ) || recurringDefaultPaletteAxis
  const sourceBackedAxes = {
    hairAxis,
    garmentOrSilhouetteAxis: silhouetteEvidenceBacked,
    paletteOrInvariantAxis,
  }
  if (!Object.values(sourceBackedAxes).some(Boolean)) return {}
  return {
    sourceBacked: true,
    derivedOnly: false,
    fallbackKind: 'none',
    sourceBackedAxes,
    provenanceState: 'source_backed',
    provenanceBlockedReason: '',
    sourcePass: 'pass_1a_character_evidence',
    sourceKind: 'slot_derived_evidence',
    acceptedSlotDerived: false,
    projectionDerived: false,
    creativeDerived: false,
  }
}

function pickPrimaryRoleLabel(character = {}) {
  const aliases = asArray(character?.roleAliases).map((alias) => normalizeText(alias)).filter(Boolean)
  return aliases[0] || normalizeText(character?.name)
}

function determineCharacterDetailTier(character = {}, recurringMainAuthorityState = null) {
  const sceneCount = Number(recurringMainAuthorityState?.sceneCount) || asArray(character?.characterSceneIds).length
  const roleText = [normalizeText(character?.name), ...asArray(character?.roleAliases)].join(' ').toLowerCase()
  if (recurringMainAuthorityState?.recurringMain) return 'A'
  if (sceneCount >= 3) return 'A'
  if (isAdultFamilyRoleText(roleText) || /\uB3D9\uC0DD/.test(roleText)) return 'A'
  if (/\b(sister|brother|mother|father|mom|dad|ella)\b|언니|누나|동생/.test(roleText)) return 'A'
  return 'B'
}

function cleanStylingDisplayText(value = '') {
  return cleanSentenceArtifacts(
    normalizeNullableText(value)
      .replace(/^\s*(she|he|they)\s+(has|wears|is wearing)\s+/i, '')
      .replace(/\b(she|he|they)\s+(has|wears|is wearing)\s+/gi, '')
      .replace(/\bHair treated as\b/gi, 'Hair treated as')
  )
}

function dedupeDisplayClauses(value = '') {
  const clauses = splitIntoClauses(cleanStylingDisplayText(value)).map((clause) => cleanSentenceArtifacts(clause)).filter(Boolean)
  const deduped = []
  clauses.forEach((clause) => {
    const normalizedClause = normalizeText(clause).toLowerCase()
    if (!normalizedClause) return
    if (deduped.some((existing) => normalizeText(existing).toLowerCase() === normalizedClause)) return
    deduped.push(clause)
  })
  return deduped.join('. ').trim()
}

function stylingFamilyDisplayLabel(family = '') {
  switch (family) {
    case 'dress_silhouette_family':
      return 'a stable dress silhouette'
    case 'tailored_outerwear_family':
      return 'a stable coat-layered silhouette'
    case 'soft_knit_family':
      return 'a stable knit-layered silhouette'
    case 'tailored_separates_family':
      return 'a stable tailored silhouette'
    case 'relaxed_family':
      return 'a stable relaxed silhouette'
    default:
      return ''
  }
}

function hairMassDisplayLabel(hairMassShape = '') {
  switch (hairMassShape) {
    case 'contained_bun':
      return 'hair gathered into a contained bun'
    case 'braided_mass':
      return 'hair gathered into a braid'
    case 'pulled_back_tail':
      return 'hair pulled back into a tail'
    case 'short_bob_mass':
      return 'short bobbed hair'
    case 'shoulder_length_mass':
      return 'medium-length hair kept in a cohesive shoulder-length shape'
    case 'long_fall_mass':
      return 'long hair falling as a cohesive mass'
    case 'textured_wave_mass':
      return 'wavy hair held in a cohesive mass'
    default:
      return ''
  }
}

function paletteFamilyDisplayLabel(paletteFamily = '') {
  switch (paletteFamily) {
    case 'blue_family':
      return 'a blue-family palette'
    case 'cream_neutral':
      return 'a cream-neutral palette'
    case 'warm_pink':
      return 'a warm pink palette'
    case 'green_family':
      return 'a green-family palette'
    case 'earth_brown':
      return 'an earth-brown palette'
    case 'dark_neutral':
      return 'a dark neutral palette'
    case 'soft_warm':
      return 'a soft warm palette'
    default:
      return ''
  }
}

function inferSparseATierStylingFloor({
  character = {},
  paletteFamily = '',
  stylingFamily = '',
} = {}) {
  const inferredStylingFamily = stylingFamily || ''
  const inferredPaletteFamily = paletteFamily || ''
  const inferredHair = extractHairMassShape(extractStylingSourceText(character))
    || ''
  const familyFallback = inferredStylingFamily || (inferredHair ? 'dress_silhouette_family' : '')
  const parts = [
    hairMassDisplayLabel(inferredHair),
    stylingFamilyDisplayLabel(familyFallback),
    paletteFamilyDisplayLabel(inferredPaletteFamily),
  ].filter(Boolean)
  return parts.join(', ')
}

function buildConservativeATierStylingHeadline({
  character = {},
  candidate = '',
  paletteFamily = '',
  stylingFamily = '',
} = {}) {
  const removableLayers = asArray(character?.removable_layers)
  const sourceText = [
    candidate,
    sanitizePrimaryStylingHeadline(extractBaseAppearanceStylingSourceText(character), removableLayers),
  ].filter(Boolean).join(' ')
  const candidateText = dedupeDisplayClauses(sanitizeCharacterOwnedStylingText(candidate) || candidate)
  const candidateProjection = buildTypedStylingClauseProjection(candidateText, {
    removableLayers,
    allowRemovableLayer: false,
  })
  const normalizedCandidateCore = dedupeDisplayClauses(candidateProjection?.headline || candidateText)
  const sourceHair = extractHairMassShape(sourceText)
  const sourceStylingFamily = stylingFamily || extractStylingFamily(sourceText)
  const sourcePaletteFamily = paletteFamily || extractPaletteFamily(sourceText)
  const hasFrameCue = normalizedCandidateCore
    && (SILHOUETTE_RE.test(normalizedCandidateCore) || extractStylingFamily(normalizedCandidateCore))
  const useConservativeSparseDefaults = Boolean(hasFrameCue && !sourceHair && !sourcePaletteFamily)
  const shouldAddFamilyFallback = hasFrameCue || Boolean(sourceHair && !sourceStylingFamily)
  const fallbackHairLabel = !sourceHair && (hasFrameCue || useConservativeSparseDefaults)
    ? 'hair kept in a cohesive shape'
    : ''
  const hairLabel = hairMassDisplayLabel(sourceHair || '') || fallbackHairLabel
  const candidateAlreadyAnchorsHair = hasHairCue(normalizedCandidateCore)
  const middleCandidate = candidateAlreadyAnchorsHair
    ? normalizedCandidateCore
    : dedupeDisplayClauses([hairLabel, normalizedCandidateCore].filter(Boolean).join('. '))
  const familyLabel = stylingFamilyDisplayLabel(sourceStylingFamily || (shouldAddFamilyFallback || useConservativeSparseDefaults ? 'dress_silhouette_family' : ''))
  const paletteLabel = paletteFamilyDisplayLabel(sourcePaletteFamily || '')
  const parts = [
    candidateAlreadyAnchorsHair ? '' : hairLabel,
    hasFrameCue ? middleCandidate : familyLabel,
    paletteLabel,
  ].filter(Boolean)
  return dedupeDisplayClauses(parts.join(', '))
}

function faceStructureDisplayLabel(family = '', biometricSlots = {}) {
  const fallback = normalizeText(biometricSlots?.faceStructureHintEn)
  switch (family) {
    case 'long_oval':
      return 'a longer oval facial structure'
    case 'rounded_soft':
      return 'a rounded, softer facial structure'
    case 'narrow_tapered':
      return 'a narrow, tapered facial structure'
    case 'angular_defined':
      return 'a more angular facial structure'
    case 'broad_cheek':
      return 'a broad-cheeked facial structure'
    case 'heart_shaped':
      return 'a heart-shaped facial structure'
    default:
      return fallback ? cleanSentenceArtifacts(fallback) : ''
  }
}

function faceStructureFamilyOrFallback(biometricSlots = {}) {
  return semanticBiometricFamily('faceStructureHintEn', biometricSlots?.faceStructureHintEn)
    || normalizeText(biometricSlots?.faceStructureHintEn)
}

function faceAxisDisplayLabel(key = '', value = '') {
  const normalized = normalizeText(value)
  if (!normalized) return ''
  return normalized
}

function relativeScaleDisplayLabel(value = '', maturity = '', bodyFrame = '') {
  const parts = [normalizeText(value), normalizeText(maturity), normalizeText(bodyFrame)].filter(Boolean)
  return cleanSentenceArtifacts(parts.join(', '))
}

function restExpressionDisplayLabel(value = '') {
  return cleanSentenceArtifacts(normalizeText(value))
}

function buildPreferredStylingBase({
  character = {},
  prior = {},
  detailTier = 'B',
  stylingFamily = '',
  paletteFamily = '',
} = {}) {
  const styleText = extractBaseAppearanceStylingSourceText(character)
  const rawStyleText = normalizeText(
    character?.base_styling_core_en
    || character?.styling_description_en
    || character?.sheet_base_styling_en
    || ''
  )
  const cleanedCandidate = dedupeDisplayClauses(
    sanitizeCharacterOwnedStylingText(styleText)
    || styleText
  )
  const enrichSparseATierCandidate = (candidate = '') => {
    if (detailTier !== 'A') return candidate
    if (hasStylingMvcsHeadlineFloor(candidate, 2)) return candidate
    const sourceCharacter = {
      ...character,
      base_styling_core_en: candidate || character?.base_styling_core_en,
      styling_description_en: character?.styling_description_en,
      sheet_base_styling_en: character?.sheet_base_styling_en,
      sheet_styling_summary_en: character?.sheet_styling_summary_en,
    }
    const inferredFloor = buildConservativeATierStylingHeadline({
      character: sourceCharacter,
      candidate,
      paletteFamily: paletteFamily || extractPaletteFamily(candidate),
      stylingFamily: stylingFamily || extractStylingFamily(candidate),
    })
    const enriched = dedupeDisplayClauses(inferredFloor || candidate)
    return hasStylingMvcsHeadlineFloor(enriched, 2) ? enriched : candidate
  }
  if (
    cleanedCandidate
    && !/^Unknown:/i.test(cleanedCandidate)
    && !GENERIC_STYLING_SUBSTITUTE_RE.test(cleanedCandidate)
    && hasUsefulBaseStylingLine(cleanedCandidate)
  ) {
    return ensureSentence(enrichSparseATierCandidate(cleanedCandidate))
  }

  const priorCandidate = dedupeDisplayClauses(
    sanitizeCharacterOwnedStylingText(
      prior?.sheet_base_styling_en
      || prior?.base_styling_core_en
      || prior?.styling_description_en
      || ''
    )
  )
  if (priorCandidate) return ensureSentence(enrichSparseATierCandidate(priorCandidate))

  if (detailTier === 'A') {
    const hairMass = hairMassDisplayLabel(extractHairMassShape(rawStyleText || styleText))
    const familyLabel = stylingFamilyDisplayLabel(stylingFamily)
    const paletteLabel = paletteFamilyDisplayLabel(paletteFamily)
    const assembled = [hairMass, familyLabel, paletteLabel].filter(Boolean).join(', ')
    if (hasStylingMvcsHeadlineFloor(assembled, 2)) return ensureSentence(dedupeDisplayClauses(assembled))
    const inferredFloor = buildConservativeATierStylingHeadline({ character, candidate: assembled || rawStyleText || styleText, paletteFamily, stylingFamily })
    if (inferredFloor) return ensureSentence(dedupeDisplayClauses(inferredFloor))
  }
  return ''
}

function buildPreferredBiometricSummary({
  character = {},
  biometricSlots = {},
  detailTier = 'B',
  paletteFamily = '',
  stylingFamily = '',
  relativeScale = '',
  restExpressionBaseline = '',
} = {}) {
  const existing = sanitizeApprovedSheetText(character?.sheet_biometric_description_en || character?.biometric_description_en || '')
  const safeExisting = hasBiometricHeadlineStatePhrase(existing) ? '' : existing
  const faceStructureFamily = semanticBiometricFamily('faceStructureHintEn', biometricSlots?.faceStructureHintEn)
  const faceStructure = faceStructureDisplayLabel(faceStructureFamily, biometricSlots)
  const faceAxes = [
    faceAxisDisplayLabel('eyeConstructionHintEn', biometricSlots?.eyeConstructionHintEn),
    faceAxisDisplayLabel('browHintEn', biometricSlots?.browHintEn),
    faceAxisDisplayLabel('noseMouthHintEn', biometricSlots?.noseMouthHintEn),
  ].filter(Boolean).slice(0, 2)
  const bodyFrame = normalizeText(biometricSlots?.bodyFrameHintEn)
  const ageBand = normalizeText(biometricSlots?.ageBandHintEn)
  const silhouetteBody = [
    bodyFrame,
    stylingFamilyDisplayLabel(stylingFamily),
  ].filter(Boolean).join(', ')
  const scaleMaturity = bodyFrame
    ? relativeScaleDisplayLabel('', ageBand, '')
    : relativeScaleDisplayLabel(relativeScale, ageBand, '')
  const palette = paletteFamilyDisplayLabel(paletteFamily)
  const rest = restExpressionDisplayLabel(restExpressionBaseline)

  const built = sanitizeApprovedSheetText([
    [faceStructure, ...faceAxes].filter(Boolean).join(', '),
    scaleMaturity,
    silhouetteBody,
    palette,
    rest,
  ].filter(Boolean).join('. '))

  if (detailTier === 'A' && built) return ensureSentence(dedupeDisplayClauses(built))
  return ensureSentence(safeExisting || built)
}

function buildMvcsState({
  detailTier = 'B',
  biometricSlots = {},
  stylingText = '',
  paletteFamily = '',
  stylingFamily = '',
  relativeScale = '',
  restExpressionBaseline = '',
} = {}) {
  const faceAxes = [
    normalizeText(biometricSlots?.faceStructureHintEn),
    normalizeText(biometricSlots?.eyeConstructionHintEn),
    normalizeText(biometricSlots?.browHintEn),
    normalizeText(biometricSlots?.noseMouthHintEn),
  ].filter(Boolean)
  const silhouetteFamily = extractSilhouetteFamily(stylingText)
  const bodyFrame = normalizeText(biometricSlots?.bodyFrameHintEn)
  const maturity = normalizeText(biometricSlots?.ageBandHintEn)
  const floor = {
    silhouetteBodyFrame: Boolean(silhouetteFamily || bodyFrame),
    relativeScaleMaturity: Boolean(relativeScale || maturity),
    faceStructureAxes: faceAxes.length >= 2 && Boolean(faceAxes[0]),
    stylingFamily: Boolean(stylingFamily),
    paletteFamily: Boolean(paletteFamily),
    restExpressionBaseline: Boolean(restExpressionBaseline),
  }
  const missing = Object.entries(floor)
    .filter(([, present]) => !present)
    .map(([key]) => key)
  const meetsFloor = detailTier === 'A'
    ? missing.length === 0
    : [floor.silhouetteBodyFrame, floor.faceStructureAxes, floor.stylingFamily].filter(Boolean).length >= 2
  return {
    detailTier,
    faceAxisCount: faceAxes.length,
    required: floor,
    missing,
    meetsFloor,
  }
}

function buildCharacterSheetPrincipleState({
  character = {},
  evidence = {},
  prior = {},
  priorIdentityTrustState = null,
  priorStylingTrustState = null,
  recurringMainAuthorityState = null,
} = {}) {
  const detailTier = determineCharacterDetailTier(character, recurringMainAuthorityState)
  const biometricSlots = extractBiometricSlots(character?.sheet_biometric_description_en || character?.biometric_description_en)
  const principleBiometricSlots = suppressUngroundedMaturitySignals(biometricSlots, evidence, character)
  const stylingText = extractBaseAppearanceStylingSourceText(character)
  const factBiometricSlots = buildFactBiometricSlots(character?.biometricSlotStates || {})
  const designBiometricSlots = buildDesignBiometricSlots(principleBiometricSlots, factBiometricSlots)
  const factStylingAnchors = buildFactStylingAnchors(evidence)
  const safePrior = isProjectionDerivedDraftRecord(prior) ? {} : prior
  const paletteFamily = extractPaletteFamily(stylingText)
    || extractPaletteFamily(safePrior?.sheet_base_styling_en || safePrior?.base_styling_core_en || '')
  const stylingFamily = extractStylingFamily(stylingText)
    || extractStylingFamily(safePrior?.sheet_base_styling_en || safePrior?.base_styling_core_en || '')
  const relativeScale = extractRelativeScaleFromSlots(principleBiometricSlots, character?.roleAliases, character?.name)
  const restExpressionBaseline = inferRestExpressionBaseline({
    character,
    prior: safePrior,
    recurringMainAuthorityState,
  })
  const mvcsState = buildMvcsState({
    detailTier,
    biometricSlots: principleBiometricSlots,
    stylingText,
    paletteFamily,
    stylingFamily,
    relativeScale,
    restExpressionBaseline,
  })
  const lockProfile = {
    role: pickPrimaryRoleLabel(character),
    silhouetteBodyFrame: {
      silhouetteFamily: extractSilhouetteFamily(stylingText),
      bodyFrame: normalizeText(principleBiometricSlots?.bodyFrameHintEn),
    },
    relativeScale,
    coreFeatureRatios: {
      faceStructure: faceStructureFamilyOrFallback(principleBiometricSlots),
      featureOverlapSlots: extractFeatureOverlapSlots(principleBiometricSlots),
    },
    paletteFamily,
    stylingFamily,
    identityRules: summarizeIdentityRules(),
    restExpressionBaseline,
    postureBaseline: normalizeText(restExpressionBaseline),
  }
  const flexProfile = {
    minorFaceTuning: {
      skinToneHintEn: normalizeText(principleBiometricSlots?.skinToneHintEn),
      distinctiveMarkers: asArray(principleBiometricSlots?.distinctiveMarkers),
    },
    minorOutfitDetails: asArray(character?.removable_layers).map((layer) => normalizeText(layer?.description_en)).filter(Boolean).slice(0, 3),
    accessories: [],
    episodicVariation: asArray(character?.generated_variants).map((variant) => normalizeText(variant?.variant_name || variant?.description_en)).filter(Boolean).slice(0, 3),
  }
  const factLayer = {
    source: 'script_grounded_fact',
    biometricSlots: factBiometricSlots,
    stylingAnchors: factStylingAnchors,
  }
  const designLayer = {
    source: 'art_direction_inference',
    biometricSlots: designBiometricSlots,
    stylingFamily,
    paletteFamily,
    restExpressionBaseline,
    carriesTrustedPriorIdentity: Boolean(priorIdentityTrustState?.trusted && recurringMainAuthorityState?.usePriorIdentityDefault),
    carriesTrustedPriorStyling: Boolean(priorStylingTrustState?.trusted && recurringMainAuthorityState?.usePriorStylingDefault),
  }
  const preferredStylingBase = buildPreferredStylingBase({
    character,
    prior: safePrior,
    detailTier,
    stylingFamily,
    paletteFamily,
  })
  const preferredBiometricSummary = buildPreferredBiometricSummary({
    character,
    biometricSlots: principleBiometricSlots,
    detailTier,
    paletteFamily,
    stylingFamily,
    relativeScale,
    restExpressionBaseline,
  })
  const preferredBiometricQuality = evaluateBiometricAuthorityQuality(preferredBiometricSummary)
  const preferredStylingQuality = evaluateStylingAuthorityQuality(preferredStylingBase)
  const gatedPreferredBiometricSummary = preferredBiometricQuality.accepted ? preferredBiometricSummary : ''
  const gatedPreferredStylingBase = preferredStylingQuality.accepted ? preferredStylingBase : ''
  const supplementalStylingSummary = sanitizeApprovedSheetText([
    character?.sheet_grounded_styling_en,
    character?.sheet_style_default_styling_en,
    character?.sheet_unknown_styling_en,
    character?.sheet_wardrobe_notes_en,
  ].filter(Boolean).join(' '))
  const preferredStylingSummary = dedupeDisplayClauses(supplementalStylingSummary)
  const gatedPreferredStylingSummary = evaluateStylingAuthorityQuality(preferredStylingSummary).accepted
    ? preferredStylingSummary
    : ''
  return {
    detailTier,
    mvcsState,
    lockProfile,
    flexProfile,
    factLayer,
    designLayer,
    restExpressionBaseline,
    castContrastProfile: {
      minimumDistinctAxes: detailTier === 'A' ? NON_FAMILY_CAST_DIFFERENTIATION_MIN_AXES : CAST_DIFFERENTIATION_MIN_AXES,
      axes: extractCastDifferentiationProfile(character),
    },
    referenceInfluencePolicy: {
      mode: 'strong_constraint_not_copy_source',
      allowed: ['family_resemblance', 'palette_family', 'hair_mass_shape', 'outfit_family'],
      forbidden: ['exact_face_copy', 'principal_cast_collapse'],
      precedence: ['cast_contrast', 'lock_profile', 'fact_layer', 'design_layer_reference_influence'],
    },
    residualIssues: {
      proseCompositionCarryOver: hasCarryOverProseIssue(character?.sheet_biometric_description_en || character?.biometric_description_en),
    },
    userFacing: {
      preferredBiometricSummary: gatedPreferredBiometricSummary,
      preferredStylingBase: gatedPreferredStylingBase,
      preferredStylingSummary: gatedPreferredStylingSummary,
    },
  }
}

function applyPrincipleStateLayer(characters = [], evidenceMap = new Map(), existingCharacterPriors = [], scenes = []) {
  const normalizeLegacyAuthoritySourceForV2 = (value = '') => normalizeAuthoritySourceV2(value)
  const isStrictAuthorIntentSource = (value = '') => normalizeText(value).toLowerCase() === 'author_intent'
  const chooseBestBiometricCandidate = (values = []) => {
    return values
      .map((value) => sanitizeApprovedSheetText(value))
      .filter(Boolean)
      .sort((left, right) => {
        const leftQuality = evaluateBiometricAuthorityQuality(left)
        const rightQuality = evaluateBiometricAuthorityQuality(right)
        const leftSlots = extractBiometricSlots(left)
        const rightSlots = extractBiometricSlots(right)
        const leftCoverage = countCoveredBiometricSlots(leftSlots)
        const rightCoverage = countCoveredBiometricSlots(rightSlots)
        const leftBrow = normalizeText(leftSlots?.browHintEn) ? 1 : 0
        const rightBrow = normalizeText(rightSlots?.browHintEn) ? 1 : 0
        const leftScore = (leftQuality?.score || 0) + leftCoverage + leftBrow
        const rightScore = (rightQuality?.score || 0) + rightCoverage + rightBrow
        const scoreDiff = rightScore - leftScore
        if (scoreDiff !== 0) return scoreDiff
        return right.length - left.length
      })[0] || ''
  }
  const chooseBestStylingCandidate = (values = [], removableLayers = []) => {
    const normalized = values
      .map((value) => sanitizePrimaryStylingHeadline(value, removableLayers))
      .filter(Boolean)
    return pickBestStylingCandidate(normalized, removableLayers) || normalized[0] || ''
  }
  const withPrinciples = characters.map((character) => {
    const evidence = evidenceMap.get(normalizeName(character?.name)) || {}
    const prior = resolvePriorCharacter(existingCharacterPriors, character?.name, buildCharacterAliases(character?.name, evidence, character), scenes, evidence) || {}
    const priorIdentityTrustState = buildPriorIdentityTrustState({
      prior,
      existingCharacterPriors,
      characterName: character?.name,
    })
    const priorStylingTrustState = buildPriorStylingTrustState(prior)
    const principleState = buildCharacterSheetPrincipleState({
      character,
      evidence,
      prior,
      priorIdentityTrustState,
      priorStylingTrustState,
      recurringMainAuthorityState: character?.recurringMainAuthorityState,
    })
    const removableLayers = asArray(character?.removable_layers)
    const preferredBase = sanitizePrimaryStylingHeadline(principleState.userFacing.preferredStylingBase, removableLayers)
    const currentBase = sanitizePrimaryStylingHeadline(character?.base_styling_core_en || character?.styling_description_en, removableLayers)
    const currentSheetBase = sanitizePrimaryStylingHeadline(character?.sheet_base_styling_en, removableLayers)
    const preferredBaseReady = hasUsefulBaseStylingLine(preferredBase) && hasStylingMvcsHeadlineFloor(preferredBase, 2)
    const currentBaseReady = hasUsefulBaseStylingLine(currentBase) && hasStylingMvcsHeadlineFloor(currentBase, 2)
    const currentSheetBaseReady = hasUsefulBaseStylingLine(currentSheetBase) && hasStylingMvcsHeadlineFloor(currentSheetBase, 2)
    const conservativeBase = (!currentBaseReady && !currentSheetBaseReady)
      ? sanitizePrimaryStylingHeadline(buildConservativeATierStylingHeadline({
        character,
        candidate: currentBase || currentSheetBase || preferredBase,
        paletteFamily: extractPaletteFamily(currentBase || currentSheetBase),
        stylingFamily: extractStylingFamily(currentBase || currentSheetBase),
      }), removableLayers)
      : ''
    const selectedBase = preferredBaseReady
      ? preferredBase
      : (currentBaseReady
      ? currentBase
      : (currentSheetBaseReady
        ? currentSheetBase
        : (conservativeBase || preferredBase || pickBestStylingCandidate([currentBase, currentSheetBase], removableLayers))))
    const currentBiometricProjection = (
      character?.characterSheetBiometricProjection && typeof character.characterSheetBiometricProjection === 'object'
    ) ? character.characterSheetBiometricProjection : {}
    const currentStylingProjection = (
      character?.characterSheetVariantProjection && typeof character.characterSheetVariantProjection === 'object'
    ) ? character.characterSheetVariantProjection : {}
    const priorBiometricProjection = (
      prior?.characterSheetBiometricProjection && typeof prior.characterSheetBiometricProjection === 'object'
    ) ? prior.characterSheetBiometricProjection : {}
    const priorStylingProjection = (
      prior?.characterSheetVariantProjection && typeof prior.characterSheetVariantProjection === 'object'
    ) ? prior.characterSheetVariantProjection : {}
    const reviewLifecycle = (
      normalizeText(principleState?.detailTier).toUpperCase() === 'A'
      || Boolean(character?.recurringMainAuthorityState?.recurringMain)
    ) ? 'needs_review' : 'draft'
    const currentBiometricProjectionSource = normalizeLegacyAuthoritySourceForV2(currentBiometricProjection?.selectedSource)
    const currentStylingProjectionSource = normalizeLegacyAuthoritySourceForV2(currentStylingProjection?.selectedSource)
    const currentBiometricProjectionValue = sanitizeApprovedSheetText(
      currentBiometricProjection?.selectedValue || currentBiometricProjection?.userFacingDetailView || ''
    )
    const currentStylingProjectionValue = sanitizePrimaryStylingHeadline(
      currentStylingProjection?.selectedValue || currentStylingProjection?.userFacingDetailView || '',
      removableLayers
    )
    const scaffoldBiometricCandidate = sanitizeApprovedSheetText(character?.biometricScaffold || '')
    const detectedBiometricRawCandidate = chooseBestBiometricCandidate([
      scaffoldBiometricCandidate,
      character?.biometric_description_en || '',
    ])
    const detectedBiometricCandidate = scaffoldBiometricCandidate || (
      /\b(brows?|eyebrows?)\b/i.test(scaffoldBiometricCandidate)
      && !/\b(brows?|eyebrows?)\b/i.test(detectedBiometricRawCandidate)
    )
      ? scaffoldBiometricCandidate
      : detectedBiometricRawCandidate
    const biometricAuthorityCandidateMeta = (
      character?.biometricAuthorityCandidateMeta && typeof character.biometricAuthorityCandidateMeta === 'object'
        ? character.biometricAuthorityCandidateMeta
        : buildBiometricAuthorityCandidateMeta(character?.biometricSlotStates, {
          fellBackToScaffold: Boolean(character?.biometricProseFallbackUsed || detectedBiometricCandidate === scaffoldBiometricCandidate),
        })
    )
    const detectedStylingCandidate = chooseBestStylingCandidate([
      [evidence?.stable_hair_hint_en, evidence?.stable_silhouette_hint_en].filter(Boolean).join(', '),
      character?.base_styling_core_en || '',
      character?.styling_description_en || '',
      currentBase,
      currentSheetBase,
    ], removableLayers)
    const stylingAuthorityCandidateMeta = (
      character?.stylingAuthorityCandidateMeta && typeof character.stylingAuthorityCandidateMeta === 'object'
        ? character.stylingAuthorityCandidateMeta
        : buildStylingAuthorityCandidateMeta(evidence)
    )
    const trustedPriorBiometricCandidate = chooseBestBiometricCandidate([
      (normalizeLegacyAuthoritySourceForV2(priorBiometricProjection?.selectedSource) === 'trusted_prior')
        ? (priorBiometricProjection?.selectedValue || priorBiometricProjection?.userFacingDetailView || '')
        : '',
      prior?.biometric_description_en || '',
      prior?.sheet_biometric_description_en || '',
    ])
    const trustedPriorStylingCandidate = chooseBestStylingCandidate([
      (normalizeLegacyAuthoritySourceForV2(priorStylingProjection?.selectedSource) === 'trusted_prior')
        ? (priorStylingProjection?.selectedValue || priorStylingProjection?.userFacingDetailView || '')
        : '',
      prior?.base_styling_core_en || '',
      prior?.sheet_base_styling_en || '',
      prior?.styling_description_en || '',
    ], removableLayers)
    const projectedBiometricCandidate = sanitizeApprovedSheetText(principleState?.userFacing?.preferredBiometricSummary || '')
    const projectedStylingCandidate = sanitizePrimaryStylingHeadline(
      selectedBase || principleState?.userFacing?.preferredStylingBase || '',
      removableLayers
    )
    const hasManualBiometricProvenance = hasUserProvenancedManualOverride(character, 'biometric')
    const hasManualStylingProvenance = hasUserProvenancedManualOverride(character, 'styling')
    const authorityCandidates = {
      biometric: [
        {
          selectedSource: 'manual_override',
          selectedValue: currentBiometricProjectionSource === 'manual_override' && hasManualBiometricProvenance
            ? currentBiometricProjectionValue
            : '',
        },
        {
          selectedSource: 'author_intent',
          selectedValue: isStrictAuthorIntentSource(currentBiometricProjection?.authorIntent?.source)
            ? sanitizeApprovedSheetText(currentBiometricProjection?.authorIntent?.biometricSummary || '')
            : '',
        },
        {
          selectedSource: 'detected_state',
          selectedValue: detectedBiometricCandidate,
          ...biometricAuthorityCandidateMeta,
        },
        {
          selectedSource: 'trusted_prior',
          selectedValue: trustedPriorBiometricCandidate,
          priorProjection: priorBiometricProjection,
        },
        {
          selectedSource: 'projected',
          selectedValue: projectedBiometricCandidate,
          lifecycle: reviewLifecycle,
        },
        {
          selectedSource: 'legacy_derived',
          selectedValue: (
            currentBiometricProjectionSource === 'projected'
            || currentBiometricProjectionSource === 'legacy_derived'
          )
            ? currentBiometricProjectionValue
            : sanitizeApprovedSheetText(character?.sheet_biometric_description_en || ''),
          lifecycle: reviewLifecycle,
        },
      ],
      styling: [
        {
          selectedSource: 'manual_override',
          selectedValue: currentStylingProjectionSource === 'manual_override' && hasManualStylingProvenance
            ? currentStylingProjectionValue
            : '',
        },
        {
          selectedSource: 'author_intent',
          selectedValue: isStrictAuthorIntentSource(currentStylingProjection?.authorIntent?.source)
            ? sanitizePrimaryStylingHeadline(currentStylingProjection?.authorIntent?.baseAppearanceHeadline || '', removableLayers)
            : '',
        },
        {
          selectedSource: 'detected_state',
          selectedValue: detectedStylingCandidate,
          ...stylingAuthorityCandidateMeta,
        },
        {
          selectedSource: 'trusted_prior',
          selectedValue: trustedPriorStylingCandidate,
          priorProjection: priorStylingProjection,
        },
        {
          selectedSource: 'projected',
          selectedValue: projectedStylingCandidate,
          lifecycle: reviewLifecycle,
        },
        {
          selectedSource: 'legacy_derived',
          selectedValue: (
            currentStylingProjectionSource === 'projected'
            || currentStylingProjectionSource === 'legacy_derived'
          )
            ? currentStylingProjectionValue
            : sanitizePrimaryStylingHeadline(character?.sheet_base_styling_en || '', removableLayers),
          lifecycle: reviewLifecycle,
        },
      ],
    }
    const authoritySeed = {
      ...character,
      sheet_biometric_summary_en: '',
      sheet_identity_summary_en: '',
      biometric_description_en: sanitizeApprovedSheetText(character?.biometric_description_en || ''),
      base_styling_core_en: sanitizePrimaryStylingHeadline(character?.base_styling_core_en || character?.styling_description_en || '', removableLayers),
      styling_description_en: '',
      sheet_base_styling_en: '',
      sheet_styling_summary_en: '',
      characterSheetPrincipleState: principleState,
      characterSheetBiometricProjection: currentBiometricProjection,
      characterSheetVariantProjection: currentStylingProjection,
      biometricAuthorityCandidateMeta,
      stylingAuthorityCandidateMeta,
    }
    const materialized = materializeAuthority(authoritySeed, {
      detailTier: principleState?.detailTier || '',
      recurringMain: Boolean(character?.recurringMainAuthorityState?.recurringMain),
      authorityCandidates,
    })
    return {
      ...authoritySeed,
      ...materialized.legacyFields,
      characterSheetBiometricProjection: toBiometricProjection(materialized.biometricDecision, materialized),
      characterSheetVariantProjection: toStylingProjection(
        materialized.stylingDecision,
        materialized,
        character,
        character?.characterSheetVariantProjection
      ),
      characterSheetAuthorityV2: {
        diagnostics: materialized.diagnostics,
        runFlags: materialized.runFlags,
      },
    }
  })
  const matrix = buildBiometricOverlapMatrix(withPrinciples)
  return withPrinciples.map((character) => {
    const entries = matrix.filter((entry) => entry.pair.includes(normalizeText(character?.name)))
    const castContrastProfile = {
      ...character.characterSheetPrincipleState?.castContrastProfile,
      peerMatrix: entries,
    }
    return {
      ...character,
      biometricOverlapMatrix: entries,
      characterSheetPrincipleState: {
        ...character.characterSheetPrincipleState,
        castContrastProfile,
      },
    }
  })
}

function buildRelevantScenePool(characterName, scenes = [], blockIds = [], aliases = []) {
  const sceneIdsFromBlocks = new Set(blockIds)
  const relevantScenes = scenes.filter((scene) => {
    if (!sceneIncludesCharacter(scene, characterName, aliases)) return false
    if (sceneIdsFromBlocks.size === 0) return true
    const start = Number.isInteger(scene?.start_block_index) ? scene.start_block_index : null
    const end = Number.isInteger(scene?.end_block_index) ? scene.end_block_index : start
    if (start === null || end === null) return false
    for (let index = start; index <= end; index += 1) {
      if (sceneIdsFromBlocks.has(index)) return true
    }
    return false
  })
  return relevantScenes
}

function buildCharacterAliases(characterName, evidence = {}, prior = {}) {
  return normalizeAliases([
    characterName,
    prior?.name,
    ...asArray(evidence?.roleAliases),
    ...asArray(prior?.roleAliases),
  ])
}

function sceneCharacterCount(scene) {
  return asArray(scene?.characters).map(normalizeText).filter(Boolean).length
}

function textMentionsAlias(text = '', aliases = []) {
  const normalized = normalizeText(text).toLowerCase()
  if (!normalized) return false
  return aliases.some((alias) => normalized.includes(normalizeText(alias).toLowerCase()))
}

function candidateOwnershipStatus(candidate = {}, sceneIndexByBlock = new Map(), characterName = '', aliases = []) {
  const ownedBlocks = []
  const ambiguousBlocks = []
  const candidateBlocks = uniq([
    ...asArray(candidate?.evidenceBlockIds),
    ...asArray(candidate?.transitionBlockIds),
    ...asArray(candidate?.carryBlockIds),
  ])
  const snippets = asArray(candidate?.quoteSnippets)
  let hasSceneCoverage = false
  candidateBlocks.forEach((blockId) => {
    const scenes = uniqueScenesById(collectScenesForBlocks([blockId], sceneIndexByBlock, characterName, aliases))
    if (scenes.length === 0) return
    hasSceneCoverage = true
    const hasSingleCharacterScene = scenes.some((scene) => sceneCharacterCount(scene) <= 1)
    const snippetOwned = snippets.some((snippet) => textMentionsAlias(snippet, aliases))
    if (hasSingleCharacterScene || snippetOwned) {
      ownedBlocks.push(blockId)
      return
    }
    ambiguousBlocks.push(blockId)
  })
  return {
    ownerStatus: ownedBlocks.length > 0 && ambiguousBlocks.length === 0 ? 'owned' : (ownedBlocks.length > 0 ? 'mixed' : 'ambiguous'),
    ownedBlocks,
    ambiguousBlocks,
    hasSceneCoverage,
  }
}

function filterOwnedCandidates(candidates = [], sceneIndexByBlock = new Map(), characterName = '', aliases = []) {
  return candidates
    .map((candidate) => ({ candidate, ownership: candidateOwnershipStatus(candidate, sceneIndexByBlock, characterName, aliases) }))
    .filter(({ candidate, ownership }) => {
      const declared = normalizeText(candidate?.ownerStatus).toLowerCase()
      if (declared === 'ambiguous') return false
      if (!ownership.hasSceneCoverage) {
        return declared === 'owned'
      }
      if (declared === 'owned' && ownership.ownedBlocks.length > 0) return true
      return ownership.ownerStatus === 'owned'
    })
    .map(({ candidate, ownership }) => ({
      ...(ownership.hasSceneCoverage ? {
        ...candidate,
        evidenceBlockIds: asArray(candidate?.evidenceBlockIds).filter((blockId) => ownership.ownedBlocks.includes(blockId)),
        transitionBlockIds: asArray(candidate?.transitionBlockIds).filter((blockId) => ownership.ownedBlocks.includes(blockId)),
        carryBlockIds: asArray(candidate?.carryBlockIds).filter((blockId) => ownership.ownedBlocks.includes(blockId)),
      } : {
        ...candidate,
      }),
    }))
}

function collectAllEvidenceBlocks(evidence = {}) {
  return uniq([
    evidence?.firstAppearanceBlockId,
    ...asArray(evidence?.faceStructureEvidenceBlockIds),
    ...asArray(evidence?.eyeConstructionEvidenceBlockIds),
    ...asArray(evidence?.browEvidenceBlockIds),
    ...asArray(evidence?.noseMouthEvidenceBlockIds),
    ...asArray(evidence?.facialFeatureEvidenceBlockIds),
    ...asArray(evidence?.bodyFrameEvidenceBlockIds),
    ...asArray(evidence?.ageBandEvidenceBlockIds),
    ...asArray(evidence?.skinToneEvidenceBlockIds),
    ...asArray(evidence?.distinctiveMarkerEvidenceBlockIds),
    ...asArray(evidence?.stableHairEvidenceBlockIds),
    ...asArray(evidence?.stableSilhouetteEvidenceBlockIds),
    ...asArray(evidence?.stableFootwearEvidenceBlockIds),
    ...asArray(evidence?.recurringDefaultCandidates).flatMap((candidate) => asArray(candidate?.evidenceBlockIds)),
    ...asArray(evidence?.removableLayerCandidates).flatMap((candidate) => asArray(candidate?.evidenceBlockIds)),
    ...asArray(evidence?.activationStateCandidates).flatMap((candidate) => [
      ...asArray(candidate?.transitionBlockIds),
      ...asArray(candidate?.carryBlockIds),
    ]),
  ].filter((value) => Number.isInteger(value)))
}

function resolvePriorCharacter(existingCharacterPriors = [], characterName = '', aliases = [], scenes = [], evidence = {}) {
  const normalized = new Set(normalizeAliases([characterName, ...aliases]).map((value) => value.toLowerCase()))
  const aliasMatch = asArray(existingCharacterPriors).find((character) => {
    const priorNames = normalizeAliases([
      character?.name,
      ...asArray(character?.roleAliases),
    ]).map((value) => value.toLowerCase())
    return priorNames.some((name) => normalized.has(name))
  }) || null
  if (aliasMatch) return aliasMatch

  const score = new Map()
  collectAllEvidenceBlocks(evidence).forEach((blockId) => {
    const scenesForBlock = scenes.filter((scene) => {
      const start = Number.isInteger(scene?.start_block_index) ? scene.start_block_index : null
      const end = Number.isInteger(scene?.end_block_index) ? scene.end_block_index : start
      return start !== null && end !== null && blockId >= start && blockId <= end
    })
    scenesForBlock.forEach((scene) => {
      asArray(scene?.characters).forEach((name) => {
        const key = normalizeText(name).toLowerCase()
        if (!key) return
        score.set(key, (score.get(key) || 0) + 1)
      })
    })
  })
  if (score.size === 0) return null
  const top = [...score.entries()].sort((left, right) => right[1] - left[1])[0]?.[0]
  if (!top) return null
  return asArray(existingCharacterPriors).find((character) => normalizeText(character?.name).toLowerCase() === top) || null
}

function chooseDefaultOutfit(evidence = {}, draft = {}, prior = {}, characterName = '', scenes = [], baseDescription = '', aliases = [], worldProps = []) {
  const explicitTransitionBlocks = new Set(
    asArray(evidence.activationStateCandidates).flatMap((candidate) => asArray(candidate.transitionBlockIds))
  )
  const removableLayers = mergeRemovableLayers(evidence, draft, prior)
  const candidates = asArray(evidence.recurringDefaultCandidates)
    .map((candidate) => {
      const evidenceBlocks = asArray(candidate.evidenceBlockIds)
      const hasExplicitTransition = evidenceBlocks.some((blockId) => explicitTransitionBlocks.has(blockId))
      return {
        description: normalizeText(candidate.description_en),
        sceneCount: uniqueScenesById(buildRelevantScenePool(characterName, scenes, evidenceBlocks, aliases)).length,
        evidenceCount: evidenceBlocks.length,
        hasExplicitTransition,
      }
    })
    .filter((candidate) => candidate.description)
    .sort((left, right) => right.sceneCount - left.sceneCount || right.evidenceCount - left.evidenceCount)

  const draftDefault = normalizeNullableText(draft.default_outfit_state_en || prior?.default_outfit_state_en)
  const validateDefault = (value) => {
    const rawDefault = normalizeNullableText(value)
    const normalized = stripActionEquipmentDefaultOutfitBleed(
      stripKnownPropDefaultOutfitBleed(
        stripCarriedPropStylingClauses(rawDefault),
        worldProps
      )
    )
    if (!normalized) return ''
    if (ANTI_STATE_RE.test(normalized)) return ''
    const boundaryCleanupPreservedBaseline = normalizeText(rawDefault) !== normalizeText(normalized)
    if (!boundaryCleanupPreservedBaseline && !variantLooksDistinctFromBase(baseDescription, normalized)) return ''
    if (OUTERWEAR_RE.test(normalized) && explicitTransitionBlocks.size > 0) return ''
    if (removableLayers.some((layer) => {
      const family = outerwearFamilyKey(layer?.description_en || layer?.layer_id || '')
      return family && containsNormalized(normalized, family) && explicitTransitionBlocks.size > 0
    })) return ''
    return normalized
  }

  const supportedDefault = validateDefault(draftDefault)
  if (supportedDefault) return supportedDefault

  const eligibleCandidates = candidates.filter((candidate) => {
    if (candidate.hasExplicitTransition) return false
    const rawCandidateDescription = normalizeNullableText(candidate.description)
    const candidateDescription = stripActionEquipmentDefaultOutfitBleed(
      stripKnownPropDefaultOutfitBleed(rawCandidateDescription, worldProps)
    )
    if (!candidateDescription) return false
    const boundaryCleanupPreservedBaseline = normalizeText(rawCandidateDescription) !== normalizeText(candidateDescription)
    if (!boundaryCleanupPreservedBaseline && !variantLooksDistinctFromBase(baseDescription, candidateDescription)) return false
    if (ANTI_STATE_RE.test(candidateDescription)) return false
    if (OUTERWEAR_RE.test(candidate.description) && removableLayers.some((layer) => {
      const family = outerwearFamilyKey(layer?.description_en || layer?.layer_id || '')
      return family && containsNormalized(candidateDescription, family)
    })) return false
    candidate.description = candidateDescription
    return candidate.sceneCount > 1 || candidate.evidenceCount > 1
  })

  if (eligibleCandidates.length === 1) return eligibleCandidates[0].description
  return ''
}

function removePropLikeLayers(candidates = []) {
  return candidates.filter((candidate) => {
    const description = normalizeText(candidate?.description_en || candidate?.layer_id)
    return description
      && !PROP_LIKE_LAYER_RE.test(description)
      && !(isStructuredEquipmentCandidate(candidate) && !isStructuredWearableArmorCandidate(candidate))
  })
}

function outerwearFamilyKey(value = '') {
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized) return ''
  const match = normalized.match(OUTERWEAR_RE)
  return match ? match[1].toLowerCase() : ''
}

function candidateRoleText(candidate = {}) {
  return [
    candidate?.category,
    candidate?.type,
    candidate?.role,
    candidate?.itemRole,
    candidate?.propRole,
    candidate?.equipmentRole,
    candidate?.kind,
    candidate?.layerRole,
    candidate?.boundaryRole,
    candidate?.semanticRole,
    candidate?.objectRole,
    candidate?.reviewRole,
  ].map((value) => normalizeText(value).toLowerCase()).filter(Boolean).join(' ')
}

function candidateBodySlotText(candidate = {}) {
  return [
    candidate?.bodySlot,
    candidate?.body_slot,
    candidate?.slot,
    candidate?.equipmentSlot,
    candidate?.armorSlot,
    candidate?.wearableSlot,
  ].map((value) => normalizeText(value).toLowerCase()).filter(Boolean).join(' ')
}

function isStructuredEquipmentCandidate(candidate = {}) {
  const roleText = candidateRoleText(candidate)
  return Boolean(roleText && /(?:^|[\s_-])(?:weapon|equipment|tool|handheld_prop|carried_equipment|equipment_weapon_review)(?:$|[\s_-])/i.test(roleText))
}

function isStructuredWearableArmorCandidate(candidate = {}) {
  const roleText = candidateRoleText(candidate)
  const slotText = candidateBodySlotText(candidate)
  if (/(?:^|[\s_-])(?:weapon|handheld_prop|carried_equipment)(?:$|[\s_-])/i.test(roleText)) return false
  return Boolean(
    /\b(?:armor|armour|wearable_armor|body_armor|protective_armor)\b/i.test(roleText)
    || /\b(?:head|helmet|torso|chest|body|legs?|shin|greaves?)\b/i.test(slotText)
  )
}

function wearableArmorFamilyKey(value = '', candidate = {}) {
  const slotText = candidateBodySlotText(candidate)
  if (/\b(?:leg|legs|shin|greaves?)\b/i.test(slotText)) return 'armor_leg_protection'
  if (/\b(?:head|helmet)\b/i.test(slotText)) return 'armor_head_protection'
  if (/\b(?:torso|chest|body)\b/i.test(slotText)) return 'armor_torso_protection'
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized || !WEARABLE_ARMOR_LAYER_RE.test(normalized)) return ''
  if (ARMOR_LEG_LAYER_RE.test(normalized)) return 'armor_leg_protection'
  if (ARMOR_HEAD_LAYER_RE.test(normalized)) return 'armor_head_protection'
  if (ARMOR_TORSO_LAYER_RE.test(normalized)) return 'armor_torso_protection'
  if (isStructuredWearableArmorCandidate(candidate)) return 'armor_wearable'
  return 'armor_wearable'
}

function removableLayerFamilyKey(value = '') {
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized) return ''
  const outerwear = outerwearFamilyKey(normalized)
  if (outerwear) return outerwear
  return wearableArmorFamilyKey(normalized)
}

function removableLayerCandidateFamilyKey(candidate = {}) {
  const value = candidate?.description_en || candidate?.layer_id || candidate?.label || ''
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized && !isStructuredWearableArmorCandidate(candidate)) return ''
  const outerwear = outerwearFamilyKey(normalized)
  if (outerwear) return outerwear
  return wearableArmorFamilyKey(normalized, candidate)
}

function isGenericOuterwearDescription(value = '') {
  const normalized = cleanArticlePrefix(value).toLowerCase()
  if (!normalized) return false
  const family = removableLayerFamilyKey(normalized)
  if (!family) return false
  return normalized === family || normalized === `${family}.`
}

function isGenericRemovableLayerDescription(value = '') {
  const normalized = cleanArticlePrefix(value).toLowerCase()
  if (!normalized) return false
  if (isGenericOuterwearDescription(normalized)) return true
  const family = removableLayerFamilyKey(normalized)
  if (!family || !family.startsWith('armor_')) return false
  return /^(?:thick|heavy|sturdy|protective|large|simple)?\s*(?:armor|armour)$/i.test(normalized)
    || /^(?:두꺼운\s*)?갑옷$/iu.test(normalized)
}

function removableLayerStructuredMetadata(candidate = {}) {
  return {
    bodySlot: normalizeText(candidate?.bodySlot || candidate?.body_slot || candidate?.slot || candidate?.equipmentSlot || candidate?.armorSlot || ''),
    sourceEvidenceKind: normalizeText(candidate?.sourceEvidenceKind || ''),
    structuredCategory: normalizeText(candidate?.structuredCategory || candidate?.category || candidate?.type || ''),
    structuredRole: normalizeText(candidate?.structuredRole || candidate?.role || candidate?.propRole || candidate?.equipmentRole || ''),
  }
}

function mergeRemovableLayerStructuredMetadata(existingLayer = {}, candidate = {}, preferCandidate = false) {
  const existingMeta = removableLayerStructuredMetadata(existingLayer)
  const candidateMeta = removableLayerStructuredMetadata(candidate)
  return {
    bodySlot: preferCandidate ? (candidateMeta.bodySlot || existingMeta.bodySlot) : (existingMeta.bodySlot || candidateMeta.bodySlot),
    sourceEvidenceKind: preferCandidate ? (candidateMeta.sourceEvidenceKind || existingMeta.sourceEvidenceKind) : (existingMeta.sourceEvidenceKind || candidateMeta.sourceEvidenceKind),
    structuredCategory: preferCandidate ? (candidateMeta.structuredCategory || existingMeta.structuredCategory) : (existingMeta.structuredCategory || candidateMeta.structuredCategory),
    structuredRole: preferCandidate ? (candidateMeta.structuredRole || existingMeta.structuredRole) : (existingMeta.structuredRole || candidateMeta.structuredRole),
  }
}

function mergeRemovableLayers(evidence = {}, draft = {}, prior = {}) {
  const combined = [
    ...removePropLikeLayers(asArray(evidence.removableLayerCandidates)),
    ...removePropLikeLayers(asArray(draft.removable_layers)),
    ...removePropLikeLayers(asArray(prior.removable_layers)),
  ]
  const byKey = new Map()
  combined.forEach((candidate, index) => {
    const description = normalizeText(candidate?.description_en || '')
    const familyKey = removableLayerCandidateFamilyKey(candidate)
    const key = slugify(description || candidate?.layer_id || familyKey || `layer_${index}`)
    if (byKey.has(key)) return
    if (familyKey) {
      const familyEntry = Array.from(byKey.entries()).find(([, layer]) => removableLayerCandidateFamilyKey(layer) === familyKey)
      if (familyEntry) {
        const [existingKey, existingLayer] = familyEntry
        const currentIsGeneric = isGenericRemovableLayerDescription(description || candidate?.layer_id || '')
        const existingIsGeneric = isGenericRemovableLayerDescription(existingLayer.description_en || existingLayer.layer_id || '')
        const shouldReplace = existingIsGeneric && !currentIsGeneric
        byKey.set(existingKey, {
          ...existingLayer,
          layer_id: shouldReplace ? (normalizeText(candidate?.layer_id) || existingLayer.layer_id) : existingLayer.layer_id,
          description_en: shouldReplace ? description : existingLayer.description_en,
          category: normalizeText(candidate?.category) || existingLayer.category || 'outerwear',
          ...mergeRemovableLayerStructuredMetadata(existingLayer, candidate, shouldReplace),
          evidenceScenes: uniq([
            ...asArray(existingLayer.evidenceScenes),
            ...asArray(candidate?.evidenceScenes),
            ...asArray(candidate?.evidenceBlockIds).map((blockId) => `block_${blockId}`),
          ]),
        })
        return
      }
    }
    byKey.set(key, {
      layer_id: normalizeText(candidate?.layer_id) || key,
      description_en: description,
      category: normalizeText(candidate?.category) || 'outerwear',
      ...removableLayerStructuredMetadata(candidate),
      evidenceScenes: uniq([
        ...asArray(candidate?.evidenceScenes),
        ...asArray(candidate?.evidenceBlockIds).map((blockId) => `block_${blockId}`),
      ]),
    })
  })
  return Array.from(byKey.values())
}

function collectEquipmentReviewCandidates(evidence = {}, draft = {}, prior = {}) {
  const combined = [
    ...asArray(evidence.recurringDefaultCandidates).map((candidate) => ({ candidate, source: 'recurring_default' })),
    ...asArray(evidence.removableLayerCandidates).map((candidate) => ({ candidate, source: 'removable_layer' })),
    ...asArray(evidence.activationStateCandidates).map((candidate) => ({ candidate, source: 'activation_state' })),
    ...asArray(evidence.equipmentReviewCandidates).map((candidate) => ({ candidate, source: 'equipment_review' })),
    ...asArray(draft.equipmentReviewCandidates).map((candidate) => ({ candidate, source: 'equipment_review' })),
    ...asArray(prior.equipmentReviewCandidates).map((candidate) => ({ candidate, source: 'equipment_review' })),
    ...asArray(draft.removable_layers).map((candidate) => ({ candidate, source: 'draft_removable_layer' })),
    ...asArray(prior.removable_layers).map((candidate) => ({ candidate, source: 'prior_removable_layer' })),
  ]
  const byKey = new Map()
  combined.forEach(({ candidate, source }, index) => {
    const description = cleanSentenceArtifacts(normalizeNullableText(candidate?.description_en || candidate?.label || candidate?.name))
    const structuredEquipment = source === 'equipment_review' || isStructuredEquipmentCandidate(candidate)
    if (!description || !structuredEquipment || isStructuredWearableArmorCandidate(candidate)) return
    const key = slugify(description) || `equipment_${index}`
    if (byKey.has(key)) return
    byKey.set(key, {
      label: description,
      category: 'equipment_weapon_review',
      reviewStatus: 'diagnostic_only',
      reason: 'weapon_or_equipment_not_default_outfit_or_removable_layer',
      sourceEvidenceKind: 'structured_model_equipment_metadata',
      structuredCategory: normalizeText(candidate?.category || candidate?.type || ''),
      structuredRole: normalizeText(candidate?.role || candidate?.propRole || candidate?.equipmentRole || ''),
      evidenceBlockIds: asArray(candidate?.evidenceBlockIds),
      transitionBlockIds: asArray(candidate?.transitionBlockIds),
      carryBlockIds: asArray(candidate?.carryBlockIds),
    })
  })
  return Array.from(byKey.values()).slice(0, 12)
}

function addUniqueCandidate(candidates = [], description = '', blockId = null, extra = {}) {
  const cleanDescription = cleanSentenceArtifacts(normalizeNullableText(description))
  if (!cleanDescription) return
  const key = slugify(cleanDescription)
  if (candidates.some((candidate) => slugify(candidate?.description_en || candidate?.label || '') === key)) return
  candidates.push({
    description_en: cleanDescription,
    evidenceBlockIds: Number.isInteger(blockId) ? [blockId] : [],
    ownerStatus: 'owned',
    ...extra,
  })
}

function addUniqueEquipmentReview(candidates = [], label = '', blockId = null) {
  const cleanLabel = cleanSentenceArtifacts(normalizeNullableText(label))
  if (!cleanLabel) return
  const key = slugify(cleanLabel)
  if (candidates.some((candidate) => slugify(candidate?.label || candidate?.description_en || '') === key)) return
  candidates.push({
    label: cleanLabel,
      description_en: cleanLabel,
      category: 'equipment_weapon_review',
      reviewStatus: 'diagnostic_only',
      reason: 'structured_weapon_or_equipment_not_final_prop',
      sourceEvidenceKind: 'structured_model_equipment_metadata',
      evidenceBlockIds: Number.isInteger(blockId) ? [blockId] : [],
    })
}

export function enrichCharacterEquipmentEvidenceFromBlocks(characterEvidence = {}, blocks = []) {
  // Deliberately ignore raw block text here; equipment routing must come from structured model role/category metadata.
  const removableLayerCandidates = [...asArray(characterEvidence?.removableLayerCandidates)]
  const equipmentReviewCandidates = [...asArray(characterEvidence?.equipmentReviewCandidates)]
  ;[
    ...asArray(characterEvidence?.recurringDefaultCandidates),
    ...asArray(characterEvidence?.removableLayerCandidates),
    ...asArray(characterEvidence?.activationStateCandidates),
  ].forEach((candidate) => {
    const description = normalizeNullableText(candidate?.description_en || candidate?.label || candidate?.name)
    if (!description) return
    if (isStructuredWearableArmorCandidate(candidate)) {
      addUniqueCandidate(removableLayerCandidates, description, null, {
        category: normalizeText(candidate?.category) || 'armor',
        bodySlot: candidate?.bodySlot || candidate?.body_slot || candidate?.slot || '',
      })
      return
    }
    if (isStructuredEquipmentCandidate(candidate)) {
      addUniqueEquipmentReview(equipmentReviewCandidates, description, null)
    }
  })

  return {
    ...characterEvidence,
    removableLayerCandidates,
    equipmentReviewCandidates,
  }
}

function findMatchingLayer(layers = [], relatedLayerId = '', description = '') {
  const normalizedRelatedLayerId = normalizeText(relatedLayerId)
  if (normalizedRelatedLayerId) {
    const exact = layers.find((layer) => normalizeText(layer.layer_id) === normalizedRelatedLayerId)
    if (exact) return exact
  }

  const descriptionTokens = tokenize(description)
  return layers.find((layer) => {
    const layerTokens = tokenize(layer.description_en || layer.layer_id)
    return layerTokens.some((token) => descriptionTokens.includes(token))
  }) || null
}

function buildActivationEvidence(candidate = {}, layer = null, sceneIndexByBlock = new Map(), characterName = '', aliases = [], scenes = []) {
  const { transitionScenes, carryScenes } = resolveActivationScenes({
    candidate,
    layer,
    sceneIndexByBlock,
    scenes,
    characterName,
    aliases,
  })
  const transitionLocations = uniq(transitionScenes.map((scene) => normalizeLocationId(scene?.setting)).filter(Boolean))
  const transitionTimes = uniq(transitionScenes.map((scene) => normalizeTimeOfDayId(scene?.timeOfDay)).filter(Boolean))
  const carryContinuitySets = carryScenes
    .map((scene) => asArray(scene?.continuityMode ? [scene.continuityMode] : []).map(normalizeContinuityModeId).filter(Boolean))
    .filter((values) => values.length > 0)
  const continuityModes = pickIntersection(carryContinuitySets)
  const layerKeywords = layer ? buildLayerKeyword(layer.description_en) : []
  return {
    locationIds: transitionLocations,
    timeOfDay: transitionTimes,
    keywords: layerKeywords.slice(0, 2),
    continuityModes,
    priority: carryScenes.length > 0 ? 0.95 : 0.8,
  }
}

function suppressAntiStateVariants(variants = []) {
  return variants.filter((variant) => {
    const name = normalizeText(variant?.variant_name)
    const description = normalizeText(variant?.description_en)
    return !ANTI_STATE_RE.test(name)
      && !ANTI_STATE_RE.test(description)
      && !isAbsenceWardrobeStateText(`${name} ${description}`)
  })
}

function isAbsenceWardrobeStateText(value = '') {
  return ABSENCE_WARDROBE_STATE_TEXT_RE.test(normalizeText(value).toLowerCase())
}

function isAbsenceWardrobeStateCandidate(candidate = {}) {
  const stateType = normalizeText(candidate?.state_type || candidate?.stateType || '').toLowerCase()
  if (ABSENCE_WARDROBE_STATE_TYPE_RE.test(stateType)) return true
  return isAbsenceWardrobeStateText([
    candidate?.description_en,
    candidate?.state_label,
    candidate?.label,
    candidate?.name,
  ].map((value) => normalizeText(value)).filter(Boolean).join(' '))
}

function buildActivationReadyVariants({
  characterName,
  evidence = {},
  draft = {},
  prior = {},
  removableLayers = [],
  baseDescription = '',
  sceneIndexByBlock = new Map(),
  scenes = [],
  aliases = [],
}) {
  const ownedActivationCandidates = asArray(evidence.activationStateCandidates)
  const draftVariants = suppressAntiStateVariants(asArray(draft.generated_variants))
  const byKey = new Map()

  draftVariants.forEach((variant, index) => {
    const matchedLayer = findMatchingLayer(
      removableLayers,
      variant.related_layer_id || variant.layer_id || '',
      `${normalizeText(variant.variant_name)} ${normalizeText(variant.description_en)}`
    )
    if (matchedLayer && OUTERWEAR_RE.test(matchedLayer.description_en)) {
      const supportingCandidate = ownedActivationCandidates.find((candidate) => {
        if (isAbsenceWardrobeStateCandidate(candidate)) return false
        const supportingLayer = findMatchingLayer([matchedLayer], candidate.related_layer_id, candidate.description_en)
        return Boolean(
          supportingLayer
          && asArray(candidate.transitionBlockIds).length > 0
          && asArray(candidate.carryBlockIds).length > 0
        )
      })
      if (!supportingCandidate) return
      const supportingScenes = resolveActivationScenes({
        candidate: supportingCandidate,
        layer: matchedLayer,
        sceneIndexByBlock,
        scenes,
        characterName,
        aliases,
      })
      const activationEvidence = buildActivationEvidence(
        supportingCandidate,
        matchedLayer,
        sceneIndexByBlock,
        characterName,
        aliases,
        scenes
      )
      const evidenceScenes = uniq([
        ...supportingScenes.transitionScenes.map((scene) => scene?.id).filter(Boolean),
        ...supportingScenes.carryScenes.map((scene) => scene?.id).filter(Boolean),
        ...asArray(supportingCandidate.transitionBlockIds).map((blockId) => `block_${blockId}`),
        ...asArray(supportingCandidate.carryBlockIds).map((blockId) => `block_${blockId}`),
      ])
      const generatedBy = (
        activationEvidence.locationIds.length > 0
        || activationEvidence.timeOfDay.length > 0
        || activationEvidence.continuityModes.length > 0
      ) ? 'auto' : normalizeText(variant.generatedBy || 'auto')
      const canonicalName = canonicalVariantName(characterName, matchedLayer.description_en)
      const canonicalDescription = canonicalVariantDescription(characterName, matchedLayer.description_en)
      const key = canonicalWardrobeStateKey(matchedLayer, variant.variant_name || variant.description_en, index)
      byKey.set(key, {
        ...variant,
        variant_name: canonicalName || normalizeText(variant.variant_name),
        description_en: canonicalDescription || normalizeText(variant.description_en),
        activationEvidence,
        evidenceScenes,
        generatedBy,
      })
      return
    }
    const key = matchedLayer
      ? canonicalWardrobeStateKey(matchedLayer, variant.variant_name || variant.description_en, index)
      : slugify(variant.variant_name || variant.description_en || variant.variant_id, `variant_${byKey.size}`)
    const canonicalName = matchedLayer ? canonicalVariantName(characterName, matchedLayer.description_en) : normalizeText(variant.variant_name)
    const canonicalDescription = matchedLayer
      ? canonicalVariantDescription(characterName, matchedLayer.description_en)
      : normalizeText(variant.description_en)
    byKey.set(key, {
      ...variant,
      variant_name: canonicalName || normalizeText(variant.variant_name),
      description_en: isTransitionLikeText(variant.description_en)
        ? canonicalDescription
        : (canonicalDescription || normalizeText(variant.description_en)),
    })
  })

  asArray(evidence.activationStateCandidates).forEach((candidate, index) => {
    const description = normalizeText(candidate.description_en)
    if (!description || ANTI_STATE_RE.test(description)) return
    if (isAbsenceWardrobeStateCandidate(candidate)) return
    if (asArray(candidate.transitionBlockIds).length === 0) return
    if (asArray(candidate.carryBlockIds).length === 0) return

    const matchedLayer = findMatchingLayer(removableLayers, candidate.related_layer_id, description)
    if (!matchedLayer) return
    if (!OUTERWEAR_RE.test(matchedLayer.description_en) && !OUTERWEAR_RE.test(description)) return

    const variantDescription = isTransitionLikeText(description)
      ? canonicalVariantDescription(characterName, matchedLayer.description_en)
      : normalizeText(description || canonicalVariantDescription(characterName, matchedLayer.description_en))
    if (!variantLooksDistinctFromBase(baseDescription, variantDescription)) return

    const key = canonicalWardrobeStateKey(matchedLayer, candidate.state_label || description, index)
    const existing = byKey.get(key)
    const supportingScenes = resolveActivationScenes({
      candidate,
      layer: matchedLayer,
      sceneIndexByBlock,
      scenes,
      characterName,
      aliases,
    })
    const activationEvidence = buildActivationEvidence(candidate, matchedLayer, sceneIndexByBlock, characterName, aliases, scenes)
    const evidenceScenes = uniq([
      ...supportingScenes.transitionScenes.map((scene) => scene?.id).filter(Boolean),
      ...supportingScenes.carryScenes.map((scene) => scene?.id).filter(Boolean),
      ...asArray(candidate.transitionBlockIds).map((blockId) => `block_${blockId}`),
      ...asArray(candidate.carryBlockIds).map((blockId) => `block_${blockId}`),
    ])

    const variantRecord = {
      variant_id: normalizeText(existing?.variant_id) || `${slugify(characterName, 'character')}_${key}`,
      variant_name: canonicalVariantName(characterName, matchedLayer.description_en),
      description_en: variantDescription,
      activationEvidence,
      evidenceScenes,
      generatedBy: 'auto',
      generationConfidence: Number(existing?.generationConfidence) || 0.9,
    }
    byKey.set(key, variantRecord)
  })

  return Array.from(byKey.values()).filter((variant) => variantLooksDistinctFromBase(baseDescription, variant.description_en))
}

function stabilizeCharacterRecord({
  characterName,
  evidence = {},
  draft = {},
  scenes = [],
  existingCharacterPriors = [],
  worldProps = [],
}) {
  const sceneIndexByBlock = buildSceneIndexByBlock(scenes)
  const prior = resolvePriorCharacter(existingCharacterPriors, characterName, buildCharacterAliases(characterName, evidence, {}), scenes, evidence) || {}
  const canonicalName = normalizeText(prior?.name || characterName)
  const aliases = buildCharacterAliases(characterName, evidence, prior)
  const priorIdentityTrustState = buildPriorIdentityTrustState({
    prior,
    existingCharacterPriors,
    characterName: canonicalName || characterName,
  })
  const priorStylingTrustState = buildPriorStylingTrustState(prior)
  const recurringMainAuthorityState = buildRecurringMainAuthorityState({
    characterName: canonicalName || characterName,
    prior,
    scenes,
    aliases,
    evidence,
    priorIdentityTrustState,
    priorStylingTrustState,
  })
  const trustedPrior = priorIdentityTrustState.trusted
    ? prior
    : { ...prior, biometric_description_en: '' }
  const filteredEvidence = {
    ...evidence,
    unsupportedIdentityHintRejected: hasUnsupportedIdentityHintText(evidence),
    ownedIdentityBlockIds: collectOwnedIdentityBlockIds(evidence),
    ambiguousIdentityBlockIds: collectAmbiguousIdentityBlockIds(evidence),
    coreferenceClusterHints: asArray(evidence?.coreferenceClusterHints).map((value) => normalizeText(value)).filter(Boolean),
    faceStructureHintEn: asArray(evidence?.faceStructureEvidenceBlockIds).length > 0 ? normalizeText(evidence?.faceStructureHintEn) : '',
    eyeConstructionHintEn: asArray(evidence?.eyeConstructionEvidenceBlockIds).length > 0 ? normalizeText(evidence?.eyeConstructionHintEn) : '',
    browHintEn: asArray(evidence?.browEvidenceBlockIds).length > 0 ? normalizeText(evidence?.browHintEn) : '',
    noseMouthHintEn: asArray(evidence?.noseMouthEvidenceBlockIds).length > 0 ? normalizeText(evidence?.noseMouthHintEn) : '',
    facialFeatureHintEn: asArray(evidence?.facialFeatureEvidenceBlockIds).length > 0 ? normalizeText(evidence?.facialFeatureHintEn) : '',
    bodyFrameHintEn: asArray(evidence?.bodyFrameEvidenceBlockIds).length > 0 ? normalizeText(evidence?.bodyFrameHintEn) : '',
    ageBandHintEn: asArray(evidence?.ageBandEvidenceBlockIds).length > 0 ? normalizeText(evidence?.ageBandHintEn) : '',
    skinToneHintEn: asArray(evidence?.skinToneEvidenceBlockIds).length > 0 ? normalizeText(evidence?.skinToneHintEn) : '',
    distinctiveMarkers: asArray(evidence?.distinctiveMarkerEvidenceBlockIds).length > 0 ? normalizeDistinctiveMarkers(evidence?.distinctiveMarkers) : [],
    stable_hair_hint_en: Array.isArray(evidence?.stableHairEvidenceBlockIds)
      ? (evidence.stableHairEvidenceBlockIds.length > 0 ? normalizeText(evidence.stable_hair_hint_en) : '')
      : normalizeText(evidence.stable_hair_hint_en),
    stable_silhouette_hint_en: Array.isArray(evidence?.stableSilhouetteEvidenceBlockIds)
      ? (evidence.stableSilhouetteEvidenceBlockIds.length > 0 ? normalizeText(evidence.stable_silhouette_hint_en) : '')
      : normalizeText(evidence.stable_silhouette_hint_en),
    stable_footwear_hint_en: Array.isArray(evidence?.stableFootwearEvidenceBlockIds)
      ? (evidence.stableFootwearEvidenceBlockIds.length > 0 ? normalizeText(evidence.stable_footwear_hint_en) : '')
      : normalizeText(evidence.stable_footwear_hint_en),
    recurringDefaultCandidates: filterOwnedCandidates(asArray(evidence.recurringDefaultCandidates), sceneIndexByBlock, characterName, aliases),
    removableLayerCandidates: filterOwnedCandidates(asArray(evidence.removableLayerCandidates), sceneIndexByBlock, characterName, aliases),
    activationStateCandidates: filterOwnedCandidates(asArray(evidence.activationStateCandidates), sceneIndexByBlock, characterName, aliases),
    equipmentReviewCandidates: filterOwnedCandidates(asArray(evidence.equipmentReviewCandidates), sceneIndexByBlock, characterName, aliases),
  }
  const baseStyling = buildBaseFromEvidence(
    filteredEvidence,
    draft,
    prior,
    {
      recurringMainAuthorityState,
      priorStylingTrustState,
    }
  )
  const removableLayers = mergeRemovableLayers(filteredEvidence, draft, prior)
  const defaultOutfit = chooseDefaultOutfit(filteredEvidence, draft, prior, characterName, scenes, baseStyling, aliases, worldProps)
  const generatedVariants = buildActivationReadyVariants({
    characterName,
    evidence: filteredEvidence,
    draft,
    prior,
    removableLayers,
    baseDescription: defaultOutfit || baseStyling,
    sceneIndexByBlock,
    scenes,
    aliases,
  })
  const biometricState = buildBiometricDescriptionState({
    evidence: filteredEvidence,
    draft,
    prior: trustedPrior,
    fallbackPrior: prior,
    priorIdentityTrustState,
    recurringMainAuthorityState,
    ownerName: canonicalName || characterName,
  })
  const biometricDescription = biometricState.description
  const sheetBiometricState = buildUserFacingSheetBiometric({
    biometricDescription,
    biometricSlots: biometricState.slots,
    slotStates: biometricState.slotStates,
    recurringMainAuthorityState,
    prior,
    priorIdentityTrustState,
  })
  const sheetStylingState = buildUserFacingSheetStylingState({
    baseStyling,
    defaultOutfit,
    removableLayers,
    evidence: filteredEvidence,
    prior,
    recurringMainAuthorityState,
    priorStylingTrustState,
  })
  const biometricReviewState = buildBiometricReviewState({
    character: { biometric_description_en: biometricDescription },
    evidence: filteredEvidence,
    prior: trustedPrior,
    priorIdentityTrustState,
    slotStates: biometricState.slotStates,
    proseValidation: biometricState.proseValidation,
  })
  const emotionState = buildCharacterEmotionState({
    priorCharacter: prior,
    detected: asArray(draft.emotions_detected),
    detectedSource: 'step3_detection',
  })

  return {
    name: canonicalName || characterName,
    roleAliases: aliases.filter((alias) => normalizeName(alias) !== normalizeName(canonicalName || characterName)),
    biometric_description_en: biometricDescription,
    sheet_biometric_description_en: sheetBiometricState.sheet_biometric_description_en,
    sheet_grounded_biometric_en: sheetBiometricState.sheet_grounded_biometric_en,
    sheet_style_default_biometric_en: sheetBiometricState.sheet_style_default_biometric_en,
    sheet_unknown_biometric_en: sheetBiometricState.sheet_unknown_biometric_en,
    sheet_biometric_summary_en: sheetBiometricState.sheet_biometric_summary_en,
    sheet_identity_summary_en: sheetBiometricState.sheet_identity_summary_en,
    base_styling_core_en: baseStyling,
    default_outfit_state_en: defaultOutfit,
    styling_description_en: baseStyling,
    ...sheetStylingState,
    sheetSerializationState: sheetBiometricState.sheetSerializationState,
    sheetSerializationSource: sheetBiometricState.sheetSerializationSource,
    removable_layers: removableLayers,
    equipmentReviewCandidates: collectEquipmentReviewCandidates(filteredEvidence, draft, prior),
    generated_variants: generatedVariants,
    emotions_detected: emotionState.emotions_detected,
    emotionMetadata: emotionState.emotionMetadata,
    emotions: emotionState.emotions,
    biometricReviewRequired: biometricReviewState.biometricReviewRequired,
    biometricReviewReasons: biometricReviewState.biometricReviewReasons,
    biometricFinalizationState: biometricReviewState.biometricFinalizationState,
    biometricSlotStates: biometricState.slotStates,
    biometricScaffold: biometricState.scaffold,
    biometricRewrite: biometricState.rewrite,
    biometricProseDerivedOnly: true,
    biometricProseFallbackUsed: biometricState.fellBackToScaffold,
    biometricAuthorityCandidateMeta: (
      draft?.biometricAuthorityCandidateMeta && typeof draft.biometricAuthorityCandidateMeta === 'object'
        ? draft.biometricAuthorityCandidateMeta
        : buildBiometricAuthorityCandidateMeta(biometricState.slotStates, {
          fellBackToScaffold: biometricState.fellBackToScaffold,
        })
    ),
    stylingAuthorityCandidateMeta: (
      draft?.stylingAuthorityCandidateMeta && typeof draft.stylingAuthorityCandidateMeta === 'object'
        ? draft.stylingAuthorityCandidateMeta
        : buildStylingAuthorityCandidateMeta(filteredEvidence)
    ),
    evidenceSummary: buildEvidenceSummary(filteredEvidence),
    debugEvidence: filteredEvidence,
    characterSceneIds: collectCharacterSceneIds(canonicalName || characterName, scenes, aliases),
    recurringMainAuthorityState,
  }
}

function evidenceStrength(evidence = {}) {
  return (
      asArray(evidence?.faceStructureEvidenceBlockIds).length
    + asArray(evidence?.eyeConstructionEvidenceBlockIds).length
    + asArray(evidence?.browEvidenceBlockIds).length
    + asArray(evidence?.noseMouthEvidenceBlockIds).length
    + asArray(evidence?.facialFeatureEvidenceBlockIds).length
    + asArray(evidence?.bodyFrameEvidenceBlockIds).length
    + asArray(evidence?.ageBandEvidenceBlockIds).length
    + asArray(evidence?.skinToneEvidenceBlockIds).length
    + asArray(evidence?.distinctiveMarkerEvidenceBlockIds).length
    + asArray(evidence?.stableHairEvidenceBlockIds).length
    + asArray(evidence?.stableSilhouetteEvidenceBlockIds).length
    + asArray(evidence?.stableFootwearEvidenceBlockIds).length
    + asArray(evidence?.recurringDefaultCandidates).length
  )
}

function familyOverlapScore(left = {}, right = {}) {
  let score = 0
  const leftSilhouette = extractSilhouetteFamily(left.silhouette)
  const rightSilhouette = extractSilhouetteFamily(right.silhouette)
  const leftPalette = extractPaletteFamily(left.color)
  const rightPalette = extractPaletteFamily(right.color)
  if (leftSilhouette && rightSilhouette && leftSilhouette === rightSilhouette) score += 2
  if (leftPalette && rightPalette && leftPalette === rightPalette) score += 1
  if (left.footwear && right.footwear && normalizeText(left.footwear).toLowerCase() === normalizeText(right.footwear).toLowerCase()) score += 1
  if (left.outerwear && right.outerwear && normalizeText(left.outerwear).toLowerCase() === normalizeText(right.outerwear).toLowerCase()) score += 1
  return score
}

function applyCrossCharacterContaminationGuard(characters = [], evidenceMap = new Map(), existingCharacterPriors = [], scenes = []) {
  const findEvidenceRecord = (character = {}) => {
    const keys = normalizeAliases([
      character?.name,
      ...asArray(character?.roleAliases),
    ]).map((value) => normalizeName(value))
    for (const key of keys) {
      if (evidenceMap.has(key)) return evidenceMap.get(key)
    }
    return {}
  }
  const guarded = characters.map((character) => ({ ...character }))
  for (let index = 0; index < guarded.length; index += 1) {
    const current = guarded[index]
    const evidence = findEvidenceRecord(current)
    const prior = resolvePriorCharacter(existingCharacterPriors, current.name, buildCharacterAliases(current.name, evidence, {}), scenes, evidence)
    const currentSlots = extractAnchorSlots(current.default_outfit_state_en || current.base_styling_core_en)
    const priorSlots = extractAnchorSlots(prior?.default_outfit_state_en || prior?.base_styling_core_en || '')
    const currentStrength = evidenceStrength(evidence)
    for (let otherIndex = 0; otherIndex < guarded.length; otherIndex += 1) {
      if (index === otherIndex) continue
      const other = guarded[otherIndex]
      const otherEvidence = findEvidenceRecord(other)
      const otherSlots = extractAnchorSlots(other.default_outfit_state_en || other.base_styling_core_en)
      const overlap = familyOverlapScore(currentSlots, otherSlots)
      if (overlap < 3) continue
      if (currentStrength >= evidenceStrength(otherEvidence)) continue
      if (!prior) continue
      const priorOverlap = familyOverlapScore(priorSlots, otherSlots)
      if (priorOverlap >= overlap) continue
      current.base_styling_core_en = normalizeText(prior.base_styling_core_en || prior.styling_description_en || current.base_styling_core_en)
      current.styling_description_en = current.base_styling_core_en
      current.default_outfit_state_en = normalizeText(prior.default_outfit_state_en || '')
      break
    }
  }
  return guarded
}

function applyCrossCharacterBiometricGuard(characters = [], evidenceMap = new Map(), existingCharacterPriors = [], scenes = []) {
  const findEvidenceRecord = (character = {}) => {
    const keys = normalizeAliases([
      character?.name,
      ...asArray(character?.roleAliases),
    ]).map((value) => normalizeName(value))
    for (const key of keys) {
      if (evidenceMap.has(key)) return evidenceMap.get(key)
    }
    return {}
  }

  const guarded = characters.map((character) => ({ ...character }))
  for (let index = 0; index < guarded.length; index += 1) {
    const current = guarded[index]
    const evidence = findEvidenceRecord(current)
    const aliases = buildCharacterAliases(current.name, evidence, current)
    const prior = resolvePriorCharacter(existingCharacterPriors, current.name, aliases, scenes, evidence) || {}
    const priorIdentityTrustState = buildPriorIdentityTrustState({
      prior,
      existingCharacterPriors,
      characterName: current.name,
    })
    const trustedPrior = priorIdentityTrustState.trusted
      ? prior
      : { ...prior, biometric_description_en: '' }
    const currentSlots = extractBiometricSlots(current.biometric_description_en)
    const priorSlots = extractBiometricSlots(trustedPrior?.biometric_description_en)
    const ownedSlots = ownedIdentitySlots(evidence)

    for (let otherIndex = 0; otherIndex < guarded.length; otherIndex += 1) {
      if (index === otherIndex) continue
      const other = guarded[otherIndex]
      const otherSlots = extractBiometricSlots(other.biometric_description_en)
      const overlap = biometricSlotOverlapCount(currentSlots, otherSlots)
      if (overlap < 4) continue

      const { slots: differentiatedSlots, changed } = mergeBiometricSlotsForDifferentiation(currentSlots, ownedSlots, priorSlots, otherSlots)
      if (changed && countCoveredBiometricSlots(differentiatedSlots) >= Math.max(3, countCoveredBiometricSlots(currentSlots))) {
        current.biometric_description_en = composeBiometricDescription({
          ...differentiatedSlots,
          ageBandHintEn: normalizeAgeBandFromSources(differentiatedSlots.ageBandHintEn, priorSlots.ageBandHintEn),
          skinToneHintEn: differentiatedSlots.skinToneHintEn || priorSlots.skinToneHintEn,
          distinctiveMarkers: normalizeDistinctiveMarkers(
            differentiatedSlots.distinctiveMarkers?.length > 0
              ? differentiatedSlots.distinctiveMarkers
              : priorSlots.distinctiveMarkers
          ),
        })
      }
      const reviewState = buildBiometricReviewState({
        character: current,
        evidence,
        prior: trustedPrior,
        other,
        priorIdentityTrustState,
      })
      current.biometricReviewRequired = Boolean(current.biometricReviewRequired || reviewState.biometricReviewRequired)
      current.biometricReviewReasons = uniq([
        ...asArray(current.biometricReviewReasons),
        ...asArray(reviewState.biometricReviewReasons),
      ])
      if (reviewState.biometricFinalizationState === 'rejected') {
        current.biometricFinalizationState = 'rejected'
      } else if ((current.biometricFinalizationState || 'accepted') !== 'rejected') {
        current.biometricFinalizationState = reviewState.biometricFinalizationState || current.biometricFinalizationState || 'accepted'
      }
      break
    }
  }

  const overlapMatrix = buildBiometricOverlapMatrix(guarded)
  guarded.forEach((character) => {
    const peers = overlapMatrix.filter((entry) => entry.pair.includes(normalizeText(character?.name)))
    character.biometricOverlapMatrix = peers
    if (peers.some((entry) => entry.sameFaceRisk)) {
      character.biometricReviewRequired = true
      character.biometricReviewReasons = uniq([
        ...asArray(character.biometricReviewReasons),
        'same_face_overlap_matrix',
      ])
      if ((character.biometricFinalizationState || 'accepted') === 'accepted') {
        character.biometricFinalizationState = 'needs_review'
      }
    }
  })
  return guarded
}

export function stabilizeStep3Analysis({
  evidenceAnalysis = {},
  characterDrafts = [],
  scenes = [],
  existingCharacterPriors = [],
}) {
  const evidenceMap = new Map(
    asArray(evidenceAnalysis.characters).map((character) => [normalizeName(character.name), character])
  )
  const draftMap = new Map(
    asArray(characterDrafts).map((character) => [normalizeName(character.name), character])
  )
  const matchedPriorNames = new Set(
    asArray(evidenceAnalysis.characters)
      .map((character) => resolvePriorCharacter(
        existingCharacterPriors,
        normalizeText(character?.name),
        buildCharacterAliases(normalizeText(character?.name), character, {}),
        scenes,
        character
      )?.name)
      .map(normalizeText)
      .filter(Boolean)
  )
  const names = uniq([
    ...Array.from(evidenceMap.values()).map((character) => normalizeText(character.name)),
    ...Array.from(draftMap.values()).map((character) => normalizeText(character.name)),
    ...asArray(existingCharacterPriors)
      .map((character) => normalizeText(character.name))
      .filter((name) => !matchedPriorNames.has(name)),
  ])

  const characters = names.map((name) => stabilizeCharacterRecord({
    characterName: name,
    evidence: evidenceMap.get(normalizeName(name)) || {},
    draft: draftMap.get(normalizeName(name)) || { name },
    scenes,
    existingCharacterPriors,
    worldProps: asArray(evidenceAnalysis.props),
  }))

  const guardedCharacters = applyCrossCharacterBiometricGuard(
    applyCrossCharacterContaminationGuard(characters, evidenceMap, existingCharacterPriors, scenes),
    evidenceMap,
    existingCharacterPriors,
    scenes
  )

  return {
    characters: applyPrincipleStateLayer(
      guardedCharacters,
      evidenceMap,
      existingCharacterPriors,
      scenes
    ),
    places: asArray(evidenceAnalysis.places),
    props: asArray(evidenceAnalysis.props),
  }
}
