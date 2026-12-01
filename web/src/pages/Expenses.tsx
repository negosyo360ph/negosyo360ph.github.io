import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownCircle, ArrowUpCircle, Pencil, Plus, Receipt, Trash2, Wallet } from 'lucide-react'
import { db, logAudit, type CashLog, type Expense } from '../db'
import { useSession } from '../lib/session'
import { dateTime, dayKey, money, round2 } from '../lib/format'
import { METHOD_LABEL } from '../lib/sales'
import { Badge, Card, Empty, Modal, Stat } from '../components/ui'

export const EXPENSE_CATEGORIES = ['Supplies', 'Restock transport', 'Electricity', 'Water', 'Rent', 'Salaries', 'Internet / load', 'Gas / LPG', 'Repairs', 'Permits & taxes', 'Packaging', 'Ice & supplies', 'Other']
const PAID_FROM = ['cash', 'gcash', 'maya', 'bank'] as const
const CASH_LABEL: Record<CashLog['type'], string> = { opening: 'Opening cash', 'cash-in': 'Cash added', 'cash-out': 'Cash taken out' }

export default function Expenses() {
  const { user } = useSession()
  const [month, setMonth] = useState(dayKey().slice(0, 7))
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)
  const [drawer, setDrawer] = useState<CashLog['type'] | null>(null)
  const canEdit = user.role !== 'cashier'

  const data = useLiveQuery(async () => {
    const start = new Date(`${month}-01T00:00:00`)
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1)
    const range = [start.toISOString(), end.toISOString()] as const
    const [expenses, logs] = await Promise.all([
      db.expenses.where('date').between(range[0], range[1], true, false).reverse().sortBy('date'),
      db.cashLogs.where('date').between(range[0], range[1], true, false).reverse().sortBy('date'),
    ])
    return { expenses, logs }
  }, [month])

  const groups = useMemo(() => {
    const m = new Map<string, Expense[]>()
    for (const e of data?.expenses ?? []) { const k = dayKey(e.date); m.set(k, [...(m.get(k) ?? []), e]) }
    return [...m.entries()]
  }, [data])

  if (!data) return <p className="text-slate-400">Loading…</p>
  const total = round2(data.expenses.reduce((a, e) => a + e.amount, 0))
  const today = round2(data.expenses.filter((e) => dayKey(e.date) === dayKey()).reduce((a, e) => a + e.amount, 0))
  const byCat = [...data.expenses.reduce((m, e) => m.set(e.category, (m.get(e.category) ?? 0) + e.amount), new Map<string, number>())].sort((a, b) => b[1] - a[1])
  const isThisMonth = month === dayKey().slice(0, 7)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Expenses</h1>
        <div className="flex gap-2">
          <input type="month" className="input w-auto" value={month} max={dayKey().slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" />
          <button className="btn-primary" onClick={() => setEditing('new')}><Plus size={18} /> Add expense</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label={isThisMonth ? 'This month' : 'Month total'} value={money(total)} icon={<Receipt size={17} />} tone="red" sub={`${data.expenses.length} expenses`} />
        {isThisMonth && <Stat label="Today" value={money(today)} icon={<Receipt size={17} />} tone="amber" />}
        <Stat label="Biggest expense" value={byCat[0] ? byCat[0][0] : '—'} icon={<Wallet size={17} />} tone="slate" sub={byCat[0] ? money(byCat[0][1]) : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          {groups.length === 0 ? (
            <Empty icon={<Receipt />} title="No expenses this month" text="Record bills, supplies, transport and salaries to see your real profit." />
          ) : groups.map(([day, list]) => (
            <div key={day}>
              <div className="flex justify-between bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-500">
                <span>{new Date(`${day}T00:00:00`).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                <span className="tabular-nums">{money(list.reduce((a, e) => a + e.amount, 0))}</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {list.map((e) => (
                  <li key={e.id}>
                    <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 disabled:hover:bg-transparent" disabled={!canEdit} onClick={() => setEditing(e)}>
                      <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{e.category}</span><span className="block truncate text-xs text-slate-500">{e.note || '—'}</span></span>
                      <span className="flex flex-col items-end gap-1"><span className="text-sm font-semibold tabular-nums">{money(e.amount)}</span><Badge>{METHOD_LABEL[e.paidFrom]}</Badge></span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="mb-3 font-semibold">By category</h2>
            {byCat.length === 0 ? <p className="text-sm text-slate-500">Nothing yet.</p> : (
              <ul className="space-y-2.5">
                {byCat.map(([c, v]) => (
                  <li key={c}>
                    <div className="mb-1 flex justify-between text-sm"><span>{c}</span><span className="tabular-nums text-slate-600">{money(v)}</span></div>
                    <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-red-400" style={{ width: `${Math.round((v / total) * 100)}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="font-semibold">Cash drawer</h2>
            <p className="mt-1 text-xs text-slate-500">Record cash you put in or take out that isn't a sale or expense, so "Cash on hand" stays correct.</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <button className="btn-soft px-2 text-xs" onClick={() => setDrawer('opening')}><Wallet size={15} /> Opening</button>
              <button className="btn-ghost px-2 text-xs" onClick={() => setDrawer('cash-in')}><ArrowDownCircle size={15} /> Add</button>
              <button className="btn-ghost px-2 text-xs" onClick={() => setDrawer('cash-out')}><ArrowUpCircle size={15} /> Take out</button>
            </div>
            {data.logs.length > 0 && (
              <ul className="mt-3 divide-y divide-slate-100">
                {data.logs.slice(0, 8).map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0"><span className="block font-medium">{CASH_LABEL[l.type]}</span><span className="block truncate text-xs text-slate-500">{dateTime(l.date)}{l.note && ` · ${l.note}`}</span></span>
                    <span className={`font-semibold tabular-nums ${l.type === 'cash-out' ? 'text-red-600' : 'text-emerald-600'}`}>{l.type === 'cash-out' ? '−' : '+'}{money(l.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {editing && <ExpenseForm expense={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {drawer && <DrawerForm type={drawer} onClose={() => setDrawer(null)} />}
    </div>
  )
}

function ExpenseForm({ expense, onClose }: { expense: Expense | null; onClose: () => void }) {
  const { user } = useSession()
  const known = useLiveQuery(async () => [...new Set([...EXPENSE_CATEGORIES, ...(await db.expenses.toArray()).map((e) => e.category)])], [])
  const [f, setF] = useState({
    date: expense ? dayKey(expense.date) : dayKey(),
    category: expense?.category ?? '',
    amount: expense ? String(expense.amount) : '',
    paidFrom: expense?.paidFrom ?? ('cash' as Expense['paidFrom']),
    note: expense?.note ?? '',
  })
  const [err, setErr] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)

  const save = async () => {
    const amount = round2(Number(f.amount))
    if (!f.category.trim()) return setErr('Choose or type a category.')
    if (!(amount > 0)) return setErr('Enter the amount.')
    // Keep the original time for edits on the same day; use now for today; noon for past days.
    const date = expense && dayKey(expense.date) === f.date ? expense.date
      : f.date === dayKey() ? new Date().toISOString() : new Date(`${f.date}T12:00:00`).toISOString()
    const row = { date, category: f.category.trim(), amount, paidFrom: f.paidFrom, note: f.note.trim() || undefined, userId: user.id }
    if (expense) await db.expenses.update(expense.id!, row)
    else await db.expenses.add(row)
    await logAudit({ userId: user.id, action: expense ? 'update' : 'create', entity: 'expense', entityId: expense?.id, detail: `${row.category} ${amount}` })
    onClose()
  }
  const del = async () => {
    await db.expenses.delete(expense!.id!)
    await logAudit({ userId: user.id, action: 'delete', entity: 'expense', entityId: expense!.id, detail: `${expense!.category} ${expense!.amount}` })
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={expense ? 'Edit expense' : 'Add expense'}>
      <div className="space-y-3">
        <div><label className="label" htmlFor="e-a">Amount ₱</label><input id="e-a" className="input text-lg" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/[^\d.]/g, '') })} autoFocus /></div>
        <div><span className="label">Category</span>
          <div className="flex flex-wrap gap-1.5">
            {(known ?? EXPENSE_CATEGORIES).slice(0, 14).map((c) => (
              <button key={c} type="button" onClick={() => setF({ ...f, category: c })} className={`rounded-full px-3 py-1.5 text-xs font-medium ${f.category === c ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700'}`}>{c}</button>
            ))}
          </div>
          <input className="input mt-2" placeholder="Or type a category" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} aria-label="Category" />
        </div>
        <div><span className="label">Paid from</span>
          <div className="grid grid-cols-4 gap-1.5">
            {PAID_FROM.map((m) => <button key={m} type="button" onClick={() => setF({ ...f, paidFrom: m })} className={`rounded-lg py-2 text-xs font-semibold ${f.paidFrom === m ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700'}`}>{METHOD_LABEL[m].replace(' transfer', '')}</button>)}
          </div>
          {f.paidFrom === 'cash' && <p className="mt-1 text-xs text-slate-500">Taken from the cash drawer — reduces Cash on hand.</p>}
        </div>
        <div><label className="label" htmlFor="e-d">Date</label><input id="e-d" type="date" className="input" value={f.date} max={dayKey()} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div><label className="label" htmlFor="e-n">Note <span className="font-normal text-slate-400">(optional)</span></label><input id="e-n" className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
        <button className="btn-primary w-full" onClick={save}>{expense ? 'Save changes' : 'Add expense'}</button>
        {expense && (confirmDel
          ? <button className="btn-danger w-full" onClick={del}>Yes, delete this expense</button>
          : <button className="flex w-full items-center justify-center gap-1.5 text-sm font-medium text-red-600" onClick={() => setConfirmDel(true)}><Trash2 size={15} /> Delete</button>)}
        {expense && <p className="flex items-center justify-center gap-1 text-xs text-slate-400"><Pencil size={12} /> Changes are recorded in the audit log</p>}
      </div>
    </Modal>
  )
}

function DrawerForm({ type, onClose }: { type: CashLog['type']; onClose: () => void }) {
  const { user } = useSession()
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const save = async () => {
    const a = round2(Number(amount))
    if (!(a > 0)) return setErr('Enter the amount.')
    await db.cashLogs.add({ date: new Date().toISOString(), type, amount: a, note: note.trim() || undefined, userId: user.id })
    await logAudit({ userId: user.id, action: type, entity: 'cash-drawer', detail: String(a) })
    onClose()
  }
  const hint = { opening: 'Cash placed in the drawer to start (puhunan / panukli).', 'cash-in': 'e.g. owner added coins for change.', 'cash-out': 'e.g. owner withdrawal, deposit to bank.' }[type]
  return (
    <Modal open onClose={onClose} title={CASH_LABEL[type]}>
      <div className="space-y-3">
        <p className="text-sm text-slate-500">{hint}</p>
        <div><label className="label" htmlFor="d-a">Amount ₱</label><input id="d-a" className="input text-lg" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} autoFocus /></div>
        <input className="input" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
        {err && <p className="text-sm text-red-600">{err}</p>}
        <button className="btn-primary w-full" onClick={save}>Save</button>
      </div>
    </Modal>
  )
}
