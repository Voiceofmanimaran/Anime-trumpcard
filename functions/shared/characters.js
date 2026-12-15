export const characterCatalog = [
  { id: 'mineta', assetPrefix: 'Anime_character_trading_card_b9bb74e7', name: 'Minoru Mineta', series: 'My Hero Academia', rarity: 'C' },
  { id: 'itachi-uchiha', assetPrefix: 'Anime_character_trading_card_design_f62b1b39', name: 'Itachi Uchiha', series: 'Naruto', rarity: 'A' },
  { id: 'sakura-haruno', assetPrefix: 'Anime_trading_card_design_360e81fc', name: 'Sakura Haruno', series: 'Naruto', rarity: 'C' },
  { id: 'jin-kageyama', assetPrefix: 'Anime_trading_card_design_c0566c31', name: 'Jin Kageyama', series: 'Shadow Bound', rarity: 'C' },
  { id: 'might-guy', assetPrefix: 'Anime_trading_card_design_e3a82200', name: 'Might Guy', series: 'Naruto', rarity: 'B' },
  { id: 'zenitsu-agatsuma', assetPrefix: 'Anime_trading_card_portrait_6399959a', name: 'Zenitsu Agatsuma', series: 'Demon Slayer', rarity: 'B' },
  { id: 'armin-arlert', assetPrefix: 'Armin_Arlert_anime_trading_card_bec4fa70', name: 'Armin Arlert', series: 'Attack on Titan', rarity: 'C' },
  { id: 'izuku-midoriya', assetPrefix: 'Character_anime_trading_card_design_f58b2ba5', name: 'Izuku Midoriya', series: 'My Hero Academia', rarity: 'A' },
  { id: 'nobara-kugisaki', assetPrefix: 'Character_holding_hammer_and_nails_491f092a', name: 'Nobara Kugisaki', series: 'Jujutsu Kaisen', rarity: 'C' },
  { id: 'saitama', assetPrefix: 'Character_standing_with_cosmic', name: 'Saitama', series: 'One Punch Man', rarity: 'S' },
  { id: 'trafalgar-law', assetPrefix: 'Character_wielding_weapon_anime', name: 'Trafalgar D. Water Law', series: 'One Piece', rarity: 'C' },
  { id: 'connie-springer', assetPrefix: 'Connie_Springer_anime_card_portrait_6dd56f8b', name: 'Connie Springer', series: 'Attack on Titan', rarity: 'C' },
  { id: 'genos', assetPrefix: 'Cyborg_character_trading_card', name: 'Genos', series: 'One Punch Man', rarity: 'C' },
  { id: 'kiba-inuzuka', assetPrefix: 'Kiba_and_Akamaru_anime_card_5148bce3', name: 'Kiba Inuzuka', series: 'Naruto', rarity: 'C' },
  { id: 'krillin', assetPrefix: 'Krillin_anime_card_stats_d86b45aa', name: 'Krillin', series: 'Dragon Ball', rarity: 'C' },
  { id: 'magna-swing', assetPrefix: 'Magna_Swing_anime_card_portrait_408e5d9a', name: 'Magna Swing', series: 'Black Clover', rarity: 'B' },
  { id: 'megumi-fushiguro', assetPrefix: 'Megumi_summoning_shadow_creatures_75eeae5c', name: 'Megumi Fushiguro', series: 'Jujutsu Kaisen', rarity: 'C' },
  { id: 'mumen-rider', assetPrefix: 'Mumen_Rider_anime_trading_card_1fece552', name: 'Mumen Rider', series: 'One Punch Man', rarity: 'C' },
  { id: 'shikamaru-nara', assetPrefix: 'Shikamaru_using_shadow_technique_7c6fb1a4', name: 'Shikamaru Nara', series: 'Naruto', rarity: 'C' },
  { id: 'usopp', assetPrefix: 'Usopp_holding_his_slingshot_dd9c2486', name: 'Usopp', series: 'One Piece', rarity: 'C' },
  { id: 'roronoa-zoro', assetPrefix: 'Zoro_fighting_with_three_swords_073c05a5', name: 'Roronoa Zoro', series: 'One Piece', rarity: 'B' },
]

export const rarityNames = {
  C: 'Common',
  B: 'Rare',
  A: 'Unique',
  S: 'Mythical',
}

export const shopPrices = {
  C: 2000,
  B: 20000,
  A: 50000,
  S: 100000,
}

const characterStats = {
  Usopp: { power: 180, hp: 850, speed: 18000, iq: 260, ability: 35, ego: 450, bravery: 650, durability: 180 },
  'Sakura Haruno': { power: 280, hp: 1600, speed: 35000, iq: 240, ability: 38, ego: 300, bravery: 750, durability: 300 },
  Krillin: { power: 320, hp: 1400, speed: 45000, iq: 220, ability: 42, ego: 250, bravery: 800, durability: 280 },
  'Minoru Mineta': { power: 90, hp: 550, speed: 12000, iq: 180, ability: 25, ego: 350, bravery: 250, durability: 100 },
  'Kiba Inuzuka': { power: 240, hp: 1200, speed: 38000, iq: 160, ability: 32, ego: 350, bravery: 650, durability: 230 },
  'Armin Arlert': { power: 150, hp: 750, speed: 14000, iq: 380, ability: 30, ego: 180, bravery: 550, durability: 140 },
  'Connie Springer': { power: 140, hp: 800, speed: 16000, iq: 130, ability: 22, ego: 200, bravery: 600, durability: 150 },
  'Jin Kageyama': { power: 220, hp: 1100, speed: 45000, iq: 200, ability: 35, ego: 300, bravery: 600, durability: 220 },
  'Mumen Rider': { power: 120, hp: 1100, speed: 15000, iq: 160, ability: 20, ego: 200, bravery: 1000, durability: 220 },
  'Nobara Kugisaki': { power: 260, hp: 1100, speed: 30000, iq: 230, ability: 40, ego: 400, bravery: 750, durability: 220 },
  'Shikamaru Nara': { power: 180, hp: 900, speed: 17000, iq: 480, ability: 38, ego: 150, bravery: 600, durability: 170 },
  'Trafalgar D. Water Law': { power: 340, hp: 1700, speed: 55000, iq: 420, ability: 48, ego: 300, bravery: 750, durability: 330 },
  Genos: { power: 350, hp: 1900, speed: 65000, iq: 250, ability: 45, ego: 450, bravery: 800, durability: 400 },
  'Megumi Fushiguro': { power: 300, hp: 1500, speed: 42000, iq: 300, ability: 45, ego: 250, bravery: 700, durability: 280 },
  'Magna Swing': { power: 450, hp: 2000, speed: 65000, iq: 260, ability: 58, ego: 650, bravery: 850, durability: 400 },
  'Might Guy': { power: 580, hp: 2500, speed: 180000, iq: 280, ability: 70, ego: 450, bravery: 1000, durability: 650 },
  'Roronoa Zoro': { power: 550, hp: 2800, speed: 110000, iq: 220, ability: 65, ego: 750, bravery: 950, durability: 750 },
  'Zenitsu Agatsuma': { power: 420, hp: 1800, speed: 200000, iq: 180, ability: 62, ego: 250, bravery: 700, durability: 350 },
  'Itachi Uchiha': { power: 780, hp: 3400, speed: 190000, iq: 480, ability: 88, ego: 500, bravery: 900, durability: 650 },
  'Izuku Midoriya': { power: 750, hp: 3800, speed: 210000, iq: 420, ability: 85, ego: 350, bravery: 1000, durability: 800 },
  Saitama: { power: 1000, hp: 5000, speed: 300000, iq: 250, ability: 100, ego: 1000, bravery: 1000, durability: 1000 },
}

function getBattleStats(stats) {
  return {
    attack: stats.power,
    defense: stats.durability,
    speed: stats.speed,
    power: stats.power + stats.ability * 5,
    intelligence: stats.iq,
    durability: stats.hp,
    combat: Math.round((stats.power + stats.bravery + stats.durability) / 3),
    specialAbility: stats.ability,
  }
}

export const characters = characterCatalog.map((character) => ({
  ...character,
  rarityName: rarityNames[character.rarity],
  price: shopPrices[character.rarity],
  stats: characterStats[character.name],
  battleStats: getBattleStats(characterStats[character.name]),
}))

export function getCharacterById(id) {
  return characters.find((character) => character.id === id) ?? null
}
