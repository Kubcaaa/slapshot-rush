// Collisions 2D avec la patinoire : bandes (rectangle arrondi), poteaux, filets.
import { RINK } from '../core/constants';

export interface Body {
  x: number; y: number;
  vx: number; vy: number;
  radius: number;
}

export interface Contact { nx: number; ny: number; speed: number; } // normale vers l'intérieur de la glace

const HX = RINK.halfLength, HY = RINK.halfWidth, R = RINK.cornerRadius;

/** Repousse le corps à l'intérieur des bandes. Retourne le contact (vitesse d'impact normale) ou null. */
export function collideBoards(b: Body, restitution: number, tangentFriction = 0.02): Contact | null {
  const ix = HX - R, iy = HY - R;
  let nx = 0, ny = 0, pen = 0;
  const ax = Math.abs(b.x), ay = Math.abs(b.y);
  if (ax > ix && ay > iy) {
    const cx = Math.sign(b.x) * ix, cy = Math.sign(b.y) * iy;
    const dx = b.x - cx, dy = b.y - cy;
    const d = Math.hypot(dx, dy);
    const limit = R - b.radius;
    if (d > limit) { pen = d - limit; nx = -dx / d; ny = -dy / d; }
  } else {
    if (ax > HX - b.radius) { pen = ax - (HX - b.radius); nx = -Math.sign(b.x); ny = 0; }
    if (ay > HY - b.radius) {
      const p2 = ay - (HY - b.radius);
      if (p2 > pen) { pen = p2; nx = 0; ny = -Math.sign(b.y); }
    }
  }
  if (pen <= 0) return null;
  b.x += nx * pen; b.y += ny * pen;
  const vn = b.vx * nx + b.vy * ny; // négatif = va vers la bande
  if (vn >= 0) return { nx, ny, speed: 0 };
  b.vx -= (1 + restitution) * vn * nx;
  b.vy -= (1 + restitution) * vn * ny;
  // un peu de frottement tangentiel
  const tx = -ny, ty = nx;
  const vt = b.vx * tx + b.vy * ty;
  b.vx -= vt * tangentFriction * tx; b.vy -= vt * tangentFriction * ty;
  return { nx, ny, speed: -vn };
}

/** Collision cercle / cercle fixe (poteau). */
export function collideStaticCircle(b: Body, cx: number, cy: number, cr: number, restitution: number): Contact | null {
  const dx = b.x - cx, dy = b.y - cy;
  const d = Math.hypot(dx, dy);
  const min = cr + b.radius;
  if (d >= min || d === 0) return null;
  const nx = dx / d, ny = dy / d;
  b.x = cx + nx * min; b.y = cy + ny * min;
  const vn = b.vx * nx + b.vy * ny;
  if (vn >= 0) return { nx, ny, speed: 0 };
  b.vx -= (1 + restitution) * vn * nx; b.vy -= (1 + restitution) * vn * ny;
  return { nx, ny, speed: -vn };
}

/** Collision cercle / segment (deux faces). */
export function collideSegment(b: Body, x1: number, y1: number, x2: number, y2: number, restitution: number): Contact | null {
  const sx = x2 - x1, sy = y2 - y1;
  const len2 = sx * sx + sy * sy;
  let t = ((b.x - x1) * sx + (b.y - y1) * sy) / len2;
  t = Math.max(0, Math.min(1, t));
  const px = x1 + sx * t, py = y1 + sy * t;
  return collideStaticCircle(b, px, py, 0, restitution);
}

export interface GoalGeom {
  side: -1 | 1; // -1 = but de gauche (défendu par l'équipe 0), +1 = droite
  lineX: number;
  backX: number;
  postTop: { x: number; y: number };
  postBottom: { x: number; y: number };
}

export const GOALS: [GoalGeom, GoalGeom] = ([-1, 1] as const).map((side) => ({
  side,
  lineX: side * RINK.goalLineX,
  backX: side * (RINK.goalLineX + RINK.goalDepth),
  postTop: { x: side * RINK.goalLineX, y: -RINK.goalHalfWidth },
  postBottom: { x: side * RINK.goalLineX, y: RINK.goalHalfWidth },
})) as [GoalGeom, GoalGeom];

/** But défendu par une équipe : l'équipe 0 défend le but de gauche. */
export const goalOf = (team: 0 | 1) => GOALS[team];
/** But attaqué par une équipe. */
export const targetGoalOf = (team: 0 | 1) => GOALS[team === 0 ? 1 : 0];

export type NetHit = { kind: 'post' | 'net'; contact: Contact } | null;

/** Collision du palet avec les poteaux et les côtés / fond du filet. */
export function collidePuckGoal(b: Body, g: GoalGeom, restitutionPost: number, restitutionNet: number): NetHit {
  let hit: NetHit = null;
  for (const p of [g.postTop, g.postBottom]) {
    const c = collideStaticCircle(b, p.x, p.y, RINK.postRadius, restitutionPost);
    if (c && c.speed > 0) hit = { kind: 'post', contact: c };
  }
  const segs: [number, number, number, number][] = [
    [g.lineX, -RINK.goalHalfWidth, g.backX, -RINK.goalHalfWidth],
    [g.lineX, RINK.goalHalfWidth, g.backX, RINK.goalHalfWidth],
    [g.backX, -RINK.goalHalfWidth, g.backX, RINK.goalHalfWidth],
  ];
  for (const s of segs) {
    const c = collideSegment(b, s[0], s[1], s[2], s[3], restitutionNet);
    if (c && c.speed > 0 && !hit) hit = { kind: 'net', contact: c };
  }
  return hit;
}

/** Le palet est-il entièrement entré dans la cage par l'avant ? */
export function puckInGoal(b: Body, g: GoalGeom): boolean {
  const inside = g.side > 0 ? b.x > g.lineX + b.radius && b.x < g.backX : b.x < g.lineX - b.radius && b.x > g.backX;
  return inside && Math.abs(b.y) < RINK.goalHalfWidth;
}

/** Les joueurs ne traversent pas la cage : on la traite comme un rectangle plein. */
export function collideSkaterGoal(b: Body, g: GoalGeom) {
  const minX = Math.min(g.lineX, g.backX), maxX = Math.max(g.lineX, g.backX);
  const minY = -RINK.goalHalfWidth, maxY = RINK.goalHalfWidth;
  const cx = Math.max(minX, Math.min(maxX, b.x));
  const cy = Math.max(minY, Math.min(maxY, b.y));
  const dx = b.x - cx, dy = b.y - cy;
  const d = Math.hypot(dx, dy);
  if (d >= b.radius) return;
  if (d === 0) { // centre dedans : sortir par l'avant
    b.x = g.lineX - g.side * b.radius; return;
  }
  const nx = dx / d, ny = dy / d;
  b.x = cx + nx * b.radius; b.y = cy + ny * b.radius;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) { b.vx -= vn * nx * 1.2; b.vy -= vn * ny * 1.2; }
}
