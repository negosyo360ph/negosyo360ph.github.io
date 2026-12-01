import Dexie, { type EntityTable } from 'dexie'

/** All money values are stored in pesos (rounded to 2 decimals). Dates are ISO strings. */

export type Role = 'owner' | 'manager' | 'cashier'
export type PaymentMethod = 'cash' | 'gcash' | 'maya' | 'bank' | 'utang'
export type StockMoveType = 'in' | 'out' | 'adjust' | 'damaged' | 'sale' | 'cancel' | 'receive'

export interface Setting { key: string; value: unknown }

export interface User {
  id?: number
  name: string
  role: Role
  pinHash: string
  salt: string
  pinLength: number
  employeeId?: number
  active: boolean
  createdAt: string
}

export interface Category { id?: number; name: string }

export interface Product {
  id?: number
  name: string
  categoryId?: number
  barcode?: string
  unit: string
  price: number
  cost: number
  stock: number
  lowStock: number
  trackStock?: boolean // false for services (haircut, wash & fold, repair labor): no stock to count
  active: boolean
  createdAt: string
}

export interface StockMove {
  id?: number
  productId: number
  type: StockMoveType
  qty: number // signed: + adds stock, - removes stock
  date: string
  note?: string
  refId?: number
  userId?: number
}

export interface Customer {
  id?: number
  name: string
  phone?: string
  address?: string
  creditLimit?: number
  createdAt: string
}

export interface SaleItem {
  productId: number
  name: string
  qty: number
  price: number
  cost: number
}

export interface Sale {
  id?: number
  date: string
  items: SaleItem[]
  subtotal: number
  discount: number
  total: number
  paymentMethod: PaymentMethod
  paymentRef?: string
  cashReceived?: number
  customerId?: number
  dueDate?: string
  userId?: number
  status: 'completed' | 'cancelled'
  cancelReason?: string
  cancelledAt?: string
}

export interface UtangPayment {
  id?: number
  customerId: number
  saleId?: number
  amount: number
  method: Exclude<PaymentMethod, 'utang'>
  date: string
  note?: string
  userId?: number
}

/** Utang that didn't come from a POS sale, e.g. an old balance from the notebook. Not counted as sales. */
export interface UtangCharge {
  id?: number
  customerId: number
  amount: number
  date: string
  dueDate?: string
  note?: string
  userId?: number
}

export interface Expense {
  id?: number
  date: string
  category: string
  amount: number
  paidFrom: 'cash' | 'gcash' | 'maya' | 'bank'
  note?: string
  userId?: number
}

export interface CashLog {
  id?: number
  date: string
  type: 'opening' | 'cash-in' | 'cash-out'
  amount: number
  note?: string
  userId?: number
}

export interface Supplier {
  id?: number
  name: string
  contact?: string
  phone?: string
  address?: string
  createdAt: string
}

export interface PurchaseItem { productId: number; name: string; qty: number; cost: number }

export interface Purchase {
  id?: number
  supplierId: number
  date: string
  items: PurchaseItem[]
  total: number
  status: 'ordered' | 'received' | 'cancelled'
  receivedAt?: string
  note?: string
}

export interface SupplierPayment {
  id?: number
  supplierId: number
  purchaseId?: number
  amount: number
  method: 'cash' | 'gcash' | 'maya' | 'bank'
  date: string
  note?: string
}

export interface Employee {
  id?: number
  name: string
  position?: string
  phone?: string
  dailyRate?: number
  active: boolean
  createdAt: string
}

export interface Attendance {
  id?: number
  employeeId: number
  date: string // YYYY-MM-DD
  timeIn?: string
  timeOut?: string
  note?: string
}

export interface AuditLog {
  id?: number
  date: string
  userId?: number
  action: string
  entity: string
  entityId?: number
  detail?: string
}

export class Negosyo360DB extends Dexie {
  settings!: EntityTable<Setting, 'key'>
  users!: EntityTable<User, 'id'>
  categories!: EntityTable<Category, 'id'>
  products!: EntityTable<Product, 'id'>
  stockMoves!: EntityTable<StockMove, 'id'>
  customers!: EntityTable<Customer, 'id'>
  sales!: EntityTable<Sale, 'id'>
  utangPayments!: EntityTable<UtangPayment, 'id'>
  utangCharges!: EntityTable<UtangCharge, 'id'>
  expenses!: EntityTable<Expense, 'id'>
  cashLogs!: EntityTable<CashLog, 'id'>
  suppliers!: EntityTable<Supplier, 'id'>
  purchases!: EntityTable<Purchase, 'id'>
  supplierPayments!: EntityTable<SupplierPayment, 'id'>
  employees!: EntityTable<Employee, 'id'>
  attendance!: EntityTable<Attendance, 'id'>
  audit!: EntityTable<AuditLog, 'id'>

  constructor() {
    super('negosyo360')
    this.version(1).stores({
      settings: 'key',
      users: '++id, name, role',
      categories: '++id, name',
      products: '++id, name, categoryId, barcode, active',
      stockMoves: '++id, productId, type, date',
      customers: '++id, name',
      sales: '++id, date, status, customerId, paymentMethod, userId',
      utangPayments: '++id, customerId, saleId, date',
      expenses: '++id, date, category',
      cashLogs: '++id, date, type',
      suppliers: '++id, name',
      purchases: '++id, supplierId, date, status',
      supplierPayments: '++id, supplierId, purchaseId, date',
      employees: '++id, name, active',
      attendance: '++id, employeeId, date, [employeeId+date]',
      audit: '++id, date, action, entity',
    })
    this.version(2).stores({ utangCharges: '++id, customerId, date' })
  }
}

export const db = new Negosyo360DB()

export const TABLES = db.tables.map((t) => t.name)

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key)
  return (row?.value as T) ?? fallback
}

export function setSetting(key: string, value: unknown) {
  return db.settings.put({ key, value })
}

export function logAudit(entry: Omit<AuditLog, 'id' | 'date'>) {
  return db.audit.add({ ...entry, date: new Date().toISOString() })
}

/** Ask the browser not to clear our data when storage is low. Free, no server. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (navigator.storage?.persist) {
    if (await navigator.storage.persisted()) return true
    return navigator.storage.persist()
  }
  return false
}
