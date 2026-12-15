import { randomInt } from 'node:crypto'
import { initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { setGlobalOptions } from 'firebase-functions/v2'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { characters, getCharacterById, shopPrices } from './shared/characters.js'
import {
  battleAttributes,
  chooseComputerBattleAttribute as chooseStrategicBattleAttribute,
  computerBattleDifficulties,
  isValidBattleDeck,
  maxConsecutiveBattleTies,
  resolveComputerBattleRound,
  selectComputerBattleDeck,
} from './shared/computerBattle.js'
import {
  dailyRewardForDay,
  duplicateRewards,
  initialFreeSpins,
  nextDailyStreak,
  rarityFromRoll,
  spinCost,
  utcDateString,
} from './shared/gameLogic.js'

initializeApp()
setGlobalOptions({ region: 'us-central1', maxInstances: 10 })

const db = getFirestore()
const rareCharacters = characters.filter((character) => character.rarity === 'B')
const usernamePattern = /^[A-Za-z0-9_]{3,16}$/
const requestIdPattern = /^[A-Za-z0-9_-]{20,80}$/

function requireUser(request) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in to continue.')
  }

  return request.auth.uid
}

function requireRequestId(value) {
  if (typeof value !== 'string' || !requestIdPattern.test(value)) {
    throw new HttpsError('invalid-argument', 'A valid request ID is required.')
  }

  return value
}

function requireProfile(snapshot) {
  if (!snapshot.exists) {
    throw new HttpsError('failed-precondition', 'Finish setting up your player profile first.')
  }

  return snapshot.data()
}

function selectRandomCard() {
  const rarity = rarityFromRoll(randomInt(10000))
  const pool = characters.filter((character) => character.rarity === rarity)
  if (pool.length === 0) {
    throw new HttpsError('internal', `No characters are configured for rarity ${rarity}.`)
  }

  return pool[randomInt(pool.length)]
}

function ledgerRecord({ type, amount, description, balanceAfter, cardId = null, createdAt = FieldValue.serverTimestamp() }) {
  return { type, amount, description, balanceAfter, cardId, createdAt }
}

export const ensurePlayerProfile = onCall(async (request) => {
  const uid = requireUser(request)
  const username = request.data?.username

  if (typeof username !== 'string' || !usernamePattern.test(username.trim())) {
    throw new HttpsError('invalid-argument', 'Username must be 3–16 letters, numbers, or underscores.')
  }

  const normalizedUsername = username.trim()
  const usernameId = normalizedUsername.toLowerCase()
  const userRef = db.doc(`users/${uid}`)
  const usernameRef = db.doc(`usernames/${usernameId}`)
  const email = typeof request.auth.token.email === 'string' ? request.auth.token.email : ''

  return db.runTransaction(async (transaction) => {
    const [userSnapshot, usernameSnapshot] = await Promise.all([
      transaction.get(userRef),
      transaction.get(usernameRef),
    ])

    if (userSnapshot.exists) {
      return { created: false, username: userSnapshot.get('username') }
    }

    if (usernameSnapshot.exists && usernameSnapshot.get('uid') !== uid) {
      throw new HttpsError('already-exists', 'That username is already taken.')
    }

    const profile = {
      uid,
      username: normalizedUsername,
      usernameLower: usernameId,
      email,
      displayName: typeof request.auth.token.name === 'string' ? request.auth.token.name : normalizedUsername,
      photoURL: typeof request.auth.token.picture === 'string' ? request.auth.token.picture : null,
      coins: 0,
      totalCoinsEarned: 0,
      totalCoinsSpent: 0,
      totalMatches: 0,
      totalWins: 0,
      dailyStreak: 0,
      lastLoginDate: null,
      freeSpinsRemaining: initialFreeSpins,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }

    transaction.set(usernameRef, { uid, username: normalizedUsername })
    transaction.set(userRef, profile)

    return { created: true, username: normalizedUsername }
  })
})

export const recordPlayerLogin = onCall(async (request) => {
  const uid = requireUser(request)
  const today = utcDateString()
  const userRef = db.doc(`users/${uid}`)

  return db.runTransaction(async (transaction) => {
    const userSnapshot = await transaction.get(userRef)
    const profile = requireProfile(userSnapshot)

    if (profile.lastLoginDate === today) {
      return { date: today, streak: profile.dailyStreak ?? 1, alreadyRecorded: true }
    }

    const streak = nextDailyStreak(profile.dailyStreak, profile.lastLoginDate, today)
    transaction.update(userRef, {
      lastLoginDate: today,
      dailyStreak: streak,
      updatedAt: FieldValue.serverTimestamp(),
    })

    return { date: today, streak, alreadyRecorded: false }
  })
})

export const getDailyRewardStatus = onCall(async (request) => {
  const uid = requireUser(request)
  const today = utcDateString()
  const userRef = db.doc(`users/${uid}`)
  const rewardRef = db.doc(`users/${uid}/dailyRewards/${today}`)
  const [userSnapshot, rewardSnapshot, historySnapshot] = await Promise.all([
    userRef.get(),
    rewardRef.get(),
    db.collection(`users/${uid}/dailyRewards`).orderBy('date', 'desc').limit(30).get(),
  ])
  const profile = requireProfile(userSnapshot)
  const day = rewardSnapshot.exists
    ? rewardSnapshot.get('day')
    : nextDailyStreak(profile.dailyStreak, profile.lastLoginDate, today)
  const todayMilliseconds = Date.parse(`${today}T00:00:00.000Z`)
  const streakStartMilliseconds = todayMilliseconds - (day - 1) * 24 * 60 * 60 * 1000
  const claimedDays = historySnapshot.docs
    .map((snapshot) => snapshot.get('date'))
    .filter((date) => {
      const dateMilliseconds = Date.parse(`${date}T00:00:00.000Z`)
      return dateMilliseconds >= streakStartMilliseconds && dateMilliseconds <= todayMilliseconds
    })
    .map((date) => 1 + (Date.parse(`${date}T00:00:00.000Z`) - streakStartMilliseconds) / (24 * 60 * 60 * 1000))

  if (rewardSnapshot.exists) {
    const reward = rewardSnapshot.data()
    return {
      today,
      claimed: true,
      day: reward.day,
      coins: reward.coins,
      cardId: reward.cardId ?? null,
      duplicateCoins: reward.duplicateCoins ?? 0,
      claimedDays,
    }
  }

  return {
    today,
    claimed: false,
    day,
    coins: dailyRewardForDay(day).coins,
    grantsRareCard: day % 7 === 0,
    claimedDays,
  }
})

export const claimDailyReward = onCall(async (request) => {
  const uid = requireUser(request)
  const today = utcDateString()
  const userRef = db.doc(`users/${uid}`)
  const rewardRef = db.doc(`users/${uid}/dailyRewards/${today}`)
  const dailyLedgerRef = db.doc(`users/${uid}/transactions/daily-${today}`)
  const duplicateLedgerRef = db.doc(`users/${uid}/transactions/daily-duplicate-${today}`)

  return db.runTransaction(async (transaction) => {
    const [userSnapshot, rewardSnapshot] = await Promise.all([
      transaction.get(userRef),
      transaction.get(rewardRef),
    ])
    const profile = requireProfile(userSnapshot)

    if (rewardSnapshot.exists) {
      const existing = rewardSnapshot.data()
      return {
        alreadyClaimed: true,
        today,
        day: existing.day,
        coins: existing.coins,
        cardId: existing.cardId ?? null,
        cardName: existing.cardName ?? null,
        duplicateCoins: existing.duplicateCoins ?? 0,
      }
    }

    const day = nextDailyStreak(profile.dailyStreak, profile.lastLoginDate, today)
    const reward = dailyRewardForDay(day)
    const card = reward.grantsRareCard
      ? rareCharacters[randomInt(rareCharacters.length)]
      : null
    const ownedCardRef = card ? db.doc(`users/${uid}/cards/${card.id}`) : null
    const ownedCardSnapshot = ownedCardRef ? await transaction.get(ownedCardRef) : null
    const duplicateCoins = card && ownedCardSnapshot.exists ? 10000 : 0
    const balanceBefore = profile.coins ?? 0
    const balanceAfter = balanceBefore + reward.coins + duplicateCoins
    const totalCoinsEarned = (profile.totalCoinsEarned ?? 0) + reward.coins + duplicateCoins

    transaction.update(userRef, {
      coins: balanceAfter,
      totalCoinsEarned,
      dailyStreak: day,
      lastLoginDate: today,
      updatedAt: FieldValue.serverTimestamp(),
    })

    transaction.set(dailyLedgerRef, ledgerRecord({
      type: 'daily_reward',
      amount: reward.coins,
      description: day === 30 ? 'Day 30 login reward and milestone bonus' : `Day ${day} login reward`,
      balanceAfter: balanceBefore + reward.coins,
    }))

    if (card && !ownedCardSnapshot.exists) {
      transaction.create(ownedCardRef, {
        cardId: card.id,
        characterName: card.name,
        rarity: card.rarity,
        source: 'daily_reward',
        obtainedAt: FieldValue.serverTimestamp(),
      })
    }

    if (duplicateCoins > 0) {
      transaction.set(duplicateLedgerRef, ledgerRecord({
        type: 'duplicate_compensation',
        amount: duplicateCoins,
        description: `Duplicate ${card.name} daily reward card`,
        balanceAfter,
        cardId: card.id,
      }))
    }

    transaction.create(rewardRef, {
      date: today,
      day,
      coins: reward.coins,
      cardId: card?.id ?? null,
      cardName: card?.name ?? null,
      duplicateCoins,
      claimedAt: FieldValue.serverTimestamp(),
    })

    return {
      alreadyClaimed: false,
      today,
      day,
      coins: reward.coins,
      cardId: card?.id ?? null,
      cardName: card?.name ?? null,
      duplicateCoins,
    }
  })
})

export const purchaseCard = onCall(async (request) => {
  const uid = requireUser(request)
  const card = getCharacterById(request.data?.cardId)
  const requestId = requireRequestId(request.data?.requestId)

  if (!card || card.rarity === 'C') {
    throw new HttpsError('invalid-argument', 'This card is not available in the shop.')
  }

  const price = shopPrices[card.rarity]
  const userRef = db.doc(`users/${uid}`)
  const cardRef = db.doc(`users/${uid}/cards/${card.id}`)
  const transactionRef = db.doc(`users/${uid}/transactions/${requestId}`)

  return db.runTransaction(async (transaction) => {
    const [userSnapshot, cardSnapshot, previousTransaction] = await Promise.all([
      transaction.get(userRef),
      transaction.get(cardRef),
      transaction.get(transactionRef),
    ])
    const profile = requireProfile(userSnapshot)

    if (previousTransaction.exists) {
      const previous = previousTransaction.data()
      if (previous.type !== 'card_purchase' || previous.cardId !== card.id) {
        throw new HttpsError('already-exists', 'That request ID has already been used.')
      }
      return { success: true, idempotent: true, cardId: card.id, balance: previous.balanceAfter }
    }

    if (cardSnapshot.exists) {
      throw new HttpsError('already-exists', 'You Already Own This Card!')
    }

    const balanceBefore = profile.coins ?? 0
    if (balanceBefore < price) {
      throw new HttpsError('failed-precondition', 'Not Enough Coins!')
    }

    const balanceAfter = balanceBefore - price
    transaction.update(userRef, {
      coins: balanceAfter,
      totalCoinsSpent: (profile.totalCoinsSpent ?? 0) + price,
      updatedAt: FieldValue.serverTimestamp(),
    })
    transaction.create(cardRef, {
      cardId: card.id,
      characterName: card.name,
      rarity: card.rarity,
      source: 'shop',
      price,
      obtainedAt: FieldValue.serverTimestamp(),
    })
    transaction.create(transactionRef, ledgerRecord({
      type: 'card_purchase',
      amount: -price,
      description: `Purchased ${card.name}`,
      balanceAfter,
      cardId: card.id,
    }))

    return { success: true, idempotent: false, cardId: card.id, balance: balanceAfter }
  })
})

export const spinForCard = onCall(async (request) => {
  const uid = requireUser(request)
  const requestId = requireRequestId(request.data?.requestId)
  const userRef = db.doc(`users/${uid}`)
  const spinRef = db.doc(`users/${uid}/spinHistory/${requestId}`)
  const paidLedgerRef = db.doc(`users/${uid}/transactions/${requestId}-cost`)
  const duplicateLedgerRef = db.doc(`users/${uid}/transactions/${requestId}-duplicate`)

  return db.runTransaction(async (transaction) => {
    const [userSnapshot, spinSnapshot] = await Promise.all([
      transaction.get(userRef),
      transaction.get(spinRef),
    ])
    const profile = requireProfile(userSnapshot)

    if (spinSnapshot.exists) {
      return { ...spinSnapshot.data(), idempotent: true }
    }

    const freeSpinsRemaining = profile.freeSpinsRemaining ?? 0
    const isFree = freeSpinsRemaining > 0
    const balanceBefore = profile.coins ?? 0

    if (!isFree && balanceBefore < spinCost) {
      throw new HttpsError('failed-precondition', 'Not enough coins to spin.')
    }

    const card = selectRandomCard()
    const cardRef = db.doc(`users/${uid}/cards/${card.id}`)
    const ownedSnapshot = await transaction.get(cardRef)
    const duplicateCoins = ownedSnapshot.exists ? duplicateRewards[card.rarity] : 0
    const amountSpent = isFree ? 0 : spinCost
    const balanceAfter = balanceBefore - amountSpent + duplicateCoins
    const totalCoinsEarned = (profile.totalCoinsEarned ?? 0) + duplicateCoins
    const totalCoinsSpent = (profile.totalCoinsSpent ?? 0) + amountSpent

    transaction.update(userRef, {
      coins: balanceAfter,
      totalCoinsEarned,
      totalCoinsSpent,
      freeSpinsRemaining: isFree ? freeSpinsRemaining - 1 : freeSpinsRemaining,
      updatedAt: FieldValue.serverTimestamp(),
    })

    if (!ownedSnapshot.exists) {
      transaction.create(cardRef, {
        cardId: card.id,
        characterName: card.name,
        rarity: card.rarity,
        source: 'spin',
        obtainedAt: FieldValue.serverTimestamp(),
      })
    }

    if (amountSpent > 0) {
      transaction.create(paidLedgerRef, ledgerRecord({
        type: 'spin_cost',
        amount: -amountSpent,
        description: 'Lucky spin',
        balanceAfter: balanceBefore - amountSpent,
      }))
    }

    if (duplicateCoins > 0) {
      transaction.create(duplicateLedgerRef, ledgerRecord({
        type: 'duplicate_compensation',
        amount: duplicateCoins,
        description: `Duplicate ${card.name} spin reward`,
        balanceAfter,
        cardId: card.id,
      }))
    }

    const result = {
      requestId,
      cardId: card.id,
      cardName: card.name,
      rarity: card.rarity,
      isFree,
      isDuplicate: ownedSnapshot.exists,
      duplicateCoins,
      amountSpent,
      balance: balanceAfter,
    }
    transaction.create(spinRef, {
      ...result,
      createdAt: FieldValue.serverTimestamp(),
    })

    return { ...result, idempotent: false }
  })
})

function battleCardView(cardId) {
  const card = getCharacterById(cardId)
  if (!card) throw new HttpsError('internal', 'A battle card is missing from the character catalog.')
  return {
    id: card.id,
    name: card.name,
    series: card.series,
    rarity: card.rarity,
    rarityName: card.rarityName,
    battleStats: card.battleStats,
  }
}

function battleRoundView(round) {
  if (!round) return null
  const attribute = battleAttributes.find(({ id }) => id === round.attribute)
  return {
    round: round.round,
    attribute: round.attribute,
    attributeLabel: attribute?.label ?? round.attribute,
    playerCard: battleCardView(round.playerCardId),
    computerCard: battleCardView(round.computerCardId),
    playerValue: round.playerValue,
    computerValue: round.computerValue,
    tied: round.tied,
    suddenDeath: round.suddenDeath,
    winner: round.winner,
  }
}

function publicComputerBattle(matchId, state) {
  const difficulty = computerBattleDifficulties[state.difficulty]
  return {
    matchId,
    difficulty: state.difficulty,
    difficultyLabel: difficulty.label,
    entryFee: difficulty.entryFee,
    winnerReward: difficulty.winnerReward,
    status: state.status,
    tossWinner: state.tossWinner,
    challenger: state.challenger,
    roundNumber: state.roundNumber,
    roundsPlayed: state.roundsPlayed,
    consecutiveTies: state.consecutiveTies,
    playerDeckCount: state.playerDeck.length,
    computerDeckCount: state.computerDeck.length,
    playerActiveCard: state.playerDeck.length ? battleCardView(state.playerDeck[0]) : null,
    lastResult: battleRoundView(state.lastResult),
    finalResult: state.finalResult ?? null,
  }
}

function requireBattleDifficulty(value) {
  const difficulty = Object.hasOwn(computerBattleDifficulties, value)
    ? computerBattleDifficulties[value]
    : null
  if (!difficulty) throw new HttpsError('invalid-argument', 'Choose a valid battle difficulty.')
  return difficulty
}

function requireBattleMatch(snapshot) {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Battle match not found.')
  return snapshot.data()
}

export const startComputerBattle = onCall(async (request) => {
  const uid = requireUser(request)
  const requestId = requireRequestId(request.data?.requestId)
  const difficulty = requireBattleDifficulty(request.data?.difficulty)
  const selectedCardIds = request.data?.selectedCardIds

  if (!Array.isArray(selectedCardIds) || selectedCardIds.length !== 3
    || new Set(selectedCardIds).size !== 3
    || selectedCardIds.some((cardId) => typeof cardId !== 'string' || !getCharacterById(cardId))) {
    throw new HttpsError('invalid-argument', 'Select exactly three different cards from your collection.')
  }

  const userRef = db.doc(`users/${uid}`)
  const matchRef = db.doc(`users/${uid}/computerBattles/${requestId}`)
  const entryLedgerRef = db.doc(`users/${uid}/transactions/battle-${requestId}-entry`)

  return db.runTransaction(async (transaction) => {
    const [userSnapshot, matchSnapshot] = await Promise.all([
      transaction.get(userRef),
      transaction.get(matchRef),
    ])
    const profile = requireProfile(userSnapshot)

    if (matchSnapshot.exists) {
      const existing = matchSnapshot.data()
      if (existing.difficulty !== difficulty.id
        || JSON.stringify(existing.selectedCardIds) !== JSON.stringify(selectedCardIds)) {
        throw new HttpsError('already-exists', 'This battle request ID was already used.')
      }
      return { battle: publicComputerBattle(requestId, existing), idempotent: true }
    }

    if (profile.activeComputerBattleId) {
      const activeRef = db.doc(`users/${uid}/computerBattles/${profile.activeComputerBattleId}`)
      const activeSnapshot = await transaction.get(activeRef)
      if (activeSnapshot.exists && activeSnapshot.get('status') === 'active') {
        throw new HttpsError('failed-precondition', 'Finish or resume your active computer battle first.')
      }
    }

    const ownedSnapshots = await Promise.all(selectedCardIds.map((cardId) => (
      transaction.get(db.doc(`users/${uid}/cards/${cardId}`))
    )))
    const ownedCardIds = ownedSnapshots
      .filter((snapshot) => snapshot.exists)
      .map((snapshot) => snapshot.id)

    if (!isValidBattleDeck(selectedCardIds, ownedCardIds, characters.map(({ id }) => id))) {
      throw new HttpsError('failed-precondition', 'Your battle deck can only use cards you own.')
    }

    const balanceBefore = profile.coins ?? 0
    if (!Number.isSafeInteger(balanceBefore) || balanceBefore < difficulty.entryFee) {
      throw new HttpsError('failed-precondition', 'You do not have enough coins for this entry fee.')
    }

    const allCardIds = characters.map(({ id }) => id)
    const computerDeck = selectComputerBattleDeck(
      allCardIds,
      selectedCardIds,
      (max) => randomInt(max),
    )
    const tossWinner = randomInt(2) === 0 ? 'player' : 'computer'
    const balanceAfter = balanceBefore - difficulty.entryFee
    const initialState = {
      difficulty: difficulty.id,
      status: 'active',
      selectedCardIds: [...selectedCardIds],
      playerDeck: [...selectedCardIds],
      computerDeck,
      tossWinner,
      challenger: tossWinner,
      roundNumber: 1,
      roundsPlayed: 0,
      consecutiveTies: 0,
      playerAttributeCounts: {},
      roundHistory: [],
      lastResult: null,
      finalResult: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }

    transaction.update(userRef, {
      coins: balanceAfter,
      totalCoinsSpent: (profile.totalCoinsSpent ?? 0) + difficulty.entryFee,
      activeComputerBattleId: requestId,
      updatedAt: FieldValue.serverTimestamp(),
    })
    transaction.create(matchRef, initialState)
    transaction.create(entryLedgerRef, ledgerRecord({
      type: 'computer_battle_entry',
      amount: -difficulty.entryFee,
      description: `${difficulty.label} computer battle entry fee`,
      balanceAfter,
    }))

    return { battle: publicComputerBattle(requestId, initialState), idempotent: false }
  })
})

export const getActiveComputerBattle = onCall(async (request) => {
  const uid = requireUser(request)
  const userSnapshot = await db.doc(`users/${uid}`).get()
  const profile = requireProfile(userSnapshot)
  const matchId = profile.activeComputerBattleId
  if (typeof matchId !== 'string') return { battle: null }

  const matchSnapshot = await db.doc(`users/${uid}/computerBattles/${matchId}`).get()
  if (!matchSnapshot.exists || matchSnapshot.get('status') !== 'active') return { battle: null }
  return { battle: publicComputerBattle(matchId, matchSnapshot.data()) }
})

export const getComputerBattleHistory = onCall(async (request) => {
  const uid = requireUser(request)
  requireProfile(await db.doc(`users/${uid}`).get())
  const requestedLimit = Number.isInteger(request.data?.limit) ? request.data.limit : 10
  const limit = Math.max(1, Math.min(requestedLimit, 25))
  const history = await db.collection(`users/${uid}/computerBattles`)
    .orderBy('createdAt', 'desc')
    .limit(limit)
    .get()

  return {
    matches: history.docs.map((snapshot) => {
      const state = snapshot.data()
      const difficulty = computerBattleDifficulties[state.difficulty]
      return {
        matchId: snapshot.id,
        difficulty: state.difficulty,
        difficultyLabel: difficulty?.label ?? state.difficulty,
        status: state.status,
        winner: state.finalResult?.winner ?? null,
        entryFee: difficulty?.entryFee ?? 0,
        coinsEarned: state.finalResult?.coinsEarned ?? 0,
        roundsPlayed: state.roundsPlayed,
        playerDeckCount: state.playerDeck.length,
        computerDeckCount: state.computerDeck.length,
        createdAt: state.createdAt,
        completedAt: state.completedAt ?? null,
      }
    }),
  }
})

async function performComputerBattleAction(request, actionType) {
  const uid = requireUser(request)
  const matchId = requireRequestId(request.data?.matchId)
  const requestId = requireRequestId(request.data?.requestId)
  const attribute = actionType === 'player-challenge' ? request.data?.attribute : null
  if (actionType === 'player-challenge' && !battleAttributes.some(({ id }) => id === attribute)) {
    throw new HttpsError('invalid-argument', 'Choose one of the available battle attributes.')
  }

  const userRef = db.doc(`users/${uid}`)
  const matchRef = db.doc(`users/${uid}/computerBattles/${matchId}`)
  const actionRef = matchRef.collection('actions').doc(requestId)

  return db.runTransaction(async (transaction) => {
    const [matchSnapshot, actionSnapshot] = await Promise.all([
      transaction.get(matchRef),
      transaction.get(actionRef),
    ])
    const state = requireBattleMatch(matchSnapshot)

    if (actionSnapshot.exists) {
      const action = actionSnapshot.data()
      if (action.type !== actionType || action.attribute !== attribute) {
        throw new HttpsError('already-exists', 'This battle action request ID was already used.')
      }
      return { ...action.response, idempotent: true }
    }

    if (state.status !== 'active') {
      return { battle: publicComputerBattle(matchId, state), result: null, idempotent: true }
    }

    if (state.challenger !== (actionType === 'player-challenge' ? 'player' : 'computer')) {
      throw new HttpsError('failed-precondition', 'It is not your turn to challenge.')
    }

    const userSnapshot = await transaction.get(userRef)
    const profile = requireProfile(userSnapshot)
    const playerCard = getCharacterById(state.playerDeck[0])
    const computerCard = getCharacterById(state.computerDeck[0])
    if (!playerCard || !computerCard) throw new HttpsError('internal', 'Battle deck data is invalid.')

    const selectedAttribute = actionType === 'player-challenge'
      ? attribute
      : chooseStrategicBattleAttribute({
        difficulty: state.difficulty,
        computerStats: computerCard.battleStats,
        visiblePlayerStats: playerCard.battleStats,
        playerAttributeCounts: state.playerAttributeCounts,
        randomIndex: (max) => randomInt(max),
      })
    const round = resolveComputerBattleRound({
      playerDeck: state.playerDeck,
      computerDeck: state.computerDeck,
      playerStats: playerCard.battleStats,
      computerStats: computerCard.battleStats,
      attribute: selectedAttribute,
      challenger: state.challenger,
      consecutiveTies: state.consecutiveTies,
      randomIndex: (max) => randomInt(max),
    })
    const roundResult = {
      round: state.roundNumber,
      playerCardId: round.playerCardId,
      computerCardId: round.computerCardId,
      attribute: round.attribute,
      playerValue: round.playerValue,
      computerValue: round.computerValue,
      tied: round.tied,
      suddenDeath: round.suddenDeath,
      winner: round.winner,
    }
    const nextState = {
      ...state,
      playerDeck: round.playerDeck,
      computerDeck: round.computerDeck,
      challenger: round.nextChallenger,
      roundNumber: state.roundNumber + 1,
      roundsPlayed: state.roundsPlayed + 1,
      consecutiveTies: round.consecutiveTies,
      lastResult: roundResult,
      roundHistory: [...state.roundHistory, roundResult],
      updatedAt: FieldValue.serverTimestamp(),
    }

    if (actionType === 'player-challenge') {
      nextState.playerAttributeCounts = {
        ...state.playerAttributeCounts,
        [selectedAttribute]: (state.playerAttributeCounts[selectedAttribute] ?? 0) + 1,
      }
    }

    const completed = nextState.playerDeck.length === 0 || nextState.computerDeck.length === 0
    if (completed) {
      const winner = nextState.playerDeck.length > 0 ? 'player' : 'computer'
      const difficulty = computerBattleDifficulties[state.difficulty]
      const coinsEarned = winner === 'player' ? difficulty.winnerReward : 0
      const balanceBefore = profile.coins ?? 0
      const balanceAfter = balanceBefore + coinsEarned
      nextState.status = 'completed'
      nextState.winner = winner
      nextState.completedAt = FieldValue.serverTimestamp()
      nextState.finalResult = {
        winner,
        difficulty: state.difficulty,
        roundsPlayed: nextState.roundsPlayed,
        entryFee: difficulty.entryFee,
        coinsEarned,
        playerFinalDeckCount: nextState.playerDeck.length,
        computerFinalDeckCount: nextState.computerDeck.length,
      }

      transaction.update(userRef, {
        coins: balanceAfter,
        totalCoinsEarned: (profile.totalCoinsEarned ?? 0) + coinsEarned,
        totalMatches: (profile.totalMatches ?? 0) + 1,
        totalWins: (profile.totalWins ?? 0) + (winner === 'player' ? 1 : 0),
        activeComputerBattleId: null,
        updatedAt: FieldValue.serverTimestamp(),
      })

      if (coinsEarned > 0) {
        transaction.create(db.doc(`users/${uid}/transactions/battle-${matchId}-reward`), ledgerRecord({
          type: 'computer_battle_reward',
          amount: coinsEarned,
          description: `${difficulty.label} computer battle victory`,
          balanceAfter,
        }))
      }
    }

    const result = battleRoundView(roundResult)
    const response = {
      battle: publicComputerBattle(matchId, nextState),
      result,
      idempotent: false,
    }
    transaction.update(matchRef, nextState)
    transaction.create(actionRef, {
      type: actionType,
      attribute,
      response,
      createdAt: FieldValue.serverTimestamp(),
    })

    return response
  })
}

export const chooseComputerBattleAttribute = onCall((request) => (
  performComputerBattleAction(request, 'player-challenge')
))

export const advanceComputerBattle = onCall((request) => (
  performComputerBattleAction(request, 'computer-challenge')
))
