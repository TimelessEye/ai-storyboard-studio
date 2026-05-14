const DEFAULT_WORLD_EVIDENCE_PACKET_LIMITS = {
  maxScenes: 8,
  maxBlocksPerScene: 8,
  maxCharsPerScene: 900,
  maxKnownCharacters: 8,
  maxHintsPerScene: 8,
}
const WORLD_EVIDENCE_MINIMAL_RETRY_PLACE_LIMIT = 6
const WORLD_ENTITY_CANDIDATE_LIMIT = 24
const WORLD_ENTITY_CANDIDATE_ROLES = new Set([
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

function compactText(value = '') {
  return String(value || '').replace(/\s+/g, ' ').trim()
}

function capText(value = '', limit = 900) {
  const text = compactText(value)
  if (!text || text.length <= limit) return text
  return `${text.slice(0, Math.max(0, limit - 3)).trim()}...`
}

function normalizeToken(value = '') {
  return compactText(value).toLowerCase()
}

function compactArray(values = [], limit = 8) {
  return [...new Set((Array.isArray(values) ? values : []).filter((value) => value !== undefined && value !== null && value !== ''))].slice(0, limit)
}

function compactBlockIds(values = [], limit = 8) {
  return [...new Set((Array.isArray(values) ? values : [])
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value >= 0))]
    .sort((left, right) => left - right)
    .slice(0, limit)
}

function compactSceneIds(values = [], limit = 6) {
  return compactArray((Array.isArray(values) ? values : []).map((value) => compactText(value)).filter(Boolean), limit)
}

function compactWorldRole(value = '') {
  const role = compactText(value).toLowerCase()
  return WORLD_ENTITY_CANDIDATE_ROLES.has(role) ? role : ''
}

function compactWorldTraceFields(candidate = {}, {
  defaultSourcePass = 'pass_1b_world_evidence',
  defaultRoute = 'world_evidence_full',
} = {}) {
  return {
    sceneIds: compactSceneIds(candidate?.sceneIds, 6),
    sourceBlockIds: compactBlockIds(candidate?.sourceBlockIds || candidate?.evidenceBlockIds, 8),
    sourcePass: compactText(candidate?.sourcePass || defaultSourcePass),
    route: compactText(candidate?.route || defaultRoute),
  }
}

function compactWorldEntityCandidate(candidate = {}, index = 0) {
  const label = compactText(candidate?.label || candidate?.name || candidate?.entityName || '')
  const candidateRole = compactWorldRole(candidate?.candidateRole || candidate?.entityType || candidate?.category || '')
  const trace = compactWorldTraceFields(candidate, {
    defaultSourcePass: 'pass_1b_world_evidence',
    defaultRoute: 'world_diagnostics_full',
  })
  if (!label || !candidateRole || trace.sourceBlockIds.length === 0) return null
  return {
    id: compactText(candidate?.id || `world_entity_${String(index + 1).padStart(3, '0')}`),
    label,
    normalizedLabel: normalizeToken(candidate?.normalizedLabel || label),
    candidateRole,
    reviewStatus: compactText(candidate?.reviewStatus || 'diagnostic_only'),
    reason: capText(candidate?.reason || candidate?.evidenceSummary || '', 180),
    evidenceSummary: capText(candidate?.evidenceSummary || candidate?.sampleText || '', 220),
    confidence: Number.isFinite(candidate?.confidence) ? Math.max(0, Math.min(1, candidate.confidence)) : 0,
    referencedCharacterIds: compactArray(candidate?.referencedCharacterIds || [], 6),
    relationType: compactText(candidate?.relationType || ''),
    ...trace,
  }
}

function compactWorldPlace(place = {}, traceDefaults = {}) {
  const trace = compactWorldTraceFields(place, traceDefaults)
  return {
    name: typeof place?.name === 'string' ? place.name.trim() : '',
    description_en: typeof place?.description_en === 'string' ? place.description_en.trim() : '',
    referencedCharacterIds: compactArray(place?.referencedCharacterIds, 6),
    referencedPropIds: compactArray(place?.referencedPropIds, 8),
    candidateRole: compactWorldRole(place?.candidateRole || 'location_anchor') || 'location_anchor',
    evidenceSummary: capText(place?.evidenceSummary || '', 180),
    ...trace,
  }
}

export function compactWorldLocationEvidencePayload(parsed = {}) {
  return {
    places: (Array.isArray(parsed?.places) ? parsed.places : []).map((place) => (
      compactWorldPlace(place, {
        defaultSourcePass: 'pass_1b_world_locations',
        defaultRoute: 'world_locations_full',
      })
    )).filter((place) => place.name),
    props: [],
    worldEntityCandidates: [],
  }
}

export function compactWorldEvidencePayload(parsed = {}) {
  return {
    places: (Array.isArray(parsed?.places) ? parsed.places : []).map((place) => {
      return compactWorldPlace(place)
    }).filter((place) => place.name),
    props: (Array.isArray(parsed?.props) ? parsed.props : []).map((prop) => {
      const trace = compactWorldTraceFields(prop, {
        defaultSourcePass: 'pass_1b_world_evidence',
        defaultRoute: 'world_diagnostics_full',
      })
      const propRole = compactText(prop?.propRole || prop?.candidateRole || '')
      return {
        prop_id: typeof prop?.prop_id === 'string' ? prop.prop_id.trim() : '',
        name: typeof prop?.name === 'string' ? prop.name.trim() : '',
        description_en: typeof prop?.description_en === 'string' ? prop.description_en.trim() : '',
        asset_type: typeof prop?.asset_type === 'string' ? prop.asset_type.trim() : 'prop',
        visual_content: typeof prop?.visual_content === 'string' ? prop.visual_content.trim() : '',
        semantic_note_en: typeof prop?.semantic_note_en === 'string' ? prop.semantic_note_en.trim() : '',
        referencedCharacterIds: compactArray(prop?.referencedCharacterIds, 6),
        ownerName: typeof prop?.ownerName === 'string' ? prop.ownerName.trim() : '',
        propRole,
        actionEvidence: capText(prop?.actionEvidence || prop?.evidenceSummary || '', 220),
        candidateRole: compactWorldRole(prop?.candidateRole || propRole || 'handled_prop') || 'handled_prop',
        evidenceSummary: capText(prop?.evidenceSummary || '', 180),
        ...trace,
      }
    }).filter((prop) => prop.name),
    worldEntityCandidates: (Array.isArray(parsed?.worldEntityCandidates) ? parsed.worldEntityCandidates : [])
      .map(compactWorldEntityCandidate)
      .filter(Boolean)
      .slice(0, WORLD_ENTITY_CANDIDATE_LIMIT),
  }
}

function getSceneBlockIds(scene = {}, blocks = [], maxBlocksPerScene = 8) {
  const sourceBlocks = Array.isArray(blocks) ? blocks : []
  const start = Number.isInteger(scene?.start_block_index) ? scene.start_block_index : 0
  const end = Number.isInteger(scene?.end_block_index) ? scene.end_block_index : start
  const blockIds = []
  for (let index = Math.max(0, start); index <= Math.min(sourceBlocks.length - 1, end); index += 1) {
    blockIds.push(index)
    if (blockIds.length >= maxBlocksPerScene) break
  }
  return blockIds
}

function chunkScriptLikeStep3(script = '') {
  return String(script || '')
    .split(/\n|(?<=[.?!。])\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
}

const SCENE_LABEL_PREFIX_RE = /^(scene\s+\d+)\b[\s:.)-]*/i
const ENUMERATED_LABEL_PREFIX_RE = /^((?:\d+|[A-Z])\.)(?:\s+|$)/i
const STORY_ACTION_RE = /\b(?:is|are|was|were|be|being|been|wears?|worn|takes?|puts?|removes?|carries?|holds?|opens?|studies?|waits?|stands?|walks?|meets?|leaves?|enters?|looks?|keeps?|stays?|hangs?|places?|drops?|hands?|pockets?)\b/i
const WORLD_PACKET_PLACE_CUE_RE = /(?:\b(?:room|hallway|aisle|landing|rooftop|field|valley|camp|army|armies|forces?|battlefield|street|road|path|forest|river|shore|deck|dock|village|palace|courtyard|market|school|hospital)\b|장소|공간|곳|방|집|길목|길\s*(?:위|아래|옆|앞|뒤|로|에|에서|을)|거리|골목|들판|벌판|숲|산속|산길|산\s*(?:위|아래|속|길|에|에서|으로)|강가|강변|강둑|바다|호수|골짜기|계곡|전쟁터|전장|진을\s*쳤|진으로|진영|군대|백성|마을|왕궁|뜰|광장|시장|교실|병실|옥상|계단)/iu
const WORLD_PACKET_PLACE_CUE_CATEGORY_PATTERNS = [
  ['generic_place', /(?:\b(?:room|hallway|aisle|landing|rooftop)\b|장소|공간|곳|방|집|교실|병실|옥상|계단)/iu],
  ['path_or_street', /(?:\b(?:street|road|path)\b|길목|길\s*(?:위|아래|옆|앞|뒤|로|에|에서|을)|거리|골목)/iu],
  ['field_or_plain', /(?:\bfield\b|들판|벌판)/iu],
  ['terrain_or_valley', /(?:\bvalley\b|골짜기|계곡|산속|산길|산\s*(?:위|아래|속|길|에|에서|으로))/iu],
  ['camp_or_encampment', /(?:\b(?:camp|army|armies|forces?|encamp(?:ed|ment)?)\b|진을\s*쳤|진으로|진영|군대|백성)/iu],
  ['battle_site', /(?:\bbattlefield\b|전쟁터|전장)/iu],
  ['water_or_shore', /(?:\b(?:river|shore|deck|dock)\b|강가|강변|강둑|바다|호수)/iu],
  ['settlement_or_building', /(?:\b(?:village|palace|courtyard|market|school|hospital)\b|마을|왕궁|뜰|광장|시장)/iu],
]
const WORLD_PACKET_CAMP_PAIR_CUE_RE = /(?:\b(?:camp|army|armies|forces?|encamp(?:ed|ment)?)\b|진을\s*쳤|진으로|진영|군대|백성)/iu
const WORLD_ANIMAL_CREATURE_REVIEW_RE = /\b(?:sheep|livestock|herd|lion|bear|wolf|creature|animal)\b|(?:양|사자|곰|가축|짐승|동물)/giu
const WORLD_ACTION_OBJECT_RE = /\b(?:carries|carrying|carried|holds?|holding|held|opens?|opening|opened|studies|studying|studied|hands?|handing|handed|places?\s+down|placing\s+down|puts?\s+down|putting\s+down|set\s+down|sets?\s+down|setting\s+down|places?|placing|placed|puts?|putting|sets?|setting|drops?|dropped|pockets?|pocketed|keeps?|keeping|kept|clips?|clipped|wraps?|wrapped|wrapping)\b(?!\s+(?:of|in|inside|on|under|over|to|from|with|while|before|after|and)\b)\s+(?:a|an|the|his|her|their|its)?\s*([^.;,]+?)(?=\s+(?:down|in|inside|on|under|over|to|from|with|while|before|after|and|clipped|wrapped|open|closed)\b|[.;,]|$)/giu
const WORLD_KOREAN_ACTION_OBJECT_RE = /([\uAC00-\uD7A3A-Za-z0-9\s]+?)(?:\uC744|\uB97C)?\s*(?:\uCC59\uACBC|\uB4E4\uACE0|\uC7A1\uACE0|\uC5F4\uACE0|\uB193\uACE0|\uAC74\uB137|\uC8FC\uC6E0|\uAEBC\uB0C8)[\uAC00-\uD7A3]*/giu
const WORLD_RELATION_TARGET_RE = /\b(?:in|on|inside|under|to)\s+(?:a|an|the|his|her|their|its)?\s*([^.;,]+?)(?=\s+(?:while|before|after|and|as|with|in|on|under|inside|to|from)\b|[.;,]|$)/giu
const WORLD_WARDROBE_RE = /\b(?:wears?|wearing|worn|puts?\s+on|putting\s+on|takes?\s+off|taking\s+off|no\s+longer\s+wearing|dons?|donning)\s+(?:a|an|the|his|her|their|its)?\s*([^.;,]+?)(?=\s+(?:over|under|before|after|while|and|in|on|to|from)\b|[.;,]|$)/giu
const WORLD_WARDROBE_REMOVAL_RE = /\b(?:removes?|removing|removed)\s+(?:a|an|the|his|her|their|its)?\s*([^.;,]+?)(?=\s+(?:over|under|before|after|while|and|in|on|to|from)\b|[.;,]|$)/giu
const WORLD_CANDIDATE_TRAILING_RE = /\b(?:both|one|two|his|her|their|its|left|right|own)$/i
const WORLD_CANDIDATE_LEADING_RELATION_RE = /^(?:of|to|from|in|inside|on|under|over|with|while|before|after|and)\b/i
const WORLD_CANDIDATE_LEADING_DETERMINER_RE = /^(?:a|an|the|his|her|their|its)\s+/i
const WORLD_GENERIC_NON_ENTITY_RE = /^(?:it|itself|thing|anything|something|everything|nothing|someone|somebody|anyone|anybody|both|one|two)$/i
const WORLD_ACTION_PREFIX_RE = /\b(?:carries|carrying|carried|holds?|holding|held|opens?|opening|opened|studies|studying|studied|hands?|handing|handed|places?\s+down|placing\s+down|puts?\s+down|putting\s+down|set\s+down|sets?\s+down|setting\s+down|places?|placing|placed|puts?|putting|sets?|setting|drops?|dropped|pockets?|pocketed|keeps?|keeping|kept|clips?|clipped|wraps?|wrapped|wrapping)\b/i
const WORLD_WARDROBE_CONTEXT_RE = /\b(?:wears?|wearing|worn|puts?\s+on|putting\s+on|takes?\s+off|taking\s+off|no\s+longer\s+wearing|dons?|donning)\b/i
const WORLD_WARDROBE_ITEM_CONTEXT_RE = /\b(?:cardigan|coat|jacket|rain\s+shell|scarf|shawl|cloak|outerwear|apron|hoodie|sweater|blazer|vest|parka|hat|gloves|boots|dress|shirt|blouse|skirt|trousers|pants|jeans|uniform)\b|\uCF54\uD2B8|\uCE74\uB514\uAC74|\uAC00\uB514\uAC74|\uC7AC\uD0B7|\uC790\uCF13|\uC6D0\uD53C\uC2A4|\uB4DC\uB808\uC2A4|\uCE58\uB9C8|\uC154\uCE20|\uBE14\uB77C\uC6B0\uC2A4|\uC2A4\uC6E8\uD130|\uC870\uB07C/iu

function isLikelyStandaloneHeading(value = '') {
  const text = compactText(value)
  if (!text) return false
  if (/[.?!。]$/.test(text)) return false
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0 || words.length > 5) return false
  return !STORY_ACTION_RE.test(text)
}

function analyzeSceneLikeChunk(value = '') {
  const text = compactText(value)
  if (!text) return { evidenceText: '', contextLabel: '', headingOnly: true }

  const sceneMatch = text.match(SCENE_LABEL_PREFIX_RE)
  if (sceneMatch) {
    const contextLabel = compactText(sceneMatch[1])
    const rest = compactText(text.slice(sceneMatch[0].length))
    return { evidenceText: rest, contextLabel, headingOnly: !rest }
  }

  const enumeratedMatch = text.match(ENUMERATED_LABEL_PREFIX_RE)
  if (enumeratedMatch) {
    const rest = compactText(text.slice(enumeratedMatch[0].length))
    if (!rest) return { evidenceText: '', contextLabel: compactText(enumeratedMatch[1]), headingOnly: true }
    if (isLikelyStandaloneHeading(rest)) return { evidenceText: '', contextLabel: rest, headingOnly: true }
    return { evidenceText: rest, contextLabel: compactText(enumeratedMatch[1]), headingOnly: false }
  }

  if (isLikelyStandaloneHeading(text)) return { evidenceText: '', contextLabel: text, headingOnly: true }
  return { evidenceText: text, contextLabel: '', headingOnly: false }
}

function evidenceTextForBlock(value = '', stripHeadingText = false) {
  if (!stripHeadingText) return compactText(value)
  return analyzeSceneLikeChunk(value).evidenceText
}

function buildParagraphSceneLikeUnits(script = '', blocks = [], sourceScene = {}) {
  const sourceBlocks = Array.isArray(blocks) ? blocks : []
  const paragraphs = String(script || '')
    .split(/\n\s*\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
  if (paragraphs.length <= 1 || sourceBlocks.length === 0) return []

  const units = []
  let pendingContextLabels = []
  let cursor = Number.isInteger(sourceScene?.start_block_index) ? Math.max(0, sourceScene.start_block_index) : 0
  const maxEnd = Number.isInteger(sourceScene?.end_block_index)
    ? Math.min(sourceBlocks.length - 1, sourceScene.end_block_index)
    : sourceBlocks.length - 1

  paragraphs.forEach((paragraph, index) => {
    const paragraphBlocks = chunkScriptLikeStep3(paragraph)
    if (paragraphBlocks.length === 0 || cursor > maxEnd) return
    const evidenceBlockIds = []
    const headingBlockIds = []
    const contextLabels = []
    for (let offset = 0; offset < paragraphBlocks.length && cursor <= maxEnd; offset += 1) {
      const blockId = cursor
      const chunkAnalysis = analyzeSceneLikeChunk(paragraphBlocks[offset])
      if (chunkAnalysis.contextLabel) contextLabels.push(chunkAnalysis.contextLabel)
      if (chunkAnalysis.headingOnly) headingBlockIds.push(blockId)
      else evidenceBlockIds.push(blockId)
      cursor += 1
    }
    if (evidenceBlockIds.length === 0) {
      pendingContextLabels = compactArray([...pendingContextLabels, ...contextLabels], 8)
      return
    }
    const sourceSceneId = compactText(sourceScene?.id || 'step3_scene_1')
    units.push({
      id: `${sourceSceneId}_unit_${index + 1}`,
      sourceSceneId,
      blockIds: evidenceBlockIds,
      headingBlockIds,
      contextLabels: compactArray([...pendingContextLabels, ...contextLabels], 8),
      stripHeadingText: true,
    })
    pendingContextLabels = []
  })

  return units.length > 1 ? units : []
}

function buildScriptOnlySceneLikeUnits(script = '') {
  const paragraphs = String(script || '')
    .split(/\n\s*\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
  const sourceParts = paragraphs.length > 1 ? paragraphs : chunkScriptLikeStep3(script)
  const units = []
  let pendingContextLabels = []
  sourceParts.forEach((part, index) => {
    const chunkAnalysis = analyzeSceneLikeChunk(part)
    if (chunkAnalysis.contextLabel) pendingContextLabels = compactArray([...pendingContextLabels, chunkAnalysis.contextLabel], 8)
    if (!chunkAnalysis.evidenceText) return
    units.push({
      id: `step3_script_unit_${index + 1}`,
      sourceSceneId: 'step3_script',
      blockIds: [],
      text: chunkAnalysis.evidenceText,
      contextLabels: pendingContextLabels,
      stripHeadingText: false,
    })
    pendingContextLabels = []
  })
  return units.length > 0 ? units : []
}

function resolveEvidencePacketUnits({ script = '', scenes = [], blocks = [] } = {}) {
  const sourceBlocks = Array.isArray(blocks) ? blocks : []
  if (sourceBlocks.length === 0 && compactText(script)) {
    return buildScriptOnlySceneLikeUnits(script)
  }
  const sourceScenes = Array.isArray(scenes) && scenes.length > 0
    ? scenes
    : (sourceBlocks.length > 0 ? [{ id: 'step3_scene_1', start_block_index: 0, end_block_index: sourceBlocks.length - 1 }] : [])
  if (sourceScenes.length === 1) {
    const paragraphUnits = buildParagraphSceneLikeUnits(script, sourceBlocks, sourceScenes[0])
    if (paragraphUnits.length > 1) return paragraphUnits
  }
  return sourceScenes.map((scene, index) => ({
    id: compactText(scene?.id || `step3_scene_${index + 1}`),
    sourceSceneId: compactText(scene?.id || `step3_scene_${index + 1}`),
    scene,
    stripHeadingText: false,
  }))
}

function pickCoverageIndexes(total = 0, limit = 8) {
  const count = Math.max(0, Number(total) || 0)
  const cap = Math.max(0, Number(limit) || 0)
  if (count === 0 || cap === 0) return []
  if (count <= cap) return Array.from({ length: count }, (_, index) => index)
  const indexes = new Set()
  indexes.add(0)
  indexes.add(count - 1)
  if (cap > 2) indexes.add(Math.floor((count - 1) / 2))
  for (let slot = 1; indexes.size < cap && slot < cap - 1; slot += 1) {
    indexes.add(Math.round((slot * (count - 1)) / (cap - 1)))
  }
  for (let index = 0; indexes.size < cap && index < count; index += 1) {
    indexes.add(index)
  }
  return [...indexes].sort((left, right) => left - right).slice(0, cap)
}

function pickCoverageAnchorIndexes(total = 0) {
  const count = Math.max(0, Number(total) || 0)
  if (count === 0) return []
  const anchors = new Set([0, count - 1])
  return [...anchors].sort((left, right) => left - right)
}

function getUnitBlockIds(unit = {}, sourceBlocks = [], maxBlocksPerScene = 8) {
  return Array.isArray(unit?.blockIds)
    ? unit.blockIds.slice(0, maxBlocksPerScene)
    : getSceneBlockIds(unit?.scene || {}, sourceBlocks, maxBlocksPerScene)
}

function getUnitCoverageText(unit = {}, sourceBlocks = [], maxBlocksPerScene = 8) {
  if (typeof unit?.text === 'string' && unit.text.trim()) {
    return compactText(unit.text)
  }
  const blockIds = getUnitBlockIds(unit, sourceBlocks, maxBlocksPerScene)
  return blockIds
    .map((blockId) => evidenceTextForBlock(sourceBlocks[blockId] || '', Boolean(unit?.stripHeadingText)))
    .filter(Boolean)
    .join(' ')
}

function getPacketTextEntries(packet = {}) {
  const packetText = compactText(packet?.text || '')
  const entries = []
  if (packetText) {
    const matches = [...packetText.matchAll(/\[(\d+)\]\s*([\s\S]*?)(?=\s*\[\d+\]\s*|$)/g)]
    matches.forEach((match) => {
      const blockId = Number(match?.[1])
      const text = compactText(match?.[2] || '')
      if (Number.isInteger(blockId) && text) entries.push({ blockId, text })
    })
  }
  if (entries.length > 0) return entries
  const blockIds = compactBlockIds(packet?.blockIds || [], 12)
  return blockIds.length > 0
    ? blockIds.map((blockId) => ({ blockId, text: packetText })).filter((entry) => entry.text)
    : [{ blockId: null, text: packetText }].filter((entry) => entry.text)
}

function collectTraceFromPacketForLabel(packet = {}, label = '') {
  const normalizedLabel = normalizeToken(label)
  if (!normalizedLabel) return { sourceBlockIds: [], sceneIds: [] }
  const textEntries = getPacketTextEntries(packet)
  const matchedBlockIds = textEntries
    .filter((entry) => normalizeToken(entry.text).includes(normalizedLabel))
    .map((entry) => entry.blockId)
    .filter((blockId) => Number.isInteger(blockId))
  const contextMatches = compactArray(packet?.contextLabels || [], 8)
    .some((contextLabel) => normalizeToken(contextLabel).includes(normalizedLabel))
  const hintMatches = ['places', 'props'].some((key) => (
    (Array.isArray(packet?.localHints?.[key]) ? packet.localHints[key] : [])
      .some((hint) => normalizeToken(hint?.name || hint?.prop_id || '').includes(normalizedLabel))
  ))
  const headingBlockIds = compactBlockIds(packet?.headingBlockIds || [], 8)
  const fallbackBlockIds = compactBlockIds(packet?.blockIds || [], 8)
  const sourceBlockIds = matchedBlockIds.length > 0
    ? matchedBlockIds
    : (contextMatches && headingBlockIds.length > 0 ? headingBlockIds : (contextMatches || hintMatches ? fallbackBlockIds : []))
  return {
    sourceBlockIds: compactBlockIds(sourceBlockIds, 8),
    sceneIds: compactSceneIds(packet?.sceneId ? [packet.sceneId] : [], 6),
  }
}

function collectTraceFromPacketsForLabel(sceneBoundedEvidencePackets = [], label = '') {
  const traces = (Array.isArray(sceneBoundedEvidencePackets) ? sceneBoundedEvidencePackets : [])
    .map((packet) => collectTraceFromPacketForLabel(packet, label))
    .filter((trace) => trace.sourceBlockIds.length > 0)
  return {
    sourceBlockIds: compactBlockIds(traces.flatMap((trace) => trace.sourceBlockIds), 8),
    sceneIds: compactSceneIds(traces.flatMap((trace) => trace.sceneIds), 6),
  }
}

function withSourceTraceFromPackets(item = {}, sceneBoundedEvidencePackets = []) {
  const label = compactText(item?.name || item?.label || item?.entityName || item?.prop_id || '')
  const existingSourceBlockIds = compactBlockIds(item?.sourceBlockIds || item?.evidenceBlockIds || [], 8)
  const existingSceneIds = compactSceneIds(item?.sceneIds || (item?.sceneId ? [item.sceneId] : []), 6)
  if (existingSourceBlockIds.length > 0 || !label) {
    return {
      ...item,
      sourceBlockIds: existingSourceBlockIds,
      sceneIds: existingSceneIds,
    }
  }
  const trace = collectTraceFromPacketsForLabel(sceneBoundedEvidencePackets, label)
  return {
    ...item,
    sourceBlockIds: trace.sourceBlockIds,
    sceneIds: existingSceneIds.length > 0 ? existingSceneIds : trace.sceneIds,
  }
}

export function repairWorldEvidenceSourceTraceFromPackets(worldEvidence = {}, sceneBoundedEvidencePackets = []) {
  return {
    places: (Array.isArray(worldEvidence?.places) ? worldEvidence.places : [])
      .map((place) => withSourceTraceFromPackets(place, sceneBoundedEvidencePackets)),
    props: (Array.isArray(worldEvidence?.props) ? worldEvidence.props : [])
      .map((prop) => withSourceTraceFromPackets(prop, sceneBoundedEvidencePackets)),
    worldEntityCandidates: (Array.isArray(worldEvidence?.worldEntityCandidates) ? worldEvidence.worldEntityCandidates : [])
      .map((candidate) => withSourceTraceFromPackets(candidate, sceneBoundedEvidencePackets)),
  }
}

function unitHasWorldPlaceCue(unit = {}, sourceBlocks = [], maxBlocksPerScene = 8) {
  return WORLD_PACKET_PLACE_CUE_RE.test(getUnitCoverageText(unit, sourceBlocks, maxBlocksPerScene))
}

function getWorldPlaceCueCategories(unit = {}, sourceBlocks = [], maxBlocksPerScene = 8) {
  const text = getUnitCoverageText(unit, sourceBlocks, maxBlocksPerScene)
  if (!text) return []
  return WORLD_PACKET_PLACE_CUE_CATEGORY_PATTERNS
    .filter(([, pattern]) => pattern.test(text))
    .map(([category]) => category)
}

function unitHasCampOrArmyPairCue(unit = {}, sourceBlocks = [], maxBlocksPerScene = 8) {
  return WORLD_PACKET_CAMP_PAIR_CUE_RE.test(getUnitCoverageText(unit, sourceBlocks, maxBlocksPerScene))
}

function addAdjacentCampPairUnits(selectedIndexes, units = [], index = 0, cap = 8, sourceBlocks = [], maxBlocksPerScene = 8) {
  if (!unitHasCampOrArmyPairCue(units[index], sourceBlocks, maxBlocksPerScene)) return
  ;[index - 1, index + 1].forEach((neighborIndex) => {
    if (selectedIndexes.size >= cap) return
    if (neighborIndex < 0 || neighborIndex >= units.length || selectedIndexes.has(neighborIndex)) return
    if (unitHasCampOrArmyPairCue(units[neighborIndex], sourceBlocks, maxBlocksPerScene)) {
      selectedIndexes.add(neighborIndex)
    }
  })
}

function unitHasLocalWorldHints(unit = {}, localWorldCandidates = {}) {
  const sceneIds = [
    compactText(unit?.id || ''),
    compactText(unit?.sourceSceneId || ''),
  ].filter(Boolean)
  if (sceneIds.length === 0) return false
  return ['places', 'props'].some((key) => (
    (Array.isArray(localWorldCandidates?.[key]) ? localWorldCandidates[key] : [])
      .some((hint) => hintMatchesScene(hint, sceneIds))
  ))
}

function selectEvidencePacketUnits(evidenceUnits = [], limit = 8, localWorldCandidates = {}, sourceBlocks = [], maxBlocksPerScene = 8) {
  const units = Array.isArray(evidenceUnits) ? evidenceUnits : []
  const cap = Math.max(0, Number(limit) || 0)
  if (units.length <= cap) return units
  const selectedIndexes = new Set()
  units.forEach((unit, index) => {
    if (selectedIndexes.size < cap && unitHasLocalWorldHints(unit, localWorldCandidates)) {
      selectedIndexes.add(index)
    }
  })
  pickCoverageAnchorIndexes(units.length).forEach((index) => {
    if (selectedIndexes.size < cap) selectedIndexes.add(index)
  })
  const coveredPlaceCueCategories = new Set()
  units.forEach((unit, index) => {
    const categories = getWorldPlaceCueCategories(unit, sourceBlocks, maxBlocksPerScene)
    const addsNewCategory = categories.some((category) => !coveredPlaceCueCategories.has(category))
    if (selectedIndexes.size < cap && addsNewCategory) {
      selectedIndexes.add(index)
      categories.forEach((category) => coveredPlaceCueCategories.add(category))
      if (categories.includes('camp_or_encampment')) {
        addAdjacentCampPairUnits(selectedIndexes, units, index, cap, sourceBlocks, maxBlocksPerScene)
      }
    }
  })
  pickCoverageIndexes(units.length, cap).forEach((index) => {
    if (selectedIndexes.size < cap) selectedIndexes.add(index)
  })
  for (let index = 0; selectedIndexes.size < cap && index < units.length; index += 1) {
    selectedIndexes.add(index)
  }
  return units.filter((_, index) => selectedIndexes.has(index))
}

function collectKnownCharacterNamesForScene(sceneText = '', knownCharacters = [], limit = 8) {
  const text = normalizeToken(sceneText)
  if (!text) return []
  const names = []
  ;(Array.isArray(knownCharacters) ? knownCharacters : []).forEach((character) => {
    const name = compactText(character?.name || character?.label || '')
    if (!name) return
    const aliases = compactArray([
      name,
      ...(Array.isArray(character?.aliases) ? character.aliases : []),
      ...(Array.isArray(character?.aliasCandidates) ? character.aliasCandidates : []),
    ], 8)
    const matched = aliases.some((alias) => {
      const normalized = normalizeToken(alias)
      if (!normalized) return false
      if (/^[a-z0-9\s]+$/i.test(normalized)) {
        const haystack = ` ${text.replace(/[^a-z0-9]+/gi, ' ')} `
        const needle = ` ${normalized.replace(/[^a-z0-9]+/gi, ' ')} `
        return haystack.includes(needle)
      }
      return text.includes(normalized)
    })
    if (matched) names.push(name)
  })
  return compactArray(names, limit)
}

function hintMatchesScene(hint = {}, sceneId = '') {
  const sceneIds = Array.isArray(hint?.sceneIds) ? hint.sceneIds : []
  if (sceneIds.length === 0) return true
  const acceptedSceneIds = Array.isArray(sceneId) ? sceneId : [sceneId]
  return sceneIds.some((id) => acceptedSceneIds.includes(id))
}

function summarizePlaceHint(place = {}) {
  return {
    name: compactText(place?.name || ''),
    description_en: capText(place?.description_en || place?.description || '', 180),
    sceneIds: compactArray(place?.sceneIds || [], 6),
    evidenceBlockIds: compactArray(place?.evidenceBlockIds || [], 6),
  }
}

function summarizePropHint(prop = {}) {
  return {
    prop_id: compactText(prop?.prop_id || ''),
    name: compactText(prop?.name || ''),
    asset_type: compactText(prop?.asset_type || 'prop'),
    description_en: capText(prop?.description_en || prop?.description || '', 180),
    sceneIds: compactArray(prop?.sceneIds || [], 6),
    evidenceBlockIds: compactArray(prop?.evidenceBlockIds || [], 6),
  }
}

function collectLocalHintsForScene(localWorldCandidates = {}, sceneId = '', maxHintsPerScene = 8) {
  const sceneIds = Array.isArray(sceneId) ? sceneId : [sceneId]
  const places = (Array.isArray(localWorldCandidates?.places) ? localWorldCandidates.places : [])
    .filter((place) => hintMatchesScene(place, sceneIds))
    .map(summarizePlaceHint)
    .filter((place) => place.name)
    .slice(0, maxHintsPerScene)
  const props = (Array.isArray(localWorldCandidates?.props) ? localWorldCandidates.props : [])
    .filter((prop) => hintMatchesScene(prop, sceneIds))
    .map(summarizePropHint)
    .filter((prop) => prop.name || prop.prop_id)
    .slice(0, maxHintsPerScene)
  return { places, props }
}

export function buildSceneBoundedWorldEvidencePackets({
  script = '',
  blocks = [],
  scenes = [],
  knownCharacters = [],
  localWorldCandidates = {},
  limits = {},
} = {}) {
  const sourceBlocks = Array.isArray(blocks) ? blocks : []
  const evidenceUnits = resolveEvidencePacketUnits({ script, scenes, blocks: sourceBlocks })
  const resolvedLimits = { ...DEFAULT_WORLD_EVIDENCE_PACKET_LIMITS, ...(limits || {}) }
  const selectedUnits = selectEvidencePacketUnits(evidenceUnits, resolvedLimits.maxScenes, localWorldCandidates, sourceBlocks, resolvedLimits.maxBlocksPerScene)
  return selectedUnits.map((unit, index) => {
    const sceneId = compactText(unit?.id || `step3_scene_${index + 1}`)
    const sourceSceneId = compactText(unit?.sourceSceneId || sceneId)
    const blockIds = getUnitBlockIds(unit, sourceBlocks, resolvedLimits.maxBlocksPerScene)
    const blockExcerpts = blockIds.map((blockId) => ({
      blockId,
      text: capText(evidenceTextForBlock(sourceBlocks[blockId] || '', Boolean(unit?.stripHeadingText)), Math.ceil(resolvedLimits.maxCharsPerScene / Math.max(1, blockIds.length))),
    })).filter((entry) => entry.text)
    const sceneText = capText(
      blockExcerpts.length > 0
        ? blockExcerpts.map((entry) => `[${entry.blockId}] ${entry.text}`).join(' ')
        : getUnitCoverageText(unit, sourceBlocks, resolvedLimits.maxBlocksPerScene),
      resolvedLimits.maxCharsPerScene
    )
    return {
      sceneId,
      blockIds,
      headingBlockIds: compactBlockIds(unit?.headingBlockIds || [], resolvedLimits.maxBlocksPerScene),
      contextLabels: compactArray(unit?.contextLabels || [], 8),
      text: sceneText,
      knownCharacterNames: collectKnownCharacterNamesForScene(sceneText, knownCharacters, resolvedLimits.maxKnownCharacters),
      localHints: collectLocalHintsForScene(localWorldCandidates, [sceneId, sourceSceneId], resolvedLimits.maxHintsPerScene),
      caps: {
        maxCharsPerScene: resolvedLimits.maxCharsPerScene,
        maxBlocksPerScene: resolvedLimits.maxBlocksPerScene,
        maxHintsPerScene: resolvedLimits.maxHintsPerScene,
      },
    }
  }).filter((packet) => packet.text || packet.localHints.places.length > 0 || packet.localHints.props.length > 0)
}

export function summarizeWorldEvidencePromptInput({
  localWorldCandidates = {},
  sceneBoundedEvidencePackets = [],
} = {}) {
  const packets = Array.isArray(sceneBoundedEvidencePackets) ? sceneBoundedEvidencePackets : []
  const localPlaces = Array.isArray(localWorldCandidates?.places) ? localWorldCandidates.places : []
  const localProps = Array.isArray(localWorldCandidates?.props) ? localWorldCandidates.props : []
  return {
    localPlaceCandidateCount: localPlaces.length,
    localPropCandidateCount: localProps.length,
    scenePacketCount: packets.length,
    scenePackets: packets.map((packet) => ({
      sceneId: packet?.sceneId || '',
      blockIds: compactArray(packet?.blockIds || [], 12),
      contextLabels: compactArray(packet?.contextLabels || [], 8),
      textChars: compactText(packet?.text || '').length,
      knownCharacterNames: compactArray(packet?.knownCharacterNames || [], 8),
      localPlaceHintCount: Array.isArray(packet?.localHints?.places) ? packet.localHints.places.length : 0,
      localPropHintCount: Array.isArray(packet?.localHints?.props) ? packet.localHints.props.length : 0,
    })),
  }
}

export function buildWorldReviewCandidatesFromPackets(sceneBoundedEvidencePackets = []) {
  const byKey = new Map()
  ;(Array.isArray(sceneBoundedEvidencePackets) ? sceneBoundedEvidencePackets : []).forEach((packet) => {
    const text = compactText(packet?.text || '')
    if (!text) return
    const matches = [...text.matchAll(WORLD_ANIMAL_CREATURE_REVIEW_RE)]
    matches.forEach((match) => {
      const label = compactText(match?.[0] || '')
      const normalized = normalizeToken(label)
      const key = `animal_creature_review:${normalized}:${(packet?.blockIds || []).join(',')}`
      if (!label || byKey.has(key)) return
      byKey.set(key, {
        label,
        category: 'animal_creature_review',
        reviewStatus: 'diagnostic_only',
        reason: 'animal_creature_or_livestock_not_ordinary_prop',
        sourceBlockIds: compactArray(packet?.blockIds || [], 8),
        sceneId: compactText(packet?.sceneId || ''),
        sampleText: capText(text, 180),
      })
    })
  })
  return Array.from(byKey.values()).slice(0, 20)
}

function cleanWorldCandidatePhrase(value = '', knownCharacterNames = []) {
  let phrase = compactText(value)
    .replace(/[()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  phrase = phrase.replace(WORLD_CANDIDATE_LEADING_DETERMINER_RE, '').trim()
  if (WORLD_CANDIDATE_LEADING_RELATION_RE.test(phrase)) return ''
  phrase = phrase.replace(/^.*?(?:\uC740|\uB294|\uC774|\uAC00)\s+/u, '').trim()
  ;(Array.isArray(knownCharacterNames) ? knownCharacterNames : []).forEach((name) => {
    const normalizedName = compactText(name)
    if (!normalizedName) return
    const possessive = new RegExp(`^${normalizedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['’]s\\s+`, 'i')
    phrase = phrase.replace(possessive, '').trim()
  })
  phrase = phrase
    .replace(/\s+(?:in|inside|on|under|over|to|from|with|while|before|after|and)\b.*$/i, '')
    .replace(/[.:;,\s]+$/g, '')
    .trim()
  if (!phrase || (phrase.length < 3 && !/[\uAC00-\uD7A3]/u.test(phrase))) return ''
  const words = phrase.split(/\s+/).filter(Boolean)
  if (words.length > 8) phrase = words.slice(0, 8).join(' ')
  const knownCharacters = new Set((Array.isArray(knownCharacterNames) ? knownCharacterNames : []).map(normalizeToken).filter(Boolean))
  if (knownCharacters.has(normalizeToken(phrase))) return ''
  if (WORLD_GENERIC_NON_ENTITY_RE.test(phrase)) return ''
  if (WORLD_CANDIDATE_TRAILING_RE.test(phrase)) return ''
  if (/^[\d\s]+$/.test(phrase)) return ''
  return phrase
}

function splitWorldCandidatePhrases(value = '', knownCharacterNames = []) {
  const raw = compactText(value)
  if (!raw) return []
  const parts = /[\uAC00-\uD7A3]/u.test(raw)
    ? raw.split(/\s*(?:\uC640|\uACFC|,)\s*/u)
    : [raw]
  return compactArray(parts.map((part) => cleanWorldCandidatePhrase(part, knownCharacterNames)).filter(Boolean), 4)
}

const WORLD_SCENE_LOCATION_PATTERNS = [
  /\b(?:meets?|waits?|stands?|walks?|arrives?|enters?|gathers?|sits?)\s+(?:at|in|inside|on)\s+(?:a|an|the)?\s*([^.;,]+?)(?=\s+(?:before|after|while|as|with|and|then|where|when)\b|[.;,]|$)/giu,
  /^(?:later\s+)?(?:at|in|inside|on)\s+(?:a|an|the)?\s*([^.;,]+?)(?=\s*,|[.;]|$)/giu,
  /\b(?:later|meanwhile|then)\s+(?:at|in|inside|on)\s+(?:a|an|the)?\s*([^.;,]+?)(?=\s*,|[.;]|$)/giu,
]

const WORLD_SCENE_LOCATION_REJECT_RE = /\b(?:both|hands?|his|her|their|its|before sunrise|under|over|to|from)\b$/i
const WORLD_SCENE_LOCATION_VERB_RE = /\b(?:wears?|wearing|carries?|opens?|studies?|keeps?|clips?|wrapped|takes?|puts?|hangs?|leaves?|stays?)\b/i

function cleanSceneLocationAnchorPhrase(value = '', knownCharacterNames = []) {
  let phrase = compactText(value)
    .replace(/[()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  phrase = phrase.replace(WORLD_CANDIDATE_LEADING_DETERMINER_RE, '').trim()
  phrase = phrase.replace(/^(?:back|front|edge|center|centre|middle|corner|side|end)\s+of\s+(?:a|an|the)?\s*/i, '').trim()
  phrase = phrase
    .replace(/\b(?:before|after|while|as|with|and|then|where|when)\b.*$/i, '')
    .replace(/[.:;,\s]+$/g, '')
    .trim()
  ;(Array.isArray(knownCharacterNames) ? knownCharacterNames : []).forEach((name) => {
    const normalizedName = compactText(name)
    if (!normalizedName) return
    const possessive = new RegExp(`^${normalizedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['’]s\\s+`, 'i')
    phrase = phrase.replace(possessive, '').trim()
  })
  if (!phrase || (phrase.length < 3 && !/[\uAC00-\uD7A3]/u.test(phrase))) return ''
  const knownCharacters = new Set((Array.isArray(knownCharacterNames) ? knownCharacterNames : []).map(normalizeToken).filter(Boolean))
  if (knownCharacters.has(normalizeToken(phrase))) return ''
  if (WORLD_SCENE_LOCATION_REJECT_RE.test(phrase)) return ''
  if (WORLD_SCENE_LOCATION_VERB_RE.test(phrase)) return ''
  const words = phrase.split(/\s+/).filter(Boolean)
  if (words.length === 0 || words.length > 5) return ''
  if (/^[\d\s]+$/.test(phrase)) return ''
  return phrase
}

export function isConservativeSourceBackedLocationAnchor(location = {}) {
  const role = compactWorldRole(location?.candidateRole || 'location_anchor') || 'location_anchor'
  if (role !== 'location_anchor') return false
  const sourceBlockIds = compactBlockIds(location?.sourceBlockIds || location?.evidenceBlockIds || [], 8)
  if (sourceBlockIds.length === 0) return false
  const route = compactText(location?.route || '')
  const sourcePass = compactText(location?.sourcePass || '')
  const isPacketDerived = route === 'world_location_review_source_packet_diagnostics'
    || sourcePass === 'deterministic_scene_packet_world_locations'
  if (!isPacketDerived) return false
  const sourceText = `${compactText(location?.name || '')} ${compactText(location?.evidenceSummary || '')}`
  return WORLD_PACKET_PLACE_CUE_RE.test(sourceText)
}

export function buildSourceBackedLocationCandidatesFromPackets(sceneBoundedEvidencePackets = [], {
  limit = 8,
} = {}) {
  const byKey = new Map()
  ;(Array.isArray(sceneBoundedEvidencePackets) ? sceneBoundedEvidencePackets : []).forEach((packet) => {
    const sceneIds = compactSceneIds(packet?.sceneId ? [packet.sceneId] : [], 6)
    const knownCharacterNames = compactArray(packet?.knownCharacterNames || [], 8)
    getPacketTextEntries(packet).forEach((entry) => {
      const text = entry.text || ''
      if (!text || !Number.isInteger(entry.blockId)) return
      WORLD_SCENE_LOCATION_PATTERNS.forEach((pattern) => {
        pattern.lastIndex = 0
        for (const match of text.matchAll(pattern)) {
          const name = cleanSceneLocationAnchorPhrase(match?.[1] || '', knownCharacterNames)
          const key = normalizeToken(name)
          if (!name || !key || byKey.has(key)) continue
          byKey.set(key, {
            name,
            description_en: 'source-backed location anchor',
            sceneIds,
            sourceBlockIds: [entry.blockId],
            sourcePass: 'deterministic_scene_packet_world_locations',
            route: 'world_location_review_source_packet_diagnostics',
            candidateRole: 'location_anchor',
            evidenceSummary: capText(text, 180),
          })
        }
      })
    })
  })
  return Array.from(byKey.values())
    .filter(isConservativeSourceBackedLocationAnchor)
    .slice(0, Math.max(1, Math.min(Number(limit) || 8, 12)))
}

function addWorldSourceCandidate(byKey, candidate = {}) {
  const label = compactText(candidate?.label || '')
  const candidateRole = compactWorldRole(candidate?.candidateRole || candidate?.category || '')
  const sourceBlockIds = compactBlockIds(candidate?.sourceBlockIds || [], 8)
  if (!label || !candidateRole || sourceBlockIds.length === 0) return
  const key = [
    candidateRole,
    normalizeToken(label),
    sourceBlockIds.join(','),
  ].join(':')
  if (byKey.has(key)) return
  byKey.set(key, {
    label,
    category: candidateRole,
    candidateRole,
    reviewStatus: candidate?.reviewStatus || 'review_candidate',
    reason: capText(candidate?.reason || '', 160),
    evidenceSummary: capText(candidate?.evidenceSummary || candidate?.sampleText || '', 220),
    sourceBlockIds,
    sceneIds: compactSceneIds(candidate?.sceneIds || [], 6),
    sourcePass: candidate?.sourcePass || 'deterministic_scene_packet_world_review',
    route: candidate?.route || 'world_review_source_evidence',
    sampleText: capText(candidate?.sampleText || '', 180),
  })
}

function collectGenericWorldReviewCandidatesFromTextEntry({
  byKey,
  text = '',
  sourceBlockIds = [],
  sceneIds = [],
  knownCharacterNames = [],
} = {}) {
  const sourceIds = compactBlockIds(sourceBlockIds, 8)
  const scenes = compactSceneIds(sceneIds, 6)
  const sampleText = capText(text, 180)
  if (!text || sourceIds.length === 0) return

  for (const match of text.matchAll(WORLD_ACTION_OBJECT_RE)) {
    const label = cleanWorldCandidatePhrase(match?.[1] || '', knownCharacterNames)
    if (!label) continue
    addWorldSourceCandidate(byKey, {
      label,
      candidateRole: 'handled_prop',
      reason: 'acted_upon_or_carried_object_preserved_for_review',
      evidenceSummary: sampleText,
      sourceBlockIds: sourceIds,
      sceneIds: scenes,
      sampleText,
      reviewStatus: 'diagnostic_only',
    })
  }

  for (const match of text.matchAll(WORLD_KOREAN_ACTION_OBJECT_RE)) {
    const labels = splitWorldCandidatePhrases(match?.[1] || '', knownCharacterNames)
    labels.forEach((label) => {
      addWorldSourceCandidate(byKey, {
        label,
        candidateRole: 'handled_prop',
        reason: 'acted_upon_or_carried_object_preserved_for_review',
        evidenceSummary: sampleText,
        sourceBlockIds: sourceIds,
        sceneIds: scenes,
        sampleText,
        reviewStatus: 'diagnostic_only',
      })
    })
  }

  for (const match of text.matchAll(WORLD_RELATION_TARGET_RE)) {
    const label = cleanWorldCandidatePhrase(match?.[1] || '', knownCharacterNames)
    if (!label) continue
    const relationCue = compactText(match?.[0] || '').split(/\s+/)[0]?.toLowerCase() || ''
    const prefix = text.slice(Math.max(0, Number(match.index || 0) - 16), Number(match.index || 0))
    const prefixContext = text.slice(Math.max(0, Number(match.index || 0) - 80), Number(match.index || 0))
    if (relationCue === 'on' && /\b(?:puts?|putting)\s+$/i.test(prefix)) continue
    if (relationCue === 'in' && !WORLD_ACTION_PREFIX_RE.test(prefixContext)) continue
    const isWardrobeRelation = relationCue === 'under' && WORLD_WARDROBE_CONTEXT_RE.test(prefixContext)
    addWorldSourceCandidate(byKey, {
      label,
      candidateRole: isWardrobeRelation
        ? 'wardrobe_or_worn_equipment'
        : (relationCue === 'on' || relationCue === 'under' ? 'set_dressing' : 'relation_state'),
      reason: isWardrobeRelation
        ? 'wardrobe_or_worn_relation_kept_out_of_final_props'
        : (relationCue === 'on' || relationCue === 'under'
        ? 'staging_surface_or_set_anchor_preserved_for_review'
        : 'holder_or_placement_relation_preserved_for_review'),
      evidenceSummary: sampleText,
      sourceBlockIds: sourceIds,
      sceneIds: scenes,
      sampleText,
    })
  }

  for (const match of text.matchAll(WORLD_WARDROBE_RE)) {
    const label = cleanWorldCandidatePhrase(match?.[1] || '', knownCharacterNames)
    if (!label) continue
    addWorldSourceCandidate(byKey, {
      label,
      candidateRole: 'wardrobe_or_worn_equipment',
      reason: 'wardrobe_or_removable_layer_kept_out_of_final_props',
      evidenceSummary: sampleText,
      sourceBlockIds: sourceIds,
      sceneIds: scenes,
      sampleText,
      reviewStatus: 'diagnostic_only',
    })
  }

  for (const match of text.matchAll(WORLD_WARDROBE_REMOVAL_RE)) {
    const label = cleanWorldCandidatePhrase(match?.[1] || '', knownCharacterNames)
    if (!label || !WORLD_WARDROBE_ITEM_CONTEXT_RE.test(label)) continue
    addWorldSourceCandidate(byKey, {
      label,
      candidateRole: 'wardrobe_or_worn_equipment',
      reason: 'wardrobe_or_removable_layer_transition_kept_out_of_final_props',
      evidenceSummary: sampleText,
      sourceBlockIds: sourceIds,
      sceneIds: scenes,
      sampleText,
      reviewStatus: 'diagnostic_only',
    })
  }
}

function collectGenericWorldReviewCandidatesFromPacket(byKey, packet = {}) {
  const sceneIds = compactSceneIds(packet?.sceneId ? [packet.sceneId] : [], 6)
  const knownCharacterNames = compactArray(packet?.knownCharacterNames || [], 8)
  getPacketTextEntries(packet).forEach((entry) => {
    collectGenericWorldReviewCandidatesFromTextEntry({
      byKey,
      text: entry.text,
      sourceBlockIds: Number.isInteger(entry.blockId) ? [entry.blockId] : compactBlockIds(packet?.blockIds || [], 8),
      sceneIds,
      knownCharacterNames,
    })
  })
}

export function buildWorldReviewCandidatesFromSourceEvidence({
  script = '',
  blocks = [],
  scenes = [],
  sceneBoundedEvidencePackets = [],
  limits = {},
} = {}) {
  const byKey = new Map()
  const packetKnownCharacterNames = compactArray((Array.isArray(sceneBoundedEvidencePackets) ? sceneBoundedEvidencePackets : [])
    .flatMap((packet) => Array.isArray(packet?.knownCharacterNames) ? packet.knownCharacterNames : []), 12)
  buildWorldReviewCandidatesFromPackets(sceneBoundedEvidencePackets).forEach((candidate) => {
    const key = `${candidate.category}:${normalizeToken(candidate.label)}:${(candidate.sourceBlockIds || []).join(',')}`
    byKey.set(key, candidate)
  })
  ;(Array.isArray(sceneBoundedEvidencePackets) ? sceneBoundedEvidencePackets : [])
    .forEach((packet) => collectGenericWorldReviewCandidatesFromPacket(byKey, packet))

  const sourceBlocks = Array.isArray(blocks) ? blocks : []
  const evidenceUnits = resolveEvidencePacketUnits({ script, scenes, blocks: sourceBlocks })
  const resolvedLimits = { ...DEFAULT_WORLD_EVIDENCE_PACKET_LIMITS, ...(limits || {}) }
  evidenceUnits.forEach((unit) => {
    const blockIds = getUnitBlockIds(unit, sourceBlocks, resolvedLimits.maxBlocksPerScene)
    const text = capText(getUnitCoverageText(unit, sourceBlocks, resolvedLimits.maxBlocksPerScene), 360)
    if (!text) return
    collectGenericWorldReviewCandidatesFromTextEntry({
      byKey,
      text,
      sourceBlockIds: blockIds,
      sceneIds: compactSceneIds([unit?.id || unit?.sourceSceneId || ''], 6),
      knownCharacterNames: packetKnownCharacterNames,
    })
    const matches = [...text.matchAll(WORLD_ANIMAL_CREATURE_REVIEW_RE)]
    matches.forEach((match) => {
      const label = compactText(match?.[0] || '')
      const normalized = normalizeToken(label)
      const key = `animal_creature_review:${normalized}:${blockIds.join(',')}`
      if (!label || byKey.has(key)) return
      byKey.set(key, {
        label,
        category: 'animal_creature_review',
        reviewStatus: 'diagnostic_only',
        reason: 'animal_creature_or_livestock_not_ordinary_prop',
        sourceBlockIds: compactArray(blockIds, 8),
        sceneId: compactText(unit?.id || unit?.sourceSceneId || ''),
        sampleText: capText(text, 180),
      })
    })
  })

  return Array.from(byKey.values()).slice(0, 30)
}

function sourceTextByBlockId(sceneBoundedEvidencePackets = []) {
  const blockTextById = new Map()
  ;(Array.isArray(sceneBoundedEvidencePackets) ? sceneBoundedEvidencePackets : []).forEach((packet) => {
    const text = compactText(packet?.text || '')
    if (!text) return
    const blockIds = compactBlockIds(packet?.blockIds || [], 12)
    blockIds.forEach((blockId) => {
      if (!blockTextById.has(blockId)) blockTextById.set(blockId, text)
    })
  })
  return blockTextById
}

function collectLocationDraftSourceExcerpts(location = {}, sceneBoundedEvidencePackets = []) {
  const sourceBlockIds = compactBlockIds(location?.sourceBlockIds || location?.evidenceBlockIds || [], 8)
  const sceneIds = compactSceneIds(location?.sceneIds || [], 6)
  const byBlockId = sourceTextByBlockId(sceneBoundedEvidencePackets)
  const excerpts = sourceBlockIds
    .map((blockId) => capText(byBlockId.get(blockId) || '', 220))
    .filter(Boolean)

  if (excerpts.length > 0) return compactArray(excerpts, 3)

  return (Array.isArray(sceneBoundedEvidencePackets) ? sceneBoundedEvidencePackets : [])
    .filter((packet) => {
      if (sceneIds.length === 0) return false
      return sceneIds.includes(compactText(packet?.sceneId || ''))
    })
    .map((packet) => capText(packet?.text || '', 220))
    .filter(Boolean)
    .slice(0, 3)
}

export function buildLocationVisualDraftsFromLocationAnchors({
  locations = [],
  sceneBoundedEvidencePackets = [],
  route = 'location_visual_draft_deterministic_read_path',
} = {}) {
  return (Array.isArray(locations) ? locations : [])
    .map((location, index) => {
      const locationName = compactText(location?.name || '')
      if (!locationName) return null
      const sourceLocationName = compactText(location?.sourceLocationName || locationName)
      const sourceBlockIds = compactBlockIds(location?.sourceBlockIds || location?.evidenceBlockIds || [], 8)
      const sceneIds = compactSceneIds(location?.sceneIds || [], 6)
      const sourceDescription = compactText(location?.description_en || location?.description || '')
      const sourceExcerpts = collectLocationDraftSourceExcerpts(location, sceneBoundedEvidencePackets)
      const sourceContext = sourceExcerpts.join(' ')
      const draftText = capText([
        `Review-only visual draft for ${locationName}.`,
        sourceDescription ? `Keep the final anchor compact: ${sourceDescription}` : '',
        sourceContext ? `Use only the cited source context when a human expands visual design: ${sourceContext}` : 'No additional source excerpt is available; keep any expansion conservative until reviewed.',
      ].filter(Boolean).join(' '), 720)

      return {
        draftId: compactText(location?.id || `location_visual_draft_${String(index + 1).padStart(3, '0')}`),
        locationId: compactText(location?.id || ''),
        locationName,
        sourceLocationName,
        sourceBlockIds,
        sceneIds,
        draftText,
        authorityLevel: 'review_only',
        candidateStatus: 'draft_only',
        sourceKind: 'source_context_visual_draft',
        sourcePass: compactText(location?.sourcePass || 'pass_1b_world_locations'),
        route,
        productionConsumption: 'disabled',
        reviewOnly: true,
        sourceExcerpt: sourceExcerpts[0] || '',
      }
    })
    .filter(Boolean)
    .slice(0, 12)
}

function compactBlockIdsForWorldRetry(values = [], max = 8) {
  return compactArray(
    (Array.isArray(values) ? values : []).filter((value) => Number.isInteger(value)),
    max
  ).sort((left, right) => left - right)
}

function extractSceneRefsForWorldRetryBlocks(blockIds = [], scenes = []) {
  const refs = new Set()
  const ids = compactBlockIdsForWorldRetry(blockIds, 32)
  ;(Array.isArray(scenes) ? scenes : []).forEach((scene) => {
    const start = Number.isInteger(scene?.start_block_index) ? scene.start_block_index : null
    const end = Number.isInteger(scene?.end_block_index) ? scene.end_block_index : start
    if (start === null || end === null) return
    if (ids.some((blockId) => blockId >= start && blockId <= end) && scene?.id) {
      refs.add(scene.id)
    }
  })
  return Array.from(refs).slice(0, 6)
}

export function compactWorldEvidenceMinimalRetryPayload(parsed = {}, scenes = []) {
  const toSceneIds = (blockIds = []) => extractSceneRefsForWorldRetryBlocks(
    compactBlockIdsForWorldRetry(blockIds, 8),
    scenes
  )
  return {
    places: (Array.isArray(parsed?.places) ? parsed.places : []).slice(0, WORLD_EVIDENCE_MINIMAL_RETRY_PLACE_LIMIT).map((place) => {
      const sourceBlockIds = compactBlockIdsForWorldRetry(place?.sourceBlockIds, 8)
      return {
        name: typeof place?.name === 'string' ? place.name.trim() : '',
        description_en: typeof place?.description_en === 'string' ? place.description_en.trim() : '',
        sceneIds: toSceneIds(sourceBlockIds),
        sourceBlockIds,
        referencedCharacterIds: [],
        referencedPropIds: [],
        candidateRole: 'location_anchor',
        sourcePass: 'pass_1b_world_locations',
        route: 'world_evidence_minimal_places_retry',
      }
    }).filter((place) => place.name),
    props: [],
  }
}

export function materializeFinalLocationRecords(places = []) {
  return (Array.isArray(places) ? places : []).map((location, index) => ({
    id: `loc_${index}`,
    name: compactText(location?.name || ''),
    description: compactText(location?.description_en || location?.description || ''),
    semantic_note_en: compactText(location?.semantic_note_en || ''),
    referencedPropIds: compactArray(location?.referencedPropIds || [], 8),
    referencedCharacterIds: compactArray(location?.referencedCharacterIds || [], 6),
    sceneIds: compactSceneIds(location?.sceneIds || [], 6),
    sourceBlockIds: compactBlockIds(location?.sourceBlockIds || location?.evidenceBlockIds || [], 8),
    sourcePass: compactText(location?.sourcePass || ''),
    route: compactText(location?.route || ''),
    candidateRole: compactWorldRole(location?.candidateRole || '') || '',
  })).filter((location) => location.name)
}
