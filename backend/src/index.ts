import 'dotenv/config'
import cors, { type CorsOptions } from 'cors'
import express from 'express'
import { createPresignedReadUrl, createPresignedUploadUrl, ValidationError } from './b2.js'

const app = express()
const port = Number(process.env.PORT) || 3001

const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean)

const VERCEL_PREVIEW_HOST_RE = /^onusandhan-[a-z0-9-]+-rudraneel-s-projects\.vercel\.app$/i

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) {
    return true
  }

  const normalized = origin.trim().replace(/\/+$/, '')
  if (allowedOrigins.includes(normalized)) {
    return true
  }

  try {
    const parsed = new URL(normalized)
    if (parsed.protocol !== 'https:') {
      return false
    }
    return (
      parsed.hostname === 'onusandhan-delta.vercel.app' ||
      VERCEL_PREVIEW_HOST_RE.test(parsed.hostname)
    )
  } catch {
    return false
  }
}

const corsOptions: CorsOptions = {
  origin(origin, callback) {
    callback(null, isAllowedOrigin(origin))
  },
  methods: ['GET', 'POST', 'PUT', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  optionsSuccessStatus: 204,
}

app.use(cors(corsOptions))
app.use(express.json({ limit: '1mb' }))

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.post('/api/upload-url', async (req, res) => {
  try {
    const result = await createPresignedUploadUrl(req.body ?? {})
    res.json(result)
  } catch (error) {
    if (error instanceof ValidationError) {
      res.status(400).json({ error: error.message })
      return
    }
    const message = error instanceof Error ? error.message : 'Failed to generate upload URL.'
    res.status(500).json({ error: message })
  }
})

app.get('/api/file-url', async (req, res) => {
  try {
    const result = await createPresignedReadUrl(req.query.key)
    res.json(result)
  } catch (error) {
    if (error instanceof ValidationError) {
      res.status(400).json({ error: error.message })
      return
    }
    const message = error instanceof Error ? error.message : 'Failed to generate file URL.'
    res.status(500).json({ error: message })
  }
})

if (!process.env.VERCEL) {
  app.listen(port, () => {
    console.log(`Storage signing server listening on http://localhost:${port}`)
  })
}

export { app }
export default app
