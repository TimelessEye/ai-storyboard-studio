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
  return sceneIds.includes(sceneId)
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
  const places = (Array.isArray(localWorldCandidates?.places) ? localWorldCandidates.places : [])
    .filter((place) => hintMatchesScene(place, sceneId))
    .map(summarizePlaceHint)
    .filter((place) => place.name)
    .slice(0, maxHintsPerScene)
  const props = (Array.isArray(localWorldCandidates?.props) ? localWorldCandidates.props : [])
    .filter((prop) => hintMatchesScene(prop, sceneId))
    .map(summarizePropHint)
    .filter((prop) => prop.name || prop.prop_id)
    .slice(0, maxHintsPerScene)
  return { places, props }
}

export function buildSceneBoundedWorldEvidencePackets({
  blocks = [],
  scenes = [],
  knownCharacters = [],
  localWorldCandidates = {},
  limits = {},
} = {}) {
  const sourceBlocks = Array.isArray(blocks) ? blocks : []
  const sourceScenes = Array.isArray(scenes) && scenes.length > 0
    ? scenes
    : (sourceBlocks.length > 0 ? [{ id: 'step3_scene_1', start_block_index: 0, end_block_index: sourceBlocks.length - 1 }] : [])
  const resolvedLimits = { ...DEFAULT_WORLD_EVIDENCE_PACKET_LIMITS, ...(limits || {}) }
  return sourceScenes.slice(0, resolvedLimits.maxScenes).map((scene, index) => {
    const sceneId = compactText(scene?.id || `step3_scene_${index + 1}`)
    const blockIds = getSceneBlockIds(scene, sourceBlocks, resolvedLimits.maxBlocksPerScene)
    const blockExcerpts = blockIds.map((blockId) => ({
      blockId,
      text: capText(sourceBlocks[blockId] || '', Math.ceil(resolvedLimits.maxCharsPerScene / Math.max(1, blockIds.length))),
    })).filter((entry) => entry.text)
    const sceneText = capText(blockExcerpts.map((entry) => `[${entry.blockId}] ${entry.text}`).join(' '), resolvedLimits.maxCharsPerScene)
    return {
      sceneId,
      blockIds,
      text: sceneText,
      knownCharacterNames: collectKnownCharacterNamesForScene(sceneText, knownCharacters, resolvedLimits.maxKnownCharacters),
      localHints: collectLocalHintsForScene(localWorldCandidates, sceneId, resolvedLimits.maxHintsPerScene),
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
      textChars: compactText(packet?.text || '').length,
      knownCharacterNames: compactArray(packet?.knownCharacterNames || [], 8),
      localPlaceHintCount: Array.isArray(packet?.localHints?.places) ? packet.localHints.places.length : 0,
      localPropHintCount: Array.isArray(packet?.localHints?.props) ? packet.localHints.props.length : 0,
    })),
  }
}
