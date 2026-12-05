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
if (!onVercel) {
  const clientDir = fileURLToPath(new URL('./dist/client/', import.meta.url))
  assets.use('/assets', express.static(clientDir + 'assets', { immutable: true, maxAge: '1y' }))
  assets.use(express.static(clientDir, { index: false, maxAge: '1h' }))
}

mountStore(app, {
  middleware: assets,
  load: () => renderer,
  template: () => template,
})

export default app

