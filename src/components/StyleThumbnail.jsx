// 각 스타일의 CSS/SVG 기반 플레이스홀더 썸네일

export function WebtoonThumbnail() {
  return (
    <svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      {/* 배경 */}
      <rect width="320" height="180" fill="#1a1a2e"/>

      {/* 스크린톤 도트 패턴 */}
      <pattern id="wt-dots" x="0" y="0" width="8" height="8" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r="1" fill="#7c3aed" opacity="0.3"/>
      </pattern>
      <rect width="320" height="180" fill="url(#wt-dots)"/>

      {/* 속도선 */}
      {[...Array(16)].map((_, i) => (
        <line key={i}
          x1="160" y1="90"
          x2={160 + Math.cos((i / 16) * Math.PI * 2) * 220}
          y2={90 + Math.sin((i / 16) * Math.PI * 2) * 140}
          stroke="#4c1d95" strokeWidth="1" opacity="0.5"
        />
      ))}

      {/* 패널 구분선 */}
      <line x1="160" y1="0" x2="160" y2="180" stroke="#0f0f1a" strokeWidth="4"/>
      <line x1="0" y1="110" x2="160" y2="110" stroke="#0f0f1a" strokeWidth="4"/>

      {/* 왼쪽 위 패널 - 인물 실루엣 */}
      <ellipse cx="80" cy="48" rx="16" ry="18" fill="#7c3aed" opacity="0.9"/>
      <rect x="56" y="64" width="48" height="40" rx="6" fill="#7c3aed" opacity="0.9"/>
      {/* 얼굴 라인 */}
      <ellipse cx="80" cy="48" rx="15" ry="17" fill="none" stroke="#e0e0ff" strokeWidth="1.5"/>
      <line x1="74" y1="45" x2="78" y2="45" stroke="#e0e0ff" strokeWidth="1.5" strokeLinecap="round"/>
      <line x1="82" y1="45" x2="86" y2="45" stroke="#e0e0ff" strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M75 53 Q80 57 85 53" fill="none" stroke="#e0e0ff" strokeWidth="1.5" strokeLinecap="round"/>

      {/* 왼쪽 아래 패널 - 말풍선 */}
      <rect x="12" y="118" width="120" height="34" rx="8" fill="white" opacity="0.95"/>
      <polygon points="32,152 44,152 38,162" fill="white" opacity="0.95"/>
      <rect x="20" y="126" width="80" height="5" rx="2.5" fill="#1a1a2e" opacity="0.7"/>
      <rect x="20" y="135" width="60" height="5" rx="2.5" fill="#1a1a2e" opacity="0.5"/>

      {/* 오른쪽 패널 - 액션 장면 */}
      <circle cx="240" cy="90" r="50" fill="#5b21b6" opacity="0.3"/>
      <circle cx="240" cy="90" r="35" fill="none" stroke="#a78bfa" strokeWidth="1.5" strokeDasharray="4 3"/>
      {/* 인물 2 */}
      <ellipse cx="240" cy="72" rx="13" ry="15" fill="#8b5cf6"/>
      <rect x="222" y="86" width="36" height="32" rx="5" fill="#8b5cf6"/>
      <ellipse cx="240" cy="72" rx="12" ry="14" fill="none" stroke="#e0e0ff" strokeWidth="1.5"/>
      {/* 효과선 */}
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => {
        const rad = (deg * Math.PI) / 180
        return <line key={i}
          x1={240 + Math.cos(rad) * 40} y1={90 + Math.sin(rad) * 40}
          x2={240 + Math.cos(rad) * 55} y2={90 + Math.sin(rad) * 55}
          stroke="#c4b5fd" strokeWidth="2" strokeLinecap="round"
        />
      })}

      {/* 하이라이트 텍스트 */}
      <rect x="190" y="158" width="100" height="16" rx="4" fill="#7c3aed" opacity="0.8"/>
      <rect x="198" y="163" width="60" height="5" rx="2.5" fill="white" opacity="0.9"/>

      {/* 테두리 */}
      <rect width="320" height="180" fill="none" stroke="#4c1d95" strokeWidth="2"/>
    </svg>
  )
}

export function AnimeThumbnail() {
  return (
    <svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      {/* 하늘 그라디언트 */}
      <defs>
        <linearGradient id="an-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fbbf24"/>
          <stop offset="40%" stopColor="#f97316" stopOpacity="0.8"/>
          <stop offset="100%" stopColor="#7dd3fc"/>
        </linearGradient>
        <linearGradient id="an-ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4ade80"/>
          <stop offset="100%" stopColor="#16a34a"/>
        </linearGradient>
        <radialGradient id="an-sun" cx="50%" cy="50%">
          <stop offset="0%" stopColor="#fef08a"/>
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0"/>
        </radialGradient>
      </defs>

      <rect width="320" height="180" fill="url(#an-sky)"/>

      {/* 태양 */}
      <circle cx="80" cy="50" r="30" fill="url(#an-sun)" opacity="0.8"/>
      <circle cx="80" cy="50" r="18" fill="#fef08a"/>

      {/* 구름 (지브리풍) */}
      <g opacity="0.95">
        <ellipse cx="220" cy="35" rx="42" ry="22" fill="white"/>
        <ellipse cx="245" cy="28" rx="28" ry="18" fill="white"/>
        <ellipse cx="200" cy="30" rx="22" ry="14" fill="white"/>
      </g>
      <g opacity="0.85">
        <ellipse cx="50" cy="65" rx="30" ry="16" fill="white"/>
        <ellipse cx="68" cy="58" rx="20" ry="13" fill="white"/>
      </g>

      {/* 언덕 */}
      <ellipse cx="260" cy="185" rx="140" ry="70" fill="#4ade80"/>
      <ellipse cx="60" cy="190" rx="120" ry="60" fill="#22c55e"/>
      <rect x="0" y="140" width="320" height="40" fill="url(#an-ground)"/>

      {/* 나무들 */}
      <g>
        <rect x="258" y="118" width="6" height="24" rx="2" fill="#7f4f24"/>
        <ellipse cx="261" cy="112" rx="16" ry="18" fill="#15803d"/>
        <ellipse cx="261" cy="108" rx="12" ry="14" fill="#16a34a"/>
      </g>
      <g>
        <rect x="278" y="124" width="5" height="18" rx="2" fill="#7f4f24"/>
        <ellipse cx="280" cy="118" rx="13" ry="16" fill="#15803d"/>
      </g>

      {/* 인물 실루엣 (지브리풍) */}
      <g>
        {/* 몸 */}
        <ellipse cx="150" cy="115" rx="12" ry="11" fill="#1e3a5f"/>
        <rect x="138" y="124" width="24" height="20" rx="4" fill="#1e3a5f"/>
        {/* 머리 */}
        <ellipse cx="150" cy="100" rx="13" ry="15" fill="#fde68a"/>
        {/* 머리카락 */}
        <ellipse cx="150" cy="92" rx="14" ry="10" fill="#92400e"/>
        <ellipse cx="137" cy="100" rx="5" ry="8" fill="#92400e"/>
        {/* 눈 */}
        <ellipse cx="145" cy="100" rx="3" ry="4" fill="#1e3a5f"/>
        <ellipse cx="156" cy="100" rx="3" ry="4" fill="#1e3a5f"/>
        <circle cx="146" cy="99" r="1" fill="white"/>
        <circle cx="157" cy="99" r="1" fill="white"/>
        {/* 팔 */}
        <rect x="126" y="122" width="12" height="6" rx="3" fill="#1e3a5f" transform="rotate(-20 132 125)"/>
        <rect x="160" y="122" width="12" height="6" rx="3" fill="#1e3a5f" transform="rotate(20 166 125)"/>
        {/* 다리 */}
        <rect x="141" y="143" width="8" height="16" rx="4" fill="#1e3a5f"/>
        <rect x="153" y="143" width="8" height="16" rx="4" fill="#1e3a5f"/>
      </g>

      {/* 반짝임 효과 */}
      {[[100, 40], [200, 55], [280, 30], [30, 90]].map(([x, y], i) => (
        <g key={i}>
          <line x1={x-5} y1={y} x2={x+5} y2={y} stroke="white" strokeWidth="1.5" opacity="0.8"/>
          <line x1={x} y1={y-5} x2={x} y2={y+5} stroke="white" strokeWidth="1.5" opacity="0.8"/>
        </g>
      ))}
    </svg>
  )
}

export function ClaymationThumbnail() {
  return (
    <svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <defs>
        <linearGradient id="cl-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef3c7"/>
          <stop offset="100%" stopColor="#fde68a"/>
        </linearGradient>
        <linearGradient id="cl-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d97706"/>
          <stop offset="100%" stopColor="#b45309"/>
        </linearGradient>
        {/* 지점토 질감 노이즈 */}
        <filter id="cl-texture">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="4" result="noise"/>
          <feColorMatrix type="saturate" values="0" in="noise" result="grayNoise"/>
          <feBlend in="SourceGraphic" in2="grayNoise" mode="multiply" result="blend"/>
          <feComposite in="blend" in2="SourceGraphic" operator="in"/>
        </filter>
      </defs>

      {/* 배경 */}
      <rect width="320" height="180" fill="url(#cl-bg)"/>

      {/* 배경 패턴 (질감 느낌) */}
      <rect width="320" height="180" fill="#f59e0b" opacity="0.1"/>

      {/* 바닥 */}
      <ellipse cx="160" cy="175" rx="200" ry="30" fill="url(#cl-floor)"/>
      <rect x="0" y="155" width="320" height="25" fill="#b45309"/>

      {/* 배경 언덕 */}
      <ellipse cx="60" cy="160" rx="90" ry="50" fill="#a16207" opacity="0.5"/>
      <ellipse cx="270" cy="165" rx="80" ry="45" fill="#92400e" opacity="0.5"/>

      {/* 지점토 집 */}
      <rect x="210" y="110" width="70" height="50" rx="8" fill="#dc2626" opacity="0.9"/>
      <polygon points="195,112 280,112 237,80" fill="#b91c1c"/>
      <rect x="228" y="130" width="18" height="30" rx="4" fill="#7f1d1d"/>
      <rect x="215" y="118" width="15" height="14" rx="3" fill="#fef9c3"/>

      {/* 나무 (둥글둥글 지점토) */}
      <rect x="48" y="130" width="10" height="30" rx="4" fill="#7f4f24"/>
      <ellipse cx="53" cy="122" rx="22" ry="20" fill="#15803d"/>
      <ellipse cx="53" cy="116" rx="17" ry="16" fill="#16a34a"/>
      <ellipse cx="53" cy="112" rx="12" ry="12" fill="#22c55e"/>

      {/* 메인 캐릭터 (지점토 인형) */}
      <g>
        {/* 몸통 */}
        <ellipse cx="155" cy="130" rx="28" ry="32" fill="#f97316"/>
        {/* 배 */}
        <ellipse cx="155" cy="133" rx="20" ry="22" fill="#fb923c" opacity="0.6"/>
        {/* 머리 */}
        <ellipse cx="155" cy="96" rx="26" ry="28" fill="#fed7aa"/>
        <ellipse cx="155" cy="90" rx="24" ry="18" fill="#fdba74"/>
        {/* 귀 */}
        <ellipse cx="130" cy="96" rx="8" ry="10" fill="#fed7aa"/>
        <ellipse cx="180" cy="96" rx="8" ry="10" fill="#fed7aa"/>
        {/* 눈 (큰 지점토 눈) */}
        <ellipse cx="145" cy="95" rx="8" ry="9" fill="white"/>
        <ellipse cx="165" cy="95" rx="8" ry="9" fill="white"/>
        <circle cx="147" cy="96" r="5" fill="#1c1917"/>
        <circle cx="167" cy="96" r="5" fill="#1c1917"/>
        <circle cx="149" cy="94" r="2" fill="white"/>
        <circle cx="169" cy="94" r="2" fill="white"/>
        {/* 코 */}
        <ellipse cx="155" cy="105" rx="5" ry="4" fill="#fb923c"/>
        {/* 입 */}
        <path d="M145 112 Q155 120 165 112" fill="none" stroke="#c2410c" strokeWidth="2.5" strokeLinecap="round"/>
        {/* 볼터치 */}
        <ellipse cx="136" cy="107" rx="8" ry="5" fill="#fca5a5" opacity="0.6"/>
        <ellipse cx="174" cy="107" rx="8" ry="5" fill="#fca5a5" opacity="0.6"/>
        {/* 팔 */}
        <ellipse cx="122" cy="128" rx="10" ry="16" fill="#f97316" transform="rotate(-20 122 128)"/>
        <ellipse cx="188" cy="128" rx="10" ry="16" fill="#f97316" transform="rotate(20 188 128)"/>
        {/* 손 */}
        <circle cx="114" cy="142" r="10" fill="#fed7aa"/>
        <circle cx="196" cy="142" r="10" fill="#fed7aa"/>
        {/* 다리 */}
        <ellipse cx="142" cy="162" rx="14" ry="12" fill="#ea580c"/>
        <ellipse cx="168" cy="162" rx="14" ry="12" fill="#ea580c"/>
        {/* 발 */}
        <ellipse cx="140" cy="172" rx="18" ry="9" fill="#c2410c"/>
        <ellipse cx="170" cy="172" rx="18" ry="9" fill="#c2410c"/>
      </g>

      {/* 반짝임 하이라이트 */}
      <ellipse cx="148" cy="90" rx="6" ry="4" fill="white" opacity="0.4" transform="rotate(-30 148 90)"/>
      <ellipse cx="122" cy="128" rx="3" ry="2" fill="white" opacity="0.4" transform="rotate(-20 122 128)"/>
    </svg>
  )
}

export function CustomThumbnail({ preview, count = 0 }) {
  if (preview) {
    return (
      <div className="relative w-full h-full">
        <img src={preview} alt="커스텀 스타일 참조" className="w-full h-full object-cover"/>
        {count > 1 && (
          <div className="absolute bottom-2 right-2 bg-black/70 text-white text-xs font-bold px-2 py-0.5 rounded-full backdrop-blur-sm">
            +{count - 1}
          </div>
        )}
      </div>
    )
  }
  return (
    <svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <defs>
        <linearGradient id="cu-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#064e3b"/>
          <stop offset="100%" stopColor="#0f172a"/>
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill="url(#cu-bg)"/>

      {/* 점선 테두리 */}
      <rect x="12" y="12" width="296" height="156" rx="12"
        fill="none" stroke="#10b981" strokeWidth="2" strokeDasharray="8 5"/>

      {/* 중앙 업로드 아이콘 */}
      <g transform="translate(160, 75)">
        {/* 화살표 */}
        <path d="M0 10 L0 -18 M-16 -4 L0 -22 L16 -4"
          fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
        {/* 바닥 바 */}
        <line x1="-22" y1="14" x2="22" y2="14" stroke="#10b981" strokeWidth="3" strokeLinecap="round"/>
      </g>

      {/* 텍스트 */}
      <text x="160" y="112" textAnchor="middle" fill="#10b981" fontSize="13" fontWeight="600" fontFamily="sans-serif">
        참조 이미지 업로드
      </text>
      <text x="160" y="130" textAnchor="middle" fill="#6ee7b7" fontSize="10" fontFamily="sans-serif">
        화풍을 분석하여 완벽하게 모방합니다
      </text>

      {/* 코너 장식 */}
      {[[24,24],[296,24],[24,156],[296,156]].map(([x,y], i) => (
        <circle key={i} cx={x} cy={y} r="4" fill="#10b981" opacity="0.5"/>
      ))}

      {/* 파일 형식 힌트 */}
      {['PNG', 'JPG', 'WEBP'].map((fmt, i) => (
        <rect key={fmt} x={104 + i * 42} y="145" width="36" height="16" rx="4"
          fill="#064e3b" stroke="#10b981" strokeWidth="1" opacity="0.7"/>
      ))}
      {['PNG', 'JPG', 'WEBP'].map((fmt, i) => (
        <text key={fmt} x={122 + i * 42} y="157" textAnchor="middle"
          fill="#6ee7b7" fontSize="8" fontFamily="sans-serif">{fmt}</text>
      ))}
    </svg>
  )
}
