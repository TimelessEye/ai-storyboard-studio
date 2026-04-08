import { useRef, useState } from 'react'
import { generateStructuredText } from '../utils/gemini'

const MAX_CHARS = 10000

const EXAMPLE_BACKGROUNDS = [
  '기원후 1세기 로마 지배기 유대, 갈릴리 호수와 예루살렘 성전 일대',
  '기원전 15세기 고대 이집트, 파라오의 왕궁과 시나이 광야',
  '16세기 중세 유럽, 수도원과 돌성벽 마을',
  '1980년대 한국 산업화 시대, 공장 지대와 붉은 벽돌 달동네',
  '현대 한국과 기원후 1세기 이스라엘을 교차하는 이중 시간대',
]

const BACKGROUND_RECOMMENDATION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    recommended_background: { type: 'STRING' },
  },
  required: ['recommended_background'],
}

function BackgroundItem({ item, index, total, onChange, onDelete }) {
  return (
    <div className="flex items-start gap-2 group">
      <div className="flex-shrink-0 w-6 h-6 mt-2.5 rounded-full bg-gray-800 border border-gray-700 flex items-center justify-center text-xs font-bold text-gray-500">
        {index + 1}
      </div>

      <div className="flex-1">
        <input
          type="text"
          value={item.description}
          onChange={(e) => onChange({ ...item, description: e.target.value })}
          placeholder={`배경 ${index + 1}: 예) 성서 시대, 비 내리는 골목`}
          className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-brand-500 transition-colors"
        />
      </div>

      {total > 1 && (
        <button
          onClick={onDelete}
          className="flex-shrink-0 mt-2.5 p-1 rounded-lg text-gray-700 hover:text-red-400 hover:bg-red-400/10 transition-colors opacity-0 group-hover:opacity-100"
          title="배경 삭제"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  )
}

export default function Step2ScriptInputClean({ data, onChange, onNext, onPrev, apiKey }) {
  const textareaRef = useRef(null)
  const [bgLoading, setBgLoading] = useState(false)
  const [aiChips, setAiChips] = useState([])

  const script = data.script || ''
  const backgrounds = data.backgrounds && data.backgrounds.length > 0 ? data.backgrounds : [{ id: 'bg_1', description: '' }]

  const charCount = script.length
  const isOverLimit = charCount > MAX_CHARS
  const canProceed = script.trim().length > 0 && !isOverLimit
  const percentage = Math.min((charCount / MAX_CHARS) * 100, 100)
  const hasAnyBackground = backgrounds.some((background) => background.description.trim())
  const filledCount = backgrounds.filter((background) => background.description.trim()).length

  const setBackgrounds = (next) => onChange({ ...data, backgrounds: next })
  const updateBackground = (id, updated) => setBackgrounds(backgrounds.map((background) => (background.id === id ? updated : background)))

  const addBackground = () => setBackgrounds([...backgrounds, { id: `bg_${Date.now()}`, description: '' }])

  const deleteBackground = (id) => {
    if (backgrounds.length <= 1) return
    setBackgrounds(backgrounds.filter((background) => background.id !== id))
  }

  const applyExample = (example) => {
    const emptyIndex = backgrounds.findIndex((background) => !background.description.trim())
    if (emptyIndex >= 0) {
      const next = [...backgrounds]
      next[emptyIndex] = { ...next[emptyIndex], description: example }
      setBackgrounds(next)
      return
    }
    setBackgrounds([...backgrounds, { id: `bg_${Date.now()}`, description: example }])
  }

  const recommendBackgrounds = async () => {
    if (!apiKey || !script.trim() || bgLoading) return
    setBgLoading(true)
    setAiChips([])

    try {
      const prompt = `다음 대본을 분석하여 스토리보드의 '세계관 배경 설정' 문구를 단 하나 작성해줘.

이 텍스트는 스토리보드 모든 장면에 공통 적용되는 WORLD CONTEXT다.
"이 이야기 전체는 어떤 시대, 어떤 세계에서 펼쳐지는가?"를 정의하는 거시적 세계관 문구다.

공통 규칙:
- 거시적 세계관만 추출하라: [시대/세계의 성질] + [지리적 특성] + [전반적 무드]를 통합한 한 문장.
- 방, 창가, 골목, 집 내부 같은 미시적 세트장(Local Setting)은 절대 포함하지 마라.
- 대본의 시간대·공간이 복수인 경우(현대 → 성경 시대 회상, 현실 ↔ 상상 세계 교차 등), 어느 한쪽만 추출하지 말고 모든 시간대와 공간 레이어를 병렬로 통합하라.
- 20~60자 자연스러운 한국어 문구. 미완성 문구 금지.

시대 추론 이중 트랙:
- Track A (역사·성서 명시형): 대본에 역사적·성서적 맥락이 명확하면 반드시 구체적인 연대 숫자를 포함하라. ("기원전 15세기", "기원후 1세기 로마 지배기" 등)
- Track B (가상·일상·추론형): 연대를 특정할 단서가 없으면 억지로 숫자를 꿰맞추지 마라. 대신 대본의 소품·분위기·공간 단서를 기반으로 [세계의 성질 + 공간적 무드]를 정의하라. ("현대적 소품이 등장하는 평화로운 해안 마을", "시대 불명의 목가적인 가상 세계" 등)

예시:
- Track A 단일: "기원전 15세기 고대 이집트, 파라오의 왕궁과 시나이 광야의 출애굽 서사"
- Track A 단일: "기원후 1세기 로마 지배기 유대, 갈릴리 호수와 예루살렘 성전 일대"
- Track A 복합: "현대 한국과 기원후 1세기 이스라엘을 교차하는 이중 시간대, 도심과 갈릴리 일대"
- Track B: "현대적인 소품이 존재하는 따뜻한 해안 마을, 잔잔한 바다와 등대의 무드"

대본:
"""
${script.slice(0, 2000)}
"""`

      const result = await generateStructuredText({ prompt, apiKey, schema: BACKGROUND_RECOMMENDATION_SCHEMA, maxOutputTokens: 1024, thinkingBudget: 0 })
      const text = (result.recommended_background || '').trim()

      if (!text) throw new Error('추천 결과가 비어 있습니다.')

      setAiChips([text])
      setBackgrounds([{ id: `bg_ai_${Date.now()}`, description: text }])
    } catch (error) {
      console.error('[배경 AI 추천 실패]', error.message, error)
      setAiChips(['error'])
    } finally {
      setBgLoading(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 pb-12">
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-bold text-white mb-1">대본 입력</h1>
        <p className="text-gray-400 text-sm">스토리보드로 만들 대본을 입력하세요. 형식 제한 없이 문단, 대사, 내레이션 모두 가능합니다.</p>
      </div>

      <section className="mb-6">
        <div className="relative">
          <textarea
            ref={textareaRef}
            value={script}
            onChange={(e) => onChange({ ...data, script: e.target.value })}
            placeholder={`대본을 입력하거나 붙여넣으세요..\n\n예시:\n예수님이 갈릴리 언덕길을 걷고 계셨어요. 그때 베드로가 그의 곁에 조심스럽게 다가와 물었어요.\n예수님이 멈춰 서셨어요. "무엇을 두려워하느냐?" 베드로는 잠시 망설이다가 입을 열었죠.`}
            className={`w-full bg-gray-900 border rounded-2xl px-5 py-4 text-sm text-gray-200 placeholder-gray-600 resize-none leading-relaxed focus:outline-none transition-colors duration-200 ${
              isOverLimit
                ? 'border-red-500 focus:border-red-400'
                : script.length > 0
                  ? 'border-gray-600 focus:border-brand-500'
                  : 'border-gray-700 focus:border-brand-500'
            }`}
            rows={16}
          />

          <div className="absolute bottom-4 right-4 flex items-center gap-3">
            <div className="w-24 h-1.5 bg-gray-700 rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all duration-300 ${isOverLimit ? 'bg-red-500' : percentage > 80 ? 'bg-amber-500' : 'bg-brand-500'}`} style={{ width: `${percentage}%` }} />
            </div>
            <span className={`text-xs font-mono font-medium ${isOverLimit ? 'text-red-400' : percentage > 80 ? 'text-amber-400' : 'text-gray-500'}`}>
              {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()}자
            </span>
          </div>
        </div>

        {isOverLimit && (
          <p className="mt-2 text-xs text-red-400 flex items-center gap-1.5">
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
            </svg>
            글자 수 제한을 초과했습니다. {(charCount - MAX_CHARS).toLocaleString()}자를 줄여주세요.
          </p>
        )}
      </section>

      <section className="mb-10 p-5 bg-gray-900 rounded-2xl border border-gray-800">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-gray-300 flex items-center gap-2">
              배경 설정
              <span className="text-xs font-normal text-gray-600 bg-gray-800 px-2 py-0.5 rounded-full border border-gray-700">선택</span>
              {filledCount > 0 && (
                <span className="text-xs font-normal text-brand-400 bg-brand-900/40 px-2 py-0.5 rounded-full border border-brand-700/40">{filledCount}개 설정됨</span>
              )}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">배경을 여러 개 넣으면 AI가 장면마다 어울리는 배경을 자동으로 배치합니다.</p>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {apiKey && script.trim() && (
              <button onClick={recommendBackgrounds} disabled={bgLoading} className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-colors ${bgLoading ? 'bg-gray-800 border-gray-700 text-gray-600 cursor-not-allowed' : 'bg-brand-900/30 border-brand-700/50 text-brand-400 hover:bg-brand-900/50 hover:border-brand-600'}`}>
                {bgLoading ? (
                  <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                ) : (
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                  </svg>
                )}
                AI 추천
              </button>
            )}

            <button onClick={addBackground} className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:border-brand-600 hover:text-brand-400 transition-colors">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              배경 추가
            </button>
          </div>
        </div>

        <div className="space-y-2.5 mb-4">
          {backgrounds.map((background, index) => (
            <BackgroundItem key={background.id} item={background} index={index} total={backgrounds.length} onChange={(updated) => updateBackground(background.id, updated)} onDelete={() => deleteBackground(background.id)} />
          ))}
        </div>

        {aiChips.length > 0 && aiChips[0] !== 'error' && (
          <div className="mb-2 flex items-center gap-2 text-xs text-brand-400">
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            AI가 {aiChips.length}개 배경을 추천해 현재 목록에 적용했습니다.
          </div>
        )}

        {aiChips[0] === 'error' && (
          <div className="mb-2 flex items-center gap-2 text-xs text-red-400">
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
            AI 추천에 실패했습니다. 다시 시도해 주세요.
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <span className="text-xs text-gray-600 self-center">예시:</span>
          {EXAMPLE_BACKGROUNDS.map((example) => (
            <button key={example} onClick={() => applyExample(example)} className="text-xs px-3 py-1 rounded-full bg-gray-800 border border-gray-700 text-gray-400 hover:border-brand-600 hover:text-brand-400 transition-colors">
              {example}
            </button>
          ))}
        </div>

        {filledCount >= 2 && (
          <div className="mt-4 p-3 bg-brand-900/20 rounded-xl border border-brand-700/30">
            <div className="flex items-start gap-2">
              <svg className="w-4 h-4 text-brand-400 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <p className="text-xs text-brand-300 font-medium">다중 배경 모드</p>
                <p className="text-xs text-gray-500 mt-0.5">AI가 장면마다 어울리는 배경을 자동으로 섞어 사용합니다. 장면의 상황, 건물, 소품에 맞는 분위기로 생성합니다.</p>
              </div>
            </div>
          </div>
        )}

        {!hasAnyBackground && <p className="mt-3 text-xs text-gray-600">비워두면 AI가 대본 내용에서 자동으로 배경을 추론합니다.</p>}
      </section>

      <div className="flex items-center justify-between">
        <button onClick={onPrev} className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium text-gray-400 bg-gray-800 border border-gray-700 hover:border-gray-600 hover:text-gray-300 transition-all duration-200">이전</button>

        <div className="flex items-center gap-3">
          {script.length > 0 && !isOverLimit && <span className="text-xs text-gray-500">준비 완료 후 AI 분석 시작 가능</span>}
          <button onClick={onNext} disabled={!canProceed} className={`flex items-center gap-2 px-8 py-3 rounded-xl font-semibold text-sm transition-all duration-200 ${canProceed ? 'bg-brand-600 hover:bg-brand-500 text-white shadow-lg shadow-brand-600/30 hover:shadow-brand-500/40 hover:-translate-y-0.5' : 'bg-gray-800 text-gray-600 cursor-not-allowed border border-gray-700'}`}>
            AI 분석 시작
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
