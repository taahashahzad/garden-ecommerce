import { cp } from 'node:fs/promises'

// Vercel's Express adapter serves public assets through its CDN.
// Keep the HTML template in the function so "/" is rendered per request.
await cp(
  new URL('../dist/client/assets/', import.meta.url),
  new URL('../public/assets/', import.meta.url),
  { recursive: true },
)
