import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, Boxes, CalendarDays, Download, HandCoins, PackageOpen, PiggyBank, Receipt, ShoppingCart, Smartphone, Trophy, TrendingUp, Wallet,
} from 'lucide-react'
import { computeDashboard } from '../lib/stats'
import { db, getSetting } from '../db'
import { greeting, longDate, money, moneyShort } from '../lib/format'
import { useSession } from '../lib/session'
import { can } from '../lib/auth'
import { usePwa } from '../lib/pwa'
import { exportBackup } from '../lib/backup'
import { Badge, Card, Empty, SectionTitle, Stat } from '../components/ui'
import { SupportNudge } from '../components/Support'

const METHOD_LABEL: Record<string, string> = { cash: 'Cash', gcash: 'GCash', maya: 'Maya', bank: 'Bank transfer', utang: 'Utang' }
const METHOD_COLOR: Record<string, string> = { cash: 'bg-brand-600', gcash: 'bg-sky-500', maya: 'bg-emerald-500', bank: 'bg-indigo-500', utang: 'bg-amber-500' }

export default function Dashboard() {
  const { user, modules } = useSession()
  const stats = useLiveQuery(computeDashboard)
  const productCount = useLiveQuery(() => db.products.count())
  const lastBackup = useLiveQuery(() => getSetting<string | null>('lastBackupAt', null))
  const pwa = usePwa()
  const showProfit = can.seeProfit(user.role)

  if (!stats || productCount === undefined) return <p className="text-slate-400">Loading your numbers…</p>

  const diff = stats.todaySales - stats.yesterdaySales
  const backupDays = lastBackup ? Math.floor((Date.now() - new Date(lastBackup).getTime()) / 86400000) : null
  const needsBackup = productCount > 0 && (backupDays === null || backupDays >= 7)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-sm text-slate-500"><CalendarDays size={15} /> {longDate(new Date())}</p>
          <h1 className="text-2xl font-bold text-slate-900">{greeting()}, {user.name}!</h1>
        </div>
        {modules.pos && <Link to="/pos" className="btn-primary"><ShoppingCart size={18} /> New sale</Link>}
      </div>

      {pwa.canInstall && !pwa.installed && (
        <Card className="flex flex-wrap items-center gap-3 border-brand-200 bg-brand-50 p-4">
          <Smartphone className="text-brand-700" />
          <p className="flex-1 text-sm text-brand-900"><b>Install Negosyo360</b> on this device so it opens like an app and works without internet.</p>
          <button className="btn-primary" onClick={pwa.install}>Install</button>
        </Card>
      )}

      {needsBackup && user.role === 'owner' && (
        <Card className="flex flex-wrap items-center gap-3 border-amber-200 bg-amber-50 p-4">
          <AlertTriangle className="text-amber-600" />
          <p className="flex-1 text-sm text-amber-900">
            {backupDays === null ? "You haven't backed up yet." : `Your last backup was ${backupDays} days ago.`} Your data lives only on this device — save a backup file in case your phone is lost or reset.
          </p>
          <button className="btn bg-amber-600 text-white hover:bg-amber-700" onClick={exportBackup}><Download size={16} /> Back up now</button>
        </Card>
      )}

      {user.role === 'owner' && <SupportNudge />}

      {productCount === 0 && <QuickStart />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Sales today" value={money(stats.todaySales)} icon={<ShoppingCart size={17} />}
          sub={<span className={`inline-flex items-center gap-0.5 font-medium ${diff >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {diff >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{moneyShort(Math.abs(diff))} vs yesterday · {stats.todayCount} txn
          </span>} />
        <Stat label="Sales this month" value={moneyShort(stats.monthSales)} icon={<TrendingUp size={17} />} tone="blue" sub={`${stats.monthCount} transaction${stats.monthCount === 1 ? '' : 's'}`} />
        {showProfit ? (
          <Stat label="Est. profit this month" value={moneyShort(stats.monthNetProfit)} icon={<PiggyBank size={17} />} tone={stats.monthNetProfit >= 0 ? 'green' : 'red'}
            sub={`Gross ${moneyShort(stats.monthGrossProfit)} − expenses`} />
        ) : (
          <Stat label="Digital payments today" value={money(stats.digitalToday)} icon={<Smartphone size={17} />} tone="green" sub="GCash, Maya, bank" />
        )}
        <Stat label="Expenses this month" value={moneyShort(stats.monthExpenses)} icon={<Receipt size={17} />} tone="red" sub={`${money(stats.todayExpenses)} today`} />
        <Stat label="Cash on hand" value={money(stats.cashOnHand)} icon={<Wallet size={17} />} tone="brand" sub="Expected in the drawer" />
        {modules.utang && <Stat label="Customer utang" value={money(stats.utangOutstanding)} icon={<HandCoins size={17} />} tone="amber"
          sub={<>{stats.utangCustomers} customer{stats.utangCustomers === 1 ? '' : 's'}{stats.utangOverdue > 0 && <> · <span className="font-semibold text-red-600">{stats.utangOverdue} overdue</span></>}</>} />}
        {showProfit && <Stat label="Gross profit today" value={money(stats.todayGrossProfit)} icon={<PiggyBank size={17} />} tone="green" sub="Sales minus product cost" />}
        <Stat label="Low-stock items" value={String(stats.lowStock.length)} icon={<Boxes size={17} />} tone={stats.lowStock.length ? 'red' : 'slate'} sub={showProfit ? `Stock value ${moneyShort(stats.inventoryValue)}` : 'Need restocking'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <SectionTitle title="Sales trend · last 14 days" icon={<TrendingUp size={18} className="text-brand-700" />} />
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={stats.trend} margin={{ top: 5, right: 5, left: -10, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} tickFormatter={(v) => (v >= 1000 ? `${v / 1000}k` : v)} />
                <Tooltip formatter={(v, n) => [money(Number(v)), n === 'sales' ? 'Sales' : 'Gross profit']} contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0' }} />
                <Bar dataKey="sales" fill="#5eead4" radius={[6, 6, 0, 0]} maxBarSize={28} />
                {showProfit && <Line dataKey="profit" stroke="#0f766e" strokeWidth={2.5} dot={false} />}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand-300" /> Sales</span>
            {showProfit && <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-brand-700" /> Gross profit</span>}
          </div>
        </Card>

        <Card className="p-4">
          <SectionTitle title="How customers paid" icon={<Wallet size={18} className="text-brand-700" />} />
          {stats.paymentMix.length === 0 ? <Empty icon={<Wallet />} title="No sales this month yet" /> : (
            <ul className="space-y-3">
              {stats.paymentMix.map((m) => {
                const pct = Math.round((m.amount / stats.monthSales) * 100)
                return (
                  <li key={m.method}>
                    <div className="mb-1 flex justify-between text-sm"><span className="font-medium">{METHOD_LABEL[m.method]}</span><span className="tabular-nums text-slate-600">{moneyShort(m.amount)} · {pct}%</span></div>
                    <div className="h-2 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${METHOD_COLOR[m.method]}`} style={{ width: `${pct}%` }} /></div>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <SectionTitle title="Best sellers this month" icon={<Trophy size={18} className="text-amber-500" />} />
          {stats.bestSellers.length === 0 ? <Empty icon={<Trophy />} title="No sales yet" text="Your top products will show here." /> : (
            <ol className="divide-y divide-slate-100">
              {stats.bestSellers.map((b, i) => (
                <li key={b.name} className="flex items-center gap-3 py-2.5">
                  <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-bold ${i === 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{b.name}</span>
                  <span className="text-right text-sm tabular-nums"><b>{b.qty}</b> sold<br /><span className="text-xs text-slate-500">{moneyShort(b.revenue)}</span></span>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card className="p-4">
          <SectionTitle title="Low-stock alerts" icon={<AlertTriangle size={18} className="text-red-500" />}
            action={stats.lowStock.length > 0 && <Link to="/inventory" className="text-sm font-semibold text-brand-700">Restock →</Link>} />
          {stats.lowStock.length === 0 ? <Empty icon={<PackageOpen />} title="All stocked up" text="Items at or below their low-stock level will appear here." /> : (
            <ul className="divide-y divide-slate-100">
              {stats.lowStock.slice(0, 6).map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                  <Badge tone={p.stock <= 0 ? 'red' : 'amber'}>{p.stock <= 0 ? 'Out of stock' : `${p.stock} ${p.unit} left`}</Badge>
                </li>
              ))}
              {stats.lowStock.length > 6 && <li className="pt-2 text-sm text-slate-500">+{stats.lowStock.length - 6} more</li>}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

function QuickStart() {
  const steps = [
    { to: '/inventory', title: 'Add your products', text: 'Name, price, cost and stock count.' },
    { to: '/pos', title: 'Record your first sale', text: 'Cash, GCash, Maya, bank or utang.' },
    { to: '/settings', title: 'Save a backup', text: 'Keep a copy of your data somewhere safe.' },
  ]
  return (
    <Card className="p-5">
      <h2 className="font-semibold text-slate-900">Let's set up your store</h2>
      <ol className="mt-3 grid gap-3 sm:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.to}>
            <Link to={s.to} className="flex h-full gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-brand-300 hover:bg-brand-50">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-700 text-sm font-bold text-white">{i + 1}</span>
              <span><span className="block text-sm font-semibold">{s.title}</span><span className="text-xs text-slate-500">{s.text}</span></span>
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  )
}
