import { createVerify } from 'node:crypto'

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
const DEFAULT_FIREBASE_PROJECT_ID = 'onusanddhan-6f430'

export class AuthError extends Error {
  status: number
  code: string

  constructor(status: number, message: string, code = 'AUTH_ERROR') {
    super(message)
    this.name = 'AuthError'
    this.status = status
    this.code = code
  }
}

export class ConflictError extends Error {
  status = 409
  code = 'SUBMISSION_EXISTS'

  constructor(message: string) {
    super(message)
    this.name = 'ConflictError'
  }
}

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.certs
  }

  const response = await fetch(GOOGLE_CERTS_URL)
  if (!response.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${response.status}).`)
  }

  const certs = (await response.json()) as Record<string, string>
  const cacheControl = response.headers.get('cache-control') ?? ''
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl)
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600

  cachedCerts = {
    certs,
    expiresAt: Date.now() + Math.max(60, maxAgeSeconds) * 1000,
  }
  return certs
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
  const json = Buffer.from(padded, 'base64').toString('utf8')
  return JSON.parse(json) as T
}

export function getFirebaseProjectId(): string {
  return (
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    DEFAULT_FIREBASE_PROJECT_ID
  )
}

export async function verifyFirebaseIdToken(
  authHeader: string | undefined,
): Promise<{ uid: string; email?: string; token: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AuthError(401, 'Missing or invalid Authorization Bearer token.')
  }

  const token = authHeader.slice('Bearer '.length).trim()
  const parts = token.split('.')
  if (parts.length !== 3) {
    throw new AuthError(401, 'Invalid Firebase ID token format.')
  }

  const [headerB64, payloadB64, signatureB64] = parts
  let header: { alg?: string; kid?: string }
  let payload: {
    aud?: string
    iss?: string
    sub?: string
    email?: string
    exp?: number
    iat?: number
  }

  try {
    header = decodeBase64UrlJson(headerB64)
    payload = decodeBase64UrlJson(payloadB64)
  } catch {
    throw new AuthError(401, 'Malformed Firebase ID token.')
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new AuthError(401, 'Unsupported Firebase ID token algorithm.')
  }

  const certs = await getGooglePublicCerts()
  const cert = certs[header.kid]
  if (!cert) {
    throw new AuthError(401, 'Unknown Firebase ID token signing key.')
  }

  const verifier = createVerify('RSA-SHA256')
  verifier.update(`${headerB64}.${payloadB64}`)
  verifier.end()

  const sigNormalized = signatureB64.replace(/-/g, '+').replace(/_/g, '/')
  const sigPadded = sigNormalized.padEnd(Math.ceil(sigNormalized.length / 4) * 4, '=')
  const isValid = verifier.verify(cert, Buffer.from(sigPadded, 'base64'))
  if (!isValid) {
    throw new AuthError(401, 'Invalid Firebase ID token signature.')
  }

  const projectId = getFirebaseProjectId()
  const nowSeconds = Math.floor(Date.now() / 1000)

  if (payload.aud !== projectId) {
    throw new AuthError(401, 'Firebase ID token audience mismatch.')
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new AuthError(401, 'Firebase ID token issuer mismatch.')
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
    throw new AuthError(401, 'Firebase ID token has expired.')
  }
  if (typeof payload.sub !== 'string' || payload.sub.trim().length === 0) {
    throw new AuthError(401, 'Firebase ID token missing subject.')
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    token,
  }
}

export function isOwnerIdentity(uid: string, email?: string): boolean {
  const ownerUid = process.env.OWNER_UID?.trim()
  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase()
  if (ownerUid && uid === ownerUid) return true
  if (ownerEmail && email && email.toLowerCase() === ownerEmail) return true
  return false
}

export function isModeratorUid(uid: string): boolean {
  const moderatorUids = (process.env.MODERATOR_UIDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return moderatorUids.includes(uid)
}

export async function getUserRoleFromBackend(
  uid: string,
  email: string | undefined,
  idToken: string,
): Promise<'owner' | 'admin' | 'user'> {
  if (isOwnerIdentity(uid, email)) {
    return 'owner'
  }
  const projectId = getFirebaseProjectId()
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId,
  )}/databases/(default)/documents/roles/${encodeURIComponent(uid)}`

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
    })

    if (response.status === 200) {
      const docData = (await response.json()) as {
        fields?: { role?: { stringValue?: string } }
      }
      const role = docData.fields?.role?.stringValue?.trim().toLowerCase()
      if (role === 'owner' || role === 'admin') {
        return role
      }
    }
  } catch {
    // fall through to MODERATOR_UIDS check
  }

  if (isModeratorUid(uid)) {
    return 'admin'
  }

  return 'user'
}

export async function assertNoExistingSubmission(
  uid: string,
  competitionId: string,
  idToken: string,
): Promise<void> {
  const projectId = getFirebaseProjectId()
  const docId = `${uid}_${competitionId}`
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId,
  )}/databases/(default)/documents/submissions/${encodeURIComponent(docId)}`

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  })

  if (response.status === 200) {
    throw new ConflictError('Submission already exists for this contest')
  }

  if (response.status === 404) {
    return
  }

  if (response.status === 403) {
    throw new AuthError(
      403,
      'Firestore denied submission lookup. Deploy latest firestore.rules.',
      'FIRESTORE_PERMISSION_DENIED',
    )
  }

  const detail = await response.text().catch(() => '')
  throw new Error(`Failed to verify existing submission (${response.status}): ${detail}`)
}
