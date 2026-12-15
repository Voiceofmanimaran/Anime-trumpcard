import { ArrowUpRight, Sparkles } from 'lucide-react'

export function CardTile({ card, onPreview, owned, showOwnedBadge = true }) {
  return (
    <button type="button" className={`collection-card rarity-${card.rarity.toLowerCase()}`} onClick={() => onPreview(card)}>
      <span className="card-image-wrap">
        <img src={card.image} alt={`${card.name} — ${card.rarityName} card`} loading="lazy" />
        <span className="card-rarity">{card.rarity}<span className="rarity-separator">/</span>{card.rarityName}</span>
        <span className="card-open"><ArrowUpRight size={16} /></span>
      </span>
      <span className="card-info">
        <span className="card-name">{card.name}</span>
        <span className="card-series">{card.series}</span>
      </span>
      {showOwnedBadge && (
        <span className={`card-footer ${owned ? 'is-owned' : 'is-unowned'}`}>
          <span className="card-footer-label">
            <Sparkles size={12} /> {owned ? 'Owned' : 'Not collected'}
          </span>
        </span>
      )}
    </button>
  )
}
