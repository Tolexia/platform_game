import { LEVEL_DEFS } from './levels.js'
import { NEWTON } from './newton.js'
import { parseLevel, createState, step, TICK_RATE, LEFT, RIGHT, JUMP } from './sim.js'
import { createClock } from './clock.js'
import { record, encodeRun, decodeRun, createPlayer, MAX_TICKS } from './codec.js'
import { createRenderer } from './render.js'
import { openStore, classicScores, safeStorage } from './store.js'
import { detect, words } from './i18n.js'
import * as audio from './audio.js'

const $ = (id) => document.getElementById(id)
const LEVELS = LEVEL_DEFS.map(parseLevel)
const COURSE = LEVELS.slice(1) // the first one is the title screen
const RESULT_SECONDS = 1.7
const WIPE_SECONDS = 0.35
const RESPAWN_SECONDS = 0.45
const IDLE_SECONDS = 10

const storage = safeStorage()
const store = openStore(storage)
const view = createRenderer($('canvas'))
const clock = createClock(TICK_RATE)
let lang = store.data.lang ?? detect()
let t = words(lang)

let level = LEVELS[0]
let state = createState(level)
let before = { ...state }
let phase = 'ready' // ready, run, dead, won, opening
let since = 0 // seconds in this phase
let run = []
let demo = null // reads Newton's inputs while the title plays by itself
let rival = null // { name, run, ticks, state, before, next }
let challenge = null // { id, run, ticks } from a link
let newtonOn = false
let falls = 0
let effort = 0 // seconds spent on this level
let touch = matchMedia('(pointer: coarse)').matches
let result = null
let toastUntil = 0

const isTitle = () => level === LEVELS[0]
const seconds = (ticks) => ticks / TICK_RATE
const clockText = (ticks) => seconds(ticks).toFixed(2)
const label = (l) => String(COURSE.indexOf(l) + 1).padStart(2, '0')

/* ---------- Levels and runs ---------- */

function load(next) {
  level = next
  falls = 0
  effort = 0
  newtonOn = false
  view.setLevel(level, isTitle() ? '' : label(level))
  if (!isTitle()) {
    store.data.last = level.id
    store.save()
  }
  begin()
  refresh()
  if (challenge?.id === level.id) toast(t.challenge(level.name[lang], `${clockText(challenge.ticks)} s`), 6)
  else if (!isTitle()) hint(level.tip?.[lang] ?? null)
}

function begin() {
  state = createState(level)
  before = { ...state }
  run = []
  demo = isTitle() ? createPlayer(decodeRun(NEWTON.home.run)) : null
  setPhase(demo ? 'run' : 'ready')
  setRival()
  // Keys held through the restart must be pressed again to count as a start.
  input.stale = input.bits()
  clock.reset()
  if (isTitle()) titleHint()
}

/** One rival at a time: Newton on request, else the challenger, else yourself. */
function setRival() {
  const best = store.data.best[level.id]
  const pick = newtonOn ? { name: t.newton, ...NEWTON[level.id] }
    : challenge?.id === level.id ? { name: t.challenger, ...challenge }
      : best?.run && !isTitle() ? { name: '', ...best } : null
  const inputs = pick && decodeRun(pick.run)
  rival = inputs ? { ...pick, inputs } : null
  if (rival) rewindRival()
}

function rewindRival() {
  rival.state = createState(level)
  rival.before = rival.state
  rival.next = createPlayer(rival.inputs)
  rival.wait = 0
}

function setPhase(name) {
  phase = name
  since = 0
}

function finish() {
  setPhase('won')
  if (demo) return
  const best = store.data.best[level.id]
  const code = encodeRun(run)
  const previous = isTitle() ? null : store.submit(level.id, state.tick, code)
  const goal = challenge?.id === level.id ? challenge.ticks : NEWTON[level.id].ticks
  const gap = `${clockText(Math.abs(goal - state.tick))} s`
  const vs = goal === challenge?.ticks ? [t.beatRival, t.behindRival] : [t.beatNewton, t.behindNewton]
  result = {
    time: clockText(state.tick),
    note: [isTitle() ? null : vs[state.tick < goal ? 0 : 1](gap), best && previous ? t.record : null].filter(Boolean).join('\n'),
  }
  refresh()
}

function advanceLevel() {
  if (isTitle()) load(COURSE.find((l) => l.id === store.data.last) ?? COURSE[0])
  else {
    const next = COURSE[COURSE.indexOf(level) + 1]
    if (next) load(next)
    else {
      load(LEVELS[0])
      openMenu(true)
    }
  }
  setPhase('opening')
}

/* ---------- One tick ---------- */

function tick() {
  const events = []
  const bits = input.bits()
  input.tapped = 0
  if (demo && bits & ~input.stale) {
    // The visitor takes the ball in mid-flight: same state, new hands.
    demo = null
    run = []
    audio.wake()
    hint(null)
  }
  if (phase === 'ready' && bits & ~input.stale) {
    setPhase('run')
    if (rival) rewindRival()
  }
  input.stale &= bits
  if (phase === 'run') {
    before = { ...state }
    const now = demo ? demo() : bits & ~input.stale
    step(level, state, now, events)
    if (!demo && run) record(run, now)
    if (state.won) finish()
    else if (state.dead || state.tick >= MAX_TICKS) {
      setPhase('dead')
      if (!demo) falls++
    }
  }
  for (const e of events) {
    view.react(e)
    if (!demo) audio.play(e)
  }
  // Newton plays in a loop until the visitor moves, then races him.
  if (rival && (phase === 'run' || (phase === 'ready' && newtonOn))) {
    rival.before = { ...rival.state }
    if (!rival.state.won && !rival.state.dead) step(level, rival.state, rival.next())
    else if (phase === 'ready' && ++rival.wait > TICK_RATE / 2) rewindRival()
  }
}

/* ---------- Frames ---------- */

let last = performance.now()
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
  last = now
  const paused = $('menu').open
  if (!paused) {
    since += dt
    if (phase === 'run' || phase === 'ready') effort += dt
    for (let n = clock.advance(dt); n > 0; n--) tick()
    progress()
  }
  render(paused ? 0 : dt, now)
}

function progress() {
  if (phase === 'dead' && since > RESPAWN_SECONDS) begin()
  else if (phase === 'won' && demo && since > 0.9) begin()
  else if (phase === 'won' && !demo && since > (isTitle() ? WIPE_SECONDS + 0.05 : RESULT_SECONDS)) advanceLevel()
  else if (phase === 'opening' && since > WIPE_SECONDS) setPhase(demo ? 'run' : 'ready')
  if (isTitle() && !demo && phase === 'run') {
    if (input.bits()) effort = 0
    else if (effort > IDLE_SECONDS) begin() // nobody there: Newton plays again
  }
  if (!isTitle() && !newtonOn && phase === 'ready' && (falls === 3 || effort > 45) && !toastUntil) {
    toast(touch ? t.hintNewtonTouch : t.hintNewton, 5)
    falls++
    effort = 0
  }
}

const mix = (a, b, k) => (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 1 ? b
  : { ...b, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k })

function render(dt, now) {
  const k = clock.alpha
  const ball = phase === 'run' ? mix(before, state, k) : state
  let wipe = null
  if (phase === 'won' && !demo) wipe = { x: level.exit.x + 0.5, y: level.exit.y, open: ease(since / WIPE_SECONDS) }
  else if (phase === 'opening') wipe = { x: ball.x, y: ball.y, open: 1 - ease(since / WIPE_SECONDS) }
  const showGhost = rival && (phase === 'run' || (phase === 'ready' && newtonOn))
  view.draw({
    focus: phase === 'ready' && showGhost && newtonOn ? rival.state : ball,
    following: !demo && (phase === 'run' || phase === 'dead' || (phase === 'ready' && (newtonOn || falls > 0))),
    ball: phase === 'dead' ? null : ball,
    ghost: showGhost ? mix(rival.before, rival.state, k) : null,
    ghostName: rival?.name,
    wipe,
  }, dt)

  const time = demo || isTitle() ? '' : clockText(state.tick)
  if ($('time').textContent !== time) $('time').textContent = time
  const showResult = phase === 'won' && !demo && !isTitle() && since > WIPE_SECONDS * 0.6
  if ($('result').hidden === showResult) {
    $('result').hidden = !showResult
    if (showResult) {
      $('resultTime').textContent = result.time
      $('resultNote').textContent = result.note
    }
  }
  if (toastUntil && now > toastUntil) {
    toastUntil = 0
    if (isTitle()) titleHint()
    else hint(newtonOn ? t.watching : null)
  } else if (!toastUntil && !isTitle() && phase === 'run' && since > 2.5) hint(null)
}

const ease = (v) => {
  const c = Math.min(1, Math.max(0, v))
  return c * c * (3 - 2 * c)
}

/* ---------- Words on screen ---------- */

function hint(text, title = false) {
  const el = $('hint')
  el.hidden = !text
  el.classList.toggle('title', title)
  if (text && el.textContent !== text) el.textContent = text
}

function toast(text, duration) {
  hint(text)
  toastUntil = performance.now() + duration * 1000
}

function titleHint() {
  if (toastUntil) return
  if (touch) return hint(t.touchTakeover, true)
  hint(t.takeover, true)
  const key = (...names) => names.map((n) => Object.assign(document.createElement('kbd'), { textContent: n }))
  $('hint').append(' ', ...key('←', '→'), ` ${t.move} `, ...key('↑'), ` ${t.jump}`)
}

function refresh() {
  document.documentElement.lang = lang
  $('number').textContent = isTitle() ? '' : label(level)
  $('name').textContent = isTitle() ? '' : level.name[lang]
  $('newton').hidden = isTitle()
  $('restart').hidden = isTitle()
  $('share').hidden = isTitle() || !store.data.best[level.id]?.run
  $('newton').setAttribute('aria-pressed', newtonOn)
  $('sound').setAttribute('aria-pressed', store.data.muted)
  const name = (id, text) => {
    $(id).title = text
    $(id).setAttribute('aria-label', text)
  }
  name('newton', `${newtonOn ? t.newtonOff : t.newtonOn} (N)`)
  name('share', t.share)
  name('restart', `${t.restart} (R)`)
  name('sound', store.data.muted ? t.sound : t.mute)
  name('open', t.levels)
  name('close', t.close)
  $('canvas').setAttribute('role', 'img')
  $('canvas').setAttribute('aria-label', level.name[lang])
}

function openMenu(finished = false) {
  const best = store.data.best
  const won = COURSE.filter((l) => best[l.id])
  const beaten = won.filter((l) => best[l.id].ticks < NEWTON[l.id].ticks).length
  const all = won.length === COURSE.length
  $('menuTitle').textContent = finished && all ? t.done : t.levels
  $('summary').textContent = [
    all ? `${t.total} : ${clockText(won.reduce((sum, l) => sum + best[l.id].ticks, 0))} s` : null,
    t.beaten(beaten, COURSE.length),
    finished && all ? t.again : null,
  ].filter(Boolean).join(' · ')
  $('grid').replaceChildren(...COURSE.map((l) => {
    const item = document.createElement('li')
    const button = document.createElement('button')
    const part = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text })
    const time = part('span', 't', best[l.id] ? `${clockText(best[l.id].ticks)} s` : '')
    time.classList.toggle('apple', best[l.id]?.ticks < NEWTON[l.id].ticks)
    button.append(part('b', '', label(l)), time, part('span', 'l', l.name[lang]))
    button.setAttribute('aria-current', l === level)
    button.onclick = () => {
      $('menu').close()
      load(l)
    }
    item.append(button)
    return item
  }))
  const scores = classicScores(storage)
  $('classic').hidden = !scores.length
  $('classic').children[0].textContent = t.classic
  $('classic').children[1].textContent = scores.map((ms) => {
    const s = ms / 1000
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`
  }).join('  ·  ')
  $('lang').textContent = t.language
  $('author').textContent = t.credits
  $('source').textContent = t.source
  if (!$('menu').open) $('menu').showModal()
}

/* ---------- Input ---------- */

const KEYS = { // physical keys: WASD on QWERTY is ZQSD on AZERTY
  ArrowLeft: LEFT, KeyA: LEFT, ArrowRight: RIGHT, KeyD: RIGHT, ArrowUp: JUMP, KeyW: JUMP, Space: JUMP,
}
const input = {
  keys: new Map(),
  fingers: new Map(),
  tapped: 0, // presses shorter than a frame still count for one tick
  stale: 0,
  bits() {
    let b = this.tapped
    for (const v of this.keys.values()) b |= v
    for (const v of this.fingers.values()) b |= v
    return b
  },
  clear() {
    this.keys.clear()
    this.fingers.clear()
    this.tapped = 0
    paintPads()
  },
}

addEventListener('keydown', (e) => {
  if ($('menu').open || e.ctrlKey || e.metaKey || e.altKey) return
  const bit = KEYS[e.code]
  if (bit) {
    if (e.code === 'Space' && document.activeElement?.tagName === 'BUTTON') return
    e.preventDefault()
    if (e.repeat) return
    audio.wake()
    press()
    input.keys.set(e.code, bit)
    input.tapped |= bit
  } else if (e.code === 'KeyR') retry()
  else if (e.code === 'KeyN') toggleNewton()
  else if (e.code === 'Escape') openMenu()
})
addEventListener('keyup', (e) => input.keys.delete(e.code))
addEventListener('blur', () => input.clear())
document.addEventListener('visibilitychange', () => {
  input.clear()
  clock.reset()
})

/** A press skips the result screen once it has been readable for a moment. */
function press() {
  if (phase === 'won' && !demo && since > 0.7) since = RESULT_SECONDS
}

function setTouch() {
  if (touch && !$('pads').hidden) return
  touch = true
  $('pads').hidden = false
  layout()
  if (demo) titleHint()
}

function steer(e) {
  const box = $('move').getBoundingClientRect()
  input.fingers.set(e.pointerId, e.clientX < box.left + box.width / 2 ? LEFT : RIGHT)
  paintPads()
}
function paintPads() {
  const bits = input.bits()
  const [l, r] = $('move').children
  l.classList.toggle('down', !!(bits & LEFT))
  r.classList.toggle('down', !!(bits & RIGHT))
  $('jump').children[0].classList.toggle('down', !!(bits & JUMP))
}
$('move').addEventListener('pointerdown', (e) => {
  e.preventDefault()
  $('move').setPointerCapture(e.pointerId)
  audio.wake()
  press()
  steer(e)
})
$('move').addEventListener('pointermove', (e) => input.fingers.has(e.pointerId) && steer(e))
$('jump').addEventListener('pointerdown', (e) => {
  e.preventDefault()
  $('jump').setPointerCapture(e.pointerId)
  audio.wake()
  press()
  input.fingers.set(e.pointerId, JUMP)
  input.tapped |= JUMP
  paintPads()
})
for (const type of ['pointerup', 'pointercancel']) {
  addEventListener(type, (e) => {
    if (input.fingers.delete(e.pointerId)) paintPads()
    audio.wake() // iOS only unlocks sound when the finger lifts
  })
}
addEventListener('pointerdown', (e) => e.pointerType === 'touch' && setTouch(), { capture: true })
addEventListener('contextmenu', (e) => e.target.closest?.('#pads, canvas') && e.preventDefault())

/* ---------- Buttons ---------- */

function retry() {
  if (isTitle() || phase === 'opening') return
  view.clearEffects()
  begin()
}
function toggleNewton() {
  if (isTitle() || phase === 'won' || phase === 'opening') return
  newtonOn = !newtonOn
  toastUntil = 0
  begin()
  hint(newtonOn ? t.watching : null)
  refresh()
}
async function share() {
  const best = store.data.best[level.id]
  if (!best?.run) return
  const url = `${location.origin}${location.pathname}#c=${level.id}.${best.run}`
  try {
    if (touch && navigator.share) await navigator.share({ title: document.title, url })
    else {
      await navigator.clipboard.writeText(url)
      toast(t.copied, 3)
    }
  } catch (error) {
    if (error.name !== 'AbortError') prompt(t.copyFailed, url)
  }
}

const click = (id, action) => $(id).addEventListener('click', () => {
  $(id).blur() // so that Space jumps again
  action()
})
click('restart', retry)
click('newton', toggleNewton)
click('share', share)
click('open', () => openMenu())
click('close', () => $('menu').close())
click('sound', () => {
  store.data.muted = !store.data.muted
  store.save()
  audio.setMuted(store.data.muted)
  audio.wake()
  refresh()
})
click('lang', () => {
  lang = lang === 'fr' ? 'en' : 'fr'
  t = words(lang)
  store.data.lang = lang
  store.save()
  setRival()
  refresh()
  if (isTitle()) titleHint()
  else hint(level.tip?.[lang] ?? null)
  openMenu()
})
$('menu').addEventListener('close', () => {
  input.clear()
  clock.reset()
})

/* ---------- Challenge links: #c=<level>.<run> ---------- */

function readLink() {
  const match = /^#c=([a-z]+)\.(.+)$/.exec(location.hash)
  if (!match) return false
  const target = COURSE.find((l) => l.id === match[1])
  const inputs = target && decodeRun(match[2])
  if (inputs) {
    // The time is not in the link: playing the run gives it, so it cannot lie.
    const s = createState(target)
    const next = createPlayer(inputs)
    const total = inputs.reduce((sum, [, n]) => sum + n, 0)
    for (let i = 0; i < total && !s.won && !s.dead; i++) step(target, s, next())
    if (s.won) {
      challenge = { id: target.id, run: match[2], ticks: s.tick }
      load(target)
      return true
    }
  }
  toast(t.badLink, 4)
  return false
}

/* ---------- Start ---------- */

function layout() {
  const w = innerWidth
  const h = innerHeight
  const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar'))
  // Portrait phones keep the lower part of the screen for the thumbs.
  const portrait = h > w * 1.2
  document.body.classList.toggle('thumbs', touch && portrait)
  view.resize(w, h, header, touch && portrait ? 130 : 0)
}
addEventListener('resize', layout)
addEventListener('hashchange', readLink)

// The poster is set in this font: wait for it, but never for long.
await Promise.race([
  document.fonts.load('100px "Archivo Black"'),
  new Promise((done) => setTimeout(done, 1500)),
]).catch(() => {})
audio.setMuted(store.data.muted)
layout()
load(LEVELS[0])
$('pads').hidden = !touch
readLink()
requestAnimationFrame((now) => {
  last = now
  requestAnimationFrame(frame)
})

/** Read by the browser checks described in docs/AMELIORATION.md. */
window.game = { get state() { return state }, get level() { return level.id }, get phase() { return phase }, get demo() { return !!demo } }
