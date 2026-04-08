import { useState } from 'react'
import StepIndicator from './components/StepIndicator'
import { useCallback } from 'react'
import Step1StyleSelect from './components/Step1StyleSelect'
import Step2ScriptInput from './components/Step2ScriptInputClean'
import Step3Analysis from './components/Step3Analysis'
import Step4ScriptEdit from './components/Step4ScriptEditFinal'
import Step5Studio from './components/Step5Studio'
import { validateDataStructure } from './utils/step5PromptComposer'
import { recomputeProjectRenderStates } from './utils/renderState'

const STEP_NAMES = ['스타일 선택', '대본 입력', '인물장소 분석', '대본 편집', '스튜디오']

const initialProjectData = {
  schema_version: '1.5.0',
  style: null,
  ratio: '16:9',
  customImagePreviews: [],
  customPalette: [],
  customStyleDescription: '',
  script: '',
  backgrounds: [{ id: 'bg_1', description: '' }],
  characters: [],
  locations: [],
  inferredLocations: [],
  spatialGroups: [],
  props: [],
  scenes: [],
}

// 구버전 JSON 로드 시 새 필드를 초기화하는 마이그레이션 함수
export function migrateProjectData(data) {
  if (!data || typeof data !== 'object') return initialProjectData
  const migrated = { ...initialProjectData, ...data }
  migrated.schema_version = '1.5.0'

  // ── Props: visual_content 신규 필드 ───────────────────────────────────────
  migrated.props = Array.isArray(data.props) ? data.props.map(p => ({
    ...p,
    asset_type:     p.asset_type     || 'prop',
    visual_content: p.visual_content ?? '',
    variants: Array.isArray(p.variants) ? p.variants : [],
  })) : []

  // ── Characters: biometric/styling 분리 마이그레이션 ───────────────────────
  // v1.3.0 이전: description 단일 필드 → biometric_description_en에 전체 이관.
  // styling_description_en은 빈 문자열로 초기화 (Step 3 재분석 권장).
  // getFullDescription()이 구형 description을 폴백으로 지원하므로 하위호환 보장.
  migrated.characters = (Array.isArray(data.characters) ? data.characters : []).map(c => ({
    ...c,
    biometric_description_en: c.biometric_description_en ?? (c.description || ''),
    styling_description_en:   c.styling_description_en   ?? '',
    variants: Array.isArray(c.variants) ? c.variants : [],
  }))

  // ── Scenes: 신규 필드 초기화 ─────────────────────────────────────────────
  migrated.scenes = (Array.isArray(data.scenes) ? data.scenes : []).map(s => ({
    ...s,
    is_manually_edited: s.is_manually_edited ?? false,
    props_in_scene:     Array.isArray(s.props_in_scene) ? s.props_in_scene : [],
    variant_assignments: (s.variant_assignments && typeof s.variant_assignments === 'object') ? s.variant_assignments : {},
    // v1.2.0
    camera_directive:     (s.camera_directive && typeof s.camera_directive === 'object') ? s.camera_directive : null,
    physical_interactions: Array.isArray(s.physical_interactions)
      ? s.physical_interactions.map(pi => ({
          ...pi,
          prop_face: pi.prop_face ?? '', // v1.4.0: 소품 면 방향
        }))
      : [],
    // v1.3.0
    prop_text_anchors: (s.prop_text_anchors && typeof s.prop_text_anchors === 'object') ? s.prop_text_anchors : {},
    // v1.4.0
    prop_visual_content_overrides: (s.prop_visual_content_overrides && typeof s.prop_visual_content_overrides === 'object') ? s.prop_visual_content_overrides : {},
    scenePropOverrides: (s.scenePropOverrides && typeof s.scenePropOverrides === 'object') ? s.scenePropOverrides : {},
    render_state: (s.render_state && typeof s.render_state === 'object') ? s.render_state : null,
    promptUserEdited: s.promptUserEdited ?? false,
  }))

  return recomputeProjectRenderStates(migrated)
}

function PreflightWarningModal({ warnings, onProceed, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-gray-900 border border-amber-700/50 rounded-2xl p-6 w-full max-w-lg mx-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 mb-1">
          <svg className="w-4 h-4 text-amber-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
          <h2 className="text-sm font-semibold text-amber-300">스튜디오 진입 전 확인 사항</h2>
        </div>
        <p className="text-xs text-gray-500 mb-4">아래 항목을 수정하면 이미지 생성 결과가 더 안정적입니다. 그대로 진행할 수도 있습니다.</p>
        <ul className="space-y-2 mb-5 max-h-56 overflow-y-auto pr-1">
          {warnings.map((w, i) => (
            <li key={i} className="flex items-start gap-2 text-xs text-amber-200/80 bg-amber-900/20 border border-amber-700/30 rounded-lg px-3 py-2">
              <span className="text-amber-500 mt-0.5 flex-shrink-0">•</span>
              <span>{w}</span>
            </li>
          ))}
        </ul>
        <div className="flex gap-2 justify-end">
          <button onClick={onClose} className="text-sm px-4 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 transition-colors">돌아가기</button>
          <button onClick={onProceed} className="text-sm px-5 py-2 rounded-xl bg-amber-700 hover:bg-amber-600 text-white font-medium transition-colors">그래도 진행</button>
        </div>
      </div>
    </div>
  )
}

function ApiKeyModal({ apiKey, onSave, onClose }) {
  const [val, setVal] = useState(apiKey)
  const [show, setShow] = useState(false)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm mx-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-base font-semibold text-white mb-1">Gemini API 키 설정</h2>
        <p className="text-xs text-gray-500 mb-4">
          Google AI Studio에서 발급받은 API 키를 입력하세요.
          <br />
          키는 브라우저에만 저장되며 서버로 전송되지 않습니다.
        </p>
        <div className="relative">
          <input type={show ? 'text' : 'password'} value={val} onChange={(e) => setVal(e.target.value)} placeholder="AIza..." className="w-full bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-brand-500 pr-20" />
          <button onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-500 hover:text-gray-300 px-2 py-1">{show ? '숨기기' : '보기'}</button>
        </div>
        <div className="flex gap-2 mt-4 justify-end">
          <button onClick={onClose} className="text-sm px-4 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300">취소</button>
          <button onClick={() => { onSave(val.trim()); onClose() }} className="text-sm px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-medium">저장</button>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [currentStep, setCurrentStep] = useState(1)
  const [projectData, setProjectData] = useState(initialProjectData)
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('gemini_api_key') || '')
  const [showApiModal, setShowApiModal] = useState(false)
  const [preflightWarnings, setPreflightWarnings] = useState([])
  const [showPreflightModal, setShowPreflightModal] = useState(false)

  const saveApiKey = (key) => {
    setApiKey(key)
    localStorage.setItem('gemini_api_key', key)
  }

  const applyAuthoritativeProjectUpdate = useCallback((nextProjectData) => {
    setProjectData((previousProjectData) => {
      const candidate = typeof nextProjectData === 'function'
        ? nextProjectData(previousProjectData)
        : nextProjectData
      return recomputeProjectRenderStates(candidate)
    })
  }, [])

  const handleStep4Next = () => {
    const warnings = validateDataStructure(projectData)
    if (warnings.length > 0) {
      setPreflightWarnings(warnings)
      setShowPreflightModal(true)
    } else {
      setCurrentStep(5)
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col">
      <header className="border-b border-gray-800 bg-gray-950/80 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-brand-500 to-purple-600 flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z" />
              </svg>
            </div>
            <span className="font-bold text-sm text-white tracking-tight">AI Storyboard Studio</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-600 hidden sm:inline">Step {currentStep} — {STEP_NAMES[currentStep - 1]}</span>
            <button onClick={() => setShowApiModal(true)} className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-colors ${apiKey ? 'bg-emerald-900/30 border-emerald-700/50 text-emerald-400 hover:bg-emerald-900/50' : 'bg-amber-900/30 border-amber-700/50 text-amber-400 hover:bg-amber-900/50 animate-pulse'}`}>
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
              </svg>
              {apiKey ? 'API 연결됨' : 'API 키 필요'}
            </button>
            <button onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...projectData, _savedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' })); a.download = `storyboard_${Date.now()}.json`; a.click() }} className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300 hover:border-gray-600 transition-colors">프로젝트 저장</button>
          </div>
        </div>
      </header>
      <div className="border-b border-gray-800/60 bg-gray-950">
        <StepIndicator currentStep={currentStep} />
      </div>
      <main className="flex-1 py-8">
        {currentStep === 1 && <Step1StyleSelect data={projectData} onChange={setProjectData} onNext={() => setCurrentStep(2)} />}
        {currentStep === 2 && <Step2ScriptInput data={projectData} onChange={setProjectData} onNext={() => setCurrentStep(3)} onPrev={() => setCurrentStep(1)} apiKey={apiKey} />}
        {currentStep === 3 && <Step3Analysis data={projectData} onChange={setProjectData} onNext={() => setCurrentStep(4)} onPrev={() => setCurrentStep(2)} apiKey={apiKey} />}
        {currentStep === 4 && <Step4ScriptEdit data={projectData} onChange={setProjectData} onNext={handleStep4Next} onPrev={() => setCurrentStep(3)} apiKey={apiKey} />}
        {currentStep === 5 && <Step5Studio data={projectData} onChange={applyAuthoritativeProjectUpdate} onPrev={() => setCurrentStep(4)} apiKey={apiKey} />}
      </main>
      <div className="h-px bg-gradient-to-r from-transparent via-brand-500/20 to-transparent" />
      {showApiModal && <ApiKeyModal apiKey={apiKey} onSave={saveApiKey} onClose={() => setShowApiModal(false)} />}
      {showPreflightModal && (
        <PreflightWarningModal
          warnings={preflightWarnings}
          onProceed={() => { setShowPreflightModal(false); setCurrentStep(5) }}
          onClose={() => setShowPreflightModal(false)}
        />
      )}
    </div>
  )
}
