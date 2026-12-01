import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Coffee, Download, Heart, X } from 'lucide-react'
import { getSetting, setSetting } from '../db'
import { saveBlob } from '../lib/exporters'
import { useSession } from '../lib/session'
import { Card } from './ui'

/**
 * Optional donations, ₱100 max. The QR codes are the developer's own GCash QR codes with the
 * amount already fixed inside the code (₱20, ₱50, ₱100), so donors can't send more than ₱100.
 * Money goes straight from the donor's GCash to the developer: no payment service, no fees, no data collected.
 */
const AMOUNTS = [20, 50, 100] as const
const qr = (a: number) => `./donate/gcash-${a}.jpg`

export function SupportCard() {
  const [amount, setAmount] = useState<(typeof AMOUNTS)[number]>(50)
  const [msg, setMsg] = useState('')
  const save = async () => {
    setMsg('')
    try {
      const blob = await (await fetch(qr(amount))).blob()
      setMsg(await saveBlob(`negosyo360-donate-gcash-${amount}.jpg`, new Blob([blob], { type: 'image/jpeg' })))
    } catch {
      setMsg('Could not save the QR code. Take a screenshot instead.')
    }
  }
  return (
    <Card className="p-5 lg:col-span-2">
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_220px]">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900"><Coffee size={18} className="text-amber-600" /> Support Negosyo360</h2>
          <p className="mt-2 text-sm text-slate-600">Negosyo360 is free and will stay free. If it helps your business, you can send a small thank-you to the developer through GCash. It's completely optional, and every feature works the same either way.</p>
          <div className="mt-4 flex gap-2" role="radiogroup" aria-label="Donation amount">
            {AMOUNTS.map((a) => (
              <button key={a} role="radio" aria-checked={amount === a} onClick={() => { setAmount(a); setMsg('') }}
                className={`flex-1 rounded-xl py-3 text-lg font-bold ${amount === a ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700'}`}>₱{a}</button>
            ))}
          </div>
          <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-slate-600">
            <li>Open GCash on any phone and tap <b>QR</b>, then scan the code. On this phone, tap <b>Save QR</b> first, then in GCash choose <b>Upload QR</b>.</li>
            <li>The amount is already filled in. Check that the name shows <b>JE***E C.</b>, then send.</li>
          </ol>
          <p className="mt-3 text-xs text-slate-500">Maximum ₱100. Donations go directly to Jessie Cajandab, the developer. Negosyo360 never sees or stores your payment.</p>
        </div>
        <div className="flex flex-col items-center gap-2">
          <img src={qr(amount)} alt={`GCash QR code for a ₱${amount} donation`} className="w-full max-w-[220px] rounded-xl border border-slate-200" width={1008} height={1982} />
          <button className="btn-ghost w-full" onClick={save}><Download size={16} /> Save QR</button>
          {msg && <p className="text-center text-xs font-medium text-emerald-700" role="status">{msg}</p>}
        </div>
      </div>
    </Card>
  )
}

/** One gentle, dismissible note on the dashboard after 30 days of use. Shown once. */
export function SupportNudge() {
  const { business } = useSession()
  const dismissed = useLiveQuery(() => getSetting<boolean>('supportNudgeDismissed', false))
  const days = (Date.now() - new Date(business.createdAt).getTime()) / 86400000
  if (dismissed !== false || !(days >= 30)) return null
  const close = () => setSetting('supportNudgeDismissed', true)
  return (
    <Card className="flex flex-wrap items-center gap-3 border-amber-200 bg-amber-50 p-4">
      <Heart className="text-amber-600" />
      <p className="flex-1 text-sm text-amber-900"><b>Is Negosyo360 helping your business?</b> It's free, built by one developer. A ₱20–₱100 GCash thank-you is welcome, but never required.</p>
      <a href="#/settings" onClick={close} className="btn bg-amber-600 text-white hover:bg-amber-700"><Coffee size={16} /> Support</a>
      <button onClick={close} className="rounded-lg p-1.5 text-amber-700 hover:bg-amber-100" aria-label="Dismiss"><X size={18} /></button>
    </Card>
  )
}
