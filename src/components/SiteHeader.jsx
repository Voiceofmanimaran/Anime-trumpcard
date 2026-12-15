import { useState } from 'react'
import {
  Coins,
  Dices,
  Gift,
  House,
  Layers3,
  LogOut,
  Menu,
  Moon,
  ShoppingBag,
  Sparkles,
  Sun,
  Swords,
  UserRound,
  Wallet,
  X,
} from 'lucide-react'

const navigation = [
  { label: 'Home', icon: House },
  { label: 'Collection', icon: Layers3 },
  { label: 'Shop', icon: ShoppingBag },
  { label: 'Lucky Spin', icon: Dices },
  { label: 'Daily Rewards', icon: Gift },
  { label: 'Wallet', icon: Wallet },
  { label: 'Profile', icon: UserRound },
  { label: 'Play vs Computer', shortLabel: 'VS Computer', icon: Swords },
]

export function HomeNavigation({ activePage, onNavigate }) {
  return (
    <nav className="home-navigation" aria-label="Game menu">
      <div className="home-navigation-heading">
        <span>GAME MENU</span>
        <small>QUICK ACCESS</small>
      </div>
      <div className="home-navigation-links">
        {navigation.map(({ label, icon: Icon }) => (
          <button
            key={label}
            className={`home-navigation-link ${activePage === label ? 'active' : ''}`}
            onClick={() => onNavigate(label)}
            aria-current={activePage === label ? 'page' : undefined}
          >
            <Icon size={16} />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  )
}

export function SiteHeader({ activePage, onNavigate, theme, onThemeToggle, profile, onSignOut, busy }) {
  const [menuOpen, setMenuOpen] = useState(false)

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
          <span className="brand-emblem"><Sparkles size={18} /></span>
          <span className="brand-wordmark">TRUMP<span>VERSE</span><small>ANIME CARD GAME</small></span>
        </a>

        <nav className={`site-nav ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
          {navigation.map(({ label, shortLabel, icon: Icon }) => (
            <button
              key={label}
              className={`site-nav-link ${activePage === label ? 'active' : ''}`}
              onClick={() => navigate(label)}
              aria-current={activePage === label ? 'page' : undefined}
            >
              <Icon size={15} />
              <span>{shortLabel ?? label}</span>
            </button>
          ))}
        </nav>

        <div className="site-header-actions">
          <button className="header-wallet" onClick={() => navigate('Wallet')} aria-label={`Wallet balance: ${profile?.coins ?? 0} coins`}>
            <Coins size={15} /><span>{new Intl.NumberFormat('en-US').format(profile?.coins ?? 0)}</span>
          </button>
          <button className="theme-toggle icon-button" onClick={onThemeToggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button className="header-collection-link" onClick={onSignOut} disabled={busy}>
            <LogOut size={15} /><span>Sign out</span>
          </button>
          <button className="menu-toggle icon-button" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen}>
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  )
}
