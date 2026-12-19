// IA du gardien : se place entre le palet et sa cage, anticipe les tirs. Bon mais battable.
import { GOALIE, RINK } from '../core/constants';
import type { Goalie } from '../physics/entities';
import { GOALS } from '../physics/rink';
import type { World } from '../physics/world';
import type { AIParams } from './difficulty';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class GoalieAI {
  private idealX = 0;
  private idealY = 0;
  private noisePhase = Math.random() * 10;

  constructor(public goalie: Goalie, public params: AIParams['goalie']) {
    this.apply();
  }

  apply() {
    this.goalie.maxSpeed = this.params.maxSpeed;
    this.goalie.catchSkill = this.params.catchSkill;
  }

  update(world: World, dt: number) {
    const g = this.goalie, p = world.puck, goal = GOALS[g.team];
    const side = goal.side;
    // distance du palet à la cage
    const dx = p.x - goal.lineX, dy = p.y;
    const dist = Math.hypot(dx, dy);
    const inFront = (goal.lineX - p.x) * side > -0.2;

    // Position de base : sur la ligne cage -> palet, plus avancé quand le palet est loin
    const depth = clamp(GOALIE.depthMin + (dist - 3) * 0.08, GOALIE.depthMin, GOALIE.depthMax);
    let tx: number, ty: number;
    if (inFront && dist > 0.5) {
      tx = goal.lineX + (dx / dist) * depth;
      ty = (dy / dist) * depth * 1.2 + clamp(dy * 0.08, -0.5, 0.5);
    } else {
      // palet derrière la cage : coller au poteau du côté du palet
      tx = goal.lineX - side * 0.5;
      ty = Math.sign(p.y || 1) * (RINK.goalHalfWidth - 0.3);
    }

    // Anticipation : un tir arrive vers la cage -> se mettre sur la trajectoire
    const towardGoal = p.vx * side > 4 && p.loose;
    if (towardGoal) {
      const t = (goal.lineX - side * depth - p.x) / p.vx;
      if (t > 0 && t < 1.2) {
        const cross = p.y + p.vy * t;
        if (Math.abs(cross) < RINK.goalHalfWidth + 0.8) {
          ty = ty + (clamp(cross, -RINK.goalHalfWidth, RINK.goalHalfWidth) - ty) * this.params.anticipation;
        }
      }
    }

    // Erreur de placement (plus grande en facile)
    this.noisePhase += dt;
    ty += Math.sin(this.noisePhase * 1.7) * this.params.posError * 0.6;

    // Temps de réaction : la cible suit l'idéal avec du retard
    const k = 1 - Math.exp(-dt / Math.max(0.01, this.params.reaction));
    this.idealX += (tx - this.idealX) * k;
    this.idealY += (ty - this.idealY) * k;
    g.targetX = this.idealX;
    g.targetY = clamp(this.idealY, -RINK.goalHalfWidth - 0.4, RINK.goalHalfWidth + 0.4);
  }

  reset() {
    const goal = GOALS[this.goalie.team];
    this.idealX = goal.lineX - goal.side * 0.8; this.idealY = 0;
  }
}
