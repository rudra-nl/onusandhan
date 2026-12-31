import type { IncomingMessage, ServerResponse } from 'node:http'

let handlersRegistered = false
if (!handlersRegistered) {
  handlersRegistered = true
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled Promise Rejection in /api/index:', reason)
  })
  process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception in /api/index:', err)
  })
}

type ExpressLikeApp = (req: IncomingMessage, res: ServerResponse) => unknown

let cachedApp: ExpressLikeApp | null = null

async function loadApp(): Promise<ExpressLikeApp> {
  if (cachedApp) {
    return cachedApp
  }
  const mod = await import('../backend/dist/index.js')
  const app = (mod.default ?? mod.app) as ExpressLikeApp | undefined
  if (typeof app !== 'function') {
    throw new Error('Backend module did not export an Express application.')
  }
  cachedApp = app
  return app
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.url && req.url.split('?')[0] === '/api/health') {
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ ok: true }))
    return
  }

  try {
    const app = await loadApp()
    app(req, res)
  } catch (error) {
    const errObj = error instanceof Error ? error : new Error(String(error))
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String(error.code)
        : 'BOOTSTRAP_ERROR'

    console.error('Serverless bootstrap error in /api/index:', {
      code,
      name: errObj.name,
      message: errObj.message,
      stack: errObj.stack,
    })

    if (!res.headersSent) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json')
      res.end(
        JSON.stringify({
          error: errObj.message || 'Internal Server Error',
          stage: 'bootstrap',
          code,
        }),
      )
    }
  }
}
