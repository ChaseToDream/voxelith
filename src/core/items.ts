import { Block, getBlockDef } from './blocks';
import type { ToolType } from './blocks';
import type { ActiveEffect } from './effects';
import { Effect } from './effects';
import { Item } from './itemIds';
import type { TileName } from './tiles';

export { Item };

export type ArmorSlot = 'head' | 'chest' | 'legs' | 'feet';

export const ARMOR_SLOTS: readonly ArmorSlot[] = ['head', 'chest', 'legs', 'feet'];

export const ARMOR_SLOT_NAMES: Readonly<Record<ArmorSlot, string>> = {
  head: '头盔',
  chest: '胸甲',
  legs: '护腿',
  feet: '靴子',
};

export interface FoodValue {
  /** 恢复的饥饿值（20 为满）。 */
  hunger: number;
  /** 恢复的饱和度。 */
  saturation: number;
  /** 立即恢复的生命值，例如金苹果。 */
  heal?: number;
}

export interface ToolInfo {
  type: ToolType;
  /** 1=木，2=石，3=铁，4=钻石。 */
  tier: number;
  /** 匹配方块时的挖掘速度倍率。 */
  speed: number;
  durability: number;
  attackDamage: number;
}

export interface PotionDrink {
  heal?: number;
  effects?: readonly ActiveEffect[];
  returnItem?: number;
}

export interface ItemDef {
  id: number;
  name: string;
  /** 快捷栏/背包图标使用的图集切片。 */
  tile: TileName;
  /** 放置时对应的方块 ID；非方块物品缺省。 */
  blockId?: number;
  maxStack: number;
  /** 装备护甲时的槽位。 */
  armorSlot?: ArmorSlot;
  /** 装备后提供的护甲点数。 */
  armorPoints?: number;
  /** 可作为食物食用时的恢复量。 */
  food?: FoodValue;
  /** 药水饮用效果；与食物共用长按使用流程。 */
  drink?: PotionDrink;
  /** 图标带透明背景，掉落物材质需要开启透明。 */
  alphaTexture?: boolean;
  /** 工具属性；挖掘速度、耐久与攻击伤害。 */
  tool?: ToolInfo;
  /** 最大耐久；工具与护甲使用。 */
  maxDurability?: number;
  /** 铁砧修理材料；工具与护甲使用。 */
  repairMaterial?: number;
  /** 可被附魔台附魔。 */
  enchantable?: boolean;
}

export const MAX_STACK = 64;

/** 可物品化的方块：AIR 与 BEDROCK 不建物品。 */
const ITEM_BLOCK_IDS: readonly number[] = [
  Block.GRASS,
  Block.DIRT,
  Block.STONE,
  Block.SAND,
  Block.LOG,
  Block.LEAVES,
  Block.PLANKS,
  Block.BRICK,
  Block.COBBLE,
  Block.WATER,
  Block.GLASS,
  Block.WORKBENCH,
  Block.STONE_BRICK,
  Block.CHEST,
  Block.COAL_ORE,
  Block.IRON_ORE,
  Block.GOLD_ORE,
  Block.DIAMOND_ORE,
  Block.REDSTONE_ORE,
  Block.LAPIS_ORE,
  Block.IRON_BLOCK,
  Block.ANVIL,
  Block.BREWING_STAND,
  Block.BOOKSHELF,
  Block.FURNACE,
  Block.ENCHANTING_TABLE,
];

const TILE_OVERRIDES: Readonly<Record<number, TileName>> = {
  [Block.GRASS]: 'dirt_grass',
  [Block.LOG]: 'trunk_side',
};

const MATERIALS = [
  {
    tier: 1,
    label: '木',
    tile: 'wood',
    speed: 2,
    durability: 59,
    attack: [2, 3, 2.5, 4],
    ids: [Item.WOOD_PICKAXE, Item.WOOD_AXE, Item.WOOD_SHOVEL, Item.WOOD_SWORD],
  },
  {
    tier: 2,
    label: '石',
    tile: 'stone',
    speed: 4,
    durability: 131,
    attack: [3, 4, 3.5, 5],
    ids: [Item.STONE_PICKAXE, Item.STONE_AXE, Item.STONE_SHOVEL, Item.STONE_SWORD],
  },
  {
    tier: 3,
    label: '铁',
    tile: 'iron',
    speed: 6,
    durability: 250,
    attack: [4, 5, 4.5, 6],
    ids: [Item.IRON_PICKAXE, Item.IRON_AXE, Item.IRON_SHOVEL, Item.IRON_SWORD],
  },
  {
    tier: 4,
    label: '钻石',
    tile: 'diamond',
    speed: 8,
    durability: 1561,
    attack: [5, 6, 5.5, 7],
    ids: [
      Item.DIAMOND_PICKAXE,
      Item.DIAMOND_AXE,
      Item.DIAMOND_SHOVEL,
      Item.DIAMOND_SWORD,
    ],
  },
] as const;

const TOOL_TYPES: readonly ToolType[] = ['pickaxe', 'axe', 'shovel', 'sword'];
const TOOL_LABELS: Readonly<Record<ToolType, string>> = {
  pickaxe: '镐',
  axe: '斧',
  shovel: '锹',
  sword: '剑',
};

function repairMaterialForTier(tier: number): number {
  if (tier === 1) return Block.PLANKS;
  if (tier === 2) return Block.COBBLE;
  if (tier === 3) return Item.IRON_INGOT;
  return Item.DIAMOND;
}

const TOOL_DEFS: ItemDef[] = [];
for (const material of MATERIALS) {
  for (let index = 0; index < TOOL_TYPES.length; index += 1) {
    const type = TOOL_TYPES[index];
    TOOL_DEFS.push({
      id: material.ids[index],
      name: `${material.label}${TOOL_LABELS[type]}`,
      tile: `${material.tile}_${type}` as TileName,
      maxStack: 1,
      maxDurability: material.durability,
      repairMaterial: repairMaterialForTier(material.tier),
      alphaTexture: true,
      enchantable: true,
      tool: {
        type,
        tier: material.tier,
        speed: material.speed,
        durability: material.durability,
        attackDamage: material.attack[index],
      },
    });
  }
}

const ARMOR_MATERIALS = [
  {
    label: '木',
    tile: 'wood',
    points: [1, 3, 2, 1],
    durability: [55, 80, 75, 65],
    ids: [
      Item.WOOD_HELMET,
      Item.WOOD_CHESTPLATE,
      Item.WOOD_LEGGINGS,
      Item.WOOD_BOOTS,
    ],
  },
  {
    label: '石',
    tile: 'stone',
    points: [1, 4, 3, 1],
    durability: [77, 112, 105, 91],
    ids: [
      Item.STONE_HELMET,
      Item.STONE_CHESTPLATE,
      Item.STONE_LEGGINGS,
      Item.STONE_BOOTS,
    ],
  },
  {
    label: '铁',
    tile: 'iron',
    points: [2, 6, 5, 2],
    durability: [165, 240, 225, 195],
    ids: [
      Item.IRON_HELMET,
      Item.IRON_CHESTPLATE,
      Item.IRON_LEGGINGS,
      Item.IRON_BOOTS,
    ],
  },
  {
    label: '钻石',
    tile: 'diamond',
    points: [3, 8, 6, 3],
    durability: [363, 528, 495, 429],
    ids: [
      Item.DIAMOND_HELMET,
      Item.DIAMOND_CHESTPLATE,
      Item.DIAMOND_LEGGINGS,
      Item.DIAMOND_BOOTS,
    ],
  },
] as const;

const ARMOR_DEFS: ItemDef[] = [];
for (const material of ARMOR_MATERIALS) {
  for (let index = 0; index < ARMOR_SLOTS.length; index += 1) {
    ARMOR_DEFS.push({
      id: material.ids[index],
      name: `${material.label}${ARMOR_SLOT_NAMES[ARMOR_SLOTS[index]]}`,
      tile: `${material.tile}_${ARMOR_SLOTS[index] === 'head' ? 'helmet' : ARMOR_SLOTS[index] === 'chest' ? 'chestplate' : ARMOR_SLOTS[index] === 'legs' ? 'leggings' : 'boots'}` as TileName,
      maxStack: 1,
      maxDurability: material.durability[index],
      repairMaterial: repairMaterialForTier(
        material.label === '木' ? 1 : material.label === '石' ? 2 : material.label === '铁' ? 3 : 4,
      ),
      armorSlot: ARMOR_SLOTS[index],
      armorPoints: material.points[index],
      alphaTexture: true,
      enchantable: true,
    });
  }
}

const NON_BLOCK_DEFS: readonly ItemDef[] = [
  {
    id: Item.STICK,
    name: '木棍',
    tile: 'stick',
    maxStack: MAX_STACK,
    alphaTexture: true,
  },
  {
    id: Item.APPLE,
    name: '苹果',
    tile: 'apple',
    maxStack: MAX_STACK,
    food: { hunger: 4, saturation: 2.4 },
    alphaTexture: true,
  },
  {
    id: Item.GOLDEN_APPLE,
    name: '金苹果',
    tile: 'golden_apple',
    maxStack: MAX_STACK,
    food: { hunger: 4, saturation: 9.6, heal: 4 },
    alphaTexture: true,
  },
  {
    id: Item.RAW_PORKCHOP,
    name: '生猪排',
    tile: 'raw_porkchop',
    maxStack: MAX_STACK,
    food: { hunger: 3, saturation: 1.8 },
    alphaTexture: true,
  },
  {
    id: Item.COOKED_PORKCHOP,
    name: '熟猪排',
    tile: 'cooked_porkchop',
    maxStack: MAX_STACK,
    food: { hunger: 8, saturation: 12.8 },
    alphaTexture: true,
  },
  {
    id: Item.ROTTEN_FLESH,
    name: '腐肉',
    tile: 'rotten_flesh',
    maxStack: MAX_STACK,
    food: { hunger: 4, saturation: 0.8 },
    alphaTexture: true,
  },
  {
    id: Item.GLASS_BOTTLE,
    name: '玻璃瓶',
    tile: 'glass_bottle',
    maxStack: MAX_STACK,
    alphaTexture: true,
  },
  {
    id: Item.BOOK,
    name: '书',
    tile: 'book',
    maxStack: MAX_STACK,
    alphaTexture: true,
  },
  {
    id: Item.WATER_BOTTLE,
    name: '水瓶',
    tile: 'water_bottle',
    maxStack: 1,
    alphaTexture: true,
  },
  {
    id: Item.POTION_HEALING,
    name: '治疗药水',
    tile: 'potion_healing',
    maxStack: 1,
    alphaTexture: true,
    drink: {
      heal: 4,
      returnItem: Item.GLASS_BOTTLE,
    },
  },
  {
    id: Item.POTION_GREATER_HEALING,
    name: '强效治疗药水',
    tile: 'potion_greater_healing',
    maxStack: 1,
    alphaTexture: true,
    drink: {
      heal: 8,
      returnItem: Item.GLASS_BOTTLE,
    },
  },
  {
    id: Item.POTION_SWIFTNESS,
    name: '迅捷药水',
    tile: 'potion_swiftness',
    maxStack: 1,
    alphaTexture: true,
    drink: {
      effects: [{ id: Effect.SPEED, duration: 60, amplifier: 0 }],
      returnItem: Item.GLASS_BOTTLE,
    },
  },
  {
    id: Item.POTION_STRENGTH,
    name: '力量药水',
    tile: 'potion_strength',
    maxStack: 1,
    alphaTexture: true,
    drink: {
      effects: [{ id: Effect.STRENGTH, duration: 60, amplifier: 0 }],
      returnItem: Item.GLASS_BOTTLE,
    },
  },
  {
    id: Item.POTION_POISON,
    name: '剧毒药水',
    tile: 'potion_poison',
    maxStack: 1,
    alphaTexture: true,
    drink: {
      effects: [{ id: Effect.POISON, duration: 20, amplifier: 0 }],
      returnItem: Item.GLASS_BOTTLE,
    },
  },
  {
    id: Item.POTION_RESISTANCE,
    name: '抗性药水',
    tile: 'potion_resistance',
    maxStack: 1,
    alphaTexture: true,
    drink: {
      effects: [{ id: Effect.RESISTANCE, duration: 60, amplifier: 0 }],
      returnItem: Item.GLASS_BOTTLE,
    },
  },
  {
    id: Item.COAL,
    name: '煤炭',
    tile: 'coal',
    maxStack: MAX_STACK,
    alphaTexture: true,
  },
  {
    id: Item.CHARCOAL,
    name: '木炭',
    tile: 'charcoal',
    maxStack: MAX_STACK,
    alphaTexture: true,
  },
  {
    id: Item.RAW_IRON,
    name: '粗铁',
    tile: 'raw_iron',
    maxStack: MAX_STACK,
    alphaTexture: true,
  },
  {
    id: Item.IRON_INGOT,
    name: '铁锭',
    tile: 'iron_ingot',
    maxStack: MAX_STACK,
    alphaTexture: true,
  },
  {
    id: Item.RAW_GOLD,
    name: '粗金',
    tile: 'raw_gold',
    maxStack: MAX_STACK,
    alphaTexture: true,
  },
  {
    id: Item.GOLD_INGOT,
    name: '金锭',
    tile: 'gold_ingot',
    maxStack: MAX_STACK,
    alphaTexture: true,
  },
  {
    id: Item.DIAMOND,
    name: '钻石',
    tile: 'diamond',
    maxStack: MAX_STACK,
    alphaTexture: true,
  },
  {
    id: Item.REDSTONE,
    name: '红石',
    tile: 'redstone',
    maxStack: MAX_STACK,
    alphaTexture: true,
  },
  {
    id: Item.LAPIS_LAZULI,
    name: '青金石',
    tile: 'lapis_lazuli',
    maxStack: MAX_STACK,
    alphaTexture: true,
  },
  ...TOOL_DEFS,
  ...ARMOR_DEFS,
];

const DEFS: readonly ItemDef[] = [
  ...ITEM_BLOCK_IDS.map((blockId) => {
    const block = getBlockDef(blockId);
    return {
      id: blockId,
      name: block.name,
      tile: TILE_OVERRIDES[blockId] ?? block.side,
      blockId,
      maxStack: MAX_STACK,
    };
  }),
  ...NON_BLOCK_DEFS,
];

export const ITEMS: ReadonlyMap<number, ItemDef> = new Map(
  DEFS.map((def) => [def.id, def]),
);

export function getItemDef(id: number): ItemDef | undefined {
  return ITEMS.get(id);
}

export function itemForBlock(blockId: number): ItemDef | undefined {
  return ITEMS.get(blockId);
}
