import type { MouseEvent } from "react"
import "./navbar.css"
import Logo from "../../assets/logo.png"
import { Link, useLocation } from "react-router-dom"
import type { ThemeMode } from "../App"

interface NavbarProps {
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
}

function Navbar({ theme, setTheme }: NavbarProps) {
  const { pathname } = useLocation()

  const handleSectionClick = (
    event: MouseEvent<HTMLAnchorElement>,
    sectionId: string,
  ) => {
    if (pathname === "/") {
      event.preventDefault()
      document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" })
    }
  }

  return (
    <div className="navbar">
      <div className="logo">
        <Link to="/" className="nav-link">
          <img src={Logo} alt="Website Logo" />
        </Link>
      </div>
      <div className="nav-option">
        <h3>
          <Link
            to="/"
            className="nav-link"
            onClick={() => {
              if (pathname === "/") {
                window.scrollTo({ top: 0, behavior: "smooth" })
              }
            }}
          >
            Home
          </Link>
        </h3>
        <h3>
          <Link to="/#about" className="nav-link" onClick={(e) => handleSectionClick(e, "about")}>
            About Us
          </Link>
        </h3>
        <h3>
          <Link to="/#gallery" className="nav-link" onClick={(e) => handleSectionClick(e, "gallery")}>
            Past Works
          </Link>
        </h3>
        <h3><Link to="/highlights" className="nav-link">Highlights</Link></h3>
        <h3><Link to="/competitions" className="nav-link">Competitions</Link></h3>
      </div>
      <div className="nav-actions">
        <button
          type="button"
          className="theme-toggle-circle"
          aria-label={theme === "light" ? "Switch to Black theme" : "Switch to Light theme"}
          title={theme === "light" ? "Switch to Black theme (BL)" : "Switch to Light theme (LH)"}
          onClick={() => setTheme(theme === "light" ? "black" : "light")}
        >
          {theme === "light" ? "LH" : "BL"}
        </button>
        <div className="join">Join Us</div>
      </div>
    </div>
  )
}

export default Navbar
