import type { Inventory, ItemStack } from '../core/inventory';
import { itemDisplayName } from '../core/inventory';
import { formatEnchantments } from '../core/enchantments';
import { getItemDef } from '../core/items';
import { tileIconUrl } from '../render/proceduralTiles';

export interface HotbarOptions {
  /** 背包打开时返回 false，屏蔽数字键与滚轮选槽。 */
  canSelect?: () => boolean;
  onChange?: (index: number) => void;
}

/** 9 格快捷栏：从 Inventory 渲染，数字键与滚轮切换选中槽。 */
export class Hotbar {
  private readonly label: HTMLElement;
  private readonly root: HTMLElement;
  private readonly slots: HTMLElement[] = [];

  constructor(
    container: HTMLElement,
    private readonly inventory: Inventory,
    private readonly options: HotbarOptions = {},
  ) {
    this.label = document.createElement('div');
    this.label.className = 'hotbar-label';

    this.root = document.createElement('div');
    this.root.className = 'hotbar';

    for (let index = 0; index < inventory.hotbar.length; index += 1) {
      const slot = document.createElement('div');
      slot.className = 'hotbar-slot';
      this.slots.push(slot);
      this.root.appendChild(slot);
    }

    container.append(this.label, this.root);
    this.refresh();

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  get selectedIndex(): number {
    return this.inventory.selected;
  }

  get selectedStack(): ItemStack | null {
    return this.inventory.getSelectedStack();
  }

  get selectedName(): string {
    const stack = this.selectedStack;
    if (!stack) return '空手';
    return itemDisplayName(stack);
  }

  setIndex(index: number, notify = true): void {
    const count = this.inventory.hotbar.length;
    const next = ((index % count) + count) % count;
    this.inventory.selected = next;
    this.refresh();
    if (notify) this.options.onChange?.(next);
  }

  /** 背包变化后重绘图标、数量与选中态。 */
  refresh(): void {
    this.slots.forEach((slotEl, index) => {
      const stack = this.inventory.hotbar[index];
      slotEl.classList.toggle('selected', index === this.inventory.selected);
      slotEl.classList.toggle('enchanted', !!stack?.enchantments);
      slotEl.replaceChildren();

      const number = document.createElement('span');
      number.className = 'hotbar-num';
      number.textContent = String(index + 1);
      slotEl.appendChild(number);

      const def = stack ? getItemDef(stack.itemId) : undefined;
      if (stack && def) {
        const image = document.createElement('img');
        image.src = tileIconUrl(def.tile);
        image.alt = def.name;
        image.draggable = false;
        slotEl.appendChild(image);

        const count = document.createElement('span');
        count.className = 'slot-count';
        count.textContent = String(stack.count);
        slotEl.appendChild(count);

        if (stack.durability !== undefined && def.maxDurability) {
          const bar = document.createElement('div');
          bar.className = 'durability-bar';
          const fill = document.createElement('i');
          fill.style.width = `${Math.max(0, Math.min(1, stack.durability / def.maxDurability)) * 100}%`;
          if (stack.durability / def.maxDurability < 0.25) fill.classList.add('low');
          bar.appendChild(fill);
          slotEl.appendChild(bar);
        }

        const enchantments = formatEnchantments(stack.enchantments);
        const durabilityText =
          stack.durability !== undefined && def.maxDurability
            ? ` · 耐久 ${stack.durability}/${def.maxDurability}`
            : '';
        slotEl.title = `${itemDisplayName(stack)}${stack.count > 1 ? ` ×${stack.count}` : ''}${durabilityText}${enchantments ? ` · ${enchantments}` : ''}`;
      } else {
        slotEl.title = '空槽';
      }
    });

    this.label.textContent = this.selectedName;
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.options.canSelect && !this.options.canSelect()) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }

    if (event.code.startsWith('Digit')) {
      const digit = Number(event.code.slice(5));
      if (digit >= 1 && digit <= this.inventory.hotbar.length) {
        this.setIndex(digit - 1);
      }
    }
  };

  private readonly handleWheel = (event: WheelEvent): void => {
    if (event.deltaY === 0) return;
    if (this.options.canSelect && !this.options.canSelect()) return;
    event.preventDefault();
    this.setIndex(this.selectedIndex + (event.deltaY > 0 ? 1 : -1));
  };
}
