export const computerBattleDifficulties = {
  easy: { id: 'easy', label: 'Easy', entryFee: 10, winnerReward: 100 },
  hard: { id: 'hard', label: 'Hard', entryFee: 20, winnerReward: 250 },
  extreme: { id: 'extreme', label: 'Extreme Hard', entryFee: 30, winnerReward: 400 },
}

export const battleAttributes = [
  { id: 'power', label: 'Power' },
  { id: 'hp', label: 'HP' },
  { id: 'speed', label: 'Speed' },
  { id: 'iq', label: 'IQ' },
  { id: 'specialAbility', label: 'Special Ability' },
  { id: 'ego', label: 'Ego' },
  { id: 'bravery', label: 'Bravery' },
  { id: 'durability', label: 'Durability' },
]

export const maxConsecutiveBattleTies = 8
const defaultRandomIndex = (max) => Math.floor(Math.random() * max)

export const rookieWinThresholdMatches = 5
export const dayOneFirstMatchBonusCoins = 5000
export const matchMilestoneInterval = 10
export const matchMilestoneRewardCoins = 5000
export const difficultyUserWinChance = {
  easy: 70,
  hard: 40,
  extreme: 20,
}

export function isValidBattleDeck(cardIds, ownedCardIds, availableCardIds) {
  if (!Array.isArray(cardIds) || cardIds.length !== 3 || new Set(cardIds).size !== 3) return false

  const available = new Set(availableCardIds)
  const owned = new Set(ownedCardIds)
  return cardIds.every((cardId) => typeof cardId === 'string' && available.has(cardId) && owned.has(cardId))
}

function shuffleWithRandom(items, randomIndex) {
  const pool = [...items]
  for (let index = 0; index < pool.length; index += 1) {
    const swapIndex = index + randomIndex(pool.length - index)
    ;[pool[index], pool[swapIndex]] = [pool[swapIndex], pool[index]]
  }
  return pool
}

function getCardStatScore(card) {
  if (!card?.battleStats) return 0
  return battleAttributes.reduce((sum, { id }) => sum + (Number(card.battleStats[id]) || 0), 0)
}

function pickFromTier(tierCards, count, { rookieMode, randomIndex }) {
  if (!tierCards.length || count <= 0) return []
  if (rookieMode) {
    const sorted = [...tierCards].sort((a, b) => getCardStatScore(a) - getCardStatScore(b))
    const focusSize = Math.min(sorted.length, Math.max(count + 2, Math.ceil(sorted.length * 0.6)))
    return shuffleWithRandom(sorted.slice(0, focusSize), randomIndex).slice(0, count)
  }
  return shuffleWithRandom(tierCards, randomIndex).slice(0, count)
}

export function selectComputerBattleDeck(cardIds, excludedCardIds, randomIndex = defaultRandomIndex, options = null) {
  const excluded = new Set(excludedCardIds)
  const pool = cardIds.filter((cardId) => !excluded.has(cardId))

  if (pool.length < 3) throw new RangeError('At least three available computer cards are required.')

  if (!options?.difficulty || !Array.isArray(options?.characters)) {
    return shuffleWithRandom(pool, randomIndex).slice(0, 3)
  }

  const { difficulty, characters, rookieMode = false } = options
  const availableChars = characters.filter((char) => !excluded.has(char.id))
  const byRarity = (rarity) => availableChars.filter((char) => char.rarity === rarity)

  const common = byRarity('C')
  const rare = byRarity('B')
  const unique = byRarity('A')

  let chosen = []
  const pickOpts = { rookieMode, randomIndex }

  if (difficulty === 'easy') {
    chosen = pickFromTier(common, 3, pickOpts)
  } else if (difficulty === 'hard') {
    const rarePick = pickFromTier(rare, 1, pickOpts)
    const commonPick = pickFromTier(common, 2, pickOpts)
    chosen = [...rarePick, ...commonPick]
    if (chosen.length < 3) {
      const usedIds = new Set(chosen.map((c) => c.id))
      const remainingHard = [...rare, ...common].filter((c) => !usedIds.has(c.id))
      chosen = [...chosen, ...pickFromTier(remainingHard, 3 - chosen.length, pickOpts)]
    }
  } else if (difficulty === 'extreme') {
    const uniquePick = pickFromTier(unique, 1, pickOpts)
    const rarePick = pickFromTier(rare, 2, pickOpts)
    chosen = [...uniquePick, ...rarePick]
    if (chosen.length < 3) {
      const usedIds = new Set(chosen.map((c) => c.id))
      const remainingExtreme = [...unique, ...rare].filter((c) => !usedIds.has(c.id))
      chosen = [...chosen, ...pickFromTier(remainingExtreme, 3 - chosen.length, pickOpts)]
    }
  }

  if (chosen.length < 3) {
    const chosenIds = new Set(chosen.map((c) => c.id))
    const fallback = availableChars.filter((c) => !chosenIds.has(c.id))
    chosen = [...chosen, ...pickFromTier(fallback, 3 - chosen.length, pickOpts)]
  }

  return shuffleWithRandom(chosen.slice(0, 3), randomIndex).map((c) => c.id)
}

function chooseHighest(scoredAttributes, randomIndex) {
  const highestScore = Math.max(...scoredAttributes.map(({ score }) => score))
  const best = scoredAttributes.filter(({ score }) => score === highestScore)
  return best[randomIndex(best.length)].id
}

export function chooseComputerBattleAttribute({
  difficulty,
  computerStats,
  visiblePlayerStats,
  playerAttributeCounts = {},
  rookieMode = false,
  toughMode = false,
  randomIndex = defaultRandomIndex,
}) {
  const attributes = battleAttributes.map(({ id }) => id)
  if (!computerStats || !visiblePlayerStats || attributes.some((attribute) => (
    !Number.isFinite(computerStats[attribute]) || !Number.isFinite(visiblePlayerStats[attribute])
  ))) {
    throw new TypeError('Battle attributes must be available for both active cards.')
  }

  if (difficulty !== 'easy' && difficulty !== 'hard' && difficulty !== 'extreme') {
    throw new RangeError('Unknown computer battle difficulty.')
  }

  // First 5 matches: computer picks unfavorable/low-margin attributes so new players win smoothly.
  if (rookieMode) {
    const rookieScored = attributes.map((id) => ({
      id,
      score: visiblePlayerStats[id] - computerStats[id],
    }))
    return chooseHighest(rookieScored, randomIndex)
  }

  // Calibrated mode after initial matches: 70% Easy, 40% Hard, 20% Extreme user win targets.
  if (toughMode) {
    const userWinPct = difficultyUserWinChance[difficulty] ?? 50
    if (randomIndex(100) < userWinPct) {
      const playerFavored = attributes.map((id) => ({
        id,
        score: visiblePlayerStats[id] - computerStats[id],
      }))
      return chooseHighest(playerFavored, randomIndex)
    }
    const computerFavored = attributes.map((id) => {
      const margin = computerStats[id] - visiblePlayerStats[id]
      const winBonus = margin > 0 ? 1000000 : 0
      const relativeEdge = computerStats[id] / (computerStats[id] + visiblePlayerStats[id] || 1)
      return { id, score: winBonus + margin + relativeEdge * 12 }
    })
    return chooseHighest(computerFavored, randomIndex)
  }

  if (difficulty === 'easy') {
    if (randomIndex(100) < 75) return attributes[randomIndex(attributes.length)]
    return chooseHighest(attributes.map((id) => ({ id, score: computerStats[id] })), randomIndex)
  }

  const totalPlayerChoices = Object.values(playerAttributeCounts).reduce((sum, count) => sum + count, 0)
  const scoredAttributes = attributes.map((id) => {
    const margin = computerStats[id] - visiblePlayerStats[id]
    if (difficulty === 'hard') {
      const historicalAvoidance = totalPlayerChoices
        ? 4 * (1 - (playerAttributeCounts[id] ?? 0) / totalPlayerChoices)
        : 0
      return { id, score: margin + historicalAvoidance }
    }

    const relativeEdge = computerStats[id] / (computerStats[id] + visiblePlayerStats[id] || 1)
    return { id, score: margin + relativeEdge * 8 }
  })

  return chooseHighest(scoredAttributes, randomIndex)
}

export function resolveComputerBattleRound({
  playerDeck,
  computerDeck,
  playerStats,
  computerStats,
  attribute,
  challenger,
  consecutiveTies = 0,
  randomIndex = defaultRandomIndex,
}) {
  if (!playerDeck.length || !computerDeck.length) {
    throw new RangeError('Both battle decks must have an active card.')
  }
  if (!battleAttributes.some(({ id }) => id === attribute)) {
    throw new RangeError('A valid battle attribute is required.')
  }
  if (challenger !== 'player' && challenger !== 'computer') {
    throw new RangeError('A valid battle challenger is required.')
  }

  const playerCardId = playerDeck[0]
  const computerCardId = computerDeck[0]
  const playerValue = playerStats[attribute]
  const computerValue = computerStats[attribute]
  if (!Number.isFinite(playerValue) || !Number.isFinite(computerValue)) {
    throw new TypeError('Active cards must have a numeric value for the selected attribute.')
  }

  const tied = playerValue === computerValue
  const nextTieCount = tied ? consecutiveTies + 1 : 0
  const suddenDeath = tied && nextTieCount >= maxConsecutiveBattleTies
  const winner = tied && !suddenDeath
    ? null
    : tied
      ? randomIndex(2) === 0 ? 'player' : 'computer'
      : playerValue > computerValue ? 'player' : 'computer'
  const playerRemaining = playerDeck.slice(1)
  const computerRemaining = computerDeck.slice(1)

  let nextPlayerDeck
  let nextComputerDeck
  if (!winner) {
    nextPlayerDeck = [...playerRemaining, playerCardId]
    nextComputerDeck = [...computerRemaining, computerCardId]
  } else if (winner === 'player') {
    nextPlayerDeck = [...playerRemaining, playerCardId, computerCardId]
    nextComputerDeck = computerRemaining
  } else {
    nextPlayerDeck = playerRemaining
    nextComputerDeck = [...computerRemaining, computerCardId, playerCardId]
  }

  return {
    playerDeck: nextPlayerDeck,
    computerDeck: nextComputerDeck,
    playerCardId,
    computerCardId,
    attribute,
    playerValue,
    computerValue,
    tied,
    suddenDeath,
    winner,
    nextChallenger: winner ?? challenger,
    consecutiveTies: tied && !suddenDeath ? nextTieCount : 0,
  }
}
