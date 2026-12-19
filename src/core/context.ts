import type * as THREE from 'three';
import type { Game } from './game';
import type { events } from './events';

export interface GameContext {
  game: Game;
  events: typeof events;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  uiRoot: HTMLElement;
}
