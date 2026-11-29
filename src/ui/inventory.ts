import type { ChestSlots } from '../core/chests';
import { anvilResult } from '../core/anvil';
import type { AnvilResult } from '../core/anvil';
import { isBrewFuel, BREW_SECONDS, getBrewingRecipe } from '../core/brewing';
import type { BrewingState } from '../core/brewing';
import { formatEnchantments } from '../core/enchantments';
import type { FurnaceState } from '../core/furnaces';
import { FURNACE_COOK_SECONDS } from '../core/furnaces';
import type { Inventory, ItemStack, SlotArea } from '../core/inventory';
import { itemDisplayName } from '../core/inventory';
import { ARMOR_SLOTS, ARMOR_SLOT_NAMES, getItemDef, Item } from '../core/items';
import { craftAll, craftOnce, matchRecipe, fuelSeconds, getSmeltingRecipe } from '../core/recipes';
import type { Recipe } from '../core/recipes';
import type { XpSystem } from '../core/xp';
import { tileIconUrl } from '../render/proceduralTiles';

export interface InventoryUIOptions {
  onChange?: () => void;
  /** 背包满时丢弃物品（掉落物）。 */
  onDrop?: (stack: ItemStack) => void;
}

type UiSlotArea =
  | SlotArea
  | 'craft'
  | 'output'
  | 'chest'
  | 'armor'
  | 'furnace-input'
  | 'furnace-fuel'
  | 'furnace-output'
  | 'brew-bottle'
  | 'brew-ingredient'
  | 'brew-fuel'
  | 'anvil-target'
  | 'anvil-material'
  | 'anvil-output';
type UiMode = 'inventory' | 'workbench' | 'chest' | 'furnace' | 'brewing' | 'anvil';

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
  private readonly brewingSectionEl: HTMLElement;
  private readonly brewingProgressEl: HTMLElement;
  private readonly brewingFlameEl: HTMLElement;
  private readonly anvilSectionEl: HTMLElement;
  private readonly anvilNameInput: HTMLInputElement;
  private readonly anvilCostEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly noteEl: HTMLElement;
  private chestSlots: ChestSlots | null = null;
  private furnaceState: FurnaceState | null = null;
  private brewingState: BrewingState | null = null;
  private anvilTarget: ItemStack | null = null;
  private anvilMaterial: ItemStack | null = null;
  private anvilName = '';
  private mode: UiMode = 'inventory';
  private craftSize = 2;
  private cursor: ItemStack | null = null;
  private opened = false;
  private mouseX = 0;
  private mouseY = 0;

  constructor(
    container: HTMLElement,
    private readonly inventory: Inventory,
    private readonly xp: XpSystem,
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

    this.brewingSectionEl = createDiv('inv-brewing-section inv-hidden');
    const brewingLabel = createDiv('inv-section');
    brewingLabel.textContent = '酿造台';
    const bottleRow = createDiv('inv-brewing-bottles');
    for (let index = 0; index < 3; index += 1) {
      const bottleColumn = createDiv('inv-brewing-column');
      const label = createDiv('inv-furnace-label');
      label.textContent = `瓶子 ${index + 1}`;
      bottleColumn.append(label, this.createSlot('brew-bottle', index));
      bottleRow.appendChild(bottleColumn);
    }
    const brewingRow = createDiv('inv-brewing-row');
    const ingredientColumn = createDiv('inv-brewing-column');
    const ingredientLabel = createDiv('inv-furnace-label');
    ingredientLabel.textContent = '材料';
    ingredientColumn.append(ingredientLabel, this.createSlot('brew-ingredient', 0));
    const brewProgress = createDiv('inv-furnace-progress');
    this.brewingFlameEl = createDiv('inv-furnace-flame');
    this.brewingProgressEl = createDiv('inv-furnace-arrow');
    brewProgress.append(this.brewingFlameEl, this.brewingProgressEl);
    const brewFuelColumn = createDiv('inv-brewing-column');
    const brewFuelLabel = createDiv('inv-furnace-label');
    brewFuelLabel.textContent = '燃料';
    brewFuelColumn.append(brewFuelLabel, this.createSlot('brew-fuel', 0));
    brewingRow.append(ingredientColumn, brewProgress, brewFuelColumn);
    this.brewingSectionEl.append(brewingLabel, bottleRow, brewingRow);

    this.anvilSectionEl = createDiv('inv-anvil-section inv-hidden');
    const anvilLabel = createDiv('inv-section');
    anvilLabel.textContent = '铁砧';
    const anvilRow = createDiv('inv-anvil-row');
    const anvilTargetColumn = createDiv('inv-brewing-column');
    const anvilTargetLabel = createDiv('inv-furnace-label');
    anvilTargetLabel.textContent = '物品';
    anvilTargetColumn.append(anvilTargetLabel, this.createSlot('anvil-target', 0));
    const anvilMaterialColumn = createDiv('inv-brewing-column');
    const anvilMaterialLabel = createDiv('inv-furnace-label');
    anvilMaterialLabel.textContent = '材料';
    anvilMaterialColumn.append(anvilMaterialLabel, this.createSlot('anvil-material', 0));
    const anvilArrow = createDiv('inv-arrow');
    anvilArrow.textContent = '→';
    const anvilOutputColumn = createDiv('inv-brewing-column');
    const anvilOutputLabel = createDiv('inv-furnace-label');
    anvilOutputLabel.textContent = '产物';
    const anvilOutput = this.createSlot('anvil-output', 0);
    anvilOutput.classList.add('inv-output');
    anvilOutputColumn.append(anvilOutputLabel, anvilOutput);
    anvilRow.append(anvilTargetColumn, anvilMaterialColumn, anvilArrow, anvilOutputColumn);
    this.anvilNameInput = document.createElement('input');
    this.anvilNameInput.type = 'text';
    this.anvilNameInput.maxLength = 32;
    this.anvilNameInput.className = 'inv-anvil-name';
    this.anvilNameInput.placeholder = '重命名（可选）';
    this.anvilNameInput.addEventListener('input', () => {
      this.anvilName = this.anvilNameInput.value;
      this.render();
    });
    this.anvilCostEl = createDiv('inv-anvil-cost');
    this.anvilSectionEl.append(anvilLabel, anvilRow, this.anvilNameInput, this.anvilCostEl);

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
      this.brewingSectionEl,
      this.anvilSectionEl,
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
    const brewingMode = mode === 'brewing';
    const anvilMode = mode === 'anvil';
    const compactMode = chestMode || furnaceMode || brewingMode || anvilMode;
    this.chestSectionEl.classList.toggle('inv-hidden', !chestMode);
    this.furnaceSectionEl.classList.toggle('inv-hidden', !furnaceMode);
    this.brewingSectionEl.classList.toggle('inv-hidden', !brewingMode);
    this.anvilSectionEl.classList.toggle('inv-hidden', !anvilMode);
    this.topEl.classList.toggle('inv-hidden', compactMode);

    if (!compactMode) {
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
          : mode === 'brewing'
            ? '酿造台'
            : mode === 'anvil'
              ? '铁砧'
              : mode === 'workbench'
                ? '工作台'
                : '背包';
    this.noteEl.textContent =
      mode === 'chest'
        ? 'Shift 点击快速移动 · 右键分堆或放 1 个 · E / Esc 关闭'
        : mode === 'furnace'
          ? '放入可烧炼物与燃料 · 8 秒产出 1 个 · E / Esc 关闭'
          : mode === 'brewing'
            ? '3 个水瓶 + 材料 + 煤炭燃料 · 20 秒完成一批 · E / Esc 关闭'
            : mode === 'anvil'
              ? '同类工具合并耐久/附魔 · 或放入修理材料 · 消耗经验等级'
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

  /** 打开酿造台内容。 */
  openBrewing(state: BrewingState): void {
    this.brewingState = state;
    this.open('brewing');
  }

  refreshBrewing(): void {
    if (!this.opened || this.mode !== 'brewing') return;
    this.render();
  }

  /** 打开铁砧。输入物品由 UI 内存持有，关闭时返还背包。 */
  openAnvil(
    target: ItemStack | null = null,
    material: ItemStack | null = null,
    name = '',
  ): void {
    this.anvilTarget = target;
    this.anvilMaterial = material;
    this.anvilName = name;
    this.anvilNameInput.value = name;
    this.open('anvil');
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
      if (remaining <= 0) {
        this.craftGrid[index] = null;
      } else if (this.options.onDrop) {
        this.options.onDrop({ ...stack, count: remaining });
        this.craftGrid[index] = null;
      } else {
        stack.count = remaining;
      }
      returned = true;
    }

    if (this.cursor) {
      const stack = this.cursor;
      let remaining = this.addStackToInventory(stack);
      if (remaining > 0 && this.chestSlots) {
        remaining = this.addStackToChest({ ...stack, count: remaining });
      }
      if (remaining > 0 && this.options.onDrop) {
        this.options.onDrop({ ...stack, count: remaining });
        remaining = 0;
      }
      this.cursor = remaining > 0 ? { itemId: stack.itemId, count: remaining } : null;
      returned = true;
    }

    for (const stack of [this.anvilTarget, this.anvilMaterial]) {
      if (!stack) continue;
      const remaining = this.addStackToInventory(stack);
      if (remaining > 0) {
        if (this.options.onDrop) {
          this.options.onDrop({ ...stack, count: remaining });
        } else {
          // 背包满且没有掉落回调时退回光标，避免物品消失。
          this.cursor = this.cursor ?? { ...stack, count: remaining };
        }
      }
      returned = true;
    }

    if (returned) {
      this.render();
      this.options.onChange?.();
    }

    this.chestSlots = null;
    this.furnaceState = null;
    this.brewingState = null;
    this.anvilTarget = null;
    this.anvilMaterial = null;
    this.anvilName = '';
    this.anvilNameInput.value = '';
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

  private currentAnvilResult(): AnvilResult | null {
    return anvilResult(this.anvilTarget, this.anvilMaterial, this.anvilName);
  }

  private stackFor(area: UiSlotArea, index: number): ItemStack | null {
    if (area === 'craft') return this.craftGrid[index] ?? null;
    if (area === 'chest') return this.chestSlots?.[index] ?? null;
    if (area === 'armor') return this.inventory.getArmorSlot(index);
    if (area === 'furnace-input') return this.furnaceState?.input ?? null;
    if (area === 'furnace-fuel') return this.furnaceState?.fuel ?? null;
    if (area === 'furnace-output') return this.furnaceState?.output ?? null;
    if (area === 'brew-bottle') return this.brewingState?.bottles[index] ?? null;
    if (area === 'brew-ingredient') return this.brewingState?.ingredient ?? null;
    if (area === 'brew-fuel') return this.brewingState?.fuel ?? null;
    if (area === 'anvil-target') return this.anvilTarget;
    if (area === 'anvil-material') return this.anvilMaterial;
    if (area === 'anvil-output') return this.currentAnvilResult()?.result ?? null;
    if (area === 'output') {
      const recipe = this.currentRecipe();
      return recipe
        ? { itemId: recipe.result.itemId, count: recipe.result.count }
        : null;
    }
    if (area === 'main' || area === 'hotbar') {
      return this.inventory.getSlot(area, index);
    }
    return null;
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
      element.classList.toggle('enchanted', !!stack?.enchantments);
      element.classList.toggle(
        'inv-selected',
        area === 'hotbar' && index === this.inventory.selected,
      );
      element.classList.toggle(
        'has-result',
        (area === 'output' && recipe !== null) ||
          (area === 'furnace-output' && stack !== null) ||
          (area === 'anvil-output' && stack !== null),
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
        const details = `${itemDisplayName(stack)}${stack.count > 1 ? ` ×${stack.count}` : ''}${durabilityText}${enchantments ? ` · ${enchantments}` : ''}`;

        if (area === 'output') {
          element.title = `点击合成：${details}`;
        } else if (area === 'anvil-output') {
          element.title = `点击取出：${details}`;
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

    if (this.mode === 'brewing' && this.brewingState) {
      const state = this.brewingState;
      const brew = Math.max(0, Math.min(1, state.brewTime / BREW_SECONDS));
      this.brewingProgressEl.style.width = `${brew * 100}%`;
      const flame =
        state.fuelTotal > 0
          ? Math.max(0, Math.min(1, state.fuelTime / state.fuelTotal))
          : 0;
      this.brewingFlameEl.style.height = `${flame * 100}%`;
      this.brewingFlameEl.classList.toggle('active', flame > 0);
    }

    if (this.mode === 'anvil') {
      const result = this.currentAnvilResult();
      this.anvilCostEl.textContent = result
        ? `消耗 ${result.cost} 级经验`
        : '放入物品或材料以生成结果';
      this.anvilCostEl.classList.toggle('ready', !!result);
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

  private isValidBrewItem(area: UiSlotArea, itemId: number): boolean {
    if (area === 'brew-bottle') return itemId === Item.WATER_BOTTLE;
    if (area === 'brew-ingredient') return getBrewingRecipe(itemId) !== null;
    if (area === 'brew-fuel') return isBrewFuel(itemId);
    return false;
  }

  private mergeIntoBrewingSlot(
    slot: 'ingredient' | 'fuel',
    stack: ItemStack,
  ): number {
    if (!this.brewingState) return stack.count;
    const existing = this.brewingState[slot];
    if (!existing) {
      this.brewingState[slot] = stack;
      return 0;
    }
    if (existing.itemId !== stack.itemId) return stack.count;
    const def = getItemDef(stack.itemId);
    if (!def || existing.durability !== undefined || stack.durability !== undefined) {
      return stack.count;
    }
    const space = def.maxStack - existing.count;
    if (space <= 0) return stack.count;
    const moved = Math.min(space, stack.count);
    existing.count += moved;
    return stack.count - moved;
  }

  private moveToBrewing(stack: ItemStack): number {
    if (!this.brewingState) return stack.count;
    if (stack.itemId === Item.WATER_BOTTLE) {
      for (let index = 0; index < this.brewingState.bottles.length; index += 1) {
        if (this.brewingState.bottles[index]) continue;
        this.brewingState.bottles[index] = stack;
        return 0;
      }
      return stack.count;
    }
    if (getBrewingRecipe(stack.itemId)) {
      return this.mergeIntoBrewingSlot('ingredient', stack);
    }
    if (isBrewFuel(stack.itemId)) {
      return this.mergeIntoBrewingSlot('fuel', stack);
    }
    return stack.count;
  }

  private moveBrewSlotToInventory(area: UiSlotArea, index: number): void {
    if (!this.brewingState) return;
    let stack: ItemStack | null = null;
    if (area === 'brew-bottle') {
      stack = this.brewingState.bottles[index] ?? null;
      this.brewingState.bottles[index] = null;
    } else if (area === 'brew-ingredient') {
      stack = this.brewingState.ingredient;
      this.brewingState.ingredient = null;
    } else if (area === 'brew-fuel') {
      stack = this.brewingState.fuel;
      this.brewingState.fuel = null;
    }
    if (!stack) return;
    const remaining = this.addStackToInventory(stack);
    if (remaining > 0) {
      if (area === 'brew-bottle') this.brewingState.bottles[index] = { ...stack, count: remaining };
      else if (area === 'brew-ingredient') this.brewingState.ingredient = { ...stack, count: remaining };
      else this.brewingState.fuel = { ...stack, count: remaining };
    }
    this.commit();
  }

  private setAnvilTarget(stack: ItemStack | null): void {
    this.anvilTarget = stack;
    this.anvilName = stack?.name ?? '';
    this.anvilNameInput.value = this.anvilName;
  }

  private moveToAnvil(stack: ItemStack): number {
    if (!this.anvilTarget) {
      this.setAnvilTarget(stack);
      return 0;
    }
    if (!this.anvilMaterial) {
      this.anvilMaterial = stack;
      return 0;
    }
    return stack.count;
  }

  private takeAnvilOutput(): void {
    const result = this.currentAnvilResult();
    if (!result) return;
    if (this.xp.level < result.cost) return;
    if (this.inventory.addStack(result.result) > 0) return;

    this.xp.spendLevels(result.cost);
    this.anvilTarget = null;
    if (result.consumesMaterial && this.anvilMaterial) {
      this.anvilMaterial.count -= 1;
      if (this.anvilMaterial.count <= 0) this.anvilMaterial = null;
    }
    this.anvilName = '';
    this.anvilNameInput.value = '';
    this.commit();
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

    if (area === 'anvil-output') {
      this.takeAnvilOutput();
      return;
    }

    if (area === 'brew-bottle' || area === 'brew-ingredient' || area === 'brew-fuel') {
      if (event.shiftKey && !this.cursor && !right) {
        this.moveBrewSlotToInventory(area, index);
        return;
      }
      if (this.cursor && !this.isValidBrewItem(area, this.cursor.itemId)) return;
    }

    if (area === 'anvil-target' || area === 'anvil-material') {
      if (event.shiftKey && !this.cursor && !right) {
        const stack = area === 'anvil-target' ? this.anvilTarget : this.anvilMaterial;
        if (!stack) return;
        const remaining = this.addStackToInventory(stack);
        if (area === 'anvil-target') this.setAnvilTarget(remaining > 0 ? { ...stack, count: remaining } : null);
        else this.anvilMaterial = remaining > 0 ? { ...stack, count: remaining } : null;
        this.commit();
        return;
      }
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
      if (area === 'brew-bottle') return this.brewingState?.bottles[index] ?? null;
      if (area === 'brew-ingredient') return this.brewingState?.ingredient ?? null;
      if (area === 'brew-fuel') return this.brewingState?.fuel ?? null;
      if (area === 'anvil-target') return this.anvilTarget;
      if (area === 'anvil-material') return this.anvilMaterial;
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
      } else if (area === 'brew-bottle') {
        if (this.brewingState) this.brewingState.bottles[index] = stack;
      } else if (area === 'brew-ingredient') {
        if (this.brewingState) this.brewingState.ingredient = stack;
      } else if (area === 'brew-fuel') {
        if (this.brewingState) this.brewingState.fuel = stack;
      } else if (area === 'anvil-target') {
        this.setAnvilTarget(stack);
      } else if (area === 'anvil-material') {
        this.anvilMaterial = stack;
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
      if (this.mode === 'brewing' && (area === 'main' || area === 'hotbar')) {
        const stack = getStack();
        if (!stack) return;
        const before = stack.count;
        const remaining = this.moveToBrewing(stack);
        if (remaining === before) return;
        setStack(remaining > 0 ? { ...stack, count: remaining } : null);
        this.commit();
        return;
      }
      if (this.mode === 'anvil' && (area === 'main' || area === 'hotbar')) {
        const stack = getStack();
        if (!stack) return;
        if (this.moveToAnvil(stack) === stack.count) return;
        setStack(null);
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
