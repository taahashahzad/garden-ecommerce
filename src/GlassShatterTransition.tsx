import { useEffect, useLayoutEffect, useRef } from 'react'
import { animate } from 'framer-motion'
import { clamp, createGlassFracture, gravity, shatterDuration, type GlassShard } from './glassFracture'
import { playGlassSound } from './glassSound'

export type GlassSnapshot = {
  image: HTMLCanvasElement | null
  width: number
  height: number
  x: number
  y: number
  key: string
}

const useCommit = import.meta.env.SSR ? useEffect : useLayoutEffect

function prepareShard(shard: GlassShard) {
  const { vertices, center } = shard
  const silhouette = new Path2D()
  const lightEdges = new Path2D()
  const darkEdges = new Path2D()
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  vertices.forEach(({ x, y }, i) => {
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
    if (i === 0) silhouette.moveTo(x - center.x, y - center.y)
    else silhouette.lineTo(x - center.x, y - center.y)
    const next = vertices[(i + 1) % vertices.length]
    const edge = next.x - x > next.y - y ? lightEdges : darkEdges
    edge.moveTo(x - center.x, y - center.y)
    edge.lineTo(next.x - center.x, next.y - center.y)
  })
  silhouette.closePath()
  return { ...shard, silhouette, lightEdges, darkEdges, left, top, width: right - left, height: bottom - top }
}

type PreparedShard = ReturnType<typeof prepareShard>

function paintShard(context: CanvasRenderingContext2D, shard: PreparedShard, time: number, snapshot: GlassSnapshot) {
  const age = time - shard.release
  const opacity = 1 - clamp((age - .24) / (shatterDuration - shard.release - .24)) ** 1.5
  if (opacity <= .01) return
  const { center, silhouette, sheen } = shard
  const x = center.x + shard.vx * age
  const y = center.y + shard.vy * age + .5 * gravity * age * age
  const margin = Math.max(shard.width, shard.height)
  if (x < -margin || y < -margin || x > snapshot.width + margin || y > snapshot.height + margin) return

  const yaw = shard.yaw * age
  const pitch = shard.pitch * age
  const front = Math.cos(yaw) * Math.cos(pitch) > 0
  const perspective = 1 / (1 + shard.depth * age)
  const specular = Math.abs(Math.sin(yaw + pitch * .65 + sheen * .55)) ** 14
  const transmission = clamp(age * 3.2) * (.18 + sheen * .27)

  context.save()
  context.translate(x, y)
  context.rotate(shard.roll * age)
  // Foreshorten both axes as the glass tumbles past the light and edge-on.
  context.transform(Math.cos(yaw) * perspective, Math.sin(yaw) * Math.sin(pitch) * .23, 0, Math.cos(pitch) * perspective, 0, 0)

  if (snapshot.image && front) {
    const sx = snapshot.image.width / snapshot.width
    const sy = snapshot.image.height / snapshot.height
    context.save()
    context.clip(silhouette)
    context.globalAlpha = opacity * (1 - transmission)
    context.drawImage(snapshot.image,
      shard.left * sx, shard.top * sy, shard.width * sx, shard.height * sy,
      shard.left - center.x, shard.top - center.y, shard.width, shard.height,
    )
    context.restore()
  }

  context.globalAlpha = opacity * (front ? .04 + specular * .2 : .12 + specular * .25)
  context.fillStyle = front ? '#e1f6ff' : '#adc8d1'
  context.fill(silhouette)

  context.lineWidth = .85 + specular * .75
  context.globalAlpha = opacity * (.35 + specular * .52)
  context.strokeStyle = '#effbff'
  context.stroke(front ? shard.lightEdges : shard.darkEdges)

  context.lineWidth = .85
  context.globalAlpha = opacity * (.18 + (1 - specular) * .14)
  context.strokeStyle = '#182527'
  context.stroke(front ? shard.darkEdges : shard.lightEdges)
  context.restore()
}

export function GlassShatterTransition({ snapshot, onDone }: { snapshot: GlassSnapshot; onDone: (key: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const done = useRef(onDone)
  done.current = onDone

  useCommit(() => {
    const { width, height, image, x, y, key } = snapshot
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!context || !element) { done.current(key); return }

    try {
      const ratio = Math.min(1, Math.sqrt(1040000 / (width * height)))
      element.width = Math.max(1, Math.round(width * ratio))
      element.height = Math.max(1, Math.round(height * ratio))
      const { impact, cracks, shards } = createGlassFracture(width, height, { x, y })
      const pieces = shards.map(prepareShard)
      const flash = context.createRadialGradient(impact.x * ratio, impact.y * ratio, 0,
        impact.x * ratio, impact.y * ratio, Math.min(width, height) * .12 * ratio)
      flash.addColorStop(0, 'rgba(240, 252, 255, .55)')
      flash.addColorStop(.11, 'rgba(224, 246, 255, .28)')
      flash.addColorStop(1, 'rgba(220, 245, 255, 0)')
      let released = 0
      let remaining: Path2D | null = null

      function paint(time: number) {
        if (!context) return
        context.setTransform(ratio, 0, 0, ratio, 0, 0)
        context.clearRect(0, 0, width, height)
        const previous = released
        while (released < pieces.length && pieces[released].release <= time) released++
        if (previous !== released) {
          remaining = new Path2D()
          for (let i = released; i < pieces.length; i++) {
            const { vertices } = pieces[i]
            remaining.moveTo(vertices[0].x, vertices[0].y)
            for (const point of vertices.slice(1)) remaining.lineTo(point.x, point.y)
            remaining.closePath()
          }
        }
        if (released < pieces.length) {
          context.save()
          if (remaining) context.clip(remaining)
          if (image) context.drawImage(image, 0, 0, width, height)
          const primary = new Path2D()
          const hairlines = new Path2D()
          for (const crack of cracks) {
            const amount = clamp((time - crack.start) / (crack.end - crack.start))
            if (!amount) continue
            const path = crack.hairline ? hairlines : primary
            path.moveTo(crack.from.x, crack.from.y)
            path.lineTo(
              crack.from.x + (crack.to.x - crack.from.x) * amount,
              crack.from.y + (crack.to.y - crack.from.y) * amount,
            )
          }
          context.strokeStyle = 'rgba(23, 34, 40, .65)'
          context.lineWidth = 1.65
          context.stroke(primary)
          context.strokeStyle = 'rgba(237, 250, 255, .87)'
          context.lineWidth = .69
          context.stroke(primary)
          context.strokeStyle = 'rgba(229, 246, 254, .64)'
          context.lineWidth = .5
          context.stroke(hairlines)
          context.restore()
        }
        for (let i = 0; i < released; i++) paintShard(context, pieces[i], time, snapshot)

        const spark = Math.sin(Math.PI * clamp(time / .085))
        if (spark > .01) {
          context.save()
          context.setTransform(1, 0, 0, 1, 0, 0)
          context.fillStyle = flash
          context.globalAlpha = spark * .66
          context.fillRect(0, 0, element!.width, element!.height)
          context.restore()
        }
      }

      paint(0)
      const controls = animate(0, shatterDuration, {
        duration: shatterDuration, ease: 'linear', onUpdate: paint, onComplete: () => done.current(key),
      })
      const stopSound = playGlassSound()
      const fallback = setTimeout(() => done.current(key), 1050)
      return () => { controls.stop(); stopSound?.(); clearTimeout(fallback) }
    } catch {
      done.current(key)
    }
  }, [snapshot])

  return <canvas ref={canvas} className="glass-overlay" aria-hidden="true" data-no-snapshot />
}
