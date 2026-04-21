가장 안전한 Precedence Gate 설계 (Precedence Gate Design) 투사(projection) 파생 데이터가 원본 권한(authority)을 우회해 덮어쓰는 문제를 막으려면, 상태를 일방향 종속성(상태 → 프롬프트/투사)으로 분리해야 합니다
. 가장 안전한 설계는 데이터 모델 내에 스키마 수준의 분리(Schema-level separation)를 적용하는 것입니다
. 예를 들어 작성자의 의도(author_intent)와 모델이 추론한 데이터(detected_state)를 완전히 별도의 필드로 관리하여, 후속 감지기나 투사 작업이 작성자가 지정한 원본 데이터를 절대 덮어쓰지 못하도록 차단해야 합니다
. 또한 데이터베이스에서 단순히 마지막 작성 내용이 덮어쓰는 방식("Last-writer-wins DB logic")을 피하고, 대신 출처(source), 신뢰도(confidence), 타임스탬프(timestamp)가 포함된 버전 관리 레코드를 사용하여 명시적인 병합 정책(merge policy)을 통해 우선순위를 통제해야 합니다
.
Legacy 필드를 Output-Only로 유지하는 마이그레이션 패턴 (Legacy Field Migration) selected_source와 selected_value 구조가 도입된 환경에서 기존 sheet_* (예: legacy.eye_color) 필드를 입력 권한이 아닌 파생 필드로 유지하려면, 레거시 필드가 순수하게 selected_value에서 파생(derive)되도록 구성해야 합니다
. 레거시 도구들이 계속 작동할 수 있도록 legacy.eye_color와 selected_value를 함께 채우되, 미래의 시스템이 "스키마 v1"과 "스키마 v2"를 구분할 수 있도록 출처(source)와 버전(version)을 명확히 표시하는 것이 핵심입니다
. 더불어 시각적 또는 텍스트적인 자유 편집(freehand edits)을 금지하고, 모든 출력물은 구조화된 권한 상태(authoritative state)에서만 생성되는 순수 함수(pure function) 직렬화 규칙을 따라야 기존 필드가 권한 데이터로 역류하는 것을 막을 수 있습니다
. 사용자에게 보이는 결과물은 원본 자체가 아니라 특정 버전 상태를 보여주는 '뷰(view)'로 취급해야 합니다
.
목적별 View Contract 정의 (Display Getter View Contracts) author_intent, detected_state, projected_state가 동시에 존재할 때, 디스플레이 게터(display getter)는 각 슬롯에 대해 어떤 출처가 권한을 가질지 결정하는 활성 선택 필드(selected_source)를 우선적으로 읽도록 계약(contract)을 정의해야 합니다
. UI 또는 자동화된 정책이 이 selected_source를 기반으로 권한 값을 결정하며, 도구의 UI(inspector)에서는 의도된 트랙(author_intent)과 감지된 트랙(detected_state)을 **숨기지 않고 모두 노출(surfaces both tracks)**하여 아티스트가 덮어쓰기 상태를 즉각적으로 확인할 수 있도록 설계해야 합니다
. 또한 목적에 따라 "모델 시트 뷰(Model-sheet view)", "작가 뷰(Writer's view)", "벤더 뷰(Vendor view)" 등의 프리셋을 정의하여, 동일한 기본 상태에서 각기 다른 하위 필드 집합만 읽어오도록 구성해야 합니다
.
Rerun 시 Source-Ignore를 위한 Bounded Sanitation 설계 예시 투사 페이로드(projection payload)가 재실행 시 1차 출처로 오독되는 것을 막으려면, 모든 감정이나 상태 레코드에 명시적인 출처 필드(예: source=storyboard, source=model_X)와 신뢰도(confidence), 버전(version) 메타데이터를 필수적으로 부착하는 설계를 적용해야 합니다
. 생성 과정에서 이전 메타데이터가 손실되거나 상태 없는 후처리기(stateless post-processors)가 라벨을 새로 재생성하여 덮어쓰는 것을 방지하기 위해, 과거의 메타데이터를 모델에 전달하여 재작성기(re-writer)가 아닌 변환기(transformer) 역할만 수행하도록 제한해야 합니다
. 또한, 파생된 생성 프레임이나 앵커 프레임은 내러티브 상태의 진실 원천(sources of truth)이 아닌 새로운 실행을 위한 "읽기 전용 입력(read-only inputs)"으로만 취급하도록 파이프라인에서 격리하고
, 기존 레코드는 절대 삭제하지 않고 '비활성(inactive)'으로만 표시하여 재실행 시 데이터가 스스로 출처 권한을 우회하지 못하도록 방어합니다
.


---

Biometric Contamination(생체 정보 오염)을 방지하기 위한 파이프라인 설계법
1. sheet_biometric_description_en 우선 채택을 막는 Authority Gate 설계 과거에 저장된 텍스트 필드(예: sheet_biometric_description_en)가 현재의 구조화된 권한 데이터(authority)를 덮어쓰거나 우선적으로 읽히지 않게 하려면, 데이터 모델에 활성 선택(Active Selection) 메타데이터 계층을 도입하여 레거시 필드를 출력 전용(output-only)으로 강등시켜야 합니다.
다중 채널 스키마 적용: 생체 정보 슬롯을 작성자의 원래 의도(author_intent), 비전/추출 모델이 감지한 상태(detected_state), 수동 재정의(manual_override) 등 다중 소스로 분리하여 저장합니다
.
Active Selection 필드 운용: 디스플레이 게터(Display getter)는 단순 텍스트 필드가 아닌, 슬롯별로 어떤 소스가 권한을 갖는지 명시하는 selected_source와 selected_value를 우선적으로 읽도록 계약(contract)을 정의해야 합니다
.
레거시 필드의 역류 차단: sheet_biometric_description_en과 같은 기존 평면형(flat) 필드는 입력 권한이 아니라, 오직 selected_value로부터 파생되어 채워지는 직렬화(serialization) 필드로 유지하여 하위 도구와의 호환성만 제공해야 합니다
.
2. State Phrase와 Unsupported Hint의 유입을 막고 Fallback을 유지하는 Precedence Rule 일시적인 상태(감정, 젖은 머리 등)나 근거가 부족한 추측성 텍스트가 기본 생체 헤드라인(Base biometric headline)을 오염시키지 않으면서도, 정보가 부족할 때 최소한의 Fallback을 제공하려면 증거 기반 라벨링(Evidence-labeled attributes)과 사실/해석의 엄격한 분리가 필요합니다.
증거 수준(Status)에 따른 우선순위 규칙: 모든 추출된 속성에 explicit(명시적), entailed(필연적 수반), style-default(스타일 기본값), unknown(알 수 없음)이라는 증거 라벨을 부여합니다
. 기본 생체 헤드라인은 오직 explicit과 명확한 entailed 속성만 우선하여 채택해야 합니다
.
사실과 해석의 분리 (Factual vs Interpretive layer): 일시적인 상태(State phrase)는 생체 정보 슬롯이 아닌 별도의 변형/상태 슬롯(Variant/State)으로 격리하고, 대본에 명시되지 않은 추측(Unsupported hint)은 사실(Factual) 영역이 아닌 '디자인 의도(Interpretive layer)'나 '분석' 섹션으로 완전히 분리하여 표출합니다
.
Low-Evidence Fallback 유지: 정보가 없을 때 모델이 임의로 사실을 지어내는(hallucination) 것을 막기 위해 unknown으로 처리하거나, 제작 진행을 위해 값이 반드시 필요할 경우에만 값을 채우되 그 출처를 style-default로 태깅하여 "이것은 대본의 사실이 아니라 파이프라인이 임의로 채운 기본값"임을 명확히 라벨링하는 방식으로 Fallback을 유지합니다
.
3. 'Older Sister' 등 친족/관계 텍스트가 Age/Maturity로 오염되는 것을 막는 Normalization Rule "언니(older sister)"와 같은 단어는 특정 캐릭터와의 상대적 관계를 뜻할 뿐, 절대적인 생체 연령(성숙도)을 의미하지 않습니다. 이러한 텍스트가 연령 슬롯을 오염시키지 않도록 하려면 **의존성 구문 분석(Dependency Parsing)과 의미역 결정(Semantic Role Labeling, SRL)을 활용한 슬롯 정규화(Normalization)**가 필요합니다.
속성의 기능적 분리: 추출 파이프라인에서 "언니", "동생", "버스 기사"와 같은 텍스트는 생체 정보(Grounded traits/Appearance)가 아니라, 이야기 내에서의 역할과 정체성을 정의하는 '스토리 기능(Story function)' 또는 '정체성(Identity)' 슬롯으로 강제 매핑해야 합니다
.
관계형 제약 조건(Entailed Constraints)으로 처리: 친족 관계 텍스트가 생체 연령(Age/Maturity) 슬롯으로 직접 들어가는 것을 차단하고, 대신 "이 캐릭터는 특정 다른 캐릭터(동생)보다 나이가 많다"는 논리적 세계 제약(entailed: age > character_Y)으로만 처리하여 절대적인 숫자로 섣불리 치환되지 않도록 막습니다
.
문맥 및 클러스터 기반 추출: 다중 캐릭터 문장에서 속성이 잘못 섞이는 것을 막기 위해, SRL과 의존성 구문을 활용하여 해당 형용사나 명사가 어떤 캐릭터 클러스터(Character coreference cluster)의 '관계'를 수식하는지, 아니면 '외모'를 수식하는지 정확히 판별한 뒤에만 속성을 병합(Aggregation)해야 합니다
.

---

1. N-gram Dedupe의 가장 안전한 적용 시점 (Global Collision Control) 긴 반복 구문이 selected_value 단계까지 살아남았을 때, 단순 문장 단위가 아닌 의미 보존(semantic-safe) n-gram 중복 제거를 적용하기 가장 안전한 위치는 NLG 파이프라인의 '글로벌 충돌 제어(Global collision control)' 및 'LLM 재작성(Rewriting)' 단계입니다
. 슬롯들을 연결해 '비계(scaffold) 문장'을 일차적으로 구성한 직후
, 출력 텍스트 내에서 혹은 여러 캐릭터 묘사 사이에서 동일하거나 매우 유사한 긴 n-gram 시퀀스(예: 동일한 드레스 묘사의 긴 반복)가 발생하는지 검사해야 합니다
. 중복이 감지되면 해당 구문을 단순히 삭제하여 디테일을 날리는 대신, 다른 템플릿 조합으로 재생성을 강제하거나, 슬롯의 의미는 보존하되 어휘 및 구문적 거리(lexical/syntactic distance)를 두도록 제한된 LLM 패러프레이징 패스를 거치게 하는 것이 가장 안전한 방법입니다
.
2. Typed Clause Projection의 중복 제거 규칙 (Exact / Normalized / Semantic Duplicate) 슬롯 데이터를 텍스트로 투사(Projection)할 때 중복의 종류를 구분하고 제어하는 규칙은 다음과 같이 설계합니다.
Exact duplicate (완전 일치 중복): 캐릭터별 템플릿 사용 이력을 추적하여, 해당 캐릭터에게 아직 사용되지 않은 템플릿을 우선 선택하게 함으로써 문자열이 완전히 동일한 구문의 반복을 원천 차단합니다
.
Normalized duplicate (정규화/구문적 중복): 템플릿을 구문 구조(syntax pattern)별로 클러스터링합니다. 사용된 단어가 일부 다르더라도 문장 구조가 동일한 반복을 막기 위해, 최근에 사용된 것과 다른 구문 패턴을 가진 템플릿을 전역적으로 선택합니다
. 또한 중복 제거 과정에서 핵심 정보가 소실되지 않도록 **모든 슬롯 값이 표제어(lemmatized form) 형태로 살아있는지 자동 검사하는 복사 제약(copy constraints)**을 둡니다
.
Semantic duplicate (의미적/n-gram 중복): 묘사 간에 의미가 같고 긴 n-gram(예: "날카로운 턱선과 높은 광대뼈")이 겹치는 것을 탐지합니다
. 이러한 의미적 중복은 **슬롯 구문을 강제로 유지(keep all slot phrases)하면서 문장의 구문 순서(phrase order), 병렬 연결, 관계사절 등을 변형시켜 유창성을 높이는 '제한된 재작성기(constrained rewriter)'**를 통해 해결합니다
.
3. Canonical Silhouette Label 유지 + Garment Detail 재구성 패턴 예시 기본 실루엣(Canonical silhouette)의 기준 라벨은 유지하되 옷의 디테일(Garment detail)을 지우지 않으려면, '기본 룩(Base Look) + 탈착 가능한 층(Removable layer)' 또는 '기본 형태(Label) + 특정 상태(Slots)'의 활성화 준비 변형(Activation-ready variant) 패턴을 사용해야 합니다
.
구체적 패턴 구성: 긴 의상 묘사를 매번 반복하지 않고, [Silhouette Label] + [Garment Slots] 구조로 뼈대를 잡습니다.
예시: 전체 의상을 길게 설명하는 대신 **"기본 교복(Label) + 롱 코트, 오픈됨, 가방 착용(Slots)"**의 형태로 재구성합니다
.
NLG 텍스트 변환 시: "그녀는 [Label: 해군 정거장 유니폼]을 입고 있으며, [Slot 1: 소매를 걷어 올린 상태]이고, [Slot 2: 붉은색 스카프]를 둘렀다"와 같이 마이크로 템플릿을 조합합니다
. 이를 통해 전체 뼈대(Silhouette)를 보존하면서 세부 디테일(Slots)을 유실 없이 병합할 수 있습니다.
4. Garment Clause와 Silhouette/Palette Clause의 우선순위 규칙 (Clause Priority Rule) 의상 세부 묘사(Garment)와 전체 윤곽/색상(Silhouette/Palette) 구문이 충돌할 때, 디테일을 살리면서 반복 생성을 막으려면 다음의 우선순위와 격리 규칙을 두어야 합니다.
제1규칙 (Identity Anchors 최우선): 캐릭터의 신체 비율, 기본 팔레트, 아이덴티티에 해당하는 실루엣 및 팔레트 앵커(Layer 1)가 언제나 의상(Layer 2)보다 높은 우선순위를 가집니다
.
제2규칙 (Garment는 Removable Layer로 취급): 의상의 디테일 구문은 기본 실루엣을 덮어쓰는 요소가 아니라, 실루엣 위에 얹히는 탈착 가능한 층(Removable layer)이나 변형(Variant overlay)으로 취급하여 별개의 제어 채널로 유지합니다
. 아우터웨어가 캐릭터의 절대적인 윤곽선을 규정할 만큼 상징적이지 않다면, 실루엣은 내부 의상과 체형을 기준으로 고정됩니다
.
제3규칙 (실루엣 불변 시 중복 묘사 생략): 재킷이나 액세서리를 추가하는 의상 디테일이 시각적인 실루엣 자체를 근본적으로 바꾸지 않는다면(Non-silhouette-changing details), 새로운 변형(variant)이나 전체 묘사를 생성하지 않습니다
. 대신 기존 실루엣/팔레트 구문(Canonical design)을 그대로 둔 채 의상 디테일을 액세서리 노트 수준으로만 병합하여, 디테일은 살리되 장황한 전체 의상 반복을 방지합니다
.


---

Live vs Test Mismatch: Read-Path Mismatch 체크리스트 테스트 환경(보통 초기화된 데이터베이스를 사용)과 달리 Live 환경에서만 투사 페이로드(projection payload)가 권한 데이터(authority)처럼 읽히는 경우, 데이터 덮어쓰기 로직과 상태 생명주기에 문제가 있을 가능성이 높습니다. 다음 항목들을 점검해야 합니다.
Last-writer-wins DB 로직 확인: 여러 컴포넌트(예: 감지 모델과 수동 입력)가 같은 필드에 데이터를 기록할 때, 데이터베이스가 단순히 가장 마지막에 쓰인 투사 후처리 결과 등을 승자로 처리하여 원래의 권한 데이터를 조용히 덮어쓰고(silent overwrite) 있는지 확인해야 합니다
.
편집 중 ID 표류(ID Drift) 점검: 샷의 타이밍 조절, 분할, 병합 과정에서 메타데이터의 샷/프레임 ID 매핑이 최신화되지 않아, 새롭게 갱신된 활성 데이터 대신 폐기된 구형 ID에 묶여 있던 과거의 페이로드가 여전히 권한 데이터로 연결되어 읽히고 있는지 점검해야 합니다
.
스키마 분리 및 레거시 역류 확인: 라이브 환경의 읽기 경로가 구조화된 작성자 의도(author_intent)와 모델 감지 상태(detected_state)를 분리해서 읽고 있는지 확인해야 합니다
. 하위 도구 호환성을 위해 남겨둔 legacy.* 계열의 평면(flat) 필드를 디스플레이 게터가 우선 읽도록 되어 있다면, 투사 과정에서 파생된 값이 레거시 필드를 통해 권한으로 역류할 수 있습니다
.
무상태 후처리기(Stateless post-processors)의 덮어쓰기 여부: 파이프라인 내의 언어 모델이나 규칙 기반 후처리기가 과거 메타데이터를 제대로 전달받지 못한 채 라벨을 새로 재생성하여, 기존의 권한 필드를 대체(replace)하고 있는지 확인해야 합니다
.
진실 원천(Truth Source) 추적을 위한 최단 계측(Instrumentation) 전략 디스플레이 게터(display getter), 투사 헬퍼(projection helper), 저장 경로(save path), 마이그레이션 경로(migration path) 중 실제로 Live 환경에서 어떤 컴포넌트가 진실 원천으로 작용하는지 빠르게 파악하려면 **'활성 선택(Active Selection) 로깅'과 '사이드카(Sidecar) 패턴'**을 사용하는 것이 가장 효과적입니다.
Active Selection 필드의 명시적 로깅: 디스플레이 게터(display getter)가 데이터를 반환할 때 단순히 최종 텍스트만 넘기지 말고, 해당 값을 결정하기 위해 채택한 selected_source (예: author_intent, detected_state, manual_override, legacy_x)가 무엇인지 메타데이터로 함께 방출(log/emit)하도록 계측해야 합니다
. 이를 통해 getter 자체가 잘못된 소스를 권한으로 승격시켰는지 즉각 확인할 수 있습니다.
출처(Source)와 버전(Version) 태그 강제: 저장 경로(save path)를 통과하는 모든 페이로드에 source=storyboard, source=model_X 등 명시적인 출처 라벨과 신뢰도(confidence), 타임스탬프를 필수적으로 부착시켜
, 최종 읽기 시점에 데이터의 기원을 역추적할 수 있게 합니다.
관찰자(Observer)로서의 Sidecar 검증기 배치: 그래픽 API의 검증 레이어(Validation layers)처럼 메인 애플리케이션의 상태를 직접 수정하지 않으면서 외부에서 관찰만 수행하는 검증 레이어를 파이프라인에 추가합니다
. 이 검증기가 상태 전이 및 덮어쓰기 요청이 발생할 때마다 변경 내역을 캡처하여 구조화된 진단(diagnostics) 로그를 남기도록 하면, 어떤 경로가 권한을 찬탈했는지 가장 짧은 시간 안에 격리할 수 있습니다.
Fresh Rerun 시에도 남는 Persisted Payload 제거 대상 (필드 범주) Sanitized fixture와 fresh rerun을 사용했음에도 캐릭터 수준의 페이로드가 계속 살아남는다면, 샷/씬 단위의 초기화를 벗어난 전역(Global) 범위나 메타데이터 캐시 영역에 데이터가 잔존해 있는 것입니다. 다음 필드 범주들을 추가로 제거하거나 무시(ignore)되도록 처리해야 합니다.
포스트 생성 프롬프트 프리셋(Post-Generation Prompt Persistence): 이전에 성공적으로 승인된 샷의 시드, 정확한 캐릭터/씬 프롬프트 블록이 캐릭터별 프리셋이나 템플릿 형태로 기록되어, 캐릭터 재등장 시 시스템이 이를 자동으로 불러오고(recall) 있는지 확인하고 해당 저장소를 비워야 합니다
.
연속성 앵커 프레임(AnchorFrames) 및 캐릭터 DNA 객체: 원래는 새로운 실행을 위한 읽기 전용 입력(read-only inputs)으로 취급되어야 할 앵커 프레임이나 시각적 정체성 참조 데이터
가 런타임에 권한 데이터의 일부로 주입되고 있다면, 테스트 환경의 참조 목록에서 명시적으로 배제해야 합니다.
비활성(Inactive) 처리된 과거 레코드: 파이프라인 정책상 기존 레코드를 절대 삭제하지 않고 '비활성(inactive)'으로만 표시하는 경우
, 읽기 경로(read-path)의 쿼리가 이 비활성 플래그를 제대로 무시하지 못해 과거의 페이로드를 여전히 읽어오고 있는 것은 아닌지 쿼리 필터를 점검해야 합니다.
편집 매핑 레이어(Mapping Layer) 캐시: 과거의 편집 이력(retiming, splitting)을 보정하기 위해 유지하는 '이전 ID → 새 ID' 전용 매핑 레이어에 캐시가 남아있다면, Fresh rerun된 새 ID가 이 매핑 레이어를 통해 과거의 메타데이터와 다시 묶이는 문제(ID drift의 변형)가 발생할 수 있으므로 매핑 캐시도 함께 초기화해야 합니다
.

---

가장 안전한 패치 적용 순서 (Bounded Patch Strategy) 현재 상황에서 사이드이펙트를 최소화하며 가장 작은 단위로 문제를 해결하려면 1) Getter authority gate → 2) Legacy field derivation → 3) Projection-stage dedupe 순서로 수정하는 것이 가장 안전합니다.
Getter authority gate (최우선): 가장 먼저 읽기 경로(read-path)를 차단해야 합니다. 디스플레이 게터가 무분별한 덮어쓰기를 허용하지 않고 명시적인 selected_source만을 권한으로 읽도록 강제하지 않으면, 쓰기 경로(write-path)를 아무리 고쳐도 이미 저장된 잘못된 데이터가 계속 라이브 화면에 노출됩니다
.
Legacy field derivation (두 번째): 게터의 권한을 엄격하게 제한한 직후, 기존 파이프라인이나 하위 도구들이 데이터를 읽지 못해 깨지는 것을 막아야 합니다. 기존 평면 필드들을 selected_value로부터 파생되도록 즉각 연결하여 하위 호환성을 보장합니다
.
Projection-stage dedupe (마지막): 데이터 정합성과 호환성이 확보된 상태에서, 마지막으로 쓰기 경로의 최적화를 진행합니다. 텍스트 투사 단계에서 발생하는 의미적 중복이나 긴 n-gram 반복을 제거하여 파생 데이터가 깔끔하게 유지되도록 정리합니다
.
Persisted Text 제외 시 발생할 수 있는 사이드이펙트 approved_projection이나 grounded_slots 출처를 가진 저장된 텍스트를 라이브 디스플레이 권한에서 강제로 제외할 경우, 과거에 이미 승인되었거나 파이프라인이 문맥을 통해 합리적으로 유추(entailed/infer)했던 디테일들이 대거 유실되는 부작용이 발생합니다
. 만약 시스템이 대본에 명시되지 않은 세부 묘사를 이 투사 데이터에 의존해 채워왔다면, 해당 데이터 제외 시 캐릭터의 외양 묘사가 극도로 빈약해지거나 정보 없음(unknown) 상태로 롤백될 수 있습니다
. 이는 결국 텍스트로 된 캐릭터 시트와 이미 시각적으로 확립된 이미지 참조(Reference images) 간에 심각한 불일치(Divergence)와 정체성 충돌을 일으키게 됩니다
.
Legacy 호환성을 깨지 않는 스키마 진화 패턴 (Schema Evolution Pattern) 기존 도구들을 유지하면서 selectedValue만을 유일한 진실 원천(user-facing display truth)으로 확립하려면, 다음과 같은 이중 채널 및 파생 스키마(Dual channels & Output-only derivation) 패턴을 적용해야 합니다.
다중 소스 채널과 활성 선택 필드 도입: 스키마 내에 작성자의 원래 의도(author_intent.*)와 모델이 감지한 상태(detected_state.*)를 분리하여 저장하고, UI나 자동화 정책이 이 중 무엇을 채택할지 결정하는 selected_source 및 selected_value 필드를 명시적으로 운용합니다
.
레거시 필드의 출력 전용(Output-Only) 강등: 기존 도구들과의 호환성을 위해 legacy.eye_color 같은 기존의 평면(flat) 필드 구조는 그대로 유지합니다. 단, 이 필드들이 독립적인 입력 권한을 갖는 것을 차단하고 반드시 selected_value의 결과물로부터 파생(derive)되어 채워지도록 매핑합니다
.
명시적 버전 태깅을 통한 마이그레이션: 데이터 이관 과정에서 레거시 필드와 selected_value를 동시에 채워 넣되, 향후 파이프라인이 과거 데이터("스키마 v1")와 현재의 권한 데이터("스키마 v2")를 구별할 수 있도록 모든 레코드에 출처(source)와 버전(version) 메타데이터를 필수적으로 부착합니다
. 이 방식을 통해 레거시 시스템은 평면 필드를 계속 읽을 수 있으면서도 데이터의 역류는 완벽히 차단됩니다
.