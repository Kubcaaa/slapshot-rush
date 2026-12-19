// Dimensions et réglages de gameplay. Unités : mètres, secondes.
// Repère 2D de la physique : x = axe long de la patinoire (gauche/droite à l'écran),
// y = axe court (y négatif = haut de l'écran). En 3D : (x, y) -> (x, 0, y).

export const RINK = {
  halfLength: 20, // la patinoire fait 40 m de long
  halfWidth: 10, // 20 m de large
  cornerRadius: 6,
  goalLineX: 16.5, // ligne de but à x = ±16.5
  blueLineX: 5.5,
  goalHalfWidth: 1.35, // ouverture du but : 2.7 m (arcade, plus large que la réalité)
  goalDepth: 1.1,
  postRadius: 0.1,
  creaseRadius: 1.8,
  boardHeight: 1.1,
  glassHeight: 1.6,
};

export const SKATER = {
  radius: 0.45,
  maxSpeed: 6.2,
  sprintSpeed: 13.0,
  sprintAccel: 1.5, // multiplicateur de réactivité en sprint
  accel: 7.5, // réactivité quand on pousse le stick (vif)
  glide: 1.1, // freinage quand on lâche (glisse)
  turnBoost: 1.6, // bonus de réactivité quand on change de direction
  stickReach: 0.75, // distance du palet devant le joueur quand il le porte
  pickupRadius: 0.7,
  sprintDrain: 0.45, // jauge par seconde
  sprintRefill: 0.3,
  sprintRefillDelay: 0.6,
  checkDashSpeed: 11,
  checkDuration: 0.22,
  checkCooldown: 0.9,
  knockdownTime: 1.1,
  shotChargeTime: 0.9,
  shotMinSpeed: 15,
  shotMaxSpeed: 36,
  passMinSpeed: 11,
  passMaxSpeed: 24,
  aimAssist: 0.55, // 0 = aucun, 1 = vise toujours le centre du but
  aimAssistCone: 0.9, // radians : au-delà, l'aide ne s'applique pas
  releaseCooldown: 0.3, // temps avant de pouvoir reprendre son propre palet
};

export const PUCK = {
  radius: 0.15,
  friction: 0.9, // m/s² de décélération sur la glace
  drag: 0.12, // freinage proportionnel à la vitesse
  boardRestitution: 0.88, // rebondit fort
  postRestitution: 0.95,
  netRestitution: 0.15,
  maxSpeed: 45,
};

export const GOALIE = {
  radius: 0.55,
  // distance du gardien devant sa ligne de but selon la position du palet
  depthMin: 0.5,
  depthMax: 1.4,
  holdTime: 1.3, // temps avant de relancer quand il bloque le palet
};

export const MATCH = {
  defaultSeconds: 180,
  goalCelebration: 2.6,
  faceoffCountdown: 1.0,
};

export const FIXED_DT = 1 / 120;
