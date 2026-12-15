import assert from 'node:assert/strict'
import test from 'node:test'
import { characters } from './characters.js'
import {
  battleAttributes,
  computerBattleDifficulties,
  chooseComputerBattleAttribute,
  difficultyUserWinChance,
  isValidBattleDeck,
  maxConsecutiveBattleTies,
  resolveComputerBattleRound,
  selectComputerBattleDeck,
} from './computerBattle.js'

const cardIds = characters.map(({ id }) => id)
const fixedRandom = (value) => () => value

test('all catalog cards have complete numeric battle attributes', () => {
  assert.equal(battleAttributes.length, 8)
  for (const card of characters) {
    assert.deepEqual(
      Object.keys(card.battleStats).sort(),
      battleAttributes.map(({ id }) => id).sort(),
    )
    assert.ok(Object.values(card.battleStats).every(Number.isFinite), card.id)
  }
})

test('difficulty entry fees and winner rewards match the configured game economy', () => {
  assert.deepEqual(
    Object.values(computerBattleDifficulties).map(({ id, entryFee, winnerReward }) => ({ id, entryFee, winnerReward })),
    [
      { id: 'easy', entryFee: 10, winnerReward: 100 },
      { id: 'hard', entryFee: 20, winnerReward: 250 },
      { id: 'extreme', entryFee: 30, winnerReward: 400 },
    ],
  )
})

test('player battle deck requires exactly three distinct cards that are owned', () => {
  const owned = ['saitama', 'mineta', 'usopp']
  assert.equal(isValidBattleDeck(owned, owned, cardIds), true)
  assert.equal(isValidBattleDeck(['saitama', 'mineta', 'mineta'], owned, cardIds), false)
  assert.equal(isValidBattleDeck(['saitama', 'mineta'], owned, cardIds), false)
  assert.equal(isValidBattleDeck(['saitama', 'mineta', 'unknown'], owned, cardIds), false)
  assert.equal(isValidBattleDeck(['saitama', 'mineta', 'usopp'], ['saitama'], cardIds), false)
})

test('computer deck is random, unique, and excludes the player battle deck', () => {
  const selected = ['saitama', 'mineta', 'usopp']
  const computerDeck = selectComputerBattleDeck(cardIds, selected, (max) => max - 1)
  assert.equal(computerDeck.length, 3)
  assert.equal(new Set(computerDeck).size, 3)
  assert.equal(computerDeck.some((cardId) => selected.includes(cardId)), false)

  const defaultRandomDeck = selectComputerBattleDeck(cardIds, selected)
  assert.equal(defaultRandomDeck.length, 3)
  assert.equal(new Set(defaultRandomDeck).size, 3)
  assert.equal(defaultRandomDeck.some((cardId) => selected.includes(cardId)), false)
})

test('easy computer can choose randomly while higher difficulties choose a strategic edge', () => {
  const computerStats = Object.fromEntries(battleAttributes.map(({ id }) => [id, 1]))
  const playerStats = Object.fromEntries(battleAttributes.map(({ id }) => [id, 0]))
  computerStats.power = 50
  playerStats.power = 10
  computerStats.speed = 100
  playerStats.speed = 90

  assert.equal(chooseComputerBattleAttribute({
    difficulty: 'easy',
    computerStats,
    visiblePlayerStats: playerStats,
    randomIndex: (max) => max === 100 ? 0 : 1,
  }), 'hp')
  assert.equal(chooseComputerBattleAttribute({
    difficulty: 'hard',
    computerStats,
    visiblePlayerStats: playerStats,
    randomIndex: fixedRandom(0),
  }), 'power')
  assert.equal(chooseComputerBattleAttribute({
    difficulty: 'extreme',
    computerStats,
    visiblePlayerStats: playerStats,
    randomIndex: fixedRandom(0),
  }), 'power')
})

test('round winner takes both active cards at the back and the loser loses one', () => {
  const result = resolveComputerBattleRound({
    playerDeck: ['p1', 'p2', 'p3'],
    computerDeck: ['c1', 'c2', 'c3'],
    playerStats: { power: 98 },
    computerStats: { power: 92 },
    attribute: 'power',
    challenger: 'player',
  })

  assert.equal(result.winner, 'player')
  assert.deepEqual(result.playerDeck, ['p2', 'p3', 'p1', 'c1'])
  assert.deepEqual(result.computerDeck, ['c2', 'c3'])
  assert.equal(result.nextChallenger, 'player')
})

test('ties rotate both active cards and let the challenger choose again', () => {
  const result = resolveComputerBattleRound({
    playerDeck: ['p1', 'p2', 'p3'],
    computerDeck: ['c1', 'c2', 'c3'],
    playerStats: { durability: 500 },
    computerStats: { durability: 500 },
    attribute: 'durability',
    challenger: 'computer',
  })

  assert.equal(result.winner, null)
  assert.equal(result.nextChallenger, 'computer')
  assert.deepEqual(result.playerDeck, ['p2', 'p3', 'p1'])
  assert.deepEqual(result.computerDeck, ['c2', 'c3', 'c1'])
})

test('repeated ties force a bounded sudden-death decision', () => {
  const result = resolveComputerBattleRound({
    playerDeck: ['p1', 'p2', 'p3'],
    computerDeck: ['c1', 'c2', 'c3'],
    playerStats: { speed: 100 },
    computerStats: { speed: 100 },
    attribute: 'speed',
    challenger: 'player',
    consecutiveTies: maxConsecutiveBattleTies - 1,
    randomIndex: fixedRandom(0),
  })

  assert.equal(result.suddenDeath, true)
  assert.equal(result.winner, 'player')
  assert.deepEqual(result.playerDeck, ['p2', 'p3', 'p1', 'c1'])
  assert.deepEqual(result.computerDeck, ['c2', 'c3'])
})

test('computer battle decks follow difficulty rarity combinations', () => {
  const playerDeck = ['connie-springer', 'genos', 'mineta']
  const byId = new Map(characters.map((c) => [c.id, c]))

  const easyDeck = selectComputerBattleDeck(cardIds, playerDeck, fixedRandom(0), {
    difficulty: 'easy',
    characters,
    rookieMode: true,
  })
  assert.equal(easyDeck.length, 3)
  assert.ok(easyDeck.every((id) => byId.get(id).rarity === 'C'))

  const hardDeck = selectComputerBattleDeck(cardIds, playerDeck, fixedRandom(0), {
    difficulty: 'hard',
    characters,
    toughMode: true,
  })
  const hardRarities = hardDeck.map((id) => byId.get(id).rarity)
  assert.ok(hardRarities.includes('B'))
  assert.ok(hardRarities.includes('C'))
  assert.ok(hardRarities.every((r) => r === 'B' || r === 'C'))

  const extremeDeck = selectComputerBattleDeck(cardIds, playerDeck, fixedRandom(0), {
    difficulty: 'extreme',
    characters,
    rookieMode: false,
    toughMode: false,
  })
  const extremeRarities = extremeDeck.map((id) => byId.get(id).rarity)
  assert.ok(extremeRarities.includes('A'))
  assert.ok(extremeRarities.includes('B'))
  assert.ok(extremeRarities.every((r) => r === 'A' || r === 'B'))
})

test('rookie mode favors the player while calibrated mode applies 70/40/20 win targets', () => {
  assert.deepEqual(difficultyUserWinChance, { easy: 70, hard: 40, extreme: 20 })

  const computerStats = Object.fromEntries(battleAttributes.map(({ id }) => [id, 50]))
  const playerStats = Object.fromEntries(battleAttributes.map(({ id }) => [id, 60]))
  computerStats.power = 200
  playerStats.power = 10
  computerStats.durability = 5
  playerStats.durability = 100

  assert.equal(chooseComputerBattleAttribute({
    difficulty: 'extreme',
    computerStats,
    visiblePlayerStats: playerStats,
    rookieMode: true,
    randomIndex: fixedRandom(0),
  }), 'durability')

  // Roll = 65: Easy (<70) favors player ('durability'), Hard (>=40) & Extreme (>=20) pick optimal ('power').
  assert.equal(chooseComputerBattleAttribute({
    difficulty: 'easy',
    computerStats,
    visiblePlayerStats: playerStats,
    toughMode: true,
    randomIndex: (max) => max === 100 ? 65 : 0,
  }), 'durability')

  assert.equal(chooseComputerBattleAttribute({
    difficulty: 'hard',
    computerStats,
    visiblePlayerStats: playerStats,
    toughMode: true,
    randomIndex: (max) => max === 100 ? 65 : 0,
  }), 'power')

  assert.equal(chooseComputerBattleAttribute({
    difficulty: 'extreme',
    computerStats,
    visiblePlayerStats: playerStats,
    toughMode: true,
    randomIndex: (max) => max === 100 ? 65 : 0,
  }), 'power')

  // Roll = 15 (<20): even Extreme gives the player a 20% opening.
  assert.equal(chooseComputerBattleAttribute({
    difficulty: 'extreme',
    computerStats,
    visiblePlayerStats: playerStats,
    toughMode: true,
    randomIndex: (max) => max === 100 ? 15 : 0,
  }), 'durability')
})
