import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Coins,
  Flame,
  LoaderCircle,
  RotateCcw,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Trees,
  Trophy,
  Wand2,
  X,
} from 'lucide-react'
import {
  battleAttributes,
  computerBattleDifficulties,
  dayOneFirstMatchBonusCoins,
  matchMilestoneInterval,
  matchMilestoneRewardCoins,
} from '../../functions/shared/computerBattle.js'
import { cards } from '../data/cards.js'
import {
  advanceComputerBattle,
  chooseComputerBattleAttribute,
  getActiveComputerBattle,
  getComputerBattleHistory,
  startComputerBattle,
} from '../services/computerBattles.js'
import { playSoundEffect } from '../utils/soundEffects.js'
import animeVictoryArt from '../assets/anime-victory.jpg'
import animeDefeatArt from '../assets/anime-defeat.jpg'
import { ArenaBackdrop } from './ArenaBackdrop.jsx'
import { GoldCoin } from './GoldCoin.jsx'

const formatNumber = (value) => new Intl.NumberFormat('en-US').format(value ?? 0)
const createRequestId = () => globalThis.crypto.randomUUID()
const rarityWeight = { S: 4, A: 3, B: 2, C: 1 }

function getCardTotalStats(card) {
  const stats = card?.stats || card?.battleStats
  if (!stats) return 0
  return battleAttributes.reduce((sum, { id }) => sum + (Number(stats[id]) || 0), 0)
}

function getErrorMessage(error) {
  const code = error?.code?.split('/').pop()
  if (code === 'unavailable' || code === 'internal'
    || (code === 'not-found' && error.message?.toLowerCase().includes('endpoint'))) {
    return 'The battle service is not available. Configure VITE_GAME_API_URL and deploy the D1-backed Cloudflare Worker.'
  }
  if (code === 'failed-precondition' && error.message?.toLowerCase().includes('enough coins')) {
    return 'You do not have enough coins for this entry fee.'
  }
  return error?.message || 'The battle request failed. Please try again.'
}

function resolveBattleArtwork(card) {
  if (!card) return null
  return (
    cards.find(({ id }) => id === card.id)
    || cards.find(({ name }) => card.name && name.toLowerCase() === card.name.toLowerCase())
    || null
  )
}

function BattleCard({ card, hidden = false, side, outcome = '', onImageReady }) {
  const artwork = useMemo(() => resolveBattleArtwork(card), [card])
  const imageSrc = artwork?.image || card?.image || ''
  const [imgState, setImgState] = useState('loading')
  const imgRef = useRef(null)
  const readyNotifiedRef = useRef(false)
  const outcomeClass = outcome ? `is-round-${outcome}` : ''

  const notifyReady = useCallback(() => {
    if (readyNotifiedRef.current) return
    readyNotifiedRef.current = true
    onImageReady?.()
  }, [onImageReady])

  useEffect(() => {
    readyNotifiedRef.current = false
    if (hidden) {
      setImgState('idle')
      return
    }
    if (!imageSrc) {
      setImgState('error')
      notifyReady()
      return
    }
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setImgState('loaded')
      notifyReady()
    } else {
      setImgState('loading')
    }
  }, [hidden, imageSrc, card?.id, notifyReady])

  return (
    <div className={`battle-card rarity-${(card?.rarity ?? 'C').toLowerCase()} ${hidden ? 'is-concealed' : ''} battle-card-${side} ${outcomeClass}`}>
      {hidden ? (
        <div className="battle-card-back" aria-label="Computer card hidden until played">
          <span className="battle-card-sigil"><Shield size={25} /></span>
          <strong>SEALED</strong>
          <small>COMPUTER CARD</small>
        </div>
      ) : (
        <>
          {imageSrc && (
            <img
              ref={imgRef}
              src={imageSrc}
              alt={`${card?.name ?? artwork?.name ?? 'Character'} original character card`}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              onLoad={() => {
                setImgState('loaded')
                notifyReady()
              }}
              onError={() => {
                setImgState('error')
                notifyReady()
              }}
            />
          )}
          {imgState === 'loading' && (
            <div className="battle-card-loading" aria-live="polite">
              <LoaderCircle className="battle-spinner" size={22} />
              <span>LOADING CARD…</span>
            </div>
          )}
          {imgState === 'error' && (
            <div className="battle-card-loading" aria-live="polite">
              <Swords size={22} />
              <span>{card?.name ?? artwork?.name ?? 'CARD READY'}</span>
            </div>
          )}
          <div className="battle-card-caption">
            <span>{card?.rarityName ?? artwork?.rarityName ?? 'CHARACTER'}</span>
            <strong>{card?.name ?? artwork?.name ?? 'Unknown card'}</strong>
          </div>
          {outcome === 'winner' && <span className="battle-card-badge is-winner">ROUND WINNER</span>}
          {outcome === 'tie' && <span className="battle-card-badge is-tie">TIE</span>}
        </>
      )}
    </div>
  )
}

function AttributeTable({ stats, title, highlightBest = false }) {
  if (!stats) return null
  const bestValue = highlightBest
    ? Math.max(...battleAttributes.map(({ id }) => Number(stats[id]) || 0))
    : -1

  return (
    <div className="battle-attribute-table">
      <strong>{title}</strong>
      <dl>
        {battleAttributes.map(({ id, label }) => {
          const val = Number(stats[id]) || 0
          const isBest = highlightBest && val > 0 && val === bestValue
          return (
            <div key={id} className={isBest ? 'is-best-stat' : ''}>
              <dt>{label}</dt>
              <dd>{formatNumber(stats[id])}</dd>
            </div>
          )
        })}
      </dl>
    </div>
  )
}

const difficultyMeta = {
  easy: {
    realm: 'ANIME FOREST REALM',
    badge: 'STARTER TIER',
    rankMix: 'AI Deck: Low Rank (Common)',
    tagline: 'Emerald forest canopy · Friendly starter duel',
    Icon: Trees,
  },
  hard: {
    realm: 'ANIME INFERNO REALM',
    badge: 'PRO TIER',
    rankMix: 'AI Deck: Low Rank + Rare',
    tagline: 'Crimson hellfire peaks · Tactical counter AI',
    Icon: Flame,
  },
  extreme: {
    realm: 'ANIME COSMIC SPACE',
    badge: 'CHAMPION TIER',
    rankMix: 'AI Deck: Rare + Unique',
    tagline: 'Astral void & ringed worlds · High-stakes clash',
    Icon: Sparkles,
  },
}

function DifficultyPicker({ selected, onSelect, balance }) {
  return (
    <section className="battle-difficulties" aria-label="Choose battle difficulty">
      {Object.values(computerBattleDifficulties).map(({ id, label, entryFee, winnerReward }) => {
        const meta = difficultyMeta[id] ?? difficultyMeta.easy
        const TierIcon = meta.Icon
        const canAfford = balance >= entryFee
        const multiplier = Number((winnerReward / entryFee).toFixed(1))

        return (
          <button
            key={id}
            type="button"
            className={`battle-difficulty-card difficulty-${id} ${selected === id ? 'is-selected' : ''}`}
            onClick={() => onSelect(id)}
            aria-pressed={selected === id}
          >
            <div className={`battle-mode-scene scene-${id}`} aria-hidden="true">
              <ArenaBackdrop realm={id} compact />
              <span className="battle-mode-realm-tag">{meta.realm}</span>
            </div>
            <div className="battle-difficulty-header">
              <span className="battle-tier-badge">{meta.badge}</span>
              {selected === id && <span className="battle-selected-pill"><Check size={12} /> SELECTED</span>}
            </div>
            <div className="battle-difficulty-title-row">
              <span className="battle-difficulty-icon"><TierIcon size={19} /></span>
              <div>
                <strong className="battle-difficulty-top">{label}</strong>
                <small className="battle-difficulty-tagline">{meta.tagline}</small>
              </div>
            </div>
            <div className="battle-rank-pill">{meta.rankMix}</div>
            <div className="battle-prize-banner">
              <div className="battle-prize-label">
                <Trophy size={14} />
                <span>WIN CASH PRIZE</span>
                <em>{multiplier}× PAYOUT</em>
              </div>
              <strong className="battle-prize-amount">
                <GoldCoin size={24} /> {formatNumber(winnerReward)} <small>COINS</small>
              </strong>
            </div>
            <div className="battle-difficulty-footer">
              <span className="battle-difficulty-fee"><GoldCoin size={14} /> Entry: <b>{formatNumber(entryFee)}</b></span>
              <span className={`battle-affordability ${!canAfford ? 'cannot-afford' : ''}`}>
                {!canAfford ? `Need ${formatNumber(entryFee - balance)} more` : 'Ready to play'}
              </span>
            </div>
          </button>
        )
      })}
    </section>
  )
}

function CardSelection({ ownedCards, selectedIds, onToggle, onAutoPick, onClear, onStart, canStart, starting }) {
  const [deckSearch, setDeckSearch] = useState('')
  const [deckSort, setDeckSort] = useState('power')

  const filteredOwnedCards = useMemo(() => {
    const query = deckSearch.trim().toLowerCase()
    const matches = ownedCards.filter((card) => `${card.name} ${card.series}`.toLowerCase().includes(query))
    return [...matches].sort((a, b) => {
      if (deckSort === 'rarity') {
        return ((rarityWeight[b.rarity] ?? 0) - (rarityWeight[a.rarity] ?? 0)) || a.name.localeCompare(b.name)
      }
      if (deckSort === 'power') {
        return (getCardTotalStats(b) - getCardTotalStats(a)) || a.name.localeCompare(b.name)
      }
      return a.name.localeCompare(b.name)
    })
  }, [ownedCards, deckSearch, deckSort])

  return (
    <section className="battle-selection-panel">
      <div className="battle-section-heading">
        <div><p className="eyebrow">BUILD YOUR BATTLE DECK</p><h2>Select exactly 3 cards</h2></div>
        <span className={`battle-selection-count ${selectedIds.length === 3 ? 'is-complete' : ''}`}>{selectedIds.length} / 3</span>
      </div>
      {ownedCards.length >= 3 && (
        <div className="battle-deck-toolbar">
          <label className="collection-search battle-deck-search">
            <Search size={14} />
            <input
              value={deckSearch}
              onChange={(event) => setDeckSearch(event.target.value)}
              placeholder="Filter owned cards…"
              aria-label="Filter owned cards for battle"
            />
            {deckSearch && (
              <button type="button" className="search-clear-button" onClick={() => setDeckSearch('')} aria-label="Clear deck search">
                <X size={13} />
              </button>
            )}
          </label>
          <div className="battle-deck-actions">
            <select value={deckSort} onChange={(event) => setDeckSort(event.target.value)} aria-label="Sort battle deck cards">
              <option value="power">Sort: Total Stats</option>
              <option value="rarity">Sort: Rarity</option>
              <option value="name">Sort: Name</option>
            </select>
            <button type="button" className="button-outline battle-autopick-button" onClick={onAutoPick}>
              <Wand2 size={13} /> Auto-pick top 3
            </button>
            {selectedIds.length > 0 && (
              <button type="button" className="button-outline battle-clear-button" onClick={onClear}>
                Clear
              </button>
            )}
          </div>
        </div>
      )}
      {ownedCards.length < 3 ? (
        <div className="battle-inline-message"><AlertTriangle size={17} /> You need at least 3 owned character cards before entering a match.</div>
      ) : filteredOwnedCards.length === 0 ? (
        <div className="battle-inline-message"><Search size={17} /> No owned cards match “{deckSearch}”.</div>
      ) : (
        <div className="battle-owned-grid">
          {filteredOwnedCards.map((card) => {
            const selected = selectedIds.includes(card.id)
            const unavailable = !selected && selectedIds.length === 3
            return (
              <button
                type="button"
                key={card.id}
                className={`battle-owned-card rarity-${card.rarity.toLowerCase()} ${selected ? 'is-selected' : ''}`}
                onClick={() => onToggle(card.id)}
                disabled={unavailable}
                aria-pressed={selected}
              >
                <img src={card.image} alt="" loading="lazy" />
                <span className="battle-owned-card-info"><strong>{card.name}</strong><small>{card.rarityName}</small></span>
                {selected && <span className="battle-owned-check"><Check size={14} /></span>}
              </button>
            )
          })}
        </div>
      )}
      <div className="battle-selected-deck" aria-live="polite">
        <strong>SELECTED DECK</strong>
        {selectedIds.length ? selectedIds.map((id, index) => {
          const card = ownedCards.find(({ id: cardId }) => cardId === id)
          return (
            <button
              type="button"
              className="battle-selected-chip"
              key={id}
              onClick={() => onToggle(id)}
              title={`Remove ${card?.name}`}
            >
              <span>{String(index + 1).padStart(2, '0')} · {card?.name}</span>
              <X size={11} />
            </button>
          )
        }) : <span className="battle-empty-selection">Choose 3 cards above or click Auto-pick top 3.</span>}
      </div>
      <button className="button-primary battle-start-button" type="button" onClick={onStart} disabled={!canStart || starting}>
        {starting ? <><LoaderCircle className="battle-spinner" size={17} /> CHARGING THE ARENA…</> : <>START BATTLE <ArrowRight size={17} /></>}
      </button>
    </section>
  )
}

function TossAnimation({ winner, realm = 'easy', onSkip }) {
  const [landed, setLanded] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setLanded(true), 1350)
    return () => window.clearTimeout(timer)
  }, [])

  const isPlayerWinner = winner === 'player'

  return (
    <div className="battle-toss-overlay" role="status" aria-live="assertive">
      <div className={`battle-toss-panel realm-${realm} ${landed ? 'is-landed' : 'is-flipping'}`}>
        <div className="battle-toss-rays" aria-hidden="true" />
        <p className="eyebrow">THE OPENING CLASH · COIN TOSS</p>

        <div className="battle-toss-combatants" aria-hidden="true">
          <span className={`toss-side is-player ${landed && isPlayerWinner ? 'is-chosen' : ''}`}>PLAYER</span>
          <span className="toss-divider">VS</span>
          <span className={`toss-side is-computer ${landed && !isPlayerWinner ? 'is-chosen' : ''}`}>COMPUTER</span>
        </div>

        <div className="battle-coin-stage">
          <div className="battle-coin-ring" aria-hidden="true" />
          <div className={`battle-coin-3d ${landed ? (isPlayerWinner ? 'land-player' : 'land-computer') : ''}`}>
            <div className="battle-coin-face is-front">
              <span>YOU</span>
              <small>PLAYER</small>
            </div>
            <div className="battle-coin-face is-back">
              <span>CPU</span>
              <small>RIVAL</small>
            </div>
          </div>
          {landed && <div className="battle-coin-shockwave" aria-hidden="true" />}
        </div>

        <h2>{landed ? (isPlayerWinner ? 'PLAYER STRIKES FIRST!' : 'COMPUTER STRIKES FIRST!') : 'TOSSING THE COIN…'}</h2>
        <p className={`battle-toss-verdict ${landed ? (isPlayerWinner ? 'is-player' : 'is-computer') : ''}`}>
          {landed
            ? (isPlayerWinner ? 'You win the toss — choose the first attribute!' : 'Computer wins the toss — brace for the opening move!')
            : 'Deciding who leads Round 01…'}
        </p>

        {onSkip && (
          <button type="button" className="button-outline battle-toss-skip" onClick={onSkip}>
            {landed ? 'Enter Arena' : 'Skip toss'} <ArrowRight size={13} />
          </button>
        )}
      </div>
    </div>
  )
}

function LastRoundRecap({ lastResult, title = 'LAST ROUND CLASH' }) {
  if (!lastResult?.playerCard || !lastResult?.computerCard) return null
  const playerArt = resolveBattleArtwork(lastResult.playerCard)
  const computerArt = resolveBattleArtwork(lastResult.computerCard)
  const playerSrc = playerArt?.image || lastResult.playerCard.image || ''
  const computerSrc = computerArt?.image || lastResult.computerCard.image || ''

  return (
    <div className="battle-last-round-recap">
      <div className="battle-last-round-header">
        <strong>{title} · ROUND {String(lastResult.round).padStart(2, '0')}</strong>
        <span>
          {lastResult.attributeLabel}: {formatNumber(lastResult.playerValue)} vs {formatNumber(lastResult.computerValue)}
          {lastResult.tied ? ' (TIE)' : lastResult.winner === 'player' ? ' · YOU WON' : ' · CPU WON'}
        </span>
      </div>
      <div className="battle-revealed-cards">
        <span className={lastResult.winner === 'player' ? 'is-winner' : lastResult.winner === 'computer' ? 'is-loser' : ''}>
          {playerSrc && <img src={playerSrc} alt={lastResult.playerCard.name} />}
          <div>
            <small>YOU</small>
            <strong>{lastResult.playerCard.name}</strong>
          </div>
        </span>
        <small>VS</small>
        <span className={lastResult.winner === 'computer' ? 'is-winner' : lastResult.winner === 'player' ? 'is-loser' : ''}>
          {computerSrc && <img src={computerSrc} alt={lastResult.computerCard.name} />}
          <div>
            <small>CPU</small>
            <strong>{lastResult.computerCard.name}</strong>
          </div>
        </span>
      </div>
    </div>
  )
}

function BattleArena({
  battle,
  working,
  revealResult,
  revealImageReady,
  onRevealImageReady,
  onSkipReveal,
  onChooseAttribute,
}) {
  const playerTurn = battle.challenger === 'player'
  const isRevealing = Boolean(revealResult)
  const displayedPlayerCard = isRevealing ? revealResult.playerCard : battle.playerActiveCard
  const displayedComputerCard = isRevealing ? revealResult.computerCard : null
  const activeStats = battle.playerActiveCard?.battleStats
  const bestPlayerStatValue = activeStats
    ? Math.max(...battleAttributes.map(({ id }) => Number(activeStats[id]) || 0))
    : -1

  const playerOutcome = isRevealing
    ? (revealResult.tied ? 'tie' : revealResult.winner === 'player' ? 'winner' : 'loser')
    : ''
  const computerOutcome = isRevealing
    ? (revealResult.tied ? 'tie' : revealResult.winner === 'computer' ? 'winner' : 'loser')
    : ''

  const meta = difficultyMeta[battle.difficulty] ?? difficultyMeta.easy

  return (
    <section className={`battle-arena realm-${battle.difficulty} ${isRevealing ? 'is-revealing' : ''}`}>
      <ArenaBackdrop realm={battle.difficulty} />
      <div className="battle-arena-content">
        <div className="battle-arena-topline">
          <span className="battle-round-label">
            ROUND {String(isRevealing ? revealResult.round : battle.roundNumber).padStart(2, '0')}
          </span>
          <span className="battle-difficulty-label">{meta.realm} · {battle.difficultyLabel}</span>
          <span className="battle-round-label">TOSS: {battle.tossWinner.toUpperCase()}</span>
        </div>
        <div className="battle-deck-counters">
          <div>
            <span>PLAYER DECK</span>
            <div className="battle-deck-pips" aria-hidden="true">
              {Array.from({ length: Math.min(battle.playerDeckCount, 6) }, (_, idx) => (
                <i key={idx} className="is-player" />
              ))}
            </div>
            <strong key={battle.playerDeckCount}><Swords size={17} /> {battle.playerDeckCount}</strong>
          </div>
          <span className="battle-counter-divider">VS</span>
          <div>
            <span>COMPUTER DECK</span>
            <div className="battle-deck-pips" aria-hidden="true">
              {Array.from({ length: Math.min(battle.computerDeckCount, 6) }, (_, idx) => (
                <i key={idx} className="is-computer" />
              ))}
            </div>
            <strong key={battle.computerDeckCount}><Swords size={17} /> {battle.computerDeckCount}</strong>
          </div>
        </div>
        <div className="battle-duel">
          <div className="battle-combatant">
            <span className="battle-combatant-label">{isRevealing ? 'PLAYER · PLAYED' : 'PLAYER · ACTIVE'}</span>
            <BattleCard card={displayedPlayerCard} side="player" outcome={playerOutcome} />
          </div>
          <div className="battle-vs-mark" aria-hidden="true"><span>VS</span></div>
          <div className="battle-combatant">
            <span className="battle-combatant-label">
              {isRevealing ? 'COMPUTER · REVEALED' : `COMPUTER · ${playerTurn ? 'HIDDEN' : 'THINKING'}`}
            </span>
            <BattleCard
              card={displayedComputerCard}
              hidden={!isRevealing}
              side="computer"
              outcome={computerOutcome}
              onImageReady={isRevealing ? onRevealImageReady : undefined}
            />
          </div>
        </div>

        {isRevealing ? (
          <div className="battle-reveal-banner" role="status" aria-live="polite">
            <div className="battle-reveal-banner-copy">
              <strong>
                {revealResult.suddenDeath
                  ? `${revealResult.winner === 'player' ? 'PLAYER' : 'COMPUTER'} WINS SUDDEN DEATH`
                  : revealResult.tied
                    ? 'TIE ROUND — CARDS RETURN TO DECKS'
                    : `${revealResult.winner === 'player' ? 'PLAYER' : 'COMPUTER'} WINS ROUND ${revealResult.round}`}
              </strong>
              <span>
                {revealResult.attributeLabel}: {formatNumber(revealResult.playerValue)} vs {formatNumber(revealResult.computerValue)}
                {revealResult.winner ? ` · ${revealResult.winner.toUpperCase()} DECK +1 CARD` : ''}
                {!revealImageReady ? ' · Loading computer card art…' : ''}
              </span>
            </div>
            <div className="battle-reveal-countdown">
              <button type="button" className="button-outline battle-skip-reveal" onClick={onSkipReveal}>
                Continue <ArrowRight size={13} />
              </button>
            </div>
          </div>
        ) : (
          <>
            {!playerTurn && (
              <AttributeTable stats={battle.playerActiveCard?.battleStats} title="YOUR ACTIVE CARD · ALL ATTRIBUTES (STRONGEST HIGHLIGHTED)" highlightBest />
            )}
            <LastRoundRecap lastResult={battle.lastResult} />
          </>
        )}

        {battle.status === 'active' && !isRevealing && (
          <div className={`battle-turn-panel ${playerTurn ? 'player-turn' : 'computer-turn'}`}>
            <div className="battle-turn-heading">
              <strong>{playerTurn ? 'YOUR CHALLENGE · PICK A STAT' : working === 'computer' ? 'COMPUTER IS THINKING' : 'COMPUTER CHALLENGE'}</strong>
              <span>{playerTurn ? 'Highest stat on your card is highlighted in gold.' : 'The computer uses only its active card and your visible active card.'}</span>
            </div>
            {playerTurn ? (
              <div className="battle-attribute-grid">
                {battleAttributes.map(({ id, label }) => {
                  const val = Number(activeStats?.[id]) || 0
                  const isBest = val > 0 && val === bestPlayerStatValue
                  return (
                    <button
                      type="button"
                      key={id}
                      className={isBest ? 'is-best-choice' : ''}
                      onClick={() => onChooseAttribute(id)}
                      disabled={Boolean(working)}
                    >
                      <span className="battle-attr-label">{label}</span>
                      <strong className="battle-attr-value">{formatNumber(val)}</strong>
                      {working === id ? <LoaderCircle className="battle-spinner" size={14} /> : <ArrowRight size={13} />}
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="battle-computer-status" role="status">
                {working === 'computer' ? <LoaderCircle className="battle-spinner" size={17} /> : <Sparkles size={17} />}
                <span>{working === 'computer' ? 'Calculating a server-side challenge…' : 'Computer turn is resolving securely…'}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function BattleFinalResult({ battle, onReturn }) {
  const won = battle.finalResult?.winner === 'player'
  const summary = battle.finalResult
  const specialBonus = Number(summary.specialBonusCoins ?? 0)
  const achievementBonus = Number(summary.achievementBonusCoins ?? 0)
  const totalCoinsEarned = (summary.coinsEarned ?? 0) + specialBonus + achievementBonus
  const confettiSparks = Array.from({ length: 14 }, (_, idx) => ({
    id: idx,
    left: `${(idx * 23 + 8) % 92}%`,
    delay: `${(idx % 5) * 0.25}s`,
    duration: `${2.2 + (idx % 4) * 0.5}s`,
  }))

  return (
    <section className={`battle-final-result ${won ? 'is-victory' : 'is-defeat'}`}>
      <div className="battle-final-atmosphere" aria-hidden="true">
        {won ? (
          <div className="battle-final-confetti">
            {confettiSparks.map((spark) => (
              <i
                key={spark.id}
                style={{
                  '--spark-left': spark.left,
                  '--spark-delay': spark.delay,
                  '--spark-duration': spark.duration,
                }}
              />
            ))}
          </div>
        ) : (
          <div className="battle-final-rain" />
        )}
      </div>

      <div className="battle-final-grid">
        <div className="battle-final-art-panel">
          <img
            src={won ? animeVictoryArt : animeDefeatArt}
            alt={won ? 'Ecstatic anime hero celebrating victory' : 'Defeated anime hero kneeling in twilight rain'}
          />
          <div className="battle-final-art-vignette" aria-hidden="true" />
          <div className="battle-final-quote-pill">
            {won ? <Sparkles size={13} /> : <RotateCcw size={13} />}
            <span>{won ? '“WE DID IT! UNSTOPPABLE SPIRIT!”' : '“NOT OVER YET… NEXT REMATCH!”'}</span>
          </div>
        </div>

        <div className="battle-final-body">
          <span className="battle-final-emblem">{won ? <Trophy size={28} /> : <Swords size={28} />}</span>
          <p className="eyebrow">MATCH COMPLETE · {battle.difficultyLabel.toUpperCase()}</p>
          <h2>{won ? 'VICTORY!' : 'DEFEAT'}</h2>
          <p className="battle-final-subtext">
            {won
              ? 'Your deck dominated the arena! Victory coins have been added to your vault.'
              : 'Your opponent captured the final card in the rain. Rise again stronger!'}
          </p>

          {specialBonus > 0 && (
            <div className="battle-special-bonus-banner" role="status">
              <Sparkles size={17} />
              <div>
                <strong>{summary.specialBonusLabel || 'DAY 1 FIRST MATCH SPECIAL BONUS'}</strong>
                <span>+{formatNumber(specialBonus)} bonus coins credited to your wallet!</span>
              </div>
            </div>
          )}
          {achievementBonus > 0 && (
            <div className="battle-special-bonus-banner is-achievement" role="status">
              <Trophy size={17} />
              <div>
                <strong>{summary.achievementLabel || '10 MATCHES ACHIEVEMENT UNLOCKED'}</strong>
                <span>+{formatNumber(achievementBonus)} achievement bonus coins credited to your wallet!</span>
              </div>
            </div>
          )}

          <div className="battle-final-stats">
            <div><span>ROUNDS</span><strong>{summary.roundsPlayed}</strong></div>
            <div>
              <span>COINS EARNED</span>
              <strong className="coin-inline-value"><GoldCoin size={16} /> +{formatNumber(totalCoinsEarned)}</strong>
            </div>
            <div><span>YOUR CARDS</span><strong>{summary.playerFinalDeckCount}</strong></div>
            <div><span>CPU CARDS</span><strong>{summary.computerFinalDeckCount}</strong></div>
          </div>

          <LastRoundRecap lastResult={battle.lastResult} title="FINAL CLASH" />

          <button type="button" className="button-primary battle-final-cta" onClick={onReturn}>
            {won ? 'PLAY NEXT MATCH' : 'REMATCH IN ARENA'} <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </section>
  )
}

function MatchHistory({ matches }) {
  if (!matches.length) return null
  return (
    <section className="battle-history">
      <div className="battle-history-heading"><h2>Recent battles</h2><span>SERVER-SAVED MATCH HISTORY</span></div>
      <div className="battle-history-list">
        {matches.map((match) => (
          <div className="battle-history-row" key={match.matchId}>
            <span className={`battle-history-outcome ${match.winner === 'player' ? 'is-win' : match.winner === 'computer' ? 'is-loss' : ''}`}>
              {match.status === 'active' ? 'LIVE' : match.winner === 'player' ? 'WIN' : 'LOSS'}
            </span>
            <strong>{match.difficultyLabel}</strong>
            <span>{match.roundsPlayed} rounds</span>
            <span>{formatNumber(match.coinsEarned)} <GoldCoin size={15} /></span>
          </div>
        ))}
      </div>
    </section>
  )
}

export function ComputerBattle({
  balance,
  ownedCards,
  totalMatches = 0,
  onPlayerDataChange,
  onBattleStateChange,
  settings,
  onOpenSettings,
}) {
  const defaultDifficulty = settings?.defaultBattleDifficulty || 'easy'
  const skipToss = Boolean(settings?.skipTossAnimation || settings?.reducedMotion)
  const soundEnabled = settings?.soundEffects ?? true

  const [difficulty, setDifficulty] = useState(defaultDifficulty)
  const [selectedIds, setSelectedIds] = useState([])
  const [battle, setBattle] = useState(null)
  const [matches, setMatches] = useState([])
  const [working, setWorking] = useState('')
  const [tossAnimating, setTossAnimating] = useState(false)
  const [revealResult, setRevealResult] = useState(null)
  const [revealImageReady, setRevealImageReady] = useState(false)
  const [serverReady, setServerReady] = useState(null)
  const [loadingMatch, setLoadingMatch] = useState(true)
  const [error, setError] = useState('')
  const actionLock = useRef(false)
  const revealDurationMs = settings?.reducedMotion ? 1500 : 3200

  useEffect(() => {
    if (!battle) setDifficulty(defaultDifficulty)
  }, [defaultDifficulty, battle])

  const isInActiveMatch = Boolean(battle && (battle.status === 'active' || revealResult))
  useEffect(() => {
    onBattleStateChange?.(isInActiveMatch)
  }, [isInActiveMatch, onBattleStateChange])

  useEffect(() => () => {
    onBattleStateChange?.(false)
  }, [onBattleStateChange])

  const loadBattleData = useCallback(async () => {
    setLoadingMatch(true)
    setError('')
    try {
      const activeResponse = await getActiveComputerBattle()
      setBattle(activeResponse.battle)
      setServerReady(true)
      const historyResponse = await getComputerBattleHistory()
      setMatches(historyResponse.matches ?? [])
    } catch (loadError) {
      setError(getErrorMessage(loadError))
      setServerReady(false)
    } finally {
      setLoadingMatch(false)
    }
  }, [])

  useEffect(() => {
    loadBattleData()
  }, [loadBattleData])

  useEffect(() => {
    if (!tossAnimating) return undefined
    const timer = window.setTimeout(() => setTossAnimating(false), 2900)
    return () => window.clearTimeout(timer)
  }, [tossAnimating])

  useEffect(() => {
    setRevealImageReady(false)
  }, [revealResult?.round, revealResult?.computerCard?.id])

  useEffect(() => {
    if (!revealResult) return undefined
    // Wait until the computer card image has loaded from Vercel/CDN before counting down 3s.
    // Safety cap of 12s ensures a slow/offline image never freezes the battle flow.
    const waitMs = revealImageReady ? revealDurationMs : 12000
    const timer = window.setTimeout(() => {
      setRevealResult(null)
    }, waitMs)
    return () => {
      window.clearTimeout(timer)
    }
  }, [revealResult, revealImageReady, revealDurationMs])

  const runComputerTurn = useCallback(async () => {
    if (!battle?.matchId || actionLock.current) return
    actionLock.current = true
    setWorking('computer')
    setError('')
    try {
      const response = await advanceComputerBattle({
        matchId: battle.matchId,
        requestId: createRequestId(),
      })
      setBattle(response.battle)
      if (response.battle.lastResult) {
        setRevealResult(response.battle.lastResult)
      }
      if (response.battle.status === 'completed') {
        playSoundEffect(response.battle.finalResult?.winner === 'player' ? 'win' : 'error', soundEnabled)
        await onPlayerDataChange?.()
      } else {
        playSoundEffect('round', soundEnabled)
      }
    } catch (actionError) {
      setError(getErrorMessage(actionError))
      playSoundEffect('error', soundEnabled)
    } finally {
      actionLock.current = false
      setWorking('')
    }
  }, [battle?.matchId, onPlayerDataChange, soundEnabled])

  useEffect(() => {
    if (!battle || battle.status !== 'active' || battle.challenger !== 'computer'
      || tossAnimating || revealResult || working) return undefined
    const delay = settings?.reducedMotion ? 1200 : 2600
    const timer = window.setTimeout(runComputerTurn, delay)
    return () => window.clearTimeout(timer)
  }, [battle, runComputerTurn, tossAnimating, revealResult, working, settings?.reducedMotion])

  const toggleCard = (cardId) => {
    playSoundEffect('click', soundEnabled)
    setSelectedIds((current) => current.includes(cardId)
      ? current.filter((id) => id !== cardId)
      : current.length < 3 ? [...current, cardId] : current)
  }

  const autoPickTopCards = () => {
    const topThree = [...ownedCards]
      .sort((a, b) => (getCardTotalStats(b) - getCardTotalStats(a)) || ((rarityWeight[b.rarity] ?? 0) - (rarityWeight[a.rarity] ?? 0)))
      .slice(0, 3)
      .map((card) => card.id)
    setSelectedIds(topThree)
    playSoundEffect('click', soundEnabled)
  }

  const clearSelectedCards = () => {
    setSelectedIds([])
    playSoundEffect('click', soundEnabled)
  }

  const beginBattle = async () => {
    if (serverReady !== true || selectedIds.length !== 3 || actionLock.current) return
    actionLock.current = true
    setWorking('start')
    setError('')
    let started = false
    try {
      const response = await startComputerBattle({
        difficulty,
        selectedCardIds: selectedIds,
        requestId: createRequestId(),
      })
      setBattle(response.battle)
      setSelectedIds([])
      setTossAnimating(!skipToss)
      playSoundEffect('round', soundEnabled)
      await onPlayerDataChange?.()
      started = true
    } catch (startError) {
      setError(getErrorMessage(startError))
      playSoundEffect('error', soundEnabled)
    } finally {
      actionLock.current = false
      setWorking('')
    }
    if (!started) return
    try {
      const historyResponse = await getComputerBattleHistory()
      setMatches(historyResponse.matches ?? [])
    } catch (historyError) {
      setError(`Battle started, but match history could not refresh: ${getErrorMessage(historyError)}`)
    }
  }

  const challenge = async (attribute) => {
    if (!battle?.matchId || actionLock.current) return
    actionLock.current = true
    setWorking(attribute)
    setError('')
    try {
      const response = await chooseComputerBattleAttribute({
        matchId: battle.matchId,
        attribute,
        requestId: createRequestId(),
      })
      setBattle(response.battle)
      if (response.battle.lastResult) {
        setRevealResult(response.battle.lastResult)
      }
      if (response.battle.status === 'completed') {
        playSoundEffect(response.battle.finalResult?.winner === 'player' ? 'win' : 'error', soundEnabled)
        await onPlayerDataChange?.()
      } else {
        playSoundEffect('round', soundEnabled)
      }
    } catch (actionError) {
      setError(getErrorMessage(actionError))
      playSoundEffect('error', soundEnabled)
    } finally {
      actionLock.current = false
      setWorking('')
    }
  }

  const returnToSelection = async () => {
    setBattle(null)
    setRevealResult(null)
    setSelectedIds([])
    setError('')
    try {
      const historyResponse = await getComputerBattleHistory()
      setMatches(historyResponse.matches ?? [])
    } catch (historyError) {
      setError(getErrorMessage(historyError))
    }
  }

  const canStart = serverReady === true && selectedIds.length === 3
    && ownedCards.length >= 3 && balance >= computerBattleDifficulties[difficulty].entryFee

  const activeRealm = battle?.difficulty ?? difficulty

  return (
    <div className={`game-page-shell computer-battle-page arena-shell-${activeRealm}`}>
      <div className="battle-page-heading">
        <div>
          <p className="eyebrow">TRUMPVERSE · SINGLE PLAYER</p>
          <h1>Play vs Computer</h1>
          <p>Choose your realm, build your 3-card deck, and battle for coin prizes.</p>
        </div>
        <div className="battle-heading-actions">
          {onOpenSettings && (
            <button type="button" className="button-outline battle-settings-button" onClick={onOpenSettings}>
              <SlidersHorizontal size={14} /> Battle prefs
            </button>
          )}
          <div className="battle-wallet"><GoldCoin size={19} /><span>{formatNumber(balance)}</span><small>COINS</small></div>
        </div>
      </div>

      {error && (
        <div className={`battle-alert ${serverReady === false ? 'is-warning' : ''}`} role="alert">
          <AlertTriangle size={18} />
          <span>{error}</span>
          {serverReady === false && <button type="button" onClick={loadBattleData}><RotateCcw size={14} /> Retry</button>}
        </div>
      )}

      {loadingMatch ? (
        <div className="battle-loading"><LoaderCircle className="battle-spinner" size={20} /> Checking for an active server match…</div>
      ) : battle ? (
        <>
          {battle.status === 'completed' && !revealResult
            ? <BattleFinalResult battle={battle} onReturn={returnToSelection} />
            : (
              <BattleArena
                battle={battle}
                working={working}
                revealResult={revealResult}
                revealImageReady={revealImageReady}
                onRevealImageReady={() => setRevealImageReady(true)}
                onSkipReveal={() => {
                  setRevealResult(null)
                }}
                onChooseAttribute={challenge}
              />
            )}
          {battle.status === 'active' && <p className="battle-resume-note"><Shield size={14} /> Match state and the hidden computer deck are secured in D1. Refreshing resumes this battle.</p>}
        </>
      ) : (
        <>
          <section className={`battle-intro-panel realm-${activeRealm}`}>
            <ArenaBackdrop realm={activeRealm} />
            <div className="battle-intro-content">
              <div>
                <span className="battle-intro-icon"><Swords size={23} /></span>
                <div>
                  <h2>{(difficultyMeta[activeRealm] ?? difficultyMeta.easy).realm}</h2>
                  <p>Entry fees are charged only when D1 confirms match start. Rewards are paid automatically on a verified victory.</p>
                </div>
              </div>
              <span className="battle-intro-proof"><Shield size={15} /> SERVER-AUTHORITATIVE MATCHES</span>
            </div>
          </section>
          {totalMatches === 0 && (
            <div className="battle-first-day-bonus-callout" role="note">
              <Sparkles size={16} />
              <span>
                <strong>DAY 1 SPECIAL BONUS:</strong> Finish your 1st match today to earn an extra{' '}
                <b>+{formatNumber(dayOneFirstMatchBonusCoins)} bonus coins</b>!
              </span>
            </div>
          )}
          <div className="battle-milestone-strip" role="note">
            <Trophy size={15} />
            <span>
              <strong>ACHIEVEMENT MILESTONE:</strong> {totalMatches % matchMilestoneInterval} / {matchMilestoneInterval} matches toward your next{' '}
              <b>+{formatNumber(matchMilestoneRewardCoins)} coins</b>
            </span>
            <div className="battle-milestone-bar" aria-hidden="true">
              <span style={{ width: `${((totalMatches % matchMilestoneInterval) / matchMilestoneInterval) * 100}%` }} />
            </div>
          </div>
          <div className="battle-step-label"><span>01</span> CHOOSE YOUR REALM & DIFFICULTY</div>
          <DifficultyPicker selected={difficulty} onSelect={setDifficulty} balance={balance} />
          <div className="battle-step-label"><span>02</span> BUILD YOUR DECK</div>
          <CardSelection
            ownedCards={ownedCards}
            selectedIds={selectedIds}
            onToggle={toggleCard}
            onAutoPick={autoPickTopCards}
            onClear={clearSelectedCards}
            onStart={beginBattle}
            canStart={canStart}
            starting={working === 'start'}
          />
          {serverReady === false && (
            <div className="battle-backend-note">
              <AlertTriangle size={17} />
              <span>Real battles are unavailable until VITE_GAME_API_URL points to a deployed Cloudflare Worker with its D1 database configured. No local or simulated battle will run.</span>
            </div>
          )}
          <MatchHistory matches={matches} />
        </>
      )}
      {tossAnimating && battle && (
        <TossAnimation
          winner={battle.tossWinner}
          realm={battle.difficulty}
          onSkip={() => setTossAnimating(false)}
        />
      )}
    </div>
  )
}
