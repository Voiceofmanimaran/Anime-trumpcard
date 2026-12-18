import { useCallback, useEffect, useState } from 'react'

export const SETTINGS_STORAGE_KEY = 'trumpverse.settings.v2'

export const ACCENT_PRESETS = {
  violet: {
    id: 'violet',
    label: 'Cosmic Violet',
    swatch: '#c08aff',
    dark: {
      accent: '#c08aff',
      accentDark: '#915fe4',
      accentWash: 'rgba(172, 108, 255, 0.16)',
      cyan: '#67e4ff',
    },
    light: {
      accent: '#754bd5',
      accentDark: '#5739ad',
      accentWash: 'rgba(112, 75, 208, 0.12)',
      cyan: '#087caa',
    },
  },
  cyan: {
    id: 'cyan',
    label: 'Neon Cyan',
    swatch: '#5be4ff',
    dark: {
      accent: '#5be4ff',
      accentDark: '#239ec4',
      accentWash: 'rgba(91, 228, 255, 0.16)',
      cyan: '#c496ff',
    },
    light: {
      accent: '#087caa',
      accentDark: '#055e82',
      accentWash: 'rgba(8, 124, 170, 0.12)',
      cyan: '#754bd5',
    },
  },
  crimson: {
    id: 'crimson',
    label: 'Crimson Ember',
    swatch: '#ff7a98',
    dark: {
      accent: '#ff7a98',
      accentDark: '#d6456b',
      accentWash: 'rgba(255, 122, 152, 0.16)',
      cyan: '#ffc96e',
    },
    light: {
      accent: '#c7375c',
      accentDark: '#9f2344',
      accentWash: 'rgba(199, 55, 92, 0.11)',
      cyan: '#b87616',
    },
  },
  gold: {
    id: 'gold',
    label: 'Imperial Gold',
    swatch: '#ffca66',
    dark: {
      accent: '#ffca66',
      accentDark: '#c98e2a',
      accentWash: 'rgba(255, 202, 102, 0.16)',
      cyan: '#7be3ff',
    },
    light: {
      accent: '#b67812',
      accentDark: '#8c5a08',
      accentWash: 'rgba(182, 120, 18, 0.12)',
      cyan: '#087caa',
    },
  },
}

export function getDefaultSettings() {
  const prefersReducedMotion = typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  return {
    theme: 'light',
    accent: 'violet',
    reducedMotion: prefersReducedMotion,
    soundEffects: true,
    musicEnabled: true,
    cardDensity: 'comfortable',
    defaultBattleDifficulty: 'easy',
    skipTossAnimation: false,
    showCardOwnedBadges: true,
  }
}

function normalizeSettings(raw) {
  const defaults = getDefaultSettings()
  if (!raw || typeof raw !== 'object') return defaults

  return {
    theme: raw.theme === 'light' ? 'light' : 'dark',
    accent: Object.hasOwn(ACCENT_PRESETS, raw.accent) ? raw.accent : defaults.accent,
    reducedMotion: typeof raw.reducedMotion === 'boolean' ? raw.reducedMotion : defaults.reducedMotion,
    soundEffects: typeof raw.soundEffects === 'boolean' ? raw.soundEffects : defaults.soundEffects,
    musicEnabled: typeof raw.musicEnabled === 'boolean' ? raw.musicEnabled : defaults.musicEnabled,
    cardDensity: raw.cardDensity === 'compact' ? 'compact' : 'comfortable',
    defaultBattleDifficulty: ['easy', 'hard', 'extreme'].includes(raw.defaultBattleDifficulty)
      ? raw.defaultBattleDifficulty
      : defaults.defaultBattleDifficulty,
    skipTossAnimation: typeof raw.skipTossAnimation === 'boolean' ? raw.skipTossAnimation : defaults.skipTossAnimation,
    showCardOwnedBadges: typeof raw.showCardOwnedBadges === 'boolean' ? raw.showCardOwnedBadges : defaults.showCardOwnedBadges,
  }
}

function loadSavedSettings() {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY)
    return raw ? normalizeSettings(JSON.parse(raw)) : getDefaultSettings()
  } catch {
    return getDefaultSettings()
  }
}

/**
 * Manages persisted user UI, accessibility, and gameplay preferences.
 */
export function useSettings() {
  const [settings, setSettings] = useState(loadSavedSettings)

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // Ignore storage write failures in restricted browsing contexts.
    }
  }, [settings])

  const updateSetting = useCallback((key, value) => {
    setSettings((current) => normalizeSettings({ ...current, [key]: value }))
  }, [])

  const resetSettings = useCallback(() => {
    setSettings(getDefaultSettings())
  }, [])

  return { settings, updateSetting, resetSettings }
}
