// Arène statique générée procéduralement : glace, bandes, vitres, buts, bancs,
// gradins, foule animée et panneaux publicitaires (marques fictives).
// Repère : physique 2D (x, y) -> Three.js (x, 0, y). Glace à y = 0.

import * as THREE from 'three';
import { RINK } from '../core/constants';
import { TEAMS } from '../core/teams';

export interface Arena {
  group: THREE.Group;
  update(dt: number, excitement: number): void;
}

const L = RINK.halfLength;
const W = RINK.halfWidth;
const R = RINK.cornerRadius;
const BOARD_T = 0.25;

interface RR {
  hl: number;
  hw: number;
  r: number;
}

const RINK_RR: RR = { hl: L, hw: W, r: R };

function offsetRR(rr: RR, d: number): RR {
  return { hl: rr.hl + d, hw: rr.hw + d, r: Math.max(0.01, rr.r + d) };
}

// Trace un rectangle arrondi (sens anti-horaire) dans un Path/Shape 2D.
function traceRR<T extends THREE.Path>(p: T, rr: RR): T {
  const { hl, hw, r } = rr;
  p.moveTo(-hl + r, -hw);
  p.lineTo(hl - r, -hw);
  p.absarc(hl - r, -hw + r, r, -Math.PI / 2, 0, false);
  p.lineTo(hl, hw - r);
  p.absarc(hl - r, hw - r, r, 0, Math.PI / 2, false);
  p.lineTo(-hl + r, hw);
  p.absarc(-hl + r, hw - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(-hl, -hw + r);
  p.absarc(-hl + r, -hw + r, r, Math.PI, Math.PI * 1.5, false);
  return p;
}

// Anneau extrudé verticalement entre deux rectangles arrondis, de y0 à y1.
function ringGeometry(inner: RR, outer: RR, y0: number, y1: number, segs = 24): THREE.BufferGeometry {
  const shape = traceRR(new THREE.Shape(), outer);
  shape.holes.push(traceRR(new THREE.Path(), inner));
  const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: segs });
  g.rotateX(-Math.PI / 2); // extrusion +Z -> +Y ; (x, y) shape -> (x, -z)
  g.translate(0, y0, 0);
  return g;
}

// Points régulièrement espacés sur un rectangle arrondi, en coordonnées monde (x, z).
function sampleRR(rr: RR, spacing: number): THREE.Vector2[] {
  const shape = traceRR(new THREE.Shape(), rr);
  const perim = shape.getLength();
  const n = Math.max(4, Math.round(perim / spacing));
  const pts = shape.getSpacedPoints(n);
  pts.pop(); // dernier point = premier
  return pts.map((p) => new THREE.Vector2(p.x, -p.y));
}

function mesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  cast = false,
  receive = false,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

function std(color: THREE.ColorRepresentation, roughness = 0.6, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
}

function rand(seed: { s: number }): number {
  // PRNG déterministe (mulberry32) pour une arène identique à chaque chargement
  let t = (seed.s += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---------------------------------------------------------------------------
// Glace
// ---------------------------------------------------------------------------

function makeIceTexture(): THREE.CanvasTexture {
  const CW = 2048;
  const CH = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = CW;
  canvas.height = CH;
  const ctx = canvas.getContext('2d')!;
  const s = CW / (2 * L); // px par mètre
  const X = (x: number) => (x + L) * s;
  const Z = (z: number) => (z + W) * s; // haut du canvas = -Z (haut de l'écran)
  const seed = { s: 1234 };

  // Fond glace
  const bg = ctx.createLinearGradient(0, 0, 0, CH);
  bg.addColorStop(0, '#eef6fc');
  bg.addColorStop(0.5, '#f7fbff');
  bg.addColorStop(1, '#e8f2fa');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CW, CH);

  // Reflets doux
  for (let i = 0; i < 14; i++) {
    const cx = rand(seed) * CW;
    const cy = rand(seed) * CH;
    const rad = 120 + rand(seed) * 320;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 10; i++) {
    const cx = rand(seed) * CW;
    const cy = rand(seed) * CH;
    const rad = 80 + rand(seed) * 200;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, 'rgba(190,215,235,0.18)');
    g.addColorStop(1, 'rgba(190,215,235,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }

  const RED = '#d8262e';
  const BLUE = '#1f56c9';
  const line = (m: number) => Math.max(2, m * s);

  // Logo central discret
  ctx.save();
  ctx.translate(X(0), Z(0));
  ctx.fillStyle = 'rgba(31,86,201,0.10)';
  ctx.beginPath();
  ctx.arc(0, 0, 4.4 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `italic 900 ${Math.round(1.0 * s)}px "Arial Black", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(216,38,46,0.22)';
  ctx.fillText('SLAPSHOT', 0, -0.55 * s);
  ctx.fillStyle = 'rgba(31,86,201,0.22)';
  ctx.fillText('RUSH', 0, 0.6 * s);
  ctx.restore();

  // Ligne rouge centrale (pointillés blancs au milieu)
  ctx.fillStyle = RED;
  ctx.fillRect(X(-0.15), 0, line(0.3), CH);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let z = -W; z < W; z += 0.9) {
    ctx.fillRect(X(-0.035), Z(z + 0.2), line(0.07), 0.45 * s);
  }

  // Lignes bleues
  ctx.fillStyle = BLUE;
  for (const sx of [-1, 1]) ctx.fillRect(X(sx * RINK.blueLineX - 0.15), 0, line(0.3), CH);

  // Lignes de but
  ctx.fillStyle = RED;
  for (const sx of [-1, 1]) ctx.fillRect(X(sx * RINK.goalLineX - 0.05), 0, line(0.1), CH);

  const circle = (x: number, z: number, r: number, color: string, w: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = line(w);
    ctx.beginPath();
    ctx.arc(X(x), Z(z), r * s, 0, Math.PI * 2);
    ctx.stroke();
  };
  const dot = (x: number, z: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(X(x), Z(z), r * s, 0, Math.PI * 2);
    ctx.fill();
  };

  // Cercle central
  circle(0, 0, 4.5, BLUE, 0.1);
  dot(0, 0, 0.25, BLUE);

  // Zones d'engagement (cercles rouges + traits de repère)
  const fx = RINK.goalLineX - 4.5;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * fx;
      const cz = sz * 4.8;
      circle(cx, cz, 3, RED, 0.08);
      dot(cx, cz, 0.3, RED);
      ctx.fillStyle = RED;
      for (const hx of [-1, 1]) {
        for (const hz of [-1, 1]) {
          // traits sur le cercle
          ctx.fillRect(X(cx + hx * 0.9 - 0.04), Z(cz + hz * 2.95), line(0.08), hz * 0.6 * s);
          // L autour du point
          ctx.fillRect(X(cx + hx * 0.4), Z(cz + hz * 0.25 - 0.04), hx * 0.6 * s, line(0.08));
          ctx.fillRect(X(cx + hx * 0.4 - 0.04), Z(cz + hz * 0.25), line(0.08), hz * 0.45 * s);
        }
      }
      // Points de la zone neutre
      dot(sx * (RINK.blueLineX + 1.5), cz, 0.3, RED);
    }
  }

  // Enclaves (demi-disques bleu clair devant chaque but, vers le centre)
  for (const sx of [-1, 1]) {
    const gx = sx * RINK.goalLineX;
    const a0 = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(X(gx), Z(-RINK.creaseRadius));
    ctx.arc(X(gx), Z(0), RINK.creaseRadius * s, a0, a0 + Math.PI, false);
    ctx.closePath();
    ctx.fillStyle = 'rgba(110,185,245,0.75)';
    ctx.fill();
    ctx.strokeStyle = RED;
    ctx.lineWidth = line(0.07);
    ctx.stroke();
    // trapèze derrière le but
    ctx.strokeStyle = RED;
    ctx.lineWidth = line(0.06);
    ctx.beginPath();
    ctx.moveTo(X(gx), Z(-3.2));
    ctx.lineTo(X(sx * L), Z(-4.2));
    ctx.moveTo(X(gx), Z(3.2));
    ctx.lineTo(X(sx * L), Z(4.2));
    ctx.stroke();
  }

  // Rayures de patins
  for (let i = 0; i < 900; i++) {
    const x0 = rand(seed) * CW;
    const y0 = rand(seed) * CH;
    const ang = rand(seed) * Math.PI * 2;
    const len = 20 + rand(seed) * 160;
    const curve = (rand(seed) - 0.5) * 60;
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 + Math.sin(ang) * len;
    ctx.strokeStyle =
      rand(seed) < 0.6 ? `rgba(255,255,255,${0.25 + rand(seed) * 0.4})` : `rgba(150,180,205,${0.08 + rand(seed) * 0.12})`;
    ctx.lineWidth = 0.6 + rand(seed) * 1.4;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2 - Math.sin(ang) * curve, (y0 + y1) / 2 + Math.cos(ang) * curve, x1, y1);
    ctx.stroke();
  }

  // Givre près des bandes (vignette légère)
  const vg = ctx.createRadialGradient(CW / 2, CH / 2, CH * 0.35, CW / 2, CH / 2, CW * 0.6);
  vg.addColorStop(0, 'rgba(255,255,255,0)');
  vg.addColorStop(1, 'rgba(205,222,238,0.35)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, CW, CH);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function buildIce(): THREE.Mesh {
  const shape = traceRR(new THREE.Shape(), RINK_RR);
  const geo = new THREE.ShapeGeometry(shape, 48);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + L) / (2 * L);
    uv[i * 2 + 1] = 1 - (pos.getZ(i) + W) / (2 * W); // canvas top (v=1) = -Z
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const mat = new THREE.MeshStandardMaterial({
    map: makeIceTexture(),
    roughness: 0.25,
    metalness: 0,
  });
  const ice = mesh(geo, mat, false, true);
  ice.name = 'ice';
  return ice;
}

// ---------------------------------------------------------------------------
// Panneaux publicitaires (marques inventées)
// ---------------------------------------------------------------------------

interface Brand {
  name: string;
  tag: string;
  bg: string;
  fg: string;
  accent: string;
}

const BRANDS: Brand[] = [
  { name: 'FrostCola', tag: 'ice-cold fizz', bg: '#d7263d', fg: '#ffffff', accent: '#ffd23f' },
  { name: 'PuckPizza', tag: 'hot & round', bg: '#ffb627', fg: '#3b1f0e', accent: '#d7263d' },
  { name: 'IceJet', tag: 'fly frozen', bg: '#1b4dd8', fg: '#ffffff', accent: '#7fdcff' },
  { name: 'Zamboomz', tag: 'smooth moves', bg: '#2a9d4b', fg: '#ffffff', accent: '#f1e3b5' },
  { name: 'Polarix', tag: 'cool tech', bg: '#14102a', fg: '#3ff0e0', accent: '#7b3fe4' },
  { name: 'KrunchMoose', tag: 'snack attack', bg: '#ff6b35', fg: '#ffffff', accent: '#3b1f0e' },
  { name: 'Glacio Bank', tag: 'save it cold', bg: '#ffffff', fg: '#1b4dd8', accent: '#d7263d' },
  { name: 'SlapSox', tag: 'warm toes', bg: '#7b3fe4', fg: '#ffffff', accent: '#ffd23f' },
];

function makeAdMaterial(b: Brand, w = 512, h = 128): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = b.bg;
  ctx.fillRect(0, 0, w, h);
  // bandes diagonales décoratives
  ctx.fillStyle = b.accent;
  ctx.beginPath();
  ctx.moveTo(w * 0.8, 0);
  ctx.lineTo(w * 0.88, 0);
  ctx.lineTo(w * 0.8, h);
  ctx.lineTo(w * 0.72, h);
  ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.92, 0);
  ctx.lineTo(w * 0.96, 0);
  ctx.lineTo(w * 0.88, h);
  ctx.lineTo(w * 0.84, h);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = b.fg;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `italic 900 ${Math.round(h * 0.52)}px "Arial Black", Arial, sans-serif`;
  let size = h * 0.52;
  while (ctx.measureText(b.name).width > w * 0.66 && size > 20) {
    size -= 2;
    ctx.font = `italic 900 ${Math.round(size)}px "Arial Black", Arial, sans-serif`;
  }
  ctx.fillText(b.name, w * 0.04, h * 0.42);
  ctx.font = `italic 700 ${Math.round(h * 0.17)}px Arial, sans-serif`;
  ctx.globalAlpha = 0.85;
  ctx.fillText(b.tag.toUpperCase(), w * 0.05, h * 0.8);
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0 });
}

// ---------------------------------------------------------------------------
// Bandes + vitres
// ---------------------------------------------------------------------------

function buildBoards(adMats: THREE.Material[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'boards';
  const H = RINK.boardHeight;
  const kick = 0.22;
  const stripe = 0.06;
  const cap = 0.07;
  const inner = RINK_RR;
  const outer = offsetRR(RINK_RR, BOARD_T);

  g.add(mesh(ringGeometry(inner, outer, 0, kick, 32), std('#ffcc1f', 0.5), true, true));
  g.add(mesh(ringGeometry(inner, outer, kick, H - cap - stripe, 32), std('#f7f8fb', 0.45), true, true));
  g.add(mesh(ringGeometry(inner, outer, H - cap - stripe, H - cap, 32), std('#d8262e', 0.45), true, true));
  g.add(mesh(ringGeometry(inner, offsetRR(RINK_RR, BOARD_T + 0.06), H - cap, H, 32), std('#1f56c9', 0.35), true, true));

  // Publicités sur la face intérieure (côté -Z, visible par la caméra) et extérieure (+Z)
  const adY0 = kick + 0.05;
  const adY1 = H - cap - stripe - 0.05;
  const adH = adY1 - adY0;
  const adW = 3.0;
  const pitch = 3.2;
  const planeLong = new THREE.PlaneGeometry(adW, adH);
  let k = 0;
  const nextMat = () => adMats[k++ % adMats.length];
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * pitch;
    const far = mesh(planeLong, nextMat(), false, true);
    far.position.set(x, adY0 + adH / 2, -W + 0.008);
    g.add(far);
    const near = mesh(planeLong, nextMat(), false, true);
    near.position.set(x, adY0 + adH / 2, W + BOARD_T + 0.008);
    g.add(near);
  }
  const straightEnd = W - R; // demi-longueur de la partie droite au bout
  const endW = straightEnd - 0.2;
  const planeEnd = new THREE.PlaneGeometry(endW, adH);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = mesh(planeEnd, nextMat(), false, true);
      p.position.set(sx * (L - 0.008), adY0 + adH / 2, sz * (straightEnd / 2));
      p.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(p);
    }
  }
  return g;
}

function buildGlass(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'glass';
  const y0 = RINK.boardHeight;
  const y1 = RINK.boardHeight + RINK.glassHeight;
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#cfe8ff',
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const glass = mesh(ringGeometry(offsetRR(RINK_RR, 0.1), offsetRR(RINK_RR, 0.13), y0, y1, 32), glassMat);
  glass.renderOrder = 2;
  g.add(glass);

  const railMat = std('#c9d2dc', 0.35, { metalness: 0.4 });
  g.add(mesh(ringGeometry(offsetRR(RINK_RR, 0.085), offsetRR(RINK_RR, 0.145), y1, y1 + 0.035, 32), railMat));

  // Montants verticaux
  const pts = sampleRR(offsetRR(RINK_RR, 0.115), 2.4);
  const postGeo = new THREE.BoxGeometry(0.05, RINK.glassHeight, 0.05);
  const posts = new THREE.InstancedMesh(postGeo, railMat, pts.length);
  const m = new THREE.Matrix4();
  pts.forEach((p, i) => {
    m.makeTranslation(p.x, (y0 + y1) / 2, p.y);
    posts.setMatrixAt(i, m);
  });
  posts.instanceMatrix.needsUpdate = true;
  posts.castShadow = true;
  g.add(posts);
  return g;
}

// ---------------------------------------------------------------------------
// Buts
// ---------------------------------------------------------------------------

function makeNetTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(255,255,255,1)';
  ctx.lineWidth = 7;
  ctx.strokeRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function tube(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 10), mat, true, false);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

// But local : ligne de but en x = 0, filet vers +x.
function buildGoal(netTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  g.name = 'goal';
  const hw = RINK.goalHalfWidth;
  const H = 1.2;
  const D = RINK.goalDepth;
  const topD = 0.45;
  const pr = RINK.postRadius;
  const red = std('#e3232c', 0.35, { metalness: 0.2 });
  const white = std('#f2f2f2', 0.5);

  // Poteaux + barre transversale
  for (const sz of [-1, 1]) {
    g.add(tube(new THREE.Vector3(0, 0, sz * hw), new THREE.Vector3(0, H, sz * hw), pr, red));
  }
  g.add(tube(new THREE.Vector3(0, H, -hw - pr), new THREE.Vector3(0, H, hw + pr), pr, red));
  // Joints arrondis
  const jointGeo = new THREE.SphereGeometry(pr, 12, 8);
  for (const sz of [-1, 1]) {
    const j = mesh(jointGeo, red, true);
    j.position.set(0, H, sz * hw);
    g.add(j);
  }

  // Armature arrière
  const fr = 0.03;
  g.add(tube(new THREE.Vector3(topD, H, -hw), new THREE.Vector3(topD, H, hw), fr, red));
  g.add(tube(new THREE.Vector3(D, fr, -hw), new THREE.Vector3(D, fr, hw), fr, red));
  for (const sz of [-1, 1]) {
    g.add(tube(new THREE.Vector3(0, H, sz * hw), new THREE.Vector3(topD, H, sz * hw), fr, red));
    g.add(tube(new THREE.Vector3(topD, H, sz * hw), new THREE.Vector3(D, fr, sz * hw), fr, red));
    g.add(tube(new THREE.Vector3(0, fr, sz * hw), new THREE.Vector3(D, fr, sz * hw), fr, white));
  }

  // Filet : dessus, arrière incliné, côtés. UV en mètres * densité.
  const k = 8;
  const pos: number[] = [];
  const uv: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], ua: number[], ub: number[], uc: number[], ud: number[]) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
  };
  const slope = Math.hypot(D - topD, H);
  quad(
    [0, H, -hw], [0, H, hw], [topD, H, hw], [topD, H, -hw],
    [0, 0], [2 * hw * k, 0], [2 * hw * k, topD * k], [0, topD * k],
  );
  quad(
    [topD, H, -hw], [topD, H, hw], [D, 0, hw], [D, 0, -hw],
    [0, 0], [2 * hw * k, 0], [2 * hw * k, slope * k], [0, slope * k],
  );
  for (const sz of [-1, 1]) {
    const z = sz * hw;
    pos.push(0, 0, z, 0, H, z, topD, H, z, 0, 0, z, topD, H, z, D, 0, z);
    uv.push(0, 0, 0, H * k, topD * k, H * k, 0, 0, topD * k, H * k, D * k, 0);
  }
  const netGeo = new THREE.BufferGeometry();
  netGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  netGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  netGeo.computeVertexNormals();
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    color: '#ffffff',
    roughness: 0.9,
    metalness: 0,
    transparent: true,
    alphaTest: 0.05,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const net = mesh(netGeo, netMat, false, false);
  net.renderOrder = 1;
  g.add(net);

  // Voile très léger pour donner du volume au filet
  const veil = mesh(
    netGeo,
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
      roughness: 1,
    }),
  );
  veil.renderOrder = 1;
  g.add(veil);
  return g;
}

// ---------------------------------------------------------------------------
// Bancs, sol, gradins, foule
// ---------------------------------------------------------------------------

function buildBenches(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'benches';
  const zFront = -(W + BOARD_T);
  const depth = 3.0;
  const zBack = zFront - depth;
  const benchColors = [TEAMS[1].primary, TEAMS[0].primary];
  const seatMat = std('#2b2f3a', 0.7);
  const padMat = std('#20283a', 0.95);
  const fig = new THREE.CapsuleGeometry(0.2, 0.35, 4, 10);
  const head = new THREE.SphereGeometry(0.16, 12, 10);
  const players = new THREE.InstancedMesh(fig, std('#ffffff', 0.6), 14);
  const helmets = new THREE.InstancedMesh(head, std('#ffffff', 0.3), 14);
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  let n = 0;

  [-1, 1].forEach((sx, bi) => {
    const x0 = sx * 3;
    const x1 = sx * 11;
    const cx = (x0 + x1) / 2;
    const len = Math.abs(x1 - x0);
    const team = std(benchColors[bi], 0.5);

    const pad = mesh(new THREE.BoxGeometry(len, 0.04, depth), padMat, false, true);
    pad.position.set(cx, 0.02, zFront - depth / 2);
    g.add(pad);
    const seat = mesh(new THREE.BoxGeometry(len - 0.4, 0.45, 0.55), seatMat, true, true);
    seat.position.set(cx, 0.225, zBack + 0.55);
    g.add(seat);
    const back = mesh(new THREE.BoxGeometry(len + 0.3, 1.05, 0.15), team, true, true);
    back.position.set(cx, 0.525, zBack + 0.075);
    g.add(back);
    for (const ex of [x0, x1]) {
      const side = mesh(new THREE.BoxGeometry(0.15, 1.05, depth), team, true, true);
      side.position.set(ex, 0.525, zFront - depth / 2);
      g.add(side);
    }
    // joueurs assis
    for (let i = 0; i < 7; i++) {
      const px = x0 + sx * (0.7 + i * ((len - 1.4) / 6));
      m.makeTranslation(px, 0.45 + 0.375, zBack + 0.6);
      players.setMatrixAt(n, m);
      players.setColorAt(n, col.set(benchColors[bi]));
      m.makeTranslation(px, 0.45 + 0.75 + 0.18, zBack + 0.62);
      helmets.setMatrixAt(n, m);
      helmets.setColorAt(n, col.set(bi === 0 ? TEAMS[1].accent : TEAMS[0].accent));
      n++;
    }
  });
  players.castShadow = true;
  helmets.castShadow = true;
  g.add(players, helmets);
  return g;
}

interface Crowd {
  group: THREE.Group;
  update(dt: number, excitement: number): void;
}

function buildStandsAndCrowd(bannerMats: THREE.Material[]): Crowd {
  const g = new THREE.Group();
  g.name = 'stands';
  const seed = { s: 777 };

  // Sol sombre
  const floor = mesh(new THREE.PlaneGeometry(140, 100), std('#1b2030', 0.9), false, true);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  g.add(floor);

  // Allée autour des bandes
  const walk = mesh(
    ringGeometry(offsetRR(RINK_RR, BOARD_T), { hl: L + BOARD_T + 2.2, hw: W + BOARD_T + 3.6, r: R + 2.2 }, -0.02, 0.0, 24),
    std('#262c3d', 0.85),
    false,
    true,
  );
  g.add(walk);

  // Gradins en marches
  const base: RR = { hl: L + BOARD_T + 2.2, hw: W + BOARD_T + 3.6, r: R + 2.2 };
  const rows = 11;
  const d = 0.9;
  const rise = 0.45;
  const h0 = 0.9;
  const tierMats = [std('#2f3d6b', 0.8), std('#3a4a80', 0.8)];
  const frontMat = std('#1a1f2e', 0.8);
  for (let i = 0; i < rows; i++) {
    const top = h0 + i * rise;
    const ring = mesh(ringGeometry(offsetRR(base, i * d), offsetRR(base, (i + 1) * d), 0, top, 20), tierMats[i % 2], false, true);
    g.add(ring);
  }
  // Muret devant le premier rang (bande colorée)
  g.add(mesh(ringGeometry(offsetRR(base, -0.12), base, 0, h0 + 0.35, 20), frontMat, true, true));
  g.add(mesh(ringGeometry(offsetRR(base, -0.13), offsetRR(base, 0.01), h0 + 0.35, h0 + 0.45, 20), std('#ffcc1f', 0.5)));

  // Mur du fond
  const backOff = rows * d;
  const backTop = h0 + rows * rise + 3.5;
  g.add(mesh(ringGeometry(offsetRR(base, backOff), offsetRR(base, backOff + 0.4), 0, backTop, 20), std('#151a28', 0.9), false, true));

  // Bannières publicitaires sur le mur du fond (côté -Z et bouts)
  const backRR = offsetRR(base, backOff);
  const bannerGeo = new THREE.PlaneGeometry(7, 1.75);
  const by = h0 + rows * rise + 1.6;
  let bi = 0;
  for (const x of [-21, -12.6, -4.2, 4.2, 12.6, 21]) {
    const b = mesh(bannerGeo, bannerMats[bi++ % bannerMats.length]);
    b.position.set(x, by, -backRR.hw + 0.02);
    g.add(b);
  }
  for (const sx of [-1, 1]) {
    for (const z of [-4.5, 4.5]) {
      const b = mesh(bannerGeo, bannerMats[bi++ % bannerMats.length]);
      b.position.set(sx * (backRR.hl - 0.02), by, z);
      b.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(b);
    }
  }

  // Foule
  interface Fan {
    x: number;
    y: number;
    z: number;
    yaw: number;
    s: number;
    phase: number;
    freq: number;
    jump: number;
  }
  const fans: Fan[] = [];
  for (let i = 0; i < rows; i++) {
    const rr = offsetRR(base, i * d + d * 0.5);
    const pts = sampleRR(rr, 0.62);
    const top = h0 + i * rise;
    for (const p of pts) {
      if (rand(seed) < 0.28) continue; // sièges vides
      // allées (escaliers) à intervalles réguliers sur les côtés longs
      if (Math.abs(p.y) > base.hw && Math.abs(((p.x + 200) % 9) - 4.5) < 0.45) continue;
      const cx = THREE.MathUtils.clamp(p.x, -(rr.hl - rr.r), rr.hl - rr.r);
      const cz = THREE.MathUtils.clamp(p.y, -(rr.hw - rr.r), rr.hw - rr.r);
      fans.push({
        x: p.x + (rand(seed) - 0.5) * 0.12,
        y: top,
        z: p.y + (rand(seed) - 0.5) * 0.12,
        yaw: Math.atan2(cx - p.x, cz - p.y),
        s: 0.85 + rand(seed) * 0.3,
        phase: rand(seed) * Math.PI * 2,
        freq: 0.8 + rand(seed) * 1.4,
        jump: 0.6 + rand(seed) * 0.6,
      });
    }
  }

  const count = fans.length;
  const bodyLen = 0.36;
  const bodyR = 0.17;
  const bodyCenter = bodyR + bodyLen / 2;
  const headOff = bodyR * 2 + bodyLen + 0.08 - bodyCenter;
  const bodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(bodyR, bodyLen, 3, 8), std('#ffffff', 0.7), count);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 8), std('#ffffff', 0.6), count);
  bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const shirt = [
    TEAMS[0].primary, TEAMS[0].primary, TEAMS[0].primary, TEAMS[1].primary, TEAMS[1].primary, TEAMS[1].primary,
    TEAMS[0].accent, TEAMS[1].accent, TEAMS[2].primary, TEAMS[3].primary, 0xffffff, 0x222222, 0xff8fb1, 0x3ff0e0,
  ];
  const skin = [0xf5d0b0, 0xe0ac82, 0xc68a5e, 0x8d5a3b, 0x5b3a27, 0xffe0c4];
  const col = new THREE.Color();
  fans.forEach((f, i) => {
    bodies.setColorAt(i, col.set(shirt[Math.floor(rand(seed) * shirt.length)]));
    heads.setColorAt(i, col.set(skin[Math.floor(rand(seed) * skin.length)]));
  });
  if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  g.add(bodies, heads);

  const m = new THREE.Matrix4();
  const sv = new THREE.Vector3();
  let time = 0;
  let smoothEx = 0.2;

  const update = (dt: number, excitement: number) => {
    time += dt;
    const target = THREE.MathUtils.clamp(excitement, 0, 1);
    smoothEx += (target - smoothEx) * Math.min(1, dt * 6);
    const e = smoothEx;
    const calm = 1 - e;
    const speed = 1 + e * 3.2;
    for (let i = 0; i < count; i++) {
      const f = fans[i];
      const ph = time * f.freq * speed + f.phase;
      const bob = 0.025 * Math.sin(ph) * calm + e * 0.42 * f.jump * Math.abs(Math.sin(ph));
      const y = f.y + bodyCenter * f.s + bob;
      m.makeRotationY(f.yaw + Math.sin(ph * 0.5) * 0.15 * calm);
      m.scale(sv.set(f.s, f.s * (1 + e * 0.06 * Math.sin(ph * 2)), f.s));
      m.setPosition(f.x, y, f.z);
      bodies.setMatrixAt(i, m);
      m.setPosition(f.x, y + headOff * f.s, f.z);
      heads.setMatrixAt(i, m);
    }
    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
  };
  update(0, 0.2);
  // Les instances bougent : bounding sphere calculée une fois sur une zone large
  bodies.computeBoundingSphere();
  heads.computeBoundingSphere();
  if (bodies.boundingSphere) bodies.boundingSphere.radius += 1;
  if (heads.boundingSphere) heads.boundingSphere.radius += 1;

  return { group: g, update };
}

// ---------------------------------------------------------------------------

export function createArena(): Arena {
  const group = new THREE.Group();
  group.name = 'arena';

  const adMats = BRANDS.map((b) => makeAdMaterial(b));
  const bannerMats = BRANDS.map((b) => makeAdMaterial(b, 512, 128));

  group.add(buildIce());
  group.add(buildBoards(adMats));
  group.add(buildGlass());

  const netTex = makeNetTexture();
  for (const sx of [-1, 1]) {
    const goal = buildGoal(netTex);
    goal.position.set(sx * RINK.goalLineX, 0, 0);
    if (sx < 0) goal.rotation.y = Math.PI; // filet vers -x
    group.add(goal);
  }

  group.add(buildBenches());
  const crowd = buildStandsAndCrowd(bannerMats);
  group.add(crowd.group);

  return {
    group,
    update(dt: number, excitement: number) {
      crowd.update(dt, excitement);
    },
  };
}
