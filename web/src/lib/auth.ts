import { db, logAudit, type Role, type User } from '../db'

/** Local-only PIN accounts. PINs are salted and hashed with the browser's built-in SHA-256. */

function randomSalt() {
  const a = new Uint8Array(16)
  crypto.getRandomValues(a)
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function hashPin(pin: string, salt: string) {
  const data = new TextEncoder().encode(`${salt}:${pin}`)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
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
  return (await hashPin(pin, user.salt)) === user.pinHash ? user : null
}

export async function changePin(userId: number, pin: string) {
  const salt = randomSalt()
  await db.users.update(userId, { salt, pinHash: await hashPin(pin, salt), pinLength: pin.length })
  await logAudit({ userId, action: 'change-pin', entity: 'user', entityId: userId })
}

const SESSION_KEY = 'n360-session'

export function saveSession(userId: number) {
  sessionStorage.setItem(SESSION_KEY, String(userId))
}
export function readSession(): number | null {
  const v = sessionStorage.getItem(SESSION_KEY)
  return v ? Number(v) : null
}
export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY)
}

export const can = {
  seeProfit: (r: Role) => r !== 'cashier',
  manageSettings: (r: Role) => r === 'owner',
  manageUsers: (r: Role) => r === 'owner',
}
