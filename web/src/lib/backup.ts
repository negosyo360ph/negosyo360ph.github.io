import { db, logAudit, setSetting } from '../db'
import { dayKey } from './format'

/** Local file backup — the user keeps the file wherever they want (phone, Drive, Messenger, USB). */

const APP_ID = 'negosyo360'
const FORMAT_VERSION = 1

export interface BackupFile {
  app: typeof APP_ID
  format: number
  exportedAt: string
  business?: string
  tables: Record<string, unknown[]>
}

export async function buildBackup(): Promise<BackupFile> {
  const tables: Record<string, unknown[]> = {}
  await db.transaction('r', db.tables, async () => {
    for (const t of db.tables) tables[t.name] = await t.toArray()
  })
  // The unlocked-session record is device-specific and never leaves the device.
  tables.settings = (tables.settings as { key: string }[]).filter((r) => r.key !== 'session')
  const business = (await db.settings.get('business'))?.value as { name?: string } | undefined
  return { app: APP_ID, format: FORMAT_VERSION, exportedAt: new Date().toISOString(), business: business?.name, tables }
}

type AndroidBridge = { saveFile?: (name: string, text: string, mime: string) => string }
const android = () => (window as unknown as { N360Android?: AndroidBridge }).N360Android

/** Saves a file to Downloads. Inside the Android app it goes through the app's native bridge. */
export function downloadFile(name: string, content: string, type: string): string {
  const bridge = android()
  if (bridge?.saveFile) return bridge.saveFile(name, content, type)
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return `Saved ${name} to your Downloads.`
}

export async function exportBackup() {
  const data = await buildBackup()
  const slug = (data.business || 'negosyo360').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const name = `${slug}-backup-${dayKey()}.n360.json`
  const message = downloadFile(name, JSON.stringify(data), 'application/json')
  await setSetting('lastBackupAt', data.exportedAt)
  await logAudit({ action: 'export', entity: 'backup', detail: name })
  return message
}

/* ---------- Backup validation: every row is checked before it can touch the database ---------- */
type Row = Record<string, unknown>
const isObj = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown) => typeof v === 'string' && v.length <= 5000
const optStr = (v: unknown) => v === undefined || v === null || str(v)
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const optNum = (v: unknown) => v === undefined || v === null || num(v)
const id = (v: unknown) => num(v) && Number.isInteger(v) && (v as number) > 0
const oneOf = (...xs: string[]) => (v: unknown) => typeof v === 'string' && xs.includes(v)
const date = (v: unknown) => str(v) && !Number.isNaN(Date.parse(v as string))
const pay4 = oneOf('cash', 'gcash', 'maya', 'bank')
const items = (v: unknown) => Array.isArray(v) && v.length <= 500 && v.every((i) => isObj(i) && id(i.productId) && str(i.name) && num(i.qty) && num(i.cost) && (i.price === undefined || num(i.price)))

const RULES: Record<string, (r: Row) => boolean> = {
  settings: (r) => str(r.key),
  users: (r) => id(r.id) && str(r.name) && oneOf('owner', 'manager', 'cashier')(r.role) && str(r.pinHash) && str(r.salt) && typeof r.active === 'boolean',
  categories: (r) => id(r.id) && str(r.name),
  products: (r) => id(r.id) && str(r.name) && str(r.unit) && num(r.price) && num(r.cost) && num(r.stock) && num(r.lowStock) && typeof r.active === 'boolean' && optStr(r.barcode),
  stockMoves: (r) => id(r.id) && id(r.productId) && oneOf('in', 'out', 'adjust', 'damaged', 'sale', 'cancel', 'receive')(r.type) && num(r.qty) && date(r.date),
  customers: (r) => id(r.id) && str(r.name) && optStr(r.phone) && optNum(r.creditLimit),
  sales: (r) => id(r.id) && date(r.date) && items(r.items) && num(r.subtotal) && num(r.discount) && num(r.total) && oneOf('cash', 'gcash', 'maya', 'bank', 'utang')(r.paymentMethod) && oneOf('completed', 'cancelled')(r.status),
  utangPayments: (r) => id(r.id) && id(r.customerId) && num(r.amount) && pay4(r.method) && date(r.date),
  utangCharges: (r) => id(r.id) && id(r.customerId) && num(r.amount) && date(r.date),
  expenses: (r) => id(r.id) && date(r.date) && str(r.category) && num(r.amount) && pay4(r.paidFrom),
  cashLogs: (r) => id(r.id) && date(r.date) && oneOf('opening', 'cash-in', 'cash-out')(r.type) && num(r.amount),
  suppliers: (r) => id(r.id) && str(r.name),
  purchases: (r) => id(r.id) && id(r.supplierId) && date(r.date) && items(r.items) && num(r.total) && oneOf('ordered', 'received', 'cancelled')(r.status),
  supplierPayments: (r) => id(r.id) && id(r.supplierId) && num(r.amount) && pay4(r.method) && date(r.date),
  employees: (r) => id(r.id) && str(r.name) && typeof r.active === 'boolean' && optNum(r.dailyRate),
  attendance: (r) => id(r.id) && id(r.employeeId) && str(r.date) && /^\d{4}-\d{2}-\d{2}$/.test(r.date as string),
  audit: (r) => id(r.id) && date(r.date) && str(r.action) && str(r.entity),
}

export const MAX_BACKUP_BYTES = 50 * 1024 * 1024

export function parseBackup(text: string): BackupFile & { dropped: number } {
  if (text.length > MAX_BACKUP_BYTES) throw new Error('This file is too large to be a Negosyo360 backup.')
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('This file is not a valid backup (it could not be read).')
  }
  if (!isObj(raw) || raw.app !== APP_ID || !isObj(raw.tables)) throw new Error('This file is not a Negosyo360 backup.')
  if (!num(raw.format) || (raw.format as number) > FORMAT_VERSION) throw new Error('This backup was made by a newer version of Negosyo360. Update the app first.')
  const tables: Record<string, unknown[]> = {}
  let dropped = 0
  for (const [name, rule] of Object.entries(RULES)) {
    const rows = (raw.tables as Row)[name]
    if (rows === undefined) continue
    if (!Array.isArray(rows)) throw new Error(`This backup is damaged (${name} is not a list).`)
    // Copy only plain own properties so nothing like __proto__ can sneak in.
    const ok = rows.filter((r) => isObj(r) && rule(r)).map((r) => JSON.parse(JSON.stringify(r)) as Row)
    dropped += rows.length - ok.length
    tables[name] = name === 'settings' ? ok.filter((r) => r.key !== 'session') : ok
  }
  const users = (tables.users ?? []) as Row[]
  const business = ((tables.settings ?? []) as Row[]).find((r) => r.key === 'business')?.value
  if (!users.some((u) => u.role === 'owner' && u.active)) throw new Error('This backup has no owner account, so it cannot be restored.')
  if (!isObj(business) || !str(business.name)) throw new Error('This backup is missing the business details.')
  return { app: APP_ID, format: raw.format as number, exportedAt: str(raw.exportedAt) ? (raw.exportedAt as string) : '', business: String(business.name), tables, dropped }
}

/** Replaces everything on this device with the backup contents. */
export async function restoreBackup(data: BackupFile) {
  const known = new Set(db.tables.map((t) => t.name))
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear()
    for (const [name, rows] of Object.entries(data.tables)) {
      if (known.has(name) && Array.isArray(rows) && rows.length) await db.table(name).bulkPut(rows)
    }
  })
  sessionStorage.removeItem('n360-session')
  await logAudit({ action: 'restore', entity: 'backup', detail: `from ${data.exportedAt}` })
}

export function summarize(data: BackupFile & { dropped?: number }) {
  const count = (k: string) => (Array.isArray(data.tables[k]) ? data.tables[k].length : 0)
  return {
    business: data.business || 'Unnamed business',
    exportedAt: data.exportedAt,
    products: count('products'),
    sales: count('sales'),
    customers: count('customers'),
    expenses: count('expenses'),
    employees: count('employees'),
    dropped: data.dropped ?? 0,
  }
}

export async function wipeAllData() {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear()
  })
}
