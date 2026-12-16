import { characters, getCharacterById, shopPrices } from '../functions/shared/characters.js'
import {
  buildAchievementStats,
  evaluateCoinAchievements,
  getCoinAchievementById,
} from '../functions/shared/achievements.js'
import {
  battleAttributes,
  chooseComputerBattleAttribute,
  computerBattleDifficulties,
  dayOneFirstMatchBonusCoins,
  difficultyUserWinChance,
  isValidBattleDeck,
  matchMilestoneInterval,
  matchMilestoneRewardCoins,
  resolveComputerBattleRound,
  rookieWinThresholdMatches,
  selectComputerBattleDeck,
} from '../functions/shared/computerBattle.js'
import {
  dailyRewardForDay,
  duplicateRewards,
  initialFreeSpins,
  nextDailyStreak,
  rareGuaranteeSpinInterval,
  rarityFromRoll,
  spinCost,
  utcDateString,
} from '../functions/shared/gameLogic.js'
import { GameError, readLegacyPlayerData } from './firestore.js'

const requestIdPattern = /^[A-Za-z0-9_-]{20,80}$/
const usernamePattern = /^[A-Za-z0-9_]{3,16}$/
const maxLegacyTransactions = 2000
const maxLegacySpins = 2000
const migrationBatchSize = 80

function randomInt(max) {
  if (!Number.isSafeInteger(max) || max <= 0) throw new RangeError('Random bound must be positive.')
  const range = 0x100000000
  const limit = Math.floor(range / max) * max
  const values = new Uint32Array(1)
  let value
  do {
    crypto.getRandomValues(values)
    value = values[0]
  } while (value >= limit)
  return value % max
}

function nowIso() {
  return new Date().toISOString()
}

function isoDateTime(value, fallback = nowIso()) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString()
  if (typeof value === 'string' && Number.isFinite(Date.parse(value))) return new Date(value).toISOString()
  return fallback
}

function safeCounter(value, label, maximum = Number.MAX_SAFE_INTEGER) {
  const number = Number(value)
  if (!Number.isSafeInteger(number) || number < 0 || number > maximum) {
    throw new GameError('failed-precondition', `The existing player ${label} is invalid and could not be migrated safely.`)
  }
  return number
}

function prepare(db, sql, ...values) {
  return db.prepare(sql).bind(...values)
}

async function first(db, sql, ...values) {
  return prepare(db, sql, ...values).first()
}

async function all(db, sql, ...values) {
  const response = await prepare(db, sql, ...values).all()
  return response.results || []
}

async function run(db, sql, ...values) {
  return prepare(db, sql, ...values).run()
}

async function batch(db, statements) {
  if (statements.length) await db.batch(statements)
}

function requireRequestId(value) {
  if (typeof value !== 'string' || !requestIdPattern.test(value)) {
    throw new GameError('invalid-argument', 'A valid request ID is required.')
  }
  return value
}

function requireBattleDifficulty(value) {
  const difficulty = Object.hasOwn(computerBattleDifficulties, value)
    ? computerBattleDifficulties[value]
    : null
  if (!difficulty) throw new GameError('invalid-argument', 'Choose a valid battle difficulty.')
  return difficulty
}

function requireProfile(row) {
  if (!row) {
    throw new GameError('failed-precondition', 'Finish setting up your player profile first.')
  }
  return row
}

function requireSafeAmount(value, label) {
  const amount = Number(value)
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new GameError('failed-precondition', `The existing player ${label} is invalid and could not be migrated safely.`)
  }
  return amount
}

function normalizeProfile(profile, uid, user) {
  if (!profile || profile.uid !== uid) {
    throw new GameError('failed-precondition', 'The existing player profile does not match your signed-in account.')
  }
  if (profile.activeComputerBattleId) {
    throw new GameError(
      'failed-precondition',
      'This account has an active legacy Firebase battle. Its private battle state cannot be moved with owner-only Firestore access, so finish that match before migrating.',
    )
  }
  const username = typeof profile.username === 'string' ? profile.username.trim() : ''
  if (!usernamePattern.test(username)) {
    throw new GameError('failed-precondition', 'The existing player username is invalid and needs manual correction before migration.')
  }
  return {
    uid,
    username,
    usernameLower: username.toLowerCase(),
    email: typeof profile.email === 'string' ? profile.email : user.email,
    displayName: typeof profile.displayName === 'string' ? profile.displayName : user.name || username,
    photoURL: typeof profile.photoURL === 'string' ? profile.photoURL : user.picture,
    coins: requireSafeAmount(profile.coins, 'coin balance'),
    totalCoinsEarned: requireSafeAmount(profile.totalCoinsEarned, 'coins earned'),
    totalCoinsSpent: requireSafeAmount(profile.totalCoinsSpent, 'coins spent'),
    totalMatches: requireSafeAmount(profile.totalMatches, 'match count'),
    totalWins: requireSafeAmount(profile.totalWins, 'win count'),
    dailyStreak: safeCounter(profile.dailyStreak, 'daily streak', 30),
    lastLoginDate: typeof profile.lastLoginDate === 'string' ? profile.lastLoginDate : null,
    freeSpinsRemaining: requireSafeAmount(profile.freeSpinsRemaining, 0),
    createdAt: isoDateTime(profile.createdAt),
    updatedAt: isoDateTime(profile.updatedAt),
  }
}

function migrationStatements(db, legacy, user, checkedAt) {
  const statements = []
  const profile = legacy?.profile
  if (profile) {
    const migrated = normalizeProfile(profile, user.uid, user)
    statements.push(prepare(db, `
      INSERT OR IGNORE INTO users (
        uid, username, username_lower, email, display_name, photo_url, coins,
        total_coins_earned, total_coins_spent, total_matches, total_wins,
        daily_streak, last_login_date, free_spins_remaining, created_at,
        updated_at, legacy_imported_at, active_match_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
    `,
    migrated.uid,
    migrated.username,
    migrated.usernameLower,
    migrated.email,
    migrated.displayName,
    migrated.photoURL,
    migrated.coins,
    migrated.totalCoinsEarned,
    migrated.totalCoinsSpent,
    migrated.totalMatches,
    migrated.totalWins,
    migrated.dailyStreak,
    migrated.lastLoginDate,
    migrated.freeSpinsRemaining,
    migrated.createdAt,
    migrated.updatedAt,
    checkedAt))
    statements.push(prepare(db, `
      INSERT OR IGNORE INTO usernames (username_lower, uid, username)
      VALUES (?, ?, ?)
    `, migrated.usernameLower, migrated.uid, migrated.username))
  }

  for (const card of legacy?.cards || []) {
    if (!getCharacterById(card.id)) {
      throw new GameError('failed-precondition', `The existing collection contains unknown card "${card.id}" and cannot be migrated safely.`)
    }
    const obtainedAt = isoDateTime(card.data?.obtainedAt)
    statements.push(prepare(db, `
      INSERT OR IGNORE INTO owned_cards (uid, character_id, source, source_id, obtained_at)
      VALUES (?, ?, ?, ?, ?)
    `, user.uid, card.id, typeof card.data?.source === 'string' ? card.data.source : 'legacy',
    `legacy-card-${card.id}`, obtainedAt))
  }

  for (const transaction of legacy?.transactions || []) {
    const value = transaction.data || {}
    const amount = Number(value.amount)
    const balanceAfter = Number(value.balanceAfter)
    if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(balanceAfter) || balanceAfter < 0) {
      throw new GameError('failed-precondition', `The existing wallet entry "${transaction.id}" is invalid and could not be migrated safely.`)
    }
    const cardId = typeof value.cardId === 'string' && getCharacterById(value.cardId) ? value.cardId : null
    statements.push(prepare(db, `
      INSERT OR IGNORE INTO coin_transactions (
        id, uid, type, amount, description, balance_after, card_id, match_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)
    `,
    ledgerId(user.uid, transaction.id),
    user.uid,
    typeof value.type === 'string' ? value.type : 'legacy',
    amount,
    typeof value.description === 'string' ? value.description : 'Imported wallet activity',
    balanceAfter,
    cardId,
    isoDateTime(value.createdAt)))
  }

  for (const reward of legacy?.dailyRewards || []) {
    const value = reward.data || {}
    const date = typeof value.date === 'string' ? value.date : reward.id
    const cardId = typeof value.cardId === 'string' && getCharacterById(value.cardId) ? value.cardId : null
    statements.push(prepare(db, `
      INSERT OR IGNORE INTO daily_rewards (
        uid, reward_date, day, coins, card_id, card_name, duplicate_coins, claimed_at, claim_token
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    user.uid,
    date,
    safeCounter(value.day, 'daily reward day', 30),
    safeCounter(value.coins, 'daily reward amount'),
    cardId,
    typeof value.cardName === 'string' ? value.cardName : null,
    safeCounter(value.duplicateCoins ?? 0, 'daily duplicate reward'),
    isoDateTime(value.claimedAt),
    `legacy-${reward.id}`))
  }

  for (const spin of legacy?.spinHistory || []) {
    const value = spin.data || {}
    if (!getCharacterById(value.cardId)) {
      throw new GameError('failed-precondition', `The existing spin record "${spin.id}" contains an unknown card and cannot be migrated safely.`)
    }
    statements.push(prepare(db, `
      INSERT OR IGNORE INTO spin_history (
        uid, request_id, card_id, card_name, rarity, is_free, is_duplicate,
        duplicate_coins, amount_spent, balance_after, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    user.uid,
    spin.id,
    value.cardId,
    typeof value.cardName === 'string' ? value.cardName : getCharacterById(value.cardId).name,
    value.rarity,
    value.isFree ? 1 : 0,
    value.isDuplicate ? 1 : 0,
    safeCounter(value.duplicateCoins ?? 0, 'spin duplicate reward'),
    safeCounter(value.amountSpent, 'spin amount spent'),
    safeCounter(value.balance, 'spin balance'),
    isoDateTime(value.createdAt)))
  }
  return statements
}

async function ensureLegacyImported(db, user, idToken, projectId) {
  const marker = await first(db, 'SELECT uid FROM legacy_imports WHERE uid = ?', user.uid)
  if (marker) return

  const legacy = await readLegacyPlayerData({ idToken, projectId, uid: user.uid })
  if (legacy && (legacy.transactions.length > maxLegacyTransactions || legacy.spinHistory.length > maxLegacySpins)) {
    throw new GameError(
      'failed-precondition',
      'This account has more legacy wallet or spin history than can be imported in one pass. Contact support before continuing so no history is lost.',
    )
  }
  const checkedAt = nowIso()
  const statements = migrationStatements(db, legacy, user, checkedAt)
  for (let offset = 0; offset < statements.length; offset += migrationBatchSize) {
    await batch(db, statements.slice(offset, offset + migrationBatchSize))
  }
  await run(db, `
    INSERT OR IGNORE INTO legacy_imports (uid, checked_at, imported_profile)
    VALUES (?, ?, ?)
  `, user.uid, checkedAt, legacy ? 1 : 0)
}

function profileView(row) {
  return {
    uid: row.uid,
    username: row.username,
    usernameLower: row.username_lower,
    email: row.email,
    displayName: row.display_name,
    photoURL: row.photo_url,
    coins: row.coins,
    totalCoinsEarned: row.total_coins_earned,
    totalCoinsSpent: row.total_coins_spent,
    totalMatches: row.total_matches,
    totalWins: row.total_wins,
    dailyStreak: row.daily_streak,
    lastLoginDate: row.last_login_date,
    freeSpinsRemaining: row.free_spins_remaining,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function ledgerView(row, uid) {
  const prefix = `${uid.length}:${uid}:`
  return {
    id: row.id.startsWith(prefix) ? row.id.slice(prefix.length) : row.id,
    type: row.type,
    amount: row.amount,
    description: row.description,
    balanceAfter: row.balance_after,
    cardId: row.card_id,
    createdAt: row.created_at,
  }
}

function ledgerId(uid, value) {
  return `${uid.length}:${uid}:${value}`
}

function ledgerStatement(db, { uid, id, type, amount, description, cardId = null, matchId = null }) {
  return prepare(db, `
    INSERT OR IGNORE INTO coin_transactions (
      id, uid, type, amount, description, balance_after, card_id, match_id, created_at
    )
    SELECT ?, ?, ?, ?, ?, users.coins, ?, ?, ?
    FROM users
    WHERE users.uid = ? AND (? IS NULL OR EXISTS (
      SELECT 1 FROM matches WHERE matches.match_id = ? AND matches.uid = users.uid
    ))
  `,
  ledgerId(uid, id),
  uid,
  type,
  amount,
  description,
  cardId,
  matchId,
  nowIso(),
  uid,
  matchId,
  matchId)
}

function selectRandomCard() {
  const rarity = rarityFromRoll(randomInt(10000))
  const pool = characters.filter((character) => character.rarity === rarity)
  if (!pool.length) throw new GameError('internal', `No characters are configured for rarity ${rarity}.`)
  return pool[randomInt(pool.length)]
}

async function selectCardByRarityForUser(db, uid, rarity = 'B') {
  const pool = characters.filter((character) => character.rarity === rarity)
  if (!pool.length) throw new GameError('internal', `No characters are configured for rarity ${rarity}.`)
  const ownedRows = await all(db, 'SELECT character_id FROM owned_cards WHERE uid = ?', uid)
  const ownedSet = new Set(ownedRows.map((row) => row.character_id))
  const unownedPool = pool.filter((character) => !ownedSet.has(character.id))
  const eligible = unownedPool.length ? unownedPool : pool
  return eligible[randomInt(eligible.length)]
}

function battleCardView(cardId) {
  const card = getCharacterById(cardId)
  if (!card) throw new GameError('internal', 'A battle card is missing from the character catalog.')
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

function parseJson(value, fallback) {
  try {
    return JSON.parse(value)
  } catch {
    throw new GameError('internal', 'Saved match data is invalid and cannot be resumed.')
  }
}

function matchState(match, privateState) {
  return {
    difficulty: match.difficulty,
    status: match.status,
    tossWinner: match.toss_winner,
    challenger: match.challenger,
    roundNumber: match.round_number,
    roundsPlayed: match.rounds_played,
    consecutiveTies: privateState.consecutiveTies,
    playerDeck: privateState.playerDeck,
    computerDeck: privateState.computerDeck,
    playerAttributeCounts: privateState.playerAttributeCounts,
    usedAttributes: privateState.usedAttributes,
    lastResult: privateState.lastResult,
    roundHistory: privateState.roundHistory,
    finalResult: match.final_result_json ? parseJson(match.final_result_json, null) : null,
  }
}

async function loadMatch(db, uid, matchId) {
  const match = await first(db, 'SELECT * FROM matches WHERE match_id = ? AND uid = ?', matchId, uid)
  if (!match) throw new GameError('not-found', 'Battle match not found.')
  const privateState = await first(db, 'SELECT * FROM battle_state WHERE match_id = ?', matchId)
  if (!privateState) throw new GameError('internal', 'Saved battle state is missing.')
  const state = {
    playerDeck: parseJson(privateState.player_deck_json, []),
    computerDeck: parseJson(privateState.computer_deck_json, []),
    playerAttributeCounts: parseJson(privateState.player_attribute_counts_json, {}),
    usedAttributes: parseJson(privateState.used_attributes_json, []),
    consecutiveTies: privateState.consecutive_ties,
    lastResult: privateState.last_result_json ? parseJson(privateState.last_result_json, null) : null,
    roundHistory: parseJson(privateState.round_history_json, []),
  }
  return { match, privateState, state: matchState(match, state) }
}

async function loadDifficultyWins(db, uid) {
  const rows = await all(db, `
    SELECT difficulty, COUNT(*) AS wins
    FROM matches
    WHERE uid = ? AND status = 'completed' AND winner = 'player' AND difficulty IN ('hard', 'extreme')
    GROUP BY difficulty
  `, uid)
  const counts = { hardWins: 0, extremeWins: 0 }
  for (const row of rows) {
    if (row.difficulty === 'hard') counts.hardWins = Number(row.wins ?? 0)
    if (row.difficulty === 'extreme') counts.extremeWins = Number(row.wins ?? 0)
  }
  return counts
}

function parseClaimedAchievementIds(uid, rows) {
  const prefix = ledgerId(uid, 'achv-')
  const ids = []
  for (const row of rows) {
    if (typeof row?.id === 'string' && row.id.startsWith(prefix)) {
      ids.push(row.id.slice(prefix.length))
    }
  }
  return ids
}

async function getPlayerData(_data, user, db) {
  const profile = await first(db, 'SELECT * FROM users WHERE uid = ?', user.uid)
  if (!profile) return { profile: null, ownedCardIds: [], transactions: [] }
  const achievementPrefix = `${ledgerId(user.uid, 'achv-')}%`
  const [cards, transactions, spinCountRow, difficultyWins, claimedRows] = await Promise.all([
    all(db, 'SELECT character_id FROM owned_cards WHERE uid = ? ORDER BY obtained_at, character_id', user.uid),
    all(db, 'SELECT * FROM coin_transactions WHERE uid = ? ORDER BY created_at DESC LIMIT 25', user.uid),
    first(db, 'SELECT COUNT(*) AS total_spins FROM spin_history WHERE uid = ?', user.uid),
    loadDifficultyWins(db, user.uid),
    all(db, `
      SELECT id FROM coin_transactions
      WHERE uid = ? AND type = 'achievement_reward' AND id LIKE ?
    `, user.uid, achievementPrefix),
  ])
  return {
    profile: {
      ...profileView(profile),
      totalSpins: Number(spinCountRow?.total_spins ?? 0),
      hardWins: difficultyWins.hardWins,
      extremeWins: difficultyWins.extremeWins,
      claimedAchievementIds: parseClaimedAchievementIds(user.uid, claimedRows),
    },
    ownedCardIds: cards.map(({ character_id: cardId }) => cardId),
    transactions: transactions.map((transaction) => ledgerView(transaction, user.uid)),
  }
}

async function ensurePlayerProfile(data, user, db) {
  const username = typeof data?.username === 'string' ? data.username.trim() : ''
  if (!usernamePattern.test(username)) {
    throw new GameError('invalid-argument', 'Username must be 3–16 letters, numbers, or underscores.')
  }

  const existing = await first(db, 'SELECT * FROM users WHERE uid = ?', user.uid)
  if (existing) return { created: false, username: existing.username }
  const usernameLower = username.toLowerCase()
  const usernameOwner = await first(db, 'SELECT uid FROM usernames WHERE username_lower = ?', usernameLower)
  if (usernameOwner && usernameOwner.uid !== user.uid) {
    throw new GameError('already-exists', 'That username is already taken.')
  }

  const timestamp = nowIso()
  try {
    await batch(db, [
      prepare(db, `
        INSERT INTO users (
          uid, username, username_lower, email, display_name, photo_url, coins,
          total_coins_earned, total_coins_spent, total_matches, total_wins,
          daily_streak, last_login_date, free_spins_remaining, created_at,
          updated_at, legacy_imported_at, active_match_id
        )
        VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 0, NULL, 3, ?, ?, ?, NULL)
      `,
      user.uid,
      username,
      usernameLower,
      user.email,
      user.name || username,
      user.picture,
      timestamp,
      timestamp,
      timestamp),
      prepare(db, 'INSERT INTO usernames (username_lower, uid, username) VALUES (?, ?, ?)', usernameLower, user.uid, username),
      prepare(db, `
        INSERT OR IGNORE INTO legacy_imports (uid, checked_at, imported_profile)
        VALUES (?, ?, 0)
      `, user.uid, timestamp),
    ])
  } catch (error) {
    const racedProfile = await first(db, 'SELECT * FROM users WHERE uid = ?', user.uid)
    if (racedProfile) {
      if (racedProfile.username_lower !== usernameLower) {
        throw new GameError('already-exists', 'A player profile was created with a different username. Sign in again to continue.')
      }
      return { created: false, username: racedProfile.username }
    }
    const racedOwner = await first(db, 'SELECT uid FROM usernames WHERE username_lower = ?', usernameLower)
    if (racedOwner && racedOwner.uid !== user.uid) {
      throw new GameError('already-exists', 'That username is already taken.')
    }
    throw error
  }
  return { created: true, username }
}

async function recordPlayerLogin(_data, user, db) {
  const profile = requireProfile(await first(db, 'SELECT * FROM users WHERE uid = ?', user.uid))
  const today = utcDateString()
  if (profile.last_login_date === today) {
    return { date: today, streak: profile.daily_streak || 1, alreadyRecorded: true }
  }
  const streak = nextDailyStreak(profile.daily_streak, profile.last_login_date, today)
  await run(db, `
    UPDATE users
    SET last_login_date = ?, daily_streak = ?, updated_at = ?
    WHERE uid = ? AND (last_login_date IS NULL OR last_login_date <> ?)
  `, today, streak, nowIso(), user.uid, today)
  return { date: today, streak, alreadyRecorded: false }
}

async function getDailyRewardStatus(_data, user, db) {
  const profile = requireProfile(await first(db, 'SELECT * FROM users WHERE uid = ?', user.uid))
  const today = utcDateString()
  const reward = await first(db, 'SELECT * FROM daily_rewards WHERE uid = ? AND reward_date = ?', user.uid, today)
  const day = reward?.day ?? nextDailyStreak(profile.daily_streak, profile.last_login_date, today)
  const claimedRows = await all(db, `
    SELECT reward_date FROM daily_rewards
    WHERE uid = ? AND reward_date <= ?
    ORDER BY reward_date DESC LIMIT 30
  `, user.uid, today)
  const start = Date.parse(`${today}T00:00:00.000Z`) - (day - 1) * 24 * 60 * 60 * 1000
  const claimedDays = claimedRows
    .map(({ reward_date: date }) => Date.parse(`${date}T00:00:00.000Z`))
    .filter((timestamp) => timestamp >= start && timestamp <= Date.parse(`${today}T00:00:00.000Z`))
    .map((timestamp) => 1 + (timestamp - start) / (24 * 60 * 60 * 1000))

  if (reward) {
    const rewardConfig = dailyRewardForDay(reward.day)
    return {
      today,
      claimed: true,
      day: reward.day,
      coins: reward.coins,
      cardId: reward.card_id,
      cardName: reward.card_name,
      duplicateCoins: reward.duplicate_coins,
      grantsRareCard: rewardConfig.grantsRareCard,
      grantsUniqueCard: rewardConfig.grantsUniqueCard,
      cardRarity: rewardConfig.cardRarity,
      claimedDays,
    }
  }
  const todayReward = dailyRewardForDay(day)
  return {
    today,
    claimed: false,
    day,
    coins: todayReward.coins,
    grantsRareCard: todayReward.grantsRareCard,
    grantsUniqueCard: todayReward.grantsUniqueCard,
    cardRarity: todayReward.cardRarity,
    claimedDays,
  }
}

async function claimDailyReward(_data, user, db) {
  const uid = user.uid
  const today = utcDateString()
  const profile = requireProfile(await first(db, 'SELECT * FROM users WHERE uid = ?', uid))
  const existing = await first(db, 'SELECT * FROM daily_rewards WHERE uid = ? AND reward_date = ?', uid, today)
  if (existing) {
    return {
      alreadyClaimed: true,
      today,
      day: existing.day,
      coins: existing.coins,
      cardId: existing.card_id,
      cardName: existing.card_name,
      cardRarity: existing.card_id ? (getCharacterById(existing.card_id)?.rarity ?? null) : null,
      duplicateCoins: existing.duplicate_coins,
    }
  }

  const day = nextDailyStreak(profile.daily_streak, profile.last_login_date, today)
  const reward = dailyRewardForDay(day)
  const card = reward.cardRarity ? await selectCardByRarityForUser(db, uid, reward.cardRarity) : null
  const cardDuplicateCoins = card ? duplicateRewards[card.rarity] : 0
  const claimToken = crypto.randomUUID()
  const claimedAt = nowIso()
  const statements = [
    prepare(db, `
      INSERT OR IGNORE INTO daily_rewards (
        uid, reward_date, day, coins, card_id, card_name, duplicate_coins, claimed_at, claim_token
      )
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM daily_rewards WHERE uid = ? AND reward_date = ?
      )
    `,
    uid,
    today,
    day,
    reward.coins,
    card?.id ?? null,
    card?.name ?? null,
    0,
    claimedAt,
    claimToken,
    uid,
    today),
  ]

  if (card) {
    statements[0] = prepare(db, `
      INSERT OR IGNORE INTO daily_rewards (
        uid, reward_date, day, coins, card_id, card_name, duplicate_coins, claimed_at, claim_token
      )
      SELECT ?, ?, ?, ?, ?, ?, CASE WHEN EXISTS (
        SELECT 1 FROM owned_cards WHERE uid = ? AND character_id = ?
      ) THEN ? ELSE 0 END, ?, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM daily_rewards WHERE uid = ? AND reward_date = ?
      )
    `,
    uid,
    today,
    day,
    reward.coins,
    card.id,
    card.name,
    uid,
    card.id,
    cardDuplicateCoins,
    claimedAt,
    claimToken,
    uid,
    today)
  }

  statements.push(prepare(db, `
    UPDATE users
    SET coins = coins + (
          SELECT coins + duplicate_coins FROM daily_rewards
          WHERE uid = ? AND reward_date = ? AND claim_token = ?
        ),
        total_coins_earned = total_coins_earned + (
          SELECT coins + duplicate_coins FROM daily_rewards
          WHERE uid = ? AND reward_date = ? AND claim_token = ?
        ),
        daily_streak = ?, last_login_date = ?, updated_at = ?
    WHERE uid = ? AND EXISTS (
      SELECT 1 FROM daily_rewards WHERE uid = ? AND reward_date = ? AND claim_token = ?
    )
  `,
  uid, today, claimToken,
  uid, today, claimToken,
  day, today, claimedAt,
  uid, uid, today, claimToken))

  if (card) {
    statements.push(prepare(db, `
      INSERT OR IGNORE INTO owned_cards (uid, character_id, source, source_id, obtained_at)
      SELECT ?, ?, 'daily_reward', ?, ?
      FROM daily_rewards
      WHERE uid = ? AND reward_date = ? AND claim_token = ? AND duplicate_coins = 0
    `,
    uid, card.id, `daily-${today}`, claimedAt, uid, today, claimToken))
  }

  statements.push(prepare(db, `
    INSERT OR IGNORE INTO coin_transactions (
      id, uid, type, amount, description, balance_after, card_id, match_id, created_at
    )
    SELECT ?, ?, 'daily_reward', ?, ?, users.coins, ?, NULL, ?
    FROM users
    JOIN daily_rewards ON daily_rewards.uid = users.uid
    WHERE users.uid = ? AND daily_rewards.reward_date = ? AND daily_rewards.claim_token = ?
  `,
  ledgerId(uid, `daily-${today}`),
  uid,
  reward.coins,
  day === 30 ? 'Day 30 login reward and milestone bonus' : `Day ${day} login reward`,
  card?.id ?? null,
  claimedAt,
  uid,
  today,
  claimToken))

  statements.push(prepare(db, `
    INSERT OR IGNORE INTO coin_transactions (
      id, uid, type, amount, description, balance_after, card_id, match_id, created_at
    )
    SELECT ?, ?, 'duplicate_compensation', daily_rewards.duplicate_coins,
           ?, users.coins, daily_rewards.card_id, NULL, ?
    FROM users
    JOIN daily_rewards ON daily_rewards.uid = users.uid
    WHERE users.uid = ? AND daily_rewards.reward_date = ?
      AND daily_rewards.claim_token = ? AND daily_rewards.duplicate_coins > 0
  `,
  ledgerId(uid, `daily-duplicate-${today}`),
  uid,
  `Duplicate ${card?.name || 'Rare'} daily reward card`,
  claimedAt,
  uid,
  today,
  claimToken))

  await batch(db, statements)
  const saved = await first(db, 'SELECT * FROM daily_rewards WHERE uid = ? AND reward_date = ?', uid, today)
  if (!saved) throw new GameError('aborted', 'The daily reward could not be claimed. Please try again.')
  return {
    alreadyClaimed: saved.claim_token !== claimToken,
    today,
    day: saved.day,
    coins: saved.coins,
    cardId: saved.card_id,
    cardName: saved.card_name,
    cardRarity: saved.card_id ? (getCharacterById(saved.card_id)?.rarity ?? null) : null,
    duplicateCoins: saved.duplicate_coins,
  }
}

async function purchaseCard(data, user, db) {
  const card = getCharacterById(data?.cardId)
  const requestId = requireRequestId(data?.requestId)
  if (!card || card.rarity === 'C') {
    throw new GameError('invalid-argument', 'This card is not available in the shop.')
  }
  const price = shopPrices[card.rarity]
  const existingTransaction = await first(db, `
    SELECT * FROM coin_transactions WHERE uid = ? AND id = ?
  `, user.uid, ledgerId(user.uid, requestId))
  if (existingTransaction) {
    if (existingTransaction.type !== 'card_purchase' || existingTransaction.card_id !== card.id) {
      throw new GameError('already-exists', 'That request ID has already been used.')
    }
    return { success: true, idempotent: true, cardId: card.id, balance: existingTransaction.balance_after }
  }

  const profile = requireProfile(await first(db, 'SELECT * FROM users WHERE uid = ?', user.uid))
  const owned = await first(db, `
    SELECT character_id FROM owned_cards WHERE uid = ? AND character_id = ?
  `, user.uid, card.id)
  if (owned) throw new GameError('already-exists', 'You Already Own This Card!')
  if (profile.coins < price) throw new GameError('failed-precondition', 'Not Enough Coins!')

  const timestamp = nowIso()
  const transactionId = ledgerId(user.uid, requestId)
  const results = await db.batch([
    prepare(db, `
      UPDATE users
      SET coins = coins - ?, total_coins_spent = total_coins_spent + ?, updated_at = ?
      WHERE uid = ? AND coins >= ?
        AND coins = ?
        AND NOT EXISTS (SELECT 1 FROM owned_cards WHERE uid = ? AND character_id = ?)
        AND NOT EXISTS (SELECT 1 FROM coin_transactions WHERE uid = ? AND id = ?)
    `,
    price, price, timestamp, user.uid, price, profile.coins, user.uid, card.id, user.uid, transactionId),
    prepare(db, `
      INSERT INTO owned_cards (uid, character_id, source, source_id, obtained_at)
      SELECT ?, ?, 'shop', ?, ?
      WHERE changes() = 1
    `,
    user.uid, card.id, requestId, timestamp),
    prepare(db, `
      INSERT INTO coin_transactions (
        id, uid, type, amount, description, balance_after, card_id, match_id, created_at
      )
      SELECT ?, ?, 'card_purchase', ?, ?, users.coins, ?, NULL, ?
      FROM users
      WHERE users.uid = ? AND changes() = 1
        AND EXISTS (SELECT 1 FROM owned_cards WHERE uid = ? AND character_id = ?)
    `,
    transactionId,
    user.uid,
    -price,
    `Purchased ${card.name}`,
    card.id,
    timestamp,
    user.uid,
    user.uid,
    card.id),
  ])
  const ledger = await first(db, 'SELECT * FROM coin_transactions WHERE uid = ? AND id = ?', user.uid, transactionId)
  if (ledger) {
    return {
      success: true,
      idempotent: !results[0]?.meta?.changes,
      cardId: card.id,
      balance: ledger.balance_after,
    }
  }

  const currentOwned = await first(db, 'SELECT character_id FROM owned_cards WHERE uid = ? AND character_id = ?', user.uid, card.id)
  if (currentOwned) throw new GameError('already-exists', 'You Already Own This Card!')
  const currentProfile = requireProfile(await first(db, 'SELECT * FROM users WHERE uid = ?', user.uid))
  if (currentProfile.coins < price) throw new GameError('failed-precondition', 'Not Enough Coins!')
  if (!results[0]?.meta?.changes) throw new GameError('aborted', 'The wallet changed during this purchase. Try again.')
  throw new GameError('internal', 'The purchase could not be recorded.')
}

async function spinForCard(data, user, db) {
  const requestId = requireRequestId(data?.requestId)
  const uid = user.uid
  const previous = await first(db, 'SELECT * FROM spin_history WHERE uid = ? AND request_id = ?', uid, requestId)
  if (previous) {
    return {
      requestId,
      cardId: previous.card_id,
      cardName: previous.card_name,
      rarity: previous.rarity,
      isFree: Boolean(previous.is_free),
      isDuplicate: Boolean(previous.is_duplicate),
      duplicateCoins: previous.duplicate_coins,
      amountSpent: previous.amount_spent,
      balance: previous.balance_after,
      idempotent: true,
    }
  }

  const profile = requireProfile(await first(db, 'SELECT * FROM users WHERE uid = ?', uid))
  const isFree = profile.free_spins_remaining > 0
  if (!isFree && profile.coins < spinCost) {
    throw new GameError('failed-precondition', 'Not enough coins to spin.')
  }
  const totalSpinRow = await first(db, 'SELECT COUNT(*) AS total_spins FROM spin_history WHERE uid = ?', uid)
  const nextSpinNumber = Number(totalSpinRow?.total_spins ?? 0) + 1
  const isTwentiethGuarantee = nextSpinNumber % rareGuaranteeSpinInterval === 0

  let card
  if (isTwentiethGuarantee) {
    card = await selectCardByRarityForUser(db, uid, 'B')
  } else if (isFree) {
    const freeStats = await first(db, `
      SELECT
        COUNT(*) AS free_count,
        COALESCE(SUM(CASE WHEN rarity IN ('B', 'A', 'S') THEN 1 ELSE 0 END), 0) AS rare_count
      FROM spin_history
      WHERE uid = ? AND is_free = 1
    `, uid)
    const usedFreeSpins = Number(freeStats?.free_count ?? 0)
    const gotRareOrBetter = Number(freeStats?.rare_count ?? 0) > 0
    const remainingSlots = Math.max(1, profile.free_spins_remaining)
    const inStarterWindow = usedFreeSpins < initialFreeSpins && !gotRareOrBetter

    if (inStarterWindow && randomInt(remainingSlots) === 0) {
      card = await selectCardByRarityForUser(db, uid, 'B')
    } else {
      card = selectRandomCard()
    }
  } else {
    card = selectRandomCard()
  }
  const duplicateCoins = duplicateRewards[card.rarity]
  const amountSpent = isFree ? 0 : spinCost
  const timestamp = nowIso()
  const transactionId = ledgerId(uid, requestId)

  const results = await db.batch([
    prepare(db, `
      UPDATE users
      SET coins = coins - ?, total_coins_spent = total_coins_spent + ?,
          free_spins_remaining = CASE WHEN free_spins_remaining > 0 THEN free_spins_remaining - 1 ELSE 0 END,
          updated_at = ?
      WHERE uid = ?
        AND (free_spins_remaining > 0 OR coins >= ?)
        AND coins = ?
        AND free_spins_remaining = ?
        AND NOT EXISTS (SELECT 1 FROM spin_history WHERE uid = ? AND request_id = ?)
    `,
    amountSpent, amountSpent, timestamp, uid, spinCost, profile.coins, profile.free_spins_remaining, uid, requestId),
    prepare(db, `
      INSERT INTO spin_history (
        uid, request_id, card_id, card_name, rarity, is_free, is_duplicate,
        duplicate_coins, amount_spent, balance_after, created_at
      )
      SELECT ?, ?, ?, ?, ?, ?, EXISTS (
        SELECT 1 FROM owned_cards WHERE uid = ? AND character_id = ?
      ), CASE WHEN EXISTS (
        SELECT 1 FROM owned_cards WHERE uid = ? AND character_id = ?
      ) THEN ? ELSE 0 END, ?, users.coins + CASE WHEN EXISTS (
        SELECT 1 FROM owned_cards WHERE uid = ? AND character_id = ?
      ) THEN ? ELSE 0 END, ?
      FROM users
      WHERE users.uid = ? AND changes() = 1
        AND NOT EXISTS (SELECT 1 FROM spin_history WHERE uid = ? AND request_id = ?)
    `,
    uid, requestId, card.id, card.name, card.rarity, isFree ? 1 : 0,
    uid, card.id, uid, card.id, duplicateCoins, amountSpent,
    uid, card.id, duplicateCoins, timestamp, uid, uid, requestId),
    prepare(db, `
      UPDATE users
      SET coins = coins + ?, total_coins_earned = total_coins_earned + ?
      WHERE uid = ? AND EXISTS (
        SELECT 1 FROM spin_history
        WHERE uid = ? AND request_id = ? AND duplicate_coins > 0
      ) AND changes() = 1
    `,
    duplicateCoins, duplicateCoins, uid, uid, requestId),
    prepare(db, `
      INSERT OR IGNORE INTO owned_cards (uid, character_id, source, source_id, obtained_at)
      SELECT ?, ?, 'spin', ?, ?
      FROM spin_history
      WHERE uid = ? AND request_id = ? AND is_duplicate = 0
    `,
    uid, card.id, requestId, timestamp, uid, requestId),
    prepare(db, `
      INSERT OR IGNORE INTO coin_transactions (
        id, uid, type, amount, description, balance_after, card_id, match_id, created_at
      )
      SELECT ?, ?, 'spin_cost', ?, 'Lucky spin', users.coins, ?, NULL, ?
      FROM users
      JOIN spin_history ON spin_history.uid = users.uid
      WHERE users.uid = ? AND spin_history.request_id = ? AND spin_history.amount_spent > 0
    `,
    ledgerId(uid, `${requestId}-cost`), uid, -amountSpent, card.id, timestamp, uid, requestId),
    prepare(db, `
      INSERT OR IGNORE INTO coin_transactions (
        id, uid, type, amount, description, balance_after, card_id, match_id, created_at
      )
      SELECT ?, ?, 'duplicate_compensation', spin_history.duplicate_coins,
             ?, users.coins, ?, NULL, ?
      FROM users
      JOIN spin_history ON spin_history.uid = users.uid
      WHERE users.uid = ? AND spin_history.request_id = ? AND spin_history.duplicate_coins > 0
    `,
    ledgerId(uid, `${requestId}-duplicate`),
    uid,
    `Duplicate ${card.name} spin reward`,
    card.id,
    timestamp,
    uid,
    requestId),
  ])
  const saved = await first(db, 'SELECT * FROM spin_history WHERE uid = ? AND request_id = ?', uid, requestId)
  if (saved) {
    return {
      requestId,
      cardId: saved.card_id,
      cardName: saved.card_name,
      rarity: saved.rarity,
      isFree: Boolean(saved.is_free),
      isDuplicate: Boolean(saved.is_duplicate),
      duplicateCoins: saved.duplicate_coins,
      amountSpent: saved.amount_spent,
      balance: saved.balance_after,
      spinNumber: nextSpinNumber,
      guaranteedRare: isTwentiethGuarantee,
      idempotent: !results[0]?.meta?.changes,
    }
  }
  const currentProfile = requireProfile(await first(db, 'SELECT * FROM users WHERE uid = ?', uid))
  if (!results[0]?.meta?.changes && !isFree && currentProfile.coins < spinCost) {
    throw new GameError('failed-precondition', 'Not enough coins to spin.')
  }
  throw new GameError('aborted', 'The spin could not be recorded. Please try again.')
}

async function startComputerBattle(data, user, db) {
  const uid = user.uid
  const requestId = requireRequestId(data?.requestId)
  const difficulty = requireBattleDifficulty(data?.difficulty)
  const selectedCardIds = data?.selectedCardIds
  if (!Array.isArray(selectedCardIds) || selectedCardIds.length !== 3
    || new Set(selectedCardIds).size !== 3
    || selectedCardIds.some((cardId) => typeof cardId !== 'string' || !getCharacterById(cardId))) {
    throw new GameError('invalid-argument', 'Select exactly three different cards from your collection.')
  }

  const existing = await first(db, 'SELECT * FROM matches WHERE uid = ? AND request_id = ?', uid, requestId)
  if (existing) {
    const existingState = await loadMatch(db, uid, existing.match_id)
    const selected = existingState.state.playerDeck
    if (existing.difficulty !== difficulty.id || JSON.stringify(selected) !== JSON.stringify(selectedCardIds)) {
      throw new GameError('already-exists', 'This battle request ID was already used.')
    }
    return { battle: publicComputerBattle(existing.match_id, existingState.state), idempotent: true }
  }

  const profile = requireProfile(await first(db, 'SELECT * FROM users WHERE uid = ?', uid))
  if (profile.active_match_id) {
    const active = await first(db, `
      SELECT match_id FROM matches
      WHERE match_id = ? AND uid = ? AND status = 'active'
    `, profile.active_match_id, uid)
    if (active) throw new GameError('failed-precondition', 'Finish or resume your active computer battle first.')
  }
  const ownedRows = await all(db, 'SELECT character_id FROM owned_cards WHERE uid = ?', uid)
  const ownedCardIds = ownedRows.map(({ character_id: cardId }) => cardId)
  if (!isValidBattleDeck(selectedCardIds, ownedCardIds, characters.map(({ id }) => id))) {
    throw new GameError('failed-precondition', 'Your battle deck can only use cards you own.')
  }
  if (!Number.isSafeInteger(profile.coins) || profile.coins < difficulty.entryFee) {
    throw new GameError('failed-precondition', 'You do not have enough coins for this entry fee.')
  }

  const matchesPlayed = Number(profile.total_matches ?? 0)
  const rookieMode = matchesPlayed < rookieWinThresholdMatches
  const toughMode = matchesPlayed >= rookieWinThresholdMatches

  const matchId = crypto.randomUUID()
  const computerDeck = selectComputerBattleDeck(
    characters.map(({ id }) => id),
    selectedCardIds,
    randomInt,
    { difficulty: difficulty.id, characters, rookieMode, toughMode },
  )
  const tossWinChance = difficultyUserWinChance[difficulty.id] ?? 50
  const tossWinner = rookieMode
    ? 'player'
    : (randomInt(100) < tossWinChance ? 'player' : 'computer')
  const timestamp = nowIso()
  const results = await db.batch([
    prepare(db, `
      UPDATE users
      SET coins = coins - ?, total_coins_spent = total_coins_spent + ?,
          active_match_id = ?, updated_at = ?
      WHERE uid = ? AND coins >= ? AND active_match_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM matches WHERE uid = ? AND request_id = ?)
    `,
    difficulty.entryFee,
    difficulty.entryFee,
    matchId,
    timestamp,
    uid,
    difficulty.entryFee,
    uid,
    requestId),
    prepare(db, `
      INSERT INTO matches (
        match_id, uid, request_id, difficulty, status, entry_fee, winner_reward,
        toss_winner, challenger, round_number, rounds_played, player_deck_count,
        computer_deck_count, version, created_at, updated_at
      )
      SELECT ?, ?, ?, ?, 'active', ?, ?, ?, ?, 1, 0, 3, 3, 0, ?, ?
      FROM users WHERE uid = ? AND active_match_id = ?
    `,
    matchId,
    uid,
    requestId,
    difficulty.id,
    difficulty.entryFee,
    difficulty.winnerReward,
    tossWinner,
    tossWinner,
    timestamp,
    timestamp,
    uid,
    matchId),
    prepare(db, `
      INSERT INTO battle_state (
        match_id, player_deck_json, computer_deck_json,
        player_attribute_counts_json, used_attributes_json, consecutive_ties,
        last_result_json, round_history_json
      )
      SELECT ?, ?, ?, '{}', '[]', 0, NULL, '[]'
      WHERE EXISTS (SELECT 1 FROM matches WHERE match_id = ? AND uid = ?)
    `,
    matchId,
    JSON.stringify(selectedCardIds),
    JSON.stringify(computerDeck),
    matchId,
    uid),
    ledgerStatement(db, {
      uid,
      id: `battle-${requestId}-entry`,
      type: 'computer_battle_entry',
      amount: -difficulty.entryFee,
      description: `${difficulty.label} computer battle entry fee`,
      matchId,
    }),
  ])
  const created = await first(db, 'SELECT * FROM matches WHERE uid = ? AND request_id = ?', uid, requestId)
  if (created) {
    const state = await loadMatch(db, uid, created.match_id)
    return { battle: publicComputerBattle(created.match_id, state.state), idempotent: created.match_id !== matchId }
  }
  if (!results[0]?.meta?.changes) {
    const currentProfile = requireProfile(await first(db, 'SELECT * FROM users WHERE uid = ?', uid))
    if (currentProfile.active_match_id) {
      throw new GameError('failed-precondition', 'Finish or resume your active computer battle first.')
    }
    if (currentProfile.coins < difficulty.entryFee) {
      throw new GameError('failed-precondition', 'You do not have enough coins for this entry fee.')
    }
    throw new GameError('aborted', 'The wallet changed while the battle was starting. Try again.')
  }
  throw new GameError('internal', 'The battle could not be created.')
}

async function getActiveComputerBattle(_data, user, db) {
  const profile = requireProfile(await first(db, 'SELECT * FROM users WHERE uid = ?', user.uid))
  if (!profile.active_match_id) return { battle: null }
  const loaded = await loadMatch(db, user.uid, profile.active_match_id)
  if (loaded.match.status !== 'active') return { battle: null }
  return { battle: publicComputerBattle(profile.active_match_id, loaded.state) }
}

async function getComputerBattleHistory(data, user, db) {
  requireProfile(await first(db, 'SELECT uid FROM users WHERE uid = ?', user.uid))
  const requestedLimit = Number.isInteger(data?.limit) ? data.limit : 10
  const limit = Math.max(1, Math.min(requestedLimit, 25))
  const rows = await all(db, `
    SELECT match_id, difficulty, status, winner, entry_fee, coins_earned,
           rounds_played, player_deck_count, computer_deck_count, created_at, completed_at
    FROM matches
    WHERE uid = ?
    ORDER BY created_at DESC
    LIMIT ?
  `, user.uid, limit)
  return {
    matches: rows.map((match) => ({
      matchId: match.match_id,
      difficulty: match.difficulty,
      difficultyLabel: computerBattleDifficulties[match.difficulty].label,
      status: match.status,
      winner: match.winner,
      entryFee: match.entry_fee,
      coinsEarned: match.coins_earned,
      roundsPlayed: match.rounds_played,
      playerDeckCount: match.player_deck_count,
      computerDeckCount: match.computer_deck_count,
      createdAt: match.created_at,
      completedAt: match.completed_at,
    })),
  }
}

async function performComputerBattleAction(data, user, db, actionType) {
  const uid = user.uid
  const matchId = requireRequestId(data?.matchId)
  const requestId = requireRequestId(data?.requestId)
  const attribute = actionType === 'player-challenge' ? data?.attribute : null
  if (actionType === 'player-challenge' && !battleAttributes.some(({ id }) => id === attribute)) {
    throw new GameError('invalid-argument', 'Choose one of the available battle attributes.')
  }

  const previousAction = await first(db, `
    SELECT action_type, attribute, response_json FROM match_actions
    WHERE match_id = ? AND request_id = ?
  `, matchId, requestId)
  if (previousAction) {
    if (previousAction.action_type !== actionType || previousAction.attribute !== attribute) {
      throw new GameError('already-exists', 'This battle action request ID was already used.')
    }
    if (!previousAction.response_json) {
      throw new GameError('aborted', 'This battle action is still resolving. Retry shortly or use a new action ID.')
    }
    return { ...parseJson(previousAction.response_json, null), idempotent: true }
  }

  const loaded = await loadMatch(db, uid, matchId)
  const { match, state } = loaded
  if (match.status !== 'active') {
    return { battle: publicComputerBattle(matchId, state), result: null, idempotent: true }
  }
  const expectedChallenger = actionType === 'player-challenge' ? 'player' : 'computer'
  if (state.challenger !== expectedChallenger) {
    throw new GameError('failed-precondition', 'It is not your turn to challenge.')
  }

  const playerCard = getCharacterById(state.playerDeck[0])
  const computerCard = getCharacterById(state.computerDeck[0])
  if (!playerCard || !computerCard) throw new GameError('internal', 'Battle deck data is invalid.')
  let selectedAttribute = attribute
  if (actionType !== 'player-challenge') {
    const userRow = await first(db, 'SELECT total_matches FROM users WHERE uid = ?', uid)
    const matchesPlayed = Number(userRow?.total_matches ?? 0)
    selectedAttribute = chooseComputerBattleAttribute({
      difficulty: state.difficulty,
      computerStats: computerCard.battleStats,
      visiblePlayerStats: playerCard.battleStats,
      playerAttributeCounts: state.playerAttributeCounts,
      rookieMode: matchesPlayed < rookieWinThresholdMatches,
      toughMode: matchesPlayed >= rookieWinThresholdMatches,
      randomIndex: randomInt,
    })
  }
  const round = resolveComputerBattleRound({
    playerDeck: state.playerDeck,
    computerDeck: state.computerDeck,
    playerStats: playerCard.battleStats,
    computerStats: computerCard.battleStats,
    attribute: selectedAttribute,
    challenger: state.challenger,
    consecutiveTies: state.consecutiveTies,
    randomIndex: randomInt,
  })
  const roundResult = {
    round: match.round_number,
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
    roundNumber: match.round_number + 1,
    roundsPlayed: match.rounds_played + 1,
    consecutiveTies: round.consecutiveTies,
    lastResult: roundResult,
    roundHistory: [...state.roundHistory, roundResult],
  }
  if (actionType === 'player-challenge') {
    nextState.playerAttributeCounts = {
      ...state.playerAttributeCounts,
      [selectedAttribute]: (state.playerAttributeCounts[selectedAttribute] ?? 0) + 1,
    }
  }

  const completed = nextState.playerDeck.length === 0 || nextState.computerDeck.length === 0
  const winner = completed ? nextState.playerDeck.length ? 'player' : 'computer' : null
  const coinsEarned = winner === 'player' ? match.winner_reward : 0
  let firstMatchBonus = 0
  let achievementBonus = 0
  let nextTotalMatches = null
  if (completed) {
    const [userBonusProfile, existingBonus] = await Promise.all([
      first(db, 'SELECT total_matches, created_at FROM users WHERE uid = ?', uid),
      first(db, "SELECT id FROM coin_transactions WHERE uid = ? AND type = 'first_match_bonus'", uid),
    ])
    const currentTotalMatches = Number(userBonusProfile?.total_matches ?? 0)
    nextTotalMatches = currentTotalMatches + 1
    const todayUtc = utcDateString()
    const isFirstDay = typeof userBonusProfile?.created_at === 'string'
      && userBonusProfile.created_at.slice(0, 10) === todayUtc
    if (isFirstDay && currentTotalMatches === 0 && !existingBonus) {
      firstMatchBonus = dayOneFirstMatchBonusCoins
    }
    if (nextTotalMatches > 0 && nextTotalMatches % matchMilestoneInterval === 0) {
      achievementBonus = matchMilestoneRewardCoins
    }
  }
  const totalBattleCoinsAwarded = coinsEarned + firstMatchBonus + achievementBonus
  const finalResult = completed ? {
    winner,
    difficulty: state.difficulty,
    roundsPlayed: nextState.roundsPlayed,
    entryFee: match.entry_fee,
    coinsEarned,
    specialBonusCoins: firstMatchBonus,
    specialBonusLabel: firstMatchBonus > 0 ? 'Day 1 First Match Special Bonus' : null,
    achievementBonusCoins: achievementBonus,
    achievementLabel: achievementBonus > 0 ? `Achievement: ${nextTotalMatches} Matches Completed` : null,
    totalMatchesAfter: nextTotalMatches,
    playerFinalDeckCount: nextState.playerDeck.length,
    computerFinalDeckCount: nextState.computerDeck.length,
  } : null
  const nextStatus = completed ? 'completed' : 'active'
  const completedAt = completed ? nowIso() : null
  const response = {
    battle: publicComputerBattle(matchId, { ...nextState, status: nextStatus, finalResult }),
    result: battleRoundView(roundResult),
    idempotent: false,
  }
  const actionTimestamp = nowIso()
  const statements = [
    prepare(db, `
      INSERT OR IGNORE INTO match_actions (
        match_id, request_id, action_type, attribute, version_before, response_json, created_at
      ) VALUES (?, ?, ?, ?, ?, NULL, ?)
    `, matchId, requestId, actionType, attribute, match.version, actionTimestamp),
    prepare(db, `
      UPDATE matches
      SET status = ?, challenger = ?, round_number = ?, rounds_played = ?,
          player_deck_count = ?, computer_deck_count = ?, winner = ?,
          coins_earned = ?, final_result_json = ?, completed_at = ?,
          version = version + 1, updated_at = ?
      WHERE match_id = ? AND uid = ? AND status = 'active' AND version = ?
        AND EXISTS (
          SELECT 1 FROM match_actions
          WHERE match_id = ? AND request_id = ? AND action_type = ?
            AND version_before = ? AND response_json IS NULL
        )
    `,
    nextStatus,
    nextState.challenger,
    nextState.roundNumber,
    nextState.roundsPlayed,
    nextState.playerDeck.length,
    nextState.computerDeck.length,
    winner,
    coinsEarned,
    finalResult ? JSON.stringify(finalResult) : null,
    completedAt,
    actionTimestamp,
    matchId,
    uid,
    match.version,
    matchId,
    requestId,
    actionType,
    match.version),
    prepare(db, `
      UPDATE battle_state
      SET player_deck_json = ?, computer_deck_json = ?,
          player_attribute_counts_json = ?, used_attributes_json = ?,
          consecutive_ties = ?, last_result_json = ?, round_history_json = ?
      WHERE match_id = ? AND EXISTS (
        SELECT 1 FROM matches
        WHERE match_id = ? AND version = ? AND status = ?
      ) AND EXISTS (
        SELECT 1 FROM match_actions
        WHERE match_id = ? AND request_id = ? AND response_json IS NULL
      )
    `,
    JSON.stringify(nextState.playerDeck),
    JSON.stringify(nextState.computerDeck),
    JSON.stringify(nextState.playerAttributeCounts),
    JSON.stringify(nextState.usedAttributes),
    nextState.consecutiveTies,
    JSON.stringify(roundResult),
    JSON.stringify(nextState.roundHistory),
    matchId,
    matchId,
    match.version + 1,
    nextStatus,
    matchId,
    requestId),
    prepare(db, `
      INSERT OR IGNORE INTO match_history (
        match_id, round_number, request_id, attribute, player_card_id,
        computer_card_id, player_value, computer_value, winner, tied,
        tie_exchange_complete, created_at
      )
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?
      WHERE EXISTS (
        SELECT 1 FROM matches WHERE match_id = ? AND version = ?
      ) AND EXISTS (
        SELECT 1 FROM match_actions
        WHERE match_id = ? AND request_id = ? AND response_json IS NULL
      )
    `,
    matchId,
    match.round_number,
    requestId,
    selectedAttribute,
    round.playerCardId,
    round.computerCardId,
    round.playerValue,
    round.computerValue,
    round.winner,
    round.tied ? 1 : 0,
    actionTimestamp,
    matchId,
    match.version + 1,
    matchId,
    requestId),
    prepare(db, `
      UPDATE matches
      SET settled = 1
      WHERE match_id = ? AND status = 'completed' AND version = ? AND settled = 0
        AND EXISTS (
          SELECT 1 FROM match_actions
          WHERE match_id = ? AND request_id = ? AND response_json IS NULL
        )
    `,
    matchId, match.version + 1, matchId, requestId),
    prepare(db, `
      UPDATE users
      SET coins = coins + ?, total_coins_earned = total_coins_earned + ?,
          total_matches = total_matches + 1,
          total_wins = total_wins + ?, active_match_id = NULL, updated_at = ?
      WHERE uid = ? AND changes() = 1
    `,
    totalBattleCoinsAwarded, totalBattleCoinsAwarded, winner === 'player' ? 1 : 0, actionTimestamp, uid),
    prepare(db, `
      INSERT OR IGNORE INTO coin_transactions (
        id, uid, type, amount, description, balance_after, card_id, match_id, created_at
      )
      SELECT ?, ?, 'computer_battle_reward', ?, ?, users.coins - ? - ?, NULL, ?, ?
      FROM users
      WHERE users.uid = ? AND changes() = 1 AND ? > 0
    `,
    ledgerId(uid, `battle-${matchId}-reward`),
    uid,
    coinsEarned,
    `${computerBattleDifficulties[state.difficulty].label} computer battle victory`,
    firstMatchBonus,
    achievementBonus,
    matchId,
    actionTimestamp,
    uid,
    coinsEarned),
    prepare(db, `
      INSERT OR IGNORE INTO coin_transactions (
        id, uid, type, amount, description, balance_after, card_id, match_id, created_at
      )
      SELECT ?, ?, 'first_match_bonus', ?, 'Day 1 First Match Special Bonus', users.coins - ?, NULL, ?, ?
      FROM users
      WHERE users.uid = ?
        AND ? > 0
        AND EXISTS (SELECT 1 FROM matches WHERE match_id = ? AND uid = ? AND status = 'completed' AND settled = 1)
        AND EXISTS (SELECT 1 FROM match_actions WHERE match_id = ? AND request_id = ? AND response_json IS NULL)
        AND NOT EXISTS (SELECT 1 FROM coin_transactions WHERE uid = ? AND type = 'first_match_bonus')
    `,
    ledgerId(uid, 'first-day-first-match-bonus'),
    uid,
    firstMatchBonus,
    achievementBonus,
    matchId,
    actionTimestamp,
    uid,
    firstMatchBonus,
    matchId,
    uid,
    matchId,
    requestId,
    uid),
    prepare(db, `
      INSERT OR IGNORE INTO coin_transactions (
        id, uid, type, amount, description, balance_after, card_id, match_id, created_at
      )
      SELECT ?, ?, 'achievement_reward', ?, ?, users.coins, NULL, ?, ?
      FROM users
      WHERE users.uid = ?
        AND ? > 0
        AND EXISTS (SELECT 1 FROM matches WHERE match_id = ? AND uid = ? AND status = 'completed' AND settled = 1)
        AND EXISTS (SELECT 1 FROM match_actions WHERE match_id = ? AND request_id = ? AND response_json IS NULL)
        AND NOT EXISTS (SELECT 1 FROM coin_transactions WHERE uid = ? AND id = ?)
    `,
    ledgerId(uid, `achievement-matches-${nextTotalMatches ?? 0}`),
    uid,
    achievementBonus,
    `Achievement: ${nextTotalMatches ?? 0} Matches Completed`,
    matchId,
    actionTimestamp,
    uid,
    achievementBonus,
    matchId,
    uid,
    matchId,
    requestId,
    uid,
    ledgerId(uid, `achievement-matches-${nextTotalMatches ?? 0}`)),
    prepare(db, `
      UPDATE match_actions
      SET response_json = ?
      WHERE match_id = ? AND request_id = ? AND response_json IS NULL
        AND EXISTS (SELECT 1 FROM match_history WHERE match_id = ? AND request_id = ?)
    `,
    JSON.stringify(response), matchId, requestId, matchId, requestId),
  ]
  const results = await db.batch(statements)
  if (!results[1]?.meta?.changes) {
    await run(db, `
      DELETE FROM match_actions
      WHERE match_id = ? AND request_id = ? AND response_json IS NULL
    `, matchId, requestId)
    const latest = await first(db, `
      SELECT action_type, attribute, response_json FROM match_actions
      WHERE match_id = ? AND request_id = ?
    `, matchId, requestId)
    if (latest?.response_json) return { ...parseJson(latest.response_json, null), idempotent: true }
    throw new GameError('aborted', 'The battle changed before this action completed. Try again.')
  }
  const savedAction = await first(db, `
    SELECT response_json FROM match_actions WHERE match_id = ? AND request_id = ?
  `, matchId, requestId)
  if (!savedAction?.response_json) throw new GameError('aborted', 'The battle action could not be saved. Please try again.')
  return parseJson(savedAction.response_json, null)
}

async function claimAchievement(data, user, db) {
  const achievement = getCoinAchievementById(typeof data?.achievementId === 'string' ? data.achievementId.trim() : '')
  if (!achievement) {
    throw new GameError('invalid-argument', 'Choose a valid achievement to claim.')
  }

  const rewardLedgerId = ledgerId(user.uid, `achv-${achievement.id}`)
  const [profileRow, ownedRows, spinCountRow, difficultyWins, existingClaim] = await Promise.all([
    first(db, 'SELECT * FROM users WHERE uid = ?', user.uid),
    all(db, 'SELECT character_id FROM owned_cards WHERE uid = ?', user.uid),
    first(db, 'SELECT COUNT(*) AS total_spins FROM spin_history WHERE uid = ?', user.uid),
    loadDifficultyWins(db, user.uid),
    first(db, 'SELECT id, amount FROM coin_transactions WHERE uid = ? AND id = ?', user.uid, rewardLedgerId),
  ])
  const profile = requireProfile(profileRow)

  if (existingClaim) {
    return {
      achievementId: achievement.id,
      title: achievement.title,
      coins: Number(existingClaim.amount ?? achievement.rewardCoins),
      balance: profile.coins,
      alreadyClaimed: true,
    }
  }

  const ownedCards = ownedRows.map(({ character_id: cardId }) => getCharacterById(cardId)).filter(Boolean)
  const stats = buildAchievementStats({
    profile: {
      ...profileView(profile),
      totalSpins: Number(spinCountRow?.total_spins ?? 0),
      hardWins: difficultyWins.hardWins,
      extremeWins: difficultyWins.extremeWins,
    },
    ownedCards,
  })
  const evaluated = evaluateCoinAchievements(stats, []).find((item) => item.id === achievement.id)
  if (!evaluated?.unlocked) {
    throw new GameError('failed-precondition', 'Complete the requirement for this achievement before claiming its coin reward.')
  }

  const claimedAt = nowIso()
  const results = await db.batch([
    prepare(db, `
      UPDATE users
      SET coins = coins + ?,
          total_coins_earned = total_coins_earned + ?,
          updated_at = ?
      WHERE uid = ?
        AND NOT EXISTS (SELECT 1 FROM coin_transactions WHERE uid = ? AND id = ?)
    `, achievement.rewardCoins, achievement.rewardCoins, claimedAt, user.uid, user.uid, rewardLedgerId),
    prepare(db, `
      INSERT OR IGNORE INTO coin_transactions (
        id, uid, type, amount, description, balance_after, card_id, match_id, created_at
      )
      SELECT ?, ?, 'achievement_reward', ?, ?, users.coins, NULL, NULL, ?
      FROM users
      WHERE users.uid = ?
        AND NOT EXISTS (SELECT 1 FROM coin_transactions WHERE uid = ? AND id = ?)
    `,
    rewardLedgerId,
    user.uid,
    achievement.rewardCoins,
    `Achievement: ${achievement.title}`,
    claimedAt,
    user.uid,
    user.uid,
    rewardLedgerId),
  ])

  const updatedProfile = await first(db, 'SELECT coins FROM users WHERE uid = ?', user.uid)
  if (!results[0]?.meta?.changes) {
    return {
      achievementId: achievement.id,
      title: achievement.title,
      coins: achievement.rewardCoins,
      balance: updatedProfile?.coins ?? profile.coins,
      alreadyClaimed: true,
    }
  }

  return {
    achievementId: achievement.id,
    title: achievement.title,
    coins: achievement.rewardCoins,
    balance: updatedProfile?.coins ?? profile.coins + achievement.rewardCoins,
    alreadyClaimed: false,
  }
}

async function startComputerBattleHandler(data, user, db) {
  return startComputerBattle(data, user, db)
}

export const handlers = {
  getPlayerData,
  ensurePlayerProfile,
  recordPlayerLogin,
  getDailyRewardStatus,
  claimDailyReward,
  purchaseCard,
  spinForCard,
  claimAchievement,
  startComputerBattle: startComputerBattleHandler,
  getActiveComputerBattle,
  getComputerBattleHistory,
  chooseComputerBattleAttribute: (data, user, db) => (
    performComputerBattleAction(data, user, db, 'player-challenge')
  ),
  advanceComputerBattle: (data, user, db) => (
    performComputerBattleAction(data, user, db, 'computer-challenge')
  ),
}

export async function prepareUserForRequest({ db, user, idToken, projectId }) {
  if (!db) throw new GameError('unavailable', 'The D1 database is not configured for this game service.')
  await ensureLegacyImported(db, user, idToken, projectId)
}
