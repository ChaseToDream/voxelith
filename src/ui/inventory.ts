import type { ChestSlots } from '../core/chests';
import { formatEnchantments } from '../core/enchantments';
import type { FurnaceState } from '../core/furnaces';
import { FURNACE_COOK_SECONDS } from '../core/furnaces';
import type { Inventory, ItemStack, SlotArea } from '../core/inventory';
import { ARMOR_SLOTS, ARMOR_SLOT_NAMES, getItemDef } from '../core/items';
import { craftAll, craftOnce, matchRecipe, fuelSeconds, getSmeltingRecipe } from '../core/recipes';
import type { Recipe } from '../core/recipes';
import { tileIconUrl } from '../render/proceduralTiles';

export interface InventoryUIOptions {
  onChange?: () => void;
}

type UiSlotArea =
  | SlotArea
  | 'craft'
  | 'output'
  | 'chest'
  | 'armor'
  | 'furnace-input'
  | 'furnace-fuel'
  | 'furnace-output';
type UiMode = 'inventory' | 'workbench' | 'chest' | 'furnace';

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
  private readonly topEl: HTMLElement;
  private readonly chestSectionEl: HTMLElement;
  private readonly furnaceSectionEl: HTMLElement;
  private readonly furnaceProgressEl: HTMLElement;
  private readonly furnaceFlameEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly noteEl: HTMLElement;
  private chestSlots: ChestSlots | null = null;
  private furnaceState: FurnaceState | null = null;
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

    this.furnaceSectionEl = createDiv('inv-furnace-section inv-hidden');
    const furnaceLabel = createDiv('inv-section');
    furnaceLabel.textContent = '熔炉';
    const furnaceRow = createDiv('inv-furnace-row');
    const inputColumn = createDiv('inv-furnace-column');
    const inputLabel = createDiv('inv-furnace-label');
    inputLabel.textContent = '输入';
    inputColumn.append(inputLabel, this.createSlot('furnace-input', 0));
    const fuelColumn = createDiv('inv-furnace-column');
    const fuelLabel = createDiv('inv-furnace-label');
    fuelLabel.textContent = '燃料';
    fuelColumn.append(fuelLabel, this.createSlot('furnace-fuel', 0));
    const progressColumn = createDiv('inv-furnace-progress');
    this.furnaceFlameEl = createDiv('inv-furnace-flame');
    this.furnaceProgressEl = createDiv('inv-furnace-arrow');
    progressColumn.append(this.furnaceFlameEl, this.furnaceProgressEl);
    const outputColumn = createDiv('inv-furnace-column');
    const outputLabel = createDiv('inv-furnace-label');
    outputLabel.textContent = '产物';
    const furnaceOutput = this.createSlot('furnace-output', 0);
    furnaceOutput.classList.add('inv-output');
    outputColumn.append(outputLabel, furnaceOutput);
    furnaceRow.append(inputColumn, fuelColumn, progressColumn, outputColumn);
    this.furnaceSectionEl.append(furnaceLabel, furnaceRow);

    const armorLabel = createDiv('inv-section');
    armorLabel.textContent = '护甲';
    const armorColumn = createDiv('inv-armor-column');
    armorColumn.appendChild(armorLabel);
    for (let index = 0; index < ARMOR_SLOTS.length; index += 1) {
      armorColumn.appendChild(this.createSlot('armor', index));
    }

    this.craftLabelEl = createDiv('inv-section');
    this.craftLabelEl.textContent = '合成';

    const craftRow = createDiv('inv-craft-row');
    this.craftGridEl = createDiv('inv-craft-grid');
    this.rebuildCraftGrid();
    const arrow = createDiv('inv-arrow');
    arrow.textContent = '→';
    const output = this.createSlot('output', 0);
    output.classList.add('inv-output');
    craftRow.append(this.craftGridEl, arrow, output);

    const craftPanel = createDiv('inv-craft-panel');
    craftPanel.append(this.craftLabelEl, craftRow);

    const playerPreview = createDiv('inv-player-preview');
    playerPreview.setAttribute('aria-hidden', 'true');
    playerPreview.innerHTML =
      `<svg viewBox="0 0 64 96" shape-rendering="crispEdges">` +
      `<rect x="20" y="4" width="24" height="24" fill="#c79a6b"/>` +
      `<rect x="20" y="4" width="24" height="8" fill="#3b2a1e"/>` +
      `<rect x="18" y="10" width="2" height="14" fill="#3b2a1e"/>` +
      `<rect x="44" y="10" width="2" height="14" fill="#3b2a1e"/>` +
      `<rect x="25" y="16" width="3" height="4" fill="#2b2b2b"/>` +
      `<rect x="36" y="16" width="3" height="4" fill="#2b2b2b"/>` +
      `<rect x="31" y="19" width="2" height="4" fill="#b07a4f"/>` +
      `<rect x="29" y="25" width="7" height="2" fill="#8d5f3d"/>` +
      `<rect x="18" y="30" width="28" height="26" fill="#3f8f68"/>` +
      `<rect x="10" y="30" width="8" height="26" fill="#3f8f68"/>` +
      `<rect x="46" y="30" width="8" height="26" fill="#3f8f68"/>` +
      `<rect x="10" y="56" width="8" height="8" fill="#c79a6b"/>` +
      `<rect x="46" y="56" width="8" height="8" fill="#c79a6b"/>` +
      `<rect x="18" y="56" width="13" height="28" fill="#4d3a2a"/>` +
      `<rect x="33" y="56" width="13" height="28" fill="#4d3a2a"/>` +
      `<rect x="18" y="82" width="13" height="8" fill="#2b2b2b"/>` +
      `<rect x="33" y="82" width="13" height="8" fill="#2b2b2b"/>` +
      `<rect x="22" y="34" width="20" height="2" fill="#4fa878"/>` +
      `</svg>`;

    this.topEl = createDiv('inv-top');
    this.topEl.append(armorColumn, playerPreview, craftPanel);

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
      this.furnaceSectionEl,
      this.topEl,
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
    const furnaceMode = mode === 'furnace';
    this.chestSectionEl.classList.toggle('inv-hidden', !chestMode);
    this.furnaceSectionEl.classList.toggle('inv-hidden', !furnaceMode);
    this.topEl.classList.toggle('inv-hidden', chestMode || furnaceMode);

    if (!chestMode && !furnaceMode) {
      const size = mode === 'workbench' ? 3 : 2;
      if (size !== this.craftSize) {
        this.craftSize = size;
        this.rebuildCraftGrid();
      }
      this.craftLabelEl.textContent = mode === 'workbench' ? '工作台 3×3' : '合成';
    }

    this.titleEl.textContent =
      mode === 'chest'
        ? '储物箱'
        : mode === 'furnace'
          ? '熔炉'
          : mode === 'workbench'
            ? '工作台'
            : '背包';
    this.noteEl.textContent =
      mode === 'chest'
        ? 'Shift 点击快速移动 · 右键分堆或放 1 个 · E / Esc 关闭'
        : mode === 'furnace'
          ? '放入可烧炼物与燃料 · 8 秒产出 1 个 · E / Esc 关闭'
          : mode === 'workbench'
            ? '有序配方：镐 MMM/S/S · 斧 MM/MS/S · 锹 M/S/S · 剑 M/M/S（M=材料，S=木棍）'
            : '2×2：原木→木板 · 木板×2→木棍 · 木板×4→工作台 · Shift 点击连续合成';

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

  /** 打开熔炉内容；状态对象由 FurnaceStore 持有并持续 tick。 */
  openFurnace(state: FurnaceState): void {
    this.furnaceState = state;
    this.open('furnace');
  }

  /** 熔炉 tick 后刷新进度与槽位。 */
  refreshFurnace(): void {
    if (!this.opened || this.mode !== 'furnace') return;
    this.render();
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.root.classList.add('hidden');

    let returned = false;
    for (let index = 0; index < this.craftGrid.length; index += 1) {
      const stack = this.craftGrid[index];
      if (!stack) continue;
      const remaining = this.addStackToInventory(stack);
      if (remaining <= 0) this.craftGrid[index] = null;
      else stack.count = remaining;
      returned = true;
    }

    if (this.cursor) {
      const stack = this.cursor;
      let remaining = this.addStackToInventory(stack);
      if (remaining > 0 && this.chestSlots) {
        remaining = this.addStackToChest({ ...stack, count: remaining });
      }
      this.cursor = remaining > 0 ? { itemId: stack.itemId, count: remaining } : null;
      returned = true;
    }

    if (returned) {
      this.render();
      this.options.onChange?.();
    }

    this.chestSlots = null;
    this.furnaceState = null;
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

  private activeCraftGrid(): Array<ItemStack | null> {
    return this.craftGrid.slice(0, this.craftSize * this.craftSize);
  }

  private syncActiveCraftGrid(grid: Array<ItemStack | null>): void {
    for (let index = 0; index < grid.length; index += 1) {
      this.craftGrid[index] = grid[index];
    }
  }

  private currentRecipe(): Recipe | null {
    return matchRecipe(this.activeCraftGrid(), this.craftSize);
  }

  private stackFor(area: UiSlotArea, index: number): ItemStack | null {
    if (area === 'craft') return this.craftGrid[index] ?? null;
    if (area === 'chest') return this.chestSlots?.[index] ?? null;
    if (area === 'armor') return this.inventory.getArmorSlot(index);
    if (area === 'furnace-input') return this.furnaceState?.input ?? null;
    if (area === 'furnace-fuel') return this.furnaceState?.fuel ?? null;
    if (area === 'furnace-output') return this.furnaceState?.output ?? null;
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
      element.classList.toggle(
        'has-result',
        (area === 'output' && recipe !== null) ||
          (area === 'furnace-output' && stack !== null),
      );

      const def = stack ? getItemDef(stack.itemId) : undefined;
      if (stack && def) {
        const image = document.createElement('img');
        image.src = tileIconUrl(def.tile);
        image.alt = def.name;
        image.draggable = false;
        element.appendChild(image);

        const count = createDiv('slot-count');
        count.textContent = String(stack.count);
        element.appendChild(count);

        if (stack.durability !== undefined && def.maxDurability) {
          const bar = createDiv('durability-bar');
          const fill = document.createElement('i');
          fill.style.width = `${Math.max(0, Math.min(1, stack.durability / def.maxDurability)) * 100}%`;
          if (stack.durability / def.maxDurability < 0.25) fill.classList.add('low');
          bar.appendChild(fill);
          element.appendChild(bar);
        }

        const enchantments = formatEnchantments(stack.enchantments);
        const durabilityText =
          stack.durability !== undefined && def.maxDurability
            ? ` · 耐久 ${stack.durability}/${def.maxDurability}`
            : '';
        const details = `${def.name}${stack.count > 1 ? ` ×${stack.count}` : ''}${durabilityText}${enchantments ? ` · ${enchantments}` : ''}`;

        if (area === 'output') {
          element.title = `点击合成：${details}`;
        } else if (area === 'armor') {
          element.title = `${ARMOR_SLOT_NAMES[ARMOR_SLOTS[index]]}：${details}`;
        } else {
          element.title = details;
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

    if (this.mode === 'furnace' && this.furnaceState) {
      const state = this.furnaceState;
      const cook = Math.max(0, Math.min(1, state.cookTime / FURNACE_COOK_SECONDS));
      this.furnaceProgressEl.style.width = `${cook * 100}%`;
      const flame =
        state.burnTotal > 0
          ? Math.max(0, Math.min(1, state.burnTime / state.burnTotal))
          : 0;
      this.furnaceFlameEl.style.height = `${flame * 100}%`;
      this.furnaceFlameEl.classList.toggle('active', flame > 0);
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

    this.cursorImage.src = tileIconUrl(def.tile);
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
      ? craftAll(grid, this.inventory, this.craftSize, 64)
      : craftOnce(grid, this.inventory, this.craftSize) !== null
        ? 1
        : 0;
    this.syncActiveCraftGrid(grid);
    if (crafted > 0) this.commit();
  }

  private addStackToChest(stack: ItemStack): number {
    const def = getItemDef(stack.itemId);
    if (!def) return stack.count;
    if (def.maxDurability) {
      if (!this.chestSlots) return stack.count;
      for (let index = 0; index < this.chestSlots.length; index += 1) {
        if (this.chestSlots[index]) continue;
        this.chestSlots[index] = { ...stack };
        return 0;
      }
      return stack.count;
    }
    return this.addToChest(stack.itemId, stack.count);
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

  private addStackToInventory(stack: ItemStack): number {
    if (stack.durability !== undefined || stack.enchantments) {
      return this.inventory.addStack(stack);
    }
    return this.inventory.add(stack.itemId, stack.count);
  }

  private isValidFurnaceItem(area: UiSlotArea, itemId: number): boolean {
    if (area === 'furnace-input') return getSmeltingRecipe(itemId) !== null;
    if (area === 'furnace-fuel') return fuelSeconds(itemId) > 0;
    return false;
  }

  /** 把背包中的堆移入熔炉输入/燃料槽，返回剩余数量。 */
  private moveToFurnace(stack: ItemStack): number {
    if (!this.furnaceState) return stack.count;

    if (this.isValidFurnaceItem('furnace-input', stack.itemId)) {
      const remaining = this.mergeIntoSlot('input', stack);
      if (remaining <= 0) return 0;
    }
    if (this.isValidFurnaceItem('furnace-fuel', stack.itemId)) {
      return this.mergeIntoSlot('fuel', stack);
    }
    return stack.count;
  }

  private mergeIntoSlot(slot: 'input' | 'fuel', stack: ItemStack): number {
    if (!this.furnaceState) return stack.count;
    const existing = this.furnaceState[slot];
    if (!existing) {
      this.furnaceState[slot] = stack;
      return 0;
    }
    if (existing.itemId !== stack.itemId) return stack.count;
    if (
      existing.durability !== undefined ||
      stack.durability !== undefined ||
      existing.enchantments ||
      stack.enchantments
    ) {
      return stack.count;
    }
    const def = getItemDef(stack.itemId);
    if (!def) return stack.count;
    const space = def.maxStack - existing.count;
    if (space <= 0) return stack.count;
    const moved = Math.min(space, stack.count);
    existing.count += moved;
    return stack.count - moved;
  }

  private moveFurnaceSlotToInventory(slot: 'input' | 'fuel'): void {
    if (!this.furnaceState) return;
    const stack = this.furnaceState[slot];
    if (!stack) return;
    const remaining = this.addStackToInventory(stack);
    this.furnaceState[slot] = remaining > 0 ? { ...stack, count: remaining } : null;
    this.commit();
  }

  private takeFurnaceOutput(): void {
    if (!this.furnaceState?.output) return;
    const output = this.furnaceState.output;

    if (!this.cursor) {
      this.cursor = output;
      this.furnaceState.output = null;
      this.commit();
      return;
    }

    if (
      this.cursor.itemId === output.itemId &&
      this.cursor.durability === undefined &&
      output.durability === undefined &&
      !this.cursor.enchantments &&
      !output.enchantments
    ) {
      const def = getItemDef(output.itemId);
      if (!def) return;
      const space = def.maxStack - this.cursor.count;
      if (space <= 0) return;
      const moved = Math.min(space, output.count);
      this.cursor.count += moved;
      output.count -= moved;
      this.furnaceState.output = output.count > 0 ? output : null;
      this.commit();
    }
  }

  private handleArmorSlotMouseDown(index: number, event: MouseEvent): void {
    const expected = ARMOR_SLOTS[index];
    if (!expected) return;

    const equipped = this.inventory.getArmorSlot(index);

    if (event.shiftKey && !this.cursor) {
      if (!equipped) return;
      const remaining = this.addStackToInventory(equipped);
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

    if (area === 'furnace-output') {
      this.takeFurnaceOutput();
      return;
    }

    if (area === 'furnace-input' || area === 'furnace-fuel') {
      if (event.shiftKey && !this.cursor && !right) {
        this.moveFurnaceSlotToInventory(area === 'furnace-input' ? 'input' : 'fuel');
        return;
      }
      if (this.cursor && !this.isValidFurnaceItem(area, this.cursor.itemId)) return;
    }

    const getStack = (): ItemStack | null => {
      if (area === 'craft') return this.craftGrid[index] ?? null;
      if (area === 'chest') return this.chestSlots?.[index] ?? null;
      if (area === 'furnace-input') return this.furnaceState?.input ?? null;
      if (area === 'furnace-fuel') return this.furnaceState?.fuel ?? null;
      if (area === 'main' || area === 'hotbar') return this.inventory.getSlot(area, index);
      return null;
    };
    const setStack = (stack: ItemStack | null): void => {
      if (area === 'craft') this.craftGrid[index] = stack;
      else if (area === 'chest') {
        if (this.chestSlots) this.chestSlots[index] = stack;
      } else if (area === 'furnace-input') {
        if (this.furnaceState) this.furnaceState.input = stack;
      } else if (area === 'furnace-fuel') {
        if (this.furnaceState) this.furnaceState.fuel = stack;
      } else if (area === 'main' || area === 'hotbar') {
        this.inventory.setSlot(area, index, stack);
      }
    };

    if (event.shiftKey && !this.cursor && !right) {
      if (area === 'chest') {
        const stack = this.chestSlots?.[index];
        if (!stack) return;
        const remaining = this.addStackToInventory(stack);
        setStack(remaining > 0 ? { ...stack, count: remaining } : null);
        this.commit();
        return;
      }
      if (this.mode === 'furnace' && (area === 'main' || area === 'hotbar')) {
        const stack = getStack();
        if (!stack) return;
        const before = stack.count;
        const remaining = this.moveToFurnace(stack);
        if (remaining === before) return;
        setStack(remaining > 0 ? { ...stack, count: remaining } : null);
        this.commit();
        return;
      }
      if (this.mode === 'chest' && (area === 'main' || area === 'hotbar')) {
        const stack = getStack();
        if (!stack) return;
        const remaining = this.addStackToChest(stack);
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
        const remaining = this.addStackToInventory(stack);
        this.craftGrid[index] = remaining > 0 ? { ...stack, count: remaining } : null;
        this.commit();
        return;
      }
      if (area === 'main' || area === 'hotbar') {
        if (this.inventory.quickMove(area, index)) this.commit();
      }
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
