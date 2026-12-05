# Primévale — Le Monde d'avant

*Add-on Minecraft Bedrock · Super Essence Studio · version 1.17.0 · Bedrock 1.26.50 ou plus récent (testé pour 1.26.6x)*

![Emblème](docs/embleme.png)

> L'ambre ne garde pas que des insectes. Il garde le souvenir d'un monde.
> La pierre d'écho se souvient du chemin vers Primévale, une terre figée avant les premiers hommes.
> Son gardien, Gorvath, le Tyran de cendre, dort dans le grand volcan.

**Fichier à installer : [`dist/Primevale.mcaddon`](dist/Primevale.mcaddon)** (6,8 Mo, dont 5,5 Mo de musique)

## Installation

> **Mise à jour depuis une ancienne version** : Minecraft ne remplace un pack que si son numéro de version change.
> Les versions envoyées avant la 1.5.0 portaient toutes le numéro 1.0.0. Avant d'installer celle-ci, supprime l'ancienne
> (Paramètres → Stockage → Packs de ressources et Packs de comportement → « Primévale » → Supprimer).
> À la connexion, le chat doit afficher **« ✦ Primévale 1.17.0 actif — blocs 56/56 »** (en vert si tout est chargé, en rouge sinon).

1. Ouvre `Primevale.mcaddon` sur ton appareil (double-clic sur PC, « Ouvrir avec Minecraft » sur téléphone).
2. Crée un **nouveau monde** et active le pack de comportement **Primévale**. Le pack de ressources s'ajoute tout seul.
3. Joue. À la première connexion : intro Super Essence Studio, titre Primévale, puis un **Codex** dans l'inventaire.

Le Codex s'ouvre en tenant le livre ou avec la commande `/pv:codex` (sans triche).

Les nouveaux biomes et minerais n'apparaissent que dans les zones **jamais explorées**. Utilise un nouveau monde, ou va loin dans un monde existant.

## Contenu

| Catégorie | Nombre | Détail |
|---|---|---|
| Créatures | 40 | 19 créatures, 3 espèces d'oiseaux qui volent en groupe, 2 boss, toutes avec leurs bruits |
| Rangement | 4 | Réserve personnelle de 9 cases payantes et 3 sacs à dos (9, 18 et 27 cases) |
| Blocs | 40 | Minerais, blocs de stockage, terrain, bois, plantes, portail, cuve, station, enclume runique, liquides |
| Objets | 122 | Matériaux, 25 outils, 10 marteaux, 3 armes primitives, 32 pièces d'armure, 10 runes, nourriture, œufs, objets spéciaux |
| Enchantements | 9 | Runes gravées à l'enclume runique (sur nos objets et sur les objets vanilla) |
| Recettes | 122 | Établi, fourneau, haut fourneau, fumoir, feu de camp, table de forge |
| Biomes | 4 + 6 | 3 dans le monde normal, 1 dans le Nether, 6 dans Primévale |
| Dimensions | 2 | Primévale (le monde d'avant) et le monde des Géants, chacune avec son portail |
| Liquides | 2 | Sève d'ambre et goudron |

![Les 40 créatures en rendu 3D texturé](docs/creatures_hd.png)

**Modèles détaillés** (depuis la 1.17) :
- **Corps et membres :** poitrail et hanches, cou, crâne et museau, **mâchoire articulée avec dents** pour les prédateurs, oreilles, **pattes en deux parties** (cuisse et jambe) avec sabots ou griffes, queue en 3 ou 4 segments, ailes repliables en deux parties.
- **Textures 4 fois plus fines :** éclairage du dessus, ventre plus clair, ombres aux arêtes, rayures, taches, écailles et fourrure, **yeux avec iris, pupille et reflet** (pupille en fente chez les reptiles), narines et bouche.
- **Animations :** les genoux plient en marchant, la queue et le cou ondulent segment par segment, la mâchoire s'ouvre, le corps respire, les ailes battent en deux temps.
- Les textures sont limitées à 1024 pixels et compressées, pour ménager la mémoire des téléphones.

![Animations calculées à partir des fichiers du pack](docs/animations.gif)

### Minerais

| Minerai | Où | Donne |
|---|---|---|
| Sanguinite (+ variante des abysses) | Monde normal, y −56 à 24 | Sanguinite brute → lingot au four |
| Orvane (+ variante des abysses) | Monde normal, y −40 à 48 | Éclat d'orvane |
| Astrite | Montagnes du monde normal, y 70+ | Astrite (sert au briquet) |
| Fossiles | Sous terre partout | Fragments de fossile |
| Brasite | Nether | Brasite brute → lingot |
| Cendrium | Nether | Cendrium |
| Ambre primordial | Primévale | Ambre |
| Ossidrite | Primévale | Ossidrite brute → lingot |
| Néantite | L'End, dans la pierre de l'End | Néantite : 4 néantites + 1 perle de l'Ender = 2 **Perles de rappel** (te ramènent à ton lit) |
| **Éclipsium** (minerai ultime) | Tout au fond du monde normal (y −63 à −56, très rare) et cœur de Primévale (y 2 à 10) | Fragments. Il faut une pioche ou un marteau de niveau netherite. Il brille, et gronde comme l'orage quand on le casse. 4 fragments, 4 lingots d'ossidrite et 1 ambre donnent 1 lingot |

### Armures (bonus quand on porte les 4 pièces)

| Set | Bonus |
|---|---|
| Bois (planches, n'importe quelle essence) | Léger : Vitesse I. Protection faible, pour bien débuter |
| Sanguinite | +2 cœurs, Force la nuit |
| Orvane | Respiration aquatique et Vitesse |
| Brasite | Immunité au feu, brûle les attaquants |
| Ossidrite | Résistance et Célérité |
| Écailles (Cornebrume) | Saut et Vitesse dans Primévale |
| Fourrure (Laineux) | Insensible au goudron, au froid et à la lenteur |
| Tyran (crocs de Gorvath) | Régénération, Force, feu, brûle les attaquants |
| **Éclipsium** | Force II, Résistance II, super saut, vision nocturne, immunité au feu. L'épée et le marteau en éclipsium appellent la foudre (20 %) |

Il existe aussi des outils en sanguinite, orvane, brasite, ossidrite et éclipsium (épée, pioche, hache, pelle, houe). Les outils en brasite enflamment leurs cibles. Le nom des objets prend la couleur de leur rareté.

### Marteaux (3×3, 4×4 et 5×5)

Le marteau mine toute une zone face à toi. Accroupis-toi pour ne miner qu'un bloc. Recette : 5 matériaux et 2 bâtons, en T. Le nom du marteau indique sa taille.

| Rareté | Marteaux | Zone |
|---|---|---|
| Commun | Pierre, fer | 3×3 |
| Peu commun | Or, sanguinite | 3×3 |
| Rare | Diamant, orvane, brasite | **4×4** |
| Épique | Netherite (amélioration du marteau de diamant à la table de forge), ossidrite | **5×5** |
| Mythique | Éclipsium (avec reflet d'enchantement, appelle la foudre) | **5×5 sur 3 blocs de profondeur** |

### Enchantements runiques

1. Fabrique une **rune vierge** : 4 ardoises des abysses polies et 1 orvane, ce qui en donne 2.
2. Fabrique la **rune** : rune vierge + l'ingrédient du tableau.
3. Fabrique l'**enclume runique** : 2 astrites, 1 orvane et 1 enclume.
4. Tiens l'objet, garde la rune sur toi et clique sur l'enclume. Chaque niveau coûte 3 niveaux d'XP.

L'enchantement s'affiche sous le nom de l'objet. Ça marche aussi sur les objets vanilla.

| Rune | Sur | Effet | Ingrédient |
|---|---|---|---|
| Vampirisme I-III | Armes | Rend de la vie (35 % des coups) | Œil d'araignée fermenté |
| Foudre I-II | Armes | Foudre sur la cible (10 % par niveau) | Paratonnerre |
| Givre I-II | Armes | Ralentit la cible | Glace bleue |
| Fonte | Outils | Fond directement minerais, sable, pierre et bûches | Haut fourneau |
| Magnétisme | Outils | Les objets minés arrivent sur toi | Boussole |
| Prospecteur I-III | Outils | +15 % de minerai par niveau | Astrite |
| Vigueur I-II | Plastron | Cœurs supplémentaires | Pomme dorée |
| Plume | Bottes | Aucun dégât de chute | Plume de Ptéronce |
| Vision | Casque | Vision nocturne | Carotte dorée |

### Le monde des Géants (2e dimension)

C'est un monde parallèle où **tout est immense** et où tu as l'air minuscule.

![Le monde des Géants](docs/geant.png)

- **Portail** : un cadre en **briques de lierre**, allumé avec le même briquet d'ambre. Recette : 8 pierres taillées moussues autour d'1 poudre d'os, ce qui donne 8 briques.
- **Décor** : brins d'herbe de 10 à 22 blocs, fleurs géantes de 25 à 40 blocs avec un cœur de pollen lumineux, trèfles, champignons géants, cailloux énormes, gouttes de rosée, et arbres colossaux de 60 à 85 blocs avec racines, branches et glands. On y trouve trois ambiances : prairie, jardin fleuri et sous-bois à champignons.
- **Fourmilières** : grands dômes de terre avec une entrée, de l'or brut et un cœur de pollen.
- **Créatures à l'échelle du décor** (avec le **ver de terre géant** et le rare **scarabée doré**, qui lâche de l'or) :

| Créature | Comportement |
|---|---|
| Fourmi géante | Neutre |
| Coccinelle géante | Se monte une fois dressée avec du pollen doré |
| Escargot géant | 2 places sur sa coquille, dressé avec des tranches de pastèque |
| Abeille titanesque | Neutre, vole au-dessus des fleurs |
| Araignée colossale | Hostile, surtout la nuit |

- **Ressources** : pollen doré (il donne de la poudre lumineuse) et gouttes de rosée (à boire : régénération et respiration aquatique).

**Pourquoi y aller : des trésors qu'on ne trouve que là-bas**

| Trésor | Où | Utilité |
|---|---|---|
| **Pépites géantes** | Boules de 2 à 4 blocs de rayon posées au sol | Blocs de **fer brut**, de **cuivre brut** ou d'**or brut** (9 minerais chacun), parfois avec un **cœur de diamant**. C'est une mine à ciel ouvert |
| **Miel titanesque** | Laissé par l'abeille titanesque | La meilleure nourriture de l'add-on : 12 points de faim, Régénération II, Absorption II (2 min), Célérité |
| **Engrais géant** | 1 pollen doré + 2 poudres d'os = 4 | Fait mûrir d'un coup toutes les cultures à 3 blocs (blé, carottes, pommes de terre, betteraves, baies, verrues du Nether…). Fait pousser herbe et fleurs |
| **Planeur de coccinelle** | 3 élytres de coccinelle, 2 bâtons et 1 ficelle | Tiens-le en main en tombant : tu planes et tu avances. Idéal depuis une fleur ou un arbre géant |

Bedrock ne permet pas de rapetisser le joueur sans modifier le fichier du joueur de Minecraft, ce qui casserait d'autres add-ons. L'effet « tu es petit » vient donc de l'échelle du décor et des créatures.

### Îles volantes (monde normal)

Des îles flottent dans le ciel, entre les hauteurs 165 et 215. Il y a 6 variantes, de 13 à 29 blocs de large :
- de l'herbe et des fleurs, des chênes ou des lanterniers ;
- une **cascade** qui tombe dans le vide sur certaines îles ;
- du fer, du charbon, parfois du diamant, et surtout la **célestine**, un minerai bleu qu'on ne trouve que là-haut (une partie se voit sous l'île) ;
- un **coffre au trésor**, dont le contenu change selon l'île : célestine, diamants, pommes dorées, runes, ailes célestes, boussole des mondes…

Les **raies célestes** planent autour des joueurs qui montent au-dessus de la hauteur 110. Dressées avec de la célestine, elles deviennent des montures volantes.

![Île volante et ruine du Nether](docs/ile_ruine.png)

| Objet | Recette | Effet |
|---|---|---|
| **Ailes célestes** | 5 célestines + 1 planeur de coccinelle | Vol plané rapide. Regarde vers le haut pour reprendre de l'altitude |
| **Boussole des mondes** | 4 célestines + 1 boussole | Indique la distance et la direction de ton lit et des portails que tu as pris |

### Le Nether renouvelé

- **Ruines de basalte** : colonnes de basalte et de pierre noire dorée, avec un coffre (lingots de brasite, éclats de braise, or, débris de netherite, élixirs…).
- **Cristaux de braise** lumineux sur le sol, qui donnent des éclats de braise.
- **Golem de magma** (hostile, lâche des cœurs de magma) et **chauve-souris de cendre**.
- **Bottes de braise** (2 éclats de braise + 2 lingots de brasite) : tu marches sur la lave, qui se refroidit en basalte sous tes pieds puis redevient de la lave derrière toi. Résistance au feu tant que tu les portes.

### Réserve personnelle (9 cases en plus)

Bedrock ne permet pas d'agrandir le vrai inventaire du joueur. La réserve s'en approche le plus :

- **Bourse de réserve** : 1 ficelle, 4 cuirs et 1 lingot de fer.
- **Ouvrir** : utilise la bourse. Une bourse flotte devant toi, touche-la pour ouvrir ses cases. Utilise la bourse une deuxième fois pour la refermer. Elle se referme aussi toute seule si tu t'éloignes.
- **Acheter des cases** : accroupis-toi et utilise la bourse. Chaque case coûte **10 lingots de fer**, il y en a 9 au maximum.
- **Sauvegarde** : le contenu est rangé en permanence et te suit partout. Personne d'autre ne peut ouvrir ta réserve.

### Sacs à dos

| Sac | Cases | Recette |
|---|---|---|
| Sac en cuir | 9 | Cuir et ficelle |
| Sac renforcé | 18 | Sac en cuir, cuir et fer |
| Sac de Primévale | 27 | Sac renforcé, fourrure et ambre |

- **Poser** : utilise le sac sur le sol.
- **Ouvrir** : touche le sac posé.
- **Reprendre** : accroupis-toi et touche le sac. Il revient dans l'inventaire **avec tout son contenu**, y compris les noms, les enchantements et l'usure des objets.
- **Améliorer** : vide le sac avant de l'améliorer à l'établi, sinon son contenu est perdu.

### Autel des Arcanes (table d'enchantement avancée)

**Recette** : 1 livre en haut, puis 1 diamant, 1 table d'enchantement et 1 diamant au milieu, et 3 obsidiennes en bas. Un grimoire flotte et tourne au-dessus de l'autel.

**Puissance** : place jusqu'à 15 bibliothèques autour de l'autel, à 2 blocs de distance, sur 1 ou 2 hauteurs (comme la table vanilla). Plus il y a de bibliothèques, plus les niveaux disponibles sont élevés.

Tiens l'objet à enchanter et touche l'autel. Le menu affiche l'objet, la puissance, tes niveaux, ton lapis, ton ambre et les enchantements déjà présents :

| Menu | Ce qu'il fait | Coût |
|---|---|---|
| Classiques | Tu **choisis** l'enchantement vanilla et son niveau, sans hasard. Seuls les enchantements compatibles avec l'objet sont proposés | Niveaux d'XP + 1 lapis par niveau |
| Runiques | Les 9 enchantements runiques, sans avoir besoin de la rune | Niveaux d'XP + 2 ambres |
| Spéciaux | Abattage, Filon, Replantation, Célérité, Égide (il faut 10 bibliothèques au moins) | Niveaux d'XP + matériaux rares |
| Réparer | Remet l'objet à neuf | 5 niveaux + 2 ambres |
| Désenchanter | Retire tous les enchantements | Rend 2 niveaux par niveau d'enchantement retiré |

| Enchantement spécial | Sur | Effet | Matériau |
|---|---|---|---|
| Abattage | Hache | Abat tout l'arbre (accroupi : un seul bloc) | Sanguinite |
| Filon | Pioche | Mine tout le filon de minerai (accroupi : un seul bloc) | Orvane |
| Replantation | Houe | Replante automatiquement la culture récoltée | Émeraudes |
| Célérité I-II | Bottes | Vitesse permanente | Plumes de Ptéronce |
| Égide I-III | Plastron | 10 % de chance par niveau d'annuler un coup | Ossidrite |

### Défenses anti-mobs et systèmes

| Bloc | Effet | Recette |
|---|---|---|
| **Lanterne de garde** | Aucun monstre n'apparaît naturellement à 32 blocs | 1 lanterne entourée de 4 orvanes (ou de 4 lingots d'or) |
| **Tourelle d'ambre** | Tire des flèches sur les monstres à 16 blocs, gratuitement | 3 fers, puis distributeur, astrite et distributeur, puis 3 briques de pierre |
| **Piège à pics** | Blesse les mobs qui marchent dessus. Accroupi, tu ne crains rien | 2 silex et 3 fers (donne 4 pièges) |
| **Collecteur** | Aspire les objets à 8 blocs et les range dans le coffre placé **sous** lui | Entonnoir, 2 orvanes, 1 perle de l'Ender |

### Nouveautés dans le monde normal, le Nether et l'End

- **Le ciel de nuit** (monde normal, Primévale et monde des Géants), quand tu es à ciel ouvert :
  - **étoiles filantes** fréquentes, avec une traînée blanc-bleu ;
  - **météores** : grosse boule de feu blanche puis orange, avec étincelles et grondement, qui traverse tout le ciel et disparaît derrière l'horizon. **Ils ne touchent jamais le sol** : pas d'explosion, pas de cratère, aucun dégât. Parfois, de la poussière d'étoile tombe doucement près de toi : des **fragments de météore** (4 fragments + 1 lingot d'or = 1 débris de netherite) ;
  - **aurores boréales** une nuit sur deux : un grand rideau de voiles verts, cyan et violets qui ondulent au nord.

![Aperçu du ciel de nuit](docs/ciel_nuit.png)
- **Salamandre de braise** (Nether) : neutre. Ses écailles, avec une crème de magma et une fiole, donnent l'**Élixir de braise** (8 minutes de résistance au feu et de vitesse).
- **L'End** : un minerai de **néantite**, un **Spectre du Néant** volant et hostile, et la **Perle de rappel** qui te ramène à ton lit.

### La Porte des Âges (entrée de Primévale)

C'est une grande porte de pierre (5 blocs de large, 8 de haut) qui remplace le cadre de blocs, au choix :
- deux colonnes avec des runes d'ambre lumineuses ;
- des chapiteaux dorés et une gemme qui pulse au fronton ;
- deux lourds battants cerclés d'or.

![Porte des Âges](docs/porte.gif)

**Recettes**

| Objet | Recette |
|---|---|
| Porte des Âges | 6 pierres d'écho, 2 blocs d'or, 1 éclat d'orvane (bloc d'or au milieu en haut et en bas, orvane au centre) |
| Clé des Âges | 1 astrite et 2 lingots d'or |

**Utilisation**

1. Pose la porte au sol : elle se tourne vers toi.
2. Touche-la avec la **Clé des Âges** (le briquet d'ambre marche aussi). La terre tremble, l'écran vibre, la pierre gronde, les deux battants pivotent lentement, puis le **voile d'ambre** remplit l'ouverture (3 × 5).
3. Traverse le voile : tu arrives dans Primévale **devant une autre Porte des Âges, déjà ouverte**.
4. Pour la refermer, touche-la à nouveau avec la clé. Accroupi + toucher (porte fermée) : tu la reprends.

L'ancien cadre en pierre d'écho fonctionne toujours.

### Portails et couleur du reflet d'enchantement

![Portails et reflets](docs/portails_reflets.png)

Le pack de ressources propose **7 couleurs de reflet** pour les objets et armures enchantés : ambre (par défaut), rouge, bleu, vert, doré, blanc et violet classique. Pour changer : Paramètres → Ressources globales → Primévale → l'engrenage ⚙ → choisis la couleur. La couleur s'applique à **tous** les objets enchantés, y compris ceux de Minecraft.

### Minerais dans un monde déjà commencé

Normalement, Minecraft ne génère les nouveaux minerais que dans les zones jamais visitées. Primévale corrige ça : autour de toi, chaque tronçon **qui ne contient encore aucun minerai Primévale** en reçoit une seule fois (sanguinite, orvane, astrite, fossiles et parfois éclipsium dans le monde normal ; brasite et cendrium dans le Nether ; néantite dans l'End).
- Seule la pierre naturelle est remplacée (pierre, granite, diorite, andésite, ardoise des abysses, roche du Nether, pierre de l'End), jamais tes coffres ni tes blocs travaillés.
- Le traitement est léger : 2 tronçons par seconde au maximum, autour de chaque joueur.

### Musiques chill

4 morceaux originaux, composés par programme pour Primévale (`gen/music.py`) :

| Morceau | Ambiance | Où |
|---|---|---|
| Ambre au crépuscule | Piano électrique chaud, rythme lo-fi doux | Monde normal, Primévale |
| Fougères sous la pluie | Accords mineurs, bruit de pluie | Monde normal, Primévale |
| Le Jardin des Géants | Notes pincées sautillantes | Monde normal, monde des Géants |
| Nuit d'aurore | Nappes rêveuses, sans batterie | Partout |

Dans le monde normal, ils s'ajoutent aux musiques de Minecraft (aucune n'est retirée). Primévale et le monde des Géants ont leur propre playlist.

### Ciel et bruits

- **Oiseaux** : des vols de 5 à 9 oiseaux passent haut dans le ciel, en formation en V. On voit des hirondelles le jour, des corbeaux surtout la nuit, et des mouettes au-dessus de l'eau. Il y en a aussi dans Primévale.
- **Bruits** : toutes les créatures ont leurs cris (ambiance, blessure, mort), faits à partir de vrais sons de Minecraft avec une hauteur différente. Par exemple : le Colossaure grogne comme un renifleur grave, le Griffe-vive crie comme un renard, le Laineux blatère comme un dromadaire.

### Biomes

- **Nouvelles créatures du monde normal** : Chouette des bois (forêts), Hérisson-ronce (forêts, plaines), Lynx des pins (taïgas), Crapaud-lune (marais), Scarabée des dunes (déserts et badlands, la nuit)
- **Monde normal** :
  - Prairie moussue : sol de mousse, Moussards
  - Forêt-lanterne : arbres lumineux, Cerfs-lanternes
  - Cendrelande : cendre et squelettes fossiles, Rôdeurs la nuit
- **Nether** : Forge de brasite (pierre noire, Braisiers)
- **Primévale** :
  - Jungle de fougères géantes
  - Plaines à herbes hautes
  - Marais de goudron
  - Champs volcaniques
  - Toundra glaciaire
  - Récifs anciens

![Carte d'une zone de 4 km de Primévale](docs/carte.png)

### Une vraie dimension

Primévale est une **dimension à part entière** (`pv:primevale`), comme le Nether. Ce n'est pas une zone cachée du monde normal : elle a ses propres coordonnées, son ciel ambré et ses biomes. Bedrock ne sait créer que des dimensions vides : tout le relief est donc construit par le script, tronçon par tronçon, autour des joueurs (jusqu'à 4 tronçons de distance, soit 64 blocs).

- **Relief** : montagnes jusqu'à environ 200 blocs avec sommets enneigés, falaises de roche, vallées, rivières qui serpentent, mers et récifs, volcans avec cratère de lave.
- **Sous-sol** : galeries de grottes, lacs de lave tout au fond, minerais (ambre, ossidrite, cœur d'éclipsium, fossiles, charbon, fer), et cristaux d'ambre qui éclairent les grottes profondes.
- **Vie** : créatures en surface selon le biome, **Rampe-ombres** et trilobites dans les grottes, oiseaux dans le ciel.
- **Ruines au trésor** : autels gardés par des Rampe-ombres, avec un coffre qui contient de l'ambre, des runes, des œufs, des diamants, et parfois de l'éclipsium ou un marteau d'orvane.

![Coupe du terrain : montagnes enneigées, rivière, grottes et lave au fond](docs/coupe.png)

### Primévale : nouveautés

Dans la jungle et les plaines de Primévale, on trouve maintenant :
- des **arbres d'ambre** aux feuilles lumineuses, qui laissent tomber de l'ambre ;
- un rare **temple d'ambre**, avec un coffre (ambre, ossidrite, œuf, fragment d'éclipsium, rune, cor de givre, diamants) ;
- l'**Ankylo**, un herbivore cuirassé à queue en massue, et l'**Ichtyo**, un reptile marin des récifs.

### Le portail

1. **Pierre d'écho** : 8 pierres autour d'1 cristal, à l'établi. La recette en donne **8**. Le cristal peut être un éclat d'orvane, un éclat d'améthyste ou du lapis-lazuli. Les pierres peuvent être de la pierre taillée (*cobblestone*) ou de la pierre des abysses taillée.
2. Construis un **cadre fermé** vertical. L'intérieur doit faire au moins 2 de large et 3 de haut (comme un portail du Nether).
3. **Briquet d'ambre** : 1 astrite et 1 lingot de fer, **ou** 1 briquet classique et 1 lingot d'or (sans établi en forme). Utilise-le sur le cadre.
4. Reste 2 secondes dans le portail. Un portail de retour est construit à l'arrivée.
5. Pour rentrer, repasse dans un portail. Tu reviens à l'endroit d'où tu es parti.

### La cuve (10 points)

La cuve se fabrique avec 7 briques de pierre posées en U.

| Action | Effet |
|---|---|
| Seau d'eau, de sève ou de goudron | +2 points |
| Fiole de sève | +1 point |
| Seau vide | −2 points, rend un seau plein |
| Bouteille vide | −1 point, rend une bouteille d'eau ou une fiole de sève |

- Les liquides ne se mélangent pas.
- La pluie remplit la cuve d'eau toute seule.
- Une cuve d'eau **arrose les cultures** à 4 blocs autour et consomme parfois 1 point.
- Le niveau se voit dans la cuve et s'affiche quand on clique dessus à main vide.

### Les nouveaux liquides

- **Sève d'ambre** : régénère quand on est dedans et elle brille. On la trouve en mares dans la jungle de Primévale, ou en fabriquant un seau avec 3 ambres et 1 seau.
- **Goudron** : englue fortement, sauf si on porte l'armure en fourrure. On le trouve dans les marais.

Les deux se ramassent au seau vide et s'écoulent sur 3 blocs.

### Paléontologie et dressage

- **Station d'ambre** : 3 ambres, 5 lingots d'ossidrite et 1 établi. Tiens un fragment de fossile et garde 1 ambre sur toi : la station donne un œuf aléatoire.
- **Œuf** : utilise-le sur le sol. Le bébé naît déjà dressé pour les espèces qui se dressent.
- **Montures** :

| Monture | Comment la dresser | Particularité |
|---|---|---|
| Moussard | Carotte dorée | — |
| Cornebrume | Fleur d'ambre | Saute fort |
| Colossaure | Fleur d'ambre | 2 places |
| Ptéronce | Poisson | Vole |

- **Griffe-vive** : dressé avec de la viande, il te suit et se bat pour toi.

### Les boss

1. **La Matriarche de glace** : souffle dans le **Cor de givre** dans la toundra de Primévale. Elle donne le **Cœur de givre**.
2. **Gorvath, Tyran de cendre** : le Cœur de givre sert à fabriquer le **Cor de cendre**. Souffle dedans dans les champs volcaniques. Gorvath donne des **crocs** pour l'armure du Tyran.

### Blocs utiles (1.19)

| Bloc | Craft | À quoi il sert |
|---|---|---|
| Broyeur | fer _ fer / pierre meule pierre / 3 pierres | Tiens un objet et touche-le (accroupi = toute la pile). Minerais ×2 ou ×3, fer et or bruts → 13 pépites (+44 %), pierre → gravier → sable, os → 5 poudres, laine → 4 ficelles, bâton de blaze → 4 poudres |
| Établi de réparation | 3 fer / planches, établi, planches / 3 planches | Répare l'objet en main avec son matériau (25 % par unité), **sans XP**, garde les enchantements |
| Ascenseur (×2) | _ fer _ / pierre, perle de l'Ender, pierre / _ fer _ | Pose-en un par étage, à la verticale : saute pour monter, accroupis-toi pour descendre (48 blocs maxi) |
| Puits sans fond | briques de pierre autour d'une cuve | Eau infinie : seau, fiole, gourde |
| Poubelle | fer autour d'un cactus | Touche deux fois avec un objet en main : il est détruit |
| Marmite | fer, bol, feu de camp | Posée sur un feu : 4 aliments puis un bol → Ragoût du chasseur (12 de faim, régénération, +4 cœurs pendant 2 min) |
| Arroseur de croissance | 3 blocs d'os / fer, éclat d'orvane, fer | Fait pousser toutes les cultures dans 9 × 9 blocs (blé mûr en ~1 min) |
| Trampoline de mousse (×2) | 3 boules de slime / 3 planches | Rebondit haut, aucun dégât de chute dessus |
| Pavé de route (×4) | gravier + pierre taillée + sucre | Vitesse II quand tu marches dessus |

### Fours multiples, combustibles et survie (1.18)

**Fours à 2, 3 et 4 cases** : chaque case cuit un objet différent, toutes en même temps, avec une seule case de combustible.
Cases 1 à n : à cuire · case n+1 : combustible · cases suivantes : résultats. Pose-le comme un bloc. Pour le reprendre avec son contenu : accroupi + toucher.

| Four | Craft | Cuisson |
|---|---|---|
| Double | four · lingot de fer · four | 8 s |
| Triple | four double · four · four double + bloc de fer dessous | 8 s |
| Quadruple | or · four triple · or + haut fourneau dessous | 6 s |

Ils cuisent tout ce que cuit un four normal (minerais, sable, viandes, bûches…) et les recettes de l'add-on.

**Combustibles** : briquette de graisse (graisse + charbon → 2) = 20 cuissons ; charbon d'ambre (ambre + 2 charbons → 2) = 64 cuissons. Le charbon normal en fait 8.

**Nouvelles ressources sur les mobs normaux** (en plus de leurs butins habituels, quand c'est toi qui les tues) :
graisse animale (cochon, vache, mouton, hoglin), tissu déchiré (zombies), os poli (squelettes), soie (araignées), glande explosive (creeper, 35 %), néantite (enderman, 15 %), rune vierge (sorcière, 15 %), éclat de braise (blaze, cube de magma).

**Survie** : bandage (2 tissus + soie, ou laine + soie) soigne et retire poison et wither · gourde (cuir + soie) : vise l'eau pour la remplir, boire soigne et retire fatigue et faim · bombe de mineur (glande + soie + poudre) : se lance, creuse sans mettre le feu · lanterne à graisse (pépites de fer + graisse), lumière 15 · soie ×4 → 6 ficelles · os poli → 6 poudres d'os.

## Pour les développeurs

Tout l'add-on est **généré par code** : textures en pixel art, modèles 3D, animations, JSON, structures `.mcstructure`. Il n'y a donc aucun fichier binaire à maintenir à la main.

```
gen/content.py     catalogue (noms FR/EN, statistiques, créatures, biomes)
gen/pixel.py       textures 16x16 et couches d'armure procédurales
gen/models.py      squelettes des créatures, UV automatiques, animations
gen/build.py       écrit les packs et le .mcaddon
gen/validate.py    contrôles (références, textures, noms, composants connus)
scripts/src/*.ts   Script API 2.8 : dimension, portail, cuve, liquides, boss, Codex
scripts/test/      tests hors jeu (générateur de terrain, démarrage, portail)
```

```
cd scripts && npm install && cd ..
python3 gen/build.py          # construit build/ et dist/Primevale.mcaddon
python3 gen/validate.py       # contrôles
cd scripts && npm test && node test/run.test.mjs
```

Les formats suivent les fichiers officiels de Mojang (`bedrock-samples`, version 1.26.60). La dimension utilise `registerCustomDimension` : son relief est généré par le script, tronçon par tronçon, sur plusieurs ticks.

## Contrôle qualité

| Point | État | Détail |
|---|---|---|
| Stabilité | Testé hors jeu | Le script démarre avec une imitation de l'API : enregistrements, 7 boucles, aucune exception |
| Génération | Testée hors jeu | 3 tronçons (toundra, jungle, volcan) conformes au générateur. Biomes répartis entre 5 et 36 %. 50 tronçons calculés en 52 ms |
| Portail | Testé hors jeu | Allumage 6/6, extinction quand on casse le cadre, refus d'un cadre ouvert |
| Porte des Âges | Testée hors jeu | Ouverture : 15 blocs de voile placés, état « ouverte ». Fermeture : voile retiré. Animation rendue dans `docs/porte.gif` |
| Ciel de nuit | Testé hors jeu | Étoiles filantes, météores et étincelles déclenchés la nuit, **aucun bloc modifié**. Particules conformes au schéma officiel |
| Nouveautés 1.16 sur le serveur officiel | **Testées** | Îles volantes trouvées dans 4 zones sur 6, avec célestine et coffre rempli (5 piles). Ruines du Nether (3 dans 6 zones, coffres remplis), cristaux de braise, biome Forge de brasite. Coffre au trésor dans Primévale. 56/56 blocs, aucune erreur |
| Génération sur le serveur officiel | **Testée** | Commande `/pv:diagnostic` : sanguinite, orvane, astrite, fossiles et fleurs d'ambre dans le monde normal, brasite et cendrium dans le Nether, néantite dans l'End, terrain et minerais de Primévale, décor du monde des Géants. Biomes Prairie moussue et Cendrelande trouvés |
| Monde des Géants | Testé hors jeu | Zone de 5 × 5 tronçons générée : 6 743 blocs de tiges, fleurs, arbre colossal (156 blocs de haut), champignons, rosée. Portail en briques de lierre allumé. Rendu dans `docs/geant.png` |
| Autel, défenses, End | Testés hors jeu | Enchantements spéciaux réservés au bon outil, inscription dans la description de l'objet. Blocs et objets conformes aux schémas officiels 1.26 |
| Dimension | Testée hors jeu | Galeries creusées (400 blocs d'air sous terre dans un tronçon testé), lave au fond, montagnes jusqu'à ~200 blocs, rivières. Coupe de terrain dans `docs/coupe.png` |
| Marteaux 4×4 et 5×5 | Testés hors jeu | 4×4 : 15 blocs autour. 5×5×3 : 74 blocs autour |
| Sacs, réserve, oiseaux | Testés hors jeu | Un objet sauvegardé puis restauré garde son nom et ses enchantements. Réserve de 9 cases à 10 fer. Un vol de 5 à 9 oiseaux apparaît au-dessus du joueur. Chaque son existe bien dans Minecraft |
| Runes et marteaux | Testés hors jeu | Description de l'objet (ajout, montée de niveau, texte existant conservé). Marteau : 8 blocs autour, bedrock épargnée |
| Animations | Vérifiées | Les formules d'animation du pack ont été calculées sur les modèles : pattes, ailes, nageoires, braises, cou et queue bougent (`docs/animations.gif`) |
| Références | Validé | 0 erreur : textures, géométries, animations, butins, recettes, noms FR/EN, composants personnalisés |
| Formats | Validé | Composants comparés aux schémas officiels 1.26.60 |
| Graphismes | Vérifié sur rendus | Planches d'icônes, de blocs et de créatures (`docs/`) |
| **Serveur officiel 1.26.62** | **Testé** | Le serveur Bedrock de Mojang charge l'add-on sans aucune erreur de contenu : « blocs chargés 52/52 », minerais, biomes, 2 dimensions, script. Blocs posés et créatures invoquées par la console. Le test se relance avec `tools/test_serveur.sh` |
| Pack de ressources (textures, sons) | Non testé en jeu | Le serveur ne charge pas le pack de ressources : textures et sons sont vérifiés par `gen/validate.py`, pas en jeu |
| Identité | Partiel | Intro avec le logo en image (glyphes de police) : le mot apparaît, puis le point et « STUDIO », sur fond noir, puis le titre Primévale. Ce logo est une **reconstruction provisoire** d'après la description officielle (voir `assets/studio/LISEZMOI.md`). Il suffit de le remplacer par les fichiers d'origine puis de relancer le build |

### À tester sur appareil

1. Installation, puis nouveau monde avec le pack : l'intro s'affiche et le Codex est donné.
2. Miner de la sanguinite et de l'orvane, fondre, fabriquer un set complet et vérifier le bonus.
3. Construire le portail, l'allumer, le traverser, puis vérifier l'arrivée, le relief, les biomes et le retour.
4. Cuve : 5 seaux d'eau pour la remplir (10/10). La vider à la bouteille. Vérifier la pluie et l'arrosage.
5. Sève et goudron : poser au seau, voir l'écoulement, les effets et le ramassage.
6. Dresser et monter un Cornebrume et un Ptéronce (vol). Faire éclore un œuf.
7. Boss : Matriarche, puis Gorvath. Vérifier la barre de vie, les attaques et le butin.
8. Marteau : miner un mur de pierre (3 × 3), puis accroupi (1 bloc). Graver une rune à l'enclume runique, puis tester Fonte, Foudre et Plume.
9. Éclipsium : `/give @s pv:minerai_eclipsium`, le poser puis le casser avec une pioche en diamant (rien ne tombe), puis en netherite (fragments, tonnerre).
10. Réserve : acheter 2 cases (20 fer), ranger des objets, s'éloigner, rouvrir, puis quitter et relancer le monde. Sac : poser, remplir, reprendre accroupi, reposer.
11. Regarder le ciel quelques minutes : un vol d'oiseaux doit passer. Écouter les cris des créatures.
12. Sur un téléphone d'entrée de gamme : fluidité pendant la génération de Primévale.

Si un monde existant ne montre pas les nouveaux biomes du monde normal, active l'option expérimentale « Custom Biomes » du monde, si ta version la propose.
