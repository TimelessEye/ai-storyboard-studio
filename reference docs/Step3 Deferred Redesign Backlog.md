# Step3 Deferred Redesign Backlog

## Purpose

This document captures redesign opportunities that are **not** in the current
implementation scope, but are valuable enough that we do not want to lose them.

These are not approved workstreams yet.

They are deferred because:

- the current policy boundary is not fully closed yet
- opening them now would enlarge scope and regression risk
- the current highest-value work is still boundary enforcement and anti-bleed validation

Use this document as a parking lot for good architectural ideas that should be
revisited once the current boundary rules are landed and tested.

---

## How to Read This Document

Each item below answers:

1. what the redesign idea is
2. what problem it could solve
3. why it is deferred right now
4. what conditions should be true before we open it

---

## Deferred Item 1. Variant / Storage Redesign

### Idea

Revisit the current variant storage and activation model more fundamentally,
rather than only patching boundary bleed around it.

Possible future directions:

- clearer separation between recurring default outfit state and activated variant state
- explicit late-story recurring look policy
- cleaner alignment between `generated_variants[]`, `variantSuggestions`, and scene activation

### Why it could help

- reduce ambiguity between default outfit state and variant
- make late-story recurring looks easier to model consistently
- reduce duplication between base/default/removable/variant descriptions

### Why it is deferred now

- the policy boundary is still not fully closed:
  - when does a late-story recurring look stay removable/default?
  - when does it become a variant?
- opening storage redesign before closing that policy risks building the wrong schema
- current live failures are more immediately caused by boundary bleed than by the absence of a new storage model

### Conditions before opening

- late-story recurring look policy is explicit
- removable vs variant rule is stable enough to test
- current anti-bleed validation has landed
- cardigan-type regressions are under control

---

## Deferred Item 2. Dedicated Accessory Storage

### Idea

Split accessory from the current broader removable-layer bucket, at least
semantically and possibly structurally.

Possible future directions:

- separate accessory array/store
- accessory-specific normalization and UI
- explicit distinction between identity-supporting wearable items and larger removable outerwear

### Why it could help

- reduce ambiguity between glasses/ribbon/hat versus coat/cardigan/jacket
- improve continuity handling for small worn items
- make creative generation and review wording more precise

### Why it is deferred now

- current code still treats many accessory-like items inside `removable_layers[]`
- splitting storage now would force broader migration across:
  - extraction
  - normalization
  - UI display
  - prompt building
  - legacy data handling
- we can get meaningful value first by enforcing semantic separation without forcing storage separation yet

### Conditions before opening

- semantic classification is stable in the contract
- current boundary validation is landed
- we know which existing data patterns truly need separate storage rather than semantic labeling only

---

## Deferred Item 3. Real Prop Registry

### Idea

Evolve the current `projectData.props[]` model into a more registry-like system.

Possible future directions:

- prop identity and asset-definition structure
- holder / owner / anchor semantics
- scene-level state transitions
- clearer distinction between prop asset, prop usage, and prop continuity

### Why it could help

- stronger carried-prop continuity
- better handling of handoff / drop / pocket / held-by relationships
- cleaner separation between character appearance and object continuity

### Why it is deferred now

- current `projectData.props[]` is still a simple array, not a true registry
- turning it into a registry would touch save/load, render flow, continuity logic, and likely UI
- the immediate Step3 failures can still be improved substantially without a full prop-system redesign

### Conditions before opening

- the carried prop vs accessory vs object-state boundary is stable
- the team decides prop continuity is a first-class workstream
- we are ready to define registry fields, not just conceptual labels

---

## Deferred Item 4. Existing Proposal Path and Creative Draft Adapter / Unification

### Idea

Revisit the relationship between:

- `pass_3_recurring_main_proposal` / `proposalStateByCharacter`
- `pass_2c_creative_styling_generation` / `characterSheetCreativeDrafts`

Possible future directions:

- an adapter layer between the two proposal systems
- a unified proposal review surface
- eventual schema unification, if justified

### Why it could help

- reduce confusion from parallel proposal paths
- improve dedupe / priority / approval reasoning
- make review flow more coherent

### Why it is deferred now

- the two systems do not currently mean the same thing
- they have different storage, provenance, and review semantics
- forcing unification too early would create duplicate/priority bugs before the underlying boundary rules are stable

### Conditions before opening

- the role of `pass_3` versus `pass_2c` is explicitly frozen
- candidate kinds and approval semantics are mapped
- current boundary enforcement is landed so we are not merging two unstable systems

---

## Deferred Item 5. Case-Overfit Principle Audit

### Idea

Audit the Step3 appearance and creative-lane principles for overfitting to the
current TEST1 sparse-character failures, especially Ella / Unni and the
cardigan-related examples.

This is not a new implementation workstream by itself. It is a later principle
audit to make sure the rules remain general across projects.

### Why it could help

- catch rules that were accidentally shaped around one small test story
- prevent item-specific rules like "cardigan means removable" from becoming
  global design policy
- verify that sparse-script fixes still work for other genres, genders, age
  ranges, non-human characters, crowd characters, and different wardrobe logic
- keep TEST1 useful as a regression case without treating it as the whole design
  population

### Why it is deferred now

- current boundary enforcement still needs to land first
- auditing overfit before the first implementation pass would expand scope
  without giving us stable behavior to inspect
- the immediate problem is still boundary bleed and creative-lane prose
  compliance, not a full cross-project generality audit

### Conditions before opening

- Phase 1 boundary enforcement has landed
- late-state cardigan regressions are covered by tests
- at least one or two non-TEST1 sample projects are available for comparison
- the audit reviews both docs and code, not only prose principles

### Audit Questions

- Did any rule become too specific to Ella, Unni, cardigan, or sparse two-character
  TEST1?
- Did any item name become a global rule instead of using script-continuity role,
  transition behavior, and authority level?
- Did a sparse-script workaround become a general Step3 policy?
- Do the creative draft quality rules over-prefer soft, feminine, wardrobe-heavy,
  or human-only examples?
- Do prompt, retry, and validation changes suppress valid outputs in projects
  unlike TEST1?

### Working Principle

TEST1 is a failure-reproduction and regression case, not the full population for
Step3 design rules.

---

## Deferred Item 6. Authority / Draft Review UI and Promotion UX

### Idea

Redesign the character card UI so users do not have to read official authority
text and review-only draft text as two parallel main descriptions.

Possible future directions:

- show one representative description per slot by default
- use official authority as the representative text when it is approved
- use the best review-only draft as a clearly labeled fallback when authority is
  missing or too sparse
- move alternate drafts into a collapsed "AI candidates / review suggestions"
  panel
- support edit-and-confirm flow that promotes a user-reviewed draft through the
  existing `manual_override` path
- support localized review text for users who cannot comfortably review English
  candidate prose

### Why it could help

- avoid duplicate-looking descriptions when authority and draft are similar
- avoid empty-looking character cards when authority is missing but useful
  review-only drafts exist
- reduce user confusion between "official character sheet authority" and
  "AI draft / review-only candidate"
- make sparse-character workflows more practical: users can edit a draft and
  explicitly confirm it instead of manually rebuilding the character sheet from
  scratch

### Why it is deferred now

- current UI intentionally exposes authority and draft side by side for testing
  and debugging
- promotion workflow and localization are product UX decisions, not Phase 1
  boundary-enforcement requirements
- changing presentation now could hide useful diagnostics while the Step3
  authority/draft boundary is still being validated

### Conditions before opening

- Phase 1 boundary enforcement has landed and passed live regression checks
- authority/draft storage semantics remain stable:
  - creative drafts do not auto-write `selectedValue`
  - creative drafts do not auto-write `approvedPrompt`
  - creative drafts do not auto-write legacy fields
  - explicit promotion still routes through existing V2 `manual_override`
- the team is ready to design the user-facing review flow, including:
  - single representative description
  - candidate drawer / collapsed review panel
  - edit-before-confirm
  - localized review display

### Working Principle

Development UI may expose authority and draft in parallel. Product UI should
prefer one representative description per slot, with draft candidates shown as
reviewable alternatives rather than as duplicate main text.

---

## Deferred Item 7. Narrative Context Mode / Time-World Segmentation

### Idea

Support source material that moves between different narrative worlds or time
contexts, such as sermons, teaching scripts, essays, or commentary that alternates
between:

- biblical or historical story-world scenes
- present-day social examples
- everyday analogies
- direct audience address
- abstract theological, moral, or explanatory discourse

### Why it could help

- prevent Step3 from treating all extracted characters, locations, and props as
  if they belong to one continuous scene world
- allow biblical figures, modern examples, and rhetorical audience references to
  remain separated by context
- reduce false continuity between "inside the biblical story" and "speaker
  commentary about today"
- prepare Step4/Step5 to choose the correct visual context when a script changes
  time period, setting, or discourse mode

### Why it is deferred now

- current Step3 closeout is focused on candidate admission, authority boundaries,
  world extraction input, and recall safety
- narrative-mode segmentation affects Step3 extraction, Step4 scene structure,
  and Step5 prompt composition together
- opening it now would risk mixing world extraction fixes with broader script
  interpretation and render-context policy

### Conditions before opening

- Step3 world extraction mini-contract has landed and been tested on live scripts
- Step3 can preserve world candidates and diagnostics without forcing premature
  materialization
- Step4/Step5 authority consumers are ready for a context-mode audit
- sample scripts are available that intentionally move between biblical scenes,
  present-day commentary, and everyday examples

### Working Principle

A sermon or teaching script may contain multiple visual/context modes. Step3
should eventually distinguish story-world entities from commentary examples and
audience-facing discourse instead of collapsing them into one continuous world.

---

## Deferred Item 8. Sound Cue / Environmental Event Classification

### Idea

Decide how Step3 should classify script-backed cues that are part of the world
but are not straightforward visible props or locations.

Examples:

- ferry horn sounds
- alarm rings
- rain starts
- loudspeaker announcement
- offscreen machinery hum
- distant crowd noise

### Why it could help

- prevent valid world cues from silently disappearing when they are not props
- avoid incorrectly materializing sound cues as physical prop assets
- prepare Step4/Step5 to use environmental events when they matter for scene
  mood, continuity, or prompt composition
- keep world extraction from becoming a growing noun allowlist

### Why it is deferred now

- current Step3 materialization still has only compact `locations[]` and
  `props[]` outputs
- sound cues may belong to scene events, location atmosphere, offscreen set
  features, or review-only diagnostics depending on usage
- implementing this without a contract could create either false props or lost
  prompt-relevant scene information

### Conditions before opening

- review external or industry-standard approaches for script event, sound cue,
  and environmental entity handling
- define whether the first implementation target is diagnostics/review-only or
  persisted scene/world structure
- decide how Step4 and Step5 should consume these cues without weakening
  approved authority boundaries
- add regression fixtures that include sound cues without adding noun-specific
  allow/deny lists

### Working Principle

A sound cue can be script-backed and visually/prompt-relevant without being a
prop. Step3 should classify it by role and downstream use, not by object name.

---

## Current Rule

For the current phase:

- implement boundary enforcement first
- do not open these redesign items inside the same patch stream
- revisit them only after Phase 1 scope has landed:
  - anti-bleed runtime validation
  - creative-lane prose boundary compliance
  - late-state cardigan regression tests

---

## Immediate Next Scope Still Preferred

Before any deferred redesign above, prefer:

1. anti-bleed runtime validation
2. creative-lane prose boundary compliance
3. late-state cardigan regression tests

These give us the highest-confidence improvement with the lowest architectural blast radius.
