import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  BookOpen, CheckCircle2, Download, LayoutGrid, FileUp, HardDrive, KeyRound, Monitor, Smartphone, Sparkles, Store, Trash2, UserPlus, Users, WifiOff,
} from 'lucide-react'
import { db, getSetting, logAudit, setSetting, type Role } from '../db'
import { useSession, type Business } from '../lib/session'
import { defaultModules, getType, MODULE_INFO, type ModuleKey } from '../lib/businessTypes'
import { TypePicker } from '../components/TypePicker'
import { SupportCard } from '../components/Support'
import { SafetyCard } from '../components/SafetyCard'
import { can, changePin, createUser, isValidPin } from '../lib/auth'
import { exportBackup, parseBackup, restoreBackup, summarize, wipeAllData, type BackupFile } from '../lib/backup'
import { loadSampleData } from '../lib/seed'
import { isIOS, usePwa } from '../lib/pwa'
import { dateTime } from '../lib/format'
import { Badge, Card, Modal, SectionTitle } from '../components/ui'

export default function Settings() {
  const { user } = useSession()
  const isOwner = can.manageSettings(user.role)
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Settings & Backup</h1>
        <a className="btn-soft" href="https://negosyo360.web.app/guide/" target="_blank" rel="noopener noreferrer"><BookOpen size={18} /> User guide</a>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <BackupCard />
        <SafetyCard />
        <InstallCard />
        {isOwner && <BusinessCard />}
        {isOwner && <ModulesCard />}
        <UsersCard />
        <StorageCard />
        <SupportCard />
        {isOwner && <DangerCard />}
      </div>
    </div>
  )
}

function BackupCard() {
  const { user } = useSession()
  const last = useLiveQuery(() => getSetting<string | null>('lastBackupAt', null))
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [pending, setPending] = useState<BackupFile | null>(null)
  const [confirmText, setConfirmText] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const doExport = async () => { setErr(''); setMsg(await exportBackup()) }
  const pick = async (f?: File) => {
    setErr(''); setMsg('')
    if (!f) return
    try { setPending(parseBackup(await f.text())) } catch (e) { setErr((e as Error).message) }
    if (fileRef.current) fileRef.current.value = ''
  }
  const doRestore = async () => {
    if (!pending) return
    await restoreBackup(pending)
    location.reload()
  }

  return (
    <Card className="p-5 lg:col-span-2">
      <SectionTitle title="Backup & restore" icon={<HardDrive size={18} className="text-brand-700" />}
        action={<Badge tone={last ? 'green' : 'amber'}>{last ? `Last backup ${dateTime(last)}` : 'Never backed up'}</Badge>} />
      <p className="text-sm text-slate-600">Your data is saved only on this device. Download a backup file and keep it somewhere safe — Google Drive, Messenger to yourself, a USB, or another phone. To move to a new device, restore the file there.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn-primary" onClick={doExport}><Download size={18} /> Download backup</button>
        {user.role === 'owner' && <button className="btn-ghost" onClick={() => fileRef.current?.click()}><FileUp size={18} /> Restore from file</button>}
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      {msg && <p className="mt-3 flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 size={16} /> {msg}</p>}
      {err && <p className="mt-3 text-sm text-red-600" role="alert">{err}</p>}

      <Modal open={!!pending} onClose={() => { setPending(null); setConfirmText('') }} title="Replace data with this backup?">
        {pending && (() => {
          const s = summarize(pending)
          return (
            <>
              <p className="text-sm text-slate-600"><b>{s.business}</b>, saved {dateTime(s.exportedAt)}</p>
              <p className="mt-1 text-sm text-slate-600">{s.products} products • {s.sales} sales • {s.customers} customers • {s.expenses} expenses{s.dropped ? ` • ${s.dropped} damaged records will be skipped` : ''} • {s.employees} employees</p>
              <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">Everything currently on this device will be replaced. Download a backup of the current data first if you might need it. User accounts and PINs come from the backup.</p>
              <label className="label mt-3" htmlFor="cf">Type <b>RESTORE</b> to confirm</label>
              <input id="cf" className="input" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
              <button className="btn-danger mt-3 w-full" disabled={confirmText !== 'RESTORE'} onClick={doRestore}>Replace and restore</button>
            </>
          )
        })()}
      </Modal>
    </Card>
  )
}

function InstallCard() {
  const pwa = usePwa()
  return (
    <Card className="p-5">
      <SectionTitle title="Install & offline" icon={<WifiOff size={18} className="text-brand-700" />}
        action={<Badge tone={pwa.installed ? 'green' : 'slate'}>{pwa.installed ? 'Installed' : 'In browser'}</Badge>} />
      {pwa.installed ? (
        <p className="text-sm text-slate-600">Negosyo360 is installed. It opens from your home screen and works without internet. Connect once in a while to get updates.</p>
      ) : pwa.canInstall ? (
        <>
          <p className="text-sm text-slate-600">Install it so it opens like a regular app and works offline.</p>
          <button className="btn-primary mt-3" onClick={pwa.install}><Smartphone size={18} /> Install Negosyo360</button>
        </>
      ) : (
        <ul className="space-y-2 text-sm text-slate-600">
          <li className="flex gap-2"><Smartphone size={16} className="mt-0.5 shrink-0" /> {isIOS() ? <>iPhone: tap <b>Share</b> → <b>Add to Home Screen</b> in Safari.</> : <>Android: open the Chrome menu <b>⋮</b> → <b>Add to Home screen</b> or <b>Install app</b>.</>}</li>
          <li className="flex gap-2"><Monitor size={16} className="mt-0.5 shrink-0" /> Laptop: click the install icon at the right of Chrome or Edge's address bar.</li>
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-500">Status: {pwa.online ? 'Online' : 'Offline — all features still work'}</p>
    </Card>
  )
}

function BusinessCard() {
  const current = useLiveQuery(() => getSetting<Business | null>('business', null))
  const [form, setForm] = useState<Business | null>(null)
  const [saved, setSaved] = useState(false)
  const [picking, setPicking] = useState(false)
  const [pick, setPick] = useState({ id: '', custom: '' })
  useEffect(() => { if (current && !form) setForm(current) }, [current, form])
  if (!form) return null
  const save = async () => {
    await setSetting('business', { ...form, name: form.name.trim() || current!.name })
    await logAudit({ action: 'update', entity: 'business' })
    setSaved(true); setTimeout(() => setSaved(false), 2000)
  }
  return (
    <Card className="p-5">
      <SectionTitle title="Business details" icon={<Store size={18} className="text-brand-700" />} />
      <div className="space-y-3">
        <div><label className="label" htmlFor="s-bn">Business name</label><input id="s-bn" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        <div><span className="label">Business type</span>
          <button type="button" className="input flex items-center gap-2 text-left" onClick={() => setPicking(true)}>
            {(() => { const Icon = getType(form.typeId).icon; return <Icon size={18} className="text-brand-700" /> })()}
            <span className="flex-1">{form.type}</span><span className="text-sm font-semibold text-brand-700">Change</span>
          </button></div>
        <div><label className="label" htmlFor="s-ba">Address</label><input id="s-ba" className="input" value={form.address ?? ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
        <div><label className="label" htmlFor="s-bp">Contact number</label><input id="s-bp" className="input" value={form.phone ?? ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        <button className="btn-primary" onClick={save}>{saved ? <><CheckCircle2 size={18} /> Saved</> : 'Save changes'}</button>
      </div>
      <Modal open={picking} onClose={() => setPicking(false)} title="Business type">
        <TypePicker value={pick.id || form.typeId || 'other'} onChange={(id) => setPick({ ...pick, id })} custom={pick.custom || (form.typeId === 'other' ? form.type : '')} onCustom={(custom) => setPick({ ...pick, custom })} />
        <div className="sticky bottom-0 -mx-5 -mb-5 mt-4 border-t border-slate-100 bg-white p-5 pt-3">
          <button className="btn-primary w-full" onClick={async () => {
            const id = pick.id || form.typeId || 'other'
            const label = id === 'other' ? (pick.custom || form.type).trim() || 'Other' : getType(id).label
            const next = { ...form, typeId: id, type: label }
            setForm(next); await setSetting('business', next)
            await logAudit({ action: 'update', entity: 'business-type', detail: label })
            setPicking(false); setPick({ id: '', custom: '' })
          }}>Use this business type</button>
          <p className="mt-2 text-center text-xs text-slate-500">Your data stays the same. Turn modules on or off below.</p>
        </div>
      </Modal>
    </Card>
  )
}

function ModulesCard() {
  const { modules, business } = useSession()
  const toggle = async (k: ModuleKey) => {
    await setSetting('modules', { ...modules, [k]: !modules[k] })
    await logAudit({ action: modules[k] ? 'disable' : 'enable', entity: 'module', detail: k })
  }
  const reset = () => setSetting('modules', defaultModules(business.typeId))
  return (
    <Card className="p-5">
      <SectionTitle title="Modules" icon={<LayoutGrid size={18} className="text-brand-700" />}
        action={<button className="text-sm font-semibold text-brand-700" onClick={reset}>Use defaults for {getType(business.typeId).label}</button>} />
      <p className="mb-2 text-sm text-slate-600">Show only what your business uses. Turning a module off hides it — the data is kept.</p>
      <ul className="divide-y divide-slate-100">
        {(Object.keys(MODULE_INFO) as ModuleKey[]).map((k) => (
          <li key={k} className="flex items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{MODULE_INFO[k].label}</span><span className="text-xs text-slate-500">{MODULE_INFO[k].text}</span></span>
            <button role="switch" aria-checked={modules[k]} aria-label={MODULE_INFO[k].label} onClick={() => toggle(k)}
              className={`relative h-7 w-12 shrink-0 rounded-full transition ${modules[k] ? 'bg-brand-600' : 'bg-slate-300'}`}>
              <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${modules[k] ? 'left-[22px]' : 'left-0.5'}`} />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function UsersCard() {
  const { user } = useSession()
  const users = useLiveQuery(() => db.users.toArray(), [])
  const [adding, setAdding] = useState(false)
  const [pinFor, setPinFor] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role>('cashier')
  const [pin, setPin] = useState('')
  const [err, setErr] = useState('')
  const isOwner = can.manageUsers(user.role)

  const reset = () => { setAdding(false); setPinFor(null); setName(''); setPin(''); setErr(''); setRole('cashier') }
  const add = async () => {
    if (name.trim().length < 2) return setErr('Enter a name.')
    if (!isValidPin(pin)) return setErr('PIN must be 4 to 6 numbers.')
    await createUser(name, role, pin); reset()
  }
  const savePin = async () => {
    if (!isValidPin(pin)) return setErr('PIN must be 4 to 6 numbers.')
    await changePin(pinFor!, pin); reset()
  }
  const toggle = async (id: number, active: boolean) => {
    await db.users.update(id, { active })
    await logAudit({ userId: user.id, action: active ? 'enable' : 'disable', entity: 'user', entityId: id })
  }

  return (
    <Card className="p-5">
      <SectionTitle title="Accounts & PINs" icon={<Users size={18} className="text-brand-700" />}
        action={isOwner && <button className="btn-soft py-1.5" onClick={() => setAdding(true)}><UserPlus size={16} /> Add</button>} />
      <ul className="divide-y divide-slate-100">
        {users?.filter((u) => isOwner || u.id === user.id).map((u) => (
          <li key={u.id} className="flex items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{u.name}{u.id === user.id && ' (you)'}</span>
              <span className="text-xs capitalize text-slate-500">{u.role}{!u.active && ' · disabled'}</span>
            </span>
            <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Change PIN" aria-label={`Change PIN for ${u.name}`} onClick={() => setPinFor(u.id!)}><KeyRound size={17} /></button>
            {isOwner && u.role !== 'owner' && (
              <button className="text-xs font-semibold text-slate-500 hover:text-slate-800" onClick={() => toggle(u.id!, !u.active)}>{u.active ? 'Disable' : 'Enable'}</button>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-500">Cashiers can sell and see sales, but not profit figures or settings.</p>

      <Modal open={adding} onClose={reset} title="Add an account">
        <div className="space-y-3">
          <div><label className="label" htmlFor="u-n">Name</label><input id="u-n" className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><label className="label" htmlFor="u-r">Role</label>
            <select id="u-r" className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="cashier">Cashier — sell only</option><option value="manager">Manager — sees profit, no settings</option>
            </select></div>
          <div><label className="label" htmlFor="u-p">4–6 digit PIN</label><input id="u-p" className="input tracking-[.5em]" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} /></div>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <button className="btn-primary w-full" onClick={add}>Add account</button>
        </div>
      </Modal>
      <Modal open={pinFor != null} onClose={reset} title="Set a new PIN">
        <div className="space-y-3">
          <div><label className="label" htmlFor="u-np">New 4–6 digit PIN</label><input id="u-np" className="input tracking-[.5em]" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} autoFocus /></div>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <button className="btn-primary w-full" onClick={savePin}>Save PIN</button>
        </div>
      </Modal>
    </Card>
  )
}

function StorageCard() {
  const [info, setInfo] = useState<{ used: number; quota: number; persisted: boolean } | null>(null)
  const counts = useLiveQuery(async () => ({ products: await db.products.count(), sales: await db.sales.count(), customers: await db.customers.count() }))
  useEffect(() => {
    (async () => {
      const est = await navigator.storage?.estimate?.()
      const persisted = (await navigator.storage?.persisted?.()) ?? false
      setInfo({ used: est?.usage ?? 0, quota: est?.quota ?? 0, persisted })
    })()
  }, [counts])
  const mb = (b: number) => `${(b / 1048576).toFixed(1)} MB`
  return (
    <Card className="p-5">
      <SectionTitle title="Storage on this device" icon={<HardDrive size={18} className="text-brand-700" />} />
      {counts && <p className="text-sm text-slate-600">{counts.products} products · {counts.sales} sales · {counts.customers} customers</p>}
      {info && (
        <>
          <p className="mt-1 text-sm text-slate-600">Using {mb(info.used)}{info.quota ? ` of about ${mb(info.quota)} available` : ''}.</p>
          <p className="mt-2 text-xs text-slate-500">{info.persisted ? '✓ Protected storage is on — the browser won’t clear your data to free space.' : 'Install the app to make storage less likely to be cleared by the browser.'}</p>
        </>
      )}
    </Card>
  )
}

function DangerCard() {
  const hasData = useLiveQuery(() => db.products.count())
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  const clearBusiness = async () => {
    setBusy(true)
    const keepUsers = await db.users.toArray()
    const keepSettings = await db.settings.toArray()
    await wipeAllData()
    await db.users.bulkPut(keepUsers)
    await db.settings.bulkPut(keepSettings.filter((s) => s.key !== 'lastBackupAt'))
    await logAudit({ action: 'clear', entity: 'business-data' })
    setBusy(false); setOpen(false); setText('')
  }

  return (
    <Card className="p-5 lg:col-span-2">
      <SectionTitle title="Data tools" icon={<Trash2 size={18} className="text-red-600" />} />
      <div className="flex flex-wrap gap-2">
        {hasData === 0 && <button className="btn-ghost" disabled={busy} onClick={async () => { setBusy(true); await loadSampleData(); setBusy(false) }}><Sparkles size={18} className="text-amber-500" /> Load sample data</button>}
        <button className="btn-ghost text-red-700" onClick={() => setOpen(true)}><Trash2 size={18} /> Clear all business data</button>
      </div>
      <p className="mt-2 text-xs text-slate-500">Clearing removes products, sales, customers, expenses, suppliers and employees. Your business details and PIN accounts stay.</p>
      <Modal open={open} onClose={() => { setOpen(false); setText('') }} title="Clear all business data?">
        <p className="text-sm text-slate-600">This cannot be undone. Download a backup first if you may need this data.</p>
        <label className="label mt-3" htmlFor="del">Type <b>DELETE</b> to confirm</label>
        <input id="del" className="input" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn-danger mt-3 w-full" disabled={text !== 'DELETE' || busy} onClick={clearBusiness}>Clear data</button>
      </Modal>
    </Card>
  )
}
