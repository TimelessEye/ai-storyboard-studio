<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 이미지 생성 앱에서 캐릭터의 외형 묘사가 부족한 경우, 생체(biometric)와 스타일링(styling)을 창작 후보로 보강해야 합니다.

질문:

1. biometric 창작 후보는 어떤 최소 축을 가져야 하나요? 예: 얼굴 비율, 눈/코/입 배치, 체형/비율, 실루엣 등.
2. styling 창작 후보는 어떤 최소 축을 가져야 하나요? 예: 머리, 의상 실루엣, 팔레트, 불변 디자인 노트 등.
3. A-tier 캐릭터와 B/C-tier 캐릭터의 창작 후보 기준을 다르게 둬야 하나요?
4. 근거가 없을 때 palette나 hair를 어떻게 생성해야 하며, 이것을 fact가 아니라 design_default로 표시하려면 어떻게 해야 하나요?
5. “sleeveless dress”처럼 약하지만 쓸 수 있는 후보는 버려야 하나요, 아니면 review-only candidate로 보존해야 하나요?
6. 같은 얼굴/비슷한 실루엣으로 수렴하는 generic collapse를 막기 위한 contrastive design 방법은 무엇인가요?
7. 창작 후보를 자연어로 합성할 때 slot detail을 잃지 않기 위한 템플릿 또는 제한 재작성 방식은 무엇인가요?

1~7 모두 “생체(biometric = 정체성을 규정하는 구조)”와 “스타일링(styling = 교체 가능한 외피)”를 분리한다는 가정으로 답변하겠습니다.

***

## 1. biometric 창작 후보의 최소 축

biometric은 “바꾸면 다른 사람처럼 보이는 것”을 기준으로 정의하는 게 안정적입니다. 최소로 잡을 수 있는 축은 다음 정도를 추천합니다.[^1][^2]

- **얼굴 전체 비율 / 두부–신체 비율**
    - 두부:신장 비율(예: 6두신, 7두신), 머리 크기 대비 어깨 폭, 팔다리 길이 비율.[^3][^4]
    - 이 축이 다르면 멀리서 봐도 다른 사람처럼 인식됩니다.[^4]
- **얼굴형과 턱 구조**
    - 얼굴형(타원형/각진/하트형/긴 얼굴 등), 턱선 각도와 길이, 턱끝의 뾰족/둥글기.[^4]
    - 얼굴 외곽(contour)은 “외부 특징”으로, 낯선 얼굴 식별에 크게 기여합니다.[^2]
- **눈/코/입의 크기·위치·간격**
    - 눈: 크기, 세로/가로 비율, 눈 사이 간격, 각도.[^5][^6]
    - 코: 길이, 콧대 높이, 콧볼 폭, 콧끝 모양.[^6]
    - 입: 폭, 두께, 입꼬리 각도.
    - 실제 얼굴 인식에서도 눈·코·입의 기하 관계가 주요 특징 벡터를 이룹니다.[^5][^6]
- **키/체형과 실루엣**
    - 키 범주(작은/보통/큰), 어깨 폭, 허리–골반 비율, 팔다리 두께.[^3][^4]
    - 실루엣(shape language: 원/사각/삼각 중심)을 캐릭터마다 다르게 잡으면, 얼굴을 가려도 구별이 잘 됩니다.[^7][^8][^9]

실무적으로는 biometric 슬롯을 다음 네 그룹으로 나누면 관리하기 좋습니다:

- `face_shape` (얼굴형+턱)
- `feature_layout` (눈/코/입의 위치·간격)
- `body_proportion` (두부/신체 비율, 팔다리 비율)
- `overall_silhouette` (shape family + 키/체형 범주)

***

## 2. styling 창작 후보의 최소 축

styling은 “바꿔도 같은 사람으로 보이지만 분위기가 달라지는 것”으로 정의합니다.[^2]

- **헤어 스타일**
    - 길이(숏/미디/롱), 실루엣(스트레이트/웨이브/컬/뾰족), 볼륨, 앞머리 유무, 가르마 방향, 헤어라인.[^4]
    - 헤어는 “외부 특징”으로 낯선 얼굴 인식에 특히 크게 작용합니다.[^2]
- **의상 실루엣**
    - 상의/하의 또는 원피스 기준 실루엣(ストレ이트, A라인, H라인, 오버사이즈, 핏되는 실루엣).[^10][^4]
    - 도형(shape language: 둥근/각진/뾰족)을 실루엣에 반영해 성격을 전달합니다.[^7][^8][^9]
- **팔레트(색상 + 명도 구조)**
    - 전체 팔레트의 hue 범위(따뜻/차가운), 채도(고/저), value 분배(예: 60/30/10의 값 대비 규칙).[^11][^12]
    - 얼굴 주변을 가장 높은 대비의 영역으로 설정해 시선을 모으는 것이 캐릭터 디자인에서 자주 쓰입니다.[^13][^11]
- **불변 디자인 노트(Iconic elements)**
    - 항상 유지되는 아이콘 요소: 특정 액세서리, 무늬(체크, 줄무늬), 심볼(로고, 문양).[^9][^10]
    - 이 레이어는 “브랜드 시그니처”라서 팔레트/헤어가 바뀌어도 함께 유지됩니다.[^12]
- **표면 디테일 밀도**
    - 상·하체/얼굴 주변의 디테일 분포(패턴, 장식, 장비 등). 시선 흐름을 설계하기 위해 얼굴 주변 디테일을 집중시키고 다른 영역은 단순화하는 패턴이 권장됩니다.[^11][^13]

***

## 3. A-tier vs B/C-tier 기준을 다르게 할지

캐릭터 디자인에서는 주역 캐릭터의 실루엣·shape language·감정 범위를 더 풍부하게 설계하고, 조연은 단순하고 반복 가능한 패턴으로 설계하는 것이 일반적입니다.[^7][^9][^4][^12]

- **A-tier (주역)**
    - biometric:
        - 주요 축(얼굴형, feature layout, body proportion, silhouette)을 모두 명시적으로 잠궈 두는 편이 좋습니다.[^4]
    - styling:
        - 시즌/에피소드별로 여러 스타일링 세트를 가질 수 있도록 3~5개의 강하게 구분되는 후보를 생성.[^12]
    - 목표:
        - “멀리서도 바로 알아볼 수 있는 독립 아이콘”이 되는 것.[^4][^12]
- **B-tier (중요 조연)**
    - biometric:
        - 실루엣과 한두 개의 얼굴 특징(예: 코와 눈)을 강하게 차별화하되, 나머지는 작품 공통 템플릿을 재사용해 생산성을 확보.[^9][^7]
    - styling:
        - 팔레트/의상은 1~2개의 대표 룩만 생성.
- **C-tier (배경/단역)**
    - biometric:
        - 몇 개 archetype(키 작은 둥근 몸, 키 큰 마른 체형 등)으로 클러스터링해서 재사용.[^4]
    - styling:
        - 팔레트/헤어는 작품 전역 design_default에서 랜덤 샘플링 + 경미한 변형 정도로 제한.

즉, A-tier는 “biometric 다양성 + styling 다양성” 모두를 충분히 탐색하고, B/C-tier는 “biometric archetype + styling 최소화” 쪽으로 가져가는 게 합리적입니다.[^12][^4]

***

## 4. palette/hair를 근거 없이 생성할 때와 design_default로 표기하는 법

팔레트와 헤어에 대본 근거가 없으면, “작품 레벨 아트 디렉션”과 “캐릭터 역할/성격”만을 근거로 한 design_default로 취급해야 합니다.[^7][^4][^12]

### 생성 전략

- **작품 공통 팔레트에서 샘플링**
    - 작품/시리즈 전체에 미리 정한 global palette(예: 따뜻한 색 위주, 저채도 중심)에서 캐릭터 팔레트를 샘플링.[^11][^12]
    - 60/30/10처럼 명도 대비 규칙을 유지하면 어떤 팔레트라도 시각적으로 안정적입니다.[^11]
- **역할 기반 색 상징 사용**
    - shape/색 이론에서 원·사각·삼각과 색 조합이 성격 인식에 영향을 준다는 논의가 있습니다.[^7][^9][^4]
    - 예: 보호자/리더형은 사각형 실루엣 + 안정감 있는 중·저채도 팔레트, 트릭스터형은 삼각형 실루엣 + 고채도 포인트 컬러 등.
- **헤어 스타일 기본값**
    - 시대/지역/장르(현대 한국 고등학교, SF 군대 등)에 따라 몇 가지 canonical 헤어 템플릿을 정의한 뒤 샘플링.[^4]
    - 낯선 얼굴 인식에서 머리·귀·얼굴 컨투어가 중요한 외부 특징이므로, 아트 디렉션에 맞는 다양성을 확보하는 것이 좋습니다.[^2]


### design_default로 표기하는 스키마 예

```json
"design_default": {
  "hair": {
    "value": {
      "length": "medium",
      "shape": "straight_with_bangs",
      "color": "dark_brown"
    },
    "source": "ai_generated_default",
    "authorityLevel": "non_canonical",
    "basedOn": {
      "projectPaletteId": "proj_pal_01",
      "genrePreset": "modern_school_drama"
    }
  },
  "palette": {
    "value": {
      "primary": "#30475e",
      "secondary": "#f2a365",
      "accent": "#f5f5f5"
    },
    "source": "ai_generated_default",
    "authorityLevel": "non_canonical"
  }
}
```

- fact 레이어에는 절대 이 값을 복사하지 않고, `source`와 `authorityLevel`로 “대본 근거 없음, AI 기본값”임을 명시합니다.[^14][^15]

***

## 5. 약한 후보(예: “sleeveless dress”)를 버릴지, review-only로 보존할지

패션/의상 디자인에서는 실루엣과 선(line)이 체형 인식과 분위기에 큰 영향을 주기 때문에, “sleeveless dress” 정도의 정보도 충분히 방향성을 갖는 styling candidate가 될 수 있습니다.[^16][^10]

권장 방침:

- **버려야 하는 경우**
    - 작품의 시대/장르/문화 코드와 명백히 충돌하는 경우(예: 중세 기사 세계관인데 슬리브리스 미니드레스).
    - 이미 더 구체적이고 호환되는 후보에 완전히 포함(subsumed)되는 경우.
- **보존해도 좋은 경우**
    - 장르/톤과 양립 가능하고, 다른 후보와 다른 실루엣을 암시하는 경우(예: 자켓/팬츠 위주 캐릭터들 사이에서 하나 정도 슬리브리스 드레스 후보).[^4]
    - 이 경우 `concept_draft`의 styling 부분에만 _약한_ 후보로 넣고 `lifecycleStatus = "review_only"`로 표시합니다.

예:

```json
{
  "candidateId": "sty_weak_001",
  "kind": "concept_draft",
  "lifecycleStatus": "review_only",
  "strength": "low",
  "styling": {
    "outfit_silhouette": "sleeveless_dress",
    "detailLevel": "coarse"
  }
}
```

이렇게 하면 UI에서 “아이디어 스케치 수준”으로 보되, 기본 라우팅/자동 프롬프트에는 사용하지 않게 할 수 있습니다.

***

## 6. generic collapse(같은 얼굴/실루엣으로 수렴)를 막는 contrastive design 방법

same-face syndrome을 피하려면 눈만 바꾸는 수준으로는 부족하고, 눈·코·입·실루엣을 동시에 다양화해야 한다는 지적이 있습니다. shape language·실루엣 이론에서도 캐릭터별로 뚜렷한 도형·비율 차이를 권장합니다.[^7][^8][^17][^9][^18][^4][^12]

실용적인 contrastive 방법:

- **shape family 분할**
    - 캐릭터마다 dominant shape(원/사각/삼각/유기형)를 지정하고, 같은 티어 안에서는 shape family 중복을 최소화.[^8][^9][^4][^7]
    - 예: 주인공=원+약간의 삼각, 라이벌=삼각+약간의 사각, 멘토=사각+원 포인트 등.[^12]
- **얼굴 feature vector에 거리 최소 기준 부여**
    - 각 캐릭터의 biometric을 벡터(얼굴형, 눈 크기/간격, 코 길이, 입 폭 등)로 보고, 캐스팅 내 최소 거리(유사도) 제한을 둡니다.[^6]
    - “특정 임계값 이하로 비슷해지면 재샘플링” 규칙을 두는 식.
- **실루엣 IoU(겹침) 제한**
    - 캐릭터 실루엣을 마스크로 렌더링해서, 캐릭터 쌍마다 IoU가 일정 값 이상이면 한쪽의 proportion을 강제 조정.[^4]
    - 이는 실제 캐릭터 디자인에서도 “검은 실루엣만 봐도 구별되게 하라”는 원칙과 일치합니다.[^9][^7][^4]
- **대조 프롬프트(contrastive prompts)**
    - 새 캐릭터 생성 시, 이미 존재하는 캐릭터와의 차이를 명시적으로 요구:
        - “A 캐릭터는 둥근 얼굴과 큰 눈, 짧은 다리를 갖고 있으므로, B 캐릭터는 각진 얼굴, 작은 눈, 긴 다리를 가져야 한다.” 같은 구조.[^7][^9][^12]
- **역할/성격 기반 분산**
    - shape·비율·팔레트를 성격·역할(히어로, 빌런, 사이드킥 등)과 매핑하는 테이블을 두고, 같은 역할 안에서도 “대조 쌍”을 만들도록 설계.[^9][^12]

이런 규칙을 파이프라인에 넣으면, 모델이 자연스럽게 “비슷한 얼굴로 수렴”하려는 경향을 제어할 수 있습니다.

***

## 7. 창작 후보를 자연어 프롬프트로 합성하면서 slot detail을 잃지 않는 템플릿/제한 재작성

프롬프트 라이프사이클 논의에서도, 구조화된 정보 → 자연어 변환에서 정보를 잃지 않도록 “구역별 템플릿”을 유지하라는 권고가 있습니다. 추천 패턴은:[^19][^20]

### 1) 구조화된 슬롯 유지

먼저 JSON 같은 구조형으로 슬롯을 묶습니다.

```json
{
  "biometric": {
    "face_shape": "long_oval_with_sharp_chin",
    "eyes": "small, narrow, wide-set",
    "nose": "long, straight",
    "mouth": "medium width, thin lips"
  },
  "styling": {
    "hair": "shoulder-length wavy hair with side part, dark brown",
    "outfit_silhouette": "fitted blazer and straight pants",
    "palette": "cool, desaturated blues with a small warm accent"
  },
  "scene": {
    "lighting": "overcast daylight",
    "camera": "mid-shot, eye-level"
  }
}
```


### 2) 섹션별 문자열 템플릿

이걸 한 번에 “자유 서술”로 넘기지 말고, 섹션별 템플릿을 사용합니다.

```text
[CHARACTER BIOMETRIC]
- face shape: {face_shape}
- eyes: {eyes}
- nose: {nose}
- mouth: {mouth}

[CHARACTER STYLING]
- hair: {hair}
- outfit silhouette: {outfit_silhouette}
- color palette: {palette}

[SCENE]
- lighting: {lighting}
- camera: {camera}
```


### 3) 최종 프롬프트로 합성할 때의 규칙

LLM/프롬프트 재작성기에게 다음과 같이 강하게 제한합니다.[^20]

- “아래 각 줄의 정보를 반드시 모두 포함하고, 각 줄의 핵심 형용사·명사를 삭제하거나 합치지 말 것.”
- “새로운 속성을 추가하지 말 것. 주어진 슬롯 외 속성은 쓰지 말 것.”
- “각 bullet은 한 문장으로만 풀어서 쓰되, 원문의 형용사를 그대로 사용하거나, 의미가 동등한 단어로만 치환할 것.”

예시:

```text
Generate a single English prompt for an image model.

Rules:
- You MUST include all details from each bullet below.
- Do NOT drop, merge, or add properties.
- Preserve the adjectives and nouns; you may only adjust word order.

[BIOMETRIC]
- face shape: long oval face with a sharp chin
- eyes: small, narrow, wide-set eyes
- nose: long, straight nose
- mouth: medium-width mouth with thin lips

[STYLING]
- hair: shoulder-length wavy dark brown hair with a side part
- outfit silhouette: fitted blazer and straight pants
- color palette: cool, desaturated blues with a small warm accent

[SCENE]
- lighting: overcast daylight
- camera: mid-shot, eye-level
```

이렇게 하면:

- 내부 시스템은 여전히 슬롯 단위로 diff/비교/버전관리를 할 수 있고,
- 외부 이미지 모델에는 자연어 한 줄로 전달되지만,
- 재작성 단계에서 slot detail이 누락되거나 “좋아 보이게 재구성”되면서 정보를 잃어버리는 일을 크게 줄일 수 있습니다.[^19][^20]

원하시면, 위 축들을 그대로 반영한 실제 스키마 초안(JSON Schema 수준)이나, A/B/C-tier별 candidate 생성 규칙을 더 구체적인 pseudo-code로 정리해 드리겠습니다.
<span style="display:none">[^21][^22][^23][^24][^25][^26][^27]</span>

<div align="center">⁂</div>

[^1]: https://www.biometricsinstitute.org/types-of-biometrics-face/

[^2]: https://jov.arvojournals.org/article.aspx?articleid=2776784

[^3]: https://80.lv/articles/character-design-development-from-concept-to-final-illustration

[^4]: https://anatomy4sculptors.com/blog/character-design/

[^5]: https://thescipub.com/abstract/ajassp.2009.1897.1901

[^6]: https://pdfs.semanticscholar.org/27ba/cc349e9de376420c108cbfaacccf425e8733.pdf

[^7]: https://dreamfarmstudios.com/blog/shape-language-in-character-design/

[^8]: https://vsquad.art/blog/understanding-shape-language-in-character-design

[^9]: https://www.characterbazaar.com/blogs/shape-theory-in-character-design

[^10]: https://www.semanticscholar.org/paper/be16d97a1ec56859dfb2ac8062d07d1bc403cd5f

[^11]: https://www.pixelsanctuary.com/tutorials/character-design-silhouette

[^12]: https://www.neolemon.com/blog/what-makes-good-character-design-unforgettable/

[^13]: https://www.lunaracademy.co/post/what-is-your-characters-silhouette-telling-you

[^14]: https://build.fhir.org/ig/HL7/crmi-ig/artifact-lifecycle.html

[^15]: https://www.resourcespace.com/blog/dam-lifecycle-stages

[^16]: https://www.ijfmr.com/research-paper.php?id=22630

[^17]: https://www.reddit.com/r/ArtCrit/comments/1o47kk2/one_more_try_with_same_face_syndrome/

[^18]: https://www.screentonescast.com/view/178

[^19]: https://blog.neosage.io/p/the-prompt-lifecycle-every-ai-engineer

[^20]: https://www.thomsonreuters.com/en/insights/articles/accuracy-in-ai

[^21]: http://www.atlantis-press.com/php/paper-details.php?id=25858309

[^22]: https://www.semanticscholar.org/paper/967b6829cbbae3ec3710f73a8662b114b1594a40

[^23]: https://www.cambridge.org/core/product/identifier/S000712500028656X/type/journal_article

[^24]: https://papyrus.bib.umontreal.ca/xmlui/bitstream/1866/28663/1/sketch2pose.pdf

[^25]: https://downloads.hindawi.com/journals/wcmc/2022/6577461.pdf

[^26]: http://arxiv.org/pdf/1706.02042.pdf

[^27]: https://developers.innovatrics.com/smartface/docs/manuals/biometry/introduction/

