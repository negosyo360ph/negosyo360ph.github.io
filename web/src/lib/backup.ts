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

export function parseBackup(text: string): BackupFile {
  let data: BackupFile
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('This file is not a valid backup (it could not be read).')
  }
  if (data?.app !== APP_ID || typeof data.tables !== 'object') throw new Error('This file is not a Negosyo360 backup.')
  if (data.format > FORMAT_VERSION) throw new Error('This backup was made by a newer version of Negosyo360. Update the app first.')
  return data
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
  await logAudit({ action: 'restore', entity: 'backup', detail: `from ${data.exportedAt}` })
}

export function summarize(data: BackupFile) {
  const count = (k: string) => (Array.isArray(data.tables[k]) ? data.tables[k].length : 0)
  return {
    business: data.business || 'Unnamed business',
    exportedAt: data.exportedAt,
    products: count('products'),
    sales: count('sales'),
    customers: count('customers'),
    expenses: count('expenses'),
    employees: count('employees'),
  }
}

export async function wipeAllData() {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear()
  })
}
