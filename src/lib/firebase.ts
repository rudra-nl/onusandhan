import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import {
  addDoc,
  collection,
  getFirestore,
  serverTimestamp,
  type Firestore,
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

export function getFirebaseDb(): Firestore | null {
  const app = getFirebaseApp()
  return app ? getFirestore(app) : null
}

export interface CompetitionSubmissionMetadata {
  competitionId: number
  competitionTitle: string
  name: string
  phone: string
  fileKey: string
  fileName: string
  contentType: string
  fileSize: number
}

export async function saveCompetitionSubmissionMetadata(
  metadata: CompetitionSubmissionMetadata,
): Promise<{ savedToFirestore: boolean; id?: string }> {
  const db = getFirebaseDb()
  if (!db) {
    return { savedToFirestore: false }
  }

  const auth = getFirebaseAuth()
  const userId = auth?.currentUser?.uid ?? null

  const docRef = await addDoc(collection(db, 'submissions'), {
    ...metadata,
    userId,
    createdAt: serverTimestamp(),
  })

  return { savedToFirestore: true, id: docRef.id }
}
