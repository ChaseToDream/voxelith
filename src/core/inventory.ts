import { Block } from './blocks';
import { sanitizeEnchantments } from './enchantments';
import type { EnchantmentId, Enchantments } from './enchantments';
import { ARMOR_SLOTS, getItemDef, Item } from './items';

export interface ItemStack {
  itemId: number;
  count: number;
  /** 剩余耐久；工具/护甲专用。 */
  durability?: number;
  /** 附魔等级表。 */
  enchantments?: Enchantments;
  /** 铁砧重命名后的自定义名称。 */
  name?: string;
}

export type SlotArea = 'main' | 'hotbar';

export interface SerializedInventory {
  selected: number;
  main: Array<ItemStack | null>;
  hotbar: Array<ItemStack | null>;
  /** 头盔、胸甲、护腿、靴子；旧存档缺省为空。 */
  armor: Array<ItemStack | null>;
}

export const MAIN_SIZE = 27;
export const HOTBAR_SIZE = 9;

/** 创建带默认耐久的物品堆；工具/护甲 count 固定为 1。 */
export function createItemStack(itemId: number, count = 1): ItemStack | null {
  const def = getItemDef(itemId);
  if (!def) return null;
  const amount = Math.min(Math.trunc(count), def.maxStack);
  if (amount <= 0) return null;
  const stack: ItemStack = { itemId, count: amount };
  if (def.maxDurability) stack.durability = def.maxDurability;
  return stack;
}

/** 物品显示名：自定义名称优先。 */
export function itemDisplayName(stack: ItemStack): string {
  if (stack.name) return stack.name;
  return getItemDef(stack.itemId)?.name ?? '未知物品';
}

/** 两个堆是否可合并：同物品、无耐久/附魔差异、且未达堆叠上限。 */
export function canMergeStacks(a: ItemStack, b: ItemStack): boolean {
  if (a.itemId !== b.itemId) return false;
  if (a.durability !== undefined || b.durability !== undefined) return false;
  if (a.enchantments || b.enchantments) return false;
  if (a.name || b.name) return false;
  const def = getItemDef(a.itemId);
  return !!def && a.count + b.count <= def.maxStack;
}

function copyStack(stack: ItemStack): ItemStack {
  const copy: ItemStack = { itemId: stack.itemId, count: stack.count };
  if (stack.durability !== undefined) copy.durability = stack.durability;
  if (stack.enchantments) copy.enchantments = { ...stack.enchantments };
  if (stack.name) copy.name = stack.name;
  return copy;
}

export function sanitizeItemStack(value: unknown): ItemStack | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (!Number.isInteger(record.itemId)) return null;
  if (!Number.isInteger(record.count)) return null;

  const itemId = record.itemId as number;
  const count = record.count as number;
  const def = getItemDef(itemId);
  if (!def) return null;
  if (count < 1 || count > def.maxStack) return null;

  const stack: ItemStack = { itemId, count };

  if (def.maxDurability) {
    if (count !== 1) return null;
    const raw = record.durability;
    const durability = Number.isInteger(raw)
      ? (raw as number)
      : def.maxDurability;
    if (durability <= 0) return null;
    stack.durability = Math.min(def.maxDurability, durability);
  }

  const enchantments = sanitizeEnchantments(record.enchantments);
  if (enchantments && def.enchantable) stack.enchantments = enchantments;

  if (typeof record.name === 'string') {
    const name = record.name.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 32);
    if (name) stack.name = name;
  }

  return stack;
}

export function sanitizeSlots(value: unknown, size: number): Array<ItemStack | null> {
  const slots = new Array<ItemStack | null>(size).fill(null);
  if (!Array.isArray(value)) return slots;
  const limit = Math.min(size, value.length);
  for (let index = 0; index < limit; index += 1) {
    slots[index] = sanitizeItemStack(value[index]);
  }
  return slots;
}

/** 校验并规范化存档中的背包数据；非法槽位一律清空。 */
export function sanitizeSerializedInventory(value: unknown): SerializedInventory {
  const record =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {};
  const selected = Number.isInteger(record.selected) ? (record.selected as number) : 0;
  const armor = sanitizeSlots(record.armor, ARMOR_SLOTS.length);
  for (let index = 0; index < armor.length; index += 1) {
    const stack = armor[index];
    const def = stack ? getItemDef(stack.itemId) : undefined;
    if (stack && def?.armorSlot !== ARMOR_SLOTS[index]) armor[index] = null;
  }

  return {
    selected: selected >= 0 && selected < HOTBAR_SIZE ? selected : 0,
    main: sanitizeSlots(record.main, MAIN_SIZE),
    hotbar: sanitizeSlots(record.hotbar, HOTBAR_SIZE),
    armor,
  };
}

export class Inventory {
  readonly main: Array<ItemStack | null> = new Array<ItemStack | null>(MAIN_SIZE).fill(
    null,
  );
  readonly hotbar: Array<ItemStack | null> = new Array<ItemStack | null>(
    HOTBAR_SIZE,
  ).fill(null);
  readonly armor: Array<ItemStack | null> = new Array<ItemStack | null>(
    ARMOR_SLOTS.length,
  ).fill(null);
  selected = 0;

  /** 新世界空手开局。 */
  static createEmpty(selected = 0): Inventory {
    const inventory = new Inventory();
    inventory.selected =
      Number.isInteger(selected) && selected >= 0 && selected < HOTBAR_SIZE
        ? selected
        : 0;
    return inventory;
  }

  /** 旧 v1 存档迁移用：保留原来的“每种方块 64 个”起步包。 */
  static createLegacyStarter(selected = 0): Inventory {
    const inventory = new Inventory();

    inventory.hotbar.forEach((_, index) => {
      inventory.hotbar[index] = { itemId: index + 1, count: 64 };
    });

    const extras: readonly number[] = [
      Block.GLASS,
      Block.WATER,
      Block.COBBLE,
      Block.PLANKS,
      Block.BRICK,
      Block.SAND,
      Block.DIRT,
      Block.STONE,
    ];
    extras.forEach((itemId, index) => {
      inventory.main[index] = { itemId, count: 64 };
    });
    inventory.main[extras.length] = { itemId: Item.APPLE, count: 8 };

    const clamped = Math.trunc(selected);
    inventory.selected =
      Number.isFinite(clamped) && clamped >= 0 && clamped < HOTBAR_SIZE
        ? clamped
        : 0;
    return inventory;
  }

  getSelectedStack(): ItemStack | null {
    return this.hotbar[this.selected] ?? null;
  }

  getArmorSlot(index: number): ItemStack | null {
    return this.armor[index] ?? null;
  }

  /** 只允许对应部位且堆叠为 1 的护甲放入。 */
  setArmorSlot(index: number, stack: ItemStack | null): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= this.armor.length) {
      return false;
    }
    if (stack === null) {
      this.armor[index] = null;
      return true;
    }

    const clean = sanitizeItemStack(stack);
    if (!clean) return false;
    const def = getItemDef(clean.itemId);
    if (def?.armorSlot !== ARMOR_SLOTS[index]) return false;
    this.armor[index] = clean;
    return true;
  }

  /** 已装备护甲提供的总护甲点数。 */
  getArmorPoints(): number {
    let points = 0;
    for (let index = 0; index < this.armor.length; index += 1) {
      const stack = this.armor[index];
      const def = stack ? getItemDef(stack.itemId) : undefined;
      if (def?.armorSlot === ARMOR_SLOTS[index]) points += def.armorPoints ?? 0;
    }
    return points;
  }

  /** 护甲上某种附魔的最高等级。 */
  getArmorEnchantmentLevel(id: EnchantmentId): number {
    let level = 0;
    for (const stack of this.armor) {
      if (!stack?.enchantments) continue;
      level = Math.max(level, stack.enchantments[id] ?? 0);
    }
    return level;
  }

  /** 手持物品上某种附魔的等级。 */
  getSelectedEnchantmentLevel(id: EnchantmentId): number {
    return this.getSelectedStack()?.enchantments?.[id] ?? 0;
  }

  getProtectionLevel(): number {
    return this.getArmorEnchantmentLevel('protection');
  }

  getRespirationLevel(): number {
    return this.getArmorEnchantmentLevel('respiration');
  }

  getFeatherFallingLevel(): number {
    return this.getArmorEnchantmentLevel('feather_falling');
  }

  getAquaAffinityLevel(): number {
    return this.getArmorEnchantmentLevel('aqua_affinity');
  }

  getThornsLevel(): number {
    return this.getArmorEnchantmentLevel('thorns');
  }

  getSlot(area: SlotArea, index: number): ItemStack | null {
    return this.slots(area)[index] ?? null;
  }

  setSlot(area: SlotArea, index: number, stack: ItemStack | null): boolean {
    const slots = this.slots(area);
    if (!Number.isInteger(index) || index < 0 || index >= slots.length) return false;

    if (stack === null) {
      slots[index] = null;
      return true;
    }

    const clean = sanitizeItemStack(stack);
    if (!clean) return false;
    slots[index] = clean;
    return true;
  }

  /** 加入物品，返回放不下的剩余数量。优先合并快捷栏，再填主背包。 */
  add(itemId: number, count: number): number {
    if (!Number.isInteger(count) || count <= 0) return count;
    const def = getItemDef(itemId);
    if (!def) return count;

    let remaining = count;
    const areas: readonly SlotArea[] = ['hotbar', 'main'];

    for (const area of areas) {
      const slots = this.slots(area);
      for (const stack of slots) {
        if (remaining <= 0) return 0;
        if (!stack || stack.itemId !== itemId) continue;
        if (stack.durability !== undefined || stack.enchantments || stack.name) continue;
        const space = def.maxStack - stack.count;
        if (space <= 0) continue;
        const moved = Math.min(space, remaining);
        stack.count += moved;
        remaining -= moved;
      }

      for (let index = 0; index < slots.length && remaining > 0; index += 1) {
        if (slots[index]) continue;
        const moved = Math.min(def.maxStack, remaining);
        const stack = createItemStack(itemId, moved);
        if (!stack) return remaining;
        slots[index] = stack;
        remaining -= moved;
      }
    }

    return remaining;
  }

  /** 放入一个带耐久/附魔的堆；工具与护甲占用一个空槽。返回放不下的数量。 */
  addStack(stack: ItemStack): number {
    const clean = sanitizeItemStack(stack);
    if (!clean) return stack.count;

    const def = getItemDef(clean.itemId);
    if (!def) return clean.count;

    if (def.maxDurability) {
      for (const area of ['hotbar', 'main'] as const) {
        const slots = this.slots(area);
        for (let index = 0; index < slots.length; index += 1) {
          if (slots[index]) continue;
          slots[index] = clean;
          return 0;
        }
      }
      return clean.count;
    }

    if (clean.name || clean.enchantments) {
      for (const area of ['hotbar', 'main'] as const) {
        const slots = this.slots(area);
        for (let index = 0; index < slots.length; index += 1) {
          if (slots[index]) continue;
          slots[index] = { ...clean };
          return 0;
        }
      }
      return clean.count;
    }

    return this.add(clean.itemId, clean.count);
  }

  consumeSelected(count = 1): boolean {
    if (!Number.isInteger(count) || count <= 0) return false;
    const stack = this.getSelectedStack();
    if (!stack || stack.count < count) return false;

    stack.count -= count;
    if (stack.count <= 0) this.hotbar[this.selected] = null;
    return true;
  }

  /** 统计背包（快捷栏 + 主背包）中某物品的总数量。 */
  countItem(itemId: number): number {
    let total = 0;
    for (const stack of this.hotbar) if (stack?.itemId === itemId) total += stack.count;
    for (const stack of this.main) if (stack?.itemId === itemId) total += stack.count;
    return total;
  }

  /** 从背包扣除物品；数量不足时不修改并返回 false。 */
  removeItem(itemId: number, count: number): boolean {
    if (!Number.isInteger(count) || count <= 0) return false;
    if (this.countItem(itemId) < count) return false;

    let remaining = count;
    for (const slots of [this.hotbar, this.main]) {
      for (let index = 0; index < slots.length && remaining > 0; index += 1) {
        const stack = slots[index];
        if (!stack || stack.itemId !== itemId) continue;
        const taken = Math.min(stack.count, remaining);
        stack.count -= taken;
        remaining -= taken;
        if (stack.count <= 0) slots[index] = null;
      }
    }
    return remaining === 0;
  }

  /** 是否还能放入指定物品（至少 count 个）。 */
  hasSpaceFor(itemId: number, count = 1): boolean {
    const def = getItemDef(itemId);
    if (!def || !Number.isInteger(count) || count <= 0) return false;

    let space = 0;
    for (const stack of this.hotbar) {
      space += stack ? (stack.itemId === itemId && stack.durability === undefined && !stack.enchantments && !stack.name ? def.maxStack - stack.count : 0) : def.maxStack;
      if (space >= count) return true;
    }
    for (const stack of this.main) {
      space += stack ? (stack.itemId === itemId && stack.durability === undefined && !stack.enchantments && !stack.name ? def.maxStack - stack.count : 0) : def.maxStack;
      if (space >= count) return true;
    }
    return space >= count;
  }

  /** 整组移动；可合并时合并，否则交换（同物品不同耐久也会交换）。 */
  moveStack(
    fromArea: SlotArea,
    fromIndex: number,
    toArea: SlotArea,
    toIndex: number,
  ): boolean {
    if (fromArea === toArea && fromIndex === toIndex) return false;

    const fromSlots = this.slots(fromArea);
    const toSlots = this.slots(toArea);
    if (!this.inRange(fromSlots, fromIndex) || !this.inRange(toSlots, toIndex)) {
      return false;
    }

    const source = fromSlots[fromIndex];
    if (!source) return false;

    const target = toSlots[toIndex];
    if (!target) {
      toSlots[toIndex] = source;
      fromSlots[fromIndex] = null;
      return true;
    }

    if (canMergeStacks(source, target)) {
      const moved = Math.min(target.count + source.count, getItemDef(source.itemId)?.maxStack ?? target.count) - target.count;
      if (moved <= 0) return false;
      target.count += moved;
      source.count -= moved;
      if (source.count <= 0) fromSlots[fromIndex] = null;
      return true;
    }

    toSlots[toIndex] = source;
    fromSlots[fromIndex] = target;
    return true;
  }

  /** Shift 点击：主背包与快捷栏互移，先合并再找空位。 */
  quickMove(fromArea: SlotArea, fromIndex: number): boolean {
    const fromSlots = this.slots(fromArea);
    if (!this.inRange(fromSlots, fromIndex)) return false;

    const source = fromSlots[fromIndex];
    if (!source) return false;

    const def = getItemDef(source.itemId);
    if (!def) return false;

    const targetSlots = fromArea === 'main' ? this.hotbar : this.main;

    if (source.durability === undefined && !source.enchantments) {
      for (const stack of targetSlots) {
        if (source.count <= 0) break;
        if (!stack || stack.itemId !== source.itemId) continue;
        if (stack.durability !== undefined || stack.enchantments || stack.name) continue;
        const space = def.maxStack - stack.count;
        if (space <= 0) continue;
        const moved = Math.min(space, source.count);
        stack.count += moved;
        source.count -= moved;
      }
    }

    if (source.count <= 0) {
      fromSlots[fromIndex] = null;
      return true;
    }

    for (let index = 0; index < targetSlots.length; index += 1) {
      if (targetSlots[index]) continue;
      targetSlots[index] = source;
      fromSlots[fromIndex] = null;
      return true;
    }

    return false;
  }

  /** 扣减工具/护甲耐久；返回是否损坏。 */
  damageTool(area: SlotArea, index: number, amount = 1): boolean {
    const slots = this.slots(area);
    const stack = slots[index];
    if (!stack || stack.durability === undefined || amount <= 0) return false;

    const unbreaking = stack.enchantments?.unbreaking ?? 0;
    if (unbreaking > 0 && Math.random() < unbreaking / (unbreaking + 1)) return false;

    stack.durability -= amount;
    if (stack.durability <= 0) {
      slots[index] = null;
      return true;
    }
    return false;
  }

  damageSelectedTool(amount = 1): boolean {
    return this.damageTool('hotbar', this.selected, amount);
  }

  /** 死亡/重置时清空所有物品（含护甲）。 */
  clearItems(): void {
    this.main.fill(null);
    this.hotbar.fill(null);
    this.armor.fill(null);
  }

  serialize(): SerializedInventory {
    const clone = (slots: Array<ItemStack | null>): Array<ItemStack | null> =>
      slots.map((stack) => (stack ? copyStack(stack) : null));

    return {
      selected: this.selected,
      main: clone(this.main),
      hotbar: clone(this.hotbar),
      armor: clone(this.armor),
    };
  }

  /** 接受未知结构，非法槽位清空；返回是否读到了对象结构。 */
  deserialize(value: unknown): boolean {
    if (typeof value !== 'object' || value === null) return false;

    const data = sanitizeSerializedInventory(value);
    this.main.splice(0, MAIN_SIZE, ...data.main);
    this.hotbar.splice(0, HOTBAR_SIZE, ...data.hotbar);
    this.armor.splice(0, ARMOR_SLOTS.length, ...data.armor);
    this.selected = data.selected;
    return true;
  }

  private slots(area: SlotArea): Array<ItemStack | null> {
    return area === 'hotbar' ? this.hotbar : this.main;
  }

  private inRange(slots: readonly unknown[], index: number): boolean {
    return Number.isInteger(index) && index >= 0 && index < slots.length;
  }
}
