<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 현재 파이프라인에서 pass cache에는 후보가 있었지만 최종 reviewDisplay/candidateDisplay에는 남지 않는 문제가 있습니다.

질문:

1. pass_1/pass_2/pass_2r에서 나온 후보를 최종 review-only candidate로 보존하는 안전한 구조는 무엇인가요?
2. 후보가 low-info라서 approved는 불가능하지만 UI 검토에는 유용할 때, 어디에 저장해야 하나요?
3. candidateDisplay, reviewDisplay, diagnostics, projectedState, canonicalInternalView의 역할을 어떻게 분리해야 하나요?
4. 후보를 2~3개 대안으로 저장하고 사용자가 하나를 promote하는 구조는 어떻게 설계해야 하나요?
5. promote 시 selectedSource는 manual_override가 되어야 하나요, author_intent가 되어야 하나요?
6. 승인 전 후보가 production prompt나 legacy field로 새지 않게 하는 테스트 기준은 무엇인가요?

pass별 후보는 “캐시 안에서만 잠깐 있다 사라지는 값”이 아니라, 별도의 candidate 레이어에 review-only 상태로 영구 보존하고, production에서 읽는 canonical 뷰와는 물리적으로 분리하는 쪽이 가장 안전합니다. 질문별로 정리해 볼게요.[^1][^2][^3]

***

## 1. pass_1/pass_2/pass_2r 후보를 review-only candidate로 보존하는 구조

패턴은 CMS/DAM의 “draft vs published record” 모델과 거의 같습니다.[^3][^1]

- **캐시는 캐시, 후보는 별도 테이블/컬렉션**
    - `pass_cache`는 각 pass에서 나오는 raw 결과와 점수, 디버그 정보를 담는 휘발성 레이어.
    - 이와 별도로 `design_candidates` 컬렉션을 두고, “UI에 보여줄 가치가 있는 후보”는 여기로 **복사**해서 보존합니다.
- **각 pass에서 승격 기준을 명시**
    - `pass_n` → `design_candidates`로 승격하는 조건을 코드로 고정:
        - 예: “스코어 ≥ threshold 또는 diversity 기준을 만족하는 상위 N개”.
- **candidate 레코드에 pass 출처를 남김**
    - `sourcePass: "pass_1" | "pass_2" | "pass_2r"`
    - `generationId`, `modelVersion`, `timestamp` 등 traceability 메타데이터.[^2][^4]

구조 예:

```json
"pass_cache": {
  "pass_1": [...],
  "pass_2": [...],
  "pass_2r": [...]
},
"candidates": [
  {
    "candidateId": "cand_123",
    "sourcePass": "pass_2r",
    "lifecycleStatus": "review_only",
    "authorityLevel": "non_canonical",
    "biometricDraft": {...},
    "stylingDraft": {...}
  }
]
```

이렇게 하면 캐시가 flush되어도 `candidates`에는 review-only 후보가 남습니다.[^1][^2]

***

## 2. low-info지만 UI 검토에는 유용한 후보의 저장 위치

승인 가능한 수준은 아니지만 “생각거리/영감”으로 쓸 수 있는 후보는, canonical과 분리된 **diagnostic candidates**나 `weak_candidate` 태그로 같은 `candidates` 컬렉션 안에 보관하는 게 좋습니다.[^4][^2]

예:

```json
"candidates": [
  {
    "candidateId": "cand_lowinfo_01",
    "lifecycleStatus": "review_only",
    "infoLevel": "low",
    "strength": "weak",
    "uiVisibility": "diagnostic_only",  // 기본 UI에는 숨기고, 고급 모드에서만 표시
    "biometricDraft": {...maybe null...},
    "stylingDraft": {
      "outfit_silhouette": "sleeveless_dress"
    }
  }
]
```

- 핵심은 **canonical 레이어와 동일한 스키마를 쓰되, `authorityLevel = non_canonical`, `uiVisibility`로 등급을 나누는 것**입니다.[^3]

***

## 3. candidateDisplay / reviewDisplay / diagnostics / projectedState / canonicalInternalView 역할 분리

용어를 약간 정리해서 레이어별로 구분해보면:

- **diagnostics**
    - 목적: 모델/파이프라인 디버깅, 성능 분석.
    - 내용: pass별 raw 출력, 스코어, 필터링 사유, 실패 이유 등.[^2][^4]
    - UI: 일반 유저에게는 안 보여주거나, 개발자 모드에서만 표/로그 형태로 노출.
- **candidateDisplay**
    - 목적: “이런 것도 나왔었다”를 한눈에 보여주는 후보 목록 UI.
    - 내용: 현재 세션에서 생성된 후보들 중, 사람이 검토 가능하다고 판단된 subset(보통 썸네일+요약 텍스트).[^5]
    - 특징: session-scoped일 수도 있고, global `candidates`의 view일 수도 있음.
- **reviewDisplay**
    - 목적: 실제 승인/수정/비교를 수행하는 화면.
    - 내용: `candidates` 중 `lifecycleStatus = "review_only"`인 것 + 이미 승인된 canonical을 나란히 비교.[^6][^3]
    - 특징: 여기서만 “promote / edit / reject” 액션을 제공.
- **projectedState**
    - 목적: 승인이 이루어졌을 때 시스템이 어떻게 보일지 “미리보기” (what-if view).
    - 내용: 현재 canonical + 사용자가 UI에서 임시로 선택한 후보/수정안을 합성한 가상 상태.[^3]
    - 특징: DB에는 커밋되지 않고, 세션/초안 레벨에서만 존재.
- **canonicalInternalView**
    - 목적: 실제 프로덕션에서 사용하는, 유일한 “정본” 뷰.
    - 내용: `approved_design`, `selectedValue`, `approvedPrompt` 등만 포함된 읽기 전용 projection.[^1][^3]
    - 특징: 오직 승인된/수동 입력된 값만 포함; `review_only`나 `diagnostic` 레이어는 여기서 완전히 제외.

요약하면:

- diagnostics = 디버깅용 원시 로그 레이어,
- candidates = 영구 저장된 review-only 초안 레이어,
- candidateDisplay/reviewDisplay/projectedState = 이 둘을 각각 “보기/승인/미리보기”로 나누어 보여주는 UI 뷰,
- canonicalInternalView = 프로덕션에서 읽는 단일 소스입니다.[^5][^2][^1][^3]

***

## 4. 후보 2~3개를 저장하고 사용자가 하나를 promote하는 구조

콘텐츠 워크플로에서도 “여러 draft 버전을 보여주고 하나를 ‘Publish’로 승격”하는 패턴이 일반적입니다.[^7][^1][^3]

데이터 구조 예:

```json
"candidates": [
  {
    "candidateId": "cand_A",
    "groupId": "char_001_v1",
    "lifecycleStatus": "review_only",
    "isPreferred": false
  },
  {
    "candidateId": "cand_B",
    "groupId": "char_001_v1",
    "lifecycleStatus": "review_only",
    "isPreferred": false
  },
  {
    "candidateId": "cand_C",
    "groupId": "char_001_v1",
    "lifecycleStatus": "review_only",
    "isPreferred": false
  }
],
"approved_design": null
```

UI:

- 같은 `groupId`(같은 캐릭터·같은 배치) 내 후보 2~3개를 카드로 표시.
- 카드별로 “선택(Promote to approved)” 버튼 제공.

promote 로직:

1. 선택된 후보를 복사해서 `approved_design`에 저장.
2. `approved_design.selectedSource = "user_approved_ai_draft"` (아래 5번 참조).[^8][^1]
3. 선택된 후보의 `lifecycleStatus = "promoted"`, 나머지는 그대로 `review_only` 혹은 `retired`로 두고 이력용으로 남김.

***

## 5. promote 시 selectedSource는 manual_override vs author_intent?

승인 이벤트는 “사람이 디자인을 고르고 승인했다”이지, “작가가 명시한 fact를 시스템이 발견했다”는 게 아닙니다. 따라서:

- **`author_intent`**:
    - 스크립트/어노테이션처럼, 작가가 직접 남긴 외형 묘사에서만 사용.
- **`manual_override` 또는 `user_approved_ai_draft`**:
    - AI가 제안한 후보를 사용자가 선택/수정 후 승인한 경우에 사용.[^9][^8]

더 세분화하려면:

- `selectedSource = "manual_input"`: 유저가 완전 수동으로 작성.
- `selectedSource = "user_approved_ai_draft"`: AI 후보를 선택/약간 수정 후 승인.
- `selectedSource = "client_locked"`: 클라이언트/저작권자 측에서 확정한 값.

이렇게 두고, `author_intent`는 오직 **원작 텍스트와 직접 링크가 있는 fact**에만 써야 “AI 초안이 author 의도처럼 보이는 오염”을 피할 수 있습니다.[^10][^8]

***

## 6. 승인 전 후보가 production prompt/legacy field로 새지 않게 하는 테스트 기준

CMS·DAM 쪽 베스트 프랙티스는 “Draft와 Published를 물리적으로 분리하고, Published만 public API·템플릿에서 읽도록 테스트하는 것”입니다.[^11][^1][^3]

여기에 맞춘 테스트 기준:

1. **스키마 레벨 가드**
    - `canonicalInternalView`를 만드는 쿼리/뷰에서:
        - `WHERE lifecycleStatus = 'approved'` 또는
        - `authorityLevel = 'canonical'` 같은 필터가 반드시 들어가야 합니다.
    - 통합 테스트: `review_only` 후보를 넣고 canonical 뷰를 읽었을 때 어떤 필드에서도 그 값이 나오지 않는지 확인.[^1][^3]
2. **prompt builder 단위 테스트**
    - 프로덕션 prompt를 생성하는 함수에:
        - `input: canonicalInternalView only`를 강제하고, `candidates` / `diagnostics`에 접근하지 못하게 인터페이스를 분리.[^8]
    - “review_only candidate만 존재, approved 없음” 상황에서:
        - prompt가 “생성 불가” 에러를 내거나, 기본값만 사용하는지 검증.
3. **legacy field 마이그레이션 테스트**
    - 레거시 필드(예: `legacyPrompt`)를 재작성할 때:
        - 승인된 값만을 소스로 사용하는지 체크.
    - 마이그레이션 스크립트에:
        - `assert candidate.authorityLevel != 'non_canonical'` 같은 보호 로직.
4. **엔드투엔드 워크플로 테스트**
    - 시나리오:
        - 후보 3개 생성 → 하나도 승인하지 않은 상태에서 프로젝트를 렌더.
        - 결과 이미지/로그를 검사해서 review-only 값이 사용되지 않았는지 확인.[^8][^3]
    - 승인 후 다시 렌더해서, 이번에는 승인된 candidate만 반영되는지 비교.
5. **메타데이터 smoke test**
    - 모든 생산된 프롬프트/이미지 메타데이터에:
        - `designSource`(예: `"author_fact"`, `"manual_input"`, `"user_approved_ai_draft"`)를 기록하고,[^2]
    - 승인 전에는 `"ai_draft_preview_only"`가, 승인 후에는 `"user_approved_ai_draft"` 이상만 등장하는지 검사.

이 기준들을 CI에 넣어 두면, pass cache에 있던 후보가 우연히 legacy field나 production prompt로 새는 버그를 꽤 안정적으로 잡을 수 있습니다.[^8][^2][^3][^1]
<span style="display:none">[^12][^13][^14][^15][^16][^17][^18][^19][^20][^21][^22][^23][^24]</span>

<div align="center">⁂</div>

[^1]: https://appmaster.io/blog/draft-published-records-versioning

[^2]: https://virtuall.pro/blog-posts/digital-asset-management-best-practices

[^3]: https://www.sanity.io/glossary/drafts--publishing-workflow

[^4]: https://dev.to/giladmaayan/all-you-need-to-know-about-digital-asset-management-tools-34g0

[^5]: https://uxcontent.com/7-ways-ux-writers-manage-version-control-in-figma/

[^6]: https://www.screendragon.com/blog/content-approval-workflow-meaning-best-practices/

[^7]: https://www.contentstack.com/blog/all-about-headless/content-approval-workflow-guide

[^8]: https://storyteq.com/blog/how-do-ai-content-generation-tools-handle-content-approval-workflows/

[^9]: https://dl.acm.org/doi/10.1145/3716640.3716651

[^10]: https://fiveable.me/film-aesthetics/unit-9/character-development-visual-elements/study-guide/bDBwGUOoBNymfZCo

[^11]: https://www.contensis.com/community/blog/speed-up-content-approval-with-defined-workflows-roles-and-permissions

[^12]: https://linkinghub.elsevier.com/retrieve/pii/S1876285924005448

[^13]: https://arxiv.org/abs/2507.07551

[^14]: https://academic.oup.com/jcem/article-lookup/doi/10.1210/jc.2016-2466

[^15]: https://www.acpjournals.org/doi/10.7326/M15-1169

[^16]: https://www.jstage.jst.go.jp/article/jjam/31/1/31_16-14/_article/-char/ja/

[^17]: https://www.semanticscholar.org/paper/fc1bb948271193e67e38b2e8242f9776023e3fa3

[^18]: https://www.semanticscholar.org/paper/23148a505c55cbac9ad2031c760e334e047a21e9

[^19]: https://www.smartsheet.com/content-approval-workflow

[^20]: https://www.grantthornton.com/insights/survey-reports/asset-management/2026/asset-management-insights-2026-ai-impact-survey-report

[^21]: https://fnality.com/news/rails-arent-rules-why-digital-asset-markets-need-governance-to-scale

[^22]: https://stackoverflow.com/questions/1871248/create-approve-edit-approve-pattern-for-site-content

[^23]: https://support.reviewstudio.com/home/approval-workflows

[^24]: https://www.orangelogic.com/blog/digital-asset-taxonomy-best-practices

