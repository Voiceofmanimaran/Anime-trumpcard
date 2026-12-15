import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  deleteApp as deleteWebApp,
  initializeApp as initializeWebApp,
} from 'firebase/app'
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
} from 'firebase/auth'
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore as getWebFirestore,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import {
  connectFunctionsEmulator,
  getFunctions,
  httpsCallable,
} from 'firebase/functions'
import {
  deleteApp as deleteAdminApp,
  initializeApp as initializeAdminApp,
} from 'firebase-admin/app'
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore'
import { characters } from './shared/characters.js'
import { duplicateRewards } from './shared/gameLogic.js'

const projectId = process.env.GCLOUD_PROJECT || 'demo-anime-trump-card-test'
if (!projectId.startsWith('demo-')) {
  throw new Error('Emulator integration tests must use a demo-* project ID.')
}

const webApp = initializeWebApp({
  apiKey: 'emulator-only-api-key',
  authDomain: `${projectId}.firebaseapp.com`,
  projectId,
  appId: `1:${Date.now()}:web:emulator`,
}, 'web-emulator-test')
const auth = getAuth(webApp)
const webDb = getWebFirestore(webApp)
const functions = getFunctions(webApp, 'us-central1')
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(webDb, '127.0.0.1', 8081)
connectFunctionsEmulator(functions, '127.0.0.1', 5001)

const adminApp = initializeAdminApp({ projectId }, 'admin-emulator-test')
const adminDb = getAdminFirestore(adminApp)
let playerNumber = 0

const invoke = async (name, data = {}) => {
  const response = await httpsCallable(functions, name)(data)
  return response.data
}

const requestId = (purpose, suffix) => `${purpose}-emulator-test-${suffix}`

async function createPlayer() {
  playerNumber += 1
  const username = `Player${playerNumber}`
  const email = `player-${playerNumber}-${randomUUID()}@example.com`
  const credential = await createUserWithEmailAndPassword(auth, email, 'EmulatorPassword123!')
  const profileResult = await invoke('ensurePlayerProfile', { username })
  assert.equal(profileResult.username, username)
  const loginResult = await invoke('recordPlayerLogin')
  assert.equal(typeof loginResult.streak, 'number')
  return { uid: credential.user.uid, email, username }
}

async function expectFunctionError(action, code, message) {
  await assert.rejects(action, (error) => {
    assert.equal(error.code, `functions/${code}`)
    if (message) assert.match(error.message, new RegExp(message))
    return true
  })
}

async function verifyRegistrationAndRules() {
  const player = await createPlayer()
  const profileRef = doc(webDb, 'users', player.uid)
  const profile = await getDoc(profileRef)
  assert.equal(profile.get('uid'), player.uid)
  assert.equal(profile.get('email'), player.email)
  assert.equal(profile.get('coins'), 0)
  assert.equal(profile.get('freeSpinsRemaining'), 3)
  assert.equal(profile.get('totalMatches'), 0)
  assert.ok(profile.get('createdAt'))

  await assert.rejects(updateDoc(profileRef, { coins: 999999 }), (error) => error.code === 'permission-denied')
  return player
}

async function verifyOtherPlayerCannotRead(player) {
  await assert.rejects(
    getDoc(doc(webDb, 'users', player.uid)),
    (error) => error.code === 'permission-denied',
  )
}

async function verifyShop(player) {
  const userRef = adminDb.doc(`users/${player.uid}`)
  await userRef.update({ coins: 100000 })

  const purchaseId = requestId('shop-purchase', '0001')
  const purchase = await invoke('purchaseCard', { cardId: 'might-guy', requestId: purchaseId })
  assert.equal(purchase.success, true)
  assert.equal(purchase.balance, 80000)

  const retry = await invoke('purchaseCard', { cardId: 'might-guy', requestId: purchaseId })
  assert.equal(retry.idempotent, true)
  assert.equal((await userRef.get()).get('coins'), 80000)

  await expectFunctionError(
    invoke('purchaseCard', { cardId: 'might-guy', requestId: requestId('shop-duplicate', '0001') }),
    'already-exists',
    'You Already Own This Card',
  )
  await expectFunctionError(
    invoke('purchaseCard', { cardId: 'usopp', requestId: requestId('shop-common', '0001') }),
    'invalid-argument',
    'not available',
  )

  await userRef.update({ coins: 0 })
  await expectFunctionError(
    invoke('purchaseCard', { cardId: 'zenitsu-agatsuma', requestId: requestId('shop-insufficient', '0001') }),
    'failed-precondition',
    'Not Enough Coins',
  )

  const cardWriteRef = doc(webDb, 'users', player.uid, 'cards', 'another-card')
  await assert.rejects(setDoc(cardWriteRef, { cardId: 'another-card' }), (error) => error.code === 'permission-denied')
  const ledger = await getDocs(collection(webDb, 'users', player.uid, 'transactions'))
  assert.equal(ledger.size, 1)
  assert.equal(ledger.docs[0].get('amount'), -20000)
}

async function verifySpin(player) {
  const userRef = adminDb.doc(`users/${player.uid}`)
  const batch = adminDb.batch()
  for (const card of characters) {
    batch.set(userRef.collection('cards').doc(card.id), { cardId: card.id, source: 'emulator-test' })
  }
  await batch.commit()

  const results = []
  let expectedEarnings = 0
  for (let spin = 1; spin <= 3; spin += 1) {
    const id = requestId('spin-free', String(spin).padStart(4, '0'))
    const result = await invoke('spinForCard', { requestId: id })
    assert.equal(result.isFree, true)
    assert.equal(result.isDuplicate, true)
    assert.equal(result.duplicateCoins, duplicateRewards[result.rarity])
    results.push(result)
    expectedEarnings += result.duplicateCoins
    assert.equal((await userRef.get()).get('totalCoinsEarned'), expectedEarnings)

    if (spin === 1) {
      const retry = await invoke('spinForCard', { requestId: id })
      assert.equal(retry.idempotent, true)
      assert.equal(retry.cardId, result.cardId)
    }
  }

  assert.equal((await userRef.get()).get('freeSpinsRemaining'), 0)
  await userRef.update({ coins: 2000 })
  assert.equal((await userRef.get()).get('totalCoinsEarned'), expectedEarnings)
  const paidResult = await invoke('spinForCard', { requestId: requestId('spin-paid', '0001') })
  assert.equal(paidResult.isFree, false)
  assert.equal(paidResult.amountSpent, 2000)
  assert.equal(paidResult.duplicateCoins, duplicateRewards[paidResult.rarity])
  results.push(paidResult)
  expectedEarnings += paidResult.duplicateCoins
  const finalProfile = await userRef.get()
  assert.equal(finalProfile.get('totalCoinsEarned'), expectedEarnings, JSON.stringify({
    spinRewards: results.map(({ rarity, duplicateCoins, isFree }) => ({ rarity, duplicateCoins, isFree })),
    profile: finalProfile.data(),
  }))
  assert.equal(finalProfile.get('totalCoinsSpent'), 2000)
  assert.equal(finalProfile.get('coins'), 2000 - 2000 + paidResult.duplicateCoins)
  assert.equal((await userRef.collection('spinHistory').get()).size, 4)
}

async function verifyDayOneReward(player) {
  const userRef = adminDb.doc(`users/${player.uid}`)
  const today = new Date().toISOString().slice(0, 10)
  const todayStatus = await invoke('getDailyRewardStatus')
  assert.equal(todayStatus.claimed, false)
  assert.equal(todayStatus.day, 1)
  assert.equal(todayStatus.coins, 100)

  const firstClaim = await invoke('claimDailyReward')
  assert.equal(firstClaim.day, 1)
  assert.equal(firstClaim.coins, 100)
  const duplicateClaim = await invoke('claimDailyReward')
  assert.equal(duplicateClaim.alreadyClaimed, true)
  assert.equal((await userRef.get()).get('coins'), 100)
}

async function verifyDaySevenDuplicateReward(player) {
  const userRef = adminDb.doc(`users/${player.uid}`)
  const today = new Date().toISOString().slice(0, 10)
  const yesterday = new Date(Date.parse(`${today}T00:00:00.000Z`) - 86400000).toISOString().slice(0, 10)
  await userRef.update({ coins: 0, dailyStreak: 6, lastLoginDate: yesterday })
  const rareBatch = adminDb.batch()
  for (const card of characters.filter((character) => character.rarity === 'B')) {
    rareBatch.set(userRef.collection('cards').doc(card.id), { cardId: card.id, source: 'emulator-test' })
  }
  await rareBatch.commit()
  const daySeven = await invoke('claimDailyReward')
  assert.equal(daySeven.day, 7)
  assert.equal(daySeven.coins, 700)
  assert.equal(daySeven.duplicateCoins, 10000)
  assert.equal((await userRef.get()).get('coins'), 10700)

  const daySevenStatus = await invoke('getDailyRewardStatus')
  assert.equal(daySevenStatus.claimed, true)
  assert.deepEqual(daySevenStatus.claimedDays, [7])
}

async function verifyDayThirty(player) {
  const userRef = adminDb.doc(`users/${player.uid}`)
  const today = new Date().toISOString().slice(0, 10)
  const yesterday = new Date(Date.parse(`${today}T00:00:00.000Z`) - 86400000).toISOString().slice(0, 10)
  await userRef.update({ coins: 0, dailyStreak: 29, lastLoginDate: yesterday })
  const result = await invoke('claimDailyReward')
  assert.equal(result.day, 30)
  assert.equal(result.coins, 13000)
  assert.equal((await userRef.get()).get('coins'), 13000)
}

async function verifyMissedLoginResetsStreak(player) {
  const userRef = adminDb.doc(`users/${player.uid}`)
  const today = new Date().toISOString().slice(0, 10)
  const twoDaysAgo = new Date(Date.parse(`${today}T00:00:00.000Z`) - 2 * 86400000).toISOString().slice(0, 10)
  await userRef.update({ coins: 0, dailyStreak: 12, lastLoginDate: twoDaysAgo })
  const login = await invoke('recordPlayerLogin')
  assert.equal(login.streak, 1)
  const reward = await invoke('claimDailyReward')
  assert.equal(reward.day, 1)
  assert.equal(reward.coins, 100)
}

async function verifyComputerBattles(player) {
  const userRef = adminDb.doc(`users/${player.uid}`)
  const ownedCards = adminDb.batch()
  for (const card of characters) {
    ownedCards.set(userRef.collection('cards').doc(card.id), { cardId: card.id, source: 'emulator-test' })
  }
  await ownedCards.commit()

  await userRef.update({ coins: 9 })
  await expectFunctionError(
    invoke('startComputerBattle', {
      difficulty: 'easy',
      selectedCardIds: ['saitama', 'itachi-uchiha', 'izuku-midoriya'],
      requestId: requestId('computer-battle-insufficient', '0001'),
    }),
    'failed-precondition',
    'enough coins',
  )
  await expectFunctionError(
    invoke('startComputerBattle', {
      difficulty: 'easy',
      selectedCardIds: ['saitama', 'saitama', 'izuku-midoriya'],
      requestId: requestId('computer-battle-invalid-deck', '0001'),
    }),
    'invalid-argument',
    'exactly three',
  )

  for (const [difficulty, entryFee, expectedReward] of [
    ['easy', 10, 100],
    ['hard', 20, 250],
    ['extreme', 30, 400],
  ]) {
    const startingCoins = 1000
    await userRef.update({ coins: startingCoins })
    const selectedCardIds = ['saitama', 'itachi-uchiha', 'izuku-midoriya']
    const matchId = requestId('computer-battle-start', difficulty)
    const start = await invoke('startComputerBattle', {
      difficulty,
      selectedCardIds,
      requestId: matchId,
    })
    assert.equal(start.idempotent, false)
    assert.equal(start.battle.entryFee, entryFee)
    assert.equal(start.battle.playerDeckCount, 3)
    assert.equal(start.battle.computerDeckCount, 3)
    assert.equal(start.battle.challenger, start.battle.tossWinner)
    assert.equal(Object.hasOwn(start.battle, 'computerDeck'), false)
    assert.equal(Object.hasOwn(start.battle, 'computerActiveCard'), false)
    assert.equal((await userRef.get()).get('coins'), startingCoins - entryFee)

    const retry = await invoke('startComputerBattle', {
      difficulty,
      selectedCardIds,
      requestId: matchId,
    })
    assert.equal(retry.idempotent, true)
    assert.equal((await userRef.get()).get('coins'), startingCoins - entryFee)

    const matchRef = userRef.collection('computerBattles').doc(matchId)
    const privateState = await matchRef.get()
    assert.equal(privateState.get('computerDeck').length, 3)
    assert.equal(privateState.get('computerDeck').some((cardId) => selectedCardIds.includes(cardId)), false)
    assert.equal(privateState.get('tossWinner'), start.battle.tossWinner)
    const active = await invoke('getActiveComputerBattle')
    assert.equal(active.battle.matchId, matchId)
    await assert.rejects(
      getDoc(doc(webDb, 'users', player.uid, 'computerBattles', matchId)),
      (error) => error.code === 'permission-denied',
    )
    await assert.rejects(
      setDoc(doc(webDb, 'users', player.uid, 'computerBattles', 'forged-match'), { status: 'completed' }),
      (error) => error.code === 'permission-denied',
    )

    let battle = start.battle
    let turn = 0
    let lastAction = null
    while (battle.status === 'active' && turn < 80) {
      const actionId = requestId('computer-battle-action', `${difficulty}-${String(turn).padStart(3, '0')}`)
      lastAction = battle.challenger === 'player'
        ? { name: 'chooseComputerBattleAttribute', data: { matchId, attribute: 'attack', requestId: actionId } }
        : { name: 'advanceComputerBattle', data: { matchId, requestId: actionId } }
      const result = await invoke(lastAction.name, lastAction.data)
      battle = result.battle
      assert.equal(Object.hasOwn(battle, 'computerDeck'), false)
      assert.equal(battle.playerDeckCount + battle.computerDeckCount, 6)
      turn += 1
    }

    assert.equal(battle.status, 'completed', `${difficulty} battle did not finish in ${turn} actions`)
    assert.ok(battle.roundsPlayed > 0)
    assert.ok(['player', 'computer'].includes(battle.finalResult.winner))
    assert.equal(
      battle.finalResult.coinsEarned,
      battle.finalResult.winner === 'player' ? expectedReward : 0,
    )
    const finalProfile = await userRef.get()
    assert.equal(finalProfile.get('coins'), startingCoins - entryFee + battle.finalResult.coinsEarned)
    assert.equal(finalProfile.get('activeComputerBattleId'), null)
    assert.equal((await userRef.collection('transactions').doc(`battle-${matchId}-entry`).get()).exists, true)
    assert.equal(
      (await userRef.collection('transactions').doc(`battle-${matchId}-reward`).get()).exists,
      battle.finalResult.winner === 'player',
    )

    const history = await invoke('getComputerBattleHistory', { limit: 25 })
    const savedMatch = history.matches.find((match) => match.matchId === matchId)
    assert.ok(savedMatch)
    assert.equal(savedMatch.winner, battle.finalResult.winner)
    assert.equal(Object.hasOwn(savedMatch, 'computerDeck'), false)

    if (lastAction) {
      const actionRetry = await invoke(lastAction.name, lastAction.data)
      assert.equal(actionRetry.idempotent, true)
      assert.equal((await userRef.get()).get('coins'), startingCoins - entryFee + battle.finalResult.coinsEarned)
    }
  }

  const seedOneCardMatch = async ({ matchId, difficulty, playerCardId, computerCardId, challenger }) => {
    await userRef.update({ coins: 500, activeComputerBattleId: matchId })
    await userRef.collection('computerBattles').doc(matchId).set({
      difficulty,
      status: 'active',
      selectedCardIds: [
        playerCardId,
        ...characters
          .map(({ id }) => id)
          .filter((id) => id !== playerCardId && id !== computerCardId)
          .slice(0, 2),
      ],
      playerDeck: [playerCardId],
      computerDeck: [computerCardId],
      tossWinner: challenger,
      challenger,
      roundNumber: 1,
      roundsPlayed: 0,
      consecutiveTies: 0,
      playerAttributeCounts: {},
      roundHistory: [],
      lastResult: null,
      finalResult: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
  }

  const victoryId = requestId('computer-battle-forced-win', '0001')
  const victoryActionId = requestId('computer-battle-win-action', '0001')
  await seedOneCardMatch({
    matchId: victoryId,
    difficulty: 'easy',
    playerCardId: 'saitama',
    computerCardId: 'mineta',
    challenger: 'player',
  })
  const victory = await invoke('chooseComputerBattleAttribute', {
    matchId: victoryId,
    attribute: 'attack',
    requestId: victoryActionId,
  })
  assert.equal(victory.battle.finalResult.winner, 'player')
  assert.equal(victory.battle.finalResult.coinsEarned, 100)
  assert.equal((await userRef.get()).get('coins'), 600)
  const victoryRetry = await invoke('chooseComputerBattleAttribute', {
    matchId: victoryId,
    attribute: 'attack',
    requestId: victoryActionId,
  })
  assert.equal(victoryRetry.idempotent, true)
  assert.equal((await userRef.get()).get('coins'), 600)

  const defeatId = requestId('computer-battle-forced-loss', '0001')
  await seedOneCardMatch({
    matchId: defeatId,
    difficulty: 'extreme',
    playerCardId: 'mineta',
    computerCardId: 'saitama',
    challenger: 'computer',
  })
  const defeat = await invoke('advanceComputerBattle', {
    matchId: defeatId,
    requestId: requestId('computer-battle-loss-action', '0001'),
  })
  assert.equal(defeat.battle.finalResult.winner, 'computer')
  assert.equal(defeat.battle.finalResult.coinsEarned, 0)
  assert.equal((await userRef.get()).get('coins'), 500)
  assert.equal(
    (await userRef.collection('transactions').doc(`battle-${defeatId}-reward`).get()).exists,
    false,
  )
}

try {
  const shopPlayer = await verifyRegistrationAndRules()
  await verifyShop(shopPlayer)
  const spinPlayer = await createPlayer()
  await verifyOtherPlayerCannotRead(shopPlayer)
  await verifySpin(spinPlayer)
  const dayOnePlayer = await createPlayer()
  await verifyDayOneReward(dayOnePlayer)
  const daySevenPlayer = await createPlayer()
  await verifyDaySevenDuplicateReward(daySevenPlayer)

  const dayThirtyPlayer = await createPlayer()
  await verifyDayThirty(dayThirtyPlayer)
  const missedLoginPlayer = await createPlayer()
  await verifyMissedLoginResetsStreak(missedLoginPlayer)
  const battlePlayer = await createPlayer()
  await verifyComputerBattles(battlePlayer)

  console.log('Firebase emulator integration checks passed: auth profile, owner-only reads/writes, shop, spins, daily rewards, UTC streaks, and computer battles.')
} finally {
  await deleteWebApp(webApp)
  await deleteAdminApp(adminApp)
}
