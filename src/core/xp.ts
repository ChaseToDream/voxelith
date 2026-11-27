export interface SerializedXp {
  level: number;
  xp: number;
  total: number;
}

/** 经验与等级：升级所需经验随等级缓慢增长。 */
export class XpSystem {
  level = 0;
  xp = 0;
  total = 0;

  get xpToNext(): number {
    return 7 + this.level * 2;
  }

  get progress(): number {
    return this.xpToNext > 0 ? this.xp / this.xpToNext : 0;
  }

  /** 返回本次提升的等级数。 */
  add(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    this.xp += Math.floor(amount);
    this.total += Math.floor(amount);
    let gained = 0;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      gained += 1;
    }
    return gained;
  }

  spendLevels(amount: number): boolean {
    if (!Number.isInteger(amount) || amount <= 0) return false;
    if (this.level < amount) return false;
    this.level -= amount;
    return true;
  }

  serialize(): SerializedXp {
    return { level: this.level, xp: this.xp, total: this.total };
  }

  restore(value: unknown): void {
    if (typeof value !== 'object' || value === null) return;
    const record = value as Record<string, unknown>;
    const level = Number.isInteger(record.level) ? Math.max(0, record.level as number) : 0;
    const total = Number.isFinite(record.total) ? Math.max(0, Math.floor(record.total as number)) : 0;
    let xp = Number.isFinite(record.xp) ? Math.max(0, Math.floor(record.xp as number)) : 0;

    this.level = level;
    this.total = total;
    while (xp >= 7 + this.level * 2) {
      xp -= 7 + this.level * 2;
      this.level += 1;
    }
    this.xp = xp;
  }
}
