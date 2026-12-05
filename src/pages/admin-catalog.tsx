import { useState,type FormEvent } from 'react'
import { Link,useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { media,price,requireDb,slugify,unwrap } from '../lib'
import { AddLink,adminSize,Back,CheckField,cleanup,ImageAdd,LineField,MediaField,Pager,safeSearch,Table,TextField,uploadImage,useLoad,Wait,type Row } from './admin-lib'

const info:Record<string,{table:string;name:string;bucket?:string;path?:string}>={
  products:{table:'products',name:'product'}, categories:{table:'categories',name:'category',bucket:'category-images',path:'image_path'},
  brands:{table:'brands',name:'brand',bucket:'store-assets',path:'logo_path'},
  'blog-categories':{table:'blog_categories',name:'blog category'},
  coupons:{table:'coupons',name:'coupon'},
}
function CatalogList({section}:{section:string}) {
  const meta=info[section]
  const [page,setPage]=useState(1)
  const [search,setSearch]=useState('')
  const {data,error}=useLoad(async()=>{
    let query=requireDb().from(meta.table).select('*',{count:'exact'}).order('created_at',{ascending:false}).order('id')
    if(search)query=query.ilike(section==='coupons'?'code':'name','%'+safeSearch(search)+'%')
    const result=await query.range((page-1)*adminSize,page*adminSize-1)
    return {rows:unwrap(result) as Row[],count:result.count||0}
  },[search,page,section])
  const columns=[{label:section==='coupons'?'Code':'Name',value:(r:Row)=><Link to={'/admin/'+section+'/'+r.id}>{r.name||r.code}</Link>}]
  const other=section==='products'?[{label:'Price',value:(r:Row)=>price(r.sale_price??r.price)},{label:'Stock',value:(r:Row)=>r.stock},
    {label:'Status',value:(r:Row)=>r.active?'Published':'Unpublished'}]:section==='coupons'?[{label:'Amount',value:(r:Row)=>r.kind==='percent'?r.amount+'%':price(r.amount)},
    {label:'Status',value:(r:Row)=>r.active?'Active':'Inactive'}]:[{label:'Slug',value:(r:Row)=>r.slug}]
  return <section className="admin-section"><div className="admin-actions"><AddLink to={'/admin/'+section+'/new'} label={'Add '+meta.name}/>
    <form onSubmit={e=>{e.preventDefault();setPage(1);setSearch(String(new FormData(e.currentTarget).get('q')||''))}}><label><span className="sr-only">Search {section}</span><input name="q" placeholder={'Search '+section+'â€¦'}/></label></form></div>
    {data?<><Table rows={data.rows} columns={[...columns,...other]}/><Pager page={page} count={data.count} change={setPage}/></>:<Wait error={error}/>}</section>
}
function SimpleEditor({section,row}:{section:string;row:Row}) {
  const meta=info[section]
  const navigate=useNavigate()
  const [name,setName]=useState<string>(row.name||'')
  const [slug,setSlug]=useState<string>(row.slug||'')
  const [manual,setManual]=useState(Boolean(row.id))
  const [path,setPath]=useState<string|null>(meta.path?row[meta.path]||null:null)
  const [removed,setRemoved]=useState<string[]>([])
  const [busy,setBusy]=useState(false)
  const coupon=section==='coupons'
  async function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form=new FormData(e.currentTarget)
    let values:Row={name:name.trim(),slug}
    if(meta.path)values[meta.path]=path
    if(section==='categories'){values.description=form.get('description');values.active=form.get('active')==='on'}
    if(coupon)values={code:String(form.get('code')).trim().toUpperCase(),kind:form.get('kind'),amount:Number(form.get('amount')),
      minimum:Number(form.get('minimum')),expires_at:form.get('expires_at')?new Date(String(form.get('expires_at'))).toISOString():null,active:form.get('active')==='on'}
    setBusy(true)
    try {
      const query=requireDb().from(meta.table)
      unwrap(await(row.id?query.update(values).eq('id',row.id):query.insert(values)))
      if(meta.bucket)await cleanup(meta.bucket,removed.filter(item=>item!==path))
      toast.success('Saved.');void navigate('/admin/'+section)
    } catch(error){toast.error((error as Error).message)}finally{setBusy(false)}
  }
  async function remove() {
    if(!window.confirm('Delete this '+meta.name+'?'))return
    setBusy(true)
    try {
      unwrap(await requireDb().from(meta.table).delete().eq('id',row.id))
      if(meta.bucket&&meta.path) await cleanup(meta.bucket,[row[meta.path],path,...removed].filter(Boolean))
      toast.success('Deleted.');void navigate('/admin/'+section)
    } catch(error){toast.error((error as Error).message)}finally{setBusy(false)}
  }
  return <div className="admin-section"><Back to={'/admin/'+section}/><form className="panel stack admin-form" onSubmit={save}>
    <h2>{row.id?'Edit':'Add'} {meta.name}</h2>
    {coupon?<><LineField name="code" label="Coupon code" value={row.code} required maxLength={30}/><label>Discount type<select name="kind" defaultValue={row.kind||'fixed'}><option value="fixed">Fixed amount (PKR)</option><option value="percent">Percentage</option></select></label>
      <div className="form-grid"><LineField required name="amount" label="Discount amount" type="number" value={row.amount}/><LineField required name="minimum" label="Minimum spend (PKR)" type="number" value={row.minimum??0}/></div>
      <LineField name="expires_at" label="Expires at (local time)" type="datetime-local" value={localDateInput(row.expires_at)}/>
      <CheckField label="Active" name="active" checked={row.active??true}/></>:
    <div className="form-grid"><label>Name<input required maxLength={140} value={name} onChange={e=>{setName(e.target.value);if(!manual)setSlug(slugify(e.target.value))}}/></label>
      <label>Slug<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} onChange={e=>{setManual(true);setSlug(e.target.value)}}/></label></div>}
    {section==='categories'&&<><TextField name="description" label="Description" value={row.description}/><CheckField label="Visible in shop" name="active" checked={row.active??true}/></>}
    {meta.bucket&&<MediaField bucket={meta.bucket} label={section==='brands'?'Brand logo':'Category image'} value={path} onChange={setPath} onDelete={item=>setRemoved(list=>[...list,item])}/>}
    <div className="action-row"><button className="button" disabled={busy}>Save {meta.name}</button>{row.id&&<button className="button secondary danger" type="button" onClick={()=>void remove()} disabled={busy}>Delete</button>}</div>
  </form></div>
}
type Photo={path:string;alt:string;position:number}
function ProductEditor({row,categories,brands}:{row:Row;categories:Row[];brands:Row[]}) {
  const [name,setName]=useState<string>(row.name||'')
  const [slug,setSlug]=useState<string>(row.slug||'')
  const [manual,setManual]=useState(Boolean(row.id))
  const [photos,setPhotos]=useState<Photo[]>([...(row.product_images||[])].sort((a,b)=>a.position-b.position))
  const [removed,setRemoved]=useState<string[]>([])
  const [saving,setSaving]=useState(false)
  const [uploading,setUploading]=useState(false)
  const navigate=useNavigate()
  async function addPhotos(files:File[]) {
    setUploading(true)
    try {
      for(const file of files.slice(0,12-photos.length)) {
        const path=await uploadImage('product-images',file)
        setPhotos(all=>[...all,{path,alt:'',position:all.length}])
      }
    } catch(error){toast.error((error as Error).message)}finally{setUploading(false)}
  }
  function movePhoto(index:number,direction:number) {
    const next=[...photos]
    const other=index+direction
    const item=next[index]
    next[index]=next[other]
    next[other]=item
    setPhotos(next)
  }
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    const specifications:Record<string,string>={}
    for(const line of String(form.get('specifications')).split('\n').map(v=>v.trim()).filter(Boolean)){
      const at=line.indexOf(':')
      if(at<1||!line.slice(at+1).trim()){toast.error('Write each specification as Label: Value on its own line.');return}
      specifications[line.slice(0,at).trim()]=line.slice(at+1).trim()
    }
    const values={name:name.trim(),slug,category_id:form.get('category_id')||null,brand_id:form.get('brand_id')||null,
      price:Number(form.get('price')),sale_price:form.get('sale_price')?Number(form.get('sale_price')):null,
      stock:Number(form.get('stock')),description:form.get('description'),specifications,
      benefits:String(form.get('benefits')).split('\n').map(v=>v.trim()).filter(Boolean),instructions:form.get('instructions'),
      seo_title:form.get('seo_title'),meta_description:form.get('meta_description'),featured:form.get('featured')==='on',active:form.get('active')==='on'}
    if(!Number.isInteger(values.stock)||values.sale_price!==null&&values.sale_price>=values.price){toast.error('Check the stock and sale price.');return}
    if(values.active&&values.price<=0){toast.error('Set a selling price before publishing.');return}
    setSaving(true)
    try {
      unwrap(await requireDb().rpc('admin_save_product',{p_id:row.id||null,p_values:values,p_original_stock:row.stock??null,p_photos:photos.map((p,i)=>({...p,alt:p.alt||name,position:i}))}))
      await cleanup('product-images',removed.filter(path=>!photos.some(p=>p.path===path)))
      toast.success('Product saved.');void navigate('/admin/products')
    } catch(error){toast.error((error as Error).message)}finally{setSaving(false)}
  }
  async function archive() {
    if(!window.confirm('Archive this product?'))return
    try{unwrap(await requireDb().from('products').update({active:false,featured:false}).eq('id',row.id));toast.success('Product archived.');void navigate('/admin/products')}
    catch(error){toast.error((error as Error).message)}
  }
  return <div className="admin-section"><Back to="/admin/products"/><form className="panel stack admin-form" onSubmit={save}><h2>{row.id?'Edit product':'Add product'}</h2>
    <div className="form-grid"><label>Product name<input required maxLength={140} value={name} onChange={e=>{setName(e.target.value);if(!manual)setSlug(slugify(e.target.value))}}/></label>
      <label>Slug<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} onChange={e=>{setManual(true);setSlug(e.target.value)}}/></label>
      <label>Category<select name="category_id" defaultValue={row.category_id||''}><option value="">Unassigned</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Brand<select name="brand_id" defaultValue={row.brand_id||''}><option value="">Unassigned</option>{brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      <LineField required name="price" label="Price (PKR)" type="number" value={row.price}/><LineField name="sale_price" label="Sale price (PKR)" type="number" value={row.sale_price}/>
      <LineField required name="stock" label="Stock quantity" type="number" value={row.stock??0}/>
      <div><CheckField label="Featured" name="featured" checked={row.featured??false}/><CheckField label="Published" name="active" checked={row.active??false}/></div>
    </div>
    <TextField name="description" label="Description" value={row.description}/>
    <TextField name="specifications" label="Specifications (Label: Value, one per line)" value={Object.entries(row.specifications||{}).map(([key,value])=>key+': '+value).join('\n')}/>
    <TextField name="benefits" label="Benefits (one per line)" value={(row.benefits||[]).join('\n')}/>
    <TextField name="instructions" label="Application instructions" value={row.instructions}/>
    <LineField name="seo_title" label="SEO title" value={row.seo_title}/><TextField name="meta_description" label="Meta description" value={row.meta_description} maxLength={320}/>
    <h3>Product photographs</h3><div className="asset-list">{photos.map((photo,i)=><div className="stack" key={photo.path}>
      <img src={media('product-images',photo.path)} alt={photo.alt||'Product image preview'}/>
      <label>Alt text<input value={photo.alt} onChange={e=>setPhotos(all=>all.map((p,j)=>j===i?{...p,alt:e.target.value}:p))}/></label>
      <div className="action-row"><button type="button" className="text-link" disabled={!i} onClick={()=>movePhoto(i,-1)}>Earlier</button><button type="button" className="text-link" disabled={i===photos.length-1} onClick={()=>movePhoto(i,1)}>Later</button><button type="button" className="text-link danger" onClick={()=>{setRemoved(list=>[...list,photo.path]);setPhotos(all=>all.filter(p=>p.path!==photo.path))}}>Remove</button></div>
    </div>)}</div>{photos.length<12&&!uploading&&<ImageAdd onFiles={files=>void addPhotos(files)}/>}
    {uploading&&<p role="status">Uploading photographsâ€¦</p>}
    <div className="action-row"><button className="button" disabled={saving||uploading}>Save product</button>{row.id&&<button type="button" className="button secondary" onClick={()=>void archive()} disabled={saving||uploading}>Archive product</button>}</div>
  </form></div>
}
export function localDateInput(value?:string|null) {
  if(!value)return ''
  const date=new Date(value)
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
function EditRecord({section,id}:{section:string;id:string}) {
  const {data,error}=useLoad(async()=>{
    const client=requireDb()
    const product=section==='products'
    const [row,categories,brands]=await Promise.all([
      id==='new'?Promise.resolve({}):client.from(info[section].table).select(product?'*,product_images(*)':'*').eq('id',id).single().then(unwrap),
      product?client.from('categories').select('id,name').order('name').then(unwrap):Promise.resolve([]),
      product?client.from('brands').select('id,name').order('name').then(unwrap):Promise.resolve([]),
    ])
    return {row:row as Row,categories:categories as Row[],brands:brands as Row[]}
  },[section,id])
  if(!data)return <Wait error={error}/>
  if(section==='products')return <ProductEditor {...data}/>
  return <SimpleEditor section={section} row={data.row}/>
}
export default function AdminCatalog({section,id}:{section:string;id?:string}) {
  return id?<EditRecord key={section+id} section={section} id={id}/>:<CatalogList key={section} section={section}/>
}

