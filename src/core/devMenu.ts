// Menu de secours, utilisé seulement tant que src/ui/index.ts n'existe pas.
import type { GameContext } from './context';
import type { Difficulty, GameMode } from './types';

export function showDevMenu(ctx: GameContext) {
  const el = document.createElement('div');
  el.style.cssText = 'position:absolute;left:16px;top:16px;background:rgba(10,15,35,.85);color:#fff;padding:12px 14px;border-radius:10px;font:14px system-ui;display:flex;flex-direction:column;gap:8px';
  el.innerHTML = `<b>Slapshot Rush (menu de test)</b>
    <label>Mode <select id="dm-mode"><option value="solo">Solo</option><option value="versus">Versus</option><option value="coop">Coop</option></select></label>
    <label>Difficulté <select id="dm-diff"><option value="easy">Facile</option><option value="normal" selected>Normal</option><option value="hard">Difficile</option></select></label>
    <button id="dm-go">Jouer (3 min)</button><button id="dm-quit">Menu</button><div id="dm-score"></div>`;
  ctx.uiRoot.appendChild(el);
  const $ = (id: string) => el.querySelector('#' + id) as HTMLInputElement;
  $('dm-go').onclick = () => {
    ctx.game.startMatch({ mode: $('dm-mode').value as GameMode, difficulty: $('dm-diff').value as Difficulty, format: { type: 'time', seconds: 180 }, teams: ['polar', 'lava'], powerups: false });
    (document.activeElement as HTMLElement)?.blur();
  };
  $('dm-quit').onclick = () => ctx.game.quitToMenu();
  ctx.game.onFrame(() => {
    const s = ctx.game.state;
    const t = Math.ceil(s.timeRemaining);
    $('dm-score').textContent = s.demo ? 'Démo' : `${s.score[0]} - ${s.score[1]}  ·  ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}${s.overtime ? ' (but en or)' : ''}${s.paused ? ' · PAUSE' : ''}`;
  });
}
