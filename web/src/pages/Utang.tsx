import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, BookOpen, CheckCircle2, HandCoins, MessageCircle, Pencil, Phone, Plus, Search, Trash2, UserPlus, Wallet } from 'lucide-react'
import { db, logAudit, type Customer, type UtangPayment } from '../db'
import { useSession } from '../lib/session'
import { account, addCharge, allAccounts, deleteEntry, recordPayment, reminderText, shareText, type CustomerAccount } from '../lib/utang'
import { addDays, dateTime, dayKey, money, shortDate, startOfMonth } from '../lib/format'
import { METHOD_LABEL } from '../lib/sales'
import { Badge, Card, Empty, Modal, Stat } from '../components/ui'

type Filter = 'owing' | 'overdue' | 'all'

export default function Utang() {
  const accounts = useLiveQuery(allAccounts)
  const collected = useLiveQuery(async () => (await db.utangPayments.where('date').aboveOrEqual(startOfMonth().toISOString()).toArray()).reduce((a, p) => a + p.amount, 0))
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('owing')
  const [open, setOpen] = useState<number | null>(null)
  const [editing, setEditing] = useState<Customer | 'new' | null>(null)

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (accounts ?? [])
      .filter((a) => (filter === 'all' ? true : filter === 'overdue' ? a.overdue > 0.009 : a.balance > 0.009))
      .filter((a) => !s || a.customer.name.toLowerCase().includes(s) || a.customer.phone?.includes(s))
      .sort((a, b) => b.overdue - a.overdue || b.balance - a.balance || a.customer.name.localeCompare(b.customer.name))
  }, [accounts, q, filter])

  if (!accounts) return <p className="text-slate-400">Loading…</p>
  const owing = accounts.filter((a) => a.balance > 0.009)
  const total = owing.reduce((a, x) => a + x.balance, 0)
  const overdue = owing.filter((a) => a.overdue > 0.009)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Customer Utang</h1>
        <button className="btn-primary" onClick={() => setEditing('new')}><UserPlus size={18} /> Add customer</button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total utang" value={money(total)} icon={<HandCoins size={17} />} tone="amber" sub={`${owing.length} customer${owing.length === 1 ? '' : 's'} owe${owing.length === 1 ? 's' : ''}`} />
        <Stat label="Overdue" value={money(overdue.reduce((a, x) => a + x.overdue, 0))} icon={<AlertTriangle size={17} />} tone={overdue.length ? 'red' : 'slate'} sub={`${overdue.length} customer${overdue.length === 1 ? '' : 's'}`} />
        <Stat label="Collected this month" value={money(collected ?? 0)} icon={<Wallet size={17} />} tone="green" />
        <Stat label="Customers" value={String(accounts.length)} icon={<BookOpen size={17} />} tone="slate" />
      </div>

      <Card className="p-3">
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input pl-10" placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" />
        </div>
        <div className="mt-3 flex gap-2">
          {(['owing', 'overdue', 'all'] as Filter[]).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1.5 text-sm font-medium ${filter === f ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600'}`}>
              {{ owing: 'With balance', overdue: 'Overdue', all: 'All customers' }[f]}
            </button>
          ))}
        </div>
      </Card>

      <Card>
        {list.length === 0 ? (
          <Empty icon={<HandCoins />} title={accounts.length ? (filter === 'overdue' ? 'Nothing overdue' : 'Nobody owes you right now') : 'No customers yet'}
            text={accounts.length ? 'Utang from POS sales shows here automatically.' : 'Add a customer, or choose Utang as the payment in POS.'} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.map((a) => (
              <li key={a.customer.id}>
                <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => setOpen(a.customer.id!)}>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber-50 text-sm font-bold text-amber-700">{a.customer.name.slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{a.customer.name}</span>
                    <span className="text-xs text-slate-500">
                      {a.lastPayment ? `Last paid ${shortDate(a.lastPayment)}` : 'No payments yet'}
                      {a.oldestDue && a.balance > 0.009 && ` · due ${shortDate(a.oldestDue)}`}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className="font-semibold tabular-nums">{money(a.balance)}</span>
                    {a.overdue > 0.009 ? <Badge tone="red">Overdue</Badge> : a.balance > 0.009 ? <Badge tone="amber">Owes</Badge> : <Badge tone="green">Paid up</Badge>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {open != null && <Ledger customerId={open} onClose={() => setOpen(null)} onEdit={(c) => { setOpen(null); setEditing(c) }} />}
      {editing && <CustomerForm customer={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function CustomerForm({ customer, onClose }: { customer: Customer | null; onClose: () => void }) {
  const { user } = useSession()
  const [f, setF] = useState({ name: customer?.name ?? '', phone: customer?.phone ?? '', address: customer?.address ?? '', creditLimit: customer?.creditLimit ? String(customer.creditLimit) : '' })
  const [err, setErr] = useState('')
  const save = async () => {
    if (f.name.trim().length < 2) return setErr('Enter the customer name.')
    const data = { name: f.name.trim(), phone: f.phone.trim() || undefined, address: f.address.trim() || undefined, creditLimit: Number(f.creditLimit) || undefined }
    if (customer) await db.customers.update(customer.id!, data)
    else await db.customers.add({ ...data, createdAt: new Date().toISOString() })
    await logAudit({ userId: user.id, action: customer ? 'update' : 'create', entity: 'customer', entityId: customer?.id, detail: data.name })
    onClose()
  }
  return (
    <Modal open onClose={onClose} title={customer ? 'Edit customer' : 'Add customer'}>
      <div className="space-y-3">
        <div><label className="label" htmlFor="c-n">Name</label><input id="c-n" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></div>
        <div><label className="label" htmlFor="c-p">Mobile number</label><input id="c-p" className="input" inputMode="tel" placeholder="09XX XXX XXXX" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
        <div><label className="label" htmlFor="c-a">Address</label><input id="c-a" className="input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></div>
        <div><label className="label" htmlFor="c-l">Utang limit ₱ <span className="font-normal text-slate-400">(optional — POS warns when exceeded)</span></label><input id="c-l" className="input" inputMode="decimal" value={f.creditLimit} onChange={(e) => setF({ ...f, creditLimit: e.target.value.replace(/[^\d.]/g, '') })} /></div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <button className="btn-primary w-full" onClick={save}>{customer ? 'Save' : 'Add customer'}</button>
      </div>
    </Modal>
  )
}

function Ledger({ customerId, onClose, onEdit }: { customerId: number; onClose: () => void; onEdit: (c: Customer) => void }) {
  const { user, business } = useSession()
  const acc = useLiveQuery(() => account(customerId), [customerId])
  const [mode, setMode] = useState<'pay' | 'charge' | null>(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<UtangPayment['method']>('cash')
  const [note, setNote] = useState('')
  const [due, setDue] = useState(dayKey(addDays(new Date(), 15)))
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const canFix = user.role !== 'cashier'

  if (!acc) return null
  const a: CustomerAccount = acc
  const c = a.customer

  const reset = () => { setMode(null); setAmount(''); setNote(''); setErr('') }
  const save = async () => {
    setErr('')
    try {
      if (mode === 'pay') {
        await recordPayment({ customerId, amount: Number(amount), method, note: note.trim() || undefined, userId: user.id })
        setMsg(`Payment of ${money(Number(amount))} recorded.`)
      } else {
        await addCharge(customerId, Number(amount), note, new Date(`${due}T23:59:00`).toISOString(), user.id)
        setMsg('Utang added.')
      }
      reset(); setTimeout(() => setMsg(''), 2500)
    } catch (e) { setErr((e as Error).message) }
  }
  const remind = async () => {
    const r = await shareText(reminderText(a, business.name, business.phone))
    setMsg(r === 'copied' ? 'Reminder copied — paste it in Messenger or SMS.' : r === 'shared' ? '' : 'Could not share. Try again.')
    if (r === 'copied') setTimeout(() => setMsg(''), 3000)
  }

  return (
    <Modal open onClose={onClose} title={c.name}>
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
        {c.phone && <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-1 text-brand-700"><Phone size={14} /> {c.phone}</a>}
        {c.address && <span>{c.address}</span>}
        <button className="ml-auto flex items-center gap-1 font-medium text-slate-600" onClick={() => onEdit(c)}><Pencil size={14} /> Edit</button>
      </div>

      <div className={`mt-3 rounded-2xl p-4 text-center ${a.overdue > 0.009 ? 'bg-red-50' : a.balance > 0.009 ? 'bg-amber-50' : 'bg-emerald-50'}`}>
        <p className="text-sm text-slate-600">Balance</p>
        <p className="text-3xl font-bold tabular-nums">{money(a.balance)}</p>
        {a.overdue > 0.009 && <p className="mt-1 text-sm font-medium text-red-700">{money(a.overdue)} overdue since {shortDate(a.oldestDue!)}</p>}
        {a.balance <= 0.009 && <p className="mt-1 flex items-center justify-center gap-1 text-sm font-medium text-emerald-700"><CheckCircle2 size={15} /> Fully paid</p>}
        {c.creditLimit ? <p className="mt-1 text-xs text-slate-500">Limit {money(c.creditLimit)}{a.balance > c.creditLimit && ' · over the limit'}</p> : null}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <button className={mode === 'pay' ? 'btn-primary' : 'btn-soft'} disabled={a.balance <= 0.009} onClick={() => { setMode('pay'); setErr('') }}><Wallet size={17} /> Payment</button>
        <button className={mode === 'charge' ? 'btn-primary' : 'btn-ghost'} onClick={() => { setMode('charge'); setErr('') }}><Plus size={17} /> Utang</button>
        <button className="btn-ghost" disabled={a.balance <= 0.009} onClick={remind}><MessageCircle size={17} /> Remind</button>
      </div>
      {msg && <p className="mt-2 text-sm font-medium text-emerald-700" role="status">{msg}</p>}

      {mode && (
        <div className="mt-3 space-y-2 rounded-xl border border-brand-200 bg-brand-50/50 p-3">
          <label className="label" htmlFor="u-amt">{mode === 'pay' ? 'Amount paid' : 'Amount of utang'}</label>
          <div className="flex gap-2">
            <input id="u-amt" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} autoFocus />
            {mode === 'pay' && <button className="btn-ghost shrink-0 px-3" onClick={() => setAmount(String(a.balance))}>Full</button>}
          </div>
          {mode === 'pay' ? (
            <div className="grid grid-cols-4 gap-1.5">
              {(['cash', 'gcash', 'maya', 'bank'] as const).map((m) => (
                <button key={m} onClick={() => setMethod(m)} className={`rounded-lg py-2 text-xs font-semibold ${method === m ? 'bg-brand-700 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}>{METHOD_LABEL[m].replace(' transfer', '')}</button>
              ))}
            </div>
          ) : (
            <div><label className="label" htmlFor="u-due">Pay by</label><input id="u-due" type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} /></div>
          )}
          <input className="input" placeholder={mode === 'pay' ? 'Note (optional), e.g. GCash ref no.' : 'What is it for? e.g. old balance from notebook'} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
          {mode === 'charge' && <p className="text-xs text-slate-500">Use this for utang that didn't go through POS. It isn't counted as a sale.</p>}
          {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
          <div className="flex gap-2"><button className="btn-ghost flex-1" onClick={reset}>Cancel</button><button className="btn-primary flex-1" onClick={save}>Save</button></div>
        </div>
      )}

      <h4 className="mt-5 text-sm font-semibold text-slate-700">History</h4>
      {a.entries.length === 0 ? <p className="mt-2 text-sm text-slate-500">No utang or payments yet.</p> : (
        <ul className="mt-2 max-h-72 divide-y divide-slate-100 overflow-y-auto">
          {a.entries.map((e) => (
            <li key={e.key} className="flex items-start gap-3 py-2.5 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{e.kind === 'payment' ? `Payment · ${METHOD_LABEL[e.method as keyof typeof METHOD_LABEL]}` : e.kind === 'sale' ? 'Bought on utang' : 'Utang added'}</span>
                <span className="block truncate text-xs text-slate-500">{dateTime(e.date)}{e.kind !== 'payment' ? ` · ${e.label}` : e.note ? ` · ${e.note}` : ''}</span>
                {e.dueDate && e.kind !== 'payment' && <span className="text-xs text-slate-400">Due {shortDate(e.dueDate)}</span>}
              </span>
              <span className="text-right">
                <span className={`block font-semibold tabular-nums ${e.credit ? 'text-emerald-600' : 'text-slate-900'}`}>{e.credit ? `−${money(e.credit)}` : `+${money(e.debit)}`}</span>
                <span className="text-xs tabular-nums text-slate-400">bal {money(e.balance)}</span>
              </span>
              {canFix && e.kind !== 'sale' && (
                confirmDel === e.key
                  ? <button className="rounded-lg bg-red-600 px-2 py-1 text-xs font-semibold text-white" onClick={async () => { await deleteEntry(e, user.id); setConfirmDel(null) }}>Delete?</button>
                  : <button className="rounded-lg p-1 text-slate-300 hover:text-red-600" aria-label="Delete entry" onClick={() => setConfirmDel(e.key)}><Trash2 size={15} /></button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
