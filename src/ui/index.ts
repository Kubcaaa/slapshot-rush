// Module UI : menus, HUD et écrans. Chargé automatiquement par src/main.ts.

import './ui.css';
import type { GameContext } from '../core/context';
import { getTeam } from '../core/teams';
import { Hud, POWERUP_ICON } from './hud';
import { POWERUP_INFO } from '../core/powerups';
import { Screens } from './screens';
import { css } from './teamStyle';

export function init(ctx: GameContext): void {
  const { events, game, uiRoot } = ctx;

  const hudLayer = document.createElement('div');
  hudLayer.className = 'sr-layer';
  const hud = new Hud(ctx);
  hudLayer.appendChild(hud.el);
  const screens = new Screens(ctx);
  uiRoot.append(hudLayer, screens.layer);

  screens.onQuit = () => hud.hide();
  events.on('match:quit', () => hud.hide());
  screens.title();

  events.on('match:start', () => {
    screens.hide();
    hud.show();
  });

  events.on('match:pause', () => screens.pause());
  events.on('match:resume', () => screens.hide());

  events.on('faceoff', () => {
    const st = game.state;
    if (st.score[0] === 0 && st.score[1] === 0 && !st.overtime) hud.showBanner('Prêts ?', 'Mise en jeu', { duration: 1.1 });
  });
  events.on('faceoff:drop', () => hud.showBanner('GO !', '', { duration: 0.7, color: '#3ddc84' }));
  events.on('overtime', () =>
    hud.showBanner('BUT EN OR', 'Le prochain but gagne le match !', { color: '#ffd23f', duration: 2.4 }),
  );

  events.on('goal', (e) => {
    const team = getTeam(game.state.config?.teams[e.team] ?? '');
    const color = css(team.primary);
    hud.flash(color);
    hud.showBanner(e.goldenGoal ? 'BUT EN OR !' : 'BUT !', `${team.name} · ${e.score[0]} – ${e.score[1]}`, {
      color,
      goal: true,
      duration: 2.4,
    });
  });

  events.on('powerup:pickup', (e) => {
    const st = game.state;
    if (st.demo) return;
    const info = POWERUP_INFO[e.kind];
    const sk = st.skaters.find((s) => s.id === e.playerId);
    const team = getTeam(st.config?.teams[e.team] ?? '');
    const who = sk && sk.human >= 0 ? `J${sk.human + 1}` : `les ${team.name}`;
    let text = `${info.name} pour ${who} !`;
    if (e.kind === 'freeze') text = `Gel ! Les ${getTeam(st.config?.teams[e.target] ?? '').name} glissent !`;
    hud.toast(POWERUP_ICON[e.kind], text, css(info.color));
  });

  events.on('match:end', (result) => {
    // On laisse la célébration respirer avant l'écran de fin.
    window.setTimeout(() => {
      hud.hide();
      screens.end(result);
    }, 2200);
  });
}
