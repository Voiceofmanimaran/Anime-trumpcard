import { handlers, prepareUserForRequest } from './d1-game.js'
import { GameError, verifyFirebaseToken } from './firestore.js'

export { handlers }

function statusForError(error) {
  return {
    unauthenticated: 401,
    'invalid-argument': 400,
    'failed-precondition': 412,
    'already-exists': 409,
    'not-found': 404,
    'permission-denied': 403,
    unavailable: 503,
    aborted: 409,
  }[error.code] || 500
}

function responseHeaders(origin, allowedOrigins) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  }
  if (origin && allowedOrigins.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
    headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type'
    headers['Access-Control-Max-Age'] = '86400'
  }
  return headers
}

function jsonResponse(body, status, headers) {
  return new Response(JSON.stringify(body), { status, headers })
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin')
    const allowedOrigins = new Set((env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean))
    const headers = responseHeaders(origin, allowedOrigins)

    if (origin && !allowedOrigins.has(origin)) {
      return jsonResponse({ error: { code: 'permission-denied', message: 'This origin is not allowed.' } }, 403, headers)
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers })
    }
    if (request.method !== 'POST') {
      return jsonResponse({ error: { code: 'not-found', message: 'Endpoint not found.' } }, 404, headers)
    }

    const route = new URL(request.url).pathname.replace(/^\/+|\/+$/g, '').replace(/^api\//, '')
    const handler = handlers[route]
    if (!handler) {
      return jsonResponse({ error: { code: 'not-found', message: 'Endpoint not found.' } }, 404, headers)
    }

    try {
      const authorization = request.headers.get('Authorization') || ''
      const idToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1]
      const user = await verifyFirebaseToken(idToken, env)
      const payload = await request.json()
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new GameError('invalid-argument', 'Request data must be an object.')
      }
      await prepareUserForRequest({
        db: env.DB,
        user,
        idToken,
        projectId: env.FIREBASE_PROJECT_ID,
      })
      const result = await handler(payload.data ?? {}, user, env.DB)
      return jsonResponse({ data: result }, 200, headers)
    } catch (error) {
      if (!(error instanceof GameError)) {
        console.error('Game API request failed:', error)
      }
      const code = error instanceof GameError ? error.code : 'internal'
      const message = error instanceof GameError
        ? error.message
        : 'The game service is temporarily unavailable. Please try again.'
      return jsonResponse({ error: { code, message } }, statusForError({ ...error, code }), headers)
    }
  },
}
