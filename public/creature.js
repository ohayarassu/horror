import * as T from '/three/three.module.min.js'

// Parts are built in joint-local coordinates, then batched into one mesh per joint.
export function creature(scene, texture, shadowMap) {
  const ash = 0x857a78,
    pallor = 0xbfb0a7,
    shadow = 0x443438,
    marrow = 0x7d4441,
    black = 0x100c10,
    ivory = 0xd5b494
  const skin = new T.MeshPhongMaterial({
    map: texture,
    vertexColors: true,
    shininess: 13,
    specular: 0x201c1b,
  })
  const parts = new Map()
  function joint(parent, x = 0, y = 0, z = 0) {
    const j = new T.Group()
    j.position.set(x, y, z)
    parent.add(j)
    parts.set(j, { position: [], color: [], uv: [], index: [] })
    return j
  }
  // Each cross section defines height, two radii and an optional offset of its centre.
  function loft(j, color, sections, steps = 12) {
    const b = parts.get(j),
      base = b.position.length / 3,
      tint = new T.Color(color)
    sections.forEach(([y, w, d, z = 0, x = 0], row) => {
      for (let k = 0; k < steps; k++) {
        const angle = (k * 2 * Math.PI) / steps
        const n = 1 + 0.026 * Math.sin(k * 57 + row * 14)
        const shade = 0.83 + 0.17 * Math.sin(k * 37 + row * 11)
        b.position.push(x + w * n * Math.cos(angle), y, z + d * n * Math.sin(angle))
        b.color.push(tint.r * shade, tint.g * shade, tint.b * shade)
        b.uv.push(0.5 + 0.47 * Math.cos(angle), row / (sections.length - 1))
        if (row) {
          const a = base + (row - 1) * steps + k,
            c = base + (row - 1) * steps + ((k + 1) % steps)
          b.index.push(a, a + steps, c, c, a + steps, c + steps)
        }
      }
    })
  }
  function muscle(j, color, x, y, z, w, h, d, tilt = 0, depth = 0) {
    loft(
      j,
      color,
      [-1, -0.72, -0.34, 0, 0.34, 0.72, 1].map((f) => {
        const r = Math.sqrt(1 - f * f)
        return [y + f * h, w * r, d * r, z + depth * f, x + tilt * f]
      }),
      10,
    )
  }
  const root = joint(scene),
    hips = joint(root, 0, 1.05),
    chest = joint(hips, 0, 0.1)
  // The contact shadow stays on the floor, independent of hip motion.
  const contact = new T.Mesh(
    new T.PlaneGeometry(1.38, 1.08),
    new T.MeshBasicMaterial({
      map: shadowMap,
      color: 0x000000,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  )
  contact.rotation.x = -Math.PI / 2
  contact.position.y = 0.016
  root.add(contact)
  loft(hips, shadow, [
    [-0.16, 0, 0],
    [-0.09, 0.16, 0.11],
    [0.02, 0.198, 0.132],
    [0.16, 0.124, 0.11],
    [0.23, 0, 0],
  ])
  // Ragged layers gathered at the waist.
  loft(
    hips,
    0x302a2b,
    [
      [-0.16, 0.22, 0.155],
      [-0.066, 0.229, 0.16],
      [0.029, 0.208, 0.151],
      [0.105, 0.171, 0.129],
      [0.14, 0.151, 0.117],
    ],
    24,
  )
  loft(
    chest,
    ash,
    [
      [-0.09, 0, 0],
      [0, 0.152, 0.113],
      [0.125, 0.111, 0.09, 0.019],
      [0.23, 0.134, 0.102, 0.016],
      [0.33, 0.194, 0.126],
      [0.45, 0.237, 0.152, -0.015],
      [0.55, 0.254, 0.143, -0.016],
      [0.61, 0.297, 0.127, -0.02],
      [0.68, 0.176, 0.108, -0.018],
      [0.73, 0.075, 0.08, -0.04],
      [0.76, 0, 0, -0.055],
    ],
    22,
  )
  muscle(chest, pallor, 0, 0.41, 0.122, 0.022, 0.315, 0.019, 0, 0.004)
  muscle(chest, ash, 0, 0.738, -0.082, 0.084, 0.173, 0.085, 0, -0.078)
  const skull = joint(chest, 0, 0.862, -0.18),
    jaw = joint(skull, 0, -0.046, -0.024)
  loft(
    skull,
    pallor,
    [
      [-0.096, 0.055, 0.065, -0.052],
      [-0.057, 0.097, 0.097, -0.038],
      [-0.027, 0.13, 0.122, -0.012],
      [0.026, 0.124, 0.14],
      [0.075, 0.137, 0.157, 0.01],
      [0.148, 0.111, 0.129, 0.025],
      [0.192, 0.067, 0.09, 0.022],
      [0.208, 0, 0, 0.02],
    ],
    22,
  )
  muscle(skull, shadow, 0, -0.009, -0.149, 0.021, 0.055, 0.028, 0, 0.018)
  muscle(skull, black, 0, -0.099, -0.129, 0.065, 0.09, 0.032, 0, 0.018)
  muscle(jaw, marrow, 0, -0.126, -0.094, 0.068, 0.029, 0.045, 0, -0.005)
  for (let k = -4; k <= 4; k++) {
    const x = 0.0125 * k,
      z = -0.164 + x * x * 6
    const l = 0.016 + 0.011 * Math.cos(k * 5)
    loft(
      skull,
      ivory,
      [
        [-0.071 - l, 0, 0, z, x],
        [-0.068, 0.007, 0.008, z + 0.005, x],
      ],
      6,
    )
    loft(
      jaw,
      ivory,
      [
        [-0.121, 0.006, 0.007, z + 0.04, x],
        [-0.111 + l * 0.7, 0, 0, z + 0.035, x],
      ],
      6,
    )
  }
  const eyes = new T.MeshBasicMaterial({ color: 0xffddaa })
  const limbs = []
  for (const s of [-1, 1]) {
    muscle(skull, shadow, 0.059 * s, 0.012, -0.122, 0.057, 0.046, 0.025, 0.014 * s)
    muscle(skull, black, 0.058 * s, 0.01, -0.14, 0.043, 0.027, 0.014, 0.006 * s)
    muscle(skull, ash, 0.06 * s, 0.052, -0.121, 0.063, 0.022, 0.028, 0.021 * s)
    muscle(skull, ash, 0.102 * s, -0.031, -0.084, 0.025, 0.049, 0.043, 0.019 * s)
    muscle(skull, ash, 0.13 * s, -0.014, 0.016, 0.018, 0.05, 0.03, 0.008 * s)
    muscle(jaw, ash, 0.072 * s, -0.079, -0.065, 0.024, 0.083, 0.026, 0.026 * s, 0.053)
    const eye = new T.Mesh(new T.SphereGeometry(0.009, 8, 6), eyes)
    eye.position.set(0.056 * s, 0.008, -0.154)
    skull.add(eye)
    // Follow the curvature of the torso from the sternum to the flanks.
    for (let i = 0; i < 5; i++) {
      const y = 0.332 + i * 0.048,
        depth = 0.144 + 0.009 * i
      loft(chest, ash, [
        [y - 0.054, 0, 0, -0.015, 0.15 * s],
        [y - 0.028, 0.033, 0.026, -0.077, 0.152 * s],
        [y, 0.05, 0.024, -depth * 0.78, 0.115 * s],
        [y + 0.017, 0.04, 0.018, -depth * 0.94, 0.061 * s],
        [y + 0.025, 0, 0, -depth, 0.024 * s],
      ])
      muscle(chest, pallor, 0.002 * s, y, 0.13, 0.018, 0.017, 0.016)
    }
    for (let i = 0; i < 8; i++) {
      const x = (0.108 + i * 0.005) * s,
        z = -0.07 + i * 0.024
      loft(
        skull,
        black,
        [
          [-0.1 - 0.12 * Math.sin(i * 16) ** 2, 0, 0, z, x * 1.14],
          [0.04, 0.008, 0.01, z, x],
          [0.15, 0.011, 0.014, z * 0.57, x * 0.69],
          [0.204, 0, 0, z * 0.2, x * 0.32],
        ],
        5,
      )
    }
    muscle(chest, pallor, 0.153 * s, 0.59, -0.134, 0.135, 0.021, 0.028, -0.047 * s)
    muscle(chest, ash, 0.13 * s, 0.535, 0.096, 0.092, 0.137, 0.065, 0.056 * s)
    muscle(chest, pallor, 0.062 * s, 0.703, -0.115, 0.019, 0.11, 0.022, -0.035 * s, -0.057)
    const shoulder = joint(chest, 0.284 * s, 0.57, -0.014)
    muscle(shoulder, ash, 0, -0.02, 0, 0.093, 0.13, 0.103, -0.012 * s)
    loft(shoulder, ash, [
      [-0.57, 0.042, 0.049],
      [-0.48, 0.044, 0.052],
      [-0.26, 0.067, 0.083],
      [-0.18, 0.059, 0.074],
      [-0.02, 0.078, 0.073],
    ])
    muscle(shoulder, marrow, 0.035 * s, -0.3, -0.033, 0.025, 0.237, 0.022, -0.016 * s)
    const elbow = joint(shoulder, 0, -0.55)
    muscle(elbow, ash, 0, 0, 0.014, 0.057, 0.067, 0.064)
    loft(elbow, ash, [
      [-0.58, 0.032, 0.031],
      [-0.48, 0.034, 0.04],
      [-0.25, 0.05, 0.052],
      [-0.11, 0.071, 0.068],
      [-0.03, 0.049, 0.041],
    ])
    muscle(elbow, pallor, 0.026 * s, -0.3, -0.026, 0.012, 0.27, 0.012, 0.018 * s, -0.015)
    const hand = joint(elbow, 0, -0.56)
    muscle(hand, ash, 0, -0.076, 0, 0.063, 0.112, 0.032)
    for (let k = 0; k < 5; k++) {
      const thumb = k === 0,
        x = (k - 2) * 0.028 * s,
        end = x * 1.6,
        length = thumb ? 0.23 : 0.39 - 0.034 * Math.abs(k - 2)
      loft(
        hand,
        ash,
        [
          [-length, 0, 0, -0.064, end * 0.9],
          [-length + 0.043, 0.009, 0.01, -0.014, end],
          [-length * 0.71, 0.013, 0.014, 0.006, end],
          [-length * 0.65, 0.011, 0.011, 0.008, end],
          [thumb ? -0.052 : -0.129, 0.017, 0.015, 0, x],
        ],
        7,
      )
    }
    const hip = joint(hips, 0.116 * s, -0.045)
    loft(hip, shadow, [
      [-0.515, 0.064, 0.06],
      [-0.39, 0.075, 0.085],
      [-0.225, 0.097, 0.11],
      [-0.074, 0.095, 0.105],
      [0.056, 0.065, 0.081],
    ])
    muscle(hip, ash, 0.03 * s, -0.232, -0.059, 0.063, 0.24, 0.062, 0.015 * s)
    const hem = s === 1 ? -0.355 : -0.252
    loft(hip, 0x2d2828, [
      [hem, 0.11, 0.134],
      [hem + 0.05, 0.107, 0.119],
      [-0.17, 0.119, 0.136],
      [-0.09, 0.125, 0.141],
      [0.009, 0.095, 0.135],
    ])
    for (let k = 0; k < 8; k++) {
      const a = k * 2.4,
        x = 0.09 * Math.cos(a),
        z = 0.111 * Math.sin(a)
      loft(
        hip,
        0x292425,
        [
          [hem - 0.155 * Math.sin(k * 57) ** 2, 0.002, 0.003, z * 1.1, x * 1.28],
          [hem + 0.027, 0.022, 0.021, z, x],
          [hem + 0.08, 0.012, 0.018, z, x],
        ],
        6,
      )
    }
    const knee = joint(hip, 0, -0.49)
    muscle(knee, ash, 0, 0, -0.02, 0.064, 0.08, 0.07)
    loft(knee, ash, [
      [-0.491, 0.042, 0.04],
      [-0.34, 0.039, 0.043, 0.017],
      [-0.19, 0.061, 0.079, 0.03],
      [-0.117, 0.067, 0.075, 0.017],
      [0, 0.055, 0.054],
    ])
    muscle(knee, pallor, 0, -0.259, -0.036, 0.016, 0.202, 0.012)
    const ankle = joint(knee, 0, -0.49)
    muscle(ankle, shadow, 0, -0.015, -0.059, 0.072, 0.062, 0.15, 0, 0.069)
    for (let i = -2; i <= 2; i++)
      muscle(ankle, ash, i * 0.026, -0.036, -0.184, 0.015, 0.025, 0.059 - i * s * 0.007)
    limbs.push({ s, hip, knee, ankle, shoulder, elbow, hand })
  }
  for (const [joint, b] of parts) {
    if (!b.index.length) continue
    const geo = new T.BufferGeometry()
    for (const key of ['position', 'color', 'uv'])
      geo.setAttribute(key, new T.Float32BufferAttribute(b[key], key === 'uv' ? 2 : 3))
    geo.setIndex(b.index)
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, skin)
    mesh.castShadow = true
    joint.add(mesh)
  }
  const goal = new T.Vector3()
  let phase = 0,
    drive = 0,
    first = true
  return (monster, t, dt) => {
    goal.set(monster.x, 0, monster.z)
    if (first || root.position.distanceTo(goal) > 1.5) {
      root.position.copy(goal)
      root.rotation.y = monster.yaw
      first = false
    }
    const distance = root.position.distanceTo(goal) * (1 - Math.exp(-dt * 17))
    root.position.lerp(goal, 1 - Math.exp(-dt * 17))
    const turn = monster.yaw - root.rotation.y
    root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 10))
    const hunt = monster.hunting ? 1 : 0
    drive += (Math.min(1, distance / (dt * 1.18)) - drive) * (1 - Math.exp(-dt * 12))
    phase += distance * (hunt ? 3.9 : 5.2)
    const breath = Math.sin(t * 0.0036)
    hips.position.y = 1.05 + 0.034 * drive * Math.cos(phase * 2) - hunt * 0.055
    hips.rotation.y = 0.097 * drive * Math.sin(phase)
    chest.rotation.set(
      -0.13 - 0.19 * hunt + breath * 0.017,
      -hips.rotation.y * 1.9,
      0.05 * drive * Math.sin(phase),
    )
    chest.scale.x = 1 + 0.026 * breath
    skull.rotation.set(
      0.025 + 0.14 * hunt + 0.055 * Math.sin(t * 0.005),
      (1 - hunt) * 0.42 * Math.sin(t * 0.0022),
      0.16 + 0.14 * Math.sin(t * 0.0016),
    )
    jaw.rotation.x = -0.11 - 0.22 * hunt - 0.061 * breath
    for (const { s, hip, knee, ankle, shoulder, elbow, hand } of limbs) {
      const swing = drive * Math.sin(phase) * s,
        lift = drive * Math.max(0, Math.cos(phase) * s)
      const flex = 0.24 + lift * (0.77 + 0.37 * hunt)
      hip.rotation.x = swing * (0.31 + 0.15 * hunt) + flex * 0.5
      knee.rotation.x = -flex
      ankle.rotation.x = -hip.rotation.x + flex - 0.34 * lift
      shoulder.rotation.set(
        -0.12 - 0.4 * swing + 0.31 * hunt + 0.18 * s,
        0.15 * s,
        (0.185 + 0.035 * s + 0.05 * breath) * s,
      )
      elbow.rotation.x = 0.32 + 0.11 * s + 0.13 * Math.cos(phase) * drive * s + 0.33 * hunt
      hand.rotation.set(-0.24 + 0.15 * swing, 0.45 * s, s * 0.08)
    }
  }
}
