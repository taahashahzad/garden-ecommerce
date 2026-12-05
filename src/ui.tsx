import { useEffect,useState,useSyncExternalStore,type FormEvent,type ReactNode } from 'react'
import { Link,useLocation,useNavigate } from 'react-router-dom'
import { ArrowDownRight,ArrowLeft,ArrowRight,Instagram,Facebook,Leaf,Mail,Menu,MessageCircle,Search,ShoppingBag,Sprout,Truck,UserRound,Volume2,VolumeX,X } from 'lucide-react'
import { toast } from 'sonner'
import { type PageData,type Product,type Post,type Settings,pageSize } from './data'
import { configured,dateLabel,media,price,requireDb,safeLink,unwrap } from './lib'
import { useStore } from './state'
import { glassSoundEnabled,setGlassSound,subscribeToGlassSound } from './glassSound'

export const imagePaths={hero:'/images/garden.webp',lawn:'/images/lawn.webp',soil:'/images/soil.webp',seeds:'/images/seeds.webp',tools:'/images/tools.webp'}
export function BrandMark({settings}:{settings:Settings}) {
  const logo=media('store-assets',settings.logo_path)
  return <Link className="brand" to="/" aria-label={settings.name+' home'}>
    {logo?<img src={logo} alt="" width="38" height="38"/>:<span className="brand-icon"><Sprout size={24} strokeWidth={1.65}/></span>}
    <span>{settings.name}<small>GARDEN SUPPLY CO.</small></span>
  </Link>
}
export function Header({settings}:{settings:Settings}) {
  const {lines,session}=useStore()
  const {pathname}=useLocation()
  const navigate=useNavigate()
  const [menu,setMenu]=useState(false)
  const [search,setSearch]=useState(false)
  const [query,setQuery]=useState('')
  const count=lines.reduce((sum,line)=>sum+line.quantity,0)
  useEffect(()=>{setMenu(false);setSearch(false)},[pathname])
  const links=[['Home','/'],['Shop','/shop'],['Garden Journal','/blog']]
  function submit(event:FormEvent) {
    event.preventDefault();setSearch(false);void navigate('/shop?'+new URLSearchParams({q:query.trim()}))
  }
  return <>
    <div className="announcement"><Truck size={14}/>{settings.announcement}</div>
    <header className="masthead">
      <div className="shell nav">
        <button type="button" className="icon-button mobile-menu" aria-label={menu?'Close navigation':'Open navigation'} aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
        <BrandMark settings={settings}/>
        <nav aria-label="Main navigation" className={menu?'main-nav is-open':'main-nav'}>
          {links.map(([label,to])=><Link key={to} to={to} aria-current={to==='/'?pathname==='/'?'page':undefined:pathname.startsWith(to)||to==='/shop'&&/^\/(category|product)\//.test(pathname)?'page':undefined}>{label}</Link>)}
        </nav>
        <div className="nav-actions">
          <button type="button" className="icon-button" aria-label={search?'Close search':'Search'} aria-expanded={search} onClick={()=>setSearch(!search)}>{search?<X size={20}/>:<Search size={20}/>}</button>
          <Link className="icon-button account-icon" to="/account" aria-label={session?'Your account':'Sign in'}><UserRound size={20}/></Link>
          <Link className="icon-button bag-icon" to="/cart" aria-label={'Cart, '+count+' items'}><ShoppingBag size={20}/><span>{count}</span></Link>
        </div>
      </div>
      {search&&<form className="shell header-search" onSubmit={submit}><label className="sr-only" htmlFor="header-query">Search products</label><input id="header-query" autoFocus value={query} onChange={event=>setQuery(event.target.value)} placeholder="Find a product…"/><button className="button">Search <ArrowRight size={16}/></button></form>}
    </header>
  </>
}
export function Newsletter() {
  const [email,setEmail]=useState('')
  const [busy,setBusy]=useState(false)
  async function subscribe(e:FormEvent) {
    e.preventDefault();setBusy(true)
    try {unwrap(await requireDb().rpc('subscribe_newsletter',{p_email:email}));setEmail('');toast.success('You’re on the list.')}
    catch(error){toast.error(String((error as Error).message))}
    finally{setBusy(false)}
  }
  return <section className="newsletter"><div className="shell newsletter-inner">
    <div><span className="eyebrow"><Mail size={15}/> THE GARDEN LETTER</span><h2>A little greener in your inbox.</h2><p>Growing tips, new arrivals, and seasonal notes from the garden.</p></div>
    <form onSubmit={subscribe}><label className="sr-only" htmlFor="newsletter-email">Email address</label><input id="newsletter-email" type="email" required value={email} placeholder="Your email address" onChange={e=>setEmail(e.target.value)}/><button className="button" disabled={busy}>{busy?'Joining…':'Join the list'} <ArrowRight size={16}/></button></form>
  </div></section>
}
export function whatsapp(settings:Settings,message='Hello, I have a question about your store.') {
  const cleaned=settings.whatsapp.replace(/\D/g,'')
  const digits=cleaned.startsWith('0')&&cleaned.length===11?'92'+cleaned.slice(1):cleaned
  return /^\d{10,15}$/.test(digits)?'https://wa.me/'+digits+'?text='+encodeURIComponent(message):undefined
}
export function Footer({data}:{data:PageData}) {
  const {settings,categories}=data
  const support=whatsapp(settings)
  const soundEnabled=useSyncExternalStore(subscribeToGlassSound,glassSoundEnabled,()=>true)
  const SoundIcon=soundEnabled?Volume2:VolumeX
  return <footer className="footer"><div className="shell">
    <div className="footer-columns">
      <div><BrandMark settings={settings}/><p>{settings.description}</p><div className="socials">{safeLink(settings.instagram)&&<a href={settings.instagram} aria-label="Instagram"><Instagram size={18}/></a>}{safeLink(settings.facebook)&&<a href={settings.facebook} aria-label="Facebook"><Facebook size={18}/></a>}</div></div>
      <div><strong>Explore</strong><Link to="/shop">Shop all</Link>{categories.slice(0,4).map(c=><Link key={c.id} to={'/category/'+c.slug}>{c.name}</Link>)}</div>
      <div><strong>Visit</strong><Link to="/blog">Garden Journal</Link><Link to="/account">My account</Link><Link to="/cart">Shopping cart</Link>
        <button className="transition-sound" type="button" aria-pressed={soundEnabled} onClick={()=>setGlassSound(!soundEnabled)}>
          <SoundIcon size={16} aria-hidden="true"/> Transition sound <span aria-hidden="true">{soundEnabled?'On':'Off'}</span>
        </button>
      </div>
      <div><strong>Get in touch</strong>{settings.email&&<a href={'mailto:'+settings.email}>{settings.email}</a>}{settings.phone&&<a href={'tel:'+settings.phone}>{settings.phone}</a>}{support&&<a href={support}>WhatsApp support</a>}<span>{settings.address||'Serving growers across Pakistan'}</span></div>
    </div>
    <div className="footer-base"><span>© {new Date().getFullYear()} {settings.name}</span><span>Pakistan · PKR</span></div>
  </div>{support&&<a className="whatsapp" aria-label="Contact us on WhatsApp" href={support} target="_blank" rel="noreferrer"><MessageCircle size={24}/></a>}</footer>
}
export function ProductImage({product,className='',index=0,eager=false}:{product:Product;className?:string;index?:number;eager?:boolean}) {
  const image=[...product.product_images].sort((a,b)=>a.position-b.position)[index]
  const source=media('product-images',image?.path)
  return source?<img className={className} src={source} alt={image?.alt||product.name} loading={eager?'eager':'lazy'} decoding="async"/>:
    <div className={'product-placeholder '+className} aria-label="Product photograph pending"><Sprout size={64} strokeWidth={.9}/><span>PRODUCT PHOTO COMING SOON</span></div>
}
export function ProductCard({product:p}:{product:Product}) {
  const {add,cartReady}=useStore()
  const rating=p.rating_summary?.average||0
  return <article className="product-card">
    <Link tabIndex={-1} aria-hidden="true" to={'/product/'+p.slug} className="product-photo"><ProductImage product={p}/>{p.sale_price&&<span className="sale-tag">Save {Math.round((1-p.sale_price/p.price)*100)}%</span>}</Link>
    <div className="product-body"><span className="eyebrow">{p.brands?.name||p.categories?.name||'Garden supplies'}</span>
      <h3><Link to={'/product/'+p.slug}>{p.name}</Link></h3>
      {rating>0&&<p className="rating">★ {rating.toFixed(1)} ({p.rating_summary?.count})</p>}
      <p className="stock">{p.preview?'Coming soon':p.stock>0?'In stock':'Out of stock'}</p>
      <div className="product-end">{p.preview?<span>Availability to be announced</span>:<strong>{price(p.sale_price??p.price)} {p.sale_price&&<del>{price(p.price)}</del>}</strong>}
      {p.stock>0&&<button className="icon-button" type="button" disabled={!cartReady} aria-label={'Add '+p.name+' to cart'} onClick={()=>add(p)}><ShoppingBag size={19}/></button>}</div>
    </div>
  </article>
}
export function PostCard({post:p}:{post:Post}) {
  const src=media('blog-images',p.image_path)
  return <article className="post-card"><Link to={'/blog/'+p.slug} className="post-image" tabIndex={-1} aria-hidden="true">{src?<img src={src} alt={p.image_alt} loading="lazy"/>:<span className="product-placeholder"><Leaf size={42}/></span>}</Link>
    <div className="post-body"><span className="eyebrow">{p.blog_categories?.name||'Garden Journal'} · {dateLabel(p.published_at)}</span>
    <h3><Link to={'/blog/'+p.slug}>{p.title}</Link></h3><p>{p.excerpt}</p><span className="byline">{p.author}</span>
    <Link className="text-link" to={'/blog/'+p.slug}>Read article <ArrowDownRight size={16}/></Link></div>
  </article>
}
export function Breadcrumb({items}:{items:[string,string?][]}) {
  return <nav aria-label="Breadcrumb" className="breadcrumbs"><Link to="/">Home</Link>{items.map(([label,to])=><span key={label}><span aria-hidden="true">/</span>{to?<Link to={to}>{label}</Link>:<span aria-current="page">{label}</span>}</span>)}</nav>
}
export function Heading({label,title,description}:{label?:string;title:string;description?:string}) {
  return <div className="page-heading">{label&&<span className="eyebrow"><Leaf size={15}/>{label}</span>}<h1>{title}</h1>{description&&<p>{description}</p>}</div>
}
export function Empty({title,children}:{title:string;children?:ReactNode}) {
  return <div className="empty"><Sprout size={38} strokeWidth={1.2}/><h2>{title}</h2>{children}</div>
}
export function Pagination({data}:{data:PageData}) {
  const loc=useLocation()
  const max=Math.ceil(data.count/pageSize)
  const url=(page:number)=>{const q=new URLSearchParams(loc.search);if(page===1)q.delete('page');else q.set('page',String(page));return loc.pathname+(q.size?'?'+q:'')}
  if(max<=1&&data.page===1)return null
  return <nav className="pagination" aria-label="Pagination">{data.page>1&&<Link className="button secondary" to={url(Math.min(max||1,data.page-1))}><ArrowLeft size={16}/> Previous</Link>}<span>Page {data.page} of {max||1}</span>{data.page<max&&<Link className="button secondary" to={url(data.page+1)}>Next <ArrowRight size={16}/></Link>}</nav>
}
export function OfflineNotice() {
  return configured?null:<p className="notice">The store is awaiting its Supabase connection.</p>
}

