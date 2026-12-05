import { hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './app'
import { loadView } from './views'
import type { PageData } from './data'
import './styles.css'

const payload=JSON.parse(document.getElementById('page-data')!.textContent!) as PageData
const View=await loadView(payload.kind)
hydrateRoot(document.getElementById('root')!,<BrowserRouter><App data={payload} View={View}/></BrowserRouter>)
