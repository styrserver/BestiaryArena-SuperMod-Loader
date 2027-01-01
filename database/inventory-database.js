
// `text` follows the game's own wording (tools/check-inventory-items.mjs compares it); `note` is a line of our own.
const inventoryTooltips = {
  // =======================
  // Consumables
  // =======================
  nicknameChange: {
    displayName: "Change Nickname",
    text: `"Your new name shall be reviewed by King Tibianus himself. He's not a fan of offensive words, trust me."`,
    icon: '/assets/icons/player-nickname.png',
    obtain: 'Store (10,000 gold)'
  },
  diceManipulator1: {
    displayName: "Dice Manipulator (Common)",
    text: `Re-roll all gene stats.\n\n"Despite common belief, rolling a dice isn't about luck—it's about skill."`,
    icon: 'sprite://35909',
    rarity: '1',
    obtain: 'Loot'
  },
  diceManipulator2: {
    displayName: "Dice Manipulator (Uncommon)",
    text: `Re-roll 4 gene stats.\n\n"Despite common belief, rolling a dice isn't about luck—it's about skill."`,
    icon: 'sprite://35909',
    rarity: '2',
    obtain: 'Loot, Surprise Cube, Daily Seashell'
  },
  diceManipulator3: {
    displayName: "Dice Manipulator (Rare)",
    text: `Re-roll 3 gene stats.\n\n"Despite common belief, rolling a dice isn't about luck—it's about skill."`,
    icon: 'sprite://35909',
    rarity: '3',
    obtain: 'Loot, Surprise Cube, Daily Seashell, Paw and Fur Society (5 for 1 hunting mark), Yasir in Liberty Bay, Quests'
  },
  diceManipulator4: {
    displayName: "Dice Manipulator (Mythic)",
    text: `Re-roll 2 gene stats.\n\n"Despite common belief, rolling a dice isn't about luck—it's about skill."`,
    icon: 'sprite://35909',
    rarity: '4',
    obtain: 'Loot, Surprise Cube, Daily Seashell, Yasir in Carlin'
  },
  diceManipulator5: {
    displayName: "Dice Manipulator (Legendary)",
    text: `Re-roll 1 gene stat.\n\n"Despite common belief, rolling a dice isn't about luck—it's about skill."`,
    icon: 'sprite://35909',
    rarity: '5',
    obtain: 'Loot, Surprise Cube, Daily Seashell, Store (10,000 gold), Level-up Reward'
  },
  equipChest: {
    displayName: "Exaltation Chest (Honed)",
    text: 'Contains high-tier equipment rewards.',
    icon: '/assets/icons/exaltation-chest.png',
    rarity: '5',
    obtain: 'Store (20 Beast Coins), Yasir in Ankrahmun (150 dust), Paw and Fur Society (3 hunting marks), Daily Seashell (2nd day), Level-up Reward, Event shops, Starter Bundle'
  },
  pack: {
    displayName: "Booster Pack (Standard)",
    text: 'Contains collection cards.',
    icon: '/assets/icons/pack.png',
    rarity: '4',
    obtain: 'Yasir (100 greater shards), Paw and Fur Society (3 hunting marks), Daily Seashell (6th and 20th day, free players), Quests'
  },
  premiumPack: {
    displayName: "Booster Pack (Premium)",
    text: 'Contains more rare cards for outfits, mounts, creatures and backpacks. Guaranteed 1 foil card.',
    icon: '/assets/icons/pack-premium.png',
    rarity: '5',
    obtain: 'Store (120 Beast Coins), Daily Seashell (6th and 20th day, Premium players), Level-up Reward, Event passes (VIP)'
  },
  insightStone1: {
    displayName: "Stone of Insight (Glimpse)",
    text: "Instantly grants 10,000xp to a creature.",
    icon: 'sprite://21383',
    rarity: '1',
    obtain: "Obtainable from 4th mission of Rookgaard Quest"
  },
  insightStone2: {
    displayName: "Stone of Insight (Awakening)",
    text: 'Instantly grants 20,000xp to a creature.\n\n"Aha!"',
    icon: 'sprite://21383',
    rarity: '2',
    obtain: 'Surprise Cube'
  },
  insightStone3: {
    displayName: "Stone of Insight (Arcane)",
    text: 'Instantly grants 50,000xp to a creature.\n\n"Aha!"',
    icon: 'sprite://21383',
    rarity: '3',
    obtain: 'Surprise Cube, Daily Seashell'
  },
  insightStone4: {
    displayName: "Stone of Insight (Enlightenment)",
    text: 'Instantly grants 100,000xp to a creature.\n\n"Aha!"',
    icon: 'sprite://21383',
    rarity: '4',
    obtain: 'Surprise Cube, Daily Seashell, Quests'
  },
  insightStone5: {
    displayName: "Stone of Insight (Epiphany)",
    text: 'Instantly grants 500,000xp to a creature.\n\n"Aha!"',
    icon: 'sprite://21383',
    rarity: '5',
    obtain: 'Surprise Cube, Daily Seashell, Level-up Reward, Quests'
  },
  nicknameMonster: {
    displayName: "Nickname Creature",
    text: `Your creature's nickname will also be visible for other players.\n\n"This paperwork will be processed by a dead bureaucrat at the Pits of Despair. They are not in a hurry, since they have all the time in the world."`,
    icon: '/assets/icons/nickname-change.png',
    obtain: 'Store (4,000 gold)'
  },
  stamina1: {
    displayName: "Stamina Potion (Mini)",
    text: 'Restores 12 stamina points.\n\n"Force flows from fluid,\nfueling for further fights"',
    icon: '/assets/icons/stamina1.png',
    rarity: '1',
    obtain: 'Loot, Paw and Fur Society tasks'
  },
  stamina2: {
    displayName: "Stamina Potion (Strong)",
    text: 'Restores 24 stamina points.',
    icon: '/assets/icons/stamina2.png',
    rarity: '2',
    obtain: 'Loot, Surprise Cube, Daily Seashell, Paw and Fur Society tasks, Quests'
  },
  stamina3: {
    displayName: "Stamina Potion (Great)",
    text: 'Restores 48 stamina points.',
    icon: '/assets/icons/stamina3.png',
    rarity: '3',
    obtain: 'Loot, Surprise Cube, Daily Seashell, Paw and Fur Society tasks, Quests'
  },
  stamina4: {
    displayName: "Stamina Potion (Ultimate)",
    text: 'Restores 96 stamina points.',
    icon: '/assets/icons/stamina4.png',
    rarity: '4',
    obtain: 'Loot, Surprise Cube, Daily Seashell, Paw and Fur Society tasks'
  },
  stamina5: {
    displayName: "Stamina Potion (Supreme)",
    text: 'Restores your stamina to full.\n\n"Force flows from fluid,\nfueling for further fights"',
    icon: '/assets/icons/stamina5.png',
    rarity: '5',
    obtain: 'Surprise Cube, Daily Seashell, Store (15 Beast Coins), Level-up Reward, Paw and Fur Society tasks'
  },
  summonScroll1: {
    displayName: "Summon Scroll (Crude)",
    text: 'Summon a creature with at least 40% genes.\n\nYou see a spell scroll. It reads: "utevo res".',
    icon: '/assets/icons/summonscroll1.png',
    rarity: '1',
    obtain: 'Loot'
  },
  summonScroll2: {
    displayName: "Summon Scroll (Ordinary)",
    text: 'Summon a creature with at least 50% genes.\n\nYou see a spell scroll. It reads: "utevo res".',
    icon: '/assets/icons/summonscroll2.png',
    rarity: '2',
    obtain: 'Loot, Surprise Cube'
  },
  summonScroll3: {
    displayName: "Summon Scroll (Refined)",
    text: 'Summon a creature with at least 60% genes.\n\nYou see a spell scroll. It reads: "utevo res".',
    icon: '/assets/icons/summonscroll3.png',
    rarity: '3',
    obtain: 'Loot, Surprise Cube, Daily Seashell, Quests'
  },
  summonScroll4: {
    displayName: "Summon Scroll (Special)",
    text: 'Summon a creature with at least 70% genes.\n\nYou see a spell scroll. It reads: "utevo res".',
    icon: '/assets/icons/summonscroll4.png',
    rarity: '4',
    obtain: 'Loot, Surprise Cube, Daily Seashell, Paw and Fur Society (1 hunting mark)'
  },
  summonScroll5: {
    displayName: "Summon Scroll (Exceptional)",
    text: 'Summon a creature with at least 80% genes.\n\nYou see a spell scroll. It reads: "utevo res".',
    icon: '/assets/icons/summonscroll5.png',
    rarity: '5',
    obtain: 'Loot, Surprise Cube, Daily Seashell, Store (20 Beast Coins), Level-up Reward, Quests'
  },
  summonScroll6: {
    displayName: "Summon Scroll (Chromatic)",
    text: 'Summon a <img src="https://bestiaryarena.com/assets/icons/shiny-star.png" alt="✨" style="display: inline-block; width: 9px; height: 10px; vertical-align: middle; margin: 0 2px;">Shiny creature with at least 80% genes.',
    icon: '/assets/icons/summonscroll6.png',
    rarity: '5',
    obtain: 'Event shops, Event passes (VIP), Starter Bundle, Gazer Bundle, Daily Seashell (28th day), Kaleidoscopic Rune'
  },
  summonScroll7: {
    displayName: "Summon Scroll (Festive)",
    text: 'Summons a Shiny Christmas themed creature.\n\nYou see a spell scroll. It reads: "Merry Christmas".',
    icon: '/assets/icons/summonscroll7.png',
    rarity: '5',
    obtain: 'Christmas Event'
  },
  surpriseCube1: {
    displayName: "Surprise Cube (Deformed)",
    text: 'Rolls white consumables.',
    icon: 'sprite://23488',
    rarity: '1',
    obtain: 'Unobtainable'
  },
  surpriseCube2: {
    displayName: "Surprise Cube (Irregular)",
    text: 'Rolls green consumables.',
    icon: 'sprite://23488',
    rarity: '2',
    obtain: 'First map win (difficulty dependent), Quests'
  },
  surpriseCube3: {
    displayName: "Surprise Cube (Uniform)",
    text: 'Rolls blue consumables.',
    icon: 'sprite://23488',
    rarity: '3',
    obtain: 'First map win (difficulty dependent), Quests'
  },
  surpriseCube4: {
    displayName: "Surprise Cube (Precise)",
    text: 'Rolls purple consumables.',
    icon: 'sprite://23488',
    rarity: '4',
    obtain: 'First map win (difficulty dependent)'
  },
  surpriseCube5: {
    displayName: "Surprise Cube (Perfect)",
    text: 'Rolls yellow consumables.',
    icon: 'sprite://23488',
    rarity: '5',
    obtain: 'Daily Seashell, Level-up Reward, First map win (difficulty dependent)'
  },

  // =======================
  // Runes
  // =======================
  runeAvarice: {
    displayName: "Avarice Rune",
    text: 'This rune can be transmuted into 2,000gp.',
    icon: '/assets/icons/rune-avarice.png',
    rarity: '2',
    obtain: 'Rookgaard, Ankrahmun, Edron, Daily Seashell, Quests'
  },
  runeHp: {
    displayName: "Augment Rune (HP)",
    text: 'Raise a creature hitpoints genes by +1.',
    icon: '/assets/icons/rune-hp.png',
    rarity: '3',
    obtain: 'Ab\'Dendriel, Event main raids'
  },
  runeAd: {
    displayName: "Augment Rune (AD)",
    text: 'Raise a creature attack damage genes by +1.',
    icon: '/assets/icons/rune-ad.png',
    rarity: '3',
    obtain: 'Venore, Event main raids, Daily Seashell'
  },
  runeAp: {
    displayName: "Augment Rune (AP)",
    text: 'Raise a creature ability power genes by +1.',
    icon: '/assets/icons/rune-ap.png',
    rarity: '3',
    obtain: 'Carlin, Event main raids, Daily Seashell'
  },
  runeAr: {
    displayName: "Augment Rune (AR)",
    text: 'Raise a creature armor genes by +1.',
    icon: '/assets/icons/rune-ar.png',
    rarity: '3',
    obtain: 'Kazordoon, Event main raids'
  },
  runeMr: {
    displayName: "Augment Rune (MR)",
    text: 'Raise a creature magic resist genes by +1.',
    icon: '/assets/icons/rune-mr.png',
    rarity: '3',
    obtain: 'Folda, Event main raids'
  },
  runeBlank: {
    displayName: "Blank Rune",
    text: 'With this raw material you can create any random rune.',
    icon: '/assets/icons/rune-blank.png',
    rarity: '4',
    obtain: 'Paw and Fur Society (2 hunting marks), Dragon Plant, Daily Seashell (26th day), Event shops, Quests'
  },
  runeRecycle: {
    displayName: "Recycle Rune",
    text: 'Recycle 3 runes into a different random rune.',
    icon: '/assets/icons/rune-recycle.png',
    rarity: '4',
    obtain: 'Blank Rune, Yasir (gold), Quests'
  },
  runeKaleidoscopic: {
    displayName: "Kaleidoscopic Rune",
    text: 'Fuse 2 shiny creatures into a Summon Scroll (Chromatic).',
    icon: '/assets/icons/rune-monster-recycle.png',
    rarity: '5',
    obtain: 'Blank Rune, Halloween shop'
  },
  runeRecycleMonster: {
    displayName: "Kaleidoscopic Rune",
    text: 'Fuse 2 shiny creatures into a Summon Scroll (Chromatic).',
    icon: '/assets/icons/rune-monster-recycle.png',
    rarity: '5',
    obtain: 'Blank Rune, Halloween shop'
  },
  runeConversionHp: {
    displayName: "Conversion Rune (HP)",
    text: 'For a handful of dust you can convert any equipment stat to hitpoints.',
    icon: '/assets/icons/rune-conversion-hp.png',
    rarity: '5',
    obtain: 'Obtained from Blank Rune'
  },
  runeConversionAd: {
    displayName: "Conversion Rune (AD)",
    text: 'For a handful of dust you can convert any equipment stat to attack damage.',
    icon: '/assets/icons/rune-conversion-ad.png',
    rarity: '5',
    obtain: 'Obtained from Blank Rune'
  },
  runeConversionAp: {
    displayName: "Conversion Rune (AP)",
    text: 'For a handful of dust you can convert any equipment stat to ability power.',
    icon: '/assets/icons/rune-conversion-ap.png',
    rarity: '5',
    obtain: 'Obtained from Blank Rune'
  },
  runeTransfusion: {
    displayName: 'Transfusion Rune',
    text: 'Transfuse the shiny trait from a creature to another.',
    icon: '/assets/icons/rune-shiny-transfer.png',
    rarity: '5',
    obtain: 'Blank Rune, Recycle Rune, Halloween shop'
  },
  runeDowngradeEquip: {
    displayName: 'Downgrade Rune',
    text: 'Downgrades the tier of an equipment.',
    icon: '/assets/icons/rune-downgrade-equip.png',
    rarity: '5',
    obtain: 'Obtained from Blank Rune, Recycle Rune'
  },

  // =======================
  // Currency
  // =======================
  beastCoins: {
    displayName: "Beast Coins",
    text: `Premium currency used for special purchases and exclusive items.\n\n"These rare coins are highly valued by merchants and collectors alike."`,
    icon: '/assets/icons/beastcoin.png',
    rarity: '4',
    obtain: 'Store, Events, Achievements, Daily Rewards'
  },
  dust: {
    displayName: "Dust",
    text: `Used for crafting and upgrading equipment.\n\n"Essential material for enhancing your gear and creating powerful items."`,
    icon: '/assets/icons/dust.png',
    rarity: '2',
    obtain: 'Monster Squeezer, Quests, Loot'
  },
  gold: {
    displayName: "Gold",
    text: `Basic currency used for various in-game purchases and transactions.\n\n"The most common form of currency in the realm."`,
    icon: '/assets/icons/goldpile.png',
    rarity: '1',
    obtain: 'Loot, Quests, Events, Daily Activities'
  },
  shards: {
    displayName: "Shards",
    text: 'Exchange your shards for packs.',
    icon: '/assets/icons/shards.png',
    rarity: '3',
    obtain: 'Shard duplicate Codex cards'
  },
  huntingMarks: {
    displayName: "Hunting Marks",
    text: `You earn a Hunting Mark for every completed hunting task.\n\n"These can also be spent at the Jukebox, but Grizzly Adams doesn't like sharing the aux cord"`,
    icon: 'sprite://35572',
    rarity: '3',
    obtain: 'Tasks'
  },

  // =======================
  // Upgrades
  // =======================
  babyDragonPlant: {
    displayName: "Baby Dragon Plant",
    text: 'This useful pet plant can automatically swallow any freshly dropped monsters and digest them into gold!',
    icon: 'sprite://28689',
    obtain: 'Store (100,000 gold)'
  },
  daycare: {
    displayName: "Daycare",
    text: 'Leave your creatures training at the daycare.\n\nDuring this time, your creatures will slowly earn xp.',
    icon: '/assets/icons/daycare.png',
    obtain: 'Store (1,500 gold)'
  },
  daycareSlot2: {
    displayName: "Daycare Slot 2",
    text: 'Room for one more creature at the daycare.',
    icon: '/assets/icons/daycare-slot-expansion.png',
    obtain: 'Store (2,000 gold)'
  },
  daycareSlot3: {
    displayName: "Daycare Slot 3",
    text: 'Room for one more creature at the daycare.',
    icon: '/assets/icons/daycare-slot-expansion.png',
    obtain: 'Store (150 Beast Coins)'
  },
  daycareSlot4: {
    displayName: "Daycare Slot 4",
    text: 'Room for one more creature at the daycare.',
    icon: '/assets/icons/daycare-slot-expansion.png',
    obtain: 'Store (150 Beast Coins)'
  },
  dragonPlant: {
    displayName: "Dragon Plant (Lv. 1)",
    text: 'Collecting gives 1% extra gold and a 1% higher Blank Rune chance.',
    icon: 'sprite://37022',
    obtain: 'Store (100,000 gold)'
  },
  dragonPlant2: {
    displayName: "Dragon Plant (Lv. 2)",
    text: 'Collecting gives 2% extra gold and a 2% higher Blank Rune chance.',
    icon: 'sprite://37022',
    obtain: 'Store (100,000 gold)'
  },
  dragonPlant3: {
    displayName: "Dragon Plant (Lv. 3)",
    text: 'Collecting gives 3% extra gold and a 4% higher Blank Rune chance.',
    icon: 'sprite://37022',
    obtain: 'Store (100,000 gold)'
  },
  dragonPlant4: {
    displayName: "Dragon Plant (Lv. 4)",
    text: 'Collecting gives 4% extra gold and a 6% higher Blank Rune chance.',
    icon: 'sprite://37022',
    obtain: 'Store (100,000 gold)'
  },
  dragonPlant5: {
    displayName: "Dragon Plant (Lv. 5)",
    text: 'Collecting gives 5% extra gold and a 8% higher Blank Rune chance.',
    icon: 'sprite://37022',
    obtain: 'Store (100,000 gold)'
  },
  forge: {
    displayName: "The Sweaty Cyclop's Forge",
    text: 'Bring me two of the same thing.\n\nMe smelt, me smash, until make better thing.',
    icon: '/assets/misc/forge-mini.png',
    obtain: 'Store (50,000 gold)'
  },
  hygenie: {
    displayName: "Hy'genie",
    text: `Need to fuse all your items at once? Your wish is my command.`,
    icon: 'sprite://42363',
    obtain: 'Store (15,000 gold)'
  },
  monsterCauldron: {
    displayName: "Monstrous Cauldron",
    text: 'All sold creatures go to the cauldron. You may bring a creature back, if is not yet dissolved.',
    icon: 'sprite://43672',
    obtain: 'Store (15,000 gold)'
  },
  mountainFortress: {
    displayName: "The Mountain Fortress",
    text: 'Upgrade a creature tier to increase its maximum level.\n\n"Nobody knows exactly what happens to those creatures..."',
    icon: '/assets/icons/mountainfortress.png',
    obtain: 'Store (1,500 gold)'
  },
  creatureAwakening: {
    displayName: "Creature Awakening",
    text: 'Awaken a creature to increase its maximum level and reveal its hidden ability.\n\nCreatures must have max tier and max genes to be awakened.',
    icon: '/assets/icons/mountainfortressAwaken.png',
    obtain: 'Store (65,000 gold)'
  },
  drMephistopheles: {
    displayName: "Dr. Mephistopheles",
    text: 'Raise the genes of your awaken creatures by trading sealed creatures to Dr. Mephistopheles.\n\nDon\'t ask any questions — hand over sealed creatures and let him handle the rest.',
    icon: 'sprite://50241',
    obtain: 'Store (66,666 gold)'
  },
  monsterRaids: {
    displayName: "Monster Raids",
    text: 'Stay alert! At any moment, a new random monster raid may begin! Raids can drop exclusive equipments and monsters.',
    icon: 'https://bestiaryarena.com/assets/icons/raid-store.png',
    obtain: 'Store (20,000 gold)'
  },
  monsterSqueezer: {
    displayName: "Monster Squeezer",
    text: 'Ingredients should have at most Lv. 10 and have at least 80% genes.\n\nThis is required if you want to produce 99.1% pure dust.\n\nSqueezing is easy peasy. Unsqueezing is not feasibly',
    icon: '/assets/misc/monster-squeezer-portrait-mini.png',
    obtain: 'Store (30,000 gold)'
  },
  dailyBoostedMap: {
    displayName: "Daily Boosted Map",
    text: 'Unlocks the daily boosted map feature.',
    icon: '/assets/icons/boosted-map.png',
    obtain: 'Store (10,000 gold)'
  },
  premium: {
    displayName: "Premium",
    text: 'Lifetime pass. Unlocks Autoplay and trading, doubles daily rewards and Daycare exp, and raises your maximum stamina by 120.',
    icon: '/assets/icons/premium.png',
    obtain: 'Store (300 Beast Coins)'
  },
  yasirTradingContract: {
    displayName: "Yasir's Trading Contract",
    text: 'Unlocks trading features with Yasir.\n\n"Establish trade agreements and access exclusive trading opportunities."',
    icon: '/assets/icons/yasir-contract.png',
    obtain: 'Store (25,000 gold)'
  },
  dungeonAscension: {
    displayName: "Dungeon Ascension",
    text: 'Ascend your way through increasingly more difficult enemies. The higher you climb, the better the loot. How high can you go?',
    icon: '/assets/icons/floors.png',
    obtain: 'Store (60,000 gold)'
  },
  extraStaminaPoints: {
    displayName: "Maximum Stamina",
    text: 'Raises your maximum stamina by 1 per step, up to 120 steps.',
    note: 'The first step costs 100 gold, and each step costs 100 gold more than the last. All 120 cost 726,000 gold.',
    icon: '/assets/icons/stamina-cap-extension.png',
    obtain: 'Store (100 to 12,000 gold per step)'
  },
  bestiaryContainer: {
    displayName: "Bestiary Slots",
    text: 'Adds 10 slots to your bestiary and arsenal per step.\n\nIf your bestiary is full, you can no longer drop new creatures.',
    icon: '/assets/icons/bestiary-container-slot-expansion.png',
    obtain: 'Store (4,000 gold once, then 50 Beast Coins per step)'
  },
  autoplay: {
    displayName: "Autoplay",
    text: 'Set up a team and let them fight continuously!\n\nCollect and track rewards from within the autoplay session.',
    icon: '/assets/icons/autoplay.png',
    obtain: 'Included with Premium'
  },
  staminaRefiller: {
    displayName: "Stamina Refill",
    text: 'Load up this refill bottle with stamina potions to keep autoplaying for longer sessions!',
    note: 'The stored potions are used automatically. Requires Autoplay.',
    icon: 'sprite://40022',
    obtain: 'Store (150,000 gold)'
  },
  autosetup: {
    displayName: "Auto-setup Board",
    text: 'Sets up your last winning team on a map with 1 click.',
    icon: '/assets/icons/autosetup.png',
    obtain: 'Store (5,000 gold)'
  },
  goto: {
    displayName: "Gnomish Teleport",
    text: 'Use this teleport to quickly jump to any map.',
    icon: 'sprite://15320',
    obtain: 'Store (20,000 gold)'
  },
  npcTask: {
    displayName: "Paw and Fur Society",
    text: 'Unlocks hunting quests. Raise your rank and get rewards for every task completed.',
    icon: '/assets/icons/huntingmark.png',
    obtain: 'Store (3,000 gold)'
  },
  sandbox: {
    displayName: "Sandbox Mode",
    text: 'Play without spending stamina or following normal game rules.\n\nNo rewards for playing this game mode, though.',
    icon: '/assets/icons/pieces.png',
    obtain: 'Store (3,000 gold)'
  },
  coins250: {
    displayName: "250 Beast Coins",
    text: 'Buying Beast Coins will also grant you bonus loyalty points.',
    icon: '/assets/icons/beastcoin.png',
    obtain: 'Store (real money)'
  },
  coins500: {
    displayName: "500 Beast Coins",
    text: 'Buying Beast Coins will also grant you bonus loyalty points.',
    note: '10% discount.',
    icon: '/assets/icons/beastcoin.png',
    obtain: 'Store (real money)'
  },
  coins1500: {
    displayName: "1500 Beast Coins",
    text: 'Buying Beast Coins will also grant you bonus loyalty points.',
    note: '17% discount.',
    icon: '/assets/icons/beastcoin.png',
    obtain: 'Store (real money)'
  },
  coins4000: {
    displayName: "4000 Beast Coins",
    text: 'Buying Beast Coins will also grant you bonus loyalty points.',
    note: '20% discount.',
    icon: '/assets/icons/beastcoin.png',
    obtain: 'Store (real money)'
  },
  goldenOutfit: {
    displayName: "Golden Outfit",
    text: 'Plebs make way, for the King is coming through!',
    note: 'A Legendary outfit, only sold in the store.',
    icon: '/assets/icons/outfits.png',
    obtain: 'Store (500,000 gold)'
  },
  scorpionKing: {
    displayName: "Scorpion King",
    text: 'The desert bows before its sovereign.',
    note: 'A Legendary mount, only sold in the store.',
    icon: '/assets/icons/mount.png',
    obtain: 'Store (999,999 gold)'
  },
  // `rewards`: what a bundle holds. A row with `itemKey` takes its name and picture from that item
  starterBundle: {
    displayName: "Starter Bundle",
    text: 'Perfect for beginners!',
    rewards: [
      { itemKey: 'bestiaryContainer', name: 'Bestiary slots', amount: 100 },
      { itemKey: 'summonScroll5', amount: 4 },
      { itemKey: 'equipChest', amount: 4 },
      { itemKey: 'stamina5', amount: 4 },
      { itemKey: 'summonScroll6', amount: 1 },
      { name: 'Citizen outfit', icon: '/assets/icons/outfits.png', amount: 1 }
    ],
    icon: 'sprite://34109',
    obtain: 'Store (500 Beast Coins)'
  },
  gazerBundle: {
    displayName: "Gazer Bundle",
    text: 'Maximize your genes!',
    rewards: [
      { creature: 'Albino Gazer', amount: 1 },
      { creature: 'Random Gazer', icon: '/assets/icons/random-gazer.png', amount: 10 },
      { itemKey: 'bestiaryContainer', name: 'Bestiary slots', amount: 40 },
      { itemKey: 'stamina5', amount: 15 },
      { itemKey: 'summonScroll6', amount: 1 },
      { name: 'Aerial Disciple outfit', icon: '/assets/icons/outfits.png', amount: 1 }
    ],
    icon: '/assets/icons/gazerBundle.png',
    obtain: 'Store (250 Beast Coins, from level 100 or with Creature Awakening, Dr. Mephistopheles or the Starter Bundle)'
  },
  halloweenPass: {
    displayName: "Halloween Pass",
    text: 'Unlocks the Halloween missions, raids and shop, with event creatures and equipment. Also unlocks Monster Raids and Dungeon Ascension.',
    icon: 'sprite://37061',
    obtain: 'Store (free, during the Halloween event)'
  },
  halloweenPassVip: {
    displayName: "Halloween Pass (VIP)",
    text: 'VIP upgrade of the pass.',
    rewards: [
      { itemKey: 'stamina5', amount: 8 },
      { itemKey: 'bestiaryContainer', name: 'Bestiary slots', amount: 80 },
      { itemKey: 'equipChest', amount: 4 },
      { itemKey: 'premiumPack', amount: 3 },
      { itemKey: 'summonScroll6', amount: 1 },
      { name: 'Vampire Noble outfit (2026)', icon: '/assets/icons/outfits.png', amount: 1 }
    ],
    icon: 'sprite://37061',
    obtain: 'Store (500 Beast Coins, during the Halloween event)'
  },
  christmasPass: {
    displayName: "Christmas Pass",
    text: 'Unlocks the Christmas missions, raids and shop, with event creatures and equipment. Also unlocks Monster Raids and Dungeon Ascension.',
    icon: '/assets/icons/santa-hat.png',
    obtain: 'Store (free, during the Christmas event)'
  },
  christmasPassVip: {
    displayName: "Christmas Pass (VIP)",
    text: 'VIP upgrade of the pass.',
    rewards: [
      { itemKey: 'stamina5', amount: 8 },
      { itemKey: 'bestiaryContainer', name: 'Bestiary slots', amount: 40 },
      { itemKey: 'equipChest', amount: 4 },
      { itemKey: 'premiumPack', amount: 3 },
      { itemKey: 'summonScroll6', amount: 1 },
      { name: 'Snowman mount card (2026)', icon: '/assets/icons/mount.png', amount: 1 }
    ],
    icon: '/assets/icons/santa-hat.png',
    obtain: 'Store (500 Beast Coins, during the Christmas event)'
  },
  // `maps`: rooms the expansion unlocks and their level, as the game's store lists them
  rookgaardDlc: {
    displayName: "Rookgaard Expansion",
    text: 'Explore classic Rookgaard quests areas, facing high level enemies!',
    maps: { rkbear: 70, rkmino: 75, rkboat: 80, rkpsn: 80, rkshi: 200 },
    icon: '/assets/icons/spikesword.png',
    obtain: 'Store (30,000 gold)'
  },
  villainDlc: {
    displayName: "Villains Hideout",
    text: 'Get ready to infiltrate where baddies hide and fight the good fight!',
    maps: { fsant2: 50, klips: 100, vcor2: 170, vbk: 300 },
    icon: 'sprite://34326',
    obtain: 'Store (40,000 gold)'
  },
  carlinDlc: {
    displayName: "Maze of the Lost Souls",
    text: 'An ancient labyrinth built centuries ago to protect the city of Demona from bandits and warriors.',
    maps: { molse: 85, molsl: 90, molsd: 95, molst: 50 },
    icon: '/assets/icons/spikes.png',
    obtain: 'Store (50,000 gold)'
  },
  ankDlc: {
    displayName: "Pharaoh's Sarcophagus",
    text: 'And so the conspirators met again in secrecy to plot the pharaoh\'s fall.',
    maps: { ankinv: 200, ankmir: 200, ankrah: 200, anktha: 500 },
    icon: 'sprite://3230',
    obtain: 'Store (100,000 gold)'
  },
  ofDlc: {
    displayName: "Orc Fortress Expansion",
    text: 'Defeat The Orc King and gain access to additional areas from Ulderek\'s Rock.',
    maps: { ofsha: 85, ofsho: 90, ofsmi: 200 },
    icon: 'sprite://10800',
    obtain: 'Store (free, after S+ on Orcish Barracks and The Orc King Hall)'
  },
  kazDlc: {
    displayName: "Robson's Isle",
    text: 'Sail to this underground isle, where weird monsters will be waiting for you.',
    maps: { roboat: 90, robwal: 95 },
    icon: '/assets/portraits/56.png',
    obtain: 'Store (free, after S+ on Mad Technomancer\'s Lab)'
  }
};

// Inventory item categories for organizing items in the UI
const INVENTORY_CATEGORIES = {
  'Store': [], // the store's tabs, filled from INVENTORY_STORE_TABS below
  'Consumables': ['Dice Manipulators', 'Nicknames', 'Packs & Chests', 'Stamina Potions', 'Stones of Insight', 'Summon Scrolls', 'Surprise Cubes'],
  'Currency': ['Currency'],
  'Gazers': [],
  'Runes': ['Augment Runes', 'Conversion Runes', 'Utility Runes']
};

// The tabs of the game's store with their items, in the game's order (steps of one upgrade in the order they are bought).
// Items that are also in another category (e.g. summonScroll5) are listed in both.
const INVENTORY_STORE_TABS = {
  'Beast Coins': ['coins250', 'coins500', 'coins1500', 'coins4000'],
  'Upgrades': [
    'premium', 'bestiaryContainer', 'extraStaminaPoints', 'daycare', 'daycareSlot2', 'daycareSlot3', 'daycareSlot4', 'mountainFortress',
    'dailyBoostedMap', 'monsterRaids', 'yasirTradingContract', 'monsterSqueezer', 'forge', 'dungeonAscension', 'creatureAwakening', 'drMephistopheles'
  ],
  'Consumables': ['starterBundle', 'gazerBundle', 'summonScroll5', 'equipChest', 'premiumPack', 'stamina5', 'diceManipulator5'],
  'Maps': ['rookgaardDlc', 'carlinDlc', 'villainDlc', 'ofDlc', 'kazDlc', 'ankDlc'],
  'Other': [
    'halloweenPass', 'halloweenPassVip', 'christmasPass', 'christmasPassVip',
    'autoplay', 'babyDragonPlant', 'dragonPlant', 'dragonPlant2', 'dragonPlant3', 'dragonPlant4', 'dragonPlant5', 'staminaRefiller', 'npcTask',
    'sandbox', 'autosetup', 'monsterCauldron', 'hygenie', 'goto', 'nicknameChange', 'nicknameMonster', 'goldenOutfit', 'scorpionKing'
  ]
};
INVENTORY_CATEGORIES['Store'] = Object.keys(INVENTORY_STORE_TABS);

const INVENTORY_VARIANTS = {
  'Packs & Chests': ['pack', 'premiumPack', 'equipChest'],
  'Nicknames': ['nicknameMonster', 'nicknameChange'],
  'Dice Manipulators': ['diceManipulator1', 'diceManipulator2', 'diceManipulator3', 'diceManipulator4', 'diceManipulator5'],
  'Stamina Potions': ['stamina1', 'stamina2', 'stamina3', 'stamina4', 'stamina5'],
  'Stones of Insight': ['insightStone1', 'insightStone2', 'insightStone3', 'insightStone4', 'insightStone5'],
  'Summon Scrolls': ['summonScroll1', 'summonScroll2', 'summonScroll3', 'summonScroll4', 'summonScroll5', 'summonScroll6', 'summonScroll7'],
  'Surprise Cubes': ['surpriseCube1', 'surpriseCube2', 'surpriseCube3', 'surpriseCube4', 'surpriseCube5'],
  'Currency': ['gold', 'dust', 'beastCoins', 'shards', 'huntingMarks'],
  'Augment Runes': ['runeHp', 'runeAd', 'runeAp', 'runeAr', 'runeMr'],
  'Conversion Runes': ['runeConversionHp', 'runeConversionAd', 'runeConversionAp'],
  'Utility Runes': ['runeAvarice', 'runeBlank', 'runeRecycle', 'runeKaleidoscopic', 'runeTransfusion', 'runeDowngradeEquip']
};

// Rarity configuration for items and equipment. Names and colours are the game's own (its `text-rarity-N` classes).
const RARITY_CONFIG = {
  text: { '1': 'Common', '2': 'Uncommon', '3': 'Rare', '4': 'Mythic', '5': 'Legendary' },
  colors: { '1': '#c0c0c0', '2': '#00f000', '3': '#20a0ff', '4': '#ff68ff', '5': '#f0f000' }
};

// Game API keys that differ from canonical database keys
const ITEM_KEY_ALIASES = {
  runeRecycleMonster: 'runeKaleidoscopic',
  runeShinyTransfer: 'runeTransfusion'
};

// Canonical rune keys in the order the mods list them
const RUNE_KEYS_ORDER = [
  'runeAvarice', 'runeHp', 'runeAd', 'runeAp', 'runeAr', 'runeMr', 'runeBlank', 'runeRecycle', 'runeKaleidoscopic', 'runeTransfusion',
  'runeConversionHp', 'runeConversionAd', 'runeConversionAp', 'runeDowngradeEquip'
];

// Runes that cannot be sacrificed in the recycler
const RUNE_NON_SACRIFICABLE_KEYS = [
  'runeBlank',
  'runeKaleidoscopic',
  'runeTransfusion',
  'runeConversionHp',
  'runeConversionAd',
  'runeConversionAp',
  'runeDowngradeEquip'
];

// In-game display names (when they differ from mod-friendly tooltip names)
const INVENTORY_GAME_DISPLAY_NAMES = {
  summonScroll7: 'Christmas Scroll',
  equipChest: 'Exaltation Chest'
};

// Other in-game labels, used by findItemKey(). Rune displayNames above are the detail-panel headings
// ('Augment Rune (HP)', 'Kaleidoscopic Rune'); the inventory grid's icon alt text names some differently.
// Only add names confirmed in the game, never guessed short forms.
const INVENTORY_NAME_ALIASES = {
  runeHp: ['HP Rune'],
  runeAd: ['Attack Damage Rune'],
  runeAp: ['Ability Power Rune'],
  runeAr: ['Armor Rune'],
  runeMr: ['Magic Resist Rune'],
  runeKaleidoscopic: ['Reconstitution Rune']
};

// Compact icons used in chat, toasts, and inline reward text
const INVENTORY_MINI_ICONS = {
  stamina1: '/assets/icons/mini-stamina.png',
  stamina2: '/assets/icons/mini-stamina.png',
  stamina3: '/assets/icons/mini-stamina.png',
  stamina4: '/assets/icons/mini-stamina.png',
  stamina5: '/assets/icons/mini-stamina.png',
  diceManipulator1: '/assets/icons/mini-dicemanipulator.png',
  diceManipulator2: '/assets/icons/mini-dicemanipulator.png',
  diceManipulator3: '/assets/icons/mini-dicemanipulator.png',
  diceManipulator4: '/assets/icons/mini-dicemanipulator.png',
  diceManipulator5: '/assets/icons/mini-dicemanipulator.png',
  summonScroll1: '/assets/icons/mini-summonscroll.png',
  summonScroll2: '/assets/icons/mini-summonscroll.png',
  summonScroll3: '/assets/icons/mini-summonscroll.png',
  summonScroll4: '/assets/icons/mini-summonscroll.png',
  summonScroll5: '/assets/icons/mini-summonscroll.png',
  summonScroll6: '/assets/icons/mini-summonscroll-shiny.png',
  summonScroll7: '/assets/icons/mini-summonscroll-xmas.png',
  insightStone1: '/assets/icons/mini-insightstone.png',
  insightStone2: '/assets/icons/mini-insightstone.png',
  insightStone3: '/assets/icons/mini-insightstone.png',
  insightStone4: '/assets/icons/mini-insightstone.png',
  insightStone5: '/assets/icons/mini-insightstone.png',
  surpriseCube1: '/assets/icons/mini-cube.png',
  surpriseCube2: '/assets/icons/mini-cube.png',
  surpriseCube3: '/assets/icons/mini-cube.png',
  surpriseCube4: '/assets/icons/mini-cube.png',
  surpriseCube5: '/assets/icons/mini-cube.png',
  equipChest: '/assets/icons/mini-exaltationchest.png',
  runeHp: '/assets/icons/rune-hp-mini.png',
  runeAp: '/assets/icons/rune-ap-mini.png',
  runeAd: '/assets/icons/rune-ad-mini.png',
  runeAr: '/assets/icons/rune-ar-mini.png',
  runeMr: '/assets/icons/rune-mr-mini.png',
  runeBlank: '/assets/icons/rune-blank-mini.png',
  runeRecycle: '/assets/icons/rune-recycle-mini.png',
  runeKaleidoscopic: '/assets/icons/rune-monster-recycle-mini.png',
  runeRecycleMonster: '/assets/icons/rune-monster-recycle-mini.png',
  runeAvarice: '/assets/icons/rune-avarice-mini.png',
  runeConversionHp: '/assets/icons/rune-conversion-hp-mini.png',
  runeConversionAp: '/assets/icons/rune-conversion-ap-mini.png',
  runeConversionAd: '/assets/icons/rune-conversion-ad-mini.png',
  runeTransfusion: '/assets/icons/rune-shiny-transfer-mini.png',
  runeShinyTransfer: '/assets/icons/rune-shiny-transfer-mini.png',
  runeDowngradeEquip: '/assets/icons/rune-downgrade-equip-mini.png'
};

const resolveInventoryItemKey = (itemKey) => ITEM_KEY_ALIASES[itemKey] || itemKey;

const readInventoryCount = (inventory, key) => {
  if (!inventory || !key) return 0;
  const itemData = inventory[key];
  if (itemData && typeof itemData === 'object') return itemData.count || 0;
  const value = inventory[key];
  return typeof value === 'number' ? value : 0;
};

const getInventoryItemCount = (inventory, itemKey) => {
  if (!inventory || !itemKey) return 0;
  const canonicalKey = resolveInventoryItemKey(itemKey);
  let count = readInventoryCount(inventory, canonicalKey);
  for (const [aliasKey, canonical] of Object.entries(ITEM_KEY_ALIASES)) {
    if (canonical === canonicalKey && aliasKey !== canonicalKey) {
      count += readInventoryCount(inventory, aliasKey);
    }
  }
  return count;
};

const getRuneType = (itemKey) => {
  const key = resolveInventoryItemKey(itemKey);
  const entry = inventoryTooltips[key];
  if (!entry) return null;
  return {
    key,
    displayName: entry.displayName,
    icon: entry.icon,
    rarity: entry.rarity
  };
};

const getRuneTypes = () => RUNE_KEYS_ORDER.map(getRuneType).filter(Boolean);

const getRecyclableRuneTypes = () =>
  getRuneTypes().filter(r => !RUNE_NON_SACRIFICABLE_KEYS.includes(r.key));

// =======================
// Reverse lookups: free-form name / game key / icon path -> canonical item key
// =======================

const normalizeItemLabel = (value) =>
  typeof value === 'string' ? value.toLowerCase().replace(/[^a-z0-9]/g, '') : '';

// '/assets/icons/rune-hp-mini.png?v=2' -> 'rune-hp'
const iconBaseName = (src) => {
  if (typeof src !== 'string' || !src || src.startsWith('sprite://')) return '';
  const file = src.split(/[?#]/)[0].split('/').pop() || '';
  return file.replace(/\.[a-z0-9]+$/i, '').replace(/-mini$/, '').toLowerCase();
};

let itemLookupIndex = null;

// Built on first use from this file's own tables, so a new item only needs its entries above.
const getItemLookupIndex = () => {
  if (itemLookupIndex) return itemLookupIndex;
  const byLabel = new Map();
  const byIcon = new Map();
  const addLabel = (label, key) => {
    const norm = normalizeItemLabel(label);
    if (norm && !byLabel.has(norm)) byLabel.set(norm, resolveInventoryItemKey(key));
  };
  const addIcon = (src, key) => {
    const base = iconBaseName(src);
    if (base && !byIcon.has(base)) byIcon.set(base, resolveInventoryItemKey(key));
  };

  for (const [key, entry] of Object.entries(inventoryTooltips)) {
    addLabel(key, key);
    addLabel(entry?.displayName, key);
    addIcon(entry?.icon, key);
  }
  for (const aliasKey of Object.keys(ITEM_KEY_ALIASES)) addLabel(aliasKey, aliasKey);
  for (const [key, name] of Object.entries(INVENTORY_GAME_DISPLAY_NAMES)) addLabel(name, key);
  for (const [key, names] of Object.entries(INVENTORY_NAME_ALIASES)) names.forEach(name => addLabel(name, key));
  for (const [key, src] of Object.entries(INVENTORY_MINI_ICONS)) addIcon(src, key);

  // Longest first so a partial match prefers 'conversionrunehp' over 'recyclerune' etc.
  const labelsLongestFirst = [...byLabel.keys()].sort((a, b) => b.length - a.length);
  itemLookupIndex = { byLabel, byIcon, labelsLongestFirst };
  return itemLookupIndex;
};

const MIN_PARTIAL_LABEL_LENGTH = 6;

/**
 * Canonical item key for a key, display name or in-game label ('runeShinyTransfer',
 * 'Transfusion Rune', 'HP Rune', 'Conversion Rune (AD)' ...). Case/punctuation-insensitive.
 * Exact match first; with { partial: true } also accepts the longest known name contained in the label.
 * @returns {string|null}
 */
const findItemKey = (label, { partial = false } = {}) => {
  const norm = normalizeItemLabel(label);
  if (!norm) return null;
  const { byLabel, labelsLongestFirst } = getItemLookupIndex();
  if (byLabel.has(norm)) return byLabel.get(norm);
  if (!partial) return null;
  const hit = labelsLongestFirst.find(name => name.length >= MIN_PARTIAL_LABEL_LENGTH && norm.includes(name));
  return hit ? byLabel.get(hit) : null;
};

/**
 * Canonical item key for an icon URL/path (full-size or '-mini' variant), matched on the exact file name.
 * @returns {string|null}
 */
const findItemKeyByIcon = (src) => {
  const base = iconBaseName(src);
  return base ? getItemLookupIndex().byIcon.get(base) || null : null;
};

// Item key groups for inventory UI (currency, upgrades, Beast Coin packs)
const ITEM_KEY_GROUPS = {
  currency: ['gold', 'dust', 'beastCoins', 'shards', 'huntingMarks'],
  upgrade: [
    'babyDragonPlant', 'creatureAwakening', 'dailyBoostedMap', 'daycare', 'daycareSlot2', 'daycareSlot3', 'daycareSlot4',
    'dungeonAscension', 'dragonPlant', 'dragonPlant2', 'dragonPlant3', 'dragonPlant4', 'dragonPlant5', 'drMephistopheles', 'hygenie', 'monsterCauldron', 'monsterRaids',
    'monsterSqueezer', 'mountainFortress', 'premium', 'forge', 'yasirTradingContract',
    'autoplay', 'autosetup', 'bestiaryContainer', 'extraStaminaPoints', 'goto', 'npcTask', 'sandbox', 'staminaRefiller',
    'starterBundle', 'gazerBundle', 'halloweenPass', 'halloweenPassVip', 'christmasPass', 'christmasPassVip',
    'rookgaardDlc', 'villainDlc', 'carlinDlc', 'ankDlc', 'ofDlc', 'kazDlc', 'goldenOutfit', 'scorpionKing'
  ],
  coinPack: ['coins250', 'coins500', 'coins1500', 'coins4000']
};

// Combined inventory database
// =======================
// Portuguese
// =======================

// Display texts above in Portuguese, in the game's own wording where it has one. Keyed by the English text: a paragraph of an
// item's `text`, its `note`, a name, or one source of its `obtain`. `#` stands for a number or an HTML tag, in the same order
// in both languages. `gold` and `Beast Coins` in store prices stay: the Cyclopedia draws the coin there.
// tools/check-mod-lists.mjs fails when an English text has no entry.
const INVENTORY_TEXT_PT = {
  // Names, categories and groups
  'Change Nickname': 'Mudar Apelido',
  'Dice Manipulator (Common)': 'Dado Manipulador (Comum)',
  'Dice Manipulator (Uncommon)': 'Dado Manipulador (Incomum)',
  'Dice Manipulator (Rare)': 'Dado Manipulador (Raro)',
  'Dice Manipulator (Mythic)': 'Dado Manipulador (Mítico)',
  'Dice Manipulator (Legendary)': 'Dado Manipulador (Lendário)',
  'Exaltation Chest (Honed)': 'Exaltation Chest (Esmerado)',
  'Booster Pack (Standard)': 'Booster Pack (Padrão)',
  'Booster Pack (Premium)': 'Booster Pack (Premium)',
  'Stone of Insight (Glimpse)': 'Pedra do Saber (Intuição)',
  'Stone of Insight (Awakening)': 'Pedra do Saber (Lucidez)',
  'Stone of Insight (Arcane)': 'Pedra do Saber (Arcano)',
  'Stone of Insight (Enlightenment)': 'Pedra do Saber (Iluminação)',
  'Stone of Insight (Epiphany)': 'Pedra do Saber (Epifania)',
  'Nickname Creature': 'Apelidar Criatura',
  'Stamina Potion (Mini)': 'Poção de Stamina (Golinho)',
  'Stamina Potion (Strong)': 'Poção de Stamina (Frasco)',
  'Stamina Potion (Great)': 'Poção de Stamina (Cantil)',
  'Stamina Potion (Ultimate)': 'Poção de Stamina (Muringa)',
  'Stamina Potion (Supreme)': 'Poção de Stamina (Golão)',
  'Summon Scroll (Crude)': 'Pergaminho de Invocação (Tosco)',
  'Summon Scroll (Ordinary)': 'Pergaminho de Invocação (Modesto)',
  'Summon Scroll (Refined)': 'Pergaminho de Invocação (Refinado)',
  'Summon Scroll (Special)': 'Pergaminho de Invocação (Especial)',
  'Summon Scroll (Exceptional)': 'Pergaminho de Invocação (Excepcional)',
  'Summon Scroll (Chromatic)': 'Pergaminho de Invocação (Cromático)',
  'Summon Scroll (Festive)': 'Pergaminho de Invocação (Festivo)',
  'Surprise Cube (Deformed)': 'Cubo Surpresa (Deformado)',
  'Surprise Cube (Irregular)': 'Cubo Surpresa (Irregular)',
  'Surprise Cube (Uniform)': 'Cubo Surpresa (Uniforme)',
  'Surprise Cube (Precise)': 'Cubo Surpresa (Preciso)',
  'Surprise Cube (Perfect)': 'Cubo Surpresa (Perfeito)',
  'Avarice Rune': 'Runa Avarenta',
  'Augment Rune (HP)': 'Runa Incremental (HP)',
  'Augment Rune (AD)': 'Runa Incremental (AD)',
  'Augment Rune (AP)': 'Runa Incremental (AP)',
  'Augment Rune (AR)': 'Runa Incremental (AR)',
  'Augment Rune (MR)': 'Runa Incremental (MR)',
  'Blank Rune': 'Blank Rune',
  'Recycle Rune': 'Runa de Reciclagem',
  'Kaleidoscopic Rune': 'Runa Caleidoscópica',
  'Conversion Rune (HP)': 'Runa de Conversão (HP)',
  'Conversion Rune (AD)': 'Runa de Conversão (AD)',
  'Conversion Rune (AP)': 'Runa de Conversão (AP)',
  'Transfusion Rune': 'Runa de Transfusão',
  'Downgrade Rune': 'Runa de Rebaixamento',
  'Beast Coins': 'Beast Coins',
  'Dust': 'Poeira',
  'Gold': 'Ouro',
  'Shards': 'Fragmentos',
  'Hunting Marks': 'Marcas de Caça',
  'Baby Dragon Plant': 'Muda de Petisqueira',
  'Daycare': 'Creche',
  'Daycare Slot #': 'Slot de Creche #',
  'Dragon Plant (Lv. #)': 'Petisqueira (Lv. #)',
  'The Sweaty Cyclop\'s Forge': 'A Forja do Ciclope Suado',
  'Hy\'genie': 'Hi\'giênio',
  'Monstrous Cauldron': 'Caldeirão Monstruoso',
  'The Mountain Fortress': 'Forte da Montanha',
  'Creature Awakening': 'Despertar Criaturas',
  'Dr. Mephistopheles': 'Dr. Mefistófeles',
  'Monster Raids': 'Invasões de Monstros',
  'Monster Squeezer': 'Espremedor 3000',
  'Daily Boosted Map': 'Mapa Boostado Diário',
  'Premium': 'Premium',
  'Yasir\'s Trading Contract': 'Tratado de Comércio com Yasir',
  'Dungeon Ascension': 'Ascensão de Dungeons',
  'Maximum Stamina': 'Stamina Máxima',
  'Bestiary Slots': 'Slots de Bestiário',
  'Autoplay': 'Autoplay',
  'Stamina Refill': 'Refil de Stamina',
  'Auto-setup Board': 'Autoconfigurar Tabuleiro',
  'Gnomish Teleport': 'Teleporte Gnômico',
  'Paw and Fur Society': 'Paw and Fur Society',
  'Sandbox Mode': 'Modo Sandbox',
  '# Beast Coins': '# Beast Coins',
  'Golden Outfit': 'Golden Outfit',
  'Scorpion King': 'Scorpion King',
  'Starter Bundle': 'Pacotão Iniciante',
  'Bestiary slots': 'Slots de Bestiário',
  'Citizen outfit': 'Outfit Cidadão',
  'Gazer Bundle': 'Pacote Gazer',
  'Albino Gazer': 'Albino Gazer',
  'Random Gazer': 'Gazer aleatório',
  'Aerial Disciple outfit': 'Outfit Aerial Disciple',
  'Halloween Pass': 'Passe de Halloween',
  'Halloween Pass (VIP)': 'Passe de Halloween (VIP)',
  'Vampire Noble outfit (#)': 'Outfit Vampire Noble (#)',
  'Christmas Pass': 'Passe de Natal',
  'Christmas Pass (VIP)': 'Passe de Natal (VIP)',
  'Snowman mount card (#)': 'Carta da montaria Snowman (#)',
  'Rookgaard Expansion': 'Expansão Rookgaard',
  'Villains Hideout': 'Covil dos Vilões',
  'Maze of the Lost Souls': 'Maze of the Lost Souls',
  'Pharaoh\'s Sarcophagus': 'Sarcófago dos Faraós',
  'Orc Fortress Expansion': 'Expansão Orc Fortress',
  'Robson\'s Isle': 'Robson\'s Isle',
  'Store': 'Loja',
  'Consumables': 'Consumíveis',
  'Currency': 'Moedas',
  'Gazers': 'Gazers',
  'Runes': 'Runas',
  'Upgrades': 'Melhorias',
  'Maps': 'Mapas',
  'Other': 'Outros',
  'Packs & Chests': 'Pacotes e baús',
  'Nicknames': 'Apelidos',
  'Dice Manipulators': 'Dados Manipuladores',
  'Stamina Potions': 'Poções de Stamina',
  'Stones of Insight': 'Pedras do Saber',
  'Summon Scrolls': 'Pergaminhos de Invocação',
  'Surprise Cubes': 'Cubos Surpresa',
  'Augment Runes': 'Runas Incrementais',
  'Conversion Runes': 'Runas de Conversão',
  'Utility Runes': 'Runas utilitárias',

  // Item texts and notes
  '"Your new name shall be reviewed by King Tibianus himself. He\'s not a fan of offensive words, trust me."': '"Seu novo nome será revisado pelo próprio King Tibianus. Ele não curte palavras ofensivas, vai por mim."',
  'Re-roll all gene stats.': 'Roda todos os stats.',
  '"Despite common belief, rolling a dice isn\'t about luck—it\'s about skill."': '"Apesar do que muitos pensam, rodar um dado requer habilidade."',
  'Re-roll # gene stats.': 'Roda # stats.',
  'Re-roll # gene stat.': 'Roda # stat.',
  'Contains high-tier equipment rewards.': 'Contém equipamentos de tier alto.',
  'Contains collection cards.': 'Contém cartas de coleção.',
  'Contains more rare cards for outfits, mounts, creatures and backpacks. Guaranteed # foil card.': 'Contém mais cartas raras de outfits, montarias, criaturas e backpacks. Garantido # carta foil.',
  'Instantly grants #xp to a creature.': 'Instantaneamente dá #xp a uma criatura.',
  '"Aha!"': '"Ahá!"',
  'Your creature\'s nickname will also be visible for other players.': 'O apelido de sua criatura ficará visível para outros jogadores.',
  '"This paperwork will be processed by a dead bureaucrat at the Pits of Despair. They are not in a hurry, since they have all the time in the world."': '"Essa papelada será despachada por um burocrata do Poupatempo Pits of Despair."',
  'Restores # stamina points.': 'Restaura # pontos de stamina.',
  '"Force flows from fluid,\nfueling for further fights"': '"Force flows from fluid,\nfueling for further fights"',
  'Restores your stamina to full.': 'Restaura sua stamina totalmente.',
  'Summon a creature with at least #% genes.': 'Invoca uma criatura com pelo menos #% genes.',
  'You see a spell scroll. It reads: "utevo res".': 'Você vê um pergaminho mágico. Lê-se: "utevo res".',
  'Summon a #Shiny creature with at least #% genes.': 'Invoca uma criatura #Shiny com pelo menos #% genes.',
  'Summons a Shiny Christmas themed creature.': 'Invoca uma criatura Shiny Natalina.',
  'You see a spell scroll. It reads: "Merry Christmas".': 'Você vê um pergaminho mágico. Lê-se: "Feliz Natal".',
  'Rolls white consumables.': 'Sorteia consumíveis brancos.',
  'Rolls green consumables.': 'Sorteia consumíveis verdes.',
  'Rolls blue consumables.': 'Sorteia consumíveis azuis.',
  'Rolls purple consumables.': 'Sorteia consumíveis roxos.',
  'Rolls yellow consumables.': 'Sorteia consumíveis amarelos.',
  'This rune can be transmuted into #gp.': 'Esta runa pode ser transmutada em #gp.',
  'Raise a creature hitpoints genes by +#.': 'Aumenta em +# os genes de hitpoints da criatura.',
  'Raise a creature attack damage genes by +#.': 'Aumenta em +# os genes de attack damage da criatura.',
  'Raise a creature ability power genes by +#.': 'Aumenta em +# os genes de ability power da criatura.',
  'Raise a creature armor genes by +#.': 'Aumenta em +# os genes de armor da criatura.',
  'Raise a creature magic resist genes by +#.': 'Aumenta em +# os genes de magic resist da criatura.',
  'With this raw material you can create any random rune.': 'Com esta matéria prima você pode criar uma runa aleatória.',
  'Recycle # runes into a different random rune.': 'Recicla # runas em uma runa aleatória diferente.',
  'Fuse # shiny creatures into a Summon Scroll (Chromatic).': 'Funde # criaturas shiny para fabricar um Pergaminho de Invocação (Cromático).',
  'For a handful of dust you can convert any equipment stat to hitpoints.': 'Use poeira para converter o stat de um equipamento para hitpoints.',
  'For a handful of dust you can convert any equipment stat to attack damage.': 'Use poeira para converter o stat de um equipamento para attack damage.',
  'For a handful of dust you can convert any equipment stat to ability power.': 'Use poeira para converter o stat de um equipamento para ability power.',
  'Transfuse the shiny trait from a creature to another.': 'Faça a transfusão do aspecto de shiny de uma criatura para outra.',
  'Downgrades the tier of an equipment.': 'Rebaixa o tier do equipamento escolhido.',
  'Premium currency used for special purchases and exclusive items.': 'Moeda premium usada em compras especiais e itens exclusivos.',
  '"These rare coins are highly valued by merchants and collectors alike."': '"Estas moedas raras são muito valorizadas por mercadores e colecionadores."',
  'Used for crafting and upgrading equipment.': 'Usada para fabricar e melhorar equipamentos.',
  '"Essential material for enhancing your gear and creating powerful items."': '"Material essencial para aprimorar seus equipamentos e criar itens poderosos."',
  'Basic currency used for various in-game purchases and transactions.': 'Moeda básica usada em várias compras e transações no jogo.',
  '"The most common form of currency in the realm."': '"A moeda mais comum do reino."',
  'Exchange your shards for packs.': 'Troque seus fragmentos por packs.',
  'You earn a Hunting Mark for every completed hunting task.': 'Você ganha uma Marca de Caça por cada task completa.',
  '"These can also be spent at the Jukebox, but Grizzly Adams doesn\'t like sharing the aux cord"': 'Grizzly Adams fica muito irritado quando as pessoas chamam as marcas de "fichinhas"',
  'This useful pet plant can automatically swallow any freshly dropped monsters and digest them into gold!': 'Esta planta de estimação se alimenta de monstros recém capturados e os digere até virarem ouro!',
  'Leave your creatures training at the daycare.': 'Deixe suas criaturas treinando na creche.',
  'During this time, your creatures will slowly earn xp.': 'Durante este tempo, suas criaturas lentamente recebem xp.',
  'Room for one more creature at the daycare.': 'Espaço para mais uma criatura na creche.',
  'Collecting gives #% extra gold and a #% higher Blank Rune chance.': 'Coletar dá #% de ouro extra e #% a mais de chance de Blank Rune.',
  'Bring me two of the same thing.': 'Você traz duas coisas iguaizinhas.',
  'Me smelt, me smash, until make better thing.': 'Eu fundir e macetar, até coisa ficar melhor.',
  'Need to fuse all your items at once? Your wish is my command.': 'Precisa fundir todos os seus items de uma vez? Seu desejo é uma ordem.',
  'All sold creatures go to the cauldron. You may bring a creature back, if is not yet dissolved.': 'Todas as criaturas vendidas vão para o caldeirão. Você pode trazer uma criatura de volta, se ela ainda não tiver dissolvido.',
  'Upgrade a creature tier to increase its maximum level.': 'Aumente o level máximo de uma criatura subindo o seu tier.',
  '"Nobody knows exactly what happens to those creatures..."': '"Ninguém sabe exatamente qual o fim dessas criaturas..."',
  'Awaken a creature to increase its maximum level and reveal its hidden ability.': 'Despertar uma criatura aumenta o seu level máximo e revela a sua habilidade oculta.',
  'Creatures must have max tier and max genes to be awakened.': 'Apenas criaturas com tier máximo e genes 100% podem despertar.',
  'Raise the genes of your awaken creatures by trading sealed creatures to Dr. Mephistopheles.': 'Aumente os genes das suas criaturas despertadas trocando criaturas seladas com o Dr. Mefistófeles.',
  'Don\'t ask any questions — hand over sealed creatures and let him handle the rest.': 'Não faça perguntas — entregue criaturas seladas e deixe que ele cuide do resto.',
  'Stay alert! At any moment, a new random monster raid may begin! Raids can drop exclusive equipments and monsters.': 'Fique esperto! A qualquer momento uma invasão de monstros pode começar! Invasões podem conter equipamentos e monstros exclusivos.',
  'Ingredients should have at most Lv. # and have at least #% genes.': 'Os ingredientes devem ser no máximo Lv. # e ter pelo menos genes #%.',
  'This is required if you want to produce #.#% pure dust.': 'Esses são os requisitos se você quer produzir poeira com #,#% de pureza.',
  'Squeezing is easy peasy. Unsqueezing is not feasibly': 'Espremê-los é moleza. Desespremê-los é... nem sei se essa palavra existe',
  'Unlocks the daily boosted map feature.': 'Libera o mapa boostado diário.',
  'Lifetime pass. Unlocks Autoplay and trading, doubles daily rewards and Daycare exp, and raises your maximum stamina by #.': 'Passe vitalício. Libera o Autoplay e as trocas, dobra as recompensas diárias e a xp na Creche, e aumenta sua stamina máxima em #.',
  'Unlocks trading features with Yasir.': 'Libera as trocas com Yasir.',
  '"Establish trade agreements and access exclusive trading opportunities."': '"Firme acordos comerciais e tenha acesso a oportunidades exclusivas de troca."',
  'Ascend your way through increasingly more difficult enemies. The higher you climb, the better the loot. How high can you go?': 'Ascenda e triunfe contra inimigos cada vez mais fortes. Quanto mais alto, melhores serão as recompensas. Até onde você consegue subir?',
  'Raises your maximum stamina by # per step, up to # steps.': 'Aumenta sua stamina máxima em # por etapa, até # etapas.',
  'The first step costs # gold, and each step costs # gold more than the last. All # cost # gold.': 'A primeira etapa custa # de ouro, e cada etapa custa # de ouro a mais que a anterior. Todas as # custam # de ouro.',
  'Adds # slots to your bestiary and arsenal per step.': 'Adiciona # slots ao seu bestiário e arsenal por etapa.',
  'If your bestiary is full, you can no longer drop new creatures.': 'Se ele estiver cheio, você não poderá mais dropar novas criaturas.',
  'Set up a team and let them fight continuously!': 'Monte um time e deixe que eles lutem continuamente!',
  'Collect and track rewards from within the autoplay session.': 'Colete e gerencie as recompensas obtidas dentro da sua sessão de autoplay.',
  'Load up this refill bottle with stamina potions to keep autoplaying for longer sessions!': 'Abasteça este refil com poções de stamina para manter suas sessões de autoplay por mais tempo!',
  'The stored potions are used automatically. Requires Autoplay.': 'As poções armazenadas são consumidas automaticamente. Requer Autoplay.',
  'Sets up your last winning team on a map with # click.': 'Arruma o seu último time vencedor em um mapa com # clique.',
  'Use this teleport to quickly jump to any map.': 'Use este teleporte para pular para qualquer mapa.',
  'Unlocks hunting quests. Raise your rank and get rewards for every task completed.': 'Libera as tasks de caça. Suba de rank e ganhe recompensas por cada task completa.',
  'Play without spending stamina or following normal game rules.': 'Jogue sem gastar stamina ou sem precisar seguir regras de partidas normais.',
  'No rewards for playing this game mode, though.': 'Sem recompensas por jogar neste modo de jogo, é claro.',
  'Buying Beast Coins will also grant you bonus loyalty points.': 'Comprar Beast Coins também te dará bônus de pontos de loyalty.',
  '#% discount.': '#% de desconto.',
  'Plebs make way, for the King is coming through!': 'Abram alas, plebeus, pois o Rei está passando!',
  'A Legendary outfit, only sold in the store.': 'Uma outfit Lendária, vendida apenas na loja.',
  'The desert bows before its sovereign.': 'O deserto se curva diante de seu soberano.',
  'A Legendary mount, only sold in the store.': 'Uma montaria Lendária, vendida apenas na loja.',
  'Perfect for beginners!': 'Perfeito para novatos!',
  'Maximize your genes!': 'Maximize seus genes!',
  'Unlocks the Halloween missions, raids and shop, with event creatures and equipment. Also unlocks Monster Raids and Dungeon Ascension.': 'Libera as missões, as invasões e a loja de Halloween, com criaturas e equipamentos do evento. Também libera as Invasões de Monstros e a Ascensão de Dungeons.',
  'VIP upgrade of the pass.': 'Versão VIP do passe.',
  'Unlocks the Christmas missions, raids and shop, with event creatures and equipment. Also unlocks Monster Raids and Dungeon Ascension.': 'Libera as missões, as invasões e a loja de Natal, com criaturas e equipamentos do evento. Também libera as Invasões de Monstros e a Ascensão de Dungeons.',
  'Explore classic Rookgaard quests areas, facing high level enemies!': 'Explore áreas clássicas de Rookgaard, enfrentando inimigos level alto!',
  'Get ready to infiltrate where baddies hide and fight the good fight!': 'É hora de se infiltrar onde se escondem malfeitores e lutar o bom combate!',
  'An ancient labyrinth built centuries ago to protect the city of Demona from bandits and warriors.': 'Um antigo labirinto construído séculos atrás para proteger a cidade de Demona de ladrões e invasores.',
  'And so the conspirators met again in secrecy to plot the pharaoh\'s fall.': 'Os conspiradores mais uma vez se reúnem em sigilo para derrubar o faraó.',
  'Defeat The Orc King and gain access to additional areas from Ulderek\'s Rock.': 'Derrote The Orc King e ganhe acesso a áreas adicionais de Ulderek\'s Rock.',
  'Sail to this underground isle, where weird monsters will be waiting for you.': 'Navegue até essa ilha subterrânea, onde vários monstros estranhos esperam por você.',

  // Sources
  'Store (# gold)': 'Loja (# gold)',
  'Store (# Beast Coins)': 'Loja (# Beast Coins)',
  'Loot': 'Loot',
  'Quests': 'Missões',
  'Level-up Reward': 'Recompensa de level',
  'Surprise Cube': 'Cubo Surpresa',
  'Daily Seashell': 'Concha Diária',
  'Daily Seashell (#nd day)': 'Concha Diária (#º dia)',
  'Daily Seashell (#th day)': 'Concha Diária (#º dia)',
  'Daily Seashell (#th and #th day, free players)': 'Concha Diária (#º e #º dia, jogadores sem Premium)',
  'Daily Seashell (#th and #th day, Premium players)': 'Concha Diária (#º e #º dia, jogadores Premium)',
  'Paw and Fur Society (# for # hunting mark)': 'Paw and Fur Society (# por # marca de caça)',
  'Paw and Fur Society (# hunting mark)': 'Paw and Fur Society (# marca de caça)',
  'Paw and Fur Society (# hunting marks)': 'Paw and Fur Society (# marcas de caça)',
  'Paw and Fur Society tasks': 'Tasks da Paw and Fur Society',
  'Yasir in Liberty Bay': 'Yasir em Liberty Bay',
  'Yasir in Carlin': 'Yasir em Carlin',
  'Yasir in Ankrahmun (# dust)': 'Yasir em Ankrahmun (# poeira)',
  'Yasir (# greater shards)': 'Yasir (# greater shards)',
  'Yasir (gold)': 'Yasir (ouro)',
  'Event shops': 'Lojas de eventos',
  'Event passes (VIP)': 'Passes de eventos (VIP)',
  'Event main raids': 'Invasões principais de eventos',
  'Obtainable from #th mission of Rookgaard Quest': '#ª missão da Rookgaard Quest',
  'Christmas Event': 'Evento de Natal',
  'Halloween shop': 'Loja de Halloween',
  'Halloween missions': 'Missões de Halloween',
  'Unobtainable': 'Inobtível',
  'First map win (difficulty dependent)': 'Primeira vitória no mapa (depende da dificuldade)',
  'Dragon Plant': 'Petisqueira',
  'Obtained from Blank Rune': 'Blank Rune',
  'Events': 'Eventos',
  'Achievements': 'Conquistas',
  'Daily Rewards': 'Recompensas diárias',
  'Daily Activities': 'Atividades diárias',
  'Shard duplicate Codex cards': 'Fragmentar cartas repetidas do Codex',
  'Tasks': 'Tasks',
  'Store (# to # gold per step)': 'Loja (# a # gold por etapa)',
  'Store (# gold once, then # Beast Coins per step)': 'Loja (# gold uma vez, depois # Beast Coins por etapa)',
  'Included with Premium': 'Incluso no Premium',
  'Store (real money)': 'Loja (dinheiro real)',
  'Store (# Beast Coins, from level # or with Creature Awakening, Dr. Mephistopheles or the Starter Bundle)': 'Loja (# Beast Coins, a partir do level # ou com Despertar Criaturas, Dr. Mefistófeles ou o Pacotão Iniciante)',
  'Store (free, during the Halloween event)': 'Loja (grátis, durante o evento de Halloween)',
  'Store (# Beast Coins, during the Halloween event)': 'Loja (# Beast Coins, durante o evento de Halloween)',
  'Store (free, during the Christmas event)': 'Loja (grátis, durante o evento de Natal)',
  'Store (# Beast Coins, during the Christmas event)': 'Loja (# Beast Coins, durante o evento de Natal)',
  'Store (free, after S+ on Orcish Barracks and The Orc King Hall)': 'Loja (grátis, após S+ em Orcish Barracks e The Orc King Hall)',
  'Store (free, after S+ on Mad Technomancer\'s Lab)': 'Loja (grátis, após S+ em Mad Technomancer\'s Lab)',
  'Rookgaard': 'Rookgaard',
  'Ankrahmun': 'Ankrahmun',
  'Edron': 'Edron',
  'Ab\'Dendriel': 'Ab\'Dendriel',
  'Venore': 'Venore',
  'Carlin': 'Carlin',
  'Kazordoon': 'Kazordoon',
  'Folda': 'Folda'
};

const INVENTORY_TEXT_SLOT = /<[^>]+>|\d+(?:,\d{3})*/g;

/** One English name, paragraph or source from this file in the game language. Unknown text comes back unchanged. */
function localizeInventoryText(text) {
  const key = String(text ?? '').replace(INVENTORY_TEXT_SLOT, '#');
  const translated = globalThis.BestiaryModAPI.i18n.pick(key, INVENTORY_TEXT_PT[key]);
  if (translated === key) return text;
  const slots = text.match(INVENTORY_TEXT_SLOT) || [];
  return translated.replace(/#/g, () => {
    const slot = slots.shift() ?? '';
    return slot.startsWith('<') ? slot : slot.replaceAll(',', '.');
  });
}

/** The sources of an `obtain` text, split at the commas outside parentheses. */
const splitInventorySources = (obtain) => String(obtain ?? '').split(/, (?![^(]*\))/).filter(Boolean);

/** An `obtain` text in the game language. */
const localizeInventorySources = (obtain) => splitInventorySources(obtain).map(localizeInventoryText).join(', ');

const inventoryDatabase = {
  localize: localizeInventoryText,
  localizeSources: localizeInventorySources,
  splitSources: splitInventorySources,
  textPt: INVENTORY_TEXT_PT,
  textSlot: INVENTORY_TEXT_SLOT,
  tooltips: inventoryTooltips,
  categories: INVENTORY_CATEGORIES,
  variants: INVENTORY_VARIANTS,
  storeTabs: INVENTORY_STORE_TABS,
  rarityText: RARITY_CONFIG.text,
  rarityColors: RARITY_CONFIG.colors,
  itemKeyGroups: ITEM_KEY_GROUPS,
  itemKeyAliases: ITEM_KEY_ALIASES,
  gameDisplayNames: INVENTORY_GAME_DISPLAY_NAMES,
  nameAliases: INVENTORY_NAME_ALIASES,
  miniIcons: INVENTORY_MINI_ICONS,
  resolveItemKey: resolveInventoryItemKey,
  findItemKey,
  findItemKeyByIcon,
  getInventoryItemCount,
  runeKeysOrder: RUNE_KEYS_ORDER,
  runeNonSacrificableKeys: RUNE_NON_SACRIFICABLE_KEYS,
  getRuneType,
  getRuneTypes,
  getRecyclableRuneTypes
};

// Export for use in other mods
const globalWindow = globalThis.window || window || (typeof window !== 'undefined' ? window : null);
if (globalWindow) {
  globalWindow.inventoryTooltips = inventoryTooltips; // Keep for backward compatibility
  globalWindow.inventoryDatabase = inventoryDatabase;
  console.log(`[inventory-database] ${Object.keys(inventoryTooltips).length} tooltip entries`);
}
if (typeof module !== 'undefined') {
  module.exports = inventoryDatabase;
}

