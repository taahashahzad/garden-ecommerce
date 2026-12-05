import { Link } from 'react-router-dom'
import { ArrowDownRight,ArrowRight,BookOpen,Leaf,MapPin,PackageCheck,ShieldCheck,Sprout,Truck } from 'lucide-react'
import { type PageData,type Product } from '../data'
import { media } from '../lib'
import { imagePaths,Newsletter,PostCard,ProductCard } from '../ui'

const perks=[
  [Truck,'Delivery across Pakistan','From our garden to yours'],
  [ShieldCheck,'Cash on delivery','Pay when your order arrives'],
  [Sprout,'Quality essentials','Selected for everyday growing'],
  [BookOpen,'Practical growing advice','From the Garden Journal'],
] as const
export default function Home({data}:{data:PageData}) {
  const categoryOrder=['lawn-care','fertilizers','seeds','gardening-tools','plant-care','kitchen-gardening','organic-fertilizers']
  const categories=[...data.categories].sort((a,b)=>(categoryOrder.indexOf(a.slug)+7)%7-(categoryOrder.indexOf(b.slug)+7)%7)
  const sections:[string,string,Product[]][]=[
    ['FROM THE SHOP','Featured products',data.products],
    ['GROWER FAVOURITES','Best sellers',data.best],
    ['FRESH IN STORE','New arrivals',data.recent],
  ]
  return <>
    <section className="hero shell" aria-labelledby="home-title">
      <div className="hero-copy">
        <span className="eyebrow hero-kicker"><Leaf size={15}/> ROOTED IN PAKISTAN</span>
        <h1 id="home-title">Make room<br className="hero-break"/> to <em>grow.</em></h1>
        <p>Quality fertilizers, lawn care, and everyday gardening essentials for a greener patch of your own.</p>
        <div className="hero-actions"><Link className="button" to="/shop">Shop now <ArrowRight size={18}/></Link><a className="text-link" href="#featured">Explore products <ArrowDownRight size={17}/></a></div>
      </div>
      <figure className="hero-image">
        <img src={imagePaths.hero} srcSet="/images/garden-small.webp 768w, /images/garden.webp 1536w" sizes="(max-width: 760px) 94vw, 58vw" alt="Sunlight across a green lawn, lush planting beds and a stone garden path" fetchPriority="high" width="1536" height="1024"/>
        <figcaption><MapPin size={13}/> A GREENER PATCH STARTS HERE</figcaption>
      </figure>
    </section>
    <section className="perks"><div className="shell perks-row">
      {perks.map(([Icon,title,body])=><div key={title}><Icon size={25} strokeWidth={1.5}/><span><strong>{title}</strong><small>{body}</small></span></div>)}
    </div></section>
    {categories.length>0&&<section className="shell home-section categories" id="categories">
      <div className="section-title"><div><p className="eyebrow">FIND YOUR GROWING ESSENTIALS</p><h2>Shop by category</h2></div><Link className="text-link" to="/shop">View all categories <ArrowRight size={17}/></Link></div>
      <div className="category-grid">{categories.slice(0,4).map(c=><Link to={'/category/'+c.slug} className="category-card" key={c.id}>
        <div className="category-photo"><img src={media('category-images',c.image_path)||imagePaths.hero} alt="" width="640" height="610" loading="lazy"/></div>
        <span>{c.name}<ArrowDownRight size={19}/></span>
      </Link>)}</div>
    </section>}
    {sections.map(([label,title,items],i)=>items.length>0&&<section className="shell home-section product-section" key={title} id={i===0?'featured':undefined}>
      <div className="section-title"><div><p className="eyebrow">{label}</p><h2>{title}</h2></div><Link className="text-link" to="/shop">Shop all <ArrowRight size={17}/></Link></div>
      <div className="product-grid">{items.map(p=><ProductCard key={p.id} product={p}/>)}</div>
    </section>)}
    {data.products.length===0&&<section className="shell home-section" id="featured"><div className="section-title"><div><p className="eyebrow">FROM THE SHOP</p><h2>Featured products</h2></div><Link className="text-link" to="/shop">Browse the shop <ArrowRight size={17}/></Link></div><p>Featured products will appear here as they become available.</p></section>}
    <section className="shell home-section"><div className="manifesto">
      <img src={imagePaths.seeds} width="640" height="610" loading="lazy" alt="Young vegetable plants growing in terracotta pots"/>
      <div><p className="eyebrow"><Sprout size={18}/> OUR APPROACH</p><h2>{data.settings.homepage_banner}</h2><p>{data.settings.description}</p><Link className="button light" to="/shop">Find your essentials <ArrowRight size={17}/></Link></div>
    </div></section>
    {data.posts.length>0&&<section className="shell home-section"><div className="section-title"><div><p className="eyebrow">GROW WITH CONFIDENCE</p><h2>From the Garden Journal</h2></div><Link className="text-link" to="/blog">Visit the journal <ArrowRight size={17}/></Link></div><div className="post-grid">{data.posts.map(p=><PostCard key={p.id} post={p}/>)}</div></section>}
    <section className="shell home-section why"><PackageCheck size={33} strokeWidth={1.3}/><div><h2>From seed to doorstep.</h2><p>Find the right supplies, learn as you grow, and pay when your order arrives.</p></div><Link className="text-link" to="/shop">Start growing <ArrowRight size={17}/></Link></section>
    {data.testimonials?.length ? <section className="shell home-section">
      <div className="section-title"><div><p className="eyebrow">CUSTOMER REVIEWS</p><h2>From our growers</h2></div></div>
      <div className="post-grid">{data.testimonials.map(review=><figure className="panel stack" key={review.id}>
        <span className="rating" aria-label={review.rating+' out of 5 stars'}>{'★'.repeat(review.rating)}</span>
        <blockquote>{review.body}</blockquote><figcaption className="byline">{review.display_name}</figcaption>
      </figure>)}</div>
    </section> : null}
    <Newsletter/>
  </>
}

