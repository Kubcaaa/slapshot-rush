// Effets des bonus : balise lumineuse sur la glace, explosion de couleur au ramassage,
// étincelles du turbo, flocons du gel, flammèches du super tir et du palet en feu.
// (Le cœur dessine déjà le jeton, les anneaux sous les joueurs concernés et le palet en feu.)

import * as THREE from 'three';
import type { GameContext } from '../core/context';
import { POWERUP_INFO, type PowerupKind } from '../core/powerups';
import { Particles } from './particles';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export function initPowerupFx(ctx: GameContext, root: THREE.Group, enabled: () => boolean) {
  const { game, events } = ctx;

  // Particules lumineuses (mélange additif)
  const glow = new Particles({
    max: 700,
    geometry: new THREE.OctahedronGeometry(1, 0),
    material: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    gravity: 1.5,
    bounce: 0.3,
    drag: 2,
  });
  root.add(glow.mesh);

  // ---------- Balise sur le bonus posé ----------
  const beacon = new THREE.Group();
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 4, 24, 1, true), beamMat);
  beam.position.y = 2;
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
  const ringGeo = new THREE.RingGeometry(0.75, 0.95, 40);
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.03;
  beacon.add(beam, ring);
  beacon.visible = false;
  root.add(beacon);

  function burst(x: number, z: number, color: string, n: number, power = 1) {
    if (!enabled()) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(1.5, 5) * power;
      glow.spawn({ x, y: rand(0.2, 0.8), z, vx: Math.cos(a) * sp, vy: rand(2, 6) * power, vz: Math.sin(a) * sp, life: rand(0.5, 1.1), size: rand(0.05, 0.11), color, spin: 10 });
    }
  }

  events.on('powerup:spawn', (e) => {
    const c = hex(POWERUP_INFO[e.kind].color);
    burst(e.x, e.y, c, 30, 0.7);
  });
  events.on('powerup:pickup', (e) => {
    const c = hex(POWERUP_INFO[e.kind].color);
    burst(e.x, e.y, c, 70, 1.2);
    burst(e.x, e.y, '#ffffff', 25, 0.9);
    // Le gel envoie des flocons sur toute l'équipe adverse.
    if (e.kind === 'freeze') for (const s of game.state.skaters) if (s.team === e.target) burst(s.x, s.y, '#bfefff', 18, 0.6);
  });
  events.on('powerup:despawn', (e) => burst(e.x, e.y, '#ffffff', 12, 0.4));

  const active = (kind: PowerupKind) => game.state.effects.filter((e) => e.kind === kind);
  let t = 0;
  let emitAcc = 0;

  game.onFrame((dt) => {
    const st = game.state;
    const d = st.paused ? 0 : Math.min(dt, 0.05);
    t += d;
    glow.update(d);

    // Balise
    const item = st.powerup;
    if (item && enabled() && !st.demo) {
      beacon.visible = true;
      beacon.position.set(item.x, 0, item.y);
      const c = POWERUP_INFO[item.kind].color;
      beamMat.color.setHex(c);
      ringMat.color.setHex(c);
      const pulse = (t * 1.4) % 1;
      ring.scale.setScalar(0.6 + pulse * 1.2);
      ringMat.opacity = 0.9 * (1 - pulse);
      beamMat.opacity = 0.22 + 0.12 * Math.sin(t * 6);
      beam.rotation.y += d * 1.5;
    } else beacon.visible = false;

    if (!enabled() || st.demo || d === 0) {
      return;
    }

    // Traînées continues (≈ 40 particules / s par joueur concerné)
    emitAcc += d * 40;
    const n = Math.floor(emitAcc);
    emitAcc -= n;
    if (n > 0) {
      for (const e of active('turbo')) {
        const s = st.skaters.find((k) => k.id === e.playerId);
        if (!s) continue;
        for (let i = 0; i < n; i++)
          glow.spawn({ x: s.x - s.vx * 0.05 + rand(-0.2, 0.2), y: rand(0.1, 0.6), z: s.y - s.vy * 0.05 + rand(-0.2, 0.2), vx: -s.vx * 0.2, vy: rand(0.5, 1.5), vz: -s.vy * 0.2, life: rand(0.3, 0.5), size: rand(0.04, 0.08), color: hex(POWERUP_INFO.turbo.color), spin: 6 });
      }
      for (const e of active('freeze')) {
        const opp = e.team === 0 ? 1 : 0;
        for (const s of st.skaters) {
          if (s.team !== opp || Math.random() > 0.35) continue;
          glow.spawn({ x: s.x + rand(-0.4, 0.4), y: rand(1.2, 2), z: s.y + rand(-0.4, 0.4), vx: 0, vy: -0.6, vz: 0, life: rand(0.6, 1), size: rand(0.04, 0.07), color: '#d8f6ff', spin: 3 });
        }
      }
      for (const e of active('superShot')) {
        const s = st.skaters.find((k) => k.id === e.playerId);
        if (!s) continue;
        glow.spawn({ x: s.x + rand(-0.25, 0.25), y: rand(0.3, 1.2), z: s.y + rand(-0.25, 0.25), vx: 0, vy: rand(1, 2.5), vz: 0, life: rand(0.25, 0.45), size: rand(0.04, 0.08), color: Math.random() < 0.5 ? '#ff5a1f' : '#ffd23f', spin: 6 });
      }
      // Palet en feu
      if (st.puck.onFire) {
        for (let i = 0; i < n * 2; i++)
          glow.spawn({ x: st.puck.x + rand(-0.1, 0.1), y: 0.1 + (st.puck.height ?? 0), z: st.puck.y + rand(-0.1, 0.1), vx: -st.puck.vx * 0.05, vy: rand(0.5, 2), vz: -st.puck.vy * 0.05, life: rand(0.2, 0.4), size: rand(0.05, 0.1), color: Math.random() < 0.6 ? '#ff5a1f' : '#ffd23f', spin: 6 });
      }
    }

  });
}
