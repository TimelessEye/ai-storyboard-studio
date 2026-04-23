# Step3 Creative Styling Generation Lane Design

## Purpose

This document defines a parallel Creative Styling Generation Lane for Step3.

The goal is to produce useful, review-only creative styling drafts when a script is sparse and does not contain enough character appearance or wardrobe evidence.

This document does not replace:

- `Step3 Character Sheet Authority Serve systerm reconstruction PLAN v4.md`
- `Step3 Authority V2 Supplement Principles.md` (actual Korean filename in reference docs)
- `Step3 Creative Drafts Single Schema Contract.md`
- `Step3 Creative Draft Generation Integrated Design.md`

Responsibilities:

- V2 Authority documents define official truth, approved output, legacy derivation, and diagnostics.
- Creative Draft Single Schema Contract defines review-only candidate storage, candidate status, promotion boundaries, and schema constraints.
- Creative Draft Generation Integrated Design defines useful/weak scoring, same-face/same-style warnings, and primary candidate selection.
- This document defines how to add a new Creative Styling Generation Lane beside the existing grounded/canonical passes.

Core goals:

- Preserve the existing grounded/canonical passes.
- Do not weaken V2 authority gates.
- Do not turn `pass_2_character_synthesis` into creative exploration.
- Add a separate generation lane that creates non-canonical styling proposals.
- Store generated proposals only in `characterSheetCreativeDrafts`.
- Never auto-write generated proposals into `selectedValue`, `approvedPrompt`, `legacyFields`, or production prompts.

---

## Implementation Pass Terminology

Use the real implementation pass IDs below. These names are confirmed from `Step3Analysis.jsx` and `gemini.js`.

| Pass ID / prompt label | Implementation name | Role | Creative Lane relevance |
| --- | --- | --- | --- |
| `PASS 0` | `pass_0_character_index` | Compact character index from local mention candidates | Preserved. Helps decide which characters receive later passes. Not a creative generator. |
| `PASS 1A` | `pass_1a_character_evidence` | Character-owned evidence extraction | Preserved. Provides known slots and evidence gaps for Creative Lane. |
| `PASS 1B` | `pass_1b_world_evidence` | Place/prop/world evidence extraction | Preserved. May provide scene/world context for Creative Lane, but must not duplicate character wardrobe ownership. |
| `PASS 2` | `pass_2_character_synthesis` | Deterministic character sheet synthesis / canonical-friendly draft | Preserved. Remains conservative and canonical-oriented. Do not turn it into creative exploration. |
| `PASS 2R` | `pass_2r_biometric_recovery` | Biometric recovery/enrichment candidate pass | Preserved. Feeds review/enrichment candidates, not automatic authority. |
| `PASS 3` | `pass_3_recurring_main_proposal` | Existing proposal-mode options for low-evidence recurring main characters | Existing proposal-like path. It writes to `proposalStateByCharacter`, not `characterSheetCreativeDrafts`; audit storage, schema, target overlap, and approval flow before reuse. |

Short phrase:

```text
existing grounded/canonical pipeline = pass_0_character_index + pass_1a_character_evidence + pass_1b_world_evidence + pass_2_character_synthesis + pass_2r_biometric_recovery
existing proposal-like path = pass_3_recurring_main_proposal
new lane proposed by this document = Creative Styling Generation Lane
```

Important corrections:

- `pass_0_character_index` does exist in the current implementation.
- `PASS 0` is an indexer, not evidence extraction and not creative generation.
- `pass_1b_world_evidence` is part of the Step3 analysis pipeline and may inform world/scene context.
- `pass_3_recurring_main_proposal` already exists, but this document does not assume it is sufficient. It must be treated as an existing proposal-like path to audit or integrate, not as a replacement for the new lane unless it is brought under the Creative Draft contract.
- Current `pass_3_recurring_main_proposal` storage is `proposalStateByCharacter`, keyed by `characterKey`, with value fields such as `eligibility`, `options`, `selectedOptionId`, `approvalStatus`, `passStatus`, and `characterName`.
- Current diagnostics treat `pass_3_recurring_main_proposal` as non-blocking; pass_3 failures do not close-gate the main Step3 analysis.
- Current `characterSheetCreativeDrafts.js` collection does not ingest `pass_3`; `collectCreativeDraftCandidates()` collects `pass_1a_character_evidence`, `pass_2_character_synthesis`, and `pass_2r_biometric_recovery` outputs only.
- `pass_3` schema differs from Creative Draft candidate schema. Example fields such as `styleDefaultBiometricEn`, `styleDefaultStylingEn`, `paletteFamily`, `silhouetteFamily`, `proposal_id`, and `label` require an adapter before they can become Creative Draft candidates.
- `pass_3` eligibility overlaps the new Creative Styling Generation Lane target space because both focus on sparse recurring/main characters. Do not let both systems silently generate competing proposal sets without a dedupe or priority rule.

These passes must be preserved. The new Creative Styling Generation Lane is an additional lane, not a replacement.

---

## Research Mapping

The following `_reviews` research files were used as source material. They are not implementation contracts by themselves; this document normalizes their ideas into the current V2 and Creative Draft schema.

| Research file | Adopted idea | Risk if copied directly | Normalized contract here |
| --- | --- | --- | --- |
| Review 1: Canonical pipeline beside Concept Exploration | Keep canonical pipeline and concept exploration lane separate. Use known/unknown slots. Require a promotion gateway. | `Approve -> manual_override` can be misread as direct selectedValue writes. | Promotion must go through the V2 manual override/materializer path only. |
| Review 2: Creative Styling Proposal from Sparse Script | Use role, context, genre, world tone, and cast contrast to create styling proposals. | Role/relation could leak into age or biometric authority. | Role/personality are design brief inputs only, never biometric facts. |
| Review 3: Canonical Base Styling vs Wardrobe/Variant/Concept | Separate base styling, default outfit, removable layer, activation-ready variant, and concept exploration. | `Candidate merges into selectedValue/approvedPrompt` can be read as direct write. | Generated candidate remains non-canonical until explicit user promotion through V2. |
| Review 4: Review-only Design Candidate Storage/Display/Approval | Candidate registry, review UI, promotion gateway, audit/provenance. | `Approved` status and provider/C2PA content can broaden the scope. | Use existing `candidateStatus` catalog. Treat C2PA/seed as future provider metadata, not Phase 1 scope. |
| Review 5: Add Creative Generation Lane while Preserving Evidence Extraction | Preserve evidence extraction as Fact-Constant lane; add a Narrative-Variable creative lane for unknown slots. | Provider-neutral abstraction can distract from the immediate Step3 bottleneck. | Phase 1 stays text-only and Gemini-compatible while keeping provider metadata fields extensible. |

Decision:

- The research direction is useful.
- It must be filtered through the existing V2 Authority and Creative Draft Single Schema Contract.
- Implementers should not treat the raw research files as direct contracts.

---

## Core Conclusion

The current problem is not that the existing grounded passes are useless.

The existing grounded passes are still needed for:

- script-grounded evidence extraction
- ambiguity isolation
- canonical-friendly character synthesis
- V2 authority candidate input
- trusted diagnostics and rerun traceability

The problem is that creative draft generation currently depends too heavily on the same grounded pass outputs. If `pass_2_character_synthesis` returns `Styling unobserved.`, the current Creative Draft collector has little useful styling material to show.

Current shape:

```text
script
  -> existing Step3 grounded/canonical passes
  -> pass output collector
  -> characterSheetCreativeDrafts
```

Target shape:

```text
script
  -> Grounded Canonical Lane
      -> pass_0_character_index
      -> pass_1b_world_evidence
      -> pass_1a_character_evidence
      -> pass_2_character_synthesis
      -> pass_2r_biometric_recovery
      -> V2 authority materializer
      -> approved/review diagnostics

  -> Existing Proposal Path (non-blocking)
      -> pass_3_recurring_main_proposal
      -> proposalStateByCharacter
      -> separate storage, not Creative Drafts

  -> Creative Styling Generation Lane
      -> known/unknown slot map from grounded lane outputs
      -> design brief
      -> cast contrast brief
      -> style/wardrobe family proposals
      -> characterSheetCreativeDrafts only
```

Important: `parallel` means architectural separation, not simultaneous execution. Runtime order is sequential:

```text
1. Run `pass_0_character_index`.
2. Run `pass_1b_world_evidence`.
3. Run `pass_1a_character_evidence` for selected character targets.
4. Run `pass_2_character_synthesis`.
5. Run `pass_2r_biometric_recovery` when biometric recovery is triggered.
6. Run V2 authority materialization.
7. Run `pass_3_recurring_main_proposal` for eligible sparse recurring/main characters.
8. Build known/unknown slot map from grounded outputs, current V2 state, and optionally audited `pass_3` context.
9. Run Creative Styling Generation Lane using that slot map.
10. Store generated proposals only as Creative Draft candidates.
```

This avoids generating from an empty knownSlots context.

`pass_3_recurring_main_proposal` remains an existing non-blocking proposal path until explicitly integrated. Phase 1 must either leave it separate or add a deliberate adapter into `characterSheetCreativeDrafts`; it must not accidentally duplicate or overwrite Creative Draft candidates.

---

## Pass 3 Audit Requirement

Before implementing or enabling the new Creative Styling Generation Lane, audit `pass_3_recurring_main_proposal` against the new Creative Draft contract.

Confirmed current state:

- `pass_3_recurring_main_proposal` is executed after stabilization, V2 materialization, and sparse recurring-main eligibility checks.
- It writes to `pipelineState.proposalStateByCharacter`.
- `proposalStateByCharacter` is keyed by normalized `characterKey`; values include `eligibility`, `options`, `selectedOptionId`, `approvalStatus`, `passStatus`, and `characterName`.
- It is classified as non-blocking diagnostics in the current close-gate flow.
- It does not currently write to `characterSheetCreativeDrafts`.
- `collectCreativeDraftCandidates()` does not collect `pass_3` output.
- `pass_3` output schema is proposal-oriented, not Creative Draft candidate-oriented.

Audit questions:

1. **Storage**: keep `proposalStateByCharacter` separate, or migrate/adapt `pass_3` options into `characterSheetCreativeDrafts`?
2. **Schema adapter**: if integrated, map `styleDefaultBiometricEn`, `styleDefaultStylingEn`, `paletteFamily`, `silhouetteFamily`, `proposal_id`, and `label` into normalized Creative Draft candidate fields.
3. **Target overlap**: decide how to avoid duplicate proposal generation when both `pass_3` and Creative Lane target sparse recurring/main characters.
4. **Approval flow**: decide whether `selectedOptionId` / `approvalStatus` remains separate or routes through explicit V2 `manual_override` promotion.
5. **Priority**: if both systems coexist, decide which panel appears first in UI and whether one suppresses the other for the same slot.

Phase 1 default:

- Treat `pass_3` as separate existing proposal infrastructure.
- Do not merge `pass_3` output into Creative Drafts without an explicit adapter and tests.
- Use `pass_3` only as optional context for known/unknown slot mapping after audit, not as automatic Creative Draft source.

---

## Architecture Principles

### 1. Preserve the Grounded Canonical Lane

The existing grounded passes must stay conservative.

Responsibilities:

- extract script-grounded evidence
- keep ambiguous evidence separate
- produce canonical-friendly summaries
- provide V2 authority inputs
- record diagnostics

Do not:

- delete or bypass `pass_0_character_index`, `pass_1b_world_evidence`, `pass_1a_character_evidence`, `pass_2_character_synthesis`, `pass_2r_biometric_recovery`, or `pass_3_recurring_main_proposal`
- make `pass_2_character_synthesis` responsible for creative exploration
- use Creative Lane output to overwrite grounded evidence
- use Creative Lane output as an authority seed

### 2. Add a Separate Creative Styling Generation Lane

The Creative Styling Generation Lane is not a collector. It is a new generation step with its own prompt contract and output schema.

Responsibilities:

- read locked known slots
- read unknown styling slots
- read design brief context
- read cast contrast brief
- generate multiple review-only styling proposals
- store output in `characterSheetCreativeDrafts`

Do not:

- write generated output to `characterSheetVariantProjection.selectedValue`
- write generated output to `base_styling_core_en`
- write generated output to `approvedPrompt.styling`
- include generated output in production prompts

### 3. Creative Draft Is Not Official Truth

Creative Draft candidates are review-only and non-canonical.

Allowed:

- show in a separate Step3 AI Draft panel
- show in verification diagnostics
- allow future user review/edit/promote actions
- retain multiple candidates for comparison

Forbidden:

- show as official styling
- silently fill empty official fields
- add `concept_draft`, `style_default`, or `user_approved_ai_draft` to `selectedSource`
- write `selectedValue` automatically

### 4. Promotion Requires Explicit User Action

Creative Draft can become official only through explicit user action.

Correct flow:

```text
Creative Draft candidate
  -> user selects / edits / approves
  -> V2 manual_override path
  -> materializeCharacterSheetAuthority
  -> lifecycle may become approved only if V2 quality gate passes
  -> approvedPrompt / legacyFields derived only by V2 materializer
```

Notes:

- `approvedFromCreativeDraftId` is provenance metadata, not a selectedSource value.
- `selectedSource` remains one of the V2-approved values.
- If the user edits a draft before saving, the official snapshot records the edited value, not the raw draft text.

### 5. Role / Relationship / Name Are Design Brief Inputs Only

Examples:

- older sister
- mentor
- villain
- quiet child
- comic neighbor

Allowed use in Creative Lane:

- wardrobe formality
- texture density
- silhouette mood
- color temperature
- accessory style
- scene/social role cues

Forbidden use:

- age classification
- maturity band
- face age
- body development
- biometric authority

Relation/role/name must never become biometric age or maturity evidence.

---

## Data Layers

### Layer 1. Factual / Authority Layer

Fields:

- `characterSheetAuthorityV2`
- `characterSheetBiometricProjection`
- `characterSheetVariantProjection`
- `selectedSource`
- `selectedValue`
- `lifecycle`
- `approvedPrompt`
- `legacyFields`

Role:

- official truth
- only source for approved user-facing output
- only source for production prompt and legacy field derivation

### Layer 2. Creative Draft Layer

Fields:

- `characterSheetCreativeDrafts`
- `biometric.candidates[]`
- `styling.candidates[]`
- `fullCharacter.candidates[]`
- `primaryReviewCandidateId`
- `diagnostics.usefulCandidateCount`
- `diagnostics.hasUsefulPrimaryCandidate`

Role:

- review-only creative candidates
- sparse-script design proposals
- non-canonical candidate registry

### Layer 3. User Approval / Manual Override Layer

Role:

- handles explicit user adoption or user-edited candidate saves
- writes official changes through V2 `manual_override`
- preserves draft provenance via metadata such as `approvedFromCreativeDraftId`

### Layer 4. Scene / Render Override Layer

Role:

- Step4/Step5 scene-specific adjustments
- pose, expression, camera, temporary outfit layer toggles
- render-only prompt tweaks

Forbidden:

- feed render-only prompt edits back into Step3 authority
- promote scene-only outfit changes into default styling automatically
- last-writer-wins overwrite of canonical character truth

---

## Creative Styling Generation Lane Inputs

### A. Known Slot Map

Sources:

- `pass_1a_character_evidence`
- `pass_2_character_synthesis`
- `pass_2r_biometric_recovery` when relevant as review/enrichment context
- V2 approved values
- manual override values
- trusted approved prior values

Role:

- locked constraints
- identity anchors
- facts the creative lane must preserve

Example:

```json
{
  "knownSlots": {
    "characterName": "Ella",
    "approvedBiometric": "oval face, large wide-set eyes...",
    "confirmedProps": ["photo", "letter"],
    "relationshipMetadata": ["older sister relationship only"]
  }
}
```

Important:

- relationship metadata stays relationship metadata
- it must not be converted into age/maturity known slots

### B. Unknown Visual Slot Map

Sources:

- V2 `unresolvedRequiredFields`
- Creative Draft diagnostics
- pass output gaps

Canonical unknown slot keys use snake_case:

- `hair_axis`
- `garment_silhouette_axis`
- `palette_family`
- `invariant_design_notes`
- `removable_layer_notes`
- `variant_notes`

If runtime code uses camelCase internally, use this mapping:

| Canonical slot key | Runtime object key |
| --- | --- |
| `hair_axis` | `hairAxis` |
| `garment_silhouette_axis` | `garmentSilhouette` |
| `palette_family` | `paletteFamily` |
| `invariant_design_notes` | `invariantDesignNotes` |
| `removable_layer_notes` | `removableLayerNotes` |
| `variant_notes` | `variantNotes` |

The persisted candidate value should follow the existing Single Schema Contract shape. The mapping above is for prompt/output normalization only.

### C. Design Brief Context

Inputs:

- genre / world tone
- story mood
- production visual style
- role / personality / narrative function
- recurring scene context
- prop/place associations

Role:

- creative constraints for filling unknown styling slots

Rules:

- design brief is not factual evidence
- record it in `evidenceLabels` and/or `basedOn.contextHintKeys`
- do not claim it is script-grounded

### D. Cast Contrast Brief

Inputs:

- other characters' dominant shape family
- face/hair silhouette family when available
- palette family
- garment silhouette family
- body proportion family when grounded or already approved

Role:

- avoid same-face and same-style collapse
- improve lineup readability

Rules:

- contrast is generation/scoring context only
- contrast warnings are diagnostics only
- contrast axis must not generate biometric authority
- do not generate or persist `age_impression`, `maturityBand`, or `ageBand` fields in Creative Lane output
- `castContrastBrief.mode` values:
  - `generic_diversity_if_unknown`: no reliable cross-character facts; vary safe styling families without claiming grounded contrast
  - `cross_character_contrast`: use known/approved or review-safe lineup information to avoid same-face/same-style collapse
  - `no_contrast`: skip contrast constraints when the available context is too weak or risky
- if all characters are unknown, use a generic diversity policy instead of cross-character facts:
  - vary palette temperature
  - vary garment silhouette
  - vary hair silhouette
  - vary detail density
  - avoid claiming any contrast fact as grounded

### E. Provider / Model Metadata

Phase 1 remains text-only and Gemini-compatible.

Metadata fields may be recorded:

- `sourceModel`
- `sourceRunId`
- `promptVersion`
- `designDefaultVersion`
- `styleDefaultProfile`

Generation orchestrator responsibilities:

- inject `sourceModel`
- inject `sourceRunId`
- inject `promptVersion`
- inject `designDefaultVersion`
- inject `styleDefaultProfile`

The LLM should not invent these metadata values. If the LLM returns them, normalization may ignore or overwrite them.

Future/non-Phase-1:

- C2PA / Content Credentials
- seed-level image iteration tracking
- provider-neutral render adapter redesign

---

## Output Contract

### LLM Minimal Output

The LLM should return a minimal structured proposal payload. It should not be trusted as the final stored candidate schema.

```json
{
  "candidates": [
    {
      "slot": "styling",
      "candidateKind": "concept_draft",
      "sourceKind": "style_default",
      "evidenceLabels": ["review_only", "style_default", "non_canonical"],
      "basedOn": {
        "factualEvidenceKeys": [],
        "contextHintKeys": ["genreWorldTone", "rolePersonalityHints", "sceneContextHints"],
        "designDefaultVersion": "creative_styling_lane_v1",
        "styleDefaultProfile": "soft_everyday_realism"
      },
      "approvalBlockers": ["review_required"],
      "value": {
        "detailText": "A softly structured everyday outfit with a cream midi dress, gentle waist break, and muted rose accent layer.",
        "stylingSlots": {
          "hairAxis": "softly gathered hair with a tidy silhouette",
          "garmentSilhouette": "cream midi dress with a gentle waist break",
          "paletteFamily": "warm cream and muted rose",
          "invariantDesignNotes": "keeps a soft, uncluttered everyday silhouette"
        },
        "canonicalLabels": ["cream_midi_dress", "muted_rose_accent"],
        "removableLayerNotes": ["light pink cardigan"],
        "variantNotes": []
      }
    }
  ]
}
```

### Normalization Boundary

The output above is the LLM minimal schema. Phase 4 normalization must convert it into the full Single Schema Contract candidate shape.

Normalization must force or compute:

- `candidateStatus`: `draft` initially, or `review_only` if immediately eligible for review display
- `authorityLevel`: always `non_canonical`
- `eligibleForApproval`: computed from quality and blockers; never means auto-approval
- `approvalBlockers`: normalized and expanded
- `strength`: computed from evidence/design support
- `detailLevel`: computed from slot coverage and detail richness
- `evidenceSupport`: `none` or `indirect` for creative generation, never `direct` unless tied to explicit factual evidence
- `prohibitedUsage`: always includes `authority_input`, `approved_prompt`, `legacy_field_derivation`, `production_prompt`
- `views.reviewSummary`
- `views.uiBadge`
- `views.warningText`
- `sourceModel`, `sourceRunId`, `promptVersion`: injected by orchestrator if available

If the LLM returns any of these fields, normalization still owns the final value and may overwrite it.

### Fully Normalized Candidate Example

```json
{
  "candidateId": "styling_creative_lane_001",
  "slot": "styling",
  "candidateKind": "concept_draft",
  "candidateStatus": "review_only",
  "authorityLevel": "non_canonical",
  "eligibleForApproval": false,
  "approvalBlockers": ["review_required"],
  "sourceKind": "style_default",
  "sourcePass": "creative_styling_generation_lane",
  "sourceModel": "gemini-2.5-flash",
  "sourceRunId": "step3_run_xxx",
  "strength": "weak",
  "detailLevel": "rich",
  "evidenceSupport": "none",
  "evidenceLabels": ["review_only", "style_default", "non_canonical"],
  "basedOn": {
    "scriptBlockIds": [],
    "factualEvidenceKeys": [],
    "detectedStateKeys": [],
    "contextHintKeys": ["genreWorldTone", "rolePersonalityHints", "sceneContextHints"],
    "designDefaultVersion": "creative_styling_lane_v1",
    "styleDefaultProfile": "soft_everyday_realism"
  },
  "prohibitedUsage": [
    "authority_input",
    "approved_prompt",
    "legacy_field_derivation",
    "production_prompt"
  ],
  "value": {
    "detailText": "A softly structured everyday outfit with a cream midi dress, gentle waist break, and muted rose accent layer.",
    "stylingSlots": {
      "hairAxis": "softly gathered hair with a tidy silhouette",
      "garmentSilhouette": "cream midi dress with a gentle waist break",
      "paletteFamily": "warm cream and muted rose",
      "invariantDesignNotes": "keeps a soft, uncluttered everyday silhouette"
    },
    "canonicalLabels": ["cream_midi_dress", "muted_rose_accent"],
    "removableLayerNotes": ["light pink cardigan"],
    "variantNotes": []
  },
  "views": {
    "reviewSummary": "Cream midi dress with warm rose accents and softly gathered hair.",
    "uiBadge": "AI draft - review only",
    "warningText": "Creative styling proposal. Not official authority."
  }
}
```

---

## Prompt Contract

### System Intent

```text
You generate review-only creative styling proposals for sparse-script characters.
You must preserve all locked known facts.
You may creatively fill only unknown styling slots.
Your output is not official canon and must not claim factual evidence.
Return structured JSON only.
```

### Input Contract

```json
{
  "character": {
    "id": "char_ella",
    "name": "Ella",
    "tier": "A",
    "knownSlots": {},
    "unknownStylingSlots": [
      "hair_axis",
      "garment_silhouette_axis",
      "palette_family",
      "invariant_design_notes"
    ]
  },
  "designBrief": {
    "genreWorldTone": "quiet contemporary memory story",
    "rolePersonalityHints": ["younger sister", "gentle presence"],
    "sceneContextHints": ["riverside", "photo memory", "letter"],
    "styleFamily": "soft everyday realism"
  },
  "castContrastBrief": {
    "mode": "generic_diversity_if_unknown",
    "avoidOverlapsWith": []
  },
  "rules": {
    "doNotInferBiometricAgeFromRelation": true,
    "doNotGenerateAgeImpression": true,
    "doNotWriteOfficialAuthority": true,
    "generateReviewOnlyCandidates": true
  }
}
```

### Prompt Rules

- Generate 2-4 styling candidates for A-tier characters when styling is unknown.
- Phase 1 generates `styling` candidates only. Do not generate `fullCharacter` candidates in Phase 1.
- Each candidate should include hair, garment/silhouette, and palette or invariant design note.
- Avoid placeholder text: `Styling unobserved`, `unknown`, `unspecified`, `generic outfit`.
- Do not use role/relation/name as biometric age evidence.
- Do not generate `age_impression`, `maturityBand`, `ageBand`, or equivalent fields.
- Do not claim a creative guess is script-grounded.
- Separate base styling from removable layer and variant notes.
- Include contrast rationale only when it can be framed as design intent, not fact.

---

## Candidate Classification

Use existing Single Schema Contract values.

| Generation case | candidateKind | sourceKind / labels |
| --- | --- | --- |
| Fresh creative styling proposal from sparse script context | `concept_draft` | `style_default`, `review_only`, `non_canonical` |
| Project-level design default used to fill unknown slot | `design_default_candidate` | `design_default`, `non_canonical` |
| Style profile-based proposal | `style_default_candidate` | `style_default`, `non_canonical` |
| Existing pass output retained for review | `pass_retained_candidate` | source pass labels |
| `pass_2r` recovery/enrichment that cannot be authority | `enrichment_only_candidate` | `enrichment_only`, `non_canonical` |
| Candidate generated to differentiate cast lineup | `contrastive_design_candidate` | `contrastive_design`, `non_canonical` |
| Too weak but retained for diagnostics | `weak_hint_candidate` | `weak_hint`, `diagnostics_only` |

Do not create new `selectedSource` values for these categories.

---

## Useful Primary Rules

### Useful Styling Minimum

A useful styling draft should include at least two of the following, and A-tier should strongly prefer three:

- hair axis
- garment/silhouette axis
- palette family
- invariant design note

For A-tier:

- hair + garment only is reviewable but weak
- garment-only is not useful primary
- removable-layer-only is not useful primary
- `sleeveless dress` alone is not useful primary
- `Styling unobserved.` is never useful primary

### Rich Creative Target

For sparse-script A-tier characters, target:

```text
hair_axis + garment_silhouette_axis + palette_family + invariant_design_notes
```

This is a review usefulness target, not authority approval.

### Same-Face / Same-Style Guard

Creative Lane should avoid collapse by varying:

- hair silhouette
- garment silhouette
- palette temperature
- dominant shape language
- detail density

Warnings are diagnostics only. They must not automatically rewrite authority values.

---

## Script Hash / Stale Policy

Creative Lane candidates are subject to the same stale handling as other Creative Draft candidates.

If `sourceScriptHash` changes:

- non-promoted candidates may be retired with `retiredReason = source_script_changed`
- promoted snapshots remain audit history
- new candidates should be generated against the new script context
- stale candidates must not be used as authority seeds

---

## UI / Review Workflow

Step3 character cards should keep three regions separate:

1. Official / authority display
2. AI Draft / Creative Candidate panel
3. Diagnostics / unresolved fields

Creative Draft panel requirements:

- show `review-only`
- show `not official authority`
- show source kind/pass/model when available
- show approval blockers
- show useful/weak state
- show retained diagnostic count if no useful primary exists

Initial implementation may remain read-only.

Future actions:

- select candidate
- edit candidate
- promote edited value
- reject/retire candidate
- regenerate candidates

Promotion action must:

- write through V2 manual override path
- preserve `approvedFromCreativeDraftId`
- never introduce new `selectedSource` values
- run V2 quality gate after user edit/save

Empty state:

```text
No useful creative styling draft yet.
retained for diagnostics: N candidate(s)
missing: hair_axis, palette_family, invariant_design_notes
```

Do not show placeholder text as official styling.

---

## Integration Plan

### Phase 1. Contract Alignment

- Keep V2 authority contract unchanged.
- Keep `selectedSource` catalog unchanged.
- Keep existing grounded passes unchanged.
- Audit `pass_3_recurring_main_proposal` storage/schema/target overlap before deciding integration.
- Phase 1 default is coexistence: keep `proposalStateByCharacter` separate unless an explicit adapter and tests are added.
- Confirm Phase 1 scope: styling candidates only, text-only drafts.

### Phase 2. Creative Lane Input Builder

Add:

```js
buildCreativeStylingGenerationContext(character, step3Context)
```

Output:

- knownSlots
- unknownStylingSlots
- designBrief
- castContrastBrief
- existingCreativeDraftDiagnostics
- tier
- blockedAuthorityFields
- sourceScriptHash
- sourceRunId
- sourceModel
- promptVersion

### Phase 3. Creative Lane Generator

Add a generator separate from `pass_2_character_synthesis`:

```js
generateCreativeStylingDraftCandidates(context)
```

It may call the existing Gemini text utility, but it must use a distinct prompt and distinct output schema.

Important:

- Do not modify `pass_2_character_synthesis` to become creative generation.
- Do not place generated results into `base_styling_core_en`.
- Store generated results only as Creative Draft candidates.

### Phase 4. Candidate Normalization and Merge

Feed generator output through normalization:

- inject required candidate fields
- normalize snake_case/camelCase slot names
- enforce `authorityLevel = non_canonical`
- enforce `prohibitedUsage`
- compute `strength`, `detailLevel`, `evidenceSupport`
- classify weak/useful
- dedupe by normalized detailText/canonicalLabels
- set `primaryReviewCandidateId` only if useful
- apply storage caps
- apply stale handling by `sourceScriptHash`

### Phase 5. UI Exposure

Use existing Creative Draft panels.

Enhance if needed:

- show generated concept candidates
- show missing slot coverage
- show contrast warnings
- show regenerate action later

### Phase 6. Tests

Required tests:

1. Sparse script with no styling evidence produces at least one review-only styling candidate.
2. Generated candidate is stored under `characterSheetCreativeDrafts`, not V2 authority fields.
3. Generated candidate does not populate `selectedValue`, `approvedPrompt`, or legacy fields.
4. `Styling unobserved.` is retained only as weak/diagnostic and never primary.
5. A-tier primary candidate requires useful coverage.
6. Role/relation input may influence styling brief but cannot create biometric age authority.
7. Creative Lane output never contains `age_impression`, `maturityBand`, or `ageBand` fields.
8. Known slots are preserved and not overwritten by generation.
9. Removable-layer-only candidate is not base styling primary.
10. Generated concept candidate survives save/reload.
11. Production prompt ignores Creative Draft unless explicitly promoted.
12. Script hash change retires stale non-promoted generated candidates.
13. LLM minimal output is normalized into full Single Schema Contract candidate shape.

---

## Anti-Patterns

Do not:

- weaken V2 authority gate to make UI look filled
- write Creative Draft output into `selectedValue`
- write Creative Draft output into `approvedPrompt`
- write Creative Draft output into `legacyFields`
- add `user_approved_ai_draft` or `concept_draft` to `selectedSource`
- delete or bypass `pass_0_character_index`, `pass_1b_world_evidence`, `pass_1a_character_evidence`, `pass_2_character_synthesis`, `pass_2r_biometric_recovery`, or `pass_3_recurring_main_proposal`
- make `pass_2_character_synthesis` responsible for creative exploration
- silently merge `proposalStateByCharacter` and `characterSheetCreativeDrafts` without an explicit adapter, dedupe rule, and approval-flow decision
- treat `Styling unobserved.` as a useful primary candidate
- infer age/maturity from role/relation/name
- generate `age_impression`, `maturityBand`, or `ageBand` in Creative Lane output
- collapse detail-rich candidate text into canonical labels
- allow render-only prompt edits to rewrite Step3 authority
- use last-writer-wins to overwrite manual overrides

---

## Current TEST1 Interpretation

Observed:

- Eonni styling authority: empty / unknown
- Eonni Creative Draft styling: no useful candidate, retained placeholder only
- Ella Creative Draft styling: `A sleeveless midi dress with a soft silhouette.` useful but not rich
- save/reload retention works
- authority leak not observed

Interpretation:

- UI read path and save/reload are no longer the primary bottleneck.
- Current bottleneck is upstream creative generation density.
- Existing `pass_2` is conservative and may return `Styling unobserved.` when evidence is sparse.
- Because Creative Draft currently collects pass output, sparse pass output yields sparse Creative Draft.

Resolution:

- keep `pass_2_character_synthesis` conservative
- add Creative Styling Generation Lane after grounded passes
- feed unknown styling slots + design brief + contrast brief to a separate generator
- store generated proposals as review-only Creative Draft candidates

---

## Remaining Open Questions

These should not block Phase 1 unless implementation reveals a concrete risk.

1. Should generation run automatically after Step3 analysis, or only when unknown styling slots exceed a threshold?
2. Should users have a regenerate button per character/slot?
3. Which global style profile should TEST1 use if no project style bible exists?
4. How much context can be sent to Gemini without increasing max token failures?
5. When should image thumbnails be added? Suggested: not in Phase 1.

Resolved for Phase 1:

- Phase 1 generates styling candidates only.
- Phase 1 is text-only.
- Phase 1 runs after grounded passes, not truly concurrently.
- Phase 1 stores output only in `characterSheetCreativeDrafts`.
- Phase 1 does not automatically ingest `pass_3_recurring_main_proposal`; pass_3 integration requires a separate adapter decision.

---

## Review Checklist

Reviewer should check:

1. Does this document preserve V2 authority boundaries?
2. Does it avoid deleting or replacing existing Step3 passes, especially `pass_0_character_index`, `pass_1b_world_evidence`, `pass_1a_character_evidence`, `pass_2_character_synthesis`, `pass_2r_biometric_recovery`, and `pass_3_recurring_main_proposal`?
3. Does it clearly separate official truth from review-only creative candidates?
4. Does it avoid direct writes to `selectedValue`, `approvedPrompt`, and `legacyFields`?
5. Does it avoid adding `selectedSource` values?
6. Does it handle relation/role/name without biometric leakage?
7. Does it define a real generation lane rather than another collector?
8. Does it keep provider-specific ideas out of Phase 1 scope?
9. Does it define the LLM output vs normalization boundary clearly?
10. Are terms consistent with the Creative Draft Single Schema Contract?
