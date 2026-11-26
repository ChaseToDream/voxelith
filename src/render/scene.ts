import * as THREE from 'three';
import { RENDER_DISTANCE } from '../core/constants';

export interface WorldScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
}

const SKY_COLOR = 0x87ceeb;
const VIEW_BLOCKS = RENDER_DISTANCE * 16;

export function createWorldScene(): WorldScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY_COLOR);
  scene.fog = new THREE.Fog(SKY_COLOR, VIEW_BLOCKS * 0.62, VIEW_BLOCKS * 0.98);

  const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    220,
  );

  const hemisphere = new THREE.HemisphereLight(0xffffff, 0x445566, 1);
  scene.add(hemisphere);

  const sun = new THREE.DirectionalLight(0xffffff, 0.75);
  sun.position.set(60, 110, 35);
  scene.add(sun);

  return { scene, camera };
}
