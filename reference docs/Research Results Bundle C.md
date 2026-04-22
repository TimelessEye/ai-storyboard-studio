<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 캐릭터 대본에는 “언니”, “동생”, “선생님”, “이웃” 같은 관계/역할 정보만 있고 외형 설명이 없는 경우가 많습니다.

현재 원칙은 relation/role/name 텍스트가 biometric age/appearance 슬롯으로 들어가면 안 된다는 것입니다.

질문:

1. 관계/역할 정보를 biometric fact로 쓰지 않으면서, 디자인 브리프나 콘셉트 초안에는 안전하게 참고할 수 있나요?
2. 가능하다면 어떤 라벨을 붙여야 하나요? 예: narrative_role_hint, design_brief_only, non_factual_context 등.
3. “언니”를 adult biometric으로 자동 추론하지 않으면서, 캐릭터 디자인 방향에는 어떻게 반영할 수 있나요?
4. relation/role 기반 디자인 후보가 author_intent나 detected_state로 오염되지 않게 하는 스키마 패턴은 무엇인가요?
5. 관계/역할 기반 후보와 대본의 명시적 외형 근거가 충돌할 때 어떤 병합 정책이 안전한가요?

relation/role/name은 끝까지 “맥락 힌트”로만 쓰고, biometric fact 레이어랑은 물리적으로 분리하는 쪽이 안전합니다. 아래에서는 그 전제를 유지한 채로 스키마/운영 관점에서 답변할게요.[^1][^2][^3]

***

## 1. 관계/역할을 biometric fact로 쓰지 않으면서 디자인 브리프에만 쓰기

서사 연구·게임 NPC 디자인 논문들을 보면, mentor/companion/enemy 같은 **narrative role**을 먼저 정의하고, 그에 맞는 시각적 특징을 “디자인 단계에서 참고”하되, 메타데이터 상의 사실 속성(나이, 키 등)과는 분리해서 다루는 방식을 씁니다.[^4][^5][^3]

따라서 파이프라인에서:

- `biometric` 레이어에는 relation/role/name은 절대 들어가지 않게 하고,
- 별도의 **컨텍스트/브리프 레이어**에만 저장한 뒤,
- “디자인 후보 생성 시 참고 가능한 힌트”로만 사용하는 것이 좋습니다.[^2][^3][^1]

예:

```json
"context": {
  "narrative_role_hint": ["older_sister"],
  "social_role_hint": ["neighbor", "teacher"],
  "source": "script_relation_terms",
  "authorityLevel": "non_factual_context"
}
```

이 레이어는:

- biometric 추론기에게는 입력으로 안 넘기고,
- “디자인 브리프 생성기”나 “컨셉 초안 생성기”의 입력으로만 쓰게 하면 됩니다.[^3][^4]

***

## 2. 붙이면 좋은 라벨 종류

목적이 “사실이 아니라 힌트”임을 명확히 하는 거라서, 이름 자체에 그 의미가 드러나야 합니다.[^6][^7][^8]

추천 라벨:

- 필드 이름:
    - `narrative_role_hint`
    - `social_relation_hint`
    - `design_brief_only_context`
- 메타 필드:
    - `authorityLevel: "non_factual_context"`
    - `usageScope: ["design_brief", "concept_generation"]`
    - `prohibitedUsage: ["biometric_fact_inference", "age_classification"]`

예:

```json
"narrative_role_hint": {
  "value": ["older_sister", "teacher"],
  "source": "script_terms",
  "authorityLevel": "non_factual_context",
  "usageScope": ["design_brief"],
  "prohibitedUsage": ["biometric_inference"]
}
```

이렇게 하면 스키마 수준에서 “이 값은 fact처럼 쓰면 안 된다”는 계약이 분명해집니다.[^7][^8][^6]

***

## 3. “언니”를 adult biometric으로 자동 추론하지 않으면서 디자인 방향에 반영하기

“언니”는 한국어 화용상 대체로 “연상 여성” 뉘앙스를 갖고 있지만, 실제 생물학적 age fact로 쓰기에는 모호합니다. 안전한 사용법은:[^9][^10]

- **biometric에는 아무 것도 쓰지 않음**
    - `biometric.age_range`는 그대로 `null` 또는 “unknown” 유지.
- **디자인 브리프에만 soft constraint로 반영**
    - 예: “조금 더 성숙해 보이는 스타일” 정도의 문장으로만 변환해서 `concept_draft` 생성기의 입력에 사용.[^4][^3]

브리프 예시:

```json
"design_brief": {
  "text": "She is addressed as an older sister figure ('unni') to the main character. Consider a slightly more mature styling compared to the younger sibling, but do not assume exact age.",
  "basedOn": ["narrative_role_hint"],
  "authorityLevel": "non_factual_context"
}
```

이렇게 하면:

- 모델은 “동생보다 살짝 성숙해 보이는 스타일링” 정도로만 반영하고,
- 나이/신체 비율/성인 여부 같은 biometric 슬롯은 여전히 별도의 근거가 생길 때까지 비워둘 수 있습니다.[^1][^2][^3]

***

## 4. relation/role 기반 후보가 author_intent / detected_state를 오염시키지 않는 스키마 패턴

핵심은 **레이어 분리 + usage 제한 + traceability**입니다.[^8][^6][^7]

### 레이어 분리

1. `script_facts`
    - 대본에 직접 있는 fact (예: “30대 초반으로 보이는 남자”, “단발머리” 등).
2. `context_hints`
    - relation/role/name에서 파생된 narrative/social hints.
    - `authorityLevel = "non_factual_context"`.
3. `detected_state`
    - 감정/상태 등, 장면 단위 추론값.
4. `concept_draft`
    - 디자인 후보. `basedOn.context_hints`로만 relation/role 참여 여부를 기록.

### 사용 제한과 흔적

```json
"concept_draft": {
  "candidateId": "cand_012",
  "kind": "concept_draft",
  "biometric": {
    "age_range": "unspecified",   // relation/role로 채우지 않음
    "body_type": "slim"
  },
  "styling": {
    "notes": "Reads as an older sister/mentor figure in styling only, based on narrative_role_hint."
  },
  "basedOn": {
    "script_facts": [],
    "context_hints": ["older_sister"],
    "detected_state": []
  }
}
```

- `author_intent`/`factual_evidence`에는 relation/role에서 출발한 값이 절대 들어가지 않도록 스키마 수준에서 막습니다.
- “이 디자인 느낌은 role 힌트에서 왔다”는 것만 `basedOn.context_hints`로 남깁니다.[^3][^4]

***

## 5. 관계/역할 기반 후보와 명시적 외형 근거가 충돌할 때의 병합 정책

NPC 역할 연구에서도, “플레이어 기대에 맞는 비주얼”과 “내러티브 상 설정”이 충돌할 수 있고, 이때는 보통 **서사 설정 우선 + 시각적 약간의 서브버전스**로 처리하는 것이 제안됩니다.[^11][^12][^4][^3]

여기서는 더 엄격하게:

1. **우선순위 규칙**
    - 1순위: `script_facts` / `factual_evidence` (대본에 적힌 외형).
    - 2순위: `manual_override` (감독/사용자 명시 지시).
    - 3순위: `context_hints` (relation/role).
    - 4순위: `ai_defaults` / `design_default`.[^5][^2][^1]
2. **병합 정책**

예: 대본에 “키가 작다” 명시, relation/role은 “선생님”.

- biometric:
    - “선생님이니까 어른 → 키 크다” 같은 추론은 **금지**.
    - `biometric.height = "short"`만 유지.[^2][^1]
- styling:
    - “선생님” 힌트를 “직업/역할 기반 스타일링”에만 사용:
        - 예: “단정한 교사 스타일 정장/카디건” 정도로만 반영.[^5][^1]
- 충돌이 감지되면:
    - `context_hints`는 그대로 보존하되, 해당 힌트를 “styling에만 사용 가능, biometric에는 적용 금지”로 마킹.

스키마 예:

```json
"context_hints": [
  {
    "key": "role_teacher",
    "value": "homeroom_teacher",
    "authorityLevel": "non_factual_context",
    "allowedInfluence": ["styling_only"],   // biometric 금지
    "conflictsWith": ["biometric.height=short"]
  }
]
```

- 파이프라인 로직:
    - `conflictsWith`에 걸린 hint는 biometric/age inference 단계에서는 무시.
    - styling 생성기만 이 힌트를 사용해 “키는 작지만 교사다운 스타일” 같은 비주얼 서브버전스를 만들 수 있게 합니다.[^12][^11]

3. **UI 피드백**

- 충돌이 클수록, 에디터에서 경고 메시지:
    - “이 캐릭터는 대본에서 ‘키가 작다’고 명시되어 있지만, ‘선생님’ 역할 힌트 때문에 일반적인 교사 이미지와 어긋날 수 있습니다. 어떤 쪽을 우선하시겠습니까?”
- 사용자가 “대본 우선”을 선택하면:
    - 해당 context hint에 `mutedForThisCharacter: true` 같은 플래그를 추가해 재사용을 방지.

***

요약하면:

- relation/role/name은 전부 `context_hints`/`design_brief_only` 레이어로 보내고,
- `authorityLevel = "non_factual_context"` + `usageScope`/`prohibitedUsage`로 “fact로 쓰지 말 것”을 스키마에서 보장하며,
- 디자인 단계에서는 styling 방향(성숙해 보이게, 책임감 있는 느낌 등)에만 부드럽게 반영하고,
- 대본의 명시적 외형 근거와 충돌할 때는 항상 대본 fact가 우선, role 기반 힌트는 styling-only로 제한하는 것이 가장 안전한 정책입니다.[^11][^12][^1][^4][^2][^5][^3]
<span style="display:none">[^13][^14][^15][^16][^17][^18][^19]</span>

<div align="center">⁂</div>

[^1]: https://fiveable.me/film-aesthetics/unit-9/character-development-visual-elements/study-guide/bDBwGUOoBNymfZCo

[^2]: https://fiveable.me/lists/character-design-principles

[^3]: https://graphicsinterface.org/wp-content/uploads/gi2018-21.pdf

[^4]: https://dl.acm.org/doi/10.20380/GI2018.21

[^5]: https://visualartspassage.com/blog/principles-of-character-design/

[^6]: https://committee.iso.org/files/live/sites/tc46sc11/files/documents/N800R1 Where to start-advice on creating a metadata schema.pdf

[^7]: https://experienceleague.adobe.com/en/docs/experience-platform/xdm/schema/composition

[^8]: https://nfdi4energy.uol.de/rdm/metadata-standards-and-schemas/

[^9]: https://aclanthology.org/2021.emnlp-main.39.pdf

[^10]: https://arxiv.org/pdf/2411.05227.pdf

[^11]: http://www.diva-portal.org/smash/get/diva2:637902/fulltext01.pdf

[^12]: https://www.rmcad.edu/blog/the-secrets-behind-character-design-insights-from-industry-leaders/

[^13]: https://www.aclweb.org/anthology/D18-1284.pdf

[^14]: http://downloads.hindawi.com/journals/cdr/2017/6838079.pdf

[^15]: https://github.com/HumanCellAtlas/metadata-schema/blob/master/docs/schema_style_guide.md

[^16]: https://www.igi-global.com/chapter/visual-based-character-origination-design-development-and-evolution-for-learning/255994

[^17]: https://bayoulifemag.com/bayou-artist-creating-character/

[^18]: https://modelcontextprotocol.io/specification/draft/schema

[^19]: https://tvtropes.org/pmwiki/pmwiki.php/Main/NonStandardCharacterDesign

