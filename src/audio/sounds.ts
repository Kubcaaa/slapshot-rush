// Catalogue des bruitages. Les fichiers sont dans public/sounds/ et sont
// générés par src/audio/gen/generate-sounds.mjs (CC0, voir public/sounds/CREDITS.md).

export type SoundBus = 'sfx' | 'crowd' | 'ui' | 'music';

export interface SoundDef {
  /** Fichiers possibles : un est tiré au hasard à chaque lecture. */
  files: string[];
  bus: SoundBus;
  /** Volume de base (0..1). */
  volume?: number;
  /** Variation aléatoire de hauteur (0.05 = ±5 %). */
  pitchJitter?: number;
  /** Nombre maximal de lectures simultanées de ce son. */
  maxVoices?: number;
  /** Délai minimal entre deux lectures, en secondes. */
  cooldown?: number;
  loop?: boolean;
}

const v = (base: string, n: number) =>
  Array.from({ length: n }, (_, i) => `${base}_${i + 1}.wav`);

export const SOUNDS = {
  shot: { files: v('shot', 3), bus: 'sfx', volume: 0.9, pitchJitter: 0.06, maxVoices: 3 },
  shotCharged: { files: ['shot_charged.wav'], bus: 'sfx', volume: 1, pitchJitter: 0.04, maxVoices: 2 },
  pass: { files: v('pass', 2), bus: 'sfx', volume: 0.6, pitchJitter: 0.08, maxVoices: 3 },
  stick: { files: v('stick', 2), bus: 'sfx', volume: 0.55, pitchJitter: 0.1, maxVoices: 3, cooldown: 0.06 },
  post: { files: v('post', 2), bus: 'sfx', volume: 0.9, pitchJitter: 0.03, maxVoices: 2 },
  board: { files: v('board', 3), bus: 'sfx', volume: 0.7, pitchJitter: 0.08, maxVoices: 4, cooldown: 0.04 },
  check: { files: v('check', 2), bus: 'sfx', volume: 1, pitchJitter: 0.05, maxVoices: 2 },
  checkLight: { files: ['check_light.wav'], bus: 'sfx', volume: 0.7, pitchJitter: 0.1, maxVoices: 3 },
  skate: { files: v('skate', 3), bus: 'sfx', volume: 0.25, pitchJitter: 0.12, maxVoices: 4, cooldown: 0.05 },
  skateStop: { files: ['skate_stop.wav'], bus: 'sfx', volume: 0.5, pitchJitter: 0.08, maxVoices: 2, cooldown: 0.2 },
  puckIce: { files: ['puck_ice.wav'], bus: 'sfx', volume: 0.4, pitchJitter: 0.1, maxVoices: 2 },
  crowdLoop: { files: ['crowd_loop.m4a'], bus: 'crowd', volume: 0.5, loop: true },
  windLoop: { files: ['wind_loop.m4a'], bus: 'crowd', volume: 0.45, loop: true },
  crowdCheer: { files: ['crowd_cheer.m4a'], bus: 'crowd', volume: 0.9, maxVoices: 1 },
  crowdOoh: { files: ['crowd_ooh.m4a'], bus: 'crowd', volume: 0.7, maxVoices: 1, cooldown: 2 },
  goalHorn: { files: ['goal_horn.m4a'], bus: 'sfx', volume: 0.85, maxVoices: 1 },
  whistle: { files: ['whistle.wav'], bus: 'sfx', volume: 0.35, maxVoices: 1 },
  faceoff: { files: ['faceoff_drop.wav'], bus: 'sfx', volume: 0.6, maxVoices: 1 },
  buzzer: { files: ['buzzer_end.wav'], bus: 'sfx', volume: 0.3, maxVoices: 1 },
  beep: { files: ['countdown_beep.wav'], bus: 'ui', volume: 0.25, maxVoices: 1 },
  uiMove: { files: ['ui_move.wav'], bus: 'ui', volume: 0.45, maxVoices: 2 },
  uiSelect: { files: ['ui_select.wav'], bus: 'ui', volume: 0.55, maxVoices: 2 },
  uiBack: { files: ['ui_back.wav'], bus: 'ui', volume: 0.5, maxVoices: 2 },
  powerup: { files: ['powerup.wav'], bus: 'sfx', volume: 0.7, maxVoices: 1 },
} satisfies Record<string, SoundDef>;

export type SoundId = keyof typeof SOUNDS;
