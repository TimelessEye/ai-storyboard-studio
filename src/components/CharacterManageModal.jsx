import { useState, useRef } from 'react'
import { generateStructuredText, generateImage, buildDescriptionPrompt, buildSheetPrompt, CHARACTER_DESCRIPTION_SCHEMA } from '../utils/gemini'
import { splitImageHorizontally, fileToDataUrl } from '../utils/imageUtils'
import {
  applyMaterializedCharacterSheetAuthorityStateful,
  getActiveEmotionSelection,
  getCharacterSheetEditBiometricInitialValue,
  getCharacterSheetEditStylingInitialValue,
  getCharacterSheetReviewBiometricDisplay,
  getCharacterSheetReviewStylingDisplay,
  withCharacterEmotionAuthorIntent,
} from '../utils/characterSheetStabilizer'

const EMOTIONS = [
  { id: 'neutral',   label: '중립', emoji: '😐' },
  { id: 'happy',     label: '기쁨', emoji: '😊' },
  { id: 'sad',       label: '슬픔', emoji: '😢' },
  { id: 'surprised', label: '놀람', emoji: '😲' },
  { id: 'angry',     label: '분노', emoji: '😠' },
  { id: 'serene',    label: '평온', emoji: '😌' },
]

// ─── 감정 슬롯 ────────────────────────────────────────────────────────────────
function buildCanonicalCharacterUpdate(character, patch = {}) {
  return { ...character, ...patch }
}

function applyMaterializedCharacterSheetAuthority(character = {}, context = {}) {
  return applyMaterializedCharacterSheetAuthorityStateful(character, context)
}

function buildManualBiometricOverrideCharacter(character = {}, nextBiometric = '') {
  const manualValue = (nextBiometric || '').trim()
  return applyMaterializedCharacterSheetAuthority({
    ...character,
    manualOverrides: {
      ...(character?.manualOverrides && typeof character.manualOverrides === 'object' ? character.manualOverrides : {}),
      biometric: manualValue,
    },
    manualOverridesMeta: {
      ...(character?.manualOverridesMeta && typeof character.manualOverridesMeta === 'object' ? character.manualOverridesMeta : {}),
      biometric: { source: 'user_edit' },
    },
    biometric_description_en: manualValue,
    characterSheetBiometricProjection: {
      ...(character?.characterSheetBiometricProjection && typeof character.characterSheetBiometricProjection === 'object'
        ? character.characterSheetBiometricProjection
        : {}),
      selectedSource: 'manual_override',
      selectedValue: manualValue,
      userFacingDetailView: manualValue,
    },
  }, {
    detailTier: character?.characterSheetPrincipleState?.detailTier || '',
    manualOverride: { biometric: manualValue },
    manualOverridesMeta: { biometric: { source: 'user_edit' } },
  })
}

function buildManualStylingOverrideCharacter(character = {}, nextStyling = '') {
  const manualValue = (nextStyling || '').trim()
  return applyMaterializedCharacterSheetAuthority({
    ...character,
    manualOverrides: {
      ...(character?.manualOverrides && typeof character.manualOverrides === 'object' ? character.manualOverrides : {}),
      styling: manualValue,
    },
    manualOverridesMeta: {
      ...(character?.manualOverridesMeta && typeof character.manualOverridesMeta === 'object' ? character.manualOverridesMeta : {}),
      styling: { source: 'user_edit' },
    },
    base_styling_core_en: manualValue,
    characterSheetVariantProjection: {
      ...(character?.characterSheetVariantProjection && typeof character.characterSheetVariantProjection === 'object'
        ? character.characterSheetVariantProjection
        : {}),
      selectedSource: 'manual_override',
      selectedValue: manualValue,
      userFacingDetailView: manualValue,
      activeVariantId: '',
    },
  }, {
    detailTier: character?.characterSheetPrincipleState?.detailTier || '',
    manualOverride: { styling: manualValue },
    manualOverridesMeta: { styling: { source: 'user_edit' } },
  })
}

function getCharacterEmotionSelectionState(character) {
  return getActiveEmotionSelection(character)
}

function EmotionSlot({ emotion, imageUrl, onUpload }) {
  const fileRef = useRef(null)
  const meta = EMOTIONS.find(e => e.id === emotion)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative rounded-xl overflow-hidden bg-gray-800 border border-gray-700 group" style={{ height: '180px' }}>
        {imageUrl ? (
          <>
            <img src={imageUrl} alt={meta?.label} className="w-full h-full object-contain" />
            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <button onClick={() => fileRef.current?.click()}
                className="text-xs px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20">
                이미지 교체
              </button>
            </div>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3">
            <span className="text-2xl opacity-30">{meta?.emoji}</span>
            <span className="text-xs text-gray-700">{meta?.label}</span>
          </div>
        )}
      </div>
      <div className="text-center text-xs text-gray-500">{meta?.emoji} {meta?.label}</div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={async (e) => {
        const file = e.target.files[0]
        if (file) { const url = await fileToDataUrl(file); onUpload(emotion, url) }
        e.target.value = ''
      }} />
    </div>
  )
}

// ─── 캐릭터 카드 ─────────────────────────────────────────────────────────────
function CharacterCard({ character, onUpdate, onDelete, apiKey, styleId, customImagePreviews = [], customStyleDescription = '', customPalette = [], backgrounds = [] }) {
  const [editingName,      setEditingName]      = useState(false)
  const [editingBiometric, setEditingBiometric] = useState(false)
  const [editingStyling,   setEditingStyling]   = useState(false)
  const [nameVal,          setNameVal]          = useState(character.name)
  const [bioVal,           setBioVal]           = useState(getCharacterSheetEditBiometricInitialValue(character))
  const [stylingVal,       setStylingVal]       = useState(getCharacterSheetEditStylingInitialValue(character))
  const [generating, setGenerating]   = useState(false)
  const [genError, setGenError]       = useState(null)
  const [variantsExpanded, setVariantsExpanded] = useState(false)
  const [generatingVariantId, setGeneratingVariantId] = useState(null)
  const [variantGenError, setVariantGenError] = useState(null)
  const activeEmotions = getCharacterEmotionSelectionState(character)
  const displayBiometric = getCharacterSheetReviewBiometricDisplay(character)
  const displayStyling = getCharacterSheetReviewStylingDisplay(character)

  const handleNameSave = () => {
    if (nameVal.trim()) onUpdate({ ...character, name: nameVal.trim() })
    setEditingName(false)
  }
  const handleBiometricSave = () => {
    onUpdate(buildManualBiometricOverrideCharacter(character, bioVal))
    setEditingBiometric(false)
  }
  const handleStylingSave = () => {
    onUpdate(buildCanonicalCharacterUpdate(
      character,
      buildManualStylingOverrideCharacter(character, stylingVal)
    ))
    setEditingStyling(false)
  }
  const toggleEmotion = (id) => {
    if (id === 'neutral') return
    const next = activeEmotions.includes(id)
      ? activeEmotions.filter(e => e !== id)
      : [...activeEmotions, id]
    onUpdate(withCharacterEmotionAuthorIntent(character, next, 'character_manage_modal'))
  }
  const handleGenerateSheet = async () => {
    if (!apiKey) { setGenError('API 키를 먼저 설정해주세요'); return }
    setGenerating(true); setGenError(null)
    try {
      const prompt = buildSheetPrompt(character, activeEmotions, styleId, customStyleDescription, customPalette, '', backgrounds)
      const refImages = styleId === 'custom' ? customImagePreviews : []
      console.log(`[캐릭터 시트: ${character.name}] 스타일: ${styleId} | 참조 이미지: ${refImages.length}개\n\n── 프롬프트 ──\n${prompt}\n──────────────────`)
      const wideUrl = await generateImage({ prompt, apiKey, referenceImages: refImages })
      const splits = activeEmotions.length === 1
        ? [wideUrl]
        : await splitImageHorizontally(wideUrl, activeEmotions.length)
      const splitMap = Object.fromEntries(activeEmotions.map((e, i) => [e, splits[i]]))
      onUpdate({ ...character, combinedSheet: { imageUrl: wideUrl, splits: splitMap } })
    } catch (e) {
      setGenError(e.message)
    } finally {
      setGenerating(false)
    }
  }
  // ── 배리언트 AI 이미지 생성 (IDENTITY ANCHOR + STATE OVERRIDE) ──
  const handleGenerateVariantImage = async (variant) => {
    if (!apiKey) { setVariantGenError('API 키를 먼저 설정해주세요'); return }
    if (!variant.description_en) { setVariantGenError(`"${variant.variant_name || '배리언트'}"에 영문 설명이 필요합니다`); return }
    setGeneratingVariantId(variant.variant_id)
    setVariantGenError(null)
    try {
      // 배리언트는 단일 neutral 포트레이트로 생성 (reference image 용도)
      const prompt = buildSheetPrompt(
        character, ['neutral'], styleId, customStyleDescription, customPalette,
        '', backgrounds, variant.description_en
      )
      const refImages = styleId === 'custom' ? customImagePreviews : []
      console.log(`[배리언트 시트: ${character.name} / ${variant.variant_name}] IDENTITY ANCHOR 모드\n\n── 프롬프트 ──\n${prompt}\n──────────────────`)
      const imageUrl = await generateImage({ prompt, apiKey, referenceImages: refImages })
      const updatedVariants = (character.variants || []).map(v =>
        v.variant_id === variant.variant_id ? { ...v, reference_image: imageUrl } : v
      )
      onUpdate({ ...character, variants: updatedVariants })
    } catch (e) {
      setVariantGenError(e.message)
    } finally {
      setGeneratingVariantId(null)
    }
  }

  const handleSlotUpload = (emotionId, url) => {
    const splits = { ...(character.combinedSheet?.splits ?? {}), [emotionId]: url }
    onUpdate({ ...character, combinedSheet: { ...character.combinedSheet, splits } })
  }

  const splits = character.combinedSheet?.splits ?? {}
  const hasAnySheet = Object.keys(splits).length > 0

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden">
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex-1 min-w-0">
            {editingName ? (
              <input autoFocus value={nameVal}
                onChange={e => setNameVal(e.target.value)}
                onBlur={handleNameSave}
                onKeyDown={e => { if (e.key === 'Enter') handleNameSave(); if (e.key === 'Escape') setEditingName(false) }}
                className="w-full bg-gray-800 border border-brand-500 rounded-lg px-2 py-1 text-base font-semibold text-white focus:outline-none"
              />
            ) : (
              <div className="flex items-center gap-2 group">
                <h3 className="text-base font-semibold text-white">{character.name}</h3>
                <button onClick={() => { setNameVal(character.name); setEditingName(true) }}
                  className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-600 hover:text-gray-400">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                </button>
              </div>
            )}
            {/* Biometric */}
            <div className="mt-1.5">
              <span className="text-[10px] text-gray-600 uppercase tracking-wide">Biometric</span>
              {editingBiometric ? (
                <textarea autoFocus value={bioVal}
                  onChange={e => setBioVal(e.target.value)}
                  onBlur={handleBiometricSave}
                  onKeyDown={e => { if (e.key === 'Escape') setEditingBiometric(false) }}
                  rows={2}
                  className="mt-0.5 w-full bg-gray-800 border border-brand-500 rounded-lg px-2 py-1.5 text-xs text-gray-300 focus:outline-none resize-none"
                />
              ) : (
                <div className="flex items-start gap-1.5 group">
                  <p className="text-xs text-gray-500 leading-relaxed line-clamp-2">{displayBiometric || '(없음)'}</p>
                  <button onClick={() => { setBioVal(getCharacterSheetEditBiometricInitialValue(character)); setEditingBiometric(true) }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-600 hover:text-gray-400 mt-0.5 flex-shrink-0">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                  </button>
                </div>
              )}
            </div>
            {/* Styling */}
            <div className="mt-1">
              <span className="text-[10px] text-gray-600 uppercase tracking-wide">Styling</span>
              {editingStyling ? (
                <textarea autoFocus value={stylingVal}
                  onChange={e => setStylingVal(e.target.value)}
                  onBlur={handleStylingSave}
                  onKeyDown={e => { if (e.key === 'Escape') setEditingStyling(false) }}
                  rows={2}
                  className="mt-0.5 w-full bg-gray-800 border border-brand-500 rounded-lg px-2 py-1.5 text-xs text-gray-300 focus:outline-none resize-none"
                />
              ) : (
                <div className="flex items-start gap-1.5 group">
                  <p className="text-xs text-gray-500 leading-relaxed line-clamp-2">{displayStyling || '(없음)'}</p>
                  <button onClick={() => { setStylingVal(getCharacterSheetEditStylingInitialValue(character)); setEditingStyling(true) }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-600 hover:text-gray-400 mt-0.5 flex-shrink-0">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                  </button>
                </div>
              )}
            </div>
          </div>
          <button onClick={onDelete}
            className="p-1.5 rounded-lg text-gray-700 hover:text-red-400 hover:bg-red-400/10 transition-colors flex-shrink-0">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 mb-4">
          {EMOTIONS.map(em => {
            const active = activeEmotions.includes(em.id)
            return (
              <button key={em.id} onClick={() => toggleEmotion(em.id)} disabled={em.id === 'neutral'}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border transition-all
                  ${active ? 'bg-brand-700/40 border-brand-500 text-brand-300' : 'bg-gray-800 border-gray-700 text-gray-600 hover:border-gray-600'}
                  ${em.id === 'neutral' ? 'cursor-default' : 'cursor-pointer'}`}>
                {em.emoji} {em.label}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-3">
          <button onClick={handleGenerateSheet} disabled={generating}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all
              ${generating
                ? 'bg-gray-800 text-gray-500 border border-gray-700 cursor-not-allowed'
                : apiKey
                  ? 'bg-brand-600 hover:bg-brand-500 text-white shadow-md shadow-brand-600/20'
                  : 'bg-gray-800 border border-gray-700 text-gray-500 cursor-not-allowed'}`}>
            {generating ? (
              <><svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>생성 중...</>
            ) : (
              <><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
              {hasAnySheet ? '전체 재생성' : `AI 시트 생성 (${activeEmotions.length}종)`}</>
            )}
          </button>
          {hasAnySheet && !generating && <span className="text-xs text-gray-600">{activeEmotions.length}종 생성됨</span>}
          {!apiKey && <span className="text-xs text-amber-500">API 키 필요</span>}
        </div>

        {genError && (
          <div className="mt-2 p-2.5 bg-red-900/20 border border-red-700/40 rounded-lg text-xs text-red-400">{genError}</div>
        )}
      </div>

      <div className="border-t border-gray-800 px-5 py-4 bg-gray-900/40">
        {generating ? (
          <div className="flex flex-col items-center justify-center py-8 gap-3">
            <div className="relative w-8 h-8">
              <div className="absolute inset-0 rounded-full border-4 border-gray-700" />
              <div className="absolute inset-0 rounded-full border-4 border-brand-500 border-t-transparent animate-spin" />
            </div>
            <p className="text-xs text-gray-500">캐릭터 시트 생성 중...</p>
          </div>
        ) : (
          <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(activeEmotions.length, 6)}, 1fr)` }}>
            {activeEmotions.map(emotionId => (
              <EmotionSlot key={emotionId} emotion={emotionId} imageUrl={splits[emotionId] ?? null} onUpload={handleSlotUpload} />
            ))}
          </div>
        )}
      </div>

      {/* ─── 상태 배리언트 섹션 ───────────────────────────────────────────────── */}
      {(character.variants || []).length > 0 && (
        <div className="border-t border-gray-800">
          <button
            onClick={() => setVariantsExpanded(e => !e)}
            className="w-full px-5 py-3 flex items-center justify-between text-xs text-gray-500 hover:text-gray-300 hover:bg-gray-800/40 transition-colors"
          >
            <span className="flex items-center gap-2">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
              상태 배리언트 ({character.variants.length}개) — AI 이미지 생성 가능
            </span>
            <svg className={`w-3.5 h-3.5 transition-transform ${variantsExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {variantsExpanded && (
            <div className="px-5 pb-5 space-y-3">
              <p className="text-xs text-gray-600">
                배리언트 AI 생성 시 Base 이목구비(안면·인종·모발색)를 유지하면서 의상·상태만 교체합니다.
              </p>
              {variantGenError && (
                <div className="p-2.5 bg-red-900/20 border border-red-700/40 rounded-lg text-xs text-red-400">{variantGenError}</div>
              )}
              {character.variants.map(variant => (
                <div key={variant.variant_id} className="bg-gray-800 border border-gray-700 rounded-xl p-3 flex items-center gap-3">
                  {/* 미리보기 or 플레이스홀더 */}
                  <div className="w-16 h-16 rounded-lg overflow-hidden bg-gray-900 border border-gray-700 flex-shrink-0">
                    {variant.reference_image ? (
                      <img src={variant.reference_image} alt={variant.variant_name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-700 text-lg">?</div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-gray-300 truncate">{variant.variant_name || '(이름 없음)'}</p>
                    <p className="text-xs text-gray-600 line-clamp-2 mt-0.5">{variant.description_en || '(설명 없음)'}</p>
                  </div>
                  <button
                    onClick={() => handleGenerateVariantImage(variant)}
                    disabled={!!generatingVariantId || !variant.description_en}
                    className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors
                      ${generatingVariantId === variant.variant_id
                        ? 'bg-gray-700 text-gray-500 cursor-not-allowed'
                        : variant.description_en && !generatingVariantId
                          ? 'bg-brand-700 hover:bg-brand-600 text-white'
                          : 'bg-gray-700 text-gray-600 cursor-not-allowed'}`}
                  >
                    {generatingVariantId === variant.variant_id ? (
                      <><svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>생성 중</>
                    ) : (
                      <><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>{variant.reference_image ? '재생성' : 'AI 생성'}</>
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── 인물 추가 폼 ─────────────────────────────────────────────────────────────
function AddCharacterForm({ onAdd, onCancel, script, apiKey }) {
  const [name, setName]               = useState('')
  const [bioDesc,     setBioDesc]     = useState('')
  const [stylingDesc, setStylingDesc] = useState('')
  const [genStatus, setGenStatus]     = useState('idle')
  const [selectedEmotions, setSelectedEmotions] = useState(['neutral'])

  const toggleEmotion = (id) => {
    if (id === 'neutral') return
    setSelectedEmotions(prev => prev.includes(id) ? prev.filter(e => e !== id) : [...prev, id])
  }

  const handleGenerateDesc = async () => {
    const trimName = name.trim()
    if (!trimName) return
    if (!apiKey) {
      setBioDesc(`A character named ${trimName}, with a distinctive appearance and presence.`)
      setStylingDesc('')
      setGenStatus('done')
      return
    }
    if (!script.includes(trimName)) {
      setGenStatus('not_found')
      setBioDesc('')
      setStylingDesc('')
      return
    }
    const idx = script.indexOf(trimName)
    const context = script.slice(Math.max(0, idx - 300), idx + 300)
    setGenStatus('loading')
    try {
      const result = await generateStructuredText({ prompt: buildDescriptionPrompt(trimName, context), apiKey, schema: CHARACTER_DESCRIPTION_SCHEMA, maxOutputTokens: 2048 })
      setBioDesc(result.biometric_description_en?.trim() || '')
      setStylingDesc(result.base_styling_core_en?.trim() || result.styling_description_en?.trim() || '')
      setGenStatus('done')
    } catch (e) {
      setBioDesc(`A character named ${trimName} in the story.`)
      setStylingDesc('')
      setGenStatus('done')
    }
  }

  const handleAdd = () => {
    if (!name.trim()) return
    onAdd(withCharacterEmotionAuthorIntent({
      id: `char_${Date.now()}`,
      name: name.trim(),
      biometric_description_en: bioDesc     || `A character named ${name.trim()} in the story.`,
      base_styling_core_en:     stylingDesc || '',
      styling_description_en:   stylingDesc || '',
      combinedSheet: null,
      variants: [],
      variantSuggestions: [],
    }, selectedEmotions, 'character_manage_manual_add'))
  }

  return (
    <div className="bg-gray-900 border border-brand-500/40 rounded-2xl p-5">
      <h4 className="text-sm font-semibold text-white mb-4">새 인물 추가</h4>
      <div className="flex flex-col gap-4">
        <div>
          <label className="text-xs text-gray-500 mb-1.5 block">이름 *</label>
          <div className="flex gap-2">
            <input autoFocus value={name}
              onChange={e => { setName(e.target.value); setGenStatus('idle') }}
              onKeyDown={e => { if (e.key === 'Enter') handleGenerateDesc() }}
              placeholder="예: 예수님, 베드로"
              className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-brand-500"
            />
            <button onClick={handleGenerateDesc} disabled={!name.trim() || genStatus === 'loading'}
              className={`flex-shrink-0 px-3 py-2 rounded-xl text-xs font-medium transition-colors
                ${name.trim() && genStatus !== 'loading'
                  ? 'bg-brand-700 hover:bg-brand-600 text-white'
                  : 'bg-gray-800 text-gray-600 border border-gray-700 cursor-not-allowed'}`}>
              {genStatus === 'loading' ? (
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
              ) : 'AI 설명 생성'}
            </button>
          </div>
          {genStatus === 'not_found' && (
            <p className="mt-1.5 text-xs text-amber-400">대본에서 찾을 수 없습니다. 설명을 직접 입력해주세요.</p>
          )}
        </div>

        <div>
          <label className="text-xs text-gray-500 mb-1.5 block">
            영문 설명 {genStatus === 'done' && <span className="text-brand-400">· AI 생성 완료</span>}
          </label>
          <textarea value={stylingDesc} onChange={e => setStylingDesc(e.target.value)}
            placeholder="Neutral, persistent default styling only"
            rows={3}
            className="w-full bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-brand-500 resize-none"
          />
        </div>

        <div>
          <label className="text-xs text-gray-500 mb-2 block">감정 시트</label>
          <div className="flex flex-wrap gap-1.5">
            {EMOTIONS.map(em => {
              const active = selectedEmotions.includes(em.id)
              return (
                <button key={em.id} onClick={() => toggleEmotion(em.id)} disabled={em.id === 'neutral'}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border transition-all
                    ${active ? 'bg-brand-700/40 border-brand-500 text-brand-300' : 'bg-gray-800 border-gray-700 text-gray-600 hover:border-gray-600'}
                    ${em.id === 'neutral' ? 'cursor-default' : 'cursor-pointer'}`}>
                  {em.emoji} {em.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex gap-2 justify-end">
          <button onClick={onCancel} className="text-sm px-4 py-2 rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-300">취소</button>
          <button onClick={handleAdd} disabled={!name.trim()}
            className={`text-sm px-5 py-2 rounded-xl font-medium transition-colors
              ${name.trim() ? 'bg-brand-600 hover:bg-brand-500 text-white' : 'bg-gray-800 text-gray-600 cursor-not-allowed border border-gray-700'}`}>
            추가
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── 메인 모달 ────────────────────────────────────────────────────────────────
export default function CharacterManageModal({ data, onChange, apiKey, onClose }) {
  const [showAddChar, setShowAddChar] = useState(false)

  const characters = data.characters || []

  const updateChar = (id, u) => onChange(prev => ({
    ...prev,
    characters: prev.characters.map(c => c.id === id ? u : c),
  }))
  const deleteChar = (id) => onChange(prev => ({
    ...prev,
    characters: prev.characters.filter(c => c.id !== id),
  }))
  const addChar = (c) => {
    onChange(prev => ({ ...prev, characters: [...prev.characters, c] }))
    setShowAddChar(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-gray-950 border border-gray-700 rounded-2xl w-full max-w-3xl mx-4 shadow-2xl flex flex-col"
        style={{ maxHeight: '90vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800 flex-shrink-0">
          <div>
            <h2 className="text-base font-semibold text-white">인물 관리</h2>
            <p className="text-xs text-gray-500 mt-0.5">인물 추가·수정·시트 생성 후 닫으면 장면 카드에 즉시 반영됩니다</p>
          </div>
          <button onClick={onClose}
            className="p-2 rounded-xl text-gray-500 hover:text-gray-200 hover:bg-gray-800 transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 본문 (스크롤) */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {characters.map(char => (
            <CharacterCard
              key={char.id}
              character={char}
              onUpdate={u => updateChar(char.id, u)}
              onDelete={() => deleteChar(char.id)}
              apiKey={apiKey}
              styleId={data.style}
              customImagePreviews={data.customImagePreviews || []}
              customStyleDescription={data.customStyleDescription || ''}
              customPalette={data.customPalette || []}
              backgrounds={data.backgrounds || []}
            />
          ))}

          {showAddChar ? (
            <AddCharacterForm
              script={data.script || ''}
              apiKey={apiKey}
              onAdd={addChar}
              onCancel={() => setShowAddChar(false)}
            />
          ) : (
            <button
              onClick={() => setShowAddChar(true)}
              className="w-full py-3.5 border-2 border-dashed border-gray-700 rounded-2xl text-sm text-gray-500 hover:border-gray-600 hover:text-gray-400 transition-colors"
            >
              + 인물 추가
            </button>
          )}

          {characters.length === 0 && !showAddChar && (
            <p className="text-center text-xs text-gray-600 py-4">
              등록된 인물이 없습니다. 위 버튼으로 추가하세요.
            </p>
          )}
        </div>

        {/* 하단 */}
        <div className="px-6 py-4 border-t border-gray-800 flex-shrink-0 flex justify-end">
          <button onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-medium transition-colors">
            완료
          </button>
        </div>
      </div>
    </div>
  )
}
