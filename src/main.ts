import { Game } from './core/game';
import { events } from './core/events';
import type { GameContext } from './core/context';
import { loadModels } from './render/models';
import { showDevMenu } from './core/devMenu';

type Module = { init?: (ctx: GameContext) => void };

// Modules des autres chantiers, chargés seulement s'ils existent.
const optional = import.meta.glob<Module>(['./ui/index.ts', './audio/index.ts', './fx/index.ts'], { eager: true });

const container = document.getElementById('game')!;
const uiRoot = document.getElementById('ui-root')!;
const game = new Game(container);
const ctx: GameContext = { game, events, scene: game.scene, camera: game.camera, renderer: game.renderer, uiRoot };

for (const [path, mod] of Object.entries(optional)) {
  try { mod.init?.(ctx); console.info('[main] module chargé :', path); }
  catch (err) { console.error('[main] échec du module', path, err); }
}
if (!optional['./ui/index.ts']?.init) showDevMenu(ctx);

loadModels().then(() => game.refreshModels()).catch((err) => console.warn('[models]', err));
game.setArena('stadium'); // charge arena.glb (sinon l'arène procédurale reste)

// pratique pour déboguer dans la console
(window as any).game = game;
(window as any).gameEvents = events;
