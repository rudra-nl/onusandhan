import { useEffect, useState, type SubmitEvent } from 'react'
import type { User } from 'firebase/auth'
import { Link } from 'react-router-dom'
import './moderator.css'
import {
  getUserRole,
  listAdminRoles,
  setUserAdminRole,
  subscribeToAuth,
  type RoleRecord,
  type UserRole,
} from '../../lib/firebase'

function Moderator() {
  const [user, setUser] = useState<User | null>(null)
  const [userRole, setUserRole] = useState<UserRole>('user')
  const [authReady, setAuthReady] = useState(false)
  const [roles, setRoles] = useState<RoleRecord[]>([])
  const [targetUid, setTargetUid] = useState('')
  const [targetEmail, setTargetEmail] = useState('')
  const [targetRole, setTargetRole] = useState<'admin' | 'user' | 'owner'>('admin')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const owner = userRole === 'owner'

  const refreshRoles = async () => {
    try {
      const list = await listAdminRoles()
      setRoles(list)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load roles.')
    }
  }

  useEffect(() => {
    return subscribeToAuth((currentUser) => {
      setUser(currentUser)
      if (!currentUser) {
        setUserRole('user')
        setAuthReady(true)
        return
      }
      setAuthReady(false)
      void getUserRole(currentUser)
        .then((role) => {
          setUserRole(role)
          if (role === 'owner') {
            void refreshRoles()
          }
        })
        .finally(() => {
          setAuthReady(true)
        })
    })
  }, [])

  if (!authReady) {
    return (
      <div className='mod-window'>
        <p>Checking access...</p>
      </div>
    )
  }

  if (!user || !owner) {
    return (
      <div className='mod-window'>
        <div className='mod-header'>
          <h1>403 — Access Denied</h1>
          <p className='mod-subtitle'>
            Only the platform owner can access the Moderator console.
          </p>
        </div>
        <div>
          <Link to='/' className='mod-btn'>
            Return Home
          </Link>
        </div>
      </div>
    )
  }

  const handleAssignRole = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setMessage(null)

    try {
      await setUserAdminRole({
        uid: targetUid,
        email: targetEmail,
        role: targetRole,
      })
      setMessage(`Updated ${targetUid.trim()} to ${targetRole}.`)
      setTargetUid('')
      setTargetEmail('')
      await refreshRoles()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role.')
    } finally {
      setSaving(false)
    }
  }

  const handleQuickToggle = async (record: RoleRecord) => {
    const nextRole = record.role === 'admin' ? 'user' : 'admin'
    setSaving(true)
    setError(null)
    setMessage(null)
    try {
      await setUserAdminRole({
        uid: record.uid,
        email: record.email,
        role: nextRole,
      })
      setMessage(`Updated ${record.uid} to ${nextRole}.`)
      await refreshRoles()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className='mod-window'>
      <div className='mod-header'>
        <h1>Moderator Console</h1>
        <p className='mod-subtitle'>
          Grant or revoke admin moderation privileges for competitions.
        </p>
      </div>

      <form className='mod-form' onSubmit={handleAssignRole}>
        <input
          type='text'
          className='mod-input'
          placeholder='User Firebase UID'
          value={targetUid}
          onChange={(e) => setTargetUid(e.target.value)}
          required
        />
        <input
          type='email'
          className='mod-input'
          placeholder='Email (optional label)'
          value={targetEmail}
          onChange={(e) => setTargetEmail(e.target.value)}
        />
        <select
          className='mod-select'
          value={targetRole}
          onChange={(e) => setTargetRole(e.target.value as 'admin' | 'user' | 'owner')}
        >
          <option value='admin'>admin</option>
          <option value='user'>user</option>
          <option value='owner'>owner</option>
        </select>
        <button type='submit' className='mod-btn' disabled={saving}>
          {saving ? 'Saving...' : 'Save Role'}
        </button>
      </form>

      {error && <p className='mod-error' role='alert'>{error}</p>}
      {message && <p className='mod-status' role='status'>{message}</p>}

      <table className='mod-table'>
        <thead>
          <tr>
            <th>UID</th>
            <th>Email</th>
            <th>Role</th>
            <th>Updated</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {roles.length === 0 ? (
            <tr>
              <td colSpan={5}>No role assignments found yet.</td>
            </tr>
          ) : (
            roles.map((rec) => (
              <tr key={rec.uid}>
                <td>{rec.uid}</td>
                <td>{rec.email || '—'}</td>
                <td>{rec.role}</td>
                <td>{rec.updatedAtLabel}</td>
                <td>
                  <button
                    type='button'
                    className='mod-btn mod-btn-secondary'
                    disabled={saving}
                    onClick={() => void handleQuickToggle(rec)}
                  >
                    {rec.role === 'admin' ? 'Revoke Admin' : 'Grant Admin'}
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

export default Moderator
