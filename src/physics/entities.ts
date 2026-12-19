import { GOALIE, PUCK, SKATER } from '../core/constants';
import { emptyIntent, type Intent, type TeamSide } from '../core/types';
import type { Body } from './rink';

export class Skater implements Body {
  x = 0; y = 0; vx = 0; vy = 0;
  radius = SKATER.radius;
  facing = 0; // angle (radians) dans le plan 2D
  sprint = 1;
  sprintDelay = 0;
  sprinting = false;
  shotCharge = 0;
  checkTimer = 0; // > 0 pendant l'élan de mise en échec
  checkCooldown = 0;
  checkHitDone = false;
  knockdown = 0;
  releaseCooldown = 0;
  possessTime = 0; // temps depuis qu'il porte le palet
  stopCooldown = 0;
  human = -1; // -1 = IA, 0 / 1 = joueur humain
  intent: Intent = emptyIntent();
  prevShoot = false;
  speedMult = 1; // réglé par la difficulté (IA)
  /** Power-ups portés par ce joueur (secondes restantes). */
  turbo = 0;
  superShot = 0;
  stealSkill = 1;
  /** Animation pour le rendu. */
  anim: 'idle' | 'skate' | 'shoot' | 'pass' | 'check' | 'fall' | 'celebrate' = 'idle';
  animTime = 0;

  constructor(public id: number, public team: TeamSide, public slot: number) {}

  get speed() { return Math.hypot(this.vx, this.vy); }
  get dirX() { return Math.cos(this.facing); }
  get dirY() { return Math.sin(this.facing); }
  /** Position de la palette de la crosse (là où se trouve le palet porté). */
  stickPoint(reach = SKATER.stickReach) {
    // la lame est côté droit du joueur (main basse = droite)
    const c = Math.cos(this.facing), sn = Math.sin(this.facing), side = reach * 0.3;
    return { x: this.x + c * reach - sn * side, y: this.y + sn * reach + c * side };
  }
  setAnim(a: Skater['anim']) { if (this.anim !== a) { this.anim = a; this.animTime = 0; } }
}

export class Goalie implements Body {
  x = 0; y = 0; vx = 0; vy = 0;
  radius = GOALIE.radius;
  facing = 0;
  holdTimer = 0;
  maxSpeed = 4;
  /** Point visé, calculé par l'IA du gardien. */
  targetX = 0; targetY = 0;
  catchSkill = 0.5;
  reach = 1; // multiplicateur de rayon (power-up gardien géant)
  stun = 0;
  anim: 'idle' | 'save' | 'celebrate' = 'idle';
  /** Position latérale du palet à l'arrêt (> 0 = côté droit / bouclier, < 0 = mitaine). */
  saveLateral = 0;
  animTime = 0;
  constructor(public id: number, public team: TeamSide) {}
}

export class Puck implements Body {
  x = 0; y = 0; vx = 0; vy = 0;
  radius = PUCK.radius;
  height = 0; vh = 0; // hauteur visuelle (palet soulevé sur les tirs forts)
  carrier: Skater | null = null;
  holder: Goalie | null = null;
  lastTouch: Skater | null = null;
  prevTouch: Skater | null = null;
  lastPasser: Skater | null = null;
  passTarget: Skater | null = null;
  passTime = 0;
  shotBy: Skater | null = null; // dernier tir en cours (pour les arrêts)
  /** Palet en feu (super tir) : secondes restantes. */
  onFire = 0;
  get speed() { return Math.hypot(this.vx, this.vy); }
  get loose() { return !this.carrier && !this.holder; }
  get maxSpeed() { return PUCK.maxSpeed; }
}
