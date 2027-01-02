import { useEffect, useState, type ChangeEvent, type CSSProperties, type SubmitEvent } from 'react'
import { Link } from 'react-router-dom'
import * as XLSX from 'xlsx'
import './comp.css'
import { LoadingSpinner } from '../../components/LoadingSpinner'
import { SignedFileViewer } from '../../components/SignedFileViewer'
import { useAuthRole } from '../../hooks/useAuthRole'
import {
  createCompetitionEvent,
  deleteCompetitionEvent,
  getCompetitionsFromFirestore,
  getCompetitionSubmissionsForModeration,
  getContestSubmissionCounts,
  getMissingProfileFields,
  getUserProfile,
  getUserSubmissions,
  hasExistingSubmission,
  isFirebaseConfigured,
  moderateSubmission,
  saveCompetitionSubmissionMetadata,
  signInWithGoogle,
  updateCompetitionDeadline,
  type CompetitionSubmissionRecord,
  type UserProfileData,
} from '../../lib/firebase'
import {
  formatUploadError,
  UploadConflictError,
  uploadFileToB2,
  validateUploadFileAsync,
} from '../../lib/storageApi'

interface Competition {
  id: string
  title: string
  theme: string
  category: string
  status: 'Live' | 'Upcoming' | 'Past'
  startDate: string
  endDate: string
  startTimestampMs?: number
  endTimestampMs?: number
  imageFileKey: string
  imageContentType: string
}

function parseDateMs(dateStr: string, endOfDay: boolean): number {
  const parsed = new Date(dateStr)
  if (Number.isNaN(parsed.getTime())) return 0
  if (endOfDay) {
    parsed.setHours(23, 59, 59, 999)
  } else {
    parsed.setHours(0, 0, 0, 0)
  }
  return parsed.getTime()
}

function formatDisplayDate(dateStr: string): string {
  const parsed = new Date(dateStr)
  if (Number.isNaN(parsed.getTime())) return dateStr
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function getComputedCompetitionStatus(
  comp: Competition,
  now: number,
): 'Live' | 'Upcoming' | 'Past' {
  const startMs = comp.startTimestampMs || parseDateMs(comp.startDate, false)
  const endMs = comp.endTimestampMs || parseDateMs(comp.endDate, true)
  if (endMs > 0 && now > endMs) {
    return 'Past'
  }
  return startMs <= now && (endMs === 0 || now <= endMs) ? 'Live' : 'Upcoming'
}

function useVisibleLiveCards(): number {
  const [count, setCount] = useState(() => {
    if (typeof window === 'undefined') return 4
    if (window.innerWidth <= 600) return 1
    if (window.innerWidth <= 1024) return 2
    return 4
  })

  useEffect(() => {
    const update = () => {
      if (window.innerWidth <= 600) setCount(1)
      else if (window.innerWidth <= 1024) setCount(2)
      else setCount(4)
    }
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  return count
}

function Competitions() {
  const { user, isOwner, canModerate: isModerator } = useAuthRole()
  const [startIndex, setStartIndex] = useState(0)
  const [selectedCompetition, setSelectedCompetition] = useState<Competition | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [photograph, setPhotograph] = useState<File | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isValidatingFile, setIsValidatingFile] = useState(false)
  const [signingIn, setSigningIn] = useState(false)
  const [authNotice, setAuthNotice] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [submittedCompetitionIds, setSubmittedCompetitionIds] = useState<Set<string>>(new Set())
  const [contestCounts, setContestCounts] = useState<Record<string, number>>({})
  const [competitions, setCompetitions] = useState<Competition[]>([])
  const [competitionsLoading, setCompetitionsLoading] = useState(true)
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const [showCreateModal, setShowCreateModal] = useState(false)
  const [createTitle, setCreateTitle] = useState('')
  const [createTheme, setCreateTheme] = useState('')
  const [createCategory, setCreateCategory] = useState('Photography')
  const [createStartDate, setCreateStartDate] = useState('')
  const [createEndDate, setCreateEndDate] = useState('')
  const [createImageFile, setCreateImageFile] = useState<File | null>(null)
  const [creatingEvent, setCreatingEvent] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const [editingDeadlineComp, setEditingDeadlineComp] = useState<Competition | null>(null)
  const [editDeadlineValue, setEditDeadlineValue] = useState('')
  const [savingDeadline, setSavingDeadline] = useState(false)
  const [editDeadlineError, setEditDeadlineError] = useState<string | null>(null)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const [moderatingComp, setModeratingComp] = useState<Competition | null>(null)
  const [modSubmissions, setModSubmissions] = useState<CompetitionSubmissionRecord[]>([])
  const [modIndex, setModIndex] = useState(0)
  const [modLoading, setModLoading] = useState(false)
  const [modSaving, setModSaving] = useState(false)
  const [modError, setModError] = useState<string | null>(null)
  const [showApprovedListModal, setShowApprovedListModal] = useState(false)
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null)
  const [profileLoaded, setProfileLoaded] = useState(false)
  const visibleLiveCards = useVisibleLiveCards()

  const loadCompetitions = async () => {
    const records = await getCompetitionsFromFirestore()
    setCompetitions(
      records.map((rec) => ({
        id: rec.id,
        title: rec.title,
        theme: rec.theme,
        category: rec.category,
        status: 'Live',
        startDate: rec.startDate,
        endDate: rec.endDate,
        startTimestampMs: rec.startTimestampMs,
        endTimestampMs: rec.endTimestampMs,
        imageFileKey: rec.imageFileKey,
        imageContentType: rec.imageContentType,
      })),
    )
  }

  useEffect(() => {
    let active = true
    void getContestSubmissionCounts().then((counts) => {
      if (active) setContestCounts(counts)
    })
    void getCompetitionsFromFirestore()
      .then((records) => {
        if (!active) return
        setCompetitions(
          records.map((rec) => ({
            id: rec.id,
            title: rec.title,
            theme: rec.theme,
            category: rec.category,
            status: 'Live',
            startDate: rec.startDate,
            endDate: rec.endDate,
            startTimestampMs: rec.startTimestampMs,
            endTimestampMs: rec.endTimestampMs,
            imageFileKey: rec.imageFileKey,
            imageContentType: rec.imageContentType,
          })),
        )
      })
      .finally(() => {
        if (active) setCompetitionsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4500)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!user) {
      return
    }
    let active = true
    void getUserProfile(user.uid)
      .then((loaded) => {
        if (active) {
          setUserProfile(loaded)
          setProfileLoaded(true)
        }
      })
      .catch(() => {
        if (active) {
          setUserProfile(null)
          setProfileLoaded(true)
        }
      })
    getUserSubmissions(user.uid)
      .then((records) => {
        if (active) {
          setSubmittedCompetitionIds(
            new Set(records.map((rec) => String(rec.competitionId))),
          )
        }
      })
      .catch(() => {
        // ignore if Firestore rules or indexes are not yet deployed
      })
    return () => {
      active = false
    }
  }, [user])

  const activeUpcomingAndLive: Competition[] = []
  const pastCompetitionsList: Competition[] = []

  for (const comp of competitions) {
    const computedStatus = getComputedCompetitionStatus(comp, nowMs)
    if (computedStatus === 'Past') {
      pastCompetitionsList.push({ ...comp, status: 'Past' })
    } else {
      activeUpcomingAndLive.push({ ...comp, status: computedStatus })
    }
  }

  const maxStartIndex = Math.max(0, activeUpcomingAndLive.length - visibleLiveCards)
  const safeStartIndex = Math.min(maxStartIndex, startIndex)

  const closeModal = () => {
    if (isSubmitting) return
    setSelectedCompetition(null)
    setName('')
    setPhone('')
    setPhotograph(null)
    setUploadError(null)
  }

  useEffect(() => {
    if (!selectedCompetition) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeModal()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedCompetition])

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const inputEl = event.target
    const file = inputEl.files?.[0] ?? null
    if (!file) {
      setPhotograph(null)
      setUploadError(null)
      return
    }
    setIsValidatingFile(true)
    setUploadError(null)
    try {
      const validationError = await validateUploadFileAsync(file)
      if (validationError) {
        setPhotograph(null)
        setUploadError(validationError)
        inputEl.value = ''
        return
      }
      setUploadError(null)
      setPhotograph(file)
    } finally {
      setIsValidatingFile(false)
    }
  }

  const handleGoogleSignIn = async () => {
    if (signingIn) return
    setSigningIn(true)
    setAuthNotice(null)
    try {
      const signedInUser = await signInWithGoogle()
      if (!signedInUser) {
        setAuthNotice('Redirecting to Google Sign-In...')
      }
    } catch (error) {
      setAuthNotice(error instanceof Error ? error.message : 'Google Sign-In failed.')
    } finally {
      setSigningIn(false)
    }
  }

  const openModerationModal = async (comp: Competition) => {
    setModeratingComp(comp)
    setModSubmissions([])
    setModIndex(0)
    setModError(null)
    setModLoading(true)
    try {
      const list = await getCompetitionSubmissionsForModeration(comp.id)
      setModSubmissions(list)
    } catch (error) {
      setModError(error instanceof Error ? error.message : 'Failed to load submissions.')
    } finally {
      setModLoading(false)
    }
  }

  const handleModerateDecision = async (decision: 'approved' | 'rejected') => {
    const current = modSubmissions[modIndex]
    if (!current || !user) return
    setModSaving(true)
    setModError(null)
    try {
      await moderateSubmission(current.id, decision, user.uid)
      setModSubmissions((prev) =>
        prev.map((item, idx) =>
          idx === modIndex ? { ...item, status: decision, reviewedBy: user.uid } : item,
        ),
      )
    } catch (error) {
      setModError(error instanceof Error ? error.message : 'Failed to save moderation decision.')
    } finally {
      setModSaving(false)
    }
  }

  const handleCreateImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const inputEl = event.target
    const file = inputEl.files?.[0] ?? null
    if (!file) {
      setCreateImageFile(null)
      return
    }
    const validationError = await validateUploadFileAsync(file)
    if (validationError) {
      setCreateError(validationError)
      setCreateImageFile(null)
      inputEl.value = ''
      return
    }
    setCreateError(null)
    setCreateImageFile(file)
  }

  const handleCreateCompetition = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user || !isModerator) return
    if (!createImageFile) {
      setCreateError('Please select a cover image.')
      return
    }

    const startMs = parseDateMs(createStartDate, false)
    const endMs = new Date(createEndDate).getTime()
    if (!startMs || Number.isNaN(endMs) || endMs <= startMs) {
      setCreateError('Deadline must be after the start date.')
      return
    }

    setCreatingEvent(true)
    setCreateError(null)

    try {
      const { key } = await uploadFileToB2(createImageFile, { purpose: 'event-cover' })
      let created
      try {
        created = await createCompetitionEvent({
          title: createTitle.trim(),
          theme: createTheme.trim(),
          category: createCategory.trim(),
          startDate: formatDisplayDate(createStartDate),
          endDate: formatDisplayDate(createEndDate),
          startTimestampMs: startMs,
          endTimestampMs: endMs,
          imageFileKey: key,
          imageContentType: createImageFile.type,
          createdBy: user.uid,
        })
      } catch (firestoreErr) {
        const msg =
          firestoreErr instanceof Error
            ? firestoreErr.message
            : 'Failed to save event to Firestore.'
        throw new Error(`[firestore-write] ${msg}`, { cause: firestoreErr })
      }

      setCompetitions((prev) => [
        {
          id: created.id,
          title: created.title,
          theme: created.theme,
          category: created.category,
          status: 'Live',
          startDate: created.startDate,
          endDate: created.endDate,
          startTimestampMs: created.startTimestampMs,
          endTimestampMs: created.endTimestampMs,
          imageFileKey: created.imageFileKey,
          imageContentType: created.imageContentType,
        },
        ...prev,
      ])

      setShowCreateModal(false)
      setCreateTitle('')
      setCreateTheme('')
      setCreateCategory('Photography')
      setCreateStartDate('')
      setCreateEndDate('')
      setCreateImageFile(null)
      setToast({ type: 'success', message: 'Competition event created.' })
    } catch (error) {
      setCreateError(formatUploadError(error, 'Failed to create event.'))
    } finally {
      setCreatingEvent(false)
    }
  }

  const openEditDeadlineModal = (comp: Competition) => {
    setEditingDeadlineComp(comp)
    setEditDeadlineError(null)
    const endMs = comp.endTimestampMs || parseDateMs(comp.endDate, true)
    if (endMs > 0) {
      const d = new Date(endMs)
      const pad = (n: number) => String(n).padStart(2, '0')
      const localIso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
      setEditDeadlineValue(localIso)
    } else {
      setEditDeadlineValue('')
    }
  }

  const handleSaveDeadline = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingDeadlineComp || typeof editingDeadlineComp.id !== 'string') return

    const newEndMs = new Date(editDeadlineValue).getTime()
    if (Number.isNaN(newEndMs) || newEndMs <= 0) {
      setEditDeadlineError('Please enter a valid deadline date and time.')
      return
    }

    setSavingDeadline(true)
    setEditDeadlineError(null)
    const formattedEndDate = formatDisplayDate(editDeadlineValue)

    try {
      await updateCompetitionDeadline({
        competitionId: editingDeadlineComp.id,
        endDate: formattedEndDate,
        endTimestampMs: newEndMs,
      })

      setCompetitions((prev) =>
        prev.map((item) =>
          item.id === editingDeadlineComp.id
            ? { ...item, endDate: formattedEndDate, endTimestampMs: newEndMs }
            : item,
        ),
      )
      setEditingDeadlineComp(null)
      setToast({ type: 'success', message: 'Competition deadline updated.' })
    } catch (error) {
      setEditDeadlineError(
        error instanceof Error ? error.message : 'Failed to update deadline.',
      )
    } finally {
      setSavingDeadline(false)
    }
  }

  const handleDeleteCompetition = async (comp: Competition) => {
    if (!isOwner || comp.status === 'Past' || deletingEventId !== null) return
    const confirmed = window.confirm(
      `Delete "${comp.title}"? This will permanently remove the event and all associated submissions/files.`,
    )
    if (!confirmed) return

    setDeletingEventId(comp.id)
    try {
      await deleteCompetitionEvent(comp.id)
      await Promise.all([loadCompetitions(), getContestSubmissionCounts().then(setContestCounts)])
      setSubmittedCompetitionIds((prev) => {
        const next = new Set(prev)
        next.delete(comp.id)
        return next
      })
      setToast({ type: 'success', message: `Deleted "${comp.title}".` })
    } catch (error) {
      setToast({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to delete event.',
      })
    } finally {
      setDeletingEventId(null)
    }
  }

  const missingProfileFields =
    user && profileLoaded ? getMissingProfileFields(userProfile) : []

  const handleDownloadApprovedExcel = (
    eventTitle: string,
    approvedRows: CompetitionSubmissionRecord[],
  ) => {
    if (!isOwner || approvedRows.length === 0) return

    const rows = approvedRows.map((item, idx) => ({
      'SL No.': idx + 1,
      Name: item.participantName || item.name || '',
      Email: item.email || item.accountEmail || '',
      College: item.college || '',
      Stream: item.stream || '',
      Year: item.year || '',
    }))

    const headers = ['SL No.', 'Name', 'Email', 'College', 'Stream', 'Year'] as const
    const worksheet = XLSX.utils.json_to_sheet(rows, { header: [...headers] })
    worksheet['!cols'] = headers.map((header) => {
      const maxCellLen = rows.reduce((max, row) => {
        const val = String(row[header] ?? '')
        return Math.max(max, val.length)
      }, header.length)
      return { wch: Math.min(48, maxCellLen + 3) }
    })

    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Approved List')

    const slug =
      eventTitle
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'competition'

    XLSX.writeFile(workbook, `${slug}-approved-list.xlsx`)
  }

  const openCompetitionModal = (comp: Competition) => {
    const liveStatus = getComputedCompetitionStatus(comp, nowMs)
    if (liveStatus !== 'Live') {
      return
    }
    if (isFirebaseConfigured() && !user) {
      setAuthNotice('Please sign in with Google before submitting an entry.')
      void handleGoogleSignIn()
      return
    }
    if (isFirebaseConfigured() && user && missingProfileFields.length > 0) {
      setToast({
        type: 'error',
        message: `Complete your profile (${missingProfileFields.join(', ')}) on /account before participating.`,
      })
      return
    }
    setSelectedCompetition(comp)
  }

  const activeSubmittedIds = user ? submittedCompetitionIds : new Set<string>()
  const isSelectedAlreadySubmitted = selectedCompetition
    ? activeSubmittedIds.has(String(selectedCompetition.id))
    : false

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedCompetition || !photograph) {
      setUploadError('Please select a valid image or PDF file.')
      return
    }

    if (isFirebaseConfigured() && !user) {
      setUploadError('Please sign in with Google before submitting.')
      return
    }

    if (isFirebaseConfigured() && user && missingProfileFields.length > 0) {
      setUploadError(
        `Complete your profile (${missingProfileFields.join(', ')}) before participating.`,
      )
      return
    }

    if (isSelectedAlreadySubmitted) {
      setUploadError(
        'Already submitted for this contest (এই প্রতিযোগিতায় ইতিমধ্যেই জমা দেওয়া হয়েছে).',
      )
      return
    }

    setIsSubmitting(true)
    setUploadError(null)

    try {
      if (user && isFirebaseConfigured()) {
        try {
          const alreadyExists = await hasExistingSubmission(
            user.uid,
            selectedCompetition.id,
          )
          if (alreadyExists) {
            setSubmittedCompetitionIds((prev) =>
              new Set(prev).add(String(selectedCompetition.id)),
            )
            setUploadError(
              'Already submitted for this contest (এই প্রতিযোগিতায় ইতিমধ্যেই জমা দেওয়া হয়েছে).',
            )
            return
          }
        } catch (checkErr) {
          if (import.meta.env.DEV) {
            console.warn('Pre-upload duplicate check skipped:', checkErr)
          }
        }
      }

      const { key } = await uploadFileToB2(photograph, {
        competitionId: selectedCompetition.id,
        purpose: 'submission',
      })

      try {
        await saveCompetitionSubmissionMetadata({
          competitionId: selectedCompetition.id,
          competitionTitle: selectedCompetition.title,
          name: name.trim(),
          phone: phone.trim(),
          college: userProfile?.college,
          stream: userProfile?.stream,
          year: userProfile?.year,
          fileKey: key,
          fileName: photograph.name,
          contentType: photograph.type,
          fileSize: photograph.size,
        })
      } catch (firestoreErr) {
        const code =
          firestoreErr && typeof firestoreErr === 'object' && 'code' in firestoreErr
            ? String(firestoreErr.code)
            : ''
        if (code === 'permission-denied') {
          throw firestoreErr
        }
        const msg =
          firestoreErr instanceof Error
            ? firestoreErr.message
            : 'Failed to save submission.'
        throw new Error(`[firestore-write] ${msg}`, { cause: firestoreErr })
      }

      setSubmittedCompetitionIds((prev) =>
        new Set(prev).add(String(selectedCompetition.id)),
      )

      setSelectedCompetition(null)
      setName('')
      setPhone('')
      setPhotograph(null)
      setToast({
        type: 'success',
        message: 'Your submission has been uploaded and recorded.',
      })
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
      if (error instanceof UploadConflictError || code === 'permission-denied') {
        setSubmittedCompetitionIds((prev) =>
          new Set(prev).add(String(selectedCompetition.id)),
        )
        setUploadError(
          'Already submitted for this contest (এই প্রতিযোগিতায় ইতিমধ্যেই জমা দেওয়া হয়েছে).',
        )
        return
      }
      setUploadError(formatUploadError(error, 'Upload failed. Please try again.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className='comp-window'>
      {toast && (
        <div
          className={`comp-toast comp-toast-${toast.type}`}
          role={toast.type === 'error' ? 'alert' : 'status'}
        >
          <span>{toast.message}</span>
          <button
            type='button'
            className='comp-toast-close'
            aria-label='Dismiss notification'
            onClick={() => setToast(null)}
          >
            &times;
          </button>
          {isFirebaseConfigured() && user && profileLoaded && missingProfileFields.length > 0 && (
          <div className='comp-profile-gate'>
            <p className='comp-file-error' role='alert'>
              Complete your profile ({missingProfileFields.join(', ')}) before participating.
            </p>
            <Link to='/account' className='comp-moderate-btn' style={{ textDecoration: 'none' }}>
              Complete Profile on Account
            </Link>
          </div>
        )}
      </div>
      )}
      <div className='comp-banner'>
        <h1><u>Participate Now !</u></h1>
        {isFirebaseConfigured() && !user && (
          <div style={{ marginTop: '12px', display: 'grid', gap: '8px', justifyItems: 'center' }}>
            <p className='comp-file-hint'>
              Sign in with Google before participating in a competition.
            </p>
            <button
              type='button'
              className='comp-submit-btn'
              disabled={signingIn}
              onClick={() => void handleGoogleSignIn()}
            >
              {signingIn ? 'Signing in...' : 'Sign in with Google'}
            </button>
            {authNotice && (
              <p className='comp-file-error' role='status'>{authNotice}</p>
            )}
          </div>
        )}
      </div>

      <section className='comp-section'>
        <div className='comp-section-header'>
          <h2 className='comp-section-heading'>UPCOMING &amp; LIVE COMPETITIONS</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            {isModerator && (
              <button
                type='button'
                className='comp-moderate-btn'
                onClick={() => setShowCreateModal(true)}
              >
                + Create Event
              </button>
            )}
            <span className='comp-section-count'>
              Showing {activeUpcomingAndLive.length === 0 ? 0 : safeStartIndex + 1}–
              {Math.min(activeUpcomingAndLive.length, safeStartIndex + visibleLiveCards)} of{' '}
              {activeUpcomingAndLive.length}
            </span>
          </div>
        </div>

        {competitionsLoading ? (
          <LoadingSpinner size='lg' label='Loading competitions...' />
        ) : activeUpcomingAndLive.length === 0 ? (
          <p className='comp-upcoming-hint'>No upcoming or live competitions right now.</p>
        ) : (
          <div className='comp-carousel'>
          <button
            type='button'
            className='comp-nav-btn'
            aria-label='Previous competitions'
            disabled={safeStartIndex === 0}
            onClick={() => setStartIndex((prev) => Math.max(0, Math.min(maxStartIndex, prev) - 1))}
          >
            &lt;
          </button>

          <div className='comp-slider-viewport'>
            <div
              className='comp-slider-track'
              style={{ '--slide-index': safeStartIndex } as CSSProperties}
            >
              {activeUpcomingAndLive.map((comp) => {
                const isLive = comp.status === 'Live'
                return (
                  <div
                    className={
                      isLive
                        ? 'comp-card comp-card-interactive comp-slide-card'
                        : 'comp-card comp-card-upcoming comp-slide-card'
                    }
                    key={comp.id}
                    role={isLive ? 'button' : undefined}
                    tabIndex={isLive ? 0 : undefined}
                    onClick={isLive ? () => openCompetitionModal(comp) : undefined}
                    onKeyDown={
                      isLive
                        ? (event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault()
                              openCompetitionModal(comp)
                            }
                          }
                        : undefined
                    }
                  >
                    <div className='comp-card-image'>
                      {isOwner && (
                        <button
                          type='button'
                          className='comp-delete-btn'
                          aria-label={`Delete ${comp.title}`}
                          title={`Delete ${comp.title}`}
                          disabled={deletingEventId === comp.id}
                          onClick={(event) => {
                            event.stopPropagation()
                            void handleDeleteCompetition(comp)
                          }}
                        >
                          {deletingEventId === comp.id ? '…' : '-'}
                        </button>
                      )}
                      <SignedFileViewer
                        fileKey={comp.imageFileKey}
                        contentType={comp.imageContentType}
                        fileName={comp.title}
                      />
                      <span className={`comp-badge comp-badge-${comp.status.toLowerCase()}`}>
                        {comp.status}
                      </span>
                    </div>
                    <div className='comp-card-body'>
                      <h3 className='comp-card-title'>{comp.title}</h3>
                      <p><span className='comp-label'>Theme :</span> {comp.theme}</p>
                      <p><span className='comp-label'>Category :</span> {comp.category}</p>
                      <p><span className='comp-label'>Start Date :</span> {comp.startDate}</p>
                      <p><span className='comp-label'>End Date :</span> {comp.endDate}</p>
                      {isLive ? (
                        <span className='comp-participate-hint'>
                          {activeSubmittedIds.has(String(comp.id))
                            ? 'Already Submitted / ইতিমধ্যেই জমা দেওয়া হয়েছে'
                            : 'Click to Submit Entry'}
                        </span>
                      ) : (
                        <span className='comp-upcoming-hint'>Opens on {comp.startDate}</span>
                      )}
                      {isModerator && (isLive || typeof comp.id === 'string') && (
                        <div
                          className='comp-moderate-actions'
                          style={{ gap: '8px', flexWrap: 'wrap' }}
                          onClick={(event) => event.stopPropagation()}
                        >
                          {isLive && (
                            <button
                              type='button'
                              className='comp-moderate-btn'
                              onClick={(event) => {
                                event.stopPropagation()
                                void openModerationModal(comp)
                              }}
                            >
                              Moderate
                            </button>
                          )}
                          {typeof comp.id === 'string' && (
                            <button
                              type='button'
                              className='comp-moderate-btn'
                              onClick={(event) => {
                                event.stopPropagation()
                                openEditDeadlineModal(comp)
                              }}
                            >
                              Edit Deadline
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <button
            type='button'
            className='comp-nav-btn'
            aria-label='Next competitions'
            disabled={safeStartIndex >= maxStartIndex}
            onClick={() =>
              setStartIndex((prev) => Math.min(maxStartIndex, Math.min(maxStartIndex, prev) + 1))
            }
          >
            &gt;
          </button>
        </div>
        )}
      </section>

      <section className='comp-section'>
        <div className='comp-section-header'>
          <h2 className='comp-section-heading'>PAST COMPETITIONS</h2>
        </div>
        {competitionsLoading ? (
          <LoadingSpinner size='lg' label='Loading past competitions...' />
        ) : pastCompetitionsList.length === 0 ? (
          <p className='comp-upcoming-hint'>No past competitions yet.</p>
        ) : (
          <div className='comp-grid comp-grid-participated'>
            {pastCompetitionsList.map((comp) => (
            <div className='comp-card' key={comp.id}>
              <div className='comp-card-image'>
                <SignedFileViewer
                  fileKey={comp.imageFileKey}
                  contentType={comp.imageContentType}
                  fileName={comp.title}
                />
                <span className='comp-badge comp-badge-participated'>Past</span>
              </div>
              <div className='comp-card-body'>
                <h3 className='comp-card-title'>{comp.title}</h3>
                <p><span className='comp-label'>Theme :</span> {comp.theme}</p>
                <p><span className='comp-label'>Category :</span> {comp.category}</p>
                <p><span className='comp-label'>Start Date :</span> {comp.startDate}</p>
                <p><span className='comp-label'>End Date :</span> {comp.endDate}</p>
                <p>
                  <span className='comp-label'>Total Submissions :</span>{' '}
                  {contestCounts[String(comp.id)] ?? 0}
                </p>
                {activeSubmittedIds.has(String(comp.id)) && (
                  <div className='comp-participated-check'>
                    <svg
                      width='16'
                      height='16'
                      viewBox='0 0 24 24'
                      fill='none'
                      stroke='currentColor'
                      strokeWidth='2.5'
                      strokeLinecap='round'
                      strokeLinejoin='round'
                      aria-hidden='true'
                    >
                      <polyline points='20 6 9 17 4 12' />
                    </svg>
                    <span>Participated</span>
                  </div>
                )}
                {isModerator && (
                  <div className='comp-moderate-actions' style={{ gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type='button'
                      className='comp-moderate-btn'
                      onClick={() => void openModerationModal(comp)}
                    >
                      Moderate
                    </button>
                    {typeof comp.id === 'string' && (
                      <button
                        type='button'
                        className='comp-moderate-btn'
                        onClick={() => openEditDeadlineModal(comp)}
                      >
                        Edit Deadline
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          </div>
        )}
      </section>

      {selectedCompetition &&
        getComputedCompetitionStatus(selectedCompetition, nowMs) === 'Live' && (
        <div className='comp-modal-overlay' onClick={closeModal}>
          <div
            className='comp-modal'
            role='dialog'
            aria-modal='true'
            aria-labelledby='comp-modal-title'
            onClick={(event) => event.stopPropagation()}
          >
            <div className='comp-modal-accent' />
            <div className='comp-modal-header'>
              <div className='comp-modal-title-group'>
                <h2 id='comp-modal-title'>{selectedCompetition.title}</h2>
                <p className='comp-modal-subtitle'>
                  Theme: {selectedCompetition.theme} &middot; {selectedCompetition.startDate} – {selectedCompetition.endDate}
                </p>
              </div>
              <button
                type='button'
                className='comp-modal-close'
                aria-label='Close submission form'
                onClick={closeModal}
              >
                <span className='comp-close-plus'>+</span>
              </button>
            </div>

            <form className='comp-gform' onSubmit={handleSubmit}>
              <div className='comp-form-card'>
                <label className='comp-form-label' htmlFor='comp-name'>
                  Name <span className='comp-required'>*</span>
                </label>
                <input
                  id='comp-name'
                  type='text'
                  className='comp-form-input'
                  placeholder='Your full name'
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </div>

              <div className='comp-form-card'>
                <label className='comp-form-label' htmlFor='comp-phone'>
                  Phone Number <span className='comp-required'>*</span>
                </label>
                <input
                  id='comp-phone'
                  type='tel'
                  className='comp-form-input'
                  placeholder='Your phone number'
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  required
                />
              </div>

              <div className='comp-form-card'>
                <label className='comp-form-label' htmlFor='comp-photo'>
                  Photograph or PDF <span className='comp-required'>*</span>
                </label>
                <input
                  id='comp-photo'
                  type='file'
                  accept='image/jpeg,image/png,image/webp,application/pdf'
                  className='comp-form-file'
                  onChange={handlePhotoChange}
                  disabled={isSubmitting || isValidatingFile}
                  required
                />
                <p className='comp-file-hint'>
                  Accepted: JPG, PNG, WebP or PDF (max 2 pages). Maximum file size: 5 MB.
                </p>
                {isValidatingFile && (
                  <p className='comp-file-selected'>Checking file...</p>
                )}
                {photograph && (
                  <p className='comp-file-selected'>Selected: {photograph.name}</p>
                )}
                {uploadError && (
                  <p className='comp-file-error' role='alert'>{uploadError}</p>
                )}
              </div>

              {user && (
                <div className='comp-form-card'>
                  <p className='comp-file-selected'>
                    Signed in as: {user.displayName || user.email}
                  </p>
                </div>
              )}

              {isSelectedAlreadySubmitted && (
                <div className='comp-form-card'>
                  <p className='comp-file-error' role='alert'>
                    Already submitted for this contest (এই প্রতিযোগিতায় ইতিমধ্যেই জমা দেওয়া হয়েছে).
                  </p>
                </div>
              )}

              <div className='comp-form-actions'>
                <button
                  type='submit'
                  className='comp-submit-btn'
                  disabled={
                    isSubmitting ||
                    isValidatingFile ||
                    isSelectedAlreadySubmitted ||
                    Boolean(uploadError)
                  }
                >
                  {isSelectedAlreadySubmitted
                    ? 'Already Submitted'
                    : isSubmitting
                      ? 'Uploading...'
                      : 'Submit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {moderatingComp && (
        <div className='comp-modal-overlay' onClick={() => setModeratingComp(null)}>
          <div
            className='comp-modal comp-mod-modal'
            role='dialog'
            aria-modal='true'
            aria-labelledby='comp-mod-modal-title'
            onClick={(event) => event.stopPropagation()}
          >
            <div className='comp-modal-accent' />
            <div className='comp-modal-header'>
              <div className='comp-modal-title-group'>
                <h2 id='comp-mod-modal-title'>Moderate: {moderatingComp.title}</h2>
                {modSubmissions[modIndex] && (() => {
                  const sub = modSubmissions[modIndex]
                  const participantLabel =
                    sub.participantName ||
                    sub.name ||
                    sub.accountDisplayName ||
                    sub.email ||
                    sub.accountEmail ||
                    'Unknown Participant'
                  const participantEmail = sub.email || sub.accountEmail

                  return (
                    <p className='comp-mod-meta'>
                      <strong>SL No. {modIndex + 1}</strong> of {modSubmissions.length} &middot;{' '}
                      <strong>Participant:</strong> {participantLabel}
                      {participantEmail && (
                        <span style={{ opacity: 0.78 }}> ({participantEmail})</span>
                      )}{' '}
                      &middot;{' '}
                      <span className={`comp-mod-status comp-mod-status-${sub.status}`}>
                        {sub.status.toUpperCase()}
                      </span>
                    </p>
                  )
                })()}
              </div>
              <button
                type='button'
                className='comp-modal-close'
                aria-label='Close moderation window'
                onClick={() => setModeratingComp(null)}
              >
                <span className='comp-close-plus'>+</span>
              </button>
            </div>

            <hr className='comp-mod-divider' />

            <div className='comp-mod-body'>
              {modLoading && <LoadingSpinner size='md' label='Loading submissions...' />}
              {modError && <p className='comp-file-error' role='alert'>{modError}</p>}
              {!modLoading && !modError && modSubmissions.length === 0 && (
                <p>No submissions found for this competition.</p>
              )}
              {!modLoading && modSubmissions[modIndex] && (() => {
                const sub = modSubmissions[modIndex]
                const subMissingFields = getMissingProfileFields({
                  displayName: sub.participantName || sub.name || sub.accountDisplayName || '',
                  college: sub.college ?? '',
                  stream: sub.stream ?? '',
                  year: sub.year ?? '',
                })
                return (
                  <>
                    <div className='comp-mod-preview'>
                      <SignedFileViewer
                        fileKey={sub.fileKey}
                        contentType={sub.contentType}
                        fileName={sub.fileName}
                      />
                    </div>
                    {subMissingFields.length > 0 && (
                      <p className='comp-file-error' role='alert' style={{ marginTop: '10px' }}>
                        Cannot approve: participant is missing profile fields (
                        {subMissingFields.join(', ')}).
                      </p>
                    )}
                  </>
                )
              })()}
            </div>

            {!modLoading && modSubmissions[modIndex] && (() => {
              const sub = modSubmissions[modIndex]
              const subMissingFields = getMissingProfileFields({
                displayName: sub.participantName || sub.name || sub.accountDisplayName || '',
                college: sub.college ?? '',
                stream: sub.stream ?? '',
                year: sub.year ?? '',
              })
              const allModerated =
                modSubmissions.length > 0 &&
                modSubmissions.every(
                  (item) => item.status === 'approved' || item.status === 'rejected',
                )

              return (
                <div className='comp-mod-controls'>
                  <div className='comp-mod-nav'>
                    <button
                      type='button'
                      className='comp-nav-btn'
                      aria-label='Previous submission'
                      disabled={modIndex === 0 || modSaving}
                      onClick={() => setModIndex((prev) => Math.max(0, prev - 1))}
                    >
                      &lt;
                    </button>
                    <button
                      type='button'
                      className='comp-nav-btn'
                      aria-label='Next submission'
                      disabled={modIndex >= modSubmissions.length - 1 || modSaving}
                      onClick={() =>
                        setModIndex((prev) => Math.min(modSubmissions.length - 1, prev + 1))
                      }
                    >
                      &gt;
                    </button>
                    <button
                      type='button'
                      className='comp-approved-list-btn'
                      disabled={!allModerated || modSaving}
                      onClick={() => setShowApprovedListModal(true)}
                    >
                      Approved List
                    </button>
                  </div>

                  <div className='comp-mod-decisions'>
                    <button
                      type='button'
                      className='comp-mod-approve-btn'
                      disabled={modSaving || subMissingFields.length > 0}
                      onClick={() => void handleModerateDecision('approved')}
                    >
                      Approved
                    </button>
                    <button
                      type='button'
                      className='comp-mod-reject-btn'
                      disabled={modSaving}
                      onClick={() => void handleModerateDecision('rejected')}
                    >
                      Not Approved
                    </button>
                  </div>
                </div>
              )
            })()}
          </div>
        </div>
      )}

      {showApprovedListModal && moderatingComp && (
        <div className='comp-modal-overlay' onClick={() => setShowApprovedListModal(false)}>
          <div
            className='comp-modal comp-mod-modal'
            role='dialog'
            aria-modal='true'
            aria-labelledby='comp-approved-list-title'
            onClick={(event) => event.stopPropagation()}
          >
            <div className='comp-modal-accent' />
            <div className='comp-modal-header'>
              <div className='comp-modal-title-group'>
                <h2 id='comp-approved-list-title'>
                  Approved List: {moderatingComp.title}
                </h2>
              </div>
              <button
                type='button'
                className='comp-modal-close'
                aria-label='Close approved list'
                onClick={() => setShowApprovedListModal(false)}
              >
                <span className='comp-close-plus'>+</span>
              </button>
            </div>
            <div className='comp-approved-table-wrap'>
              {(() => {
                const approved = modSubmissions.filter((s) => s.status === 'approved')
                return (
                  <>
                    {approved.length === 0 ? (
                      <p>No submissions were approved for this competition.</p>
                    ) : (
                      <table className='comp-approved-table'>
                        <thead>
                          <tr>
                            <th>SL No.</th>
                            <th>Name</th>
                            <th>Email</th>
                            <th>College</th>
                            <th>Stream</th>
                            <th>Year</th>
                          </tr>
                        </thead>
                        <tbody>
                          {approved.map((item, idx) => (
                            <tr key={item.id}>
                              <td>{idx + 1}</td>
                              <td>{item.participantName || item.name || '—'}</td>
                              <td>{item.email || item.accountEmail || '—'}</td>
                              <td>{item.college || '—'}</td>
                              <td>{item.stream || '—'}</td>
                              <td>{item.year || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    {isOwner && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14px' }}>
                        <button
                          type='button'
                          className='comp-approved-list-btn'
                          disabled={approved.length === 0}
                          onClick={() =>
                            handleDownloadApprovedExcel(moderatingComp.title, approved)
                          }
                        >
                          Download Excel (.xlsx)
                        </button>
                      </div>
                    )}
                  </>
                )
              })()}
            </div>
          </div>
        </div>
      )}

      {showCreateModal && isModerator && (
        <div className='comp-modal-overlay' onClick={() => !creatingEvent && setShowCreateModal(false)}>
          <div
            className='comp-modal'
            role='dialog'
            aria-modal='true'
            aria-labelledby='comp-create-modal-title'
            onClick={(event) => event.stopPropagation()}
          >
            <div className='comp-modal-accent' />
            <div className='comp-modal-header'>
              <div className='comp-modal-title-group'>
                <h2 id='comp-create-modal-title'>Create Competition Event</h2>
              </div>
              <button
                type='button'
                className='comp-modal-close'
                aria-label='Close create event modal'
                onClick={() => !creatingEvent && setShowCreateModal(false)}
              >
                <span className='comp-close-plus'>+</span>
              </button>
            </div>

            <form className='comp-gform' onSubmit={handleCreateCompetition}>
              <div className='comp-form-card'>
                <label className='comp-form-label' htmlFor='create-title'>
                  Title <span className='comp-required'>*</span>
                </label>
                <input
                  id='create-title'
                  type='text'
                  className='comp-form-input'
                  value={createTitle}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  required
                />
              </div>

              <div className='comp-form-card'>
                <label className='comp-form-label' htmlFor='create-theme'>
                  Theme <span className='comp-required'>*</span>
                </label>
                <input
                  id='create-theme'
                  type='text'
                  className='comp-form-input'
                  value={createTheme}
                  onChange={(e) => setCreateTheme(e.target.value)}
                  required
                />
              </div>

              <div className='comp-form-card'>
                <label className='comp-form-label' htmlFor='create-category'>
                  Category <span className='comp-required'>*</span>
                </label>
                <select
                  id='create-category'
                  className='comp-form-input'
                  value={createCategory}
                  onChange={(e) => setCreateCategory(e.target.value)}
                >
                  <option value='Photography'>Photography</option>
                  <option value='Drawing'>Drawing</option>
                  <option value='Literature'>Literature</option>
                </select>
              </div>

              <div className='comp-form-card'>
                <label className='comp-form-label' htmlFor='create-start'>
                  Start Date <span className='comp-required'>*</span>
                </label>
                <input
                  id='create-start'
                  type='date'
                  className='comp-form-input'
                  value={createStartDate}
                  onChange={(e) => setCreateStartDate(e.target.value)}
                  required
                />
              </div>

              <div className='comp-form-card'>
                <label className='comp-form-label' htmlFor='create-end'>
                  Deadline (End Date &amp; Time) <span className='comp-required'>*</span>
                </label>
                <input
                  id='create-end'
                  type='datetime-local'
                  className='comp-form-input'
                  value={createEndDate}
                  onChange={(e) => setCreateEndDate(e.target.value)}
                  required
                />
              </div>

              <div className='comp-form-card'>
                <label className='comp-form-label' htmlFor='create-image'>
                  Cover Image <span className='comp-required'>*</span>
                </label>
                <input
                  id='create-image'
                  type='file'
                  accept='image/jpeg,image/png,image/webp'
                  className='comp-form-file'
                  onChange={handleCreateImageChange}
                  disabled={creatingEvent}
                  required
                />
                {createError && (
                  <p className='comp-file-error' role='alert'>{createError}</p>
                )}
              </div>

              <div className='comp-form-actions'>
                <button type='submit' className='comp-submit-btn' disabled={creatingEvent}>
                  {creatingEvent ? 'Creating...' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingDeadlineComp && isModerator && (
        <div
          className='comp-modal-overlay'
          onClick={() => !savingDeadline && setEditingDeadlineComp(null)}
        >
          <div
            className='comp-modal'
            role='dialog'
            aria-modal='true'
            aria-labelledby='comp-edit-deadline-title'
            onClick={(event) => event.stopPropagation()}
          >
            <div className='comp-modal-accent' />
            <div className='comp-modal-header'>
              <div className='comp-modal-title-group'>
                <h2 id='comp-edit-deadline-title'>
                  Edit Deadline: {editingDeadlineComp.title}
                </h2>
              </div>
              <button
                type='button'
                className='comp-modal-close'
                aria-label='Close edit deadline modal'
                onClick={() => !savingDeadline && setEditingDeadlineComp(null)}
              >
                <span className='comp-close-plus'>+</span>
              </button>
            </div>

            <form className='comp-gform' onSubmit={handleSaveDeadline}>
              <div className='comp-form-card'>
                <label className='comp-form-label' htmlFor='edit-deadline-input'>
                  New Deadline (Date &amp; Time) <span className='comp-required'>*</span>
                </label>
                <input
                  id='edit-deadline-input'
                  type='datetime-local'
                  className='comp-form-input'
                  value={editDeadlineValue}
                  onChange={(e) => setEditDeadlineValue(e.target.value)}
                  disabled={savingDeadline}
                  required
                />
                {editDeadlineError && (
                  <p className='comp-file-error' role='alert'>{editDeadlineError}</p>
                )}
              </div>

              <div className='comp-form-actions'>
                <button type='submit' className='comp-submit-btn' disabled={savingDeadline}>
                  {savingDeadline ? 'Saving...' : 'Save Deadline'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default Competitions
