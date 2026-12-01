import { useEffect, useRef, useState } from 'react'
import { ScanLine } from 'lucide-react'
import { Modal } from './ui'

/** Camera barcode scanner using the browser's built-in BarcodeDetector (free, no library, works offline). */

type Detector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
type DetectorCtor = new (opts: { formats: string[] }) => Detector

export const scannerSupported = () => 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia

export function ScanButton({ onScan, label = 'Scan' }: { onScan: (code: string) => void; label?: string }) {
  const [open, setOpen] = useState(false)
  if (!scannerSupported()) return null
  return (
    <>
      <button type="button" className="btn-ghost shrink-0 px-3" onClick={() => setOpen(true)} aria-label="Scan barcode"><ScanLine size={18} /> <span className="hidden sm:inline">{label}</span></button>
      {open && <ScannerModal onClose={() => setOpen(false)} onScan={(c) => { setOpen(false); onScan(c) }} />}
    </>
  )
}

function ScannerModal({ onClose, onScan }: { onClose: () => void; onScan: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let stream: MediaStream | null = null
    let stop = false
    ;(async () => {
      try {
        const Ctor = (window as unknown as { BarcodeDetector: DetectorCtor }).BarcodeDetector
        const detector = new Ctor({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'] })
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (stop || !video.current) return
        video.current.srcObject = stream
        await video.current.play()
        const loop = async () => {
          if (stop || !video.current) return
          try {
            const codes = await detector.detect(video.current)
            if (codes[0]?.rawValue) {
              navigator.vibrate?.(60)
              return onScan(codes[0].rawValue)
            }
          } catch { /* frame not ready */ }
          setTimeout(loop, 180)
        }
        loop()
      } catch {
        setError('Could not open the camera. Allow camera access, or type the barcode instead.')
      }
    })()
    return () => {
      stop = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [onScan])

  return (
    <Modal open onClose={onClose} title="Scan barcode">
      {error ? <p className="text-sm text-red-600">{error}</p> : (
        <div className="relative overflow-hidden rounded-xl bg-black">
          <video ref={video} className="aspect-[4/3] w-full object-cover" playsInline muted />
          <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-red-500/80 shadow-[0_0_12px_red]" />
        </div>
      )}
      <p className="mt-3 text-center text-sm text-slate-500">Point the camera at the barcode.</p>
    </Modal>
  )
}
