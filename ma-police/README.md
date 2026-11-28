# Ma Police — Super Essence Studio

Ton écriture devient une police. Tu écris l'alphabet sur une feuille (chaque lettre **3 fois** : `aaa bbb ccc…`),
tu la prends en photo, et l'appli fabrique un fichier **.ttf** qui alterne tout seul entre tes 3 versions
de chaque lettre (on ne voit pas que c'est une police). Tout se fait sur le téléphone : aucun serveur, rien n'est envoyé.

## Lancer
Appli web installable (PWA), sans étape de compilation.
- En local : `python3 -m http.server 8000` dans ce dossier, puis ouvrir `http://localhost:8000`.
- Sur téléphone : héberger le dossier en HTTPS (GitHub Pages, Netlify…), ouvrir la page puis « Ajouter à l'écran d'accueil ».
  Après la première visite, l'appli marche hors ligne.

## APK Android (`android/`)
Coquille Java minimale : l'appli web est copiée dans les assets et servie dans une WebView sur une adresse locale
(`https://appassets.mapolice/`), sans accès Internet ni permission. Ajouts natifs : appareil photo (pleine résolution
via l'appli photo du téléphone), galerie, enregistrement dans Téléchargements › Ma Police (Android 10+), partage,
bouton retour qui suit les écrans. minSdk 24, targetSdk 34.
```
export ANDROID_HOME=/chemin/android-sdk          # platforms;android-35 + build-tools;35.0.0
export MP_KEYSTORE=/chemin/ma-police-release.jks MP_KEYSTORE_PASS=...   # clé de signature, jamais commitée
cd android && gradle assembleRelease            # → app/build/outputs/apk/release/app-release.apk
```
Garder la même clé pour toutes les versions : sinon Android refuse la mise à jour.

## Parcours
1. Intro Super Essence Studio → chargement (Gribou, la tache d'encre).
2. **Ta feuille (1/4)** : minuscules (obligatoire), majuscules, chiffres et signes (option). Le modèle à recopier est affiché.
3. **Cadre ta feuille (2/4)** : photo ou galerie, 4 coins à déplacer, rotation, réglage « encre pâle / fond sale ».
4. **Vérifie (3/4)** : une case par signe. On peut retirer une version ratée, en dessiner une au doigt,
   retirer un groupe ou insérer une case vide (toute la suite se décale).
5. **Ta police (4/4)** : nom, essai en direct, les 3 versions d'une lettre, épaisseur / inclinaison / espacement,
   téléchargement du .ttf, partage, image du texte.
6. **Mes polices** : tout est gardé sur le téléphone (IndexedDB), y compris une vérification pas finie.

## Comment ça marche (`js/`)
| Fichier | Rôle |
|---|---|
| `vision.js` | Seuil adaptatif, composantes connexes, points du i/j et accents recollés, lignes (feuille penchée tolérée), groupes de 3 |
| `trace.js` | Masque → courbes de niveau sous-pixel → simplification → contours TrueType lissés (quadratiques) |
| `fontbuilder.js` | Ligne de base et échelle par feuille, accents (é è à ç ê ï…) composés, variantes complétées si besoin, réglages |
| `ttf.js` | Écriture du .ttf sans bibliothèque (glyf, cmap, GSUB `calt` qui fait tourner v1 → v2 → v3, espace compris) |
| `store.js` | Sauvegarde IndexedDB en une transaction, version de format, repli en mémoire |
| `app.js` | Écrans, navigation (bouton retour du téléphone), son avec bouton muet, export |

## Tests
```
pip install fonttools uharfbuzz
node tests/ttf.test.js && python3 tests/check_font.py tests/out/test.ttf "ooo bbb"   # .ttf valide + rotation des variantes
node tests/e2e_vision.js     # 6 fausses feuilles (penchées, réglées, tailles variées) : nombre ET ordre des signes
node tests/e2e_app.js        # parcours complet en 360x640, 390x844, 412x915 + reprise après arrêt brutal
node tests/e2e_pont_android.js  # pont Android simulé : .ttf et image bien transmis
```
Les captures et polices produites vont dans `tests/out/` (ignoré par git).

## Limites connues
- Android ne permet pas d'installer une police dans tout le système sans astuce : le .ttf s'importe dans les applis
  de création qui acceptent les polices, ou s'installe sur ordinateur.
- Les 3 versions s'activent dans les logiciels qui gèrent les « variantes contextuelles » (navigateurs, logiciels de
  graphisme, Word avec l'option cochée). Ailleurs, seule la version 1 s'affiche.
- Testé sur des feuilles simulées, pas encore sur de vraies photos de téléphone : lumière, ombres et papier réglé
  sont les principaux risques.

## Crédits
Polices de l'interface : Fredoka, Nunito, Caveat (SIL Open Font License, via Fontsource). Logo Super Essence Studio : fichiers officiels du studio.
