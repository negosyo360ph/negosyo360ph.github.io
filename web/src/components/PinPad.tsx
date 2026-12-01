import { Delete } from 'lucide-react'
import { useEffect } from 'react'

export function PinDots({ length, filled, error }: { length: number; filled: number; error?: boolean }) {
  return (
    <div className={`flex justify-center gap-3 ${error ? 'animate-[shake_.3s]' : ''}`}>
      {Array.from({ length }, (_, i) => (
        <span key={i} className={`h-3.5 w-3.5 rounded-full border-2 ${error ? 'border-red-500 bg-red-500' : i < filled ? 'border-brand-700 bg-brand-700' : 'border-slate-300'}`} />
      ))}
    </div>
  )
}

export function PinPad({ value, onChange, max = 6, disabled }: { value: string; onChange: (v: string) => void; max?: number; disabled?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (disabled) return
      if (/^\d$/.test(e.key) && value.length < max) onChange(value + e.key)
      else if (e.key === 'Backspace') onChange(value.slice(0, -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [value, onChange, max, disabled])

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del']
  return (
    <div className="mx-auto grid w-full max-w-[260px] grid-cols-3 gap-3">
      {keys.map((k, i) =>
        k === '' ? <span key={i} /> : (
          <button
            key={i}
            type="button"
            disabled={disabled}
            aria-label={k === 'del' ? 'Delete' : k}
            onClick={() => (k === 'del' ? onChange(value.slice(0, -1)) : value.length < max && onChange(value + k))}
            className="grid h-16 place-items-center rounded-2xl bg-white text-2xl font-semibold text-slate-800 shadow-sm ring-1 ring-slate-200 transition active:scale-95 active:bg-brand-50"
          >
            {k === 'del' ? <Delete size={22} /> : k}
          </button>
        ),
      )}
    </div>
  )
}
