import type { ComponentType } from 'react'
import type { PageData } from './data'

export type PageView=ComponentType<{data:PageData}>
export async function loadView(kind:string):Promise<PageView> {
  if(kind==='admin')return (await import('./pages/admin')).default
  if(kind==='account')return (await import('./pages/account')).default
  if(['cart','checkout','confirmation'].includes(kind))return (await import('./pages/checkout')).default
  if(['shop','category','product'].includes(kind))return (await import('./pages/catalog')).default
  if(['blog','post'].includes(kind))return (await import('./pages/blog')).default
  return (await import('./pages/home')).default
}
