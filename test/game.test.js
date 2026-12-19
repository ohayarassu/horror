import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { io } from 'socket.io-client'
import { createGame } from '../server.js'
import { Round, path } from '../game.js'
import { sites, action, dist, doors, blocked, exit } from '../public/world.js'

test('all fuse positions accessible', () => {
  for (const item of sites.flat()) {
    const route = path({ x: 0, z: 7.8 }, item)
    assert.ok(dist(route.at(-1), item) < 1.65)
    for (const p of route)
      assert.equal(
        blocked(
          p.x,
          p.z,
          doors.map(() => true),
          0.22,
        ),
        false,
      )
  }
})
test('pursuit, rescue and loss', () => {
  const players = [1, 2].map((id) => ({ id, online: true }))
  const game = new Round(players, () => {})
  const [a, b] = players
  for (let i = 0; i < 600 && !players.some((p) => p.down); i++) game.tick(0.05)
  assert.ok(a.down || b.down)
  game.use(a.down ? b : a)
  assert.ok(players.every((p) => !p.down))
  for (let i = 0; i < 600; i++) game.tick(0.05)
  assert.equal(game.state.phase, 'lost')
})

test('three sockets play a full round, restart and lose', { timeout: 30000 }, async (t) => {
  const server = createGame({ automatic: false })
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const clients = Array.from({ length: 4 }, () =>
    io('http://127.0.0.1:' + server.http.address().port, { forceNew: true, transports: ['websocket'] }),
  )
  t.after(() => {
    clients.forEach((c) => c.disconnect())
    server.close()
  })
  const [a, b, c, extra] = clients,
    team = [a, b, c]
  await Promise.all(clients.map((s) => once(s, 'connect')))
  let state
  async function sync(trigger) {
    const all = team.map((s) => once(s, 'state'))
    trigger()
    const [[first], [second], [third]] = await Promise.all(all)
    assert.deepEqual(first, second)
    assert.deepEqual(first, third)
    state = first
  }
  a.emit('enter', { create: true })
  const [session] = await once(a, 'session')
  b.emit('enter', { code: session.code.toLowerCase() })
  await Promise.all([once(a, 'state'), once(b, 'state')])
  await sync(() => c.emit('enter', { code: session.code }))
  extra.emit('enter', { code: session.code })
  assert.match((await once(extra, 'problem'))[0], /трое/)
  await sync(() => a.emit('start'))
  assert.equal(state.items.length, 5)
  // A transport round trip ensures each input was received before the manual clock advances.
  async function step(inputs) {
    if (!state.items.length && state.players.some((p) => action(p, state)?.[0] === 'escape'))
      return sync(() => {})
    await Promise.all(
      team.map(async (s, i) => {
        await s
          .timeout(2000)
          .emitWithAck('input', { x: 0, z: 0, yaw: i, pitch: i * 0.2, light: i !== 1, ...inputs[i] })
      }),
    )
    await sync(server.update)
  }
  await step([{ z: -1 }, { x: 1 }, { x: -1 }])
  assert.ok(state.players[0].z < 7.2)
  assert.equal(state.players[1].light, false)
  assert.equal(state.players[2].pitch, 0.4)
  assert.equal(state.players[2].yaw, 2)
  // Split the search by floor section. Each player walks via the central hall.
  const tasks = state.players.map((_, i) =>
    state.items.filter((o) => o.z > 3 - i * 6 && o.z < 9 - i * 6),
  )
  const routes = tasks.map(() => [])
  for (let tick = 0; tick < 450 && state.phase === 'play'; tick++) {
    const inputs = state.players.map((p, i) => {
      if (p.down) return {}
      const item = tasks[i][0]
      const [kind] = action(p, state) || []
      if (kind === 'take' || kind === 'escape') {
        team[i].emit('use')
        if (kind === 'take') tasks[i].shift()
        routes[i] = []
        return {}
      }
      if (!item && state.items.length) return {}
      const route = routes[i]
      if (!route.length) {
        const target = item || exit
        if (Math.abs(p.x) > 1.45)
          route.push(
            { x: Math.sign(p.x) * 2.65, z: Math.round(p.z / 6) * 6 },
            { x: 0, z: Math.round(p.z / 6) * 6 },
          )
        if (item) {
          const z = Math.round(item.z / 6) * 6
          route.push({ x: 0, z }, { x: Math.sign(item.x) * 3, z })
          if (Math.abs(item.x) > 6)
            route.push({ x: Math.sign(item.x) * 5.5, z }, { x: Math.sign(item.x) * 5.5, z: item.z })
        }
        route.push(target)
      }
      if (kind === 'open') team[i].emit('use')
      while (route.length > 1 && dist(route[0], p) < 0.16) route.shift()
      return { x: (route[0].x - p.x) * 5, z: (route[0].z - p.z) * 5, yaw: 0, run: true }
    })
    await step(inputs)
  }
  assert.equal(state.phase, 'won', JSON.stringify(state))
  assert.equal(state.items.length, 0)
  await sync(() => a.emit('start'))
  assert.equal(state.items.length, 5)
  for (let i = 0; i < 850 && state.phase === 'play'; i++) await sync(server.update)
  assert.equal(state.phase, 'lost')
})

test(
  'temporary disconnection transfers hosting and preserves the reserved seat',
  { timeout: 5000 },
  async (t) => {
    const server = createGame({ automatic: false })
    server.http.listen(0, '127.0.0.1')
    await once(server.http, 'listening')
    const url = 'http://127.0.0.1:' + server.http.address().port
    const host = io(url),
      friend = io(url),
      stranger = io(url)
    t.after(() => {
      for (const socket of [host, friend, stranger]) socket.disconnect()
      server.close()
    })
    host.emit('enter', { create: true })
    const [session] = await once(host, 'session')
    friend.emit('enter', { code: session.code })
    const [[second]] = await Promise.all([once(friend, 'session'), once(friend, 'state')])
    host.disconnect()
    const [lobby] = await once(friend, 'state')
    assert.equal(lobby.host, second.id)
    friend.emit('start')
    await once(friend, 'state')
    stranger.emit('enter', { code: session.code })
    assert.match((await once(stranger, 'problem'))[0], /началась/)
    host.connect().emit('enter', session)
    const [[restored], [game]] = await Promise.all([once(host, 'session'), once(host, 'state')])
    assert.equal(restored.id, session.id)
    assert.notEqual(restored.token, session.token)
    assert.equal(game.phase, 'play')
    assert.equal(game.players.length, 2)
    assert.ok(game.players.every((p) => p.online))
  },
)
