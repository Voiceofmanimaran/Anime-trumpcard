import { auth } from '../firebase.js'

const gameApiUrl = import.meta.env.VITE_GAME_API_URL?.trim().replace(/\/+$/, '')

export async function callGameFunction(name, data = {}) {
  if (!gameApiUrl) {
    const error = new Error('The D1 game API is not configured. Set VITE_GAME_API_URL to your deployed Cloudflare Worker URL.')
    error.code = 'unavailable'
    throw error
  }

  if (!auth?.currentUser) {
    const error = new Error('Sign in to continue.')
    error.code = 'unauthenticated'
    throw error
  }

  const idToken = await auth.currentUser.getIdToken()
  let response
  try {
    response = await fetch(`${gameApiUrl}/${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data }),
    })
  } catch {
    const error = new Error('The game service could not be reached. Check the Worker URL and your connection.')
    error.code = 'unavailable'
    throw error
  }

  const result = await response.json().catch(() => null)
  if (!response.ok || !result || !('data' in result)) {
    const apiError = result?.error
    const error = new Error(apiError?.message || 'The game service returned an invalid response.')
    error.code = apiError?.code || 'internal'
    throw error
  }
  return result.data
}
