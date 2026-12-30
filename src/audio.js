// Every sound is synthesised: nothing to download, nothing to credit.
let ctx = null
let out = null
let muted = false
let step = 0
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17]
const note = (n) => 220 * 2 ** (n / 12)

/** Browsers only allow sound after a gesture: call this from one. */
export function wake() {
  if (muted) return
  try {
    if (!ctx) {
      ctx = new AudioContext()
      out = ctx.createGain()
      out.gain.value = 0.22
      out.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  } catch {
    ctx = null // no audio device: the game is fine without
  }
}

export function setMuted(value) {
  muted = value
  if (ctx && muted) ctx.suspend().catch(() => {})
}

function tone(type, from, to, length, gain, delay = 0) {
  const t = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + length)
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(gain, t + 0.006)
  env.gain.exponentialRampToValueAtTime(0.001, t + length)
  osc.connect(env).connect(out)
  osc.start(t)
  osc.stop(t + length + 0.02)
}

export function play(e) {
  if (!ctx || muted || ctx.state !== 'running') return
  if (e.type === 'jump') {
    // Upside down, the scale goes down as well.
    step = (step + (e.g > 0 ? 1 : SCALE.length - 1)) % SCALE.length
    const f = note(SCALE[step])
    tone('triangle', f, f * (e.g > 0 ? 1.5 : 0.67), 0.16, 0.5)
  } else if (e.type === 'land') tone('sine', 120, 55, 0.09, Math.min(0.7, e.speed / 30))
  else if (e.type === 'flip') tone('sawtooth', e.g < 0 ? 110 : 330, e.g < 0 ? 330 : 110, 0.22, 0.16)
  else if (e.type === 'portal') {
    tone('sine', 880, 220, 0.12, 0.45)
    tone('sine', 220, 880 + e.speed * 25, 0.2, 0.45, 0.05)
  } else if (e.type === 'die') tone('square', 200, 40, 0.28, 0.3)
  else if (e.type === 'win') [0, 7, 12, 16].forEach((n, i) => tone('triangle', note(n), note(n), 0.4, 0.4, i * 0.07))
}
