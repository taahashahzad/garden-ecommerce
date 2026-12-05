export type GlassPoint = { x: number; y: number }
export type GlassCrack = { from: GlassPoint; to: GlassPoint; start: number; end: number; hairline: boolean }
export type GlassShard = {
  vertices: GlassPoint[]
  center: GlassPoint
  release: number
  vx: number
  vy: number
  roll: number
  yaw: number
  pitch: number
  depth: number
  sheen: number
}

export const shatterDuration = .84
export const gravity = 980
export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
const TAU = 2 * Math.PI
const distance = (a: GlassPoint, b: GlassPoint) => Math.hypot(a.x - b.x, a.y - b.y)
const interpolate = (a: GlassPoint, b: GlassPoint, t: number): GlassPoint => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})

export function createGlassFracture(width: number, height: number, click: GlassPoint, random = Math.random) {
  const inset = Math.min(4, width / 4, height / 4)
  const impact = { x: clamp(click.x, inset, width - inset), y: clamp(click.y, inset, height - inset) }
  const diagonal = Math.hypot(width, height)
  const mobile = width < 680
  const rayCount = mobile ? 10 : 15
  const offset = random() * TAU
  const unit = TAU / rayCount
  const corners = [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }]
  const cornerAngles = corners.map(point => ({
    angle: (Math.atan2(point.y - impact.y, point.x - impact.x) + TAU) % TAU,
    edge: point,
  }))
  const spokes = [...cornerAngles]
  for (let i = 0; i < rayCount; i++) {
    const angle = (offset + (i + random() * .7) * unit) % TAU
    if (cornerAngles.some(corner => Math.abs(Math.sin((corner.angle - angle) / 2)) < .06)) continue
    const dx = Math.cos(angle), dy = Math.sin(angle)
    const reach = Math.min(
      dx >= 0 ? (width - impact.x) / dx : -impact.x / dx,
      dy >= 0 ? (height - impact.y) / dy : -impact.y / dy,
    )
    spokes.push({
      angle,
      edge: { x: clamp(impact.x + dx * reach, 0, width), y: clamp(impact.y + dy * reach, 0, height) },
    })
  }
  spokes.sort((a, b) => a.angle - b.angle)

  // Each sector shares vertices with its neighbors. Corners are explicit endpoints
  // so the glass still covers the viewport when the impact is near an edge.
  const levels = mobile ? [.045, .12, .25, .46, .71] : [.034, .094, .19, .33, .53, .76]
  const rays = spokes.map(({ edge }) => {
    const reach = distance(edge, impact) / diagonal
    return [impact, ...levels.map(fraction => interpolate(impact, edge,
      fraction ** (.85 + reach * .42) * (.87 + random() * .26),
    )), edge]
  })

  const cracks: GlassCrack[] = []
  const shards: GlassShard[] = []
  const wave = (point: GlassPoint) => Math.sqrt(distance(point, impact) / diagonal) * .135
  function addCrack(from: GlassPoint, to: GlassPoint, hairline = false, crossing = false) {
    if (distance(to, impact) < distance(from, impact)) [from, to] = [to, from]
    const start = wave(from) + (crossing ? .028 : 0)
    const end = Math.max(start + .014, wave(to) + (crossing ? .038 : 0))
    cracks.push({ from, to, start, end, hairline })
    return end
  }
  function addShard(vertices: GlassPoint[], release: number) {
    const center = {
      x: vertices.reduce((sum, point) => sum + point.x, 0) / vertices.length,
      y: vertices.reduce((sum, point) => sum + point.y, 0) / vertices.length,
    }
    const distanceFromClick = distance(center, impact) / diagonal
    const angle = Math.atan2(center.y - impact.y, center.x - impact.x) + (random() - .5) * .64
    const speed = clamp(diagonal / 1100, .58, 1.55) * (260 + random() * 340 + 170 * (1 - distanceFromClick))
    const signedSpin = (minimum: number, range: number) => (random() < .5 ? -1 : 1) * (minimum + random() * range)
    shards.push({
      vertices, center, release: release + random() * .036,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 70,
      roll: signedSpin(.4, 5.4), yaw: signedSpin(1.5, 8.4), pitch: signedSpin(.8, 5.3),
      depth: (random() - .32) * .7, sheen: random(),
    })
  }

  const spokeEnds = rays.map(ray => ray.slice(1).map((node, i) => addCrack(ray[i], node)))
  const ringEnds = rays.map((ray, i) => {
    const next = rays[(i + 1) % rays.length]
    return levels.map((_, j) => addCrack(ray[j + 1], next[j + 1], j === 0, true))
  })
  rays.forEach((ray, i) => {
    const j = (i + 1) % rays.length
    const next = rays[j]
    const firstBreak = Math.max(spokeEnds[i][0], spokeEnds[j][0], ringEnds[i][0])
    addShard([impact, ray[1], next[1]], firstBreak)
    for (let r = 1; r < ray.length - 1; r++) {
      const release = Math.max(spokeEnds[i][r], spokeEnds[j][r], ringEnds[i][r - 1], ringEnds[i][r] ?? 0)
      const [a, b, c, d] = [ray[r], ray[r + 1], next[r + 1], next[r]]
      if (random() < (r < 3 ? .64 : .27)) {
        // Smaller triangular splinters are most common around the strike.
        const branch = addCrack(a, c, r < 3, true)
        addShard([a, b, c], Math.max(release, branch))
        addShard([a, c, d], Math.max(release, branch))
      } else {
        addShard([a, b, c, d], release)
      }
    }
  })
  return { impact, cracks, shards: shards.sort((a, b) => a.release - b.release) }
}
