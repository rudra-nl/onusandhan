import {
  applicationDefault,
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore'
import { ValidationError } from './b2.js'
import {
  AuthError,
  getFirebaseProjectId,
  isOwnerIdentity,
  verifyFirebaseIdToken,
} from './firebaseAuth.js'

export type AssignableRole = 'admin' | 'user' | 'owner'

function parseServiceAccount(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()
  if (!raw) return null
  try {
    const jsonText = raw.startsWith('{')
      ? raw
      : Buffer.from(raw, 'base64').toString('utf8')
    return JSON.parse(jsonText) as ServiceAccount
  } catch {
    throw new Error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON format.')
  }
}

function getAdminApp(): App {
  if (getApps().length > 0) {
    return getApp()
  }
  const projectId = getFirebaseProjectId()
  const serviceAccount = parseServiceAccount()
  if (serviceAccount) {
    return initializeApp({
      credential: cert(serviceAccount),
      projectId,
    })
  }
  return initializeApp({
    credential: applicationDefault(),
    projectId,
  })
}

function getAdminDb(): Firestore {
  return getFirestore(getAdminApp())
}

function getModeratorUids(): Set<string> {
  return new Set(
    (process.env.MODERATOR_UIDS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )
}

export async function verifyModeratorCaller(
  authHeader: string | undefined,
): Promise<{ uid: string; email?: string }> {
  const hasServiceAccount = Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim())

  let uid: string
  let email: string | undefined

  if (hasServiceAccount) {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AuthError(401, 'Missing or invalid Authorization Bearer token.')
    }
    const idToken = authHeader.slice('Bearer '.length).trim()
    try {
      const decoded = await getAuth(getAdminApp()).verifyIdToken(idToken)
      uid = decoded.uid
      email = decoded.email
    } catch {
      throw new AuthError(401, 'Invalid or expired Firebase ID token.')
    }
  } else {
    const verified = await verifyFirebaseIdToken(authHeader)
    uid = verified.uid
    email = verified.email
  }

  if (getModeratorUids().has(uid) || isOwnerIdentity(uid, email)) {
    return { uid, email }
  }

  try {
    const db = getAdminDb()
    const snap = await db.collection('roles').doc(uid).get()
    if (snap.exists && snap.data()?.role === 'owner') {
      return { uid, email }
    }
  } catch (error) {
    if (!hasServiceAccount) {
      throw new Error(
        'Firebase Admin credentials are not configured on the server. Set FIREBASE_SERVICE_ACCOUNT_JSON or MODERATOR_UIDS.',
      )
    }
    throw error
  }

  throw new AuthError(403, 'Forbidden: owner or moderator privileges required.')
}

export async function upsertUserRole(input: {
  uid: unknown
  email?: unknown
  role: unknown
  updatedBy: string
}): Promise<{ uid: string; role: AssignableRole }> {
  if (typeof input.uid !== 'string' || input.uid.trim().length === 0) {
    throw new ValidationError('Target user uid is required.')
  }
  if (input.role !== 'admin' && input.role !== 'user' && input.role !== 'owner') {
    throw new ValidationError('role must be one of: admin, user, owner.')
  }

  const targetUid = input.uid.trim()
  const email = typeof input.email === 'string' ? input.email.trim() : ''
  const role: AssignableRole = input.role

  const db = getAdminDb()
  await db.collection('roles').doc(targetUid).set(
    {
      uid: targetUid,
      email,
      role,
      updatedBy: input.updatedBy,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  )

  return { uid: targetUid, role }
}

export async function deleteUserRole(uid: unknown): Promise<{ uid: string }> {
  if (typeof uid !== 'string' || uid.trim().length === 0) {
    throw new ValidationError('Target user uid is required.')
  }
  const targetUid = uid.trim()
  const db = getAdminDb()
  await db.collection('roles').doc(targetUid).delete()
  return { uid: targetUid }
}
