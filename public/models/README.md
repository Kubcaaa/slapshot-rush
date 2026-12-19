# Modèles 3D (Slapshot Rush)

Sources Blender : `assets-src/` (`hockey_player.blend`, `hockey_goalie.blend`, `hockey_rink.blend`, scripts Python dans `assets-src/scripts/`).
Base humanoïde : Quaternius « Universal Base Characters » (CC0), voir `assets-src/base/License_Standard.txt`.

## Conventions

- **Échelle : 1 unité = 1 mètre.** Le joueur mesure environ 1,86 m avec patins et casque.
- **Sol / glace : y = 0** (le bas des lames de patin touche y = 0).
- **Orientation : le personnage regarde vers +Z** (axes glTF / Three.js, Y vers le haut). Son côté gauche est en +X.
- Animations **sur place** (pas de déplacement de la racine) : le code déplace l'objet.
- 30 images/s dans Blender, les durées ci-dessous sont en secondes.

## player.glb

Un seul squelette (`Armature`, os racine `root`), deux maillages skinnés :

| Maillage | Contenu |
| --- | --- |
| `Player` | corps, maillot, culotte, bas, gants, patins, casque, visière (≈ 27 500 triangles) |
| `Stick` | la crosse (≈ 500 triangles), attachée à l'os `stick` |

La crosse a son propre os `stick` (talon de la lame à la tête de l'os). Pour un joueur sans crosse, cacher le maillage `Stick`.
Main basse = main droite (`hand_r`), lame du côté droit du joueur.

### Animations

| Nom | Durée | Boucle | Moment clé |
| --- | --- | --- | --- |
| `Idle` | 1,60 s | oui | posture prête, respiration |
| `Skate` | 0,80 s | oui | une foulée gauche + droite (régler `timeScale` selon la vitesse) |
| `Shoot` | 1,07 s | non | **impact du palet à 0,47 s** (lancer frappé) |
| `Pass` | 0,67 s | non | **départ de la passe à 0,27 s** |
| `Check` | 0,80 s | non | **impact de la mise en échec à 0,30 s** |
| `Fall` | 1,00 s | non | chute sur le dos, finit allongé (enchaîner `GetUp`) |
| `GetUp` | 1,00 s | non | du sol à la posture prête |
| `Celebrate` | 1,60 s | oui | crosse levée, poing qui pompe, petits sauts |

Pour les animations non bouclées : `action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true;`

### Couleurs d'équipe

Les matériaux suivants sont faits pour être recolorés par équipe (couleur de base unie, sans texture) :

| Matériau | Où | Couleur par défaut |
| --- | --- | --- |
| `TeamPrimary` | maillot, bas, gants, bande de la crosse | rouge `#d22d2d` |
| `TeamSecondary` | épaules, rayures, poignets de gants, oreillettes | blanc cassé `#f4f1ea` |
| `TeamAccent` | casque, fines rayures, col | bleu nuit `#1d2a5c` |

Les autres (`Pants`, `SkateBoot`, `SkateBlade`, `Visor`, peau…) restent fixes.
Cloner les matériaux par équipe pour ne pas recolorer tout le monde :

```ts
const teamMats = new Map<string, THREE.MeshStandardMaterial>();
model.traverse((o) => {
  if (!(o as THREE.Mesh).isMesh) return;
  const mesh = o as THREE.Mesh;
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const out = mats.map((m) => {
    const key = { TeamPrimary: team.primary, TeamSecondary: team.secondary, TeamAccent: team.accent }[m.name];
    if (!key) return m;
    if (!teamMats.has(m.name)) {
      const c = (m as THREE.MeshStandardMaterial).clone();
      c.color.set(key);
      teamMats.set(m.name, c);
    }
    return teamMats.get(m.name)!;
  });
  mesh.material = Array.isArray(mesh.material) ? out : out[0];
});
```

Cloner le personnage avec `SkeletonUtils.clone()` (three/addons/utils/SkeletonUtils.js), pas `Object3D.clone()`.

La visière utilise un matériau transparent (`Visor`, alpha 0,35).

## goalie.glb

Source : `assets-src/hockey_goalie.blend`. Même squelette et mêmes conventions que `player.glb` (≈ 29 300 triangles au total).

| Maillage | Contenu |
| --- | --- |
| `Goalie` | corps, maillot, jambières, bouclier (main droite), mitaine (main gauche), masque avec grille |
| `Stick` | crosse de gardien à palette, attachée à l'os `stick` (tenue main droite) |

Mêmes matériaux d'équipe que le joueur (`TeamPrimary`, `TeamSecondary`, `TeamAccent`, même code de recoloration). Les jambières sont en `TeamSecondary` avec des bandes `TeamPrimary`. La grille du masque utilise le matériau fixe `Cage`.

| Nom | Durée | Boucle | Moment clé |
| --- | --- | --- | --- |
| `Idle` | 1,60 s | oui | position de base, accroupi, crosse au sol |
| `Shuffle` | 0,80 s | oui | petits pas latéraux sur place (le code déplace le gardien le long de la ligne de but) |
| `Butterfly` | 1,20 s | non | **genoux au sol à 0,17 s**, reste en bas puis se relève vers 1,2 s |
| `SaveGlove` | 0,80 s | non | arrêt mitaine côté gauche, **bras tendu de 0,20 à 0,47 s** |
| `SaveBlocker` | 0,80 s | non | arrêt bouclier côté droit, **bras tendu de 0,20 à 0,47 s** |
| `Celebrate` | 1,60 s | oui | bras levés après une victoire |

## arena.glb (patinoire)

Source : `assets-src/hockey_rink.blend`, construite par `assets-src/scripts/rink.py` (textures : `scripts/textures.py`, polices OFL dans `assets-src/fonts/`).
Dimensions identiques à `RINK` dans `src/core/constants.ts` : glace 40 × 20 m, coins de 6 m, buts à x = ±16,5, lignes bleues à x = ±5,5, bandes de 1,10 m, vitres de 1,60 m. Centre de la glace = origine, glace à y = 0. Les bancs sont côté **z négatif** (haut de l'écran), comme dans `arena.ts`. Environ 35 500 triangles, 2,5 Mo.

| Objet | Contenu |
| --- | --- |
| `Ice` | glace texturée (lignes, cercles, enclaves, logo central, 2 pubs dans la glace) |
| `Boards` | bandes (plinthe jaune, panneau blanc, main courante bleue, face extérieure) |
| `BoardAds` | panneaux pubs sur les bandes (8 marques fictives, atlas `Ads`) |
| `Glass_Near`, `GlassPosts_Near` | vitres et montants du côté caméra (z > 0) : à cacher ou rendre plus transparents si elles gênent |
| `Glass_Far`, `GlassPosts_Far` | vitres et montants du côté des bancs (ouvertes devant les bancs) |
| `Goal_L`, `Goal_R` | buts complets (cadre rouge, base blanche, filet en texture alpha). Origine = milieu de la ligne de but, pratique pour secouer le filet |
| `Bench_Home` (x < 0), `Bench_Away` (x > 0) | bancs avec 7 joueurs assis chacun |
| `Stands`, `Seats`, `StandFront`, `Walkway`, `Floor`, `Banners` | gradins, sièges, muret, allée, sol, bannières pubs sur le mur du fond |

Matériaux à recolorer par équipe : `BenchHome` et `BenchAway` (dossiers des bancs et maillots des joueurs assis). Le reste est fixe.
Le filet (`Net`) est en alpha blend, le mettre en `alphaTest = 0.5` si le tri de transparence pose problème.

## crowd.glb + arena_seats.json (foule)

Spectateurs à instancier (`THREE.InstancedMesh`), un maillage par partie, tous centrés sur le point d'assise et tournés vers +Z :

| Maillage | Rôle | Triangles |
| --- | --- | --- |
| `Fan_Body_Sit` / `Fan_Body_Cheer` / `Fan_Body_Clap` | torse et bras dans 3 poses (assis, bras levés, applaudit) | 268 |
| `Fan_Head` | tête | 172 |
| `Fan_Hair` ou `Fan_Hat` | cheveux courts ou tuque à pompon | 82 / 106 |
| `Fan_Legs` | jambes (pantalon foncé) | 132 |

Les matériaux `FanShirt`, `FanSkin` et `FanHair` sont blancs : la couleur vient de `setColorAt` (maillot, peau, cheveux). Un spectateur ≈ 650 triangles, donc environ 1,3 million pour 2 000 fans : baisser le taux de remplissage sur mobile.

`arena_seats.json` contient les 2 638 places : `seats: [[x, y, z, yaw, rang], ...]` en coordonnées Three.js, `y` = hauteur de l'assise, `yaw` = `rotation.y` qui tourne le fan vers la glace.
Pour animer : une matrice par fan, la pose choisie reçoit la matrice et les autres une matrice d'échelle 0, plus un petit rebond en y. Plus l'excitation monte, plus il y a de fans en `Cheer` et de sauts.
Exemple complet et testé : `assets-src/viewer/arena.html` (servir `hockey/` avec `python3 -m http.server`, puis ouvrir `/assets-src/viewer/arena.html`).

## Arènes alternatives : arena_lake.glb ('lake') et arena_neon.glb ('neon')

Sources : `assets-src/hockey_rink_lake.blend` et `assets-src/hockey_rink_neon.blend`, construites par `assets-src/scripts/arenas.py` (`build_lake()`, `build_neon()`, qui réutilisent les briques de `rink.py`). Mêmes dimensions de jeu et même repère que `arena.glb` (glace 40 × 20 m, buts à x = ±16,5, bancs côté z négatif). Mêmes noms clés : `Ice` (objet et matériau), `Goal_L`, `Goal_R`, `Bench_Home`, `Bench_Away`, matériaux `Net`, `BenchHome`, `BenchAway`.

### arena_lake.glb : lac gelé de montagne (≈ 58 700 triangles, 3,5 Mo)

Patinoire en plein air sur un lac gelé, de jour.

| Objet | Contenu |
| --- | --- |
| `Ice` | glace naturelle (fissures, bulles, poudreuse le long des bandes), lignes peintes délavées, logo montagne |
| `Lake`, `Snow` | glace du lac autour (texture répétée) et neige des berges qui remonte en collines |
| `Boards`, `BoardPosts`, `BoardSnow`, `Snowbanks` | bandes en planches (hauteur visuelle 0,8 m, la collision du jeu reste à 1,10 m), poteaux, neige sur le dessus, congères contre l'extérieur |
| `Goal_L`, `Goal_R`, `Bench_Home`, `Bench_Away` | comme le stade (bancs en bois) |
| `Trees`, `Mountains`, `Sky` | 180 sapins enneigés, montagnes à 140–190 m, dôme de ciel (rayon 320 m, émissif : prévoir `camera.far` ≥ 700 ou cacher `Sky` et utiliser `scene.background`) |
| `Cabin`, `LightPoles`, `LightWires`, `LightBulbs`, `Fire` | chalet aux fenêtres éclairées, guirlandes d'ampoules colorées (4 matériaux émissifs `Bulb*`, à faire clignoter si on veut), deux braseros (`Flame` émissif, à faire vaciller) |
| `Stands` | petits gradins en bois (2 côté caméra, 1 derrière chaque but, 1 entre les bancs) |
| `FishingHuts`, `Snowmen`, `Sleds`, `Pennants`, `StickRack`, `Sign`, `SignText` | décor proche, surtout derrière les bancs et derrière les buts (là où la caméra regarde) : 5 cabanes de pêche colorées, 6 bonshommes de neige, luges et 2 motoneiges, guirlande de fanions, râtelier de crosses, panneau « LAC GIVRÉ » |
| `Campfire`, `CampfireFlame`, `Trail`, `Lanterns` | feu de camp avec bûches (`Flame` émissif, à faire vaciller), sentiers damés bordés de lanternes (`LanternWarm` émissif) |
| `Rocks`, `Drifts`, `TreesNear`, `FarChalets` | rochers enneigés, congères sur le lac, petits sapins proches, chalets éclairés sur l'autre rive |

Pas de vitres. Le jeu charge le lac sans foule ; si on veut quelques spectateurs emmitouflés, `arena_lake_seats.json` donne 215 places au même format que `arena_seats.json` (utiliser surtout `Fan_Hat`).
Neige qui tombe : sprite `public/models/snowflake.png` (64 px, rond doux) pour des `THREE.Points` côté FX.

### arena_neon.glb : arène néon (≈ 39 200 triangles, 3,6 Mo)

Même structure que le stade (mêmes gradins, donc **même `arena_seats.json` et même `crowd.glb`**), en version sombre et lumineuse :

| Objet | Contenu |
| --- | --- |
| `Ice` | glace presque noire et brillante, lignes cyan et magenta + logo néon : texture de base + carte d'émission (`emissiveMap`) |
| `Boards` | bandes métal sombre, plinthe LED magenta (`LedMagenta`), main courante LED cyan (`LedCyan`) |
| `BoardAds`, `Banners` | écrans pubs néon (atlas `ads_neon.jpg` en base et en émission, matériau `AdsNeon`) |
| `Glass_Near/Far`, `GlassPosts_Near/Far` | vitres violettes, montants lumineux cyan (`PostCyan`) |
| `Goal_L`, `Goal_R` | cadre magenta émissif (`GoalNeon`), base cyan (`GoalBaseCyan`), filet `Net` |
| `LedStrips` | bandes LED au nez de chaque rangée (cyan / magenta / violet), anneau en haut du mur, deux lignes lumineuses au sol autour des bandes |
| `LightColumns` | quatre colonnes jaunes aux coins |
| `Stands`, `Seats`, `StandFront`, `Walkway`, `Floor`, `Bench_*` | tribunes sombres, sol en grille lumineuse (`NeonGrid`) |

Les intensités d'émission sont fortes (2 à 4, via `KHR_materials_emissive_strength`) pour le bloom. Si une couleur sature en blanc, baisser `material.emissiveIntensity` sur les matériaux `Led*`, `PostCyan`, `GoalNeon`, `Strip*`, `RimCyan`.
