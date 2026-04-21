import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const BASE_TARGETS = [
  { id: 'TEST7', file: 'TEST7 pre-image generation(step3).json' },
  { id: 'TEST8', file: 'TEST8.json' },
  { id: 'actual-user-script', file: 'actual-user-script.app-loadable.json' },
]
const TARGETS = [
  ...BASE_TARGETS,
  ...(fs.existsSync(path.join(ROOT, 'TEST1-live-current.json')) ? [{ id: 'TEST1-live-current', file: 'TEST1-live-current.json' }] : []),
  ...(fs.existsSync(path.join(ROOT, 'TEST9.json')) ? [{ id: 'TEST9', file: 'TEST9.json' }] : []),
  ...(fs.existsSync(path.join(ROOT, 'TEST10.json')) ? [{ id: 'TEST10', file: 'TEST10.json' }] : []),
]
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function readApiKey() {
  for (const name of ['.env.local', '.env']) {
    const file = path.join(ROOT, name)
    if (!fs.existsSync(file)) continue
    const match = fs.readFileSync(file, 'utf8').match(/^(?:VITE_GEMINI_API_KEY|GEMINI_API_KEY)=(.+)$/m)
    if (match) return match[1].trim().replace(/^['"]|['"]$/g, '')
  }
  return ''
}

function sanitizeStep3RuntimeMetadata(project = {}) {
  const sanitized = JSON.parse(JSON.stringify(project || {}))
  const originalState = project?.step3AnalysisState && typeof project.step3AnalysisState === 'object'
    ? project.step3AnalysisState
    : {}
  const originalRunRecords = Array.isArray(originalState.runRecords) ? originalState.runRecords.length : 0
  const originalPassOutputs = originalState.passOutputs && typeof originalState.passOutputs === 'object'
    ? Object.keys(originalState.passOutputs).length
    : 0
  const originalPassDiagnostics = originalState.passDiagnostics && typeof originalState.passDiagnostics === 'object'
    ? Object.keys(originalState.passDiagnostics).length
    : 0
  sanitized.step3AnalysisState = {
    pipelineVersion: '',
    passOutputs: {},
    passDiagnostics: {},
    proposalStateByCharacter: {},
    candidateDiagnostics: {},
    enrichmentDiagnostics: {},
    runRecords: [],
    cacheMetadata: {
      verificationSanitizedAt: new Date().toISOString(),
      originalRunRecords,
      originalPassOutputs,
      originalPassDiagnostics,
    },
  }
  let removedProjectedCharacterPayloads = 0
  if (Array.isArray(sanitized.characters)) {
    sanitized.characters = sanitized.characters.map((character) => {
      if (!character || typeof character !== 'object') return character
      const state = String(character.sheetSerializationState || '')
      const source = String(character.sheetSerializationSource || '')
      const projected = /approved_projection/i.test(state) || /grounded_slots|trusted_prior_plus_grounded/i.test(source)
      if (!projected) return character
      removedProjectedCharacterPayloads += 1
      const next = { ...character }
      delete next.characterSheetPrincipleState
      delete next.characterSheetVariantProjection
      delete next.biometricSlotStates
      next.biometric_description_en = ''
      next.sheet_biometric_description_en = ''
      next.sheet_grounded_biometric_en = ''
      next.sheet_style_default_biometric_en = ''
      next.sheet_unknown_biometric_en = ''
      next.sheet_biometric_summary_en = ''
      next.sheet_identity_summary_en = ''
      next.base_styling_core_en = ''
      next.styling_description_en = ''
      next.sheet_base_styling_en = ''
      next.sheet_grounded_styling_en = ''
      next.sheet_style_default_styling_en = ''
      next.sheet_unknown_styling_en = ''
      next.sheet_wardrobe_notes_en = ''
      next.sheet_styling_summary_en = ''
      next.sheetSerializationState = ''
      next.sheetSerializationSource = ''
      return next
    })
  }
  return {
    sanitized,
    sanitationReport: {
      sanitizedFixture: true,
      removedRunRecords: originalRunRecords,
      removedPassOutputBuckets: originalPassOutputs,
      removedPassDiagnosticBuckets: originalPassDiagnostics,
      removedProjectedCharacterPayloads,
      staleEmbeddedPayloadIgnored: true,
    },
  }
}

function createSanitizedFixture(target) {
  const sourcePath = path.join(ROOT, target.file)
  const original = JSON.parse(fs.readFileSync(sourcePath, 'utf8'))
  const { sanitized, sanitationReport } = sanitizeStep3RuntimeMetadata(original)
  const outDir = path.join(ROOT, 'tmp_verification', 'sanitized')
  fs.mkdirSync(outDir, { recursive: true })
  const outPath = path.join(outDir, `${target.id}.fresh-input.json`)
  fs.writeFileSync(outPath, JSON.stringify(sanitized, null, 2))
  return {
    filePath: outPath,
    sanitationReport,
  }
}

async function connect() {
  const page = await (await fetch('http://127.0.0.1:9222/json/new?http://127.0.0.1:5173', { method: 'PUT' })).json()
  if (!page?.webSocketDebuggerUrl) throw new Error('No CDP page found')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', reject, { once: true })
  })
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    if (!message.id || !pending.has(message.id)) return
    const { resolve, reject, timeout } = pending.get(message.id)
    pending.delete(message.id)
    clearTimeout(timeout)
    if (message.error) reject(new Error(message.error.message || JSON.stringify(message.error)))
    else resolve(message.result)
  })
  return {
    targetId: page.id,
    ws,
    send(method, params = {}) {
      const callId = ++id
      ws.send(JSON.stringify({ id: callId, method, params }))
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          pending.delete(callId)
          reject(new Error(`CDP timeout: ${method}`))
        }, 900000)
        pending.set(callId, { resolve, reject, timeout })
      })
    },
    async close() {
      if (ws.readyState === WebSocket.CLOSED) return
      if (ws.readyState === WebSocket.CLOSING) {
        await new Promise((resolve) => {
          ws.addEventListener('close', resolve, { once: true })
          setTimeout(resolve, 1000)
        })
        return
      }
      await new Promise((resolve) => {
        ws.addEventListener('close', resolve, { once: true })
        setTimeout(resolve, 1000)
        ws.close()
      })
    },
  }
}

async function evaluate(client, expression, awaitPromise = true) {
  const result = await client.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture: true })
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'Runtime.evaluate failed')
  return result.result?.value
}

async function uploadProject(client, filePath) {
  const deadline = Date.now() + 20000
  while (Date.now() < deadline) {
    const document = await client.send('DOM.getDocument', { depth: -1, pierce: true })
    let input = await client.send('DOM.querySelector', { nodeId: document.root.nodeId, selector: 'input[accept=".json"]' })
    if (!input.nodeId) {
      input = await client.send('DOM.querySelector', { nodeId: document.root.nodeId, selector: 'input[type="file"]' })
    }
    if (input.nodeId) {
      await client.send('DOM.setFileInputFiles', { nodeId: input.nodeId, files: [filePath] })
      return
    }
    await sleep(500)
  }
  throw new Error('file input not found')
}

async function resetAppPage(client) {
  await client.send('Page.navigate', { url: `http://127.0.0.1:5173/?verifyFresh=${Date.now()}` })
  await sleep(1500)
}

const DATA_EXPR = `(() => {
  const root = document.getElementById('root');
  if (!root) return null;
  const rootKey = Object.keys(root).find((key) => key.startsWith('__reactContainer'));
  const start = rootKey ? (root[rootKey]?.current || root[rootKey]) : null;
  const seen = new Set();
  const stack = [start].filter(Boolean);
  while (stack.length) {
    const fiber = stack.pop();
    if (!fiber || seen.has(fiber)) continue;
    seen.add(fiber);
    const props = fiber.memoizedProps || {};
    const typeName = fiber.type?.name || fiber.elementType?.name || '';
    if (typeName === 'Step3Analysis' && props.data) {
      const data = props.data;
      return {
        characters: Array.isArray(data?.characters) ? data.characters.map((character) => ({
          name: character?.name || '',
          biometric_description_en: character?.biometric_description_en || '',
          sheet_biometric_description_en: character?.sheet_biometric_description_en || '',
          sheet_biometric_summary_en: character?.sheet_biometric_summary_en || '',
          base_styling_core_en: character?.base_styling_core_en || '',
          styling_description_en: character?.styling_description_en || '',
          sheet_base_styling_en: character?.sheet_base_styling_en || '',
          sheet_styling_summary_en: character?.sheet_styling_summary_en || '',
          characterSheetBiometricProjection: character?.characterSheetBiometricProjection
            ? {
                selectedSource: character.characterSheetBiometricProjection?.selectedSource || '',
                selectedValue: character.characterSheetBiometricProjection?.selectedValue || '',
                selectedDisposition: character.characterSheetBiometricProjection?.selectedDisposition || '',
                qualityScore: character.characterSheetBiometricProjection?.qualityScore ?? null,
                biometricLowInfo: Boolean(character.characterSheetBiometricProjection?.biometricLowInfo),
              }
            : null,
          characterSheetVariantProjection: character?.characterSheetVariantProjection
            ? {
                selectedSource: character.characterSheetVariantProjection?.selectedSource || '',
                selectedValue: character.characterSheetVariantProjection?.selectedValue || '',
                selectedDisposition: character.characterSheetVariantProjection?.selectedDisposition || '',
                qualityScore: character.characterSheetVariantProjection?.qualityScore ?? null,
                stylingLowInfo: Boolean(character.characterSheetVariantProjection?.stylingLowInfo),
                stylingSingleAxisOnly: Boolean(character.characterSheetVariantProjection?.stylingSingleAxisOnly),
              }
            : null,
          characterSheetPrincipleState: character?.characterSheetPrincipleState
            ? {
                detailTier: character.characterSheetPrincipleState?.detailTier || '',
                mvcsState: character.characterSheetPrincipleState?.mvcsState || null,
                residualIssues: character.characterSheetPrincipleState?.residualIssues || null,
              }
            : null,
        })) : [],
        locations: Array.isArray(data?.locations) ? data.locations.map((location) => ({
          name: location?.name || '',
          description: location?.description || location?.description_en || '',
          semantic_note_en: location?.semantic_note_en || '',
        })) : [],
        props: Array.isArray(data?.props) ? data.props.map((prop) => ({
          prop_id: prop?.prop_id || '',
          name: prop?.name || '',
          description_en: prop?.description_en || '',
          visual_content: prop?.visual_content || '',
          semantic_note_en: prop?.semantic_note_en || '',
        })) : [],
        step3AnalysisState: {
          runRecords: Array.isArray(data?.step3AnalysisState?.runRecords)
            ? data.step3AnalysisState.runRecords.map((record) => ({
                runId: record?.runId || '',
                trigger: record?.trigger || '',
                status: record?.status || '',
                startedAt: record?.startedAt || '',
                completedAt: record?.completedAt || '',
                recallSanityError: record?.recallSanityError || '',
                precisionSanityError: record?.precisionSanityError || '',
                authorityFailureCount: Number.isFinite(record?.authorityFailureCount) ? record.authorityFailureCount : 0,
                affectedCharacters: Array.isArray(record?.affectedCharacters) ? record.affectedCharacters : [],
                unresolvedATierCharacters: Array.isArray(record?.unresolvedATierCharacters) ? record.unresolvedATierCharacters : [],
                usedConservativeFloorCharacters: Array.isArray(record?.usedConservativeFloorCharacters) ? record.usedConservativeFloorCharacters : [],
                requiresReviewCharacters: Array.isArray(record?.requiresReviewCharacters) ? record.requiresReviewCharacters : [],
                characterAuthorityDiagnostics: Array.isArray(record?.characterAuthorityDiagnostics) ? record.characterAuthorityDiagnostics : [],
              }))
            : [],
        },
      };
    }
    if (fiber.child) stack.push(fiber.child);
    if (fiber.sibling) stack.push(fiber.sibling);
  }
  return null;
})()`

function norm(value) { return typeof value === 'string' ? value.trim() : '' }
function findChar(project, patterns) {
  const chars = Array.isArray(project?.characters) ? project.characters : []
  return chars.find((character) => patterns.some((pattern) => pattern.test(norm(character.name)))) || null
}
function summarizeProject(project) {
  const ella = findChar(project, [/^ella$/i, /엘라/])
  const sister = findChar(project, [/^sister$/i, /언니/, /older sister/i])
  const ellaBio = norm(ella?.biometric_description_en || ella?.sheet_biometric_description_en || ella?.sheet_biometric_summary_en)
  const sisterBio = norm(sister?.biometric_description_en || sister?.sheet_biometric_description_en || sister?.sheet_biometric_summary_en)
  const sisterStyle = norm([sister?.base_styling_core_en, sister?.styling_description_en, sister?.sheet_base_styling_en, sister?.sheet_styling_summary_en].filter(Boolean).join(' '))
  const photo = (project?.props || []).find((prop) => /photo/i.test(norm(prop?.name)) || norm(prop?.prop_id) === 'prop_photo')
  const letter = (project?.props || []).find((prop) => /letter/i.test(norm(prop?.name)) || norm(prop?.prop_id) === 'prop_letter')
  const locationText = (project?.locations || [])
    .filter((location) => /quiet|window|dock|waterside|boat/i.test(norm(location?.name)))
    .map((location) => `${norm(location?.name)}: ${norm(location?.description || location?.semantic_note_en)}`)
    .join(' | ')
  const photoText = norm([photo?.description_en, photo?.visual_content, photo?.semantic_note_en].filter(Boolean).join(' '))
  const letterText = norm([letter?.description_en, letter?.visual_content, letter?.semantic_note_en].filter(Boolean).join(' '))
  const sisterWords = sisterBio.split(/\s+/).filter(Boolean).length
  const sisterHasFace = /face|jaw|oval|round|angular|cheek/i.test(sisterBio)
  const sisterHasDetail = /eyes?|brows?|nose|mouth|lips?/i.test(sisterBio)
  const sisterHasBody = /frame|build|proportions?|posture|adult|elderly/i.test(sisterBio)
  const latestRunRecord = project?.step3AnalysisState?.runRecords?.at?.(-1) || {}
  return {
    status: project?.characters?.length > 0 ? 'success' : 'empty',
    characters: project?.characters?.length || 0,
    locations: project?.locations?.length || 0,
    props: project?.props?.length || 0,
    keepsElla: Boolean(ella),
    keepsSister: Boolean(sister),
    sisterBioOneLiner: /^she reads as an? (?:elderly )?adult\.?$/i.test(sisterBio) || sisterWords < 10 || !(sisterHasFace && sisterHasDetail && sisterHasBody),
    sisterStyleDrift: /shoulder-length\s+dark\s+hair|simple\s+top|\btrousers\b|a woman with [a-z- ]*hair/i.test(sisterStyle),
    ellaProseDuplicate: /,,|brows[^.]*brows|nose[^.]*nose|mouth[^.]*mouth/i.test(ellaBio),
    photoGeneric: !/Ella and her sister|young Ella|childhood photo|childhood photograph/i.test(photoText),
    letterGeneric: !/photograph reveal|photo reveal|memory context|associated with the photograph/i.test(letterText),
    keyPlaceGeneric: !/photo|letter|memory|window-side table|waterside transition|boat access|waterside scene/i.test(locationText),
    latestRunStatus: latestRunRecord?.status || '',
    latestRunId: latestRunRecord?.runId || '',
    latestRunTrigger: latestRunRecord?.trigger || '',
    latestRunCompletedAt: latestRunRecord?.completedAt || '',
    recallPassed: !norm(latestRunRecord?.recallSanityError),
    precisionPassed: !norm(latestRunRecord?.precisionSanityError),
    ellaBio: ellaBio.slice(0, 220),
    sisterBio: sisterBio.slice(0, 260),
    sisterStyle: sisterStyle.slice(0, 260),
    ellaBiometricAuthority: ella?.characterSheetBiometricProjection || null,
    ellaStylingAuthority: ella?.characterSheetVariantProjection || null,
    sisterBiometricAuthority: sister?.characterSheetBiometricProjection || null,
    sisterStylingAuthority: sister?.characterSheetVariantProjection || null,
    authorityDiagnostics: latestRunRecord?.characterAuthorityDiagnostics || null,
    authorityFailureCount: Number.isFinite(latestRunRecord?.authorityFailureCount) ? latestRunRecord.authorityFailureCount : 0,
    affectedCharacters: Array.isArray(latestRunRecord?.affectedCharacters) ? latestRunRecord.affectedCharacters : [],
    unresolvedATierCharacters: Array.isArray(latestRunRecord?.unresolvedATierCharacters) ? latestRunRecord.unresolvedATierCharacters : [],
    usedConservativeFloorCharacters: Array.isArray(latestRunRecord?.usedConservativeFloorCharacters) ? latestRunRecord.usedConservativeFloorCharacters : [],
    requiresReviewCharacters: Array.isArray(latestRunRecord?.requiresReviewCharacters) ? latestRunRecord.requiresReviewCharacters : [],
    photoText: photoText.slice(0, 260),
    letterText: letterText.slice(0, 260),
    locationText: locationText.slice(0, 320),
  }
}

async function runOne(client, target, apiKey) {
  console.error(`APP_VERIFY_START ${target.id}`)
  const { filePath, sanitationReport } = createSanitizedFixture(target)
  await resetAppPage(client)
  await evaluate(client, `localStorage.setItem('gemini_api_key', ${JSON.stringify(apiKey)}); undefined`)
  await uploadProject(client, filePath)
  await sleep(1500)
  const before = await evaluate(client, DATA_EXPR)
  const beforeRunCount = before?.step3AnalysisState?.runRecords?.length || 0
  const clicked = await evaluate(client, `(() => {
    const buttons = Array.from(document.querySelectorAll('button')).filter((button) => !button.disabled && button.offsetParent !== null);
    const run = buttons.find((button) => /재분석|다시 시도|분석/.test(button.textContent || '') && !/verification/i.test(button.textContent || ''));
    if (run) { run.click(); return { clicked: true, text: run.textContent.trim() }; }
    return { clicked: false, buttons: buttons.map((button) => button.textContent.trim()).slice(0, 12) };
  })()`)
  const deadline = Date.now() + 300000
  let last = before
  while (Date.now() < deadline) {
    const state = await evaluate(client, `(() => ({ analyzing: /분석 중|AI가 대본|analyzing/i.test(document.body.innerText || ''), data: ${DATA_EXPR} }))()`)
    last = state.data || last
    const runCount = last?.step3AnalysisState?.runRecords?.length || 0
    const hasResult = (Array.isArray(last?.characters) && last.characters.length > 0)
    if (!state.analyzing && (runCount > beforeRunCount || (!clicked.clicked && hasResult))) break
    await sleep(1500)
  }
  const after = await evaluate(client, DATA_EXPR)
  const summary = summarizeProject(after || last)
  const afterRunCount = (after || last)?.step3AnalysisState?.runRecords?.length || 0
  const freshRunObserved = afterRunCount > beforeRunCount && Boolean(summary.latestRunId)
  const verificationSource = {
    ...sanitationReport,
    sourceFixture: target.file,
    uploadedFixture: path.relative(ROOT, filePath),
    beforeRunCount,
    afterRunCount,
    freshRunObserved,
    freshRunMode: clicked.clicked ? 'manual_button_click' : (freshRunObserved ? 'auto_run_after_sanitized_load' : 'none'),
    truthSource: freshRunObserved ? 'fresh_rerun' : 'invalid_stale_or_no_rerun',
  }
  console.error(`APP_VERIFY_DONE ${target.id} ${JSON.stringify({ clicked, verificationSource, summary })}`)
  return { id: target.id, clicked, verificationSource, summary }
}

let client = null
let exitCode = 0
try {
  client = await connect()
  await client.send('Page.enable')
  await client.send('DOM.enable')
  await client.send('Runtime.enable')
  const apiKey = readApiKey()
  const requested = process.argv[2] ? String(process.argv[2]).trim() : ''
  const targets = requested
    ? TARGETS.filter((target) => target.id === requested)
    : TARGETS
  const results = []
  for (const target of targets) results.push(await runOne(client, target, apiKey))
  console.log(JSON.stringify(results, null, 2))
} catch (error) {
  exitCode = 1
  console.error(error?.stack || error?.message || String(error))
} finally {
  if (client?.targetId) {
    try {
      await fetch(`http://127.0.0.1:9222/json/close/${client.targetId}`)
    } catch {}
  }
  if (client) {
    try {
      await client.close()
    } catch {}
  }
  process.exitCode = exitCode
}
