# Step3 Authority V2 보강 원칙

이 문서는 기존 “Step3 Character Sheet Authority 서브시스템 병렬 재구축 계획”을 대체하지 않는다. 기존 계획의 구현 순서와 범위를 유지한 채, authority 경계와 accepted 기준을 더 명확히 하기 위한 보강 원칙만 추가한다.

[원문] 

이번 작업은 “old 경로를 조금씩 덧대며 고치는 refactor”가 아니라, V2를 새 authority 단일 경로로 세우고 old는 참고용으로만 남기는 bounded rewrite로 진행한다. 이때 중요한 첫 번째 원칙은 병렬 구축은 허용하되, 둘 다 살아 있는 병렬 authority 체계는 금지라는 점이다. 구 경로와 신경로를 동시에 유지할 수는 있지만, 최종 user-facing display, approved prompt, legacy 파생 출력, diagnostics truth는 반드시 V2 한 경로에서만 materialize되어야 한다. old helper, principle summary, projection-derived legacy prose는 비교/참고/회귀 검증 용도로만 남기고, 최종 표시와 저장의 truth를 다시 가지면 안 된다. 즉 병렬 운영은 “비교 가능한 이전 구현”을 남겨두는 것이지, “두 개의 truth source를 병행”하는 것이 아니다. 이 원칙이 없으면 한 경로에서 막은 값이 다른 경로로 다시 새어 들어가 지금까지 반복된 live mismatch가 재발한다.

두 번째 원칙은 sanitation과 source-ignore를 verification harness가 아니라 실제 app ingress에 넣어야 한다는 점이다. 지금까지의 문제는 tmp_verification 스크립트 수준에서 projected payload를 지워도, 실제 앱 경로에서 data.characters의 persisted projected/principle payload가 다시 prior authority처럼 읽히는 데서 반복되었다. 따라서 V2는 Step3가 data.characters를 prior authority로 사용하기 전에 반드시 analysis-only authority input을 따로 만들고, 여기서 approved_projection*, grounded_slots, trusted_prior_plus_grounded 같은 projected 계열 payload를 rerun authority에서 제외해야 한다. 다만 무조건 blanket strip 하면 detail까지 날릴 수 있으므로, 명시적 manual_override 또는 충분한 author_intent/detail coverage가 있는 경우에만 제한적으로 허용하고, 그 외 projected prose는 display용 파생물로만 남겨야 한다. 즉 sanitation은 테스트 도구의 편의 기능이 아니라, V2 authority의 실제 read boundary여야 한다.

세 번째 원칙은 accepted 기준을 “정보량”만이 아니라 “정보량 + 출처 + 상태 + 티어”의 조합으로 엄격하게 정의하는 것이다. 현재 docs가 말하는 accepted/approved의 핵심은 단순 슬롯 수가 아니라, 어떤 출처의 값이 어느 수준의 근거와 상태를 가졌는지를 구조적으로 구분하는 데 있다. 따라서 V2 decision 레이어에서 accepted 후보는 manual_override, approved author_intent, accepted slot-derived detail, accepted trusted prior 정도로 제한해야 하며, style-default, conservative floor, low-info generic adult-only 값은 기본적으로 fallback, needs_review, unresolved로 남겨야 한다. 또한 A-tier와 B-tier의 accepted 기준은 동일하면 안 된다. A-tier는 Base Look/Identity DNA를 더 강하게 고정해야 하므로 biometric은 얼굴 구조/이목구비/체형 비율 중 최소 2개 이상, styling은 hair + garment/silhouette + palette/invariant note 축 중 충분한 조합을 가져야 하고, age-only, role text, state phrase, removable-only 값은 accepted 금지다. B-tier는 더 얇은 기준을 허용하되, 그래도 placeholder 문장이나 canonical-only label을 accepted prose로 materialize하면 안 된다. 즉 accepted는 “값이 있다”가 아니라, 공식 truth로 표면화해도 되는 수준인지를 포함하는 계약이어야 한다.

네 번째 원칙은 용어와 상태 이름을 초기에 고정하고, selected authority contract를 코드/문서/진단 전반에서 같은 이름으로 써야 한다는 점이다. 이전 대화에서 보인 selectedDisposition 같은 용어 혼선은 작은 오타처럼 보여도, 실제로는 상태 정의와 저장 경로를 흐려지게 만든다. V2에서는 최소한 다음 명칭을 고정해야 한다: authorIntent, detectedState, projectedState, canonicalState, selectedSource, selectedValue, userFacingDetailView, canonicalInternalView, legacyDerivedView. getter, save path, diagnostics, verification harness가 모두 이 동일한 이름을 사용해야 하며, selectedSource는 실제 provenance와 일치해야 한다. low-info generic value를 author_intent_*처럼 포장하거나, canonical label을 userFacingDetailView처럼 취급하면 안 된다. 또한 relation/role 텍스트(언니, older sister, older-sibling)는 appearance/age/maturity 값으로 승격하지 말고 relationship metadata 또는 relational constraint에만 남겨야 한다. 이 naming/contract 정합성이 유지되어야만 V2가 “새 파일 하나 더 생긴 임시 계층”이 아니라 실제 authority subsystem이 된다.

마지막으로, 웹앱 실무 범위에서 상태 계층은 과한 결재 시스템이 아니라 최소형 provenance/lifecycle 계층으로 도입한다. 즉 지금 단계에서는 전사적 승인 워크플로우나 복잡한 브랜치 승인 시스템을 구현할 필요는 없다. 대신 V2 내부에서 각 decision과 materialized output이 최소한 draft / needs_review / approved / retired에 준하는 lifecycle과, author_intent / detected_state / manual_override / projected / legacy_derived에 준하는 provenance를 가지게 하여, 무엇이 공식 truth이고 무엇이 참고/파생/임시 상태인지가 코드와 diagnostics에서 드러나도록 한다. 외부 사용자 UI는 단순해도 되지만, 내부 authority 레이어만큼은 이 상태 축을 명시적으로 가져야 한다. 그래야 향후 Variant UI, Step5, export, prompt rendering을 확장할 때도 같은 truth contract를 재사용할 수 있다.

[보강원칙 핵심 요약] 

## 이 문서의 역할
이 문서는 Step3 Character Sheet Authority V2 계획의 **보강 문서**다.  
즉, 새 authority 엔진을 병렬로 구축하고 getter/save/prompt/diagnostics를 새 경로로 전환한다는 기존 계획은 그대로 유지한다.  
이 문서는 그 과정에서 흔들리기 쉬운 **authority 경계**, **accepted 기준**, **legacy field 처리**, **relation leakage 금지**, **user-facing view와 canonical/internal view 분리**를 더 명시적으로 고정하기 위해 존재한다.

## 반드시 먼저 참고할 문서
이 문서를 적용할 때는 아래 문서를 함께 읽고 맥락을 유지한다.

- `Step3 Character Sheet Authority 서브시스템 병렬 재구축 계획`
- `Character Sheet Variant Pipeline Notes.md`
- `Variant UI Pipeline Notes`
- `Authority Gate and Legacy Derivation Notes`
- Character Sheet principle / semantic payload 관련 문서들

이 보강 문서는 위 문서들을 대체하지 않고, 그 의미를 현재 V2 bounded rewrite에 실무적으로 반영하기 위한 것이다.

---

## 보강 원칙 1 — 병렬 구축은 허용하되, authority는 하나만
V2는 병렬로 구축할 수 있지만, **최종 authority는 반드시 V2 하나만** 가져야 한다.

- old 경로는 참고용/비교용으로만 남긴다
- user-facing display
- approved prompt
- legacy derived output
- diagnostics truth

위 네 축은 모두 최종적으로 **V2 materializer 결과 하나**만 사용한다.

즉:
- 병렬 구현은 가능
- 병렬 authority는 금지

구 경로와 신경로가 동시에 truth를 가지면, 한 경로에서 막은 값이 다른 경로로 다시 새어 들어가 live mismatch가 재발한다.

---

## 보강 원칙 2 — sanitation은 harness가 아니라 app ingress에 있어야 한다
verification harness에서 projected payload를 지우는 것만으로는 부족하다.  
실제 앱 경로에서 `data.characters`의 persisted projected/principle payload가 prior authority처럼 다시 읽히지 못하게 해야 한다.

따라서 V2는 Step3가 prior authority를 읽기 전에 **analysis-only authority input**을 따로 만들어야 한다.

기본 규칙:
- `approved_projection*`
- `grounded_slots`
- `trusted_prior_plus_grounded`
- 기타 projection-derived prose

이 계열은 **rerun authority에서 기본 차단**한다.

단, 아래는 예외 허용 가능:
- 명시적 `manual_override`
- 충분한 `author_intent`
- slot/detail coverage가 확인된 trusted base authority

중요:
- blanket strip로 전부 삭제하면 안 된다
- rerun authority에서만 ignore하고
- user-facing selected value나 canonical/internal view는 별도로 유지할 수 있다

---

## 보강 원칙 3 — accepted는 정보량만으로 정하지 않는다
accepted는 단순히 슬롯 수가 많다고 성립하지 않는다.  
반드시 **정보량 + 출처 + 상태 + 티어**를 함께 본다.

### accepted 후보 출처
accepted 후보는 기본적으로 아래만 허용한다.

1. `manual_override`
2. `approved author_intent`
3. `accepted slot-derived detail`
4. `accepted trusted prior`

아래는 기본적으로 accepted가 아니라 fallback/review 계층이다.
- `style-default`
- `conservative floor`
- generic low-info value
- age-only
- canonical label only
- state phrase
- relation/role-derived wording

### accepted 상태 원칙
- accepted는 공식 truth로 user-facing prose까지 materialize 가능한 상태여야 한다
- `needs_review`, `unresolved`, `abstained`는 structured 상태일 수는 있어도, accepted prose처럼 표시하면 안 된다

### tier-aware accepted
A-tier와 B-tier의 accepted 기준은 같으면 안 된다.

#### A-tier biometric accepted
- 얼굴 구조
- 이목구비 배치
- 체형/비율
중 최소 2개 대분류 이상 필요
- age-only 금지
- relation/role 기반 maturity 금지
- state phrase 금지

#### A-tier styling accepted
- hair axis
- garment/silhouette axis
- palette 또는 invariant design-note axis
중 최소 2개 이상 필요
- hair-only 금지
- garment-only 금지
- removable-only 금지
- palette/invariant 없이 low-info canonical-only면 accepted 금지

#### B-tier
- 더 약한 기준은 허용 가능
- 하지만 placeholder, generic canonical-only label, weak adult-only prose는 accepted display 금지

### display-accepted 구분
structured accepted와 user-facing display-accepted는 구분할 수 있다.  
예를 들어 값은 accepted 후보여도, user-facing 문장이 `supporting biometric anchors include adult` 수준이면 display-accepted로 승격하면 안 된다.

---

## 보강 원칙 4 — selected authority contract와 naming을 고정
V2에서는 아래 용어를 코드/문서/진단/검증에서 일관되게 사용한다.

- `authorIntent`
- `detectedState`
- `projectedState`
- `canonicalState`
- `selectedSource`
- `selectedValue`
- `userFacingDetailView`
- `canonicalInternalView`
- `legacyDerivedView`

중요:
- `selectedSource`는 실제 provenance와 일치해야 한다
- low-info generic value를 `author_intent_*`처럼 포장하면 안 된다
- canonical/internal label을 user-facing detail처럼 취급하면 안 된다

getter, save path, diagnostics, verification harness는 모두 이 동일한 contract를 기준으로 움직여야 한다.

### Internal provenance metadata is not selectedSource

The following fields are internal gate/diagnostic metadata only:

- `provenanceState`
- `provenanceBlockedReason`
- `sourcePass`
- `sourceKind`
- `acceptedSlotDerived`
- `sourceBackedAxes`
- `projectionDerived`
- `creativeDerived`

They must not expand the `selectedSource` catalog. In particular,
`provenance_unknown`, `source_backed`, `grounded_synthesis`, and
`pass_2r_recovery` are not selectedSource values.

Metadata-less flat prose is provenance unknown. `biometric_description_en`,
`base_styling_core_en`, and `styling_description_en` can be review/candidate
text, but without candidate-level provenance metadata they cannot become
`detected_state approved`.

`acceptedSlotDerived = true` is only a label unless it is accompanied by the
required source contract:

- `sourcePass = pass_2_character_synthesis`
- `sourceKind = grounded_synthesis`
- `projectionDerived = false`
- `creativeDerived = false`
- required `sourceBackedAxes` exist and satisfy the current quality gate

`sourceBacked = true` or `provenanceState = source_backed` without
`sourceBackedAxes` is not enough for approval.

For the axis keys and what counts as source-backed biometric/styling evidence,
see `Step3 Character Sheet Authority Serve systerm reconstruction PLAN v4.md`
section "Candidate-level provenance gate clarification".

---

## 보강 원칙 5 — relation/role text는 appearance에 들어가면 안 된다
다음은 appearance/age/maturity 입력값으로 사용 금지다.

- `언니`
- `누나`
- `older sister`
- `older sibling`
- role label
- ownerName/alias 기반 role text

이들은 오직 아래에만 존재해야 한다.
- relationship metadata
- story function
- relational constraint

즉:
- `older-sibling adult impression`
- role-derived age prose
- kinship alias 기반 maturity floor

이런 표현은 biometric selected value와 user-facing biometric display에 들어가면 안 된다.

---

## 보강 원칙 6 — legacy field는 output-only derived field다
`sheet_*`, `base_*`, `*_summary_en` 계열은 authority input이 아니라 **output-only derived field**로만 유지한다.

즉:
- rerun authority 금지
- display first-hit source 금지
- prior authority seed 금지

필요하면 legacy field는 유지한다.  
하지만 그 값은 반드시 `selectedValue`에서만 파생되어야 한다.

원칙:
- legacy 호환성은 유지
- legacy 역류는 금지

추가 명시:
- flat prose field는 source-backed proof가 아니다
- fallback/scaffold/conservative floor/principle reconstruction prose는 approved legacy output으로 materialize 금지
- metadata 없는 flat field는 `reviewDisplay`, `candidateDisplay`, diagnostics, Creative Draft에는 남길 수 있지만 `selectedValue`, `approvedPrompt`, `legacyFields`, production prompt로 자동 유입 금지
- `pass_2r_biometric_recovery`는 별도 승인 계약 전까지 review-only/enrichment로 취급하며 biometric fact로 자동 materialize 금지

---

## 보강 원칙 7 — canonical label은 ID이지 detail의 대체물이 아니다
canonical label은 다음 용도에만 사용한다.
- dedupe
- grouping
- canonical/internal control
- adapter binding

canonical label은 user-facing detail의 대체물이 아니다.

따라서 styling에서는:
- canonical silhouette label
- palette family label
- control summary

이 값이 richer garment/hair/detail clause를 대체하면 안 된다.

user-facing display는 가능한 한 detail-rich reconstruction을 우선한다.  
canonical label은 canonicalInternalView에 남겨도 되지만, richer detail이 있을 때 primary display를 대체하면 안 된다.

---

## 보강 원칙 8 — clause assembly는 detail preservation이 우선
assembly 단계에서는 repetition 제거보다 **detail preservation**이 우선이다.

- exact duplicate 제거
- normalized duplicate 제거
- semantic duplicate 제거

는 필요하지만, 이 과정에서 garment detail이나 distinct face axis를 지우면 실패다.

즉:
- detail-rich clause를 먼저 유지
- relation/role/state phrase를 격리
- canonical-only collapse 금지
- 그 다음에만 deterministic dedupe / clause ordering / fragment normalization 적용

---

## 웹앱 실무 범위에서의 상태 계층 적용
본 프로젝트는 웹앱이므로, enterprise approval workflow 전체를 한 번에 구현하지 않는다.  
대신 V2 내부에서 최소한 아래 lifecycle/provenance는 유지한다.

### 최소 lifecycle
- `draft`
- `needs_review`
- `approved`
- `retired`

### 최소 provenance/source
- `author_intent`
- `detected_state`
- `manual_override`
- `projected`
- `legacy_derived`

이 축은 문서 결재 시스템을 만들기 위한 것이 아니라,
현재 authority/read/save/display/rerun 경계를 명확히 하기 위한 최소 구조로 도입한다.

---

## 구현 시 해석 원칙
이 보강 문서는 기존 계획을 깨기 위한 것이 아니다.  
해석 원칙은 아래와 같다.

1. 기존 구현 순서 유지
2. V2 단일 authority 경로 유지
3. old 경로는 비교용/참고용으로만 유지
4. accepted 기준은 “정보량 + 출처 + 상태 + 티어”로 보강
5. display, prompt, save, diagnostics는 같은 selected authority contract를 공유
6. live app output이 테스트/작업 보고보다 상위 truth이다. 
