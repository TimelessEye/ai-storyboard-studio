# BACKLOG

## High Priority
- Re-check Step5 prompt authority boundary
- Stabilize visibleFace vs readability conflict
- Audit stale prompt/cache reuse paths
- Re-evaluate render-centric architecture direction

## Later
- Dependency index based recompute graph
- Unchanged-hash short circuit
- Better backup/export tooling
- Dedicated manual prompt note UI
- Review `reference docs/Step3 Deferred Redesign Backlog.md` and decide which Step3 redesign ideas should become real workstreams after current boundary enforcement lands
- Revisit Step3 authority/draft review UI so product cards show one representative description with review-only candidates in a collapsed edit/confirm flow

## Next Session Start Point
- Branch: dev
- Goal: render-centric rewrite
- Keep: good accumulated features
- Re-evaluate: Step4 authority / Step5 consumer boundary
- Reference docs: PLAN.md, INCIDENTS.md, BACKLOG.md

## Next Conversation Brief
- Branch: dev
- Main goal: review industry-standard materials and decide what new schema or validation layer should be introduced next
- Keep fixed: Step4/App authoritative, Step5 consumer, scene.prompt is not authority
- Do not restore: summary authority, readability-based face inference, variant-name implicit activation, hardcoded aliases
- Keep allowed: user-authored aliases data, hard-set-only soft tie-break, diagnostics-only focus target
- Verify against real failing scenes after design, but do not design around one project JSON

## Follow-up Technical Debt
- Remove remaining dead Step5 prompt helper paths after render-package cutover
- Re-audit real failing scenes against render_state -> renderPackage -> apiPrompt chain
- Add stronger diagnostics for variant authority mismatches
- Review authoritative evidence model before adding any new schema
- Decide whether PLAN.md should be re-saved in clean UTF-8 text

## Continuity Follow-up (2026-04-09)
### Implemented foundation
- Event-based prop timeline is in place; continuity is no longer scene-text-driven after entry
- Prop class and location-anchor-aware carry-forward is in place
- Continuity rule layer exists as diagnostics on top of state/timeline
- Rule-to-required-input contract mapping exists in `scene.validation.rules`

### Next round: authoring/input work
- Add Step4 authoring support for photo carrier entry/state so scene 3/4 style cases can explicitly author `props_in_scene`, `holder/locationAnchor`, and `visibleFace`
- Add Step4 authoring support for handheld holder continuity so hydrangea-like cases can explicitly preserve `holder` across scenes
- Add Step4 authoring support for canonical `camera_directive.focus_target_id` / `focus_target_type` so gaze-critical scenes can be validated against structured targets
- Add authored variant `activationEvidence` workflow and audit real projects where variants currently exist with description only
- Strengthen character base styling descriptions where wardrobe authority is too weak to resist sheet/image drift

### Deferred schema/model work
- Full persisted `continuity_state` enum
- Container/carrier graph
- Examples: `letter contains photo`, `vase contains dried flowers`
- Look version separation for same location across different continuity looks
- Vehicle occupant continuity / seat relations
- Hand-side continuity for handheld props

### Deferred diagnostics/UI work
- Validation UI that groups repeated issues by rule instead of listing near-duplicate prop warnings
- Step4 surfacing for rule contract guidance (`missingInputs`, `ownerHints`, `guidance`)
- Project-level continuity report view by asset/rule instead of only per-scene warnings

### Known open behavior to re-test after authoring work
- Photo carrier/content staging in scenes where the photo falls, is picked up, or must remain back-only
- Hydrangea continuity into reunion scenes with explicit holder state
- Bicycle persistence only inside the intended boundary/beat
- Indoor/no-cardigan variant activation once real `activationEvidence` is authored
- Gaze direction in running/reunion shots once `focus_target_id` is authored
