import { createContext, useContext } from 'react'
import type { User } from '../db'

export interface Business {
  name: string
  ownerName: string
  type: string
  address?: string
  phone?: string
  createdAt: string
}

export interface SessionValue {
  user: User
  business: Business
  lock: () => void
}

export const SessionContext = createContext<SessionValue | null>(null)

export function useSession() {
  const v = useContext(SessionContext)
  if (!v) throw new Error('useSession must be used inside the unlocked app')
  return v
}

export const BUSINESS_TYPES = [
  'Sari-sari store',
  'Mini grocery',
  'Carinderia / food stall',
  'Online seller',
  'Hardware / construction supply',
  'Pharmacy / drugstore',
  'Salon / barbershop',
  'Retail shop',
  'Services / freelancer',
  'Other',
]
