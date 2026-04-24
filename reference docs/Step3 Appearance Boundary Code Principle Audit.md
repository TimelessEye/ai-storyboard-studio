# Step3 Appearance Boundary Code Principle Audit

## Purpose

This audit explains why the Phase 1 appearance-boundary contract is credible,
where the evidence is strong, where it is heuristic, and what must remain
outside the first implementation pass.

It is not a replacement for:

- `Step3 Appearance Boundary Contract.md`
- current code behavior
- later implementation specs for UI, prop registry, variant storage, or
  promotion workflow

Use this audit to decide what code to change first and what not to overclaim.

---

## Evidence Labels

| Grade | Meaning | Use |
|---|---|---|
| A | Current code + current contracts + broad production/workflow support align | Safe implementation driver |
| B | Contract direction is clear and broad research supports it, but runtime code is incomplete | Safe target, needs implementation/tests |
| C | Useful design heuristic, not a universal standard | Use as warning/scoring/review guidance, not hard authority rule |
| D | Mostly speculative or too schema-expanding | Defer or require a separate contract |

---

## Research Interpretation Rule

The A-J Perplexity outputs were generated under Step3 context instructions. That
makes them useful applied research, but not independent proof that external
sources require Step3's exact schema.

The broad-source validation files are stronger for general production practice:

- `표준적 원소스 확보1.md`: model sheets / character bibles / handoff fields
- `표준적 원소스 확보2.md`: costume, accessory, hand prop, personal prop taxonomy
- `표준적 원소스 확보3.md`: creative review, approval, localization, metadata,
  and governance workflow
- `case-overfit 방어 조언.md`: useful audit checklist, but mixed source strength

Implementation should classify claims as:

- external principle likely valid
- useful heuristic
- Step3-context translation
- prompt-induced policy suggestion
- code-risk / needs verification

---

## High-confidence Implementation Drivers

| Principle | Evidence | Code reality | Verdict |
|---|---|---|---|
| Creative drafts must not auto-write to authority fields | A | Existing creative-draft sanitization and V2 boundaries already protect this path | Keep as non-negotiable invariant |
| Biometric identity and styling authority remain separate | A | Current V2 paths are separate | Keep; do not merge approval paths |
| `activeVariantId` is scene-level resolution, not character-global authority | A | Current render state resolves active variants per scene, with carry-forward logic | Keep; do not move to character authority |
| Explicit wardrobe transitions should not silently rewrite base/default fields | A | Prompt rules exist, but runtime enforcement is incomplete | Implement validation/tests |
| Research/workflow terms must be translated before implementation | A | Current code uses Step3-specific fields and selected-source catalogs | Do not copy generic lifecycle/status names |
| Item names are examples, not category definitions | B | Code has item-pattern hints but not full role-based validation | Implement role-based classification guardrails |
| Generated variant proposals are not accepted activation authority by themselves | A | Current code normalizes `generated_variants` into `variantSuggestions`; render resolution reads accepted `variants[]` and scene-level `activeVariantId` | Keep proposal/suggestion/accepted activation paths distinct |

---

## Medium-confidence Implementation Targets

These are strong enough for Phase 1, but the implementation should stay narrow.

| Principle | Evidence | Implementation shape |
|---|---|---|
| Carried props stay outside styling authority | B | Add validation/warnings for held, carried, handed, pocketed, dropped, or manipulated objects entering styling prose |
| Scene-local action wording stays outside canonical appearance prose | B | Add validation/warnings for action verbs in base/default/variant prose and creative summaries |
| Creative review-only prose must preserve base/default/removable/accessory/prop/variant boundaries | B | Normalize or flag flattened prose; require labeled separation where possible |
| Accessory should be semantically distinguished from larger removable layers | B | Classify semantically first; defer storage split |
| Object state should not become stable identity/base truth | B | Treat damage/weathering/condition as scene/object state or future overlay, not Phase 1 authority write |
| TEST1-derived fixes need case-overfit review | B | Keep TEST1/Ella/Unni/cardigan as regression fixtures named after generalized rules |

---

## Heuristic-only Guidance

These ideas improve creative draft quality but should not become hard authority
rules in Phase 1.

| Heuristic | Why useful | Limit |
|---|---|---|
| Minimum readable structure | Helps avoid generic or unusable drafts | Not every character type needs the same fields |
| Silhouette / palette / hair / material / motif axes | Common character-design teaching and model-sheet practice | Not a universal hard gate; weaker for some non-human, crowd, uniform, or equipment-heavy designs |
| Cast contrast / same-style warnings | Helps reduce same-face/same-style collapse | Diagnostic only; must not auto-randomize biometric authority |
| Generic pretty/fantasy/everyday warnings | Helps catch low-information proposals | Warning/scoring signal, not automatic rejection |
| Localized review summary and visual tags | Improves non-English review access | Later UI/schema scope; summary is not authority record |
| Duplicate / soft duplicate / variant-like taxonomy | Useful for future review UI | Do not wire directly to promotion, `manual_override`, or `activeVariantId` yet |

---

## Explicitly Deferred

Do not include these in the Phase 1 patch stream:

1. variant/storage redesign
2. dedicated accessory storage
3. real prop registry with holder/anchor semantics
4. pass_3 / pass_2c adapter or unification
5. full localized review UI
6. automatic creative-draft promotion
7. hard universal field requirements for every review-only draft
8. direct promotion of `generated_variants[]` / `variantSuggestions` into
   scene activation without the existing variant acceptance path

These are captured in:

- `Step3 Deferred Redesign Backlog.md`
- `Step3 Creative Line Research Reliability Synthesis.md`

---

## Phase 1 Implementation Sequence

Recommended order:

1. role-based classification helpers for grounded and creative styling text
2. runtime validation/warnings for carried prop bleed, scene-action bleed, and
   removable/variant flattening
3. creative-lane prose compliance for review-only summary/detail text
4. generalized regression tests derived from TEST1, Ella, Unni, and cardigan
   failures
5. heuristic warnings for generic or weak creative draft structure
6. no storage redesign unless a separate contract opens it

---

## Open Questions

These are policy questions, not source-lookup blockers for Phase 1:

1. When does a late-story recurring look become default outfit state versus a
   true variant?
2. When should accessory get distinct storage rather than semantic labels only?
3. How much prop continuity should remain in `projectData.props[]` versus a
   future registry?
4. What review UI language avoids confusing review acceptance with authority
   approval?
5. Which non-TEST1 fixtures should be used for the later case-overfit audit?

---

## Final Audit Position

The next implementation should be narrow and principled:

- enforce role-based boundary separation
- block the clearest authority/prose bleed cases
- keep creative drafts review-only
- use heuristic quality signals as warnings, not hard canon
- keep case-specific failures as regression tests, not global item rules
