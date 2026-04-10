function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function buildPropReferenceCandidates(prop) {
  return [prop?.prop_id, prop?.name, ...(Array.isArray(prop?.aliases) ? prop.aliases : [])]
    .map((value) => normalizeText(value).toLowerCase())
    .filter(Boolean)
}

function buildPropReferenceIndex(props = []) {
  const index = new Map()

  props.forEach((prop) => {
    const propId = normalizeText(prop?.prop_id)
    if (!propId) return

    buildPropReferenceCandidates(prop).forEach((candidate) => {
      const matches = index.get(candidate) || new Set()
      matches.add(propId)
      index.set(candidate, matches)
    })
  })

  return index
}

export function matchesSceneCandidate(text, candidate) {
  const normalizedText = normalizeText(text)
  const normalizedCandidate = normalizeText(candidate)
  if (!normalizedText || !normalizedCandidate) return false

  if (/^[\x00-\x7F]+$/.test(normalizedCandidate)) {
    return new RegExp(`\\b${escapeRegExp(normalizedCandidate)}\\b`, 'i').test(normalizedText)
  }

  return normalizedText.includes(normalizedCandidate)
}

export function analyzeSceneTextEncoding(text) {
  const normalized = normalizeText(text)
  if (!normalized) {
    return {
      suspect: false,
      reason: '',
    }
  }

  const replacementCount = (normalized.match(/\uFFFD/g) || []).length
  const placeholderCount = (normalized.match(/\?(?=[^\s!?])/g) || []).length
  const hangulCount = (normalized.match(/[\uAC00-\uD7A3]/g) || []).length
  const suspiciousLatinCount = (normalized.match(/[ÃÂÐÑØÞßæøåœ€™¢£¤¥]/g) || []).length

  if (replacementCount > 0) {
    return {
      suspect: true,
      reason: 'replacement_characters',
    }
  }

  if (placeholderCount >= 2) {
    return {
      suspect: true,
      reason: 'placeholder_mojibake',
    }
  }

  if (suspiciousLatinCount >= 2) {
    return {
      suspect: true,
      reason: 'latin1_mojibake',
    }
  }

  return {
    suspect: false,
    reason: '',
  }
}

export function analyzePhysicalInteractions(physicalInteractions = [], props = []) {
  const referenceIndex = buildPropReferenceIndex(props)

  return (Array.isArray(physicalInteractions) ? physicalInteractions : []).map((interaction, index) => {
    const rawTargetId = normalizeText(interaction?.target_id)
    const candidatePropIds = rawTargetId
      ? Array.from(referenceIndex.get(rawTargetId.toLowerCase()) || [])
      : []

    return {
      index,
      interaction,
      rawTargetId,
      canonicalPropId: candidatePropIds.length === 1 ? candidatePropIds[0] : '',
      ambiguous: candidatePropIds.length > 1,
      candidatePropIds,
    }
  })
}
