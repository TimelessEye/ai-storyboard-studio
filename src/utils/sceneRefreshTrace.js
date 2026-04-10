function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function estimateTokenSize(text) {
  const normalized = typeof text === 'string' ? text : ''
  return normalized ? Math.ceil(normalized.length / 4) : 0
}

function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function detectSceneBlocks(raw = '') {
  const cleaned = normalizeText(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, ''))
  const blocks = cleaned
    .split(/^===SCENE_CONTEXT===\s*$/m)
    .map((block) => block.trim())
    .filter(Boolean)

  return blocks.map((block, index) => {
    const idMatch = block.match(/^ID:\s*(.*)$/mi)
    return {
      index,
      sceneId: normalizeText(idMatch?.[1]),
      block,
    }
  })
}

export function buildSceneRefreshBatches(allScenes = [], refreshTargets = [], { maxTargetsPerBatch = 3 } = {}) {
  const sourceTargets = Array.isArray(refreshTargets) ? refreshTargets : []
  const maxBatchSize = Math.max(1, Number(maxTargetsPerBatch || 0) || 3)
  const orderedTargets = sourceTargets
    .map((scene, index) => ({
      scene,
      sceneId: normalizeText(scene?.id || scene?.scene_id),
      sourceIndex: index,
    }))
    .filter((entry) => entry.sceneId)

  const batches = []
  for (let index = 0; index < orderedTargets.length; index += maxBatchSize) {
    const batchTargets = orderedTargets.slice(index, index + maxBatchSize)
    batches.push({
      batchId: `refresh_batch_${batches.length}`,
      scenes: batchTargets.map((entry) => entry.scene),
      sceneIds: batchTargets.map((entry) => entry.sceneId),
      sourceIndexes: batchTargets.map((entry) => entry.sourceIndex),
    })
  }

  return batches
}

export function buildRefreshRequestTrace(prompt, refreshTargets = [], maxOutputTokens = 0) {
  const targetSceneIds = (Array.isArray(refreshTargets) ? refreshTargets : [])
    .map((scene) => normalizeText(scene?.id || scene?.scene_id))
    .filter(Boolean)

  const promptText = typeof prompt === 'string' ? prompt : ''
  const promptSceneCoverage = Object.fromEntries(
    targetSceneIds.map((sceneId) => [sceneId, new RegExp(`\\b${escapeRegExp(sceneId)}\\b`).test(promptText)])
  )

  return {
    targetSceneIds,
    promptLength: promptText.length,
    estimatedPromptTokens: estimateTokenSize(promptText),
    maxOutputTokens: Number(maxOutputTokens || 0),
    promptSceneCoverage,
  }
}

export function analyzeRawSceneContextResponse(raw, targetSceneIds = []) {
  const responseText = typeof raw === 'string' ? raw : ''
  const sceneBlocks = detectSceneBlocks(responseText)
  const sceneIdsInRaw = sceneBlocks.map((entry) => entry.sceneId).filter(Boolean)
  const targetIds = (Array.isArray(targetSceneIds) ? targetSceneIds : []).map((value) => normalizeText(value)).filter(Boolean)
  const targetTraces = targetIds.map((sceneId) => {
    const sceneIdRegex = new RegExp(`\\b${escapeRegExp(sceneId)}\\b`)
    const rawBlock = sceneBlocks.find((entry) => entry.sceneId === sceneId) || null
    return {
      sceneId,
      rawSceneIdMentioned: sceneIdRegex.test(responseText),
      rawBlockDetected: Boolean(rawBlock),
      rawBlockIndex: rawBlock ? rawBlock.index : -1,
      rawBlockLength: rawBlock ? rawBlock.block.length : 0,
    }
  })

  const matchingPrefixLength = sceneIdsInRaw.reduce((count, sceneId, index) => {
    if (targetIds[index] === sceneId) return count + 1
    return count
  }, 0)

  const looksTruncated = Boolean(responseText)
    && !/\[\/VISUAL_PROMPT_SEED\]\s*$/.test(normalizeText(responseText))
  const suspectedTailSceneDropout = sceneIdsInRaw.length > 0
    && targetIds.length > sceneIdsInRaw.length
    && matchingPrefixLength === sceneIdsInRaw.length
  const unexpectedSceneIds = sceneIdsInRaw.filter((sceneId) => !targetIds.includes(sceneId))

  return {
    rawLength: responseText.length,
    estimatedRawTokens: estimateTokenSize(responseText),
    sceneIdsInRaw,
    targetTraces,
    looksTruncated,
    suspectedTailSceneDropout,
    unexpectedSceneIds,
  }
}

export function buildParsedSceneTrace(parsedPayload, targetSceneIds = []) {
  const scenes = Array.isArray(parsedPayload?.scenes) ? parsedPayload.scenes : []
  const parsedById = new Map(
    scenes
      .map((scene) => [normalizeText(scene?.id || scene?.scene_id), scene])
      .filter(([sceneId]) => Boolean(sceneId))
  )

  return (Array.isArray(targetSceneIds) ? targetSceneIds : [])
    .map((sceneId) => normalizeText(sceneId))
    .filter(Boolean)
    .map((sceneId) => ({
      sceneId,
      parseResultPresent: parsedById.has(sceneId),
    }))
}

export function classifyRefreshRootCause({
  requestTrace,
  rawTrace,
  parsedTrace = [],
  persistenceTrace = [],
} = {}) {
  const targetSceneIds = Array.isArray(requestTrace?.targetSceneIds) ? requestTrace.targetSceneIds : []
  const parsedById = new Map((Array.isArray(parsedTrace) ? parsedTrace : []).map((entry) => [entry.sceneId, entry]))
  const persistenceById = new Map((Array.isArray(persistenceTrace) ? persistenceTrace : []).map((entry) => [entry.sceneId, entry]))
  const rawById = new Map((Array.isArray(rawTrace?.targetTraces) ? rawTrace.targetTraces : []).map((entry) => [entry.sceneId, entry]))

  const requestPromptOmission = targetSceneIds.some((sceneId) => requestTrace?.promptSceneCoverage?.[sceneId] === false)
  const selectionBug = targetSceneIds.length === 0
  const rawPersistenceOmission = targetSceneIds.some((sceneId) => {
    const rawEntry = rawById.get(sceneId)
    const parsedEntry = parsedById.get(sceneId)
    const persistenceEntry = persistenceById.get(sceneId)
    return rawEntry?.rawBlockDetected && parsedEntry?.parseResultPresent && persistenceEntry?.storedRawTrace === false
  })
  const perSceneParseAbort = targetSceneIds.some((sceneId, index) => {
    const parsedEntry = parsedById.get(sceneId)
    if (parsedEntry?.parseResultPresent) return false
    return targetSceneIds.slice(index + 1).some((laterSceneId) => rawById.get(laterSceneId)?.rawBlockDetected && parsedById.get(laterSceneId)?.parseResultPresent)
  })
  const sceneIdMismatch = Boolean(rawTrace?.unexpectedSceneIds?.length)
  const batchOrderingIssue = Boolean(rawTrace?.suspectedTailSceneDropout)
  const truncationOrEarlyStop = Boolean(rawTrace?.looksTruncated && rawTrace?.suspectedTailSceneDropout)

  return {
    sceneSelectionBug: selectionBug,
    requestPromptOmission,
    modelOutputTruncationOrEarlyStop: truncationOrEarlyStop,
    rawResponsePersistenceOmission: rawPersistenceOmission,
    perSceneParsePersistLoopAbort: perSceneParseAbort,
    sceneIdBoundaryMismatch: sceneIdMismatch,
    batchSizeOrOrderingTailDropout: batchOrderingIssue,
  }
}
