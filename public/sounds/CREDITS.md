# Crédits des sons — Slapshot Rush

Les bruitages du jeu mélangent de vrais enregistrements gratuits (OpenGameArt) et quelques sons
fabriqués par le projet. Les fichiers d'origine ont été découpés, mélangés, normalisés et convertis
en WAV mono 32 kHz par `src/audio/gen/build-real-sounds.mjs`.

**Attribution obligatoire (CC-BY 4.0)** : si le jeu est publié, ce texte doit rester visible
(écran de crédits, page itch.io, etc.) :

> Sons de foule : « Free Crowd Cheering Sounds » par Gregor Quendel, licence CC-BY 4.0
> (https://creativecommons.org/licenses/by/4.0/), modifiés (découpe, boucle, volume).
> https://opengameart.org/content/free-crowd-cheering-sounds

Toutes les autres sources sont en **CC0** (domaine public, aucune obligation ; on les crédite par politesse).

## Sources

| Pack | Auteur | Licence | Page |
|---|---|---|---|
| Free Crowd Cheering Sounds | Gregor Quendel | **CC-BY 4.0** | https://opengameart.org/content/free-crowd-cheering-sounds |
| 100 CC0 metal and wood SFX | rubberduck | CC0 | https://opengameart.org/content/100-cc0-metal-and-wood-sfx |
| 100 CC0 SFX | rubberduck | CC0 | https://opengameart.org/content/100-cc0-sfx |
| 37 hits/punches | Independent.nu | CC0 | https://opengameart.org/content/37-hitspunches |
| Impact | qubodup | CC0 | https://opengameart.org/content/impact |
| 31 pings and metal filing sounds | bart | CC0 | https://opengameart.org/content/31-pings-and-metal-filing-sounds |
| Scrapes | AntumDeluge | CC0 | https://opengameart.org/content/scrapes |
| Interface Sounds | Kenney (www.kenney.nl) | CC0 | https://opengameart.org/content/interface-sounds |
| Wind Whoosh Loop | SketchMan3 | CC0 | https://opengameart.org/content/wind-whoosh-loop |
| Sons synthétisés | ce projet (`src/audio/gen/generate-sounds.mjs`) | CC0 | — |

Licences vérifiées sur chaque page le 19/12/2026 (et dans les fichiers License.txt fournis par Kenney et AntumDeluge).

## Fichier par fichier

| Fichier | Origine |
|---|---|
| shot_1.wav | rubberduck (metal and wood) `wood_hit_02` + qubodup `ImpactWood` filtré (coup grave) |
| shot_2.wav | rubberduck (100 CC0 SFX) `hit_01` + qubodup `ImpactWood` filtré |
| shot_3.wav | rubberduck (metal and wood) `wood_hit_06` + qubodup `ImpactWood` filtré |
| shot_charged.wav | rubberduck `wood_misc_02` + `wood_hit_02` + qubodup `ImpactWood` filtré |
| pass_1.wav, pass_2.wav | rubberduck `wood_hit_04`, `wood_hit_03` |
| stick_1.wav, stick_2.wav | rubberduck `wood_misc_01`, `wood_misc_05` |
| post_1.wav | rubberduck `metal_hit_02` |
| post_2.wav | rubberduck `metal_hit_04` + bart « pings and scrapes » marqueur 11 |
| board_1.wav, board_3.wav | rubberduck (100 CC0 SFX) `slam_04`, `slam_05` |
| board_2.wav | rubberduck (metal and wood) `wood_slam_02` |
| check_1.wav | Independent.nu `hit37` + rubberduck `slam_02` |
| check_2.wav | Independent.nu `hit21` + rubberduck `wood_slam_02` |
| check_light.wav | Independent.nu `hit09` |
| skate_1/2/3.wav | AntumDeluge `scrape-4`, `scrape-7`, `scrape-8` (début) |
| skate_stop.wav | AntumDeluge `scrape-6` |
| faceoff_drop.wav | rubberduck `wood_hit_09` |
| crowd_loop.m4a | Gregor Quendel, « 10 - Ambience » (extrait mis en boucle) — **CC-BY 4.0** |
| crowd_cheer.m4a | Gregor Quendel, « 04 - Strong cheering - II - Short » (extrait) — **CC-BY 4.0** |
| crowd_ooh.m4a | Gregor Quendel, « 05 - Soft cheering - I » (extrait) — **CC-BY 4.0** |
| wind_loop.m4a | SketchMan3 « Wind Whoosh Loop » (mono 48 kHz), ambiance du Lac gelé |
| ui_move.wav, ui_select.wav, ui_back.wav | Kenney `select_002`, `confirmation_001`, `back_004` |
| goal_horn.m4a, whistle.wav, buzzer_end.wav, countdown_beep.wav, powerup.wav, puck_ice.wav | synthétisés par le projet (aucun enregistrement gratuit convenable trouvé) |

Les anciennes versions 100 % synthétisées de tous les sons sont gardées dans `public/sounds/synth/`
(voir `synth/CREDITS-synth.md`). Pour revenir à l'une d'elles, copier le fichier dans `public/sounds/`.
