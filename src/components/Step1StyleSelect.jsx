import { useRef } from 'react'
import stylesData from '../data/styles.json'
import ratiosData from '../data/ratios.json'
import { WebtoonThumbnail, AnimeThumbnail, ClaymationThumbnail, CustomThumbnail } from './StyleThumbnail'
import { extractPaletteFromDataUrl, fileToDataUrl } from '../utils/imageUtils'

const THUMBNAILS = {
  webtoon: <WebtoonThumbnail />,
  anime: <AnimeThumbnail />,
  claymation: <ClaymationThumbnail />,
}

function RatioPreview({ w, h }) {
  const maxSize = 36
  const scale = maxSize / Math.max(w, h)
  const width = Math.round(w * scale)
  const height = Math.round(h * scale)

  return (
    <div className="flex items-center justify-center w-10 h-10">
      <div className="border-2 border-current rounded-sm" style={{ width, height }} />
    </div>
  )
}

export default function Step1StyleSelect({ data, onChange, onNext }) {
  const fileInputRef = useRef(null)

  const selectedStyle = data.style || null
  const selectedRatio = data.ratio || '16:9'
  const customImagePreviews = data.customImagePreviews || []
  const customStyleDescription = data.customStyleDescription || ''
  const customPalette = data.customPalette || []

  const handleStyleSelect = (styleId) => {
    onChange({ ...data, style: styleId })
  }

  const handleRatioSelect = (ratioId) => {
    onChange({ ...data, ratio: ratioId })
  }

  const handleCustomImagesUpload = async (e) => {
    const files = Array.from(e.target.files)
    if (!files.length) return
    const newPreviews = await Promise.all(files.map((f) => fileToDataUrl(f)))
    const merged = [...customImagePreviews, ...newPreviews]
    const paletteSource = merged[0] || null
    const customPalette = paletteSource ? await extractPaletteFromDataUrl(paletteSource, 6).catch(() => []) : []
    onChange({ ...data, style: 'custom', customImagePreviews: merged, customPalette })
    e.target.value = ''
  }

  const removeCustomImage = async (idx) => {
    const updated = customImagePreviews.filter((_, i) => i !== idx)
    const paletteSource = updated[0] || null
    const customPalette = paletteSource ? await extractPaletteFromDataUrl(paletteSource, 6).catch(() => []) : []
    onChange({ ...data, customImagePreviews: updated, customPalette })
  }

  const canProceed = selectedStyle !== null && selectedRatio !== null

  return (
    <div className="max-w-3xl mx-auto px-4 pb-12">
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-bold text-white mb-1">아트 스타일 선택</h1>
        <p className="text-gray-400 text-sm">프로젝트 전체에 적용될 시각적 스타일을 선택하세요.</p>
      </div>

      <section className="mb-10">
        <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-widest mb-4">스타일</h2>
        <div className="grid grid-cols-2 gap-4">
          {stylesData.map((style) => {
            const isSelected = selectedStyle === style.id
            const thumbnail = style.isCustom
              ? <CustomThumbnail preview={customImagePreviews[0] || null} count={customImagePreviews.length} />
              : THUMBNAILS[style.id]

            return (
              <button
                key={style.id}
                onClick={() => {
                  handleStyleSelect(style.id)
                  if (style.isCustom && customImagePreviews.length === 0) {
                    fileInputRef.current?.click()
                  }
                }}
                className={`relative rounded-2xl text-left transition-all duration-200 group border-2 overflow-hidden flex flex-col ${
                  isSelected ? 'border-brand-500 shadow-lg shadow-brand-500/25' : 'border-gray-700 hover:border-gray-500'
                }`}
              >
                <div className="relative w-full overflow-hidden bg-gray-900" style={{ aspectRatio: '16/9' }}>
                  {thumbnail}

                  {isSelected && <div className="absolute inset-0 bg-brand-500/10 pointer-events-none" />}

                  {isSelected && (
                    <div className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-brand-600 flex items-center justify-center shadow-lg">
                      <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                  )}

                  {style.isCustom && customImagePreviews.length > 0 && isSelected && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        fileInputRef.current?.click()
                      }}
                      className="absolute bottom-2 right-2 text-xs px-2.5 py-1 rounded-lg bg-black/60 border border-white/20 text-white hover:bg-black/80 transition-colors backdrop-blur-sm"
                    >
                      + 추가
                    </button>
                  )}

                  <div
                    className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${style.gradient} ${
                      isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-60'
                    } transition-opacity duration-200`}
                  />
                </div>

                <div className={`px-4 py-3 flex-1 transition-colors duration-200 ${isSelected ? 'bg-gray-800' : 'bg-gray-900 group-hover:bg-gray-800/70'}`}>
                  <div className="font-semibold text-sm text-white mb-0.5">{style.name}</div>
                  <div className="text-xs text-gray-500 leading-relaxed whitespace-pre-line">{style.description}</div>

                  {style.isCustom && customImagePreviews.length === 0 && (
                    <div className="mt-2 text-xs text-emerald-500 flex items-center gap-1">
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                      </svg>
                      클릭하여 일러스트/애니 참조 이미지 업로드
                    </div>
                  )}

                  {style.isCustom && customImagePreviews.length > 0 && (
                    <div className="mt-2 text-xs text-emerald-500 flex items-center gap-1">
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      일러스트 참조 이미지 {customImagePreviews.length}장 업로드됨
                    </div>
                  )}
                </div>
              </button>
            )
          })}
        </div>

        <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleCustomImagesUpload} />

        {selectedStyle === 'custom' && customImagePreviews.length > 0 && (
          <div className="mt-4 p-4 bg-gray-800 rounded-xl border border-gray-700">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-gray-400">
                일러스트 참조 이미지 <span className="text-emerald-400">{customImagePreviews.length}장</span>
                <span className="text-gray-600 ml-1.5">일러/애니 화풍 재현용</span>
              </span>
              <button onClick={() => fileInputRef.current?.click()} className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-gray-700 hover:bg-gray-600 text-gray-300 transition-colors">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                추가
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {customImagePreviews.map((src, idx) => (
                <div key={idx} className="relative group w-20 h-20 rounded-lg overflow-hidden border border-gray-700 flex-shrink-0">
                  <img src={src} alt={`참조 ${idx + 1}`} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <button onClick={() => removeCustomImage(idx)} className="w-6 h-6 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center text-white transition-colors">
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                  {idx === 0 && <div className="absolute top-1 left-1 text-xs bg-black/60 text-white px-1 rounded text-[9px] leading-tight">대표</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        {selectedStyle === 'custom' && customImagePreviews.length > 0 && (
          <div className="mt-3 p-4 bg-gray-800 rounded-xl border border-gray-700">
            <label className="block text-xs font-medium text-gray-400 mb-2">
              스타일 보충 설명 <span className="text-gray-600">(선택 · 일러/애니 스타일용)</span>
            </label>
            <textarea
              value={customStyleDescription}
              onChange={(e) => onChange({ ...data, customStyleDescription: e.target.value })}
              placeholder="수채화 느낌, 두꺼운 선, 셀 셰이딩, 파스텔 톤 등 일러스트 스타일 특성을 보완하세요..."
              className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-300 placeholder-gray-600 resize-none focus:outline-none focus:border-brand-500 transition-colors"
              rows={2}
            />
          </div>
        )}

        {selectedStyle === 'custom' && customPalette.length > 0 && (
          <div className="mt-3 p-4 bg-gray-800 rounded-xl border border-gray-700">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <div className="text-xs font-medium text-gray-400">자동 추출 팔레트</div>
                <div className="text-[11px] text-gray-600 mt-1">대표 custom 이미지 기준 6색 · Step5 내부 메타에만 짧게 반영</div>
              </div>
              <span className="text-[11px] text-gray-600">6 colors</span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {customPalette.map((color) => (
                <div key={color} className="rounded-xl border border-gray-700 overflow-hidden bg-gray-900">
                  <div className="h-10" style={{ backgroundColor: color }} />
                  <div className="px-2 py-1.5 text-[10px] text-center text-gray-400 font-mono uppercase">{color}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="mb-10">
        <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1">이미지 비율</h2>
        <p className="text-xs text-gray-600 mb-4">프로젝트 기본 비율 · 스튜디오에서 장면별 오버라이드 가능</p>
        <div className="grid grid-cols-3 gap-3">
          {ratiosData.map((ratio) => {
            const isSelected = selectedRatio === ratio.id
            return (
              <button
                key={ratio.id}
                onClick={() => handleRatioSelect(ratio.id)}
                className={`rounded-xl p-3 flex flex-col items-center gap-2 transition-all duration-200 border-2 ${
                  isSelected
                    ? 'border-brand-500 bg-gray-800 shadow-md shadow-brand-500/20'
                    : 'border-gray-700 bg-gray-800/50 hover:border-gray-600 hover:bg-gray-800'
                }`}
              >
                <div className={isSelected ? 'text-brand-400' : 'text-gray-500'}>
                  <RatioPreview w={ratio.w} h={ratio.h} />
                </div>
                <div className="text-center">
                  <div className={`text-sm font-bold ${isSelected ? 'text-brand-400' : 'text-gray-300'}`}>{ratio.label}</div>
                  <div className="text-xs text-gray-500">{ratio.sublabel}</div>
                  <div className="text-xs text-gray-600 mt-0.5 leading-tight">{ratio.usage}</div>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      <div className="flex justify-end">
        <button
          onClick={onNext}
          disabled={!canProceed}
          className={`px-8 py-3 rounded-xl font-semibold text-sm transition-all duration-200 ${
            canProceed
              ? 'bg-brand-600 hover:bg-brand-500 text-white shadow-lg shadow-brand-600/30 hover:shadow-brand-500/40 hover:-translate-y-0.5'
              : 'bg-gray-800 text-gray-600 cursor-not-allowed border border-gray-700'
          }`}
        >
          다음 단계 →
        </button>
      </div>
    </div>
  )
}
