// Touches modifiables, sauvegardées dans localStorage.
// On stocke des KeyboardEvent.code (position physique) : ZQSD en AZERTY = KeyW/KeyA/KeyS/KeyD.

export const ACTIONS = ['up', 'down', 'left', 'right', 'shoot', 'pass', 'check', 'sprint', 'switch'] as const;
export type Action = (typeof ACTIONS)[number];
export type Bindings = Record<Action, string>;

export const ACTION_LABELS: Record<Action, string> = {
  up: 'Haut', down: 'Bas', left: 'Gauche', right: 'Droite',
  shoot: 'Tir (maintenir)', pass: 'Passe', check: 'Mise en échec', sprint: 'Sprint', switch: 'Changer de joueur',
};

export const DEFAULT_BINDINGS: [Bindings, Bindings] = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', shoot: 'KeyC', pass: 'KeyV', check: 'KeyF', sprint: 'ShiftLeft', switch: 'KeyE' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', shoot: 'KeyK', pass: 'KeyL', check: 'KeyO', sprint: 'Semicolon', switch: 'KeyP' },
];

const STORAGE_KEY = 'slapshot-rush.bindings.v1';
let current: [Bindings, Bindings] = load();
const listeners = new Set<() => void>();

function load(): [Bindings, Bindings] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return [ { ...DEFAULT_BINDINGS[0], ...parsed[0] }, { ...DEFAULT_BINDINGS[1], ...parsed[1] } ];
    }
  } catch { /* ignore */ }
  return [{ ...DEFAULT_BINDINGS[0] }, { ...DEFAULT_BINDINGS[1] }];
}

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(current)); } catch { /* ignore */ }
  listeners.forEach((fn) => fn());
}

export function getBindings(): readonly [Readonly<Bindings>, Readonly<Bindings>] { return current; }

/** Assigne une touche. Si elle était déjà utilisée ailleurs, l'autre action récupère l'ancienne touche (échange). */
export function setBinding(player: 0 | 1, action: Action, code: string) {
  const previous = current[player][action];
  for (const p of [0, 1] as const) {
    for (const a of ACTIONS) {
      if (current[p][a] === code && !(p === player && a === action)) current[p][a] = previous;
    }
  }
  current[player][action] = code;
  save();
}

export function resetBindings() {
  current = [{ ...DEFAULT_BINDINGS[0] }, { ...DEFAULT_BINDINGS[1] }];
  save();
}

export function onBindingsChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Libellés lisibles, adaptés à la disposition du clavier quand le navigateur le permet.
let layoutMap: Map<string, string> | null = null;
(navigator as any).keyboard?.getLayoutMap?.().then((m: Map<string, string>) => { layoutMap = m; }).catch(() => {});

const SPECIAL: Record<string, string> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Maj gauche', ShiftRight: 'Maj droite',
  ControlLeft: 'Ctrl gauche', ControlRight: 'Ctrl droite', AltLeft: 'Alt', AltRight: 'Alt Gr', Space: 'Espace',
  Enter: 'Entrée', Tab: 'Tab', Backspace: 'Retour', MetaLeft: 'Cmd', MetaRight: 'Cmd',
};

export function keyLabel(code: string): string {
  if (SPECIAL[code]) return SPECIAL[code];
  const fromLayout = layoutMap?.get(code);
  if (fromLayout) return fromLayout.toUpperCase();
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Pavé ' + code.slice(6);
  return code;
}

// ---------- Manette : boutons modifiables (ajouté par le chantier UI) ----------
// Indices de boutons du mapping "standard" (manette Xbox : 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT).
// Le déplacement reste sur le stick gauche et la croix, Start (9) met en pause.

export const PAD_ACTIONS = ['shoot', 'pass', 'check', 'sprint', 'switch'] as const;
export type PadAction = (typeof PAD_ACTIONS)[number];
export type PadBindings = Record<PadAction, number>;

export const DEFAULT_PAD_BINDINGS: PadBindings = { shoot: 0, check: 1, pass: 2, switch: 4, sprint: 7 };
/** Boutons qu'on ne peut pas réassigner (pause et croix directionnelle). */
export const PAD_RESERVED = new Set([9, 12, 13, 14, 15]);

const PAD_STORAGE_KEY = 'slapshot-rush.padBindings.v1';
let padCurrent: [PadBindings, PadBindings] = loadPad();

function loadPad(): [PadBindings, PadBindings] {
  try {
    const raw = localStorage.getItem(PAD_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return [{ ...DEFAULT_PAD_BINDINGS, ...p[0] }, { ...DEFAULT_PAD_BINDINGS, ...p[1] }];
    }
  } catch { /* ignore */ }
  return [{ ...DEFAULT_PAD_BINDINGS }, { ...DEFAULT_PAD_BINDINGS }];
}

function savePad() {
  try { localStorage.setItem(PAD_STORAGE_KEY, JSON.stringify(padCurrent)); } catch { /* ignore */ }
  listeners.forEach((fn) => fn());
}

/** Boutons de manette de chaque joueur (manette 1 → joueur 0, manette 2 → joueur 1). */
export function getPadBindings(): readonly [Readonly<PadBindings>, Readonly<PadBindings>] { return padCurrent; }

/** Assigne un bouton. S'il servait déjà à une autre action du même joueur, les deux s'échangent. */
export function setPadBinding(player: 0 | 1, action: PadAction, button: number) {
  if (PAD_RESERVED.has(button)) return;
  const previous = padCurrent[player][action];
  for (const a of PAD_ACTIONS) if (a !== action && padCurrent[player][a] === button) padCurrent[player][a] = previous;
  padCurrent[player][action] = button;
  savePad();
}

export function resetPadBindings() {
  padCurrent = [{ ...DEFAULT_PAD_BINDINGS }, { ...DEFAULT_PAD_BINDINGS }];
  savePad();
}

const PAD_LABELS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', '↑', '↓', '←', '→', 'Xbox'];
export function padButtonLabel(n: number): string { return PAD_LABELS[n] ?? `Bouton ${n}`; }
