import { useEffect, useState, type MouseEvent } from "react"
import "./navbar.css"
import Logo from "../../assets/logo.png"
import { Link, useLocation, useNavigate } from "react-router-dom"
import type { SetThemeMode, ThemeMode } from "../App"
import { useAuthRole } from "../hooks/useAuthRole"
import { isFirebaseConfigured } from "../lib/firebase"

interface NavbarProps {
  theme: ThemeMode
  setTheme: SetThemeMode
}

function Navbar({ theme, setTheme }: NavbarProps) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const { user, isOwner } = useAuthRole()
  const showModeratorLink = isOwner

  const handleJoinOrAccountClick = () => {
    setMenuOpen(false)
    if (!isFirebaseConfigured()) {
      navigate("/account")
      return
    }
    if (!user || !user.emailVerified) {
      navigate("/auth")
      return
    }
    navigate("/account")
  }

  useEffect(() => {
    if (!menuOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [menuOpen])

  const handleHomeClick = () => {
    setMenuOpen(false)
    if (pathname === "/") {
      window.scrollTo({ top: 0, behavior: "smooth" })
    }
  }

  const handleSectionClick = (
    event: MouseEvent<HTMLAnchorElement>,
    sectionId: string,
  ) => {
    setMenuOpen(false)
    if (pathname === "/") {
      event.preventDefault()
      document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" })
    }
  }

  return (
    <>
      <div className="navbar">
        <div className="logo">
          <Link to="/" className="nav-link" onClick={handleHomeClick}>
            <img src={Logo} alt="Website Logo" />
          </Link>
        </div>

        <div className="nav-option">
          <h3>
            <Link to="/" className="nav-link" onClick={handleHomeClick}>
              Home
            </Link>
          </h3>
          <h3>
            <Link to="/#about" className="nav-link" onClick={(e) => handleSectionClick(e, "about")}>
              About Us
            </Link>
          </h3>
          <h3><Link to="/highlights" className="nav-link">Highlights</Link></h3>
          <h3><Link to="/competitions" className="nav-link">Competitions</Link></h3>
          {showModeratorLink && (
            <h3><Link to="/moderator" className="nav-link">Moderator</Link></h3>
          )}
        </div>

        <div className="nav-actions">
          <button
            type="button"
            className="theme-toggle-circle"
            aria-label={theme === "light" ? "Switch to Black theme" : "Switch to Light theme"}
            title={theme === "light" ? "Switch to Black theme" : "Switch to Light theme"}
            onClick={() => setTheme((prev) => (prev === "light" ? "black" : "light"))}
          >
            {theme === "light" ? (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            ) : (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>
          {user ? (
            <button
              type="button"
              className="account-circle-btn"
              aria-label="Account"
              title="Account"
              onClick={handleJoinOrAccountClick}
            >
              {user.photoURL ? (
                <img src={user.photoURL} alt="Account" className="account-circle-img" />
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              )}
            </button>
          ) : (
            <button
              type="button"
              className="join"
              onClick={handleJoinOrAccountClick}
            >
              Join Us
            </button>
          )}
          <button
            type="button"
            className={menuOpen ? "nav-menu-btn open" : "nav-menu-btn"}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span className="nav-menu-line" />
            <span className="nav-menu-line" />
            <span className="nav-menu-line" />
          </button>
        </div>
      </div>

      {menuOpen && (
        <>
          <div
            className="mobile-menu-backdrop"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <nav className="mobile-menu-drawer" aria-label="Mobile navigation">
            <Link to="/" className="mobile-menu-item" onClick={handleHomeClick}>
              Home
            </Link>
            <Link
              to="/#about"
              className="mobile-menu-item"
              onClick={(e) => handleSectionClick(e, "about")}
            >
              About Us
            </Link>
            <Link
              to="/highlights"
              className="mobile-menu-item"
              onClick={() => setMenuOpen(false)}
            >
              Highlights
            </Link>
            <Link
              to="/competitions"
              className="mobile-menu-item"
              onClick={() => setMenuOpen(false)}
            >
              Competitions
            </Link>
            {showModeratorLink && (
              <Link
                to="/moderator"
                className="mobile-menu-item"
                onClick={() => setMenuOpen(false)}
              >
                Moderator
              </Link>
            )}
            <button
              type="button"
              className="mobile-menu-item mobile-menu-join"
              onClick={handleJoinOrAccountClick}
            >
              {user ? "Account" : "Join Us"}
            </button>
          </nav>
        </>
      )}
    </>
  )
}

export default Navbar
