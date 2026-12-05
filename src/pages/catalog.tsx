import { useState,type FormEvent } from 'react'
import { Link,useLocation,useNavigate,useSearchParams } from 'react-router-dom'
import { ArrowRight,Check,MessageCircle,Minus,Plus,Search,SlidersHorizontal,Truck } from 'lucide-react'
import { toast } from 'sonner'
import type { PageData } from '../data'
import { dateLabel,media,price,requireDb,unwrap } from '../lib'
import { useStore } from '../state'
import { Breadcrumb,Empty,Heading,Pagination,ProductCard,ProductImage,whatsapp } from '../ui'

function Catalog({data}:{data:PageData}) {
  const [params]=useSearchParams()
  const navigate=useNavigate()
  const {pathname}=useLocation()
  const [expanded,setExpanded]=useState(false)
  const category=data.category
  function apply(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values=new URLSearchParams()
    for(const [key,value] of new FormData(event.currentTarget)) if(String(value).trim()) values.set(key,String(value).trim())
    void navigate(pathname+(values.size?'?'+values:''))
  }
  return <div className="shell page">
    <Breadcrumb items={category?[['Shop','/shop'],[category.name]]:[['Shop']]}/>
    <Heading label="THE GARDEN SHOP" title={category?.name||'Shop the essentials'} description={category?.description||'Lawn care, plant nutrition, and everyday tools for your garden.'}/>
    <div className="catalog-layout">
      <button className="button secondary filter-toggle" type="button" onClick={()=>setExpanded(!expanded)} aria-expanded={expanded}><SlidersHorizontal size={18}/> Filters</button>
      <aside className={'filters '+(expanded?'expanded':'')}>
        <form key={pathname+'?'+params.toString()} method="get" action={pathname} onSubmit={apply}>
          <h2><SlidersHorizontal size={18}/> Filters</h2>
          <label>Search<div className="input-icon"><Search size={17}/><input name="q" placeholder="Find a product…" defaultValue={params.get('q')||''}/></div></label>
          {!category&&<label>Category<select name="category" defaultValue={params.get('category')||''}><option value="">All categories</option>{data.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
          <label>Brand<select name="brand" defaultValue={params.get('brand')||''}><option value="">All brands</option>{data.brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <fieldset><legend>Price (PKR)</legend><div className="form-grid"><label>From<input name="min" type="number" min="0" defaultValue={params.get('min')||''}/></label><label>To<input name="max" type="number" min="0" defaultValue={params.get('max')||''}/></label></div></fieldset>
          <label>Availability<select name="stock" defaultValue={params.get('stock')||''}><option value="">Any availability</option><option value="in">In stock</option><option value="out">Out of stock</option></select></label>
          <label>Sort by<select name="sort" defaultValue={params.get('sort')||''}><option value="">Newest</option><option value="popular">Most popular</option><option value="price-asc">Price low to high</option><option value="price-desc">Price high to low</option></select></label>
          <button className="button">Apply filters <ArrowRight size={16}/></button>
          {params.size>0&&<Link className="text-link" to={pathname}>Clear filters</Link>}
        </form>
      </aside>
      <section aria-label="Product results">
        <div className="results-count">{data.count} {data.count===1?'product':'products'}</div>
        {data.products.length?<div className="product-grid catalog-grid">{data.products.map(p=><ProductCard product={p} key={p.id}/>)}</div>:<Empty title="No products found"><p>Try a different search or adjust your filters.</p><Link className="button secondary" to={pathname}>See all products</Link></Empty>}
        <Pagination data={data}/>
      </section>
    </div>
  </div>
}
function ProductView({data}:{data:PageData}) {
  const p=data.product!
  const {add,session,cartReady}=useStore()
  const [photo,setPhoto]=useState(0)
  const [quantity,setQuantity]=useState(1)
  const navigate=useNavigate()
  const inquiry=whatsapp(data.settings,'Hello, I have a question about '+p.name+'.')
  const [busy,setBusy]=useState(false)
  async function submitReview(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form=event.currentTarget
    const body=new FormData(form)
    setBusy(true)
    try {
      unwrap(await requireDb().from('reviews').insert({product_id:p.id,display_name:body.get('name'),rating:Number(body.get('rating')),body:body.get('review')}))
      form.reset();toast.success('Review submitted for moderation.')
    } catch {toast.error('Reviews are available for delivered purchases, with one review per product.')}
    finally {setBusy(false)}
  }
  return <div className="shell page">
    <Breadcrumb items={p.categories?[['Shop','/shop'],[p.categories.name,'/category/'+p.categories.slug],[p.name]]:[['Shop','/shop'],[p.name]]}/>
    <div className="product-detail">
      <div><ProductImage product={p} index={photo} eager className="detail-image"/>
        {p.product_images.length>1&&<div className="thumbs">{[...p.product_images].sort((a,b)=>a.position-b.position).map((image,i)=><button type="button" key={image.path} aria-label={'View product image '+(i+1)} aria-pressed={i===photo} onClick={()=>setPhoto(i)}><img src={media('product-images',image.path)} alt="" loading="lazy"/></button>)}</div>}
      </div>
      <div className="detail-copy">
        <span className="eyebrow">{p.brands?.name||p.categories?.name}</span><h1>{p.name}</h1><p>{p.description}</p>
        {!p.preview&&<p className="detail-price">{price(p.sale_price??p.price)} {p.sale_price&&<del>{price(p.price)}</del>}</p>}
        <span className="availability">{p.preview?'Coming soon':p.stock>0?<><Check size={15}/> In stock</>:'Out of stock'}</span>
        {p.stock>0&&<div className="detail-actions"><div className="quantity"><button type="button" aria-label="Decrease quantity" disabled={quantity<=1} onClick={()=>setQuantity(quantity-1)}><Minus size={16}/></button><span>{quantity}</span><button type="button" aria-label="Increase quantity" disabled={quantity>=Math.min(99,p.stock)} onClick={()=>setQuantity(quantity+1)}><Plus size={16}/></button></div><button className="button" type="button" disabled={!cartReady} onClick={()=>add(p,quantity)}>Add to cart</button><button className="button secondary" type="button" disabled={!cartReady} onClick={()=>{if(add(p,quantity))void navigate('/checkout')}}>Buy now <ArrowRight size={16}/></button></div>}
        <div className="detail-shipping"><Truck size={20}/><span>Cash on delivery across Pakistan. Shipping is confirmed at checkout.</span></div>
        {inquiry&&<a className="text-link" href={inquiry} target="_blank" rel="noreferrer"><MessageCircle size={18}/> Ask about this product</a>}
      </div>
    </div>
    <div className="product-information"><section><h2>Specifications</h2>{Object.entries(p.specifications).length?<dl>{Object.entries(p.specifications).map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>:<p>Specifications are currently unavailable.</p>}</section>
      <section><h2>Benefits</h2>{p.benefits.length?<ul>{p.benefits.map(benefit=><li key={benefit}><Check size={17}/>{benefit}</li>)}</ul>:<p>See the product description for details.</p>}<h2>Application</h2><p className="preline">{p.instructions||'Refer to the original packaging for application instructions.'}</p></section></div>
    <section className="home-section reviews"><h2>Customer reviews</h2>
      {data.reviews.length?data.reviews.map(r=><article key={r.id}><span className="rating" aria-label={r.rating+' out of 5 stars'}>{'★'.repeat(r.rating)}</span><h3>{r.display_name}</h3><small>{dateLabel(r.created_at)}</small><p>{r.body}</p></article>):<p>No approved reviews yet.</p>}
      {session&&!p.preview&&<details><summary>Write a review</summary><form className="stack" onSubmit={submitReview}><label>Display name<input required maxLength={80} name="name"/></label><label>Rating<select name="rating">{[5,4,3,2,1].map(r=><option key={r}>{r}</option>)}</select></label><label>Your review<textarea required maxLength={2000} name="review"/></label><button className="button" disabled={busy}>Submit review</button></form></details>}
    </section>
    {data.products.length>0&&<section className="home-section"><div className="section-title"><h2>Related products</h2></div><div className="product-grid">{data.products.map(item=><ProductCard product={item} key={item.id}/>)}</div></section>}
  </div>
}
export default function CatalogPage({data}:{data:PageData}) {
  return data.kind==='product'?<ProductView key={data.product?.id} data={data}/>:<Catalog data={data}/>
}

