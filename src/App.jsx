import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Check,
  ChevronRight,
  Coins,
  Compass,
  Crown,
  Dices,
  Eye,
  EyeOff,
  Flame,
  Gem,
  Gift,
  Layers3,
  LockKeyhole,
  Mail,
  Medal,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Swords,
  Trophy,
  UserRound,
  Wallet,
  X,
  Zap,
} from 'lucide-react'
import {
  onAuthStateChanged,
  signOut,
} from 'firebase/auth'
import { CardPreview } from './components/CardPreview.jsx'
import { CardTile } from './components/CardTile.jsx'
import { ComputerBattle } from './components/ComputerBattle.jsx'
import { GoldCoin } from './components/GoldCoin.jsx'
import { SettingsModal } from './components/SettingsModal.jsx'
import { ComicBackdrop } from './components/ComicBackdrop.jsx'
import { HomeNavigation, MobileBottomNav, SiteHeader } from './components/SiteHeader.jsx'
import brandLogo from './assets/brand-logo.png'
import { cards } from './data/cards.js'
import {
  buildAchievementStats,
  evaluateCoinAchievements,
} from '../functions/shared/achievements.js'
import { auth, isFirebaseConfigured } from './firebase.js'
import { usePlayerData } from './hooks/usePlayerData.js'
import { ACCENT_PRESETS, useSettings } from './hooks/useSettings.js'
import { ensurePlayerProfile } from './services/playerProfile.js'
import { callGameFunction } from './services/gameFunctions.js'
import { stopPianoMusic, syncPianoMusic, unlockPianoMusic } from './utils/pianoMusic.js'
import { playSoundEffect } from './utils/soundEffects.js'
import {
  registerWithEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from './services/auth.js'

const rarities = [
  { id: 'All', name: 'All cards', short: 'ALL' },
  { id: 'C', name: 'Common', short: 'C' },
  { id: 'B', name: 'Rare', short: 'B' },
  { id: 'A', name: 'Unique', short: 'A' },
  { id: 'S', name: 'Mythical', short: 'S' },
]

const shopRarities = ['S', 'A', 'B']
const formatNumber = (value) => new Intl.NumberFormat('en-US').format(value ?? 0)
const formatDate = (value) => {
  if (!value) return '—'
  const date = typeof value.toDate === 'function' ? value.toDate() : new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}
const formatDateTime = (value) => {
  if (!value) return 'Pending'
  const date = typeof value.toDate === 'function' ? value.toDate() : new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Pending'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
const newRequestId = () => globalThis.crypto.randomUUID()

function friendlyError(error) {
  const message = error?.message || 'Something went wrong. Please try again.'
  const code = error?.code?.split('/').pop()

  if (message.includes('Not Enough Coins!')) return 'Not Enough Coins!'
  if (message.includes('You Already Own This Card!')) return 'You Already Own This Card!'
  if (message.includes('That username is already taken.')) return 'That username is already taken.'
  if (code === 'email-already-in-use') return 'An account already uses this email.'
  if (code === 'invalid-email') return 'Enter a valid email address.'
  if (code === 'weak-password') return 'Choose a password with at least 6 characters.'
  if (code === 'popup-closed-by-user' || code === 'cancelled-popup-request') return 'Google sign-in was cancelled.'
  if (code === 'popup-blocked') return 'Your browser blocked the Google sign-in popup. Allow popups and try again.'
  if (code === 'unauthorized-domain') return 'This domain is not authorized for Firebase Authentication.'
  if (code === 'operation-not-allowed') return 'This sign-in method is disabled in Firebase Authentication. Enable Email/Password or Google in the Firebase Console.'
  if (code === 'invalid-credential' || code === 'user-not-found' || code === 'wrong-password') return 'Email or password is incorrect.'
  if (code === 'network-request-failed') return 'Firebase is unavailable. Check your connection and try again.'
  if (code === 'unavailable') return 'The D1 game service is unavailable. Check the Worker URL and its database deployment.'
  if (code === 'not-found') return 'The game action was not found on the Cloudflare Worker. Check the Worker deployment.'
  if (code === 'internal') return 'The D1 game service failed. Check the Worker deployment and try again.'
  if (code === 'permission-denied') return 'The game service rejected this request. Check the Worker origin configuration.'
  if (code === 'failed-precondition' && message.includes('Coins')) return 'Not Enough Coins!'
  return message
}

function PageHeading({ eyebrow, title, description, action }) {
  return (
    <div className="game-page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {description && <p className="game-page-description">{description}</p>}
      </div>
      {action}
    </div>
  )
}

function LoadingScreen({ message = 'Connecting to your game account…' }) {
  return (
    <main className="account-screen">
      <div className="account-panel loading-panel" role="status">
        <img className="account-logo-img" src={brandLogo} alt="Anime Trump Card logo" />
        <span className="loading-spinner" />
        <h1>{message}</h1>
      </div>
    </main>
  )
}

function FirebaseSetupScreen() {
  return (
    <main className="account-screen">
      <section className="account-panel config-panel">
        <span className="account-emblem"><ShieldCheck size={22} /></span>
        <p className="eyebrow">FIREBASE SETUP</p>
        <h1>Connect your game project</h1>
        <p className="account-subtitle">Firebase is not configured in this environment. Copy <code>.env.example</code> to <code>.env.local</code>, fill in the Firebase Web App values, then restart Vite.</p>
        <div className="account-security-note"><LockKeyhole size={17} /><span>Use the Firebase Web App configuration only. Never put an Admin service-account key in this website.</span></div>
      </section>
    </main>
  )
}

function FloatingCardBackground() {
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 680px)').matches)

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 680px)')
    const updateCardCount = (event) => setIsMobile(event.matches)
    mobileQuery.addEventListener('change', updateCardCount)
    return () => mobileQuery.removeEventListener('change', updateCardCount)
  }, [])

  const featuredCards = cards.slice(0, isMobile ? 5 : 8)

  return (
    <div className="auth-atmosphere" aria-hidden="true">
      <div className="auth-energy auth-energy-purple" />
      <div className="auth-energy auth-energy-blue" />
      <div className="auth-energy auth-energy-gold" />
      <div className="auth-card-field">
        {featuredCards.map((card, index) => (
          <div
            className={`auth-floating-card ${index % 4 === 1 ? 'has-glow' : ''}`}
            key={card.id}
            style={{
              '--card-left': `${(index * 37 + 4) % 96}%`,
              '--card-top': `${(index * 29 + 7) % 88}%`,
              '--card-width': `${64 + (index % 4) * 18}px`,
              '--card-delay': `${(index % 7) * -1.7}s`,
              '--card-duration': `${23 + (index % 6) * 4}s`,
              '--card-sway': `${index % 2 === 0 ? 34 : -29}px`,
              '--card-tilt': `${index % 2 === 0 ? 8 : -8}deg`,
              '--card-counter-tilt': `${index % 2 === 0 ? -8 : 8}deg`,
            }}
          >
            <img src={card.image} alt="" loading="lazy" decoding="async" fetchpriority="low" />
          </div>
        ))}
      </div>
      <div className="auth-particle-field">
        {Array.from({ length: 24 }, (_, index) => (
          <i
            key={index}
            style={{
              '--particle-left': `${(index * 43 + 3) % 100}%`,
              '--particle-top': `${(index * 31 + 5) % 100}%`,
              '--particle-delay': `${(index % 9) * -1.4}s`,
              '--particle-duration': `${8 + (index % 7) * 1.8}s`,
              '--particle-size': `${2 + index % 3}px`,
            }}
          />
        ))}
      </div>
    </div>
  )
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="google-mark">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.4 3.38v2.77h3.88c2.27-2.09 3.57-5.17 3.57-8.18Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.08 7.95-2.93l-3.88-2.77c-1.08.72-2.46 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v2.85A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.49a7.2 7.2 0 0 1 0-4.98V6.66H1.27a12 12 0 0 0 0 10.68l4-2.85Z" />
      <path fill="#EA4335" d="M12 4.77c1.77 0 3.35.61 4.6 1.81l3.44-3.44C17.95 1.17 15.24 0 12 0A12 12 0 0 0 1.27 6.66l4 2.85C6.22 6.88 8.87 4.77 12 4.77Z" />
    </svg>
  )
}

function AuthScreen({ initialError = '' }) {
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState(initialError)
  const [notice, setNotice] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')

    if (mode === 'register' && !/^[A-Za-z0-9_]{3,16}$/.test(username.trim())) {
      setError('Choose a username with 3–16 letters, numbers, or underscores.')
      return
    }

    if (mode === 'register' && password !== confirmPassword) {
      setError('Your passwords do not match.')
      return
    }

    setBusy('email')
    try {
      if (mode === 'register') {
        await registerWithEmail({ username, email, password })
        setNotice('Account and player profile created.')
        return
      }

      if (mode === 'reset') {
        await sendPasswordReset(email)
        setNotice('If an account exists for that email, a password reset email has been sent.')
        return
      }

      await signInWithEmail({ email, password, rememberMe })
    } catch (submitError) {
      setError(friendlyError(submitError))
    } finally {
      setBusy('')
    }
  }

  const continueWithGoogle = async () => {
    setBusy('google')
    setError('')
    setNotice('')

    try {
      await signInWithGoogle({ rememberMe })
    } catch (googleError) {
      setError(friendlyError(googleError))
    } finally {
      setBusy('')
    }
  }

  const changeMode = (nextMode) => {
    setMode(nextMode)
    setError('')
    setNotice('')
    setPassword('')
    setConfirmPassword('')
  }

  return (
    <main className="account-screen auth-screen">
      <FloatingCardBackground />
      <section className="account-panel auth-panel" aria-busy={Boolean(busy)}>
        <div className="account-brand">
          <img className="account-logo-img" src={brandLogo} alt="Anime Trump Card logo" />
          <span>ANIME <span>TRUMP CARD</span><small>GAME · SEASON 01</small></span>
        </div>
        <p className="auth-kicker"><span /> {mode === 'register' ? 'YOUR LEGEND STARTS HERE' : mode === 'reset' ? 'ACCOUNT RECOVERY' : 'THE ARENA AWAITS'}</p>
        <h1>{mode === 'register' ? 'Create your account' : mode === 'reset' ? 'Reset your password' : 'ANIME TRUMP CARD GAME'}</h1>
        <p className="auth-tagline">COLLECT. COMPETE. CONQUER.</p>
        <p className="account-subtitle">{mode === 'register' ? 'Join the universe and start building your collection.' : mode === 'reset' ? 'We’ll send a secure password reset link to your email.' : 'Sign in to return to your collection and claim your next victory.'}</p>

        <form className="account-form auth-form" onSubmit={submit}>
          {mode === 'register' && (
            <label className="auth-field">
              <span>Username</span>
              <span className="account-input-wrap"><UserRound size={16} /><input value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" autoComplete="nickname" placeholder="Choose your player name" required /></span>
              <small>3–16 letters, numbers, or underscores. Must be unique.</small>
            </label>
          )}
          <label className="auth-field">
            <span>Email address</span>
            <span className="account-input-wrap"><Mail size={16} /><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" required /></span>
          </label>
          {mode !== 'reset' && (
            <label className="auth-field">
              <span>Password</span>
              <span className="account-input-wrap"><LockKeyhole size={16} /><input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} placeholder="Enter your password" required /><button className="password-visibility" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span>
            </label>
          )}
          {mode === 'register' && (
            <label className="auth-field">
              <span>Confirm password</span>
              <span className="account-input-wrap"><LockKeyhole size={16} /><input type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={6} autoComplete="new-password" placeholder="Enter your password again" required /></span>
            </label>
          )}
          {mode === 'login' && (
            <div className="auth-options">
              <label className="remember-option"><input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} /><span>Remember me</span></label>
              <button type="button" onClick={() => changeMode('reset')}>Forgot password?</button>
            </div>
          )}
          {error && <p className="form-message is-error" role="alert">{error}</p>}
          {notice && <p className="form-message is-success" role="status">{notice}</p>}
          <button className="button-primary account-submit auth-submit" type="submit" disabled={Boolean(busy)}>
            {busy === 'email' ? <><span className="auth-button-spinner" /> Please wait…</> : mode === 'register' ? <>CREATE ACCOUNT <ArrowRight size={16} /></> : mode === 'reset' ? <>SEND RESET LINK <ArrowRight size={16} /></> : <>SIGN IN <ArrowRight size={16} /></>}
          </button>
        </form>

        {mode !== 'reset' && (
          <>
            <div className="auth-divider"><span /> <small>OR CONTINUE WITH</small> <span /></div>
            <button className="google-signin" type="button" onClick={continueWithGoogle} disabled={Boolean(busy)}>
              {busy === 'google' ? <span className="auth-button-spinner" /> : <GoogleMark />}
              {busy === 'google' ? 'CONNECTING TO GOOGLE…' : 'CONTINUE WITH GOOGLE'}
            </button>
          </>
        )}

        <div className="account-switches auth-switches">
          {mode !== 'login' && <button type="button" onClick={() => changeMode('login')}>Back to sign in</button>}
          {mode === 'login' && <span>New player? <button type="button" onClick={() => changeMode('register')}>CREATE ACCOUNT</button></span>}
          {mode === 'register' && <span>Already have an account? <button type="button" onClick={() => changeMode('login')}>SIGN IN</button></span>}
        </div>
        <div className="account-security-note"><ShieldCheck size={17} /><span>Secure sign-in powered by Firebase Authentication. Your collection and progress stay yours.</span></div>
      </section>
    </main>
  )
}

function ProfileSetup({ user, onComplete }) {
  const [username, setUsername] = useState(user.displayName || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    if (!/^[A-Za-z0-9_]{3,16}$/.test(username.trim())) {
      setError('Choose a username with 3–16 letters, numbers, or underscores.')
      setBusy(false)
      return
    }
    try {
      await ensurePlayerProfile(username)
      await onComplete()
    } catch (setupError) {
      setError(friendlyError(setupError))
    } finally {
      setBusy(false)
    }
  }

  const leaveSetup = async () => {
    try {
      await signOut(auth)
    } catch (signOutError) {
      setError(friendlyError(signOutError))
    }
  }

  return (
    <main className="account-screen">
      <section className="account-panel">
        <div className="account-brand">
          <img className="account-logo-img" src={brandLogo} alt="Anime Trump Card logo" />
          <span>TRUMP<span>VERSE</span><small>PLAYER SETUP</small></span>
        </div>
        <p className="eyebrow">ONE LAST STEP</p>
        <h1>Choose your player name.</h1>
        <p className="account-subtitle">Your Firebase account is signed in. Reserve a unique username to create your persistent player profile.</p>
        <form className="account-form" onSubmit={submit}>
          <label>
            <span>Player username</span>
            <input value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" autoComplete="nickname" required />
            <small>3–16 letters, numbers, or underscores.</small>
          </label>
          {error && <p className="form-message is-error" role="alert">{error}</p>}
          <button className="button-primary account-submit" type="submit" disabled={busy}>
            {busy ? 'Creating profile…' : 'Create player profile'} {!busy && <ArrowRight size={16} />}
          </button>
        </form>
        <button className="account-text-button" type="button" onClick={leaveSetup}>Sign out</button>
      </section>
    </main>
  )
}

const rarityRank = { S: 4, A: 3, B: 2, C: 1 }

function shuffleCards(list, avoidFirstId = null) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  if (avoidFirstId && copy.length > 1 && copy[0].id === avoidFirstId) {
    ;[copy[0], copy[1]] = [copy[1], copy[0]]
  }
  return copy
}

function HomePage({ profile, ownedCards, onNavigate, onPreview, soundEnabled = true }) {
  const [showcase, setShowcase] = useState(() => ({
    order: shuffleCards(cards),
    step: 0,
    exitingCard: null,
  }))
  const highlights = ['saitama', 'itachi-uchiha', 'roronoa-zoro'].map((id) => cards.find((card) => card.id === id))
  const ownedIds = new Set(ownedCards.map((card) => card.id))
  const rarityCounts = ['C', 'B', 'A', 'S'].map((rarity) => ({
    rarity,
    count: cards.filter((card) => card.rarity === rarity).length,
  }))

  useEffect(() => {
    let clearExitTimer = null
    const interval = window.setInterval(() => {
      setShowcase((prev) => {
        const leaving = prev.order[0]
        const nextOrder = prev.order.slice(1)
        const refilled = nextOrder.length < 2
          ? [...nextOrder, ...shuffleCards(cards, nextOrder[0]?.id)]
          : nextOrder
        return {
          order: refilled,
          step: prev.step + 1,
          exitingCard: leaving,
        }
      })
      if (clearExitTimer) window.clearTimeout(clearExitTimer)
      clearExitTimer = window.setTimeout(() => {
        setShowcase((prev) => ({ ...prev, exitingCard: null }))
      }, 650)
    }, 5000)

    return () => {
      window.clearInterval(interval)
      if (clearExitTimer) window.clearTimeout(clearExitTimer)
    }
  }, [])

  const frontCard = showcase.order[0]
  const backCard = showcase.order[1]
  const exitingCard = showcase.exitingCard
  const showcasePosition = (showcase.step % cards.length) + 1
  const freeSpins = profile.freeSpinsRemaining ?? 0

  return (
    <>
      <HomeNavigation activePage="Home" onNavigate={onNavigate} freeSpins={freeSpins} soundEnabled={soundEnabled} />
      <section className="website-hero">
        <div className="hero-grain" />
        <div className="hero-copy">
          <div className="hero-eyebrow"><span className="eyebrow-line" /> ISSUE #01 · ANIME COMIC EDITION <span className="eyebrow-season">CH. 01</span></div>
          <h1>Collect your<br /><span>next legend.</span></h1>
          <p className="hero-description hero-speech-bubble">Welcome back, <b>{profile.username}</b>! Build your manga deck, battle rivals, and claim comic loot straight from your synced account.</p>
          <div className="hero-actions">
            <button type="button" className="button-primary" onClick={() => onNavigate('Lucky Spin')}>
              Lucky Spin {freeSpins > 0 ? `(${freeSpins} Free)` : ''} <Dices size={17} />
            </button>
            <button type="button" className="button-outline" onClick={() => onNavigate('Collection')}>Explore collection <ArrowRight size={15} /></button>
            <button type="button" className="button-quiet" onClick={() => onNavigate('Daily Rewards')}>Daily rewards <Gift size={15} /></button>
          </div>
          <div className="hero-proof">
            <div><strong>{ownedCards.length}<small> / {cards.length}</small></strong><span>CARDS COLLECTED</span></div>
            <span className="hero-stat-divider" />
            <div><strong className="coin-inline-value"><GoldCoin size={19} /> {formatNumber(profile.coins)}</strong><span>COIN VAULT</span></div>
            <span className="hero-proof-caption"><ShieldCheck size={13} /> Synced</span>
          </div>
        </div>
        <div className="hero-showcase">
          <div className="showcase-orbit showcase-orbit-one" />
          <div className="showcase-orbit showcase-orbit-two" />
          <div className="showcase-stamp">POW!<span>#01</span></div>
          {exitingCard && exitingCard.id !== frontCard.id && exitingCard.id !== backCard.id && (
            <div className="showcase-card showcase-card-exiting" aria-hidden="true">
              <img src={exitingCard.image} alt="" />
            </div>
          )}
          <button
            key={backCard.id}
            type="button"
            className="showcase-card showcase-card-back"
            onClick={() => onPreview(backCard)}
            aria-label={`Preview ${backCard.name}`}
          >
            <img src={backCard.image} alt={`${backCard.name} original card`} />
          </button>
          <button
            key={frontCard.id}
            type="button"
            className="showcase-card showcase-card-front"
            onClick={() => onPreview(frontCard)}
            aria-label={`Preview ${frontCard.name}`}
          >
            <img src={frontCard.image} alt={`${frontCard.name} original card`} />
          </button>
          <div className="showcase-caption" key={`caption-${frontCard.id}`}>
            <span>SPOTLIGHT PANEL</span>
            <strong>{frontCard.name}</strong>
            <small>{frontCard.series.toUpperCase()} <i>·</i> {frontCard.rarityName.toUpperCase()} / {frontCard.rarity}</small>
          </div>
          <div className="showcase-index"><span>{String(showcasePosition).padStart(2, '0')}</span><i /> {String(cards.length).padStart(2, '0')}</div>
        </div>
      </section>

      <section className="home-feature-section">
        <div className="feature-section-heading">
          <div className="section-heading">
            <p className="eyebrow">CHAPTER 02 · THE HEROES</p>
            <h2>Meet the <em>legends.</em></h2>
            <p>Full-color manga card art framed in stark ink panels. Tap any hero card to inspect every stat!</p>
          </div>
        </div>
        <div className="featured-grid">
          {highlights.map((card, index) => (
            <button type="button" className={`featured-card rarity-${card.rarity.toLowerCase()}`} key={card.id} onClick={() => onPreview(card)}>
              <img src={card.image} alt={`${card.name} original trading card artwork`} loading="lazy" />
              <span className="featured-number">PANEL {String(index + 1).padStart(2, '0')}</span>
              <span className="featured-overlay"><span className="featured-rarity">{card.rarityName} · {card.rarity}</span><b>{card.name}</b><span>{card.series}{ownedIds.has(card.id) ? ' · OWNED' : ''}</span></span>
            </button>
          ))}
        </div>
      </section>

      <div className="home-comic-spread">
        <section className="home-battle-spotlight" aria-label="Play vs Computer arena">
          <div className="home-battle-spotlight-copy">
            <div className="home-battle-kicker"><Swords size={14} /> CHAPTER 03 · VS ARENA</div>
            <h2>Battle the computer. <em>Win coin prizes.</em></h2>
            <p className="comic-narration-box">Pick any 3 owned cards, clash round by round, and win up to 400 coins per victory!</p>
            <div className="home-battle-actions">
              <button type="button" className="button-primary" onClick={() => onNavigate('Play vs Computer')}>
                Enter VS Computer Arena <ArrowRight size={16} />
              </button>
              <span className="home-battle-ready">
                <ShieldCheck size={14} />
                {ownedCards.length >= 3
                  ? `${ownedCards.length} cards ready`
                  : `Need ${3 - ownedCards.length} more card${3 - ownedCards.length === 1 ? '' : 's'}`}
              </span>
            </div>
          </div>
          <div className="home-battle-tiers">
            <button type="button" className="home-battle-tier tier-easy" onClick={() => onNavigate('Play vs Computer')}>
              <span>EASY · FOREST</span>
              <strong>100 <small>COINS PRIZE</small></strong>
              <em>10 coins entry</em>
            </button>
            <button type="button" className="home-battle-tier tier-hard" onClick={() => onNavigate('Play vs Computer')}>
              <span>HARD · INFERNO</span>
              <strong>250 <small>COINS PRIZE</small></strong>
              <em>20 coins entry</em>
            </button>
            <button type="button" className="home-battle-tier tier-extreme" onClick={() => onNavigate('Play vs Computer')}>
              <span>EXTREME · COSMOS</span>
              <strong>400 <small>COINS PRIZE</small></strong>
              <em>30 coins entry</em>
            </button>
          </div>
        </section>

        <aside className="home-comic-sidebar" aria-label="Roster stats and player card">
          <section className="collection-facts" aria-label="Collection details">
            <div className="comic-panel-tag">CH. 04 · DECK INDEX</div>
            <div className="collection-facts-pair">
              <div className="collection-fact"><span>01</span><div><strong>{ownedCards.length} <small>owned</small></strong><p>YOUR DECK</p></div></div>
              <div className="collection-fact"><span>02</span><div><strong>{cards.length} <small>total</small></strong><p>FULL ROSTER</p></div></div>
            </div>
            <div className="rarity-summary">
              {rarityCounts.map(({ rarity, count }) => <span className={`rarity-count rarity-${rarity.toLowerCase()}`} key={rarity}><b>{rarity}</b>{count.toString().padStart(2, '0')}</span>)}
            </div>
          </section>

          <div className="home-collection-cta">
            <div><p className="eyebrow">COIN VAULT</p><strong>{formatNumber(profile.coins)} coins ready</strong></div>
            <button type="button" className="button-outline" onClick={() => onNavigate('Wallet')}>Wallet <Wallet size={15} /></button>
          </div>

          <section className="home-profile-strip">
            <span className="profile-strip-mark"><Crown size={17} /></span>
            <div><p className="eyebrow">CHALLENGER</p><strong>{profile.username}</strong><small>Streak: {profile.dailyStreak ?? 0}d <i>·</i> {profile.totalMatches ?? 0} battles</small></div>
            <button type="button" className="text-button" onClick={() => onNavigate('Profile')}>PROFILE <ArrowUpRight size={14} /></button>
          </section>
        </aside>
      </div>
    </>
  )
}

function CollectionPage({ ownedIds, onPreview, onNavigate, settings }) {
  const [filter, setFilter] = useState('All')
  const [sortBy, setSortBy] = useState('name')
  const [search, setSearch] = useState('')

  const ownedCollection = useMemo(() => cards.filter((card) => ownedIds.has(card.id)), [ownedIds])

  const filteredCards = useMemo(() => {
    const query = search.trim().toLowerCase()
    const matches = ownedCollection.filter((card) => {
      const matchesRarity = filter === 'All' || card.rarity === filter
      const matchesSearch = `${card.name} ${card.series}`.toLowerCase().includes(query)
      return matchesRarity && matchesSearch
    })

    return [...matches].sort((a, b) => {
      if (sortBy === 'rarity') {
        return (rarityRank[b.rarity] - rarityRank[a.rarity]) || a.name.localeCompare(b.name)
      }
      if (sortBy === 'power') {
        return ((b.stats?.power ?? 0) - (a.stats?.power ?? 0)) || a.name.localeCompare(b.name)
      }
      return a.name.localeCompare(b.name)
    })
  }, [filter, search, sortBy, ownedCollection])

  return (
    <div className="game-page-shell">
      <PageHeading
        eyebrow="YOUR CARD VAULT"
        title="Card collection"
        description="Your owned Season 01 cards, synced with your player account. Visit the Shop or Lucky Spin to unlock more."
        action={(
          <button type="button" className="button-outline" onClick={() => onNavigate('Shop')}>
            Unlock more cards <ArrowRight size={14} />
          </button>
        )}
      />
      <section className="collection-banner">
        <div><span className="collection-banner-icon"><Layers3 size={22} /></span><div><strong>{ownedIds.size} / {cards.length} cards</strong><small>OWNED IN YOUR VAULT</small></div></div>
        <div className="collection-progress"><span style={{ width: `${(ownedIds.size / cards.length) * 100}%` }} /></div>
        <span className="collection-progress-value">{Math.round((ownedIds.size / cards.length) * 100)}%</span>
      </section>
      <div className="collection-toolbar">
        <div className="filter-tabs" role="tablist" aria-label="Filter owned cards by rarity">
          {rarities.map((rarity) => (
            <button key={rarity.id} type="button" className={`filter-tab ${filter === rarity.id ? 'selected' : ''} ${rarity.id !== 'All' ? `filter-${rarity.id.toLowerCase()}` : ''}`} onClick={() => setFilter(rarity.id)} role="tab" aria-selected={filter === rarity.id}>
              {rarity.name}<span>{rarity.short}</span>
            </button>
          ))}
        </div>
        <div className="collection-controls">
          <label className="collection-sort">
            <span className="sr-only">Sort cards</span>
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} aria-label="Sort cards">
              <option value="name">Sort: Name A–Z</option>
              <option value="rarity">Sort: Rarity</option>
              <option value="power">Sort: Power</option>
            </select>
          </label>
          <label className="collection-search">
            <Search size={16} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find an owned character…" aria-label="Find an owned character" />
            {search && (
              <button type="button" className="search-clear-button" onClick={() => setSearch('')} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </label>
        </div>
      </div>
      <p className="results-caption">SHOWING <strong>{filteredCards.length}</strong> OF {ownedCollection.length} OWNED CARDS</p>
      {filteredCards.length ? (
        <div className={`card-grid ${settings.cardDensity === 'compact' ? 'is-compact' : ''}`}>
          {filteredCards.map((card) => (
            <CardTile
              key={card.id}
              card={card}
              owned
              showOwnedBadge={settings.showCardOwnedBadges}
              onPreview={onPreview}
            />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Search size={24} />
          <strong>{ownedCollection.length ? 'No owned cards match these filters' : 'Your vault has no cards yet'}</strong>
          <span>{ownedCollection.length ? 'Try clearing the search query or switching rarity tabs.' : 'Visit the Card Shop or Lucky Spin to add characters to your collection.'}</span>
          {ownedCollection.length ? (
            <button
              type="button"
              className="button-outline"
              onClick={() => {
                setFilter('All')
                setSearch('')
              }}
            >
              Reset filters
            </button>
          ) : (
            <button type="button" className="button-primary" onClick={() => onNavigate('Shop')}>
              Open Card Shop <ArrowRight size={15} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function ShopPage({ balance, ownedIds, busy, onPurchase, onPreview, density }) {
  const [hideOwned, setHideOwned] = useState(false)
  const [affordableOnly, setAffordableOnly] = useState(false)

  const rows = shopRarities.map((rarity) => ({
    rarity,
    cards: cards.filter((card) => {
      if (card.rarity !== rarity) return false
      if (hideOwned && ownedIds.has(card.id)) return false
      if (affordableOnly && balance < card.price) return false
      return true
    }),
    totalCount: cards.filter((card) => card.rarity === rarity).length,
    basePrice: cards.find((card) => card.rarity === rarity)?.price ?? 0,
  }))

  const visibleCount = rows.reduce((sum, row) => sum + row.cards.length, 0)

  return (
    <div className="game-page-shell">
      <PageHeading
        eyebrow="CARD EXCHANGE"
        title="Card shop"
        description="Acquire individual Rare, Unique, and Mythical cards. Purchases are validated and recorded by the trusted game backend."
        action={<span className="shop-balance"><GoldCoin size={18} /> {formatNumber(balance)} <small>LIVE BALANCE</small></span>}
      />
      <div className="shop-filter-bar" role="group" aria-label="Shop filters">
        <button
          type="button"
          className={`shop-filter-chip ${hideOwned ? 'is-active' : ''}`}
          onClick={() => setHideOwned((value) => !value)}
          aria-pressed={hideOwned}
        >
          {hideOwned && <Check size={13} />} Hide owned
        </button>
        <button
          type="button"
          className={`shop-filter-chip ${affordableOnly ? 'is-active' : ''}`}
          onClick={() => setAffordableOnly((value) => !value)}
          aria-pressed={affordableOnly}
        >
          {affordableOnly && <Check size={13} />} Affordable now
        </button>
      </div>
      {visibleCount === 0 ? (
        <div className="empty-state">
          <Coins size={24} />
          <strong>No cards match your shop filters</strong>
          <span>Disable a filter to view the full Season 01 catalog.</span>
          <button
            type="button"
            className="button-outline"
            onClick={() => {
              setHideOwned(false)
              setAffordableOnly(false)
            }}
          >
            Show all shop cards
          </button>
        </div>
      ) : rows.map(({ rarity, cards: rarityCards, totalCount, basePrice }) => {
        if (!rarityCards.length) return null
        const label = rarities.find((item) => item.id === rarity)
        return (
          <section className={`shop-rarity-section shop-rarity-${rarity.toLowerCase()}`} key={rarity}>
            <header className="shop-rarity-header">
              <span className="shop-rarity-mark">{rarity}</span>
              <div className="shop-rarity-title"><h2>{label.name} <small>{rarityCards.length}{rarityCards.length !== totalCount ? ` / ${totalCount}` : ''} CARDS</small></h2><p>Original Season 01 artwork · secured coin purchase</p></div>
              <div className="shop-rarity-price"><span>PRICE EACH</span><strong>{formatNumber(basePrice)} COINS</strong></div>
            </header>
            <div className={`shop-card-grid ${density === 'compact' ? 'is-compact' : ''}`}>
              {rarityCards.map((card) => {
                const owned = ownedIds.has(card.id)
                const canAfford = balance >= card.price
                return (
                  <article className={`shop-card rarity-${rarity.toLowerCase()} ${!owned && !canAfford ? 'is-unaffordable' : ''}`} key={card.id}>
                    <button type="button" className="shop-card-art" onClick={() => onPreview(card)} aria-label={`Preview ${card.name}`}>
                      <img src={card.image} alt={`${card.name} original card`} loading="lazy" />
                      <span className="shop-card-rarity">{card.rarityName}<i> / {card.rarity}</i></span>
                    </button>
                    <div className="shop-card-copy"><h3>{card.name}</h3><span>{card.series}</span></div>
                    <div className="shop-card-buy-row">
                      <span className="shop-card-price"><GoldCoin size={15} />{formatNumber(card.price)}</span>
                      <button type="button" className="shop-buy-button" disabled={owned || busy} onClick={() => onPurchase(card)}>
                        {owned ? 'Owned' : busy ? 'Buying…' : canAfford ? 'Buy card' : `Need ${formatNumber(card.price - balance)}`}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        )
      })}
      <div className="shop-footnote"><ShieldCheck size={16} /><span>Card ownership and coin deductions are committed together in the D1-backed game service. Common cards are not sold here.</span></div>
    </div>
  )
}

const posterCards = [
  { id: 'saitama', placement: 'summit' },
  { id: 'itachi-uchiha', placement: 'unique-left' },
  { id: 'izuku-midoriya', placement: 'unique-right' },
  { id: 'might-guy', placement: 'rare-left' },
  { id: 'roronoa-zoro', placement: 'rare-right' },
  { id: 'usopp', placement: 'base' },
].map(({ id, placement }) => ({ card: cards.find((card) => card.id === id), placement }))

function LuckySpinPage({
  profile,
  busy,
  result,
  revealed,
  secondsLeft,
  onSpin,
  onSkipReveal,
  onPreview,
}) {
  const canUseFreeSpin = profile.freeSpinsRemaining > 0
  const canAffordPaidSpin = profile.coins >= 2000
  const resultCard = result ? cards.find((card) => card.id === result.cardId) : null
  const isRevealing = Boolean(result && !revealed)
  const isDrawing = busy || isRevealing
  const totalSpins = profile.totalSpins ?? 0
  const cycleSpins = totalSpins % 20
  const spinsUntilRare = 20 - cycleSpins
  const isNextGuaranteedRare = spinsUntilRare === 1
  const poolCards = useMemo(() => (
    [...cards].sort((a, b) => (rarityRank[b.rarity] - rarityRank[a.rarity]) || a.name.localeCompare(b.name))
  ), [])

  return (
    <div className="game-page-shell">
      <PageHeading eyebrow="SERVER-ROLLED REWARDS" title="Lucky spin" description="Every result is generated on the server and saved with your player account. Rarity odds are not shown in the player interface." />
      <section className={`spin-layout ${isDrawing ? 'is-drawing' : ''}`}>
        <div className="spin-copy">
          <span className="shop-kicker"><span /> SEASON 01 · COSMIC DRAW</span>
          <h2>Claim your<br /><em>legend.</em></h2>
          <p>Reveal one character card from the complete Season 01 pool. Duplicate cards are automatically converted into coins.</p>
          <div className="spin-rules">
            <span><Gift size={15} /> Free spins remaining: <b>{profile.freeSpinsRemaining}</b></span>
            {canUseFreeSpin && <span><Sparkles size={15} /> Starter bonus: <b>1 Rare card guaranteed</b> in your 3 free spins</span>}
            <span><GoldCoin size={16} /> Paid spin: <b>2,000 coins</b></span>
            <span><ShieldCheck size={15} /> Secure, server-side result</span>
          </div>
          <div className={`spin-pity-card ${isNextGuaranteedRare ? 'is-ready' : ''}`} role="status">
            <div className="spin-pity-header">
              <span className="spin-pity-title"><Sparkles size={14} /> 20TH SPIN RARE GUARANTEE</span>
              <strong className="spin-pity-counter">
                {isNextGuaranteedRare ? 'NEXT SPIN: RARE!' : `${cycleSpins} / 20`}
              </strong>
            </div>
            <div className="spin-pity-pips" aria-hidden="true">
              {Array.from({ length: 20 }, (_, idx) => (
                <i
                  key={idx}
                  className={`${idx < cycleSpins ? 'is-filled' : ''} ${idx === 19 ? 'is-final' : ''}`}
                />
              ))}
            </div>
            <p className="spin-pity-caption">
              {isNextGuaranteedRare
                ? 'Charge full! Your next spin is guaranteed to draw a Rare (B) card.'
                : `${spinsUntilRare} more spin${spinsUntilRare === 1 ? '' : 's'} until a guaranteed Rare (B) card · ${totalSpins} total spins`}
            </p>
          </div>
          <button
            type="button"
            className="button-primary spin-button"
            onClick={onSpin}
            disabled={busy || isRevealing || (!canUseFreeSpin && !canAffordPaidSpin)}
          >
            {busy
              ? 'Connecting to cosmic vault…'
              : isRevealing
                ? `Revealing card in ${secondsLeft}s…`
                : canUseFreeSpin
                  ? 'Use a free spin'
                  : 'Spin · 2,000 coins'} <Dices size={16} />
          </button>
          {!canUseFreeSpin && !canAffordPaidSpin && !isRevealing && (
            <span className="spin-insufficient">Not enough coins for a paid spin. Claim a daily reward or battle VS Computer to earn more.</span>
          )}
          <p className="spin-disclaimer">No payments are processed. Coin activity is recorded in your in-game wallet.</p>
        </div>
        <div className="draw-showcase-stage">
          <div className={`draw-showcase ${isDrawing ? 'is-drawing' : ''}`}>
            <div className="draw-showcase-heading"><div><span>TRUMPVERSE PRESENTS</span><h3>{isDrawing ? 'SUMMONING IN PROGRESS…' : 'LEGENDS ASCEND'}</h3></div><Sparkles size={18} /></div>
            <div className="draw-poster-scene">
              <div className="draw-comic-burst" /><div className="draw-comic-halftone" /><span className="draw-poster-sfx">{isDrawing ? 'SPIN!' : 'PULL!'}</span>
              <div className="draw-poster-mountain draw-poster-mountain-far" /><div className="draw-poster-mountain draw-poster-mountain-near" />
              {posterCards.map(({ card, placement }) => (
                <button type="button" className={`draw-poster-character placement-${placement} rarity-${card.rarity.toLowerCase()}`} key={card.id} onClick={() => onPreview(card)} aria-label={`Preview ${card.name}`}>
                  <img src={card.image} alt="" />
                </button>
              ))}
              <span className="draw-poster-tier tier-mythical">MYTHICAL</span><span className="draw-poster-tier tier-unique">UNIQUE</span><span className="draw-poster-tier tier-rare">RARE</span><span className="draw-poster-tier tier-common">COMMON</span>
            </div>
            <p className="draw-showcase-note">Artwork shown is from your original Season 01 card files.</p>
          </div>
          <p className="draw-stage-caption">One server-selected card · 3-second cosmic reveal · all four rarities</p>
        </div>
      </section>

      {result && (
        <section
          className={`spin-result ${revealed ? 'is-revealed' : 'is-summoning'} ${revealed && resultCard ? `rarity-${resultCard.rarity.toLowerCase()}` : ''}`}
          aria-live="polite"
        >
          <div className="spin-result-art">
            {revealed && resultCard ? (
              <img src={resultCard.image} alt={`${resultCard.name} result card`} />
            ) : (
              <div className="spin-card-back">
                <div className="spin-card-orbit" />
                <Sparkles size={35} />
                <span>{secondsLeft}s</span>
                <small>SUMMONING</small>
              </div>
            )}
          </div>
          <div className="spin-result-copy">
            <p className="eyebrow">{revealed ? 'DRAW COMPLETE' : 'COSMIC SUMMON ACTIVE'}</p>
            <h2>{revealed ? resultCard?.name : `Unsealing your card in ${secondsLeft}s…`}</h2>
            {!revealed && (
              <div className="spin-summon-progress">
                <div className="spin-summon-bar"><span /></div>
                <div className="spin-summon-meta">
                  <span>Channeling Season 01 energy…</span>
                  <button type="button" className="button-outline spin-skip-button" onClick={onSkipReveal}>
                    Reveal now <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            )}
            {revealed && resultCard && <>
              <div className="spin-result-pills">
                <span className={`rarity-pill rarity-pill-${resultCard.rarity.toLowerCase()}`}>{resultCard.rarityName} · {resultCard.rarity}</span>
                {result.guaranteedRare && <span className="spin-guaranteed-pill"><Sparkles size={12} /> 20TH SPIN GUARANTEE</span>}
              </div>
              <p>{result.isDuplicate ? `Duplicate converted into ${formatNumber(result.duplicateCoins)} coins.` : 'Added to your collection and saved to your player account.'}</p>
              {result.isFree && <small>Free spin used</small>}
              {!result.isFree && <small>{formatNumber(result.amountSpent)} coins spent</small>}
              <div className="spin-result-actions">
                <button type="button" className="button-outline" onClick={() => onPreview(resultCard)}>
                  Inspect card stats <ArrowUpRight size={14} />
                </button>
                {(canUseFreeSpin || canAffordPaidSpin) && (
                  <button type="button" className="button-primary spin-again-button" onClick={onSpin} disabled={busy}>
                    {canUseFreeSpin ? 'Use another free spin' : 'Spin again · 2,000'} <Dices size={14} />
                  </button>
                )}
              </div>
            </>}
          </div>
        </section>
      )}

      <section className="draw-pool-section" aria-label="Season 01 card pool">
        <div className="draw-pool-heading">
          <div>
            <p className="eyebrow">POSSIBLE REWARDS</p>
            <h2>Season 01 <em>summon pool</em></h2>
          </div>
          <span>Click any card to preview stats · {cards.length} characters</span>
        </div>
        <div className="draw-pool-rail">
          {poolCards.map((card) => (
            <button
              type="button"
              key={card.id}
              className={`draw-pool-card rarity-${card.rarity.toLowerCase()}`}
              onClick={() => onPreview(card)}
              aria-label={`Preview ${card.name} (${card.rarityName})`}
            >
              <img src={card.image} alt={card.name} loading="lazy" />
              <span>{card.rarity}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

function DailyRewardsPage({ status, loading, error, busy, onRefresh, onClaim, onPreview }) {
  const claimed = status?.claimed
  const currentDay = status?.day ?? 1
  const claimedDays = new Set(status?.claimedDays ?? [])
  const claimedCard = status?.cardId ? cards.find((card) => card.id === status.cardId) : null

  const cycleDay = Math.min(Math.max(Number(currentDay || 1), 1), 30)
  const dayWithinWeek = ((cycleDay - 1) % 7) + 1
  const daysToNextHero = cycleDay % 7 === 0 ? 0 : 7 - dayWithinWeek
  const nextMilestoneDay = cycleDay <= 28 ? Math.ceil(cycleDay / 7) * 7 : 30
  const isUniqueCycle = nextMilestoneDay === 21 || nextMilestoneDay === 28
  const grantsAnyCard = Boolean(status?.grantsRareCard || status?.grantsUniqueCard)
  const isUniqueToday = Boolean(status?.grantsUniqueCard || claimedCard?.rarity === 'A')
  const streakStage = cycleDay >= 29
    ? 'FINAL ASCENSION'
    : cycleDay >= 22
      ? 'WEEK 4 · UNIQUE LEGEND'
      : cycleDay >= 15
        ? 'WEEK 3 · UNIQUE AWAKENING'
        : cycleDay >= 8
          ? 'WEEK 2 · SHONEN SPIRIT'
          : 'WEEK 1 · IGNITION'

  const grandMilestones = [
    { day: 7, label: 'RARE HERO', tone: 'rare', reward: '+700 & Random B' },
    { day: 14, label: 'RARE HERO', tone: 'rare', reward: '+1,400 & Random B' },
    { day: 21, label: 'UNIQUE HERO', tone: 'unique', reward: '+2,100 & Random A' },
    { day: 28, label: 'UNIQUE HERO', tone: 'unique', reward: '+2,800 & Random A' },
    { day: 30, label: 'FINALE BONUS', tone: 'finale', reward: '13,000 Coins' },
  ]

  return (
    <div className="game-page-shell daily-anime-page">
      <PageHeading
        eyebrow="ANIME LOGIN SANCTUARY"
        title="Daily rewards"
        description="Log in every UTC day to power up your coins, unlock random Rare (B) Heroes on Days 7 & 14, and summon random Unique (A) Heroes on Days 21 & 28."
      />

      <section className="daily-hero daily-hero-anime">
        <div className="daily-hero-aura" aria-hidden="true" />
        <div className="daily-hero-speedlines" aria-hidden="true" />
        <div className="daily-hero-left">
          <div className="daily-streak-banner">
            <div className="daily-hero-icon"><Flame size={28} /></div>
            <div className="daily-hero-copy">
              <span className="eyebrow">{streakStage}</span>
              <strong>{status?.day ?? '—'} <small>{status?.day ? '/ 30 DAYS' : ''}</small></strong>
              <p>
                {loading
                  ? 'Syncing UTC sanctuary status…'
                  : error
                    ? 'Reward status is offline; try again shortly.'
                    : claimed
                      ? 'Today’s offering is sealed! Return tomorrow to continue your streak.'
                      : status?.grantsUniqueCard
                        ? `Day ${cycleDay} Bonus active — Claim your random Unique (A) Hero Card + coins!`
                        : status?.grantsRareCard
                          ? `Day ${cycleDay} Bonus active — Claim your random Rare (B) Hero Card + coins!`
                          : cycleDay >= 29
                            ? 'Grand Finale awaits on Day 30 — 13,000 total coins!'
                            : `Claim today to advance (${daysToNextHero} ${daysToNextHero === 1 ? 'day' : 'days'} until your random ${isUniqueCycle ? 'Unique' : 'Rare'} Hero prize).`}
              </p>
            </div>
          </div>

          <div className="daily-week-meter" aria-label="7-Day Mystery Hero Card progress">
            <div className="daily-week-meter-head">
              <span>
                <Sparkles size={13} />
                {cycleDay >= 29
                  ? 'DAY 30 GRAND FINALE COUNTDOWN'
                  : isUniqueCycle
                    ? `DAY ${nextMilestoneDay} MYSTERY UNIQUE HERO TRACK`
                    : `DAY ${nextMilestoneDay} MYSTERY RARE HERO TRACK`}
              </span>
              <strong>
                {cycleDay === 30
                  ? '13,000 COIN FINALE!'
                  : cycleDay % 7 === 0
                    ? 'UNLOCKED TODAY!'
                    : `${dayWithinWeek} / 7 DAYS · ${daysToNextHero} LEFT`}
              </strong>
            </div>
            <div className="daily-week-pips" aria-hidden="true">
              {Array.from({ length: 7 }, (_, index) => {
                const step = index + 1
                const isGoal = step === 7
                const isFilled = cycleDay % 7 === 0 ? true : step < dayWithinWeek || (step === dayWithinWeek && claimed)
                const isActiveStep = cycleDay % 7 !== 0 && step === dayWithinWeek && !claimed
                return (
                  <span
                    key={step}
                    className={`daily-week-pip ${isFilled ? 'is-filled' : ''} ${isActiveStep ? 'is-active' : ''} ${isGoal ? (isUniqueCycle ? 'is-unique-step' : 'is-hero-step') : ''}`}
                  >
                    {isGoal ? <Crown size={12} /> : step}
                  </span>
                )
              })}
            </div>
          </div>

          <div className={`daily-claim-card ${grantsAnyCard ? (isUniqueToday ? 'is-unique-day' : 'is-rare-day') : ''}`}>
            <div className="daily-claim-meta">
              <span>{error ? 'STATUS UNAVAILABLE' : claimed ? 'CLAIMED TODAY' : `DAY ${cycleDay} OFFERING`}</span>
              <strong><GoldCoin size={22} /> {status ? formatNumber(status.coins) : '—'} <small>COINS</small></strong>
              {grantsAnyCard && !claimed && (
                <span className={`daily-hero-prize-chip ${isUniqueToday ? 'is-unique' : ''}`}>
                  <Crown size={12} />
                  {isUniqueToday ? ' + RANDOM MYSTERY UNIQUE (A) HERO CARD' : ' + RANDOM MYSTERY RARE (B) HERO CARD'}
                </span>
              )}
              {status?.day === 30 && <small>Includes +10,000 Coin Grand Finale Bonus!</small>}
              {claimed && claimedCard && (
                <small className="daily-claimed-card-note">
                  {status.duplicateCoins
                    ? `${claimedCard.name} duplicate → +${formatNumber(status.duplicateCoins)} bonus coins`
                    : `${claimedCard.name} unlocked & added to your vault!`}
                </small>
              )}
            </div>
            <button
              type="button"
              className={`button-primary daily-claim-btn ${grantsAnyCard && !claimed ? (isUniqueToday ? 'is-unique-claim' : 'is-hero-claim') : ''}`}
              onClick={onClaim}
              disabled={!status || loading || busy || claimed || Boolean(error)}
            >
              {busy
                ? 'Summoning…'
                : claimed
                  ? <><Check size={16} /> Claimed Today</>
                  : status?.grantsUniqueCard
                    ? <><Crown size={16} /> Reveal Unique Hero + Coins</>
                    : status?.grantsRareCard
                      ? <><Crown size={16} /> Reveal Rare Hero + Coins</>
                      : <><Gift size={16} /> Claim Day {cycleDay} Coins</>}
            </button>
          </div>
        </div>

        <aside className={`daily-prize-showcase ${isUniqueCycle || isUniqueToday ? 'is-unique-showcase' : ''}`} aria-label="Mystery Hero Card Prize">
          <div className="daily-prize-header">
            <span className="daily-prize-kicker">
              <Crown size={13} />
              {claimedCard
                ? 'SUMMONED TODAY'
                : isUniqueCycle
                  ? `DAY ${nextMilestoneDay} MYSTERY PRIZE`
                  : 'DAYS 7 & 14 MYSTERY PRIZE'}
            </span>
            <span className={`daily-prize-rarity ${isUniqueCycle || claimedCard?.rarity === 'A' ? 'is-unique' : ''}`}>
              {claimedCard
                ? (claimedCard.rarity === 'A' ? 'A · UNIQUE' : 'B · RARE')
                : isUniqueCycle
                  ? 'A · RANDOM UNIQUE'
                  : 'B · RANDOM RARE'}
            </span>
          </div>

          {claimedCard ? (
            <button
              type="button"
              className="daily-prize-card-button"
              onClick={() => onPreview(claimedCard)}
              aria-label={`Inspect ${claimedCard.name} card`}
            >
              <div className="daily-prize-art-frame">
                <img src={claimedCard.image} alt={claimedCard.name} />
                <span className="daily-prize-foil" aria-hidden="true" />
              </div>
              <div className="daily-prize-info">
                <strong>{claimedCard.name}</strong>
                <span>{claimedCard.series} · {claimedCard.edition === 2 ? '2nd Edition' : '1st Edition'}</span>
                <small>
                  {status?.duplicateCoins
                    ? `Duplicate converted to +${formatNumber(status.duplicateCoins)} coins`
                    : `New ${claimedCard.rarity === 'A' ? 'Unique' : 'Rare'} Hero Unlocked!`}
                </small>
              </div>
            </button>
          ) : (
            <div className="daily-prize-mystery-box">
              <div className={`daily-mystery-cardback ${isUniqueCycle ? 'is-unique' : ''}`} aria-hidden="true">
                <span className="daily-mystery-ring" />
                <span className="daily-mystery-holo" />
                <Sparkles size={16} className="daily-mystery-spark" />
                <strong>?</strong>
                <small>{isUniqueCycle ? 'UNIQUE' : 'RARE'}</small>
              </div>
              <div className="daily-prize-info">
                <strong>{isUniqueCycle ? 'Mystery Unique Hero' : 'Mystery Rare Hero'}</strong>
                <span>Random {isUniqueCycle ? 'Unique (A)' : 'Rare (B)'} Card · Sealed</span>
                <small>
                  {isUniqueCycle
                    ? `A surprise Unique (A) Hero card is drawn at random when you claim Day ${nextMilestoneDay}!`
                    : `A surprise Rare (B) Hero card is drawn at random when you claim Day ${nextMilestoneDay <= 14 ? nextMilestoneDay : 7}!`}
                </small>
              </div>
            </div>
          )}
        </aside>
      </section>

      <section className="daily-milestones-ribbon" aria-label="30-day milestone roadmap">
        {grandMilestones.map((item) => {
          const isReached = claimedDays.has(item.day) || (cycleDay > item.day && claimedDays.size > 0)
          const isNext = item.day === nextMilestoneDay || (item.day === 7 && cycleDay < 7)
          return (
            <div
              key={item.day}
              className={`daily-milestone-pill tone-${item.tone} ${isReached ? 'is-done' : ''} ${isNext ? 'is-next' : ''}`}
            >
              <span className="daily-milestone-day">DAY {item.day}</span>
              <strong>{item.label}</strong>
              <small>{item.reward}</small>
            </div>
          )
        })}
      </section>

      {error && (
        <div className="firebase-inline-error" role="alert">
          <span>{error}</span>
          <button className="button-outline" onClick={onRefresh}>Retry status check</button>
        </div>
      )}

      <section className="daily-calendar-panel daily-calendar-anime">
        <div className="daily-calendar-heading">
          <div>
            <p className="eyebrow">30-DAY SHONEN LOGIN CHRONICLE</p>
            <h2>Random Rare (7 & 14) · Random Unique (21 & 28)</h2>
          </div>
          <span className="daily-milestone-legend">
            <Crown size={13} /> 7 & 14 = RANDOM RARE · 21 & 28 = RANDOM UNIQUE
          </span>
        </div>

        <div className="daily-calendar">
          {Array.from({ length: 30 }, (_, index) => {
            const day = index + 1
            const reward = day * 100 + (day === 30 ? 10000 : 0)
            const isUniqueDay = day === 21 || day === 28
            const isHeroDay = day % 7 === 0
            const isFinale = day === 30
            const isDone = claimedDays.has(day)
            const isToday = day === currentDay && !claimed

            return (
              <div
                className={`daily-day ${isDone ? 'is-complete' : ''} ${isToday ? 'is-today' : ''} ${isHeroDay ? 'is-milestone' : ''} ${isUniqueDay ? 'is-unique-milestone' : ''} ${isFinale ? 'is-finale' : ''}`}
                key={day}
              >
                <div className="daily-day-top">
                  <span>DAY {String(day).padStart(2, '0')}</span>
                  {isDone && <i className="daily-day-seal" aria-label="Claimed"><Check size={10} /></i>}
                  {isToday && !isDone && <i className="daily-day-now">TODAY</i>}
                </div>

                {isHeroDay ? (
                  <div className="daily-hero-thumb-wrap">
                    <div className={`daily-mystery-mini ${isUniqueDay ? 'is-unique' : ''}`} aria-hidden="true">
                      <span>?</span>
                    </div>
                    <span className={`daily-hero-tag ${isUniqueDay ? 'is-unique' : ''}`}>
                      <Crown size={10} /> {isUniqueDay ? 'UNIQUE ?' : 'RARE ?'}
                    </span>
                  </div>
                ) : isFinale ? (
                  <div className="daily-finale-center">
                    <Crown size={20} />
                    <span>+10,000 FINALE BONUS</span>
                  </div>
                ) : (
                  <strong className="daily-day-icon"><GoldCoin size={20} /></strong>
                )}

                <small className="daily-day-reward">
                  <GoldCoin size={12} /> +{formatNumber(reward)}
                  {isHeroDay ? (isUniqueDay ? ' + Unique' : ' + Rare') : ''}
                </small>
              </div>
            )
          })}
        </div>

        <p className="daily-calendar-note">
          Resets daily at 00:00 UTC. Missing a UTC calendar day restarts the streak at Day 1. Days 7 & 14 summon a random Rare (B) Hero card; Days 21 & 28 summon a random Unique (A) Hero card (prioritizing unowned cards; duplicates convert to +10,000 Rare / +25,000 Unique coins). Day 30 awards 13,000 coins total.
        </p>
      </section>
    </div>
  )
}

function WalletPage({ profile, transactions }) {
  const [ledgerFilter, setLedgerFilter] = useState('all')
  const visibleTransactions = useMemo(() => transactions.filter((item) => {
    if (ledgerFilter === 'credits') return item.amount >= 0
    if (ledgerFilter === 'debits') return item.amount < 0
    return true
  }), [transactions, ledgerFilter])

  return (
    <div className="game-page-shell">
      <PageHeading eyebrow="PLAYER ECONOMY" title="Coin wallet" description="Your balance and ledger entries are stored in the D1-backed game service." />
      <section className="wallet-hero">
        <div className="wallet-hero-copy"><span className="wallet-label"><GoldCoin size={16} /> CURRENT BALANCE</span><h2>{formatNumber(profile.coins)} <span>coins</span></h2><p>Your balance is validated and updated by the trusted game backend.</p></div>
        <span className="wallet-hero-icon"><GoldCoin size={48} /></span>
        <div className="wallet-spark wallet-spark-one" /><div className="wallet-spark wallet-spark-two" />
      </section>
      <section className="wallet-metrics">
        <div className="wallet-metric"><span className="wallet-metric-icon earned"><ArrowDownLeft size={18} /></span><span>Total earned</span><strong>{formatNumber(profile.totalCoinsEarned)} <small>coins</small></strong><span className="wallet-foot-label">Server-recorded rewards</span></div>
        <div className="wallet-metric"><span className="wallet-metric-icon spent"><ArrowUpRight size={18} /></span><span>Total spent</span><strong>{formatNumber(profile.totalCoinsSpent)} <small>coins</small></strong><span className="wallet-foot-label">Shop, spins & entry fees</span></div>
        <div className="wallet-metric"><span className="wallet-metric-icon held"><Flame size={18} /></span><span>Daily streak</span><strong>{profile.dailyStreak ?? 0} <small>days</small></strong><span className="wallet-foot-label">Last login: {profile.lastLoginDate ?? 'Not recorded'}</span></div>
        <div className="wallet-metric"><span className="wallet-metric-icon held"><Trophy size={18} /></span><span>Matches played</span><strong>{formatNumber(profile.totalMatches)} <small>matches</small></strong><span className="wallet-foot-label">Play vs Computer arena</span></div>
        <div className="wallet-metric"><span className="wallet-metric-icon earned"><Check size={18} /></span><span>Matches won</span><strong>{formatNumber(profile.totalWins)} <small>wins</small></strong><span className="wallet-foot-label">Only completed matches count</span></div>
      </section>
      <section className="ledger-panel">
        <div className="ledger-panel-header">
          <div className="section-heading"><p className="eyebrow">ACCOUNTING LEDGER</p><h3>Recent transactions</h3></div>
          <div className="collection-ownership-pills" role="group" aria-label="Filter transactions">
            {[
              { id: 'all', label: 'All' },
              { id: 'credits', label: 'Earned' },
              { id: 'debits', label: 'Spent' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={ledgerFilter === item.id ? 'is-active' : ''}
                onClick={() => setLedgerFilter(item.id)}
                aria-pressed={ledgerFilter === item.id}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        {visibleTransactions.length ? (
          <div className="transaction-list">
            {visibleTransactions.map((transaction) => (
              <article className="transaction-row" key={transaction.id}>
                <span className={`transaction-icon ${transaction.amount >= 0 ? 'is-credit' : 'is-debit'}`}>{transaction.amount >= 0 ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}</span>
                <div className="transaction-copy"><strong>{transaction.description}</strong><small>{formatDateTime(transaction.createdAt)}</small></div>
                <strong className={`transaction-amount ${transaction.amount >= 0 ? 'is-credit' : 'is-debit'}`}>{transaction.amount > 0 ? '+' : ''}{formatNumber(transaction.amount)} <small>coins</small></strong>
              </article>
            ))}
          </div>
        ) : (
          <div className="ledger-empty"><Wallet size={22} /><strong>No transactions found</strong><span>{transactions.length ? 'Try another filter above.' : 'Daily rewards, purchases, battles, and spins will appear here after they complete.'}</span></div>
        )}
      </section>
    </div>
  )
}

function buildPlayerAchievements(profile, ownedCards) {
  const totalMatches = profile.totalMatches ?? 0
  const totalWins = profile.totalWins ?? 0
  const totalSpins = profile.totalSpins ?? 0
  const totalCoinsEarned = profile.totalCoinsEarned ?? 0
  const streak = profile.dailyStreak ?? 0
  const ownedCount = ownedCards.length
  const rareCount = ownedCards.filter((card) => card.rarity === 'B').length
  const uniqueCount = ownedCards.filter((card) => card.rarity === 'A').length
  const mythicalCount = ownedCards.filter((card) => card.rarity === 'S').length

  return [
    {
      id: 'first-victory',
      category: 'battle',
      tier: 'bronze',
      tierLabel: 'STARTER',
      title: 'First Blood',
      detail: 'Win your first Play vs Computer match',
      progress: Math.min(totalWins, 1),
      goal: 1,
      unlocked: totalWins >= 1,
      Icon: Swords,
    },
    {
      id: 'arena-tactician',
      category: 'battle',
      tier: 'cyan',
      tierLabel: 'RARE',
      title: 'Arena Tactician',
      detail: 'Win 10 Play vs Computer matches',
      progress: Math.min(totalWins, 10),
      goal: 10,
      unlocked: totalWins >= 10,
      Icon: Shield,
    },
    {
      id: 'grand-champion',
      category: 'battle',
      tier: 'gold',
      tierLabel: 'LEGENDARY',
      title: 'Grand Champion',
      detail: 'Win 25 Play vs Computer matches',
      progress: Math.min(totalWins, 25),
      goal: 25,
      unlocked: totalWins >= 25,
      Icon: Crown,
    },
    {
      id: 'deck-ready',
      category: 'collection',
      tier: 'bronze',
      tierLabel: 'STARTER',
      title: 'Deck Ready',
      detail: 'Own 3 cards to unlock the battle arena',
      progress: Math.min(ownedCount, 3),
      goal: 3,
      unlocked: ownedCount >= 3,
      Icon: Layers3,
    },
    {
      id: 'rare-hunter',
      category: 'collection',
      tier: 'cyan',
      tierLabel: 'RARE',
      title: 'Rare Hunter',
      detail: 'Collect 2 Rare (B) characters',
      progress: Math.min(rareCount, 2),
      goal: 2,
      unlocked: rareCount >= 2,
      Icon: Gem,
    },
    {
      id: 'unique-seeker',
      category: 'collection',
      tier: 'violet',
      tierLabel: 'UNIQUE',
      title: 'Unique Seeker',
      detail: 'Unlock a Unique (A) character card',
      progress: Math.min(uniqueCount, 1),
      goal: 1,
      unlocked: uniqueCount >= 1,
      Icon: Star,
    },
    {
      id: 'mythic-encounter',
      category: 'collection',
      tier: 'prism',
      tierLabel: 'MYTHICAL',
      title: 'Cosmic Legend',
      detail: 'Unlock any Mythical (S) character card',
      progress: Math.min(mythicalCount, 1),
      goal: 1,
      unlocked: mythicalCount >= 1,
      Icon: Sparkles,
    },
    {
      id: 'vault-completionist',
      category: 'collection',
      tier: 'gold',
      tierLabel: 'MASTER',
      title: 'Season 01 Master',
      detail: `Collect all ${cards.length} Season 01 cards`,
      progress: Math.min(ownedCount, cards.length),
      goal: cards.length,
      unlocked: ownedCount >= cards.length,
      Icon: Trophy,
    },
    {
      id: 'lucky-challenger',
      category: 'economy',
      tier: 'cyan',
      tierLabel: 'RARE',
      title: 'Lucky Challenger',
      detail: 'Complete 10 Cosmic Lucky Spins',
      progress: Math.min(totalSpins, 10),
      goal: 10,
      unlocked: totalSpins >= 10,
      Icon: Dices,
    },
    {
      id: 'pity-breaker',
      category: 'economy',
      tier: 'violet',
      tierLabel: 'UNIQUE',
      title: 'Pity Breaker',
      detail: 'Reach your 20th spin guarantee milestone',
      progress: Math.min(totalSpins, 20),
      goal: 20,
      unlocked: totalSpins >= 20,
      Icon: Zap,
    },
    {
      id: 'streak-keeper',
      category: 'economy',
      tier: 'gold',
      tierLabel: 'DEDICATED',
      title: 'Streak Keeper',
      detail: 'Reach a 7-day consecutive login streak',
      progress: Math.min(streak, 7),
      goal: 7,
      unlocked: streak >= 7,
      Icon: Flame,
    },
    {
      id: 'coin-tycoon',
      category: 'economy',
      tier: 'prism',
      tierLabel: 'FORTUNE',
      title: 'Coin Tycoon',
      detail: 'Earn 25,000 total coins in your wallet',
      progress: Math.min(totalCoinsEarned, 25000),
      goal: 25000,
      unlocked: totalCoinsEarned >= 25000,
      Icon: Medal,
    },
    {
      id: 'match-veteran',
      category: 'battle',
      tier: 'violet',
      tierLabel: 'ENDURANCE',
      title: 'Loop Pioneer',
      detail: 'Complete your first 10-match coin loop',
      progress: Math.min(totalMatches, 10),
      goal: 10,
      unlocked: totalMatches >= 10,
      Icon: Compass,
    },
  ]
}

function getPlayerRankTitle(unlockedCount) {
  if (unlockedCount >= 11) return 'MYTHIC SOVEREIGN'
  if (unlockedCount >= 8) return 'COSMIC GRANDMASTER'
  if (unlockedCount >= 5) return 'ARENA TACTICIAN'
  if (unlockedCount >= 2) return 'RISING DUELIST'
  return 'TRUMPVERSE ROOKIE'
}

function AchievementsPage({
  profile,
  ownedCards,
  onNavigate,
  onClaimAchievement,
  claimingAchievementId,
  busyAction,
}) {
  const [coinFilter, setCoinFilter] = useState('all')
  const [category, setCategory] = useState('all')
  const totalMatches = profile.totalMatches ?? 0
  const completedLoops = Math.floor(totalMatches / 10)
  const currentLoopProgress = totalMatches % 10
  const matchesRemaining = 10 - currentLoopProgress
  const totalLoopCoins = completedLoops * 5000

  const achievementStats = useMemo(
    () => buildAchievementStats({ profile, ownedCards }),
    [profile, ownedCards],
  )
  const coinQuests = useMemo(
    () => evaluateCoinAchievements(achievementStats, profile.claimedAchievementIds ?? []),
    [achievementStats, profile.claimedAchievementIds],
  )
  const claimableQuests = coinQuests.filter((item) => item.claimable)
  const claimableCoinTotal = claimableQuests.reduce((sum, item) => sum + item.rewardCoins, 0)
  const claimedCoinQuests = coinQuests.filter((item) => item.claimed)
  const claimedCoinTotal = claimedCoinQuests.reduce((sum, item) => sum + item.rewardCoins, 0)
  const visibleCoinQuests = useMemo(() => {
    const filtered = coinQuests.filter((item) => {
      if (coinFilter === 'claimable') return item.claimable
      if (coinFilter === 'all') return true
      return item.category === coinFilter
    })
    return [...filtered].sort((left, right) => {
      const rank = (entry) => (entry.claimable ? 0 : entry.claimed ? 2 : 1)
      return rank(left) - rank(right)
    })
  }, [coinQuests, coinFilter])

  const allBadges = useMemo(() => buildPlayerAchievements(profile, ownedCards), [profile, ownedCards])
  const unlockedBadges = allBadges.filter((item) => item.unlocked)
  const visibleBadges = category === 'all'
    ? allBadges
    : allBadges.filter((item) => item.category === category)

  return (
    <div className="game-page-shell">
      <PageHeading
        eyebrow="PLAYER MILESTONES & REWARDS"
        title="Achievements"
        description="Claim one-time coin bounties for battle, collection, spin, and streak feats, plus earn +5,000 coins every 10 matches."
        action={(
          <button type="button" className="button-primary" onClick={() => onNavigate('Play vs Computer')}>
            Battle VS Computer <Swords size={16} />
          </button>
        )}
      />

      <section className="loop-achievement-card" aria-label="Recurring 10-match achievement loop">
        <div className="loop-achievement-main">
          <div className="loop-emblem-ring">
            <Award size={30} />
            <span>LOOP {completedLoops + 1}</span>
          </div>
          <div className="loop-achievement-copy">
            <div className="loop-kicker-row">
              <span className="eyebrow">ENDLESS BATTLE LOOP · AUTO-RESETS EVERY 10 MATCHES</span>
              <span className="loop-payout-pill coin-inline-value"><GoldCoin size={14} /> +5,000 COINS / LOOP</span>
            </div>
            <h2>{currentLoopProgress} / 10 <small>matches in Cycle #{completedLoops + 1}</small></h2>
            <div className="loop-pips-track" aria-hidden="true">
              {Array.from({ length: 10 }, (_, idx) => (
                <i key={idx} className={idx < currentLoopProgress ? 'is-done' : ''} />
              ))}
            </div>
            <p>
              Finish <b>{matchesRemaining}</b> more {matchesRemaining === 1 ? 'match' : 'matches'} to claim{' '}
              <strong className="coin-inline-value"><GoldCoin size={15} /> 5,000 coins</strong> — then the loop restarts automatically!
            </p>
          </div>
        </div>
        <div className="loop-achievement-stats">
          <div>
            <span>LOOPS COMPLETED</span>
            <strong>{completedLoops}</strong>
          </div>
          <div>
            <span>TOTAL LOOP COINS</span>
            <strong className="coin-inline-value"><GoldCoin size={18} /> {formatNumber(totalLoopCoins)}</strong>
          </div>
          <div>
            <span>COINS FROM QUESTS</span>
            <strong className="coin-inline-value"><GoldCoin size={18} /> {formatNumber(claimedCoinTotal)}</strong>
          </div>
        </div>
      </section>

      <section className="achievements-section" aria-label="Coin Reward Achievements">
        <div className="achievements-section-heading">
          <div>
            <p className="eyebrow">
              COIN BOUNTIES · {claimedCoinQuests.length} / {coinQuests.length} CLAIMED
              {claimableQuests.length > 0 && ` · +${formatNumber(claimableCoinTotal)} READY`}
            </p>
            <h2>Coin Achievements</h2>
          </div>
          <div className="collection-ownership-pills" role="group" aria-label="Filter coin achievements">
            {[
              { id: 'all', label: `All (${coinQuests.length})` },
              ...(claimableQuests.length > 0 ? [{ id: 'claimable', label: `Ready (${claimableQuests.length})` }] : []),
              { id: 'battle', label: 'Battle' },
              { id: 'collection', label: 'Collection' },
              { id: 'economy', label: 'Spin & Streak' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={coinFilter === tab.id ? 'is-active' : ''}
                onClick={() => setCoinFilter(tab.id)}
                aria-pressed={coinFilter === tab.id}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="coin-achievements-grid">
          {visibleCoinQuests.map((quest) => {
            const pct = Math.min((quest.progress / quest.goal) * 100, 100)
            const isClaimingThis = busyAction && claimingAchievementId === quest.id
            return (
              <article
                className={`coin-achievement-card tier-${quest.tier} ${quest.claimable ? 'is-claimable' : quest.claimed ? 'is-claimed' : 'is-locked'}`}
                key={quest.id}
              >
                <div className="coin-achv-top">
                  <span className="coin-achv-category">
                    {quest.category === 'battle' ? <Swords size={12} /> : quest.category === 'collection' ? <Layers3 size={12} /> : <Dices size={12} />}
                    {quest.category === 'economy' ? 'SPIN & STREAK' : quest.category.toUpperCase()}
                  </span>
                  <span className="coin-achv-bounty coin-inline-value">
                    <GoldCoin size={14} /> +{formatNumber(quest.rewardCoins)}
                  </span>
                </div>
                <div className="coin-achv-copy">
                  <h3>{quest.title}</h3>
                  <p>{quest.detail}</p>
                </div>
                <div className="coin-achv-meter-row">
                  <div className="coin-achv-bar" aria-hidden="true">
                    <span style={{ width: `${pct}%` }} />
                  </div>
                  <small>{formatNumber(quest.progress)} / {formatNumber(quest.goal)}</small>
                </div>
                <div className="coin-achv-footer">
                  {quest.claimable ? (
                    <button
                      type="button"
                      className="button-primary coin-achv-claim-btn"
                      disabled={busyAction}
                      onClick={() => onClaimAchievement(quest)}
                    >
                      <Gift size={14} />
                      {isClaimingThis ? 'Claiming…' : `Claim +${formatNumber(quest.rewardCoins)} Coins`}
                    </button>
                  ) : quest.claimed ? (
                    <span className="coin-achv-claimed-pill">
                      <Check size={13} /> Reward Claimed
                    </span>
                  ) : (
                    <span className="coin-achv-progress-pill">
                      <LockKeyhole size={12} /> {Math.round(pct)}% Complete
                    </span>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <section className="achievements-section">
        <div className="achievements-section-heading">
          <div>
            <p className="eyebrow">COLLECTIBLE HONORS · {unlockedBadges.length} / {allBadges.length} EARNED</p>
            <h2>Player Badges</h2>
          </div>
          <div className="collection-ownership-pills" role="group" aria-label="Filter badges by category">
            {[
              { id: 'all', label: 'All' },
              { id: 'battle', label: 'Battle' },
              { id: 'collection', label: 'Collection' },
              { id: 'economy', label: 'Spin & Streak' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={category === tab.id ? 'is-active' : ''}
                onClick={() => setCategory(tab.id)}
                aria-pressed={category === tab.id}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="badge-showcase-grid">
          {visibleBadges.map((badge) => {
            const BadgeIcon = badge.Icon
            const pct = Math.min((badge.progress / badge.goal) * 100, 100)
            return (
              <article
                className={`player-badge-card tier-${badge.tier} ${badge.unlocked ? 'is-unlocked' : 'is-locked'}`}
                key={badge.id}
              >
                <div className="player-badge-crest-wrap">
                  <div className="player-badge-crest">
                    <BadgeIcon size={22} />
                  </div>
                  <span className="player-badge-tier">{badge.tierLabel}</span>
                </div>
                <div className="player-badge-body">
                  <div className="player-badge-title-row">
                    <h3>{badge.title}</h3>
                    <span className="player-badge-status">
                      {badge.unlocked ? <><Check size={11} /> EARNED</> : `${formatNumber(badge.progress)} / ${formatNumber(badge.goal)}`}
                    </span>
                  </div>
                  <p>{badge.detail}</p>
                  <div className="player-badge-progress">
                    <span style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}

function ProfilePage({ profile, ownedCards, onNavigate, onOpenSettings }) {
  const totalMatches = profile.totalMatches ?? 0
  const totalWins = profile.totalWins ?? 0
  const winRate = totalMatches > 0 ? Math.round((totalWins / totalMatches) * 100) : 0
  const allBadges = useMemo(() => buildPlayerAchievements(profile, ownedCards), [profile, ownedCards])
  const unlockedBadges = allBadges.filter((item) => item.unlocked)
  const rankTitle = getPlayerRankTitle(unlockedBadges.length)
  const stats = [
    { label: 'Cards collected', value: `${ownedCards.length} / ${cards.length}`, detail: `${Math.round((ownedCards.length / cards.length) * 100)}% complete`, icon: Layers3, color: 'blue' },
    { label: 'Matches played', value: formatNumber(totalMatches), detail: `${winRate}% win rate`, icon: Trophy, color: 'gold' },
    { label: 'Matches won', value: formatNumber(totalWins), detail: `${unlockedBadges.length} / ${allBadges.length} badges earned`, icon: Check, color: 'pink' },
  ]

  return (
    <div className="game-page-shell">
      <PageHeading
        eyebrow="YOUR ACCOUNT"
        title="Player profile"
        description="Identity, progression stats, and earned anime player badges synced with your account."
        action={(
          <div className="profile-header-actions">
            <button type="button" className="button-outline" onClick={() => onNavigate('Achievements')}>
              <Award size={15} /> All badges
            </button>
            <button type="button" className="button-outline" onClick={onOpenSettings}>
              <SlidersHorizontal size={15} /> Game settings
            </button>
          </div>
        )}
      />
      <section className="profile-hero">
        <div className="profile-cover"><span className="cover-star cover-star-a">✦</span><span className="cover-star cover-star-b">✧</span><span className="cover-caption">SEASON 01 · {rankTitle}</span></div>
        <div className="profile-main">
          <div className="profile-avatar">{profile.username.slice(0, 1).toUpperCase()}<span className="online-dot" /></div>
          <div className="profile-identity"><span className="profile-rank"><Crown size={12} /> {rankTitle}</span><h2>{profile.username}</h2><p>{profile.email}</p></div>
          <button type="button" className="button-outline profile-collection-button" onClick={() => onNavigate('Collection')}>View collection <ChevronRight size={15} /></button>
        </div>
        <div className="profile-level-progress"><span>DAILY STREAK</span><span className="progress-track"><i style={{ width: `${Math.min((profile.dailyStreak ?? 0) / 30 * 100, 100)}%` }} /></span><span><b>{profile.dailyStreak ?? 0}</b> / 30 days</span></div>
      </section>
      <section className="profile-stat-grid">
        {stats.map(({ label, value, detail, icon: Icon, color }) => (
          <div className="metric-card" key={label}>
            <span className={`metric-icon ${color}`}><Icon size={19} /></span>
            <span className="metric-meta"><span>{label}</span><strong>{value}</strong><small className="metric-detail">{detail}</small></span>
          </div>
        ))}
      </section>

      <section className="profile-badges-panel">
        <div className="achievements-section-heading">
          <div>
            <p className="eyebrow">TROPHY CASE · {unlockedBadges.length} / {allBadges.length} UNLOCKED</p>
            <h2>Player Badges</h2>
          </div>
          <button type="button" className="text-button" onClick={() => onNavigate('Achievements')}>
            VIEW ALL ACHIEVEMENTS <ArrowRight size={14} />
          </button>
        </div>
        {unlockedBadges.length > 0 ? (
          <div className="profile-badge-rack">
            {unlockedBadges.map((badge) => {
              const BadgeIcon = badge.Icon
              return (
                <div className={`profile-mini-badge tier-${badge.tier}`} key={badge.id}>
                  <span className="player-badge-crest"><BadgeIcon size={18} /></span>
                  <div>
                    <strong>{badge.title}</strong>
                    <small>{badge.tierLabel}</small>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <p className="profile-badges-empty">Complete matches, collect cards, or spin to earn your first collectible player badge!</p>
        )}
      </section>

      <div className="profile-footnote"><ShieldCheck size={16} /><span>Player UID: <code>{profile.uid}</code><br />Account created {formatDate(profile.createdAt)}. Passwords are handled only by Firebase Authentication.</span></div>
    </div>
  )
}

function GameApp({ user }) {
  const [activePage, setActivePage] = useState('Home')
  const { settings, updateSetting, resetSettings } = useSettings()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [previewCard, setPreviewCard] = useState(null)
  const [toast, setToast] = useState(null)
  const [busyAction, setBusyAction] = useState('')
  const [dailyStatus, setDailyStatus] = useState(null)
  const [dailyLoading, setDailyLoading] = useState(false)
  const [dailyError, setDailyError] = useState('')
  const [spinResult, setSpinResult] = useState(null)
  const [spinRevealed, setSpinRevealed] = useState(false)
  const [spinSecondsLeft, setSpinSecondsLeft] = useState(0)
  const [claimingAchievementId, setClaimingAchievementId] = useState('')
  const [inActiveBattle, setInActiveBattle] = useState(false)
  const actionLock = useRef(false)
  const {
    profile,
    ownedCards,
    transactions,
    loading,
    error,
    refresh: refreshPlayerData,
  } = usePlayerData(user)
  const ownedIds = useMemo(() => new Set(ownedCards.map((card) => card.id)), [ownedCards])
  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type })
  }, [])

  const accentPalette = useMemo(() => {
    const preset = ACCENT_PRESETS[settings.accent] ?? ACCENT_PRESETS.violet
    const tokens = settings.theme === 'light' ? preset.light : preset.dark
    return {
      '--accent': tokens.accent,
      '--accent-dark': tokens.accentDark,
      '--accent-wash': tokens.accentWash,
      '--cyan': tokens.cyan,
    }
  }, [settings.accent, settings.theme])

  useEffect(() => {
    let active = true
    callGameFunction('recordPlayerLogin')
      .then(() => refreshPlayerData())
      .catch((loginError) => {
        if (active) notify(friendlyError(loginError), 'error')
      })
    return () => {
      active = false
    }
  }, [user.uid, notify, refreshPlayerData])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 4200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const musicTrack = activePage === 'Play vs Computer' && inActiveBattle ? 'battle' : 'home'
  useEffect(() => {
    syncPianoMusic({ track: musicTrack, enabled: settings.musicEnabled })

    const handleVisibility = () => {
      syncPianoMusic({ track: musicTrack, enabled: settings.musicEnabled })
    }
    const handleUnlock = () => {
      if (settings.musicEnabled) {
        unlockPianoMusic()
        syncPianoMusic({ track: musicTrack, enabled: true })
      }
    }

    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('pointerdown', handleUnlock, { passive: true })
    window.addEventListener('keydown', handleUnlock, { passive: true })

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('pointerdown', handleUnlock)
      window.removeEventListener('keydown', handleUnlock)
    }
  }, [musicTrack, settings.musicEnabled])

  useEffect(() => () => stopPianoMusic(), [])

  useEffect(() => {
    if (!spinResult) return undefined
    const revealDurationMs = settings.reducedMotion ? 1200 : 3000
    const totalSeconds = Math.ceil(revealDurationMs / 1000)
    setSpinRevealed(false)
    setSpinSecondsLeft(totalSeconds)
    const interval = window.setInterval(() => {
      setSpinSecondsLeft((current) => (current > 1 ? current - 1 : 1))
    }, 1000)
    const timer = window.setTimeout(() => {
      setSpinRevealed(true)
      setSpinSecondsLeft(0)
      playSoundEffect('reward', settings.soundEffects)
    }, revealDurationMs)
    return () => {
      window.clearInterval(interval)
      window.clearTimeout(timer)
    }
  }, [spinResult, settings.reducedMotion, settings.soundEffects])

  const performAction = useCallback(async (action, data, successMessage) => {
    if (actionLock.current) return null
    actionLock.current = true
    setBusyAction(action)
    try {
      const response = await callGameFunction(action, data)
      await refreshPlayerData()
      if (successMessage) notify(successMessage)
      return response
    } catch (actionError) {
      notify(friendlyError(actionError), 'error')
      playSoundEffect('error', settings.soundEffects)
      return null
    } finally {
      actionLock.current = false
      setBusyAction('')
    }
  }, [notify, refreshPlayerData, settings.soundEffects])

  const loadDailyStatus = useCallback(async () => {
    setDailyLoading(true)
    setDailyError('')
    try {
      const response = await callGameFunction('getDailyRewardStatus')
      setDailyStatus(response)
    } catch (statusError) {
      setDailyError(friendlyError(statusError))
    } finally {
      setDailyLoading(false)
    }
  }, [])

  useEffect(() => {
    if (activePage === 'Daily Rewards') loadDailyStatus()
  }, [activePage, profile?.lastLoginDate, profile?.dailyStreak, loadDailyStatus])

  if (loading) return <LoadingScreen message="Loading your player account…" />
  if (error) {
    return (
      <main className="account-screen">
        <section className="account-panel config-panel">
          <span className="account-emblem error-emblem"><ShieldCheck size={22} /></span>
          <p className="eyebrow">PLAYER DATA CONNECTION</p>
          <h1>Your player data could not be loaded.</h1>
          <p className="account-subtitle">{error}</p>
          <p className="account-subtitle">Confirm that the Cloudflare Worker is deployed with its D1 database binding and that the legacy Firebase data is readable by your signed-in account.</p>
          <button type="button" className="button-outline" onClick={() => signOut(auth)}>Sign out</button>
        </section>
      </main>
    )
  }
  if (!profile) return <ProfileSetup user={user} onComplete={refreshPlayerData} />

  const purchase = async (card) => {
    const result = await performAction('purchaseCard', { cardId: card.id, requestId: newRequestId() })
    if (result) {
      playSoundEffect('reward', settings.soundEffects)
      notify('Card Purchased Successfully!')
    }
  }
  const spin = async () => {
    setSpinResult(null)
    playSoundEffect('click', settings.soundEffects)
    const result = await performAction('spinForCard', { requestId: newRequestId() })
    if (result) setSpinResult(result)
  }
  const claimDailyReward = async () => {
    const result = await performAction('claimDailyReward', {})
    if (!result) return
    playSoundEffect('reward', settings.soundEffects)
    setDailyStatus((previous) => ({
      ...previous,
      today: result.today,
      claimed: true,
      day: result.day,
      coins: result.coins,
      cardId: result.cardId,
      duplicateCoins: result.duplicateCoins,
      claimedDays: [...new Set([...(previous?.claimedDays ?? []), result.day])],
      cardName: result.cardName,
    }))
    if (result.alreadyClaimed) {
      notify('Today’s reward has already been claimed.')
    } else if (result.duplicateCoins > 0) {
      const rarityLabel = result.cardRarity === 'A' ? 'Unique' : 'Rare'
      notify(`Day ${result.day} reward claimed. Duplicate ${rarityLabel} card converted into ${formatNumber(result.duplicateCoins)} coins.`)
    } else {
      notify(`Day ${result.day} reward claimed.`)
    }
  }
  const claimAchievementReward = async (achievement) => {
    setClaimingAchievementId(achievement.id)
    try {
      const result = await performAction('claimAchievement', { achievementId: achievement.id })
      if (!result) return
      playSoundEffect('reward', settings.soundEffects)
      if (result.alreadyClaimed) {
        notify(`${achievement.title} coin reward was already claimed.`)
      } else {
        notify(`Achievement unlocked: ${achievement.title}! +${formatNumber(result.coins)} coins added.`)
      }
    } finally {
      setClaimingAchievementId('')
    }
  }
  const handleSignOut = async () => {
    try {
      await signOut(auth)
    } catch (signOutError) {
      notify(friendlyError(signOutError), 'error')
    }
  }
  const navigateTo = (page) => {
    setActivePage(page)
    window.scrollTo({ top: 0, behavior: settings.reducedMotion ? 'auto' : 'smooth' })
  }

  return (
    <div
      className={`website-shell theme-${settings.theme}`}
      data-reduced-motion={settings.reducedMotion ? 'true' : 'false'}
      style={accentPalette}
    >
      <ComicBackdrop />
      <SiteHeader
        activePage={activePage}
        onNavigate={navigateTo}
        theme={settings.theme}
        onThemeToggle={() => {
          const next = settings.theme === 'dark' ? 'light' : 'dark'
          updateSetting('theme', next)
          playSoundEffect('click', settings.soundEffects)
        }}
        musicEnabled={settings.musicEnabled}
        soundEnabled={settings.soundEffects}
        onMusicToggle={() => {
          const next = !settings.musicEnabled
          updateSetting('musicEnabled', next)
          playSoundEffect('click', settings.soundEffects)
        }}
        onOpenSettings={() => {
          setSettingsOpen(true)
          playSoundEffect('click', settings.soundEffects)
        }}
        profile={profile}
        onSignOut={handleSignOut}
        busy={Boolean(busyAction)}
      />
      <main className="site-main">
        {activePage === 'Home' && (
          <HomePage
            profile={profile}
            ownedCards={ownedCards}
            onNavigate={navigateTo}
            onPreview={setPreviewCard}
            soundEnabled={settings.soundEffects}
          />
        )}
        {activePage === 'Collection' && <CollectionPage ownedIds={ownedIds} onPreview={setPreviewCard} onNavigate={navigateTo} settings={settings} />}
        {activePage === 'Shop' && <ShopPage balance={profile.coins} ownedIds={ownedIds} busy={Boolean(busyAction)} onPurchase={purchase} onPreview={setPreviewCard} density={settings.cardDensity} />}
        {activePage === 'Lucky Spin' && (
          <LuckySpinPage
            profile={profile}
            busy={busyAction === 'spinForCard'}
            result={spinResult}
            revealed={spinRevealed}
            secondsLeft={spinSecondsLeft}
            onSpin={spin}
            onSkipReveal={() => {
              setSpinRevealed(true)
              setSpinSecondsLeft(0)
              playSoundEffect('reward', settings.soundEffects)
            }}
            onPreview={setPreviewCard}
          />
        )}
        {activePage === 'Daily Rewards' && (
          <DailyRewardsPage
            status={dailyStatus}
            loading={dailyLoading}
            error={dailyError}
            busy={busyAction === 'claimDailyReward'}
            onRefresh={loadDailyStatus}
            onClaim={claimDailyReward}
            onPreview={setPreviewCard}
          />
        )}
        {activePage === 'Wallet' && <WalletPage profile={profile} transactions={transactions} />}
        {activePage === 'Profile' && <ProfilePage profile={profile} ownedCards={ownedCards} onNavigate={navigateTo} onOpenSettings={() => setSettingsOpen(true)} />}
        {activePage === 'Achievements' && (
          <AchievementsPage
            profile={profile}
            ownedCards={ownedCards}
            onNavigate={navigateTo}
            onClaimAchievement={claimAchievementReward}
            claimingAchievementId={claimingAchievementId}
            busyAction={Boolean(busyAction)}
          />
        )}
        {activePage === 'Play vs Computer' && (
          <ComputerBattle
            balance={profile.coins}
            ownedCards={ownedCards}
            totalMatches={profile.totalMatches ?? 0}
            onPlayerDataChange={refreshPlayerData}
            onBattleStateChange={setInActiveBattle}
            settings={settings}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
        <footer className="site-footer">
          <a className="footer-brand" href="#home" onClick={(event) => { event.preventDefault(); navigateTo('Home') }}>TRUMP<span>VERSE</span></a>
          <span>ANIME CARD GAME <i>·</i> FIREBASE AUTH · D1</span>
          <span>Original artwork stays yours.</span>
        </footer>
      </main>
      <MobileBottomNav activePage={activePage} onNavigate={navigateTo} freeSpins={profile.freeSpinsRemaining ?? 0} soundEnabled={settings.soundEffects} />
      <CardPreview card={previewCard} owned={previewCard ? ownedIds.has(previewCard.id) : false} onClose={() => setPreviewCard(null)} />
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onUpdate={updateSetting}
        onReset={resetSettings}
        onClose={() => setSettingsOpen(false)}
      />
      {toast && <div className={`game-toast ${toast.type === 'error' ? 'is-error' : ''}`} role={toast.type === 'error' ? 'alert' : 'status'}>{toast.type === 'error' ? <ShieldCheck size={17} /> : <Check size={17} />}{toast.message}</div>}
    </div>
  )
}

function App() {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthLoading(false)
      return undefined
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
      setAuthLoading(false)
      setAuthError('')
    }, (observerError) => {
      setAuthError(friendlyError(observerError))
      setAuthLoading(false)
    })

    return unsubscribe
  }, [])

  if (!isFirebaseConfigured) return <FirebaseSetupScreen />
  if (authLoading) return <LoadingScreen />
  if (authError && !user) return <AuthScreen key={authError} initialError={authError} />
  if (!user) return <AuthScreen />
  return <GameApp user={user} />
}

export default App
