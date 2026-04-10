function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeLower(value) {
  return normalizeText(value).toLowerCase()
}

function looksExterior(setting = '') {
  return /(dock|pier|path|alley|street|road|outside|outdoor|yard|harbor|shore|beach|field|park|river|riverside|forest|woods|bridge)/i.test(normalizeText(setting))
}

export const SOFT_SCENE_CONTEXT_GENERATION_CONTRACT = {
  timeOfDay: {
    shouldAutoGenerate: true,
    generationSources: [
      'scene text',
      'same-scene cues',
      'continuity / neighboring authoritative scene context',
      'location/world semantics',
    ],
  },
  weatherCondition: {
    shouldAutoGenerate: 'conditional',
    generationSources: [
      'scene text',
      'continuity / neighboring authoritative scene context',
      'location/world semantics',
    ],
  },
  backgroundPresence: {
    shouldAutoGenerate: true,
    generationSources: [
      'scene text',
      'same-scene cues',
      'continuity / neighboring authoritative scene context',
      'location/world semantics',
    ],
  },
  shotRefinement: {
    shouldAutoGenerate: true,
    generationSources: [
      'scene text',
      'same-scene cues',
      'continuity / neighboring authoritative scene context',
      'camera/directorial heuristic',
    ],
  },
}

export function evaluateSoftSceneContextExpectation(axis, scene, previousAuthoritativeScene = null) {
  const hasSceneText = Boolean(normalizeText(scene?.text))
  if (!hasSceneText) {
    return {
      axis,
      shouldAutoGenerate: false,
      omissionAcceptable: true,
      rationale: 'scene text empty',
    }
  }

  if (axis === 'weatherCondition') {
    const sceneRole = normalizeLower(scene?.spatialRole)
    const sceneSetting = normalizeText(scene?.setting)
    const previousSameGroup = normalizeText(previousAuthoritativeScene?.sceneGroupId)
      && normalizeText(previousAuthoritativeScene?.sceneGroupId) === normalizeText(scene?.sceneGroupId)
    const previousWeather = normalizeText(previousAuthoritativeScene?.weatherCondition)
    const exteriorLike = ['exterior', 'approach', 'threshold'].includes(sceneRole) || looksExterior(sceneSetting)
    const continuityWeather = Boolean(previousSameGroup && previousWeather)
    const shouldAutoGenerate = exteriorLike || continuityWeather

    return {
      axis,
      shouldAutoGenerate,
      omissionAcceptable: !shouldAutoGenerate,
      rationale: shouldAutoGenerate
        ? (continuityWeather ? 'sequence continuity or exterior/world context available' : 'scene/world cues support weather inference')
        : 'no strong weather cue or continuity anchor',
    }
  }

  return {
    axis,
    shouldAutoGenerate: true,
    omissionAcceptable: false,
    rationale: 'soft scene context should be generated for non-empty refresh-targeted scenes',
  }
}

export function buildFinalSceneContextPrompt(data, scenes) {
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
