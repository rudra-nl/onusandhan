import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import './App.css'
import Navbar from "./navbar/navbar"
import Landing from "./pages/landing_page/landing"
import Account from "./pages/account/acc"
import Competitions from "./pages/competitions/comp"
import Highlights from "./pages/highlights/highlights"
import Moderator from "./pages/moderator/moderator"
import { Route, Routes } from 'react-router-dom'
import { completeGoogleRedirectSignIn } from './lib/firebase'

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
          <Route path='/acc' element={<Account />} />
          <Route path='/account' element={<Account />} />
          <Route path='/comp' element={<Competitions />} />
          <Route path='/competition' element={<Competitions />} />
          <Route path='/competitions' element={<Competitions />} />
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
