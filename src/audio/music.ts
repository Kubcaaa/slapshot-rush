// Musique : une boucle pour les menus, une par arène pour le match, une plus intense pour la prolongation.
// Morceaux CC0 de SubspaceAudio (voir public/music/CREDITS.md).
// Fondus enchaînés entre les morceaux, et la musique baisse pendant la pause et les buts.

import type { AudioManager } from './AudioManager';

export type Track = 'menu' | 'match' | 'overtime' | 'lake' | 'neon';

const FILES: Record<Track, string> = {
  menu: 'menu.m4a', match: 'match.m4a', overtime: 'overtime.m4a',
  lake: 'lake.m4a', // lac gelé : piano et grelots (Emma_MA, CC0)
  neon: 'neon.m4a', // arène néon : électro (Bogart VGM, CC-BY 4.0)
};
/** Volume propre à chaque morceau, pour qu'ils sonnent à peu près aussi fort. */
const LEVEL: Record<Track, number> = { menu: 0.55, match: 0.5, overtime: 0.55, lake: 0.5, neon: 0.45 };

export class MusicPlayer {
  private buffers = new Map<Track, Promise<AudioBuffer | null>>();
  private current: { track: Track; src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private wanted: Track | null = null;
  private duckGain: GainNode;
  private duckTimer = 0;
  private baseUrl: string;

  constructor(private audio: AudioManager, baseUrl = `${import.meta.env.BASE_URL ?? '/'}music/`) {
    this.baseUrl = baseUrl;
    this.duckGain = audio.ctx.createGain();
    this.duckGain.connect(audio.bus('music'));
    // Le son est bloqué tant que le joueur n'a rien touché : on lance dès qu'il est débloqué.
    audio.ctx.addEventListener('statechange', () => {
      if (audio.ctx.state === 'running' && this.wanted && !this.current) void this.play(this.wanted);
    });
  }

  private load(track: Track): Promise<AudioBuffer | null> {
    let p = this.buffers.get(track);
    if (!p) {
      p = fetch(this.baseUrl + FILES[track])
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          return r.arrayBuffer();
        })
        .then((b) => this.audio.ctx.decodeAudioData(b))
        .catch((e) => {
          console.warn(`[musique] impossible de charger ${FILES[track]}`, e);
          return null;
        });
      this.buffers.set(track, p);
    }
    return p;
  }

  /** Précharge tous les morceaux (après le premier clic, pour ne pas ralentir le démarrage). */
  preload() {
    (Object.keys(FILES) as Track[]).forEach((t) => void this.load(t));
  }

  /** Passe à un morceau avec un fondu enchaîné (ne fait rien s'il joue déjà). */
  async play(track: Track, fade = 1.2) {
    this.wanted = track;
    if (this.current?.track === track) return;
    if (this.audio.ctx.state !== 'running') return; // relancé au déblocage
    const buf = await this.load(track);
    if (!buf || this.wanted !== track || this.current?.track === track) return;
    const ctx = this.audio.ctx;
    const t = ctx.currentTime;
    this.fadeOutCurrent(fade);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(LEVEL[track], t + fade);
    src.connect(gain).connect(this.duckGain);
    src.start();
    this.current = { track, src, gain };
  }

  stop(fade = 1.5) {
    this.wanted = null;
    this.fadeOutCurrent(fade);
  }

  private fadeOutCurrent(fade: number) {
    const cur = this.current;
    if (!cur) return;
    this.current = null;
    const t = this.audio.ctx.currentTime;
    cur.gain.gain.cancelScheduledValues(t);
    cur.gain.gain.setValueAtTime(cur.gain.gain.value, t);
    cur.gain.gain.linearRampToValueAtTime(0, t + fade);
    cur.src.stop(t + fade + 0.05);
  }

  /** Baisse la musique (0..1) pendant `seconds` secondes, ou jusqu'à unduck() si seconds = 0. */
  duck(level: number, seconds = 0) {
    const t = this.audio.ctx.currentTime;
    this.duckGain.gain.cancelScheduledValues(t);
    this.duckGain.gain.setTargetAtTime(level, t, 0.15);
    window.clearTimeout(this.duckTimer);
    if (seconds > 0) this.duckTimer = window.setTimeout(() => this.unduck(), seconds * 1000);
  }

  unduck() {
    window.clearTimeout(this.duckTimer);
    const t = this.audio.ctx.currentTime;
    this.duckGain.gain.cancelScheduledValues(t);
    this.duckGain.gain.setTargetAtTime(1, t, 0.5);
  }
}
