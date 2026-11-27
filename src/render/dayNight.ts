import * as THREE from 'three';
import { DAY_LENGTH_SECONDS, RENDER_DISTANCE } from '../core/constants';

const DAY_SKY = new THREE.Color(0x87ceeb);
const NIGHT_SKY = new THREE.Color(0x060a18);
const TWILIGHT_SKY = new THREE.Color(0xe08a5a);

const DAY_SUN = new THREE.Color(0xfff6e8);
const TWILIGHT_SUN = new THREE.Color(0xffa45c);
const MOON_LIGHT = new THREE.Color(0x9fb4e0);

const DAY_HEMI_SKY = new THREE.Color(0xffffff);
const NIGHT_HEMI_SKY = new THREE.Color(0x2a3558);
const DAY_HEMI_GROUND = new THREE.Color(0x445566);
const NIGHT_HEMI_GROUND = new THREE.Color(0x111522);

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function wrapTime(time: number): number {
  return ((time % 1) + 1) % 1;
}

/**
 * 昼夜循环：0=午夜、0.25=日出、0.5=正午、0.75=日落。
 * 只更新天空/雾/半球光/日月平行光，不触碰区块与网格数据。
 */
export class DayNightCycle {
  time: number;
  /** 当前日照强度 0..1，供刷怪/燃烧等玩法使用。 */
  daylight = 1;

  private readonly sky = new THREE.Color();
  private readonly fog: THREE.Fog;
  private readonly hemisphere: THREE.HemisphereLight;
  private readonly sun: THREE.DirectionalLight;
  private readonly moon: THREE.DirectionalLight;

  constructor(scene: THREE.Scene, initialTime = 0.35) {
    this.time = wrapTime(initialTime);

    scene.background = this.sky;

    const viewBlocks = RENDER_DISTANCE * 16;
    this.fog = new THREE.Fog(0xffffff, viewBlocks * 0.62, viewBlocks * 0.98);
    this.fog.color = this.sky;
    scene.fog = this.fog;

    this.hemisphere = new THREE.HemisphereLight(0xffffff, 0x445566, 1);
    scene.add(this.hemisphere);

    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.position.set(60, 110, 35);
    scene.add(this.sun);

    this.moon = new THREE.DirectionalLight(0x9fb4e0, 0.15);
    this.moon.color.copy(MOON_LIGHT);
    this.moon.position.set(-60, -110, -35);
    scene.add(this.moon);

    this.apply();
  }

  update(dt: number): void {
    if (dt <= 0) return;
    this.time = wrapTime(this.time + dt / DAY_LENGTH_SECONDS);
    this.apply();
  }

  setTime(time: number): void {
    this.time = wrapTime(time);
    this.apply();
  }

  getClock(): string {
    const totalMinutes = Math.floor(this.time * 24 * 60);
    const hours = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
    const minutes = String(totalMinutes % 60).padStart(2, '0');
    return `${hours}:${minutes}`;
  }

  private apply(): void {
    const angle = (this.time - 0.25) * Math.PI * 2;
    const elevation = Math.sin(angle);

    const daylight = smoothstep(-0.08, 0.28, elevation);
    const twilight = 1 - Math.min(1, Math.abs(elevation) / 0.32);
    this.daylight = daylight;

    this.sky.copy(NIGHT_SKY).lerp(DAY_SKY, daylight);
    this.sky.lerp(TWILIGHT_SKY, twilight * 0.55);

    this.sun.position.set(Math.cos(angle) * 110, Math.sin(angle) * 110, 40);
    this.moon.position.set(-Math.cos(angle) * 110, -Math.sin(angle) * 110, -40);

    this.sun.color.copy(DAY_SUN).lerp(TWILIGHT_SUN, twilight);
    this.sun.intensity = 0.95 * daylight;
    this.moon.intensity = 0.18 * (1 - daylight);

    this.hemisphere.intensity = 0.22 + 0.78 * daylight;
    this.hemisphere.color.copy(NIGHT_HEMI_SKY).lerp(DAY_HEMI_SKY, daylight);
    this.hemisphere.groundColor.copy(NIGHT_HEMI_GROUND).lerp(DAY_HEMI_GROUND, daylight);
  }
}
