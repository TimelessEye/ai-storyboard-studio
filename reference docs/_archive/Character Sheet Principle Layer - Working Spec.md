# Character Sheet Principle Layer - Working Spec

## 목적
이 문서는 캐릭터 시트를 어떤 원칙으로 생성/안정화할지에 대한 작업 스펙이다.
이번 단계의 목표는 개별 출력 문장을 조금씩 손보는 것이 아니라,
캐릭터 시트 생성 원칙을 Step3 -> stabilizer -> sheet serialization -> sheet prompt 경로에 고정하는 것이다.

---

## 1. Narrative importance drives detail tier
캐릭터 시트의 복잡도는 대본의 외양 묘사량이 아니라 **서사적 중요도**로 결정한다.

- **A-tier (주연/핵심 recurring main)**  
  대본에 외양 묘사가 거의 없어도, 프로덕션을 위해 명확한 시각적 정체성을 결정하고 고정해야 한다.
- **B-tier (비중 있는 조연)**  
  minimum useful consistency를 보장하는 핵심 정보만 고정한다.

현재 시스템에서는 recurring main / principal cast를 사실상 A-tier에 준해 다뤄야 한다.

---

## 2. MVCS (Minimum Viable Character Sheet)
저증거 캐릭터라도 final sheet는 최소한 아래를 포함해야 한다.

### 필수 축
- silhouette / body frame
- relative scale / maturity impression
- face structure + additional face axes 1~2개
- styling family
- palette family
- rest expression baseline

### 실패 판정
- Unknown만 나열되는 결과
- generic one-liner만 남는 결과
- low-evidence라는 이유로 useful floor 아래로 떨어지는 결과

### 주의
- fact가 부족하면 design inference로 보완할 수 있다.
- 단, inference는 conservative해야 하며 fact처럼 섞이면 안 된다.

---

## 3. Lock vs Flexible
캐릭터 시트는 고정할 요소와 유연하게 둘 요소를 분리해야 한다.

### Lock
- role
- silhouette / body frame
- relative scale
- palette family
- identity rules
- rest expression baseline

### Flexible
- small facial tuning
- minor outfit details
- accessories
- episodic variation

원칙:
- Lock은 downstream prompt와 user-facing serialization의 authoritative source에 가깝다.
- Flexible은 variation/proposal/episode-level 조정에만 영향을 준다.

---

## 4. Fact vs Art-direction
대본/설정에서 온 것과 제작상 필요에 의한 시각적 추론을 분리한다.

### Fact layer
- script-grounded fact
- prior-grounded fact
- logic-forced fact

### Design layer / Art-direction
- design inference
- style-default decision
- visual contrast decision
- reference-derived design intent

원칙:
- 대본에 없는 외양 특징을 추가할 수는 있다.
- 하지만 그것은 fact가 아니라 design layer로 남아야 한다.
- 가능한 경우 design inference에는 이유가 있어야 한다.

---

## 5. Sensitive identity abstain
다음과 같은 민감한 정체성 요소는 대본/설정에 없으면 임의 추측하지 않는다.
- ethnicity
- religion
- disability
- nationality
- body identity category 등

필요시:
- unknown으로 둔다
- 혹은 반드시 결정해야 한다면 이유를 design layer에 명시한다

---

## 6. Cast contrast matrix
same-face syndrome 방지를 위해 주요 캐릭터는 다축 차이를 가져야 한다.

### 기본 규칙
- **non-family characters**: 최소 3~4개 축 차이
- **family / siblings**: 닮음 허용, 단 최소 2개 축 차이

### contrast axes 예시
- silhouette / body frame
- relative height / maturity
- face structure
- feature placement cluster
- hair mass / shape
- palette family
- rest expression baseline

원칙:
- 머리 모양이나 색만 바꾸고 얼굴 구조가 같으면 실패
- “예쁘고 잘생긴 기본 얼굴” 하나에 의존하면 실패
- family resemblance는 허용하지만 principal cast collapse는 금지

---

## 7. Shape language first
관객은 세밀한 이목구비보다 전체 실루엣과 체형을 먼저 읽는다.

원칙:
- shape language는 얼굴 디테일보다 우선한다
- silhouette/body frame/height/posture/mass를 identity 축으로 적극 사용한다
- 실루엣만 봐도 캐릭터 구분이 가능해야 한다

---

## 8. Custom image influence policy
custom image는 “복제 소스”가 아니라 “강한 제약 조건”이다.

### 허용
- family resemblance
- palette family
- hair mass
- outfit family

### 금지
- exact face copy
- principal cast collapse
- cast contrast minimum axis rule override

원칙:
- custom image는 resemblance constraint일 뿐 identity override가 아니다
- cast contrast > lock profile > fact layer > design layer reference influence 순으로 우선한다

---

## 9. Rest expression baseline
캐릭터 시트는 표정 시트를 대체하지 않는다.
하지만 character sheet identity의 일부로서 다음은 포함 가능하다.

- neutral face tendency
- resting affect
- habitual affect baseline

예:
- 무표정
- 웃상
- 약간 경직된 인상
- 늘 걱정스러운 기본 인상

주의:
- 감정 세트 전체를 여기서 다루지는 않는다
- 표정 시트와 충돌하지 않도록 baseline 수준만 다룬다

---

## 10. Current carry-over issue
아래 문제는 원칙층 도입만으로 자동 해결된다고 가정하지 않는다.
별도 품질 추적이 필요하다.

- repeated wording
- awkward prose composition
- serializer dedupe failure
- 예: "adult adult ...", anatomy phrase duplication

최종 보고에서는 이 문제가
- 자동으로 해결되었는지
- 여전히 남아 있는지
반드시 분리해서 적어야 한다.

---

## 11. Current round scope
### In scope
- stabilizer principle layer
- principle state data model
- sheet serialization
- sheet prompt input contract
- cast contrast / MVCS / fact-vs-design / custom-image influence enforcement

### Out of scope
- Step5
- provider/auth
- UI major redesign
- side view / extra views
- variant overhaul
- unrelated prompt system rewrite

주의:
이번 라운드는 side view를 추가하는 라운드가 아니다.
먼저 front-sheet identity model을 안정시키는 것이 목표다.