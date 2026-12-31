import { useEffect, useState, type ChangeEvent } from 'react'
import './acc.css'
import { SignedFileViewer } from '../../components/SignedFileViewer'
import { useAuthRole } from '../../hooks/useAuthRole'
import {
  getUserCertificates,
  getUserPosts,
  getUserProfile,
  saveUserProfile,
  type PostCategory,
  type UserProfileData,
} from '../../lib/firebase'
import { formatUploadError, uploadFileToB2, validateUploadFile } from '../../lib/storageApi'
import BuildingImg from '../../../assets/building.png'
import DrawingImg from '../../../assets/drawing-removebg-preview.png'
import PhotographyImg from '../../../assets/photography-removebg-preview.png'
import VintagePhotoImg from '../../../assets/Vintage_Camera_and_Bengali_Photographs-removebg-preview.png'
import LiteratureImg from '../../../assets/literature-removebg-preview.png'
import GeminiArtImg from '../../../assets/Gemini_Generated_Image_5juas5juas5juas5.png'
import OnusandhanImg from '../../../assets/onusandhan.png'
import LogoImg from '../../../assets/logo.png'

interface Certificate {
  id: string | number
  image: string
  fileKey?: string
  contentType?: string
  title: string
}

const defaultCertificates: Certificate[] = [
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
  id: string | number
  image: string
  fileKey?: string
  contentType?: string
  date: string
  category: PostCategory
}

const defaultPosts: Post[] = [
  { id: 1, image: VintagePhotoImg, date: '12 Oct 2026', category: 'Photography' },
  { id: 2, image: DrawingImg, date: '18 Oct 2026', category: 'Drawing' },
  { id: 3, image: PhotographyImg, date: '25 Oct 2026', category: 'Photography' },
  { id: 4, image: BuildingImg, date: '02 Nov 2026', category: 'Photography' },
  { id: 5, image: GeminiArtImg, date: '10 Nov 2026', category: 'Drawing' },
  { id: 6, image: LiteratureImg, date: '16 Nov 2026', category: 'Drawing' },
  { id: 7, image: OnusandhanImg, date: '24 Nov 2026', category: 'Photography' },
  { id: 8, image: LogoImg, date: '01 Dec 2026', category: 'Drawing' },
]

const defaultProfile: UserProfileData = {
  displayName: 'PARVAZ MUSHARRAF HUSSAIN',
  bio: 'Passionate photographer, artist, and storyteller celebrating Bengali culture.',
  college: 'TECHNO MAIN SALT LAKE',
  stream: 'COMPUTER SCIENCE ENGINEERING',
  email: 'parvazmusharraf@gmail.com',
}

const DEFAULT_BANNER_URL =
  'https://media.istockphoto.com/id/1443211783/photo/3d-render-white-stripe-wave-background.jpg?s=612x612&w=0&k=20&c=2wH6y82_Bpvs-BZOnXbzqBvsZwxniGxz0WPcs4G9FwM='

function Account() {
  const { user, role: userRole } = useAuthRole()
  const [profile, setProfile] = useState<UserProfileData>(defaultProfile)
  const [certificates, setCertificates] = useState<Certificate[]>(defaultCertificates)
  const [posts, setPosts] = useState<Post[]>(defaultPosts)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const [avatarSuccess, setAvatarSuccess] = useState<string | null>(null)

  useEffect(() => {
    if (!user) {
      return
    }

    const fallbackProfile: UserProfileData = {
      ...defaultProfile,
      displayName: user.displayName || defaultProfile.displayName,
      email: user.email || defaultProfile.email,
    }

    getUserProfile(user.uid)
      .then((loaded) => {
        setProfile(loaded ?? fallbackProfile)
      })
      .catch(() => {
        setProfile(fallbackProfile)
      })

    getUserCertificates(user.uid)
      .then((records) => {
        if (records.length > 0) {
          setCertificates(
            records.map((rec) => ({
              id: rec.id,
              image: '',
              fileKey: rec.fileKey,
              contentType: rec.contentType,
              title: rec.title,
            })),
          )
        }
      })
      .catch(() => {})

    getUserPosts(user.uid)
      .then((records) => {
        if (records.length > 0) {
          setPosts(
            records.map((rec) => ({
              id: rec.id,
              image: '',
              fileKey: rec.fileKey,
              contentType: rec.contentType,
              date: rec.createdAtLabel,
              category: rec.category,
            })),
          )
        }
      })
      .catch(() => {})
  }, [user])

  const activeProfile = user ? profile : defaultProfile
  const activeCertificates = user ? certificates : defaultCertificates
  const activePosts = user ? posts : defaultPosts
  const visibleCertificates = activeCertificates.slice(0, 4)

  const handleImageUpload = async (
    event: ChangeEvent<HTMLInputElement>,
    target: 'avatar' | 'header',
  ) => {
    const file = event.target.files?.[0] ?? null
    if (!file || !user) return
    const validationError = validateUploadFile(file)
    if (validationError) {
      setAvatarError(validationError)
      event.target.value = ''
      return
    }
    setUploadingAvatar(true)
    setAvatarError(null)
    setAvatarSuccess(null)
    try {
      const { key } = await uploadFileToB2(file, {
        purpose: target === 'avatar' ? 'avatar' : 'banner',
      })
      const nextProfile: UserProfileData = {
        ...activeProfile,
        ...(target === 'avatar'
          ? { avatarFileKey: key, avatarContentType: file.type }
          : { headerFileKey: key, headerContentType: file.type }),
      }
      try {
        await saveUserProfile(user.uid, nextProfile)
      } catch (firestoreErr) {
        const msg =
          firestoreErr instanceof Error
            ? firestoreErr.message
            : 'Failed to save profile to Firestore.'
        throw new Error(`[firestore-write] ${msg}`, { cause: firestoreErr })
      }
      setProfile(nextProfile)
      setAvatarSuccess(
        target === 'avatar'
          ? 'Profile picture updated.'
          : 'Banner image updated.',
      )
    } catch (error) {
      setAvatarError(formatUploadError(error, 'Failed to upload image.'))
    } finally {
      setUploadingAvatar(false)
      event.target.value = ''
    }
  }

  return (
    <div className='acc-window'>
      <div className='header-wrap'>
        <div className='header'>
          <div className='header-photo'>
            {activeProfile.headerFileKey ? (
              <SignedFileViewer
                fileKey={activeProfile.headerFileKey}
                contentType={activeProfile.headerContentType}
                fileName='Cover banner'
              />
            ) : (
              <img src={DEFAULT_BANNER_URL} alt='' />
            )}
            {user && (
              <label className='acc-banner-upload-btn'>
                Upload a banner image
                <input
                  type='file'
                  accept='image/jpeg,image/png,image/webp'
                  hidden
                  disabled={uploadingAvatar}
                  onChange={(e) => void handleImageUpload(e, 'header')}
                />
              </label>
            )}
          </div>
        </div>
        <div className='profile-pic-wrap'>
          <div className='profile-pic'>
            {activeProfile.avatarFileKey ? (
              <SignedFileViewer
                fileKey={activeProfile.avatarFileKey}
                contentType={activeProfile.avatarContentType}
                fileName={activeProfile.displayName}
              />
            ) : (
              <img src={user?.photoURL || DEFAULT_BANNER_URL} alt={activeProfile.displayName} />
            )}
          </div>
          {user && (
            <label className='acc-avatar-upload-btn' title='Update profile picture'>
              <svg
                width='14'
                height='14'
                viewBox='0 0 24 24'
                fill='none'
                stroke='currentColor'
                strokeWidth='1.75'
                strokeLinecap='round'
                strokeLinejoin='round'
                aria-hidden='true'
              >
                <path d='M12 20h9' />
                <path d='M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z' />
              </svg>
              <input
                type='file'
                accept='image/jpeg,image/png,image/webp'
                hidden
                disabled={uploadingAvatar}
                onChange={(e) => void handleImageUpload(e, 'avatar')}
              />
            </label>
          )}
        </div>
      </div>

      <div className='about'>
        <h1>{activeProfile.displayName}</h1>
        <h3>{activeProfile.bio}</h3>
        {avatarError && (
          <p role='alert' style={{ color: '#dc2626', fontSize: '0.85rem' }}>
            {avatarError}
          </p>
        )}
        {avatarSuccess && (
          <p role='status' style={{ color: '#16a34a', fontSize: '0.85rem', fontWeight: 600 }}>
            {avatarSuccess}
          </p>
        )}
      </div>

      <div className='info'>
        <div className='info-details'>
          <h4 className='section-heading'>PERSONAL DETAILS</h4>
          <table>
            <tbody>
              <tr>
                <td>NAME</td>
                <td>{activeProfile.displayName}</td>
              </tr>
              <tr>
                <td>COLLEGE</td>
                <td>{activeProfile.college}</td>
              </tr>
              <tr>
                <td>STREAM</td>
                <td>{activeProfile.stream}</td>
              </tr>
              <tr>
                <td>E-MAIL</td>
                <td>{activeProfile.email}</td>
              </tr>
              {(userRole === 'admin' || userRole === 'owner') && (
                <tr>
                  <td>ROLE</td>
                  <td>{userRole === 'owner' ? 'Owner (Admin)' : 'Admin'}</td>
                </tr>
              )}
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
          {activePosts.map((post) => (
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
                <p>
                  <span className='post-label'>Date :</span> {post.date}
                </p>
                <p>
                  <span className='post-label'>Category :</span> {post.category}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default Account
