let ctx,
  bus,
  buffer,
  drone,
  step = 0,
  breath = 0,
  pulse = 0
export function volume(v) {
  if (bus) bus.gain.setTargetAtTime(v, ctx.currentTime, 0.03)
}
export function unlock(v) {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
    bus = ctx.createGain()
    bus.connect(ctx.destination)
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    drone = ctx.createGain()
    drone.gain.value = 0
    drone.connect(bus)
    for (const f of [43, 44.3, 87]) {
      const o = ctx.createOscillator()
      o.frequency.value = f
      o.connect(drone)
      o.start()
    }
  }
  ctx.resume()
  volume(v)
}
export function ambience(play) {
  if (ctx) drone.gain.setTargetAtTime(play ? 0.035 : 0, ctx.currentTime, 0.3)
}
function tone(hz, to, duration, level, noise = false, delay = 0, attack = 0.012, pan = 0) {
  const t = ctx.currentTime + delay,
    g = ctx.createGain(),
    o = noise ? ctx.createBufferSource() : ctx.createOscillator()
  let freq
  if (noise) {
    o.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    o.connect(filter)
    filter.connect(g)
    freq = filter.frequency
  } else {
    o.connect(g)
    freq = o.frequency
  }
  freq.setValueAtTime(hz, t)
  freq.exponentialRampToValueAtTime(to, t + duration)
  if (pan && ctx.createStereoPanner) {
    const stereo = ctx.createStereoPanner()
    stereo.pan.value = pan
    g.connect(stereo).connect(bus)
  } else g.connect(bus)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(level, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  o.start(t)
  o.stop(t + duration)
}
export function footfall(distance, pan, hidden) {
  if (!ctx) return
  const gain = 0.34 * (1 - distance / 8) ** 1.5
  tone(88, 31, 0.46, gain, false, 0, 0.02, pan)
  tone(hidden ? 280 : 610, 118, 0.37, gain * 0.89, true, 0.045, 0.02, pan)
}
export function effect(kind) {
  if (!ctx) return
  if (['table', 'emerge', 'cabinet'].includes(kind)) {
    tone(740, 180, 0.7, 0.14, true)
    tone(166, 60, 0.32, 0.13, false, 0.17)
  } else if (kind === 'take' || kind === 'revive') {
    tone(620, 880, 0.4, 0.18)
    tone(1320, 1280, 0.6, 0.1, false, 0.1)
  } else if (kind === 'open' || kind === 'close') {
    tone(160, 63, 0.95, 0.16, true)
    tone(256, 123, 0.7, 0.07)
    tone(86, 40, 0.35, 0.32, false, 0.42)
  } else if (kind === 'knock' || kind === 'break') {
    for (let i = 0; i < 3; i++) tone(155, 40, 0.36, 0.45, false, i * 0.19)
  } else if (kind === 'whisper') {
    for (let i = 0; i < 4; i++) tone(2400, 500, 1, 0.24, true, i * 0.17, 0.2)
  } else if (kind === 'caught' || kind === 'blackout') {
    tone(875, 25, 1.8, 0.6, true)
    tone(120, 30, 1.6, 0.38)
    tone(320, 48, 1, 0.14)
  } else tone(1900, 280, 0.12, 0.17, true)
}
export function sounds(p, d) {
  if (!ctx) return
  const now = ctx.currentTime
  if (p.moving && now > step) {
    step = now + (p.run ? 0.29 : 0.48)
    tone(111, 36, 0.23, 0.21)
    tone(730, 170, 0.32, 0.14, true)
  }
  if (now > breath) {
    breath = now + (p.run ? 1.3 : 3.3)
    tone(490, 1200, 1.2, p.run ? 0.17 : 0.08, true, 0, 0.4)
    tone(960, 300, 1.1, 0.11, true, 0.62, 0.22)
  }
  if (d < 6 && now > pulse) {
    pulse = now + 0.34 + d * 0.1
    tone(74, 38, 0.3, 0.38)
    tone(71, 35, 0.28, 0.22, false, 0.16)
  }
}
