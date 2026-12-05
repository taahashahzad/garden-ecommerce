import { useEffect,useState,type FormEvent } from 'react'
import { Link,useLocation,useNavigate } from 'react-router-dom'
import { ArrowRight,LogOut,MapPin,Package,UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { dateLabel,price,requireDb,unwrap } from '../lib'
import { contactFields } from '../contactFields'
import { useStore } from '../state'
import { Breadcrumb,Empty,Heading,OfflineNotice } from '../ui'

type Mode='login'|'register'|'forgot'|'reset'
type Order={id:string;number:string;created_at:string;status:string;payment_status:string;total:number;address:string;city:string;postal_code:string;full_name:string;phone:string;order_items:{id:string;name:string;quantity:number;unit_price:number}[]}
type Address={id:string;label:string;full_name:string;phone:string;address:string;city:string;postal_code:string}
function Auth({reset}:{reset:boolean}) {
  const [mode,setMode]=useState<Mode>(reset?'reset':'login')
  const [busy,setBusy]=useState(false)
  const {session}=useStore()
  const navigate=useNavigate()
  const titles={login:'Sign in',register:'Create an account',forgot:'Reset your password',reset:'Choose a new password'}
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values=new FormData(e.currentTarget)
    const email=String(values.get('email')||'').trim()
    const password=String(values.get('password')||'')
    setBusy(true)
    try {
      const {auth}=requireDb()
      if(mode==='login') unwrap(await auth.signInWithPassword({email,password}))
      if(mode==='register') {
        unwrap(await auth.signUp({email,password,options:{data:{full_name:values.get('full_name')},emailRedirectTo:location.origin+'/account'}}))
        toast.success('Account created. Check your email to verify your address.')
      }
      if(mode==='forgot') {
        unwrap(await auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/account/reset'}))
        toast.success('If an account exists, a reset link will be sent.')
      }
      if(mode==='reset') {
        unwrap(await auth.updateUser({password}));toast.success('Password updated.');void navigate('/account',{replace:true})
      }
    } catch(error){toast.error((error as Error).message)} finally{setBusy(false)}
  }
  return <><Heading label="YOUR ACCOUNT" title={titles[mode]}/><OfflineNotice/>
    <form className="panel stack auth-form" key={mode} onSubmit={submit}>
      {mode==='register'&&<label>Full name<input name="full_name" required minLength={2} maxLength={120} autoComplete="name"/></label>}
      {mode!=='reset'&&<label>Email address<input type="email" name="email" required autoComplete="email"/></label>}
      {mode!=='forgot'&&<label>Password<input type="password" name="password" required minLength={mode==='login'?undefined:8} autoComplete={mode==='login'?'current-password':'new-password'}/></label>}
      {mode==='reset'&&!session&&<p>Open the recovery link from your email to continue.</p>}
      <button className="button" disabled={busy||mode==='reset'&&!session}>{busy?'Please wait…':mode==='forgot'?'Send reset link':titles[mode]} <ArrowRight size={17}/></button>
      {mode==='login'&&<div className="auth-options"><button type="button" className="text-link" onClick={()=>setMode('register')}>Create account</button><button type="button" className="text-link" onClick={()=>setMode('forgot')}>Forgot password?</button></div>}
      {(mode==='forgot'||mode==='register')&&<button type="button" className="text-link" onClick={()=>setMode('login')}>Back to sign in</button>}
    </form></>
}
function Profile() {
  const {session,admin}=useStore()
  const [name,setName]=useState('')
  const [busy,setBusy]=useState(false)
  const uid=session!.user.id
  useEffect(()=>{let active=true;void requireDb().from('profiles').select('full_name').eq('id',uid).single().then(({data})=>{if(active)setName(data?.full_name||'')});return()=>{active=false}},[uid])
  async function submit(event:FormEvent) {
    event.preventDefault();setBusy(true)
    try{unwrap(await requireDb().from('profiles').update({full_name:name.trim()}).eq('id',uid));toast.success('Profile saved.')}
    catch(error){toast.error((error as Error).message)}finally{setBusy(false)}
  }
  return <form onSubmit={submit} className="panel stack"><h2>Profile</h2><label>Full name<input value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={120} autoComplete="name"/></label><label>Email address<input value={session?.user.email||''} readOnly/></label><button className="button" disabled={busy}>Save profile</button>{admin&&<Link to="/admin" className="text-link">Open admin dashboard <ArrowRight size={16}/></Link>}</form>
}
function Orders({id}:{id?:string}) {
  const [orders,setOrders]=useState<Order[]>()
  const [error,setError]=useState('')
  useEffect(()=>{
    let active=true
    const query=requireDb().from('orders').select('id,number,created_at,status,payment_status,total,address,city,postal_code,full_name,phone,order_items(id,name,quantity,unit_price)')
    const uid= requireDb().auth.getUser()
    void uid.then(response=>{
      const user=unwrap(response).user
      if(!user) return
      const own=query.eq('user_id',user.id)
      return (id?own.eq('id',id):own.order('created_at',{ascending:false})).then(result=>{if(active)setOrders(unwrap(result) as Order[])})
    }).catch(e=>{if(active)setError(e.message)})
    return()=>{active=false}
  },[id])
  if(error)return <p className="error-text" role="alert">{error}</p>
  if(!orders)return <p role="status">Loading orders…</p>
  if(!orders.length)return <Empty title={id?'Order not found':'No orders yet'}><Link to={id?'/account/orders':'/shop'} className="button secondary">{id?'All orders':'Visit the shop'}</Link></Empty>
  if(id) {
    const order=orders[0]
    return <section className="panel stack"><Link className="text-link" to="/account/orders">All orders</Link><h2>{order.number}</h2><p>{dateLabel(order.created_at)} · {order.status} · {order.payment_status}</p>
      {order.order_items.map(item=><div className="split" key={item.id}><span>{item.quantity} × {item.name}</span><strong>{price(item.quantity*item.unit_price)}</strong></div>)}<p><strong>Total {price(order.total)}</strong></p><h3>Delivery address</h3><p>{order.full_name}<br/>{order.address}<br/>{order.city} {order.postal_code}<br/>{order.phone}</p></section>
  }
  return <section className="panel stack"><h2>Orders</h2>{orders.map(order=><Link className="account-order" to={'/account/orders/'+order.id} key={order.id}><strong>{order.number}</strong><span>{dateLabel(order.created_at)} · {order.status}</span><span>{price(order.total)}</span><ArrowRight size={16}/></Link>)}</section>
}
function Addresses() {
  const [items,setItems]=useState<Address[]>([])
  const [edit,setEdit]=useState<Address|null>(null)
  const [busy,setBusy]=useState(false)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  async function refresh() {
    setError('')
    try{setItems(unwrap(await requireDb().from('addresses').select('*').order('created_at')) as Address[])}
    catch(error){setError((error as Error).message)}finally{setLoading(false)}
  }
  useEffect(()=>{void refresh()},[])
  async function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form=e.currentTarget
    const values=Object.fromEntries(new FormData(form))
    const client=requireDb()
    setBusy(true)
    try{unwrap(await (edit?client.from('addresses').update(values).eq('id',edit.id):client.from('addresses').insert(values)));form.reset();setEdit(null);await refresh();toast.success('Address saved.')}
    catch(error){toast.error((error as Error).message)}finally{setBusy(false)}
  }
  async function remove(id:string) {
    try{unwrap(await requireDb().from('addresses').delete().eq('id',id));if(edit?.id===id)setEdit(null);await refresh()}
    catch(error){toast.error((error as Error).message)}
  }
  return <section className="panel stack"><h2>Saved addresses</h2>{loading&&<p role="status">Loading addresses…</p>}{error&&<p role="alert" className="error-text">{error}</p>}
    {items.map(a=><div className="address-item" key={a.id}><strong>{a.label}</strong><p>{a.full_name} · {a.address}, {a.city} {a.postal_code}</p><div className="action-row"><button className="text-link" type="button" onClick={()=>setEdit(a)}>Edit</button><button type="button" className="text-link danger" onClick={()=>void remove(a.id)}>Remove</button></div></div>)}
    <form className="stack" key={edit?.id||'new'} onSubmit={save}><h3>{edit?'Edit address':'Add an address'}</h3><label>Address label<input name="label" defaultValue={edit?.label} placeholder="Home" required maxLength={80}/></label>
      <div className="form-grid">{contactFields.filter(([key])=>key!=='email').map(([key,label,autocomplete])=><label key={key}>{label}<input name={key} required autoComplete={autocomplete} defaultValue={edit?.[key as keyof Address]} pattern={key==='postal_code'?'[0-9]{5}':undefined} maxLength={key==='address'?300:key==='phone'?20:120}/></label>)}</div>
      <div className="action-row"><button className="button" disabled={busy}>Save address</button>{edit&&<button className="button secondary" type="button" onClick={()=>setEdit(null)}>Cancel</button>}</div>
    </form></section>
}
export default function Account() {
  const {session,authReady}=useStore()
  const location=useLocation()
  const reset=location.pathname==='/account/reset'
  const current=location.pathname.split('/')[2]
  const detail=location.pathname.split('/')[3]
  return <div className="shell page"><Breadcrumb items={[['Your account']]}/>
    {!authReady?<div className="skeleton-block" role="status" aria-label="Loading account"/>:!session||reset?<Auth key={reset?'reset':'auth'} reset={reset}/>:
    <><Heading label="YOUR ACCOUNT" title="Your account"/><div className="account-layout"><nav className="account-nav" aria-label="Account">
      <Link aria-current={!current?'page':undefined} to="/account"><UserRound size={18}/> Profile</Link><Link aria-current={current==='orders'?'page':undefined} to="/account/orders"><Package size={18}/> Orders</Link><Link aria-current={current==='addresses'?'page':undefined} to="/account/addresses"><MapPin size={18}/> Addresses</Link>
      <button className="text-link" onClick={()=>void requireDb().auth.signOut().then(({error})=>{if(error)toast.error(error.message)})}><LogOut size={18}/> Sign out</button>
      </nav>{current==='orders'?<Orders id={detail} key={detail||'orders'}/>:current==='addresses'?<Addresses/>:<Profile/>}</div></>}
  </div>
}

