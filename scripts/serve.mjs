import express from 'express'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { createServer as createViteServer, loadEnv } from 'vite'
import { mountStore } from './store-http.mjs'

const production = process.argv.includes('--production')
const root = fileURLToPath(new URL('../', import.meta.url))
const environment = { ...loadEnv(production ? 'production' : 'development', root, ''), ...process.env }
let httpServer

if (production) {
  const { default: app } = await import('../server.mjs')
  httpServer = createServer(app)
} else {
  const app = express()
  httpServer = createServer(app)
  const vite = await createViteServer({
    root, server: { middlewareMode: true, hmr: { server: httpServer } }, appType: 'custom',
  })
  mountStore(app, {
    middleware: vite.middlewares,
    load: () => vite.ssrLoadModule('/src/entry-server.tsx'),
    template: async (url) => vite.transformIndexHtml(url, await readFile(new URL('../index.html', import.meta.url), 'utf8')),
    fixStacktrace: (error) => vite.ssrFixStacktrace(error),
  })
}

const port = Number(environment.PORT || 5173)
httpServer.listen(port, environment.HOST || '0.0.0.0', () => {
  console.log('Field & Fern listening on http://127.0.0.1:' + httpServer.address().port)
})
