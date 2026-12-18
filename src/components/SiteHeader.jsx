import { useEffect, useState } from 'react'
import {
  Award,
  Dices,
  Gift,
  House,
  Layers3,
  LogOut,
  Menu,
  Moon,
  Music,
  ShoppingBag,
  SlidersHorizontal,
  Sun,
  Swords,
  UserRound,
  VolumeX,
  X,
} from 'lucide-react'
import brandLogo from '../assets/brand-logo.png'
import { playSoundEffect } from '../utils/soundEffects.js'
import { GoldCoin } from './GoldCoin.jsx'

const navigation = [
  { label: 'Home', hint: 'Overview', tone: 'violet', icon: House },
  { label: 'Collection', hint: 'Your vault', tone: 'cyan', icon: Layers3 },
  { label: 'Shop', hint: 'Buy cards', tone: 'gold', icon: ShoppingBag },
  { label: 'Lucky Spin', hint: 'Cosmic draw', tone: 'magenta', icon: Dices },
  { label: 'Daily Rewards', hint: 'Login bonus', tone: 'coral', icon: Gift },
  { label: 'Profile', hint: 'Player card', tone: 'emerald', icon: UserRound },
  { label: 'Achievements', hint: 'Milestones', tone: 'gold', icon: Award },
  { label: 'Play vs Computer', shortLabel: 'VS Computer', hint: 'Battle AI', tone: 'arena', icon: Swords },
]

const mobileDockItems = [
  { label: 'Home', shortLabel: 'Home', icon: House },
  { label: 'Collection', shortLabel: 'Cards', icon: Layers3 },
  { label: 'Shop', shortLabel: 'Shop', icon: ShoppingBag },
  { label: 'Lucky Spin', shortLabel: 'Spin', icon: Dices },
  { label: 'Play vs Computer', shortLabel: 'Battle', icon: Swords },
]

export function HomeNavigation({ activePage, onNavigate, freeSpins = 0, soundEnabled = true }) {
  return (
    <nav className="home-navigation" aria-label="Game menu">
      <div className="home-navigation-heading">
        <span className="home-navigation-title"><i className="home-menu-pulse" aria-hidden="true" /> ISSUE #01 · GAME MENU</span>
        <small>8 COMIC PANELS</small>
      </div>
      <div className="home-navigation-links">
        {navigation.map(({ label, shortLabel, hint, tone, icon: Icon }, index) => (
          <button
            key={label}
            type="button"
            className={`home-navigation-link tone-${tone} ${activePage === label ? 'active' : ''}`}
            onPointerEnter={(event) => {
              if (event.pointerType !== 'touch') playSoundEffect('menuHover', soundEnabled)
            }}
            onClick={() => {
              playSoundEffect('menuPress', soundEnabled)
              onNavigate(label)
            }}
            aria-current={activePage === label ? 'page' : undefined}
          >
            <span className="home-nav-index">{String(index + 1).padStart(2, '0')}</span>
            <span className="home-nav-icon"><Icon size={16} /></span>
            <span className="home-nav-copy">
              <strong>{shortLabel ?? label}</strong>
              <small>{hint}</small>
            </span>
            {label === 'Lucky Spin' && freeSpins > 0 && (
              <span className="nav-badge" aria-label={`${freeSpins} free spins`}>{freeSpins}</span>
            )}
          </button>
        ))}
      </div>
    </nav>
  )
}

export function MobileBottomNav({ activePage, onNavigate, freeSpins = 0, soundEnabled = true }) {
  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile quick navigation">
      {mobileDockItems.map(({ label, shortLabel, icon: Icon }) => (
        <button
          key={label}
          type="button"
          className={`mobile-bottom-link ${activePage === label ? 'active' : ''}`}
          onClick={() => {
            playSoundEffect('menuPress', soundEnabled)
            onNavigate(label)
          }}
          aria-current={activePage === label ? 'page' : undefined}
        >
          <span className="mobile-bottom-icon">
            <Icon size={18} />
            {label === 'Lucky Spin' && freeSpins > 0 && <i className="mobile-bottom-dot" aria-hidden="true" />}
          </span>
          <span>{shortLabel}</span>
        </button>
      ))}
    </nav>
  )
}

export function SiteHeader({
  activePage,
  onNavigate,
  theme,
  onThemeToggle,
  musicEnabled = true,
  soundEnabled = true,
  onMusicToggle,
  onOpenSettings,
  profile,
  onSignOut,
  busy,
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const freeSpins = profile?.freeSpinsRemaining ?? 0

  useEffect(() => {
    if (!menuOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [menuOpen])

  const navigate = (page) => {
    setMenuOpen(false)
    onNavigate(page)
  }

  return (
    <header className={`site-header ${activePage === 'Home' ? 'has-home-menu' : ''}`}>
      <div className="site-header-inner">
        <a
          className="site-brand"
          href="#home"
          onClick={(event) => {
            event.preventDefault()
            navigate('Home')
          }}
          aria-label="Trumpverse home"
        >
          <img className="brand-logo-img" src={brandLogo} alt="Anime Trump Card logo" />
          <span className="brand-wordmark">TRUMP<span>VERSE</span><small>ANIME CARD GAME</small></span>
        </a>

        <nav className={`site-nav ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
          {navigation.map(({ label, shortLabel, icon: Icon }) => (
            <button
              key={label}
              type="button"
              className={`site-nav-link ${activePage === label ? 'active' : ''}`}
              onPointerEnter={(event) => {
                if (event.pointerType !== 'touch') playSoundEffect('menuHover', soundEnabled)
              }}
              onClick={() => {
                playSoundEffect('menuPress', soundEnabled)
                navigate(label)
              }}
              aria-current={activePage === label ? 'page' : undefined}
            >
              <Icon size={15} />
              <span>{shortLabel ?? label}</span>
              {label === 'Lucky Spin' && freeSpins > 0 && (
                <span className="nav-badge">{freeSpins}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="site-header-actions">
          <button
            type="button"
            className="header-wallet"
            onClick={() => navigate('Wallet')}
            aria-label={`Wallet balance: ${profile?.coins ?? 0} coins`}
          >
            <GoldCoin size={18} /><span>{new Intl.NumberFormat('en-US').format(profile?.coins ?? 0)}</span>
          </button>
          <button
            type="button"
            className={`music-toggle icon-button ${musicEnabled ? 'is-playing' : ''}`}
            onClick={onMusicToggle}
            aria-label={musicEnabled ? 'Mute piano music' : 'Play piano music'}
            title={musicEnabled ? 'Piano music: On (click to mute)' : 'Piano music: Off (click to play)'}
            aria-pressed={musicEnabled}
          >
            {musicEnabled ? <Music size={17} /> : <VolumeX size={17} />}
          </button>
          <button
            type="button"
            className="theme-toggle icon-button"
            onClick={onThemeToggle}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            type="button"
            className="settings-toggle icon-button"
            onClick={() => {
              setMenuOpen(false)
              onOpenSettings()
            }}
            aria-label="Open game and display settings"
            title="Settings"
          >
            <SlidersHorizontal size={17} />
          </button>
          <button
            type="button"
            className="header-collection-link"
            onClick={onSignOut}
            disabled={busy}
            aria-label="Sign out"
          >
            <LogOut size={15} /><span>Sign out</span>
          </button>
          <button
            type="button"
            className="menu-toggle icon-button"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  )
}
