import assert from 'node:assert/strict'
import {
  buildCharacterBiometricProjectionState,
  buildCharacterStylingProjectionState,
  composeBiometricDescriptionFromSlots,
  stabilizeStep3Analysis,
} from '../src/utils/characterSheetStabilizer.js'
import {
  decideBiometricAuthority,
  decideStylingAuthority,
  materializeCharacterSheetAuthority,
} from '../src/utils/characterSheetAuthorityV2.js'
import { getCreativeDraftPrimaryReviewCandidate } from '../src/utils/characterSheetCreativeDrafts.js'
import { buildNormalizedVariantSuggestion, hasVariantSuggestionAppearanceDelta } from '../src/utils/variantPolicy.js'
import { buildSemanticWorldPayload } from '../src/utils/worldSemanticPayload.js'
import { buildLocationVisualDraftsFromLocationAnchors } from '../src/utils/step3WorldEvidenceInput.js'
import { buildCharacterSheetSynthesisPrompt, buildCreativeStylingGenerationPrompt, buildSheetPrompt } from '../src/utils/gemini.js'

const scenes = [
  { id: 'scene_1', start_block_index: 0, end_block_index: 0, characters: ['Ella', 'Sister'] },
  { id: 'scene_2', start_block_index: 1, end_block_index: 1, characters: ['Ella', 'Sister'] },
]

const ellaPrior = {
  name: 'Ella',
  biometric_description_en: 'Her facial construction reads as rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and tiny nose and small mouth treated as minimal marks. Her supporting biometric anchors include young adult and compact head-to-body proportions with a light, delicate build.',
  base_styling_core_en: 'Medium-length hair with a sleeveless midi dress and a soft A-line silhouette.',
  characterSheetBiometricProjection: {
    selectedSource: 'trusted_prior',
    selectedValue: 'Her facial construction reads as rounded-soft face geometry with simplified planes, large wide-set eyes with clean outlines and minimal internal detail, thin understated brows, and tiny nose and small mouth treated as minimal marks. Her supporting biometric anchors include young adult and compact head-to-body proportions with a light, delicate build.',
    lifecycle: 'approved',
  },
  characterSheetVariantProjection: {
    selectedSource: 'trusted_prior',
    selectedValue: 'Medium-length hair with a sleeveless midi dress and a soft A-line silhouette.',
    lifecycle: 'approved',
  },
}

const sisterPrior = {
  name: 'Sister',
  roleAliases: ['older sister'],
  biometric_description_en: 'Her facial construction reads as longer oval face with a calmer jawline, narrower almond eyes with heavier lids, defined arched brows, and neat short nose with a firmer mouth line. Her supporting biometric anchors include adult and taller, straighter frame.',
  base_styling_core_en: 'Low bun hair with a long navy coat and a straight tailored silhouette.',
  characterSheetBiometricProjection: {
    selectedSource: 'trusted_prior',
    selectedValue: 'Her facial construction reads as longer oval face with a calmer jawline, narrower almond eyes with heavier lids, defined arched brows, and neat short nose with a firmer mouth line. Her supporting biometric anchors include adult and taller, straighter frame.',
    lifecycle: 'approved',
  },
  characterSheetVariantProjection: {
    selectedSource: 'trusted_prior',
    selectedValue: 'Low bun hair with a long navy coat and a straight tailored silhouette.',
    lifecycle: 'approved',
  },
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
  // V2 contract: draft/scaffold-derived biometric text is review/display
  // material, not approved legacy output.
  assert.equal(ella.biometric_description_en, '')
  assert.equal(ella.sheet_biometric_summary_en || '', '')
  assert.match(
    ella.characterSheetAuthorityV2?.diagnostics?.reviewDisplay?.biometric || '',
    /rounded-soft face geometry|wide-set eyes|thin understated brows/i
  )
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
  assert.match(
    sister.base_styling_core_en || sister.characterSheetAuthorityV2?.diagnostics?.candidateDisplay?.styling || '',
    /low bun hair|straight tailored silhouette|navy coat/i
  )
  assert.doesNotMatch(sister.biometric_description_en, /^She reads as an adult\.?$/i)
  assert.equal(sister.characterSheetPrincipleState?.detailTier, 'A')
  assert.equal(sister.characterSheetPrincipleState?.mvcsState?.meetsFloor, true)
  assert.equal(sister.characterSheetPrincipleState?.lockProfile?.paletteFamily, 'blue_family')
  assert.ok(sister.characterSheetPrincipleState?.lockProfile?.coreFeatureRatios?.featureOverlapSlots)
  assert.match(sister.characterSheetPrincipleState?.restExpressionBaseline || '', /resting affect/i)
  assert.equal(sister.characterSheetPrincipleState?.referenceInfluencePolicy?.mode, 'strong_constraint_not_copy_source')
  assert.doesNotMatch(sister.sheet_biometric_summary_en || '', /^Unknown:/i)
  assert.doesNotMatch(sister.sheet_styling_summary_en || '', /^Unknown:/i)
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
  // Shared prior templates are review candidates, not source-backed authority.
  // V2 must preserve the text for review without materializing legacy biometric prose.
  assert.equal(ella.biometric_description_en, '')
  assert.equal(ella.sheet_biometric_summary_en || '', '')
  assert.match(
    ella.characterSheetAuthorityV2?.diagnostics?.reviewDisplay?.biometric || '',
    /rounded-soft face geometry|wide-set eyes|thin understated brows/i
  )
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
  const materialized = materializeCharacterSheetAuthority(sister, { detailTier: 'A' })
  assert.notEqual(materialized.biometricDecision.lifecycle, 'approved')
  assert.equal(materialized.biometricDecision.selectedValue, '')
  assert.equal(materialized.display.biometric, '')
  assert.doesNotMatch(sister.biometric_description_en, /older sister|elder sister|\uC5B8\uB2C8|\uB204\uB098/i)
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
  assert.doesNotMatch(stylingText, /\bsimple,\s*knee-length dress\b|\bknee-length dress with a relaxed silhouette\b/i)
  assert.doesNotMatch(stylingText, /Unknown:\s*stable hair anchor|current-script support remains limited for stable hair anchor/i)
  assert.ok(sister.characterSheetPrincipleState?.factLayer)
  assert.ok(sister.characterSheetPrincipleState?.designLayer)
  assert.ok(sister.characterSheetPrincipleState?.lockProfile)
  assert.ok(sister.characterSheetPrincipleState?.flexProfile)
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
  assert.doesNotMatch(prose, /,\./)
  assert.doesNotMatch(prose, /brows[^.]*brows/i)
  assert.doesNotMatch(prose, /nose[^.]*nose/i)
  assert.match(prose, /thin, understated brows, slightly faded/i)
  assert.match(prose, /tiny nose, small mouth with age-related thinning/i)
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
        biometric_description_en: 'Her supporting biometric anchors include adult and adult proportions with adult facial balance.',
      },
    ],
    scenes,
    existingCharacterPriors: [],
  })

  const ella = findCharacter(result, 'Ella')
  assert.equal(ella.characterSheetPrincipleState?.residualIssues?.proseCompositionCarryOver, false)
  assert.doesNotMatch(ella.sheet_biometric_description_en || '', /\badult(?:\s+and|\s*,)?\s+adult\b/i)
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
        roleAliases: ['younger sister'],
        biometric_description_en: 'Her facial construction reads as face that looks like she just woken from sleep.',
      },
    ],
    scenes,
    existingCharacterPriors: [],
  })

  const ella = findCharacter(result, 'Ella')
  const headline = [
    ella.biometric_description_en,
    ella.sheet_biometric_description_en,
    ella.sheet_biometric_summary_en,
  ].join(' ')
  assert.doesNotMatch(headline, /\b(face that looks like she|just\s+wok(?:e|en)(?:\s+up|\s+from\s+sleep)?|woken\s+(?:up|from\s+sleep)|sleepy|tired)\b/i)
  assert.equal(ella.biometric_description_en, '')
  assert.equal(ella.sheet_biometric_description_en, '')
  // V2 contract: Unknown placeholder is preserved in diagnostics/review channels,
  // not persisted into legacy prose fields unless lifecycle is approved.
  assert.equal(ella.sheet_biometric_summary_en, '')
  const materialized = materializeCharacterSheetAuthority(ella, { detailTier: 'A' })
  assert.notEqual(materialized.biometricDecision.lifecycle, 'approved')
  assert.ok(['unknown', 'unresolved', 'candidate'].includes(materialized.diagnostics?.valueState?.biometric || ''))
  assert.equal(materialized.approvedPrompt?.biometric || '', '')
  assert.equal(materialized.legacyFields?.sheet_biometric_summary_en || '', '')
  assert.equal(ella.characterSheetPrincipleState?.detailTier, 'A')
  assert.ok(ella.characterSheetPrincipleState?.mvcsState?.required)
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
        base_styling_core_en: 'Shoulder-length dark hair, a simple top, and trousers.',
      },
    ],
    scenes,
    existingCharacterPriors: [sisterPrior],
  })

  const sister = findCharacter(result, 'Sister')
  const prompt = buildSheetPrompt(sister, ['neutral'], 'custom', 'painterly style', ['navy', 'cream'])
  assert.match(prompt, /\[CHARACTER SHEET PRINCIPLES\]/)
  assert.match(prompt, /style constraint, never as a face-copy source/i)
  assert.match(prompt, /Lock palette family: blue_family/i)
}

{
  const customStyleDescription = 'CHARACTER_SHAPE_LANGUAGE: dry ink outlines, rounded poster shapes, flat gouache finish'
  const synthesisPrompt = buildCharacterSheetSynthesisPrompt(
    'Supporting Traveler',
    'A supporting traveler waits beside the platform.',
    '',
    customStyleDescription
  )
  assert.match(synthesisPrompt, /Custom reference role guard \(pass_2_synthesis\)/)
  assert.match(synthesisPrompt, /style_reference only/i)
  assert.match(synthesisPrompt, /linework, rendering method, shape language, stylization rules/i)
  assert.match(synthesisPrompt, /Do NOT copy the reference person face, body, hairstyle, clothing, age, or exact proportions/i)
  assert.match(synthesisPrompt, /Do NOT make unrelated\/supporting characters inherit the custom reference person identity/i)
  assert.match(synthesisPrompt, /Main or close-family identity inheritance is not automatic/i)
  assert.doesNotMatch(synthesisPrompt, /Use this as inspiration for face design, proportions/i)

  const creativePrompt = buildCreativeStylingGenerationPrompt({
    character: {
      id: 'char_support',
      name: 'Supporting Traveler',
      tier: 'B',
      knownSlots: {},
      unknownStylingSlots: ['hair_axis', 'garment_silhouette_axis', 'palette_family'],
    },
    designBrief: { styleFamily: 'custom reference style' },
    castContrastBrief: { mode: 'generic_diversity_if_unknown', avoidOverlapsWith: [] },
  })
  assert.match(creativePrompt, /style_reference only/i)
  assert.match(creativePrompt, /linework, shape language, rendering method, stylization rules/i)
  assert.match(creativePrompt, /Do not use a custom reference person as identity_reference/i)
  assert.match(creativePrompt, /unrelated\/supporting characters/i)
}

{
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: '\uC5B8\uB2C8',
          firstAppearanceBlockId: 1,
          ownedIdentityBlockIds: [],
          ambiguousIdentityBlockIds: [],
        },
      ],
    },
    characterDrafts: [
      {
        name: '\uC5B8\uB2C8',
        biometric_description_en: 'She reads as an adult.',
        base_styling_core_en: 'A woman with medium-length hair',
      },
    ],
    scenes,
    existingCharacterPriors: [],
  })

  const sister = findCharacter(result, '\uC5B8\uB2C8')
  assert.equal(sister.characterSheetPrincipleState?.detailTier, 'A')
  assert.doesNotMatch(sister.base_styling_core_en, /^A woman with medium-length hair\.?$/i)
  if (sister.base_styling_core_en) {
    assert.match(sister.base_styling_core_en, /hair/i)
    assert.match(sister.base_styling_core_en, /dress|silhouette|palette|sleeveless|midi/i)
  } else {
    const materialized = materializeCharacterSheetAuthority(sister, { detailTier: 'A' })
    assert.notEqual(materialized.stylingDecision.lifecycle, 'approved')
    assert.equal(materialized.approvedPrompt?.styling || '', '')
    assert.equal(materialized.legacyFields?.base_styling_core_en || '', '')
  }
  assert.doesNotMatch(sister.base_styling_core_en, /Unknown:/i)
}

{
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: '\uC5B8\uB2C8',
          firstAppearanceBlockId: 1,
          ownedIdentityBlockIds: [],
          ambiguousIdentityBlockIds: [],
        },
      ],
    },
    characterDrafts: [
      {
        name: '\uC5B8\uB2C8',
        biometric_description_en: 'She reads as an adult.',
        base_styling_core_en: 'a stable coat-layered silhouette',
      },
    ],
    scenes,
    existingCharacterPriors: [],
  })

  const sister = findCharacter(result, '\uC5B8\uB2C8')
  // V2 contract: removable/design-floor coat-layer wording stays review-only
  // and must not be serialized into approved legacy styling fields.
  const materialized = materializeCharacterSheetAuthority(sister, { detailTier: 'A' })
  assert.notEqual(materialized.stylingDecision.lifecycle, 'approved')
  assert.equal(materialized.stylingDecision.selectedValue, '')
  assert.equal(materialized.approvedPrompt?.styling || '', '')
  assert.equal(materialized.legacyFields?.base_styling_core_en || '', '')
  assert.match(
    (materialized.diagnostics?.candidateDisplay?.styling || '').toLowerCase(),
    /coat-layered silhouette|coat|silhouette/
  )
}

{
  const biometric = buildCharacterBiometricProjectionState({
    name: 'Ella',
    biometric_description_en: 'Her supporting biometric anchors include child.',
  })
  assert.notEqual(biometric.selectedDisposition, 'accepted')
  assert.equal(biometric.selectedValue, '')
  assert.equal(biometric.biometricAgeOnly, true)
  assert.equal(biometric.biometricLowInfo, true)
}

{
  const stylingHairOnly = buildCharacterStylingProjectionState({
    name: 'Sister',
    base_styling_core_en: 'Hair',
  })
  assert.equal(stylingHairOnly.selectedDisposition !== 'accepted', true)
  assert.equal(stylingHairOnly.selectedValue, '')
  assert.equal(stylingHairOnly.stylingSingleAxisOnly, true)
}

{
  const stylingSingleGarment = buildCharacterStylingProjectionState({
    name: 'Ella',
    base_styling_core_en: 'sleeveless dress',
  })
  assert.equal(stylingSingleGarment.selectedDisposition !== 'accepted', true)
  assert.equal(stylingSingleGarment.selectedValue, '')
  assert.equal(stylingSingleGarment.stylingSingleAxisOnly, true)
}

{
  const stylingAuthorIntentLowInfo = buildCharacterStylingProjectionState({
    name: 'Ella',
    characterSheetVariantProjection: {
      authorIntent: {
        baseAppearanceHeadline: 'sleeveless dress',
      },
    },
    base_styling_core_en: 'sleeveless dress',
  })
  assert.notEqual(stylingAuthorIntentLowInfo.selectedSource, 'author_intent_base_detail')
  assert.equal(stylingAuthorIntentLowInfo.selectedValue, '')
}

{
  const materialized = materializeCharacterSheetAuthority({
    name: 'Lead',
    biometric_description_en: 'Angular face with defined jawline, wide-set almond eyes, and compact body frame.',
    base_styling_core_en: 'Long braided hair, fitted midi dress silhouette, and navy-cream palette.',
    biometricAuthorityCandidateMeta: {
      sourceBacked: true,
      derivedOnly: false,
      fallbackKind: 'none',
      sourcePass: 'pass_2_character_synthesis',
      sourceKind: 'grounded_synthesis',
      acceptedSlotDerived: true,
      projectionDerived: false,
      creativeDerived: false,
      sourceBackedAxes: {
        faceStructureAxis: true,
        featurePlacementAxis: true,
        bodyProportionAxis: true,
      },
    },
    stylingAuthorityCandidateMeta: {
      sourceBacked: true,
      derivedOnly: false,
      fallbackKind: 'none',
      sourcePass: 'pass_2_character_synthesis',
      sourceKind: 'grounded_synthesis',
      acceptedSlotDerived: true,
      projectionDerived: false,
      creativeDerived: false,
      sourceBackedAxes: {
        hairAxis: true,
        garmentOrSilhouetteAxis: true,
        paletteOrInvariantAxis: true,
      },
    },
  }, { detailTier: 'A' })
  assert.equal(materialized.biometricDecision.lifecycle, 'approved')
  assert.equal(materialized.stylingDecision.lifecycle, 'approved')
  assert.equal(materialized.biometricDecision.selectedValue, materialized.display.biometric)
  assert.equal(materialized.display.biometric, materialized.legacyFields.biometric_description_en)
  assert.equal(materialized.stylingDecision.selectedValue, materialized.display.styling)
  assert.equal(materialized.display.styling, materialized.legacyFields.base_styling_core_en)
}

{
  const acceptedLabelWithoutAxes = materializeCharacterSheetAuthority({
    name: 'Spoofed Accepted Slot',
    biometric_description_en: 'Angular face with defined jawline, wide-set almond eyes, and compact body frame.',
    biometricAuthorityCandidateMeta: {
      sourceBacked: true,
      derivedOnly: false,
      fallbackKind: 'none',
      provenanceState: 'source_backed',
      sourcePass: 'pass_2_character_synthesis',
      sourceKind: 'grounded_synthesis',
      acceptedSlotDerived: true,
      projectionDerived: false,
      creativeDerived: false,
    },
  }, { detailTier: 'A' })
  assert.notEqual(acceptedLabelWithoutAxes.biometricDecision.lifecycle, 'approved')
  assert.equal(acceptedLabelWithoutAxes.biometricDecision.selectedValue, '')
  assert.equal(acceptedLabelWithoutAxes.approvedPrompt?.biometric || '', '')
  assert.equal(acceptedLabelWithoutAxes.legacyFields?.biometric_description_en || '', '')
  assert.ok(acceptedLabelWithoutAxes.biometricDecision.unresolvedRequiredFields.includes('source_backed_axes_required'))
}

{
  const sourceBackedLabelWithoutAxes = materializeCharacterSheetAuthority({
    name: 'Spoofed Source Backed',
    base_styling_core_en: 'Long braided hair, fitted midi dress silhouette, and navy-cream palette.',
    stylingAuthorityCandidateMeta: {
      sourceBacked: true,
      derivedOnly: false,
      fallbackKind: 'none',
      provenanceState: 'source_backed',
      sourcePass: 'pass_2_character_synthesis',
      sourceKind: 'grounded_synthesis',
      acceptedSlotDerived: false,
      projectionDerived: false,
      creativeDerived: false,
    },
  }, { detailTier: 'A' })
  assert.notEqual(sourceBackedLabelWithoutAxes.stylingDecision.lifecycle, 'approved')
  assert.equal(sourceBackedLabelWithoutAxes.stylingDecision.selectedValue, '')
  assert.equal(sourceBackedLabelWithoutAxes.approvedPrompt?.styling || '', '')
  assert.equal(sourceBackedLabelWithoutAxes.legacyFields?.base_styling_core_en || '', '')
  assert.ok(sourceBackedLabelWithoutAxes.stylingDecision.unresolvedRequiredFields.includes('source_backed_axes_required'))
}

{
  const pass2rSpoofedAccepted = materializeCharacterSheetAuthority({
    name: 'Spoofed Recovery',
    biometric_description_en: 'Rounded face, almond-shaped eyes with defined lids, and compact body frame.',
    biometricAuthorityCandidateMeta: {
      sourceBacked: true,
      derivedOnly: false,
      fallbackKind: 'none',
      provenanceState: 'source_backed',
      sourcePass: 'pass_2r_biometric_recovery',
      sourceKind: 'grounded_synthesis',
      acceptedSlotDerived: true,
      projectionDerived: false,
      creativeDerived: false,
      sourceBackedAxes: {
        faceStructureAxis: true,
        featurePlacementAxis: true,
        bodyProportionAxis: true,
      },
    },
  }, { detailTier: 'A' })
  assert.notEqual(pass2rSpoofedAccepted.biometricDecision.lifecycle, 'approved')
  assert.equal(pass2rSpoofedAccepted.biometricDecision.selectedValue, '')
  assert.equal(pass2rSpoofedAccepted.approvedPrompt?.biometric || '', '')
  assert.equal(pass2rSpoofedAccepted.legacyFields?.biometric_description_en || '', '')
  assert.ok(pass2rSpoofedAccepted.biometricDecision.unresolvedRequiredFields.includes('pass_2r_recovery_review_only'))
}

{
  const metadataLessFlatFields = materializeCharacterSheetAuthority({
    name: 'Metadata Missing Lead',
    biometric_description_en: 'Angular face with defined jawline, wide-set almond eyes, and compact body frame.',
    base_styling_core_en: 'Long braided hair, fitted midi dress silhouette, and navy-cream palette.',
  }, { detailTier: 'A' })
  assert.notEqual(metadataLessFlatFields.biometricDecision.lifecycle, 'approved')
  assert.notEqual(metadataLessFlatFields.stylingDecision.lifecycle, 'approved')
  assert.equal(metadataLessFlatFields.biometricDecision.selectedValue, '')
  assert.equal(metadataLessFlatFields.stylingDecision.selectedValue, '')
  assert.equal(metadataLessFlatFields.approvedPrompt?.biometric || '', '')
  assert.equal(metadataLessFlatFields.approvedPrompt?.styling || '', '')
  assert.equal(metadataLessFlatFields.legacyFields?.biometric_description_en || '', '')
  assert.equal(metadataLessFlatFields.legacyFields?.base_styling_core_en || '', '')
  assert.ok(metadataLessFlatFields.biometricDecision.unresolvedRequiredFields.includes('missing_flat_field_provenance'))
  assert.ok(metadataLessFlatFields.stylingDecision.unresolvedRequiredFields.includes('missing_flat_field_provenance'))
  assert.match(metadataLessFlatFields.diagnostics?.candidateDisplay?.biometric || '', /angular face|wide-set almond eyes/i)
  assert.match(metadataLessFlatFields.diagnostics?.candidateDisplay?.styling || '', /braided hair|navy-cream palette/i)
}

{
  const scaffoldOnly = materializeCharacterSheetAuthority({
    name: 'Sparse Lead',
    biometric_description_en: 'Rounded-soft face geometry with simplified planes, large wide-set eyes, tiny nose, small mouth, and compact head-to-body proportions.',
    biometricAuthorityCandidateMeta: {
      sourceBacked: false,
      derivedOnly: true,
      fallbackKind: 'scaffold',
      sourceBackedAxes: {
        faceStructureAxis: false,
        featurePlacementAxis: false,
        bodyProportionAxis: false,
      },
    },
  }, { detailTier: 'A' })
  assert.notEqual(scaffoldOnly.biometricDecision.lifecycle, 'approved')
  assert.equal(scaffoldOnly.biometricDecision.selectedValue, '')
  assert.equal(scaffoldOnly.approvedPrompt?.biometric || '', '')
  assert.equal(scaffoldOnly.legacyFields?.biometric_description_en || '', '')
  assert.ok(scaffoldOnly.biometricDecision.unresolvedRequiredFields.includes('source_backed_evidence_required'))
}

{
  const conservativeFloor = materializeCharacterSheetAuthority({
    name: 'Sparse Stylistic Lead',
    base_styling_core_en: 'Long hair falling as a cohesive mass, a stable coat-layered silhouette, a dark neutral palette.',
    stylingAuthorityCandidateMeta: {
      sourceBacked: false,
      derivedOnly: true,
      fallbackKind: 'conservative_floor',
      sourceBackedAxes: {
        hairAxis: false,
        garmentOrSilhouetteAxis: true,
        paletteOrInvariantAxis: false,
      },
    },
  }, { detailTier: 'A' })
  assert.notEqual(conservativeFloor.stylingDecision.lifecycle, 'approved')
  assert.equal(conservativeFloor.stylingDecision.selectedValue, '')
  assert.equal(conservativeFloor.approvedPrompt?.styling || '', '')
  assert.equal(conservativeFloor.legacyFields?.base_styling_core_en || '', '')
  assert.ok(conservativeFloor.stylingDecision.unresolvedRequiredFields.includes('source_backed_evidence_required'))
}

{
  const oneBackedAxisWithFallbackComposition = materializeCharacterSheetAuthority({
    name: 'Partial Styling Lead',
    base_styling_core_en: 'Long hair falling as a cohesive mass, a stable coat-layered silhouette, a dark neutral palette.',
    stylingAuthorityCandidateMeta: {
      sourceBacked: true,
      derivedOnly: false,
      fallbackKind: 'none',
      sourceBackedAxes: {
        hairAxis: false,
        garmentOrSilhouetteAxis: true,
        paletteOrInvariantAxis: false,
      },
    },
  }, { detailTier: 'A' })
  assert.notEqual(oneBackedAxisWithFallbackComposition.stylingDecision.lifecycle, 'approved')
  assert.equal(oneBackedAxisWithFallbackComposition.stylingDecision.selectedValue, '')
  assert.ok(oneBackedAxisWithFallbackComposition.stylingDecision.unresolvedRequiredFields.includes('source_backed_hair_axis'))
  assert.ok(oneBackedAxisWithFallbackComposition.stylingDecision.unresolvedRequiredFields.includes('source_backed_palette_or_invariant_axis'))
}

{
  const sourceBackedSufficientAxes = materializeCharacterSheetAuthority({
    name: 'Grounded Lead',
    base_styling_core_en: 'Long braided hair, fitted midi dress silhouette, and navy-cream palette.',
    stylingAuthorityCandidateMeta: {
      sourceBacked: true,
      derivedOnly: false,
      fallbackKind: 'none',
      sourceBackedAxes: {
        hairAxis: true,
        garmentOrSilhouetteAxis: true,
        paletteOrInvariantAxis: true,
      },
    },
  }, { detailTier: 'A' })
  assert.equal(sourceBackedSufficientAxes.stylingDecision.lifecycle, 'approved')
  assert.match(sourceBackedSufficientAxes.stylingDecision.selectedValue, /braided hair|navy-cream palette/i)
}

{
  const projected = decideBiometricAuthority({
    name: 'Ella',
    biometric_description_en: '',
    characterSheetBiometricProjection: {
      selectedSource: 'projected',
      selectedValue: 'Angular face with defined jawline, wide-set almond eyes, and compact frame.',
      userFacingDetailView: 'Angular face with defined jawline, wide-set almond eyes, and compact frame.',
      lifecycle: 'approved',
    },
  }, { detailTier: 'A' })
  assert.notEqual(projected.lifecycle, 'approved')
  assert.equal(projected.selectedValue, '')
}

{
  const trustedPriorApproved = decideBiometricAuthority({
    name: 'Lead',
    biometric_description_en: '',
    characterSheetBiometricProjection: {
      selectedSource: 'trusted_prior',
      selectedValue: 'Angular face with defined jawline, wide-set almond eyes, and compact frame.',
      userFacingDetailView: 'Angular face with defined jawline, wide-set almond eyes, and compact frame.',
      lifecycle: 'approved',
    },
  }, { detailTier: 'A', keyCharacter: true })
  assert.equal(trustedPriorApproved.selectedSource, 'trusted_prior')
  assert.equal(trustedPriorApproved.lifecycle, 'approved')
  assert.match(trustedPriorApproved.selectedValue, /angular face|wide-set almond eyes/i)
}

{
  const trustedPriorHybridLegacy = decideBiometricAuthority({
    name: 'Lead',
    biometric_description_en: '',
    characterSheetBiometricProjection: {
      selectedSource: 'trusted_prior',
      selectedValue: 'Angular face with defined jawline, wide-set almond eyes, and compact frame.',
      userFacingDetailView: 'Angular face with defined jawline, wide-set almond eyes, and compact frame.',
    },
  }, { detailTier: 'A', keyCharacter: true })
  assert.notEqual(trustedPriorHybridLegacy.lifecycle, 'approved')
  assert.equal(trustedPriorHybridLegacy.selectedValue, '')
}

{
  const relationLeak = decideBiometricAuthority({
    name: 'Sister',
    biometric_description_en: 'Older sister with an adult face and compact frame.',
  }, { detailTier: 'A' })
  assert.notEqual(relationLeak.lifecycle, 'approved')
  assert.equal(relationLeak.roleTextInBiometric, true)
  assert.equal(relationLeak.selectedValue, '')
}

{
  const weakStyling = decideStylingAuthority({
    name: 'Ella',
    base_styling_core_en: 'sleeveless dress',
  }, { detailTier: 'A' })
  assert.notEqual(weakStyling.lifecycle, 'approved')
  assert.equal(weakStyling.selectedValue, '')
  assert.equal(weakStyling.stylingSingleAxisOnly, true)
}

{
  const projection = buildCharacterBiometricProjectionState({
    name: 'Ella',
    characterSheetBiometricProjection: {
      selectedSource: 'author_intent_biometric_detail',
      selectedValue: 'Her supporting biometric anchors include child.',
      authorIntent: {
        biometricSummary: '',
      },
    },
  })
  assert.notEqual(projection.selectedSource, 'author_intent_biometric_detail')
  assert.equal(projection.sourceLabelMismatch, false)
}

{
  const projection = buildCharacterBiometricProjectionState({
    name: 'Ella',
    characterSheetBiometricProjection: {
      authorIntent: {
        biometricSummary: 'Her supporting biometric anchors include child.',
      },
    },
  })
  assert.notEqual(projection.selectedSource, 'author_intent_biometric_detail')
  assert.equal(projection.selectedValue, '')
}

{
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: '\uC5B8\uB2C8',
          roleAliases: ['older sister'],
          firstAppearanceBlockId: 1,
          ownedIdentityBlockIds: [],
          ambiguousIdentityBlockIds: [],
        },
      ],
    },
    characterDrafts: [
      {
        name: '\uC5B8\uB2C8',
        roleAliases: ['older sister'],
        biometric_description_en: 'She reads as an adult.',
      },
    ],
    scenes,
    existingCharacterPriors: [],
  })
  const sister = findCharacter(result, '\uC5B8\uB2C8')
  assert.doesNotMatch(
    sister?.characterSheetPrincipleState?.userFacing?.preferredBiometricSummary || '',
    /older-sibling adult impression|older sister|\uC5B8\uB2C8|\uB204\uB098/i
  )
}

{
  const semanticWorld = buildSemanticWorldPayload({
    places: [
      { name: 'Quiet Room', description_en: 'A quiet interior room.' },
      { name: 'Window-side Room', description_en: 'An interior room centered around a window-side table.' },
      { name: 'Dock', description_en: 'A small dock or pier at the water.' },
      { name: 'Waterside', description_en: 'The waterside edge near the dock.' },
      { name: 'Boat Deck', description_en: 'The deck area of a small boat.' },
    ],
    props: [
      { prop_id: 'prop_letter', name: 'Letter', description_en: 'A letter that appears in the scene.' },
      { prop_id: 'small_photo', name: 'Small Photo', description_en: 'A small photo found inside the letter, showing Ella and her sister as children.' },
      { prop_id: 'prop_photo', name: 'Photo', description_en: 'A small printed photograph handled in the scene.' },
    ],
    blocks: [
      'Ella opens a letter near the window-side table.',
      'The small photo shows Ella and her sister as children.',
      'Later they move toward the dock and boat deck.',
    ],
    characters: [{ name: 'Ella' }, { name: 'Sister' }],
  })

  const photo = semanticWorld.props.find((prop) => prop.prop_id === 'prop_photo')
  const letter = semanticWorld.props.find((prop) => prop.prop_id === 'prop_letter')
  const quietRoom = semanticWorld.places.find((place) => place.name === 'Quiet Room')
  const windowRoom = semanticWorld.places.find((place) => place.name === 'Window-side Room')
  const boatDeck = semanticWorld.places.find((place) => place.name === 'Boat Deck')
  assert.equal(semanticWorld.props.filter((prop) => /photo/i.test(prop.name)).length, 1)
  assert.match(photo.description_en, /small photo found inside the letter/i)
  assert.doesNotMatch(photo.description_en, /Young Ella and her sister together/i)
  assert.equal(letter.description_en, 'A letter that appears in the scene.')
  assert.equal(quietRoom.description_en, 'A quiet interior room.')
  assert.equal(windowRoom.description_en, 'An interior room centered around a window-side table.')
  assert.equal(boatDeck.description_en, 'The deck area of a small boat.')
}

{
  const semanticWorld = buildSemanticWorldPayload({
    places: [{ name: 'Quiet Place', description_en: 'David waits in a quiet place.', sourceBlockIds: [0] }],
    props: [],
    blocks: ['David waits in a quiet place and later remembers a letter mentioned in the sermon.'],
    characters: [{ name: 'David' }],
  })

  assert.equal(semanticWorld.places[0].description_en, 'David waits in a quiet place.')
  assert.deepEqual(semanticWorld.props, [])
}

{
  const semanticWorld = buildSemanticWorldPayload({
    props: [{
      prop_id: 'sealed_red_envelope_1',
      name: 'Sealed Red Envelope',
      description_en: 'A sealed red envelope handled across the ferry scenes.',
      visual_content: 'Red envelope, sealed, black wax mark.',
      semantic_note_en: 'Envelope transferred from Ivo to Sera.',
      sceneIds: ['scene_1'],
      evidenceBlockIds: [0],
    }],
    blocks: ['Ivo holds the sealed red envelope while the ferry horn sounds.'],
    characters: [{ name: 'Ivo' }, { name: 'Sera' }],
  })

  const envelope = semanticWorld.props.find((prop) => prop.prop_id === 'sealed_red_envelope_1')
  assert.ok(envelope)
  assert.equal(envelope.name, 'Sealed Red Envelope')
  assert.match(envelope.visual_content, /black wax mark/i)
  assert.deepEqual(envelope.evidenceBlockIds, [0])
  assert.equal(semanticWorld.props.some((prop) => prop.prop_id === 'prop_letter' && prop.name === 'Letter'), false)
}

{
  const semanticWorld = buildSemanticWorldPayload({
    props: [{
      prop_id: 'prop_letter',
      name: 'Letter',
      description_en: 'A letter that appears in the scene.',
      sceneIds: ['scene_1'],
      evidenceBlockIds: [0],
    }],
    blocks: ['Ivo holds a letter.'],
    characters: [{ name: 'Ivo' }],
  })

  const letter = semanticWorld.props.find((prop) => prop.prop_id === 'prop_letter')
  assert.ok(letter)
  assert.equal(letter.name, 'Letter')
  assert.deepEqual(letter.evidenceBlockIds, [0])
}

{
  const suggestion = buildNormalizedVariantSuggestion({
    variant_id: 'ella_with_cardigan',
    variant_name: 'Ella with Light Pink Cardigan',
    description_en: 'wearing the light pink cardigan, holding a photo',
    generatedBy: 'auto',
  }, 'auto')
  assert.match(suggestion.description_en || '', /wearing the light pink cardigan/i)
  assert.doesNotMatch(suggestion.description_en || '', /holding a photo/i)
  assert.ok(Array.isArray(suggestion.boundaryWarnings))
  assert.ok(suggestion.boundaryWarnings.includes('carried_prop_in_variant_description'))
  assert.ok(Array.isArray(suggestion.deferredContinuityNotes))
  assert.ok(suggestion.deferredContinuityNotes.some((note) => /holding a photo/i.test(note)))
}

{
  const suggestion = buildNormalizedVariantSuggestion({
    variant_id: 'mixed_clause_variant',
    variant_name: 'Ella with Light Pink Cardigan',
    description_en: 'Ella wears a light pink cardigan while holding a photo',
    activationEvidence: {
      keywords: ['puts on cardigan', 'continues wearing cardigan'],
      continuityModes: ['continuous'],
    },
    generatedBy: 'auto',
  }, 'auto')
  assert.match(suggestion.description_en || '', /light pink cardigan/i)
  assert.doesNotMatch(suggestion.description_en || '', /holding a photo/i)
  assert.ok(suggestion.deferredContinuityNotes.some((note) => /holding a photo/i.test(note)))
  assert.ok(suggestion.boundaryWarnings.includes('carried_prop_in_variant_description'))
  assert.deepEqual(
    suggestion.activationEvidence.keywords,
    ['puts on cardigan', 'continues wearing cardigan']
  )
}

{
  const suggestion = buildNormalizedVariantSuggestion({
    variant_id: 'holding_red_envelope',
    variant_name: 'Holding Red Envelope',
    description_en: 'Ivo holds a sealed red envelope',
    generatedBy: 'pipeline',
  }, 'auto')
  assert.equal(hasVariantSuggestionAppearanceDelta(suggestion), false)
  assert.equal(suggestion.description_en || '', '')
  assert.ok(suggestion.deferredContinuityNotes.some((note) => /red envelope/i.test(note)))
}

{
  const suggestion = buildNormalizedVariantSuggestion({
    variant_id: 'holding_umbrella',
    variant_name: 'Holding Umbrella',
    description_en: 'Mara has a small umbrella in her hand',
    generatedBy: 'pipeline',
  }, 'auto')
  assert.equal(hasVariantSuggestionAppearanceDelta(suggestion), false)
  assert.equal(suggestion.description_en || '', '')
  assert.ok(suggestion.deferredContinuityNotes.some((note) => /umbrella/i.test(note)))
}

{
  const suggestion = buildNormalizedVariantSuggestion({
    variant_id: 'sera_gray_coat_envelope',
    variant_name: 'Sera with Long Gray Coat',
    description_en: 'Sera has the red envelope in her coat pocket',
    generatedBy: 'auto',
  }, 'auto')
  assert.equal(hasVariantSuggestionAppearanceDelta(suggestion), true)
  assert.match(suggestion.description_en || '', /long gray coat/i)
  assert.doesNotMatch(suggestion.description_en || '', /red envelope/i)
  assert.ok(suggestion.deferredContinuityNotes.some((note) => /red envelope/i.test(note)))
}

{
  const character = {
    id: 'char_generic_summary',
    name: 'Unni',
    characterSheetPrincipleState: { detailTier: 'A' },
    characterSheetCreativeDrafts: {
      schemaVersion: 'v1',
      characterId: 'char_generic_summary',
      characterName: 'Unni',
      runId: 'run_test',
      sourceScriptHash: 'abc123',
      biometric: { candidates: [], primaryReviewCandidateId: '' },
      styling: {
        primaryReviewCandidateId: 'styling_rich_1',
        candidates: [
          {
            candidateId: 'styling_rich_1',
            slot: 'styling',
            candidateStatus: 'review_only',
            authorityLevel: 'non_canonical',
            sourceKind: 'creative_generation',
            sourcePass: 'pass_2c_creative_styling_generation',
            approvalBlockers: ['review_required'],
            value: {
              detailText: 'Mid-length soft wavy hair with a sleeveless A-line dress and a pastel cream-pink palette.',
              stylingSlots: {
                hairAxis: 'mid-length soft waves',
                garmentSilhouette: 'sleeveless A-line dress',
                paletteFamily: 'pastel cream-pink',
                invariantDesignNotes: '',
              },
            },
            views: {
              reviewSummary: 'Graceful, flowing silhouette, soft hair, muted palette.',
              uiBadge: 'AI draft',
            },
          },
        ],
      },
      fullCharacter: { candidates: [], primaryReviewCandidateId: '' },
      diagnostics: {
        storagePolicy: {
          maxActiveCandidatesPerSlot: 10,
          maxRetiredCandidatesPerSlot: 20,
        },
      },
    },
  }
  const stylingDraft = getCreativeDraftPrimaryReviewCandidate(character, 'styling', { detailTier: 'A' })
  assert.match(stylingDraft.reviewSummary || '', /a-line dress|pastel|mid-length soft wavy hair/i)
  assert.doesNotMatch(stylingDraft.reviewSummary || '', /^Graceful, flowing silhouette, soft hair, muted palette\.?$/i)
}

{
  const character = {
    id: 'char_generic_only',
    name: 'Unni',
    characterSheetPrincipleState: { detailTier: 'A' },
    characterSheetCreativeDrafts: {
      schemaVersion: 'v1',
      characterId: 'char_generic_only',
      characterName: 'Unni',
      runId: 'run_test',
      sourceScriptHash: 'abc123',
      biometric: { candidates: [], primaryReviewCandidateId: '' },
      styling: {
        primaryReviewCandidateId: '',
        candidates: [
          {
            candidateId: 'styling_generic_1',
            slot: 'styling',
            candidateStatus: 'review_only',
            authorityLevel: 'non_canonical',
            sourceKind: 'creative_generation',
            sourcePass: 'pass_2c_creative_styling_generation',
            approvalBlockers: ['review_required'],
            value: {
              detailText: 'Graceful, flowing silhouette, soft hair, muted palette.',
              stylingSlots: {},
            },
            views: {
              reviewSummary: 'Graceful, flowing silhouette, soft hair, muted palette.',
            },
          },
        ],
      },
      fullCharacter: { candidates: [], primaryReviewCandidateId: '' },
      diagnostics: {
        storagePolicy: {
          maxActiveCandidatesPerSlot: 10,
          maxRetiredCandidatesPerSlot: 20,
        },
      },
    },
  }
  const stylingDraft = getCreativeDraftPrimaryReviewCandidate(character, 'styling', { detailTier: 'A' })
  assert.equal(stylingDraft.hasCreativeDraft, true)
  assert.equal(stylingDraft.hasUsefulPrimaryCandidate, false)
  assert.equal(stylingDraft.primaryReviewCandidateId, '')
  assert.equal(stylingDraft.usefulCandidateCount, 0)
}

{
  const result = stabilizeStep3Analysis({
    evidenceAnalysis: {
      characters: [
        {
          name: 'Sister',
          roleAliases: ['older sister'],
          firstAppearanceBlockId: 0,
          ageBandHintEn: 'adult',
          ageBandEvidenceBlockIds: [],
          bodyFrameHintEn: 'mature build',
          bodyFrameEvidenceBlockIds: [],
          ownedIdentityBlockIds: [],
          ambiguousIdentityBlockIds: [],
        },
      ],
    },
    characterDrafts: [
      {
        name: 'Sister',
        roleAliases: ['older sister'],
        biometric_description_en: 'round face, almond-shaped eyes with defined lids, gently arched brows, straight nose with a slightly wider mouth',
      },
    ],
    scenes,
    existingCharacterPriors: [],
  })
  const sister = findCharacter(result, 'Sister')
  const preferred = sister?.characterSheetPrincipleState?.userFacing?.preferredBiometricSummary || ''
  assert.doesNotMatch(preferred, /\badult impression|young-adult impression|older adult impression|mature build\b/i)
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
        base_styling_core_en: 'Her hair is treated as a cohesive mass with soft internal separation, complementing her smooth, uncluttered silhouettes. She wears a sleeveless dress.',
        styling_description_en: 'Her hair is treated as a cohesive mass with soft internal separation, complementing her smooth, uncluttered silhouettes. She wears a sleeveless dress.',
      },
    ],
    scenes,
    existingCharacterPriors: [],
  })
  const ella = findCharacter(result, 'Ella')
  const stylingCorpus = [
    ella?.base_styling_core_en,
    ella?.styling_description_en,
    ella?.sheet_base_styling_en,
    ella?.sheet_styling_summary_en,
    ella?.characterSheetPrincipleState?.userFacing?.preferredStylingBase,
  ].filter(Boolean).join(' ')
  assert.doesNotMatch(stylingCorpus, /,\s*a sleeveless dress\s+her hair/i)
  assert.doesNotMatch(stylingCorpus, /her hair is treated[^.]{0,120}her hair is treated/i)
}

{
  const finalLocations = [
    {
      id: 'loc_cross_genre_quiet_station',
      name: 'Quiet Transit Station',
      description: 'A compact source-backed station anchor.',
      sceneIds: ['scene_train_1'],
      sourceBlockIds: [0],
      sourcePass: 'pass_1b_world_locations',
      route: 'world_locations_full',
      candidateRole: 'location_anchor',
    },
    {
      id: 'loc_archive_orbit',
      name: 'Orbital Archive',
      description: 'A compact source-backed archive anchor.',
      sceneIds: ['scene_space_1'],
      sourceBlockIds: [1],
      sourcePass: 'pass_1b_world_locations',
      route: 'world_locations_full',
      candidateRole: 'location_anchor',
    },
  ]
  const drafts = buildLocationVisualDraftsFromLocationAnchors({
    locations: finalLocations,
    sceneBoundedEvidencePackets: [
      {
        sceneId: 'scene_train_1',
        blockIds: [0],
        text: 'Mara waits under the cracked glass roof of a quiet transit station while rain stripes the platform edge.',
      },
      {
        sceneId: 'scene_space_1',
        blockIds: [1],
        text: 'An archivist floats through an orbital archive with magnetic shelves and a wide view of the planet below.',
      },
    ],
  })

  assert.equal(drafts.length, 2)
  assert.equal(finalLocations[0].description, 'A compact source-backed station anchor.')
  assert.equal(drafts[0].authorityLevel, 'review_only')
  assert.equal(drafts[0].candidateStatus, 'draft_only')
  assert.equal(drafts[0].productionConsumption, 'disabled')
  assert.equal(drafts[0].sourceKind, 'source_context_visual_draft')
  assert.deepEqual(drafts[0].sourceBlockIds, [0])
  assert.match(drafts[0].draftText, /quiet transit station|cracked glass roof|review-only visual draft/i)
  assert.match(drafts[1].draftText, /orbital archive|magnetic shelves|planet below/i)
}

console.log('step3 regression guards passed')

