function normalizeText(value = '') {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
}

function asArray(value) {
  return Array.isArray(value) ? value : []
}

function uniqByCodeAndMatch(issues = []) {
  const seen = new Set()
  const ordered = []
  issues.forEach((issue) => {
    const key = `${issue.code}:${normalizeText(issue.matchedText).toLowerCase()}`
    if (seen.has(key)) return
    seen.add(key)
    ordered.push(issue)
  })
  return ordered
}

function makeIssue({ code, severity, category, matchedText, message }) {
  return {
    code,
    severity,
    category,
    matchedText: normalizeText(matchedText),
    message,
  }
}

const PROP_OBJECT_RE = /\b(?:letter|bag|umbrella|photo|object|book|weapon|bouquet|bicycle|bike|phone|key|package|box|card)\b/i
const CARRIED_PROP_ACTION_RE = /\b(?:holding|holds|held|carrying|carries|carried|handing|hands|handed|pocketing|pockets|pocketed|dropping|drops|dropped|picking\s+up|picked\s+up|grabbing|grabs|grabbed|clutching|clutches|clutched|opening|opens|opened)\b/i
const PROP_LOCATION_RE = /\b(?:in|inside|from)\s+(?:her|his|their|the|a|an)?\s*(?:hand|hands|pocket|pockets|bag)\b/i
const WARDROBE_ITEM_RE = /\b(?:cardigan|coat|jacket|scarf|shawl|cloak|outerwear|apron|hoodie|blazer|vest|parka|hat|gloves|boots)\b/i
const WARDROBE_TRANSITION_RE = /\b(?:puts?\s+on|putting\s+on|takes?\s+off|taking\s+off|removes?|removing|grabs?|grabbing|continues?\s+wearing|keeps?\s+wearing|still\s+wears?|wearing\s+now|no\s+longer\s+wears?|without\s+(?:the|a|an)?\s*)\b/i
const HAIR_AXIS_RE = /\b(?:hair|bun|ponytail|braid|bob|bangs|fringe|waves?|curly|straight|layered)\b/i
const BASE_GARMENT_RE = /\b(?:dress|skirt|shirt|blouse|trousers|pants|uniform|robe|gown|silhouette|a-line|tailored|fitted|midi|maxi)\b/i
const PALETTE_RE = /\b(?:palette|colorway|cream|ivory|white|beige|pink|rose|red|magenta|blue|navy|indigo|teal|green|olive|forest|brown|black|gray|grey|silver|gold)\b/i
const TEMPORARY_STATE_RE = /\b(?:late-story|late story|temporary|scene-local|scene local|muddy|wet|soaked|torn|bloodied|damaged|battle-damaged|weathered|activated|activation-ready|transformed|variant)\b/i
const GENERIC_WEAK_RE = /\b(?:generic outfit|nice styling|simple outfit|unobserved|unknown|unspecified)\b/i

function splitBoundarySegments(value = '') {
  return normalizeText(value)
    .split(/[.;]+|,\s*/g)
    .map((entry) => normalizeText(entry))
    .filter(Boolean)
}

function severityForDestination(context = {}, clearAuthorityBleed = false) {
  const destination = normalizeText(context?.destination || context?.authorityDestination || '').toLowerCase()
  if (destination === 'authority' && clearAuthorityBleed) return 'block_authority'
  return clearAuthorityBleed ? 'review_warning' : 'heuristic_warning'
}

function hasCarriedPropBleed(value = '') {
  const text = normalizeText(value)
  if (!text || !PROP_OBJECT_RE.test(text)) return false
  return CARRIED_PROP_ACTION_RE.test(text) || PROP_LOCATION_RE.test(text)
}

function hasSceneWardrobeActionBleed(value = '') {
  const text = normalizeText(value)
  if (!text || !WARDROBE_ITEM_RE.test(text)) return false
  return WARDROBE_TRANSITION_RE.test(text)
}

function hasTemporaryStateBleed(value = '') {
  const text = normalizeText(value)
  if (!text || !TEMPORARY_STATE_RE.test(text)) return false
  return WARDROBE_ITEM_RE.test(text) || BASE_GARMENT_RE.test(text)
}

function analyzeSegment(segment = '', context = {}) {
  const issues = []
  const severity = severityForDestination(context, true)
  if (hasCarriedPropBleed(segment)) {
    issues.push(makeIssue({
      code: 'carried_prop_bleed',
      severity,
      category: 'carried_prop',
      matchedText: segment,
      message: 'Carried, handed, pocketed, or dropped props belong to scene continuity, not stable official styling.',
    }))
  }
  if (hasSceneWardrobeActionBleed(segment)) {
    issues.push(makeIssue({
      code: 'scene_action_bleed',
      severity,
      category: 'scene_action',
      matchedText: segment,
      message: 'Put-on, take-off, grab, or continuing-wear actions are scene/transition notes, not stable official styling.',
    }))
  }
  if (hasTemporaryStateBleed(segment)) {
    issues.push(makeIssue({
      code: 'temporary_state_bleed',
      severity,
      category: 'scene_state',
      matchedText: segment,
      message: 'Temporary or alternate continuity state should not be flattened into stable official styling.',
    }))
  }
  if (GENERIC_WEAK_RE.test(segment)) {
    issues.push(makeIssue({
      code: 'generic_weak_styling_signal',
      severity: 'heuristic_warning',
      category: 'quality_signal',
      matchedText: segment,
      message: 'Generic or placeholder styling language is a weak review signal and must not be treated as authority.',
    }))
  }
  return issues
}

function analyzeFlatteningRisk(text = '', context = {}) {
  const normalized = normalizeText(text)
  if (!normalized) return []
  const hasHair = HAIR_AXIS_RE.test(normalized)
  const hasBaseGarment = BASE_GARMENT_RE.test(normalized)
  const hasPalette = PALETTE_RE.test(normalized)
  const hasRemovable = WARDROBE_ITEM_RE.test(normalized)
  const hasProp = hasCarriedPropBleed(normalized)
  const hasAction = hasSceneWardrobeActionBleed(normalized)
  const hasState = hasTemporaryStateBleed(normalized) || TEMPORARY_STATE_RE.test(normalized)
  const axisCount = [hasHair, hasBaseGarment, hasPalette, hasRemovable, hasProp || hasAction, hasState].filter(Boolean).length
  const issues = []
  const severity = severityForDestination(context, true)
  if (axisCount >= 4 && hasBaseGarment && (hasProp || hasAction || hasState)) {
    issues.push(makeIssue({
      code: 'boundary_flattening_risk',
      severity,
      category: 'boundary_flattening',
      matchedText: normalized,
      message: 'Stable styling, removable/scene continuity, and prop/state details appear flattened into one authority-like sentence.',
    }))
  }
  if (hasRemovable && hasState && (hasHair || hasBaseGarment || hasPalette)) {
    issues.push(makeIssue({
      code: 'removable_variant_flattening_risk',
      severity,
      category: 'variant_boundary',
      matchedText: normalized,
      message: 'Removable or variant-state styling should stay separate unless an explicit active variant pointer selects it.',
    }))
  }
  return issues
}

export function analyzeAppearanceBoundaryText(text = '', context = {}) {
  const normalized = normalizeText(text)
  const segmentIssues = splitBoundarySegments(normalized).flatMap((segment) => analyzeSegment(segment, context))
  const flatteningIssues = analyzeFlatteningRisk(normalized, context)
  const issues = uniqByCodeAndMatch([...segmentIssues, ...flatteningIssues])
  return {
    issues,
    hasBlockAuthority: issues.some((issue) => issue.severity === 'block_authority'),
    hasReviewWarning: issues.some((issue) => issue.severity === 'review_warning'),
    hasHeuristicWarning: issues.some((issue) => issue.severity === 'heuristic_warning'),
  }
}

function isAuthorityBleedSegment(segment = '') {
  return hasCarriedPropBleed(segment)
    || hasSceneWardrobeActionBleed(segment)
    || hasTemporaryStateBleed(segment)
}

export function sanitizeAuthorityStylingText(text = '', context = {}) {
  const normalized = normalizeText(text)
  if (!normalized) return ''
  const segments = splitBoundarySegments(normalized)
  const kept = segments.filter((segment) => !isAuthorityBleedSegment(segment))
  if (kept.length === 0) return ''
  if (kept.length === segments.length) return normalized
  return kept.join(', ')
}

function candidateBoundaryText(candidate = {}) {
  const value = candidate?.value && typeof candidate.value === 'object' ? candidate.value : {}
  return [
    candidate?.views?.reviewSummary,
    candidate?.views?.warningText,
    value?.detailText,
    value?.reviewSummary,
    value?.styling,
    ...asArray(value?.removableLayerNotes),
    ...asArray(value?.variantNotes),
  ].map((entry) => normalizeText(entry)).filter(Boolean).join(', ')
}

const CODE_TO_REVIEW_LABEL = {
  carried_prop_bleed: 'carried_prop_in_styling',
  scene_action_bleed: 'scene_action_in_styling',
  temporary_state_bleed: 'scene_action_in_styling',
  boundary_flattening_risk: 'boundary_flattening_risk',
  removable_variant_flattening_risk: 'removable_variant_flattening_risk',
}

export function buildCreativeBoundaryDiagnostics(candidate = {}, context = {}) {
  const text = candidateBoundaryText(candidate)
  const analysis = analyzeAppearanceBoundaryText(text, {
    ...context,
    destination: 'creative_draft',
  })
  const reviewLabels = analysis.issues
    .map((issue) => CODE_TO_REVIEW_LABEL[issue.code])
    .filter(Boolean)
  const approvalBlockers = reviewLabels.length > 0
    ? Array.from(new Set(['boundary_review_required', ...reviewLabels]))
    : []
  const evidenceLabels = Array.from(new Set(reviewLabels))
  const warningText = approvalBlockers.length > 0
    ? `Boundary review required: ${reviewLabels.join(', ')}.`
    : ''
  return {
    issues: analysis.issues,
    approvalBlockers,
    evidenceLabels,
    warningText,
  }
}
