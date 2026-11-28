import "./navbar.css"
import Logo from "../../assets/logo.png"
function App() {
  

  return (
    <div className="navbar">
      <div className="logo">
        <img src={Logo} alt="Website Logo" />
      </div>
      <div className="nav-option">
        <h3>Home</h3>
        <h3>About Us</h3>
        <h3>Gallery</h3>
        <h3>Art & Creativity</h3>
        <h3>Competitions</h3>
        <h3>Contact</h3>
      </div>
      <div className="join">Join Us</div>
    </div>
  )
}

export default App
