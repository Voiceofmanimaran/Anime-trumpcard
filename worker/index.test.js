import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, test } from 'node:test'
import { battleAttributes } from '../functions/shared/computerBattle.js'
import { getCharacterById } from '../functions/shared/characters.js'
import worker, { handlers } from './index.js'
import { prepareUserForRequest } from './d1-game.js'
import { DocumentSnapshot, resetFirebaseSigningKeyCacheForTests, verifyFirebaseToken } from './firestore.js'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  resetFirebaseSigningKeyCacheForTests()
})

class TestD1Statement {
  constructor(database, sql, values = []) {
    this.database = database
    this.sql = sql
    this.values = values
  }

  bind(...values) {
    return new TestD1Statement(this.database, this.sql, values)
  }

  async first() {
    return this.database.prepare(this.sql).get(...this.values) ?? null
  }

  async all() {
    return { results: this.database.prepare(this.sql).all(...this.values) }
  }

  async run() {
    const result = this.database.prepare(this.sql).run(...this.values)
    return { meta: { changes: Number(result.changes) } }
  }
}

class TestD1 {
  constructor() {
    this.sqlite = new DatabaseSync(':memory:')
    this.batchTail = Promise.resolve()
    this.sqlite.exec('PRAGMA foreign_keys = ON')
    this.sqlite.exec(readFileSync(new URL('./migrations/0001_init.sql', import.meta.url), 'utf8'))
    this.sqlite.exec(readFileSync(new URL('./migrations/0002_legacy_import_and_settlement.sql', import.meta.url), 'utf8'))
    this.sqlite.exec(readFileSync(new URL('./migrations/0003_second_edition_characters.sql', import.meta.url), 'utf8'))
  }

  prepare(sql) {
    return new TestD1Statement(this.sqlite, sql)
  }

  async batch(statements) {
    const execute = async () => {
      this.sqlite.exec('BEGIN IMMEDIATE')
      try {
        const results = []
        for (const statement of statements) {
          results.push(await statement.run())
        }
        this.sqlite.exec('COMMIT')
        return results
      } catch (error) {
        this.sqlite.exec('ROLLBACK')
        throw error
      }
    }
    const pending = this.batchTail.then(execute, execute)
    this.batchTail = pending.catch(() => {})
    return pending
  }

  close() {
    this.sqlite.close()
  }
}

async function createDatabase() {
  const db = new TestD1()
  const catalog = await db.prepare('SELECT COUNT(*) AS count FROM characters').first()
  assert.equal(catalog.count, 45)
  return db
}

async function createPlayer(db, uid, { coins = 0, freeSpins = 3, username = 'TestPlayer' } = {}) {
  const user = { uid, email: `${uid}@example.com`, name: username, picture: null }
  await handlers.ensurePlayerProfile({ username }, user, db)
  await db.prepare(`
    UPDATE users SET coins = ?, free_spins_remaining = ? WHERE uid = ?
  `).bind(coins, freeSpins, uid).run()
  return user
}

async function addOwnedCards(db, uid, cardIds) {
  await db.batch(cardIds.map((cardId) => db.prepare(`
    INSERT INTO owned_cards (uid, character_id, source, source_id, obtained_at)
    VALUES (?, ?, 'test', ?, ?)
  `).bind(uid, cardId, `test-${cardId}`, new Date().toISOString())))
}

function encodeFirestoreValue(value) {
  if (value === null) return { nullValue: null }
  if (value instanceof Date) return { timestampValue: value.toISOString() }
  if (typeof value === 'string') return { stringValue: value }
  if (typeof value === 'boolean') return { booleanValue: value }
  if (Number.isSafeInteger(value)) return { integerValue: String(value) }
  return { doubleValue: value }
}

function encodeFirestoreDocument(name, fields) {
  return {
    name,
    fields: Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, encodeFirestoreValue(value)])),
  }
}

function encodeBase64Url(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

async function makeIdToken(claims, privateKey, kid = 'worker-test-key') {
  const header = encodeBase64Url(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }))
  const payload = encodeBase64Url(JSON.stringify(claims))
  const signedContent = `${header}.${payload}`
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    new TextEncoder().encode(signedContent),
  )
  return `${signedContent}.${encodeBase64Url(new Uint8Array(signature))}`
}

test('Firebase ID tokens are verified against Google signing keys and project claims', async () => {
  const projectId = 'trumpcard-dd1dc'
  const keyPair = await crypto.subtle.generateKey({
    name: 'RSASSA-PKCS1-v1_5',
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: 'SHA-256',
  }, true, ['sign', 'verify'])
  const publicJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey)
  publicJwk.kid = 'worker-test-key'
  const now = Math.floor(Date.now() / 1000)
  const token = await makeIdToken({
    aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`,
    sub: 'player-123',
    iat: now,
    exp: now + 3600,
    auth_time: now,
    email: 'player@example.com',
    name: 'Player One',
  }, keyPair.privateKey)
  let keyRequests = 0
  globalThis.fetch = async (url) => {
    keyRequests += 1
    assert.match(url, /service_accounts\/v1\/jwk\/securetoken/)
    return new Response(JSON.stringify({ keys: [publicJwk] }), {
      status: 200,
      headers: { 'Cache-Control': 'public, max-age=3600' },
    })
  }

  assert.deepEqual(await verifyFirebaseToken(token, { FIREBASE_PROJECT_ID: projectId }), {
    uid: 'player-123',
    email: 'player@example.com',
    name: 'Player One',
    picture: null,
  })
  await assert.rejects(
    makeIdToken({
      aud: 'other-project',
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'player-123',
      iat: now,
      exp: now + 3600,
      auth_time: now,
    }, keyPair.privateKey).then((wrongToken) => verifyFirebaseToken(wrongToken, {
      FIREBASE_PROJECT_ID: projectId,
    })),
    { code: 'unauthenticated' },
  )
  assert.equal(keyRequests, 1)
})

test('Worker rejects unauthenticated calls and disallowed browser origins', async () => {
  const env = {
    ALLOWED_ORIGINS: 'http://localhost:5173',
    FIREBASE_PROJECT_ID: 'trumpcard-dd1dc',
  }
  const unauthenticated = await worker.fetch(new Request('https://worker.example/api/getPlayerData', {
    method: 'POST',
    headers: { Origin: 'http://localhost:5173', 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: {} }),
  }), env)
  assert.equal(unauthenticated.status, 401)
  assert.equal(unauthenticated.headers.get('Access-Control-Allow-Origin'), 'http://localhost:5173')

  const denied = await worker.fetch(new Request('https://worker.example/api/getPlayerData', {
    method: 'POST',
    headers: { Origin: 'https://untrusted.example', 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: {} }),
  }), env)
  assert.equal(denied.status, 403)
  assert.equal(denied.headers.get('Access-Control-Allow-Origin'), null)
})

test('Firestore documents decode timestamps and legacy progress imports without resetting coins or cards', async (context) => {
  const snapshot = new DocumentSnapshot('users/player-123', {
    fields: {
      coins: { integerValue: '725' },
      lastLoginDate: { nullValue: null },
    },
  })
  assert.equal(snapshot.get('coins'), 725)

  const db = await createDatabase()
  context.after(() => db.close())
  const uid = 'player-123'
  const projectId = 'trumpcard-dd1dc'
  const docBase = `projects/${projectId}/databases/(default)/documents`
  const legacyProfile = encodeFirestoreDocument(`${docBase}/users/${uid}`, {
    uid,
    username: 'Maara',
    usernameLower: 'maara',
    email: 'maara@example.com',
    displayName: 'Maara',
    photoURL: null,
    coins: 725,
    totalCoinsEarned: 1000,
    totalCoinsSpent: 275,
    totalMatches: 2,
    totalWins: 1,
    dailyStreak: 4,
    lastLoginDate: '2025-01-04',
    freeSpinsRemaining: 2,
    createdAt: new Date('2024-12-01T00:00:00.000Z'),
    updatedAt: new Date('2025-01-04T00:00:00.000Z'),
  })
  const legacyCard = encodeFirestoreDocument(`${docBase}/users/${uid}/cards/mineta`, {
    cardId: 'mineta',
    source: 'spin',
    obtainedAt: new Date('2025-01-01T00:00:00.000Z'),
  })
  const legacyTransaction = encodeFirestoreDocument(`${docBase}/users/${uid}/transactions/old-reward`, {
    type: 'daily_reward',
    amount: 100,
    description: 'Day 1 login reward',
    balanceAfter: 725,
    createdAt: new Date('2025-01-01T00:00:00.000Z'),
  })
  globalThis.fetch = async (url) => {
    const pathname = new URL(url).pathname
    if (pathname.endsWith(`/documents/users/${uid}`)) {
      return new Response(JSON.stringify(legacyProfile), { status: 200 })
    }
    if (pathname.endsWith(`/documents/users/${uid}/cards`)) {
      return new Response(JSON.stringify({ documents: [legacyCard] }), { status: 200 })
    }
    if (pathname.endsWith(`/documents/users/${uid}/transactions`)) {
      return new Response(JSON.stringify({ documents: [legacyTransaction] }), { status: 200 })
    }
    return new Response(JSON.stringify({ documents: [] }), { status: 200 })
  }

  await prepareUserForRequest({
    db,
    user: { uid, email: 'maara@example.com', name: 'Maara', picture: null },
    idToken: 'owner-token',
    projectId,
  })
  const result = await handlers.getPlayerData({}, { uid }, db)
  assert.equal(result.profile.username, 'Maara')
  assert.equal(result.profile.coins, 725)
  assert.equal(result.profile.totalCoinsEarned, 1000)
  assert.equal(result.profile.freeSpinsRemaining, 2)
  assert.deepEqual(result.ownedCardIds, ['mineta'])
  assert.equal(result.transactions[0].id, 'old-reward')
  assert.equal(result.transactions[0].balanceAfter, 725)

  await handlers.ensurePlayerProfile({ username: 'DifferentName' }, { uid }, db)
  const afterRetry = await handlers.getPlayerData({}, { uid }, db)
  assert.equal(afterRetry.profile.username, 'Maara')
  assert.equal(afterRetry.profile.coins, 725)
  assert.deepEqual(afterRetry.ownedCardIds, ['mineta'])

  await db.prepare('DELETE FROM legacy_imports WHERE uid = ?').bind(uid).run()
  await db.prepare('UPDATE users SET coins = 900 WHERE uid = ?').bind(uid).run()
  await prepareUserForRequest({
    db,
    user: { uid, email: 'maara@example.com', name: 'Maara', picture: null },
    idToken: 'owner-token',
    projectId,
  })
  const afterMigrationRetry = await handlers.getPlayerData({}, { uid }, db)
  assert.equal(afterMigrationRetry.profile.coins, 900)
  assert.deepEqual(afterMigrationRetry.ownedCardIds, ['mineta'])
})

test('new D1 profiles begin at zero and existing profiles are never reset', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())
  const user = await createPlayer(db, 'new-player', { username: 'NewPlayer' })
  const initial = await handlers.getPlayerData({}, user, db)
  assert.equal(initial.profile.coins, 0)
  assert.equal(initial.profile.freeSpinsRemaining, 3)
  assert.deepEqual(initial.ownedCardIds, [])

  await db.prepare('UPDATE users SET coins = 250 WHERE uid = ?').bind(user.uid).run()
  const retry = await handlers.ensurePlayerProfile({ username: 'Renamed' }, user, db)
  const afterRetry = await handlers.getPlayerData({}, user, db)
  assert.equal(retry.created, false)
  assert.equal(afterRetry.profile.username, 'NewPlayer')
  assert.equal(afterRetry.profile.coins, 250)
})

test('daily reward claims are atomic, idempotent, and preserve the existing balance', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())
  const user = await createPlayer(db, 'daily-player', { coins: 25 })
  const request = () => handlers.claimDailyReward({}, user, db)
  const [first, retry] = await Promise.all([request(), request()])

  assert.equal(first.coins, 100)
  assert.equal(first.alreadyClaimed || retry.alreadyClaimed, true)
  const profile = await db.prepare('SELECT coins FROM users WHERE uid = ?').bind(user.uid).first()
  const rewardCount = await db.prepare('SELECT COUNT(*) AS count FROM daily_rewards WHERE uid = ?').bind(user.uid).first()
  const ledgerCount = await db.prepare(`
    SELECT COUNT(*) AS count FROM coin_transactions WHERE uid = ? AND type = 'daily_reward'
  `).bind(user.uid).first()
  assert.equal(profile.coins, 125)
  assert.equal(rewardCount.count, 1)
  assert.equal(ledgerCount.count, 1)
})

test('day 7 daily reward prioritizes an unowned Rare hero card prize alongside coins', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())
  const user = await createPlayer(db, 'day7-hero-player', { coins: 100 })
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  await db.prepare('UPDATE users SET daily_streak = 6, last_login_date = ? WHERE uid = ?')
    .bind(yesterday, user.uid).run()

  await addOwnedCards(db, user.uid, [
    'might-guy',
    'zenitsu-agatsuma',
    'magna-swing',
    'roronoa-zoro',
    'sanji',
    'katsuki-bakugo',
    'asta',
    'levi-ackerman',
  ])

  const statusBefore = await handlers.getDailyRewardStatus({}, user, db)
  assert.equal(statusBefore.day, 7)
  assert.equal(statusBefore.grantsRareCard, true)
  assert.equal(statusBefore.coins, 700)

  const claim = await handlers.claimDailyReward({}, user, db)
  assert.equal(claim.day, 7)
  assert.equal(claim.coins, 700)
  assert.equal(claim.cardId, 'piccolo')
  assert.equal(claim.duplicateCoins, 0)
  assert.equal(getCharacterById(claim.cardId)?.rarity, 'B')
})

test('day 28 daily reward grants a random Unique hero card and 25000 duplicate coins if already owned', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())
  const user = await createPlayer(db, 'day28-unique-player', { coins: 200 })
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  await db.prepare('UPDATE users SET daily_streak = 27, last_login_date = ? WHERE uid = ?')
    .bind(yesterday, user.uid).run()

  await addOwnedCards(db, user.uid, [
    'itachi-uchiha',
    'izuku-midoriya',
    'shoto-todoroki',
    'yami-sukehiro',
    'eren-yeager',
    'yuta-okkotsu',
  ])

  const statusBefore = await handlers.getDailyRewardStatus({}, user, db)
  assert.equal(statusBefore.day, 28)
  assert.equal(statusBefore.grantsRareCard, false)
  assert.equal(statusBefore.grantsUniqueCard, true)
  assert.equal(statusBefore.cardRarity, 'A')
  assert.equal(statusBefore.coins, 2800)

  const claim = await handlers.claimDailyReward({}, user, db)
  assert.equal(claim.day, 28)
  assert.equal(claim.coins, 2800)
  assert.equal(claim.cardId, 'madara-uchiha')
  assert.equal(claim.duplicateCoins, 0)
  assert.equal(getCharacterById(claim.cardId)?.rarity, 'A')

  const dupUser = await createPlayer(db, 'day28-dup-player', { coins: 100, username: 'Day28DupUser' })
  await db.prepare('UPDATE users SET daily_streak = 27, last_login_date = ? WHERE uid = ?')
    .bind(yesterday, dupUser.uid).run()
  await addOwnedCards(db, dupUser.uid, [
    'itachi-uchiha',
    'izuku-midoriya',
    'shoto-todoroki',
    'yami-sukehiro',
    'eren-yeager',
    'yuta-okkotsu',
    'madara-uchiha',
  ])
  const dupClaim = await handlers.claimDailyReward({}, dupUser, db)
  assert.equal(dupClaim.duplicateCoins, 25000)
  const dupProfile = await db.prepare('SELECT coins FROM users WHERE uid = ?').bind(dupUser.uid).first()
  assert.equal(dupProfile.coins, 100 + 2800 + 25000)

  const day21User = await createPlayer(db, 'day21-unique-player', { coins: 0, username: 'Day21Hero' })
  await db.prepare('UPDATE users SET daily_streak = 20, last_login_date = ? WHERE uid = ?')
    .bind(yesterday, day21User.uid).run()
  const day21Claim = await handlers.claimDailyReward({}, day21User, db)
  assert.equal(day21Claim.day, 21)
  assert.equal(day21Claim.coins, 2100)
  assert.equal(day21Claim.cardRarity, 'A')
  assert.equal(getCharacterById(day21Claim.cardId)?.rarity, 'A')
})

test('purchases debit once and record an idempotent ledger entry', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())
  const user = await createPlayer(db, 'shop-player', { coins: 50000 })
  const data = { cardId: 'itachi-uchiha', requestId: 'purchase-request-1234567890' }

  const [purchase, retry] = await Promise.all([
    handlers.purchaseCard(data, user, db),
    handlers.purchaseCard(data, user, db),
  ])
  const profile = await db.prepare('SELECT coins, total_coins_spent FROM users WHERE uid = ?').bind(user.uid).first()
  const card = await db.prepare('SELECT character_id FROM owned_cards WHERE uid = ?').bind(user.uid).first()
  const ledgerCount = await db.prepare(`
    SELECT COUNT(*) AS count FROM coin_transactions
    WHERE uid = ? AND type = 'card_purchase'
  `).bind(user.uid).first()

  assert.equal(purchase.balance, 0)
  assert.ok(purchase.idempotent || retry.idempotent)
  assert.equal(profile.coins, 0)
  assert.equal(profile.total_coins_spent, 50000)
  assert.equal(card.character_id, 'itachi-uchiha')
  assert.equal(ledgerCount.count, 1)
})

test('paid and free spins are idempotent and preserve their server-recorded result', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())
  const user = await createPlayer(db, 'spin-player', { coins: 3000, freeSpins: 0 })
  const data = { requestId: 'spin-request-1234567890' }
  const [result, retry] = await Promise.all([
    handlers.spinForCard(data, user, db),
    handlers.spinForCard(data, user, db),
  ])
  const profile = await db.prepare(`
    SELECT coins, total_coins_spent, free_spins_remaining FROM users WHERE uid = ?
  `).bind(user.uid).first()
  const spinCount = await db.prepare('SELECT COUNT(*) AS count FROM spin_history WHERE uid = ?').bind(user.uid).first()

  assert.equal(result.amountSpent, 2000)
  assert.ok(result.idempotent || retry.idempotent)
  assert.equal(profile.coins, 1000)
  assert.equal(profile.total_coins_spent, 2000)
  assert.equal(profile.free_spins_remaining, 0)
  assert.equal(spinCount.count, 1)
})

test('initial 3 free spins guarantee at least one random Rare card for every new player', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())

  for (let playerIndex = 0; playerIndex < 6; playerIndex += 1) {
    const user = await createPlayer(db, `starter-spin-player-${playerIndex}`, {
      coins: 0,
      freeSpins: 3,
      username: `StarterSpin_${playerIndex}`,
    })
    const results = []
    for (let spinIndex = 0; spinIndex < 3; spinIndex += 1) {
      const result = await handlers.spinForCard({
        requestId: `starter-spin-${playerIndex}-${spinIndex}-1234567890`,
      }, user, db)
      results.push(result)
      assert.equal(result.isFree, true)
      assert.equal(result.amountSpent, 0)
    }

    const hasRareOrBetter = results.some((item) => ['B', 'A', 'S'].includes(item.rarity))
    assert.equal(hasRareOrBetter, true, `Player ${playerIndex} should receive at least one Rare card in 3 free spins`)

    const expectedDuplicateCoins = results.reduce((sum, item) => sum + item.duplicateCoins, 0)
    const profile = await db.prepare('SELECT coins, total_coins_spent, free_spins_remaining FROM users WHERE uid = ?')
      .bind(user.uid).first()
    assert.equal(profile.coins, expectedDuplicateCoins)
    assert.equal(profile.total_coins_spent, 0)
    assert.equal(profile.free_spins_remaining, 0)
  }
})

test('every 20th spin guarantees a Rare card and updates totalSpins count', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())
  const user = await createPlayer(db, 'pity-spin-user', { coins: 100000, freeSpins: 0, username: 'PitySpinner' })

  const timestamp = new Date().toISOString()
  for (let index = 1; index <= 19; index += 1) {
    await db.prepare(`
      INSERT INTO spin_history (
        uid, request_id, card_id, card_name, rarity, is_free, is_duplicate,
        duplicate_coins, amount_spent, balance_after, created_at
      ) VALUES (?, ?, 'mineta', 'Minoru Mineta', 'C', 0, 1, 2000, 2000, 100000, ?)
    `).bind(user.uid, `seed-spin-${index}-123456789012`, timestamp).run()
  }

  const before = await handlers.getPlayerData({}, user, db)
  assert.equal(before.profile.totalSpins, 19)

  const twentieth = await handlers.spinForCard({ requestId: 'pity-spin-20th-1234567890' }, user, db)
  assert.equal(twentieth.rarity, 'B')
  assert.equal(twentieth.guaranteedRare, true)
  assert.equal(twentieth.spinNumber, 20)

  const after = await handlers.getPlayerData({}, user, db)
  assert.equal(after.profile.totalSpins, 20)
})

test('battle start validates ownership, charges once, and never exposes the computer deck', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())
  const user = await createPlayer(db, 'battle-start-player', { coins: 40 })
  const selectedCardIds = ['mineta', 'sakura-haruno', 'jin-kageyama']
  await addOwnedCards(db, user.uid, selectedCardIds)
  const data = {
    requestId: 'battle-start-request-123456',
    difficulty: 'easy',
    selectedCardIds,
  }
  const start = await handlers.startComputerBattle(data, user, db)
  const retry = await handlers.startComputerBattle(data, user, db)
  const privateState = await db.prepare('SELECT computer_deck_json FROM battle_state WHERE match_id = ?')
    .bind(start.battle.matchId).first()
  const profile = await db.prepare('SELECT coins FROM users WHERE uid = ?').bind(user.uid).first()

  assert.equal(start.battle.playerDeckCount, 3)
  assert.equal(start.battle.computerDeckCount, 3)
  assert.equal(start.battle.challenger, start.battle.tossWinner)
  assert.equal('computerDeck' in start.battle, false)
  assert.equal('computerActiveCard' in start.battle, false)
  assert.equal(JSON.parse(privateState.computer_deck_json).length, 3)
  assert.equal(retry.idempotent, true)
  assert.equal(profile.coins, 30)
  await assert.rejects(
    handlers.startComputerBattle({
      ...data,
      requestId: 'invalid-deck-request-123456',
      selectedCardIds: ['mineta', 'sakura-haruno', 'saitama'],
    }, user, db),
    { code: 'failed-precondition' },
  )
})

test('battle ties return both active cards to their decks without changing counts', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())
  const user = await createPlayer(db, 'battle-tie-player', { coins: 30 })
  const selectedCardIds = ['mineta', 'sakura-haruno', 'jin-kageyama']
  await addOwnedCards(db, user.uid, selectedCardIds)
  const started = await handlers.startComputerBattle({
    requestId: 'battle-tie-start-123456789',
    difficulty: 'easy',
    selectedCardIds,
  }, user, db)
  const matchId = started.battle.matchId
  const privateState = await db.prepare('SELECT * FROM battle_state WHERE match_id = ?').bind(matchId).first()
  const computerDeck = JSON.parse(privateState.computer_deck_json)
  computerDeck[0] = selectedCardIds[0]
  await db.prepare(`
    UPDATE battle_state SET computer_deck_json = ? WHERE match_id = ?
  `).bind(JSON.stringify(computerDeck), matchId).run()
  await db.prepare('UPDATE matches SET challenger = ? WHERE match_id = ?').bind('player', matchId).run()

  const result = await handlers.chooseComputerBattleAttribute({
    matchId,
    attribute: 'power',
    requestId: 'battle-tie-action-123456',
  }, user, db)
  const after = await db.prepare('SELECT player_deck_json, computer_deck_json FROM battle_state WHERE match_id = ?')
    .bind(matchId).first()

  assert.equal(result.result.tied, true)
  assert.equal(result.result.winner, null)
  assert.equal(result.battle.consecutiveTies, 1)
  assert.equal(JSON.parse(after.player_deck_json).length, 3)
  assert.equal(JSON.parse(after.computer_deck_json).length, 3)
})

test('all battle difficulties complete and settle exactly one server reward', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())
  const difficulties = [
    { id: 'easy', fee: 10, reward: 100 },
    { id: 'hard', fee: 20, reward: 250 },
    { id: 'extreme', fee: 30, reward: 400 },
  ]
  const playerDeck = ['itachi-uchiha', 'izuku-midoriya', 'saitama']
  const computerDeck = ['mineta', 'mumen-rider', 'connie-springer']

  for (const difficulty of difficulties) {
    const user = await createPlayer(db, `battle-${difficulty.id}`, { coins: 1000, username: `Player_${difficulty.id}` })
    await addOwnedCards(db, user.uid, playerDeck)
    const started = await handlers.startComputerBattle({
      requestId: `battle-${difficulty.id}-request-123456`,
      difficulty: difficulty.id,
      selectedCardIds: playerDeck,
    }, user, db)
    const matchId = started.battle.matchId
    await db.prepare(`
      UPDATE battle_state SET computer_deck_json = ? WHERE match_id = ?
    `).bind(JSON.stringify(computerDeck), matchId).run()
    await db.prepare('UPDATE matches SET challenger = ? WHERE match_id = ?').bind('player', matchId).run()

    let current = started.battle
    let actionNumber = 0
    while (current.status === 'active' && actionNumber < 12) {
      actionNumber += 1
      const stateRow = await db.prepare(`
        SELECT player_deck_json, computer_deck_json FROM battle_state WHERE match_id = ?
      `).bind(matchId).first()
      const playerCard = getCharacterById(JSON.parse(stateRow.player_deck_json)[0])
      const computerCard = getCharacterById(JSON.parse(stateRow.computer_deck_json)[0])
      const bestAttribute = battleAttributes.reduce((best, attribute) => (
        playerCard.battleStats[attribute.id] - computerCard.battleStats[attribute.id]
          > playerCard.battleStats[best.id] - computerCard.battleStats[best.id]
          ? attribute
          : best
      ), battleAttributes[0])
      const response = await handlers.chooseComputerBattleAttribute({
        matchId,
        attribute: bestAttribute.id,
        requestId: `round-${difficulty.id}-${actionNumber}-1234567890`,
      }, user, db)
      current = response.battle
    }

    const match = await db.prepare('SELECT * FROM matches WHERE match_id = ?').bind(matchId).first()
    const profile = await db.prepare('SELECT * FROM users WHERE uid = ?').bind(user.uid).first()
    const rewardCount = await db.prepare(`
      SELECT COUNT(*) AS count FROM coin_transactions
      WHERE uid = ? AND type = 'computer_battle_reward'
    `).bind(user.uid).first()

    assert.equal(match.status, 'completed', `${difficulty.id} match should finish`)
    assert.equal(match.winner, 'player')
    assert.equal(match.coins_earned, difficulty.reward)
    assert.equal(match.settled, 1)
    assert.equal(profile.coins, 1000 - difficulty.fee + difficulty.reward + 5000)
    assert.equal(profile.total_matches, 1)
    assert.equal(profile.total_wins, 1)
    assert.equal(rewardCount.count, 1)

    const bonusCount = await db.prepare(`
      SELECT COUNT(*) AS count FROM coin_transactions
      WHERE uid = ? AND type = 'first_match_bonus'
    `).bind(user.uid).first()
    assert.equal(bonusCount.count, 1)

    const lastAction = await db.prepare(`
      SELECT request_id, response_json FROM match_actions
      WHERE match_id = ? ORDER BY created_at DESC LIMIT 1
    `).bind(matchId).first()
    const action = await handlers.chooseComputerBattleAttribute({
      matchId,
      attribute: JSON.parse(lastAction.response_json).result.attribute,
      requestId: lastAction.request_id,
    }, user, db)
    assert.equal(action.idempotent, true)
    assert.equal((await db.prepare(`
      SELECT COUNT(*) AS count FROM coin_transactions
      WHERE uid = ? AND type = 'computer_battle_reward'
    `).bind(user.uid).first()).count, 1)
    assert.equal((await db.prepare(`
      SELECT COUNT(*) AS count FROM coin_transactions
      WHERE uid = ? AND type = 'first_match_bonus'
    `).bind(user.uid).first()).count, 1)
  }
})

test('day-1 first match 5000 coin bonus is awarded once and skipped on subsequent matches or day 2+', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())
  const playerDeck = ['itachi-uchiha', 'izuku-midoriya', 'saitama']
  const computerDeck = ['mineta', 'mumen-rider', 'connie-springer']

  const runFullMatch = async (user, suffix) => {
    const started = await handlers.startComputerBattle({
      requestId: `bonus-match-${suffix}-start-123456`,
      difficulty: 'easy',
      selectedCardIds: playerDeck,
    }, user, db)
    const matchId = started.battle.matchId
    await db.prepare('UPDATE battle_state SET computer_deck_json = ? WHERE match_id = ?')
      .bind(JSON.stringify(computerDeck), matchId).run()
    await db.prepare('UPDATE matches SET challenger = ? WHERE match_id = ?')
      .bind('player', matchId).run()

    let current = started.battle
    let round = 0
    while (current.status === 'active' && round < 10) {
      round += 1
      const response = await handlers.chooseComputerBattleAttribute({
        matchId,
        attribute: 'power',
        requestId: `bonus-round-${suffix}-${round}-1234567890`,
      }, user, db)
      current = response.battle
    }
    return current
  }

  const dayOneUser = await createPlayer(db, 'day1-bonus-user', { coins: 100, username: 'Day1Player' })
  await addOwnedCards(db, dayOneUser.uid, playerDeck)

  const firstMatch = await runFullMatch(dayOneUser, 'first')
  assert.equal(firstMatch.finalResult.specialBonusCoins, 5000)
  const afterFirst = await db.prepare('SELECT coins, total_matches FROM users WHERE uid = ?').bind(dayOneUser.uid).first()
  assert.equal(afterFirst.coins, 100 - 10 + 100 + 5000)
  assert.equal(afterFirst.total_matches, 1)

  const secondMatch = await runFullMatch(dayOneUser, 'second')
  assert.equal(secondMatch.finalResult.specialBonusCoins, 0)
  const afterSecond = await db.prepare('SELECT coins, total_matches FROM users WHERE uid = ?').bind(dayOneUser.uid).first()
  assert.equal(afterSecond.coins, 5190 - 10 + 100)
  assert.equal(afterSecond.total_matches, 2)

  const dayTwoUser = await createPlayer(db, 'day2-user', { coins: 100, username: 'Day2Player' })
  await addOwnedCards(db, dayTwoUser.uid, playerDeck)
  await db.prepare('UPDATE users SET created_at = ? WHERE uid = ?')
    .bind('2020-01-01T00:00:00.000Z', dayTwoUser.uid).run()
  const dayTwoMatch = await runFullMatch(dayTwoUser, 'day2')
  assert.equal(dayTwoMatch.finalResult.specialBonusCoins, 0)
  const afterDayTwo = await db.prepare('SELECT coins FROM users WHERE uid = ?').bind(dayTwoUser.uid).first()
  assert.equal(afterDayTwo.coins, 100 - 10 + 100)
})

test('every 10 completed matches awards 5000 achievement bonus coins once per milestone', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())
  const playerDeck = ['itachi-uchiha', 'izuku-midoriya', 'saitama']
  const computerDeck = ['mineta', 'mumen-rider', 'connie-springer']

  const user = await createPlayer(db, 'milestone-user', { coins: 500, username: 'MilestoneUser' })
  await addOwnedCards(db, user.uid, playerDeck)
  await db.prepare('UPDATE users SET created_at = ?, total_matches = 8, total_wins = 8 WHERE uid = ?')
    .bind('2020-01-01T00:00:00.000Z', user.uid).run()

  const playMatch = async (tag) => {
    const started = await handlers.startComputerBattle({
      requestId: `milestone-${tag}-start-12345678`,
      difficulty: 'easy',
      selectedCardIds: playerDeck,
    }, user, db)
    const matchId = started.battle.matchId
    await db.prepare('UPDATE battle_state SET computer_deck_json = ? WHERE match_id = ?')
      .bind(JSON.stringify(computerDeck), matchId).run()
    await db.prepare('UPDATE matches SET challenger = ? WHERE match_id = ?')
      .bind('player', matchId).run()

    let current = started.battle
    let round = 0
    while (current.status === 'active' && round < 10) {
      round += 1
      const response = await handlers.chooseComputerBattleAttribute({
        matchId,
        attribute: 'power',
        requestId: `milestone-${tag}-r${round}-1234567890`,
      }, user, db)
      current = response.battle
    }
    return current
  }

  const ninth = await playMatch('9th')
  assert.equal(ninth.finalResult.achievementBonusCoins, 0)
  let profile = await db.prepare('SELECT coins, total_matches FROM users WHERE uid = ?').bind(user.uid).first()
  assert.equal(profile.total_matches, 9)
  assert.equal(profile.coins, 500 - 10 + 100)

  const tenth = await playMatch('10th')
  assert.equal(tenth.finalResult.achievementBonusCoins, 5000)
  profile = await db.prepare('SELECT coins, total_matches FROM users WHERE uid = ?').bind(user.uid).first()
  assert.equal(profile.total_matches, 10)
  assert.equal(profile.coins, 590 - 10 + 100 + 5000)

  await db.prepare('UPDATE users SET total_matches = 19 WHERE uid = ?').bind(user.uid).run()
  const twentieth = await playMatch('20th')
  assert.equal(twentieth.finalResult.achievementBonusCoins, 5000)
  const rewardRows = await db.prepare(`
    SELECT amount, description FROM coin_transactions
    WHERE uid = ? AND type = 'achievement_reward'
    ORDER BY created_at
  `).bind(user.uid).all()
  assert.equal(rewardRows.results.length, 2)
  assert.equal(rewardRows.results[0].amount, 5000)
  assert.equal(rewardRows.results[1].amount, 5000)
})

test('claimAchievement enforces eligibility, awards coins once, and updates getPlayerData', async (context) => {
  const db = await createDatabase()
  context.after(() => db.close())

  const user = await createPlayer(db, 'achv-player', { coins: 1000, username: 'AchvHero' })
  await addOwnedCards(db, user.uid, ['mineta', 'mumen-rider', 'connie-springer'])

  await assert.rejects(
    () => handlers.claimAchievement({ achievementId: 'first-win' }, user, db),
    (error) => error.code === 'failed-precondition',
  )

  await assert.rejects(
    () => handlers.claimAchievement({ achievementId: 'does-not-exist' }, user, db),
    (error) => error.code === 'invalid-argument',
  )

  const firstDeckClaim = await handlers.claimAchievement({ achievementId: 'deck-builder' }, user, db)
  assert.equal(firstDeckClaim.alreadyClaimed, false)
  assert.equal(firstDeckClaim.coins, 750)
  assert.equal(firstDeckClaim.balance, 1750)

  const duplicateDeckClaim = await handlers.claimAchievement({ achievementId: 'deck-builder' }, user, db)
  assert.equal(duplicateDeckClaim.alreadyClaimed, true)
  assert.equal(duplicateDeckClaim.balance, 1750)

  await db.prepare('UPDATE users SET total_wins = 5, daily_streak = 3 WHERE uid = ?').bind(user.uid).run()
  await db.prepare(`
    INSERT INTO matches (
      match_id, uid, request_id, difficulty, status, entry_fee, winner_reward, toss_winner, challenger, winner, created_at, updated_at
    ) VALUES (
      'm-hard-1', ?, 'req-hard-1-123456789012', 'hard', 'completed', 20, 200, 'player', 'player', 'player', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'
    )
  `).bind(user.uid).run()

  const hardWinClaim = await handlers.claimAchievement({ achievementId: 'hard-victor' }, user, db)
  assert.equal(hardWinClaim.alreadyClaimed, false)
  assert.equal(hardWinClaim.coins, 2500)
  assert.equal(hardWinClaim.balance, 4250)

  const playerData = await handlers.getPlayerData({}, user, db)
  assert.equal(playerData.profile.coins, 4250)
  assert.equal(playerData.profile.hardWins, 1)
  assert.equal(playerData.profile.extremeWins, 0)
  assert.deepEqual(playerData.profile.claimedAchievementIds.sort(), ['deck-builder', 'hard-victor'])
})
