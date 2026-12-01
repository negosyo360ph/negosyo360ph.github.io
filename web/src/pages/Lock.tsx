import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, logAudit, type User } from '../db'
import { verifyPin } from '../lib/auth'
import type { Business } from '../lib/session'
import { PinDots, PinPad } from '../components/PinPad'
import { Logo } from '../components/ui'

const MAX_TRIES = 5
const COOLDOWN_S = 30

export default function Lock({ business, onUnlock }: { business: Business; onUnlock: (u: User) => void }) {
  const users = useLiveQuery(() => db.users.filter((u) => u.active).toArray(), [])
  const [selected, setSelected] = useState<number | null>(null)
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  const [tries, setTries] = useState(0)
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (users?.length && selected == null) {
      const owner = users.find((u) => u.role === 'owner') ?? users[0]
      setSelected(owner.id!)
    }
  }, [users, selected])

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  const current = users?.find((u) => u.id === selected)
  const need = current?.pinLength ?? 4

  // Check automatically as soon as the full PIN is typed.
  useEffect(() => {
    if (selected == null || pin.length < need || wait > 0) return
    let cancelled = false
    verifyPin(selected, pin).then(async (u) => {
      if (cancelled) return
      if (u) {
        await logAudit({ userId: u.id, action: 'unlock', entity: 'session' })
        onUnlock(u)
      } else {
        const n = tries + 1
        setTries(n)
        setError(true)
        setTimeout(() => { setError(false); setPin('') }, 400)
        if (n >= MAX_TRIES) { setWait(COOLDOWN_S); setTries(0) }
      }
    })
    return () => { cancelled = true }
  }, [pin, selected, onUnlock, tries, wait, need])

  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-gradient-to-b from-brand-50 via-white to-sky-50 px-4 py-8">
      <Logo size={56} />
      <h1 className="mt-3 text-xl font-bold text-slate-900">{business.name}</h1>
      <p className="text-sm text-slate-500">Enter your PIN to continue</p>

      {users && users.length > 1 && (
        <div className="mt-5 flex max-w-sm flex-wrap justify-center gap-2">
          {users.map((u) => (
            <button key={u.id} onClick={() => { setSelected(u.id!); setPin('') }}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ring-1 ${u.id === selected ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-700 ring-slate-200'}`}>
              {u.name}
            </button>
          ))}
        </div>
      )}

      <div className="mt-6 w-full max-w-xs">
        <p className="mb-3 text-center text-sm font-medium text-slate-700">{current?.name}</p>
        <PinDots length={need} filled={pin.length} error={error} />
        <p className="mt-2 h-5 text-center text-xs text-slate-500">
          {wait > 0 ? `Too many wrong tries. Wait ${wait}s.` : error ? 'Wrong PIN, try again' : ''}
        </p>
        <div className="mt-4"><PinPad value={pin} onChange={setPin} max={need} disabled={wait > 0} /></div>
      </div>
    </div>
  )
}
