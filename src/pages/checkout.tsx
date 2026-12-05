import { useEffect,useRef,useState,type FormEvent } from 'react'
import { Link,useNavigate } from 'react-router-dom'
import { ArrowRight,Check,ShoppingBag,Trash2,Truck } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import type { PageData } from '../data'
import { media,price,requireDb,unwrap } from '../lib'
import { contactFields,contactSchema,type Contact } from '../contact'
import { estimatedQuote,quoteCart,cartItems,useStore,type Quote,type Receipt } from '../state'
import { Breadcrumb,Empty,Heading,OfflineNotice,whatsapp } from '../ui'

function useQuote(data:PageData) {
  const {lines,coupon,setCoupon}=useStore()
  const [remote,setRemote]=useState<{key:string;quote:Quote}>()
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(false)
  const [revision,setRevision]=useState(0)
  const signature=JSON.stringify(cartItems(lines))
  const key=signature+coupon+revision
  useEffect(()=>{
    let current=true
    setError('')
    if (!lines.length) {setLoading(false);return}
    setLoading(true)
    void quoteCart(lines,coupon).then(quote=>{if(current)setRemote({key,quote})}).catch(error=>{if(current)setError(error.message)})
      .finally(()=>{if(current)setLoading(false)})
    return ()=>{current=false}
  },[key])
  async function apply(code:string) {
    setLoading(true)
    try {
      const clean=code.trim().toUpperCase()
      await quoteCart(lines,clean)
      setCoupon(clean)
      setRevision(v=>v+1)
    } catch(error) {toast.error((error as Error).message);setLoading(false)}
  }
  return {quote:remote?.key===key?remote.quote:estimatedQuote(lines,data.settings),verified:remote?.key===key,
    error,loading,apply,refresh:()=>setRevision(v=>v+1)}
}
function Totals({quote}:{quote:Quote}) {
  return <dl className="totals"><div><dt>Subtotal</dt><dd>{price(quote.subtotal)}</dd></div>{quote.discount>0&&<div><dt>Discount</dt><dd>−{price(quote.discount)}</dd></div>}<div><dt>Shipping</dt><dd>{quote.shipping?price(quote.shipping):'Free'}</dd></div><div><dt>Total</dt><dd>{price(quote.total)}</dd></div></dl>
}
function Cart({data}:{data:PageData}) {
  const {lines,update,coupon,cartReady}=useStore()
  const [code,setCode]=useState(coupon)
  const {quote,error,loading,verified,apply}=useQuote(data)
  return <div className="shell page"><Breadcrumb items={[['Shopping cart']]}/><Heading label="YOUR ORDER" title="Shopping cart"/>
    {!cartReady?<div className="skeleton-block" role="status" aria-label="Loading cart"/>:lines.length?<div className="checkout-layout"><section className="cart-list" aria-label="Cart products">
      {lines.map(line=><article className="cart-row" key={line.id}>
        <Link to={'/product/'+line.slug} className="cart-img" tabIndex={-1} aria-hidden="true">{line.image?<img src={media('product-images',line.image)} alt=""/>:<ShoppingBag size={21}/>}</Link>
        <div><Link to={'/product/'+line.slug}><strong>{line.name}</strong></Link><p>{price(line.unit)} each</p></div>
        <label><span className="sr-only">Quantity for {line.name}</span><input className="cart-quantity" type="number" min="1" max={Math.max(line.stock,line.quantity)} value={line.quantity} onChange={e=>{if(+e.target.value>=1)update(line.id,Math.floor(+e.target.value))}}/></label>
        <button className="icon-button" type="button" aria-label={'Remove '+line.name} onClick={()=>update(line.id,0)}><Trash2 size={18}/></button>
      </article>)}
      <Link className="text-link" to="/shop">Continue shopping <ArrowRight size={16}/></Link>
    </section><aside className="summary"><h2>Order summary</h2><form className="coupon-form" onSubmit={e=>{e.preventDefault();void apply(code)}}><label><span className="sr-only">Discount code</span><input placeholder="Discount code" value={code} onChange={e=>setCode(e.target.value)} maxLength={30}/></label><button className="button secondary" disabled={loading}>Apply</button></form>
      {coupon&&<button className="text-link" type="button" onClick={()=>{setCode('');void apply('')}}>Remove {coupon}</button>}
      <Totals quote={quote}/>{loading&&<p role="status">Verifying prices and shipping…</p>}{error&&<p role="alert" className="error-text">{error}</p>}
      {verified&&<Link className="button" to="/checkout">Proceed to checkout <ArrowRight size={16}/></Link>}
    </aside></div>:<Empty title="Your cart is empty"><Link className="button" to="/shop">Explore the shop <ArrowRight size={17}/></Link></Empty>}
  </div>
}
type Address=Pick<Contact,'full_name'|'phone'|'address'|'city'|'postal_code'>&{id:string;label:string}
function Checkout({data}:{data:PageData}) {
  const {lines,coupon,session,clear,setReceipt,cartReady}=useStore()
  const {quote,verified,error,loading,refresh}=useQuote(data)
  const [addresses,setAddresses]=useState<Address[]>([])
  const [submitting,setSubmitting]=useState(false)
  const [recoverable,setRecoverable]=useState(false)
  const lock=useRef(false)
  const request=useRef<string|null>(null)
  const navigate=useNavigate()
  const {register,handleSubmit,setValue,formState:{errors}}=useForm<Contact>({resolver:zodResolver(contactSchema),defaultValues:{full_name:'',phone:'',email:'',address:'',city:'',postal_code:'',notes:''}})
  const uid=session?.user.id
  const storageKey='ff-order-'+(uid||'guest')
  useEffect(()=>{setRecoverable(Boolean(sessionStorage.getItem(storageKey)))},[storageKey])
  useEffect(()=>{
    if(!uid) {setAddresses([]);return}
    if(session?.user.email)setValue('email',session.user.email)
    let active=true
    void requireDb().from('addresses').select('*').eq('user_id',uid).then(({data})=>{if(active&&data)setAddresses(data)})
    return ()=>{active=false}
  },[uid])
  function confirm(receipt:Receipt) {
    sessionStorage.setItem('ff-receipt',JSON.stringify(receipt))
    sessionStorage.removeItem(storageKey)
    setReceipt(receipt)
    clear()
    void navigate('/confirmation',{replace:true})
  }
  async function recover() {
    if(lock.current)return
    const saved=sessionStorage.getItem(storageKey)
    if(!saved)return
    lock.current=true;setSubmitting(true)
    try {
      const key=(JSON.parse(saved) as {key:string}).key
      const receipt=unwrap(await requireDb().rpc('recover_order',{p_request:key})) as Receipt|null
      if(receipt)confirm(receipt)
      else toast.error('No confirmation found. You can submit the order again.')
    } catch(error){toast.error((error as Error).message)}
    finally{lock.current=false;setSubmitting(false)}
  }
  async function order(contact:Contact) {
    if (!verified||lock.current) return
    lock.current=true;setSubmitting(true)
    const fingerprint=JSON.stringify([cartItems(lines),contact.email.trim().toLowerCase(),coupon,quote.total])
    try {
      const persisted=sessionStorage.getItem(storageKey)
      const stored=persisted?JSON.parse(persisted) as {fingerprint:string;key:string}:null
      request.current=stored?.fingerprint===fingerprint?stored.key:crypto.randomUUID()
      sessionStorage.setItem(storageKey,JSON.stringify({fingerprint,key:request.current}))
      setRecoverable(true)
      const receipt=unwrap(await requireDb().rpc('place_order',{p_items:cartItems(lines),p_contact:contact,p_request:request.current,p_expected_total:quote.total,p_code:coupon||null})) as Receipt
      confirm(receipt)
    } catch(error) {
      toast.error((error as Error).message)
      if ((error as Error).message.includes('total changed')) refresh()
    } finally {lock.current=false;setSubmitting(false)}
  }
  return <div className="shell page"><Breadcrumb items={[['Cart','/cart'],['Checkout']]}/><Heading label="YOUR ORDER" title="Checkout"/>
    <OfflineNotice/>
    {recoverable&&<div className="notice">If you already submitted this order, <button type="button" className="text-link" disabled={submitting} onClick={()=>void recover()}>check for your confirmation</button>.</div>}
    {!cartReady?<div className="skeleton-block" role="status" aria-label="Loading cart"/>:lines.length?<div className="checkout-layout"><form className="panel stack" onSubmit={handleSubmit(order)}>
      <h2>Delivery details</h2>{addresses.length>0&&<label>Saved addresses<select defaultValue="" onChange={e=>{
        const address=addresses.find(a=>a.id===e.target.value)
        if(address)for(const key of ['full_name','phone','address','city','postal_code'] as const)setValue(key,address[key],{shouldValidate:true})
      }}><option value="">Enter an address</option>{addresses.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select></label>}
      <div className="form-grid">{contactFields.map(([name,label,autocomplete])=><label key={name}>{label}<input {...register(name)} autoComplete={autocomplete} type={name==='email'?'email':name==='phone'?'tel':'text'} inputMode={name==='postal_code'?'numeric':undefined} aria-invalid={Boolean(errors[name])}/>{errors[name]&&<span className="error-text">{errors[name]?.message}</span>}</label>)}</div>
      <label>Order notes (optional)<textarea {...register('notes')} rows={3}/>{errors.notes&&<span className="error-text">{errors.notes.message}</span>}</label><h2>Payment</h2>
      <div className="notice flex items-center gap-3"><Truck size={21}/> Cash on delivery</div><button className="button" disabled={!verified||submitting}>{submitting?'Placing your order…':'Place order'} <ArrowRight size={17}/></button>
    </form><aside className="summary"><h2>Your order</h2>{lines.map(l=><p key={l.id}>{l.quantity} × {l.name}</p>)}<Totals quote={quote}/>{loading&&<p role="status">Verifying your order total…</p>}{error&&<p className="error-text" role="alert">{error} <Link to="/cart">Review cart</Link></p>}</aside></div>:<Empty title="There’s nothing to check out yet"><Link to="/shop" className="button">Explore the shop</Link></Empty>}
  </div>
}
function Confirmation({data}:{data:PageData}) {
  const {receipt}=useStore()
  const [saved,setSaved]=useState<Receipt|null>(receipt)
  useEffect(()=>{if(!receipt){try{setSaved(JSON.parse(sessionStorage.getItem('ff-receipt')||'null'))}catch{setSaved(null)}}},[receipt])
  const inquiry=saved&&whatsapp(data.settings,'Hello, I have a question about order '+saved.number+'.')
  return <div className="shell page confirmation"><div className="confirmation-icon"><Check size={36}/></div><Heading title={saved?'Thank you for your order':'Order confirmation'}/>
    {saved&&<><p>Your order <strong>{saved.number}</strong> has been placed.</p><p><strong>{price(saved.total)}</strong> due on delivery.</p></>}
    {inquiry&&<p><a className="text-link" href={inquiry}>Ask about this order</a></p>}
    <Link className="button" to="/shop">Continue shopping <ArrowRight size={17}/></Link></div>
}
export default function Commerce({data}:{data:PageData}) {
  if(data.kind==='checkout')return <Checkout data={data}/>
  if(data.kind==='confirmation')return <Confirmation data={data}/>
  return <Cart data={data}/>
}

