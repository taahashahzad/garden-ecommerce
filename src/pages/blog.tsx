import { Link,useNavigate,useSearchParams } from 'react-router-dom'
import { ArrowRight,Link2,Search } from 'lucide-react'
import { toast } from 'sonner'
import type { PageData } from '../data'
import { dateLabel,media } from '../lib'
import { Breadcrumb,Empty,Heading,Pagination,PostCard,ProductCard } from '../ui'

export const readingTime=(html:string)=>Math.max(1,Math.ceil((html.replace(/<[^>]+>/g,' ').match(/\S+/g)||[]).length/220))
function Journal({data}:{data:PageData}) {
  const [params]=useSearchParams()
  const navigate=useNavigate()
  const featured=data.featuredPost
  const source=media('blog-images',featured?.image_path)
  return <div className="shell page"><Breadcrumb items={[['Garden Journal']]}/>
    <Heading label="GROW WITH CONFIDENCE" title="The Garden Journal" description="Practical notes on lawns, kitchen gardens, and caring for the things you grow."/>
    {featured&&<article className="journal-feature">{source&&<img src={source} alt={featured.image_alt}/>}<div><p className="eyebrow">FEATURED GUIDE</p><h2>{featured.title}</h2><p>{featured.excerpt}</p><p className="byline">{featured.author} · {dateLabel(featured.published_at)}</p><Link className="button" to={'/blog/'+featured.slug}>Read article <ArrowRight size={17}/></Link></div></article>}
    <form className="journal-search" method="get" action="/blog" key={params.toString()} onSubmit={event=>{
      event.preventDefault()
      const values=new URLSearchParams()
      for(const [key,value] of new FormData(event.currentTarget)) if(value) values.set(key,String(value))
      void navigate('/blog'+(values.size?'?'+values:''))
    }}><label className="input-icon"><Search size={18}/><span className="sr-only">Search articles</span><input name="q" placeholder="Search the journal…" defaultValue={params.get('q')||''}/></label>
      <label><span className="sr-only">Article category</span><select name="category" defaultValue={params.get('category')||''}><option value="">All topics</option>{data.blogCategories.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}</select></label><button className="button">Search</button>{params.size>0&&<Link className="text-link" to="/blog">Clear</Link>}
    </form>
    {data.posts.length?<div className="post-grid">{data.posts.filter(p=>p.id!==featured?.id).map(p=><PostCard key={p.id} post={p}/>)}</div>:<Empty title="No articles found"><Link to="/blog" className="button secondary">See all articles</Link></Empty>}
    <Pagination data={data}/>
  </div>
}
function Article({data}:{data:PageData}) {
  const p=data.post!
  const source=media('blog-images',p.image_path)
  async function share() {
    try {
      if(navigator.share) await navigator.share({title:p.title,url:location.href})
      else {await navigator.clipboard.writeText(location.href);toast.success('Article link copied')}
    } catch(error) {if((error as Error).name!=='AbortError')toast.error('Sharing is unavailable on this device.')}
  }
  return <div className="shell page"><Breadcrumb items={[['Garden Journal','/blog'],[p.title]]}/>
    <article className="article"><header><Heading label={p.blog_categories?.name||'GARDEN JOURNAL'} title={p.title} description={p.excerpt}/>
    <div className="article-meta"><span>{p.author} · {dateLabel(p.published_at)} · {readingTime(p.content)} min read</span><button className="text-link" type="button" onClick={()=>void share()}><Link2 size={17}/> Share</button></div>
    {dateLabel(p.updated_at)!==dateLabel(p.published_at)&&<p className="byline">Updated {dateLabel(p.updated_at)}</p>}</header>
    {source&&<img className="article-image" src={source} alt={p.image_alt}/>}
    <div className="article-content" dangerouslySetInnerHTML={{__html:p.content}}/></article>
    {data.products.length>0&&<section className="home-section"><h2>Shop the article</h2><div className="product-grid">{data.products.map(item=><ProductCard key={item.id} product={item}/>)}</div></section>}
    {data.posts.length>0&&<section className="home-section"><h2>Keep reading</h2><div className="post-grid">{data.posts.map(item=><PostCard key={item.id} post={item}/>)}</div></section>}
  </div>
}
export default function Blog({data}:{data:PageData}) {return data.kind==='post'?<Article data={data}/>:<Journal data={data}/>}

