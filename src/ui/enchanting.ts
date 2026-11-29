import {
  ENCHANTMENT_DEFS,
  ENCHANTMENT_NAMES,
  areEnchantmentsIncompatible,
  formatEnchantments,
  getEnchantmentMaxLevel,
  getItemEnchantTargets,
  isEnchantmentApplicable,
  toRoman,
} from '../core/enchantments';
import type { EnchantmentId } from '../core/enchantments';
import type { Inventory, ItemStack } from '../core/inventory';
import { itemDisplayName } from '../core/inventory';
import { getItemDef, Item } from '../core/items';
import type { XpSystem } from '../core/xp';
import { tileIconUrl } from '../render/proceduralTiles';

export interface EnchantingUIOptions {
  onChange?: () => void;
}

interface EnchantOption {
  id: EnchantmentId;
  level: number;
  cost: number;
}

/** 附魔台：书架提供附魔能力，随机生成 3 个可应用附魔。 */
export class EnchantingUI {
  private readonly root: HTMLElement;
  private readonly card: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly itemEl: HTMLElement;
  private readonly optionsEl: HTMLElement;
  private opened = false;
  private power = 0;
  private options: EnchantOption[] = [];

  closeRequest?: () => void;

  constructor(
    container: HTMLElement,
    private readonly inventory: Inventory,
    private readonly xp: XpSystem,
    private readonly hooks: EnchantingUIOptions = {},
  ) {
    this.root = document.createElement('div');
    this.root.id = 'enchanting';
    this.root.className = 'hidden';

    this.card = document.createElement('div');
    this.card.className = 'enchant-card';
    this.titleEl = document.createElement('div');
    this.titleEl.className = 'enchant-title';
    this.titleEl.textContent = '附魔台';
    this.itemEl = document.createElement('div');
    this.itemEl.className = 'enchant-item';
    this.optionsEl = document.createElement('div');
    this.optionsEl.className = 'enchant-options';

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'inv-close';
    close.textContent = '关闭';
    close.addEventListener('click', () => this.closeRequest?.());

    this.card.append(this.titleEl, this.itemEl, this.optionsEl, close);
    this.root.appendChild(this.card);
    container.appendChild(this.root);
  }

  get isOpen(): boolean {
    return this.opened;
  }

  open(power = 0): void {
    this.opened = true;
    this.power = Math.max(0, Math.min(15, Math.floor(power)));
    this.root.classList.remove('hidden');
    this.reroll();
    this.render();
  }

  close(): void {
    this.opened = false;
    this.root.classList.add('hidden');
  }

  /** 背包变化后刷新显示，但不重新随机选项。 */
  refresh(): void {
    if (this.opened) this.render();
  }

  private levelCap(maxLevel: number): number {
    return Math.max(1, Math.min(maxLevel, 1 + Math.floor(this.power / 3)));
  }

  private isCompatible(stack: ItemStack, id: EnchantmentId): boolean {
    const existing = stack.enchantments;
    if (!existing) return true;
    return !Object.keys(existing).some(
      (key) =>
        key !== id &&
        areEnchantmentsIncompatible(id, key as EnchantmentId),
    );
  }

  private reroll(): void {
    const stack = this.inventory.getSelectedStack();
    const def = stack ? getItemDef(stack.itemId) : undefined;
    this.options = [];

    if (!stack || !def) return;
    const targets = getItemEnchantTargets(def.tool, def.armorSlot);
    if (targets.length === 0) return;

    const pool = (Object.keys(ENCHANTMENT_DEFS) as EnchantmentId[])
      .filter((id) => isEnchantmentApplicable(id, targets))
      .filter((id) => {
        const current = stack.enchantments?.[id] ?? 0;
        return current < getEnchantmentMaxLevel(id) && this.isCompatible(stack, id);
      });

    // 洗牌后取前 3 个，避免每次打开都是固定顺序。
    for (let index = pool.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [pool[index], pool[swap]] = [pool[swap], pool[index]];
    }

    // 同一批选项之间也不能互相冲突（例如时运与精准采集）。
    const picked: EnchantmentId[] = [];
    for (const id of pool) {
      if (picked.length >= 3) break;
      if (picked.some((other) => areEnchantmentsIncompatible(id, other))) continue;
      picked.push(id);
    }

    for (const id of picked) {
      const maxLevel = getEnchantmentMaxLevel(id);
      const cap = this.levelCap(maxLevel);
      const current = stack.enchantments?.[id] ?? 0;
      const level = Math.min(
        maxLevel,
        Math.max(current + 1, 1 + Math.floor(Math.random() * cap)),
      );
      this.options.push({
        id,
        level,
        cost: Math.min(3, level),
      });
    }
  }

  private render(): void {
    const stack = this.inventory.getSelectedStack();
    const def = stack ? getItemDef(stack.itemId) : undefined;
    this.optionsEl.replaceChildren();

    if (!stack || !def) {
      this.itemEl.textContent = '手持工具、剑或护甲后再打开附魔台';
      return;
    }

    const targets = getItemEnchantTargets(def.tool, def.armorSlot);
    if (targets.length === 0) {
      this.itemEl.textContent = `${itemDisplayName(stack)} 不能附魔`;
      return;
    }

    const enchantText = formatEnchantments(stack.enchantments);
    this.itemEl.replaceChildren();
    const image = document.createElement('img');
    image.src = tileIconUrl(def.tile);
    image.alt = def.name;
    image.draggable = false;
    if (stack.enchantments) image.classList.add('enchanted-icon');
    const text = document.createElement('span');
    text.textContent = `${itemDisplayName(stack)}${enchantText ? ` · ${enchantText}` : ' · 未附魔'}`;
    this.itemEl.append(image, text);

    const budget = document.createElement('div');
    budget.className = 'enchant-budget';
    budget.textContent = `等级 ${this.xp.level} · 经验 ${this.xp.xp}/${this.xp.xpToNext} · 青金石 ${this.inventory.countItem(Item.LAPIS_LAZULI)} · 书架 ${this.power}/15`;
    this.optionsEl.appendChild(budget);

    if (this.options.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'enchant-empty';
      empty.textContent =
        this.power < 15
          ? '提高附魔台周围的书架数量可以解锁更高等级附魔。'
          : '当前物品没有可再提升的附魔。';
      this.optionsEl.appendChild(empty);
      return;
    }

    for (const option of this.options) {
      this.addOption(stack, option);
    }
  }

  private addOption(stack: ItemStack, option: EnchantOption): void {
    const def = ENCHANTMENT_DEFS[option.id];
    const lapis = this.inventory.countItem(Item.LAPIS_LAZULI);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'enchant-option';
    button.disabled = this.xp.level < option.cost || lapis < option.cost;

    const title = document.createElement('span');
    title.className = 'enchant-option-title';
    title.textContent = `${ENCHANTMENT_NAMES[option.id]} ${toRoman(option.level)} · 消耗 ${option.cost} 级 + ${option.cost} 青金石`;
    const description = document.createElement('span');
    description.className = 'enchant-option-desc';
    description.textContent = def.description;
    button.append(title, description);

    if (!button.disabled) {
      button.addEventListener('click', () => {
        if (this.inventory.removeItem(Item.LAPIS_LAZULI, option.cost) === false) return;
        if (!this.xp.spendLevels(option.cost)) {
          this.inventory.add(Item.LAPIS_LAZULI, option.cost);
          return;
        }

        const nextStack: ItemStack = {
          ...stack,
          enchantments: {
            ...(stack.enchantments ?? {}),
            [option.id]: Math.max(
              stack.enchantments?.[option.id] ?? 0,
              option.level,
            ),
          },
        };
        if (!this.inventory.setSlot('hotbar', this.inventory.selected, nextStack)) {
          this.xp.add(option.cost);
          this.inventory.add(Item.LAPIS_LAZULI, option.cost);
          return;
        }

        this.hooks.onChange?.();
        this.reroll();
        this.render();
      });
    }
    this.optionsEl.appendChild(button);
  }
}
