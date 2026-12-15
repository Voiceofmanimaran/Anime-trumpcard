CREATE TABLE IF NOT EXISTS users (
  uid TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  username_lower TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  photo_url TEXT,
  coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
  total_coins_earned INTEGER NOT NULL DEFAULT 0 CHECK (total_coins_earned >= 0),
  total_coins_spent INTEGER NOT NULL DEFAULT 0 CHECK (total_coins_spent >= 0),
  total_matches INTEGER NOT NULL DEFAULT 0 CHECK (total_matches >= 0),
  total_wins INTEGER NOT NULL DEFAULT 0 CHECK (total_wins >= 0),
  daily_streak INTEGER NOT NULL DEFAULT 0 CHECK (daily_streak BETWEEN 0 AND 30),
  last_login_date TEXT,
  free_spins_remaining INTEGER NOT NULL DEFAULT 3 CHECK (free_spins_remaining >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  legacy_imported_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  series TEXT NOT NULL,
  rarity TEXT NOT NULL CHECK (rarity IN ('C', 'B', 'A', 'S')),
  rarity_name TEXT NOT NULL,
  asset_prefix TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  battle_stats_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS owned_cards (
  uid TEXT NOT NULL REFERENCES users(uid),
  character_id TEXT NOT NULL REFERENCES characters(id),
  source TEXT NOT NULL,
  source_id TEXT,
  obtained_at TEXT NOT NULL,
  PRIMARY KEY (uid, character_id),
  UNIQUE (uid, source, source_id)
);

CREATE TABLE IF NOT EXISTS coin_transactions (
  id TEXT PRIMARY KEY,
  uid TEXT NOT NULL REFERENCES users(uid),
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  description TEXT NOT NULL,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  card_id TEXT REFERENCES characters(id),
  match_id TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (uid, id)
);

CREATE TABLE IF NOT EXISTS daily_rewards (
  uid TEXT NOT NULL REFERENCES users(uid),
  reward_date TEXT NOT NULL,
  day INTEGER NOT NULL CHECK (day BETWEEN 1 AND 30),
  coins INTEGER NOT NULL CHECK (coins >= 0),
  card_id TEXT REFERENCES characters(id),
  card_name TEXT,
  duplicate_coins INTEGER NOT NULL DEFAULT 0 CHECK (duplicate_coins >= 0),
  claimed_at TEXT NOT NULL,
  PRIMARY KEY (uid, reward_date)
);

CREATE TABLE IF NOT EXISTS spin_history (
  uid TEXT NOT NULL REFERENCES users(uid),
  request_id TEXT NOT NULL,
  card_id TEXT NOT NULL REFERENCES characters(id),
  card_name TEXT NOT NULL,
  rarity TEXT NOT NULL CHECK (rarity IN ('C', 'B', 'A', 'S')),
  is_free INTEGER NOT NULL CHECK (is_free IN (0, 1)),
  is_duplicate INTEGER NOT NULL CHECK (is_duplicate IN (0, 1)),
  duplicate_coins INTEGER NOT NULL DEFAULT 0 CHECK (duplicate_coins >= 0),
  amount_spent INTEGER NOT NULL DEFAULT 0 CHECK (amount_spent >= 0),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  created_at TEXT NOT NULL,
  PRIMARY KEY (uid, request_id)
);

CREATE TABLE IF NOT EXISTS matches (
  match_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL REFERENCES users(uid),
  request_id TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'hard', 'extreme')),
  status TEXT NOT NULL CHECK (status IN ('active', 'completed')),
  entry_fee INTEGER NOT NULL CHECK (entry_fee >= 0),
  winner_reward INTEGER NOT NULL CHECK (winner_reward >= 0),
  toss_winner TEXT NOT NULL CHECK (toss_winner IN ('player', 'computer')),
  challenger TEXT NOT NULL CHECK (challenger IN ('player', 'computer')),
  round_number INTEGER NOT NULL DEFAULT 1,
  rounds_played INTEGER NOT NULL DEFAULT 0,
  player_deck_count INTEGER NOT NULL DEFAULT 3,
  computer_deck_count INTEGER NOT NULL DEFAULT 3,
  winner TEXT CHECK (winner IN ('player', 'computer', 'draw')),
  coins_earned INTEGER NOT NULL DEFAULT 0 CHECK (coins_earned >= 0),
  coins_refunded INTEGER NOT NULL DEFAULT 0 CHECK (coins_refunded >= 0),
  final_result_json TEXT,
  version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT,
  UNIQUE (uid, request_id)
);

CREATE TABLE IF NOT EXISTS battle_state (
  match_id TEXT PRIMARY KEY REFERENCES matches(match_id),
  player_deck_json TEXT NOT NULL,
  computer_deck_json TEXT NOT NULL,
  player_attribute_counts_json TEXT NOT NULL DEFAULT '{}',
  used_attributes_json TEXT NOT NULL DEFAULT '[]',
  consecutive_ties INTEGER NOT NULL DEFAULT 0,
  last_result_json TEXT,
  round_history_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS match_history (
  match_id TEXT NOT NULL REFERENCES matches(match_id),
  round_number INTEGER NOT NULL,
  request_id TEXT NOT NULL,
  attribute TEXT NOT NULL,
  player_card_id TEXT NOT NULL REFERENCES characters(id),
  computer_card_id TEXT NOT NULL REFERENCES characters(id),
  player_value INTEGER NOT NULL,
  computer_value INTEGER NOT NULL,
  winner TEXT CHECK (winner IN ('player', 'computer')),
  tied INTEGER NOT NULL CHECK (tied IN (0, 1)),
  tie_exchange_complete INTEGER NOT NULL DEFAULT 0 CHECK (tie_exchange_complete IN (0, 1)),
  created_at TEXT NOT NULL,
  PRIMARY KEY (match_id, round_number),
  UNIQUE (match_id, request_id)
);

CREATE TABLE IF NOT EXISTS match_actions (
  match_id TEXT NOT NULL REFERENCES matches(match_id),
  request_id TEXT NOT NULL,
  action_type TEXT NOT NULL CHECK (action_type IN ('player-challenge', 'computer-challenge')),
  attribute TEXT,
  version_before INTEGER NOT NULL,
  response_json TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (match_id, request_id)
);

CREATE INDEX IF NOT EXISTS owned_cards_by_user ON owned_cards(uid);
CREATE INDEX IF NOT EXISTS coin_transactions_by_user_date ON coin_transactions(uid, created_at DESC);
CREATE INDEX IF NOT EXISTS daily_rewards_by_user_date ON daily_rewards(uid, reward_date DESC);
CREATE INDEX IF NOT EXISTS matches_by_user_status ON matches(uid, status, created_at DESC);
CREATE INDEX IF NOT EXISTS match_history_by_match ON match_history(match_id, round_number);

INSERT INTO characters (id, name, series, rarity, rarity_name, asset_prefix, price, battle_stats_json) VALUES
  ('mineta', 'Minoru Mineta', 'My Hero Academia', 'C', 'Common', 'Anime_character_trading_card_b9bb74e7', 2000, '{"attack":90,"defense":100,"speed":12000,"power":215,"intelligence":180,"durability":550,"combat":147,"specialAbility":25}'),
  ('itachi-uchiha', 'Itachi Uchiha', 'Naruto', 'A', 'Unique', 'Anime_character_trading_card_design_f62b1b39', 50000, '{"attack":780,"defense":650,"speed":190000,"power":1220,"intelligence":480,"durability":3400,"combat":777,"specialAbility":88}'),
  ('sakura-haruno', 'Sakura Haruno', 'Naruto', 'C', 'Common', 'Anime_trading_card_design_360e81fc', 2000, '{"attack":280,"defense":300,"speed":35000,"power":470,"intelligence":240,"durability":1600,"combat":443,"specialAbility":38}'),
  ('jin-kageyama', 'Jin Kageyama', 'Shadow Bound', 'C', 'Common', 'Anime_trading_card_design_c0566c31', 2000, '{"attack":220,"defense":220,"speed":45000,"power":395,"intelligence":200,"durability":1100,"combat":347,"specialAbility":35}'),
  ('might-guy', 'Might Guy', 'Naruto', 'B', 'Rare', 'Anime_trading_card_design_e3a82200', 20000, '{"attack":580,"defense":650,"speed":180000,"power":930,"intelligence":280,"durability":2500,"combat":743,"specialAbility":70}'),
  ('zenitsu-agatsuma', 'Zenitsu Agatsuma', 'Demon Slayer', 'B', 'Rare', 'Anime_character_trading_card_portrait_6399959a', 20000, '{"attack":420,"defense":350,"speed":200000,"power":730,"intelligence":180,"durability":1800,"combat":490,"specialAbility":62}'),
  ('armin-arlert', 'Armin Arlert', 'Attack on Titan', 'C', 'Common', 'Armin_Arlert_anime_trading_card_bec4fa70', 2000, '{"attack":150,"defense":140,"speed":14000,"power":300,"intelligence":380,"durability":750,"combat":280,"specialAbility":30}'),
  ('izuku-midoriya', 'Izuku Midoriya', 'My Hero Academia', 'A', 'Unique', 'Character_anime_trading_card_design_f58b2ba5', 50000, '{"attack":750,"defense":800,"speed":210000,"power":1175,"intelligence":420,"durability":3800,"combat":850,"specialAbility":85}'),
  ('nobara-kugisaki', 'Nobara Kugisaki', 'Jujutsu Kaisen', 'C', 'Common', 'Character_holding_hammer_and_nails_491f092a', 2000, '{"attack":260,"defense":220,"speed":30000,"power":460,"intelligence":230,"durability":1100,"combat":410,"specialAbility":40}'),
  ('saitama', 'Saitama', 'One Punch Man', 'S', 'Mythical', 'Character_standing_with_cosmic', 100000, '{"attack":1000,"defense":1000,"speed":300000,"power":1500,"intelligence":250,"durability":5000,"combat":1000,"specialAbility":100}'),
  ('trafalgar-law', 'Trafalgar D. Water Law', 'One Piece', 'C', 'Common', 'Character_wielding_weapon_anime', 2000, '{"attack":340,"defense":330,"speed":55000,"power":580,"intelligence":420,"durability":1700,"combat":473,"specialAbility":48}'),
  ('connie-springer', 'Connie Springer', 'Attack on Titan', 'C', 'Common', 'Connie_Springer_anime_card_portrait_6dd56f8b', 2000, '{"attack":140,"defense":150,"speed":16000,"power":250,"intelligence":130,"durability":800,"combat":297,"specialAbility":22}'),
  ('genos', 'Genos', 'One Punch Man', 'C', 'Common', 'Cyborg_character_trading_card', 2000, '{"attack":350,"defense":400,"speed":65000,"power":575,"intelligence":250,"durability":1900,"combat":517,"specialAbility":45}'),
  ('kiba-inuzuka', 'Kiba Inuzuka', 'Naruto', 'C', 'Common', 'Kiba_and_Akamaru_anime_card_5148bce3', 2000, '{"attack":240,"defense":230,"speed":38000,"power":400,"intelligence":160,"durability":1200,"combat":373,"specialAbility":32}'),
  ('krillin', 'Krillin', 'Dragon Ball', 'C', 'Common', 'Krillin_anime_card_stats_d86b45aa', 2000, '{"attack":320,"defense":280,"speed":45000,"power":530,"intelligence":220,"durability":1400,"combat":467,"specialAbility":42}'),
  ('magna-swing', 'Magna Swing', 'Black Clover', 'B', 'Rare', 'Magna_Swing_anime_card_portrait_408e5d9a', 20000, '{"attack":450,"defense":400,"speed":65000,"power":740,"intelligence":260,"durability":2000,"combat":567,"specialAbility":58}'),
  ('megumi-fushiguro', 'Megumi Fushiguro', 'Jujutsu Kaisen', 'C', 'Common', 'Megumi_summoning_shadow_creatures_75eeae5c', 2000, '{"attack":300,"defense":280,"speed":42000,"power":525,"intelligence":300,"durability":1500,"combat":427,"specialAbility":45}'),
  ('mumen-rider', 'Mumen Rider', 'One Punch Man', 'C', 'Common', 'Mumen_Rider_anime_trading_card_1fece552', 2000, '{"attack":120,"defense":220,"speed":15000,"power":220,"intelligence":160,"durability":1100,"combat":447,"specialAbility":20}'),
  ('shikamaru-nara', 'Shikamaru Nara', 'Naruto', 'C', 'Common', 'Shikamaru_using_shadow_technique_7c6fb1a4', 2000, '{"attack":180,"defense":170,"speed":17000,"power":370,"intelligence":480,"durability":900,"combat":317,"specialAbility":38}'),
  ('usopp', 'Usopp', 'One Piece', 'C', 'Common', 'Usopp_holding_his_slingshot_dd9c2486', 2000, '{"attack":180,"defense":180,"speed":18000,"power":355,"intelligence":260,"durability":850,"combat":337,"specialAbility":35}'),
  ('roronoa-zoro', 'Roronoa Zoro', 'One Piece', 'B', 'Rare', 'Zoro_fighting_with_three_swords_073c05a5', 20000, '{"attack":550,"defense":750,"speed":110000,"power":875,"intelligence":220,"durability":2800,"combat":750,"specialAbility":65}');
