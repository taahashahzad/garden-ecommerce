import { lazy,Suspense,useState,type FormEvent } from 'react'
import { Link,useLocation } from 'react-router-dom'
import { BookOpen,ChartNoAxesColumn,ExternalLink,FolderTree,Package,Settings,ShoppingBag,Star,Tag,Ticket,Users } from 'lucide-react'
import { toast } from 'sonner'
import type { PageData } from '../data'
import { dateLabel,price,requireDb,reviewColumns,unwrap } from '../lib'
import { useStore } from '../state'
import { BrandMark,Empty } from '../ui'
import AdminCatalog from './admin-catalog'
import { adminSize,Back,cleanup,LineField,MediaField,orderStates,Pager,paymentStates,safeSearch,Table,TextField,useLoad,Wait,type Row } from './admin-lib'
const AdminBlog=lazy(()=>import('./admin-blog'))
const links=[
  ['', 'Overview',ChartNoAxesColumn],['products','Products',Package],['categories','Categories',FolderTree],['brands','Brands',Tag],
  ['orders','Orders',ShoppingBag],['customers','Customers',Users],['blogs','Articles',BookOpen],['blog-categories','Blog categories',FolderTree],
  ['coupons','Coupons',Ticket],['reviews','Reviews',Star],['settings','Settings',Settings],
] as const
const orderColumns=[{label:'Order',value:(r:Row)=><Link to={'/admin/orders/'+r.id}>{r.number}</Link>},{label:'Customer',value:(r:Row)=>r.full_name},
  {label:'Placed',value:(r:Row)=>dateLabel(r.created_at)},{label:'Status',value:(r:Row)=>r.status},{label:'Total',value:(r:Row)=>price(r.total)}]
function Dashboard() {
  const {data,error}=useLoad(async()=>unwrap(await requireDb().rpc('admin_dashboard')) as Row)
  if(!data)return <Wait error={error}/>
  const labels=[['Revenue collected',price(data.revenue)],['Orders',data.orders],['Products',data.products],['Customers',data.customers],['Published articles',data.published],['Low-stock products',data.low_stock]]
  const max=Math.max(1,...data.sales.map((s:Row)=>Number(s.total)))
  return <section className="admin-section"><div className="admin-kpis">{labels.map(([label,value])=><article key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>
    <div className="admin-two"><section className="panel stack"><h2>Revenue · last 7 days</h2><div className="sales-chart" role="img" aria-label={data.sales.map((s:Row)=>dateLabel(s.day)+' '+price(s.total)).join(', ')}>
      {data.sales.map((s:Row)=><div key={s.day} title={price(s.total)}><i style={{height:Math.max(s.total?4:0,s.total/max*92)+'%'}}/><span>{s.day.slice(5)}</span></div>)}</div></section>
      <section className="panel stack"><h2>Order status</h2>{orderStates.map(state=><div className="split" key={state}><span className="capitalize">{state}</span><strong>{data.statuses[state]||0}</strong></div>)}</section>
    </div><h2>Recent orders</h2><Table rows={data.recent} columns={orderColumns}/><h2>Low-stock items</h2><Table rows={data.low_items} columns={[{label:'Product',value:r=><Link to={'/admin/products/'+r.id}>{r.name}</Link>},{label:'Available',value:r=>r.stock}]}/></section>
}
function Orders() {
  const [search,setSearch]=useState('')
  const [status,setStatus]=useState('')
  const [start,setStart]=useState('')
  const [end,setEnd]=useState('')
  const [page,setPage]=useState(1)
  const {data,error}=useLoad(async()=>{
    let query=requireDb().from('orders').select('id,number,full_name,email,created_at,status,total',{count:'exact'}).order('created_at',{ascending:false})
    const q=safeSearch(search)
    if(q)query=query.or('number.ilike.%'+q+'%,full_name.ilike.%'+q+'%,email.ilike.%'+q+'%')
    if(status)query=query.eq('status',status)
    if(start)query=query.gte('created_at',start+'T00:00:00+05:00')
    if(end)query=query.lte('created_at',end+'T23:59:59.999999+05:00')
    const result=await query.range((page-1)*adminSize,page*adminSize-1)
    return {rows:unwrap(result) as Row[],count:result.count||0}
  },[page,search,status,start,end])
  return <div className="admin-section"><form className="admin-actions" onSubmit={e=>{
    e.preventDefault();const form=new FormData(e.currentTarget);setSearch(String(form.get('q')));setStatus(String(form.get('status')));setStart(String(form.get('start')));setEnd(String(form.get('end')));setPage(1)
  }}><label>Search<input name="q" placeholder="Order, name, or email"/></label><label>Status<select name="status"><option value="">Any status</option>{orderStates.map(s=><option key={s}>{s}</option>)}</select></label><label>From<input name="start" type="date"/></label><label>To<input name="end" type="date"/></label><button className="button">Filter orders</button></form>
  {data?<><Table rows={data.rows} columns={orderColumns}/><Pager page={page} count={data.count} change={setPage}/></>:<Wait error={error}/>}</div>
}
function OrderDetail({id}:{id:string}) {
  const [busy,setBusy]=useState(false)
  const {data,error,reload}=useLoad(async()=>{
    const client=requireDb()
    const [row,note]=await Promise.all([client.from('orders').select('*,order_items(*)').eq('id',id).single(),client.rpc('admin_order_note',{p_id:id})])
    return {row:unwrap(row) as Row,note:unwrap(note) as string}
  },[id])
  if(!data)return <Wait error={error}/>
  const {row,note}=data
  async function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form=new FormData(e.currentTarget)
    const status=form.get('status')||row.status
    if(status==='cancelled'&&row.status!=='cancelled'&&!window.confirm('Cancel this order and restore its stock?'))return
    setBusy(true)
    try{unwrap(await requireDb().rpc('admin_update_order',{p_id:id,p_status:status,p_payment:form.get('payment'),p_note:form.get('note')}));toast.success('Order updated.');reload()}
    catch(error){toast.error((error as Error).message)}finally{setBusy(false)}
  }
  return <div className="admin-section"><Back to="/admin/orders"/><div className="admin-two">
    <section className="panel stack"><h2>{row.number} · {dateLabel(row.created_at)}</h2><Table rows={row.order_items} columns={[{label:'Product',value:r=>r.name},{label:'Quantity',value:r=>r.quantity},{label:'Unit price',value:r=>price(r.unit_price)}]}/>
      <p>Subtotal {price(row.subtotal)} · Shipping {price(row.shipping)} · Discount {price(row.discount)}</p><strong>Total {price(row.total)}</strong>
      <h2>Delivery</h2><p>{row.full_name}<br/>{row.email}<br/>{row.phone}<br/>{row.address}, {row.city} {row.postal_code}</p>
      {row.notes&&<p className="preline">{row.notes}</p>}<Link className="text-link" to={'/admin/customers/'+row.customer_id}>Customer order history</Link></section>
    <form className="panel stack" onSubmit={save}><h2>Manage order</h2>
      <label>Status<select name="status" defaultValue={row.status} disabled={row.status==='cancelled'}>{orderStates.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Payment<select name="payment" defaultValue={row.payment_status}>{paymentStates.map(s=><option key={s}>{s}</option>)}</select></label>
      <TextField name="note" label="Internal notes" value={note}/><button className="button" disabled={busy}>Save order</button></form>
  </div></div>
}
function Customers({id}:{id?:string}) {
  const [search,setSearch]=useState('')
  const [page,setPage]=useState(1)
  const {data,error}=useLoad(async()=>{
    const client=requireDb()
    if(id){
      const [row,orders]=await Promise.all([client.from('customers').select('*').eq('id',id).single(),
        client.from('orders').select('*',{count:'exact'}).eq('customer_id',id).order('created_at',{ascending:false}).range((page-1)*adminSize,page*adminSize-1)])
      return {customer:unwrap(row) as Row,rows:unwrap(orders) as Row[],count:orders.count||0}
    }
    let query=client.from('customers').select('*',{count:'exact'}).order('created_at',{ascending:false})
    const q=safeSearch(search)
    if(q)query=query.or('full_name.ilike.%'+q+'%,email.ilike.%'+q+'%,phone.ilike.%'+q+'%')
    const result=await query.range((page-1)*adminSize,page*adminSize-1)
    return {rows:unwrap(result) as Row[],count:result.count||0}
  },[id,page,search])
  return <div className="admin-section">
    {id?<Back to="/admin/customers"/>:<form onSubmit={e=>{e.preventDefault();setSearch(String(new FormData(e.currentTarget).get('q')||''));setPage(1)}}><label>Search customers<input name="q" placeholder="Name, email, or phone"/></label></form>}
    {data?<>{data.customer&&<section className="panel stack"><h2>{data.customer.full_name}</h2><p>{data.customer.email} · {data.customer.phone}</p><p>{data.customer.user_id?'Registered customer':'Guest customer'}</p></section>}
      <Table rows={data.rows} columns={id?orderColumns:[{label:'Name',value:r=><Link to={'/admin/customers/'+r.id}>{r.full_name}</Link>},{label:'Email',value:r=>r.email},{label:'Phone',value:r=>r.phone}]}/>
      <Pager page={page} count={data.count} change={setPage}/></>:<Wait error={error}/>}
  </div>
}
function Reviews() {
  const [page,setPage]=useState(1)
  const {data,error,reload}=useLoad(async()=>{
    const result=await requireDb().from('reviews').select(reviewColumns+',products(name)',{count:'exact'}).order('created_at',{ascending:false}).range((page-1)*adminSize,page*adminSize-1)
    return {rows:unwrap(result) as unknown as Row[],count:result.count||0}
  },[page])
  async function toggle(row:Row) {
    try {unwrap(await requireDb().from('reviews').update({approved:!row.approved}).eq('id',row.id));reload()}
    catch(error){toast.error((error as Error).message)}
  }
  return <div className="admin-section">{data?<><Table rows={data.rows} columns={[{label:'Product',value:r=>r.products?.name},{label:'Reviewer',value:r=>r.display_name},{label:'Rating',value:r=>r.rating+'/5'},{label:'Review',value:r=>r.body},{label:'Moderation',value:r=><button className="button secondary" onClick={()=>void toggle(r)}>{r.approved?'Unpublish':'Approve'}</button>}]}/><Pager page={page} count={data.count} change={setPage}/></>:<Wait error={error}/>}</div>
}
function SettingsForm({row}:{row:Row}) {
  const [logo,setLogo]=useState<string|null>(row.logo_path||null)
  const [removed,setRemoved]=useState<string[]>([])
  const [busy,setBusy]=useState(false)
  async function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();setBusy(true)
    const form=new FormData(e.currentTarget)
    const values={...Object.fromEntries(form),logo_path:logo,shipping:Number(form.get('shipping')),free_shipping:form.get('free_shipping')?Number(form.get('free_shipping')):null}
    try{unwrap(await requireDb().from('store_settings').update(values).eq('id',row.id));await cleanup('store-assets',removed.filter(path=>path!==logo));setRemoved([]);toast.success('Store settings updated.')}
    catch(error){toast.error((error as Error).message)}finally{setBusy(false)}
  }
  return <form className="panel stack admin-form" onSubmit={save}>
    <h2>Store identity</h2><LineField label="Store name" name="name" value={row.name} required/><TextField label="Store description" name="description" value={row.description}/>
    <MediaField bucket="store-assets" value={logo} label="Store logo" onChange={setLogo} onDelete={item=>setRemoved(paths=>[...paths,item])}/>
    <h2>Contact and social</h2><div className="form-grid">{[['email','Contact email','email'],['phone','Phone number','tel'],['whatsapp','WhatsApp number','tel'],['address','Address','text'],['instagram','Instagram URL','url'],['facebook','Facebook URL','url']].map(([key,label,type])=><LineField key={key} label={label} name={key} type={type} value={row[key]}/>)}</div>
    <h2>Shipping</h2><p>Store currency is PKR.</p><div className="form-grid"><LineField label="Shipping charge (PKR)" name="shipping" value={row.shipping} type="number" required/><LineField label="Free shipping threshold (PKR)" name="free_shipping" value={row.free_shipping} type="number"/></div>
    <h2>Homepage and SEO</h2><LineField label="Announcement bar" name="announcement" value={row.announcement}/><LineField label="Homepage banner" name="homepage_banner" value={row.homepage_banner}/><LineField label="Default SEO title" name="seo_title" value={row.seo_title}/><TextField label="Default meta description" name="meta_description" value={row.meta_description}/>
    <button className="button" disabled={busy}>Save settings</button>
  </form>
}
function StoreSettings() {
  const {data,error}=useLoad(async()=>unwrap(await requireDb().from('store_settings').select('*').single()) as Row)
  return data?<SettingsForm row={data}/>:<Wait error={error}/>
}
export default function Admin({data}:{data:PageData}) {
  const {admin,adminReady}=useStore()
  const [, ,section='',id]=useLocation().pathname.split('/')
  if(!adminReady)return <div className="admin-denied"><Wait error=""/></div>
  if(!admin)return <div className="admin-denied"><Empty title="Administrator access required"><Link className="button" to="/account">Open account</Link><Link className="text-link" to="/">Return to storefront</Link></Empty></div>
  const selected=links.find(([key])=>key===section)
  let content
  if(!section)content=<Dashboard/>
  else if(section==='orders')content=id?<OrderDetail id={id} key={id}/>:<Orders/>
  else if(section==='customers')content=<Customers id={id} key={id||'customers'}/>
  else if(section==='blogs')content=<Suspense fallback={<Wait error=""/>}><AdminBlog id={id}/></Suspense>
  else if(section==='reviews')content=<Reviews/>
  else if(section==='settings')content=<StoreSettings/>
  else content=selected?<AdminCatalog section={section} id={id}/>:<Empty title="Section not found"/>
  return <div className="admin-shell"><aside className="admin-sidebar"><BrandMark settings={data.settings}/><nav aria-label="Administration">{links.map(([key,label,Icon])=><Link aria-current={key===section?'page':undefined} to={'/admin'+(key?'/'+key:'')} key={key}><Icon size={17}/>{label}</Link>)}</nav></aside>
    <div className="admin-main"><header className="admin-top"><h1>{selected?.[1]||'Administration'}</h1><Link className="text-link" to="/">View store <ExternalLink size={16}/></Link></header>{content}</div></div>
}

