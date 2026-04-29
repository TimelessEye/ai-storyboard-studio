# Step3 World Extraction Mini-Contract Addendum

Status: design addendum for Step3 v2 closeout.

Scope: this document defines the contract needed before changing world extraction code. It does not replace the existing Step3 v2 authority, creative draft, or appearance-boundary contracts. It exists to prevent ad-hoc noun regex/list patches for locations and props.

Non-goals:
- Do not weaken the Step3 recall sanity gate.
- Do not add one-off nouns such as ferry, table, greenhouse, envelope, map, or satchel as a policy substitute.
- Do not promote all noun phrases to `locations[]` or `props[]`.
- Do not turn `projectData.props[]` into a full prop registry in this phase.
- Do not treat supporting research notes as exact schema definitions.

## 1. Evidence Level Of This Addendum

The supporting research files under `reference docs/_reviews/_supporting/world-extraction/` are retained as research inputs, not normative contracts.

This addendum translates those notes into Step3 terms:

| Source idea | Evidence level | Step3 interpretation |
|---|---|---|
| Separate mention detection, typing, coreference/canonicalization, and persistence decisions | Strong practice | Step3 must keep raw mentions and review candidates separate from final persisted world entities. |
| Actor interaction is a strong prop signal | Strong practice / practical heuristic | Handled, carried, handed, placed, opened, dropped, or pocketed objects are strong prop candidates, but relation/state still needs to be separated from entity identity. |
| Scene settings are tracked as location/set anchors | Strong practice | A scene environment such as a ferry deck or greenhouse should be considered a scene location anchor candidate. |
| Set dressing becomes more important when it anchors blocking, gaze, or placement | Practical heuristic | A table can be a low-priority set item until a key prop is placed on it or characters look toward it. |
| Costume and holder regions should not become free locations | Practical heuristic / Step3 design decision | Coat pockets, holsters, bags, and sleeves are holder/continuity slots unless a later schema explicitly promotes them. |
| Uncertain objects should be reviewed instead of silently dropped | Strong practice adapted to Step3 | Ambiguous mentions should be stored as diagnostics/review candidates when they cannot safely enter `locations[]` or `props[]`. |

Held back from this phase:
- Full production breakdown parity.
- Full coreference graph or prop registry.
- External knowledge-base entity linking.
- Department-specific production taxonomy as product schema.
- Large object/place lexicons.

## 2. Current Step3 World Extraction Problem

Current code paths make `pass_1b_world_evidence` look like a world extraction pass, but it currently behaves closer to a local candidate cleanup pass.

Confirmed code path:
- `buildLocalWorldEvidenceCandidates(blocks, scenes, existingCharacters)` in `src/components/Step3Analysis.jsx` creates compact local `places` and `props`.
- `buildStep3WorldEvidencePrompt(localWorldCandidates, ...)` in `src/utils/gemini.js` passes only those compact local candidates to pass 1B.
- `pass_1b_world_evidence` uses `STEP3_WORLD_EVIDENCE_ANALYSIS_SCHEMA`, which contains only `places` and `props`.
- The pass 1B catch fallback merges existing state with `buildWorldEvidenceFromLocalCandidates(localWorldCandidates)`.
- Final merge/stabilization can preserve or merge available candidates, but it does not discover places/props absent from pass 1B and local candidates.
- `buildStep3RecallSanityErrorMessage(...)` is not an extractor. It is a guard that blocks sparse success states such as multi-scene input with zero final locations.

Implication:
- If `localWorldCandidates` misses a relevant place or prop, pass 1B often cannot discover it later.
- A live error such as "multi-scene script yielded 0 places across 3 inferred scenes" is best treated as extraction failure surfaced by recall sanity, not as a recall gate bug by itself.

## 3. Layered Contract

Step3 world extraction should use four layers. A future implementation may model these jointly, but the concepts must remain distinguishable in diagnostics and admission logic.

### 3.1 Raw Mention

A raw mention is a script span that may refer to a world entity or relation. It is not yet a persisted location or prop.

Minimum fields:
- `text`
- `normalizedText`
- `scriptSpan` or `spanText`
- `blockId`
- `sceneId`
- `surroundingVerbs`
- `surroundingPrepositions`
- `nearbyCharacters`
- `nearbyProps`
- `sourcePass`
- `confidence`

Raw mention examples:
- `ferry railing`
- `sealed red envelope`
- `small table`
- `outer pocket of her long gray coat`
- `rooftop greenhouse`
- `repair map`
- `satchel`

Contract:
- Raw mentions are high-recall and may be noisy.
- A raw mention does not automatically enter `locations[]` or `props[]`.
- Prepositions and action words should be preserved as context, not converted into standalone entities.

### 3.2 Typed Candidate

A typed candidate is a raw mention with a Step3 world role hypothesis.

Allowed Phase 1 candidate roles:

| Role | Meaning | Typical destination |
|---|---|---|
| `scene_location_anchor` | Main story environment or setting for a scene/beat. | Potential `locations[]`; diagnostics if uncertain. |
| `set_structure_blocking_anchor` | Fixed environmental structure used for blocking/framing. | Review candidate, future set structure, or location sub-anchor. |
| `set_dressing_staging_surface` | Furniture/object in the set that may matter for placement, gaze, or staging. | Review candidate; may become prop/set item later. |
| `prop_hand_prop` | Movable object handled, carried, handed, placed, opened, dropped, or otherwise acted upon. | Potential `props[]`. |
| `costume_item_holder_slot` | Worn item or region that holds/carries another object. | Relation/state, not standalone location. |
| `placement_continuity_relation` | Relationship such as held by, handed to, in pocket, on table, beside railing, looking at. | Relation/state diagnostics. |

Contract:
- Item names alone do not decide the role.
- Role is determined by source evidence, local syntax/action context, scene function, and continuity role.
- One mention may produce both an entity candidate and a relation candidate.

### 3.3 Persistent Entity Vs Review Candidate

A typed candidate can become a persistent entity only if it satisfies one or more persistence signals.

Persistence signals:
- Scene setting or environment anchor.
- Direct character interaction.
- Recurrence across blocks/scenes or strong coreference.
- Blocking, staging, gaze, or surface-placement relevance.
- Continuity value across scenes or beats.
- Existing trusted project entity match.

Candidate outcomes:

| Outcome | Meaning | Storage guidance |
|---|---|---|
| `persistent_entity` | Strong enough for current `locations[]` or `props[]`. | Materialize into existing world arrays when schema supports it. |
| `review_candidate` | Meaningful but not safe to persist automatically. | Store in diagnostics/review world candidates. |
| `relation_state_only` | Important relation or holder state without standalone entity identity. | Store as continuity relation/state diagnostics. |
| `discarded_noise` | Non-referential or too weak. | Drop only with reason. |

Contract:
- Ambiguous but meaningful candidates should default to `review_candidate`, not silent deletion.
- Final `locations[]` and `props[]` should stay compact and persistent.
- Review candidates are not render authority until a later accepted path exists.

### 3.4 Relation / State

Relations describe how entities connect in a scene. They are not standalone locations or props.

Minimum relation vocabulary for future implementation:
- `HELD_BY(prop, character)`
- `HANDED_TO(prop, fromCharacter, toCharacter)`
- `IN_HOLDER(prop, holderSlotOrCostumeItem)`
- `ON_SURFACE(prop, surfaceCandidate)`
- `BESIDE(entity, anchor)`
- `NEAR(entity, anchor)`
- `LOOKING_AT(character, target)`
- `WORN_BY(costumeItem, character)`

Contract:
- `coat pocket` is a holder slot or relation target, not a scene location.
- `beside railing` is a blocking relation, not a new location by itself.
- `on table` is a placement relation; the table may separately become a staging surface candidate.

Current storage caution:
- Current `projectData.props[]` is not a full prop registry.
- Current `locations[]` and `props[]` do not yet model holder graphs or continuity relations.
- Until a later registry/continuity track is opened, relation/state outputs should remain diagnostics or review candidates unless they can safely map to the existing compact arrays.

## 4. Scenario E Mapping

Scenario E is a regression fixture, not a policy source. It is useful because it exercises multiple categories at once.

| Script element | Step3 classification | Persistence guidance |
|---|---|---|
| `ferry deck` | `scene_location_anchor` | Strong location candidate. |
| `ferry railing` | `set_structure_blocking_anchor` | Review candidate or set-structure child of the ferry/deck; not a loose prop. |
| `sealed red envelope` | `prop_hand_prop` | Strong persistent prop candidate because it is held, handed, pocketed, removed, and placed. |
| `small table` | `set_dressing_staging_surface` | Review candidate initially; stronger if a prop is placed on it or characters look toward it. |
| `coat pocket` | `costume_item_holder_slot` plus `placement_continuity_relation` | Holder/continuity state, not standalone location. |

Expected state flow:
- `HELD_BY(Envelope, Ivo)`
- `HANDED_TO(Envelope, Ivo, Sera)`
- `IN_HOLDER(Envelope, SeraCoatPocket)`
- `ON_SURFACE(Envelope, Table)`
- `LOOKING_AT(Ivo, Table)` and `LOOKING_AT(Sera, Table)` when supported by script.

## 5. Admission And Drop Rules

### Do admit as persistent locations

Admit as `locations[]` only when the candidate is a scene environment, set/location anchor, or trusted existing location.

Examples:
- `ferry deck` when it is where the scene is staged.
- `greenhouse` when the scene takes place inside/on/at it.
- `stairwell landing` when it is a scene setting or staging environment.

### Do admit as persistent props

Admit as `props[]` only when the candidate is a movable or acted-upon story object with interaction, recurrence, continuity value, or trusted prior match.

Examples:
- `sealed red envelope` handled across scenes.
- `repair map` if carried, studied, handed, placed, or used to drive action.
- `ceramic bird` if picked up, examined, placed, repaired, hidden, or otherwise continuity-relevant.

### Keep as review candidates

Keep as review candidates when meaningful but insufficiently persistent.

Examples:
- Background furniture not interacted with.
- One-off decor.
- Set structures used only once for loose blocking.
- Ambiguous vehicle/facility/object mentions.

### Keep as relation/state

Keep as relation/state when the phrase mainly describes location, possession, placement, or attachment.

Examples:
- `in her coat pocket`
- `beside the railing`
- `on a small table`
- `holding the envelope`
- `wearing a satchel`

### Drop as noise only with reason

Drop candidates only when they are non-referential, duplicate-only, or too weak after typing and context checks. Silent drop of potentially meaningful candidates is discouraged.

## 6. Trace Capture Contract

Future live or deterministic trace capture should record the following payloads:

1. `scriptInput`
2. `blocks`
3. `inferredScenes`
4. `localWorldCandidates`
5. `pass_1b_world_evidence.promptPayload`
6. `pass_1b_world_evidence.rawModelResponse`
7. `pass_1b_world_evidence.compactedWorldEvidenceOutput`
8. `mergedWorldEvidenceOutput`
9. `stabilized.places`
10. `stabilized.props`
11. `finalLocations`
12. `finalProps`
13. `recallSanityInput`
14. `recallSanityOutput`
15. any future `worldMentionCandidates`, `worldReviewCandidates`, or `worldRelationStates`

Why:
- A saved success JSON cannot be treated as raw evidence for an unsaved live failure.
- The app needs to distinguish "model did not output the candidate" from "local candidate was never sent" from "final assembly dropped it."

## 7. Future Implementation Direction

Implementation should happen only after this mini-contract is accepted.

Recommended direction:
- Make pass 1B see raw compact script blocks plus local hints.
- Keep local candidates as hints, not as the only source of world evidence.
- Add a diagnostics-level `worldMentionCandidates` or equivalent review channel before final `locations[]`/`props[]`.
- Add typed candidate roles before persistence.
- Preserve relation/state candidates separately from entities.
- Keep final `locations[]` and `props[]` compact and persistent.
- Keep recall sanity as a guard, not as an extractor.

Pass 1B raw input caution:
- `raw compact script blocks` does not mean sending the unbounded full script as a free-form extraction target.
- Pass 1B should receive scene-bounded compact evidence packets plus local hints.
- The goal is to let the model discover missed world mentions without turning atmospheric prose into persistent entities.

Avoid:
- Adding more item/location noun lists as the primary solution.
- Treating every noun phrase as a persistent entity.
- Promoting holder slots to locations.
- Promoting relation text to props.
- Weakening recall sanity to hide extraction gaps.

## 8. Bounded Implementation Plan

This plan is intentionally bounded. It does not add noun lists, full prop registry storage, holder graphs, Step4/5 continuity redesign, or recall-gate weakening.

### 8.1 Pass 1B Input Structure

Replace "local candidates only" input with two bounded inputs:

1. Scene-bounded compact evidence packets
   - `sceneId`
   - compact scene text or block excerpts
   - `blockIds`
   - known character names/aliases active in the scene
   - action verbs and preposition-bearing clauses when already available
   - capped length per scene
   - capped number of scenes per pass or chunk

2. Local hints
   - existing `localWorldCandidates.places`
   - existing `localWorldCandidates.props`
   - existing project locations/props when present
   - prior accepted compact world entities
   - character participation hints

Token and over-extraction controls:
- Do not send unbounded full script prose.
- Cap scene packet count, block excerpt length, and hint count.
- Ask the model for compact candidates, not final world authority.
- Require `evidenceBlockIds` or scene packet references for every output candidate.
- Require the model to mark low-confidence/ambiguous candidates as review candidates, not persistent entities.
- Reject or downgrade output that lacks source scene/block linkage.

### 8.2 Diagnostics And Review Channels

Add diagnostics/review channels before final materialization:

| Channel | Purpose | Authority level |
|---|---|---|
| `worldMentionCandidates` | High-recall raw mentions with context. | Diagnostic only. |
| `worldReviewCandidates` | Typed but not safely persistent candidates. | Review only. |
| `worldRelationStates` | Holder, placement, gaze, transfer, and blocking relations. | Diagnostic/review only until a continuity track exists. |

These channels must not be consumed by Step5 production prompts as final world authority.

### 8.3 Materialization Boundary

Materialize into existing `locations[]` only when:
- candidate role is `scene_location_anchor`, or
- candidate is a trusted existing location match, or
- candidate is a fixed set/environment anchor with enough scene-setting evidence and it can safely map to the compact location array.

Materialize into existing `props[]` only when:
- candidate role is `prop_hand_prop`, and
- there is interaction, recurrence, continuity value, or trusted existing prop match, and
- it can safely map to the compact prop array.

Keep diagnostics/review only when:
- candidate is a set structure/blocking anchor without existing storage support,
- candidate is set dressing/staging surface without enough persistence evidence,
- candidate is a costume/holder slot,
- candidate is placement/continuity relation,
- candidate is meaningful but ambiguous.

Do not materialize:
- atmospheric nouns,
- holder slots as locations,
- relation text as props,
- every mention as a persistent entity.

### 8.4 Recall Gate

Keep recall sanity as a guard.

Expected behavior:
- If multi-scene input yields zero final locations, recall sanity should still block or warn according to the current contract.
- The extraction layer should improve the candidates available before the gate.
- The gate should not be weakened to hide extraction failure.

### 8.5 Scenario Expectations

Scenario E:
- `ferry deck` should be available as a scene location anchor candidate.
- `ferry railing` should be available as a set structure/blocking anchor review candidate or location child candidate, not a loose prop.
- `sealed red envelope` should be available as a persistent prop/hand prop candidate.
- `small table` should be available as set item/staging surface review candidate and stronger when a prop is placed on it or characters look toward it.
- `coat pocket` should remain relation/state or holder slot, not a standalone location.

Mina scenario:
- `rooftop greenhouse` should be available as a scene location anchor candidate.
- `greenhouse aisle` and `stairwell landing` should be typed as scene/set anchors when they carry scene-setting or blocking context.
- `repair map`, `ceramic bird`, and `satchel` should become prop/review/holder candidates based on interaction and role, not item-name lists.
- `potting table` should be a staging surface candidate when placement or blocking supports it.

TEST1/Ella:
- Existing character authority, Creative Draft, and variant boundaries should remain unchanged.
- World extraction changes should not make cardigan/photo/letter-style boundary issues leak into character styling or variant activation authority.
- Review candidates should not auto-promote to Step5 prompts.

### 8.6 Tests Needed

Deterministic tests:
- pass 1B input builder includes scene-bounded compact evidence packets plus local hints.
- pass 1B input builder caps scene text and hint counts.
- local candidate miss does not prevent a raw scene packet mention from becoming a world review candidate.
- `ferry deck`/greenhouse-style setting phrases can become location candidates without adding noun-specific regex lists.
- handled object evidence can become a prop candidate with `evidenceBlockIds`.
- `coat pocket`/holder phrases become relation/state candidates, not locations.
- `small table`/surface phrases remain review candidates unless persistence evidence supports materialization.
- multi-scene final locations 0 still triggers recall sanity.
- review channels do not feed Step5 production prompts.

Regression tests:
- Scenario E expected categories.
- Mina expected categories.
- TEST1/Ella boundary smoke check.

### 8.7 Live Trace Capture

Capture, without requiring immediate live rerun in this document step:

1. `scriptInput`
2. `blocks`
3. `inferredScenes`
4. scene-bounded evidence packets
5. `localWorldCandidates`
6. pass 1B prompt payload
7. raw pass 1B model response
8. compacted world evidence output
9. `worldMentionCandidates`
10. `worldReviewCandidates`
11. `worldRelationStates`
12. merged/stabilized places/props
13. final locations/props
14. recall sanity input/output

### 8.8 Commit Checkpoint Plan

Recommended checkpoints:

1. Contract/document checkpoint
   - this addendum and any cross-reference docs only.

2. Harness/trace checkpoint
   - deterministic trace capture or debug payload preservation only.

3. Input-builder checkpoint
   - scene-bounded packet builder and tests.

4. Candidate-channel checkpoint
   - `worldMentionCandidates`, `worldReviewCandidates`, and `worldRelationStates` diagnostics.

5. Materialization checkpoint
   - safe mapping into `locations[]`/`props[]`, recall gate unchanged.

Each checkpoint should run focused tests first, then broader Step3 suites when behavior changes.

### 8.9 Rollback / Recovery Plan

Rollback strategy:
- Keep the existing local-candidate flow as a fallback while introducing scene-bounded packets.
- Gate new diagnostics behind pass output fields that can be ignored by older consumers.
- Do not migrate saved projects during the first implementation checkpoint.
- If over-extraction appears, disable materialization while keeping diagnostics for audit.
- If token pressure appears, reduce scene packet caps before changing the recall gate.
- If Step5 leakage appears, rollback materialization/read-path changes and keep candidates diagnostics-only.

Recovery artifacts to preserve:
- scenario input markdown files,
- deterministic closeout JSONs,
- trace capture logs,
- pre-change saved JSONs used as control artifacts.

## 9. Current Failure Classification

Saved success artifacts and live observations should be interpreted separately.

Known from saved success/control artifacts:
- When pass 1B receives no useful local candidates, its payload can remain empty.
- Final merge/stabilization does not discover missing world candidates.
- Generic fallback can produce reduced props such as `Letter` from envelope/letter text, losing richer prop identity and continuity state.

Known from live observation:
- A sparse success state was blocked by recall sanity because multi-scene input yielded zero places across inferred scenes.
- This is an extraction failure surfaced by a guard, not proof that the guard is wrong.

Still unverified:
- Exact failed live run pass 1B prompt.
- Exact failed live run raw model response.
- Exact failed live run transformed payload.
- Whether local candidates were empty or merely incomplete in that run.

## 10. Relationship To Backlog

This addendum supports the existing backlog item:

> Step3 world/place extraction: improve live scripts where concrete setting cues such as ferry railing, ferry deck, or small table currently produce 0 locations; distinguish location/set-piece extraction from prop/object-state continuity.

This addendum does not activate the full prop registry, accessory storage, or Step4/5 continuity redesign tracks.
