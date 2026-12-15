import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth'
import { auth } from '../firebase.js'
import { ensurePlayerProfile } from './playerProfile.js'

function googleUsername(user) {
  const displayName = user.displayName || user.email?.split('@')[0] || ''
  const username = displayName.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16)

  if (username.length >= 3) return username
  return `Player${user.uid.replace(/[^A-Za-z0-9]/g, '').slice(0, 10)}`
}

async function ensureGooglePlayerProfile(user) {
  await ensurePlayerProfile(googleUsername(user))
}

export async function registerWithEmail({ username, email, password }) {
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password)
  await updateProfile(credential.user, { displayName: username.trim() })
  await ensurePlayerProfile(username)
  return credential.user
}

export async function signInWithEmail({ email, password, rememberMe }) {
  await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence)
  return signInWithEmailAndPassword(auth, email.trim(), password)
}

export async function signInWithGoogle({ rememberMe }) {
  await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence)
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  const credential = await signInWithPopup(auth, provider)
  await ensureGooglePlayerProfile(credential.user)
  return credential.user
}

export function sendPasswordReset(email) {
  return sendPasswordResetEmail(auth, email.trim())
}
