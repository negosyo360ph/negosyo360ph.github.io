import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Clock, Download, LogIn, LogOut, Pencil, Plus, UserRound, Users } from 'lucide-react'
import { db, logAudit, type Attendance, type Employee } from '../db'
import { useSession } from '../lib/session'
import { dayKey, money, round2 } from '../lib/format'
import { downloadFile } from '../lib/backup'
import { safeText } from '../lib/exporters'
import { Badge, Card, Empty, Modal, Stat } from '../components/ui'

const time = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }) : '—')
const hours = (a: Attendance) => (a.timeIn && a.timeOut ? Math.max(0, (new Date(a.timeOut).getTime() - new Date(a.timeIn).getTime()) / 3600000) : 0)
const hm = (h: number) => `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}m`

export default function Employees() {
  const { user } = useSession()
  const [tab, setTab] = useState<'today' | 'report' | 'staff'>('today')
  const [editing, setEditing] = useState<Employee | 'new' | null>(null)
  const employees = useLiveQuery(() => db.employees.orderBy('name').toArray(), [])
  const manager = user.role !== 'cashier'

  if (!employees) return <p className="text-slate-400">Loading…</p>
  const active = employees.filter((e) => e.active)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Employees</h1>
        {manager && <button className="btn-primary" onClick={() => setEditing('new')}><Plus size={18} /> Add employee</button>}
      </div>
      <div className="flex w-fit rounded-xl bg-slate-100 p-1">
        {(['today', 'report', 'staff'] as const).filter((t) => manager || t === 'today').map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${tab === t ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'}`}>{{ today: 'Attendance', report: 'Reports', staff: 'Staff' }[t]}</button>
        ))}
      </div>

      {active.length === 0 && tab !== 'staff' ? (
        <Card><Empty icon={<Users />} title="No employees yet" text="Add your staff to track time-in, time-out and their sales." action={manager && <button className="btn-primary mt-2" onClick={() => setEditing('new')}><Plus size={18} /> Add employee</button>} /></Card>
      ) : tab === 'today' ? <TodayBoard employees={active} canEdit={manager} />
        : tab === 'report' ? <Report employees={employees} />
        : <StaffList employees={employees} onEdit={setEditing} />}

      {editing && <EmployeeForm employee={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function TodayBoard({ employees, canEdit }: { employees: Employee[]; canEdit: boolean }) {
  const { user } = useSession()
  const [day, setDay] = useState(dayKey())
  const rows = useLiveQuery(() => db.attendance.where('date').equals(day).toArray(), [day])
  const [edit, setEdit] = useState<{ emp: Employee; rec?: Attendance } | null>(null)
  if (!rows) return null
  const isToday = day === dayKey()
  const recOf = (id: number) => rows.find((r) => r.employeeId === id)
  const present = employees.filter((e) => recOf(e.id!)?.timeIn).length

  const clock = async (e: Employee) => {
    const rec = recOf(e.id!)
    const now = new Date().toISOString()
    if (!rec) await db.attendance.add({ employeeId: e.id!, date: day, timeIn: now })
    else if (!rec.timeOut) await db.attendance.update(rec.id!, { timeOut: now })
    await logAudit({ userId: user.id, action: !rec ? 'time-in' : 'time-out', entity: 'attendance', entityId: e.id, detail: e.name })
  }

  return (
    <>
      <Card className="flex flex-wrap items-center gap-3 p-3">
        <input type="date" className="input w-auto" value={day} max={dayKey()} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Date" />
        <p className="ml-auto text-sm text-slate-600"><b>{present}</b> of {employees.length} present</p>
      </Card>
      <Card>
        <ul className="divide-y divide-slate-100">
          {employees.map((e) => {
            const r = recOf(e.id!)
            const state = !r?.timeIn ? 'out' : !r.timeOut ? 'in' : 'done'
            return (
              <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold ${state === 'in' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{e.name.slice(0, 1)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.name}</span>
                  <span className="text-xs text-slate-500">
                    {state === 'out' ? (isToday ? 'Not in yet' : 'Absent / no record') : `In ${time(r!.timeIn)}${r!.timeOut ? ` · out ${time(r!.timeOut)} · ${hm(hours(r!))}` : ''}`}
                  </span>
                </span>
                {canEdit && <button className="rounded-lg p-2 text-slate-400 hover:text-slate-700" aria-label={`Edit time for ${e.name}`} onClick={() => setEdit({ emp: e, rec: r })}><Pencil size={16} /></button>}
                {isToday && state !== 'done' && (
                  <button className={state === 'out' ? 'btn-primary px-3' : 'btn-ghost px-3'} onClick={() => clock(e)}>
                    {state === 'out' ? <><LogIn size={16} /> Time in</> : <><LogOut size={16} /> Time out</>}
                  </button>
                )}
                {state === 'done' && <Badge tone="green">Done</Badge>}
              </li>
            )
          })}
        </ul>
      </Card>
      {edit && <TimeEdit day={day} emp={edit.emp} rec={edit.rec} onClose={() => setEdit(null)} />}
    </>
  )
}

function TimeEdit({ day, emp, rec, onClose }: { day: string; emp: Employee; rec?: Attendance; onClose: () => void }) {
  const { user } = useSession()
  const toHHMM = (iso?: string) => (iso ? new Date(iso).toTimeString().slice(0, 5) : '')
  const [tin, setTin] = useState(toHHMM(rec?.timeIn))
  const [tout, setTout] = useState(toHHMM(rec?.timeOut))
  const [note, setNote] = useState(rec?.note ?? '')
  const [err, setErr] = useState('')
  const save = async () => {
    if (tin && tout && tout <= tin) return setErr('Time out must be after time in.')
    const iso = (t: string) => (t ? new Date(`${day}T${t}:00`).toISOString() : undefined)
    const data = { timeIn: iso(tin), timeOut: iso(tout), note: note.trim() || undefined }
    if (rec) {
      if (!tin && !tout) await db.attendance.delete(rec.id!)
      else await db.attendance.update(rec.id!, data)
    } else if (tin) await db.attendance.add({ employeeId: emp.id!, date: day, ...data })
    await logAudit({ userId: user.id, action: 'edit', entity: 'attendance', entityId: emp.id, detail: `${emp.name} ${day} ${tin}-${tout}` })
    onClose()
  }
  return (
    <Modal open onClose={onClose} title={`${emp.name} · ${new Date(`${day}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}`}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="t-in">Time in</label><input id="t-in" type="time" className="input" value={tin} onChange={(e) => setTin(e.target.value)} /></div>
          <div><label className="label" htmlFor="t-out">Time out</label><input id="t-out" type="time" className="input" value={tout} onChange={(e) => setTout(e.target.value)} /></div>
        </div>
        <input className="input" placeholder="Note, e.g. half day, forgot to time out" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
        <p className="text-xs text-slate-500">Clear both times to remove the record. Edits are saved in the audit log.</p>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <button className="btn-primary w-full" onClick={save}>Save</button>
      </div>
    </Modal>
  )
}

function Report({ employees }: { employees: Employee[] }) {
  const { business } = useSession()
  const [month, setMonth] = useState(dayKey().slice(0, 7))
  const data = useLiveQuery(async () => {
    const start = new Date(`${month}-01T00:00:00`), end = new Date(start.getFullYear(), start.getMonth() + 1, 1)
    const [att, users, sales] = await Promise.all([
      db.attendance.where('date').between(`${month}-01`, `${month}-31`, true, true).toArray(),
      db.users.toArray(),
      db.sales.where('date').between(start.toISOString(), end.toISOString(), true, false).and((s) => s.status === 'completed').toArray(),
    ])
    return { att, users, sales }
  }, [month])

  const rows = useMemo(() => {
    if (!data) return []
    return employees.filter((e) => e.active || data.att.some((a) => a.employeeId === e.id)).map((e) => {
      const recs = data.att.filter((a) => a.employeeId === e.id && a.timeIn)
      const hrs = recs.reduce((a, r) => a + hours(r), 0)
      const ins = recs.map((r) => new Date(r.timeIn!)).map((d) => d.getHours() * 60 + d.getMinutes())
      const avgIn = ins.length ? Math.round(ins.reduce((a, b) => a + b, 0) / ins.length) : null
      const linked = data.users.filter((u) => u.employeeId === e.id).map((u) => u.id)
      const mySales = data.sales.filter((s) => s.userId != null && linked.includes(s.userId))
      return {
        e, days: recs.length, hrs, missingOut: recs.filter((r) => !r.timeOut).length,
        avgIn: avgIn == null ? '—' : new Date(2000, 0, 1, Math.floor(avgIn / 60), avgIn % 60).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }),
        pay: round2(recs.length * (e.dailyRate ?? 0)), salesCount: mySales.length, salesTotal: round2(mySales.reduce((a, s) => a + s.total, 0)), linked: linked.length > 0,
      }
    })
  }, [data, employees])

  if (!data) return null
  const exportCsv = () => {
    const names = new Map(employees.map((e) => [e.id!, e.name]))
    const lines = [['Date', 'Employee', 'Time in', 'Time out', 'Hours', 'Note'].join(',')]
    for (const a of [...data.att].sort((x, y) => x.date.localeCompare(y.date)))
      lines.push([a.date, names.get(a.employeeId) ?? '', time(a.timeIn), time(a.timeOut), hours(a).toFixed(2), a.note ?? ''].map((v) => `"${safeText(String(v)).replace(/"/g, '""')}"`).join(','))
    downloadFile(`${business.name.replace(/\W+/g, '-').toLowerCase()}-attendance-${month}.csv`, lines.join('\n'), 'text/csv')
  }

  return (
    <>
      <Card className="flex flex-wrap items-center gap-3 p-3">
        <input type="month" className="input w-auto" value={month} max={dayKey().slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" />
        <button className="btn-ghost ml-auto" onClick={exportCsv}><Download size={17} /> Export CSV</button>
      </Card>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Days worked (all staff)" value={String(rows.reduce((a, r) => a + r.days, 0))} icon={<Clock size={17} />} />
        <Stat label="Estimated wages" value={money(rows.reduce((a, r) => a + r.pay, 0))} icon={<UserRound size={17} />} tone="amber" sub="Days × daily rate (not payroll)" />
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-sm">
          <thead><tr className="border-b border-slate-100 text-left text-xs font-semibold text-slate-500">
            <th className="px-4 py-2.5">Employee</th><th className="px-2 text-right">Days</th><th className="px-2 text-right">Hours</th><th className="px-2 text-right">Avg time in</th><th className="px-2 text-right">Est. pay</th><th className="px-4 text-right">Sales</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.e.id}>
                <td className="px-4 py-2.5"><span className="font-medium">{r.e.name}</span>{r.missingOut > 0 && <span className="ml-2 text-xs text-amber-700">{r.missingOut} no time-out</span>}</td>
                <td className="px-2 text-right tabular-nums">{r.days}</td>
                <td className="px-2 text-right tabular-nums">{hm(r.hrs)}</td>
                <td className="px-2 text-right tabular-nums">{r.avgIn}</td>
                <td className="px-2 text-right tabular-nums">{r.e.dailyRate ? money(r.pay) : '—'}</td>
                <td className="px-4 text-right tabular-nums">{r.linked ? `${money(r.salesTotal)} · ${r.salesCount}` : <span className="text-xs text-slate-400">no app account</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-slate-500">Sales show for employees linked to a cashier account (Staff tab → Edit → App account). Estimated pay is a guide only, not a payroll computation.</p>
    </>
  )
}

function StaffList({ employees, onEdit }: { employees: Employee[]; onEdit: (e: Employee) => void }) {
  const users = useLiveQuery(() => db.users.toArray(), [])
  return (
    <Card>
      {employees.length === 0 ? <Empty icon={<Users />} title="No employees yet" /> : (
        <ul className="divide-y divide-slate-100">
          {employees.map((e) => {
            const acct = users?.find((u) => u.employeeId === e.id)
            return (
              <li key={e.id}>
                <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => onEdit(e)}>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">{e.name.slice(0, 1)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.name}</span>
                    <span className="text-xs text-slate-500">{e.position || 'Staff'}{e.phone && ` · ${e.phone}`}{e.dailyRate ? ` · ${money(e.dailyRate)}/day` : ''}{acct && ` · app: ${acct.name}`}</span>
                  </span>
                  {!e.active && <Badge>Inactive</Badge>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function EmployeeForm({ employee, onClose }: { employee: Employee | null; onClose: () => void }) {
  const { user } = useSession()
  const users = useLiveQuery(() => db.users.filter((u) => u.role !== 'owner').toArray(), [])
  const currentLink = users?.find((u) => u.employeeId === employee?.id && employee?.id != null)
  const [f, setF] = useState({ name: employee?.name ?? '', position: employee?.position ?? '', phone: employee?.phone ?? '', dailyRate: employee?.dailyRate ? String(employee.dailyRate) : '', active: employee?.active ?? true })
  const [link, setLink] = useState<number | '' | undefined>(undefined)
  const [err, setErr] = useState('')
  const linkValue = link === undefined ? currentLink?.id ?? '' : link

  const save = async () => {
    if (f.name.trim().length < 2) return setErr('Enter the employee name.')
    const data = { name: f.name.trim(), position: f.position.trim() || undefined, phone: f.phone.trim() || undefined, dailyRate: Number(f.dailyRate) || undefined, active: f.active }
    let id = employee?.id
    if (employee) await db.employees.update(employee.id!, data)
    else id = (await db.employees.add({ ...data, createdAt: new Date().toISOString() })) as number
    if (link !== undefined) {
      if (currentLink) await db.users.update(currentLink.id!, { employeeId: undefined })
      if (link) await db.users.update(link, { employeeId: id })
    }
    await logAudit({ userId: user.id, action: employee ? 'update' : 'create', entity: 'employee', entityId: id, detail: data.name })
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={employee ? 'Edit employee' : 'Add employee'}>
      <div className="space-y-3">
        <div><label className="label" htmlFor="em-n">Name</label><input id="em-n" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="em-p">Position</label><input id="em-p" className="input" placeholder="e.g. Tindera, Stylist" value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} /></div>
          <div><label className="label" htmlFor="em-r">Daily rate ₱</label><input id="em-r" className="input" inputMode="decimal" value={f.dailyRate} onChange={(e) => setF({ ...f, dailyRate: e.target.value.replace(/[^\d.]/g, '') })} /></div>
        </div>
        <div><label className="label" htmlFor="em-ph">Phone</label><input id="em-ph" className="input" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
        <div><label className="label" htmlFor="em-l">App account <span className="font-normal text-slate-400">(to track their sales)</span></label>
          <select id="em-l" className="input" value={linkValue} onChange={(e) => setLink(e.target.value ? Number(e.target.value) : '')}>
            <option value="">None</option>
            {users?.filter((u) => !u.employeeId || u.employeeId === employee?.id).map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
          </select>
          {users?.length === 0 && <p className="mt-1 text-xs text-slate-500">Add a cashier account in Settings first.</p>}
        </div>
        {employee && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={!f.active} onChange={(e) => setF({ ...f, active: !e.target.checked })} /> No longer working here</label>}
        {err && <p className="text-sm text-red-600">{err}</p>}
        <button className="btn-primary w-full" onClick={save}>{employee ? 'Save' : 'Add employee'}</button>
      </div>
    </Modal>
  )
}
