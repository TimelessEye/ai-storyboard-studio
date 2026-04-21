import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const TARGETS = [
  { id: 'TEST7', file: 'TEST7 pre-image generation(step3).json' },
  { id: 'TEST8', file: 'TEST8.json' },
  { id: 'actual-user-script', file: 'actual-user-script.app-loadable.json' },
]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function readApiKey() {
  for (const name of ['.env.local', '.env']) {
    const file = path.join(ROOT, name)
    if (!fs.existsSync(file)) continue
    const content = fs.readFileSync(file, 'utf8')
    const match = content.match(/^(?:VITE_GEMINI_API_KEY|GEMINI_API_KEY)=(.+)$/m)
    if (match) return match[1].trim().replace(/^['"]|['"]$/g, '')
  }
  return ''
}

async function cdpJson(endpoint) {
  const response = await fetch(endpoint)
  if (!response.ok) throw new Error(`CDP HTTP ${response.status} for ${endpoint}`)
  return response.json()
}

async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', reject, { once: true })
  })
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) reject(new Error(message.error.message || JSON.stringify(message.error)))
      else resolve(message.result)
    }
  })
  return {
    send(method, params = {}) {
      const callId = ++id
      ws.send(JSON.stringify({ id: callId, method, params }))
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          pending.delete(callId)
          reject(new Error(`CDP timeout: ${method}`))
        }, 300000)
        pending.set(callId, {
          resolve: (value) => {
            clearTimeout(timeout)
            resolve(value)
          },
          reject: (error) => {
            clearTimeout(timeout)
            reject(error)
          },
        })
      })
    },
    close() { ws.close() },
  }
}

async function evaluate(client, expression, awaitPromise = true) {
  const result = await client.send('Runtime.evaluate', {
    expression,
    awaitPromise,
    returnByValue: true,
    userGesture: true,
  })
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text || 'Runtime.evaluate failed')
  }
  return result.result?.value
}

async function uploadProject(client, filePath) {
  const document = await client.send('DOM.getDocument', { depth: -1, pierce: true })
  const input = await client.send('DOM.querySelector', {
    nodeId: document.root.nodeId,
    selector: 'input[accept=".json"]',
  })
  if (!input.nodeId) throw new Error('file input not found')
  await client.send('DOM.setFileInputFiles', { nodeId: input.nodeId, files: [filePath] })
}

function norm(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function findChar(project, patterns) {
  const chars = Array.isArray(project.characters) ? project.characters : []
  return chars.find((character) => patterns.some((pattern) => pattern.test(norm(character.name)))) || null
}

function summarizeProject(project) {
  const ella = findChar(project, [/^ella$/i, /엘라/])
  const sister = findChar(project, [/^sister$/i, /언니/, /older sister/i])
  const ellaBio = norm(ella?.biometric_description_en || ella?.sheet_biometric_description_en || ella?.sheet_biometric_summary_en)
  const sisterBio = norm(sister?.biometric_description_en || sister?.sheet_biometric_description_en || sister?.sheet_biometric_summary_en)
  const sisterStyle = norm([
    sister?.base_styling_core_en,
    sister?.styling_description_en,
    sister?.sheet_base_styling_en,
    sister?.sheet_styling_summary_en,
  ].filter(Boolean).join(' '))
  const sisterWords = sisterBio.split(/\s+/).filter(Boolean).length
  const sisterHasFace = /face|jaw|oval|round|angular|cheek/i.test(sisterBio)
  const sisterHasDetail = /eyes?|brows?|nose|mouth|lips?/i.test(sisterBio)
  const sisterHasBody = /frame|build|proportions?|posture|adult|elderly/i.test(sisterBio)
  return {
    status: project.characters?.length > 0 ? 'success' : 'empty',
    characters: project.characters?.length || 0,
    locations: project.locations?.length || 0,
    props: project.props?.length || 0,
    keepsElla: Boolean(ella),
    keepsSister: Boolean(sister),
    sisterBioOneLiner: /^she reads as an? (?:elderly )?adult\.?$/i.test(sisterBio) || sisterWords < 10 || !(sisterHasFace && sisterHasDetail && sisterHasBody),
    sisterStyleDrift: /shoulder-length\s+dark\s+hair|simple\s+top|\btrousers\b/i.test(sisterStyle),
    ellaProseDuplicate: /,,|brows[^.]*brows|nose[^.]*nose|mouth[^.]*mouth/i.test(ellaBio),
    ellaBio: ellaBio.slice(0, 280),
    sisterBio: sisterBio.slice(0, 280),
    sisterStyle: sisterStyle.slice(0, 280),
    latestRun: project.step3AnalysisState?.runRecords?.at?.(-1) || null,
  }
}

async function runOne(client, target, apiKey) {
  console.error(`VERIFY_START ${target.id}`)
  await evaluate(client, `localStorage.setItem('gemini_api_key', ${JSON.stringify(apiKey)}); undefined`)
  console.error(`VERIFY_KEY ${target.id}`)
  await evaluate(client, `window.__lastSavedProject = ''; window.__savedProjectError = ''; const oldCreate = URL.createObjectURL.bind(URL); URL.createObjectURL = (blob) => { try { blob.text().then((text) => { window.__lastSavedProject = text }).catch((error) => { window.__savedProjectError = String(error?.message || error) }) } catch (error) { window.__savedProjectError = String(error?.message || error) } return oldCreate(blob) }; undefined`)
  console.error(`VERIFY_HOOK ${target.id}`)
  await uploadProject(client, path.join(ROOT, target.file))
  console.error(`VERIFY_UPLOADED ${target.id}`)
  await sleep(1500)
  const clicked = await evaluate(client, `(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const visible = buttons.filter((button) => !button.disabled && button.offsetParent !== null);
    const run = visible.find((button) => /재분석|다시 시도|분석/.test(button.textContent || '') && !/verification/i.test(button.textContent || ''));
    if (run) { run.click(); return { clicked: true, text: run.textContent.trim(), buttons: visible.map((b) => b.textContent.trim()) }; }
    return { clicked: false, buttons: visible.map((b) => b.textContent.trim()) };
  })()`)
  console.error(`VERIFY_CLICK ${target.id} ${JSON.stringify(clicked)}`)
  const deadline = Date.now() + 240000
  let stableSeenAt = 0
  while (Date.now() < deadline) {
    const state = await evaluate(client, `(() => {
      const text = document.body.innerText || '';
      const buttons = Array.from(document.querySelectorAll('button')).filter((button) => button.offsetParent !== null).map((button) => button.textContent.trim());
      return {
        analyzing: /분석 중|AI가 대본|analyzing/i.test(text),
        error: /분석 실패|failed/i.test(text),
        hasRunButton: buttons.some((text) => /재분석|다시 시도|분석/.test(text) && !/verification/i.test(text)),
        body: text.slice(0, 500),
      };
    })()`)
    if (state.error) break
    if (!state.analyzing && state.hasRunButton) {
      if (!stableSeenAt) stableSeenAt = Date.now()
      if (Date.now() - stableSeenAt > 2500) break
    } else {
      stableSeenAt = 0
    }
    await sleep(1000)
  }
  console.error(`VERIFY_DONE_WAIT ${target.id}`)
  const saved = await evaluate(client, `(() => {
    window.__lastSavedProject = '';
    const buttons = Array.from(document.querySelectorAll('button')).filter((button) => button.offsetParent !== null);
    const save = buttons.find((button) => /프로젝트 저장|저장/.test(button.textContent || '')) || buttons.at(4) || buttons.at(-1);
    if (!save) return { clicked: false, buttons: buttons.map((b) => b.textContent.trim()) };
    save.click();
    return { clicked: true, text: save.textContent.trim(), buttons: buttons.map((b) => b.textContent.trim()) };
  })()`)
  console.error(`VERIFY_SAVE_CLICK ${target.id} ${JSON.stringify(saved)}`)
  let savedText = ''
  for (let index = 0; index < 50; index += 1) {
    savedText = await evaluate(client, `window.__lastSavedProject || ''`)
    if (savedText) break
    await sleep(200)
  }
  if (!savedText) throw new Error(`save capture failed for ${target.id}: ${JSON.stringify({ clicked, saved })}`)
  const project = JSON.parse(savedText)
  return { id: target.id, clicked, saved, summary: summarizeProject(project) }
}

const pages = await cdpJson('http://127.0.0.1:9222/json')
let page = pages.find((entry) => entry.type === 'page' && entry.webSocketDebuggerUrl)
if (!page) throw new Error('No CDP page found')
const client = await connect(page.webSocketDebuggerUrl)
try {
  await client.send('Page.enable')
  await client.send('DOM.enable')
  await client.send('Runtime.enable')
  await evaluate(client, `location.href = 'http://127.0.0.1:5173'; undefined`)
  await sleep(1500)
  const apiKey = readApiKey()
  const requested = process.argv[2] ? String(process.argv[2]).trim() : ''
  const targets = requested
    ? TARGETS.filter((target) => target.id === requested)
    : TARGETS
  const results = []
  for (const target of targets) {
    results.push(await runOne(client, target, apiKey))
  }
  console.log(JSON.stringify(results, null, 2))
} finally {
  client.close()
}
