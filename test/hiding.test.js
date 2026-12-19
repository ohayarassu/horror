import test from 'node:test'
import assert from 'node:assert/strict'
import { Round } from '../game.js'
import { action, shelters, blocked, dist } from '../public/world.js'
import { once } from 'node:events'
import { io } from 'socket.io-client'
import { createGame } from '../server.js'

function setup() {
  const players = [1, 2].map((id) => ({ id, online: true }))
  const game = new Round(players, () => {})
  game.state.items = []
  return { game, s: game.state, a: players[0], b: players[1] }
}
test('all twelve shelters are accessible, exclusive and reversible', () => {
  assert.equal(shelters.length, 12)
  for (const [index, o] of shelters.entries()) {
    const { game, s, a, b } = setup()
    const entry = { x: o.x, z: o.z + 0.84 }
    assert.equal(blocked(entry.x, entry.z, s.open), false)
    Object.assign(a, entry)
    Object.assign(b, entry)
    assert.deepEqual(action(a, s), [o.type, index])
    game.use(a)
    assert.equal(a.hiding, index)
    assert.equal(a.light, false)
    assert.equal(dist(a, o), 0)
    assert.deepEqual(action(b, s), ['occupied', index])
    game.use(b)
    assert.equal(b.hiding, null)
    game.inputs.set(a.id, { x: 1, z: 0, yaw: 1, pitch: 0, run: true, light: true, time: 0 })
    game.tick(0.05)
    assert.equal(a.light || a.moving || a.run, false)
    assert.equal(dist(a, o), 0)
    assert.equal(action(a, s)[0], 'emerge')
    game.use(a)
    game.tick(0.05)
    assert.equal(dist(a, entry), 0)
    assert.equal(a.hiding, null)
    game.use(b)
    assert.equal(b.hiding, index)
    const fresh = new Round(s.players, () => {})
    assert.equal(fresh.state.players[1].hiding, null)
  }
})
test('pickup takes precedence and walls prevent remote hiding', () => {
  const { game, s, a } = setup()
  const table = shelters.find((o) => o.type === 'table')
  Object.assign(a, { x: table.x, z: table.z + 0.9 })
  s.items.push({ x: table.x, z: table.z })
  game.use(a)
  assert.equal(a.hiding, null)
  assert.equal(s.items.length, 0)
  assert.equal(action(a, s)[0], 'table')
  const cabinet = shelters[0]
  Object.assign(a, { x: -1.15, z: cabinet.z + 0.87 })
  game.use(a)
  assert.equal(a.hiding, null)
})
for (const type of ['table', 'cabinet']) {
  test('a ' + type + ' breaks pursuit, protects the last player and lets them leave', () => {
    const { game, s, a, b } = setup()
    const o = shelters.find((o) => o.type === type)
    Object.assign(a, { x: o.x, z: o.z + 0.9 })
    b.down = true
    Object.assign(s.monster, type === 'table' ? { x: a.x + 1.25, z: a.z } : { x: a.x, z: a.z + 1.25 })
    assert.equal(blocked(s.monster.x, s.monster.z, s.open), false)
    game.wake = 0
    game.tick(0.05)
    assert.equal(s.monster.hunting, true)
    game.use(a)
    for (let i = 0; i < 85; i++) game.tick(0.05)
    assert.equal(s.phase, 'play')
    assert.equal(a.down, false)
    assert.equal(s.monster.hunting, false)
    game.use(a)
    Object.assign(s.monster, { x: a.x, z: a.z + 0.15 })
    game.tick(0.05)
    assert.equal(a.down, true)
    assert.equal(s.phase, 'lost')
  })
}

test(
  'three clients see the same occupied cabinet, dark flashlight and exit',
  { timeout: 10000 },
  async (t) => {
    const server = createGame({ automatic: false })
    server.http.listen(0, '127.0.0.1')
    await once(server.http, 'listening')
    const clients = Array.from({ length: 3 }, () =>
      io('http://127.0.0.1:' + server.http.address().port, {
        transports: ['websocket'],
        forceNew: true,
      }),
    )
    t.after(() => {
      clients.forEach((c) => c.disconnect())
      server.close()
    })
    await Promise.all(clients.map((c) => once(c, 'connect')))
    let state
    async function sync(trigger, peers = clients) {
      const frames = peers.map((c) => once(c, 'state'))
      trigger()
      const [[first], ...others] = await Promise.all(frames)
      for (const [other] of others) assert.deepEqual(other, first)
      state = first
    }
    const a = clients[0]
    await sync(() => a.emit('enter', { create: true }), [a])
    for (let i = 1; i < 3; i++)
      await sync(() => clients[i].emit('enter', { code: state.code }), clients.slice(0, i + 1))
    await sync(() => a.emit('start'))
    async function walk(x, z, n) {
      for (let i = 0; i < n; i++) {
        await a.timeout(1000).emitWithAck('input', { x, z, yaw: 0, pitch: 0, run: false, light: true })
        await sync(server.update)
      }
    }
    await walk(0, -1, 9)
    await walk(1, 0, 9)
    assert.equal(action(state.players[0], state)[0], 'open')
    a.emit('use')
    await walk(1, 0, 11)
    await walk(0, -1, 9)
    const entry = state.players[0]
    assert.equal(action(entry, state)[0], 'cabinet')
    a.emit('use')
    await walk(0, 1, 3)
    assert.equal(shelters[state.players[0].hiding].type, 'cabinet')
    assert.equal(state.players[0].light, false)
    a.emit('use')
    await walk(0, 0, 1)
    assert.equal(state.players[0].hiding, null)
    assert.equal(dist(entry, state.players[0]), 0)
  },
)
