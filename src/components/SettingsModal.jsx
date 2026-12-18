import { useEffect } from 'react'
import {
  Check,
  LayoutGrid,
  Moon,
  Music,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Swords,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { ACCENT_PRESETS } from '../hooks/useSettings.js'
import { playSoundEffect } from '../utils/soundEffects.js'

function SegmentedOption({ options, value, onChange, ariaLabel }) {
  return (
    <div className="settings-segmented" role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={value === option.value ? 'is-active' : ''}
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
        >
          {option.icon}
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  )
}

function ToggleRow({ title, description, checked, onChange, icon }) {
  return (
    <div className="settings-row">
      <div className="settings-row-copy">
        <strong>{icon}{title}</strong>
        <span>{description}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`settings-switch ${checked ? 'is-on' : ''}`}
        onClick={() => onChange(!checked)}
        aria-label={title}
      >
        <span className="settings-switch-thumb" />
      </button>
    </div>
  )
}

/**
 * Modal for configuring UI theme, accent palette, motion, sound, and battle preferences.
 */
export function SettingsModal({ open, settings, onUpdate, onReset, onClose }) {
  useEffect(() => {
    if (!open) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  const updateWithClick = (key, value) => {
    onUpdate(key, value)
    if (key === 'soundEffects') {
      playSoundEffect('reward', value)
    } else {
      playSoundEffect('click', settings.soundEffects)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title">
        <header className="settings-modal-header">
          <div className="settings-modal-title">
            <span className="settings-title-icon"><SlidersHorizontal size={18} /></span>
            <div>
              <p className="eyebrow">PREFERENCES</p>
              <h2 id="settings-modal-title">Game & Display Settings</h2>
            </div>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close settings">
            <X size={18} />
          </button>
        </header>

        <div className="settings-modal-body">
          <section className="settings-group">
            <h3><Sparkles size={14} /> Appearance</h3>
            <div className="settings-row">
              <div className="settings-row-copy">
                <strong>Comic ink mode</strong>
                <span>Switch between classic white-paper manga and noir black comic panels.</span>
              </div>
              <SegmentedOption
                ariaLabel="Color mode"
                value={settings.theme}
                onChange={(val) => updateWithClick('theme', val)}
                options={[
                  { value: 'light', label: 'White Paper', icon: <Sun size={13} /> },
                  { value: 'dark', label: 'Black Ink', icon: <Moon size={13} /> },
                ]}
              />
            </div>

            <div className="settings-row settings-row-stack">
              <div className="settings-row-copy">
                <strong>Accent palette</strong>
                <span>Customize highlights, buttons, and cosmic borders.</span>
              </div>
              <div className="settings-accent-grid" role="group" aria-label="Accent palette">
                {Object.values(ACCENT_PRESETS).map((preset) => {
                  const selected = settings.accent === preset.id
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`settings-accent-chip ${selected ? 'is-selected' : ''}`}
                      onClick={() => updateWithClick('accent', preset.id)}
                      aria-pressed={selected}
                    >
                      <span className="settings-accent-swatch" style={{ background: preset.swatch }}>
                        {selected && <Check size={11} />}
                      </span>
                      <span>{preset.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </section>

          <section className="settings-group">
            <h3><LayoutGrid size={14} /> Collection & Cards</h3>
            <div className="settings-row">
              <div className="settings-row-copy">
                <strong>Grid density</strong>
                <span>Fit more cards per row on desktop and tablet screens.</span>
              </div>
              <SegmentedOption
                ariaLabel="Grid density"
                value={settings.cardDensity}
                onChange={(val) => updateWithClick('cardDensity', val)}
                options={[
                  { value: 'comfortable', label: 'Comfortable' },
                  { value: 'compact', label: 'Compact' },
                ]}
              />
            </div>

            <ToggleRow
              title="Show ownership badges"
              description="Display collected badges on cards in your Collection."
              checked={settings.showCardOwnedBadges}
              onChange={(val) => updateWithClick('showCardOwnedBadges', val)}
            />
          </section>

          <section className="settings-group">
            <h3><Swords size={14} /> Battle, Motion & Sound</h3>
            <div className="settings-row">
              <div className="settings-row-copy">
                <strong>Default battle difficulty</strong>
                <span>Pre-select your preferred arena tier when entering VS Computer.</span>
              </div>
              <SegmentedOption
                ariaLabel="Default battle difficulty"
                value={settings.defaultBattleDifficulty}
                onChange={(val) => updateWithClick('defaultBattleDifficulty', val)}
                options={[
                  { value: 'easy', label: 'Easy' },
                  { value: 'hard', label: 'Hard' },
                  { value: 'extreme', label: 'Extreme' },
                ]}
              />
            </div>

            <ToggleRow
              title="Fast battle start"
              description="Skip the coin-toss intro overlay when starting a new VS Computer match."
              checked={settings.skipTossAnimation}
              onChange={(val) => updateWithClick('skipTossAnimation', val)}
            />

            <ToggleRow
              icon={settings.musicEnabled ? <Music size={14} /> : <VolumeX size={14} />}
              title="Piano adventure music"
              description="Play looping grand piano themes — Astral Journey on Home and Nebula Clash in VS Computer battles."
              checked={settings.musicEnabled}
              onChange={(val) => updateWithClick('musicEnabled', val)}
            />

            <ToggleRow
              icon={settings.soundEffects ? <Volume2 size={14} /> : <VolumeX size={14} />}
              title="Sound effects"
              description="Play subtle synthesized feedback tones for spins, rewards, and battles."
              checked={settings.soundEffects}
              onChange={(val) => updateWithClick('soundEffects', val)}
            />

            <ToggleRow
              title="Reduced motion"
              description="Minimize floating animations, card transitions, and spin reveal delays."
              checked={settings.reducedMotion}
              onChange={(val) => updateWithClick('reducedMotion', val)}
            />
          </section>
        </div>

        <footer className="settings-modal-footer">
          <button
            type="button"
            className="button-outline"
            onClick={() => {
              onReset()
              playSoundEffect('click', settings.soundEffects)
            }}
          >
            <RotateCcw size={14} /> Reset defaults
          </button>
          <span className="settings-local-note">Saved locally in this browser.</span>
          <button type="button" className="button-primary settings-done-button" onClick={onClose}>
            Done
          </button>
        </footer>
      </section>
    </div>
  )
}
