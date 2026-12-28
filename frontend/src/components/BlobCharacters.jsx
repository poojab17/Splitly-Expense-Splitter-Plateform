function BlobCharacters({ bubbleText = 'Split it~', compact = false }) {
  return (
    <svg
      className={`blob-scene ${compact ? 'blob-scene--compact' : ''}`}
      viewBox="0 0 420 350"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Friendly pastel blob characters welcoming you to Splitly"
    >
      <defs>
        <radialGradient id="splitly-mint" cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#d9f9b2" />
          <stop offset="55%" stopColor="#b2ec83" />
          <stop offset="100%" stopColor="#89d35b" />
        </radialGradient>

        <radialGradient id="splitly-pink" cx="36%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#ffc8c0" />
          <stop offset="55%" stopColor="#ff9c92" />
          <stop offset="100%" stopColor="#ec746a" />
        </radialGradient>

        <radialGradient id="splitly-mini-pink" cx="36%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#ffdbe8" />
          <stop offset="65%" stopColor="#ffa8cc" />
          <stop offset="100%" stopColor="#ef83b1" />
        </radialGradient>

        <radialGradient id="splitly-blue" cx="38%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#b7dbff" />
          <stop offset="55%" stopColor="#84beff" />
          <stop offset="100%" stopColor="#5a9df5" />
        </radialGradient>

        <radialGradient id="splitly-yellow" cx="36%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fff1b0" />
          <stop offset="55%" stopColor="#ffe07d" />
          <stop offset="100%" stopColor="#f5be4f" />
        </radialGradient>

        <radialGradient id="splitly-peach" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#ffe0be" />
          <stop offset="60%" stopColor="#ffb978" />
          <stop offset="100%" stopColor="#eb9350" />
        </radialGradient>

        <filter id="blob-soft-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="8" stdDeviation="10" floodColor="#5082b4" floodOpacity="0.16" />
        </filter>
      </defs>

      {/* Playful hand-drawn ribbon connecting mint, mini-pink, and coral pink */}
      <path
        d="M118 112 C136 92, 166 86, 178 68 C189 52, 174 44, 172 60 C170 76, 194 74, 218 62 C252 46, 286 48, 304 60"
        stroke="#121214"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />

      {/* Tiny waving speck & exclamation dashes */}
      <g className="blob-float-tiny">
        <path
          d="M168 122 L177 148"
          stroke="#121214"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d="M194 126 L192 146"
          stroke="#121214"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <circle cx="152" cy="137" r="6" fill="url(#splitly-pink)" />
        <circle cx="150.2" cy="136" r="1.2" fill="#121214" />
        <circle cx="154" cy="136" r="1.2" fill="#121214" />
        <path
          d="M146 132 L141 127 M157 132 L162 127"
          stroke="#121214"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </g>

      {/* Top-center tiny pink orb */}
      <g className="blob-float-tiny" filter="url(#blob-soft-shadow)">
        <circle cx="182" cy="54" r="30" fill="url(#splitly-mini-pink)" />
        <rect x="172" y="42" width="6.5" height="15" rx="3.25" fill="#121214" />
        <rect x="184" y="40" width="6.5" height="15" rx="3.25" fill="#121214" />
      </g>

      {/* Top-left Mint Green Blob */}
      <g className="blob-float-1" filter="url(#blob-soft-shadow)">
        <circle cx="24" cy="108" r="62" fill="url(#splitly-mint)" />
        {/* Expressive hair/brow swoosh */}
        <path
          d="M-8 66 Q18 52 24 38 Q30 62 64 70"
          stroke="#121214"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Cute big winking eye */}
        <circle cx="30" cy="96" r="13.5" fill="#ffffff" />
        <path
          d="M22 98 Q30 84 38 98"
          stroke="#121214"
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
        />
        {/* Smile */}
        <path
          d="M14 126 Q34 142 52 119"
          stroke="#121214"
          strokeWidth="6.5"
          strokeLinecap="round"
          fill="none"
        />
        {/* Playful orbit ring */}
        <path
          d="M-24 128 C20 156, 78 148, 86 116 C90 100, 74 96, 62 100"
          stroke="#121214"
          strokeWidth="2.4"
          strokeLinecap="round"
          fill="none"
        />
      </g>

      {/* Top-right Coral Pink Blob */}
      <g className="blob-float-2" filter="url(#blob-soft-shadow)">
        <circle cx="348" cy="106" r="66" fill="url(#splitly-pink)" />
        {/* Curly hair loop */}
        <path
          d="M286 56 C318 68, 352 60, 360 44 C368 30, 352 26, 348 38 C344 50, 372 64, 412 58"
          stroke="#121214"
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
        />
        {/* Eyes */}
        <circle cx="318" cy="90" r="11.5" fill="#ffffff" />
        <circle cx="314" cy="92" r="5" fill="#121214" />
        <circle cx="342" cy="86" r="11.5" fill="#ffffff" />
        <circle cx="337" cy="89" r="5" fill="#121214" />
        {/* Happy open mouth */}
        <path
          d="M312 115 Q329 109 343 116 Q336 138 318 134 Q309 128 312 115 Z"
          fill="#121214"
        />
        <path
          d="M319 128 Q327 123 335 128 Q328 135 319 128 Z"
          fill="#ff8f8f"
        />
      </g>

      {/* Bottom-left Baby Blue Blob */}
      <g className="blob-float-3" filter="url(#blob-soft-shadow)">
        <circle cx="52" cy="274" r="112" fill="url(#splitly-blue)" />
        {/* Expressive thick headband/brow swoosh */}
        <path
          d="M-36 226 Q38 192 128 178"
          stroke="#121214"
          strokeWidth="12"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M72 204 Q88 214 106 196"
          stroke="#121214"
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
        />
        {/* Wide side-glancing eyes */}
        <circle cx="96" cy="236" r="17" fill="#ffffff" />
        <circle cx="102" cy="234" r="7.5" fill="#121214" />
        <circle cx="132" cy="230" r="16.5" fill="#ffffff" />
        <circle cx="138" cy="229" r="7.5" fill="#121214" />
        {/* Big warm grin */}
        <path
          d="M76 286 Q104 316 142 280"
          stroke="#121214"
          strokeWidth="12"
          strokeLinecap="round"
          fill="none"
        />
      </g>

      {/* Bottom-right Butter Yellow Blob */}
      <g className="blob-float-4" filter="url(#blob-soft-shadow)">
        <circle cx="356" cy="278" r="112" fill="url(#splitly-yellow)" />
        {/* Hair curl swoosh */}
        <path
          d="M278 164 C308 190, 358 194, 412 216"
          stroke="#121214"
          strokeWidth="7.5"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M366 206 C382 232, 396 268, 376 296"
          stroke="#121214"
          strokeWidth="6.5"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M262 214 Q282 198 304 202"
          stroke="#121214"
          strokeWidth="5.5"
          strokeLinecap="round"
          fill="none"
        />
        {/* Left eye */}
        <circle cx="290" cy="240" r="17" fill="#ffffff" />
        <circle cx="285" cy="242" r="8" fill="#121214" />
        {/* Right eye with cute heart/wink pupil */}
        <circle cx="328" cy="234" r="17.5" fill="#ffffff" />
        <path
          d="M322 228 Q314 235 325 243 Q332 239 338 232"
          stroke="#121214"
          strokeWidth="7.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Happy smile */}
        <path
          d="M294 282 Q314 316 346 286"
          stroke="#121214"
          strokeWidth="11"
          strokeLinecap="round"
          fill="none"
        />
      </g>

      {/* Bottom-center tiny surprised Peach orb */}
      <g className="blob-float-tiny" filter="url(#blob-soft-shadow)">
        <circle cx="192" cy="316" r="28" fill="url(#splitly-peach)" />
        {/* Brow swoosh */}
        <path
          d="M168 304 Q174 294 188 294"
          stroke="#121214"
          strokeWidth="2.8"
          strokeLinecap="round"
          fill="none"
        />
        {/* Big glasses-style eyes */}
        <ellipse
          cx="198"
          cy="304"
          rx="8.5"
          ry="10"
          transform="rotate(-14 198 304)"
          fill="#ffffff"
          stroke="#121214"
          strokeWidth="2.4"
        />
        <circle cx="200" cy="303" r="3" fill="#121214" />
        <ellipse
          cx="214"
          cy="299"
          rx="8"
          ry="9.5"
          transform="rotate(-14 214 299)"
          fill="#ffffff"
          stroke="#121214"
          strokeWidth="2.4"
        />
        <circle cx="215" cy="298" r="2.8" fill="#121214" />
        {/* Cute tiny 'o' mouth */}
        <circle cx="210" cy="319" r="3.8" fill="#121214" />
        {/* Motion bounce lines */}
        <path
          d="M174 342 Q180 347 186 345 M214 341 Q220 338 223 331"
          stroke="#121214"
          strokeWidth="2.6"
          strokeLinecap="round"
          fill="none"
        />
      </g>

      {/* Tilted black speech bubble */}
      <g className="blob-bubble">
        <rect x="165" y="152" width="124" height="44" rx="22" fill="#121214" />
        <path d="M236 194 L250 194 L245 206 Z" fill="#121214" />
        <text
          x="227"
          y="181"
          textAnchor="middle"
          fill="#ffffff"
          fontFamily="Fredoka, Nunito, sans-serif"
          fontSize="21"
          fontWeight="600"
          letterSpacing="-0.01em"
        >
          {bubbleText}
        </text>
      </g>
    </svg>
  );
}

export default BlobCharacters;
