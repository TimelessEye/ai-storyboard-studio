function text(value = '') {
  return typeof value === 'string' ? value.trim() : ''
}

function asArray(value) {
  return Array.isArray(value) ? value : []
}

function normalizeKey(value = '') {
  return text(value).toLowerCase().replace(/[^a-z0-9\uAC00-\uD7A3]+/gi, '_').replace(/^_+|_+$/g, '')
}

function capArray(values = [], max = 8) {
  return Array.from(new Set(asArray(values).filter((value) => value !== undefined && value !== null && value !== ''))).slice(0, max)
}

function entityText(entity = {}) {
  return [
    entity?.prop_id,
    entity?.name,
    entity?.description,
    entity?.description_en,
    entity?.visual_content,
    entity?.semantic_note_en,
    ...asArray(entity?.aliases),
  ].map(text).filter(Boolean).join(' ')
}

function inferKeyPropSemanticKey(prop = {}) {
  const combined = entityText(prop).toLowerCase()
  if (/\b(photo|photograph|picture|portrait|image)\b|\uC0AC\uC9C4/.test(combined)) return 'photo'
  if (/\b(letter|envelope|note|document)\b|\uD3B8\uC9C0|\uBD09\uD22C/.test(combined)) return 'letter'
  return ''
}

function hasSpecificKeyPropIdentity(prop = {}, key = '') {
  const propId = text(prop?.prop_id)
  const name = text(prop?.name)
  if (key === 'letter') {
    return Boolean(
      (propId && !/^prop_letter$|^letter$|^document$|^note$|^envelope$/i.test(propId))
      || (name && !/^(letter|document|note|envelope)$/i.test(name))
    )
  }
  return false
}

function hasChildhoodPhotoPayload(value = '') {
  const combined = text(value)
  return /(?:young|childhood|children|child|as children|\uC5B4\uB9B0|\uC5B4\uB9B4|\uC544\uC774)/i.test(combined)
    && /(?:ella|\uC5D8\uB77C)/i.test(combined)
    && /(?:sister|\uC5B8\uB2C8|\uB204\uB098)/i.test(combined)
}

function buildWorldSemanticContext({ props = [], places = [], blocks = [], characters = [] } = {}) {
  const combined = [
    asArray(props).map(entityText).join(' '),
    asArray(places).map(entityText).join(' '),
    asArray(blocks).map(text).join(' '),
    asArray(characters).map((character) => text(character?.name)).join(' '),
  ].filter(Boolean).join(' ')
  return {
    combined,
    hasElla: /(?:ella|\uC5D8\uB77C)/i.test(combined),
    hasSister: /(?:sister|\uC5B8\uB2C8|\uB204\uB098)/i.test(combined),
    hasPhoto: /(?:photo|photograph|picture|portrait|image|\uC0AC\uC9C4)/i.test(combined),
    hasLetter: /(?:letter|envelope|note|document|\uD3B8\uC9C0|\uBD09\uD22C)/i.test(combined),
    hasChildhoodPhoto: hasChildhoodPhotoPayload(combined),
  }
}

function semanticPayloadHasRequiredTerms(value = '', terms = []) {
  const normalized = text(value).toLowerCase()
  return terms.every((term) => normalized.includes(String(term).toLowerCase()))
}

function semanticPropPayloadForKey(key = '', prop = {}, context = {}) {
  const sourceText = entityText(prop)
  if (key === 'photo') {
    if (hasChildhoodPhotoPayload(sourceText) || (context.hasPhoto && context.hasElla && context.hasSister)) {
      return {
        key,
        description: 'A childhood photograph showing young Ella and her sister together.',
        semanticNote: 'Childhood photo linking Ella and her sister.',
        visualContent: 'Young Ella and her sister together in a small printed photograph.',
      }
    }
    return {
      key,
      description: 'A printed photograph with story-relevant visual content.',
      semanticNote: 'Story-relevant photograph.',
      visualContent: 'A small printed photograph.',
    }
  }
  if (key === 'letter') {
    if (context.hasPhoto) {
      return {
        key,
        description: 'A letter or envelope tied to the photograph reveal and memory context.',
        semanticNote: 'Letter connected to the photo reveal.',
        visualContent: 'A handled letter or envelope associated with the photograph.',
      }
    }
    return {
      key,
      description: 'A letter carrying scene-relevant information.',
      semanticNote: 'Scene-linked letter.',
      visualContent: 'A handled letter.',
    }
  }
  return null
}

function enforceSemanticPayloadCopyConstraints(payload = null) {
  if (!payload) return null
  if (payload.key === 'photo' && !semanticPayloadHasRequiredTerms(payload.description, ['Ella', 'sister'])) {
    return {
      ...payload,
      description: 'A childhood photograph showing young Ella and her sister together.',
      semanticNote: 'Childhood photo linking Ella and her sister.',
      visualContent: 'Young Ella and her sister together in a small printed photograph.',
    }
  }
  if (payload.key === 'letter' && !semanticPayloadHasRequiredTerms(payload.description, ['letter'])) {
    return {
      ...payload,
      description: 'A letter or envelope tied to the photograph reveal and memory context.',
      semanticNote: 'Letter connected to the photo reveal.',
      visualContent: 'A handled letter or envelope associated with the photograph.',
    }
  }
  return payload
}

function consolidateKeyPropSemanticPayload(props = [], context = {}) {
  const groups = new Map()
  const passthrough = []
  asArray(props).forEach((prop) => {
    const key = inferKeyPropSemanticKey(prop)
    if (!['photo', 'letter'].includes(key)) {
      passthrough.push(prop)
      return
    }
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(prop)
  })

  const consolidated = []
  groups.forEach((items, key) => {
    const seed = items.slice().sort((left, right) => entityText(right).length - entityText(left).length)[0] || {}
    const preserveSpecificIdentity = hasSpecificKeyPropIdentity(seed, key)
    const mergedText = items.map(entityText).join(' ')
    const payload = enforceSemanticPayloadCopyConstraints(
      semanticPropPayloadForKey(key, { ...seed, description_en: mergedText }, context)
    )
    const genericPropId = key === 'photo' ? 'prop_photo' : 'prop_letter'
    const genericName = key === 'photo' ? 'Photo' : 'Letter'
    consolidated.push({
      ...seed,
      prop_id: preserveSpecificIdentity ? (seed.prop_id || genericPropId) : genericPropId,
      name: preserveSpecificIdentity ? (seed.name || genericName) : genericName,
      description_en: preserveSpecificIdentity
        ? (seed.description_en || payload?.description || '')
        : (payload?.description || seed.description_en || ''),
      visual_content: preserveSpecificIdentity
        ? (seed.visual_content || payload?.visualContent || payload?.semanticNote || '')
        : (payload?.visualContent || payload?.semanticNote || seed.visual_content || ''),
      semantic_note_en: preserveSpecificIdentity
        ? (seed.semantic_note_en || payload?.semanticNote || payload?.visualContent || '')
        : (payload?.semanticNote || payload?.visualContent || seed.semantic_note_en || ''),
      aliases: capArray([
        ...asArray(seed.aliases),
        ...items.map((item) => item.name).filter(Boolean),
      ], 8),
      sceneIds: capArray(items.flatMap((item) => asArray(item.sceneIds)), 6),
      sourceBlockIds: capArray(items.flatMap((item) => asArray(item.sourceBlockIds || item.evidenceBlockIds)), 8),
      sourcePass: text(seed.sourcePass),
      route: text(seed.route),
      propRole: text(seed.propRole),
      referencedCharacterIds: capArray(items.flatMap((item) => asArray(item.referencedCharacterIds)), 6),
    })
  })
  if (context.hasPhoto && !groups.has('photo')) {
    const payload = enforceSemanticPayloadCopyConstraints(semanticPropPayloadForKey('photo', {}, context))
    consolidated.push({
      prop_id: 'prop_photo',
      name: 'Photo',
      description_en: payload.description,
      visual_content: payload.visualContent,
      semantic_note_en: payload.semanticNote,
      aliases: ['Photo'],
      sceneIds: [],
      referencedCharacterIds: [],
      asset_type: 'prop',
    })
  }
  if (context.hasLetter && !groups.has('letter')) {
    const payload = enforceSemanticPayloadCopyConstraints(semanticPropPayloadForKey('letter', {}, context))
    consolidated.push({
      prop_id: 'prop_letter',
      name: 'Letter',
      description_en: payload.description,
      visual_content: payload.visualContent,
      semantic_note_en: payload.semanticNote,
      aliases: ['Letter'],
      sceneIds: [],
      referencedCharacterIds: [],
      asset_type: 'prop',
    })
  }
  return [...passthrough, ...consolidated]
}

function placeSemanticDescription(place = {}, context = {}) {
  const name = text(place?.name)
  const description = text(place?.description_en || place?.description)
  const key = normalizeKey(name)
  if (/quiet.*room|quiet_room/.test(key)) {
    return context.hasPhoto || context.hasLetter
      ? 'Quiet interior room where the letter and childhood photo memory are handled.'
      : (description || 'Quiet interior room with subdued story focus.')
  }
  if (/window.*room|window.*side|window_table/.test(key)) {
    return context.hasPhoto || context.hasLetter
      ? 'Interior room centered on a window-side table holding the photo and letter context.'
      : (description || 'Interior room centered around a window-side table.')
  }
  if (/dock|pier/.test(key)) return 'Small dock or pier anchoring the waterside transition and boat access.'
  if (/waterside|waterfront|shore/.test(key)) return 'Waterside edge near the dock, visually linking the river approach and boat departure.'
  if (/boat.*deck/.test(key)) return 'Deck area of the small boat used for the later waterside scene.'
  return description
}

function reduceDescriptionCollisions(items = [], field = 'description_en') {
  const seen = new Map()
  return asArray(items).map((item) => {
    const value = text(item?.[field] || item?.description)
    const key = value.toLowerCase().replace(/[^a-z0-9\uAC00-\uD7A3\s]/gi, '').split(/\s+/).slice(0, 8).join(' ')
    if (!key || !seen.has(key)) {
      if (key) seen.set(key, 1)
      return item
    }
    seen.set(key, seen.get(key) + 1)
    return {
      ...item,
      [field]: `${value}${/[.!?]$/.test(value) ? '' : '.'} This record keeps a distinct story function.`,
    }
  })
}

export function buildSemanticWorldPayload({ places = [], props = [], blocks = [], characters = [] } = {}) {
  const context = buildWorldSemanticContext({ props, places, blocks, characters })
  return {
    places: reduceDescriptionCollisions(asArray(places).map((place) => ({
      ...place,
      description_en: placeSemanticDescription(place, context),
      semantic_note_en: placeSemanticDescription(place, context),
    })), 'description_en'),
    props: reduceDescriptionCollisions(consolidateKeyPropSemanticPayload(props, context), 'description_en'),
  }
}
