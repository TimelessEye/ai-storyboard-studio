# Step3 Reference Docs Index

This folder is organized around the current **Step3 v2 Authority / Creative
Boundary Stack**.

Terminology note:

- This is not a full replacement body for all of Step3.
- The current stack is a contract and enforcement layer around:
  - Character Sheet Authority V2
  - Creative Draft review-only storage
  - Creative styling generation
  - Appearance boundary enforcement
  - Variant / removable / prop separation rules

When implementing Step3 changes, follow the active documents first. Treat
archived documents and `_reviews` files as historical context only.

---

## Reading Order for Implementation

1. `Step3 Character Sheet Authority Serve systerm reconstruction PLAN v4.md`
2. `Step3 Authority V2 보강 원칙.md`
3. `Step3 Creative Drafts Single Schema Contract.md`
4. `Step3 Creative Styling Generation Lane Design.md`
5. `Step3 Appearance Boundary Contract.md`
6. `Step3 Appearance Boundary Code Principle Audit.md`
7. `Step3 v2 Phase 1 계획_창조 Line 강화와 Appearance Boundary Enforcement(최종).md`

Use the backlog and synthesis documents only after the active contract layer is
understood.

---

## Active Contracts

These documents define behavior that current Step3 implementation should obey.

- `Step3 Character Sheet Authority Serve systerm reconstruction PLAN v4.md`
- `Step3 Authority V2 보강 원칙.md`
- `Step3 Creative Drafts Single Schema Contract.md`
- `Step3 Creative Styling Generation Lane Design.md`
- `Step3 Appearance Boundary Contract.md`

Implementation rules:

- Do not add new `selectedSource` values unless a contract explicitly allows it.
- Do not auto-write creative drafts into `selectedValue`, `approvedPrompt`,
  legacy fields, or production prompts.
- Keep `pass_3_recurring_main_proposal` / `proposalStateByCharacter` separate
  from `pass_2c_creative_styling_generation` / `characterSheetCreativeDrafts`.
- Treat `generated_variants[]` and `variantSuggestions` as proposal/review
  surfaces, not render activation authority.
- Preserve scene-local active variant resolution and existing manual override /
  user assignment paths.

---

## Active Architecture / Plans

These documents describe the current architecture direction and Phase 1 scope.

- `Step3 Integrated Architecture - Canonical Creative Appearance Boundary.md`
- `Step3 v2 Phase 1 계획_창조 Line 강화와 Appearance Boundary Enforcement(최종).md`

Use these for orientation. If they appear to conflict with the active contracts,
prefer the contracts and update the architecture note later.

---

## Audits and Synthesis

These documents translate research and code reality into implementation-safe
guidance.

- `Step3 Appearance Boundary Code Principle Audit.md`
- `Step3 Creative Line Research Reliability Synthesis.md`

Use these to understand why a rule exists and what is code reality versus future
policy.

---

## Deferred Backlog

- `Step3 Deferred Redesign Backlog.md`

This is the parking lot for ideas that are valuable but intentionally outside the
current implementation scope, including:

- variant / storage redesign
- dedicated accessory storage
- real prop registry
- pass_3 / creative draft adapter or unification
- case-overfit audit
- authority / draft review UI and promotion UX

Do not implement these items inside a boundary-enforcement patch unless the
backlog item has been promoted into a real workstream.

---

## Archive

Archived documents live in `_archive/`.

They are retained because they contain useful history, research, or earlier
design thinking, but they are not current implementation contracts.

Archived documents should not be copied directly into code or prompts without
checking the active contracts above.

---

## Raw Review Materials

Raw LM / Perplexity / Claude review outputs live in `_reviews/`.

These are source materials, not contracts.

Rules for `_reviews/`:

- Do not implement directly from raw review wording.
- Translate raw terms through active Step3 contract terminology first.
- Watch for obsolete names such as `lifecycleStatus`, `user_approved`, or
  implementation-contract snippets that predate the current schema.
- Treat `_reviews/` files as evidence/history, not authority.

