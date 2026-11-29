# OFFICE MAYHEM — SuperEssence Studio

Jeu 3D d'infiltration et de comédie physique au bureau. Fais des bêtises sans te faire prendre par le directeur.
Moteur : **Godot 4.5.1** (GDScript typé, physique Jolt, rendu Forward+ / Vulkan). Plan technique : [`docs/PLAN.md`](docs/PLAN.md).

## Lancer le jeu

| Plateforme | Comment |
|---|---|
| Android | Installer `OfficeMayhem.apk` (Android 7+, arm64 ou armv7). Autoriser « sources inconnues ». |
| PC (Windows) | `OfficeMayhem.exe` |
| PC (Linux) | `./OfficeMayhem.x86_64` |
| Depuis les sources | `godot --path .` (Godot 4.5.1) |

Les binaires se reconstruisent avec les commandes de la section « Construire ».

## Commandes

**Téléphone (paysage)** — pouce gauche : joystick qui apparaît sous le doigt (pousser jusqu'au bord = courir) ·
pouce droit : glisser pour tourner la caméra (elle suit aussi automatiquement) · gros bouton **jaune** = l'action
affichée dessus (« Prendre », « S'asseoir »…), ◀ ▶ pour changer d'action, ou toucher directement une ligne de la liste ·
Lâcher / Lancer (« Sur Dylan » : visée auto sur la personne en face) / Se lever apparaissent seulement quand c'est utile · **Roulade**, **Plongeon**, Accroupi (bascule) · en haut : bandeau
**Mission** (touche-le pour la liste), **II** = pause, **BOUTIQUE** (jaune). Plusieurs doigts en même temps fonctionnent
(joystick + bouton), et un objet traîné loin se reprend (« Traîner », « Redresser la chaise » si elle est renversée).

**PC** — ZQSD/WASD (touches physiques, AZERTY ok) · souris = caméra · E ou clic = agir · F = action secondaire ·
Tab / molette = action suivante · Maj = courir · Ctrl = s'accroupir · Espace = roulade · X = plongeon · G = lâcher · clic droit = lancer (visé sur la personne en face) ·
1-4 = objets · R = déclencher le buzzer · O = objectifs · B = boutique · Échap = pause. Tout est reconfigurable (Paramètres).
Manette : stick gauche/droit, A agir, X secondaire, B lâcher.

## Ce qui est implémenté (et vérifié)

| Système | État | Vérification |
|---|---|---|
| **Grosse entreprise** : bureau 3D procédural de 11 zones et **72 postes** — l'open space de ton équipe + une **aile Sud** (Plateau Sud : Comptabilité, Service commercial, Informatique, 48 postes, panneaux de service suspendus) et une **cantine** (mange-debout, machine à café, micro-ondes, distributeur, fontaine), reliées par trois grands passages vitrés ; ~400 objets interactifs | ✅ | `company_test` (desks, chemins vers la salle de pause depuis chaque poste) |
| **55 collègues** : ton équipe (14) + **41 employés des autres services** (`data/staff.json`, généré par `tools/gen_staff.py`) qui ont leurs propres horaires : pas de réunion Synergie, déjeuner à la cantine, pause café au fond de l'aile Sud ; ils voient, rapportent et rigolent comme les autres. Le chef fait aussi sa ronde dans l'aile Sud | ✅ | `company_test`, journée simulée |
| **Animations débiles** (14 danses procédurales) : danse du poulet, robot, solo de guitare imaginaire, disco, headbang, hélicoptère (tout le corps tourne), éternuement de l'apocalypse, flamant rose, danse de la victoire (sauts), gros caprice, jazz hands, danse de la nouille, gorille, bâillement XXL — visages assortis | ✅ | `company_test` (chaque danse animée sans casser le squelette) |
| **Mouvements fluides et naturels** : chaque articulation suit un ressort amorti (les bras et la tête suivent avec un léger retard et un petit rebond, les jambes restent fermes pour que les pieds ne glissent pas) ; marche avec bassin qui tourne et se balance, épaules en contre-rotation, tête stable, poussée des orteils, coudes qui fléchissent en avant ; le corps penche dans les virages et à l'accélération ; au repos, transfert du poids d'une jambe à l'autre ; on parle avec les deux mains | ✅ | `tests/motion_shots.tscn` (captures + GIF), tous les tests |
| **Démarches selon le caractère** : normale, sautillante (stagiaire, naïf), frimeuse (opportuniste, commère), dandinante en pingouin (flemmard, costauds), raide (sérieux, balance), en douce, voûté, les mains devant (trouillard). En courant : le trouillard court en panique les bras en l'air, le pingouin bat des ailes, le sautillant lève les genoux | ✅ | captures |
| **Petites manies au repos** (12) : se gratter la tête, regarder sa montre, regarder autour, taper du pied, **se curer le nez** (en vérifiant que personne ne regarde), **se gratter les fesses**, **renifler son aisselle**, se craquer le dos, remonter sa ceinture, bras croisés, mains derrière la tête, bâiller — debout ou assis, le chef garde les plus dignes | ✅ | captures |
| **Bureau vivant — réactions** : sursaut (saute en l'air, même assis), double prise (« hein ?… QUOI ?! »), facepalm, « tope là » (claquement), poing levé de rage avec jurons de BD « #@!% », dodo la tête sur le clavier (« Zzz » et ronflements), danse gênante du couloir (les deux s'écartent… du même côté, deux fois) | ✅ | `life_test` (22 vérifs), GIF `docs/shots/reactions.gif` |
| **Collègues plus malins** : ils se saluent selon leurs relations (tope là entre amis, coucou ou hochement de tête, regard noir entre ennemis, les lèche-bottes saluent le chef) ; ceux qui traînent (discussion, balade, danse, téléphone) **repèrent le chef** — « Le chef ! » — et tout le groupe file à son poste en courant pour faire semblant de bosser ; ils discutent avec les gens **autour d'eux** et rejoignent les groupes déjà en train de papoter (en hochant la tête, en riant ou en se tapant le front) ; ils tournent la tête vers ce qui se passe (quelqu'un qui tombe — et ils rigolent —, qui court, qui danse) ; les maladroits trébuchent tout seuls ; au téléphone, on se lève et on fait les cent pas ; **après le déjeuner**, les flemmards s'endorment sur leur clavier et se réveillent en sursaut quand le chef approche (« Je ne dormais pas ! Je réfléchissais ! ») | ✅ | `life_test`, journée simulée |
| **Nouvelles actions** : **« Faire sursauter »** un collègue (par derrière, ou n'importe comment s'il dort) — il saute, lâche ce qu'il porte, les témoins rigolent, petite prime (plus grosse s'il dormait), mais c'est noté si on te voit ; **« Tope là ! »** — ça marche avec les copains, sinon on te laisse en plan (et tu te tapes le front) | ✅ | `life_test` |
| **« Faire le con »** : action toujours dispo (bouton jaune quand tu ne vises rien) qui enchaîne les danses (assis : celles du haut du corps). Les collègues qui voient rigolent, sont gênés ou **s'y mettent aussi** (c'est contagieux) ; 5 danseurs ensemble = **FLASH MOB** (+30 €). Petite prime si on rit et que le chef ne voit pas ; s'il voit : confiance −2. Les collègues ont aussi leurs **lubies** (ils dansent tout seuls, au poste ou debout) mais se dégonflent si le chef regarde | ✅ | `company_test` (rires, contagion, flash mob, chef qui voit) |
| Physique Jolt : chaises roulantes, piles de cartons qui s'écroulent, papiers glissants, tasses qui cassent, sons selon matériau et force | ✅ | test e2e (tour stable au repos, s'effondre si on la pousse, bruit « crash ») |
| Personnages 3D animés (procédural : marche calée sur la distance, assis, frappe, porter, accroupi, regard, 15 émotions, trébucher, chute, relevé) | ✅ | rendus + simulation (personne ne traverse le sol) |
| 14 collègues autonomes (11 archétypes, besoins, emploi du temps, réunions, déjeuner, relations, rumeurs, dénonciations, mensonges, complices, petites infractions) | ✅ | simulation headless d'une journée |
| Directeur IA : vision (cône + raycasts + attention progressive), audition atténuée par les murs, mémoire bornée et alibis, enquêtes, interrogatoires de témoins, inspections, 5 profils, pièges (manipulateur) | ✅ | tests unitaires + e2e (pris sur le fait → interrogatoire → sanction) |
| Témoignages sincères / partiels / mensongers, contradictions, fausses accusations réfutées par alibi | ✅ | tests unitaires |
| 30 missions + 3 défis (règles réelles côté autorité) | ✅ | contrôle statique des 30 ; 5 réussies en e2e |
| Deux boutiques — **Farces & Attrapes** (10 farces : klaxon, poil à gratter, faux cafard, boule puante, serpent en boîte, pistolet à eau, coussin péteur…) et **SuperAmazone** (gadgets) — accessibles depuis le menu principal et en jeu (bouton BOUTIQUE) ; chaque farce réussie rapporte une **prime** | ✅ | `farce_test` (22 vérifs) |
| Jauge **« Le chef »** (confiance du directeur 0-100 : monte si tu travailles, flattes, offres un café, dénonces à raison ; baisse si tu es pris, absent en réunion, suspect…) qui change la vitesse des soupçons, les interrogatoires et le salaire | ✅ | unitaires + e2e |
| IA réactives : « ! » / « ? » au-dessus des collègues qui voient/entendent, râlent si on les bouscule, si on prend leurs affaires, si on s'assoit sur leur chaise, si on court ou lance des objets près d'eux ; téléphones qui sonnent, clavier qui crépite | ✅ | simulation + tests |
| Économie, salaire, amendes, stock (poches pleines → stock) | ✅ | e2e |
| Missions sur un **post-it** (panneau manuscrit + vrai post-it collé sur l'écran de ton PC, « Lire le post-it ») | ✅ | captures |
| **Réunions** : tout le monde y va ; le chef alterne « parle à la table » / « écrit au tableau » (dos tourné = le moment de faire le con) ; 6 bêtises (grimaces, ronfler, pet buccal, boulette de papier, toupie sur la chaise, imiter le chef) ; 6 missions de réunion risquées mais bien payées (80 à 160 €), une proposée chaque jour | ✅ | `meeting_test` (15 vérifs) |
| **14 collègues dans ton équipe** (6 nouveaux : stagiaire, commère, flemmard…), 12 places en réunion | ✅ | tests |
| **Visite du PDG** (certains jours) : arrive par l'ascenseur, fait le tour escorté par le chef, s'assoit dans son fauteuil ; tout le monde fait semblant de bosser ; farce sur le PDG = +50 € mais gros risque ; 3 farces et il s'enfuit ; 3 missions bonus | ✅ | `pdg_test` (14 vérifs, tour complet) |
| Physique cartoon : salto sur peau de banane, envol quand on est percuté, étoiles autour de la tête, pousser une chaise **avec quelqu'un dessus** (éjecté s'il percute un mur), « se propulser en chaise », canard qui rebondit | ✅ | `physics_test` (12 vérifs) |
| **Bagarre de bureau** : pousser, pousser fort (vol plané), claque, croche-pied, roulade (renverse ceux qu'elle touche), plongeon (plaquage), objets lancés visés sur quelqu'un, « Tout balancer du bureau », « Shooter dedans » ; tout est vu, retenu et rapporté au chef | ✅ | `brawl_test` (16 vérifs) |
| Travail : 3 mini-tâches (mails, tampons, saisie), productivité, « faire semblant » détectable | ✅ | |
| 13 événements imprévus équilibrés | ✅ | tests unitaires |
| Sauvegarde locale versionnée (+ migration), paramètres, touches | ✅ | e2e |
| Intro SuperEssence Studio animée (mot qui rebondit, point qui tombe + anneau, reflet, « STUDIO » ; passable seulement après un premier visionnage ; version sans mouvement si « réduire les effets »), puis écran de chargement Office Mayhem (vraie barre de progression, phrases de lore, « Toucher pour jouer ») | ✅ | `tests/boot_shots.tscn` (captures) |
| Personnages **lisses** (tronc, membres, mains, chaussures et cheveux en surfaces continues générées par sections elliptiques, plus de blocs empilés), plantes à vraies feuilles arquées | ✅ | `tests/lineup.tscn` (captures) |
| Téléphone : interface dans la **zone sûre** (encoche, coins arrondis, barre de gestes), inventaire masqué quand il est vide | ✅ | captures 16:9, 19,5:9, 20:9 avec encoche simulée (`-- --safe=G,H,D,B`) |
| Écran de démarrage SuperEssence Studio, menu 3D, personnalisation, paramètres, crédits, tutoriel interactif | ✅ | captures |
| SFX de bureau (77) et **voix en charabia** (240 répliques, 10 voix × 8 émotions), musiques | ✅ | générés par `tools/gen_audio.py` |
| Multijoueur : **Internet sans serveur** (relais MQTT public, code de 4 lettres, liste des parties publiques), même Wi-Fi, serveur dédié / maître, salon, rôles, revanche | ✅ | `tools/relay_test.sh` (journée complète + revanche via un broker MQTT local), `tools/relay_ui_test.sh` (2 jeux passent par le vrai menu), `tools/mp_test.sh` |
| IA générative locale facultative (compatible Ollama) | ⚠️ partiel | code non bloquant ; pas testé avec un vrai modèle |

## La grosse entreprise et les danses débiles

![Aile Sud](docs/shots/company_south_wing.jpg)
![Danses débiles](docs/shots/company_silly_lineup.jpg)
![Flash mob](docs/shots/company_phone_dance.jpg)
![Démarches et manies](docs/shots/mouvements.gif)
![Réactions](docs/shots/reactions.gif)

## Rendu réaliste (Paramètres → Graphismes → Qualité)

| Niveau | Contenu |
|---|---|
| **Ultra (réaliste)** | Illumination globale temps réel **SDFGI** (la lumière rebondit sur les murs, la moquette teinte le plafond), ombres douces PCSS du soleil (4 cascades) et des spots du plafond, **TAA**, poussières qui flottent dans les rayons du soleil |
| **Haute** | Ciel physique, toit invisible qui bloque le soleil → le jour n'entre que par les fenêtres, **brouillard volumétrique** (rayons de lumière), réflexions **SSR** + sondes de réflexion par pièce, **SSIL** + SSAO, exposition automatique (adaptation de l'œil), flou de profondeur lointain, SMAA, bloom avec saleté d'objectif |
| Moyenne | SSAO, glow, sondes de réflexion, matériaux PBR, shaders verre / écran |
| Basse (mobile) | Comme avant (rendu Mobile, coût minimal) |

![Salle de réunion en Ultra](docs/shots/ultra_meeting.jpg)

Autres captures Ultra : `docs/shots/` (open space, bureau du chef, couloir, salle de pause, avant/après).

« Automatique » choisit Ultra sur carte graphique dédiée, Haute sur GPU intégré, Basse sur téléphone.

Shaders (`assets/shaders/`) : **verre** (Fresnel physique, réfraction de ce qui est derrière, teinte verte
rasante, traces de doigts, version dépolie), **écrans LCD** (grille de sous-pixels RGB qui s'estompe avec
la distance, perte de contraste selon l'angle, fuite du rétroéclairage, revêtement brillant qui reflète la
pièce), **post-process cinéma** (distorsion d'objectif, aberration chromatique, netteté adaptative type CAS,
étalonnage ombres froides / hautes lumières chaudes, vignettage, grain argentique). Désactivable :
« Effets caméra cinéma » et « Réduire les effets ».

Matériaux : textures PBR 1024 px générées (`tools/gen_pbr.py`) avec rugosité + occlusion (ORM) — moquette en
dalles, chêne / noyer, béton ciré, carrelage, peinture coquille d'œuf, dalles de plafond acoustiques, inox
brossé, cuir grainé, tissu tissé — micro-rugosité triplanaire sur les surfaces unies, **diffusion
sous-surfacique** de la peau, trame tissée sur les vêtements, ville extérieure avec perspective atmosphérique.

## Limites connues (honnêtement)

- **Godot 4.7.2 (dernière version) testé mais pas adopté** : le rendu et les 369 tests unitaires passent, mais la
  physique Jolt de 4.7 change de comportement (une chaise rangée sous un bureau reste coincée, le test de bout
  en bout devient instable, interrogatoires parfois ratés). Le projet reste donc en 4.5.1, où tout est vert ;
  le code de rendu fonctionne tel quel dans les deux versions.
- Rendu Ultra/Haute vérifié uniquement en rendu logiciel (pas sur vraie carte graphique) : les performances
  réelles restent à mesurer.

- **APK non testé sur un vrai téléphone** : il est signé (v2/v3) et le rendu « Mobile » a été vérifié sur PC,
  mais performances et confort tactile restent à valider sur appareil. Signé avec une clé de **debug**
  (pour le Play Store il faudra une clé de release).
- Les chutes utilisent une bascule physique contrôlée, pas un ragdoll complet.
- **Performances (v0.5)**, mesurées avec `tests/perf_probe.tscn` (55 collègues, qualité basse, sans rendu, sur PC) :
  temps CPU par image **8,7 → 4,0 ms** ; objets affichés **10 018 → 3 100** ; appels de dessin **1 037 → 723** ;
  triangles de la scène **2,55 M → 1,2 M** (+ niveaux de détail automatiques au loin). Comment : chaque personnage est
  un seul maillage animé par squelette (au lieu de ~70 morceaux), meubles/murs fusionnés par matériau et par carré de
  8 m, objets fusionnés, géométrie allégée en qualité basse, animation moins fréquente pour les personnages loin ou
  hors écran, appareils et portes moins sollicités. **Pas mesuré sur un vrai téléphone.** Si ça rame encore :
  Paramètres → Graphismes → Qualité « Basse » et Paramètres → Jeu → « Nombre de collègues » (14 = ton équipe seule).
  En ligne, les parties gardent 14 collègues (bande passante du relais).
- Multijoueur Internet testé avec un broker MQTT **local** (mêmes protocoles) : l'environnement de build ne peut
  pas joindre les relais publics, donc la connexion au relais public n'a pas pu être testée d'ici. Latence ≈ celle
  du relais (100–300 ms). La physique des objets est simulée par l'hôte, les autres interpolent. La reconnexion est implémentée mais n'a pas de test automatisé.
- Modèles 3D entièrement procéduraux (sites d'assets bloqués depuis l'environnement de build).
- Pas de version Web (ENet) ni iOS.

## Multijoueur — jouer en ligne

**Sur Internet, sans serveur à installer** : Jouer en ligne → « CRÉER UNE PARTIE » (le téléphone/PC qui crée
la partie l'héberge) → donner le code de 4 lettres aux amis → ils tapent le code dans « REJOINDRE AVEC LE
CODE » (ou choisissent la partie dans la liste des parties publiques). Le trafic passe par un relais MQTT
public et gratuit, chiffré (WebSocket TLS) : `broker.emqx.io`, puis `broker.hivemq.com`, puis
`test.mosquitto.org` si le premier ne répond pas (`src/net/relay_peer.gd`). Un autre relais peut être imposé
avec `--relay=wss://…` ou le paramètre `relay_url`.

**Même Wi-Fi / partage de connexion** : « Héberger ici », les autres tapent l'IP affichée chez l'hôte.

**Avancé — ton propre serveur** (VM avec ports UDP ouverts) :
```
godot --headless --path . -- --master --port=24680      # annuaire + codes, crée les salons (ports 24681+)
godot --headless --path . -- --server --port=24681       # ou un salon seul, sans annuaire
godot --headless --path . -- --server --relay=wss://broker.emqx.io:8084/mqtt --code=ABCD   # salon dédié via le relais
```
1 directeur humain + 1 à 8 employés ; si le directeur se déconnecte, l'IA prend le relais.

## Tests

```
tools/check.sh                                                   # compile tous les scripts
godot --headless --path . res://tests/run_tests.tscn             # 296 tests unitaires/statiques
godot --headless --path . res://tests/player_flow.tscn           # 26 vérifications de bout en bout
godot --headless --path . res://tests/farce_test.tscn            # les 6 nouvelles farces + primes
godot --headless --path . res://tests/touch_test.tscn            # vrais évènements tactiles multi-doigts
godot --headless --path . res://tests/meeting_test.tscn          # réunions, bêtises, missions de réunion
godot --headless --path . res://tests/pdg_test.tscn              # visite du PDG
godot --headless --path . res://tests/physics_test.tscn          # physique cartoon
godot --headless --path . res://tests/brawl_test.tscn            # pousser, claque, roulade, plongeon, lancer, balayer
godot --headless --path . res://tests/company_test.tscn          # aile Sud, 55 collègues, services, danses débiles, flash mob
godot --headless --path . res://tests/life_test.tscn             # saluts, tope là, danse du couloir, « le chef ! », sieste, sursaut
godot --headless --path . res://tests/sim_day.tscn -- --secs=300 --scale=4   # journée simulée
tools/mp_test.sh 170                                             # serveur + 3 clients bots
tools/master_test.sh                                             # serveur maître
```

## Construire

```
python3 tools/gen_audio.py && python3 tools/gen_textures.py && python3 tools/gen_pbr.py   # sons/voix/textures (numpy, Pillow, espeak-ng, sox)
godot --headless --path . --export-debug "Android" build/OfficeMayhem.apk
godot --headless --path . --export-release "Windows Desktop" build/OfficeMayhem.exe
```
(Android : templates d'export Godot 4.5.1 + `apksigner`/`zipalign` configurés dans les paramètres de l'éditeur.)

## Structure

`src/autoload` (données validées, paramètres, sauvegarde, audio, réseau) · `src/world` (bureau, meubles, objets,
appareils, portes) · `src/characters` · `src/player` · `src/ai` (perception, mémoire, soupçons, témoignages,
cerveaux) · `src/gameplay` (session autoritaire, missions, économie, événements, journée) · `src/ui` · `src/net` ·
`data/*.json` (personnages, objets, missions, événements, dialogues) · `tests/` · `tools/`.

Polices Lilita One, Fredoka & Patrick Hand : SIL Open Font License ; Permanent Marker : Apache 2.0 (`assets/fonts`, via Fontsource).
