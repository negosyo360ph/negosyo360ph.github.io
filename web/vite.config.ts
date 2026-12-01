import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import { readFileSync } from 'node:fs'

// Free, dependency-less offline engine: after each build we write sw.js
// with the exact list of built files so the whole app is cached for offline use.
function offlineServiceWorker(): Plugin {
  return {
    name: 'n360-offline-sw',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'))
      const publicFiles = ['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'donate/gcash-20.jpg', 'donate/gcash-50.jpg', 'donate/gcash-100.jpg']
      const precache = ['./', ...files.map((f) => './' + f), ...publicFiles.map((f) => './' + f)]
      const version = Date.now().toString(36)
      const template = readFileSync('src/sw-template.js', 'utf8')
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template
          .replace('__VERSION__', version)
          .replace('__PRECACHE__', JSON.stringify([...new Set(precache)])),
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), offlineServiceWorker()],
  build: { chunkSizeWarningLimit: 1200 },
})
