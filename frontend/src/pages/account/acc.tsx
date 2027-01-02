import { useEffect, useState, type ChangeEvent, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import './acc.css'
import { LoadingSpinner } from '../../components/LoadingSpinner'
import { SignedFileViewer } from '../../components/SignedFileViewer'
import { useAuthRole } from '../../hooks/useAuthRole'
import {
  getCompetitionsFromFirestore,
  getUserCertificates,
  getUserProfile,
  getUserSubmissions,
  saveUserProfile,
  signOutUser,
  updatePersonalDetails,
  type UserProfileData,
} from '../../lib/firebase'
import { formatUploadError, uploadFileToB2, validateUploadFile } from '../../lib/storageApi'

interface Certificate {
  id: string
  fileKey: string
  contentType: string
  title: string
}

interface ParticipatedChallenge {
  id: string
  competitionTitle: string
  category: string
  date: string
  fileKey: string
  contentType: string
  fileName: string
}

const emptyProfile: UserProfileData = {
  displayName: '',
  bio: '',
  college: '',
  stream: '',
  year: '',
  email: '',
}

function Account() {
  const navigate = useNavigate()
  const { user, role: userRole } = useAuthRole()
  const [profile, setProfile] = useState<UserProfileData>(emptyProfile)
  const [certificates, setCertificates] = useState<Certificate[]>([])
  const [challenges, setChallenges] = useState<ParticipatedChallenge[]>([])
  const [certificatesLoading, setCertificatesLoading] = useState(true)
  const [challengesLoading, setChallengesLoading] = useState(true)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const [avatarSuccess, setAvatarSuccess] = useState<string | null>(null)

  const [isEditingDetails, setIsEditingDetails] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftCollege, setDraftCollege] = useState('')
  const [draftStream, setDraftStream] = useState('')
  const [draftYear, setDraftYear] = useState('')
  const [savingDetails, setSavingDetails] = useState(false)
  const [detailsError, setDetailsError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) {
      return
    }

    const fallbackProfile: UserProfileData = {
      ...emptyProfile,
      displayName: user.displayName || '',
      email: user.email || '',
    }

    getUserProfile(user.uid)
      .then((loaded) => {
        setProfile(loaded ?? fallbackProfile)
      })
      .catch(() => {
        setProfile(fallbackProfile)
      })

    let active = true
    getUserCertificates(user.uid)
      .then((records) => {
        if (!active) return
        setCertificates(
          records.map((rec) => ({
            id: rec.id,
            fileKey: rec.fileKey,
            contentType: rec.contentType,
            title: rec.title,
          })),
        )
      })
      .catch(() => {
        if (active) setCertificates([])
      })
      .finally(() => {
        if (active) setCertificatesLoading(false)
      })

    Promise.all([getUserSubmissions(user.uid), getCompetitionsFromFirestore()])
      .then(([submissions, comps]) => {
        if (!active) return
        const categoryById = new Map<string, string>(
          comps.map((c) => [String(c.id), c.category]),
        )
        setChallenges(
          submissions.map((sub) => ({
            id: sub.id,
            competitionTitle: sub.competitionTitle || `Competition #${sub.competitionId}`,
            category: categoryById.get(String(sub.competitionId)) ?? 'Competition Entry',
            date: sub.createdAtLabel,
            fileKey: sub.fileKey,
            contentType: sub.contentType,
            fileName: sub.fileName,
          })),
        )
      })
      .catch(() => {
        if (active) setChallenges([])
      })
      .finally(() => {
        if (active) setChallengesLoading(false)
      })
    return () => {
      active = false
    }
  }, [user])

  const activeProfile = user ? profile : emptyProfile
  const activeCertificates = user ? certificates : []
  const activeChallenges = user ? challenges : []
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

  const handleSignOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOutUser()
      setProfile(emptyProfile)
      setCertificates([])
      setChallenges([])
      navigate('/', { replace: true })
    } finally {
      setSigningOut(false)
    }
  }

  const startEditingDetails = () => {
    setDraftName(activeProfile.displayName)
    setDraftCollege(activeProfile.college)
    setDraftStream(activeProfile.stream)
    setDraftYear(activeProfile.year)
    setDetailsError(null)
    setIsEditingDetails(true)
  }

  const handleSaveDetails = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user || savingDetails) return
    setSavingDetails(true)
    setDetailsError(null)
    try {
      const nextName = draftName.trim()
      const nextCollege = draftCollege.trim()
      const nextStream = draftStream.trim()
      const nextYear = draftYear.trim()
      await updatePersonalDetails(user.uid, {
        displayName: nextName,
        college: nextCollege,
        stream: nextStream,
        year: nextYear,
        email: activeProfile.email || user.email || '',
      })
      setProfile((prev) => ({
        ...prev,
        displayName: nextName,
        college: nextCollege,
        stream: nextStream,
        year: nextYear,
        email: prev.email || user.email || '',
      }))
      setIsEditingDetails(false)
    } catch (error) {
      setDetailsError(
        error instanceof Error ? error.message : 'Failed to update personal details.',
      )
    } finally {
      setSavingDetails(false)
    }
  }

  return (
    <div className='acc-window'>
      <div className='header-wrap'>
        <div className='header'>
          <div className='header-photo'>
            {activeProfile.headerFileKey && (
              <SignedFileViewer
                fileKey={activeProfile.headerFileKey}
                contentType={activeProfile.headerContentType}
                fileName='Cover banner'
              />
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
                fileName={activeProfile.displayName || 'Profile picture'}
              />
            ) : user?.photoURL ? (
              <img src={user.photoURL} alt={activeProfile.displayName || 'Profile picture'} />
            ) : (
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                <svg
                  width='34'
                  height='34'
                  viewBox='0 0 24 24'
                  fill='none'
                  stroke='currentColor'
                  strokeWidth='1.75'
                  strokeLinecap='round'
                  strokeLinejoin='round'
                  aria-hidden='true'
                >
                  <path d='M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2' />
                  <circle cx='12' cy='7' r='4' />
                </svg>
              </div>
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
        <h1>{activeProfile.displayName || user?.email || 'Account'}</h1>
        {activeProfile.bio && <h3>{activeProfile.bio}</h3>}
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
          <div className='acc-details-header'>
            <h4 className='section-heading'>PERSONAL DETAILS</h4>
            {user && !isEditingDetails && (
              <button
                type='button'
                className='acc-edit-btn'
                onClick={startEditingDetails}
              >
                Edit
              </button>
            )}
          </div>
          {isEditingDetails ? (
            <form className='acc-details-form' onSubmit={handleSaveDetails}>
              <table>
                <tbody>
                  <tr>
                    <td>NAME</td>
                    <td>
                      <input
                        type='text'
                        className='acc-details-input'
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        placeholder='Your full name'
                        required
                      />
                    </td>
                  </tr>
                  <tr>
                    <td>COLLEGE</td>
                    <td>
                      <input
                        type='text'
                        className='acc-details-input'
                        value={draftCollege}
                        onChange={(e) => setDraftCollege(e.target.value)}
                        placeholder='Your college'
                      />
                    </td>
                  </tr>
                  <tr>
                    <td>STREAM</td>
                    <td>
                      <input
                        type='text'
                        className='acc-details-input'
                        value={draftStream}
                        onChange={(e) => setDraftStream(e.target.value)}
                        placeholder='Your stream / department'
                      />
                    </td>
                  </tr>
                  <tr>
                    <td>YEAR</td>
                    <td>
                      <input
                        type='text'
                        className='acc-details-input'
                        value={draftYear}
                        onChange={(e) => setDraftYear(e.target.value)}
                        placeholder='e.g. 1st Year, 2nd Year, 3rd Year, 4th Year'
                      />
                    </td>
                  </tr>
                  <tr>
                    <td>E-MAIL</td>
                    <td>{activeProfile.email || user?.email || '—'}</td>
                  </tr>
                  {(userRole === 'admin' || userRole === 'owner') && (
                    <tr>
                      <td>ROLE</td>
                      <td>{userRole === 'owner' ? 'Owner (Admin)' : 'Admin'}</td>
                    </tr>
                  )}
                </tbody>
              </table>
              {detailsError && (
                <p role='alert' style={{ color: '#dc2626', fontSize: '0.84rem', marginTop: '8px' }}>
                  {detailsError}
                </p>
              )}
              <div className='acc-details-actions'>
                <button
                  type='button'
                  className='acc-cancel-btn'
                  disabled={savingDetails}
                  onClick={() => {
                    setIsEditingDetails(false)
                    setDetailsError(null)
                  }}
                >
                  Cancel
                </button>
                <button type='submit' className='acc-save-btn' disabled={savingDetails}>
                  {savingDetails ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          ) : (
            <table>
              <tbody>
                <tr>
                  <td>NAME</td>
                  <td>{activeProfile.displayName || '—'}</td>
                </tr>
                <tr>
                  <td>COLLEGE</td>
                  <td>{activeProfile.college || '—'}</td>
                </tr>
                <tr>
                  <td>STREAM</td>
                  <td>{activeProfile.stream || '—'}</td>
                </tr>
                <tr>
                  <td>YEAR</td>
                  <td>{activeProfile.year || '—'}</td>
                </tr>
                <tr>
                  <td>E-MAIL</td>
                  <td>{activeProfile.email || user?.email || '—'}</td>
                </tr>
                {(userRole === 'admin' || userRole === 'owner') && (
                  <tr>
                    <td>ROLE</td>
                    <td>{userRole === 'owner' ? 'Owner (Admin)' : 'Admin'}</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        <div className='certificates'>
          <h4 className='section-heading my_certificates'>MY CERTIFICATES</h4>
          {user && certificatesLoading ? (
            <LoadingSpinner size='md' label='Loading certificates...' />
          ) : visibleCertificates.length === 0 ? (
            <div className='acc-empty-state'>NO CERTIFICATE ISSUED</div>
          ) : (
            <div className='pics' data-count={visibleCertificates.length}>
              {visibleCertificates.map((cert) => (
                <div className='certificate-card' key={cert.id}>
                  <SignedFileViewer
                    fileKey={cert.fileKey}
                    contentType={cert.contentType}
                    fileName={cert.title}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className='posts-section'>
        <h4 className='posts-heading'>CHALLENGES YOU PARTICIPATED</h4>
        {user && challengesLoading ? (
          <LoadingSpinner size='md' label='Loading challenges...' />
        ) : activeChallenges.length === 0 ? (
          <div className='acc-empty-state'>No challenges participated yet.</div>
        ) : (
          <div className='posts-grid'>
            {activeChallenges.map((item) => (
              <div className='post-card' key={item.id}>
                <div className='post-image'>
                  <SignedFileViewer
                    fileKey={item.fileKey}
                    contentType={item.contentType}
                    fileName={item.fileName || item.competitionTitle}
                  />
                </div>
                <div className='post-details'>
                  <p>
                    <span className='post-label'>Event :</span> {item.competitionTitle}
                  </p>
                  <p>
                    <span className='post-label'>Category :</span> {item.category}
                  </p>
                  <p>
                    <span className='post-label'>Date :</span> {item.date}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {user && (
        <div className='acc-signout-section'>
          <button
            type='button'
            className='acc-signout-btn'
            disabled={signingOut}
            onClick={() => void handleSignOut()}
          >
            {signingOut ? 'Signing Out...' : 'Sign Out'}
          </button>
        </div>
      )}
    </div>
  )
}

export default Account
