import * as THREE from 'three';
import { DEFAULT_WORLD_TIME } from '../core/constants';
import { DayNightCycle } from './dayNight';

export interface WorldScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  dayNight: DayNightCycle;
}

export function createWorldScene(initialTime = DEFAULT_WORLD_TIME): WorldScene {
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    220,
  );

  const dayNight = new DayNightCycle(scene, initialTime);

  return { scene, camera, dayNight };
}
