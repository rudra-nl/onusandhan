
import './App.css'
import Navbar from "./navbar/navbar"
import Landing from "./landing_page/landing"
function App() {
  

  return (
    <div className='app'>
      <div>
        <Navbar/>
      </div>
      <div>
        <Landing/>
      </div>
    </div>
  )
}

export default App
