export const ALLOWED_UPLOAD_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const

export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`
}

export function validateUploadFile(file: File): string | null {
  if (!ALLOWED_UPLOAD_MIME_TYPES.includes(file.type as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number])) {
    return 'Unsupported file type. Please upload a JPEG, PNG, WebP image, or a PDF.'
  }
  if (file.size <= 0) {
    return 'Selected file is empty.'
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return 'File exceeds the 10 MB maximum size limit.'
  }
  return null
}

export async function uploadFileToB2(file: File): Promise<{ key: string }> {
  const validationError = validateUploadFile(file)
  if (validationError) {
    throw new Error(validationError)
  }

  const signResponse = await fetch(apiUrl('/api/upload-url'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type,
      size: file.size,
    }),
  })

  const signPayload = (await signResponse.json().catch(() => ({}))) as {
    uploadUrl?: string
    key?: string
    error?: string
  }

  if (!signResponse.ok || !signPayload.uploadUrl || !signPayload.key) {
    throw new Error(signPayload.error || 'Failed to get presigned upload URL.')
  }

  const putResponse = await fetch(signPayload.uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': file.type,
    },
    body: file,
  })

  if (!putResponse.ok) {
    throw new Error(`Upload to storage failed with status ${putResponse.status}.`)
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
