import { useEffect, useState, type SubmitEvent } from 'react'
import { Link } from 'react-router-dom'
import './moderator.css'
import { LoadingSpinner } from '../../components/LoadingSpinner'
import { useAuthRole } from '../../hooks/useAuthRole'
import {
  listAdminRoles,
  removeUserRole,
  setUserAdminRole,
  type RoleRecord,
} from '../../lib/firebase'

function Moderator() {
  const { user, isOwner: owner, loading, error: roleError } = useAuthRole()
  const [roles, setRoles] = useState<RoleRecord[]>([])
  const [rolesLoading, setRolesLoading] = useState(true)
  const [targetUid, setTargetUid] = useState('')
  const [targetEmail, setTargetEmail] = useState('')
  const [targetRole, setTargetRole] = useState<'admin' | 'user' | 'owner'>('admin')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const refreshRoles = async () => {
    try {
      const list = await listAdminRoles()
      setRoles(list)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load roles.')
    }
  }

  useEffect(() => {
    if (!owner) return
    let active = true
    listAdminRoles()
      .then((list) => {
        if (active) setRoles(list)
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load roles.')
        }
      })
      .finally(() => {
        if (active) setRolesLoading(false)
      })
    return () => {
      active = false
    }
  }, [owner])

  if (loading) {
    return (
      <div className='mod-window'>
        <LoadingSpinner size='lg' label='Checking access...' />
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
          {roleError && <p className='mod-error'>{roleError}</p>}
        </div>
        <div>
          <Link to='/' className='mod-btn'>
            Return Home
          </Link>
        </div>
      </div>
    )
  }

  const visibleRoles = roles.filter(
    (rec) => rec.uid !== user.uid && rec.role !== 'owner',
  )

  const handleAssignRole = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (targetUid.trim() === user.uid) {
      setError('You cannot modify your own owner role.')
      return
    }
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

  const handleRemoveRole = async (record: RoleRecord) => {
    setSaving(true)
    setError(null)
    setMessage(null)
    try {
      await removeUserRole(record.uid)
      setMessage(`Removed ${record.uid} from roles.`)
      await refreshRoles()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove role.')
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
          {rolesLoading ? (
            <tr>
              <td colSpan={5}>
                <LoadingSpinner size='sm' label='Loading roles...' />
              </td>
            </tr>
          ) : visibleRoles.length === 0 ? (
            <tr>
              <td colSpan={5}>No admin/user role assignments found yet.</td>
            </tr>
          ) : (
            visibleRoles.map((rec) => (
              <tr key={rec.uid}>
                <td>{rec.uid}</td>
                <td>{rec.email || '—'}</td>
                <td>{rec.role}</td>
                <td>{rec.updatedAtLabel}</td>
                <td style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type='button'
                    className='mod-btn mod-btn-secondary'
                    disabled={saving}
                    onClick={() => void handleQuickToggle(rec)}
                  >
                    {rec.role === 'admin' ? 'Revoke Admin' : 'Grant Admin'}
                  </button>
                  <button
                    type='button'
                    className='mod-btn mod-btn-secondary'
                    disabled={saving}
                    onClick={() => void handleRemoveRole(rec)}
                  >
                    Remove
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
