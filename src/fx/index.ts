// Module FX : traînée du palet, éclats de glace, onde de choc, confettis.
// Chargé automatiquement par src/main.ts. Le cœur gère déjà micro-pause, ralenti
// et secousses ; on ajoute une micro-pause plus marquée sur les très grosses mises en échec.

import * as THREE from 'three';
import type { GameContext } from '../core/context';
import { RINK } from '../core/constants';
import { getTeam } from '../core/teams';
import { settings } from '../ui/settings';
import { Particles } from './particles';
import { GlowTrail, PuckTrail } from './trail';
import { initPowerupFx } from './powerupFx';

const ICE_COLORS = ['#ffffff', '#e6f6ff', '#c8ecff', '#a9dcff'];
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

export function init(ctx: GameContext): void {
  const { scene, game, events } = ctx;
  const root = new THREE.Group();
  root.name = 'fx';
  scene.add(root);

  // ---------- Éclats de glace ----------
  const shardGeo = new THREE.TetrahedronGeometry(1, 0);
  shardGeo.scale(1, 0.5, 1);
  const shards = new Particles({
    max: 600,
    geometry: shardGeo,
    material: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }),
    gravity: 14,
    bounce: 0.25,
    drag: 2.5,
  });
  root.add(shards.mesh);

  // Poudre de neige (petits carrés qui flottent un peu plus)
  const snow = new Particles({
    max: 400,
    geometry: new THREE.PlaneGeometry(1, 1),
    material: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
    gravity: 4,
    bounce: 0,
    drag: 4,
  });
  root.add(snow.mesh);

  // ---------- Confettis ----------
  const confettiGeo = new THREE.PlaneGeometry(1, 0.55);
  const confetti = new Particles({
    max: 900,
    geometry: confettiGeo,
    material: new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
    gravity: 6,
    bounce: 0,
    drag: 1.2,
    terminalFall: 2.2,
    flutter: 0.9,
  });
  root.add(confetti.mesh);

  // ---------- Traînée du palet ----------
  const trail = new PuckTrail();
  root.add(trail.mesh);
  // Petite traînée permanente pour suivre le palet des yeux (la grosse traînée ne sort que sur les tirs).
  const glow = new GlowTrail();
  root.add(glow.mesh);
  glow.setArena(game.state.arena ?? 'stadium');
  events.on('arena:change', (e) => glow.setArena(e.arena));

  // ---------- Ondes de choc sur la glace ----------
  const ringGeo = new THREE.RingGeometry(0.82, 1, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const rings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; dur: number; size: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 3;
    root.add(mesh);
    rings.push({ mesh, mat, t: 0, dur: 0, size: 1 });
  }
  let ringNext = 0;
  const ring = (x: number, z: number, size: number, color: THREE.ColorRepresentation, dur = 0.45) => {
    const r = rings[ringNext];
    ringNext = (ringNext + 1) % rings.length;
    r.mesh.position.set(x, 0.04, z);
    r.mat.color.set(color);
    r.t = 0;
    r.dur = dur;
    r.size = size;
    r.mesh.visible = true;
  };

  const enabled = () => settings.get().effects;
  initPowerupFx(ctx, root, enabled);

  // ---------- Émetteurs ----------

  /** Gerbe d'éclats. (x, z) sur la glace, (dx, dz) direction principale. */
  function iceSpray(x: number, z: number, dx: number, dz: number, amount: number, spread = 1.2, power = 1) {
    if (!enabled()) return;
    const n = Math.round(amount);
    const baseA = Math.atan2(dz, dx);
    for (let i = 0; i < n; i++) {
      const a = baseA + rand(-spread, spread) * 0.5;
      const sp = rand(2, 6.5) * power;
      shards.spawn({
        x: x + rand(-0.1, 0.1), y: 0.05, z: z + rand(-0.1, 0.1),
        vx: Math.cos(a) * sp, vy: rand(1.5, 4.5) * power, vz: Math.sin(a) * sp,
        life: rand(0.35, 0.8), size: rand(0.03, 0.075), color: pick(ICE_COLORS), spin: 18,
      });
    }
    for (let i = 0; i < n * 0.7; i++) {
      const a = baseA + rand(-spread, spread) * 0.6;
      const sp = rand(1, 3.5) * power;
      snow.spawn({
        x: x + rand(-0.15, 0.15), y: 0.05, z: z + rand(-0.15, 0.15),
        vx: Math.cos(a) * sp, vy: rand(0.5, 2), vz: Math.sin(a) * sp,
        life: rand(0.4, 0.9), size: rand(0.04, 0.1), color: '#ffffff', spin: 4,
      });
    }
  }

  /** Éclats tout autour d'un point (impacts). */
  function iceBurst(x: number, z: number, amount: number, power = 1) {
    if (!enabled()) return;
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * Math.PI * 2;
      iceSpray(x, z, Math.cos(a), Math.sin(a), 1, 0.4, power);
    }
  }

  function confettiBurst(x: number, z: number, colors: string[], amount: number) {
    if (!enabled()) return;
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(1, 6);
      confetti.spawn({
        x, y: rand(0.5, 1.5), z,
        vx: Math.cos(a) * sp, vy: rand(6, 12), vz: Math.sin(a) * sp,
        life: rand(3, 5), size: rand(0.12, 0.2), color: pick(colors), spin: 14,
      });
    }
  }

  function confettiRain(colors: string[], amount: number) {
    if (!enabled()) return;
    for (let i = 0; i < amount; i++) {
      confetti.spawn({
        x: rand(-RINK.halfLength, RINK.halfLength), y: rand(6, 12), z: rand(-RINK.halfWidth, RINK.halfWidth),
        vx: rand(-0.5, 0.5), vy: rand(-1, 0), vz: rand(-0.5, 0.5),
        life: rand(4, 6.5), size: rand(0.14, 0.22), color: pick(colors), spin: 10,
      });
    }
  }

  const teamColors = (side: 0 | 1) => {
    const t = getTeam(game.state.config?.teams[side] ?? '');
    const c = (n: number) => '#' + n.toString(16).padStart(6, '0');
    return [c(t.primary), c(t.secondary), c(t.accent), '#ffd23f', '#ffffff'];
  };

  const skater = (id: number) => game.state.skaters.find((s) => s.id === id);

  // ---------- Événements ----------

  events.on('shot', (e) => {
    // Gerbe vers l'arrière du tir, plus forte si chargé.
    iceSpray(e.x, e.y, -e.dirX, -e.dirY, 4 + e.power * 14, 1.6, 0.6 + e.power * 0.6);
    if (e.power > 0.7) ring(e.x, e.y, 1.2 + e.power, '#ffd23f', 0.35);
  });

  events.on('skate:stop', (e) => {
    const s = skater(e.playerId);
    const vx = s?.vx ?? 1, vy = s?.vy ?? 0;
    const len = Math.hypot(vx, vy) || 1;
    // Le freinage projette la glace vers l'avant et sur le côté.
    iceSpray(e.x, e.y, vx / len, vy / len, 8 + e.speed * 2, 1.4, 0.7 + e.speed * 0.05);
  });

  events.on('check', (e) => {
    iceBurst(e.x, e.y, 6 + e.force * 22, 0.8 + e.force * 0.6);
    ring(e.x, e.y, 1 + e.force * 2.2, '#ffffff', 0.4);
    // Micro-pause supplémentaire sur les très grosses mises en échec.
    if (e.force > 0.85 && enabled()) game.hitstop(0.05);
  });

  events.on('bump', (e) => {
    if (e.force > 0.3) iceBurst(e.x, e.y, 3 + e.force * 6, 0.6);
  });

  events.on('puck:board', (e) => {
    if (e.speed > 14) iceSpray(e.x, e.y, e.normalX, e.normalY, (e.speed - 14) * 0.6, 1.8, 0.6);
  });

  events.on('puck:post', (e) => {
    ring(e.x, e.y, 0.9, '#ffe9a0', 0.3);
    iceBurst(e.x, e.y, 4, 0.5);
  });

  events.on('save', (e) => {
    if (e.speed > 15) iceBurst(e.x, e.y, 6, 0.7);
  });

  events.on('goal', (e) => {
    const colors = teamColors(e.team);
    // Le palet est dans le but : confettis qui jaillissent du filet, puis pluie sur la patinoire.
    const netX = Math.sign(e.x || 1) * (RINK.goalLineX + RINK.goalDepth * 0.5);
    confettiBurst(netX, e.y * 0.5, colors, e.goldenGoal ? 320 : 220);
    ring(netX, 0, 3.5, colors[0], 0.7);
    iceBurst(netX, 0, 14, 1.1);
    window.setTimeout(() => confettiRain(colors, e.goldenGoal ? 420 : 200), 250);
  });

  events.on('match:end', (e) => {
    if (e.winner !== null) confettiRain(teamColors(e.winner), 500);
  });

  events.on('match:start', () => {
    confetti.clear();
    shards.clear();
    snow.clear();
    trail.reset();
    glow.reset();
  });

  // ---------- Boucle ----------
  game.onFrame((dt) => {
    const st = game.state;
    const d = st.paused ? 0 : Math.min(dt, 0.05);
    if (d > 0) {
      shards.update(d);
      snow.update(d);
      confetti.update(d);
      for (const r of rings) {
        if (!r.mesh.visible) continue;
        r.t += d;
        const k = r.t / r.dur;
        if (k >= 1) {
          r.mesh.visible = false;
          continue;
        }
        const ease = 1 - Math.pow(1 - k, 3);
        r.mesh.scale.setScalar(0.2 + ease * r.size);
        r.mat.opacity = 0.9 * (1 - k);
      }
    }
    const p = st.puck;
    trail.fire = !!st.puck.onFire;
    if (enabled() && st.phase !== 'idle') {
      trail.update(d, p.x, p.height ?? 0, p.y, Math.hypot(p.vx, p.vy));
      if (d > 0) glow.update(d, p.x, p.height ?? 0, p.y);
    } else {
      trail.mesh.visible = false;
      glow.mesh.visible = false;
    }
  });

  // Accès pour d'autres modules (ex. bonus « super tir » : fx.trail.fire = true).
  (window as unknown as { slapshotFx?: unknown }).slapshotFx = { trail, glow, iceSpray, iceBurst, confettiBurst, confettiRain, ring };
}
