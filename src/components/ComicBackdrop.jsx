/**
 * Crisp Black & White Manga / Comic Book backdrop with subtle Ben-Day halftone corners
 * and dynamic manga speed-lines framing the viewport.
 */
export function ComicBackdrop() {
  return (
    <div className="comic-backdrop" aria-hidden="true">
      <svg className="comic-speedlines-svg" viewBox="0 0 1440 900" preserveAspectRatio="none">
        <g className="comic-rays">
          <line x1="0" y1="0" x2="290" y2="195" />
          <line x1="0" y1="95" x2="245" y2="230" />
          <line x1="120" y1="0" x2="335" y2="175" />
          <line x1="1440" y1="0" x2="1140" y2="210" />
          <line x1="1440" y1="115" x2="1195" y2="255" />
          <line x1="1310" y1="0" x2="1105" y2="180" />
          <line x1="0" y1="900" x2="280" y2="710" />
          <line x1="130" y1="900" x2="320" y2="745" />
          <line x1="1440" y1="900" x2="1160" y2="705" />
          <line x1="1295" y1="900" x2="1120" y2="740" />
        </g>
      </svg>
    </div>
  )
}
