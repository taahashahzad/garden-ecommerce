import { createContext,useContext,useEffect,useRef,useState,type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { toast } from 'sonner'
import { db,requireDb,unwrap } from './lib'
import { productSelect,type Product,type Settings } from './data'

export type CartLine = {id:string;slug:string;name:string;quantity:number;stock:number;unit:number;image?:string;alt?:string}
export type Quote = {subtotal:number;discount:number;shipping:number;total:number;currency:string}
export type Receipt = {number:string;total:number;currency:string}
type Store = {
  session:Session|null; authReady:boolean; admin:boolean; adminReady:boolean; cartReady:boolean;
  lines:CartLine[]; add:(p:Product,n?:number)=>boolean; update:(id:string,n:number)=>void;
  clear:()=>void; coupon:string; setCoupon:(s:string)=>void; receipt:Receipt|null; setReceipt:(r:Receipt)=>void;
}
const State=createContext<Store|null>(null)
export const useStore=()=>useContext(State)!
export const cartItems=(lines:CartLine[])=>lines.map(line=>({product_id:line.id,quantity:line.quantity}))
const readCart=(key:string):CartLine[]=>{
  try {
    const value:unknown=JSON.parse(localStorage.getItem(key)||'[]')
    return Array.isArray(value)?value.filter(x=>typeof x?.id==='string'&&typeof x?.name==='string'&&Number.isInteger(x?.quantity)&&x.quantity>=1&&x.quantity<=99).slice(0,40):[]
  } catch {return []}
}
const toLine=(p:Product,n:number):CartLine=>{
  const img=[...p.product_images].sort((a,b)=>a.position-b.position)[0]
  return {id:p.id,slug:p.slug,name:p.name,quantity:n,stock:p.stock,unit:p.sale_price??p.price,image:img?.path,alt:img?.alt}
}
const guest='field-fern-cart'
export function StoreProvider({children}:{children:ReactNode}) {
  const [session,setSession]=useState<Session|null>(null)
  const [authReady,setReady]=useState(false)
  const [access,setAccess]=useState<{uid:string;admin:boolean}>()
  const [lines,setLines]=useState<CartLine[]>([])
  const [storageKey,setStorageKey]=useState('')
  const [coupon,setCoupon]=useState('')
  const [receipt,setReceipt]=useState<Receipt|null>(null)
  const currentLines=useRef(lines)
  const saved=useRef('')
  const previousUser=useRef<string|undefined>(undefined)
  const uid=session?.user.id
  useEffect(()=>{
    if (!db) {setReady(true);return}
    const {data}=db.auth.onAuthStateChange((_,next)=>{setSession(next);setReady(true)})
    return ()=>data.subscription.unsubscribe()
  },[])
  useEffect(()=>{
    let active=true
    if (uid&&db) void db.from('profiles').select('role').eq('id',uid).maybeSingle().then(result=>{
      if (active) setAccess({uid,admin:result.data?.role==='admin'})
    })
    return ()=>{active=false}
  },[uid])
  useEffect(()=>{
    if (!authReady) return
    let active=true
    const key=uid?guest+'-'+uid:guest
    const previous=previousUser.current
    previousUser.current=uid
    const local=readCart(key)
    const guestLines=uid&&!previous?readCart(guest):[]
    const merge=(base:CartLine[])=>{
      const merged=new Map(base.map(line=>[line.id,line]))
      for(const line of guestLines) {
        const same=merged.get(line.id)
        merged.set(line.id,{...line,quantity:Math.min(99,line.stock,(same?.quantity||0)+line.quantity)})
      }
      return [...merged.values()].filter(line=>line.quantity>0).slice(0,40)
    }
    const commit=(base:CartLine[])=>{
      if (!active) return
      const next=merge(base)
      saved.current=JSON.stringify(cartItems(base))
      currentLines.current=next
      setLines(next);setStorageKey(key)
      if (guestLines.length) localStorage.removeItem(guest)
    }
    if (!uid||!db) {commit(local);return}
    setStorageKey('')
    setLines([]);currentLines.current=[]
    const client=db
    void (async()=>{
      try {
        const cart=unwrap(await client.from('carts').select('id,cart_items(quantity,products('+productSelect+'))')
          .eq('user_id',uid).maybeSingle())
        const remote=(cart as unknown as {cart_items:{quantity:number;products:Product|null}[]}|null)?.cart_items.flatMap(row=>row.products?[toLine(row.products,row.quantity)]:[])||[]
        const dirty=localStorage.getItem(key+'-pending')==='1'
        commit(dirty?local:remote)
        if(dirty) saved.current='pending'
      } catch {
        commit(local)
        toast.error('Cart sync is unavailable. This device will keep your cart.')
      }
    })()
    return ()=>{active=false}
  },[authReady,uid])
  const queue=useRef<Promise<unknown>>(Promise.resolve())
  useEffect(()=>{
    if (!storageKey) return
    localStorage.setItem(storageKey,JSON.stringify(lines))
    const items=cartItems(lines)
    const serialized=JSON.stringify(items)
    if (!db||!uid||storageKey!==guest+'-'+uid||saved.current===serialized) return
    const client=db
    localStorage.setItem(storageKey+'-pending','1')
    queue.current=queue.current.catch(()=>{}).then(async()=>{
      if (previousUser.current!==uid) return
      unwrap(await client.rpc('save_cart',{p_items:items,p_owner:uid}))
      if (previousUser.current===uid) saved.current=serialized
      if (JSON.stringify(cartItems(readCart(storageKey)))===serialized) localStorage.removeItem(storageKey+'-pending')
    }).catch(()=>toast.error('Cart sync failed. Your cart is saved on this device.'))
  },[lines,storageKey,uid])
  function write(next:CartLine[]) {
    currentLines.current=next
    setLines(next)
  }
  function add(product:Product,n=1) {
    if (!storageKey) {toast.error('Your cart is loading. Please try again.');return false}
    const before=currentLines.current
    const current=before.find(line=>line.id===product.id)?.quantity||0
    const quantity=current+n
    if (quantity>Math.min(99,product.stock)||(!current&&before.length>=40)) {
      toast.error('This quantity cannot be added to your cart.')
      return false
    }
    write(current?before.map(line=>line.id===product.id?toLine(product,quantity):line):[...before,toLine(product,quantity)])
    toast.success('Added to your cart')
    return true
  }
  function update(id:string,n:number) {
    const before=currentLines.current
    write(n<1?before.filter(line=>line.id!==id):before.map(line=>line.id===id?{...line,quantity:Math.min(n,Math.max(line.quantity,line.stock),99)}:line))
  }
  const adminReady=authReady&&(!uid||access?.uid===uid)
  const admin=Boolean(uid&&access?.uid===uid&&access.admin)
  const cartReady=storageKey===(uid?guest+'-'+uid:guest)
  return <State.Provider value={{session,authReady,admin,adminReady,cartReady,lines,add,update,clear:()=>{write([]);setCoupon('')},coupon,setCoupon,receipt,setReceipt}}>{children}</State.Provider>
}
export async function quoteCart(lines:CartLine[],code:string) {
  return unwrap(await requireDb().rpc('checkout_quote',{p_items:cartItems(lines),p_code:code||null})) as Quote
}
export function estimatedQuote(lines:CartLine[],settings:Settings):Quote {
  const subtotal=lines.reduce((sum,line)=>sum+line.unit*line.quantity,0)
  const shipping=lines.length&&!(settings.free_shipping&&subtotal>=settings.free_shipping)?settings.shipping:0
  return {subtotal,discount:0,shipping,total:subtotal+shipping,currency:'PKR'}
}

