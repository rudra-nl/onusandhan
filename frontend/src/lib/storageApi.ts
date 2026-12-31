import { PDFDocument } from 'pdf-lib'
import { getAuthIdToken, isFirebaseConfigured } from './firebase'

export const ALLOWED_UPLOAD_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB
export const MAX_PDF_PAGES = 2

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`
}

export class UploadConflictError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UploadConflictError'
  }
}

export class UploadStepError extends Error {
  step: 'presign' | 'b2-put'

  constructor(step: 'presign' | 'b2-put', message: string) {
    super(message)
    this.name = 'UploadStepError'
    this.step = step
  }
}

export function validateUploadFile(file: File): string | null {
  if (!ALLOWED_UPLOAD_MIME_TYPES.includes(file.type as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number])) {
    return 'Unsupported file type. Please upload a JPEG, PNG, WebP image, or a PDF.'
  }
  if (file.size <= 0) {
    return 'Selected file is empty.'
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return 'File exceeds the 5 MB maximum size limit.'
  }
  return null
}

export async function validateUploadFileAsync(file: File): Promise<string | null> {
  const syncError = validateUploadFile(file)
  if (syncError) {
    return syncError
  }

  if (file.type === 'application/pdf') {
    try {
      const buffer = await file.arrayBuffer()
      const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true })
      const pageCount = pdfDoc.getPageCount()
      if (pageCount > MAX_PDF_PAGES) {
        return `PDF has ${pageCount} pages. Maximum allowed is ${MAX_PDF_PAGES} pages.`
      }
    } catch {
      return 'Unable to read PDF file. Please upload a valid PDF (max 2 pages).'
    }
  }

  return null
}

export type UploadPurpose = 'avatar' | 'banner' | 'event-cover' | 'submission'

export function formatUploadError(error: unknown, fallbackMessage: string): string {
  if (error instanceof UploadStepError) {
    return `[${error.step}] ${error.message}`
  }
  if (error instanceof Error) {
    return error.message
  }
  return fallbackMessage
}

export async function uploadFileToB2(
  file: File,
  options?: { competitionId?: string | number; purpose?: UploadPurpose },
): Promise<{ key: string }> {
  const validationError = await validateUploadFileAsync(file)
  if (validationError) {
    throw new Error(validationError)
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }

  const idToken = await getAuthIdToken()
  if (isFirebaseConfigured() && !idToken) {
    throw new Error('Please sign in with Google before uploading.')
  }
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`
  }

  let signResponse: Response
  try {
    signResponse = await fetch(apiUrl('/api/upload-url'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        fileName: file.name,
        contentType: file.type,
        size: file.size,
        purpose: options?.purpose ?? 'submission',
        ...(options?.competitionId !== undefined
          ? { competitionId: String(options.competitionId) }
          : {}),
      }),
    })
  } catch (err) {
    throw new UploadStepError(
      'presign',
      err instanceof Error ? err.message : 'Network error requesting upload URL.',
    )
  }

  const signPayload = (await signResponse.json().catch(() => ({}))) as {
    uploadUrl?: string
    key?: string
    error?: string
  }

  if (signResponse.status === 409) {
    throw new UploadConflictError(
      signPayload.error || 'Submission already exists for this contest',
    )
  }

  if (!signResponse.ok || !signPayload.uploadUrl || !signPayload.key) {
    throw new UploadStepError(
      'presign',
      signPayload.error || `Failed to get presigned upload URL (${signResponse.status}).`,
    )
  }

  let putResponse: Response
  try {
    putResponse = await fetch(signPayload.uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type,
      },
      body: file,
    })
  } catch (err) {
    throw new UploadStepError(
      'b2-put',
      err instanceof Error ? err.message : 'Network error uploading file to storage.',
    )
  }

  if (!putResponse.ok) {
    throw new UploadStepError(
      'b2-put',
      `Upload to storage failed with status ${putResponse.status}.`,
    )
  }

  return { key: signPayload.key }
}

export async function getSignedFileUrl(key: string): Promise<string> {
  const response = await fetch(apiUrl(`/api/file-url?key=${encodeURIComponent(key)}`))
  const payload = (await response.json().catch(() => ({}))) as {
    url?: string
    error?: string
  }

  if (!response.ok || !payload.url) {
    throw new Error(payload.error || 'Failed to fetch signed file URL.')
  }

  return payload.url
}
