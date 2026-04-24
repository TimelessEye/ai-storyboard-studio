# Variant UI 구현 & 파이프라인 Notes

> **범위**: Variant 선택 UI 설계, 버전 관리·이력 추적, 프롬프트 구조, 씬 전용 오버라이드 JSON, JSON + Git 관리, Author Intent vs Detected State UI

---

## 1. Variant UI 구현 설계

### Q. 캐릭터 시트 생성 시 Variant 선택이 필수인가요? 이미지 생성 창에도 Variant 토글이 필요한가요?

UI는 **"캐릭터 정체성(Base Identity)"과 "상황에 따라 바뀌는 의상(Variant)"을 철저히 분리**하는 방향으로 설계해야 합니다.

---

#### 1-1. 캐릭터 시트 생성 UI — Variant 선택은 필수가 아님

캐릭터 시트를 **처음 생성할 때는 Variant 선택이 필수가 되어서는 안 됩니다.**

파이프라인의 첫 번째 단계는 체형과 해부학적 구조가 명확히 드러나는 가장 단순한 의상·중립적 상태로 **Base Look을 먼저 확정(Lock)** 하는 것입니다.

따라서 캐릭터 시트 생성 UI는 **2단계 구조**로 설계합니다.

```
Step 1 (필수): Identity DNA 저장
  └─ 얼굴 구조, 체형, 기본 팔레트, Do/Don't 규칙 등 고정 정보 입력

Step 2 (선택): Variant Catalog 추가·관리
  └─ 확정된 Base Look 위에 의상·부상 상태 등을 모듈식으로 추가
```

---

#### 1-2. 이미지 생성 창 UI — Variant 선택 토글은 반드시 필요

**이것이 작업자의 실수를 막고 프롬프트 오염을 방지하는 핵심 UI입니다.**

현대적인 AI 스토리보드 툴은 텍스트 창 안에 의상을 길게 적도록 방치하지 않습니다.  
대신 **씬 전용 의상 오버라이드(Scene-specific clothing overrides) 필드를 UI 상에 독립적으로 제공**합니다.

사용자가 **드롭다운·토글 메뉴**로 사전 정의된 Variant ID (예: `school_uniform_v1`, `battle_armor_damaged`)를 선택하면:

1. 시스템 백엔드가 해당 샷 메타데이터에 Variant ID를 기록
2. 읽기 전용 '기본 캐릭터 텍스트 블록' 뒤에 '의상 배리언트 블록'과 관련 레퍼런스 이미지(어댑터)를 **자동 조립**하여 모델에 주입

---

#### 1-3. 이상적인 UI 흐름

```
캐릭터 관리 탭 (글로벌)
  ├─ [기본 외형 DNA 설정] ← 필수
  └─ [배리언트 목록 추가·관리] ← 선택

이미지 생성 탭 (씬·샷 단위)
  [캐릭터 선택 @Amy]
    ↓
  [Variant 선택 드롭다운 → '빨간 가죽 재킷']
    ↓
  [씬 묘사 프롬프트 입력 → '비 오는 네온사인 거리를 걷는다']
```

> **효과**: 작업자가 매 샷마다 의상 디테일을 기억해 텍스트로 다시 묘사할 필요가 없어지며, 캐릭터 얼굴 변형(Face drift)과 의상 연속성 오류를 시스템 레벨에서 방지합니다.

---

## 2. 버전 관리 & 이력 추적

### Q. 기본 외형과 배리언트의 버전 관리 및 이력 추적 방법은?

캐릭터 데이터를 소프트웨어 코드처럼 **단일 진실 공급원(Single Source of Truth)** 으로 취급하여 엄격하게 통제합니다.

#### 2-1. 명시적인 버전 태깅과 타임스탬프

배포되는 모든 시트·데이터 레코드에 다음 세 필드를 반드시 태깅합니다.

```json
{
  "character_id": "char_amy",
  "design_version": "v2.1",
  "export_timestamp": "2026-04-21T10:00:00Z"
}
```

→ 애니메이터·레이아웃 담당자·외부 벤더가 어떤 버전 기준으로 작업했는지 언제든 **역추적 가능**

#### 2-2. Write-once, Read-many 원칙

- 한 번 `approved`된 기본 외형·배리언트는 **읽기 전용(Read-only) 자산**으로 취급
- 수정 필요 시: 최종본 직접 수정(Freehand edits) 금지 → 새 버전 Draft 생성 후 처음부터 승인 절차 재실행
  - 예) `v1.0` → `v1.1` 신규 Draft 생성 → 리뷰 → 승인 → 병합

#### 2-3. 아카이빙을 통한 이력 보존

- 새 버전이 승인되어도 이전 버전 데이터를 **절대 삭제하지 않음**
- 이전 데이터의 상태 플래그를 `retired` / `deprecated` / `inactive`로 변경
  - 파이프라인(생성·렌더링)에서는 제외되지만 아카이브에 보존 → 언제든 이력 확인 가능

#### 2-4. 배리언트 단위의 독립적 버전 관리 & 변경 사유 기록

기본 외형은 그대로여도 특정 배리언트 디테일이 수정될 수 있습니다.

```
"armor_v1.1": {
  "version": "1.1",
  "change_note": "망토 추가 (added cape)",
  "status": "approved"
}
```

**Silent Change 방지**: 다운스트림 작업자들이 예고 없는 디자인 변경에 당황하지 않도록 변경 사유를 반드시 기록합니다.

#### 2-5. 섀도우 파이프라인(Shadow Pipelines) 운영

| 파이프라인 | 역할 |
|-----------|------|
| 프로덕션 본선 | 마지막으로 `approved`된 안전한 버전만 소비 |
| 섀도우 파이프라인 | 아트 팀이 새 버전 Draft를 프로덕션에 영향 없이 안전하게 실험·테스트 |

---

## 3. 프롬프트 구조 — DNA + 의상 결합

### Q. 캐릭터 DNA 데이터와 의상 데이터를 결합하는 프롬프트 구조 예시는?

모든 묘사를 한 문단에 뒤섞지 않고 **독립적인 블록으로 나누어 조립**하는 '프롬프트 격리(Prompt Isolation)' 구조를 사용합니다.

#### 3-1. 프롬프트 블록 조립 순서

```
[Style / Lighting Block]       ← 스타일 및 조명
[Character Identity Anchor]    ← 캐릭터 고유 DNA / 정체성 앵커 (읽기 전용)
[Active Variant / Outfit]      ← 활성화된 의상 배리언트
[Scene / Action]               ← 배경 및 행동

--negative [Negative Constraints]   ← 정체성 오염 방지 제약
```

#### 3-2. 실제 조립 예시

**Positive Prompt**

```
Cinematic lighting, 35mm photography
Emily Carter, 28-year-old woman, short dark brown hair, green eyes, light freckles, sharp jawline
wearing red leather jacket over a white t-shirt
walking in the rain, neon city street
```

**Negative Prompt**

```
no beard, no facial hair, no different hair color, no different uniform
```

#### 3-3. 핵심 조립 원칙

| 원칙 | 설명 |
|------|------|
| **DNA 블록 Verbatim 반복** | Identity Anchor 텍스트를 매 샷마다 원문 그대로 주입. 의역·변형 시 Face drift 발생 |
| **캐릭터 블록 ↔ 씬 블록 분리** | 정체성 블록을 전면 배치, 환경·행동 블록을 분리하여 뒤에 결합 |
| **부정 제약을 DNA 블록에 직접 결합** | 씬 묘사 뒤에 산발적으로 적지 않고 캐릭터 블록에 고정 |
| **다중 캐릭터 태그 + 위치 선언** | `[@amy on the left, @leo on the right]` 위치 지정 후 행동 묘사 → 누가 누구인지 명확히 통제 |

---

## 4. 씬 전용 오버라이드 JSON 스키마

### Q. 일회성 의상을 '씬 전용 오버라이드'로 구현하는 JSON 스키마 예시는?

일회성 의상·미세 변형은 **글로벌 캐릭터 JSON에 등록하지 않고**, 샷·씬 단위 메타데이터에 임시 오버라이드 속성을 부여하는 방식으로 처리합니다.

#### 4-1. 씬 전용 오버라이드 JSON 스키마 예시

Amy가 기본 교복(`school_uniform_v1`)을 입고 있지만, 특정 샷에서만 노란 우산을 들고 소매를 걷어 올린 상태를 구현한 샷 메타데이터:

```json
{
  "scene_id": "scene_04",
  "shot_id": "shot_04_02",
  "camera_angle": "medium_close_up",

  "characters_in_shot": [
    {
      "character_id": "char_amy",
      "base_state": "v3.0",

      "active_variant": "school_uniform_v1",

      "scene_overrides": {
        "temporary_accessories": ["yellow_umbrella"],
        "state_modifiers": ["sleeves_rolled_up", "wet_hair"],
        "prompt_injection": "holding a yellow umbrella, sleeves rolled up slightly"
      }
    }
  ],
  "scene_description": "raining heavily, neon street"
}
```

#### 4-2. 스키마 핵심 필드 설명

| 필드 | 역할 |
|------|------|
| `active_variant` | 캐릭터 DB에 이미 존재하는 **공식 승인 의상 ID**를 가리킴. AI 생성기가 기준점(Anchor)으로 불러옴 |
| `scene_overrides` | 샷·씬 레벨에서만 일시적으로 속성을 덮어쓰는 전용 객체 |
| `temporary_accessories` | 한 번만 등장하고 사라질 모자·우산·가방 등 일회성 소품 배열 |
| `state_modifiers` | 소매 걷기·옷 젖음 등 상태 변화 기록. 새 배리언트 없이 기존 레퍼런스 위 인페인팅·오버레이로 처리 가능 |
| `prompt_injection` | 최종 프롬프트 조립 시 '의상 배리언트 블록' 뒤에 일회성으로만 추가할 텍스트 |

#### 4-3. 파이프라인 조립 순서

```
1. DNA 블록 호출       → char_amy 고유 정체성 텍스트를 최우선으로 불러옴
2. 공식 의상 블록 호출 → active_variant: school_uniform_v1 묘사를 이어 붙임
3. 오버라이드 덧씌우기 → scene_overrides.prompt_injection 텍스트를 씬 블록에 결합
```

→ 캐릭터 DNA와 공식 의상 목록을 **건드리지 않은 채** 특정 샷의 일회성 변화만 안전하게 주입

---

## 5. JSON + Git 관리

### Q. JSON 데이터 구조를 Git으로 관리하는 구체적인 예시는?

'JSON + Git' 스택은 캐릭터 바이블을 소프트웨어 코드처럼 **완전한 통제** 하에 두는 가장 이상적인 파이프라인입니다.

#### 5-1. 브랜치를 활용한 섀도우 파이프라인 운영

| 브랜치 | 역할 | 데이터 조건 |
|--------|------|-------------|
| `main` | 프로덕션 본선 — 레이아웃·애니메이션·렌더링 부서가 참조 | `status: "approved"`만 존재 |
| `feature/*` | 아티스트의 실험용 섀도우 파이프라인 | `status: "draft"` — 프로덕션에 영향 없음 |

#### 5-2. 버전 태깅이 포함된 JSON 커밋 구조

```json
{
  "character_id": "char_amy",
  "design_version": "v2.1",
  "export_timestamp": "2026-04-21T10:00:00Z",
  "base_identity": {
    "status": "approved",
    "description": "28-year-old woman, short dark brown hair..."
  },
  "wardrobe_variants": {
    "winter_coat_v2": {
      "status": "draft",
      "parameters": { "colorway": "charcoal" }
    }
  }
}
```

`character_id` + `design_version` + `export_timestamp` 조합으로 특정 샷이 어떤 버전 기준으로 작업됐는지 **역추적 가능**

#### 5-3. Pull Request(PR)를 통한 공식 승인 절차

```
아티스트: feature 브랜치에서 "겨울 코트 추가" 작업 완료 → PR 오픈
  ↓
시스템: "DRAFT – 승인 대기 중" 워터마크 찍힌 리뷰용 시트 자동 생성
  ↓
리뷰 미팅: 디자인 승인
  ↓
승인권자: JSON 내 status → "approved" 변경 후 main 브랜치로 Merge
```

→ Git PR = 캐릭터 디자인의 **공식 Approval Gate**

#### 5-4. CI/CD 훅을 통한 시트 자동 직렬화(Serialization)

`main` 브랜치에 새 커밋 발생(= 새 설정 승인) 시 CI/CD 파이프라인이 자동으로:

1. 업데이트된 JSON 데이터를 읽어들여
2. 모든 최종 캐릭터 모델 시트(PDF·PNG)와 바이블 페이지를 **코드로 자동 재생성**

→ 작업자의 포토샵 직접 수정(Freehand edits)을 **원천 차단**하고, 시각 결과물과 백엔드 데이터의 100% 일치를 강제

> **추가 이점**: 누군가 색상을 잘못 변경해도 Git `blame`·히스토리로 언제·누가·어떤 의도로 변경했는지 즉시 파악하고 **롤백 가능**

---

## 6. Author Intent vs Detected State — UI 설계

### Q. 기획자 의도와 감지된 상태를 구분하는 UI 설계 팁은?

자동화 툴·모델의 감지 결과가 기획자의 공식 설정을 **조용히 덮어쓰는 것을 막고**, 작업자가 두 상태를 직관적으로 비교·제어할 수 있게 만드는 것이 핵심입니다.

#### 6-1. Dual-Track Display (두 트랙 병렬 표시)

스토리보드·샷 인스펙터 UI 패널에서 **'기획자 의도'와 '감지된 상태'를 나란히(side-by-side)** 배치합니다.

```
┌─────────────────────────────────────────────────────────┐
│  속성: 눈동자 색                                         │
│                                                         │
│  Author Intent   │  Detected State                      │
│  green ✅        │  teal  (신뢰도: 78%) ⚠️              │
│                                                         │
│  Active Source: [author_intent ▼]                       │
└─────────────────────────────────────────────────────────┘
```

두 정보가 한 화면에 동시에 노출 → Overwrite 오류·설정 불일치 발생 시 로그에 숨겨지지 않고 **즉각 시각적으로 감지**

#### 6-2. Active Selection 제어기

특정 속성(눈동자 색·감정 상태 등)의 **최종 권위값을 무엇으로 채택할지** 선택하는 드롭다운·토글을 UI에 제공합니다.

```
selected_source 선택지:
  ○ author_intent    ← 기획자가 직접 입력·승인한 공식 데이터
  ○ detected_state   ← 비전 모델·IE 시스템이 이미지에서 감지한 예측 결과
  ○ manual_override  ← 작업자가 수동으로 재정의
```

시스템은 선택된 `selected_source`에 따라 확정된 최종값(`selected_value`)을 **시각적으로 강조** 표시

#### 6-3. 신뢰도 점수 & 증거 포인터 노출

- **신뢰도(Confidence score)**: 비전 모델의 판단 신뢰도를 퍼센트나 색상 게이지로 'Detected State' 영역에 함께 표시
- **증거 포인터(Evidence pointers)**: 감지된 상태 값을 클릭하면 해당 판단의 근거가 된 **특정 프레임의 타임코드나 썸네일 이미지**가 팝업으로 표시

#### 6-4. 불일치 경고 시스템 (Mismatch Validation)

기획자 의도와 감지된 상태가 일치하지 않을 때 (예: 대본 상 '기쁨' → 모델이 '슬픔'으로 감지):

- UI 패널에 **즉각적인 시각적 경고·플래그** 표시
- 작업자가 리뷰 필요 항목을 빠르게 파악 → 모델 오류 수정 또는 기획 의도 업데이트 조치

> **장기적 이점**: 이 UI 패턴 적용 시 향후 DB 스키마·AI 툴이 업데이트되어도 창작자의 의도와 통제권을 잃지 않고 **안전하게 시스템 마이그레이션 가능**

---

## 미해결 파생질문

이 문서의 원본에는 별도의 파생질문 목록이 없습니다.  
아래는 내용상 자연스럽게 이어지는 **후속 탐구 주제**입니다.

| # | 주제 |
|---|------|
| 1 | CI/CD 파이프라인에서 시트 자동 직렬화(Serialization) 구체적인 구현 예시 |
| 2 | Git PR 승인 게이트에서 `status: "approved"` 변경을 강제하는 훅(Hook) 스크립트 예시 |
| 3 | Dual-Track Display UI에서 `selected_source` 변경 이력을 감사(Audit) 로그로 기록하는 방법 |
| 4 | 신뢰도 점수 임계값(threshold) 설정 기준 — 몇 % 미만일 때 경고를 띄울 것인가 |
| 5 | `scene_overrides.state_modifiers`를 인페인팅 파이프라인과 자동 연동하는 방법 |
| 6 | 다중 캐릭터 씬에서 `@tag + 위치` 기반 프롬프트 충돌을 방지하는 구체적인 아키텍처 |
