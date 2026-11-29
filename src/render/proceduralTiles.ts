import type { TileName } from '../core/tiles';

/** 这些切片不读取 Kenney PNG，而是在图集阶段程序化绘制。 */
export const PROCEDURAL_TILES: ReadonlySet<TileName> = new Set<TileName>([
  'coal_ore',
  'iron_ore',
  'gold_ore',
  'diamond_ore',
  'redstone_ore',
  'lapis_ore',
  'iron_block',
  'anvil_top',
  'anvil_side',
  'brewing_stand_top',
  'brewing_stand_side',
  'bookshelf_top',
  'bookshelf_side',
  'furnace_top',
  'furnace_side',
  'furnace_front',
  'enchanting_top',
  'enchanting_side',
  'coal',
  'charcoal',
  'raw_iron',
  'iron_ingot',
  'raw_gold',
  'gold_ingot',
  'diamond',
  'redstone',
  'lapis_lazuli',
  'glass_bottle',
  'water_bottle',
  'potion_healing',
  'potion_greater_healing',
  'potion_swiftness',
  'potion_strength',
  'potion_poison',
  'potion_resistance',
  'book',
  'stick',
  'wood_pickaxe',
  'wood_axe',
  'wood_shovel',
  'wood_sword',
  'stone_pickaxe',
  'stone_axe',
  'stone_shovel',
  'stone_sword',
  'iron_pickaxe',
  'iron_axe',
  'iron_shovel',
  'iron_sword',
  'diamond_pickaxe',
  'diamond_axe',
  'diamond_shovel',
  'diamond_sword',
  'iron_helmet',
  'iron_chestplate',
  'iron_leggings',
  'iron_boots',
  'diamond_helmet',
  'diamond_chestplate',
  'diamond_leggings',
  'diamond_boots',
  'golden_apple',
  'raw_porkchop',
  'cooked_porkchop',
  'rotten_flesh',
]);

type Pixel = (x: number, y: number, w: number, h: number, color: string) => void;

interface MaterialColors {
  main: string;
  light: string;
  dark: string;
}

const MATERIALS: Readonly<Record<string, MaterialColors>> = {
  wood: { main: '#9b6b3f', light: '#c08a55', dark: '#6b4628' },
  stone: { main: '#8d8d8d', light: '#b5b5b5', dark: '#5f5f5f' },
  iron: { main: '#d8d8d8', light: '#f2f2f2', dark: '#9a9a9a' },
  diamond: { main: '#3fd6c4', light: '#8ff7ea', dark: '#1f8f84' },
};

const STONE_PALETTE = ['#7f7f7f', '#888888', '#949494', '#767676'];

function seeded(x: number, y: number, salt: number): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function drawStoneBase(px: Pixel): void {
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const value = seeded(x, y, 7) % STONE_PALETTE.length;
      px(x, y, 1, 1, STONE_PALETTE[value]);
    }
  }
}

function drawOre(px: Pixel, colors: readonly [string, string, string]): void {
  drawStoneBase(px);
  const clusters: ReadonlyArray<readonly [number, number]> = [
    [2, 3],
    [9, 2],
    [5, 8],
    [11, 8],
    [7, 12],
    [12, 5],
    [3, 11],
  ];
  for (let index = 0; index < clusters.length; index += 1) {
    const [x, y] = clusters[index];
    px(x, y, 2, 2, colors[0]);
    px(x, y, 1, 1, colors[1]);
    px(x + 1, y + 1, 1, 1, colors[2]);
  }
}

function drawFurnaceTop(px: Pixel): void {
  drawStoneBase(px);
  px(2, 2, 12, 12, '#666666');
  px(3, 3, 10, 10, '#555555');
  px(4, 4, 8, 8, '#3b3b3b');
  px(5, 5, 6, 6, '#2b2b2b');
}

function drawFurnaceSide(px: Pixel): void {
  drawStoneBase(px);
  px(2, 2, 12, 12, '#6b6b6b');
  px(3, 3, 10, 10, '#5b5b5b');
  px(4, 4, 2, 8, '#4a4a4a');
  px(10, 4, 2, 8, '#4a4a4a');
}

function drawFurnaceFront(px: Pixel): void {
  drawFurnaceSide(px);
  px(4, 7, 8, 6, '#1f1f1f');
  px(5, 8, 6, 4, '#111111');
  px(5, 11, 6, 1, '#e05a1e');
  px(6, 10, 2, 1, '#ffb03a');
  px(9, 10, 2, 1, '#ffb03a');
  px(7, 9, 2, 1, '#ff6a24');
}

function drawEnchantingTop(px: Pixel): void {
  px(0, 0, 16, 16, '#2a1e3a');
  px(1, 1, 14, 14, '#3a2a52');
  px(2, 2, 12, 12, '#1d1428');
  px(3, 3, 10, 10, '#3b2459');
  px(5, 4, 1, 8, '#d05adf');
  px(8, 4, 1, 8, '#8f5ae0');
  px(11, 4, 1, 8, '#d05adf');
  px(4, 6, 8, 1, '#8f5ae0');
  px(4, 10, 8, 1, '#8f5ae0');
}

function drawEnchantingSide(px: Pixel): void {
  px(0, 0, 16, 16, '#241a30');
  px(0, 0, 16, 3, '#3a2a52');
  px(1, 3, 14, 12, '#1c1426');
  px(2, 5, 12, 1, '#4a3568');
  px(2, 8, 12, 1, '#4a3568');
  px(2, 11, 12, 1, '#4a3568');
  px(7, 4, 2, 10, '#6b3f8f');
  px(6, 6, 1, 1, '#c46ae0');
  px(9, 9, 1, 1, '#c46ae0');
}

function drawLump(px: Pixel, base: string, light: string, dark: string): void {
  px(4, 5, 8, 7, dark);
  px(5, 4, 6, 1, dark);
  px(5, 5, 6, 5, base);
  px(6, 5, 3, 2, light);
  px(10, 9, 2, 2, dark);
  px(4, 10, 2, 2, dark);
}

function drawIngot(px: Pixel, base: string, light: string, dark: string): void {
  px(3, 8, 10, 4, dark);
  px(4, 7, 8, 4, base);
  px(4, 7, 8, 1, light);
  px(4, 10, 8, 1, dark);
  px(2, 9, 2, 2, dark);
  px(12, 9, 2, 2, dark);
}

function drawDiamondGem(px: Pixel, base: string, light: string, dark: string): void {
  px(6, 3, 4, 1, dark);
  px(5, 4, 6, 1, base);
  px(4, 5, 8, 2, base);
  px(5, 7, 6, 2, base);
  px(6, 9, 4, 2, base);
  px(7, 11, 2, 2, dark);
  px(5, 5, 2, 1, light);
  px(6, 4, 2, 1, light);
}

function drawStick(px: Pixel): void {
  for (let index = 0; index < 9; index += 1) {
    px(4 + index, 12 - index, 2, 1, '#8a5a30');
    px(5 + index, 12 - index, 1, 1, '#a97444');
  }
  px(3, 13, 2, 1, '#5f3c1f');
}

function drawTool(px: Pixel, name: string): void {
  const dash = name.indexOf('_');
  const material = MATERIALS[name.slice(0, dash)] ?? MATERIALS.wood;
  const type = name.slice(dash + 1);

  // 手柄
  for (let index = 0; index < 8; index += 1) {
    px(4 + index, 13 - index, 2, 1, '#7a4f2a');
    px(4 + index, 12 - index, 1, 1, '#a97444');
  }

  if (type === 'pickaxe') {
    px(2, 4, 12, 2, material.dark);
    px(3, 3, 10, 2, material.main);
    px(1, 5, 2, 2, material.main);
    px(13, 5, 2, 2, material.main);
    px(4, 3, 5, 1, material.light);
  } else if (type === 'axe') {
    px(2, 3, 6, 6, material.dark);
    px(3, 3, 5, 5, material.main);
    px(3, 3, 4, 1, material.light);
    px(7, 4, 1, 3, material.dark);
    px(2, 8, 3, 1, material.dark);
  } else if (type === 'shovel') {
    px(9, 7, 5, 6, material.dark);
    px(10, 8, 4, 4, material.main);
    px(10, 8, 3, 1, material.light);
  } else {
    // sword
    for (let index = 0; index < 8; index += 1) {
      px(6 + index, 10 - index, 2, 1, material.main);
      px(6 + index, 9 - index, 1, 1, material.light);
    }
    px(4, 10, 4, 1, material.dark);
    px(4, 11, 1, 2, '#5f3c1f');
    px(3, 12, 2, 2, '#3e2814');
  }
}

function drawArmor(px: Pixel, name: string): void {
  const dash = name.indexOf('_');
  const material = MATERIALS[name.slice(0, dash)] ?? MATERIALS.iron;
  const type = name.slice(dash + 1);

  if (type === 'helmet') {
    px(4, 3, 8, 5, material.dark);
    px(5, 2, 6, 1, material.main);
    px(5, 3, 6, 4, material.main);
    px(3, 5, 2, 6, material.main);
    px(11, 5, 2, 6, material.main);
    px(5, 7, 6, 2, material.dark);
    px(5, 3, 3, 1, material.light);
  } else if (type === 'chestplate') {
    px(4, 3, 8, 7, material.dark);
    px(5, 3, 6, 6, material.main);
    px(2, 4, 2, 5, material.main);
    px(12, 4, 2, 5, material.main);
    px(5, 3, 6, 1, material.light);
    px(6, 4, 4, 1, material.dark);
  } else if (type === 'leggings') {
    px(4, 3, 8, 3, material.dark);
    px(4, 4, 8, 2, material.main);
    px(4, 6, 3, 7, material.main);
    px(9, 6, 3, 7, material.main);
    px(4, 6, 3, 1, material.light);
    px(7, 9, 2, 1, material.dark);
  } else {
    px(3, 8, 4, 5, material.main);
    px(9, 8, 4, 5, material.main);
    px(3, 11, 5, 3, material.dark);
    px(8, 11, 5, 3, material.dark);
    px(3, 8, 4, 1, material.light);
    px(9, 8, 4, 1, material.light);
  }
}

function drawApple(px: Pixel, golden: boolean): void {
  const base = golden ? '#e8c33a' : '#c73b32';
  const light = golden ? '#ffe98a' : '#f06a5a';
  const dark = golden ? '#a37a12' : '#8a241f';
  px(4, 4, 8, 9, dark);
  px(5, 3, 6, 1, dark);
  px(5, 4, 6, 8, base);
  px(6, 5, 3, 2, light);
  px(10, 8, 1, 3, dark);
  px(7, 2, 1, 2, '#6b4628');
  px(8, 2, 2, 1, '#3f8f4a');
  px(9, 1, 1, 2, '#3f8f4a');
}

function drawMeat(px: Pixel, cooked: boolean, rotten: boolean): void {
  const base = rotten ? '#6d7a3a' : cooked ? '#9b5a2f' : '#e08a8a';
  const light = rotten ? '#8a9a4a' : cooked ? '#c07a42' : '#f5b0b0';
  const dark = rotten ? '#4a5524' : cooked ? '#6b3a1c' : '#a85a5a';
  px(3, 5, 10, 7, dark);
  px(4, 4, 8, 2, base);
  px(4, 6, 8, 5, base);
  px(5, 5, 4, 2, light);
  px(3, 9, 3, 3, dark);
  px(3, 9, 2, 2, '#f2ead8');
  px(10, 10, 2, 1, dark);
}

function drawIronBlock(px: Pixel): void {
  px(0, 0, 16, 16, '#8f9499');
  px(1, 1, 14, 14, '#c9ced3');
  px(2, 2, 12, 12, '#aeb4b9');
  px(3, 3, 10, 10, '#d9dee3');
  px(4, 4, 8, 8, '#c2c7cc');
  px(2, 2, 12, 1, '#eef2f5');
  px(2, 13, 12, 1, '#7e858b');
}

function drawAnvilTop(px: Pixel): void {
  px(0, 0, 16, 16, '#4c5054');
  px(1, 1, 14, 14, '#71777c');
  px(2, 2, 12, 12, '#5b6065');
  px(3, 3, 10, 8, '#8c9298');
  px(4, 4, 8, 5, '#a5abb1');
  px(5, 5, 6, 2, '#bcc2c8');
  px(2, 11, 12, 3, '#3f4347');
}

function drawAnvilSide(px: Pixel): void {
  px(0, 0, 16, 16, '#4c5054');
  px(1, 1, 14, 14, '#6b7075');
  px(2, 2, 12, 4, '#8a9096');
  px(3, 3, 10, 2, '#aab0b6');
  px(4, 6, 8, 4, '#5a5f64');
  px(3, 10, 10, 4, '#777d82');
  px(2, 14, 12, 1, '#3d4145');
}

function drawBrewingTop(px: Pixel): void {
  px(0, 0, 16, 16, '#5a4a3a');
  px(1, 1, 14, 14, '#8a7356');
  px(3, 3, 4, 4, '#3a3a3a');
  px(9, 3, 4, 4, '#3a3a3a');
  px(6, 8, 4, 5, '#b8b8b8');
  px(7, 7, 2, 2, '#d8d8d8');
  px(6, 13, 4, 2, '#6b5a45');
}

function drawBrewingSide(px: Pixel): void {
  px(0, 0, 16, 16, '#5a4a3a');
  px(1, 1, 14, 14, '#8a7356');
  px(2, 2, 12, 2, '#a58a68');
  px(3, 5, 2, 8, '#3f3f3f');
  px(7, 5, 2, 8, '#3f3f3f');
  px(11, 5, 2, 8, '#3f3f3f');
  px(3, 12, 10, 2, '#6b5a45');
}

function drawPotion(px: Pixel, liquid: string, liquidLight: string): void {
  px(6, 2, 4, 2, '#cfd8dd');
  px(5, 4, 6, 2, '#e8eef2');
  px(4, 6, 8, 8, '#e8eef2');
  px(5, 14, 6, 1, '#b8c2c8');
  px(5, 9, 6, 4, liquid);
  px(6, 10, 2, 2, liquidLight);
  px(4, 6, 1, 7, '#f8fbfd');
}

function drawBottle(px: Pixel, water: boolean): void {
  px(6, 2, 4, 2, '#cfd8dd');
  px(5, 4, 6, 2, '#e8eef2');
  px(4, 6, 8, 8, '#e8eef2');
  px(5, 14, 6, 1, '#b8c2c8');
  if (water) {
    px(5, 9, 6, 4, '#3a7bd5');
    px(6, 10, 2, 2, '#7db4ff');
  } else {
    px(5, 8, 6, 5, '#c9d6dd');
  }
  px(4, 6, 1, 7, '#f8fbfd');
}

function drawBookshelfTop(px: Pixel): void {
  px(0, 0, 16, 16, '#8a5f34');
  px(1, 1, 14, 14, '#a97444');
  for (let y = 2; y < 14; y += 3) {
    px(1, y, 14, 1, '#8a5f34');
  }
  px(1, 1, 14, 1, '#c08a55');
}

function drawBookshelfSide(px: Pixel): void {
  px(0, 0, 16, 16, '#6b4628');
  px(1, 1, 14, 14, '#8a5f34');
  px(1, 1, 14, 2, '#a97444');
  px(1, 13, 14, 2, '#a97444');
  const colors = ['#b23a3a', '#3a6bb2', '#3a9b5a', '#b28a2a', '#7a3ab2'];
  for (let row = 0; row < 2; row += 1) {
    const y = 4 + row * 5;
    for (let col = 0; col < 5; col += 1) {
      const x = 2 + col * 2;
      px(x, y, 2, 4, colors[(row * 5 + col) % colors.length]);
      px(x, y, 1, 4, '#f2ead8');
    }
  }
}

function drawBook(px: Pixel): void {
  px(3, 3, 10, 11, '#5a3a22');
  px(4, 4, 8, 9, '#8a5f34');
  px(4, 4, 1, 9, '#c08a55');
  px(6, 4, 6, 9, '#f2ead8');
  px(7, 6, 4, 1, '#b8b0a0');
  px(7, 8, 4, 1, '#b8b0a0');
  px(7, 10, 3, 1, '#b8b0a0');
}


export function drawProceduralTile(
  context: CanvasRenderingContext2D,
  name: TileName,
  size: number,
): void {  context.imageSmoothingEnabled = false;
  const unit = size / 16;
  const px: Pixel = (x, y, w, h, color) => {
    context.fillStyle = color;
    context.fillRect(Math.round(x * unit), Math.round(y * unit), Math.round(w * unit), Math.round(h * unit));
  };

  if (name === 'coal_ore') drawOre(px, ['#2b2b2b', '#4a4a4a', '#141414']);
  else if (name === 'iron_ore') drawOre(px, ['#b58a6a', '#d8b092', '#8a5f45']);
  else if (name === 'gold_ore') drawOre(px, ['#d8b12a', '#ffe97a', '#9a7a12']);
  else if (name === 'diamond_ore') drawOre(px, ['#37c6c0', '#8ff7ea', '#1f8f84']);
  else if (name === 'redstone_ore') drawOre(px, ['#c23a3a', '#ff6a6a', '#7a1a1a']);
  else if (name === 'lapis_ore') drawOre(px, ['#2a5bd0', '#6a9aff', '#1a3a8a']);
  else if (name === 'iron_block') drawIronBlock(px);
  else if (name === 'anvil_top') drawAnvilTop(px);
  else if (name === 'anvil_side') drawAnvilSide(px);
  else if (name === 'brewing_stand_top') drawBrewingTop(px);
  else if (name === 'brewing_stand_side') drawBrewingSide(px);
  else if (name === 'bookshelf_top') drawBookshelfTop(px);
  else if (name === 'bookshelf_side') drawBookshelfSide(px);
  else if (name === 'book') drawBook(px);
  else if (name === 'furnace_top') drawFurnaceTop(px);
  else if (name === 'furnace_side') drawFurnaceSide(px);
  else if (name === 'furnace_front') drawFurnaceFront(px);
  else if (name === 'enchanting_top') drawEnchantingTop(px);
  else if (name === 'enchanting_side') drawEnchantingSide(px);
  else if (name === 'coal') drawLump(px, '#2b2b2b', '#5a5a5a', '#111111');
  else if (name === 'charcoal') drawLump(px, '#4a3524', '#7a5a3a', '#241810');
  else if (name === 'raw_iron') drawLump(px, '#b58a6a', '#d8b092', '#7a5038');
  else if (name === 'raw_gold') drawLump(px, '#c9a02a', '#f0d060', '#8a6a12');
  else if (name === 'iron_ingot') drawIngot(px, '#d8d8d8', '#f5f5f5', '#8a8a8a');
  else if (name === 'gold_ingot') drawIngot(px, '#e8c33a', '#ffe98a', '#a37a12');
  else if (name === 'diamond') drawDiamondGem(px, '#3fd6c4', '#a8fff2', '#1f8f84');
  else if (name === 'redstone') drawLump(px, '#c23a3a', '#ff6a6a', '#7a1a1a');
  else if (name === 'lapis_lazuli') drawDiamondGem(px, '#2a5bd0', '#8fb4ff', '#132a6a');
  else if (name === 'glass_bottle') drawBottle(px, false);
  else if (name === 'water_bottle') drawBottle(px, true);
  else if (name === 'potion_healing') drawPotion(px, '#d63a4a', '#ff8a96');
  else if (name === 'potion_greater_healing') drawPotion(px, '#a51fc4', '#e58aff');
  else if (name === 'potion_swiftness') drawPotion(px, '#2fa9c4', '#8ce7ff');
  else if (name === 'potion_strength') drawPotion(px, '#c44a1f', '#ff9a66');
  else if (name === 'potion_poison') drawPotion(px, '#5a8a2a', '#9ad45a');
  else if (name === 'potion_resistance') drawPotion(px, '#4a5a8a', '#9aaad4');
  else if (name === 'stick') drawStick(px);
  else if (name.endsWith('_pickaxe') || name.endsWith('_axe') || name.endsWith('_shovel') || name.endsWith('_sword')) drawTool(px, name);
  else if (name.endsWith('_helmet') || name.endsWith('_chestplate') || name.endsWith('_leggings') || name.endsWith('_boots')) drawArmor(px, name);
  else if (name === 'golden_apple') drawApple(px, true);
  else if (name === 'raw_porkchop') drawMeat(px, false, false);
  else if (name === 'cooked_porkchop') drawMeat(px, true, false);
  else if (name === 'rotten_flesh') drawMeat(px, false, true);
}

const iconCache = new Map<TileName, string>();

/** 背包/快捷栏图标：Kenney 切片走静态 PNG，程序化切片生成并缓存 data URL。 */
export function tileIconUrl(name: TileName): string {
  if (!PROCEDURAL_TILES.has(name)) return `/assets/kenney/tiles/${name}.png`;
  const cached = iconCache.get(name);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (!context) return `/assets/kenney/tiles/${name}.png`;
  drawProceduralTile(context, name, 64);
  const url = canvas.toDataURL('image/png');
  iconCache.set(name, url);
  return url;
}

