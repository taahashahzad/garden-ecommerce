import { publicDb, reviewColumns, unwrap } from './lib'

export type Category = { id:string; name:string; slug:string; description:string; image_path?:string | null }
export type Brand = { id:string; name:string; slug:string }
export type Product = {
  id:string; name:string; slug:string; description:string; price:number; sale_price:number|null; stock:number;
  specifications:Record<string,string>; benefits:string[]; instructions:string; seo_title:string; meta_description:string;
  created_at:string; updated_at:string; popularity:number; featured:boolean;
  brands:Brand|null; categories:Category|null; product_images:{path:string;alt:string;position:number}[];
  rating_summary?:{average:number|null;count:number}; preview?:boolean
}
export type Review = {id:string;display_name:string;rating:number;body:string;created_at:string}
export type Post = {
  id:string; slug:string; title:string; excerpt:string; content:string; author:string; image_path:string|null; image_alt:string;
  published_at:string; updated_at:string; seo_title:string; meta_description:string; canonical_url:string|null;
  focus_keyword:string; keywords:string[]; featured:boolean; blog_categories:Pick<Category,'id'|'name'|'slug'>|null
}
export type Settings = {
  name:string; description:string; logo_path:string|null; email:string; phone:string; whatsapp:string; address:string; instagram:string;
  facebook:string; shipping:number; free_shipping:number|null; homepage_banner:string; announcement:string; seo_title:string; meta_description:string;
}
export type PageData = {
  kind: string; settings:Settings; categories:Category[]; brands:Brand[]; products:Product[]; best:Product[]; recent:Product[];
  posts:Post[]; blogCategories:Category[]; product?:Product; post?:Post; featuredPost?:Post; category?:Category; reviews:Review[];
  count:number; page:number; status:number; error?:string; testimonials?:Review[]
}
export const defaults:Settings = {
  name:'Field & Fern',description:'Garden and lawn care essentials for growers across Pakistan.',logo_path:null,email:'',phone:'',
  whatsapp:'',address:'',instagram:'',facebook:'',shipping:250,free_shipping:null,
  homepage_banner:'Good things take root.',announcement:'Cash on delivery available across Pakistan',seo_title:'',meta_description:'',
}
export const pageSize = 12
export const productSelect = '*,brands(id,name,slug),categories(id,name,slug,description),product_images(path,alt,position),rating_summary'
const postSelect = '*,blog_categories(id,name,slug)'
const postCardSelect = 'id,slug,title,excerpt,author,image_path,image_alt,published_at,updated_at,featured,blog_categories(id,name,slug)'
const productSlug = 'greeno-lawn-fertilizer-2kg'
const previewCategories:Category[] = [
  ['Lawn Care','lawn-care','lawn'],['Fertilizers','fertilizers','soil'],['Seeds','seeds','seeds'],
  ['Gardening Tools','gardening-tools','tools'],['Plant Care','plant-care','seeds'],
  ['Organic Fertilizers','organic-fertilizers','soil'],['Kitchen Gardening','kitchen-gardening','seeds'],
].map(([name,slug,image])=>({id:slug,name,slug,image_path:'/images/'+image+'.webp',description:''}))
const previewBrand = {id:'greeno',slug:'greeno',name:'Greeno'}
const preview:Product = {
  id:'preview-greeno',name:'Greeno Lawn Fertilizer – 2kg',slug:productSlug,description:'Powder lawn fertilizer suitable for lawns and green grass, kitchen gardens, horticulture plants, and nurseries.',
  price:0,sale_price:null,stock:0,specifications:{Form:'Powder',Weight:'2 kg','Approximate coverage':'5–8 Marla'},
  benefits:['Greener grass','Thicker lawn','Improved soil fertility','Strong root development','Longer-lasting effect'],
  instructions:'',seo_title:'',meta_description:'',created_at:'',updated_at:'',popularity:0,
  featured:true,brands:previewBrand,categories:previewCategories[0],product_images:[],preview:true,
}
const previews:Post[] = [
  {slug:'read-your-lawn',title:'Get to know your lawn',excerpt:'A simple walk around the garden can tell you where to start.',image_path:'/images/lawn.webp', image_alt:'Sunlit lawn grass',content:'<p>Walk the lawn in the morning and again later in the day. Notice where shade sits, where water collects and where grass is wearing thin.</p><h2>Watch what changes</h2><p>Take a photo from the same spot each week. A record makes it easier to tell whether a change is seasonal or specific to one patch.</p>'},
  {slug:'first-kitchen-garden',title:'Your first kitchen garden',excerpt:'Make the most of a sunny corner with a few well-chosen pots.',image_path:'/images/seeds.webp',image_alt:'Vegetable seedlings in terracotta pots',content:'<p>Start with a few containers close enough to check every day. Look for a spot with good light and make sure each pot drains freely.</p><h2>Start with what you eat</h2><p>Choose one or two plants you already use in the kitchen. Growing a few favourites gives you time to see how they respond to your space.</p>'},
  {slug:'garden-soil-basics',title:'Start with the soil',excerpt:'Learn to observe the ground your plants depend on.',image_path:'/images/soil.webp',image_alt:'Hands holding garden soil',content:'<p>Check a few parts of your garden before deciding where to plant. Some areas may drain quickly while others stay wet after rain.</p><h2>Keep a record</h2><p>Note which beds were easy to water and which needed extra attention. Use those observations when planning next season.</p>'},
].map(post=>({...post,id:post.slug,author:'Field & Fern',published_at:'2026-12-05T00:00:00Z',updated_at:'2026-12-05T00:00:00Z',seo_title:'',meta_description:'',canonical_url:null,focus_keyword:'',keywords:[],featured:false,blog_categories:null}))

export function routeKind(path:string) {
  if (path === '/') return 'home'
  if (path === '/shop') return 'shop'
  if (/^\/category\/[^/]+$/.test(path)) return 'category'
  if (/^\/product\/[^/]+$/.test(path)) return 'product'
  if (path === '/blog') return 'blog'
  if (/^\/blog\/[^/]+$/.test(path)) return 'post'
  if (['/cart','/checkout','/confirmation'].includes(path)) return path.slice(1)
  if (path === '/account' || /^\/account\/(addresses|orders(\/[^/]+)?|reset)$/.test(path)) return 'account'
  if (path === '/admin' || /^\/admin\/(products|categories|brands|orders|customers|blogs|blog-categories|settings|coupons|reviews)(\/[^/]+)?$/.test(path)) return 'admin'
  return 'missing'
}
export function pageUrl(input:string) {
  const url = new URL(input,'http://localhost')
  url.pathname = url.pathname.replace(/\/+$/,'') || '/'
  return url
}
export const blankPage = (kind:string):PageData => ({
  kind,settings:defaults,categories:[],brands:[],products:[],best:[],recent:[],posts:[],blogCategories:[],reviews:[],
  page:1,count:0,status:kind==='missing'?404:200,
})
const escapedSearch = (value:string) => value.replace(/[,%_()*\\]/g,' ').trim().slice(0,80)
const productResult = (value:unknown) => value as Product[]
const postResult = (value:unknown) => value as Post[]
function demo(data:PageData, search:URLSearchParams, slug:string) {
  data.categories=previewCategories
  data.brands=[previewBrand]
  data.category=previewCategories.find(c=>c.slug===slug)
  if (data.kind==='home') { data.products=[preview]; data.posts=previews }
  if (['shop','category'].includes(data.kind)) {
    const q = search.get('q')?.toLowerCase() || ''
    const cat = data.category?.id || search.get('category')
    const brand = search.get('brand')
    data.products = (!cat || cat===preview.categories?.id) && (!brand || brand===previewBrand.id) &&
      preview.name.toLowerCase().includes(q) && !search.get('stock') && !search.get('min') && !search.get('max') ? [preview] : []
    data.count=data.products.length
  }
  if (data.kind==='product' && slug===preview.slug) data.product=preview
  if (data.kind==='blog') {
    const q=search.get('q')?.toLowerCase() || ''
    data.posts=previews.filter(p=>p.title.toLowerCase().includes(q))
    data.count=data.posts.length
    if (!q) data.featuredPost=previews[0]
  }
  if (data.kind==='post') {data.post=previews.find(p=>p.slug===slug); data.posts=previews.filter(p=>p.slug!==slug)}
  return data
}
export async function loadPage(input:string):Promise<PageData> {
  const {pathname,searchParams:search}=pageUrl(input)
  const slug=pathname.split('/').pop() || ''
  const kind=routeKind(pathname)
  const data=blankPage(kind)
  data.page=Math.min(10000,Math.max(1,parseInt(search.get('page')||'1',10)||1))
  try {
    if (!publicDb) demo(data,search,slug)
    else {
      const client=publicDb
      const products=()=>client.from('products').select(productSelect).eq('active',true)
      const posts=()=>client.from('blog_posts').select(postCardSelect,{count:'exact'}).eq('status','published')
      const from=(data.page-1)*pageSize
      await Promise.all([
        (async()=>{data.settings=unwrap(await client.from('store_settings').select('*').single()) as Settings})(),
        (async()=>{
          if (['home','shop','category'].includes(kind)) {
            data.categories=unwrap(await client.from('categories').select('*').eq('active',true).order('created_at').order('name')) as Category[]
          }
          if (kind==='home') {
            const [featured,best,recent,articles,customerReviews]=await Promise.all([
              products().eq('featured',true).order('created_at',{ascending:false}).limit(4),
              products().gt('popularity',0).order('popularity',{ascending:false}).limit(4),
              products().order('created_at',{ascending:false}).limit(4),posts().order('published_at',{ascending:false}).limit(3),
              client.from('reviews').select(reviewColumns).eq('approved',true).gte('rating',4).order('created_at',{ascending:false}).limit(3),
            ])
            data.products=productResult(unwrap(featured));data.best=productResult(unwrap(best));data.recent=productResult(unwrap(recent));data.posts=postResult(unwrap(articles))
            data.testimonials=unwrap(customerReviews) as Review[]
          }
          if (kind==='shop'||kind==='category') {
            data.category=data.categories.find(c=>c.slug===slug)
            if (kind==='category'&&!data.category) return
            data.brands=unwrap(await client.from('brands').select('*').order('name')) as Brand[]
            let query=client.from('products').select(productSelect,{count:'exact'}).eq('active',true)
            const category=data.category?.id||data.categories.find(c=>c.id===search.get('category'))?.id
            const brand=data.brands.find(b=>b.id===search.get('brand'))?.id
            const q=escapedSearch(search.get('q')||'')
            if (q) query=query.or('name.ilike.%'+q+'%,description.ilike.%'+q+'%')
            if (category) query=query.eq('category_id',category)
            if (brand) query=query.eq('brand_id',brand)
            if (search.get('stock')==='in') query=query.gt('stock',0)
            if (search.get('stock')==='out') query=query.eq('stock',0)
            for (const range of ['min','max']) {
              const value=search.get(range)
              if (value && Number.isFinite(Number(value)) && Number(value)>=0) query=query.filter('selling_price',range==='min'?'gte':'lte',value)
            }
            const sort=search.get('sort')
            query=query.order(sort?.startsWith('price')?'selling_price':sort==='popular'?'popularity':'created_at',{ascending:sort==='price-asc'}).order('id')
            const result=await query.range(from,from+pageSize-1)
            data.products=result.error?.code==='PGRST103'?[]:productResult(unwrap(result));data.count=result.count||0
          }
          if (kind==='product') {
            data.product=unwrap(await products().eq('slug',slug).maybeSingle()) as Product|undefined
            if (data.product) {
              const p=data.product
              let related=products().neq('id',p.id)
              if (p.categories) related=related.eq('category_id',p.categories.id)
              const [items,reviews]=await Promise.all([
                related.limit(4),client.from('reviews').select(reviewColumns).eq('product_id',p.id).eq('approved',true).order('created_at',{ascending:false}).limit(50),
              ])
              data.products=productResult(unwrap(items));data.reviews=unwrap(reviews) as Review[]
            }
          }
          if (kind==='blog') {
            data.blogCategories=unwrap(await client.from('blog_categories').select('*').order('name')) as Category[]
            let query=posts()
            const q=escapedSearch(search.get('q')||'')
            const category=data.blogCategories.find(c=>c.slug===search.get('category'))
            if (q) query=query.or('title.ilike.%'+q+'%,excerpt.ilike.%'+q+'%')
            if (category) query=query.eq('category_id',category.id)
            const result=await query.order('published_at',{ascending:false}).order('id').range(from,from+pageSize-1)
            data.posts=result.error?.code==='PGRST103'?[]:postResult(unwrap(result));data.count=result.count||0
            if (!category&&!q&&data.page===1) data.featuredPost=unwrap(await posts().eq('featured',true).order('published_at',{ascending:false}).limit(1).maybeSingle()) as unknown as Post|undefined
          }
          if (kind==='post') {
            data.post=unwrap(await client.from('blog_posts').select(postSelect).eq('slug',slug).eq('status','published').maybeSingle()) as unknown as Post|undefined
            if (data.post) {
              data.post.content=(await import('./article')).cleanArticle(data.post.content)
              let related=posts().neq('id',data.post.id)
              if (data.post.blog_categories) related=related.eq('category_id',data.post.blog_categories.id)
              const [articles,items]=await Promise.all([
                related.order('published_at',{ascending:false}).limit(3),
                client.from('blog_related_products').select('products('+productSelect+')').eq('post_id',data.post.id),
              ])
              data.posts=postResult(unwrap(articles))
              data.products=((unwrap(items)||[]) as unknown as {products:Product|null}[]).flatMap(row=>row.products?[row.products]:[])
            }
          }
        })(),
      ])
    }
    if ((kind==='product'&&!data.product)||(kind==='post'&&!data.post)||(kind==='category'&&!data.category)) data.status=404
  } catch {
    data.status=503
    data.error='We couldn’t load this page. Please try again.'
  }
  return data
}
export async function sitemapPaths() {
  if (!publicDb) return []
  const client=publicDb
  async function entries(table:string, prefix:string, filter:string,value:string|boolean) {
    const paths:{url:string;lastmod?:string}[]=[]
    for(let start=0;;start+=500) {
      let query=client.from(table).select('slug,updated_at').eq(filter,value).order('slug')
      if (table==='blog_posts') query=query.lte('published_at',new Date().toISOString())
      const rows=unwrap(await query.range(start,start+499))||[]
      paths.push(...rows.map(row=>({url:prefix+row.slug,lastmod:row.updated_at})))
      if(rows.length<500) return paths
    }
  }
  return [{url:'/'},{url:'/shop'},{url:'/blog'},...(await Promise.all([
    entries('products','/product/','active',true),entries('categories','/category/','active',true),
    entries('blog_posts','/blog/','status','published'),
  ])).flat()]
}

