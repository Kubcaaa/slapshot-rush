// Ambiance par arène : neige qui tombe (lac), néons + bloom (néon).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RINK } from '../core/constants';

// ------------------------------------------------------------------ neige
export class Snow {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private drift: Float32Array;
  private t = 0;
  private static readonly X = 34;
  private static readonly Z = 24;
  private static readonly H = 22;

  constructor(count = 2600) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(count * 3);
    this.drift = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.pos[i * 3] = (Math.random() * 2 - 1) * Snow.X;
      this.pos[i * 3 + 1] = Math.random() * Snow.H;
      this.pos[i * 3 + 2] = (Math.random() * 2 - 1) * Snow.Z;
      this.drift[i] = Math.random() * Math.PI * 2;
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const ctx = c.getContext('2d')!;
    const grd = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.6)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 32, 32);
    const mat = new THREE.PointsMaterial({
      size: 0.24, map: Snow.texture(c), transparent: true, depthWrite: false, color: 0xffffff, sizeAttenuation: true,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.name = 'snow';
  }

  /** Sprite du chantier Blender (snowflake.png) si présent, sinon le rond dessiné. */
  private static texture(fallback: HTMLCanvasElement) {
    const t = new THREE.CanvasTexture(fallback);
    new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'models/snowflake.png', (img) => {
      (t as THREE.Texture).image = img.image; t.needsUpdate = true;
    }, undefined, () => {});
    return t;
  }

  update(dt: number) {
    this.t += dt;
    const p = this.pos;
    for (let i = 0; i < this.drift.length; i++) {
      const d = this.drift[i];
      p[i * 3] += (Math.sin(this.t * 0.7 + d) * 0.35 + 0.25) * dt; // léger vent
      p[i * 3 + 1] -= (0.9 + (d % 1) * 0.6) * dt;
      p[i * 3 + 2] += Math.cos(this.t * 0.5 + d * 1.3) * 0.25 * dt;
      if (p[i * 3 + 1] < 0) { p[i * 3 + 1] += Snow.H; p[i * 3] = (Math.random() * 2 - 1) * Snow.X; }
      if (p[i * 3] > Snow.X) p[i * 3] -= Snow.X * 2;
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}

// ------------------------------------------------------------------ néons (repli tant que arena_neon.glb manque)
function rinkOutline(inset: number, y: number) {
  const pts: THREE.Vector3[] = [];
  const hx = RINK.halfLength - inset, hz = RINK.halfWidth - inset, r = RINK.cornerRadius - inset;
  const corners: [number, number, number][] = [[hx - r, hz - r, 0], [-(hx - r), hz - r, Math.PI / 2], [-(hx - r), -(hz - r), Math.PI], [hx - r, -(hz - r), Math.PI * 1.5]];
  for (const [cx, cz, a0] of corners) for (let i = 0; i <= 12; i++) {
    const a = a0 + (i / 12) * (Math.PI / 2);
    pts.push(new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r));
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

export function buildNeonTubes(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'neonTubes';
  const tube = (curve: THREE.Curve<THREE.Vector3>, color: number, radius: number) => {
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 220, radius, 6, true), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    g.add(m);
  };
  tube(rinkOutline(-0.12, RINK.boardHeight + 0.02), 0xff2fd0, 0.05); // haut des bandes : magenta
  tube(rinkOutline(0.05, 0.12), 0x22e6ff, 0.035); // pied des bandes : cyan
  // lignes au sol (centre + bleues) en lumière
  const line = (x: number, color: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.01, RINK.halfWidth * 2 - 0.4), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    m.position.set(x, 0.012, 0);
    g.add(m);
  };
  line(0, 0xff2f6a); line(-RINK.blueLineX, 0x2f7bff); line(RINK.blueLineX, 0x2f7bff);
  // projecteurs colorés
  for (const [x, z, c] of [[-14, -8, 0xff2fd0], [14, 8, 0xff2fd0], [-14, 8, 0x22e6ff], [14, -8, 0x22e6ff], [0, 0, 0x8a5cff]] as const) {
    const l = new THREE.PointLight(c, 6, 30, 1.4);
    l.position.set(x, 9, z);
    g.add(l);
  }
  return g;
}

// ------------------------------------------------------------------ bloom
export class Bloom {
  readonly composer: EffectComposer;
  private bloom: UnrealBloomPass;
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const size = renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(size, 0.6, 0.45, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.setSize(size.x, size.y);
  }
  setSize(w: number, h: number) {
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.composer.setSize(w, h);
  }
  render(dt: number) { this.composer.render(dt); }
}
