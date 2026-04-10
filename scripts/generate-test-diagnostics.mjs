import fs from 'node:fs'
import path from 'node:path'

import { recomputeProjectRenderStates } from '../src/utils/renderState.js'
import {
  buildCharacterVariantSceneMatchMatrix,
  buildProjectSceneDiagnosticDump,
  buildRepeatedRefreshFailurePatternReport,
  buildWarningRootCauseClassification,
} from '../src/utils/renderValidation.js'
import { sanitizeBackgroundPresence, sanitizeCastHintValues } from '../src/utils/sceneWorkflow.js'

const cwd = process.cwd()
const sourcePath = path.join(cwd, 'TEST.json')
const sceneDumpPath = path.join(cwd, 'TEST_SCENE_DIAGNOSTIC_DUMP_20260409.md')
const warningBreakdownPath = path.join(cwd, 'TEST_WARNING_BREAKDOWN_20260409.md')

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

function sanitizeProjectForLoad(project) {
  const next = clone(project)
  next.scenes = (Array.isArray(next.scenes) ? next.scenes : []).map((scene) => {
    const rawFocus = Array.isArray(scene.focusCharacters) ? [...scene.focusCharacters] : []
    const rawSupporting = Array.isArray(scene.supportingCharacters) ? [...scene.supportingCharacters] : []
    const rawOffscreen = Array.isArray(scene.offscreenCharacters) ? [...scene.offscreenCharacters] : []
    const rawBackground = typeof scene.backgroundPresence === 'string' ? scene.backgroundPresence : ''

    const focusCharacters = sanitizeCastHintValues(rawFocus)
    const supportingCharacters = sanitizeCastHintValues(rawSupporting)
    const offscreenCharacters = sanitizeCastHintValues(rawOffscreen)
    const backgroundPresence = sanitizeBackgroundPresence(rawBackground)

    const rawParserBlocks = (
      rawFocus.length !== focusCharacters.length
      || rawSupporting.length !== supportingCharacters.length
      || rawOffscreen.length !== offscreenCharacters.length
      || rawBackground !== backgroundPresence
    )
      ? {
          migrationCanonicalization: {
            focusCharacters: rawFocus,
            supportingCharacters: rawSupporting,
            offscreenCharacters: rawOffscreen,
            backgroundPresence: rawBackground,
          },
        }
      : {}

    return {
      ...scene,
      focusCharacters,
      supportingCharacters,
      offscreenCharacters,
      backgroundPresence,
      debug: {
        ...(scene.debug && typeof scene.debug === 'object' ? scene.debug : {}),
        rawParserBlocks: {
          ...((scene.debug && scene.debug.rawParserBlocks && typeof scene.debug.rawParserBlocks === 'object')
            ? scene.debug.rawParserBlocks
            : {}),
          ...rawParserBlocks,
        },
      },
    }
  })
  return next
}

function issueEntries(project) {
  return (Array.isArray(project.scenes) ? project.scenes : []).flatMap((scene, index) => (
    (scene.validation?.issues || []).map((issue) => ({
      sceneId: scene.id || scene.scene_id || `scene_${index + 1}`,
      code: issue.code,
      severity: issue.severity,
    }))
  ))
}

function codeCount(entries, code) {
  return entries.filter((entry) => entry.code === code).length
}

function codeScenes(entries, code) {
  return Array.from(new Set(entries.filter((entry) => entry.code === code).map((entry) => entry.sceneId)))
}

function stringifyList(values) {
  return values.length > 0 ? values.join(', ') : '-'
}

function summarizeVariantReasons(summary = []) {
  if (!Array.isArray(summary) || summary.length === 0) return '-'
  return summary
    .map((entry) => `${entry.characterName}/${entry.variantId}=${entry.verdict} (${entry.reasons.join(',')})`)
    .join(' | ')
}

function buildSceneDumpMarkdown(sceneDump, title) {
  const parts = [`# ${title}`, '']
  sceneDump.forEach((scene) => {
    parts.push(`## ${scene.sceneId}`)
    parts.push(`- authorityStatus: ${scene.authorityStatus}`)
    parts.push(`- renderSafe: ${scene.renderSafe}`)
    parts.push(`- blocking codes: ${stringifyList(scene.blockingCodes)}`)
    parts.push(`- warning codes: ${stringifyList(scene.warningCodes)}`)
    parts.push(`- refresh status: ${scene.refreshStatus || '-'}`)
    parts.push(`- refresh failure signature: ${scene.refreshFailureSignature || '-'}`)
    parts.push(`- missing soft metadata fields: ${stringifyList(scene.missingSoftMetadataFields)}`)
    parts.push(`- prompt context provenance (environment): ${stringifyList(scene.promptContextProvenance.environment)}`)
    parts.push(`- prompt context provenance (local staging): ${stringifyList(scene.promptContextProvenance.localStaging)}`)
    parts.push(`- character variant contract audit summary: ${summarizeVariantReasons(scene.variantContractAuditSummary)}`)
    parts.push(`- scene.variant_assignments: ${JSON.stringify(scene.variantAssignments)}`)
    parts.push(`- top-level setting/timeOfDay/continuityMode: ${scene.topLevelAuthority.setting || '-'} / ${scene.topLevelAuthority.timeOfDay || '-'} / ${scene.topLevelAuthority.continuityMode || '-'}`)
    parts.push('')
  })
  return parts.join('\n')
}

function buildRepeatedRefreshMarkdown(report) {
  const parts = ['# TEST Repeated Refresh Signature Analysis', '', '| Category | Count | Scenes |', '| --- | ---: | --- |']
  report.categories.forEach((category) => {
    parts.push(`| ${category.label} | ${category.count} | ${stringifyList(category.sceneIds)} |`)
  })
  parts.push('', '## Scene Signatures', '')
  parts.push('| Scene | Refresh Status | Signature | Signature Fields | Consecutive Failures |', '| --- | --- | --- | --- | ---: |')
  report.scenes.forEach((scene) => {
    parts.push(`| ${scene.sceneId} | ${scene.refreshStatus || '-'} | ${scene.signature || '-'} | ${stringifyList(scene.signatureFields)} | ${scene.consecutiveRefreshFailureCount} |`)
  })
  parts.push('')
  return parts.join('\n')
}

function buildVariantMatrixMarkdown(matrix) {
  const parts = [`# ${matrix.characterName} Variant Scene-Match Matrix`, '']
  matrix.variants.forEach((variant) => {
    parts.push(`## ${variant.variantId} (${variant.variantName || 'unnamed'})`)
    parts.push(`- activationEvidence.locationIds: ${stringifyList(variant.activationEvidence.locationIds)}`)
    parts.push(`- activationEvidence.timeOfDay: ${stringifyList(variant.activationEvidence.timeOfDay)}`)
    parts.push(`- activationEvidence.keywords: ${stringifyList(variant.activationEvidence.keywords)}`)
    parts.push(`- activationEvidence.continuityModes: ${stringifyList(variant.activationEvidence.continuityModes)}`)
    parts.push(`- final verdict: ${variant.verdict}`)
    parts.push('')
    parts.push('| Scene | Explicit Assignment | Setting | Time | Continuity | Location Match | Time Match | Keyword Match | ContinuityMode Match | Hard Match | Verdict |')
    parts.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
    variant.sceneMatches.forEach((scene) => {
      parts.push(`| ${scene.sceneId} | ${scene.explicitAssignment ? 'yes' : 'no'} | ${scene.setting || '-'} | ${scene.timeOfDay || '-'} | ${scene.continuityMode || '-'} | ${scene.locationMatch === null ? '-' : scene.locationMatch ? 'yes' : 'no'} | ${scene.timeMatch === null ? '-' : scene.timeMatch ? 'yes' : 'no'} | ${scene.keywordMatch === null ? '-' : scene.keywordMatch ? 'yes' : 'no'} | ${scene.continuityModeMatch === null ? '-' : scene.continuityModeMatch ? 'yes' : 'no'} | ${scene.hardMatch ? 'yes' : 'no'} | ${scene.verdict} |`)
    })
    parts.push('')
  })
  return parts.join('\n')
}

function buildClassificationMarkdown(beforeProject, afterProject) {
  const beforeEntries = issueEntries(beforeProject)
  const afterEntries = issueEntries(afterProject)
  const beforeRoot = buildWarningRootCauseClassification(beforeProject)
  const afterRoot = buildWarningRootCauseClassification(afterProject)
  const findRoot = (entries, classification) => entries.find((entry) => entry.classification === classification) || { count: 0, sceneIds: [], warningCodes: [] }

  const sections = [
    '# TEST Warning Breakdown (2026-04-09)',
    '',
    'Method:',
    '- `Before` = stored `TEST.json` snapshot recomputed as-is.',
    '- `After` = simulated current app-load behavior: cast/background canonicalization on load, then recompute.',
    '',
    '| Warning | Classification | Before Count | After Count | Before Scenes | After Scenes |',
    '| --- | --- | ---: | ---: | --- | --- |',
    `| cast-hint corruption | parser ingress bug | ${codeCount(beforeEntries, 'scene.context.cast_hint_corruption')} | ${codeCount(afterEntries, 'scene.context.cast_hint_corruption')} | ${stringifyList(codeScenes(beforeEntries, 'scene.context.cast_hint_corruption'))} | ${stringifyList(codeScenes(afterEntries, 'scene.context.cast_hint_corruption'))} |`,
    `| soft fallback | prompt-quality fallback | ${codeCount(beforeEntries, 'scene.context.soft_fallback_applied')} | ${codeCount(afterEntries, 'scene.context.soft_fallback_applied')} | ${stringifyList(codeScenes(beforeEntries, 'scene.context.soft_fallback_applied'))} | ${stringifyList(codeScenes(afterEntries, 'scene.context.soft_fallback_applied'))} |`,
    `| repeated refresh escalation | repeated refresh without hard-success reset | ${codeCount(beforeEntries, 'scene.context.refresh_failure_repeated')} | ${codeCount(afterEntries, 'scene.context.refresh_failure_repeated')} | ${stringifyList(codeScenes(beforeEntries, 'scene.context.refresh_failure_repeated'))} | ${stringifyList(codeScenes(afterEntries, 'scene.context.refresh_failure_repeated'))} |`,
    `| variant activation warnings | variant contract mismatch | ${codeCount(beforeEntries, 'rule.variant.activation')} | ${codeCount(afterEntries, 'rule.variant.activation')} | ${stringifyList(codeScenes(beforeEntries, 'rule.variant.activation'))} | ${stringifyList(codeScenes(afterEntries, 'rule.variant.activation'))} |`,
    '',
    '## Root Cause Classification',
    '',
    '| Classification | Before Count | After Count | Before Scenes | After Scenes | Warning Codes |',
    '| --- | ---: | ---: | --- | --- | --- |',
  ]

  ;[
    'parser ingress bug',
    'variant contract mismatch',
    'repeated refresh without hard-success reset',
    'genuine soft fallback only',
  ].forEach((classification) => {
    const before = findRoot(beforeRoot, classification)
    const after = findRoot(afterRoot, classification)
    sections.push(`| ${classification} | ${before.count} | ${after.count} | ${stringifyList(before.sceneIds)} | ${stringifyList(after.sceneIds)} | ${stringifyList(after.warningCodes)} |`)
  })

  sections.push('')
  return sections.join('\n')
}

const rawProject = readJson(sourcePath)
const beforeProject = recomputeProjectRenderStates(clone(rawProject))
const afterProject = recomputeProjectRenderStates(sanitizeProjectForLoad(rawProject))

const beforeSceneDump = buildProjectSceneDiagnosticDump(beforeProject)
const repeatedRefreshReport = buildRepeatedRefreshFailurePatternReport(beforeProject)
const ella = (Array.isArray(beforeProject.characters) ? beforeProject.characters : []).find((character) => /ella/i.test(character?.name || ''))
const ellaMatrix = ella ? buildCharacterVariantSceneMatchMatrix(ella, beforeProject.scenes) : null

const sceneDumpMarkdown = [
  buildSceneDumpMarkdown(beforeSceneDump, 'TEST Scene-Level Diagnostic Dump'),
  '',
  buildRepeatedRefreshMarkdown(repeatedRefreshReport),
  '',
  ellaMatrix ? buildVariantMatrixMarkdown(ellaMatrix) : '# Ella Variant Scene-Match Matrix\n\nNo Ella character found.\n',
  '',
].join('\n')

fs.writeFileSync(sceneDumpPath, sceneDumpMarkdown, 'utf8')
fs.writeFileSync(warningBreakdownPath, buildClassificationMarkdown(beforeProject, afterProject), 'utf8')

console.log(`Wrote ${path.basename(sceneDumpPath)}`)
console.log(`Wrote ${path.basename(warningBreakdownPath)}`)
