# REM Montage

Page de montage pour les sons de REM, 98.4 FM. Elle transcrit une interview, propose des passages, règle le volume et réduit le bruit.

Le son reste sur l'appareil : rien n'est envoyé. La page fonctionne dans Chrome sur ordinateur. Sur téléphone, la coupe se fait à la main.

Le moteur (niveaux, silences, choix des passages) est écrit en Go, dans le dossier `source`. Les composants utilisés sont dans `LICENCES.txt`.

## Visuels

Le dossier `visuels` contient une seconde page : elle pose un texte sur une image selon la charte REM (bandeau bleu, ligne or, pastille de signature). Tout se fait sur l'appareil, l'image n'est envoyée nulle part. Couleurs, signature, formats et modèles se changent en haut de `visuels/visuels.js`.
