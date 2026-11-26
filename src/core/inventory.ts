import { Block } from './blocks';
import { ARMOR_SLOTS, getItemDef, Item } from './items';

export interface ItemStack {
  itemId: number;
  count: number;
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

function sanitizeStack(value: unknown): ItemStack | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (!Number.isInteger(record.itemId)) return null;
  if (!Number.isInteger(record.count)) return null;

  const itemId = record.itemId as number;
  const count = record.count as number;
  const def = getItemDef(itemId);
  if (!def) return null;
  if (count < 1 || count > def.maxStack) return null;
  return { itemId, count };
}

export function sanitizeSlots(value: unknown, size: number): Array<ItemStack | null> {
  const slots = new Array<ItemStack | null>(size).fill(null);
  if (!Array.isArray(value)) return slots;
  const limit = Math.min(size, value.length);
  for (let index = 0; index < limit; index += 1) {
    slots[index] = sanitizeStack(value[index]);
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

  /** 起步背包：快捷栏 9 种方块各 64，主背包额外 8 种建筑方块与苹果。 */
  static createStarter(selected = 0): Inventory {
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

    const clean = sanitizeStack(stack);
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

    const clean = sanitizeStack(stack);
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
        const space = def.maxStack - stack.count;
        if (space <= 0) continue;
        const moved = Math.min(space, remaining);
        stack.count += moved;
        remaining -= moved;
      }

      for (let index = 0; index < slots.length && remaining > 0; index += 1) {
        if (slots[index]) continue;
        const moved = Math.min(def.maxStack, remaining);
        slots[index] = { itemId, count: moved };
        remaining -= moved;
      }
    }

    return remaining;
  }

  consumeSelected(count = 1): boolean {
    if (!Number.isInteger(count) || count <= 0) return false;
    const stack = this.getSelectedStack();
    if (!stack || stack.count < count) return false;

    stack.count -= count;
    if (stack.count <= 0) this.hotbar[this.selected] = null;
    return true;
  }

  /** 是否还能放入指定物品（至少 count 个）。 */
  hasSpaceFor(itemId: number, count = 1): boolean {
    const def = getItemDef(itemId);
    if (!def || !Number.isInteger(count) || count <= 0) return false;

    let space = 0;
    for (const stack of this.hotbar) {
      space += stack ? (stack.itemId === itemId ? def.maxStack - stack.count : 0) : def.maxStack;
      if (space >= count) return true;
    }
    for (const stack of this.main) {
      space += stack ? (stack.itemId === itemId ? def.maxStack - stack.count : 0) : def.maxStack;
      if (space >= count) return true;
    }
    return space >= count;
  }

  /** 整组移动；同物品优先合并到上限，异物品交换。 */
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

    if (target.itemId === source.itemId) {
      const def = getItemDef(source.itemId);
      if (!def) return false;
      const space = def.maxStack - target.count;
      if (space <= 0) return false;

      const moved = Math.min(space, source.count);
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

    for (const stack of targetSlots) {
      if (source.count <= 0) break;
      if (!stack || stack.itemId !== source.itemId) continue;
      const space = def.maxStack - stack.count;
      if (space <= 0) continue;
      const moved = Math.min(space, source.count);
      stack.count += moved;
      source.count -= moved;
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

  serialize(): SerializedInventory {
    const clone = (slots: Array<ItemStack | null>): Array<ItemStack | null> =>
      slots.map((stack) =>
        stack ? { itemId: stack.itemId, count: stack.count } : null,
      );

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
