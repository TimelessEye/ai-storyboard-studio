# Step3 Character Sheet Authority 서브시스템 병렬 재구축 계획 + V2 보강 원칙 반영 완전판 (updated5)

## 요약
기존 Step3 authority 로직은 `선정 -> 표시 -> 저장 -> legacy 파생 -> diagnostics`가 여러 경로에 흩어져 있어, 한 경로에서 막은 값이 다른 경로로 다시 새는 구조입니다.  
이번 작업은 기존 코드를 직접 덧대는 refactor가 아니라, **새 authority 서브시스템을 병렬로 구축한 뒤 기존 경로를 새 경로로 일괄 전환하는 bounded rewrite**로 진행합니다.

기본 전략:
- 기존 누더기 로직은 당장 건드려 고치지 말고 참고용으로만 둠
- 새 authority 모듈을 별도로 작성
- getter/save/prompt/diagnostics를 새 모듈로 전환
- 전환이 끝난 뒤에만 구 경로를 제거 또는 무력화
- 병렬 구축은 허용하지만 **병렬 authority truth는 금지**
- 최종 user-facing display, approved prompt, legacy 파생 출력, diagnostics truth는 반드시 **V2 materializer 결과 하나**만 사용

## updated5에서의 주요 변경 요약
이 updated5는 updated4를 기준으로 하되, §9에 하이브리드 legacy prior 처리 원칙을 짧게 보강합니다.

updated4까지의 구조적 결정은 그대로 유지됩니다.

1. **selected authority 상태 계약을 `lifecycle` × `selectedSource` 2축으로 고정** (§1, §7)
2. **구 `selectedDisposition` verdict를 `lifecycle`로 흡수, 별도 `decisionVerdict` 신설 금지** (§2, §7, §8 호환 매핑)
3. **`unresolved`를 독립 상태명에서 제거하고 `lifecycle + unresolvedRequiredFields`로 재표현** (§2, §7, diagnostics)
4. **selectedSource provenance 카탈로그에 `trusted_prior` 추가** (§7)
5. **`trusted_prior` 전용 approved 조건 5개 명시** (§7)
6. **`slot-derived detail`의 provenance를 `detected_state`로 기록하도록 명시** (§2, §7)
7. **prior read adapter (legacy → V2 ingestion) 신설** (§9)

updated5에서 추가로 반영한 것:

8. **하이브리드 legacy prior 처리 원칙 보강** — `selectedSource`/`selectedValue`는 있지만 `lifecycle`도 `selectedDisposition`도 없는 경우의 안전한 기본값을 §9에 명시 (§9)

## 반드시 먼저 참고할 문서
- Character Sheet Variant Pipeline Notes
- Variant UI Pipeline Notes
- Authority Gate and Legacy Derivation Notes
- Character Sheet principle / semantic payload 관련 문서
- character_design_qa.html

### character_design_qa.html 의무 적용 지점
이 문서는 선택 참고가 아니라, V2 decision/materialization 품질 기준을 구현할 때 반드시 대조해야 하는 보강 원칙 문서이다. 다만 새 authority 계약을 추가로 만드는 문서가 아니라, 본 계획안의 `lifecycle` x `selectedSource` 계약을 아래 지점에서 구체화하는 근거로 사용한다.

구현자는 아래 매핑을 보고서에 명시해야 한다.

1. `decideBiometricAuthority` 구현 시
   - `character_design_qa.html`의 정체성 앵커, Biometric Specs, 동일 안면 증후군 방지 원칙을 대조한다.
   - 주관적 형용사, age-only, relation/role/name 기반 maturity 표현은 biometric approved 근거가 될 수 없다.
   - 얼굴 가로세로 비율, 코/입/눈/눈썹의 배치, 턱/광대/두개골 구조, 체형/비율 같은 구조 축을 최소 기준으로 삼는다.

2. `decideStylingAuthority` 구현 시
   - `character_design_qa.html`의 MVCS, 기본 팔레트, 대표 의상군, design invariant 원칙을 대조한다.
   - `Hair`, `sleeveless dress`, 단일 의복명, palette 없는 약한 스타일 문구는 approved로 승격하지 않는다.
   - 대본에 없는 시각 결정은 factual authority가 아니라 `style-default` 또는 design intent 성격으로 분리한다.

3. variant/state boundary 구현 시
   - `character_design_qa.html`의 Layered Design, Base Appearance, Removable Layer, Activation-ready Variant 구분을 대조한다.
   - 베이스 외형은 정체성 앵커와 기본 실루엣이고, 탈착 가능한 겉옷/소품/오염/일시 상태는 base styling authority로 합쳐서는 안 된다.

4. materialization 구현 시
   - 승인된 구조화 데이터만 최종 user-facing legacy field로 직렬화한다는 승인 파이프라인 원칙을 대조한다.
   - draft/needs_review 상태의 문구, style-default 후보, design intent 후보는 diagnostics 또는 review 채널에만 남기고 approved prose처럼 저장하지 않는다.

5. 테스트 작성 시
   - 주관적 형용사만 있는 biometric, age-only biometric, 같은 얼굴 템플릿으로 수렴하는 biometric, 단일 의상명 styling, removable-only styling, factual authority와 design intent가 섞이는 케이스를 회귀 테스트로 막는다.


## 핵심 구현 계획

### 1. 새 authority 엔진을 별도 모듈로 병렬 신설
새 모듈 하나를 만들어 Step3 authority 판단과 출력 물질화를 전부 담당하게 합니다.  
권장 위치: `src/utils/characterSheetAuthorityV2.js`

이 모듈은 최소 아래 인터페이스를 가집니다.

- `decideBiometricAuthority(character, context)`
- `decideStylingAuthority(character, context)`
- `materializeCharacterSheetAuthority(character, context)`

`materializeCharacterSheetAuthority` 반환 구조는 반드시 아래를 포함합니다.

- `biometricDecision`
- `stylingDecision`
- `display`
  - `biometric`
  - `styling`
- `approvedPrompt`
  - `biometric`
  - `styling`
- `legacyFields`
  - `biometric_description_en`
  - `sheet_biometric_description_en`
  - `sheet_biometric_summary_en`
  - `sheet_identity_summary_en`
  - `base_styling_core_en`
  - `styling_description_en`
  - `sheet_base_styling_en`
  - `sheet_styling_summary_en`
- `diagnostics`
  - `lifecycle`
  - `selectedSource`
  - `unresolvedRequiredFields`
  - `requiresReview`
  - `selectedDispositionLegacy` (호환 출력 전용, 새 내부 truth로 사용 금지)
- `runFlags`

V2 내부 계약에서 반드시 고정할 명칭 (9종) 및 역할 분류:

**핵심 상태 축 (selected authority 계약의 본 축)**
- `lifecycle` — 선택된 authority의 상태 축 (`draft` / `needs_review` / `approved` / `retired`)
- `selectedSource` — 선택된 authority의 provenance 축 (값 카탈로그는 §7 참조)
- `selectedValue` — 선택된 authority의 값

(참고: 보강 원칙 4의 9종 명칭 중 `selectedSource` / `selectedValue`가 여기 해당하며, `lifecycle`은 보강 원칙 4에는 별도 축으로 명기되지 않았으나 §7의 lifecycle 4종을 상태 축 canonical 필드로 승격한 결과이다. 이는 구 `selectedDisposition`의 후계자 흡수 결정에 따른 것이다.)

**보조 기록층 (선택 authority를 설명하는 원본/파생 데이터 채널)**
- `authorIntent`
- `detectedState`
- `projectedState`
- `canonicalState`

이 4종은 **독립 canonical 상태 축이 아니다.** 선택 authority를 둘러싼 보조 기록층이며, 최종 selected authority 축을 추가로 늘리는 canonical 상태 필드가 아니다.

**뷰 계약 (materialized output의 뷰 레이어)**
- `userFacingDetailView`
- `canonicalInternalView`
- `legacyDerivedView`

최종 selected authority 계약 선언:
- **V2의 최종 selected authority 계약은 `lifecycle` × `selectedSource` 2축으로 구성된다.**
- `selectedSource`가 취할 수 있는 값의 집합이 곧 최종 selected authority provenance 카탈로그이다.
- `authorIntent` / `detectedState` / `projectedState` / `canonicalState`는 선택 authority를 설명하는 보조 상태 기록이다.

금지:
- provenance를 `selectedSource`와 별개의 제3축처럼 서술
- `selectedSource`에 verdict 의미를 섞는 서술
- `lifecycle` 외에 `decisionVerdict` 같은 별도 canonical 상태축을 신설
- `unresolved`를 별도 canonical 상태명으로 신설 (§7의 `unresolvedRequiredFields`로 표현)

중요 규칙:
- 새 모듈 밖에서는 biometric/styling 문자열을 다시 조합하지 않음
- 구 projection/principle/raw legacy field를 개별적으로 다시 읽어 판단하지 않음
- `lifecycle = approved`가 아닌 authority는 user-facing legacy prose로 materialize하지 않음
- `selectedSource`는 실제 provenance와 일치해야 함
- low-info generic value를 `author_intent_*`처럼 포장하면 안 됨
- canonical/internal label을 user-facing detail처럼 취급하면 안 됨

### 2. Decision 레이어를 새로 정의
`decideBiometricAuthority`와 `decideStylingAuthority`는 오직 다음 계층만 순서대로 평가합니다.

우선순위:
1. accepted manual override → `lifecycle = approved` (`selectedSource = manual_override`)
2. accepted author intent → `lifecycle = approved` (`selectedSource = author_intent`)
3. accepted slot-derived detail → `lifecycle = approved` (`selectedSource = detected_state` — slot-derived detail은 detected_state 계열 provenance로 본다)
4. accepted trusted prior → `lifecycle = approved` (`selectedSource = trusted_prior`, §7의 trusted_prior 전용 조건을 모두 통과해야 함)
5. conservative floor → `lifecycle = draft` 또는 `needs_review` (티어/필드 따라)
6. 실패 시 **`lifecycle = needs_review` 또는 `lifecycle = draft`** + `unresolvedRequiredFields = [...]`

실패 경로 세분화 규칙:
- 필수 축/필수 필드가 비어 있고 사람 검토가 필요한 경우 → `lifecycle = needs_review` + `unresolvedRequiredFields = [...]`
- 아직 authority를 선택하지 못했지만 검토 escalation까지는 아닌 경우 → `lifecycle = draft` + `unresolvedRequiredFields = [...]` (가능)
- A-tier에서 required axis 누락이면 기본적으로 `lifecycle = needs_review`
- 단순 미선택/초안 단계면 `lifecycle = draft`

(참고: 기존 문서의 `needs_review / abstained / unresolved` 3분법은 위 2상태 + `unresolvedRequiredFields` 구조로 재서술된다. `unresolved`는 상태명이 아니라 required-field 미충족 정보이며, 별도 canonical 상태로 신설하지 않는다.)

accepted 후보 출처 원칙:
- accepted 후보(`lifecycle = approved` 자격)는 기본적으로 우선순위 1~4번 출처만 허용
- `style-default`
- `conservative floor`
- generic low-info value
- age-only
- canonical label only
- state phrase
- relation/role-derived wording
위 계열은 기본적으로 `lifecycle = approved`가 아니라 fallback/review 계층(`draft` 또는 `needs_review`)으로 처리

반드시 지킬 판정 규칙:
- `lifecycle = approved`는 정보량만이 아니라 `정보량 + 출처 + 상태 + 티어`를 함께 통과해야만 가능
- `lifecycle`이 `needs_review` / `draft` / `retired`인 decision은 structured 상태이며 prose output이 아님
- `lifecycle = approved`는 공식 truth로 user-facing prose까지 materialize 가능한 상태여야 함
- structured approved와 user-facing display-approved는 구분 가능해야 하며, user-facing 문장이 low-info면 display-approved 금지

display-approved 금지 예시 (구조적으로 `lifecycle = approved` 후보라도 display-approved 승격 금지):
- `supporting biometric anchors include adult` 수준의 user-facing 문장
- `awaiting further evidence` 류의 placeholder 문장
- canonical label만으로 구성된 user-facing 문장
- age-only 또는 maturity-only prose
- state phrase만으로 구성된 user-facing 문장

biometric 최소 기준:
- 얼굴 구조
- 이목구비 배치
- 체형/비율
중 최소 2개 대분류 이상 필요
- age-only 금지
- relation/role/name 기반 maturity 추론 금지
- 상태 표현 금지

styling 최소 기준:
- hair axis
- garment/silhouette axis
- palette 또는 invariant design-note axis
중 최소 2개 필요
- `Hair` 단독 금지
- `sleeveless dress` 단독 금지
- removable-only 금지

tier-aware `lifecycle = approved` 기준:
- A-tier biometric은 얼굴 구조/이목구비/체형비율 중 최소 2개 대분류 이상 필요
- A-tier styling은 hair + garment/silhouette + palette/invariant note 축 중 충분한 조합 필요
- A-tier는 palette 또는 invariant design-note 없으면 `lifecycle = approved` 금지 (→ `lifecycle = needs_review` + `unresolvedRequiredFields = ['palette_axis' | 'invariant_design_note_axis']`)
- B-tier는 더 약한 기준 허용 가능
- 그러나 B-tier도 placeholder, generic canonical-only label, weak adult-only prose는 display-approved 금지

### 2.1 Candidate-level provenance gate clarification

This subsection clarifies the existing `lifecycle` x `selectedSource` contract.
It does not add a new selectedSource value.

Flat prose fields are not source evidence by themselves. In particular,
`biometric_description_en`, `base_styling_core_en`, and `styling_description_en`
must be treated as `provenance unknown` when they arrive without candidate-level
provenance metadata. Such values may be preserved in `reviewDisplay`,
`candidateDisplay`, diagnostics, or Creative Draft storage, but they must not
materialize into `selectedValue`, `approvedPrompt`, `legacyFields`, or production
prompt inputs.

`acceptedSlotDerived = true` is not an approval condition by itself. A
detected-state slot-derived candidate can be eligible for `lifecycle = approved`
only when all of the following are true:

- `sourcePass = pass_2_character_synthesis`
- `sourceKind = grounded_synthesis`
- `acceptedSlotDerived = true`
- `projectionDerived = false`
- `creativeDerived = false`
- required `sourceBackedAxes` exist and satisfy the current biometric/styling
  quality gate

`sourceBacked = true` or `provenanceState = source_backed` without
`sourceBackedAxes` is insufficient and must remain `needs_review` or `draft`
with an unresolved reason such as `source_backed_axes_required`.

`pass_2r_biometric_recovery` is review-only/enrichment by default in this phase.
Even if a recovery payload is shaped like an accepted slot-derived candidate, it
must not auto-materialize as biometric fact until a separate approval contract is
defined.

Fallback/scaffold/conservative floor/principle reconstruction values cannot
become approved detected-state authority without source-backed slot evidence.

`sourceBackedAxes` definition:

| Axis group | Axis key | Counts only when source-backed evidence supports... | Does not count |
|---|---|---|---|
| Biometric | `faceStructureAxis` | face / face-shape / facial-structure slot evidence | role/name/relation text, age-only text, maturity-only text |
| Biometric | `featurePlacementAxis` | eye, brow, nose-mouth, or facial-feature placement evidence | subjective adjectives without feature placement evidence |
| Biometric | `bodyProportionAxis` | body frame, proportion, or build evidence | role-derived age or maturity inference |
| Styling | `hairAxis` | stable hair evidence | hair guessed from style default or conservative floor |
| Styling | `garmentOrSilhouetteAxis` | garment, outfit, silhouette, or base styling shape evidence | removable-only, prop/action-only, or scene-local wardrobe action wording |
| Styling | `paletteOrInvariantAxis` | palette, color, invariant design note, or recurring default color-bearing evidence | palette guessed from style default, conservative floor, or creative draft only |

`sourceBackedAxes` means that source-backed evidence supports the axis. It does
not mean that the prose merely contains a matching word. Axis judgment must use
evidence source, slot/category, and appearance-boundary role together; it must
not rely on item-name hardcoding.

### 3. Materialization 레이어를 단일 출력 경로로 고정
`materializeCharacterSheetAuthority`만이 user-facing output을 만듭니다.

출력 규칙:
- `lifecycle = approved`인 biometric만 biometric legacy field로 파생
- `lifecycle = approved`인 styling만 styling legacy field로 파생
- rejected placeholder 문구는 raw legacy field에 기록 금지
- `awaiting further evidence`, `supporting biometric anchors include ...` 류는 diagnostics metadata로만 유지
- `lifecycle = approved`인 styling이면 `selectedValue == display.styling == base_styling_core_en`
- `lifecycle = approved`인 biometric이면 `selectedValue == display.biometric == biometric_description_en`

legacy 호환 정책:
- legacy field는 유지하되 output-only derived field로만 사용
- legacy field를 authority input으로 되돌려 읽지 않음
- rerun authority 금지
- display first-hit source 금지
- prior authority seed 금지
- legacy field 값은 반드시 `selectedValue` 또는 materialized output에서만 파생

user-facing vs canonical 원칙:
- canonical label은 dedupe/grouping/canonical control/adapter binding용 ID임
- user-facing detail의 대체물이 아님
- canonical-only collapse 금지
- canonical label이 richer detail을 substitute하면 안 됨
- richer garment/hair/detail clause가 있으면 primary display는 detail-rich reconstruction을 우선

clause assembly 실행 순서:
1. detail-rich clause를 먼저 유지
2. relation/role/state phrase를 격리
3. canonical-only collapse 금지
4. 그 다음에만 exact/normalized/semantic duplicate 제거와 clause ordering/fragment normalization 적용

실패 기준:
- 이 과정에서 garment detail이나 distinct face axis를 지우면 실패로 본다

### 4. app ingress sanitation을 V2 read boundary로 이동
verification harness 수준의 sanitation만으로는 부족합니다.  
실제 앱 경로에서 Step3가 prior authority를 읽기 전에 **analysis-only authority input**을 따로 만들어야 합니다.

기본 차단 대상:
- `approved_projection*`
- `grounded_slots`
- `trusted_prior_plus_grounded`
- 기타 projection-derived prose

예외 허용 가능:
- 명시적 `manual_override`
- 충분한 `author_intent`
- slot/detail coverage가 확인된 trusted base authority

예외 허용 기준과 §2 accepted 후보의 관계:
- §4 예외 3조건은 §2의 accepted 후보 4종과 다음과 같이 대응한다
  - `manual_override` ↔ §2-1 accepted manual override
  - `충분한 author_intent` ↔ §2-2 accepted author intent
  - `slot/detail coverage가 확인된 trusted base authority` ↔ §2-3 accepted slot-derived detail 또는 §2-4 accepted trusted prior
- sanitation은 `lifecycle = approved` 판정 **이전**의 read boundary이므로, 본 예외는 accepted 후보로의 "통과"를 보장하지 않고 rerun authority seed로의 **진입만** 허용한다
- 진입 후 최종 `lifecycle = approved` 판정은 §2의 "정보량 + 출처 + 상태 + 티어" 기준을 다시 통과해야 한다

중요:
- blanket strip 금지
- rerun authority seed에서만 차단
- user-facing selected value와 canonical/internal view는 별도 유지 가능
- sanitation은 tmp verification 편의 기능이 아니라 실제 app ingress의 read boundary여야 함

### 5. 구 경로를 새 엔진으로 일괄 전환
다음 경로는 전부 새 엔진 결과만 보게 바꿉니다.

- `getCharacterSheetApprovedBiometricProse`
- `getCharacterSheetApprovedStylingProse`
- `getCharacterSheetDisplayBiometric`
- `getCharacterSheetDisplayStyling`
- Step3 final projection serialization
- Step3 run diagnostics assembly
- `CharacterManageModal` 수동 저장 경로

전환 규칙:
- getter는 판단하지 않고 materialized output만 반환
- diagnostics는 새 엔진 결과 snapshot을 그대로 기록
- manual override는 새 decision 레이어의 1급 source로 통과
- 구 helper는 wrapper로만 남기고 내부 판단 로직은 제거
- old helper, principle summary, projection-derived legacy prose는 비교용/회귀 검증용으로만 유지
- 최종 user-facing display, prompt, save, diagnostics truth는 V2 materializer 결과 하나만 사용
- getter, save path, diagnostics, verification harness는 §1에 고정된 명칭(핵심 축 `lifecycle`·`selectedSource`·`selectedValue`, 보조 기록층 `authorIntent`·`detectedState`·`projectedState`·`canonicalState`, 뷰 계약 `userFacingDetailView`·`canonicalInternalView`·`legacyDerivedView`)을 그대로 사용한다

구 `selectedDisposition` 게이트 전환 규칙:
- 기존 `selectedDisposition === 'accepted'` 게이트가 있던 곳은 모두 `lifecycle === 'approved'`로 전환
- `selectedDisposition`을 V2 내부 새 canonical 필드로 쓰지 않음
- 호환 출력이 필요한 경우에만 §8의 adapter를 통해 재생성
- 이 `selectedDispositionLegacy`는 호환용 출력에만 남기고, 새 내부 truth로 사용하지 않음

### 6. relation leakage 경로를 구조적으로 삭제
relation/role/name이 biometric age/appearance로 들어가는 경로를 제거합니다.

입력 가드:
- biometric decision과 floor는 ownerName/alias/roleAlias/kinship text를 입력으로 받지 않는다

구 생성 경로 제거 또는 재작성:
- ownerName 기반 age 추론 생성 경로
- alias/roleAlias 기반 maturity floor 생성 경로
- `older-sibling adult impression` 계열 biometric 생성 경로
- principle summary가 relation text를 biometric view로 승격하는 경로

새 원칙:
- `언니`, `누나`, `older sister`, `older sibling`은 relationship metadata에만 존재
- biometric decision과 floor의 입력값으로 사용 금지
- role/kinship 텍스트는 relationship metadata, story function, relational constraint에만 남김
- role-derived age prose, kinship alias 기반 maturity floor는 금지

### 7. selected authority 상태 계약
이번 단계에서는 enterprise approval workflow 전체를 구현하지 않는다.  
대신 V2 내부에 최소한 아래 상태 축과 provenance 카탈로그를 유지한다.

**최종 selected authority 계약 — 2축 구조**

V2의 최종 selected authority 계약은 `lifecycle` × `selectedSource` 2축으로 구성된다.

축 1 — `lifecycle` (선택된 authority의 상태 축):
- `draft`
- `needs_review`
- `approved`
- `retired`

축 2 — `selectedSource` (선택된 authority의 provenance 축, 카탈로그):
- `author_intent`
- `detected_state`
- `manual_override`
- `trusted_prior`
- `projected`
- `legacy_derived`

`selectedSource`가 취할 수 있는 값의 집합이 곧 최종 selected authority provenance 카탈로그이다.

Provenance 기록 규칙:
- `slot-derived detail`은 `selectedSource = detected_state`로 기록한다 (slot-derived detail은 detected_state 계열 provenance로 본다)
- `trusted_prior`는 이전 run에서 승인된 authority를 현재 run이 재사용하는 경우의 provenance이다 (§7 "trusted_prior 전용 approved 조건" 참조)

**unresolvedRequiredFields — 독립 상태가 아닌 구조화된 미충족 정보**

`unresolved`는 별도 canonical 상태 필드로 두지 않는다. 동시에 `unresolved`를 `draft`로 일괄 흡수하지도 않는다.

표현 규칙:
- `unresolved`는 독립 상태명이 아니라, 상태(`lifecycle`)를 설명하는 구조화된 미충족 정보이다
- 필수 축/필수 필드가 비어 있고 사람 검토가 필요한 경우 → `lifecycle = needs_review` + `unresolvedRequiredFields = [...]`
- 아직 authority를 선택하지 못했지만 검토 escalation까지는 아닌 경우 → `lifecycle = draft` + `unresolvedRequiredFields = [...]` (가능)
- `lifecycle = approved` 상태에서는 `unresolvedRequiredFields`가 남아 있으면 **안 됨**

주의:
- `unresolved`를 `draft`로 일괄 치환 금지
- `unresolved`의 의미 손실 금지
- `unresolved`는 상태명이 아니라 required-field 미충족 정보로 남김

**축 간 조합 규칙 (승인 조건)**

- `selectedSource = projected`는 `lifecycle = approved`로 승격될 수 없다 (projected 계열은 display용 파생물로만 유지)
- `selectedSource = legacy_derived`도 `lifecycle = approved`로 승격될 수 없다
- `lifecycle = approved`가 가능한 `selectedSource`는 `author_intent`, `detected_state`, `manual_override`, `trusted_prior`에 한한다
- `selectedSource = projected` 또는 `selectedSource = legacy_derived`는 `lifecycle`이 `draft` 또는 `needs_review`에만 머무를 수 있다
- `lifecycle = approved`인데 `unresolvedRequiredFields`가 비어 있지 않으면 실패 (승인 불성립)
- A-tier에서 required axis 누락이면 기본적으로 `lifecycle = needs_review`
- 단순 미선택/초안 단계면 `lifecycle = draft`

**`trusted_prior` 전용 approved 조건**

`selectedSource = trusted_prior`가 `lifecycle = approved`가 되려면 아래 5개 조건을 **모두** 만족해야 한다.

1. prior 자체가 V2 기준 `lifecycle = approved`였을 것
2. prior `selectedValue`가 현재 quality gate를 다시 통과할 것
3. projection-derived legacy prose가 아닐 것
4. 현재 캐릭터 identity와 충돌하지 않을 것
5. `unresolvedRequiredFields`가 비어 있을 것

위 조건 중 하나라도 실패하면 `lifecycle = approved`로 승격될 수 없다.
- quality gate 실패 시 → `lifecycle = needs_review` 또는 `lifecycle = draft`
- projection-derived legacy prose로 판정 시 → approved 금지 (prior가 과거에 approved였다 하더라도)
- identity 충돌 시 → `lifecycle = needs_review`로 강등

(참고: 조건 5번은 §7 공통 승인 조건과 동일한 규범이지만, `trusted_prior`는 구 경로에서 역류 오염 위험이 가장 높은 provenance이므로 전용 체크리스트에 의도적으로 중복 명시한다.)

(참고: `authorIntent` / `detectedState` / `projectedState` / `canonicalState`는 위 2축 계약의 **보조 기록층**이며, 최종 selected authority 축을 추가로 늘리는 canonical 상태 필드가 아니다. 이들은 선택 authority를 설명하는 원본/파생 데이터 채널로 남는다.)

목적:
- 무엇이 공식 truth인지
- 무엇이 참고/파생/임시 상태인지
- 어떤 축에서 왜 미충족인지
코드와 diagnostics에서 명시적으로 드러나게 하기 위함

### 8. 구 `selectedDisposition` 호환 매핑
구 `selectedDisposition`의 verdict 개념은 별도 `decisionVerdict` 필드로 신설하지 않고 `lifecycle`에 흡수한다.

**결정 배경:**
- 보강 원칙 4의 고정 계약 명칭에 verdict 계열 필드가 포함되지 않은 것은 의도된 설계로 본다
- `selectedSource`는 provenance 축이므로, verdict를 여기로 흡수하면 출처와 상태가 다시 섞인다
- `decisionVerdict`를 별도 신설하면 축이 늘어나 문서-코드 drift 위험이 커진다
- V2 목표는 축을 줄여 계약을 단순화하는 것이므로, 상태는 `lifecycle` 하나로 정리한다

**구 `selectedDisposition` → 신 `lifecycle` 매핑표:**

| 구 `selectedDisposition` | 신 `lifecycle` |
|---|---|
| `accepted` | `approved` |
| `needs_review` | `needs_review` |
| `abstained` | `draft` |

**전환 단계 adapter 지침:**
- V2 내부 계약에서는 `selectedDisposition`을 새 canonical 필드로 쓰지 않음
- V2 decision/materialization 결과에는 `lifecycle`만 canonical 상태 필드로 둠
- 기존 코드/테스트/verification harness와의 호환을 위해, 전환 단계에서는 임시 adapter를 둘 수 있음
- adapter는 아래 역방향 매핑만 수행 (내부 truth는 여전히 `lifecycle`):
  - `lifecycle = approved` → legacy `selectedDisposition = accepted`
  - `lifecycle = needs_review` → legacy `selectedDisposition = needs_review`
  - `lifecycle = draft` → legacy `selectedDisposition = abstained`
- 이 legacy `selectedDisposition`은 호환용 출력에만 남기고, 새 내부 truth로 사용하지 않음 (diagnostics의 `selectedDispositionLegacy` 필드)
- getter/save/prompt/diagnostics는 최종적으로 `lifecycle` 기준으로 동작하게 바꿈

**주의:**
- `selectedSource`는 계속 provenance 전용 — verdict 의미 주입 금지
- 별도 `decisionVerdict` 필드는 만들지 않음
- `unresolved`는 구 `selectedDisposition`의 값이 아니었으나, 기존 문서의 실패 분기 표현에는 등장 — `unresolved`는 `lifecycle = needs_review` 또는 `lifecycle = draft` + `unresolvedRequiredFields`로 재표현되며, legacy `selectedDisposition`으로의 역매핑은 `abstained`가 기본값

### 9. prior read adapter (legacy → V2 ingestion)
V2 전환기에는 기존 저장 데이터에 `lifecycle`이 없고 구 `selectedDisposition`만 존재할 수 있다.  
따라서 prior authority를 읽을 때만 사용하는 **legacy → V2 read adapter**를 둔다.

이 adapter는 V2 내부 truth가 아니라 **prior ingestion 호환 계층**이다.

**역할 구분 (§8과의 대칭):**
- §8 adapter: V2 내부 `lifecycle` → legacy `selectedDispositionLegacy` (정방향, 호환 출력용)
- §9 adapter: legacy `selectedDisposition` → V2 candidate `lifecycle` (역방향, prior 읽기 전용)

**legacy → V2 read mapping:**

| legacy `selectedDisposition` | candidate `lifecycle` |
|---|---|
| `accepted` | `approved` |
| `needs_review` | `needs_review` |
| `abstained` | `draft` |

**중요: 이 매핑은 `trusted_prior` approved를 자동 보장하지 않는다.**

legacy `accepted` prior가 `selectedSource = trusted_prior`로 `lifecycle = approved`가 되려면, §7의 `trusted_prior` 전용 5개 조건을 **모두 다시 통과**해야 한다.

반드시 다시 검증할 조건 (§7 재확인):
1. prior가 legacy adapter 기준 approved 후보일 것
2. prior `selectedValue`가 현재 quality gate를 다시 통과할 것
3. projection-derived legacy prose가 아닐 것
4. 현재 캐릭터 identity와 충돌하지 않을 것
5. `unresolvedRequiredFields`가 비어 있을 것

**주의 및 금지:**
- legacy → V2 read adapter는 **prior ingestion에서만** 사용한다
- V2 내부 canonical truth로 `selectedDisposition`을 되살리지 않는다
- V2 저장/출력 방향은 계속 `lifecycle` 기준이다
- §8의 V2 → legacy `selectedDispositionLegacy` adapter와 혼용 금지 (방향이 반대이며 용도도 다름)
- legacy prior가 adapter를 통해 `approved` 후보로 들어와도, §7 trusted_prior 조건이나 §4 app ingress sanitation은 우회되지 않는다

**하이브리드 legacy prior 처리 (verdict 근거 없음):**

legacy prior에 `selectedSource`와 `selectedValue`는 있지만 `lifecycle`도 없고 `selectedDisposition`도 없는 경우, 이를 자동으로 `lifecycle = approved` 후보로 보지 않는다.

기본 원칙:
- `selectedValue`가 있다는 이유만으로 `lifecycle = approved` 금지
- lifecycle/verdict 근거가 없으면 기본적으로 `lifecycle = draft`
- A-tier 또는 주요 캐릭터에서 해당 값이 필요하지만 출처/품질이 불명확하면 `lifecycle = needs_review`
- `trusted_prior` 후보로 쓰려면 §7의 `trusted_prior` 전용 approved 조건 5개를 **모두 다시 통과**해야 함
- 이 처리는 prior ingestion adapter에서만 적용하며, V2 내부 canonical truth로 `selectedDisposition`을 되살리지 않는다

**두 adapter의 공존 원칙:**
- legacy 데이터 → §9 adapter → V2 decision 레이어 입력 → materialize → (필요 시) §8 adapter → legacy 호환 출력
- 이 흐름 외에는 `selectedDisposition`을 V2 내부에서 읽거나 쓰지 않는다

## 테스트 및 검증 계획

### 자동 테스트
반드시 추가 또는 개편할 시나리오:

1. biometric authority가 `lifecycle = approved`가 아니면 biometric legacy prose가 비어야 함
2. styling authority가 `lifecycle = approved`가 아니면 styling legacy prose가 approved 문장처럼 남지 않아야 함
3. `lifecycle = approved`인 styling이면 `selectedValue == display.styling == base_styling_core_en`
4. `lifecycle = approved`인 biometric이면 `selectedValue == display.biometric == biometric_description_en`
5. role/name text는 age inference와 floor에 영향 주지 않아야 함
6. A-tier styling에서 `palette_axis`가 `unresolvedRequiredFields`에 포함되면 `lifecycle = needs_review`가 되어야 하며 `lifecycle = approved`가 되면 실패
7. diagnostics는 materialized 결과와 동일해야 하며 recompute mismatch가 없어야 함
8. fresh rerun에서 rejected raw prose가 legacy field에 새지 않아야 함
9. `approved_projection*`, `grounded_slots`, `trusted_prior_plus_grounded`가 rerun authority seed로 역류하지 않아야 함
10. canonical/internal label이 richer detail을 대체하지 않아야 함
11. B-tier라도 placeholder, generic canonical-only label, weak adult-only prose는 display-approved가 아니어야 함
12. clause assembly 과정에서 garment detail이나 distinct face axis가 dedupe로 삭제되면 실패로 판정되어야 함
13. `selectedSource = projected` 또는 `selectedSource = legacy_derived`인 decision이 `lifecycle = approved`로 승격되면 실패로 판정되어야 함
14. `lifecycle = approved`인데 `unresolvedRequiredFields`가 비어 있지 않으면 실패로 판정되어야 함
15. adapter 매핑 검증: `lifecycle = approved` ↔ legacy `selectedDisposition = accepted`, `lifecycle = needs_review` ↔ legacy `selectedDisposition = needs_review`, `lifecycle = draft` ↔ legacy `selectedDisposition = abstained`
16. `selectedDisposition` 필드가 V2 내부 canonical truth로 쓰이지 않아야 함 (getter/save/prompt/diagnostics는 모두 `lifecycle` 기준으로 동작)
17. `selectedSource = trusted_prior`가 §7의 5개 전용 조건(prior가 V2 approved였음 / prior selectedValue가 현재 quality gate 통과 / projection-derived legacy prose 아님 / 현재 identity와 충돌 없음 / `unresolvedRequiredFields` 비어 있음)을 모두 만족하면 `lifecycle = approved`로 승격되어야 함
18. `selectedSource = trusted_prior`라도 projection-derived legacy prose이면 `lifecycle = approved` 금지 (prior가 과거에 approved였더라도)
19. `selectedSource = trusted_prior`라도 현재 quality gate를 통과하지 못하면 `lifecycle = needs_review` 또는 `lifecycle = draft`로 떨어져야 함
20. slot-derived detail은 `selectedSource = detected_state`로 기록되어야 함 (별도 provenance 값으로 분리되지 않음)
21. `selectedSource = projected` / `legacy_derived`의 approved 금지 규칙은 `trusted_prior` 추가 후에도 유지되어야 함 (테스트 13의 불변 보장)
22. legacy prior에 `selectedDisposition = accepted`만 있고 `lifecycle`이 없어도, §9의 read adapter를 통해 approved 후보로 읽을 수 있어야 함
23. 단, 그 후보가 §7의 `trusted_prior` 5개 조건 중 하나라도 실패하면 `lifecycle = approved`가 되면 안 됨
24. legacy prior adapter(§9)는 prior ingestion에만 적용되고, V2 내부 canonical field로 `selectedDisposition`을 사용하면 실패 (V2 decision/materialization 결과는 반드시 `lifecycle` 기준)
25. legacy prior에 `selectedSource` / `selectedValue`는 있지만 `lifecycle` / `selectedDisposition`이 모두 없으면 자동 approved가 되면 안 됨 (기본값은 `lifecycle = draft`, A-tier/주요 캐릭터에서 값이 필요하지만 출처·품질이 불명확하면 `lifecycle = needs_review`)

Additional provenance-gate regression requirements:
- metadata-less flat prose fields must not become `detected_state approved`
- `acceptedSlotDerived = true` without required `sourceBackedAxes` must not be approved
- `sourceBacked = true` or `provenanceState = source_backed` without `sourceBackedAxes` must not be approved
- `pass_2r_biometric_recovery` must remain review-only/enrichment unless a later explicit approval contract changes this
- valid V2 trusted-prior fixtures and valid accepted slot-derived fixtures must continue to pass

실행 검증:
- `npm.cmd test`
- `node tests/step3RegressionGuards.test.mjs`
- `node tmp_verification\step3_quality_verify2.mjs TEST1-live-current`

### 최종 수동 확인 기준
자동 검증 통과 후에만 실제 앱 저장 1회 확인

확인 포인트:
- `언니`, `엘라`의 `selectedSource` / `selectedValue` / `lifecycle` 3조 일치
- `selectedValue`와 `display.biometric` / `display.styling`의 일치
- saved JSON의 `legacyFields` 8종과 `selectedValue`의 파생 일치
- rejected authority placeholder 누수 여부
- A-tier required axis 누락이 `lifecycle = approved`로 포장되지 않는지 (→ `lifecycle = needs_review` + `unresolvedRequiredFields` 존재)
- rerun authority seed가 projected payload를 다시 truth로 쓰지 않는지
- `selectedSource = projected` / `legacy_derived`가 `lifecycle = approved`로 승격되지 않았는지
- `selectedSource = trusted_prior`가 `lifecycle = approved`가 된 경우 §7의 5개 전용 조건을 모두 통과했는지 (특히 prior가 과거 V2 approved였는지, projection-derived legacy prose가 아닌지)
- `lifecycle = approved`인데 `unresolvedRequiredFields`가 남아 있지 않은지
- (필요 시) 호환 출력 `selectedDispositionLegacy`가 §8 매핑표와 일치하는지

## 구현 순서
기존 구현 순서는 유지하되, 상태 계약 축(`lifecycle` × `selectedSource`)을 초기에 포함한다.

1. 새 authority V2 모듈 신설 (`lifecycle` × `selectedSource` 2축 계약, `unresolvedRequiredFields`, 축 조합 규칙 포함)
2. biometric decision/styling decision 구현 (실패 분기는 `lifecycle = needs_review` / `draft` + `unresolvedRequiredFields`로 기록)
3. 단일 materializer 구현 (`lifecycle`·`selectedSource`·`unresolvedRequiredFields`·`requiresReview`를 diagnostics와 runFlags에 기록, 필요 시 `selectedDispositionLegacy` 호환 출력)
4. getter 4종을 새 materializer wrapper로 전환 (`selectedDisposition === 'accepted'` 게이트 → `lifecycle === 'approved'` 게이트)
5. Step3 serialization과 diagnostics를 새 materializer 기반으로 전환
6. manual override 저장 경로 전환
7. relation leakage 구 경로 제거
8. 테스트 개편 (`selectedDisposition` canonical assertion → `lifecycle` canonical assertion, 호환 매핑은 별도 테스트로 분리)
9. fresh rerun 검증
10. 마지막에만 실제 앱 저장 확인

## 가정 및 기본값
- 이번 작업은 Step3 character-sheet authority subsystem 내부에 한정함
- legacy field는 삭제하지 않고 derived output으로만 유지함
- hard fail 전환은 보류 가능하지만, principal/A-tier에서 `lifecycle ≠ approved`는 clean success처럼 보이지 않게 함
- 기존 함수명을 유지해야 할 경우, 외부 인터페이스는 유지하고 내부 구현만 V2 materializer로 바꿈
- 구현 중 구 경로와 신경로를 동시에 유지할 수 있으나, 최종 출력 경로는 반드시 V2 단일 계약 하나로 수렴해야 함
- `selectedDisposition`은 구 canonical 필드이며 V2에서는 내부 truth로 사용하지 않음. 호환 출력이 필요한 경우에만 §8의 adapter를 통해 재생성
- live app output이 테스트와 작업 보고보다 상위 truth임
