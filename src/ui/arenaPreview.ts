// Petites illustrations SVG des arènes pour l'écran de choix (pas de rendu 3D : léger et instantané).

import type { ArenaId } from '../core/arenas';

export const ARENA_LOOK: Record<ArenaId, { accent: string; effect: string }> = {
  stadium: { accent: '#ffd23f', effect: '🏟️ Glace normale · foule en délire' },
  lake: { accent: '#8fd8ff', effect: '❄️ Glace glissante · le palet file loin' },
  neon: { accent: '#ff3fd2', effect: '⚡ Bandes rebondissantes · palet relancé' },
};

/** Patinoire vue de 3/4 : un trapèze arrondi avec ses lignes, posé au centre de l'image. */
function rink(ice: string, line: string, red: string, blue: string, glow = '') {
  // trapèze : haut 70..250 (y 92), bas 30..290 (y 160)
  return `<g ${glow}>
    <path d="M78 92 H242 Q256 92 262 104 L292 148 Q298 160 284 160 H36 Q22 160 28 148 L58 104 Q64 92 78 92 Z"
      fill="${ice}" stroke="${line}" stroke-width="3"/>
    <line x1="160" y1="92" x2="160" y2="160" stroke="${red}" stroke-width="3"/>
    <line x1="118" y1="92" x2="104" y2="160" stroke="${blue}" stroke-width="3"/>
    <line x1="202" y1="92" x2="216" y2="160" stroke="${blue}" stroke-width="3"/>
    <ellipse cx="160" cy="126" rx="20" ry="11" fill="none" stroke="${blue}" stroke-width="2"/>
    <rect x="52" y="117" width="8" height="16" rx="2" fill="none" stroke="${red}" stroke-width="2.5"/>
    <rect x="260" y="117" width="8" height="16" rx="2" fill="none" stroke="${red}" stroke-width="2.5"/>
  </g>`;
}

function stadium() {
  const colors = ['#ff5a5a', '#ffd23f', '#47c4ff', '#ffffff', '#ff9f1c', '#6ff0a0'];
  let dots = '';
  let n = 0;
  for (let row = 0; row < 4; row++) {
    const y = 30 + row * 13;
    const half = 120 + row * 14;
    for (let x = 160 - half; x <= 160 + half; x += 11) {
      dots += `<circle cx="${x + (row % 2) * 5}" cy="${y}" r="3.4" fill="${colors[(n++ * 7 + row) % colors.length]}"/>`;
    }
  }
  return `<svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="st-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121a3a"/><stop offset="1" stop-color="#0b1020"/></linearGradient>
      <linearGradient id="st-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c8" stop-opacity="0.7"/><stop offset="1" stop-color="#fff6c8" stop-opacity="0"/></linearGradient>
    </defs>
    <rect width="320" height="180" fill="url(#st-bg)"/>
    <path d="M0 80 L40 20 H280 L320 80 V180 H0 Z" fill="#1d2754"/>
    ${dots}
    <rect x="18" y="86" width="284" height="80" rx="18" fill="#2a3a78"/>
    ${rink('#eef7ff', '#ffffff', '#e63b2e', '#1f6fff')}
    <g class="beams">
      <path d="M40 0 L70 0 L130 150 L60 150 Z" fill="url(#st-beam)"/>
      <path d="M250 0 L280 0 L262 150 L190 150 Z" fill="url(#st-beam)"/>
    </g>
    <circle cx="55" cy="6" r="7" fill="#fff6c8"/><circle cx="265" cy="6" r="7" fill="#fff6c8"/>
  </svg>`;
}

function lake() {
  let pines = '';
  const pine = (x: number, y: number, s: number) =>
    `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-2" y="0" width="4" height="7" fill="#5a3d2b"/>
      <path d="M0 -26 L11 -6 H5 L13 4 H-13 L-5 -6 H-11 Z" fill="#2f7a5a"/>
      <path d="M0 -26 L5 -17 L0 -19 L-5 -17 Z M-5 -6 L0 -9 L5 -6 Z" fill="#ffffff"/></g>`;
  for (const [x, y, s] of [[14, 110, 1.1], [34, 100, 0.8], [292, 104, 1], [308, 116, 1.2], [272, 96, 0.7], [52, 94, 0.6]] as const)
    pines += pine(x, y, s);
  let flakes = '';
  for (let i = 0; i < 26; i++) {
    const x = (i * 53) % 320;
    const d = 4 + (i % 5);
    const r = 1 + (i % 3) * 0.6;
    flakes += `<circle cx="${x}" cy="-6" r="${r}" fill="#fff" opacity="0.9">
      <animate attributeName="cy" from="-6" to="186" dur="${d}s" begin="-${(i * 0.37) % d}s" repeatCount="indefinite"/>
      <animate attributeName="cx" values="${x};${x + 8};${x}" dur="${d / 2}s" repeatCount="indefinite"/></circle>`;
  }
  return `<svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="lk-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc4ea"/><stop offset="1" stop-color="#e4eef8"/></linearGradient>
      <linearGradient id="lk-ice" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9f1ff"/><stop offset="1" stop-color="#a9dcf5"/></linearGradient>
    </defs>
    <rect width="320" height="180" fill="url(#lk-sky)"/>
    <path d="M-10 86 L50 30 L82 58 L130 14 L178 62 L214 34 L262 70 L292 44 L330 86 Z" fill="#7d93b4"/>
    <path d="M50 30 L64 43 L56 41 L44 46 Z M130 14 L150 34 L138 30 L126 38 L114 30 Z M214 34 L228 46 L218 44 L206 48 Z M292 44 L304 56 L296 54 L284 58 Z" fill="#ffffff"/>
    <path d="M-10 96 L40 70 L90 88 L150 66 L210 90 L270 72 L330 96 V110 H-10 Z" fill="#a9bdd6"/>
    <path d="M0 98 H320 V180 H0 Z" fill="#f4f8fc"/>
    <ellipse cx="160" cy="128" rx="156" ry="44" fill="url(#lk-ice)" opacity="0.8"/>
    ${rink('#e8f7ff', '#5f86a8', '#e63b2e', '#3a7bd5')}
    ${pines}
    <g>${flakes}</g>
  </svg>`;
}

function neon() {
  let grid = '';
  for (let i = 0; i <= 16; i++) {
    const xb = -80 + i * 30;
    grid += `<line x1="${160 + (xb - 160) * 0.35}" y1="84" x2="${xb}" y2="180" stroke="#7a5cff" stroke-opacity="0.45" stroke-width="1"/>`;
  }
  for (const y of [90, 100, 114, 132, 156]) grid += `<line x1="0" y1="${y}" x2="320" y2="${y}" stroke="#7a5cff" stroke-opacity="0.35" stroke-width="1"/>`;
  return `<svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="ne-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05010f"/><stop offset="0.5" stop-color="#1a0638"/><stop offset="1" stop-color="#05010f"/></linearGradient>
      <filter id="ne-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <rect width="320" height="180" fill="url(#ne-bg)"/>
    <circle cx="160" cy="70" r="46" fill="#ff3fd2" opacity="0.18"/>
    ${grid}
    <g filter="url(#ne-glow)">
      <path d="M40 22 H280" stroke="#3ff0e0" stroke-width="3"/>
      <path d="M60 36 H260" stroke="#ff3fd2" stroke-width="2"/>
      <path d="M30 60 H120 M200 60 H290" stroke="#ffd23f" stroke-width="2">
        <animate attributeName="stroke-opacity" values="1;0.3;1" dur="1.4s" repeatCount="indefinite"/></path>
    </g>
    ${rink('#120a2a', '#3ff0e0', '#ff3fd2', '#7a5cff', 'filter="url(#ne-glow)"')}
  </svg>`;
}

export function arenaPreviewSvg(id: ArenaId): string {
  return id === 'lake' ? lake() : id === 'neon' ? neon() : stadium();
}
