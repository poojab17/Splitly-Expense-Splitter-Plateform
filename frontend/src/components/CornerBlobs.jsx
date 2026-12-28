function CuteNote({ color = 'green', className = '' }) {
  const palettes = {
    green: { bg: '#c8f0b8', border: '#2f4528', accent: '#9ed988', ink: '#18181b' },
    blue: { bg: '#c6dcff', border: '#273a5a', accent: '#9dc0fa', ink: '#18181b' },
    yellow: { bg: '#fff0ad', border: '#4e421c', accent: '#f3d875', ink: '#18181b' },
    pink: { bg: '#ffd2d9', border: '#542a32', accent: '#f5a9b5', ink: '#18181b' },
  };
  const p = palettes[color] || palettes.green;

  return (
    <svg
      className={`corner-note ${className}`.trim()}
      viewBox="0 0 88 52"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect
        x="2"
        y="2"
        width="84"
        height="48"
        rx="10"
        fill={p.bg}
        stroke={p.ink}
        strokeWidth="2.8"
      />
      <rect
        x="7"
        y="7"
        width="74"
        height="38"
        rx="6"
        fill="none"
        stroke={p.accent}
        strokeWidth="2"
        opacity="0.7"
      />
      {/* Corner decorative dots */}
      <circle cx="14" cy="14" r="2.2" fill={p.accent} />
      <circle cx="74" cy="14" r="2.2" fill={p.accent} />
      <circle cx="14" cy="38" r="2.2" fill={p.accent} />
      <circle cx="74" cy="38" r="2.2" fill={p.accent} />
      {/* Center white emblem with ₹ */}
      <circle cx="44" cy="26" r="14.5" fill="#ffffff" stroke={p.accent} strokeWidth="1.5" />
      <text
        x="44"
        y="32.5"
        textAnchor="middle"
        fill={p.ink}
        fontFamily="Fredoka, Nunito, sans-serif"
        fontSize="19"
        fontWeight="700"
      >
        ₹
      </text>
      {/* Cute tiny dot eyes on left/right */}
      <circle cx="20" cy="25" r="2.4" fill={p.ink} />
      <circle cx="68" cy="25" r="2.4" fill={p.ink} />
      {/* Tiny happy smiles */}
      <path
        d="M17.5 31 Q21.5 34.5 25.5 31"
        stroke={p.ink}
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M62.5 31 Q66.5 34.5 70.5 31"
        stroke={p.ink}
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

function CornerBlobs({ bubbleText = 'Split it~' }) {
  return (
    <div className="framed-art" aria-hidden="true">
      {/* Delicate full-width connecting ink arcs (desktop/tablet) */}
      <svg
        className="framed-arcs"
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Top graceful sweeping ribbon: Mint -> Pink orb -> over center -> Coral pink */}
        <path
          d="M115 390 C235 280, 395 145, 580 105 C785 60, 995 102, 1275 182"
          stroke="#18181b"
          strokeWidth="2.1"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {/* Bottom gentle sweeping arc: Baby blue -> Peach -> under center -> Butter yellow */}
        <path
          d="M195 790 C445 845, 755 838, 1085 758"
          stroke="#18181b"
          strokeWidth="2.1"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {/* Top-left: Mint Green buddy */}
      <svg className="corner-blob corner-blob--mint" viewBox="0 0 180 180" fill="none">
        <defs>
          <radialGradient id="cb-mint" cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#d9f7bd" />
            <stop offset="55%" stopColor="#aee58a" />
            <stop offset="100%" stopColor="#88c962" />
          </radialGradient>
        </defs>
        <path
          d="M52 50 Q80 28 84 14 Q92 38 122 50"
          stroke="#18181b"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <circle cx="88" cy="96" r="56" fill="url(#cb-mint)" />
        <path
          d="M52 50 Q80 34 86 16 Q96 42 126 54"
          stroke="#18181b"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Cute wide white oval eyes with pupils */}
        <circle cx="71" cy="84" r="11.5" fill="#ffffff" />
        <circle cx="72" cy="84" r="5.2" fill="#18181b" />
        <circle cx="103" cy="84" r="11.5" fill="#ffffff" />
        <circle cx="101" cy="84" r="5.2" fill="#18181b" />
        {/* Happy wide smile */}
        <path
          d="M62 110 Q88 134 114 108"
          stroke="#18181b"
          strokeWidth="6.5"
          strokeLinecap="round"
          fill="none"
        />
      </svg>

      {/* Upper-left-center: Tiny Pink orb */}
      <svg className="corner-blob corner-blob--mini-pink" viewBox="0 0 90 90" fill="none">
        <defs>
          <radialGradient id="cb-mini-pink" cx="36%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#ffe1eb" />
            <stop offset="65%" stopColor="#f8b2ca" />
            <stop offset="100%" stopColor="#e88cad" />
          </radialGradient>
        </defs>
        <circle cx="45" cy="45" r="32" fill="url(#cb-mini-pink)" />
        <rect x="35" y="34" width="6" height="15" rx="3" fill="#18181b" />
        <rect x="47" y="34" width="6" height="15" rx="3" fill="#18181b" />
      </svg>

      {/* Top-right: Coral Pink buddy */}
      <svg className="corner-blob corner-blob--coral" viewBox="0 0 220 220" fill="none">
        <defs>
          <radialGradient id="cb-coral" cx="38%" cy="32%" r="70%">
            <stop offset="0%" stopColor="#f7cdc7" />
            <stop offset="55%" stopColor="#e69e97" />
            <stop offset="100%" stopColor="#c97d76" />
          </radialGradient>
        </defs>
        <circle cx="112" cy="112" r="76" fill="url(#cb-coral)" />
        {/* Curly hair loop across top */}
        <path
          d="M26 68 C74 78, 122 68, 128 42 C134 22, 108 20, 106 40 C104 60, 148 70, 200 58"
          stroke="#18181b"
          strokeWidth="5.5"
          strokeLinecap="round"
          fill="none"
        />
        {/* Cute oval eyes */}
        <circle cx="94" cy="96" r="14" fill="#ffffff" />
        <circle cx="92" cy="97" r="6.2" fill="#18181b" />
        <circle cx="128" cy="96" r="14" fill="#ffffff" />
        <circle cx="124" cy="97" r="6.2" fill="#18181b" />
        {/* Open laughing mouth */}
        <path
          d="M86 122 Q112 117 137 122 Q129 156 111 156 Q92 156 86 122 Z"
          fill="#18181b"
        />
      </svg>

      {/* Bottom-left: Big Baby Blue buddy peeking up from corner */}
      <svg className="corner-blob corner-blob--blue" viewBox="0 0 320 320" fill="none">
        <defs>
          <radialGradient id="cb-blue" cx="38%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#c6dcff" />
            <stop offset="55%" stopColor="#85adfa" />
            <stop offset="100%" stopColor="#5c84e0" />
          </radialGradient>
        </defs>
        <circle cx="150" cy="195" r="142" fill="url(#cb-blue)" />
        {/* Diagonal thick headband/brow bar */}
        <path
          d="M14 146 L252 94"
          stroke="#18181b"
          strokeWidth="17"
          strokeLinecap="round"
        />
        {/* Cute wide eyes */}
        <circle cx="136" cy="164" r="24" fill="#ffffff" />
        <circle cx="144" cy="162" r="10.5" fill="#18181b" />
        <circle cx="186" cy="154" r="24" fill="#ffffff" />
        <circle cx="192" cy="152" r="10.5" fill="#18181b" />
        {/* Big friendly grin */}
        <path
          d="M114 226 Q158 264 214 218"
          stroke="#18181b"
          strokeWidth="14"
          strokeLinecap="round"
          fill="none"
        />
      </svg>

      {/* Bottom-left-center: Tiny surprised Peach orb */}
      <svg className="corner-blob corner-blob--peach" viewBox="0 0 110 110" fill="none">
        <defs>
          <radialGradient id="cb-peach" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fbe0c1" />
            <stop offset="58%" stopColor="#ecb78a" />
            <stop offset="100%" stopColor="#cf9160" />
          </radialGradient>
        </defs>
        <circle cx="55" cy="58" r="36" fill="url(#cb-peach)" />
        <path
          d="M28 40 Q38 28 52 28"
          stroke="#18181b"
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
        <ellipse cx="64" cy="48" rx="9" ry="10.5" fill="#ffffff" stroke="#18181b" strokeWidth="2.4" />
        <circle cx="66" cy="47" r="3.4" fill="#18181b" />
        <ellipse cx="82" cy="44" rx="8.5" ry="10" fill="#ffffff" stroke="#18181b" strokeWidth="2.4" />
        <circle cx="83" cy="43" r="3.2" fill="#18181b" />
        <circle cx="76" cy="68" r="5" fill="#18181b" />
      </svg>

      {/* Bottom-right: Big Butter Yellow buddy peeking up from corner */}
      <svg className="corner-blob corner-blob--yellow" viewBox="0 0 320 320" fill="none">
        <defs>
          <radialGradient id="cb-yellow" cx="36%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fff4be" />
            <stop offset="55%" stopColor="#f5de89" />
            <stop offset="100%" stopColor="#dfbf5c" />
          </radialGradient>
        </defs>
        <circle cx="172" cy="198" r="142" fill="url(#cb-yellow)" />
        {/* Expressive hairline swoosh */}
        <path
          d="M72 104 Q146 66 254 90"
          stroke="#18181b"
          strokeWidth="9"
          strokeLinecap="round"
          fill="none"
        />
        {/* Wide expressive eyes */}
        <circle cx="116" cy="168" r="24" fill="#ffffff" />
        <circle cx="110" cy="170" r="10.5" fill="#18181b" />
        <circle cx="174" cy="164" r="24" fill="#ffffff" />
        <circle cx="168" cy="166" r="10.5" fill="#18181b" />
        {/* Big warm grin */}
        <path
          d="M92 222 Q132 268 188 226"
          stroke="#18181b"
          strokeWidth="13"
          strokeLinecap="round"
          fill="none"
        />
      </svg>

      {/* Floating cute rupee (₹) banknote characters matching the reference */}
      <CuteNote color="green" className="corner-note--left-mid" />
      <CuteNote color="blue" className="corner-note--upper-left" />
      <CuteNote color="yellow" className="corner-note--upper-right" />
      <CuteNote color="pink" className="corner-note--right-mid" />
      <CuteNote color="green" className="corner-note--lower-right" />
      <CuteNote color="pink" className="corner-note--lower-left" />

      {/* Tilted black speech pill: Split it~ */}
      <span className="framed-bubble">{bubbleText}</span>
    </div>
  );
}

export default CornerBlobs;
