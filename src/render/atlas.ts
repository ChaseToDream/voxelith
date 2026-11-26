import * as THREE from 'three';
import {
  ATLAS_CELL,
  ATLAS_GRID,
  ATLAS_GUTTER,
  ATLAS_SIZE,
  ATLAS_TILE_SIZE,
  atlasTileRect,
} from '../core/atlasLayout';
import type { TileRect } from '../core/atlasLayout';
import { TILE_NAMES } from '../core/tiles';
import type { TileName } from '../core/tiles';

export { TILE_NAMES };
export type { TileName, TileRect };

export interface Atlas {
  texture: THREE.CanvasTexture;
  uv(name: TileName): TileRect;
}

/** 水贴图本身不透明，在图集阶段烘焙成半透明，避免额外材质透明度影响玻璃。 */
const TILE_ALPHA: Partial<Record<TileName, number>> = {
  water: 0.72,
};

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`纹理加载失败：${url}`));
    image.src = url;
  });
}

/**
 * 运行时拼接图集：8×8 格、每格 128px，四周 2px 边缘外扩防止 mipmap 渗色。
 * UV 由 core/atlasLayout 统一计算，Worker 网格化复用同一套数值。
 */
export async function buildAtlas(maxAnisotropy = 1): Promise<Atlas> {
  if (TILE_NAMES.length > ATLAS_GRID * ATLAS_GRID) {
    throw new Error('图集切片数量超过 8×8 布局容量');
  }

  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;

  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法创建 2D 画布上下文');

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';

  const images = await Promise.all(
    TILE_NAMES.map((name) => loadImage(`/assets/kenney/tiles/${name}.png`)),
  );

  const rects = new Map<TileName, TileRect>();

  images.forEach((image, index) => {
    const column = index % ATLAS_GRID;
    const row = Math.floor(index / ATLAS_GRID);
    const x = column * ATLAS_CELL + ATLAS_GUTTER;
    const y = row * ATLAS_CELL + ATLAS_GUTTER;
    const name = TILE_NAMES[index];

    context.globalAlpha = TILE_ALPHA[name] ?? 1;

    context.drawImage(image, 0, 0, ATLAS_TILE_SIZE, ATLAS_TILE_SIZE, x, y, ATLAS_TILE_SIZE, ATLAS_TILE_SIZE);

    // 四条边与四角外扩，保证 mipmap 采样不会取到透明格或相邻切片。
    context.drawImage(image, 0, 0, 1, ATLAS_TILE_SIZE, x - ATLAS_GUTTER, y, ATLAS_GUTTER, ATLAS_TILE_SIZE);
    context.drawImage(
      image,
      ATLAS_TILE_SIZE - 1,
      0,
      1,
      ATLAS_TILE_SIZE,
      x + ATLAS_TILE_SIZE,
      y,
      ATLAS_GUTTER,
      ATLAS_TILE_SIZE,
    );
    context.drawImage(image, 0, 0, ATLAS_TILE_SIZE, 1, x, y - ATLAS_GUTTER, ATLAS_TILE_SIZE, ATLAS_GUTTER);
    context.drawImage(
      image,
      0,
      ATLAS_TILE_SIZE - 1,
      ATLAS_TILE_SIZE,
      1,
      x,
      y + ATLAS_TILE_SIZE,
      ATLAS_TILE_SIZE,
      ATLAS_GUTTER,
    );
    context.drawImage(image, 0, 0, 1, 1, x - ATLAS_GUTTER, y - ATLAS_GUTTER, ATLAS_GUTTER, ATLAS_GUTTER);
    context.drawImage(
      image,
      ATLAS_TILE_SIZE - 1,
      0,
      1,
      1,
      x + ATLAS_TILE_SIZE,
      y - ATLAS_GUTTER,
      ATLAS_GUTTER,
      ATLAS_GUTTER,
    );
    context.drawImage(
      image,
      0,
      ATLAS_TILE_SIZE - 1,
      1,
      1,
      x - ATLAS_GUTTER,
      y + ATLAS_TILE_SIZE,
      ATLAS_GUTTER,
      ATLAS_GUTTER,
    );
    context.drawImage(
      image,
      ATLAS_TILE_SIZE - 1,
      ATLAS_TILE_SIZE - 1,
      1,
      1,
      x + ATLAS_TILE_SIZE,
      y + ATLAS_TILE_SIZE,
      ATLAS_GUTTER,
      ATLAS_GUTTER,
    );

    rects.set(TILE_NAMES[index], atlasTileRect(index));
    context.globalAlpha = 1;
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  texture.needsUpdate = true;

  return {
    texture,
    uv(name: TileName): TileRect {
      const rect = rects.get(name);
      if (!rect) throw new Error(`图集中不存在切片：${name}`);
      return rect;
    },
  };
}
