import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildAchievementStats,
  coinAchievements,
  evaluateCoinAchievements,
  getCoinAchievementById,
} from './achievements.js'

test('coin achievements catalog exposes valid positive coin rewards and unique IDs', () => {
  const ids = new Set(coinAchievements.map((item) => item.id))
  assert.equal(ids.size, coinAchievements.length)
  assert.ok(coinAchievements.length >= 15)
  for (const achievement of coinAchievements) {
    assert.ok(Number.isSafeInteger(achievement.rewardCoins) && achievement.rewardCoins > 0)
    assert.ok(Number.isSafeInteger(achievement.goal) && achievement.goal > 0)
    assert.equal(getCoinAchievementById(achievement.id)?.title, achievement.title)
  }
})

test('evaluateCoinAchievements computes unlocked, claimed, and claimable flags accurately', () => {
  const stats = buildAchievementStats({
    profile: {
      totalMatches: 6,
      totalWins: 5,
      hardWins: 1,
      extremeWins: 0,
      totalSpins: 10,
      dailyStreak: 3,
    },
    ownedCards: [
      { id: 'c1', rarity: 'C' },
      { id: 'c2', rarity: 'B' },
      { id: 'c3', rarity: 'B' },
      { id: 'c4', rarity: 'A' },
    ],
  })

  const evaluated = evaluateCoinAchievements(stats, ['first-win', 'rare-collector'])
  const byId = Object.fromEntries(evaluated.map((item) => [item.id, item]))

  assert.equal(byId['first-win'].unlocked, true)
  assert.equal(byId['first-win'].claimed, true)
  assert.equal(byId['first-win'].claimable, false)

  assert.equal(byId['five-wins'].unlocked, true)
  assert.equal(byId['five-wins'].claimed, false)
  assert.equal(byId['five-wins'].claimable, true)

  assert.equal(byId['hard-victor'].claimable, true)
  assert.equal(byId['extreme-victor'].unlocked, false)
  assert.equal(byId['rare-collector'].claimed, true)
  assert.equal(byId['unique-collector'].claimable, true)
  assert.equal(byId['spin-10'].claimable, true)
  assert.equal(byId['streak-3'].claimable, true)
})
