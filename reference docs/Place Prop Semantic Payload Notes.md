# Place / Prop Semantic Payload — 설명 평탄화 문제 & 해결법

> **문제 요약**  
> 장소·소품 속성 검출은 성공하지만, user-facing 설명이 generic하게 평탄화(Summary Collapse)됨.

---

## 1. 원인

| 원인 | 설명 |
|------|------|
| **요약 붕괴 (Summary Collapse)** | NLG 변환 시 유창성 확보를 위해 세부 슬롯들을 포괄적 요약 구문 하나로 압축 |
| **어휘 충돌 (Wording Collisions)** | 여러 객체에 동일한 텍스트 템플릿을 반복 사용해 표현이 획일화됨 |

---

## 2. 해결법

### 2-1. 슬롯 단위 마이크로 템플릿 (Micro-templates)

포괄 프롬프트 대신, **각 슬롯별로 3~10개의 패러프레이징 템플릿**을 유지한다.  
검출된 값마다 개별 템플릿을 매핑하여 구체적 정보가 텍스트에 반드시 포함되도록 강제한다.

#### 설계 구조

```
Template Bank
  └─ slot: eye_shape = monolid
       ├─ Template A: "narrow monolid eyes"          [syntax: adj-N, register: neutral, length: short]
       ├─ Template B: "eyes with a subtle monolid"   [syntax: N-prep, register: soft,    length: mid  ]
       └─ Template C: "sleek monolid lids"           [syntax: adj-N, register: crisp,   length: short]
```

**다양성 메타데이터 태그** — 구문 패턴(`syntax_pattern`), 어조(`register`), 길이(`length`)  
이력 기반 선택: 이전에 사용된 템플릿과 `syntax_pattern`이 다른 것을 우선 선택.

---

### 2-2. Scaffold → Constrained Rewriting (2단계 파이프라인)

```
[슬롯 마이크로 템플릿 조립]
  → Scaffold 문장: "그녀는 [slot1 구문], [slot2 구문], 그리고 [slot3 구문]을 가졌습니다."
  → LLM Constrained Rewriting (슬롯 구문 누락 금지 조건 부여)
  → 자동 검사 → 통과 시 출력 / 실패 시 Reject & Regenerate → 최종 실패 시 Scaffold 폴백
```

**LLM System Prompt 예시 (복사 제약 기반)**

```
[System Instructions]
당신은 캐릭터·소품 외양 묘사를 자연스러운 문장으로 다듬는 재작성 모델입니다.
제공된 Scaffold를 유창하게 다듬되, 아래 제약을 반드시 준수하십시오.

[Constraints]
1. Hard Copy Constraints
   [필수 포함 슬롯] 목록의 모든 단어·구문은 결과물에 반드시 포함(또는 문법에 맞는 표제어 형태로)되어야 합니다.
   어떠한 속성도 임의로 삭제·누락하지 마십시오.

2. No Summary Collapse
   구체적 묘사를 "아름다운", "독특한 얼굴", "평범한 눈" 같은 포괄적 형용사로 압축하지 마십시오.

3. Syntactic Variation
   [회피해야 할 구문]이 제공된 경우, 해당 문장과 어휘적·구문적 거리를 두어 동일 구조가 반복되지 않게 하십시오.

[Input Data]
캐릭터 ID: @amy_character_01
Scaffold: "그녀는 [좁은 무쌍꺼풀의 눈], [직선형의 짙은 눈썹], 그리고 [뺨과 너비가 같은 각진 턱]을 가지고 있다."
필수 포함 슬롯: ["좁은 무쌍꺼풀", "직선형의 짙은 눈썹", "뺨과 너비가 같은 각진 턱"]
회피 구문: "그녀는 ~눈, ~눈썹, 그리고 ~턱을 가지고 있다." (단순 나열 지양)

[Output Format]
유창하게 재작성된 단일 문장(또는 2문장)으로만 답변하십시오.
```

---

### 2-3. 자동 검사 & Reject-Regenerate 로직

```python
# 의사 코드 (pseudo-code)
REQUIRED_LEMMAS = ["좁은", "무쌍꺼풀", "직선형", "짙은", "눈썹", "뺨", "너비", "각진", "턱"]
MAX_RETRIES = 3

for attempt in range(MAX_RETRIES):
    output = call_llm(system_prompt, scaffold)
    if all(lemma in tokenize(output) for lemma in REQUIRED_LEMMAS):
        return output          # ✅ 통과
    # ❌ 누락 → reject & retry

return scaffold                # 🔁 최종 실패 시 원본 Scaffold 폴백
```

- **검사 방식**: 생성 텍스트에 필수 슬롯의 형태소/표제어가 모두 존재하는지 프로그래밍 방식으로 확인
- **재생성 실패 시**: 원본 Scaffold 문장으로 안전하게 폴백

---

### 2-4. 전역 충돌 제어 (Global Collision Control)

동일 씬·문서 내 여러 객체 설명문 간 n-gram 중복 검사.

```
씬 내 캐릭터 A 설명 생성
  → n-gram 추출 → 전역 충돌 레지스트리에 등록
씬 내 캐릭터 B 설명 생성
  → n-gram 추출 → 충돌 레지스트리와 대조
  → 긴 단어 배열("날카로운 턱선과 높은 광대뼈")이 공유될 경우
     → B의 해당 슬롯을 다른 template으로 강제 재생성 (Force Regeneration)
```

**캐릭터 인지형 템플릿 선택 (Character-aware Selection)**

1. 캐릭터별 사용 이력 추적
2. 미사용 템플릿 우선 선택
3. 모두 소진 시 → 사용 빈도 낮고 `syntax_pattern`이 최근과 다른 것 선택

---

### 2-5. 캐노니컬 에일리어스 주입 (Canonical Alias Injection)

자유 형식 텍스트로 렌더링하지 말고, **캐노니컬 레코드에 연결된 에일리어스를 메타데이터 형태로 직접 프롬프트에 조립**한다.

```
❌ 일반적 방식: "카메라를 들고 있다"
✅ 에일리어스 주입: [PROP:camera] [ALIAS:'Leica M6'] → "Leica M6 카메라를 들고 있다"
```

---

## 3. 파이프라인 전체 흐름 요약

```
슬롯 검출
  │
  ▼
마이크로 템플릿 선택 (이력 기반, 다양성 메타데이터 활용)
  │
  ▼
Scaffold 문장 조립 (슬롯 구문 단순 연결)
  │
  ▼
LLM Constrained Rewriting (Hard Copy Constraints + No Summary Collapse + Syntactic Variation)
  │
  ▼
자동 검사 (필수 슬롯 표제어 전수 확인)
  ├─ 통과 → 전역 충돌 검사 → n-gram 등록 → 출력
  └─ 실패 → Reject & Regenerate (최대 3회) → 실패 시 Scaffold 폴백
```

---

## 4. 미해결 파생질문

| # | 질문 |
|---|------|
| 1 | 조합 후 제약 기반 재작성 과정에서 LLM 프롬프트를 어떻게 구성하나요? |
| 2 | 슬롯 단위 템플릿 뱅크를 위한 다양성 메타데이터 태깅 기준이 궁금해요 |
| 3 | 전역 충돌 제어 레이어에서 n-gram 중복을 검사하는 구체적인 로직은? |
| 4 | 복사 제약이 적용된 문장에 대해 자동 검사 로직을 구현하는 방법은? |
| 5 | 어휘 충돌을 방지하기 위한 N-gram 기반 전역 충돌 검사의 세부 작동 원리 |
| 6 | 특성별로 템플릿 뱅크를 구축할 때 다양성 메타데이터를 설계하는 예시 |
| 7 | 캐노니컬 레코드와 에일리어스를 활용한 프롬프트 조립 예시 |
| 8 | 마이크로 템플릿의 다양성을 확보하기 위한 태그 관리 기준 |
| 9 | 동일 안면 증후군 방지를 위한 유사도 임계값 설정 기준 |
