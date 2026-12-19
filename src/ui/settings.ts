// Réglages du jeu (hors touches, gérées par src/input/bindings.ts),
// gardés dans le navigateur (localStorage).

import type { Difficulty, MatchConfig, GameMode } from '../core/types';
import type { ArenaId } from '../core/arenas';

export interface Settings {
  volume: { master: number; sfx: number; crowd: number; ui: number; music: number };
  match: {
    format: 'time' | 'goals';
    /** Durée en minutes si format 'time'. */
    minutes: number;
    /** Buts pour gagner si format 'goals'. */
    goals: number;
  };
  difficulty: Difficulty;
  powerups: boolean;
  /** Effets visuels (traînée, éclats, confettis). */
  effects: boolean;
  /** Dernières équipes choisies [gauche, droite]. */
  lastTeams: [string, string];
  /** Dernière arène choisie. */
  lastArena: ArenaId;
}

export const MINUTE_CHOICES = [2, 3, 5, 7];
export const GOAL_CHOICES = [3, 5, 7, 10];

export const DEFAULT_SETTINGS: Settings = {
  volume: { master: 0.8, sfx: 1, crowd: 0.7, ui: 0.8, music: 0.6 },
  match: { format: 'time', minutes: 3, goals: 5 },
  difficulty: 'normal',
  powerups: true,
  effects: true,
  lastTeams: ['polar', 'lava'],
  lastArena: 'stadium',
};

const KEY = 'slapshot-rush.settings.v1';

type Listener = (s: Settings) => void;

class SettingsStore {
  private value: Settings;
  private listeners = new Set<Listener>();

  constructor() {
    this.value = this.load();
  }

  get(): Settings {
    return this.value;
  }

  /** Modifie une partie des réglages, sauvegarde et prévient les abonnés. */
  update(fn: (draft: Settings) => void) {
    const draft = structuredClone(this.value);
    fn(draft);
    this.value = draft;
    try {
      localStorage.setItem(KEY, JSON.stringify(draft));
    } catch {
      /* navigation privée : tant pis */
    }
    this.listeners.forEach((l) => l(draft));
  }

  reset() {
    this.update((d) => Object.assign(d, structuredClone(DEFAULT_SETTINGS)));
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private load(): Settings {
    const base = structuredClone(DEFAULT_SETTINGS);
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return base;
      const saved = JSON.parse(raw) as Partial<Settings>;
      return {
        ...base,
        ...saved,
        volume: { ...base.volume, ...saved.volume },
        match: { ...base.match, ...saved.match },
      };
    } catch {
      return base;
    }
  }
}

export const settings = new SettingsStore();

/** Construit la config de match attendue par game.startMatch(). */
export function buildMatchConfig(mode: GameMode, teams: [string, string], arena: ArenaId = settings.get().lastArena): MatchConfig {
  const s = settings.get();
  return {
    mode,
    difficulty: s.difficulty,
    format:
      s.match.format === 'time'
        ? { type: 'time', seconds: s.match.minutes * 60 }
        : { type: 'goals', target: s.match.goals },
    teams,
    powerups: s.powerups,
    arena,
  };
}
