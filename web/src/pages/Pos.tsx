import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { AlertTriangle, Ban, CheckCircle2, History, Minus, Plus, Printer, Search, ShoppingCart, Trash2, UserPlus, X } from 'lucide-react'
import { db, type PaymentMethod, type Product, type Sale, type SaleItem } from '../db'
import { useSession } from '../lib/session'
import { cancelSale, cartTotals, completeSale, METHOD_LABEL, printReceipt, receiptNo, receiptText } from '../lib/sales'
import { addDays, dateTime, dayKey, money, round2 } from '../lib/format'
import { Badge, Card, Empty, Modal } from '../components/ui'
import { customerBalance } from '../lib/utang'
import { ScanButton } from '../components/Scanner'

const METHODS: PaymentMethod[] = ['cash', 'gcash', 'maya', 'bank', 'utang']
const METHOD_TONE = { cash: 'brand', gcash: 'blue', maya: 'green', bank: 'slate', utang: 'amber' } as const

export default function Pos() {
  const [tab, setTab] = useState<'sell' | 'history'>('sell')
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">POS / Sales</h1>
        <div className="flex rounded-xl bg-slate-100 p-1">
          <button onClick={() => setTab('sell')} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${tab === 'sell' ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'}`}><ShoppingCart size={16} /> Sell</button>
          <button onClick={() => setTab('history')} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${tab === 'history' ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'}`}><History size={16} /> Sales history</button>
        </div>
      </div>
      {tab === 'sell' ? <Register /> : <SalesHistory />}
    </div>
  )
}

/* ---------------- Register ---------------- */

function Register() {
  const products = useLiveQuery(() => db.products.filter((p) => p.active).sortBy('name'), [])
  const categories = useLiveQuery(() => db.categories.orderBy('name').toArray(), [])
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<number | 'all'>('all')
  const [cart, setCart] = useState<SaleItem[]>([])
  const [disc, setDisc] = useState<{ mode: 'peso' | 'pct'; input: string }>({ mode: 'peso', input: '' })
  const [showCart, setShowCart] = useState(false)
  const [checkout, setCheckout] = useState(false)
  const [done, setDone] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)

  const stockOf = useMemo(() => new Map(products?.map((p) => [p.id!, p])), [products])
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (products ?? []).filter((p) => (cat === 'all' || p.categoryId === cat) && (!s || p.name.toLowerCase().includes(s) || p.barcode === s))
  }, [products, q, cat])
  const subtotal = cartTotals(cart, 0).subtotal
  const discN = Number(disc.input) || 0
  const discount = disc.mode === 'pct' ? round2((subtotal * Math.min(discN, 100)) / 100) : discN
  const totals = cartTotals(cart, discount)
  const count = cart.reduce((a, i) => a + i.qty, 0)

  const add = (p: Product) => {
    setCart((c) => {
      const hit = c.find((i) => i.productId === p.id)
      if (hit) return c.map((i) => (i.productId === p.id ? { ...i, qty: i.qty + 1 } : i))
      return [...c, { productId: p.id!, name: p.name, qty: 1, price: p.price, cost: p.cost }]
    })
  }
  const setQty = (id: number, qty: number) => setCart((c) => (qty <= 0 ? c.filter((i) => i.productId !== id) : c.map((i) => (i.productId === id ? { ...i, qty: round2(qty) } : i))))

  const byBarcode = (code: string) => {
    const p = products?.find((x) => x.barcode === code.trim())
    if (p) { add(p); setQ(''); setNotice(`Added ${p.name}`) } else setNotice(`No product with barcode ${code}. Add it in Inventory first.`)
    setTimeout(() => setNotice(''), 2500)
  }

  const reset = () => { setCart([]); setDisc({ mode: 'peso', input: '' }); setShowCart(false); setCheckout(false); searchRef.current?.focus() }

  if (!products || !categories) return <p className="text-slate-400">Loading…</p>
  if (products.length === 0) {
    return <Card><Empty icon={<ShoppingCart />} title="No products to sell yet" text="Add your products in Inventory first, then come back here to sell." action={<Link to="/inventory" className="btn-primary mt-2">Go to Inventory</Link>} /></Card>
  }

  const cartPanel = (
    <CartPanel cart={cart} stockOf={stockOf} totals={totals} disc={disc} setDisc={setDisc} setQty={setQty}
      onClear={() => { setCart([]); setDisc({ mode: 'peso', input: '' }) }} onCheckout={() => setCheckout(true)} />
  )

  return (
    <div className={`grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] ${cart.length ? "pb-20 lg:pb-0" : ""}`}>
      <div className="min-w-0 space-y-3">
        <Card className="p-3">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) { const exact = products.find((p) => p.barcode === q.trim()); if (exact) byBarcode(q); else if (list.length === 1) { add(list[0]); setQ('') } } }}>
            <div className="relative flex-1">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input ref={searchRef} className="input pl-10" placeholder="Search or type barcode + Enter" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
            </div>
            <ScanButton onScan={byBarcode} />
          </form>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            <Chip on={cat === 'all'} onClick={() => setCat('all')}>All</Chip>
            {categories.map((c) => <Chip key={c.id} on={cat === c.id} onClick={() => setCat(c.id!)}>{c.name}</Chip>)}
          </div>
          {notice && <p className="mt-2 text-sm font-medium text-brand-700" role="status">{notice}</p>}
        </Card>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {list.map((p) => {
            const inCart = cart.find((i) => i.productId === p.id)?.qty
            return (
              <button key={p.id} onClick={() => add(p)} className={`relative flex min-h-24 flex-col rounded-2xl border bg-white p-3 text-left shadow-sm transition active:scale-[.97] ${inCart ? 'border-brand-500 ring-2 ring-brand-100' : 'border-slate-200 hover:border-brand-300'}`}>
                {inCart && <span className="absolute right-2 top-2 grid h-6 min-w-6 place-items-center rounded-full bg-brand-700 px-1.5 text-xs font-bold text-white">{inCart}</span>}
                <span className="line-clamp-2 pr-6 text-sm font-medium text-slate-900">{p.name}</span>
                <span className="mt-auto pt-2 text-base font-bold text-brand-800">{money(p.price)}</span>
                {p.trackStock === false ? <span className="text-xs text-sky-700">Service</span> : <span className={`text-xs ${p.stock <= 0 ? 'font-semibold text-red-600' : p.stock <= p.lowStock ? 'text-amber-700' : 'text-slate-500'}`}>{p.stock <= 0 ? 'Out of stock' : `${p.stock} ${p.unit} left`}</span>}
              </button>
            )
          })}
          {list.length === 0 && <p className="col-span-full py-6 text-center text-sm text-slate-500">No products match.</p>}
        </div>
      </div>

      <div className="hidden lg:block"><div className="sticky top-6">{cartPanel}</div></div>

      {cart.length > 0 && (
        <button onClick={() => setShowCart(true)} className="fixed inset-x-3 bottom-20 z-20 flex items-center gap-3 rounded-2xl bg-brand-700 px-4 py-3.5 text-white shadow-lg lg:hidden">
          <ShoppingCart size={20} /><span className="font-semibold">{count} item{count === 1 ? '' : 's'}</span>
          <span className="ml-auto text-lg font-bold">{money(totals.total)}</span><span className="text-sm opacity-90">View cart →</span>
        </button>
      )}
      <Modal open={showCart && !checkout && cart.length > 0} onClose={() => setShowCart(false)} title="Cart">{cartPanel}</Modal>

      {checkout && <Checkout cart={cart} discount={discount} onClose={() => setCheckout(false)} onDone={(id) => { reset(); setDone(id) }} />}
      {done != null && <ReceiptModal saleId={done} onClose={() => setDone(null)} justSold />}
    </div>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ${on ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600'}`}>{children}</button>
}

type Disc = { mode: 'peso' | 'pct'; input: string }

function CartPanel({ cart, stockOf, totals, disc, setDisc, setQty, onClear, onCheckout }: {
  cart: SaleItem[]; stockOf: Map<number, Product>; totals: ReturnType<typeof cartTotals>; disc: Disc
  setDisc: (d: Disc) => void; setQty: (id: number, q: number) => void; onClear: () => void; onCheckout: () => void
}) {
  const discMode = disc.mode
  const setDiscMode = (mode: Disc['mode']) => setDisc({ ...disc, mode })
  const discInput = disc.input
  const setDiscInput = (input: string) => setDisc({ ...disc, input })

  return (
    <Card className="flex flex-col p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold">Current sale</h2>
        {cart.length > 0 && <button className="flex items-center gap-1 text-sm text-slate-500 hover:text-red-600" onClick={onClear}><Trash2 size={15} /> Clear</button>}
      </div>
      {cart.length === 0 ? <Empty icon={<ShoppingCart />} title="Cart is empty" text="Tap a product or scan a barcode to add it." /> : (
        <>
          <ul className="max-h-[45vh] divide-y divide-slate-100 overflow-y-auto">
            {cart.map((i) => {
              const p = stockOf.get(i.productId)
              const short = p && p.trackStock !== false && i.qty > p.stock
              return (
                <li key={i.productId} className="py-2.5">
                  <div className="flex items-start gap-2">
                    <span className="min-w-0 flex-1 text-sm font-medium">{i.name}<span className="block text-xs font-normal text-slate-500">{money(i.price)} each</span></span>
                    <span className="text-sm font-semibold tabular-nums">{money(i.qty * i.price)}</span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <button className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100" onClick={() => setQty(i.productId, i.qty - 1)} aria-label={`Less ${i.name}`}><Minus size={16} /></button>
                    <QtyInput value={i.qty} label={i.name} onCommit={(q) => setQty(i.productId, q)} />
                    <button className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100" onClick={() => setQty(i.productId, i.qty + 1)} aria-label={`More ${i.name}`}><Plus size={16} /></button>
                    <button className="ml-auto rounded-lg p-2 text-slate-400 hover:text-red-600" onClick={() => setQty(i.productId, 0)} aria-label={`Remove ${i.name}`}><X size={16} /></button>
                  </div>
                  {short && <p className="mt-1 flex items-center gap-1 text-xs text-amber-700"><AlertTriangle size={13} /> Only {p!.stock} in stock — check your count</p>}
                </li>
              )
            })}
          </ul>
          <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-sm">
            <div className="flex justify-between"><span className="text-slate-600">Subtotal</span><span className="tabular-nums">{money(totals.subtotal)}</span></div>
            <div className="flex items-center gap-2">
              <span className="text-slate-600">Discount</span>
              <div className="ml-auto flex overflow-hidden rounded-lg border border-slate-200">
                <button className={`px-2 py-1 text-xs font-semibold ${discMode === 'peso' ? 'bg-brand-700 text-white' : ''}`} onClick={() => setDiscMode('peso')}>₱</button>
                <button className={`px-2 py-1 text-xs font-semibold ${discMode === 'pct' ? 'bg-brand-700 text-white' : ''}`} onClick={() => setDiscMode('pct')}>%</button>
              </div>
              <input className="h-8 w-20 rounded-lg border border-slate-200 px-2 text-right" inputMode="decimal" placeholder="0" value={discInput} onChange={(e) => setDiscInput(e.target.value.replace(/[^\d.]/g, ''))} aria-label="Discount" />
            </div>
            {totals.discount > 0 && <div className="flex justify-between text-emerald-700"><span>Less discount</span><span className="tabular-nums">−{money(totals.discount)}</span></div>}
            <div className="flex justify-between text-lg font-bold"><span>Total</span><span className="tabular-nums">{money(totals.total)}</span></div>
          </div>
          <button className="btn-primary mt-3 w-full py-3.5 text-base" onClick={onCheckout}>Charge {money(totals.total)}</button>
        </>
      )}
    </Card>
  )
}

function QtyInput({ value, label, onCommit }: { value: number; label: string; onCommit: (q: number) => void }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const commit = () => { const n = Number(text); if (n > 0) onCommit(n); else setText(String(value)) }
  return (
    <input className="h-9 w-16 rounded-lg border border-slate-200 text-center font-semibold" inputMode="decimal" value={text} aria-label={`Quantity of ${label}`}
      onChange={(e) => setText(e.target.value.replace(/[^\d.]/g, ''))} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />
  )
}

/* ---------------- Checkout ---------------- */

function Checkout({ cart, discount, onClose, onDone }: { cart: SaleItem[]; discount: number; onClose: () => void; onDone: (id: number) => void }) {
  const { user } = useSession()
  const { total } = cartTotals(cart, discount)
  const customers = useLiveQuery(() => db.customers.orderBy('name').toArray(), [])
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [cash, setCash] = useState('')
  const [ref, setRef] = useState('')
  const [customerId, setCustomerId] = useState<number | ''>('')
  const [newCustomer, setNewCustomer] = useState('')
  const [addingCustomer, setAddingCustomer] = useState(false)
  const [due, setDue] = useState(dayKey(addDays(new Date(), 15)))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const owed = useLiveQuery(async () => (customerId ? customerBalance(customerId) : 0), [customerId])
  const limit = customers?.find((c) => c.id === customerId)?.creditLimit

  const cashN = cash === '' ? total : Number(cash)
  const change = round2(cashN - total)
  const quick = [...new Set([total, ...[20, 50, 100, 200, 500, 1000].filter((v) => v > total).slice(0, 4)])]

  const confirm = async () => {
    setErr('')
    let cid = customerId || undefined
    if (method === 'utang') {
      if (addingCustomer) {
        if (newCustomer.trim().length < 2) return setErr('Enter the customer name.')
        cid = (await db.customers.add({ name: newCustomer.trim(), createdAt: new Date().toISOString() })) as number
      }
      if (!cid) return setErr('Choose who is taking this on utang.')
    }
    if (method === 'cash' && cashN < total) return setErr('Cash received is less than the total.')
    setBusy(true)
    try {
      const id = await completeSale({
        items: cart, discount, paymentMethod: method, userId: user.id,
        cashReceived: method === 'cash' ? cashN : undefined,
        paymentRef: ['gcash', 'maya', 'bank'].includes(method) ? ref : undefined,
        customerId: method === 'utang' ? cid : undefined,
        dueDate: method === 'utang' ? new Date(`${due}T23:59:00`).toISOString() : undefined,
      })
      onDone(id)
    } catch (e) {
      setErr((e as Error).message); setBusy(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="Payment">
      <p className="text-center text-sm text-slate-500">Amount due</p>
      <p className="text-center text-4xl font-bold tabular-nums text-slate-900">{money(total)}</p>

      <div className="mt-4 grid grid-cols-5 gap-1.5">
        {METHODS.map((m) => (
          <button key={m} onClick={() => setMethod(m)} className={`rounded-xl px-1 py-2.5 text-xs font-semibold ${method === m ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700'}`}>{METHOD_LABEL[m].replace(' transfer', '')}</button>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {method === 'cash' && (
          <>
            <div><label className="label" htmlFor="ck-c">Cash received</label>
              <input id="ck-c" className="input text-lg" inputMode="decimal" placeholder={String(total)} value={cash} onChange={(e) => setCash(e.target.value.replace(/[^\d.]/g, ''))} autoFocus /></div>
            <div className="flex flex-wrap gap-2">{quick.map((v) => <button key={v} className="btn-ghost px-3 py-1.5" onClick={() => setCash(String(v))}>{v === total ? 'Exact' : `₱${v}`}</button>)}</div>
            <div className={`rounded-xl p-3 text-center ${change < 0 ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'}`}>
              <p className="text-sm">{change < 0 ? 'Still short' : 'Change'}</p><p className="text-2xl font-bold tabular-nums">{money(Math.abs(change))}</p>
            </div>
          </>
        )}
        {['gcash', 'maya', 'bank'].includes(method) && (
          <div><label className="label" htmlFor="ck-r">Reference number <span className="font-normal text-slate-400">(from the customer's confirmation)</span></label>
            <input id="ck-r" className="input" inputMode="numeric" value={ref} onChange={(e) => setRef(e.target.value)} autoFocus />
            <p className="mt-1.5 text-xs text-slate-500">Check the payment arrived in your {METHOD_LABEL[method]} before handing over the items.</p></div>
        )}
        {method === 'utang' && (
          <>
            {!addingCustomer ? (
              <div><label className="label" htmlFor="ck-cu">Customer</label>
                <div className="flex gap-2">
                  <select id="ck-cu" className="input" value={customerId} onChange={(e) => setCustomerId(e.target.value ? Number(e.target.value) : '')}>
                    <option value="">Choose customer…</option>
                    {customers?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <button className="btn-ghost shrink-0 px-3" onClick={() => setAddingCustomer(true)} aria-label="New customer"><UserPlus size={18} /></button>
                </div></div>
            ) : (
              <div><label className="label" htmlFor="ck-nc">New customer name</label>
                <div className="flex gap-2"><input id="ck-nc" className="input" value={newCustomer} onChange={(e) => setNewCustomer(e.target.value)} autoFocus />
                  <button className="btn-ghost shrink-0 px-3" onClick={() => setAddingCustomer(false)}>Cancel</button></div></div>
            )}
            {customerId !== '' && !addingCustomer && owed !== undefined && (
              <p className={`rounded-xl p-2.5 text-sm ${limit && owed + total > limit ? 'bg-red-50 text-red-700' : 'bg-slate-50 text-slate-600'}`}>
                Current utang: <b>{money(owed)}</b> → after this sale <b>{money(owed + total)}</b>
                {limit ? (owed + total > limit ? ` · over the ${money(limit)} limit` : ` · limit ${money(limit)}`) : ''}
              </p>
            )}
            <div><label className="label" htmlFor="ck-d">Pay by</label><input id="ck-d" type="date" className="input" value={due} min={dayKey()} onChange={(e) => setDue(e.target.value)} /></div>
          </>
        )}
        {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
        <button className="btn-primary w-full py-3.5 text-base" disabled={busy || (method === 'cash' && change < 0)} onClick={confirm}>
          <CheckCircle2 size={20} /> Complete sale
        </button>
      </div>
    </Modal>
  )
}

/* ---------------- Receipt ---------------- */

function ReceiptModal({ saleId, onClose, justSold }: { saleId: number; onClose: () => void; justSold?: boolean }) {
  const { business, user } = useSession()
  const data = useLiveQuery(async () => {
    const sale = await db.sales.get(saleId)
    if (!sale) return null
    const [cashier, customer] = await Promise.all([sale.userId ? db.users.get(sale.userId) : undefined, sale.customerId ? db.customers.get(sale.customerId) : undefined])
    return { sale, cashier: cashier?.name, customer: customer?.name }
  }, [saleId])
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const [err, setErr] = useState('')

  if (!data) return null
  const { sale } = data
  const text = receiptText(sale, business, data.cashier, data.customer)
  const canCancel = sale.status === 'completed' && user.role !== 'cashier'

  const doCancel = async () => {
    if (reason.trim().length < 3) return setErr('Write the reason for cancelling.')
    await cancelSale(saleId, reason, user.id)
    setCancelling(false)
  }

  return (
    <Modal open onClose={onClose} title={justSold ? 'Sale complete' : `Receipt ${receiptNo(saleId)}`}>
      {justSold && <p className="mb-3 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800"><CheckCircle2 size={18} /> Saved. Stock has been updated.</p>}
      {sale.status === 'cancelled' && <p className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">Cancelled {sale.cancelledAt && dateTime(sale.cancelledAt)} — {sale.cancelReason}</p>}
      <pre className="max-h-[45vh] overflow-auto rounded-xl bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800">{text}</pre>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn-ghost" onClick={() => printReceipt(text, receiptNo(saleId))}><Printer size={17} /> Print</button>
        <button className="btn-primary" onClick={onClose}>{justSold ? 'New sale' : 'Close'}</button>
      </div>
      {canCancel && !cancelling && <button className="mt-3 flex w-full items-center justify-center gap-1.5 text-sm font-medium text-red-600" onClick={() => setCancelling(true)}><Ban size={15} /> Cancel this sale</button>}
      {cancelling && (
        <div className="mt-3 space-y-2 rounded-xl border border-red-200 bg-red-50/60 p-3">
          <label className="label" htmlFor="cx-r">Reason for cancelling</label>
          <input id="cx-r" className="input" placeholder="e.g. Wrong item, customer returned" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
          <p className="text-xs text-slate-600">The sale stays on record as cancelled, and the items go back to stock.</p>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <div className="flex gap-2"><button className="btn-ghost flex-1" onClick={() => setCancelling(false)}>Keep sale</button><button className="btn-danger flex-1" onClick={doCancel}>Cancel sale</button></div>
        </div>
      )}
    </Modal>
  )
}

/* ---------------- Sales history ---------------- */

function SalesHistory() {
  const [day, setDay] = useState(dayKey())
  const [show, setShow] = useState<'all' | 'completed' | 'cancelled'>('all')
  const [open, setOpen] = useState<number | null>(null)
  const data = useLiveQuery(async () => {
    const start = new Date(`${day}T00:00:00`), end = addDays(start, 1)
    const sales = await db.sales.where('date').between(start.toISOString(), end.toISOString(), true, false).reverse().sortBy('date')
    const custIds = [...new Set(sales.map((s) => s.customerId).filter(Boolean))] as number[]
    const customers = await db.customers.bulkGet(custIds)
    return { sales, names: new Map(customers.filter(Boolean).map((c) => [c!.id!, c!.name])) }
  }, [day])

  if (!data) return <p className="text-slate-400">Loading…</p>
  const done = data.sales.filter((s) => s.status === 'completed')
  const total = done.reduce((a, s) => a + s.total, 0)
  const byMethod = METHODS.map((m) => ({ m, v: done.filter((s) => s.paymentMethod === m).reduce((a, s) => a + s.total, 0) })).filter((x) => x.v > 0)
  const shown = data.sales.filter((s) => show === 'all' || s.status === show)

  return (
    <div className="space-y-3">
      <Card className="flex flex-wrap items-center gap-3 p-3">
        <input type="date" className="input w-auto" value={day} max={dayKey()} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Date" />
        <select className="input w-auto" value={show} onChange={(e) => setShow(e.target.value as typeof show)} aria-label="Show">
          <option value="all">All sales</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option>
        </select>
        <div className="ml-auto text-right"><p className="text-xs text-slate-500">{done.length} sales</p><p className="text-xl font-bold tabular-nums">{money(total)}</p></div>
      </Card>
      {byMethod.length > 0 && (
        <div className="flex flex-wrap gap-2">{byMethod.map(({ m, v }) => <Badge key={m} tone={METHOD_TONE[m]}>{METHOD_LABEL[m]}: {money(v)}</Badge>)}</div>
      )}
      <Card>
        {shown.length === 0 ? <Empty icon={<History />} title="No sales on this day" /> : (
          <ul className="divide-y divide-slate-100">
            {shown.map((s: Sale) => (
              <li key={s.id}>
                <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => setOpen(s.id!)}>
                  <span className="w-16 shrink-0 text-sm tabular-nums text-slate-500">{new Date(s.date).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm font-medium ${s.status === 'cancelled' ? 'text-slate-400 line-through' : ''}`}>{s.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</span>
                    <span className="text-xs text-slate-500">{receiptNo(s.id!)}{s.customerId && ` · ${data.names.get(s.customerId) ?? ''}`}</span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className={`text-sm font-semibold tabular-nums ${s.status === 'cancelled' ? 'text-slate-400 line-through' : ''}`}>{money(s.total)}</span>
                    {s.status === 'cancelled' ? <Badge tone="red">Cancelled</Badge> : <Badge tone={METHOD_TONE[s.paymentMethod]}>{METHOD_LABEL[s.paymentMethod]}</Badge>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {open != null && <ReceiptModal saleId={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
