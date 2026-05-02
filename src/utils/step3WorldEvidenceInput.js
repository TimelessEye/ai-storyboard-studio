const DEFAULT_WORLD_EVIDENCE_PACKET_LIMITS = {
  maxScenes: 8,
  maxBlocksPerScene: 8,
  maxCharsPerScene: 900,
  maxKnownCharacters: 8,
  maxHintsPerScene: 8,
}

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

function resolveEvidencePacketUnits({ script = '', scenes = [], blocks = [] } = {}) {
  const sourceBlocks = Array.isArray(blocks) ? blocks : []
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
  return evidenceUnits.slice(0, resolvedLimits.maxScenes).map((unit, index) => {
    const sceneId = compactText(unit?.id || `step3_scene_${index + 1}`)
    const sourceSceneId = compactText(unit?.sourceSceneId || sceneId)
    const blockIds = Array.isArray(unit?.blockIds)
      ? unit.blockIds.slice(0, resolvedLimits.maxBlocksPerScene)
      : getSceneBlockIds(unit?.scene || {}, sourceBlocks, resolvedLimits.maxBlocksPerScene)
    const blockExcerpts = blockIds.map((blockId) => ({
      blockId,
      text: capText(evidenceTextForBlock(sourceBlocks[blockId] || '', Boolean(unit?.stripHeadingText)), Math.ceil(resolvedLimits.maxCharsPerScene / Math.max(1, blockIds.length))),
    })).filter((entry) => entry.text)
    const sceneText = capText(blockExcerpts.map((entry) => `[${entry.blockId}] ${entry.text}`).join(' '), resolvedLimits.maxCharsPerScene)
    return {
      sceneId,
      blockIds,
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
