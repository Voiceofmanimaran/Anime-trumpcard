import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Coins,
  Crown,
  Eye,
  EyeOff,
  Flame,
  Gift,
  Layers3,
  LockKeyhole,
  Mail,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserRound,
  Wallet,
} from 'lucide-react'
import {
  onAuthStateChanged,
  signOut,
} from 'firebase/auth'
import { CardPreview } from './components/CardPreview.jsx'
import { CardTile } from './components/CardTile.jsx'
import { ComputerBattle } from './components/ComputerBattle.jsx'
import { HomeNavigation, SiteHeader } from './components/SiteHeader.jsx'
import { cards } from './data/cards.js'
import { auth, isFirebaseConfigured } from './firebase.js'
import { usePlayerData } from './hooks/usePlayerData.js'
import { ensurePlayerProfile } from './services/playerProfile.js'
import { callGameFunction } from './services/gameFunctions.js'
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
        <span className="account-emblem"><Sparkles size={22} /></span>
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
          <span className="account-emblem"><Sparkles size={22} /></span>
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
          <span className="account-emblem"><Sparkles size={22} /></span>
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

function HomePage({ profile, ownedCards, onNavigate, onPreview }) {
  const featured = cards.find((card) => card.id === 'roronoa-zoro')
  const featuredSide = cards.find((card) => card.id === 'saitama')
  const highlights = ['saitama', 'itachi-uchiha', 'roronoa-zoro'].map((id) => cards.find((card) => card.id === id))
  const ownedIds = new Set(ownedCards.map((card) => card.id))
  const rarityCounts = ['C', 'B', 'A', 'S'].map((rarity) => ({
    rarity,
    count: cards.filter((card) => card.rarity === rarity).length,
  }))

  return (
    <>
      <HomeNavigation activePage="Home" onNavigate={onNavigate} />
      <section className="website-hero">
        <div className="hero-grain" />
        <div className="hero-copy">
          <div className="hero-eyebrow"><span className="eyebrow-line" /> YOUR ANIME CARD UNIVERSE <span className="eyebrow-season">SEASON 01</span></div>
          <h1>Collect your<br /><span>next legend.</span></h1>
          <p className="hero-description">Welcome back, {profile.username}. Your collection and coin wallet are saved to your Firebase player account.</p>
          <div className="hero-actions">
            <button className="button-primary" onClick={() => onNavigate('Collection')}>Explore the collection <ArrowRight size={17} /></button>
            <button className="button-quiet" onClick={() => onNavigate('Daily Rewards')}>Daily rewards <Gift size={15} /></button>
          </div>
          <div className="hero-proof">
            <div><strong>{ownedCards.length}<small> / {cards.length}</small></strong><span>CARDS COLLECTED</span></div>
            <span className="hero-stat-divider" />
            <div><strong>{formatNumber(profile.coins)}</strong><span>COIN BALANCE</span></div>
            <span className="hero-proof-caption"><ShieldCheck size={13} /> Saved to your account</span>
          </div>
        </div>
        <div className="hero-showcase">
          <div className="showcase-orbit showcase-orbit-one" />
          <div className="showcase-orbit showcase-orbit-two" />
          <div className="showcase-stamp">TV<span>01</span></div>
          <button className="showcase-card showcase-card-back" onClick={() => onPreview(featuredSide)} aria-label={`Preview ${featuredSide.name}`}>
            <img src={featuredSide.image} alt={`${featuredSide.name} original card`} />
          </button>
          <button className="showcase-card showcase-card-front" onClick={() => onPreview(featured)} aria-label={`Preview ${featured.name}`}>
            <img src={featured.image} alt={`${featured.name} original card`} />
          </button>
          <div className="showcase-caption"><span>FEATURED COLLECTIBLE</span><strong>{featured.name}</strong><small>ONE PIECE <i>·</i> RARE / B</small></div>
          <div className="showcase-index"><span>01</span><i /> {String(cards.length).padStart(2, '0')}</div>
        </div>
      </section>

      <section className="collection-facts" aria-label="Collection details">
        <div className="collection-fact"><span>01</span><div><strong>{ownedCards.length} <small>owned</small></strong><p>YOUR COLLECTION</p></div></div>
        <div className="collection-fact"><span>02</span><div><strong>{cards.length} <small>available</small></strong><p>SEASON 01 CARDS</p></div></div>
        <div className="rarity-summary">
          {rarityCounts.map(({ rarity, count }) => <span className={`rarity-count rarity-${rarity.toLowerCase()}`} key={rarity}><b>{rarity}</b>{count.toString().padStart(2, '0')}</span>)}
        </div>
      </section>

      <section className="home-feature-section">
        <div className="feature-section-heading">
          <div className="section-heading">
            <p className="eyebrow">THE SEASON 01 ROSTER</p>
            <h2>Meet the <em>legends.</em></h2>
            <p>Original artwork stays untouched. Open a card to view its attributes and collection status.</p>
          </div>
          <button className="text-button" onClick={() => onNavigate('Collection')}>VIEW ALL {cards.length} CARDS <ArrowRight size={15} /></button>
        </div>
        <div className="featured-grid">
          {highlights.map((card, index) => (
            <button className={`featured-card rarity-${card.rarity.toLowerCase()}`} key={card.id} onClick={() => onPreview(card)}>
              <img src={card.image} alt={`${card.name} original trading card artwork`} loading="lazy" />
              <span className="featured-number">CARD {String(index + 1).padStart(2, '0')}</span>
              <span className="featured-overlay"><span className="featured-rarity">{card.rarityName} · {card.rarity}</span><b>{card.name}</b><span>{card.series}{ownedIds.has(card.id) ? ' · OWNED' : ''}</span></span>
            </button>
          ))}
        </div>
        <div className="home-collection-cta">
          <div><p className="eyebrow">PLAYER WALLET</p><strong>{formatNumber(profile.coins)} coins are available in your account.</strong></div>
          <button className="button-outline" onClick={() => onNavigate('Wallet')}>Open wallet <Wallet size={15} /></button>
        </div>
      </section>

      <section className="home-profile-strip">
        <span className="profile-strip-mark"><Crown size={17} /></span>
        <div><p className="eyebrow">PLAYER PROFILE</p><strong>{profile.username}</strong><small>Daily streak: {profile.dailyStreak ?? 0} days <i>·</i> {profile.totalMatches ?? 0} matches</small></div>
        <button className="text-button" onClick={() => onNavigate('Profile')}>VIEW PROFILE <ArrowUpRight size={14} /></button>
      </section>
    </>
  )
}

function CollectionPage({ ownedIds, onPreview }) {
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  const filteredCards = useMemo(() => cards.filter((card) => {
    const matchesRarity = filter === 'All' || card.rarity === filter
    const matchesSearch = `${card.name} ${card.series}`.toLowerCase().includes(search.trim().toLowerCase())
    return matchesRarity && matchesSearch
  }), [filter, search])

  return (
    <div className="game-page-shell">
      <PageHeading eyebrow="YOUR CARD VAULT" title="Card collection" description="Every Season 01 card and its current ownership status, synced with your account." />
      <section className="collection-banner">
        <div><span className="collection-banner-icon"><Layers3 size={22} /></span><div><strong>{ownedIds.size} / {cards.length} cards</strong><small>COLLECTION COMPLETION</small></div></div>
        <div className="collection-progress"><span style={{ width: `${(ownedIds.size / cards.length) * 100}%` }} /></div>
        <span className="collection-progress-value">{Math.round((ownedIds.size / cards.length) * 100)}%</span>
      </section>
      <div className="collection-toolbar">
        <div className="filter-tabs" role="tablist" aria-label="Filter cards by rarity">
          {rarities.map((rarity) => (
            <button key={rarity.id} className={`filter-tab ${filter === rarity.id ? 'selected' : ''} ${rarity.id !== 'All' ? `filter-${rarity.id.toLowerCase()}` : ''}`} onClick={() => setFilter(rarity.id)} role="tab" aria-selected={filter === rarity.id}>
              {rarity.name}<span>{rarity.short}</span>
            </button>
          ))}
        </div>
        <label className="collection-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a character…" aria-label="Find a character" /></label>
      </div>
      <p className="results-caption">SHOWING <strong>{filteredCards.length}</strong> OF {cards.length} CHARACTERS</p>
      {filteredCards.length ? (
        <div className="card-grid">
          {filteredCards.map((card) => <CardTile key={card.id} card={card} owned={ownedIds.has(card.id)} onPreview={onPreview} />)}
        </div>
      ) : (
        <div className="empty-state"><Search size={24} /><strong>No cards found</strong><span>Try a different name or rarity filter.</span></div>
      )}
    </div>
  )
}

function ShopPage({ balance, ownedIds, busy, onPurchase, onPreview }) {
  const rows = shopRarities.map((rarity) => ({
    rarity,
    cards: cards.filter((card) => card.rarity === rarity),
  }))

  return (
    <div className="game-page-shell">
      <PageHeading
        eyebrow="CARD EXCHANGE"
        title="Card shop"
        description="Acquire individual Rare, Unique, and Mythical cards. Purchases are validated and recorded by the trusted game backend."
        action={<span className="shop-balance"><Coins size={15} /> {formatNumber(balance)} <small>LIVE BALANCE</small></span>}
      />
      {rows.map(({ rarity, cards: rarityCards }) => {
        const label = rarities.find((item) => item.id === rarity)
        return (
          <section className={`shop-rarity-section shop-rarity-${rarity.toLowerCase()}`} key={rarity}>
            <header className="shop-rarity-header">
              <span className="shop-rarity-mark">{rarity}</span>
              <div className="shop-rarity-title"><h2>{label.name} <small>{rarityCards.length} CARDS</small></h2><p>Original Season 01 artwork · secured coin purchase</p></div>
              <div className="shop-rarity-price"><span>PRICE EACH</span><strong>{formatNumber(rarityCards[0]?.price ?? 0)} COINS</strong></div>
            </header>
            <div className="shop-card-grid">
              {rarityCards.map((card) => {
                const owned = ownedIds.has(card.id)
                return (
                  <article className={`shop-card rarity-${rarity.toLowerCase()}`} key={card.id}>
                    <button className="shop-card-art" onClick={() => onPreview(card)} aria-label={`Preview ${card.name}`}>
                      <img src={card.image} alt={`${card.name} original card`} loading="lazy" />
                      <span className="shop-card-rarity">{card.rarityName}<i> / {card.rarity}</i></span>
                    </button>
                    <div className="shop-card-copy"><h3>{card.name}</h3><span>{card.series}</span></div>
                    <div className="shop-card-buy-row">
                      <span className="shop-card-price"><Coins size={13} />{formatNumber(card.price)}</span>
                      <button className="shop-buy-button" disabled={owned || busy} onClick={() => onPurchase(card)}>
                        {owned ? 'Owned' : busy ? 'Buying…' : 'Buy card'}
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

function LuckySpinPage({ profile, busy, result, revealed, onSpin, onPreview }) {
  const canUseFreeSpin = profile.freeSpinsRemaining > 0
  const canAffordPaidSpin = profile.coins >= 2000
  const resultCard = result ? cards.find((card) => card.id === result.cardId) : null

  return (
    <div className="game-page-shell">
      <PageHeading eyebrow="SERVER-ROLLED REWARDS" title="Lucky spin" description="Every result is generated on the server and saved with your player account. Rarity odds are not shown in the player interface." />
      <section className="spin-layout">
        <div className="spin-copy">
          <span className="shop-kicker"><span /> SEASON 01 · COSMIC DRAW</span>
          <h2>Claim your<br /><em>legend.</em></h2>
          <p>Reveal one character card from the complete Season 01 pool. Duplicate cards are automatically converted into coins.</p>
          <div className="spin-rules">
            <span><Gift size={15} /> Free spins remaining: <b>{profile.freeSpinsRemaining}</b></span>
            <span><Coins size={15} /> Paid spin: <b>2,000 coins</b></span>
            <span><ShieldCheck size={15} /> Secure, server-side result</span>
          </div>
          <button className="button-primary spin-button" onClick={onSpin} disabled={busy || (!canUseFreeSpin && !canAffordPaidSpin)}>
            {busy ? 'The draw is resolving…' : canUseFreeSpin ? 'Use a free spin' : 'Spin · 2,000 coins'} <ArrowRight size={16} />
          </button>
          {!canUseFreeSpin && !canAffordPaidSpin && <span className="spin-insufficient">Not enough coins for a paid spin. Claim a daily reward or earn duplicate compensation.</span>}
          <p className="spin-disclaimer">No payments are processed. Coin activity is recorded in your in-game wallet.</p>
        </div>
        <div className="draw-showcase-stage">
          <div className="draw-showcase">
            <div className="draw-showcase-heading"><div><span>TRUMPVERSE PRESENTS</span><h3>LEGENDS ASCEND</h3></div><Sparkles size={18} /></div>
            <div className="draw-poster-scene">
              <div className="draw-comic-burst" /><div className="draw-comic-halftone" /><span className="draw-poster-sfx">PULL!</span>
              <div className="draw-poster-mountain draw-poster-mountain-far" /><div className="draw-poster-mountain draw-poster-mountain-near" />
              {posterCards.map(({ card, placement }) => (
                <button className={`draw-poster-character placement-${placement} rarity-${card.rarity.toLowerCase()}`} key={card.id} onClick={() => onPreview(card)} aria-label={`Preview ${card.name}`}>
                  <img src={card.image} alt="" />
                </button>
              ))}
              <span className="draw-poster-tier tier-mythical">MYTHICAL</span><span className="draw-poster-tier tier-unique">UNIQUE</span><span className="draw-poster-tier tier-rare">RARE</span><span className="draw-poster-tier tier-common">COMMON</span>
            </div>
            <p className="draw-showcase-note">Artwork shown is from your original Season 01 card files.</p>
          </div>
          <p className="draw-stage-caption">One server-selected card · all four rarities available</p>
        </div>
      </section>

      {result && (
        <section className={`spin-result ${revealed ? 'is-revealed' : ''}`} aria-live="polite">
          <div className="spin-result-art">
            {revealed && resultCard ? <img src={resultCard.image} alt={`${resultCard.name} result card`} /> : <div className="spin-card-back"><Sparkles size={35} /><span>REVEALING</span></div>}
          </div>
          <div className="spin-result-copy">
            <p className="eyebrow">{revealed ? 'DRAW COMPLETE' : 'SECURE RESULT RECEIVED'}</p>
            <h2>{revealed ? resultCard?.name : 'Your card is unfolding…'}</h2>
            {revealed && resultCard && <>
              <span className={`rarity-pill rarity-pill-${resultCard.rarity.toLowerCase()}`}>{resultCard.rarityName} · {resultCard.rarity}</span>
              <p>{result.isDuplicate ? `Duplicate converted into ${formatNumber(result.duplicateCoins)} coins.` : 'Added to your collection and saved to Firebase.'}</p>
              {result.isFree && <small>Free spin used</small>}
              {!result.isFree && <small>{formatNumber(result.amountSpent)} coins spent</small>}
            </>}
          </div>
        </section>
      )}
    </div>
  )
}

function DailyRewardsPage({ status, loading, error, busy, onRefresh, onClaim }) {
  const claimed = status?.claimed
  const currentDay = status?.day
  const claimedDays = new Set(status?.claimedDays ?? [])
  const claimedCard = status?.cardId ? cards.find((card) => card.id === status.cardId) : null

  return (
    <div className="game-page-shell">
      <PageHeading eyebrow="CONSECUTIVE LOGIN BONUS" title="Daily rewards" description="Claim once per UTC calendar day. The trusted game backend validates your streak and atomically records every reward." />
      <section className="daily-hero">
        <div className="daily-hero-icon"><Flame size={27} /></div>
        <div className="daily-hero-copy">
          <span className="eyebrow">YOUR CURRENT STREAK</span>
          <strong>{status?.claimed ? status.day : status?.day ?? '—'} <small>{status?.claimed || status?.day ? 'DAY' : ''}</small></strong>
          <p>{loading ? 'Checking secure UTC reward status…' : error ? 'Secure reward status is unavailable; no reward has been claimed.' : claimed ? 'Today’s reward has been claimed.' : 'Claim today to keep your consecutive streak.'}</p>
        </div>
        <div className="daily-claim-card">
          <span>{error ? 'STATUS UNAVAILABLE' : claimed ? 'CLAIMED TODAY' : 'TODAY’S REWARD'}</span>
          <strong><Coins size={17} /> {status ? formatNumber(status.coins) : '—'}</strong>
          {status?.grantsRareCard && <small>+ a random Rare card</small>}
          {status?.day === 30 && <small>Includes the 10,000-coin milestone bonus</small>}
          {claimed && claimedCard && <small>{status.duplicateCoins ? `${claimedCard.name} duplicate converted into ${formatNumber(status.duplicateCoins)} coins` : `${claimedCard.name} added to your collection`}</small>}
          <button className="button-primary" onClick={onClaim} disabled={!status || loading || busy || claimed || Boolean(error)}>
            {busy ? 'Claiming…' : claimed ? 'Reward claimed' : 'Claim reward'}
          </button>
        </div>
      </section>
      {error && <div className="firebase-inline-error" role="alert"><span>{error}</span><button className="button-outline" onClick={onRefresh}>Retry status check</button></div>}
      <section className="daily-calendar-panel">
        <div className="daily-calendar-heading"><div><p className="eyebrow">SEASONAL LOGIN TRACK</p><h2>30 days. One growing streak.</h2></div><span>EVERY 7TH DAY · RARE CARD</span></div>
        <div className="daily-calendar">
          {Array.from({ length: 30 }, (_, index) => {
            const day = index + 1
            const reward = day * 100 + (day === 30 ? 10000 : 0)
            const isMilestone = day % 7 === 0
            return (
              <div className={`daily-day ${claimedDays.has(day) ? 'is-complete' : ''} ${day === currentDay && !claimed ? 'is-today' : ''} ${isMilestone ? 'is-milestone' : ''}`} key={day}>
                <span>DAY {String(day).padStart(2, '0')}</span>
                <strong>{isMilestone ? <Gift size={16} /> : <Coins size={15} />}</strong>
                <small>{formatNumber(reward)}</small>
                {day === 30 && <i>+10K BONUS</i>}
              </div>
            )
          })}
        </div>
        <p className="daily-calendar-note">Rewards are based on the server’s UTC date. Missing a UTC calendar day restarts the streak at Day 1. Day 30 awards 13,000 coins total.</p>
      </section>
    </div>
  )
}

function WalletPage({ profile, transactions }) {
  return (
    <div className="game-page-shell">
      <PageHeading eyebrow="PLAYER ECONOMY" title="Coin wallet" description="Your balance and ledger entries are stored in the D1-backed game service." />
      <section className="wallet-hero">
        <div className="wallet-hero-copy"><span className="wallet-label"><Coins size={14} /> CURRENT BALANCE</span><h2>{formatNumber(profile.coins)} <span>coins</span></h2><p>Your balance is validated and updated by the trusted game backend.</p></div>
        <span className="wallet-hero-icon"><Wallet size={38} /></span>
        <div className="wallet-spark wallet-spark-one" /><div className="wallet-spark wallet-spark-two" />
      </section>
      <section className="wallet-metrics">
        <div className="wallet-metric"><span className="wallet-metric-icon earned"><ArrowDownLeft size={18} /></span><span>Total earned</span><strong>{formatNumber(profile.totalCoinsEarned)} <small>coins</small></strong><span className="wallet-foot-label">Server-recorded rewards</span></div>
        <div className="wallet-metric"><span className="wallet-metric-icon spent"><ArrowUpRight size={18} /></span><span>Total spent</span><strong>{formatNumber(profile.totalCoinsSpent)} <small>coins</small></strong><span className="wallet-foot-label">Shop and paid spins</span></div>
        <div className="wallet-metric"><span className="wallet-metric-icon held"><Flame size={18} /></span><span>Daily streak</span><strong>{profile.dailyStreak ?? 0} <small>days</small></strong><span className="wallet-foot-label">Last login: {profile.lastLoginDate ?? 'Not recorded'}</span></div>
        <div className="wallet-metric"><span className="wallet-metric-icon held"><Trophy size={18} /></span><span>Matches played</span><strong>{formatNumber(profile.totalMatches)} <small>matches</small></strong><span className="wallet-foot-label">Battle arena is not live yet</span></div>
        <div className="wallet-metric"><span className="wallet-metric-icon earned"><Check size={18} /></span><span>Matches won</span><strong>{formatNumber(profile.totalWins)} <small>wins</small></strong><span className="wallet-foot-label">Only completed matches count</span></div>
      </section>
      <section className="ledger-panel">
        <div className="section-heading"><p className="eyebrow">ACCOUNTING LEDGER</p><h3>Recent transactions</h3></div>
        {transactions.length ? (
          <div className="transaction-list">
            {transactions.map((transaction) => (
              <article className="transaction-row" key={transaction.id}>
                <span className={`transaction-icon ${transaction.amount >= 0 ? 'is-credit' : 'is-debit'}`}>{transaction.amount >= 0 ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}</span>
                <div className="transaction-copy"><strong>{transaction.description}</strong><small>{formatDateTime(transaction.createdAt)}</small></div>
                <strong className={`transaction-amount ${transaction.amount >= 0 ? 'is-credit' : 'is-debit'}`}>{transaction.amount > 0 ? '+' : ''}{formatNumber(transaction.amount)} <small>coins</small></strong>
              </article>
            ))}
          </div>
        ) : (
          <div className="ledger-empty"><Wallet size={22} /><strong>No transactions yet</strong><span>Daily rewards, purchases, and spins will appear here after they complete.</span></div>
        )}
      </section>
    </div>
  )
}

function ProfilePage({ profile, ownedCards, onNavigate }) {
  const stats = [
    { label: 'Cards collected', value: `${ownedCards.length} / ${cards.length}`, icon: Layers3, color: 'blue' },
    { label: 'Matches played', value: formatNumber(profile.totalMatches), icon: Trophy, color: 'gold' },
    { label: 'Matches won', value: formatNumber(profile.totalWins), icon: Check, color: 'pink' },
  ]

  return (
    <div className="game-page-shell">
      <PageHeading eyebrow="YOUR ACCOUNT" title="Player profile" description="Identity and progression values loaded from your Firebase player document." />
      <section className="profile-hero">
        <div className="profile-cover"><span className="cover-star cover-star-a">✦</span><span className="cover-star cover-star-b">✧</span><span className="cover-caption">SEASON 01 · PLAYER PROFILE</span></div>
        <div className="profile-main">
          <div className="profile-avatar">{profile.username.slice(0, 1).toUpperCase()}<span className="online-dot" /></div>
          <div className="profile-identity"><span className="profile-rank"><Crown size={12} /> TRUMPVERSE PLAYER</span><h2>{profile.username}</h2><p>{profile.email}</p></div>
          <button className="button-outline profile-collection-button" onClick={() => onNavigate('Collection')}>View collection <ChevronRight size={15} /></button>
        </div>
        <div className="profile-level-progress"><span>DAILY STREAK</span><span className="progress-track"><i style={{ width: `${Math.min((profile.dailyStreak ?? 0) / 30 * 100, 100)}%` }} /></span><span><b>{profile.dailyStreak ?? 0}</b> / 30 days</span></div>
      </section>
      <section className="profile-stat-grid">
        {stats.map(({ label, value, icon: Icon, color }) => (
          <div className="metric-card" key={label}><span className={`metric-icon ${color}`}><Icon size={19} /></span><span className="metric-meta"><span>{label}</span><strong>{value}</strong></span></div>
        ))}
      </section>
      <div className="profile-footnote"><ShieldCheck size={16} /><span>Player UID: <code>{profile.uid}</code><br />Account created {formatDate(profile.createdAt)}. Passwords are handled only by Firebase Authentication.</span></div>
    </div>
  )
}

function GameApp({ user }) {
  const [activePage, setActivePage] = useState('Home')
  const [theme, setTheme] = useState('dark')
  const [previewCard, setPreviewCard] = useState(null)
  const [toast, setToast] = useState(null)
  const [busyAction, setBusyAction] = useState('')
  const [dailyStatus, setDailyStatus] = useState(null)
  const [dailyLoading, setDailyLoading] = useState(false)
  const [dailyError, setDailyError] = useState('')
  const [spinResult, setSpinResult] = useState(null)
  const [spinRevealed, setSpinRevealed] = useState(false)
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

  useEffect(() => {
    if (!spinResult) return undefined
    setSpinRevealed(false)
    const timer = window.setTimeout(() => setSpinRevealed(true), 850)
    return () => window.clearTimeout(timer)
  }, [spinResult])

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
      return null
    } finally {
      actionLock.current = false
      setBusyAction('')
    }
  }, [notify, refreshPlayerData])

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
          <button className="button-outline" onClick={() => signOut(auth)}>Sign out</button>
        </section>
      </main>
    )
  }
  if (!profile) return <ProfileSetup user={user} onComplete={refreshPlayerData} />

  const purchase = async (card) => {
    const result = await performAction('purchaseCard', { cardId: card.id, requestId: newRequestId() })
    if (result) notify('Card Purchased Successfully!')
  }
  const spin = async () => {
    setSpinResult(null)
    const result = await performAction('spinForCard', { requestId: newRequestId() })
    if (result) setSpinResult(result)
  }
  const claimDailyReward = async () => {
    const result = await performAction('claimDailyReward', {})
    if (!result) return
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
      notify(`Day ${result.day} reward claimed. Duplicate Rare card converted into ${formatNumber(result.duplicateCoins)} coins.`)
    } else {
      notify(`Day ${result.day} reward claimed.`)
    }
  }
  const handleSignOut = async () => {
    try {
      await signOut(auth)
    } catch (signOutError) {
      notify(friendlyError(signOutError), 'error')
    }
  }

  return (
    <div className={`website-shell theme-${theme}`}>
      <SiteHeader
        activePage={activePage}
        onNavigate={setActivePage}
        theme={theme}
        onThemeToggle={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
        profile={profile}
        onSignOut={handleSignOut}
        busy={Boolean(busyAction)}
      />
      <main className="site-main">
        {activePage === 'Home' && <HomePage profile={profile} ownedCards={ownedCards} onNavigate={setActivePage} onPreview={setPreviewCard} />}
        {activePage === 'Collection' && <CollectionPage ownedIds={ownedIds} onPreview={setPreviewCard} />}
        {activePage === 'Shop' && <ShopPage balance={profile.coins} ownedIds={ownedIds} busy={Boolean(busyAction)} onPurchase={purchase} onPreview={setPreviewCard} />}
        {activePage === 'Lucky Spin' && <LuckySpinPage profile={profile} busy={busyAction === 'spinForCard'} result={spinResult} revealed={spinRevealed} onSpin={spin} onPreview={setPreviewCard} />}
        {activePage === 'Daily Rewards' && <DailyRewardsPage status={dailyStatus} loading={dailyLoading} error={dailyError} busy={busyAction === 'claimDailyReward'} onRefresh={loadDailyStatus} onClaim={claimDailyReward} />}
        {activePage === 'Wallet' && <WalletPage profile={profile} transactions={transactions} />}
        {activePage === 'Profile' && <ProfilePage profile={profile} ownedCards={ownedCards} onNavigate={setActivePage} />}
        {activePage === 'Play vs Computer' && <ComputerBattle balance={profile.coins} ownedCards={ownedCards} onPlayerDataChange={refreshPlayerData} />}
        <footer className="site-footer">
          <a className="footer-brand" href="#home" onClick={(event) => { event.preventDefault(); setActivePage('Home') }}>TRUMP<span>VERSE</span></a>
          <span>ANIME CARD GAME <i>·</i> FIREBASE AUTH · D1</span>
          <span>Original artwork stays yours.</span>
        </footer>
      </main>
      <CardPreview card={previewCard} owned={previewCard ? ownedIds.has(previewCard.id) : false} onClose={() => setPreviewCard(null)} />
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
