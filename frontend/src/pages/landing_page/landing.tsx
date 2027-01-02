import { useEffect, useState } from "react"
import { useLocation } from "react-router-dom"
import type { ThemeMode } from "../../App"
import Building from "../../../assets/building.png"
import LogoBt from "../../../assets/logo_bt.png"
import Logo from "../../../assets/onusandhan-removebg-preview.png"
import OnusandhanBt from "../../../assets/onusandhan_bt_bg_remove.png"
import Literature from "../../../assets/literature-removebg-preview.png"
import LiteratureBt from "../../../assets/literature_bt.png"
import Photography from "../../../assets/Vintage_Camera_and_Bengali_Photographs-removebg-preview.png"
import PhotographyBt from "../../../assets/photography_bt_bg.png"
import Drawing from "../../../assets/drawing-removebg-preview.png"
import DrawingBt from "../../../assets/drawing_bt_bg.png"
import './landing.css'

interface LandingProps {
  theme: ThemeMode
}

function App({ theme: _theme }: LandingProps) {
  void _theme
  const { hash } = useLocation()
  const [isDesktopView, setIsDesktopView] = useState(() =>
    typeof window === "undefined"
      ? true
      : window.matchMedia("(min-width: 1025px)").matches,
  )

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1025px)")
    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktopView(event.matches)
    }
    mediaQuery.addEventListener("change", handleChange)
    return () => mediaQuery.removeEventListener("change", handleChange)
  }, [])

  useEffect(() => {
    if (!hash) return
    const targetId = hash.slice(1)
    const target = document.getElementById(targetId)
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" })
    }
  }, [hash])
  

  return (
    <div className="landing">
      <div className="landing-content">
        <div className="part_1">
          <div className="building">
            <img className="theme-img-dark" src={LogoBt} alt="Onusandhan Heritage Art" />
            <img className="theme-img-light" src={Building} alt="Onusandhan Heritage Art" />
          </div>
        </div>
        <div className="part_2">
          <div className="name">
            <img className="theme-img-dark" src={OnusandhanBt} alt="Onusandhan" />
            <img className="theme-img-light" src={Logo} alt="Onusandhan" />
          </div>
          {isDesktopView && (
            <div className="elements">
              <div className="literature">
                <img className="theme-img-dark" src={LiteratureBt} alt="Literature" />
                <img className="theme-img-light" src={Literature} alt="Literature" />
              </div>
              <div className="photograph">
                <img className="theme-img-dark" src={PhotographyBt} alt="Photography" />
                <img className="theme-img-light" src={Photography} alt="Photography" />
              </div>
              <div className="drawing">
                <img className="theme-img-dark" src={DrawingBt} alt="Drawing" />
                <img className="theme-img-light" src={Drawing} alt="Drawing" />
              </div>
            </div>
          )}
        
        </div>

        <button
          type="button"
          className="scroll-down-btn"
          aria-label="Scroll down to About Us"
          onClick={() => {
            document.getElementById("about")?.scrollIntoView({
              behavior: "smooth",
              block: "start",
            })
          }}
        >
          <span className="scroll-down-wave" aria-hidden="true" />
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <polyline points="19 12 12 19 5 12" />
          </svg>
        </button>
      </div>

      <div className="about-section" id="about">
        <div className="about-block">
          <h2 className="about-heading">
            আমাদের কথা — যেখানে শিল্পের সঙ্গে মিশে আছে ঐতিহ্য
          </h2>
          <p className="about-tagline">
            সংস্কৃতির ক্যানভাস, স্মৃতির ফ্রেম আর সৃজনশীলতার এক মুক্ত ঠিকানা।
          </p>
          <p>
            বাংলার ঐতিহ্য, সংস্কৃতি, শিল্পকলা ও সৃজনশীলতার অফুরন্ত সৌন্দর্যকে উদযাপন করতেই আমাদের এই ক্ষুদ্র প্রয়াস।
          </p>
          <p>
            ছবির ফ্রেমে ধরা মুহূর্ত থেকে শুরু করে তুলির আঁচড়ে ফুটে ওঠা শিল্প, সাহিত্যের পাতায় ছড়িয়ে থাকা অনুভূতি কিংবা গল্পের মাধ্যমে প্রকাশিত জীবনের নানা রূপ — সৃজনশীলতার প্রতিটি ধারাকেই আমরা এক ছাদের নীচে তুলে ধরতে চাই।
          </p>
          <p>
            আমরা বিশ্বাস করি, শিল্প কেবল সৃষ্টির মধ্যেই সীমাবদ্ধ নয়। শিল্প এক অনুভূতি, এক স্মৃতি, সমাজের প্রতিচ্ছবি এবং প্রজন্ম থেকে প্রজন্মে বয়ে চলা এক অদৃশ্য বন্ধন।
          </p>
          <p>
            আমাদের এই মঞ্চ শিল্পী, আলোকচিত্রী, লেখক এবং সকল সৃজনশীল মানুষের জন্য একটি মুক্ত পরিসর, যেখানে তাঁরা নিজেদের ভাবনা, দৃষ্টিভঙ্গি ও সৃষ্টিকে সবার সামনে তুলে ধরতে পারবেন।
          </p>
          <p>
            কোনো আলোকচিত্রে হয়তো ধরা পড়বে অজানা কোনো গল্প, কোনো ছবিতে ফুটে উঠবে ঐতিহ্যের রং, আবার সাহিত্যের কোনো পঙ্‌ক্তিতে খুঁজে পাওয়া যাবে মনের না-বলা কথা। প্রতিটি সৃষ্টিরই রয়েছে নিজস্ব ভাষা, নিজস্ব গল্প।
          </p>
          <p className="about-highlight">
            আমাদের লক্ষ্য একটাই — শিকড়কে আঁকড়ে ধরে ঐতিহ্যকে বাঁচিয়ে রাখা, সৃজনশীলতাকে উদযাপন করা এবং প্রতিটি শিল্পীসত্তাকে তার নিজস্ব প্রকাশের মঞ্চ করে দেওয়া।
          </p>
          <p>
            কারণ সংস্কৃতি শুধু উত্তরাধিকারসূত্রে পাওয়া কোনো সম্পদ নয়; সংস্কৃতি আমাদের সৃষ্টি, আমাদের অনুভব এবং আগামী প্রজন্মের হাতে তুলে দেওয়া এক অমূল্য উত্তরাধিকার।
          </p>
        </div>

        <hr className="about-divider" />

        <div className="about-block">
          <h2 className="about-heading">
            About Us — Where Art Meets Heritage
          </h2>
          <p className="about-tagline">
            A canvas of culture, a frame of memories, and a voice for creativity.
          </p>
          <p>
            We are a creative space dedicated to celebrating the beauty, diversity, and timeless spirit of Bengali culture. From the colours of traditional art and the beauty of photography to the depth of literature and the power of storytelling, we bring together different forms of artistic expression under one roof.
          </p>
          <p>
            We believe that art is more than just creation — it is an emotion, a memory, a reflection of society, and a connection between generations.
          </p>
          <p>
            Our platform aims to provide a space for artists, photographers, writers, and creative minds to express themselves, share their perspectives, and keep the essence of Bengali heritage alive through their work.
          </p>
          <p>
            Whether it is a photograph capturing an untold story, a painting reflecting tradition, or a piece of literature expressing an emotion, every creation has a story worth sharing.
          </p>
          <p className="about-highlight">
            Our vision is simple: to preserve our roots, celebrate our creativity, and give every artistic voice a place to be heard.
          </p>
          <p>
            Because culture is not just something we inherit; it is something we create, experience, and pass on.
          </p>
        </div>
      </div>
    </div>
  )
}

export default App
