/** 简单附魔表：只保留与现有玩法直接相关的四种。 */
export const Enchantment = {
  EFFICIENCY: 'efficiency',
  SHARPNESS: 'sharpness',
  PROTECTION: 'protection',
  UNBREAKING: 'unbreaking',
} as const;

export type EnchantmentId = (typeof Enchantment)[keyof typeof Enchantment];

export const ENCHANTMENT_NAMES: Readonly<Record<EnchantmentId, string>> = {
  efficiency: '效率',
  sharpness: '锋利',
  protection: '保护',
  unbreaking: '耐久',
};

export const ENCHANTMENT_MAX_LEVEL = 3;

export type Enchantments = Partial<Record<EnchantmentId, number>>;

export function sanitizeEnchantments(value: unknown): Enchantments | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }

  const result: Enchantments = {};
  let count = 0;
  for (const [key, level] of Object.entries(value)) {
    if (key !== Enchantment.EFFICIENCY && key !== Enchantment.SHARPNESS) {
      if (key !== Enchantment.PROTECTION && key !== Enchantment.UNBREAKING) continue;
    }
    if (!Number.isInteger(level) || level < 1 || level > ENCHANTMENT_MAX_LEVEL) continue;
    result[key as EnchantmentId] = level as number;
    count += 1;
  }
  return count > 0 ? result : undefined;
}

export function formatEnchantments(value: Enchantments | undefined): string {
  if (!value) return '';
  return Object.entries(value)
    .map(([id, level]) => `${ENCHANTMENT_NAMES[id as EnchantmentId]} ${toRoman(level as number)}`)
    .join(' · ');
}

function toRoman(level: number): string {
  return level === 1 ? 'I' : level === 2 ? 'II' : 'III';
}
