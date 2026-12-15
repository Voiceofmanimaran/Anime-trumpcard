const FIREBASE_SIGNING_KEYS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
const FIRESTORE_BASE_URL = 'https://firestore.googleapis.com/v1'

let cachedFirebaseSigningKeys = null
let cachedFirebaseSigningKeysExpiresAt = 0

export class GameError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'GameError'
    this.code = code
  }
}

function base64UrlDecode(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='))
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

function parseJwt(token) {
  const parts = token.split('.')
  if (parts.length !== 3) throw new GameError('unauthenticated', 'Sign in to continue.')

  try {
    return {
      header: JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0]))),
      claims: JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1]))),
      signature: base64UrlDecode(parts[2]),
      signedContent: `${parts[0]}.${parts[1]}`,
    }
  } catch {
    throw new GameError('unauthenticated', 'Sign in to continue.')
  }
}

async function getFirebaseSigningKeys() {
  if (cachedFirebaseSigningKeys && cachedFirebaseSigningKeysExpiresAt > Date.now()) {
    return cachedFirebaseSigningKeys
  }

  const response = await fetch(FIREBASE_SIGNING_KEYS_URL)
  if (!response.ok) throw new GameError('unavailable', 'Firebase sign-in verification is temporarily unavailable.')
  const keySet = await response.json()
  const cacheControl = response.headers.get('Cache-Control') || ''
  const maxAge = Number(cacheControl.match(/max-age=(\d+)/i)?.[1] || 3600)
  cachedFirebaseSigningKeys = keySet.keys || []
  cachedFirebaseSigningKeysExpiresAt = Date.now() + maxAge * 1000
  return cachedFirebaseSigningKeys
}

export async function verifyFirebaseToken(idToken, env) {
  if (typeof idToken !== 'string' || !idToken) {
    throw new GameError('unauthenticated', 'Sign in to continue.')
  }

  const { header, claims, signature, signedContent } = parseJwt(idToken)
  const now = Math.floor(Date.now() / 1000)
  if (header.alg !== 'RS256'
    || typeof header.kid !== 'string'
    || claims.aud !== env.FIREBASE_PROJECT_ID
    || claims.iss !== `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`
    || typeof claims.sub !== 'string'
    || !claims.sub
    || claims.sub.length > 128
    || !Number.isFinite(claims.exp)
    || claims.exp <= now
    || !Number.isFinite(claims.iat)
    || claims.iat > now + 60
    || !Number.isFinite(claims.auth_time)
    || claims.auth_time > now + 60) {
    throw new GameError('unauthenticated', 'Sign in to continue.')
  }

  let keySet = await getFirebaseSigningKeys()
  let jwk = keySet.find((key) => key.kid === header.kid)
  if (!jwk) {
    cachedFirebaseSigningKeysExpiresAt = 0
    keySet = await getFirebaseSigningKeys()
    jwk = keySet.find((key) => key.kid === header.kid)
  }
  if (!jwk) throw new GameError('unauthenticated', 'Your sign-in could not be verified.')
  const publicKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const signatureIsValid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    publicKey,
    signature,
    new TextEncoder().encode(signedContent),
  )
  if (!signatureIsValid) throw new GameError('unauthenticated', 'Your sign-in could not be verified.')

  return {
    uid: claims.sub,
    email: typeof claims.email === 'string' ? claims.email : '',
    name: typeof claims.name === 'string' ? claims.name : '',
    picture: typeof claims.picture === 'string' ? claims.picture : null,
  }
}

function decodeValue(value) {
  if ('nullValue' in value) return null
  if ('stringValue' in value) return value.stringValue
  if ('booleanValue' in value) return value.booleanValue
  if ('integerValue' in value) return Number(value.integerValue)
  if ('doubleValue' in value) return value.doubleValue
  if ('timestampValue' in value) return new Date(value.timestampValue)
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decodeValue)
  if ('mapValue' in value) return decodeFirestoreFields(value.mapValue.fields || {})
  return undefined
}

function decodeFirestoreFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decodeValue(value)]))
}

export class DocumentSnapshot {
  constructor(path, document) {
    this.id = path.split('/').at(-1)
    this.exists = Boolean(document)
    this._data = document ? decodeFirestoreFields(document.fields || {}) : null
  }

  data() {
    return this._data
  }

  get(field) {
    return this._data?.[field]
  }
}

function firestorePath(projectId, path) {
  return `${FIRESTORE_BASE_URL}/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`
}

async function ownerRead(url, idToken, allowNotFound = false) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${idToken}` },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    if (allowNotFound && response.status === 404 && /document .*not found/i.test(body.error?.message || '')) {
      return null
    }
    if (response.status === 401 || response.status === 403) {
      throw new GameError(
        'failed-precondition',
        'Your existing Firestore player data could not be read. Confirm Firestore is enabled and your signed-in account has owner read access.',
      )
    }
    throw new GameError(
      response.status === 404 ? 'failed-precondition' : 'unavailable',
      response.status === 404
        ? 'Firestore could not confirm whether legacy player data exists. Verify the configured Firebase project and Firestore database.'
        : body.error?.message || 'Existing Firestore data could not be migrated.',
    )
  }
  return response.json()
}

async function listLegacyCollection(projectId, uid, collectionId, idToken, maxCount = Number.POSITIVE_INFINITY) {
  const documents = []
  let pageToken = ''
  do {
    const url = new URL(firestorePath(projectId, `users/${uid}/${collectionId}`))
    url.searchParams.set('pageSize', '1000')
    if (pageToken) url.searchParams.set('pageToken', pageToken)
    const page = await ownerRead(url.toString(), idToken, true)
    if (!page) break
    for (const document of page.documents || []) {
      const path = document.name.split('/documents/')[1]
      const snapshot = new DocumentSnapshot(path, document)
      documents.push({ id: snapshot.id, data: snapshot.data() })
      if (documents.length >= maxCount) return documents
    }
    pageToken = page.nextPageToken || ''
  } while (pageToken)
  return documents
}

export async function readLegacyPlayerData({ idToken, projectId, uid }) {
  const document = await ownerRead(firestorePath(projectId, `users/${uid}`), idToken, true)
  const [cards, transactions, dailyRewards, spinHistory] = await Promise.all([
    listLegacyCollection(projectId, uid, 'cards', idToken),
    listLegacyCollection(projectId, uid, 'transactions', idToken, 2001),
    listLegacyCollection(projectId, uid, 'dailyRewards', idToken),
    listLegacyCollection(projectId, uid, 'spinHistory', idToken, 2001),
  ])
  if (!document) {
    if (cards.length || transactions.length || dailyRewards.length || spinHistory.length) {
      throw new GameError(
        'failed-precondition',
        'Legacy Firestore player records exist without a readable profile. Contact support before creating a new profile so progress is not lost.',
      )
    }
    return null
  }
  const profile = new DocumentSnapshot(`users/${uid}`, document).data()
  return { profile, cards, transactions, dailyRewards, spinHistory }
}

export function resetFirebaseSigningKeyCacheForTests() {
  cachedFirebaseSigningKeys = null
  cachedFirebaseSigningKeysExpiresAt = 0
}
