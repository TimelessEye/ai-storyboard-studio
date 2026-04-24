# Step3 Creative Draft Generation Integrated Design

## 문서 목적

이 문서는 Step3에서 **대본 근거가 약할 때도 유의미한 캐릭터 초안을 생성**하기 위한 통합 설계 원칙을 정의한다.

이 문서는 아래 문서를 **대체하지 않는다**.

- `Step3 Character Sheet Authority Serve systerm reconstruction PLAN v4.md`
- `Step3 Authority V2 보강 원칙.md`
- `Step3 Creative Drafts Single Schema Contract.md`

역할 분리:

- V2 authority 문서: 공식 truth의 선정 / 표시 / 저장 / legacy 파생 / diagnostics 계약
- Creative Draft Single Schema Contract: 비공식 초안의 저장 위치 / 상태 / 승인 경계 / 스키마 계약
- **이 문서**: 어떤 원칙으로 초안을 생성하고, 어떤 초안을 useful draft로 보고, 어떤 초안을 버리거나 낮게 취급할지에 대한 생성 정책

핵심 목표:

- 대본에 외형 묘사가 약해도 review-worthy한 캐릭터 초안을 만든다.
- 단, 초안을 factual authority처럼 위장하지 않는다.
- 캐릭터 초안 생성은 풍부하게 하되, authority 승격은 보수적으로 유지한다.
- 동일 얼굴 붕괴(same-face syndrome), generic collapse, placeholder primary 노출을 구조적으로 막는다.
- Gemini 계열 기본 구현을 유지하되, provider 중립적 구조로 설계한다.

## 먼저 참고할 문서

- `reference docs/Step3 Creative Drafts Single Schema Contract.md`
- `reference docs/Step3 Character Sheet Authority Serve systerm reconstruction PLAN v4.md`
- `reference docs/Step3 Authority V2 보강 원칙.md`
- `reference docs/_reviews/A__업계_기본_원칙_찾기.md`
- `reference docs/_reviews/B__대본_근거가_약할_때_캐릭터를_창조하는_방법.md`
- `reference docs/_reviews/C__사실과_창조를_분리하는_설계_원칙.md`
- `reference docs/_reviews/D__좋은_캐릭터_창조_초안을_만들기_위한_최소_기준.md`
- `reference docs/_reviews/E__캐릭터_간_차별화__same-face_syndrome_방지.md`
- `reference docs/_reviews/F__승인__검토__사용자_채택_워크플로우.md`
- `reference docs/_reviews/G__생성형_이미지_파이프라인에_맞춘_질문.md`

## 최상위 원칙

### 1. 공식 truth와 창조 초안은 끝까지 분리한다

- V2 authority는 published / approved / canonical truth에 해당한다.
- Creative Draft는 review-only / exploration / non-canonical candidate에 해당한다.
- Creative Draft는 자동으로 `selectedSource` / `selectedValue` / `approvedPrompt` / `legacyFields`로 들어갈 수 없다.
- Creative Draft의 존재는 authority의 빈칸을 “공식값처럼” 덮는 근거가 아니다.

### 2. 대본 근거 부족 문제는 authority 완화가 아니라 generation 보강으로 푼다

- 대본 근거가 약하다고 해서 low-info 문구를 authority에 넣지 않는다.
- 대신 Creative Draft generation을 더 풍부하게 하고, 사용자에게 “검토 가능한 초안”을 보여준다.
- 즉, 문제 해결의 축은 `approved authority 완화`가 아니라 `useful draft generation 강화`다.

### 3. 초안은 자유롭게 많아도 되지만 primary로 보일 초안은 엄격히 고른다

- candidate pool은 넓게 유지 가능하다.
- 그러나 `primaryReviewCandidateId`는 “사용자가 볼 가치가 있는 초안”만 가리켜야 한다.
- placeholder, generic adjective only, unobserved 문구는 candidate pool에는 남아도 primary로는 노출하지 않는다.

### 4. Creative Draft는 slot-based generation이어야 한다

- 풍성한 캐릭터 초안은 단일 문장 생성보다 slot 채움 문제로 다뤄야 한다.
- biometric과 styling 모두 “어떤 축이 채워졌는지”를 기준으로 useful 여부를 판단해야 한다.

### 5. 역할 / 성격 / 장르 / 세계관은 factual evidence가 아니라 design brief input이다

- `언니`, `mentor`, `quiet child`, `comic neighbor`, `villain` 같은 값은 직접 biometric fact가 아니다.
- 하지만 Creative Draft generation에서는 `role_hint`, `temperament_hint`, `genre_visual_language`, `contrastive_cast_brief`로 사용할 수 있다.
- 이 값들은 candidate 내부의 `evidenceLabels` 또는 `basedOn.contextHintKeys`에 남기고, authority fact로 착각되지 않게 해야 한다.

### 6. Scene override와 캐릭터 identity는 분리한다

- Step3 Creative Draft는 character-level design candidate다.
- Scene-specific prompt tweak, outfit override, render-only adjustment는 별도 scene/render layer다.
- 장면에서 잠깐 바꾼 표현이 Creative Draft나 authority를 역오염시키면 안 된다.

## 레이어 구조

Step3 이후의 캐릭터 관련 구조는 아래 4층으로 본다.

### Layer 1. Factual Authority

- `characterSheetAuthorityV2`
- `characterSheetBiometricProjection`
- `characterSheetVariantProjection`
- `selectedSource`
- `selectedValue`
- `lifecycle`

의미:

- 공식 truth
- production prompt / legacy fields / approved display의 유일한 근거

### Layer 2. Creative Draft Generation

- `characterSheetCreativeDrafts`

의미:

- 대본 근거가 약하거나, design exploration이 필요한 상황에서 만들어지는 검토용 후보
- review UI에서만 직접 노출

### Layer 3. User Approval / Manual Override

- 사용자가 Creative Draft를 채택하거나 편집해 저장하면 V2의 `manual_override`로 승격
- 이때만 official truth 변경 가능

### Layer 4. Scene / Render Override

- 장면별 pose, emotion, camera, removable layer on/off, 임시 prompt tweak
- canonical character truth를 직접 바꾸지 않는 지역 상태

## Creative Draft Generation 입력 원칙

Creative Draft generation은 아래 5계열 입력을 사용한다.

### A. factual evidence

- pass_1a, pass_2, pass_2r에서 얻은 직접적인 슬롯 단서
- prior approved truth와 충돌하지 않는 기본 identity anchor

용도:

- draft의 구조 축을 채우는 가장 강한 입력

### B. detected state / synthesis leftovers

- pass synthesis가 남긴 저신뢰 candidate
- recovery/enrichment output
- variant / removable layer 관련 설명

용도:

- review-only candidate로 보존
- 단, authority와 자동 결합 금지

### C. role / temperament / narrative function hints

- 언니, mentor, rival, shy child, trickster 등

용도:

- shape language / palette family / posture / silhouette 설계에 대한 brief input
- authority fact로 직접 사용 금지

### D. genre / world / style defaults

- 동화풍, 현대 일상극, 코믹, 리얼, 동양 수채풍 등
- 프로젝트 style bible과 global visual language

용도:

- palette family, silhouette exaggeration, detail density, shape language 선택

### E. cast contrast context

- 다른 주요 캐릭터들의 dominant shape, age impression, body proportion, palette family

용도:

- same-face syndrome 방지
- lineup 분산

## Biometrics 초안 생성 기준

### 최소 생성 슬롯

Biometric Creative Draft는 아래 슬롯을 기본 단위로 생성한다.

중요:

- 아래 slot 이름은 generation 시 coverage / scoring / review 설명을 위한 **내부 카테고리**다.
- 이 문서만으로 이 slot 이름을 저장 JSON 필드명으로 승격하지 않는다.
- 저장 스키마는 `Step3 Creative Drafts Single Schema Contract.md`의 candidate 구조를 따르고, 이 slot은 필요 시 candidate 내부 `value` 또는 내부 scorer에서만 사용한다.

1. `head_shape`
- 둥근형 / 난형 / 각진형 / 역삼각형 / 긴 타원형 등

2. `face_grid`
- 눈선, 코선, 입선, 턱선의 상대 비율

3. `eye_construction`
- 눈 크기, 가로/세로 인상, 간격, 눈매 방향

4. `brow_character`
- 눈썹 두께, 아치, 각도, 눈과의 거리

5. `nose_mouth_treatment`
- 코 길이/폭, 입 폭/각도, 입의 기본 인상

6. `body_proportion`
- head count, 머리 대비 어깨/골반/다리 비율, build

7. `distinctive_markers`
- 무거운 눈꺼풀, 광대, 턱선, 볼살, 비대칭 특징 등

### useful biometric draft 최소 기준

review-worthy biometric draft는 아래 둘 중 하나를 만족해야 한다.

1. 얼굴 구조 축 2개 이상 + 체형 축 1개 이상
2. 얼굴 구조 축 3개 이상

예:

- `head_shape + eye_construction + brow_character`
- `eye_construction + nose_mouth_treatment + body_proportion`

중요 경계:

- 여기서의 useful draft 기준은 **검토할 가치가 있는가**를 판정하는 generation 기준이다.
- useful draft는 곧 approvable draft를 의미하지 않는다.
- V2 authority approval gate는 별도이며, 이 문서의 useful 판정만으로 `selectedValue` / `approvedPrompt` / `legacyFields`로 승격될 수 없다.

### primary 금지 biometric draft

아래는 candidate로는 남겨도 primary 노출 금지다.

- age-only
- adult / young adult / child 같은 maturity only
- state phrase only (`sleepy`, `just-woken-up`, `nervous face`)
- relation-derived wording only (`older sister adult impression`)
- generic adjective only (`pretty`, `handsome`, `strong-looking`, `cute`)
- 단일 feature만 있는 문구 (`thick brows` only)

## Styling 초안 생성 기준

### 최소 생성 슬롯

Styling Creative Draft는 아래 슬롯을 기본 단위로 생성한다.

중요:

- 아래 slot 이름 역시 generation 시 coverage / scoring / review 설명을 위한 **내부 카테고리**다.
- 이 문서만으로 이 slot 이름을 저장 JSON 필드명으로 승격하지 않는다.
- 저장 스키마는 `Step3 Creative Drafts Single Schema Contract.md`의 candidate 구조를 따른다.

1. `hair_axis`
- overall silhouette
- flow direction
- volume
- part / fringe / bun / braid 등 시그니처 요소

2. `garment_silhouette_axis`
- primary garment motif
- overall silhouette
- hem/shoulder/waist break
- layered or clean profile

3. `palette_family`
- warm/cool
- muted/saturated
- neutral/earth/pastel/high contrast family

4. `invariant_design_notes`
- 항상 지켜야 하는 장식, 칼라, 리본, 안경, 코트 길이, 레이스 처리 등

5. `removable_layer_notes`
- cardigan, coat, scarf 등 removable layer

6. `variant_notes`
- activation-ready variant에서만 성립하는 장면성 조합

### useful styling draft 최소 기준

review-worthy styling draft는 아래를 만족해야 한다.

- `hair_axis` 또는 `garment_silhouette_axis` 중 하나는 반드시 있어야 함
- 그리고 아래 중 하나를 추가로 만족해야 함
  - `palette_family`
  - `invariant_design_notes`
  - 충분히 구체적인 garment silhouette detail

정리:

- 최소 2축 이상
- A-tier는 가능한 한 3축을 채우는 방향

### primary 금지 styling draft

아래는 primary 노출 금지다.

문자열 placeholder 계열:

- `Styling unobserved.`
- `unknown`
- `unspecified`
- `unobserved`

카테고리 규칙 계열:

- Hair-only
- single garment noun only
- `dress` 단독
- `coat` 단독
- `sleeveless dress` 단독
- removable layer only
- palette/invariant 없이 단일 의복명만 있는 경우
- generic adjective only (`simple outfit`, `nice styling`, `cute clothes`)

## useful draft vs weak draft 판정 규칙

### useful draft

아래 조건을 동시에 많이 만족할수록 우선순위가 높다.

1. slot coverage가 2축 이상
2. silhouette / geometry / proportion 정보가 있음
3. 다른 캐릭터와 구별되는 요소가 있음
4. placeholder가 아님
5. downstream artist가 “다음 그림을 그릴 수 있는” 수준의 정보가 있음

### weak draft

아래 중 하나라도 강하게 해당하면 weak로 본다.

1. placeholder 계열
2. generic adjective only
3. single noun only
4. state phrase only
5. relation hint only
6. removable layer only
7. contrastive distinctness 없음

중요 경계:

- useful / weak 판정은 `candidateKind`나 `candidateStatus`를 새로 정의하지 않는다.
- `candidateKind`, `candidateStatus`, `authorityLevel`의 공식 의미와 허용값은 `Step3 Creative Drafts Single Schema Contract.md`를 따른다.
- 이 문서의 useful / weak 판정은 `primaryReviewCandidateId` 선택, useful scoring, diagnostics 요약에만 영향을 준다.

### usefulCandidateCount

Creative Draft diagnostics에서 기존 `candidateCount`는 그대로 재사용하고, 아래 확장 필드를 추가한다.

- `usefulCandidateCount`
- `hasUsefulPrimaryCandidate`

정의:

- `candidateCount`: slot에 존재하는 전체 candidate 수. Single Schema Contract의 기존 필드를 재사용한다.
- `usefulCandidateCount`: useful 기준을 통과한 candidate 수
- `hasUsefulPrimaryCandidate`: primary로 노출 가능한 후보가 있는지

스키마 위치:

- 이 필드는 `Step3 Creative Drafts Single Schema Contract.md`의 기본 diagnostics를 대체하지 않는다.
- 도입 시 `characterSheetCreativeDrafts.diagnostics` 또는 slot별 diagnostics 확장 필드로 명시적으로 추가한다.
- 구현 전에는 “Single Schema Contract diagnostics 확장”으로 취급한다.

## primaryReviewCandidateId 선택 규칙

`primaryReviewCandidateId`는 “가장 높은 점수”가 아니라 “가장 보여줄 가치가 있는 useful review candidate”를 가리켜야 한다.

우선순위:

1. `promoted` 또는 `retired`는 primary 후보에서 제외
2. useful draft
3. detail-rich
4. contrastive distinctness가 높은 draft
5. slot coverage가 높은 draft
6. factual anchor와 충돌이 적은 draft
7. 최신 생성 draft

강등 규칙:

- placeholder 계열은 자동 강등
- relation hint only는 자동 강등
- enrichment only인데 fragment 수준이면 강등
- `Styling unobserved.` 같은 문구는 candidate pool에는 남겨도 primary 금지

primary가 없을 때:

- `No useful creative draft candidate for this slot.` 형태로 표시
- candidateCount와 diagnostics는 유지

## same-face syndrome 방지 규칙

주요 캐릭터, 특히 A-tier는 cast contrast를 기준으로 생성해야 한다.

### contrast 축

1. `face_shape_family`
2. `eye_shape_family`
3. `brow_character`
4. `body_proportion_family`
5. `dominant_shape_family`
6. `silhouette_family`
7. `palette_family`
8. `age_impression`

참고:

- 위 contrast 축은 구현용 고정 enum을 이 문서에서 완결 정의하지 않는다.
- `face_shape_family`, `eye_shape_family`, `dominant_shape_family`, `silhouette_family`의 세부 taxonomy는 구현 시 별도 enum/reference table로 정의하거나 기존 style bible taxonomy를 따른다.
- `age_impression`은 factual evidence 또는 design brief에서만 파생하며, relation / role / name 텍스트에서 추론하지 않는다.
- 이 문서의 목적은 “어떤 축을 분산시켜야 하는가”를 정하는 것이지, 모든 값 목록을 확정하는 것은 아니다.

### 분산 규칙

- 주요 캐릭터끼리 위 축 중 최소 2개 이상은 확실히 달라야 한다.
- 같은 `dominant_shape_family + head_shape + palette_family` 조합이 반복되면 경고한다.
- primary creative draft ranking 시, 이미 점유된 cast profile과 겹치는 초안은 점수를 낮춘다.

## tier-aware generation 규칙

tier 판정 주체:

- A-tier / B-tier / C-tier 구분은 기존 Step 흐름의 character importance / principal 여부 판정을 따른다.
- 이 문서는 tier 분류 로직 자체를 새로 정의하지 않고, 이미 정해진 tier를 generation depth 규칙에 사용한다.

### A-tier

- 더 풍부한 draft를 요구
- biometric은 최소 3축 권장
- styling은 최소 3축 권장
- useful draft 기준이 더 엄격
- placeholder는 diagnostics에만 남기고 primary 금지

### B-tier

- compact draft 허용
- 단, silhouette 또는 geometry 축은 반드시 있어야 함

### C-tier / extra

- 간결한 draft 허용
- 단, generic-only placeholder는 primary 금지

## approval / promotion 원칙

Creative Draft의 승인 / 승격 흐름은 `Step3 Creative Drafts Single Schema Contract.md`의 Promotion Flow를 따른다.

이 문서에서는 generation policy와 직접 연결되는 추가 원칙만 적는다.

Creative Draft는 아래 단계로만 공식값이 될 수 있다.

1. review-only candidate 생성
2. 사용자 검토
3. 필요 시 사용자 편집
4. 명시적 승인
5. V2 `manual_override`로 복사

금지:

- Creative Draft 자동 승인
- `selectedSource = user_approved_ai_draft` 신설
- candidateStatus를 authority lifecycle처럼 사용

승인 시 메타데이터:

- `approvedFromCreativeDraftId`
- approval snapshot / provenance 기록은 Single Schema Contract의 승인 메타데이터 규칙을 따른다.

## scene override / render override 경계

- scene prompt tweak
- render override
- 장면 전용 outfit change
- 임시 감정/포즈 조정

위 항목은 Creative Draft generation input으로 무조건 재사용하지 않는다.

원칙:

- character-level design candidate는 Step3 Creative Draft
- scene-level visual override는 Step4/5 지역 상태
- canon 변경 없이 scene override만 가능

## provider 중립 원칙

이 문서는 특정 모델 품질에 종속되지 않는다.

구조:

- slot generation
- useful scoring
- contrast rules
- review / approval boundary

는 provider 중립 계약이다.

기록 가능 메타:

- `sourceModel`
- `sourceProvider`
- `generationProfile`

하지만 위 메타는 품질 분석 / 재현성용이지 계약 필수 필드는 아니다.

## 구현 우선순위

### 1차

- usefulCandidateCount
- placeholder primary 금지
- primaryReviewCandidateId useful 기준 재정의
- same-face / same-style 간단 경고

### 2차

- role/genre/shape language 기반 slot enrichment
- cast contrast ranking
- tier-aware generation depth

### 3차

- Creative Draft -> manual_override 채택 UX
- canonical snapshot 갱신 흐름

## 테스트 원칙

반드시 막아야 하는 회귀:

1. placeholder가 primary candidate로 보이는 케이스
2. relation hint만으로 biometric fact처럼 보이는 케이스
3. `sleeveless dress` 단독이 useful styling primary가 되는 케이스
4. 주요 캐릭터 둘이 같은 얼굴/같은 팔레트로 수렴하는 케이스
5. scene override가 Creative Draft나 authority를 바꾸는 케이스
6. Creative Draft가 approvedPrompt / legacyFields / selectedValue로 새는 케이스

## 문서 결론

Step3의 “무에서 유를 창조”하는 문제는 authority를 느슨하게 만드는 문제가 아니다.

정답은 아래 조합이다.

- authority는 계속 보수적으로 유지
- Creative Draft generation은 더 풍부하게 만든다
- useful draft 기준을 명확히 세운다
- placeholder는 강하게 누른다
- cast contrast를 구조적으로 넣는다
- 사용자가 승인한 경우에만 manual_override로 승격한다

즉, Step3는 앞으로

- **truth를 지키는 V2 authority**
- **풍부한 exploration을 담당하는 Creative Draft generation**

두 축이 함께 가야 한다.
