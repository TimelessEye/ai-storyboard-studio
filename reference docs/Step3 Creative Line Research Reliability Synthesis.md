# Step3 Creative Line Research Reliability Synthesis

## Purpose

This document classifies the recent creative-character / appearance-boundary
research inputs before they are used for implementation.

It prevents two mistakes:

- treating Step3-framed applied research as if it were an external standard
- throwing away useful applied research just because it includes Step3 terms

Use this document as a bridge between `_reviews` source notes and the normative
documents:

- `Step3 Appearance Boundary Contract.md`
- `Step3 Appearance Boundary Code Principle Audit.md`
- `Step3 Deferred Redesign Backlog.md`

---

## Reliability Labels

| Label | Meaning | Implementation use |
|---|---|---|
| External principle likely valid | Broad sources independently support the direction | Safe to use as contract support after Step3 term mapping |
| Useful heuristic | Direction is practical but not a universal standard | Use for review guidance, warnings, scoring, or diagnostics |
| Step3-context translation | Perplexity answered under Step3 context instructions | Useful, but must be checked against code and contracts |
| Prompt-induced policy suggestion | Looks like a policy phrase generated from our prompt rather than a source-backed rule | Do not copy directly; translate or downgrade |
| Code-risk / needs verification | May conflict with current code or imply missing schema | Verify before implementation |

---

## Broad-source Validation Files

| File | Reliability | Keep |
|---|---|---|
| `표준적 원소스 확보1.md` | External principle likely valid for model-sheet / character-bible contents | Visual consistency, turnarounds, expressions, poses, color guides, and key props/accessories are common handoff elements. Do not turn them into one universal hard gate for every review-only draft. |
| `표준적 원소스 확보2.md` | External principle likely valid for costume / prop taxonomy | Classify by use, responsibility, worn-vs-handled behavior, and continuity role. This is the strongest support for accessory / carried prop boundary work. |
| `표준적 원소스 확보3.md` | External principle likely valid for workflow/governance direction; mostly vendor/practice sources | Drafts, alternatives, approvals, localization, metadata, and audit trails should remain distinct from approved baseline assets. Do not copy generic lifecycle names into Step3. |
| `case-overfit 방어 조언.md` | Useful heuristic / audit checklist; source strength mixed | Use to guard against TEST1/Ella/Unni/cardigan overfit. Do not treat its examples as formal industry doctrine. |

---

## A-J Applied Research Files

| Bundle | Reliability | Keep | Downgrade / watch |
|---|---|---|---|
| A. Creative draft minimum quality | Useful heuristic + Step3-context translation | Generic weak drafts need readable structure; silhouette, palette, hair/style, outfit shape, material, motif, and cast contrast are useful quality axes. | Do not make `silhouette + palette` a universal hard gate. Some character types rely more on function, equipment, group identity, or non-human form. |
| B. Boundary-compliant rich candidates | Step3-context translation with useful examples | Separate base, default outfit, removable, prop, and variant/state prose. Richness should come from labeled slots, not flattened sentences. | Do not preserve item-specific example logic if it conflicts with script continuity. Ella/cardigan direction must be case-specific. |
| C. Design brief / style default input scope | Useful heuristic | Design brief, world tone, genre, era, location, and cast contrast are styling constraints, not biometric evidence. | Recurring props may support prop/continuity evidence, not automatic character styling authority. |
| D. Cast contrast / same-face prevention | Useful heuristic | Prefer safe contrast axes such as hair silhouette, garment silhouette, palette, material, detail density, posture, and motif. Keep face/body changes conservative. | `face_shape_base`-style fields are not current schema. Same-face diagnostics must not auto-randomize authority. |
| E. Review-only localization / structured review | External principle likely valid in workflow direction + Step3-context translation | English source prose, localized review summary, slot labels, blockers, rationale, and visual tags improve review access. | Localization summary is not an authority record and should not auto-write to production prompts. Full UI/schema work is later scope. |
| F. pass_3 / pass_2c coexistence | Step3-context translation | Keep proposal path and creative draft path separate; compare and de-duplicate without automatic replacement. | Do not call proposal path canonical authority without V2 context. Adapter/unification remains deferred. |
| G. Model sheet / handoff fields | External principle likely valid + useful heuristic | Model-sheet fields support the importance of consistent visual reference and readable draft structure. | Production-ready handoff requirements are heavier than review-only creative draft requirements. |
| H. Accessory / removable / carried prop boundary | External principle likely valid for taxonomy, but some Step3 translations need caution | Worn vs handled, costume accessory vs hand prop vs personal prop, and continuity role are the right classification axes. | Do not move recurring accessories into `base_styling_core_en` automatically. Do not make every on/off transition a variant. |
| I. Localization / controlled review UI | External principle likely valid for workflow direction | Review-only UI should avoid wording that implies final/canonical approval; source text and localized summary need different authority. | Exact status labels and storage fields are product decisions. |
| J. Duplicate / conflict / alternative management | Useful heuristic + Step3-context translation | Hard duplicate / soft duplicate / variant-like / true conflict taxonomy is useful for future review UI. | Do not wire user choice directly to `activeVariantId` or `manual_override` without a separate implementation contract. |

---

## Implementation-safe Conclusions

These conclusions are safe enough to inform the next implementation pass:

1. Creative review-only candidates must preserve base/default/removable/accessory/prop/variant boundaries.
2. Item names do not determine storage category by themselves.
3. Worn items, handled items, and carried/personal props should be classified by use and continuity role.
4. Scene-local action wording must not become canonical appearance prose.
5. Review-only drafts must remain isolated from authority writes until explicit V2 promotion/manual override.
6. Creative-draft quality can use readable-structure heuristics, but weak/generic warnings are safer than hard rejection.
7. TEST1/Ella/Unni/cardigan cases should stay regression examples until their rules generalize beyond the case.

---

## Conclusions Not Yet Safe for Implementation

Do not implement these without a separate contract:

1. dedicated accessory storage
2. real prop registry with holder/anchor semantics
3. unified pass_3 / pass_2c adapter
4. automatic promotion of creative drafts to authority
5. direct `activeVariantId` updates from creative draft review
6. hard requirement that every review-only draft include the same fixed field set
7. automatic base-styling promotion for recurring accessories

---

## How To Use This In The Next Code Pass

Use the reliability synthesis this way:

1. Implement the boundary rules that are already supported by contract and code.
2. Add runtime validation for clear bleed cases: carried prop, scene action, and
   removable/variant flattening.
3. Add warnings, not hard failures, for heuristic draft-quality issues such as
   generic phrasing or weak readable structure.
4. Keep TEST1-derived checks as regression tests, but name the generalized rule
   being tested.
5. Defer storage redesign, prop registry, and pass_3/pass_2c unification.

