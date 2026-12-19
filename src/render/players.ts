// Visuels des joueurs, gardiens et du palet. Modèle GLB si présent, sinon hockeyeur procédural cartoon.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { TeamInfo } from '../core/teams';
import type { Goalie, Puck, Skater } from '../physics/entities';
import { findClip, models, type AnimKey, type LoadedModel } from './models';

const HUMAN_COLORS = [0x22e3ff, 0xffa41b];
const mat = (color: number, rough = 0.55) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05 });
const cast = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };

// ------------------------------------------------------------------ modèle procédural
interface Rig {
  root: THREE.Group; body: THREE.Group; torso: THREE.Group; head: THREE.Group;
  armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group; stick: THREE.Group;
}

function buildProcedural(team: TeamInfo, goalie: boolean): Rig {
  const jersey = mat(team.primary, 0.7);
  const stripe = mat(team.secondary, 0.7);
  const accent = mat(team.accent, 0.4);
  const pants = mat(0x1c1f2b, 0.8);
  const skin = mat(0xf1c27d, 0.6);
  const dark = mat(0x111111, 0.4);
  const steel = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, metalness: 0.9, roughness: 0.25 });
  const visor = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.55 });

  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const s = goalie ? 1.12 : 1;

  // jambes
  const mkLeg = (side: number) => {
    const g = new THREE.Group(); g.position.set(0, 0.62 * s, side * 0.15 * s);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.12 * s, 0.22 * s, 4, 10), pants); thigh.position.y = -0.14 * s; g.add(thigh);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(goalie ? 0.15 : 0.1, 0.2 * s, 4, 10), goalie ? stripe : mat(team.primary, 0.6)); shin.position.y = -0.4 * s; g.add(shin);
    if (goalie) { const pad = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.26), stripe); pad.position.set(0.1, -0.38, 0); g.add(pad); }
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.3 * s, 0.12, 0.13), dark); boot.position.set(0.05, -0.56 * s, 0); g.add(boot);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34 * s, 0.03, 0.02), steel); blade.position.set(0.05, -0.63 * s, 0); g.add(blade);
    body.add(g); return g;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  // torse
  const torso = new THREE.Group(); torso.position.y = 0.66 * s; body.add(torso);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.29 * s, 0.32 * s, 6, 14), jersey); chest.position.y = 0.3 * s; chest.scale.set(1, 1, 1.15); torso.add(chest);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * s, 0.31 * s, 0.08, 16), stripe); band.position.y = 0.16 * s; band.scale.z = 1.15; torso.add(band);
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.33 * s, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), jersey); shoulders.position.y = 0.5 * s; shoulders.scale.set(1, 0.6, 1.35); torso.add(shoulders);
  const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.3 * s, 0.035, 6, 20), stripe); yoke.rotation.x = Math.PI / 2; yoke.position.y = 0.56 * s; yoke.scale.y = 1.3; torso.add(yoke);

  // tête casquée (grosse)
  const head = new THREE.Group(); head.position.y = 0.88 * s; torso.add(head);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), skin); face.position.set(0.04, -0.02, 0); head.add(face);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.255, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), accent); helmet.position.y = 0.02; head.add(helmet);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.06), mat(team.primary, 0.4)); ridge.position.y = 0.24; head.add(ridge);
  if (goalie) {
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10, -Math.PI / 2, Math.PI, 0, Math.PI), mat(0xf4f4f4, 0.3)); mask.position.set(0.04, -0.02, 0); mask.rotation.y = Math.PI / 2; head.add(mask);
    const cage = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6, -Math.PI / 3, (Math.PI * 2) / 3, Math.PI * 0.35, Math.PI * 0.4), new THREE.MeshStandardMaterial({ color: 0x333333, wireframe: true })); cage.rotation.y = Math.PI / 2; cage.position.x = 0.05; head.add(cage);
  } else {
    const v = new THREE.Mesh(new THREE.SphereGeometry(0.262, 14, 6, -Math.PI / 3.2, Math.PI / 1.6, Math.PI * 0.38, Math.PI * 0.16), visor); v.rotation.y = Math.PI / 2; head.add(v);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), dark); eyeL.position.set(0.21, 0.02, -0.07); head.add(eyeL);
    const eyeR = eyeL.clone(); eyeR.position.z = 0.07; head.add(eyeR);
  }

  // bras + gants
  const mkArm = (side: number) => {
    const g = new THREE.Group(); g.position.set(0, 0.5 * s, side * 0.36 * s);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.2, 4, 8), jersey); upper.position.y = -0.14; g.add(upper);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), stripe); elbow.position.y = -0.27; g.add(elbow);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.14, 4, 8), jersey); fore.position.set(0.08, -0.36, 0); fore.rotation.z = 0.6; g.add(fore);
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.17, 0.17), accent); glove.position.set(0.18, -0.44, 0); g.add(glove);
    torso.add(g); return g;
  };
  const armL = mkArm(-1), armR = mkArm(1);
  if (goalie) {
    const blocker = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.26), stripe); blocker.position.set(0.24, -0.45, 0.05); armR.add(blocker);
    const trapper = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 14), stripe); trapper.rotation.x = Math.PI / 2; trapper.position.set(0.22, -0.45, -0.05); armL.add(trapper);
  }

  // crosse, tenue à deux mains, palette posée sur la glace devant à droite
  const stick = new THREE.Group(); stick.position.set(0.15, 0.25 * s, 0.1); torso.add(stick);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.35, 0.03), mat(goalie ? 0x2a2a2a : 0xc58b4a, 0.6));
  shaft.rotation.z = -1.0; shaft.position.set(0.48, -0.55, 0.1); stick.add(shaft);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.2, 0.035), dark); tape.rotation.z = -1.0; tape.position.set(0.06, -0.26, 0.1); stick.add(tape);
  const bladeM = new THREE.Mesh(new THREE.BoxGeometry(goalie ? 0.5 : 0.34, 0.07, 0.03), dark); bladeM.position.set(1.07, -0.93 * s, 0.14); stick.add(bladeM);

  return { root: cast(root), body, torso, head, armL, armR, legL, legR, stick };
}

// ------------------------------------------------------------------ vue d'un joueur
const ONCE: AnimKey[] = ['shoot', 'pass', 'check', 'fall', 'getup', 'save', 'butterfly', 'saveGlove', 'saveBlocker'];
/** Moment où l'animation doit démarrer pour que l'impact tombe tout de suite (README Blender). */
const START_AT: Partial<Record<AnimKey, number>> = { shoot: 0.4, pass: 0.18, check: 0.12, butterfly: 0.04, saveGlove: 0.12, saveBlocker: 0.12 };

class GLBAnimator {
  mixer: THREE.AnimationMixer;
  actions = new Map<AnimKey, THREE.AnimationAction>();
  current: AnimKey | null = null;
  constructor(public object: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(object);
    for (const k of ['idle', 'skate', 'shoot', 'pass', 'check', 'fall', 'getup', 'celebrate', 'save', 'shuffle', 'butterfly', 'saveGlove', 'saveBlocker'] as AnimKey[]) {
      const c = findClip(clips, k);
      if (c) {
        const a = this.mixer.clipAction(c);
        if (ONCE.includes(k)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
        this.actions.set(k, a);
      }
    }
  }
  has(k: AnimKey) { return this.actions.has(k); }
  /** Joue une animation (fondu). */
  play(k: AnimKey, speed = 1, fade = 0.12) {
    const a = this.actions.get(k) ?? this.actions.get('idle') ?? this.actions.get('skate');
    if (!a) return;
    a.timeScale = speed;
    if (this.current === k) return;
    const prev = this.current ? this.actions.get(this.current) : null;
    a.reset();
    a.time = START_AT[k] ?? 0;
    a.fadeIn(fade).play();
    if (prev && prev !== a) prev.fadeOut(fade);
    this.current = k;
  }
  /** Fige une animation à un instant donné (armé du tir pendant la charge). */
  pose(k: AnimKey, time: number) {
    this.play(k, 0, 0.08);
    const a = this.actions.get(k);
    if (a) { a.paused = false; a.timeScale = 0; a.time = time; }
  }
  finished(k: AnimKey) {
    const a = this.actions.get(k);
    return !a || (this.current === k && a.time >= a.getClip().duration - 0.02);
  }
}

function instantiateGLB(model: LoadedModel, team: TeamInfo, targetHeight: number) {
  const obj = SkeletonUtils.clone(model.gltf.scene);
  const scale = targetHeight / Math.max(0.01, model.height);
  obj.scale.setScalar(scale);
  obj.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = true;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const tinted = mats.map((mm) => {
      const n = (mm.name || '').toLowerCase();
      const clone = (mm as THREE.MeshStandardMaterial).clone();
      if (/jersey|maillot|team_primary|primary|shirt/.test(n)) clone.color?.setHex(team.primary);
      else if (/secondary|stripe|bande/.test(n)) clone.color?.setHex(team.secondary);
      else if (/accent|helmet|casque|glove|gant/.test(n)) clone.color?.setHex(team.accent);
      return clone;
    });
    m.material = Array.isArray(m.material) ? tinted : tinted[0];
  });
  return obj;
}

export class SkaterView {
  group = new THREE.Group();
  private rig: Rig | null = null;
  private anim: GLBAnimator | null = null;
  private ring: THREE.Mesh;
  private chargeRing: THREE.Mesh;
  private sprintBar: THREE.Mesh;
  private phase = Math.random() * 10;
  private yawOffset = 0;

  constructor(public skater: Skater, team: TeamInfo) {
    if (models.skater) {
      const obj = instantiateGLB(models.skater, team, 1.9);
      this.anim = new GLBAnimator(obj, models.skater.gltf.animations);
      // le modèle regarde vers +Z (README Blender) ; notre avant local est +X
      this.yawOffset = Math.PI / 2;
      obj.rotation.y = this.yawOffset;
      const holder = new THREE.Group(); holder.add(obj); this.group.add(holder);
    } else {
      this.rig = buildProcedural(team, false);
      this.group.add(this.rig.root);
    }
    // anneau de joueur contrôlé
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.02; this.ring.renderOrder = 2;
    this.chargeRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.88, 40, 1, 0, Math.PI * 2), new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.95, depthWrite: false }));
    this.chargeRing.rotation.x = -Math.PI / 2; this.chargeRing.position.y = 0.025; this.chargeRing.renderOrder = 3;
    this.sprintBar = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.1), new THREE.MeshBasicMaterial({ color: 0x5cff8d, transparent: true, depthWrite: false }));
    this.sprintBar.rotation.x = -Math.PI / 2; this.sprintBar.position.set(0, 0.03, 0.95);
  }

  /** Ajouté à la scène à part (ne tourne pas avec le joueur). */
  decorations = new THREE.Group();
  /** Anneau d'effet de bonus (feu, turbo, gel). */
  private effectRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.78, 36), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
  /** Adhérence de l'équipe (gel) lue chaque image. */
  grip = 1;
  private fxT = Math.random() * 10;
  attachDecorations(scene: THREE.Scene) {
    this.effectRing.rotation.x = -Math.PI / 2; this.effectRing.position.y = 0.018;
    this.decorations.add(this.ring, this.chargeRing, this.sprintBar, this.effectRing);
    scene.add(this.decorations);
  }

  update(dt: number) {
    const s = this.skater;
    this.group.position.set(s.x, 0, s.y);
    this.group.rotation.y = -s.facing;
    this.decorations.position.set(s.x, 0, s.y);
    const human = s.human >= 0;
    this.ring.visible = human;
    if (human) (this.ring.material as THREE.MeshBasicMaterial).color.setHex(HUMAN_COLORS[s.human]);
    this.chargeRing.visible = s.shotCharge > 0.05 && s.knockdown <= 0;
    if (this.chargeRing.visible) {
      const g = this.chargeRing.geometry as THREE.RingGeometry;
      const want = Math.max(0.05, s.shotCharge) * Math.PI * 2;
      if (Math.abs(g.parameters.thetaLength - want) > 0.05) {
        g.dispose();
        this.chargeRing.geometry = new THREE.RingGeometry(0.75, 0.88, 40, 1, Math.PI / 2, want);
      }
      (this.chargeRing.material as THREE.MeshBasicMaterial).color.setHex(s.shotCharge >= 1 ? 0xff4d4d : 0xffe14d);
    }
    // anneau de bonus : feu (super tir), vert (turbo), bleu (gelé)
    this.fxT += dt;
    const fx = s.superShot > 0 ? 0xff5a1f : s.turbo > 0 ? 0x3cff7a : this.grip < 1 ? 0x6fd8ff : 0;
    this.effectRing.visible = fx !== 0;
    if (fx) {
      (this.effectRing.material as THREE.MeshBasicMaterial).color.setHex(fx);
      this.effectRing.scale.setScalar(1 + Math.sin(this.fxT * 8) * 0.12);
    }
    this.sprintBar.visible = human && s.sprint < 0.999;
    this.sprintBar.scale.x = Math.max(0.01, s.sprint);
    (this.sprintBar.material as THREE.MeshBasicMaterial).color.setHex(s.sprint < 0.15 ? 0xff5c5c : 0x5cff8d);

    if (this.anim) {
      this.animateGLB(dt);
      return;
    }
    this.animateProcedural(dt);
  }

  private gettingUp = false;
  private animateGLB(dt: number) {
    const s = this.skater, an = this.anim!;
    if (dt === 0) return; // jeu figé (pause, micro-pause) : ne pas changer d'animation
    if (s.anim === 'fall') { this.gettingUp = false; an.play('fall'); }
    else if (an.current === 'fall' || this.gettingUp) {
      // se relever vite (le jeu le remet en action tout de suite)
      if (!this.gettingUp && an.has('getup')) { this.gettingUp = true; an.play('getup', 2.2); }
      if (!this.gettingUp || an.finished('getup') || s.speed > 2) { this.gettingUp = false; an.play(s.speed > 0.6 ? 'skate' : 'idle'); }
    } else if (s.shotCharge > 0.05 && this.hasPuckOrReady()) {
      an.pose('shoot', 0.38 * Math.min(1, s.shotCharge * 1.4));
    } else if (s.anim === 'shoot' || s.anim === 'pass' || s.anim === 'check' || s.anim === 'celebrate') {
      an.play(s.anim);
    } else if (s.speed > 0.6) {
      an.play('skate', THREE.MathUtils.clamp(s.speed / 5.5, 0.6, 1.8));
    } else an.play('idle');
    an.mixer.update(dt);
  }
  private hasPuckOrReady() { return this.skater.anim !== 'shoot' && this.skater.anim !== 'fall'; }

  private animateProcedural(dt: number) {
    const s = this.skater, r = this.rig!;
    const speed = s.speed;
    this.phase += dt * (2.5 + speed * 1.1);
    const stride = Math.min(1, speed / 6);
    // valeurs par défaut
    r.body.rotation.set(0, 0, 0); r.body.position.set(0, 0, 0);
    r.torso.rotation.set(0, 0, -0.25 - stride * 0.25);
    r.legL.rotation.set(Math.sin(this.phase) * 0.5 * stride - 0.1 * stride, 0, 0.15);
    r.legR.rotation.set(-Math.sin(this.phase) * 0.5 * stride + 0.1 * stride, 0, 0.15);
    r.armL.rotation.set(0.2, 0, -0.5);
    r.armR.rotation.set(-0.2, 0, -0.4);
    r.stick.rotation.set(0, 0, 0);
    r.body.position.y = Math.abs(Math.sin(this.phase)) * 0.04 * stride;
    r.head.rotation.set(0, 0, 0.2 + stride * 0.15);

    switch (s.anim) {
      case 'shoot': {
        const t = Math.min(1, s.animTime / 0.3);
        const swing = Math.sin(t * Math.PI);
        r.stick.rotation.y = -1.2 + t * 1.8;
        r.stick.rotation.z = swing * 0.5;
        r.torso.rotation.y = -0.6 + t * 1.0;
        break;
      }
      case 'check': {
        r.torso.rotation.z = -0.7; r.torso.rotation.x = 0.0;
        r.armL.rotation.set(0.9, 0, -1.3); r.armR.rotation.set(-0.9, 0, -1.3);
        r.body.position.y = 0.05;
        break;
      }
      case 'fall': {
        const t = Math.min(1, s.animTime / 0.25);
        r.body.rotation.z = t * 1.45; r.body.position.y = 0.15 * t;
        r.body.rotation.x = Math.sin(s.animTime * 6) * 0.1 * (1 - t);
        break;
      }
      case 'celebrate': {
        const j = Math.abs(Math.sin(s.animTime * 7));
        r.body.position.y = j * 0.35;
        r.armL.rotation.set(2.6, 0, 0); r.armR.rotation.set(-2.6, 0, 0);
        r.torso.rotation.z = 0.1;
        r.stick.rotation.z = 1.6;
        break;
      }
    }
    // charge du tir : crosse armée
    if (s.shotCharge > 0.05 && s.anim !== 'shoot' && s.anim !== 'fall') {
      r.stick.rotation.y = -1.2 * s.shotCharge;
      r.stick.rotation.z = 0.5 * s.shotCharge;
      r.torso.rotation.y = -0.6 * s.shotCharge;
    }
  }
}

export class GoalieView {
  group = new THREE.Group();
  private rig: Rig | null = null;
  private anim: GLBAnimator | null = null;
  private t = 0;
  private shuffling = false;
  constructor(public goalie: Goalie, team: TeamInfo) {
    const src = models.goalie ?? null;
    if (src) {
      const obj = instantiateGLB(src, team, 1.95);
      obj.rotation.y = Math.PI / 2;
      this.anim = new GLBAnimator(obj, src.gltf.animations);
      this.group.add(obj);
    } else {
      this.rig = buildProcedural(team, true);
      this.group.add(this.rig.root);
    }
  }
  update(dt: number) {
    const g = this.goalie;
    this.t += dt;
    this.group.position.set(g.x, 0, g.y);
    this.group.rotation.y = -g.facing;
    this.group.scale.setScalar(g.reach);
    if (this.anim) {
      const an = this.anim;
      if (dt === 0) return;
      const lateralSpeed = Math.hypot(g.vx, g.vy);
      if (lateralSpeed > 0.9) this.shuffling = true; else if (lateralSpeed < 0.4) this.shuffling = false;
      if (g.anim === 'save') {
        const lat = g.saveLateral;
        const key: AnimKey = Math.abs(lat) < 0.3 ? 'butterfly' : lat > 0 ? 'saveBlocker' : 'saveGlove';
        an.play(an.has(key) ? key : 'save', 1.3, 0.06);
      } else if (g.anim === 'celebrate') an.play('celebrate');
      else if (this.shuffling && an.has('shuffle')) an.play('shuffle', THREE.MathUtils.clamp(lateralSpeed / 2.5, 0.7, 1.8));
      else an.play('idle');
      an.mixer.update(dt);
      return;
    }
    const r = this.rig!;
    // position de base : accroupi, jambières écartées
    r.body.position.y = -0.12; r.body.rotation.set(0, 0, 0);
    r.torso.rotation.set(0, 0, -0.35);
    r.legL.rotation.set(-0.35, 0, 0.35); r.legR.rotation.set(0.35, 0, 0.35);
    r.armL.rotation.set(0.7, 0, -0.6); r.armR.rotation.set(-0.7, 0, -0.6);
    r.stick.rotation.set(0, 0.6, 0.2);
    const lateral = Math.min(1, Math.hypot(g.vx, g.vy) / 4);
    r.body.position.y += Math.sin(this.t * 3) * 0.015 - lateral * 0.05;
    if (g.anim === 'save') {
      const k = Math.max(0, 1 - g.animTime / 0.5);
      // papillon
      r.legL.rotation.x = -1.2 * k - 0.35; r.legR.rotation.x = 1.2 * k + 0.35;
      r.body.position.y = -0.12 - 0.25 * k;
      r.armL.rotation.x = 0.7 + 0.8 * k;
    }
  }
}

export class PuckView {
  group = new THREE.Group();
  private disc: THREE.Mesh;
  private shadow: THREE.Mesh;
  private marker: THREE.Mesh;
  constructor(public puck: Puck) {
    this.disc = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 24), new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.35 }));
    this.disc.castShadow = true;
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.012;
    // petit repère au sol pour toujours voir le palet
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
    this.marker.rotation.x = -Math.PI / 2; this.marker.position.y = 0.015;
    this.fire = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.fireLight = new THREE.PointLight(0xff6a1a, 0, 5, 2);
    // palet un peu brillant : liseré lumineux + halo doux, pour le voir dans toutes les arènes
    this.rim = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.014, 6, 32), new THREE.MeshBasicMaterial({ color: 0x7fe4ff, toneMapped: false }));
    this.rim.rotation.x = Math.PI / 2;
    this.disc.add(this.rim);
    // halo posé à plat sur la glace (un sprite serait coupé en deux par la glace)
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTexture(), color: 0x38c8ff, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
    this.halo.rotation.x = -Math.PI / 2; this.halo.position.y = 0.016;
    this.group.add(this.halo);
    this.group.add(this.disc, this.shadow, this.marker, this.fire, this.fireLight);
  }
  private rim: THREE.Mesh;
  private halo: THREE.Mesh;
  private fire: THREE.Mesh;
  private fireLight: THREE.PointLight;
  private t = 0;
  update(dt: number) {
    const p = this.puck;
    this.t += dt;
    const burning = p.onFire > 0;
    this.fire.visible = burning;
    this.fireLight.intensity = burning ? 8 + Math.sin(this.t * 30) * 2 : 0;
    if (burning) {
      this.fire.position.y = 0.05 + p.height;
      this.fire.scale.set(1 + Math.sin(this.t * 25) * 0.15, 0.6 + Math.sin(this.t * 31) * 0.1, 1 + Math.cos(this.t * 23) * 0.15);
      this.fireLight.position.y = 0.4 + p.height;
    }
    (this.disc.material as THREE.MeshStandardMaterial).emissive.setHex(burning ? 0xff3a00 : 0x000000);
    this.group.position.set(p.x, 0, p.y);
    this.disc.position.y = 0.035 + p.height;
    this.disc.rotation.y += p.speed * dt * 0.5;
    const s = 1 + p.height * 0.4;
    this.shadow.scale.setScalar(s);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.35 / s;
    this.marker.visible = !p.carrier;
    // le halo grossit un peu avec la vitesse
    this.halo.visible = !burning;
    this.halo.scale.setScalar((1.4 + Math.min(p.speed, 30) * 0.015) * s);
    (this.halo.material as THREE.MeshBasicMaterial).opacity = (0.75 + Math.sin(this.t * 4) * 0.08) / s;
  }
}

let haloTex: THREE.Texture | null = null;
function haloTexture() {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return (haloTex = new THREE.CanvasTexture(c));
}
