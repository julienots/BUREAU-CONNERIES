# Mine Vive — Dessin → Perso animé (Super Essence Studio)

Tu dessines un bonhomme sur papier, tu le prends en photo : l'appli le détoure, lui pose un squelette
et le fait marcher, courir, sauter, danser, saluer. Export en **GIF**, en **vidéo** ou en **planche
d'animation PNG + JSON** prête pour les jeux du studio. Tout tourne sur le téléphone, hors ligne,
aucune photo n'est envoyée sur internet.

Fiche concept et références : [`FICHE.md`](FICHE.md).

## Parcours
1. Intro Super Essence Studio (2,4 s, passable au toucher après le 1er visionnage) puis chargement Mine Vive.
2. **Prendre en photo** / **Choisir une image** / **Essayer avec un dessin d'exemple**.
3. **Détourage** : les traits trouvés sont en rouge ; curseur de sensibilité si un bout manque.
4. **Squelette** : 16 articulations posées automatiquement, à corriger au doigt ; « Replacer tout seul ».
5. **Animation** : Repos, Marche, Course, Saut, Danse, Coucou, Victoire · décors Cahier, Prairie, Nuit, Transparent · bouton Sens (miroir).
6. **Exporter** : GIF 320 px (15 i/s), vidéo 720 px ~4 s (MP4 ou WebM selon le téléphone), planche (cases 64/128/256 px, une ligne par animation, 12 i/s).
   Fichiers dans `Téléchargements/MineVive`, bouton **Partager**.
7. Les persos sont gardés dans **Ma troupe** (IndexedDB, format versionné).

## Planche pour un jeu
`<nom>-planche.png` + `<nom>-planche.json` : `meta.frameWidth/frameHeight/fps`, `meta.pivot` (pieds, en fraction de case),
`animations.<id> = {row, frames, fps, loop, names}` et `frames` au format « hash » de TexturePacker
(Phaser : `this.load.atlas(...)` ; Godot : `SpriteFrames` avec une région par case).

## Technique
- `web/` : l'appli (HTML/JS sans dépendance). `segment.js` détourage (papier estimé par zones, fermeture, plus grande forme, trous bouchés) ;
  `rig.js` squelette auto (axe du corps, cou, entrejambe, membres par distance géodésique), maillage en grille, poids géodésiques, skinning ;
  `anims.js` animations ; `render.js` WebGL + décors ; `gif.js` encodeur GIF ; `exporter.js` exports.
- `android/` : coquille WebView (Java), écran de lancement système noir, appareil photo / galerie, enregistrement MediaStore, partage FileProvider.

## Construire
```bash
cd android && echo "sdk.dir=/chemin/android-sdk" > local.properties
gradle assembleRelease      # -> app/build/outputs/apk/release/app-release.apk
```
Signature : `android/keystore.properties` + `.jks` (non versionnés). Sans eux, l'APK est signé avec la clé de debug.

## Tests
`NODE_PATH=$(npm root -g) node tests/e2e.js <dossier>` : parcours complet dans Chromium à 360x640, 390x844, 412x915
(captures, exports GIF/planche/vidéo, persistance après rechargement, erreurs console).
