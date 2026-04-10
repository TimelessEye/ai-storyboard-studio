import { evaluateSoftSceneContextExpectation } from './finalSceneContextPrompt.js'

const SOFT_CONTEXT_AXES = Object.freeze([
  'timeOfDay',
  'weatherCondition',
  'backgroundPresence',
  'shotRefinement',
])

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function hasBlockingIssues(scene) {
  const issues = Array.isArray(scene?.validation?.issues) ? scene.validation.issues : []
  return issues.some((issue) => issue?.blocking)
}

function getRefreshPipelineTrace(scene) {
  return scene?.debug?.refreshPipeline?.finalSceneContext || null
}

function getMissingSoftAxes(scene) {
  return SOFT_CONTEXT_AXES.filter((axis) => !normalizeText(scene?.[axis]))
}

function getPreviousAuthoritativeScene(scenes = [], currentIndex = -1) {
  for (let index = currentIndex - 1; index >= 0; index -= 1) {
    const candidate = scenes[index]
    if ((candidate?.authorityStatus || '') === 'authoritative') return candidate
  }
  return null
}

export function classifyStaleSoftContextCandidate(scene, previousAuthoritativeScene = null) {
  const missingAxes = getMissingSoftAxes(scene)
  const expectedAxes = missingAxes.filter((axis) => {
    const expectation = evaluateSoftSceneContextExpectation(axis, scene, previousAuthoritativeScene)
    return expectation.shouldAutoGenerate === true && expectation.omissionAcceptable === false
  })
  const refreshTrace = getRefreshPipelineTrace(scene)
  const hasPersistedRefreshTrace = Boolean(
    refreshTrace?.requestTrace
    || refreshTrace?.rawTrace
    || refreshTrace?.parseTrace
    || refreshTrace?.persistenceTrace
  )
  const hasLegacyParserTrace = Boolean(scene?.debug?.rawParserBlocks?.finalSceneContext)
  const candidate = Boolean(
    (scene?.authorityStatus || '') === 'authoritative'
    && !hasBlockingIssues(scene)
    && expectedAxes.length > 0
    && (!hasPersistedRefreshTrace || refreshTrace?.persistenceTrace?.storedRawTrace === false)
  )

  return {
    sceneId: normalizeText(scene?.id || scene?.scene_id),
    candidate,
    missingAxes,
    expectedAxes,
    hasPersistedRefreshTrace,
    hasLegacyParserTrace,
    refreshStatus: normalizeText(scene?.lastRefreshStatus),
    refreshFailureSignature: normalizeText(scene?.lastRefreshFailureSignature),
  }
}

export function buildProjectStaleSoftContextCandidates(projectData) {
  const scenes = Array.isArray(projectData?.scenes) ? projectData.scenes : []
  return scenes
    .map((scene, index) => classifyStaleSoftContextCandidate(
      scene,
      getPreviousAuthoritativeScene(scenes, index)
    ))
    .filter((entry) => entry.candidate)
}

export function buildRefreshPersistenceEntry({
  sceneId,
  rawTraceEntry = null,
  parseResultPresent = false,
  storedRawTrace = false,
  finalTopLevelValues = {},
} = {}) {
  return {
    sceneId: normalizeText(sceneId),
    rawBlockDetected: Boolean(rawTraceEntry?.rawBlockDetected),
    rawSceneIdMentioned: Boolean(rawTraceEntry?.rawSceneIdMentioned),
    parseResultPresent: Boolean(parseResultPresent),
    storedRawTrace: Boolean(storedRawTrace),
    finalTopLevelValues: {
      timeOfDay: normalizeText(finalTopLevelValues?.timeOfDay),
      weatherCondition: normalizeText(finalTopLevelValues?.weatherCondition),
      backgroundPresence: normalizeText(finalTopLevelValues?.backgroundPresence),
      shotRefinement: normalizeText(finalTopLevelValues?.shotRefinement),
    },
  }
}

export function buildRefreshRunMatrixEntry({
  label,
  targetSceneIds = [],
  requestTrace = null,
  rawTrace = null,
  parsedTrace = [],
  persistenceTrace = [],
} = {}) {
  const parsedById = new Map((Array.isArray(parsedTrace) ? parsedTrace : []).map((entry) => [entry.sceneId, entry]))
  const persistenceById = new Map((Array.isArray(persistenceTrace) ? persistenceTrace : []).map((entry) => [entry.sceneId, entry]))
  const rawById = new Map((Array.isArray(rawTrace?.targetTraces) ? rawTrace.targetTraces : []).map((entry) => [entry.sceneId, entry]))

  const sceneResults = (Array.isArray(targetSceneIds) ? targetSceneIds : []).map((sceneId) => {
    const rawEntry = rawById.get(sceneId) || null
    const parsedEntry = parsedById.get(sceneId) || null
    const persistenceEntry = persistenceById.get(sceneId) || null
    const finalValues = persistenceEntry?.finalTopLevelValues || {}
    const omissionReproduced = !rawEntry?.rawBlockDetected
      || !parsedEntry?.parseResultPresent
      || persistenceEntry?.storedRawTrace === false
      || !normalizeText(finalValues.timeOfDay)
      || !normalizeText(finalValues.backgroundPresence)
      || !normalizeText(finalValues.shotRefinement)

    return {
      sceneId,
      rawBlockDetected: Boolean(rawEntry?.rawBlockDetected),
      parserPresence: Boolean(parsedEntry?.parseResultPresent),
      persistedRawTrace: Boolean(persistenceEntry?.storedRawTrace),
      finalTopLevelValues: finalValues,
      omissionReproduced,
    }
  })

  return {
    label,
    targetSceneIds: Array.isArray(targetSceneIds) ? targetSceneIds : [],
    promptLength: Number(requestTrace?.promptLength || 0),
    rawLength: Number(rawTrace?.rawLength || 0),
    sceneResults,
    omissionReproduced: sceneResults.some((entry) => entry.omissionReproduced),
  }
}
