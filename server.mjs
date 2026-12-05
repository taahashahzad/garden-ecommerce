import express from 'express'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'

const root=fileURLToPath(new URL('.',import.meta.url))
const production=process.argv.includes('--production')
const environment={...loadEnv(production?'production':'development',root,''),...process.env}
const app=express()
const httpServer=createServer(app)
app.disable('x-powered-by')
app.use((req,res,next)=>{
  res.set('X-Content-Type-Options','nosniff')
  res.set('Referrer-Policy','strict-origin-when-cross-origin')
  res.set('X-Frame-Options','DENY')
  next()
})
const vite=production?null:await (await import('vite')).createServer({
  root, server:{middlewareMode:true,hmr:{server:httpServer}}, appType:'custom',
})
app.get('/index.html',(_req,res)=>res.redirect(301,'/'))
if(vite)app.use(vite.middlewares)
else {
  app.use('/assets',express.static(root+'dist/client/assets',{immutable:true,maxAge:'1y'}))
  app.use(express.static(root+'dist/client',{index:false,maxAge:'1h'}))
}
const built=production?await import('./dist/server/entry-server.js'):null
const load=()=>built||vite.ssrLoadModule('/src/entry-server.tsx')
const templatePath=new URL(production?'./dist/client/index.html':'./index.html',import.meta.url)
const staticTemplate=production?await readFile(templatePath,'utf8'):null
function origin(req) {
  if(environment.VITE_SITE_URL)return new URL(environment.VITE_SITE_URL).origin
  const host=req.get('host')
  return host&&/^[a-z0-9.:[\]-]+$/i.test(host)?req.protocol+'://'+host:'http://localhost:5173'
}
function pathValid(value){return typeof value==='string'&&value.length<=2000&&/^\/(?![\\/])/.test(value)}
app.get('/_page',async(req,res)=>{
  if(!pathValid(req.query.url)){res.status(400).json({error:'Invalid page'});return}
  res.set('Cache-Control','no-store').json(await (await load()).loadPage(req.query.url))
})
app.get('/merchant.xml',async(req,res)=>{
  const xml=await (await load()).merchantFeed(origin(req))
  res.set('Cache-Control','public, max-age=120').type('application/xml').send(xml)
})
app.get('/sitemap.xml',async(req,res)=>{
  const xml=await (await load()).sitemap(origin(req))
  res.set('Cache-Control','public, max-age=120').type('application/xml').send(xml)
})
app.get('/robots.txt',(req,res)=>{
  const configured=Boolean(environment.VITE_SUPABASE_URL&&environment.VITE_SUPABASE_ANON_KEY)
  res.type('text/plain').send(configured
    ? 'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /account\nDisallow: /cart\nDisallow: /checkout\nDisallow: /confirmation\nDisallow: /_page\nSitemap: '+origin(req)+'/sitemap.xml\n'
    : 'User-agent: *\nDisallow: /\n')
})
app.use(async(req,res,next)=>{
  if(req.method!=='GET'&&req.method!=='HEAD'){next();return}
  if(!pathValid(req.originalUrl)){res.sendStatus(400);return}
  if(/\.(?:webp|png|js|css|svg|ico|map|woff2?)$/i.test(req.path)){res.sendStatus(404);return}
  let template=staticTemplate||await readFile(templatePath,'utf8')
  if(vite)template=await vite.transformIndexHtml(req.originalUrl,template)
  const page=await (await load()).render(req.originalUrl,origin(req))
  res.set('Cache-Control','no-store').status(page.status).type('html').send(template
    .replace('<!--page-head-->',()=>page.head)
    .replace('<!--page-data-->',()=>page.data)
    .replace('<!--app-html-->',()=>page.body))
})
app.use((error,req,res,next)=>{
  vite?.ssrFixStacktrace(error)
  console.error(error)
  if(res.headersSent){next(error);return}
  res.status(503).set('Cache-Control','no-store').send('This page is temporarily unavailable.')
})
const port=Number(environment.PORT||5173)
httpServer.listen(port,environment.HOST||'0.0.0.0',()=>console.log('Field & Fern listening on http://127.0.0.1:'+port))

