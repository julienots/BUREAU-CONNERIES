# Mine Vive — fiche concept (Super Essence Studio)

**Pitch** : tu dessines un bonhomme sur papier, tu le prends en photo, l'appli le détoure, lui pose un squelette et le fait marcher, courir, sauter, danser ; tu l'exportes en GIF, en vidéo ou en planche d'animation pour un jeu.

| Boucle | Contenu |
|---|---|
| 30 s | Photo → détourage automatique → squelette posé tout seul → le perso marche. |
| 5 min | Ajuster les articulations au doigt, essayer les 6 animations et 3 décors, exporter un GIF. |
| 1 semaine | Une « troupe » de persos sauvegardés ; planches d'animation + JSON réutilisées dans les jeux du studio. |

- **Public / plateforme** : enfants, familles, l'équipe du studio. Android (APK), aussi jouable dans un navigateur.
- **Différence** : 100 % hors ligne, aucune IA en ligne, aucune photo envoyée sur internet ; export direct « prêt pour un jeu » (planche PNG + JSON avec animations, pivot aux pieds).
- **Direction artistique** : papier de cahier, traits de crayon, boutons en relief.
  Palette : papier `#F5ECD7`, graphite `#33313B`, crayon rouge `#E2543B`, vert d'eau `#2E9C8F`, ocre `#E9A23B`.
  Forme dominante : la mine de crayon arrondie. Mascotte : **Taillou**, un crayon trop court pour écrire.
  Polices : Fredoka (titres), Patrick Hand (texte).
- **Lore** : Mine Vive est la goutte où les traits ont de la mémoire. Tout ce qu'on dessine avec envie y garde un petit battement. Les Crayonnés dorment à plat dans les cahiers en attendant une lumière. Le flash du téléphone est cette lumière : il leur pose des os et les met debout. Taillou, trop court pour écrire, les accompagne pour leurs premiers pas.
- **Risques mobile** : photos de 12 Mpx (réduites à 1400 px avant traitement), ombres sur la feuille (normalisation de l'éclairage), mémoire WebGL (un seul maillage ~3000 triangles), enregistrement vidéo selon le WebView (WebM ou MP4 selon support).

## Références

| Référence | Ce qu'on étudie | Ce qu'on garde | Ce qu'on évite |
|---|---|---|---|
| Animated Drawings (Meta, démo de recherche) | Photo de dessin → squelette → animation | Le principe photo → squelette ajustable à la main | Traitement sur serveur, envoi des photos |
| Spine / DragonBones | Maillage + poids d'os, planches de sprites | Peau déformée par os, export planche + JSON | Interface d'outil pro trop dense |
| Toca Boca (applis créatives) | Lisibilité, gros boutons, zéro texte d'échec | Gros boutons en relief, retour sonore | Achats intégrés, pubs |
