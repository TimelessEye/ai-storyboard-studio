import { useEffect, useRef, useState } from 'react'
import { generateText } from '../utils/gemini'
import { recomputeProjectRenderStates } from '../utils/renderState'

function markSceneContextDirty(scene, overrides = {}) {
  return {
    ...scene,
    ...overrides,
    summary: overrides.summary ?? '',
    setting: overrides.setting ?? '',
    weatherCondition: overrides.weatherCondition ?? '',
    spatialGroupId: overrides.spatialGroupId ?? '',
    spatialRole: overrides.spatialRole ?? '',
    spatialContinuity: overrides.spatialContinuity ?? '',
    focusCharacters: overrides.focusCharacters ?? [],
    supportingCharacters: overrides.supportingCharacters ?? [],
    offscreenCharacters: overrides.offscreenCharacters ?? [],
    backgroundPresence: overrides.backgroundPresence ?? '',
    wardrobeContinuity: overrides.wardrobeContinuity ?? '',
    shotRefinement: overrides.shotRefinement ?? '',
    timeOfDay: overrides.timeOfDay ?? '',
    visualPromptSeed: undefined,
    prompt: undefined,
    render_state: null,
    promptUserEdited: false,
    sceneContextNeedsRefresh: true,
    characterPromptNeedsRefresh: false,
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

function parseField(block, label) {
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = block.match(new RegExp(`^${escapedLabel}:\\s*(.*)$`, 'mi'))
  return match ? match[1].trim() : ''
}

function parseSection(block, sectionName) {
  const escaped = sectionName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = block.match(new RegExp(`\\[${escaped}\\]\\s*([\\s\\S]*?)\\s*\\[/${escaped}\\]`, 'i'))
  return match ? match[1].trim() : ''
}

function parsePipeList(value) {
  return (value || '')
    .split('|')
    .map((entry) => entry.trim())
    .filter(Boolean)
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

  const inferredBlocks = cleaned
    .split(/^===INFERRED_LOCATION===\s*$/m)
    .map((block) => block.trim())
    .filter(Boolean)

  const spatialBlocks = cleaned
    .split(/^===SPATIAL_GROUP===\s*$/m)
    .map((block) => block.trim())
    .filter(Boolean)

  const sceneBlocks = cleaned
    .split(/^===SCENE_CONTEXT===\s*$/m)
    .map((block) => block.trim())
    .filter(Boolean)

  if (inferredBlocks.length > 0 || spatialBlocks.length > 0 || sceneBlocks.length > 0) {
    return {
      inferred_recurring_locations: inferredBlocks.map((block, index) => ({
        id: parseField(block, 'ID') || `inferred_loc_${index}`,
        name: parseField(block, 'NAME'),
        description: parseField(block, 'DESCRIPTION'),
        basis: parseSection(block, 'BASIS'),
      })).filter((entry) => entry.name),
      spatial_groups: spatialBlocks.map((block, index) => ({
        group_id: parseField(block, 'GROUP_ID') || `space_${index + 1}`,
        label: parseField(block, 'LABEL'),
        location_name: parseField(block, 'LOCATION_NAME'),
        role: parseField(block, 'ROLE'),
        continuity_notes: parseSection(block, 'CONTINUITY_NOTES'),
      })).filter((entry) => entry.group_id),
      scenes: sceneBlocks.map((block) => ({
        id: parseField(block, 'ID'),
        summary: parseSection(block, 'SUMMARY'),
        characters: parsePipeList(parseField(block, 'CHARACTERS')),
        setting_name: parseField(block, 'SETTING_NAME'),
        weather_condition: parseField(block, 'WEATHER_CONDITION'),
        spatial_group_id: parseField(block, 'SPATIAL_GROUP_ID'),
        spatial_role: parseField(block, 'SPATIAL_ROLE'),
        spatial_continuity: parseSection(block, 'SPATIAL_CONTINUITY'),
        focus_characters: parsePipeList(parseField(block, 'FOCUS_CHARACTERS')),
        supporting_characters: parsePipeList(parseField(block, 'SUPPORTING_CHARACTERS')),
        offscreen_characters: parsePipeList(parseField(block, 'OFFSCREEN_CHARACTERS')),
        background_presence: parseField(block, 'BACKGROUND_PRESENCE'),
        wardrobe_continuity: parseSection(block, 'WARDROBE_CONTINUITY'),
        shot_refinement: parseSection(block, 'SHOT_REFINEMENT'),
        time_of_day: parseField(block, 'TIME_OF_DAY'),
        visual_prompt_seed: parseSection(block, 'VISUAL_PROMPT_SEED'),
      })).filter((entry) => entry.id),
    }
  }

  if (cleaned.startsWith('{')) {
    return parseAIJson(cleaned)
  }

  throw new Error('장면 컨텍스트 블록을 찾지 못했습니다.')
}

async function generateStructuredContextWithRetry({ prompt, apiKey, maxOutputTokens, retries = 2 }) {
  let lastError = null

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const retryPrompt = attempt === 0
      ? prompt
      : `${prompt}\n\nIMPORTANT RETRY INSTRUCTION:\nYour previous response was invalid. Return ONLY the requested block format. Do NOT return JSON. Do NOT start with { or [. Do not include markdown fences or commentary.`

    try {
      const raw = await generateText({ prompt: retryPrompt, apiKey, maxOutputTokens })
      return parseFinalSceneContextResponse(raw)
    } catch (error) {
      lastError = error
    }
  }

  throw lastError || new Error('Structured context parsing failed')
}

function normalizeBatchLocation(name, locations = []) {
  if (!name) return ''
  const exact = locations.find((location) => location.name === name)
  if (exact) return exact.name
  const partial = locations.find((location) => location.name.includes(name) || name.includes(location.name))
  return partial?.name || name
}

function buildFinalSceneContextPrompt(data, scenes) {
  const characters = data.characters || []
  const locations = data.locations || []
  const inferredLocations = data.inferredLocations || []
  const allLocations = [...locations, ...inferredLocations]

  return `You are preparing finalized scene metadata for a storyboard image pipeline.

Return only the requested block format.

The user has already edited the scene boundaries. Analyze the final scene list as a sequence, not as isolated shots.

Goals:
- preserve continuity for location, weather, time of day, and story flow across adjacent scenes
- infer the most likely known location even when the text is short
- recover recurring key locations that may have been missed earlier
- assign each scene a spatial role within the sequence such as interior, threshold, corridor, exterior, approach, insert, or POV
- separate the scene cast into focus characters, supporting visible characters, and off-screen implied characters
- preserve wardrobe continuity for distinctive garments, cloaks, hoods, uniforms, or wet clothing states across continuous scenes
- refine the shot so the main dramatic beat is visually clear without flattening all scenes into the same composition
- respect explicit scripted action and gaze direction
- produce strong image-generation-ready metadata for every scene

Rules:
- Prefer exact names from the known character and known location lists.
- If a weather condition, time period, or location is established and the next scene is clearly the same continuous moment, preserve it unless the text explicitly changes it.
- If a scene text is short or ambiguous, use adjacent scene context to infer location, weather, and time.
- Separate named characters by dramatic function when possible:
  - focus_characters = who the shot should emphasize
  - supporting_characters = visible but secondary named people
  - offscreen_characters = named people implied just outside frame, in POV, or only by gaze/reaction
- Do not place every present character in focus. A shot may emphasize one or two focus characters while others remain supporting, off-screen, or anonymous.
- Use background_presence to control how occupied the room should feel: none, anonymous_sparse, occupied_room, anonymous_group, crowd.
- For wardrobe_continuity, write a short English note that preserves distinctive clothing logic across adjacent scenes, especially cloaks, hoods, wet garments, armor, robes, veils, or other memorable costume anchors.
- Do not let a distinctive costume vanish or change into an unrelated outfit unless the script explicitly changes clothing.
- For shot_refinement, write a short English note describing the intended visual emphasis of the shot: e.g. tight two-shot, doorway POV, reaction insert, over-shoulder tension, table-side focus, etc.
- Treat weather as a sequence-level continuity state, similar to time of day, not as a repeated visual gimmick.
- If a weather condition is established and the sequence remains in the same time window, keep that same weather state unless the script explicitly changes it.
- Do NOT force weather to be visibly shown in every shot. It is enough that the scene remains compatible with the established weather when exterior conditions are visible.
- When weather is not directly visible, simply avoid contradicting it. Do not add bright clear skies to a rainy sequence, or storm visuals to a calm clear sequence, unless the script changes it.
- Prefer weather as background continuity rather than the subject of the shot unless the script itself focuses on weather.
- Preserve blocking continuity when the surrounding scenes imply it. If characters were seated at a meal table in the same continuous moment, do not suddenly restage them standing unless the script explicitly says so.
- A selected character does not need to be fully visible on screen. A selected character may remain off-screen, appear only partially, or be implied by a point-of-view shot when continuity supports that staging.
- If selected_characters is empty, keep characters as an empty array.
- If selected_characters is non-empty, keep returned characters within that selected set.
- CHARACTERS, FOCUS_CHARACTERS, SUPPORTING_CHARACTERS, and OFFSCREEN_CHARACTERS must represent visually stageable named characters for this specific shot.
- Do NOT include a named character only because the text mentions that person's letter, memory, news, voice, past action, reputation, photo, ownership, or reported speech.
- Examples that should NOT make a character visually present by default: "sister's letter", "news that sister is returning", "thinking of mother", "father's voice", "a book written by X".
- Only include a named character when the current scene strongly supports that character being on-screen, visibly implied just off-screen, or narratively active in the present moment of the shot.
- If selected_characters is non-empty, unselected people may still exist only as anonymous, non-identifiable background presence when needed for crowd continuity, room continuity, or cinematic realism.
- For deselected characters, use this priority: omit completely when not needed, then off-screen presence, then POV implication, then edge-of-frame silhouette or fragment, then anonymous background continuity, and only lastly an anonymous spatial stand-in.
- If a deselected character is only the target of someone else's gaze, prefer off-screen space or POV before inventing a visible anonymous replacement.
- If the script explicitly names a deselected character, preserve that relationship but keep the named character off-screen, in POV, or as an edge-of-frame non-identifiable hint whenever possible.
- Do NOT invent a centered anonymous seated replacement for an explicitly named deselected character.
- Preserve believable room density for shared-space scenes such as meals, gatherings, and meetings. Do not collapse a socially populated scene into an empty room around a single selected character unless the script explicitly requires solitude.
- In shared-space scenes, anonymous seated figures, shoulders, backs, silhouettes, hands, and partial bodies may be used to preserve occupancy without violating character selection.
- If a following scene explicitly says a character enters, sits down, or changes position, do not place that character in that later position too early in the current scene.
- Do not introduce unrelated modern settings, objects, or people.
- visual_prompt_seed must be in English, detailed and cinematic, around 4-6 sentences.
- Do not contradict explicit scripted actions or gaze direction.
- Every visual_prompt_seed must be complete and polished. Do not cut off mid-sentence or end abruptly.

Do NOT return JSON.
Use only these block formats:

===INFERRED_LOCATION===
ID: inferred_loc_1
NAME: location name
DESCRIPTION: short English visual description
[BASIS]
why this recurring location matters in Korean
[/BASIS]

===SPATIAL_GROUP===
GROUP_ID: space_a
LABEL: short Korean label
LOCATION_NAME: known or inferred location name
ROLE: main interior|threshold|corridor|exterior|adjacent area
[CONTINUITY_NOTES]
short Korean note
[/CONTINUITY_NOTES]

===SCENE_CONTEXT===
ID: scene_id
CHARACTERS: character_a | character_b
SETTING_NAME: known location name or concise inferred place
WEATHER_CONDITION: none|clear|cloudy|overcast|rain|storm|snow|fog
SPATIAL_GROUP_ID: space_a
SPATIAL_ROLE: interior|threshold|corridor|exterior|approach|insert|pov|reaction
FOCUS_CHARACTERS: character_a | character_b
SUPPORTING_CHARACTERS: character_a | character_b
OFFSCREEN_CHARACTERS: character_a | character_b
BACKGROUND_PRESENCE: none|anonymous_sparse|occupied_room|anonymous_group|crowd
TIME_OF_DAY: dawn|morning|day|afternoon|evening|night
[SUMMARY]
short Korean summary
[/SUMMARY]
[SPATIAL_CONTINUITY]
short Korean continuity note
[/SPATIAL_CONTINUITY]
[WARDROBE_CONTINUITY]
short English wardrobe continuity note
[/WARDROBE_CONTINUITY]
[SHOT_REFINEMENT]
short English shot emphasis note
[/SHOT_REFINEMENT]
[VISUAL_PROMPT_SEED]
detailed English scene description
[/VISUAL_PROMPT_SEED]

Known characters:
${JSON.stringify(characters.map((c) => ({ name: c.name, description: c.description })))}

Known locations:
${JSON.stringify(allLocations.map((l) => ({ name: l.name, description: l.description })))}

Final scenes:
${JSON.stringify(
    scenes.map((scene, index) => ({
      id: scene.id,
      text: scene.text || '',
      selected_characters: scene.characters || [],
      previous_scene_text: index > 0 ? scenes[index - 1].text || '' : '',
      next_scene_text: index < scenes.length - 1 ? scenes[index + 1].text || '' : '',
      current_summary: scene.summary || '',
      current_setting: scene.setting || '',
      current_weather_condition: scene.weatherCondition || '',
      current_time_of_day: scene.timeOfDay || '',
      current_spatial_group_id: scene.spatialGroupId || '',
      current_spatial_role: scene.spatialRole || '',
      current_spatial_continuity: scene.spatialContinuity || '',
      current_focus_characters: scene.focusCharacters || [],
      current_supporting_characters: scene.supportingCharacters || [],
      current_offscreen_characters: scene.offscreenCharacters || [],
      current_background_presence: scene.backgroundPresence || '',
      current_wardrobe_continuity: scene.wardrobeContinuity || '',
      current_shot_refinement: scene.shotRefinement || '',
    })),
    null,
    2
  )}`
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
      onChange({ ...markSceneContextDirty(scene, { text: newText }), is_manually_edited: true })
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

  const updateScenes = (next) => onChange({ ...data, scenes: next })

  const updateScene = (id, updated) => {
    updateScenes(scenes.map((scene) => (scene.id === id ? updated : scene)))
  }

  const deleteScene = (id) => {
    updateScenes(scenes.filter((scene) => scene.id !== id))
  }

  const addBelow = (idx) => {
    const parentScene = idx >= 0 ? scenes[idx] : scenes[scenes.length - 1]
    const newScene = markSceneContextDirty({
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
    })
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
    const merged = markSceneContextDirty(next[idx - 1], {
      text: `${next[idx - 1].text}\n${next[idx].text}`,
      characters: next[idx - 1].characterSelectionLocked
        ? (next[idx - 1].characters || [])
        : ((next[idx - 1].characters && next[idx - 1].characters.length > 0)
            ? next[idx - 1].characters
            : (next[idx].characters || [])),
      is_manually_edited: false,
      props_in_scene: mergedProps,
      variant_assignments: { ...(next[idx - 1].variant_assignments || {}), ...(next[idx].variant_assignments || {}) },
    })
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
    const merged = markSceneContextDirty(next[idx], {
      text: `${next[idx].text}\n${next[idx + 1].text}`,
      characters: next[idx].characterSelectionLocked
        ? (next[idx].characters || [])
        : ((next[idx].characters && next[idx].characters.length > 0)
            ? next[idx].characters
            : (next[idx + 1].characters || [])),
      is_manually_edited: false,
      props_in_scene: mergedProps,
      variant_assignments: { ...(next[idx].variant_assignments || {}), ...(next[idx + 1].variant_assignments || {}) },
    })
    next.splice(idx, 2, merged)
    updateScenes(next)
  }

  const handleNext = async () => {
    if (scenes.length === 0 || finalizing) return
    setFinalizeError('')

    const refreshTargets = scenes.filter((scene) =>
      (scene.text || '').trim() && (
        scene.sceneContextNeedsRefresh ||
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

    if (!apiKey || refreshTargets.length === 0) {
      onChange(recomputeProjectRenderStates({ ...data, scenes }))
      onNext()
      return
    }

    setFinalizing(true)
    try {
      const prompt = buildFinalSceneContextPrompt(data, scenes)
      const parsed = await generateStructuredContextWithRetry({ prompt, apiKey, maxOutputTokens: 8192, retries: 2 })
      const sceneResults = Array.isArray(parsed?.scenes) ? parsed.scenes : []
      const inferredRecurringLocations = Array.isArray(parsed?.inferred_recurring_locations)
        ? parsed.inferred_recurring_locations.map((location, index) => ({
            id: location.id || `inferred_loc_${index}`,
            name: normalizeBatchLocation(location.name || '', [...(data.locations || []), ...(data.inferredLocations || [])]),
            description: location.description || '',
            basis: location.basis || '',
          })).filter((location) => location.name)
        : []
      const spatialGroups = Array.isArray(parsed?.spatial_groups)
        ? parsed.spatial_groups
        : []
      const byId = new Map(sceneResults.map((scene) => [scene.id, scene]))

      const mergedInferredLocations = [
        ...(data.inferredLocations || []),
        ...inferredRecurringLocations,
      ].filter((location, index, array) =>
        array.findIndex((candidate) => candidate.name === location.name) === index
      )

      const nextScenes = scenes.map((scene) => {
        const refreshed = byId.get(scene.id)
        if (!refreshed) return scene

        // is_manually_edited 씬의 visualPromptSeed는 AI가 덮어쓰지 않음
        const protectedSeed = scene.is_manually_edited && scene.visualPromptSeed
        const nextVisualPromptSeed = protectedSeed
          ? scene.visualPromptSeed
          : (hasUsablePromptSeed(refreshed.visual_prompt_seed)
              ? refreshed.visual_prompt_seed.trim()
              : (scene.visualPromptSeed || ''))

        return {
          ...scene,
          summary: refreshed.summary || scene.summary || '',
          characters: scene.characterSelectionLocked
            ? (scene.characters || [])
            : ((Array.isArray(refreshed.characters) && refreshed.characters.length > 0)
                ? refreshed.characters
                : (scene.characters || [])),
            setting: normalizeBatchLocation(refreshed.setting_name || scene.setting || '', [...(data.locations || []), ...mergedInferredLocations]),
            weatherCondition: sanitizeWeatherCondition(refreshed.weather_condition) || scene.weatherCondition || '',
            spatialGroupId: refreshed.spatial_group_id || scene.spatialGroupId || '',
            spatialRole: refreshed.spatial_role || scene.spatialRole || '',
          spatialContinuity: refreshed.spatial_continuity || scene.spatialContinuity || '',
          focusCharacters: Array.isArray(refreshed.focus_characters) ? refreshed.focus_characters : (scene.focusCharacters || []),
          supportingCharacters: Array.isArray(refreshed.supporting_characters) ? refreshed.supporting_characters : (scene.supportingCharacters || []),
          offscreenCharacters: Array.isArray(refreshed.offscreen_characters) ? refreshed.offscreen_characters : (scene.offscreenCharacters || []),
          backgroundPresence: refreshed.background_presence || scene.backgroundPresence || '',
          wardrobeContinuity: refreshed.wardrobe_continuity || scene.wardrobeContinuity || '',
          shotRefinement: refreshed.shot_refinement || scene.shotRefinement || '',
          timeOfDay: refreshed.time_of_day || scene.timeOfDay || '',
          visualPromptSeed: nextVisualPromptSeed,
          prompt: scene.promptUserEdited ? scene.prompt : undefined,
          sceneContextNeedsRefresh: false,
          characterPromptNeedsRefresh: false,
        }
      })

      // props_in_scene: 텍스트 기반 자동 재매핑 (수동 편집 씬도 포함 — 소품은 AI가 아닌 시스템이 결정)
      const allProps = data.props || []
      const finalScenes = nextScenes.map(scene => {
        if (allProps.length === 0) return scene
        const currentPropsInScene = scene.props_in_scene || []
        // 이미 배정된 소품은 유지하고, 텍스트 기반으로 새로 발견된 소품만 추가
        const textMatchedProps = allProps
          .filter(p => p.name && (scene.text || '').includes(p.name))
          .map(p => p.prop_id)
        const merged = [...new Set([...currentPropsInScene, ...textMatchedProps])]
        return merged.length === currentPropsInScene.length && merged.every(id => currentPropsInScene.includes(id))
          ? scene
          : { ...scene, props_in_scene: merged }
      })

      onChange(recomputeProjectRenderStates({
        ...data,
        inferredLocations: mergedInferredLocations,
        spatialGroups,
        scenes: finalScenes,
      }))
      onNext()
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
