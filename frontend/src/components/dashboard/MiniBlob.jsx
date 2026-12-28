import { useId } from 'react';

const PALETTES = {
  mint: { light: '#dcfbc0', mid: '#b2ec83', dark: '#85cf56' },
  pink: { light: '#ffd4cf', mid: '#ff9c92', dark: '#eb756b' },
  blue: { light: '#c3e1ff', mid: '#8ec5ff', dark: '#5b9ef5' },
  yellow: { light: '#fff3b8', mid: '#ffe07d', dark: '#f2be4c' },
  peach: { light: '#ffe3c4', mid: '#ffc288', dark: '#ea9350' },
};

function MiniBlob({ variant = 'mint', size = 56 }) {
  const uid = useId();
  const colors = PALETTES[variant] || PALETTES.mint;
  const gradId = `mini-blob-${variant}-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={gradId} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor={colors.light} />
          <stop offset="60%" stopColor={colors.mid} />
          <stop offset="100%" stopColor={colors.dark} />
        </radialGradient>
      </defs>
      <circle cx="40" cy="40" r="34" fill={`url(#${gradId})`} />
      <circle cx="29" cy="34" r="6.2" fill="#ffffff" />
      <circle cx="30.5" cy="34.5" r="2.8" fill="#121214" />
      <circle cx="51" cy="34" r="6.2" fill="#ffffff" />
      <circle cx="49.5" cy="34.5" r="2.8" fill="#121214" />
      <path
        d="M29 48 Q40 57 51 48"
        stroke="#121214"
        strokeWidth="4.2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export default MiniBlob;
