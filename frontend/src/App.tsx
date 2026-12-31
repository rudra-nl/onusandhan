import { useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import './App.css'
import Navbar from "./navbar/navbar"
import Landing from "./pages/landing_page/landing"
import Account from "./pages/account/acc"
import Competitions from "./pages/competitions/comp"
import Highlights from "./pages/highlights/highlights"
import Moderator from "./pages/moderator/moderator"
import { Route, Routes } from 'react-router-dom'
import { useAuthRole } from './hooks/useAuthRole'
import { completeGoogleRedirectSignIn, isFirebaseConfigured, signInWithGoogle } from './lib/firebase'

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuthRole()
  const [signingIn, setSigningIn] = useState(false)

  if (!isFirebaseConfigured()) {
    return <>{children}</>
  }

  if (loading) {
    return (
      <div style={{ padding: '48px 16px', textAlign: 'center' }}>
        <p>Checking authentication...</p>
      </div>
    )
  }

  if (!user) {
    return (
      <div style={{ padding: '48px 16px', textAlign: 'center', display: 'grid', gap: '12px', justifyItems: 'center' }}>
        <h2>Sign in required</h2>
        <p>Please sign in with Google to view this page.</p>
        <button
          type='button'
          className='join'
          style={{ width: 'auto', padding: '0 18px', height: '38px' }}
          disabled={signingIn}
          onClick={() => {
            setSigningIn(true)
            void signInWithGoogle().finally(() => setSigningIn(false))
          }}
        >
          {signingIn ? 'Signing in...' : 'Sign in with Google'}
        </button>
      </div>
    )
  }

  return <>{children}</>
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
