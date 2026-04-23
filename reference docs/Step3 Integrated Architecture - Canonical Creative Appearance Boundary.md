# Step3 Integrated Architecture - Canonical Creative Appearance Boundary

## Purpose

This document integrates the current Step3 code reality with the recent research bundles and review notes.

It is a higher-level architecture document for:

- the existing grounded/canonical Step3 pipeline
- the newer creative/review-only generation lane
- appearance boundary rules across base styling, removable layers, variants, accessories, props, and scene-local states
- promotion and approval boundaries

This document does **not** replace:

- `Step3 Character Sheet Authority Serve systerm reconstruction PLAN v4.md`
- `Step3 Authority V2 蹂닿컯 ?먯튃.md`
- `Step3 Creative Drafts Single Schema Contract.md`
- `Step3 Creative Draft Generation Integrated Design.md`
- `Step3 Creative Styling Generation Lane Design.md`

Instead, it provides the missing integrated view so we can stop solving Step3 one symptom at a time and start implementing against a stable boundary model.

---

## Current Code Reality

### Real Step3 pass structure

The current implementation uses the following runtime order:

1. `pass_0_character_index`
2. `pass_1b_world_evidence`
3. `pass_1a_character_evidence`
4. `pass_2_character_synthesis`
5. `pass_2r_biometric_recovery`
6. V2 authority materialization
7. `pass_3_recurring_main_proposal`
8. `pass_2c_creative_styling_generation`

Important clarifications:

- `pass_3_recurring_main_proposal` already exists.
- `pass_3` stores to `proposalStateByCharacter`, not `characterSheetCreativeDrafts`.
- `pass_2c_creative_styling_generation` stores review-only candidates into `characterSheetCreativeDrafts`.
- `pass_3` and `pass_2c` are not the same system.
- `pass_3` is currently non-blocking.
- `pass_2c` is also currently treated as non-blocking.

### Existing lane split

At the architectural level, Step3 currently has three parallel concerns:

1. **Grounded Canonical Lane**
2. **Existing Proposal Path**
3. **Creative Review-only Lane**

These are separate in intent and must remain separate in storage and promotion.

```text
script
  -> Grounded Canonical Lane
      -> pass_0_character_index
      -> pass_1b_world_evidence
      -> pass_1a_character_evidence
      -> pass_2_character_synthesis
      -> pass_2r_biometric_recovery
      -> V2 authority materializer

  -> Existing Proposal Path
      -> pass_3_recurring_main_proposal
      -> proposalStateByCharacter

  -> Creative Review-only Lane
      -> pass_2c_creative_styling_generation
      -> characterSheetCreativeDrafts
```

---

## The Five Systems We Actually Need

Step3 is no longer one pipeline problem. It is five boundary systems that must fit together.

### 1. Grounded Canonical System

Responsible for:

- script-grounded evidence extraction
- canonical-friendly synthesis
- approved display
- official continuity anchors
- downstream production truth

Key fields:

- `characterSheetAuthorityV2`
- `characterSheetBiometricProjection`
- `characterSheetVariantProjection`
- `selectedSource`
- `selectedValue`
- `lifecycle`
- `approvedPrompt`
- `legacyFields`

Important note:

- `approvedPrompt` remains part of the authority contract vocabulary, but scene/render resolution in the current code path is handled through resolved appearance state rather than by directly treating `approvedPrompt` as scene-local render truth.

### 2. Creative Review-only System

Responsible for:

- sparse-script creative proposals
- review-only exploration
- non-canonical styling candidates
- primary review candidate selection

Key field:

- `characterSheetCreativeDrafts`

### 3. Appearance Boundary System

Responsible for separating:

- base appearance
- removable layer
- accessory
- carried prop
- object state
- character variant
- scene-local action state

This is currently the most important unresolved design boundary.

Important note:

- This system does not yet exist as an explicit implementation layer in code.
- The current implementation uses a simpler four-layer taxonomy:
  1. base look
  2. default outfit state
  3. removable layers
  4. activation-ready variants
- The seven-category model below is a proposed refinement for future implementation and contract work.
- In the current code, accessory/removable distinctions are not fully separated yet, and carried props are still largely handled outside character styling authority.

### 4. Promotion / Approval System

Responsible for:

- review-only display
- user approval
- user rejection
- manual override
- promotion into official authority

### 5. Presentation / UX System

Responsible for:

- official vs AI proposal display
- review language
- slot-level inspection
- future multilingual review UX

This layer is important, but it should not be allowed to redefine the data contracts above.

---

## Core Architectural Decision

### Grounded truth and creative proposals are different species of data

The system must treat the following as different data classes:

- **canonical truth**
- **review-only candidate**
- **scene-local state**
- **prop continuity**

The main failure mode we must avoid is allowing a review-only or scene-local concept to pretend to be canonical identity truth.

Examples:

- a cardigan that turns on later in the story must not silently become base styling prose
- a carried letter must not become a permanent costume attribute
- a temporary wet/bloody/torn state must not become a permanent biometric or styling anchor
- a creative styling proposal must not auto-write into approved prompt fields

---

## Unified Boundary Model

This section defines the integrated classification model we should use going forward.

### A. Base Appearance

Definition:

- stable identity anchor
- persistent body/face/hair foundation
- stable base outfit foundation needed for the character to remain visually coherent

Belongs to:

- canonical truth
- official character sheet
- authority-facing summary

Implementation note:

- In the current V2 authority model, biometric identity and base styling are separate authority paths with independent `selectedSource`, `selectedValue`, `lifecycle`, and quality gates.
- The unified term "Base Appearance" is architectural shorthand, not a proposal to merge biometric and styling into one literal authority field.

Should include:

- biometric identity anchors
- stable base garment silhouette
- stable hair mass / stable hair identity
- only the clothing that still leaves a coherent character if all removable layers are removed

Should not include:

- removable outerwear that turns on/off in the story
- scene-local carried object
- temporary object state
- one-off action wording

### B. Removable Layer

Definition:

- additive wardrobe layer that can be toggled on/off without destroying the base character identity

Examples:

- cardigan
- coat
- jacket
- scarf
- shawl

Belongs to:

- wardrobe continuity, not base prose
- removable layer notes / removable layer storage

Important note:

- The current codebase already has a removable-layer concept.
- Accessory is not yet cleanly separated from removable layers everywhere in implementation, so that distinction should be treated as a refinement target rather than as a fully landed storage split.

### Between A and B: Default Outfit State

Definition:

- story-wide recurring default outfit expression that is stronger than a bare base look but still lighter than a removable layer toggle or a full variant

Belongs to:

- canonical-friendly grounded styling synthesis
- wardrobe continuity for the character's recurring default presentation

Important note:

- This corresponds to the existing `default_outfit_state_en` idea in the current grounded taxonomy.
- It should not be lost when moving from the current four-layer model to the richer seven-category boundary model.

Should not automatically become:

- base styling
- biometric identity
- generated variant

unless a later explicit rule decides it is effectively permanent and identity-defining.

### C. Accessory

Definition:

- wearable or attached item that supports character identity without fully reauthoring the body or main outfit silhouette

Examples:

- glasses
- ribbon
- necklace
- watch
- hat

Important note:

Accessory is not the same as removable outerwear.
Accessory is usually smaller-scale and identity-supporting, while removable outerwear changes the wardrobe silhouette more strongly.

### D. Carried Prop

Definition:

- independent object the character holds, carries, pockets, drops, hands over, or interacts with as an external entity

Examples:

- bouquet
- letter
- photo
- bicycle
- bag when actively carried rather than worn as stable costume gear

Belongs to:

- prop continuity
- prop registry / scene continuity mapping

Should not become:

- base styling prose
- removable wardrobe layer
- character variant by default

### E. Object State

Definition:

- physical condition applied to an existing asset

Examples:

- muddy
- wet
- torn
- bloodied
- weathered

Belongs to:

- scene or continuity state
- state overlay / continuity record

Should not become:

- canonical identity by default

### F. Character Variant

Definition:

- approved, activation-ready character-level alternate look or state that is large enough to override the base appearance at runtime

Examples:

- battle-damaged official look
- formal official look
- major time-jump redesign
- approved transformed state

Not every on/off wardrobe change is a variant.

A variant is heavier than a removable layer and must be treated as a separately activatable state with real continuity value.

### G. Scene-local Action State

Definition:

- temporary per-scene or per-shot action wording

Examples:

- puts on cardigan
- holding letter
- drops photo
- looking back
- running

This belongs in scene or continuity state, not in base identity prose.

---

## Practical Classification Rules

### Rule 1. Base prose must remain static

Base prose should describe stable identity and stable default look.

It must not contain:

- puts on / takes off / wearing now / not wearing now
- holding / carrying / pocketing / dropping
- temporary state overlays
- scene-tied directorial phrasing

### Rule 2. Outerwear with a real on/off transition is removable by default

If the script contains a meaningful wardrobe transition:

- before: not wearing cardigan
- later: puts on cardigan
- after: continues while wearing cardigan

then the cardigan is removable wardrobe state first, not base prose first.

It may later support:

- a default late-story state
- an activation-ready variant

but it should not be silently merged into base styling summary just because it recurs later.

### Rule 3. Carried objects are not wardrobe by default

If an object is:

- held in hand
- pocketed
- dropped
- handed over
- picked up from scene space

it should be treated as a carried prop or object interaction, not as styling.

### Rule 4. Accessory and prop are not the same

If an item is primarily worn on the body and passively displayed, it trends accessory.

If an item is actively manipulated, transferred, pocketed, or dropped, it trends carried prop.

### Rule 5. A variant must be stronger than a layer toggle

Variant should require at least one of:

- strong recurring activated state
- narrative significance
- clear continuity identity
- significant silhouette or state change

"wearing cardigan" is not automatically a variant unless the system explicitly decides that the later state should be treated as a separately activatable canonical look.

### Rule 6. Review-only creative candidates must follow the same boundary rules

This is where the current system is still weak.

Even if a creative styling candidate is useful, it must still avoid collapsing:

- removable outerwear
- variant note
- carried prop

into one flat base styling sentence.

### Current taxonomy to proposed boundary mapping

| Current code taxonomy | Proposed boundary mapping | Notes |
|---|---|---|
| `biometric_description_en` / identity anchor | A. Base Appearance (biometric side) | Separate V2 authority path from styling; independent `selectedSource`, `lifecycle`, and quality gates. |
| `base_styling_core_en` / base look | A. Base Appearance | Styling side only; biometric identity remains a separate authority path. |
| `default_outfit_state_en` | Between A and B: Default Outfit State | Existing intermediate layer that should remain explicit. |
| `removable_layers[]` | B. Removable Layer, and partly C. Accessory | Accessory is not yet fully split in current storage. |
| `generated_variants[]` / variant suggestions | F. Character Variant | Largely aligned. |
| scene render state / resolved appearance | G. Scene-local Action State and scene-local variant activation | Scene-local resolution, not character-global authority. |
| `projectData.props[]` and scene prop handling | D. Carried Prop / E. Object State | Still separate from styling authority. |

---

## Current Known Failure Pattern

The current creative styling lane is capable of generating useful review-only candidates, but it still risks mixing boundaries inside `detailText` and `reviewSummary`.

Observed example:

- base-like styling candidate includes `light pink cardigan`
- existing removable layer already contains `light pink cardigan`
- existing variant already contains `wearing the light pink cardigan`

This causes:

- base / removable / variant duplication
- continuity ambiguity
- inflated prose that looks more authoritative than it really is

Therefore:

**Creative styling quality is not enough by itself. Boundary fidelity matters just as much.**

---

## Official vs Review-only Display

The current UI intentionally shows two different paths:

1. official/review display path from V2 authority materialization
2. separate AI draft path from `characterSheetCreativeDrafts`

This separation is correct in principle.

Why the texts differ:

- the upper display is authority-oriented and filtered
- the lower AI draft is rawer and more exploratory

This is acceptable.

What is not acceptable:

- review-only candidate text silently becoming official-looking base prose
- users having no way to tell whether a line is canonical or just proposal

---

## Promotion Boundary

Promotion must remain explicit.

### Hard rules

- no automatic write from creative draft to `selectedValue`
- no automatic write from creative draft to `approvedPrompt`
- no automatic write from creative draft to `legacyFields`
- no automatic write from creative draft to production prompt

### Allowed path

Only explicit user promotion or user edit may move a review-only candidate into V2 official authority, and that promotion must land through:

- `manual_override`

with provenance preserved.

---

## Storage Model We Should Aim For

This is the conceptual target, not a literal existing schema.

```json
{
  "character": {
    "canonicalAuthority": {
      "biometricIdentity": {},
      "baseStyling": {},
      "approvedVariants": {},
      "wardrobeContinuity": {
        "defaultOutfitState": {},
        "removableLayers": [],
        "accessories": []
      }
    },
    "creativeDrafts": {
      "biometric": {
        "candidates": []
      },
      "styling": {
        "candidates": []
      },
      "fullCharacter": {
        "candidates": []
      }
    }
  },
  "propRegistry": {},
  "sceneContinuity": {
    "perSceneState": {
      "activeVariantId": "",
      "resolvedAppearanceState": {},
      "propInteractions": []
    }
  }
}
```

Interpretation:

- character appearance truth stays with character authority
- review-only AI proposals stay in creative drafts
- props do not live inside styling truth by default
- scene-local interactions live in continuity state, not identity truth
- `activeVariantId` is scene-local, not global character authority
- a character may activate different variants in different scenes without changing their character-level canonical authority

---

## What The Next Design Work Should Focus On

We do not need another endless round of local fixes first.

The next high-value design step is:

### Workstream 1. Appearance Boundary Contract

Create an implementation-grade contract for:

- base appearance
- removable layer
- accessory
- carried prop
- object state
- character variant
- scene-local action state

This should become the rulebook both the grounded lane and the creative lane must obey.

### Workstream 2. Creative Lane Boundary Compliance

Update creative generation and normalization so that generated review-only prose cannot flatten the categories above into one sentence.

### Workstream 3. Promotion UX Contract

Define how review-only candidates become official truth without requiring users to read English prose as the only review interface.

### Workstream 4a. Wardrobe / Accessory Continuity

Define how removable layers, default outfit state, and accessories interact without collapsing into flat base prose.

### Workstream 4b. Prop Continuity

Define how carried props, object-state overlays, and scene-local interactions are tracked without becoming costume truth.

### Workstream 4c. Variant Activation Rules

Define how variants are activated per scene without collapsing removable layers, props, and action states into a single variant bucket.

### Workstream 5. Multilingual Review / Promotion UX

Define a review and promotion interface that does not require users to judge English prose directly, and instead supports localized, slot-level inspection for official promotion decisions.

### Workstream 6. Creative Lane Output Economy and Retry Strategy

Define the long-term output budget, compact-first generation policy, retry behavior, and possible expansion path so the creative lane can stay reliable without flattening candidate quality.

---

## Anti-patterns

Do not do the following:

- weaken V2 authority gates to make drafts appear official
- move review-only styling prose into base styling because it "looks better"
- treat outerwear transition wording as stable base appearance
- treat held or pocketed object as costume by default
- treat every recurring on/off layer as a full variant
- merge `pass_3` proposal output into creative drafts without adapter and policy
- solve boundary problems only in UI while keeping mixed prose underneath
- infer age, maturity, or body development from role, relation, or name
- generate `age_impression`, `maturityBand`, or `ageBand` in any lane output

---

## Final Direction

Step3 should be treated as a layered continuity architecture, not as one monolithic prose generator.

The stable long-term shape is:

- grounded truth remains conservative
- creative exploration remains review-only
- appearance boundaries become explicit and shared
- promotion remains explicit
- props and wardrobe states get their own continuity rules

That is the path most likely to reduce repeated rework across styling, variant, and prop systems.


