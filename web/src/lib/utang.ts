import { db, logAudit, type Customer, type UtangPayment } from '../db'
import { round2 } from './format'

/**
 * Utang rules (all local):
 * - Charges = completed utang sales + manual utang entries. Cancelled sales don't count.
 * - Payments are applied to the oldest charge first, so we know exactly which charges are still unpaid and overdue.
 */

export interface LedgerEntry {
  key: string
  date: string
  kind: 'sale' | 'charge' | 'payment'
  label: string
  debit: number
  credit: number
  balance: number
  dueDate?: string
  refId?: number
  method?: string
  note?: string
}

export interface CustomerAccount {
  customer: Customer
  balance: number
  overdue: number // amount past due
  oldestDue?: string // earliest due date among unpaid charges
  lastPayment?: string
  entries: LedgerEntry[]
}

const EPS = 0.009

async function loadAll() {
  const [customers, sales, charges, payments] = await Promise.all([
    db.customers.toArray(),
    db.sales.where('paymentMethod').equals('utang').and((s) => s.status === 'completed').toArray(),
    db.utangCharges.toArray(),
    db.utangPayments.toArray(),
  ])
  return { customers, sales, charges, payments }
}

function buildAccount(customer: Customer, d: Awaited<ReturnType<typeof loadAll>>, now = new Date().toISOString()): CustomerAccount {
  const cid = customer.id!
  const debits: LedgerEntry[] = [
    ...d.sales.filter((s) => s.customerId === cid).map((s) => ({
      key: `s${s.id}`, date: s.date, kind: 'sale' as const,
      label: s.items.map((i) => `${i.qty}× ${i.name}`).join(', ') || 'Sale',
      debit: s.total, credit: 0, balance: 0, dueDate: s.dueDate, refId: s.id,
    })),
    ...d.charges.filter((c) => c.customerId === cid).map((c) => ({
      key: `c${c.id}`, date: c.date, kind: 'charge' as const, label: c.note || 'Utang added manually',
      debit: c.amount, credit: 0, balance: 0, dueDate: c.dueDate, refId: c.id,
    })),
  ]
  const credits: LedgerEntry[] = d.payments.filter((p) => p.customerId === cid).map((p) => ({
    key: `p${p.id}`, date: p.date, kind: 'payment' as const, label: 'Payment', debit: 0, credit: p.amount, balance: 0,
    refId: p.id, method: p.method, note: p.note,
  }))
  const entries = [...debits, ...credits].sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'payment' ? 1 : -1))
  let bal = 0
  for (const e of entries) { bal = round2(bal + e.debit - e.credit); e.balance = bal }

  // FIFO: pay off the oldest charges first
  let paid = credits.reduce((a, c) => a + c.credit, 0)
  let overdue = 0
  let oldestDue: string | undefined
  for (const c of debits.sort((a, b) => a.date.localeCompare(b.date))) {
    const covered = Math.min(paid, c.debit)
    paid -= covered
    const open = c.debit - covered
    if (open > EPS) {
      if (c.dueDate && (!oldestDue || c.dueDate < oldestDue)) oldestDue = c.dueDate
      if (c.dueDate && c.dueDate < now) overdue += open
    }
  }
  const lastPayment = credits.map((c) => c.date).sort().pop()
  return { customer, balance: round2(bal), overdue: round2(overdue), oldestDue, lastPayment, entries: entries.reverse() }
}

export async function allAccounts(): Promise<CustomerAccount[]> {
  const d = await loadAll()
  return d.customers.map((c) => buildAccount(c, d))
}

export async function account(customerId: number): Promise<CustomerAccount | null> {
  const c = await db.customers.get(customerId)
  if (!c) return null
  return buildAccount(c, await loadAll())
}

export async function customerBalance(customerId: number): Promise<number> {
  return (await account(customerId))?.balance ?? 0
}

export async function recordPayment(p: Omit<UtangPayment, 'id' | 'date'> & { date?: string }) {
  const amount = round2(p.amount)
  if (!(amount > 0)) throw new Error('Enter the amount paid.')
  const bal = await customerBalance(p.customerId)
  if (amount > bal + EPS) throw new Error(`That's more than the balance of ₱${bal.toFixed(2)}.`)
  const id = await db.utangPayments.add({ ...p, amount, date: p.date ?? new Date().toISOString() })
  await logAudit({ userId: p.userId, action: 'payment', entity: 'utang', entityId: p.customerId, detail: `${p.method} ${amount}` })
  return id
}

export async function addCharge(customerId: number, amount: number, note: string, dueDate: string | undefined, userId?: number) {
  const a = round2(amount)
  if (!(a > 0)) throw new Error('Enter the amount.')
  await db.utangCharges.add({ customerId, amount: a, note: note.trim() || undefined, dueDate, date: new Date().toISOString(), userId })
  await logAudit({ userId, action: 'charge', entity: 'utang', entityId: customerId, detail: `${a} ${note}` })
}

/** Deleting a payment or manual charge is allowed for owners/managers to fix mistakes; it is logged. */
export async function deleteEntry(e: LedgerEntry, userId?: number) {
  if (e.kind === 'payment') await db.utangPayments.delete(e.refId!)
  else if (e.kind === 'charge') await db.utangCharges.delete(e.refId!)
  else throw new Error('Cancel the sale in POS → Sales history instead.')
  await logAudit({ userId, action: 'delete', entity: `utang-${e.kind}`, entityId: e.refId, detail: `${e.debit || e.credit}` })
}

export function reminderText(acc: CustomerAccount, businessName: string, phone?: string) {
  const amt = `₱${acc.balance.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
  const due = acc.oldestDue ? ` It was due on ${new Date(acc.oldestDue).toLocaleDateString('en-PH', { month: 'long', day: 'numeric' })}.` : ''
  return `Hi ${acc.customer.name}! Friendly reminder from ${businessName}: your remaining balance is ${amt}.${due} You can pay in the store${phone ? ` or via GCash to ${phone}` : ''}. Salamat po! 😊`
}

/** Share through the phone's share sheet (Messenger, SMS app, Viber) — free, no SMS gateway. */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'failed'> {
  const bridge = (window as unknown as { N360Android?: { shareText?: (t: string) => void } }).N360Android
  if (bridge?.shareText) { bridge.shareText(text); return 'shared' }
  if (navigator.share) {
    try { await navigator.share({ text }); return 'shared' } catch { /* cancelled or unsupported, fall back */ }
  }
  try { await navigator.clipboard.writeText(text); return 'copied' } catch { return 'failed' }
}
