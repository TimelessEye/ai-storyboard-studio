export const STEP3_LATIN_NAME_SURFACE_RE = /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?$/

const STEP3_LATIN_CHARACTER_ACTION_RE = /\b(?:stands?|waits?|wears?|holds?|carries?|walks?|hands?|slips?|keeps?|removes?|places?|looks?|meets?|takes?|puts?|kneels?|writes?|checks?|reaches?|unfolds?|points?|wipes?|leans?|rolls?|tucks?|moves?|leaves?|speaks?|inspects?|clips?|pulls?|bobs?|waddles?|shines?|turns?)\b/i
const STEP3_LATIN_CAST_CONTEXT_RE = /\b(?:character|person|woman|man|girl|boy|child|chief|doctor|teacher|student|worker|guard|officer|mascot|creature)\b/i

export function escapeRegExpLiteral(value = '') {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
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

export function hasStrongStep3CharacterCandidateEvidence(entry = {}, {
  normalizeSurface = (value) => String(value || '').trim(),
  normalizeKey = (value) => String(value || '').trim().toLowerCase(),
  existingAliasMap = new Map(),
  isRecurringRole = () => false,
  hasHumanReferenceContext = () => false,
  isHangulName = (value) => /^[가-힣]{2,4}$/u.test(String(value || '').trim()),
} = {}) {
  const label = normalizeSurface(entry?.label || entry?.name || entry?.rawLabel || '')
  const key = normalizeKey(label)
  if (!key) return false

  // Trusted existing/manual/prior aliases are stronger evidence than Title Case shape.
  if (existingAliasMap?.has?.(key)) return true

  const sourceTypes = Array.isArray(entry?.sourceTypes) ? entry.sourceTypes : []
  if (sourceTypes.includes('approved_prior_match')) return true
  if (isRecurringRole(key) || sourceTypes.includes('recurring_role_label')) return true

  if (STEP3_LATIN_NAME_SURFACE_RE.test(label)) {
    return hasStrongLatinCharacterContext(label, entry?.sampleMentions || [])
  }

  if (!isHangulName(label)) return false
  return hasHumanReferenceContext((entry?.sampleMentions || []).join(' '))
}

export function countStep3ScriptSceneLikeUnits(script = '', explicitSceneCount = 1) {
  const paragraphCount = (typeof script === 'string' ? script : '')
    .split(/\n\s*\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !/^scene\s+\d+/i.test(part))
    .length
  return Math.max(Number(explicitSceneCount) || 0, paragraphCount)
}
