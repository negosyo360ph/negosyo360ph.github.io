import { useCallback, useEffect, useState } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type User } from './db'
import { clearSession, readSession, saveSession } from './lib/auth'
import { SessionContext, type Business } from './lib/session'
import Onboarding from './pages/Onboarding'
import Lock from './pages/Lock'
import Shell from './components/Shell'
import Dashboard from './pages/Dashboard'
import Settings from './pages/Settings'
import ComingSoon from './pages/ComingSoon'
import Pos from './pages/Pos'
import Inventory from './pages/Inventory'

const IDLE_LOCK_MS = 15 * 60 * 1000

export default function App() {
  const business = useLiveQuery(async () => ((await db.settings.get('business'))?.value as Business | undefined) ?? null)
  const userCount = useLiveQuery(() => db.users.count())
  const [user, setUser] = useState<User | null | undefined>(undefined)

  useEffect(() => {
    const id = readSession()
    if (!id) return setUser(null)
    db.users.get(id).then((u) => setUser(u && u.active ? u : null))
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

  if (business === undefined || userCount === undefined || user === undefined) {
    return <div className="grid h-full place-items-center text-slate-400">Loading…</div>
  }

  if (!business || userCount === 0) {
    return <Onboarding onDone={(u) => { saveSession(u.id!); setUser(u) }} />
  }

  if (!user) {
    return <Lock business={business} onUnlock={(u) => { saveSession(u.id!); setUser(u) }} />
  }

  return (
    <SessionContext.Provider value={{ user, business, lock }}>
      <HashRouter>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Dashboard />} />
            <Route path="pos" element={<Pos />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="expenses" element={<ComingSoon module="expenses" />} />
            <Route path="utang" element={<ComingSoon module="utang" />} />
            <Route path="suppliers" element={<ComingSoon module="suppliers" />} />
            <Route path="employees" element={<ComingSoon module="employees" />} />
            <Route path="reports" element={<ComingSoon module="reports" />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </SessionContext.Provider>
  )
}
