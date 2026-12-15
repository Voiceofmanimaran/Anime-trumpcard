import { callGameFunction } from './gameFunctions.js'

const usernamePattern = /^[A-Za-z0-9_]{3,16}$/

export async function ensurePlayerProfile(username) {
  const normalizedUsername = typeof username === 'string' ? username.trim() : ''
  if (!usernamePattern.test(normalizedUsername)) {
    throw new Error('Choose a username with 3–16 letters, numbers, or underscores.')
  }
  return callGameFunction('ensurePlayerProfile', { username: normalizedUsername })
}
