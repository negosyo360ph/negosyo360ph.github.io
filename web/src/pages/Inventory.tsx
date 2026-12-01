import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, History, Package, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { db, type Product } from '../db'
import { useSession } from '../lib/session'
import { can } from '../lib/auth'
import { barcodeInUse, createProduct, findCategory, moveStock, MOVE_LABEL, updateProduct } from '../lib/inventory'
import { dateTime, money, moneyShort } from '../lib/format'
import { Badge, Card, Empty, Modal } from '../components/ui'
import { ScanButton } from '../components/Scanner'
import { getType } from '../lib/businessTypes'

type Filter = 'all' | 'low' | 'out' | 'inactive'
const UNITS = ['pc', 'pack', 'sachet', 'bottle', 'can', 'box', 'kilo', 'liter', 'set', 'cup', 'bar']

export const canEditStock = (role: string) => role !== 'cashier'

export function stockBadge(p: Product) {
  if (p.trackStock === false) return <Badge tone="blue">Service</Badge>
  if (p.stock <= 0) return <Badge tone="red">Out of stock</Badge>
  if (p.stock <= p.lowStock) return <Badge tone="amber">{p.stock} {p.unit} · low</Badge>
  return <Badge tone="green">{p.stock} {p.unit}</Badge>
}

export default function Inventory() {
  const { user } = useSession()
  const editable = canEditStock(user.role)
  const showCost = can.seeProfit(user.role)
  const products = useLiveQuery(() => db.products.orderBy('name').toArray(), [])
  const categories = useLiveQuery(() => db.categories.orderBy('name').toArray(), [])
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [cat, setCat] = useState<number | 'all'>('all')
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [viewing, setViewing] = useState<number | null>(null)

  const catName = useMemo(() => new Map(categories?.map((c) => [c.id!, c.name])), [categories])

  const list = useMemo(() => {
    if (!products) return []
    const s = q.trim().toLowerCase()
    return products.filter((p) => {
      if (filter === 'inactive' ? p.active : !p.active) return false
      if (filter === 'low' && !(p.trackStock !== false && p.stock > 0 && p.stock <= p.lowStock)) return false
      if (filter === 'out' && (p.trackStock === false || p.stock > 0)) return false
      if (cat !== 'all' && p.categoryId !== cat) return false
      return !s || p.name.toLowerCase().includes(s) || p.barcode === s
    })
  }, [products, q, filter, cat])

  if (!products || !categories) return <p className="text-slate-400">Loading…</p>

  const active = products.filter((p) => p.active)
  const goods = active.filter((p) => p.trackStock !== false)
  const costValue = goods.reduce((a, p) => a + Math.max(0, p.stock) * p.cost, 0)
  const retailValue = goods.reduce((a, p) => a + Math.max(0, p.stock) * p.price, 0)
  const low = active.filter((p) => p.trackStock !== false && p.stock <= p.lowStock).length
  const viewed = products.find((p) => p.id === viewing)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Inventory</h1>
        {editable && <button className="btn-primary" onClick={() => setEditing('new')}><Plus size={18} /> Add product</button>}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Products</p><p className="mt-1 text-xl font-bold">{active.length}</p></Card>
        {showCost && <Card className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Stock value (cost)</p><p className="mt-1 text-xl font-bold">{moneyShort(costValue)}</p></Card>}
        <Card className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Stock value (selling)</p><p className="mt-1 text-xl font-bold">{moneyShort(retailValue)}</p></Card>
        <Card className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Low or out</p><p className={`mt-1 text-xl font-bold ${low ? 'text-red-600' : ''}`}>{low}</p></Card>
      </div>

      <Card className="p-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input pl-10" placeholder="Search name or barcode" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
          </div>
          <ScanButton onScan={setQ} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['all', 'low', 'out', 'inactive'] as Filter[]).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1.5 text-sm font-medium ${filter === f ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600'}`}>
              {{ all: 'All', low: 'Low stock', out: 'Out of stock', inactive: 'Hidden' }[f]}
            </button>
          ))}
          <select className="rounded-full border-0 bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-600" value={cat} onChange={(e) => setCat(e.target.value === 'all' ? 'all' : Number(e.target.value))} aria-label="Category">
            <option value="all">All categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </Card>

      <Card>
        {list.length === 0 ? (
          <Empty icon={<Package />} title={products.length ? 'No products match' : 'No products yet'}
            text={products.length ? 'Try another search or filter.' : 'Add the items you sell, with their price, cost and current stock.'}
            action={!products.length && editable && <button className="btn-primary mt-2" onClick={() => setEditing('new')}><Plus size={18} /> Add your first product</button>} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.map((p) => (
              <li key={p.id}>
                <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => setViewing(p.id!)}>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-sm font-bold text-brand-700">{p.name.slice(0, 2).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-slate-900">{p.name}</span>
                    <span className="text-xs text-slate-500">{catName.get(p.categoryId!) ?? 'No category'} · {money(p.price)}{showCost && ` · cost ${money(p.cost)}`}</span>
                  </span>
                  {stockBadge(p)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editing && <ProductForm product={editing === 'new' ? null : editing} categories={categories.map((c) => c.name)} catName={catName} onClose={() => setEditing(null)} />}
      {viewed && <ProductDetail product={viewed} category={catName.get(viewed.categoryId!)} editable={editable} showCost={showCost}
        onEdit={() => { setEditing(viewed); setViewing(null) }} onClose={() => setViewing(null)} />}
    </div>
  )
}

function ProductForm({ product, categories, catName, onClose }: { product: Product | null; categories: string[]; catName: Map<number, string>; onClose: () => void }) {
  const { user, business } = useSession()
  const defaultService = getType(business.typeId).sells === 'services'
  const [f, setF] = useState({
    name: product?.name ?? '',
    category: product?.categoryId ? catName.get(product.categoryId) ?? '' : '',
    barcode: product?.barcode ?? '',
    unit: product?.unit ?? 'pc',
    price: product ? String(product.price) : '',
    cost: product ? String(product.cost) : '',
    stock: '',
    lowStock: product ? String(product.lowStock) : '5',
    active: product?.active ?? true,
    service: product ? product.trackStock === false : defaultService,
  })
  const [err, setErr] = useState('')
  const set = (k: keyof typeof f, v: string | boolean) => setF({ ...f, [k]: v })
  const price = Number(f.price), cost = Number(f.cost)
  const margin = price > 0 && cost >= 0 && f.cost !== '' ? Math.round(((price - cost) / price) * 100) : null

  const save = async () => {
    setErr('')
    if (f.name.trim().length < 2) return setErr('Enter the product name.')
    if (!(price > 0)) return setErr('Enter a selling price.')
    if (f.cost === '' || cost < 0) return setErr(f.service ? 'Enter the cost (materials per service, or 0).' : 'Enter the cost (how much you bought it for).')
    const barcode = f.barcode.trim() || undefined
    const dup = await barcodeInUse(barcode, product?.id)
    if (dup) return setErr(`That barcode is already used by ${dup.name}.`)
    const data = { name: f.name.trim(), categoryId: await findCategory(f.category), barcode, unit: f.unit, price, cost, lowStock: f.service ? 0 : Math.max(0, Number(f.lowStock) || 0), active: f.active, trackStock: !f.service }
    if (product) await updateProduct(product.id!, data, user.id)
    else await createProduct({ ...data, stock: Math.max(0, Number(f.stock) || 0) }, user.id)
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={product ? 'Edit product' : 'Add product'}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          <button type="button" className={`rounded-lg py-2 text-sm font-semibold ${!f.service ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'}`} onClick={() => set('service', false)}>Product (has stock)</button>
          <button type="button" className={`rounded-lg py-2 text-sm font-semibold ${f.service ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'}`} onClick={() => set('service', true)}>Service (no stock)</button>
        </div>
        <div><label className="label" htmlFor="p-n">{f.service ? 'Service name' : 'Product name'}</label><input id="p-n" className="input" placeholder={f.service ? 'e.g. Haircut, Wash & fold per kilo' : 'e.g. Lucky Me Pancit Canton'} value={f.name} onChange={(e) => set('name', e.target.value)} autoFocus={!product} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="p-c">Category</label><input id="p-c" className="input" list="cats" placeholder="e.g. Snacks" value={f.category} onChange={(e) => set('category', e.target.value)} />
            <datalist id="cats">{categories.map((c) => <option key={c} value={c} />)}</datalist></div>
          <div><label className="label" htmlFor="p-u">Unit</label><select id="p-u" className="input" value={f.unit} onChange={(e) => set('unit', e.target.value)}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="p-pr">Selling price ₱</label><input id="p-pr" className="input" inputMode="decimal" value={f.price} onChange={(e) => set('price', e.target.value.replace(/[^\d.]/g, ''))} /></div>
          <div><label className="label" htmlFor="p-co">{f.service ? 'Cost ₱ (materials)' : 'Cost ₱'}</label><input id="p-co" className="input" inputMode="decimal" value={f.cost} onChange={(e) => set('cost', e.target.value.replace(/[^\d.]/g, ''))} /></div>
        </div>
        {margin != null && <p className={`text-sm ${margin < 0 ? 'text-red-600' : 'text-slate-500'}`}>Profit per {f.unit}: {money(price - cost)} ({margin}% margin){margin < 0 && ' — you are selling below cost'}</p>}
        <div className="grid grid-cols-2 gap-3">
          {!product && !f.service && <div><label className="label" htmlFor="p-s">Current stock</label><input id="p-s" className="input" inputMode="decimal" placeholder="0" value={f.stock} onChange={(e) => set('stock', e.target.value.replace(/[^\d.]/g, ''))} /></div>}
          {!f.service && <div><label className="label" htmlFor="p-l">Alert when stock is at</label><input id="p-l" className="input" inputMode="numeric" value={f.lowStock} onChange={(e) => set('lowStock', e.target.value.replace(/[^\d.]/g, ''))} /></div>}
        </div>
        <div><label className="label" htmlFor="p-b">Barcode <span className="font-normal text-slate-400">(optional)</span></label>
          <div className="flex gap-2"><input id="p-b" className="input" inputMode="numeric" value={f.barcode} onChange={(e) => set('barcode', e.target.value)} /><ScanButton onScan={(c) => set('barcode', c)} /></div></div>
        {product && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={!f.active} onChange={(e) => set('active', !e.target.checked)} /> Hide this product (no longer sold)</label>
        )}
        {product && !f.service && <p className="text-xs text-slate-500">To change the stock count, use Stock-in, Stock-out or Adjust count on the product, so the history stays correct.</p>}
        {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
        <button className="btn-primary w-full" onClick={save}>{product ? 'Save changes' : 'Add product'}</button>
      </div>
    </Modal>
  )
}

type MoveMode = 'in' | 'out' | 'adjust' | 'damaged'

function ProductDetail({ product: p, category, editable, showCost, onEdit, onClose }: { product: Product; category?: string; editable: boolean; showCost: boolean; onEdit: () => void; onClose: () => void }) {
  const { user } = useSession()
  const moves = useLiveQuery(() => db.stockMoves.where('productId').equals(p.id!).reverse().sortBy('date'), [p.id])
  const [mode, setMode] = useState<MoveMode | null>(null)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')

  const apply = async () => {
    const n = Number(amount)
    if (amount === '' || n < 0 || (mode !== 'adjust' && n === 0)) return setErr('Enter a quantity.')
    if ((mode === 'out' || mode === 'damaged') && n > p.stock) return setErr(`Only ${p.stock} ${p.unit} in stock.`)
    await moveStock(p.id!, mode!, n, note, user.id)
    setMode(null); setAmount(''); setNote(''); setErr('')
  }

  const actions: { m: MoveMode; label: string; icon: typeof Plus }[] = [
    { m: 'in', label: 'Stock-in', icon: ArrowDownToLine },
    { m: 'out', label: 'Stock-out', icon: ArrowUpFromLine },
    { m: 'adjust', label: 'Adjust count', icon: ClipboardCheck },
    { m: 'damaged', label: 'Damaged', icon: Trash2 },
  ]

  return (
    <Modal open onClose={onClose} title={p.name}>
      <div className="flex flex-wrap items-center gap-2">{stockBadge(p)}{!p.active && <Badge>Hidden</Badge>}<span className="text-sm text-slate-500">{category ?? 'No category'}{p.barcode && ` · ${p.barcode}`}</span></div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-slate-50 p-2"><dt className="text-xs text-slate-500">Price</dt><dd className="font-semibold">{money(p.price)}</dd></div>
        {showCost && <div className="rounded-xl bg-slate-50 p-2"><dt className="text-xs text-slate-500">Cost</dt><dd className="font-semibold">{money(p.cost)}</dd></div>}
        {p.trackStock !== false && <div className="rounded-xl bg-slate-50 p-2"><dt className="text-xs text-slate-500">Alert at</dt><dd className="font-semibold">{p.lowStock} {p.unit}</dd></div>}
      </dl>

      {editable && (
        <>
          {p.trackStock !== false && <div className="mt-4 grid grid-cols-2 gap-2">
            {actions.map(({ m, label, icon: Icon }) => (
              <button key={m} className={m === mode ? 'btn-primary' : 'btn-ghost'} onClick={() => { setMode(m); setErr(''); setAmount(m === 'adjust' ? String(p.stock) : '') }}><Icon size={17} /> {label}</button>
            ))}
          </div>}
          {mode && (
            <div className="mt-3 space-y-2 rounded-xl border border-brand-200 bg-brand-50/50 p-3">
              <label className="label" htmlFor="mv-q">{mode === 'adjust' ? `Actual count on the shelf (${p.unit})` : `Quantity (${p.unit})`}</label>
              <input id="mv-q" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} autoFocus />
              {mode === 'adjust' && amount !== '' && Number(amount) !== p.stock && <p className="text-sm text-slate-600">{Number(amount) > p.stock ? '+' : ''}{Number(amount) - p.stock} {p.unit} difference</p>}
              <input className="input" placeholder={mode === 'damaged' ? 'Reason, e.g. expired' : 'Note (optional)'} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
              {err && <p className="text-sm text-red-600">{err}</p>}
              <button className="btn-primary w-full" onClick={apply}>Save</button>
            </div>
          )}
          <button className="btn-soft mt-3 w-full" onClick={onEdit}><Pencil size={16} /> Edit product details</button>
        </>
      )}

      {p.trackStock !== false && <h4 className="mt-5 flex items-center gap-2 text-sm font-semibold text-slate-700"><History size={16} /> Stock history</h4>}
      {p.trackStock === false ? null : !moves?.length ? <p className="mt-2 text-sm text-slate-500">No movements yet.</p> : (
        <ul className="mt-2 max-h-64 divide-y divide-slate-100 overflow-y-auto">
          {moves.slice(0, 100).map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="min-w-0 flex-1"><span className="block font-medium">{MOVE_LABEL[m.type]}</span><span className="text-xs text-slate-500">{dateTime(m.date)}{m.note && ` · ${m.note}`}</span></span>
              <span className={`font-semibold tabular-nums ${m.qty > 0 ? 'text-emerald-600' : 'text-red-600'}`}>{m.qty > 0 ? '+' : ''}{m.qty}</span>
            </li>
          ))}
        </ul>
      )}
      {p.trackStock !== false && p.stock <= p.lowStock && editable && <p className="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 p-2.5 text-sm text-amber-800"><AlertTriangle size={16} /> Running low. Use Stock-in when your delivery arrives.</p>}
    </Modal>
  )
}
