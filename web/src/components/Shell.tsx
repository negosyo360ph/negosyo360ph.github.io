import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3, BookOpen, Boxes, CloudOff, HandCoins, LayoutDashboard, Lock, Menu, Receipt, RefreshCw, Settings, ShoppingCart, Truck, Users, X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSession } from '../lib/session'
import { usePwa } from '../lib/pwa'
import { Logo } from './ui'

import type { ModuleKey } from '../lib/businessTypes'

export const NAV: { to: string; label: string; short?: string; icon: typeof Lock; module?: ModuleKey }[] = [
  { to: '/', label: 'Dashboard', short: 'Home', icon: LayoutDashboard },
  { to: '/pos', label: 'POS / Sales', short: 'Sell', icon: ShoppingCart, module: 'pos' },
  { to: '/inventory', label: 'Inventory', short: 'Stock', icon: Boxes, module: 'inventory' },
  { to: '/expenses', label: 'Expenses', short: 'Expenses', icon: Receipt, module: 'expenses' },
  { to: '/utang', label: 'Customer Utang', short: 'Utang', icon: HandCoins, module: 'utang' },
  { to: '/suppliers', label: 'Suppliers', icon: Truck, module: 'suppliers' },
  { to: '/employees', label: 'Employees', icon: Users, module: 'employees' },
  { to: '/reports', label: 'Reports', icon: BarChart3, module: 'reports' },
  { to: '/settings', label: 'Settings & Backup', icon: Settings },
]
const BOTTOM_PREF = ['/', '/pos', '/inventory', '/utang', '/expenses', '/reports']

export default function Shell() {
  const { business, user, lock, modules } = useSession()
  const nav = NAV.filter((n) => (!n.module || modules[n.module]) && !(user.role === 'cashier' && n.module === 'suppliers'))
  const bottom = BOTTOM_PREF.filter((p) => nav.some((n) => n.to === p)).slice(0, 4)
  const pwa = usePwa()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  const navigate = useNavigate()
  useEffect(() => { setOpen(false); window.scrollTo(0, 0) }, [loc.pathname])

  // Android back button: close the menu, then go back to the dashboard, then exit the app.
  useEffect(() => {
    const w = window as unknown as { n360Back?: () => number }
    w.n360Back = () => {
      if (open) { setOpen(false); return 1 }
      if (loc.pathname !== '/') { navigate('/'); return 1 }
      return 0
    }
    return () => { delete w.n360Back }
  }, [open, loc.pathname, navigate])

  const link = (to: string, label: string, Icon: typeof Lock) => (
    <NavLink key={to} to={to} end={to === '/'}
      className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
      <Icon size={19} /> {label}
    </NavLink>
  )

  const sidebar = (
    <div className="flex h-full flex-col gap-1 p-4">
      <div className="mb-4 flex items-center gap-3 px-1">
        <Logo size={38} />
        <div className="min-w-0">
          <p className="truncate font-bold text-slate-900">{business.name}</p>
          <p className="text-xs text-slate-500">{user.name} · <span className="capitalize">{user.role}</span></p>
        </div>
      </div>
      <nav className="flex flex-col gap-1">{nav.map((n) => link(n.to, n.label, n.icon))}</nav>
      <a href="https://negosyo360.web.app/guide/" target="_blank" rel="noopener noreferrer" className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100"><BookOpen size={19} /> User guide</a>
      <button onClick={lock} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100"><Lock size={19} /> Lock app</button>
      <p className="px-3 text-[11px] text-slate-400">Negosyo360 · Free & offline</p>
    </div>
  )

  return (
    <div className="min-h-full lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white lg:block">{sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-slate-900/40" />
          <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <button className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => setOpen(false)} aria-label="Close menu"><X size={20} /></button>
            {sidebar}
          </aside>
        </div>
      )}

      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Open menu"><Menu size={22} /></button>
        <Logo size={30} />
        <p className="min-w-0 flex-1 truncate font-semibold text-slate-900">{business.name}</p>
        {!pwa.online && <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600"><CloudOff size={14} /> Offline</span>}
        <button onClick={lock} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Lock app"><Lock size={20} /></button>
      </header>

      {pwa.updateReady && (
        <div className="flex items-center justify-between gap-3 bg-brand-800 px-4 py-2.5 text-sm text-white">
          <span>A new version of Negosyo360 is ready.</span>
          <button onClick={pwa.applyUpdate} className="flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1 font-semibold hover:bg-white/25"><RefreshCw size={14} /> Update</button>
        </div>
      )}

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 lg:px-8 lg:pb-10 lg:pt-8">
        {!pwa.online && <p className="mb-4 hidden items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-600 lg:flex"><CloudOff size={16} /> You're offline. Everything still works and saves on this device.</p>}
        <Outlet />
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 grid border-t border-slate-200 bg-white lg:hidden" style={{ gridTemplateColumns: `repeat(${bottom.length + 1}, minmax(0, 1fr))` }}>
        {bottom.map((to) => nav.find((n) => n.to === to)!).map(({ to, short, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${isActive ? 'text-brand-700' : 'text-slate-500'}`}>
            <Icon size={22} /> {short}
          </NavLink>
        ))}
        <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-slate-500"><Menu size={22} /> More</button>
      </nav>
    </div>
  )
}
