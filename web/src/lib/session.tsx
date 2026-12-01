import { createContext, useContext } from 'react'
import type { User } from '../db'
import type { Modules } from './businessTypes'

export interface Business {
  name: string
  ownerName: string
  type: string // display label, e.g. "Sari-sari Store" or the owner's own words for "Other"
  typeId?: string // id from BUSINESS_TYPES
  address?: string
  phone?: string
  createdAt: string
}

export interface SessionValue {
  user: User
  business: Business
  modules: Modules
  lock: () => void
}

export const SessionContext = createContext<SessionValue | null>(null)

export function useSession() {
  const v = useContext(SessionContext)
  if (!v) throw new Error('useSession must be used inside the unlocked app')
  return v
}

