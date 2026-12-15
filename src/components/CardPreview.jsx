import { useEffect } from 'react'
import { X, Sparkles } from 'lucide-react'
import { GoldCoin } from './GoldCoin.jsx'

const statFields = [
  ['Power', 'power'],
  ['HP', 'hp'],
  ['Speed', 'speed'],
  ['IQ', 'iq'],
  ['Ability', 'ability'],
  ['Ego', 'ego'],
  ['Bravery', 'bravery'],
  ['Durability', 'durability'],
]

function formatNumber(number) {
  return new Intl.NumberFormat('en-US').format(number)
}

export function CardPreview({ card, onClose, owned }) {
  useEffect(() => {
    if (!card) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [card, onClose])

  if (!card) return null

  const stats = card.stats
    ? statFields.filter(([, key]) => card.stats[key] !== undefined)
    : []

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="preview-modal" role="dialog" aria-modal="true" aria-labelledby="preview-title">
        <button className="icon-button modal-close" onClick={onClose} aria-label="Close card preview"><X size={19} /></button>
        <div className="preview-art">
          <img src={card.image} alt={`${card.name} trading card`} />
        </div>
        <div className="preview-details">
          <span className={`rarity-pill rarity-pill-${card.rarity.toLowerCase()}`}>{card.rarityName} · {card.rarity}</span>
          <h2 id="preview-title">{card.name}</h2>
          <p>{card.series}</p>
          <div className="preview-divider" />
          <section className="preview-stats" aria-label="Season 01 character stats">
            <div className="preview-stats-heading"><strong>Character stats</strong><span>Draft 1.0</span></div>
            {stats.length > 0 ? (
              <>
                <dl>
                  {stats.map(([label, key]) => (
                    <div className="preview-stat" key={key}>
                      <dt>{label}</dt>
                      <dd>{formatNumber(card.stats[key])}</dd>
                    </div>
                  ))}
                </dl>
                {stats.length < statFields.length && <small className="preview-stats-note">Some draft stats haven't been provided yet.</small>}
              </>
            ) : (
              <p className="preview-stats-note">No Season 01 stats were provided for this character yet.</p>
            )}
          </section>
          {card.rarity !== 'C' && <div className="preview-card-price"><GoldCoin size={16} /> Shop price · {formatNumber(card.price)} coins</div>}
          <div className={`preview-owned ${owned ? '' : 'not-owned'}`}>
            <Sparkles size={15} /> {owned ? 'Owned in your collection' : 'Not in your collection'}
          </div>
          <p className="preview-note">Original artwork is shown as supplied; stats are supplemental draft data.</p>
        </div>
      </section>
    </div>
  )
}
