import './styles.css';
import * as THREE from 'three';
import { Block, getBlockDef, getBlockDrop } from './core/blocks';
import { BrewingStore, brewingKey } from './core/brewing';
import { ChestStore, chestKey } from './core/chests';
import {
  CHUNK_X,
  CHUNK_Z,
  DEFAULT_WORLD_TIME,
  MAX_DELTA,
  MAX_RAY_DISTANCE,
  WATER_LEVEL,
} from './core/constants';
import { DropSystem } from './core/drops';
import { FurnaceStore, furnaceKey } from './core/furnaces';
import { Inventory } from './core/inventory';
import { MeshScheduler } from './core/meshScheduler';
import { MobSystem } from './core/mobs';
import { createSeed, terrainHeight } from './core/noise';
import { getItemDef, Item } from './core/items';
import type { ToolInfo } from './core/items';
import { raycastLiquids, raycastVoxels } from './core/raycast';
import type { RaycastHit } from './core/raycast';
import { clearSave, loadSave, writeSave } from './core/save';
import { WorkerPool } from './core/workerPool';
import { fallDamageFor, MAX_FOOD, MAX_HEALTH, Vitals } from './core/vitals';
import type { DamageSource } from './core/vitals';
import { World } from './core/world';
import { XpSystem } from './core/xp';
import { XpOrbSystem } from './core/xpOrbs';
import { PlayerControls } from './player/controls';
import { placeBlock } from './player/interaction';
import { Player } from './player/player';
import { buildAtlas } from './render/atlas';
import { ChunkRenderer } from './render/chunkRenderer';
import { DropRenderer } from './render/dropRenderer';
import { MobRenderer } from './render/mobRenderer';
import { createWorldScene } from './render/scene';
import { SelectionBox } from './render/selection';
import { XpOrbRenderer } from './render/xpOrbRenderer';
import { DebugPanel } from './ui/debug';
import { EffectsHud } from './ui/effectsHud';
import { EnchantingUI } from './ui/enchanting';
import { Hotbar } from './ui/hotbar';
import { InventoryUI } from './ui/inventory';
import { SurvivalHud } from './ui/survivalHud';

interface VoxelithDevApi {
  getStats: () => unknown;
  getPlayer: () => unknown;
  getBlock: (x: number, y: number, z: number) => number;
  setBlock: (x: number, y: number, z: number, id: number) => boolean;
  getTime: () => number;
  setTime: (time: number) => void;
  teleport: (x: number, y: number, z: number) => void;
  flushSave: () => void;
  getInventory: () => unknown;
  getVitals: () => unknown;
  damage: (amount: number) => number;
  getXp: () => unknown;
  addXp: (amount: number) => number;
  getMobs: () => unknown;
  getFurnace: (x: number, y: number, z: number) => unknown;
  getBrewing: (x: number, y: number, z: number) => unknown;
  giveItem: (itemId: number, count: number) => number;
  getDrops: () => unknown;
  spawnDrop: (itemId: number, count: number, x: number, y: number, z: number) => number | null;
  clearDrops: () => void;
  getChest: (x: number, y: number, z: number) => unknown;
}

declare global {
  interface Window {
    __voxelith?: VoxelithDevApi;
  }
}

const DEATH_MESSAGES: Readonly<Record<DamageSource, string>> = {
  fall: '死因：摔落伤害',
  drown: '死因：溺水',
  starve: '死因：饥饿',
  mob: '死因：被僵尸击杀',
  poison: '死因：中毒',
  generic: '死因：未知伤害',
};

const FACING_NAMES = ['北', '东', '南', '西'];

const ORE_BLOCKS: ReadonlySet<number> = new Set([
  Block.COAL_ORE,
  Block.IRON_ORE,
  Block.GOLD_ORE,
  Block.DIAMOND_ORE,
  Block.REDSTONE_ORE,
  Block.LAPIS_ORE,
]);

const SILK_TOUCH_BLOCKS: ReadonlySet<number> = new Set([
  ...ORE_BLOCKS,
  Block.GLASS,
  Block.STONE,
  Block.GRASS,
]);

function getFacing(yaw: number): { name: string; degrees: number } {
  const degrees = ((((-yaw * 180) / Math.PI) % 360) + 360) % 360;
  return { name: FACING_NAMES[Math.round(degrees / 90) % 4], degrees };
}

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#gl');
  if (!canvas) throw new Error('canvas #gl not found');

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const saved = loadSave();
  const { scene, camera, dayNight } = createWorldScene(
    saved?.worldTime ?? DEFAULT_WORLD_TIME,
  );
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  camera.rotation.order = 'YXZ';

  const atlas = await buildAtlas(renderer.capabilities.getMaxAnisotropy());
  const chunkRenderer = new ChunkRenderer(scene, atlas.texture);
  const selection = new SelectionBox(scene);
  const drops = new DropSystem();
  drops.restoreDrops(saved?.drops ?? []);
  const chestStore = new ChestStore();
  chestStore.restore(saved?.chests ?? {});
  const furnaceStore = new FurnaceStore();
  furnaceStore.restore(saved?.furnaces ?? {});
  const brewingStore = new BrewingStore();
  brewingStore.restore(saved?.brewing ?? {});
  const xp = new XpSystem();
  xp.restore(saved?.xp);
  const xpOrbs = new XpOrbSystem();
  const dropRenderer = new DropRenderer(scene, atlas);
  const xpOrbRenderer = new XpOrbRenderer(scene);
  const mobRenderer = new MobRenderer(scene);

  const pool = new WorkerPool();
  let scheduler!: MeshScheduler;

  let saveTimer: number | null = null;
  let suppressSave = false;

  function flushSave(): void {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }

    writeSave({
      seed: world.seed,
      worldTime: dayNight.time,
      player: {
        x: player.x,
        y: player.y,
        z: player.z,
        yaw: player.yaw,
        pitch: player.pitch,
        fly: player.fly,
      },
      inventory: inventory.serialize(),
      drops: drops.exportDrops(),
      chests: chestStore.serialize(),
      furnaces: furnaceStore.serialize(),
      brewing: brewingStore.serialize(),
      xp: xp.serialize(),
      vitals: vitals.serialize(),
      edits: world.exportEdits(),
    });
  }

  function scheduleSave(): void {
    if (saveTimer !== null) clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      flushSave();
    }, 5000);
  }

  const world = new World(
    saved?.seed ?? createSeed(),
    {
      onChunkLoaded: (chunk) => scheduler.markChunkAndNeighbors(chunk.cx, chunk.cz),
      onChunkUnloaded: (chunk) => {
        scheduler.forget(chunk.cx, chunk.cz);
        chunkRenderer.removeChunk(chunk.cx, chunk.cz);
      },
      onChunkEdited: (chunk) => {
        scheduler.markChunkAndNeighbors(chunk.cx, chunk.cz);
        scheduleSave();
      },
    },
    pool,
  );

  if (saved) world.importEdits(saved.edits);

  scheduler = new MeshScheduler(world, pool, {
    onMeshReady: (cx, cz, mesh) => chunkRenderer.setChunk(cx, cz, mesh),
    onMeshRemoved: (cx, cz) => chunkRenderer.removeChunk(cx, cz),
  });

  const spawnX = saved?.player.x ?? 8.5;
  const spawnZ = saved?.player.z ?? 8.5;
  const groundY = terrainHeight(Math.floor(spawnX), Math.floor(spawnZ), world.seed);
  const defaultSpawnY = Math.max(groundY + 3, WATER_LEVEL + 2);
  const player = new Player(spawnX, saved?.player.y ?? defaultSpawnY, spawnZ);

  if (saved) {
    player.yaw = saved.player.yaw;
    player.pitch = saved.player.pitch;
    player.fly = saved.player.fly;
  } else {
    player.pitch = -0.3;
  }

  scheduler.update(player.x, player.z);

  const bootEl = document.querySelector<HTMLElement>('#boot');
  const bootMsg = document.querySelector<HTMLElement>('#bootMsg');
  const bootBar = document.querySelector<HTMLElement>('#bootBar');
  const hudEl = document.querySelector<HTMLElement>('#hud');
  const hintEl = document.querySelector<HTMLElement>('#hint');
  if (!hudEl) throw new Error('#hud not found');

  const inventory = saved ? new Inventory() : Inventory.createEmpty();
  if (saved) inventory.deserialize(saved.inventory);

  let inventoryOpen = false;

  const hotbar = new Hotbar(hudEl, inventory, {
    canSelect: () => !inventoryOpen,
    onChange: () => {
      resetMining();
      if (eating) stopEating();
      scheduleSave();
    },
  });

  const inventoryUI = new InventoryUI(document.body, inventory, xp, {
    onChange: afterInventoryChange,
    onDrop: (stack) => {
      drops.spawnStack(stack, player.x, player.y + 1, player.z, {
        vx: (Math.random() - 0.5) * 2,
        vy: 2,
        vz: (Math.random() - 0.5) * 2,
      });
    },
  });
  inventoryUI.closeRequest = closeInventory;

  const enchanting = new EnchantingUI(document.body, inventory, xp, {
    onChange: afterInventoryChange,
  });
  enchanting.closeRequest = closeInventory;

  function afterInventoryChange(): void {
    hotbar.refresh();
    inventoryUI.refresh();
    enchanting.refresh();
    vitals.setArmor(inventory.getArmorPoints());
    vitals.setProtection(inventory.getProtectionLevel());
    vitals.setRespiration(inventory.getRespirationLevel());
    survivalHud.update(vitals);
    updateXpHud();
    scheduleSave();
  }

  const pauseEl = document.querySelector<HTMLElement>('#pause');
  const pauseSeedEl = document.querySelector<HTMLElement>('#pauseSeed');
  const resumeBtn = document.querySelector<HTMLButtonElement>('#pauseResume');
  const resetBtn = document.querySelector<HTMLButtonElement>('#pauseReset');

  let ready = false;
  let paused = false;
  let everLocked = false;
  let resetArmed = false;
  let resetTimer: number | null = null;
  let currentHit: RaycastHit | null = null;
  let dead = false;
  let leftDown = false;
  let rightDown = false;
  let attackCooldown = 0;
  let spawnTimer = 0;
  let furnaceUiTimer = 0;
  let mining: { x: number; y: number; z: number; elapsed: number; total: number } | null =
    null;
  let eating: { itemId: number; elapsed: number } | null = null;
  /** 重生后等待出生区块生成，避免穿过未加载地形。 */
  let waitingForSpawnChunk = false;

  const deathEl = document.querySelector<HTMLElement>('#death');
  const deathCauseEl = document.querySelector<HTMLElement>('#deathCause');
  const deathRespawnBtn = document.querySelector<HTMLButtonElement>('#deathRespawn');

  const survivalHud = new SurvivalHud(hudEl);
  const effectsHud = new EffectsHud(hudEl);
  const vitals = new Vitals(saved?.vitals, {
    onDamage: () => survivalHud.flashHurt(),
    onDeath: (source) => handleDeath(source),
  });
  vitals.setArmor(inventory.getArmorPoints());
  vitals.setProtection(inventory.getProtectionLevel());
  vitals.setRespiration(inventory.getRespirationLevel());
  survivalHud.update(vitals);
  effectsHud.update(vitals);

  const actionProgressEl = document.querySelector<HTMLElement>('#action-progress');
  const actionFillEl = document.querySelector<HTMLElement>('#actionFill');
  const xpLevelEl = document.querySelector<HTMLElement>('#xp-level');
  const xpFillEl = document.querySelector<HTMLElement>('#xpFill');

  function updateXpHud(): void {
    if (xpLevelEl) xpLevelEl.textContent = xp.level > 0 ? `Lv ${xp.level}` : '';
    if (xpFillEl) xpFillEl.style.width = `${Math.max(0, Math.min(1, xp.progress)) * 100}%`;
  }

  function showActionProgress(fraction: number, kind: 'mining' | 'eating'): void {
    if (!actionProgressEl || !actionFillEl) return;
    actionProgressEl.classList.remove('hidden');
    actionProgressEl.classList.toggle('eating', kind === 'eating');
    actionFillEl.style.width = `${Math.max(0, Math.min(1, fraction)) * 100}%`;
  }

  function hideActionProgress(): void {
    actionProgressEl?.classList.add('hidden');
    if (actionFillEl) actionFillEl.style.width = '0%';
  }

  updateXpHud();

  const mobs = new MobSystem({
    onDrop: (itemId, count, x, y, z) => {
      drops.spawn(itemId, count, x, y, z, {
        vx: (Math.random() - 0.5) * 1.2,
        vy: 2,
        vz: (Math.random() - 0.5) * 1.2,
      });
    },
    onXp: (value, x, y, z) => {
      xpOrbs.spawn(value, x, y, z);
    },
    onAttackPlayer: (damage, mob) => {
      const thorns = inventory.getThornsLevel();
      if (thorns > 0) {
        mobs.damage(
          mob,
          thorns * 1.5,
          mob.x - player.x,
          mob.z - player.z,
          2,
        );
      }
      vitals.damage(damage, 'mob');
      survivalHud.flashHurt();
    },
  });

  function setPaused(value: boolean): void {
    if (value && dead) return;
    paused = value;
    if (value) {
      leftDown = false;
      rightDown = false;
      resetMining();
      if (eating) stopEating();
    }
    pauseEl?.classList.toggle('hidden', !value);
    if (value) {
      if (pauseSeedEl) {
        pauseSeedEl.textContent = `种子 ${world.seed} · 时间 ${dayNight.getClock()}`;
      }
      flushSave();
    }
  }

  const controls = new PlayerControls(canvas, player, {
    onStart: () => hintEl?.classList.add('hidden'),
    onLockChange: (locked) => {
      if (inventoryOpen || dead) return;

      if (locked) {
        everLocked = true;
        setPaused(false);
        hintEl?.classList.add('hidden');
        return;
      }

      if (!ready) return;
      if (everLocked) {
        setPaused(true);
        return;
      }

      if (hintEl) {
        hintEl.textContent =
          '点击画面继续 · 空手撸树 → 木板 → 工作台 → 木镐 · 左键长按挖掘 · 右键放置/进食 · E 背包 · F3 调试 · Esc 暂停';
        hintEl.classList.remove('hidden');
      }
    },
  });

  resumeBtn?.addEventListener('click', () => {
    resumeGame();
  });

  function resumeGame(): void {
    if (dead) return;
    setPaused(false);
    requestPointerLock();
  }

  function requestPointerLock(): void {
    if (!canvas) return;
    try {
      const result = canvas.requestPointerLock() as unknown;
      if (result instanceof Promise) result.catch(() => undefined);
    } catch {
      // 指针锁不可用时保持键盘可玩。
    }
  }

  function dropInventoryOnDeath(): void {
    const x = player.x;
    const y = player.y + 1;
    const z = player.z;
    const spawn = (stack: NonNullable<(typeof inventory.hotbar)[number]>): void => {
      drops.spawnStack(stack, x, y, z, {
        vx: (Math.random() - 0.5) * 2.4,
        vy: 2.4,
        vz: (Math.random() - 0.5) * 2.4,
      });
    };

    for (const stack of inventory.hotbar) if (stack) spawn(stack);
    for (const stack of inventory.main) if (stack) spawn(stack);
    for (const stack of inventory.armor) if (stack) spawn(stack);
    inventory.clearItems();
    hotbar.refresh();
  }

  function handleDeath(source: DamageSource): void {
    if (dead) return;
    dead = true;
    waitingForSpawnChunk = false;
    leftDown = false;
    rightDown = false;
    mining = null;
    eating = null;
    hideActionProgress();
    dropInventoryOnDeath();
    if (deathCauseEl) {
      deathCauseEl.textContent = `${DEATH_MESSAGES[source]} · 物品已掉落在死亡地点`;
    }
    deathEl?.classList.remove('hidden');
    hintEl?.classList.add('hidden');
    setPaused(false);
    if (document.pointerLockElement) document.exitPointerLock();
    survivalHud.update(vitals);
    scheduleSave();
  }

  function respawnPlayer(): void {
    if (!dead) return;

    vitals.reset();
    vitals.setArmor(inventory.getArmorPoints());
    vitals.setProtection(inventory.getProtectionLevel());
    vitals.setRespiration(inventory.getRespirationLevel());
    player.respawn(world);
    dead = false;
    waitingForSpawnChunk =
      !world.getChunk(
        Math.floor(player.x / CHUNK_X),
        Math.floor(player.z / CHUNK_Z),
      );
    deathEl?.classList.add('hidden');
    survivalHud.update(vitals);
    scheduleSave();
    requestPointerLock();
  }

  deathRespawnBtn?.addEventListener('click', respawnPlayer);

  function selectedTool(): ToolInfo | undefined {
    const stack = inventory.getSelectedStack();
    return stack ? getItemDef(stack.itemId)?.tool : undefined;
  }

  function canHarvestBlock(def: ReturnType<typeof getBlockDef>): boolean {
    const minTier = def.minTier ?? 0;
    if (minTier === 0) return true;
    const tool = selectedTool();
    return !!tool && tool.type === def.tool && tool.tier >= minTier;
  }

  function miningSpeed(def: ReturnType<typeof getBlockDef>): number {
    const stack = inventory.getSelectedStack();
    const tool = stack ? getItemDef(stack.itemId)?.tool : undefined;
    const waterPenalty =
      player.isHeadInWater(world) && inventory.getAquaAffinityLevel() === 0 ? 0.2 : 1;
    if (!tool) return waterPenalty;
    if (def.tool && tool.type !== def.tool) return waterPenalty;
    if (tool.tier < (def.minTier ?? 0)) return waterPenalty;
    const efficiency = stack?.enchantments?.efficiency ?? 0;
    return tool.speed * (1 + efficiency * 0.25) * waterPenalty;
  }

  function dropStackAt(stack: NonNullable<(typeof inventory.hotbar)[number]>, x: number, y: number, z: number): void {
    drops.spawnStack(stack, x, y, z, {
      vx: (Math.random() - 0.5) * 2,
      vy: 2.2,
      vz: (Math.random() - 0.5) * 2,
    });
  }

  function breakBlockAt(hit: RaycastHit): void {
    const def = getBlockDef(hit.blockId);
    if (!def.breakable) return;

    if (hit.blockId === Block.CHEST) {
      const contents = chestStore.remove(chestKey(hit.x, hit.y, hit.z));
      if (contents) {
        for (const slot of contents) {
          if (slot) dropStackAt(slot, hit.x + 0.5, hit.y + 0.8, hit.z + 0.5);
        }
      }
    }

    if (hit.blockId === Block.FURNACE) {
      const state = furnaceStore.remove(furnaceKey(hit.x, hit.y, hit.z));
      if (state) {
        for (const slot of [state.input, state.fuel, state.output]) {
          if (slot) dropStackAt(slot, hit.x + 0.5, hit.y + 0.8, hit.z + 0.5);
        }
      }
    }

    if (hit.blockId === Block.BREWING_STAND) {
      const state = brewingStore.remove(brewingKey(hit.x, hit.y, hit.z));
      if (state) {
        for (const slot of [state.ingredient, state.fuel, ...state.bottles]) {
          if (slot) dropStackAt(slot, hit.x + 0.5, hit.y + 0.8, hit.z + 0.5);
        }
      }
    }

    const tool = selectedTool();
    const stack = inventory.getSelectedStack();
    const enchantments = stack?.enchantments;
    const silkTouch = (enchantments?.silk_touch ?? 0) > 0;
    const fortune = enchantments?.fortune ?? 0;
    const harvest = canHarvestBlock(def);
    world.setBlock(hit.x, hit.y, hit.z, Block.AIR);

    if (harvest) {
      if (silkTouch && SILK_TOUCH_BLOCKS.has(hit.blockId)) {
        drops.spawn(hit.blockId, 1, hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, {
          vx: (Math.random() - 0.5) * 1.2,
          vy: 2.4,
          vz: (Math.random() - 0.5) * 1.2,
        });
      } else {
        const drop = getBlockDrop(hit.blockId);
        if (drop) {
          let count = drop.count;
          if (ORE_BLOCKS.has(hit.blockId) && fortune > 0) {
            count += Math.floor(Math.random() * (fortune + 1));
          }
          drops.spawn(drop.itemId, count, hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, {
            vx: (Math.random() - 0.5) * 1.2,
            vy: 2.4,
            vz: (Math.random() - 0.5) * 1.2,
          });
        }
      }
      if (hit.blockId === Block.LEAVES && Math.random() < 0.15) {
        drops.spawn(Item.APPLE, 1, hit.x + 0.5, hit.y + 0.8, hit.z + 0.5, {
          vx: (Math.random() - 0.5) * 1.2,
          vy: 2.2,
          vz: (Math.random() - 0.5) * 1.2,
        });
      }
      if (def.xp) xpOrbs.spawn(def.xp, hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    }

    if (tool) {
      inventory.damageSelectedTool(1);
      afterInventoryChange();
    } else {
      scheduleSave();
    }
    vitals.addExhaustion(0.02);
  }

  function resetMining(): void {
    mining = null;
    hideActionProgress();
  }

  function updateMining(dt: number): void {
    if (!leftDown) {
      resetMining();
      return;
    }

    if (!currentHit) {
      resetMining();
      return;
    }

    const def = getBlockDef(currentHit.blockId);
    if (!def.breakable || !Number.isFinite(def.hardness)) {
      resetMining();
      return;
    }

    if (
      !mining ||
      mining.x !== currentHit.x ||
      mining.y !== currentHit.y ||
      mining.z !== currentHit.z
    ) {
      const stack = inventory.getSelectedStack();
      const tool = stack ? getItemDef(stack.itemId)?.tool : undefined;
      const matching =
        !!tool &&
        !!def.tool &&
        tool.type === def.tool &&
        tool.tier >= (def.minTier ?? 0);
      const total = matching
        ? (def.hardness * 1.5) / Math.max(miningSpeed(def), 0.1)
        : def.hardness * ((def.minTier ?? 0) > 0 ? 5 : 1.5);
      mining = {
        x: currentHit.x,
        y: currentHit.y,
        z: currentHit.z,
        elapsed: 0,
        total: Math.max(0.05, total),
      };
    }

    mining.elapsed += dt;
    showActionProgress(mining.elapsed / mining.total, 'mining');
    if (mining.elapsed >= mining.total) {
      breakBlockAt(currentHit);
      resetMining();
    }
  }

  function startEating(): boolean {
    const stack = inventory.getSelectedStack();
    const def = stack ? getItemDef(stack.itemId) : undefined;
    if (!stack || (!def?.food && !def?.drink)) return false;
    if (def.food && vitals.food >= MAX_FOOD && !def.food.heal) return false;
    eating = { itemId: stack.itemId, elapsed: 0 };
    rightDown = true;
    return true;
  }

  function tryFillBottle(): boolean {
    const stack = inventory.getSelectedStack();
    if (!stack || stack.itemId !== Item.GLASS_BOTTLE) return false;

    camera.getWorldDirection(lookDirection);
    const hit = raycastLiquids(
      world,
      camera.position.x,
      camera.position.y,
      camera.position.z,
      lookDirection.x,
      lookDirection.y,
      lookDirection.z,
      MAX_RAY_DISTANCE,
    );
    if (!hit || hit.blockId !== Block.WATER) return false;

    if (stack.count > 1 && !inventory.hasSpaceFor(Item.WATER_BOTTLE, 1)) return false;
    if (stack.count === 1) {
      inventory.setSlot('hotbar', inventory.selected, {
        itemId: Item.WATER_BOTTLE,
        count: 1,
      });
    } else {
      stack.count -= 1;
      inventory.add(Item.WATER_BOTTLE, 1);
    }
    afterInventoryChange();
    return true;
  }

  function stopEating(): void {
    eating = null;
    sparkEatingUi();
  }

  function sparkEatingUi(): void {
    if (mining) showActionProgress(mining.elapsed / mining.total, 'mining');
    else hideActionProgress();
  }

  function updateEating(dt: number): void {
    if (!rightDown || !eating) {
      if (eating) stopEating();
      return;
    }

    const stack = inventory.getSelectedStack();
    if (!stack || stack.itemId !== eating.itemId) {
      stopEating();
      return;
    }

    eating.elapsed += dt;
    showActionProgress(eating.elapsed / 1.6, 'eating');
    if (eating.elapsed < 1.6) return;

    const def = getItemDef(stack.itemId);
    if (!def?.food && !def?.drink) {
      stopEating();
      return;
    }

    if (def.food) {
      if (def.food.heal) vitals.heal(def.food.heal);
      if (vitals.food < MAX_FOOD) vitals.eat(def.food.hunger, def.food.saturation);
    }

    if (def.drink) {
      if (def.drink.heal) vitals.heal(def.drink.heal);
      for (const effect of def.drink.effects ?? []) vitals.addEffect(effect);
    }

    const returnItem = def.drink?.returnItem;
    inventory.consumeSelected(1);
    if (returnItem !== undefined) {
      if (inventory.add(returnItem, 1) > 0) {
        drops.spawn(returnItem, 1, player.x, player.y + 1, player.z, {
          vx: (Math.random() - 0.5) * 1.2,
          vy: 2,
          vz: (Math.random() - 0.5) * 1.2,
        });
      }
    }
    afterInventoryChange();
    effectsHud.update(vitals);
    survivalHud.update(vitals);
    scheduleSave();
    eating = null;
    rightDown = false;
    hideActionProgress();
  }

  function attackMob(): boolean {
    camera.getWorldDirection(lookDirection);
    const hit = mobs.raycast(
      camera.position.x,
      camera.position.y,
      camera.position.z,
      lookDirection.x,
      lookDirection.y,
      lookDirection.z,
      3.6,
    );
    if (!hit) return false;
    if (currentHit && currentHit.distance < hit.distance) return false;
    if (attackCooldown > 0) return true;

    attackCooldown = 0.55;
    const stack = inventory.getSelectedStack();
    const tool = stack ? getItemDef(stack.itemId)?.tool : undefined;
    const sharpness = stack?.enchantments?.sharpness ?? 0;
    const damage = (tool?.attackDamage ?? 1) + sharpness + vitals.getAttackBonus();
    const dx = hit.mob.x - player.x;
    const dz = hit.mob.z - player.z;
    mobs.setLooting(stack?.enchantments?.looting ?? 0);
    const knockback = stack?.enchantments?.knockback ?? 0;
    mobs.damage(hit.mob, damage, dx, dz, 5.5 + knockback * 2);

    if (tool) {
      inventory.damageSelectedTool(1);
      afterInventoryChange();
    }
    return true;
  }

  function openFurnace(hit: RaycastHit): void {
    if (!ready || paused || inventoryOpen || dead) return;
    const state = furnaceStore.getOrCreate(furnaceKey(hit.x, hit.y, hit.z));
    inventoryOpen = true;
    inventoryUI.openFurnace(state);
    hudEl?.classList.add('inventory-open');
    hintEl?.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function bookshelfPowerAt(x: number, y: number, z: number): number {
    let count = 0;
    for (let dy = 0; dy <= 1; dy += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          if (dx === 0 && dz === 0) continue;
          if (world.getBlock(x + dx, y + dy, z + dz) === Block.BOOKSHELF) count += 1;
        }
      }
    }
    return Math.min(15, count);
  }

  function openEnchanting(hit: RaycastHit): void {
    if (!ready || paused || inventoryOpen || dead) return;
    if (hit.blockId !== Block.ENCHANTING_TABLE) return;
    inventoryOpen = true;
    enchanting.open(bookshelfPowerAt(hit.x, hit.y, hit.z));
    hudEl?.classList.add('inventory-open');
    hintEl?.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function openBrewing(hit: RaycastHit): void {
    if (!ready || paused || inventoryOpen || dead) return;
    const state = brewingStore.getOrCreate(brewingKey(hit.x, hit.y, hit.z));
    inventoryOpen = true;
    inventoryUI.openBrewing(state);
    hudEl?.classList.add('inventory-open');
    hintEl?.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function openAnvil(hit: RaycastHit): void {
    if (!ready || paused || inventoryOpen || dead) return;
    if (hit.blockId !== Block.ANVIL) return;
    inventoryOpen = true;
    inventoryUI.openAnvil();
    hudEl?.classList.add('inventory-open');
    hintEl?.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function openOverlay(mode: 'inventory' | 'workbench'): void {
    if (!ready || paused || inventoryOpen || dead) return;
    inventoryOpen = true;
    inventoryUI.open(mode);
    hudEl?.classList.add('inventory-open');
    hintEl?.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function openInventory(): void {
    openOverlay('inventory');
  }

  function openWorkbench(): void {
    openOverlay('workbench');
  }

  function openChest(hit: RaycastHit): void {
    if (!ready || paused || inventoryOpen || dead) return;
    const slots = chestStore.getOrCreate(chestKey(hit.x, hit.y, hit.z));
    inventoryOpen = true;
    inventoryUI.openChest(slots);
    hudEl?.classList.add('inventory-open');
    hintEl?.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function closeInventory(): void {
    if (!inventoryOpen) return;
    inventoryOpen = false;
    inventoryUI.close();
    enchanting.close();
    hudEl?.classList.remove('inventory-open');
    requestPointerLock();
  }

  window.addEventListener('keydown', (event) => {
    if (!ready || !controls.isStarted || dead) return;

    const target = event.target as HTMLElement | null;
    const typing =
      !!target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable);
    if (typing && event.code !== 'Escape') return;

    if (event.code === 'KeyE') {
      if (paused) return;
      event.preventDefault();
      if (event.repeat) return;
      if (inventoryOpen) closeInventory();
      else openInventory();
      return;
    }

    if (event.code !== 'Escape') return;

    if (inventoryOpen) {
      closeInventory();
      return;
    }

    if (paused) {
      resumeGame();
      return;
    }

    everLocked = true;
    setPaused(true);
    if (document.pointerLockElement) document.exitPointerLock();
  });

  resetBtn?.addEventListener('click', () => {
    if (!resetArmed) {
      resetArmed = true;
      resetBtn.textContent = '再次点击确认重置';
      resetBtn.classList.add('armed');
      if (resetTimer !== null) clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        resetArmed = false;
        resetTimer = null;
        resetBtn.textContent = '重置世界';
        resetBtn.classList.remove('armed');
      }, 3000);
      return;
    }

    suppressSave = true;
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    clearSave();
    window.location.reload();
  });

  const debugPanel = new DebugPanel(document.body);

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  document.addEventListener('mousedown', (event) => {
    // 自动化环境可能无法获得 PointerLock；点击过画布后仍允许操作。
    if (!ready || paused || inventoryOpen || dead || !controls.isStarted) return;

    if (event.button === 0) {
      if (attackMob()) {
        event.preventDefault();
        return;
      }
      leftDown = true;
      event.preventDefault();
      return;
    }

    if (event.button !== 2) return;
    rightDown = true;
    event.preventDefault();

    if (currentHit?.blockId === Block.CHEST) {
      openChest(currentHit);
      rightDown = false;
      return;
    }
    if (currentHit?.blockId === Block.WORKBENCH) {
      openWorkbench();
      rightDown = false;
      return;
    }
    if (currentHit?.blockId === Block.FURNACE) {
      openFurnace(currentHit);
      rightDown = false;
      return;
    }
    if (currentHit?.blockId === Block.ENCHANTING_TABLE) {
      openEnchanting(currentHit);
      rightDown = false;
      return;
    }
    if (currentHit?.blockId === Block.BREWING_STAND) {
      openBrewing(currentHit);
      rightDown = false;
      return;
    }
    if (currentHit?.blockId === Block.ANVIL) {
      openAnvil(currentHit);
      rightDown = false;
      return;
    }

    const stack = inventory.getSelectedStack();
    const item = stack ? getItemDef(stack.itemId) : undefined;
    if (item?.food || item?.drink) {
      if (!startEating()) rightDown = false;
      return;
    }
    if (tryFillBottle()) {
      rightDown = false;
      return;
    }

    rightDown = false;
    if (item?.blockId !== undefined && placeBlock(world, player, currentHit, item.blockId)) {
      inventory.consumeSelected(1);
      afterInventoryChange();
      vitals.addExhaustion(0.02);
    }
  });

  document.addEventListener('mouseup', (event) => {
    if (event.button === 0) {
      leftDown = false;
      resetMining();
    } else if (event.button === 2) {
      rightDown = false;
      if (eating) stopEating();
    }
  });

  const resize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  window.addEventListener('resize', resize);

  const handlePageHide = (): void => {
    if (!suppressSave) flushSave();
  };
  window.addEventListener('pagehide', handlePageHide);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && !suppressSave) flushSave();
  });

  flushSave();

  let fps = 60;
  let lastFrameTime = 0;
  let statsAt = 0;
  const lookDirection = new THREE.Vector3();

  if (import.meta.env.DEV) {
    window.__voxelith = {
      getStats: () => ({
        fps: Number(fps.toFixed(1)),
        seed: world.seed,
        player: {
          x: player.x,
          y: player.y,
          z: player.z,
          yaw: player.yaw,
          pitch: player.pitch,
          fly: player.fly,
          grounded: player.grounded,
          inWater: player.inWater,
        },
        world: world.getStats(),
        mesh: scheduler.getStats(),
        time: dayNight.time,
        clock: dayNight.getClock(),
        render: {
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          meshes: chunkRenderer.getMeshCounts(),
        },
        hotbar: {
          index: hotbar.selectedIndex,
          itemId: hotbar.selectedStack?.itemId ?? 0,
          count: hotbar.selectedStack?.count ?? 0,
          name: hotbar.selectedName,
        },
        hit: currentHit
          ? {
              x: currentHit.x,
              y: currentHit.y,
              z: currentHit.z,
              blockId: currentHit.blockId,
            }
          : null,
        vitals: {
          health: vitals.health,
          food: vitals.food,
          saturation: vitals.saturation,
          armor: vitals.armor,
          air: vitals.air,
          dead: vitals.dead,
          effects: vitals.effects,
        },
        xp: { level: xp.level, xp: xp.xp, next: xp.xpToNext, total: xp.total },
        mobs: mobs.mobs.map((mob) => ({
          id: mob.id,
          type: mob.type,
          x: mob.x,
          y: mob.y,
          z: mob.z,
          health: mob.health,
          burning: mob.burning,
        })),
        furnaces: furnaceStore.size,
        inventoryOpen,
      }),
      getPlayer: () => ({
        x: player.x,
        y: player.y,
        z: player.z,
        yaw: player.yaw,
        pitch: player.pitch,
        fly: player.fly,
        grounded: player.grounded,
        inWater: player.inWater,
      }),
      getBlock: (x: number, y: number, z: number) => world.getBlock(x, y, z),
      setBlock: (x: number, y: number, z: number, id: number) =>
        world.setBlock(x, y, z, id),
      getTime: () => dayNight.time,
      setTime: (time: number) => dayNight.setTime(time),
      teleport: (x: number, y: number, z: number) => {
        player.teleport(x, y, z);
        player.resolveSpawn(world);
      },
      flushSave,
      getInventory: () => inventory.serialize(),
      getVitals: () => ({
        health: vitals.health,
        food: vitals.food,
        saturation: vitals.saturation,
        armor: vitals.armor,
        air: vitals.air,
        dead: vitals.dead,
        effects: vitals.effects,
      }),
      damage: (amount: number) => vitals.damage(amount, 'generic'),
      getXp: () => ({ level: xp.level, xp: xp.xp, next: xp.xpToNext, total: xp.total }),
      addXp: (amount: number) => {
        xp.add(amount);
        updateXpHud();
        return xp.level;
      },
      getMobs: () =>
        mobs.mobs.map((mob) => ({
          id: mob.id,
          type: mob.type,
          x: mob.x,
          y: mob.y,
          z: mob.z,
          health: mob.health,
          burning: mob.burning,
        })),
      getFurnace: (x: number, y: number, z: number) => {
        const state = furnaceStore.get(furnaceKey(x, y, z));
        return state
          ? {
              input: state.input,
              fuel: state.fuel,
              output: state.output,
              burnTime: state.burnTime,
              burnTotal: state.burnTotal,
              cookTime: state.cookTime,
            }
          : null;
      },
      getBrewing: (x: number, y: number, z: number) => {
        const state = brewingStore.get(brewingKey(x, y, z));
        return state
          ? {
              ingredient: state.ingredient,
              fuel: state.fuel,
              bottles: state.bottles,
              brewTime: state.brewTime,
              fuelTime: state.fuelTime,
              fuelTotal: state.fuelTotal,
            }
          : null;
      },
      giveItem: (itemId: number, count: number) => {
        const remaining = inventory.add(itemId, count);
        afterInventoryChange();
        return remaining;
      },
      getDrops: () =>
        drops.drops.map((drop) => ({
          id: drop.id,
          itemId: drop.itemId,
          count: drop.count,
          x: drop.x,
          y: drop.y,
          z: drop.z,
          age: drop.age,
          magnetized: drop.magnetized,
        })),
      spawnDrop: (itemId: number, count: number, x: number, y: number, z: number) =>
        drops.spawn(itemId, count, x, y, z)?.id ?? null,
      clearDrops: () => drops.clear(),
      getChest: (x: number, y: number, z: number) => {
        const slots = chestStore.get(chestKey(x, y, z));
        return slots
          ? slots.map((slot) =>
              slot ? { itemId: slot.itemId, count: slot.count } : null,
            )
          : null;
      },
    };
  }

  const updateLoading = (): void => {
    const stats = world.getStats();
    if (!Number.isFinite(stats.centerCx)) return;

    let meshed = 0;
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (scheduler.isMeshed(stats.centerCx + dx, stats.centerCz + dz)) meshed += 1;
      }
    }

    if (bootMsg) bootMsg.textContent = `正在生成区块 ${meshed}/9`;
    if (bootBar) bootBar.style.width = `${Math.round((meshed / 9) * 100)}%`;

    if (meshed === 9) {
      ready = true;
      player.resolveSpawn(world);
      bootEl?.classList.add('hidden');
      hudEl.classList.remove('hidden');
      flushSave();
    }
  };

  renderer.setAnimationLoop((time: number) => {
    let dt = 0;
    if (lastFrameTime > 0) {
      const delta = time - lastFrameTime;
      dt = Math.min(delta / 1000, MAX_DELTA);
      if (delta > 0 && delta < 1000) fps = fps * 0.9 + (1000 / delta) * 0.1;
    }
    lastFrameTime = time;

    world.update(player.x, player.z);
    scheduler.update(player.x, player.z);

    if (!ready) updateLoading();
    else {
      if (!dead) {
        if (!paused) {
          const smeltXp = furnaceStore.tick(dt);
          const brewXp = brewingStore.tick(dt);
          if (smeltXp + brewXp > 0) {
            xp.add(smeltXp + brewXp);
            updateXpHud();
            scheduleSave();
          }
          if (inventoryOpen) {
            furnaceUiTimer += dt;
            if (furnaceUiTimer >= 0.2) {
              furnaceUiTimer = 0;
              inventoryUI.refreshFurnace();
              inventoryUI.refreshBrewing();
            }
          }
        }

        if (!paused && !inventoryOpen) {
          if (waitingForSpawnChunk) {
            const spawnChunk = world.getChunk(
              Math.floor(player.x / CHUNK_X),
              Math.floor(player.z / CHUNK_Z),
            );
            if (spawnChunk) {
              waitingForSpawnChunk = false;
              player.resolveSpawn(world);
            }
          }

          if (!waitingForSpawnChunk) {
            vitals.setArmor(inventory.getArmorPoints());
            vitals.setProtection(inventory.getProtectionLevel());
            vitals.setRespiration(inventory.getRespirationLevel());

            const beforeX = player.x;
            const beforeZ = player.z;
            player.update(
              dt,
              controls.input,
              world,
              vitals.food > 6,
              vitals.getSpeedMultiplier(),
            );

            const moved = Math.hypot(player.x - beforeX, player.z - beforeZ);
            if (!player.fly && moved > 0) {
              const sprinting = controls.input.sprint && vitals.food > 6;
              vitals.addExhaustion(moved * (sprinting ? 0.1 : 0.005));
            }

            const fallDamage = fallDamageFor(player.consumeFallDistance());
            if (fallDamage > 0) {
              const feather = inventory.getFeatherFallingLevel();
              vitals.damage(
                fallDamage * Math.max(0.2, 1 - feather * 0.15),
                'fall',
              );
            }

            vitals.update(dt, !player.fly && player.isHeadInWater(world));
            survivalHud.update(vitals);
            effectsHud.update(vitals);

            drops.update(
              dt,
              world,
              player,
              (itemId, count) => {
                const remaining = inventory.add(itemId, count);
                if (remaining !== count) afterInventoryChange();
                return remaining;
              },
              (itemId) => inventory.hasSpaceFor(itemId, 1),
              (stack) => {
                const remaining = inventory.addStack(stack);
                if (remaining !== stack.count) afterInventoryChange();
                return remaining;
              },
            );

            mobs.update(dt, world, player, dayNight.daylight);
            spawnTimer += dt;
            if (spawnTimer >= 2.5) {
              spawnTimer = 0;
              mobs.trySpawn(world, player, dayNight.daylight);
            }

            xpOrbs.update(dt, world, player, (value) => {
              xp.add(value);
              updateXpHud();
              scheduleSave();
            });

            attackCooldown = Math.max(0, attackCooldown - dt);
          } else {
            survivalHud.update(vitals);
            effectsHud.update(vitals);
          }
        }
        if (!paused) dayNight.update(dt);
      }
    }

    camera.position.set(player.x, player.eyeY, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0);

    camera.getWorldDirection(lookDirection);
    currentHit = raycastVoxels(
      world,
      camera.position.x,
      camera.position.y,
      camera.position.z,
      lookDirection.x,
      lookDirection.y,
      lookDirection.z,
      MAX_RAY_DISTANCE,
    );

    if (ready && !dead && !paused && !inventoryOpen) {
      if (leftDown && attackMob()) {
        resetMining();
      } else {
        updateMining(dt);
      }
      updateEating(dt);
    } else {
      resetMining();
      if (eating) stopEating();
    }

    dropRenderer.sync(drops.drops);
    mobRenderer.sync(mobs.mobs);
    xpOrbRenderer.sync(xpOrbs.orbs);
    selection.set(ready && !paused && !inventoryOpen && !dead ? currentHit : null);

    renderer.render(scene, camera);

    if (time - statsAt > 250) {
      statsAt = time;
      const worldStats = world.getStats();
      const meshStats = scheduler.getStats();
      const meshCounts = chunkRenderer.getMeshCounts();
      const info = renderer.info.render;
      const facing = getFacing(player.yaw);
      const mode = player.fly ? '飞行' : player.inWater ? '游泳' : '行走';
      const target = currentHit
        ? `${getBlockDef(currentHit.blockId).name} ${currentHit.x} ${currentHit.y} ${currentHit.z}`
        : '无';

      debugPanel.setText(
        `VOXELITH 调试信息 · F3 隐藏\n` +
          `FPS ${fps.toFixed(0)} · 帧时 ${(1000 / Math.max(fps, 1)).toFixed(1)} ms\n` +
          `坐标 ${player.x.toFixed(2)} / ${player.y.toFixed(2)} / ${player.z.toFixed(2)}\n` +
          `方块 ${Math.floor(player.x)} ${Math.floor(player.y)} ${Math.floor(player.z)} · ` +
          `区块 ${worldStats.centerCx} ${worldStats.centerCz}\n` +
          `朝向 ${facing.name} ${facing.degrees.toFixed(0)}° · ${mode} · ` +
          `着地 ${player.grounded ? '是' : '否'} · 水中 ${player.inWater ? '是' : '否'} · ` +
          `死亡 ${dead ? '是' : '否'}\n` +
          `生命 ${vitals.health.toFixed(1)}/${MAX_HEALTH} · 护甲 ${vitals.armor} · ` +
          `饥饿 ${vitals.food.toFixed(0)}/${MAX_FOOD} · 饱和 ${vitals.saturation.toFixed(1)} · ` +
          `空气 ${vitals.air.toFixed(1)}s\n` +
          `指向 ${target}\n` +
          `时间 ${dayNight.getClock()} (${dayNight.time.toFixed(2)}) · 种子 ${world.seed}\n` +
          `经验 ${xp.level} (${xp.xp}/${xp.xpToNext}) · 生物 ${mobs.mobs.length} · 熔炉 ${furnaceStore.size} · 酿造 ${brewingStore.size}\n` +
          `效果 ${vitals.effects.length} · ` +
          `已加载 ${worldStats.loadedChunks} 区块 · 网格 ${meshCounts.opaque}+${meshCounts.transparent} · ` +
          `绘制 ${info.calls} · 三角面 ${info.triangles.toLocaleString()}\n` +
          `掉落 ${drops.drops.length} · 储物箱 ${chestStore.size} · 编辑 ${worldStats.edits} · ` +
          `待建网 ${meshStats.dirty} · 建网中 ${meshStats.inFlight}\n` +
          `快捷栏 ${inventory.selected + 1} ${hotbar.selectedName} ` +
          `${hotbar.selectedStack ? `×${hotbar.selectedStack.count}` : ''}`,
      );
    }
  });
}

void boot();
