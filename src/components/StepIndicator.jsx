const STEPS = [
  { number: 1, label: '스타일 선택' },
  { number: 2, label: '대본 입력' },
  { number: 3, label: '인물·장소 분석' },
  { number: 4, label: '대본 편집' },
  { number: 5, label: '스튜디오' },
]

export default function StepIndicator({ currentStep }) {
  return (
    <div className="w-full px-4 py-6">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between relative">
          {/* Connector line */}
          <div className="absolute top-5 left-0 right-0 h-px bg-gray-700 z-0" />

          {STEPS.map((step, idx) => {
            const isCompleted = currentStep > step.number
            const isCurrent = currentStep === step.number
            const isPending = currentStep < step.number

            return (
              <div key={step.number} className="flex flex-col items-center z-10 flex-1">
                {/* Circle */}
                <div
                  className={`
                    w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold
                    border-2 transition-all duration-300
                    ${isCompleted
                      ? 'bg-brand-600 border-brand-600 text-white'
                      : isCurrent
                        ? 'bg-gray-900 border-brand-500 text-brand-400 shadow-lg shadow-brand-500/30'
                        : 'bg-gray-900 border-gray-700 text-gray-500'
                    }
                  `}
                >
                  {isCompleted ? (
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    step.number
                  )}
                </div>

                {/* Label */}
                <span
                  className={`
                    mt-2 text-xs font-medium text-center leading-tight
                    ${isCurrent ? 'text-brand-400' : isCompleted ? 'text-gray-400' : 'text-gray-600'}
                  `}
                >
                  {step.label}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
