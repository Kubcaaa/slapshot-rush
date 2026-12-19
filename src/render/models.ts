// Chargement des modèles GLB du chantier Blender, avec repli sur des modèles procéduraux.
// Les noms de fichiers testés et la correspondance des animations sont tolérants :
// on cherche une animation dont le nom contient 'skate', 'shoot', 'check', 'fall', 'celebr', 'idle'.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface LoadedModel {
  gltf: GLTF;
  /** Hauteur du modèle (m) après mise à l'échelle. */
  height: number;
}

// modèles compressés (meshopt, voir npm run optimize:models) : décodeur fourni par three
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function tryLoad(urls: string[]): Promise<GLTF | null> {
  for (const url of urls) {
    try {
      const head = await fetch(url, { method: 'HEAD' });
      const type = head.headers.get('content-type') ?? '';
      if (!head.ok || type.includes('text/html')) continue; // Vite renvoie index.html si le fichier manque
      return await loader.loadAsync(url);
    } catch { /* fichier suivant */ }
  }
  return null;
}

export const models: { skater: LoadedModel | null; goalie: LoadedModel | null } = { skater: null, goalie: null };

export async function loadModels(): Promise<void> {
  const base = import.meta.env.BASE_URL + 'models/';
  const [skater, goalie] = await Promise.all([
    tryLoad(['hockey_player.glb', 'player.glb', 'skater.glb', 'hockeyeur.glb'].map((n) => base + n)),
    tryLoad(['goalie.glb', 'hockey_goalie.glb', 'gardien.glb'].map((n) => base + n)),
  ]);
  if (skater) models.skater = { gltf: skater, height: measure(skater.scene) };
  if (goalie) models.goalie = { gltf: goalie, height: measure(goalie.scene) };
  console.info('[models] patineur :', skater ? 'GLB' : 'procédural', '| gardien :', goalie ? 'GLB' : 'procédural');
}

function measure(obj: THREE.Object3D) {
  const box = new THREE.Box3().setFromObject(obj);
  return box.max.y - box.min.y;
}

export type AnimKey = 'idle' | 'skate' | 'shoot' | 'pass' | 'check' | 'fall' | 'getup' | 'celebrate' | 'save' | 'shuffle' | 'butterfly' | 'saveGlove' | 'saveBlocker';
const ANIM_HINTS: Record<AnimKey, string[]> = {
  idle: ['idle', 'stand', 'repos'],
  skate: ['skate', 'patin', 'run', 'stride'],
  shoot: ['shoot', 'shot', 'tir', 'slap'],
  pass: ['pass'],
  getup: ['getup', 'get_up', 'releve', 'standup'],
  check: ['check', 'hit', 'echec', 'body'],
  fall: ['fall', 'chute', 'knock'],
  celebrate: ['celebr', 'cheer', 'victory', 'joie'],
  save: ['save', 'arret'],
  shuffle: ['shuffle'],
  butterfly: ['butterfly'],
  saveGlove: ['saveglove', 'glove'],
  saveBlocker: ['saveblocker', 'blocker'],
};

export function findClip(clips: THREE.AnimationClip[], key: AnimKey): THREE.AnimationClip | null {
  const hints = ANIM_HINTS[key];
  return clips.find((c) => hints.some((h) => c.name.toLowerCase().includes(h))) ?? null;
}
