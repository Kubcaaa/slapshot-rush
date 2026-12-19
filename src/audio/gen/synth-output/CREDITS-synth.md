# Crédits audio

Tous les sons de ce dossier sont **synthétisés de manière procédurale** par le script du projet
`src/audio/gen/generate-sounds.mjs` (Node.js pur, sans dépendance, sans échantillon externe) :
oscillateurs, bruit filtré (biquads), synthèse modale, enveloppes, saturation et réverbération.
Aucun enregistrement ni banque de sons tierce n'a été utilisé.

Ils sont placés sous licence **CC0 1.0 Universel** (domaine public) :
https://creativecommons.org/publicdomain/zero/1.0/deed.fr

Format : WAV PCM 16 bits, mono, 22 050 Hz. Le générateur est déterministe (PRNG à graine fixe).
Pour régénérer : depuis `_ui_audio_fx`, lancer `node src/audio/gen/generate-sounds.mjs`.

## Liste des fichiers

| Fichier | Description |
|---|---|
| shot_1.wav, shot_2.wav, shot_3.wav | Lancer frappé : claquement sec de crosse + coup sourd grave (3 variantes). |
| shot_charged.wav | Lancer frappé chargé, plus puissant, avec souffle du palet qui file. |
| pass_1.wav, pass_2.wav | Passe : petite frappe légère de la crosse sur le palet. |
| stick_1.wav, stick_2.wav | Choc de deux crosses (claquement de bois). |
| post_1.wav, post_2.wav | Palet sur le poteau : « ding » métallique aux partiels inharmoniques. |
| board_1.wav, board_2.wav, board_3.wav | Palet contre la bande : choc sourd et léger cliquetis de la vitre. |
| check_1.wav, check_2.wav | Mise en échec contre la bande : impact lourd, corps, vitre qui vibre. |
| check_light.wav | Léger coup d'épaule entre joueurs. |
| skate_1.wav, skate_2.wav, skate_3.wav | Foulée de patin : raclement de glace. |
| skate_stop.wav | Arrêt de hockey : gerbe de glace. |
| puck_ice.wav | Palet qui tombe et glisse doucement sur la glace. |
| faceoff_drop.wav | Palet lâché sur la glace à la mise au jeu (avec petits rebonds). |
| crowd_loop.wav | Ambiance de foule (murmure), boucle sans couture de 8 s. |
| crowd_cheer.wav | Clameur de la foule qui monte puis retombe (~4 s). |
| crowd_ooh.wav | « Oooh » de la foule sur une occasion manquée. |
| goal_horn.wav | Sirène de but de l'aréna : accord cuivré grave avec réverbération. |
| whistle.wav | Sifflet d'arbitre à roulette (trille). |
| buzzer_end.wav | Sirène de fin de période / de match. |
| countdown_beep.wav | Bip court pour les dernières secondes. |
| ui_move.wav | Interface : déplacement dans un menu. |
| ui_select.wav | Interface : validation. |
| ui_back.wav | Interface : retour. |
| powerup.wav | Bonus ramassé : arpège montant brillant. |
