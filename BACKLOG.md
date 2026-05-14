# BACKLOG

## High Priority
- Re-check Step5 prompt authority boundary
- Stabilize visibleFace vs readability conflict
- Audit stale prompt/cache reuse paths
- Re-evaluate render-centric architecture direction

## Step3 v2 Active Workstream Order
- 1. Character Design System Audit / Character Design Quality Implementation
  - Covers character analysis quality, Creative Draft quality, cast contrast, same-face prevention, custom reference style-vs-identity separation, and expression sheet policy.
- 2. Cast Contrast Diagnostics
  - Add diagnostics for whether characters are visually distinct enough across biometric/styling/review-only draft channels without promoting review text to authority.
- 3. Custom Reference Style/Identity Separation
  - Define and verify how custom reference images transfer style, linework, and rendering method without copying reference-person identity into unrelated characters.
- 4. Expression Delta / Render-State Audit
  - Decide whether expression sheets are canonical sheets or expression deltas, then verify emotion toggles and render-state consumption.
- 5. Variant End-to-End Step3-Step5 Audit
  - Verify accepted variants, `activeVariantId`, expression toggles, Step5 prompt packaging, and render package consumption end to end.
- 6. World / Location / Prop Visual Design
  - Improve location description depth, location visual expansion, equipment/props/world diagnostics, and visual design handoff after character identity tracks are stable.
- 7. Review UI / Handoff UX
  - Clarify how cards display approved authority, review-only candidates, diagnostics, and user approval/edit flow.

## Step3 v2 Phase 1 Closeout Follow-up
- Step3 cold-run quality follow-up: after the fast fallback stabilization, separately address custom-reference same-face/same-template drift, broader cast contrast quality, Theo-style fallback prose polish, and location description depth. Keep these as quality/design tracks; do not solve them by weakening authority gates, promoting review-only text, or expanding final location/prop authority.
- Step3 live/API timeout policy follow-up: verify the new fast timeout/local-floor policy against live provider behavior across longer scripts, slow network conditions, cache-first reanalysis, and forced API refresh. Decide whether manual reanalysis should split into a default cache-first quick review and an explicit forced refresh UX.
- Step3 custom-reference character differentiation: when using custom style/reference images, define how reference-image identity should influence character sheets. Main characters and close family may inherit reference-person anchors, while unrelated/supporting characters should receive distinct source-backed or creative-draft visual identities to avoid same-face/same-body drift. Keep this separate from authority approval and Step5 leakage; requires a design pass before implementation.
- Step3 custom-reference style fidelity audit: verify that custom reference images transfer illustration style, linework, shape language, and rendering method in addition to palette/mood. Define tests for whether Step3/Step5 prompts preserve the intended art style without over-copying reference-person identity into unrelated characters. Follow up with a provider-payload typed reference binding contract so attached images carry enforceable `style_reference`, `character_sheet_reference`, or explicit `identity_reference` roles beyond prompt text. When opening Variant/Step5 work, also retire or update remaining dead helper text such as unused variant merge reference-image wording so old style-only language cannot resurface.
- Step3 character analysis quality audit: evaluate whether current biometric/styling review displays produce sufficiently distinct characters across multiple scripts, especially main/supporting cast contrast, armor/equipment-heavy characters, sparse characters, and same-face/same-body drift. Define quality gates before adding more prose cleanup patches.
- Step3 review UI: design a single representative character-card description so approved authority, reviewDisplay/candidateDisplay, and Creative Drafts do not appear as confusing duplicate descriptions; sparse characters should not look empty when review-only drafts exist.
- Step3 review UI edit/confirm flow: design a first-class review-to-manual-override workflow that previews exactly what will become official, keeps Creative Drafts and diagnostics non-canonical, and avoids relying on inline textarea blur as the main user approval signal.
- Step3 review display priority: keep character-card read/edit display ordered as approved authority display, source-backed detected/recovery review display, structured diagnostics display, Creative Draft review-only display, then role/story context only; role labels may support context but must not become biometric or base-styling authority without script-backed visual evidence.
- Step3 expression sheet strategy: research whether the product needs separate character sheets per expression/emotion or one canonical character sheet with expression/render deltas. Re-evaluate the current per-expression toggle and sheet-generation UX against storyboard/animation character-sheet practice before changing Step5 consumption.
- Step3 pass_2 grounded biometric contract: define when `pass_2_character_synthesis` biometric output can become accepted slot-derived authority (`sourcePass`, `sourceKind`, `acceptedSlotDerived`, `sourceBackedAxes`) instead of remaining review-only.
- Step3 official prose composition quality: clean remaining conservative styling seam/duplication artifacts such as repeated A-line/silhouette clauses without weakening the provenance gate or reintroducing fallback/scaffold approval.
- Step3 Creative Draft quality: reduce generic gender/age/beauty scaffolds in review-only biometric drafts and improve sparse-character styling drafts so they remain useful without pretending to be official authority.
- Step3 variant end-to-end audit: verify whether accepted variants actually work from Step3 review state through Step4 scene assignment, render-state resolution, `activeVariantId`, and Step5 prompt/render package consumption. Do not redesign variant taxonomy inside this audit unless promoted as a separate active track.
- Step3 world/place extraction: improve live scripts where concrete setting cues such as ferry railing, ferry deck, or small table currently produce 0 locations; distinguish location/set-piece extraction from prop/object-state continuity.
- Step3 location description depth: decide whether final location records should remain compact source-backed anchors or gain a separate review-only visual expansion lane. Avoid inventing details such as tent/valley interiors as authoritative location facts without source evidence.
- Step3 World / Location / Prop Visual Design follow-up: promote a separate review-only location visual draft lane, fuller world diagnostics UI design, prop registry / animal schema / faction schema, duplicate world semantic helper cleanup, and Step5 consumer redesign only as explicitly scoped tracks.
- Step3 sound/environment cue classification: research whether script-backed cues such as a ferry horn should become props, location attributes, scene events, offscreen set features, or review-only world candidates before implementing any extraction rule.
- Step3 narrative context mode shifts: support scripts such as sermons, essays, or teaching material that move between biblical/story-world scenes and present-day commentary, social examples, or everyday analogies; Step3 should not force all extracted characters/locations/props into one continuous time/place context.
- Step3 non-human authority taxonomy: design creature/mascot/object-like character authority axes so non-human characters such as Lumo are not forced into human face/body biometric criteria.
- Step3 variant scope taxonomy: define accepted variant classes beyond wardrobe, including hair/cut, aging/body change, injury/condition, disguise/identity-status, role/uniform/status-driven look, and transformation/state changes; keep carried props and hand/pocket/object state in continuity unless explicitly promoted by a later user-approved adapter.
- Step3 variant adapter guard: if a future adapter promotes variant suggestions, require explicit user acceptance/manual override and never treat `variantAssessment.eligible=true` as automatic `variants[]`, `scene.variant_assignments`, or `activeVariantId` authority.
- Step3 recall sanity gate follow-up: investigate live scripts where inferred multi-scene input returns 0 places/characters/props; scene labels such as "Scene 1" should not be treated as failure by themselves, but place extraction should not collapse to a sparse success state.
- Step3 live/API/token closeout: separately reproduce and classify the live script-input-to-analysis max-token failure; do not mix it with deterministic authority/boundary closeout results.
- Step3 project export reliability: re-test the File System Access save path and browser-download fallback after live runs; saved project JSON must never be 0 bytes and the UI should surface a clear failure if the browser blocks export.
- Step3 local save bridge: design a first-class local persistence path for desktop/dev use (native shell, local backend endpoint, or packaged app bridge) instead of relying on browser-only download behavior that can be blocked by the in-app browser.
- Step3 world semantic helper cleanup: `Step3Analysis.jsx` still contains dead-looking duplicate world semantic helper code after final world materialization moved through `worldSemanticPayload.js`. Audit call sites first, then remove or consolidate only if no live/debug path depends on it.

## Later
- Dependency index based recompute graph
- Unchanged-hash short circuit
- Better backup/export tooling
- Dedicated manual prompt note UI
- Review `reference docs/Step3 Deferred Redesign Backlog.md` and decide which Step3 redesign ideas should become real workstreams after current boundary enforcement lands
- Revisit Step3 authority/draft review UI so product cards show one representative description with review-only candidates in a collapsed edit/confirm flow
- Remove stale provider-route debug copy from the app header and audit old Gemini/Vertex routing leftovers; keep only user-relevant API connection status
- Review Step3/asset UI density so props and locations do not sprawl as long always-open lists when a summary/collapsed detail view would be clearer
- Run Step3 v2 character analysis against additional non-TEST1 scenarios to check for case overfit and boundary/creative-line regressions
- Classify root-level helper snapshots such as `*_numbered.txt` and old loadable/test JSON files, then archive or remove only after confirming they are no longer useful recovery artifacts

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
