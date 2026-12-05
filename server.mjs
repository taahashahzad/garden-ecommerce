import express from 'express'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import * as renderer from './dist/server/entry-server.js'
import { mountStore } from './scripts/store-http.mjs'

const app = express()
const onVercel = process.env.VERCEL === '1'
const template = await readFile(new URL('./dist/client/index.html', import.meta.url), 'utf8')

if (onVercel) app.set('trust proxy', 1)

const assets = express.Router()
const clientDir = fileURLToPath(new URL('./dist/client/', import.meta.url))

function sendAsset(directory, lifetime, immutable = false) {
  const cache = 'public, max-age=' + lifetime + ', s-maxage=' + lifetime + (immutable ? ', immutable' : '')
  return (req, res, next) => {
    const name = req.params.name
    if (!/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)+$/i.test(name)) {
      res.set('Cache-Control', 'no-store').sendStatus(404)
      return
    }
    res.sendFile(name, {
      root: clientDir + directory,
      headers: { 'Cache-Control': cache },
    }, (error) => {
      if (!error) return
      if (error.status === 404 && !res.headersSent) {
        res.set('Cache-Control', 'no-store').sendStatus(404)
        return
      }
      next(error)
    })
  }
}

// The files in the function bundle also serve requests that miss Vercel's static output.
assets.get('/assets/:name', sendAsset('assets', 31536000, true))
assets.get('/images/:name', sendAsset('images', 3600))
if (!onVercel) {
  assets.use(express.static(clientDir, { index: false, maxAge: '1h' }))
}

mountStore(app, {
  middleware: assets,
  load: () => renderer,
  template: () => template,
})

export default app

