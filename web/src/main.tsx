import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { registerServiceWorker } from './lib/pwa'
import { requestPersistentStorage } from './db'

// Refuse to run inside another website's frame (protects against click-jacking tricks).
if (window.top !== window.self) {
  document.body.textContent = 'For your security, open Negosyo360 directly at negosyo360ph.github.io/app'
  throw new Error('Framed')
}

registerServiceWorker()
requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
