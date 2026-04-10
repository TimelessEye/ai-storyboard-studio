import { useEffect, useRef, useState } from 'react'
import { generateText } from '../utils/gemini'
import { recomputeProjectRenderStates } from '../utils/renderState'
import { canonicalizeSceneContextPayload, parseSceneContextBlocks } from '../utils/sceneContextParser'
import { buildFinalSceneContextPrompt } from '../utils/finalSceneContextPrompt'
import {
  analyzeRawSceneContextResponse,
  buildSceneRefreshBatches,
  buildParsedSceneTrace,
  buildRefreshRequestTrace,
  classifyRefreshRootCause,
} from '../utils/sceneRefreshTrace'
import {
  mergeSceneContextArrayField,
  mergeSceneContextStringField,
  traceSceneContextArrayFieldMerge,
  traceSceneContextStringFieldMerge,
  buildEffectivePromptContext,
  buildPromptContextSourceSummary,
  buildSceneReviewRequiredFields,
  computeRefreshFailureState,
  DERIVED_SCENE_FIELDS,
  inferSceneRefreshStatus,
  markSceneDirtyFields,
  sanitizeBackgroundPresence,
  sceneHasText,
  isAuthoritativeScene,
} from '../utils/sceneWorkflow'

function markSceneForRefresh(scene, overrides = {}, { boundarySource = 'manual_edit' } = {}) {
  return markSceneDirtyFields(
    scene,
    DERIVED_SCENE_FIELDS,
    {
      ...overrides,
      promptUserEdited: overrides.promptUserEdited ?? false,
      prompt: overrides.prompt ?? scene?.prompt,
      characterPromptNeedsRefresh: false,
    },
    {
      authorityStatus: 'suggestion',
      boundarySource,
      resetReviewRequired: true,
    }
  )
}

function getPromotionBlockingCodes(scene) {
  const issues = Array.isArray(scene?.validation?.issues) ? scene.validation.issues : []
  return issues
    .filter((issue) => issue?.blocking)
    .map((issue) => issue.code)
}

function buildRefreshFailureSignature(status, reviewRequiredFields = []) {
  const normalizedFields = [...new Set((Array.isArray(reviewRequiredFields) ? reviewRequiredFields : []).filter(Boolean))].sort()
  if (!status || status === 'ok' || normalizedFields.length === 0) return ''
  return `${status}:${normalizedFields.join(',')}`
}

function buildPromotionSummary(scene) {
  const reviewRequiredFields = buildSceneReviewRequiredFields(scene)
  const blockingCodes = getPromotionBlockingCodes(scene)
  return {
    reviewRequiredFields,
    blockingCodes,
    canPromote: sceneHasText(scene) ? blockingCodes.length === 0 : true,
  }
}

function repairJson(str) {
  let result = ''
  let inString = false
  let escaped = false

  for (let i = 0; i < str.length; i += 1) {
    const c = str[i]
    if (escaped) {
      result += c
      escaped = false
      continue
    }
    if (c === '\\') {
      result += c
      escaped = true
      continue
    }
    if (c === '"') {
      inString = !inString
      result += c
      continue
    }
    if (inString) {
      if (c === '\n') { result += '\\n'; continue }
      if (c === '\r') { result += '\\r'; continue }
      if (c === '\t') { result += '\\t'; continue }
    }
    result += c
  }

  // Remove trailing commas before closing braces/brackets.
  result = result.replace(/,\s*([}\]])/g, '$1')

  // Repair missing commas between adjacent array/object/string elements.
  result = result
    .replace(/([}\]])\s*(?=[{[])/g, '$1, ')
    .replace(/([}\]"])\s*(?=")/g, '$1, ')
    .replace(/(")\s*(?=[-0-9[{])/g, '$1, ')
    .replace(/(\btrue\b|\bfalse\b|\bnull\b|\d)\s*(?=[{["-]|\btrue\b|\bfalse\b|\bnull\b|\d)/g, '$1, ')

  return result
}

function extractLikelyJsonBlock(str) {
  const start = str.indexOf('{')
  const end = str.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) return str
  return str.slice(start, end + 1)
}

function tryParseWithSeparatorRepair(str, maxAttempts = 8) {
  let current = str

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return JSON.parse(current)
    } catch (error) {
      const message = String(error?.message || '')
      const match = message.match(/position (\d+)/i)
      const pos = match ? Number(match[1]) : -1

      if (pos < 0) throw error

      if (/Expected ',' or '\]' after array element/i.test(message) || /Expected ',' or '}' after property value/i.test(message)) {
        let left = pos - 1
        while (left >= 0 && /\s/.test(current[left])) left -= 1
        let right = pos
        while (right < current.length && /\s/.test(current[right])) right += 1

        const prev = left >= 0 ? current[left] : ''
        const next = right < current.length ? current[right] : ''

        const prevLooksComplete = /["\]}\d]/.test(prev) || /[el]/.test(prev)
        const nextLooksLikeValue = /["[{tfn\-0-9]/.test(next)

        if (prevLooksComplete && nextLooksLikeValue) {
          current = `${current.slice(0, right)}, ${current.slice(right)}`
          continue
        }
      }

      throw error
    }
  }

  return JSON.parse(current)
}

function parseAIJson(raw) {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()
  const extracted = extractLikelyJsonBlock(cleaned)
  try {
    return tryParseWithSeparatorRepair(extracted)
  } catch {
    return tryParseWithSeparatorRepair(repairJson(extracted))
  }
}

function sanitizeWeatherCondition(value) {
  const normalized = (value || '').trim().toLowerCase()
  const allowed = new Set(['none', 'clear', 'cloudy', 'overcast', 'rain', 'storm', 'snow', 'fog'])
  return allowed.has(normalized) ? normalized : ''
}

function hasUsablePromptSeed(value) {
  if (typeof value !== 'string') return false
  const normalized = value.trim()
  if (!normalized) return false
  if (/^SPATIAL_GROUP_ID:/i.test(normalized)) return false
  if (/^WEATHER_CONDITION:/i.test(normalized)) return false
  if (normalized.length < 60) return false
  if (!/[.!?]"?$/.test(normalized)) return false
  return true
}

function parseFinalSceneContextResponse(raw) {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()
  const blockPayload = parseSceneContextBlocks(cleaned)
  if (blockPayload) return blockPayload

  if (cleaned.startsWith('{')) {
    return canonicalizeSceneContextPayload(parseAIJson(cleaned))
  }

  throw new Error('장면 컨텍스트 블록을 찾지 못했습니다.')
}

async function generateStructuredContextWithRetry({ prompt, apiKey, maxOutputTokens, retries = 2 }) {
  let lastError = null
  let lastTrace = null

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const retryPrompt = attempt === 0
      ? prompt
      : `${prompt}\n\nIMPORTANT RETRY INSTRUCTION:\nYour previous response was invalid. Return ONLY the requested block format. Do NOT return JSON. Do NOT start with { or [. Do not include markdown fences or commentary.`

    try {
      const raw = await generateText({ prompt: retryPrompt, apiKey, maxOutputTokens })
      const parsed = parseFinalSceneContextResponse(raw)
      return {
        parsed,
        trace: {
          attempt,
          raw,
          rawLength: raw.length,
        },
      }
    } catch (error) {
      lastError = error
      lastTrace = {
        attempt,
        error: error?.message || String(error),
      }
    }
  }

  if (lastError && lastTrace) lastError.refreshTrace = lastTrace
  throw lastError || new Error('Structured context parsing failed')
}

function normalizeBatchLocation(name, locations = []) {
  if (!name) return ''
  const exact = locations.find((location) => location.name === name)
  if (exact) return exact.name
  const partial = locations.find((location) => location.name.includes(name) || name.includes(location.name))
  return partial?.name || name
}

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function mergeParserDebugPayload(scene, refreshed) {
  const parserDebug = refreshed?.debug_raw_parser_fields && typeof refreshed.debug_raw_parser_fields === 'object'
    ? refreshed.debug_raw_parser_fields
    : null

  if (!parserDebug) return scene?.debug || undefined

  return {
    ...(scene?.debug && typeof scene.debug === 'object' ? scene.debug : {}),
    rawParserBlocks: {
      ...((scene?.debug && typeof scene.debug === 'object' && scene.debug.rawParserBlocks && typeof scene.debug.rawParserBlocks === 'object')
        ? scene.debug.rawParserBlocks
        : {}),
      finalSceneContext: parserDebug,
    },
  }
}

function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function matchesSceneCandidate(text, candidate) {
  const normalizedText = normalizeText(text)
  const normalizedCandidate = normalizeText(candidate)
  if (!normalizedText || !normalizedCandidate) return false

  if (/^[\x00-\x7F]+$/.test(normalizedCandidate)) {
    return new RegExp(`\\b${escapeRegExp(normalizedCandidate)}\\b`, 'i').test(normalizedText)
  }

  return normalizedText.includes(normalizedCandidate)
}

function sceneMentionsAuthoredProp(scene, prop) {
  const sceneText = normalizeText(scene?.text)
  if (!sceneText) return false

  const candidates = [
    prop?.name,
    prop?.prop_id,
    ...(Array.isArray(prop?.aliases) ? prop.aliases : []),
  ]
    .map(normalizeText)
    .filter(Boolean)

  return candidates.some((candidate) => matchesSceneCandidate(sceneText, candidate))
}

function sceneInteractsWithProp(scene, prop) {
  const interactions = Array.isArray(scene?.physical_interactions) ? scene.physical_interactions : []
  const candidates = [
    prop?.prop_id,
    prop?.name,
    ...(Array.isArray(prop?.aliases) ? prop.aliases : []),
  ]
    .map((value) => normalizeText(value).toLowerCase())
    .filter(Boolean)

  return interactions.some((interaction) => {
    const targetId = normalizeText(interaction?.target_id).toLowerCase()
    return Boolean(targetId) && candidates.includes(targetId)
  })
}

function buildAutoResolvedPropsInScene(scene, allProps = []) {
  const currentPropsInScene = Array.isArray(scene?.props_in_scene) ? scene.props_in_scene : []
  const scenePropOverrides = scene?.scenePropOverrides && typeof scene.scenePropOverrides === 'object'
    ? scene.scenePropOverrides
    : {}

  const authoredMatches = allProps
    .filter((prop) => (
      sceneMentionsAuthoredProp(scene, prop)
      || sceneInteractsWithProp(scene, prop)
      || Boolean(scenePropOverrides[prop?.prop_id])
    ))
    .map((prop) => prop.prop_id)

  return [...new Set([...currentPropsInScene, ...authoredMatches])]
}

function SceneCard({ scene, index, total, onChange, onDelete, onAddBelow, onMergeUp, onMergeDown }) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [localText, setLocalText] = useState(scene.text)
  const textareaRef = useRef(null)
  const debounceRef = useRef(null)

  // 부모 scene.text 변경 시 로컬 동기화 (머지/분리 등 외부 변경)
  useEffect(() => { setLocalText(scene.text) }, [scene.text])

  useEffect(() => {
    const ta = textareaRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = `${ta.scrollHeight}px`
  }, [localText])

  // 언마운트 시 pending 디바운스 즉시 flush
  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current) }, [])

  const handleTextChange = (e) => {
    const newText = e.target.value
    setLocalText(newText)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      onChange({ ...markSceneForRefresh(scene, { text: newText, is_manually_edited: true }, { boundarySource: 'manual_edit' }) })
    }, 300)
  }

  return (
    <div className="group bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden hover:border-gray-700 transition-colors">
      <div className="px-4 pt-4 pb-2 flex items-start gap-3">
        <div className="flex-shrink-0 w-7 h-7 rounded-lg bg-gray-800 border border-gray-700 flex items-center justify-center text-xs font-bold text-gray-500 mt-0.5">
          {index + 1}
        </div>
        <textarea
          ref={textareaRef}
          value={localText}
          onChange={handleTextChange}
          className="flex-1 bg-transparent text-sm text-gray-200 leading-relaxed resize-none focus:outline-none placeholder-gray-700 min-h-[40px]"
          placeholder="장면 내용을 입력하세요..."
        />
      </div>

      <div className="px-4 pb-3 flex items-center justify-between border-t border-gray-800/50">
        <span className="text-xs text-gray-700 font-mono">{localText.length}자{scene.is_manually_edited ? ' · 수동편집' : ''}</span>

        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <Btn title="위 장면과 합치기" disabled={index === 0} onClick={onMergeUp}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
          </Btn>
          <Btn title="아래 장면과 합치기" disabled={index === total - 1} onClick={onMergeDown}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </Btn>

          <div className="w-px h-4 bg-gray-800 mx-0.5" />

          <Btn title="아래에 장면 추가" onClick={onAddBelow}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </Btn>

          {confirmDelete ? (
            <div className="flex items-center gap-1 ml-1">
              <span className="text-xs text-red-400">삭제?</span>
              <button onClick={onDelete} className="text-xs px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white transition-colors">확인</button>
              <button onClick={() => setConfirmDelete(false)} className="text-xs px-2 py-0.5 rounded bg-gray-700 hover:bg-gray-600 text-gray-300 transition-colors">취소</button>
            </div>
          ) : (
            <Btn title="장면 삭제" danger onClick={() => setConfirmDelete(true)}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </Btn>
          )}
        </div>
      </div>
    </div>
  )
}

function Btn({ children, title, onClick, disabled, danger }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`p-1.5 rounded-lg transition-colors ${
        disabled
          ? 'text-gray-800 cursor-not-allowed'
          : danger
            ? 'text-gray-600 hover:text-red-400 hover:bg-red-400/10'
            : 'text-gray-600 hover:text-gray-300 hover:bg-gray-700'
      }`}
    >
      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        {children}
      </svg>
    </button>
  )
}

export default function Step4ScriptEditFinal({ data, onChange, onNext, onPrev, apiKey }) {
  const scenes = data.scenes || []
  const totalChars = scenes.reduce((sum, scene) => sum + (scene.text || '').length, 0)
  const [finalizing, setFinalizing] = useState(false)
  const [finalizeError, setFinalizeError] = useState('')
  const [promotionBlockedScenes, setPromotionBlockedScenes] = useState([])

  const updateScenes = (next) => onChange({ ...data, scenes: next })

  const updateScene = (id, updated) => {
    updateScenes(scenes.map((scene) => (scene.id === id ? updated : scene)))
  }

  const deleteScene = (id) => {
    updateScenes(scenes.filter((scene) => scene.id !== id))
  }

  const addBelow = (idx) => {
    const parentScene = idx >= 0 ? scenes[idx] : scenes[scenes.length - 1]
    const newScene = markSceneForRefresh({
      id: `scene_${Date.now()}`,
      text: '',
      summary: '',
      characters: parentScene?.characters || [],
      setting: '',
      timeOfDay: '',
      backgroundId: null,
      characterSelectionLocked: false,
      is_manually_edited: false,
      props_in_scene: [],
      variant_assignments: {},
      authorityStatus: 'suggestion',
      boundarySource: 'manual_add',
      contextDirtyFields: [],
      reviewRequiredFields: [],
      contextRefreshAttemptCount: 0,
      lastRefreshStatus: 'incomplete',
    }, {}, { boundarySource: 'manual_add' })
    const next = [...scenes]
    next.splice(idx + 1, 0, newScene)
    updateScenes(next)
  }

  const mergeUp = (idx) => {
    if (idx === 0) return
    const next = [...scenes]
    const mergedProps = [...new Set([
      ...(next[idx - 1].props_in_scene || []),
      ...(next[idx].props_in_scene || []),
    ])]
    const merged = markSceneForRefresh(next[idx - 1], {
      text: `${next[idx - 1].text}\n${next[idx].text}`,
      characters: next[idx - 1].characterSelectionLocked
        ? (next[idx - 1].characters || [])
        : ((next[idx - 1].characters && next[idx - 1].characters.length > 0)
            ? next[idx - 1].characters
            : (next[idx].characters || [])),
      is_manually_edited: false,
      props_in_scene: mergedProps,
      variant_assignments: { ...(next[idx - 1].variant_assignments || {}), ...(next[idx].variant_assignments || {}) },
    }, { boundarySource: 'manual_merge' })
    next.splice(idx - 1, 2, merged)
    updateScenes(next)
  }

  const mergeDown = (idx) => {
    if (idx === scenes.length - 1) return
    const next = [...scenes]
    const mergedProps = [...new Set([
      ...(next[idx].props_in_scene || []),
      ...(next[idx + 1].props_in_scene || []),
    ])]
    const merged = markSceneForRefresh(next[idx], {
      text: `${next[idx].text}\n${next[idx + 1].text}`,
      characters: next[idx].characterSelectionLocked
        ? (next[idx].characters || [])
        : ((next[idx].characters && next[idx].characters.length > 0)
            ? next[idx].characters
            : (next[idx + 1].characters || [])),
      is_manually_edited: false,
      props_in_scene: mergedProps,
      variant_assignments: { ...(next[idx].variant_assignments || {}), ...(next[idx + 1].variant_assignments || {}) },
    }, { boundarySource: 'manual_merge' })
    next.splice(idx, 2, merged)
    updateScenes(next)
  }

  const finalizeAuthorityPromotion = (candidateProjectData) => {
    const recomputedProject = recomputeProjectRenderStates(candidateProjectData)
    const evaluatedScenes = recomputedProject.scenes.map((scene) => {
      if (!sceneHasText(scene)) {
        return {
          ...scene,
          authorityStatus: 'suggestion',
          contextDirtyFields: [],
          reviewRequiredFields: [],
          sceneContextNeedsRefresh: false,
          lastRefreshStatus: inferSceneRefreshStatus(scene),
        }
      }

      const promotionSummary = buildPromotionSummary(scene)
      const refreshStatus = inferSceneRefreshStatus(scene)
      const refreshFailureState = computeRefreshFailureState(
        scene,
        refreshStatus,
        buildRefreshFailureSignature(refreshStatus, promotionSummary.reviewRequiredFields)
      )
      if (promotionSummary.canPromote) {
        return {
          ...scene,
          authorityStatus: 'authoritative',
          contextDirtyFields: [],
          reviewRequiredFields: promotionSummary.reviewRequiredFields,
          sceneContextNeedsRefresh: false,
          lastRefreshStatus: refreshStatus,
          ...refreshFailureState,
        }
      }

      return {
        ...scene,
        authorityStatus: 'suggestion',
        contextDirtyFields: [],
        reviewRequiredFields: promotionSummary.reviewRequiredFields,
        sceneContextNeedsRefresh: false,
        lastRefreshStatus: refreshStatus,
        ...refreshFailureState,
      }
    })

    const promotedProject = recomputeProjectRenderStates({
      ...recomputedProject,
      scenes: evaluatedScenes,
    })

    let previousAuthoritativeScene = null
    const blockedScenes = promotedProject.scenes
      .filter((scene) => sceneHasText(scene))
      .map((scene) => {
        const promptContext = buildEffectivePromptContext(scene, previousAuthoritativeScene)
        const sourceSummary = buildPromptContextSourceSummary(promptContext.sources, [
          'setting',
          'timeOfDay',
          'weatherCondition',
          'backgroundPresence',
          'shotRefinement',
          'visualPromptSeed',
        ])

        if (isAuthoritativeScene(scene)) {
          previousAuthoritativeScene = scene
          return null
        }

        return {
          id: scene.id,
          label: scene.id || scene.scene_id || 'scene',
          reviewRequiredFields: scene.reviewRequiredFields || [],
          blockingCodes: getPromotionBlockingCodes(scene),
          sourceSummary,
        }
      })
      .filter(Boolean)

    return {
      project: promotedProject,
      blockedScenes,
    }
  }

  const handleNext = async () => {
    if (scenes.length === 0 || finalizing) return
    setFinalizeError('')
    setPromotionBlockedScenes([])

    const refreshTargets = scenes.filter((scene) =>
      (scene.text || '').trim() && (
        scene.sceneContextNeedsRefresh ||
        (scene.contextDirtyFields || []).length > 0 ||
        !scene.summary ||
        !scene.setting ||
        !scene.timeOfDay ||
        !scene.visualPromptSeed ||
        !Array.isArray(scene.focusCharacters) ||
        !Array.isArray(scene.supportingCharacters) ||
        !Array.isArray(scene.offscreenCharacters) ||
        !scene.backgroundPresence ||
        !scene.shotRefinement
      )
    )

    if (!apiKey && refreshTargets.length > 0) {
      const { project, blockedScenes } = finalizeAuthorityPromotion({ ...data, scenes })
      onChange(project)
      setPromotionBlockedScenes(blockedScenes)
      setFinalizeError('API 키가 없어 Step4 scene context를 다시 계산할 수 없습니다. review-required scene를 먼저 해결하세요.')
      return
    }

    if (refreshTargets.length === 0) {
      const { project, blockedScenes } = finalizeAuthorityPromotion({ ...data, scenes })
      onChange(project)
      if (blockedScenes.length > 0) {
        setPromotionBlockedScenes(blockedScenes)
        setFinalizeError('일부 scene가 authoritative로 승격되지 못했습니다. review-required 필드를 먼저 해결하세요.')
        return
      }
      onNext(project)
      return
    }

    setFinalizing(true)
    try {
      const refreshBatches = buildSceneRefreshBatches(scenes, refreshTargets, { maxTargetsPerBatch: 3 })
      const batchDiagnostics = []
      const byId = new Map()
      const inferredRecurringLocations = []
      const spatialGroups = []

      for (const batch of refreshBatches) {
        const prompt = buildFinalSceneContextPrompt(data, batch.scenes)
        const requestTrace = buildRefreshRequestTrace(prompt, batch.scenes, 8192)
        console.log('[scene-refresh][request-trace]', { batchId: batch.batchId, ...requestTrace })
        const { parsed, trace: generationTrace } = await generateStructuredContextWithRetry({
          prompt,
          apiKey,
          maxOutputTokens: 8192,
          retries: 2,
        })
        const sceneResults = Array.isArray(parsed?.scenes) ? parsed.scenes : []
        const rawTrace = analyzeRawSceneContextResponse(generationTrace?.raw || '', requestTrace.targetSceneIds)
        const parsedTrace = buildParsedSceneTrace(parsed, requestTrace.targetSceneIds)
        console.log('[scene-refresh][raw-trace]', { batchId: batch.batchId, ...rawTrace })
        console.log('[scene-refresh][parsed-trace]', { batchId: batch.batchId, parsedTrace })

        sceneResults.forEach((sceneResult) => {
          if (sceneResult?.id) byId.set(sceneResult.id, sceneResult)
        })

        if (Array.isArray(parsed?.inferred_recurring_locations)) {
          parsed.inferred_recurring_locations.forEach((location, index) => {
            const normalizedLocation = {
              id: location.id || `${batch.batchId}_inferred_loc_${index}`,
              name: normalizeBatchLocation(location.name || '', [...(data.locations || []), ...(data.inferredLocations || [])]),
              description: location.description || '',
              basis: location.basis || '',
            }
            if (normalizedLocation.name) inferredRecurringLocations.push(normalizedLocation)
          })
        }

        if (Array.isArray(parsed?.spatial_groups)) {
          spatialGroups.push(...parsed.spatial_groups)
        }

        batchDiagnostics.push({
          batchId: batch.batchId,
          sceneIds: batch.sceneIds,
          requestTrace,
          rawTrace,
          parsedTrace,
        })
      }

      const refreshTargetIds = new Set(refreshTargets.map((scene) => scene.id))
      const persistenceTrace = []

      const mergedInferredLocations = [
        ...(data.inferredLocations || []),
        ...inferredRecurringLocations,
      ].filter((location, index, array) =>
        array.findIndex((candidate) => candidate.name === location.name) === index
      )
      const batchBySceneId = new Map()
      batchDiagnostics.forEach((batch) => {
        batch.sceneIds.forEach((sceneId) => {
          batchBySceneId.set(sceneId, batch)
        })
      })

      const nextScenes = scenes.map((scene) => {
        const refreshed = byId.get(scene.id)
        const sceneBatch = batchBySceneId.get(scene.id) || null
        const sceneRawEntry = sceneBatch?.rawTrace?.targetTraces?.find((entry) => entry.sceneId === scene.id) || null
        const sceneParsedEntry = sceneBatch?.parsedTrace?.find((entry) => entry.sceneId === scene.id) || null
        if (!refreshed) {
          if (!refreshTargetIds.has(scene.id)) return scene
          const reviewRequiredFields = buildSceneReviewRequiredFields(scene)
          const omissionTrace = {
            summary: traceSceneContextStringFieldMerge(scene.summary, null, 'summary'),
            setting: traceSceneContextStringFieldMerge(scene.setting, null, 'setting_name'),
            weatherCondition: traceSceneContextStringFieldMerge(scene.weatherCondition, null, 'weather_condition', sanitizeWeatherCondition),
            backgroundPresence: traceSceneContextStringFieldMerge(scene.backgroundPresence, null, 'background_presence', sanitizeBackgroundPresence),
            shotRefinement: traceSceneContextStringFieldMerge(scene.shotRefinement, null, 'shot_refinement'),
            timeOfDay: traceSceneContextStringFieldMerge(scene.timeOfDay, null, 'time_of_day'),
            _meta: {
              refreshTargeted: true,
              parsedSceneEntryReturned: false,
              rawSceneIdMentioned: sceneRawEntry?.rawSceneIdMentioned || false,
              rawBlockDetected: sceneRawEntry?.rawBlockDetected || false,
            },
          }
          persistenceTrace.push({
            sceneId: scene.id,
            storedRawTrace: false,
            parsedScenePresent: false,
            finalMergeDecision: 'leave-missing',
          })
          const refreshFailureState = computeRefreshFailureState(
            scene,
            'incomplete',
            buildRefreshFailureSignature('incomplete', reviewRequiredFields)
          )
          return markSceneDirtyFields(scene, [], {
            contextRefreshAttemptCount: (scene.contextRefreshAttemptCount || 0) + 1,
            lastRefreshStatus: 'incomplete',
            reviewRequiredFields,
            debug: {
              ...((scene?.debug && typeof scene.debug === 'object') ? scene.debug : {}),
              mergeTrace: {
                ...((scene?.debug?.mergeTrace && typeof scene.debug.mergeTrace === 'object') ? scene.debug.mergeTrace : {}),
                finalSceneContext: omissionTrace,
              },
            },
            ...refreshFailureState,
          }, {
          authorityStatus: 'suggestion',
          boundarySource: scene.boundarySource || 'auto',
          resetReviewRequired: false,
          })
        }

        // is_manually_edited 씬의 visualPromptSeed는 AI가 덮어쓰지 않음
        const protectedSeed = scene.is_manually_edited && scene.visualPromptSeed
        const nextVisualPromptSeed = protectedSeed
          ? scene.visualPromptSeed
          : (hasUsablePromptSeed(refreshed.visual_prompt_seed)
              ? refreshed.visual_prompt_seed.trim()
              : (scene.visualPromptSeed || ''))
        const mergedDebugPayload = mergeParserDebugPayload(scene, refreshed)
        const summaryTrace = traceSceneContextStringFieldMerge(scene.summary, refreshed, 'summary')
        const settingTrace = traceSceneContextStringFieldMerge(scene.setting, refreshed, 'setting_name')
        const weatherTrace = traceSceneContextStringFieldMerge(scene.weatherCondition, refreshed, 'weather_condition', sanitizeWeatherCondition)
        const spatialGroupTrace = traceSceneContextStringFieldMerge(scene.spatialGroupId, refreshed, 'spatial_group_id')
        const spatialRoleTrace = traceSceneContextStringFieldMerge(scene.spatialRole, refreshed, 'spatial_role')
        const spatialContinuityTrace = traceSceneContextStringFieldMerge(scene.spatialContinuity, refreshed, 'spatial_continuity')
        const focusTrace = traceSceneContextArrayFieldMerge(scene.focusCharacters, refreshed, 'focus_characters')
        const supportingTrace = traceSceneContextArrayFieldMerge(scene.supportingCharacters, refreshed, 'supporting_characters')
        const offscreenTrace = traceSceneContextArrayFieldMerge(scene.offscreenCharacters, refreshed, 'offscreen_characters')
        const backgroundTrace = traceSceneContextStringFieldMerge(scene.backgroundPresence, refreshed, 'background_presence', sanitizeBackgroundPresence)
        const wardrobeTrace = traceSceneContextStringFieldMerge(scene.wardrobeContinuity, refreshed, 'wardrobe_continuity')
        const shotTrace = traceSceneContextStringFieldMerge(scene.shotRefinement, refreshed, 'shot_refinement')
        const timeTrace = traceSceneContextStringFieldMerge(scene.timeOfDay, refreshed, 'time_of_day')
        const mergedSummary = summaryTrace.resolvedValue
        const mergedSettingName = settingTrace.resolvedValue
        const mergedWeatherCondition = weatherTrace.resolvedValue
        const mergedSpatialGroupId = spatialGroupTrace.resolvedValue
        const mergedSpatialRole = spatialRoleTrace.resolvedValue
        const mergedSpatialContinuity = spatialContinuityTrace.resolvedValue
        const mergedFocusCharacters = focusTrace.resolvedValue
        const mergedSupportingCharacters = supportingTrace.resolvedValue
        const mergedOffscreenCharacters = offscreenTrace.resolvedValue
        const mergedBackgroundPresence = backgroundTrace.resolvedValue
        const mergedWardrobeContinuity = wardrobeTrace.resolvedValue
        const mergedShotRefinement = shotTrace.resolvedValue
        const mergedTimeOfDay = timeTrace.resolvedValue
        const mergedContextTrace = {
          summary: summaryTrace,
          setting: settingTrace,
          weatherCondition: weatherTrace,
          spatialGroupId: spatialGroupTrace,
          spatialRole: spatialRoleTrace,
          spatialContinuity: spatialContinuityTrace,
          focusCharacters: focusTrace,
          supportingCharacters: supportingTrace,
          offscreenCharacters: offscreenTrace,
          backgroundPresence: backgroundTrace,
          wardrobeContinuity: wardrobeTrace,
          shotRefinement: shotTrace,
          timeOfDay: timeTrace,
          _meta: {
            refreshTargeted: refreshTargetIds.has(scene.id),
            parsedSceneEntryReturned: sceneParsedEntry?.parseResultPresent || false,
            rawSceneIdMentioned: sceneRawEntry?.rawSceneIdMentioned || false,
            rawBlockDetected: sceneRawEntry?.rawBlockDetected || false,
          },
        }
        persistenceTrace.push({
          sceneId: scene.id,
          storedRawTrace: Boolean(mergedDebugPayload?.rawParserBlocks?.finalSceneContext),
          parsedScenePresent: true,
          finalMergeDecision: {
            timeOfDay: timeTrace.decision,
            backgroundPresence: backgroundTrace.decision,
            shotRefinement: shotTrace.decision,
            weatherCondition: weatherTrace.decision,
          },
        })

        const mergedScene = {
          ...scene,
          summary: mergedSummary,
          characters: scene.characterSelectionLocked
            ? (scene.characters || [])
            : ((Array.isArray(refreshed.characters) && refreshed.characters.length > 0)
                ? refreshed.characters
                : (scene.characters || [])),
          setting: normalizeBatchLocation(mergedSettingName, [...(data.locations || []), ...mergedInferredLocations]),
          weatherCondition: mergedWeatherCondition,
          spatialGroupId: mergedSpatialGroupId,
          spatialRole: mergedSpatialRole,
          spatialContinuity: mergedSpatialContinuity,
          focusCharacters: mergedFocusCharacters,
          supportingCharacters: mergedSupportingCharacters,
          offscreenCharacters: mergedOffscreenCharacters,
          backgroundPresence: mergedBackgroundPresence,
          wardrobeContinuity: mergedWardrobeContinuity,
          shotRefinement: mergedShotRefinement,
          timeOfDay: mergedTimeOfDay,
          visualPromptSeed: nextVisualPromptSeed,
          debug: {
            ...(mergedDebugPayload || {}),
            mergeTrace: {
              ...((mergedDebugPayload?.mergeTrace && typeof mergedDebugPayload.mergeTrace === 'object')
                ? mergedDebugPayload.mergeTrace
                : {}),
              finalSceneContext: mergedContextTrace,
            },
          },
        }
        const mergedRefreshStatus = inferSceneRefreshStatus(mergedScene)
        const reviewRequiredFields = buildSceneReviewRequiredFields(mergedScene)
        const refreshFailureState = computeRefreshFailureState(
          scene,
          mergedRefreshStatus,
          buildRefreshFailureSignature(mergedRefreshStatus, reviewRequiredFields)
        )

        return markSceneDirtyFields(scene, [], {
          summary: mergedSummary,
          characters: scene.characterSelectionLocked
            ? (scene.characters || [])
            : ((Array.isArray(refreshed.characters) && refreshed.characters.length > 0)
                ? refreshed.characters
                : (scene.characters || [])),
          setting: normalizeBatchLocation(mergedSettingName, [...(data.locations || []), ...mergedInferredLocations]),
          weatherCondition: mergedWeatherCondition,
          spatialGroupId: mergedSpatialGroupId,
          spatialRole: mergedSpatialRole,
          spatialContinuity: mergedSpatialContinuity,
          focusCharacters: mergedFocusCharacters,
          supportingCharacters: mergedSupportingCharacters,
          offscreenCharacters: mergedOffscreenCharacters,
          backgroundPresence: mergedBackgroundPresence,
          wardrobeContinuity: mergedWardrobeContinuity,
          shotRefinement: mergedShotRefinement,
          timeOfDay: mergedTimeOfDay,
          visualPromptSeed: nextVisualPromptSeed,
          debug: {
            ...(mergedDebugPayload || {}),
            mergeTrace: {
              ...((mergedDebugPayload?.mergeTrace && typeof mergedDebugPayload.mergeTrace === 'object')
                ? mergedDebugPayload.mergeTrace
                : {}),
              finalSceneContext: mergedContextTrace,
            },
          },
          prompt: scene.promptUserEdited ? scene.prompt : undefined,
          characterPromptNeedsRefresh: false,
          contextRefreshAttemptCount: (scene.contextRefreshAttemptCount || 0) + 1,
          reviewRequiredFields,
          lastRefreshStatus: mergedRefreshStatus,
          ...refreshFailureState,
        }, {
          authorityStatus: 'suggestion',
          boundarySource: scene.boundarySource || 'auto',
          resetReviewRequired: false,
        })
      })
      const persistenceTraceBySceneId = new Map(persistenceTrace.map((entry) => [entry.sceneId, entry]))
      const rootCauseTraceBySceneId = new Map()
      batchDiagnostics.forEach((batch) => {
        const batchRootCauseTrace = classifyRefreshRootCause({
          requestTrace: batch.requestTrace,
          rawTrace: batch.rawTrace,
          parsedTrace: batch.parsedTrace,
          persistenceTrace: batch.sceneIds
            .map((sceneId) => persistenceTraceBySceneId.get(sceneId))
            .filter(Boolean),
        })
        batch.sceneIds.forEach((sceneId) => {
          rootCauseTraceBySceneId.set(sceneId, batchRootCauseTrace)
        })
      })
      console.log('[scene-refresh][persistence-trace]', persistenceTrace)
      console.log('[scene-refresh][root-cause-hypotheses]', Object.fromEntries(rootCauseTraceBySceneId))

      // props_in_scene: 텍스트 기반 자동 재매핑 (수동 편집 씬도 포함 — 소품은 AI가 아닌 시스템이 결정)
      const { project, blockedScenes } = finalizeAuthorityPromotion({
        ...data,
        inferredLocations: mergedInferredLocations,
        spatialGroups,
        scenes: nextScenes.map((scene) => ({
          ...scene,
          debug: {
            ...((scene?.debug && typeof scene.debug === 'object') ? scene.debug : {}),
            refreshPipeline: {
              finalSceneContext: (() => {
                const sceneBatch = batchBySceneId.get(scene.id) || null
                if (!sceneBatch) return null
                const requestTrace = sceneBatch.requestTrace
                const rawTrace = sceneBatch.rawTrace
                const parsedTrace = sceneBatch.parsedTrace
                const rawEntry = rawTrace.targetTraces.find((candidate) => candidate.sceneId === scene.id) || null
                return {
                  requestTrace: {
                    promptLength: requestTrace.promptLength,
                    estimatedPromptTokens: requestTrace.estimatedPromptTokens,
                    maxOutputTokens: requestTrace.maxOutputTokens,
                    promptIncluded: requestTrace.promptSceneCoverage[scene.id] || false,
                    refreshBatchSceneIds: requestTrace.targetSceneIds,
                    refreshBatchId: sceneBatch.batchId,
                  },
                  rawTrace: rawEntry
                    ? {
                        rawLength: rawTrace.rawLength,
                        estimatedRawTokens: rawTrace.estimatedRawTokens,
                        rawSceneIdMentioned: rawEntry.rawSceneIdMentioned,
                        rawBlockDetected: rawEntry.rawBlockDetected,
                        rawBlockIndex: rawEntry.rawBlockIndex,
                        rawBlockLength: rawEntry.rawBlockLength,
                        looksTruncated: rawTrace.looksTruncated,
                        suspectedTailSceneDropout: rawTrace.suspectedTailSceneDropout,
                      }
                    : null,
                  parseTrace: parsedTrace.find((entry) => entry.sceneId === scene.id) || null,
                  persistenceTrace: persistenceTraceBySceneId.get(scene.id) || null,
                  rootCauseHypotheses: rootCauseTraceBySceneId.get(scene.id) || null,
                }
              })(),
            },
          },
        })),
      })
      onChange(project)
      if (blockedScenes.length > 0) {
        setPromotionBlockedScenes(blockedScenes)
        setFinalizeError('일부 scene가 authoritative로 승격되지 못했습니다. review-required 필드를 먼저 해결하세요.')
        return
      }
      onNext(project)
    } catch (error) {
      console.error('final scene context refresh failed:', error)
      setFinalizeError(error.message || '장면 컨텍스트 정리에 실패했습니다.')
    } finally {
      setFinalizing(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 pb-12">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white mb-0.5">대본 편집</h1>
          <p className="text-gray-500 text-sm">편집이 끝난 장면을 기준으로 다음 단계 직전에 장면 설명, 장소, 시간, 시각 시드를 다시 정리합니다.</p>
        </div>
      </div>

      <div className="mb-6 px-4 py-3 bg-gray-900 border border-gray-800 rounded-xl flex items-center gap-6 text-sm">
        <div className="flex items-center gap-2">
          <span className="text-gray-600 text-xs">총 장면</span>
          <span className="font-bold text-white">{scenes.length}개</span>
        </div>
        <div className="w-px h-4 bg-gray-800" />
        <div className="flex items-center gap-2">
          <span className="text-gray-600 text-xs">전체 글자수</span>
          <span className="font-bold text-white font-mono">{totalChars.toLocaleString()}자</span>
        </div>
        <div className="w-px h-4 bg-gray-800" />
        <span className="text-xs text-gray-600">Step5에서는 이미 정리된 최종 장면 컨텍스트를 바탕으로 바로 생성이 시작되게 바꿉니다.</span>
      </div>

      {finalizeError && (
        <div className="mb-4 px-4 py-3 rounded-xl border border-red-700/40 bg-red-900/20 text-sm text-red-300">
          {finalizeError}
        </div>
      )}

      {promotionBlockedScenes.length > 0 && (
        <div className="mb-4 px-4 py-3 rounded-xl border border-amber-700/40 bg-amber-900/20 text-xs text-amber-200">
          <div className="font-semibold text-amber-300 mb-1">일부 장면은 아직 자동 해석을 확정하지 못했습니다.</div>
          <p className="text-[11px] text-amber-200/80 mb-3">
            현재 편집한 장면 내용은 유지되며, 이 장면들은 Step4에서 한 번 더 검토한 뒤 확정하는 편이 안전합니다.
          </p>
          <details className="rounded-lg border border-amber-700/20 bg-black/10 px-3 py-2">
            <summary className="cursor-pointer list-none text-[11px] font-medium text-amber-200">
              고급 진단 보기
            </summary>
            <ul className="mt-2 space-y-1.5">
              {promotionBlockedScenes.map((scene) => (
                <li key={scene.id}>
                  <span className="font-medium text-gray-100">{scene.label}</span>
                  {scene.reviewRequiredFields.length > 0 && ` · review-required: ${scene.reviewRequiredFields.join(', ')}`}
                  {scene.blockingCodes.length > 0 && ` · issues: ${scene.blockingCodes.join(', ')}`}
                  {scene.sourceSummary.length > 0 && ` · prompt-context: ${scene.sourceSummary.join(', ')}`}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}

      {finalizing && (
        <div className="mb-4 px-4 py-3 rounded-xl border border-brand-600/30 bg-brand-600/10 text-sm text-brand-200">
          최종 장면 컨텍스트를 정리 중입니다. 마지막 편집본 기준으로 장면 설명, 장소, 시간, 시각 시드를 다시 배치하고 있어요.
        </div>
      )}

      {scenes.length === 0 ? (
        <div className="text-center py-16 text-gray-600 text-sm border border-dashed border-gray-800 rounded-2xl">
          <div className="text-3xl mb-3">+</div>
          <p>장면이 없습니다.</p>
          <button
            onClick={() => addBelow(-1)}
            className="mt-4 text-xs px-4 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 transition-colors"
          >
            첫 장면 추가
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {scenes.map((scene, idx) => (
            <SceneCard
              key={scene.id}
              scene={scene}
              index={idx}
              total={scenes.length}
              onChange={(updated) => updateScene(scene.id, updated)}
              onDelete={() => deleteScene(scene.id)}
              onAddBelow={() => addBelow(idx)}
              onMergeUp={() => mergeUp(idx)}
              onMergeDown={() => mergeDown(idx)}
            />
          ))}

          <button
            onClick={() => addBelow(scenes.length - 1)}
            className="w-full py-3 rounded-2xl border-2 border-dashed border-gray-800 text-gray-700 text-sm hover:border-gray-700 hover:text-gray-500 transition-colors flex items-center justify-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            장면 추가
          </button>
        </div>
      )}

      <div className="mt-8 flex items-center justify-between">
        <button
          onClick={onPrev}
          disabled={finalizing}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium text-gray-400 bg-gray-800 border border-gray-700 hover:border-gray-600 hover:text-gray-300 transition-all disabled:opacity-50"
        >
          이전
        </button>
        <div className="flex items-center gap-3">
          {scenes.length > 0 && (
            <span className="text-xs text-gray-500">{scenes.length}개 장면 준비 완료</span>
          )}
          <button
            onClick={handleNext}
            disabled={scenes.length === 0 || finalizing}
            className={`px-8 py-3 rounded-xl font-semibold text-sm transition-all duration-200 ${
              scenes.length > 0 && !finalizing
                ? 'bg-brand-600 hover:bg-brand-500 text-white shadow-lg shadow-brand-600/30 hover:shadow-brand-500/40 hover:-translate-y-0.5'
                : 'bg-gray-800 text-gray-600 cursor-not-allowed border border-gray-700'
            }`}
          >
            {finalizing ? '장면 정리 중...' : '스튜디오로'}
          </button>
        </div>
      </div>
    </div>
  )
}
