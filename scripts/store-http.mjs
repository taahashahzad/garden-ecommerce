export function mountStore(app, { middleware, load, template, fixStacktrace }) {
  app.disable('x-powered-by')
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.set('X-Frame-Options', 'DENY')
    next()
  })

  function origin(req, renderer) {
    if (renderer.siteUrl) return new URL(renderer.siteUrl).origin
    const host = req.get('host')
    return host && /^[a-z0-9.:[\]-]+$/i.test(host)
      ? req.protocol + '://' + host
      : 'http://localhost:5173'
  }

  function pathValid(value) {
    return typeof value === 'string' && value.length <= 2000 && /^\/(?![\\/])/.test(value)
  }

  app.get('/index.html', (_req, res) => res.redirect(301, '/'))
  app.use(middleware)

  app.get('/_page', async (req, res) => {
    if (!pathValid(req.query.url)) {
      res.status(400).json({ error: 'Invalid page' })
      return
    }
    res.set('Cache-Control', 'no-store').json(await (await load()).loadPage(req.query.url))
  })

  app.get('/merchant.xml', async (req, res) => {
    const renderer = await load()
    const xml = await renderer.merchantFeed(origin(req, renderer))
    res.set('Cache-Control', 'public, max-age=120').type('application/xml').send(xml)
  })

  app.get('/sitemap.xml', async (req, res) => {
    const renderer = await load()
    const xml = await renderer.sitemap(origin(req, renderer))
    res.set('Cache-Control', 'public, max-age=120').type('application/xml').send(xml)
  })

  app.get('/robots.txt', async (req, res) => {
    const renderer = await load()
    res.type('text/plain').send(renderer.configured
      ? 'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /account\nDisallow: /cart\nDisallow: /checkout\nDisallow: /confirmation\nDisallow: /_page\nSitemap: ' + origin(req, renderer) + '/sitemap.xml\n'
      : 'User-agent: *\nDisallow: /\n')
  })

  app.use(async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') { next(); return }
    if (!pathValid(req.originalUrl)) { res.sendStatus(400); return }
    if (/\.(?:webp|png|js|css|svg|ico|map|woff2?)$/i.test(req.path)) {
      res.sendStatus(404)
      return
    }
    const renderer = await load()
    const page = await renderer.render(req.originalUrl, origin(req, renderer))
    const html = await template(req.originalUrl)
    res.set('Cache-Control', 'no-store').status(page.status).type('html').send(html
      .replace('<!--page-head-->', () => page.head)
      .replace('<!--page-data-->', () => page.data)
      .replace('<!--app-html-->', () => page.body))
  })

  app.use((error, _req, res, next) => {
    fixStacktrace?.(error)
    console.error(error)
    if (res.headersSent) { next(error); return }
    res.status(503).set('Cache-Control', 'no-store').send('This page is temporarily unavailable.')
  })
}
