import assert from 'node:assert/strict'
import {
  composeBiometricDescriptionFromSlots,
  stabilizeStep3Analysis,
} from '../src/utils/characterSheetStabilizer.js'

const scenes = [
  { id: 'scene_1', start_block_index: 0, end_block_index: 0, characters: ['Ella', 'Sister'] },
  { id: 'scene_2', start_block_index: 1, end_block_index: 1, characters: ['Ella', 'Sister'] },
]

const ellaPrior = {
  name: 'Ella',
  biometric_description_en: 'Her facial construction reads as rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and tiny nose and small mouth treated as minimal marks. Her supporting biometric anchors include young adult and compact head-to-body proportions with a light, delicate build.',
  base_styling_core_en: 'Medium-length hair with a sleeveless midi dress and a soft A-line silhouette.',
}

const sisterPrior = {
  name: 'Sister',
  roleAliases: ['older sister'],
  biometric_description_en: 'Her facial construction reads as longer oval face with a calmer jawline, narrower almond eyes with heavier lids, defined arched brows, and neat short nose with a firmer mouth line. Her supporting biometric anchors include adult and taller, straighter frame.',
  base_styling_core_en: 'Low bun hair with a long navy coat and a straight tailored silhouette.',
}

function findCharacter(result, name) {
  return result.characters.find((character) => character.name === name)
}

{
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: 'Ella',
          roleAliases: ['younger sister'],
          firstAppearanceBlockId: 0,
          ownedIdentityBlockIds: [],
          ambiguousIdentityBlockIds: [],
        },
      ],
    },
    characterDrafts: [
      {
        name: 'Ella',
        biometric_description_en: ellaPrior.biometric_description_en,
        base_styling_core_en: ellaPrior.base_styling_core_en,
      },
    ],
    scenes,
    existingCharacterPriors: [],
  })

  const ella = findCharacter(result, 'Ella')
  assert.ok(ella, 'Ella should be stabilized')
  assert.match(ella.biometric_description_en, /rounded-soft face geometry|wide-set eyes|thin understated brows/i)
  assert.doesNotMatch(ella.sheet_biometric_summary_en || '', /^Unknown:/i)
}

{
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: 'Sister',
          roleAliases: ['older sister'],
          firstAppearanceBlockId: 1,
          ownedIdentityBlockIds: [],
          ambiguousIdentityBlockIds: [],
        },
      ],
    },
    characterDrafts: [
      {
        name: 'Sister',
        biometric_description_en: 'She reads as an adult.',
        base_styling_core_en: 'On the boat deck, standing near the rail and looking down.',
        styling_description_en: 'On the boat deck, standing near the rail and looking down.',
      },
    ],
    scenes,
    existingCharacterPriors: [],
  })

  const sister = findCharacter(result, 'Sister')
  const stylingText = [
    sister.base_styling_core_en,
    sister.styling_description_en,
    sister.sheet_base_styling_en,
    sister.sheet_styling_summary_en,
  ].join(' ')
  assert.doesNotMatch(stylingText, /\b(boat|deck|standing|looking|rail)\b/i)
}

{
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: 'Sister',
          roleAliases: ['older sister'],
          firstAppearanceBlockId: 1,
          ownedIdentityBlockIds: [],
          ambiguousIdentityBlockIds: [],
        },
      ],
    },
    characterDrafts: [
      {
        name: 'Sister',
        biometric_description_en: 'She reads as an adult.',
      },
    ],
    scenes,
    existingCharacterPriors: [sisterPrior],
  })

  const sister = findCharacter(result, 'Sister')
  assert.match(sister.biometric_description_en, /longer oval face|narrower almond eyes|taller, straighter frame/i)
  assert.match(sister.base_styling_core_en, /low bun hair|straight tailored silhouette|navy coat/i)
  assert.doesNotMatch(sister.biometric_description_en, /^She reads as an adult\.?$/i)
}

{
  const sharedTemplate = 'Her facial construction reads as rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and tiny nose and small mouth treated as minimal marks. Her supporting biometric anchors include young adult and compact head-to-body proportions with a light, delicate build.'
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: 'Ella',
          roleAliases: ['sister'],
          firstAppearanceBlockId: 0,
          ownedIdentityBlockIds: [],
          ambiguousIdentityBlockIds: [],
        },
      ],
    },
    characterDrafts: [
      {
        name: 'Ella',
        biometric_description_en: sharedTemplate,
      },
    ],
    scenes,
    existingCharacterPriors: [
      { name: 'Ella', biometric_description_en: sharedTemplate },
      { name: 'Sister', biometric_description_en: sharedTemplate },
    ],
  })

  const ella = findCharacter(result, 'Ella')
  assert.match(ella.biometric_description_en, /rounded-soft face geometry|wide-set eyes|thin understated brows/i)
  assert.doesNotMatch(ella.sheet_biometric_summary_en || '', /^Unknown: face geometry, eye construction, brow shape, nose\/mouth treatment/i)
}

{
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: 'Sister',
          roleAliases: ['older sister'],
          firstAppearanceBlockId: 1,
          ownedIdentityBlockIds: [],
          ambiguousIdentityBlockIds: [],
        },
      ],
    },
    characterDrafts: [
      {
        name: 'Sister',
        roleAliases: ['older sister'],
        biometric_description_en: 'She reads as an adult.',
      },
    ],
    scenes,
    existingCharacterPriors: [],
  })

  const sister = findCharacter(result, 'Sister')
  assert.ok(sister, 'Sister should be stabilized')
  assert.doesNotMatch(sister.biometric_description_en, /^She reads as an adult\.?$/i)
  assert.match(sister.biometric_description_en, /longer oval face|narrower almond eyes|defined arched brows|neat short nose|taller, straighter frame/i)
}

{
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: 'Sister',
          roleAliases: ['older sister'],
          firstAppearanceBlockId: 1,
          ownedIdentityBlockIds: [],
          ambiguousIdentityBlockIds: [],
        },
      ],
    },
    characterDrafts: [
      {
        name: 'Sister',
        roleAliases: ['older sister'],
        biometric_description_en: 'She reads as an adult.',
        base_styling_core_en: 'Shoulder-length dark hair, a simple top, and trousers.',
        styling_description_en: 'Shoulder-length dark hair, a simple top, and trousers.',
      },
    ],
    scenes,
    existingCharacterPriors: [],
  })

  const sister = findCharacter(result, 'Sister')
  const stylingText = [
    sister.base_styling_core_en,
    sister.styling_description_en,
    sister.sheet_base_styling_en,
    sister.sheet_styling_summary_en,
  ].join(' ')
  assert.doesNotMatch(stylingText, /\b(shoulder-length dark hair|simple top|trousers)\b|a woman with [a-z- ]*hair/i)
}

{
  const prose = composeBiometricDescriptionFromSlots({
    faceStructureHintEn: 'oval-to-round face, age-softened,',
    eyeConstructionHintEn: 'large, forward-facing eyes, gently hooded, with sparse lashes,',
    browHintEn: 'thin, understated brows, slightly faded, nose remains small',
    noseMouthHintEn: 'tiny nose, small mouth with age-related thinning, brows stay understated',
    bodyFrameHintEn: 'elderly posture',
    ageBandHintEn: 'elderly adult',
  })
  assert.doesNotMatch(prose, /,,/)
  assert.doesNotMatch(prose, /brows[^.]*brows/i)
  assert.doesNotMatch(prose, /nose[^.]*nose/i)
  assert.match(prose, /thin, understated brows, slightly faded/i)
  assert.match(prose, /tiny nose, small mouth with age-related thinning/i)
}

console.log('step3 regression guards passed')
