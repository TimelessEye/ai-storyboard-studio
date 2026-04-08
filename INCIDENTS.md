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
