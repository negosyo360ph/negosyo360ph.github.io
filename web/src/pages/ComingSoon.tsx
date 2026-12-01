import { Hammer } from 'lucide-react'
import { Card } from '../components/ui'
import { NAV } from '../components/Shell'

const PLANS: Record<string, string[]> = {
  pos: ['Add products to cart (search or barcode)', 'Quantity adjustment and discounts', 'Cash with change computation', 'GCash / Maya / bank transfer recording', 'Utang sales linked to customers', 'Receipt view and printing', 'Sales history and cancellations with audit record'],
  inventory: ['Products, categories, prices and costs', 'Stock-in, stock-out and adjustments', 'Damaged goods', 'Low-stock thresholds', 'Inventory history per product', 'Barcode / QR labels'],
  expenses: ['Record expenses with categories', 'Paid from cash, GCash, Maya or bank', 'Notes and dates', 'Daily and monthly expense reports'],
  utang: ['Customer records', 'Credit transactions and due dates', 'Partial payments', 'Outstanding balances', 'Customer ledger and payment history'],
  suppliers: ['Supplier directory', 'Purchases and purchase history', 'Stock receiving', 'Supplier payment records'],
  employees: ['Employee profiles', 'Time-in / time-out attendance', 'Basic employee sales monitoring', 'Daily and monthly attendance reports'],
  reports: ['Daily and monthly sales', 'Profit estimate and expenses', 'Inventory valuation and stock movement', 'Customer balances', 'Employee attendance', 'CSV, Excel and PDF export, printable reports'],
}

export default function ComingSoon({ module }: { module: keyof typeof PLANS }) {
  const nav = NAV.find((n) => n.to === `/${module}`)!
  const Icon = nav.icon
  return (
    <div className="mx-auto max-w-xl">
      <Card className="p-6">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Icon size={26} /></span>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">{nav.label}</h1>
        <p className="mt-1 flex items-center gap-2 text-sm text-slate-500"><Hammer size={15} /> Being built next. The database for this module is already in place.</p>
        <ul className="mt-5 space-y-2">
          {PLANS[module].map((p) => (
            <li key={p} className="flex gap-2.5 text-sm text-slate-700"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />{p}</li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
