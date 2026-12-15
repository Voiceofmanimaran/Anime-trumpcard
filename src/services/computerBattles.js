import { callGameFunction } from './gameFunctions.js'

async function callBattleFunction(name, data) {
  return callGameFunction(name, data)
}

export function getActiveComputerBattle() {
  return callBattleFunction('getActiveComputerBattle')
}

export function getComputerBattleHistory(limit = 10) {
  return callBattleFunction('getComputerBattleHistory', { limit })
}

export function startComputerBattle({ difficulty, selectedCardIds, requestId }) {
  return callBattleFunction('startComputerBattle', { difficulty, selectedCardIds, requestId })
}

export function chooseComputerBattleAttribute({ matchId, attribute, requestId }) {
  return callBattleFunction('chooseComputerBattleAttribute', { matchId, attribute, requestId })
}

export function advanceComputerBattle({ matchId, requestId }) {
  return callBattleFunction('advanceComputerBattle', { matchId, requestId })
}
