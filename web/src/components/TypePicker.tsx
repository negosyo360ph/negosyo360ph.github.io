import { Check } from 'lucide-react'
import { BUSINESS_TYPES, CATEGORIES } from '../lib/businessTypes'

/** Business type cards, grouped by category. One system for all — the choice only sets defaults. */
export function TypePicker({ value, onChange, custom, onCustom }: { value: string; onChange: (id: string) => void; custom: string; onCustom: (v: string) => void }) {
  return (
    <div className="space-y-4">
      {CATEGORIES.map((cat) => {
        const types = BUSINESS_TYPES.filter((t) => t.category === cat.id)
        if (!types.length) return null
        return (
          <section key={cat.id}>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{cat.label}</h3>
            <div className="grid grid-cols-2 gap-2">
              {types.map((t) => {
                const on = value === t.id
                const Icon = t.icon
                return (
                  <button key={t.id} type="button" onClick={() => onChange(t.id)} aria-pressed={on}
                    className={`relative flex items-center gap-2.5 rounded-xl border p-3 text-left text-sm font-medium transition ${on ? 'border-brand-600 bg-brand-50 text-brand-900 ring-2 ring-brand-100' : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300'}`}>
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${on ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600'}`}><Icon size={18} /></span>
                    <span className="leading-tight">{t.label}</span>
                    {on && <Check size={16} className="absolute right-2 top-2 text-brand-700" />}
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
      {value === 'other' && (
        <div>
          <label className="label" htmlFor="tp-custom">What kind of business is it?</label>
          <input id="tp-custom" className="input" placeholder="e.g. Pet supplies, Rice retailer, Tutorial center" value={custom} onChange={(e) => onCustom(e.target.value)} autoFocus />
        </div>
      )}
    </div>
  )
}
