import { SOUNDS, type SoundBus, type SoundDef, type SoundId } from './sounds';

export interface PlayOptions {
  /** Multiplie le volume de base (0..n). */
  volume?: number;
  /** Panoramique stéréo, -1 (gauche) à 1 (droite). */
  pan?: number;
  /** Multiplie la vitesse de lecture (et donc la hauteur). */
  rate?: number;
}

export interface Volumes {
  master: number;
  sfx: number;
  crowd: number;
  ui: number;
  music: number;
}

interface Voice {
  src: AudioBufferSourceNode;
  started: number;
}

/**
 * Gestion du son avec la Web Audio API.
 * - charge les fichiers de public/sounds au démarrage (preload)
 * - se débloque tout seul au premier clic ou à la première touche
 * - 3 bus (bruitages, foule, interface) sous un volume général
 * - la foule tourne en boucle et monte avec l'excitation du match
 */
export class AudioManager {
  readonly ctx: AudioContext;
  private master: GainNode;
  private buses: Record<SoundBus, GainNode>;
  private buffers = new Map<string, AudioBuffer>();
  private voices = new Map<SoundId, Voice[]>();
  private lastPlayed = new Map<SoundId, number>();
  private crowdSrc: AudioBufferSourceNode | null = null;
  private crowdGain: GainNode;
  private crowdExcitement = 0;
  /** Ambiance de l'arène : taille de la foule (1 = stade plein) et vent (lac). */
  private ambience = { crowd: 1, wind: 0 };
  private windSrc: AudioBufferSourceNode | null = null;
  private windGain: GainNode;
  private timeScale = 1;
  private baseUrl: string;
  private loading: Promise<void> | null = null;
  private muted = false;
  /** Vrai pendant un match (entre startCrowd et stopCrowd). Les sons de jeu sont coupés sinon (démo des menus). */
  matchActive = false;
  private volumes: Volumes = { master: 0.8, sfx: 1, crowd: 0.7, ui: 0.8, music: 0.6 };

  constructor(baseUrl = `${import.meta.env.BASE_URL ?? '/'}sounds/`) {
    this.baseUrl = baseUrl;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    // Petit compresseur pour que les gros impacts ne saturent pas.
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 8;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.15;
    this.master.connect(comp).connect(this.ctx.destination);

    this.buses = {
      sfx: this.ctx.createGain(),
      crowd: this.ctx.createGain(),
      ui: this.ctx.createGain(),
      music: this.ctx.createGain(),
    };
    for (const b of Object.values(this.buses)) b.connect(this.master);
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0;
    this.crowdGain.connect(this.buses.crowd);
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    this.windGain.connect(this.buses.crowd);

    this.applyVolumes();
    this.installUnlock();
  }

  /** Nœud de sortie d'un bus (utilisé par le lecteur de musique). */
  bus(name: SoundBus): GainNode {
    return this.buses[name];
  }

  /** Charge tous les sons. Peut être appelé plusieurs fois sans risque. */
  preload(): Promise<void> {
    if (this.loading) return this.loading;
    const files = new Set<string>();
    for (const def of Object.values(SOUNDS) as SoundDef[]) def.files.forEach((f) => files.add(f));
    this.loading = Promise.all(
      [...files].map(async (f) => {
        try {
          const res = await fetch(this.baseUrl + f);
          if (!res.ok) throw new Error(`${res.status}`);
          const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
          this.buffers.set(f, buf);
        } catch (e) {
          console.warn(`[audio] son introuvable : ${f}`, e);
        }
      }),
    ).then(() => undefined);
    return this.loading;
  }

  setVolumes(v: Partial<Volumes>) {
    this.volumes = { ...this.volumes, ...v };
    this.applyVolumes();
  }

  getVolumes(): Volumes {
    return { ...this.volumes };
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.applyVolumes();
  }

  /**
   * Ralenti : les sons joués ensuite sont plus graves et plus lents.
   * Appelé par les effets (ralenti de but, micro-pause).
   */
  setTimeScale(s: number) {
    this.timeScale = Math.max(0.25, Math.min(1, s));
  }

  play(id: SoundId, opts: PlayOptions = {}): AudioBufferSourceNode | null {
    if (this.ctx.state !== 'running') return null;
    const def: SoundDef = SOUNDS[id];
    const now = this.ctx.currentTime;

    if (def.cooldown) {
      const last = this.lastPlayed.get(id) ?? -Infinity;
      if (now - last < def.cooldown) return null;
    }
    const file = def.files[Math.floor(Math.random() * def.files.length)];
    const buffer = this.buffers.get(file);
    if (!buffer) return null;

    // Limite de voix : on coupe la plus ancienne.
    const list = (this.voices.get(id) ?? []).filter((vc) => now - vc.started < vc.src.buffer!.duration + 0.05);
    if (def.maxVoices && list.length >= def.maxVoices) {
      const oldest = list.shift();
      try {
        oldest?.src.stop();
      } catch {
        /* déjà arrêtée */
      }
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = !!def.loop;
    const jitter = def.pitchJitter ? 1 + (Math.random() * 2 - 1) * def.pitchJitter : 1;
    src.playbackRate.value = jitter * (opts.rate ?? 1) * (0.5 + 0.5 * this.timeScale);

    const gain = this.ctx.createGain();
    const scale = def.bus === 'crowd' ? this.ambience.crowd : 1; // petite foule au lac
    gain.gain.value = (def.volume ?? 1) * (opts.volume ?? 1) * scale;
    let node: AudioNode = src.connect(gain);
    if (opts.pan !== undefined && opts.pan !== 0) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, opts.pan));
      node = node.connect(panner);
    }
    node.connect(this.buses[def.bus]);
    src.start();

    list.push({ src, started: now });
    this.voices.set(id, list);
    this.lastPlayed.set(id, now);
    return src;
  }

  /**
   * Ambiance propre à l'arène, à appeler avant startCrowd.
   * crowd : 1 = stade plein, 0.3 = quelques spectateurs. wind : volume du vent (0 = aucun).
   */
  setAmbience(a: { crowd: number; wind: number }) {
    this.ambience = { ...a };
    if (this.crowdSrc) this.setCrowdExcitement(this.crowdExcitement);
    if (this.windSrc) this.windGain.gain.setTargetAtTime((SOUNDS.windLoop.volume ?? 0.5) * a.wind, this.ctx.currentTime, 0.8);
    else if (this.matchActive) this.startWind();
  }

  private startWind() {
    if (this.windSrc || this.ambience.wind <= 0 || this.ctx.state !== 'running') return;
    const buf = this.buffers.get(SOUNDS.windLoop.files[0]);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.windGain);
    src.start();
    this.windSrc = src;
    const t = this.ctx.currentTime;
    this.windGain.gain.cancelScheduledValues(t);
    this.windGain.gain.setTargetAtTime((SOUNDS.windLoop.volume ?? 0.5) * this.ambience.wind, t, 0.8);
  }

  /** Lance l'ambiance de foule (en boucle), et le vent si l'arène en a. */
  startCrowd() {
    this.matchActive = true;
    this.startWind();
    if (this.crowdSrc || this.ctx.state !== 'running') return;
    const buf = this.buffers.get(SOUNDS.crowdLoop.files[0]);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.crowdGain);
    src.start();
    this.crowdSrc = src;
    this.setCrowdExcitement(this.crowdExcitement);
  }

  stopCrowd(fade = 1) {
    this.matchActive = false;
    const t = this.ctx.currentTime;
    if (this.windSrc) {
      const w = this.windSrc;
      this.windSrc = null;
      this.windGain.gain.cancelScheduledValues(t);
      this.windGain.gain.setTargetAtTime(0, t, fade / 3);
      setTimeout(() => {
        try {
          w.stop();
        } catch {
          /* rien */
        }
      }, fade * 1000 + 100);
    }
    if (!this.crowdSrc) return;
    this.crowdGain.gain.cancelScheduledValues(t);
    this.crowdGain.gain.setTargetAtTime(0, t, fade / 3);
    const src = this.crowdSrc;
    this.crowdSrc = null;
    setTimeout(() => {
      try {
        src.stop();
      } catch {
        /* rien */
      }
    }, fade * 1000 + 100);
  }

  /**
   * Excitation de la foule, 0 (calme) à 1 (palet devant le but).
   * Appeler souvent : la transition est lissée.
   */
  setCrowdExcitement(x: number) {
    this.crowdExcitement = Math.max(0, Math.min(1, x));
    if (!this.crowdSrc) return;
    const base = SOUNDS.crowdLoop.volume ?? 0.5;
    const target = base * (0.55 + 0.75 * this.crowdExcitement) * this.ambience.crowd;
    this.crowdGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
    this.crowdSrc.playbackRate.setTargetAtTime(0.97 + 0.08 * this.crowdExcitement, this.ctx.currentTime, 0.6);
  }

  private applyVolumes() {
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volumes.master, t, 0.02);
    this.buses.sfx.gain.setTargetAtTime(this.volumes.sfx, t, 0.02);
    this.buses.crowd.gain.setTargetAtTime(this.volumes.crowd, t, 0.02);
    this.buses.ui.gain.setTargetAtTime(this.volumes.ui, t, 0.02);
    this.buses.music.gain.setTargetAtTime(this.volumes.music, t, 0.02);
  }

  /** Les navigateurs bloquent le son tant que le joueur n'a rien touché. */
  private installUnlock() {
    const unlock = () => {
      if (this.ctx.state !== 'running') void this.ctx.resume();
      void this.preload();
      if (this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('keydown', unlock, true);
        window.removeEventListener('gamepadconnected', unlock, true);
      }
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('gamepadconnected', unlock, true);
  }
}
