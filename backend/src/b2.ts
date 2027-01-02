import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
])

const DEFAULT_MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB
const UPLOAD_URL_EXPIRES_IN_SECONDS = 300
const READ_URL_EXPIRES_IN_SECONDS = 300

export function getMaxUploadSizeBytes(): number {
  const raw = process.env.MAX_UPLOAD_SIZE_BYTES
  if (!raw) return DEFAULT_MAX_UPLOAD_SIZE_BYTES
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_UPLOAD_SIZE_BYTES
}

interface B2Config {
  keyId: string
  appKey: string
  bucket: string
  region: string
  endpoint: string
}

export class ConfigError extends Error {
  code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'ConfigError'
    this.code = code
  }
}

function normalizeEndpoint(rawEndpoint: string, bucket: string): string {
  const trimmed = rawEndpoint.trim().replace(/\/+$/, '')
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`

  let parsed: URL
  try {
    parsed = new URL(withProtocol)
  } catch {
    throw new ConfigError(
      'B2_INVALID_ENDPOINT',
      'Invalid B2_ENDPOINT URL. Expected format: https://s3.<region>.backblazeb2.com',
    )
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ConfigError('B2_INVALID_ENDPOINT', 'Invalid B2_ENDPOINT protocol. Must use https://')
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '')
  if (cleanPath && cleanPath !== `/${bucket}`) {
    throw new ConfigError(
      'B2_INVALID_ENDPOINT',
      'Invalid B2_ENDPOINT: do not include extra path segments or bucket names.',
    )
  }

  const host = parsed.host.startsWith(`${bucket}.`)
    ? parsed.host.slice(bucket.length + 1)
    : parsed.host

  return `${parsed.protocol}//${host}`
}

function getB2Config(): B2Config {
  const keyId = process.env.B2_KEY_ID?.trim()
  const appKey = process.env.B2_APP_KEY?.trim()
  const bucket = process.env.B2_BUCKET?.trim()
  const region = process.env.B2_REGION?.trim()
  const rawEndpoint = process.env.B2_ENDPOINT?.trim()

  const missing: string[] = []
  if (!keyId) missing.push('B2_KEY_ID')
  if (!appKey) missing.push('B2_APP_KEY')
  if (!bucket) missing.push('B2_BUCKET')
  if (!region) missing.push('B2_REGION')
  if (!rawEndpoint) missing.push('B2_ENDPOINT')

  if (missing.length > 0) {
    console.error('Backblaze B2 configuration error: missing env vars', { missing })
    throw new ConfigError(
      'B2_MISSING_ENV',
      `Missing Backblaze B2 environment variables: ${missing.join(', ')}`,
    )
  }

  const endpoint = normalizeEndpoint(rawEndpoint!, bucket!)

  return {
    keyId: keyId!,
    appKey: appKey!,
    bucket: bucket!,
    region: region!,
    endpoint,
  }
}

let cachedClient: { signature: string; client: S3Client } | null = null

function getS3Client(config: B2Config): S3Client {
  const signature = `${config.keyId}:${config.region}:${config.endpoint}`
  if (cachedClient && cachedClient.signature === signature) {
    return cachedClient.client
  }

  const client = new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: {
      accessKeyId: config.keyId,
      secretAccessKey: config.appKey,
    },
  })

  cachedClient = { signature, client }
  return client
}

export function sanitizeObjectKey(fileName: string): string {
  const baseName = fileName.split(/[\\/]/).pop() ?? 'file'
  const cleaned = baseName
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 120)

  const safeName = cleaned || 'file'
  return `uploads/${Date.now()}-${safeName}`
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

export interface UploadUrlRequest {
  fileName: unknown
  contentType: unknown
  size: unknown
}

export async function createPresignedUploadUrl(
  input: UploadUrlRequest,
): Promise<{ uploadUrl: string; key: string }> {
  const { fileName, contentType, size } = input

  if (typeof fileName !== 'string' || fileName.trim().length === 0) {
    throw new ValidationError('fileName is required.')
  }

  if (typeof contentType !== 'string' || !ALLOWED_MIME_TYPES.has(contentType)) {
    throw new ValidationError(
      'Unsupported file type. Allowed types: image/jpeg, image/png, image/webp, application/pdf.',
    )
  }

  const maxSize = getMaxUploadSizeBytes()
  if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) {
    throw new ValidationError('size must be a positive number of bytes.')
  }
  if (size > maxSize) {
    throw new ValidationError(`File exceeds maximum allowed size of ${maxSize} bytes.`)
  }

  const config = getB2Config()
  const client = getS3Client(config)
  const key = sanitizeObjectKey(fileName)

  const command = new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    ContentType: contentType,
  })

  const uploadUrl = await getSignedUrl(client, command, {
    expiresIn: UPLOAD_URL_EXPIRES_IN_SECONDS,
  })

  return { uploadUrl, key }
}

export async function createPresignedReadUrl(
  key: unknown,
): Promise<{ url: string; expiresIn: number }> {
  if (typeof key !== 'string' || key.trim().length === 0) {
    throw new ValidationError('key query parameter is required.')
  }

  const normalizedKey = key.trim()
  if (!normalizedKey.startsWith('uploads/') || normalizedKey.includes('..') || normalizedKey.includes('\0')) {
    throw new ValidationError('Invalid object key.')
  }

  const config = getB2Config()
  const client = getS3Client(config)

  const command = new GetObjectCommand({
    Bucket: config.bucket,
    Key: normalizedKey,
  })

  const url = await getSignedUrl(client, command, {
    expiresIn: READ_URL_EXPIRES_IN_SECONDS,
  })

  return { url, expiresIn: READ_URL_EXPIRES_IN_SECONDS }
}

export async function deleteB2Objects(keys: string[]): Promise<number> {
  const uniqueKeys = Array.from(
    new Set(keys.map((k) => k.trim()).filter((k) => k.length > 0)),
  )
  if (uniqueKeys.length === 0) {
    return 0
  }

  const config = getB2Config()
  const client = getS3Client(config)
  let deletedCount = 0

  for (let i = 0; i < uniqueKeys.length; i += 1000) {
    const batch = uniqueKeys.slice(i, i + 1000)
    await client.send(
      new DeleteObjectsCommand({
        Bucket: config.bucket,
        Delete: {
          Objects: batch.map((Key) => ({ Key })),
          Quiet: true,
        },
      }),
    )
    deletedCount += batch.length
  }

  return deletedCount
}
