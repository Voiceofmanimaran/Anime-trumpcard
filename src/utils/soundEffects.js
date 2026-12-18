let audioContext = null
let lastMenuHoverAt = 0

function getAudioContext() {
  if (typeof window === 'undefined') return null
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) return null
  if (!audioContext) {
    try {
      audioContext = new AudioCtx()
    } catch {
      return null
    }
  }
  if (audioContext.state === 'suspended') {
    audioContext.resume().catch(() => {})
  }
  return audioContext
}

function playTone(frequency, { duration = 0.08, type = 'sine', gain = 0.035, delay = 0, slideTo = null } = {}) {
  const ctx = getAudioContext()
  if (!ctx) return

  const startTime = ctx.currentTime + delay
  const oscillator = ctx.createOscillator()
  const envelope = ctx.createGain()

  oscillator.type = type
  oscillator.frequency.setValueAtTime(frequency, startTime)
  if (slideTo) {
    oscillator.frequency.exponentialRampToValueAtTime(slideTo, startTime + duration)
  }

  envelope.gain.setValueAtTime(0.0001, startTime)
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.01)
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)

  oscillator.connect(envelope)
  envelope.connect(ctx.destination)

  oscillator.start(startTime)
  oscillator.stop(startTime + duration + 0.02)
}

/**
 * Plays subtle synthesized UI, comic menu key, and game feedback sounds when audio is enabled.
 */
export function playSoundEffect(kind, enabled) {
  if (!enabled) return

  if (kind === 'menuHover') {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (now - lastMenuHoverAt < 65) return
    lastMenuHoverAt = now
    playTone(580, { duration: 0.036, type: 'triangle', gain: 0.028, slideTo: 880 })
  } else if (kind === 'menuPress') {
    playTone(320, { duration: 0.055, type: 'triangle', gain: 0.042, slideTo: 520 })
    playTone(680, { duration: 0.075, type: 'sine', gain: 0.034, delay: 0.028, slideTo: 1040 })
  } else if (kind === 'click') {
    playTone(540, { duration: 0.045, type: 'triangle', gain: 0.022 })
  } else if (kind === 'reward') {
    playTone(523.25, { duration: 0.09, type: 'triangle', gain: 0.032, delay: 0 })
    playTone(659.25, { duration: 0.1, type: 'triangle', gain: 0.032, delay: 0.07 })
    playTone(783.99, { duration: 0.15, type: 'triangle', gain: 0.035, delay: 0.14 })
  } else if (kind === 'win') {
    playTone(587.33, { duration: 0.09, type: 'sine', gain: 0.035, delay: 0 })
    playTone(739.99, { duration: 0.1, type: 'sine', gain: 0.035, delay: 0.08 })
    playTone(880, { duration: 0.18, type: 'triangle', gain: 0.04, delay: 0.16 })
  } else if (kind === 'round') {
    playTone(440, { duration: 0.07, type: 'sine', gain: 0.026, delay: 0 })
    playTone(554.37, { duration: 0.09, type: 'sine', gain: 0.026, delay: 0.06 })
  } else if (kind === 'error') {
    playTone(220, { duration: 0.12, type: 'sawtooth', gain: 0.02, delay: 0 })
  }
}
