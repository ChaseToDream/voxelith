import { MAX_AIR, MAX_ARMOR, MAX_FOOD, MAX_HEALTH } from '../core/vitals';
import type { Vitals } from '../core/vitals';

type IconState = 'full' | 'half' | 'empty';

interface IconPalette {
  fill: string;
  empty: string;
  second?: string;
  secondEmpty?: string;
  highlight?: { x: number; y: number; color: string };
}

const HEART_SHAPE = [
  '.11...11.',
  '.11...11.',
  '111111111',
  '111111111',
  '111111111',
  '.1111111.',
  '..11111..',
  '...111...',
  '....1....',
];

const ARMOR_SHAPE = [
  '..11111..',
  '.1111111.',
  '111111111',
  '111111111',
  '111111111',
  '111...111',
  '.11...11.',
  '.11...11.',
  '..1...1..',
];

const FOOD_SHAPE = [
  '.....1111',
  '....11111',
  '...111111',
  '..1111111',
  '..1111111',
  '..111111.',
  '..1111...',
  '.222.....',
  '22.......',
];

const HEART_PALETTE: IconPalette = {
  fill: '#e23b32',
  empty: '#3a2020',
  highlight: { x: 2, y: 1, color: '#ff958b' },
};

const ARMOR_PALETTE: IconPalette = {
  fill: '#dce6ef',
  empty: '#39424a',
  highlight: { x: 2, y: 2, color: '#f5f9ff' },
};

const FOOD_PALETTE: IconPalette = {
  fill: '#c96a32',
  empty: '#3d2b20',
  second: '#eadfc6',
  secondEmpty: '#4a4238',
  highlight: { x: 4, y: 2, color: '#e59a62' },
};

function iconSvg(
  shape: readonly string[],
  state: IconState,
  palette: IconPalette,
): string {
  const width = shape[0].length;
  const height = shape.length;
  let body = '';

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const char = shape[y][x];
      if (char === '.') continue;

      let color: string;
      const filled = state === 'full' || (state === 'half' && x < width / 2);
      const highlight = palette.highlight;

      if (filled && highlight && highlight.x === x && highlight.y === y) {
        color = highlight.color;
      } else if (!filled) {
        color = char === '2' ? (palette.secondEmpty ?? palette.empty) : palette.empty;
      } else {
        color = char === '2' ? (palette.second ?? palette.fill) : palette.fill;
      }

      body += `<rect x="${x}" y="${y}" width="1" height="1" fill="${color}"/>`;
    }
  }

  return `<svg class="vitals-icon" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}

function bubbleSvg(state: IconState): string {
  const fill = state === 'full' ? '#bfe9ff' : state === 'half' ? '#7fb8d4' : '#22343d';
  const shine = state === 'empty' ? 0.25 : 0.9;
  return (
    `<svg class="vitals-icon" viewBox="0 0 9 9" aria-hidden="true">` +
    `<circle cx="4.5" cy="4.5" r="3.6" fill="${fill}" stroke="#13232b" stroke-width="1"/>` +
    `<circle cx="3.2" cy="3.1" r="0.9" fill="#ffffff" opacity="${shine}"/>` +
    `</svg>`
  );
}

function statesFor(value: number, max: number, icons: number): IconState[] {
  const unit = max / icons;
  const states: IconState[] = [];
  for (let index = 0; index < icons; index += 1) {
    const lower = index * unit;
    if (value >= lower + unit - 1e-6) states.push('full');
    else if (value > lower + 1e-6) states.push('half');
    else states.push('empty');
  }
  return states;
}

function iconsHtml(
  states: readonly IconState[],
  kind: 'heart' | 'armor' | 'food' | 'air',
): string {
  let html = '';
  for (const state of states) {
    if (kind === 'air') html += bubbleSvg(state);
    else if (kind === 'heart') html += iconSvg(HEART_SHAPE, state, HEART_PALETTE);
    else if (kind === 'armor') html += iconSvg(ARMOR_SHAPE, state, ARMOR_PALETTE);
    else html += iconSvg(FOOD_SHAPE, state, FOOD_PALETTE);
  }
  return html;
}

/** MC 风格生存 HUD：护甲/红心在左，氧气/饥饿在右，位于快捷栏上方。 */
export class SurvivalHud {
  private readonly armorRow: HTMLElement;
  private readonly heartsRow: HTMLElement;
  private readonly airRow: HTMLElement;
  private readonly hungerRow: HTMLElement;
  private readonly hurt: HTMLElement;

  private lastHealth = -1;
  private lastArmor = -1;
  private lastFood = -1;
  private lastAir = -1;

  constructor(container: HTMLElement) {
    const root = document.createElement('div');
    root.className = 'vitals';

    const left = document.createElement('div');
    left.className = 'vitals-side vitals-left';
    this.armorRow = document.createElement('div');
    this.armorRow.className = 'vitals-row armor-row hidden';
    this.heartsRow = document.createElement('div');
    this.heartsRow.className = 'vitals-row hearts-row';
    left.append(this.armorRow, this.heartsRow);

    const right = document.createElement('div');
    right.className = 'vitals-side vitals-right';
    this.airRow = document.createElement('div');
    this.airRow.className = 'vitals-row air-row hidden';
    this.hungerRow = document.createElement('div');
    this.hungerRow.className = 'vitals-row hunger-row';
    right.append(this.airRow, this.hungerRow);

    root.append(left, right);
    container.appendChild(root);

    this.hurt = document.createElement('div');
    this.hurt.id = 'hurt';
    container.appendChild(this.hurt);
  }

  update(vitals: Vitals): void {
    const health = Math.max(0, Math.round(vitals.health * 2));
    if (health !== this.lastHealth) {
      this.lastHealth = health;
      this.heartsRow.innerHTML = iconsHtml(
        statesFor(health / 2, MAX_HEALTH, 10),
        'heart',
      );
    }

    const armor = Math.max(0, Math.round(vitals.armor));
    if (armor !== this.lastArmor) {
      this.lastArmor = armor;
      this.armorRow.innerHTML = iconsHtml(
        statesFor(armor, MAX_ARMOR, 10),
        'armor',
      );
    }
    this.armorRow.classList.toggle('hidden', armor <= 0);

    const food = Math.max(0, Math.round(vitals.food * 2));
    if (food !== this.lastFood) {
      this.lastFood = food;
      this.hungerRow.innerHTML = iconsHtml(
        statesFor(food / 2, MAX_FOOD, 10),
        'food',
      );
    }

    const air = Math.max(0, Math.round(vitals.air * 10));
    if (air !== this.lastAir) {
      this.lastAir = air;
      this.airRow.innerHTML = iconsHtml(
        statesFor(air / 10, MAX_AIR, 10),
        'air',
      );
    }
    this.airRow.classList.toggle('hidden', air >= MAX_AIR * 10);
  }

  flashHurt(): void {
    this.hurt.classList.remove('active');
    void this.hurt.offsetWidth;
    this.hurt.classList.add('active');
  }
}
