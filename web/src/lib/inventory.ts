import { db, logAudit, type Product, type StockMoveType } from '../db'
import { round2 } from './format'

/** Inventory rules. Every stock change writes a movement record so history always adds up. */

export type ProductInput = Omit<Product, 'id' | 'createdAt' | 'stock'> & { stock?: number }

export async function findCategory(name: string): Promise<number | undefined> {
  const n = name.trim()
  if (!n) return undefined
  const existing = await db.categories.filter((c) => c.name.toLowerCase() === n.toLowerCase()).first()
  return existing?.id ?? ((await db.categories.add({ name: n })) as number)
}

export async function barcodeInUse(barcode: string | undefined, exceptId?: number) {
  if (!barcode) return null
  const hit = await db.products.where('barcode').equals(barcode).first()
  return hit && hit.id !== exceptId ? hit : null
}

export async function createProduct(input: ProductInput, userId?: number) {
  return db.transaction('rw', db.products, db.stockMoves, db.audit, async () => {
    const opening = Math.max(0, input.stock ?? 0)
    const id = (await db.products.add({
      ...input,
      price: round2(input.price),
      cost: round2(input.cost),
      stock: opening,
      createdAt: new Date().toISOString(),
    })) as number
    if (opening) await db.stockMoves.add({ productId: id, type: 'in', qty: opening, date: new Date().toISOString(), note: 'Opening stock', userId })
    await logAudit({ userId, action: 'create', entity: 'product', entityId: id, detail: input.name })
    return id
  })
}

export async function updateProduct(id: number, changes: Partial<Omit<Product, 'id' | 'stock' | 'createdAt'>>, userId?: number) {
  const before = await db.products.get(id)
  await db.products.update(id, changes)
  const priceNote = before && changes.price != null && changes.price !== before.price ? ` price ${before.price}→${changes.price}` : ''
  await logAudit({ userId, action: 'update', entity: 'product', entityId: id, detail: `${changes.name ?? before?.name}${priceNote}` })
}

export const MOVE_LABEL: Record<StockMoveType, string> = {
  in: 'Stock-in',
  out: 'Stock-out',
  adjust: 'Count adjustment',
  damaged: 'Damaged / expired',
  sale: 'Sold',
  cancel: 'Sale cancelled',
  receive: 'Received from supplier',
}

/**
 * mode 'in' | 'out' | 'damaged' take a quantity; 'adjust' takes the actual counted stock.
 */
export async function moveStock(productId: number, mode: 'in' | 'out' | 'damaged' | 'adjust', amount: number, note: string | undefined, userId?: number) {
  return db.transaction('rw', db.products, db.stockMoves, db.audit, async () => {
    const p = await db.products.get(productId)
    if (!p) throw new Error('Product not found')
    const qty = mode === 'in' ? amount : mode === 'adjust' ? amount - p.stock : -amount
    if (qty === 0) return p.stock
    const stock = round2(p.stock + qty)
    await db.products.update(productId, { stock })
    await db.stockMoves.add({ productId, type: mode, qty, date: new Date().toISOString(), note: note?.trim() || undefined, userId })
    await logAudit({ userId, action: mode, entity: 'stock', entityId: productId, detail: `${p.name}: ${qty > 0 ? '+' : ''}${qty} → ${stock}` })
    return stock
  })
}
