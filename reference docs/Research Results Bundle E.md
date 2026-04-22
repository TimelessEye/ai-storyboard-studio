<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 현재 프로젝트 상황입니다.

- V2 authority gate는 low-info 값을 approved로 올리지 않도록 설계되어 있습니다.
- 그러나 대본에 외형 근거가 부족하면 캐릭터 카드가 “확정 가능한 외형 근거 부족”으로 비어 보입니다.
- 언니는 biometric/styling 후보가 모두 비어 있습니다.
- 엘라 styling은 pass cache에는 `sleeveless dress`와 `A sleeveless midi dress with a soft silhouette` 후보가 있었지만 최종 review/candidate에는 남지 않았습니다.
- `light pink cardigan`은 removable layer로 보존됩니다.

질문:

1. 이 상황에서 authority gate를 유지하면서도 사용자가 볼 수 있는 캐릭터 창작 초안을 제공하려면 어떤 구조가 가장 안전한가요?
2. `sleeveless dress` 같은 약한 후보는 approved 금지하되 review-only candidate로 보존해야 하나요?
3. `pass_2r_biometric_recovery`의 enrichment-only 결과는 authority가 아니라 concept candidate로 보여줘도 되나요?
4. 만약 보여준다면 어떤 provenance/evidence label을 붙여야 하나요?
5. 이 설계를 구현할 때 가장 위험한 사이드이펙트는 무엇인가요?

1에서는 authority gate를 그대로 유지하고, 그 바깥에 “AI 창작 초안 전용 레이어”를 하나 더 두는 구조가 가장 안전합니다. 2~6은 그 전제를 깔고 정리할게요.[^1][^2][^3]

***

## 1. authority gate를 유지하면서 창작 초안을 보여주는 구조

목표:

- `approved`/`canonical` 레이어는 그대로 엄격하게 유지.
- 대신 별도 `creative_drafts` 레이어에 pass별 후보를 review-only로 보존하고, UI는 이 레이어를 “AI 제안” 섹션으로 보여줌.[^4][^2][^5][^1]

추천 구조:

```json
{
  "characterId": "ella",
  "canonical": {
    "biometric": { /* V2 gate 통과한 값만 */ },
    "styling": { /* light pink cardigan 등 removable layer 포함 */ }
  },
  "creativeDrafts": {
    "styling": [
      {
        "candidateId": "sty_001",
        "sourcePass": "pass_cache_styling",
        "text": "sleeveless dress",
        "detailLevel": "low",
        "lifecycleStatus": "review_only",
        "authorityLevel": "non_canonical",
        "eligibleForApproval": false
      },
      {
        "candidateId": "sty_002",
        "sourcePass": "pass_cache_styling",
        "text": "A sleeveless midi dress with a soft silhouette",
        "detailLevel": "medium",
        "lifecycleStatus": "review_only",
        "authorityLevel": "non_canonical",
        "eligibleForApproval": false
      }
    ],
    "biometric": [
      {
        "candidateId": "bio_001",
        "sourcePass": "pass_2r_biometric_recovery",
        "role": "enrichment_only",
        "lifecycleStatus": "review_only",
        "authorityLevel": "non_canonical",
        "eligibleForApproval": false
      }
    ]
  }
}
```

- 프로덕션 프롬프트/`canonicalInternalView`는 오직 `canonical`만 읽습니다.[^2][^3][^4]
- UI에는 “AI 디자인 초안(작품 설정에 아직 반영되지 않음)” 섹션을 별도로 두고 `creativeDrafts`만 보여줍니다.[^6][^7][^8]

이렇게 하면 “언니”처럼 canonical이 비어 있는 카드에도, 오른쪽 패널에 AI 초안 섹션을 띄워 사용할 수 있습니다.

***

## 2. `sleeveless dress` 같은 약한 후보의 처리

이전 답변에서 이야기한 것처럼, 약한 후보도 “실루엣 힌트”로는 쓸 만하지만 canonical로 올리기에는 부족한 경우가 많습니다.[^9][^10]

- **권장**:
    - `creativeDrafts.styling`에 `detailLevel: "low"` / `strength: "weak"`로 저장.
    - `eligibleForApproval: false`로 두어 UI에서 “승인” 버튼이 아예 안 뜨게 합니다.[^3][^1][^2]
- UI:
    - 기본 뷰에서는 숨기거나, “추가 아이디어” 탭에 넣어서 opt‑in으로만 보이게.
    - 툴팁: “정보가 부족한 간단한 아이디어입니다. 최종 설정으로 승인할 수 없습니다.”

이렇게 하면 authority gate 정책(“low‑info는 approved 금지”)을 그대로 유지하면서도, 아트팀에게는 참고용 아이디어로 노출할 수 있습니다.[^5][^1][^2]

***

## 3. `pass_2r_biometric_recovery` 결과를 concept candidate로 보여도 되는가

가능하지만, **절대 biometric fact로 보지 않는다는 전제가 필요**합니다.[^11][^7][^8]

조건:

- 저장 위치: `creativeDrafts.biometric` 또는 `biometric_enrichment_candidates`.
- 공통 플래그:
    - `authorityLevel: "non_canonical"`
    - `role: "enrichment_only"`
    - `eligibleForApproval: false` (이 pass에서 나온 값은 그대로 approved로 올릴 수 없도록 고정).[^1]
- 사용 스코프:
    - `usageScope: ["design_brief", "internal_art_direction"]`
    - `prohibitedUsage: ["production_prompt_without_manual_edit", "biometric_fact_inference"]`

이렇게 두고, UI에서는 “AI 추론 초안(대본 근거 없음)” 영역에만 표시하는 것이 안전합니다.[^7][^8][^6]

***

## 4. 보여줄 때 붙여야 하는 provenance / evidence label

AI 거버넌스 쪽에서는 “모든 AI output은 승인 전까지 draft intelligence로 취급하고, 모델/버전/출처를 명시하라”고 권장합니다.[^12][^1]

각 candidate에 최소 다음 메타를 붙이는 것을 추천합니다:

```json
{
  "candidateId": "bio_001",
  "text": "early-20s female, slim build",
  "provenance": {
    "kind": "ai_enrichment",
    "sourcePass": "pass_2r_biometric_recovery",
    "model": "char-bio-enr-v2",
    "generatedAt": "2026-04-22T08:20:00Z"
  },
  "evidence": {
    "scriptSupport": "none",           // "direct", "indirect", "none"
    "basedOn": ["context_hints:unni"], // relation/role에서 온 경우 명시
    "riskLevel": "high"                // fact로 오인될 위험도
  },
  "labels": [
    "review_only",
    "non_factual_context",
    "design_brief_only"
  ]
}
```

UI 문구 예시:

- “AI가 관계/역할 표현을 바탕으로 추측한 외형 초안입니다. 대본에 직접 근거가 없으며, 작품 설정에 자동 반영되지 않습니다.”[^8][^6][^7]

***

## 5. 이 설계에서 가장 위험한 사이드이펙트

1. **authority 레이어로의 새는 경로**
    - 쿼리/뷰 설계 미스 때문에 `creativeDrafts`가 `canonicalInternalView`나 production prompt에 섞여 들어가는 것.[^4][^2][^3]
    - 방지책:
        - canonical 쿼리에 `authorityLevel = 'canonical'` 하드코딩.
        - 통합 테스트에서 “review_only만 존재할 때 프로덕션 프롬프트가 비어 있는지” 확인.[^13][^2]
2. **사용자가 초안을 author intent로 오해**
    - 라벨링/카피가 약해서, “AI가 보여준 게 곧 작가 의도일 것”으로 오해할 위험.[^6][^7][^8]
    - 방지:
        - 섹션 제목에 “AI 초안 / 대본 비근거”를 명시.
        - 색/아이콘으로 canonical과 명확히 구분.
3. **feedback loop로 인한 오염**
    - 나중 pass나 retraining에서 `creativeDrafts`를 마치 ground truth처럼 다시 사용하면, hallucinated design이 점점 굳어짐.[^11][^1]
    - 방지:
        - 학습/추론 파이프라인에서 `authorityLevel != 'canonical'` 데이터는 훈련/추론 grounding에 사용하지 않는 규칙.
4. **stereotype 강화**
    - `pass_2r_biometric_recovery`가 “언니=성인 여성, slim, soft style”처럼 역할 기반 stereotype을 반복적으로 제안할 위험.[^14][^15][^16]
    - 방지:
        - enrichment 후보에는 항상 evidence 메타(`scriptSupport: "none"`)를 붙이고, 아트팀이 이를 비판적으로 검토하도록 UX 설계.
        - 필요하면 역할별 템플릿을 다양성 있게 설계해서 편향을 줄이기.
5. **UX 복잡도 증가**
    - canonical / creativeDraft / diagnostics가 섞이면서, 사용자에게 “어디를 수정해야 뭐가 바뀌는지”가 헷갈릴 수 있음.[^17][^18]
    - 방지:
        - “정식 설정 편집(Edit canonical)”과 “아이디어 살펴보기(View AI drafts)” 버튼을 분리.
        - promote 플로우도 “AI 초안 → 편집 → 승인”으로 3단계로 명확히 보여 주기.[^19][^18][^20]

요약하면, 지금의 V2 authority gate는 그대로 두고, 그 바깥에 non‑canonical `creativeDrafts` 레이어를 만들어 `sleeveless dress`, `pass_2r_biometric_recovery` 결과를 전부 review‑only로 수용하는 구조가 가장 무난합니다.[^8][^2][^5][^4][^1]
이 레이어는 “아이디어 뷰 + 명시적 provenance/evidence 라벨 + approval 불가”를 기본 정책으로 두고, canonical로의 승격은 별도의 수동 promote 플로우에서만 가능하게 설계하면 됩니다.
<span style="display:none">[^21][^22][^23][^24][^25][^26][^27][^28][^29][^30][^31]</span>

<div align="center">⁂</div>

[^1]: https://michaelsemer.com/ai-content-governance-hallucinations-approval-workflows/

[^2]: https://appmaster.io/blog/draft-published-records-versioning

[^3]: https://www.sanity.io/glossary/drafts--publishing-workflow

[^4]: https://www.datocms.com/docs/general-concepts/draft-published

[^5]: https://virtuall.pro/blog-posts/digital-asset-management-best-practices

[^6]: https://idevie.com/accessibility/ai-hallucinations-what-designers-need-to-know

[^7]: https://www.nngroup.com/articles/ai-hallucinations/

[^8]: https://lightrains.com/blogs/designing-for-ai-hallucinations-ux-trust/

[^9]: https://www.pixelsanctuary.com/tutorials/character-design-silhouette

[^10]: https://anatomy4sculptors.com/blog/character-design/

[^11]: https://www.ibm.com/think/topics/ai-hallucinations

[^12]: https://www.linkedin.com/pulse/canonical-prompts-living-specs-how-i-keep-ai-work-honest-hinkle-rtgwc

[^13]: https://doc.en.universe-data.ru/6.10.0-EE/content/guides/data_operator/singlerecords/draftcompare.html

[^14]: https://aclanthology.org/2021.emnlp-main.39.pdf

[^15]: https://arxiv.org/pdf/2411.05227.pdf

[^16]: https://dl.acm.org/doi/10.20380/GI2018.21

[^17]: http://arxiv.org/pdf/2402.09894.pdf

[^18]: https://kontent.ai/blog/content-approval-workflows/

[^19]: https://aicanblog.com/posts/designing-an-approval-workflow-for-ai-assisted-publishing/

[^20]: https://rakosmediagroup.com/human-ai-content-workflow-marketing/

[^21]: https://ojs.bonviewpress.com/index.php/AIA/article/view/7141

[^22]: https://academic.oup.com/rheumatology/article/doi/10.1093/rheumatology/keae163.221/7656279

[^23]: https://arxiv.org/ftp/arxiv/papers/2402/2402.05142.pdf

[^24]: https://dl.acm.org/doi/pdf/10.1145/3613904.3641969

[^25]: http://arxiv.org/pdf/2502.19532.pdf

[^26]: https://arxiv.org/pdf/2502.15237.pdf

[^27]: https://onlinelibrary.wiley.com/doi/pdfdirect/10.1002/leap.1570

[^28]: https://stackoverflow.com/questions/78295970/best-practice-for-draft-published-states

[^29]: https://www.linkedin.com/pulse/when-ai-makes-things-up-understanding-hallucinations-what-rodrigues-cdruf

[^30]: https://www.ucl.ac.uk/library/about-us/records-office/version-control-electronic-records

[^31]: https://knowledge.navvis.com/docs/published-version-vs-draft-version

