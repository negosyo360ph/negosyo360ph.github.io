import { db, logAudit, type Role, type User } from '../db'

/** Local-only PIN accounts. PINs are salted and hashed with the browser's built-in SHA-256. */

function randomSalt() {
  const a = new Uint8Array(16)
  crypto.getRandomValues(a)
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('')
}

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
const PBKDF2_ROUNDS = 150_000

/** Old format (v1): one SHA-256 round. Kept only to verify and upgrade existing PINs. */
async function legacyHash(pin: string, salt: string) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${pin}`)))
}

/** PBKDF2-SHA256 with 150,000 rounds: makes guessing PINs from a copied database slow. Built into the browser, free. */
export async function hashPin(pin: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: PBKDF2_ROUNDS }, key, 256)
  return `pbkdf2$${PBKDF2_ROUNDS}$${hex(bits)}`
}

export const isValidPin = (pin: string) => /^\d{4,6}$/.test(pin)

export async function createUser(name: string, role: Role, pin: string): Promise<number> {
  const salt = randomSalt()
  const id = await db.users.add({
    name: name.trim(),
    role,
    salt,
    pinHash: await hashPin(pin, salt),
    pinLength: pin.length,
    active: true,
    createdAt: new Date().toISOString(),
  })
  await logAudit({ action: 'create', entity: 'user', entityId: id, detail: `${name} (${role})` })
  return id as number
}

export async function verifyPin(userId: number, pin: string): Promise<User | null> {
  const user = await db.users.get(userId)
  if (!user || !user.active) return null
  if (user.pinHash.startsWith('pbkdf2$')) return (await hashPin(pin, user.salt)) === user.pinHash ? user : null
  if ((await legacyHash(pin, user.salt)) !== user.pinHash) return null
  await db.users.update(userId, { pinHash: await hashPin(pin, user.salt) }) // upgrade old PIN on first correct unlock
  return user
}

/* ---------- Wrong-PIN lockout, kept across reloads ---------- */
const LOCK_KEY = 'n360-pin-lock'
interface LockState { fails: number; until: number }
const readLock = (): LockState => { try { return JSON.parse(localStorage.getItem(LOCK_KEY) || '') } catch { return { fails: 0, until: 0 } } }
export const lockRemaining = () => Math.max(0, Math.ceil((readLock().until - Date.now()) / 1000))
/** Every 5 wrong PINs locks the screen: 30s, then 1, 2, 4… minutes (max 30). */
export function recordFail(): number {
  const st = readLock()
  st.fails += 1
  if (st.fails % 5 === 0) st.until = Date.now() + Math.min(30 * 60, 30 * 2 ** (st.fails / 5 - 1)) * 1000
  localStorage.setItem(LOCK_KEY, JSON.stringify(st))
  return lockRemaining()
}
export const clearFails = () => localStorage.removeItem(LOCK_KEY)

export async function changePin(userId: number, pin: string) {
  const salt = randomSalt()
  await db.users.update(userId, { salt, pinHash: await hashPin(pin, salt), pinLength: pin.length })
  await logAudit({ userId, action: 'change-pin', entity: 'user', entityId: userId })
}

/* ---------- Unlocked session ----------
 * The tab keeps a random token; the database keeps only its hash. Typing a user id into
 * browser storage no longer unlocks the app. Sessions end when the tab closes, on Lock, or after 12 hours. */
const SESSION_KEY = 'n360-session'
const SESSION_MS = 12 * 3600 * 1000

export async function saveSession(userId: number) {
  const token = randomSalt() + randomSalt()
  const tokenHash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))
  await db.settings.put({ key: 'session', value: { userId, tokenHash, expires: Date.now() + SESSION_MS } })
  sessionStorage.setItem(SESSION_KEY, `${userId}.${token}`)
}
export async function readSession(): Promise<number | null> {
  const v = sessionStorage.getItem(SESSION_KEY)
  if (!v) return null
  const [id, token] = v.split('.')
  const rec = (await db.settings.get('session'))?.value as { userId: number; tokenHash: string; expires: number } | undefined
  if (!rec || !token || rec.userId !== Number(id) || rec.expires < Date.now()) return null
  const h = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))
  return h === rec.tokenHash ? rec.userId : null
}
export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY)
  db.settings.delete('session')
}

export const can = {
  seeProfit: (r: Role) => r !== 'cashier',
  manageSettings: (r: Role) => r === 'owner',
  manageUsers: (r: Role) => r === 'owner',
}
