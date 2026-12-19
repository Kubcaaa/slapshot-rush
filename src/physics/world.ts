// Simulation 2D d'un match : patineurs, gardiens, palet, règles de contact.
// Ne connaît ni le rendu ni les contrôles : chaque patineur reçoit un Intent avant step().
import { GOALIE, PUCK, RINK, SKATER } from '../core/constants';
import { events } from '../core/events';
import type { TeamSide } from '../core/types';
import { Goalie, Puck, Skater } from './entities';
import {
  collideBoards, collidePuckGoal, collideSkaterGoal, collideStaticCircle, GOALS, puckInGoal, targetGoalOf,
} from './rink';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const angleDiff = (a: number, b: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export interface GoalScored { team: TeamSide; scorer: Skater | null; assist: Skater | null; speed: number; }

export class World {
  skaters: Skater[] = [];
  goalies: [Goalie, Goalie];
  puck = new Puck();
  time = 0;
  /** Gelé pendant la mise en jeu : personne ne bouge. */
  frozen = false;
  /** Après un but : le palet ne compte plus. */
  goalLocked = false;
  onGoal: ((g: GoalScored) => void) | null = null;
  /** Multiplicateur de vitesse par équipe (power-up gel). */
  teamSpeed: [number, number] = [1, 1];
  /** Adhérence par équipe (power-up gel : < 1 = ça glisse). */
  teamGrip: [number, number] = [1, 1];
  /** Bonus posé sur la glace (géré par core/powerups.ts). */
  item: { kind: string; x: number; y: number } | null = null;
  /** Appelé quand un tir super est parti (pour terminer le power-up). */
  onSuperShot: ((s: Skater) => void) | null = null;
  /** Effet de jeu de l'arène (core/arenas.ts). 1 = normal. */
  mods = { skaterGlide: 1, skaterAccel: 1, puckFriction: 1, boardRestitution: PUCK.boardRestitution, boardBoost: 0 };

  constructor() {
    for (const team of [0, 1] as TeamSide[]) {
      for (let slot = 0; slot < 3; slot++) this.skaters.push(new Skater(team * 3 + slot, team, slot));
    }
    this.goalies = [new Goalie(6, 0), new Goalie(7, 1)];
  }

  teamSkaters(team: TeamSide) { return this.skaters.filter((s) => s.team === team); }
  byId(id: number) { return this.skaters.find((s) => s.id === id) ?? null; }
  /** Équipe qui contrôle le palet (porteur ou gardien), sinon null. */
  possession(): TeamSide | null {
    if (this.puck.carrier) return this.puck.carrier.team;
    if (this.puck.holder) return this.puck.holder.team;
    return null;
  }

  /** Place tout le monde pour une mise en jeu au centre. */
  resetFaceoff() {
    const p = this.puck;
    p.x = 0; p.y = 0; p.vx = 0; p.vy = 0; p.height = 0; p.vh = 0;
    p.carrier = null; p.holder = null; p.lastTouch = null; p.prevTouch = null; p.passTarget = null; p.shotBy = null; p.onFire = 0;
    const spots = [ [-1.1, 0], [-5.5, -4], [-5.5, 4] ];
    for (const s of this.skaters) {
      const side = s.team === 0 ? 1 : -1;
      const [sx, sy] = spots[s.slot];
      s.x = sx * side; s.y = sy; s.vx = 0; s.vy = 0;
      s.facing = s.team === 0 ? 0 : Math.PI;
      s.knockdown = 0; s.checkTimer = 0; s.checkCooldown = 0; s.shotCharge = 0; s.releaseCooldown = 0;
      s.sprint = 1; s.sprinting = false; s.setAnim('idle');
    }
    for (const g of this.goalies) {
      const goal = GOALS[g.team];
      g.x = goal.lineX - goal.side * 0.8; g.y = 0; g.vx = 0; g.vy = 0; g.holdTimer = 0; g.stun = 0;
      g.facing = g.team === 0 ? 0 : Math.PI; g.targetX = g.x; g.targetY = 0; g.anim = 'idle';
    }
    this.goalLocked = false;
  }

  step(dt: number) {
    this.time += dt;
    if (this.frozen) { for (const s of this.skaters) s.prevShoot = s.intent.shoot; return; }
    for (const s of this.skaters) this.updateSkater(s, dt);
    this.collideSkaters();
    for (const s of this.skaters) {
      collideBoards(s, 0.3, 0.05);
      collideSkaterGoal(s, GOALS[0]); collideSkaterGoal(s, GOALS[1]);
    }
    for (const g of this.goalies) this.updateGoalie(g, dt);
    this.updatePuck(dt);
  }

  // ---------------------------------------------------------------- patineurs
  private updateSkater(s: Skater, dt: number) {
    const it = s.intent;
    s.animTime += dt;
    s.checkCooldown = Math.max(0, s.checkCooldown - dt);
    s.releaseCooldown = Math.max(0, s.releaseCooldown - dt);
    s.stopCooldown = Math.max(0, s.stopCooldown - dt);
    const hasPuck = this.puck.carrier === s;
    s.possessTime = hasPuck ? s.possessTime + dt : 0;

    if (s.knockdown > 0) {
      s.knockdown -= dt;
      const f = Math.exp(-2.2 * dt);
      s.vx *= f; s.vy *= f;
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.shotCharge = 0; s.sprinting = false;
      s.prevShoot = it.shoot;
      if (s.knockdown <= 0) s.setAnim('idle');
      return;
    }

    let mx = it.moveX, my = it.moveY;
    const moveMag = Math.hypot(mx, my);

    // Sprint
    const wantsSprint = it.sprint && moveMag > 0.2 && s.sprint > 0.02;
    if (wantsSprint && !s.sprinting && s.sprint > 0.12) { s.sprinting = true; events.emit('sprint:start', { playerId: s.id }); }
    if (!wantsSprint) s.sprinting = false;
    if (s.turbo > 0) { s.sprint = 1; }
    if (s.sprinting) {
      if (s.turbo <= 0) s.sprint = Math.max(0, s.sprint - SKATER.sprintDrain * dt);
      s.sprintDelay = SKATER.sprintRefillDelay;
      if (s.sprint <= 0) s.sprinting = false;
    } else {
      s.sprintDelay -= dt;
      if (s.sprintDelay <= 0) s.sprint = Math.min(1, s.sprint + SKATER.sprintRefill * dt);
    }

    // Mise en échec : élan bref dans la direction choisie
    if (it.check && s.checkCooldown <= 0 && s.checkTimer <= 0 && !hasPuck) {
      const a = moveMag > 0.2 ? Math.atan2(my, mx) : s.facing;
      s.facing = a;
      s.checkTimer = SKATER.checkDuration;
      s.checkCooldown = SKATER.checkCooldown;
      s.checkHitDone = false;
      const dash = SKATER.checkDashSpeed * s.speedMult;
      s.vx = Math.cos(a) * dash; s.vy = Math.sin(a) * dash;
      s.setAnim('check');
      events.emit('check:start', { playerId: s.id });
    }

    if (s.checkTimer > 0) {
      s.checkTimer -= dt;
      const f = Math.exp(-1.0 * dt);
      s.vx *= f; s.vy *= f;
    } else {
      const top = (s.sprinting ? SKATER.sprintSpeed * (s.turbo > 0 ? 1.12 : 1) : SKATER.maxSpeed) * s.speedMult * this.teamSpeed[s.team] * (hasPuck ? 0.94 : 1);
      if (moveMag > 0.1) {
        const tx = mx * top, ty = my * top;
        let k = SKATER.accel * this.mods.skaterAccel * this.teamGrip[s.team] * (s.sprinting ? SKATER.sprintAccel : 1);
        const dot = s.vx * tx + s.vy * ty;
        if (dot < 0) {
          k *= SKATER.turnBoost;
          if (s.speed > 5 && s.stopCooldown <= 0) {
            s.stopCooldown = 0.6;
            events.emit('skate:stop', { playerId: s.id, x: s.x, y: s.y, speed: s.speed });
          }
        }
        const a = 1 - Math.exp(-k * dt);
        s.vx += (tx - s.vx) * a; s.vy += (ty - s.vy) * a;
      } else {
        const f = Math.exp(-SKATER.glide * this.mods.skaterGlide * this.teamGrip[s.team] * dt);
        s.vx *= f; s.vy *= f;
      }
    }
    s.x += s.vx * dt; s.y += s.vy * dt;

    // Orientation
    let targetA: number | null = null;
    if (moveMag > 0.2) targetA = Math.atan2(my, mx);
    else if (s.speed > 0.8) targetA = Math.atan2(s.vy, s.vx);
    if (it.aimX !== undefined && it.aimY !== undefined && (it.shoot || hasPuck) && Math.hypot(it.aimX, it.aimY) > 0.1 && moveMag < 0.2) {
      targetA = Math.atan2(it.aimY, it.aimX);
    }
    if (targetA !== null && s.checkTimer <= 0) {
      const d = angleDiff(s.facing, targetA);
      const rate = 13 * dt;
      s.facing += clamp(d, -rate, rate);
    }

    // Tir : on charge tant que le bouton est maintenu (même sans le palet : permet les tirs sur réception)
    if (it.shoot) s.shotCharge = Math.min(1, s.shotCharge + dt / SKATER.shotChargeTime);
    const released = s.prevShoot && !it.shoot;
    if (released) {
      if (hasPuck) this.shoot(s);
      s.shotCharge = 0;
    }
    s.prevShoot = it.shoot;

    if (it.pass && hasPuck) this.pass(s);

    // Animation de base
    if ((s.anim === 'shoot' || s.anim === 'pass') && s.animTime < 0.45) { /* garder */ }
    else if (s.anim === 'check' && s.checkTimer > 0) { /* garder */ }
    else if (s.anim === 'celebrate') { /* garder */ }
    else s.setAnim(s.speed > 0.6 ? 'skate' : 'idle');
  }

  /** Direction de tir/passe : visée IA, sinon déplacement, sinon orientation. */
  private aimDir(s: Skater) {
    const it = s.intent;
    if (it.aimX !== undefined && it.aimY !== undefined) {
      const m = Math.hypot(it.aimX, it.aimY);
      if (m > 0.01) return { x: it.aimX / m, y: it.aimY / m };
    }
    const m = Math.hypot(it.moveX, it.moveY);
    if (m > 0.2) return { x: it.moveX / m, y: it.moveY / m };
    return { x: s.dirX, y: s.dirY };
  }

  shoot(s: Skater, forcedPower?: number) {
    const p = this.puck;
    const power = forcedPower ?? Math.max(0.15, s.shotCharge);
    let { x: dx, y: dy } = this.aimDir(s);
    // Aide à la visée légère vers le but adverse (uniquement pour les humains : l'IA vise déjà)
    if (s.human >= 0) {
      const g = targetGoalOf(s.team);
      const goalie = this.goalies[s.team === 0 ? 1 : 0];
      // viser le côté le plus ouvert
      const aimY = goalie.y > 0 ? -RINK.goalHalfWidth * 0.55 : RINK.goalHalfWidth * 0.55;
      const tx = g.lineX - s.x, ty = aimY - s.y;
      const ta = Math.atan2(ty, tx), a = Math.atan2(dy, dx);
      const d = angleDiff(a, ta);
      if (Math.abs(d) < SKATER.aimAssistCone && Math.hypot(tx, ty) < 22) {
        const na = a + d * SKATER.aimAssist;
        dx = Math.cos(na); dy = Math.sin(na);
      }
    }
    let speed = SKATER.shotMinSpeed + (SKATER.shotMaxSpeed - SKATER.shotMinSpeed) * power * power;
    const superShot = s.superShot > 0;
    if (superShot) { speed = Math.max(speed, SKATER.shotMaxSpeed) * 1.45; }
    const sp = s.stickPoint();
    this.releasePuck(s);
    p.x = sp.x; p.y = sp.y;
    p.vx = dx * speed + s.vx * 0.3; p.vy = dy * speed + s.vy * 0.3;
    p.vh = power > 0.45 ? 2 + power * 2.5 : 0.6;
    p.shotBy = s;
    p.passTarget = null;
    if (superShot) { p.onFire = 2.5; p.vh = 0.4; s.superShot = 0; this.onSuperShot?.(s); }
    s.facing = Math.atan2(dy, dx);
    s.setAnim('shoot');
    events.emit('shot', { playerId: s.id, team: s.team, power, speed, x: p.x, y: p.y, dirX: dx, dirY: dy });
  }

  pass(s: Skater) {
    const p = this.puck;
    const dir = this.aimDir(s);
    let target: Skater | null = null;
    if (s.intent.passTo !== undefined) target = this.byId(s.intent.passTo);
    if (!target) {
      let best = -Infinity;
      for (const m of this.teamSkaters(s.team)) {
        if (m === s || m.knockdown > 0) continue;
        const tx = m.x - s.x, ty = m.y - s.y;
        const d = Math.hypot(tx, ty);
        if (d < 1) continue;
        const cos = (tx * dir.x + ty * dir.y) / d;
        const score = cos * 2 - d / 25;
        if (cos > 0.2 && score > best) { best = score; target = m; }
      }
    }
    let dx = dir.x, dy = dir.y, speed = SKATER.passMinSpeed + 4;
    if (target) {
      const d0 = Math.hypot(target.x - s.x, target.y - s.y);
      speed = clamp(d0 * 1.5 + 7, SKATER.passMinSpeed, SKATER.passMaxSpeed);
      const t = d0 / speed;
      // passe dans la course du receveur
      const lx = target.x + target.vx * t * 0.9 - s.x, ly = target.y + target.vy * t * 0.9 - s.y;
      const lm = Math.hypot(lx, ly);
      dx = lx / lm; dy = ly / lm;
    }
    const sp = s.stickPoint();
    this.releasePuck(s);
    p.x = sp.x; p.y = sp.y;
    p.vx = dx * speed; p.vy = dy * speed; p.vh = 0;
    p.passTarget = target; p.passTime = this.time; p.lastPasser = s; p.shotBy = null;
    s.facing = Math.atan2(dy, dx);
    s.setAnim('pass');
    events.emit('pass', { fromId: s.id, toId: target ? target.id : null, team: s.team, speed });
  }

  private releasePuck(s: Skater) {
    const p = this.puck;
    if (p.carrier === s) p.carrier = null;
    s.releaseCooldown = SKATER.releaseCooldown;
  }

  private touch(s: Skater) {
    const p = this.puck;
    if (p.lastTouch !== s) { p.prevTouch = p.lastTouch; p.lastTouch = s; }
  }

  private giveTo(s: Skater, stolen: boolean) {
    const p = this.puck;
    p.carrier = s; p.holder = null; p.passTarget = null; p.shotBy = null; p.vh = 0; p.height = 0;
    s.possessTime = 0;
    this.touch(s);
    events.emit('pickup', { playerId: s.id, team: s.team, stolen });
    // Tir sur réception : bouton déjà maintenu et chargé
    if (s.intent.shoot && s.shotCharge > 0.35 && !stolen) {
      this.shoot(s, s.shotCharge);
      s.shotCharge = 0;
    }
  }

  private knockLoose(s: Skater, pushX: number, pushY: number) {
    const p = this.puck;
    if (p.carrier !== s) return;
    p.carrier = null;
    p.vx = s.vx * 0.6 + pushX; p.vy = s.vy * 0.6 + pushY; p.vh = 1;
    s.releaseCooldown = 0.6;
  }

  private collideSkaters() {
    const list = this.skaters;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = a.radius + b.radius;
        if (d >= min || d === 0) continue;
        const nx = dx / d, ny = dy / d;
        const pen = min - d;
        a.x -= nx * pen / 2; a.y -= ny * pen / 2;
        b.x += nx * pen / 2; b.y += ny * pen / 2;
        const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn > 0) continue;
        // Mise en échec ?
        const attacker = a.checkTimer > 0 && !a.checkHitDone && a.team !== b.team ? a
          : b.checkTimer > 0 && !b.checkHitDone && b.team !== a.team ? b : null;
        if (attacker && (attacker === a ? b : a).knockdown <= 0) {
          const victim = attacker === a ? b : a;
          const dir = attacker === a ? 1 : -1; // normale de l'attaquant vers la victime
          const force = clamp(-vn / 13, 0.25, 1);
          attacker.checkHitDone = true;
          victim.knockdown = SKATER.knockdownTime * (0.7 + force * 0.5);
          victim.vx = nx * dir * (4 + 6 * force) + victim.vx * 0.2;
          victim.vy = ny * dir * (4 + 6 * force) + victim.vy * 0.2;
          attacker.vx *= 0.35; attacker.vy *= 0.35;
          victim.setAnim('fall');
          this.knockLoose(victim, nx * dir * 3, ny * dir * 3);
          events.emit('check', { attackerId: attacker.id, victimId: victim.id, force, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
          continue;
        }
        const e = 0.25;
        const jimp = -(1 + e) * vn / 2;
        a.vx -= jimp * nx; a.vy -= jimp * ny;
        b.vx += jimp * nx; b.vy += jimp * ny;
        if (-vn > 3) events.emit('bump', { aId: a.id, bId: b.id, force: clamp(-vn / 12, 0, 1), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
    }
  }

  // ---------------------------------------------------------------- gardiens
  private updateGoalie(g: Goalie, dt: number) {
    g.animTime += dt;
    if (g.stun > 0) g.stun -= dt;
    const goal = GOALS[g.team];
    // L'IA (ai/goalie.ts) remplit targetX/targetY ; ici on se déplace avec une vitesse limitée.
    const dx = g.targetX - g.x, dy = g.targetY - g.y;
    const d = Math.hypot(dx, dy);
    const maxV = g.stun > 0 ? 0.5 : g.maxSpeed;
    const want = Math.min(maxV, d * 9);
    const tvx = d > 1e-4 ? (dx / d) * want : 0, tvy = d > 1e-4 ? (dy / d) * want : 0;
    const a = 1 - Math.exp(-18 * dt);
    g.vx += (tvx - g.vx) * a; g.vy += (tvy - g.vy) * a;
    g.x += g.vx * dt; g.y += g.vy * dt;
    // reste devant sa cage, dans la zone
    const front = goal.lineX - goal.side * 0.25;
    if (goal.side > 0) g.x = clamp(g.x, goal.lineX - 3.5, front); else g.x = clamp(g.x, front, goal.lineX + 3.5);
    g.y = clamp(g.y, -RINK.goalHalfWidth - 1.2, RINK.goalHalfWidth + 1.2);
    // regarde le palet
    g.facing = Math.atan2(this.puck.y - g.y, this.puck.x - g.x);
    if (g.anim === 'save' && g.animTime > 0.5) g.anim = 'idle';

    if (this.puck.holder === g) {
      g.holdTimer -= dt;
      this.puck.x = g.x + Math.cos(g.facing) * 0.5; this.puck.y = g.y + Math.sin(g.facing) * 0.5;
      this.puck.vx = 0; this.puck.vy = 0;
      if (g.holdTimer <= 0 && !this.frozen) this.goalieRelease(g);
    }
  }

  private goalieRelease(g: Goalie) {
    const p = this.puck;
    // relance vers le coéquipier le plus démarqué
    let best: Skater | null = null, bestScore = -Infinity;
    for (const m of this.teamSkaters(g.team)) {
      if (m.knockdown > 0) continue;
      let nearestOpp = Infinity;
      for (const o of this.teamSkaters(g.team === 0 ? 1 : 0)) nearestOpp = Math.min(nearestOpp, Math.hypot(o.x - m.x, o.y - m.y));
      const score = nearestOpp - Math.hypot(m.x - g.x, m.y - g.y) * 0.15;
      if (score > bestScore) { bestScore = score; best = m; }
    }
    p.holder = null;
    const side = GOALS[g.team].side;
    let tx = -side, ty = 0;
    if (best) { tx = best.x - g.x; ty = best.y - g.y; }
    const m = Math.hypot(tx, ty) || 1;
    const speed = best ? clamp(m * 1.4 + 6, 10, 20) : 12;
    p.x = g.x - side * (g.radius + p.radius + 0.1);
    p.vx = (tx / m) * speed; p.vy = (ty / m) * speed;
    p.passTarget = best; p.passTime = this.time; p.lastPasser = null;
    events.emit('pass', { fromId: g.id, toId: best ? best.id : null, team: g.team, speed });
  }

  // ---------------------------------------------------------------- palet
  private updatePuck(dt: number) {
    const p = this.puck;
    // hauteur visuelle
    if (p.height > 0 || p.vh > 0) {
      p.vh -= 18 * dt; p.height += p.vh * dt;
      if (p.height <= 0) { p.height = 0; p.vh = p.vh < -2 ? -p.vh * 0.3 : 0; }
    }
    if (p.holder) return;

    if (p.carrier) {
      const s = p.carrier;
      if (s.knockdown > 0) { this.knockLoose(s, 0, 0); }
      else {
        const sp = s.stickPoint();
        p.x = sp.x; p.y = sp.y; p.vx = s.vx; p.vy = s.vy;
        // ne pas laisser le palet traverser la bande ou la cage
        collideBoards(p, 0);
        this.tryStealFrom(s, dt);
        return;
      }
    }

    // glisse libre, en sous-pas pour ne pas traverser les poteaux à grande vitesse
    const speed0 = p.speed;
    const sub = Math.max(1, Math.ceil((speed0 * dt) / 0.08));
    const h = dt / sub;
    for (let i = 0; i < sub; i++) {
      p.x += p.vx * h; p.y += p.vy * h;
      const c = collideBoards(p, this.mods.boardRestitution);
      if (c && this.mods.boardBoost > 0 && c.speed > 3) {
        // bandes néon : petit coup de fouet au rebond
        const sp2 = Math.hypot(p.vx, p.vy) || 1;
        const k2 = Math.min(PUCK.maxSpeed, sp2 + this.mods.boardBoost) / sp2;
        p.vx *= k2; p.vy *= k2;
      }
      if (c && c.speed > 1.5) events.emit('puck:board', { x: p.x, y: p.y, speed: c.speed, normalX: c.nx, normalY: c.ny });
      for (const g of GOALS) {
        const hit = collidePuckGoal(p, g, PUCK.postRestitution, PUCK.netRestitution);
        if (hit && hit.contact.speed > 1) {
          if (hit.kind === 'post') events.emit('puck:post', { x: p.x, y: p.y, speed: hit.contact.speed });
          else events.emit('puck:net', { x: p.x, y: p.y, speed: hit.contact.speed });
        }
      }
      if (this.collidePuckGoalies()) return;
      this.checkGoal();
      if (this.goalLocked) break;
    }
    // frottement
    const sp = p.speed;
    if (sp > 0) {
      const ns = Math.max(0, sp - (PUCK.friction + PUCK.drag * sp) * this.mods.puckFriction * dt);
      const f = Math.min(ns, p.onFire > 0 ? 60 : PUCK.maxSpeed) / sp;
      p.vx *= f; p.vy *= f;
    }
    if (p.onFire > 0) { p.onFire -= dt; if (sp < 12) p.onFire = 0; }
    if (p.passTarget && this.time - p.passTime > 2.5) p.passTarget = null;
    if (sp < 3) p.shotBy = null;

    if (!this.goalLocked) this.tryPickup();
  }

  private collidePuckGoalies(): boolean {
    const p = this.puck;
    for (const g of this.goalies) {
      const r = g.radius * g.reach;
      const dx = p.x - g.x, dy = p.y - g.y;
      const d = Math.hypot(dx, dy);
      if (d > r + p.radius) continue;
      const speed = p.speed;
      // palet en feu : il traverse le gardien, qui est sonné un instant
      if (p.onFire > 0) {
        if (g.stun <= 0) { g.stun = 0.6; g.anim = 'save'; g.animTime = 0; g.saveLateral = this.lateral(g); }
        continue;
      }
      // bloquer le palet s'il est lent ou si le gardien est adroit
      const catchChance = p.onFire > 0 ? 0 : speed < 6 ? 0.95 : speed < 22 ? g.catchSkill : g.catchSkill * 0.35;
      if (Math.random() < catchChance && g.stun <= 0) {
        p.holder = g; p.carrier = null; p.vx = 0; p.vy = 0; p.height = 0; p.vh = 0;
        g.holdTimer = GOALIE.holdTime; g.anim = 'save'; g.animTime = 0; g.saveLateral = this.lateral(g);
        if (speed > 5) events.emit('save', { team: g.team, goalieId: g.id, speed, caught: true, x: p.x, y: p.y });
        p.shotBy = null; p.passTarget = null;
        return true;
      }
      // déviation
      const nx = d > 0 ? dx / d : -GOALS[g.team].side, ny = d > 0 ? dy / d : 0;
      p.x = g.x + nx * (r + p.radius + 0.01); p.y = g.y + ny * (r + p.radius + 0.01);
      const vn = p.vx * nx + p.vy * ny;
      if (vn < 0) {
        p.vx -= 1.5 * vn * nx; p.vy -= 1.5 * vn * ny;
        // rebond un peu aléatoire, poussé vers l'extérieur de la cage
        const side = GOALS[g.team].side;
        p.vx += -side * speed * 0.15; p.vy += (Math.random() - 0.5) * speed * 0.4;
        p.vx *= 0.6; p.vy *= 0.6;
        g.anim = 'save'; g.animTime = 0; g.saveLateral = this.lateral(g);
        if (speed > 5) events.emit('save', { team: g.team, goalieId: g.id, speed, caught: false, x: p.x, y: p.y });
        p.shotBy = null;
      }
    }
    return false;
  }

  private lateral(g: { x: number; y: number; facing: number }) {
    const p = this.puck, c = Math.cos(g.facing), sn = Math.sin(g.facing);
    return (p.x - g.x) * -sn + (p.y - g.y) * c;
  }

  private checkGoal() {
    if (this.goalLocked) return;
    const p = this.puck;
    for (const g of GOALS) {
      if (puckInGoal(p, g)) {
        const team: TeamSide = g.side > 0 ? 0 : 1; // le but de droite rapporte à l'équipe 0
        this.goalLocked = true;
        const scorer = p.lastTouch;
        const assist = scorer && p.prevTouch && p.prevTouch.team === scorer.team && p.prevTouch !== scorer ? p.prevTouch : null;
        const speed = p.speed;
        p.vx *= 0.15; p.vy *= 0.15;
        this.onGoal?.({ team, scorer: scorer && scorer.team === team ? scorer : null, assist: scorer && scorer.team === team ? assist : null, speed });
        return;
      }
    }
  }

  private tryPickup() {
    const p = this.puck;
    let best: Skater | null = null, bestD = Infinity;
    for (const s of this.skaters) {
      if (s.knockdown > 0) continue;
      if (s.releaseCooldown > 0 && p.lastTouch === s) continue;
      const sp = s.stickPoint(SKATER.stickReach * 0.8);
      const d = Math.hypot(p.x - sp.x, p.y - sp.y);
      const bodyD = Math.hypot(p.x - s.x, p.y - s.y);
      const dd = Math.min(d, bodyD - 0.1);
      const reach = SKATER.pickupRadius * (p.passTarget === s ? 1.35 : 1);
      if (dd < reach && dd < bestD) { best = s; bestD = dd; }
    }
    if (!best) return;
    const s = best;
    const relSpeed = Math.hypot(p.vx - s.vx, p.vy - s.vy);
    // tir très puissant : difficile à contrôler, ça rebondit sur le joueur
    if (relSpeed > 24 && p.passTarget !== s && Math.random() < 0.6) {
      collideStaticCircle(p, s.x, s.y, s.radius, 0.35);
      this.touch(s);
      return;
    }
    if (p.height > 0.6) return; // palet en l'air au-dessus des crosses
    const stolen = !!p.lastTouch && p.lastTouch.team !== s.team && p.passTarget !== null;
    this.giveTo(s, stolen);
  }

  private tryStealFrom(carrier: Skater, dt: number) {
    if (carrier.possessTime < 0.35) return;
    for (const o of this.skaters) {
      if (o.team === carrier.team || o.knockdown > 0 || o.releaseCooldown > 0) continue;
      const sp = o.stickPoint(SKATER.stickReach * 0.85);
      const d = Math.hypot(this.puck.x - sp.x, this.puck.y - sp.y);
      if (d > 0.6) continue;
      // chance de chiper le palet, par seconde de contact
      const protect = carrier.sprinting ? 0.6 : 1;
      const rate = 1.6 * o.stealSkill * protect;
      if (Math.random() < rate * dt) {
        this.giveTo(o, true);
        carrier.releaseCooldown = 0.5;
        return;
      }
    }
  }
}
