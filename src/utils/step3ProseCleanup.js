function normalizeText(value = '') {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
}

function normalizeComparableClause(value = '') {
  return normalizeText(value)
    .toLowerCase()
    .replace(/^(?:a|an|the)\s+/i, '')
    .replace(/\b(?:a|an|the)\b/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeAdjacentRepeatedTokens(value = '') {
  let text = normalizeText(value)
  for (let index = 0; index < 4; index += 1) {
    const previous = text
    text = text
      .replace(/\b([a-z][\w'-]*)\s+\1\b/gi, '$1')
      .replace(/\b(and|or|with|plus|then)\s+\1\b/gi, '$1')
      .replace(/\b((?:[a-z][\w'-]*\s+){1,12}[a-z][\w'-]*)(?:\s+\1\b)+/gi, '$1')
      .replace(/\s+/g, ' ')
      .trim()
    if (text === previous) break
  }
  return text
}

function cleanPunctuationSeams(value = '') {
  return normalizeAdjacentRepeatedTokens(value)
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,.;:!?])\1+/g, '$1')
    .replace(/,\s*([.;:!?])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\b(?:and|or|with|plus)\s*([.;:!?]|$)/gi, '$1')
    .replace(/(?:^|[.;:!?]\s+)(?:and|or|with|plus)\s+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[,.;:!?\s]+|[,;:\s]+$/g, '')
    .trim()
}

function splitSentenceClauses(value = '') {
  return normalizeText(value)
    .split(/(?<=[.!?;])\s+/g)
    .flatMap((sentence) => sentence.split(/\s*;\s*/g))
    .map((entry) => cleanPunctuationSeams(entry))
    .filter(Boolean)
}

function dedupeCommaSegments(clause = '') {
  const segments = normalizeText(clause)
    .split(/\s*,\s*/g)
    .map((entry) => cleanPunctuationSeams(entry))
    .filter(Boolean)
  if (segments.length <= 1) return cleanPunctuationSeams(clause)

  const seen = new Set()
  const kept = []
  segments.forEach((segment) => {
    const key = normalizeComparableClause(segment)
    if (!key) return
    if (seen.has(key)) return
    seen.add(key)
    kept.push(segment)
  })
  return cleanPunctuationSeams(kept.join(', '))
}

function dedupeSentenceClauses(value = '') {
  const clauses = splitSentenceClauses(value).map(dedupeCommaSegments)
  const seen = new Set()
  const kept = []
  clauses.forEach((clause) => {
    const key = normalizeComparableClause(clause)
    if (!key) return
    if (seen.has(key)) return
    seen.add(key)
    kept.push(clause)
  })
  return cleanPunctuationSeams(kept.join('. '))
}

export function normalizeStep3GeneratedProse(value = '') {
  const text = cleanPunctuationSeams(value)
  if (!text) return ''
  return dedupeSentenceClauses(text)
}

export function normalizeStep3ReviewDisplayProse(value = '') {
  return normalizeStep3GeneratedProse(value)
}
