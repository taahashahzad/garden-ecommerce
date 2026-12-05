import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { before,after,test } from 'node:test'

const date='2026-12-05T09:30:00Z'
const settings={name:'SSR Garden Supplies',description:'Pakistani lawn and garden products.',logo_path:null,
  email:'',phone:'',whatsapp:'',address:'',instagram:'',facebook:'',shipping:250,free_shipping:3000,
  homepage_banner:'Good things take root.',announcement:'Cash on delivery',seo_title:'',meta_description:''}
const category={id:'category',name:'Lawn Care',slug:'lawn-care',description:'Shop lawn supplies.',image_path:'/images/lawn.webp',active:true,updated_at:date}
const product={id:'product',name:'Greeno Lawn Fertilizer – 2kg',slug:'greeno-lawn-fertilizer-2kg',description:'Powder lawn fertilizer for local gardens.',
  price:1200,sale_price:1000,stock:12,benefits:['Strong root development'],instructions:'',
  specifications:{Form:'Powder',Weight:'2 kg'},seo_title:'Greeno in Pakistan',meta_description:'Buy Greeno lawn fertilizer in Pakistan.',
  created_at:date,updated_at:date,brands:{name:'Greeno',slug:'greeno'},categories:category,
  product_images:[{path:'actual-pack.webp',alt:'Greeno lawn fertilizer packaging',position:0}],rating_summary:{average:5,count:1}}
const post={id:'article',title:'Care for your lawn',slug:'care-for-your-lawn',excerpt:'An original lawn care article.',
  content:'<h2>Check the soil</h2><p>Read the garden before you start.</p><script>alert(1)</script>',
  image_path:'/images/lawn.webp',image_alt:'Lawn grass',author:'Garden Editor',featured:true,seo_title:'Garden lawn care guide',
  meta_description:'A practical guide to caring for a lawn.',published_at:date,updated_at:date,canonical_url:null,keywords:['garden'],focus_keyword:'lawn care'}
const responseFor=(table,url)=>{
  const filters=url.searchParams
  const slug=filters.get('slug')
  if(table==='store_settings')return [settings]
  if(table==='categories')return slug&&slug!=='eq.'+category.slug?[]:[category]
  if(table==='products')return slug&&slug!=='eq.'+product.slug||filters.get('id')==='neq.'+product.id?[]:[product]
  if(table==='blog_posts')return slug&&slug!=='eq.'+post.slug||filters.get('id')==='neq.'+post.id?[]:[post]
  return []
}
const mock=createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost')
  if(url.pathname==='/favicon.ico'){res.writeHead(404);res.end();return}
  const table=url.pathname.split('/').pop()
  const data=responseFor(table,url)
  const one=req.headers.accept?.includes('application/vnd.pgrst.object')
  res.setHeader('Content-Type','application/json')
  res.setHeader('Content-Range',data.length?'0-'+(data.length-1)+'/'+data.length:'*/0')
  res.end(JSON.stringify(one?data[0]??null:data))
})
let child
let base
let output=''
before(async()=>{
  mock.listen(0,'127.0.0.1')
  await once(mock,'listening')
  const temporary=createServer()
  temporary.listen(0,'127.0.0.1')
  await once(temporary,'listening')
  const localPort=temporary.address().port
  await new Promise(resolve=>temporary.close(resolve))
  base='http://127.0.0.1:'+localPort
  child=spawn(process.execPath,['scripts/serve.mjs'],{
    env:{...process.env,PORT:String(localPort),HOST:'127.0.0.1',
      VITE_SUPABASE_URL:'http://127.0.0.1:'+mock.address().port,
      VITE_SUPABASE_ANON_KEY:'ssr-test-public-key',VITE_SITE_URL:'https://garden.example.test'},
    stdio:['ignore','pipe','pipe'],
  })
  child.stdout.on('data',chunk=>{output+=chunk})
  child.stderr.on('data',chunk=>{output+=chunk})
  for(let i=0;i<200;i++){
    if(output.includes('listening on'))return
    if(child.exitCode!==null)break
    await new Promise(resolve=>setTimeout(resolve,100))
  }
  assert.fail('SSR server failed to start: '+output)
})
after(()=>{
  child?.kill()
  mock.close()
})

test('dynamic product HTML contains metadata, canonical, and PKR product data',async()=>{
  const response=await fetch(base+'/product/'+product.slug)
  const html=await response.text()
  assert.equal(response.status,200,output)
  assert.match(html,/<h1>Greeno Lawn Fertilizer/)
  assert.match(html,/<title data-page-head>Greeno in Pakistan/)
  assert.match(html,/rel="canonical" href="https:\/\/garden\.example\.test\/product\/greeno-lawn-fertilizer-2kg"/)
  assert.match(html,/"@type":"Product"/)
  assert.match(html,/"priceCurrency":"PKR","price":1000/)
  assert.match(html,/"@type":"AggregateRating","ratingValue":5/)
})

test('journal HTML renders published content and strips unsafe stored markup',async()=>{
  const response=await fetch(base+'/blog/'+post.slug)
  const html=await response.text()
  assert.equal(response.status,200,output)
  assert.match(html,/<h1>Care for your lawn/)
  assert.match(html,/<h2>Check the soil<\/h2>/)
  assert.doesNotMatch(html,/alert\(1\)/)
  assert.match(html,/"@type":"BlogPosting"/)
  assert.match(html,/name="twitter:card" content="summary_large_image"/)
})

test('sitemap, merchant feed, robots, and missing pages use the configured host',async()=>{
  const [sitemap,feed,robots,missing]=await Promise.all(['/sitemap.xml','/merchant.xml','/robots.txt','/product/missing'].map(path=>fetch(base+path)))
  assert.equal(missing.status,404)
  const urls=await sitemap.text()
  for(const path of ['/category/'+category.slug,'/product/'+product.slug,'/blog/'+post.slug]){
    assert.ok(urls.includes('https://garden.example.test'+path),urls)
  }
  assert.match(await robots.text(),/Sitemap: https:\/\/garden.example.test\/sitemap.xml/)
  assert.match(await feed.text(),/<g:sale_price>1000\.00 PKR<\/g:sale_price>/)
})

test('the page endpoint accepts encoded storefront URLs and rejects invalid paths',async()=>{
  const page=await fetch(base+'/_page?url='+encodeURIComponent('/product/'+product.slug))
  assert.equal(page.status,200)
  assert.equal(page.headers.get('cache-control'),'no-store')
  assert.equal((await page.json()).product.name,product.name)
  const invalid=await fetch(base+'/_page?url='+encodeURIComponent('//garden.example.test'))
  assert.equal(invalid.status,400)
})

