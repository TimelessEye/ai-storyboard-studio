import { useState, useRef, useEffect } from 'react'

function markSceneContextDirty(scene, overrides = {}) {
  return {
    ...scene,
    ...overrides,
    summary: overrides.summary ?? '',
    setting: overrides.setting ?? '',
    timeOfDay: overrides.timeOfDay ?? '',
    visualPromptSeed: undefined,
    prompt: undefined,
    sceneContextNeedsRefresh: true,
  }
}

// ─── 장면 카드 ────────────────────────────────────────────────────────────────
function SceneCard({ scene, index, total, onChange, onDelete, onAddBelow, onMergeUp, onMergeDown }) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const textareaRef = useRef(null)

  // textarea 자동 높이
  useEffect(() => {
    const ta = textareaRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = ta.scrollHeight + 'px'
  }, [scene.text])

  return (
    <div className="group bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden hover:border-gray-700 transition-colors">
      {/* 번호 + 텍스트 */}
      <div className="px-4 pt-4 pb-2 flex items-start gap-3">
        <div className="flex-shrink-0 w-7 h-7 rounded-lg bg-gray-800 border border-gray-700 flex items-center justify-center text-xs font-bold text-gray-500 mt-0.5">
          {index + 1}
        </div>
        <textarea
          ref={textareaRef}
          value={scene.text}
          onChange={(e) => onChange(markSceneContextDirty(scene, { text: e.target.value }))}
          className="flex-1 bg-transparent text-sm text-gray-200 leading-relaxed resize-none focus:outline-none placeholder-gray-700 min-h-[40px]"
          placeholder="장면 내용을 입력하세요..."
        />
      </div>

      {/* 하단: 글자수 + 액션 버튼 */}
      <div className="px-4 pb-3 flex items-center justify-between border-t border-gray-800/50">
        <span className="text-xs text-gray-700 font-mono">{scene.text.length}자</span>

        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          {/* 위 장면과 합치기 */}
          <Btn title="위 장면과 합치기" disabled={index === 0} onClick={onMergeUp}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
          </Btn>
          {/* 아래 장면과 합치기 */}
          <Btn title="아래 장면과 합치기" disabled={index === total - 1} onClick={onMergeDown}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </Btn>

          <div className="w-px h-4 bg-gray-800 mx-0.5" />

          {/* 아래에 장면 추가 */}
          <Btn title="아래에 장면 추가" onClick={onAddBelow}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </Btn>

          {/* 삭제 */}
          {confirmDelete ? (
            <div className="flex items-center gap-1 ml-1">
              <span className="text-xs text-red-400">삭제?</span>
              <button onClick={onDelete} className="text-xs px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white transition-colors">확인</button>
              <button onClick={() => setConfirmDelete(false)} className="text-xs px-2 py-0.5 rounded bg-gray-700 hover:bg-gray-600 text-gray-300 transition-colors">취소</button>
            </div>
          ) : (
            <Btn title="장면 삭제" danger onClick={() => setConfirmDelete(true)}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </Btn>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── 아이콘 버튼 ──────────────────────────────────────────────────────────────
function Btn({ children, title, onClick, disabled, danger }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`p-1.5 rounded-lg transition-colors
        ${disabled
          ? 'text-gray-800 cursor-not-allowed'
          : danger
            ? 'text-gray-600 hover:text-red-400 hover:bg-red-400/10'
            : 'text-gray-600 hover:text-gray-300 hover:bg-gray-700'
        }
      `}
    >
      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        {children}
      </svg>
    </button>
  )
}

// ─── 메인 Step 4 컴포넌트 ─────────────────────────────────────────────────────
// 장면 데이터는 Step3의 "다음" 버튼에서 이미 분할되어 넘어옴
// Step4는 편집만 담당
export default function Step4ScriptEdit({ data, onChange, onNext, onPrev }) {
  const scenes      = data.scenes || []
  const totalChars  = scenes.reduce((sum, s) => sum + s.text.length, 0)

  const updateScenes = (next) => onChange({ ...data, scenes: next })

  const updateScene = (id, updated) =>
    updateScenes(scenes.map(s => s.id === id ? updated : s))

  const deleteScene = (id) =>
    updateScenes(scenes.filter(s => s.id !== id))

  const addBelow = (idx) => {
    const newScene = markSceneContextDirty({
      id: `scene_${Date.now()}`,
      text: '',
      summary: '',
      characters: [],
      setting: '',
      timeOfDay: '',
      backgroundId: null,
    })
    const next = [...scenes]
    next.splice(idx + 1, 0, newScene)
    updateScenes(next)
  }

  const mergeUp = (idx) => {
    if (idx === 0) return
    const next = [...scenes]
    const merged = markSceneContextDirty(next[idx - 1], {
      text: next[idx - 1].text + '\n' + next[idx].text,
    })
    next.splice(idx - 1, 2, merged)
    updateScenes(next)
  }

  const mergeDown = (idx) => {
    if (idx === scenes.length - 1) return
    const next = [...scenes]
    const merged = markSceneContextDirty(next[idx], {
      text: next[idx].text + '\n' + next[idx + 1].text,
    })
    next.splice(idx, 2, merged)
    updateScenes(next)
  }

  return (
    <div className="max-w-3xl mx-auto px-4 pb-12">
      {/* 헤더 */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white mb-0.5">대본 편집</h1>
          <p className="text-gray-500 text-sm">장면을 확인하고 합치기·분리·수정하세요</p>
        </div>
      </div>

      {/* 요약 바 */}
      <div className="mb-6 px-4 py-3 bg-gray-900 border border-gray-800 rounded-xl flex items-center gap-6 text-sm">
        <div className="flex items-center gap-2">
          <span className="text-gray-600 text-xs">총 장면</span>
          <span className="font-bold text-white">{scenes.length}개</span>
        </div>
        <div className="w-px h-4 bg-gray-800" />
        <div className="flex items-center gap-2">
          <span className="text-gray-600 text-xs">전체 글자수</span>
          <span className="font-bold text-white font-mono">{totalChars.toLocaleString()}자</span>
        </div>
        <div className="w-px h-4 bg-gray-800" />
        <span className="text-xs text-gray-600">장면 카드 위에 마우스를 올리면 편집 버튼이 나타납니다</span>
      </div>

      {/* 장면 카드 리스트 */}
      {scenes.length === 0 ? (
        <div className="text-center py-16 text-gray-600 text-sm border border-dashed border-gray-800 rounded-2xl">
          <div className="text-3xl mb-3">📄</div>
          <p>장면이 없습니다.</p>
          <button
            onClick={() => addBelow(-1)}
            className="mt-4 text-xs px-4 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 transition-colors"
          >첫 장면 추가</button>
        </div>
      ) : (
        <div className="space-y-2">
          {scenes.map((scene, idx) => (
            <SceneCard
              key={scene.id}
              scene={scene}
              index={idx}
              total={scenes.length}
              onChange={(updated) => updateScene(scene.id, updated)}
              onDelete={() => deleteScene(scene.id)}
              onAddBelow={() => addBelow(idx)}
              onMergeUp={() => mergeUp(idx)}
              onMergeDown={() => mergeDown(idx)}
            />
          ))}

          <button
            onClick={() => addBelow(scenes.length - 1)}
            className="w-full py-3 rounded-2xl border-2 border-dashed border-gray-800 text-gray-700 text-sm hover:border-gray-700 hover:text-gray-500 transition-colors flex items-center justify-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            장면 추가
          </button>
        </div>
      )}

      {/* 네비게이션 */}
      <div className="mt-8 flex items-center justify-between">
        <button
          onClick={onPrev}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium text-gray-400 bg-gray-800 border border-gray-700 hover:border-gray-600 hover:text-gray-300 transition-all"
        >
          ← 이전
        </button>
        <div className="flex items-center gap-3">
          {scenes.length > 0 && (
            <span className="text-xs text-gray-500">{scenes.length}개 장면 준비 완료</span>
          )}
          <button
            onClick={onNext}
            disabled={scenes.length === 0}
            className={`
              px-8 py-3 rounded-xl font-semibold text-sm transition-all duration-200
              ${scenes.length > 0
                ? 'bg-brand-600 hover:bg-brand-500 text-white shadow-lg shadow-brand-600/30 hover:shadow-brand-500/40 hover:-translate-y-0.5'
                : 'bg-gray-800 text-gray-600 cursor-not-allowed border border-gray-700'
              }
            `}
          >
            스튜디오로 →
          </button>
        </div>
      </div>
    </div>
  )
}
