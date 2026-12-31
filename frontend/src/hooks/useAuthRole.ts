import { useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import { doc, onSnapshot } from 'firebase/firestore'
import {
  getFirebaseDb,
  getUserRole,
  isOwnerUser,
  subscribeToAuth,
  type UserRole,
} from '../lib/firebase'

export interface AuthRoleState {
  user: User | null
  role: UserRole
  isOwner: boolean
  canModerate: boolean
  loading: boolean
  error: string | null
}

function normalizeRole(raw: unknown): UserRole {
  if (typeof raw !== 'string') return 'user'
  const cleaned = raw.trim().toLowerCase()
  if (cleaned === 'owner' || cleaned === 'admin') {
    return cleaned
  }
  return 'user'
}

export function useAuthRole(): AuthRoleState {
  const [user, setUser] = useState<User | null>(null)
  const [role, setRole] = useState<UserRole>('user')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let unsubscribeRole: (() => void) | null = null

    const unsubscribeAuth = subscribeToAuth((currentUser) => {
      if (unsubscribeRole) {
        unsubscribeRole()
        unsubscribeRole = null
      }

      setUser(currentUser)
      setError(null)

      if (!currentUser) {
        setRole('user')
        setLoading(false)
        return
      }

      if (isOwnerUser(currentUser)) {
        setRole('owner')
        setLoading(false)
        return
      }

      const db = getFirebaseDb()
      if (!db) {
        setLoading(true)
        void getUserRole(currentUser)
          .then((resolved) => {
            setRole(resolved)
          })
          .catch((err: unknown) => {
            if (import.meta.env.DEV) {
              console.error('Failed to resolve user role:', err)
            }
            setError(err instanceof Error ? err.message : 'Failed to resolve user role.')
          })
          .finally(() => {
            setLoading(false)
          })
        return
      }

      setLoading(true)
      const roleDocRef = doc(db, 'roles', currentUser.uid)
      unsubscribeRole = onSnapshot(
        roleDocRef,
        (snap) => {
          const resolved = snap.exists() ? normalizeRole(snap.data()?.role) : 'user'
          if (resolved !== 'user') {
            setRole(resolved)
            setError(null)
            setLoading(false)
            return
          }
          // If roles/{uid} does not exist or is 'user', also check /api/me/role (e.g. MODERATOR_UIDS)
          void getUserRole(currentUser)
            .then((backendRole) => {
              setRole(backendRole)
              setError(null)
            })
            .catch(() => {
              setRole('user')
            })
            .finally(() => {
              setLoading(false)
            })
        },
        (err) => {
          if (import.meta.env.DEV) {
            console.error(`Failed to read roles/${currentUser.uid}:`, err)
          }
          setError(err.message)
          void getUserRole(currentUser)
            .then((fallbackRole) => {
              setRole(fallbackRole)
            })
            .finally(() => {
              setLoading(false)
            })
        },
      )
    })

    return () => {
      if (unsubscribeRole) {
        unsubscribeRole()
      }
      unsubscribeAuth()
    }
  }, [])

  const isOwner = role === 'owner'
  const canModerate = role === 'owner' || role === 'admin'

  return {
    user,
    role,
    isOwner,
    canModerate,
    loading,
    error,
  }
}
