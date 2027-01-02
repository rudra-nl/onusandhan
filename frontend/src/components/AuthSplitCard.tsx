import { useEffect, useState, type SubmitEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { User } from 'firebase/auth'
import './AuthSplitCard.css'
import {
  reloadCurrentUser,
  resendVerificationEmail,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
} from '../lib/firebase'

interface AuthSplitCardProps {
  unverifiedUser?: User | null
  onVerified?: () => void
}

const VERIFY_COOLDOWN_MS = 60 * 60 * 1000 // 60 minutes

function getCooldownStorageKey(identifier: string): string {
  return `onusandhan-verify-cooldown:${identifier.trim().toLowerCase()}`
}

function readCooldownRemainingSeconds(identifier: string | null | undefined): number {
  if (!identifier || typeof window === 'undefined') return 0
  try {
    const raw = localStorage.getItem(getCooldownStorageKey(identifier))
    if (!raw) return 0
    const expiresAt = Number(raw)
    if (!Number.isFinite(expiresAt)) return 0
    return Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000))
  } catch {
    return 0
  }
}

function saveCooldownExpiry(identifier: string | null | undefined): number {
  const expiresAt = Date.now() + VERIFY_COOLDOWN_MS
  if (identifier && typeof window !== 'undefined') {
    try {
      localStorage.setItem(getCooldownStorageKey(identifier), String(expiresAt))
    } catch {
      // ignore storage errors
    }
  }
  return Math.ceil(VERIFY_COOLDOWN_MS / 1000)
}

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function GoogleLogo() {
  return (
    <svg width='18' height='18' viewBox='0 0 24 24' aria-hidden='true'>
      <path
        fill='#4285F4'
        d='M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.56-5.15 3.56-8.66Z'
      />
      <path
        fill='#34A853'
        d='M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3.01c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.11A12 12 0 0 0 12 24Z'
      />
      <path
        fill='#FBBC05'
        d='M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.11Z'
      />
      <path
        fill='#EA4335'
        d='M12 4.77c1.76 0 3.34.61 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.11C6.23 6.88 8.88 4.77 12 4.77Z'
      />
    </svg>
  )
}

export function AuthSplitCard({ unverifiedUser, onVerified }: AuthSplitCardProps) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [isLoginMode, setIsLoginMode] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const cooldownKey = unverifiedUser?.uid || unverifiedUser?.email || email
  const [cooldown, setCooldown] = useState(() => readCooldownRemainingSeconds(cooldownKey))

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      const remaining = readCooldownRemainingSeconds(cooldownKey)
      setCooldown((prev) => (remaining > 0 ? remaining : Math.max(0, prev - 1)))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown, cooldownKey])

  const handleGoogleAuth = () => {
    if (submitting) return
    setSubmitting(true)
    setError(null)
    setInfo(null)
    void signInWithGoogle()
      .then((signedInUser) => {
        if (signedInUser) {
          onVerified?.()
          if (pathname === '/auth' || pathname === '/login') {
            navigate('/account', { replace: true })
          }
        }
      })
      .catch((err: unknown) => {
        const code =
          err && typeof err === 'object' && 'code' in err ? String(err.code) : ''
        const message = err instanceof Error ? err.message : String(err)
        console.error('Google Sign-In error:', { code, message })

        if (
          code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment'
        ) {
          setError(
            'Popup was blocked. Please allow popups or open this link directly in Chrome/Safari.',
          )
          return
        }
        if (code === 'auth/unauthorized-domain') {
          setError(
            `Unauthorized domain (${window.location.hostname}). Add this domain in Firebase Console -> Authentication -> Settings -> Authorized domains.`,
          )
          return
        }
        if (
          code === 'auth/popup-closed-by-user' ||
          code === 'auth/cancelled-popup-request'
        ) {
          return
        }
        setError(message || 'Google Sign-In failed.')
      })
      .finally(() => {
        setSubmitting(false)
      })
  }

  const handleSignUpSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError(null)
    setInfo(null)
    try {
      const createdUser = await signUpWithEmail({ name, email, password })
      const secs = saveCooldownExpiry(createdUser.uid || createdUser.email || email)
      setCooldown(secs)
      setInfo('Verification link sent! Please check your inbox.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign Up failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleLoginSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError(null)
    setInfo(null)
    try {
      await signInWithEmail({ email, password })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleResendVerification = async () => {
    if (cooldown > 0 || submitting) return
    setSubmitting(true)
    setError(null)
    setInfo(null)
    try {
      await resendVerificationEmail()
      const secs = saveCooldownExpiry(unverifiedUser?.uid || unverifiedUser?.email)
      setCooldown(secs)
      setInfo('Verification email sent again. Check your inbox or spam folder.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend verification email.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRefreshVerification = async () => {
    if (submitting) return
    setSubmitting(true)
    setError(null)
    setInfo(null)
    try {
      const refreshed = await reloadCurrentUser()
      if (refreshed?.emailVerified) {
        onVerified?.()
      } else {
        setError('Email is not verified yet. Please click the link sent to your inbox.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh status.')
    } finally {
      setSubmitting(false)
    }
  }

  if (unverifiedUser) {
    return (
      <div className='auth-page-wrap'>
        <div className='auth-verify-card'>
          <h2 className='auth-heading'>Verify your email</h2>
          <p className='auth-gate-subtitle'>
            We sent a verification link to <strong>{unverifiedUser.email}</strong>. Click the
            link in your inbox to continue.
          </p>
          <p className='auth-spam-note'>
            Don&apos;t forget to check your Spam or Junk folder!
          </p>
          {error && <p className='auth-error' role='alert'>{error}</p>}
          {info && <p className='auth-info' role='status'>{info}</p>}
          <div className='auth-verify-actions'>
            <button
              type='button'
              className='auth-submit-btn'
              disabled={submitting}
              onClick={() => void handleRefreshVerification()}
            >
              {submitting ? 'Checking...' : "I've Verified, Refresh"}
            </button>
            <button
              type='button'
              className='auth-secondary-btn'
              disabled={submitting || cooldown > 0}
              onClick={() => void handleResendVerification()}
            >
              {cooldown > 0
                ? `Resend in ${formatCountdown(cooldown)}`
                : 'Resend Verification Email'}
            </button>
            <button
              type='button'
              className='auth-secondary-btn'
              disabled={submitting}
              onClick={() => void signOutUser()}
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className='auth-page-wrap'>
      <div className={isLoginMode ? 'auth-split-container is-login' : 'auth-split-container'}>
        <div className='auth-panel auth-panel-login'>
          <h2 className='auth-heading'>Sign In</h2>
          <button
            type='button'
            className='auth-google-btn'
            disabled={submitting}
            onClick={handleGoogleAuth}
          >
            <GoogleLogo />
            <span>Continue with Google</span>
          </button>
          <div className='auth-divider'>or use your email</div>
          <form className='auth-form' onSubmit={handleLoginSubmit}>
            <input
              type='email'
              className='auth-input'
              placeholder='Email'
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              type='password'
              className='auth-input'
              placeholder='Password'
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {error && isLoginMode && <p className='auth-error' role='alert'>{error}</p>}
            {info && isLoginMode && <p className='auth-info' role='status'>{info}</p>}
            <button type='submit' className='auth-submit-btn' disabled={submitting}>
              {submitting ? 'Signing in...' : 'Login'}
            </button>
          </form>
          <button
            type='button'
            className='auth-mobile-switch'
            onClick={() => {
              setIsLoginMode(false)
              setError(null)
              setInfo(null)
            }}
          >
            New Here? Sign Up
          </button>
        </div>

        <div className='auth-panel auth-panel-signup'>
          <h2 className='auth-heading'>Create Account</h2>
          <button
            type='button'
            className='auth-google-btn'
            disabled={submitting}
            onClick={handleGoogleAuth}
          >
            <GoogleLogo />
            <span>Continue with Google</span>
          </button>
          <div className='auth-divider'>or use your email</div>
          <form className='auth-form' onSubmit={handleSignUpSubmit}>
            <input
              type='text'
              className='auth-input'
              placeholder='Name'
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <input
              type='email'
              className='auth-input'
              placeholder='Email'
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              type='password'
              className='auth-input'
              placeholder='Password'
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {error && !isLoginMode && <p className='auth-error' role='alert'>{error}</p>}
            {info && !isLoginMode && <p className='auth-info' role='status'>{info}</p>}
            <button type='submit' className='auth-submit-btn' disabled={submitting}>
              {submitting ? 'Creating...' : 'Sign Up'}
            </button>
          </form>
          <button
            type='button'
            className='auth-mobile-switch'
            onClick={() => {
              setIsLoginMode(true)
              setError(null)
              setInfo(null)
            }}
          >
            Already have an account? Login
          </button>
        </div>

        <div className='auth-overlay-panel'>
          <h2 className='auth-heading'>
            {isLoginMode ? 'New Here?' : 'Welcome Back!'}
          </h2>
          <p className='auth-overlay-subtext'>
            {isLoginMode
              ? 'Create an account to participate in Onusandhan competitions and showcase your work.'
              : 'Sign in with your account to view your profile and competition submissions.'}
          </p>
          <button
            type='button'
            className='auth-overlay-btn'
            onClick={() => {
              setIsLoginMode((prev) => !prev)
              setError(null)
              setInfo(null)
            }}
          >
            {isLoginMode ? 'Sign Up' : 'Already have an account? Login'}
          </button>
        </div>
      </div>
    </div>
  )
}
