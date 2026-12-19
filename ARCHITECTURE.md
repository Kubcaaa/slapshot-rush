# Slapshot Rush — architecture

Vite + TypeScript + Three.js. `npm run dev` lance le serveur (http://localhost:5173).

## Dossiers

| Dossier | Contenu | Chantier |
|---|---|---|
| `src/core` | boucle de jeu, état du match, événements, équipes, constantes | cœur |
| `src/physics` | moteur 2D maison (plan de la glace) | cœur |
| `src/input` | clavier (2 joueurs), manettes, touches modifiables | cœur |
| `src/ai` | IA des joueurs et des gardiens, difficultés | cœur |
| `src/render` | scène Three.js, patinoire, joueurs, caméra | cœur |
| `src/ui` | menus, HUD (score, chrono), écrans | UI / son / FX |
| `src/audio` | bruitages | UI / son / FX |
| `src/fx` | effets visuels (traînée, éclats, confettis…) | UI / son / FX |
| `public/models` | GLB exportés de Blender (+ README) | Blender |
| `public/sounds` | fichiers son | UI / son / FX |

## Brancher un module (ui, audio, fx)

`src/main.ts` charge automatiquement, s'ils existent, `src/ui/index.ts`, `src/audio/index.ts` et
`src/fx/index.ts` (via `import.meta.glob`, donc rien à modifier dans le cœur). Chacun exporte :

```ts
import type { GameContext } from '../core/context';
export function init(ctx: GameContext): void { ... }
```

`GameContext` contient :

- `game` : l'objet `Game` (API ci-dessous)
- `events` : le bus d'événements (aussi importable : `import { events } from '../core/events'`)
- `scene`, `camera`, `renderer` : objets Three.js (pour ajouter des particules, etc.)
- `uiRoot` : la `<div id="ui-root">` posée au-dessus du canvas (pour le HTML des menus / HUD)

Tant que `src/ui/index.ts` n'existe pas, un petit menu de secours (`src/core/devMenu.ts`) s'affiche.
Dès que le module UI existe, ce menu n'apparaît plus : c'est l'UI qui appelle `game.startMatch()`.

## API `Game` (src/core/game.ts)

```ts
game.startMatch(config: MatchConfig)   // lance un match (voir core/types.ts)
game.pause() / game.resume() / game.togglePause()
game.quitToMenu()                      // retour au menu ; la patinoire joue une démo IA vs IA en fond
game.state                             // lecture seule, voir ci-dessous
game.hitstop(seconds)                  // micro-pause (fige la simulation, le rendu continue)
game.slowMotion(scale, seconds)        // ralenti (ex. 0.3, 1.2 sur un but)
game.shake(amount)                     // secousse caméra (0..1)
game.onFrame(fn: (dt: number) => void) // appelée à chaque image (dt réel en s), retourne une fonction pour se désabonner
game.worldToScreen(x, y, h?)           // position 2D du jeu -> pixels écran (pour des étiquettes HTML)
```

Le cœur déclenche déjà lui-même hitstop, secousses et ralenti sur les gros moments (but, grosse mise en
échec, tir puissant). Les FX peuvent en rajouter.

`game.state` :

```ts
phase: 'idle' | 'faceoff' | 'playing' | 'goal' | 'ended'
paused: boolean
demo: boolean             // true = démo IA contre IA derrière le menu (les événements sont aussi émis)
config: MatchConfig | null
score: [number, number]
timeRemaining: number      // secondes (format temps)
overtime: boolean          // but en or en cours
teams: [TeamInfo, TeamInfo]
skaters: { id, team, x, y, vx, vy, facing, sprint (0..1), shotCharge (0..1), hasPuck, knockedDown, human (-1 si IA, 0 ou 1) }[]
goalies: { id, team, x, y }[]
puck: { x, y, vx, vy, height, carrierId | null }
```

Repère : x = longueur de la patinoire (but de gauche à x = -16.5, de droite à x = +16.5), y = largeur
(négatif = haut de l'écran). En 3D : `(x, y)` devient `(x, 0, y)`. 1 unité = 1 mètre. L'équipe 0 commence
à gauche et attaque vers la droite.

## Événements (src/core/events.ts)

```ts
import { events } from '../core/events';
const off = events.on('goal', (e) => console.log(e.team, e.score));
```

| Événement | Données | Usage typique |
|---|---|---|
| `match:start` | `{ config }` | cacher le menu, afficher le HUD |
| `match:end` | `{ score, winner, config }` | écran de fin |
| `match:pause` / `match:resume` | `{}` | menu pause |
| `match:quit` | `{}` | match abandonné, retour au menu (démo) |
| `faceoff` | `{ countdown }` | mise en jeu (début ou après un but) |
| `faceoff:drop` | `{}` | palet lâché, coup de sifflet |
| `overtime` | `{}` | annonce « but en or » |
| `clock:tick` | `{ remaining }` | chaque seconde |
| `goal` | `{ team, scorerId, assistId, score, goldenGoal, x, y, speed }` | sirène, confettis, foule |
| `shot` | `{ playerId, team, power, speed, x, y, dirX, dirY }` | son de tir (power 0..1) |
| `pass` | `{ fromId, toId, team, speed }` | son de passe |
| `pickup` | `{ playerId, team, stolen }` | réception / interception |
| `puck:post` | `{ x, y, speed }` | « ding » du poteau |
| `puck:board` | `{ x, y, speed, normalX, normalY }` | rebond sur la bande |
| `puck:net` | `{ x, y, speed }` | palet dans le filet (hors but) |
| `save` | `{ team, goalieId, speed, caught, x, y }` | arrêt du gardien |
| `check:start` | `{ playerId }` | élan de mise en échec |
| `check` | `{ attackerId, victimId, force, x, y }` | impact (force 0..1) |
| `bump` | `{ aId, bId, force, x, y }` | petit contact entre joueurs |
| `player:switch` | `{ human, playerId }` | changement de joueur contrôlé |
| `sprint:start` | `{ playerId }` | début de sprint |
| `skate:stop` | `{ playerId, x, y, speed }` | freinage brusque (éclats de glace) |
| `powerup:spawn` | `{ kind, x, y }` | un bonus apparaît sur la glace |
| `powerup:pickup` | `{ kind, playerId, team, duration, x, y, target }` | bonus ramassé (`target` = équipe qui subit l'effet : l'adversaire pour le gel) |
| `powerup:end` | `{ kind, team, playerId }` | fin de l'effet (durée écoulée ou super tir tiré) |
| `powerup:despawn` | `{ kind, x, y }` | bonus disparu sans être ramassé (14 s) ou retiré à la mise en jeu |

`kind` : `'superShot'` (prochain tir en feu, 12 s pour l'utiliser, traverse le gardien), `'turbo'` (sprint illimité 5 s),
`'giantGoalie'` (gardien ×1,6 pendant 8 s), `'freeze'` (adversaires lents et glissants 6 s). Noms, durées et couleurs :
`POWERUP_INFO` dans `src/core/powerups.ts`. `game.state.powerup` (bonus posé ou null), `game.state.effects` (effets en cours),
`game.state.puck.onFire`. Les bonus suivent `config.powerups` ; un toutes les 20 à 30 s de jeu, un seul à la fois.

## Touches (src/input/bindings.ts)

Codes physiques (`KeyboardEvent.code`), donc ZQSD sur AZERTY = WASD sur QWERTY.

```ts
import { getBindings, setBinding, resetBindings, keyLabel, ACTIONS } from '../input/bindings';
setBinding(0, 'shoot', 'KeyC');   // joueur 0, action, code de touche ; sauvegardé dans localStorage
```

Actions : `up`, `down`, `left`, `right`, `shoot`, `pass`, `check`, `sprint`, `switch`.
Manettes : détectées automatiquement (manette 1 → joueur 1, manette 2 → joueur 2), en plus du clavier.

## Modèles (public/models)

`src/render/models.ts` essaie de charger les GLB du chantier Blender et retombe sur des formes
procédurales s'ils manquent. Les noms de fichiers et d'animations suivent `public/models/README.md`.

## Notes

- En Solo et Coop, les humains jouent toujours l'équipe 0 (gauche). En Versus : joueur 1 = équipe 0, joueur 2 = équipe 1.
- Échap / Start bascule la pause côté cœur. Si l'UI capture Échap (capture + stopPropagation) quand son menu
  pause est ouvert, le cœur ne le voit pas.
- Pendant la démo des menus (`state.demo === true`), les événements de jeu sont émis quand même.

## Arènes (core/arenas.ts)

- `MatchConfig.arena?: 'stadium' | 'lake' | 'neon'` (absent = `stadium`). `game.startMatch(config)` applique l'arène.
- `game.setArena(id)` peut aussi être appelé directement (aperçu derrière le menu de choix). `game.state.arena` donne l'arène affichée.
- Événement `arena:change { arena, ready }` : `ready: false` dès le changement (éclairage déjà appliqué), puis `ready: true` quand le modèle est chargé. Pour la musique et la foule par arène, l'audio peut écouter `arena:change` ou lire `config.arena` à `match:start`.
- Modèles : `arena.glb` (stade), `arena_lake.glb`, `arena_neon.glb` dans `public/models`, mêmes dimensions et conventions que `arena.glb`. Le lac a une petite foule en bonnets (`arena_lake_seats.json`), son dôme `Sky` est sans brouillard (camera.far = 800), ampoules `Bulb*` et `Flame` animées ; le néon réutilise `arena_seats.json` + `crowd.glb`. Tant qu'un fichier manque, le stade sert de repli, recoloré (et néons de repli `render/ambience.ts`).
- Ambiance : neige (lac), bloom + néons de repli (néon), éclairage par arène (`ARENAS[i].lighting`).
- Effet de jeu : `world.mods` (`skaterGlide`, `skaterAccel`, `puckFriction`, `boardRestitution`, `boardBoost`). Lac : joueurs et palet glissent plus. Néon : bandes plus rebondissantes (+ petit coup de fouet au rebond).

## Poids du jeu

- Modèles (sauf crowd.glb) compressés avec meshopt : `npm run optimize:models` après un nouvel export Blender (ignore les fichiers déjà compressés). Les chargeurs (`render/models.ts`, `render/arenaGLB.ts`) ont le décodeur meshopt et lisent aussi les fichiers non compressés. crowd.glb ne doit pas être quantifié (ses géométries sont instanciées directement).
- Musiques et sons longs en AAC `.m4a` (afconvert, 192 kb/s stéréo pour les musiques, 96 kb/s mono pour la foule et le vent). Les durées décodées sont identiques aux WAV, les boucles restent sans trou. Les petits bruitages restent en WAV.
- `public/sounds/synth/` (sons de secours générés, non utilisés en jeu) a été déplacé dans `src/audio/gen/synth-output/` pour ne plus partir dans le build.
