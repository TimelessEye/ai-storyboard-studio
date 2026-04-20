import {
  normalizeContinuityModeId,
  normalizeLocationId,
  normalizeTimeOfDayId,
  variantLooksDistinctFromBase,
} from './variantPolicy.js'

const OUTERWEAR_RE = /\b(cardigan|coat|jacket|scarf|shawl|apron|hoodie|blazer|vest|cloak|parka|sweater)\b/i
const FOOTWEAR_RE = /\b(shoes?|boots?|sandals?|sneakers?|heels?|loafers?|flats?|slippers?)\b/i
const HAIR_RE = /\b(hair|hairstyle|bob|braid|ponytail|bangs|fringe|bun|wavy|curly|straight|layered|shoulder-length|long hair|short hair)\b/i
const SILHOUETTE_RE = /\b(silhouette|a-line|fitted|loose|tailored|slim|oversized|midi|maxi|ankle-length|waistline|hemline|straight-cut|flared|pleated|dress|gown|skirt|trousers|pants)\b/i
const ANTI_STATE_RE = /\b(without|no\s+\w+|base look only|base outfit only|plain base|without any)\b/i
const PROP_LIKE_LAYER_RE = /\b(hydrangea|bouquet|flower|letter|photo|photograph|bottle|book|bag|basket|umbrella|boat|oar)\b/i
const DIRECTORIAL_RE = /\b(moves? with the wind|windblown|flutters?|fluttering|streams? behind|glowing in|bathed in|illuminated by|caught in the breeze|blowing in the breeze|swaying|swayed by the wind|in the breeze|in dawn light|under the bright|soft dawn light)\b/i
const TRANSIENT_BODY_ACTION_RE = /\b(standing|looking|bending|approaching|running|walking|leaning|reaching|turning|facing|toward|down|deck|gaze|gazes)\b/i
const SCENE_LOCATION_STYLING_RE = /\b(on|at|in|inside|outside|toward|from|near|beside|by|through|room|window|table|alley|street|path|river|riverside|dock|pier|boat|deck|shore|waterside|scene|camera|gaze|looking|standing|running|walking|approaching|bending|reaching)\b/i
const STATE_TRANSITION_RE = /\b(puts?\s+on|putting\s+on|slips?\s+on|slipping\s+on|throws?\s+on|throwing\s+on|takes?\s+off|taking\s+off|removes?|removed|buttons?|unbuttons?|wraps?|wrapped|dons?|donning|wears?\s+after)\b/i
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
const GENERIC_STYLING_SUBSTITUTE_RE = /\b(?:simple|plain|basic|generic|ordinary)\s+(?:top|shirt|blouse)\b|\b(?:top|shirt|blouse)\s+and\s+(?:trousers|pants)\b|\bshoulder-length\s+dark\s+hair\b|\ba\s+(?:woman|man|person|girl|boy)\s+with\s+(?:[a-z-]+\s+){0,3}hair\b/i
const STABLE_OUTFIT_FAMILY_RE = /\b(?:dress|coat|cardigan|jacket|blazer|sweater|skirt|vest)\b/i
const VALID_EMOTION_IDS = ['neutral', 'happy', 'sad', 'surprised', 'angry', 'serene', 'worried', 'tense']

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

export function getCharacterSheetDisplayBiometric(character = {}) {
  return getCharacterSheetApprovedBiometricProse(character)
}

export function getCharacterSheetApprovedBiometricProse(character = {}) {
  return sanitizeApprovedSheetText(
    character?.sheet_biometric_description_en
    || character?.sheet_grounded_biometric_en
    || character?.sheet_biometric_summary_en
    || character?.sheet_identity_summary_en
    || character?.biometric_description_en
    || character?.description
    || ''
  )
}

export function getCharacterSheetDisplayStyling(character = {}) {
  return getCharacterSheetApprovedStylingProse(character)
}

export function getCharacterSheetApprovedStylingProse(character = {}) {
  return sanitizeApprovedSheetText(
    character?.sheet_base_styling_en
    || character?.sheet_grounded_styling_en
    || character?.sheet_styling_summary_en
    || character?.base_styling_core_en
    || character?.styling_description_en
    || ''
  )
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
    if ((TRANSIENT_BODY_ACTION_RE.test(text) || SCENE_LOCATION_STYLING_RE.test(text)) && !FACE_STRUCTURE_RE.test(text)) return ''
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

function draftIdentitySlots(draft = {}) {
  const textSlots = extractBiometricSlots(draft?.biometric_description_en)
  const explicitDistinctiveMarkers = normalizeDistinctiveMarkers(
    draft?.distinctiveMarkers || draft?.biometricDistinctiveMarkers || draft?.biometricSlots?.distinctiveMarkers
  )
  const explicit = {
    faceStructureHintEn: normalizeText(draft?.faceStructureHintEn || draft?.biometricSlots?.faceStructureHintEn),
    eyeConstructionHintEn: normalizeText(draft?.eyeConstructionHintEn || draft?.biometricSlots?.eyeConstructionHintEn),
    browHintEn: normalizeText(draft?.browHintEn || draft?.biometricSlots?.browHintEn),
    noseMouthHintEn: normalizeText(draft?.noseMouthHintEn || draft?.biometricSlots?.noseMouthHintEn),
    facialFeatureHintEn: normalizeText(draft?.facialFeatureHintEn || draft?.biometricSlots?.facialFeatureHintEn),
    bodyFrameHintEn: normalizeText(draft?.bodyFrameHintEn || draft?.biometricSlots?.bodyFrameHintEn),
    ageBandHintEn: normalizeText(draft?.ageBandHintEn || draft?.biometricSlots?.ageBandHintEn),
    skinToneHintEn: normalizeText(draft?.skinToneHintEn || draft?.biometricSlots?.skinToneHintEn),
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
  return normalizeText(value)
    .replace(/^(?:[A-Z][\w'-]*)(?:\s+[A-Z][\w'-]*){0,3}\s+(?:has|have)\s+/, '')
    .replace(/^(?:[A-Z][\w'-]*)(?:\s+[A-Z][\w'-]*){0,3}\s+(?:is|are)\s+/, '')
    .replace(/^(?:[A-Z][\w'-]*)(?:\s+[A-Z][\w'-]*){0,3}\s+reads\s+as\s+/i, '')
    .replace(/^(she|he|they)\s+(has|have)\s+/i, '')
    .replace(/^(she|he|they)\s+(is|are)\s+/i, '')
    .replace(/^(she|he|they)\s+reads\s+as\s+/i, '')
    .replace(/^(with|and)\s+/i, '')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/\s+,\s*/g, ', ')
    .replace(/^[,;:\s]+/g, '')
    .replace(/[,;:\s]+$/g, '')
    .replace(/[.!?]+$/g, '')
    .trim()
}

function joinDescriptionList(values = []) {
  const cleaned = values
    .map((value) => normalizeSlotPhrase(value))
    .filter(Boolean)
    .map((value) => value.replace(/^[A-Z]/, (letter) => letter.toLowerCase()))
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
    normalizeNullableText(value)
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
  return deduped.join('. ').trim()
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
    const genericSubstitute = GENERIC_STYLING_SUBSTITUTE_RE.test(clause)
    const hasStableOutfitFamily = STABLE_OUTFIT_FAMILY_RE.test(clause) || OUTERWEAR_RE.test(clause)
    if (genericSubstitute && !hasStableOutfitFamily) return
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
  return cleanSentenceArtifacts(kept.join('. '))
}

function sanitizeFaceStructurePhrase(value = '') {
  let text = normalizeSlotPhrase(value)
    .replace(/^(child|teen|young adult|adult|middle-aged adult|elderly adult)\s+with\s+/i, '')
    .replace(/\s+conveying\s+.*$/i, '')
    .trim()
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
  const eyeConstructionHintEn = chooseIdentitySlotValue({
    priorValue: priorSlots.eyeConstructionHintEn,
    evidenceValue: evidenceSlots.eyeConstructionHintEn,
    draftValue: draftSlots.eyeConstructionHintEn,
    matcher: EYE_CONSTRUCTION_RE,
    draftPreferred: draftExplicitFlags.eyeConstructionHintEn,
  })
  const browHintEn = chooseIdentitySlotValue({
    priorValue: priorSlots.browHintEn,
    evidenceValue: evidenceSlots.browHintEn,
    draftValue: draftSlots.browHintEn,
    matcher: BROW_RE,
    draftPreferred: draftExplicitFlags.browHintEn,
  })
  const noseMouthHintEn = chooseIdentitySlotValue({
    priorValue: priorSlots.noseMouthHintEn,
    evidenceValue: evidenceSlots.noseMouthHintEn,
    draftValue: draftSlots.noseMouthHintEn,
    matcher: NOSE_MOUTH_RE,
    draftPreferred: draftExplicitFlags.noseMouthHintEn,
  })
  return {
    faceStructureHintEn: chooseIdentitySlotValue({
      priorValue: priorSlots.faceStructureHintEn,
      evidenceValue: evidenceSlots.faceStructureHintEn,
      draftValue: draftSlots.faceStructureHintEn,
      matcher: FACE_STRUCTURE_RE,
      draftPreferred: draftExplicitFlags.faceStructureHintEn,
    }),
    eyeConstructionHintEn,
    browHintEn,
    noseMouthHintEn,
    facialFeatureHintEn: chooseIdentitySlotValue({
      priorValue: priorSlots.facialFeatureHintEn,
      evidenceValue: evidenceSlots.facialFeatureHintEn,
      draftValue: draftSlots.facialFeatureHintEn,
      matcher: FACIAL_FEATURE_RE,
      draftPreferred: draftExplicitFlags.facialFeatureHintEn,
    }),
    bodyFrameHintEn: chooseIdentitySlotValue({
      priorValue: priorSlots.bodyFrameHintEn,
      evidenceValue: evidenceSlots.bodyFrameHintEn,
      draftValue: draftSlots.bodyFrameHintEn,
      matcher: BODY_FRAME_RE,
      draftPreferred: draftExplicitFlags.bodyFrameHintEn,
    }),
    ageBandHintEn: chooseIdentitySlotValue({
      priorValue: priorSlots.ageBandHintEn,
      evidenceValue: evidenceSlots.ageBandHintEn,
      draftValue: draftSlots.ageBandHintEn,
      matcher: AGE_BAND_RE,
      slotType: 'age',
      draftPreferred: draftExplicitFlags.ageBandHintEn,
    }),
    skinToneHintEn: chooseIdentitySlotValue({
      priorValue: priorSlots.skinToneHintEn,
      evidenceValue: evidenceSlots.skinToneHintEn,
      draftValue: draftSlots.skinToneHintEn,
      matcher: SKIN_TONE_RE,
      draftPreferred: draftExplicitFlags.skinToneHintEn,
    }),
    distinctiveMarkers: chooseDistinctiveMarkers({
      priorMarkers: priorSlots.distinctiveMarkers,
      evidenceMarkers: evidenceSlots.distinctiveMarkers,
      draftMarkers: draftSlots.distinctiveMarkers,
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
    if (matcher.test(clause)) {
      const previous = clauses[index - 1]
      if (
        previous
        && kept.length === 0
        && (!forbiddenMatcher || !forbiddenMatcher.test(previous))
      ) {
        kept.push(previous)
      }
      kept.push(clause)
      return
    }
    if (kept.length > 0 && (!forbiddenMatcher || !forbiddenMatcher.test(clause))) {
      kept.push(clause)
    }
  })
  return normalizeSlotPhrase(kept.join(', '))
}

function normalizeBiometricScaffoldSlotValue(key, value) {
  if (key === 'distinctiveMarkers') {
    return normalizeDistinctiveMarkers(value)
  }
  if (key === 'ageBandHintEn') {
    return normalizeAgeBandValue(value)
  }
  if (key === 'faceStructureHintEn') return sanitizeFaceStructurePhrase(value)
  if (key === 'eyeConstructionHintEn') return keepSlotOwnedSubclauses(value, EYE_CONSTRUCTION_RE, /\b(brows?|eyebrows?|nose|mouth|lips?)\b/i)
  if (key === 'browHintEn') return keepSlotOwnedSubclauses(value, BROW_RE, /\b(eyes?|nose|mouth|lips?)\b/i)
  if (key === 'noseMouthHintEn') return keepSlotOwnedSubclauses(value, NOSE_MOUTH_RE, /\b(eyes?|brows?|eyebrows?)\b/i)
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
    sentences.push(`She has ${joinDescriptionList(parts.faceParts)}.`)
  }
  const ageLabel = parts.ageBand
    ? (/^(adult|elderly adult)$/i.test(parts.ageBand) ? `an ${parts.ageBand}` : `a ${parts.ageBand}`)
    : ''
  if (ageLabel && parts.supportParts.length > 0) {
    sentences.push(`She reads as ${ageLabel} with ${joinDescriptionList(parts.supportParts)}.`)
  } else if (ageLabel) {
    sentences.push(`She reads as ${ageLabel}.`)
  } else if (parts.supportParts.length > 0) {
    sentences.push(`She has ${joinDescriptionList(parts.supportParts)}.`)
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
    ? `Her facial construction reads as ${joinDescriptionList(parts.faceParts)}.`
    : ''
  const support = []
  if (parts.ageBand) support.push(`the age band reads as ${parts.ageBand}`)
  if (parts.supportParts.length > 0) support.push(joinDescriptionList(parts.supportParts))
  const supportLead = support.length > 0
    ? `Her supporting biometric anchors include ${joinDescriptionList(support)}.`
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
  if (!usefulBase && !usefulSummary) reasons.push('generic_prior_styling')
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

function buildIdentitySummarySections({
  grounded = '',
  styleDefault = '',
  unknown = '',
} = {}) {
  return [
    grounded ? `Grounded: ${ensureSentence(grounded)}` : '',
    styleDefault ? `Style-default: ${ensureSentence(styleDefault)}` : '',
    unknown ? ensureSentence(unknown) : '',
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
  if (recurringMainAuthorityState?.recurringMain) {
    return `${prefix}: current-script support remains limited for ${missing.join(', ')}.`
  }
  return `${prefix}: ${missing.join(', ')}.`
}

function inferRoleMaturitySlot({ ownerName = '', evidence = {}, draft = {} } = {}) {
  const source = [
    ownerName,
    evidence?.name,
    draft?.name,
    ...asArray(evidence?.roleAliases),
    ...asArray(draft?.roleAliases),
    ...asArray(evidence?.coreferenceClusterHints),
  ].filter(Boolean).join(' ')
  if (/\b(older sister|elder sister|big sister|older brother|elder brother|big brother)\b|언니|누나|오빠|형/i.test(source)) {
    return 'adult'
  }
  if (/\b(younger sister|younger brother|little sister|little brother)\b|동생/i.test(source)) {
    return 'young adult'
  }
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
  return /\b(older sister|elder sister|big sister|sister)\b|\uC5B8\uB2C8/.test(roleText)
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

function buildLowEvidenceRecurringMainFloorSlots({
  ownerName = '',
  evidence = {},
  draft = {},
  roleMaturity = '',
} = {}) {
  if (!isSiblingRecurringMainCandidate({ ownerName, evidence, draft })) return {}
  const elderly = normalizeAgeBandValue(roleMaturity || draft?.ageBandHintEn || evidence?.ageBandHintEn) === 'elderly adult'
  return {
    faceStructureHintEn: elderly
      ? 'longer oval face with an age-softened jawline'
      : 'longer oval face with a calmer jawline',
    eyeConstructionHintEn: elderly
      ? 'narrower almond eyes with heavier lids'
      : 'narrower almond eyes with a calmer lid line',
    browHintEn: elderly
      ? 'defined arched brows with softened edges'
      : 'defined arched brows',
    noseMouthHintEn: elderly
      ? 'neat short nose with a firmer, age-softened mouth line'
      : 'neat short nose with a firmer mouth line',
    bodyFrameHintEn: elderly
      ? 'slightly elongated straight frame'
      : 'taller, straighter frame',
    ageBandHintEn: roleMaturity || 'adult',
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

function buildBiometricDescriptionState({
  evidence = {},
  draft = {},
  prior = {},
  fallbackPrior = {},
  priorIdentityTrustState = null,
  recurringMainAuthorityState = null,
  ownerName = '',
} = {}) {
  const priorText = normalizeText(prior?.biometric_description_en)
  const fallbackPriorText = normalizeText(fallbackPrior?.biometric_description_en)
  const draftText = normalizeText(draft?.biometric_description_en)
  const { slots: draftSlots, explicitFlags: draftExplicitFlags } = draftIdentitySlots(draft)
  const mergedSlots = mergeIdentitySlots(evidence, draft, prior)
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
  const lowEvidenceFloorSlots = buildLowEvidenceRecurringMainFloorSlots({
    ownerName,
    evidence,
    draft,
    roleMaturity,
  })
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
    ownedCoverageCount < 4
    && Object.keys(lowEvidenceFloorSlots).length > 0
    && !hasMinimumUsefulBiometricFloor(selectedSlots)
  ) {
    selectedSlots = applyMissingBiometricFloorSlots(selectedSlots, lowEvidenceFloorSlots)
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
    if (!hasMinimumUsefulBiometricFloor(finalSlots)) {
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
    ownedCoverageCount < 4
    && Object.keys(lowEvidenceFloorSlots).length > 0
    && !hasMinimumUsefulBiometricFloor(finalSlots)
  ) {
    finalSlots = applyMissingBiometricFloorSlots(finalSlots, lowEvidenceFloorSlots)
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

  return {
    sheet_biometric_description_en: renderDescription,
    sheet_grounded_biometric_en: groundedDescription,
    sheet_style_default_biometric_en: styleDefaultDescription,
    sheet_unknown_biometric_en: unknown,
    sheet_biometric_summary_en: summary || renderDescription,
    sheet_identity_summary_en: summary || renderDescription,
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

function extractPaletteFamily(value = '') {
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized) return ''
  if (/\b(pink|rose|coral|blush|red|magenta)\b/.test(normalized)) return 'warm_pink'
  if (/\b(cream|ivory|white|beige|linen|oat|sand)\b/.test(normalized)) return 'cream_neutral'
  if (/\b(blue|navy|indigo|cyan|teal)\b/.test(normalized)) return 'blue_family'
  if (/\b(green|olive|sage|forest|mint)\b/.test(normalized)) return 'green_family'
  if (/\b(brown|tan|camel|chocolate|wood)\b/.test(normalized)) return 'earth_brown'
  if (/\b(black|charcoal|gray|grey|silver)\b/.test(normalized)) return 'dark_neutral'
  if (/\b(pastel|muted|soft|warm)\b/.test(normalized)) return 'soft_warm'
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

function extractCastDifferentiationProfile(character = {}) {
  const biometricSlots = extractBiometricSlots(character?.biometric_description_en)
  const styleText = [
    character?.base_styling_core_en,
    character?.default_outfit_state_en,
    character?.styling_description_en,
    character?.sheet_base_styling_en,
    character?.sheet_styling_summary_en,
  ].filter(Boolean).join(' ')
  const anchorSlots = extractAnchorSlots(styleText)
  return {
    faceStructure: semanticBiometricFamily('faceStructureHintEn', biometricSlots.faceStructureHintEn),
    maturity: semanticBiometricFamily('ageBandHintEn', biometricSlots.ageBandHintEn),
    bodyFrame: semanticBiometricFamily('bodyFrameHintEn', biometricSlots.bodyFrameHintEn),
    silhouette: extractSilhouetteFamily(anchorSlots.silhouette || styleText),
    palette: extractPaletteFamily(anchorSlots.color || styleText),
  }
}

function castDifferentiatingAxes(left = {}, right = {}) {
  return ['faceStructure', 'maturity', 'bodyFrame', 'silhouette', 'palette']
    .filter((key) => Boolean(left[key] && right[key] && left[key] !== right[key]))
}

function castSharedAxes(left = {}, right = {}) {
  return ['faceStructure', 'maturity', 'bodyFrame', 'silhouette', 'palette']
    .filter((key) => Boolean(left[key] && right[key] && left[key] === right[key]))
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
      const totalDifferentiatingAxes = uniq([
        ...[...CORE_BIOMETRIC_SLOT_KEYS, 'ageBandHintEn']
          .filter((key) => biometricAxisDiffers(key, leftSlots[key], rightSlots[key])),
        ...castAxes,
      ]).length
      const sameFaceRisk = overlap >= SAME_FACE_OVERLAP_THRESHOLD && totalDifferentiatingAxes < DIFFERENTIATION_REVIEW_MIN_AXES
      matrix.push({
        pair: [normalizeText(left?.name), normalizeText(right?.name)],
        overlap,
        semanticOverlap: overlap,
        differentiatingAxes,
        castDifferentiatingAxes: castAxes,
        sharedCastAxes,
        siblingResemblanceAllowed: siblingResemblance && !sameFaceRisk,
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
  const recurringSilhouetteFallback = pickRecurringSilhouetteFallback(evidence)
  const removableLayers = mergeRemovableLayers(evidence, draft, prior)
  const priorSources = [prior?.base_styling_core_en, prior?.styling_description_en, prior?.default_outfit_state_en]
    .map((value) => sanitizeCharacterOwnedStylingText(stripTransientOuterwearClauses(value, removableLayers, evidence?.activationStateCandidates)))
    .filter(Boolean)
  const draftSources = [draft.base_styling_core_en, draft.styling_description_en, draft.default_outfit_state_en]
    .map((value) => sanitizeCharacterOwnedStylingText(stripTransientOuterwearClauses(value, removableLayers, evidence?.activationStateCandidates)))
    .filter(Boolean)
  const hair = pickAnchorClause(
    [evidence.stable_hair_hint_en, ...priorSources, ...draftSources],
    HAIR_RE,
    { rejectDirectorial: true, rejectOuterwear: true }
  )
  const silhouette = pickAnchorClause(
    [evidence.stable_silhouette_hint_en, recurringSilhouetteFallback, ...priorSources, ...draftSources],
    SILHOUETTE_RE,
    { rejectDirectorial: true }
  )
  const footwear = pickAnchorClause(
    [evidence.stable_footwear_hint_en, ...priorSources, ...draftSources],
    FOOTWEAR_RE,
    { rejectDirectorial: true }
  )

  const seedBaseCandidates = uniq([
    sanitizeCharacterOwnedStylingText(stripTransientOuterwearClauses(prior?.base_styling_core_en || prior?.styling_description_en, removableLayers, evidence?.activationStateCandidates)),
    sanitizeCharacterOwnedStylingText(stripTransientOuterwearClauses(draft.base_styling_core_en || draft.styling_description_en, removableLayers, evidence?.activationStateCandidates)),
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

  return cleanSentenceArtifacts(seedBase || rebuiltBase)
}

function hasUsefulBaseStylingLine(value = '') {
  const text = normalizeText(value)
  if (!text) return false
  if (GENERIC_STYLING_SUBSTITUTE_RE.test(text) && !STABLE_OUTFIT_FAMILY_RE.test(text) && !OUTERWEAR_RE.test(text)) return false
  const hair = HAIR_RE.test(text)
  const silhouette = SILHOUETTE_RE.test(text)
  const footwear = FOOTWEAR_RE.test(text)
  const wordCount = text.split(/\s+/).filter(Boolean).length
  const outerwearOnly = OUTERWEAR_RE.test(text) && !silhouette
  if (outerwearOnly) return false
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
  const priorBase = stripDirectorialClauses(stripTransientOuterwearClauses(
    prior?.base_styling_core_en || prior?.styling_description_en,
    removableLayers,
    evidence?.activationStateCandidates
  ))
  const priorDefault = normalizeNullableText(prior?.default_outfit_state_en)
  const cleanedPriorBase = sanitizeCharacterOwnedStylingText(priorBase)
  const cleanedPriorDefault = sanitizeCharacterOwnedStylingText(priorDefault)
  const cleanedBaseStyling = sanitizeCharacterOwnedStylingText(stripTransientOuterwearClauses(baseStyling, removableLayers, evidence?.activationStateCandidates))
  const cleanedDefaultOutfit = sanitizeCharacterOwnedStylingText(stripTransientOuterwearClauses(defaultOutfit, removableLayers, evidence?.activationStateCandidates))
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
    .slice(0, 2)
  const removableNote = removableDescriptions.length > 0
    ? `Primary removable layer${removableDescriptions.length > 1 ? 's' : ''}: ${removableDescriptions.map((value) => cleanArticlePrefix(value)).join('; ')}.`
    : ''

  const baseSentence = ensureSentence(cleanSentenceArtifacts(preferredBase))
  const wardrobeNotes = [defaultNote, removableNote].filter(Boolean).join(' ').trim()
  const groundedStylingAnchors = sanitizeCharacterOwnedStylingText(
    [evidence?.stable_hair_hint_en, evidence?.stable_silhouette_hint_en, evidence?.stable_footwear_hint_en]
      .filter(Boolean)
      .join('. ')
  )
  const groundedBase = pickBestStylingCandidate([
    groundedStylingAnchors,
    cleanedBaseStyling,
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
  }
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

function chooseDefaultOutfit(evidence = {}, draft = {}, prior = {}, characterName = '', scenes = [], baseDescription = '', aliases = []) {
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
    const normalized = cleanSentenceArtifacts(normalizeNullableText(value))
    if (!normalized) return ''
    if (ANTI_STATE_RE.test(normalized)) return ''
    if (!variantLooksDistinctFromBase(baseDescription, normalized)) return ''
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
    if (!variantLooksDistinctFromBase(baseDescription, candidate.description)) return false
    if (ANTI_STATE_RE.test(candidate.description)) return false
    if (OUTERWEAR_RE.test(candidate.description) && removableLayers.some((layer) => {
      const family = outerwearFamilyKey(layer?.description_en || layer?.layer_id || '')
      return family && containsNormalized(candidate.description, family)
    })) return false
    return candidate.sceneCount > 1 || candidate.evidenceCount > 1
  })

  if (eligibleCandidates.length === 1) return eligibleCandidates[0].description
  return ''
}

function removePropLikeLayers(candidates = []) {
  return candidates.filter((candidate) => {
    const description = normalizeText(candidate?.description_en || candidate?.layer_id)
    return description && !PROP_LIKE_LAYER_RE.test(description)
  })
}

function outerwearFamilyKey(value = '') {
  const normalized = normalizeText(value).toLowerCase()
  if (!normalized) return ''
  const match = normalized.match(OUTERWEAR_RE)
  return match ? match[1].toLowerCase() : ''
}

function isGenericOuterwearDescription(value = '') {
  const normalized = cleanArticlePrefix(value).toLowerCase()
  if (!normalized) return false
  const family = outerwearFamilyKey(normalized)
  if (!family) return false
  return normalized === family || normalized === `${family}.`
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
    const familyKey = outerwearFamilyKey(description || candidate?.layer_id || '')
    const key = slugify(description || candidate?.layer_id || familyKey || `layer_${index}`)
    if (byKey.has(key)) return
    if (familyKey) {
      const familyEntry = Array.from(byKey.entries()).find(([, layer]) => outerwearFamilyKey(layer.description_en || layer.layer_id) === familyKey)
      if (familyEntry) {
        const [existingKey, existingLayer] = familyEntry
        const currentIsGeneric = isGenericOuterwearDescription(description || candidate?.layer_id || '')
        const existingIsGeneric = isGenericOuterwearDescription(existingLayer.description_en || existingLayer.layer_id || '')
        const shouldReplace = existingIsGeneric && !currentIsGeneric
        byKey.set(existingKey, {
          ...existingLayer,
          layer_id: shouldReplace ? (normalizeText(candidate?.layer_id) || existingLayer.layer_id) : existingLayer.layer_id,
          description_en: shouldReplace ? description : existingLayer.description_en,
          category: normalizeText(candidate?.category) || existingLayer.category || 'outerwear',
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
      evidenceScenes: uniq([
        ...asArray(candidate?.evidenceScenes),
        ...asArray(candidate?.evidenceBlockIds).map((blockId) => `block_${blockId}`),
      ]),
    })
  })
  return Array.from(byKey.values())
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
    return !ANTI_STATE_RE.test(name) && !ANTI_STATE_RE.test(description)
  })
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
  const defaultOutfit = chooseDefaultOutfit(filteredEvidence, draft, prior, characterName, scenes, baseStyling, aliases)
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
  }))

  return {
    characters: applyCrossCharacterBiometricGuard(
      applyCrossCharacterContaminationGuard(characters, evidenceMap, existingCharacterPriors, scenes),
      evidenceMap,
      existingCharacterPriors,
      scenes
    ),
    places: asArray(evidenceAnalysis.places),
    props: asArray(evidenceAnalysis.props),
  }
}
