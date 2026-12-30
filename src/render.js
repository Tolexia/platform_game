// Draws the game as a poster in two printings: ink on paper, and its negative
// wherever gravity is reversed. Everything still is printed once per size on an
// offscreen sheet; a frame copies that sheet and adds what moves.
import { W, H, isSolid, inField } from './sim.js'

const POSITIVE = { paper: '#f3f0e8', ink: '#141414', faint: '#e5e0d3', ball: '#1a3fe0', a: '#0092b8', b: '#0c8a4d', ghost: '#8a857a' }
const NEGATIVE = { paper: '#141414', ink: '#f3f0e8', faint: '#262626', ball: '#7c9dff', a: '#27d3f5', b: '#3fe093', ghost: '#8a857a' }
const RED = '#e3241b'
const ORANGE = '#ff8a00'
const DISPLAY = '"Archivo Black", "Arial Black", sans-serif'
const TAU = Math.PI * 2

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false })
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let level = null
  let number = ''
  let sheet = null
  let fieldPath = null
  let size = { w: 1, h: 1, dpr: 1, header: 0, footer: 0 }
  let view = { s: 1, x: 0, y: 0 }
  let zoom = 0 // 0 shows the whole sheet, 1 follows the ball (portrait only)
  let camX = 0
  let shake = 0
  let squash = 0
  let spin = 0
  const trail = []
  const bits = []
  const rings = []

  function resize(w, h, header, footer) {
    // Two is plenty for flat shapes, and phones with three would pay double.
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    size = { w, h, dpr, header, footer }
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    if (level) paint()
  }

  function scales() {
    const room = size.h - size.header - size.footer
    const fit = Math.min(size.w / W, room / H)
    const near = Math.max(fit, Math.min(size.w / 20, room / H))
    return { fit, near, room }
  }

  function setLevel(next, label) {
    level = next
    number = label
    zoom = 0
    camX = level.start.x
    clearEffects()
    paint()
  }

  function clearEffects() {
    trail.length = bits.length = rings.length = 0
    shake = squash = 0
  }

  function paint() {
    fieldPath = new Path2D()
    for (let x = 0; x < W; x++) {
      let from = -1
      for (let y = 0; y <= H; y++) {
        const on = y < H && level.field[y * W + x]
        if (on && from < 0) from = y
        else if (!on && from >= 0) {
          fieldPath.rect(x - 0.01, from, 1.02, y - from)
          from = -1
        }
      }
    }
    for (const w of level.words ?? []) if (w.flip) fieldPath.rect(w.x, w.y, w.w, w.h + 0.02)
    // At the exact size it is shown at, so that copying it never resamples.
    const px = scales().near * size.dpr
    sheet = document.createElement('canvas')
    sheet.width = Math.round(W * px)
    sheet.height = Math.round(H * px)
    const c = sheet.getContext('2d', { alpha: false })
    c.scale(sheet.width / W, sheet.height / H)
    print(c, POSITIVE)
    if (!level.emitters.length) return
    c.clip(fieldPath)
    print(c, NEGATIVE)
  }

  function print(c, p) {
    c.fillStyle = p.paper
    c.fillRect(0, 0, W, H)

    c.fillStyle = p.faint
    c.font = `15px ${DISPLAY}`
    c.textAlign = 'right'
    c.textBaseline = 'alphabetic'
    c.fillText(number, W - 0.6, H - 3.2)

    c.fillStyle = p.ink
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (level.map[y][x] !== '#' && level.map[y][x] !== '^') continue
        let end = x
        while (end < W && (level.map[y][end] === '#' || level.map[y][end] === '^')) end++
        const below = y + 1 < H && level.solid[(y + 1) * W + x] ? 0.03 : 0
        c.fillRect(x, y, end - x, 1 + below)
        x = end
      }
    }
    // Where the negative meets a wall, a paper line keeps the wall readable.
    if (p === NEGATIVE) {
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (!level.field[y * W + x]) continue
          for (const d of [-1, 1]) if (isSolid(level, x + d, y)) c.fillRect(d < 0 ? x : x + 0.88, y, 0.12, 1.01)
          if (isSolid(level, x, y - 1) && level.map[y - 1]?.[x] !== 'W') c.fillRect(x - 0.01, y, 1.02, 0.14)
          if (isSolid(level, x, y + 1) && level.map[y + 1]?.[x] !== '^') c.fillRect(x, y + 0.88, 1, 0.12)
        }
      }
    }
    for (const w of level.words ?? []) paintWord(c, w, p.ink)
    c.fillStyle = ORANGE
    for (const e of level.emitters) c.fillRect(e.x - 0.01, e.y, 1.02, 0.3)
    c.fillStyle = p.ink
    for (const s of level.spikes) paintSpike(c, s)
    for (const o of level.portals) paintPortal(c, o, p)
    paintDoor(c, p)
  }

  /** Stretches a word so that its ink fills the block the ball collides with. */
  function paintWord(c, w, ink) {
    c.save()
    c.font = `100px ${DISPLAY}`
    c.textAlign = 'left'
    c.textBaseline = 'alphabetic'
    const m = c.measureText(w.text)
    const flat = c.measureText('E') // flat letters set the height; round ones overshoot
    c.translate(w.x + w.w / 2, w.y + w.h / 2)
    if (w.flip) c.rotate(Math.PI)
    c.scale(w.w / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight), w.h / flat.actualBoundingBoxAscent)
    c.fillStyle = ink
    c.fillText(w.text, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, flat.actualBoundingBoxAscent / 2)
    c.restore()
  }

  function paintSpike(c, s) {
    c.save()
    c.translate(s.x + 0.5, s.y + 0.5)
    c.rotate({ up: 0, right: 1, down: 2, left: 3 }[s.dir] * Math.PI / 2)
    c.beginPath()
    for (const x of [-0.5, -1 / 6, 1 / 6]) {
      c.moveTo(x, 0.52)
      c.lineTo(x + 1 / 6, -0.42)
      c.lineTo(x + 1 / 3, 0.52)
    }
    c.fill()
    c.restore()
  }

  /** The two pairs differ by colour and by the number of dots. */
  function paintPortal(c, o, p) {
    c.save()
    c.translate(o.x, o.y)
    c.rotate(Math.atan2(o.ny, o.nx))
    c.fillStyle = p[o.pair]
    c.beginPath()
    c.roundRect(-0.34, -1, 0.5, 2, 0.16)
    c.fill()
    c.fillStyle = POSITIVE.paper
    for (const y of o.pair === 'a' ? [0] : [-0.25, 0.25]) {
      c.beginPath()
      c.arc(-0.09, y, 0.12, 0, TAU)
      c.fill()
    }
    c.restore()
  }

  function paintDoor(c, p) {
    const { x, y } = level.exit
    const hanging = inField(level, x + 0.5, y + 0.5) && isSolid(level, x, y - 1)
    c.fillStyle = RED
    const top = hanging ? y : y - 0.7
    c.fillRect(x, top, 1, 1.7)
    c.fillStyle = p.paper
    c.beginPath()
    c.arc(x + 0.74, hanging ? y + 0.75 : y + 0.15, 0.11, 0, TAU)
    c.fill()
  }

  /** What the simulation reports becomes movement on the page. */
  function react(e) {
    const calm = reduced.matches
    if (e.type === 'land') {
      squash = Math.min(0.45, e.speed / 55)
      if (!calm && e.speed > 20) shake = Math.max(shake, 0.12)
      burst(e.x, e.y + e.g * 0.4, Math.min(8, e.speed / 3), 3, 'ink')
    } else if (e.type === 'jump') {
      squash = -0.3
      burst(e.x, e.y + e.g * 0.4, 4, 3, 'ink')
    } else if (e.type === 'portal') {
      rings.push({ x: e.x, y: e.y, t: 0, c: e.pair }, { x: e.tx, y: e.ty, t: 0, c: e.pair })
      burst(e.tx, e.ty, 10, 7, e.pair)
      trail.length = 0
      if (!calm) shake = Math.max(shake, 0.1)
    } else if (e.type === 'flip') {
      rings.push({ x: e.x, y: e.y, t: 0, c: 'orange' })
    } else if (e.type === 'die') {
      burst(e.x, Math.min(e.y, H - 0.5), 22, 11, 'ball')
      if (!calm) shake = 0.25
    }
  }

  function burst(x, y, count, speed, color) {
    if (reduced.matches) return
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU
      const v = speed * (0.3 + Math.random() * 0.7)
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.25 + Math.random() * 0.3, r: 0.07 + Math.random() * 0.12, color })
    }
  }

  function place(ball, following, dt) {
    const { fit, near, room } = scales()
    if (near > fit * 1.05) zoom += ((following ? 1 : 0) - zoom) * Math.min(1, dt * 5)
    else zoom = 0
    const s = fit + (near - fit) * zoom
    const half = size.w / s / 2
    const want = ball.x + Math.max(-3, Math.min(3, ball.vx * 0.25))
    camX += (want - camX) * Math.min(1, dt * 7)
    const cx = W * s <= size.w + 0.5 ? W / 2 : Math.max(half, Math.min(W - half, camX))
    // Portrait sheets sit under the header, close to the thumbs' hints.
    const spare = room - H * s
    const snap = (v) => Math.round(v * size.dpr) / size.dpr
    view = { s, x: snap(size.w / 2 - cx * s), y: snap(size.header + (size.footer ? spare * 0.35 : spare / 2)) }
  }

  /**
   * @param f.ball   interpolated player, or null while dead
   * @param f.ghost  interpolated rival, or null
   */
  function draw(f, dt) {
    const time = performance.now() / 1000
    place(f.focus, f.following, dt)
    shake = Math.max(0, shake - dt * 0.9)
    squash += (0 - squash) * Math.min(1, dt * 14)
    if (f.ball) {
      spin += (f.ball.vx * dt / 0.42) * f.ball.g
      const v = Math.hypot(f.ball.vx, f.ball.vy)
      trail.push({ x: f.ball.x, y: f.ball.y, on: v > 13 })
    }
    while (trail.length > 14) trail.shift()

    const k = size.dpr
    ctx.setTransform(k, 0, 0, k, 0, 0)
    // Only the margins need clearing: the sheet is opaque.
    ctx.fillStyle = POSITIVE.paper
    const below = view.y + H * view.s - 4
    ctx.fillRect(0, 0, size.w, view.y + 4)
    ctx.fillRect(0, below, size.w, size.h - below)
    if (view.x > 0) {
      ctx.fillRect(0, 0, view.x + 4, size.h)
      ctx.fillRect(size.w - view.x - 4, 0, view.x + 4, size.h)
    }
    ctx.save()
    const jx = shake ? (Math.random() - 0.5) * shake * view.s : 0
    const jy = shake ? (Math.random() - 0.5) * shake * view.s : 0
    ctx.translate(view.x + jx, view.y + jy)
    ctx.scale(view.s, view.s)
    ctx.beginPath()
    ctx.rect(0, 0, W, H)
    ctx.clip()
    ctx.drawImage(sheet, 0, 0, W, H)
    drawMoving(f, POSITIVE, time)
    if (level.emitters.length) {
      // What moves is printed again, in the other colours, inside the negative.
      ctx.save()
      ctx.clip(fieldPath)
      drawCurrent(time)
      drawMoving(f, NEGATIVE, time)
      ctx.restore()
    }
    ctx.restore()
    // The edge of the sheet is a wall: show it.
    ctx.strokeStyle = POSITIVE.ink
    ctx.lineWidth = 2
    ctx.strokeRect(view.x - 1, view.y - 1, W * view.s + 2, H * view.s + 2)
    drawCompass()
    if (f.wipe) drawWipe(f.wipe)
    step(dt)
  }

  function step(dt) {
    for (const b of bits) {
      b.t += dt
      b.x += b.vx * dt
      b.y += b.vy * dt
    }
    for (const r of rings) r.t += dt
    keep(bits, (b) => b.t < b.life)
    keep(rings, (r) => r.t < 0.45)
  }

  /** Chevrons rise in the negative, so the direction of gravity is drawn. */
  function drawCurrent(time) {
    const flow = reduced.matches ? 0 : (time * 2.2) % 3
    ctx.strokeStyle = '#5c3a10'
    ctx.lineWidth = 0.1
    ctx.beginPath()
    for (const e of level.emitters) {
      if (e.x % 3 !== 1) continue
      for (let y = e.y - flow + (e.x % 2) * 1.5; y > 0; y -= 3) {
        if (!inField(level, e.x + 0.5, y - 0.2)) continue
        ctx.moveTo(e.x + 0.15, y)
        ctx.lineTo(e.x + 0.5, y - 0.35)
        ctx.lineTo(e.x + 0.85, y)
      }
    }
    ctx.stroke()
  }

  function drawMoving(f, p, time) {
    for (const o of level.portals) {
      // Lines breathe out of each opening: they show which way it faces.
      const phase = reduced.matches ? 0.5 : (time * 0.9) % 1
      ctx.fillStyle = p[o.pair]
      ctx.globalAlpha = 1 - phase
      const d = 0.3 + phase * 0.8
      const half = 0.85 - phase * 0.45
      if (o.nx) ctx.fillRect(o.x + o.nx * d - 0.04, o.y - half, 0.08, half * 2)
      else ctx.fillRect(o.x - half, o.y + o.ny * d - 0.04, half * 2, 0.08)
      ctx.globalAlpha = 1
    }
    for (const r of rings) {
      const t = r.t / 0.45
      ctx.globalAlpha = 1 - t
      ctx.strokeStyle = r.c === 'orange' ? ORANGE : p[r.c]
      ctx.lineWidth = 0.22 * (1 - t) + 0.02
      ctx.beginPath()
      ctx.arc(r.x, r.y, 0.4 + t * 1.8, 0, TAU)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    for (const b of bits) {
      ctx.fillStyle = p[b.color]
      const r = b.r * (1 - b.t / b.life)
      ctx.fillRect(b.x - r, b.y - r, r * 2, r * 2)
    }
    if (f.ghost) drawGhost(f.ghost, p, f.ghostName)
    if (f.ball) {
      ctx.fillStyle = p.ball
      trail.forEach((q, i) => {
        if (!q.on) return
        ctx.globalAlpha = (i / trail.length) * 0.35
        ctx.beginPath()
        ctx.arc(q.x, q.y, 0.42 * (0.4 + 0.6 * i / trail.length), 0, TAU)
        ctx.fill()
      })
      ctx.globalAlpha = 1
      drawBall(f.ball, p)
    }
  }

  function drawBall(b, p) {
    const stretch = Math.min(0.22, Math.abs(b.vy) / 110) - squash
    ctx.save()
    // Squash against the surface it stands on, floor or ceiling.
    ctx.translate(b.x, b.y + b.g * 0.42 * (1 - 1 / (1 - Math.min(0, stretch))) * (b.grounded ? 1 : 0))
    ctx.scale(1 - stretch * 0.6, 1 + stretch)
    ctx.fillStyle = p.ball
    ctx.beginPath()
    ctx.arc(0, 0, 0.42, 0, TAU)
    ctx.fill()
    ctx.rotate(spin)
    ctx.fillStyle = POSITIVE.paper
    ctx.beginPath()
    ctx.arc(0.19, 0, 0.1, 0, TAU)
    ctx.fill()
    ctx.restore()
  }

  /** The rival is an apple, naturally. */
  function drawGhost(b, p, name) {
    ctx.strokeStyle = p.ghost
    ctx.fillStyle = p.ghost
    ctx.lineWidth = 0.1
    ctx.beginPath()
    ctx.arc(b.x, b.y, 0.36, 0, TAU)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(b.x, b.y - 0.34)
    ctx.lineTo(b.x + 0.06, b.y - 0.62)
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(b.x + 0.26, b.y - 0.6, 0.2, 0.1, -0.5, 0, TAU)
    ctx.fill()
    if (name) {
      ctx.font = `700 0.62px Archivo, sans-serif`
      ctx.textAlign = 'center'
      ctx.fillText(name, Math.max(2, Math.min(W - 2, b.x)), b.y > 2 ? b.y - 0.95 : b.y + 1.2)
    }
  }

  /** In portrait the door can be off screen: point at it from the edge. */
  function drawCompass() {
    const x = view.x + (level.exit.x + 0.5) * view.s
    const side = x < 0 ? -1 : x > size.w ? 1 : 0
    if (!side) return
    const y = view.y + (level.exit.y + 0.3) * view.s
    const edge = side < 0 ? 8 : size.w - 8
    ctx.fillStyle = RED
    ctx.beginPath()
    ctx.moveTo(edge, y)
    ctx.lineTo(edge - side * 16, y - 11)
    ctx.lineTo(edge - side * 16, y + 11)
    ctx.fill()
  }

  /** The red of the door floods the sheet, then drains into the next start. */
  function drawWipe({ x, y, open }) {
    const px = view.x + x * view.s
    const py = view.y + y * view.s
    const reach = Math.hypot(size.w, size.h)
    ctx.fillStyle = RED
    ctx.beginPath()
    ctx.arc(px, py, Math.max(0, reach * open), 0, TAU)
    ctx.fill()
  }

  return { resize, setLevel, clearEffects, react, draw, get view() { return view } }
}

function keep(list, test) {
  let n = 0
  for (const item of list) if (test(item)) list[n++] = item
  list.length = n
}
