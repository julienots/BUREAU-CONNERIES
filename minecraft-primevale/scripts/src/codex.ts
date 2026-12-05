// Codex de Primévale (livre en jeu), découvertes, et intro Super Essence Studio.
import { Player, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { Biome } from "./terrain.js";
import { C, give, inventory, safe } from "./util.js";
import { NB_BLOCS, NB_OBJETS, VERSION } from "./version.js";
import { BlockTypes, ItemTypes } from "@minecraft/server";

export const BIOME_NAMES: Record<Biome, string> = {
  jungle: "Jungle de fougères géantes", plaines: "Plaines à herbes hautes", marais: "Marais de goudron",
  volcan: "Champs volcaniques", toundra: "Toundra glaciaire", recif: "Récifs anciens",
};

interface Entry { id: string; nom: string; texte: string; indice: string }

const FAUNE: Entry[] = [
  { id: "pv:moussard", nom: "Moussard", texte: "Sanglier couvert de mousse. Se dresse avec une carotte dorée puis se monte.", indice: "Prairies moussues du monde normal." },
  { id: "pv:cerf_lanterne", nom: "Cerf-lanterne", texte: "Ses bois brillent la nuit. Paisible, il aime les pommes.", indice: "Forêts-lanternes." },
  { id: "pv:rodeur_cendres", nom: "Rôdeur des cendres", texte: "Chasseur nocturne des Cendrelandes. Très rapide.", indice: "La nuit, sur la cendre." },
  { id: "pv:braisier", nom: "Braisier", texte: "Noyau de braise qui crache du feu. Lâche de la brasite.", indice: "Forges de brasite du Nether." },
  { id: "pv:colossaure", nom: "Colossaure", texte: "Géant paisible au long cou. Deux places sur son dos une fois dressé (fleur d'ambre).", indice: "Jungles et plaines de Primévale." },
  { id: "pv:cornebrume", nom: "Cornebrume", texte: "Monture puissante, charge si on l'attaque. Se dresse avec une fleur d'ambre.", indice: "Plaines de Primévale." },
  { id: "pv:laineux", nom: "Laineux des glaces", texte: "Troupeau à fourrure épaisse. Sa fourrure protège du froid et du goudron.", indice: "Toundra glaciaire." },
  { id: "pv:pique_dos", nom: "Pique-dos", texte: "Plaques d'os sur le dos. Se défend si on le frappe.", indice: "Jungles et marais." },
  { id: "pv:griffe_vive", nom: "Griffe-vive", texte: "Chasse en meute, surtout la nuit. Né d'un œuf, il te protège.", indice: "Partout dans Primévale, près des nids." },
  { id: "pv:croc_marais", nom: "Croc-de-marais", texte: "Embusqué dans le goudron. Mâchoire terrible.", indice: "Marais de goudron." },
  { id: "pv:pteronce", nom: "Ptéronce", texte: "Reptile volant. Dressé avec du poisson, il devient une monture volante.", indice: "Falaises, volcans et récifs." },
  { id: "pv:libellule", nom: "Libellule géante", texte: "Insecte inoffensif. Porte parfois un grain d'ambre.", indice: "Jungles et marais." },
  { id: "pv:mosaure", nom: "Mosaure", texte: "Prédateur des mers anciennes. Ne nage jamais seul longtemps.", indice: "Récifs anciens, en profondeur." },
  { id: "pv:ammonite", nom: "Ammonite", texte: "Coquillage spiralé. Bonne à manger, cache parfois de l'ambre.", indice: "Récifs anciens." },
  { id: "pv:trilobite", nom: "Trilobite", texte: "Petit fouisseur. Laisse des fragments de fossile.", indice: "Jungles, marais, volcans." },
  { id: "pv:herisson", nom: "Hérisson-ronce", texte: "Petit et piquant. Adore les baies sucrées.", indice: "Forêts et plaines du monde normal." },
  { id: "pv:lynx_pins", nom: "Lynx des pins", texte: "Rapide et fier : il se défend si on l'embête. Aime le poisson.", indice: "Taïgas et forêts froides." },
  { id: "pv:crapaud_lune", nom: "Crapaud-lune", texte: "Son dos luit comme la lune. Coasse au bord de l'eau.", indice: "Marais et mangroves." },
  { id: "pv:scarabee", nom: "Scarabée des dunes", texte: "Chasseur nocturne à carapace bleue. Lâche parfois de l'astrite.", indice: "Déserts et badlands, la nuit." },
  { id: "pv:hirondelle", nom: "Oiseaux du ciel", texte: "Hirondelles, corbeaux et mouettes volent haut, en groupes en V. Les corbeaux sortent surtout la nuit, les mouettes au-dessus de l'eau.", indice: "Lève les yeux." },
  { id: "pv:rampe_ombre", nom: "Rampe-ombre", texte: "Rôde dans les grottes de Primévale et garde les ruines. Ses yeux d'ambre le trahissent dans le noir.", indice: "Sous terre, dans Primévale." },
  { id: "pv:salamandre", nom: "Salamandre de braise", texte: "Nage presque dans la lave. Ses écailles servent à l'Élixir de braise (8 min de résistance au feu).", indice: "Nether." },
  { id: "pv:spectre_neant", nom: "Spectre du Néant", texte: "Hante l'End et crache du feu. Lâche de la néantite.", indice: "L'End." },
  { id: "pv:fourmi_geante", nom: "Fourmi géante", texte: "Plus grande que toi. Paisible tant qu'on ne la frappe pas. Aime le sucre.", indice: "Monde des Géants." },
  { id: "pv:coccinelle", nom: "Coccinelle géante", texte: "Se dresse avec du pollen doré et devient une monture.", indice: "Monde des Géants." },
  { id: "pv:escargot_geant", nom: "Escargot géant", texte: "Lent mais énorme : deux places sur sa coquille une fois dressé (tranche de pastèque).", indice: "Monde des Géants." },
  { id: "pv:araignee_colossale", nom: "Araignée colossale", texte: "Le plus grand danger du jardin, surtout la nuit.", indice: "Monde des Géants." },
  { id: "pv:abeille_titan", nom: "Abeille titanesque", texte: "Butine les fleurs géantes. Pique si on l'attaque.", indice: "Au-dessus des fleurs géantes." },
  { id: "pv:chouette", nom: "Chouette des bois", texte: "Hulule dans les forêts du monde normal.", indice: "Forêts et taïgas." },
  { id: "pv:raie_celeste", nom: "Raie céleste", texte: "Plane autour des îles volantes. Dressée avec de la célestine, elle devient une monture volante.", indice: "Monte au-dessus de la hauteur 110." },
  { id: "pv:golem_magma", nom: "Golem de magma", texte: "Colosse de roche en fusion du Nether. Lâche des cœurs de magma.", indice: "Nether." },
  { id: "pv:chauve_souris_cendre", nom: "Chauve-souris de cendre", texte: "Volette dans les grottes du Nether. Porte parfois un éclat de braise.", indice: "Nether." },
  { id: "pv:ankylo", nom: "Ankylo", texte: "Herbivore cuirassé à queue-massue. Ne l'énerve pas.", indice: "Jungles et plaines de Primévale." },
  { id: "pv:ichtyo", nom: "Ichtyo", texte: "Reptile marin paisible des récifs anciens.", indice: "Récifs de Primévale." },
  { id: "pv:ver_geant", nom: "Ver de terre géant", texte: "Paisible et lent. Lâche du slime.", indice: "Monde des Géants." },
  { id: "pv:scarabee_dore", nom: "Scarabée doré", texte: "Rare. Lâche des lingots et des pépites d'or.", indice: "Monde des Géants." },
  { id: "pv:matriarche", nom: "La Matriarche de glace", texte: "Boss de la toundra. Lâche le Cœur de givre.", indice: "Souffle dans le Cor de givre en toundra." },
  { id: "pv:gorvath", nom: "Gorvath, Tyran de cendre", texte: "Boss du grand volcan. Ses crocs forgent l'armure du Tyran.", indice: "Souffle dans le Cor de cendre en champs volcaniques." },
];

const MINERAIS: Entry[] = [
  { id: "pv:minerai_sanguinite", nom: "Sanguinite", texte: "Métal rouge des profondeurs (y -56 à 24). À fondre en lingots.", indice: "Sous terre, monde normal." },
  { id: "pv:minerai_orvane", nom: "Orvane", texte: "Gemme turquoise (y -40 à 48). Sert à la pierre d'écho et au Codex.", indice: "Grottes du monde normal." },
  { id: "pv:minerai_astrite", nom: "Astrite", texte: "Cristal d'étoile des montagnes (y 70+). Sert au briquet d'ambre.", indice: "Montagnes du monde normal." },
  { id: "pv:minerai_brasite", nom: "Brasite", texte: "Métal brûlant. Outils qui enflamment, armure ignifugée.", indice: "Nether, surtout les Forges de brasite." },
  { id: "pv:minerai_cendrium", nom: "Cendrium", texte: "Gemme froide du Nether. Bloc décoratif et précieux.", indice: "Nether." },
  { id: "pv:minerai_ambre", nom: "Ambre primordial", texte: "Garde la mémoire du monde d'avant. Réveille les fossiles.", indice: "Sous-sol de Primévale." },
  { id: "pv:minerai_ossidrite", nom: "Ossidrite", texte: "Métal fossile, le plus solide de tous.", indice: "Profondeurs de Primévale." },
  { id: "pv:minerai_eclipsium", nom: "Éclipsium", texte: "Le métal ultime. Brille dans le noir, gronde comme l'orage quand on le brise. Pioche netherite, ossidrite ou éclipsium obligatoire. 4 fragments + 4 lingots d'ossidrite + 1 ambre = 1 lingot.", indice: "Tout au fond du monde normal (y -63 à -56), et au cœur de Primévale (y 2 à 10)." },
  { id: "pv:cristal_ambre", nom: "Cristaux d'ambre", texte: "Poussent dans les grottes profondes de Primévale et les éclairent. Donnent de l'ambre.", indice: "Grottes de Primévale, sous la hauteur 45." },
  { id: "pv:minerai_neantite", nom: "Néantite", texte: "Gemme violette de l'End. 4 néantites + 1 perle de l'Ender = 2 Perles de rappel (retour à ton lit).", indice: "Dans la pierre de l'End." },
  { id: "pv:fragment_meteore", nom: "Le ciel de nuit", texte: "La nuit, sous le ciel : étoiles filantes, météores en boule de feu qui traversent le ciel (sans jamais toucher le sol) et, une nuit sur deux, des aurores boréales au nord. Après un météore, de la poussière d'étoile tombe parfois doucement : des fragments de météore (4 + 1 or = 1 débris de netherite).", indice: "Lève les yeux, la nuit." },
  { id: "pv:minerai_celestine", nom: "Célestine et îles volantes", texte: "Des îles flottent dans le ciel du monde normal (hauteur 165 à 215) : cascades, arbres, fleurs, coffre au trésor et célestine, un minerai qu'on ne trouve que là-haut. Sert aux Ailes célestes (vol plané rapide, monter en regardant vers le haut) et à la Boussole des mondes.", indice: "Lève les yeux, de jour." },
  { id: "pv:eclat_braise", nom: "Nether renouvelé", texte: "Cristaux de braise lumineux sur le sol, ruines de basalte avec coffre, golems de magma. Bottes de braise (2 éclats + 2 lingots de brasite) : marche sur la lave, qui se refroidit sous tes pieds.", indice: "Explore le Nether." },
  { id: "pv:fossile", nom: "Fossiles", texte: "Fragments à porter à la Station d'ambre.", indice: "Sous terre partout, et dans Primévale." },
];

const ARMURES: Entry[] = [
  { id: "set_bois", nom: "Bois", texte: "Léger : Vitesse I. Fait avec n'importe quelles planches.", indice: "Planches." },
  { id: "set_sanguinite", nom: "Sanguinite", texte: "+2 cœurs, Force la nuit.", indice: "Lingots de sanguinite." },
  { id: "set_orvane", nom: "Orvane", texte: "Respiration aquatique et Vitesse.", indice: "Éclats d'orvane." },
  { id: "set_brasite", nom: "Brasite", texte: "Immunité au feu, brûle les attaquants.", indice: "Lingots de brasite." },
  { id: "set_ossidrite", nom: "Ossidrite", texte: "Résistance et Célérité.", indice: "Lingots d'ossidrite." },
  { id: "set_ecailles", nom: "Écailles", texte: "Saut et Vitesse dans Primévale.", indice: "Écailles de Cornebrume." },
  { id: "set_fourrure", nom: "Fourrure", texte: "Insensible au goudron, au froid et à la lenteur.", indice: "Fourrure de Laineux." },
  { id: "set_eclipsium", nom: "Éclipsium", texte: "Force II, Résistance II, Super saut, vision nocturne, immunité au feu. L'épée et le marteau appellent la foudre.", indice: "Lingots d'éclipsium." },
  { id: "set_gorvath", nom: "Tyran", texte: "Régénération, Force, immunité au feu, brûle les attaquants.", indice: "Crocs de Gorvath." },
];

const GUIDE: Entry[] = [
  { id: "blocs_utiles", nom: "Blocs utiles", texte: "Broyeur : minerais x2 ou x3, fer/or brut en pépites (+44 %), pierre → gravier → sable, os → 5 poudres (accroupi = toute la pile). Établi de réparation : répare avec le matériau de l'objet, sans XP, garde les enchantements. Ascenseur : saute pour monter, accroupis-toi pour descendre jusqu'au prochain ascenseur (48 blocs). Puits sans fond : eau infinie (seau, fiole, gourde). Poubelle : deux touches pour détruire un objet. Marmite sur un feu : 4 aliments + un bol = Ragoût du chasseur (12 de faim, régénération, +4 cœurs). Arroseur : fait pousser les cultures autour (4 blocs). Trampoline : rebondit, sans dégâts de chute. Pavé de route : Vitesse II.", indice: "Établi, avec du fer." },
  { id: "fours", nom: "Fours à 2, 3 et 4 cases", texte: "Cuisent plusieurs objets DIFFÉRENTS en même temps, une case de combustible pour toutes. Cases 1 à n : à cuire ; case n+1 : combustible ; les dernières : résultats. Le quadruple cuit en 6 s au lieu de 8. Accroupi + toucher : le reprendre avec son contenu. Four double = 2 fours + 1 fer ; triple = 2 doubles + four + bloc de fer ; quadruple = triple + 2 or + haut fourneau.", indice: "Fours et fer." },
  { id: "combustibles", nom: "Nouveaux combustibles", texte: "Briquette de graisse (graisse + charbon = 2) : 20 objets cuits. Charbon d'ambre (ambre + 2 charbons = 2) : 64 objets cuits. Le charbon normal n'en cuit que 8.", indice: "Graisse des cochons, vaches, moutons." },
  { id: "survie", nom: "Survie", texte: "Bandage (2 tissus + soie) : soigne, retire poison et wither. Gourde (cuir + soie) : vise l'eau pour la remplir, boire soigne et retire fatigue et faim. Bombe de mineur (glande + soie + poudre) : se lance et creuse un trou sans feu. Lanterne à graisse : lumière 15. Les mobs normaux lâchent maintenant : graisse (cochon, vache, mouton), tissu (zombie), os poli (squelette), soie (araignée), glande explosive (creeper).", indice: "Chasse les mobs normaux." },
  { id: "reserve", nom: "Réserve personnelle (9 cases)", texte: "Utilise la Bourse de réserve : une bourse flotte devant toi, touche-la pour l'ouvrir. Accroupi + bourse : acheter une case (10 lingots de fer). Le contenu est sauvegardé et te suit partout.", indice: "Cuir, ficelle et fer." },
  { id: "sacs", nom: "Sacs à dos", texte: "Pose le sac au sol (9, 18 ou 27 cases), touche-le pour l'ouvrir, accroupi + touche pour le reprendre AVEC son contenu. Vide-le avant de l'améliorer à l'établi.", indice: "Cuir et ficelle." },
  { id: "portail", nom: "Le portail", texte: "Cadre fermé de pierre d'écho (8 pierres de l'abîme taillées + 1 orvane = 4). Intérieur 2 x 3 minimum. Allume-le avec le briquet d'ambre (astrite + fer).", indice: "Construis un cadre de pierre d'écho." },
  { id: "porte", nom: "La Porte des Âges", texte: "Une grande porte de pierre à deux battants, runes d'ambre et gemme au fronton. Touche-la avec la Clé des Âges : la terre tremble, les battants s'ouvrent et le voile de Primévale apparaît. Porte : 6 pierres d'écho, 2 blocs d'or et 1 orvane. Clé : 1 astrite + 2 lingots d'or.", indice: "Pierre d'écho, blocs d'or, orvane." },
  { id: "geant", nom: "Le monde des Géants", texte: "Une dimension parallèle où tout est immense : herbe de 20 blocs, fleurs de 40, champignons, arbres colossaux, cailloux et gouttes de rosée. Cadre en briques de lierre (8 pierres moussues + 1 poudre d'os = 8), allumé au briquet d'ambre.", indice: "Construis un cadre en briques de lierre." },
  { id: "pv:miel_titan", nom: "Trésors des Géants", texte: "Pépites géantes : boules de fer, cuivre ou or brut (parfois un cœur de diamant). Miel titanesque (abeille) : 12 de faim, régénération, absorption II. Engrais géant (pollen + 2 poudres d'os = 4) : mûrit toutes les cultures à 3 blocs. Planeur de coccinelle (3 élytres, 2 bâtons, 1 ficelle) : tiens-le en tombant pour planer.", indice: "Monde des Géants." },
  { id: "primevale", nom: "Primévale", texte: "Un monde figé avant les premiers hommes : 6 biomes, volcans, récifs, toundra. Repasse le portail pour rentrer.", indice: "Traverse le portail." },
  { id: "cuve", nom: "La cuve de 10 points", texte: "Seau = 2 points, fiole/bouteille = 1 point. Eau, sève ou goudron, sans mélange. La pluie la remplit. L'eau arrose les cultures autour (rayon 4).", indice: "Pierre taillée en U (7)." },
  { id: "station", nom: "Station d'ambre", texte: "Tiens un fragment de fossile, garde 1 ambre sur toi : un œuf naît. Pose l'œuf : le bébé naît (déjà dressé chez les espèces qui se dressent).", indice: "3 ambres, 5 lingots d'ossidrite, 1 établi." },
  { id: "ruines", nom: "Ruines au trésor", texte: "Autels en ruine gardés par des Rampe-ombres. Le coffre cache ambre, runes, œufs, diamants et parfois de l'éclipsium.", indice: "Rares, à la surface de Primévale." },
  { id: "victoire_matriarche", nom: "Victoire sur la Matriarche", texte: "Le Cœur de givre sert à fabriquer le Cor de cendre.", indice: "Bats la Matriarche de glace." },
  { id: "victoire_gorvath", nom: "Victoire sur Gorvath", texte: "Primévale retrouve sa lumière. Forge l'armure du Tyran.", indice: "Bats Gorvath." },
];

const RUNES_ENTRIES: Entry[] = [
  { id: "autel", nom: "Autel des Arcanes", texte: "Table d'enchantement avancée : choisis l'enchantement exact et son niveau. Jusqu'à 15 bibliothèques autour (2 blocs de distance) augmentent la puissance. Enchantements runiques sans rune, enchantements spéciaux (Abattage, Filon, Replantation, Célérité, Égide, 10 bibliothèques minimum), réparation et désenchantement.", indice: "Livre, 2 diamants, table d'enchantement, 3 obsidiennes." },
  { id: "systemes", nom: "Défenses", texte: "Lanterne de garde : aucun monstre n'apparaît à 32 blocs. Tourelle d'ambre : tire sur les monstres à 16 blocs. Piège à pics : blesse les mobs (accroupi, tu ne crains rien). Collecteur : aspire les objets à 8 blocs dans le coffre placé dessous.", indice: "Orvane, lanterne, distributeur, entonnoir." },
  { id: "enchantement", nom: "L'enclume runique", texte: "Tiens l'objet, garde la rune sur toi, clique l'enclume. Coût : 3 niveaux d'XP par niveau. Marche aussi sur les objets vanilla.", indice: "2 astrites, 1 orvane, 1 enclume." },
  { id: "pv:rune_vampirisme", nom: "Vampirisme (I-III)", texte: "Armes : rend de la vie à chaque coup (35 %).", indice: "Rune vierge + œil d'araignée fermenté." },
  { id: "pv:rune_foudre", nom: "Foudre (I-II)", texte: "Armes : 10 % de foudre par niveau.", indice: "Rune vierge + paratonnerre." },
  { id: "pv:rune_givre", nom: "Givre (I-II)", texte: "Armes : ralentit la cible.", indice: "Rune vierge + glace bleue." },
  { id: "pv:rune_fonte", nom: "Fonte", texte: "Outils : fond minerais, sable, pierre et bûches.", indice: "Rune vierge + haut fourneau." },
  { id: "pv:rune_magnetisme", nom: "Magnétisme", texte: "Outils : les objets minés arrivent sur toi.", indice: "Rune vierge + boussole." },
  { id: "pv:rune_prospecteur", nom: "Prospecteur (I-III)", texte: "Outils : 15 % de minerai en plus par niveau.", indice: "Rune vierge + astrite." },
  { id: "pv:rune_vigueur", nom: "Vigueur (I-II)", texte: "Plastron : cœurs supplémentaires.", indice: "Rune vierge + pomme dorée." },
  { id: "pv:rune_plume", nom: "Plume", texte: "Bottes : aucun dégât de chute.", indice: "Rune vierge + plume de Ptéronce." },
  { id: "pv:rune_vision", nom: "Vision", texte: "Casque : vision nocturne.", indice: "Rune vierge + carotte dorée." },
  { id: "marteau", nom: "Les marteaux", texte: "Minent en 3 x 3 (accroupi : 1 bloc). Pierre et fer (Commun), or et sanguinite (Peu commun), diamant, orvane et brasite (Rare), netherite et ossidrite (Épique), éclipsium (Mythique).", indice: "5 matériaux + 2 bâtons." },
];

const SECTIONS: [string, Entry[]][] = [
  ["Faune", FAUNE], ["Minerais", MINERAIS], ["Armures et bonus", ARMURES], ["Runes et marteaux", RUNES_ENTRIES], ["Guide et exploits", GUIDE],
];
const ALL = new Map<string, Entry>();
for (const [, list] of SECTIONS) for (const e of list) ALL.set(e.id, e);
// alias : différentes formes d'un même minerai
const ALIAS: Record<string, string> = {
  "pv:minerai_sanguinite_abyssal": "pv:minerai_sanguinite", "pv:minerai_orvane_abyssal": "pv:minerai_orvane",
  "pv:fossile_primitif": "pv:fossile", "pv:lingot_sanguinite": "pv:minerai_sanguinite", "pv:sanguinite_brute": "pv:minerai_sanguinite",
  "pv:eclat_orvane": "pv:minerai_orvane", "pv:astrite": "pv:minerai_astrite", "pv:brasite_brute": "pv:minerai_brasite",
  "pv:lingot_brasite": "pv:minerai_brasite", "pv:cendrium": "pv:minerai_cendrium", "pv:ambre": "pv:minerai_ambre",
  "pv:ossidrite_brute": "pv:minerai_ossidrite", "pv:minerai_eclipsium_primitif": "pv:minerai_eclipsium",
  "pv:fragment_eclipsium": "pv:minerai_eclipsium", "pv:corbeau": "pv:hirondelle", "pv:mouette": "pv:hirondelle",
  "pv:bourse_reserve": "reserve", "pv:broyeur": "blocs_utiles", "pv:etabli_reparation": "blocs_utiles", "pv:ascenseur": "blocs_utiles", "pv:puits": "blocs_utiles", "pv:poubelle": "blocs_utiles", "pv:marmite": "blocs_utiles", "pv:arroseur": "blocs_utiles", "pv:trampoline": "blocs_utiles", "pv:pave_route": "blocs_utiles", "pv:ragout": "blocs_utiles", "pv:four_2": "fours", "pv:four_3": "fours", "pv:four_4": "fours", "pv:briquette": "combustibles", "pv:charbon_ambre": "combustibles", "pv:bandage": "survie", "pv:gourde_vide": "survie", "pv:bombe_mineur": "survie", "pv:lanterne_graisse": "survie", "pv:graisse_animale": "survie", "pv:celestine": "pv:minerai_celestine", "pv:ailes_celestes": "pv:minerai_celestine",
  "pv:boussole_mondes": "pv:minerai_celestine", "pv:bottes_braise": "pv:eclat_braise", "pv:cristal_braise": "pv:eclat_braise", "pv:coeur_magma": "pv:eclat_braise", "pv:porte_ages": "porte", "pv:cle_ages": "porte", "pv:engrais_geant": "pv:miel_titan", "pv:planeur": "pv:miel_titan", "pv:elytre_coccinelle": "pv:miel_titan", "pv:brique_lierre": "geant", "pv:pollen_dore": "geant", "pv:goutte_rosee": "geant", "pv:autel_arcanes": "autel", "pv:lanterne_garde": "systemes", "pv:tourelle_ambre": "systemes",
  "pv:collecteur": "systemes", "pv:piege_pics": "systemes", "pv:neantite": "pv:minerai_neantite", "pv:perle_rappel": "pv:minerai_neantite", "pv:sac_cuir": "sacs", "pv:sac_renforce": "sacs", "pv:sac_primeval": "sacs", "pv:lingot_eclipsium": "pv:minerai_eclipsium", "pv:enclume_runique": "enchantement", "pv:lingot_ossidrite": "pv:minerai_ossidrite", "pv:fragment_fossile": "pv:fossile",
};

const seenCache = new Map<string, Set<string>>();
function seen(p: Player): Set<string> {
  const c = seenCache.get(p.id);
  if (c) return c;
  const raw = p.getDynamicProperty("pv:vu");
  const s = new Set(typeof raw === "string" ? (safe(() => JSON.parse(raw) as string[]) ?? []) : []);
  seenCache.set(p.id, s);
  return s;
}

export function discover(p: Player, rawId: string): void {
  const id = ALIAS[rawId] ?? (rawId.startsWith("pv:marteau_") ? "marteau" : rawId);
  const e = ALL.get(id);
  if (!e) return;
  const s = seen(p);
  if (s.has(id)) return;
  s.add(id);
  p.setDynamicProperty("pv:vu", JSON.stringify([...s]));
  p.onScreenDisplay.setActionBar(`${C.yellow}✦ Codex : ${C.white}${e.nom} ${C.gray}(${s.size}/${ALL.size})`);
  p.playSound("random.orb", { pitch: 1.4, volume: 0.6 });
}

export function openCodex(p: Player): void {
  const s = seen(p);
  const f = new ActionFormData()
    .title(`${C.gold}Codex de Primévale`)
    .body(`${C.gray}Découvertes : ${C.white}${s.size}/${ALL.size}\n\n${C.italic}${C.gray}« L'ambre ne garde pas que des insectes. Il garde le souvenir d'un monde. »`);
  for (const [name, list] of SECTIONS) {
    const n = list.filter((e) => s.has(e.id)).length;
    f.button(`${name}\n${C.dark}${n}/${list.length}`);
  }
  f.show(p).then((r) => {
    if (r.canceled || r.selection === undefined) return;
    const [name, list] = SECTIONS[r.selection];
    const lines = list.map((e) =>
      s.has(e.id) ? `${C.gold}${e.nom}${C.reset}\n${C.white}${e.texte}` : `${C.dark}??? ${C.gray}— ${C.italic}${e.indice}`
    );
    new ActionFormData()
      .title(`${C.gold}${name}`)
      .body(lines.join("\n\n"))
      .button("Retour")
      .show(p)
      .then((r2) => {
        if (!r2.canceled) openCodex(p);
      })
      .catch(() => undefined);
  }).catch(() => undefined);
}

// ------------------------------------------------------------------ découvertes passives
function scan(): void {
  for (const p of world.getAllPlayers()) {
    const inv = inventory(p);
    if (inv) {
      for (let i = 0; i < inv.size; i++) {
        const it = inv.getItem(i);
        if (it && it.typeId.startsWith("pv:")) discover(p, it.typeId);
      }
    }
    for (const e of p.dimension.getEntities({ location: p.location, maxDistance: 10, families: ["pv"] })) discover(p, e.typeId);
  }
}

// ------------------------------------------------------------------ intro Super Essence Studio
// Glyphes du logo (pack de ressources, font/glyph_E1.png) : ligne 0 = mot seul, ligne 1 = logo avec le point
const LOGO_MOT = "\uE100\uE101\uE102\uE103\uE104\uE105";
const LOGO = "\uE110\uE111\uE112\uE113\uE114\uE115";

function intro(p: Player): void {
  // fondu au noir derrière le logo
  safe(() => p.runCommand("camera @s fade time 0.2 2.6 0.4 color 0 0 0"));
  // 1) 0,15 s : le mot apparaît
  system.runTimeout(() => {
    p.onScreenDisplay.setTitle(LOGO_MOT, { subtitle: " ", fadeInDuration: 3, stayDuration: 12, fadeOutDuration: 0 });
  }, 3);
  // 2) 0,72 s : le point tombe, « STUDIO » apparaît dessous
  system.runTimeout(() => {
    p.onScreenDisplay.setTitle(LOGO, { subtitle: `${C.white}S T U D I O`, fadeInDuration: 0, stayDuration: 30, fadeOutDuration: 7 });
    p.playSound("random.pop", { pitch: 0.8, volume: 0.6 });
  }, 15);
  // 3) 2,8 s : titre du projet, avec sa propre palette (ambre)
  system.runTimeout(() => {
    p.onScreenDisplay.setTitle(`${C.gold}${C.bold}PRIMÉVALE`, {
      subtitle: `${C.yellow}Le Monde d'avant`, fadeInDuration: 10, stayDuration: 50, fadeOutDuration: 15,
    });
  }, 56);
  system.runTimeout(() => {
    p.sendMessage(`${C.gold}✦ Primévale ${C.gray}— Tout commence par un éclat d'ambre. Dedans dormait un monde entier, d'avant les premiers hommes. ` +
      `La pierre d'écho se souvient du chemin.`);
    p.sendMessage(`${C.gray}Ton ${C.white}Codex${C.gray} t'attend dans l'inventaire (ou tape ${C.white}/pv:codex${C.gray}).`);
    give(p, "pv:codex");
  }, 130);
}

export function startIntro(): void {
  world.afterEvents.playerSpawn.subscribe((e) => {
    if (!e.initialSpawn) return;
    const p = e.player;
    system.runTimeout(() => {
      if (!p.isValid) return;
      // diagnostic : combien de blocs et d'objets le jeu a réellement chargés
      const nb = BlockTypes.getAll().filter((b) => b.id.startsWith("pv:")).length;
      const ni = ItemTypes.getAll().filter((i) => i.id.startsWith("pv:")).length;
      const okB = nb >= NB_BLOCS, okI = ni >= NB_OBJETS;
      p.sendMessage(`${C.gold}✦ Primévale ${VERSION} ${C.green}actif ${C.gray}— blocs ${okB ? C.green : C.red}${nb}/${NB_BLOCS}${C.gray}, objets ${okI ? C.green : C.red}${ni}/${NB_OBJETS}`);
      if (!okB || !okI) {
        const missing = ["pv:pierre_echo", "pv:minerai_orvane", "pv:cuve", "pv:autel_arcanes", "pv:brique_lierre"].filter((id) => !BlockTypes.get(id));
        p.sendMessage(`${C.red}Certains éléments ne se sont pas chargés${missing.length ? " (ex. " + missing.join(", ") + ")" : ""}. ${C.gray}Active Paramètres → Créateur → Journal des erreurs de contenu et envoie une capture.`);
      }
    }, 20);
    if (p.getDynamicProperty("pv:intro")) return;
    p.setDynamicProperty("pv:intro", true);
    system.runTimeout(() => {
      if (p.isValid) intro(p);
    }, 40);
  });
  system.runInterval(scan, 100);
  world.afterEvents.playerInteractWithBlock.subscribe((e) => {
    if (e.block.typeId === "minecraft:chest" && e.player.dimension.id === "pv:primevale") discover(e.player, "ruines");
  });
}
