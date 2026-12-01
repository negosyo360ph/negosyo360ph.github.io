import { db, logAudit, type Purchase, type PurchaseItem, type Supplier, type SupplierPayment } from '../db'
import { dateTime, round2 } from './format'

/** Supplier rules: only received purchases create a balance owed; payments reduce it. */

export interface SupplierAccount {
  supplier: Supplier
  owed: number
  purchased: number // total received
  paid: number
  open: number // purchase orders not yet received
  lastPurchase?: string
}

export async function supplierAccounts(): Promise<SupplierAccount[]> {
  const [suppliers, purchases, payments] = await Promise.all([db.suppliers.orderBy('name').toArray(), db.purchases.toArray(), db.supplierPayments.toArray()])
  return suppliers.map((s) => {
    const mine = purchases.filter((p) => p.supplierId === s.id)
    const received = mine.filter((p) => p.status === 'received')
    const purchased = round2(received.reduce((a, p) => a + p.total, 0))
    const paid = round2(payments.filter((p) => p.supplierId === s.id).reduce((a, p) => a + p.amount, 0))
    return {
      supplier: s, purchased, paid, owed: round2(purchased - paid),
      open: mine.filter((p) => p.status === 'ordered').length,
      lastPurchase: mine.map((p) => p.date).sort().pop(),
    }
  })
}

export const purchaseTotal = (items: PurchaseItem[]) => round2(items.reduce((a, i) => a + i.qty * i.cost, 0))

export async function createPurchase(supplierId: number, items: PurchaseItem[], note: string | undefined, userId?: number) {
  const clean = items.filter((i) => i.qty > 0)
  if (!clean.length) throw new Error('Add at least one item with a quantity.')
  const id = (await db.purchases.add({ supplierId, items: clean, total: purchaseTotal(clean), status: 'ordered', date: new Date().toISOString(), note: note?.trim() || undefined })) as number
  await logAudit({ userId, action: 'create', entity: 'purchase', entityId: id })
  return id
}

/**
 * Receive a purchase: adds stock, optionally updates each product's cost to the new buying price,
 * and optionally records a payment made on delivery.
 */
export async function receivePurchase(id: number, opts: { items?: PurchaseItem[]; updateCost: boolean; payNow?: { amount: number; method: SupplierPayment['method'] }; userId?: number }) {
  return db.transaction('rw', [db.purchases, db.products, db.stockMoves, db.supplierPayments, db.audit], async () => {
    const p = await db.purchases.get(id)
    if (!p || p.status !== 'ordered') throw new Error('This purchase is already received or cancelled.')
    const items = (opts.items ?? p.items).filter((i) => i.qty > 0)
    const date = new Date().toISOString()
    for (const it of items) {
      const prod = await db.products.get(it.productId)
      if (!prod) continue
      await db.products.update(it.productId, { stock: round2(prod.stock + it.qty), ...(opts.updateCost && it.cost > 0 ? { cost: it.cost } : {}) })
      await db.stockMoves.add({ productId: it.productId, type: 'receive', qty: it.qty, date, refId: id, userId: opts.userId })
    }
    const total = purchaseTotal(items)
    await db.purchases.update(id, { status: 'received', receivedAt: date, items, total })
    if (opts.payNow && opts.payNow.amount > 0) {
      await db.supplierPayments.add({ supplierId: p.supplierId, purchaseId: id, amount: round2(Math.min(opts.payNow.amount, total)), method: opts.payNow.method, date, note: 'Paid on delivery' })
    }
    await logAudit({ userId: opts.userId, action: 'receive', entity: 'purchase', entityId: id, detail: `${total}` })
  })
}

export async function cancelPurchase(id: number, userId?: number) {
  const p = await db.purchases.get(id)
  if (!p || p.status !== 'ordered') throw new Error('Only orders not yet received can be cancelled.')
  await db.purchases.update(id, { status: 'cancelled' })
  await logAudit({ userId, action: 'cancel', entity: 'purchase', entityId: id })
}

export async function paySupplier(supplierId: number, amount: number, method: SupplierPayment['method'], note: string | undefined, userId?: number) {
  const a = round2(amount)
  if (!(a > 0)) throw new Error('Enter the amount paid.')
  await db.supplierPayments.add({ supplierId, amount: a, method, note: note?.trim() || undefined, date: new Date().toISOString() })
  await logAudit({ userId, action: 'payment', entity: 'supplier', entityId: supplierId, detail: `${method} ${a}` })
}

export const poNo = (id: number) => `PO-${String(id).padStart(5, '0')}`

export function purchaseOrderText(p: Purchase, supplier: Supplier, businessName: string, businessPhone?: string) {
  const lines = p.items.map((i) => `• ${i.name} — ${i.qty}`)
  return [
    `PURCHASE ORDER ${poNo(p.id!)}`,
    `From: ${businessName}${businessPhone ? ` (${businessPhone})` : ''}`,
    `To: ${supplier.name}`,
    `Date: ${dateTime(p.date)}`,
    '',
    ...lines,
    '',
    p.note ? `Note: ${p.note}` : '',
    'Please confirm availability and price. Salamat po!',
  ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n')
}
