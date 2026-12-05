import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import { App } from './app'
import { loadPage,pageUrl,sitemapPaths } from './data'
import { loadView } from './views'
import { escapeHTML,renderHead,safeJSON } from './seo'
import { media,publicDb,unwrap } from './lib'

export {loadPage}
export {configured} from './lib'
export const siteUrl = import.meta.env.VITE_SITE_URL
export async function render(url:string,origin:string) {
  const data=await loadPage(url)
  const View=await loadView(data.kind)
  const {pathname,search}=pageUrl(url)
  return {status:data.status,body:renderToString(<StaticRouter location={url}><App data={data} View={View}/></StaticRouter>),head:renderHead(data,pathname,search,origin),data:safeJSON(data)}
}
export async function sitemap(origin:string) {
  const paths=await sitemapPaths()
  return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
    paths.map(({url,lastmod})=>'<url><loc>'+escapeHTML(new URL(url,origin).href)+'</loc>'+(lastmod?'<lastmod>'+escapeHTML(lastmod)+'</lastmod>':'')+'</url>').join('')+'</urlset>'
}

export async function merchantFeed(origin:string) {
  const entries:string[]=[]
  const tag=(key:string,value:string|number)=>'<'+key+'>'+escapeHTML(String(value))+'</'+key+'>'
  if(publicDb){
    for(let start=0;;start+=250){
      const rows=unwrap(await publicDb.from('products').select(
        'id,name,slug,description,price,sale_price,stock,brands(name),product_images(path,position)',
      ).eq('active',true).gt('price',0).order('id').range(start,start+249))||[]
      for(const p of rows){
        const photo=[...(p.product_images||[])].sort((a,b)=>a.position-b.position)[0]
        const source=media('product-images',photo?.path)
        if(!source||!p.description)continue
        const brand=p.brands as unknown as {name:string}|null
        entries.push('<item>'+tag('g:id',p.id)+tag('g:title',p.name)+tag('g:description',p.description)+
          tag('g:link',new URL('/product/'+p.slug,origin).href)+tag('g:image_link',new URL(source,origin).href)+
          tag('g:condition','new')+tag('g:availability',p.stock?'in_stock':'out_of_stock')+tag('g:price',Number(p.price).toFixed(2)+' PKR')+
          (p.sale_price?tag('g:sale_price',Number(p.sale_price).toFixed(2)+' PKR'):'')+
          (brand?tag('g:brand',brand.name):'')+'</item>')
      }
      if(rows.length<250)break
    }
  }
  return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>'+
    tag('title','Garden supply catalog')+tag('link',origin)+tag('description','Available garden and lawn care products')+entries.join('')+'</channel></rss>'
}
