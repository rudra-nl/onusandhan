import { useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import './App.css'
import Navbar from "./navbar/navbar"
import Landing from "./pages/landing_page/landing"
import Account from "./pages/account/acc"
import Competitions from "./pages/competitions/comp"
import Highlights from "./pages/highlights/highlights"
import Moderator from "./pages/moderator/moderator"
import { Route, Routes, Navigate } from 'react-router-dom'
import { AuthSplitCard } from './components/AuthSplitCard'
import { LoadingSpinner } from './components/LoadingSpinner'
import { useAuthRole } from './hooks/useAuthRole'
import { completeGoogleRedirectSignIn, isFirebaseConfigured } from './lib/firebase'

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuthRole()
  const [, setVerificationTick] = useState(0)

  if (!isFirebaseConfigured()) {
    return <>{children}</>
  }

  if (loading) {
    return (
      <div className='auth-page-wrap'>
        <LoadingSpinner size='lg' label='Checking authentication...' />
      </div>
    )
  }

  if (!user || !user.emailVerified) {
    return (
      <AuthSplitCard
        unverifiedUser={user && !user.emailVerified ? user : null}
        onVerified={() => setVerificationTick((t) => t + 1)}
      />
    )
  }

  return <>{children}</>
}

function AuthRoute() {
  const { user, loading } = useAuthRole()
  const [, setVerificationTick] = useState(0)

  if (loading) {
    return (
      <div className='auth-page-wrap'>
        <LoadingSpinner size='lg' label='Checking authentication...' />
      </div>
    )
  }

  if (user && user.emailVerified) {
    return <Navigate to='/account' replace />
  }

  return (
    <AuthSplitCard
      unverifiedUser={user && !user.emailVerified ? user : null}
      onVerified={() => setVerificationTick((t) => t + 1)}
    />
  )
}

export type ThemeMode = 'black' | 'light'
export type SetThemeMode = Dispatch<SetStateAction<ThemeMode>>

function getInitialTheme(): ThemeMode {
  let initial: ThemeMode = 'black'
  try {
    const saved = localStorage.getItem('onusandhan-theme')
    if (saved === 'light' || saved === 'black') {
      initial = saved
    }
  } catch {
    initial = 'black'
  }
  document.documentElement.dataset.theme = initial
  return initial
}

function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme)

  useEffect(() => {
    void completeGoogleRedirectSignIn()
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('onusandhan-theme', theme)
    } catch {
      // ignore storage errors
    }
  }, [theme])

  return (
    <div className='app'>
      <div className='navbar-shell'>
        <Navbar theme={theme} setTheme={setTheme} />
      </div>
      <div>
        <Routes>
          <Route path='/' element={<Landing theme={theme} />} />
          <Route path='/auth' element={<AuthRoute />} />
          <Route path='/login' element={<AuthRoute />} />
          <Route path='/acc' element={<RequireAuth><Account /></RequireAuth>} />
          <Route path='/account' element={<RequireAuth><Account /></RequireAuth>} />
          <Route path='/comp' element={<RequireAuth><Competitions /></RequireAuth>} />
          <Route path='/competition' element={<RequireAuth><Competitions /></RequireAuth>} />
          <Route path='/competitions' element={<RequireAuth><Competitions /></RequireAuth>} />
          <Route path='/highlight' element={<Highlights />} />
          <Route path='/highlights' element={<Highlights />} />
          <Route path='/moderator' element={<Moderator />} />
          <Route path='*' element={<Landing theme={theme} />} />
        </Routes>
      </div>
    </div>
  )
}

export default App
