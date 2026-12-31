import './acc.css'
import { SignedFileViewer } from '../../components/SignedFileViewer'
import BuildingImg from '../../../assets/building.png'
import DrawingImg from '../../../assets/drawing-removebg-preview.png'
import PhotographyImg from '../../../assets/photography-removebg-preview.png'
import VintagePhotoImg from '../../../assets/Vintage_Camera_and_Bengali_Photographs-removebg-preview.png'
import LiteratureImg from '../../../assets/literature-removebg-preview.png'
import GeminiArtImg from '../../../assets/Gemini_Generated_Image_5juas5juas5juas5.png'
import OnusandhanImg from '../../../assets/onusandhan.png'
import LogoImg from '../../../assets/logo.png'

interface Certificate {
  id: number
  image: string
  fileKey?: string
  contentType?: string
  title: string
}

const certificates: Certificate[] = [
  {
    id: 1,
    image:
      'https://media.istockphoto.com/id/1443211783/photo/3d-render-white-stripe-wave-background.jpg?s=612x612&w=0&k=20&c=2wH6y82_Bpvs-BZOnXbzqBvsZwxniGxz0WPcs4G9FwM=',
    title: 'Certificate 1',
  },
  {
    id: 2,
    image:
      'https://media.istockphoto.com/id/1443211783/photo/3d-render-white-stripe-wave-background.jpg?s=612x612&w=0&k=20&c=2wH6y82_Bpvs-BZOnXbzqBvsZwxniGxz0WPcs4G9FwM=',
    title: 'Certificate 2',
  },
]

interface Post {
  id: number
  image: string
  fileKey?: string
  contentType?: string
  date: string
  category: 'Photography' | 'Drawing'
}

const posts: Post[] = [
  { id: 1, image: VintagePhotoImg, date: '12 Oct 2026', category: 'Photography' },
  { id: 2, image: DrawingImg, date: '18 Oct 2026', category: 'Drawing' },
  { id: 3, image: PhotographyImg, date: '25 Oct 2026', category: 'Photography' },
  { id: 4, image: BuildingImg, date: '02 Nov 2026', category: 'Photography' },
  { id: 5, image: GeminiArtImg, date: '10 Nov 2026', category: 'Drawing' },
  { id: 6, image: LiteratureImg, date: '16 Nov 2026', category: 'Drawing' },
  { id: 7, image: OnusandhanImg, date: '24 Nov 2026', category: 'Photography' },
  { id: 8, image: LogoImg, date: '01 Dec 2026', category: 'Drawing' },
]

function App() {
  const visibleCertificates = certificates.slice(0, 4)

  return (
    <div className='acc-window'>
        <div className='header-wrap'>
            <div className='header'>
                <div className='header-photo'>
                    <img src="https://media.istockphoto.com/id/1443211783/photo/3d-render-white-stripe-wave-background.jpg?s=612x612&w=0&k=20&c=2wH6y82_Bpvs-BZOnXbzqBvsZwxniGxz0WPcs4G9FwM=" alt="" />
                </div>
                    
            </div>
            <div className='profile-pic'>
                <img src="https://media.istockphoto.com/id/1443211783/photo/3d-render-white-stripe-wave-background.jpg?s=612x612&w=0&k=20&c=2wH6y82_Bpvs-BZOnXbzqBvsZwxniGxz0WPcs4G9FwM=" alt="" />
            </div>
        </div>
        <div className='about'>
            <h1>PARVAZ MUSHARRAF HUSSAIN</h1>
            {/* <br /> */}
            <h3>Lorem ipsum dolor sit, amet consectetur adipisicing elit. Aliquid, esse, voluptas quo hic laudantium earum dolores, mollitia quos sit id omnis assumenda! Quibusdam culpa facilis beatae voluptatum sequi debitis fugit!</h3>
        </div>
        <div className='info'>
            <div className='info-details'>
                <h4 className='section-heading'>PERSONAL DETAILS</h4>
                <table className="">
                <tbody>
                    <tr>
                    <td>NAME</td>
                    <td>PARVAZ MUSHARRAF HUSSAIN</td>
                    </tr>
                    <tr>
                    <td>COLLEGE</td>
                    <td>TECHNO MAIN SALT LAKE</td>
                    </tr>
                    <tr>
                    <td>STREAM</td>
                    <td>COMPUTER SCIENCE ENGINEERING</td>
                    </tr>
                    <tr>
                    <td>E-MAIL</td>
                    <td>parvazmusharraf@gmail.com</td>
                    </tr>
                </tbody>
                </table>
            </div>
            <div className='certificates'>
                <h4 className='section-heading my_certificates'>MY CERTIFICATES</h4>
                <div className='pics' data-count={visibleCertificates.length}>
                    {visibleCertificates.map((cert) => (
                        <div className='certificate-card' key={cert.id}>
                            {cert.fileKey ? (
                                <SignedFileViewer
                                    fileKey={cert.fileKey}
                                    contentType={cert.contentType}
                                    fileName={cert.title}
                                />
                            ) : (
                                <img src={cert.image} alt={cert.title} />
                            )}
                        </div>
                    ))}
                </div>

            </div>
        </div>
        <div className='posts-section'>
            <h4 className='posts-heading'>MY POSTS</h4>
            <div className='posts-grid'>
                {posts.map((post) => (
                    <div className='post-card' key={post.id}>
                        <div className='post-image'>
                            {post.fileKey ? (
                                <SignedFileViewer
                                    fileKey={post.fileKey}
                                    contentType={post.contentType}
                                    fileName={`${post.category} post from ${post.date}`}
                                />
                            ) : (
                                <img src={post.image} alt={`${post.category} post from ${post.date}`} />
                            )}
                        </div>
                        <div className='post-details'>
                            <p><span className='post-label'>Date :</span> {post.date}</p>
                            <p><span className='post-label'>Category :</span> {post.category}</p>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    </div>
  )
}

export default App