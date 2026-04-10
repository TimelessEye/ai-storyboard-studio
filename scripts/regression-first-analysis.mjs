import fs from 'node:fs/promises'
import path from 'node:path'
import JSZip from 'jszip'

import { recomputeProjectRenderStates } from '../src/utils/renderState.js'
import {
  buildCharacterVariantSceneMatchMatrix,
  buildProjectSceneDiagnosticDump,
  buildRepeatedRefreshFailurePatternReport,
  buildSceneDiagnosticPackage,
  buildWarningRootCauseClassification,
} from '../src/utils/renderValidation.js'
import { AXIS_TARGET_SEMANTICS, traceSceneContextStringFieldMerge } from '../src/utils/sceneWorkflow.js'

const ROOT = 'D:\\06_project\\ai-storyboard-studio'
const BASELINES = [
  {
    id: '2026-04-01 stable',
    kind: 'zip',
    path: 'D:\\06_project\\ai-storyboard-studio_backups\\ai-storyboard-studio_project_backup_20260401_stable.zip',
  },
  {
    id: '2026-04-08 step5_ui',
    kind: 'zip',
    path: 'D:\\06_project\\ai-storyboard-studio_backups\\ai-storyboard-studio_incident_backup_20260408_step5_ui.zip',
  },
  {
    id: 'current workspace',
    kind: 'dir',
    path: ROOT,
  },
]

const SURFACES = [
  'src/components/Step4ScriptEditFinal.jsx',
  'src/components/Step5Studio.jsx',
  'src/utils/renderState.js',
  'src/utils/renderValidation.js',
  'src/App.jsx',
  'src/utils/sceneWorkflow.js',
  'src/utils/sceneContextParser.js',
  'src/utils/step5PromptComposer.js',
]

const FIXTURE_PATH = path.join(ROOT, 'TEST.json')

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

async function fileExists(targetPath) {
  try {
    await fs.access(targetPath)
    return true
  } catch {
    return false
  }
}

async function loadZip(zipPath) {
  const content = await fs.readFile(zipPath)
  return JSZip.loadAsync(content)
}

async function readZipEntry(zip, relativePath) {
  const slashPath = relativePath.replaceAll('\\', '/')
  const backslashPath = relativePath.replaceAll('/', '\\')
  const entry = zip.file(relativePath) || zip.file(slashPath) || zip.file(backslashPath)
    || Object.values(zip.files).find((file) => (
      !file.dir && (file.name.endsWith(slashPath) || file.name.endsWith(backslashPath))
    ))
  if (!entry) return null
  return entry.async('string')
}

async function collectSurfaceSnapshot(baseline) {
  if (baseline.kind === 'dir') {
    const files = await Promise.all(SURFACES.map(async (relativePath) => {
      const targetPath = path.join(baseline.path, relativePath)
      return [relativePath, await (fileExists(targetPath) ? fs.readFile(targetPath, 'utf8') : null)]
    }))
    return Object.fromEntries(files)
  }

  const zip = await loadZip(baseline.path)
  const files = await Promise.all(SURFACES.map(async (relativePath) => (
    [relativePath, await readZipEntry(zip, relativePath)]
  )))
  return Object.fromEntries(files)
}

function buildSourceSignature(files) {
  const renderState = files['src/utils/renderState.js'] || ''
  const step4 = files['src/components/Step4ScriptEditFinal.jsx'] || ''
  const step5 = files['src/components/Step5Studio.jsx'] || ''
  const validation = files['src/utils/renderValidation.js'] || ''
  const parser = files['src/utils/sceneContextParser.js'] || ''

  return {
    hasRenderValidation: Boolean(validation),
    variantUsesEnvironmentCarry: /evaluateHardActivation\(variant,\s*scene,\s*environmentState\)/.test(renderState),
    previousVariantCarryUsesEnvironment: /metadataMatchesEnvironment\(/.test(renderState),
    resolveEnvironmentCarriesPrevious: /previousEnvironment\.timeOfDay/.test(renderState) && /previousEnvironment\.locationId/.test(renderState),
    step4MergesTimeOfDay: /timeOfDay:\s*refreshed\.time_of_day/.test(step4),
    step4MergesBackgroundPresence: /backgroundPresence:\s*refreshed\.background_presence/.test(step4),
    step4MergesShotRefinement: /shotRefinement:\s*refreshed\.shot_refinement/.test(step4),
    step4StoresRawCastHints: /supportingCharacters:\s*Array\.isArray\(refreshed\.supporting_characters\)/.test(step4),
    step5ShowsGroupedDiagnostics: /Grouped diagnostics/.test(step5),
    step5ShowsVariantAudit: /Variant contract audit/.test(step5),
    parserHasSupportingLabelBlock: /SUPPORTING_CHARACTERS/i.test(parser),
    parserHasOffscreenLabelBlock: /OFFSCREEN_CHARACTERS/i.test(parser),
  }
}

function loadFixtureProject() {
  return fs.readFile(FIXTURE_PATH, 'utf8')
    .then((content) => JSON.parse(content))
    .then((project) => recomputeProjectRenderStates(project))
}

function getPromptSourceValue(diagnosticPackage, bucket, field) {
  return diagnosticPackage?.promptContext?.sources?.[bucket]?.[field] || 'missing'
}

function buildSceneDiagnostics(projectData) {
  const scenes = Array.isArray(projectData?.scenes) ? projectData.scenes : []
  const entries = []
  let previousAuthoritativeScene = null

  scenes.forEach((scene, index) => {
    const diagnosticPackage = buildSceneDiagnosticPackage(scene, { previousAuthoritativeScene })
    entries.push({
      scene,
      index,
      sceneId: normalizeText(scene?.id || scene?.scene_id) || `scene_${index + 1}`,
      diagnosticPackage,
    })
    if ((scene?.authorityStatus || '') === 'authoritative') {
      previousAuthoritativeScene = scene
    }
  })

  return entries
}

function buildAxisVerdicts(projectData) {
  const sceneDiagnostics = buildSceneDiagnostics(projectData)
  const scenes = sceneDiagnostics.map((entry) => entry.scene)
  const ella = (projectData.characters || []).find((character) => character?.name === 'Ella' || character?.name === '엘라')
  const ellaMatrix = ella ? buildCharacterVariantSceneMatchMatrix(ella, scenes) : null

  const weatherScenes = sceneDiagnostics
    .filter(({ scene }) => normalizeText(scene?.text) && !normalizeText(scene?.weatherCondition))
    .map(({ sceneId }) => sceneId)

  const timeScenes = sceneDiagnostics
    .filter(({ scene }) => normalizeText(scene?.text) && !normalizeText(scene?.timeOfDay))
    .map(({ sceneId }) => sceneId)

  const backgroundScenes = sceneDiagnostics
    .filter(({ scene }) => normalizeText(scene?.text) && !normalizeText(scene?.backgroundPresence))
    .map(({ sceneId }) => sceneId)

  const shotScenes = sceneDiagnostics
    .filter(({ scene }) => normalizeText(scene?.text) && !normalizeText(scene?.shotRefinement))
    .map(({ sceneId }) => sceneId)

  const timePromptCarryScenes = sceneDiagnostics
    .filter(({ diagnosticPackage }) => getPromptSourceValue(diagnosticPackage, 'environment', 'timeOfDay') === 'same_group_carry')
    .map(({ sceneId }) => sceneId)

  const backgroundFallbackScenes = sceneDiagnostics
    .filter(({ diagnosticPackage }) => {
      const source = getPromptSourceValue(diagnosticPackage, 'environment', 'backgroundPresence')
      return source === 'same_group_carry' || source === 'missing'
    })
    .map(({ sceneId }) => sceneId)

  const shotFallbackScenes = sceneDiagnostics
    .filter(({ diagnosticPackage }) => getPromptSourceValue(diagnosticPackage, 'environment', 'shotRefinement') !== 'authoritative')
    .map(({ sceneId }) => sceneId)

  const variantBreakdown = {
    expectedStrictBaseFallback: [],
    strictContractMismatch: [],
    actualRegression: [],
  }

  if (ellaMatrix) {
    ellaMatrix.variants.forEach((variant) => {
      const sceneMatches = Array.isArray(variant.sceneMatches) ? variant.sceneMatches : []
      const carriedEnvironmentMatches = sceneMatches.filter((entry) => {
        const scene = scenes.find((candidate) => normalizeText(candidate?.id || candidate?.scene_id) === entry.sceneId)
        const env = scene?.render_state?.environment || {}
        const locationId = normalizeText(env.locationId).toLowerCase()
        const timeOfDay = normalizeText(env.timeOfDay).toLowerCase()
        const evidence = variant.activationEvidence || {}
        const locationEvidence = Array.isArray(evidence.locationIds) ? evidence.locationIds.map((value) => normalizeText(value).toLowerCase()).filter(Boolean) : []
        const timeEvidence = Array.isArray(evidence.timeOfDay) ? evidence.timeOfDay.map((value) => normalizeText(value).toLowerCase()).filter(Boolean) : []
        const locationMatch = locationEvidence.length > 0 && locationEvidence.some((candidate) => (
          candidate === locationId || locationId.includes(candidate) || candidate.includes(locationId)
        ))
        const timeMatch = timeEvidence.length > 0 && timeEvidence.includes(timeOfDay)
        return !entry.explicitAssignment && !entry.hardMatch && (locationMatch || timeMatch)
      })

      if (sceneMatches.some((entry) => entry.verdict === 'activatable')) {
        variantBreakdown.expectedStrictBaseFallback.push({
          variantId: variant.variantId,
          scenes: sceneMatches.filter((entry) => entry.verdict === 'activatable').map((entry) => entry.sceneId),
        })
      } else if (carriedEnvironmentMatches.length > 0) {
        variantBreakdown.actualRegression.push({
          variantId: variant.variantId,
          scenes: carriedEnvironmentMatches.map((entry) => entry.sceneId),
        })
      } else {
        variantBreakdown.strictContractMismatch.push({
          variantId: variant.variantId,
          scenes: sceneMatches.map((entry) => entry.sceneId),
        })
      }
    })
  }

  return {
    weatherCondition: {
      regression: 'no confirmed regression',
      firstFailingLayer: weatherScenes.length > 0 ? 'refresh merge' : 'none',
      affectedScenes: weatherScenes,
    },
    timeOfDay: {
      regression: timeScenes.length > 0 ? 'yes' : 'no',
      firstFailingLayer: timeScenes.length > 0 ? 'refresh merge' : 'none',
      affectedScenes: timeScenes,
      promptCarryScenes: timePromptCarryScenes,
    },
    backgroundPresence: {
      regression: backgroundScenes.length > 0 ? 'yes' : 'no',
      firstFailingLayer: backgroundScenes.length > 0 ? 'parser ingest / refresh merge' : 'none',
      affectedScenes: backgroundScenes,
      promptFallbackScenes: backgroundFallbackScenes,
    },
    shotRefinement: {
      regression: shotScenes.length > 0 ? 'yes' : 'no',
      firstFailingLayer: shotScenes.length > 0 ? 'refresh merge' : 'none',
      affectedScenes: shotScenes,
      promptFallbackScenes: shotFallbackScenes,
    },
    variantActivation: {
      regression: variantBreakdown.actualRegression.length > 0 ? 'yes' : 'no',
      firstFailingLayer: variantBreakdown.actualRegression.length > 0 ? 'render-state / activation consumption' : 'authoring contract',
      affectedScenes: Array.from(new Set(variantBreakdown.actualRegression.flatMap((entry) => entry.scenes))),
      buckets: variantBreakdown,
    },
  }
}

function buildAxisSemanticsAnalysis(axis, verdict, snapshots = []) {
  const stable = snapshots.find((entry) => entry.id === '2026-04-01 stable')?.signature || {}
  const step5Ui = snapshots.find((entry) => entry.id === '2026-04-08 step5_ui')?.signature || {}
  const current = snapshots.find((entry) => entry.id === 'current workspace')?.signature || {}

  switch (axis) {
    case 'timeOfDay':
      return {
        baselineAssessment: verdict.regression === 'yes'
          ? 'desirable behavior partially hidden by weaker diagnostics'
          : 'no confirmed superiority in baseline',
        baselineWasSuperior: 'not proven',
        currentRecoveryPath: 'preserve same-scene authoritative timeOfDay on weak refresh payloads, while keeping cross-scene carry prompt-only.',
        sideEffectGuardrails: [
          'Do not reintroduce authoritative cross-scene timeOfDay carry.',
          'Do not allow prompt fallback timeOfDay to influence variant activation.',
        ],
      }
    case 'backgroundPresence':
      return {
        baselineAssessment: current.parserHasSupportingLabelBlock
          ? 'desirable parser safety restored, remaining baseline advantage not proven'
          : 'hidden-by-weaker-diagnostics behavior',
        baselineWasSuperior: 'no',
        currentRecoveryPath: 'keep parser-clean canonical backgroundPresence and preserve same-scene values when refresh is weak; use prompt fallback only for soft occupancy guidance.',
        sideEffectGuardrails: [
          'Do not let parser labels persist in canonical state.',
          'Do not let prompt fallback hide authoritative background absence.',
        ],
      }
    case 'shotRefinement':
      return {
        baselineAssessment: verdict.regression === 'yes'
          ? 'desirable scene-local preservation, not baseline carry, should be restored'
          : 'no confirmed superiority in baseline',
        baselineWasSuperior: 'not proven',
        currentRecoveryPath: 'preserve same-scene shotRefinement unless refresh returns a non-empty replacement; deterministic prompt seed rebuild may assist composition without filling top-level authority.',
        sideEffectGuardrails: [
          'Do not same-group carry visualPromptSeed.',
          'Do not treat seed rebuild as authoritative shotRefinement.',
        ],
      }
    case 'weatherCondition':
      return {
        baselineAssessment: 'no confirmed regression; earlier behavior may have been hidden by weaker diagnostics',
        baselineWasSuperior: 'not proven',
        currentRecoveryPath: 'retain existing scene-local weather when refresh is weak, and keep prompt-level continuity carry non-authoritative.',
        sideEffectGuardrails: [
          'Do not make weather carry authoritative.',
          'Do not let weather fallback backfill stored top-level metadata.',
        ],
      }
    case 'variantActivation':
      return {
        baselineAssessment: (stable.variantUsesEnvironmentCarry || step5Ui.variantUsesEnvironmentCarry)
          ? 'accidental baseline behavior'
          : 'strict contract already aligned',
        baselineWasSuperior: 'no',
        currentRecoveryPath: 'keep strict scene-local activation inputs and treat missing matches as contract mismatch or expected base fallback, not regression.',
        sideEffectGuardrails: [
          'Do not restore environment-carry-based variant activation.',
          'Do not let prompt fallback or carried environment reactivate previous variants.',
        ],
      }
    default:
      return {
        baselineAssessment: 'unknown',
        baselineWasSuperior: 'unknown',
        currentRecoveryPath: 'unknown',
        sideEffectGuardrails: [],
      }
  }
}

function buildAffectedSceneFieldTrace(projectData) {
  const scenes = Array.isArray(projectData?.scenes) ? projectData.scenes : []
  const targets = {
    timeOfDay: new Set(['scene_1775740012457_7', 'scene_1775740012457_8']),
    backgroundPresence: new Set(['scene_1775740012457_7', 'scene_1775740012457_8']),
    shotRefinement: new Set(['scene_1775740012457_6', 'scene_1775740012457_7', 'scene_1775740012457_8']),
    weatherCondition: new Set(['scene_1775740012457_7', 'scene_1775740012457_8']),
  }

  const fieldMap = {
    timeOfDay: { parserField: 'time_of_day', topLevelField: 'timeOfDay' },
    backgroundPresence: { parserField: 'background_presence', topLevelField: 'backgroundPresence' },
    shotRefinement: { parserField: 'shot_refinement', topLevelField: 'shotRefinement' },
    weatherCondition: { parserField: 'weather_condition', topLevelField: 'weatherCondition' },
  }

  const result = {}
  Object.entries(targets).forEach(([axis, ids]) => {
    const mapping = fieldMap[axis]
    result[axis] = scenes
      .filter((scene) => ids.has(normalizeText(scene?.id || scene?.scene_id)))
      .map((scene, index) => {
        const sceneId = normalizeText(scene?.id || scene?.scene_id) || `scene_${index + 1}`
        const raw = scene?.debug?.rawParserBlocks?.finalSceneContext || null
        const refreshPipeline = scene?.debug?.refreshPipeline?.finalSceneContext || null
        const mergeTrace = scene?.debug?.mergeTrace?.finalSceneContext?.[mapping.topLevelField]
          || traceSceneContextStringFieldMerge(scene?.[mapping.topLevelField], null, mapping.parserField)
        const rawFieldExists = raw?.presence && Object.prototype.hasOwnProperty.call(raw.presence, mapping.parserField)
          ? raw.presence[mapping.parserField]
          : null
        const parsedCanonicalValue = mergeTrace
          ? mergeTrace.parsedCanonicalValue
          : null
        const sameScenePreservedValue = mergeTrace
          ? mergeTrace.sameScenePreservedValue
          : normalizeText(scene?.[mapping.topLevelField])

        return {
          sceneId,
          rawFieldExists,
          parserPresence: mergeTrace ? mergeTrace.parserPresence : null,
          parsedCanonicalValue,
          weakOrEmpty: mergeTrace ? mergeTrace.weakOrEmpty : null,
          mergeDecision: mergeTrace ? mergeTrace.decision : 'trace-unavailable',
          sameScenePreservedValueExisted: mergeTrace ? mergeTrace.preservedValueExists : Boolean(sameScenePreservedValue),
          sameScenePreservedValue,
          topLevelValue: normalizeText(scene?.[mapping.topLevelField]),
          refreshStatus: normalizeText(scene?.lastRefreshStatus),
          refreshPipelineTrace: refreshPipeline ? {
            requestTrace: refreshPipeline.requestTrace,
            rawTrace: refreshPipeline.rawTrace,
            parseTrace: refreshPipeline.parseTrace,
            persistenceTrace: refreshPipeline.persistenceTrace,
            rootCauseHypotheses: refreshPipeline.rootCauseHypotheses,
          } : null,
        }
      })
  })

  return result
}

function printSection(title) {
  console.log(`\n=== ${title} ===`)
}

function printJson(label, value) {
  console.log(`${label}: ${JSON.stringify(value, null, 2)}`)
}

async function main() {
  printSection('Stage 0 Baseline Locator')
  const snapshots = []
  for (const baseline of BASELINES) {
    const files = await collectSurfaceSnapshot(baseline)
    snapshots.push({
      ...baseline,
      files,
      signature: buildSourceSignature(files),
    })
  }

  snapshots.forEach((snapshot) => {
    console.log(`- ${snapshot.id}`)
    console.log(`  path: ${snapshot.path}`)
    console.log(`  key signature: ${JSON.stringify(snapshot.signature)}`)
  })

  printSection('Stage 1 Regression Analysis')
  const projectData = await loadFixtureProject()
  const sceneDump = buildProjectSceneDiagnosticDump(projectData)
  const repeatedRefresh = buildRepeatedRefreshFailurePatternReport(projectData)
  const warningClassification = buildWarningRootCauseClassification(projectData)
  const axisVerdicts = buildAxisVerdicts(projectData)
  const fieldTrace = buildAffectedSceneFieldTrace(projectData)

  Object.entries(axisVerdicts).forEach(([axis, verdict]) => {
    console.log(`\n[${axis}]`)
    printJson('verdict', {
      ...verdict,
      targetSemantics: AXIS_TARGET_SEMANTICS[axis] || '',
      semanticsAnalysis: buildAxisSemanticsAnalysis(axis, verdict, snapshots),
    })
  })

  printSection('Current Fixture Scene-Level Snapshot')
  sceneDump.forEach((entry) => {
    console.log(`${entry.sceneId} | authority=${entry.authorityStatus} | renderSafe=${entry.renderSafe} | refresh=${entry.refreshStatus} | blocking=${entry.blockingCodes.join(',') || '(none)'} | warnings=${entry.warningCodes.join(',') || '(none)'}`)
  })

  printSection('Affected Scene Field Trace')
  Object.entries(fieldTrace).forEach(([axis, entries]) => {
    console.log(`\n[${axis}]`)
    printJson('trace', entries)
  })

  printSection('Repeated Refresh Pattern Breakdown')
  printJson('categories', repeatedRefresh.categories)

  printSection('Root Cause Classification')
  printJson('classification', warningClassification)

  const ella = (projectData.characters || []).find((character) => character?.name === 'Ella' || character?.name === '엘라')
  if (ella) {
    printSection('Ella Variant Scene-Match Matrix')
    printJson('ellaMatrix', buildCharacterVariantSceneMatchMatrix(ella, projectData.scenes || []))
  }

  printSection('Stage 3 CTA Mapping Candidates')
  printJson('ctaCandidates', [])
}

main().catch((error) => {
  console.error('regression-first-analysis failed')
  console.error(error)
  process.exitCode = 1
})
