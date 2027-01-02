import cors, { type CorsOptions } from 'cors'
import express from 'express'
import {
  ConfigError,
  createPresignedReadUrl,
  createPresignedUploadUrl,
  ValidationError,
} from './b2.js'
import {
  createCompetitionInFirestore,
  deleteCompetitionInFirestore,
  deleteUserRole,
  getEnrichedCompetitionSubmissions,
  updateCompetitionDeadlineInFirestore,
  upsertUserRole,
  verifyAdminOrOwnerCaller,
  verifyModeratorCaller,
  verifyOwnerCaller,
} from './firebaseAdmin.js'
import {
  assertNoExistingSubmission,
  AuthError,
  ConflictError,
  getUserRoleFromBackend,
  verifyFirebaseIdToken,
} from './firebaseAuth.js'

const app = express()
const port = Number(process.env.PORT) || 3001

app.get('/api/health', (_req, res) => {
  res.status(200).json({ ok: true })
})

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
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  optionsSuccessStatus: 204,
}

app.use(cors(corsOptions))
app.use(express.json({ limit: '1mb' }))

app.get('/api/me/role', async (req, res, next) => {
  try {
    const { uid, email, token } = await verifyFirebaseIdToken(req.headers.authorization)
    const role = await getUserRoleFromBackend(uid, email, token)
    res.json({ uid, email: email ?? null, role, isOwner: role === 'owner' })
  } catch (error) {
    next(error)
  }
})

app.post('/api/moderator/roles', async (req, res, next) => {
  try {
    const caller = await verifyModeratorCaller(req.headers.authorization)
    const result = await upsertUserRole({
      uid: req.body?.uid,
      email: req.body?.email,
      role: req.body?.role,
      updatedBy: caller.uid,
    })
    res.json({ ok: true, ...result })
  } catch (error) {
    next(error)
  }
})

app.delete('/api/moderator/roles/:uid', async (req, res, next) => {
  try {
    const caller = await verifyModeratorCaller(req.headers.authorization)
    if (req.params.uid === caller.uid) {
      throw new ValidationError('You cannot remove your own owner role.')
    }
    const result = await deleteUserRole(req.params.uid)
    res.json({ ok: true, ...result })
  } catch (error) {
    next(error)
  }
})

app.post('/api/competitions', async (req, res, next) => {
  try {
    const caller = await verifyAdminOrOwnerCaller(req.headers.authorization)
    const created = await createCompetitionInFirestore({
      title: req.body?.title,
      theme: req.body?.theme,
      category: req.body?.category,
      startDate: req.body?.startDate,
      endDate: req.body?.endDate,
      startTimestampMs: req.body?.startTimestampMs,
      endTimestampMs: req.body?.endTimestampMs,
      imageFileKey: req.body?.imageFileKey,
      imageContentType: req.body?.imageContentType,
      createdBy: caller.uid,
    })
    res.status(201).json(created)
  } catch (error) {
    next(error)
  }
})

app.patch('/api/competitions/:id/deadline', async (req, res, next) => {
  try {
    await verifyAdminOrOwnerCaller(req.headers.authorization)
    await updateCompetitionDeadlineInFirestore({
      competitionId: req.params.id,
      endDate: req.body?.endDate,
      endTimestampMs: req.body?.endTimestampMs,
    })
    res.json({ ok: true })
  } catch (error) {
    next(error)
  }
})

app.delete('/api/competitions/:id', async (req, res, next) => {
  try {
    await verifyOwnerCaller(req.headers.authorization)
    const result = await deleteCompetitionInFirestore(req.params.id)
    res.status(200).json({ ok: true, ...result })
  } catch (error) {
    next(error)
  }
})

app.get('/api/competitions/:id/submissions', async (req, res, next) => {
  try {
    await verifyAdminOrOwnerCaller(req.headers.authorization)
    const submissions = await getEnrichedCompetitionSubmissions(req.params.id)
    res.json({ submissions })
  } catch (error) {
    next(error)
  }
})

app.post('/api/upload-url', async (req, res, next) => {
  try {
    const { uid, token } = await verifyFirebaseIdToken(req.headers.authorization)
    const rawCompetitionId = req.body?.competitionId
    if (rawCompetitionId !== undefined && rawCompetitionId !== null && String(rawCompetitionId).trim() !== '') {
      await assertNoExistingSubmission(uid, String(rawCompetitionId).trim(), token)
    }

    const result = await createPresignedUploadUrl(req.body ?? {})
    res.json(result)
  } catch (error) {
    next(error)
  }
})

app.get('/api/file-url', async (req, res, next) => {
  try {
    const result = await createPresignedReadUrl(req.query.key)
    res.json(result)
  } catch (error) {
    next(error)
  }
})

app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const errorObj = err instanceof Error ? err : new Error(String(err))

  if (err instanceof ValidationError) {
    res.status(400).json({ error: errorObj.message, stage: 'validation', code: 'VALIDATION_ERROR' })
    return
  }

  if (err instanceof AuthError) {
    res.status(err.status).json({ error: errorObj.message, stage: 'auth', code: err.code })
    return
  }

  if (err instanceof ConflictError) {
    res.status(409).json({ error: errorObj.message, stage: 'conflict', code: err.code })
    return
  }

  const errorCode = err instanceof ConfigError ? err.code : 'INTERNAL_SERVER_ERROR'
  const stage = err instanceof ConfigError
    ? err.code.startsWith('FIREBASE_ADMIN')
      ? 'firebase_admin_config'
      : 'b2_config'
    : 'handler'

  console.error('Unhandled API error', {
    method: req.method,
    path: req.path,
    stage,
    code: errorCode,
    name: errorObj.name,
    message: errorObj.message,
    stack: errorObj.stack,
  })

  if (res.headersSent) {
    return
  }

  res.status(500).json({
    error: errorObj.message || 'Internal Server Error',
    stage,
    code: errorCode,
  })
})

if (!process.env.VERCEL) {
  import('dotenv/config')
    .catch(() => {})
    .finally(() => {
      app.listen(port, () => {
        console.log(`Storage signing server listening on http://localhost:${port}`)
      })
    })
}

export { app }
export default app
