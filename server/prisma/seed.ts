import {BOSSES_DATA} from '../../shared/bosses.js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient, CardSlot, CardRarity } from '@prisma/client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const prisma = new PrismaClient();

const CARDS_DATA: Array<{
  slug: string;
  name: string;
  slot: CardSlot;
  rarity: CardRarity;
  baseDps: number;
  baseCritChance: number;
  baseUpgradeCost: number;
  svgType: string;
}> = [
  // WEAPON (5 cards)
  {
    slug: 'wpn_pulse_pistol',
    name: 'Импульсный Пистолет MK-1',
    slot: CardSlot.WEAPON,
    rarity: CardRarity.COMMON,
    baseDps: 18,
    baseCritChance: 0.03,
    baseUpgradeCost: 150,
    svgType: 'weapon_pistol',
  },
  {
    slug: 'wpn_mono_katana',
    name: 'Мономолекулярная Катана',
    slot: CardSlot.WEAPON,
    rarity: CardRarity.COMMON,
    baseDps: 24,
    baseCritChance: 0.05,
    baseUpgradeCost: 200,
    svgType: 'weapon_katana',
  },
  {
    slug: 'wpn_plasma_smg',
    name: 'Плазменный ПП «Вектор-X»',
    slot: CardSlot.WEAPON,
    rarity: CardRarity.RARE,
    baseDps: 42,
    baseCritChance: 0.07,
    baseUpgradeCost: 380,
    svgType: 'weapon_smg',
  },
  {
    slug: 'wpn_rail_cannon',
    name: 'Рельсотрон «Арасака-9»',
    slot: CardSlot.WEAPON,
    rarity: CardRarity.EPIC,
    baseDps: 78,
    baseCritChance: 0.10,
    baseUpgradeCost: 750,
    svgType: 'weapon_railgun',
  },
  {
    slug: 'wpn_zero_day_blade',
    name: 'Клинок Нулевого Дня',
    slot: CardSlot.WEAPON,
    rarity: CardRarity.LEGENDARY,
    baseDps: 145,
    baseCritChance: 0.16,
    baseUpgradeCost: 1600,
    svgType: 'weapon_legendary_blade',
  },

  // ARMOR (5 cards)
  {
    slug: 'arm_kevlar_jacket',
    name: 'Нео-Кевларовая Куртка',
    slot: CardSlot.ARMOR,
    rarity: CardRarity.COMMON,
    baseDps: 14,
    baseCritChance: 0.02,
    baseUpgradeCost: 140,
    svgType: 'armor_jacket',
  },
  {
    slug: 'arm_carbon_vest',
    name: 'Карбоновый Бронежилет',
    slot: CardSlot.ARMOR,
    rarity: CardRarity.COMMON,
    baseDps: 20,
    baseCritChance: 0.03,
    baseUpgradeCost: 190,
    svgType: 'armor_vest',
  },
  {
    slug: 'arm_stealth_cloak',
    name: 'Оптический Плащ-Призрак',
    slot: CardSlot.ARMOR,
    rarity: CardRarity.RARE,
    baseDps: 36,
    baseCritChance: 0.08,
    baseUpgradeCost: 360,
    svgType: 'armor_cloak',
  },
  {
    slug: 'arm_exo_frame',
    name: 'Экзоскелет «Валькирия»',
    slot: CardSlot.ARMOR,
    rarity: CardRarity.EPIC,
    baseDps: 68,
    baseCritChance: 0.09,
    baseUpgradeCost: 720,
    svgType: 'armor_exo',
  },
  {
    slug: 'arm_aegis_matrix',
    name: 'Квантовая Броня «Эгида»',
    slot: CardSlot.ARMOR,
    rarity: CardRarity.LEGENDARY,
    baseDps: 125,
    baseCritChance: 0.14,
    baseUpgradeCost: 1500,
    svgType: 'armor_aegis',
  },

  // GADGET (5 cards)
  {
    slug: 'gdg_packet_sniffer',
    name: 'Сниффер Пакетов v2',
    slot: CardSlot.GADGET,
    rarity: CardRarity.COMMON,
    baseDps: 15,
    baseCritChance: 0.04,
    baseUpgradeCost: 150,
    svgType: 'gadget_sniffer',
  },
  {
    slug: 'gdg_emp_grenade',
    name: 'ЭМИ-Детонатор',
    slot: CardSlot.GADGET,
    rarity: CardRarity.COMMON,
    baseDps: 22,
    baseCritChance: 0.05,
    baseUpgradeCost: 210,
    svgType: 'gadget_emp',
  },
  {
    slug: 'gdg_neural_deck',
    name: 'Кибердека «Оникс»',
    slot: CardSlot.GADGET,
    rarity: CardRarity.RARE,
    baseDps: 40,
    baseCritChance: 0.09,
    baseUpgradeCost: 400,
    svgType: 'gadget_deck',
  },
  {
    slug: 'gdg_ice_breaker',
    name: 'Ледоруб «Чёрный Заслон»',
    slot: CardSlot.GADGET,
    rarity: CardRarity.EPIC,
    baseDps: 74,
    baseCritChance: 0.12,
    baseUpgradeCost: 780,
    svgType: 'gadget_icebreaker',
  },
  {
    slug: 'gdg_singularity_core',
    name: 'Ядро Сингулярности',
    slot: CardSlot.GADGET,
    rarity: CardRarity.LEGENDARY,
    baseDps: 138,
    baseCritChance: 0.18,
    baseUpgradeCost: 1650,
    svgType: 'gadget_singularity',
  },

  // DRONE (5 cards)
  {
    slug: 'drn_scout_micro',
    name: 'Микро-Дрон «Шершень»',
    slot: CardSlot.DRONE,
    rarity: CardRarity.COMMON,
    baseDps: 16,
    baseCritChance: 0.03,
    baseUpgradeCost: 160,
    svgType: 'drone_scout',
  },
  {
    slug: 'drn_turret_pod',
    name: 'Автотурель «Сектор-4»',
    slot: CardSlot.DRONE,
    rarity: CardRarity.COMMON,
    baseDps: 23,
    baseCritChance: 0.04,
    baseUpgradeCost: 220,
    svgType: 'drone_turret',
  },
  {
    slug: 'drn_hunter_killer',
    name: 'Ударный Дрон «Жнец»',
    slot: CardSlot.DRONE,
    rarity: CardRarity.RARE,
    baseDps: 44,
    baseCritChance: 0.07,
    baseUpgradeCost: 410,
    svgType: 'drone_hunter',
  },
  {
    slug: 'drn_swarm_hive',
    name: 'Рой Нано-Дронов «Улей»',
    slot: CardSlot.DRONE,
    rarity: CardRarity.EPIC,
    baseDps: 80,
    baseCritChance: 0.11,
    baseUpgradeCost: 820,
    svgType: 'drone_swarm',
  },
  {
    slug: 'drn_orbital_sat',
    name: 'Орбитальный Спутник «Гелиос»',
    slot: CardSlot.DRONE,
    rarity: CardRarity.LEGENDARY,
    baseDps: 155,
    baseCritChance: 0.15,
    baseUpgradeCost: 1750,
    svgType: 'drone_orbital',
  },
];

async function main() {
  console.log('Seeding CYBER SYNDICATE database...');

  for (const card of CARDS_DATA) {
    await prisma.card.upsert({
      where: { slug: card.slug },
      update: {
        name: card.name,
        slot: card.slot,
        rarity: card.rarity,
        baseDps: card.baseDps,
        baseCritChance: card.baseCritChance,
        baseUpgradeCost: card.baseUpgradeCost,
        svgType: card.svgType,
      },
      create: card,
    });
  }
  console.log(`Seeded ${CARDS_DATA.length} cards.`);

  for (const boss of BOSSES_DATA) {
    await prisma.boss.upsert({
      where: { levelOrder: boss.levelOrder },
      update: {
        name: boss.name,
        title: boss.title,
        isElite: boss.isElite,
        maxHp: boss.maxHp,
        timeLimitSec: boss.timeLimitSec,
        rewardCredits: boss.rewardCredits,
        rewardXp: boss.rewardXp,
        cardDropChance: boss.cardDropChance,
        svgType: boss.svgType,
      },
      create: boss,
    });
  }
  console.log(`Seeded ${BOSSES_DATA.length} bosses.`);
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
