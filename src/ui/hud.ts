// HUD du match : tableau de score, chrono, bannières, repères J1/J2 au-dessus des joueurs.

import type { GameContext } from '../core/context';
import { getTeam } from '../core/teams';
import { badgeSvg, css } from './teamStyle';
import { POWERUP_INFO, type PowerupKind } from '../core/powerups';

export const POWERUP_ICON: Record<PowerupKind, string> = { superShot: '🔥', turbo: '⚡', giantGoalie: '🧤', freeze: '❄️' };

const fmt = (s: number) => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

// Mêmes couleurs que les anneaux dessinés au sol par le cœur (cyan J1, orange J2).
const TAG_COLORS = ['#3ff0e0', '#ff9f1c'];

export class Hud {
  readonly el: HTMLElement;
  private scoreEls: HTMLElement[] = [];
  private clockEl!: HTMLElement;
  private clockLabel!: HTMLElement;
  private lastScore: [number, number] = [0, 0];
  private lastClock = '';
  private banner: HTMLElement | null = null;
  private bannerTimer = 0;
  private tags: { el: HTMLElement }[] = [];
  private offFrame: (() => void) | null = null;
  private effectsEls: HTMLElement[] = [];
  private effectsKey = '';

  constructor(private ctx: GameContext) {
    this.el = document.createElement('div');
    this.el.className = 'sr-hud';
  }

  show() {
    const { game } = this.ctx;
    const cfg = game.state.config;
    if (!cfg) return;
    const [l, r] = cfg.teams.map(getTeam);
    const timed = cfg.format.type === 'time';
    this.el.innerHTML = `
      <div class="sr-board">
        <div class="team left" style="--c:${css(l.primary)}">${badgeSvg(l.id, 34)}<span>${l.short}</span></div>
        <div class="score" data-i="0">0</div>
        <div class="clock"><span class="t">${timed ? fmt(game.state.timeRemaining) : '—'}</span><small>${
          timed ? '' : `PREMIER À ${cfg.format.type === 'goals' ? cfg.format.target : ''}`
        }</small></div>
        <div class="score" data-i="1">0</div>
        <div class="team right" style="--c:${css(r.primary)}">${badgeSvg(r.id, 34)}<span>${r.short}</span></div>
      </div>`;
    this.effectsEls = [0, 1].map((i) => {
      const e = document.createElement('div');
      e.className = `sr-effects ${i === 0 ? 'left' : 'right'}`;
      this.el.appendChild(e);
      return e;
    });
    this.effectsKey = '';
    this.scoreEls = [...this.el.querySelectorAll<HTMLElement>('.score')];
    this.clockEl = this.el.querySelector('.clock')!;
    this.clockLabel = this.clockEl.querySelector('small')!;
    this.lastScore = [0, 0];
    this.lastClock = '';

    // Un repère par joueur humain.
    this.tags = [0, 1].map((i) => {
      const el = document.createElement('div');
      el.className = 'sr-tag';
      el.style.setProperty('--c', TAG_COLORS[i]);
      // Sprint et charge du tir sont dessinés au sol par le cœur : ici juste l'étiquette.
      el.innerHTML = `<div class="lbl">J${i + 1}</div>`;
      el.style.display = 'none';
      this.el.appendChild(el);
      return { el };
    });

    this.offFrame?.();
    this.offFrame = game.onFrame((dt) => this.update(dt));
    this.update(0);
  }

  hide() {
    this.offFrame?.();
    this.offFrame = null;
    this.el.innerHTML = '';
    this.banner = null;
  }

  private update(dt: number) {
    const st = this.ctx.game.state;
    if (!st.config) return;

    for (const i of [0, 1] as const) {
      if (st.score[i] !== this.lastScore[i]) {
        const el = this.scoreEls[i];
        el.textContent = String(st.score[i]);
        el.classList.remove('bump');
        void el.offsetWidth; // relance l'animation
        el.classList.add('bump');
      }
    }
    this.lastScore = [st.score[0], st.score[1]];

    if (st.config.format.type === 'time') {
      const label = st.overtime ? 'BUT EN OR' : fmt(st.timeRemaining);
      if (label !== this.lastClock) {
        this.lastClock = label;
        this.clockEl.querySelector('.t')!.textContent = st.overtime ? '∞' : label;
        this.clockLabel.textContent = st.overtime ? 'BUT EN OR' : '';
        this.clockEl.classList.toggle('ot', st.overtime);
        this.clockEl.classList.toggle('hurry', !st.overtime && st.timeRemaining <= 10 && st.phase !== 'ended');
      }
    }

    this.updateEffects();

    // Repères J1 / J2
    for (const h of [0, 1]) {
      const tag = this.tags[h];
      const sk = st.skaters.find((s) => s.human === h);
      if (!sk || st.phase === 'ended') {
        tag.el.style.display = 'none';
        continue;
      }
      const p = this.ctx.game.worldToScreen(sk.x, sk.y, 2.1);
      if (p.visible === false) {
        tag.el.style.display = 'none';
        continue;
      }
      tag.el.style.display = '';
      tag.el.style.left = `${p.x}px`;
      tag.el.style.top = `${p.y}px`;
    }

    if (this.banner && this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.clearBanner();
    }
  }

  /** Bonus actifs : une pastille par effet sous l'équipe qui en profite, avec une barre de temps. */
  private updateEffects() {
    const st = this.ctx.game.state;
    const effects = st.effects ?? [];
    const key = effects.map((e) => `${e.kind}:${e.team}:${e.playerId}`).join('|');
    if (key !== this.effectsKey) {
      this.effectsKey = key;
      for (const side of [0, 1] as const) {
        this.effectsEls[side].innerHTML = effects
          .filter((e) => e.team === side)
          .map((e) => {
            const info = POWERUP_INFO[e.kind];
            const sk = e.playerId !== null ? st.skaters.find((s) => s.id === e.playerId) : null;
            const who = sk && sk.human >= 0 ? ` · J${sk.human + 1}` : '';
            return `<div class="chip" data-k="${e.kind}:${e.playerId}" style="--c:${css(info.color)}">
              <span class="ic">${POWERUP_ICON[e.kind]}</span><span>${info.name}${who}</span><i class="t"><b></b></i></div>`;
          })
          .join('');
      }
    }
    for (const e of effects) {
      const el = this.effectsEls[e.team]?.querySelector<HTMLElement>(`[data-k="${e.kind}:${e.playerId}"] .t b`);
      if (el) el.style.width = `${Math.max(0, Math.min(1, e.remaining / POWERUP_INFO[e.kind].duration)) * 100}%`;
    }
  }

  /** Petite annonce sous le tableau de score (bonus ramassé, etc.). */
  toast(icon: string, text: string, color: string) {
    const t = document.createElement('div');
    t.className = 'sr-toast';
    t.style.setProperty('--c', color);
    t.innerHTML = `<span class="ic">${icon}</span>${text}`;
    this.el.appendChild(t);
    window.setTimeout(() => t.classList.add('out'), 1900);
    window.setTimeout(() => t.remove(), 2300);
  }

  /** Grosse bannière au centre de l'écran. */
  showBanner(big: string, small = '', opts: { color?: string; goal?: boolean; duration?: number } = {}) {
    this.clearBanner(true);
    const b = document.createElement('div');
    b.className = 'sr-banner';
    if (opts.color) b.style.setProperty('--c', opts.color);
    b.innerHTML = `<div class="big${opts.goal ? ' goal' : ''}">${big}</div>${small ? `<div class="small">${small}</div>` : ''}`;
    this.el.appendChild(b);
    this.banner = b;
    // Le chrono du jeu peut être en ralenti : on compte en temps réel via setTimeout.
    this.bannerTimer = 0;
    const dur = (opts.duration ?? 1.6) * 1000;
    window.setTimeout(() => {
      if (this.banner === b) this.clearBanner();
    }, dur);
  }

  clearBanner(instant = false) {
    const b = this.banner;
    if (!b) return;
    this.banner = null;
    if (instant) b.remove();
    else {
      b.classList.add('out');
      window.setTimeout(() => b.remove(), 300);
    }
  }

  flash(color: string) {
    const f = document.createElement('div');
    f.className = 'sr-flash';
    f.style.setProperty('--c', color);
    this.el.prepend(f);
    window.setTimeout(() => f.remove(), 950);
  }
}
