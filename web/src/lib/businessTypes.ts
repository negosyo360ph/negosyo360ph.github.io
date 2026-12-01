import {
  Apple, Croissant, Droplets, Hammer, Package, Printer, Scissors, Shirt, ShoppingBasket, Smartphone, Soup, Sprout, Store, Truck, WashingMachine, Wrench,
} from 'lucide-react'

/**
 * One common system for every business. The business type only sets sensible defaults:
 * which modules are switched on and whether new items default to products (with stock) or services.
 * Everything can be changed later in Settings.
 */

export type ModuleKey = 'pos' | 'inventory' | 'expenses' | 'utang' | 'suppliers' | 'employees' | 'reports'
export type Modules = Record<ModuleKey, boolean>

export const MODULE_INFO: Record<ModuleKey, { label: string; text: string }> = {
  pos: { label: 'POS / Sales', text: 'Sell, receipts and sales history' },
  inventory: { label: 'Inventory', text: 'Products, services and stock' },
  expenses: { label: 'Expenses', text: 'Bills, supplies and cash drawer' },
  utang: { label: 'Customer Utang', text: 'Credit sales and collections' },
  suppliers: { label: 'Suppliers', text: 'Purchases and supplier payments' },
  employees: { label: 'Employees', text: 'Staff and attendance' },
  reports: { label: 'Reports', text: 'Sales, profit and exports' },
}

export const CATEGORIES = [
  { id: 'retail', label: 'Retail', sample: 'Sari-sari store, grocery' },
  { id: 'food', label: 'Food & Beverage', sample: 'Carinderia, bakery' },
  { id: 'services', label: 'Services', sample: 'Salon, laundry' },
  { id: 'repair', label: 'Repair & Maintenance', sample: 'Motorcycle repair' },
  { id: 'online', label: 'Online Business', sample: 'Online selling' },
  { id: 'wholesale', label: 'Wholesale', sample: 'Distributor' },
  { id: 'agriculture', label: 'Agriculture', sample: 'Farm supplies' },
  { id: 'other', label: 'Other', sample: 'Custom business' },
] as const
export type CategoryId = (typeof CATEGORIES)[number]['id']

/** What the business mainly sells: decides if new items track stock by default. */
export type Sells = 'products' | 'services' | 'both'

export interface BusinessType {
  id: string
  label: string
  category: CategoryId
  icon: typeof Store
  sells: Sells
  off?: ModuleKey[] // modules switched off by default
}

export const BUSINESS_TYPES: BusinessType[] = [
  { id: 'sari-sari', label: 'Sari-sari Store', category: 'retail', icon: Store, sells: 'products' },
  { id: 'mini-grocery', label: 'Mini Grocery', category: 'retail', icon: ShoppingBasket, sells: 'products' },
  { id: 'carinderia', label: 'Carinderia / Eatery', category: 'food', icon: Soup, sells: 'products' },
  { id: 'bakery', label: 'Bakery', category: 'food', icon: Croissant, sells: 'products' },
  { id: 'food-stall', label: 'Food Stall', category: 'food', icon: Apple, sells: 'products', off: ['employees'] },
  { id: 'clothing', label: 'Clothing Store', category: 'retail', icon: Shirt, sells: 'products' },
  { id: 'salon', label: 'Salon / Barbershop', category: 'services', icon: Scissors, sells: 'both' },
  { id: 'laundry', label: 'Laundry Shop', category: 'services', icon: WashingMachine, sells: 'services' },
  { id: 'repair', label: 'Repair Shop', category: 'repair', icon: Wrench, sells: 'both' },
  { id: 'printing', label: 'Printing Shop', category: 'services', icon: Printer, sells: 'both' },
  { id: 'online', label: 'Online Selling', category: 'online', icon: Smartphone, sells: 'products', off: ['employees'] },
  { id: 'water', label: 'Water Refilling Station', category: 'services', icon: Droplets, sells: 'both' },
  { id: 'hardware', label: 'Hardware Store', category: 'retail', icon: Hammer, sells: 'products' },
  { id: 'wholesale', label: 'Wholesale / Distribution', category: 'wholesale', icon: Truck, sells: 'products' },
  { id: 'agriculture', label: 'Agriculture', category: 'agriculture', icon: Sprout, sells: 'products' },
  { id: 'other', label: 'Other', category: 'other', icon: Package, sells: 'both' },
]

export const ALL_ON: Modules = { pos: true, inventory: true, expenses: true, utang: true, suppliers: true, employees: true, reports: true }

export function getType(id?: string): BusinessType {
  return BUSINESS_TYPES.find((t) => t.id === id) ?? BUSINESS_TYPES[BUSINESS_TYPES.length - 1]
}

export function defaultModules(typeId?: string): Modules {
  const m = { ...ALL_ON }
  for (const k of getType(typeId).off ?? []) m[k] = false
  return m
}

/** Map a business saved by the first version (free-text type) to the new type list. */
export function guessTypeId(label?: string): string {
  if (!label) return 'other'
  const l = label.toLowerCase()
  const direct = BUSINESS_TYPES.find((t) => t.label.toLowerCase() === l)
  if (direct) return direct.id
  const rules: [RegExp, string][] = [
    [/sari/, 'sari-sari'], [/grocery/, 'mini-grocery'], [/carinderia|eatery|food stall/, 'carinderia'], [/online/, 'online'],
    [/hardware|construction/, 'hardware'], [/salon|barber/, 'salon'], [/retail/, 'clothing'], [/bakery/, 'bakery'],
  ]
  return rules.find(([r]) => r.test(l))?.[1] ?? 'other'
}

export const categoryLabel = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)?.label ?? 'Other'

