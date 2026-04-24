# you asked

아래 문서를 검수해주세요.

문서 목적:
이 문서는 Step3 Character Sheet Authority V2 위에, 대본에 외형 근거가 부족할 때 사용할 AI 창작 초안 계층을 추가하기 위한 단일 스키마 계약입니다.

중요:
- 새 구현을 제안하기 전에, 먼저 문서의 충돌/누락/모호성을 검토해주세요.
- 이 문서는 기존 V2 authority 계약을 대체하지 않습니다.
- V2 authority의 selectedSource / selectedValue / lifecycle 계약은 유지되어야 합니다.
- Creative Draft는 공식 truth가 아니라 review/edit UI용 non-canonical 후보입니다.
- Gemini 기본 사용은 유지하되, 나중에 OpenAI gpt-image-2 같은 provider를 붙일 수 있도록 모델 중립성을 남기는 것이 목표입니다.

반드시 기준으로 삼을 기존 원칙:
1. selectedSource 카탈로그는 V2 계약을 따른다.
   - author_intent
   - detected_state
   - manual_override
   - trusted_prior
   - projected
   - legacy_derived
2. user_approved_ai_draft, concept_draft, design_default, style_default를 selectedSource 값으로 추가하면 안 된다.
3. AI 초안을 사용자가 승인하면 selectedSource=manual_override가 되어야 한다.
4. approvedFromCreativeDraftId 같은 메타데이터로 초안 출처를 남기는 것은 허용된다.
5. Creative Draft는 selectedValue, approvedPrompt, legacyFields, Step5 production prompt로 자동 유입되면 안 된다.
6. relation/role/name은 biometric fact로 쓰면 안 된다.
7. relation/role/name은 creative draft 생성용 non_factual_context 또는 design_brief_only 힌트로만 제한적으로 사용할 수 있다.
8. canonical label은 dedupe/grouping/control/adapter binding용이지 detail-rich text의 대체물이 아니다.
9. Base Appearance / Removable Layer / Activation-ready Variant 경계는 유지되어야 한다.
10. live app output이 테스트/보고보다 상위 truth다.

검수 대상 문서:
reference docs/Step3 Creative Drafts Single Schema Contract.md

검수 방식:
아래 항목별로 검토해주세요.

1. V2 authority 계약과 충돌하는 부분이 있는가?
   - selectedSource 확장 위험
   - lifecycle 혼선
   - materializer 경계 침범
   - legacyFields 역류 위험

2. A~E 리서치 통합에서 빠진 핵심이 있는가?
   - design_candidates / creativeDrafts / concept_draft 통합이 타당한가?
   - design_default / style_default 처리 위치가 맞는가?
   - pass cache 후보 보존 구조가 충분한가?
   - weak candidate 처리 규칙이 충분한가?
   - promotion 규칙이 안전한가?

3. 구현자가 헷갈릴 수 있는 모호한 표현이 있는가?
   - “reviewDisplay”와 “characterSheetCreativeDrafts” 관계
   - “eligibleForApproval” 의미
   - “authorityLevel” 의미
   - “candidateStatus”와 V2 lifecycle의 차이
   - “manual_override” 승격 조건

4. OpenAI/Gemini provider 중립성 조항이 적절한가?
   - Step3 schema가 provider-specific prompt에 묶이지 않는가?
   - Step5 renderPackage / provider adapter 분리가 충분한가?
   - gpt-image-2 도입 가능성을 열어두되, 지금 구현 범위를 과도하게 키우지 않는가?

5. 테스트 계획에 빠진 항목이 있는가?
   - Creative Draft가 approvedPrompt로 새지 않는 테스트
   - Creative Draft가 legacyFields로 새지 않는 테스트
   - Step5 production prompt 누수 방지 테스트
   - relation hint가 biometric fact로 승격되지 않는 테스트
   - user_approved_ai_draft가 selectedSource로 등장하면 실패하는 테스트
   - provider adapter가 authority field를 변경하지 않는 테스트

6. 실제 구현 순서가 안전한가?
   - 먼저 스키마/유틸
   - 후보 수집
   - 저장/로드 보존
   - UI 표시
   - promotion
   - Step5 provider 중립화
   이 순서가 맞는지 검토해주세요.

보고 형식:
아래 형식으로 답해주세요.

1. 총평
- 승인 가능 / 수정 필요 / 재작성 필요 중 하나로 판정

2. 치명적 충돌
- 있으면 반드시 구체적으로 지적
- 없으면 “없음”이라고 명시

3. 구현 전 반드시 수정해야 할 문장/조항
- 문서 내 해당 문장 요약
- 왜 위험한지
- 어떻게 바꿀지

4. 누락된 계약
- 빠진 필드/테스트/금지사항/상태 전이

5. 모호한 용어
- 구현자가 다르게 해석할 수 있는 표현

6. 좋은 점
- 유지해야 할 설계 결정

7. 최종 권고
- 지금 문서를 기준으로 구현 지시를 내려도 되는지
- 아니면 어떤 패치 후에 구현해야 하는지

중요:
- 새 기능 아이디어를 무작정 추가하지 말고, 현재 문서의 안정성 검토에 집중해주세요.
- V2 authority 경계를 약화시키는 제안은 하지 마세요.
- “사용자 경험상 좋아 보이니 Creative Draft를 prompt에 넣자” 같은 제안은 금지입니다. production prompt 반영은 명시적 승인 이후만 허용됩니다.

---

# claude response

검수를 시작하기 전에, 실제 검수 대상 문서를 먼저 열어 확인하겠습니다. 업로드된 파일 경로는 프롬프트 본문이 아니라 별도 파일이므로 읽어와야 정확한 검수가 가능합니다.

문서를 검토했습니다. 사용자 지침대로 V2 authority 경계 침범 여부, A~E 리서치 통합의 안정성, 모호성을 중심으로 분석적/비판적으로 검수하겠습니다.

---

## 1. 총평

**수정 필요 (조건부 승인 가능)**

- 전반적으로 V2 authority 경계를 지키려는 의도와 방어 계약(`blockedFromAuthority`, `prohibitedUsage`, `authorityLevel=non_canonical`)은 튼튼하게 설계되어 있음.
- 단, 몇 군데에서 **계약 표현의 모호성**과 **lifecycle/상태 전이 누락**이 있어, 구현자가 해석 여지로 경계를 약화시킬 위험이 있음.
- 치명적 충돌은 없고, **문장 수준 패치 6~8건 + 테스트 2~3건 추가**로 구현 착수 가능한 상태.

---

## 2. 치명적 충돌

**없음.**

선언적 금지 조항(§62, §250~253, §410~413, §609~622)이 중복 방어선으로 깔려 있어, 단 한 문장이 어긋나도 다른 문장이 잡아낼 수 있는 구조. V2 `selectedSource` 카탈로그 확장 금지, `manual_override` 승격 단일 경로, `blockedFromAuthority` 플래그가 일관됨.

단, 아래 "모호 표현"들이 방치되면 구현 과정에서 치명적 충돌로 **전환될** 가능성이 있음.

---

## 3. 구현 전 반드시 수정해야 할 문장/조항

### 3-1. L43 ― 수동태 오류로 의미가 뒤집힘

> "Creative Draft가 사람이 명시적으로 승인될 때만 V2의 `manual_override` 경로로 복사된다."

**위험**: "사람이 승인될 때"는 문법적으로 주어-목적어가 뒤엉킨 표현. 구현자가 "사람이 승인한 경우"로 읽을 수도 있지만, "사람이 (시스템에 의해) 승인된 경우" 같은 엉뚱한 해석 여지도 있음. 계약 문서에서 허용되지 않음.

**수정 제안**:
> "사람이 Creative Draft를 명시적으로 승인할 때만, 그 값이 V2의 `manual_override` 경로로 복사된다."

---

### 3-2. L170~186 ― `candidateStatus` 상태 전이 규칙 누락

현재 허용값 4개(`draft`, `review_only`, `promoted`, `retired`)만 나열되어 있고, **전이 규칙(어떤 상태에서 어떤 상태로 갈 수 있는가)**이 없음.

**위험**:
- `promoted` → `retired`로 되돌리면 V2 authority는 어떻게 되는가? (unapprove 경로 부재)
- `retired` → `review_only`로 되살릴 수 있는가?
- `promoted` 상태인 후보를 재편집/재승인할 때 새 candidate를 만드는가, 기존 것을 업데이트하는가?

**수정 제안**: 아래 전이표 추가.

```
draft → review_only        (정리 후)
review_only → promoted     (사용자 승인 시, V2 manual_override 동반)
review_only → retired      (사용자 거부 또는 TTL 만료)
promoted → retired         (단, V2 authority를 retire하지는 않음 — 스냅샷만 retire)
retired → (terminal)       (되살리지 않음. 필요 시 새 candidate 생성)
draft → retired            (수집 단계에서 필터 탈락)
```

그리고 명시: **"V2 authority를 되돌리는(unapprove) 경로는 이 계약의 범위가 아니다. V2 lifecycle 자체의 책임이다."**

---

### 3-3. L199~207 ― `eligibleForApproval`과 "승인" UI 동작의 이중 게이트 관계 불명확

현재:
- `eligibleForApproval = true` → "승인 버튼을 보여도 됨"
- `eligibleForApproval = false` → "승인 버튼 숨김 또는 비활성화"

**위험**: "`eligibleForApproval=false` 후보를 사용자가 편집 모달에서 열어 편집한 뒤 저장하면 어떻게 되는가?"가 정의되지 않음. 두 가지 해석이 가능함:
1. 편집 후에는 사용자가 직접 쓴 값이므로 `manual_override`로 저장해도 된다.
2. 원본 후보가 `ineligible`이었으므로 저장 자체를 막아야 한다.

실무적으로는 **(1)이 정답**이지만 문서가 이를 명시하지 않음.

**수정 제안**: 아래 조항 추가.
> "`eligibleForApproval = false` 후보라도 사용자가 편집 모달에서 직접 값을 편집하여 저장하면, 그 결과는 `manual_override`로 저장된다. 이때 `approvedFromCreativeDraftId`는 남기되, `approvedAuthoritySnapshot`에는 **편집 후 값**을 기록하고, 원본 후보의 빈약성은 V2 `lifecycle = needs_review`로 표현한다."

---

### 3-4. L432~436 ― 승격 시 Creative Draft 쪽 상태 업데이트의 atomicity 보장 부재

```
5. Creative Draft 후보:
   - candidateStatus = promoted
   - promotedAt
   - promotedBy
   - approvedAuthoritySnapshot
```

**위험**: V2 `manual_override` 쓰기와 Creative Draft `promoted` 표시가 **비원자적**으로 실행되면, "V2는 approved인데 Creative Draft는 여전히 review_only"거나 반대 상태가 발생할 수 있음. 이는 진단/감사 추적을 깨뜨림.

**수정 제안**: 아래 조항 추가.
> "승격 트랜잭션은 (a) V2 `selectedSource/selectedValue/lifecycle` 쓰기, (b) Creative Draft `candidateStatus=promoted` 및 스냅샷 쓰기 두 작업을 단일 저장 단위로 수행해야 한다. 어느 한쪽이 실패하면 둘 다 롤백한다. 이 원자성은 load/save 레이어에서 보장한다."

---

### 3-5. L395~419 ― `reviewDisplay`와 Creative Draft의 "동시 표시" 충돌 규칙 없음

현재는 역할 구분만 나열되어 있고, **두 채널이 동시에 값을 가질 때 UI가 무엇을 우선하는가**가 불명확.

**위험**: 개발자가 "authority 값이 있으면 `reviewDisplay` 사용, 없으면 Creative Draft 사용" 정도로 자의적 결정할 수 있음. 이 결정이 파편화되면 Step3 카드별로 다른 규칙이 섞여 들어감.

**수정 제안**: 아래 우선순위 명시.
> "Step3 카드 렌더링 우선순위:
> 1. V2 authority의 `selectedValue` (approved / needs_review 포함) — 주 영역
> 2. V2 authority의 `reviewDisplay` / `candidateDisplay` — authority decision 보조 표시
> 3. `characterSheetCreativeDrafts` — 별도 'AI 디자인 초안' 섹션 (authority 영역과 물리적으로 분리된 UI 블록)
> 
> Creative Draft 섹션은 authority 영역과 **같은 카드 슬롯을 공유하지 않는다**. 빈 authority 자리에 Creative Draft 값을 시각적으로 채우는 연출 금지."

---

### 3-6. L98~101, L114 ― `fullCharacter` 후보의 ambiguity

`fullCharacter.candidates[]`가 "biometric + styling 묶음"이라고 되어 있는데, 승격 시 동작이 정의 안 됨.

**위험**: 사용자가 `fullCharacter` 후보 1개를 승인하면, V2에서는 biometric과 styling 두 projection에 **동시에 manual_override**가 기록되어야 하는가? 부분 승인(biometric만)은 가능한가?

**수정 제안**:
> "`fullCharacter` 후보는 UI 프리뷰용 묶음이다. 승인 시 사용자는 (a) biometric만, (b) styling만, (c) 둘 다 중 하나를 선택해야 한다. 시스템은 묶음을 자동으로 분해하여 해당 projection에 각각 `manual_override`로 기록한다. 부분 승인 시 다른 projection은 변경되지 않는다."

만약 부분 승인을 지원하지 않을 계획이라면 "`fullCharacter` 승인은 biometric과 styling 두 projection을 원자적으로 함께 manual_override한다"로 고정해야 함.

---

### 3-7. L461~470 ― 모델 중립성 원칙 중 "저장 계약" 문구 애매

> "특정 이미지 모델명을 저장 계약으로 삼지 않는다."

**위험**: "모델명을 키로 쓰지 마라"인지, "모델명을 아예 저장하지 마라"인지 불분명. 현재 후보 레코드 스키마에는 `sourceModel: "gemini-2.5-flash"`가 있음(L131). 이는 **메타데이터로서의 모델명**인데, 위 문구와 표면상 충돌하는 것처럼 보임.

**수정 제안**:
> "스키마의 **구조**(필드명, 필수성, 타입)는 특정 이미지 모델에 종속되지 않는다. 단, `sourceModel` 같은 메타데이터 필드에 생성 당시 사용된 모델명을 기록하는 것은 허용된다. 이는 감사/재현용이며 provider 분기 로직의 입력으로 쓰이지 않는다."

---

### 3-8. L490 ― `creativeDraftPreview: null`이 renderPackage에 왜 있는지 근거 없음

renderPackage 구조에 `creativeDraftPreview` 필드가 있음. 그런데 §569 테스트 3은 "Creative Draft는 Step5 production prompt에 자동 포함되지 않아야 한다"고 명시함.

**위험**: 필드가 존재한다는 사실만으로 "Step5가 Creative Draft를 끌어 쓰는 경로가 열려 있다"는 해석 여지 생김. "preview"라는 이름도 오해 유발 (production에 쓰이는 것 아닌가?).

**수정 제안**: 둘 중 하나 선택.
1. `creativeDraftPreview` 필드를 **삭제**한다. renderPackage는 provider 어댑터 입력이므로 production 경로에 있음. Creative Draft는 여기 들어갈 이유가 없음.
2. 유지한다면 **아래 주석 명시**: "이 필드는 비-렌더 경로(예: 디버그 오버레이, 승인 전 미리보기 UI)에서만 읽힌다. provider adapter는 이 필드를 **반드시 무시**해야 하며, prompt 직렬화에 포함하지 않는다."

**1번을 강력 권고**. 계약 문서 원칙상 "필드 존재 = 잠재적 누수 경로"이므로 애초에 없애는 것이 안전함.

---

## 4. 누락된 계약

### 4-1. sourceScriptHash 불일치 시 동작
L88에 `sourceScriptHash`가 있지만, **"대본이 바뀌면 기존 Creative Draft는 어떻게 되는가"**가 정의 안 됨. 자동 retire? 경고 배지? 그대로 유지?

→ **권고**: "`sourceScriptHash`가 현재 script hash와 다른 promoted가 아닌 후보는 UI에서 `stale_draft` 배지로 표시하고, `eligibleForApproval`을 강제로 `false`로 다운그레이드한다. 이미 `promoted`된 후보는 V2 authority 쪽 lifecycle의 책임이므로 이 계약에서 건드리지 않는다."

### 4-2. Creative Draft 저장 크기 상한
후보가 무제한 쌓이면 저장/직렬화 비용 문제. dedupe만으로는 부족.

→ **권고**: slot별 max candidate 수(예: A-tier 10개, B/C-tier 5개), retired는 soft-cap 후 압축.

### 4-3. `basedOn.factualEvidenceKeys`가 V2 evidence와 어떻게 다른지 설명 없음
`factualEvidenceKeys`라는 이름이 "사실 증거"를 암시하는데, Creative Draft는 non-canonical이어야 함. 이 필드가 V2의 factual evidence store를 참조하는 것인지, 아니면 독자 키 공간인지 불명확.

→ **권고**: "`factualEvidenceKeys`는 V2의 evidence store에서 **읽기 전용 참조**만 한다. Creative Draft가 V2 evidence store에 쓰는 것은 금지한다." 명시.

### 4-4. 추가 필요 테스트
다음 3개가 §568~583에 빠져 있음.

- **T14**: 동일 `sourceScriptHash`에서 같은 canonical label 중복 생성 금지 (dedupe)
- **T15**: `fullCharacter` 후보 승인 시 biometric/styling 두 projection이 원자적으로 manual_override됨 (또는 부분 승인 시 한쪽만)
- **T16**: 승격 후 원본 Creative Draft의 `candidateStatus=promoted` 쓰기와 V2 쓰기가 원자적으로 함께 롤백됨 (트랜잭션 실패 시나리오)

### 4-5. `candidateStatus=retired` 사유 필드 부재
왜 retired되었는지(사용자 거부 / TTL / script hash 불일치 / dedupe 탈락) 추적 불가.

→ **권고**: `retiredReason` enum 추가.

---

## 5. 모호한 용어

| 용어 | 모호성 | 해결 방향 |
|---|---|---|
| `authorityLevel: promoted_snapshot` | "snapshot"인데 snapshot의 출처/시점이 불명확. V2 쓰기 직전인가 직후인가? | "V2 manual_override 쓰기 **직후**의 V2 selectedValue 복사본"으로 고정 |
| `strength: weak` vs `detailLevel: low` | 두 필드가 거의 같은 것을 가리키는 느낌. 직교성(orthogonality) 근거가 없음 | `strength`는 evidence 측면, `detailLevel`은 slot 채움 정도로 분리하여 각 정의를 명시 |
| `primaryReviewCandidateId` | "우선 표시 1개"인데, 선정 알고리즘 미정의. 수동인가 자동인가? | 선정 규칙 명시 (예: `eligibleForApproval=true` 중 가장 최신 → 그 다음 strength → dedupe label) |
| `pass_retained_candidate` vs `weak_hint_candidate` | `pass_retained_candidate`가 weak해지면 `weak_hint_candidate`로 재분류되는가, 이원적으로 둘 다 가지는가? | `candidateKind`는 출처, `strength`는 품질로 직교화. weak한 pass_retained도 "pass_retained + strength=weak"로 표현 |
| `enrichment_only_candidate` | "enrichment만 가능"이 무엇을 enrich하는가? biometric? styling? | 적용 대상 projection을 명시하는 `enrichesSlot` 필드 추가 고려 |
| `design_brief_only` 라벨 | "design brief에만 쓰인다"인데 design brief가 이 문서에서 정의된 적 없음 | 용어 정의 섹션 추가 또는 `non_factual_context` 하나로 통합 |

---

## 6. 좋은 점 (유지해야 할 설계 결정)

1. **Sibling 배치** (L66~78): `characterSheetCreativeDrafts`를 `characterSheetAuthorityV2` **밖에** 둔 것. 물리적 분리가 논리적 누수 방지의 첫 방어선. 유지.
2. **`prohibitedUsage` 배열** (L146~151): 후보 레코드 자체가 사용 금지 목록을 가지고 다님. 런타임 가드 포인트로 쓸 수 있어 매우 튼튼.
3. **`blockedFromAuthority` 플래그** (L105, L116): 진단 레벨에서의 2차 방어.
4. **`sourceKind`와 `selectedSource`의 명시적 분리** (L233~253): 이름공간 혼선 방지 의도가 선명.
5. **relation/role 제한 사용의 3-layer 구조** (L287~316): `basedOn.contextHintKeys` + `evidenceLabels` + `prohibitedUsage` 삼중 표식. V2의 중대한 원칙(관계어 → biometric 금지)을 Creative Draft에서도 일관되게 유지.
6. **Provider adapter의 책임 목록과 금지 목록 동시 명시** (L499~512): "adapter가 해야 할 것"과 "adapter가 해서는 안 되는 것"을 함께 적은 것은 드문 좋은 관행.
7. **승격 메타데이터** (L440~446): `approvedFromCreativeDraftId/Kind/SourcePass` 3종 세트로 출처 감사 가능.
8. **모델명의 저장 계약 독립** (L465): 유지. 단, 3-7의 문구 정리 필요.

---

## 7. 최종 권고

**현재 문서 기준으로 바로 구현 지시를 내리는 것은 권장하지 않음.**

아래 **필수 패치 6건 + 테스트 3건 추가** 후 착수.

### 필수 패치 (블로커)
- [ ] **P1**: L43 수동태 문장 수정 (§3-1)
- [ ] **P2**: `candidateStatus` 전이표 추가 (§3-2)
- [ ] **P3**: `eligibleForApproval=false` 편집 경로 정의 (§3-3)
- [ ] **P4**: 승격 atomicity 조항 추가 (§3-4)
- [ ] **P5**: authority vs Creative Draft UI 우선순위 명시 (§3-5)
- [ ] **P6**: `creativeDraftPreview` 필드 삭제 권고 (§3-8)

### 권장 패치 (non-blocker, 단 구현 전에 결정 필요)
- [ ] **P7**: `fullCharacter` 승인 분해 규칙 (§3-6)
- [ ] **P8**: 모델명 메타데이터 문구 정리 (§3-7)
- [ ] **P9**: `sourceScriptHash` 불일치 시 stale 처리 (§4-1)
- [ ] **P10**: retired 사유 필드 (§4-5)

### 테스트 보강
- [ ] **T14**: dedupe 테스트
- [ ] **T15**: fullCharacter 승격 원자성 테스트
- [ ] **T16**: 승격 트랜잭션 롤백 테스트

### 구현 순서에 대한 판단
§585~597의 구현 순서(스키마/유틸 → 후보 수집 → 저장/로드 → UI → promotion → Step5 중립화)는 **의존성 그래프상 안전함**. 유지.

단, 순서 8번(**"Step5 production prompt 누수 방지 테스트"**)은 **순서 6(UI) 직후, 순서 7(promotion) 직전**에 배치하는 것이 더 안전함. 이유: UI가 Creative Draft를 보여주기 시작한 시점부터 누수 경로가 실제로 열리기 때문에, promotion 경로가 생기기 전에 누수 테스트가 먼저 그린이어야 함. 아래와 같이 재배치 권고.

```
1. 스키마/유틸
2. pass cache → Creative Draft 수집
3. dedupe / ranking / eligibility
4. characterSheetCreativeDrafts 저장 연결
5. App load/save 보존
6. Step3 UI "AI 디자인 초안" 섹션
7. Step5 누수 방지 테스트 (빨간색으로 시작 → 그린 확인)  ← 앞당김
8. manual override promotion 경로
9. 승격 원자성 테스트
10. provider-neutral renderPackage 분리
11. Gemini provider 현행 연결
12. OpenAI provider (추후)
```

---

**검증 완료.**

(검증 방식: V2 원칙 10개에 대해 문서 각 섹션이 위반·모호·보강 중 어디에 해당하는지 1차 매핑 → 후보 레코드/상태 전이/UI 채널/Step5 경로 네 축에서 누수 시나리오를 역추적 → 지적사항마다 "구현자가 잘못 해석할 경우 어떤 V2 불변조건이 깨지는가"를 자가 검증. 치명적 충돌이 없다는 판정과, P6/P1/P2/P3이 가장 위험한 해석 틈이라는 판정에 확신 있음. 단, §4-1의 `sourceScriptHash` stale 정책은 원 설계 의도를 알지 못해 권고 수준에 그쳤고 — 이 부분은 은지 님의 결정이 필요함.)