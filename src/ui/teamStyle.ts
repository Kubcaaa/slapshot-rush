// Habillage des 4 équipes (définies dans core/teams.ts) : ville, devise,
// motif de maillot, emblème. Sert aux menus, au HUD et à l'écran de fin.

import { getTeam, type TeamInfo } from '../core/teams';

export type JerseyPattern = 'stripes' | 'chevron' | 'yoke' | 'sash';
export type Emblem = 'bolt' | 'claw' | 'antlers' | 'owl';

export interface TeamStyle {
  city: string;
  motto: string;
  pattern: JerseyPattern;
  emblem: Emblem;
}

const STYLES: Record<string, TeamStyle> = {
  polar: { city: 'Brumeval', motto: 'Froids comme la glace, rapides comme l’éclair.', pattern: 'stripes', emblem: 'bolt' },
  lava: { city: 'Rochenoire', motto: 'Toutes griffes dehors.', pattern: 'chevron', emblem: 'claw' },
  forest: { city: 'Pinsec', motto: 'On ne recule jamais d’un pas.', pattern: 'yoke', emblem: 'antlers' },
  night: { city: 'Astrelle', motto: 'On voit tout, même dans le noir.', pattern: 'sash', emblem: 'owl' },
};

const FALLBACK: TeamStyle = { city: '', motto: '', pattern: 'stripes', emblem: 'bolt' };

export function teamStyle(id: string): TeamStyle {
  return STYLES[id] ?? FALLBACK;
}

export const css = (n: number) => '#' + n.toString(16).padStart(6, '0');

function emblemSvg(e: Emblem, fill: string, stroke: string): string {
  switch (e) {
    case 'bolt':
      return `<path d="M54 14 30 54h16l-6 32 26-44H50z" fill="${fill}" stroke="${stroke}" stroke-width="4" stroke-linejoin="round"/>`;
    case 'claw':
      return `<g fill="${fill}" stroke="${stroke}" stroke-width="4" stroke-linejoin="round">
        <path d="M26 78 C30 50 34 34 46 20 C42 40 40 58 38 80z"/>
        <path d="M44 82 C48 52 54 34 66 22 C60 42 56 62 54 84z"/>
        <path d="M62 82 C66 58 72 44 82 34 C76 52 72 68 70 84z"/></g>`;
    case 'antlers':
      return `<g fill="none" stroke="${stroke}" stroke-width="11" stroke-linecap="round"><path d="M50 84V58M50 58C38 50 30 38 28 22M36 40 22 34M50 58C62 50 70 38 72 22M64 40l14-6M31 28 24 18M69 28l7-10"/></g>
        <g fill="none" stroke="${fill}" stroke-width="5" stroke-linecap="round"><path d="M50 84V58M50 58C38 50 30 38 28 22M36 40 22 34M50 58C62 50 70 38 72 22M64 40l14-6M31 28 24 18M69 28l7-10"/></g>`;
    case 'owl':
      return `<g stroke="${stroke}" stroke-width="4"><path d="M24 26 36 36h28l12-10-4 30c0 18-10 30-22 30S28 74 28 56z" fill="${fill}"/>
        <circle cx="40" cy="50" r="9" fill="${stroke}"/><circle cx="60" cy="50" r="9" fill="${stroke}"/>
        <circle cx="40" cy="50" r="4" fill="${fill}" stroke="none"/><circle cx="60" cy="50" r="4" fill="${fill}" stroke="none"/>
        <path d="M46 62h8l-4 8z" fill="${stroke}"/></g>`;
  }
}

/** Écusson rond de l'équipe (SVG). */
export function badgeSvg(id: string, size = 64): string {
  const t = getTeam(id);
  const st = teamStyle(id);
  const p = css(t.primary), s = css(t.secondary), a = css(t.accent);
  return `<svg class="badge" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="46" fill="${p}" stroke="${s}" stroke-width="6"/>
    <circle cx="50" cy="50" r="38" fill="none" stroke="${a}" stroke-width="2" stroke-dasharray="4 5"/>
    ${emblemSvg(st.emblem, s, a === s ? '#111' : a)}
  </svg>`;
}

/** Maillot vu de face (SVG), avec le motif de l'équipe et un numéro. */
export function jerseySvg(id: string, number = 9, size = 150): string {
  const t: TeamInfo = getTeam(id);
  const st = teamStyle(id);
  const p = css(t.primary), s = css(t.secondary), a = css(t.accent);
  const uid = `j-${id}-${Math.random().toString(36).slice(2, 7)}`;
  const body = 'M30 18 L50 10 Q60 22 70 10 L90 18 L114 36 L102 60 L90 52 L90 118 L30 118 L30 52 L18 60 L6 36 Z';
  let pattern = '';
  switch (st.pattern) {
    case 'stripes':
      pattern = `<rect x="0" y="92" width="120" height="8" fill="${s}"/><rect x="0" y="104" width="120" height="4" fill="${a}"/>
        <rect x="0" y="40" width="120" height="5" fill="${s}"/>`;
      break;
    case 'chevron':
      pattern = `<path d="M0 70 L60 100 L120 70 L120 82 L60 112 L0 82Z" fill="${s}"/><path d="M0 84 L60 114 L120 84 L120 88 L60 118 L0 88Z" fill="${a}"/>`;
      break;
    case 'yoke':
      pattern = `<path d="M0 0 H120 V44 Q60 58 0 44Z" fill="${s}"/><path d="M0 44 Q60 58 120 44 V49 Q60 63 0 49Z" fill="${a}"/>
        <rect x="0" y="100" width="120" height="6" fill="${s}"/>`;
      break;
    case 'sash':
      pattern = `<path d="M20 20 L44 20 L104 118 L80 118Z" fill="${s}"/><path d="M44 20 L50 20 L110 118 L104 118Z" fill="${a}"/>`;
      break;
  }
  return `<svg class="jersey" width="${size}" height="${size}" viewBox="0 0 120 124" aria-hidden="true">
    <defs><clipPath id="${uid}"><path d="${body}"/></clipPath></defs>
    <path d="${body}" fill="${p}"/>
    <g clip-path="url(#${uid})">${pattern}
      <rect x="0" y="0" width="120" height="124" fill="url(#shade)" opacity="0"/></g>
    <path d="M50 10 Q60 22 70 10" fill="none" stroke="${a}" stroke-width="4"/>
    <path d="M6 36 L18 60 M114 36 L102 60" stroke="${s}" stroke-width="6"/>
    <text x="60" y="${st.pattern === 'yoke' ? 88 : 72}" text-anchor="middle" font-family="'Lilita One', 'Arial Black', sans-serif"
      font-size="34" fill="${s}" stroke="${a}" stroke-width="2.5" paint-order="stroke">${number}</text>
    <path d="${body}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="3" stroke-linejoin="round"/>
  </svg>`;
}
