import { $, icon } from './ui.js'
import * as audio from './audio.js'
import { dist, action, shelters } from './world.js'
const socket = io(),
  keys = new Set()
let session,
  state,
  me,
  screen = 'home',
  previous,
  world,
  toast,
  mute = false,
  playing = false,
  blackout = 0
let yaw = 0,
  pitch = 0,
  light = true,
  stick,
  look,
  jx = 0,
  jz = 0,
  running = false
const level = () => (mute ? 0 : $('volume').value / 100)
function notice(msg, ms = 2600) {
  clearTimeout(toast)
  $('notice').textContent = msg
  toast = setTimeout(() => ($('notice').textContent = ''), ms)
}
function reset() {
  keys.clear()
  look = stick = null
  jx = jz = 0
  running = false
  $('pad').firstChild.style.transform = ''
  $('run').classList.remove('active')
}
function page(next) {
  screen = next
  playing = next === 'game'
  for (const el of document.querySelectorAll('section')) el.hidden = next !== el.id
  document.body.classList.toggle('playing', playing)
  $('hud').hidden = !playing
  $('quit').hidden = state?.phase !== 'play'
  $('settings').hidden = screen === 'options'
  if (!playing) {
    document.exitPointerLock?.()
    reset()
  }
  audio.ambience(playing)
}
for (const btn of document.querySelectorAll('[data-page]')) btn.onclick = () => page(btn.dataset.page)
document.addEventListener(
  'click',
  (e) => {
    if (e.target.closest('button')) {
      audio.unlock(level())
      audio.effect('click')
    }
  },
  true,
)
$('settings').onclick = () => {
  previous = screen
  page('options')
}
$('back').onclick = () => page(previous)
$('sound').onclick = () => {
  mute = !mute
  icon($('sound'), mute ? 'mute' : 'sound')
  audio.volume(level())
}
$('volume').oninput = () => {
  mute = false
  icon($('sound'), 'sound')
  audio.volume(level())
}
$('quality').onchange = () => world?.resize()
function leave() {
  socket.emit('leave')
  state = session = me = null
  page('home')
  history.replaceState(null, '', location.pathname)
}
for (const b of document.querySelectorAll('.leave')) b.onclick = leave
for (const f of document.forms)
  f.onsubmit = (e) => {
    e.preventDefault()
    audio.unlock(level())
    if (!socket.connected) return notice('Нет соединения с сервером')
    landscape()
    socket.emit('enter', { create: screen === 'create', ...Object.fromEntries(new FormData(f)) })
  }
const code = new URLSearchParams(location.search).get('room')
if (code) {
  $('code').value = code
  page('join')
}
$('share').onclick = async () => {
  const link = location.origin + location.pathname + '?room=' + session.code
  try {
    await navigator.clipboard.writeText(link)
    notice('Ссылка скопирована')
  } catch {
    window.prompt('Скопируйте ссылку', link)
  }
}
for (const b of document.querySelectorAll('.start')) b.onclick = () => socket.emit('start')
socket.on('connect', () => {
  $('status').textContent = 'В сети'
  $('status').classList.add('online')
  if (session) socket.emit('enter', session)
})
socket.on('disconnect', () => {
  $('status').textContent = 'Нет связи'
  $('status').classList.remove('online')
  if (session) {
    notice('Восстанавливаем соединение…', 30000)
    reset()
  }
})
socket.on('problem', (msg) => {
  if (session) leave()
  notice(msg)
})
socket.on('session', (data) => {
  session = data
  notice('')
})
socket.on('effect', (kind, name) => {
  audio.effect(kind)
  if (kind === 'blackout') blackout = performance.now() + 1400
  const msg = {
    take: name + ' нашёл предохранитель',
    caught: name + ' пойман',
    revive: name + ' помог союзнику',
    break: 'Существо выбило дверь',
  }
  if (msg[kind]) notice(msg[kind])
})
const verbs = {
  cabinet: 'Спрятаться в шкафу',
  table: 'Спрятаться под столом',
  occupied: 'Укрытие занято',
  emerge: 'Вылезти',
  revive: 'Помочь',
  take: 'Взять предохранитель',
  open: 'Открыть дверь',
  close: 'Закрыть дверь',
  escape: 'Выйти вместе',
  locked: 'Выход заперт',
}
const touch = matchMedia('(pointer:coarse),(hover:none)').matches
// Android can lock orientation after a user gesture. Other browsers use the rotated layout.
const rotated = matchMedia(
  '(orientation: portrait) and (pointer: coarse), (orientation: portrait) and (hover: none)',
)
async function landscape() {
  if (!touch || !window.screen.orientation?.lock) return
  try {
    if (!document.fullscreenElement && document.fullscreenEnabled)
      await document.documentElement.requestFullscreen()
    await window.screen.orientation.lock('landscape')
  } catch {
    // Browser or embed disallows orientation locking.
  }
}
function axes(dx, dy) {
  return rotated.matches ? [dy, -dx] : [dx, dy]
}
rotated.addEventListener('change', () => {
  reset()
  world?.resize()
})
socket.on('state', (s) => {
  if (!session || session.code !== s.code) return
  const old = state,
    wasHidden = me?.hiding
  state = s
  me = s.players.find((p) => p.id === session.id)
  if (!me) return
  const host = s.host === me.id
  if (s.phase === 'play') {
    if (old?.phase !== 'play') {
      yaw = me.yaw
      pitch = me.pitch
      light = me.light
      blackout = 0
      try {
        world ??= makeWorld()
        world.resize()
      } catch (err) {
        console.error(err)
        leave()
        notice('Не удалось запустить 3D. Проверьте поддержку WebGL 2.', 6000)
        return
      }
      page('game')
      notice('Найдите 5 предохранителей' + (touch ? '' : ' · Нажмите на экран для обзора'), 4200)
    }
    if (!s.items.length && old?.items.length) notice('Выход открыт! Вернитесь в начало коридора', 5000)
    const hidden = me.hiding != null
    if (wasHidden !== me.hiding) {
      reset()
      if (hidden) {
        yaw = me.yaw
        pitch = 0
        light = false
        notice(shelters[me.hiding].type === 'cabinet' ? 'Вы в шкафу' : 'Вы под столом', 1700)
      }
    }
    $('hud').classList.toggle('hidden-player', hidden)
    const hint = action(me, s)
    $('prompt').textContent = me.down
      ? 'Вас поймали. Ждите помощи'
      : hint
        ? (touch || hint[0] === 'occupied' ? '' : '[E] ') + verbs[hint[0]]
        : ''
    $('count').lastChild.textContent = 5 - s.items.length + ' / 5'
    $('team').lastChild.textContent =
      s.players.filter((q) => q.online && !q.down).length + ' / ' + s.players.length
    $('use').classList.toggle('active', !!hint && hint[0] !== 'occupied')
    if (playing && !document.hidden) {
      const d = dist(me, s.monster)
      audio.sounds(me, d)
      if (s.monster.step > old?.monster?.step && d < 8) {
        const pan =
          ((s.monster.x - me.x) * Math.cos(yaw) - (s.monster.z - me.z) * Math.sin(yaw)) /
          Math.max(0.01, d)
        audio.footfall(d, pan, hidden)
      }
    }
    return
  }
  const lobby = s.phase === 'lobby'
  if (old?.phase !== s.phase) page(lobby ? 'lobby' : 'result')
  for (const b of document.querySelectorAll('.start')) {
    b.disabled = !host
    b.lastChild.textContent = !host ? 'Ждём ведущего' : lobby ? 'Начать игру' : 'Играть снова'
  }
  $('room').textContent = s.code
  $('list').replaceChildren()
  for (let i = 0; i < 3; i++) {
    const q = s.players[i],
      el = document.createElement('div')
    el.textContent =
      '0' +
      (i + 1) +
      '　' +
      (q
        ? q.name +
          (q.id === me.id ? ' · Вы' : '') +
          (q.id === s.host ? ' · Ведущий' : q.online ? '' : ' · Нет связи')
        : 'Ожидание игрока…')
    $('list').append(el)
  }
  if (!lobby) {
    $('outcome').textContent = s.phase === 'won' ? 'Вы спаслись' : 'Вас нашли'
    $('score').textContent =
      'Предохранители ' + (5 - s.items.length) + ' / 5　·　' + Math.floor(s.time) + ' сек.'
  }
})
for (const el of [$('count'), $('team')]) el.append(' ')
function use() {
  if (playing && !me.down) socket.emit('use')
}
function flash() {
  if (playing && !me.down && me.hiding == null) {
    light = !light
    audio.effect('click')
  }
}
$('use').onclick = use
$('light').onclick = flash
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && screen === 'options') return page(previous)
  if (!playing || e.repeat) return
  keys.add(e.code)
  if (e.code === 'KeyE') use()
  if (e.code === 'KeyF') flash()
  if (e.code === 'Escape') $('settings').click()
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', reset)
document.addEventListener('visibilitychange', () => {
  reset()
  audio.ambience(playing && !document.hidden)
})
const pad = $('pad'),
  run = $('run'),
  canvas = $('view')
run.onpointerdown = (e) => {
  run.setPointerCapture(e.pointerId)
  running = true
  run.classList.add('active')
}
run.onlostpointercapture = () => {
  running = false
  run.classList.remove('active')
}
pad.onpointerdown = (e) => {
  if (stick != null) return
  pad.setPointerCapture(e.pointerId)
  stick = e.pointerId
  pad.onpointermove(e)
}
pad.onpointermove = (e) => {
  if (stick !== e.pointerId) return
  const r = pad.getBoundingClientRect(),
    [x, z] = axes(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2),
    k = Math.max(40, Math.hypot(x, z))
  jx = x / k
  jz = z / k
  pad.firstChild.style.transform = 'translate(' + jx * 36 + 'px,' + jz * 36 + 'px)'
}
pad.onlostpointercapture = () => {
  stick = null
  jx = jz = 0
  pad.firstChild.style.transform = ''
}
canvas.onpointerdown = (e) => {
  if (!playing) return
  audio.unlock(level())
  if (e.pointerType === 'mouse' && canvas.requestPointerLock)
    canvas.requestPointerLock()?.catch(() => {})
  if (!look) {
    canvas.setPointerCapture(e.pointerId)
    look = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
}
function rotate(x, y, k) {
  yaw -= x * k * $('sense').value
  pitch = Math.max(-1.45, Math.min(1.45, pitch - y * k * $('sense').value))
}
canvas.onpointermove = (e) => {
  if (document.pointerLockElement || look?.id !== e.pointerId) return
  rotate(...axes(e.clientX - look.x, e.clientY - look.y), 3.8 / Math.min(innerHeight, innerWidth))
  look.x = e.clientX
  look.y = e.clientY
}
canvas.onlostpointercapture = () => (look = null)
document.onmousemove = (e) => {
  if (playing && document.pointerLockElement) rotate(e.movementX, e.movementY, 0.0024)
}
document.oncontextmenu = (e) => {
  if (playing) e.preventDefault()
}
const key = (k) => Number(keys.has(k))
setInterval(() => {
  if (!playing || me.down || !socket.connected || document.hidden) return
  const x = jx + key('KeyD') - key('KeyA'),
    z = jz + key('KeyS') - key('KeyW')
  socket.volatile.emit('input', {
    x,
    z,
    yaw,
    pitch,
    light,
    run: running || keys.has('ShiftLeft') || keys.has('ShiftRight'),
  })
}, 50)
window.addEventListener('resize', () => world?.resize())
let last = 0
function frame(t) {
  requestAnimationFrame(frame)
  if (!playing || t - last < 31) return
  const dt = Math.min(0.12, (t - last) / 1000)
  last = t
  rotate(key('ArrowRight') - key('ArrowLeft'), key('ArrowDown') - key('ArrowUp'), dt * 2)
  if (me.hiding != null && shelters[me.hiding].type === 'cabinet') {
    yaw = Math.min(Math.PI + 0.83, Math.max(Math.PI - 0.83, yaw))
    pitch = Math.max(-0.49, Math.min(0.49, pitch))
  }
  $('light').classList.toggle('active', light && !me.down)
  world.draw(state, me, yaw, pitch, light, t, dt, blackout > t)
}
requestAnimationFrame(frame)
import { makeWorld } from './scene.js'
