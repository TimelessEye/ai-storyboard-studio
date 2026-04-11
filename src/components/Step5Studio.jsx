import { useState, useEffect, useRef, useCallback } from 'react'
import JSZip from 'jszip'
import { generateImage, STYLE_PROMPTS_FULL } from '../utils/gemini'
import {
  buildGroupedSceneWarningSummary,
  buildProjectValidationReport,
  buildSceneDiagnosticPackage,
} from '../utils/renderValidation'
import { buildPaletteAnchors, composeApiPrompt, buildFinalImagePrompt, resolveCharacterForPrompt, BLOCK_INSERT_SENTINEL, applyCameraOverride, buildPropVisualContentBlock, buildPropFaceVisibilityBlock, validateProjectData, buildSceneRenderPackage } from '../utils/step5PromptComposer'
import { getCharacterReferenceCandidates, getPromptRelevantPropEntries, pickNeutralCharacterReference } from '../utils/renderState'
import CharacterManageModal from './CharacterManageModal'
import { DERIVED_SCENE_FIELDS, isAuthoritativeScene, markSceneDirtyFields } from '../utils/sceneWorkflow.js'

const NON_READABLE_VISIBLE_FACES = new Set(['away_from_camera', 'on_surface_face_down', 'edge_on'])
const READABILITY_SENSITIVE_PROP_RE = /\b(photo|photograph|portrait|picture|image|letter|letters|document|documents|note|notes|book|books|paper|papers|page|pages|sign|signs|screen|screens|newspaper|newspapers|magazine|magazines|poster|posters)\b/i
const SYSTEM_PROMPT_PARAGRAPH_RE = /^(CHARACTER CONSISTENCY REQUIREMENTS:|CHARACTER INTERACTION:|INTERACTION:|\[REFERENCE IMAGE POLICY\]|\[PROP ANCHOR|\[PROP VISUAL CONTENT|\[PROP FACE VISIBILITY|\[WORLDVIEW CONTEXT\]|\[CHARACTER EXCEPTION\]|\[CRITICAL RULE - NO TEXT\]|\[NEGATIVE \/ AVOID\]|REFERENCE IMAGE USAGE RULES:|RENDER AND MOOD PRIORITY:|PALETTE ANCHORS:|ACTION FIDELITY RULES:|WEATHER CONTINUITY:|CAST PLANNER:|WARDROBE CONTINUITY:|SHOT ROLE:|CHARACTER STAGING RULES:|DESELECTED CHARACTER POLICY:|DESELECTED MENTIONED CHARACTER RULES:|SPATIAL CONTINUITY AND ROOM DENSITY RULES:|SPATIAL CONTINUITY:|SETTING:|Camera:|Create a |ULTRA HIGH DEFINITION:|Ultra high quality render\.|Scene Description:|\[CAMERA\]|\[PHYSICAL STAGING\]|Scene context:|__BLOCK_INSERT__)/i
const UI_STRINGS = Object.freeze({
  generatingImage: 'Generating image...',
  retryGeneration: 'Retry generation',
  generateImage: 'Generate image',
  regenerate: 'Regenerate',
  downloadImage: 'Download image',
  editSceneHelp: 'Edit the scene text directly here. Save to update this scene, or split at the cursor to create two scenes.',
  cancel: 'Cancel',
  splitHere: 'Split here',
  save: 'Save',
  sceneTextChanged: 'Scene text changed after image generation. Regenerate this scene to sync the image with the current text.',
  sceneContextNeedsRefresh: 'Scene context needs refresh. Run the Step 4 final context pass again before relying on this prompt.',
  characterPromptStale: 'Character prompt state is outdated. Refresh scene context or regenerate after character-related changes.',
  openCharacterManager: 'Open character manager',
  settingLabel: 'Setting:',
  timeLabel: 'Time:',
  weatherLabel: 'Weather:',
  manualPromptNotesHelp: 'Prompt edits are saved as manual notes, but authoritative character and prop state still come from resolved scene state. Regenerate to preview the latest result.',
  historicalSnapshotHelp: 'Stored prompt/image snapshots are historical records only. They never override the current authoritative scene state.',
  generateBlocked: 'Generate blocked',
  generateBlockedHelp: 'Resolve Step 4 blocking issues before generating this scene.',
  blockingIssues: 'Blocking issues',
  warningIssues: 'Warnings',
  blockedQueueHelp: 'Some scenes have blocking validation issues. Step5 review is allowed, but generation stays disabled until Step4 authority errors are resolved.',
  upscale2k: 'Upscale to 2K',
  noGeneratedImages: 'There are no generated images to export yet.',
  preparingZip: 'Preparing ZIP export...',
  stopQueue: 'Stop generation queue',
  exportZip: 'Export generated images as ZIP',
  exportOptions: 'Export options',
  pptUnavailable: 'PPT export is not available yet. Use ZIP export for now.',
  pdfUnavailable: 'PDF export is not available yet. Use ZIP export for now.',
  saveProject: 'Save project',
  loadProject: 'Load project',
  missingApiKey: 'API key is missing. Add an API key before generating or regenerating images.',
  noScenesHelp: 'No scenes are available yet. Go back to Step 4 and finalize scene context first.',
  backToStep4: 'Back to Step 4',
})

function autoAssignDirection(scene) {
  const seed = (scene.visualPromptSeed || scene.text || '').toLowerCase()
  const tod  = scene.timeOfDay || 'day'
  const shotNote = (scene.shotRefinement || '').toLowerCase()
  const spatialRole = (scene.spatialRole || '').toLowerCase()
  const backgroundPresence = (scene.backgroundPresence || '').toLowerCase()
  const focusCount = Array.isArray(scene.focusCharacters) && scene.focusCharacters.length > 0
    ? scene.focusCharacters.length
    : Array.isArray(scene.characters)
      ? scene.characters.length
      : 0

  let camera = 'medium shot'
  const isInsertLike = /insert|detail|close detail|object focus/.test(shotNote) || /insert/.test(spatialRole)
  const isReactionLike = /reaction|reaction shot/.test(shotNote) || /reaction/.test(spatialRole)
  const isPovLike = /pov|point of view|over-the-shoulder/.test(shotNote) || /pov/.test(spatialRole)
  const isDialogueLike = /(tells|says|speaks|conversation|looks at|stares at|glances at)/i.test(seed)
  const isCrowded = focusCount >= 3 || /occupied_room|anonymous_group|crowd/.test(backgroundPresence)

  if (isInsertLike) {
    camera = 'insert close-up shot'
  } else if (isPovLike) {
    camera = focusCount >= 2 ? 'over-the-shoulder two-shot' : 'point-of-view shot'
  } else if (/(tear|cry|weep|grief|sob)/i.test(seed) || (isReactionLike && focusCount <= 1)) {
    camera = 'close-up shot'
  } else if (
    /high angle|bird'?s[- ]eye|overhead|top[- ]down/.test(shotNote) ||
    (
      /(kneel|pray|humble)/i.test(seed) &&
      focusCount <= 2 &&
      /insert|reaction/.test(spatialRole)
    )
  ) {
    camera = 'high angle shot'
  } else if (/(rise|proclaim|authority)/i.test(seed)) {
    camera = 'low angle shot'
  } else if (/(crowd|vast|wide|horizon)/i.test(seed) || isCrowded) {
    camera = 'wide shot'
  } else if (focusCount === 2 && (isDialogueLike || /two-shot|pair focus|duo/.test(shotNote))) {
    camera = 'two-shot'
  } else if (focusCount === 1 && /approach|corridor|threshold|exterior/.test(spatialRole)) {
    camera = 'medium full shot'
  } else if (focusCount === 0) {
    camera = 'environment shot'
  }

  let composition = 'rule of thirds'
  if (/(tells|says|speaks|conversation)/i.test(seed))   composition = 'over-the-shoulder'
  else if (/(action|run|chase|dynamic)/i.test(seed))      composition = 'diagonal'
  else if (/(confront|oppose|vs)/i.test(seed))          composition = 'symmetrical'

  const lightMap = {
    morning: 'soft golden morning light', day: 'soft natural daylight',
    afternoon: 'warm afternoon sunlight', evening: 'warm sunset lighting',
    night: 'moonlit night with soft ambient light', dawn: 'pre-dawn blue hour lighting',
  }
  const lighting = lightMap[tod] || 'soft natural daylight'
  return { camera, composition, lighting }
}

function describeCharInteraction(text, charNames) {
  if (!charNames || charNames.length < 2) return null
  const t = text || ''
  const pair = charNames.slice(0, 2).join(' and ')
  if (/(conversation|talk|speak|dialogue|look at|stare at|glance at)/i.test(t))
    return `${pair} facing each other in conversation`
  if (/(hand|pass|give|offer)/i.test(t))
    return `${charNames[0]} handing something to ${charNames[1]}, hands extended toward each other`
  if (/(hug|embrace|hold|touch)/i.test(t))
    return `${pair} in close physical contact`
  if (/(confront|argument|tense|angry)/i.test(t))
    return `${pair} in a tense confrontation, facing each other`
  if (/(follow|chase)/i.test(t))
    return `${charNames[1]} following ${charNames[0]}`
  return `${charNames.join(', ')} together in the scene, naturally positioned relative to each other`
}

function charNamesMatch(charName, sceneName) {
  if (charName === sceneName) return true
  if (charName.includes(sceneName) || sceneName.includes(charName)) return true
  const tokens = sceneName
    .replace(/[,\s/()[\]{}"'`]+/g, ' ')
    .split(' ')
    .filter((w) => w.length >= 2)
  return tokens.some(w => charName.includes(w) || w.includes(charName))
}

function locationNamesMatch(locationName, sceneSetting) {
  if (!locationName || !sceneSetting) return false
  if (locationName === sceneSetting) return true
  if (locationName.includes(sceneSetting) || sceneSetting.includes(locationName)) return true

  const tokens = sceneSetting.replace(/[,/\s]+/g, ' ').split(' ').filter(w => w.length >= 2)
  return tokens.some(w => locationName.includes(w) || w.includes(locationName))
}

function normalizeSceneSetting(settingName, locations = []) {
  if (!settingName) return ''

  const exact = locations.find(l => l.name === settingName)
  if (exact) return exact.name

  const fuzzy = locations.find(l => locationNamesMatch(l.name, settingName))
  if (fuzzy) return fuzzy.name

  return settingName
}

function getAllLocations(projectData) {
  return [...(projectData.locations || []), ...(projectData.inferredLocations || [])]
}

function findDeselectedMentionedCharacters(scene, projectData) {
  const text = scene.text || ''
  const selected = scene.characters || []
  const characters = projectData.characters || []

  return characters
    .filter((char) => !selected.some((name) => charNamesMatch(char.name, name)))
    .filter((char) => isExplicitVisualCharacterMention(text, char.name))
}

function findSelectedMentionedCharacters(scene, projectData) {
  const text = scene.text || ''
  const selected = scene.characters || []
  const characters = projectData.characters || []

  return characters
    .filter((char) => selected.some((name) => charNamesMatch(char.name, name)))
    .filter((char) => isExplicitVisualCharacterMention(text, char.name))
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function isExplicitVisualCharacterMention(text, name) {
  const normalizedText = (text || '').trim()
  const normalizedName = (name || '').trim()
  if (!normalizedText || !normalizedName) return false

  const namePattern = escapeRegExp(normalizedName)
  if (!new RegExp(namePattern).test(normalizedText)) return false

  const narrativeOnlyPatterns = [
    `${namePattern}'s\\s+(letter|photo|voice|news|memory|room|house|return)`,
    `${namePattern}\\s+(letter|photo|voice|news|memory|return)`,
    `(letter|photo|voice|news|memory)\\s+of\\s+${namePattern}`,
    `(thinking of|remembering|hearing about)\\s+${namePattern}`,
  ]

  if (narrativeOnlyPatterns.some((pattern) => new RegExp(pattern).test(normalizedText))) {
    return false
  }

  return true
}

function buildDeselectedTargetSpecificGuidance(scene, projectData) {
  const mentionedDeselected = findDeselectedMentionedCharacters(scene, projectData)
  if (mentionedDeselected.length === 0) return null

  return `DESELECTED MENTIONED CHARACTER RULES:
- The script explicitly refers to these deselected characters: ${mentionedDeselected.map((char) => char.name).join(', ')}.
- Preserve their narrative role without showing them as identifiable on-screen characters.
- If a selected character is looking at one of them, prefer an off-screen eyeline target first.
- Second choice: imply them through POV or an edge-of-frame silhouette from behind.
- Do NOT replace them with a visible seated anonymous person in the center of the table or in a position that reads like a full on-screen participant.
- Do NOT let custom reference-image people be reused as stand-ins for these deselected mentioned characters.`
}

function buildShotRoleGuidance(scene, projectData, context = {}) {
  const mentionedDeselected = findDeselectedMentionedCharacters(scene, projectData)
  const selectedNames = scene.characters || []
  const previousScene = context.previousScene || null
  const nextScene = context.nextScene || null

  if (mentionedDeselected.length > 0 && selectedNames.length > 0) {
    return `SHOT ROLE:
- Prefer an off-screen eyeline shot.
- A selected on-screen character should direct their gaze toward off-screen space where the deselected mentioned character is implied to be.
- If the deselected mentioned character must be hinted visually, use doorway POV, edge-of-frame silhouette, or a back-of-head fragment only.
- Do NOT stage this as a normal face-to-face seated conversation shot.
- Keep the implied target position spatially clear through gaze direction, framing, and open off-screen space.

Previous scene context:
${previousScene ? JSON.stringify({ text: previousScene.text || '', summary: previousScene.summary || '' }) : 'none'}

Next scene context:
${nextScene ? JSON.stringify({ text: nextScene.text || '', summary: nextScene.summary || '' }) : 'none'}`
  }

  return null
}

function buildCharacterVisibilityGuidance(sceneChars, scene) {
  if (sceneChars.length > 0) {
    return `CHARACTER STAGING RULES:
- Selected characters are relevant to the scene, but they do NOT all need to be large or centered on screen.
- If a selected character can plausibly be present in the current beat without contradicting the script, prefer showing that selected character as a clearly readable on-screen presence first: a small full figure, medium-distant background figure, over-the-shoulder body, or other clearly visible staged presence.
- Use partial visibility only as a secondary option when the cinematic beat is stronger that way. Preferred order for selected characters is: clearly visible small/distant figure first, then readable partial body, and only then silhouette, POV implication, or off-screen presence.
- Do not reduce a selected character to a mere edge fragment or vague trace when the scene could naturally include them as a visible figure.
- Use the most cinematic composition for the beat, but keep selected characters meaningfully readable when they are plausibly part of the moment.
- Keep selected characters visually consistent when they are visible.
- Unselected contextual people may appear only as anonymous, non-identifiable background presence when needed for crowd continuity, room continuity, or cinematic realism.
- Do NOT let unselected background figures become identifiable named characters or steal focus from the selected characters.`
  }

  // backgroundPresence="none" means this shot must remain fully unpopulated.

  if ((scene.backgroundPresence || '') === 'none') {
    return `CHARACTER STAGING RULES:
- This is an intentionally unpopulated shot. Do NOT add any human figures, silhouettes, partial bodies, hands, or any implied human presence whatsoever.
- Fill the frame with environment, objects, animals, and non-human scene elements only.
- Even a distant tiny figure or a vague shadow suggesting a person is not allowed.`
  }

  return `CHARACTER STAGING RULES:
- No selected character should appear as an identifiable on-screen character.
- Anonymous cinematic presence is allowed only when it remains non-identifiable: distant tiny figure, backlit silhouette, back view without recognizable features, partial body fragment, hands, clothing edge, or extreme close-up of a non-identifiable body part.
- Do NOT show recognizable face, signature hairstyle, signature costume, or any character-specific traits that would identify a known character.`
}

function buildDeselectedCharacterPolicy(scene, projectData, context = {}) {
  const allChars = projectData.characters || []
  const selectedNames = scene.characters || []
  const hasDeselectedNamedChar = allChars.some(
    c => !selectedNames.some(name => charNamesMatch(c.name, name))
  )
  if (!hasDeselectedNamedChar) return null

  const previousScene = context.previousScene || null
  const nextScene = context.nextScene || null

  return `DESELECTED CHARACTER POLICY:
SCOPE: This policy governs only named human characters from the project character list. Vehicles, animals, props, and anonymous passers-by are scene staging elements - they are NOT subject to this policy and must not be omitted on its account.
- A named deselected character must never appear as an identifiable on-screen character.
- If a named deselected character is NOT required by the beat, suppress their identifiable presence completely.
- If the script implies a named deselected character only as the target of someone else's gaze, presence, or attention, prefer off-screen space first.
- If off-screen space alone is not enough, prefer a POV shot or an edge-of-frame hint next.
- If a visible human presence is still needed for continuity, use only a non-identifiable silhouette, back view, cropped shoulder, hand, or distant small figure.
- Lowest priority fallback only: an anonymous stand-in shape that preserves spatial logic without identifiable character traits.
- Never promote a named deselected character into the center of the frame.
- Never let a named deselected character steal focus from selected characters or the main environmental subject.
- If a later scene explicitly says a character enters, sits down, or changes position, do not place that character in that later position too early.
- Use adjacent scene context to decide whether the best treatment is omission, off-screen presence, POV, edge silhouette, or anonymous background continuity.

Preferred priority for named deselected characters:
1. Suppress identifiable presence completely when not required
2. Off-screen presence / eyeline target
3. POV shot or camera-facing implication
4. Edge-of-frame silhouette or partial fragment
5. Anonymous background continuity
6. Anonymous spatial stand-in only as a last resort

Previous scene context:
${previousScene ? JSON.stringify({
  text: previousScene.text || '',
  summary: previousScene.summary || '',
  setting: previousScene.setting || '',
  timeOfDay: previousScene.timeOfDay || '',
}) : 'none'}

Next scene context:
${nextScene ? JSON.stringify({
  text: nextScene.text || '',
  summary: nextScene.summary || '',
  setting: nextScene.setting || '',
  timeOfDay: nextScene.timeOfDay || '',
}) : 'none'}`
}

function buildSpatialDensityGuidance(scene, context = {}) {
  const previousScene = context.previousScene || null
  const nextScene = context.nextScene || null

  return `SPATIAL CONTINUITY AND ROOM DENSITY RULES:
- Preserve the social density of the scene when the setting or adjacent shots imply a populated shared space.
- In meal scenes, meeting scenes, group interiors, and crowd scenes, do NOT isolate the main selected character in an unrealistically empty room unless the script explicitly describes solitude.
- Even when some characters are deselected, keep the room occupancy believable through non-identifiable seated figures, shoulders, backs, silhouettes, hands, or partial bodies.
- Maintain surrounding table presence, neighboring seats, and shared-space density when the beat is clearly part of an ongoing communal scene.
- Prefer non-identifiable extras over empty space when the environment is supposed to feel occupied.
- The goal is focus without collapsing the scene into a lonely portrait.

Previous scene context:
${previousScene ? JSON.stringify({
  text: previousScene.text || '',
  summary: previousScene.summary || '',
}) : 'none'}

Next scene context:
${nextScene ? JSON.stringify({
  text: nextScene.text || '',
  summary: nextScene.summary || '',
}) : 'none'}`
}

function getReadabilityLockedProps(scene, projectData) {
  return getPromptRelevantPropEntries(scene, projectData)
    .filter(({ prop, state }) => {
      const descriptor = `${prop?.name || ''} ${prop?.description_en || ''}`
      return READABILITY_SENSITIVE_PROP_RE.test(descriptor) && NON_READABLE_VISIBLE_FACES.has(state?.visibleFace)
    })
}

function extractManualPromptCarrier(rawPrompt, authoritativePrompt) {
  const promptText = (rawPrompt || '').trim()
  if (!promptText) return ''

  const authoritativeParagraphs = new Set(
    (authoritativePrompt || '')
      .split(/\n{2,}/)
      .map((entry) => entry.trim())
      .filter(Boolean)
  )

  const kept = promptText
    .split(/\n{2,}/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .filter((entry) => !authoritativeParagraphs.has(entry))
    .filter((entry) => !SYSTEM_PROMPT_PARAGRAPH_RE.test(entry))

  return [...new Set(kept)].join('\n\n').trim()
}

function buildManualPromptCarrierBlock(scene, authoritativePrompt) {
  if (!scene?.promptUserEdited) return null
  const manualNotes = extractManualPromptCarrier(scene?.prompt || '', authoritativePrompt)
  if (!manualNotes) return null

  return `[MANUAL PROMPT NOTES]
- Treat the notes below as user-authored additions only when they do NOT override authoritative character state, prop face visibility, prop continuity, or other resolved scene state.
- If any note conflicts with resolved state, resolved state wins.
${manualNotes}`
}

function buildActionFidelityGuidance(scene, projectData) {
  const sceneText = scene?.text || ''
  const readabilityLockedProps = getReadabilityLockedProps(scene, projectData)
  const lockedPropNames = readabilityLockedProps.map(({ prop }) => prop?.name).filter(Boolean)
  return `ACTION FIDELITY RULES:
- Treat explicitly stated actions, gaze targets, body direction, and relationships in the script as mandatory.
- Do NOT replace a scripted action with a generic pose or a different direction of attention.
- If the script says one character looks at another, the final image must clearly show that directional relationship.
- If the script says a character is looking at a boat, person, object, doorway, letter, or photograph, aim the eyes, head turn, and body attention toward that exact target rather than toward the camera.
- If the script says a character runs, walks, leans, reaches, or turns toward someone or something, the body orientation and movement vector must point toward that target, not toward the viewer, unless the script explicitly calls for a camera-facing move.
- If a scene needs both a reaction face and the thing being seen, prefer profile view, 3/4 view, over-the-shoulder framing, two-plane staging, or a composed diagonal layout before breaking the gaze logic.
- Do NOT make characters front-face the viewer just because the face is prettier or easier to read if that would break who they are looking at or moving toward.
- Readability guidance is subordinate to authoritative prop-face state. If resolved visibleFace says a prop must stay back-only, face-down, or edge-on in this shot${lockedPropNames.length > 0 ? ` (${lockedPropNames.join(', ')})` : ''}, do NOT rotate or restage it just to make the hidden front readable.
- When a reveal matters but authoritative prop-face state keeps the front hidden in this shot, preserve the locked face visibility and communicate the beat through reaction, framing, context, or downstream continuity instead of showing the hidden front.
- Preserve blocking continuity when the surrounding beat implies it. Do not suddenly restage seated characters as standing, or move them to a different part of the room, unless the script clearly signals that change.
- Cinematic freedom may change framing, distance, or visibility, but must not contradict the scripted action.
  - Script excerpt: ${sceneText || '(none)'}` 
}

function buildWeatherContinuityGuidance(scene, context = {}) {
  const previousScene = context.previousScene || null
  const nextScene = context.nextScene || null
  const currentWeather = scene.weatherCondition || ''
  const adjacentWeather = previousScene?.weatherCondition || nextScene?.weatherCondition || ''
  const effectiveWeather = currentWeather || adjacentWeather

  if (!effectiveWeather || effectiveWeather === 'none' || effectiveWeather === 'clear') return null

  return `WEATHER CONTINUITY:
- Established weather for this beat: ${effectiveWeather}.
- Preserve this weather state unless the script explicitly changes it.
- Weather continuity matters like time-of-day continuity. Keep the scene compatible with the established weather even when weather is not directly shown.
- Do NOT force weather to be visibly depicted in every shot.
- When exterior conditions are visible, they must match the established weather state.
- When exterior conditions are not visible, simply avoid contradicting the established weather.
- Keep weather as supporting continuity, not the dominant subject, unless the script explicitly focuses on it.`
}

function buildCastPlan(scene, projectData) {
  const selected = [...new Set(scene.characters || [])]
  const mentionedDeselected = findDeselectedMentionedCharacters(scene, projectData).map((char) => char.name)
  const includesSelected = (name) => selected.some((selectedName) => charNamesMatch(selectedName, name))

  const focus = [...new Set((scene.focusCharacters || []).filter(includesSelected))]
  const supporting = [...new Set((scene.supportingCharacters || []).filter(includesSelected))]
    .filter((name) => !focus.some((focusName) => charNamesMatch(focusName, name)))
  const offscreen = [...new Set(scene.offscreenCharacters || mentionedDeselected)]
    .filter((name) => !focus.some((focusName) => charNamesMatch(focusName, name)))
    .filter((name) => !supporting.some((supportName) => charNamesMatch(supportName, name)))

  const fallbackFocus = focus.length > 0
    ? focus
    : (selected.length <= 2 ? selected : selected.slice(0, 2))
  const fallbackSupporting = supporting.length > 0
    ? supporting
    : selected.filter((name) => !fallbackFocus.some((focusName) => charNamesMatch(focusName, name)))

  let backgroundPresence = scene.backgroundPresence || ''
  if (!backgroundPresence) {
    if (fallbackSupporting.length >= 2) backgroundPresence = 'occupied_room'
    else if (fallbackSupporting.length === 1) backgroundPresence = 'anonymous_sparse'
    else backgroundPresence = 'none'
  }

  return {
    focus: fallbackFocus,
    supporting: fallbackSupporting,
    offscreen,
    backgroundPresence,
  }
}

function buildCastPlannerGuidance(scene, projectData) {
  const castPlan = buildCastPlan(scene, projectData)

  return `SCENE CAST PLAN:
- Focus characters: ${castPlan.focus.length > 0 ? castPlan.focus.join(', ') : 'none'}
- Supporting visible characters: ${castPlan.supporting.length > 0 ? castPlan.supporting.join(', ') : 'none'}
- Off-screen or implied characters: ${castPlan.offscreen.length > 0 ? castPlan.offscreen.join(', ') : 'none'}
- Background presence: ${castPlan.backgroundPresence}
- Keep focus characters as the clear dramatic center of the frame.
- Supporting visible characters may remain secondary, partially visible, or visually subdued.
- Off-screen or implied characters should remain off-screen, in POV, at the doorway, or as edge-of-frame hints unless the script explicitly moves them on screen.
- Do NOT invent extra identifiable named characters beyond this cast plan.`
}

function buildWardrobeContinuityGuidance(scene, context = {}) {
  const previousScene = context.previousScene || null
  const nextScene = context.nextScene || null
  return `WARDROBE CONTINUITY:
- Preserve distinctive clothing anchors across continuous scenes unless the script explicitly changes them.
- Keep cloaks, hoods, robes, veils, armor, uniforms, wet garments, and other memorable costume states consistent from shot to shot.
- Do NOT let a character suddenly switch into an unrelated outfit or modern clothing.
- Current wardrobe note: ${scene.wardrobeContinuity || 'Maintain any already-established distinctive garments and their condition.'}
- Previous scene wardrobe note: ${previousScene?.wardrobeContinuity || 'none'}
- Next scene wardrobe note: ${nextScene?.wardrobeContinuity || 'none'}`
}

function buildShotRefinementGuidance(scene, projectData) {
  const castPlan = buildCastPlan(scene, projectData)
  const fallback = castPlan.focus.length === 0
    ? 'Prefer an environment-led composition with clear story emphasis.'
    : castPlan.focus.length === 1
      ? 'Prefer a single-subject emphasis while keeping secondary people visually subordinate.'
      : 'Prefer a focused two-character or small-group composition with clear visual hierarchy.'

  return `SHOT REFINEMENT:
- ${scene.shotRefinement || fallback}
- Avoid flattening every scene into the same generic staging.
- Keep the framing specific to the dramatic beat of this exact scene.`
}

function buildPropBlock(scene, projectData) {
  const relevantProps = getPromptRelevantPropEntries(scene, projectData).map((entry) => entry.prop)
  if (relevantProps.length === 0) return null

  const assignments = scene.variant_assignments || {}

  const lines = relevantProps.map(p => {
    const variantId = assignments[p.prop_id]
    const variant = variantId && Array.isArray(p.variants)
      ? p.variants.find(v => v.variant_id === variantId)
      : null
    const desc = (variant && variant.description_en) ? variant.description_en : p.description_en
    const suffix = variant ? ` [variant: ${variant.variant_name}]` : ''
    return `- ${p.name}${suffix}: ${desc}`
  })

  return `[PROP ANCHOR - STRICT CONSISTENCY REQUIRED]
The following props and key assets appear in this scene. You MUST depict each one EXACTLY as described. Do NOT deviate from the listed appearance, color, shape, or material. Do NOT improvise or substitute a visually similar alternative:
${lines.join('\n')}`
}

function resolveCharacterDescription(char, scene) {
  return resolveCharacterForPrompt(char, scene)
}

function buildWorldviewBlock(projectData) {
  const filled = (projectData.backgrounds || []).filter(b => b.description && b.description.trim())
  if (filled.length === 0) return null
  const worldviewText = filled.map(b => b.description.trim()).join('; ')
  return `[WORLDVIEW CONTEXT]: ${worldviewText}. The overall environment, architecture, and clothing of anonymous background extras MUST match this era and setting.\n[CHARACTER EXCEPTION]: Named character-specific clothing or items explicitly defined in their CHARACTER CONSISTENCY descriptions ALWAYS OVERRIDE the worldview context for those specific characters.`
}

function extractRenderAndMood(customStyleDescription = '') {
  const line = (customStyleDescription || '')
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .find((entry) => /^RENDER_AND_MOOD:/i.test(entry))

  return line
    ? line.replace(/^RENDER_AND_MOOD:\s*/i, '').trim()
    : ''
}

function buildInternalPromptSections(scene, projectData, context = {}) {
  const { characters = [] } = projectData
  const sceneChars = (scene.characters || [])
    .map((name) => characters.find((char) => charNamesMatch(char.name, name)))
    .filter(Boolean)
  const styleOnlyReferenceRule = projectData.style === 'custom'
    ? 'REFERENCE IMAGE USAGE RULES:\n- Use the provided reference image for style, palette, texture, rendering approach, overall visual language, architectural mood, and compositional sensibility.\n- Do NOT directly clone a specific identifiable person from the reference image unless the current scene itself clearly calls for that same subject.\n- You may echo environmental design language, color relationships, and framing feel, but the reference should guide style rather than override the current scene content.'
    : null
  const renderAndMood = extractRenderAndMood(projectData.customStyleDescription || '')
  const renderMoodGuidance = projectData.style === 'custom' && renderAndMood
    ? `RENDER AND MOOD PRIORITY:
- Apply the following scene-level rendering guidance to color behavior, material feel, lighting response, atmosphere, and background finish.
- Keep this guidance strongest at the full-image level rather than changing character identity.
${renderAndMood}`
    : null

  return [
    styleOnlyReferenceRule,
    renderMoodGuidance,
    buildPaletteAnchors(projectData),
    buildActionFidelityGuidance(scene, projectData),
    buildWeatherContinuityGuidance(scene, context),
    buildCastPlannerGuidance(scene, projectData),
    buildWardrobeContinuityGuidance(scene, context),
    buildShotRefinementGuidance(scene, projectData),
    buildShotRoleGuidance(scene, projectData, context),
    buildCharacterVisibilityGuidance(sceneChars, scene),
    buildDeselectedCharacterPolicy(scene, projectData, context),
    buildDeselectedTargetSpecificGuidance(scene, projectData),
    buildSpatialDensityGuidance(scene, context),
  ].filter(Boolean)
}

// Negative prompt rules shared across standard and POV shots.
function buildNegativeAvoidBlock(scene) {
  const cd = scene.camera_directive
  const isPov = cd?.camera_angle === 'first_person_pov'

  const povNegatives = isPov
    ? [
        '- Frontal face portrait of the POV character.',
        '- Character looking directly at the camera or viewer.',
        '- Front-facing full body of the POV subject.',
      ]
    : []

  const lines = [
    '- Blurry, low resolution, pixelated, or noisy output.',
    '- Distorted anatomy, extra limbs, fused fingers, malformed hands, floating body parts.',
    '- Watermarks, signatures, artist stamps, copyright notices.',
    '- White borders, black borders, colored borders, or any decorative frame edges not specified in the scene.',
    '- Vignette overlays or darkened corners as a stylistic choice (unless specified by lighting).',
    '- Multiple art styles or rendering modes mixed within a single image.',
    '- Collage layout, split screen, multi-panel grid, or contact sheet appearance.',
    '- Color palette swatches, color charts, reference thumbnails, or UI overlay elements bled from reference images.',
    '- Text, fonts, letters, numbers, captions, or subtitles anywhere in the image.',
    '- Depth-sorting errors: foreground figures floating above ground, background characters at the same scale as foreground figures.',
    '- Anatomy crowding: characters overlapping so severely that limbs or faces are unreadable.',
    '- Color banding, posterization, or flat gradient fills inconsistent with the chosen art style.',
    ...povNegatives,
  ]

  return `[NEGATIVE / AVOID]\n${lines.join('\n')}`
}


function buildSceneImagePrompt(scene, projectData, mode = 'full', context = {}) {
  const { style, ratio, characters = [] } = projectData
  const locations = getAllLocations(projectData)
  const dir = autoAssignDirection(scene)

  const sceneChars = (scene.characters || [])
    .map(name => characters.find(c => charNamesMatch(c.name, name)))
    .filter(Boolean)

  const normalizedSetting = normalizeSceneSetting(scene.setting, locations)
  const loc = locations.find(l => l.name === normalizedSetting)
  const locDesc = loc?.description || ''

  const interaction = describeCharInteraction(scene.text, scene.characters || [])

  const charBlock = sceneChars.length > 0
    ? `CHARACTER CONSISTENCY REQUIREMENTS:\nThe following characters are relevant to this scene. If they are visible, maintain consistent appearance. Some selected characters may remain off-screen, be shown only partially, or be implied by viewpoint/continuity:\n${sceneChars.map(c => `- ${c.name}: ${resolveCharacterDescription(c, scene)}`).join('\n')}${interaction ? `\nINTERACTION: ${interaction}` : ''}`
    : interaction ? `CHARACTER INTERACTION: ${interaction}` : null

  const qualityNote = mode === 'hd'
    ? 'ULTRA HIGH DEFINITION: Maximum quality, extreme detail, professional commercial illustration finish, crisp sharp lines, richly detailed textures and surfaces.'
    : 'Ultra high quality render. Maximum detail, crisp lines, rich colors, professional illustration finish.'

  const customStyleNotes = style === 'custom' && projectData.customStyleDescription
    ? `Additional style notes from art director: ${projectData.customStyleDescription}`
    : null

  const propBlock = buildPropBlock(scene, projectData)

  const parts = [
    `Create a ${ratio || '16:9'} aspect ratio image. ${qualityNote}`,
    `${STYLE_PROMPTS_FULL[style] || STYLE_PROMPTS_FULL.custom}\n\nAll elements in the image including background, characters, and objects must follow the same art style consistently.`,
    customStyleNotes,
    `Camera: ${dir.camera}. Composition: ${dir.composition}. Lighting: ${dir.lighting}.`,
    buildFinalImagePrompt(scene),
    (scene.spatialRole || scene.spatialContinuity || scene.spatialGroupId)
      ? [
          'SPATIAL CONTINUITY:',
          scene.spatialRole ? `role=${scene.spatialRole}` : null,
          scene.spatialGroupId ? `group=${scene.spatialGroupId}` : null,
          scene.spatialContinuity ? `notes=${scene.spatialContinuity}` : null,
        ].filter(Boolean).join('; ')
      : null,
    scene.weatherCondition ? `WEATHER: ${scene.weatherCondition}` : null,
    charBlock,
    charBlock ? `[REFERENCE IMAGE POLICY]\n- Attached character sheet images govern biometric identity only: facial structure, skin tone, age impression, and core identity anchor.\n- Current outfit, hair styling/state, accessories, body condition, wetness, dirt, fatigue, and any other mutable appearance MUST come from each character's resolved appearance state, not from the attached sheet image.\n- If a sheet image conflicts with the resolved appearance state for any mutable styling detail, ignore the sheet and follow the resolved appearance state.\n- Do NOT transfer any background color, white areas, borders, lighting setup, or compositional layout from the reference images into this scene.\n- The scene background, environment, and lighting must be determined ONLY by the SETTING and Scene Description in this prompt.\n- Treat every reference image as a biometric identity card, not as a scene layout, costume, hairstyle, or color palette authority.` : null,
    propBlock,
    buildPropVisualContentBlock(scene, projectData),
    buildPropFaceVisibilityBlock(scene, projectData),
    buildWorldviewBlock(projectData),
    (locDesc || normalizedSetting || scene.setting)
      ? `SETTING: ${locDesc || normalizedSetting || scene.setting}`
      : null,
    BLOCK_INSERT_SENTINEL,
    `[CRITICAL RULE - NO TEXT]\n- The image must be purely visual with ZERO text elements.\n- Do NOT render ANY text, letters, words, numbers, signs, labels, captions, titles, watermarks, signatures, or written characters of any language anywhere in the image.\n- This includes book spines, license plates, newspaper headlines, computer screens, graffiti, street signs, tattoos with lettering, and abstract squiggles that resemble writing.\n- If a sign, book cover, banner, scroll, or screen appears in the scene, leave its surface blank, illegible, or filled with non-linguistic decorative patterns only.`,
    buildNegativeAvoidBlock(scene),
  ]
  return parts.filter(Boolean).join('\n\n')
}

function buildApiPrompt(scene, projectData, mode = 'full', context = {}) {
  const { characters = [] } = projectData

  // Rebuild the character block from resolved scene state instead of trusting stored prompt text.
  const sceneChars = (scene.characters || [])
    .map(name => characters.find(c => charNamesMatch(c.name, name)))
    .filter(Boolean)
  const interaction = describeCharInteraction(scene.text, scene.characters || [])

  const newCharBlock = sceneChars.length > 0
    ? `CHARACTER CONSISTENCY REQUIREMENTS:\nThe following characters appear in this scene. Maintain consistent appearance:\n${sceneChars.map(c => `- ${c.name}: ${resolveCharacterDescription(c, scene)}`).join('\n')}${interaction ? `\nINTERACTION: ${interaction}` : ''}`
    : interaction ? `CHARACTER INTERACTION: ${interaction}` : null

  // Always assemble the API prompt from a fresh authoritative prompt plus internal control blocks.
  const basePrompt = buildSceneImagePrompt(scene, projectData, mode, context)
  const internalBlocks = [
    ...buildInternalPromptSections(scene, projectData, context),
    buildManualPromptCarrierBlock(scene, basePrompt),
  ].filter(Boolean)
  const assembled = composeApiPrompt(basePrompt, newCharBlock, internalBlocks)
  return applyCameraOverride(assembled, scene)
}

// Collect only style references and neutral identity sheets for prompting.


function collectRefImages(scene, projectData) {
  const customStyleRefs = projectData.style === 'custom'
    ? (projectData.customImagePreviews || []).slice(0, 1)
    : []
  const resolvedCharImages = getCharacterReferenceCandidates(scene, projectData)
    .map((character) => pickNeutralCharacterReference(character))
    .filter(Boolean)

  if (customStyleRefs.length > 0 && resolvedCharImages.length > 0) {
    return { images: [...customStyleRefs, ...resolvedCharImages], type: 'custom style + neutral identity sheets' }
  }

  if (customStyleRefs.length > 0) {
    return { images: customStyleRefs, type: 'custom style only' }
  }

  if (resolvedCharImages.length > 0) {
    return { images: resolvedCharImages, type: 'neutral identity sheets' }
  }

  return { images: [], type: 'none' }
}

function IconBtn({ onClick, title, children, className = '' }) {
  return (
    <button onClick={onClick} title={title}
      className={`p-1.5 rounded-lg transition-colors text-gray-500 hover:text-gray-200 hover:bg-gray-700 ${className}`}>
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>{children}</svg>
    </button>
  )
}

// Scene card for text editing, prompt review, and per-scene generation controls.
function SceneCard({ scene, index, projectData, renderPackage, diagnosticPackage, suppressedWarningCodes = [], onGenerate, onGenerateHD, onUpdate, onDelete, isGenerating, onManageChars, onSplit }) {
  const [showPrompt, setShowPrompt]       = useState(false)
  const [promptVal, setPromptVal]         = useState(renderPackage?.apiPrompt || '')
  const [promptDirty, setPromptDirty]     = useState(false)
  const [hovered, setHovered]             = useState(false)
  const [editingText, setEditingText]     = useState(false)
  const [textVal, setTextVal]             = useState(scene.text || '')
  const [previewOpen, setPreviewOpen]     = useState(false)
  const textAreaRef = useRef(null)

  // Reset the local prompt editor when the stored prompt changes or the panel closes.
  useEffect(() => {
    if (!showPrompt || !promptDirty) {
      setPromptVal(renderPackage?.apiPrompt || '')
      setPromptDirty(false)
    }
  }, [renderPackage?.apiPrompt, showPrompt, promptDirty])
  useEffect(() => { setTextVal(scene.text || '') }, [scene.text])

  const ratio = projectData.ratio || '16:9'
  const [rw, rh] = ratio.split(':').map(Number)
  const aspectPct = `${(rh / rw * 100).toFixed(2)}%`

  const hasImage  = !!scene.generatedImage
  const isError   = scene.imageStatus === 'error'
  const isRenderBlocked = !diagnosticPackage?.renderSafe
  const blockingIssues = diagnosticPackage?.blockingIssues || []
  const warningIssues = (diagnosticPackage?.warnings || []).filter((issue) => !suppressedWarningCodes.includes(issue.code))
  const badges = diagnosticPackage?.badges || []
  const userFacingInfo = diagnosticPackage?.userFacingInfo || []
  const internalDiagnostics = diagnosticPackage?.internalDiagnostics || []
  const parityDiagnostics = internalDiagnostics.filter((issue) => issue.code === 'prompt.appearance.parity_mismatch')
  const otherInternalDiagnostics = internalDiagnostics.filter((issue) => issue.code !== 'prompt.appearance.parity_mismatch')
  const internalBadges = diagnosticPackage?.internalBadges || []
  const historicalPromptSnapshot = renderPackage?.historicalPromptSnapshot || null
  const authoritySignature = renderPackage?.authoritySignature || ''
  const historicalSnapshotStale = Boolean(
    historicalPromptSnapshot?.prompt
    && historicalPromptSnapshot?.authoritySignature
    && authoritySignature
    && historicalPromptSnapshot.authoritySignature !== authoritySignature
  )
  const promptContextValues = renderPackage?.promptContext?.values || {}
  const promptContextSources = renderPackage?.promptContext?.sources || {}
  const packageBlockStates = [
    ['relation/staging', renderPackage?.propBlocks?.relationStagingBlock],
    ['containment', renderPackage?.propBlocks?.containmentGraphBlock],
    ['prop anchors', renderPackage?.propBlocks?.propAnchorBlock],
    ['prop content', renderPackage?.propBlocks?.propVisualContentBlock],
    ['prop face', renderPackage?.propBlocks?.propFaceVisibilityBlock],
    ['worldview', renderPackage?.propBlocks?.worldviewBlock],
  ].filter(([, value]) => Boolean(value))
  const hasInspectionPanel = Boolean(
    scene.backgroundPresence
    || scene.shotRefinement
    || renderPackage
    || internalBadges.length > 0
    || internalDiagnostics.length > 0
    || historicalPromptSnapshot?.prompt
  )

  const handleToggleChar = (name) => {
    const active = (scene.characters || []).includes(name)
    const newChars = active
      ? (scene.characters || []).filter(n => n !== name)
      : [...(scene.characters || []), name]
    onUpdate({
      characters: newChars,
      focusCharacters: [],
      supportingCharacters: [],
      offscreenCharacters: [],
      backgroundPresence: '',
      shotRefinement: '',
      visualPromptSeed: scene.visualPromptSeed || '',
      prompt: undefined,
      promptUserEdited: false,
      sceneContextNeedsRefresh: true,
      characterPromptNeedsRefresh: true,
      characterSelectionLocked: true,
    })
  }

  const handleTextSave = () => {
    const newText = textVal.trim()
    setEditingText(false)
    if (newText === scene.text) return

    // Mark text-derived context as stale and refresh the stored prompt snapshot for preview.
    onUpdate({
      text: newText,
      textModified: !!scene.generatedImage,
      is_manually_edited: true,
      prompt: undefined,
      promptUserEdited: false,
      sceneContextNeedsRefresh: true,
      characterPromptNeedsRefresh: false,
    })

    // Step 4-owned context fields stay unresolved until the next authoritative refresh.
  }

  const handleSplit = () => {
    if (!editingText) {
      // Enter edit mode first so the user can place the split cursor deliberately.
      setEditingText(true)
      return
    }
    // Split at the caret position, or fall back to the midpoint when no caret exists.
    const pos = textAreaRef.current?.selectionStart ?? Math.floor(textVal.length / 2)
    const firstPart = textVal.slice(0, pos).trimEnd()
    const secondPart = textVal.slice(pos).trimStart()
    if (!firstPart || !secondPart) return
    onSplit(firstPart, secondPart)
    setEditingText(false)
  }

  const handleDownload = () => {
    const a = document.createElement('a')
    a.href = scene.generatedImage
    a.download = `scene_${String(index + 1).padStart(2, '0')}.png`
    a.click()
  }

  const handleSavePrompt = () => {
    onUpdate({ prompt: promptVal.trim(), promptUserEdited: true, is_manually_edited: true })
    setPromptDirty(false)
    setShowPrompt(false)
  }

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl flex flex-col sm:flex-row hover:border-gray-700 transition-colors">
      <div className="sm:w-72 flex-shrink-0 relative bg-gray-800 overflow-hidden rounded-t-2xl sm:rounded-t-none sm:rounded-l-2xl"
        style={{ paddingBottom: `min(${aspectPct}, 180px)` }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <div className="absolute inset-0 flex items-center justify-center">
          {hasImage ? (
            <img
              src={scene.generatedImage}
              alt={`Scene ${index + 1}`}
              className="w-full h-full object-cover cursor-zoom-in"
              onClick={() => setPreviewOpen(true)}
            />
          ) : isGenerating ? (
            <div className="flex flex-col items-center gap-2">
              <div className="relative w-8 h-8">
                <div className="absolute inset-0 rounded-full border-3 border-gray-700" />
                <div className="absolute inset-0 rounded-full border-3 border-brand-500 border-t-transparent animate-spin" style={{borderWidth:'3px'}} />
              </div>
              <span className="text-xs text-gray-500">{UI_STRINGS.generatingImage}</span>
            </div>
          ) : isError ? (
            <div className="text-center px-4">
              <div className="text-2xl mb-1">!</div>
              <p className="text-xs text-red-400 mb-2">{scene.imageError?.slice(0, 80)}</p>
              <button
                onClick={onGenerate}
                disabled={isRenderBlocked}
                className="text-xs px-3 py-1 rounded-lg bg-red-900/30 border border-red-700/40 text-red-400 hover:bg-red-900/50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isRenderBlocked ? UI_STRINGS.generateBlocked : UI_STRINGS.retryGeneration}
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-xl border-2 border-dashed border-gray-700 flex items-center justify-center text-gray-700">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                </svg>
              </div>
              <button
                onClick={onGenerate}
                disabled={isRenderBlocked}
                className="text-xs px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isRenderBlocked ? UI_STRINGS.generateBlocked : UI_STRINGS.generateImage}
              </button>
            </div>
          )}
          {hasImage && hovered && !isGenerating && (
            <div
              className="absolute inset-0 bg-black/50 flex items-center justify-center gap-2 cursor-zoom-in"
              onClick={() => setPreviewOpen(true)}
            >
              <button
                onClick={(e) => { e.stopPropagation(); onGenerate() }}
                disabled={isRenderBlocked}
                className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-sm disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                {isRenderBlocked ? UI_STRINGS.generateBlocked : UI_STRINGS.regenerate}
              </button>
              <button onClick={(e) => { e.stopPropagation(); handleDownload() }}
                className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-sm">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                {UI_STRINGS.downloadImage}
              </button>
            </div>
          )}
        </div>
        <div className="absolute top-2 left-2 w-6 h-6 rounded-md bg-black/60 flex items-center justify-center text-xs font-bold text-gray-300">
          {index + 1}
        </div>
        <button
          onClick={onDelete}
          title="Delete scene"
          className="absolute top-2 right-2 w-6 h-6 rounded-md bg-black/60 flex items-center justify-center text-gray-500 hover:text-red-400 hover:bg-black/80 transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {previewOpen && hasImage && (
          <div
            className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setPreviewOpen(false)}
          >
            <button
              onClick={() => setPreviewOpen(false)}
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-black/50 border border-white/10 text-white hover:bg-black/70 transition-colors flex items-center justify-center"
              aria-label="Close preview"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <div
              className="relative max-w-[92vw] max-h-[92vh] flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={scene.generatedImage}
                alt={`Scene ${index + 1} preview`}
                className="max-w-[92vw] max-h-[92vh] w-auto h-auto object-contain rounded-xl shadow-2xl"
              />
            </div>
          </div>
        )}
      </div>
      <div className="flex-1 p-4 flex flex-col gap-3 min-w-0">
        {editingText ? (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-gray-600">{UI_STRINGS.editSceneHelp}</p>
            <textarea
              ref={textAreaRef}
              value={textVal}
              onChange={e => setTextVal(e.target.value)}
              autoFocus
              rows={4}
              className="w-full bg-gray-800 border border-brand-500 rounded-xl px-3 py-2.5 text-sm text-gray-200 leading-relaxed focus:outline-none resize-none"
            />
            <div className="flex gap-2 justify-end">
              <button onClick={() => { setTextVal(scene.text || ''); setEditingText(false) }}
                className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-500 hover:text-gray-300">
                {UI_STRINGS.cancel}
              </button>
              <button onClick={handleSplit}
                className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-brand-300 hover:border-brand-700/50 transition-colors">
                {UI_STRINGS.splitHere}
              </button>
              <button onClick={handleTextSave}
                className="text-xs px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white">
                {UI_STRINGS.save}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-start justify-between gap-2">
              <p
                onClick={() => setEditingText(true)}
                title="Click to edit"
                className="flex-1 text-sm text-gray-200 leading-relaxed cursor-text hover:bg-gray-800/50 rounded-lg px-1.5 py-1 -mx-1.5 -my-1 transition-colors"
              >{scene.text}</p>
              <button
                onClick={handleSplit}
                title="Split scene at cursor"
                className="flex-shrink-0 text-xs text-gray-600 hover:text-brand-400 px-2 py-0.5 rounded border border-gray-800 hover:border-brand-700/50 transition-colors mt-0.5 whitespace-nowrap"
              >Split</button>
            </div>
            {scene.textModified && hasImage && (
              <p className="mt-2 text-xs text-amber-400 flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z" />
                </svg>
                {UI_STRINGS.sceneTextChanged}
              </p>
            )}
            {scene.sceneContextNeedsRefresh && (
              <p className="mt-2 text-xs text-amber-400 flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0 3.75h.007v.008H12v-.008zm8.25-.75a8.25 8.25 0 11-16.5 0 8.25 8.25 0 0116.5 0z" />
                </svg>
                {UI_STRINGS.sceneContextNeedsRefresh}
              </p>
            )}
            {scene.characterPromptNeedsRefresh && (
              <p className="mt-2 text-xs text-amber-400 flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0 3.75h.007v.008H12v-.008zm8.25-.75a8.25 8.25 0 11-16.5 0 8.25 8.25 0 0116.5 0z" />
                </svg>
                {UI_STRINGS.characterPromptStale}
              </p>
            )}
            {badges.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {badges.map((badge) => (
                  <span
                    key={badge.id}
                    className={`px-2.5 py-1 rounded-full text-[11px] border ${
                      badge.tone === 'error'
                        ? 'bg-red-900/30 border-red-700/40 text-red-300'
                        : 'bg-amber-900/30 border-amber-700/40 text-amber-300'
                    }`}
                  >
                    {badge.label}
                  </span>
                ))}
              </div>
            )}
            {blockingIssues.length > 0 && (
              <div className="mt-3 rounded-xl border border-red-700/30 bg-red-900/20 px-3 py-3">
                <p className="text-xs font-semibold text-red-200 mb-2">{UI_STRINGS.blockingIssues}</p>
                <ul className="space-y-1.5">
                  {blockingIssues.map((issue, issueIndex) => (
                    <li key={`${issue.code}_${issueIndex}`} className="text-xs text-red-100/90">
                      {issue.message}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] text-red-200/80">{UI_STRINGS.generateBlockedHelp}</p>
              </div>
            )}
            {userFacingInfo.length > 0 && (
              <div className="mt-3 rounded-xl border border-sky-700/30 bg-sky-900/20 px-3 py-3">
                <p className="text-xs font-semibold text-sky-200 mb-2">자동 처리 안내</p>
                <ul className="space-y-1.5">
                  {userFacingInfo.map((item) => (
                    <li key={item.id} className="text-xs text-sky-100/90">
                      <div>{item.label}</div>
                      {item.detail && (
                        <div className="mt-0.5 text-[11px] text-sky-200/70">{item.detail}</div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {warningIssues.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-700/30 bg-amber-900/20 px-3 py-3">
                <p className="text-xs font-semibold text-amber-200 mb-2">{UI_STRINGS.warningIssues}</p>
                <ul className="space-y-1.5">
                  {warningIssues.map((issue, issueIndex) => (
                    <li key={`${issue.code}_${issueIndex}`} className="text-xs text-amber-100/90">
                      {issue.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        {(projectData.characters || []).length > 0 && (
          <div>
            <div className="flex flex-wrap gap-1.5">
              {(projectData.characters || []).map(c => {
                const active = (scene.characters || []).includes(c.name)
                return (
                  <button
                    key={c.id || c.name}
                    onClick={() => handleToggleChar(c.name)}
                    className={`inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full border transition-all duration-150 ${
                      active
                        ? 'bg-brand-700/30 border-brand-500 text-brand-300 hover:bg-brand-700/50'
                        : 'bg-transparent border-gray-700 text-gray-600 hover:border-gray-600 hover:text-gray-500'
                    }`}
                  >
                    {active ? 'On' : 'Off'} {c.name}
                  </button>
                )
              })}
            </div>
            <button onClick={onManageChars}
              className="mt-1.5 text-xs text-gray-700 hover:text-gray-500 transition-colors">
              {UI_STRINGS.openCharacterManager}
            </button>
            <p className="mt-1.5 text-xs text-gray-600">
              Selecting characters here updates the current scene only. Use regenerate after text changes to rebuild the prompt.
            </p>
          </div>
        )}
        {(scene.setting || scene.timeOfDay || scene.weatherCondition) && (
          <div className="flex items-center gap-2 text-xs text-gray-600">
            {scene.setting && <span>{UI_STRINGS.settingLabel} {scene.setting}</span>}
            {scene.setting && scene.timeOfDay && <span>/</span>}
            {scene.timeOfDay && <span>{UI_STRINGS.timeLabel} {scene.timeOfDay}</span>}
            {(scene.setting || scene.timeOfDay) && scene.weatherCondition && <span>/</span>}
            {scene.weatherCondition && <span>{UI_STRINGS.weatherLabel} {scene.weatherCondition}</span>}
          </div>
        )}
        {hasInspectionPanel && (
          <details className="rounded-xl border border-gray-800 bg-gray-950/70 px-3 py-3">
            <summary className="cursor-pointer list-none text-xs font-semibold text-gray-300">
              Inspection
            </summary>
            <div className="mt-3 space-y-3 text-xs text-gray-300">
              {(scene.backgroundPresence || scene.shotRefinement) && (
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Scene semantics</div>
                  <div className="space-y-1">
                    {scene.backgroundPresence && <div>backgroundPresence: {scene.backgroundPresence}</div>}
                    {scene.shotRefinement && <div>shotRefinement: {scene.shotRefinement}</div>}
                    <div className="text-[11px] text-gray-500">
                      Background and shot moved here because they are prompt-inspection semantics, not default card status.
                    </div>
                  </div>
                </div>
              )}
              <div>
                <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Package preview</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Soft Context</div>
                    <div>timeOfDay: {scene.timeOfDay || '(empty)'}</div>
                    <div>weatherCondition: {scene.weatherCondition || '(empty)'}</div>
                    <div>backgroundPresence: {scene.backgroundPresence || '(empty)'}</div>
                    <div>shotRefinement: {scene.shotRefinement || '(empty)'}</div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Prompt Context</div>
                    <div>setting: {(promptContextValues.setting || scene.setting || '(empty)')} <span className="text-gray-500">[{promptContextSources.setting || 'missing'}]</span></div>
                    <div>timeOfDay: {(promptContextValues.timeOfDay || scene.timeOfDay || '(empty)')} <span className="text-gray-500">[{promptContextSources.timeOfDay || 'missing'}]</span></div>
                    <div>weather: {(promptContextValues.weatherCondition || scene.weatherCondition || '(empty)')} <span className="text-gray-500">[{promptContextSources.weatherCondition || 'missing'}]</span></div>
                    <div>background: {(promptContextValues.backgroundPresence || scene.backgroundPresence || '(empty)')} <span className="text-gray-500">[{promptContextSources.backgroundPresence || 'missing'}]</span></div>
                    <div>shot: {(promptContextValues.shotRefinement || scene.shotRefinement || '(empty)')} <span className="text-gray-500">[{promptContextSources.shotRefinement || 'missing'}]</span></div>
                  </div>
                </div>
                <div className="mt-3">
                  <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Package Blocks</div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="px-2 py-0.5 rounded-full border border-gray-700 bg-gray-900 text-gray-300">
                      refs {renderPackage?.refImagePlan?.images?.length || 0} ({renderPackage?.refImagePlan?.type || 'none'})
                    </span>
                    {packageBlockStates.map(([label]) => (
                      <span key={label} className="px-2 py-0.5 rounded-full border border-gray-700 bg-gray-900 text-gray-300">
                        {label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              {parityDiagnostics.length > 0 && (
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Prompt / appearance parity</div>
                  <ul className="space-y-1.5">
                    {parityDiagnostics.map((issue, issueIndex) => (
                      <li key={`${issue.code}_${issueIndex}`} className="text-xs text-gray-300">
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {historicalPromptSnapshot?.prompt && (
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Historical snapshot</div>
                  <div className="space-y-1.5 text-xs text-gray-300">
                    <div>{UI_STRINGS.historicalSnapshotHelp}</div>
                    <div>source: {historicalPromptSnapshot.promptSource || 'snapshot'}{historicalPromptSnapshot.imageMode ? ` / mode: ${historicalPromptSnapshot.imageMode}` : ''}</div>
                    <div className={historicalSnapshotStale ? 'text-amber-400' : 'text-gray-400'}>
                      {historicalSnapshotStale
                        ? 'status: stale against current authority'
                        : 'status: aligned with current authority or legacy snapshot without signature'}
                    </div>
                  </div>
                </div>
              )}
              {(internalBadges.length > 0 || otherInternalDiagnostics.length > 0) && (
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Advanced diagnostics</div>
                  {internalBadges.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-1.5">
                      {internalBadges.map((badge) => (
                        <span key={badge.id} className="px-2.5 py-1 rounded-full text-[11px] border bg-gray-900 border-gray-700 text-gray-300">
                          {badge.label}
                        </span>
                      ))}
                    </div>
                  )}
                  {otherInternalDiagnostics.length > 0 && (
                    <ul className="space-y-1.5">
                      {otherInternalDiagnostics.map((issue, issueIndex) => (
                        <li key={`${issue.code}_${issueIndex}`} className="text-xs text-gray-300">
                          {issue.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </details>
        )}
        <div>
          <button onClick={() => setShowPrompt(s => !s)}
            className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-gray-400 transition-colors">
            <svg className={`w-3.5 h-3.5 transition-transform ${showPrompt ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
            {showPrompt ? 'Hide prompt' : 'Show prompt'}
          </button>
          {showPrompt && (
            <div className="mt-2 flex flex-col gap-2">
              <textarea
                value={promptVal}
                onChange={e => { setPromptVal(e.target.value); setPromptDirty(true) }}
                rows={8}
                className="w-full bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-xs text-gray-300 font-mono leading-relaxed focus:outline-none focus:border-brand-500 resize-none"
              />
              {promptDirty && (
                <p className="text-xs text-amber-400 flex items-center gap-1.5">
                  <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z" />
                  </svg>
                  {UI_STRINGS.manualPromptNotesHelp}
                </p>
              )}
              <div className="flex gap-2 justify-end">
                <button onClick={() => { setPromptVal(renderPackage?.apiPrompt || ''); setPromptDirty(false); setShowPrompt(false) }}
                  className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-500 hover:text-gray-300">
                  {UI_STRINGS.cancel}
                </button>
                <button onClick={handleSavePrompt}
                  className="text-xs px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white">
                  {UI_STRINGS.save}
                </button>
              </div>
            </div>
          )}
        </div>
        {!showPrompt && (
          <div className="mt-auto flex items-center justify-between gap-2">
            {hasImage && (
              <button onClick={handleDownload}
                className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-gray-400 transition-colors flex-shrink-0">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                {UI_STRINGS.downloadImage}
              </button>
            )}
            <div className="ml-auto flex items-center gap-2">
              {hasImage && !isGenerating && (
                <button
                  onClick={onGenerateHD}
                  disabled={isRenderBlocked}
                  className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl font-medium bg-amber-900/30 border border-amber-700/50 text-amber-400 hover:bg-amber-900/50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                  {isRenderBlocked ? UI_STRINGS.generateBlocked : UI_STRINGS.upscale2k}
                </button>
              )}
              <button onClick={onGenerate} disabled={isGenerating || isRenderBlocked}
                className={`flex items-center gap-1.5 text-xs px-4 py-2 rounded-xl font-medium transition-all
                  ${isGenerating || isRenderBlocked
                    ? 'bg-gray-800 text-gray-600 border border-gray-700 cursor-not-allowed'
                    : hasImage
                      ? 'bg-gray-800 border border-gray-700 text-gray-400 hover:border-gray-600 hover:text-gray-200'
                      : 'bg-brand-600 hover:bg-brand-500 text-white shadow-md shadow-brand-600/20'
                  }`}>
                {isGenerating ? (
                  <><svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>Generating...</>
                ) : (isRenderBlocked ? UI_STRINGS.generateBlocked : (hasImage ? UI_STRINGS.regenerate : UI_STRINGS.generateImage))}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// Step 5 studio for reviewing prompts, generating images, exporting results, and saving projects.
export default function Step5Studio({ data, onChange, onPrev, onSaveProject, onRequestLoadProject, apiKey }) {
  // Sanitize incoming project data so legacy gaps do not leak into Step 5 UI or generation.

  const projectData  = validateProjectData(data)
  const allScenes    = projectData.scenes || []
  const scenes       = allScenes.filter((scene) => isAuthoritativeScene(scene))
  const [generatingIds, setGeneratingIds] = useState(new Set())
  const [showCharModal, setShowCharModal] = useState(false)
  const [isQueueRunning, setIsQueueRunning] = useState(false)
  const shouldStopRef = useRef(false)
  const [showExport, setShowExport]       = useState(false)
  const [exportMsg,  setExportMsg]        = useState(null)

  const generatedCount = scenes.filter(s => s.generatedImage).length
  const sceneDiagnostics = scenes.map((scene, index) => ({
    sceneId: scene.id,
    diagnosticPackage: buildSceneDiagnosticPackage(scene, {
      previousAuthoritativeScene: index > 0 ? scenes[index - 1] : null,
    }),
  }))
  const diagnosticsBySceneId = new Map(
    sceneDiagnostics.map(({ sceneId, diagnosticPackage }) => [sceneId, diagnosticPackage])
  )
  const flattenedWarnings = sceneDiagnostics.flatMap(({ sceneId, diagnosticPackage }, index) =>
    (diagnosticPackage?.warnings || []).map((issue) => ({
      ...issue,
      sceneId,
      sceneLabel: scenes[index]?.id || scenes[index]?.scene_id || `scene_${index + 1}`,
    }))
  )
  const groupedWarningSummaries = buildGroupedSceneWarningSummary(flattenedWarnings)
  const suppressedWarningCodes = groupedWarningSummaries.map((group) => group.code)
  const validationReport = buildProjectValidationReport(projectData)
  const projectUserFacingInfo = validationReport.userFacingInfo || []
  const internalGroupedWarnings = validationReport.internalGroupedWarnings || []
  const variantAudits = (validationReport.variantAudits || [])
    .map((audit) => ({
      ...audit,
      variants: (audit.variants || []).filter((variant) => variant.verdict === 'non-activatable'),
    }))
    .filter((audit) => audit.variants.length > 0)
  const blockedSceneCount = sceneDiagnostics.filter(({ diagnosticPackage }) => !diagnosticPackage.renderSafe).length
  const renderableSceneCount = sceneDiagnostics.length - blockedSceneCount

  useEffect(() => {
    const needsInit = scenes.some(s => (
      typeof s.imageStatus === 'undefined' ||
      typeof s.imageError === 'undefined' ||
      typeof s.generatedImage === 'undefined'
    ))
    if (!needsInit) return
    onChange(prev => ({
      ...prev,
      scenes: prev.scenes.map(s => ({
        imageStatus: 'idle',
        imageError: null,
        generatedImage: null,
        ...s,
      })),
    }))
  }, [onChange, scenes])

  const updateScene = useCallback((id, updates) => {
    onChange(prev => ({
      ...prev,
      scenes: prev.scenes.map(s => (s.id === id ? { ...s, ...updates } : s)),
    }))
  }, [onChange])

  const generateOne = useCallback(async (sceneId, mode = 'full') => {
    if (!apiKey) return
    const scene = scenes.find(s => s.id === sceneId)
    if (!scene) return
    const sceneIndex = scenes.findIndex(s => s.id === sceneId)
    const diagnosticPackage = buildSceneDiagnosticPackage(scene, {
      previousAuthoritativeScene: sceneIndex > 0 ? scenes?.[sceneIndex - 1] : null,
    })
    if (!diagnosticPackage.renderSafe) {
      setExportMsg(UI_STRINGS.generateBlockedHelp)
      return
    }
    const sceneContext = {
      previousScene: sceneIndex > 0 ? scenes?.[sceneIndex - 1] : null,
      nextScene: sceneIndex >= 0 ? scenes?.[sceneIndex + 1] : null,
    }

    const renderPackage = buildSceneRenderPackage(scene, projectData, sceneContext, mode)
    const storedPrompt = scene.promptUserEdited ? scene.prompt : renderPackage.apiPrompt
    const historicalPromptSnapshot = {
      prompt: renderPackage.apiPrompt,
      authoritySignature: renderPackage.authoritySignature || '',
      promptSource: 'current_authority',
      imageMode: mode,
      referenceCount: renderPackage.refImagePlan.images.length,
    }

    setGeneratingIds(prev => new Set([...prev, sceneId]))
    updateScene(sceneId, {
      imageStatus: 'generating',
      imageError: null,
      prompt: storedPrompt,
      historicalPromptSnapshot,
      sceneContextNeedsRefresh: scene.sceneContextNeedsRefresh,
      characterPromptNeedsRefresh: false,
    })

    try {
      console.log(
        `[Scene ${scene.id.slice(-6)}] mode: ${mode} | characters: [${(scene.characters || []).join(', ')}] | seed: "${scene.visualPromptSeed?.slice(0, 80) || '(none)'}"\n` +
        `Reference images: ${renderPackage.refImagePlan.images.length} (${renderPackage.refImagePlan.type})\n\n==== API PROMPT ====\n${renderPackage.apiPrompt}\n====================`
      )

      const authoritativeImageUrl = await generateImage({
        prompt: renderPackage.apiPrompt,
        apiKey,
        referenceImages: renderPackage.refImagePlan.images,
        mode,
      })

      updateScene(sceneId, {
        generatedImage: authoritativeImageUrl,
        imageStatus: 'done',
        imageMode: mode,
        prompt: storedPrompt,
        historicalPromptSnapshot,
        sceneContextNeedsRefresh: scene.sceneContextNeedsRefresh,
        characterPromptNeedsRefresh: false,
      })
    } catch (e) {
      updateScene(sceneId, { imageStatus: 'error', imageError: e.message })
    } finally {
      setGeneratingIds(prev => {
        const next = new Set(prev)
        next.delete(sceneId)
        return next
      })
    }
  }, [apiKey, projectData, updateScene])

  const generateAll = async (mode = 'full', scope = 'pending') => {
    if (!apiKey || isQueueRunning) return
    shouldStopRef.current = false
    setIsQueueRunning(true)

    const pending = (scope === 'all'
      ? scenes
      : scenes.filter(s => !s.generatedImage))
      .filter((scene, index) => buildSceneDiagnosticPackage(scene, {
        previousAuthoritativeScene: index > 0 ? scenes[index - 1] : null,
      }).renderSafe)

    if (pending.length === 0) {
      setExportMsg(UI_STRINGS.generateBlockedHelp)
      setIsQueueRunning(false)
      return
    }
    const CONCURRENCY = 3

    for (let i = 0; i < pending.length; i += CONCURRENCY) {
      if (shouldStopRef.current) break
      const batch = pending.slice(i, i + CONCURRENCY)
      await Promise.all(batch.map(s => generateOne(s.id, mode)))
    }
    setIsQueueRunning(false)
  }

  const stopQueue = () => { shouldStopRef.current = true; setIsQueueRunning(false) }

  // Scene deletion.
  const deleteScene = useCallback((sceneId) => {
    onChange(prev => ({
      ...prev,
      scenes: prev.scenes.filter(s => s.id !== sceneId),
    }))
  }, [onChange])

  // Split one scene into two text segments and demote both halves back to Step4 suggestion state.
  const splitScene = useCallback((sceneId, firstText, secondText) => {
    onChange(prev => {
      const idx = prev.scenes.findIndex(s => s.id === sceneId)
      if (idx === -1) return prev
      const orig = prev.scenes[idx]
      const updatedOrig = markSceneDirtyFields(orig, DERIVED_SCENE_FIELDS, {
        text: firstText,
        textModified: !!orig.generatedImage,
        promptUserEdited: false,
        prompt: undefined,
      }, {
        authorityStatus: 'suggestion',
        boundarySource: 'manual_split',
        resetReviewRequired: true,
      })
      const newScene = markSceneDirtyFields({
        id: `scene_${Date.now()}`,
        text: secondText,
        summary: orig.summary || '',
        characters: [...(orig.characters || [])],
        characterSelectionLocked: !!orig.characterSelectionLocked,
        setting: orig.setting || '',
        weatherCondition: orig.weatherCondition || '',
        spatialGroupId: orig.spatialGroupId || '',
        spatialRole: orig.spatialRole || '',
        spatialContinuity: orig.spatialContinuity || '',
        focusCharacters: [...(orig.focusCharacters || [])],
        supportingCharacters: [...(orig.supportingCharacters || [])],
        offscreenCharacters: [...(orig.offscreenCharacters || [])],
        backgroundPresence: orig.backgroundPresence || '',
        wardrobeContinuity: orig.wardrobeContinuity || '',
        shotRefinement: orig.shotRefinement || '',
        timeOfDay: orig.timeOfDay || '',
        visualPromptSeed: orig.visualPromptSeed || '',
        backgroundId: orig.backgroundId,
        props_in_scene: [...(orig.props_in_scene || [])],
        variant_assignments: { ...(orig.variant_assignments || {}) },
        scenePropOverrides: { ...(orig.scenePropOverrides || {}) },
        physical_interactions: Array.isArray(orig.physical_interactions) ? [...orig.physical_interactions] : [],
        relation_anchors: Array.isArray(orig.relation_anchors) ? [...orig.relation_anchors] : [],
        containment_anchors: Array.isArray(orig.containment_anchors) ? [...orig.containment_anchors] : [],
        continuityMode: orig.continuityMode || '',
        sceneGroupId: orig.sceneGroupId || '',
        camera_directive: orig.camera_directive ? { ...orig.camera_directive } : null,
        imageStatus: 'idle',
        imageError: null,
        generatedImage: null,
        prompt: undefined,
        promptUserEdited: false,
        characterPromptNeedsRefresh: false,
        textModified: !!orig.generatedImage,
      }, DERIVED_SCENE_FIELDS, {}, {
        authorityStatus: 'suggestion',
        boundarySource: 'manual_split',
        resetReviewRequired: true,
      })
      const next = [...prev.scenes]
      next.splice(idx, 1, updatedOrig, newScene)
      return { ...prev, scenes: next }
    })
  }, [onChange])

  // Export generated images as a ZIP archive.
  const exportZip = async () => {
    const generated = scenes.filter(s => s.generatedImage)
    if (!generated.length) { setExportMsg(UI_STRINGS.noGeneratedImages); return }
    setExportMsg(UI_STRINGS.preparingZip)
    const zip = new JSZip()
    generated.forEach((s, i) => {
      const base64 = s.generatedImage.split(',')[1]
      zip.file(`scene_${String(i + 1).padStart(2, '0')}.png`, base64, { base64: true })
    })
    const blob = await zip.generateAsync({ type: 'blob' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `storyboard_${Date.now()}.zip`
    a.click()
    setExportMsg(null)
    setShowExport(false)
  }

  // Progress summary for the current scene set.
  const total = scenes.length
  const progress = total > 0 ? (generatedCount / total) * 100 : 0

  return (
    <div className="max-w-4xl mx-auto px-4 pb-12">
      <div className="sticky top-[105px] z-30 mb-6 bg-gray-950/90 backdrop-blur-sm border border-gray-800 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            {isQueueRunning ? (
              <button onClick={stopQueue}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-red-900/30 border border-red-700/50 text-red-400 hover:bg-red-900/50 transition-colors">
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                {UI_STRINGS.stopQueue}
              </button>
            ) : (
              <button onClick={() => generateAll('full', generatedCount > 0 ? 'all' : 'pending')} disabled={!apiKey || total === 0 || renderableSceneCount === 0}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-brand-600 hover:bg-brand-500 text-white shadow-md shadow-brand-600/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" /></svg>
                {generatedCount > 0 ? 'Generate all images again' : 'Generate all images'}
              </button>
            )}
            <button onClick={exportZip} disabled={generatedCount === 0 || isQueueRunning}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-gray-800 border border-gray-700 text-gray-300 hover:border-gray-600 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" /></svg>
              {UI_STRINGS.exportZip}
            </button>
          </div>
          {total > 0 && (
            <div className="flex items-center gap-2 flex-1 min-w-[160px]">
              <span className="text-xs text-gray-500 whitespace-nowrap">
                {generatedCount}/{total} {isQueueRunning ? 'Generating...' : 'Ready'}
              </span>
              <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                <div className="h-full bg-brand-500 rounded-full transition-all duration-500"
                  style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          <div className="ml-auto flex items-center gap-2">
            <div className="relative">
              <button onClick={() => setShowExport(s => !s)}
                className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:border-gray-600 hover:text-gray-200 transition-colors">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" /></svg>
                {UI_STRINGS.exportOptions}
                <svg className={`w-3 h-3 transition-transform ${showExport ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
              </button>
              {showExport && (
                <div className="absolute right-0 top-full mt-1 w-44 bg-gray-900 border border-gray-700 rounded-xl shadow-xl overflow-hidden z-50">
                  <button onClick={() => setExportMsg(UI_STRINGS.pptUnavailable)}
                    className="w-full text-left px-4 py-2.5 text-xs text-gray-500 hover:bg-gray-800 flex items-center gap-2">
                    <span>Export</span> PPT <span className="ml-auto text-gray-700">Slides</span>
                  </button>
                  <button onClick={() => setExportMsg(UI_STRINGS.pdfUnavailable)}
                    className="w-full text-left px-4 py-2.5 text-xs text-gray-500 hover:bg-gray-800 flex items-center gap-2">
                    <span>Export</span> PDF <span className="ml-auto text-gray-700">Document</span>
                  </button>
                </div>
              )}
            </div>
            <button onClick={() => onSaveProject?.()}
              className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:border-gray-600 hover:text-gray-200 transition-colors">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" /></svg>
              {UI_STRINGS.saveProject}
            </button>
            <button onClick={() => onRequestLoadProject?.()}
              className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:border-gray-600 hover:text-gray-200 transition-colors">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5L7.5 3m0 0L12 7.5M7.5 3v13.5m13.5 0L16.5 21m0 0L12 16.5m4.5 4.5V7.5" /></svg>
              {UI_STRINGS.loadProject}
            </button>
          </div>
        </div>
        {exportMsg && (
          <div className="mt-3 p-2.5 bg-gray-800 border border-gray-700 rounded-xl text-xs text-gray-400 flex items-center justify-between">
            <span>{exportMsg}</span>
            <button onClick={() => setExportMsg(null)} className="text-gray-600 hover:text-gray-400 ml-3">Close</button>
          </div>
        )}

        {!apiKey && (
          <div className="mt-3 p-2.5 bg-amber-900/20 border border-amber-700/40 rounded-xl text-xs text-amber-400">
            {UI_STRINGS.missingApiKey}
          </div>
        )}
      </div>
      {blockedSceneCount > 0 && (
        <div className="mb-4 p-3 rounded-xl border border-red-700/30 bg-red-900/20 text-xs text-red-200">
          {UI_STRINGS.blockedQueueHelp}
        </div>
      )}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white mb-1">Studio</h1>
        <p className="text-gray-500 text-sm">
          {total} scenes / {generatedCount} generated
          {generatedCount < total && ` (${total - generatedCount} remaining)`}
          {blockedSceneCount > 0 && ` / ${blockedSceneCount} blocked`}
        </p>
      </div>
      {projectUserFacingInfo.length > 0 && (
        <div className="mb-4 p-3 rounded-xl border border-sky-700/30 bg-sky-900/20 text-xs text-sky-100/90">
          <div className="font-semibold text-sky-300 mb-2">자동 처리 안내</div>
          <ul className="space-y-2">
            {projectUserFacingInfo.map((item) => (
              <li key={item.id}>
                <div className="font-medium">{item.label}</div>
                {item.detail && (
                  <div className="text-[11px] text-sky-300/80">{item.detail}</div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {(internalGroupedWarnings.length > 0 || variantAudits.length > 0) && (
        <details className="mb-4 p-3 rounded-xl border border-gray-800 bg-gray-950/70 text-xs text-gray-200">
          <summary className="cursor-pointer list-none font-semibold text-gray-300">고급 진단 보기</summary>
          <div className="mt-3 space-y-4">
            {internalGroupedWarnings.length > 0 && (
              <div>
                <div className="font-semibold text-amber-300 mb-2">Grouped diagnostics</div>
                <ul className="space-y-2">
                  {internalGroupedWarnings.map((group) => (
                    <li key={group.code}>
                      <div className="font-medium">{group.groupedMessage}</div>
                      <div className="text-[11px] text-amber-300/80">{group.classification}</div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {variantAudits.length > 0 && (
              <div>
                <div className="font-semibold text-amber-300 mb-2">Variant contract audit</div>
                <ul className="space-y-2">
                  {variantAudits.map((audit) => (
                    audit.variants.map((variant) => (
                      <li key={`${audit.characterId}_${variant.variantId}`}>
                        <div className="font-medium">{audit.characterName} · {variant.variantId || 'variant'}</div>
                        <div>explicit assignment: {variant.explicitAssignment ? 'yes' : 'no'} / activationEvidence: {variant.hasActivationEvidence ? 'yes' : 'no'} / top-level setting-time match: {variant.hasTopLevelAuthorityMatch ? 'yes' : 'no'} / usable continuityMode: {variant.hasUsableContinuityMode ? 'yes' : 'no'}</div>
                      </li>
                    ))
                  ))}
                </ul>
              </div>
            )}
          </div>
        </details>
      )}
      {scenes.length === 0 ? (
        <div className="text-center py-20 border border-dashed border-gray-800 rounded-2xl text-gray-600 text-sm">
          <div className="text-3xl mb-3">No Scenes</div>
          <p>{UI_STRINGS.noScenesHelp}</p>
          <button onClick={onPrev} className="mt-4 text-xs px-4 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300">
            {UI_STRINGS.backToStep4}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {scenes.map((scene, idx) => {
            const diagnosticPackage = diagnosticsBySceneId.get(scene.id) || buildSceneDiagnosticPackage(scene, {
              previousAuthoritativeScene: idx > 0 ? scenes[idx - 1] : null,
            })
            const renderPackage = buildSceneRenderPackage(scene, projectData, {
              previousScene: idx > 0 ? scenes[idx - 1] : null,
              nextScene: idx < scenes.length - 1 ? scenes[idx + 1] : null,
            })

            return (
              <SceneCard
                key={scene.id}
                scene={scene}
                index={idx}
                projectData={projectData}
                renderPackage={renderPackage}
                diagnosticPackage={diagnosticPackage}
                suppressedWarningCodes={suppressedWarningCodes}
                isGenerating={generatingIds.has(scene.id)}
                onGenerate={() => generateOne(scene.id)}
                onUpdate={(updates) => updateScene(scene.id, updates)}
                onDelete={() => deleteScene(scene.id)}
                onGenerateHD={() => generateOne(scene.id, 'hd')}
                apiKey={apiKey}
                onManageChars={() => setShowCharModal(true)}
                onSplit={(first, second) => splitScene(scene.id, first, second)}
              />
            )
          })}
        </div>
      )}
      <div className="mt-8">
        <button onClick={onPrev}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium text-gray-400 bg-gray-800 border border-gray-700 hover:border-gray-600 hover:text-gray-300 transition-all">
          {UI_STRINGS.backToStep4}
        </button>
      </div>
      {showExport && (
        <div className="fixed inset-0 z-40" onClick={() => setShowExport(false)} />
      )}
      {showCharModal && (
        <CharacterManageModal
          data={data}
          onChange={onChange}
          apiKey={apiKey}
          onClose={() => setShowCharModal(false)}
        />
      )}
    </div>
  )
}
