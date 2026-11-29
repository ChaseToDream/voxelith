import { mergeEnchantments as mergeEnchantmentMaps } from './enchantments';
import type { ItemStack } from './inventory';
import { getItemDef } from './items';

export interface AnvilResult {
  result: ItemStack;
  cost: number;
  consumesMaterial: boolean;
}

const MAX_NAME_LENGTH = 32;

export function sanitizeAnvilName(value: string): string | undefined {
  const name = value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, MAX_NAME_LENGTH);
  return name.length > 0 ? name : undefined;
}

function copyStack(stack: ItemStack): ItemStack {
  return {
    ...stack,
    enchantments: stack.enchantments ? { ...stack.enchantments } : undefined,
  };
}

/**
 * 铁砧结果：
 * 1. 两个同类工具/护甲合并耐久与附魔；
 * 2. 目标 + 对应修理材料恢复 25% 耐久；
 * 3. 仅重命名。
 */
export function anvilResult(
  target: ItemStack | null,
  material: ItemStack | null,
  requestedName: string,
): AnvilResult | null {
  if (!target) return null;
  const targetDef = getItemDef(target.itemId);
  if (!targetDef) return null;

  const name = sanitizeAnvilName(requestedName);
  const nameChanged = name !== target.name;
  const baseCost = nameChanged ? 1 : 0;

  if (targetDef.maxDurability) {
    const max = targetDef.maxDurability;
    const targetDurability = target.durability ?? max;

    if (material && material.itemId === target.itemId) {
      const materialDurability = material.durability ?? max;
      const result = copyStack(target);
      result.durability = Math.min(
        max,
        Math.max(1, targetDurability + materialDurability + Math.floor(max * 0.12)),
      );
      result.enchantments = mergeEnchantmentMaps(
        target.enchantments,
        material.enchantments,
      );
      if (name) result.name = name;
      else delete result.name;
      return {
        result,
        cost: 3 + baseCost,
        consumesMaterial: true,
      };
    }

    if (
      material &&
      targetDef.repairMaterial !== undefined &&
      material.itemId === targetDef.repairMaterial
    ) {
      const result = copyStack(target);
      result.durability = Math.min(
        max,
        Math.max(1, targetDurability + Math.floor(max * 0.25)),
      );
      if (name) result.name = name;
      else delete result.name;
      return {
        result,
        cost: 1 + baseCost,
        consumesMaterial: true,
      };
    }
  }

  if (nameChanged) {
    const result = copyStack(target);
    if (name) result.name = name;
    else delete result.name;
    return {
      result,
      cost: baseCost,
      consumesMaterial: false,
    };
  }

  return null;
}

/** 铁砧输出是否允许放入背包（不做实际写入）。 */
export function canTakeAnvilResult(result: AnvilResult | null, xpLevel: number): boolean {
  return !!result && xpLevel >= result.cost;
}
