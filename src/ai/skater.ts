// IA des patineurs (coéquipiers et adversaires). Produit un Intent, comme un joueur humain.
import { RINK, SKATER } from '../core/constants';
import { emptyIntent, type Intent, type TeamSide } from '../core/types';
import type { Skater } from '../physics/entities';
import { goalOf, targetGoalOf } from '../physics/rink';
import type { World } from '../physics/world';
import type { AIParams } from './difficulty';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);

type Role = 'carry' | 'support' | 'chase' | 'receive' | 'mark' | 'defend' | 'regroup';

interface Brain {
  role: Role;
  tx: number; ty: number;
  nextDecision: number;
  charging: number; // temps de charge restant (> 0 = en train de charger un tir)
  aimX: number; aimY: number;
  wantPass: number | null;
  wantCheck: boolean;
  sprint: boolean;
  carryTime: number;
  supportSide: number;
  nextCheck: number;
}

/** Calcule les rôles d'une équipe puis l'intent de chaque patineur IA. */
export class TeamAI {
  private brains = new Map<number, Brain>();

  constructor(public team: TeamSide, public params: AIParams) {}

  private brain(s: Skater): Brain {
    let b = this.brains.get(s.id);
    if (!b) {
      b = { role: 'support', tx: s.x, ty: s.y, nextDecision: 0, charging: 0, aimX: 0, aimY: 0, wantPass: null, wantCheck: false, sprint: false, carryTime: 0, supportSide: s.slot === 1 ? -1 : 1, nextCheck: 0 };
      this.brains.set(s.id, b);
    }
    return b;
  }

  reset() { this.brains.clear(); }

  update(world: World, dt: number) {
    const mates = world.teamSkaters(this.team);
    const opps = world.teamSkaters(this.team === 0 ? 1 : 0);
    const p = world.puck;
    const poss = world.possession();
    const own = goalOf(this.team), tgt = targetGoalOf(this.team);
    const side = tgt.side; // sens d'attaque

    // --- attribution des rôles
    const ai = mates.filter((s) => s.human < 0);
    const roles = new Map<number, Role>();
    if (p.holder) {
      // un gardien bloque le palet : tout le monde se replace, personne ne le harcèle
      for (const s of ai) roles.set(s.id, 'regroup');
    } else if (poss === this.team) {
      for (const s of ai) roles.set(s.id, p.carrier === s ? 'carry' : 'support');
    } else if (poss === null) {
      // palet libre : le plus proche (IA ou humain) y va, la cible de passe va le recevoir
      const byDist = [...mates].sort((a, b) => this.timeTo(a, p.x, p.y) - this.timeTo(b, p.x, p.y));
      const chaser = byDist.find((s) => s.knockdown <= 0) ?? byDist[0];
      for (const s of ai) {
        if (p.passTarget === s) roles.set(s.id, 'receive');
        else if (s === chaser) roles.set(s.id, 'chase');
        else roles.set(s.id, (p.x - own.lineX) * side < 12 ? 'defend' : 'support');
      }
      // si un coéquipier reçoit une passe, personne ne chasse à sa place
      if (p.passTarget && p.passTarget.team === this.team) for (const s of ai) if (roles.get(s.id) === 'chase') roles.set(s.id, 'support');
    } else {
      // défense : un presse le porteur, un marque, un protège la cage
      const carrierPos = p.carrier ?? { x: p.x, y: p.y };
      const byDist = [...mates].filter((s) => s.knockdown <= 0).sort((a, b) => this.timeTo(a, carrierPos.x, carrierPos.y) - this.timeTo(b, carrierPos.x, carrierPos.y));
      let chaseTaken = byDist[0] && byDist[0].human >= 0; // un humain presse déjà
      let markTaken = false;
      for (const s of byDist) {
        if (s.human >= 0) continue;
        if (!chaseTaken) { roles.set(s.id, 'chase'); chaseTaken = true; }
        else if (!markTaken) { roles.set(s.id, 'mark'); markTaken = true; }
        else roles.set(s.id, 'defend');
      }
      for (const s of ai) if (!roles.has(s.id)) roles.set(s.id, 'defend');
    }

    for (const s of ai) {
      const b = this.brain(s);
      const newRole = roles.get(s.id) ?? 'support';
      if (newRole !== b.role) { b.role = newRole; b.nextDecision = 0; if (newRole !== 'carry') { b.charging = 0; b.carryTime = 0; } }
      s.speedMult = this.params.speedMult;
      s.stealSkill = this.params.stealSkill;
      s.intent = this.think(s, b, world, dt, opps, mates, side);
    }

    // Bonus sur la glace : le joueur libre le plus proche va le chercher s'il n'est pas loin
    const item = world.item;
    if (item && !p.holder) {
      let best: Skater | null = null, bestD = 7;
      for (const s of ai) {
        const role = this.brain(s).role;
        if (role !== 'support' && role !== 'defend' && role !== 'mark') continue;
        const d = Math.hypot(item.x - s.x, item.y - s.y);
        if (d < bestD) { bestD = d; best = s; }
      }
      if (best) this.steer(best.intent, best, item.x, item.y, mates, 0);
    }
  }

  /** Temps approximatif pour atteindre un point (sert à choisir qui va au palet). */
  private timeTo(s: Skater, x: number, y: number) {
    const d = Math.hypot(x - s.x, y - s.y);
    const toward = d > 0 ? ((x - s.x) * s.vx + (y - s.y) * s.vy) / d : 0;
    return d / SKATER.maxSpeed - toward * 0.05 + (s.knockdown > 0 ? 2 : 0);
  }

  private think(s: Skater, b: Brain, w: World, dt: number, opps: Skater[], mates: Skater[], side: number): Intent {
    const it = emptyIntent();
    if (s.knockdown > 0) return it;
    const p = w.puck;
    const own = goalOf(this.team), tgt = targetGoalOf(this.team);
    b.nextDecision -= dt;
    const decide = b.nextDecision <= 0;
    if (decide) b.nextDecision = this.params.decisionInterval * rand(0.8, 1.2);

    switch (b.role) {
      case 'carry': {
        b.carryTime += dt;
        if (b.charging > 0) {
          // en train de charger : on garde la visée, on ralentit un peu
          b.charging -= dt;
          it.shoot = b.charging > 0;
          it.aimX = b.aimX; it.aimY = b.aimY;
          it.moveX = b.aimX * 0.3; it.moveY = b.aimY * 0.3;
          return it;
        }
        if (decide) {
          // où aller : vers la zone de tir, en évitant les défenseurs
          let gx = tgt.lineX - side * 5, gy = clamp(s.y * 0.6, -4, 4);
          let ax = 0, ay = 0;
          let pressure = Infinity;
          for (const o of opps) {
            const dx = s.x - o.x, dy = s.y - o.y; const d = Math.hypot(dx, dy);
            if (d < pressure) pressure = d;
            if (d < 4 && (o.x - s.x) * side > -0.5) { ax += (dy === 0 ? 1 : Math.sign(dy)) * (4 - d); ay += 0; }
          }
          gy += clamp(ax * 1.5, -5, 5);
          b.tx = gx; b.ty = clamp(gy, -RINK.halfWidth + 1.5, RINK.halfWidth - 1.5);
          b.sprint = pressure > 3 && Math.abs(tgt.lineX - s.x) > 10 && Math.random() < this.params.sprintUse;

          // tir ?
          const gdx = tgt.lineX - s.x, gdy = -s.y;
          const gd = Math.hypot(gdx, gdy);
          const angleOk = gdx * side > 1.2 && Math.abs(gdy) / Math.max(0.1, Math.abs(gdx)) < 1.6;
          const laneBlocked = opps.some((o) => this.blocksLane(s.x, s.y, tgt.lineX, 0, o.x, o.y, 0.7));
          if (angleOk && gd < this.params.shootRange && (!laneBlocked || gd < 5 || Math.random() < 0.5)) {
            const goalie = w.goalies[this.team === 0 ? 1 : 0];
            const aimY = (goalie.y > 0 ? -1 : 1) * RINK.goalHalfWidth * rand(0.45, 0.8);
            const ang = Math.atan2(aimY - s.y, tgt.lineX - s.x) + rand(-1, 1) * this.params.aimError;
            b.aimX = Math.cos(ang); b.aimY = Math.sin(ang);
            b.charging = rand(this.params.chargeMin, this.params.chargeMax) * (gd < 5 ? 0.5 : 1);
            it.shoot = true; it.aimX = b.aimX; it.aimY = b.aimY;
            return it;
          }
          // passe ?
          const stuck = b.carryTime > 3.5 && Math.random() < 0.4;
          if ((pressure < 1.9 && Math.random() < this.params.passiness) || stuck) {
            const target = this.bestPassTarget(s, mates, opps, side);
            if (target) { it.pass = true; it.passTo = target.id; b.carryTime = 0; return it; }
          }
        }
        this.steer(it, s, b.tx, b.ty, mates);
        it.sprint = b.sprint;
        return it;
      }

      case 'support': {
        if (decide) {
          const ref = p.carrier ?? { x: p.x, y: p.y };
          const lane = b.supportSide * (s.slot === 0 ? 1 : s.slot === 1 ? -1 : 1);
          const ahead = p.carrier && p.carrier.team === this.team;
          if (s.slot === 2 || (!ahead && s.slot === 1)) {
            // un joueur reste plus en retrait (défenseur)
            b.tx = clamp(ref.x - side * 6, -RINK.goalLineX + 2, RINK.goalLineX - 2);
            b.ty = clamp(-ref.y * 0.4 + lane * 2, -RINK.halfWidth + 2, RINK.halfWidth - 2);
          } else {
            b.tx = clamp(ref.x + side * 3.5, -RINK.goalLineX + 2.5, RINK.goalLineX - 2.5);
            b.ty = clamp((ref.y > 0 ? -1 : 1) * rand(3.5, 5.5), -RINK.halfWidth + 1.5, RINK.halfWidth - 1.5);
          }
          // se démarquer : s'éloigner du défenseur le plus proche
          for (const o of opps) {
            const d = Math.hypot(o.x - b.tx, o.y - b.ty);
            if (d < 2.5) { b.ty += (b.ty > o.y ? 1 : -1) * (2.5 - d); }
          }
          b.ty = clamp(b.ty, -RINK.halfWidth + 1.2, RINK.halfWidth - 1.2);
        }
        this.steer(it, s, b.tx, b.ty, mates);
        return it;
      }

      case 'receive': {
        // se placer sur la trajectoire du palet
        const sp = p.speed;
        if (sp > 1) {
          const ux = p.vx / sp, uy = p.vy / sp;
          const t = (s.x - p.x) * ux + (s.y - p.y) * uy;
          const px = p.x + ux * Math.max(0, t), py = p.y + uy * Math.max(0, t);
          this.steer(it, s, px, py, mates, 0.2);
        } else this.steer(it, s, p.x, p.y, mates, 0);
        // préparer un tir sur réception si bien placé
        const gdx = tgt.lineX - s.x;
        if (gdx * side > 1.5 && Math.abs(gdx) < this.params.shootRange * 0.8 && Math.random() < this.params.passiness * 0.3) {
          it.shoot = true; it.aimX = tgt.lineX - s.x; it.aimY = (Math.random() - 0.5) * 2 - s.y;
        }
        return it;
      }

      case 'chase': {
        if (p.carrier && p.carrier.team !== this.team) {
          const c = p.carrier;
          const lead = 0.25;
          // se placer entre le porteur et notre cage, puis aller au contact
          const ix = c.x + c.vx * lead, iy = c.y + c.vy * lead;
          const d = Math.hypot(ix - s.x, iy - s.y);
          const towardGoal = (own.lineX - c.x) * own.side * -1; // > 0 si le porteur est entre nous et notre cage
          let tx = ix, ty = iy;
          if (d > 3 && towardGoal < 0) { tx = ix - own.side * -1.2; }
          this.steer(it, s, tx, ty, mates, 0);
          if (d < 2.4 && decide && s.checkCooldown <= 0 && w.time > b.nextCheck && Math.random() < this.params.checkChance * this.params.decisionInterval) {
            b.nextCheck = w.time + rand(2.5, 4.5);
            it.check = true; it.moveX = (c.x - s.x) / Math.max(0.1, d); it.moveY = (c.y - s.y) / Math.max(0.1, d);
          }
          it.sprint = d > 4 && s.sprint > 0.5 && Math.random() < this.params.sprintUse;
        } else {
          // palet libre : aller au point d'interception
          const d = Math.hypot(p.x - s.x, p.y - s.y);
          const t = clamp(d / (SKATER.maxSpeed * s.speedMult), 0, 1.2);
          const ix = clamp(p.x + p.vx * t * 0.8, -RINK.halfLength + 0.6, RINK.halfLength - 0.6);
          const iy = clamp(p.y + p.vy * t * 0.8, -RINK.halfWidth + 0.6, RINK.halfWidth - 0.6);
          this.steer(it, s, ix, iy, mates, 0);
          it.sprint = d > 5 && s.sprint > 0.4 && Math.random() < this.params.sprintUse;
        }
        return it;
      }

      case 'mark': {
        if (decide) {
          // couvrir l'adversaire le plus dangereux sans le palet
          let target: Skater | null = null, best = Infinity;
          for (const o of opps) {
            if (o === p.carrier) continue;
            const danger = Math.hypot(o.x - own.lineX, o.y);
            if (danger < best) { best = danger; target = o; }
          }
          if (target) {
            const src = p.carrier ?? { x: p.x, y: p.y };
            // entre l'adversaire et le palet, un peu côté cage
            b.tx = target.x + (src.x - target.x) * 0.3 + own.side * 0.8;
            b.ty = target.y + (src.y - target.y) * 0.3;
          }
        }
        this.steer(it, s, b.tx, b.ty, mates, 0.3);
        return it;
      }

      case 'regroup': {
        const holder = w.puck.holder!;
        const gs = holder.team === 0 ? -1 : 1; // côté de la cage du gardien qui tient le palet
        const lane = [0, -1, 1][s.slot] * 5.5;
        let tx: number;
        if (holder.team === this.team) tx = gs * (s.slot === 0 ? 8 : 11.5); // relance : se démarquer dans sa zone
        else tx = gs * (s.slot === 0 ? 3 : 1); // l'adversaire recule vers le centre
        this.steer(it, s, tx, lane, mates, 0.6);
        return it;
      }

      case 'defend':
      default: {
        const src = p.carrier ?? { x: p.x, y: p.y };
        const gx = own.lineX - own.side * 0.5, gy = 0;
        const dx = src.x - gx, dy = src.y - gy;
        const d = Math.hypot(dx, dy) || 1;
        const r = clamp(d * 0.45, 2.5, 6);
        this.steer(it, s, gx + (dx / d) * r, gy + (dy / d) * r, mates, 0.3);
        // le puck passe à portée : on tente de le prendre (l'intent est le même)
        return it;
      }
    }
  }

  private steer(it: Intent, s: Skater, tx: number, ty: number, mates: Skater[], arrive = 0.5) {
    let dx = tx - s.x, dy = ty - s.y;
    const d = Math.hypot(dx, dy);
    // séparation entre coéquipiers
    for (const m of mates) {
      if (m === s) continue;
      const ox = s.x - m.x, oy = s.y - m.y; const od = Math.hypot(ox, oy);
      if (od < 2 && od > 0) { dx += (ox / od) * (2 - od) * 1.2; dy += (oy / od) * (2 - od) * 1.2; }
    }
    const m = Math.hypot(dx, dy);
    if (m < 0.05) return;
    const scale = arrive > 0 ? clamp(d / (arrive * 3), 0, 1) : 1;
    it.moveX = (dx / m) * scale; it.moveY = (dy / m) * scale;
  }

  private blocksLane(x1: number, y1: number, x2: number, y2: number, ox: number, oy: number, r: number) {
    const sx = x2 - x1, sy = y2 - y1; const l2 = sx * sx + sy * sy;
    const t = clamp(((ox - x1) * sx + (oy - y1) * sy) / l2, 0, 1);
    return Math.hypot(x1 + sx * t - ox, y1 + sy * t - oy) < r;
  }

  private bestPassTarget(s: Skater, mates: Skater[], opps: Skater[], side: number): Skater | null {
    let best: Skater | null = null, bestScore = -Infinity;
    for (const m of mates) {
      if (m === s || m.knockdown > 0) continue;
      const d = Math.hypot(m.x - s.x, m.y - s.y);
      if (d < 2 || d > 22) continue;
      if (opps.some((o) => this.blocksLane(s.x, s.y, m.x, m.y, o.x, o.y, 0.8))) continue;
      let open = Infinity;
      for (const o of opps) open = Math.min(open, Math.hypot(o.x - m.x, o.y - m.y));
      const progress = (m.x - s.x) * side;
      const score = Math.min(open, 5) + progress * 0.25 - d * 0.05;
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best;
  }
}
