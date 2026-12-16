import assert from 'node:assert/strict'
import test from 'node:test'
import {
  dailyRewardForDay,
  duplicateRewards,
  nextDailyStreak,
  rarityFromRoll,
  rarityWeights,
} from './gameLogic.js'
import { characters, shopPrices } from './characters.js'

test('spin rarity ranges match the configured 95%, 3.5%, 1%, and 0.5% weights', () => {
  assert.equal(Object.values(rarityWeights).reduce((sum, weight) => sum + weight, 0), 10000)
  assert.equal(rarityFromRoll(0), 'C')
  assert.equal(rarityFromRoll(9499), 'C')
  assert.equal(rarityFromRoll(9500), 'B')
  assert.equal(rarityFromRoll(9849), 'B')
  assert.equal(rarityFromRoll(9850), 'A')
  assert.equal(rarityFromRoll(9949), 'A')
  assert.equal(rarityFromRoll(9950), 'S')
  assert.equal(rarityFromRoll(9999), 'S')
})

test('daily reward milestones include weekly rare-card days, day-21 & day-28 unique cards, and the exact day-30 bonus', () => {
  assert.deepEqual(dailyRewardForDay(1), { day: 1, coins: 100, grantsRareCard: false, grantsUniqueCard: false, cardRarity: null })
  assert.deepEqual(dailyRewardForDay(7), { day: 7, coins: 700, grantsRareCard: true, grantsUniqueCard: false, cardRarity: 'B' })
  assert.deepEqual(dailyRewardForDay(14), { day: 14, coins: 1400, grantsRareCard: true, grantsUniqueCard: false, cardRarity: 'B' })
  assert.deepEqual(dailyRewardForDay(21), { day: 21, coins: 2100, grantsRareCard: false, grantsUniqueCard: true, cardRarity: 'A' })
  assert.deepEqual(dailyRewardForDay(28), { day: 28, coins: 2800, grantsRareCard: false, grantsUniqueCard: true, cardRarity: 'A' })
  assert.deepEqual(dailyRewardForDay(30), { day: 30, coins: 13000, grantsRareCard: false, grantsUniqueCard: false, cardRarity: null })
})

test('daily streak continues only on the next UTC calendar day and wraps after day 30', () => {
  assert.equal(nextDailyStreak(4, '2026-12-14', '2026-12-15'), 5)
  assert.equal(nextDailyStreak(4, '2026-12-13', '2026-12-15'), 1)
  assert.equal(nextDailyStreak(30, '2026-12-14', '2026-12-15'), 1)
  assert.equal(nextDailyStreak(8, null, '2026-12-15'), 1)
})

test('duplicate coin rewards match server economy settings', () => {
  assert.deepEqual(duplicateRewards, { C: 2000, B: 10000, A: 25000, S: 50000 })
})

test('the authoritative catalog maps each supplied card to a unique ID and excludes Common from shop rows', () => {
  assert.equal(characters.length, 45)
  assert.equal(new Set(characters.map((character) => character.id)).size, characters.length)
  assert.deepEqual(shopPrices, { C: 2000, B: 20000, A: 50000, S: 100000 })
  assert.deepEqual(
    characters.filter((character) => character.rarity !== 'C').map((character) => character.rarity).sort(),
    [
      'A', 'A', 'A', 'A', 'A', 'A', 'A',
      'B', 'B', 'B', 'B', 'B', 'B', 'B', 'B', 'B',
      'S', 'S', 'S', 'S', 'S',
    ].sort(),
  )
})

