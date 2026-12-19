// Arène du chantier Blender (arena.glb) + foule instanciée (crowd.glb + arena_seats.json).
// Remplace l'arène procédurale (arena.ts) quand les fichiers sont présents.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { TeamInfo } from '../core/teams';
import type { Arena } from './arena';

export interface GLBArena extends Arena { setTeams(home: TeamInfo, away: TeamInfo): void; }

// modèles compressés (meshopt, voir npm run optimize:models) : décodeur fourni par three
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function exists(url: string) {
  try {
    const r = await fetch(url, { method: 'HEAD' });
    return r.ok && !(r.headers.get('content-type') ?? '').includes('text/html');
  } catch { return false; }
}

const gltfCache = new Map<string, Promise<any>>();
function loadCached(url: string) {
  if (!gltfCache.has(url)) gltfCache.set(url, loader.loadAsync(url));
  return gltfCache.get(url)!;
}

export interface ArenaGLBOptions {
  /** Fichier de l'arène dans public/models. */
  file?: string;
  /** Fichier des sièges (foule), ou null pour pas de foule. */
  seats?: string | null;
  /** Foule : tout le monde porte un bonnet (lac). */
  crowdHats?: boolean;
  /** Multiplie l'émission des matériaux lumineux (néon). */
  emissiveScale?: number;
  /** Facteurs supplémentaires par nom de matériau (regex). */
  emissiveRules?: [string, number][];
  /** Repli (arène pas encore livrée) : couleurs par nom de matériau, ex. { Ice: 0x151028 }. */
  tints?: Record<string, number>;
  /** Repli : objets à cacher, par nom. */
  hide?: string[];
}

/** Vérifie qu'un modèle est présent dans public/models. */
export async function arenaFileExists(file: string) {
  return exists(import.meta.env.BASE_URL + 'models/' + file);
}

export async function loadArenaGLB(opts: ArenaGLBOptions = {}): Promise<GLBArena | null> {
  const base = import.meta.env.BASE_URL + 'models/';
  const file = opts.file ?? 'arena.glb';
  const seatsFile = opts.seats === undefined ? 'arena_seats.json' : opts.seats;
  if (!(await exists(base + file))) return null;
  const [arenaGltf, crowd, seats] = await Promise.all([
    loadCached(base + file),
    seatsFile && (await exists(base + 'crowd.glb')) ? loadCached(base + 'crowd.glb') : Promise.resolve(null),
    seatsFile ? fetch(base + seatsFile).then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null),
  ]);
  // copie indépendante (le même fichier peut servir de repli à plusieurs arènes)
  const arena = { scene: arenaGltf.scene.clone(true) as THREE.Object3D };
  arena.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone();
  });
  if (opts.emissiveScale !== undefined) {
    arena.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
        if (mat.emissive && (mat.emissiveIntensity > 1 || mat.emissiveMap)) mat.emissiveIntensity *= opts.emissiveScale!;
        for (const [re, k] of opts.emissiveRules ?? []) if (new RegExp(re).test(mat.name)) mat.emissiveIntensity *= k;
      }
    });
  }
  if (opts.tints) {
    arena.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
        const c = opts.tints![mat.name];
        if (c !== undefined) { mat.color.setHex(c); if (mat.map && c < 0x404040) mat.color.multiplyScalar(1.6); }
      }
    });
  }
  for (const n of opts.hide ?? []) { const o = arena.scene.getObjectByName(n); if (o) o.visible = false; }

  const group = new THREE.Group();
  group.name = 'arena';
  group.add(arena.scene);

  const benchMats: Record<string, THREE.MeshStandardMaterial[]> = { BenchHome: [], BenchAway: [] };
  arena.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.receiveShadow = true;
    if (/^(Boards|Goal_|Bench_)/.test(m.name) || /^(Boards|Goal_|Bench_)/.test(m.parent?.name ?? '')) m.castShadow = true;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats as THREE.MeshStandardMaterial[]) {
      if (mat.name === 'Net') { mat.alphaTest = 0.5; mat.transparent = false; mat.side = THREE.DoubleSide; }
      if (mat.name in benchMats) benchMats[mat.name].push(mat);
    }
  });
  // vitres côté caméra : presque invisibles pour ne pas gêner la vue
  for (const n of ['Glass_Near', 'GlassPosts_Near']) {
    arena.scene.getObjectByName(n)?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      mat.transparent = true; mat.opacity = Math.min(mat.opacity, n.startsWith('GlassPosts') ? 0.35 : 0.05); mat.depthWrite = false;
      m.material = mat; m.castShadow = false;
    });
  }

  // ciel du lac : pas de brouillard dessus ; ampoules et flammes animées
  const flicker: { mat: THREE.MeshStandardMaterial; base: number; flame: boolean; ph: number }[] = [];
  arena.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
      if (m.name === 'Sky' || o.parent?.name === 'Sky') { mat.fog = false; m.castShadow = false; m.receiveShadow = false; }
      if (/^Bulb/.test(mat.name) || mat.name === 'Flame') {
        if (!flicker.some((f) => f.mat === mat)) flicker.push({ mat, base: mat.emissiveIntensity, flame: mat.name === 'Flame', ph: Math.random() * 10 });
      }
    }
  });
  let ft = 0;
  const updateCrowd0 = crowd && seats ? buildCrowd(group, crowd.scene, seats.seats as number[][], !!opts.crowdHats) : () => {};
  let excitement = 0.2;

  return {
    group,
    update(dt, target) {
      excitement += (THREE.MathUtils.clamp(target, 0, 1) - excitement) * (1 - Math.exp(-3 * dt));
      updateCrowd0(dt, excitement);
      ft += dt;
      for (const f of flicker) {
        f.mat.emissiveIntensity = f.flame
          ? f.base * (0.75 + 0.25 * Math.sin(ft * 13 + f.ph) * Math.sin(ft * 7.3 + f.ph * 2))
          : f.base * (Math.sin(ft * 1.6 + f.ph) > -0.2 ? 1 : 0.35); // guirlande qui clignote doucement
      }
    },
    setTeams(home, away) {
      for (const m of benchMats.BenchHome) m.color.setHex(home.primary);
      for (const m of benchMats.BenchAway) m.color.setHex(away.primary);
    },
  };
}

function buildCrowd(group: THREE.Group, crowd: THREE.Object3D, seats: number[][], allHats = false) {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const fans = seats.filter(() => rnd() > 0.25);
  const N = fans.length;
  const mk = (name: string) => {
    const m = crowd.getObjectByName(name) as THREE.Mesh | undefined;
    if (!m) return null;
    const im = new THREE.InstancedMesh(m.geometry, m.material, N);
    im.frustumCulled = false;
    group.add(im);
    return im;
  };
  const bodies = { sit: mk('Fan_Body_Sit'), cheer: mk('Fan_Body_Cheer'), clap: mk('Fan_Body_Clap') };
  const head = mk('Fan_Head'), legs = mk('Fan_Legs'), hair = mk('Fan_Hair'), hat = mk('Fan_Hat');
  const all = [...Object.values(bodies), head, legs, hair, hat].filter((x): x is THREE.InstancedMesh => !!x);
  const shirts = [0x1f6fff, 0x1f6fff, 0xe63b2e, 0xe63b2e, 0xffd23f, 0xffffff, 0x222222, 0x2a9d4b, 0x7b3fe4, 0xff8fb1, 0x3ff0e0, 0xff9f1c];
  const skins = [0xf5d0b0, 0xe0ac82, 0xc68a5e, 0x8d5a3b, 0x5b3a27, 0xffe0c4];
  const hairs = [0x2a1a10, 0x5a3a1a, 0xd9b36a, 0x111111, 0xa0461e];
  const pick = (a: number[]) => new THREE.Color(a[Math.floor(rnd() * a.length)]);
  const F = fans.map(([x, y, z, yaw]) => ({
    x, y, z, yaw, s: 0.9 + rnd() * 0.2, ph: rnd() * 6.28, f: 0.5 + rnd() * 0.6, hat: allHats || rnd() < 0.35, jumpy: rnd(),
    pose: 'sit' as 'sit' | 'cheer' | 'clap', next: rnd() * 3, lag: rnd() * 0.6,
    shirt: pick(shirts), skin: pick(skins), top: rnd() < 0.5 ? pick(hairs) : pick(shirts),
  }));
  const white = new THREE.Color(0xffffff);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  // Chaque maillage ne dessine que les fans qui l'utilisent (instances tassées, count ajusté) :
  // pas de géométrie cachée à l'échelle 0 qui coûterait quand même.
  const put = (im: THREE.InstancedMesh | null, counts: Map<THREE.InstancedMesh, number>, color: THREE.Color) => {
    if (!im) return;
    const i = counts.get(im) ?? 0;
    im.setMatrixAt(i, m4); im.setColorAt(i, color);
    counts.set(im, i + 1);
  };
  let t = 0, prevE = 0;
  return (dt: number, e: number) => {
    t += dt;
    // pic d'excitation (but) : tout le monde réagit vite, chacun avec son petit retard
    if (e - prevE > 0.02 && e > 0.6) for (const f of F) f.next = Math.min(f.next, f.lag);
    prevE = e;
    const counts = new Map<THREE.InstancedMesh, number>();
    for (const f of F) {
      // chaque fan réagit avec un petit retard et garde sa pose au moins 1,5 s : pas de clignotement
      const fe = Math.max(0, e - f.lag * 0.5);
      f.next -= dt;
      if (f.next <= 0) {
        const r = Math.random();
        if (f.jumpy < fe * 0.85) f.pose = r < 0.7 ? 'cheer' : 'clap';
        else f.pose = f.jumpy > 0.96 && r < 0.5 ? 'clap' : 'sit';
        f.next = 1.5 + Math.random() * 2.5;
      }
      const pose = f.pose;
      const ph = t * f.f * (1 + fe * 1.2) * 2 + f.ph;
      const hop = pose === 'cheer' ? 0.12 * fe * Math.max(0, Math.sin(ph)) : 0.008 * Math.sin(ph);
      q.setFromAxisAngle(up, f.yaw + Math.sin(ph * 0.3) * 0.04);
      m4.compose(v.set(f.x, f.y + hop, f.z), q, sc.set(f.s, f.s, f.s));
      put(bodies[pose as keyof typeof bodies], counts, f.shirt);
      put(head, counts, f.skin);
      put(legs, counts, white);
      put(f.hat ? hat : hair, counts, f.top);
    }
    for (const b of all) {
      b.count = counts.get(b) ?? 0;
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
  };
}
