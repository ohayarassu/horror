// Floor plan in metres. The client and the authoritative simulation share hit boxes.
export const walls = [],
  furniture = [],
  doors = [],
  sites = []
export const exit = { x: 0, z: 8.85 }
const wall = (x, z, w, d) => walls.push({ x, z, w, d })
for (const s of [-1, 1]) {
  wall(s * 8, 0, 0.2, 18)
  wall(0, s * 9, 16, 0.2)
  for (const z of [-3, 3]) {
    wall(3.0 * s, z, 2.8, 0.18)
    wall(6.9 * s, z, 2.2, 0.18)
  }
  for (const z of [-6, 0, 6]) {
    for (const a of [-1, 1]) wall(s * 1.6, z + a * 1.85, 0.18, 2.3)
    doors.push({ x: s * 1.6, z, w: 0.16, d: 1.4 })
    const put = (type, x, dz, w, d, h) => {
      const obj = { type, x: s * x, z: z + dz, w, d, h }
      furniture.push(obj)
      return { x: obj.x, z: obj.z, y: h + 0.2 }
    }
    sites.push([
      put('table', 4, z === 0 ? -1 : 1, 1.65, 0.92, 0.78),
      put('crate', 7.23, -1.7, 0.8, 0.8, 0.77),
    ])
    put('cabinet', 2.55, -2.36, 1.45, 0.76, 2.32)
    if (s < 0 && z === -6) put('bath', 7.25, 0.78, 1.05, 2.35, 0.67)
    else if (s > 0 && z === 0) put('kitchen', 7.37, 0.68, 0.94, 2.9, 0.94)
    else put(z === 0 || (z === 6 && s > 0) ? 'sofa' : 'bed', 6.98, 0.86, 1.55, 2.5, 0.52)
  }
}
export const shelters = ['cabinet', 'table'].flatMap((type) => furniture.filter((o) => o.type === type))
export const obstacles = [...walls, ...furniture]
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const hits = (x, z, o, r = 0.25) =>
  Math.abs(x - o.x) < o.w / 2 + r && Math.abs(z - o.z) < o.d / 2 + r
export const blocked = (x, z, open, r = 0.25) =>
  obstacles.some((o) => hits(x, z, o, r)) || doors.some((d, i) => !open[i] && hits(x, z, d, r))
export function visible(a, b, open) {
  const n = Math.ceil(dist(a, b) / 0.07)
  for (let i = 1; i < n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n,
      z = a.z + ((b.z - a.z) * i) / n
    if (
      walls.some((o) => hits(x, z, o, 0)) ||
      doors.some((o, j) => !open[j] && hits(x, z, o, 0)) ||
      furniture.some((o) => o.h > 1.5 && hits(x, z, o, 0))
    )
      return false
  }
  return true
}
export function action(p, s) {
  if (p.down) return
  if (p.hiding != null) return ['emerge', p.hiding]
  const near = (o) => dist(p, o) < 1.65 && visible(p, o, s.open)
  const mate = s.players.find((q) => q.online && q.down && near(q))
  if (mate) return ['revive', mate.id]
  const item = s.items.findIndex(near)
  if (item >= 0) return ['take', item]
  if (dist(p, exit) < 1.5) return [s.items.length ? 'locked' : 'escape']
  const spot = shelters.findIndex((o) => {
    // Limit cabinet access to the front, and keep entrances clear of swinging doors.
    if (o.type === 'cabinet')
      return Math.abs(p.x - o.x) < 0.85 && p.z > o.z && p.z - o.z < 1.38 && Math.abs(p.x) > 1.96
    return hits(p.x, p.z, o, 0.72) && Math.abs(p.x) > 2.35 && visible(p, o, s.open)
  })
  if (spot >= 0) {
    if (s.players.some((q) => q.hiding === spot)) return ['occupied', spot]
    return [shelters[spot].type, spot]
  }
  const door = doors.findIndex((d) => dist(p, d) < 1.45)
  if (door >= 0) return [s.open[door] ? 'close' : 'open', door]
}
export function move(p, input, open, dt) {
  const { x, z, run } = input,
    c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const speed = (dt * (run ? 4.65 : 2.55)) / Math.max(1, Math.hypot(x, z))
  const nx = p.x + (x * c + z * s) * speed,
    nz = p.z + (z * c - x * s) * speed
  if (!blocked(nx, p.z, open)) p.x = nx
  if (!blocked(p.x, nz, open)) p.z = nz
}
