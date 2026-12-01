const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2 })
const pesoShort = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', notation: 'compact', maximumFractionDigits: 1 })

export const money = (n: number) => peso.format(n || 0)
export const moneyShort = (n: number) => (Math.abs(n) >= 10000 ? pesoShort.format(n) : peso.format(n || 0))
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

/** Local calendar day as YYYY-MM-DD (not UTC, so late-night sales land on the right day). */
export function dayKey(d: Date | string = new Date()) {
  const x = typeof d === 'string' ? new Date(d) : d
  const m = String(x.getMonth() + 1).padStart(2, '0')
  const day = String(x.getDate()).padStart(2, '0')
  return `${x.getFullYear()}-${m}-${day}`
}

export function startOfDay(d = new Date()) {
  const x = new Date(d); x.setHours(0, 0, 0, 0); return x
}
export function startOfMonth(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}
export function addDays(d: Date, n: number) {
  const x = new Date(d); x.setDate(x.getDate() + n); return x
}

export const shortDate = (d: string | Date) =>
  new Date(d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })
export const longDate = (d: string | Date) =>
  new Date(d).toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
export const dateTime = (d: string | Date) =>
  new Date(d).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}
