import type { PageData } from './data'
import { defaults } from './data'
import { media,safeLink } from './lib'

export const escapeHTML=(input:string)=>input.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!))
export const safeJSON=(data:unknown)=>JSON.stringify(data).replace(/[<>&\u2028\u2029]/g,char=>'\\u'+char.charCodeAt(0).toString(16).padStart(4,'0'))
type Structured=Record<string,unknown>
const schema=(type:string,value:Structured)=>({'@context':'https://schema.org','@type':type,...value})
function getHead(data:PageData,path:string,search:string,origin:string) {
  const s=data.settings||defaults
  const product=data.product,post=data.post,c=data.category
  const publicRoute=['home','shop','category','product','blog','post'].includes(data.kind)
  const canonicalPath=new URL(path,origin)
  const params=new URLSearchParams(search)
  const filtered=[...params.keys()].some(k=>k!=='page')
  if(!filtered&&Number(params.get('page'))>1)canonicalPath.searchParams.set('page',params.get('page')!)
  const canonical=safeLink(post?.canonical_url)||canonicalPath.href
  const name=product?.name||post?.title||c?.name||({shop:'Shop',blog:'Garden Journal',cart:'Shopping cart',account:'Your account',admin:'Admin',checkout:'Checkout',confirmation:'Order confirmation',missing:'Page not found'} as Record<string,string>)[data.kind]
  const title=product?.seo_title||post?.seo_title||(data.kind==='home'&&s.seo_title)||[name,s.name].filter(Boolean).join(' | ')
  const description=product?.meta_description||product?.description||post?.meta_description||post?.excerpt||c?.description||(data.kind==='home'&&s.meta_description)||s.description
  const productImages=product?.product_images.flatMap(image=>{const src=media('product-images',image.path);return src?[new URL(src,origin).href]:[]})
  const image=new URL((post&&media('blog-images',post.image_path))||productImages?.[0]||(c&&media('category-images',c.image_path))||'/images/garden.webp',origin).href
  const logo=media('store-assets',s.logo_path)
  const json:Structured[]=[]
  const noindex=data.status!==200||!publicRoute||filtered||Boolean(product?.preview)||!import.meta.env.VITE_SUPABASE_URL
  if(publicRoute&&data.status===200) {
    if(data.kind==='home'){
      json.push(schema('Organization',{name:s.name,url:origin,description:s.description,logo:logo?new URL(logo,origin).href:undefined,email:s.email||undefined,telephone:s.phone||undefined,sameAs:[safeLink(s.instagram),safeLink(s.facebook)].filter(Boolean)}))
      json.push(schema('WebSite',{name:s.name,url:origin}))
    } else {
      const trail:[string,string][]=[['Home','/']]
      if(product||c) trail.push(['Shop','/shop'])
      if(post) trail.push(['Garden Journal','/blog'])
      if(product?.categories)trail.push([product.categories.name,'/category/'+product.categories.slug])
      trail.push([name||s.name,path])
      json.push(schema('BreadcrumbList',{itemListElement:trail.map(([label,link],i)=>({'@type':'ListItem',position:i+1,name:label,item:new URL(link,origin).href}))}))
    }
    if(product&&!product.preview) {
      const rating=product.rating_summary
      json.push(schema('Product',{name:product.name,description,image:productImages?.length?productImages:undefined,
        brand:product.brands?{'@type':'Brand',name:product.brands.name}:undefined,
        offers:{'@type':'Offer',url:canonical,priceCurrency:'PKR',price:product.sale_price??product.price,availability:'https://schema.org/'+(product.stock?'InStock':'OutOfStock')},
        aggregateRating:rating?.count?{'@type':'AggregateRating',ratingValue:rating.average,reviewCount:rating.count}:undefined,
      }))
    }
    if(post)json.push(schema('BlogPosting',{headline:post.title,description,image,mainEntityOfPage:canonical,author:{'@type':'Person',name:post.author},datePublished:post.published_at,dateModified:post.updated_at,publisher:{'@type':'Organization',name:s.name},keywords:[post.focus_keyword,...post.keywords].filter(Boolean).join(', ')}))
  }
  const tags:[string,string,string][]=[
    ['name','description',description],['name','robots',noindex?'noindex, follow':'index, follow'],
    ['property','og:title',title],['property','og:description',description],['property','og:url',canonical],
    ['property','og:type',post?'article':product?'product':'website'],['property','og:site_name',s.name],
    ['property','og:image',image],['property','og:image:alt',post?.image_alt||product?.name||'A garden in afternoon sunlight'],
    ['name','twitter:card','summary_large_image'],['name','twitter:title',title],['name','twitter:description',description],['name','twitter:image',image],
  ]
  if(import.meta.env.VITE_GOOGLE_SITE_VERIFICATION)tags.push(['name','google-site-verification',import.meta.env.VITE_GOOGLE_SITE_VERIFICATION])
  return '<title data-page-head>'+escapeHTML(title)+'</title><link data-page-head rel="canonical" href="'+escapeHTML(canonical)+'">'+
    tags.map(([attr,k,v])=>'<meta data-page-head '+attr+'="'+k+'" content="'+escapeHTML(v)+'">').join('')+
    json.map(item=>'<script data-page-head type="application/ld+json">'+safeJSON(item)+'</script>').join('')
}
export function renderHead(data:PageData,path:string,search:string,origin:string) {
  return getHead(data,path,search,safeLink(import.meta.env.VITE_SITE_URL)||origin)
}
let previousPage=''
export function applyHead(data:PageData,path:string,search:string) {
  document.head.querySelectorAll('[data-page-head]').forEach(node=>node.remove())
  document.head.insertAdjacentHTML('beforeend',renderHead(data,path,search,window.location.origin))
  const id=import.meta.env.VITE_GA_MEASUREMENT_ID
  const current=path+search
  if(id&&/^G-[A-Z0-9]+$/.test(id)&&current!==previousPage){
    previousPage=current
    const win=window as Window&{dataLayer?:unknown[];gtag?:(...args:unknown[])=>void}
    if(!win.gtag) {
      win.dataLayer=[]
      win.gtag=function(){win.dataLayer?.push(arguments)}
      const script=document.createElement('script')
      script.async=true
      script.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id)
      document.head.appendChild(script)
      win.gtag('js',new Date())
      win.gtag('config',id,{send_page_view:false})
    }
    win.gtag('event','page_view',{page_location:window.location.origin+current,page_title:document.title,send_to:id})
  }
}

