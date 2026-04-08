## Revised Addendum: Delta-Only Variant And Resolved-State Authority

### Scope Confirmation
- 이번 범위에서는 variant를 별도 캐릭터 시트나 별도 이미지 자산으로 확장하지 않습니다.
- variant는 `base` 위에 적용되는 `delta-only override`로 취급합니다.
- variant에서 명시되지 않은 mutable appearance 요소는 `remove`나 `re-infer`가 아니라 `keep-as-is / freeze`로 해석합니다.
- `base character sheet`는 가능한 한 `identity anchor` 중심으로 제한하고, 현재 장면의 outfit / hair / body condition / accessory / styling 권한은 `resolved appearance state`가 우선합니다.
- `Step4 authoritative / Step5 consumer` 원칙은 유지합니다. 예외는 legacy import 또는 bridge 복구뿐이며, 이 경우에도 Step5는 state를 재해석하지 않고 Step4 규칙으로 정규화된 state만 소비합니다.
- 구현은 이 addendum 승인 후에만 시작합니다.

### Variant Authority Model
- 캐릭터 상태는 `identityAnchor`와 `resolvedAppearanceState`로 분리합니다.
- `identityAnchor`는 biometric 중심입니다: 얼굴 구조, 피부 톤, 연령대, 기본 체형 인상 같은 변하지 않는 식별성입니다.
- `baseAppearanceInit`는 base styling text에서 추출한 최초 mutable baseline입니다.
- `resolvedAppearanceState`는 `baseAppearanceInit + active variant delta + carry-forward state`의 결과입니다.
- rerender / refresh / prompt recomposition 시 mutable appearance fallback source는 `base sheet image`가 아니라 `resolvedAppearanceState`입니다.
- `baseAppearanceInit`은 chain 시작 시 초기화 source로만 사용합니다. explicit invalidation 없이는 runtime fallback source로 되돌아가지 않습니다.

### 1. Variant Resolver: Hard Signal / Soft Hint Split
#### Hard Signals
- explicit location
- explicit time jump
- user-authored variant metadata
- previous `activeVariantId`
- explicit break
- manual override가 있으면 이것도 hard로 간주합니다

#### Soft Hints
- AI-inferred `continuityMode`
- scene summary
- narrative hints
- adjacency-based cinematic interpretation

#### Decision Order
1. manual override / explicit break 처리
2. explicit time jump / explicit location break 평가
3. user-authored variant metadata의 hard activation 조건 평가
4. hard match가 없으면 previous `activeVariantId` carry-forward 평가
5. 여전히 후보가 여러 개면 soft hint로 tie-break
6. 여전히 동률이면 metadata `priority`, 마지막으로 stable `variant_id` 순으로 결정

#### Resolver Rules
- hard signal만으로 단일 결정이 가능하면 soft hint는 완전히 무시합니다.
- soft hint는 `hard-eligible candidate set` 밖의 variant를 새로 선택할 수 없습니다.
- soft hint는 explicit break, explicit metadata match, manual override, previous active variant의 hard 유지 결정을 뒤집을 수 없습니다.
- soft hint는 override가 아니라 tie-break 또는 `no-hard-match` 보조 판단만 담당합니다.
- 최종 `activeVariantId`는 추론 결과가 아니라 persisted state 결정 결과입니다.
- `activeVariantId`와 `resolvedAppearanceState`는 explicit invalidation 전까지 유지됩니다.

### 2. collectRefImages() Priority Rewrite
#### Current-Scope Policy
- variant는 image branch가 아니라 `resolved appearance state`로 처리합니다.
- `collectRefImages()`는 variant-specific `reference_image`를 사용하지 않습니다.
- custom style reference는 `style-only, if present`입니다.
- character reference는 `biometric identity anchor` 용도입니다.

#### Priority
1. custom style reference: style-only, if present
2. scene의 focus / visible named character별 neutral combined sheet
3. neutral split이 없으면 combined sheet의 first usable neutral-like split
4. 그것도 없으면 no character ref

#### Authority Boundary
- `base character sheet / neutral combined sheet`가 authoritative인 범위:
  - biometric identity
  - 얼굴 골격
  - 피부 톤
  - 기본 인상
- `resolvedAppearanceState`가 authoritative인 범위:
  - current outfit
  - current hair styling / hair state
  - accessory on/off
  - body condition
  - damage / wetness / fatigue / dirt 같은 mutable styling state

#### Partial Variant Rule
- partial variant일 때 unspecified field는 `resolvedAppearanceState`에서 유지합니다.
- partial variant일 때 `base sheet image`의 outfit/hair bias로 fallback하지 않습니다.
- chain 시작 전 첫 scene에서만 `baseAppearanceInit`으로 mutable baseline을 초기화합니다.
- 그 이후 rerender에서는 `baseAppearanceInit`도 직접 fallback source로 재사용하지 않고, 이미 저장된 `resolvedAppearanceState`를 사용합니다.

#### Code-Level Guard Rails
- prompt composer는 reference image policy를 강화해 `sheet image governs biometric identity only`를 명시합니다.
- `resolvedAppearanceState`에 mutable override가 하나라도 있으면 composer가 `ignore outfit / hair / accessory styling from attached sheet` 규칙을 추가합니다.
- `collectRefImages()`는 character ref를 전달하더라도 current appearance authority를 부여하지 않습니다.

### 3. visualPromptSeed Appearance-Neutral Rule
#### Allowed
- pose
- action
- emotion
- framing
- gaze
- environment
- lighting

#### Forbidden
- named character clothing/hair restatement
- prop visual content restatement
- prop face visibility 재정의

#### Enforcement Layer
- authoritative enforcement는 `Step4 + shared resolver`입니다.
- `buildDerivedPromptCaches`는 authoritative state를 소비해 seed/cache를 생성하고 검증하는 derived layer입니다.
- `Step5`는 consumer이며, seed를 새 의미로 재작성하지 않습니다. validation만 수행합니다.

#### Enforcement Mechanics
- seed builder prompt 자체에서 forbidden categories를 금지합니다.
- derived layer의 sanitizer가 forbidden content를 검출합니다.
- 검출 대상:
  - named character + clothing/hair restatement
  - prop visual content token
  - front/back/face-up/face-down 같은 face visibility token
- violation이 경미하면 deterministic scrub로 제거합니다.
- scrub 후 seed가 scene action 의미를 잃거나 과도하게 빈약해지면 seed를 invalid 처리하고 `Step4 authoritative rebuild` 대상으로 보냅니다.
- rebuild 후에도 위반이 반복되면 `safe deterministic fallback strategy`를 적용하는 방향으로 설계합니다. 다만 fallback의 구체 형태는 구현 단계에서 결정합니다.

#### Authority
- 이 규칙은 `Step4 + shared resolver`가 authoritative하게 보장합니다.
- `buildDerivedPromptCaches`는 그 authoritative state를 기반으로 seed/cache를 생성하고 검증합니다.
- `Step5`는 invalid seed를 발견하면 사용 거부만 하고, appearance-bearing 새 seed를 생성하지 않습니다.

### 4. prop_face Authoritative Bridge
#### Authority
- `render_state.props[*].visibleFace`가 렌더링 권한의 절대 우선입니다.
- 예외는 `resolved state finalization 이전`의 conflict resolution 단계뿐입니다.
- final resolved state가 저장된 뒤에는 legacy `physical_interactions.prop_face`가 이 값을 이길 수 없습니다.

#### Legacy Relationship
- legacy `physical_interactions.prop_face`는 `mirror-only`입니다.
- authoritative field는 `render_state.props[*].visibleFace`입니다.
- legacy field는 API schema 호환과 기존 prompt builder bridge를 위해서만 유지합니다.

#### Bridge Design
- state -> legacy:
  - `buildDerivedPromptCaches`가 `visibleFace`를 읽어 대응되는 `physical_interactions.prop_face`를 항상 재생성합니다.
- legacy -> state:
  - legacy import 또는 old project load 시에만 `prop_face`를 읽어 `visibleFace` 후보로 승격합니다.
  - authoritative `visibleFace`가 이미 있으면 legacy 값은 무시하고 다시 mirror를 생성합니다.

#### Conflict Rule
- 충돌 우선순위:
  1. manual visibleFace override
  2. explicit story requirement about visible information
  3. explicit physical action requirement
  4. carried-forward visibleFace
  5. AI/summary hint
- explicit story requirement가 현재 `visibleFace`와 충돌하면 resolver가 final state 확정 전에 `visibleFace`를 수정합니다.
- manual override와 explicit story requirement가 충돌하면 silent override하지 않고 scene invalid로 표시합니다.
- final state 저장 후 prompt는 항상 final `visibleFace`만 반영합니다.

### 5. Photo Drift Split: Content Drift vs Physical Appearance Drift
#### Distinct Fields
- `visualContentKey`: photo 내부 인물/이미지 content identity
- `condition` / `appearanceState`: photo 물리 상태

#### Content Identity Lock
- 동일 photo prop은 동일 `visualContentKey`를 유지합니다.
- `visualContentKey`는 “어린 시절 엘라 + 셀라” 같은 canonical content identity를 가리킵니다.
- explicit replacement, wrong-prop swap, scene-local content override가 없는 한 바뀌지 않습니다.

#### Physical Appearance State
- 같은 photo라도 다음은 별도 관리합니다:
  - `condition`
  - `foldState`
  - `wetness`
  - `crease`
  - `tear`
  - `damage`
- 즉 content는 고정되고, 물리 상태만 바뀔 수 있습니다.

#### Scene-Local Override
- scene-local override가 필요하면 `scenePropOverrides[propId]` 또는 동등 구조로 관리합니다.
- 허용 범위:
  - visibleFace
  - condition delta
  - pose-relative presentation
  - local wear/damage
- 금지 범위:
  - explicit replacement 없는 `visualContentKey` 변경

#### Validation Split
- content drift test:
  - 같은 photo prop의 `visualContentKey`가 scene 2 / 4 / 6에서 동일해야 함
  - prop이 present인데 lock block이 빠졌으면 prompt assembly bug
  - `visualContentKey` 자체가 바뀌면 actual content drift
- physical appearance drift test:
  - `visualContentKey`는 유지
  - `condition`만 scene별로 합리적으로 변하는지 확인
  - 예: dry -> wet, intact -> creased

#### buildPropVisualContentBlock() Verification
- 현재 구조상 lock block 누락과 actual drift를 분리 검증해야 합니다.
- 검증 규칙:
  - `prop present + visualContentKey exists + lock block missing` = assembler defect
  - `prop present + lock block exists + visualContentKey changed unexpectedly` = resolver/state defect
  - `props_in_scene` 누락으로 block이 빠졌다면 `props presence resolver` defect입니다

### 6. Recompute Scope / Dirty Propagation
#### Recompute Scopes
- `scene-local recompute`: 현재 scene만 재결정
- `continuity-chain recompute`: 같은 continuity chain의 downstream scene 재결정
- `project-wide affected scenes recompute`: dependency index에 걸린 모든 관련 chain 재결정

| Event | Scope | Recompute Start | Propagation Rule | Stop Condition |
|---|---|---|---|---|
| scene text 변경 | continuity-chain | edited scene | same chain에서 char/prop/env carry-forward가 있는 downstream으로 전파 | continuity break, entity absent with no carry-forward, output hash unchanged |
| variant metadata 변경 | project-wide affected scenes | earliest affected scene per character chain | 해당 character가 present이거나 previous activeVariantId를 carry하는 scene만 전파 | 더 이상 해당 character state가 downstream 입력에 영향 없을 때 |
| character master data 변경 | project-wide affected scenes | earliest affected scene per character chain | identityAnchor 또는 baseAppearanceInit에 의존하는 scene 재계산 | affected character absent and no carry-forward |
| prop master data 변경 | project-wide affected scenes | earliest affected scene per prop chain | 해당 prop이 present/carry-forward되는 scene만 전파 | prop absent and no continuity dependency |
| prop visual content 변경 | project-wide affected scenes | earliest affected scene per prop chain | same prop instance의 content lock 의존 scene로 전파 | prop absent or explicit replacement |
| holder 변경 | continuity-chain | changed scene | same prop chain downstream으로 전파 | explicit drop/transfer replacement or chain break |
| condition 변경 | continuity-chain | changed scene | same prop chain downstream으로 전파 | explicit reset/replacement or chain break |
| visibleFace 변경 | scene-local unless carry-forward face policy exists | changed scene | 기본은 local, 연속 동작으로 face carry-forward가 정의된 경우만 downstream 전파 | next scene has explicit own face state or prop absent |
| split | continuity-chain | split source scene | split된 두 scene 재결정 후 downstream chain 전파 | first unchanged hash or continuity break |
| merge | continuity-chain | merged scene | merged 결과를 기준으로 downstream 전파 | first unchanged hash or continuity break |
| location change | continuity-chain | changed scene | environment continuity chain downstream 전파 | explicit location break or hash stable |
| time change | continuity-chain | changed scene | same chain downstream 전파 | explicit time break or hash stable |
| continuity break 추가 | continuity-chain | break scene and immediate next chain head | upstream carry-forward 단절 후 next chain 재초기화 | new chain head stabilized |
| manual override 변경 | scope by override target | override scene or earliest affected chain head | character override면 character chain, prop override면 prop chain, prompt-cache-only override면 local | target dependency 종료 or stable hash |

#### Dirty Propagation Rules
- dirty는 `characters`, `props`, `environment`, `relations`, `derivedCaches`로 분리합니다.
- propagation은 변경된 category만 전파합니다.
- recompute는 항상 가장 좁은 category부터 시작합니다.
- downstream으로 갈수록 `input hash`가 이전과 동일하면 즉시 중단합니다.
- project-wide recompute는 global scan이 아니라 dependency index 기반 affected scene set으로 제한합니다.

#### Over-Recompute Prevention
- scene별 `continuityChainId`
- character/prop reverse dependency index
- module output hash
- unchanged-hash short circuit
- absent-entity short circuit
- manual break boundary

### Shared Resolver Decomposition
| Module | Input | Output | Authoritative Field | Dependencies | Dirty Scope |
|---|---|---|---|---|---|
| `resolveEnvironmentState` | scene text, manual env overrides, Step4 context facts, previous environment state | `locationId`, `timeOfDay`, `weatherCondition`, `spatialGroupId`, `spatialRole`, `continuityBreakFlags` | environment fields | none from other resolver modules | environment dirty, chain recompute |
| `resolveCharacterState` | selected characters, character master, variant metadata, previous character state, environment state, hard/soft signals, manual char overrides | per-character `present`, `visibilityRole`, `activeVariantId`, `resolvedAppearanceState` | character appearance/state fields | depends on `resolveEnvironmentState` | character dirty, chain or project-wide |
| `resolvePropState` | prop master, previous prop state, scene facts, environment state, character state, manual prop overrides | per-prop `present`, `holder`, `location`, `condition`, `visibleFace`, `visualContentKey` | prop continuity/state fields | depends on environment + character | prop dirty, chain or project-wide |
| `resolveRelationState` | scene facts, environment state, character state, prop state, manual relation overrides | `gaze`, `motion`, `proximity`, `handoff`, `interactionTargets` | relation vectors and target logic | depends on environment + character + prop | relation dirty, mostly local plus chain when carry-forward matters |
| `buildDerivedPromptCaches` | fully resolved environment/character/prop/relation state, style config, ratio | `visualPromptSeed`, `camera_directive`, `physical_interactions` mirror, `scene.prompt` | none, derived only | depends on all prior modules | local cache recompute only |

#### Module Notes
- `resolveCharacterState`는 variant를 `delta-only override`로 적용합니다.
- `resolvePropState`는 photo의 `visualContentKey`와 `condition`을 분리 유지합니다.
- `buildDerivedPromptCaches`는 authoritative state를 절대 변경하지 않습니다.
- `Step5`는 이 다섯 모듈 결과를 소비만 하며, final render 전에 cache validation만 수행합니다.

### Final Confirmations
1. 이번 범위에서는 variant를 별도 캐릭터 시트 기능으로 확장하지 않습니다.
2. variant는 `resolved appearance state`로 다루는 방향을 우선 검토합니다.
3. base character sheet는 `identity anchor 중심`으로 제한하는 방향을 검토합니다.
4. current outfit / hair / styling authority는 `resolved variant state 우선` 방향을 유지합니다.
5. `visualPromptSeed`는 appearance-neutral이어야 하며, authoritative 강제 레이어는 `Step4 + shared resolver`입니다. `buildDerivedPromptCaches`는 그 authoritative state를 기반으로 seed/cache를 생성하고 검증하는 derived layer입니다.
6. `Step4 authoritative / Step5 derived` 원칙은 유지합니다. 예외는 legacy import bridge뿐이며, 이 경우에도 Step5가 새 의미를 추론하지 않습니다.
7. 구현은 이 addendum 승인 후에만 시작합니다.
