import type { ArenaId } from './arenas';
export type TeamSide = 0 | 1; // 0 = équipe de gauche au coup d'envoi (attaque vers la droite), 1 = droite

export type GameMode = 'solo' | 'versus' | 'coop';
export type Difficulty = 'easy' | 'normal' | 'hard';

export type MatchFormat =
  | { type: 'time'; seconds: number }
  | { type: 'goals'; target: number };

export interface MatchConfig {
  mode: GameMode;
  difficulty: Difficulty;
  format: MatchFormat;
  /** Identifiants d'équipes (voir core/teams.ts) : [gauche, droite] */
  teams: [string, string];
  powerups: boolean;
  /** Arène (voir core/arenas.ts). Absent = 'stadium'. */
  arena?: ArenaId;
}

export interface MatchResult {
  score: [number, number];
  winner: TeamSide | null;
  config: MatchConfig;
}

export type MatchPhase = 'idle' | 'faceoff' | 'playing' | 'goal' | 'ended';

/** Ce qu'un joueur veut faire à cette frame (humain ou IA produisent la même chose). */
export interface Intent {
  moveX: number; // -1..1
  moveY: number; // -1..1 (négatif = haut de l'écran)
  shoot: boolean; // maintenu
  pass: boolean; // appui (front montant)
  check: boolean; // appui
  sprint: boolean; // maintenu
  switchPlayer: boolean; // appui
  /** Direction de visée explicite (IA). Sinon : direction du déplacement. */
  aimX?: number;
  aimY?: number;
  /** Cible de passe explicite (IA) : id du coéquipier. */
  passTo?: number;
}

export const emptyIntent = (): Intent => ({
  moveX: 0, moveY: 0, shoot: false, pass: false, check: false, sprint: false, switchPlayer: false,
});
