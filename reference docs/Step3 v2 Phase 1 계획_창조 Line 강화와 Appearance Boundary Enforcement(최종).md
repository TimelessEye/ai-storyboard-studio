# Step3 v2 Phase 1 계획: 창조 Line 강화와 Appearance Boundary Enforcement

## Summary

- Phase 1의 목적은 Step3 전체 재설계가 아니라, 현재 계약 기준으로 **authority bleed / boundary flattening / creative prose contamination**을 막는 것입니다.
- 구현은 저장소 재설계 없이 진행합니다. `variant storage`, `accessory storage`, `real prop registry`, `pass_3/pass_2c 통합`, `localization UI`는 deferred backlog에 남깁니다.
- `activeVariantId`는 accepted `variants[]`만의 산물이 아니라 **manual override / user assignment / accepted variants / carry-forward를 포함한 scene-local render resolution 결과**로 취급합니다.

## Key Changes

- Boundary helper를 신설합니다:
  - [appearanceBoundaryPolicy.js](D:/06_project/ai-storyboard-studio/src/utils/appearanceBoundaryPolicy.js)
  - 제공 함수:
    - `analyzeAppearanceBoundaryText(text, context)`
    - `sanitizeAuthorityStylingText(text, context)`
    - `buildCreativeBoundaryDiagnostics(candidate, context)`
  - issue shape:
    - `{ code, severity, category, matchedText, message }`
  - severity:
    - `block_authority`: official authority field에 들어가면 안 되는 clear bleed
    - `review_warning`: review-only creative draft에는 남길 수 있으나 검토 필요
    - `heuristic_warning`: 품질/일반성 경고, hard rejection 금지

- Authority styling path를 보강합니다:
  - [characterSheetAuthorityV2.js](D:/06_project/ai-storyboard-studio/src/utils/characterSheetAuthorityV2.js)의 `sanitizeStylingCandidate` / `evaluateStylingQuality`에서 helper를 사용합니다.
  - clear bleed만 제거하거나 approval을 막습니다:
    - carried/held/handed/pocketed/dropped object text
    - put-on/take-off/remove/grab/continue-wearing 같은 scene/action wording
    - base/default/removable/prop/variant/state가 한 문장에 flatten된 경우
  - item name만으로 차단하지 않습니다. `cardigan`, `glasses`, `bag`, `letter` 등은 role/action/context로 판단합니다.

- Creative review-only path를 보강합니다:
  - [characterSheetCreativeDrafts.js](D:/06_project/ai-storyboard-studio/src/utils/characterSheetCreativeDrafts.js)의 `normalizeCreativeDraftCandidate`와 `generateCreativeStylingDraftCandidates`에 boundary diagnostics를 붙입니다.
  - creative 후보는 자동 삭제하지 않습니다.
  - 대신 `approvalBlockers`, `evidenceLabels`, `views.warningText`에 review-only 경고를 남깁니다.
  - Creative Draft 후보는 명시적 사용자 승인 전까지 `selectedValue`, `approvedPrompt`, `legacyFields`, Step5 production prompt로 자동 유입하지 않습니다.
  - 승인 시에도 새 `selectedSource`를 만들지 않고 기존 V2 `manual_override` 경로만 사용합니다.
  - `candidateStatus`, `authorityLevel`, `promoted_snapshot` 의미는 Creative Draft Single Schema 계약을 재정의하지 않습니다.

- Variant 안전선을 고정합니다:
  - `generated_variants[]`는 raw/generated proposal input입니다.
  - `variantSuggestions`는 review UI와 diagnostics 참고용 suggestion입니다.
  - `variantSuggestions`는 render activation authority가 아닙니다.
  - `variants[]`는 accepted variant catalog이며, active variant delta를 찾을 때 사용됩니다.
  - `activeVariantId`는 scene-local render resolution 결과입니다.
  - Phase 1은 `manualOverrides.*.activeVariantId`, `scene.variant_assignments`, user assignment, accepted `variants[]`, carry-forward 경로를 보존합니다.
  - `generated_variants[]`나 `variantSuggestions`가 스스로 `variants[]`, `scene.variant_assignments`, `manualOverrides.*.activeVariantId`, `selectedValue`, `approvedPrompt`, `legacyFields`, production prompt를 만들 수 없게 합니다.

- pass 분리 원칙을 유지합니다:
  - `pass_3_recurring_main_proposal` / `proposalStateByCharacter`는 별도 proposal path로 유지합니다.
  - `pass_2c_creative_styling_generation` / `characterSheetCreativeDrafts`는 review-only creative draft path로 유지합니다.
  - Phase 1에서 두 저장소를 병합하거나 adapter를 만들지 않습니다.

## Test Plan

- 기존 검증:
  - `node tests\step3RegressionGuards.test.mjs`
  - `node tests\renderValidation.test.mjs`
  - `npm.cmd test`
  - `npm.cmd run build`

- 추가/보강할 테스트:
  - authority styling prose에서 carried prop/action wording이 제거되거나 approval 차단되는지 확인합니다.
  - creative styling draft가 `held letter`, `pocketed object`, `puts on cardigan`, `continues wearing coat`를 review-only warning/blocker로 표시하는지 확인합니다.
  - Creative Draft 후보가 `selectedValue`, `approvedPrompt`, `legacyFields`, Step5 production prompt로 자동 유입되지 않는지 확인합니다.
  - `variantSuggestions`가 diagnostics corpus에는 쓰여도 render activation authority가 되지 않는지 확인합니다.
  - `generated_variants[]` / `variantSuggestions`가 `activeVariantId`, `manual_override`, `scene.variant_assignments`로 직접 연결되지 않는지 확인합니다.
  - late-state cardigan 테스트는 “cardigan 규칙”이 아니라 “explicit wardrobe transition does not rewrite base/default” 회귀테스트명으로 유지합니다.
  - non-human, uniformed, armored/equipment-heavy 캐릭터 1-2개 fixture를 추가해 creative quality heuristic이 hard fail로 오작동하지 않는지 확인합니다.
  - `pass_3`가 creative drafts에 자동 병합되지 않고, `pass_2c`가 `proposalStateByCharacter`를 대체하지 않는지 확인합니다.

## Assumptions

- Phase 1은 Step3 안정화를 위한 첫 구현 발판이며, Step3 전체 완성이나 Step4/5 통합 재설계가 아닙니다.
- Step4/5까지 고려한 variant 체계 재검토는 Phase 1 이후 별도 트랙입니다.
- TEST1, Ella, Unni, cardigan은 regression fixture이지 전체 정책 원천이 아닙니다.
- 현재 V2 / PLAN v4 / Boundary Contract 문서는 완벽한 헌법이 아니라 현재 구현을 안전하게 전진시키는 기준선입니다.
- 상위 원칙은 Step3 안정화 후 backlog workstream에서 다시 세울 수 있습니다.
