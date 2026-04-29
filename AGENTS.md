# AGENTS.md

This file is the working protocol for agents contributing to this repo.

Current active track: **Step3 v2 completion**. Other backlog work may be opened later, but only after it is promoted into an explicit active track with its own scope, contract, and verification plan.

Why: Step3 v2 has many interacting authority, creative, variant, prop, and UI boundaries. Agents must not carry context only through chat memory.

## 1. Required Reading Before Step3 Work

Read these documents before changing Step3 code:

- `reference docs/Step3 v2 Phase 1 계획_창조 Line 강화와 Appearance Boundary Enforcement(최종).md`
- `reference docs/Step3 Appearance Boundary Contract.md`
- `reference docs/Step3 Appearance Boundary Code Principle Audit.md`
- `reference docs/Step3 Authority V2 보강 원칙.md`
- `reference docs/Step3 Character Sheet Authority Serve systerm reconstruction PLAN v4.md`
- `reference docs/Step3 Creative Drafts Single Schema Contract.md`
- `reference docs/Step3 Creative Styling Generation Lane Design.md`
- `reference docs/Step3 Integrated Architecture - Canonical Creative Appearance Boundary.md`
- `reference docs/Step3 Deferred Redesign Backlog.md`
- `BACKLOG.md`

Why: these files define the current contract. Do not infer policy only from one fixture, one live run, or one old research file.

## 2. Roles

### Strategy / Direction

The strategy role defines scope, reviews reports, decides whether a finding is a bug, contract gap, UX issue, or deferred redesign item, and prevents patch drift.

Why: Step3 failures often look easy to patch locally, but local fixes can break authority, variant, or Step5 prompt boundaries.

### Implementation

The implementation role makes bounded code or document changes only after the active scope is clear.

Why: most regressions came from useful-looking patches that solved one scenario while weakening the general contract.

### Review

The review role checks code against contracts, current runtime behavior, tests, and known edge cases. It must not accept a report blindly.

Why: reports can sound correct while the actual code path has a missing adapter, missing metadata, or hidden fallback.

## 3. Domain Model

### Project Data

`projectData` is the top-level saved project state used by the app. It includes script, style, Step3 analysis results, characters, locations, props, and later step data.

Why: project save/load boundaries decide what can persist and what can accidentally become authority.

### Scene / Block

Scenes and script blocks are evidence carriers. They provide character appearances, actions, props, locations, and continuity cues.

Why: Step3 must distinguish script-backed evidence from generated fallback prose.

### Character

A character is a story entity with identity, aliases, appearance evidence, character sheet authority, creative drafts, proposals, variants, and render-state participation.

Why: character objects contain both official material and review-only material, so fields must not be treated as equivalent.

### Character Sheet Authority V2

`characterSheetAuthorityV2` decides approved biometric and styling authority using `selectedSource`, lifecycle, provenance metadata, quality gates, and materialized legacy outputs.

Why: official authority can flow to legacy fields, approved prompts, and Step5; review-only text must not.

### Biometric Authority

Biometric authority covers stable identity/body/face axes such as face structure, feature placement, and body proportion when source-backed.

Why: relation, name, role, age-only, maturity-only, scaffold, or fallback text must not become official biometric fact.

### Styling Authority

Styling authority covers stable base styling axes such as source-backed hair, garment/silhouette, and palette or invariant design note.

Why: prose quality is not enough; authority requires source-backed axis coverage and appearance-boundary compliance.

### Creative Draft

Creative Drafts are review-only candidates stored separately from official authority. They may be useful, rich, and user-reviewable, but are not official until explicit user approval and optional editing through the existing V2 manual override path.

Why: sparse scripts need helpful creative material, but creative material must not silently become production authority.

### Creative Draft Status

Creative Drafts use `candidateStatus` and `authorityLevel`; V2 authority uses `lifecycle` and `selectedSource`. Do not merge these state axes.

Why: a review-only creative candidate and an approved V2 authority decision can both look like "selected" material, but they have different promotion rules.

### Variant

Variant suggestions represent candidate alternate looks or continuity branches. `generated_variants[]` and `variantSuggestions` are suggestions; accepted `variants[]` are the catalog used by render resolution; `activeVariantId` is scene-local resolution including manual override, user assignment, accepted variants, and carry-forward.

Why: suggestion eligibility is not activation authority.

### Removable Layer / Accessory / Prop

Removable layers are wearable appearance layers that can be put on or removed. Accessories may currently share storage with removable layers but remain semantically distinct. Carried props and object state belong to prop/continuity, not styling authority.

Why: flattening these categories into base styling causes authority bleed and continuity drift.

### Default Outfit State

`default_outfit_state_en` is a recurring baseline assembly between base styling and removable layers. It is not a toggle log and must not absorb explicit put-on/take-off/keeps-wearing transitions.

Why: recurring wardrobe can be stable without becoming permanent body/base styling.

### Prop

Props are objects in the story world. Current `projectData.props[]` is a simple array, not a full prop registry.

Why: do not implement holder graphs, anchor IDs, or prop registry assumptions without opening that backlog track.

### Location

Locations are story places or set pieces extracted from script/world evidence.

Why: place extraction is its own evidence problem and must not be patched by endless item-name lists.

### Step5 Prompt

Step5 consumes approved/render-ready material. It must not consume review-only Creative Drafts, candidateDisplay, reviewDisplay, or variant suggestions unless explicitly approved through the proper path. Do not weaken scene authority guards such as non-authoritative scene render blocking when changing Step5 consumers.

Why: Step5 is where review-only leakage becomes image-generation drift.

## 4. Step Contracts

### Step1: Style Selection

Input: user style choice and visual direction.
Output: project style context.

Why: style context may guide generation, but it is not character-specific evidence.

### Step2: Script Input

Input: user script.
Output: script text and block/scene material for analysis.

Why: all grounded authority must trace back to script or accepted prior evidence, not merely model imagination.

### Step3: Analysis and Character Sheet

Input: script blocks/scenes, style context, existing project data, existing priors, API/model outputs, local heuristics.
Output: characters, props, locations, character authority decisions, creative drafts, proposals, variant suggestions, diagnostics, and review displays.

Why: Step3 is the authority boundary. It must keep official, review-only, fallback, and continuity data separated.

### Step4: Script / Scene Editing

Input: Step3 characters/world data and script scenes.
Output: edited scenes and structured continuity/render data.

Why: Step4 may author or adjust continuity, but it must not reinterpret review-only Step3 text as authority.

### Step5: Studio / Prompt Composition

Input: approved character/render state, scene data, continuity state, style.
Output: production prompts and render payloads.

Why: Step5 must consume approved outputs and render-state resolution, not diagnostic or draft material.

## 5. Step3 Design Principles

### Provenance Before Prose Quality

Authority approval must depend on source-backed provenance and required axes, not just well-written prose.

Why: scaffold or fallback text can look high-quality while being invented.

### Metadata Must Reach the Gate

Candidate metadata such as `sourceBacked`, `derivedOnly`, `fallbackKind`, `provenanceState`, `sourcePass`, `sourceKind`, `acceptedSlotDerived`, and `sourceBackedAxes` must survive normalization until authority evaluation.

Why: if metadata is dropped, the gate cannot distinguish evidence from fallback.

### `selectedSource` Catalog Is Closed

Do not add new `selectedSource` values casually. Internal provenance reasons belong in internal metadata or diagnostics.

Why: source taxonomy changes affect authority ordering, persistence, and Step5 consumption.

### Flat Legacy Fields Are Approved Materialized Output

`biometric_description_en`, `base_styling_core_en`, `styling_description_en`, and related sheet/summary legacy fields must not be filled from fallback/scaffold/review-only candidates unless the active V2 authority decision is approved.

Why: legacy fields are still read by old consumers and can become production authority.

### Metadata-Less Flat Prose Is Provenance Unknown

A flat prose field without candidate-level provenance metadata is not enough to create approved `detected_state` authority.

Why: old saved JSON or hand-built fixtures can otherwise bypass the V2 gate.

### `draft_only` Is Not Source-Backed By Default

Draft-only prose is review material unless validated as accepted slot-derived grounded detail with source pass, source kind, and required source-backed axes.

Why: pass output may include synthesis, fallback, or creative material.

### Trusted Prior Must Pass The V2 Gate

Trusted prior authority requires the existing V2 trusted-prior conditions, including approved prior status, current quality gate pass, no projection-derived prose, no identity conflict, and no unresolved required fields.

Why: old prior prose can be useful review material, but it must not bypass current authority validation.

### Pass 2 and Pass 2c Are Different

`pass_2_character_synthesis` can only become authority when represented as accepted grounded slot-derived detail. `pass_2c_creative_styling_generation` is review-only Creative Draft material.

Why: both can produce useful prose, but only one may become official under strict conditions.

### Pass 2r Recovery Is Review-Only By Default

`pass_2r_biometric_recovery` must not automatically materialize biometric fact.

Why: recovery enriches sparse cases but can invent identity traits without a separate approval contract.

### Creative Drafts Never Auto-Promote

Creative Drafts must not write `selectedValue`, `approvedPrompt`, legacy fields, Step5 production prompt, `variants[]`, scene assignments, or manual overrides before explicit user approval.

Why: review-only material must stay editable and non-canonical.

### Appearance Boundary Separation

Keep base styling, default outfit state, removable layer, accessory, carried prop, variant, and object state conceptually separate.

Why: one combined sentence can erase continuity and make temporary states permanent.

### Item Names Alone Must Not Decide Policy

Do not block or approve based only on words like cardigan, bag, coat, letter, glasses, map, or ferry.

Why: the same item can be base wardrobe, removable layer, prop, accessory, set-piece, or variant depending on role and context.

### Variant Suggestions Are Not Activation Authority

`variantSuggestions` may support review UI and diagnostics. They must not create `variants[]`, `scene.variant_assignments`, `manualOverrides.*.activeVariantId`, or `activeVariantId` by themselves.

Why: suggested alternate looks require acceptance before render activation.

### Preserve Continuity Evidence Separately

When prose mixes wardrobe state and carried prop/action, preserve wardrobe/variant state in the display description and move carried prop/action into continuity notes.

Why: deleting the whole segment loses useful appearance state; keeping all of it in styling causes prop bleed.

### UI Display Is Not Authority

Review display, candidate display, and Creative Draft UI may show useful non-approved candidates, but Step5 and materialized legacy fields must not consume them automatically.

Why: users need helpful sparse-character material without silently approving it.

## 6. Things Not To Touch Casually

### Manual Override Path

Do not weaken or bypass the existing `manual_override` path.

Why: explicit user approval is the correct promotion mechanism.

### `activeVariantId` Resolution

Do not redesign `activeVariantId`, `variants[]`, carry-forward, user assignment, or scene assignment paths inside unrelated fixes.

Why: variant/render resolution is complex and belongs to a separate redesign track.

### Creative Draft Storage

Do not merge `characterSheetCreativeDrafts` with `proposalStateByCharacter`.

Why: pass_2c Creative Drafts and pass_3 recurring proposals have different schemas and authority meanings.

### Prop Registry

Do not turn `projectData.props[]` into a real prop registry unless that backlog track is explicitly opened.

Why: registry work affects save/load, render, continuity, UI, and Step4/5.

### Accessory Storage

Do not split accessory storage from removable layers as a side effect of another task.

Why: storage migration has broad UI and prompt consequences.

### World Evidence Extraction

Do not patch missing props or locations by endlessly adding object/place regex lists.

Why: extraction needs a category/evidence design, not a growing list of lucky nouns.

### Test Expectations

Do not change tests just to make them green.

Why: failing tests may expose contract gaps or legacy assumptions that need classification first.

### Existing User Changes

Do not revert or overwrite dirty files you did not intentionally edit.

Why: this repo often has live data, local settings, and research artifacts in progress.

## 7. Edge Cases To Check Before Every Step3 Change

- Sparse character with almost no appearance evidence.
  - Why: fallback text must not become official authority.
- Rich Creative Draft with no source-backed authority.
  - Why: useful review material must not auto-promote.
- Relation/name/role suggesting maturity or age.
  - Why: relationship labels are not biometric evidence.
- Non-human, mascot, creature, or object-like character.
  - Why: current human-centric biometric axes may be insufficient.
- Uniformed, armored, equipment-heavy, or tool-heavy character.
  - Why: equipment should not be mistaken for base body/styling.
- Explicit wardrobe transition: puts on, takes off, removes, keeps wearing, continues wearing.
  - Why: transition wording must not rewrite base/default styling.
- Mixed wardrobe and carried prop in one clause.
  - Why: preserve wardrobe state while separating prop continuity.
- Accessory versus removable layer versus carried prop.
  - Why: same object class can play different boundary roles.
- Variant suggestion with `eligible=true`.
  - Why: assessment eligibility must not become activation authority.
- Metadata-less saved JSON with legacy flat fields.
  - Why: old data must not bypass provenance gates.
- Step5 prompt spot-check.
  - Why: review-only leakage may only become visible at prompt composition.
- Live/API run versus deterministic harness.
  - Why: model output, token limits, and save/export paths can fail differently from tests.

## 8. Work Process

1. State the scope before editing.
   - Why: prevents opening variant, prop registry, UX, and authority redesign at once.
2. Read the relevant contracts and code path.
   - Why: Step3 behavior is distributed across components, utilities, tests, and docs.
3. Classify the issue first: implementation bug, contract gap, UX/display issue, test fixture issue, live/API issue, or deferred redesign.
   - Why: each category needs a different response.
4. If the principle is unclear, stop and report; do not patch.
   - Why: guessing policy creates fragile code.
5. Prefer structural metadata/provenance fixes over phrase patches.
   - Why: string patches pass one case and fail the next.
6. Keep changes bounded to the stated files.
   - Why: this repo has many adjacent systems with similar names.
7. Add regression tests for the general rule, not just the observed case.
   - Why: fixtures like TEST1, Ella, Unni, and cardigan are regression fixtures, not policy sources.
8. Run focused tests, then broader tests when appropriate.
   - Why: focused tests localize failures; broad tests catch integration drift.
9. Report what is confirmed, inferred, and unverified.
   - Why: a truthful report is more useful than a confident but incomplete one.

## 9. Required Report Format

Use this format after every implementation or audit task:

```md
**confirmed**
- Files changed:
- Contracts/docs read:
- Code paths checked:
- Tests run and results:

**inferred**
- What the result likely means:
- Side effects or edge cases:

**still unverified**
- Live/UI/save/reload checks not yet done:
- Areas intentionally left untouched:

**classification**
- implementation bug:
- contract gap:
- UX/display issue:
- deferred backlog:
- test fixture issue:
- live/API issue:

**next recommendation**
- Proposed next action:
- Why:
```

Why: this format separates facts from judgment and keeps the strategy role from blindly trusting prose.

## 10. Verification Commands

Use these commands when the changed area warrants them:

```powershell
node tests\step3RegressionGuards.test.mjs
node tests\renderValidation.test.mjs
npm.cmd test
npm.cmd run build
```

Equivalent slash-style forms are fine when the shell supports them:

```bash
node tests/step3RegressionGuards.test.mjs
node tests/renderValidation.test.mjs
```

Why: Step3 regressions can pass one suite and fail another.

For deterministic closeout scenarios, preserve reusable scenario assets and scripts instead of deleting them as temporary clutter.

Why: scenario assets are regression tools, not disposable logs.

For live/API checks, record whether the result came from the actual app, deterministic harness, saved JSON inspection, or model/API run.

Why: these paths fail for different reasons.

## 11. Git And Cleanup Rules

- Do not run broad cleanup commands.
  - Why: `tmp_verification` contains both disposable artifacts and useful regression assets.
- Do not stage with `git add .`.
  - Why: live JSON, local settings, raw research, and temporary files may be dirty.
- Before commit, show the intended staging list.
  - Why: the human reviewer should know exactly what enters the checkpoint.
- Commit after meaningful stable checkpoints.
  - Why: long uncommitted stretches make recovery difficult.
- Keep local settings such as `.claude/settings.local.json` out of normal commits unless explicitly requested.
  - Why: local configuration is not product behavior.
- Treat `_reviews` raw research and supporting notes as non-normative unless promoted.
  - Why: current contracts, not raw research, govern implementation.

## 12. Backlog Promotion Rule

Backlog items may become active only when the task has:

- a named scope,
- affected systems,
- required contracts/docs,
- edge cases,
- verification plan,
- rollback/recovery plan,
- commit checkpoint plan.

Why: large deferred topics such as variant taxonomy, world evidence extraction, save/export, UI display, prop registry, and Step4/5 integration can each destabilize Step3 if opened casually.

## 13. Current Known Deferred Tracks

- Step3 review UI for one representative character-card description.
- pass_2 grounded biometric accepted-slot contract.
- official prose composition quality.
- Creative Draft quality and generic draft reduction.
- world/place/prop extraction design.
- non-human authority taxonomy.
- variant scope taxonomy beyond wardrobe.
- future variant adapter acceptance guard.
- Step3 recall sanity gate follow-up.
- live/API/token closeout.
- project export reliability.
- local save bridge reliability.
- Step4/Step5 authority consumer audit.

Why: these are real issues, but they should not be smuggled into unrelated patches.
