import { db, logAudit, type PaymentMethod, type Sale, type SaleItem } from '../db'
import { dateTime, round2 } from './format'
import type { Business } from './session'

export interface CheckoutInput {
  items: SaleItem[]
  discount: number
  paymentMethod: PaymentMethod
  cashReceived?: number
  paymentRef?: string
  customerId?: number
  dueDate?: string
  userId?: number
}

export const METHOD_LABEL: Record<PaymentMethod, string> = { cash: 'Cash', gcash: 'GCash', maya: 'Maya', bank: 'Bank transfer', utang: 'Utang' }

export function cartTotals(items: SaleItem[], discount: number) {
  const subtotal = round2(items.reduce((a, i) => a + i.qty * i.price, 0))
  const d = Math.min(Math.max(0, round2(discount)), subtotal)
  return { subtotal, discount: d, total: round2(subtotal - d) }
}

/** Saves the sale and deducts stock in one transaction, so a sale never exists without its stock movement. */
export async function completeSale(input: CheckoutInput): Promise<number> {
  if (!input.items.length) throw new Error('The cart is empty.')
  const { subtotal, discount, total } = cartTotals(input.items, input.discount)
  if (input.paymentMethod === 'utang' && !input.customerId) throw new Error('Choose the customer for this utang.')
  if (input.paymentMethod === 'cash' && input.cashReceived != null && input.cashReceived < total) throw new Error('Cash received is less than the total.')

  return db.transaction('rw', [db.sales, db.products, db.stockMoves, db.audit], async () => {
    const date = new Date().toISOString()
    const sale: Sale = {
      date,
      items: input.items.map((i) => ({ ...i, qty: round2(i.qty) })),
      subtotal,
      discount,
      total,
      paymentMethod: input.paymentMethod,
      cashReceived: input.paymentMethod === 'cash' ? input.cashReceived ?? total : undefined,
      paymentRef: input.paymentRef?.trim() || undefined,
      customerId: input.customerId,
      dueDate: input.paymentMethod === 'utang' ? input.dueDate : undefined,
      userId: input.userId,
      status: 'completed',
    }
    const id = (await db.sales.add(sale)) as number
    for (const it of sale.items) {
      const p = await db.products.get(it.productId)
      if (p?.trackStock === false) continue // services have no stock
      if (p) await db.products.update(it.productId, { stock: round2(p.stock - it.qty) })
      await db.stockMoves.add({ productId: it.productId, type: 'sale', qty: -it.qty, date, refId: id, userId: input.userId })
    }
    await logAudit({ userId: input.userId, action: 'sale', entity: 'sale', entityId: id, detail: `${METHOD_LABEL[sale.paymentMethod]} ${total}` })
    return id
  })
}

/** Cancels a sale but keeps it on record (with reason and who did it) and puts the stock back. */
export async function cancelSale(id: number, reason: string, userId?: number) {
  return db.transaction('rw', [db.sales, db.products, db.stockMoves, db.audit], async () => {
    const s = await db.sales.get(id)
    if (!s || s.status === 'cancelled') throw new Error('This sale is already cancelled.')
    const date = new Date().toISOString()
    await db.sales.update(id, { status: 'cancelled', cancelReason: reason.trim(), cancelledAt: date })
    for (const it of s.items) {
      const p = await db.products.get(it.productId)
      if (p?.trackStock === false) continue
      if (p) await db.products.update(it.productId, { stock: round2(p.stock + it.qty) })
      await db.stockMoves.add({ productId: it.productId, type: 'cancel', qty: it.qty, date, refId: id, userId, note: reason.trim() })
    }
    await logAudit({ userId, action: 'cancel', entity: 'sale', entityId: id, detail: `${s.total} — ${reason.trim()}` })
  })
}

export const receiptNo = (id: number) => `#${String(id).padStart(6, '0')}`

/** Plain-text receipt: prints on any printer, Android's print service, or a 58mm thermal app. */
export function receiptText(sale: Sale, business: Business, cashier?: string, customer?: string) {
  const W = 32
  const line = '-'.repeat(W)
  const center = (t: string) => ' '.repeat(Math.max(0, Math.floor((W - t.length) / 2))) + t
  const lr = (l: string, r: string) => {
    const space = W - l.length - r.length
    return space >= 1 ? l + ' '.repeat(space) + r : `${l}\n${' '.repeat(Math.max(0, W - r.length))}${r}`
  }
  const n = (v: number) => v.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const out = [center(business.name.toUpperCase())]
  if (business.address) out.push(center(business.address))
  if (business.phone) out.push(center(business.phone))
  out.push(line, `Receipt ${receiptNo(sale.id!)}`, dateTime(sale.date))
  if (cashier) out.push(`Cashier: ${cashier}`)
  if (customer) out.push(`Customer: ${customer}`)
  out.push(line)
  for (const i of sale.items) {
    out.push(i.name.length > W ? i.name.slice(0, W) : i.name)
    out.push(lr(`  ${i.qty} x ${n(i.price)}`, n(i.qty * i.price)))
  }
  out.push(line, lr('Subtotal', n(sale.subtotal)))
  if (sale.discount) out.push(lr('Discount', `-${n(sale.discount)}`))
  out.push(lr('TOTAL', `P${n(sale.total)}`), lr('Paid by', METHOD_LABEL[sale.paymentMethod]))
  if (sale.paymentMethod === 'cash' && sale.cashReceived != null) {
    out.push(lr('Cash', n(sale.cashReceived)), lr('Change', n(sale.cashReceived - sale.total)))
  }
  if (sale.paymentRef) out.push(lr('Ref no.', sale.paymentRef))
  if (sale.paymentMethod === 'utang' && sale.dueDate) out.push(lr('Due', new Date(sale.dueDate).toLocaleDateString('en-PH')))
  if (sale.status === 'cancelled') out.push(line, center('*** CANCELLED ***'), sale.cancelReason ?? '')
  out.push(line, center('Salamat po! Balik po kayo.'), center('Not an official receipt'))
  return out.join('\n')
}

export function printReceipt(text: string, title = 'Receipt') {
  const bridge = (window as unknown as { N360Android?: { printText?: (t: string, x: string) => void } }).N360Android
  if (bridge?.printText) return bridge.printText(title, text)
  const el = document.getElementById('print-area') ?? Object.assign(document.createElement('pre'), { id: 'print-area' })
  el.textContent = text
  document.body.appendChild(el)
  window.print()
}
