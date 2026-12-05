import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const configured = Boolean(url && key)
const makeClient = (server: boolean) => {
  const request: typeof fetch = (input, options) => {
    const timeout = AbortSignal.timeout(8000)
    const signal = options?.signal ? AbortSignal.any([timeout, options.signal]) : timeout
    return fetch(input, { ...options, signal })
  }
  return configured ? createClient(url!,key!, { global: { fetch: request }, auth: { persistSession: !server, autoRefreshToken: !server, detectSessionInUrl: !server } }) : null
}
export const db = makeClient(import.meta.env.SSR)
export const publicDb = import.meta.env.SSR ? db : null

export function unwrap<T extends { data: unknown; error: { message: string } | null }>(result: T): Extract<T, {error:null}> extends never ? T['data'] : Extract<T,{error:null}>['data'] {
  if (result.error) throw new Error(result.error.message)
  return result.data as never
}
export function requireDb() {
  if (!db) throw new Error('The store is awaiting its Supabase connection.')
  return db
}
export const slugify = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
export const price = (amount: number) => 'Rs. ' + new Intl.NumberFormat('en-PK', {maximumFractionDigits: 2}).format(amount)
export const dateLabel = (value: string) => new Intl.DateTimeFormat('en-PK',{dateStyle:'medium',timeZone:'Asia/Karachi'}).format(new Date(value))
export const safeLink = (value?: string | null) => value && /^https?:\/\//i.test(value) ? value : undefined
export function media(bucket: string,path?: string | null) {
  if (!path) return undefined
  if (/^\/images\/[a-z0-9.-]+$/i.test(path)) return path
  return db?.storage.from(bucket).getPublicUrl(path).data.publicUrl
}
export const reviewColumns = 'id,product_id,display_name,rating,body,approved,created_at,updated_at'

