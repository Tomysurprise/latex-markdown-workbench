import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import 'katex/dist/katex.min.css'
import './app/theme.css'

createRoot(document.getElementById('root')!).render(<App />)
