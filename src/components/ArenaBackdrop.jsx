import { useId } from 'react'

const motes = Array.from({ length: 28 }, (_, index) => ({
  id: index,
  left: `${(index * 31 + 5) % 94}%`,
  top: `${(index * 23 + 9) % 88}%`,
  delay: `${(index % 7) * -0.95}s`,
  duration: `${3.6 + (index % 5) * 0.9}s`,
  size: `${2.5 + (index % 4) * 1.6}px`,
  kind: index % 4 === 0 ? 'accent' : 'primary',
}))

/**
 * Rich anime-style environment backdrops for Easy (Spirit Forest), Hard (Hell / Inferno), and Extreme (Cosmic Space).
 */
export function ArenaBackdrop({ realm = 'easy', compact = false }) {
  const uid = useId().replace(/:/g, '')
  const visibleMotes = compact ? motes.slice(0, 12) : motes

  return (
    <div className={`arena-backdrop arena-realm-${realm} ${compact ? 'is-compact' : ''}`} aria-hidden="true">
      {realm === 'easy' && (
        <>
          <div className="arena-forest-sunbeams" />
          <svg className="arena-scenery-svg arena-forest-svg" viewBox="0 0 1200 400" preserveAspectRatio="xMidYMax slice">
            <defs>
              <linearGradient id={`${uid}-f-sky`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(167, 243, 208, 0.22)" />
                <stop offset="100%" stopColor="rgba(6, 36, 26, 0)" />
              </linearGradient>
              <linearGradient id={`${uid}-f-mist`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(110, 231, 183, 0.28)" />
                <stop offset="100%" stopColor="rgba(6, 42, 30, 0.88)" />
              </linearGradient>
              <radialGradient id={`${uid}-f-sun`} cx="50%" cy="22%" r="48%">
                <stop offset="0%" stopColor="rgba(254, 240, 138, 0.52)" />
                <stop offset="45%" stopColor="rgba(110, 231, 183, 0.24)" />
                <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
              </radialGradient>
            </defs>

            {/* Spirit Sun & Canopy Halo */}
            <circle cx="600" cy="78" r="190" fill={`url(#${uid}-f-sun)`} />

            {/* Distant misty mountain ridges */}
            <path
              d="M0 400 L0 225 Q180 145 340 215 T680 185 T1020 205 L1200 170 L1200 400 Z"
              fill="rgba(14, 72, 52, 0.56)"
            />
            <path
              d="M0 400 L0 255 L95 190 L185 245 L280 165 L370 235 L465 180 L565 245 L665 170 L765 240 L860 185 L955 245 L1055 175 L1145 235 L1200 205 L1200 400 Z"
              fill={`url(#${uid}-f-mist)`}
            />

            {/* Ancient Shrine Torii silhouette in spirit mist */}
            <g fill="rgba(7, 38, 28, 0.72)">
              <rect x="548" y="218" width="104" height="8" rx="3" />
              <rect x="558" y="232" width="84" height="6" rx="2" />
              <rect x="568" y="224" width="9" height="84" />
              <rect x="623" y="224" width="9" height="84" />
            </g>

            {/* Foreground tall anime pine trees */}
            <g fill="rgba(4, 24, 18, 0.94)">
              <rect x="62" y="160" width="14" height="240" />
              <polygon points="69,58 14,180 124,180" />
              <polygon points="69,105 4,235 134,235" />
              <polygon points="69,155 -2,295 140,295" />

              <rect x="195" y="220" width="10" height="180" />
              <polygon points="200,130 158,235 242,235" />
              <polygon points="200,175 150,280 250,280" />

              <rect x="995" y="210" width="10" height="190" />
              <polygon points="1000,120 956,225 1044,225" />
              <polygon points="1000,165 948,275 1052,275" />

              <rect x="1116" y="150" width="15" height="250" />
              <polygon points="1123,48 1066,175 1180,175" />
              <polygon points="1123,98 1058,230 1188,230" />
              <polygon points="1123,150 1050,295 1196,295" />
            </g>

            {/* Glowing forest floor moss horizon */}
            <rect x="0" y="366" width="1200" height="34" fill="rgba(52, 211, 153, 0.16)" />
          </svg>
          <div className="arena-particles">
            {visibleMotes.map((mote) => (
              <i
                key={mote.id}
                className={`is-${mote.kind}`}
                style={{
                  '--mote-left': mote.left,
                  '--mote-top': mote.top,
                  '--mote-delay': mote.delay,
                  '--mote-duration': mote.duration,
                  '--mote-size': mote.size,
                }}
              />
            ))}
          </div>
        </>
      )}

      {realm === 'hard' && (
        <>
          <div className="arena-hell-glow" />
          <svg className="arena-scenery-svg arena-hell-svg" viewBox="0 0 1200 400" preserveAspectRatio="xMidYMax slice">
            <defs>
              <radialGradient id={`${uid}-h-eclipse`} cx="50%" cy="28%" r="42%">
                <stop offset="0%" stopColor="rgba(255, 168, 76, 0.48)" />
                <stop offset="48%" stopColor="rgba(220, 38, 38, 0.28)" />
                <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
              </radialGradient>
              <linearGradient id={`${uid}-h-lava`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="rgba(249, 115, 22, 0.55)" />
                <stop offset="50%" stopColor="rgba(250, 204, 21, 0.72)" />
                <stop offset="100%" stopColor="rgba(239, 68, 68, 0.58)" />
              </linearGradient>
            </defs>

            {/* Crimson Blood-Moon Eclipse Aura */}
            <circle cx="600" cy="112" r="175" fill={`url(#${uid}-h-eclipse)`} />
            <circle cx="600" cy="108" r="54" fill="rgba(20, 4, 8, 0.88)" stroke="rgba(251, 146, 60, 0.72)" strokeWidth="3" />

            {/* Distant Jagged Hellfire Volcanoes */}
            <path
              d="M0 400 L0 240 L110 135 L205 225 L315 88 L430 235 L540 140 L660 230 L775 100 L895 225 L1015 125 L1120 220 L1200 175 L1200 400 Z"
              fill="rgba(72, 10, 18, 0.78)"
            />

            {/* Glowing magma veins down volcanic ridge */}
            <path
              d="M315 92 L302 155 L322 215 L298 290 M775 104 L792 170 L768 235 L788 305"
              fill="none"
              stroke="rgba(251, 146, 60, 0.55)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />

            {/* Foreground Obsidian Demon Spires */}
            <path
              d="M0 400 L0 265 L65 180 L118 285 L180 215 L255 305 L380 230 L495 310 L600 245 L715 315 L830 225 L945 305 L1035 190 L1110 280 L1165 195 L1200 250 L1200 400 Z"
              fill="rgba(20, 3, 7, 0.94)"
            />

            {/* Molten Magma Floor River */}
            <path
              d="M0 374 Q300 356 600 374 T1200 370 L1200 400 L0 400 Z"
              fill={`url(#${uid}-h-lava)`}
              opacity="0.72"
            />
          </svg>
          <div className="arena-particles">
            {visibleMotes.map((mote) => (
              <i
                key={mote.id}
                className={`is-${mote.kind}`}
                style={{
                  '--mote-left': mote.left,
                  '--mote-top': mote.top,
                  '--mote-delay': mote.delay,
                  '--mote-duration': mote.duration,
                  '--mote-size': mote.size,
                }}
              />
            ))}
          </div>
        </>
      )}

      {realm === 'extreme' && (
        <>
          <div className="arena-space-nebula" />
          <svg className="arena-scenery-svg arena-space-svg" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice">
            <defs>
              <radialGradient id={`${uid}-s-planet`} cx="32%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#a5f3fc" />
                <stop offset="45%" stopColor="#7c3aed" />
                <stop offset="100%" stopColor="#12062e" />
              </radialGradient>
              <radialGradient id={`${uid}-s-vortex`} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(103, 228, 255, 0.42)" />
                <stop offset="50%" stopColor="rgba(192, 138, 255, 0.18)" />
                <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
              </radialGradient>
              <linearGradient id={`${uid}-s-ring`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="rgba(103, 228, 255, 0.15)" />
                <stop offset="50%" stopColor="rgba(255, 214, 128, 0.78)" />
                <stop offset="100%" stopColor="rgba(244, 114, 182, 0.25)" />
              </linearGradient>
            </defs>

            {/* Galactic Core Vortex behind Arena */}
            <ellipse cx="600" cy="210" rx="420" ry="155" fill={`url(#${uid}-s-vortex)`} transform="rotate(-12 600 210)" />
            <ellipse
              cx="600"
              cy="210"
              rx="310"
              ry="96"
              fill="none"
              stroke="rgba(192, 138, 255, 0.22)"
              strokeWidth="1.5"
              strokeDasharray="10 14"
              transform="rotate(-12 600 210)"
            />

            {/* Primary Ringed Gas Planet (Right) */}
            <circle cx="965" cy="120" r="64" fill={`url(#${uid}-s-planet)`} opacity="0.94" />
            <ellipse
              cx="965"
              cy="120"
              rx="124"
              ry="24"
              fill="none"
              stroke={`url(#${uid}-s-ring)`}
              strokeWidth="4.5"
              transform="rotate(-18 965 120)"
            />
            <ellipse
              cx="965"
              cy="120"
              rx="148"
              ry="30"
              fill="none"
              stroke="rgba(167, 139, 250, 0.28)"
              strokeWidth="1.5"
              transform="rotate(-18 965 120)"
            />

            {/* Secondary Twin Cyber-Moon (Left) */}
            <circle cx="175" cy="96" r="28" fill="rgba(103, 228, 255, 0.28)" stroke="rgba(165, 243, 252, 0.52)" strokeWidth="1.5" />
            <circle cx="175" cy="96" r="46" fill="none" stroke="rgba(103, 228, 255, 0.26)" strokeDasharray="5 7" />

            {/* Anime 4-Point Sparkle Stars */}
            <g fill="rgba(255, 255, 255, 0.85)">
              <path d="M350 72 L353 84 L365 87 L353 90 L350 102 L347 90 L335 87 L347 84 Z" />
              <path d="M760 66 L762 75 L771 77 L762 79 L760 88 L758 79 L749 77 L758 75 Z" fill="#a5f3fc" />
              <path d="M1110 262 L1112 271 L1121 273 L1112 275 L1110 284 L1108 275 L1099 273 L1108 271 Z" fill="#fde68a" />
            </g>
          </svg>
          <div className="arena-particles">
            {visibleMotes.map((mote) => (
              <i
                key={mote.id}
                className={`is-${mote.kind}`}
                style={{
                  '--mote-left': mote.left,
                  '--mote-top': mote.top,
                  '--mote-delay': mote.delay,
                  '--mote-duration': mote.duration,
                  '--mote-size': mote.size,
                }}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
