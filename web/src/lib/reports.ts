import { db } from '../db'
import { addDays, dayKey, round2, startOfDay, startOfMonth } from './format'
import { METHOD_LABEL } from './sales'
import { allAccounts } from './utang'
import { MOVE_LABEL } from './inventory'

/** All reports are computed on the device from IndexedDB — no server, no paid analytics. */

export type Cell = string | number
export type Kind = 'text' | 'money' | 'number'
export interface Column { label: string; kind?: Kind }
export interface Table { title: string; columns: Column[]; rows: Cell[][]; totals?: Cell[]; note?: string }
export interface Summary { label: string; value: number; kind?: Kind; tone?: 'good' | 'bad' }
export interface Report { id: ReportId; title: string; period: string; summary: Summary[]; tables: Table[] }

export type ReportId = 'sales' | 'profit' | 'expenses' | 'inventory' | 'stock' | 'utang' | 'attendance'

export const REPORTS: { id: ReportId; title: string; text: string; needsRange: boolean; managerOnly?: boolean; module?: string }[] = [
  { id: 'sales', title: 'Sales', text: 'Daily sales, payments, top items, cashiers', needsRange: true },
  { id: 'profit', title: 'Profit estimate', text: 'Sales, cost of goods, expenses, net', needsRange: true, managerOnly: true },
  { id: 'expenses', title: 'Expenses', text: 'By category and day', needsRange: true, managerOnly: true, module: 'expenses' },
  { id: 'inventory', title: 'Inventory valuation', text: 'Stock on hand at cost and selling price', needsRange: false, managerOnly: true, module: 'inventory' },
  { id: 'stock', title: 'Stock movement', text: 'In, sold, damaged, adjusted per item', needsRange: true, managerOnly: true, module: 'inventory' },
  { id: 'utang', title: 'Customer balances', text: 'Who owes, how much, overdue', needsRange: false, module: 'utang' },
  { id: 'attendance', title: 'Employee attendance', text: 'Days and hours per employee', needsRange: true, managerOnly: true, module: 'employees' },
]

export interface Range { start: Date; end: Date; label: string; key: string }

export function presetRange(key: string, custom?: { from: string; to: string }): Range {
  const today = startOfDay()
  const fmt = (d: Date) => d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
  const mk = (start: Date, end: Date, label: string): Range => ({ start, end, label, key })
  switch (key) {
    case 'today': return mk(today, addDays(today, 1), `Today, ${fmt(today)}`)
    case 'yesterday': return mk(addDays(today, -1), today, `Yesterday, ${fmt(addDays(today, -1))}`)
    case '7d': return mk(addDays(today, -6), addDays(today, 1), `Last 7 days (${fmt(addDays(today, -6))} – ${fmt(today)})`)
    case 'month': return mk(startOfMonth(), addDays(today, 1), today.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }))
    case 'lastmonth': {
      const s = new Date(today.getFullYear(), today.getMonth() - 1, 1)
      return mk(s, startOfMonth(), s.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }))
    }
    default: {
      const from = new Date(`${custom?.from ?? dayKey()}T00:00:00`)
      const to = addDays(new Date(`${custom?.to ?? dayKey()}T00:00:00`), 1)
      return mk(from, to, `${fmt(from)} – ${fmt(addDays(to, -1))}`)
    }
  }
}

const iso = (r: Range) => [r.start.toISOString(), r.end.toISOString()] as const
const sum = (xs: number[]) => round2(xs.reduce((a, b) => a + b, 0))
const dayLabel = (k: string) => new Date(`${k}T00:00:00`).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' })

async function salesIn(r: Range) {
  const [a, b] = iso(r)
  return db.sales.where('date').between(a, b, true, false).toArray()
}

export async function buildReport(id: ReportId, r: Range, showProfit: boolean): Promise<Report> {
  switch (id) {
    case 'sales': return salesReport(r, showProfit)
    case 'profit': return profitReport(r)
    case 'expenses': return expensesReport(r)
    case 'inventory': return inventoryReport()
    case 'stock': return stockReport(r)
    case 'utang': return utangReport()
    case 'attendance': return attendanceReport(r)
  }
}

async function salesReport(r: Range, showProfit: boolean): Promise<Report> {
  const all = await salesIn(r)
  const sales = all.filter((s) => s.status === 'completed')
  const cancelled = all.filter((s) => s.status === 'cancelled')
  const [cats, products, users] = await Promise.all([db.categories.toArray(), db.products.toArray(), db.users.toArray()])
  const catOf = new Map(products.map((p) => [p.id!, cats.find((c) => c.id === p.categoryId)?.name ?? 'No category']))
  const cost = (s: (typeof sales)[number]) => s.items.reduce((a, i) => a + i.qty * i.cost, 0)
  const total = sum(sales.map((s) => s.total))

  const days = new Map<string, { n: number; total: number; gp: number }>()
  for (const s of sales) {
    const k = dayKey(s.date); const d = days.get(k) ?? { n: 0, total: 0, gp: 0 }
    d.n++; d.total += s.total; d.gp += s.total - cost(s); days.set(k, d)
  }
  const byDay: Table = {
    title: 'Sales by day',
    columns: [{ label: 'Date' }, { label: 'Transactions', kind: 'number' }, { label: 'Sales', kind: 'money' }, ...(showProfit ? [{ label: 'Gross profit', kind: 'money' as Kind }] : [])],
    rows: [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, d]) => [dayLabel(k), d.n, round2(d.total), ...(showProfit ? [round2(d.gp)] : [])]),
    totals: ['Total', sales.length, total, ...(showProfit ? [sum(sales.map((s) => s.total - cost(s)))] : [])],
  }

  const pay = new Map<string, { n: number; t: number }>()
  for (const s of sales) { const p = pay.get(s.paymentMethod) ?? { n: 0, t: 0 }; p.n++; p.t += s.total; pay.set(s.paymentMethod, p) }
  const byPayment: Table = {
    title: 'By payment method', columns: [{ label: 'Method' }, { label: 'Transactions', kind: 'number' }, { label: 'Amount', kind: 'money' }, { label: 'Share' }],
    rows: [...pay.entries()].sort((a, b) => b[1].t - a[1].t).map(([m, p]) => [METHOD_LABEL[m as keyof typeof METHOD_LABEL], p.n, round2(p.t), total ? `${Math.round((p.t / total) * 100)}%` : '0%']),
  }

  // Item revenue is after spreading each sale's discount proportionally.
  const items = new Map<number, { name: string; cat: string; qty: number; rev: number; cost: number }>()
  for (const s of sales) {
    const factor = s.subtotal ? s.total / s.subtotal : 1
    for (const i of s.items) {
      const x = items.get(i.productId) ?? { name: i.name, cat: catOf.get(i.productId) ?? 'No category', qty: 0, rev: 0, cost: 0 }
      x.qty += i.qty; x.rev += i.qty * i.price * factor; x.cost += i.qty * i.cost; items.set(i.productId, x)
    }
  }
  const itemRows = [...items.values()].sort((a, b) => b.rev - a.rev)
  const byItem: Table = {
    title: 'Items sold',
    columns: [{ label: 'Item' }, { label: 'Category' }, { label: 'Qty', kind: 'number' }, { label: 'Sales', kind: 'money' }, ...(showProfit ? [{ label: 'Gross profit', kind: 'money' as Kind }] : [])],
    rows: itemRows.map((x) => [x.name, x.cat, round2(x.qty), round2(x.rev), ...(showProfit ? [round2(x.rev - x.cost)] : [])]),
  }
  const catMap = new Map<string, number>()
  for (const x of itemRows) catMap.set(x.cat, (catMap.get(x.cat) ?? 0) + x.rev)
  const byCat: Table = { title: 'By category', columns: [{ label: 'Category' }, { label: 'Sales', kind: 'money' }], rows: [...catMap.entries()].sort((a, b) => b[1] - a[1]).map(([c, v]) => [c, round2(v)]) }

  const cashier = new Map<string, { n: number; t: number }>()
  for (const s of sales) { const name = users.find((u) => u.id === s.userId)?.name ?? 'Unknown'; const c = cashier.get(name) ?? { n: 0, t: 0 }; c.n++; c.t += s.total; cashier.set(name, c) }
  const byCashier: Table = { title: 'By cashier', columns: [{ label: 'Cashier' }, { label: 'Transactions', kind: 'number' }, { label: 'Sales', kind: 'money' }], rows: [...cashier.entries()].map(([n, c]) => [n, c.n, round2(c.t)]) }

  const tables = [byDay, byPayment, byItem, byCat, byCashier]
  if (cancelled.length) tables.push({
    title: 'Cancelled sales', columns: [{ label: 'Receipt' }, { label: 'Date' }, { label: 'Amount', kind: 'money' }, { label: 'Reason' }],
    rows: cancelled.map((s) => [`#${String(s.id).padStart(6, '0')}`, new Date(s.date).toLocaleString('en-PH'), s.total, s.cancelReason ?? '']),
  })

  return {
    id: 'sales', title: 'Sales report', period: r.label, tables,
    summary: [
      { label: 'Total sales', value: total, kind: 'money' },
      { label: 'Transactions', value: sales.length, kind: 'number' },
      { label: 'Average sale', value: sales.length ? round2(total / sales.length) : 0, kind: 'money' },
      { label: 'Discounts given', value: sum(sales.map((s) => s.discount)), kind: 'money' },
      { label: 'Cancelled', value: sum(cancelled.map((s) => s.total)), kind: 'money', tone: cancelled.length ? 'bad' : undefined },
    ],
  }
}

async function profitReport(r: Range): Promise<Report> {
  const [a, b] = iso(r)
  const [sales, expenses] = await Promise.all([salesIn(r), db.expenses.where('date').between(a, b, true, false).toArray()])
  const done = sales.filter((s) => s.status === 'completed')
  const revenue = sum(done.map((s) => s.total))
  const cogs = sum(done.map((s) => s.items.reduce((x, i) => x + i.qty * i.cost, 0)))
  const exp = sum(expenses.map((e) => e.amount))
  const cat = new Map<string, number>()
  for (const e of expenses) cat.set(e.category, (cat.get(e.category) ?? 0) + e.amount)
  const gross = round2(revenue - cogs)
  const net = round2(gross - exp)
  const pct = (v: number) => (revenue ? `${Math.round((v / revenue) * 1000) / 10}%` : '—')
  return {
    id: 'profit', title: 'Profit estimate', period: r.label,
    summary: [
      { label: 'Sales', value: revenue, kind: 'money' },
      { label: 'Gross profit', value: gross, kind: 'money', tone: gross >= 0 ? 'good' : 'bad' },
      { label: 'Expenses', value: exp, kind: 'money' },
      { label: 'Net profit (est.)', value: net, kind: 'money', tone: net >= 0 ? 'good' : 'bad' },
    ],
    tables: [
      {
        title: 'Profit and loss (estimate)', columns: [{ label: 'Line' }, { label: 'Amount', kind: 'money' }, { label: '% of sales' }],
        rows: [
          ['Sales (after discounts)', revenue, pct(revenue)],
          ['Less: cost of goods sold', -cogs, pct(cogs)],
          ['Gross profit', gross, pct(gross)],
          ...[...cat.entries()].sort((x, y) => y[1] - x[1]).map(([c, v]) => [`Less: ${c}`, -round2(v), pct(v)] as Cell[]),
          ['Net profit (estimate)', net, pct(net)],
        ],
        note: 'Cost of goods uses each product’s cost at the time of sale. Stock purchases are not expenses; their cost is counted when items sell. Estimate only — not for tax filing.',
      },
    ],
  }
}

async function expensesReport(r: Range): Promise<Report> {
  const [a, b] = iso(r)
  const ex = (await db.expenses.where('date').between(a, b, true, false).toArray()).sort((x, y) => x.date.localeCompare(y.date))
  const total = sum(ex.map((e) => e.amount))
  const cat = new Map<string, { n: number; t: number }>()
  for (const e of ex) { const c = cat.get(e.category) ?? { n: 0, t: 0 }; c.n++; c.t += e.amount; cat.set(e.category, c) }
  const from = new Map<string, number>()
  for (const e of ex) from.set(e.paidFrom, (from.get(e.paidFrom) ?? 0) + e.amount)
  return {
    id: 'expenses', title: 'Expenses report', period: r.label,
    summary: [{ label: 'Total expenses', value: total, kind: 'money' }, { label: 'Entries', value: ex.length, kind: 'number' }, { label: 'Paid in cash', value: round2(from.get('cash') ?? 0), kind: 'money' }],
    tables: [
      { title: 'By category', columns: [{ label: 'Category' }, { label: 'Entries', kind: 'number' }, { label: 'Amount', kind: 'money' }, { label: 'Share' }],
        rows: [...cat.entries()].sort((x, y) => y[1].t - x[1].t).map(([c, v]) => [c, v.n, round2(v.t), total ? `${Math.round((v.t / total) * 100)}%` : '']), totals: ['Total', ex.length, total, '100%'] },
      { title: 'All expenses', columns: [{ label: 'Date' }, { label: 'Category' }, { label: 'Paid from' }, { label: 'Note' }, { label: 'Amount', kind: 'money' }],
        rows: ex.map((e) => [dayLabel(dayKey(e.date)), e.category, METHOD_LABEL[e.paidFrom], e.note ?? '', e.amount]), totals: ['Total', '', '', '', total] },
    ],
  }
}

async function inventoryReport(): Promise<Report> {
  const [products, cats] = await Promise.all([db.products.filter((p) => p.active && p.trackStock !== false).toArray(), db.categories.toArray()])
  const rows = products.sort((a, b) => a.name.localeCompare(b.name)).map((p) => {
    const q = Math.max(0, p.stock)
    return [p.name, cats.find((c) => c.id === p.categoryId)?.name ?? '', p.stock, p.unit, p.cost, p.price, round2(q * p.cost), round2(q * p.price), p.stock <= 0 ? 'Out' : p.stock <= p.lowStock ? 'Low' : 'OK'] as Cell[]
  })
  const atCost = sum(rows.map((r) => r[6] as number)), atPrice = sum(rows.map((r) => r[7] as number))
  return {
    id: 'inventory', title: 'Inventory valuation', period: `As of ${new Date().toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}`,
    summary: [
      { label: 'Items in stock', value: products.filter((p) => p.stock > 0).length, kind: 'number' },
      { label: 'Value at cost', value: atCost, kind: 'money' },
      { label: 'Value at selling price', value: atPrice, kind: 'money' },
      { label: 'Potential gross profit', value: round2(atPrice - atCost), kind: 'money', tone: 'good' },
    ],
    tables: [{
      title: 'Stock on hand',
      columns: [{ label: 'Item' }, { label: 'Category' }, { label: 'Stock', kind: 'number' }, { label: 'Unit' }, { label: 'Cost', kind: 'money' }, { label: 'Price', kind: 'money' }, { label: 'Value at cost', kind: 'money' }, { label: 'Value at price', kind: 'money' }, { label: 'Status' }],
      rows, totals: ['Total', '', '', '', '', '', atCost, atPrice, ''],
    }],
  }
}

async function stockReport(r: Range): Promise<Report> {
  const [a, b] = iso(r)
  const [products, moves] = await Promise.all([db.products.filter((p) => p.trackStock !== false).toArray(), db.stockMoves.where('date').aboveOrEqual(a).toArray()])
  const rows: Cell[][] = []
  let totalIn = 0, totalSold = 0, totalDamaged = 0
  for (const p of products.sort((x, y) => x.name.localeCompare(y.name))) {
    const mine = moves.filter((m) => m.productId === p.id)
    const after = mine.filter((m) => m.date >= b).reduce((x, m) => x + m.qty, 0)
    const inside = mine.filter((m) => m.date < b)
    const end = round2(p.stock - after)
    const net = inside.reduce((x, m) => x + m.qty, 0)
    const start = round2(end - net)
    const by = (types: string[]) => round2(inside.filter((m) => types.includes(m.type)).reduce((x, m) => x + m.qty, 0))
    const received = by(['in', 'receive']), sold = -by(['sale', 'cancel']), damaged = -by(['damaged']), adjusted = by(['adjust']), out = -by(['out'])
    if (!inside.length && !p.active) continue
    totalIn += received; totalSold += sold; totalDamaged += damaged
    rows.push([p.name, start, received, sold, damaged, out, adjusted, end])
  }
  return {
    id: 'stock', title: 'Stock movement', period: r.label,
    summary: [
      { label: 'Units received', value: round2(totalIn), kind: 'number' },
      { label: 'Units sold', value: round2(totalSold), kind: 'number' },
      { label: 'Units damaged', value: round2(totalDamaged), kind: 'number', tone: totalDamaged ? 'bad' : undefined },
    ],
    tables: [{
      title: 'Movement per item',
      columns: [{ label: 'Item' }, { label: 'Start', kind: 'number' }, { label: MOVE_LABEL.in.replace('Stock-in', 'Received'), kind: 'number' }, { label: 'Sold', kind: 'number' }, { label: 'Damaged', kind: 'number' }, { label: 'Stock-out', kind: 'number' }, { label: 'Adjusted', kind: 'number' }, { label: 'End', kind: 'number' }],
      rows, note: 'Received includes stock-in and supplier deliveries. Sold is net of cancelled sales.',
    }],
  }
}

async function utangReport(): Promise<Report> {
  const accs = (await allAccounts()).filter((a) => a.balance > 0.009).sort((a, b) => b.overdue - a.overdue || b.balance - a.balance)
  const total = sum(accs.map((a) => a.balance)), overdue = sum(accs.map((a) => a.overdue))
  const d = (x?: string) => (x ? new Date(x).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '')
  return {
    id: 'utang', title: 'Customer balances', period: `As of ${new Date().toLocaleDateString('en-PH', { dateStyle: 'medium' })}`,
    summary: [{ label: 'Total utang', value: total, kind: 'money' }, { label: 'Overdue', value: overdue, kind: 'money', tone: overdue ? 'bad' : undefined }, { label: 'Customers owing', value: accs.length, kind: 'number' }],
    tables: [{
      title: 'Balances', columns: [{ label: 'Customer' }, { label: 'Phone' }, { label: 'Balance', kind: 'money' }, { label: 'Overdue', kind: 'money' }, { label: 'Oldest due' }, { label: 'Last payment' }],
      rows: accs.map((a) => [a.customer.name, a.customer.phone ?? '', a.balance, a.overdue, d(a.oldestDue), d(a.lastPayment)]),
      totals: ['Total', '', total, overdue, '', ''],
    }],
  }
}

async function attendanceReport(r: Range): Promise<Report> {
  const from = dayKey(r.start), to = dayKey(addDays(r.end, -1))
  const [emps, att] = await Promise.all([db.employees.toArray(), db.attendance.where('date').between(from, to, true, true).toArray()])
  const hrs = (a: (typeof att)[number]) => (a.timeIn && a.timeOut ? Math.max(0, (new Date(a.timeOut).getTime() - new Date(a.timeIn).getTime()) / 3600000) : 0)
  const t = (x?: string) => (x ? new Date(x).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }) : '')
  const per = emps.filter((e) => e.active || att.some((a) => a.employeeId === e.id)).map((e) => {
    const mine = att.filter((a) => a.employeeId === e.id && a.timeIn)
    const h = round2(mine.reduce((x, a) => x + hrs(a), 0))
    return [e.name, e.position ?? '', mine.length, h, mine.filter((a) => !a.timeOut).length, e.dailyRate ?? 0, round2(mine.length * (e.dailyRate ?? 0))] as Cell[]
  })
  const name = new Map(emps.map((e) => [e.id!, e.name]))
  return {
    id: 'attendance', title: 'Employee attendance', period: r.label,
    summary: [{ label: 'Days worked', value: sum(per.map((p) => p[2] as number)), kind: 'number' }, { label: 'Hours', value: sum(per.map((p) => p[3] as number)), kind: 'number' }, { label: 'Estimated wages', value: sum(per.map((p) => p[6] as number)), kind: 'money' }],
    tables: [
      { title: 'Per employee', columns: [{ label: 'Employee' }, { label: 'Position' }, { label: 'Days', kind: 'number' }, { label: 'Hours', kind: 'number' }, { label: 'No time-out', kind: 'number' }, { label: 'Daily rate', kind: 'money' }, { label: 'Est. pay', kind: 'money' }], rows: per,
        note: 'Estimated pay = days worked × daily rate. A guide only, not a payroll computation.' },
      { title: 'Daily log', columns: [{ label: 'Date' }, { label: 'Employee' }, { label: 'Time in' }, { label: 'Time out' }, { label: 'Hours', kind: 'number' }, { label: 'Note' }],
        rows: att.sort((a, b) => a.date.localeCompare(b.date)).map((a) => [dayLabel(a.date), name.get(a.employeeId) ?? '', t(a.timeIn), t(a.timeOut), round2(hrs(a)), a.note ?? '']) },
    ],
  }
}
