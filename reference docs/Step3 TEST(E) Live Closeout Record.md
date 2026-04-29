# Step3 TEST(E) Live Closeout Record

Date: 2026-04-30

This note records the live TEST(E) rerun result after the Step3 world extraction
input and candidate-admission fixes. It is an observation record, not a new
normative contract.

## Source

- Saved project inspected: `local_project_saves/storyboard_TEST(E).json`
- App path: live localhost rerun and save through the Step3 UI
- Scenario family: ferry / sealed envelope handoff

## Confirmed Result

- Final characters: `Ivo`, `Sera`
- Final locations: one location, `Ferry`
- Final props: one prop, `Sealed Red Envelope`
- Weak Latin candidates such as `The` and `Both` were not present as final
  characters.
- `pass_2c_creative_styling_generation` outputs and diagnostics were scoped to
  `ivo` and `sera`, not stale rejected candidates.
- `sceneBoundedEvidencePackets.knownCharacterNames` contained `Ivo` and `Sera`,
  not `The`.
- `blockIds` preserved block `0` in the saved diagnostics.
- The final prop preserved the specific `Sealed Red Envelope` identity instead
  of collapsing to generic `Letter`.
- Recall sanity passed after rerun.

## Boundary Checks

- The sealed envelope remained a world prop/continuity object, not character
  styling authority.
- Variant suggestions did not become accepted `variants[]` or active render
  authority by themselves.
- Step5/read-path leakage checks did not show world diagnostic channel names
  entering production consumers.

## Remaining Follow-Up

### Ferry Horn

The script-backed ferry horn cue did not materialize as a final prop. This is
not treated as hallucination and should not be patched by adding a `horn` noun
exception.

Classification: contract gap / research-needed deferred item.

Open question: should sound cues, environmental events, or offscreen set
features be represented as props, location attributes, scene events, review-only
world candidates, or another later Step4/Step5 structure?

### Live/API Token Note

The live run had a recoverable max-token failure in one pass. This belongs to
the existing live/API/token closeout track and should not be mixed with the
world extraction materialization result.

