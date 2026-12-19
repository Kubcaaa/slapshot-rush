// Lecture clavier + manettes -> Intent pour chaque joueur humain (0 et 1).
import { emptyIntent, type Intent } from '../core/types';
import { getBindings, getPadBindings, type Action } from './bindings';

const down = new Set<string>();
const pressedThisFrame = new Set<string>();
let enabled = true;

// Touches utilisées par le jeu : on bloque le défilement de la page.
const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

window.addEventListener('keydown', (e) => {
  if (e.repeat) { if (PREVENT.has(e.code)) e.preventDefault(); return; }
  const target = e.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
  down.add(e.code);
  pressedThisFrame.add(e.code);
  if (PREVENT.has(e.code)) e.preventDefault();
});
window.addEventListener('keyup', (e) => { down.delete(e.code); });
window.addEventListener('blur', () => down.clear());

export function setInputEnabled(v: boolean) { enabled = v; if (!v) down.clear(); }

// Boutons manette (mapping "standard") : réglables dans les options (bindings.ts), sauf Start.
const PAD = { start: 9 };
const prevPadButtons: boolean[][] = [[], [], [], []];
const padPressed: boolean[][] = [[], [], [], []];
let pauseRequested = false;

function readPads() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const connected = [...pads].filter((p): p is Gamepad => !!p && p.connected);
  return connected;
}

/** À appeler une fois par image, avant de lire les intents. */
export function pollInput(): { intents: [Intent, Intent]; pause: boolean; anyPadConnected: number } {
  const b = getBindings();
  const intents: [Intent, Intent] = [emptyIntent(), emptyIntent()];
  const isDown = (p: 0 | 1, a: Action) => enabled && down.has(b[p][a]);
  const wasPressed = (p: 0 | 1, a: Action) => enabled && pressedThisFrame.has(b[p][a]);

  for (const p of [0, 1] as const) {
    const it = intents[p];
    it.moveX = (isDown(p, 'right') ? 1 : 0) - (isDown(p, 'left') ? 1 : 0);
    it.moveY = (isDown(p, 'down') ? 1 : 0) - (isDown(p, 'up') ? 1 : 0);
    it.shoot = isDown(p, 'shoot');
    it.sprint = isDown(p, 'sprint');
    it.pass = wasPressed(p, 'pass');
    it.check = wasPressed(p, 'check');
    it.switchPlayer = wasPressed(p, 'switch');
  }
  pauseRequested = pressedThisFrame.has('Escape');

  const pads = readPads();
  pads.slice(0, 2).forEach((pad, i) => {
    const it = intents[i as 0 | 1];
    const btn = (n: number) => !!pad.buttons[n] && (pad.buttons[n].pressed || pad.buttons[n].value > 0.4);
    const prev = prevPadButtons[i];
    const edge = (n: number) => btn(n) && !prev[n];
    let ax = pad.axes[0] ?? 0, ay = pad.axes[1] ?? 0;
    const mag = Math.hypot(ax, ay);
    if (mag < 0.2) { ax = 0; ay = 0; }
    // croix directionnelle
    if (btn(15)) ax = 1; if (btn(14)) ax = -1; if (btn(13)) ay = 1; if (btn(12)) ay = -1;
    if (ax !== 0 || ay !== 0) { it.moveX = ax; it.moveY = ay; }
    const pb = getPadBindings()[i as 0 | 1];
    it.shoot ||= btn(pb.shoot);
    it.sprint ||= btn(pb.sprint);
    it.pass ||= edge(pb.pass);
    it.check ||= edge(pb.check);
    it.switchPlayer ||= edge(pb.switch);
    if (edge(PAD.start)) pauseRequested = true;
    for (let n = 0; n < pad.buttons.length; n++) prev[n] = btn(n);
    padPressed[i] = [];
  });

  // normaliser la diagonale
  for (const it of intents) {
    const m = Math.hypot(it.moveX, it.moveY);
    if (m > 1) { it.moveX /= m; it.moveY /= m; }
  }

  pressedThisFrame.clear();
  return { intents, pause: pauseRequested, anyPadConnected: pads.length };
}

// Petite notification à l'écran quand une manette est branchée / débranchée.
function toast(text: string) {
  const el = document.createElement('div');
  el.textContent = text;
  el.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:rgba(10,15,35,.9);color:#fff;padding:10px 18px;border-radius:10px;font:600 15px system-ui;z-index:9999;pointer-events:none;transition:opacity .4s';
  document.body.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 500); }, 2600);
}
window.addEventListener('gamepadconnected', (e) => {
  const pad = (e as GamepadEvent).gamepad;
  console.info('[input] manette branchée :', pad.id, '| disposition :', pad.mapping || 'non standard');
  toast(`🎮 Manette ${pad.index + 1} détectée`);
});
window.addEventListener('gamepaddisconnected', (e) => {
  toast(`🎮 Manette ${(e as GamepadEvent).gamepad.index + 1} débranchée`);
});

export function connectedGamepads(): number { return readPads().length; }
