import { useCallback, useEffect, useRef, useState } from 'react'
import { cards as catalog } from '../data/cards.js'
import { callGameFunction } from '../services/gameFunctions.js'

const cardsById = new Map(catalog.map((card) => [card.id, card]))

export function usePlayerData(user) {
  const [profile, setProfile] = useState(null)
  const [ownedCards, setOwnedCards] = useState([])
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const requestGeneration = useRef(0)

  const refresh = useCallback(async () => {
    if (!user) {
      setProfile(null)
      setOwnedCards([])
      setTransactions([])
      setLoading(false)
      setError('')
      return true
    }

    const generation = ++requestGeneration.current
    try {
      const data = await callGameFunction('getPlayerData')
      if (!data || !Array.isArray(data.ownedCardIds) || !Array.isArray(data.transactions)
        || (data.profile !== null && typeof data.profile !== 'object')) {
        throw new Error('The game service returned incomplete player data.')
      }
      const cards = data.ownedCardIds.map((cardId) => cardsById.get(cardId))
      if (cards.some((card) => !card)) {
        throw new Error('Your collection contains a card that is missing from this game version.')
      }
      if (generation === requestGeneration.current) {
        setProfile(data.profile)
        setOwnedCards(cards)
        setTransactions(data.transactions)
        setError('')
      }
      return true
    } catch (loadError) {
      if (generation === requestGeneration.current) {
        setError(loadError instanceof Error ? loadError.message : 'Player data could not be loaded.')
      }
      return false
    } finally {
      if (generation === requestGeneration.current) setLoading(false)
    }
  }, [user])

  useEffect(() => {
    setLoading(true)
    void refresh()
    return () => {
      requestGeneration.current += 1
    }
  }, [refresh])

  return { profile, ownedCards, transactions, loading, error, refresh }
}
