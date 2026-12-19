const paths = {
  sound: 'M11 4 5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 4q8 8 0 16',
  mute: 'M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6',
  gear: 'M10 2h4l.6 2.4 2 .9 2.2-1.1 2.9 3-1.2 2.2.7 1.7L23 12l-.5 3-2.2.6-.9 1.7.7 2-3.1 2-2-1.2-2 .4L12 22H9l-.6-2.2-1.9-1-2 .9-2.3-3 1-2-.5-2L1 12l.5-3 2.1-.7.9-1.9-.5-2 3-1.6 1.5 1.3z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  phones: 'M3 15v-3a9 9 0 0 1 18 0v3M3 14h4v7H5a2 2 0 0 1-2-2z M21 14h-4v7h2a2 2 0 0 0 2-2z',
  plus: 'M12 3v18M3 12h18',
  enter: 'M14 3h6v18h-6M2 12h13m-5-5 5 5-5 5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3l-1 1v1m0 3v.2',
  back: 'M21 12H3m7-7-7 7 7 7',
  play: 'M6 3l14 9-14 9z',
  copy: 'M9 8h12v13H9zM5 16H3V3h12v2',
  again: 'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
  users: 'M3 21v-2q0-5 6-5t6 5v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4q6 3 0 7m2 4q4 1 3 6',
  light: 'M6 2h12v5l-3 4v11H9V11L6 7zM6 6h12m-6 7v2',
  hand: 'M7 12V6q1-3 3 0v5-8q1-3 3 0v8-6q1-3 3 0v7-4q2-3 3 0v9q-1 5-6 5H9L2 12q1-3 5 0z',
  run: 'M17 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M5 11l3-4 5 1-4 6 6 2v6 M13 8l3 4h5 M9 14l-3 5H2',
}
export const $ = (id) => document.getElementById(id)
export function icon(el, name) {
  el.querySelector('svg')?.remove()
  el.insertAdjacentHTML(
    'afterbegin',
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="' +
      paths[name] +
      '"/></svg>',
  )
}
document.querySelectorAll('[data-icon]').forEach((el) => icon(el, el.dataset.icon))
const canvas = document.createElement('canvas'),
  ctx = canvas.getContext('2d')
canvas.width = canvas.height = 400
for (const key of ['grain', 'wear']) {
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 400, 400)
  ctx.globalCompositeOperation = key === 'wear' ? 'destination-out' : 'source-over'
  for (let i = 0; i < 60000; i++) {
    const size = i < 180 ? Math.random() * 4 : 1
    ctx.globalAlpha = Math.random() * (key === 'grain' || i < 4500 ? 1 : 0.37)
    ctx.fillStyle = Math.random() > 0.5 ? 'black' : '#777'
    ctx.fillRect(Math.random() * 400, Math.random() * 400, size, size * Math.random() * 1.8)
  }
  document.body.style.setProperty('--' + key, 'url(' + canvas.toDataURL() + ')')
  ctx.globalAlpha = 1
}
