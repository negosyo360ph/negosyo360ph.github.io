import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Database, FileUp, Lock, ShieldCheck, Sparkles, Store, WifiOff } from 'lucide-react'
import { db, setSetting, type User } from '../db'
import { createUser, isValidPin } from '../lib/auth'
import type { Business } from '../lib/session'
import { defaultModules, getType } from '../lib/businessTypes'
import { TypePicker } from '../components/TypePicker'
import { loadSampleData } from '../lib/seed'
import { parseBackup, restoreBackup, summarize, type BackupFile } from '../lib/backup'
import { Logo, Modal } from '../components/ui'

export default function Onboarding({ onDone }: { onDone: (u: User) => void }) {
  const [step, setStep] = useState(0)
  const [biz, setBiz] = useState({ name: '', typeId: '', custom: '', address: '', phone: '' })
  const [owner, setOwner] = useState('')
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [restore, setRestore] = useState<BackupFile | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const next = () => {
    setError('')
    if (step === 1 && !biz.typeId) return setError('Choose your business type.')
    if (step === 1 && biz.typeId === 'other' && biz.custom.trim().length < 2) return setError('Tell us what kind of business it is.')
    if (step === 2 && biz.name.trim().length < 2) return setError('Enter your business name.')
    if (step === 3) {
      if (owner.trim().length < 2) return setError('Enter your name.')
      if (!isValidPin(pin)) return setError('Your PIN must be 4 to 6 numbers.')
      if (pin !== pin2) return setError('The two PINs do not match.')
    }
    setStep(step + 1)
  }

  const finish = async (withSample: boolean) => {
    setBusy(true)
    const type = biz.typeId === 'other' ? biz.custom.trim() : getType(biz.typeId).label
    const business: Business = { name: biz.name.trim(), ownerName: owner.trim(), type, typeId: biz.typeId, address: biz.address.trim(), phone: biz.phone.trim(), createdAt: new Date().toISOString() }
    await setSetting('business', business)
    await setSetting('modules', defaultModules(biz.typeId))
    const id = await createUser(owner, 'owner', pin)
    if (withSample) await loadSampleData()
    onDone((await db.users.get(id))!)
  }

  const pickFile = async (f?: File) => {
    if (!f) return
    try {
      setRestore(parseBackup(await f.text()))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const doRestore = async () => {
    if (!restore) return
    setBusy(true)
    await restoreBackup(restore)
    location.reload()
  }

  return (
    <div className="min-h-full bg-gradient-to-b from-brand-50 via-white to-sky-50 px-4 py-8">
      <div className="mx-auto max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <Logo size={44} />
          <div>
            <p className="text-lg font-bold text-slate-900">Negosyo360</p>
            <p className="text-xs text-slate-500">Your business. Your numbers. Your growth.</p>
          </div>
        </div>

        {step > 0 && (
          <div className="mb-4 flex gap-1.5" aria-hidden>
            {[1, 2, 3, 4].map((s) => <span key={s} className={`h-1.5 flex-1 rounded-full ${s <= step ? 'bg-brand-600' : 'bg-slate-200'}`} />)}
          </div>
        )}

        <div className="card p-5">
          {step === 0 && (
            <>
              <h1 className="text-2xl font-bold text-slate-900">Welcome! 👋</h1>
              <p className="mt-2 text-slate-600">Set up your store in under a minute. Negosyo360 is completely free — no account, no subscription, no internet needed after install.</p>
              <ul className="mt-5 space-y-3 text-sm">
                <li className="flex gap-3"><WifiOff className="mt-0.5 shrink-0 text-brand-700" size={18} /> Works offline once installed on your phone or laptop.</li>
                <li className="flex gap-3"><Database className="mt-0.5 shrink-0 text-brand-700" size={18} /> Your data stays on this device. Nobody else sees it.</li>
                <li className="flex gap-3"><ShieldCheck className="mt-0.5 shrink-0 text-brand-700" size={18} /> Protected by your own PIN. Back up to a file anytime.</li>
              </ul>
              <button className="btn-primary mt-6 w-full" onClick={() => setStep(1)}>Get started <ArrowRight size={18} /></button>
              <button className="btn-ghost mt-2 w-full" onClick={() => fileRef.current?.click()}><FileUp size={18} /> Restore from a backup file</button>
              <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
            </>
          )}

          {step === 1 && (
            <>
              <h2 className="text-xl font-bold">Set up your business</h2>
              <p className="mt-1 text-sm text-slate-500">Choose your business type to personalize your Negosyo360 experience.</p>
              <p className="mb-4 mt-1 text-xs text-slate-400">Every business gets the same full app. This only sets your starting modules, and you can change it anytime in Settings.</p>
              <TypePicker value={biz.typeId} onChange={(typeId) => setBiz({ ...biz, typeId })} custom={biz.custom} onCustom={(custom) => setBiz({ ...biz, custom })} />
            </>
          )}

          {step === 2 && (
            <>
              <h2 className="flex items-center gap-2 text-xl font-bold"><Store size={22} className="text-brand-700" /> Business details</h2>
              <div className="mt-4 space-y-4">
                <div><label className="label" htmlFor="bn">Business name</label><input id="bn" className="input" placeholder="e.g. Liwanag Sari-Sari Store" value={biz.name} onChange={(e) => setBiz({ ...biz, name: e.target.value })} autoFocus /></div>
                
                <div><label className="label" htmlFor="ba">Address <span className="font-normal text-slate-400">(optional, shown on receipts)</span></label><input id="ba" className="input" placeholder="Barangay, City" value={biz.address} onChange={(e) => setBiz({ ...biz, address: e.target.value })} /></div>
                <div><label className="label" htmlFor="bp">Contact number <span className="font-normal text-slate-400">(optional)</span></label><input id="bp" className="input" inputMode="tel" placeholder="09XX XXX XXXX" value={biz.phone} onChange={(e) => setBiz({ ...biz, phone: e.target.value })} /></div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h2 className="flex items-center gap-2 text-xl font-bold"><Lock size={22} className="text-brand-700" /> Owner account</h2>
              <p className="mt-1 text-sm text-slate-500">You'll use this PIN to open the app. You can add cashier accounts later.</p>
              <div className="mt-4 space-y-4">
                <div><label className="label" htmlFor="on">Your name</label><input id="on" className="input" placeholder="e.g. Jessie" value={owner} onChange={(e) => setOwner(e.target.value)} autoFocus /></div>
                <div><label className="label" htmlFor="p1">Create a 4–6 digit PIN</label><input id="p1" className="input tracking-[.5em]" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} /></div>
                <div><label className="label" htmlFor="p2">Enter the PIN again</label><input id="p2" className="input tracking-[.5em]" type="password" inputMode="numeric" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} /></div>
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Remember this PIN. There's no online "forgot PIN" because nothing is stored on a server.</p>
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <h2 className="text-xl font-bold">How do you want to start?</h2>
              <div className="mt-4 grid gap-3">
                <button disabled={busy} onClick={() => finish(false)} className="rounded-2xl border-2 border-brand-600 bg-brand-50 p-4 text-left transition hover:bg-brand-100">
                  <p className="font-semibold text-brand-800">Start fresh</p>
                  <p className="text-sm text-slate-600">An empty store, ready for your own products and sales.</p>
                </button>
                <button disabled={busy} onClick={() => finish(true)} className="rounded-2xl border border-slate-200 p-4 text-left transition hover:bg-slate-50">
                  <p className="flex items-center gap-2 font-semibold text-slate-800"><Sparkles size={16} className="text-amber-500" /> Explore with sample data</p>
                  <p className="text-sm text-slate-600">30 days of sample sari-sari store sales, so you can see how everything works. You can clear it later in Settings.</p>
                </button>
              </div>
              {busy && <p className="mt-3 text-center text-sm text-slate-500">Setting up your store…</p>}
            </>
          )}

          {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}

          {step > 0 && step < 4 && (
            <div className="sticky bottom-0 -mx-5 -mb-5 mt-6 flex gap-2 rounded-b-2xl border-t border-slate-100 bg-white/95 p-5 pt-3 backdrop-blur">
              <button className="btn-ghost" onClick={() => { setError(''); setStep(step - 1) }}><ArrowLeft size={18} /> Back</button>
              <button className="btn-primary flex-1" onClick={next}>{step === 1 ? 'Use this business type' : 'Continue'} <ArrowRight size={18} /></button>
            </div>
          )}
        </div>
        <p className="mt-6 text-center text-xs text-slate-400">100% free • No ads • No paid services</p>
      </div>

      <Modal open={!!restore} onClose={() => setRestore(null)} title="Restore this backup?">
        {restore && (() => {
          const s = summarize(restore)
          return (
            <>
              <p className="text-sm text-slate-600"><b>{s.business}</b>, saved {new Date(s.exportedAt).toLocaleString('en-PH')}</p>
              <p className="mt-2 text-sm text-slate-600">{s.products} products • {s.sales} sales • {s.customers} customers • {s.expenses} expenses{s.dropped ? ` • ${s.dropped} damaged records will be skipped` : ''}</p>
              <p className="mt-3 text-sm text-slate-500">You'll unlock with the same PIN used when this backup was made.</p>
              <button className="btn-primary mt-4 w-full" disabled={busy} onClick={doRestore}>Restore</button>
            </>
          )
        })()}
      </Modal>
    </div>
  )
}
