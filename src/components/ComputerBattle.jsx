import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Coins,
  LoaderCircle,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react'
import {
  battleAttributes,
  computerBattleDifficulties,
} from '../../functions/shared/computerBattle.js'
import { cards } from '../data/cards.js'
import {
  advanceComputerBattle,
  chooseComputerBattleAttribute,
  getActiveComputerBattle,
  getComputerBattleHistory,
  startComputerBattle,
} from '../services/computerBattles.js'

const formatNumber = (value) => new Intl.NumberFormat('en-US').format(value ?? 0)
const createRequestId = () => globalThis.crypto.randomUUID()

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

function BattleCard({ card, hidden = false, side }) {
  const artwork = useMemo(() => cards.find(({ id }) => id === card?.id), [card?.id])

  return (
    <div className={`battle-card rarity-${(card?.rarity ?? 'C').toLowerCase()} ${hidden ? 'is-concealed' : ''} battle-card-${side}`}>
      {hidden ? (
        <div className="battle-card-back" aria-label="Computer card hidden until played">
          <span className="battle-card-sigil"><Shield size={25} /></span>
          <strong>SEALED</strong>
          <small>COMPUTER CARD</small>
        </div>
      ) : (
        <>
          {artwork && <img src={artwork.image} alt={`${card.name} original character card`} />}
          <div className="battle-card-caption">
            <span>{card?.rarityName ?? artwork?.rarityName ?? 'CHARACTER'}</span>
            <strong>{card?.name ?? artwork?.name ?? 'Unknown card'}</strong>
          </div>
        </>
      )}
    </div>
  )
}

function AttributeTable({ stats, title }) {
  if (!stats) return null
  return (
    <div className="battle-attribute-table">
      <strong>{title}</strong>
      <dl>
        {battleAttributes.map(({ id, label }) => (
          <div key={id}><dt>{label}</dt><dd>{formatNumber(stats[id])}</dd></div>
        ))}
      </dl>
    </div>
  )
}

function DifficultyPicker({ selected, onSelect, balance }) {
  return (
    <section className="battle-difficulties" aria-label="Choose battle difficulty">
      {Object.values(computerBattleDifficulties).map(({ id, label, entryFee, winnerReward }) => (
        <button
          key={id}
          type="button"
          className={`battle-difficulty-card difficulty-${id} ${selected === id ? 'is-selected' : ''}`}
          onClick={() => onSelect(id)}
          aria-pressed={selected === id}
        >
          <span className="battle-difficulty-top"><Swords size={16} /> {label}</span>
          <span className="battle-difficulty-fee"><Coins size={16} /> {formatNumber(entryFee)} <small>ENTRY</small></span>
          <span className="battle-difficulty-reward"><Trophy size={15} /> {formatNumber(winnerReward)} <small>WIN REWARD</small></span>
          <span className={`battle-affordability ${balance < entryFee ? 'cannot-afford' : ''}`}>
            {balance < entryFee ? 'INSUFFICIENT COINS' : 'ENTRY AVAILABLE'}
          </span>
        </button>
      ))}
    </section>
  )
}

function CardSelection({ ownedCards, selectedIds, onToggle, onStart, canStart, starting }) {
  return (
    <section className="battle-selection-panel">
      <div className="battle-section-heading">
        <div><p className="eyebrow">BUILD YOUR BATTLE DECK</p><h2>Select exactly 3 cards</h2></div>
        <span className={`battle-selection-count ${selectedIds.length === 3 ? 'is-complete' : ''}`}>{selectedIds.length} / 3</span>
      </div>
      {ownedCards.length < 3 ? (
        <div className="battle-inline-message"><AlertTriangle size={17} /> You need at least 3 owned character cards before entering a match.</div>
      ) : (
        <div className="battle-owned-grid">
          {ownedCards.map((card) => {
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
          return <span key={id}>{String(index + 1).padStart(2, '0')} · {card?.name}</span>
        }) : <span className="battle-empty-selection">Choose cards from your collection above.</span>}
      </div>
      <button className="button-primary battle-start-button" type="button" onClick={onStart} disabled={!canStart || starting}>
        {starting ? <><LoaderCircle className="battle-spinner" size={17} /> CHARGING THE ARENA…</> : <>START BATTLE <ArrowRight size={17} /></>}
      </button>
    </section>
  )
}

function TossAnimation({ winner }) {
  return (
    <div className="battle-toss-overlay" role="status" aria-live="assertive">
      <div className="battle-toss-panel">
        <p className="eyebrow">THE FIRST CHALLENGE</p>
        <div className="battle-coin"><span>VS</span></div>
        <h2>COIN TOSS</h2>
        <p>{winner === 'player' ? 'PLAYER' : 'COMPUTER'} WINS THE TOSS</p>
      </div>
    </div>
  )
}

function RoundResult({ result }) {
  if (!result) return null
  const playerArtwork = cards.find(({ id }) => id === result.playerCard?.id)
  const computerArtwork = cards.find(({ id }) => id === result.computerCard?.id)
  const winnerClass = result.winner
  const winnerLabel = result.suddenDeath
    ? `${result.winner === 'player' ? 'PLAYER' : 'COMPUTER'} WINS SUDDEN DEATH`
    : result.tied
      ? 'TIE — CARDS RETURN TO THE DECK'
      : `${result.winner === 'player' ? 'PLAYER' : 'COMPUTER'} WINS THE ROUND`

  return (
    <section className={`battle-round-result ${result.winner ? `winner-${result.winner}` : 'is-tie'}`} aria-live="polite">
      <div className="battle-result-heading"><Sparkles size={16} /><strong>{winnerLabel}</strong></div>
      <div className="battle-revealed-cards">
        <span className={winnerClass === 'player' ? 'is-winner' : winnerClass === 'computer' ? 'is-loser' : ''}>
          {playerArtwork && <img src={playerArtwork.image} alt="" />}
          <strong>{result.playerCard?.name}</strong>
        </span>
        <small>VS</small>
        <span className={winnerClass === 'computer' ? 'is-winner' : winnerClass === 'player' ? 'is-loser' : ''}>
          {computerArtwork && <img src={computerArtwork.image} alt="" />}
          <strong>{result.computerCard?.name}</strong>
        </span>
      </div>
      <div className="battle-result-compare">
        <span>{result.playerCard?.name} <b>{formatNumber(result.playerValue)}</b></span>
        <small>{result.attributeLabel}</small>
        <span>{result.computerCard?.name} <b>{formatNumber(result.computerValue)}</b></span>
      </div>
      {result.winner && (
        <div className={`battle-transfer-flow transfer-${result.winner}`}>
          <span>{result.playerCard?.name}</span>
          <span>{result.computerCard?.name}</span>
          {result.winner === 'computer' && <ArrowRight size={14} />}
          <strong>{result.winner.toUpperCase()} DECK +1 CARD</strong>
          {result.winner === 'player' && <ArrowRight size={14} />}
        </div>
      )}
      {result.suddenDeath && <small className="battle-tiebreak-note">Eight consecutive ties reached the safeguard; the server resolved sudden death.</small>}
      <details className="battle-revealed-stats">
        <summary>View revealed card attributes</summary>
        <div>
          <AttributeTable stats={result.playerCard?.battleStats} title={`PLAYER · ${result.playerCard?.name}`} />
          <AttributeTable stats={result.computerCard?.battleStats} title={`COMPUTER · ${result.computerCard?.name}`} />
        </div>
      </details>
    </section>
  )
}

function BattleArena({ battle, working, onChooseAttribute }) {
  const playerTurn = battle.challenger === 'player'
  return (
    <section className="battle-arena">
      <div className="battle-arena-topline">
        <span className="battle-round-label">ROUND {String(battle.roundNumber).padStart(2, '0')}</span>
        <span className="battle-difficulty-label">{battle.difficultyLabel} MODE</span>
        <span className="battle-round-label">TOSS: {battle.tossWinner.toUpperCase()}</span>
      </div>
      <div className="battle-deck-counters">
        <div><span>PLAYER DECK</span>        <strong key={battle.playerDeckCount}><Swords size={17} /> {battle.playerDeckCount}</strong></div>
        <span className="battle-counter-divider">VS</span>
        <div><span>COMPUTER DECK</span>        <strong key={battle.computerDeckCount}><Swords size={17} /> {battle.computerDeckCount}</strong></div>
      </div>
      <div className="battle-duel">
        <div className="battle-combatant">
          <span className="battle-combatant-label">PLAYER · ACTIVE</span>
          <BattleCard card={battle.playerActiveCard} side="player" />
        </div>
        <div className="battle-vs-mark" aria-hidden="true">VS</div>
        <div className="battle-combatant">
          <span className="battle-combatant-label">COMPUTER · {playerTurn ? 'HIDDEN' : 'THINKING'}</span>
          <BattleCard hidden side="computer" />
        </div>
      </div>
      <AttributeTable stats={battle.playerActiveCard?.battleStats} title="YOUR ACTIVE CARD · ALL ATTRIBUTES" />
      <RoundResult key={battle.lastResult?.round ?? 'none'} result={battle.lastResult} />
      {battle.status === 'active' && (
        <div className={`battle-turn-panel ${playerTurn ? 'player-turn' : 'computer-turn'}`}>
          <div className="battle-turn-heading">
            <strong>{playerTurn ? 'YOUR CHALLENGE' : working === 'computer' ? 'COMPUTER IS THINKING' : 'COMPUTER CHALLENGE'}</strong>
            <span>{playerTurn ? 'Choose one attribute for the active cards.' : 'The computer uses only its active card and your visible active card.'}</span>
          </div>
          {playerTurn ? (
            <div className="battle-attribute-grid">
              {battleAttributes.map(({ id, label }) => (
                <button
                  type="button"
                  key={id}
                  onClick={() => onChooseAttribute(id)}
                  disabled={Boolean(working)}
                >
                  {working === id ? <LoaderCircle className="battle-spinner" size={15} /> : label}
                  {working !== id && <ArrowRight size={13} />}
                </button>
              ))}
            </div>
          ) : (
            <div className="battle-computer-status" role="status">
              {working === 'computer' ? <LoaderCircle className="battle-spinner" size={17} /> : <Sparkles size={17} />}
              <span>{working === 'computer' ? 'Calculating a server-side challenge…' : 'Computer turn is resolving securely…'}</span>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function BattleFinalResult({ battle, onReturn }) {
  const won = battle.finalResult?.winner === 'player'
  const summary = battle.finalResult
  return (
    <section className={`battle-final-result ${won ? 'is-victory' : 'is-defeat'}`}>
      <span className="battle-final-emblem">{won ? <Trophy size={33} /> : <Swords size={33} />}</span>
      <p className="eyebrow">MATCH COMPLETE · {battle.difficultyLabel.toUpperCase()}</p>
      <h2>{won ? 'VICTORY!' : 'DEFEAT'}</h2>
      <p>{won ? 'Your deck claimed the arena.' : 'The computer captured the final card. Your entry fee was not refunded.'}</p>
      <div className="battle-final-stats">
        <div><span>ROUNDS</span><strong>{summary.roundsPlayed}</strong></div>
        <div><span>COINS EARNED</span><strong>{formatNumber(summary.coinsEarned)}</strong></div>
        <div><span>PLAYER DECK</span><strong>{summary.playerFinalDeckCount}</strong></div>
        <div><span>COMPUTER DECK</span><strong>{summary.computerFinalDeckCount}</strong></div>
      </div>
      <button type="button" className="button-primary" onClick={onReturn}>BACK TO ARENA <ArrowRight size={16} /></button>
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
            <span>{formatNumber(match.coinsEarned)} <Coins size={13} /></span>
          </div>
        ))}
      </div>
    </section>
  )
}

export function ComputerBattle({ balance, ownedCards, onPlayerDataChange }) {
  const [difficulty, setDifficulty] = useState('easy')
  const [selectedIds, setSelectedIds] = useState([])
  const [battle, setBattle] = useState(null)
  const [matches, setMatches] = useState([])
  const [working, setWorking] = useState('')
  const [tossAnimating, setTossAnimating] = useState(false)
  const [serverReady, setServerReady] = useState(null)
  const [loadingMatch, setLoadingMatch] = useState(true)
  const [error, setError] = useState('')
  const actionLock = useRef(false)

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
    const timer = window.setTimeout(() => setTossAnimating(false), 2300)
    return () => window.clearTimeout(timer)
  }, [tossAnimating])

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
      if (response.battle.status === 'completed') await onPlayerDataChange?.()
    } catch (actionError) {
      setError(getErrorMessage(actionError))
    } finally {
      actionLock.current = false
      setWorking('')
    }
  }, [battle?.matchId, onPlayerDataChange])

  useEffect(() => {
    if (!battle || battle.status !== 'active' || battle.challenger !== 'computer'
      || tossAnimating || working) return undefined
    const delay = battle.lastResult ? 1900 : 650
    const timer = window.setTimeout(runComputerTurn, delay)
    return () => window.clearTimeout(timer)
  }, [battle, runComputerTurn, tossAnimating, working])

  const toggleCard = (cardId) => {
    setSelectedIds((current) => current.includes(cardId)
      ? current.filter((id) => id !== cardId)
      : current.length < 3 ? [...current, cardId] : current)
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
      setTossAnimating(true)
      await onPlayerDataChange?.()
      started = true
    } catch (startError) {
      setError(getErrorMessage(startError))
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
      if (response.battle.status === 'completed') await onPlayerDataChange?.()
    } catch (actionError) {
      setError(getErrorMessage(actionError))
    } finally {
      actionLock.current = false
      setWorking('')
    }
  }

  const returnToSelection = async () => {
    setBattle(null)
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

  return (
    <div className="game-page-shell computer-battle-page">
      <div className="battle-page-heading">
        <div><p className="eyebrow">TRUMPVERSE · SINGLE PLAYER</p><h1>Play vs Computer</h1><p>Choose your difficulty, build your deck, and fight for the arena.</p></div>
        <div className="battle-wallet"><Coins size={17} /><span>{formatNumber(balance)}</span><small>COINS</small></div>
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
          {battle.status === 'completed'
            ? <BattleFinalResult battle={battle} onReturn={returnToSelection} />
            : <BattleArena battle={battle} working={working} onChooseAttribute={challenge} />}
          {battle.status === 'active' && <p className="battle-resume-note"><Shield size={14} /> Match state and the hidden computer deck are secured in D1. Refreshing resumes this battle.</p>}
        </>
      ) : (
        <>
          <section className="battle-intro-panel">
            <div><span className="battle-intro-icon"><Swords size={23} /></span><div><h2>Enter the arena</h2><p>Entry fees are charged only when D1 confirms the match start. Rewards are paid only for a server-verified victory.</p></div></div>
            <span className="battle-intro-proof"><Shield size={15} /> SERVER-AUTHORITATIVE MATCHES</span>
          </section>
          <div className="battle-step-label"><span>01</span> CHOOSE DIFFICULTY</div>
          <DifficultyPicker selected={difficulty} onSelect={setDifficulty} balance={balance} />
          <div className="battle-step-label"><span>02</span> BUILD YOUR DECK</div>
          <CardSelection
            ownedCards={ownedCards}
            selectedIds={selectedIds}
            onToggle={toggleCard}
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
      {tossAnimating && battle && <TossAnimation winner={battle.tossWinner} />}
    </div>
  )
}
