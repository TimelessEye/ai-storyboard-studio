<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 이미지 생성용 캐릭터 시트 파이프라인에서 대본에 캐릭터 외형 묘사가 거의 없을 때도 캐릭터를 창조해야 합니다.

단, 대본에 없는 창작값을 사실 근거(author_intent 또는 detected_state factual evidence)처럼 저장하면 안 됩니다.

질문:

1. sparse script 상황에서 캐릭터 외형을 생성하는 안전한 파이프라인 구조는 무엇인가요?
2. factual evidence, detected_state, design_default, concept_draft, style_default, manual_override를 어떻게 분리해야 하나요?
3. 대본 근거가 부족한 A-tier 캐릭터에게 최소 어떤 디자인 후보를 생성해야 하나요?
4. 생성된 디자인 후보를 selectedValue/approvedPrompt/legacyFields로 자동 승격하지 않으면서도 UI에 유용하게 보여주는 방법은 무엇인가요?
5. 사용자가 승인하기 전까지 이 값을 review-only candidate로 유지하는 스키마 예시는 무엇인가요?
6. 창작 후보가 나중에 사용자의 수동 승인으로 권위값이 될 때 selectedSource/lifecycle을 어떻게 바꾸는 것이 안전한가요?
7. 대본에 없는 디자인 결정을 “환각”이 아니라 “디자인 초안”으로 명확히 라벨링하는 방법은 무엇인가요?

대본에 없는 외형을 만들어야 할 때는 “사실 레이어”와 “디자인 레이어”를 완전히 분리하고, 디자인 쪽은 전부 초안/후보로만 취급했다가 명시적인 승인 이벤트가 있을 때만 승격시키는 구조가 가장 안전합니다. 아래에서는 그 관점에서 각 질문을 순서대로 정리해 보겠습니다.[^1][^2]

***

## 1. sparse script 상황에서의 안전한 파이프라인

일반적인 콘텐츠/문서 승인 워크플로처럼 draft → review → approved → published 단계가 분리된 상태 머신을 캐릭터 디자인에도 그대로 가져오는 게 좋습니다. 디지털 자산 관리(DAM)에서도 초안·검수본과 “정본(single source of truth)” 자산을 분리해 관리합니다.[^3][^2][^4][^1]

추천 구조:

1. **대본 파싱 단계 (Evidence Layer)**
    - 대본에서 직접 인용 가능한 정보만 추출해 `factual_evidence`로 저장합니다. (예: “검은 머리의 여학생”, “회사 과장”, “30대 초반 추정” 등)
    - 추출 시 원문 텍스트, 스크립트 위치(에피소드/씬/줄), parser 버전 등을 함께 저장합니다.[^2]
2. **상태 추론 단계 (Detected State Layer)**
    - 톤, 감정, 상황(“지금은 교복”, “우는 장면”)처럼 맥락에서 추론한 값은 `detected_state`로 분리해 저장합니다.
    - 각 항목에 confidence score, 근거가 된 대사/지문 ID를 붙여 “추론”임을 명시합니다.[^5][^6]
3. **기본 스타일 주입 (Style / Design Defaults)**
    - 작품 전체에 공통으로 적용되는 렌더링 스타일, 카메라 룩, 색감 등은 `style_default`에 둡니다.
    - IP 레벨의 미니멀 디자인 가이드(예: “현대 한국 배경, 현실비율 바디, 준실사 셰이딩”)는 `design_default`에 둡니다.[^7][^2]
4. **캐릭터별 디자인 후보 생성 (Concept Draft Layer)**
    - evidence + detected_state + default들을 입력으로 여러 디자인 후보를 생성하되, 전부 `concept_draft`로만 저장합니다.
    - 이 레이어의 값은 어떤 것도 “정답”이 아니며, 다른 레이어에 자동으로 복사하지 않습니다.[^8][^2]
5. **리뷰/승인 단계 (Review/Approval Layer)**
    - UI에서만 `concept_draft`를 시각화해 보여주고, 사용자가 “선택/수정/승인”할 수 있도록 합니다.
    - 승인 이벤트가 발생하기 전까지는 `selectedValue`나 `approvedPrompt`에는 절대 쓰지 않고, 파이프라인의 기본 인퍼런스에도 사용하지 않습니다.[^6][^2]
6. **승격 단계 (Promotion to Canonical)**
    - 사람이 명시적으로 승인한 경우에만:
        - 해당 후보를 복사해 캐릭터의 canonical design slot(예: `approved_design`)에 저장
        - `selectedSource`를 `"user_approved_ai_draft"` 등으로 기록
        - 원래 `concept_draft`는 그대로 유지하거나 `legacy_candidate`로 상태 변경해 추적성을 확보합니다.[^8][^2]
7. **배포/사용 단계 (Production Layer)**
    - 실제 이미지 생성 파이프라인은 오직 `factual_evidence + approved_design + manual_override`만을 “권위 데이터”로 취급합니다.
    - `concept_draft`는 프리뷰·제안용으로만 쓰되, 최종 배치/영상 렌더에는 사용되지 않게 명확히 차단합니다.[^2][^6]

***

## 2. 값 타입별 분리 기준

표현은 자유롭게 바꾸셔도 되지만, 역할은 다음처럼 나누는 것이 안정적입니다. 디지털 자산/콘텐츠 시스템도 “초안 vs 정본”, “사실 vs 연출”을 분리하는 패턴을 씁니다.[^8][^2]

### 값 타입 정의

- **`factual_evidence`**
    - 정의: 대본에 명시적으로 적혀 있는 사실값.
    - 예: “키가 크다”, “빨간 목도리”, “고등학생”, “남자/여자” (직접 서술된 경우만).
    - 특징: 수정은 오직 (1) 대본 변경, (2) 사람이 명시적으로 “파싱 오류”를 고칠 때만 허용.
- **`detected_state`**
    - 정의: 장면별 감정/상태/포즈같이 맥락에서 추론한 값.
    - 예: “화가 난 표정”, “울먹임”, “비 맞아서 젖어 있음”.
    - 특징: 근거가 되는 대사/지문 ID + 모델 버전 + confidence를 갖고, 언제든 재계산/무시 가능.[^5][^6]
- **`design_default`**
    - 정의: IP/시즌 레벨에서 정한 시각적 기본값(캐릭터 설계 방향).
    - 예: “이 작품의 학생들은 전부 교복 디자인 A를 사용”, “조연군은 채도 낮은 팔레트”.
    - 특징: 작품의 “아트 바이블”에 해당; 사람이 작성하거나 승인한 것만 들어옵니다.[^7][^2]
- **`style_default`**
    - 정의: 렌더 스타일/엔진/카메라/톤 등 구현 레벨 기본값.
    - 예: “세미 리얼, 16:9, 로우 앵글 선호”, “셀셰이딩, 두꺼운 라인”.
    - 특징: 모델/툴체인 설정에 가깝고, 캐릭터보다는 “출력 파이프라인”에 귀속.[^7]
- **`concept_draft`**
    - 정의: AI가 생성한 순수 창작 후보(디자인 컨셉).
    - 예: 헤어스타일/의상/색조합이 다른 여러 버전.
    - 특징: 항상 “비권위(non‑canonical)”, “검토 전용”, “언제든 폐기 가능”으로 라벨링.[^2][^8]
- **`manual_override`**
    - 정의: 사용자가 직접 편집/작성한 값으로, 다른 레이어보다 우선하는 예외값.
    - 예: “실제 클라이언트가 원하는 헤어색”, “감독이 지시한 특이한 소품”.
    - 특징: 최고 우선순위; 항상 작성자/시간/사유(메모)를 함께 저장.[^2]

***

## 3. 근거가 빈약한 A-tier 캐릭터의 최소 디자인 후보

A-tier는 화면 점유율이 크고 브랜드 이미지에 영향을 주므로, “너무 적지도 너무 많지도 않은” 소수의 전략적 후보가 좋습니다.[^2]

실무적으로는 다음 정도를 추천합니다.

- **후보 수**
    - 3~5개 정도의 `concept_draft`를 생성 (3개: 빠른 결정을 위한 최소, 5개: 방향성 탐색 여유).[^2]
- **축(axis) 설계**
    - 각 후보는 다음 축 중 최소 2~3개에서 의미 있게 차이를 가지도록 설계:
        - 실루엣/체형(날씬/보통/튼튼, 키 차이)
        - 헤어스타일/색
        - 컬러 팔레트(따뜻/차가운, 고채도/저채도)
        - 패션 코드(정장/캐주얼/스트리트/스포츠)
        - 분위기(순한/카리스마/냉정 등)
- **제약 조건**
    - `factual_evidence`와 명시적으로 모순되는 후보는 생성 단계에서 필터링합니다.
    - 예: “교복을 입고 있다”라는 근거가 있으면 전부 교복 베리에이션이어야 하며, 갑자기 갑주를 입은 디자인은 제외.
- **메타데이터**
    - 각 후보에 “어떤 축을 어떻게 바꿨는지”를 설명하는 short rationale을 붙여, UI에서 차이를 설명할 수 있게 합니다.

***

## 4. 자동 승격 없이 UI에 유용하게 보여주는 방법

콘텐츠 승인 툴들도 초안/대기/승인 상태를 별도로 두고, 승인 전 버전은 “표시되지만 공개되지 않는” 구조를 씁니다. 이 패턴을 그대로 캐릭터 디자인 UI에 적용하면 됩니다.[^9][^4][^3]

구체적인 UI/동작 패턴:

- **전용 섹션 및 배지**
    - “AI 디자인 제안(초안)” 섹션을 만들어 후보 카드를 보여주고, 각 카드에 “Draft / Not Canonical” 배지를 붙입니다.[^10]
    - 카드 설명에 “대본에 없는 AI 제안”이라는 문구를 명시해 사실과 혼동하지 않게 합니다.[^10][^6]
- **명시적 액션 버튼**
    - 각 후보 옆에:
        - “채택하여 편집하기” (→ 에디터로 복사)
        - “최종안으로 승인하기”
        - “무시/삭제”
    - 세 가지를 분리해, “그냥 보는 것(view)”과 “권위값으로 만드는 것(publish)”이 다른 행위임을 강조합니다.[^6][^2]
- **프리뷰에서의 사용 제한**
    - 씬 프리뷰에서는:
        - 기본적으로 approved/selected 디자인만 사용.
        - 옵션으로 “이 씬에서만 이 초안을 시험 적용해 보기(temporary preview)”를 허용하되, 저장 시 경고를 띄워 최종 승격과 구분합니다.[^2]
- **툴팁/컨텍스트 경고**
    - 사용자가 초안 이미지를 클릭하거나, 이를 기반으로 다시 이미지를 생성하려 할 때:
        - “이 캐릭터 외형은 대본에 없는 AI 제안이며, 최종 설정이 아닙니다.” 같은 맥락적 경고를 보여줍니다.[^10][^6]

***

## 5. review‑only candidate 스키마 예시

FHIR의 artifact lifecycle처럼 `draft / active / retired` 상태와 “experimental” 플래그를 쓰는 패턴을 차용하면 명확하게 나뉩니다. 아래는 개략적인 JSON 예시입니다.[^8]

```json
{
  "characterId": "char_001",
  "evidence": {
    "factual_evidence": [
      {
        "key": "age_range",
        "value": "20s_female",
        "sourceScriptId": "ep1-sc2-line15"
      }
    ],
    "detected_state": [
      {
        "key": "default_mood",
        "value": "calm",
        "confidence": 0.74,
        "sourceScriptId": "ep1-sc2-line20"
      }
    ]
  },
  "design": {
    "approved_design": null,
    "candidates": [
      {
        "candidateId": "cand_001",
        "kind": "concept_draft",
        "lifecycleStatus": "review_only",       // draft / review_only / retired 등
        "authorityLevel": "non_canonical",      // canonical / non_canonical
        "source": "ai_concept_generator_v3",
        "createdAt": "2026-04-22T07:00:00Z",
        "createdBy": "system",
        "prompt": "…",
        "thumbnailUrl": "…",
        "basedOn": {
          "factualEvidenceKeys": ["age_range"],
          "detectedStateKeys": ["default_mood"],
          "designDefaultVersion": "1.0.0",
          "styleDefaultProfile": "anime_realistic_v2"
        },
        "uiHints": {
          "axes": ["hair_style", "palette"],
          "summary": "긴 검은 머리, 차가운 팔레트"
        }
      }
    ]
  }
}
```

핵심 포인트:

- `approved_design`와 `candidates`를 물리적으로 분리합니다.
- `lifecycleStatus = "review_only"` / `authorityLevel = "non_canonical"`로, 시스템 레벨에서 절대 권위값으로 읽지 않도록 방어합니다.[^8][^2]
- `source`에 모델/버전명을 넣어, 나중에 문제 발생 시 어떤 생성기에서 나온 초안인지 추적 가능하게 합니다.[^11]

***

## 6. 수동 승인 시 selectedSource / lifecycle 변경 규칙

디지털 자산·의료 아티팩트 관리에서도 draft → active 전환 시 새 버전 생성과 상태 전환 규칙을 엄격히 두는 것이 권장됩니다. 캐릭터 디자인도 동일하게 “상태 전이 + 버전 기록”으로 처리하는 것이 안전합니다.[^8][^2]

### 상태 전이(state machine) 예

- `concept_draft.review_only`
    - (사용자 “최종안으로 승인”) →
- `approved_design.active`
    - 이전 `approved_design`가 있으면:
        - 그 값은 `legacy_design` 배열에 옮기고 `status = "retired"`로 표시.[^8][^2]


### selectedSource / lifecycle 처리

승인 시 처리 로직 예시:

1. **새 canonical 엔트리 생성**
    - `design.approved_design = { ...copiedFromCandidate, status: "active" }`
    - `approved_design.selectedSource = "user_approved_ai_draft"`
    - `approved_design.promotedFromCandidateId = candidateId`
    - `approved_design.approvedBy = userId`
    - `approved_design.approvedAt = timestamp`.[^2]
2. **candidate 쪽 갱신**
    - 해당 candidate는 그대로 두되:
        - `lifecycleStatus = "promoted"`
        - `linkedApprovedId = approvedDesignId`
    - 또는 `lifecycleStatus = "retired"`로 바꾸고, UI에서 디폴트로 숨기지만 이력 조회에서는 보이게 합니다.[^8][^2]
3. **selectedValue/approvedPrompt 업데이트**
    - 별도 상위 필드가 필요하다면:
        - `selectedValue.designId = approvedDesignId`
        - `approvedPrompt = approved_design.prompt`
    - 이때 `selectedSource`는 항상 사람이 개입했음을 나타내는 값 중 하나여야 합니다.
        - 예: `"manual_input"`, `"user_approved_ai_draft"`, `"client_locked"` 등.[^6]
4. **자동 승격 금지**
    - `selectedSource`가 `"ai_concept_draft"` 같은 값에서 `"user_approved_ai_draft"`로 바뀌는 것은 **반드시** 명시적인 사용자 액션에만 바인딩합니다.
    - 시스템 내부 규칙이나 재학습 결과에 의해 자동으로 승격되도록 설계하지 않습니다.[^6]

***

## 7. “환각”이 아닌 “디자인 초안”으로 라벨링하는 방법

AI hallucination 관련 UX 연구에서, 모호한 경고보다는 “언제, 어떤 종류의 불확실성인지”를 구체적으로 알려주는 라벨링이 신뢰에 도움이 된다고 합니다. 따라서, “사실이 아닌데 사실처럼 저장된 값”과 “의도된 창작 초안”을 명확히 분리해서 표현해야 합니다.[^12][^5][^10][^6]

구체적인 전략:

- **데이터 스키마 레벨 라벨링**
    - `kind` 또는 `role` 필드로 값의 본질을 구분:
        - `"role": "factual_evidence"` vs `"role": "concept_draft"`
    - `authorityLevel` 필드로 권위를 명시:
        - `"canonical"` vs `"non_canonical"`.
    - `experimental: true` 같은 플래그로 “실험/테스트용”임을 표시하는 패턴은 FHIR artifact lifecycle에도 존재합니다.[^8]
- **UI 레벨 라벨/카피**
    - 초안 후보 카드에:
        - 상단 태그: “디자인 초안(대본 비근거)”
        - 서브텍스트: “참고용 제안입니다. 승인 전까지 작품 설정에 반영되지 않습니다.”
    - 사실값(나이, 관계 등)을 보여주는 영역에는:
        - “대본 근거”, “스크립트 인용” 같은 라벨로 `factual_evidence`만 노출.
- **동작 레벨 가드레일**
    - 프롬프트를 자동 생성할 때:
        - `factual_evidence`는 “must include”, `concept_draft`는 “optional stylistic suggestion” 정도로 다르게 인코딩합니다.
        - 예: “다음 제약 사항은 대본 근거이며 반드시 지키십시오: … / 다음 요소는 참고용 디자인 초안일 뿐이며, 필요시 변경 가능합니다: …” 같은 메타 지시를 포함.[^6]
- **로깅/감사**
    - 나중에 “이 설정은 어디서 왔는가?”를 추적하기 위해:
        - “hallucinated_fact” 같은 카테고리는 만들지 말고,
        - “ai_concept_draft → user_approved_ai_draft → canonical” 같은, 의도된 디자인 라이프사이클의 이벤트 로그만 남깁니다.[^6][^2]

이렇게 “사실 레이어”와 “디자인 초안 레이어”를 스키마·상태·UI·동작 수준에서 분리하면, sparse script 상황에서도 창작은 자유롭게 하면서, 어떤 값도 사용자가 승인하기 전까지는 절대 “author intent”로 오인되지 않도록 방어할 수 있습니다.[^10][^6][^2][^8]
<span style="display:none">[^13][^14][^15][^16][^17][^18][^19][^20][^21][^22][^23]</span>

<div align="center">⁂</div>

[^1]: https://www.smartsheet.com/content-approval-workflow

[^2]: https://www.resourcespace.com/blog/dam-lifecycle-stages

[^3]: https://warsawdynamics.com/posts/build-a-smarter-workflow-with-approval-path-for-confluence/

[^4]: https://mockflow.com/flowchart-examples/document-approval-process-swimlane-diagram-example

[^5]: https://www.nature.com/articles/s41599-024-03811-x

[^6]: https://www.thomsonreuters.com/en/insights/articles/accuracy-in-ai

[^7]: https://carbondesignsystem.com/contributing/product-development-lifecycle/

[^8]: https://build.fhir.org/ig/HL7/crmi-ig/artifact-lifecycle.html

[^9]: https://docs.developers.optimizely.com/content-management-system/docs/content-approvals

[^10]: https://www.nngroup.com/articles/ai-hallucinations/

[^11]: https://blog.neosage.io/p/the-prompt-lifecycle-every-ai-engineer

[^12]: https://www.rws.com/blog/behind-ai-hallucinations-when-model-errors-are-really-training-data-problems/

[^13]: https://journaljammr.com/index.php/JAMMR/article/view/2713

[^14]: https://accp1.onlinelibrary.wiley.com/doi/10.1002/jcph.784

[^15]: http://www.biodiversity-science.net/EN/10.17520/biods.2017248

[^16]: https://brill.com/view/journals/ils/1/1/article-p116_6.xml

[^17]: https://www.semanticscholar.org/paper/96c24c81f01d5e97926946967c9d745261edbba9

[^18]: http://proceedings.spiedigitallibrary.org/proceeding.aspx?doi=10.1117/12.473895

[^19]: https://onepetro.org/SPEADIP/proceedings/20ADIP/20ADIP/D041S114R001/452160

[^20]: https://www.semanticscholar.org/paper/73588ac2dc6d7e394ad69369eae38e9b10e1bf82

[^21]: https://arxiv.org/html/2508.03860

[^22]: https://discourse.ubuntu.com/t/canonicals-new-design-system-towards-a-design-system-ontology/70367

[^23]: https://www.jotform.com/blog/content-approval-workflow/

