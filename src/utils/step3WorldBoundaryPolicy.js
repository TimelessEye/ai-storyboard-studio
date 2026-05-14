const WEARABLE_CONTEXT_RE = /\b(wears?|wearing|worn|puts?\s+on|putting\s+on|takes?\s+off|taking\s+off|no\s+longer\s+wearing|removes?|removed|dons?|donning)\b/i
const STRONG_HANDLED_CONTEXT_RE = /\b(carries|carrying|carried|holds?|holding|held|opens?|opening|opened|studies|studying|studied|hands?|handing|handed|pockets?|pocketed|drops?|dropped|places?|placing|placed|sets?|setting|set\s+down)\b/i
const WEAK_CONTAINER_CONTEXT_RE = /\b(wraps?|wrapping|wrapped|keeps?|keeping|kept|clips?|clipped)\b/i
const LOW_PRIORITY_ROLE_RE = /(?:^|[_\s-])(?:holder|accessory|surface|dressing|wardrobe|wearable|costume)(?:$|[_\s-])/i
const WEARABLE_ROLE_RE = /(?:^|[_\s-])(?:wearable|costume|wardrobe)(?:$|[_\s-])/i
const HANDLED_ROLE_RE = /(?:^|[_\s-])(?:handled_prop|persistent_prop|handled|persistent)(?:$|[_\s-])/i
const EQUIPMENT_ROLE_RE = /(?:^|[_\s-])(?:equipment|weapon|tool)(?:$|[_\s-])/i
const RELATION_ROLE_RE = /(?:^|[_\s-])(?:holder|container|accessory|relation|placement)(?:$|[_\s-])/i
const SET_ROLE_RE = /(?:^|[_\s-])(?:surface|dressing|set|structure)(?:$|[_\s-])/i
const WORLD_ENTITY_DIAGNOSTIC_ROLES = new Set([
  'location_anchor',
  'set_piece_or_structure',
  'handled_prop',
  'set_dressing',
  'animal_creature',
  'faction_group',
  'wardrobe_or_worn_equipment',
  'carried_equipment_or_weapon',
  'relation_state',
  'commentary_or_non_story_world',
])

function normalizeBoundaryToken(value = '') {
  return String(value || '')
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function compactBoundaryBlockIds(values = [], limit = 8) {
  return (Array.isArray(values) ? values : [])
    .map((value) => Number(value))
    .filter((value, index, array) => Number.isInteger(value) && value >= 0 && array.indexOf(value) === index)
    .slice(0, limit)
}

export function buildWorldEvidenceBlockTextMap(sceneBoundedEvidencePackets = []) {
  const blockTextById = new Map()
  ;(Array.isArray(sceneBoundedEvidencePackets) ? sceneBoundedEvidencePackets : []).forEach((packet) => {
    const packetText = typeof packet?.text === 'string' ? packet.text : ''
    const matches = packetText.matchAll(/\[(\d+)\]\s*([\s\S]*?)(?=\s*\[\d+\]\s*|$)/g)
    for (const match of matches) {
      const blockId = Number(match[1])
      const text = typeof match[2] === 'string' ? match[2].trim() : ''
      if (Number.isInteger(blockId) && text) blockTextById.set(blockId, text)
    }
  })
  return blockTextById
}

export function candidateNameTokens(value = '') {
  return normalizeBoundaryToken(value)
    .split('_')
    .filter((token) => token.length >= 3 && !['the', 'and', 'with', 'over', 'under'].includes(token))
}

export function clauseMentionsCandidate(clause = '', name = '') {
  const lowered = String(clause || '').toLowerCase()
  const normalizedName = String(name || '').trim().toLowerCase()
  if (!lowered || !normalizedName) return false
  if (lowered.includes(normalizedName)) return true
  const tokens = candidateNameTokens(name)
  return tokens.length > 0 && tokens.every((token) => lowered.includes(token))
}

export function worldPropEvidenceClauses(prop = {}, blockTextById = new Map()) {
  const sourceBlockIds = compactBoundaryBlockIds(prop?.sourceBlockIds, 8)
  return sourceBlockIds.flatMap((blockId) => {
    const text = blockTextById.get(blockId) || ''
    return text
      .split(/[.;]+|,\s+|\s+\band\b\s+|\s+\bwhile\b\s+/i)
      .map((clause) => clause.trim())
      .filter((clause) => clause && clauseMentionsCandidate(clause, prop?.name || ''))
  })
}

export function classifyWorldPropCandidate(prop = {}, blockTextById = new Map()) {
  const role = typeof prop?.propRole === 'string' ? prop.propRole.trim().toLowerCase() : ''
  const actionEvidence = typeof prop?.actionEvidence === 'string' ? prop.actionEvidence.trim().toLowerCase() : ''
  const clauses = worldPropEvidenceClauses(prop, blockTextById)
  const contextText = [role, actionEvidence, ...clauses].join(' ')
  const strongHandled = STRONG_HANDLED_CONTEXT_RE.test(contextText) || HANDLED_ROLE_RE.test(role)
  const weakHandled = WEAK_CONTAINER_CONTEXT_RE.test(contextText)
  const wearable = WEARABLE_CONTEXT_RE.test(contextText) || WEARABLE_ROLE_RE.test(role)
  const lowPriority = LOW_PRIORITY_ROLE_RE.test(role)
  const recurring = compactBoundaryBlockIds(prop?.sourceBlockIds, 8).length > 1 || clauses.length > 1
  const handled = strongHandled
    || (weakHandled && HANDLED_ROLE_RE.test(role) && recurring && !wearable)
  const reviewOnly = lowPriority && !HANDLED_ROLE_RE.test(role)
  return {
    clauses,
    handled,
    wearable,
    lowPriority,
    recurring,
    wearableOnly: wearable && !handled,
    reviewOnly,
  }
}

export function scoreWorldPropCandidate(prop = {}, boundaryRole = {}) {
  let score = 0
  if (boundaryRole.handled) score += 20
  if (boundaryRole.recurring) score += 5
  if (boundaryRole.lowPriority) score -= 4
  if (boundaryRole.wearableOnly) score -= 50
  if (boundaryRole.reviewOnly) score -= 20
  score += Math.min(4, candidateNameTokens(prop?.name || '').length)
  return score
}

export function filterAndRankWorldPropCandidates(props = [], blockTextById = new Map(), { limit = 2 } = {}) {
  return (Array.isArray(props) ? props : [])
    .map((prop, index) => {
      const boundaryRole = classifyWorldPropCandidate(prop, blockTextById)
      return {
        prop,
        index,
        boundaryRole,
        score: scoreWorldPropCandidate(prop, boundaryRole),
      }
    })
    .filter((entry) => {
      const name = typeof entry.prop?.name === 'string' ? entry.prop.name.trim() : ''
      return name && entry.boundaryRole.handled && !entry.boundaryRole.wearableOnly && !entry.boundaryRole.reviewOnly
    })
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, limit)
}

function compactBoundaryArray(values = [], limit = 8) {
  return [...new Set((Array.isArray(values) ? values : []).filter((value) => value !== undefined && value !== null && value !== ''))].slice(0, limit)
}

function compactBoundaryText(value = '', limit = 220) {
  const text = String(value || '').replace(/\s+/g, ' ').trim()
  if (!text || text.length <= limit) return text
  return `${text.slice(0, Math.max(0, limit - 3)).trim()}...`
}

function normalizeDiagnosticRole(value = '') {
  const normalized = String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_')
  return WORLD_ENTITY_DIAGNOSTIC_ROLES.has(normalized) ? normalized : ''
}

function inferRejectedPropDiagnosticRole(prop = {}, boundaryRole = {}) {
  const roleText = [
    prop?.candidateRole,
    prop?.propRole,
    prop?.asset_type,
  ].filter(Boolean).join(' ')
  const explicitRole = normalizeDiagnosticRole(prop?.candidateRole || prop?.propRole || '')
  if (explicitRole && explicitRole !== 'handled_prop') return explicitRole
  if (boundaryRole.wearableOnly) return 'wardrobe_or_worn_equipment'
  if (RELATION_ROLE_RE.test(roleText)) return 'relation_state'
  if (SET_ROLE_RE.test(roleText)) return 'set_dressing'
  if (EQUIPMENT_ROLE_RE.test(roleText)) return 'carried_equipment_or_weapon'
  if (boundaryRole.lowPriority) return 'set_dressing'
  return boundaryRole.handled ? 'handled_prop' : 'relation_state'
}

function rejectedPropKey(prop = {}) {
  return [
    normalizeBoundaryToken(prop?.prop_id || ''),
    normalizeBoundaryToken(prop?.name || ''),
    compactBoundaryBlockIds(prop?.sourceBlockIds || prop?.evidenceBlockIds || [], 8).join(','),
  ].join(':')
}

export function buildWorldEntityCandidatesFromRejectedProps(props = [], materializedEntries = [], blockTextById = new Map(), { limit = 18 } = {}) {
  const materializedKeys = new Set((Array.isArray(materializedEntries) ? materializedEntries : [])
    .map((entry) => rejectedPropKey(entry?.prop || entry))
    .filter((key) => key.replace(/:/g, '')))
  const candidates = []
  ;(Array.isArray(props) ? props : []).forEach((prop, index) => {
    const propKey = rejectedPropKey(prop)
    if (!propKey.replace(/:/g, '') || materializedKeys.has(propKey)) return
    const name = String(prop?.name || '').trim()
    const sourceBlockIds = compactBoundaryBlockIds(prop?.sourceBlockIds || prop?.evidenceBlockIds || [], 8)
    if (!name || sourceBlockIds.length === 0) return
    const boundaryRole = classifyWorldPropCandidate(prop, blockTextById)
    const candidateRole = inferRejectedPropDiagnosticRole(prop, boundaryRole)
    const clauses = boundaryRole.clauses || []
    candidates.push({
      id: `world_rejected_prop_${String(index + 1).padStart(3, '0')}`,
      label: name,
      normalizedLabel: normalizeBoundaryToken(name),
      candidateRole,
      reviewStatus: candidateRole === 'handled_prop' ? 'review_candidate' : 'diagnostic_only',
      reason: boundaryRole.wearableOnly
        ? 'wardrobe_or_worn_item_blocked_from_final_props'
        : (candidateRole === 'handled_prop'
          ? 'prop_candidate_preserved_after_final_prop_gate'
          : 'non_final_world_candidate_preserved_after_prop_gate'),
      evidenceSummary: compactBoundaryText(prop?.actionEvidence || prop?.evidenceSummary || clauses[0] || prop?.description_en || ''),
      sourceBlockIds,
      sceneIds: compactBoundaryArray(prop?.sceneIds || [], 6),
      referencedCharacterIds: compactBoundaryArray(prop?.referencedCharacterIds || [], 6),
      relationType: candidateRole === 'relation_state' ? 'holder_or_placement_relation' : '',
      confidence: 0.65,
      sourcePass: prop?.sourcePass || 'pass_1b_world_evidence',
      route: 'world_prop_gate_review_diagnostics',
    })
  })
  return candidates.slice(0, limit)
}
