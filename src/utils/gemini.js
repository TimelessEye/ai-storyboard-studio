import {
  getCharacterSheetApprovedBiometricProse,
  getCharacterSheetApprovedStylingProse,
} from './characterSheetStabilizer.js'

const BASE_V1BETA = 'https://generativelanguage.googleapis.com/v1beta'
const BASE_V1     = 'https://generativelanguage.googleapis.com/v1'

// ─── 장면 이미지 생성용 전체 스타일 프롬프트 (SPEC 8.2.2) ─────────────────────
export const STYLE_PROMPTS_FULL = {
  webtoon:    'Style: Premium Korean webtoon illustration. Bold, clean black linework with consistent line weight (thick outlines for characters, thin for details). High-contrast cel shading with sharp shadow edges, no gradient blending. Vibrant saturated color palette with strong highlights. Character proportions: semi-realistic with slightly enlarged eyes and refined facial features. Digital painting finish with smooth, clean surfaces. No visible brushstrokes or paper texture. Backgrounds rendered with atmospheric perspective and clean architectural lines.',
  anime:      'Style: Studio Ghibli-inspired theatrical 2D animation. Soft, rounded linework with gentle line weight variation. Watercolor-influenced color palette with warm, muted tones and pastel highlights. Soft gradient shading with smooth transitions between light and shadow. Character proportions: naturalistic with gentle, expressive features and rounded forms. Backgrounds painted in lush, detailed watercolor style with visible soft brushwork. Atmospheric lighting with god rays, dappled sunlight, or warm interior glow. Overall feeling of hand-painted warmth and nostalgic beauty.',
  claymation: 'Style: Claymation stop-motion animation. Characters and objects must look like real plasticine clay with visible thumbprints, fingerprint impressions, and material imperfections on surfaces. Clothing should look like felt, fabric, or knitted material. Eyes are bead-like or button-like. Lighting mimics a miniature physical studio set with soft, cinematic three-point lighting. Background is a miniature diorama with physical materials (cardboard, wood, fabric). Slight depth-of-field blur to enhance miniature scale. Color palette is warm and tactile with slightly desaturated tones.',
  custom:     'Style: Mimic the art style of the provided reference image exactly. Analyze and replicate: (1) line quality — thickness, consistency, and edge treatment, (2) color palette — exact hue ranges, saturation levels, and dominant colors, (3) shading method — cel shading, gradient, hatching, or flat color, (4) texture — smooth digital, brushstroke, grain, or paper texture, (5) character proportions and facial style, (6) background rendering approach. Maintain perfect visual consistency with the reference across all generated images.',
}

// ─── 텍스트 생성 스키마 ──────────────────────────────────────────────────────
const ACTIVATION_EVIDENCE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    locationIds: { type: 'ARRAY', items: { type: 'STRING' } },
    timeOfDay: { type: 'ARRAY', items: { type: 'STRING' } },
    keywords: { type: 'ARRAY', items: { type: 'STRING' } },
    continuityModes: { type: 'ARRAY', items: { type: 'STRING' } },
    priority: { type: 'NUMBER' },
  },
  required: ['locationIds', 'timeOfDay', 'keywords', 'continuityModes', 'priority'],
}

const REMOVABLE_LAYER_SCHEMA = {
  type: 'OBJECT',
  properties: {
    layer_id: { type: 'STRING' },
    description_en: { type: 'STRING' },
    category: { type: 'STRING' },
    evidenceScenes: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['layer_id', 'description_en', 'category', 'evidenceScenes'],
}

const GENERATED_VARIANT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    variant_id: { type: 'STRING' },
    variant_name: { type: 'STRING' },
    description_en: { type: 'STRING' },
    activationEvidence: ACTIVATION_EVIDENCE_SCHEMA,
    evidenceScenes: { type: 'ARRAY', items: { type: 'STRING' } },
    generatedBy: { type: 'STRING' },
    generationConfidence: { type: 'NUMBER' },
  },
  required: ['variant_id', 'variant_name', 'description_en', 'activationEvidence', 'evidenceScenes', 'generatedBy', 'generationConfidence'],
}

const STEP3_BLOCK_REF_SCHEMA = {
  type: 'ARRAY',
  items: { type: 'INTEGER' },
}

const STEP3_SCENE_ID_REF_SCHEMA = {
  type: 'ARRAY',
  items: { type: 'STRING' },
}

const STEP3_PROP_ID_REF_SCHEMA = {
  type: 'ARRAY',
  items: { type: 'STRING' },
}

const STEP3_CHARACTER_ID_REF_SCHEMA = {
  type: 'ARRAY',
  items: { type: 'STRING' },
}

const STEP3_QUOTE_SNIPPET_SCHEMA = {
  type: 'ARRAY',
  items: { type: 'STRING' },
}

const STEP3_DISTINCTIVE_MARKER_SCHEMA = {
  type: 'ARRAY',
  items: { type: 'STRING' },
}

const STEP3_RECURRING_OUTFIT_CANDIDATE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    candidate_id: { type: 'STRING' },
    description_en: { type: 'STRING' },
    evidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
    quoteSnippets: STEP3_QUOTE_SNIPPET_SCHEMA,
  },
  required: ['candidate_id', 'description_en', 'evidenceBlockIds', 'quoteSnippets'],
}

const STEP3_REMOVABLE_LAYER_CANDIDATE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    layer_id: { type: 'STRING' },
    description_en: { type: 'STRING' },
    category: { type: 'STRING' },
    evidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
    quoteSnippets: STEP3_QUOTE_SNIPPET_SCHEMA,
  },
  required: ['layer_id', 'description_en', 'category', 'evidenceBlockIds', 'quoteSnippets'],
}

const STEP3_ACTIVATION_STATE_CANDIDATE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    state_id: { type: 'STRING' },
    state_label: { type: 'STRING' },
    description_en: { type: 'STRING' },
    related_layer_id: { type: 'STRING' },
    state_type: { type: 'STRING' },
    transitionBlockIds: STEP3_BLOCK_REF_SCHEMA,
    carryBlockIds: STEP3_BLOCK_REF_SCHEMA,
    quoteSnippets: STEP3_QUOTE_SNIPPET_SCHEMA,
    ownerStatus: { type: 'STRING' },
  },
  required: ['state_id', 'state_label', 'description_en', 'related_layer_id', 'state_type', 'transitionBlockIds', 'carryBlockIds', 'quoteSnippets', 'ownerStatus'],
}

export const STEP3_EVIDENCE_ANALYSIS_SCHEMA = {
  type: 'OBJECT',
  properties: {
    characters: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          roleAliases: { type: 'ARRAY', items: { type: 'STRING' } },
          ownedIdentityBlockIds: STEP3_BLOCK_REF_SCHEMA,
          ambiguousIdentityBlockIds: STEP3_BLOCK_REF_SCHEMA,
          coreferenceClusterHints: { type: 'ARRAY', items: { type: 'STRING' } },
          biometric_hint_en: { type: 'STRING' },
          faceStructureHintEn: { type: 'STRING' },
          faceStructureEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          eyeConstructionHintEn: { type: 'STRING' },
          eyeConstructionEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          browHintEn: { type: 'STRING' },
          browEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          noseMouthHintEn: { type: 'STRING' },
          noseMouthEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          facialFeatureHintEn: { type: 'STRING' },
          facialFeatureEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          bodyFrameHintEn: { type: 'STRING' },
          bodyFrameEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          ageBandHintEn: { type: 'STRING' },
          ageBandEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          skinToneHintEn: { type: 'STRING' },
          skinToneEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          distinctiveMarkers: STEP3_DISTINCTIVE_MARKER_SCHEMA,
          distinctiveMarkerEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          stable_hair_hint_en: { type: 'STRING' },
          stableHairEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          stable_silhouette_hint_en: { type: 'STRING' },
          stableSilhouetteEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          stable_footwear_hint_en: { type: 'STRING' },
          stableFootwearEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          firstAppearanceBlockId: { type: 'INTEGER' },
          recurringDefaultCandidates: {
            type: 'ARRAY',
            items: STEP3_RECURRING_OUTFIT_CANDIDATE_SCHEMA,
          },
          removableLayerCandidates: {
            type: 'ARRAY',
            items: STEP3_REMOVABLE_LAYER_CANDIDATE_SCHEMA,
          },
          activationStateCandidates: {
            type: 'ARRAY',
            items: STEP3_ACTIVATION_STATE_CANDIDATE_SCHEMA,
          },
        },
        required: [
          'name',
          'roleAliases',
          'ownedIdentityBlockIds',
          'ambiguousIdentityBlockIds',
          'coreferenceClusterHints',
          'biometric_hint_en',
          'faceStructureHintEn',
          'faceStructureEvidenceBlockIds',
          'eyeConstructionHintEn',
          'eyeConstructionEvidenceBlockIds',
          'browHintEn',
          'browEvidenceBlockIds',
          'noseMouthHintEn',
          'noseMouthEvidenceBlockIds',
          'facialFeatureHintEn',
          'facialFeatureEvidenceBlockIds',
          'bodyFrameHintEn',
          'bodyFrameEvidenceBlockIds',
          'ageBandHintEn',
          'ageBandEvidenceBlockIds',
          'skinToneHintEn',
          'skinToneEvidenceBlockIds',
          'distinctiveMarkers',
          'distinctiveMarkerEvidenceBlockIds',
          'stable_hair_hint_en',
          'stableHairEvidenceBlockIds',
          'stable_silhouette_hint_en',
          'stableSilhouetteEvidenceBlockIds',
          'stable_footwear_hint_en',
          'stableFootwearEvidenceBlockIds',
          'firstAppearanceBlockId',
          'recurringDefaultCandidates',
          'removableLayerCandidates',
          'activationStateCandidates',
        ],
      },
    },
    places: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          description_en: { type: 'STRING' },
        },
        required: ['name', 'description_en'],
      },
    },
    props: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          prop_id: { type: 'STRING' },
          name: { type: 'STRING' },
          description_en: { type: 'STRING' },
          asset_type: { type: 'STRING' },
          visual_content: { type: 'STRING' },
        },
        required: ['prop_id', 'name', 'description_en', 'asset_type', 'visual_content'],
      },
    },
  },
  required: ['characters', 'places', 'props'],
}

const STEP3_COMPACT_RECURRING_OUTFIT_CANDIDATE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    candidate_id: { type: 'STRING' },
    description_en: { type: 'STRING' },
    evidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
    sceneIds: STEP3_SCENE_ID_REF_SCHEMA,
  },
  required: ['candidate_id', 'description_en', 'evidenceBlockIds', 'sceneIds'],
}

const STEP3_COMPACT_REMOVABLE_LAYER_CANDIDATE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    layer_id: { type: 'STRING' },
    description_en: { type: 'STRING' },
    category: { type: 'STRING' },
    evidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
    sceneIds: STEP3_SCENE_ID_REF_SCHEMA,
  },
  required: ['layer_id', 'description_en', 'category', 'evidenceBlockIds', 'sceneIds'],
}

const STEP3_COMPACT_ACTIVATION_STATE_CANDIDATE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    state_id: { type: 'STRING' },
    state_label: { type: 'STRING' },
    description_en: { type: 'STRING' },
    related_layer_id: { type: 'STRING' },
    state_type: { type: 'STRING' },
    transitionBlockIds: STEP3_BLOCK_REF_SCHEMA,
    carryBlockIds: STEP3_BLOCK_REF_SCHEMA,
    sceneIds: STEP3_SCENE_ID_REF_SCHEMA,
    ownerStatus: { type: 'STRING' },
  },
  required: ['state_id', 'state_label', 'description_en', 'related_layer_id', 'state_type', 'transitionBlockIds', 'carryBlockIds', 'sceneIds', 'ownerStatus'],
}

export const STEP3_CHARACTER_EVIDENCE_ANALYSIS_SCHEMA = {
  type: 'OBJECT',
  properties: {
    characters: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          roleAliases: { type: 'ARRAY', items: { type: 'STRING' } },
          ownedIdentityBlockIds: STEP3_BLOCK_REF_SCHEMA,
          ambiguousIdentityBlockIds: STEP3_BLOCK_REF_SCHEMA,
          coreferenceClusterHints: { type: 'ARRAY', items: { type: 'STRING' } },
          sceneIds: STEP3_SCENE_ID_REF_SCHEMA,
          referencedPropIds: STEP3_PROP_ID_REF_SCHEMA,
          biometric_hint_en: { type: 'STRING' },
          faceStructureHintEn: { type: 'STRING' },
          faceStructureEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          eyeConstructionHintEn: { type: 'STRING' },
          eyeConstructionEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          browHintEn: { type: 'STRING' },
          browEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          noseMouthHintEn: { type: 'STRING' },
          noseMouthEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          facialFeatureHintEn: { type: 'STRING' },
          facialFeatureEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          bodyFrameHintEn: { type: 'STRING' },
          bodyFrameEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          ageBandHintEn: { type: 'STRING' },
          ageBandEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          skinToneHintEn: { type: 'STRING' },
          skinToneEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          distinctiveMarkers: STEP3_DISTINCTIVE_MARKER_SCHEMA,
          distinctiveMarkerEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          stable_hair_hint_en: { type: 'STRING' },
          stableHairEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          stable_silhouette_hint_en: { type: 'STRING' },
          stableSilhouetteEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          stable_footwear_hint_en: { type: 'STRING' },
          stableFootwearEvidenceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          firstAppearanceBlockId: { type: 'INTEGER' },
          recurringDefaultCandidates: {
            type: 'ARRAY',
            items: STEP3_COMPACT_RECURRING_OUTFIT_CANDIDATE_SCHEMA,
          },
          removableLayerCandidates: {
            type: 'ARRAY',
            items: STEP3_COMPACT_REMOVABLE_LAYER_CANDIDATE_SCHEMA,
          },
          activationStateCandidates: {
            type: 'ARRAY',
            items: STEP3_COMPACT_ACTIVATION_STATE_CANDIDATE_SCHEMA,
          },
        },
        required: [
          'name',
          'roleAliases',
          'ownedIdentityBlockIds',
          'ambiguousIdentityBlockIds',
          'coreferenceClusterHints',
          'sceneIds',
          'referencedPropIds',
          'biometric_hint_en',
          'faceStructureHintEn',
          'faceStructureEvidenceBlockIds',
          'eyeConstructionHintEn',
          'eyeConstructionEvidenceBlockIds',
          'browHintEn',
          'browEvidenceBlockIds',
          'noseMouthHintEn',
          'noseMouthEvidenceBlockIds',
          'facialFeatureHintEn',
          'facialFeatureEvidenceBlockIds',
          'bodyFrameHintEn',
          'bodyFrameEvidenceBlockIds',
          'ageBandHintEn',
          'ageBandEvidenceBlockIds',
          'skinToneHintEn',
          'skinToneEvidenceBlockIds',
          'distinctiveMarkers',
          'distinctiveMarkerEvidenceBlockIds',
          'stable_hair_hint_en',
          'stableHairEvidenceBlockIds',
          'stable_silhouette_hint_en',
          'stableSilhouetteEvidenceBlockIds',
          'stable_footwear_hint_en',
          'stableFootwearEvidenceBlockIds',
          'firstAppearanceBlockId',
          'recurringDefaultCandidates',
          'removableLayerCandidates',
          'activationStateCandidates',
        ],
      },
    },
  },
  required: ['characters'],
}

export const STEP3_CHARACTER_EVIDENCE_MINIMAL_RETRY_SCHEMA = {
  type: 'OBJECT',
  properties: {
    characters: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          roleAliases: { type: 'ARRAY', items: { type: 'STRING' } },
          ownedIdentityBlockIds: STEP3_BLOCK_REF_SCHEMA,
          explicitWardrobeBlockIds: STEP3_BLOCK_REF_SCHEMA,
          stable_hair_hint_en: { type: 'STRING' },
          stable_silhouette_hint_en: { type: 'STRING' },
          referencedPropIds: STEP3_PROP_ID_REF_SCHEMA,
        },
        required: [
          'name',
          'roleAliases',
          'ownedIdentityBlockIds',
          'explicitWardrobeBlockIds',
          'stable_hair_hint_en',
          'stable_silhouette_hint_en',
          'referencedPropIds',
        ],
      },
    },
  },
  required: ['characters'],
}

export const STEP3_WORLD_EVIDENCE_ANALYSIS_SCHEMA = {
  type: 'OBJECT',
  properties: {
    props: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          prop_id: { type: 'STRING' },
          name: { type: 'STRING' },
          description_en: { type: 'STRING' },
          asset_type: { type: 'STRING' },
          visual_content: { type: 'STRING' },
          sceneIds: STEP3_SCENE_ID_REF_SCHEMA,
          sourceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          referencedCharacterIds: STEP3_CHARACTER_ID_REF_SCHEMA,
          ownerName: { type: 'STRING' },
          propRole: { type: 'STRING' },
          actionEvidence: { type: 'STRING' },
          candidateRole: { type: 'STRING' },
          evidenceSummary: { type: 'STRING' },
          sourcePass: { type: 'STRING' },
          route: { type: 'STRING' },
        },
        required: ['prop_id', 'name', 'description_en', 'asset_type', 'visual_content', 'sceneIds', 'sourceBlockIds', 'propRole', 'actionEvidence'],
      },
    },
    worldEntityCandidates: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          label: { type: 'STRING' },
          normalizedLabel: { type: 'STRING' },
          candidateRole: { type: 'STRING' },
          reviewStatus: { type: 'STRING' },
          reason: { type: 'STRING' },
          evidenceSummary: { type: 'STRING' },
          sourceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          sceneIds: STEP3_SCENE_ID_REF_SCHEMA,
          referencedCharacterIds: STEP3_CHARACTER_ID_REF_SCHEMA,
          relationType: { type: 'STRING' },
          confidence: { type: 'NUMBER' },
          sourcePass: { type: 'STRING' },
          route: { type: 'STRING' },
        },
        required: ['label', 'candidateRole', 'sourceBlockIds'],
      },
    },
  },
  required: ['props'],
}

export const STEP3_WORLD_LOCATION_EVIDENCE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    places: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          description_en: { type: 'STRING' },
          sceneIds: STEP3_SCENE_ID_REF_SCHEMA,
          sourceBlockIds: STEP3_BLOCK_REF_SCHEMA,
          referencedCharacterIds: STEP3_CHARACTER_ID_REF_SCHEMA,
          referencedPropIds: STEP3_PROP_ID_REF_SCHEMA,
          candidateRole: { type: 'STRING' },
          evidenceSummary: { type: 'STRING' },
          sourcePass: { type: 'STRING' },
          route: { type: 'STRING' },
        },
        required: ['name', 'description_en', 'sceneIds', 'sourceBlockIds'],
      },
    },
  },
  required: ['places'],
}

export const STEP3_WORLD_EVIDENCE_MINIMAL_RETRY_SCHEMA = {
  type: 'OBJECT',
  properties: {
    places: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          description_en: { type: 'STRING' },
          sourceBlockIds: STEP3_BLOCK_REF_SCHEMA,
        },
        required: ['name', 'description_en', 'sourceBlockIds'],
      },
    },
  },
  required: ['places'],
}

export const STEP3_CHARACTER_INDEX_SCHEMA = {
  type: 'OBJECT',
  properties: {
    characters: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          aliasCandidates: { type: 'ARRAY', items: { type: 'STRING' } },
          firstAppearanceBlockId: { type: 'INTEGER' },
          lastAppearanceBlockId: { type: 'INTEGER' },
          sceneIds: STEP3_SCENE_ID_REF_SCHEMA,
          mentionCount: { type: 'INTEGER' },
        },
        required: ['name', 'aliasCandidates', 'firstAppearanceBlockId', 'lastAppearanceBlockId', 'sceneIds', 'mentionCount'],
      },
    },
  },
  required: ['characters'],
}

export const STEP3_RECURRING_MAIN_PROPOSAL_SCHEMA = {
  type: 'OBJECT',
  properties: {
    options: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          proposal_id: { type: 'STRING' },
          label: { type: 'STRING' },
          styleDefaultBiometricEn: { type: 'STRING' },
          styleDefaultStylingEn: { type: 'STRING' },
          paletteFamily: { type: 'STRING' },
          silhouetteFamily: { type: 'STRING' },
          expressionBaseline: { type: 'STRING' },
          rationaleEn: { type: 'STRING' },
        },
        required: ['proposal_id', 'label', 'styleDefaultBiometricEn', 'styleDefaultStylingEn', 'paletteFamily', 'silhouetteFamily', 'expressionBaseline', 'rationaleEn'],
      },
    },
  },
  required: ['options'],
}

export const STEP3_CREATIVE_STYLING_LANE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    candidates: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          proposal_id: { type: 'STRING' },
          candidateKind: { type: 'STRING' },
          reviewSummary: { type: 'STRING' },
          detailText: { type: 'STRING' },
          hairAxis: { type: 'STRING' },
          garmentSilhouetteAxis: { type: 'STRING' },
          paletteFamily: { type: 'STRING' },
          invariantDesignNotes: { type: 'STRING' },
          removableLayerNotes: { type: 'ARRAY', items: { type: 'STRING' } },
          variantNotes: { type: 'ARRAY', items: { type: 'STRING' } },
          rationaleEn: { type: 'STRING' },
        },
        required: [
          'proposal_id',
          'candidateKind',
          'reviewSummary',
          'detailText',
          'hairAxis',
          'garmentSilhouetteAxis',
          'paletteFamily',
          'invariantDesignNotes',
          'removableLayerNotes',
          'variantNotes',
          'rationaleEn',
        ],
      },
    },
  },
  required: ['candidates'],
}

export const STEP3_TOKEN_BUDGETS = {
  pass_0_character_index: 1536,
  pass_1a_character_evidence: 6144,
  pass_1a_character_evidence_compact: 1024,
  pass_1b_world_locations: 2048,
  pass_1b_world_evidence: 2048,
  pass_2_character_synthesis: 4096,
  pass_2c_creative_styling_generation: 2048,
  pass_2r_biometric_recovery: 1024,
  pass_3_recurring_main_proposal: 2048,
}

export const STEP3_PASS_VERSIONS = {
  pass_0_character_index: 'v2',
  pass_1a_character_evidence: 'v5',
  pass_1b_world_locations: 'v2',
  pass_1b_world_evidence: 'v10',
  pass_2_character_synthesis: 'v4',
  pass_2c_creative_styling_generation: 'v3',
  pass_2r_biometric_recovery: 'v3',
  pass_3_recurring_main_proposal: 'v1',
}

function formatNumberedStep3Blocks(blocks = []) {
  return (blocks || [])
    .map((block, index) => {
      if (block && typeof block === 'object') {
        const blockIndex = Number.isInteger(block.index) ? block.index : index
        const blockText = typeof block.text === 'string' ? block.text : ''
        return `[#${blockIndex}] ${blockText}`
      }
      return `[#${index}] ${typeof block === 'string' ? block : ''}`
    })
    .join('\n')
}

export const SCRIPT_ANALYSIS_SCHEMA = {
  type: 'OBJECT',
  properties: {
    characters: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name:                    { type: 'STRING' },
          biometric_description_en:{ type: 'STRING' }, // 불변 생체 특성 (골격·이목구비·인종·기본 피부톤·눈동자 색·나이대·골격 크기와 키). ※ 머리카락 속성 전체(색·길이·모질·스타일) 절대 포함 금지. ※ 체중·근육량 등 가변 신체 상태도 제외
          base_styling_core_en:    { type: 'STRING' }, // story-wide canonical default styling only
          default_outfit_state_en: { type: 'STRING' }, // optional recurring default outfit state layered on top of the base
          styling_description_en:  { type: 'STRING' }, // legacy mirror of base_styling_core_en for backward compatibility
          removable_layers: {
            type: 'ARRAY',
            items: REMOVABLE_LAYER_SCHEMA,
          },
          generated_variants: {
            type: 'ARRAY',
            items: GENERATED_VARIANT_SCHEMA,
          },
          emotions_detected:       { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['name', 'biometric_description_en', 'base_styling_core_en', 'styling_description_en', 'removable_layers', 'generated_variants', 'emotions_detected'],
      },
    },
    places: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name:           { type: 'STRING' },
          description_en: { type: 'STRING' },
        },
        required: ['name', 'description_en'],
      },
    },
    props: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          prop_id:        { type: 'STRING' },
          name:           { type: 'STRING' },
          description_en: { type: 'STRING' },
          asset_type:     { type: 'STRING' },
          visual_content: { type: 'STRING' }, // 액자식 소품(사진·거울·책·편지 등)의 내부 콘텐츠 고정 묘사. 해당 없으면 빈 문자열
        },
        required: ['prop_id', 'name', 'description_en', 'asset_type', 'visual_content'],
      },
    },
  },
  required: ['characters', 'places', 'props'],
}

// ─── 개별 캐릭터 설명 생성·재생성용 스키마 ────────────────────────────────────
// buildDescriptionPrompt와 함께 generateStructuredText에서 사용.
// biometric: 불변 생체 특성 (얼굴 골격·이목구비·인종·기본 피부톤·눈동자 색·나이대·골격 크기와 키)
//   ※ 머리카락 속성 전체(색·길이·모질·스타일)와 체중·근육량 등 가변 상태 완전 제외
// styling: 가변 스타일링 전체 (기본 의상·악세서리·메이크업 + 모든 헤어 속성 + 체중·체형 상태)
//   ※ 씬/배리언트에 따라 교체될 수 있는 모든 요소
export const CHARACTER_DESCRIPTION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    biometric_description_en: { type: 'STRING' }, // 불변 생체 특성 (얼굴 골격·이목구비·인종·피부톤·눈동자 색·나이대·골격 크기와 키). 머리카락·체중 완전 제외
    base_styling_core_en:     { type: 'STRING' },
    default_outfit_state_en:  { type: 'STRING' },
    styling_description_en:   { type: 'STRING' },
    removable_layers: {
      type: 'ARRAY',
      items: REMOVABLE_LAYER_SCHEMA,
    },
    generated_variants: {
      type: 'ARRAY',
      items: GENERATED_VARIANT_SCHEMA,
    },
  },
  required: ['biometric_description_en', 'base_styling_core_en', 'styling_description_en', 'removable_layers', 'generated_variants'],
}

export const BIOMETRIC_RECOVERY_SCHEMA = {
  type: 'OBJECT',
  properties: {
    faceStructureHintEn: { type: 'STRING' },
    eyeConstructionHintEn: { type: 'STRING' },
    browHintEn: { type: 'STRING' },
    noseMouthHintEn: { type: 'STRING' },
    bodyFrameHintEn: { type: 'STRING' },
    ageBandHintEn: { type: 'STRING' },
    skinToneHintEn: { type: 'STRING' },
    distinctiveMarkers: STEP3_DISTINCTIVE_MARKER_SCHEMA,
  },
  required: [
    'faceStructureHintEn',
    'eyeConstructionHintEn',
    'browHintEn',
    'noseMouthHintEn',
    'bodyFrameHintEn',
    'ageBandHintEn',
    'skinToneHintEn',
    'distinctiveMarkers',
  ],
}

const BIOMETRIC_RECOVERY_SCHEMA_PROPERTIES = {
  faceStructureHintEn: { type: 'STRING' },
  eyeConstructionHintEn: { type: 'STRING' },
  browHintEn: { type: 'STRING' },
  noseMouthHintEn: { type: 'STRING' },
  bodyFrameHintEn: { type: 'STRING' },
  ageBandHintEn: { type: 'STRING' },
  skinToneHintEn: { type: 'STRING' },
  distinctiveMarkers: STEP3_DISTINCTIVE_MARKER_SCHEMA,
}

export function buildBiometricRecoverySchema(targetSlots = []) {
  const requestedSlots = Array.isArray(targetSlots) ? targetSlots.filter((slot) => slot in BIOMETRIC_RECOVERY_SCHEMA_PROPERTIES) : []
  if (requestedSlots.length === 0) return BIOMETRIC_RECOVERY_SCHEMA
  return {
    type: 'OBJECT',
    properties: requestedSlots.reduce((acc, slot) => {
      acc[slot] = BIOMETRIC_RECOVERY_SCHEMA_PROPERTIES[slot]
      return acc
    }, {}),
    required: requestedSlots,
  }
}

function buildBiometricRecoveryFieldGuide(targetSlots = []) {
  const requestedSlots = Array.isArray(targetSlots) ? targetSlots.filter(Boolean) : []
  const fieldLines = {
    faceStructureHintEn: '- faceStructureHintEn: face geometry only',
    eyeConstructionHintEn: '- eyeConstructionHintEn: eye construction only',
    browHintEn: '- browHintEn: brow description only',
    noseMouthHintEn: '- noseMouthHintEn: nose and mouth treatment only',
    bodyFrameHintEn: '- bodyFrameHintEn: body/frame proportions only',
    ageBandHintEn: '- ageBandHintEn: ONE canonical value only: child, teen, young adult, adult, middle-aged adult, elderly adult',
    skinToneHintEn: '- skinToneHintEn: only if safely supported',
    distinctiveMarkers: '- distinctiveMarkers: only stable identity markers',
  }
  const keys = requestedSlots.length > 0 ? requestedSlots : Object.keys(fieldLines)
  return keys.map((key) => fieldLines[key]).filter(Boolean).join('\n')
}

// ─── Step5 장면 설명 재생성용 스키마 (fallback seed 경로에서 사용) ──────────────
export const SCENE_DESCRIPTION_REFRESH_SCHEMA = {
  type: 'OBJECT',
  properties: {
    visual_prompt_seed: { type: 'STRING' }, // 4-6 sentence English cinematic description
    camera_directive: {
      type: 'OBJECT',
      properties: {
        shot_size:         { type: 'STRING' }, // extreme_close_up | close_up | medium_shot | full_shot | establishing_shot
        camera_angle:      { type: 'STRING' }, // eye_level | high_angle | low_angle | over_the_shoulder | first_person_pov
        focus_target_id:   { type: 'STRING' }, // character name / prop name / environment element — NEVER empty
        focus_target_type: { type: 'STRING' }, // "character" | "prop" | "environment"
        optical_depth:     { type: 'STRING' }, // depth description or empty string
      },
      required: ['shot_size', 'camera_angle', 'focus_target_id', 'focus_target_type', 'optical_depth'],
    },
    physical_interactions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          subject_id:     { type: 'STRING' }, // character name or "unspecified_human"
          target_id:      { type: 'STRING' }, // character/prop name or "none"
          contact_points: { type: 'STRING' }, // physical grip/hold/touch state or ""
          spatial_vector: { type: 'STRING' }, // geometric movement/gaze direction — always required
          prop_face:      { type: 'STRING' }, // target_id가 등록된 소품(Prop)일 때만 카메라 기준 면 방향을 기록. target_id가 인물이거나 소품이 아닐 경우 반드시 ""
        },
        required: ['subject_id', 'target_id', 'spatial_vector', 'prop_face'],
      },
    },
  },
  required: ['visual_prompt_seed', 'camera_directive', 'physical_interactions'],
}

export const SCENE_SPLIT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    scenes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          scene_id:          { type: 'STRING' },
          characters:        { type: 'ARRAY', items: { type: 'STRING' } },
          setting_name:      { type: 'STRING' },
          time_of_day:       { type: 'STRING' },
          weather_condition: { type: 'STRING' },
          spatial_group_id:  { type: 'STRING' },
          spatial_role:      { type: 'STRING' },
          spatial_continuity:{ type: 'STRING' },
          start_block_index: { type: 'INTEGER' },
          end_block_index:   { type: 'INTEGER' },
          summary:           { type: 'STRING' },
          visual_prompt_seed: { type: 'STRING' }, // 4-6 sentence English cinematic description: subject, action, lighting, composition, mood
        },
        required: ['scene_id', 'characters', 'setting_name', 'start_block_index', 'end_block_index', 'summary', 'visual_prompt_seed'],
      },
    },
  },
  required: ['scenes'],
}

// ─── 텍스트 생성 (인물 설명 등) ──────────────────────────────────────────────
export async function generateText({ prompt, apiKey, maxOutputTokens = 2048 }) {
  let lastError = null

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(
      `${BASE_V1BETA}/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens },
        }),
      }
    )

    if (res.ok) {
      const data = await res.json()
      return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? ''
    }

    const err = await res.json().catch(() => ({}))
    const message = err.error?.message || `API 오류 ${res.status}`
    lastError = new Error(message)

    const retriable = res.status >= 500 || /internal error|overloaded|unavailable/i.test(message)
    if (!retriable || attempt === 2) break

    const delayMs = 700 * (attempt + 1)
    await new Promise((resolve) => setTimeout(resolve, delayMs))
  }

  throw lastError || new Error('텍스트 생성에 실패했습니다.')
}

// ─── 구조화된 JSON 생성 (responseSchema 강제) ────────────────────────────────
// thinkingBudget: 0이면 thinking 비활성화 (단순 출력 용도), null이면 모델 기본값 사용
export async function generateStructuredText({
  prompt,
  apiKey,
  schema,
  maxOutputTokens = 8192,
  thinkingBudget = null,
  temperature = 0.7,
  timeoutMs = 90000,
}) {
  let lastError = null
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const attemptStartedAt = Date.now()
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    let timeoutId = null
    if (controller && Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timeoutId = setTimeout(() => controller.abort(), timeoutMs)
    }
    const generationConfig = {
      temperature,
      maxOutputTokens,
      responseMimeType: 'application/json',
      responseSchema: schema,
    }
    if (thinkingBudget !== null) {
      generationConfig.thinkingConfig = { thinkingBudget }
    }
    let res
    try {
      res = await fetch(
        `${BASE_V1BETA}/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller?.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig,
          }),
        }
      )
    } catch (error) {
      if (error?.name === 'AbortError') {
        const timeoutError = new Error(`Structured generation timed out after ${timeoutMs}ms`)
        timeoutError.finishReason = 'TIMEOUT'
        timeoutError.routeTimeout = true
        timeoutError.durationMs = Date.now() - attemptStartedAt
        timeoutError.timeoutMs = timeoutMs
        throw timeoutError
      }
      throw error
    } finally {
      if (timeoutId) clearTimeout(timeoutId)
    }
    if (res.ok) {
      const data = await res.json()
      const parts = data.candidates?.[0]?.content?.parts ?? []
      // Gemini 2.5 Flash는 thought 파트를 먼저 출력하고 실제 JSON을 마지막에 넣음.
      // thought가 아닌 파트 중 마지막 것이 실제 응답.
      const responsePart = [...parts].reverse().find(p => !p.thought && p.text) ?? {}
      const text = (responsePart.text ?? '').trim()
      try {
        return JSON.parse(text)
      } catch {
        throw new Error(`JSON 파싱 실패 — finishReason: ${data.candidates?.[0]?.finishReason}, 응답 미리보기: "${text.slice(0, 80)}"`)
      }
    }
    const err = await res.json().catch(() => ({}))
    const message = err.error?.message || `API 오류 ${res.status}`
    lastError = new Error(message)
    const retriable = res.status >= 500 || /internal error|overloaded|unavailable/i.test(message)
    if (!retriable || attempt === 2) break
    await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)))
  }
  throw lastError || new Error('구조화 텍스트 생성에 실패했습니다.')
}

// ─── 이미지 생성 (캐릭터 시트 / 장면 이미지) ─────────────────────────────────
// referenceImages: base64 data URL 배열 (캐릭터 시트 등 참조 이미지)
export async function generateImage({ prompt, apiKey, referenceImages = [], mode = 'full' }) {
  const MODEL = 'gemini-3.1-flash-image-preview'
  // 모델은 해상도 파라미터를 지원하지 않음. temperature로 품질 차이를 적용.
  // preview: temperature 1.0 (빠른 생성), full: temperature 0.7 (안정적 고품질)
  const temperature = mode === 'preview' ? 1.0 : 0.7
  console.log(`[generateImage] 모델: ${MODEL} | 모드: ${mode} | temperature: ${temperature} | 참조이미지: ${referenceImages.length}개`)

  const refParts = referenceImages.slice(0, 14).map(dataUrl => {
    const mimeType = dataUrl.match(/data:(.*?);/)?.[1] || 'image/png'
    const data = dataUrl.split(',')[1]
    return { inlineData: { mimeType, data } }
  })

  // gemini-3.1-flash-image-preview는 Gemini 모델 계열이므로 generationConfig.negativePrompt 미지원
  // (Imagen API 전용 파라미터) — 네거티브 제어는 텍스트 프롬프트 내 [NEGATIVE / AVOID] 블록으로 처리
  const generationConfig = {
    responseModalities: ['IMAGE', 'TEXT'],
    temperature,
  }

  const res = await fetch(
    `${BASE_V1BETA}/models/${MODEL}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [...refParts, { text: prompt }] }],
        generationConfig,
      }),
    }
  )
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error?.message || `API 오류 ${res.status}`)
  }
  const data = await res.json()
  const imagePart = data.candidates?.[0]?.content?.parts?.find(p => p.inlineData)
  if (!imagePart) {
    throw new Error('이미지가 응답에 포함되지 않았습니다. API 키 또는 모델을 확인하세요.')
  }
  return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`
}

// ─── 캐릭터 설명 생성 프롬프트 ───────────────────────────────────────────────
function extractCharacterShapeLanguage(customStyleDescription = '') {
  const line = (customStyleDescription || '')
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .find((entry) => /^CHARACTER_SHAPE_LANGUAGE:/i.test(entry))

  return line
    ? line.replace(/^CHARACTER_SHAPE_LANGUAGE:\s*/i, '').trim()
    : ''
}

export function buildStep3EvidencePrompt(blocks = [], customStyleDescription = '') {
  const characterShapeLanguage = extractCharacterShapeLanguage(customStyleDescription)
  const numberedBlocks = (blocks || []).map((entry, index) => `[${index}] ${entry}`).join('\n')
  const shapeHintBlock = characterShapeLanguage
    ? `\nReference character design language hint:\n- Use this only as shape-language guidance for face, hair massing, silhouette, and outfit cut.\n- Do not copy a specific person or exact costume.\n- Shape language: ${characterShapeLanguage}\n`
    : ''

  return `You are running PASS 1 for a character-sheet authority pipeline. Extract script-anchored evidence only. Do not finalize the character sheet yet.

Return JSON that matches the schema exactly.

PASS 1 duties:
- Extract the character roster, places, and props.
- For each character, extract evidence that later helps decide base/default/removable/activation-ready layers.
- Use the numbered script blocks as the evidence source of truth. Every wardrobe candidate must cite evidenceBlockIds taken from those block numbers.

Character evidence rules:
- ownedIdentityBlockIds: include only numbered blocks that safely belong to this character and support identity slots.
- ambiguousIdentityBlockIds: include numbered blocks that mention appearance but whose owner is unresolved in a shared scene or pronoun chain.
- coreferenceClusterHints: list the exact script-side names, role labels, and stable appositions that belong to this character's coreference cluster. Do not include unresolved pronouns.
- biometric_hint_en: one short English summary of immutable biological traits only.
- Identity slots must be character-owned and slot-specific. If ownership is unresolved, the evidence must not populate identity slots and may only appear in review diagnostics.
- faceStructureHintEn: stable face geometry only, such as rounded-soft face, angular jawline, narrow oval face, or broad cheek planes.
- For principal cast, faceStructureHintEn must be semantically differentiating, not a paraphrase of another principal character's face. Siblings may resemble each other, but at least two of face structure, maturity, body frame, silhouette, or palette family must remain distinct.
- faceStructureEvidenceBlockIds: include only owned blocks that directly support the face structure hint. If ownership is unresolved, return [] and leave the hint empty.
- eyeConstructionHintEn: stable eye construction only, such as large wide-set eyes, clean outlined eyes with minimal internal detail, almond-shaped eyes, or heavy-lidded eyes.
- eyeConstructionEvidenceBlockIds: include only owned blocks that directly support the eye construction hint. If ownership is unresolved, return [] and leave the hint empty.
- browHintEn: stable brow description only, such as thin understated brows, soft straight brows, or defined arched brows.
- browEvidenceBlockIds: include only owned blocks that directly support the brow hint. If ownership is unresolved, return [] and leave the hint empty.
- noseMouthHintEn: stable nose and mouth treatment only, such as a tiny nose and small mouth treated as minimal marks, a compact nose-mouth grouping, or softly defined lips with a short nose.
- noseMouthEvidenceBlockIds: include only owned blocks that directly support the nose/mouth hint. If ownership is unresolved, return [] and leave the hint empty.
- facialFeatureHintEn: stable facial feature geometry only, such as large wide-set eyes, thin understated brows, and compact nose and mouth.
- facialFeatureEvidenceBlockIds: include only owned blocks that directly support the facial feature hint. If ownership is unresolved, return [] and leave the hint empty.
- bodyFrameHintEn: stable body/frame proportions only, such as compact build, delicate frame, broad-shouldered frame, or lanky proportions.
- bodyFrameHintEn should preserve maturity/body-frame separation for sibling or principal pairs; do not give both characters the same delicate/compact template unless owned evidence explicitly says so.
- bodyFrameEvidenceBlockIds: include only owned blocks that directly support the body/frame hint. If ownership is unresolved, return [] and leave the hint empty.
- ageBandHintEn: stable apparent age band only, such as child, teen, young adult, middle-aged adult, or elderly adult.
- ageBandEvidenceBlockIds: include only owned blocks that directly support the age-band hint. If ownership is unresolved, return [] and leave the hint empty.
- skinToneHintEn: stable skin tone only when the script supports it clearly.
- skinToneEvidenceBlockIds: include only owned blocks that directly support the skin-tone hint. If ownership is unresolved, return [] and leave the hint empty.
- distinctiveMarkers: stable identity markers only, such as freckles, a mole, a scar, dimples, or pronounced eyelids. If none are safely supported, return [].
- distinctiveMarkerEvidenceBlockIds: include only owned blocks that directly support the distinctive markers. If ownership is unresolved, return [] and keep distinctiveMarkers empty.
- roleAliases: include the exact script-side labels that refer to this same character, including original-language names, role labels, and stable appositions. Do not include ambiguous pronouns.
- stable_hair_hint_en: stable hair length/style/layering if the script supports it. Hair is usually a base anchor.
- stable_hair_hint_en must describe what the hair IS, not what it is doing in a single beat. Good: "shoulder-length straight dark hair". Bad: "hair that moves with the wind", "windblown hair", "hair glowing in dawn light".
- stableHairEvidenceBlockIds: include only owned blocks that directly support the stable hair hint. If ownership is unclear, return [] and leave the hint empty.
- stable_silhouette_hint_en: stable cut, length, or shape cues that help anchor cross-scene identity. Keep removable outerwear out unless it is clearly story-wide default.
- stable_silhouette_hint_en should describe persistent garment structure, not camera mood or action. Good: "a sleeveless midi dress with a soft A-line silhouette". Bad: "dress fluttering in motion", "dramatic silhouette in backlight".
- Use stable_silhouette_hint_en and recurring default candidates to maintain a cast-level silhouette/palette family difference when biometric evidence is sparse.
- stableSilhouetteEvidenceBlockIds: include only owned blocks that directly support the stable silhouette hint. If ownership is unclear, return [] and leave the hint empty.
- stable_footwear_hint_en: fill this only when footwear behaves like a stable visible default across multiple beats. Otherwise return an empty string.
- stableFootwearEvidenceBlockIds: include only owned blocks that directly support the stable footwear hint. If ownership is unclear, return [] and leave the hint empty.
- firstAppearanceBlockId: the first numbered block where the character clearly appears, or -1 if unavailable.

recurringDefaultCandidates rules:
- Use this only for story-wide recurring default outfit assemblies.
- A single vivid line is not enough.
- Use majority recurrence, not first-on-screen vividness, as the trigger. A recurring default candidate should reflect the common assembly across multiple relevant beats, not one memorable sentence.
- Do not include any state with explicit on/off transition evidence.
- Do not emit a recurring default candidate when the owner of the clothing line is unclear. Shared-scene ambiguity should be omitted rather than guessed.

removableLayerCandidates rules:
- Outerwear belongs here by default: cardigan, coat, jacket, scarf, apron, hat, gloves, and similar removable styling layers.
- Do not put props, bouquets, flowers, letters, photographs, bottles, or other held objects here.
- Do not emit removableLayerCandidates from ambiguous shared-scene wording unless the layer is explicitly tied to the character by name or role label.

activationStateCandidates rules:
- Extract only explicit wardrobe state changes or authoritative carry-state candidates.
- state_type must be one of: put_on, take_off, recurring_default, persistent_after_transition, none.
- transitionBlockIds should only contain blocks with explicit on/off transition wording.
- carryBlockIds should only contain later blocks that still imply the same wardrobe state.
- If the same wardrobe state appears once as an action phrase and once as a state phrase, collapse them into ONE canonical state candidate. Use the transition wording only as evidence, not as a second candidate.
- Prefer a state label such as "Ella with Light Pink Cardigan" over an action label such as "Ella puts on a light pink cardigan".
- description_en must describe the resulting visual state, not the action beat. Good: "Ella wears a light pink cardigan over her cream dress." Bad: "Ella puts on a light pink cardigan."
- Do not create anti-state candidates like "without cardigan", "no coat", or "base look only".
- Do not create a candidate when the evidence is merely a generic phrase such as "morning", "dressing up", or "persistent state" without a clear wardrobe delta.
- ownerStatus must be "owned" only when the transition/carry wording is clearly attributable to this character. If attribution is unclear in a shared scene, mark it "ambiguous" and the candidate should otherwise be omitted when possible.
- If there is no safe activation-ready state, return [].

Guardrails:
- Resolve identity slots only from character-owned evidence. Shared-scene or pronoun ambiguity must go to ambiguousIdentityBlockIds instead of being guessed.
- first-on-screen is a weak tie-breaker only. It is not enough to define the base by itself.
- Outerwear should remain removable unless there is explicit state change plus carry risk, strong recurrence, or clear narrative importance.
- When owner attribution is unclear, do not guess. Leave the evidence unclaimed instead of assigning it to a character.
- Do not invent new scenes, props, or characters.
- Keep quoteSnippets short and verbatim from the block when possible.
- quoteSnippets should capture the smallest explicit wardrobe evidence phrase, not generic mood/time wording.
${shapeHintBlock}
Numbered script blocks:
${numberedBlocks}`
}

export function buildStep3CharacterEvidencePrompt(blocks = [], customStyleDescription = '') {
  const numberedBlocks = formatNumberedStep3Blocks(blocks)
  const characterShapeLanguage = extractCharacterShapeLanguage(customStyleDescription)
  const shapeHintBlock = characterShapeLanguage
    ? `\nReference character design language hint:\n- Use this only as shape-language guidance for face, hair massing, silhouette, and outfit cut.\n- Do not copy a specific person or exact costume.\n- Shape language: ${characterShapeLanguage}\n`
    : ''

  return `You are running PASS 1A for a scalable Step3 character-sheet pipeline. Extract compact character evidence only.

Return JSON that matches the schema exactly.

PASS 1A scope:
- characters only
- no places
- no props
- no review prose
- no proposal payloads
- keep output compact for long-script stability

Character rules:
- Keep only downstream-consumed fields.
- sceneIds should contain only scene ids already visible in the numbered script or inferable from block grouping if present; otherwise return [].
- referencedPropIds should include only props that are directly relevant to this character's wardrobe or continuity evidence.
- Identity slots must be character-owned and slot-specific. If ownership is unresolved, do not populate the slot.
- owner unresolved or low-confidence appearance cues must be quarantined in ambiguousIdentityBlockIds instead of guessed.
- Explicit wardrobe evidence like coat, cardigan, jacket, apron, scarf must survive as recurring/removable/activation evidence when owner is clear.
- Do not rely on a places/props pass to preserve explicit clothing evidence.
- recurringDefaultCandidates, removableLayerCandidates, activationStateCandidates must stay compact. Keep only the strongest few items.
- Do not emit quote arrays or verbose snippets.
- Do not emit duplicated mirrors of the same evidence in multiple fields.

Compactness rules:
- Prefer short slot values over long prose.
- Keep block id arrays short and limited to the strongest supporting blocks.
- Keep candidate arrays compact and deduplicated.

Critical extraction rules:
- roleAliases: only exact script-side labels for the same character.
- coreferenceClusterHints: stable names/appositions only, never unresolved pronouns.
- stable_hair_hint_en and stable_silhouette_hint_en must describe persistent identity anchors, not directorial beats.
- removableLayerCandidates should capture explicit clothing layers even in sparse scripts.
- activationStateCandidates should capture only stateful wardrobe deltas, not generic mood/time wording.
- Do not create anti-state candidates.
${shapeHintBlock}
Numbered script blocks:
${numberedBlocks}`
}

export function buildStep3CharacterIndexPrompt(candidates = [], customStyleDescription = '') {
  const candidateLines = (Array.isArray(candidates) ? candidates : [])
    .map((candidate, index) => {
      const mentionBlocks = Array.isArray(candidate?.mentionBlockIds) ? candidate.mentionBlockIds.join(', ') : ''
      const sceneIds = Array.isArray(candidate?.sceneIds) ? candidate.sceneIds.join(', ') : ''
      const aliases = Array.isArray(candidate?.aliasCandidates) ? candidate.aliasCandidates.join(', ') : ''
      return [
        `[candidate ${index + 1}]`,
        `label=${candidate?.label || ''}`,
        `mentionCount=${Number(candidate?.mentionCount) || 0}`,
        `firstBlock=${Number.isInteger(candidate?.firstAppearanceBlockId) ? candidate.firstAppearanceBlockId : -1}`,
        `lastBlock=${Number.isInteger(candidate?.lastAppearanceBlockId) ? candidate.lastAppearanceBlockId : -1}`,
        `sceneIds=${sceneIds || '(none)'}`,
        `mentionBlockIds=${mentionBlocks || '(none)'}`,
        `aliasCandidates=${aliases || '(none)'}`,
        `sampleMentions=${Array.isArray(candidate?.sampleMentions) ? candidate.sampleMentions.join(' | ') : '(none)'}`,
      ].join(' ; ')
    })
    .join('\n')
  const characterShapeLanguage = extractCharacterShapeLanguage(customStyleDescription)
  const shapeHintBlock = characterShapeLanguage
    ? `\nReference design language hint:\n- Use this only to keep character name/alias indexing consistent with the project style language.\n- Do not infer detailed biometrics or wardrobe states here.\n`
    : ''

  return `You are running PASS 0 for a scalable Step3 character-sheet pipeline. Build a compact character index only.

Return JSON that matches the schema exactly.

PASS 0 rules:
- This is a thin indexer, not a final owner/coreference judge.
- You are receiving compact local mention candidates, not the full script.
- Merge or drop candidates into a compact canonical character index suitable for downstream per-character evidence passes.
- aliasCandidates may include only character-identifying labels. Do not include pronouns like 그녀, 그, he, she, they, or generic labels like 여자, 남자, woman, man unless they are genuinely stable character-identifying labels in context.
- Repeated relationship or role mentions such as 언니, 오빠, 엄마, 아빠, 선생님, sister, brother, mother, father, or teacher can remain as compact recurring candidates when they repeatedly settle on the same person in the candidate list.
- Do not emit biometric slots, wardrobe states, review prose, snippets, places, props, or proposal data.
- Keep arrays short and deduplicated.
${shapeHintBlock}
Compact local candidate list:
${candidateLines || '(none)'}`
}

export function buildStep3CharacterScopedEvidencePrompt(characterName, blocks = [], customStyleDescription = '', tier = 'tier1', roleAliases = []) {
  const numberedBlocks = formatNumberedStep3Blocks(blocks)
  const characterShapeLanguage = extractCharacterShapeLanguage(customStyleDescription)
  const shapeHintBlock = characterShapeLanguage
    ? `\nReference character design language hint:\n- Use this only as shape-language guidance for face, hair massing, silhouette, and outfit cut.\n- Do not copy a specific person or exact costume.\n- Shape language: ${characterShapeLanguage}\n`
    : ''
  const compactnessBlock = tier === 'tier1'
    ? `- This is a Tier 1 principal recurring cast evidence pass. Fill identity and wardrobe fields when supported.\n- Keep output compact but preserve explicit clothing and stable anchors.\n`
    : `- This is a compact Tier 2/3 evidence pass.\n- Preserve explicit clothing and clearly grounded stable anchors.\n- Leave unsupported identity slots empty instead of guessing.\n- Keep the output minimal and compact.\n`

  return `You are running a character-scoped PASS 1A evidence extraction for "${characterName}".

Return JSON that matches the schema exactly.

Scope:
- exactly one character in the output array
- no places
- no props
- no review prose
- no proposal payloads

Character identity:
- name must be "${characterName}".
- roleAliases must contain only literal aliases from the provided blocks that refer to the same character.
- This pass is downstream of a thin indexer. Re-check ownership locally from the provided blocks; do not trust prior alias grouping blindly.
- If ownership is unresolved, quarantine appearance cues in ambiguousIdentityBlockIds and leave slot hints empty.

Wardrobe invariant:
- Explicit clothing evidence like coat, cardigan, jacket, apron, uniform, scarf must survive when owner is clear.
- Do not drop explicit clothing because the character is low-tier or sparsely described.

Compactness:
${compactnessBlock}- Keep only downstream-consumed fields.
- Keep block-id arrays short.
- Keep candidate arrays compact and deduplicated.
- Do not emit quotes or verbose snippets.
${shapeHintBlock}
Focused character: ${characterName}
Known aliases from index: ${(roleAliases || []).filter(Boolean).join(', ') || '(none)'}

Numbered script blocks:
${numberedBlocks}`
}

export function buildStep3CharacterScopedEvidenceMinimalRetryPrompt(characterName, blocks = [], customStyleDescription = '', tier = 'tier2', roleAliases = []) {
  const cappedBlocks = (Array.isArray(blocks) ? blocks : []).slice(0, 4).map((block) => {
    if (block && typeof block === 'object') {
      const blockIndex = Number.isInteger(block.index) ? block.index : 0
      const blockText = typeof block.text === 'string' ? block.text.slice(0, 200) : ''
      return { index: blockIndex, text: blockText }
    }
    return block
  })
  const numberedBlocks = formatNumberedStep3Blocks(cappedBlocks)
  const characterShapeLanguage = extractCharacterShapeLanguage(customStyleDescription)
  const shapeHintBlock = characterShapeLanguage
    ? `\nStyle hint: ${characterShapeLanguage.slice(0, 180)}\n`
    : ''

  return `You are retrying PASS 1A after a MAX_TOKENS truncation for "${characterName}".

Return ONLY the minimal retry JSON schema:
{
  "characters": [{
    "name": "",
    "roleAliases": [],
    "ownedIdentityBlockIds": [],
    "explicitWardrobeBlockIds": [],
    "stable_hair_hint_en": "",
    "stable_silhouette_hint_en": "",
    "referencedPropIds": []
  }]
}

Minimal retry rules:
- exactly one character in characters[]
- no biometric prose, no candidate objects, no variants, no activation states
- use short phrases only; empty string is OK
- preserve explicit clothing only as block ids and a compact silhouette hint when owner is clear
- leave unsupported fields empty
${shapeHintBlock}
Focused character: ${characterName}
Known aliases from index: ${(roleAliases || []).filter(Boolean).slice(0, 4).join(', ') || '(none)'}

Minimal script blocks:
${numberedBlocks}`
}

export function buildStep3WorldLocationEvidencePrompt(candidates = {}, customStyleDescription = '', options = {}) {
  const maxLocationPackets = Number.isFinite(options?.maxLocationPackets)
    ? Math.max(1, Math.min(Math.floor(options.maxLocationPackets), 10))
    : 8
  const maxLocationPacketChars = Number.isFinite(options?.maxLocationPacketChars)
    ? Math.max(120, Math.min(Math.floor(options.maxLocationPacketChars), 420))
    : 320
  const placeLines = (Array.isArray(candidates?.places) ? candidates.places : [])
    .map((place, index) => [
      `[place candidate ${index + 1}]`,
      `name=${place?.name || ''}`,
      `description=${place?.description_en || ''}`,
      `sceneIds=${Array.isArray(place?.sceneIds) ? place.sceneIds.join(', ') : '(none)'}`,
      `sourceBlockIds=${Array.isArray(place?.sourceBlockIds || place?.evidenceBlockIds) ? (place.sourceBlockIds || place.evidenceBlockIds).join(', ') : '(none)'}`,
    ].join(' ; '))
    .join('\n')
  const allPackets = Array.isArray(options?.sceneBoundedEvidencePackets) ? options.sceneBoundedEvidencePackets : []
  const selectedPackets = allPackets.slice(0, maxLocationPackets)
  const scenePacketLines = selectedPackets
    .map((packet, index) => {
      const placeHintNames = (Array.isArray(packet?.localHints?.places) ? packet.localHints.places : [])
        .map((place) => place?.name)
        .filter(Boolean)
        .join(', ') || '(none)'
      return [
        `[scene packet ${index + 1}]`,
        `sceneId=${packet?.sceneId || ''}`,
        `blockIds=${Array.isArray(packet?.blockIds) ? packet.blockIds.join(', ') : '(none)'}`,
        `localPlaceHints=${placeHintNames}`,
        `text=${String(packet?.text || '').slice(0, maxLocationPacketChars)}`,
      ].join(' ; ')
    })
    .join('\n')
  const characterShapeLanguage = extractCharacterShapeLanguage(customStyleDescription)
  const shapeHintBlock = characterShapeLanguage
    ? `\nReference design language hint:\n- Use this only to keep wording visually consistent with the project style.\n- Do not invent new location details or character design data here.\n`
    : ''

  return `You are running PASS 1B-WORLD-LOCATIONS for a scalable Step3 pipeline. Extract compact location anchors only.

Return JSON that matches the schema exactly.

PASS 1B-WORLD-LOCATIONS scope:
- places[] only
- no props, no worldEntityCandidates, no character biometric or wardrobe slot output
- keep output compact for long-script stability

Rules:
- Extract only story-world location anchors that are useful downstream.
- Return at most 8 primary location anchors.
- Each place record must stay minimal.
- description_en must be one source-backed sentence or phrase. Do not create visual expansion such as an invented tent, valley interior, lighting, or decor.
- sourceBlockIds must cite packet block ids that directly support every place.
- candidateRole should usually be location_anchor.
- Treat scene-local location phrases as valid place candidates even when they are not proper nouns.
- Scene-bounded evidence packets are capped excerpts, not permission to extract every atmospheric noun.
- Use scene packets to recover missed scene anchors when local hints are incomplete.
- Do not promote holder slots, relation text, background atmosphere, props, animals, factions, or equipment into places.
- sceneIds should identify where the place matters.
- referencedCharacterIds should be filled only when continuity depends on that link.
- Set sourcePass to pass_1b_world_locations and route to world_locations_full.
- Do not include review prose, quotes, proposal payloads, or long explanations.
- Do not duplicate character wardrobe evidence here. Clothing worn by a character belongs in PASS 1A, not this pass.
${shapeHintBlock}
Compact local place candidates:
${placeLines || '(none)'}

Scene-bounded compact evidence packets:
Selected packet coverage: ${selectedPackets.length}/${allPackets.length}; packet text capped at ${maxLocationPacketChars} chars each.
${scenePacketLines || '(none)'}`
}

export function buildStep3WorldEvidencePrompt(candidates = {}, customStyleDescription = '', options = {}) {
  const maxDiagnosticsPackets = Number.isFinite(options?.maxDiagnosticsPackets)
    ? Math.max(1, Math.min(Math.floor(options.maxDiagnosticsPackets), 10))
    : 8
  const maxDiagnosticsPacketChars = Number.isFinite(options?.maxDiagnosticsPacketChars)
    ? Math.max(120, Math.min(Math.floor(options.maxDiagnosticsPacketChars), 360))
    : 220
  const propLines = (Array.isArray(candidates?.props) ? candidates.props : [])
    .map((prop, index) => [
      `[prop candidate ${index + 1}]`,
      `prop_id=${prop?.prop_id || ''}`,
      `name=${prop?.name || ''}`,
      `asset_type=${prop?.asset_type || 'prop'}`,
      `description=${prop?.description_en || ''}`,
      `sceneIds=${Array.isArray(prop?.sceneIds) ? prop.sceneIds.join(', ') : '(none)'}`,
      `sourceBlockIds=${Array.isArray(prop?.sourceBlockIds || prop?.evidenceBlockIds) ? (prop.sourceBlockIds || prop.evidenceBlockIds).join(', ') : '(none)'}`,
      `propRole=${prop?.propRole || ''}`,
      `actionEvidence=${prop?.actionEvidence || ''}`,
    ].join(' ; '))
    .join('\n')
  const allPackets = Array.isArray(options?.sceneBoundedEvidencePackets) ? options.sceneBoundedEvidencePackets : []
  const selectedPackets = allPackets.slice(0, maxDiagnosticsPackets)
  const scenePacketLines = selectedPackets
    .map((packet, index) => {
      const propHintNames = (Array.isArray(packet?.localHints?.props) ? packet.localHints.props : [])
        .map((prop) => prop?.name || prop?.prop_id)
        .filter(Boolean)
        .join(', ') || '(none)'
      return [
        `[scene packet ${index + 1}]`,
        `sceneId=${packet?.sceneId || ''}`,
        `blockIds=${Array.isArray(packet?.blockIds) ? packet.blockIds.join(', ') : '(none)'}`,
        `localPropHints=${propHintNames}`,
        `text=${String(packet?.text || '').slice(0, maxDiagnosticsPacketChars)}`,
      ].join(' ; ')
    })
    .join('\n')
  const characterShapeLanguage = extractCharacterShapeLanguage(customStyleDescription)
  const shapeHintBlock = characterShapeLanguage
    ? `\nReference design language hint:\n- Use this only to keep prop diagnostic wording visually consistent with the project style.\n- Do not infer new character design data here.\n`
    : ''

  return `You are running PASS 1B-WORLD-DIAGNOSTICS for a scalable Step3 pipeline. Extract compact handled props and typed diagnostics only.

Return JSON that matches the schema exactly.

PASS 1B-WORLD-DIAGNOSTICS scope:
- props[] and optional worldEntityCandidates[] only
- no places[] output; location anchors are extracted by pass_1b_world_locations
- no character biometric or wardrobe slot output
- diagnostics failure must not affect final locations

Rules:
- Do not return places in this pass.
- Props must be movable or acted-upon story objects with interaction or continuity evidence.
- Return at most 6 props.
- Each prop record must stay minimal.
- sourceBlockIds must cite packet block ids that directly support every prop or diagnostic candidate.
- For props, use propRole/actionEvidence to show why the object is handled or continuity-relevant. If it is only set dressing, wearable equipment, an animal, a faction, or relation state, put it in worldEntityCandidates instead of props.
- worldEntityCandidates is an optional bounded diagnostics-only lane. Use it only for meaningful non-final candidates with sourceBlockIds; omit or return [] rather than expanding output.
- Return at most 12 worldEntityCandidates in this pass.
- Allowed worldEntityCandidates candidateRole values: location_anchor, set_piece_or_structure, handled_prop, set_dressing, animal_creature, faction_group, wardrobe_or_worn_equipment, carried_equipment_or_weapon, relation_state, commentary_or_non_story_world.
- Keep worldEntityCandidates short; empty array is allowed.
- Set sourcePass to pass_1b_world_evidence and route to world_diagnostics_full.
- Do not include review prose, quotes, proposal payloads, or long explanations.
- Do not duplicate character wardrobe evidence here. Clothing worn by a character belongs in PASS 1A, not this pass.
${shapeHintBlock}
Compact local prop candidates:
${propLines || '(none)'}

Scene-bounded compact evidence packets:
Selected packet coverage: ${selectedPackets.length}/${allPackets.length}; packet text capped at ${maxDiagnosticsPacketChars} chars each.
${scenePacketLines || '(none)'}`
}

export function buildStep3WorldEvidenceMinimalRetryPrompt(candidates = {}, customStyleDescription = '', options = {}) {
  const allPackets = Array.isArray(options?.sceneBoundedEvidencePackets) ? options.sceneBoundedEvidencePackets : []
  const maxRetryPackets = Number.isFinite(options?.maxRetryPackets)
    ? Math.max(1, Math.min(Math.floor(options.maxRetryPackets), 10))
    : 8
  const maxRetryPacketChars = Number.isFinite(options?.maxRetryPacketChars)
    ? Math.max(120, Math.min(Math.floor(options.maxRetryPacketChars), 320))
    : 220
  const selectedPackets = allPackets.slice(0, maxRetryPackets)
  const packetLines = selectedPackets
    .map((packet, index) => [
      `[scene packet ${index + 1}]`,
      `sceneId=${packet?.sceneId || ''}`,
      `blockIds=${Array.isArray(packet?.blockIds) ? packet.blockIds.join(', ') : '(none)'}`,
      `knownCharacters=${Array.isArray(packet?.knownCharacterNames) ? packet.knownCharacterNames.join(', ') : '(none)'}`,
      `text=${String(packet?.text || '').slice(0, maxRetryPacketChars)}`,
    ].join(' ; '))
    .join('\n')
  const localPlaceHints = (Array.isArray(candidates?.places) ? candidates.places : [])
    .slice(0, 3)
    .map((place) => place?.name)
    .filter(Boolean)
    .join(', ') || '(none)'
  const localPropHints = (Array.isArray(candidates?.props) ? candidates.props : [])
    .slice(0, 3)
    .map((prop) => prop?.name || prop?.prop_id)
    .filter(Boolean)
    .join(', ') || '(none)'

  return `You are retrying PASS 1B after MAX_TOKENS truncation.

Return ONLY this minimal retry JSON schema:
{
  "places": [{ "name": "", "description_en": "", "sourceBlockIds": [] }]
}

Minimal retry rules:
- places-only salvage; do not return props in this retry
- at most 6 places
- short names, one short description phrase
- sourceBlockIds must reference the packet block ids that support the item
- no quotes, no relation graph, no holder graph, no long prose
- do not extract every atmospheric noun
- prioritize explicit scene/location anchors and set/environment anchors
- empty arrays are allowed when not supported

Local place hints: ${localPlaceHints}
Local prop hints, for context only: ${localPropHints}

Scene-bounded compact evidence packets:
Selected packet coverage: ${selectedPackets.length}/${allPackets.length}; packet text capped at ${maxRetryPacketChars} chars each.
${packetLines || '(none)'}`
}

export function buildCharacterSheetSynthesisPrompt(name, scriptContext, evidenceSummary = '', customStyleDescription = '', backgrounds = [], priorAuthoritySummary = '', peerIdentitySummary = '') {
  const characterShapeLanguage = extractCharacterShapeLanguage(customStyleDescription)
  const shapeHintBlock = characterShapeLanguage
    ? `\nReference character design language hint:\n- Use this as inspiration for face design, proportions, hair massing, silhouette language, and clothing shape treatment only.\n- Do NOT copy a specific person or exact costume from the reference.\n- Character shape language: ${characterShapeLanguage}\n`
    : ''
  const filledBgs = (backgrounds || []).filter(b => b.description && b.description.trim())
  const eraBlock = filledBgs.length > 0
    ? `\nEra and Setting Context: ${filledBgs.map(b => b.description.trim()).join('; ')}. Infer clothing, materials, and accessories appropriate for this era and setting.\n`
    : ''
  const priorBlock = priorAuthoritySummary
    ? `\nExisting project authority prior for this same character:\n${priorAuthoritySummary}\n- Prior approved identity authority is the default source of truth for identity slots only when it remains character-specific and non-generic.\n- Preserve prior approved identity richness unless new owned evidence is both character-owned and slot-specific enough to justify replacement.\n- If the prior has already collapsed into generic shorthand or a shared cast template, treat it as review-needed and do not preserve it as a trusted differentiator.\n- Do not copy from a prior if the current owned script evidence clearly contradicts it.\n- Do not import any styling from other characters.\n`
    : ''
  const peerBlock = peerIdentitySummary
    ? `\nOther principal characters already grounded in this project:\n${peerIdentitySummary}\n- These peer summaries are contrast anchors, not source material.\n- Do not mirror another principal character's full biometric slot stack unless the current character's owned evidence or approved prior explicitly supports the same structure.\n- If this character lacks owned evidence for a slot, preserve their own prior authority or leave the slot sparse for review rather than copying a peer template.\n`
    : ''

  return `You are running PASS 2 for a deterministic character-sheet pipeline. Produce a draft character sheet in English for "${name}" using the script excerpt plus the evidence summary.

The output must match the schema exactly.

Evidence summary:
${evidenceSummary || '- No extra evidence summary was provided.'}

Authority order:
- prior approved identity anchor
- owned identity evidence from PASS 1
- owned wardrobe evidence from PASS 1
- draft wording

Critical taxonomy rules:
- base_styling_core_en = canonical identity plus stable silhouette anchors only.
- Hair should almost always be explicit in the base.
- Hair phrasing must be stable and identity-anchoring, not directorial or scene-reactive. Reject phrases such as "hair that moves with the wind", "windblown hair", "hair glowing in dawn light", or other beat-specific phrasing.
- Footwear belongs in the base only when it behaves like a stable visible default.
- The base should be rich enough to anchor the character across scenes: stable hair, stable garment cut/length/silhouette, and stable default footwear when justified by evidence.
- Outerwear defaults to removable_layers, not the base.
- default_outfit_state_en is allowed only for a story-wide recurring default assembly.
- default_outfit_state_en must NEVER absorb an explicit on/off wardrobe transition.
- generated_variants must be activation-ready only.
- generated_variants must be deduplicated by wardrobe state. If "with cardigan" and "puts on cardigan" point to the same state, return only one canonical state variant and let the transition wording live in the evidence.
- Do not create anti-state variants such as "without cardigan", "no coat", or "base look only".
- If a layer is temporary or one-off, keep it removable and return [] for generated_variants.
- If a draft state can be phrased as either an action or a resulting state, always choose the resulting state as the variant and keep the action only in activation evidence.

Field guidance:
- biometric_description_en: immutable biological traits only.
- biometric_description_en must explicitly cover these slots for a principal character whenever they are available from prior authority or owned evidence: face geometry, eye construction, brow description, nose/mouth treatment, body/frame proportions, and a single canonical age band.
- If skin tone or distinctive markers are safely supported, include them as supporting biometric details without replacing the core slot coverage above.
- Generic beauty shorthand is not enough. Phrases such as "delicate features", "soft, rounded face", or "light and compact build" may appear only as supporting language after slot-specific detail, never as the entire biometric description.
- Treat each biometric slot as a separate identity field. If a slot is unresolved or owner-ambiguous, keep it sparse for review instead of filling it with a generic beauty template.
- If a prior or draft has already collapsed into a shared cast template, do not preserve that collapse as a trusted differentiator.
- Do not output conflicting age bands. Emit one normalized age-band value only.
- base_styling_core_en: identity-rich canonical look plus stable hair, stable silhouette, and stable default styling anchors only.
- base_styling_core_en should not be thinner than a usable identity anchor. Prefer "shoulder-length dark hair and a sleeveless cream midi dress with a soft A-line silhouette" over "Hair that moves with the wind. Sleeveless dress."
- For principal recurring cast, do not stop at a useless sparse line if trusted prior, owned evidence, or stable anchors already provide a more useful grounded base.
- Invalid styling outputs include sparse one-liners such as "A woman with medium-length hair." and outerwear-only bases such as "A woman with medium-length hair, wearing a coat." when stronger grounded base anchors are available.
- styling_description_en: mirror base_styling_core_en exactly.
- removable_layers: removable styling layers only.
- generated_variants: only activation-ready variants with clear visual delta and real activation evidence.
- Keep biometric_description_en concise: no more than 2 short sentences.
- Keep base_styling_core_en concise: no more than 2 short sentences.
- Keep removable_layers and generated_variants compact. Return only the strongest few items.

Rules for all fields:
- Use the evidence summary as the priority signal over any single vivid line from the excerpt.
- Majority recurrence is a supporting signal, not a sufficient condition by itself.
- A default outfit requires persistent recurrence plus no explicit removable/on-off contradiction.
- Treat the script excerpt as character-scoped context. Do not borrow styling cues that belong to other characters in the same scene cluster.
- For a recurring main character under sparse script evidence, treat the existing approved character bible/model sheet as the default authority and only change it when the new owned evidence explicitly contradicts or extends it.
- Keep grounded script facts, approved style-default carryovers, and unresolved unknowns conceptually separate. Do not collapse them into one vague fallback sentence.
- If evidence is ambiguous, preserve the prior approved identity richness instead of flattening to a generic base.
- If trusted prior or owned evidence contains a richer character-specific styling anchor, do not regress to a sparse generic one-liner.
- If prior authority is generic shorthand, expand it into slot-specific detail rather than paraphrasing the shorthand when it still reads as character-specific. If it has already collapsed into a shared cast template, keep the affected slot sparse for review instead of preserving the collapse.
- Do not let a single coat/cardigan line override a more stable recurring dress or silhouette signal.
- Do not use vague placeholders such as "a female figure" or "someone".
- Make one concrete decision when the script is sparse, but stay inside the evidence hierarchy.
- Invalid biometric outputs include generic-only descriptions with missing structure slots or contradictory age strings such as "young adult young adult; child".
- Do not collapse different principal characters into the same beauty template. If another character already reads as rounded-soft face + wide-set eyes + thin brows + tiny nose-mouth + delicate build, that exact stack must not be reused here without owned evidence.
- When another principal character already occupies one biometric signature, choose a different owned or prior-supported slot configuration for at least two core slots rather than lightly paraphrasing the same template.
- Exact string changes are not enough: "soft rounded", "gentle round", and "rounded-soft" count as the same face family; "compact", "petite", and "light delicate build" count as the same body family unless another axis truly differs.
- For siblings, preserve family resemblance only as a shared hint. The final principal-cast design must still differ on at least two axes among face structure, maturity, body frame, silhouette, and palette family.
- For low-evidence recurring-main characters, keep a minimally useful differentiating floor from approved prior, owned evidence, or explicit role/maturity context instead of collapsing everything to Unknown.
- Do NOT invent unsupported differences just to force contrast. If owned evidence and approved prior do not justify a distinguishing slot, keep the slot sparse for review instead of hallucinating a new trait.
- final prose is derived output only. Do not let a generic summary sentence replace or redefine the slot-level identity authority.
- Write slot-faithful phrases that can survive a later scaffold-and-validation pass. Do not compress multiple slots into one vague beauty sentence.
- emotions_detected should contain only detector-style labels for this character. Do not mix in author intent or frame-level mood.
${shapeHintBlock}${eraBlock}${priorBlock}${peerBlock}
Script excerpt:
"""
${scriptContext}
"""`
}

export function buildBiometricRecoveryPrompt(name, scriptContext, evidenceSummary = '', customStyleDescription = '', backgrounds = [], priorAuthoritySummary = '', peerIdentitySummary = '', targetSlots = []) {
  const characterShapeLanguage = extractCharacterShapeLanguage(customStyleDescription)
  const shapeHintBlock = characterShapeLanguage
    ? `\nReference character design language hint:\n- Use this only to shape the stable face design, feature construction, and body proportions.\n- Character shape language: ${characterShapeLanguage}\n`
    : ''
  const filledBgs = (backgrounds || []).filter((b) => b.description && b.description.trim())
  const eraBlock = filledBgs.length > 0
    ? `\nEra and Setting Context: ${filledBgs.map((b) => b.description.trim()).join('; ')}.\n`
    : ''
  const priorBlock = priorAuthoritySummary
    ? `\nExisting project authority prior for this same character:\n${priorAuthoritySummary}\n- Preserve richer approved biometric authority unless new owned evidence is slot-specific enough to justify replacement.\n- If the prior is stable but generic shorthand, expand it into slot-specific biometric detail rather than repeating the shorthand.\n- If the prior has already collapsed into a generic or shared cast template, do not treat it as a trusted differentiator. Leave unsupported slots sparse for review.\n- Do not repair unresolved slots with generic beauty wording.\n`
    : ''
  const peerBlock = peerIdentitySummary
    ? `\nOther principal characters already grounded in this project:\n${peerIdentitySummary}\n- Use these only to avoid cross-character template collapse.\n- Do not copy or lightly paraphrase another character's slot signature.\n`
    : ''
  const slotTargets = Array.isArray(targetSlots) ? targetSlots.filter(Boolean) : []
  const slotTargetBlock = slotTargets.length > 0
    ? `\nRepair only these target slots when supported: ${slotTargets.join(', ')}.\nFor every untargeted or unsupported slot, return an empty string or [] rather than elaborating.\n`
    : ''

  return `You are repairing a flattened character biometric description for "${name}".

Return JSON that matches the schema exactly.

Evidence summary:
${evidenceSummary || '- No extra evidence summary was provided.'}

Return slot-specific biometric hints only:
${buildBiometricRecoveryFieldGuide(slotTargets)}
${slotTargetBlock}

Rules:
- Generic-only wording is invalid. Phrases like "delicate features", "soft, rounded face", or "light and compact build" cannot stand alone without slot-specific detail.
- Do not emit contradictory age strings such as "young adult young adult; child".
- Use character-owned evidence and prior approved identity authority. Do not borrow details from other characters.
- Preserve richer prior identity detail unless current owned evidence clearly contradicts it.
- If owned evidence is weak, do not fill the gap with a shared beauty-template default. Preserve this character's own approved authority or leave the slot empty for review.
- Rich but same is invalid. Two principal characters should not resolve to the same face/eye/brow/nose-mouth/body signature unless owned evidence explicitly supports that similarity.
- Semantic sameness is invalid too. Changing "rounded-soft" to "soft rounded" or "delicate compact" to "petite light build" does not count as differentiation.
- Sibling resemblance is allowed as one shared family trait, but do not reuse the whole face/maturity/body/silhouette/palette stack.
- If the character is low-evidence recurring-main, preserve any safe maturity, body-frame, silhouette, or palette-family floor that helps separate the cast; label unsupported slots by returning empty values rather than inventing.
- If the current prior is generic shorthand, expand it into slot-specific detail instead of repeating generic beauty wording.
- Do NOT fabricate slot differences merely to avoid overlap. If a differentiating slot is unsupported, leave it empty for review.
- The final prose description will be derived from these slots downstream. Do not optimize for a generic polished sentence; optimize for slot-specific identity authority.
- Keep every slot value short and slot-like. Prefer 4-10 words per string.
- distinctiveMarkers should contain at most 2 short items.

${shapeHintBlock}${eraBlock}${priorBlock}${peerBlock}
Character-scoped script excerpt:
"""
${scriptContext}
"""`
}

export function buildRecurringMainProposalPrompt(name, scriptContext, evidenceSummary = '', customStyleDescription = '', backgrounds = [], priorAuthoritySummary = '', peerIdentitySummary = '') {
  const characterShapeLanguage = extractCharacterShapeLanguage(customStyleDescription)
  const shapeHintBlock = characterShapeLanguage
    ? `\nReference character design language hint:\n- Use this only to shape style-default design options for face language, silhouette, palette, and expression baseline.\n- Do not copy a specific person or exact costume.\n- Character shape language: ${characterShapeLanguage}\n`
    : ''
  const filledBgs = (backgrounds || []).filter((b) => b.description && b.description.trim())
  const eraBlock = filledBgs.length > 0
    ? `\nEra and Setting Context: ${filledBgs.map((b) => b.description.trim()).join('; ')}.\n`
    : ''
  const priorBlock = priorAuthoritySummary
    ? `\nExisting approved prior authority:\n${priorAuthoritySummary}\n- Treat this as prior approved bible context, not as mandatory truth when it is clearly weak or generic.\n`
    : ''
  const peerBlock = peerIdentitySummary
    ? `\nOther principal characters for differentiation only:\n${peerIdentitySummary}\n- Use these only to avoid same-face and same-silhouette collapse.\n`
    : ''

  return `You are generating proposal-mode style-default options for a low-evidence recurring main character named "${name}".

Return JSON that matches the schema exactly.

Proposal rules:
- Generate 2 or 3 options only.
- These are style-default design proposals, not grounded facts and not approved canon.
- Preserve grounded facts and approved continuity-critical anchors from evidence and prior context.
- Unknowns must stay unknown; do not hallucinate plot facts.
- Differentiate proposals across face language, silhouette family, palette family, or expression baseline.
- Sibling resemblance may be lightly preserved, but do not collapse into the same face template as another principal character.
- Do not reuse another principal character's full biometric/styling stack.
- Keep each option compact and production-usable.

Evidence summary:
${evidenceSummary || '- No extra evidence summary was provided.'}
${eraBlock}${priorBlock}${peerBlock}${shapeHintBlock}
Script excerpt:
"""
${scriptContext}
"""`
}

export function buildCreativeStylingGenerationPrompt(generationContext = {}) {
  const character = generationContext?.character && typeof generationContext.character === 'object'
    ? generationContext.character
    : {}
  const designBrief = generationContext?.designBrief && typeof generationContext.designBrief === 'object'
    ? generationContext.designBrief
    : {}
  const castContrastBrief = generationContext?.castContrastBrief && typeof generationContext.castContrastBrief === 'object'
    ? generationContext.castContrastBrief
    : {}
  const draftHints = Array.isArray(generationContext?.draftHints) ? generationContext.draftHints : []
  const priorDraftHints = Array.isArray(generationContext?.priorDraftHints) ? generationContext.priorDraftHints : []
  const contextHints = Array.isArray(generationContext?.contextHints) ? generationContext.contextHints : []
  const candidateHints = Array.isArray(generationContext?.candidateHints) ? generationContext.candidateHints : []
  const compactMode = Boolean(generationContext?.compactMode)
  const limitText = (value = '', maxChars = 96) => {
    const text = String(value || '').trim().replace(/\s+/g, ' ')
    if (!text) return ''
    if (text.length <= maxChars) return text
    return `${text.slice(0, Math.max(8, maxChars - 3)).trim()}...`
  }
  const limitList = (values = [], maxItems = 3, maxChars = 96) =>
    (Array.isArray(values) ? values : [])
      .map((entry) => limitText(entry, maxChars))
      .filter(Boolean)
      .slice(0, maxItems)
  const compactKnownSlots = {
    hair_axis: limitText(character?.knownSlots?.hair_axis || '', compactMode ? 80 : 120),
    garment_silhouette_axis: limitText(character?.knownSlots?.garment_silhouette_axis || '', compactMode ? 80 : 120),
    palette_family: limitText(character?.knownSlots?.palette_family || '', compactMode ? 64 : 96),
    invariant_design_notes: limitText(character?.knownSlots?.invariant_design_notes || '', compactMode ? 64 : 96),
    removable_layer_notes: limitList(character?.knownSlots?.removable_layer_notes || [], compactMode ? 1 : 2, compactMode ? 56 : 80),
    variant_notes: limitList(character?.knownSlots?.variant_notes || [], compactMode ? 1 : 2, compactMode ? 56 : 80),
  }
  const unknownStylingSlots = Array.isArray(character?.unknownStylingSlots)
    ? character.unknownStylingSlots.filter(Boolean)
    : []
  const tier = String(character?.tier || '').trim().toUpperCase()
  const candidateRangeText = compactMode ? 'exactly 1' : '1 to 2'
  const outputFieldGuide = compactMode
    ? '- Keep all schema field names exactly as required.\n- Use very short phrases only.'
    : `- proposal_id: unique id string
- candidateKind: one of concept_draft, design_default_candidate, style_default_candidate, contrastive_design_candidate, weak_hint_candidate
- reviewSummary: short UI-facing summary
- detailText: richer styling concept text
- hairAxis: stable hair concept
- garmentSilhouetteAxis: base garment or silhouette concept
- paletteFamily: palette family text
- invariantDesignNotes: persistent motif/note text
- removableLayerNotes: array of removable layer notes
- variantNotes: array of variant notes
- rationaleEn: one-line design-intent rationale`
  const inputPayload = {
    character: {
      id: String(character?.id || '').trim(),
      name: String(character?.name || '').trim(),
      tier: tier || 'C',
      knownSlots: compactKnownSlots,
      lockedKnownFacts: limitList(character?.lockedKnownFacts || [], compactMode ? 1 : 2, compactMode ? 64 : 84),
      unknownStylingSlots,
    },
    hints: {
      draftHints: limitList(draftHints, compactMode ? 1 : 2, compactMode ? 56 : 84),
      priorDraftHints: limitList(priorDraftHints, compactMode ? 1 : 2, compactMode ? 56 : 84),
      contextHints: limitList(contextHints, compactMode ? 1 : 2, compactMode ? 56 : 84),
      candidateHints: limitList(candidateHints, compactMode ? 1 : 2, compactMode ? 56 : 84),
    },
    designBrief: {
      genreWorldTone: limitText(designBrief?.genreWorldTone || '', compactMode ? 64 : 96),
      rolePersonalityHints: limitList(designBrief?.rolePersonalityHints || [], compactMode ? 1 : 2, compactMode ? 40 : 56),
      sceneContextHints: limitList(designBrief?.sceneContextHints || [], compactMode ? 1 : 2, compactMode ? 40 : 56),
      styleFamily: limitText(designBrief?.styleFamily || '', compactMode ? 48 : 64),
    },
    castContrastBrief: {
      mode: String(castContrastBrief?.mode || 'generic_diversity_if_unknown').trim(),
      avoidOverlapsWith: (Array.isArray(castContrastBrief?.avoidOverlapsWith) ? castContrastBrief.avoidOverlapsWith : [])
        .slice(0, 1)
        .map((entry) => ({
          name: limitText(entry?.name || '', 40),
          stylingSignature: limitText(entry?.stylingSignature || '', compactMode ? 44 : 68),
        })),
    },
    rules: {
      doNotInferBiometricAgeFromRelation: true,
      doNotGenerateAgeImpression: true,
      doNotWriteOfficialAuthority: true,
      generateReviewOnlyCandidates: true,
      compactMode,
    },
  }
  return `You generate review-only creative styling proposals for sparse-script characters.
You must preserve all locked known facts.
You may creatively fill only unknown styling slots.
Your output is not official canon and must not claim factual evidence.
Return structured JSON only.

Return JSON that matches the schema exactly.

Input:
${JSON.stringify(inputPayload)}

Rules:
- Generate ${candidateRangeText} styling candidates.
- Phase 1 generates styling candidates only. Never generate fullCharacter candidates.
- Treat knownSlots and lockedKnownFacts as preserve-only locked facts.
- Treat hints (draftHints/priorDraftHints/contextHints/candidateHints) as non-authoritative design context that may be used, revised, or ignored.
- Each candidate should include hairAxis, garmentSilhouetteAxis, and paletteFamily or invariantDesignNotes when possible.
- Avoid placeholders such as "Styling unobserved.", "unknown", "unspecified", "generic outfit".
- Do not infer age or maturity from sister/older sister/relation/role/name.
- Do not emit age_impression, maturityBand, ageBand, or equivalent age fields.
- Do not claim creative defaults are script-grounded facts.
- Keep removableLayerNotes separate from base styling concepts.
- Keep variantNotes separate from base styling concepts.
- Separate cast silhouettes/palettes to reduce same-style collapse when possible.
- Return concise JSON with short phrases; avoid full sentences unless necessary.
- Keep each field concise and deterministic.
- Keep reviewSummary <= 10 words.
- Keep detailText <= 16 words.
- Keep rationaleEn <= 5 words.${compactMode ? '\n- In compact mode, keep rationaleEn minimal and keep removableLayerNotes/variantNotes to at most one short item each.' : ''}

Output field guide:
${outputFieldGuide}`
}

export function buildContrastiveBiometricRecoveryPrompt(
  name,
  scriptContext = '',
  currentBiometric = '',
  currentBase = '',
  evidenceSummary = '',
  peerName = '',
  peerBiometric = '',
  peerBase = '',
  customStyleDescription = '',
  backgrounds = [],
  priorAuthoritySummary = '',
  targetSlots = []
) {
  const characterShapeLanguage = extractCharacterShapeLanguage(customStyleDescription)
  const shapeHintBlock = characterShapeLanguage
    ? `\nReference character design language hint:\n- Use this only to shape the stable face design, feature construction, and body proportions.\n- Character shape language: ${characterShapeLanguage}\n`
    : ''
  const filledBgs = (backgrounds || []).filter((b) => b.description && b.description.trim())
  const eraBlock = filledBgs.length > 0
    ? `\nEra and Setting Context: ${filledBgs.map((b) => b.description.trim()).join('; ')}.\n`
    : ''
  const priorBlock = priorAuthoritySummary
    ? `\nExisting project authority prior for this same character:\n${priorAuthoritySummary}\n- Preserve richer approved biometric authority unless owned evidence is slot-specific enough to justify replacement.\n- If the prior is stable but generic shorthand, expand it into slot-specific biometric detail instead of repeating the shorthand.\n- If the prior has already collapsed into a generic or shared cast template, do not preserve it as a trusted differentiator.\n`
    : ''
  const slotTargets = Array.isArray(targetSlots) ? targetSlots.filter(Boolean) : []
  const slotTargetBlock = slotTargets.length > 0
    ? `\nRepair only these target slots when supported: ${slotTargets.join(', ')}.\nFor every untargeted or unsupported slot, return an empty string or [] rather than elaborating.\n`
    : ''

  return `You are repairing shared biometric template collapse for "${name}".

Return JSON that matches the schema exactly.

Current character biometric draft:
- biometric: ${currentBiometric || '(empty)'}
- base: ${currentBase || '(empty)'}

Owned evidence summary:
${evidenceSummary || '- No extra evidence summary was provided.'}

Peer character to contrast against:
- peer name: ${peerName || '(none)'}
- peer biometric: ${peerBiometric || '(empty)'}
- peer base: ${peerBase || '(empty)'}

Return slot-specific biometric hints only:
${buildBiometricRecoveryFieldGuide(slotTargets)}
${slotTargetBlock}

Rules:
- Rich but same is invalid. The current character must not resolve to the same face/eye/brow/nose-mouth/body template as the peer character.
- Do not copy or lightly paraphrase the peer biometric.
- Keep delicate specificity if it fits the current character, but differentiate the slot values themselves.
- Treat semantic paraphrases as overlap: rounded-soft/soft round/gentle round are one family; petite/light delicate/compact are one family; wide-set/open/large round eyes are one family unless the construction truly differs.
- For sibling pairs, keep only partial resemblance. At least two of face structure, maturity, body frame, silhouette, and palette family should remain meaningfully distinct.
- Generic-only wording is invalid. Phrases like "delicate features", "soft, rounded face", or "light and compact build" cannot stand alone without slot-specific detail.
- Use owned evidence and prior approved authority first. If they are weak, refine within the current character's own base/style context rather than collapsing into a shared beauty template.
- If the peer already uses a rounded-soft / wide-set / thin-brow / tiny-nose / delicate-build stack, do not reuse that exact stack here without strong owned evidence.
- When the current prior is generic shorthand, expand it into a different slot-specific signature rather than lightly rephrasing the peer or the shorthand.
- Do NOT fabricate a new slot value merely to differ from the peer. If the owned evidence is unresolved, keep the slot sparse and let the caller review it.
- Do not emit contradictory age strings.
- The final prose description will be derived from these slots downstream. Do not optimize for generic polished beauty wording.
- Keep every slot value short and slot-like. Prefer 4-10 words per string.
- distinctiveMarkers should contain at most 2 short items.

${shapeHintBlock}${eraBlock}${priorBlock}
Character-scoped script excerpt:
"""
${scriptContext}
"""`
}

export function buildDescriptionPrompt(name, scriptContext, customStyleDescription = '', backgrounds = []) {
  const characterShapeLanguage = extractCharacterShapeLanguage(customStyleDescription)
  const shapeHintBlock = characterShapeLanguage
    ? `
Reference character design language hint:
- Use this as inspiration for face design, proportions, hair massing, silhouette language, and clothing shape treatment only.
- Do NOT copy a specific person or exact costume from the reference.
- Character shape language: ${characterShapeLanguage}
`
    : ''
  const filledBgs = (backgrounds || []).filter(b => b.description && b.description.trim())
  const eraBlock = filledBgs.length > 0
    ? `
Era and Setting Context: ${filledBgs.map(b => b.description.trim()).join('; ')}. Infer clothing, materials, and accessories appropriate for this era and setting.
`
    : ''

  return `You are an art director for an animated production. Based on the following Korean script excerpt, describe the character "${name}"'s physical appearance in English as a canonical base package plus optional activation-ready variants.

FIELD 1 – biometric_description_en (immutable biological traits, 1-2 sentences):
- Include ONLY: facial bone structure, facial features (eye/nose/lip shape), race/ethnicity, base skin tone, eye color, approximate age range, skeletal frame size and height, and overall visual impression.
- STRICTLY EXCLUDE: any hair attributes (color, length, texture, style), body weight/muscle mass, clothing, accessories.
- The final biometric description must explicitly cover face geometry, eye construction, brow description, nose/mouth treatment, body/frame proportions, and one normalized age band.
- Generic shorthand like "delicate features", "soft, rounded face", or "light and compact build" is invalid unless those slot-specific details are already present.

FIELD 2 — base_styling_core_en (canonical mutable default, 1-2 sentences):
- Include ONLY the neutral, persistent default look that should survive across the story: hairstyle, base outfit, accessories, makeup, and default body condition if they are stable.
- Hair is almost always a base anchor and should usually be explicit. Include stable silhouette cues. Include footwear only when it behaves like a stable, visible default rather than a one-off detail.
- Use recurrence and majority presence as the threshold: base should reflect what stays true across multiple scenes or the dominant recurring default, not a single vivid sentence.
- A single strong line about a coat/cardigan/jacket is NOT enough to move outerwear into the base or the default outfit state.
- Keep the base specific enough to anchor the character across shots. If stable in the excerpt, include default footwear, whether outerwear is normally absent or present, basic silhouette, and basic hair layering/length.
- STRICTLY EXCLUDE temporary outerwear, removable scene-specific layers, weather gear, momentary styling changes, and any item that appears only in a subset of scenes unless it is clearly the lasting default.
- If the evidence is ambiguous, prefer a weaker/sparser base over an overcommitted wrong base.

FIELD 3 — styling_description_en:
- Mirror FIELD 2 exactly for backward compatibility. Do not add extra detail that is not present in base_styling_core_en.

FIELD 4 — removable_layers:
- Return an array of removable styling layers that should NOT pollute the canonical base.
- Typical examples: cardigan, coat, jacket, scarf, apron, hat, gloves, temporary accessory, weather-specific layer.
- Each item must contain:
  - layer_id
  - description_en
  - category
  - evidenceScenes (scene labels or short evidence references from the excerpt if available, otherwise [])

FIELD 5 — generated_variants:
- Return only activation-ready variants, not drafts.
- Create a variant ONLY when it adds a clear visual delta relative to FIELD 2 and that delta can be tied to usable activationEvidence.
- If a candidate merely repeats FIELD 2, restates the same default outfit, or only says the character is wearing the base clothes, DO NOT return it as a variant.
- A removable layer by itself is not enough to force a variant. If it is just a temporary layer with weak activation evidence, keep it in removable_layers and return [] for generated_variants.
- Promote a removable layer into a generated variant only when the excerpt supports an activation-ready state through explicit state change, subsequent carry risk, strong recurrence, or clear narrative importance.
- Each variant MUST include:
  - variant_id
  - variant_name
  - description_en
  - activationEvidence
  - evidenceScenes
  - generatedBy = "auto"
  - generationConfidence (0 to 1)
- Do NOT return description-only variants.
- If there is not enough evidence for a safe variant, return [].

Optional taxonomy field:
- default_outfit_state_en: an optional recurring default outfit state layered on top of base_styling_core_en.
- Use it only when repeated outerwear or a repeated outfit combination behaves like a common default state but should still stay separate from the canonical base.
- Use it only when a story-wide recurring default assembly appears across multiple beats/scenes as the common everyday outfit state.
- Majority recurring is a supporting signal, not a sufficient condition by itself.
- NEVER use default_outfit_state_en to absorb an explicit on/off wardrobe transition, a temporary outerwear beat, or a state that is clearly switched on and off inside the story.
- Leave it as an empty string when the excerpt does not justify a stable default outfit state.

Rules for ALL fields:
- DIRECTOR'S CALL: If the script gives few details, you as the director MUST commit to ONE specific, definitive visual choice. State it with certainty. NEVER use hedging words: "or", "maybe", "either", "could be", "possibly", "perhaps". (Wrong: "bob or long hair". Right: "shoulder-length bob".)
- Do NOT describe scene-specific actions or momentary states.
- Base must represent the story-wide canonical default, not the most visually striking local scene cue.
- Do NOT use vague phrases like "a male figure", "a female figure", "a person", or "someone".
- Each character must have a visually distinct identity point.
- Infer a plausible, period-appropriate appearance from role, era, tone, and story context when explicit details are missing.
${shapeHintBlock}${eraBlock}
Script excerpt:
"""
${scriptContext}
"""`
}

// ─── 대본 전체 분석 프롬프트 (인물 + 장소 추출) ──────────────────────────────
export function buildScriptAnalysisPrompt(script, customStyleDescription = '') {
  const characterShapeLanguage = extractCharacterShapeLanguage(customStyleDescription)
  const taxonomyRuleBlock = `
[WARDROBE TAXONOMY GUARDRAILS]
- Treat every character sheet as a four-layer taxonomy: base look, default outfit state, removable layers, and activation-ready variants.
- base_styling_core_en must describe the story-wide canonical identity anchor. Hair should almost always be explicit in the base. Stable silhouette cues belong in the base. Shoes belong in the base only when they are a stable, visible default across multiple scenes or the dominant recurring default.
- Use recurrence and majority presence as the threshold for base/default decisions. A single vivid line is not enough to move an item into the base.
- Outerwear should default to removable_layers. A single strong mention of a coat, cardigan, jacket, scarf, or similar layer must not promote it into the base or the default outfit state by itself.
- default_outfit_state_en is allowed only for a story-wide recurring default assembly layered on top of the base. It must never absorb an explicit on/off wardrobe transition or any state that is toggled inside the story.
- generated_variants must be activation-ready only. Promote a removable layer into a variant only when there is explicit state change plus carry risk, strong recurrence, or clear narrative importance. Carry-only wording or one-off scene wording is not enough.
`
  const shapeHintBlock = characterShapeLanguage
    ? `${taxonomyRuleBlock}\n\n[참조 스타일의 캐릭터 조형 힌트]\n- 아래 캐릭터 스타일 힌트는 얼굴형, 눈매, 머리 덩어리 처리, 비율감, 실루엣, 의상 형태감에만 참고해라.\n- 특정 인물이나 특정 의상을 그대로 복제하지는 마라.\n- 캐릭터 스타일 힌트: ${characterShapeLanguage}`
    : taxonomyRuleBlock

  return `다음 대본을 분석하여 등장인물, 장소, 주요 소품을 추출해줘.

규칙:
- 대본에 명시적으로 나오는 인물만 추출. 추측으로 추가하지 마.
- 개인 이름뿐 아니라 중요한 집단이나 무명 인물(이스라엘 백성, 제자들, 엄마 등)도 추출.
- 단, 대본에 전혀 언급되지 않은 인물은 절대 추가하지 마.
- 각 인물의 외형을 canonical base와 activation-ready variant bundle로 구조화하여 영문으로 묘사해줘:
  · biometric_description_en — 불변 생체 특성만 (1~2문장):
    얼굴 골격, 이목구비(눈·코·입 형태), 인종, 기본 피부톤, 눈동자 색, 나이대, 골격 크기와 키, 전반적 인상.
    ※ 머리카락(색·길이·모질·스타일) 절대 포함 금지.
    ※ 체중·근육량 등 가변 신체 상태, 의상, 악세서리 절대 포함 금지.
  · base_styling_core_en — story-wide canonical default styling (1~2문장):
    모든 헤어 속성 + 가장 지속적이고 중립적인 기본 의상/악세서리/메이크업/기본 체형 상태만 포함.
    ※ 장면 사이 드리프트를 막을 만큼은 구체적이어야 한다. 안정적으로 유지되는 경우 신발, 기본 겉옷 유무, 실루엣, 기본 헤어 레이어/길이도 포함하라.
    ※ 가디건, 코트, 임시 겉옷, 장면 전용 스타일링은 base에 넣지 마라.
    ※ 애매하면 과하게 단정하지 말고 더 희소한 base를 택해라.
  · styling_description_en — base_styling_core_en을 그대로 복제한 legacy mirror.
  · removable_layers — base에 들어가면 안 되는 removable styling layer 배열.
    예: cardigan, coat, jacket, scarf, apron, hat, temporary accessory.
  · generated_variants — activation-ready variant 배열.
    base 대비 명확한 시각적 delta가 있고, 그 delta를 activationEvidence로 실제 장면에 연결할 수 있을 때만 만들어라.
    base를 다시 말한 variant, 기본 의상 재진술, "기본 옷을 입고 있다" 수준의 설명은 variant로 만들지 마라.
    removable layer가 있다는 이유만으로 variant를 만들지 마라. 임시 겹옷이고 activationEvidence가 약하면 removable_layers에만 남기고 generated_variants는 빈 배열로 둬라.
    각 variant는 description_en만 있으면 안 되고, activationEvidence + evidenceScenes + generatedBy + generationConfidence를 반드시 함께 가져야 한다.
    안전한 evidence가 없으면 빈 배열을 반환해라.
  · 모든 필드에서 특정 장면의 행동(타고 있다, 들고 있다 등)은 절대 포함하지 마라.
  · 캐릭터 시트 base는 어떤 장면에서든 재사용 가능한 neutral canonical default여야 한다.
  · 대본에 직접 외형 단서가 적더라도, 시대/역할/분위기/맥락에 맞춰 구체적이고 일관된 외형을 합리적으로 추론해라.
  · "a male figure", "a female figure", "a person"처럼 모호한 표현으로 끝내지 마라.
  · 인물마다 서로 구분되는 외형 포인트가 반드시 있어야 한다.
  · [DIRECTOR'S CALL] 대본에 정보가 부족할 경우, 감독으로서 단 하나의 확정적 형태를 결정하고 단언하라. "or", "maybe", "either", "could be", "possibly"처럼 모호한 단어나 선택지 표현을 절대 사용하지 마라. (예: "bob or long hair" (X) → "shoulder-length bob hair" (O))
- emotions_detected: 인물이 대본에서 표현하는 감정 배열. neutral은 항상 포함. 다음 값만 허용: neutral, happy, sad, surprised, angry, serene, worried, tense
- places: 대본의 장면이 벌어지는 장소. 이름이 없으면 상황 묘사 형태로 (예: 도넛가게 내부). description_en에 영문 시각적 묘사.
- props: 이야기 전개상 중요도가 높거나 여러 장면에 반복 등장하는 사물만 추출:
  · 손에 드는 소품(성경, 편지, 지팡이, 잔 등), 이동수단(배, 마차, 기차), 상징 구조물(언덕의 집, 마을 시계탑 등) 포함.
  · 배경의 일반 테이블, 길, 하늘 같은 공통 환경 요소는 제외.
  · prop_id는 prop_001, prop_002 형식. asset_type은 "prop" / "vehicle" / "structure" 중 하나.
  · description_en: 소품의 외형을 영문으로 구체적으로 묘사. [DIRECTOR'S CALL] 정보가 부족하면 맥락에 맞게 확정적으로 결정하라. "or", "maybe", "could be" 등 모호한 선택지 표현 절대 금지.
  · visual_content: 사진, 거울, 편지 등 내부 이미지/텍스트를 가지는 액자식 소품의 경우 그 내용을 영문으로 단언하여 묘사 (예: "A portrait photo of an elderly woman in her 60s, black-and-white"). 해당 없으면 빈 문자열.
  · 소품이 없으면 빈 배열 반환.${shapeHintBlock}

대본:
${script}`
}

// ─── 장면 분할 프롬프트 ───────────────────────────────────────────────────────
export function buildSceneSplitPrompt(blocks, characters, locations, backgrounds = []) {
  const numberedBlocks = blocks.map((b, i) => `[${i}] ${b}`).join('\n')
  const filledBgs = (backgrounds || []).filter(b => b.description && b.description.trim())
  const worldviewBlock = filledBgs.length > 0
    ? `\n[WORLDVIEW CONTEXT]: ${filledBgs.map(b => b.description.trim()).join('; ')}. visual_prompt_seed를 작성할 때 건축물, 환경, 무명 엑스트라의 복장은 이 세계관에 반드시 맞춰야 한다. 단, 아래 인물 목록에 명시된 Named Character의 복장 설명은 항상 이 세계관 컨텍스트에 우선한다.\n`
    : ''
  return `다음 대본(블록 번호가 매겨진 형태)을 이미지 1장으로 표현 가능한 장면 단위로 분할해줘.

[블록 인덱스 규칙]
- 대본은 아래와 같이 [0], [1], [2]... 번호로 나뉜 블록 배열로 제공된다.
- 각 장면에 start_block_index와 end_block_index(포함)를 정수로 반환하라.
- 모든 블록이 정확히 하나의 장면에 속해야 한다. 누락이나 중복 없이 0부터 ${blocks.length - 1}까지 빠짐없이 커버하라.
- 첫 장면의 start_block_index는 반드시 0이어야 한다.
- 마지막 장면의 end_block_index는 반드시 ${blocks.length - 1}이어야 한다.

[시네마틱 장면 분할 4원칙]
1. 시각적 초점 전환: 피사체(Subject)나 공간(Setting)이 달라지면 새 장면.
2. 액션 비트(Action Beat): 단일 이미지로 포착되는 행동·사건 단위로 분할. 한 컷에 너무 많은 사건이 겹치면 분할.
3. 단일 프레임 정보량: 한 이미지로 이해 불가능한 서술은 나눠라. 단, 불필요하게 잘게 쪼개지 마라.
4. 맥락 보존: 연속된 블록이 같은 장소·시간·분위기면 굳이 분할하지 말고 하나의 장면으로 통합하라.

[유령 캐릭터(Ghost Character) 렌더링 방지]
- characters 배열에는 이 장면에서 물리적으로 화면 공간을 실제 차지하며 직접 행동하는 Named Character만 포함하라.
- 다음은 무조건 제외한다: 누군가의 대사 속에 단순 언급된 인물, 소식의 대상, 기억/생각 속에만 존재하는 인물.
- 사진, TV 화면, 스마트폰, 포스터, 조각상, 홀로그램 등 극 중 매체나 사물(In-universe media/Props)의 형태로 등장하는 인물도 characters에서 제외하라. 대신 해당 객체를 props로 처리하거나, visual_prompt_seed의 subject/action에 "A framed photo of [인물] on the wall", "A TV screen showing [인물]" 형태로 묘사하라.

[회상(Flashback) 및 상상(Imagination) 연출]
- 대본에 회상·상상이 등장할 경우 말풍선·자막 합성 같은 만화적 방식은 절대 금지.
- Track A (회상 내용이 방대한 경우): "현재 생각하는 컷"과 "회상 속 과거의 컷"으로 Scene을 완전히 분할하라. 회상 컷은 별도 장면으로 분리한다.
- Track B (감정적 임팩트를 한 컷에 담는 경우): 분할하지 않고, visual_prompt_seed에 다음 시네마틱 기법을 적용하라:
  · composition: "Double exposure effect, [현재 인물] in sharp foreground focus"
  · lighting: "Background memory rendered in desaturated monochrome tones, present moment in full color"
  · mood: 현재와 과거의 감정적 긴장을 반영한 묘사

[1인칭 시점(1st-person POV) 연출]
- 인물이 편지·책·소품·화면 등을 가까이서 들여다보는 장면은 다음을 강제하라:
  · composition: "1st-person POV" 명시
  · subject: 인물의 얼굴이 아닌 '손에 들린 사물 자체'가 화면 중심이 되도록 구성 (예: "A handwritten letter held in two hands, close-up, ink slightly smeared")

[visual_prompt_seed 작성 원칙 - 이미지 생성에 직접 사용되므로 구체적으로]
영문 4~6문장으로 작성. subject(주인공/핵심 대상), action(동작·자세·표정), lighting(조명·색온도), composition(앵글·프레이밍), mood(감정적 분위기)를 자연스러운 영문 단락으로 기술하라.
예: "A weathered fisherman in a torn blue robe kneels on wet sand, head bowed, hands clasped in prayer. Soft golden dawn light from the right casts long warm shadows across the shore. Low-angle medium shot with the figure centered, calm lake and reeds behind. Humble and reverent atmosphere, quiet morning stillness."

추가 원칙:
1. "이 장면의 주인공은 누구이고 핵심 행동은 무엇인가"를 먼저 결정하고, 카메라를 그것에 집중시켜라.
2. 화면을 인물로 가득 채우지 마라. 배경과 여백으로 숨 쉴 공간을 확보하라.
3. 누군가가 어떤 것에 대해 "말하는" 장면이면, 화자가 아니라 말의 내용을 시각화하라.
4. 연속된 장면에서 맥락이 바뀌지 않았다면 이전 장면의 주요 요소(탈것, 소품, 위치)를 유지하라.
5. 위의 [유령 캐릭터], [회상/상상], [1st-person POV] 규칙은 해당 상황이 감지될 때마다 반드시 적용하라.

[summary]
한국어로 이 장면의 핵심 내용을 한 줄로 요약.

확정된 인물 목록: ${JSON.stringify(characters.map(c => ({
  name: c.name,
  biometric: c.biometric_description_en || c.description || '',
  styling:   c.styling_description_en   || '',
})))}
확정된 장소 목록: ${JSON.stringify(locations.map(l => ({ name: l.name, description: l.description })))}
${worldviewBlock}
대본 블록 (총 ${blocks.length}개):
${numberedBlocks}`
}

// ─── 장소 설명 생성 프롬프트 ─────────────────────────────────────────────────
export function buildLocationPrompt(name, fullScript) {
  return `You are an art director for an animated production. Based on the following Korean script, describe the location "${name}" visually in English for use as an image generation prompt. Even if the exact location name does not appear literally, infer from context clues (e.g. if the script mentions donuts or a bakery, describe what that kind of shop would look like). Be specific and concise (2-3 sentences): architectural style, interior or exterior, lighting, colors, atmosphere, and any distinctive visual details.

Full script:
"""
${fullScript}
"""

Respond with ONLY the English visual description, no introductory text.`
}

// ─── 캐릭터 시트 생성 프롬프트 ───────────────────────────────────────────────
const EMOTION_EN = {
  neutral:   'neutral calm expression, relaxed facial muscles, steady gaze',
  happy:     'joyful happy expression, bright smile, softened eyes',
  sad:       'sad sorrowful expression, downcast eyes, subtly lowered mouth corners',
  surprised: 'surprised shocked expression, widened eyes, slightly parted lips',
  angry:     'angry frustrated expression, furrowed brows, tight jaw',
  serene:    'serene peaceful expression, gentle closed-eye smile, softened brow line',
  worried:   'worried expression, knitted brows, searching eyes, lightly pressed lips',
  tense:     'tense uneasy expression, alert eyes, taut jaw, restrained mouth',
}

// variantDescription: 비어있으면 Base 시트 생성, 값이 있으면 IDENTITY ANCHOR + STATE OVERRIDE 구조로 배리언트 시트 생성
export function buildSheetPrompt(character, emotions, styleId, customStyleDescription = '', customPalette = [], variationToken = '', backgrounds = [], variantDescription = '') {
  const count = emotions.length

  // 스타일 섹션: STYLE_PROMPTS_FULL 사용
  // custom 스타일의 경우 캐릭터 시트 전용으로 두 구절을 교체:
  //   "(5) character proportions and facial style" → 아트 스타일 관습(눈 크기 비율, 선 부드러움) 으로 한정
  //   "Maintain perfect visual consistency" → "Maintain consistent rendering technique" 으로 완화
  // 이 두 구절이 아래 헤어 금지 지시를 덮어쓰는 핵심 원인이었음
  const baseStyle = styleId === 'custom'
    ? STYLE_PROMPTS_FULL.custom
        .replace('(5) character proportions and facial style', '(5) facial rendering conventions of the art style (the style\'s eye size norms, feature softness or sharpness, proportion ratios as defined by the artistic style — NOT specific features of any person in the reference image)')
        .replace('Maintain perfect visual consistency with the reference across all generated images.', 'Maintain consistent rendering technique with the reference.')
    : (STYLE_PROMPTS_FULL[styleId] ?? STYLE_PROMPTS_FULL.custom)

  const styleSection = styleId === 'custom'
    ? [
        baseStyle,
        customStyleDescription ? `Additional style notes from art director: ${customStyleDescription}` : null,
      ].filter(Boolean).join('\n\n')
    : baseStyle
  const paletteRule = styleId === 'custom' && customPalette.length > 0
    ? `PALETTE USAGE RULES:
- Use these palette anchors for overall rendering mood and material harmony: ${customPalette.join(', ')}.
- Apply the palette to the image as a whole, but do NOT rotate costume colors panel by panel just to showcase more palette colors.
- The palette is style guidance, not a reason to recolor the same shirt, robe, coat, scarf, or armor differently across expressions.`
    : ''
  const variationRule = variationToken
    ? `FRESH VARIATION RULES:
- This is a regeneration request. Keep the same core character identity from the Appearance description, but produce a noticeably fresh visual variant.
- Allow variation in facial nuance, hairstyle arrangement, garment detailing, and silhouette rhythm while preserving recognizability.
- Do NOT simply redraw the previous result with tiny changes. Create a new appealing variant within the same identity family.
- Variation token: ${variationToken}`
    : ''
  const filledBgs = (backgrounds || []).filter(b => b.description && b.description.trim())
  const eraRule = filledBgs.length > 0
    ? `ERA STYLING CONTEXT:
- This story takes place in the following era/setting: ${filledBgs.map(b => b.description.trim()).join('; ')}.
- The character's clothing, accessories, and props must be consistent with this era.
- The Appearance description always takes final priority over this era context.`
    : ''

  // 헤어·의상 금지 블록: appearanceBlock 바로 앞에 위치 — 모델이 캐릭터를 그리는 컨텍스트에서 직접 읽도록
  // (styleSection에 두면 거리가 멀어 주의가 희석됨)
  // 배리언트 적용 여부와 무관하게 참조 이미지의 헤어·의상은 항상 텍스트 지시에 우선순위를 양보해야 함
  const hairLock = styleId === 'custom'
    ? `[REFERENCE IMAGE CONSTRAINT — READ BEFORE RENDERING]
The reference image governs art style (line quality, shading, color treatment) only.
- Hair (shape, color, length, style) and clothing must come EXCLUSIVELY from the character description below.
- Do NOT carry over any hairstyle, hair color, hair length, or clothing items from the reference image.
- Hair rendering texture (stroke style, highlights, sheen) may follow the art style of the reference image.`
    : null

  // 배리언트 시트 생성 시: 3단 Cascading Override 구조 사용 (biometric + baseStyling + variantOverride)
  // Base 시트 생성 시: biometric + styling 결합 (완전한 캐릭터 묘사)
  const biometric = getCharacterSheetApprovedBiometricProse(character)
  const baseStyling = getCharacterSheetApprovedStylingProse(character)
  const principleState = character?.characterSheetPrincipleState || {}
  const lockProfile = principleState?.lockProfile || {}
  const referenceInfluencePolicy = principleState?.referenceInfluencePolicy || {}
  const castContrastProfile = principleState?.castContrastProfile || {}
  const canUseSheetPrinciples = Boolean(biometric || baseStyling || variantDescription)
  const principleLines = canUseSheetPrinciples ? [
    lockProfile?.silhouetteBodyFrame?.silhouetteFamily || lockProfile?.silhouetteBodyFrame?.bodyFrame
      ? `- Lock silhouette/body frame: ${[lockProfile?.silhouetteBodyFrame?.silhouetteFamily, lockProfile?.silhouetteBodyFrame?.bodyFrame].filter(Boolean).join('; ')}.`
      : '',
    lockProfile?.relativeScale ? `- Lock relative scale / maturity impression: ${lockProfile.relativeScale}.` : '',
    lockProfile?.paletteFamily ? `- Lock palette family: ${lockProfile.paletteFamily}.` : '',
    lockProfile?.restExpressionBaseline ? `- Lock rest expression baseline: ${lockProfile.restExpressionBaseline}.` : '',
    referenceInfluencePolicy?.mode ? '- Treat any custom reference image as a style constraint, never as a face-copy source.' : '',
    Array.isArray(referenceInfluencePolicy?.precedence) && referenceInfluencePolicy.precedence.length > 0
      ? `- Precedence: ${referenceInfluencePolicy.precedence.join(' > ')}.`
      : '',
    Number.isInteger(castContrastProfile?.minimumDistinctAxes)
      ? `- Preserve cast contrast. Do not collapse this character below ${castContrastProfile.minimumDistinctAxes} distinct cast-level axes when peers exist.`
      : '',
  ].filter(Boolean) : []
  const principleBlock = principleLines.length > 0
    ? `[CHARACTER SHEET PRINCIPLES]
${principleLines.join('\n')}`
    : ''
  const appearanceBlock = variantDescription
    ? `[BIOMETRIC IDENTITY]: ${biometric}
[BASE STYLING]: ${baseStyling}
[VARIANT OVERRIDE]: ${variantDescription}
[CRITICAL MERGE RULE]: The [VARIANT OVERRIDE] is a partial update. Apply it strictly for elements it explicitly mentions. For any styling element (hair color, hairstyle, clothing item, accessory, makeup) NOT explicitly mentioned in the [VARIANT OVERRIDE], retain the description from [BASE STYLING] — never leave those elements undefined. The [BIOMETRIC IDENTITY] is absolute and immutable.`
    : `[BIOMETRIC IDENTITY]: ${biometric}
[BASE STYLING]: ${baseStyling}
Render the character with exactly the biometric identity and base styling described above. Both sections are required — do not omit clothing or hair.`

  // 감정 1개: 단일 포트레이트
  if (count === 1) {
    const emotionDesc = EMOTION_EN[emotions[0]] ?? emotions[0]
    return `${styleSection}
${paletteRule}
${variationRule}
${eraRule}

Create a single full upper body portrait illustration of the following character.

Character: ${character.name}
${hairLock ? `${hairLock}\n` : ''}${principleBlock ? `${principleBlock}\n` : ''}${appearanceBlock}
Expression: ${emotionDesc}

Requirements:
- Appearance has priority over any human subject visible in a custom reference image.
- Make this character visually distinct and individually recognizable.
- Keep clothing design and clothing colors fixed.
- Do NOT recolor the same outfit differently across retries or emotional variations.
- Full upper body portrait, centered composition
- White or neutral background
- No text or labels`
  }

  // 감정 2개 이상: 가로 시트
  const emotionDescs = emotions.map((e, i) =>
    `Panel ${i + 1}: ${EMOTION_EN[e] ?? e}`
  ).join(', ')

  return `${styleSection}
${paletteRule}
${variationRule}
${eraRule}

Create a single wide horizontal character reference sheet showing the same character in ${count} different emotional states arranged side by side in a ${count}:1 aspect ratio image.

Character: ${character.name}
${hairLock ? `${hairLock}\n` : ''}${principleBlock ? `${principleBlock}\n` : ''}${appearanceBlock}

Panels (left to right): ${emotionDescs}

Requirements:
- Appearance has priority over any human subject visible in a custom reference image.
- Make this character visually distinct and individually recognizable.
- Same character with IDENTICAL appearance (clothing, hair, face structure) in every panel
- Keep clothing design and clothing colors IDENTICAL in every panel.
- Do NOT alternate wardrobe colors across emotions, even when using a rich palette.
- Do NOT make one panel pink clothes and another panel orange clothes unless the appearance description explicitly says the outfit itself is multicolored in that exact way.
- Keep the same garment-color mapping in every panel.
- Each panel occupies exactly 1/${count} of the total image width
- Clear visual separation between panels
- Full upper body portrait orientation per panel
- White or neutral background per panel
- No text or labels`
}
