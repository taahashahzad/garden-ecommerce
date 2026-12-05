import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('../src/glassFracture.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const { createGlassFracture, shatterDuration } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

function area(vertices) {
  return vertices.reduce((sum, a, i) => {
    const b = vertices[(i + 1) % vertices.length]
    return sum + a.x * b.y - b.x * a.y
  }, 0) / 2
}

test('glass shards cover desktop and mobile viewports including edge and corner impacts', () => {
  for (const [width, height] of [[1440, 900], [390, 844], [844, 390]]) {
    for (const [x, y] of [[width / 2, height / 2], [0, 0], [width, 20], [10, height], [width, height]]) {
      for (let seed = 0; seed < 12; seed++) {
        const { shards } = createGlassFracture(width, height, { x, y }, seededRandom(seed))
        assert.ok(shards.length < 215)
        let glassArea = 0
        for (const shard of shards) {
          const faceArea = area(shard.vertices)
          assert.ok(faceArea > 0, 'shards should have positive area and consistent winding')
          glassArea += faceArea
          for (const vertex of shard.vertices) {
            assert.ok(vertex.x >= 0 && vertex.x <= width && vertex.y >= 0 && vertex.y <= height)
          }
        }
        assert.ok(Math.abs(glassArea - width * height) < .0001, 'shards should cover the complete viewport')
      }
    }
  }
})

test('cracks start at impact and shards release progressively within the animation', () => {
  const { impact, cracks, shards } = createGlassFracture(1440, 900, { x: 200, y: 480 }, seededRandom(21))
  assert.deepEqual(impact, { x: 200, y: 480 })
  assert.ok(cracks.filter(crack => crack.from === impact && crack.start === 0).length >= 6)
  assert.ok(cracks.every(crack => crack.end > crack.start && crack.end < .25))
  assert.ok(shards[0].release >= .025)
  assert.ok(shards.at(-1).release - shards[0].release > .08)
  assert.ok(shards.every((shard, i) => Number.isFinite(shard.vx + shard.vy) &&
    shard.release < shatterDuration - .35 && (!i || shards[i - 1].release <= shard.release)))
})
