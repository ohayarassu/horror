import * as T from '/three/three.module.min.js'
import { creature } from './creature.js'
import { walls, doors, furniture, shelters, dist } from './world.js'
import { $ } from './ui.js'

function paint(fn, n = 512) {
  const c = document.createElement('canvas')
  c.width = c.height = n
  fn(c.getContext('2d'), n)
  const tex = new T.CanvasTexture(c)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.colorSpace = T.SRGBColorSpace
  return tex
}
const rand = Math.random
function pattern(type) {
  return paint((g, n) => {
    const rect = (color, ...args) => {
      g.fillStyle = color
      g.fillRect(...args)
    }
    rect('#c5bcaa', 0, 0, n, n)
    if (type === 'floor' || type === 'oak') {
      rect('#211814', 0, 0, n, n)
      for (let x = 0; x < n; x += 32) {
        const shift = Math.floor(rand() * 240)
        for (let y = -shift; y < n; y += 256) {
          rect('hsl(27 24% ' + (29 + rand() * 22) + '%)', x, y, 31, 255)
          for (let i = 0; i < 220; i++)
            rect(
              rand() > 0.5 ? '#220e061c' : '#eed6b216',
              x + rand() * 31,
              y + rand() * 256,
              0.5 + rand() * 2,
              rand() * 120,
            )
        }
      }
    } else if (type === 'paper') {
      for (let y = 0; y < n; y += 64)
        for (let x = 0; x < n; x += 64) {
          g.strokeStyle = '#594a3850'
          g.beginPath()
          g.moveTo(x, y + 32)
          g.lineTo(x + 32, y)
          g.lineTo(x + 64, y + 32)
          g.lineTo(x + 32, y + 64)
          g.closePath()
          g.stroke()
          for (let j = 0; j < 6; j++) {
            g.beginPath()
            g.ellipse(x + 32, y + 32, 5, 21, (j * Math.PI) / 6, 0, Math.PI * 2)
            g.stroke()
          }
        }
    } else if (type === 'tile')
      for (let x = 0; x < n; x += 64) {
        rect('#544e46', x, 0, 2, n)
        rect('#544e46', 0, x, n, 2)
      }
    for (let i = 0; i < 95; i++) {
      const x = rand() * n,
        y = rand() * n,
        r = rand() * 73 + 1
      const gradient = g.createRadialGradient(x, y, 0, x, y, r)
      gradient.addColorStop(0, '#1c120d46')
      gradient.addColorStop(1, '#29180600')
      rect(gradient, x - r, y - r, 2 * r, 2 * r)
      for (let j = 0; j < 50; j++)
        rect('#20180c38', x + (rand() - 0.5) * r, y + (rand() - 0.5) * r, rand() * 3, rand() * 5)
      if (type === 'paper') rect('#24180422', x, y, rand() * 3, rand() * 130)
    }
    const pixels = g.getImageData(0, 0, n, n)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const f = rand() * 44 - 22
      for (let k = 0; k < 3; k++) pixels.data[i + k] += f
    }
    g.putImageData(pixels, 0, 0)
  })
}

export function makeWorld() {
  const renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: false, alpha: false })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(73, 1, 0.045, 32)
  const fog = 0x070d12
  scene.background = new T.Color(fog)
  scene.fog = new T.FogExp2(fog, 0.085)
  scene.add(camera)
  const basic = (color) => new T.MeshBasicMaterial({ color })
  const mat = (color, map = null) => new T.MeshLambertMaterial({ color, map })
  const wood = mat(0xe4cdb0, pattern('oak')),
    paper = mat(0xdacdbb, pattern('paper')),
    plaster = mat(0xc3bdb3, pattern('plaster')),
    tiles = mat(0xffffff, pattern('tile')),
    floor = mat(0xf5ebdf, pattern('floor'))
  const black = mat(0x171516),
    brass = mat(0xb68b49),
    cloth = mat(0x823b35, plaster.map),
    white = mat(0xeee8cb, plaster.map),
    dark = mat(0x553528, wood.map)
  const ice = basic(0xbfe5ff),
    gold = basic(0xffd065)
  const boxGeo = new T.BoxGeometry(),
    sphere = new T.SphereGeometry(1, 10, 8)
  function mesh(parent, geo, material, x, y, z, w, h, d) {
    const o = new T.Mesh(geo, material)
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    parent.add(o)
    return o
  }
  const box = (parent, ...a) => mesh(parent, boxGeo, ...a)
  const ball = (parent, ...a) => mesh(parent, sphere, ...a)
  function group(parent, x, y, z) {
    const o = new T.Group()
    parent.add(o)
    o.position.set(x, y, z)
    return o
  }
  // Bake world-scale UVs and vertex shading into one static mesh per material.
  const batches = new Map()
  function block(material, x, y, z, w, h, d, angle = 0) {
    if (!batches.has(material)) batches.set(material, { position: [], normal: [], uv: [], color: [] })
    const b = batches.get(material)
    const geo = new T.BoxGeometry(w, h, d, Math.ceil(w / 0.8), Math.ceil(h / 0.8), Math.ceil(d / 0.8))
    const { uv, normal } = geo.attributes
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        (uv.getX(i) * (normal.getX(i) ? d : w)) / 2.8,
        (uv.getY(i) * (normal.getY(i) ? d : h)) / 2.8,
      )
    }
    geo.rotateY(angle)
    geo.translate(x, y, z)
    const flat = geo.toNonIndexed()
    for (const name of ['position', 'normal', 'uv']) {
      for (const v of flat.attributes[name].array) b[name].push(v)
    }
    const pos = flat.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const X = pos.getX(i),
        Y = pos.getY(i),
        Z = pos.getZ(i)
      const ambient =
        (Y < 0.12 && h > 0.25 ? 0.43 : 1) * (Math.abs(X) > 7.55 || Math.abs(Z) > 8.55 ? 0.56 : 1)
      const blue = Math.max(0, Math.abs(X) - 5) * 0.8 + Math.max(0, -Z - 5) * 0.53
      const glow = Math.max(0, Z - 5) * Math.max(0, 1.9 - Math.abs(X))
      b.color.push(
        ambient * (1 + glow * 1.35 + blue * 0.38),
        ambient * (1 + blue * 0.76),
        ambient * (1 + blue),
      )
    }
    geo.dispose()
    flat.dispose()
  }
  const haloMap = paint((g, n) => {
    const gradient = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2)
    gradient.addColorStop(0, '#fff')
    gradient.addColorStop(0.21, '#ffffff55')
    gradient.addColorStop(1, '#ffffff00')
    g.fillStyle = gradient
    g.fillRect(0, 0, n, n)
  }, 128)
  function halo(parent, x, y, z, size, color, opacity = 0.55) {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: haloMap,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    sprite.scale.set(size, size, 1)
    sprite.position.set(x, y, z)
    parent.add(sprite)
    return sprite
  }
  block(floor, 0, -0.055, 0, 16, 0.11, 18)
  block(plaster, 0, 3.05, 0, 16, 0.1, 18)
  for (const { x, z, w, d } of walls) {
    block(paper, x, 1.5, z, w, 3, d)
    block(dark, x, 0.085, z, w + 0.04, 0.17, d + 0.04)
    block(plaster, x, 2.93, z, w + 0.05, 0.14, d + 0.05)
  }
  for (const s of [-1, 1]) for (const z of [-3, 3]) block(paper, s * 5.1, 2.65, z, 1.4, 0.7, 0.18)
  function windowFrame(x, z, side) {
    const tint = basic(0x426078)
    const panel = (m, a, y, b, w, h, d) =>
      side ? block(m, x - side * b, y, z + a, d, h, w) : block(m, x + a, y, z + b, w, h, d)
    panel(tint, 0, 1.65, 0, 2, 1.85, 0.04)
    for (let i = -1; i <= 1; i++) panel(dark, i, 1.65, 0.05, 0.07, 1.95, 0.11)
    for (const y of [0.7, 2.15, 2.6]) panel(dark, 0, y, 0.05, 2.12, 0.08, 0.14)
    for (const a of [-1, 1])
      for (let i = 0; i < 5; i++)
        panel(cloth, a * (1.15 - i * 0.08), 1.49, 0.18 + (i % 2) * 0.05, 0.094, 2.72, 0.085)
    halo(scene, x - side * 0.2, 1.65, z + (side ? 0 : 0.2), 3.7, 0x88ccff, 0.3)
  }
  windowFrame(0, -8.86, 0)
  for (const s of [-1, 1]) for (const z of [-6, 0, 6]) windowFrame(7.86 * s, z, s)
  for (let i = -8; i <= 8; i += 2) {
    block(black, 0, 2.975, i, 0.29, 0.05, 0.29)
    block(i % 6 ? brass : ice, 0, 2.939, i, 0.21, 0.03, 0.21)
    if (i % 6 === 0) halo(scene, 0, 2.88, i, 1.35, 0xa5dfff)
  }
  for (let i = 0; i < 48; i++) {
    const z = rand() * 16 - 8,
      x = rand() * 2.6 - 1.3
    block(
      i % 3 ? plaster : dark,
      x,
      0.005 + rand() * 0.007,
      z,
      0.14 + rand() * 0.16,
      0.004,
      0.3,
      rand() * 4,
    )
  }
  for (let s of [-1, 1])
    for (let z of [-3, 3]) {
      block(dark, 1.47 * s, 1.65, z, 0.08, 0.96, 0.78)
      block(brass, 1.42 * s, 1.65, z, 0.03, 0.85, 0.67)
      block(black, 1.39 * s, 1.65, z, 0.03, 0.8, 0.62)
      block(plaster, 1.37 * s, 1.64, z, 0.014, 0.3, 0.22, 0.07)
      for (let i = 0; i < 5; i++)
        block(
          cloth,
          1.35 * s,
          1.62 - rand() * 0.13,
          z + 0.09 - i * 0.043,
          0.01,
          0.3 + rand() * 0.25,
          0.015,
        )
    }
  for (const { x, z, w, d, h, type } of furniture) {
    const piece = (m, X, Y, Z, W, H, D) => block(m, x + X, Y, z + Z, W, H, D)
    const side = Math.sign(x)
    if (type === 'table') {
      piece(wood, 0, h - 0.06, 0, w, 0.12, d)
      for (const a of [-1, 1])
        for (const b of [-1, 1]) piece(dark, a * 0.72, 0.36, b * 0.36, 0.085, 0.72, 0.085)
      piece(white, 0.42, h + 0.01, 0.08, 0.26, 0.02, 0.34)
      piece(brass, -0.6, h + 0.13, -0.2, 0.1, 0.26, 0.1)
    } else if (type === 'crate') {
      piece(wood, 0, h / 2, 0, w, h, d)
      for (const a of [-0.26, 0.26]) piece(dark, a, h / 2, 0, 0.065, h + 0.025, d + 0.035)
    } else if (type === 'cabinet') {
      // A hollow shell and real gaps in the slats leave a narrow view of the room.
      piece(dark, 0, h / 2, -d / 2, w, h, 0.055)
      for (const a of [-1, 1]) {
        piece(dark, a * (w / 2 - 0.03), h / 2, 0, 0.06, h, d)
        piece(dark, 0, h / 2 + a * (h / 2 - 0.035), 0, w, 0.07, d)
        piece(wood, a * 0.335, 0.676, d / 2, 0.661, 1.226, 0.054)
        piece(wood, a * 0.335, 2.053, d / 2, 0.661, 0.405, 0.054)
        piece(wood, a * 0.591, 1.57, d / 2, 0.15, 0.57, 0.054)
        piece(brass, a * 0.08, 1.09, d / 2 + 0.065, 0.04, 0.22, 0.05)
      }
      for (let i = 0; i < 5; i++) piece(dark, 0, 1.29 + i * 0.14, d / 2, 1.04, 0.053, 0.064)
      piece(wood, 0.12, h + 0.18, 0.05, 0.69, 0.36, 0.53)
    } else if (type === 'bath') {
      piece(white, 0, h / 2, 0, w, h, d)
      piece(black, 0, h + 0.01, 0, w - 0.17, 0.04, d - 0.19)
      piece(tiles, 0.55, 1.35, 0, 0.08, 2.7, 3)
      for (let i = 0; i < 11; i++) piece(cloth, 0.44, 0.99 + 1.4, i * 0.1, 0.05, 0.94, 0.13)
    } else if (type === 'kitchen') {
      piece(white, 0, h / 2, 0, w, h, d)
      piece(black, 0, h, 0, w + 0.03, 0.07, d)
      for (let i = -1; i <= 1; i++) {
        piece(wood, 0, 1.97, i * 0.94, w, 0.85, 0.91)
        piece(brass, -0.5, 1.85, i * 0.94, 0.05, 0.05, 0.22)
      }
      piece(white, 0, 1.15, 0.42, 0.49, 0.35, 0.47)
    } else {
      piece(dark, 0, 0.22, 0, w, 0.44, d)
      piece(type === 'bed' ? white : cloth, 0, 0.46, 0, w, 0.19, d)
      if (type === 'sofa') {
        piece(cloth, side * 0.63, 0.75, 0, 0.26, 0.85, d)
        for (const a of [-1, 1]) piece(dark, 0, 0.53, a * 1.12, w, 0.42, 0.21)
      } else piece(cloth, 0, 0.59, 0.56, w, 0.14, 1.3)
      piece(white, 0.15, 0.65, -0.74, 0.94, 0.19, 0.5)
    }
    piece(black, 0, 0.01, 0, w + 0.025, 0.02, d + 0.025)
  }
  const panels = doors.map(({ x, z }) => {
    block(paper, x, 2.67, z, 0.18, 0.66, 1.4)
    block(wood, x, 2.32, z, 0.29, 0.1, 1.55)
    for (const a of [-1, 1]) block(wood, x, 1.15, z + a * 0.69, 0.28, 2.3, 0.09)
    const pivot = group(scene, x, 0, z - 0.66)
    box(pivot, wood, 0, 1.13, 0.66, 0.085, 2.26, 1.31)
    for (const y of [0.55, 1.68]) {
      box(pivot, dark, 0, y, 0.66, 0.1, 0.87, 1.05)
      box(pivot, wood, 0, y, 0.66, 0.11, 0.8, 0.98)
    }
    ball(pivot, brass, 0, 1, 1.16, 0.135, 0.066, 0.066)
    pivot.children.forEach((o) => (o.castShadow = true))
    return pivot
  })
  block(black, 0, 1.2, 8.82, 1.7, 2.4, 0.1)
  const gate = group(scene, -0.79, 0, 8.73)
  box(gate, dark, 0.79, 1.17, 0, 1.58, 2.34, 0.08)
  box(gate, brass, 1.37, 1, -0.08, 0.22, 0.06, 0.12)
  const sign = basic(0xff4035)
  sign.map = paint((g) => {
    g.fillStyle = '#fff'
    g.textAlign = 'center'
    g.font = 'bold 110px sans-serif'
    g.fillText('ВЫХОД', 256, 300)
  })
  block(sign, 0, 2.58, 8.78, 1.5, 0.87, 0.04)
  const exitLight = new T.PointLight(0xff2311, 4, 4)
  exitLight.position.set(0, 2.43, 8.15)
  scene.add(exitLight)
  for (const [material, b] of batches) {
    const geo = new T.BufferGeometry()
    for (const key in b)
      geo.setAttribute(key, new T.Float32BufferAttribute(b[key], key === 'uv' ? 2 : 3))
    const m = material.clone()
    m.vertexColors = true
    if (material === sign) m.color = sign.color
    const mesh = new T.Mesh(geo, m)
    mesh.castShadow = mesh.receiveShadow = material.isMeshLambertMaterial === true
    scene.add(mesh)
  }
  batches.clear()
  const fuses = Array.from({ length: 5 }, () => {
    const obj = group(scene, 0, 0, 0)
    box(obj, gold, 0, 0, 0, 0.12, 0.32, 0.12)
    for (const y of [-0.14, 0.14]) box(obj, brass, 0, y, 0, 0.15, 0.08, 0.15)
    halo(obj, 0, 0, 0, 1.3, 0xffa419, 0.85)
    return obj
  })
  function actor() {
    const root = group(scene, 0, 0, 0),
      body = group(root, 0, 0, 0)
    const skin = mat(0x466176)
    const head = group(body, 0, 1.55, -0.07),
      legs = [],
      arms = []
    ball(head, skin, 0, 0, 0, 0.147, 0.207, 0.17)
    box(head, black, 0, 0, -0.116, 0.28, 0.13, 0.11)
    box(head, ice, 0, 0.082, -0.16, 0.09, 0.04, 0.05)
    box(body, dark, 0, 1.15, 0.18, 0.38, 0.48, 0.21)
    box(body, brass, 0, 1.28, 0.29, 0.28, 0.035, 0.02)
    ball(body, skin, 0, 1.11, 0, 0.25, 0.39, 0.17)
    for (const a of [-1, 1]) {
      const leg = group(body, 0.115 * a, 0.88, 0),
        arm = group(body, 0.24 * a, 1.37, 0)
      legs.push(leg)
      arms.push(arm)
      ball(leg, black, 0, -0.42, 0, 0.094, 0.46, 0.108)
      ball(arm, skin, 0, -0.35, 0, 0.073, 0.38, 0.085)
    }
    body.traverse((o) => {
      if (o.isMesh) o.castShadow = true
    })
    function animate(p, t, dt) {
      const shelter = shelters[p?.hiding]
      root.visible = !!p && shelter?.type !== 'cabinet'
      if (shelter) {
        root.position.set(p.x, 0, p.z)
        root.rotation.y = 0
        body.rotation.z = Math.PI / 2
        body.position.set(0.82, 0.31, 0)
        head.rotation.x = 0
        for (const limb of [...legs, ...arms]) limb.rotation.x = 0
        return
      }
      body.position.x = 0
      if (!p) return
      if (Math.hypot(root.position.x - p.x, root.position.z - p.z) > 1.5) root.position.set(p.x, 0, p.z)
      root.position.lerp(new T.Vector3(p.x, 0, p.z), 1 - Math.exp(-dt * 20))
      root.rotation.y = p.yaw
      body.rotation.z = p.down ? 1.45 : 0
      body.position.y = p.down ? 0.14 : 0.015 * Math.sin(t * 0.004)
      head.rotation.x = p.pitch || 0

      legs.forEach((leg, i) => {
        const swing = p.moving ? Math.sin(t * (p.run ? 0.014 : 0.009) + i * Math.PI) * 0.38 : 0
        leg.rotation.x = swing
        arms[i].rotation.x = -swing * 0.6
      })
    }
    return animate
  }
  const beast = creature(scene, plaster.map, haloMap),
    mates = [actor(), actor()]
  const ambient = new T.HemisphereLight(0xb7d9ff, 0x897878, 0.47)
  scene.add(ambient)
  const beams = Array.from({ length: 3 }, (_, i) => {
    const lamp = new T.SpotLight(i ? 0xdbeeff : 0xfff1d8, 0, 15, 0.53, 0.78, 1.13)
    scene.add(lamp, lamp.target)
    return lamp
  })
  const dustGeo = new T.BufferGeometry()
  dustGeo.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from({ length: 1500 }, (_, i) => (i % 3 === 1 ? rand() * 3 : rand() * 16 - 8)),
      3,
    ),
  )
  const dust = new T.Points(
    dustGeo,
    new T.PointsMaterial({
      color: 0xbcd8d7,
      size: 0.016,
      opacity: 0.38,
      transparent: true,
      depthWrite: false,
    }),
  )
  scene.add(dust)
  beams[0].shadow.mapSize.set(512, 512)
  beams[0].shadow.camera.near = 0.1
  beams[0].shadow.bias = -0.0006
  beams[0].shadow.normalBias = 0.015
  let scale = 1,
    slow = 0,
    last = 0
  function resize() {
    const q = $('quality').value
    renderer.shadowMap.enabled = beams[0].castShadow = q === 'high'
    const width = renderer.domElement.clientWidth,
      height = renderer.domElement.clientHeight
    camera.aspect = width / height
    camera.fov = camera.aspect < 1 ? 87 : 72
    camera.updateProjectionMatrix()
    const cap = q === 'low' ? 330000 : q === 'high' ? 2000000 : 850000 * scale
    const factor = Math.min(devicePixelRatio, Math.sqrt(cap / (width * height)))
    renderer.setSize(Math.round(width * factor), Math.round(height * factor), false)
  }
  let lastShelter = null
  function draw(s, p, yaw, pitch, light, t, dt, blackout) {
    if (t - last > 44 && t - last < 180) slow++
    else slow = Math.max(0, slow - 1)
    last = t
    if (slow > 24 && scale > 0.46 && $('quality').value === 'auto') {
      scale *= 0.75
      slow = 0
      resize()
    }
    const danger = Math.max(0, 1 - dist(p, s.monster) / 4)
    $('hud').style.boxShadow = 'inset 0 0 18vmin rgba(' + Math.round(155 * danger) + ',0,0,.75)'
    const bob = p.moving ? Math.sin(t * (p.run ? 0.021 : 0.014)) * 0.029 : 0
    const shelter = shelters[p.hiding]
    const dest = new T.Vector3(p.x, shelter?.type === 'table' ? 0.34 : p.down ? 0.42 : 1.56 + bob, p.z)
    if (shelter?.type === 'cabinet') dest.set(p.x, 1.5, p.z + 0.022)
    if (lastShelter !== shelter || camera.position.distanceTo(dest) > 1.2) camera.position.copy(dest)
    else camera.position.lerp(dest, 1 - Math.exp(-dt * 24))
    lastShelter = shelter
    camera.rotation.set(pitch, yaw, p.down ? 0.21 : danger * 0.015 * Math.sin(t * 0.034), 'YXZ')
    const others = s.players.filter((q) => q.online && q.id !== p.id)
    mates.forEach((animate, i) => animate(others[i], t, dt))
    beast(s.monster, t, dt)
    ambient.intensity = blackout ? 0.05 : 0.54
    beams.forEach((lamp, i) => {
      const q = i ? others[i - 1] : p
      lamp.intensity =
        q &&
        q.hiding == null &&
        !q.down &&
        (i ? q.light : light) &&
        (!blackout || Math.sin(t * 0.034) > 0.76)
          ? i
            ? 7
            : 13
          : 0
      if (!lamp.intensity) return
      if (!i) lamp.position.copy(camera.position)
      else lamp.position.set(q.x, 1.58, q.z)
      const dir = new T.Vector3(0, 0, -1).applyEuler(
        i ? new T.Euler(q.pitch, q.yaw, 0, 'YXZ') : camera.rotation,
      )
      lamp.target.position.copy(lamp.position).addScaledVector(dir, 5)
      lamp.position.y -= 0.055
      lamp.position.addScaledVector(dir, -0.26)
    })
    panels.forEach((pivot, i) => {
      pivot.rotation.y +=
        ((s.open[i] ? Math.sign(doors[i].x) * 1.57 : 0) - pivot.rotation.y) * Math.min(1, dt * 10)
    })
    const unlocked = !s.items.length
    gate.rotation.y += ((unlocked ? 1.5 : 0) - gate.rotation.y) * dt * 6
    sign.color.set(unlocked ? 0x54ffab : 0xff4035)
    exitLight.color.copy(sign.color)
    fuses.forEach((obj, i) => {
      const item = s.items[i]
      obj.visible = !!item
      if (item) {
        obj.position.set(item.x, item.y + 0.05 + 0.035 * Math.sin(t * 0.004), item.z)
        obj.rotation.y = t * 0.002
      }
    })
    dust.position.y = 0.12 * Math.sin(t * 0.001)
    renderer.render(scene, camera)
  }
  return { resize, draw }
}
