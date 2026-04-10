import fs from 'node:fs/promises'
import path from 'node:path'

import { generateText } from '../src/utils/gemini.js'
import { recomputeProjectRenderStates } from '../src/utils/renderState.js'
import { canonicalizeSceneContextPayload, parseSceneContextBlocks } from '../src/utils/sceneContextParser.js'
import {
  analyzeRawSceneContextResponse,
  buildParsedSceneTrace,
  buildRefreshRequestTrace,
  buildSceneRefreshBatches,
  classifyRefreshRootCause,
} from '../src/utils/sceneRefreshTrace.js'
import {
  buildProjectStaleSoftContextCandidates,
  buildRefreshPersistenceEntry,
  buildRefreshRunMatrixEntry,
} from '../src/utils/sceneRefreshLifecycle.js'
import { buildFinalSceneContextPrompt } from '../src/utils/finalSceneContextPrompt.js'
import {
  sanitizeBackgroundPresence,
  traceSceneContextStringFieldMerge,
} from '../src/utils/sceneWorkflow.js'
import { buildProjectValidationReport } from '../src/utils/renderValidation.js'

const ROOT = 'D:\\06_project\\ai-storyboard-studio'
const FIXTURE_PATH = path.join(ROOT, 'TEST.json')
const MAX_OUTPUT_TOKENS = 8192
const REPEAT_COUNT = 10
const TARGET_SCENE_IDS = [
  'scene_1775740012457_6',
  'scene_1775740012457_7',
  'scene_1775740012457_8',
]
const STRAY_SCENE_ZERO_ID = 'scene_1775740012457_0'

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function sanitizeWeatherCondition(value) {
  const normalized = normalizeText(value).toLowerCase()
  const allowed = new Set(['none', 'clear', 'cloudy', 'overcast', 'rain', 'storm', 'snow', 'fog'])
  return allowed.has(normalized) ? normalized : ''
}

function parseAIJson(raw) {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()
  return JSON.parse(cleaned)
}

function parseFinalSceneContextResponse(raw) {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()
  const blockPayload = parseSceneContextBlocks(cleaned)
  if (blockPayload) return blockPayload
  if (cleaned.startsWith('{')) return canonicalizeSceneContextPayload(parseAIJson(cleaned))
  throw new Error('No scene context block found in raw response.')
}

function printJson(label, value) {
  console.log(`${label}: ${JSON.stringify(value, null, 2)}`)
}

function getTargetScenes(scenes, targetIds = TARGET_SCENE_IDS) {
  const targetSet = new Set(targetIds)
  return scenes.filter((scene) => targetSet.has(scene.id))
}

function buildOrderedScenes(scenes, mode = 'all-current') {
  if (mode === 'all-reversed') return [...scenes].reverse()
  if (mode === 'targets-only-current') return getTargetScenes(scenes)
  if (mode === 'targets-only-reversed') return [...getTargetScenes(scenes)].reverse()
  if (mode === 'targets-first') {
    const targetSet = new Set(TARGET_SCENE_IDS)
    return [
      ...scenes.filter((scene) => targetSet.has(scene.id)),
      ...scenes.filter((scene) => !targetSet.has(scene.id)),
    ]
  }
  return [...scenes]
}

function buildPrompt(project, requestScenes) {
  return buildFinalSceneContextPrompt(project, requestScenes)
}

function buildPersistenceTrace(targetSceneIds, rawTrace, parsedPayload, parsedTrace) {
  const parsedSceneById = new Map(
    (Array.isArray(parsedPayload?.scenes) ? parsedPayload.scenes : [])
      .map((scene) => [normalizeText(scene?.id || scene?.scene_id), scene])
      .filter(([sceneId]) => Boolean(sceneId))
  )
  const parsedTraceById = new Map((Array.isArray(parsedTrace) ? parsedTrace : []).map((entry) => [entry.sceneId, entry]))
  const rawTraceById = new Map((Array.isArray(rawTrace?.targetTraces) ? rawTrace.targetTraces : []).map((entry) => [entry.sceneId, entry]))

  return targetSceneIds.map((sceneId) => {
    const parsedScene = parsedSceneById.get(sceneId) || null
    const parseEntry = parsedTraceById.get(sceneId) || null
    const rawEntry = rawTraceById.get(sceneId) || null
    return buildRefreshPersistenceEntry({
      sceneId,
      rawTraceEntry: rawEntry,
      parseResultPresent: Boolean(parseEntry?.parseResultPresent),
      storedRawTrace: Boolean(parsedScene?.debug_raw_parser_fields),
      finalTopLevelValues: parsedScene ? {
        timeOfDay: parsedScene.time_of_day,
        weatherCondition: parsedScene.weather_condition,
        backgroundPresence: parsedScene.background_presence,
        shotRefinement: parsedScene.shot_refinement,
      } : {},
    })
  })
}

async function runSingleRequest(project, requestScenes, targetSceneIds, apiKey) {
  const prompt = buildPrompt(project, requestScenes)
  const requestTrace = buildRefreshRequestTrace(prompt, targetSceneIds.map((sceneId) => ({ id: sceneId })), MAX_OUTPUT_TOKENS)
  const raw = await generateText({ prompt, apiKey, maxOutputTokens: MAX_OUTPUT_TOKENS })
  const rawTrace = analyzeRawSceneContextResponse(raw, requestTrace.targetSceneIds)
  const parsedPayload = parseFinalSceneContextResponse(raw)
  const parsedTrace = buildParsedSceneTrace(parsedPayload, requestTrace.targetSceneIds)
  const persistenceTrace = buildPersistenceTrace(requestTrace.targetSceneIds, rawTrace, parsedPayload, parsedTrace)
  const matrixEntry = buildRefreshRunMatrixEntry({
    label: 'single-request',
    targetSceneIds: requestTrace.targetSceneIds,
    requestTrace,
    rawTrace,
    parsedTrace,
    persistenceTrace,
  })

  return {
    requestTrace,
    rawTrace,
    parsedTrace,
    persistenceTrace,
    matrixEntry,
    parsedPayload,
    rootCause: classifyRefreshRootCause({
      requestTrace,
      rawTrace,
      parsedTrace,
      persistenceTrace,
    }),
  }
}

async function runBatchedRequests(project, orderedScenes, refreshTargets, apiKey) {
  const batches = buildSceneRefreshBatches(orderedScenes, refreshTargets, { maxTargetsPerBatch: 3 })
  const batchResults = []

  for (const batch of batches) {
    const batchResult = await runSingleRequest(project, batch.scenes, batch.sceneIds, apiKey)
    batchResults.push({
      batchId: batch.batchId,
      sceneIds: batch.sceneIds,
      ...batchResult,
    })
  }

  const sceneResultById = new Map()
  batchResults.forEach((batch) => {
    batch.matrixEntry.sceneResults.forEach((sceneResult) => {
      sceneResultById.set(sceneResult.sceneId, sceneResult)
    })
  })

  return {
    batchResults,
    matrixEntry: {
      label: 'batched-request',
      targetSceneIds: refreshTargets.map((scene) => scene.id),
      sceneResults: refreshTargets.map((scene) => sceneResultById.get(scene.id)).filter(Boolean),
      omissionReproduced: refreshTargets.some((scene) => sceneResultById.get(scene.id)?.omissionReproduced),
    },
  }
}

function summarizeRun(label, strategy, result) {
  const sceneResults = Array.isArray(result?.matrixEntry?.sceneResults) ? result.matrixEntry.sceneResults : []
  const affectedSceneIds = sceneResults.filter((entry) => entry.omissionReproduced).map((entry) => entry.sceneId)
  const affectedFields = sceneResults.flatMap((entry) => {
    const fields = []
    if (!normalizeText(entry?.finalTopLevelValues?.timeOfDay)) fields.push(`${entry.sceneId}.timeOfDay`)
    if (!normalizeText(entry?.finalTopLevelValues?.backgroundPresence)) fields.push(`${entry.sceneId}.backgroundPresence`)
    if (!normalizeText(entry?.finalTopLevelValues?.shotRefinement)) fields.push(`${entry.sceneId}.shotRefinement`)
    if (!normalizeText(entry?.finalTopLevelValues?.weatherCondition)) fields.push(`${entry.sceneId}.weatherCondition`)
    return fields
  })
  const rawBlockMissingCount = sceneResults.filter((entry) => entry.rawBlockDetected === false).length
  const straySceneZeroCount = strategy === 'single'
    ? (
        result?.rawTrace?.sceneIdsInRaw?.includes(STRAY_SCENE_ZERO_ID)
        && sceneResults.every((entry) => entry.rawBlockDetected === false)
      ? 1
      : 0
    )
    : (Array.isArray(result?.batchResults) ? result.batchResults : []).filter((batch) => (
      batch.rawTrace.sceneIdsInRaw.includes(STRAY_SCENE_ZERO_ID)
      && batch.matrixEntry.sceneResults.every((entry) => entry.rawBlockDetected === false)
    )).length

  return {
    label,
    strategy,
    omissionReproduced: Boolean(result?.matrixEntry?.omissionReproduced),
    affectedSceneIds,
    affectedFields,
    rawBlockMissingCount,
    straySceneZeroCount,
  }
}

async function runCase(project, scenes, label, options, strategy, apiKey) {
  const orderedScenes = buildOrderedScenes(scenes, options.mode)
  const refreshTargets = getTargetScenes(orderedScenes)
  if (strategy === 'batched') {
    return runBatchedRequests(project, orderedScenes, refreshTargets, apiKey)
  }
  return runSingleRequest(project, orderedScenes, refreshTargets.map((scene) => scene.id), apiKey)
}

function aggregateRuns(label, strategy, runs) {
  const omissionReproducedCount = runs.filter((run) => run.omissionReproduced).length
  const affectedSceneIds = [...new Set(runs.flatMap((run) => run.affectedSceneIds))]
  const affectedFields = [...new Set(runs.flatMap((run) => run.affectedFields))]
  const rawBlockMissingCount = runs.reduce((sum, run) => sum + run.rawBlockMissingCount, 0)
  const straySceneZeroCount = runs.reduce((sum, run) => sum + run.straySceneZeroCount, 0)

  return {
    label,
    strategy,
    repeats: runs.length,
    omissionReproducedCount,
    affectedSceneIds,
    affectedFields,
    rawBlockMissingCount,
    straySceneZeroCount,
  }
}

function countNonEmptySoftFields(project, targetSceneIds = TARGET_SCENE_IDS) {
  const targetSet = new Set(targetSceneIds)
  const counts = {
    timeOfDay: 0,
    weatherCondition: 0,
    backgroundPresence: 0,
    shotRefinement: 0,
  }

  ;(Array.isArray(project?.scenes) ? project.scenes : [])
    .filter((scene) => targetSet.has(scene.id))
    .forEach((scene) => {
      if (normalizeText(scene.timeOfDay)) counts.timeOfDay += 1
      if (normalizeText(scene.weatherCondition)) counts.weatherCondition += 1
      if (normalizeText(scene.backgroundPresence)) counts.backgroundPresence += 1
      if (normalizeText(scene.shotRefinement)) counts.shotRefinement += 1
    })

  return counts
}

function applyRefreshPreview(project, targetSceneIds, scenePayloadById, strategyResult) {
  const persistenceBySceneId = new Map()
  if (strategyResult?.persistenceTrace) {
    strategyResult.persistenceTrace.forEach((entry) => persistenceBySceneId.set(entry.sceneId, entry))
  }
  if (Array.isArray(strategyResult?.batchResults)) {
    strategyResult.batchResults.forEach((batch) => {
      batch.persistenceTrace.forEach((entry) => persistenceBySceneId.set(entry.sceneId, entry))
    })
  }

  const refreshedProject = {
    ...project,
    scenes: (Array.isArray(project?.scenes) ? project.scenes : []).map((scene) => {
      if (!targetSceneIds.includes(scene.id)) return scene
      const refreshed = scenePayloadById.get(scene.id) || null
      if (!refreshed) return scene

      const timeTrace = traceSceneContextStringFieldMerge(scene.timeOfDay, refreshed, 'time_of_day')
      const weatherTrace = traceSceneContextStringFieldMerge(scene.weatherCondition, refreshed, 'weather_condition', sanitizeWeatherCondition)
      const backgroundTrace = traceSceneContextStringFieldMerge(scene.backgroundPresence, refreshed, 'background_presence', sanitizeBackgroundPresence)
      const shotTrace = traceSceneContextStringFieldMerge(scene.shotRefinement, refreshed, 'shot_refinement')
      const persistenceTrace = persistenceBySceneId.get(scene.id) || null

      return {
        ...scene,
        timeOfDay: timeTrace.resolvedValue,
        weatherCondition: weatherTrace.resolvedValue,
        backgroundPresence: backgroundTrace.resolvedValue,
        shotRefinement: shotTrace.resolvedValue,
        debug: {
          ...((scene?.debug && typeof scene.debug === 'object') ? scene.debug : {}),
          refreshPipeline: {
            finalSceneContext: {
              requestTrace: { storedByPreview: true },
              rawTrace: { rawBlockDetected: Boolean(persistenceTrace?.rawBlockDetected) },
              parseTrace: { parseResultPresent: Boolean(persistenceTrace?.parseResultPresent) },
              persistenceTrace: {
                storedRawTrace: Boolean(persistenceTrace?.storedRawTrace),
              },
            },
          },
        },
      }
    }),
  }

  return recomputeProjectRenderStates(refreshedProject)
}

async function runActualProjectPreview(project, apiKey) {
  const targetScenes = getTargetScenes(project.scenes)
  const batchedResult = await runBatchedRequests(project, project.scenes, targetScenes, apiKey)
  const scenePayloadById = new Map()
  batchedResult.batchResults.forEach((batch) => {
    ;(Array.isArray(batch.parsedPayload?.scenes) ? batch.parsedPayload.scenes : []).forEach((scene) => {
      if (scene?.id) scenePayloadById.set(scene.id, scene)
    })
  })

  const beforeCounts = countNonEmptySoftFields(project)
  const beforeStale = buildProjectStaleSoftContextCandidates(project)
  const refreshedProject = applyRefreshPreview(project, TARGET_SCENE_IDS, scenePayloadById, batchedResult)
  const afterCounts = countNonEmptySoftFields(refreshedProject)
  const afterStale = buildProjectStaleSoftContextCandidates(refreshedProject)
  const validationReport = buildProjectValidationReport(refreshedProject)
  const internalCodes = new Set([
    'scene.context.cast_hint_corruption',
    'scene.context.soft_fallback_applied',
    'scene.context.refresh_failure_repeated',
    'rule.variant.activation',
  ])
  const leakedInternalWarnings = validationReport.userFacingIssues
    .filter((issue) => internalCodes.has(issue.code))
    .map((issue) => issue.code)

  return {
    before: {
      staleSoftContextCandidateCount: beforeStale.length,
      nonEmptySoftFieldCounts: beforeCounts,
    },
    after: {
      staleSoftContextCandidateCount: afterStale.length,
      nonEmptySoftFieldCounts: afterCounts,
    },
    omissionRecurred: Boolean(batchedResult.matrixEntry.omissionReproduced),
    leakedInternalWarnings,
  }
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || ''
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY or GOOGLE_API_KEY is required for refresh lifecycle analysis.')
  }

  const content = await fs.readFile(FIXTURE_PATH, 'utf8')
  const project = recomputeProjectRenderStates(JSON.parse(content))
  const scenes = Array.isArray(project.scenes) ? project.scenes : []

  printJson('staleCandidatesBefore', buildProjectStaleSoftContextCandidates(project))

  const cases = [
    { label: 'targets-first-full-batch', mode: 'targets-first' },
    { label: 'all-current-order', mode: 'all-current' },
    { label: 'all-current-order-repeat', mode: 'all-current' },
    { label: 'targets-only-current-order', mode: 'targets-only-current' },
    { label: 'targets-only-reversed-order', mode: 'targets-only-reversed' },
  ]

  for (const testCase of cases) {
    const fullRuns = []
    const batchedRuns = []

    for (let iteration = 0; iteration < REPEAT_COUNT; iteration += 1) {
      const fullResult = await runCase(project, scenes, testCase.label, testCase, 'single', apiKey)
      fullRuns.push(summarizeRun(testCase.label, 'single', fullResult))

      const batchedResult = await runCase(project, scenes, testCase.label, testCase, 'batched', apiKey)
      batchedRuns.push(summarizeRun(testCase.label, 'batched', batchedResult))
    }

    console.log(`\n=== Refresh Matrix Case: ${testCase.label} ===`)
    printJson('before', aggregateRuns(testCase.label, 'single', fullRuns))
    printJson('after', aggregateRuns(testCase.label, 'batched', batchedRuns))
  }

  const preview = await runActualProjectPreview(project, apiKey)
  console.log('\n=== TEST.json Project Preview ===')
  printJson('projectPreview', preview)
}

main().catch((error) => {
  console.error('refresh-lifecycle-analysis failed')
  console.error(error)
  process.exit(1)
})
