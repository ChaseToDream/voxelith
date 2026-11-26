import { HOTBAR_BLOCKS, getBlockDef } from '../core/blocks';

export interface HotbarOptions {
  index?: number;
  onChange?: (index: number, blockId: number) => void;
}

/** 9 格快捷栏：数字键与滚轮切换，图标直接使用原始 Kenney 切片。 */
export class Hotbar {
  private readonly label: HTMLElement;
  private readonly root: HTMLElement;
  private readonly slots: HTMLElement[] = [];
  private readonly onChange?: (index: number, blockId: number) => void;
  private index = 0;

  constructor(container: HTMLElement, options: HotbarOptions = {}) {
    this.onChange = options.onChange;

    this.label = document.createElement('div');
    this.label.className = 'hotbar-label';

    this.root = document.createElement('div');
    this.root.className = 'hotbar';

    HOTBAR_BLOCKS.forEach((blockId, slotIndex) => {
      const def = getBlockDef(blockId);
      const slot = document.createElement('div');
      slot.className = 'hotbar-slot';

      const image = document.createElement('img');
      image.src = `/assets/kenney/tiles/${def.side}.png`;
      image.alt = def.name;
      image.draggable = false;

      const number = document.createElement('span');
      number.className = 'hotbar-num';
      number.textContent = String(slotIndex + 1);

      slot.append(image, number);
      this.slots.push(slot);
      this.root.appendChild(slot);
    });

    container.append(this.label, this.root);
    this.setIndex(options.index ?? 0, false);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  get selectedIndex(): number {
    return this.index;
  }

  get selectedBlock(): number {
    return HOTBAR_BLOCKS[this.index];
  }

  get selectedName(): string {
    return getBlockDef(this.selectedBlock).name;
  }

  setIndex(index: number, notify = true): void {
    const count = HOTBAR_BLOCKS.length;
    const next = ((index % count) + count) % count;
    if (next === this.index && this.slots[this.index]?.classList.contains('selected')) return;

    this.index = next;
    this.slots.forEach((slot, slotIndex) => {
      slot.classList.toggle('selected', slotIndex === next);
    });
    this.label.textContent = this.selectedName;

    if (notify) this.onChange?.(next, this.selectedBlock);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.code.startsWith('Digit')) {
      const digit = Number(event.code.slice(5));
      if (digit >= 1 && digit <= HOTBAR_BLOCKS.length) {
        this.setIndex(digit - 1);
      }
      return;
    }

    if (event.code === 'KeyE') {
      event.preventDefault();
      this.setIndex(this.index + 1);
    }
  };

  private readonly handleWheel = (event: WheelEvent): void => {
    if (event.deltaY === 0) return;
    event.preventDefault();
    this.setIndex(this.index + (event.deltaY > 0 ? 1 : -1));
  };
}
