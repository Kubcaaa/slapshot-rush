// 4 équipes fictives, purement cosmétiques.
export interface TeamInfo {
  id: string;
  name: string;
  short: string;
  primary: number; // couleur maillot
  secondary: number; // bandes / numéros
  accent: number; // casque, gants
}

export const TEAMS: TeamInfo[] = [
  { id: 'polar', name: 'Polar Bolts', short: 'PLB', primary: 0x1f6fff, secondary: 0xffffff, accent: 0xffd23f },
  { id: 'lava', name: 'Lava Lynx', short: 'LVL', primary: 0xe63b2e, secondary: 0x1b1b1b, accent: 0xff9f1c },
  { id: 'forest', name: 'Forest Moose', short: 'FMO', primary: 0x2a9d4b, secondary: 0xf1e3b5, accent: 0x5a3a1a },
  { id: 'night', name: 'Night Owls', short: 'NOW', primary: 0x7b3fe4, secondary: 0x14102a, accent: 0x3ff0e0 },
];

export function getTeam(id: string): TeamInfo {
  return TEAMS.find((t) => t.id === id) ?? TEAMS[0];
}
