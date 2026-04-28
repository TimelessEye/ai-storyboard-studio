# Step3 Appearance Boundary Contract

## Purpose

This document defines the Phase 1 boundary contract for Step3 character
appearance data.

It exists to answer one question:

> Given a visual detail, where is it allowed to live without corrupting
> character authority, scene continuity, or review-only draft isolation?

This contract replaces case-by-case item rules with a role-based decision model.
Examples such as Ella, Unni, cardigan, glasses, ribbon, and letter are regression
fixtures only. They are not the source of the rules.

---

## Related Documents

Read this document alongside:

- `Step3 Character Sheet Authority Serve systerm reconstruction PLAN v4.md`
- `Step3 Authority V2 보강 원칙.md`
- `Step3 Creative Drafts Single Schema Contract.md`
- `Step3 Creative Styling Generation Lane Design.md`
- `Step3 Integrated Architecture - Canonical Creative Appearance Boundary.md`

This contract defines appearance-boundary classification only. It does not
redefine Creative Draft candidate schema, V2 authority lifecycle/source rules,
or variant activation storage.

---

## Scope

This document is normative for Phase 1 work on:

- grounded styling outputs
- creative review-only styling outputs
- base/default/removable/accessory/prop/variant boundary decisions
- anti-bleed validation for creative draft prose

This document is not the contract for:

- full multilingual review UI
- complete promotion UI
- prop registry redesign
- accessory storage migration
- pass_3 / pass_2c unification
- provider-specific prompt tuning

Those remain separate or deferred workstreams.

---

## Evidence Posture

External research supports the direction of this contract, not its exact schema.

Broad-source validation supports these general production practices:

- model sheets and character bibles preserve consistent visual references,
  turnarounds, expressions, poses, color guides, and key props/accessories
- costume, wardrobe, accessory, hand prop, personal prop, and set dressing are
  usually separated by use, responsibility, and continuity role
- creative alternatives, drafts, localized text, and approved assets benefit from
  explicit status, metadata, ownership, and audit trails
- single-case wardrobe beats should remain case notes or regression fixtures
  until they generalize through repeatable continuity criteria

External research does not prove that:

- every review-only draft must contain one fixed field set
- `silhouette + palette` is a universal hard gate for every character type
- item names determine storage categories
- external workflow terms should become Step3 field names

Implementation must translate research into current Step3 terms instead of
copying research or workflow vocabulary directly.

---

## Current Code Anchors

The current Step3 implementation already has these relevant structures:

- `biometric_description_en`
- `base_styling_core_en`
- `styling_description_en` as a legacy mirror/fallback source
- `default_outfit_state_en`
- `removable_layers[]`
- `generated_variants[]` as raw generated proposal input
- `variantSuggestions` as review-required variant suggestions derived from generated proposals
- `variants[]` as the existing accepted/authoritative variant list read by render resolution
- `projectData.props[]`
- `render_state.characters[charId].activeVariantId`
- `render_state.characters[charId].resolvedAppearanceState`
- `proposalStateByCharacter`
- `pass_3_recurring_main_proposal`
- `characterSheetCreativeDrafts`

Current reality constraints:

- biometric and styling have separate V2 authority paths
- `activeVariantId` is scene-level resolution, not character-global authority
- render resolution reads accepted `variants[]`, not `variantSuggestions` directly
- `projectData.props[]` is still a simple array, not a full prop registry
- `proposalStateByCharacter` and `characterSheetCreativeDrafts` are separate
- creative drafts are review-only and must not auto-write into authority fields

---

## Authority Invariants

These invariants are stronger than every other rule in this document.

Creative or AI-draft material must not automatically write to:

- `selectedValue`
- `approvedPrompt`
- `legacyFields`
- production prompt inputs
- new `selectedSource` values

Approved movement into V2 authority must still route through explicit
`manual_override` behavior defined by the V2 authority system.

Appearance-boundary diagnostics do not prove authority provenance. A styling or
biometric phrase that survives boundary classification still needs the V2
authority provenance gate before it can enter `selectedValue`, `approvedPrompt`,
`legacyFields`, or production prompt inputs. In particular, flat prose fields
without candidate-level provenance metadata remain review/candidate text, not
`detected_state approved` authority.

Do not introduce these terms as implementation fields for this workstream:

- `lifecycleStatus`
- `selectedSource = user_approved`
- `approved_design`
- `late_default` as a new field
- a new top-level `Character Authority` store
- a real `Prop Registry` unless a separate prop-system contract approves it

---

## Core Decision Model

Classify every visual detail by role, not by item name.

Ask these questions in order.

1. Does it describe stable face/body identity?
   - If yes, it belongs to biometric identity.

2. Does it remain true after removable clothing, accessories, props, and scene
   actions are stripped away?
   - If yes, it may belong to base styling.

3. Is it a recurring worn assembly that defines the character's usual dressed
   state, but is not biometric identity?
   - If yes, it may belong to default outfit state.

4. Is it worn on the body and detachable without redefining the character?
   - If yes, it is a removable layer or accessory.

5. Is it handled, carried, handed over, pocketed, dropped, mounted, or otherwise
   manipulated as an external object?
   - If yes, it belongs to prop continuity / scene state, not styling authority.

6. Is it a temporary condition, damage, weathering, pose, action, or scene beat?
   - If yes, it belongs to object state or scene-local action state.

7. Is it an approved alternate look with real continuity weight beyond a simple
   layer toggle?
   - If yes, it may be a character variant.

Item names are examples only. Cardigan, glasses, ribbon, bag, letter, umbrella,
weapon, and similar nouns do not decide category by themselves.

---

## Boundary Categories

| Category | Definition | Current Step3 target | Key test |
|---|---|---|---|
| Biometric Identity | Stable face/body identity anchors | `biometric_description_en` and biometric V2 path | Would changing this alter who the character is? |
| Base Styling | Stable style anchor that survives removable layer stripping | `base_styling_core_en`, `styling_description_en` mirror/fallback | Is it still true when layers/props/actions are removed? |
| Default Outfit State | Recurring dressed assembly layered over base styling | `default_outfit_state_en` | Is it a recurring default, not a toggle beat? |
| Removable Layer | Detachable worn layer with wardrobe continuity | `removable_layers[]` | Can it be put on/off without redefining identity? |
| Accessory | Smaller worn item, often identity-supporting but not full outfit silhouette | currently often shares `removable_layers[]` | Is it worn/passive rather than handled? |
| Carried Prop | External object carried, held, handed over, pocketed, or manipulated | `projectData.props[]` plus scene usage | Is interaction/ownership/location more important than worn styling? |
| Object State | Temporary condition of an item/look | render/scene continuity or future overlay | Is it damage/weathering/condition rather than base truth? |
| Character Variant | Approved alternate look or major continuity branch | existing `variants[]` / variant activation system; `generated_variants[]` and `variantSuggestions` remain proposal/suggestion inputs until explicitly accepted | Is it heavier than a removable layer toggle? |
| Scene-local Action State | Per-scene action wording or pose/action beat | `render_state` / scene flow | Is it happening now rather than describing stable appearance? |

---

## Classification Principles

### 1. Identity Is More Stable Than Styling

Biometric identity should not be inferred from role, relation, name, costume,
object, or mood.

Examples of protected biometric concepts:

- face shape
- eye construction
- body proportion
- age/maturity/body-development impressions

### 2. Styling Is More Stable Than Wardrobe State

Base styling may include stable hair, stable style silhouette, and persistent
style anchors. It should not absorb explicit on/off wardrobe transitions or
scene-local object interactions.

### 3. Default Outfit Is Recurrence, Not a Hiding Place

`default_outfit_state_en` is for a recurring dressed state. It should not hide a
specific put-on/take-off beat, one-scene overlay, or carried prop interaction.

### 4. Removable Layer Is Lighter Than Variant

A removable layer alone does not create a variant. A variant requires stronger
continuity weight, such as a major alternate look, transformation, time jump,
formal/battle-damaged official state, or explicitly approved activated branch.

### 5. Accessory and Prop Are Separated by Use

The same object type can be classified differently depending on use:

- glasses worn passively can be accessory-like
- glasses repeatedly handled as an object can become prop-like
- a bag worn as part of an outfit can be accessory/removable-like
- a bag picked up, handed over, opened, dropped, or tracked by location is
  prop/scene-continuity-like

### 6. Creative Drafts May Explore, But Must Preserve Boundaries

Creative review-only output may be imaginative, but it must label or separate
base, default outfit, removable, accessory, prop, object state, and variant/state
ideas instead of flattening them into one authoritative sentence.

### 7. Regression Cases Are Not Population Definitions

TEST1, Ella, Unni, and cardigan-related cases are valuable regression cases.
They do not define the whole design population.

A rule can graduate from case note to general policy only when it is expressed in
role-based terms and still works for other character types such as non-human,
crowd, uniformed, armored/equipment-heavy, prop-centric, or non-soft-styling
characters.

---

## Lane Write Contract

### Grounded / Canonical Lane

Allowed targets, subject to evidence and quality gates:

- `biometric_description_en`
- `base_styling_core_en`
- `styling_description_en` as mirror/fallback
- `default_outfit_state_en`
- `removable_layers[]`
- variant proposal / normalization outputs, with accepted activation-ready
  variants routed through the existing variant system; no direct
  `activeVariantId` update

This lane must preserve authority boundaries because its outputs can connect to
official authority paths.

### Creative / Review-only Lane

Allowed destination:

- `characterSheetCreativeDrafts`

Candidate storage shape, `candidateStatus`, `authorityLevel`, and
`promoted_snapshot` semantics are governed by
`Step3 Creative Drafts Single Schema Contract.md`. This document only defines
appearance-boundary classification.

Allowed content:

- review-only candidate prose
- exploratory styling ideas
- boundary-compliant slot proposals
- boundary-compliant removable/accessory/variant/prop notes
- localized or reviewer-facing helper text when later UI work supports it

Not allowed without explicit future promotion/edit flow:

- direct writes to V2 authority fields
- direct writes to production prompt inputs
- implicit replacement of `proposalStateByCharacter`
- direct `activeVariantId` updates

---

## Prose Requirements

### Base Styling Prose

Should focus on stable style anchors.

Examples of acceptable content:

- stable hair style or texture
- stable style silhouette
- persistent palette anchor if truly recurring
- stable style motif if not a removable/prop/action state

### Review-only Creative Prose

Should remain reviewable and structured.

Acceptable patterns:

- compact summary plus labeled detail slots
- explicit separation of base/default/removable/accessory/prop/variant ideas
- weak/generic warnings rather than hard rejection for heuristic quality issues

Risky patterns:

- one sentence mixing hair, dress, cardigan, held letter, and late-story state as
  if all were one stable official appearance
- localized summary treated as authority record
- generic pretty/fantasy/everyday prose without readable structure or role
  utility

---

## Decision Table

| Detail | Preferred classification | Why |
|---|---|---|
| Stable soft wavy hair | Base Styling | Survives removal of wardrobe layers |
| Recurring uniform assembly | Default Outfit State | Recurring worn state, not biometric identity |
| Coat/cardigan with put-on/take-off beat | Removable Layer first | Toggle state should not rewrite base |
| Glasses worn passively throughout | Accessory-like, currently may share `removable_layers[]` | Worn/passive item; not a handled prop by default |
| Glasses repeatedly picked up/handed over | Prop/scene continuity candidate | Interaction becomes the key continuity fact |
| Letter held, pocketed, handed over | Carried Prop + Scene-local Action State | Handled object with changing state/location |
| Muddy or torn coat | Object State on layer | Condition overlay, not base identity |
| Battle-damaged official redesign | Character Variant candidate | Major alternate continuity state |
| `puts on cardigan` | Scene-local Action State | Action wording, not stable appearance prose |

---

## Known Failure Classes

These are failure classes, not item-specific policy definitions.

1. Authority bleed
   - review-only draft text appears in official fields without explicit promotion

2. Boundary flattening
   - base, default outfit, removable, prop, and variant/state text collapse into
     one fake stable description

3. Transition hiding
   - explicit put-on/take-off/keeps-wearing beats are absorbed into base/default
     fields without policy review

4. Prop/styling collapse
   - held, handed, pocketed, or dropped objects become stable styling truth

5. Variant inflation
   - simple removable layer changes become variants without continuity weight

6. Case overfit
   - a rule written for Ella/Unni/cardigan/TEST1 becomes a global item-name rule

---

## Minimum Test Expectations

Phase 1 implementation should test these generalized behaviors:

1. explicit wardrobe transitions do not promote removable items into base styling
2. default outfit state does not absorb toggle beats
3. carried props do not enter styling authority
4. scene-local action wording does not become canonical prose
5. creative review-only summaries preserve base/removable/variant/prop boundaries
6. `activeVariantId` remains scene-level resolution
7. creative draft output cannot auto-write into `selectedValue`, `approvedPrompt`,
   `legacyFields`, or production prompt inputs
8. role/relation/name do not generate biometric age/maturity/body-development
   output
9. TEST1-derived fixtures name the generalized rule being tested

---

## Phase 1 Implementation Priority

Implement in this order:

1. role-based boundary classification and normalization for grounded and creative
   styling outputs
2. runtime validation for clear bleed cases: carried prop, scene action wording,
   removable/variant flattening
3. creative-lane prose compliance for review-only summaries/detail text
4. regression tests for late-state cardigan and similar transition cases, written
   as generalized transition-boundary tests
5. warnings for heuristic quality problems such as weak readable structure or
   generic styling, not hard authority gates
6. keep `pass_3_recurring_main_proposal` / `proposalStateByCharacter` separate
   from creative draft storage

Do not begin Phase 1 by redesigning variant storage, accessory storage, prop
registry, or pass_3/pass_2c unification.

---

## Final Contract Summary

The contract is not "cardigan rules" or "Ella rules".

The contract is:

- classify by continuity role, not item name
- keep identity, styling, wardrobe state, props, variants, and scene actions in
  separate lanes
- keep creative drafts review-only until explicit V2 promotion/edit flow
- use specific failures as regression tests, not population definitions
