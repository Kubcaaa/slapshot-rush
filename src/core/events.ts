// Bus d'événements du jeu. Les chantiers UI / audio / FX s'y abonnent :
//   import { events } from '../core/events';
//   events.on('goal', (e) => { ... });
// Voir ARCHITECTURE.md pour la liste commentée.

import type { MatchConfig, TeamSide, MatchResult } from './types';
import type { PowerupKind } from './powerups';
import type { ArenaId } from './arenas';

export interface GameEvents {
  'match:start': { config: MatchConfig };
  'match:end': MatchResult;
  'match:pause': {};
  'match:resume': {};
  /** Le match est abandonné (retour au menu). */
  'match:quit': {};
  /** L'arène affichée change (au lancement d'un match, ou retour au stade pour la démo). ready = modèle chargé. */
  'arena:change': { arena: ArenaId; ready: boolean };
  /** Début d'une mise en jeu (après un but ou au début). countdown en secondes. */
  faceoff: { countdown: number };
  /** Le palet est lâché au centre, le jeu reprend. */
  'faceoff:drop': {};
  /** Temps écoulé à égalité : prolongation, but en or. */
  overtime: {};
  /** Chaque seconde de chrono qui passe (remaining en secondes). */
  'clock:tick': { remaining: number };
  goal: {
    team: TeamSide; // équipe qui marque
    scorerId: number | null;
    assistId: number | null;
    score: [number, number];
    goldenGoal: boolean;
    x: number; y: number; // position du palet (repère 2D)
    speed: number;
  };
  shot: { playerId: number; team: TeamSide; power: number; speed: number; x: number; y: number; dirX: number; dirY: number };
  pass: { fromId: number; toId: number | null; team: TeamSide; speed: number };
  /** Un joueur prend le contrôle du palet. */
  pickup: { playerId: number; team: TeamSide; stolen: boolean };
  /** Le palet touche un poteau. */
  'puck:post': { x: number; y: number; speed: number };
  /** Le palet rebondit sur la bande. */
  'puck:board': { x: number; y: number; speed: number; normalX: number; normalY: number };
  /** Le palet finit dans le filet sans être un but valide (ex. par derrière). */
  'puck:net': { x: number; y: number; speed: number };
  /** Arrêt du gardien. caught = il bloque le palet. */
  save: { team: TeamSide; goalieId: number; speed: number; caught: boolean; x: number; y: number };
  /** Début d'une tentative de mise en échec (élan). */
  'check:start': { playerId: number };
  /** Mise en échec réussie. force 0..1 (1 = très grosse). */
  check: { attackerId: number; victimId: number; force: number; x: number; y: number };
  /** Deux joueurs qui se percutent sans mise en échec. */
  bump: { aId: number; bId: number; force: number; x: number; y: number };
  /** Le joueur humain change de joueur contrôlé. */
  'player:switch': { human: number; playerId: number };
  'sprint:start': { playerId: number };
  /** Coup de patin "freinage" brusque (éclats de glace). */
  'skate:stop': { playerId: number; x: number; y: number; speed: number };
  /** Un bonus apparaît sur la glace. kind : 'superShot' | 'turbo' | 'giantGoalie' | 'freeze'. */
  'powerup:spawn': { kind: PowerupKind; x: number; y: number };
  /** Bonus ramassé. target = équipe qui subit l'effet (adversaire pour le gel, sinon la sienne). */
  'powerup:pickup': { kind: PowerupKind; playerId: number; team: TeamSide; duration: number; x: number; y: number; target: TeamSide };
  /** Fin d'un effet (durée écoulée, ou super tir tiré). playerId null pour les effets d'équipe. */
  'powerup:end': { kind: PowerupKind; team: TeamSide; playerId: number | null };
  /** Bonus disparu sans être ramassé. */
  'powerup:despawn': { kind: PowerupKind; x: number; y: number };
}

type Handler<T> = (payload: T) => void;

export class EventBus<E extends object> {
  private handlers = new Map<keyof E, Set<Handler<any>>>();

  on<K extends keyof E>(type: K, fn: Handler<E[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) { set = new Set(); this.handlers.set(type, set); }
    set.add(fn);
    return () => this.off(type, fn);
  }

  once<K extends keyof E>(type: K, fn: Handler<E[K]>): () => void {
    const off = this.on(type, (p) => { off(); fn(p); });
    return off;
  }

  off<K extends keyof E>(type: K, fn: Handler<E[K]>) {
    this.handlers.get(type)?.delete(fn);
  }

  emit<K extends keyof E>(type: K, payload: E[K]) {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(payload); } catch (err) { console.error(`[events] ${String(type)}`, err); }
    }
  }
}

export const events = new EventBus<GameEvents>();
