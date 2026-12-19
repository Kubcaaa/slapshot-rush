// Power-ups : un bonus à la fois sur la glace, toutes les 20 à 30 s, ramassé en passant dessus.
//  - superShot : le prochain tir du joueur part en feu, très vite, impossible à bloquer pour le gardien
//  - turbo     : sprint illimité (et un peu plus rapide) pendant 5 s
//  - giantGoalie : le gardien de l'équipe grossit pendant 8 s
//  - freeze    : les adversaires glissent et ralentissent pendant 6 s
import { RINK } from './constants';
import { events } from './events';
import type { TeamSide } from './types';
import type { Skater } from '../physics/entities';
import type { World } from '../physics/world';

export type PowerupKind = 'superShot' | 'turbo' | 'giantGoalie' | 'freeze';
export const POWERUP_KINDS: PowerupKind[] = ['superShot', 'turbo', 'giantGoalie', 'freeze'];

export const POWERUP_INFO: Record<PowerupKind, { name: string; duration: number; color: number }> = {
  superShot: { name: 'Super tir', duration: 12, color: 0xff5a1f }, // durée max pour l'utiliser
  turbo: { name: 'Turbo', duration: 5, color: 0x3cff7a },
  giantGoalie: { name: 'Gardien géant', duration: 8, color: 0xffd23f },
  freeze: { name: 'Gel', duration: 6, color: 0x6fd8ff },
};

const SPAWN_MIN = 20, SPAWN_MAX = 30, ITEM_LIFETIME = 14, PICKUP_RADIUS = 0.95;

interface Effect { kind: PowerupKind; team: TeamSide; playerId: number | null; remaining: number; }

export class Powerups {
  enabled = true;
  private timer = rand(SPAWN_MIN, SPAWN_MAX);
  private itemAge = 0;
  effects: Effect[] = [];

  constructor(private world: World) {
    world.onSuperShot = (s) => this.finish('superShot', s.team, s.id);
  }

  reset() {
    for (const e of [...this.effects]) this.endEffect(e);
    this.effects = [];
    if (this.world.item) { this.world.item = null; }
    this.timer = rand(SPAWN_MIN, SPAWN_MAX);
  }

  /** Remet le bonus à plus tard (mise en jeu), sans toucher aux effets en cours. */
  clearItem() {
    if (this.world.item) { const it = this.world.item; this.world.item = null; events.emit('powerup:despawn', { kind: it.kind as PowerupKind, x: it.x, y: it.y }); }
  }

  /** playing = le jeu tourne (le chrono des apparitions n'avance que dans ce cas). */
  update(dt: number, playing: boolean) {
    // effets en cours
    for (const e of [...this.effects]) {
      e.remaining -= dt;
      if (e.remaining <= 0) this.finish(e.kind, e.team, e.playerId);
    }
    if (!this.enabled || !playing) return;
    const w = this.world;
    if (!w.item) {
      this.timer -= dt;
      if (this.timer <= 0) this.spawn();
      return;
    }
    this.itemAge += dt;
    if (this.itemAge > ITEM_LIFETIME) { this.clearItem(); this.timer = rand(SPAWN_MIN, SPAWN_MAX); return; }
    for (const s of w.skaters) {
      if (s.knockdown > 0) continue;
      if (Math.hypot(s.x - w.item.x, s.y - w.item.y) < PICKUP_RADIUS) { this.pickup(s); break; }
    }
  }

  private spawn() {
    const w = this.world;
    for (let tries = 0; tries < 30; tries++) {
      const x = rand(-RINK.goalLineX + 4, RINK.goalLineX - 4), y = rand(-RINK.halfWidth + 2.5, RINK.halfWidth - 2.5);
      const tooClose = w.skaters.some((s) => Math.hypot(s.x - x, s.y - y) < 2.5) || Math.hypot(w.puck.x - x, w.puck.y - y) < 2;
      if (tooClose) continue;
      const kind = POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)];
      w.item = { kind, x, y };
      this.itemAge = 0;
      events.emit('powerup:spawn', { kind, x, y });
      return;
    }
    this.timer = 2; // réessayer bientôt
  }

  private pickup(s: Skater) {
    const w = this.world;
    const kind = w.item!.kind as PowerupKind;
    const { x, y } = w.item!;
    w.item = null;
    this.timer = rand(SPAWN_MIN, SPAWN_MAX);
    const info = POWERUP_INFO[kind];
    const opp: TeamSide = s.team === 0 ? 1 : 0;
    // un même effet ne se cumule pas : on relance sa durée
    const existing = this.effects.find((e) => e.kind === kind && e.team === s.team && (kind === 'giantGoalie' || kind === 'freeze' || e.playerId === s.id));
    if (existing) existing.remaining = info.duration;
    else this.effects.push({ kind, team: s.team, playerId: kind === 'giantGoalie' || kind === 'freeze' ? null : s.id, remaining: info.duration });
    switch (kind) {
      case 'superShot': s.superShot = info.duration; break;
      case 'turbo': s.turbo = info.duration; s.sprint = 1; break;
      case 'giantGoalie': w.goalies[s.team].reach = 1.6; break;
      case 'freeze': w.teamSpeed[opp] = 0.65; w.teamGrip[opp] = 0.3; break;
    }
    events.emit('powerup:pickup', { kind, playerId: s.id, team: s.team, duration: info.duration, x, y, target: kind === 'freeze' ? opp : s.team });
  }

  private finish(kind: PowerupKind, team: TeamSide, playerId: number | null) {
    const e = this.effects.find((x) => x.kind === kind && x.team === team && (x.playerId === null || x.playerId === playerId));
    if (!e) return;
    this.endEffect(e);
    this.effects.splice(this.effects.indexOf(e), 1);
    events.emit('powerup:end', { kind, team, playerId: e.playerId });
  }

  private endEffect(e: Effect) {
    const w = this.world;
    const s = e.playerId !== null ? w.byId(e.playerId) : null;
    switch (e.kind) {
      case 'superShot': if (s) s.superShot = 0; break;
      case 'turbo': if (s) s.turbo = 0; break;
      case 'giantGoalie': w.goalies[e.team].reach = 1; break;
      case 'freeze': { const opp = e.team === 0 ? 1 : 0; w.teamSpeed[opp] = 1; w.teamGrip[opp] = 1; break; }
    }
  }
}

function rand(a: number, b: number) { return a + Math.random() * (b - a); }
