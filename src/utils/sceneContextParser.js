const BACKGROUND_PRESENCE_ALLOWED = new Set([
  'none',
  'anonymous_sparse',
  'occupied_room',
  'anonymous_group',
  'crowd',
])

const SECTION_LABEL_TOKEN_RE = /^(FOCUS_CHARACTERS|SUPPORTING_CHARACTERS|OFFSCREEN_CHARACTERS|BACKGROUND_PRESENCE)\s*:/i

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function uniqueStrings(values = []) {
  return Array.from(new Set(
    values
      .map((value) => normalizeText(value))
      .filter(Boolean)
  ))
}

function hasField(block, label) {
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^${escapedLabel}:`, 'mi').test(block)
}

function parseField(block, label) {
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = block.match(new RegExp(`^${escapedLabel}:\\s*(.*)$`, 'mi'))
  return match ? match[1].trim() : ''
}

function hasSection(block, sectionName) {
  const escaped = sectionName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`\\[${escaped}\\]`, 'i').test(block)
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

export function sanitizeParserCharacterList(rawValue) {
  return uniqueStrings(
    parsePipeList(rawValue).filter((entry) => !SECTION_LABEL_TOKEN_RE.test(entry))
  )
}

export function sanitizeParserBackgroundPresence(rawValue) {
  const normalized = normalizeText(rawValue)
  if (!normalized) return ''

  const labelMatch = normalized.match(/^BACKGROUND_PRESENCE:\s*(.*)$/i)
  const candidate = normalizeText(labelMatch ? labelMatch[1] : normalized).toLowerCase()
  if (!candidate || SECTION_LABEL_TOKEN_RE.test(candidate)) return ''
  return BACKGROUND_PRESENCE_ALLOWED.has(candidate) ? candidate : ''
}

function buildRawParserDebug(block, rawFields = {}) {
  const pollutedFields = []
  if (parsePipeList(rawFields.focus_characters).some((entry) => SECTION_LABEL_TOKEN_RE.test(entry))) pollutedFields.push('focusCharacters')
  if (parsePipeList(rawFields.supporting_characters).some((entry) => SECTION_LABEL_TOKEN_RE.test(entry))) pollutedFields.push('supportingCharacters')
  if (parsePipeList(rawFields.offscreen_characters).some((entry) => SECTION_LABEL_TOKEN_RE.test(entry))) pollutedFields.push('offscreenCharacters')
  if (SECTION_LABEL_TOKEN_RE.test(normalizeText(rawFields.background_presence))) pollutedFields.push('backgroundPresence')

  const presence = {
    summary: hasSection(block, 'SUMMARY'),
    characters: hasField(block, 'CHARACTERS'),
    setting_name: hasField(block, 'SETTING_NAME'),
    weather_condition: hasField(block, 'WEATHER_CONDITION'),
    spatial_group_id: hasField(block, 'SPATIAL_GROUP_ID'),
    spatial_role: hasField(block, 'SPATIAL_ROLE'),
    spatial_continuity: hasSection(block, 'SPATIAL_CONTINUITY'),
    focus_characters: hasField(block, 'FOCUS_CHARACTERS'),
    supporting_characters: hasField(block, 'SUPPORTING_CHARACTERS'),
    offscreen_characters: hasField(block, 'OFFSCREEN_CHARACTERS'),
    background_presence: hasField(block, 'BACKGROUND_PRESENCE'),
    wardrobe_continuity: hasSection(block, 'WARDROBE_CONTINUITY'),
    shot_refinement: hasSection(block, 'SHOT_REFINEMENT'),
    time_of_day: hasField(block, 'TIME_OF_DAY'),
    visual_prompt_seed: hasSection(block, 'VISUAL_PROMPT_SEED'),
  }

  return {
    sceneContextBlock: normalizeText(block),
    fields: {
      focus_characters: normalizeText(rawFields.focus_characters),
      supporting_characters: normalizeText(rawFields.supporting_characters),
      offscreen_characters: normalizeText(rawFields.offscreen_characters),
      background_presence: normalizeText(rawFields.background_presence),
    },
    presence,
    pollutedFields,
  }
}

function parseSceneContextBlock(block) {
  const rawFields = {
    focus_characters: parseField(block, 'FOCUS_CHARACTERS'),
    supporting_characters: parseField(block, 'SUPPORTING_CHARACTERS'),
    offscreen_characters: parseField(block, 'OFFSCREEN_CHARACTERS'),
    background_presence: parseField(block, 'BACKGROUND_PRESENCE'),
  }

  return {
    id: parseField(block, 'ID'),
    summary: parseSection(block, 'SUMMARY'),
    characters: parsePipeList(parseField(block, 'CHARACTERS')),
    setting_name: parseField(block, 'SETTING_NAME'),
    weather_condition: parseField(block, 'WEATHER_CONDITION'),
    spatial_group_id: parseField(block, 'SPATIAL_GROUP_ID'),
    spatial_role: parseField(block, 'SPATIAL_ROLE'),
    spatial_continuity: parseSection(block, 'SPATIAL_CONTINUITY'),
    focus_characters: sanitizeParserCharacterList(rawFields.focus_characters),
    supporting_characters: sanitizeParserCharacterList(rawFields.supporting_characters),
    offscreen_characters: sanitizeParserCharacterList(rawFields.offscreen_characters),
    background_presence: sanitizeParserBackgroundPresence(rawFields.background_presence),
    wardrobe_continuity: parseSection(block, 'WARDROBE_CONTINUITY'),
    shot_refinement: parseSection(block, 'SHOT_REFINEMENT'),
    time_of_day: parseField(block, 'TIME_OF_DAY'),
    visual_prompt_seed: parseSection(block, 'VISUAL_PROMPT_SEED'),
    debug_raw_parser_fields: buildRawParserDebug(block, rawFields),
  }
}

export function canonicalizeParsedSceneContextEntry(entry = {}) {
  const debugPresence = (entry.debug_raw_parser_fields && typeof entry.debug_raw_parser_fields === 'object' && entry.debug_raw_parser_fields.presence)
    ? entry.debug_raw_parser_fields.presence
    : {
        summary: Object.prototype.hasOwnProperty.call(entry, 'summary'),
        characters: Object.prototype.hasOwnProperty.call(entry, 'characters'),
        setting_name: Object.prototype.hasOwnProperty.call(entry, 'setting_name'),
        weather_condition: Object.prototype.hasOwnProperty.call(entry, 'weather_condition'),
        spatial_group_id: Object.prototype.hasOwnProperty.call(entry, 'spatial_group_id'),
        spatial_role: Object.prototype.hasOwnProperty.call(entry, 'spatial_role'),
        spatial_continuity: Object.prototype.hasOwnProperty.call(entry, 'spatial_continuity'),
        focus_characters: Object.prototype.hasOwnProperty.call(entry, 'focus_characters'),
        supporting_characters: Object.prototype.hasOwnProperty.call(entry, 'supporting_characters'),
        offscreen_characters: Object.prototype.hasOwnProperty.call(entry, 'offscreen_characters'),
        background_presence: Object.prototype.hasOwnProperty.call(entry, 'background_presence'),
        wardrobe_continuity: Object.prototype.hasOwnProperty.call(entry, 'wardrobe_continuity'),
        shot_refinement: Object.prototype.hasOwnProperty.call(entry, 'shot_refinement'),
        time_of_day: Object.prototype.hasOwnProperty.call(entry, 'time_of_day'),
        visual_prompt_seed: Object.prototype.hasOwnProperty.call(entry, 'visual_prompt_seed'),
      }

  const rawFields = {
    focus_characters: Array.isArray(entry.focus_characters)
      ? entry.focus_characters.join(' | ')
      : normalizeText(entry.focus_characters),
    supporting_characters: Array.isArray(entry.supporting_characters)
      ? entry.supporting_characters.join(' | ')
      : normalizeText(entry.supporting_characters),
    offscreen_characters: Array.isArray(entry.offscreen_characters)
      ? entry.offscreen_characters.join(' | ')
      : normalizeText(entry.offscreen_characters),
    background_presence: normalizeText(entry.background_presence),
  }

  return {
    ...entry,
    focus_characters: Array.isArray(entry.focus_characters)
      ? sanitizeParserCharacterList(entry.focus_characters.join(' | '))
      : sanitizeParserCharacterList(entry.focus_characters),
    supporting_characters: Array.isArray(entry.supporting_characters)
      ? sanitizeParserCharacterList(entry.supporting_characters.join(' | '))
      : sanitizeParserCharacterList(entry.supporting_characters),
    offscreen_characters: Array.isArray(entry.offscreen_characters)
      ? sanitizeParserCharacterList(entry.offscreen_characters.join(' | '))
      : sanitizeParserCharacterList(entry.offscreen_characters),
    background_presence: sanitizeParserBackgroundPresence(entry.background_presence),
    debug_raw_parser_fields: {
      ...(entry.debug_raw_parser_fields || buildRawParserDebug('', rawFields)),
      presence: debugPresence,
    },
  }
}

export function canonicalizeSceneContextPayload(payload = {}) {
  return {
    ...payload,
    scenes: (Array.isArray(payload?.scenes) ? payload.scenes : []).map((entry) => canonicalizeParsedSceneContextEntry(entry)),
  }
}

export function parseSceneContextBlocks(raw) {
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

  if (inferredBlocks.length === 0 && spatialBlocks.length === 0 && sceneBlocks.length === 0) {
    return null
  }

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
    scenes: sceneBlocks.map(parseSceneContextBlock).filter((entry) => entry.id),
  }
}
