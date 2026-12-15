const motes = Array.from({ length: 16 }, (_, index) => ({
  id: index,
  left: `${(index * 37 + 7) % 94}%`,
  top: `${(index * 29 + 11) % 84}%`,
  delay: `${(index % 6) * -1.1}s`,
  duration: `${4.5 + (index % 5) * 1.1}s`,
  size: `${3 + (index % 3) * 2}px`,
}))

/**
 * Illustrated anime-style environment backdrops for Easy (Forest), Hard (Hell), and Extreme (Space).
 */
export function ArenaBackdrop({ realm = 'easy' }) {
  return (
    <div className={`arena-backdrop arena-realm-${realm}`} aria-hidden="true">
      {realm === 'easy' && (
        <>
          <div className="arena-forest-sunbeams" />
          <svg className="arena-scenery-svg" viewBox="0 0 1200 320" preserveAspectRatio="none">
            <path
              d="M0 320 L0 185 L80 140 L145 190 L230 125 L315 180 L410 135 L500 185 L600 120 L690 175 L790 130 L880 185 L975 135 L1065 180 L1145 145 L1200 175 L1200 320 Z"
              fill="rgba(16, 78, 56, 0.55)"
            />
            <path
              d="M0 320 L0 235 L55 180 L95 230 L140 165 L190 235 L255 170 L305 240 L375 185 L430 245 L510 175 L565 240 L635 190 L700 245 L770 175 L825 235 L905 180 L965 240 L1045 170 L1115 240 L1165 190 L1200 230 L1200 320 Z"
              fill="rgba(8, 43, 31, 0.85)"
            />
            <g fill="rgba(6, 30, 22, 0.92)">
              <rect x="85" y="160" width="12" height="160" />
              <polygon points="91,85 52,185 130,185" />
              <polygon points="91,120 45,220 137,220" />
              <rect x="1080" y="150" width="14" height="170" />
              <polygon points="1087,75 1044,180 1130,180" />
              <polygon points="1087,115 1038,220 1136,220" />
            </g>
          </svg>
          <div className="arena-particles">
            {motes.map((mote) => (
              <i
                key={mote.id}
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
          <svg className="arena-scenery-svg" viewBox="0 0 1200 320" preserveAspectRatio="none">
            <path
              d="M0 320 L0 210 L75 120 L135 205 L210 95 L295 215 L390 130 L470 220 L560 105 L650 210 L745 125 L830 220 L920 90 L1015 205 L1100 130 L1200 200 L1200 320 Z"
              fill="rgba(78, 12, 22, 0.65)"
            />
            <path
              d="M0 320 L0 250 L110 185 L195 245 L320 170 L420 255 L540 190 L660 260 L785 175 L895 250 L1020 180 L1120 245 L1200 215 L1200 320 Z"
              fill="rgba(30, 5, 11, 0.9)"
            />
            <rect x="0" y="298" width="1200" height="22" fill="rgba(255, 92, 46, 0.35)" />
          </svg>
          <div className="arena-particles">
            {motes.map((mote) => (
              <i
                key={mote.id}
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
              <radialGradient id="animePlanetGrad" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#d8b4fe" />
                <stop offset="50%" stopColor="#6d28d9" />
                <stop offset="100%" stopColor="#170b3b" />
              </radialGradient>
            </defs>
            <circle cx="960" cy="115" r="56" fill="url(#animePlanetGrad)" opacity="0.88" />
            <ellipse
              cx="960"
              cy="115"
              rx="105"
              ry="20"
              fill="none"
              stroke="rgba(255, 211, 118, 0.55)"
              strokeWidth="3"
              transform="rotate(-16 960 115)"
            />
            <circle cx="190" cy="92" r="22" fill="rgba(103, 228, 255, 0.25)" />
            <circle cx="190" cy="92" r="34" fill="none" stroke="rgba(103, 228, 255, 0.25)" strokeDasharray="5 6" />
          </svg>
          <div className="arena-particles">
            {motes.map((mote) => (
              <i
                key={mote.id}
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
