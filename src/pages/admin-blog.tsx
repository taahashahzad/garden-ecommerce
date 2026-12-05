import { useState,type FormEvent } from 'react'
import { Link,useNavigate } from 'react-router-dom'
import { EditorContent,useEditor,useEditorState } from '@tiptap/react'
import { Node,mergeAttributes } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { TableKit } from '@tiptap/extension-table'
import { toast } from 'sonner'
import { dateLabel,media,requireDb,slugify,unwrap } from '../lib'
import { readingTime } from './blog'
import { localDateInput } from './admin-catalog'
import { AddLink,adminSize,Back,CheckField,cleanup,LineField,MediaField,Pager,safeSearch,Table,TextField,uploadImage,useLoad,Wait,type Row } from './admin-lib'

const Figure=Node.create({
  name:'figure',group:'block',content:'image figcaption?',isolating:true,
  parseHTML:()=>[{tag:'figure'}],renderHTML:({HTMLAttributes})=>['figure',mergeAttributes(HTMLAttributes),0],
})
const Caption=Node.create({
  name:'figcaption',content:'inline*',defining:true,
  parseHTML:()=>[{tag:'figcaption'}],renderHTML:()=>['figcaption',0],
})
function RichEditor({initial,onChange}:{initial:string;onChange:(value:string)=>void}) {
  const [uploading,setUploading]=useState(false)
  const [link,setLink]=useState(false)
  const [linkValue,setLinkValue]=useState('')
  const [linkText,setLinkText]=useState('')
  const [imagePath,setImagePath]=useState<string|null>(null)
  const [imageAlt,setImageAlt]=useState('')
  const [caption,setCaption]=useState('')
  const editor=useEditor({extensions:[StarterKit.configure({heading:{levels:[1,2,3]},link:{openOnClick:false}}),Image,TableKit,Figure,Caption],
    content:initial,immediatelyRender:false,onUpdate:({editor})=>onChange(editor.getHTML()),editorProps:{attributes:{'aria-label':'Article content'}}})
  const active=useEditorState({editor,selector:({editor:e})=>({
    bold:e?.isActive('bold'),italic:e?.isActive('italic'),underline:e?.isActive('underline'),blockquote:e?.isActive('blockquote'),
    bulletList:e?.isActive('bulletList'),orderedList:e?.isActive('orderedList'),table:e?.isActive('table'),
  })})
  if(!editor)return <p role="status">Loading editor…</p>
  const chain=()=>editor.chain().focus()
  function insertLink() {
    const href=linkValue.trim()
    if(!/^(https?:\/\/|\/(?!\/)|mailto:)/i.test(href)) {toast.error('Use a relative store path or a valid web address.');return}
    if(editor?.state.selection.empty) {
      chain().insertContent({type:'text',text:linkText.trim()||href,marks:[{type:'link',attrs:{href}}]}).run()
    } else chain().extendMarkRange('link').setLink({href}).run()
    setLink(false);setLinkValue('');setLinkText('')
  }
  function insertImage() {
    const source=media('blog-images',imagePath)
    if(!source||!imageAlt.trim()) {toast.error('Add image alt text before inserting.');return}
    const content:Row[]=[{type:'image',attrs:{src:source,alt:imageAlt.trim()}}]
    if(caption.trim())content.push({type:'figcaption',content:[{type:'text',text:caption.trim()}]})
    chain().insertContent({type:'figure',content}).run()
    setImagePath(null);setImageAlt('');setCaption('')
  }
  const tools:[string,()=>void,boolean|undefined][]=[
    ['Paragraph',()=>{chain().setParagraph().run()},undefined],
    ...([1,2,3] as const).map(level=>['H'+level,()=>{chain().toggleHeading({level}).run()},editor.isActive('heading',{level})] as [string,()=>void,boolean]),
    ['Bold',()=>{chain().toggleBold().run()},active?.bold],['Italic',()=>{chain().toggleItalic().run()},active?.italic],
    ['Underline',()=>{chain().toggleUnderline().run()},active?.underline],['Bullet list',()=>{chain().toggleBulletList().run()},active?.bulletList],
    ['Numbered list',()=>{chain().toggleOrderedList().run()},active?.orderedList],['Quote',()=>{chain().toggleBlockquote().run()},active?.blockquote],
    ['Link',()=>setLink(!link),link],['Remove link',()=>{chain().unsetLink().run()},undefined],
    ['Table',()=>{chain().insertTable({rows:3,cols:3,withHeaderRow:true}).run()},undefined],
  ]
  if(active?.table)tools.push(['Add row',()=>{chain().addRowAfter().run()},undefined],['Add column',()=>{chain().addColumnAfter().run()},undefined],['Delete table',()=>{chain().deleteTable().run()},undefined])
  return <div className="editor">
    <div className="editor-toolbar" role="group" aria-label="Text formatting">{tools.map(([label,run,pressed])=><button key={label} type="button" onClick={run} aria-pressed={pressed}>{label}</button>)}</div>
    {link&&<div className="panel stack"><label>Link address<input value={linkValue} onChange={e=>setLinkValue(e.target.value)} placeholder="/product/product-slug"/></label><label>Link text for a new link<input value={linkText} onChange={e=>setLinkText(e.target.value)}/></label><button className="button secondary" type="button" onClick={insertLink}>Insert link</button></div>}
    <EditorContent editor={editor}/>
    <div className="editor-toolbar"><label>Upload inline image<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploading||Boolean(imagePath)} onChange={async(e)=>{
      const file=e.currentTarget.files?.[0]
      e.currentTarget.value=''
      if(!file)return
      setUploading(true)
      try {setImagePath(await uploadImage('blog-images',file))}
      catch(error){toast.error((error as Error).message)}finally{setUploading(false)}
    }}/></label></div>
    {imagePath&&<div className="panel stack"><img className="asset-preview" src={media('blog-images',imagePath)} alt="Inline image preview"/><label>Image alt text<input value={imageAlt} onChange={e=>setImageAlt(e.target.value)}/></label><label>Caption<input value={caption} onChange={e=>setCaption(e.target.value)}/></label><button className="button secondary" type="button" onClick={insertImage}>Insert image</button></div>}
  </div>
}
function BlogList() {
  const [filter,setFilter]=useState('')
  const [search,setSearch]=useState('')
  const [page,setPage]=useState(1)
  const {data,error}=useLoad(async()=>{
    let query=requireDb().from('blog_posts').select('id,title,status,published_at,updated_at,slug',{count:'exact'}).order('updated_at',{ascending:false})
    if(filter)query=query.eq('status',filter)
    if(search)query=query.ilike('title','%'+safeSearch(search)+'%')
    const result=await query.range((page-1)*adminSize,page*adminSize-1)
    return {rows:unwrap(result) as Row[],count:result.count||0}
  },[filter,search,page])
  return <section className="admin-section"><div className="admin-actions"><AddLink to="/admin/blogs/new" label="Write article"/>
    <form onSubmit={e=>{e.preventDefault();setPage(1);setSearch(String(new FormData(e.currentTarget).get('search')||''))}}><label><span className="sr-only">Search articles</span><input name="search" placeholder="Search articles…"/></label></form>
    <label><span className="sr-only">Publication status</span><select value={filter} onChange={e=>{setFilter(e.target.value);setPage(1)}}><option value="">All statuses</option><option value="draft">Drafts</option><option value="published">Published or scheduled</option></select></label></div>
    {data?<><Table rows={data.rows} columns={[{label:'Title',value:r=><Link to={'/admin/blogs/'+r.id}>{r.title}</Link>},{label:'Status',value:r=>r.status==='published'&&new Date(r.published_at).getTime()>Date.now()?'Scheduled':r.status},{label:'Updated',value:r=>dateLabel(r.updated_at)}]}/><Pager page={page} count={data.count} change={setPage}/></>:<Wait error={error}/>}
  </section>
}
function BlogEditor({row,categories,products}:{row:Row;categories:Row[];products:Row[]}) {
  const [title,setTitle]=useState<string>(row.title||'')
  const [slug,setSlug]=useState<string>(row.slug||'')
  const [manual,setManual]=useState(Boolean(row.id))
  const [image,setImage]=useState<string|null>(row.image_path??null)
  const [removed,setRemoved]=useState<string[]>([])
  const [excerpt,setExcerpt]=useState<string>(row.excerpt||'')
  const [alt,setAlt]=useState<string>(row.image_alt||'')
  const [content,setContent]=useState<string>(row.content||'')
  const [seo,setSeo]=useState<string>(row.seo_title||'')
  const [description,setDescription]=useState<string>(row.meta_description||'')
  const [related,setRelated]=useState<string[]>((row.blog_related_products||[]).map((item:Row)=>item.product_id))
  const [preview,setPreview]=useState<string|null>(null)
  const [busy,setBusy]=useState(false)
  const navigate=useNavigate()
  const words=(content.replace(/<[^>]+>/g,' ').match(/\S+/g)||[]).length
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    const submitter=(event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null
    const status=submitter?.value==='published'?'published':'draft'
    if(status==='published'&&(!words||(image&&!alt.trim()))){toast.error('Add article content and alt text for the featured image.');return}
    const rawDate=String(form.get('published_at')||'')
    const canonical=String(form.get('canonical_url')||'').trim()
    if(canonical&&!/^https?:\/\//i.test(canonical)){toast.error('Use an HTTPS or HTTP canonical URL.');return}
    setBusy(true)
    try {
      const {cleanArticle}=await import('../article')
      const values={title:title.trim(),slug,excerpt:excerpt.trim(),image_path:image,image_alt:alt.trim(),category_id:form.get('category_id')||null,
        author:String(form.get('author')).trim(),content:cleanArticle(content),seo_title:seo,meta_description:description,
        focus_keyword:form.get('focus_keyword'),keywords:String(form.get('keywords')).split(',').map(v=>v.trim()).filter(Boolean),
        canonical_url:canonical||null,status,published_at:rawDate?new Date(rawDate).toISOString():status==='published'?new Date().toISOString():null,
        featured:form.get('featured')==='on'}
      unwrap(await requireDb().rpc('admin_save_post',{p_id:row.id||null,p_values:values,p_related:related}))
      await cleanup('blog-images',removed.filter(item=>item!==image))
      toast.success(status==='draft'?'Draft saved.':new Date(values.published_at!).getTime()>Date.now()?'Publication scheduled.':'Article published.')
      void navigate('/admin/blogs')
    } catch(error) {toast.error((error as Error).message)} finally {setBusy(false)}
  }
  async function togglePreview() {
    if(preview!==null){setPreview(null);return}
    try {setPreview((await import('../article')).cleanArticle(content))}
    catch {toast.error('The article preview could not be loaded.')}
  }
  async function remove() {
    if(!window.confirm('Delete this article?'))return
    setBusy(true)
    try{unwrap(await requireDb().from('blog_posts').delete().eq('id',row.id));await cleanup('blog-images',[row.image_path,image,...removed].filter(Boolean));toast.success('Article deleted.');void navigate('/admin/blogs')}
    catch(error){toast.error((error as Error).message)}finally{setBusy(false)}
  }
  return <section className="admin-section"><Back to="/admin/blogs"/><form className="panel stack admin-form" onSubmit={save}>
    <h2>{row.id?'Edit article':'New article'}</h2>
    <div className="form-grid"><label>Title<input required value={title} maxLength={160} onChange={e=>{setTitle(e.target.value);if(!manual)setSlug(slugify(e.target.value))}}/></label>
    <label>Slug<input required value={slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" onChange={e=>{setManual(true);setSlug(e.target.value)}}/></label></div>
    <label>Short description<textarea rows={2} maxLength={300} value={excerpt} onChange={e=>setExcerpt(e.target.value)}/></label>
    <div className="form-grid"><LineField label="Author" name="author" value={row.author} required/><label>Category<select name="category_id" defaultValue={row.category_id||''}><option value="">Unassigned</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
    <MediaField bucket="blog-images" label="Featured image" value={image} onChange={setImage} onDelete={path=>setRemoved(files=>[...files,path])}/>
    <label>Featured image alt text<input value={alt} onChange={e=>setAlt(e.target.value)} maxLength={180}/></label>
    <RichEditor initial={content} onChange={setContent}/>
    <p>{words} words · {readingTime(content)} min read</p>
    <label>Related products<select multiple value={related} onChange={e=>setRelated(Array.from(e.target.selectedOptions,option=>option.value))}>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <h3>Search and social</h3><label>SEO title<input value={seo} onChange={e=>setSeo(e.target.value)} maxLength={180}/><small>{seo.length} characters · aim for 50–60</small></label>
    <label>Meta description<textarea rows={2} value={description} maxLength={320} onChange={e=>setDescription(e.target.value)}/><small>{description.length} characters · aim for 140–160</small></label>
    <div className="form-grid"><LineField label="Focus keyword" name="focus_keyword" value={row.focus_keyword}/><LineField label="Additional keywords (comma-separated)" name="keywords" value={row.keywords?.join(', ')} maxLength={500}/></div>
    <TextField label="Canonical URL" name="canonical_url" value={row.canonical_url} rows={1}/>
    <LineField name="published_at" label="Publication date (local time)" type="datetime-local" value={localDateInput(row.published_at)}/>
    <CheckField label="Feature in the journal" name="featured" checked={row.featured??false}/>
    <div className="action-row"><button type="submit" className="button secondary" value="draft" disabled={busy}>{row.status==='published'?'Unpublish to draft':'Save draft'}</button>
      <button type="submit" className="button" value="published" disabled={busy}>Publish / schedule</button><button type="button" className="button secondary" onClick={()=>void togglePreview()}>{preview!==null?'Close preview':'Preview'}</button>
      {row.id&&<button type="button" className="text-link danger" onClick={()=>void remove()} disabled={busy}>Delete article</button>}</div>
  </form>
  {preview!==null&&<article className="article admin-preview"><h1>{title||'Untitled article'}</h1><p>{excerpt}</p>{image&&<img className="article-image" src={media('blog-images',image)} alt={alt}/>}<div className="article-content" dangerouslySetInnerHTML={{__html:preview}}/></article>}
  </section>
}
function EditBlog({id}:{id:string}) {
  const {data,error}=useLoad(async()=>{
    const client=requireDb()
    const [row,categories,products]=await Promise.all([
      id==='new'?Promise.resolve({}):client.from('blog_posts').select('*,blog_related_products(product_id)').eq('id',id).single().then(unwrap),
      client.from('blog_categories').select('id,name').order('name').then(unwrap),
      client.from('products').select('id,name').order('name').then(unwrap),
    ])
    return {row:row as Row,categories:categories as Row[],products:products as Row[]}
  },[id])
  return data?<BlogEditor {...data}/>:<Wait error={error}/>
}
export default function AdminBlog({id}:{id?:string}) {return id?<EditBlog key={id} id={id}/>:<BlogList/>}

