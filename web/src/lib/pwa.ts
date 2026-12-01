import { useEffect, useState } from 'react'

/** Offline engine wiring: registers our own service worker and exposes install + update state. */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let waitingWorker: ServiceWorker | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

export function registerServiceWorker() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    notify()
  })
  // The Android app already ships every file inside the APK, so it needs no service worker.
  if (!('serviceWorker' in navigator) || import.meta.env.DEV || isAndroidApp()) return
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' })
      const track = (w: ServiceWorker | null) => {
        if (!w) return
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorker = w
            notify()
          }
        })
      }
      if (reg.waiting && navigator.serviceWorker.controller) {
        waitingWorker = reg.waiting
        notify()
      }
      reg.addEventListener('updatefound', () => track(reg.installing))
      // Check for a new version whenever the app comes back online or to the foreground.
      window.addEventListener('online', () => reg.update())
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update())
    } catch (err) {
      console.warn('Offline mode unavailable:', err)
    }
    let reloading = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return
      reloading = true
      location.reload()
    })
  })
}

export const isAndroidApp = () => 'N360Android' in window

export const isStandalone = () =>
  isAndroidApp() ||
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)

export function usePwa() {
  const [, force] = useState(0)
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const l = () => force((n) => n + 1)
    listeners.add(l)
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      listeners.delete(l)
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return {
    online,
    installed: isStandalone(),
    canInstall: !!deferredPrompt,
    updateReady: !!waitingWorker,
    async install() {
      if (!deferredPrompt) return false
      await deferredPrompt.prompt()
      const { outcome } = await deferredPrompt.userChoice
      deferredPrompt = null
      notify()
      return outcome === 'accepted'
    },
    applyUpdate() {
      waitingWorker?.postMessage('SKIP_WAITING')
    },
  }
}
