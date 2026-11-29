import { effectLabel } from '../core/effects';
import type { Vitals } from '../core/vitals';

/** 药水效果条：显示在快捷栏上方，最多展示 6 条。 */
export class EffectsHud {
  private readonly root: HTMLElement;
  private signature = '';

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'effects-hud hidden';
    container.appendChild(this.root);
  }

  update(vitals: Vitals): void {
    const signature = vitals.effects
      .map((effect) => `${effect.id}:${effect.amplifier}:${Math.ceil(effect.duration)}`)
      .join('|');
    if (signature === this.signature) return;
    this.signature = signature;

    this.root.replaceChildren();
    if (vitals.effects.length === 0) {
      this.root.classList.add('hidden');
      return;
    }

    for (const effect of vitals.effects.slice(0, 6)) {
      const chip = document.createElement('span');
      chip.className = `effect-chip effect-${effect.id}`;
      chip.textContent = effectLabel(effect);
      this.root.appendChild(chip);
    }
    this.root.classList.remove('hidden');
  }
}
