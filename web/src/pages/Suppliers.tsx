import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Ban, ClipboardList, PackageCheck, Plus, Search, Send, ShieldAlert, Truck, Wallet, X } from 'lucide-react'
import { db, logAudit, type PurchaseItem, type Supplier, type SupplierPayment } from '../db'
import { useSession } from '../lib/session'
import { cancelPurchase, createPurchase, paySupplier, poNo, purchaseOrderText, purchaseTotal, receivePurchase, supplierAccounts } from '../lib/suppliers'
import { shareText } from '../lib/utang'
import { dateTime, money, round2, shortDate, startOfMonth } from '../lib/format'
import { METHOD_LABEL } from '../lib/sales'
import { Badge, Card, Empty, Modal, Stat } from '../components/ui'

const PAY_METHODS = ['cash', 'gcash', 'maya', 'bank'] as const
const STATUS = { ordered: { label: 'Ordered', tone: 'blue' }, received: { label: 'Received', tone: 'green' }, cancelled: { label: 'Cancelled', tone: 'slate' } } as const

export default function Suppliers() {
  const { user } = useSession()
  const accounts = useLiveQuery(supplierAccounts)
  const purchases = useLiveQuery(() => db.purchases.orderBy('date').reverse().toArray(), [])
  const [tab, setTab] = useState<'suppliers' | 'purchases'>('suppliers')
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null)
  const [viewing, setViewing] = useState<number | null>(null)
  const [buying, setBuying] = useState<{ supplierId?: number } | null>(null)
  const [openPo, setOpenPo] = useState<number | null>(null)

  if (user.role === 'cashier') {
    return <Card><Empty icon={<ShieldAlert />} title="Owner or manager only" text="Ask the owner to record purchases and supplier payments." /></Card>
  }
  if (!accounts || !purchases) return <p className="text-slate-400">Loading…</p>

  const names = new Map(accounts.map((a) => [a.supplier.id!, a.supplier.name]))
  const owed = accounts.reduce((a, x) => a + Math.max(0, x.owed), 0)
  const monthISO = startOfMonth().toISOString()
  const monthBought = purchases.filter((p) => p.status === 'received' && (p.receivedAt ?? p.date) >= monthISO).reduce((a, p) => a + p.total, 0)
  const open = purchases.filter((p) => p.status === 'ordered')

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Suppliers</h1>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={() => setEditing('new')}><Plus size={18} /> Supplier</button>
          <button className="btn-primary" disabled={!accounts.length} onClick={() => setBuying({})}><ClipboardList size={18} /> New purchase</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="You owe suppliers" value={money(owed)} icon={<Wallet size={17} />} tone={owed > 0 ? 'amber' : 'slate'} />
        <Stat label="Open orders" value={String(open.length)} icon={<ClipboardList size={17} />} tone="blue" sub={open.length ? money(open.reduce((a, p) => a + p.total, 0)) : 'Waiting for delivery'} />
        <Stat label="Received this month" value={money(monthBought)} icon={<PackageCheck size={17} />} tone="green" />
      </div>

      <div className="flex w-fit rounded-xl bg-slate-100 p-1">
        {(['suppliers', 'purchases'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${tab === t ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'}`}>{t === 'suppliers' ? 'Suppliers' : 'Purchases'}</button>
        ))}
      </div>

      {tab === 'suppliers' ? (
        <Card>
          {accounts.length === 0 ? (
            <Empty icon={<Truck />} title="No suppliers yet" text="Add where you buy your stock: a wholesaler, distributor or market stall." action={<button className="btn-primary mt-2" onClick={() => setEditing('new')}><Plus size={18} /> Add supplier</button>} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {accounts.map((a) => (
                <li key={a.supplier.id}>
                  <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => setViewing(a.supplier.id!)}>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><Truck size={18} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{a.supplier.name}</span>
                      <span className="text-xs text-slate-500">{a.supplier.phone ?? 'No phone'}{a.lastPurchase && ` · last order ${shortDate(a.lastPurchase)}`}{a.open > 0 && ` · ${a.open} open`}</span>
                    </span>
                    {a.owed > 0.009 ? <span className="text-right"><span className="block font-semibold tabular-nums">{money(a.owed)}</span><Badge tone="amber">You owe</Badge></span> : <Badge tone="green">Paid up</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : (
        <Card>
          {purchases.length === 0 ? <Empty icon={<ClipboardList />} title="No purchases yet" text="Create a purchase order, then mark it received when the delivery arrives." /> : (
            <ul className="divide-y divide-slate-100">
              {purchases.map((p) => (
                <li key={p.id}>
                  <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => setOpenPo(p.id!)}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{names.get(p.supplierId) ?? 'Supplier'} · {p.items.length} item{p.items.length === 1 ? '' : 's'}</span>
                      <span className="text-xs text-slate-500">{poNo(p.id!)} · {dateTime(p.date)}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1"><span className="text-sm font-semibold tabular-nums">{money(p.total)}</span><Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {editing && <SupplierForm supplier={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {viewing != null && <SupplierDetail supplierId={viewing} onClose={() => setViewing(null)} onEdit={(s) => { setViewing(null); setEditing(s) }}
        onBuy={() => { setViewing(null); setBuying({ supplierId: viewing }) }} onOpenPo={(id) => { setViewing(null); setOpenPo(id) }} />}
      {buying && <PurchaseForm supplierId={buying.supplierId} onClose={() => setBuying(null)} onSaved={(id) => { setBuying(null); setOpenPo(id); setTab('purchases') }} />}
      {openPo != null && <PurchaseDetail id={openPo} onClose={() => setOpenPo(null)} />}
    </div>
  )
}

function SupplierForm({ supplier, onClose }: { supplier: Supplier | null; onClose: () => void }) {
  const { user } = useSession()
  const [f, setF] = useState({ name: supplier?.name ?? '', contact: supplier?.contact ?? '', phone: supplier?.phone ?? '', address: supplier?.address ?? '' })
  const [err, setErr] = useState('')
  const save = async () => {
    if (f.name.trim().length < 2) return setErr('Enter the supplier name.')
    const data = { name: f.name.trim(), contact: f.contact.trim() || undefined, phone: f.phone.trim() || undefined, address: f.address.trim() || undefined }
    if (supplier) await db.suppliers.update(supplier.id!, data)
    else await db.suppliers.add({ ...data, createdAt: new Date().toISOString() })
    await logAudit({ userId: user.id, action: supplier ? 'update' : 'create', entity: 'supplier', entityId: supplier?.id, detail: data.name })
    onClose()
  }
  return (
    <Modal open onClose={onClose} title={supplier ? 'Edit supplier' : 'Add supplier'}>
      <div className="space-y-3">
        <div><label className="label" htmlFor="s-n">Supplier name</label><input id="s-n" className="input" placeholder="e.g. Puregold Wholesale" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="s-c">Contact person</label><input id="s-c" className="input" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></div>
          <div><label className="label" htmlFor="s-p">Phone</label><input id="s-p" className="input" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
        </div>
        <div><label className="label" htmlFor="s-a">Address</label><input id="s-a" className="input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <button className="btn-primary w-full" onClick={save}>{supplier ? 'Save' : 'Add supplier'}</button>
      </div>
    </Modal>
  )
}

function SupplierDetail({ supplierId, onClose, onEdit, onBuy, onOpenPo }: { supplierId: number; onClose: () => void; onEdit: (s: Supplier) => void; onBuy: () => void; onOpenPo: (id: number) => void }) {
  const { user } = useSession()
  const data = useLiveQuery(async () => {
    const acc = (await supplierAccounts()).find((a) => a.supplier.id === supplierId)
    const [purchases, payments] = await Promise.all([
      db.purchases.where('supplierId').equals(supplierId).reverse().sortBy('date'),
      db.supplierPayments.where('supplierId').equals(supplierId).reverse().sortBy('date'),
    ])
    return { acc, purchases, payments }
  }, [supplierId])
  const [paying, setPaying] = useState(false)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<SupplierPayment['method']>('cash')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  if (!data?.acc) return null
  const { acc, purchases, payments } = data
  const s = acc.supplier

  const pay = async () => {
    try { await paySupplier(supplierId, Number(amount), method, note, user.id); setPaying(false); setAmount(''); setNote(''); setErr('') } catch (e) { setErr((e as Error).message) }
  }

  return (
    <Modal open onClose={onClose} title={s.name}>
      <p className="text-sm text-slate-500">{[s.contact, s.phone, s.address].filter(Boolean).join(' · ') || 'No contact details'} <button className="ml-1 font-semibold text-brand-700" onClick={() => onEdit(s)}>Edit</button></p>
      <div className={`mt-3 rounded-2xl p-4 text-center ${acc.owed > 0.009 ? 'bg-amber-50' : 'bg-emerald-50'}`}>
        <p className="text-sm text-slate-600">You owe</p><p className="text-3xl font-bold tabular-nums">{money(Math.max(0, acc.owed))}</p>
        <p className="mt-1 text-xs text-slate-500">Received {money(acc.purchased)} · paid {money(acc.paid)}</p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn-primary" onClick={onBuy}><ClipboardList size={17} /> New purchase</button>
        <button className="btn-soft" onClick={() => setPaying(true)}><Wallet size={17} /> Record payment</button>
      </div>
      {paying && (
        <div className="mt-3 space-y-2 rounded-xl border border-brand-200 bg-brand-50/50 p-3">
          <label className="label" htmlFor="sp-a">Amount paid</label>
          <div className="flex gap-2"><input id="sp-a" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} autoFocus />
            {acc.owed > 0 && <button className="btn-ghost shrink-0 px-3" onClick={() => setAmount(String(acc.owed))}>Full</button>}</div>
          <div className="grid grid-cols-4 gap-1.5">{PAY_METHODS.map((m) => <button key={m} onClick={() => setMethod(m)} className={`rounded-lg py-2 text-xs font-semibold ${method === m ? 'bg-brand-700 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}>{METHOD_LABEL[m].replace(' transfer', '')}</button>)}</div>
          <input className="input" placeholder="Note (optional), e.g. ref no." value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
          {err && <p className="text-sm text-red-600">{err}</p>}
          <div className="flex gap-2"><button className="btn-ghost flex-1" onClick={() => setPaying(false)}>Cancel</button><button className="btn-primary flex-1" onClick={pay}>Save</button></div>
        </div>
      )}
      <h4 className="mt-5 text-sm font-semibold text-slate-700">Purchases</h4>
      {purchases.length === 0 ? <p className="mt-1 text-sm text-slate-500">None yet.</p> : (
        <ul className="mt-1 divide-y divide-slate-100">
          {purchases.slice(0, 20).map((p) => (
            <li key={p.id}><button className="flex w-full items-center gap-2 py-2 text-left text-sm" onClick={() => onOpenPo(p.id!)}>
              <span className="flex-1">{poNo(p.id!)} · {shortDate(p.date)}</span><span className="tabular-nums">{money(p.total)}</span><Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
            </button></li>
          ))}
        </ul>
      )}
      <h4 className="mt-4 text-sm font-semibold text-slate-700">Payments</h4>
      {payments.length === 0 ? <p className="mt-1 text-sm text-slate-500">None yet.</p> : (
        <ul className="mt-1 divide-y divide-slate-100">
          {payments.slice(0, 20).map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-2 text-sm"><span className="flex-1">{dateTime(p.date)} · {METHOD_LABEL[p.method]}{p.note && ` · ${p.note}`}</span><span className="font-semibold tabular-nums text-emerald-600">−{money(p.amount)}</span></li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

function PurchaseForm({ supplierId, onClose, onSaved }: { supplierId?: number; onClose: () => void; onSaved: (id: number) => void }) {
  const { user } = useSession()
  const suppliers = useLiveQuery(() => db.suppliers.orderBy('name').toArray(), [])
  const products = useLiveQuery(() => db.products.filter((p) => p.active && p.trackStock !== false).sortBy('name'), [])
  const [sid, setSid] = useState<number | ''>(supplierId ?? '')
  const [items, setItems] = useState<PurchaseItem[]>([])
  const [q, setQ] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? (products ?? []).filter((p) => p.name.toLowerCase().includes(s) || p.barcode === s).slice(0, 6) : []
  }, [q, products])

  const add = (id: number, qty = 1) => {
    const p = products?.find((x) => x.id === id)
    if (!p || items.some((i) => i.productId === id)) return
    setItems((it) => [...it, { productId: id, name: p.name, qty, cost: p.cost }])
  }
  const addLowStock = () => {
    const low = (products ?? []).filter((p) => p.stock <= p.lowStock && !items.some((i) => i.productId === p.id))
    setItems((it) => [...it, ...low.map((p) => ({ productId: p.id!, name: p.name, qty: Math.max(1, Math.ceil(p.lowStock * 3 - p.stock)), cost: p.cost }))])
  }
  const set = (id: number, k: 'qty' | 'cost', v: string) => setItems((it) => it.map((i) => (i.productId === id ? { ...i, [k]: Number(v.replace(/[^\d.]/g, '')) || 0 } : i)))

  const save = async () => {
    setErr('')
    if (!sid) return setErr('Choose the supplier.')
    try { onSaved(await createPurchase(sid, items, note, user.id)) } catch (e) { setErr((e as Error).message) }
  }

  const lowCount = (products ?? []).filter((p) => p.stock <= p.lowStock).length

  return (
    <Modal open onClose={onClose} title="New purchase order">
      <div className="space-y-3">
        <div><label className="label" htmlFor="po-s">Supplier</label>
          <select id="po-s" className="input" value={sid} onChange={(e) => setSid(e.target.value ? Number(e.target.value) : '')}>
            <option value="">Choose supplier…</option>{suppliers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></div>
        <div className="relative">
          <label className="label" htmlFor="po-q">Add items</label>
          <div className="relative"><Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input id="po-q" className="input pl-10" placeholder="Search product" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {matches.length > 0 && (
            <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
              {matches.map((p) => <li key={p.id}><button className="flex w-full justify-between px-3 py-2.5 text-left text-sm hover:bg-slate-50" onClick={() => { add(p.id!); setQ('') }}><span>{p.name}</span><span className="text-slate-500">{p.stock} left</span></button></li>)}
            </ul>
          )}
        </div>
        {lowCount > 0 && <button className="btn-soft w-full" onClick={addLowStock}><Plus size={16} /> Add all {lowCount} low-stock items</button>}
        {items.length > 0 && (
          <div className="rounded-xl border border-slate-200">
            <div className="grid grid-cols-[1fr_64px_80px_24px] gap-2 border-b border-slate-100 px-3 py-2 text-xs font-semibold text-slate-500"><span>Item</span><span>Qty</span><span>Cost each</span><span /></div>
            {items.map((i) => (
              <div key={i.productId} className="grid grid-cols-[1fr_64px_80px_24px] items-center gap-2 px-3 py-1.5">
                <span className="truncate text-sm">{i.name}</span>
                <input className="h-9 rounded-lg border border-slate-200 px-2 text-center text-sm" inputMode="decimal" value={i.qty || ''} onChange={(e) => set(i.productId, 'qty', e.target.value)} aria-label={`Quantity of ${i.name}`} />
                <input className="h-9 rounded-lg border border-slate-200 px-2 text-right text-sm" inputMode="decimal" value={i.cost || ''} onChange={(e) => set(i.productId, 'cost', e.target.value)} aria-label={`Cost of ${i.name}`} />
                <button className="text-slate-400 hover:text-red-600" onClick={() => setItems((it) => it.filter((x) => x.productId !== i.productId))} aria-label={`Remove ${i.name}`}><X size={16} /></button>
              </div>
            ))}
            <div className="flex justify-between border-t border-slate-100 px-3 py-2 font-semibold"><span>Total</span><span className="tabular-nums">{money(purchaseTotal(items))}</span></div>
          </div>
        )}
        <input className="input" placeholder="Note (optional), e.g. deliver Saturday" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
        {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
        <button className="btn-primary w-full" onClick={save}>Save purchase order</button>
        <p className="text-center text-xs text-slate-500">Stock is added only when you mark the order as received.</p>
      </div>
    </Modal>
  )
}

function PurchaseDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const { user, business } = useSession()
  const data = useLiveQuery(async () => {
    const p = await db.purchases.get(id)
    return p ? { p, s: await db.suppliers.get(p.supplierId) } : null
  }, [id])
  const [receiving, setReceiving] = useState<PurchaseItem[] | null>(null)
  const [updateCost, setUpdateCost] = useState(true)
  const [payNow, setPayNow] = useState(false)
  const [payAmt, setPayAmt] = useState('')
  const [method, setMethod] = useState<SupplierPayment['method']>('cash')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  if (!data?.p || !data.s) return null
  const { p, s } = data
  const rows: PurchaseItem[] = receiving ?? p.items
  const recvTotal = purchaseTotal(rows)

  const receive = async () => {
    setErr('')
    try {
      await receivePurchase(id, { items: receiving ?? undefined, updateCost, payNow: payNow ? { amount: round2(Number(payAmt) || recvTotal), method } : undefined, userId: user.id })
      setReceiving(null); setMsg('Received. Stock has been updated.')
    } catch (e) { setErr((e as Error).message) }
  }
  const share = async () => {
    const r = await shareText(purchaseOrderText(p, s, business.name, business.phone))
    setMsg(r === 'copied' ? 'Order copied — paste it in Messenger or SMS to your supplier.' : '')
  }
  const setRow = (pid: number, k: 'qty' | 'cost', v: string) => setReceiving(rows.map((i) => (i.productId === pid ? { ...i, [k]: Number(v.replace(/[^\d.]/g, '')) || 0 } : i)))

  return (
    <Modal open onClose={onClose} title={`${poNo(id)} · ${s.name}`}>
      <div className="flex items-center gap-2 text-sm text-slate-500"><Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>{dateTime(p.date)}{p.receivedAt && ` · received ${dateTime(p.receivedAt)}`}</div>
      {p.note && <p className="mt-2 text-sm text-slate-600">{p.note}</p>}
      <div className="mt-3 rounded-xl border border-slate-200">
        <div className="grid grid-cols-[1fr_64px_80px] gap-2 border-b border-slate-100 px-3 py-2 text-xs font-semibold text-slate-500"><span>Item</span><span>{receiving ? 'Got' : 'Qty'}</span><span className="text-right">Cost each</span></div>
        {rows.map((i) => (
          <div key={i.productId} className="grid grid-cols-[1fr_64px_80px] items-center gap-2 px-3 py-1.5 text-sm">
            <span className="truncate">{i.name}</span>
            {receiving ? <>
              <input className="h-9 rounded-lg border border-slate-200 px-2 text-center" inputMode="decimal" value={i.qty || ''} onChange={(e) => setRow(i.productId, 'qty', e.target.value)} aria-label={`Received ${i.name}`} />
              <input className="h-9 rounded-lg border border-slate-200 px-2 text-right" inputMode="decimal" value={i.cost || ''} onChange={(e) => setRow(i.productId, 'cost', e.target.value)} aria-label={`Cost of ${i.name}`} />
            </> : <><span className="tabular-nums">{i.qty}</span><span className="text-right tabular-nums">{money(i.cost)}</span></>}
          </div>
        ))}
        <div className="flex justify-between border-t border-slate-100 px-3 py-2 font-semibold"><span>Total</span><span className="tabular-nums">{money(receiving ? recvTotal : p.total)}</span></div>
      </div>

      {p.status === 'ordered' && !receiving && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="btn-primary" onClick={() => setReceiving(p.items.map((i) => ({ ...i })))}><PackageCheck size={17} /> Receive</button>
          <button className="btn-ghost" onClick={share}><Send size={17} /> Send order</button>
          <button className="col-span-2 flex items-center justify-center gap-1.5 py-1 text-sm font-medium text-red-600" onClick={async () => { await cancelPurchase(id, user.id) }}><Ban size={15} /> Cancel this order</button>
        </div>
      )}
      {receiving && (
        <div className="mt-3 space-y-2 rounded-xl border border-brand-200 bg-brand-50/50 p-3">
          <p className="text-sm text-slate-600">Change quantities if the delivery was short, and costs if prices changed.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={updateCost} onChange={(e) => setUpdateCost(e.target.checked)} /> Update product costs to these prices</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={payNow} onChange={(e) => setPayNow(e.target.checked)} /> I paid on delivery</label>
          {payNow && <>
            <input className="input" inputMode="decimal" placeholder={`Amount paid (${money(recvTotal)})`} value={payAmt} onChange={(e) => setPayAmt(e.target.value.replace(/[^\d.]/g, ''))} aria-label="Amount paid" />
            <div className="grid grid-cols-4 gap-1.5">{PAY_METHODS.map((m) => <button key={m} onClick={() => setMethod(m)} className={`rounded-lg py-2 text-xs font-semibold ${method === m ? 'bg-brand-700 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}>{METHOD_LABEL[m].replace(' transfer', '')}</button>)}</div>
          </>}
          {!payNow && <p className="text-xs text-slate-500">Not paid yet: {money(recvTotal)} will be added to what you owe {s.name}.</p>}
          {err && <p className="text-sm text-red-600">{err}</p>}
          <div className="flex gap-2"><button className="btn-ghost flex-1" onClick={() => setReceiving(null)}>Back</button><button className="btn-primary flex-1" onClick={receive}>Confirm received</button></div>
        </div>
      )}
      {msg && <p className="mt-3 text-sm font-medium text-emerald-700" role="status">{msg}</p>}
    </Modal>
  )
}
