/**
 * Synthesized Concert Grand Piano adventure soundtrack engine for Home ('home')
 * and Play vs Computer ('battle'), using Web Audio API with zero external audio assets.
 */

const midiToFreq = (midi) => 440 * 2 ** ((midi - 69) / 12)

// Standard MIDI note helper constants for readable compositions
const N = {
  F1: 29, G1: 31, Ab1: 32, A1: 33, Bb1: 34, B1: 35,
  C2: 36, D2: 38, Eb2: 39, E2: 40, F2: 41, Fs2: 42, G2: 43, Ab2: 44, A2: 45, Bb2: 46, B2: 47,
  C3: 48, Cs3: 49, D3: 50, Eb3: 51, E3: 52, F3: 53, Fs3: 54, G3: 55, Ab3: 56, A3: 57, Bb3: 58, B3: 59,
  C4: 60, Cs4: 61, D4: 62, Eb4: 63, E4: 64, F4: 65, Fs4: 66, G4: 67, Ab4: 68, A4: 69, Bb4: 70, B4: 71,
  C5: 72, Cs5: 73, D5: 74, Eb5: 75, E5: 76, F5: 77, Fs5: 78, G5: 79, Ab5: 80, A5: 81, Bb5: 82, B5: 83,
  C6: 84, Cs6: 85, D6: 86, Eb6: 87, E6: 88, Fs6: 90,
}

/**
 * Track 1: "Astral Journey" — Warm, hopeful anime adventure grand piano loop (D Major, 108 BPM, 32 beats / 8 bars)
 */
const HOME_ADVENTURE_SCORE = {
  bpm: 108,
  lengthBeats: 32,
  notes: [
    // Bar 1: Dmaj9 flowing left hand + soaring theme
    [0, N.D3, 1.8, 0.48], [0.5, N.A3, 1.4, 0.42], [1, N.Fs4, 1.3, 0.44], [1.5, N.E4, 1.2, 0.38],
    [2, N.D3, 1.8, 0.44], [2.5, N.A3, 1.4, 0.40], [3, N.Fs4, 1.3, 0.44], [3.5, N.A4, 1.2, 0.42],
    [0, N.Fs5, 1.5, 0.72], [1.5, N.A5, 1.0, 0.68], [2.5, N.B5, 1.0, 0.74], [3.5, N.A5, 0.9, 0.64],

    // Bar 2: Bm7 nostalgic lift
    [4, N.B2, 1.8, 0.48], [4.5, N.Fs3, 1.4, 0.42], [5, N.D4, 1.4, 0.44], [5.5, N.A4, 1.2, 0.40],
    [6, N.B2, 1.8, 0.44], [6.5, N.Fs3, 1.4, 0.40], [7, N.D4, 1.4, 0.44], [7.5, N.Fs4, 1.2, 0.40],
    [4, N.Fs5, 1.4, 0.72], [5.5, N.E5, 0.8, 0.62], [6.5, N.D5, 1.6, 0.68],

    // Bar 3: Gmaj7 wide horizon
    [8, N.G2, 1.8, 0.50], [8.5, N.D3, 1.5, 0.42], [9, N.B3, 1.5, 0.44], [9.5, N.Fs4, 1.3, 0.40],
    [10, N.G3, 1.8, 0.44], [10.5, N.D4, 1.4, 0.42], [11, N.B4, 1.2, 0.44], [11.5, N.D5, 1.0, 0.40],
    [8, N.B4, 0.9, 0.65], [9, N.D5, 0.9, 0.70], [10, N.G5, 1.2, 0.78], [11.5, N.Fs5, 0.9, 0.68],

    // Bar 4: A7sus4 -> A7 cadence
    [12, N.A2, 1.8, 0.48], [12.5, N.E3, 1.5, 0.42], [13, N.D4, 1.4, 0.44], [13.5, N.A4, 1.2, 0.40],
    [14, N.A2, 1.8, 0.46], [14.5, N.E3, 1.4, 0.42], [15, N.Cs4, 1.4, 0.44], [15.5, N.G4, 1.1, 0.40],
    [12, N.E5, 1.8, 0.72], [14, N.Cs5, 1.0, 0.64], [15, N.E5, 1.1, 0.68],

    // Bar 5: F#m7 -> Bm7 emotional climb
    [16, N.Fs2, 1.8, 0.50], [16.5, N.Cs3, 1.4, 0.42], [17, N.A3, 1.4, 0.44], [17.5, N.E4, 1.2, 0.40],
    [18, N.B2, 1.8, 0.48], [18.5, N.Fs3, 1.4, 0.42], [19, N.D4, 1.4, 0.44], [19.5, N.A4, 1.2, 0.40],
    [16, N.A5, 1.4, 0.76], [17.5, N.Cs6, 0.9, 0.74], [18.5, N.D6, 1.3, 0.82], [19.75, N.Cs6, 0.7, 0.68],

    // Bar 6: Em9 shimmering arpeggio
    [20, N.E2, 1.8, 0.48], [20.5, N.B2, 1.5, 0.42], [21, N.G3, 1.4, 0.44], [21.5, N.D4, 1.3, 0.42],
    [22, N.Fs4, 1.5, 0.44], [22.5, N.B4, 1.3, 0.44], [23, N.G4, 1.2, 0.40], [23.5, N.B3, 1.1, 0.36],
    [20, N.B5, 1.5, 0.76], [21.5, N.A5, 0.9, 0.68], [22.5, N.G5, 1.4, 0.70],

    // Bar 7: Gmaj7 -> Em7/A adventure peak
    [24, N.G2, 1.8, 0.50], [24.5, N.D3, 1.5, 0.42], [25, N.B3, 1.4, 0.44], [25.5, N.Fs4, 1.2, 0.40],
    [26, N.A2, 1.8, 0.48], [26.5, N.E3, 1.4, 0.42], [27, N.B3, 1.4, 0.44], [27.5, N.G4, 1.1, 0.40],
    [24, N.Fs5, 1.0, 0.74], [25, N.A5, 1.0, 0.76], [26, N.D6, 1.3, 0.84], [27.5, N.B5, 0.9, 0.72],

    // Bar 8: A7 -> D resolution turnaround
    [28, N.A2, 1.8, 0.48], [28.5, N.E3, 1.4, 0.42], [29, N.Cs4, 1.4, 0.44], [29.5, N.A4, 1.2, 0.40],
    [30, N.A2, 1.5, 0.44], [30.5, N.E3, 1.2, 0.40], [31, N.G4, 1.0, 0.38], [31.5, N.Cs4, 0.9, 0.36],
    [28, N.A5, 1.4, 0.76], [29.5, N.G5, 0.8, 0.66], [30.5, N.E5, 1.4, 0.64],
  ],
}

/**
 * Track 2: "Nebula Clash" — Fast, urgent anime battle piano loop (C Minor, 144 BPM, 32 beats / 8 bars)
 */
/**
 * Track 2: "Nebula Clash (Overdrive)" — Intense 168 BPM anime boss-duel grand piano storm (C Minor, 32 beats / 8 bars)
 */
const BATTLE_ARENA_SCORE = {
  bpm: 168,
  lengthBeats: 32,
  notes: [
    // Bar 1: Relentless Cm 16th-note driving ostinato + octave strikes
    [0, N.C2, 0.7, 0.78], [0, N.C3, 0.7, 0.68], [0.5, N.G3, 0.35, 0.54], [0.75, N.C4, 0.35, 0.52],
    [1, N.Eb3, 0.45, 0.60], [1.5, N.G3, 0.35, 0.56], [1.75, N.Eb4, 0.35, 0.54],
    [2, N.C2, 0.7, 0.74], [2, N.C3, 0.7, 0.66], [2.5, N.G3, 0.35, 0.54], [2.75, N.D4, 0.35, 0.54],
    [3, N.Eb3, 0.45, 0.60], [3.5, N.G3, 0.35, 0.56], [3.75, N.C4, 0.35, 0.54],
    [0, N.G5, 0.45, 0.90], [0, N.G4, 0.45, 0.72], [0.5, N.C5, 0.22, 0.78], [0.75, N.D5, 0.22, 0.80],
    [1, N.Eb5, 0.45, 0.88], [1.5, N.G5, 0.22, 0.84], [1.75, N.F5, 0.22, 0.80],
    [2, N.Eb5, 0.45, 0.88], [2.5, N.D5, 0.22, 0.82], [2.75, N.C5, 0.22, 0.78],
    [3, N.D5, 0.45, 0.86], [3.5, N.Eb5, 0.22, 0.82], [3.75, N.G5, 0.22, 0.86],

    // Bar 2: Abmaj7 thunderous drops + ascending cascade
    [4, N.Ab1, 0.7, 0.78], [4, N.Ab2, 0.7, 0.68], [4.5, N.Eb3, 0.35, 0.54], [4.75, N.Ab3, 0.35, 0.54],
    [5, N.C3, 0.45, 0.60], [5.5, N.Eb3, 0.35, 0.56], [5.75, N.C4, 0.35, 0.54],
    [6, N.Ab1, 0.7, 0.74], [6, N.Ab2, 0.7, 0.66], [6.5, N.Eb3, 0.35, 0.54], [6.75, N.Bb3, 0.35, 0.54],
    [7, N.C3, 0.45, 0.60], [7.5, N.Eb3, 0.35, 0.58], [7.75, N.C4, 0.35, 0.56],
    [4, N.Ab5, 0.45, 0.92], [4, N.Ab4, 0.45, 0.74], [4.5, N.G5, 0.22, 0.82], [4.75, N.F5, 0.22, 0.78],
    [5, N.Eb5, 0.45, 0.86], [5.5, N.F5, 0.22, 0.80], [5.75, N.G5, 0.22, 0.84],
    [6, N.Ab5, 0.45, 0.90], [6.5, N.Bb5, 0.22, 0.86], [6.75, N.C6, 0.22, 0.90],
    [7, N.Bb5, 0.45, 0.88], [7.5, N.Ab5, 0.22, 0.84], [7.75, N.G5, 0.22, 0.86],

    // Bar 3: Fm intense 16th storm
    [8, N.F1, 0.7, 0.78], [8, N.F2, 0.7, 0.68], [8.5, N.C3, 0.35, 0.56], [8.75, N.F3, 0.35, 0.54],
    [9, N.Ab2, 0.45, 0.60], [9.5, N.C3, 0.35, 0.56], [9.75, N.Ab3, 0.35, 0.54],
    [10, N.F1, 0.7, 0.74], [10, N.F2, 0.7, 0.66], [10.5, N.C3, 0.35, 0.56], [10.75, N.G3, 0.35, 0.56],
    [11, N.Ab2, 0.45, 0.60], [11.5, N.C3, 0.35, 0.58], [11.75, N.F3, 0.35, 0.56],
    [8, N.C6, 0.45, 0.94], [8, N.C5, 0.45, 0.76], [8.5, N.Bb5, 0.22, 0.84], [8.75, N.Ab5, 0.22, 0.82],
    [9, N.G5, 0.45, 0.86], [9.5, N.F5, 0.22, 0.80], [9.75, N.Eb5, 0.22, 0.80],
    [10, N.F5, 0.35, 0.86], [10.5, N.G5, 0.22, 0.84], [10.75, N.Ab5, 0.22, 0.86],
    [11, N.Bb5, 0.35, 0.88], [11.5, N.C6, 0.22, 0.92], [11.75, N.D6, 0.22, 0.94],

    // Bar 4: G7 Phrygian harmonic-minor lightning sweep
    [12, N.G1, 0.7, 0.82], [12, N.G2, 0.7, 0.72], [12.5, N.D3, 0.35, 0.58], [12.75, N.G3, 0.35, 0.58],
    [13, N.B2, 0.45, 0.62], [13.5, N.D3, 0.35, 0.58], [13.75, N.F3, 0.35, 0.58],
    [14, N.G1, 0.7, 0.80], [14, N.G2, 0.7, 0.70], [14.5, N.B2, 0.35, 0.60], [14.75, N.D3, 0.35, 0.62],
    [15, N.G3, 0.45, 0.64], [15.5, N.B3, 0.35, 0.64], [15.75, N.D4, 0.35, 0.66],
    [12, N.G5, 0.4, 0.92], [12, N.G4, 0.4, 0.74], [12.5, N.F5, 0.22, 0.84], [12.75, N.D5, 0.22, 0.82],
    [13, N.B4, 0.22, 0.80], [13.25, N.D5, 0.22, 0.82], [13.5, N.F5, 0.22, 0.84], [13.75, N.Ab5, 0.22, 0.88],
    [14, N.G5, 0.22, 0.90], [14.25, N.B5, 0.22, 0.90], [14.5, N.D6, 0.22, 0.94], [14.75, N.F5, 0.22, 0.88],
    [15, N.G5, 0.22, 0.90], [15.25, N.Ab5, 0.22, 0.90], [15.5, N.B5, 0.22, 0.92], [15.75, N.D6, 0.22, 0.95],

    // Bar 5: Cm -> Bb double-octave boss clash
    [16, N.C2, 0.7, 0.82], [16, N.C3, 0.7, 0.72], [16.5, N.G3, 0.35, 0.58], [16.75, N.Eb4, 0.35, 0.58],
    [17, N.Eb3, 0.45, 0.62], [17.5, N.G3, 0.35, 0.58], [17.75, N.C4, 0.35, 0.58],
    [18, N.Bb1, 0.7, 0.78], [18, N.Bb2, 0.7, 0.68], [18.5, N.F3, 0.35, 0.56], [18.75, N.D4, 0.35, 0.56],
    [19, N.D3, 0.45, 0.60], [19.5, N.F3, 0.35, 0.58], [19.75, N.Bb3, 0.35, 0.58],
    [16, N.C6, 0.45, 0.95], [16, N.C5, 0.45, 0.78], [16.5, N.G5, 0.22, 0.84], [16.75, N.C6, 0.22, 0.88],
    [17, N.Eb6, 0.45, 0.96], [17, N.Eb5, 0.45, 0.78], [17.5, N.D6, 0.22, 0.90], [17.75, N.C6, 0.22, 0.88],
    [18, N.Bb5, 0.45, 0.92], [18, N.Bb4, 0.45, 0.76], [18.5, N.F5, 0.22, 0.82], [18.75, N.Bb5, 0.22, 0.86],
    [19, N.D6, 0.45, 0.94], [19, N.D5, 0.45, 0.76], [19.5, N.C6, 0.22, 0.88], [19.75, N.Bb5, 0.22, 0.86],

    // Bar 6: Ab -> Eb/G rapid sword clash
    [20, N.Ab1, 0.7, 0.78], [20, N.Ab2, 0.7, 0.68], [20.5, N.Eb3, 0.35, 0.56], [20.75, N.C4, 0.35, 0.56],
    [21, N.C3, 0.45, 0.60], [21.5, N.Eb3, 0.35, 0.56], [21.75, N.Ab3, 0.35, 0.56],
    [22, N.G1, 0.7, 0.78], [22, N.G2, 0.7, 0.68], [22.5, N.Eb3, 0.35, 0.56], [22.75, N.Bb3, 0.35, 0.56],
    [23, N.Bb2, 0.45, 0.60], [23.5, N.Eb3, 0.35, 0.58], [23.75, N.G3, 0.35, 0.58],
    [20, N.Ab5, 0.45, 0.92], [20, N.Ab4, 0.45, 0.74], [20.5, N.C6, 0.22, 0.90], [20.75, N.Bb5, 0.22, 0.86],
    [21, N.Ab5, 0.45, 0.88], [21.5, N.G5, 0.22, 0.84], [21.75, N.F5, 0.22, 0.82],
    [22, N.G5, 0.45, 0.92], [22, N.G4, 0.45, 0.74], [22.5, N.Eb5, 0.22, 0.82], [22.75, N.G5, 0.22, 0.86],
    [23, N.Bb5, 0.45, 0.90], [23.5, N.G5, 0.22, 0.84], [23.75, N.Eb5, 0.22, 0.82],

    // Bar 7: Fm -> F#dim7 surging climax climb
    [24, N.F1, 0.7, 0.80], [24, N.F2, 0.7, 0.70], [24.5, N.C3, 0.35, 0.58], [24.75, N.Ab3, 0.35, 0.58],
    [25, N.Ab2, 0.45, 0.62], [25.5, N.C3, 0.35, 0.58], [25.75, N.F3, 0.35, 0.58],
    [26, N.Fs2, 0.7, 0.80], [26, N.C3, 0.7, 0.70], [26.5, N.Eb3, 0.35, 0.60], [26.75, N.A3, 0.35, 0.60],
    [27, N.C3, 0.45, 0.64], [27.5, N.Eb3, 0.35, 0.62], [27.75, N.A3, 0.35, 0.62],
    [24, N.F5, 0.35, 0.88], [24.5, N.Ab5, 0.22, 0.88], [24.75, N.C6, 0.22, 0.92],
    [25, N.Eb6, 0.45, 0.94], [25.5, N.C6, 0.22, 0.88], [25.75, N.Ab5, 0.22, 0.86],
    [26, N.A5, 0.35, 0.92], [26, N.A4, 0.35, 0.74], [26.5, N.C6, 0.22, 0.92], [26.75, N.Eb6, 0.22, 0.95],
    [27, N.C6, 0.35, 0.90], [27.5, N.A5, 0.22, 0.86], [27.75, N.Fs5, 0.22, 0.86],

    // Bar 8: G7 thunderous double-octave finale back to Bar 1
    [28, N.G1, 0.8, 0.85], [28, N.G2, 0.8, 0.75], [28.5, N.D3, 0.35, 0.62], [28.75, N.G3, 0.35, 0.62],
    [29, N.B2, 0.45, 0.66], [29.5, N.D3, 0.35, 0.62], [29.75, N.F3, 0.35, 0.62],
    [30, N.G1, 0.8, 0.84], [30, N.G2, 0.8, 0.74], [30.5, N.D3, 0.35, 0.64], [30.75, N.G3, 0.35, 0.64],
    [31, N.B2, 0.45, 0.68], [31.5, N.D3, 0.35, 0.66], [31.75, N.G2, 0.35, 0.68],
    [28, N.G5, 0.45, 0.95], [28, N.G4, 0.45, 0.78], [28.5, N.F5, 0.22, 0.88], [28.75, N.D5, 0.22, 0.86],
    [29, N.Eb5, 0.45, 0.92], [29.5, N.D5, 0.22, 0.86], [29.75, N.C5, 0.22, 0.84],
    [30, N.D5, 0.35, 0.92], [30, N.D4, 0.35, 0.74], [30.5, N.G5, 0.22, 0.90], [30.75, N.B5, 0.22, 0.92],
    [31, N.D6, 0.35, 0.96], [31.5, N.B5, 0.22, 0.90], [31.75, N.G5, 0.22, 0.92],
  ],
}

class GrandPianoEngine {
  constructor() {
    this.ctx = null
    this.masterGain = null
    this.reverbSend = null
    this.schedulerId = 0
    this.activeTrack = null
    this.enabled = false
    this.nextBeatTime = 0
    this.currentBeat = 0
    this.lookaheadSeconds = 0.28
    this.schedulerIntervalMs = 70
  }

  ensureGraph() {
    if (typeof window === 'undefined') return null
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return null
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx()
      } catch {
        return null
      }
    }
    if (!this.masterGain && this.ctx) {
      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = 0.34

      // Warm sustain-pedal hall reverb using filtered short stereo delay feedback
      const delay = this.ctx.createDelay(1.0)
      delay.delayTime.value = 0.14
      const feedback = this.ctx.createGain()
      feedback.gain.value = 0.26
      const damp = this.ctx.createBiquadFilter()
      damp.type = 'lowpass'
      damp.frequency.value = 2100

      this.reverbSend = this.ctx.createGain()
      this.reverbSend.gain.value = 0.22

      this.reverbSend.connect(delay)
      delay.connect(damp)
      damp.connect(feedback)
      feedback.connect(delay)
      damp.connect(this.masterGain)

      this.masterGain.connect(this.ctx.destination)
    }
    return this.ctx
  }

  unlock() {
    const ctx = this.ensureGraph()
    if (ctx && ctx.state === 'suspended') {
      ctx.resume()
        .then(() => {
          if (this.enabled) this.scheduleWindow()
        })
        .catch(() => {})
    }
  }

  playPianoNote(midi, startTime, durationSeconds, velocity = 0.65, intense = false) {
    const ctx = this.ensureGraph()
    if (!ctx || !this.masterGain || ctx.state !== 'running') return

    const freq = midiToFreq(midi)
    const noteGain = ctx.createGain()
    const toneFilter = ctx.createBiquadFilter()

    toneFilter.type = 'lowpass'
    const peakCutoff = Math.min(8800, freq * ((intense ? 5.6 : 4.2) + velocity * (intense ? 4.2 : 3.4)))
    const tailCutoff = Math.max(280, freq * (intense ? 1.85 : 1.45))
    toneFilter.frequency.setValueAtTime(peakCutoff, startTime)
    toneFilter.frequency.exponentialRampToValueAtTime(tailCutoff, startTime + Math.max(0.16, durationSeconds * 0.72))
    toneFilter.Q.value = intense ? 1.05 : 0.75

    const peakLevel = (intense ? 0.145 : 0.13) * velocity
    const releaseTail = intense
      ? Math.min(0.65, Math.max(0.16, durationSeconds * 0.55))
      : Math.min(1.4, Math.max(0.28, durationSeconds * 0.9))
    noteGain.gain.setValueAtTime(0.0001, startTime)
    noteGain.gain.linearRampToValueAtTime(peakLevel, startTime + 0.009)
    noteGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakLevel * 0.34), startTime + Math.max(0.09, durationSeconds * 0.38))
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSeconds + releaseTail)

    // Multi-harmonic piano string voices with slight unison detune
    const partials = [
      { ratio: 1, type: 'triangle', weight: 0.72, detune: -1.5 },
      { ratio: 1, type: 'sine', weight: 0.45, detune: 1.5 },
      { ratio: 2, type: 'sine', weight: 0.32, detune: 0.8 },
      { ratio: 3, type: 'sine', weight: 0.13, detune: -1.2 },
    ]

    const stopAt = startTime + durationSeconds + releaseTail + 0.04
    for (const partial of partials) {
      const osc = ctx.createOscillator()
      const partialGain = ctx.createGain()
      osc.type = partial.type
      osc.frequency.setValueAtTime(freq * partial.ratio, startTime)
      osc.detune.setValueAtTime(partial.detune, startTime)
      partialGain.gain.value = partial.weight
      osc.connect(partialGain)
      partialGain.connect(toneFilter)
      osc.start(startTime)
      osc.stop(stopAt)
    }

    toneFilter.connect(noteGain)
    noteGain.connect(this.masterGain)
    if (this.reverbSend) {
      noteGain.connect(this.reverbSend)
    }
  }

  scheduleWindow() {
    const ctx = this.ctx
    if (!ctx || !this.enabled || !this.activeTrack) return
    if (ctx.state === 'suspended') return

    const score = this.activeTrack === 'battle' ? BATTLE_ARENA_SCORE : HOME_ADVENTURE_SCORE
    const secPerBeat = 60 / score.bpm

    if (this.nextBeatTime < ctx.currentTime - 0.5) {
      this.nextBeatTime = ctx.currentTime + 0.04
    }

    const windowEnd = ctx.currentTime + this.lookaheadSeconds
    const stepSize = 0.25

    const intense = this.activeTrack === 'battle'
    while (this.nextBeatTime < windowEnd) {
      const loopBeat = ((this.currentBeat % score.lengthBeats) + score.lengthBeats) % score.lengthBeats
      for (const [noteBeat, midi, durBeats, velocity] of score.notes) {
        if (Math.abs(noteBeat - loopBeat) < 0.001) {
          this.playPianoNote(midi, this.nextBeatTime, durBeats * secPerBeat, velocity, intense)
        }
      }
      this.currentBeat += stepSize
      this.nextBeatTime += stepSize * secPerBeat
    }
  }

  start(track) {
    const ctx = this.ensureGraph()
    if (!ctx) return
    if (this.enabled && this.activeTrack === track && this.schedulerId && ctx.state === 'running') {
      return
    }
    this.unlock()
    if (this.activeTrack !== track) {
      this.activeTrack = track
      this.currentBeat = 0
      this.nextBeatTime = ctx.currentTime + 0.05
    }
    this.enabled = true
    if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(ctx.currentTime)
      this.masterGain.gain.setTargetAtTime(0.34, ctx.currentTime, 0.08)
    }
    if (!this.schedulerId) {
      this.schedulerId = window.setInterval(() => this.scheduleWindow(), this.schedulerIntervalMs)
    }
    this.scheduleWindow()
  }

  stop() {
    this.enabled = false
    if (this.schedulerId) {
      window.clearInterval(this.schedulerId)
      this.schedulerId = 0
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05)
    }
  }
}

const pianoEngine = new GrandPianoEngine()

export function syncPianoMusic({ track, enabled }) {
  if (!enabled || (typeof document !== 'undefined' && document.hidden)) {
    pianoEngine.stop()
    return
  }
  pianoEngine.start(track === 'battle' ? 'battle' : 'home')
}

export function unlockPianoMusic() {
  pianoEngine.unlock()
}

export function stopPianoMusic() {
  pianoEngine.stop()
}
