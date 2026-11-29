/** 附魔表：覆盖工具、剑、护甲三类可实际生效的附魔。 */
export const Enchantment = {
  EFFICIENCY: 'efficiency',
  FORTUNE: 'fortune',
  SILK_TOUCH: 'silk_touch',
  UNBREAKING: 'unbreaking',
  SHARPNESS: 'sharpness',
  LOOTING: 'looting',
  KNOCKBACK: 'knockback',
  PROTECTION: 'protection',
  FEATHER_FALLING: 'feather_falling',
  RESPIRATION: 'respiration',
  AQUA_AFFINITY: 'aqua_affinity',
  THORNS: 'thorns',
} as const;

export type EnchantmentId = (typeof Enchantment)[keyof typeof Enchantment];

export type EnchantTarget = 'tool' | 'sword' | 'armor' | 'helmet' | 'chest' | 'legs' | 'boots';

export interface EnchantmentDef {
  id: EnchantmentId;
  name: string;
  maxLevel: number;
  targets: readonly EnchantTarget[];
  incompatible?: readonly EnchantmentId[];
  description: string;
}

export const ENCHANTMENT_DEFS: Readonly<Record<EnchantmentId, EnchantmentDef>> = {
  efficiency: {
    id: Enchantment.EFFICIENCY,
    name: '效率',
    maxLevel: 5,
    targets: ['tool'],
    description: '提高镐/斧/锹的挖掘速度。',
  },
  fortune: {
    id: Enchantment.FORTUNE,
    name: '时运',
    maxLevel: 3,
    targets: ['tool'],
    incompatible: [Enchantment.SILK_TOUCH],
    description: '矿石有概率额外掉落。',
  },
  silk_touch: {
    id: Enchantment.SILK_TOUCH,
    name: '精准采集',
    maxLevel: 1,
    targets: ['tool'],
    incompatible: [Enchantment.FORTUNE],
    description: '直接掉落方块本身，而不是其产物。',
  },
  unbreaking: {
    id: Enchantment.UNBREAKING,
    name: '耐久',
    maxLevel: 3,
    targets: ['tool', 'sword', 'armor'],
    description: '有概率不消耗耐久。',
  },
  sharpness: {
    id: Enchantment.SHARPNESS,
    name: '锋利',
    maxLevel: 5,
    targets: ['sword'],
    description: '提高剑的攻击伤害。',
  },
  looting: {
    id: Enchantment.LOOTING,
    name: '抢夺',
    maxLevel: 3,
    targets: ['sword'],
    description: '提高生物掉落数量。',
  },
  knockback: {
    id: Enchantment.KNOCKBACK,
    name: '击退',
    maxLevel: 2,
    targets: ['sword'],
    description: '攻击时造成更强击退。',
  },
  protection: {
    id: Enchantment.PROTECTION,
    name: '保护',
    maxLevel: 4,
    targets: ['armor'],
    description: '每级减少 4% 受到的伤害。',
  },
  feather_falling: {
    id: Enchantment.FEATHER_FALLING,
    name: '摔落保护',
    maxLevel: 4,
    targets: ['boots'],
    description: '减少摔落伤害。',
  },
  respiration: {
    id: Enchantment.RESPIRATION,
    name: '水下呼吸',
    maxLevel: 3,
    targets: ['helmet'],
    description: '延长水下氧气持续时间。',
  },
  aqua_affinity: {
    id: Enchantment.AQUA_AFFINITY,
    name: '水下速掘',
    maxLevel: 1,
    targets: ['helmet'],
    description: '消除水下挖掘减速。',
  },
  thorns: {
    id: Enchantment.THORNS,
    name: '荆棘',
    maxLevel: 3,
    targets: ['armor'],
    description: '被攻击时反弹伤害。',
  },
};

export const ENCHANTMENT_NAMES: Readonly<Record<EnchantmentId, string>> = Object.fromEntries(
  Object.values(ENCHANTMENT_DEFS).map((def) => [def.id, def.name]),
) as Readonly<Record<EnchantmentId, string>>;

export type Enchantments = Partial<Record<EnchantmentId, number>>;

export const ENCHANTMENT_ORDER: readonly EnchantmentId[] = Object.keys(
  ENCHANTMENT_DEFS,
) as EnchantmentId[];

export function isEnchantmentId(value: unknown): value is EnchantmentId {
  return typeof value === 'string' && value in ENCHANTMENT_DEFS;
}

export function getEnchantmentDef(id: EnchantmentId): EnchantmentDef {
  return ENCHANTMENT_DEFS[id];
}

export function getEnchantmentMaxLevel(id: EnchantmentId): number {
  return ENCHANTMENT_DEFS[id].maxLevel;
}

/** 物品可接受的附魔目标类型。 */
export function getItemEnchantTargets(
  tool: { type: 'pickaxe' | 'axe' | 'shovel' | 'sword' } | undefined,
  armorSlot: 'head' | 'chest' | 'legs' | 'feet' | undefined,
): EnchantTarget[] {
  if (armorSlot) {
    const slotTarget: EnchantTarget =
      armorSlot === 'head'
        ? 'helmet'
        : armorSlot === 'chest'
          ? 'chest'
          : armorSlot === 'legs'
            ? 'legs'
            : 'boots';
    return ['armor', slotTarget];
  }
  if (tool?.type === 'sword') return ['sword'];
  if (tool) return ['tool'];
  return [];
}

export function isEnchantmentApplicable(
  id: EnchantmentId,
  targets: readonly EnchantTarget[],
): boolean {
  const def = ENCHANTMENT_DEFS[id];
  return def.targets.some((target) => targets.includes(target));
}

export function areEnchantmentsIncompatible(
  a: EnchantmentId,
  b: EnchantmentId,
): boolean {
  return (
    ENCHANTMENT_DEFS[a].incompatible?.includes(b) === true ||
    ENCHANTMENT_DEFS[b].incompatible?.includes(a) === true
  );
}

export function currentEnchantmentLevel(
  enchantments: Enchantments | undefined,
  id: EnchantmentId,
): number {
  return enchantments?.[id] ?? 0;
}

/** 校验并去掉非法/冲突/超上限的附魔；冲突时保留等级更高的。 */
export function sanitizeEnchantments(value: unknown): Enchantments | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }

  const entries = Object.entries(value)
    .filter(
      ([key, level]) =>
        isEnchantmentId(key) && Number.isInteger(level) && (level as number) >= 1,
    )
    .map(([key, level]) => ({
      id: key as EnchantmentId,
      level: Math.min(getEnchantmentMaxLevel(key as EnchantmentId), level as number),
    }))
    .sort((a, b) => b.level - a.level);

  const result: Enchantments = {};
  for (const entry of entries) {
    if (
      Object.keys(result).some((existing) =>
        areEnchantmentsIncompatible(entry.id, existing as EnchantmentId),
      )
    ) {
      continue;
    }
    const current = result[entry.id] ?? 0;
    result[entry.id] = Math.max(current, entry.level);
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** 合并两组附魔：同种附魔升级一级，冲突时保留较高等级。 */
export function mergeEnchantments(
  a: Enchantments | undefined,
  b: Enchantments | undefined,
): Enchantments | undefined {
  const combined: Enchantments = { ...(a ?? {}) };
  for (const id of ENCHANTMENT_ORDER) {
    const left = combined[id] ?? 0;
    const right = b?.[id] ?? 0;
    if (left > 0 && right > 0) {
      combined[id] = Math.min(getEnchantmentMaxLevel(id), Math.max(left, right) + 1);
    } else if (right > 0) {
      combined[id] = right;
    }
  }
  return sanitizeEnchantments(combined);
}

export function formatEnchantments(value: Enchantments | undefined): string {
  if (!value) return '';
  return ENCHANTMENT_ORDER.filter((id) => (value[id] ?? 0) > 0)
    .map((id) => `${ENCHANTMENT_NAMES[id]} ${toRoman(value[id] as number)}`)
    .join(' · ');
}

export function toRoman(level: number): string {
  const table: ReadonlyArray<readonly [number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let remaining = Math.max(1, Math.floor(level));
  let result = '';
  for (const [value, symbol] of table) {
    while (remaining >= value) {
      result += symbol;
      remaining -= value;
    }
  }
  return result;
}
