import { db, logAudit, type PaymentMethod, type Sale, type SaleItem } from '../db'
import { addDays, dayKey, round2, startOfDay } from './format'

/** Realistic sari-sari store sample data so a new owner can explore before entering their own. */

const CATS = ['Beverages', 'Snacks', 'Canned Goods', 'Noodles', 'Household', 'Personal Care', 'Rice & Grains', 'Condiments']

const PRODUCTS: [string, number, string, number, number, number][] = [
  // name, category idx, unit, price, cost, stock
  ['Coke Mismo 290ml', 0, 'bottle', 20, 16, 48],
  ['Kopiko Brown 3in1', 0, 'sachet', 9, 7, 120],
  ['Bear Brand Swak 33g', 0, 'sachet', 13, 10.5, 6],
  ['Piattos Cheese 40g', 1, 'pack', 20, 16.5, 30],
  ['Skyflakes Crackers', 1, 'pack', 8, 6.25, 60],
  ['Boy Bawang Cornick', 1, 'pack', 10, 7.75, 4],
  ['Century Tuna Flakes 155g', 2, 'can', 38, 32, 24],
  ['Ligo Sardines Red 155g', 2, 'can', 26, 21.5, 36],
  ['555 Corned Tuna', 2, 'can', 32, 27, 3],
  ['Lucky Me Pancit Canton', 3, 'pack', 16, 13, 72],
  ['Nissin Cup Noodles', 3, 'cup', 28, 23, 18],
  ['Surf Powder 65g', 4, 'sachet', 9, 7, 80],
  ['Joy Dishwashing 20ml', 4, 'sachet', 7, 5.5, 5],
  ['Safeguard Bar 60g', 5, 'bar', 28, 23.5, 20],
  ['Palmolive Shampoo 12ml', 5, 'sachet', 7, 5.25, 96],
  ['Well-milled Rice', 6, 'kilo', 52, 45, 50],
  ['Datu Puti Toyo 200ml', 7, 'bottle', 18, 14.5, 15],
  ['Ajinomoto Vetsin 11g', 7, 'sachet', 5, 3.75, 2],
]

const CUSTOMERS = ['Aling Nena', 'Mang Ramon', 'Ate Joy', 'Kuya Boyet', 'Lola Remy']

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

export async function loadSampleData() {
  const r = rng(360)
  const now = new Date()
  const today = startOfDay(now)

  await db.transaction('rw', db.tables, async () => {
    const catIds = (await db.categories.bulkAdd(CATS.map((name) => ({ name })), { allKeys: true })) as number[]
    const created = now.toISOString()
    const prodRows = PRODUCTS.map(([name, c, unit, price, cost, stock]) => ({
      name, categoryId: catIds[c], unit, price, cost, stock, lowStock: unit === 'kilo' ? 10 : 8, active: true, createdAt: created,
    }))
    const prodIds = (await db.products.bulkAdd(prodRows, { allKeys: true })) as number[]
    await db.stockMoves.bulkAdd(prodIds.map((id, i) => ({ productId: id, type: 'in' as const, qty: prodRows[i].stock, date: addDays(today, -30).toISOString(), note: 'Opening stock' })))

    const custIds = (await db.customers.bulkAdd(CUSTOMERS.map((name, i) => ({ name, phone: `0917${String(1234560 + i * 7)}`, createdAt: created, creditLimit: 1500 })), { allKeys: true })) as number[]
    await db.suppliers.bulkAdd([
      { name: 'Puregold Wholesale', contact: 'Sales desk', phone: '09170000001', createdAt: created },
      { name: 'Mang Lito Rice Dealer', contact: 'Lito', phone: '09170000002', createdAt: created },
    ])
    const empIds = (await db.employees.bulkAdd([
      { name: 'Maria Santos', position: 'Tindera', dailyRate: 450, active: true, createdAt: created },
      { name: 'Jun Dela Cruz', position: 'Helper', dailyRate: 400, active: true, createdAt: created },
    ], { allKeys: true })) as number[]

    await db.cashLogs.add({ date: addDays(today, -30).toISOString(), type: 'opening', amount: 2000, note: 'Starting puhunan in drawer' })

    const sales: Sale[] = []
    const methods: PaymentMethod[] = ['cash', 'cash', 'cash', 'cash', 'cash', 'gcash', 'gcash', 'maya', 'utang']
    for (let d = 29; d >= 0; d--) {
      const day = addDays(today, -d)
      const weekend = day.getDay() === 0 || day.getDay() === 6
      const count = Math.floor((weekend ? 14 : 9) + r() * 8) - (d === 0 ? Math.max(0, 20 - now.getHours()) : 0)
      for (let n = 0; n < Math.max(count, d === 0 ? 3 : 0); n++) {
        const lines = 1 + Math.floor(r() * 3)
        const items: SaleItem[] = []
        for (let l = 0; l < lines; l++) {
          const pi = Math.floor(r() * prodRows.length)
          if (items.some((i) => i.productId === prodIds[pi])) continue
          const p = prodRows[pi]
          items.push({ productId: prodIds[pi], name: p.name, qty: 1 + Math.floor(r() * (p.price < 15 ? 4 : 2)), price: p.price, cost: p.cost })
        }
        const subtotal = round2(items.reduce((a, i) => a + i.qty * i.price, 0))
        const method = methods[Math.floor(r() * methods.length)]
        const hour = 7 + Math.floor(r() * 13)
        const at = new Date(day); at.setHours(d === 0 ? Math.min(hour, Math.max(7, now.getHours())) : hour, Math.floor(r() * 60))
        if (at > now) at.setTime(now.getTime() - 60000 * (n + 1))
        sales.push({
          date: at.toISOString(), items, subtotal, discount: 0, total: subtotal, paymentMethod: method,
          customerId: method === 'utang' ? custIds[Math.floor(r() * custIds.length)] : undefined,
          dueDate: method === 'utang' ? addDays(day, 15).toISOString() : undefined,
          paymentRef: method === 'gcash' || method === 'maya' ? String(1000000000 + Math.floor(r() * 8999999999)) : undefined,
          status: 'completed',
        })
      }
      const ymd = day.toISOString()
      if (d % 7 === 3) await db.expenses.add({ date: ymd, category: 'Restock transport', amount: 150, paidFrom: 'cash', note: 'Tricycle to Puregold' })
      if (d === 20) await db.expenses.add({ date: ymd, category: 'Electricity', amount: 1850, paidFrom: 'gcash' })
      if (d === 18) await db.expenses.add({ date: ymd, category: 'Water', amount: 420, paidFrom: 'cash' })
      if (d === 1 || d === 16) await db.expenses.add({ date: ymd, category: 'Salaries', amount: 5000, paidFrom: 'cash', note: 'Kinsenas' })
      if (d % 4 === 1) await db.expenses.add({ date: ymd, category: 'Ice & supplies', amount: 60, paidFrom: 'cash' })

      if (d <= 6 && day.getDay() !== 0) {
        for (const eid of empIds) {
          const tin = new Date(day); tin.setHours(7, Math.floor(r() * 25))
          const tout = new Date(day); tout.setHours(17, Math.floor(r() * 40))
          if (d === 0 && now.getHours() < 7) continue
          await db.attendance.add({ employeeId: eid, date: dayKey(day), timeIn: tin.toISOString(), timeOut: d === 0 ? undefined : tout.toISOString() })
        }
      }
    }
    const saleIds = (await db.sales.bulkAdd(sales, { allKeys: true })) as number[]

    // Reflect sales in stock and movement history; keep stock realistic (some items run low).
    const sold = new Map<number, number>()
    const moves = sales.flatMap((s, i) => s.items.map((it) => {
      sold.set(it.productId, (sold.get(it.productId) ?? 0) + it.qty)
      return { productId: it.productId, type: 'sale' as const, qty: -it.qty, date: s.date, refId: saleIds[i] }
    }))
    await db.stockMoves.bulkAdd(moves)
    for (let i = 0; i < prodIds.length; i++) {
      const restock = (sold.get(prodIds[i]) ?? 0)
      if (restock) await db.stockMoves.add({ productId: prodIds[i], type: 'receive', qty: restock, date: addDays(today, -15).toISOString(), note: 'Restock from supplier' })
    }

    // Some customers paid part of their utang
    const utangSales = sales.map((s, i) => ({ s, id: saleIds[i] })).filter((x) => x.s.paymentMethod === 'utang')
    for (const { s, id } of utangSales.slice(0, Math.floor(utangSales.length * 0.6))) {
      await db.utangPayments.add({ customerId: s.customerId!, saleId: id, amount: s.total, method: 'cash', date: addDays(new Date(s.date), 7) > now ? now.toISOString() : addDays(new Date(s.date), 7).toISOString(), note: 'Paid in full' })
    }
  })
  await logAudit({ action: 'load', entity: 'sample-data' })
}
