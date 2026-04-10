function createInput(field, level, owner, requiredWhen, sourceOfTruth, recommendedAction) {
  return {
    field,
    level,
    owner,
    requiredWhen,
    sourceOfTruth,
    recommendedAction,
  }
}

export const CONTINUITY_RULE_CONTRACTS = {
  'rule.photo.carrier_content': {
    ruleId: 'rule.photo.carrier_content',
    requiredInputs: [
      createInput(
        'scene.props_in_scene[propId] | scene.scenePropOverrides[propId] | scene.physical_interactions[*].target_id',
        'scene',
        'Step4',
        'when a photo carrier first enters the scene',
        'scene-local explicit prop entry',
        'Author an explicit photo entry in props_in_scene, scenePropOverrides, or a canonical physical_interactions target_id.'
      ),
      createInput(
        'scene.scenePropOverrides[propId].holder | location | locationAnchor',
        'scenePropOverride',
        'Step4',
        'when the photo carrier must be staged as held or placed',
        'scenePropOverrides',
        'Author holder or locationAnchor so the photo carrier can be staged without guessing.'
      ),
      createInput(
        'scene.scenePropOverrides[propId].visibleFace',
        'scenePropOverride',
        'Step4',
        'when the shot needs authoritative front/back face visibility',
        'scenePropOverrides',
        'Author visibleFace to lock the photo front/back orientation for this shot.'
      ),
      createInput(
        'prop.visualContentKey',
        'propMaster',
        'authoredData',
        'when the depicted photo content must stay canonically fixed',
        'prop master data',
        'Author a canonical visualContentKey for the photo asset.'
      ),
    ],
    nonAuthoritativeInputs: ['scene.text', 'scene.visualPromptSeed', 'scene.prompt'],
    unevaluableWhenMissing: true,
  },
  'rule.handheld.prop_continuity': {
    ruleId: 'rule.handheld.prop_continuity',
    requiredInputs: [
      createInput(
        'scene.props_in_scene[propId] | scene.scenePropOverrides[propId] | scene.physical_interactions[*].target_id',
        'scene',
        'Step4',
        'when the portable prop first enters or re-enters continuity',
        'scene-local explicit prop entry',
        'Author props_in_scene, scenePropOverrides, or a canonical physical interaction target_id for the portable prop entry.'
      ),
      createInput(
        'scene.scenePropOverrides[propId].holder | canonical physical interaction holder',
        'scenePropOverride',
        'Step4',
        'when the prop should continue as a handheld object across boundaries',
        'scenePropOverrides or physical_interactions',
        'Author holder state so the prop can carry forward as handheld continuity.'
      ),
      createInput(
        'scene.scenePropOverrides[propId].eventType | canonical physical_interactions',
        'scenePropOverride',
        'Step4',
        'when the prop is handed off, dropped, left, or reacquired',
        'scenePropOverrides or physical_interactions',
        'Author HANDOFF / DROP / LEAVE / ACQUIRE evidence for the continuity transition.'
      ),
      createInput(
        'scene.scenePropOverrides[propId].locationAnchor',
        'scenePropOverride',
        'Step4',
        'when the prop is set down but should remain within the same boundary',
        'scenePropOverrides',
        'Author a locationAnchor when the prop is not handheld but must remain locally present.'
      ),
    ],
    nonAuthoritativeInputs: ['scene.text', 'scene.visualPromptSeed', 'scene.prompt'],
    unevaluableWhenMissing: true,
  },
  'rule.vehicle.boundary': {
    ruleId: 'rule.vehicle.boundary',
    requiredInputs: [
      createInput(
        'scene.props_in_scene[propId] | scene.physical_interactions[*].target_id',
        'scene',
        'Step4',
        'when the vehicle first enters or re-enters a scene boundary',
        'scene-local explicit vehicle entry',
        'Author explicit vehicle entry instead of relying on carry-forward.'
      ),
      createInput(
        'scene.scenePropOverrides[propId].locationAnchor',
        'scenePropOverride',
        'Step4',
        'when the vehicle should persist within a stable scene or vehicle anchor',
        'scenePropOverrides',
        'Author a stable locationAnchor for the vehicle continuity boundary.'
      ),
      createInput(
        'prop.propClass',
        'propMaster',
        'authoredData',
        'when the asset must be validated under vehicle continuity rules',
        'prop master data',
        'Classify the prop as vehicle in authored data if it should follow vehicle boundary rules.'
      ),
    ],
    nonAuthoritativeInputs: ['scene.text', 'scene.visualPromptSeed', 'scene.prompt'],
    unevaluableWhenMissing: true,
  },
  'rule.variant.activation': {
    ruleId: 'rule.variant.activation',
    requiredInputs: [
      createInput(
        'character.variants[].activationEvidence',
        'characterVariant',
        'authoredData',
        'when a variant should activate from scene context instead of explicit assignment only',
        'character variant metadata',
        'Author activationEvidence on the variant so it can resolve authoritatively.'
      ),
      createInput(
        'scene.variant_assignments[characterId]',
        'scene',
        'Step4',
        'when the scene intentionally forces a specific variant',
        'scene-local variant assignment',
        'Author an explicit variant_assignments override for the intended character variant.'
      ),
      createInput(
        'character.base_styling_core_en',
        'characterVariant',
        'authoredData',
        'when base styling must remain a stable fallback against variant ambiguity',
        'character master data',
        'Strengthen base_styling_core_en with explicit canonical outfit anchors so the base look remains authoritative.'
      ),
    ],
    nonAuthoritativeInputs: ['scene.text', 'scene.visualPromptSeed', 'scene.prompt'],
    unevaluableWhenMissing: true,
  },
  'rule.staging.anchor': {
    ruleId: 'rule.staging.anchor',
    requiredInputs: [
      createInput(
        'scene.relation_anchors[].subject_id | relation | target_id | target_type',
        'scene',
        'Step4',
        'when a character must be staged relative to a location or vehicle anchor',
        'scene-local relation anchors',
        'Author a canonical relation_anchors entry for the character staging relationship.'
      ),
      createInput(
        'scene.relation_anchors[].anchor',
        'scene',
        'Step4',
        'when the staging needs a stable deck/pier/location anchor label',
        'scene-local relation anchors',
        'Author an anchor label such as boat_deck or pier_edge for the staging relation.'
      ),
      createInput(
        'prop.propClass',
        'propMaster',
        'authoredData',
        'when a staging target must be validated as a vehicle or prop anchor',
        'prop master data',
        'Classify the target prop correctly so staging validation can distinguish vehicle anchors from generic props.'
      ),
    ],
    nonAuthoritativeInputs: ['scene.text', 'scene.visualPromptSeed', 'scene.prompt'],
    unevaluableWhenMissing: true,
  },
  'rule.gaze.constraint': {
    ruleId: 'rule.gaze.constraint',
    requiredInputs: [
      createInput(
        'scene.camera_directive.focus_target_id',
        'cameraDirective',
        'Step4',
        'when the shot has a continuity-critical gaze or movement target',
        'camera_directive',
        'Author a canonical focus_target_id for the intended gaze or movement target.'
      ),
      createInput(
        'scene.camera_directive.focus_target_type',
        'cameraDirective',
        'Step4',
        'when the target class must be distinguished as character or prop',
        'camera_directive',
        'Author focus_target_type so gaze validation can resolve the target category authoritatively.'
      ),
      createInput(
        'scene.relation_anchors[] | scene.physical_interactions',
        'scene',
        'Step4',
        'when the shot needs structured gaze or movement continuity support beyond a focus target',
        'relation_anchors or physical_interactions',
        'Author relation_anchors (looks_at / moves_toward) and canonical physical_interactions when gaze and body direction need explicit structured support.'
      ),
    ],
    nonAuthoritativeInputs: ['scene.text', 'scene.visualPromptSeed', 'scene.prompt'],
    unevaluableWhenMissing: true,
  },
}

export function getContinuityRuleContract(ruleId) {
  return CONTINUITY_RULE_CONTRACTS[ruleId] || null
}
