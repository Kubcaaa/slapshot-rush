// Les arènes : modèle, éclairage / ambiance et petit effet de jeu.
export type ArenaId = 'stadium' | 'lake' | 'neon';

export interface ArenaDef {
  id: ArenaId;
  name: string;
  description: string;
  /** Fichier dans public/models (arène de Blender). La foule (crowd.glb) n'est utilisée que si seats est donné. */
  file: string;
  seats: string | null;
  /** Foule emmitouflée : tout le monde porte un bonnet. */
  crowdHats?: boolean;
  /** Multiplie l'émission des matériaux lumineux du modèle (réglage du bloom). */
  emissiveScale?: number;
  /** Réglage plus fin par nom de matériau (regex) : [motif, facteur]. */
  emissiveRules?: [string, number][];
  lighting: {
    background: number;
    fog: [number, number, number]; // couleur, début, fin
    hemiSky: number; hemiGround: number; hemi: number;
    sun: number; sunColor: number;
    fill: number; fillColor: number;
    exposure: number;
  };
  /** Effets d'ambiance gérés par le rendu. */
  snow: boolean;
  bloom: boolean;
  /** Effet de jeu. 1 = normal. */
  gameplay: {
    skaterGlide: number; // < 1 : les joueurs glissent plus longtemps quand on lâche
    skaterAccel: number; // < 1 : un peu moins d'adhérence
    puckFriction: number; // < 1 : le palet glisse plus loin
    boardRestitution: number; // rebond du palet sur les bandes (0.88 normal)
    boardBoost: number; // bonus de vitesse au rebond (néon)
  };
}

export const ARENAS: ArenaDef[] = [
  {
    id: 'stadium', name: 'Grand stade', description: 'Projecteurs, foule pleine : l’arène des finales.',
    file: 'arena.glb', seats: 'arena_seats.json',
    lighting: { background: 0x0b1020, fog: [0x0b1020, 60, 140], hemiSky: 0xdfefff, hemiGround: 0x2a3350, hemi: 1.1, sun: 2.2, sunColor: 0xffffff, fill: 0.5, fillColor: 0x9ec9ff, exposure: 1.05 },
    snow: false, bloom: false,
    gameplay: { skaterGlide: 1, skaterAccel: 1, puckFriction: 1, boardRestitution: 0.88, boardBoost: 0 },
  },
  {
    id: 'lake', name: 'Lac gelé', description: 'En plein air dans la montagne, sous la neige. La glace glisse un peu plus.',
    file: 'arena_lake.glb', seats: 'arena_lake_seats.json', crowdHats: true,
    lighting: { background: 0xb9cde0, fog: [0xc8d8e8, 70, 420], hemiSky: 0xeaf4ff, hemiGround: 0x8fa6bf, hemi: 1.3, sun: 1.6, sunColor: 0xe6f0ff, fill: 0.6, fillColor: 0xbfdcff, exposure: 0.92 },
    snow: true, bloom: false,
    gameplay: { skaterGlide: 0.6, skaterAccel: 0.85, puckFriction: 0.6, boardRestitution: 0.85, boardBoost: 0 },
  },
  {
    id: 'neon', name: 'Arène néon', description: 'Glace sombre et lignes lumineuses. Les bandes rebondissent plus fort.',
    file: 'arena_neon.glb', seats: 'arena_seats.json', emissiveScale: 0.4, emissiveRules: [['^(Led|Strip|Rim)', 0.4]],
    lighting: { background: 0x05010f, fog: [0x05010f, 50, 120], hemiSky: 0xb8a8ff, hemiGround: 0x20103a, hemi: 1.2, sun: 1.3, sunColor: 0xe0d8ff, fill: 0.12, fillColor: 0xff3fd2, exposure: 1.05 },
    snow: false, bloom: true,
    gameplay: { skaterGlide: 1, skaterAccel: 1, puckFriction: 0.9, boardRestitution: 0.97, boardBoost: 1.5 },
  },
];

export function getArena(id: string | undefined): ArenaDef {
  return ARENAS.find((a) => a.id === id) ?? ARENAS[0];
}
