import express from 'express'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { randomUUID, randomInt } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { Round } from './game.js'

export function createGame({ automatic = true } = {}) {
  const app = express(),
    http = createServer(app),
    io = new Server(http, { maxHttpBufferSize: 4096 })
  const rooms = new Map()
  app.get('/health', (_, res) => res.send('ok'))
  app.use(express.static('public'))
  app.use('/three', express.static('node_modules/three/build'))
  app.use('/fonts', express.static('node_modules/@fontsource'))
  function send(r) {
    const host = r.players.find((p) => p.online)?.id
    io.to(r.code).emit('state', {
      code: r.code,
      host,
      players: r.players,
      phase: 'lobby',
      ...r.game?.state,
    })
  }
  function update() {
    for (const r of rooms.values())
      if (r.game?.state.phase === 'play') {
        r.game.tick(0.05)
        send(r)
      }
  }
  const timer = automatic && setInterval(update, 50)
  io.on('connection', (socket) => {
    let r, p

    const fail = (msg) => socket.emit('problem', msg)
    function leave(grace = false) {
      if (!p) return
      const room = r,
        player = p
      socket.leave(r.code)
      player.online = false
      player.moving = false
      player.light = false
      r.game?.inputs.delete(p.id)
      const remove = () => {
        if (player.online || rooms.get(room.code) !== room) return
        const i = room.players.indexOf(player)
        if (i >= 0) room.players.splice(i, 1)
        room.tokens.delete(player.id)
        if (!room.players.length) rooms.delete(room.code)
        else send(room)
      }
      if (grace) {
        room.tokens.get(p.id).timeout = setTimeout(remove, 30000).unref()
        send(room)
      } else remove()
      r = p = null
    }
    socket.on('enter', (data) => {
      if (p || !data || typeof data !== 'object') return
      let code = String(data.code || '')
        .trim()
        .toUpperCase()
      if (data.create === true) {
        do {
          code = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join(
            '',
          )
        } while (rooms.has(code))
        rooms.set(code, { code, players: [], tokens: new Map() })
      }
      const room = rooms.get(code)
      if (!room) return fail('Комната не найдена')
      const saved = room.players.find((q) => !q.online && room.tokens.get(q.id).key === data.token)
      if (!saved && room.players.length >= 3) return fail('В комнате уже трое')
      if (!saved && room.game?.state.phase === 'play') return fail('Игра уже началась')
      r = room
      p = saved || {
        id: randomUUID(),
        name:
          String(data.name || '')
            .trim()
            .slice(0, 16) || 'Игрок ' + (r.players.length + 1),
      }
      if (!saved) r.players.push(p)
      else clearTimeout(r.tokens.get(p.id).timeout)
      p.online = true
      const key = randomUUID()
      r.tokens.set(p.id, { key })
      socket.join(code)
      socket.emit('session', { code, id: p.id, token: key })
      send(r)
    })
    socket.on('start', () => {
      if (!p || r.players.find((q) => q.online) !== p || r.game?.state.phase === 'play') return
      const code = r.code
      r.game = new Round(r.players, (...args) => io.to(code).emit('effect', ...args))
      send(r)
    })
    socket.on('input', (u, ack) => {
      if (
        !p ||
        p.down ||
        r.game?.state.phase !== 'play' ||
        !u ||
        ![u.x, u.z, u.yaw, u.pitch].every((v) => Number.isFinite(v) && Math.abs(v) < 1e6)
      )
        return
      r.game.inputs.set(p.id, {
        time: r.game.state.time,
        x: u.x,
        z: u.z,
        yaw: u.yaw % (2 * Math.PI),
        pitch: Math.max(-1.45, Math.min(1.45, u.pitch)),
        light: !!u.light,
        run: !!u.run,
      })
      if (typeof ack === 'function') ack()
    })
    socket.on('use', () => {
      if (p && r.game?.state.phase === 'play') {
        r.game.use(p)
        if (r.game.state.phase === 'won') send(r)
      }
    })
    socket.on('leave', () => leave())
    socket.on('disconnect', () => leave(true))
  })
  return {
    http,
    update,
    close() {
      clearInterval(timer)
      io.close()
    },
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  createGame().http.listen(process.env.PORT || 3000, '0.0.0.0', () =>
    console.log('DARK ROOM', process.env.PORT || 3000),
  )
