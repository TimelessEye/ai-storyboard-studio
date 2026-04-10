# INCIDENTS

## 2026-04-08 Step5 Studio UI String Corruption
- Symptom: Studio UI labels and helper text were garbled.
- Scope: Step5Studio user-visible strings.
- Status: fixed
- Notes: UI strings moved toward a safer constants-based structure.

## 2026-04-08 Photo Front Leakage
- Symptom: Photo front content leaks in scenes where the back should be visible.
- Scope: render_state / prompt assembly / visibleFace conflict area.
- Status: open
- Impact: high

## 2026-04-08 Variant Not Applying Reliably
- Symptom: Indoor cardigan variant does not consistently appear in final output.
- Scope: resolvedAppearanceState authority vs prompt/cache path.
- Status: open
- Impact: high

## 2026-04-09 Photo Front Leakage Still Reproducible
- Symptom: front content of a photo still leaks in scenes where back-only visibility is expected
- Status: open
- Priority: high
- Notes: render-centric package cutover done, but failing real project scene still reproduces

## 2026-04-09 Indoor Cardigan Variant Still Not Applied
- Symptom: when the sheet shows a pink cardigan, indoor variant intended to remove/change it is not reflected in final result
- Status: open
- Priority: high
- Notes: likely unresolved authority issue between resolvedAppearanceState and final prompt/render behavior

## 2026-04-09 Letter/Prop Text Anchor Removed
- Symptom: letter/prop text anchor created unnecessary staging and misleading rendered text behavior
- Status: fixed
- Priority: medium
- Notes: feature and schema traces were removed; keep it deleted unless a future spec explicitly reintroduces it

## 2026-04-09 Authority Guardrails Clarified
- Symptom: resolver work drifted toward project-specific inference while investigating real failing scenes
- Status: mitigated
- Priority: medium
- Notes: forbidden authority sources now include summary, readability-only face inference, variant-name implicit activation, and hardcoded aliases

## 2026-04-09 Continuity Rule/Input Gap Tracking
- Symptom: continuity diagnostics now identify rule failures, but many real scene failures still trace back to missing authoritative inputs rather than resolver bugs
- Status: open
- Priority: high
- Notes: use `BACKLOG.md` section `Continuity Follow-up (2026-04-09)` as the implementation follow-up list for:
  - photo carrier entry / holder / visibleFace authoring
  - handheld holder continuity authoring
  - gaze target authoring via `camera_directive.focus_target_id`
  - variant activationEvidence authoring

## 2026-04-09 Photo Carrier Entry Missing In Failing Scenes
- Symptom: scenes where a photo falls, is picked up, or should remain back-only still fail when the photo never authoritatively enters scene state
- Status: open
- Priority: high
- Notes: continuity rule layer can now point to missing `props_in_scene`, carrier staging, `visibleFace`, and `visualContentKey` inputs instead of only reporting generic leakage

## 2026-04-09 Handheld Holder Continuity Missing
- Symptom: handheld props such as hydrangea disappear or lose hand ownership across scenes when `holder` is never authored
- Status: open
- Priority: high
- Notes: current rule diagnostics identify missing holder/event inputs; follow-up should focus on Step4 authoring paths, not prompt repair

## 2026-04-09 Gaze Target Under-Specified
- Symptom: some running/reunion scenes still produce wrong body or eye direction because no authoritative gaze target is authored
- Status: open
- Priority: medium
- Notes: current rule layer can only warn that gaze evaluation input is missing; actual gaze validation remains limited until `camera_directive.focus_target_id` / `focus_target_type` are authored
