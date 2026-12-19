// Écrans de menu : titre, mode, équipes, arène, options, pause, fin de match.

import type { GameContext } from '../core/context';
import type { GameMode, MatchConfig, MatchResult } from '../core/types';
import { TEAMS, getTeam } from '../core/teams';
import { ARENAS, getArena, type ArenaId } from '../core/arenas';
import { ARENA_LOOK, arenaPreviewSvg } from './arenaPreview';
import {
  ACTIONS, ACTION_LABELS, PAD_ACTIONS, PAD_RESERVED, getBindings, getPadBindings, keyLabel, padButtonLabel,
  resetBindings, resetPadBindings, setBinding, setPadBinding, type PadAction,
} from '../input/bindings';
import { getAudio } from '../audio';
import { MenuNav, type NavEl } from './nav';
import { GOAL_CHOICES, MINUTE_CHOICES, buildMatchConfig, settings } from './settings';
import { badgeSvg, css, jerseySvg, teamStyle } from './teamStyle';

const h = (html: string): HTMLElement => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
};

const MODE_INFO: Record<GameMode, { name: string; icon: string; desc: string; who: string }> = {
  solo: { name: 'Solo', icon: '🏒', desc: 'Toi contre l’équipe de l’ordinateur.', who: '1 joueur' },
  versus: { name: 'Versus', icon: '⚔️', desc: 'Deux joueurs, chacun son équipe. Que le meilleur gagne !', who: '2 joueurs' },
  coop: { name: 'Coop', icon: '🤝', desc: 'Deux joueurs dans la même équipe contre l’ordinateur.', who: '2 joueurs' },
};

const DIFF_LABEL = { easy: 'Facile', normal: 'Normal', hard: 'Difficile' } as const;
const DIFFS = ['easy', 'normal', 'hard'] as const;

type Back = (() => void) | null;

export class Screens {
  readonly layer: HTMLElement;
  private nav: MenuNav;
  private current: HTMLElement | null = null;
  private mode: GameMode = 'solo';
  private teams: [string, string];
  private lastConfig: MatchConfig | null = null;
  /** Écran à rouvrir en quittant les options. */
  private optionsReturn: () => void = () => this.title();

  constructor(private ctx: GameContext) {
    this.layer = document.createElement('div');
    this.layer.className = 'sr-layer';
    const audio = getAudio();
    this.nav = new MenuNav({ onMove: () => audio.play('uiMove'), onSelect: () => audio.play('uiSelect') });
    this.teams = [...settings.get().lastTeams] as [string, string];
    if (this.teams[0] === this.teams[1]) this.teams[1] = TEAMS.find((t) => t.id !== this.teams[0])!.id;
  }

  // ---------- outils ----------

  private show(el: HTMLElement, back: Back, initial?: HTMLElement | null) {
    const old = this.current;
    if (old) {
      old.classList.add('sr-leaving');
      window.setTimeout(() => old.remove(), 180);
    }
    this.layer.appendChild(el);
    this.current = el;
    const wrappedBack = back
      ? () => {
          getAudio().play('uiBack');
          back();
        }
      : null;
    this.nav.attach(el, wrappedBack, initial);
    el.querySelectorAll<HTMLElement>('[data-back]').forEach((b) => b.addEventListener('click', () => wrappedBack?.()));
  }

  hide() {
    const old = this.current;
    this.current = null;
    this.nav.detach();
    if (old) {
      old.classList.add('sr-leaving');
      window.setTimeout(() => old.remove(), 180);
    }
  }

  get visible() {
    return this.current !== null;
  }

  private on(el: HTMLElement, sel: string, fn: () => void) {
    el.querySelector<HTMLElement>(sel)?.addEventListener('click', fn);
  }

  /** Sélecteur « ◀ valeur ▶ » utilisable au clavier, à la manette et à la souris. */
  private stepper<T>(label: string, values: readonly T[], get: () => T, set: (v: T) => void, fmt: (v: T) => string) {
    const row = h(`<div class="sr-field" data-nav tabindex="-1"><label>${label}</label>
      <div class="sr-stepper"><button class="sr-arrow" tabindex="-1">◀</button><span class="val"></span>
      <button class="sr-arrow" tabindex="-1">▶</button></div></div>`) as NavEl;
    const val = row.querySelector<HTMLElement>('.val')!;
    const render = () => (val.textContent = fmt(get()));
    const step = (d: number) => {
      const i = values.indexOf(get());
      set(values[(i + d + values.length) % values.length]);
      render();
    };
    const [prev, next] = row.querySelectorAll('button');
    prev.addEventListener('click', () => {
      step(-1);
      getAudio().play('uiMove');
    });
    next.addEventListener('click', () => {
      step(1);
      getAudio().play('uiMove');
    });
    row.navLeft = () => step(-1);
    row.navRight = () => step(1);
    row.navActivate = () => step(1);
    render();
    return row;
  }

  private slider(label: string, get: () => number, set: (v: number) => void, preview?: () => void) {
    const row = h(`<div class="sr-field" data-nav tabindex="-1"><label>${label}</label>
      <input class="sr-slider" type="range" min="0" max="100" step="5" tabindex="-1"></div>`) as NavEl;
    const input = row.querySelector<HTMLInputElement>('input')!;
    const render = () => {
      input.value = String(Math.round(get() * 100));
      input.style.setProperty('--pct', `${input.value}%`);
    };
    const apply = (v: number) => {
      set(Math.max(0, Math.min(1, v)));
      render();
    };
    input.addEventListener('input', () => apply(Number(input.value) / 100));
    input.addEventListener('change', () => preview?.());
    row.navLeft = () => {
      apply(get() - 0.1);
      preview?.();
    };
    row.navRight = () => {
      apply(get() + 0.1);
      preview?.();
    };
    row.navActivate = () => {};
    render();
    return row;
  }

  // ---------- écran titre ----------

  title() {
    const el = h(`<div class="sr-screen">
      <div class="sr-logo"><div class="l1">SLAPSHOT</div><div class="l2">RUSH!</div><div class="puck"></div></div>
      <div class="sr-menu">
        <button class="sr-btn primary" data-nav data-act="play">Jouer</button>
        <button class="sr-btn" data-nav data-act="options">Options</button>
      </div>
      <div class="sr-hint"><kbd>↑</kbd> <kbd>↓</kbd> pour choisir · <kbd>Entrée</kbd> pour valider · manette : <kbd>A</kbd> / <kbd>B</kbd></div>
      <div class="sr-credits">Sons de foule : « Free Crowd Cheering Sounds » par
        <a href="https://opengameart.org/content/free-crowd-cheering-sounds" target="_blank" rel="noopener">Gregor Quendel</a>
        · Musique de l’arène néon : « Neon Action » par
        <a href="https://opengameart.org/content/neon-action" target="_blank" rel="noopener">Bogart VGM</a>
        · licence <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC-BY 4.0</a>, modifiés.
        Autres sons et musiques : CC0 (OpenGameArt).</div>
    </div>`);
    this.on(el, '[data-act=play]', () => this.modeSelect());
    this.on(el, '[data-act=options]', () => {
      this.optionsReturn = () => this.title();
      this.options();
    });
    this.show(el, null);
  }

  // ---------- choix du mode ----------

  modeSelect() {
    const el = h(`<div class="sr-screen">
      <button class="sr-btn small sr-back" data-nav data-back>◀ Retour</button>
      <h2 class="sr-title">Choisis ton mode</h2>
      <div class="sr-modes"></div>
      <div class="sr-hint">Chaque équipe a 3 joueurs et un gardien. L’ordinateur joue les places libres.</div>
    </div>`);
    const wrap = el.querySelector('.sr-modes')!;
    let initial: HTMLElement | null = null;
    for (const m of ['solo', 'versus', 'coop'] as GameMode[]) {
      const info = MODE_INFO[m];
      const card = h(`<button class="sr-mode ${m}" data-nav><div class="icon">${info.icon}</div><h3>${info.name}</h3>
        <p>${info.desc}</p><div class="who">${info.who}</div></button>`);
      card.addEventListener('click', () => {
        this.mode = m;
        this.teamSelect();
      });
      if (m === this.mode) initial = card;
      wrap.appendChild(card);
    }
    this.show(el, () => this.title(), initial);
  }

  // ---------- choix des équipes ----------

  teamSelect() {
    const ctrl: [string, string] =
      this.mode === 'solo' ? ['J1', 'IA'] : this.mode === 'versus' ? ['J1', 'J2'] : ['J1 + J2', 'IA'];
    const el = h(`<div class="sr-screen">
      <button class="sr-btn small sr-back" data-nav data-back>◀ Retour</button>
      <h2 class="sr-title">Choisis les équipes</h2>
      <div class="sr-teams"></div>
      <div class="sr-summary"></div>
      <button class="sr-btn primary" data-nav data-act="go">Choisir l’arène ▶</button>
    </div>`);
    const wrap = el.querySelector('.sr-teams')!;
    const panels: HTMLElement[] = [];

    const renderPanel = (side: 0 | 1) => {
      const p = panels[side];
      const t = getTeam(this.teams[side]);
      const st = teamStyle(t.id);
      p.style.setProperty('--team-color', css(t.primary));
      p.querySelector('.jersey-wrap')!.outerHTML = `<div class="jersey-wrap">${jerseySvg(t.id, side === 0 ? 9 : 17, 150)}</div>`;
      p.querySelector('.name')!.innerHTML = `${badgeSvg(t.id, 40)}${t.name}`;
      p.querySelector('.city')!.textContent = st.city;
      p.querySelector('.motto')!.textContent = st.motto;
      p.querySelector('.dots')!.innerHTML = TEAMS.map((x) => `<i class="${x.id === t.id ? 'on' : ''}"></i>`).join('');
    };

    const cycle = (side: 0 | 1, d: number) => {
      const other = this.teams[1 - side];
      let i = TEAMS.findIndex((t) => t.id === this.teams[side]);
      do i = (i + d + TEAMS.length) % TEAMS.length;
      while (TEAMS[i].id === other);
      this.teams[side] = TEAMS[i].id;
      renderPanel(side);
    };

    for (const side of [0, 1] as const) {
      if (side === 1) wrap.appendChild(h(`<div class="sr-vs">VS</div>`));
      const p = h(`<div class="sr-team" data-nav tabindex="-1">
        <div class="side">${side === 0 ? 'ÉQUIPE DE GAUCHE' : 'ÉQUIPE DE DROITE'}</div>
        <div class="ctrl ${ctrl[side] === 'IA' ? 'cpu' : ''}">${ctrl[side] === 'IA' ? '🤖 Ordinateur' : '🎮 ' + ctrl[side]}</div>
        <div class="pick"><button class="sr-arrow" tabindex="-1">◀</button><div class="jersey-wrap"></div>
        <button class="sr-arrow" tabindex="-1">▶</button></div>
        <div class="name"></div><div class="city"></div><div class="motto"></div><div class="dots"></div>
      </div>`) as NavEl;
      const [prev, next] = p.querySelectorAll('.sr-arrow');
      prev.addEventListener('click', () => {
        cycle(side, -1);
        getAudio().play('uiMove');
      });
      next.addEventListener('click', () => {
        cycle(side, 1);
        getAudio().play('uiMove');
      });
      p.navLeft = () => cycle(side, -1);
      p.navRight = () => cycle(side, 1);
      p.navActivate = () => (el.querySelector('[data-act=go]') as HTMLElement).click();
      panels[side] = p;
      wrap.appendChild(p);
      renderPanel(side);
    }

    // Réglages rapides du match
    const summary = el.querySelector('.sr-summary')!;
    summary.appendChild(this.formatStepper());
    summary.appendChild(
      this.stepper(
        'Ordinateur',
        DIFFS,
        () => settings.get().difficulty,
        (v) => settings.update((s) => (s.difficulty = v)),
        (v) => DIFF_LABEL[v],
      ),
    );

    this.on(el, '[data-act=go]', () => {
      settings.update((s) => (s.lastTeams = [...this.teams] as [string, string]));
      this.arenaSelect();
    });
    this.show(el, () => this.modeSelect(), el.querySelector<HTMLElement>('[data-act=go]'));
  }

  // ---------- choix de l'arène ----------

  arenaSelect() {
    const el = h(`<div class="sr-screen">
      <button class="sr-btn small sr-back" data-nav data-back>◀ Retour</button>
      <h2 class="sr-title">Choisis l’arène</h2>
      <div class="sr-arenas"></div>
      <div class="sr-hint">Chaque arène change un peu la glace. Valide pour lancer le match.</div>
    </div>`);
    const wrap = el.querySelector('.sr-arenas')!;
    let initial: HTMLElement | null = null;
    let previewTimer = 0;
    // Aperçu derrière le menu : on charge l'arène survolée (avec un petit délai pour ne pas tout charger en passant).
    const preview = (id: ArenaId) => {
      window.clearTimeout(previewTimer);
      previewTimer = window.setTimeout(() => {
        if (this.current === el) this.ctx.game.setArena(id);
      }, 250);
    };
    for (const a of ARENAS) {
      const look = ARENA_LOOK[a.id];
      const card = h(`<button class="sr-arena ${a.id}" data-nav style="--ac:${look.accent}">
        <div class="pic">${arenaPreviewSvg(a.id)}</div>
        <h3>${a.name}</h3>
        <p>${a.description}</p>
        <div class="fx">${look.effect}</div>
      </button>`);
      card.addEventListener('click', () => {
        window.clearTimeout(previewTimer);
        settings.update((s) => (s.lastArena = a.id));
        this.start(buildMatchConfig(this.mode, [...this.teams] as [string, string], a.id));
      });
      card.addEventListener('focus', () => preview(a.id));
      card.addEventListener('mouseenter', () => preview(a.id));
      if (a.id === getArena(settings.get().lastArena).id) initial = card;
      wrap.appendChild(card);
    }
    this.show(el, () => this.teamSelect(), initial);
  }

  /** Format + durée en un seul sélecteur : 2, 3, 5, 7 minutes ou 3, 5, 7, 10 buts. */
  private formatStepper() {
    type F = { type: 'time' | 'goals'; n: number };
    const values: F[] = [
      ...MINUTE_CHOICES.map((n) => ({ type: 'time' as const, n })),
      ...GOAL_CHOICES.map((n) => ({ type: 'goals' as const, n })),
    ];
    const get = () => {
      const m = settings.get().match;
      return values.find((v) => v.type === m.format && v.n === (m.format === 'time' ? m.minutes : m.goals)) ?? values[1];
    };
    return this.stepper<F>(
      'Match',
      values,
      get,
      (v) =>
        settings.update((s) => {
          s.match.format = v.type;
          if (v.type === 'time') s.match.minutes = v.n;
          else s.match.goals = v.n;
        }),
      (v) => (v.type === 'time' ? `${v.n} minutes` : `${v.n} buts`),
    );
  }

  /** Hook appelé quand on quitte un match vers les menus (cache le HUD, coupe la foule). */
  onQuit: () => void = () => {};

  private quit() {
    this.onQuit();
    getAudio().stopCrowd();
    this.ctx.game.quitToMenu();
  }

  private start(config: MatchConfig) {
    this.lastConfig = config;
    this.hide();
    this.ctx.game.startMatch(config);
  }

  // ---------- options ----------

  options(tab: 'game' | 'sound' | 'keys' | 'pad' = 'game') {
    const el = h(`<div class="sr-screen">
      <button class="sr-btn small sr-back" data-nav data-back>◀ Retour</button>
      <h2 class="sr-title">Options</h2>
      <div>
        <div class="sr-tabs">
          <button class="sr-tab" data-nav data-tab="game">Match</button>
          <button class="sr-tab" data-nav data-tab="sound">Son</button>
          <button class="sr-tab" data-nav data-tab="keys">Clavier</button>
          <button class="sr-tab" data-nav data-tab="pad">Manette</button>
        </div>
        <div class="sr-panel"></div>
      </div>
    </div>`);
    const panel = el.querySelector<HTMLElement>('.sr-panel')!;
    el.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => {
      b.classList.toggle('on', b.dataset.tab === tab);
      b.addEventListener('click', () => this.options(b.dataset.tab as typeof tab));
    });

    if (tab === 'game') {
      panel.append(
        this.formatStepper(),
        this.stepper('Difficulté de l’ordinateur', DIFFS, () => settings.get().difficulty, (v) => settings.update((s) => (s.difficulty = v)), (v) => DIFF_LABEL[v]),
        this.stepper('Bonus sur la glace', [true, false], () => settings.get().powerups, (v) => settings.update((s) => (s.powerups = v)), (v) => (v ? 'Activés' : 'Désactivés')),
        this.stepper('Effets visuels', [true, false], () => settings.get().effects, (v) => settings.update((s) => (s.effects = v)), (v) => (v ? 'Activés' : 'Désactivés')),
        h(`<p class="sr-sub" style="margin-top:1.5vh">À égalité à la fin du temps : prolongation, le premier but gagne (but en or).</p>`),
      );
    } else if (tab === 'sound') {
      const audio = getAudio();
      const vol = (k: 'master' | 'sfx' | 'crowd' | 'ui' | 'music', label: string, preview: () => void) =>
        this.slider(label, () => settings.get().volume[k], (v) => settings.update((s) => (s.volume[k] = v)), preview);
      panel.append(
        vol('master', 'Volume général', () => audio.play('shot')),
        vol('sfx', 'Bruitages', () => audio.play('post')),
        vol('crowd', 'Foule', () => audio.play('crowdOoh')),
        vol('music', 'Musique', () => {}),
        vol('ui', 'Menus', () => audio.play('uiSelect')),
      );
    } else if (tab === 'keys') {
      this.keysPanel(panel);
    } else {
      this.padPanel(panel);
    }

    const initial = el.querySelector<HTMLElement>(`[data-tab=${tab}]`);
    this.show(el, () => this.optionsReturn(), initial);
  }

  private keysPanel(panel: HTMLElement) {
    const table = h(`<table class="sr-keys"><thead><tr><th>Action</th><th>Joueur 1</th><th>Joueur 2</th></tr></thead><tbody></tbody></table>`);
    const body = table.querySelector('tbody')!;
    const buttons: { btn: HTMLElement; p: 0 | 1; a: (typeof ACTIONS)[number] }[] = [];
    const render = () => {
      const b = getBindings();
      for (const x of buttons) x.btn.textContent = keyLabel(b[x.p][x.a]);
    };
    for (const a of ACTIONS) {
      const tr = h(`<table><tr><td>${ACTION_LABELS[a]}</td><td></td><td></td></tr></table>`).querySelector('tr')!;
      for (const p of [0, 1] as const) {
        const btn = h(`<button class="sr-keybtn" data-nav></button>`) as NavEl;
        btn.addEventListener('click', () => this.captureKey(btn, p, a, render));
        tr.children[p + 1].appendChild(btn);
        buttons.push({ btn, p, a });
      }
      body.appendChild(tr);
    }
    const reset = h(`<div class="sr-row" style="margin-top:1.5vh"><button class="sr-btn small" data-nav>Touches par défaut</button></div>`);
    reset.querySelector('button')!.addEventListener('click', () => {
      resetBindings();
      render();
    });
    panel.append(
      table,
      h(`<p class="sr-sub">Clique sur une touche puis appuie sur la nouvelle. <kbd class="sr-key">Échap</kbd> pour annuler.
        Les manettes sont reconnues automatiquement.</p>`),
      reset,
    );
    render();
  }

  private padPanel(panel: HTMLElement) {
    const table = h(`<table class="sr-keys"><thead><tr><th>Action</th><th>Manette 1</th><th>Manette 2</th></tr></thead><tbody></tbody></table>`);
    const body = table.querySelector('tbody')!;
    const buttons: { btn: HTMLElement; p: 0 | 1; a: PadAction }[] = [];
    const render = () => {
      const b = getPadBindings();
      for (const x of buttons) x.btn.textContent = padButtonLabel(b[x.p][x.a]);
    };
    const fixed = (label: string, value: string) =>
      body.appendChild(h(`<table><tr><td>${label}</td><td><span class="sr-key">${value}</span></td><td><span class="sr-key">${value}</span></td></tr></table>`).querySelector('tr')!);
    fixed('Déplacement', 'Stick gauche / croix');
    for (const a of PAD_ACTIONS) {
      const tr = h(`<table><tr><td>${ACTION_LABELS[a]}</td><td></td><td></td></tr></table>`).querySelector('tr')!;
      for (const p of [0, 1] as const) {
        const btn = h(`<button class="sr-keybtn" data-nav></button>`) as NavEl;
        btn.addEventListener('click', () => this.capturePad(btn, p, a, render));
        tr.children[p + 1].appendChild(btn);
        buttons.push({ btn, p, a });
      }
      body.appendChild(tr);
    }
    fixed('Pause', 'Menu (Start)');
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean).length : 0;
    const reset = h(`<div class="sr-row" style="margin-top:1.5vh"><button class="sr-btn small" data-nav>Boutons par défaut</button></div>`);
    reset.querySelector('button')!.addEventListener('click', () => {
      resetPadBindings();
      render();
    });
    panel.append(
      table,
      h(`<p class="sr-sub">${pads ? `🎮 ${pads} manette${pads > 1 ? 's' : ''} détectée${pads > 1 ? 's' : ''}.` : '🎮 Aucune manette détectée : appuie sur un bouton de ta manette.'}
        Choisis une case, puis appuie sur le nouveau bouton <b>de cette manette</b>. <kbd class="sr-key">Échap</kbd> pour annuler.</p>`),
      reset,
    );
    render();
  }

  /** Attend qu'un bouton soit relâché puis qu'un nouveau soit pressé sur la manette du joueur. */
  private capturePad(btn: HTMLElement, p: 0 | 1, a: PadAction, render: () => void) {
    btn.classList.add('listening');
    btn.textContent = 'Appuie…';
    this.nav.suspended = true;
    let released = false;
    let raf = 0;
    const started = performance.now();
    const finish = (button: number | null) => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey, true);
      btn.classList.remove('listening');
      if (button !== null) {
        setPadBinding(p, a, button);
        getAudio().play('uiSelect');
      } else getAudio().play('uiBack');
      render();
      // Laisse le temps de relâcher le bouton avant de rendre la main au menu.
      window.setTimeout(() => (this.nav.suspended = false), 150);
    };
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') finish(null);
    };
    window.addEventListener('keydown', onKey, true);
    const poll = () => {
      const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter((x): x is Gamepad => !!x && x.connected) : [];
      const pad = pads[p];
      if (performance.now() - started > 8000) return finish(null);
      if (pad) {
        const pressed = pad.buttons.map((x) => x.pressed || x.value > 0.5);
        if (!released) released = !pressed.some(Boolean);
        else {
          const n = pressed.findIndex((v, i) => v && !PAD_RESERVED.has(i));
          if (n >= 0) return finish(n);
        }
      }
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
  }

  private captureKey(btn: HTMLElement, p: 0 | 1, a: (typeof ACTIONS)[number], render: () => void) {
    btn.classList.add('listening');
    btn.textContent = '…';
    this.nav.suspended = true;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      window.removeEventListener('keydown', onKey, true);
      btn.classList.remove('listening');
      // On relâche la navigation juste après, pour que Entrée ne relance pas la capture.
      window.setTimeout(() => (this.nav.suspended = false), 50);
      if (e.code !== 'Escape') {
        setBinding(p, a, e.code);
        getAudio().play('uiSelect');
      } else getAudio().play('uiBack');
      render();
    };
    window.addEventListener('keydown', onKey, true);
  }

  // ---------- pause ----------

  pause() {
    const el = h(`<div class="sr-screen">
      <h2 class="sr-title">Pause</h2>
      <div class="sr-menu">
        <button class="sr-btn primary" data-nav data-act="resume">Reprendre</button>
        <button class="sr-btn" data-nav data-act="options">Options</button>
        <button class="sr-btn" data-nav data-act="quit">Abandonner le match</button>
      </div>
    </div>`);
    const resume = () => this.ctx.game.resume();
    this.on(el, '[data-act=resume]', resume);
    this.on(el, '[data-act=options]', () => {
      this.optionsReturn = () => this.pause();
      this.options();
    });
    this.on(el, '[data-act=quit]', () => {
      this.hide();
      this.quit();
      this.title();
    });
    this.show(el, resume);
  }

  // ---------- fin de match ----------

  end(result: MatchResult) {
    const [l, r] = result.config.teams.map(getTeam);
    const w = result.winner;
    const winnerTeam = w === null ? null : w === 0 ? l : r;
    const mode = result.config.mode;
    let headline = 'Match nul !';
    if (winnerTeam) {
      if (mode === 'versus') headline = `Victoire de J${w! + 1} !`;
      else if (mode === 'solo' || mode === 'coop') headline = w === 0 ? 'Victoire !' : 'Défaite…';
    }
    const color = winnerTeam ? css(winnerTeam.primary) : '#ffd23f';
    const el = h(`<div class="sr-screen">
      <div class="sr-trophy">${winnerTeam && !(mode !== 'versus' && w === 1) ? '🏆' : '🥅'}</div>
      <h2 class="sr-winner" style="--c:${color}">${headline}</h2>
      <p class="sr-detail">${winnerTeam ? `Les ${winnerTeam.name} de ${teamStyle(winnerTeam.id).city} gagnent le match.` : 'Personne ne gagne cette fois.'}</p>
      <div class="sr-final">
        <div class="side ${w === 1 ? 'loser' : ''}">${badgeSvg(l.id, 90)}<span>${l.name}</span></div>
        <div class="num">${result.score[0]}</div><div class="dash">–</div><div class="num">${result.score[1]}</div>
        <div class="side ${w === 0 ? 'loser' : ''}">${badgeSvg(r.id, 90)}<span>${r.name}</span></div>
      </div>
      <div class="sr-row">
        <button class="sr-btn primary" data-nav data-act="again">Rejouer</button>
        <button class="sr-btn" data-nav data-act="teams">Changer d’équipes</button>
        <button class="sr-btn" data-nav data-act="arena">Changer d’arène</button>
        <button class="sr-btn" data-nav data-act="menu">Menu principal</button>
      </div>
    </div>`);
    this.mode = mode;
    this.teams = [...result.config.teams] as [string, string];
    this.on(el, '[data-act=again]', () => this.start(this.lastConfig ?? result.config));
    this.on(el, '[data-act=teams]', () => {
      this.quit();
      this.teamSelect();
    });
    this.on(el, '[data-act=arena]', () => {
      this.quit();
      this.arenaSelect();
    });
    this.on(el, '[data-act=menu]', () => {
      this.quit();
      this.title();
    });
    this.show(el, null, el.querySelector<HTMLElement>('[data-act=again]'));
  }
}
