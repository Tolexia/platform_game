// Pure game simulation: no DOM, no clock, no randomness.
//
// It only uses + - * / and comparisons (plus Math.floor/abs/min/max), which
// IEEE 754 and the ECMAScript spec define exactly. The same inputs therefore
// give the same run in every browser: ghosts and challenge links rely on it.
// Never use Math.sin, Math.pow and friends here (a test enforces it).

export const W = 32
export const H = 18
export const TICK_RATE = 120
const DT = 1 / TICK_RATE

export const LEFT = 1
export const RIGHT = 2
export const JUMP = 4

/** Bump when a change here makes recorded runs diverge. */
export const PHYSICS_VERSION = 1

export const PHYSICS = {
  half: 0.4, // half size of the ball's collision box, in cells
  run: 11,
  groundAccel: 95,
  groundBrake: 85,
  airAccel: 60,
  airBrake: 14,
  fastBrake: 5, // drag above running speed, so that a fling stays a fling
  gravity: 60,
  jump: 20.8, // 3.6 cells high
  maxSpeed: 28, // under a quarter of a cell per tick: nothing tunnels
  coyote: 10, // ticks
  buffer: 12, // ticks
  cornerNudge: 0.3,
  portalKick: 9, // minimum speed out of a portal
}

const EPS = 0.0001 // gap kept between the ball and what it touches
const SOLID = new Set(['#', '^', 'W'])

/** Parses an ASCII map. See levels.js for the legend. */
export function parseLevel(def) {
  const rows = def.map
  if (rows.length !== H || rows.some((r) => r.length !== W)) {
    throw new Error(`${def.id}: map must be ${W}x${H}`)
  }
  const solid = new Uint8Array(W * H)
  const field = new Uint8Array(W * H)
  const emitters = []
  const spikes = []
  const portalCells = {}
  let start = null
  let exit = null
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = rows[y][x]
      if (SOLID.has(c)) solid[y * W + x] = 1
      if (c === '^') emitters.push({ x, y })
      else if (c === 'x') spikes.push({ x, y })
      else if (c === 'S') start = { x: x + 0.5, y: y + 1 - PHYSICS.half - EPS }
      else if (c === 'E') exit = { x, y }
      else if (c === 'a' || c === 'b') (portalCells[c] ??= []).push({ x, y })
    }
  }
  if (!start || !exit) throw new Error(`${def.id}: needs one S and one E`)
  // An emitter reverses gravity in the column above it, up to the next solid.
  for (const e of emitters) {
    for (let y = e.y - 1; y >= 0 && !solid[y * W + e.x]; y--) field[y * W + e.x] = 1
  }
  const level = { ...def, solid, field, emitters, spikes, start, exit, portals: [] }
  for (const s of spikes) {
    s.dir = isSolid(level, s.x, s.y + 1) ? 'up' : isSolid(level, s.x, s.y - 1) ? 'down'
      : isSolid(level, s.x - 1, s.y) ? 'right' : 'left'
  }
  for (const pair of Object.keys(portalCells).sort()) {
    const cells = portalCells[pair]
    if (cells.length !== 4) throw new Error(`${def.id}: portal ${pair} needs two openings of two cells`)
    const first = cells[0]
    const mate = cells.find((c) => c !== first && Math.abs(c.x - first.x) + Math.abs(c.y - first.y) === 1)
    const rest = cells.filter((c) => c !== first && c !== mate)
    const base = level.portals.length
    level.portals.push(opening(level, pair, [first, mate], base + 1), opening(level, pair, rest, base))
  }
  return level
}

function opening(level, pair, cells, link) {
  const [p, q] = cells
  if (!p || !q || Math.abs(p.x - q.x) + Math.abs(p.y - q.y) !== 1) throw new Error(`${level.id}: broken portal ${pair}`)
  const flat = p.y === q.y
  const against = (dx, dy) => cells.every((c) => isSolid(level, c.x + dx, c.y + dy))
  let nx = 0
  let ny = 0
  if (flat) ny = against(0, 1) ? -1 : against(0, -1) ? 1 : 0
  else nx = against(1, 0) ? -1 : against(-1, 0) ? 1 : 0
  if (!nx && !ny) throw new Error(`${level.id}: portal ${pair} lies on nothing`)
  const x = Math.min(p.x, q.x)
  const y = Math.min(p.y, q.y)
  return {
    pair, link, nx, ny,
    // Centre of the opening, on the surface it is set in.
    x: flat ? x + 1 : nx > 0 ? x : x + 1,
    y: flat ? (ny < 0 ? y + 1 : y) : y + 1,
  }
}

/** Sides and top of the sheet are solid; the bottom is a void. */
export function isSolid(level, cx, cy) {
  if (cx < 0 || cx >= W || cy < 0) return true
  if (cy >= H) return false
  return level.solid[cy * W + cx] === 1
}

export function inField(level, x, y) {
  const cx = Math.floor(x)
  const cy = Math.floor(y)
  return cx >= 0 && cx < W && cy >= 0 && cy < H && level.field[cy * W + cx] === 1
}

export function createState(level) {
  return {
    x: level.start.x, y: level.start.y, vx: 0, vy: 0,
    g: 1, // direction of gravity
    // Exactly at rest: waiting changes nothing, so a run can start at any time.
    grounded: true, coyote: PHYSICS.coyote, buffer: 0, held: false, rising: false,
    lock: -1, // opening the ball just came out of
    tick: 0, dead: false, won: false,
  }
}

function blocked(level, x, y, h) {
  const x0 = Math.floor(x - h)
  const x1 = Math.floor(x + h)
  const y0 = Math.floor(y - h)
  const y1 = Math.floor(y + h)
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) if (isSolid(level, cx, cy)) return true
  return false
}

function toward(v, target, delta) {
  return v < target ? Math.min(target, v + delta) : Math.max(target, v - delta)
}

/** Goes through an opening when the ball reaches its surface. Keeps the speed. */
function tryPortal(level, s, P, events) {
  for (let i = 0; i < level.portals.length; i++) {
    const p = level.portals[i]
    const gap = (s.x - p.x) * p.nx + (s.y - p.y) * p.ny
    const along = p.nx ? s.y - p.y : s.x - p.x
    if (s.lock === i) {
      if (gap > P.half + 0.15 || Math.abs(along) > 1 + P.half) s.lock = -1
      else continue
    }
    const speed = -(s.vx * p.nx + s.vy * p.ny)
    if (speed <= 0 || Math.abs(along) > 0.95 || gap > P.half + speed * DT || gap < 0) continue
    const q = level.portals[p.link]
    const out = Math.max(speed, P.portalKick)
    const parallel = (p.nx !== 0) === (q.nx !== 0)
    const slide = parallel ? Math.max(-0.55, Math.min(0.55, along)) : 0
    events?.push({ type: 'portal', x: s.x, y: s.y, tx: q.x, ty: q.y, pair: p.pair, speed })
    if (q.nx) {
      s.vy = parallel ? s.vy : 0
      s.vx = q.nx * out
      s.x = q.x + q.nx * (P.half + 0.01)
      s.y = q.y + slide
    } else {
      s.vx = parallel ? s.vx : 0
      s.vy = q.ny * out
      s.y = q.y + q.ny * (P.half + 0.01)
      s.x = q.x + slide
    }
    s.lock = p.link
    s.grounded = false
    s.coyote = 0
    s.rising = false
    return true
  }
  return false
}

/** Advances the state by one tick. `events` collects what the view should show. */
export function step(level, s, input, events, P = PHYSICS) {
  if (s.dead || s.won) return s
  s.tick++

  const g = inField(level, s.x, s.y) ? -1 : 1
  if (g !== s.g) {
    s.g = g
    s.grounded = false
    s.coyote = 0
    s.rising = false
    events?.push({ type: 'flip', x: s.x, y: s.y, g })
  }

  // Run
  const dir = (input & RIGHT ? 1 : 0) - (input & LEFT ? 1 : 0)
  const speed = Math.abs(s.vx)
  if (dir !== 0 && s.vx * dir < P.run) {
    s.vx = toward(s.vx, dir * P.run, (s.grounded ? P.groundAccel : P.airAccel) * DT)
  } else if (speed > P.run) {
    s.vx = toward(s.vx, 0, (s.grounded ? P.groundBrake / 3 : P.fastBrake) * DT)
  } else if (dir === 0) {
    s.vx = toward(s.vx, 0, (s.grounded ? P.groundBrake : P.airBrake) * DT)
  }

  // Jump: buffered, forgiving at ledges, shorter when released early
  const jump = (input & JUMP) !== 0
  if (jump && !s.held) s.buffer = P.buffer
  else if (s.buffer > 0) s.buffer--
  s.held = jump
  if (s.buffer > 0 && s.coyote > 0) {
    s.vy = -s.g * P.jump
    s.buffer = 0
    s.coyote = 0
    s.grounded = false
    s.rising = true
    events?.push({ type: 'jump', x: s.x, y: s.y, g: s.g })
  } else if (s.coyote > 0) s.coyote--
  if (s.rising) {
    if (s.vy * s.g >= 0) s.rising = false
    else if (!jump) {
      s.vy *= 0.45
      s.rising = false
    }
  }

  s.vy += s.g * P.gravity * DT
  s.vy = Math.max(-P.maxSpeed, Math.min(P.maxSpeed, s.vy))
  s.vx = Math.max(-P.maxSpeed, Math.min(P.maxSpeed, s.vx))

  if (!tryPortal(level, s, P, events)) move(level, s, P, events)

  if (s.y > H + 1) die(s, events)
  for (const k of level.spikes) {
    if (Math.abs(s.x - k.x - 0.5) < 0.3 + P.half * 0.6 && Math.abs(s.y - k.y - 0.5) < 0.3 + P.half * 0.6) die(s, events)
  }
  const e = level.exit
  if (!s.dead && Math.abs(s.x - e.x - 0.5) < 0.4 + P.half && Math.abs(s.y - e.y - 0.5) < 0.5 + P.half) {
    s.won = true
    events?.push({ type: 'win', x: s.x, y: s.y })
  }
  return s
}

function die(s, events) {
  if (s.dead) return
  s.dead = true
  events?.push({ type: 'die', x: s.x, y: s.y })
}

function move(level, s, P, events) {
  const h = P.half
  const nx = s.x + s.vx * DT
  if (blocked(level, nx, s.y, h)) {
    s.x = s.vx > 0 ? Math.floor(nx + h) - h - EPS : Math.floor(nx - h) + 1 + h + EPS
    s.vx = 0
  } else s.x = nx

  const ny = s.y + s.vy * DT
  const falling = s.vy * s.g > 0
  if (!blocked(level, s.x, ny, h)) {
    s.y = ny
    s.grounded = false
    return
  }
  if (!falling) {
    // Hitting a corner with the head: slide around it instead of stopping.
    for (const d of [0.1, 0.2, P.cornerNudge]) {
      for (const side of [-d, d]) {
        if (!blocked(level, s.x + side, ny, h) && !blocked(level, s.x + side, s.y, h)) {
          s.x += side
          s.y = ny
          return
        }
      }
    }
  }
  s.y = s.vy > 0 ? Math.floor(ny + h) - h - EPS : Math.floor(ny - h) + 1 + h + EPS
  if (falling) {
    if (!s.grounded) events?.push({ type: 'land', x: s.x, y: s.y, g: s.g, speed: Math.abs(s.vy) })
    s.grounded = true
    s.coyote = P.coyote
  }
  s.vy = 0
}
