export const computerBattleDifficulties = {
  easy: { id: 'easy', label: 'Easy', entryFee: 10, winnerReward: 100 },
  hard: { id: 'hard', label: 'Hard', entryFee: 20, winnerReward: 250 },
  extreme: { id: 'extreme', label: 'Extreme Hard', entryFee: 30, winnerReward: 400 },
}

export const battleAttributes = [
  { id: 'attack', label: 'Attack' },
  { id: 'defense', label: 'Defense' },
  { id: 'speed', label: 'Speed' },
  { id: 'power', label: 'Power' },
  { id: 'intelligence', label: 'Intelligence' },
  { id: 'durability', label: 'Durability' },
  { id: 'combat', label: 'Combat' },
  { id: 'specialAbility', label: 'Special Ability' },
]

export const maxConsecutiveBattleTies = 8
const defaultRandomIndex = (max) => Math.floor(Math.random() * max)

export function isValidBattleDeck(cardIds, ownedCardIds, availableCardIds) {
  if (!Array.isArray(cardIds) || cardIds.length !== 3 || new Set(cardIds).size !== 3) return false

  const available = new Set(availableCardIds)
  const owned = new Set(ownedCardIds)
  return cardIds.every((cardId) => typeof cardId === 'string' && available.has(cardId) && owned.has(cardId))
}

export function selectComputerBattleDeck(cardIds, excludedCardIds, randomIndex = defaultRandomIndex) {
  const excluded = new Set(excludedCardIds)
  const pool = cardIds.filter((cardId) => !excluded.has(cardId))

  if (pool.length < 3) throw new RangeError('At least three available computer cards are required.')

  for (let index = 0; index < 3; index += 1) {
    const swapIndex = index + randomIndex(pool.length - index)
    ;[pool[index], pool[swapIndex]] = [pool[swapIndex], pool[index]]
  }

  return pool.slice(0, 3)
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
  randomIndex = defaultRandomIndex,
}) {
  const attributes = battleAttributes.map(({ id }) => id)
  if (!computerStats || !visiblePlayerStats || attributes.some((attribute) => (
    !Number.isFinite(computerStats[attribute]) || !Number.isFinite(visiblePlayerStats[attribute])
  ))) {
    throw new TypeError('Battle attributes must be available for both active cards.')
  }

  if (difficulty === 'easy') {
    if (randomIndex(100) < 75) return attributes[randomIndex(attributes.length)]
    return chooseHighest(attributes.map((id) => ({ id, score: computerStats[id] })), randomIndex)
  }

  if (difficulty !== 'hard' && difficulty !== 'extreme') {
    throw new RangeError('Unknown computer battle difficulty.')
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
