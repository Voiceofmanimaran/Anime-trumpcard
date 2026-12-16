import { characters, shopPrices } from '../../functions/shared/characters.js'

const assetModules = import.meta.glob('../../cards/**/*.png', {
  eager: true,
  import: 'default',
  query: '?url',
})

export const rarityPrices = shopPrices

export const cards = Object.entries(assetModules)
  .map(([path, image]) => {
    const fileName = path.split(/[\\/]/).pop()
    const character = characters.find(({ assetPrefix }) => fileName.startsWith(assetPrefix))

    if (!character) {
      throw new Error(`Missing card metadata for ${fileName}`)
    }

    return { ...character, image }
  })
  .sort((a, b) => a.name.localeCompare(b.name))

if (cards.length !== characters.length) {
  throw new Error(`Expected ${characters.length} card images, found ${cards.length}`)
}
