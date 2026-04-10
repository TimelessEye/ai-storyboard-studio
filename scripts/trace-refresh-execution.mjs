import fs from 'node:fs/promises'
import path from 'node:path'

import { generateText } from '../src/utils/gemini.js'
import { recomputeProjectRenderStates } from '../src/utils/renderState.js'
import { canonicalizeSceneContextPayload, parseSceneContextBlocks } from '../src/utils/sceneContextParser.js'
import {
  analyzeRawSceneContextResponse,
  buildParsedSceneTrace,
  buildRefreshRequestTrace,
} from '../src/utils/sceneRefreshTrace.js'
import {
  buildFinalSceneContextPrompt,
  evaluateSoftSceneContextExpectation,
} from '../src/utils/finalSceneContextPrompt.js'

const ROOT = 'D:\\06_project\\ai-storyboard-studio'
const FIXTURE_PATH = path.join(ROOT, 'TEST.json')
const MAX_OUTPUT_TOKENS = 8192
const TARGETS = {
  timeOfDay: ['scene_1775740012457_7', 'scene_1775740012457_8'],
  backgroundPresence: ['scene_1775740012457_7', 'scene_1775740012457_8'],
  shotRefinement: ['scene_1775740012457_6', 'scene_1775740012457_7', 'scene_1775740012457_8'],
  weatherCondition: ['scene_1775740012457_7', 'scene_1775740012457_8'],
}

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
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

function getPreviousAuthoritativeScene(scenes, index) {
  for (let currentIndex = index - 1; currentIndex >= 0; currentIndex -= 1) {
    const candidate = scenes[currentIndex]
    if ((candidate?.authorityStatus || '') === 'authoritative') return candidate
  }
  return null
}

function printJson(label, value) {
  console.log(`${label}: ${JSON.stringify(value, null, 2)}`)
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || ''
  const content = await fs.readFile(FIXTURE_PATH, 'utf8')
  const project = recomputeProjectRenderStates(JSON.parse(content))
  const scenes = Array.isArray(project.scenes) ? project.scenes : []
  const targetSceneIds = [...new Set(Object.values(TARGETS).flat())]
  const refreshTargets = scenes.filter((scene) => targetSceneIds.includes(scene.id))
  const prompt = buildFinalSceneContextPrompt(project, scenes)
  const requestTrace = buildRefreshRequestTrace(prompt, refreshTargets, MAX_OUTPUT_TOKENS)

  console.log('=== Refresh Request Trace ===')
  printJson('batchSceneIds', requestTrace.targetSceneIds)
  printJson('promptMetrics', {
    promptLength: requestTrace.promptLength,
    estimatedPromptTokens: requestTrace.estimatedPromptTokens,
    maxOutputTokens: requestTrace.maxOutputTokens,
    promptSceneCoverage: requestTrace.promptSceneCoverage,
  })
  printJson('softFieldPromptRequirements', {
    requiresTimeOfDay: /TIME_OF_DAY:/i.test(prompt),
    requiresWeatherCondition: /WEATHER_CONDITION:/i.test(prompt),
    requiresBackgroundPresence: /BACKGROUND_PRESENCE:/i.test(prompt),
    requiresShotRefinement: /\[SHOT_REFINEMENT\]/i.test(prompt),
  })

  console.log('\n=== Soft Context Contract ===')
  targetSceneIds.forEach((sceneId) => {
    const index = scenes.findIndex((scene) => scene.id === sceneId)
    const scene = scenes[index]
    const previousAuthoritativeScene = getPreviousAuthoritativeScene(scenes, index)
    const contract = {
      sceneId,
      timeOfDay: evaluateSoftSceneContextExpectation('timeOfDay', scene, previousAuthoritativeScene),
      weatherCondition: evaluateSoftSceneContextExpectation('weatherCondition', scene, previousAuthoritativeScene),
      backgroundPresence: evaluateSoftSceneContextExpectation('backgroundPresence', scene, previousAuthoritativeScene),
      shotRefinement: evaluateSoftSceneContextExpectation('shotRefinement', scene, previousAuthoritativeScene),
    }
    printJson('contract', contract)
  })

  if (!apiKey) {
    console.log('\nNo GEMINI_API_KEY or GOOGLE_API_KEY is available in this shell. Skipping live traced refresh execution.')
    return
  }

  const raw = await generateText({ prompt, apiKey, maxOutputTokens: MAX_OUTPUT_TOKENS })
  const rawTrace = analyzeRawSceneContextResponse(raw, requestTrace.targetSceneIds)
  const parsed = parseFinalSceneContextResponse(raw)
  const parsedTrace = buildParsedSceneTrace(parsed, requestTrace.targetSceneIds)
  const parsedById = new Map(
    (Array.isArray(parsed?.scenes) ? parsed.scenes : [])
      .map((scene) => [normalizeText(scene?.id || scene?.scene_id), scene])
      .filter(([sceneId]) => Boolean(sceneId))
  )

  console.log('\n=== Live Raw Response Trace ===')
  printJson('rawMetrics', {
    rawLength: rawTrace.rawLength,
    estimatedRawTokens: rawTrace.estimatedRawTokens,
    sceneIdsInRaw: rawTrace.sceneIdsInRaw,
    looksTruncated: rawTrace.looksTruncated,
    suspectedTailSceneDropout: rawTrace.suspectedTailSceneDropout,
    unexpectedSceneIds: rawTrace.unexpectedSceneIds,
  })

  console.log('\n=== Target Scene Trace ===')
  requestTrace.targetSceneIds.forEach((sceneId) => {
    const rawEntry = rawTrace.targetTraces.find((entry) => entry.sceneId === sceneId) || null
    const parseEntry = parsedTrace.find((entry) => entry.sceneId === sceneId) || null
    const parsedScene = parsedById.get(sceneId) || null
    printJson('sceneTrace', {
      sceneId,
      rawSceneIdMentioned: rawEntry?.rawSceneIdMentioned || false,
      rawBlockDetected: rawEntry?.rawBlockDetected || false,
      rawBlockIndex: rawEntry?.rawBlockIndex ?? -1,
      parseResultPresent: parseEntry?.parseResultPresent || false,
      storedRawTraceAvailableInParsedScene: Boolean(parsedScene?.debug_raw_parser_fields),
      parsedFieldPresence: parsedScene?.debug_raw_parser_fields?.presence || null,
      parsedCanonicalValues: parsedScene ? {
        time_of_day: normalizeText(parsedScene.time_of_day),
        weather_condition: normalizeText(parsedScene.weather_condition),
        background_presence: normalizeText(parsedScene.background_presence),
        shot_refinement: normalizeText(parsedScene.shot_refinement),
      } : null,
    })
  })
}

main().catch((error) => {
  console.error('trace-refresh-execution failed')
  console.error(error)
  process.exit(1)
})
