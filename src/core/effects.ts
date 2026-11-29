/** 药水效果：只保留与现有玩法直接相关的几种。 */
export const Effect = {
  SPEED: 'speed',
  STRENGTH: 'strength',
  POISON: 'poison',
  RESISTANCE: 'resistance',
  REGENERATION: 'regeneration',
} as const;

export type EffectId = (typeof Effect)[keyof typeof Effect];

export interface ActiveEffect {
  id: EffectId;
  /** 剩余秒数。 */
  duration: number;
  /** 0 = I，1 = II…… */
  amplifier: number;
}

export const EFFECT_NAMES: Readonly<Record<EffectId, string>> = {
  speed: '迅捷',
  strength: '力量',
  poison: '中毒',
  resistance: '抗性',
  regeneration: '生命恢复',
};

export function isEffectId(value: unknown): value is EffectId {
  return (
    value === Effect.SPEED ||
    value === Effect.STRENGTH ||
    value === Effect.POISON ||
    value === Effect.RESISTANCE ||
    value === Effect.REGENERATION
  );
}

export function sanitizeEffects(value: unknown): ActiveEffect[] {
  if (!Array.isArray(value)) return [];
  const result: ActiveEffect[] = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const record = entry as Record<string, unknown>;
    if (!isEffectId(record.id)) continue;
    const duration = Number.isFinite(record.duration)
      ? Math.max(0, Math.min(3600, Math.floor(record.duration as number)))
      : 0;
    const amplifier = Number.isInteger(record.amplifier)
      ? Math.max(0, Math.min(4, record.amplifier as number))
      : 0;
    if (duration <= 0) continue;
    result.push({ id: record.id, duration, amplifier });
  }
  return result;
}

export function effectLabel(effect: ActiveEffect): string {
  return `${EFFECT_NAMES[effect.id]} ${effect.amplifier > 0 ? 'II' : 'I'} · ${Math.ceil(effect.duration)}s`;
}
