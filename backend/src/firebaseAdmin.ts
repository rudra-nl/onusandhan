import { ConfigError, deleteB2Objects, ValidationError } from './b2.js'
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

export async function verifyAdminOrOwnerCaller(
  authHeader: string | undefined,
): Promise<{ uid: string; email?: string }> {
  const { uid, email } = await verifyFirebaseIdToken(authHeader)

  if (getModeratorUids().has(uid) || isOwnerIdentity(uid, email)) {
    return { uid, email }
  }

  try {
    const { db } = await getAdminFirestore()
    const snap = await db.collection('roles').doc(uid).get()
    const role = snap.exists ? String(snap.data()?.role ?? '').trim().toLowerCase() : ''
    if (role === 'owner' || role === 'admin') {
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

  throw new AuthError(403, 'Forbidden: admin or owner privileges required.')
}

export async function createCompetitionInFirestore(input: {
  title: unknown
  theme: unknown
  category: unknown
  startDate: unknown
  endDate: unknown
  startTimestampMs: unknown
  endTimestampMs: unknown
  imageFileKey: unknown
  imageContentType: unknown
  createdBy: string
}) {
  if (typeof input.title !== 'string' || !input.title.trim()) {
    throw new ValidationError('Competition title is required.')
  }
  if (typeof input.theme !== 'string' || !input.theme.trim()) {
    throw new ValidationError('Competition theme is required.')
  }
  if (typeof input.imageFileKey !== 'string' || !input.imageFileKey.trim()) {
    throw new ValidationError('Cover image fileKey is required.')
  }

  const startTimestampMs = Number(input.startTimestampMs)
  const endTimestampMs = Number(input.endTimestampMs)
  if (!Number.isFinite(endTimestampMs) || endTimestampMs <= 0) {
    throw new ValidationError('Valid deadline timestamp is required.')
  }

  const payload = {
    title: input.title.trim(),
    theme: input.theme.trim(),
    category: typeof input.category === 'string' && input.category.trim() ? input.category.trim() : 'Photography',
    startDate: typeof input.startDate === 'string' ? input.startDate.trim() : '',
    endDate: typeof input.endDate === 'string' ? input.endDate.trim() : '',
    startTimestampMs: Number.isFinite(startTimestampMs) ? startTimestampMs : 0,
    endTimestampMs,
    imageFileKey: input.imageFileKey.trim(),
    imageContentType: typeof input.imageContentType === 'string' ? input.imageContentType.trim() : 'image/jpeg',
    createdBy: input.createdBy,
  }

  const { db, FieldValue: FV } = await getAdminFirestore().catch((err: unknown) => {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
      throw new ConfigError(
        'FIREBASE_ADMIN_MISSING_ENV',
        'Firebase Admin credentials are not configured on the server. Set FIREBASE_SERVICE_ACCOUNT_JSON.',
      )
    }
    throw err
  })

  const docRef = await db.collection('competitions').add({
    ...payload,
    createdAt: FV.serverTimestamp(),
  })

  return {
    id: docRef.id,
    ...payload,
  }
}

export async function updateCompetitionDeadlineInFirestore(input: {
  competitionId: unknown
  endDate: unknown
  endTimestampMs: unknown
}) {
  if (typeof input.competitionId !== 'string' || !input.competitionId.trim()) {
    throw new ValidationError('Competition ID is required.')
  }
  const endTimestampMs = Number(input.endTimestampMs)
  if (!Number.isFinite(endTimestampMs) || endTimestampMs <= 0) {
    throw new ValidationError('Valid deadline timestamp is required.')
  }
  const { db, FieldValue } = await getAdminFirestore().catch((err: unknown) => {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
      throw new ConfigError(
        'FIREBASE_ADMIN_MISSING_ENV',
        'Firebase Admin credentials are not configured on the server. Set FIREBASE_SERVICE_ACCOUNT_JSON.',
      )
    }
    throw err
  })
  await db.collection('competitions').doc(input.competitionId.trim()).update({
    endDate: typeof input.endDate === 'string' ? input.endDate.trim() : '',
    endTimestampMs,
    updatedAt: FieldValue.serverTimestamp(),
  })
}

export async function verifyOwnerCaller(
  authHeader: string | undefined,
): Promise<{ uid: string; email?: string }> {
  const { uid, email } = await verifyFirebaseIdToken(authHeader)

  if (isOwnerIdentity(uid, email)) {
    return { uid, email }
  }

  try {
    const { db } = await getAdminFirestore()
    const snap = await db.collection('roles').doc(uid).get()
    const role = snap.exists ? String(snap.data()?.role ?? '').trim().toLowerCase() : ''
    if (role === 'owner') {
      return { uid, email }
    }
  } catch (error) {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
      throw new ConfigError(
        'FIREBASE_ADMIN_MISSING_ENV',
        'Firebase Admin credentials are not configured on the server. Set FIREBASE_SERVICE_ACCOUNT_JSON or OWNER_UID.',
      )
    }
    throw error
  }

  throw new AuthError(403, 'Forbidden: only the owner can perform this action.')
}

export async function deleteCompetitionInFirestore(competitionId: unknown): Promise<{
  id: string
  deletedSubmissions: number
  deletedFiles: number
}> {
  if (typeof competitionId !== 'string' || !competitionId.trim()) {
    throw new ValidationError('Competition ID is required.')
  }
  const cleanId = competitionId.trim()
  const { db } = await getAdminFirestore().catch((err: unknown) => {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
      throw new ConfigError(
        'FIREBASE_ADMIN_MISSING_ENV',
        'Firebase Admin credentials are not configured on the server. Set FIREBASE_SERVICE_ACCOUNT_JSON.',
      )
    }
    throw err
  })

  const eventRef = db.collection('competitions').doc(cleanId)
  const eventSnap = await eventRef.get()
  if (!eventSnap.exists) {
    throw new ValidationError('Competition event not found.')
  }

  const eventData = eventSnap.data() ?? {}
  const endTimestampMs = Number(eventData.endTimestampMs ?? 0)
  if (Number.isFinite(endTimestampMs) && endTimestampMs > 0 && Date.now() > endTimestampMs) {
    throw new ValidationError('Past competitions cannot be deleted.')
  }

  const submissionsSnap = await db
    .collection('submissions')
    .where('competitionId', '==', cleanId)
    .get()

  const b2Keys: string[] = []
  if (typeof eventData.imageFileKey === 'string' && eventData.imageFileKey.trim()) {
    b2Keys.push(eventData.imageFileKey.trim())
  }
  for (const subDoc of submissionsSnap.docs) {
    const subData = subDoc.data()
    if (typeof subData.fileKey === 'string' && subData.fileKey.trim()) {
      b2Keys.push(subData.fileKey.trim())
    }
  }

  const deletedFiles = await deleteB2Objects(b2Keys)

  const refsToDelete = [
    ...submissionsSnap.docs.map((d) => d.ref),
    db.collection('contestStats').doc(cleanId),
    eventRef,
  ]

  for (let i = 0; i < refsToDelete.length; i += 450) {
    const batch = db.batch()
    for (const ref of refsToDelete.slice(i, i + 450)) {
      batch.delete(ref)
    }
    await batch.commit()
  }

  return {
    id: cleanId,
    deletedSubmissions: submissionsSnap.size,
    deletedFiles,
  }
}

async function lookupAuthUsersByUid(
  uids: string[],
): Promise<Map<string, { email?: string; displayName?: string }>> {
  const result = new Map<string, { email?: string; displayName?: string }>()
  if (uids.length === 0) return result

  try {
    const { getApp } = await import('firebase-admin/app')
    const app = getApp()
    const tokenRes = await app.options.credential?.getAccessToken()
    const accessToken = tokenRes?.access_token
    if (!accessToken) return result

    const projectId = getFirebaseProjectId()
    const url = `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(
      projectId,
    )}/accounts:lookup`

    for (let i = 0; i < uids.length; i += 100) {
      const batch = uids.slice(i, i + 100)
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ localId: batch }),
      })
      if (!res.ok) continue
      const payload = (await res.json()) as {
        users?: Array<{ localId?: string; email?: string; displayName?: string }>
      }
      for (const u of payload.users ?? []) {
        if (u.localId) {
          result.set(u.localId, {
            email: u.email?.trim() || undefined,
            displayName: u.displayName?.trim() || undefined,
          })
        }
      }
    }
  } catch {
    // non-fatal fallback
  }

  return result
}

export async function getEnrichedCompetitionSubmissions(competitionId: unknown) {
  if (typeof competitionId !== 'string' || !competitionId.trim()) {
    throw new ValidationError('Competition ID is required.')
  }
  const cleanId = competitionId.trim()
  const { db } = await getAdminFirestore().catch((err: unknown) => {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
      throw new ConfigError(
        'FIREBASE_ADMIN_MISSING_ENV',
        'Firebase Admin credentials are not configured on the server. Set FIREBASE_SERVICE_ACCOUNT_JSON.',
      )
    }
    throw err
  })

  const snap = await db
    .collection('submissions')
    .where('competitionId', '==', cleanId)
    .get()

  const docs = snap.docs
    .map((d) => ({ id: d.id, data: d.data() }))
    .sort((a, b) => {
      const aSec = a.data.createdAt?.seconds ?? 0
      const bSec = b.data.createdAt?.seconds ?? 0
      return aSec - bSec
    })

  const uids = Array.from(
    new Set(
      docs
        .map((d) => String(d.data.userId ?? '').trim())
        .filter(Boolean),
    ),
  )

  const profileMap = new Map<
    string,
    { email?: string; displayName?: string; college?: string; stream?: string; year?: string }
  >()
  if (uids.length > 0) {
    const profileRefs = uids.map((uid) => db.collection('users').doc(uid))
    const profileSnaps = await db.getAll(...profileRefs)
    for (const pSnap of profileSnaps) {
      if (pSnap.exists) {
        const pData = pSnap.data() ?? {}
        profileMap.set(pSnap.id, {
          email: pData.email ? String(pData.email).trim() : undefined,
          displayName: pData.displayName ? String(pData.displayName).trim() : undefined,
          college: pData.college ? String(pData.college).trim() : undefined,
          stream: pData.stream ? String(pData.stream).trim() : undefined,
          year: pData.year ? String(pData.year).trim() : undefined,
        })
      }
    }
  }

  const uidsMissingEmail = uids.filter((uid) => !profileMap.get(uid)?.email)
  const authMap = await lookupAuthUsersByUid(uidsMissingEmail)

  return docs.map(({ id, data }) => {
    const userId = String(data.userId ?? '').trim()
    const prof = profileMap.get(userId)
    const authUser = authMap.get(userId)

    const email =
      String(data.email || data.accountEmail || '').trim() ||
      prof?.email ||
      authUser?.email ||
      ''
    const accountDisplayName =
      String(data.accountDisplayName || '').trim() ||
      prof?.displayName ||
      authUser?.displayName ||
      ''
    const participantName =
      String(data.participantName || data.name || '').trim() ||
      accountDisplayName ||
      email ||
      'Unknown Participant'
    const college = String(data.college ?? '').trim() || prof?.college || ''
    const stream = String(data.stream ?? '').trim() || prof?.stream || ''
    const year = String(data.year ?? '').trim() || prof?.year || ''

    return {
      id,
      userId,
      competitionId: String(data.competitionId ?? ''),
      competitionTitle: String(data.competitionTitle ?? ''),
      name: participantName,
      participantName,
      email,
      accountDisplayName,
      accountEmail: email,
      college,
      stream,
      year,
      phone: String(data.phone ?? ''),
      fileKey: String(data.fileKey ?? ''),
      fileName: String(data.fileName ?? ''),
      contentType: String(data.contentType ?? ''),
      fileSize: Number(data.size ?? data.fileSize ?? 0),
      status: (data.status as 'pending' | 'approved' | 'rejected') ?? 'pending',
      reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
      createdAtLabel: '',
    }
  })
}
