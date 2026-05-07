# Step3 World Extraction Phase 2 Audit

Date: 2026-05-07
Status: pre-implementation audit
Scope: pass_1b world extraction traceability, typed diagnostics, bounded materialization

## confirmed

- Files inspected:
  - `reference docs/Step3 World Extraction Mini-Contract Addendum.md`
  - `reference docs/Step3 Appearance Boundary Contract.md`
  - `reference docs/Step3 Authority V2 보강 원칙.md`
  - `reference docs/Step3 Appearance Boundary Code Principle Audit.md`
  - `reference docs/Step3 Character Sheet Authority Serve systerm reconstruction PLAN v4.md`
  - `reference docs/Step3 Creative Drafts Single Schema Contract.md`
  - `reference docs/Step3 Creative Styling Generation Lane Design.md`
  - `reference docs/Step3 Integrated Architecture - Canonical Creative Appearance Boundary.md`
  - `reference docs/Step3 Deferred Redesign Backlog.md`
  - `BACKLOG.md`
  - `src/utils/gemini.js`
  - `src/components/Step3Analysis.jsx`
  - `src/utils/step3WorldEvidenceInput.js`
  - `src/utils/step3WorldBoundaryPolicy.js`
  - `src/utils/worldSemanticPayload.js`
- Code paths checked:
  - `pass_1b_world_evidence` full schema and prompt
  - `compactWorldEvidencePayload`
  - `mergeWorldEvidenceOutputs`
  - `stabilizeStep3Analysis`
  - `buildSemanticWorldPayloadForStep3`
  - final `locations[]` / `props[]` assembly
  - `compactWorldEvidenceMinimalRetryPayload`
  - `classifyWorldPropCandidate` / `filterAndRankWorldPropCandidates`

## findings

- Traceability drop: full `STEP3_WORLD_EVIDENCE_ANALYSIS_SCHEMA.places[]` currently lacks `sourceBlockIds`, while the minimal retry schema already has it.
- Adapter drop: `compactWorldEvidencePayload()` preserves `sceneIds` but not `sourceBlockIds`, `candidateRole`, `sourcePass`, `route`, or typed world diagnostics.
- Final assembly drop: final `locations[]` records are rebuilt from an allowlisted field set and currently omit `sceneIds` and `sourceBlockIds`.
- Typed diagnostics gap: full `pass_1b` has only `places[]` and `props[]`; there is no bounded `worldEntityCandidates[]` lane for animals, set pieces, equipment, relation states, or commentary/non-story-world mentions.
- Props boundary support already exists: `step3WorldBoundaryPolicy.js` has handled/reviewOnly/wearableOnly classification, so Phase 2 should reuse it instead of adding a second policy engine.
- Minimal retry remains safe: `compactWorldEvidenceMinimalRetryPayload()` returns `props: []`.

## classification

- implementation bug:
  - final location trace fields are dropped between pass output and saved project records.
- contract gap:
  - full pass_1b lacks typed diagnostics for meaningful non-final world entities.
- UX/display issue:
  - diagnostics visibility remains deferred.
- deferred backlog:
  - full prop registry, animal schema, faction schema, holder graph, relation graph, Step5 redesign, variant redesign, review-card UI.
- test fixture issue:
  - cross-genre Phase 2 fixtures are needed so sermon David remains a regression fixture, not a policy source.
- live/API issue:
  - prompt/schema changes can alter model output; deterministic adapter and final mapping tests must pass before live rerun.

## implementation constraints

- Do not add new weapon/place/animal noun lists.
- Add trace and typed diagnostics as bounded metadata, not as final production authority.
- Keep `minimal_places_retry` places-only.
- Enforce `worldEntityCandidates` hard cap and required `sourceBlockIds` in the adapter.
- Store typed world diagnostics under `candidateDiagnostics.worldEvidenceInput`; do not connect them to Step5/render/authority.
