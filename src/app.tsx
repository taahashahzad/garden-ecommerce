import { Component,type ReactNode } from 'react'
import { Link,Route,Routes,useLocation } from 'react-router-dom'
import { Toaster } from 'sonner'
import { Header,Footer,Empty } from './ui'
import { type PageData } from './data'
import { type PageView } from './views'
import { useRouteTransition } from './transition'
import { GlassShatterTransition } from './GlassShatterTransition'
import { StoreProvider } from './state'
import { applyHead } from './seo'
import { useEffect } from 'react'

class ErrorBoundary extends Component<{children:ReactNode},{error:boolean}> {
  state={error:false}
  static getDerivedStateFromError(){return {error:true}}
  render(){return this.state.error?<Empty title="Something went wrong"><a href="/" className="button">Return home</a></Empty>:this.props.children}
}

function DocumentView({data,View}:{data:PageData;View:PageView}) {
  if(data.status>=500)return <Empty title={data.error||'This page is unavailable'}><button className="button" onClick={()=>location.reload()}>Reload page</button></Empty>
  if(data.status===404)return <Empty title="That page couldn’t be found"><Link to="/" className="button">Return home</Link></Empty>
  return <View data={data}/>
}
export function App({data,View}:{data:PageData;View:PageView}) {
  return <StoreProvider><Scene data={data} View={View}/><Toaster richColors position="bottom-center" closeButton/></StoreProvider>
}
function Scene({data,View}:{data:PageData;View:PageView}) {
  const location=useLocation()
  const {frame,snapshot,pending,finish}=useRouteTransition({location,data,View})
  const admin=frame.data.kind==='admin'
  useEffect(()=>{applyHead(frame.data,frame.location.pathname,frame.location.search)},[frame])
  return <>
    <div id="store-scene">
      <a className="skip-link" href="#main-content">Skip to content</a>
      {!admin&&<Header settings={frame.data.settings}/>}
      <main id="main-content" tabIndex={-1} aria-busy={pending}>
        <ErrorBoundary key={frame.location.pathname}>
          <Routes location={frame.location}><Route path="*" element={<DocumentView data={frame.data} View={frame.View}/>}/></Routes>
        </ErrorBoundary>
      </main>
      {!admin&&<Footer data={frame.data}/>}
    </div>
    {pending&&<div className="navigation-progress" aria-label="Loading page" role="progressbar"/>}
    {snapshot&&<GlassShatterTransition snapshot={snapshot} key={snapshot.key} onDone={finish}/>}
  </>
}

