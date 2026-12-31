import { useEffect, useState, type ChangeEvent, type SubmitEvent } from 'react'
import type { User } from 'firebase/auth'
import './acc.css'
import { SignedFileViewer } from '../../components/SignedFileViewer'
import {
  addUserCertificate,
  addUserPost,
  getUserCertificates,
  getUserPosts,
  getUserProfile,
  isFirebaseConfigured,
  saveUserProfile,
  signInWithGoogle,
  signOutUser,
  subscribeToAuth,
  type PostCategory,
  type UserProfileData,
} from '../../lib/firebase'
import { uploadFileToB2, validateUploadFile } from '../../lib/storageApi'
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
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfileData>(defaultProfile)
  const [certificates, setCertificates] = useState<Certificate[]>(defaultCertificates)
  const [posts, setPosts] = useState<Post[]>(defaultPosts)

  const [isEditingProfile, setIsEditingProfile] = useState(false)
  const [draftProfile, setDraftProfile] = useState<UserProfileData>(defaultProfile)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [headerFile, setHeaderFile] = useState<File | null>(null)
  const [savingProfile, setSavingProfile] = useState(false)

  const [certTitle, setCertTitle] = useState('')
  const [certFile, setCertFile] = useState<File | null>(null)
  const [uploadingCert, setUploadingCert] = useState(false)

  const [postCategory, setPostCategory] = useState<PostCategory>('Photography')
  const [postFile, setPostFile] = useState<File | null>(null)
  const [uploadingPost, setUploadingPost] = useState(false)

  const [statusError, setStatusError] = useState<string | null>(null)

  useEffect(() => {
    return subscribeToAuth((currentUser) => {
      setUser(currentUser)
      if (!currentUser) {
        setProfile(defaultProfile)
        setDraftProfile(defaultProfile)
        setCertificates(defaultCertificates)
        setPosts(defaultPosts)
        return
      }

      const fallbackProfile: UserProfileData = {
        ...defaultProfile,
        displayName: currentUser.displayName || defaultProfile.displayName,
        email: currentUser.email || defaultProfile.email,
      }

      getUserProfile(currentUser.uid)
        .then((loaded) => {
          const resolved = loaded ?? fallbackProfile
          setProfile(resolved)
          setDraftProfile(resolved)
        })
        .catch(() => {
          setProfile(fallbackProfile)
          setDraftProfile(fallbackProfile)
        })

      getUserCertificates(currentUser.uid)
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

      getUserPosts(currentUser.uid)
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
    })
  }, [])

  const handleFileSelection = (
    event: ChangeEvent<HTMLInputElement>,
    setter: (file: File | null) => void,
  ) => {
    const file = event.target.files?.[0] ?? null
    if (!file) {
      setter(null)
      return
    }
    const validationError = validateUploadFile(file)
    if (validationError) {
      setStatusError(validationError)
      setter(null)
      event.target.value = ''
      return
    }
    setStatusError(null)
    setter(file)
  }

  const handleSaveProfile = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user) return
    setSavingProfile(true)
    setStatusError(null)

    try {
      const nextProfile: UserProfileData = { ...draftProfile }
      if (avatarFile) {
        const { key } = await uploadFileToB2(avatarFile)
        nextProfile.avatarFileKey = key
        nextProfile.avatarContentType = avatarFile.type
      }
      if (headerFile) {
        const { key } = await uploadFileToB2(headerFile)
        nextProfile.headerFileKey = key
        nextProfile.headerContentType = headerFile.type
      }
      await saveUserProfile(user.uid, nextProfile)
      setProfile(nextProfile)
      setAvatarFile(null)
      setHeaderFile(null)
      setIsEditingProfile(false)
    } catch (error) {
      setStatusError(error instanceof Error ? error.message : 'Failed to save profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  const handleAddCertificate = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user || !certFile || !certTitle.trim()) return
    setUploadingCert(true)
    setStatusError(null)

    try {
      const { key } = await uploadFileToB2(certFile)
      const created = await addUserCertificate({
        userId: user.uid,
        title: certTitle.trim(),
        fileKey: key,
        contentType: certFile.type,
        fileName: certFile.name,
      })
      setCertificates((prev) => [
        {
          id: created.id,
          image: '',
          fileKey: created.fileKey,
          contentType: created.contentType,
          title: created.title,
        },
        ...prev.filter((item) => typeof item.id === 'string'),
      ])
      setCertTitle('')
      setCertFile(null)
    } catch (error) {
      setStatusError(error instanceof Error ? error.message : 'Failed to upload certificate.')
    } finally {
      setUploadingCert(false)
    }
  }

  const handleAddPost = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user || !postFile) return
    setUploadingPost(true)
    setStatusError(null)

    try {
      const { key } = await uploadFileToB2(postFile)
      const created = await addUserPost({
        userId: user.uid,
        category: postCategory,
        fileKey: key,
        contentType: postFile.type,
        fileName: postFile.name,
      })
      setPosts((prev) => [
        {
          id: created.id,
          image: '',
          fileKey: created.fileKey,
          contentType: created.contentType,
          date: created.createdAtLabel,
          category: created.category,
        },
        ...prev.filter((item) => typeof item.id === 'string'),
      ])
      setPostFile(null)
    } catch (error) {
      setStatusError(error instanceof Error ? error.message : 'Failed to upload post.')
    } finally {
      setUploadingPost(false)
    }
  }

  const visibleCertificates = certificates.slice(0, 4)

  return (
    <div className='acc-window'>
      <div className='header-wrap'>
        <div className='header'>
          <div className='header-photo'>
            {profile.headerFileKey ? (
              <SignedFileViewer
                fileKey={profile.headerFileKey}
                contentType={profile.headerContentType}
                fileName='Cover banner'
              />
            ) : (
              <img src={DEFAULT_BANNER_URL} alt='' />
            )}
          </div>
        </div>
        <div className='profile-pic'>
          {profile.avatarFileKey ? (
            <SignedFileViewer
              fileKey={profile.avatarFileKey}
              contentType={profile.avatarContentType}
              fileName={profile.displayName}
            />
          ) : (
            <img src={DEFAULT_BANNER_URL} alt='' />
          )}
        </div>
      </div>

      <div className='about'>
        <h1>{profile.displayName}</h1>
        <h3>{profile.bio}</h3>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '12px' }}>
          {!user ? (
            isFirebaseConfigured() && (
              <button
                type='button'
                onClick={() => {
                  signInWithGoogle().catch((err) => {
                    setStatusError(err instanceof Error ? err.message : 'Sign-in failed.')
                  })
                }}
              >
                Sign in with Google to Save Profile &amp; Uploads
              </button>
            )
          ) : (
            <>
              <button type='button' onClick={() => setIsEditingProfile((prev) => !prev)}>
                {isEditingProfile ? 'Cancel Edit' : 'Edit Profile'}
              </button>
              <button type='button' onClick={() => signOutUser()}>
                Sign Out
              </button>
            </>
          )}
        </div>
        {statusError && (
          <p role='alert' style={{ color: '#dc2626', marginTop: '8px' }}>
            {statusError}
          </p>
        )}
      </div>

      {user && isEditingProfile && (
        <form
          onSubmit={handleSaveProfile}
          style={{
            margin: '16px auto',
            padding: '16px',
            maxWidth: '720px',
            display: 'grid',
            gap: '10px',
            border: '1px solid currentColor',
            borderRadius: '8px',
          }}
        >
          <input
            type='text'
            placeholder='Full Name'
            value={draftProfile.displayName}
            onChange={(e) => setDraftProfile((p) => ({ ...p, displayName: e.target.value }))}
            required
          />
          <textarea
            placeholder='Bio'
            value={draftProfile.bio}
            onChange={(e) => setDraftProfile((p) => ({ ...p, bio: e.target.value }))}
            rows={3}
          />
          <input
            type='text'
            placeholder='College'
            value={draftProfile.college}
            onChange={(e) => setDraftProfile((p) => ({ ...p, college: e.target.value }))}
          />
          <input
            type='text'
            placeholder='Stream'
            value={draftProfile.stream}
            onChange={(e) => setDraftProfile((p) => ({ ...p, stream: e.target.value }))}
          />
          <input
            type='email'
            placeholder='Email'
            value={draftProfile.email}
            onChange={(e) => setDraftProfile((p) => ({ ...p, email: e.target.value }))}
          />
          <label>
            Profile Picture (JPEG/PNG/WebP):
            <input
              type='file'
              accept='image/jpeg,image/png,image/webp'
              onChange={(e) => handleFileSelection(e, setAvatarFile)}
            />
          </label>
          <label>
            Cover Banner (JPEG/PNG/WebP):
            <input
              type='file'
              accept='image/jpeg,image/png,image/webp'
              onChange={(e) => handleFileSelection(e, setHeaderFile)}
            />
          </label>
          <button type='submit' disabled={savingProfile}>
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      )}

      <div className='info'>
        <div className='info-details'>
          <h4 className='section-heading'>PERSONAL DETAILS</h4>
          <table>
            <tbody>
              <tr>
                <td>NAME</td>
                <td>{profile.displayName}</td>
              </tr>
              <tr>
                <td>COLLEGE</td>
                <td>{profile.college}</td>
              </tr>
              <tr>
                <td>STREAM</td>
                <td>{profile.stream}</td>
              </tr>
              <tr>
                <td>E-MAIL</td>
                <td>{profile.email}</td>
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
          {user && (
            <form
              onSubmit={handleAddCertificate}
              style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}
            >
              <input
                type='text'
                placeholder='Certificate title'
                value={certTitle}
                onChange={(e) => setCertTitle(e.target.value)}
                required
              />
              <input
                type='file'
                accept='image/jpeg,image/png,image/webp,application/pdf'
                onChange={(e) => handleFileSelection(e, setCertFile)}
                required
              />
              <button type='submit' disabled={uploadingCert}>
                {uploadingCert ? 'Uploading...' : 'Add Certificate'}
              </button>
            </form>
          )}
        </div>
      </div>

      <div className='posts-section'>
        <h4 className='posts-heading'>MY POSTS</h4>
        {user && (
          <form
            onSubmit={handleAddPost}
            style={{
              display: 'flex',
              gap: '8px',
              flexWrap: 'wrap',
              justifyContent: 'center',
              marginBottom: '16px',
            }}
          >
            <select
              value={postCategory}
              onChange={(e) => setPostCategory(e.target.value as PostCategory)}
            >
              <option value='Photography'>Photography</option>
              <option value='Drawing'>Drawing</option>
              <option value='Literature'>Literature</option>
            </select>
            <input
              type='file'
              accept='image/jpeg,image/png,image/webp,application/pdf'
              onChange={(e) => handleFileSelection(e, setPostFile)}
              required
            />
            <button type='submit' disabled={uploadingPost}>
              {uploadingPost ? 'Uploading...' : 'Add Post'}
            </button>
          </form>
        )}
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
