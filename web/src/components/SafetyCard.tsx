import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react'
import { db, getSetting } from '../db'
import { useSession } from '../lib/session'
import { Card, SectionTitle } from './ui'

/** Plain-language safety tips, with live checks for the things this device can tell us. */
export function SafetyCard() {
  const { user } = useSession()
  const info = useLiveQuery(async () => {
    const users = await db.users.filter((u) => u.active).toArray()
    const last = await getSetting<string | null>('lastBackupAt', null)
    return {
      shortPins: users.filter((u) => (u.pinLength ?? 4) < 6).map((u) => u.name),
      backupDays: last ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000) : null,
    }
  })
  if (!info) return null
  const isOwner = user.role === 'owner'
  const checks = [
    {
      ok: info.shortPins.length === 0,
      good: 'All accounts use 6-digit PINs.',
      bad: `Use a 6-digit PIN for ${isOwner ? info.shortPins.join(', ') : 'your account'} (Accounts & PINs → key icon). Longer PINs are much harder to guess.`,
    },
    {
      ok: info.backupDays !== null && info.backupDays < 7,
      good: `Backed up ${info.backupDays === 0 ? 'today' : `${info.backupDays} day${info.backupDays === 1 ? '' : 's'} ago`}.`,
      bad: info.backupDays === null ? 'No backup yet. Download one above and keep it somewhere private.' : `Last backup was ${info.backupDays} days ago. Back up at least once a week.`,
    },
  ]
  const tips = [
    ['Lock your phone', 'Use a screen lock (PIN, pattern or fingerprint). Negosyo360’s PIN protects the app, but your phone’s lock protects everything on it.'],
    ['Download only from negosyo360.web.app', 'Never install Negosyo360 from files shared on Facebook, Messenger or other websites. A changed copy could steal your data.'],
    ['Keep your backup file private', 'It holds all your sales, customers and utang. Save it in your own Google Drive or send it to yourself, never to a group chat.'],
    ['One PIN per person', 'Give each staff member their own cashier account. Cashiers can’t see profit or settings, and every cancellation and stock change is recorded with their name.'],
    ['Keep your phone updated', 'Install Android and Chrome updates, and avoid apps from unknown sources. They fix security holes that apps can’t fix themselves.'],
    ['Lost your phone?', 'Your data is only on that phone. Restore your latest backup file on a new phone, then change your PINs.'],
  ]
  return (
    <Card className="p-5 lg:col-span-2">
      <SectionTitle title="Keep your store safe" icon={<ShieldCheck size={18} className="text-brand-700" />} />
      <ul className="mb-4 space-y-2">
        {checks.map((c) => (
          <li key={c.good} className={`flex gap-2 rounded-xl p-2.5 text-sm ${c.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>
            {c.ok ? <CheckCircle2 size={17} className="mt-0.5 shrink-0" /> : <AlertTriangle size={17} className="mt-0.5 shrink-0" />}
            <span>{c.ok ? c.good : c.bad}</span>
          </li>
        ))}
      </ul>
      <div className="grid gap-3 sm:grid-cols-2">
        {tips.map(([t, d]) => (
          <div key={t} className="rounded-xl border border-slate-200 p-3">
            <p className="text-sm font-semibold text-slate-900">{t}</p>
            <p className="mt-0.5 text-sm text-slate-600">{d}</p>
          </div>
        ))}
      </div>
    </Card>
  )
}
