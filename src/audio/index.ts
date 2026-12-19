// Module audio : branche les bruitages sur les événements du jeu.
// Chargé automatiquement par src/main.ts (voir ARCHITECTURE.md).

import type { GameContext } from '../core/context';
import { RINK } from '../core/constants';
import type { GameEvents } from '../core/events';
import { AudioManager } from './AudioManager';
import { MusicPlayer } from './music';
import { settings } from '../ui/settings';

let instance: AudioManager | null = null;

/** Le gestionnaire de son unique (aussi utilisé par les menus). */
export function getAudio(): AudioManager {
  if (!instance) {
    instance = new AudioManager();
    instance.setVolumes(settings.get().volume);
    settings.subscribe((s) => instance!.setVolumes(s.volume));
  }
  return instance;
}

export function init(ctx: GameContext): void {
  const audio = getAudio();
  void audio.preload();
  const { game } = ctx;
  // Les sons de jeu ne jouent que pendant un vrai match (pas pendant la démo des menus).
  const events = {
    on<K extends keyof GameEvents>(type: K, fn: (e: GameEvents[K]) => void) {
      return ctx.events.on(type, (e) => {
        if (audio.matchActive || type === 'match:start') fn(e);
      });
    },
  };

  // Panoramique : gauche/droite selon la position sur la patinoire.
  const pan = (x: number) => Math.max(-0.8, Math.min(0.8, x / RINK.halfLength));
  // Volume selon la vitesse d'impact.
  const byspeed = (speed: number, ref: number) => Math.max(0.15, Math.min(1.2, speed / ref));

  // ---------- Musique ----------
  const music = new MusicPlayer(audio);
  music.preload();
  void music.play('menu');
  (window as unknown as { slapshotMusic?: MusicPlayer }).slapshotMusic = music; // pour déboguer
  const me = ctx.events;
  me.on('match:start', () => {
    music.unduck();
    const arena = game.state.arena ?? 'stadium';
    void music.play(arena === 'lake' ? 'lake' : arena === 'neon' ? 'neon' : 'match');
  });
  me.on('overtime', () => void music.play('overtime', 0.6));
  me.on('goal', () => music.duck(0.25, 3.2)); // laisse la place à la sirène et à la foule
  me.on('match:pause', () => music.duck(0.4));
  me.on('match:resume', () => music.unduck());
  me.on('match:end', () => {
    music.duck(0.3);
    window.setTimeout(() => {
      // Si on a déjà relancé un match entre-temps, on ne touche à rien.
      if (game.state.phase !== 'ended' && !game.state.demo) return;
      music.unduck();
      void music.play('menu', 2);
    }, 2400);
  });
  me.on('match:quit', () => {
    music.unduck();
    void music.play('menu');
  });

  const skaterX = (id: number) => game.state.skaters.find((s) => s.id === id)?.x ?? 0;

  events.on('match:start', () => {
    // Lac : quelques spectateurs et du vent. Néon : foule un peu moins nombreuse que le stade.
    const arena = game.state.arena ?? 'stadium';
    audio.setAmbience(arena === 'lake' ? { crowd: 0.3, wind: 1 } : arena === 'neon' ? { crowd: 0.85, wind: 0 } : { crowd: 1, wind: 0 });
    audio.startCrowd();
    audio.setCrowdExcitement(0.2);
  });
  events.on('match:end', () => {
    audio.play('buzzer');
    audio.play('crowdCheer', { volume: 0.8 });
    audio.setCrowdExcitement(0.5);
  });
  events.on('match:pause', () => audio.setCrowdExcitement(0));
  ctx.events.on('match:quit', () => audio.stopCrowd());
  events.on('faceoff', () => audio.setCrowdExcitement(0.25));
  events.on('faceoff:drop', () => {
    audio.play('whistle');
    audio.play('faceoff');
  });
  events.on('overtime', () => {
    audio.play('buzzer', { volume: 0.8 });
    audio.play('crowdOoh', { volume: 0.8 });
  });
  events.on('clock:tick', ({ remaining }) => {
    if (remaining <= 10 && remaining > 0) audio.play('beep', { rate: remaining <= 3 ? 1.25 : 1 });
  });

  // Joueurs qui portent le « super tir » (le bonus se termine au moment du tir).
  const superShot = new Map<number, number>(); // playerId -> heure de fin (ms), Infinity si actif
  events.on('powerup:pickup', (e) => {
    if (e.kind === 'superShot') superShot.set(e.playerId, Infinity);
  });
  events.on('powerup:end', (e) => {
    if (e.kind === 'superShot' && e.playerId !== null) superShot.set(e.playerId, performance.now());
  });
  events.on('shot', (e) => {
    const p = pan(e.x);
    const end = superShot.get(e.playerId);
    if (end !== undefined && (end === Infinity || performance.now() - end < 100)) {
      superShot.delete(e.playerId);
      audio.play('shotCharged', { pan: p, volume: 1.2, rate: 0.85 });
      audio.play('powerup', { pan: p, volume: 0.5, rate: 0.7 });
      audio.play('crowdOoh', { volume: 0.7 });
      return;
    }
    if (e.power > 0.7) audio.play('shotCharged', { pan: p, volume: 0.7 + 0.3 * e.power });
    else audio.play('shot', { pan: p, volume: 0.55 + 0.5 * e.power });
  });

  // Bonus
  events.on('powerup:spawn', (e) => audio.play('powerup', { pan: pan(e.x), volume: 0.35, rate: 1.4 }));
  events.on('powerup:pickup', (e) => {
    audio.play('powerup', { pan: pan(e.x) });
    if (e.kind === 'freeze') audio.play('skateStop', { volume: 1.2, rate: 0.7 });
    if (e.kind === 'giantGoalie') audio.play('check', { volume: 0.5, rate: 0.6 });
  });
  events.on('powerup:end', (e) => {
    if (e.kind !== 'superShot') audio.play('uiBack', { volume: 0.6, rate: 0.8 });
  });
  events.on('pass', (e) => audio.play('pass', { pan: pan(skaterX(e.fromId)), volume: byspeed(e.speed, 18) }));
  events.on('pickup', (e) => {
    const x = skaterX(e.playerId);
    if (e.stolen) audio.play('stick', { pan: pan(x) });
    else audio.play('puckIce', { pan: pan(x), volume: 0.8 });
  });
  events.on('puck:post', (e) => {
    audio.play('post', { pan: pan(e.x), volume: byspeed(e.speed, 20) });
    if (e.speed > 10) audio.play('crowdOoh');
  });
  events.on('puck:board', (e) => audio.play('board', { pan: pan(e.x), volume: byspeed(e.speed, 22) }));
  events.on('puck:net', (e) => audio.play('board', { pan: pan(e.x), volume: 0.4, rate: 0.7 }));
  events.on('save', (e) => {
    audio.play(e.caught ? 'checkLight' : 'board', { pan: pan(e.x), volume: byspeed(e.speed, 22), rate: e.caught ? 0.8 : 1.1 });
    if (e.speed > 20) audio.play('crowdOoh', { volume: 0.7 });
  });
  events.on('check', (e) => {
    if (e.force > 0.5) audio.play('check', { pan: pan(e.x), volume: 0.6 + 0.5 * e.force });
    else audio.play('checkLight', { pan: pan(e.x), volume: 0.6 + 0.6 * e.force });
    if (e.force > 0.75) audio.play('crowdOoh', { volume: 0.6 });
  });
  events.on('bump', (e) => audio.play('checkLight', { pan: pan(e.x), volume: 0.25 + 0.5 * e.force }));
  events.on('sprint:start', (e) => audio.play('skate', { pan: pan(skaterX(e.playerId)), volume: 1.2 }));
  events.on('skate:stop', (e) => audio.play('skateStop', { pan: pan(e.x), volume: byspeed(e.speed, 7) }));
  events.on('goal', (e) => {
    audio.play('goalHorn');
    audio.play('crowdCheer');
    audio.setCrowdExcitement(1);
    setTimeout(() => audio.setCrowdExcitement(0.3), 3500);
    void e;
  });

  // Ambiance continue : la foule monte quand le palet s'approche d'un but,
  // et des coups de patin accompagnent les joueurs qui accélèrent.
  const strideTimers = new Map<number, number>();
  game.onFrame((dt) => {
    const st = game.state;
    if (!audio.matchActive || st.phase === 'idle' || st.paused) return;
    if (st.phase === 'playing') {
      const closeness = Math.max(0, (Math.abs(st.puck.x) - RINK.blueLineX) / (RINK.goalLineX - RINK.blueLineX));
      audio.setCrowdExcitement(0.2 + 0.6 * Math.min(1, closeness));
    }
    for (const s of st.skaters) {
      const speed = Math.hypot(s.vx, s.vy);
      if (speed < 2.5 || s.knockedDown) continue;
      // Une foulée toutes les ~0.35 s, plus vite en sprint ; seulement les humains
      // et le porteur du palet pour ne pas saturer.
      if (s.human < 0 && !s.hasPuck) continue;
      const t = (strideTimers.get(s.id) ?? 0) - dt;
      if (t <= 0) {
        audio.play('skate', { pan: pan(s.x), volume: Math.min(1, speed / 8) });
        strideTimers.set(s.id, 0.42 - Math.min(0.18, speed * 0.02));
      } else strideTimers.set(s.id, t);
    }
  });
}
