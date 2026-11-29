import {
  ENCHANTMENT_MAX_LEVEL,
  ENCHANTMENT_NAMES,
  Enchantment,
  formatEnchantments,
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

function roman(level: number): string {
  return level === 1 ? 'I' : level === 2 ? 'II' : 'III';
}

/** 简单附魔台：消耗等级为手持工具/护甲添加或升级附魔。 */
export class EnchantingUI {
  private readonly root: HTMLElement;
  private readonly card: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly itemEl: HTMLElement;
  private readonly optionsEl: HTMLElement;
  private opened = false;

  closeRequest?: () => void;

  constructor(
    container: HTMLElement,
    private readonly inventory: Inventory,
    private readonly xp: XpSystem,
    private readonly options: EnchantingUIOptions = {},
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

  open(): void {
    this.opened = true;
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.opened = false;
    this.root.classList.add('hidden');
  }

  refresh(): void {
    if (this.opened) this.render();
  }

  private primaryEnchantment(stack: ItemStack): EnchantmentId | null {
    const def = getItemDef(stack.itemId);
    if (!def?.enchantable) return null;
    if (def.tool?.type === 'sword') return Enchantment.SHARPNESS;
    if (def.tool) return Enchantment.EFFICIENCY;
    if (def.armorSlot) return Enchantment.PROTECTION;
    return null;
  }

  private render(): void {
    const stack = this.inventory.getSelectedStack();
    const def = stack ? getItemDef(stack.itemId) : undefined;
    this.optionsEl.replaceChildren();

    if (!stack || !def) {
      this.itemEl.textContent = '手持工具或护甲后再打开附魔台';
      return;
    }

    const primary = this.primaryEnchantment(stack);
    if (!primary) {
      this.itemEl.textContent = `${def.name} 不能附魔`;
      return;
    }

    const enchantText = formatEnchantments(stack.enchantments);
    this.itemEl.replaceChildren();
    const image = document.createElement('img');
    image.src = tileIconUrl(def.tile);
    image.alt = def.name;
    image.draggable = false;
    const text = document.createElement('span');
    text.textContent = `${itemDisplayName(stack)}${enchantText ? ` · ${enchantText}` : ' · 未附魔'}`;
    this.itemEl.append(image, text);

    const budget = document.createElement('div');
    budget.className = 'enchant-budget';
    budget.textContent = `等级 ${this.xp.level} · 经验 ${this.xp.xp}/${this.xp.xpToNext} · 青金石 ${this.inventory.countItem(Item.LAPIS_LAZULI)}`;
    this.optionsEl.appendChild(budget);

    this.addOption(stack, primary);
    if (primary !== Enchantment.UNBREAKING) {
      this.addOption(stack, Enchantment.UNBREAKING);
    }
  }

  private addOption(stack: ItemStack, id: EnchantmentId): void {
    const current = stack.enchantments?.[id] ?? 0;
    const next = current + 1;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'enchant-option';
    const maxed = next > ENCHANTMENT_MAX_LEVEL;
    const cost = Math.min(ENCHANTMENT_MAX_LEVEL, next);
    const lapis = this.inventory.countItem(Item.LAPIS_LAZULI);
    button.disabled = maxed || this.xp.level < cost || lapis < cost;
    button.textContent = maxed
      ? `${ENCHANTMENT_NAMES[id]} 已达上限`
      : `${ENCHANTMENT_NAMES[id]} ${roman(next)} · 消耗 ${cost} 级 + ${cost} 青金石`;
    if (!maxed && this.xp.level >= cost && lapis >= cost) {
      button.addEventListener('click', () => {
        if (!this.inventory.removeItem(Item.LAPIS_LAZULI, cost)) return;
        if (!this.xp.spendLevels(cost)) {
          this.inventory.add(Item.LAPIS_LAZULI, cost);
          return;
        }
        const nextStack: ItemStack = {
          ...stack,
          enchantments: { ...(stack.enchantments ?? {}), [id]: next },
        };
        if (!this.inventory.setSlot('hotbar', this.inventory.selected, nextStack)) {
          this.xp.add(cost);
          this.inventory.add(Item.LAPIS_LAZULI, cost);
          return;
        }
        this.options.onChange?.();
        this.render();
      });
    }
    this.optionsEl.appendChild(button);
  }
}
