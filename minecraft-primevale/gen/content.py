"""Catalogue du contenu de Primévale : noms FR/EN, statistiques, recettes."""
import models as M

NS = 'pv'

# ------------------------------------------------------------------ minerais
# id, nom fr, nom en, matériau texture, socle, objet lâché, dimension
ORES = [
    ('minerai_sanguinite', 'Minerai de sanguinite', 'Sanguinite Ore', 'sanguinite', 'stone', 'sanguinite_brute', 'overworld'),
    ('minerai_sanguinite_abyssal', 'Minerai de sanguinite des abysses', 'Deepslate Sanguinite Ore', 'sanguinite', 'deepslate', 'sanguinite_brute', 'overworld'),
    ('minerai_orvane', "Minerai d'orvane", 'Orvane Ore', 'orvane', 'stone', 'eclat_orvane', 'overworld'),
    ('minerai_orvane_abyssal', "Minerai d'orvane des abysses", 'Deepslate Orvane Ore', 'orvane', 'deepslate', 'eclat_orvane', 'overworld'),
    ('minerai_astrite', "Minerai d'astrite", 'Astrite Ore', 'astrite', 'stone', 'astrite', 'overworld'),
    ('minerai_brasite', 'Minerai de brasite', 'Brasite Ore', 'brasite', 'netherrack', 'brasite_brute', 'nether'),
    ('minerai_cendrium', 'Minerai de cendrium', 'Cendrium Ore', 'cendrium', 'netherrack', 'cendrium', 'nether'),
    ('minerai_ambre', "Gisement d'ambre primordial", 'Primordial Amber Deposit', 'ambre', 'roche', 'ambre', 'primevale'),
    ('minerai_ossidrite', "Minerai d'ossidrite", 'Ossidrite Ore', 'ossidrite', 'roche', 'ossidrite_brute', 'primevale'),
    ('minerai_eclipsium', "Minerai d'éclipsium", 'Eclipsium Ore', 'eclipsium', 'deepslate', 'fragment_eclipsium', 'overworld'),
    ('minerai_celestine', 'Minerai de célestine', 'Celestine Ore', 'celeste', 'stone', 'celestine', 'ciel'),
    ('minerai_neantite', 'Minerai de néantite', 'Voidite Ore', 'neantite', 'endstone', 'neantite', 'end'),
    ('minerai_eclipsium_primitif', "Cœur d'éclipsium", 'Eclipsium Core', 'eclipsium', 'roche', 'fragment_eclipsium', 'primevale'),
]

# génération : feature id -> (bloc(s), nombre par veine, itérations, y min, y max, biome tag)
ORE_GEN = [
    ('sanguinite', [('pv:minerai_sanguinite', ['minecraft:stone', 'minecraft:granite', 'minecraft:diorite', 'minecraft:andesite']),
                    ('pv:minerai_sanguinite_abyssal', ['minecraft:deepslate', 'minecraft:tuff'])], 7, 6, -56, 24, 'overworld'),
    ('orvane', [('pv:minerai_orvane', ['minecraft:stone', 'minecraft:granite', 'minecraft:diorite', 'minecraft:andesite']),
                ('pv:minerai_orvane_abyssal', ['minecraft:deepslate', 'minecraft:tuff'])], 5, 4, -40, 48, 'overworld'),
    ('astrite', [('pv:minerai_astrite', ['minecraft:stone', 'minecraft:granite', 'minecraft:andesite'])], 3, 3, 70, 220, 'overworld'),
    ('fossile', [('pv:fossile', ['minecraft:stone', 'minecraft:deepslate', 'minecraft:tuff'])], 3, 2, -50, 40, 'overworld'),
    ('brasite', [('pv:minerai_brasite', ['minecraft:netherrack', 'minecraft:blackstone', 'minecraft:basalt'])], 6, 8, 10, 118, 'nether'),
    ('eclipsium', [('pv:minerai_eclipsium', ['minecraft:deepslate', 'minecraft:tuff'])], 1, 1, -63, -56, 'overworld'),
    ('neantite', [('pv:minerai_neantite', ['minecraft:end_stone'])], 4, 5, 10, 90, 'the_end'),
    ('cendrium', [('pv:minerai_cendrium', ['minecraft:netherrack', 'minecraft:soul_soil', 'minecraft:basalt'])], 4, 4, 10, 100, 'nether'),
]

# ------------------------------------------------------------------ matériaux
# id, fr, en, masque icône, matériau
MATERIALS = [
    ('sanguinite_brute', 'Sanguinite brute', 'Raw Sanguinite', 'raw', 'sanguinite'),
    ('lingot_sanguinite', 'Lingot de sanguinite', 'Sanguinite Ingot', 'ingot', 'sanguinite'),
    ('eclat_orvane', "Éclat d'orvane", 'Orvane Shard', 'gem', 'orvane'),
    ('astrite', 'Astrite', 'Astrite', 'gem', 'astrite'),
    ('brasite_brute', 'Brasite brute', 'Raw Brasite', 'raw', 'brasite'),
    ('lingot_brasite', 'Lingot de brasite', 'Brasite Ingot', 'ingot', 'brasite'),
    ('cendrium', 'Cendrium', 'Cendrium', 'gem', 'cendrium'),
    ('ambre', 'Ambre primordial', 'Primordial Amber', 'gem', 'ambre'),
    ('ossidrite_brute', 'Ossidrite brute', 'Raw Ossidrite', 'raw', 'ossidrite'),
    ('lingot_ossidrite', "Lingot d'ossidrite", 'Ossidrite Ingot', 'ingot', 'ossidrite'),
    ('fragment_fossile', 'Fragment de fossile', 'Fossil Fragment', 'fossil', 'os'),
    ('ecaille', 'Écaille de Cornebrume', 'Hornmist Scale', 'scale', 'ecailles'),
    ('fourrure', 'Fourrure de Laineux', 'Woolly Fur', 'fur', 'fourrure'),
    ('croc_gorvath', 'Croc de Gorvath', "Gorvath's Fang", 'tooth', 'gorvath'),
    ('coeur_givre', 'Cœur de givre', 'Frost Heart', 'gem', 'givre'),
    ('plume_pteronce', 'Plume de Ptéronce', 'Pteronce Feather', 'feather', 'plume'),
    ('corne', 'Corne', 'Horn', 'horn', 'os'),
    ('neantite', 'Néantite', 'Voidite', 'gem', 'neantite'),
    ('graisse_animale', 'Graisse animale', 'Animal Fat', 'raw', 'os'),
    ('soie', 'Soie d\'araignée', 'Spider Silk', 'fur', 'givre'),
    ('tissu', 'Tissu déchiré', 'Torn Cloth', 'fur', 'cuir'),
    ('os_poli', 'Os poli', 'Polished Bone', 'tooth', 'os'),
    ('glande_explosive', 'Glande explosive', 'Explosive Gland', 'gem', 'ecailles'),
    ('celestine', 'Célestine', 'Celestine', 'gem', 'celeste'),
    ('eclat_braise', 'Éclat de braise', 'Ember Shard', 'gem', 'braise'),
    ('coeur_magma', 'Cœur de magma', 'Magma Heart', 'gem', 'brasite'),
    ('ecaille_salamandre', 'Écaille de salamandre', 'Salamander Scale', 'scale', 'brasite'),
    ('fragment_meteore', 'Fragment de météore', 'Meteor Fragment', 'raw', 'netherite'),
    ('fragment_eclipsium', "Fragment d'éclipsium", 'Eclipsium Shard', 'gem', 'eclipsium'),
    ('lingot_eclipsium', "Lingot d'éclipsium", 'Eclipsium Ingot', 'ingot', 'eclipsium'),
]

STORAGE = [('sanguinite', 'lingot_sanguinite', 'metal'), ('orvane', 'eclat_orvane', 'gem'),
           ('astrite', 'astrite', 'gem'), ('brasite', 'lingot_brasite', 'metal'),
           ('cendrium', 'cendrium', 'gem'), ('ambre', 'ambre', 'gem'), ('ossidrite', 'lingot_ossidrite', 'metal'),
           ('eclipsium', 'lingot_eclipsium', 'metal'), ('celeste', 'celestine', 'gem')]
STORAGE_NAMES = {'sanguinite': ('Bloc de sanguinite', 'Block of Sanguinite'), 'orvane': ("Bloc d'orvane", 'Block of Orvane'),
                 'astrite': ("Bloc d'astrite", 'Block of Astrite'), 'brasite': ('Bloc de brasite', 'Block of Brasite'),
                 'cendrium': ('Bloc de cendrium', 'Block of Cendrium'), 'ambre': ("Bloc d'ambre", 'Block of Amber'),
                 'ossidrite': ("Bloc d'ossidrite", 'Block of Ossidrite'), 'eclipsium': ("Bloc d'éclipsium", 'Block of Eclipsium'), 'celeste': ('Bloc de célestine', 'Block of Celestine')}

SMELT = [('sanguinite_brute', 'lingot_sanguinite'), ('brasite_brute', 'lingot_brasite'), ('ossidrite_brute', 'lingot_ossidrite')]

# ------------------------------------------------------------------ outils
# matériau, objet de craft, nom fr (de/d'), tier tag, durabilité, efficacité, dégâts épée
TOOL_SETS = [
    ('sanguinite', 'lingot_sanguinite', 'de sanguinite', 'Sanguinite', 'minecraft:iron_tier', 480, 7, 7),
    ('orvane', 'eclat_orvane', "d'orvane", 'Orvane', 'minecraft:diamond_tier', 1400, 9, 8),
    ('brasite', 'lingot_brasite', 'de brasite', 'Brasite', 'minecraft:diamond_tier', 1700, 10, 9),
    ('ossidrite', 'lingot_ossidrite', "d'ossidrite", 'Ossidrite', 'minecraft:netherite_tier', 2400, 11, 10),
    ('eclipsium', 'lingot_eclipsium', "d'éclipsium", 'Eclipsium', 'minecraft:netherite_tier', 4200, 14, 13),
]
TOOLS = [('epee', 'Épée', 'Sword', 'sword'), ('pioche', 'Pioche', 'Pickaxe', 'pickaxe'), ('hache', 'Hache', 'Axe', 'axe'),
         ('pelle', 'Pelle', 'Shovel', 'shovel'), ('houe', 'Houe', 'Hoe', 'hoe')]

# armes primitives : id, fr, en, masque, mat, manche, dégâts, durabilité, recette
WEAPONS = [
    ('lance_os', "Lance d'os", 'Bone Spear', 'spear', 'os', 'bois', 7, 300,
     ([' F', ' B', 'S '], {'F': 'minecraft:flint', 'B': 'minecraft:bone', 'S': 'minecraft:stick'})),
    ('massue_os', "Massue d'os", 'Bone Club', 'club', 'os', 'bois', 8, 400,
     ([' BB', ' BB', 'S  '], {'B': 'minecraft:bone_block', 'S': 'minecraft:stick'})),
    ('gourdin', 'Gourdin primitif', 'Primitive Cudgel', 'club', 'bois', 'cuir', 6, 200,
     ([' L', ' L', 'S '], {'L': 'pv:tronc_fougere', 'S': 'minecraft:stick'})),
]

# ------------------------------------------------------------------ armures
# id, fr suffixe, en, matériau texture, objet craft, protections (casque, plastron, jambières, bottes), durabilité base, bonus fr
ARMORS = [
    ('bois', 'en bois', 'Wooden', 'bois', '#minecraft:planks', (1, 3, 2, 1), 6, 'Léger : Vitesse I'),
    ('sanguinite', 'de sanguinite', 'Sanguinite', 'sanguinite', 'lingot_sanguinite', (2, 6, 5, 2), 15, '+2 cœurs, Force la nuit'),
    ('orvane', "d'orvane", 'Orvane', 'orvane', 'eclat_orvane', (3, 7, 6, 3), 30, 'Respiration aquatique et Vitesse'),
    ('brasite', 'de brasite', 'Brasite', 'brasite', 'lingot_brasite', (3, 8, 6, 3), 34, 'Immunité au feu, brûle les attaquants'),
    ('ossidrite', "d'ossidrite", 'Ossidrite', 'ossidrite', 'lingot_ossidrite', (3, 8, 7, 3), 38, 'Résistance et Célérité'),
    ('ecailles', "d'écailles", 'Scale', 'ecailles', 'ecaille', (2, 6, 5, 2), 20, 'Saut et Vitesse dans Primévale'),
    ('fourrure', 'de fourrure', 'Fur', 'fourrure', 'fourrure', (2, 5, 4, 2), 12, 'Insensible au froid et au goudron'),
    ('gorvath', 'du Tyran', "Tyrant's", 'gorvath', 'croc_gorvath', (4, 9, 7, 4), 45, 'Régénération, Force et feu'),
    ('eclipsium', "d'éclipsium", 'Eclipsium', 'eclipsium', 'lingot_eclipsium', (5, 10, 8, 5), 60, 'Force II, Résistance II, vision, feu, double saut'),
]
PIECES = [('casque', 'Casque', 'Helmet', 'helmet', 'slot.armor.head', 'armor_head', 11, ['XXX', 'X X']),
          ('plastron', 'Plastron', 'Chestplate', 'chestplate', 'slot.armor.chest', 'armor_torso', 16, ['X X', 'XXX', 'XXX']),
          ('jambieres', 'Jambières', 'Leggings', 'leggings', 'slot.armor.legs', 'armor_legs', 15, ['XXX', 'X X', 'X X']),
          ('bottes', 'Bottes', 'Boots', 'boots', 'slot.armor.feet', 'armor_feet', 13, ['X X', 'X X'])]

# ------------------------------------------------------------------ nourriture
FOODS = [
    ('viande_crue', 'Viande primitive crue', 'Raw Primal Meat', 'meat', 'viande', 3, 0.3),
    ('viande_cuite', 'Viande primitive grillée', 'Grilled Primal Meat', 'meat', 'cuit', 8, 0.8),
    ('steak_colosse', 'Steak de Colossaure', 'Colossaur Steak', 'meat', 'cuit', 12, 1.0),
]

# ------------------------------------------------------------------ créatures
# Les profils déterminent le comportement (voir build.entity_bp)
def _q(*a, **k):
    return lambda: M.quadruped(*a, **k)


MOBS = {
    'moussard': dict(fr='Moussard', en='Mossboar', rig=_q('moussard', 10, 8, 14, 6, head=(7, 7, 6), tail=3, extras=[M.snout, M.boar_tusks]),
                     colors={'base': '#5f7a33', 'belly': '#8fa858', 'head': '#56702e', 'leg': '#3e3224', 'accent': '#2f4a1e', 'horn': '#e8dcc0', 'eye': '#f2a33a'},
                     pattern='spots', profile='mount', health=16, speed=0.25, size=(0.9, 0.9), home='overworld',
                     food=['minecraft:carrot', 'minecraft:potato', 'minecraft:beetroot'], loot=[('viande_crue', 1, 3)],
                     egg=('#5f7a33', '#e8dcc0')),
    'cerf_lanterne': dict(fr='Cerf-lanterne', en='Lantern Stag', rig=_q('cerf_lanterne', 8, 8, 16, 14, lw=2, head=(6, 6, 7), neck_up=6, tail=3, extras=[M.antlers]),
                          colors={'base': '#8a5a34', 'belly': '#e0c8a0', 'head': '#7a4e2c', 'leg': '#5a3a22', 'accent': '#e0c8a0', 'horn': '#d9d0bb', 'glow': '#ffd27a', 'eye': '#1a1a1a'},
                          pattern='spots', profile='passive', health=14, speed=0.3, size=(0.9, 1.6), home='overworld',
                          food=['minecraft:apple', 'minecraft:sweet_berries'], loot=[('viande_crue', 1, 2), ('corne', 0, 1)], egg=('#8a5a34', '#ffd27a')),
    'rodeur_cendres': dict(fr='Rôdeur des cendres', en='Ash Prowler', rig=lambda: M.prowler('rodeur_cendres'),
                           colors={'base': '#3a3634', 'belly': '#57524e', 'head': '#2e2a28', 'leg': '#24201e', 'accent': '#6e6864', 'eye': '#ff5a1f'},
                           pattern='stripes', profile='hostile', health=20, speed=0.32, damage=4, size=(0.7, 0.9), home='overworld',
                           loot=[('minecraft:bone', 0, 2), ('minecraft:charcoal', 0, 2)], egg=('#3a3634', '#ff5a1f')),
    'braisier': dict(fr='Braisier', en='Emberling', rig=lambda: M.blaze_like('braisier'),
                     colors={'base': '#b0421a', 'head': '#e8742a', 'accent': '#ffc36b', 'glow': '#ff8a2a', 'eye': '#fff0c0'},
                     profile='flyer_hostile', health=20, speed=0.25, damage=5, size=(0.7, 1.4), home='nether',
                     loot=[('brasite_brute', 0, 2), ('minecraft:blaze_powder', 0, 1)], egg=('#b0421a', '#ffc36b')),
    'colossaure': dict(fr='Colossaure', en='Colossaur', rig=lambda: M.sauropod('colossaure', 1.5),
                       colors={'base': '#55693a', 'belly': '#a0a878', 'head': '#4a5e32', 'leg': '#3e4f2a', 'accent': '#6e8a48', 'eye': '#f2a33a'},
                       pattern='stripes', profile='giant', health=160, speed=0.18, damage=10, size=(3.2, 4.5), home='primevale',
                       food=['pv:palmes_fougere', 'pv:fougere_geante'], loot=[('steak_colosse', 2, 5), ('minecraft:bone', 2, 4)],
                       egg=('#55693a', '#a0a878')),
    'cornebrume': dict(fr='Cornebrume', en='Hornmist', rig=_q('cornebrume', 12, 10, 18, 10, head=(10, 9, 9), tail=5, extras=[M.horns]),
                       colors={'base': '#8a6a3a', 'belly': '#c4a070', 'head': '#7a5a30', 'leg': '#5a442a', 'accent': '#c46d12', 'horn': '#efe2c8', 'eye': '#1a1a1a'},
                       pattern='scales', profile='mount_neutral', health=40, speed=0.24, damage=7, size=(1.4, 1.6), home='primevale',
                       food=['pv:fougere_geante', 'minecraft:wheat'], loot=[('viande_crue', 1, 3), ('ecaille', 1, 3)], egg=('#8a6a3a', '#efe2c8')),
    'laineux': dict(fr='Laineux des glaces', en='Frost Woolly', rig=_q('laineux', 14, 14, 20, 10, head=(9, 9, 8), tail=4, extras=[M.tusks, M.wool]),
                    colors={'base': '#6b5240', 'belly': '#8f7a62', 'head': '#5a4434', 'leg': '#3e2e22', 'accent': '#4a3a2e', 'horn': '#f5efe0', 'fur': '#8f6e52', 'eye': '#1a1a1a'},
                    profile='neutral', health=50, speed=0.22, damage=8, size=(1.8, 2.2), home='primevale',
                    food=['minecraft:wheat', 'minecraft:hay_block'], loot=[('fourrure', 1, 3), ('viande_crue', 1, 3)], egg=('#6b5240', '#f5efe0')),
    'pique_dos': dict(fr='Pique-dos', en='Spineback', rig=_q('pique_dos', 12, 9, 18, 7, head=(6, 6, 6), tail=9, extras=[M.plates]),
                      colors={'base': '#6e7a3a', 'belly': '#b4b07a', 'head': '#5e6a32', 'leg': '#4a5228', 'accent': '#5e6a32', 'horn': '#c46d12', 'eye': '#1a1a1a'},
                      pattern='spots', profile='neutral', health=40, speed=0.2, damage=6, size=(1.3, 1.3), home='primevale',
                      food=['pv:fougere_geante'], loot=[('ecaille', 1, 2), ('viande_crue', 1, 2)], egg=('#6e7a3a', '#c46d12')),
    'griffe_vive': dict(fr='Griffe-vive', en='Quickclaw', rig=lambda: M.theropod('griffe_vive', 0.8, crest=True),
                        colors={'base': '#a8552a', 'belly': '#e0b080', 'head': '#984a22', 'leg': '#6b3a1c', 'accent': '#2fb5a3', 'eye': '#f2dc6a'},
                        pattern='stripes', profile='raptor', health=18, speed=0.36, damage=4, size=(0.8, 1.2), home='primevale',
                        food=['pv:viande_crue', 'minecraft:beef', 'minecraft:porkchop'], loot=[('viande_crue', 0, 2), ('plume_pteronce', 0, 1)],
                        egg=('#a8552a', '#2fb5a3')),
    'croc_marais': dict(fr='Croc-de-marais', en='Mirefang', rig=_q('croc_marais', 10, 5, 22, 4, lw=3, head=(8, 5, 6), tail=0, extras=[M.croc_jaw]),
                        colors={'base': '#3a4a2a', 'belly': '#8a9a5a', 'head': '#34442a', 'leg': '#2a3420', 'accent': '#2a3420', 'horn': '#6b5a3a', 'eye': '#f2dc6a'},
                        pattern='scales', profile='hostile_amphibious', health=30, speed=0.22, damage=6, size=(1.2, 0.7), home='primevale',
                        loot=[('ecaille', 0, 2), ('viande_crue', 1, 2)], egg=('#3a4a2a', '#f2dc6a')),
    'pteronce': dict(fr='Ptéronce', en='Pteronce', rig=lambda: M.flyer('pteronce', 1.6),
                     colors={'base': '#6b4a3a', 'belly': '#c8a88a', 'head': '#5e3e30', 'leg': '#3a2a22', 'accent': '#e8742a', 'horn': '#e0c8b0', 'wing': '#8a5a44', 'eye': '#f2dc6a'},
                     profile='flyer_mount', health=24, speed=0.3, size=(1.4, 1.0), home='primevale',
                     food=['minecraft:cod', 'minecraft:salmon', 'pv:viande_crue'], loot=[('plume_pteronce', 1, 3)], egg=('#6b4a3a', '#e8742a')),
    'libellule': dict(fr='Libellule géante', en='Giant Dragonfly', rig=lambda: M.insect('libellule'),
                      colors={'base': '#2fb5a3', 'head': '#1f8a7f', 'wing': '#c8f0ff', 'eye': '#f2dc6a'},
                      profile='ambient_flyer', health=6, speed=0.4, size=(0.6, 0.3), home='primevale',
                      loot=[('ambre', 0, 1)], egg=('#2fb5a3', '#c8f0ff')),
    'mosaure': dict(fr='Mosaure', en='Mosaur', rig=lambda: M.swimmer('mosaure', 2.0),
                    colors={'base': '#2f4a5a', 'belly': '#a8c0c8', 'head': '#2a4252', 'accent': '#1f3440', 'eye': '#f2a33a'},
                    pattern='spots', profile='swim_hostile', health=50, speed=0.2, damage=7, size=(1.8, 1.0), home='primevale',
                    loot=[('viande_crue', 2, 4), ('minecraft:prismarine_shard', 0, 2)], egg=('#2f4a5a', '#a8c0c8')),
    'ammonite': dict(fr='Ammonite', en='Ammonite', rig=lambda: M.ammonite('ammonite'),
                     colors={'base': '#c49a6a', 'accent': '#8a5a3a', 'leg': '#e0b0a0', 'head': '#c49a6a', 'eye': '#1a1a1a'},
                     pattern='stripes', profile='swim_passive', health=6, speed=0.12, size=(0.5, 0.5), home='primevale',
                     loot=[('viande_crue', 0, 1), ('ambre', 0, 1)], egg=('#c49a6a', '#8a5a3a')),
    'trilobite': dict(fr='Trilobite', en='Trilobite', rig=lambda: M.trilobite('trilobite'),
                      colors={'base': '#6e6250', 'accent': '#8a7a62', 'leg': '#4a4034', 'head': '#5e5444', 'eye': '#1a1a1a'},
                      profile='critter', health=6, speed=0.15, size=(0.6, 0.3), home='primevale',
                      loot=[('fragment_fossile', 0, 1)], egg=('#6e6250', '#8a7a62')),
    'gorvath': dict(fr='Gorvath, Tyran de cendre', en='Gorvath, the Ash Tyrant', rig=lambda: M.theropod('gorvath', 2.4, crest=True),
                    colors={'base': '#2a1a16', 'belly': '#4a2a1e', 'head': '#22140f', 'leg': '#1a1110', 'accent': '#b8361a', 'eye': '#ff7a2a'},
                    pattern='stripes', profile='boss', health=450, speed=0.3, damage=14, size=(2.4, 4.0), home='primevale',
                    loot=[('croc_gorvath', 3, 5), ('lingot_ossidrite', 2, 4), ('ambre', 4, 8)], egg=('#2a1a16', '#b8361a')),
    'matriarche': dict(fr='La Matriarche de glace', en='The Ice Matriarch', rig=_q('matriarche', 20, 20, 30, 14, head=(12, 12, 10), tail=6, extras=[M.tusks, M.wool]),
                       colors={'base': '#4a6a8a', 'belly': '#b8dcf2', 'head': '#3a5a7a', 'leg': '#2a3a4a', 'accent': '#7aa6cc', 'horn': '#f2fbff', 'fur': '#9cc2e0', 'eye': '#a6f5ff'},
                       profile='boss', health=380, speed=0.24, damage=12, size=(2.8, 3.4), home='primevale',
                       loot=[('coeur_givre', 1, 1), ('fourrure', 6, 10)], egg=('#4a6a8a', '#f2fbff')),
}

MOBS.update({
    'herisson': dict(fr='Hérisson-ronce', en='Bramble Hedgehog', rig=_q('herisson', 6, 5, 8, 2, lw=2, head=(4, 4, 4), tail=0, extras=[M.snout, M.spikes]),
                     colors={'base': '#6b5240', 'belly': '#c8b090', 'head': '#c8a880', 'leg': '#4a3a2e', 'accent': '#3a2a22', 'horn': '#e8dcc0', 'eye': '#111111'},
                     profile='critter', health=8, speed=0.2, size=(0.5, 0.5), home='overworld',
                     food=['minecraft:sweet_berries'], loot=[('minecraft:bone', 0, 1)], egg=('#6b5240', '#e8dcc0')),
    'lynx_pins': dict(fr='Lynx des pins', en='Pine Lynx', rig=_q('lynx_pins', 6, 7, 14, 9, lw=2, head=(6, 6, 6), tail=4, extras=[M.ears]),
                      colors={'base': '#b08a5a', 'belly': '#efe2c8', 'head': '#a07a4a', 'leg': '#8a6a42', 'accent': '#2a2018', 'eye': '#7ac84a', 'pattern': '#6b4a2a'},
                      pattern='spots', profile='neutral', health=18, speed=0.33, damage=4, size=(0.7, 0.9), home='overworld',
                      food=['minecraft:cod', 'minecraft:salmon'], loot=[('minecraft:leather', 0, 2)], egg=('#b08a5a', '#2a2018')),
    'crapaud_lune': dict(fr='Crapaud-lune', en='Moon Toad', rig=_q('crapaud_lune', 7, 4, 7, 2, lw=2, head=(6, 3, 4), tail=0, extras=[M.glow_spots]),
                         colors={'base': '#4a6a3a', 'belly': '#c8d0a0', 'head': '#4a6a3a', 'leg': '#3a5a2e', 'accent': '#2a4a22', 'glow': '#c8f0ff', 'eye': '#f2dc6a'},
                         pattern='spots', profile='critter', health=8, speed=0.18, size=(0.5, 0.4), home='overworld',
                         food=['minecraft:slime_ball'], loot=[('minecraft:slime_ball', 0, 1)], egg=('#4a6a3a', '#c8f0ff')),
    'scarabee': dict(fr='Scarabée des dunes', en='Dune Scarab', rig=_q('scarabee', 10, 5, 12, 3, lw=2, head=(6, 4, 4), tail=0, extras=[M.beetle]),
                     colors={'base': '#2a3a4a', 'belly': '#1a2028', 'head': '#1a2a3a', 'leg': '#14181e', 'accent': '#3f8aa8', 'horn': '#c9a73a', 'eye': '#ff5a1f'},
                     profile='hostile', health=22, speed=0.27, damage=5, size=(0.9, 0.6), home='overworld',
                     loot=[('minecraft:string', 0, 2), ('astrite', 0, 1)], egg=('#2a3a4a', '#c9a73a')),
})

# oiseaux en vol groupé (déplacés par script)
BIRDS = {
    'hirondelle': dict(fr='Hirondelle', en='Swallow', colors={'base': '#1f2a44', 'belly': '#e8e0d0', 'head': '#1a2238', 'leg': '#222222', 'accent': '#b84a2a', 'horn': '#333333', 'wing': '#26324e', 'eye': '#111111'}),
    'corbeau': dict(fr='Corbeau', en='Raven', colors={'base': '#1a1a1e', 'belly': '#2a2a30', 'head': '#141418', 'leg': '#222222', 'accent': '#2a2a30', 'horn': '#3a3a40', 'wing': '#202026', 'eye': '#c8a040'}),
    'mouette': dict(fr='Mouette', en='Gull', colors={'base': '#f0f0f0', 'belly': '#ffffff', 'head': '#f8f8f8', 'leg': '#e8a040', 'accent': '#8a8a90', 'horn': '#f2c040', 'wing': '#c8ccd4', 'eye': '#111111'}),
}

# sacs : id, fr, en, cases, couleurs
SACS = [
    ('sac_cuir', 'Sac à dos en cuir', 'Leather Backpack', 9, {'base': '#8a5a34', 'accent': '#6b4428', 'leg': '#5a3a22', 'horn': '#c9a73a'}),
    ('sac_renforce', 'Sac à dos renforcé', 'Reinforced Backpack', 18, {'base': '#6b5a4a', 'accent': '#9a9a9a', 'leg': '#4a3a2e', 'horn': '#d0d0d0'}),
    ('sac_primeval', 'Sac de Primévale', 'Primevale Backpack', 27, {'base': '#8f7a62', 'accent': '#c46d12', 'leg': '#54453a', 'horn': '#f2a33a'}),
]
RESERVE_CASES = 9
RESERVE_PRIX = 10  # lingots de fer par case

# sons : (ambiant, blessé, mort, hauteur min, max)
SOUNDS = {
    'moussard': ('mob.pig.say', 'mob.pig.say', 'mob.pig.death', 0.6, 0.8),
    'cerf_lanterne': ('mob.goat.ambient', 'mob.goat.hurt', 'mob.goat.death', 0.8, 1.0),
    'rodeur_cendres': ('mob.wolf.growl', 'mob.wolf.hurt', 'mob.wolf.death', 0.6, 0.8),
    'braisier': ('mob.blaze.breathe', 'mob.blaze.hit', 'mob.blaze.death', 1.1, 1.3),
    'colossaure': ('mob.sniffer.idle', 'mob.sniffer.hurt', 'mob.sniffer.death', 0.4, 0.55),
    'cornebrume': ('mob.ravager.ambient', 'mob.ravager.hurt', 'mob.ravager.death', 0.9, 1.1),
    'laineux': ('mob.camel.ambient', 'mob.camel.hurt', 'mob.camel.death', 0.5, 0.65),
    'pique_dos': ('mob.armadillo.ambient', 'mob.armadillo.hurt', 'mob.armadillo.death', 0.6, 0.8),
    'griffe_vive': ('mob.fox.screech', 'mob.fox.hurt', 'mob.fox.death', 0.8, 1.0),
    'croc_marais': ('mob.hoglin.ambient', 'mob.hoglin.hurt', 'mob.hoglin.death', 0.5, 0.7),
    'pteronce': ('mob.phantom.idle', 'mob.phantom.hurt', 'mob.phantom.death', 0.8, 1.0),
    'libellule': ('mob.silverfish.say', 'mob.silverfish.hit', 'mob.silverfish.kill', 1.5, 1.8),
    'mosaure': ('mob.dolphin.idle', 'mob.dolphin.hurt', 'mob.dolphin.death', 0.45, 0.6),
    'ammonite': ('mob.squid.ambient', 'mob.squid.hurt', 'mob.squid.death', 1.0, 1.2),
    'trilobite': ('mob.silverfish.say', 'mob.silverfish.hit', 'mob.silverfish.kill', 0.8, 1.0),
    'gorvath': ('mob.ravager.roar', 'mob.ravager.hurt', 'mob.enderdragon.death', 0.45, 0.55),
    'matriarche': ('mob.goat.ambient.screamer', 'mob.goat.hurt.screamer', 'mob.goat.death.screamer', 0.45, 0.55),
    'herisson': ('mob.armadillo.ambient', 'mob.armadillo.hurt', 'mob.armadillo.death', 1.4, 1.6),
    'lynx_pins': ('mob.ocelot.idle', 'mob.cat.hit', 'mob.ocelot.death', 0.8, 0.95),
    'crapaud_lune': ('mob.frog.ambient', 'mob.frog.hurt', 'mob.frog.death', 0.7, 0.85),
    'scarabee': ('mob.spider.say', 'mob.spider.say', 'mob.spider.death', 0.6, 0.75),
    'hirondelle': ('mob.parrot.idle', 'mob.parrot.hurt', 'mob.parrot.death', 1.5, 1.8),
    'corbeau': ('mob.parrot.idle', 'mob.parrot.hurt', 'mob.parrot.death', 0.6, 0.75),
    'mouette': ('mob.parrot.idle', 'mob.parrot.hurt', 'mob.parrot.death', 1.05, 1.25),
}

MOBS['rampe_ombre'] = dict(fr="Rampe-ombre", en='Shadowcrawler', rig=_q('rampe_ombre', 8, 5, 18, 5, lw=2, head=(6, 4, 7), tail=10, extras=[M.spikes]),
    colors={'base': '#1e1a24', 'belly': '#2e2838', 'head': '#18141e', 'leg': '#120e16', 'accent': '#2a2434', 'horn': '#c46d12', 'eye': '#ffc36b'},
    pattern='stripes', profile='hostile', health=26, speed=0.3, damage=5, size=(0.9, 0.6), home='primevale',
    loot=[('ambre', 0, 2), ('minecraft:bone', 0, 2)], egg=('#1e1a24', '#ffc36b'))
SOUNDS['rampe_ombre'] = ('mob.endermen.idle', 'mob.warden.hurt', 'mob.warden.death', 1.3, 1.5)

MOBS['salamandre'] = dict(fr='Salamandre de braise', en='Ember Salamander', rig=_q('salamandre', 7, 4, 16, 3, lw=2, head=(6, 3, 6), tail=10, extras=[M.spikes]),
    colors={'base': '#b0421a', 'belly': '#ffc36b', 'head': '#a03a16', 'leg': '#6b2410', 'accent': '#1a1110', 'horn': '#ffd27a', 'eye': '#fff0c0', 'pattern': '#1a1110'},
    pattern='spots', profile='neutral', health=24, speed=0.25, damage=5, size=(0.8, 0.5), home='nether',
    food=['minecraft:magma_cream'], loot=[('ecaille_salamandre', 1, 2), ('minecraft:magma_cream', 0, 1)], egg=('#b0421a', '#1a1110'))
MOBS['spectre_neant'] = dict(fr='Spectre du Néant', en='Void Wraith', rig=lambda: M.flyer('spectre_neant', 1.3, beak=False, wing=16),
    colors={'base': '#1a1030', 'belly': '#3a2a6a', 'head': '#120a24', 'leg': '#1a1030', 'accent': '#7a5ac8', 'horn': '#d8c8ff', 'wing': '#2a1a4a', 'eye': '#d8c8ff'},
    profile='flyer_hostile', health=30, speed=0.3, damage=6, size=(1.0, 0.8), home='end',
    loot=[('neantite', 0, 2), ('minecraft:ender_pearl', 0, 1)], egg=('#1a1030', '#7a5ac8'))
SOUNDS['salamandre'] = ('mob.hoglin.ambient', 'mob.hoglin.hurt', 'mob.hoglin.death', 1.4, 1.6)
SOUNDS['spectre_neant'] = ('mob.endermen.idle', 'mob.phantom.hurt', 'mob.phantom.death', 0.6, 0.8)

# ------------------------------------------------------------------ monde des Géants (créatures à l'échelle du décor)
MOBS.update({
    'fourmi_geante': dict(fr='Fourmi géante', en='Giant Ant', rig=lambda: M.bug('fourmi_geante', 2.6),
        colors={'base': '#3a1a12', 'belly': '#4a2418', 'head': '#2a120c', 'leg': '#1a0c08', 'accent': '#5a2a1c', 'horn': '#1a0c08', 'eye': '#111111'},
        profile='neutral', health=40, speed=0.3, damage=6, size=(2.0, 1.6), home='geant',
        food=['minecraft:sugar'], loot=[('pollen_dore', 0, 2), ('minecraft:sugar', 1, 3)], egg=('#3a1a12', '#5a2a1c')),
    'coccinelle': dict(fr='Coccinelle géante', en='Giant Ladybug', rig=lambda: M.bug('coccinelle', 3.2, segs=((5, 4, 4), (10, 7, 12)), dome=True, leg_len=5),
        colors={'base': '#1a1a1a', 'belly': '#222222', 'head': '#141414', 'leg': '#0e0e0e', 'accent': '#d02a1e', 'horn': '#111111', 'eye': '#ffffff', 'pattern': '#111111'},
        pattern='spots', profile='mount', health=50, speed=0.24, size=(2.8, 2.0), home='geant',
        food=['minecraft:sugar', 'pv:pollen_dore'], tame=['pv:pollen_dore'], seat=2.3,
        loot=[('pollen_dore', 1, 2), ('elytre_coccinelle', 1, 2)], egg=('#d02a1e', '#111111')),
    'escargot_geant': dict(fr='Escargot géant', en='Giant Snail', rig=lambda: M.snail('escargot_geant', 2.4),
        colors={'base': '#a89a7a', 'belly': '#c8bc9a', 'head': '#a89a7a', 'leg': '#8a7a5a', 'accent': '#8a5a34', 'horn': '#6b5a3a', 'glow': '#c46d12', 'eye': '#111111'},
        profile='giant', health=80, speed=0.12, damage=4, size=(2.6, 3.0), home='geant',
        food=['minecraft:melon_slice', 'minecraft:kelp'], tame=['minecraft:melon_slice'], seat=3.6, seats=2,
        loot=[('goutte_rosee', 1, 3), ('minecraft:slime_ball', 1, 3)], egg=('#a89a7a', '#8a5a34')),
    'araignee_colossale': dict(fr='Araignée colossale', en='Colossal Spider', rig=lambda: M.bug('araignee_colossale', 3.4, legs=8, segs=((6, 5, 6), (10, 8, 12)), leg_len=12),
        colors={'base': '#2a2420', 'belly': '#3a322c', 'head': '#1e1a16', 'leg': '#1a1612', 'accent': '#4a3a2e', 'horn': '#c8a040', 'eye': '#ff3a1f', 'pattern': '#4a3a2e'},
        pattern='stripes', profile='hostile', health=70, speed=0.32, damage=9, size=(3.6, 2.0), home='geant',
        loot=[('minecraft:string', 3, 8), ('minecraft:spider_eye', 1, 2)], egg=('#2a2420', '#ff3a1f')),
    'abeille_titan': dict(fr='Abeille titanesque', en='Titan Bee', rig=lambda: M.flyer('abeille_titan', 2.2, beak=False, wing=12),
        colors={'base': '#f2c040', 'belly': '#1a1a1a', 'head': '#1a1a1a', 'leg': '#1a1a1a', 'accent': '#1a1a1a', 'wing': '#e8f4ff', 'eye': '#111111', 'pattern': '#1a1a1a'},
        pattern='stripes', profile='flyer_neutral', health=30, speed=0.3, damage=6, size=(2.0, 1.6), home='geant',
        loot=[('miel_titan', 1, 2), ('minecraft:honeycomb', 1, 3), ('pollen_dore', 1, 2)], egg=('#f2c040', '#1a1a1a')),
    'chouette': dict(fr='Chouette des bois', en='Wood Owl', rig=lambda: M.flyer('chouette', 0.8, beak=False, wing=9),
        colors={'base': '#8a6a4a', 'belly': '#e0c8a0', 'head': '#7a5a3a', 'leg': '#c8a040', 'accent': '#5a4030', 'wing': '#6b5038', 'eye': '#f2c040', 'pattern': '#5a4030'},
        pattern='spots', profile='ambient_flyer', health=8, speed=0.3, size=(0.6, 0.7), home='overworld',
        loot=[('minecraft:feather', 1, 2)], egg=('#8a6a4a', '#f2c040')),
})
SOUNDS.update({
    'fourmi_geante': ('mob.silverfish.say', 'mob.silverfish.hit', 'mob.silverfish.kill', 0.45, 0.55),
    'coccinelle': ('mob.bee.loop', 'mob.armadillo.hurt', 'mob.armadillo.death', 0.6, 0.7),
    'escargot_geant': ('mob.slime.small', 'mob.slime.small', 'mob.slime.death', 0.5, 0.6),
    'araignee_colossale': ('mob.spider.say', 'mob.spider.say', 'mob.spider.death', 0.4, 0.5),
    'abeille_titan': ('mob.bee.loop', 'mob.bee.hurt', 'mob.bee.death', 0.45, 0.55),
    'chouette': ('mob.parrot.idle', 'mob.parrot.hurt', 'mob.parrot.death', 0.5, 0.6),
})
MATERIALS += [
    ('pollen_dore', 'Pollen doré', 'Golden Pollen', 'raw', 'astrite'),
    ('goutte_rosee', 'Goutte de rosée géante', 'Giant Dewdrop', 'gem', 'eau'),
    ('elytre_coccinelle', 'Élytre de coccinelle', 'Ladybug Elytron', 'scale', 'sanguinite'),
]

# ------------------------------------------------------------------ nouveautés : ciel, Nether, dimensions
MOBS.update({
    'raie_celeste': dict(fr='Raie céleste', en='Sky Manta', rig=lambda: M.manta('raie_celeste', 2.2),
        colors={'base': '#3f86d8', 'belly': '#e8f4ff', 'head': '#2f6ab8', 'leg': '#2f6ab8', 'accent': '#8ec8ff', 'wing': '#5a9ae8', 'eye': '#f2fbff', 'pattern': '#8ec8ff'},
        pattern='spots', profile='flyer_mount', health=30, speed=0.3, size=(2.4, 0.8), home='ciel',
        food=['pv:celestine'], tame=['pv:celestine'], seat=0.7, loot=[('celestine', 0, 1), ('minecraft:phantom_membrane', 0, 2)], egg=('#3f86d8', '#f2fbff')),
    'golem_magma': dict(fr='Golem de magma', en='Magma Golem', rig=lambda: M.golem('golem_magma', 1.6),
        colors={'base': '#2a1a16', 'belly': '#3a2218', 'head': '#22140f', 'leg': '#1a1110', 'accent': '#3a2218', 'glow': '#ff7a2a', 'eye': '#ffc36b', 'pattern': '#ff5a1f'},
        pattern='spots', profile='hostile', health=60, speed=0.22, damage=10, size=(1.6, 3.4), home='nether',
        loot=[('coeur_magma', 0, 1), ('minecraft:magma_cream', 1, 3), ('eclat_braise', 1, 2)], egg=('#2a1a16', '#ff7a2a')),
    'chauve_souris_cendre': dict(fr='Chauve-souris de cendre', en='Ash Bat', rig=lambda: M.flyer('chauve_souris_cendre', 0.7, beak=False, wing=10),
        colors={'base': '#3a3634', 'belly': '#57524e', 'head': '#2e2a28', 'leg': '#24201e', 'accent': '#ff5a1f', 'wing': '#2e2a28', 'eye': '#ff5a1f'},
        profile='ambient_flyer', health=6, speed=0.35, size=(0.6, 0.6), home='nether',
        loot=[('eclat_braise', 0, 1)], egg=('#3a3634', '#ff5a1f')),
    'ankylo': dict(fr='Ankylo', en='Ankylo', rig=_q('ankylo', 14, 8, 20, 6, head=(7, 6, 6), tail=12, extras=[M.plates]),
        colors={'base': '#6b5a3a', 'belly': '#a89a7a', 'head': '#5a4a2e', 'leg': '#4a3a24', 'accent': '#3a2e1c', 'horn': '#c9a73a', 'eye': '#111111'},
        pattern='scales', profile='neutral', health=70, speed=0.16, damage=9, size=(1.6, 1.3), home='primevale',
        food=['pv:fougere_geante'], loot=[('ecaille', 2, 4), ('viande_crue', 1, 3)], egg=('#6b5a3a', '#c9a73a')),
    'ichtyo': dict(fr='Ichtyo', en='Ichthyo', rig=lambda: M.swimmer('ichtyo', 1.4),
        colors={'base': '#4a7a9a', 'belly': '#d8e8f2', 'head': '#3a6a8a', 'accent': '#2a4a6a', 'eye': '#f2dc6a'},
        profile='swim_passive', health=20, speed=0.25, size=(1.2, 0.8), home='primevale',
        loot=[('viande_crue', 1, 2)], egg=('#4a7a9a', '#d8e8f2')),
    'ver_geant': dict(fr='Ver de terre géant', en='Giant Earthworm', rig=lambda: M.swimmer('ver_geant', 2.0, flippers=False),
        colors={'base': '#c87a7a', 'belly': '#e8a0a0', 'head': '#b86a6a', 'accent': '#a85a5a', 'eye': '#c87a7a'},
        pattern='stripes', profile='critter', health=30, speed=0.1, size=(1.8, 0.8), home='geant',
        loot=[('minecraft:slime_ball', 1, 3)], egg=('#c87a7a', '#a85a5a')),
    'scarabee_dore': dict(fr='Scarabée doré', en='Golden Beetle', rig=lambda: M.bug('scarabee_dore', 2.4, segs=((5, 4, 4), (10, 7, 12)), dome=True, leg_len=5),
        colors={'base': '#7a5a0a', 'belly': '#5a4208', 'head': '#5a4208', 'leg': '#3a2a06', 'accent': '#f8d64a', 'horn': '#fffac0', 'eye': '#111111'},
        profile='critter', health=24, speed=0.22, size=(2.0, 1.4), home='geant',
        loot=[('minecraft:gold_ingot', 1, 3), ('minecraft:gold_nugget', 3, 8)], egg=('#f8d64a', '#7a5a0a')),
})
SOUNDS.update({
    'raie_celeste': ('mob.dolphin.idle', 'mob.phantom.hurt', 'mob.phantom.death', 0.6, 0.75),
    'golem_magma': ('mob.irongolem.walk', 'mob.irongolem.hit', 'mob.irongolem.death', 0.55, 0.65),
    'chauve_souris_cendre': ('mob.bat.idle', 'mob.bat.hurt', 'mob.bat.death', 0.7, 0.8),
    'ankylo': ('mob.ravager.ambient', 'mob.ravager.hurt', 'mob.ravager.death', 0.6, 0.7),
    'ichtyo': ('mob.dolphin.idle', 'mob.dolphin.hurt', 'mob.dolphin.death', 0.8, 0.95),
    'ver_geant': ('mob.slime.small', 'mob.slime.small', 'mob.slime.death', 0.4, 0.5),
    'scarabee_dore': ('mob.armadillo.ambient', 'mob.armadillo.hurt', 'mob.armadillo.death', 0.9, 1.1),
})

EGGS = ['cornebrume', 'colossaure', 'griffe_vive', 'pteronce', 'laineux', 'pique_dos', 'moussard']

# ------------------------------------------------------------------ biomes
BIOMES = {
    'prairie_moussue': dict(fr='Prairie moussue', targets=['plains', 'sunflower_plains', 'meadow'], amount=0.3, freq=1.0, dim='minecraft:overworld',
                            top='minecraft:moss_block', mid='minecraft:dirt', found='minecraft:stone', temp=0.8, downfall=0.6,
                            tags=['animal', 'monster', 'overworld', 'plains', 'pv_prairie'], sky='#8fd0ff', fog='#c8e8c0', water='#3fa88a', grass='#6e9b3f'),
    'foret_lanterne': dict(fr='Forêt-lanterne', targets=['forest', 'birch_forest', 'flower_forest'], amount=0.3, freq=1.0, dim='minecraft:overworld',
                           top='minecraft:grass_block', mid='minecraft:dirt', found='minecraft:stone', temp=0.7, downfall=0.8,
                           tags=['animal', 'monster', 'overworld', 'forest', 'pv_lanterne'], sky='#f2c890', fog='#f0d8a8', water='#3f86c4', grass='#8aa83a'),
    'cendrelande': dict(fr='Cendrelande', targets=['savanna', 'desert', 'savanna_plateau'], amount=0.25, freq=0.8, dim='minecraft:overworld',
                        top='pv:cendre', mid='pv:cendre', found='minecraft:stone', temp=1.4, downfall=0.0,
                        tags=['monster', 'overworld', 'pv_cendrelande'], sky='#a89a8a', fog='#8a7a6e', water='#5a6a6a', grass='#8a8060'),
    'forge_brasite': dict(fr='Forge de brasite', targets=['hell'], amount=0.35, freq=1.0, dim='minecraft:nether',
                          top='minecraft:blackstone', mid='minecraft:blackstone', found='minecraft:netherrack', temp=2.0, downfall=0.0,
                          tags=['nether', 'monster', 'pv_forge'], sky='#330808', fog='#5a1a08', water='#ff5a1f', grass='#bfb755', nether=True),
}

# sous-biomes de Primévale (générés par script) : nom, brouillard (couleur air)
PRIMEVALE_BIOMES = {
    'jungle': ('Jungle de fougères géantes', '#9ab86a'),
    'plaines': ('Plaines à herbes hautes', '#e8c890'),
    'marais': ('Marais de goudron', '#6a6a4a'),
    'volcan': ('Champs volcaniques', '#8a3a1a'),
    'toundra': ('Toundra glaciaire', '#d8e8f2'),
    'recif': ('Récifs anciens', '#7ac8d8'),
}

# ------------------------------------------------------------------ rareté (couleur du nom)
RARITY = {'sanguinite': 'uncommon', 'orvane': 'rare', 'brasite': 'rare', 'ossidrite': 'epic', 'eclipsium': 'epic',
          'ecailles': 'uncommon', 'fourrure': 'uncommon', 'gorvath': 'epic'}

# ------------------------------------------------------------------ marteaux (minage 3 x 3)
# id matériau, fr, en, palette, objet de craft, rareté, tier, durabilité, efficacité, dégâts, libellé de rareté
HAMMERS = [
    ('pierre', 'Marteau de pierre', 'Stone Hammer', 'pierre', 'minecraft:cobblestone', 'common', 'minecraft:stone_tier', 260, 3, 5, 'Commun', 3, 1),
    ('fer', 'Marteau de fer', 'Iron Hammer', 'fer', 'minecraft:iron_ingot', 'common', 'minecraft:iron_tier', 500, 5, 6, 'Commun', 3, 1),
    ('or', "Marteau d'or", 'Golden Hammer', 'or', 'minecraft:gold_ingot', 'uncommon', 'minecraft:gold_tier', 180, 9, 5, 'Peu commun', 3, 1),
    ('sanguinite', 'Marteau de sanguinite', 'Sanguinite Hammer', 'sanguinite', 'pv:lingot_sanguinite', 'uncommon', 'minecraft:iron_tier', 900, 6, 7, 'Peu commun', 3, 1),
    ('diamant', 'Marteau de diamant', 'Diamond Hammer', 'diamant', 'minecraft:diamond', 'rare', 'minecraft:diamond_tier', 2600, 7, 8, 'Rare', 4, 1),
    ('orvane', "Marteau d'orvane", 'Orvane Hammer', 'orvane', 'pv:eclat_orvane', 'rare', 'minecraft:diamond_tier', 2800, 8, 8, 'Rare', 4, 1),
    ('brasite', 'Marteau de brasite', 'Brasite Hammer', 'brasite', 'pv:lingot_brasite', 'rare', 'minecraft:diamond_tier', 3200, 8, 9, 'Rare', 4, 1),
    ('netherite', 'Marteau de netherite', 'Netherite Hammer', 'netherite', None, 'epic', 'minecraft:netherite_tier', 4000, 9, 10, 'Épique', 5, 1),
    ('ossidrite', "Marteau d'ossidrite", 'Ossidrite Hammer', 'ossidrite', 'pv:lingot_ossidrite', 'epic', 'minecraft:netherite_tier', 4600, 9, 11, 'Épique', 5, 1),
    ('eclipsium', "Marteau d'éclipsium", 'Eclipsium Hammer', 'eclipsium', 'pv:lingot_eclipsium', 'epic', 'minecraft:netherite_tier', 8000, 12, 14, 'Mythique', 5, 3),
]

# ------------------------------------------------------------------ enchantements runiques (gérés par script)
# id, fr, en, couleur accent (palette), niveau max, ingrédient de la rune
RUNES = [
    ('vampirisme', 'Vampirisme', 'Vampirism', 'sanguinite', 3, 'minecraft:fermented_spider_eye'),
    ('foudre', 'Foudre', 'Thunder', 'astrite', 2, 'minecraft:lightning_rod'),
    ('givre', 'Givre', 'Frost', 'givre', 2, 'minecraft:blue_ice'),
    ('fonte', 'Fonte', 'Smelting', 'brasite', 1, 'minecraft:blast_furnace'),
    ('magnetisme', 'Magnétisme', 'Magnetism', 'fer', 1, 'minecraft:compass'),
    ('prospecteur', 'Prospecteur', 'Prospector', 'ambre', 3, 'pv:astrite'),
    ('vigueur', 'Vigueur', 'Vigor', 'ecailles', 2, 'minecraft:golden_apple'),
    ('plume', 'Plume', 'Feather Fall+', 'plume', 1, 'pv:plume_pteronce'),
    ('vision', 'Vision', 'Sight', 'orvane', 1, 'minecraft:golden_carrot'),
]
