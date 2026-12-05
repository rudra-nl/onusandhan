import { useEffect, useState } from 'react'
import './App.css'
import Navbar from "./navbar/navbar"
import Landing from "./pages/landing_page/landing"
import Account from "./pages/account/acc"
import Competitions from "./pages/competitions/comp"
import Highlights from "./pages/highlights/highlights"
import { Route, Routes } from 'react-router-dom'

export type ThemeMode = 'black' | 'light'

function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('onusandhan-theme')
      return saved === 'light' || saved === 'black' ? saved : 'black'
    } catch {
      return 'black'
    }
  })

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
          <Route path='/comp' element={<Competitions />} />
          <Route path='/competitions' element={<Competitions />} />
          <Route path='/highlights' element={<Highlights />} />
        </Routes>
      </div>
    </div>
  )
}

export default App
