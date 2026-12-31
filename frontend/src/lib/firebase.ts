import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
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
  initializeFirestore,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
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

export async function signInWithGoogle(): Promise<User | null> {
  const auth = getFirebaseAuth()
  if (!auth) {
    throw new Error('Firebase is not configured. Fill in frontend/.env first.')
  }
  const provider = new GoogleAuthProvider()
  try {
    const result = await signInWithPopup(auth, provider)
    return result.user
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
    if (code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, provider)
      return null
    }
    throw error
  }
}

export async function signOutUser(): Promise<void> {
  const auth = getFirebaseAuth()
  if (!auth) return
  await signOut(auth)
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
  email: string
  avatarFileKey?: string
  avatarContentType?: string
  headerFileKey?: string
  headerContentType?: string
}

export async function getUserProfile(uid: string): Promise<UserProfileData | null> {
  const db = getFirebaseDb()
  if (!db) return null
  const snap = await getDoc(doc(db, 'users', uid))
  if (!snap.exists()) return null
  return snap.data() as UserProfileData
}

export async function saveUserProfile(uid: string, profile: UserProfileData): Promise<void> {
  const db = getFirebaseDb()
  if (!db) {
    throw new Error('Firebase is not configured.')
  }
  await setDoc(
    doc(db, 'users', uid),
    {
      ...profile,
      userId: uid,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  )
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

export interface CompetitionSubmissionMetadata {
  competitionId: string | number
  competitionTitle: string
  name: string
  phone: string
  fileKey: string
  fileName: string
  contentType: string
  fileSize: number
}

export interface CompetitionSubmissionRecord extends CompetitionSubmissionMetadata {
  id: string
  userId: string | null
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

  await setDoc(doc(db, 'submissions', docId), {
    userId,
    competitionId,
    competitionTitle: metadata.competitionTitle.trim(),
    name: metadata.name.trim(),
    phone: metadata.phone.trim(),
    fileKey: metadata.fileKey,
    fileName: metadata.fileName,
    contentType: metadata.contentType,
    size: Number(metadata.fileSize),
    createdAt: serverTimestamp(),
  })

  return { savedToFirestore: true, id: docId }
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
      createdAtLabel: formatTimestamp(data.createdAt),
    }
  })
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
