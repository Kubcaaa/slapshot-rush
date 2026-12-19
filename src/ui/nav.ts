// Navigation dans les menus au clavier (flèches / ZQSD, Entrée, Échap) et à la manette
// (croix ou stick gauche, A pour valider, B pour revenir). La souris marche aussi.
//
// Un élément navigable porte l'attribut data-nav. Il peut aussi avoir :
//   el.navLeft / el.navRight : fonctions appelées par gauche/droite (sélecteurs, curseurs)
//   el.navActivate          : remplace le clic sur Entrée / A

export interface NavEl extends HTMLElement {
  navLeft?: () => void;
  navRight?: () => void;
  navActivate?: () => void;
}

type Dir = 'up' | 'down' | 'left' | 'right';

export interface NavCallbacks {
  onMove?: () => void;
  onSelect?: () => void;
}

export class MenuNav {
  private root: HTMLElement | null = null;
  private current: NavEl | null = null;
  private onBack: (() => void) | null = null;
  /** Quand vrai, le clavier est laissé à quelqu'un d'autre (ex. capture d'une touche). */
  suspended = false;
  private padPrev = new Map<number, boolean[]>();
  private padRepeat = new Map<string, number>();

  constructor(private cb: NavCallbacks = {}) {
    window.addEventListener('keydown', this.onKey, true);
    const loop = () => {
      this.pollPads();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** Active la navigation sur un écran. */
  attach(root: HTMLElement, onBack: (() => void) | null, initial?: HTMLElement | null) {
    this.root = root;
    this.onBack = onBack;
    this.current = null;
    root.addEventListener('pointerover', (e) => {
      const el = (e.target as HTMLElement).closest<NavEl>('[data-nav]');
      if (el && el !== this.current) this.focus(el, false);
    });
    const first = (initial as NavEl) ?? root.querySelector<NavEl>('[data-nav]');
    if (first) this.focus(first, false);
  }

  detach() {
    this.root = null;
    this.current = null;
    this.onBack = null;
  }

  get active() {
    return this.root !== null;
  }

  focus(el: NavEl, sound = true) {
    if (this.current === el) return;
    this.current?.classList.remove('sr-focus');
    this.current = el;
    el.classList.add('sr-focus');
    el.focus({ preventScroll: false });
    el.scrollIntoView?.({ block: 'nearest' });
    if (sound) this.cb.onMove?.();
  }

  private items(): NavEl[] {
    if (!this.root) return [];
    return [...this.root.querySelectorAll<NavEl>('[data-nav]')].filter(
      (el) => el.offsetParent !== null && !(el as HTMLButtonElement).disabled,
    );
  }

  move(dir: Dir) {
    const cur = this.current;
    if (cur && (dir === 'left' || dir === 'right')) {
      const fn = dir === 'left' ? cur.navLeft : cur.navRight;
      if (fn) {
        fn();
        this.cb.onMove?.();
        return;
      }
    }
    const items = this.items();
    if (!items.length) return;
    if (!cur || !items.includes(cur)) {
      this.focus(items[0]);
      return;
    }
    // Navigation spatiale : l'élément le plus proche dans la direction voulue.
    const r = cur.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let best: NavEl | null = null;
    let bestScore = Infinity;
    for (const el of items) {
      if (el === cur) continue;
      const o = el.getBoundingClientRect();
      const ox = o.left + o.width / 2;
      const oy = o.top + o.height / 2;
      const dx = ox - cx;
      const dy = oy - cy;
      let main: number, side: number;
      if (dir === 'up') [main, side] = [-dy, dx];
      else if (dir === 'down') [main, side] = [dy, dx];
      else if (dir === 'left') [main, side] = [-dx, dy];
      else [main, side] = [dx, dy];
      if (main <= 4) continue;
      const score = main + Math.abs(side) * 2.2;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    if (best) this.focus(best);
  }

  activate() {
    const cur = this.current;
    if (!cur) return;
    this.cb.onSelect?.();
    if (cur.navActivate) cur.navActivate();
    else cur.click();
  }

  back() {
    this.onBack?.();
  }

  private onKey = (e: KeyboardEvent) => {
    if (!this.root || this.suspended || e.repeat && (e.code === 'Enter' || e.code === 'Space')) return;
    const map: Record<string, Dir> = {
      ArrowUp: 'up',
      ArrowDown: 'down',
      ArrowLeft: 'left',
      ArrowRight: 'right',
      KeyW: 'up',
      KeyS: 'down',
      KeyA: 'left',
      KeyD: 'right',
    };
    const dir = map[e.code];
    if (dir) {
      e.preventDefault();
      e.stopPropagation();
      this.move(dir);
    } else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') {
      e.preventDefault();
      e.stopPropagation();
      this.activate();
    } else if (e.code === 'Escape' || e.code === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      this.back();
    }
  };

  private pollPads() {
    if (!navigator.getGamepads) return;
    const now = performance.now();
    for (const pad of navigator.getGamepads()) {
      if (!pad) continue;
      // Hors menu ou pendant une capture de bouton : on mémorise juste l'état,
      // pour ne pas déclencher un faux « appui » au retour.
      if (!this.root || this.suspended) {
        this.padPrev.set(pad.index, pad.buttons.map((x) => x.pressed));
        continue;
      }
      const prev = this.padPrev.get(pad.index) ?? [];
      const b = (i: number) => !!pad.buttons[i]?.pressed;
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      const dirs: [Dir, boolean][] = [
        ['up', b(12) || ay < -0.55],
        ['down', b(13) || ay > 0.55],
        ['left', b(14) || ax < -0.55],
        ['right', b(15) || ax > 0.55],
      ];
      for (const [d, on] of dirs) {
        const key = `${pad.index}:${d}`;
        if (!on) {
          this.padRepeat.delete(key);
          continue;
        }
        const next = this.padRepeat.get(key);
        if (next === undefined) {
          this.move(d);
          this.padRepeat.set(key, now + 380);
        } else if (now >= next) {
          this.move(d);
          this.padRepeat.set(key, now + 120);
        }
      }
      const pressed = pad.buttons.map((x) => x.pressed);
      const edge = (i: number) => pressed[i] && !prev[i];
      if (edge(0)) this.activate();
      else if (edge(1)) this.back();
      this.padPrev.set(pad.index, pressed);
    }
  }
}
