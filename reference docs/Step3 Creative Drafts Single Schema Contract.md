# Step3 Creative Drafts Single Schema Contract

## 문서 목적

이 문서는 `Research Results Bundle A~E`를 Step3 Authority V2 계약과 충돌하지 않게 통합한 단일 스키마 계약이다.

이 문서는 `Step3 Character Sheet Authority Serve systerm reconstruction PLAN v4.md`를 대체하지 않는다.  
V2 authority는 그대로 유지하고, 그 바깥에 **대본 근거가 부족할 때 보여줄 AI 창작 초안 계층**을 추가하기 위한 보강 계약이다.

핵심 목적:

- 대본에 외형 근거가 부족해도 캐릭터 창작 후보를 보여준다.
- 단, 그 후보를 사실 근거나 approved authority로 위장하지 않는다.
- `selectedSource` / `selectedValue` / `lifecycle` V2 계약을 흔들지 않는다.
- Gemini 기본 구현을 유지하되, 나중에 OpenAI `gpt-image-2` 같은 다른 이미지 provider로 바꿀 수 있는 여지를 남긴다.

## 기존 V2와의 관계

V2 authority 계약:

- `characterSheetAuthorityV2`
- `characterSheetBiometricProjection`
- `characterSheetVariantProjection`
- `selectedSource`
- `selectedValue`
- `lifecycle`
- `approvedPrompt`
- `legacyFields`

위 계약은 **공식 truth**를 담당한다.

새 Creative Draft 계약:

- `characterSheetCreativeDrafts`

이 계약은 **비공식 AI 창작 후보**를 담당한다.

두 계층의 관계:

- V2 authority는 production truth다.
- Creative Draft는 review/edit UI에 보여줄 non-canonical 후보 저장소다.
- Creative Draft는 자동으로 V2 authority가 될 수 없다.
- 사람이 Creative Draft를 명시적으로 승인할 때만, 그 값이 V2의 `manual_override` 경로로 복사된다.

## 용어 통합 결정

`Research Results Bundle A~E`에는 같은 개념을 여러 이름으로 부르는 부분이 있다. 구현에서는 아래 이름으로 통일한다.

| 리서치 번들 표현 | 통합 후 공식 명칭 | 비고 |
| --- | --- | --- |
| `creativeDrafts` | `characterSheetCreativeDrafts` | 최종 저장 필드명 |
| `design_candidates` | `characterSheetCreativeDrafts.*.candidates[]` | 후보 배열 |
| `concept_draft` | `candidateKind = 'concept_draft'` | 후보 종류 |
| `design_default` | `sourceKind = 'design_default'` 또는 `evidenceLabels[]` | authority source 아님 |
| `style_default` | `sourceKind = 'style_default'` 또는 `evidenceLabels[]` | authority source 아님 |
| `approved_design` | V2 `manual_override`로 materialize된 approved authority | 별도 selectedSource 신설 금지 |
| `user_approved_ai_draft` | `approvedFromCreativeDraftId` 메타데이터 | `selectedSource` 값으로 추가 금지 |

중요:

- `selectedSource` 카탈로그는 V2 계약을 따른다.
- `user_approved_ai_draft`, `concept_draft`, `design_default`, `style_default`를 `selectedSource` 값으로 추가하지 않는다.
- AI 초안을 사용자가 승인하면 `selectedSource = manual_override`로 저장하고, `approvedFromCreativeDraftId`로 출처를 남긴다.

## 단일 저장 위치

캐릭터 객체에 아래 sibling 필드를 추가한다.

```json
{
  "characterSheetAuthorityV2": {},
  "characterSheetCreativeDrafts": {}
}
```

`characterSheetCreativeDrafts`는 `characterSheetAuthorityV2` 안에 넣지 않는다.  
이 둘을 섞으면 non-canonical 후보가 authority diagnostics나 materializer 경로로 새어 들어갈 위험이 커진다.

## 최상위 스키마

```json
{
  "schemaVersion": "creative_drafts_v1",
  "characterId": "char_ella",
  "characterName": "엘라",
  "runId": "step3_run_xxx",
  "sourceScriptHash": "hash",
  "createdAt": "2026-04-22T00:00:00.000Z",
  "updatedAt": "2026-04-22T00:00:00.000Z",
  "biometric": {
    "candidates": [],
    "primaryReviewCandidateId": ""
  },
  "styling": {
    "candidates": [],
    "primaryReviewCandidateId": ""
  },
  "fullCharacter": {
    "candidates": [],
    "primaryReviewCandidateId": ""
  },
  "diagnostics": {
    "candidateCount": 0,
    "blockedFromAuthority": true,
    "lastPromotion": null,
    "storagePolicy": {
      "maxActiveCandidatesPerSlot": 10,
      "maxRetiredCandidatesPerSlot": 20
    }
  }
}
```

필드 의미:

- `biometric.candidates[]`: 얼굴 구조, 이목구비, 체형/비율 같은 정체성 초안 후보
- `styling.candidates[]`: 머리, 의상 실루엣, 팔레트, 불변 디자인 노트 후보
- `fullCharacter.candidates[]`: biometric + styling을 함께 묶은 전체 콘셉트 후보
- `primaryReviewCandidateId`: UI에서 우선 보여줄 후보 ID. authority 선택이 아니다.
- `diagnostics.blockedFromAuthority`: 이 객체 전체가 authority input으로 직접 쓰이면 안 된다는 방어 플래그
- `diagnostics.storagePolicy`: 후보 누적 상한. 무제한 후보 저장으로 프로젝트 JSON이 비대해지는 것을 막기 위한 정책

저장 상한 기본값:

- A-tier: slot별 active 후보 최대 10개
- B/C-tier: slot별 active 후보 최대 5개
- retired 후보는 slot별 soft cap 20개를 넘으면 요약/압축하거나 오래된 후보부터 제거 가능
- `promoted` 후보는 감사 추적용이므로 자동 삭제하지 않는다

## 후보 레코드 스키마

```json
{
  "candidateId": "sty_pass2_001",
  "slot": "styling",
  "candidateKind": "pass_retained_candidate",
  "candidateStatus": "review_only",
  "authorityLevel": "non_canonical",
  "eligibleForApproval": false,
  "approvalBlockers": ["low_info", "missing_palette_or_invariant_axis"],
  "retiredReason": "",
  "sourceKind": "pass_synthesis",
  "sourcePass": "pass_2_character_synthesis",
  "sourceModel": "gemini-2.5-flash",
  "sourceRunId": "step3_run_xxx",
  "createdAt": "2026-04-22T00:00:00.000Z",
  "strength": "weak",
  "detailLevel": "low",
  "evidenceSupport": "indirect",
  "evidenceLabels": ["review_only", "non_canonical"],
  "basedOn": {
    "scriptBlockIds": [],
    "factualEvidenceKeys": [],
    "detectedStateKeys": [],
    "contextHintKeys": [],
    "designDefaultVersion": "",
    "styleDefaultProfile": ""
  },
  "prohibitedUsage": [
    "authority_input",
    "approved_prompt",
    "legacy_field_derivation",
    "production_prompt"
  ],
  "value": {
    "detailText": "A sleeveless midi dress with a soft silhouette.",
    "biometricSlots": {},
    "stylingSlots": {
      "garmentSilhouette": "sleeveless midi dress with a soft silhouette"
    },
    "canonicalLabels": ["sleeveless_dress"],
    "removableLayerNotes": [],
    "variantNotes": []
  },
  "views": {
    "reviewSummary": "A sleeveless midi dress with a soft silhouette.",
    "uiBadge": "AI 초안 · 승인 불가",
    "warningText": "팔레트 또는 불변 디자인 노트가 없어 공식 스타일링으로 승인할 수 없습니다."
  }
}
```

### `candidateStatus`

Creative Draft 후보의 상태 축이다. V2 authority의 `lifecycle`과 이름을 섞지 않기 위해 `candidateStatus`라고 부른다.

허용값:

- `draft`
- `review_only`
- `promoted`
- `retired`

의미:

- `draft`: 생성됐지만 아직 UI 우선 후보로 정리되지 않음
- `review_only`: UI에서 검토 가능한 후보
- `promoted`: 사용자가 명시적으로 승인하여 V2 `manual_override`로 복사됨
- `retired`: 더 이상 추천하지 않지만 이력으로 보존

허용 전이:

```text
draft -> review_only        정리/랭킹 후 UI 표시 후보가 됨
draft -> retired            수집 단계에서 필터 탈락
review_only -> promoted     사용자 승인 시, V2 manual_override 쓰기와 함께 발생
review_only -> retired      사용자 거부, TTL 만료, 대본 변경으로 stale 처리(retiredReason = source_script_changed), dedupe 탈락
promoted -> retired         Creative Draft 스냅샷만 retire. V2 authority를 retire하지 않음
retired -> terminal         되살리지 않음. 필요하면 새 candidate를 생성
```

범위:

- V2 authority를 되돌리는 unapprove 경로는 이 계약의 범위가 아니다.
- V2 authority의 `lifecycle` 변경은 V2 authority subsystem의 책임이다.
- Creative Draft의 `candidateStatus`는 후보 이력 상태일 뿐, V2 `lifecycle`의 대체물이 아니다.

`retiredReason` 허용값:

- `user_rejected`
- `ttl_expired`
- `source_script_changed`
- `deduped`
- `quality_filter_failed`
- `superseded_by_better_candidate`
- `manual_cleanup`

### `authorityLevel`

항상 기본값은 `non_canonical`이다.

허용값:

- `non_canonical`
- `promoted_snapshot`

`canonical`은 Creative Draft 안에서 쓰지 않는다. canonical authority는 V2 materializer 결과에만 존재한다.

### `eligibleForApproval`

UI에서 바로 “승인” 버튼을 보여도 되는지의 후보 자체 자격이다.

주의:

- `eligibleForApproval = true`여도 자동 approved가 아니다.
- 사용자가 명시적으로 승인해야 V2 `manual_override`가 된다.
- `eligibleForApproval = false`면 기본 UI에서 “승인” 버튼을 숨기고 “참고 아이디어”로만 보여준다.
- `eligibleForApproval = false` 후보라도 사용자가 편집 모달에서 직접 값을 편집해 저장하면, 저장 결과는 V2 `manual_override` 경로로 처리한다.
- 이때 `approvedFromCreativeDraftId`는 남기되, `approvedAuthoritySnapshot`에는 원본 후보가 아니라 **편집 후 값**을 기록한다.
- 편집 후 값도 V2 quality gate를 통과하지 못하면 `lifecycle = needs_review`가 될 수 있다.
- 원본 후보가 약했다는 사실은 `approvalBlockers`와 `approvedFromCreativeDraftId` 계열 메타데이터로만 추적한다.

필드 의미 구분:

- `strength`: 증거/근거 강도. 예: `weak`, `medium`, `strong`
- `detailLevel`: 슬롯 채움 정도. 예: `low`, `medium`, `rich`
- 약한 근거지만 detail은 풍부할 수 있고, 근거는 강하지만 detail이 낮을 수도 있다. 두 필드는 직교한다.

## 후보 종류

`candidateKind` 허용값:

- `concept_draft`
- `design_default_candidate`
- `style_default_candidate`
- `pass_retained_candidate`
- `enrichment_only_candidate`
- `contrastive_design_candidate`
- `weak_hint_candidate`

권장 매핑:

- `candidateKind`는 주로 출처/생성 방식을 나타낸다.
- 후보 품질은 `strength`, `detailLevel`, `approvalBlockers`로 표현한다.
- 따라서 weak한 pass 후보는 `candidateKind = pass_retained_candidate`, `strength = weak`로 표현한다.
- `pass_1a_character_evidence`의 약한 후보 → `pass_retained_candidate` + `strength = weak`
- `pass_2_character_synthesis`의 base styling 후보 → `pass_retained_candidate`
- `pass_2r_biometric_recovery` 결과 → `enrichment_only_candidate`
- 대본 근거가 없는 창작 후보 → `concept_draft`
- 작품 공통 디자인 룩 기반 후보 → `design_default_candidate`
- 렌더링/그림체 기본값 기반 후보 → `style_default_candidate`
- 캐릭터 간 구분을 위해 만든 후보 → `contrastive_design_candidate`
- `sleeveless dress`처럼 약하지만 참고 가능한 후보 → `weak_hint_candidate`

`enrichment_only_candidate`는 반드시 `enrichesSlot`을 함께 기록한다.

```json
{
  "candidateKind": "enrichment_only_candidate",
  "enrichesSlot": "biometric"
}
```

허용값:

- `biometric`
- `styling`
- `fullCharacter`

## sourceKind와 selectedSource의 분리

`sourceKind`는 Creative Draft 내부 출처다.  
`selectedSource`와 다르다.

`sourceKind` 예시:

- `pass_evidence`
- `pass_synthesis`
- `pass_2r_recovery`
- `design_default`
- `style_default`
- `ai_concept_generator`
- `contrastive_designer`
- `context_hint`

금지:

- `sourceKind`를 V2 `selectedSource`로 복사 금지
- `design_default`를 `author_intent`로 포장 금지
- `style_default`를 `detected_state`로 포장 금지
- `pass_2r_recovery`를 factual biometric evidence로 포장 금지

Additional V2 provenance boundary:

- Creative Draft `sourceKind`, `candidateKind`, `evidenceLabels`, and
  `authorityLevel` are not V2 `selectedSource`.
- `pass_2r_biometric_recovery` output may be retained as an
  `enrichment_only_candidate`, but it remains review-only by default.
- A Creative Draft or pass_2r candidate must not write `selectedValue`,
  `approvedPrompt`, `legacyFields`, or production prompt inputs unless a later
  explicit user approval flow routes the edited value through V2
  `manual_override`.
- `acceptedSlotDerived`, `sourcePass`, `sourceKind`, and `sourceBackedAxes` are
  V2 authority gate metadata, not Creative Draft promotion states.

## evidenceSupport와 evidenceLabels

`evidenceSupport` 허용값:

- `direct`
- `indirect`
- `none`
- `mixed`

의미:

- `direct`: 대본에 직접 표현된 시각 단서
- `indirect`: 맥락상 유용하지만 직접 외형 근거는 아님
- `none`: 창작/디자인 기본값
- `mixed`: 직접 근거와 창작 보강이 섞임

`basedOn.factualEvidenceKeys`는 V2 evidence store의 읽기 전용 참조다.

- Creative Draft가 V2 evidence store에 값을 쓰면 안 된다.
- Creative Draft가 참조한 evidence key는 후보 설명과 감사 추적에만 사용한다.
- 이 참조가 있다고 해서 Creative Draft가 factual authority가 되는 것은 아니다.

`evidenceLabels` 권장값:

- `factual_reference_used`
- `detected_state_used`
- `design_default`
- `style_default`
- `concept_draft`
- `non_factual_context`
- `design_brief_only`
- `review_only`
- `weak_candidate`
- `enrichment_only`
- `contrastive_design`
- `relation_hint_used`

`design_brief_only` 정의:

- production truth가 아니라 AI 초안 생성 입력으로만 쓰이는 맥락 힌트
- biometric fact inference, age classification, legacy derivation에는 사용 금지
- 구현자가 혼동할 경우 `non_factual_context`와 함께 항상 병기한다.

## relation/role/name 사용 원칙

기존 V2 원칙은 유지한다.

- `언니`, `누나`, `older sister`, `older sibling`, 이름, 역할명은 biometric fact가 아니다.
- relation/role/name은 age, maturity, face, body, appearance authority로 들어가면 안 된다.

Creative Draft에서만 제한적으로 사용할 수 있다.

허용 위치:

```json
{
  "basedOn": {
    "contextHintKeys": ["narrative_role_hint:older_sister"]
  },
  "evidenceLabels": ["non_factual_context", "design_brief_only", "relation_hint_used"],
  "prohibitedUsage": ["biometric_fact_inference", "age_classification"]
}
```

허용 방식:

- 디자인 브리프의 soft context로만 사용
- “언니이므로 adult” 같은 직접 변환 금지
- “관계상 조금 더 차분한 styling draft 후보” 같은 non-factual design hint만 허용

UI 문구:

- “관계/역할 표현을 참고한 AI 디자인 초안입니다. 대본의 외형 사실로 저장되지 않습니다.”

## biometric creative draft 최소 축

Creative Draft는 authority보다 느슨할 수 있지만, A-tier 주연 후보는 너무 빈약하면 유용하지 않다.

권장 슬롯:

- `faceShape`
- `jawAndChin`
- `featureLayout`
- `eyeShapeAndSpacing`
- `noseMouthStructure`
- `bodyProportion`
- `overallSilhouette`
- `distinctiveMarkers`

A-tier 권장:

- 최소 3개 이상 슬롯을 가진 후보를 우선 생성
- 후보 간 shape family 또는 feature layout 차이를 둔다
- 같은 얼굴 템플릿 반복 금지

B/C-tier 권장:

- silhouette + 1~2개 facial marker 정도의 더 얇은 후보 허용
- 단, production authority로 자동 승격하지 않는다

## styling creative draft 최소 축

권장 슬롯:

- `hair`
- `garmentSilhouette`
- `palette`
- `invariantDesignNote`
- `surfaceDetailDensity`
- `removableLayerNotes`
- `activationReadyVariantNotes`

A-tier 권장:

- hair + garment/silhouette + palette 또는 invariant 중 최소 2개 이상을 가진 후보를 우선 표시
- palette/invariant가 없으면 `eligibleForApproval = false`

약한 후보 처리:

- `sleeveless dress` 단독은 approved 금지
- 하지만 장르/톤과 충돌하지 않으면 `weak_hint_candidate`로 보존 가능
- 기본 카드에는 접힌 “추가 아이디어” 또는 “AI 초안” 섹션에서 표시

## pass cache 후보 보존 규칙

문제:

- pass cache에는 후보가 있었지만 최종 `reviewDisplay` / `candidateDisplay`에 남지 않는 경우가 있었다.

원칙:

- pass cache는 raw/debug다.
- UI에 보여줄 가치가 있는 후보는 `characterSheetCreativeDrafts`로 복사해 보존한다.
- 복사된 후보도 authority가 아니다.

보존 대상:

- `pass_1a_character_evidence.recurringDefaultCandidates`
- `pass_1a_character_evidence.removableLayerCandidates`
- `pass_2_character_synthesis.base_styling_core_en`
- `pass_2_character_synthesis.biometric_description_en`
- `pass_2r_biometric_recovery` 결과
- contrastive recovery 결과

보존 제외 대상:

- 파싱 오류 문자열
- 명백한 비캐릭터/소품 오염
- relation/role을 biometric fact로 직접 바꾼 문구
- state phrase only 후보
- 프로젝트 톤과 명백히 충돌하는 후보

## reviewDisplay / candidateDisplay와의 관계

기존 `characterSheetAuthorityV2.diagnostics.reviewDisplay` / `candidateDisplay`는 authority decision 주변의 표시 보조 채널이다.

`characterSheetCreativeDrafts`는 별도 후보 저장소다.

역할 구분:

- `approvedPrompt`: production prompt용 approved 값
- `legacyFields`: approved 값에서만 파생
- `reviewDisplay`: 현재 authority decision의 review 표시값
- `candidateDisplay`: 현재 authority decision의 후보 표시값
- `characterSheetCreativeDrafts`: 다중 AI 창작 후보 저장소

금지:

- `characterSheetCreativeDrafts`를 `reviewDisplay`처럼 단일 문자열로 납작하게 저장 금지
- `reviewDisplay`가 비었다고 Creative Draft를 자동으로 selectedValue로 복사 금지
- Creative Draft를 legacy field로 직렬화 금지

허용:

- Step3 카드 UI에서 authority 값이 비어 있을 때 “AI 디자인 초안” 섹션으로 Creative Draft를 별도 표시
- 편집 모달에서 사용자가 초안을 눌러 편집 필드에 복사
- 사용자가 저장을 누르면 그때 `manual_override`로 V2 authority에 반영

Step3 카드 렌더링 우선순위:

1. V2 authority의 `selectedValue` 또는 approved display
2. V2 authority의 `reviewDisplay` / `candidateDisplay`
3. `characterSheetCreativeDrafts`의 별도 `AI 디자인 초안` 섹션

중요:

- Creative Draft 섹션은 authority 표시 영역과 같은 카드 슬롯을 공유하지 않는다.
- 빈 authority 자리에 Creative Draft 값을 마치 공식값처럼 채워 넣는 시각 연출은 금지한다.
- Creative Draft는 항상 별도 제목, 배지, 경고 문구를 가진 UI 블록으로 표시한다.

`primaryReviewCandidateId` 선정 기본 규칙:

1. `candidateStatus = review_only`
2. `eligibleForApproval = true` 후보 우선
3. `strength`가 높은 후보 우선
4. `detailLevel`이 높은 후보 우선
5. 동일 canonical label 중복은 최신/고품질 후보 하나만 우선
6. 그래도 동률이면 최신 후보 우선

`fullCharacter` 후보의 `primaryReviewCandidateId` 선정:

- biometric slot 채움 수와 styling slot 채움 수를 합산한 detail score를 우선 사용한다.
- 그 다음 `strength`, `eligibleForApproval`, 최신성 순으로 정렬한다.
- 이 규칙은 UI 표시 우선순위일 뿐 authority 승격 기준이 아니다.

이 값은 UI 우선 표시용이며 authority 선택이 아니다.

## 승격 규칙

사용자가 Creative Draft를 승인할 때:

1. 후보 값을 편집 가능 상태로 보여준다.
2. 사용자가 명시적으로 “이 초안을 공식 설정으로 사용” 또는 저장 액션을 한다.
3. V2 manual override 경로로 복사한다.
4. V2 decision 결과:
   - `selectedSource = manual_override`
   - `lifecycle = approved` 또는 품질 미달 시 `needs_review`
   - `selectedValue = 사용자가 승인/편집한 값`
5. Creative Draft 후보:
   - `candidateStatus = promoted`
   - `promotedAt`
   - `promotedBy`
   - `approvedAuthoritySnapshot`

승격 원자성:

- 승격 트랜잭션은 아래 두 작업을 단일 저장 단위로 수행해야 한다.
- (a) V2 `selectedSource` / `selectedValue` / `lifecycle` 쓰기
- (b) Creative Draft `candidateStatus = promoted` 및 스냅샷 쓰기
- 어느 한쪽이 실패하면 둘 다 롤백한다.
- 이 원자성은 load/save 레이어 또는 공통 save helper에서 보장한다.

메타데이터:

```json
{
  "approvedFromCreativeDraftId": "sty_pass2_001",
  "approvedFromCreativeDraftKind": "pass_retained_candidate",
  "approvedFromCreativeDraftSourcePass": "pass_2_character_synthesis"
}
```

중요:

- `selectedSource = user_approved_ai_draft` 금지
- `selectedSource = author_intent`로 자동 변환 금지
- 사용자가 직접 썼거나 편집/승인한 UI 값은 `manual_override`가 가장 안전하다.

`fullCharacter` 후보 승인:

- `fullCharacter` 후보는 biometric + styling을 함께 보는 UI 프리뷰용 묶음이다.
- 승인 시 사용자는 아래 중 하나를 선택해야 한다.
- biometric만 승인
- styling만 승인
- biometric과 styling 둘 다 승인
- 시스템은 선택된 projection에만 각각 V2 `manual_override`를 기록한다.
- 부분 승인 시 선택되지 않은 projection은 변경하지 않는다.
- 부분 승인도 해당 projection 쓰기와 Creative Draft 상태 업데이트를 원자적으로 처리한다.
- 둘 다 승인하는 경우 두 projection 쓰기와 Creative Draft 상태 업데이트를 원자적으로 처리한다.

## Manual Edit / Render Override Boundary

사용자 수정은 두 종류로 구분한다.

### 1. Authority Edit

Authority Edit은 캐릭터의 공식 설정을 바꾸는 수정이다.

발생 예:

- Step3 캐릭터 시트의 biometric/styling 값을 사용자가 직접 수정
- Creative Draft를 편집 후 공식 설정으로 저장
- AI 초안을 명시적으로 승인

처리:

- V2 authority에 반영
- `selectedSource = manual_override`
- V2 quality gate를 통과하면 `lifecycle = approved`
- 통과하지 못하면 `lifecycle = needs_review`
- `editedFromSource`, `approvedFromCreativeDraftId`, `approvedFromCreativeDraftKind` 같은 메타데이터를 남긴다.

### 2. Render-only Override

Render-only Override는 이번 이미지 렌더에만 적용되는 수정이다.

발생 예:

- Step5 이미지 생성 직전 사용자가 프롬프트 문장을 직접 고침
- 특정 컷에서만 분위기, 카메라, 일시 상태, 장면 연출을 바꿈
- 캐릭터 공식 설정이 아니라 이번 렌더 결과만 조정함

처리:

- `characterSheetAuthorityV2`를 변경하지 않는다.
- `selectedValue`를 변경하지 않는다.
- `legacyFields`를 변경하지 않는다.
- `characterSheetCreativeDrafts`를 자동 변경하지 않는다.
- `sceneRenderOverrides` 또는 `renderSessionOverrides` 같은 별도 위치에 저장한다.
- 다음 Step3 rerun의 prior authority seed로 사용 금지.
- render history나 audit log에는 저장 가능하지만 canonical character truth로 역류 금지.

핵심:

- “엘라의 기본 머리를 짧게 바꿈”은 Authority Edit일 수 있다.
- “이번 컷만 바람에 머리가 흐트러진 느낌”은 Render-only Override다.
- 두 경로를 섞으면 캐릭터 시트가 렌더 프롬프트에 의해 오염된다.

## 모델 중립성 원칙

현재 코드 기준:

- 텍스트/구조화 생성: Gemini 2.5 Flash
- 이미지 생성: Gemini 계열 flash image preview

하지만 스키마는 특정 이미지 모델에 종속되면 안 된다.

원칙:

1. `characterSheetAuthorityV2`, `characterSheetCreativeDrafts`, variants, places, props의 **구조**는 특정 이미지 모델에 종속되지 않는다.
2. Gemini / OpenAI / 기타 이미지 모델 차이는 Step5 provider adapter에서만 처리한다.
3. Creative Draft는 Gemini 프롬프트나 OpenAI 프롬프트 문장으로 저장하지 않는다.
4. Creative Draft는 structured slots + review summary를 저장한다.
5. provider-specific prompt는 transient render artifact다.
6. provider-specific revised prompt는 production truth가 아니다.

모델명 기록 정책:

- `sourceModel` 같은 메타데이터 필드에 생성 당시 사용된 모델명을 기록하는 것은 허용한다.
- 이는 감사/재현용 메타데이터다.
- provider 분기 로직의 저장 계약으로 쓰면 안 된다.

## Step5 Render Package와 provider adapter

Step5는 모델 중립 `renderPackage`를 만든다.

권장 구조:

```json
{
  "characterIdentityAnchors": {},
  "characterStyling": {},
  "baseAppearance": {},
  "removableLayers": [],
  "activationReadyVariant": null,
  "sceneState": {},
  "placeState": {},
  "propState": {},
  "referenceImageBindings": [],
  "avoidRules": []
}
```

Creative Draft는 renderPackage에 기본 포함하지 않는다.

- production provider adapter는 Creative Draft를 읽지 않는다.
- 승인 전 초안을 시각적으로 시험하는 별도 preview 기능을 만들 경우에도, 그 경로는 production renderPackage와 분리한다.
- provider adapter가 Creative Draft를 prompt에 섞으면 실패다.

provider adapter:

- `GeminiImageProvider`
- `OpenAIImageProvider`

adapter 책임:

- renderPackage를 provider별 prompt/API call로 변환
- reference image 전달 형식 변환
- size/quality/format/options 변환
- 응답 이미지 파싱
- provider-specific revised prompt/log 저장

adapter가 하면 안 되는 것:

- `selectedValue` 변경
- `lifecycle` 변경
- `legacyFields` 변경
- Creative Draft를 자동 approved로 승격

## Gemini / OpenAI 전환 가능성

Gemini 기본 provider를 유지한다.

OpenAI `gpt-image-2` 같은 이미지 provider는 나중에 추가 가능하도록 설계한다.

따라서 지금 구현은 아래처럼 provider 중립 함수를 목표로 한다.

```js
generateSceneImage({
  provider: 'gemini',
  renderPackage,
  referenceImages,
})
```

나중에:

```js
generateSceneImage({
  provider: 'openai',
  renderPackage,
  referenceImages,
})
```

중요:

- provider는 Step5 이후의 렌더링 선택이다.
- Step3 authority / creative draft 스키마는 provider와 독립이다.
- OpenAI가 더 좋은 결과를 내더라도 Step3 truth schema를 바꾸지 않아야 한다.

## UI 표시 규칙

Step3 카드:

- approved authority가 있으면 기존처럼 표시
- authority가 없고 Creative Draft가 있으면 별도 섹션 표시
- 섹션 제목: `AI 디자인 초안`
- 배지: `대본 비근거`, `검토 필요`, `공식 설정 아님`

추천 문구:

- “대본에 직접 근거가 없는 AI 디자인 초안입니다.”
- “공식 설정으로 쓰려면 직접 승인하거나 편집 후 저장하세요.”
- “이 값은 아직 프롬프트/레거시 필드에 반영되지 않습니다.”

기본 노출:

- A-tier에서 authority가 비어 있으면 상위 1~3개 후보 표시
- weak 후보는 접힌 “추가 아이디어”에 표시
- `eligibleForApproval = false` 후보는 “승인” 버튼 숨김 또는 비활성화

## 승인 전 누수 금지 테스트

반드시 추가할 테스트:

1. Creative Draft만 있고 V2 authority가 비어 있으면 `approvedPrompt`는 비어야 한다.
2. Creative Draft만 있고 V2 authority가 비어 있으면 `legacyFields`는 비어야 한다.
3. Creative Draft는 Step5 production prompt에 자동 포함되지 않아야 한다.
4. Creative Draft는 Step3 review UI에 별도 섹션으로 표시될 수 있어야 한다.
5. `sleeveless dress`는 Creative Draft weak 후보로 보존되지만 approved styling이 되면 안 된다.
6. `pass_2r_biometric_recovery`는 Creative Draft 후보로 보존될 수 있지만 biometric fact가 되면 안 된다.
7. relation hint 기반 후보는 `non_factual_context` 라벨을 가져야 한다.
8. relation hint 기반 후보는 age/maturity selectedValue를 만들면 안 된다.
9. 사용자가 Creative Draft를 승인하면 `selectedSource = manual_override`가 되어야 한다.
10. 사용자가 승인한 후보는 `approvedFromCreativeDraftId`를 남겨야 한다.
11. `selectedSource = user_approved_ai_draft`는 등장하면 실패해야 한다.
12. provider adapter는 authority field를 변경하지 않아야 한다.
13. Gemini provider와 OpenAI provider는 같은 renderPackage를 입력으로 받을 수 있어야 한다.
14. 같은 `sourceScriptHash`와 같은 canonical label에서 중복 후보가 무제한 생성되면 실패해야 한다.
15. `fullCharacter` 후보 승인 시 선택한 projection만 V2 `manual_override`가 되어야 한다.
16. biometric+styling 동시 승인 시 두 projection 쓰기와 Creative Draft `promoted` 상태 업데이트가 원자적으로 처리되어야 한다.
17. 승격 중 일부 쓰기 실패 시 V2 authority와 Creative Draft 상태가 모두 롤백되어야 한다.
18. Render-only Override는 `selectedValue`, `legacyFields`, `characterSheetCreativeDrafts`를 변경하면 실패해야 한다.
19. `sourceScriptHash`가 현재 대본과 다른 non-promoted 후보는 `eligibleForApproval = false`가 되어야 한다.

## 구현 순서

1. 이 문서의 스키마를 기준으로 타입/유틸 작성
2. pass cache에서 Creative Draft 후보 수집 함수 작성
3. 후보 dedupe / ranking / eligibility 평가
4. `characterSheetCreativeDrafts` 저장 연결
5. App load/save에서 stateful 보존
6. Step3 UI에 별도 “AI 디자인 초안” 섹션 추가
7. Step5 production prompt 누수 방지 테스트
8. manual override promotion 경로 연결
9. 승격 원자성 테스트
10. provider-neutral renderPackage 분리
11. Gemini provider 현행 연결
12. OpenAI provider는 추후 별도 단계로 추가

## 이번 단계에서 하지 않을 것

- OpenAI provider 즉시 구현
- Step5 전면 재작성
- selectedSource 카탈로그 확장
- enterprise approval workflow 구현
- Creative Draft를 자동으로 approved 처리
- relation/role 기반 biometric 추론 부활
- legacy field에 AI 초안 저장

## 핵심 불변 조건

아래 조건이 깨지면 실패다.

1. Creative Draft는 공식 truth가 아니다.
2. Creative Draft는 `selectedValue`가 아니다.
3. Creative Draft는 `approvedPrompt`가 아니다.
4. Creative Draft는 `legacyFields`가 아니다.
5. Creative Draft는 production prompt에 자동 포함되지 않는다.
6. Creative Draft는 UI review/edit에서만 보인다.
7. 사용자의 명시적 승인 없이는 Creative Draft가 V2 authority가 될 수 없다.
8. 승인 시 `selectedSource = manual_override`를 사용한다.
9. `selectedSource = user_approved_ai_draft`를 신설하지 않는다.
10. provider-specific prompt는 truth가 아니다.
