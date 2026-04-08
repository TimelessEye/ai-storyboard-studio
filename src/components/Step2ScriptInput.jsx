import { useState, useRef } from 'react'
import { generateText } from '../utils/gemini'

function repairJson(str) {
  let result = ''
  let inString = false
  let escaped = false
  for (let i = 0; i < str.length; i += 1) {
    const c = str[i]
    if (escaped) { result += c; escaped = false; continue }
    if (c === '\\') { result += c; escaped = true; continue }
    if (c === '"') { inString = !inString; result += c; continue }
    if (inString) {
      if (c === '\n') { result += '\\n'; continue }
      if (c === '\r') { result += '\\r'; continue }
      if (c === '\t') { result += '\\t'; continue }
    }
    result += c
  }
  return result
}

function isUsableBackgroundText(value) {
  const text = String(value || '').trim()
  if (text.length < 4 || text.length > 40) return false
  if (/^[\[{"]/.test(text) || /[\]}"]$/.test(text)) return false
  if (/^```/.test(text) || /:/.test(text)) return false
  if (/^\s*(json|array)\s*$/i.test(text)) return false
  return true
}

function parseBackgroundRecommendations(raw) {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()

  try {
    const parsed = JSON.parse(cleaned)
    if (Array.isArray(parsed)) {
      return parsed.map(v => String(v).trim()).filter(isUsableBackgroundText).slice(0, 4)
    }
  } catch {
    try {
      const repaired = JSON.parse(repairJson(cleaned))
      if (Array.isArray(repaired)) {
        return repaired.map(v => String(v).trim()).filter(isUsableBackgroundText).slice(0, 4)
      }
    } catch {}
  }

  const quotedMatches = [...cleaned.matchAll(/"([^"]{4,40})"/g)]
    .map(m => m[1].trim())
    .filter(isUsableBackgroundText)
    .slice(0, 4)
  if (quotedMatches.length > 0) return quotedMatches

  return cleaned
    .split('\n')
    .map(l => l.replace(/^[\s\-*•\d.)]+/, '').replace(/["'`]/g, '').trim())
    .filter(isUsableBackgroundText)
    .slice(0, 4)
}

const MAX_CHARS = 8000

const EXAMPLE_BACKGROUNDS = [
  '성경 시대, 1세기 이스라엘, 자연 배경 중심',
  '현대 한국, 교회와 가정 배경',
  '중세 유럽, 성과 마을 배경',
  '현대 한국, 도넛가게 주변',
  '고대 이집트, 사막과 피라미드',
]

function BackgroundItem({ item, index, total, onChange, onDelete }) {
  return (
    <div className="flex items-start gap-2 group">
      {/* 번호 */}
      <div className="flex-shrink-0 w-6 h-6 mt-2.5 rounded-full bg-gray-800 border border-gray-700 flex items-center justify-center text-xs font-bold text-gray-500">
        {index + 1}
      </div>

      {/* 입력 */}
      <div className="flex-1">
        <input
          type="text"
          value={item.description}
          onChange={(e) => onChange({ ...item, description: e.target.value })}
          placeholder={`배경 ${index + 1}: 예) 현대 한국, 도넛가게`}
          className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-brand-500 transition-colors"
        />
      </div>

      {/* 삭제 버튼 (1개일 때는 숨김) */}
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

export default function Step2ScriptInput({ data, onChange, onNext, onPrev, apiKey }) {
  const textareaRef = useRef(null)
  const [bgLoading, setBgLoading] = useState(false)
  const [aiChips, setAiChips]     = useState([])

  const script = data.script || ''
  // backgrounds: [{ id, description }]
  const backgrounds = data.backgrounds && data.backgrounds.length > 0
    ? data.backgrounds
    : [{ id: 'bg_1', description: '' }]

  const charCount   = script.length
  const isOverLimit = charCount > MAX_CHARS
  const canProceed  = script.trim().length > 0 && !isOverLimit

  const percentage = Math.min((charCount / MAX_CHARS) * 100, 100)

  const setBackgrounds = (next) => onChange({ ...data, backgrounds: next })
  const setCleanBackgrounds = (next) => {
    const cleaned = (next || []).filter((item) => isUsableBackgroundText(item?.description))
    if (cleaned.length > 0) {
      onChange({ ...data, backgrounds: cleaned })
    }
  }

  const updateBackground = (id, updated) =>
      setBackgrounds(backgrounds.map(b => b.id === id ? updated : b))

  const addBackground = () => {
    const newId = `bg_${Date.now()}`
    setBackgrounds([...backgrounds, { id: newId, description: '' }])
  }

  const deleteBackground = (id) => {
    if (backgrounds.length <= 1) return
    setBackgrounds(backgrounds.filter(b => b.id !== id))
  }

  const applyExample = (example) => {
    // 빈 항목이 있으면 거기에 채우고, 없으면 추가
    const emptyIdx = backgrounds.findIndex(b => !b.description.trim())
    if (emptyIdx >= 0) {
      const next = [...backgrounds]
      next[emptyIdx] = { ...next[emptyIdx], description: example }
      setBackgrounds(next)
    } else {
      setBackgrounds([...backgrounds, { id: `bg_${Date.now()}`, description: example }])
    }
  }

  const hasAnyBackground = backgrounds.some(b => b.description.trim())
  const filledCount = backgrounds.filter(b => b.description.trim()).length

  const recommendBackgrounds = async () => {
    if (!apiKey || !script.trim() || bgLoading) return
    setBgLoading(true)
    setAiChips([])
    let raw = ''
    try {
      const prompt = `다음 대본을 분석하여 스토리보드 배경 설정을 3개 추천해줘.
각 배경은 "시대, 장소 유형, 분위기" 형식으로 20자 이내로 작성.
한 줄에 하나씩, 번호 없이, 추가 설명 없이 배경 텍스트만 출력.

대본:
"""
${script.slice(0, 2000)}
"""`
      const promptJson = `다음 대본을 분석하여 스토리보드 배경 설정 3개를 추천해줘.
각 항목은 8~24자 정도의 자연스러운 한국어 문구로 작성하고, 미완성 문구는 금지해.
반드시 JSON 배열만 출력해.

예시:
["성서시대, 비 내리는 골목", "성서시대, 등불 켜진 실내", "성서시대, 조용한 돌무덤 입구"]

대본:
"""
${script.slice(0, 2000)}
""" `
      raw = await generateText({ prompt: promptJson, apiKey, maxOutputTokens: 512 })
      try {
        const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()
        const parsed = JSON.parse(cleaned)
        if (Array.isArray(parsed)) {
          const arr = parsed.map(v => String(v).trim()).filter(v => v.length >= 4).slice(0, 4)
          if (arr.length > 0) {
            setAiChips(arr)
            const newBgs = arr.map((desc, i) => ({ id: `bg_ai_${Date.now()}_${i}`, description: desc }))
            setCleanBackgrounds(newBgs)
            return
          }
        }
      } catch {}
      console.log('[배경 AI 추천 응답]', raw)
      // 줄 단위 파싱 (JSON 불필요)
      let arr = []
      const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()
      const quotedMatches = [...cleaned.matchAll(/"([^"]{4,})"/g)].map(m => m[1].trim())
      if (quotedMatches.length > 0) {
        arr = quotedMatches.slice(0, 4)
      } else {
        arr = raw
        .split('\n')
        .map(l => l.replace(/^[\s\-*•·\d.)]+/, '').replace(/["'`]/g, '').trim())
        .filter(l => l.length > 2)
        .slice(0, 4)
      }
      if (arr.length > 0) {
        setAiChips(arr)
        const newBgs = arr.map((desc, i) => ({ id: `bg_ai_${Date.now()}_${i}`, description: desc }))
        setCleanBackgrounds(newBgs)
      } else {
        throw new Error('추천 결과 파싱 실패. raw: ' + raw)
      }
    } catch (e) {
      console.error('[배경 AI 추천 실패]', e.message, '\nraw:', raw)
      setAiChips(['error'])
    } finally {
      setBgLoading(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 pb-12">
      {/* Header */}
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-bold text-white mb-1">대본 입력</h1>
        <p className="text-gray-400 text-sm">
          스토리보드로 만들 대본을 입력하세요. 형식 제한 없이 산문, 대화체, 내레이션 모두 가능합니다.
        </p>
      </div>

      {/* Script Textarea */}
      <section className="mb-6">
        <div className="relative">
          <textarea
            ref={textareaRef}
            value={script}
            onChange={(e) => onChange({ ...data, script: e.target.value })}
            placeholder={`대본을 입력하거나 붙여넣기 하세요...\n\n예시:\n예수님이 갈릴리 호숫가를 걷고 계셨습니다. 어부 베드로와 그의 형제 안드레가 그물을 던지고 있었습니다.\n예수님이 말씀하셨습니다. "나를 따라오라. 내가 너희를 사람 낚는 어부가 되게 하리라."`}
            className={`
              w-full bg-gray-900 border rounded-2xl px-5 py-4 text-sm text-gray-200
              placeholder-gray-600 resize-none leading-relaxed
              focus:outline-none transition-colors duration-200
              ${isOverLimit
                ? 'border-red-500 focus:border-red-400'
                : script.length > 0
                  ? 'border-gray-600 focus:border-brand-500'
                  : 'border-gray-700 focus:border-brand-500'
              }
            `}
            rows={16}
          />

          {/* Floating char count */}
          <div className="absolute bottom-4 right-4 flex items-center gap-3">
            <div className="w-24 h-1.5 bg-gray-700 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isOverLimit ? 'bg-red-500' :
                  percentage > 80 ? 'bg-amber-500' :
                  'bg-brand-500'
                }`}
                style={{ width: `${percentage}%` }}
              />
            </div>
            <span className={`text-xs font-mono font-medium ${
              isOverLimit ? 'text-red-400' :
              percentage > 80 ? 'text-amber-400' :
              'text-gray-500'
            }`}>
              {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()}자
            </span>
          </div>
        </div>

        {isOverLimit && (
          <p className="mt-2 text-xs text-red-400 flex items-center gap-1.5">
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
            </svg>
            글자수 제한을 초과했습니다. {(charCount - MAX_CHARS).toLocaleString()}자를 줄여주세요.
          </p>
        )}
      </section>

      {/* Background Setting — 다중 입력 */}
      <section className="mb-10 p-5 bg-gray-900 rounded-2xl border border-gray-800">
        {/* 헤더 */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-gray-300 flex items-center gap-2">
              배경 설정
              <span className="text-xs font-normal text-gray-600 bg-gray-800 px-2 py-0.5 rounded-full border border-gray-700">선택</span>
              {filledCount > 0 && (
                <span className="text-xs font-normal text-brand-400 bg-brand-900/40 px-2 py-0.5 rounded-full border border-brand-700/40">
                  {filledCount}개 설정됨
                </span>
              )}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              배경이 여러 개면 AI가 각 장면을 자동으로 알맞은 배경에 배치합니다
            </p>
          </div>

          {/* 버튼 그룹 */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {apiKey && script.trim() && (
              <button
                onClick={recommendBackgrounds}
                disabled={bgLoading}
                className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-colors
                  ${bgLoading
                    ? 'bg-gray-800 border-gray-700 text-gray-600 cursor-not-allowed'
                    : 'bg-brand-900/30 border-brand-700/50 text-brand-400 hover:bg-brand-900/50 hover:border-brand-600'
                  }`}
              >
                {bgLoading ? (
                  <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                ) : (
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" /></svg>
                )}
                AI 추천
              </button>
            )}
            <button
              onClick={addBackground}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:border-brand-600 hover:text-brand-400 transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              배경 추가
            </button>
          </div>
        </div>

        {/* 배경 입력 목록 */}
        <div className="space-y-2.5 mb-4">
          {backgrounds.map((bg, idx) => (
            <BackgroundItem
              key={bg.id}
              item={bg}
              index={idx}
              total={backgrounds.length}
              onChange={(updated) => updateBackground(bg.id, updated)}
              onDelete={() => deleteBackground(bg.id)}
            />
          ))}
        </div>

        {/* AI 추천 결과 알림 */}
        {aiChips.length > 0 && aiChips[0] !== 'error' && (
          <div className="mb-2 flex items-center gap-2 text-xs text-brand-400">
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/></svg>
            AI가 {aiChips.length}개 배경을 추천하여 위 목록에 적용했습니다.
          </div>
        )}
        {aiChips[0] === 'error' && (
          <div className="mb-2 flex items-center gap-2 text-xs text-red-400">
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"/></svg>
            AI 추천 실패. 다시 시도해주세요.
          </div>
        )}

        {/* 예시 칩 */}
        <div className="flex flex-wrap gap-2">
          <span className="text-xs text-gray-600 self-center">예시:</span>
          {EXAMPLE_BACKGROUNDS.map((ex) => (
            <button
              key={ex}
              onClick={() => applyExample(ex)}
              className="text-xs px-3 py-1 rounded-full bg-gray-800 border border-gray-700 text-gray-400 hover:border-brand-600 hover:text-brand-400 transition-colors"
            >
              {ex}
            </button>
          ))}
        </div>

        {/* 배경 다수 설정 시 안내 */}
        {filledCount >= 2 && (
          <div className="mt-4 p-3 bg-brand-900/20 rounded-xl border border-brand-700/30">
            <div className="flex items-start gap-2">
              <svg className="w-4 h-4 text-brand-400 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <p className="text-xs text-brand-300 font-medium">다중 배경 모드</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  AI가 장면마다 어느 배경에 속하는지 자동으로 판별하여 태그를 부여합니다. 각 장면의 의상, 건축물, 소품이 해당 배경에 맞게 생성됩니다.
                </p>
              </div>
            </div>
          </div>
        )}

        {!hasAnyBackground && (
          <p className="mt-3 text-xs text-gray-600">
            💡 비워두면 AI가 대본 내용에서 자동으로 배경을 추론합니다.
          </p>
        )}
      </section>

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={onPrev}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium text-gray-400 bg-gray-800 border border-gray-700 hover:border-gray-600 hover:text-gray-300 transition-all duration-200"
        >
          ← 이전
        </button>

        <div className="flex items-center gap-3">
          {script.length > 0 && !isOverLimit && (
            <span className="text-xs text-gray-500">준비 완료 · AI 분석 시작 가능</span>
          )}
          <button
            onClick={onNext}
            disabled={!canProceed}
            className={`
              flex items-center gap-2 px-8 py-3 rounded-xl font-semibold text-sm transition-all duration-200
              ${canProceed
                ? 'bg-brand-600 hover:bg-brand-500 text-white shadow-lg shadow-brand-600/30 hover:shadow-brand-500/40 hover:-translate-y-0.5'
                : 'bg-gray-800 text-gray-600 cursor-not-allowed border border-gray-700'
              }
            `}
          >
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
