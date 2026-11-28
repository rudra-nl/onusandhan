import Building from "../../assets/building.png"
import Logo from "../../assets/onusandhan-removebg-preview.png"
import Literature from "../../assets/literature-removebg-preview.png"
import Photography from "../../assets/Vintage_Camera_and_Bengali_Photographs-removebg-preview.png"
import Drawing from "../../assets/drawing-removebg-preview.png"
import './landing.css'
function App() {
  

  return (
    <div className="landing">
      <div className="part_1">
        <div className="building">
          <img src={Building} />
        </div>
      </div>
      <div className="part_2">
        <div className="name">
          <img src={Logo} />

        </div>
        <div className="elements">
          <div className="literature">
            <img src={Literature} />
          </div>
          <div className="photograph">
            <img src={Photography} />
          </div>
          <div className="drawing">
            <img src={Drawing}  />
          </div>
        </div>
      
      </div>

    </div>
  )
}

export default App
