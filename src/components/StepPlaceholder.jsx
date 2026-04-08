export default function StepPlaceholder({ stepNumber, stepName }) {
  return (
    <div className="max-w-3xl mx-auto px-4 pb-12 flex flex-col items-center justify-center min-h-64">
      <div className="w-16 h-16 rounded-2xl bg-gray-800 border border-gray-700 flex items-center justify-center mb-4 text-2xl font-bold text-gray-600">
        {stepNumber}
      </div>
      <h2 className="text-lg font-semibold text-gray-400 mb-2">{stepName}</h2>
      <p className="text-sm text-gray-600 text-center">
        이 단계는 곧 구현될 예정입니다.
      </p>
    </div>
  )
}
