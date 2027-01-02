import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth'
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  increment,
  initializeFirestore,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
  type Timestamp,
} from 'firebase/firestore'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId,
  )
}

function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) {
    return null
  }
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig)
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp()
  return app ? getAuth(app) : null
}

let cachedDb: Firestore | null = null

export function getFirebaseDb(): Firestore | null {
  if (cachedDb) return cachedDb
  const app = getFirebaseApp()
  if (!app) return null

  try {
    cachedDb = initializeFirestore(app, {
      experimentalForceLongPolling: true,
    })
  } catch {
    cachedDb = getFirestore(app)
  }
  return cachedDb
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  const auth = getFirebaseAuth()
  if (!auth) {
    callback(null)
    return () => {}
  }
  return onAuthStateChanged(auth, callback)
}

function shouldUseRedirectAuth(): boolean {
  if (typeof window === 'undefined' || typeof window.open !== 'function') {
    return true
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  return /Android|iPhone|iPad|iPod|Mobile|FBAN|FBAV|Instagram|Line|WhatsApp/i.test(ua)
}

export async function completeGoogleRedirectSignIn(): Promise<User | null> {
  const auth = getFirebaseAuth()
  if (!auth) return null
  try {
    const result = await getRedirectResult(auth)
    return result?.user ?? null
  } catch {
    return null
  }
}

let signInInFlight: Promise<User | null> | null = null

export async function signInWithGoogle(): Promise<User | null> {
  const auth = getFirebaseAuth()
  if (!auth) {
    throw new Error('Firebase is not configured. Fill in frontend/.env first.')
  }

  if (signInInFlight) {
    return signInInFlight
  }

  const provider = new GoogleAuthProvider()

  signInInFlight = (async () => {
    if (shouldUseRedirectAuth()) {
      await signInWithRedirect(auth, provider)
      return null
    }

    try {
      const result = await signInWithPopup(auth, provider)
      return result.user
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
      const message = error instanceof Error ? error.message : String(error)
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/cancelled-popup-request' ||
        error instanceof TypeError ||
        /window\.open/i.test(message)
      ) {
        await signInWithRedirect(auth, provider)
        return null
      }
      throw error
    }
  })().finally(() => {
    signInInFlight = null
  })

  return signInInFlight
}

export async function signOutUser(): Promise<void> {
  const auth = getFirebaseAuth()
  if (!auth) return
  await signOut(auth)
}

export async function signUpWithEmail(input: {
  name: string
  email: string
  password: string
}): Promise<User> {
  const auth = getFirebaseAuth()
  if (!auth) {
    throw new Error('Firebase is not configured. Fill in frontend/.env first.')
  }
  const credential = await createUserWithEmailAndPassword(
    auth,
    input.email.trim(),
    input.password,
  )
  const trimmedName = input.name.trim()
  if (trimmedName) {
    await updateProfile(credential.user, { displayName: trimmedName })
  }
  await sendEmailVerification(credential.user)
  return credential.user
}

export async function signInWithEmail(input: {
  email: string
  password: string
}): Promise<User> {
  const auth = getFirebaseAuth()
  if (!auth) {
    throw new Error('Firebase is not configured. Fill in frontend/.env first.')
  }
  const credential = await signInWithEmailAndPassword(
    auth,
    input.email.trim(),
    input.password,
  )
  return credential.user
}

export async function resendVerificationEmail(): Promise<void> {
  const auth = getFirebaseAuth()
  if (!auth?.currentUser) {
    throw new Error('No signed-in user found.')
  }
  await sendEmailVerification(auth.currentUser)
}

export async function reloadCurrentUser(): Promise<User | null> {
  const auth = getFirebaseAuth()
  if (!auth?.currentUser) return null
  await auth.currentUser.reload()
  return auth.currentUser
}

export async function getAuthIdToken(): Promise<string | null> {
  const auth = getFirebaseAuth()
  const currentUser = auth?.currentUser
  if (!currentUser) return null
  return currentUser.getIdToken()
}

function formatTimestamp(ts: unknown): string {
  if (ts && typeof ts === 'object' && 'toDate' in ts && typeof (ts as Timestamp).toDate === 'function') {
    return (ts as Timestamp).toDate().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  }
  return 'Just now'
}

// ---------------------------------------------------------------------------
// User Profile (`users/{uid}`)
// ---------------------------------------------------------------------------

export interface UserProfileData {
  displayName: string
  bio: string
  college: string
  stream: string
  year: string
  email: string
  avatarFileKey?: string
  avatarContentType?: string
  headerFileKey?: string
  headerContentType?: string
}

export function getMissingProfileFields(
  profile: Partial<UserProfileData> | null | undefined,
): string[] {
  const missing: string[] = []
  if (!profile?.displayName?.trim()) missing.push('Name')
  if (!profile?.college?.trim()) missing.push('College')
  if (!profile?.stream?.trim()) missing.push('Stream')
  if (!profile?.year?.trim()) missing.push('Year')
  return missing
}

export async function getUserProfile(uid: string): Promise<UserProfileData | null> {
  const db = getFirebaseDb()
  if (!db) return null
  const snap = await getDoc(doc(db, 'users', uid))
  if (!snap.exists()) return null
  const data = snap.data()
  return {
    displayName: String(data.displayName ?? data.name ?? ''),
    bio: String(data.bio ?? ''),
    college: String(data.college ?? ''),
    stream: String(data.stream ?? ''),
    year: String(data.year ?? ''),
    email: String(data.email ?? ''),
    avatarFileKey: data.avatarFileKey ? String(data.avatarFileKey) : undefined,
    avatarContentType: data.avatarContentType ? String(data.avatarContentType) : undefined,
    headerFileKey: data.headerFileKey ? String(data.headerFileKey) : undefined,
    headerContentType: data.headerContentType ? String(data.headerContentType) : undefined,
  }
}

export async function updatePersonalDetails(
  uid: string,
  input: { displayName: string; college: string; stream: string; year: string; email?: string },
): Promise<void> {
  const db = getFirebaseDb()
  if (!db) {
    throw new Error('Firebase is not configured.')
  }
  const trimmedName = input.displayName.trim()
  const payload: Record<string, unknown> = {
    displayName: trimmedName,
    college: input.college.trim(),
    stream: input.stream.trim(),
    year: input.year.trim(),
    userId: uid,
    updatedAt: serverTimestamp(),
  }
  if (input.email) {
    payload.email = input.email.trim()
  }

  await setDoc(doc(db, 'users', uid), payload, { merge: true })

  const auth = getFirebaseAuth()
  if (auth?.currentUser && trimmedName && auth.currentUser.displayName !== trimmedName) {
    await updateProfile(auth.currentUser, { displayName: trimmedName })
  }
}

export async function saveUserProfile(uid: string, profile: UserProfileData): Promise<void> {
  const db = getFirebaseDb()
  if (!db) {
    throw new Error('Firebase is not configured.')
  }
  const cleanPayload: Record<string, unknown> = {
    displayName: profile.displayName ?? '',
    bio: profile.bio ?? '',
    college: profile.college ?? '',
    stream: profile.stream ?? '',
    year: profile.year ?? '',
    email: profile.email ?? '',
    userId: uid,
    updatedAt: serverTimestamp(),
  }
  if (profile.avatarFileKey !== undefined) {
    cleanPayload.avatarFileKey = profile.avatarFileKey
  }
  if (profile.avatarContentType !== undefined) {
    cleanPayload.avatarContentType = profile.avatarContentType
  }
  if (profile.headerFileKey !== undefined) {
    cleanPayload.headerFileKey = profile.headerFileKey
  }
  if (profile.headerContentType !== undefined) {
    cleanPayload.headerContentType = profile.headerContentType
  }

  await setDoc(doc(db, 'users', uid), cleanPayload, { merge: true })
}

// ---------------------------------------------------------------------------
// Certificates (`certificates`)
// ---------------------------------------------------------------------------

export interface UserCertificateRecord {
  id: string
  userId: string
  title: string
  fileKey: string
  contentType: string
  fileName: string
  createdAtLabel: string
}

export async function getUserCertificates(uid: string): Promise<UserCertificateRecord[]> {
  const db = getFirebaseDb()
  if (!db) return []
  const q = query(
    collection(db, 'certificates'),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc'),
  )
  const snap = await getDocs(q)
  return snap.docs.map((docSnap) => {
    const data = docSnap.data()
    return {
      id: docSnap.id,
      userId: String(data.userId ?? uid),
      title: String(data.title ?? 'Certificate'),
      fileKey: String(data.fileKey ?? ''),
      contentType: String(data.contentType ?? ''),
      fileName: String(data.fileName ?? ''),
      createdAtLabel: formatTimestamp(data.createdAt),
    }
  })
}

export async function addUserCertificate(input: {
  userId: string
  title: string
  fileKey: string
  contentType: string
  fileName: string
}): Promise<UserCertificateRecord> {
  const db = getFirebaseDb()
  if (!db) {
    throw new Error('Firebase is not configured.')
  }
  const docRef = await addDoc(collection(db, 'certificates'), {
    ...input,
    createdAt: serverTimestamp(),
  })
  return {
    id: docRef.id,
    ...input,
    createdAtLabel: 'Just now',
  }
}

// ---------------------------------------------------------------------------
// User Posts / Past Works (`posts`)
// ---------------------------------------------------------------------------

export type PostCategory = 'Photography' | 'Drawing' | 'Literature'

export interface UserPostRecord {
  id: string
  userId: string
  category: PostCategory
  fileKey: string
  contentType: string
  fileName: string
  createdAtLabel: string
}

export async function getUserPosts(uid: string): Promise<UserPostRecord[]> {
  const db = getFirebaseDb()
  if (!db) return []
  const q = query(
    collection(db, 'posts'),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc'),
  )
  const snap = await getDocs(q)
  return snap.docs.map((docSnap) => {
    const data = docSnap.data()
    return {
      id: docSnap.id,
      userId: String(data.userId ?? uid),
      category: (data.category as PostCategory) ?? 'Photography',
      fileKey: String(data.fileKey ?? ''),
      contentType: String(data.contentType ?? ''),
      fileName: String(data.fileName ?? ''),
      createdAtLabel: formatTimestamp(data.createdAt),
    }
  })
}

export async function addUserPost(input: {
  userId: string
  category: PostCategory
  fileKey: string
  contentType: string
  fileName: string
}): Promise<UserPostRecord> {
  const db = getFirebaseDb()
  if (!db) {
    throw new Error('Firebase is not configured.')
  }
  const docRef = await addDoc(collection(db, 'posts'), {
    ...input,
    createdAt: serverTimestamp(),
  })
  return {
    id: docRef.id,
    ...input,
    createdAtLabel: 'Just now',
  }
}

// ---------------------------------------------------------------------------
// Competition Submissions (`submissions`)
// ---------------------------------------------------------------------------

export type UserRole = 'owner' | 'admin' | 'user'

export interface RoleRecord {
  uid: string
  email: string
  role: UserRole
  updatedAtLabel: string
}

export function isOwnerUser(user: User | null): boolean {
  if (!user) return false
  const ownerUid = import.meta.env.VITE_OWNER_UID?.trim()
  const ownerEmail = import.meta.env.VITE_OWNER_EMAIL?.trim().toLowerCase()
  if (ownerUid && user.uid === ownerUid) return true
  if (ownerEmail && user.email && user.email.toLowerCase() === ownerEmail) return true
  return false
}

export async function getUserRole(user: User | null): Promise<UserRole> {
  if (!user) return 'user'
  if (isOwnerUser(user)) return 'owner'

  const db = getFirebaseDb()
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'roles', user.uid))
      if (snap.exists()) {
        const role = snap.data().role
        if (role === 'owner' || role === 'admin') {
          return role
        }
      }
    } catch {
      // fall through to backend check
    }
  }

  try {
    const idToken = await user.getIdToken()
    const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
    const res = await fetch(`${apiBase}/api/me/role`, {
      headers: { Authorization: `Bearer ${idToken}` },
    })
    if (res.ok) {
      const data = (await res.json()) as { role?: UserRole }
      if (data.role === 'owner' || data.role === 'admin') {
        return data.role
      }
    }
  } catch {
    // ignore network error
  }

  return 'user'
}

export async function listAdminRoles(): Promise<RoleRecord[]> {
  const db = getFirebaseDb()
  if (!db) return []
  const snap = await getDocs(collection(db, 'roles'))
  return snap.docs.map((docSnap) => {
    const data = docSnap.data()
    return {
      uid: docSnap.id,
      email: String(data.email ?? ''),
      role: (data.role as UserRole) ?? 'user',
      updatedAtLabel: formatTimestamp(data.updatedAt),
    }
  })
}

export async function setUserAdminRole(input: {
  uid: string
  email?: string
  role: 'admin' | 'user' | 'owner'
}): Promise<void> {
  const cleanUid = input.uid.trim()
  if (!cleanUid) {
    throw new Error('User UID is required.')
  }

  const idToken = await getAuthIdToken()
  if (!idToken) {
    throw new Error('Please sign in before updating roles.')
  }

  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
  const response = await fetch(`${apiBase}/api/moderator/roles`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      uid: cleanUid,
      email: input.email?.trim() ?? '',
      role: input.role,
    }),
  })

  const payload = (await response.json().catch(() => ({}))) as { error?: string }
  if (!response.ok) {
    throw new Error(payload.error || `Role update failed (${response.status}).`)
  }
}

export async function removeUserRole(uid: string): Promise<void> {
  const cleanUid = uid.trim()
  if (!cleanUid) {
    throw new Error('User UID is required.')
  }

  const idToken = await getAuthIdToken()
  if (!idToken) {
    throw new Error('Please sign in before removing roles.')
  }

  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
  const response = await fetch(
    `${apiBase}/api/moderator/roles/${encodeURIComponent(cleanUid)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    },
  )

  const payload = (await response.json().catch(() => ({}))) as { error?: string }
  if (!response.ok) {
    throw new Error(payload.error || `Role removal failed (${response.status}).`)
  }
}

export interface CompetitionSubmissionMetadata {
  competitionId: string | number
  competitionTitle: string
  name: string
  phone: string
  college?: string
  stream?: string
  year?: string
  fileKey: string
  fileName: string
  contentType: string
  fileSize: number
}

export type SubmissionModerationStatus = 'pending' | 'approved' | 'rejected'

export interface CompetitionSubmissionRecord extends CompetitionSubmissionMetadata {
  id: string
  userId: string | null
  participantName?: string
  email?: string
  accountDisplayName?: string
  accountEmail?: string
  college?: string
  stream?: string
  year?: string
  status: SubmissionModerationStatus
  reviewedBy?: string
  createdAtLabel: string
}

export function getSubmissionDocId(uid: string, competitionId: string | number): string {
  return `${uid}_${String(competitionId)}`
}

export async function hasExistingSubmission(
  uid: string,
  competitionId: string | number,
): Promise<boolean> {
  const db = getFirebaseDb()
  if (!db) return false
  const docRef = doc(db, 'submissions', getSubmissionDocId(uid, competitionId))
  const snap = await getDoc(docRef)
  return snap.exists()
}

export async function saveCompetitionSubmissionMetadata(
  metadata: CompetitionSubmissionMetadata,
): Promise<{ savedToFirestore: boolean; id?: string }> {
  const db = getFirebaseDb()
  if (!db) {
    return { savedToFirestore: false }
  }

  const auth = getFirebaseAuth()
  const userId = auth?.currentUser?.uid
  if (!userId) {
    throw new Error('Please sign in with Google before submitting your entry.')
  }

  const competitionId = String(metadata.competitionId).trim()
  const docId = getSubmissionDocId(userId, competitionId)

  const userEmail = auth?.currentUser?.email?.trim() ?? ''
  await setDoc(doc(db, 'submissions', docId), {
    userId,
    competitionId,
    competitionTitle: metadata.competitionTitle.trim(),
    name: metadata.name.trim(),
    email: userEmail,
    accountDisplayName: auth?.currentUser?.displayName?.trim() ?? '',
    accountEmail: userEmail,
    college: metadata.college?.trim() ?? '',
    stream: metadata.stream?.trim() ?? '',
    year: metadata.year?.trim() ?? '',
    phone: metadata.phone.trim(),
    fileKey: metadata.fileKey,
    fileName: metadata.fileName,
    contentType: metadata.contentType,
    size: Number(metadata.fileSize),
    status: 'pending',
    createdAt: serverTimestamp(),
  })

  await setDoc(
    doc(db, 'contestStats', competitionId),
    {
      competitionId,
      count: increment(1),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  ).catch(() => {
    // non-fatal if stats update fails
  })

  return { savedToFirestore: true, id: docId }
}

export async function getContestSubmissionCounts(): Promise<Record<string, number>> {
  const db = getFirebaseDb()
  if (!db) return {}
  try {
    const snap = await getDocs(collection(db, 'contestStats'))
    const counts: Record<string, number> = {}
    for (const docSnap of snap.docs) {
      const data = docSnap.data()
      counts[docSnap.id] = Number(data.count ?? 0)
    }
    return counts
  } catch {
    return {}
  }
}

export async function getCompetitionSubmissionsForModeration(
  competitionId: string | number,
): Promise<CompetitionSubmissionRecord[]> {
  const idToken = await getAuthIdToken()
  if (idToken) {
    try {
      const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
      const response = await fetch(
        `${apiBase}/api/competitions/${encodeURIComponent(String(competitionId))}/submissions`,
        {
          headers: { Authorization: `Bearer ${idToken}` },
        },
      )
      if (response.ok) {
        const payload = (await response.json()) as {
          submissions?: CompetitionSubmissionRecord[]
        }
        if (Array.isArray(payload.submissions)) {
          return payload.submissions
        }
      }
    } catch {
      // fall through to Firestore client query
    }
  }

  const db = getFirebaseDb()
  if (!db) return []
  const q = query(
    collection(db, 'submissions'),
    where('competitionId', '==', String(competitionId)),
    orderBy('createdAt', 'asc'),
  )
  const snap = await getDocs(q)
  const records = snap.docs.map((docSnap) => {
    const data = docSnap.data()
    const formName = String(data.participantName || data.name || '').trim()
    const accountDisplayName = data.accountDisplayName
      ? String(data.accountDisplayName).trim()
      : undefined
    const rawEmail = String(data.email || data.accountEmail || '').trim()
    const accountEmail = rawEmail || undefined
    const participantName =
      formName || accountDisplayName || accountEmail || 'Unknown Participant'

    return {
      id: docSnap.id,
      userId: String(data.userId ?? ''),
      competitionId: String(data.competitionId ?? ''),
      competitionTitle: String(data.competitionTitle ?? ''),
      name: participantName,
      participantName,
      email: accountEmail,
      accountDisplayName,
      accountEmail,
      college: data.college ? String(data.college).trim() : '',
      stream: data.stream ? String(data.stream).trim() : '',
      year: data.year ? String(data.year).trim() : '',
      phone: String(data.phone ?? ''),
      fileKey: String(data.fileKey ?? ''),
      fileName: String(data.fileName ?? ''),
      contentType: String(data.contentType ?? ''),
      fileSize: Number(data.size ?? data.fileSize ?? 0),
      status: (data.status as SubmissionModerationStatus) ?? 'pending',
      reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
      createdAtLabel: formatTimestamp(data.createdAt),
    }
  })

  const uidsToEnrich = Array.from(
    new Set(
      records
        .filter((rec) => (!rec.email || !rec.college || !rec.stream || !rec.year) && rec.userId)
        .map((rec) => rec.userId as string),
    ),
  )

  if (uidsToEnrich.length > 0) {
    const profileMap = new Map<
      string,
      { email?: string; displayName?: string; college?: string; stream?: string; year?: string }
    >()
    await Promise.all(
      uidsToEnrich.map(async (uid) => {
        try {
          const userSnap = await getDoc(doc(db, 'users', uid))
          if (userSnap.exists()) {
            const uData = userSnap.data()
            profileMap.set(uid, {
              email: uData.email ? String(uData.email).trim() : undefined,
              displayName: uData.displayName ? String(uData.displayName).trim() : undefined,
              college: uData.college ? String(uData.college).trim() : undefined,
              stream: uData.stream ? String(uData.stream).trim() : undefined,
              year: uData.year ? String(uData.year).trim() : undefined,
            })
          }
        } catch {
          // ignore if profile doc is missing or unreadable
        }
      }),
    )

    return records.map((rec) => {
      if (!rec.userId) return rec
      const profileInfo = profileMap.get(rec.userId)
      if (!profileInfo) return rec
      const resolvedEmail = rec.email || profileInfo.email
      const resolvedName =
        rec.participantName && rec.participantName !== 'Unknown Participant'
          ? rec.participantName
          : profileInfo.displayName || resolvedEmail || 'Unknown Participant'
      return {
        ...rec,
        name: resolvedName,
        participantName: resolvedName,
        email: resolvedEmail,
        accountEmail: resolvedEmail,
        college: rec.college || profileInfo.college || '',
        stream: rec.stream || profileInfo.stream || '',
        year: rec.year || profileInfo.year || '',
      }
    })
  }

  return records
}

export async function moderateSubmission(
  docId: string,
  status: 'approved' | 'rejected',
  reviewedBy: string,
): Promise<void> {
  const db = getFirebaseDb()
  if (!db) {
    throw new Error('Firebase is not configured.')
  }
  await updateDoc(doc(db, 'submissions', docId), {
    status,
    reviewedBy,
    reviewedAt: serverTimestamp(),
  })
}

export async function getUserSubmissions(uid: string): Promise<CompetitionSubmissionRecord[]> {
  const db = getFirebaseDb()
  if (!db) return []
  const q = query(
    collection(db, 'submissions'),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc'),
  )
  const snap = await getDocs(q)
  return snap.docs.map((docSnap) => {
    const data = docSnap.data()
    return {
      id: docSnap.id,
      userId: String(data.userId ?? uid),
      competitionId: String(data.competitionId ?? ''),
      competitionTitle: String(data.competitionTitle ?? ''),
      name: String(data.name ?? ''),
      phone: String(data.phone ?? ''),
      fileKey: String(data.fileKey ?? ''),
      fileName: String(data.fileName ?? ''),
      contentType: String(data.contentType ?? ''),
      fileSize: Number(data.size ?? data.fileSize ?? 0),
      status: (data.status as SubmissionModerationStatus) ?? 'pending',
      reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
      createdAtLabel: formatTimestamp(data.createdAt),
    }
  })
}

// ---------------------------------------------------------------------------
// Competitions (`competitions`)
// ---------------------------------------------------------------------------

export interface CompetitionEventRecord {
  id: string
  title: string
  theme: string
  category: string
  startDate: string
  endDate: string
  startTimestampMs: number
  endTimestampMs: number
  imageFileKey: string
  imageContentType: string
  createdBy: string
}

export async function getCompetitionsFromFirestore(): Promise<CompetitionEventRecord[]> {
  const db = getFirebaseDb()
  if (!db) return []
  try {
    const q = query(collection(db, 'competitions'), orderBy('createdAt', 'desc'))
    const snap = await getDocs(q)
    return snap.docs.map((docSnap) => {
      const data = docSnap.data()
      return {
        id: docSnap.id,
        title: String(data.title ?? ''),
        theme: String(data.theme ?? ''),
        category: String(data.category ?? 'Photography'),
        startDate: String(data.startDate ?? ''),
        endDate: String(data.endDate ?? ''),
        startTimestampMs: Number(data.startTimestampMs ?? 0),
        endTimestampMs: Number(data.endTimestampMs ?? 0),
        imageFileKey: String(data.imageFileKey ?? ''),
        imageContentType: String(data.imageContentType ?? ''),
        createdBy: String(data.createdBy ?? ''),
      }
    })
  } catch {
    return []
  }
}

export async function createCompetitionEvent(input: {
  title: string
  theme: string
  category: string
  startDate: string
  endDate: string
  startTimestampMs: number
  endTimestampMs: number
  imageFileKey: string
  imageContentType: string
  createdBy: string
}): Promise<CompetitionEventRecord> {
  const idToken = await getAuthIdToken()
  if (!idToken) {
    throw new Error('Please sign in before creating an event.')
  }

  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
  const response = await fetch(`${apiBase}/api/competitions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(input),
  })

  const payload = (await response.json().catch(() => ({}))) as Partial<CompetitionEventRecord> & {
    error?: string
  }
  if (!response.ok || !payload.id) {
    throw new Error(payload.error || `Failed to create competition (${response.status}).`)
  }

  return {
    id: payload.id,
    ...input,
  }
}

export async function updateCompetitionDeadline(input: {
  competitionId: string
  endDate: string
  endTimestampMs: number
}): Promise<void> {
  const idToken = await getAuthIdToken()
  if (!idToken) {
    throw new Error('Please sign in before updating a deadline.')
  }

  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
  const response = await fetch(
    `${apiBase}/api/competitions/${encodeURIComponent(input.competitionId)}/deadline`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        endDate: input.endDate,
        endTimestampMs: input.endTimestampMs,
      }),
    },
  )

  const payload = (await response.json().catch(() => ({}))) as { error?: string }
  if (!response.ok) {
    throw new Error(payload.error || `Failed to update deadline (${response.status}).`)
  }
}

export async function deleteCompetitionEvent(competitionId: string): Promise<void> {
  const idToken = await getAuthIdToken()
  if (!idToken) {
    throw new Error('Please sign in before deleting an event.')
  }

  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
  const response = await fetch(
    `${apiBase}/api/competitions/${encodeURIComponent(competitionId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    },
  )

  const payload = (await response.json().catch(() => ({}))) as { error?: string }
  if (!response.ok) {
    throw new Error(payload.error || `Failed to delete competition (${response.status}).`)
  }
}

// ---------------------------------------------------------------------------
// Public Highlights (`highlights`)
// ---------------------------------------------------------------------------

export interface HighlightEntryRecord {
  id: string
  contestId: string
  contestName: string
  contestDate: string
  participantName: string
  fileKey: string
  contentType: string
}

export async function getPublicHighlights(): Promise<HighlightEntryRecord[]> {
  const db = getFirebaseDb()
  if (!db) return []
  const q = query(collection(db, 'highlights'), orderBy('createdAt', 'desc'))
  const snap = await getDocs(q)
  return snap.docs.map((docSnap) => {
    const data = docSnap.data()
    return {
      id: docSnap.id,
      contestId: String(data.contestId ?? 'featured'),
      contestName: String(data.contestName ?? 'Featured Contest'),
      contestDate: String(data.contestDate ?? ''),
      participantName: String(data.participantName ?? ''),
      fileKey: String(data.fileKey ?? ''),
      contentType: String(data.contentType ?? ''),
    }
  })
}
