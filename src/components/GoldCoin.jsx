import { useId } from 'react'

/**
 * Gleaming 3D metallic gold coin emblem for balances, prizes, and rewards.
 */
export function GoldCoin({ size = 16, className = '' }) {
  const uid = useId().replace(/:/g, '')
  const rimId = `coin-rim-${uid}`
  const faceId = `coin-face-${uid}`
  const shineId = `coin-shine-${uid}`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={`gold-coin-svg ${className}`.trim()}
    >
      <defs>
        <linearGradient id={rimId} x1="4" y1="2" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff4b8" />
          <stop offset="45%" stopColor="#f5a623" />
          <stop offset="100%" stopColor="#8c4909" />
        </linearGradient>
        <radialGradient id={faceId} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#fff8cc" />
          <stop offset="40%" stopColor="#ffd154" />
          <stop offset="82%" stopColor="#d68018" />
          <stop offset="100%" stopColor="#9c5209" />
        </radialGradient>
        <linearGradient id={shineId} x1="8" y1="5" x2="21" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      <circle cx="16" cy="16" r="14.5" fill={`url(#${rimId})`} stroke="#7a3e07" strokeWidth="1" />
      <circle cx="16" cy="16" r="11.5" fill={`url(#${faceId})`} stroke="#ffe999" strokeWidth="0.9" strokeOpacity="0.75" />
      <circle cx="16" cy="16" r="9.2" stroke="#8f4a08" strokeOpacity="0.38" strokeWidth="0.9" strokeDasharray="2 1.6" />
      <path
        d="M16 9.5 L17.6 13.7 L22 14 L18.5 16.9 L19.6 21.3 L16 18.8 L12.4 21.3 L13.5 16.9 L10 14 L14.4 13.7 Z"
        fill="#fff2b5"
        stroke="#9a540b"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <ellipse cx="12.5" cy="10.2" rx="6.5" ry="3.2" transform="rotate(-26 12.5 10.2)" fill={`url(#${shineId})`} />
    </svg>
  )
}
