import type { Inventory, ItemStack, SlotArea } from '../core/inventory';
import { getItemDef } from '../core/items';

export interface InventoryUIOptions {
  onChange?: () => void;
}

function createDiv(className: string): HTMLDivElement {
  const element = document.createElement('div');
  element.className = className;
  return element;
}

/**
 * 27 + 9 格背包界面：点击拿起/放下整组，Shift 点击在快捷栏与主背包间快速移动。
 * 光标持有堆只存在于内存，关闭后尝试放回，放不下的部分不写入存档。
 */
export class InventoryUI {
  private readonly root: HTMLElement;
  private readonly cursorEl: HTMLElement;
  private readonly cursorImage: HTMLImageElement;
  private readonly cursorCount: HTMLElement;
  private readonly slotEls = new Map<string, HTMLElement>();
  private cursor: ItemStack | null = null;
  private opened = false;
  private mouseX = 0;
  private mouseY = 0;

  constructor(
    container: HTMLElement,
    private readonly inventory: Inventory,
    private readonly options: InventoryUIOptions = {},
  ) {
    this.root = createDiv('inventory hidden');
    this.root.id = 'inventory';

    const card = createDiv('inv-card');

    const title = createDiv('inv-title');
    title.textContent = '背包';

    const mainGrid = createDiv('inv-grid');
    for (let index = 0; index < inventory.main.length; index += 1) {
      mainGrid.appendChild(this.createSlot('main', index));
    }

    const hotbarLabel = createDiv('inv-section');
    hotbarLabel.textContent = '快捷栏';

    const hotbarGrid = createDiv('inv-grid inv-grid-hotbar');
    for (let index = 0; index < inventory.hotbar.length; index += 1) {
      hotbarGrid.appendChild(this.createSlot('hotbar', index));
    }

    const note = createDiv('inv-note');
    note.textContent = '点击拿起/放下整组 · Shift 点击快速移动 · E / Esc 关闭';

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'inv-close';
    close.textContent = '关闭';
    close.addEventListener('click', () => this.closeRequest?.());

    card.append(title, mainGrid, hotbarLabel, hotbarGrid, note, close);

    this.cursorImage = document.createElement('img');
    this.cursorImage.draggable = false;
    this.cursorCount = createDiv('slot-count');
    this.cursorEl = createDiv('inv-cursor hidden');
    this.cursorEl.append(this.cursorImage, this.cursorCount);

    this.root.append(card, this.cursorEl);
    container.appendChild(this.root);

    this.root.addEventListener('mousedown', this.handleMouseDown);
    this.root.addEventListener('mousemove', this.handleMouseMove);
    this.root.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  /** 由主流程设置：点击界面关闭按钮时回调。 */
  closeRequest?: () => void;

  get isOpen(): boolean {
    return this.opened;
  }

  open(): void {
    this.opened = true;
    this.root.classList.remove('hidden');
    this.mouseX = window.innerWidth / 2;
    this.mouseY = window.innerHeight / 2;
    this.render();
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.root.classList.add('hidden');

    if (this.cursor) {
      const stack = this.cursor;
      const remaining = this.inventory.add(stack.itemId, stack.count);
      this.cursor = remaining > 0 ? { itemId: stack.itemId, count: remaining } : null;
      this.render();
      this.options.onChange?.();
    }
  }

  /** 背包内容被外部修改（如 DEV giveItem）后重绘。 */
  refresh(): void {
    this.render();
  }

  private createSlot(area: SlotArea, index: number): HTMLElement {
    const slot = createDiv('inv-slot');
    slot.dataset.area = area;
    slot.dataset.index = String(index);
    this.slotEls.set(`${area}:${index}`, slot);
    return slot;
  }

  private render(): void {
    for (const [key, element] of this.slotEls) {
      const [area, indexText] = key.split(':');
      const index = Number(indexText);
      const stack = this.inventory.getSlot(area as SlotArea, index);
      element.replaceChildren();
      element.classList.toggle('filled', stack !== null);
      element.classList.toggle(
        'inv-selected',
        area === 'hotbar' && index === this.inventory.selected,
      );

      const def = stack ? getItemDef(stack.itemId) : undefined;
      if (stack && def) {
        const image = document.createElement('img');
        image.src = `/assets/kenney/tiles/${def.tile}.png`;
        image.alt = def.name;
        image.draggable = false;
        element.appendChild(image);

        const count = createDiv('slot-count');
        count.textContent = String(stack.count);
        element.appendChild(count);

        element.title = `${def.name} ×${stack.count}`;
      } else {
        element.title = '空槽';
      }
    }

    this.renderCursor();
  }

  private renderCursor(): void {
    if (!this.cursor) {
      this.cursorEl.classList.add('hidden');
      return;
    }

    const def = getItemDef(this.cursor.itemId);
    if (!def) {
      this.cursor = null;
      this.cursorEl.classList.add('hidden');
      return;
    }

    this.cursorImage.src = `/assets/kenney/tiles/${def.tile}.png`;
    this.cursorImage.alt = def.name;
    this.cursorCount.textContent = String(this.cursor.count);
    this.cursorEl.style.left = `${this.mouseX}px`;
    this.cursorEl.style.top = `${this.mouseY}px`;
    this.cursorEl.classList.remove('hidden');
  }

  private commit(): void {
    this.render();
    this.options.onChange?.();
  }

  private readonly handleMouseMove = (event: MouseEvent): void => {
    if (!this.cursor) return;
    this.mouseX = event.clientX;
    this.mouseY = event.clientY;
    this.renderCursor();
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    if (!this.opened || event.button !== 0) return;
    const target = (event.target as HTMLElement).closest<HTMLElement>('.inv-slot');
    if (!target) return;

    event.preventDefault();
    event.stopPropagation();

    const area = target.dataset.area as SlotArea | undefined;
    const index = Number(target.dataset.index);
    if (!area) return;

    this.mouseX = event.clientX;
    this.mouseY = event.clientY;

    if (event.shiftKey && !this.cursor) {
      if (this.inventory.quickMove(area, index)) this.commit();
      return;
    }

    const clicked = this.inventory.getSlot(area, index);

    if (!this.cursor) {
      if (!clicked) return;
      this.inventory.setSlot(area, index, null);
      this.cursor = clicked;
      this.commit();
      return;
    }

    if (!clicked) {
      this.inventory.setSlot(area, index, this.cursor);
      this.cursor = null;
      this.commit();
      return;
    }

    if (clicked.itemId === this.cursor.itemId) {
      const def = getItemDef(clicked.itemId);
      if (!def) return;
      const space = def.maxStack - clicked.count;
      if (space <= 0) return;

      const moved = Math.min(space, this.cursor.count);
      clicked.count += moved;
      this.cursor.count -= moved;
      if (this.cursor.count <= 0) this.cursor = null;
      this.commit();
      return;
    }

    this.inventory.setSlot(area, index, this.cursor);
    this.cursor = clicked;
    this.commit();
  };
}
