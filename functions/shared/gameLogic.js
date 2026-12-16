export const spinCost = 2000
export const initialFreeSpins = 3
export const rareGuaranteeSpinInterval = 20
export const rarityWeights = { C: 9500, B: 350, A: 100, S: 50 }
export const duplicateRewards = { C: 2000, B: 10000, A: 25000, S: 50000 }

const utcDayMilliseconds = 24 * 60 * 60 * 1000

export function rarityFromRoll(roll) {
  if (!Number.isInteger(roll) || roll < 0 || roll >= 10000) {
    throw new RangeError('Rarity roll must be an integer from 0 to 9999.')
  }

  let cumulativeWeight = 0
  for (const [rarity, weight] of Object.entries(rarityWeights)) {
    cumulativeWeight += weight
    if (roll < cumulativeWeight) return rarity
  }

  throw new Error('Configured rarity weights must total 10000.')
}

export function dailyRewardForDay(day) {
  if (!Number.isInteger(day) || day < 1 || day > 30) {
    throw new RangeError('Daily reward day must be between 1 and 30.')
  }

  const cardRarity = (day === 21 || day === 28) ? 'A' : (day % 7 === 0 ? 'B' : null)
  return {
    day,
    coins: day * 100 + (day === 30 ? 10000 : 0),
    grantsRareCard: cardRarity === 'B',
    grantsUniqueCard: cardRarity === 'A',
    cardRarity,
  }
}

export function nextDailyStreak(currentStreak, lastLoginDate, today) {
  if (!lastLoginDate) return 1
  if (lastLoginDate === today) return Math.max(1, Math.min(30, currentStreak || 1))

  const last = Date.parse(`${lastLoginDate}T00:00:00.000Z`)
  const current = Date.parse(`${today}T00:00:00.000Z`)
  if (!Number.isFinite(last) || !Number.isFinite(current)) {
    throw new RangeError('Daily reward dates must be valid UTC calendar dates.')
  }

  if (current - last === utcDayMilliseconds) {
    return currentStreak >= 30 ? 1 : Math.max(1, currentStreak + 1)
  }

  return 1
}

export function utcDateString(date = new Date()) {
  return date.toISOString().slice(0, 10)
}
