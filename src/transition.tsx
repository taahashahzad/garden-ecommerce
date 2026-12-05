import { useEffect,useLayoutEffect,useRef,useState } from 'react'
import { useLocation,type Location } from 'react-router-dom'
import { useReducedMotion } from 'framer-motion'
import type { PageData } from './data'
import { blankPage,routeKind } from './data'
import { loadView,type PageView } from './views'
import { paintViewport } from './viewportSnapshot'
import type { GlassSnapshot } from './GlassShatterTransition'
import { prepareGlassSound } from './glassSound'

export type Frame={location:Location;data:PageData;View:PageView}

type Point=[number,number]
const useCommit=import.meta.env.SSR?useEffect:useLayoutEffect

function capture(x:number,y:number,key:string):GlassSnapshot {
  const width=window.innerWidth,height=window.innerHeight
  const fallback={image:null,width,height,x,y,key}
  const scene=document.getElementById('store-scene')
  if (!scene) return fallback
  try {
    return {...fallback,image:paintViewport(scene,width,height)}
  } catch {return fallback}
}

export function useRouteTransition(initial:Frame) {
  const location=useLocation()
  const [frame,setFrame]=useState(initial)
  const [snapshot,setSnapshot]=useState<GlassSnapshot|null>(null)
  const [pending,setPending]=useState(false)
  const reduced=useReducedMotion()
  const point=useRef<{ position: Point; time: number }|undefined>(undefined)
  const previousKey=useRef(initial.location.key)
  const displayed=useRef(initial)
  const latest=useRef(location)
  latest.current=location
  useEffect(()=>{
    const notePoint=(event:MouseEvent)=>{
      point.current=event.detail>0?{position:[event.clientX,event.clientY],time:performance.now()}:undefined
      if(event.isTrusted && event.button===0) prepareGlassSound()
    }
    document.addEventListener('click',notePoint,true)
    return()=>document.removeEventListener('click',notePoint,true)
  },[])
  useEffect(()=>{
    if(previousKey.current===location.key) return
    const old=displayed.current
    const kind=routeKind(location.pathname)
    const prior=routeKind(old.location.pathname)
    const major=location.pathname!==old.location.pathname
    const shatter=major&&kind!=='admin'&&prior!=='admin'&&!reduced&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const click=point.current
    const xy=click&&performance.now()-click.time<400?click.position:[window.innerWidth*.55,window.innerHeight*.44]
    point.current=undefined
    setPending(true)
    setSnapshot(null)
    const abort=new AbortController()
    const full=location.pathname+location.search
    async function work() {
      const view=loadView(kind)
      const data=kind==='admin'||kind==='account'||kind==='confirmation'?Promise.resolve({...blankPage(kind),settings:old.data.settings}):
        fetch('/_page?url='+encodeURIComponent(full),{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(10000)])}).then(response=>{
          if(!response.ok) throw new Error('Page request failed')
          return response.json() as Promise<PageData>
        })
      let next:Frame
      try {const [View,result]=await Promise.all([view,data]);next={location,data:result,View}}
      catch {
        if(abort.signal.aborted) return
        next={location,data:{...blankPage(kind),settings:old.data.settings,status:503,error:'We couldn’t load this page. Please try again.'},View:old.View}
      }
      if(abort.signal.aborted||latest.current.key!==location.key) return
      const glass=shatter&&next.data.status<500?capture(xy[0],xy[1],location.key):null
      previousKey.current=location.key
      displayed.current=next
      setSnapshot(glass)
      setFrame(next)
      setPending(false)
    }
    void work()
    return ()=>abort.abort()
  },[location,reduced])
  const first=useRef(true)
  useCommit(()=>{
    if(first.current){first.current=false;return}
    const anchor=frame.location.hash.slice(1)
    const target=anchor&&document.getElementById(anchor)
    if(target)target.scrollIntoView()
    else if(frame.location.pathname!==initial.location.pathname||!frame.location.search)window.scrollTo(0,0)
    if(!anchor)document.getElementById('main-content')?.focus({preventScroll:true})
  },[frame])
  return {frame,snapshot,pending,finish:(key:string)=>setSnapshot(old=>old?.key===key?null:old)}
}
