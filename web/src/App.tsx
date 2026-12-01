import { useCallback, useEffect, useState } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type User } from './db'
import { clearSession, readSession, saveSession } from './lib/auth'
import { SessionContext, useSession, type Business } from './lib/session'
import { defaultModules, guessTypeId, type ModuleKey, type Modules } from './lib/businessTypes'
import Utang from './pages/Utang'
import Expenses from './pages/Expenses'
import Suppliers from './pages/Suppliers'
import Employees from './pages/Employees'
import Reports from './pages/Reports'
import Onboarding from './pages/Onboarding'
import Lock from './pages/Lock'
import Shell from './components/Shell'
import Dashboard from './pages/Dashboard'
import Settings from './pages/Settings'
import Pos from './pages/Pos'
import Inventory from './pages/Inventory'

/** Opens a module only if it's switched on for this business. */
function Mod({ k, children }: { k: ModuleKey; children: React.ReactElement }) {
  return useSession().modules[k] ? children : <Navigate to="/" replace />
}

const IDLE_LOCK_MS = 15 * 60 * 1000

export default function App() {
  const business = useLiveQuery(async () => ((await db.settings.get('business'))?.value as Business | undefined) ?? null)
  const userCount = useLiveQuery(() => db.users.count())
  const savedModules = useLiveQuery(async () => ((await db.settings.get('modules'))?.value as Modules | undefined) ?? null)
  const [user, setUser] = useState<User | null | undefined>(undefined)

  useEffect(() => {
    readSession().then(async (id) => {
      if (!id) return setUser(null)
      const u = await db.users.get(id)
      setUser(u && u.active ? u : null)
    })
  }, [])

  const lock = useCallback(() => {
    clearSession()
    setUser(null)
  }, [])

  // Auto-lock after 15 minutes without activity, so a shared phone stays protected.
  useEffect(() => {
    if (!user) return
    let t = window.setTimeout(lock, IDLE_LOCK_MS)
    const reset = () => {
      clearTimeout(t)
      t = window.setTimeout(lock, IDLE_LOCK_MS)
    }
    const evs = ['pointerdown', 'keydown', 'scroll']
    evs.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    return () => {
      clearTimeout(t)
      evs.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [user, lock])

  if (business === undefined || userCount === undefined || user === undefined || savedModules === undefined) {
    return <div className="grid h-full place-items-center text-slate-400">Loading…</div>
  }

  if (!business || userCount === 0) {
    return <Onboarding onDone={async (u) => { await saveSession(u.id!); setUser(u) }} />
  }

  if (!user) {
    return <Lock business={business} onUnlock={async (u) => { await saveSession(u.id!); setUser(u) }} />
  }

  return (
    <SessionContext.Provider value={{ user, business: { ...business, typeId: business.typeId ?? guessTypeId(business.type) }, modules: savedModules ?? defaultModules(business.typeId ?? guessTypeId(business.type)), lock }}>
      <HashRouter>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Dashboard />} />
            <Route path="pos" element={<Mod k="pos"><Pos /></Mod>} />
            <Route path="inventory" element={<Mod k="inventory"><Inventory /></Mod>} />
            <Route path="expenses" element={<Mod k="expenses"><Expenses /></Mod>} />
            <Route path="utang" element={<Mod k="utang"><Utang /></Mod>} />
            <Route path="suppliers" element={<Mod k="suppliers"><Suppliers /></Mod>} />
            <Route path="employees" element={<Mod k="employees"><Employees /></Mod>} />
            <Route path="reports" element={<Mod k="reports"><Reports /></Mod>} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </SessionContext.Provider>
  )
}
