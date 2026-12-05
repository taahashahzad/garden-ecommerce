import { useEffect,useState,type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ImagePlus,Plus } from 'lucide-react'
import { toast } from 'sonner'
import { media,requireDb,unwrap } from '../lib'

export type Row=Record<string,any>
export type Column={label:string;value:(row:Row)=>ReactNode}
export const orderStates=['pending','confirmed','processing','shipped','delivered','cancelled']
export const paymentStates=['unpaid','paid','refunded']
export const adminSize=20
export function useLoad<T>(load:()=>Promise<T>,deps:unknown[]=[]){
  const [data,setData]=useState<T>()
  const [error,setError]=useState('')
  const [version,setVersion]=useState(0)
  useEffect(()=>{
    let active=true
    setData(undefined);setError('')
    void load().then(value=>{if(active)setData(value)}).catch(error=>{if(active)setError(error.message)})
    return()=>{active=false}
  },[version,...deps])
  return {data,error,reload:()=>setVersion(v=>v+1)}
}
export async function uploadImage(bucket:string,file:File) {
  const extensions:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif'}
  const ext=extensions[file.type]
  if(!ext||file.size===0||file.size>5*1024*1024)throw new Error('Choose a JPEG, PNG, WebP, or AVIF image up to 5 MB.')
  const bitmap=await createImageBitmap(file)
  const supported=bitmap.width>0&&bitmap.height>0&&bitmap.width<=8000&&bitmap.height<=8000
  bitmap.close()
  if(!supported)throw new Error('Image dimensions must be within 8,000 × 8,000 pixels.')
  const path=crypto.randomUUID()+'.'+ext
  unwrap(await requireDb().storage.from(bucket).upload(path,file,{contentType:file.type,cacheControl:'31536000'}))
  return path
}
export async function deleteImage(bucket:string,path:string) {
  if(path.startsWith('/'))return
  unwrap(await requireDb().storage.from(bucket).remove([path]))
}
export function MediaField({bucket,value,onChange,label='Image',onDelete}:{bucket:string;value:string|null;onChange:(value:string|null)=>void;label?:string;onDelete?:(path:string)=>void}) {
  const [busy,setBusy]=useState(false)
  return <div className="stack">
    {value&&<img className="asset-preview" src={media(bucket,value)} alt={label+' preview'}/>}
    <label>{label}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy} onChange={async e=>{
      const file=e.currentTarget.files?.[0]
      e.currentTarget.value=''
      if(!file)return
      setBusy(true)
      try {const next=await uploadImage(bucket,file);if(value)onDelete?.(value);onChange(next)}
      catch(error){toast.error((error as Error).message)}finally{setBusy(false)}
    }}/></label>
    {busy&&<span role="status">Uploading image…</span>}
    {value&&<button type="button" className="text-link danger" onClick={()=>{onDelete?.(value);onChange(null)}}>Remove image</button>}
  </div>
}
export function Table({rows,columns}:{rows:Row[];columns:Column[]}) {
  if(!rows.length)return <p className="notice">No matching records.</p>
  return <div className="table-scroll"><table className="admin-table"><thead><tr>{columns.map(c=><th key={c.label} scope="col">{c.label}</th>)}</tr></thead>
    <tbody>{rows.map(row=><tr key={row.id}>{columns.map(c=><td key={c.label}>{c.value(row)}</td>)}</tr>)}</tbody></table></div>
}
export function Wait({error}:{error:string}) {
  return error?<p role="alert" className="error-text">{error}</p>:<div className="skeleton-block" role="status" aria-label="Loading records"/>
}
export function Pager({page,count,change}:{page:number;count:number;change:(page:number)=>void}) {
  const last=Math.max(1,Math.ceil(count/adminSize))
  if(last===1&&page===1)return null
  return <div className="action-row"><button className="button secondary" disabled={page===1} onClick={()=>change(page-1)}>Previous</button><span>Page {page} of {last}</span><button className="button secondary" disabled={page>=last} onClick={()=>change(page+1)}>Next</button></div>
}
export function AddLink({to,label}:{to:string;label:string}) {
  return <Link className="button" to={to}><Plus size={17}/> {label}</Link>
}
export function safeSearch(value:string){return value.replace(/[%,_()*\\]/g,' ').trim().slice(0,90)}
export function Back({to,label='Back to list'}:{to:string;label?:string}) {
  return <Link className="text-link" to={to}>← {label}</Link>
}
export function CheckField({label,name,checked}:{label:string;name:string;checked:boolean}) {
  return <label className="checkbox"><input type="checkbox" name={name} defaultChecked={checked}/> {label}</label>
}
export function LineField({label,name,value='',required=false,type='text',maxLength=180}:{label:string;name:string;value?:string|number|null;required?:boolean;type?:string;maxLength?:number}) {
  return <label>{label}<input type={type} name={name} defaultValue={value??''} required={required} maxLength={maxLength} min={type==='number'?0:undefined} step={type==='number'?'any':undefined}/></label>
}
export function TextField({label,name,value='',rows=3,maxLength=4000}:{label:string;name:string;value?:string|null;rows?:number;maxLength?:number}) {
  return <label>{label}<textarea name={name} rows={rows} defaultValue={value??''} maxLength={maxLength}/></label>
}
export function ImageAdd({onFiles}:{onFiles:(files:File[])=>void}) {
  return <label><span className="action-row"><ImagePlus size={17}/> Add product photographs</span><input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>{onFiles(Array.from(e.currentTarget.files||[]));e.currentTarget.value=''}}/></label>
}
export async function cleanup(bucket:string,paths:string[]) {
  for(const path of new Set(paths)) {
    try {await deleteImage(bucket,path)}
    catch {toast.error('Saved successfully. A removed file still needs to be deleted from Storage.')}
  }
}

