import { ConfigError, ValidationError } from './b2.js'
import {
  AuthError,
  getFirebaseProjectId,
  isOwnerIdentity,
  verifyFirebaseIdToken,
} from './firebaseAuth.js'

export type AssignableRole = 'admin' | 'user' | 'owner'

function parseServiceAccount(): Record<string, unknown> | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()
  if (!raw) return null
  try {
    const jsonText = raw.startsWith('{')
      ? raw
      : Buffer.from(raw, 'base64').toString('utf8')
    return JSON.parse(jsonText) as Record<string, unknown>
  } catch {
    throw new Error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON format.')
  }
}

async function getAdminFirestore() {
  const [{ applicationDefault, cert, getApp, getApps, initializeApp }, { FieldValue, getFirestore }] =
    await Promise.all([
      import('firebase-admin/app'),
      import('firebase-admin/firestore'),
    ])

  const app = (() => {
    if (getApps().length > 0) {
      return getApp()
    }
    const projectId = getFirebaseProjectId()
    const serviceAccount = parseServiceAccount()
    if (serviceAccount) {
      return initializeApp({
        credential: cert(serviceAccount as Parameters<typeof cert>[0]),
        projectId,
      })
    }
    return initializeApp({
      credential: applicationDefault(),
      projectId,
    })
  })()

  return { db: getFirestore(app), FieldValue }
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
  const { uid, email } = await verifyFirebaseIdToken(authHeader)

  if (getModeratorUids().has(uid) || isOwnerIdentity(uid, email)) {
    return { uid, email }
  }

  try {
    const { db } = await getAdminFirestore()
    const snap = await db.collection('roles').doc(uid).get()
    if (snap.exists && snap.data()?.role === 'owner') {
      return { uid, email }
    }
  } catch (error) {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
      throw new ConfigError(
        'FIREBASE_ADMIN_MISSING_ENV',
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

  const { db, FieldValue } = await getAdminFirestore().catch((err: unknown) => {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
      throw new ConfigError(
        'FIREBASE_ADMIN_MISSING_ENV',
        'Firebase Admin credentials are not configured on the server. Set FIREBASE_SERVICE_ACCOUNT_JSON.',
      )
    }
    throw err
  })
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
  const { db } = await getAdminFirestore()
  await db.collection('roles').doc(targetUid).delete()
  return { uid: targetUid }
}
