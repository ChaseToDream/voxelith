import type { ChestSlots } from '../core/chests';
import type { Inventory, ItemStack, SlotArea } from '../core/inventory';
import { ARMOR_SLOTS, ARMOR_SLOT_NAMES, getItemDef } from '../core/items';
import { craftAll, craftOnce, matchRecipe, RECIPES } from '../core/recipes';
import type { Recipe } from '../core/recipes';

export interface InventoryUIOptions {
  onChange?: () => void;
}

type UiSlotArea = SlotArea | 'craft' | 'output' | 'chest' | 'armor';
type UiMode = 'inventory' | 'workbench' | 'chest';

function createDiv(className: string): HTMLDivElement {
  const element = document.createElement('div');
  element.className = className;
  return element;
}

/**
 * 27 + 9 格背包与 2×2 合成界面。
 * 点击拿起/放下整组，Shift 点击在快捷栏与主背包间快速移动；合成格只存在于 UI 内存。
 */
export class InventoryUI {
  private readonly root: HTMLElement;
  private readonly cursorEl: HTMLElement;
  private readonly cursorImage: HTMLImageElement;
  private readonly cursorCount: HTMLElement;
  private readonly slotEls = new Map<string, HTMLElement>();
  private readonly craftGrid: Array<ItemStack | null> = new Array(9).fill(null);
  private readonly craftGridEl: HTMLElement;
  private readonly craftLabelEl: HTMLElement;
  private readonly craftRowEl: HTMLElement;
  private readonly recipesEl: HTMLElement;
  private readonly chestSectionEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly noteEl: HTMLElement;
  private readonly recipeChips: Array<{ el: HTMLElement; minSlots: number }> = [];
  private chestSlots: ChestSlots | null = null;
  private mode: UiMode = 'inventory';
  private craftSize = 2;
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

    this.titleEl = createDiv('inv-title');
    this.titleEl.textContent = '背包';

    this.chestSectionEl = createDiv('inv-chest-section inv-hidden');
    const chestLabel = createDiv('inv-section');
    chestLabel.textContent = '储物箱';
    const chestGrid = createDiv('inv-grid inv-grid-chest');
    for (let index = 0; index < 27; index += 1) {
      chestGrid.appendChild(this.createSlot('chest', index));
    }
    this.chestSectionEl.append(chestLabel, chestGrid);

    const armorLabel = createDiv('inv-section');
    armorLabel.textContent = '护甲';
    const armorRow = createDiv('inv-armor-row');
    for (let index = 0; index < ARMOR_SLOTS.length; index += 1) {
      armorRow.appendChild(this.createSlot('armor', index));
    }

    this.craftLabelEl = createDiv('inv-section');
    this.craftLabelEl.textContent = '合成';

    this.craftRowEl = createDiv('inv-craft-row');
    this.craftGridEl = createDiv('inv-craft-grid');
    this.rebuildCraftGrid();
    const arrow = createDiv('inv-arrow');
    arrow.textContent = '→';
    const output = this.createSlot('output', 0);
    output.classList.add('inv-output');
    this.craftRowEl.append(this.craftGridEl, arrow, output);

    const mainGrid = createDiv('inv-grid');
    for (let index = 0; index < inventory.main.length; index += 1) {
      mainGrid.appendChild(this.createSlot('main', index));
    }

    this.recipesEl = createDiv('inv-recipes');
    for (const recipe of RECIPES) {
      const chip = createDiv('inv-recipe');
      const unique = new Set(recipe.ingredients);
      if (unique.size === 1) {
        chip.appendChild(this.createIcon(recipe.ingredients[0]));
        if (recipe.ingredients.length > 1) {
          const amount = document.createElement('span');
          amount.className = 'inv-recipe-count';
          amount.textContent = `×${recipe.ingredients.length}`;
          chip.appendChild(amount);
        }
      } else {
        for (const itemId of recipe.ingredients) chip.appendChild(this.createIcon(itemId));
      }
      const arrow = document.createElement('span');
      arrow.className = 'inv-recipe-arrow';
      arrow.textContent = '→';
      chip.appendChild(arrow);
      chip.appendChild(this.createIcon(recipe.result.itemId));
      if (recipe.result.count > 1) {
        const count = document.createElement('span');
        count.className = 'inv-recipe-count';
        count.textContent = `×${recipe.result.count}`;
        chip.appendChild(count);
      }
      const ingredientName = getItemDef(recipe.ingredients[0])?.name ?? '';
      const names =
        unique.size === 1
          ? `${ingredientName}${recipe.ingredients.length > 1 ? ` ×${recipe.ingredients.length}` : ''}`
          : recipe.ingredients.map((itemId) => getItemDef(itemId)?.name ?? '').join(' + ');
      chip.title = `${names} → ${getItemDef(recipe.result.itemId)?.name ?? ''} ×${recipe.result.count}`;
      this.recipesEl.appendChild(chip);
      this.recipeChips.push({ el: chip, minSlots: recipe.ingredients.length });
    }

    const hotbarLabel = createDiv('inv-section');
    hotbarLabel.textContent = '快捷栏';

    const hotbarGrid = createDiv('inv-grid inv-grid-hotbar');
    for (let index = 0; index < inventory.hotbar.length; index += 1) {
      hotbarGrid.appendChild(this.createSlot('hotbar', index));
    }

    const note = createDiv('inv-note');
    this.noteEl = note;
    note.textContent =
      'Shift 点击快捷移动/连续合成 · 右键分堆或放 1 个 · 选中苹果右键食用 · E / Esc 关闭';

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'inv-close';
    close.textContent = '关闭';
    close.addEventListener('click', () => this.closeRequest?.());

    card.append(
      this.titleEl,
      this.chestSectionEl,
      armorLabel,
      armorRow,
      this.craftLabelEl,
      this.craftRowEl,
      this.recipesEl,
      mainGrid,
      hotbarLabel,
      hotbarGrid,
      note,
      close,
    );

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

  open(mode: UiMode = 'inventory'): void {
    this.opened = true;
    this.mode = mode;
    const chestMode = mode === 'chest';
    this.chestSectionEl.classList.toggle('inv-hidden', !chestMode);
    this.craftLabelEl.classList.toggle('inv-hidden', chestMode);
    this.craftRowEl.classList.toggle('inv-hidden', chestMode);
    this.recipesEl.classList.toggle('inv-hidden', chestMode);

    if (!chestMode) {
      const size = mode === 'workbench' ? 3 : 2;
      if (size !== this.craftSize) {
        this.craftSize = size;
        this.rebuildCraftGrid();
      }
      this.craftLabelEl.textContent = mode === 'workbench' ? '工作台 3×3' : '合成';
      const slots = this.craftSize * this.craftSize;
      for (const chip of this.recipeChips) {
        chip.el.classList.toggle('hidden', chip.minSlots > slots);
      }
    }

    this.titleEl.textContent =
      mode === 'chest' ? '储物箱' : mode === 'workbench' ? '工作台' : '背包';
    this.noteEl.textContent =
      mode === 'chest'
        ? 'Shift 点击快速移动 · 右键分堆或放 1 个 · E / Esc 关闭'
        : 'Shift 点击快捷移动/连续合成 · 右键分堆或放 1 个 · 选中苹果右键食用 · E / Esc 关闭';

    this.root.classList.remove('hidden');
    this.mouseX = window.innerWidth / 2;
    this.mouseY = window.innerHeight / 2;
    this.render();
  }

  /** 打开储物箱内容。 */
  openChest(slots: ChestSlots): void {
    this.chestSlots = slots;
    this.open('chest');
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.root.classList.add('hidden');

    let returned = false;
    for (let index = 0; index < this.craftGrid.length; index += 1) {
      const stack = this.craftGrid[index];
      if (!stack) continue;
      const remaining = this.inventory.add(stack.itemId, stack.count);
      if (remaining <= 0) this.craftGrid[index] = null;
      else stack.count = remaining;
      returned = true;
    }

    if (this.cursor) {
      const stack = this.cursor;
      let remaining = this.inventory.add(stack.itemId, stack.count);
      if (remaining > 0 && this.chestSlots) {
        remaining = this.addToChest(stack.itemId, remaining);
      }
      this.cursor = remaining > 0 ? { itemId: stack.itemId, count: remaining } : null;
      returned = true;
    }

    if (returned) {
      this.render();
      this.options.onChange?.();
    }

    this.chestSlots = null;
    this.mode = 'inventory';
  }

  /** 背包内容被外部修改（如 DEV giveItem）后重绘。 */
  refresh(): void {
    this.render();
  }

  private createSlot(area: UiSlotArea, index: number): HTMLElement {
    const slot = createDiv('inv-slot');
    slot.dataset.area = area;
    slot.dataset.index = String(index);
    this.slotEls.set(`${area}:${index}`, slot);
    return slot;
  }

  private rebuildCraftGrid(): void {
    for (const [key, element] of [...this.slotEls]) {
      if (!key.startsWith('craft:')) continue;
      element.remove();
      this.slotEls.delete(key);
    }

    this.craftGridEl.replaceChildren();
    this.craftGridEl.style.gridTemplateColumns = `repeat(${this.craftSize}, 46px)`;
    const slots = this.craftSize * this.craftSize;
    for (let index = 0; index < slots; index += 1) {
      this.craftGridEl.appendChild(this.createSlot('craft', index));
    }
  }

  private createIcon(itemId: number): HTMLImageElement {
    const def = getItemDef(itemId);
    const image = document.createElement('img');
    image.src = def ? `/assets/kenney/tiles/${def.tile}.png` : '';
    image.alt = def?.name ?? '';
    image.draggable = false;
    return image;
  }

  private activeCraftGrid(): Array<ItemStack | null> {
    return this.craftGrid.slice(0, this.craftSize * this.craftSize);
  }

  private syncActiveCraftGrid(grid: Array<ItemStack | null>): void {
    for (let index = 0; index < grid.length; index += 1) {
      this.craftGrid[index] = grid[index];
    }
  }

  private currentRecipe(): Recipe | null {
    return matchRecipe(this.activeCraftGrid());
  }

  private stackFor(area: UiSlotArea, index: number): ItemStack | null {
    if (area === 'craft') return this.craftGrid[index] ?? null;
    if (area === 'chest') return this.chestSlots?.[index] ?? null;
    if (area === 'armor') return this.inventory.getArmorSlot(index);
    if (area === 'output') {
      const recipe = this.currentRecipe();
      return recipe
        ? { itemId: recipe.result.itemId, count: recipe.result.count }
        : null;
    }
    return this.inventory.getSlot(area, index);
  }

  private render(): void {
    const recipe = this.currentRecipe();

    for (const [key, element] of this.slotEls) {
      const [areaText, indexText] = key.split(':');
      const area = areaText as UiSlotArea;
      const index = Number(indexText);
      const stack = this.stackFor(area, index);
      element.replaceChildren();
      element.classList.toggle('filled', stack !== null);
      element.classList.toggle(
        'inv-selected',
        area === 'hotbar' && index === this.inventory.selected,
      );
      element.classList.toggle('has-result', area === 'output' && recipe !== null);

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

        if (area === 'output') {
          element.title = `点击合成：${def.name} ×${stack.count}`;
        } else if (area === 'armor') {
          element.title = `${ARMOR_SLOT_NAMES[ARMOR_SLOTS[index]]}：${def.name}`;
        } else {
          element.title = `${def.name} ×${stack.count}`;
        }
      } else {
        element.title =
          area === 'output'
            ? '无匹配配方'
            : area === 'armor'
              ? `${ARMOR_SLOT_NAMES[ARMOR_SLOTS[index]]}（空）`
              : '空槽';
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

  private craft(continuous: boolean): void {
    if (this.cursor) return;
    if (!this.currentRecipe()) return;

    const grid = this.activeCraftGrid();
    const crafted = continuous
      ? craftAll(grid, this.inventory, 64)
      : craftOnce(grid, this.inventory) !== null
        ? 1
        : 0;
    this.syncActiveCraftGrid(grid);
    if (crafted > 0) this.commit();
  }

  private addToChest(itemId: number, count: number): number {
    if (!this.chestSlots) return count;
    const def = getItemDef(itemId);
    if (!def) return count;

    let remaining = count;
    for (const stack of this.chestSlots) {
      if (remaining <= 0) return 0;
      if (!stack || stack.itemId !== itemId) continue;
      const space = def.maxStack - stack.count;
      if (space <= 0) continue;
      const moved = Math.min(space, remaining);
      stack.count += moved;
      remaining -= moved;
    }
    for (let index = 0; index < this.chestSlots.length && remaining > 0; index += 1) {
      if (this.chestSlots[index]) continue;
      const moved = Math.min(def.maxStack, remaining);
      this.chestSlots[index] = { itemId, count: moved };
      remaining -= moved;
    }
    return remaining;
  }

  private handleArmorSlotMouseDown(index: number, event: MouseEvent): void {
    const expected = ARMOR_SLOTS[index];
    if (!expected) return;

    const equipped = this.inventory.getArmorSlot(index);

    if (event.shiftKey && !this.cursor) {
      if (!equipped) return;
      const remaining = this.inventory.add(equipped.itemId, equipped.count);
      this.inventory.setArmorSlot(
        index,
        remaining > 0 ? { ...equipped, count: remaining } : null,
      );
      this.commit();
      return;
    }

    if (!this.cursor) {
      if (!equipped) return;
      this.cursor = equipped;
      this.inventory.setArmorSlot(index, null);
      this.commit();
      return;
    }

    const cursorDef = getItemDef(this.cursor.itemId);
    if (cursorDef?.armorSlot !== expected) return;

    const held = this.cursor;
    this.inventory.setArmorSlot(index, { itemId: held.itemId, count: 1 });
    held.count -= 1;
    this.cursor = held.count > 0 ? held : equipped;
    this.commit();
  }

  private readonly handleMouseMove = (event: MouseEvent): void => {
    if (!this.cursor) return;
    this.mouseX = event.clientX;
    this.mouseY = event.clientY;
    this.renderCursor();
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    if (!this.opened || (event.button !== 0 && event.button !== 2)) return;
    const target = (event.target as HTMLElement).closest<HTMLElement>('.inv-slot');
    if (!target) return;

    event.preventDefault();
    event.stopPropagation();

    const area = target.dataset.area as UiSlotArea | undefined;
    const index = Number(target.dataset.index);
    if (!area) return;

    this.mouseX = event.clientX;
    this.mouseY = event.clientY;

    const right = event.button === 2;

    if (area === 'armor') {
      this.handleArmorSlotMouseDown(index, event);
      return;
    }

    if (area === 'output') {
      this.craft(event.shiftKey);
      return;
    }

    const getStack = (): ItemStack | null => {
      if (area === 'craft') return this.craftGrid[index] ?? null;
      if (area === 'chest') return this.chestSlots?.[index] ?? null;
      return this.inventory.getSlot(area, index);
    };
    const setStack = (stack: ItemStack | null): void => {
      if (area === 'craft') this.craftGrid[index] = stack;
      else if (area === 'chest') {
        if (this.chestSlots) this.chestSlots[index] = stack;
      } else this.inventory.setSlot(area, index, stack);
    };

    if (event.shiftKey && !this.cursor && !right) {
      if (area === 'chest') {
        const stack = this.chestSlots?.[index];
        if (!stack) return;
        const remaining = this.inventory.add(stack.itemId, stack.count);
        setStack(remaining > 0 ? { ...stack, count: remaining } : null);
        this.commit();
        return;
      }
      if (this.mode === 'chest' && (area === 'main' || area === 'hotbar')) {
        const stack = getStack();
        if (!stack) return;
        const remaining = this.addToChest(stack.itemId, stack.count);
        setStack(remaining > 0 ? { ...stack, count: remaining } : null);
        this.commit();
        return;
      }
      if (area === 'main' || area === 'hotbar') {
        const stack = getStack();
        const def = stack ? getItemDef(stack.itemId) : undefined;
        if (stack && def?.armorSlot) {
          const slotIndex = ARMOR_SLOTS.indexOf(def.armorSlot);
          if (slotIndex >= 0 && !this.inventory.getArmorSlot(slotIndex)) {
            this.inventory.setArmorSlot(slotIndex, { itemId: stack.itemId, count: 1 });
            stack.count -= 1;
            setStack(stack.count > 0 ? stack : null);
            this.commit();
            return;
          }
        }
      }
      if (area === 'craft') {
        const stack = this.craftGrid[index];
        if (!stack) return;
        const remaining = this.inventory.add(stack.itemId, stack.count);
        this.craftGrid[index] = remaining > 0 ? { ...stack, count: remaining } : null;
        this.commit();
        return;
      }
      if (this.inventory.quickMove(area, index)) this.commit();
      return;
    }

    const clicked = getStack();

    if (right) {
      if (!this.cursor) {
        if (!clicked) return;
        const take = Math.ceil(clicked.count / 2);
        if (take >= clicked.count) {
          setStack(null);
          this.cursor = clicked;
        } else {
          clicked.count -= take;
          this.cursor = { itemId: clicked.itemId, count: take };
        }
        this.commit();
        return;
      }

      if (!clicked) {
        setStack({ itemId: this.cursor.itemId, count: 1 });
        this.cursor.count -= 1;
        if (this.cursor.count <= 0) this.cursor = null;
        this.commit();
        return;
      }

      if (clicked.itemId === this.cursor.itemId) {
        const def = getItemDef(clicked.itemId);
        if (!def || clicked.count >= def.maxStack) return;
        clicked.count += 1;
        this.cursor.count -= 1;
        if (this.cursor.count <= 0) this.cursor = null;
        this.commit();
      }
      return;
    }

    if (!this.cursor) {
      if (!clicked) return;
      setStack(null);
      this.cursor = clicked;
      this.commit();
      return;
    }

    if (!clicked) {
      setStack(this.cursor);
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

    setStack(this.cursor);
    this.cursor = clicked;
    this.commit();
  };
}
