import { blocked, dist, doors, hits, sites, shelters, visible, action, move } from './public/world.js'

// Static navigation grid. The creature can force doors, but cannot cross furniture.
const free = doors.map(() => true),
  width = 65
const cells = Array.from({ length: width * 73 }, (_, i) => {
  const x = (i % width) / 4 - 8,
    z = Math.floor(i / width) / 4 - 9
  if (!blocked(x, z, free, 0.22)) return { x, z, i }
})
function nearest(p) {
  const i = Math.round((p.z + 9) * 4) * width + Math.round((p.x + 8) * 4)
  if (cells[i]) return cells[i]
  let best
  for (const c of cells) if (c && (!best || dist(c, p) < dist(best, p))) best = c
  return best
}
export function path(a, b) {
  const start = nearest(a).i,
    end = nearest(b).i,
    queue = [start],
    parent = new Int32Array(cells.length).fill(-1)
  parent[start] = start
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k]
    if (i === end) break
    for (const j of [i + 1, i - 1, i + width, i - width]) {
      if (cells[j] && parent[j] === -1) {
        parent[j] = i
        queue.push(j)
      }
    }
  }
  if (parent[end] < 0) return []
  const route = []
  for (let i = end; i !== start; i = parent[i]) route.push(cells[i])
  return route.reverse()
}
const patrol = [
  [0, 6],
  [3, 6],
  [5, 0],
  [5, -6],
  [0, -6],
  [-3, -6],
  [-5, 0],
  [-5, 6],
].map(([x, z]) => ({ x, z }))
export class Round {
  constructor(players, notify) {
    const pool = sites.slice(),
      items = []
    while (items.length < 5)
      items.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0][Math.random() < 0.5 ? 0 : 1])
    players.forEach((p, i) =>
      Object.assign(p, {
        x: [0, -0.8, 0.8][i],
        z: 7.2,
        yaw: 0,
        pitch: 0,
        light: true,
        down: false,
        hiding: null,
        moving: false,
        run: false,
      }),
    )
    this.state = {
      players,
      items,
      phase: 'play',
      open: [false, true, false, true, false, false],
      monster: { x: 0, z: -8, yaw: Math.PI, step: 0 },
      time: 0,
    }
    this.notify = notify
    this.inputs = new Map()
    this.wake = 10
    this.event = 7 + Math.random() * 5
    this.index = 0
    this.route = []
    this.next = 0
    this.stride = 0
    this.safe = new Map()
    this.entries = new Map()
  }
  use(p) {
    const s = this.state
    if (s.phase !== 'play') return
    const [kind, i] = action(p, s) || []
    if (kind === 'cabinet' || kind === 'table') {
      const spot = shelters[i]
      this.entries.set(p.id, { x: p.x, z: p.z })
      // Face out of the cabinet or towards the side used to crawl under the table.
      p.yaw = kind === 'cabinet' ? Math.PI : Math.atan2(spot.x - p.x, spot.z - p.z)
      Object.assign(p, {
        x: spot.x,
        z: spot.z,
        hiding: i,
        pitch: 0,
        moving: false,
        run: false,
        light: false,
      })
      this.inputs.delete(p.id)
    } else if (kind === 'emerge') {
      Object.assign(p, this.entries.get(p.id), { hiding: null })
      this.entries.delete(p.id)
      this.inputs.delete(p.id)
    } else if (kind === 'take') s.items.splice(i, 1)
    else if (kind === 'revive') {
      s.players.find((q) => q.id === i).down = false
      this.safe.set(i, s.time + 4)
    } else if (kind === 'open' || kind === 'close') {
      if (kind === 'close' && [...s.players, s.monster].some((q) => hits(q.x, q.z, doors[i], 0.32)))
        return
      s.open[i] = kind === 'open'
    } else if (kind === 'escape') s.phase = 'won'
    else return
    this.notify(kind, p.name)
  }
  tick(dt) {
    const s = this.state,
      m = s.monster
    if (s.phase !== 'play' || !s.players.some((p) => p.online)) return
    s.time += dt
    const alive = s.players.filter((p) => p.online && !p.down)
    if (!alive.length) {
      s.phase = 'lost'
      return
    }
    for (const p of alive) {
      const u = this.inputs.get(p.id)
      p.moving = false
      if (!u || s.time - u.time > 0.35) continue
      p.yaw = u.yaw
      p.pitch = u.pitch
      if (p.hiding != null) continue
      p.light = u.light
      p.run = u.run
      const x = p.x,
        z = p.z
      move(p, u, s.open, dt)
      p.moving = x !== p.x || z !== p.z
    }
    if (s.time >= this.event) {
      this.event = s.time + 10 + Math.random() * 14
      this.notify(['whisper', 'blackout', 'knock'][Math.floor(Math.random() * 3)])
    }
    if (s.time < this.wake) return
    const prey = alive
      .filter((p) => p.hiding == null && !(this.safe.get(p.id) > s.time))
      .sort((a, b) => dist(a, m) - dist(b, m))
    if (s.time >= this.next) {
      this.next = s.time + 0.35
      const target = prey.find(
        (p) =>
          (dist(p, m) < (p.light ? 12 : 5) && visible(m, p, s.open)) ||
          (p.moving && p.run && dist(p, m) < 9),
      )
      if (target) {
        this.memory = { x: target.x, z: target.z }
        this.until = s.time + 3
      }
      m.hunting = s.time < this.until
      if (dist(m, patrol[this.index]) < 0.45) this.index = (this.index + 1) % patrol.length
      this.route = path(m, m.hunting ? this.memory : patrol[this.index])
    }
    const point = this.route[0]
    if (point) {
      const d = dist(point, m),
        speed = m.hunting ? 2.45 + (5 - s.items.length) * 0.17 : 1.55
      const step = Math.min(d, speed * dt)
      m.yaw = Math.atan2(m.x - point.x, m.z - point.z)
      m.x -= Math.sin(m.yaw) * step
      m.z -= Math.cos(m.yaw) * step
      this.stride += step
      if (this.stride >= (m.hunting ? 0.79 : 0.61)) {
        this.stride = 0
        m.step++
      }
      if (step === d) this.route.shift()
      doors.forEach((o, i) => {
        if (!s.open[i] && hits(m.x, m.z, o, 0.25)) {
          s.open[i] = true
          this.notify('break')
          this.wake = s.time + 1.3
        }
      })
    }
    const victim = prey.find((p) => dist(p, m) < 0.78 && visible(m, p, s.open))
    if (victim) {
      victim.down = true
      victim.light = false
      victim.moving = false
      this.wake = s.time + 2
      this.until = 0
      this.notify('caught', victim.name)
      if (alive.length === 1) s.phase = 'lost'
    }
  }
}
