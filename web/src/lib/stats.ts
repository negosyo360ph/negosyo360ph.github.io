import { db, type Sale } from '../db'
import { addDays, dayKey, round2, startOfDay, startOfMonth } from './format'

/** Local business rules — every number is computed on this device from IndexedDB. */

const saleCost = (s: Sale) => s.items.reduce((a, i) => a + i.qty * i.cost, 0)

export interface DashboardStats {
  todaySales: number
  todayCount: number
  yesterdaySales: number
  monthSales: number
  monthCount: number
  todayGrossProfit: number
  monthGrossProfit: number
  todayExpenses: number
  monthExpenses: number
  monthNetProfit: number
  cashOnHand: number
  digitalToday: number
  utangOutstanding: number
  utangCustomers: number
  utangOverdue: number
  bestSellers: { name: string; qty: number; revenue: number }[]
  lowStock: { id: number; name: string; stock: number; lowStock: number; unit: string }[]
  trend: { day: string; label: string; sales: number; profit: number }[]
  paymentMix: { method: string; amount: number }[]
  inventoryValue: number
}

export async function computeDashboard(): Promise<DashboardStats> {
  const now = new Date()
  const today = startOfDay(now)
  const yesterday = addDays(today, -1)
  const month = startOfMonth(now)
  const trendStart = addDays(today, -13)
  const since = (month < trendStart ? month : trendStart).toISOString()

  const [recentSales, allUtangSales, utangPayments, expenses, products, cashLogs, cashSales, supplierPays, allExpenses] =
    await Promise.all([
      db.sales.where('date').aboveOrEqual(since).and((s) => s.status === 'completed').toArray(),
      db.sales.where('paymentMethod').equals('utang').and((s) => s.status === 'completed').toArray(),
      db.utangPayments.toArray(),
      db.expenses.where('date').aboveOrEqual(month.toISOString()).toArray(),
      db.products.filter((p) => p.active).toArray(),
      db.cashLogs.toArray(),
      db.sales.where('paymentMethod').equals('cash').and((s) => s.status === 'completed').toArray(),
      db.supplierPayments.filter((p) => p.method === 'cash').toArray(),
      db.expenses.filter((e) => e.paidFrom === 'cash').toArray(),
    ])

  const todayISO = today.toISOString()
  const yISO = yesterday.toISOString()
  const monthISO = month.toISOString()

  const todaySalesList = recentSales.filter((s) => s.date >= todayISO)
  const ySalesList = recentSales.filter((s) => s.date >= yISO && s.date < todayISO)
  const monthSalesList = recentSales.filter((s) => s.date >= monthISO)

  const sum = (list: Sale[]) => round2(list.reduce((a, s) => a + s.total, 0))
  const gp = (list: Sale[]) => round2(list.reduce((a, s) => a + s.total - saleCost(s), 0))

  const todayExpenses = round2(expenses.filter((e) => e.date >= todayISO).reduce((a, e) => a + e.amount, 0))
  const monthExpenses = round2(expenses.reduce((a, e) => a + e.amount, 0))

  // Cash on hand = drawer logs + cash sales + cash utang collections − cash expenses − cash supplier payments
  const logs = cashLogs.reduce((a, l) => a + (l.type === 'cash-out' ? -l.amount : l.amount), 0)
  const cashIn = cashSales.reduce((a, s) => a + s.total, 0) + utangPayments.filter((p) => p.method === 'cash').reduce((a, p) => a + p.amount, 0)
  const cashOut = allExpenses.reduce((a, e) => a + e.amount, 0) + supplierPays.reduce((a, p) => a + p.amount, 0)

  // Utang per customer
  const owed = new Map<number, number>()
  const nowISO = now.toISOString()
  const overdueCustomers = new Set<number>()
  for (const s of allUtangSales) {
    if (s.customerId == null) continue
    owed.set(s.customerId, (owed.get(s.customerId) ?? 0) + s.total)
  }
  for (const p of utangPayments) owed.set(p.customerId, (owed.get(p.customerId) ?? 0) - p.amount)
  for (const s of allUtangSales) {
    if (s.customerId != null && s.dueDate && s.dueDate < nowISO && (owed.get(s.customerId) ?? 0) > 0.009) overdueCustomers.add(s.customerId)
  }
  const balances = [...owed.values()].filter((v) => v > 0.009)

  // Best sellers this month
  const tally = new Map<number, { name: string; qty: number; revenue: number }>()
  for (const s of monthSalesList)
    for (const i of s.items) {
      const t = tally.get(i.productId) ?? { name: i.name, qty: 0, revenue: 0 }
      t.qty += i.qty
      t.revenue += i.qty * i.price
      tally.set(i.productId, t)
    }

  // 14-day trend
  const byDay = new Map<string, { sales: number; profit: number }>()
  for (const s of recentSales) {
    const k = dayKey(s.date)
    const d = byDay.get(k) ?? { sales: 0, profit: 0 }
    d.sales += s.total
    d.profit += s.total - saleCost(s)
    byDay.set(k, d)
  }
  const trend = Array.from({ length: 14 }, (_, i) => {
    const d = addDays(trendStart, i)
    const k = dayKey(d)
    const v = byDay.get(k) ?? { sales: 0, profit: 0 }
    return {
      day: k,
      label: d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }),
      sales: round2(v.sales),
      profit: round2(v.profit),
    }
  })

  const mix = new Map<string, number>()
  for (const s of monthSalesList) mix.set(s.paymentMethod, (mix.get(s.paymentMethod) ?? 0) + s.total)

  const monthGrossProfit = gp(monthSalesList)

  return {
    todaySales: sum(todaySalesList),
    todayCount: todaySalesList.length,
    yesterdaySales: sum(ySalesList),
    monthSales: sum(monthSalesList),
    monthCount: monthSalesList.length,
    todayGrossProfit: gp(todaySalesList),
    monthGrossProfit,
    todayExpenses,
    monthExpenses,
    monthNetProfit: round2(monthGrossProfit - monthExpenses),
    cashOnHand: round2(logs + cashIn - cashOut),
    digitalToday: sum(todaySalesList.filter((s) => ['gcash', 'maya', 'bank'].includes(s.paymentMethod))),
    utangOutstanding: round2(balances.reduce((a, v) => a + v, 0)),
    utangCustomers: balances.length,
    utangOverdue: overdueCustomers.size,
    bestSellers: [...tally.values()].sort((a, b) => b.qty - a.qty).slice(0, 5),
    lowStock: products
      .filter((p) => p.stock <= p.lowStock)
      .sort((a, b) => a.stock - b.stock)
      .map((p) => ({ id: p.id!, name: p.name, stock: p.stock, lowStock: p.lowStock, unit: p.unit })),
    trend,
    paymentMix: [...mix.entries()].map(([method, amount]) => ({ method, amount: round2(amount) })).sort((a, b) => b.amount - a.amount),
    inventoryValue: round2(products.reduce((a, p) => a + Math.max(0, p.stock) * p.cost, 0)),
  }
}
