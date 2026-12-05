"""Génère l'add-on Primévale (pack de comportement + pack de ressources) et le .mcaddon.

Usage : python3 gen/build.py   (depuis minecraft-primevale/)
"""
import json
import os
import shutil
import struct
import subprocess
import sys
import uuid
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pixel as P            # noqa: E402
import models as M           # noqa: E402
import content as K          # noqa: E402

ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'build')
BP = os.path.join(OUT, 'Primevale_BP')
RP = os.path.join(OUT, 'Primevale_RP')
DIST = os.path.join(ROOT, 'dist')
VERSION = [1, 19, 0]  # à augmenter à CHAQUE nouvelle version, sinon Minecraft garde l'ancienne
MIN_ENGINE = [1, 26, 50]
NS = 'pv'

# UUID stables (dérivés d'un espace de noms) pour que les mises à jour remplacent l'ancienne version
U = lambda s: str(uuid.uuid5(uuid.UUID('6f1c8a52-3b0e-4f5e-9d61-7a2c41b0e8aa'), s))

LANG_FR, LANG_EN = {}, {}
TERRAIN, ITEMTEX, BLOCK_SOUNDS, FLIPBOOK = {}, {}, {}, []


def wjson(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)


def wpng(path, img):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path)


def lang(key, fr, en=None):
    LANG_FR[key] = fr
    LANG_EN[key] = en or fr


def ident(x):
    return x if ':' in x else f'{NS}:{x}'


# ================================================================== textures
def tex_block(name, img):
    wpng(f'{RP}/textures/blocks/{name}.png', img)
    TERRAIN[f'pv_{name}'] = {'textures': f'textures/blocks/{name}'}
    return f'pv_{name}'


def tex_item(name, img):
    wpng(f'{RP}/textures/items/{name}.png', img)
    ITEMTEX[f'pv_{name}'] = {'textures': f'textures/items/{name}'}
    return f'pv_{name}'


# ================================================================== blocs
def block(bid, fr, en, textures, *, sound='stone', hardness=1.5, tool='pickaxe', loot=None, light=0,
          category='nature', group=None, extra=None, states=None, permutations=None, traits=None,
          render='opaque', map_color='#777777', geometry=None, transparent=False, tags=None):
    comps = {
        'minecraft:destructible_by_mining': {'seconds_to_destroy': hardness} if hardness is not False else False,
        'minecraft:destructible_by_explosion': {'explosion_resistance': max(1, hardness * 3) if hardness else 1200},
        'minecraft:map_color': map_color,
    }
    if hardness is False:
        comps['minecraft:destructible_by_mining'] = False
        comps['minecraft:destructible_by_explosion'] = False
    t = list(tags or [])
    if tool == 'pickaxe':
        t += ['minecraft:is_pickaxe_item_destructible']
    elif tool == 'axe':
        t += ['minecraft:is_axe_item_destructible']
    elif tool == 'shovel':
        t += ['minecraft:is_shovel_item_destructible']
    elif tool == 'hoe':
        t += ['minecraft:is_hoe_item_destructible']
    if t:
        comps['minecraft:tags'] = sorted(set(t))  # format officiel : tableau d'étiquettes « espace:nom »
    if isinstance(textures, str):
        mi = {'*': {'texture': textures, 'render_method': render}}
    else:
        mi = {k: {'texture': v, 'render_method': render} for k, v in textures.items()}
    comps['minecraft:material_instances'] = mi
    # format 1.26 : la forme est obligatoire, même pour un cube plein
    comps['minecraft:geometry'] = geometry or 'minecraft:geometry.full_block'
    if light:
        comps['minecraft:light_emission'] = light
    if transparent:
        comps['minecraft:light_dampening'] = 0
    if loot is not None:
        comps['minecraft:loot'] = loot
    if extra:
        comps.update(extra)
    desc = {'identifier': ident(bid), 'menu_category': {'category': category}}
    if group:
        desc['menu_category']['group'] = group
    if states:
        desc['states'] = states
    if traits:
        desc['traits'] = traits
    data = {'format_version': '1.26.20', 'minecraft:block': {'description': desc, 'components': comps}}
    if permutations:
        data['minecraft:block']['permutations'] = permutations
    wjson(f'{BP}/blocks/{bid}.json', data)
    BLOCK_SOUNDS[ident(bid)] = {'sound': sound}
    lang(f'tile.{ident(bid)}.name', fr, en)


def loot_block(name, entries):
    """entries : liste de (objet, min, max, outil requis?)"""
    pools = []
    for it, mn, mx, tool in entries:
        entry = {'type': 'item', 'name': ident(it) if not it.startswith('minecraft:') else it, 'weight': 1}
        if (mn, mx) != (1, 1):
            entry['functions'] = [{'function': 'set_count', 'count': {'min': mn, 'max': mx}}]
        pool = {'rolls': 1, 'entries': [entry]}
        if tool:
            pool['conditions'] = [{'condition': 'match_tool', 'item_tags_any': [tool]}]
        pools.append(pool)
    path = f'loot_tables/pv/blocks/{name}.json'
    wjson(f'{BP}/{path}', {'pools': pools})
    return path


def self_loot(bid, tool=None):
    return loot_block(bid, [(bid, 1, 1, tool)])


def ore_textures():
    bases = {'stone': P.stone('stone_base'), 'deepslate': P.deepslate('ds_base'),
             'netherrack': P.netherrack('nr_base'), 'roche': P.stone('roche_base', 'roche_p'), 'endstone': P.endstone('es_base')}
    return bases


def build_blocks():
    bases = ore_textures()
    # --- minerais
    for oid, fr, en, mat, base, drop, dim in K.ORES:
        img = P.ore(bases[base], mat, oid, clusters=6 if base != 'netherrack' else 7)
        t = tex_block(oid, img)
        gem = drop in ('eclat_orvane', 'astrite', 'cendrium', 'ambre', 'fragment_eclipsium', 'neantite', 'celestine')
        mx = 1 if gem else 2
        ultra = mat == 'eclipsium'
        if ultra:
            img = P.ore(bases[base], mat, oid, clusters=9, size=5)
            img = P.ore(img, 'ambre', oid + 'g', clusters=2, size=1)
            t = tex_block(oid, img)
            wjson(f'{BP}/loot_tables/pv/blocks/{oid}.json', {'pools': [{'rolls': 1, 'entries': [{'type': 'item', 'name': 'pv:fragment_eclipsium',
                  'weight': 1, 'functions': [{'function': 'set_count', 'count': {'min': 1, 'max': 2}}]}],
                  'conditions': [{'condition': 'match_tool', 'item_tags_all': ['minecraft:is_pickaxe', 'minecraft:netherite_tier']}]}]})
            loot = f'loot_tables/pv/blocks/{oid}.json'
        else:
            loot = loot_block(oid, [(drop, 1, mx, 'minecraft:is_pickaxe')])
        hard = {'stone': 3.0, 'deepslate': 4.5, 'netherrack': 2.0, 'roche': 3.5, 'endstone': 4.0}[base] * (6 if ultra else 1)
        block(oid, fr, en, t, hardness=hard, loot=loot, sound='deepslate' if base == 'deepslate' else 'nether_gold_ore' if base == 'netherrack' else 'stone',
              map_color={'stone': '#707070', 'deepslate': '#454545', 'netherrack': '#6f1f1f', 'roche': '#6b5644', 'endstone': '#dcd8a0'}[base],
              light=13 if ultra else 5 if mat in ('neantite', 'celeste') else 3 if mat in ('astrite', 'ambre', 'brasite') else 0, group='minecraft:itemGroup.name.ore',
              extra={'pv:minerai': {'xp': 25 if ultra else 3 if gem else 1, 'eclipse': ultra},
                     'minecraft:destructible_by_explosion': {'explosion_resistance': 1200} if ultra else {'explosion_resistance': hard * 3}})
    # fossiles
    t = tex_block('fossile', P.fossil_ore(bases['stone'], 'fos'))
    block('fossile', 'Fossile enfoui', 'Buried Fossil', t, hardness=3.0,
          loot=loot_block('fossile', [('fragment_fossile', 1, 2, 'minecraft:is_pickaxe')]), group='minecraft:itemGroup.name.ore')
    t = tex_block('fossile_primitif', P.fossil_ore(bases['roche'], 'fos2'))
    block('fossile_primitif', 'Fossile primitif', 'Primal Fossil', t, hardness=3.0,
          loot=loot_block('fossile_primitif', [('fragment_fossile', 1, 3, 'minecraft:is_pickaxe')]), group='minecraft:itemGroup.name.ore')
    # --- blocs de stockage
    for mat, item, kind in K.STORAGE:
        bid = f'bloc_{mat}'
        t = tex_block(bid, P.storage_block(mat, bid, kind))
        fr, en = K.STORAGE_NAMES[mat]
        block(bid, fr, en, t, hardness=25.0 if mat == 'eclipsium' else 5.0, loot=self_loot(bid, 'minecraft:is_pickaxe'), sound='metal' if kind == 'metal' else 'amethyst_block',
              category='construction', light=15 if mat == 'eclipsium' else 10 if mat in ('astrite', 'ambre') else 0, map_color=P.MAT[mat][2])
    # --- cristal d'ambre (grottes de Primévale)
    cr = P.new(); cpx = cr.load(); amb = P.pal('ambre')
    for y in range(16):
        for x in range(16):
            d = abs(x - 7.5) + abs(y - 9)
            if (x in (4, 5, 6) and y > 5) or (x in (9, 10, 11) and y > 3) or (x in (7, 8) and y > 1):
                cpx[x, y] = amb[3] if (x + y) % 5 == 0 else amb[2] if x % 3 else amb[1]
    t = tex_block('cristal_ambre', cr)
    block('cristal_ambre', "Cristal d'ambre", 'Amber Crystal', t, hardness=1.5, render='alpha_test', light=12, transparent=True,
          geometry='minecraft:geometry.cross', category='nature', map_color='#f2a33a', sound='amethyst_cluster',
          loot=loot_block('cristal_ambre', [('ambre', 1, 2, 'minecraft:is_pickaxe')]),
          extra={'minecraft:collision_box': False, 'minecraft:selection_box': {'origin': [-6, 0, -6], 'size': [12, 14, 12]}})
    # --- systèmes anti-mobs
    lan = P.new(); lp = lan.load(); g = P.pal('or'); a = P.pal('ambre')
    for y in range(16):
        for x in range(16):
            if 4 <= x <= 11 and 3 <= y <= 13:
                edge = x in (4, 11) or y in (3, 13)
                lp[x, y] = g[1] if edge else (a[3] if (x + y) % 3 == 0 else a[2])
            if 6 <= x <= 9 and y < 3:
                lp[x, y] = g[0]
    t = tex_block('lanterne_garde', lan)
    block('lanterne_garde', 'Lanterne de garde', 'Ward Lantern', t, hardness=3.0, render='alpha_test', light=15, transparent=True,
          geometry='geometry.pv.lanterne', category='items', loot=self_loot('lanterne_garde'), map_color='#f2a33a', sound='lantern',
          extra={'minecraft:collision_box': {'origin': [-4, 0, -4], 'size': [8, 13, 8]},
                 'minecraft:selection_box': {'origin': [-4, 0, -4], 'size': [8, 13, 8]}, 'pv:garde': {'rayon': 32}})
    t_side = tex_block('tourelle_cote', P.bricks('fer', 'tour_s', accent='ambre'))
    t_top = tex_block('tourelle_dessus', P.storage_block('ambre', 'tour_t', 'gem'))
    block('tourelle_ambre', "Tourelle d'ambre", 'Amber Turret', {'*': t_side, 'up': t_top}, hardness=4.0, category='items',
          loot=self_loot('tourelle_ambre', 'minecraft:is_pickaxe'), light=6, map_color='#c46d12',
          extra={'minecraft:tick': {'interval_range': [20, 20], 'looping': True}, 'pv:tourelle': {'portee': 16}})
    t_side = tex_block('collecteur_cote', P.bricks('orvane', 'col_s', accent='fer'))
    t_top = tex_block('collecteur_dessus', P.storage_block('orvane', 'col_t', 'gem'))
    block('collecteur', 'Collecteur', 'Collector', {'*': t_side, 'up': t_top}, hardness=3.0, category='items',
          loot=self_loot('collecteur', 'minecraft:is_pickaxe'), map_color='#2fb5a3',
          extra={'minecraft:tick': {'interval_range': [10, 10], 'looping': True}, 'pv:collecteur': {'portee': 8}})
    pk = P.new(); kp = pk.load(); fe = P.pal('fer')
    for y in range(16):
        for x in range(16):
            kp[x, y] = P.pal('pierre')[1] if y > 11 else (0, 0, 0, 0)
    for cx in (2, 7, 12):
        for y in range(2, 12):
            w = (y - 2) // 4
            for x in range(cx - w, cx + w + 1):
                if 0 <= x < 16:
                    kp[x, y] = fe[3] if x == cx - w else fe[2]
    t = tex_block('piege_pics', pk)
    block('piege_pics', 'Piège à pics', 'Spike Trap', t, hardness=2.5, render='alpha_test', transparent=True, category='items',
          geometry='minecraft:geometry.cross', loot=self_loot('piege_pics', 'minecraft:is_pickaxe'), map_color='#7a7a7a', sound='metal',
          extra={'minecraft:collision_box': False, 'minecraft:selection_box': {'origin': [-8, 0, -8], 'size': [16, 6, 16]},
                 'minecraft:tick': {'interval_range': [10, 10], 'looping': True}, 'pv:piege': {'degats': 4}})
    # --- Autel des Arcanes (table d'enchantement)
    t_side = tex_block('autel_cote', P.bricks('netherite', 'aut_s', accent='or'))
    t_top = tex_block('autel_dessus', P.storage_block('neantite', 'aut_t', 'gem'))
    t_gem = tex_block('autel_gemme', P.storage_block('ambre', 'aut_g', 'gem'))
    block('autel_arcanes', 'Autel des Arcanes', 'Arcane Altar', {'*': t_side, 'dessus': t_top, 'gemme': t_gem}, hardness=8.0,
          category='items', geometry='geometry.pv.autel', loot=self_loot('autel_arcanes', 'minecraft:is_pickaxe'), light=9,
          transparent=True, map_color='#3a2a6a', extra={'pv:autel': {}})
    # --- monde des Géants
    tg = P.new(); gp = tg.load(); gr = P.pal('ecailles')
    rr = P.rng('tige')
    for y in range(16):
        for x in range(16):
            c = gr[2] if x % 5 in (1, 2) else gr[1]
            if x % 5 == 0: c = gr[0]
            if rr.random() < 0.08: c = gr[3]
            gp[x, y] = c
    t = tex_block('tige_geante', tg)
    block('tige_geante', 'Tige géante', 'Giant Stem', t, hardness=1.5, tool='axe', sound='wood', loot=self_loot('tige_geante'),
          map_color='#6e9b3f', category='nature', extra={'minecraft:flammable': {'catch_chance_modifier': 5, 'destroy_chance_modifier': 20}})
    t = tex_block('brique_lierre', P.bricks('ecailles', 'lierre', accent='ambre'))
    block('brique_lierre', 'Brique de lierre', 'Ivy Brick', t, hardness=5.0, loot=self_loot('brique_lierre', 'minecraft:is_pickaxe'),
          category='construction', map_color='#4f6b2e')
    img = P.portal('portail_geant', 4)
    px2 = img.load()
    for yy in range(img.height):
        for xx in range(16):
            r0, g0, b0, a0 = px2[xx, yy]
            px2[xx, yy] = (int(g0 * 0.4), int(r0 * 0.85), int(b0 * 0.6 + 40), a0)
    wpng(f'{RP}/textures/blocks/portail_geant.png', img)
    TERRAIN['pv_portail_geant'] = {'textures': 'textures/blocks/portail_geant'}
    FLIPBOOK.append({'flipbook_texture': 'textures/blocks/portail_geant', 'atlas_tile': 'pv_portail_geant', 'ticks_per_frame': 3})
    block('portail_geant', 'Portail des Géants', "Giants' Portal", 'pv_portail_geant', hardness=False, tool=None, sound='glass', render='blend',
          light=12, transparent=True, category='none', map_color='#6e9b3f', geometry={'identifier': 'geometry.pv.portail'},
          states={'pv:axe': ['x', 'z']},
          permutations=[{'condition': "q.block_state('pv:axe') == 'z'", 'components': {'minecraft:transformation': {'rotation': [0, 90, 0]}}}],
          extra={'minecraft:collision_box': False, 'minecraft:selection_box': {'origin': [-8, 0, -2], 'size': [16, 16, 4]},
                 'minecraft:loot': 'loot_tables/empty.json'})
    t = tex_block('pollen', P.storage_block('astrite', 'pollen', 'gem'))
    block('pollen', 'Cœur de pollen', 'Pollen Heart', t, hardness=0.8, tool='shovel', sound='sand', light=10, map_color='#f2dc6a',
          loot=loot_block('pollen', [('pollen_dore', 2, 4, None)]))
    ro = P.liquid('eau', 'rosee', 1)
    rp = ro.load()
    for yy in range(16):
        for xx in range(16):
            r0, g0, b0, a0 = rp[xx, yy]
            rp[xx, yy] = (min(255, r0 + 60), min(255, g0 + 60), min(255, b0 + 30), 150)
    t = tex_block('rosee', ro)
    block('rosee', 'Rosée géante', 'Giant Dew', t, hardness=0.3, tool=None, sound='glass', render='blend', transparent=True,
          map_color='#9cc2ff', loot=loot_block('rosee', [('goutte_rosee', 1, 2, None)]))
    # --- lanterne à graisse
    lg = P.new(); lp2 = lg.load(); fe = P.pal('fer'); fl = P.pal('braise')
    for y in range(16):
        for x in range(16):
            if 4 <= x <= 11 and 4 <= y <= 13:
                lp2[x, y] = fe[0] if x in (4, 11) or y in (4, 13) else (fl[3] if (x + y) % 3 == 0 else fl[2])
            if 7 <= x <= 8 and y < 4:
                lp2[x, y] = fe[1]
    t = tex_block('lanterne_graisse', lg)
    block('lanterne_graisse', 'Lanterne à graisse', 'Fat Lantern', t, hardness=1.0, render='alpha_test', light=15, transparent=True,
          geometry='geometry.pv.lanterne', category='items', loot=self_loot('lanterne_graisse'), map_color='#ff8a2a', sound='lantern',
          extra={'minecraft:collision_box': {'origin': [-4, 0, -4], 'size': [8, 13, 8]},
                 'minecraft:selection_box': {'origin': [-4, 0, -4], 'size': [8, 13, 8]}})
    # --- cristal de braise (Nether) et feuilles d'ambre (Primévale)
    cb = P.new(); cp = cb.load(); br = P.pal('braise')
    for y in range(16):
        for x in range(16):
            if (x in (3, 4) and y > 7) or (x in (7, 8) and y > 2) or (x in (11, 12) and y > 5):
                cp[x, y] = br[3] if (x + y) % 4 == 0 else br[2] if x % 2 else br[1]
    t = tex_block('cristal_braise', cb)
    block('cristal_braise', 'Cristal de braise', 'Ember Crystal', t, hardness=1.0, render='alpha_test', light=13, transparent=True,
          geometry='minecraft:geometry.cross', category='nature', map_color='#ff8a2a', sound='amethyst_cluster',
          loot=loot_block('cristal_braise', [('eclat_braise', 1, 2, None)]),
          extra={'minecraft:collision_box': False, 'minecraft:selection_box': {'origin': [-6, 0, -6], 'size': [12, 13, 12]}})
    t = tex_block('feuilles_ambre', P.leaves('fa_amb', 'ambre', glow='astrite'))
    block('feuilles_ambre', "Feuilles d'ambre", 'Amber Leaves', t, hardness=0.2, tool='hoe', sound='grass', render='alpha_test', light=8,
          transparent=True, loot=loot_block('feuilles_ambre', [('feuilles_ambre', 0, 1, None), ('ambre', 0, 1, None)]),
          map_color='#f2a33a', group='minecraft:itemGroup.name.leaves')
    # --- enclume runique
    t_top = tex_block('enclume_dessus', P.storage_block('ossidrite', 'enc_top', 'metal'))
    t_side = tex_block('enclume_cote', P.bricks('netherite', 'enc_side', accent='orvane'))
    block('enclume_runique', 'Enclume runique', 'Runic Anvil', {'*': t_side, 'up': t_top, 'down': t_side}, hardness=5.0, sound='anvil',
          category='items', loot=self_loot('enclume_runique', 'minecraft:is_pickaxe'), light=6, map_color='#3a3436', extra={'pv:enclume': {}})
    # --- terrain de Primévale
    soil = P.noise_fill(P.new(), [P.hexc('#5a4230'), P.hexc('#6b5038'), P.hexc('#4a3626'), P.hexc('#7a5e44')], 'terre')
    t_roche = tex_block('roche_primitive', bases['roche'])
    block('roche_primitive', 'Roche primitive', 'Primal Stone', t_roche, hardness=1.5,
          loot=loot_block('roche_primitive', [('roche_primitive', 1, 1, 'minecraft:is_pickaxe')]), map_color='#6b5644', category='construction')
    t_terre = tex_block('terre_primitive', soil)
    block('terre_primitive', 'Terre primitive', 'Primal Dirt', t_terre, hardness=0.5, tool='shovel', sound='gravel',
          loot=self_loot('terre_primitive'), map_color='#6b5038')
    tt = tex_block('herbe_primitive_dessus', P.grass_top('herbe', 'ecailles'))
    ts = tex_block('herbe_primitive_cote', P.grass_side('herbe_s', soil, 'ecailles'))
    block('herbe_primitive', 'Herbe primitive', 'Primal Grass', {'*': ts, 'up': tt, 'down': t_terre}, hardness=0.6, tool='shovel',
          sound='grass', loot=loot_block('herbe_primitive', [('terre_primitive', 1, 1, None)]), map_color='#6e9b3f')
    t = tex_block('cendre', P.ash('cendre'))
    block('cendre', 'Cendre tassée', 'Packed Ash', t, hardness=0.6, tool='shovel', sound='sand', loot=self_loot('cendre'), map_color='#57524e')
    t = tex_block('socle', P.bedrockish('socle'))
    block('socle', 'Socle primordial', 'Primordial Bedrock', t, hardness=False, tool=None, map_color='#2a2622', category='none',
          states={'pv:genere': {'values': {'min': 0, 'max': 1}}})
    # bois de fougère
    t_side = tex_block('tronc_fougere', P.log_side('tf', 'bois'))
    t_top = tex_block('tronc_fougere_dessus', P.log_top('tft', 'bois', 'cuit'))
    log_perm = [
        {'condition': "q.block_state('minecraft:block_face') == 'east' || q.block_state('minecraft:block_face') == 'west'",
         'components': {'minecraft:transformation': {'rotation': [0, 0, 90]}}},
        {'condition': "q.block_state('minecraft:block_face') == 'north' || q.block_state('minecraft:block_face') == 'south'",
         'components': {'minecraft:transformation': {'rotation': [90, 0, 0]}}},
    ]
    traits = {'minecraft:placement_position': {'enabled_states': ['minecraft:block_face']}}
    block('tronc_fougere', 'Tronc de fougère', 'Fern Trunk', {'*': t_side, 'up': t_top, 'down': t_top}, hardness=2.0, tool='axe',
          sound='wood', loot=self_loot('tronc_fougere'), traits=traits, permutations=log_perm, map_color='#5e3d1c',
          group='minecraft:itemGroup.name.log', extra={'minecraft:flammable': {'catch_chance_modifier': 5, 'destroy_chance_modifier': 5}})
    t = tex_block('planches_fougere', P.bricks('bois', 'pf'))
    block('planches_fougere', 'Planches de fougère', 'Fern Planks', t, hardness=2.0, tool='axe', sound='wood',
          loot=self_loot('planches_fougere'), category='construction', group='minecraft:itemGroup.name.planks', map_color='#7f5630',
          extra={'minecraft:flammable': {'catch_chance_modifier': 5, 'destroy_chance_modifier': 20}})
    t = tex_block('palmes_fougere', P.leaves('palmes', 'ecailles'))
    block('palmes_fougere', 'Palmes de fougère', 'Fern Fronds', t, hardness=0.2, tool='hoe', sound='grass', render='alpha_test',
          loot=loot_block('palmes_fougere', [('palmes_fougere', 0, 1, None)]), transparent=True, map_color='#4f6b2e',
          group='minecraft:itemGroup.name.leaves', extra={'minecraft:flammable': {'catch_chance_modifier': 30, 'destroy_chance_modifier': 60}})
    # arbre-lanterne (monde normal)
    t_side = tex_block('tronc_lanterne', P.log_side('tl', 'cuir'))
    t_top = tex_block('tronc_lanterne_dessus', P.log_top('tlt', 'cuir', 'ambre'))
    block('tronc_lanterne', 'Tronc de lanternier', 'Lanternwood Log', {'*': t_side, 'up': t_top, 'down': t_top}, hardness=2.0, tool='axe',
          sound='wood', loot=self_loot('tronc_lanterne'), traits=traits, permutations=log_perm, map_color='#6b3f22',
          group='minecraft:itemGroup.name.log')
    t = tex_block('feuilles_lanterne', P.leaves('fl', 'ecailles', glow='ambre'))
    block('feuilles_lanterne', 'Feuilles de lanternier', 'Lanternwood Leaves', t, hardness=0.2, tool='hoe', sound='grass', render='alpha_test',
          light=9, transparent=True, loot=loot_block('feuilles_lanterne', [('feuilles_lanterne', 0, 1, None), ('minecraft:glowstone_dust', 0, 1, None)]),
          map_color='#8aa83a', group='minecraft:itemGroup.name.leaves')
    # plantes
    plant_filter = {'conditions': [{'allowed_faces': ['up'], 'block_filter': [
        'minecraft:grass_block', 'minecraft:dirt', 'minecraft:moss_block', 'minecraft:podzol', 'pv:herbe_primitive', 'pv:terre_primitive', 'pv:cendre']}]}
    plant_extra = {'minecraft:collision_box': False, 'minecraft:selection_box': {'origin': [-6, 0, -6], 'size': [12, 13, 12]},
                   'minecraft:placement_filter': plant_filter, 'minecraft:replaceable': {}}
    t = tex_block('fougere_geante', P.fern_cross('fg', 'ecailles'))
    block('fougere_geante', 'Fougère géante', 'Giant Fern', t, hardness=0.0, tool=None, sound='grass', render='alpha_test',
          geometry='minecraft:geometry.cross', loot=self_loot('fougere_geante'), transparent=True, extra=plant_extra,
          map_color='#4f6b2e', group='minecraft:itemGroup.name.flower')
    flower = P.fern_cross('fa', 'ecailles')
    px = flower.load()
    for (x, y) in [(6, 2), (7, 1), (8, 2), (7, 3), (7, 2)]:
        px[x, y] = P.hexc('#ffc36b') if (x, y) != (7, 2) else P.hexc('#fff0c0')
    t = tex_block('fleur_ambre', flower)
    block('fleur_ambre', "Fleur d'ambre", 'Amberbloom', t, hardness=0.0, tool=None, sound='grass', render='alpha_test', light=7,
          geometry='minecraft:geometry.cross', loot=self_loot('fleur_ambre'), transparent=True, extra=plant_extra, map_color='#f2a33a',
          group='minecraft:itemGroup.name.flower')
    # --- pierre d'écho, portail
    t = tex_block('pierre_echo', P.bricks('cendrium', 'pe', accent='orvane'))
    block('pierre_echo', "Pierre d'écho", 'Echo Stone', t, hardness=6.0, loot=self_loot('pierre_echo', 'minecraft:is_pickaxe'),
          category='construction', map_color='#3f5866')
    img = P.portal('portail', 4)
    wpng(f'{RP}/textures/blocks/portail.png', img)
    TERRAIN['pv_portail'] = {'textures': 'textures/blocks/portail'}
    FLIPBOOK.append({'flipbook_texture': 'textures/blocks/portail', 'atlas_tile': 'pv_portail', 'ticks_per_frame': 3})
    block('portail', 'Portail de Primévale', 'Primevale Portal', 'pv_portail', hardness=False, tool=None, sound='glass', render='blend',
          light=12, transparent=True, category='none', map_color='#f2a33a', geometry={'identifier': 'geometry.pv.portail'},
          states={'pv:axe': ['x', 'z']},
          permutations=[{'condition': "q.block_state('pv:axe') == 'z'", 'components': {'minecraft:transformation': {'rotation': [0, 90, 0]}}}],
          extra={'minecraft:collision_box': False, 'minecraft:selection_box': {'origin': [-8, 0, -2], 'size': [16, 16, 4]},
                 'minecraft:loot': 'loot_tables/empty.json'})
    # --- liquides (sève d'ambre, goudron)
    for lid, fr, en, mat, light in [('seve', "Sève d'ambre", 'Amber Sap', 'seve', 6), ('goudron', 'Goudron', 'Tar', 'goudron', 0)]:
        img = P.liquid(mat, lid, 4)
        wpng(f'{RP}/textures/blocks/{lid}.png', img)
        TERRAIN[f'pv_{lid}'] = {'textures': f'textures/blocks/{lid}'}
        FLIPBOOK.append({'flipbook_texture': f'textures/blocks/{lid}', 'atlas_tile': f'pv_{lid}', 'ticks_per_frame': 6})
        block(lid, fr, en, f'pv_{lid}', hardness=False, tool=None, sound='slime' if lid == 'goudron' else 'honey_block', render='blend',
              light=light, transparent=True, category='none', map_color=P.MAT[mat][1],
              geometry={'identifier': 'geometry.pv.liquide', 'bone_visibility': {f'n{i}': f"q.block_state('pv:niveau') == {i}" for i in range(4)}},
              states={'pv:niveau': {'values': {'min': 0, 'max': 3}}},
              extra={'minecraft:collision_box': False, 'minecraft:selection_box': {'origin': [-8, 0, -8], 'size': [16, 14, 16]},
                     'minecraft:replaceable': {}, 'minecraft:loot': 'loot_tables/empty.json',
                     'minecraft:tick': {'interval_range': [12, 16], 'looping': True}, 'pv:liquide': {'type': lid}})
    # --- cuve (10 points)
    t_side = tex_block('cuve_cote', P.bricks('pierre', 'cuve', accent='fer'))
    t_in = tex_block('cuve_interieur', P.stone('cuve_in'))
    perms = []
    for liq, texn in [('eau', 'pv_cuve_eau'), ('seve', 'pv_seve'), ('goudron', 'pv_goudron')]:
        perms.append({'condition': f"q.block_state('pv:liquide') == '{liq}'",
                      'components': {'minecraft:material_instances': {
                          '*': {'texture': t_side, 'render_method': 'blend'}, 'interieur': {'texture': t_in, 'render_method': 'blend'},
                          'liquide': {'texture': texn, 'render_method': 'blend'}}}})
    wpng(f'{RP}/textures/blocks/cuve_eau.png', P.liquid('eau', 'cuve_eau', 1))
    TERRAIN['pv_cuve_eau'] = {'textures': 'textures/blocks/cuve_eau'}
    block('cuve', 'Cuve de pierre (10 points)', 'Stone Vat (10 points)',
          {'*': t_side, 'interieur': t_in, 'liquide': 'pv_cuve_eau'}, hardness=2.0, sound='stone', category='items', render='blend',
          loot=self_loot('cuve', 'minecraft:is_pickaxe'), map_color='#5f6064',
          geometry={'identifier': 'geometry.pv.cuve', 'bone_visibility': {f'n{i}': f"q.block_state('pv:niveau') == {i}" for i in range(1, 11)}},
          states={'pv:niveau': {'values': {'min': 0, 'max': 10}}, 'pv:liquide': ['vide', 'eau', 'seve', 'goudron']}, permutations=perms,
          extra={'minecraft:collision_box': {'origin': [-8, 0, -8], 'size': [16, 15, 16]}, 'minecraft:light_dampening': 0,
                 'minecraft:tick': {'interval_range': [200, 400], 'looping': True}, 'pv:cuve': {}})
    # --- blocs utiles (1.19)
    def utile(bid, fr, en, side, top, comp, *, tick=None, hard=2.5, tool='pickaxe', sound='stone', light=0, color='#777777', extra=None):
        ts = tex_block(f'{bid}_cote', side); tt = tex_block(f'{bid}_dessus', top)
        ex = {comp: {}} if comp else {}
        if tick:
            ex['minecraft:tick'] = {'interval_range': [tick, tick], 'looping': True}
        ex.update(extra or {})
        block(bid, fr, en, {'*': ts, 'up': tt}, hardness=hard, tool=tool, sound=sound, light=light, category='items',
              loot=self_loot(bid), map_color=color, extra=ex)
    utile('broyeur', 'Broyeur', 'Crusher', P.bricks('fer', 'bro_s', accent='pierre'), P.storage_block('pierre', 'bro_t', 'metal'), 'pv:broyeur', color='#7a7a7a', sound='metal')
    utile('etabli_reparation', 'Établi de réparation', 'Repair Bench', P.bricks('bois', 'rep_s', accent='fer'), P.storage_block('fer', 'rep_t', 'metal'), 'pv:reparation', tool='axe', sound='wood', color='#8a6a3a')
    utile('ascenseur', 'Ascenseur', 'Elevator', P.bricks('fer', 'asc_s', accent='orvane'), P.storage_block('orvane', 'asc_t', 'gem'), None, light=4, color='#2fb5a3', sound='metal')
    utile('puits', 'Puits sans fond', 'Endless Well', P.bricks('pierre', 'pui_s', accent='orvane'), P.liquid('eau', 'pui_t', 1), 'pv:puits', color='#3a6ad0')
    utile('poubelle', 'Poubelle', 'Trash Can', P.bricks('fer', 'pou_s', accent='goudron'), P.storage_block('goudron', 'pou_t', 'metal'), 'pv:poubelle', color='#3a3a3a', sound='metal')
    utile('marmite', 'Marmite', 'Cooking Pot', P.bricks('fer', 'mar_s', accent='braise'), P.storage_block('cuit', 'mar_t', 'gem'), 'pv:marmite', light=6, color='#5f4030', sound='metal',
          extra={'minecraft:tick': {'interval_range': [40, 40], 'looping': True}})
    utile('arroseur', 'Arroseur de croissance', 'Growth Sprinkler', P.bricks('orvane', 'arr_s', accent='ecailles'), P.storage_block('ecailles', 'arr_t', 'gem'), 'pv:arroseur', tick=40, color='#4ea84a')
    utile('trampoline', 'Trampoline de mousse', 'Moss Trampoline', P.bricks('bois', 'tra_s', accent='ecailles'), P.storage_block('ecailles', 'tra_t', 'metal'), None, hard=1.0, tool='axe', sound='wood', color='#6aa84a',
          extra={'minecraft:collision_box': {'origin': [-8, 0, -8], 'size': [16, 12, 16]}})
    utile('pave_route', 'Pavé de route', 'Road Paving', P.stone('pav_s'), P.bricks('pierre', 'pav_t', accent='fer'), None, hard=1.5, color='#8a8a8a')
    # --- station d'ambre (paléontologie)
    top = P.storage_block('ambre', 'st_top', 'gem')
    side = P.bricks('ossidrite', 'st_side', accent='ambre')
    tt, ts = tex_block('station_dessus', top), tex_block('station_cote', side)
    block('station_ambre', "Station d'ambre", 'Amber Station', {'*': ts, 'up': tt, 'down': ts}, hardness=3.5, category='items',
          loot=self_loot('station_ambre', 'minecraft:is_pickaxe'), light=8, map_color='#c46d12', extra={'pv:station': {}})
    # blocs vides (loot)
    wjson(f'{BP}/loot_tables/empty.json', {'pools': []})


def block_geometries():
    geo = {'format_version': '1.12.0', 'minecraft:geometry': []}
    # portail : plan épais au centre
    geo['minecraft:geometry'].append({
        'description': {'identifier': 'geometry.pv.portail', 'texture_width': 16, 'texture_height': 16},
        'bones': [{'name': 'p', 'pivot': [0, 0, 0], 'cubes': [{'origin': [-8, 0, -2], 'size': [16, 16, 4], 'uv': {
            'north': {'uv': [0, 0], 'uv_size': [16, 16]}, 'south': {'uv': [0, 0], 'uv_size': [16, 16]},
            'east': {'uv': [0, 0], 'uv_size': [4, 16]}, 'west': {'uv': [0, 0], 'uv_size': [4, 16]},
            'up': {'uv': [0, 0], 'uv_size': [16, 4]}, 'down': {'uv': [0, 0], 'uv_size': [16, 4]}}}]}]})
    # liquide : 4 hauteurs
    bones = []
    for i, h in enumerate([14, 11, 8, 5]):
        uv = {f: {'uv': [0, 16 - h if f not in ('up', 'down') else 0], 'uv_size': [16, h if f not in ('up', 'down') else 16]}
              for f in ('north', 'south', 'east', 'west', 'up', 'down')}
        bones.append({'name': f'n{i}', 'pivot': [0, 0, 0], 'cubes': [{'origin': [-8, 0, -8], 'size': [16, h, 16], 'uv': uv}]})
    geo['minecraft:geometry'].append({'description': {'identifier': 'geometry.pv.liquide', 'texture_width': 16, 'texture_height': 16},
                                      'bones': bones})
    # cuve : murs + fond + 10 plans de liquide
    def face_all(mat, w, h, d):
        return {f: {'uv': [0, 0], 'uv_size': [s[0], s[1]], 'material_instance': mat}
                for f, s in {'north': (w, h), 'south': (w, h), 'east': (d, h), 'west': (d, h), 'up': (w, d), 'down': (w, d)}.items()}
    walls = []
    for (o, s) in [([-8, 0, -8], [16, 16, 2]), ([-8, 0, 6], [16, 16, 2]), ([-8, 0, -6], [2, 16, 12]), ([6, 0, -6], [2, 16, 12])]:
        walls.append({'origin': o, 'size': s, 'uv': face_all('*', s[0], s[1], s[2])})
    walls.append({'origin': [-6, 0, -6], 'size': [12, 3, 12], 'uv': face_all('interieur', 12, 3, 12)})
    cb = [{'name': 'cuve', 'pivot': [0, 0, 0], 'cubes': walls}]
    for i in range(1, 11):
        y = 3 + round((i / 10) * 12, 2)
        cb.append({'name': f'n{i}', 'parent': 'cuve', 'pivot': [0, 0, 0], 'cubes': [{
            'origin': [-6, y - 0.1, -6], 'size': [12, 0.1, 12],
            'uv': {'up': {'uv': [2, 2], 'uv_size': [12, 12], 'material_instance': 'liquide'},
                   'down': {'uv': [2, 2], 'uv_size': [12, 12], 'material_instance': 'liquide'}}}]})
    geo['minecraft:geometry'].append({'description': {'identifier': 'geometry.pv.cuve', 'texture_width': 16, 'texture_height': 16}, 'bones': cb})
    def cube(o, sz, mat='*'):
        return {'origin': o, 'size': sz, 'uv': {f: {'uv': [0, 0], 'uv_size': [16, 16], 'material_instance': mat}
                                                for f in ('north', 'south', 'east', 'west', 'up', 'down')}}
    geo['minecraft:geometry'].append({'description': {'identifier': 'geometry.pv.lanterne', 'texture_width': 16, 'texture_height': 16},
        'bones': [{'name': 'l', 'pivot': [0, 0, 0], 'cubes': [
            {'origin': [-4, 0, -4], 'size': [8, 11, 8], 'uv': {f: {'uv': [4, 3], 'uv_size': [8, 11]} for f in ('north', 'south', 'east', 'west')} |
             {'up': {'uv': [4, 3], 'uv_size': [8, 8]}, 'down': {'uv': [4, 3], 'uv_size': [8, 8]}}},
            {'origin': [-2, 11, -2], 'size': [4, 2, 4], 'uv': {f: {'uv': [6, 0], 'uv_size': [4, 2]} for f in ('north', 'south', 'east', 'west', 'up', 'down')}}]}]})
    geo['minecraft:geometry'].append({'description': {'identifier': 'geometry.pv.autel', 'texture_width': 16, 'texture_height': 16},
        'bones': [{'name': 'a', 'pivot': [0, 0, 0], 'cubes': [
            cube([-8, 0, -8], [16, 3, 16]), cube([-5, 3, -5], [10, 7, 10]), cube([-7, 10, -7], [14, 2, 14], 'dessus'),
            cube([-8, 10, -8], [2, 3, 2], 'gemme'), cube([6, 10, -8], [2, 3, 2], 'gemme'),
            cube([-8, 10, 6], [2, 3, 2], 'gemme'), cube([6, 10, 6], [2, 3, 2], 'gemme')]}]})
    wjson(f'{RP}/models/blocks/pv_blocs.geo.json', geo)


# ================================================================== objets
def item(iid, fr, en, icon, comps=None, category='items', group=None, stack=64):
    c = {'minecraft:icon': icon, 'minecraft:display_name': {'value': f'item.{ident(iid)}.name'}}
    if stack != 64:
        c['minecraft:max_stack_size'] = stack
    if comps:
        c.update(comps)
    desc = {'identifier': ident(iid), 'menu_category': {'category': category}}
    if group:
        desc['menu_category']['group'] = group
    wjson(f'{BP}/items/{iid}.json', {'format_version': '1.26.50', 'minecraft:item': {'description': desc, 'components': c}})
    lang(f'item.{ident(iid)}.name', fr, en)


def build_items():
    for iid, fr, en, mask, mat in K.MATERIALS:
        item(iid, fr, en, tex_item(iid, P.item(mask, mat)))
    # outils
    for mat, craft, fr_de, en_m, tier, dur, eff, dmg in K.TOOL_SETS:
        for tid, tfr, ten, mask in K.TOOLS:
            iid = f'{tid}_{mat}'
            tool_tag = {'epee': 'minecraft:is_sword', 'pioche': 'minecraft:is_pickaxe', 'hache': 'minecraft:is_axe',
                        'pelle': 'minecraft:is_shovel', 'houe': 'minecraft:is_hoe'}[tid]
            dig_tag = {'pioche': 'minecraft:is_pickaxe_item_destructible', 'hache': 'minecraft:is_axe_item_destructible',
                       'pelle': 'minecraft:is_shovel_item_destructible', 'houe': 'minecraft:is_hoe_item_destructible'}.get(tid)
            comps = {
                'minecraft:durability': {'max_durability': dur},
                'minecraft:hand_equipped': True,
                'minecraft:damage': dmg if tid == 'epee' else {'hache': dmg - 1, 'pioche': dmg - 3, 'pelle': dmg - 4, 'houe': 1}[tid],
                'minecraft:enchantable': {'slot': {'epee': 'sword', 'pioche': 'pickaxe', 'hache': 'axe', 'pelle': 'shovel', 'houe': 'hoe'}[tid], 'value': 14},
                'minecraft:tags': {'tags': [tool_tag, tier, 'minecraft:transformable_items']},
                'minecraft:repairable': {'repair_items': [{'items': [ident(craft)], 'repair_amount': 'query.max_durability * 0.25'}]},
            }
            if dig_tag:
                speeds = [{'block': {'tags': f"q.any_tag('{dig_tag.replace('_item_destructible', '').replace('is_', '')}_item_destructible', '{dig_tag.split(':')[1]}')"}, 'speed': eff}]
                speeds = [{'block': {'tags': f"q.any_tag('{dig_tag}')"}, 'speed': eff}]
                if tid == 'pioche':
                    speeds.append({'block': {'tags': "q.any_tag('stone', 'metal', 'rock')"}, 'speed': eff})
                if tid == 'hache':
                    speeds.append({'block': {'tags': "q.any_tag('wood', 'log')"}, 'speed': eff})
                if tid == 'pelle':
                    speeds.append({'block': {'tags': "q.any_tag('dirt', 'sand', 'gravel', 'grass', 'snow')"}, 'speed': eff})
                comps['minecraft:digger'] = {'use_efficiency': True, 'destroy_speeds': speeds}
            if tid == 'epee':
                comps['minecraft:digger'] = {'use_efficiency': False, 'destroy_speeds': [{'block': 'minecraft:web', 'speed': 15}]}
            if mat in K.RARITY:
                comps['minecraft:rarity'] = K.RARITY[mat]
            if mat == 'brasite':
                comps['minecraft:fire_resistant'] = {'value': True}
                comps['pv:brulant'] = {}
            if mat == 'eclipsium':
                comps['minecraft:fire_resistant'] = {'value': True}
                comps['minecraft:glint'] = True
            item(iid, f'{tfr} {fr_de}', f'{en_m} {ten}', tex_item(iid, P.item(mask, mat)), comps, category='equipment',
                 group=f'minecraft:itemGroup.name.{ {"epee": "sword", "pioche": "pickaxe", "hache": "axe", "pelle": "shovel", "houe": "hoe"}[tid] }',
                 stack=1)
    # armes primitives
    for iid, fr, en, mask, mat, handle, dmg, dur, _ in K.WEAPONS:
        item(iid, fr, en, tex_item(iid, P.item(mask, mat, handle)), {
            'minecraft:durability': {'max_durability': dur}, 'minecraft:hand_equipped': True, 'minecraft:damage': dmg,
            'minecraft:enchantable': {'slot': 'sword', 'value': 10}, 'minecraft:tags': {'tags': ['minecraft:is_sword']}},
            category='equipment', group='minecraft:itemGroup.name.sword', stack=1)
    # armures
    for aid, fr_de, en_m, mat, craft, prot, dmul, bonus in K.ARMORS:
        for i, (pid, pfr, pen, mask, slot, ench, dur, _) in enumerate(K.PIECES):
            iid = f'{pid}_{aid}'
            comps = {
                'minecraft:wearable': {'slot': slot, 'protection': prot[i]},
                'minecraft:durability': {'max_durability': dur * dmul},
                'minecraft:enchantable': {'slot': ench, 'value': 12},
                'minecraft:repairable': {'repair_items': [{'items': ['minecraft:oak_planks', 'minecraft:spruce_planks', 'minecraft:birch_planks'] if craft.startswith('#') else [ident(craft)],
                                                           'repair_amount': 'query.max_durability * 0.25'}]},
                'minecraft:tags': {'tags': ['minecraft:is_armor', 'minecraft:trimmable_armors']},
            }
            if aid in ('brasite', 'gorvath', 'eclipsium'):
                comps['minecraft:fire_resistant'] = {'value': True}
            if aid in K.RARITY:
                comps['minecraft:rarity'] = K.RARITY[aid]
            if aid == 'eclipsium':
                comps['minecraft:glint'] = True
            item(iid, f'{pfr} {fr_de}', f'{en_m} {pen}', tex_item(iid, P.item(mask, mat)), comps, category='equipment',
                 group=f'minecraft:itemGroup.name.{ {"casque": "helmet", "plastron": "chestplate", "jambieres": "leggings", "bottes": "boots"}[pid] }',
                 stack=1)
            # attachable
            layer = 2 if pid == 'jambieres' else 1
            geo = {'casque': 'helmet', 'plastron': 'chestplate', 'jambieres': 'leggings', 'bottes': 'boots'}[pid]
            vis = {'casque': 'variable.helmet_layer_visible = 0.0;', 'plastron': 'variable.chest_layer_visible = 0.0;',
                   'jambieres': 'variable.leg_layer_visible = 0.0;', 'bottes': 'variable.boot_layer_visible = 0.0;'}[pid]
            for who, cond, g in [('', "query.owner_identifier != 'minecraft:player'", f'geometry.humanoid.armor.{geo}'),
                                 ('.player', "query.owner_identifier == 'minecraft:player'", f'geometry.player.armor.{geo}')]:
                att = {'format_version': '1.10.0', 'minecraft:attachable': {'description': {
                    'identifier': f'pv:{iid}{who}', 'item': {f'pv:{iid}': cond},
                    'materials': {'default': 'armor', 'enchanted': 'armor_enchanted'},
                    'textures': {'default': f'textures/models/armor/{aid}_{layer}', 'enchanted': 'textures/misc/enchanted_actor_glint'},
                    'geometry': {'default': g}, 'scripts': {'parent_setup': vis},
                    'render_controllers': ['controller.render.armor']}}}
                if who:
                    att['minecraft:attachable']['description']['scripts']['animate'] = ['offset']
                    att['minecraft:attachable']['description']['animations'] = {'offset': f'animation.armor.{geo}.offset'}
                wjson(f'{RP}/attachables/{iid}{who}.json', att)
        for layer in (1, 2):
            wpng(f'{RP}/textures/models/armor/{aid}_{layer}.png', P.armor_layer(mat, layer, f'{aid}{layer}'))
    # marteaux (3 x 3)
    for mat, fr, en, palette, craft, rarity, tier, dur, eff, dmg, label, size, depth in K.HAMMERS:
        iid = f'marteau_{mat}'
        comps = {
            'minecraft:durability': {'max_durability': dur}, 'minecraft:hand_equipped': True, 'minecraft:damage': dmg,
            'minecraft:enchantable': {'slot': 'pickaxe', 'value': 12},
            'minecraft:tags': {'tags': ['minecraft:is_pickaxe', tier, 'pv:marteau']},
            'minecraft:digger': {'use_efficiency': True, 'destroy_speeds': [
                {'block': {'tags': "q.any_tag('minecraft:is_pickaxe_item_destructible')"}, 'speed': eff},
                {'block': {'tags': "q.any_tag('stone', 'metal', 'rock')"}, 'speed': eff}]},
            'minecraft:rarity': rarity, 'pv:marteau': {'rarete': label, 'taille': size, 'profondeur': depth},
        }
        if craft:
            comps['minecraft:repairable'] = {'repair_items': [{'items': [craft], 'repair_amount': 'query.max_durability * 0.2'}]}
        if mat in ('netherite', 'eclipsium', 'brasite'):
            comps['minecraft:fire_resistant'] = {'value': True}
        if mat == 'eclipsium':
            comps['minecraft:glint'] = True
        handle = 'ossidrite' if mat in ('ossidrite', 'eclipsium', 'netherite') else 'bois'
        fr = f'{fr} ({size}x{size}' + (f'x{depth})' if depth > 1 else ')')
        en = f'{en} ({size}x{size}' + (f'x{depth})' if depth > 1 else ')')
        item(iid, fr, en, tex_item(iid, P.item('hammer', palette, handle, 'ambre' if mat == 'eclipsium' else palette)), comps,
             category='equipment', group='minecraft:itemGroup.name.pickaxe', stack=1)
    # runes d'enchantement
    item('rune_vierge', 'Rune vierge', 'Blank Rune', tex_item('rune_vierge', P.item('rune', 'pierre', 'bois', 'pierre')))
    for rid, fr, en, accent, mx, ing in K.RUNES:
        item(f'rune_{rid}', f'Rune : {fr}', f'Rune: {en}', tex_item(f'rune_{rid}', P.item('rune', 'pierre', 'bois', accent)),
             {'minecraft:glint': True, 'minecraft:rarity': 'rare'}, stack=16)
    item('perle_rappel', 'Perle de rappel', 'Recall Pearl', tex_item('perle_rappel', P.item('gem', 'neantite')),
         {'pv:rappel': {}, 'minecraft:glint': True, 'minecraft:rarity': 'rare', 'minecraft:use_modifiers': {'use_duration': 0.1}}, stack=16)
    item('elixir_braise', 'Élixir de braise', 'Ember Elixir', tex_item('elixir_braise', P.item('bottle', 'fer', 'bois', 'brasite')), {
        'minecraft:food': {'nutrition': 0, 'saturation_modifier': 0, 'can_always_eat': True, 'using_converts_to': 'minecraft:glass_bottle'},
        'minecraft:use_animation': 'drink', 'minecraft:use_modifiers': {'use_duration': 1.6, 'movement_modifier': 0.35}, 'pv:elixir': {}}, stack=16)
    item('goutte_rosee', 'Goutte de rosée géante', 'Giant Dewdrop', tex_item('goutte_rosee', P.item('gem', 'eau')), {
        'minecraft:food': {'nutrition': 2, 'saturation_modifier': 0.5, 'can_always_eat': True},
        'minecraft:use_animation': 'drink', 'minecraft:use_modifiers': {'use_duration': 1.2, 'movement_modifier': 0.35}, 'pv:rosee': {}}, stack=16)
    # trésors du monde des Géants
    item('miel_titan', 'Miel titanesque', 'Titan Honey', tex_item('miel_titan', P.item('bottle', 'fer', 'bois', 'astrite')), {
        'minecraft:food': {'nutrition': 12, 'saturation_modifier': 1.4, 'can_always_eat': True, 'using_converts_to': 'minecraft:glass_bottle'},
        'minecraft:use_animation': 'drink', 'minecraft:use_modifiers': {'use_duration': 1.6, 'movement_modifier': 0.35},
        'minecraft:rarity': 'rare', 'pv:miel': {}}, category='equipment', group='minecraft:itemGroup.name.miscFood', stack=16)
    item('engrais_geant', 'Engrais géant', 'Giant Fertilizer', tex_item('engrais_geant', P.item('raw', 'astrite')),
         {'pv:engrais': {}, 'minecraft:rarity': 'uncommon'}, stack=64)
    item('planeur', 'Planeur de coccinelle', 'Ladybug Glider', tex_item('planeur', P.item('feather', 'sanguinite', 'bois')),
         {'pv:planeur': {}, 'minecraft:hand_equipped': True, 'minecraft:rarity': 'rare', 'minecraft:durability': {'max_durability': 400}},
         category='equipment', stack=1)
    # nouveautés : bottes de braise, ailes célestes, boussole des mondes
    item('bottes_braise', 'Bottes de braise', 'Ember Boots', tex_item('bottes_braise', P.item('boots', 'braise')), {
        'minecraft:wearable': {'slot': 'slot.armor.feet', 'protection': 3}, 'minecraft:durability': {'max_durability': 500},
        'minecraft:enchantable': {'slot': 'armor_feet', 'value': 12}, 'minecraft:fire_resistant': {'value': True}, 'minecraft:rarity': 'epic',
        'minecraft:repairable': {'repair_items': [{'items': ['pv:eclat_braise'], 'repair_amount': 'query.max_durability * 0.25'}]},
        'minecraft:tags': {'tags': ['minecraft:is_armor']}}, category='equipment', group='minecraft:itemGroup.name.boots', stack=1)
    for who, cond, g in [('', "query.owner_identifier != 'minecraft:player'", 'geometry.humanoid.armor.boots'),
                         ('.player', "query.owner_identifier == 'minecraft:player'", 'geometry.player.armor.boots')]:
        att = {'format_version': '1.10.0', 'minecraft:attachable': {'description': {
            'identifier': f'pv:bottes_braise{who}', 'item': {'pv:bottes_braise': cond},
            'materials': {'default': 'armor', 'enchanted': 'armor_enchanted'},
            'textures': {'default': 'textures/models/armor/braise_1', 'enchanted': 'textures/misc/enchanted_actor_glint'},
            'geometry': {'default': g}, 'scripts': {'parent_setup': 'variable.boot_layer_visible = 0.0;'},
            'render_controllers': ['controller.render.armor']}}}
        if who:
            att['minecraft:attachable']['description']['scripts']['animate'] = ['offset']
            att['minecraft:attachable']['description']['animations'] = {'offset': 'animation.armor.boots.offset'}
        wjson(f'{RP}/attachables/bottes_braise{who}.json', att)
    wpng(f'{RP}/textures/models/armor/braise_1.png', P.armor_layer('braise', 1, 'braise1'))
    item('ailes_celestes', 'Ailes célestes', 'Celestial Wings', tex_item('ailes_celestes', P.item('feather', 'celeste', 'or')),
         {'pv:planeur': {'puissance': 2}, 'minecraft:hand_equipped': True, 'minecraft:rarity': 'epic', 'minecraft:glint': True,
          'minecraft:durability': {'max_durability': 900}}, category='equipment', stack=1)
    item('boussole_mondes', 'Boussole des mondes', 'World Compass', tex_item('boussole_mondes', P.item('gem', 'celeste')),
         {'pv:boussole': {}, 'minecraft:rarity': 'rare', 'minecraft:use_modifiers': {'use_duration': 0.1}}, category='equipment', stack=1)
    # combustibles
    item('briquette', 'Briquette de graisse', 'Fat Briquette', tex_item('briquette', P.item('raw', 'cuit')),
         {'minecraft:fuel': {'duration': 200}}, stack=64)
    item('charbon_ambre', "Charbon d'ambre", 'Amber Coal', tex_item('charbon_ambre', P.item('gem', 'ambre', 'bois', 'goudron')),
         {'minecraft:fuel': {'duration': 640}, 'minecraft:rarity': 'uncommon'}, stack=64)
    # objets de survie
    item('bandage', 'Bandage', 'Bandage', tex_item('bandage', P.item('fur', 'os')), {
        'minecraft:food': {'nutrition': 0, 'saturation_modifier': 0, 'can_always_eat': True},
        'minecraft:use_animation': 'eat', 'minecraft:use_modifiers': {'use_duration': 1.0, 'movement_modifier': 0.5}, 'pv:soin': {}}, stack=16)
    item('gourde', "Gourde d'eau fraîche", 'Water Flask', tex_item('gourde', P.item('bottle', 'cuir', 'bois', 'eau')), {
        'minecraft:food': {'nutrition': 2, 'saturation_modifier': 1.0, 'can_always_eat': True, 'using_converts_to': 'pv:gourde_vide'},
        'minecraft:use_animation': 'drink', 'minecraft:use_modifiers': {'use_duration': 1.2, 'movement_modifier': 0.4}, 'pv:boire': {}}, stack=1)
    item('gourde_vide', 'Gourde vide', 'Empty Flask', tex_item('gourde_vide', P.item('bottle', 'cuir', 'bois', 'cuir')),
         {'pv:remplir': {}, 'minecraft:use_modifiers': {'use_duration': 0.1}}, stack=1)
    item('bombe_mineur', 'Bombe de mineur', "Miner's Bomb", tex_item('bombe_mineur', P.item('egg', 'goudron', 'bois', 'brasite')),
         {'pv:bombe': {}, 'minecraft:use_modifiers': {'use_duration': 0.1}}, stack=16)
    item('ragout', 'Ragoût du chasseur', "Hunter's Stew", tex_item('ragout', P.item('cup', 'cuit', 'bois', 'viande')), {
        'minecraft:food': {'nutrition': 12, 'saturation_modifier': 1.2, 'can_always_eat': True, 'using_converts_to': 'minecraft:bowl'},
        'minecraft:use_animation': 'eat', 'minecraft:use_modifiers': {'use_duration': 1.6, 'movement_modifier': 0.35}, 'pv:ragout': {}}, stack=1)
    # nourriture
    for iid, fr, en, mask, mat, nut, sat in K.FOODS:
        item(iid, fr, en, tex_item(iid, P.item(mask, mat)), {
            'minecraft:food': {'nutrition': nut, 'saturation_modifier': sat},
            'minecraft:use_animation': 'eat', 'minecraft:use_modifiers': {'use_duration': 1.6, 'movement_modifier': 0.35},
            'minecraft:tags': {'tags': ['minecraft:is_food', 'minecraft:is_meat']}}, category='equipment', group='minecraft:itemGroup.name.miscFood')
    # objets à script
    item('briquet_ambre', "Briquet d'ambre", 'Amber Lighter', tex_item('briquet_ambre', P.item('lighter', 'fer', 'ossidrite', 'ambre')),
         {'minecraft:durability': {'max_durability': 64}, 'pv:briquet': {}}, category='equipment', stack=1)
    item('codex', 'Codex de Primévale', 'Primevale Codex', tex_item('codex', P.item('book', 'cuir', 'ambre', 'ambre')),
         {'minecraft:glint': True, 'pv:codex': {}}, stack=1)
    item('selle_primitive', 'Selle primitive', 'Primal Saddle', tex_item('selle_primitive', P.item('saddle', 'cuir', 'bois', 'ambre')), stack=1)
    item('seau_seve', "Seau de sève d'ambre", 'Amber Sap Bucket', tex_item('seau_seve', P.item('bucket', 'fer', 'bois', 'seve')),
         {'pv:seau': {'liquide': 'seve'}}, stack=1)
    item('seau_goudron', 'Seau de goudron', 'Tar Bucket', tex_item('seau_goudron', P.item('bucket', 'fer', 'bois', 'goudron')),
         {'pv:seau': {'liquide': 'goudron'}}, stack=1)
    item('fiole_seve', 'Fiole de sève', 'Sap Vial', tex_item('fiole_seve', P.item('bottle', 'fer', 'bois', 'seve')), {
        'minecraft:food': {'nutrition': 2, 'saturation_modifier': 0.6, 'can_always_eat': True, 'using_converts_to': 'minecraft:glass_bottle'},
        'minecraft:use_animation': 'drink', 'minecraft:use_modifiers': {'use_duration': 1.6, 'movement_modifier': 0.35}, 'pv:fiole': {}},
        stack=16)
    item('cor_givre', 'Cor de givre', 'Frost Horn', tex_item('cor_givre', P.item('horn', 'givre', 'bois', 'fourrure')),
         {'pv:cor': {'boss': 'matriarche', 'biome': 'toundra'}, 'minecraft:use_modifiers': {'use_duration': 0.1}}, category='equipment', stack=1)
    item('cor_cendre', 'Cor de cendre', 'Ash Horn', tex_item('cor_cendre', P.item('horn', 'gorvath', 'bois', 'brasite')),
         {'pv:cor': {'boss': 'gorvath', 'biome': 'volcan'}, 'minecraft:use_modifiers': {'use_duration': 0.1}}, category='equipment', stack=1)
    # œufs
    for sp in K.EGGS:
        m = K.MOBS[sp]
        a, b = m['egg']
        P.MAT['egg_' + sp] = [P.shade(P.hexc(a), 0.6)[:3] and '#%02x%02x%02x' % P.shade(P.hexc(a), 0.6)[:3], a,
                             '#%02x%02x%02x' % P.shade(P.hexc(a), 1.25)[:3], '#ffffff']
        P.MAT['eggx_' + sp] = [b, b, b, b]
        item(f'oeuf_{sp}', f"Œuf de {m['fr']}", f"{m['en']} Egg", tex_item(f'oeuf_{sp}', P.item('egg', 'egg_' + sp, 'bois', 'eggx_' + sp)),
             {'pv:oeuf': {'espece': sp}}, stack=16)


# ================================================================== créatures
def entity_bp(eid, m):
    prof = m['profile']
    fam = [eid, 'pv', 'mob']
    if m['home'] in ('primevale', 'geant'):
        fam.append(m['home'])
    w, h = m['size']
    c = {
        'minecraft:type_family': {'family': fam},
        'minecraft:collision_box': {'width': w, 'height': h},
        'minecraft:health': {'value': m['health'], 'max': m['health']},
        'minecraft:movement': {'value': m['speed']},
        'minecraft:physics': {},
        'minecraft:pushable_by_block': {}, 'minecraft:pushable_by_entity': {},
        'minecraft:nameable': {},
        'minecraft:loot': {'table': f'loot_tables/pv/entities/{eid}.json'},
        'minecraft:behavior.look_at_player': {'priority': 8, 'look_distance': 8, 'probability': 0.02},
        'minecraft:behavior.random_look_around': {'priority': 9},
        'minecraft:jump.static': {},
        'minecraft:conditional_bandwidth_optimization': {},
    }
    groups, events = {}, {}
    spawn_seq = []
    swim = prof.startswith('swim')
    fly = prof in ('flyer_hostile', 'flyer_mount', 'ambient_flyer', 'flyer_neutral')
    if swim:
        c.update({
            'minecraft:breathable': {'breathes_water': True, 'breathes_air': False, 'total_supply': 15, 'suffocate_time': 0},
            'minecraft:navigation.generic': {'is_amphibious': False, 'can_path_over_water': False, 'can_swim': True, 'can_walk': False, 'can_breach': True},
            'minecraft:movement.amphibious': {'max_turn': 10},
            'minecraft:underwater_movement': {'value': m['speed'] * 1.2},
            'minecraft:behavior.random_swim': {'priority': 7, 'speed_multiplier': 1.0, 'interval': 20, 'xz_dist': 12, 'y_dist': 6},
            'minecraft:behavior.swim_idle': {'priority': 8, 'idle_time': 5.0, 'success_rate': 0.1},
        })
        c['minecraft:physics'] = {'has_gravity': False}
    elif fly:
        c.update({
            'minecraft:breathable': {'total_supply': 15, 'suffocate_time': 0},
            'minecraft:can_fly': {}, 'minecraft:flying_speed': {'value': 0.12 if prof != 'ambient_flyer' else 0.18},
            'minecraft:navigation.hover': {'can_path_over_water': True, 'can_path_from_air': True, 'avoid_damage_blocks': True, 'avoid_water': True},
            'minecraft:movement.hover': {},
            'minecraft:behavior.random_hover': {'priority': 7, 'xz_dist': 10, 'y_dist': 5, 'y_offset': -1, 'interval': 1},
        })
        c['minecraft:physics'] = {'has_gravity': False}
    else:
        c.update({
            'minecraft:breathable': {'total_supply': 15, 'suffocate_time': 0},
            'minecraft:navigation.walk': {'can_path_over_water': prof != 'hostile_amphibious', 'avoid_water': prof != 'hostile_amphibious',
                                          'avoid_damage_blocks': True, 'can_swim': prof == 'hostile_amphibious'},
            'minecraft:movement.basic': {},
            'minecraft:behavior.float': {'priority': 0},
            'minecraft:behavior.random_stroll': {'priority': 7, 'speed_multiplier': 0.8},
            'minecraft:can_climb': {},
        })
        if prof == 'hostile_amphibious':
            c['minecraft:underwater_movement'] = {'value': 0.15}
            c['minecraft:breathable'] = {'total_supply': 60, 'suffocate_time': 0, 'breathes_water': True}
    dmg = m.get('damage', 0)
    # --- attaques
    def melee(prio=3, speed=1.3):
        return {'minecraft:attack': {'damage': dmg},
                'minecraft:behavior.melee_box_attack': {'priority': prio, 'speed_multiplier': speed, 'track_target': True}}
    hostile_target = {'minecraft:behavior.nearest_attackable_target': {'priority': 2, 'must_see': True, 'reselect_targets': True,
                      'within_radius': 24, 'entity_types': [{'filters': {'test': 'is_family', 'subject': 'other', 'value': 'player'}, 'max_dist': 24}]},
                      'minecraft:behavior.hurt_by_target': {'priority': 1, 'alert_same_type': True}}
    if prof in ('hostile', 'hostile_amphibious', 'swim_hostile'):
        c.update(melee()); c.update(hostile_target)
        if prof == 'hostile':
            c['minecraft:behavior.random_stroll']['priority'] = 6
    if prof == 'flyer_hostile':
        c.update(hostile_target)
        c['minecraft:fire_immune'] = {}
        c['minecraft:shooter'] = {'def': 'minecraft:small_fireball'}
        c['minecraft:behavior.ranged_attack'] = {'priority': 3, 'attack_radius': 14, 'charge_shoot_trigger': 2, 'charge_charged_trigger': 1,
                                                 'attack_interval_min': 2, 'attack_interval_max': 4}
        c['minecraft:attack'] = {'damage': dmg}
    if prof == 'flyer_neutral':
        c['minecraft:attack'] = {'damage': dmg}
        c['minecraft:behavior.melee_box_attack'] = {'priority': 3, 'speed_multiplier': 1.3, 'track_target': True}
        c['minecraft:behavior.hurt_by_target'] = {'priority': 1, 'alert_same_type': True}
    if prof in ('neutral', 'mount_neutral', 'giant'):
        c.update(melee(3, 1.2))
        c['minecraft:behavior.hurt_by_target'] = {'priority': 1, 'alert_same_type': True}
    if prof in ('passive', 'mount', 'critter', 'swim_passive', 'ambient_flyer', 'flyer_mount'):
        c['minecraft:behavior.panic'] = {'priority': 1, 'speed_multiplier': 1.4}
    if prof == 'raptor':
        c.update(melee(3, 1.4))
        c['minecraft:behavior.leap_at_target'] = {'priority': 2, 'yd': 0.4, 'must_be_on_ground': True}
    # --- reproduction / bébés
    food = m.get('food')
    if food:
        c['minecraft:breedable'] = {'require_tame': False, 'breed_items': food,
                                    'breeds_with': {'mate_type': f'pv:{eid}', 'baby_type': f'pv:{eid}',
                                                    'breed_event': {'event': 'minecraft:entity_born', 'target': 'baby'}}}
        c['minecraft:behavior.breed'] = {'priority': 4, 'speed_multiplier': 1.0}
        c['minecraft:behavior.tempt'] = {'priority': 5, 'speed_multiplier': 1.1, 'items': food}
        c['minecraft:behavior.follow_parent'] = {'priority': 6, 'speed_multiplier': 1.1}
        groups['pv:bebe'] = {'minecraft:is_baby': {}, 'minecraft:scale': {'value': 0.45},
                             'minecraft:ageable': {'duration': 1200, 'feed_items': food,
                                                   'grow_up': {'event': 'minecraft:ageable_grow_up', 'target': 'self'}}}
        groups['pv:adulte'] = {'minecraft:experience_reward': {'on_bred': 'Math.Random(1,7)', 'on_death': 'query.last_hit_by_player ? Math.Random(1,3) : 0'}}
    # --- dressage
    tame = prof in ('mount', 'mount_neutral', 'flyer_mount', 'giant', 'raptor')
    ride_seat_y = {'moussard': 0.85, 'cornebrume': 1.55, 'colossaure': 3.4, 'pteronce': 0.9, 'griffe_vive': 1.1}
    if tame:
        tame_items = {'raptor': ['pv:viande_crue', 'minecraft:beef', 'minecraft:porkchop', 'minecraft:mutton'],
                      'flyer_mount': ['minecraft:cod', 'minecraft:salmon', 'pv:viande_crue'],
                      'giant': ['pv:fleur_ambre'], 'mount': ['minecraft:golden_carrot', 'minecraft:carrot'],
                      'mount_neutral': ['pv:fleur_ambre', 'minecraft:golden_apple']}[prof]
        tame_items = m.get('tame', tame_items)
        groups['pv:sauvage'] = {'minecraft:tameable': {'probability': 0.25 if prof != 'giant' else 0.1, 'tame_items': tame_items,
                                                       'tame_event': {'event': 'pv:dresse', 'target': 'self'}}}
        if prof == 'raptor':
            groups['pv:sauvage'].update(hostile_target)
        dom = {'minecraft:is_tamed': {}, 'minecraft:behavior.follow_owner': {'priority': 4, 'speed_multiplier': 1.1, 'start_distance': 10, 'stop_distance': 3},
               'minecraft:leashable': {'soft_distance': 4, 'hard_distance': 6, 'max_distance': 10}}
        if prof == 'raptor':
            dom['minecraft:behavior.owner_hurt_by_target'] = {'priority': 1}
            dom['minecraft:behavior.owner_hurt_target'] = {'priority': 2}
            dom['minecraft:behavior.follow_owner']['priority'] = 5
        groups['pv:dresse'] = dom
        if prof != 'raptor':
            seats = [{'position': [0, m.get('seat', ride_seat_y.get(eid, 1.0)), 0]}]
            if m.get('seats') == 2:
                seats = [{'position': [0, m['seat'], -0.5]}, {'position': [0, m['seat'], 0.7]}]
            if eid == 'colossaure':
                seats = [{'position': [0, 3.4, -0.6]}, {'position': [0, 3.4, 0.8]}]
            monture = {'minecraft:rideable': {'seat_count': len(seats), 'crouching_skip_interact': True, 'family_types': ['player'],
                                              'interact_text': 'action.interact.ride.horse', 'seats': seats},
                       'minecraft:behavior.player_ride_tamed': {'priority': 1}}
            if prof == 'flyer_mount':
                monture['minecraft:free_camera_controlled'] = {'strafe_speed_modifier': 1.0, 'backwards_movement_modifier': 0.5}
                monture['minecraft:vertical_movement_action'] = {'vertical_velocity': 0.4}
                monture['minecraft:flying_speed'] = {'value': 0.22}
            else:
                monture['minecraft:input_ground_controlled'] = {}
                if prof == 'mount_neutral':
                    monture['minecraft:can_power_jump'] = {}
                    monture['minecraft:horse.jump_strength'] = {'value': 0.8}
            groups['pv:monture'] = monture
            del groups['pv:dresse']['minecraft:behavior.follow_owner']
    # --- boss
    if prof == 'boss':
        c.update(melee(3, 1.25))
        c.update(hostile_target)
        c['minecraft:boss'] = {'should_darken_sky': True, 'hud_range': 64, 'name': m['fr']}
        c['minecraft:knockback_resistance'] = {'value': 0.9}
        c['minecraft:fire_immune'] = {}
        c['minecraft:experience_reward'] = {'on_death': '200'}
        c['minecraft:despawn'] = {'despawn_from_distance': {}, 'filters': {'test': 'is_persistent', 'value': False}}
        del c['minecraft:despawn']
        c['minecraft:persistent'] = {}
        c['minecraft:damage_sensor'] = {'triggers': [{'cause': 'fall', 'deals_damage': 'no'}]}
    if prof == 'giant':
        c['minecraft:knockback_resistance'] = {'value': 0.8}
        c['minecraft:damage_sensor'] = {'triggers': [{'cause': 'fall', 'deals_damage': 'no'}]}
    if m['home'] in ('primevale', 'geant') and prof != 'boss':
        c['minecraft:despawn'] = {'despawn_from_distance': {'min_distance': 48, 'max_distance': 96}}
    if eid in ('braisier',):
        c['minecraft:fire_immune'] = {}
    if eid == 'pteronce' or eid == 'libellule':
        c['minecraft:damage_sensor'] = {'triggers': [{'cause': 'fall', 'deals_damage': 'no'}]}
    # --- événements
    add_spawn = []
    if food:
        events['minecraft:entity_spawned'] = {'randomize': [
            {'weight': 92, 'add': {'component_groups': ['pv:adulte'] + (['pv:sauvage'] if tame else [])}},
            {'weight': 8, 'add': {'component_groups': ['pv:bebe'] + (['pv:sauvage'] if tame else [])}}]}
        events['minecraft:entity_born'] = {'add': {'component_groups': ['pv:bebe'] + (['pv:sauvage'] if tame else [])}}
        grow = [{'remove': {'component_groups': ['pv:bebe']}, 'add': {'component_groups': ['pv:adulte']}}]
        if tame and 'pv:monture' in groups:
            grow.append({'filters': {'test': 'has_component', 'value': 'minecraft:is_tamed'}, 'add': {'component_groups': ['pv:monture']}})
        events['minecraft:ageable_grow_up'] = {'sequence': grow}
    elif tame:
        events['minecraft:entity_spawned'] = {'add': {'component_groups': ['pv:sauvage']}}
    if tame:
        seq = [{'remove': {'component_groups': ['pv:sauvage']}, 'add': {'component_groups': ['pv:dresse']}}]
        if 'pv:monture' in groups:
            seq.append({'filters': {'test': 'is_baby', 'value': False}, 'add': {'component_groups': ['pv:monture']}})
        events['pv:dresse'] = {'sequence': seq}
        # œuf : bébé déjà dressé
        events['pv:eclosion'] = {'sequence': [
            {'remove': {'component_groups': ['pv:sauvage', 'pv:adulte']}, 'add': {'component_groups': ['pv:bebe', 'pv:dresse']}}]}
    elif food:
        events['pv:eclosion'] = {'sequence': [{'remove': {'component_groups': ['pv:adulte']}, 'add': {'component_groups': ['pv:bebe']}}]}
    events.setdefault('pv:rien', {})
    if eid in K.SOUNDS:
        c['minecraft:ambient_sound_interval'] = {'value': 10.0 if prof != 'boss' else 6.0, 'range': 14.0, 'event_name': 'ambient'}
    desc = {'identifier': f'pv:{eid}', 'is_spawnable': True, 'is_summonable': True,
            'spawn_category': 'monster' if prof in ('hostile', 'raptor', 'hostile_amphibious', 'swim_hostile', 'flyer_hostile', 'boss')
            else 'water_creature' if swim else 'ambient' if prof == 'ambient_flyer' else 'creature'}
    data = {'format_version': '1.21.60', 'minecraft:entity': {'description': desc, 'component_groups': groups,
                                                               'components': c, 'events': events}}
    wjson(f'{BP}/entities/{eid}.json', data)
    # loot
    pools = []
    for it, mn, mx in m['loot']:
        name = it if it.startswith('minecraft:') else f'pv:{it}'
        pools.append({'rolls': 1, 'entries': [{'type': 'item', 'name': name, 'weight': 1,
                                                'functions': [{'function': 'set_count', 'count': {'min': mn, 'max': mx}},
                                                              {'function': 'looting_enchant', 'count': {'min': 0, 'max': 1}}]}]})
        if name in ('pv:viande_crue', 'pv:steak_colosse'):
            pools[-1]['entries'][0]['functions'].append({'function': 'furnace_smelt', 'conditions': [
                {'condition': 'entity_properties', 'entity': 'this', 'properties': {'on_fire': True}}]})
    wjson(f'{BP}/loot_tables/pv/entities/{eid}.json', {'pools': pools})


def entity_rp(eid, m):
    rig = m['rig']()
    W, H = M.layout(rig)
    tex = M.paint(rig, m['colors'], eid, W, H, m.get('pattern'))
    wpng(f'{RP}/textures/entity/{eid}.png', tex)
    gid = f'geometry.pv.{eid}'
    wjson(f'{RP}/models/entity/{eid}.geo.json', M.geometry(rig, W, H, gid))
    kind = 'swim' if m['profile'].startswith('swim') else 'walk'
    wjson(f'{RP}/animations/{eid}.animation.json', M.animations(rig, f'pv_{eid}', kind))
    a, b = m['egg']
    ce = {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
        'identifier': f'pv:{eid}', 'materials': {'default': 'entity_alphatest'},
        'textures': {'default': f'textures/entity/{eid}'}, 'geometry': {'default': gid},
        'animations': {'walk': f'animation.pv_{eid}.walk', 'look': f'animation.pv_{eid}.look', 'idle': f'animation.pv_{eid}.idle'},
        'scripts': {'animate': [{'walk': 'query.modified_move_speed'}, 'look', 'idle']},
        'render_controllers': ['controller.render.default'],
        'spawn_egg': {'base_color': a, 'overlay_color': b}}}}
    if m['profile'] == 'boss':
        ce['minecraft:client_entity']['description']['scripts']['scale'] = '1.0'
    wjson(f'{RP}/entity/{eid}.entity.json', ce)
    lang(f'entity.pv:{eid}.name', m['fr'], m['en'])
    lang(f'item.spawn_egg.entity.pv:{eid}.name', f"Œuf d'apparition : {m['fr']}", f"Spawn {m['en']}")
    return rig


def simple_entity_rp(eid, rig, colors, fr, en, egg=None, pattern=None):
    W, H = M.layout(rig)
    wpng(f'{RP}/textures/entity/{eid}.png', M.paint(rig, colors, eid, W, H, pattern))
    gid = f'geometry.pv.{eid}'
    wjson(f'{RP}/models/entity/{eid}.geo.json', M.geometry(rig, W, H, gid))
    wjson(f'{RP}/animations/{eid}.animation.json', M.animations(rig, f'pv_{eid}', 'walk'))
    d = {'identifier': f'pv:{eid}', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': f'textures/entity/{eid}'},
         'geometry': {'default': gid}, 'animations': {'idle': f'animation.pv_{eid}.idle'}, 'scripts': {'animate': ['idle']},
         'render_controllers': ['controller.render.default']}
    if egg:
        d['spawn_egg'] = {'base_color': egg[0], 'overlay_color': egg[1]}
    wjson(f'{RP}/entity/{eid}.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': d}})
    lang(f'entity.pv:{eid}.name', fr, en)
    if egg:
        lang(f'item.spawn_egg.entity.pv:{eid}.name', f"Œuf d'apparition : {fr}", f'Spawn {en}')


def build_birds():
    for bid, b in K.BIRDS.items():
        c = {
            'minecraft:type_family': {'family': [bid, 'pv', 'oiseau', 'mob']},
            'minecraft:collision_box': {'width': 0.4, 'height': 0.3},
            'minecraft:health': {'value': 4, 'max': 4},
            'minecraft:physics': {'has_gravity': False, 'has_collision': False},
            'minecraft:breathable': {'total_supply': 15, 'suffocate_time': 0, 'breathes_water': True},
            'minecraft:damage_sensor': {'triggers': [{'cause': 'fall', 'deals_damage': 'no'}, {'cause': 'fly_into_wall', 'deals_damage': 'no'},
                                                     {'cause': 'suffocation', 'deals_damage': 'no'}]},
            'minecraft:loot': {'table': 'loot_tables/pv/entities/oiseau.json'},
            'minecraft:ambient_sound_interval': {'value': 6.0, 'range': 10.0, 'event_name': 'ambient'},
            'minecraft:conditional_bandwidth_optimization': {},
        }
        wjson(f'{BP}/entities/{bid}.json', {'format_version': '1.21.60', 'minecraft:entity': {
            'description': {'identifier': f'pv:{bid}', 'is_spawnable': True, 'is_summonable': True, 'spawn_category': 'ambient'},
            'components': c, 'events': {}}})
        simple_entity_rp(bid, M.flyer(bid, 0.55, beak=True, wing=11), b['colors'], b['fr'], b['en'],
                         egg=(b['colors']['base'], b['colors']['belly']))
    wjson(f'{BP}/loot_tables/pv/entities/oiseau.json', {'pools': [{'rolls': 1, 'entries': [{'type': 'item', 'name': 'minecraft:feather', 'weight': 1,
          'functions': [{'function': 'set_count', 'count': {'min': 0, 'max': 2}}]}]}]})


def build_sacs():
    sacs = [(sid, fr, en, n, col, False) for sid, fr, en, n, col in K.SACS]
    sacs.append(('reserve', 'Réserve personnelle', 'Personal Reserve', K.RESERVE_CASES,
                 {'base': '#6b3f22', 'accent': '#c9a73a', 'leg': '#3d2414', 'horn': '#f2a33a', 'glow': '#ffe2a0'}, True))
    for sid, fr, en, n, col, reserve in sacs:
        c = {
            'minecraft:type_family': {'family': [sid, 'pv_sac', 'inanimate']},
            'minecraft:collision_box': {'width': 0.7, 'height': 0.8},
            'minecraft:health': {'value': 10, 'max': 10},
            'minecraft:physics': {'has_gravity': not reserve, 'has_collision': True},
            'minecraft:inventory': {'inventory_size': n, 'container_type': 'inventory', 'private': False},
            'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]},
            'minecraft:knockback_resistance': {'value': 1.0},
            'minecraft:fire_immune': {},
            'minecraft:nameable': {},
        }
        if not reserve:
            c['minecraft:persistent'] = {}
        wjson(f'{BP}/entities/{sid}.json', {'format_version': '1.21.60', 'minecraft:entity': {
            'description': {'identifier': f'pv:{sid}', 'is_spawnable': False, 'is_summonable': True},
            'components': c, 'events': {}}})
        rig = M.pouch(sid) if reserve else M.backpack(sid, 1.0 + 0.15 * (n // 9 - 1))
        simple_entity_rp(sid, rig, col, fr, en)
        icon = P.item('pouch' if reserve else 'backpack', 'cuir' if sid != 'sac_renforce' else 'fer',
                       'cuir', 'ambre' if sid in ('sac_primeval', 'reserve') else 'cuir')
        if sid == 'sac_primeval':
            icon = P.item('backpack', 'fourrure', 'cuir', 'ambre')
        if reserve:
            item('bourse_reserve', 'Bourse de réserve (9 cases)', 'Reserve Pouch (9 slots)', tex_item('bourse_reserve', icon),
                 {'pv:bourse': {}, 'minecraft:glint': True}, category='equipment', stack=1)
        else:
            item(sid, f'{fr} ({n} cases)', f'{en} ({n} slots)', tex_item(sid, icon), {'pv:sac': {'cases': n}}, category='equipment', stack=1)
    item('case_verrouillee', 'Case verrouillée — 10 lingots de fer', 'Locked slot — 10 iron ingots',
         tex_item('case_verrouillee', P.item('lock', 'fer', 'bois', 'fer')), {'minecraft:rarity': 'uncommon'}, category='none', stack=1)


def build_sounds():
    ents = {}
    for eid, (amb, hurt, death, lo, hi) in K.SOUNDS.items():
        ents[f'pv:{eid}'] = {'volume': 1.0, 'pitch': [lo, hi], 'events': {'ambient': amb, 'hurt': hurt, 'death': death}}
    wjson(f'{RP}/sounds.json', {'entity_sounds': {'entities': ents}})


def build_door():
    """Porte des Âges : grande porte à deux battants qui s'ouvre sur le portail de Primévale."""
    r = M.Rig('porte_ages')
    C = M.C
    r.bone('cadre', [0, 0, 0], cubes=[
        C([-40, 0, -8], [80, 4, 16], 'base'),                       # marche
        C([-40, 4, -6], [16, 100, 12], 'base'), C([24, 4, -6], [16, 100, 12], 'base'),   # colonnes
        C([-42, 96, -8], [20, 8, 16], 'accent'), C([22, 96, -8], [20, 8, 16], 'accent'),  # chapiteaux
        C([-40, 104, -8], [80, 12, 16], 'base'),                    # linteau
        C([-26, 116, -6], [52, 8, 12], 'accent'),                   # fronton
        C([-12, 124, -4], [24, 6, 8], 'base'),
        C([-42, 0, -10], [20, 6, 20], 'base'), C([22, 0, -10], [20, 6, 20], 'base'),      # socles
    ])
    r.bone('runes', [0, 60, 0], parent='cadre', cubes=[
        C([-36, 16, -7], [8, 74, 1], 'glow'), C([28, 16, -7], [8, 74, 1], 'glow'),
        C([-34, 108, -9], [68, 2, 1], 'glow')])
    r.bone('gemme', [0, 111, -9], parent='cadre', cubes=[C([-5, 106, -11], [10, 10, 3], 'glow')])
    for name, x0, sx in (('battant_g', -24, 1), ('battant_d', 24, -1)):
        xs = x0 if sx > 0 else x0 - 24
        r.bone(name, [x0, 4, 0], cubes=[
            C([xs, 4, -2], [24, 80, 4], 'wood'),
            C([xs, 18, -3], [24, 3, 1], 'accent'), C([xs, 62, -3], [24, 3, 1], 'accent'),
            C([xs + (16 if sx > 0 else 5), 38, -4], [3, 8, 2], 'horn'),
            C([xs + 4, 28, -3], [16, 28, 1], 'glow2'),
        ])
    W, H = M.layout(r)
    colors = {'base': '#3a3634', 'accent': '#c9a73a', 'glow': '#f2a33a', 'glow2': '#c46d12', 'horn': '#8a8a8a', 'wood': '#3a2614', 'head': '#3a3634', 'eye': '#3a3634'}
    wpng(f'{RP}/textures/entity/porte_ages.png', M.paint(r, colors, 'porte', W, H, 'scales'))
    geo = M.geometry(r, W, H, 'geometry.pv.porte_ages')
    geo['minecraft:geometry'][0]['description'].update({'visible_bounds_width': 8, 'visible_bounds_height': 10, 'visible_bounds_offset': [0, 4, 0]})
    wjson(f'{RP}/models/entity/porte_ages.geo.json', geo)
    ease = lambda a: {'0.0': [0, 0, 0], '0.35': [0, a * 0.04, 0], '0.6': [0, 0, 0], '2.6': [0, a, 0]}
    back = lambda a: {'0.0': [0, a, 0], '1.8': [0, 0, 0]}
    wjson(f'{RP}/animations/porte_ages.animation.json', {'format_version': '1.8.0', 'animations': {
        'animation.pv_porte.idle': {'loop': True, 'bones': {
            'gemme': {'scale': '1 + math.sin(query.life_time * 120) * 0.08'},
            'runes': {'scale': [1, 1, '1 + math.sin(query.life_time * 90) * 0.5']}}},
        'animation.pv_porte.ferme': {'loop': True, 'bones': {'battant_g': {'rotation': [0, 0, 0]}, 'battant_d': {'rotation': [0, 0, 0]}}},
        'animation.pv_porte.ouvrir': {'animation_length': 2.6, 'hold_on_last_frame': True, 'bones': {
            'battant_g': {'rotation': ease(-105)}, 'battant_d': {'rotation': ease(105)}}},
        'animation.pv_porte.fermer': {'animation_length': 1.8, 'hold_on_last_frame': True, 'bones': {
            'battant_g': {'rotation': back(-105)}, 'battant_d': {'rotation': back(105)}}}}})
    wjson(f'{RP}/animation_controllers/porte_ages.ac.json', {'format_version': '1.10.0', 'animation_controllers': {
        'controller.animation.pv_porte': {'initial_state': 'fermee', 'states': {
            'fermee': {'animations': ['ferme'], 'transitions': [{'ouverture': "q.property('pv:etat') == 'ouverte'"}]},
            'ouverture': {'animations': ['ouvrir'], 'transitions': [{'fermeture': "q.property('pv:etat') == 'fermee'"}]},
            'fermeture': {'animations': ['fermer'], 'transitions': [{'ouverture': "q.property('pv:etat') == 'ouverte'"}]}}}}})
    wjson(f'{RP}/entity/porte_ages.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
        'identifier': 'pv:porte_ages', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': 'textures/entity/porte_ages'},
        'geometry': {'default': 'geometry.pv.porte_ages'},
        'animations': {'idle': 'animation.pv_porte.idle', 'ferme': 'animation.pv_porte.ferme', 'ouvrir': 'animation.pv_porte.ouvrir',
                       'fermer': 'animation.pv_porte.fermer', 'etat': 'controller.animation.pv_porte'},
        'scripts': {'animate': ['idle', 'etat']}, 'render_controllers': ['controller.render.default']}}})
    wjson(f'{BP}/entities/porte_ages.json', {'format_version': '1.21.60', 'minecraft:entity': {
        'description': {'identifier': 'pv:porte_ages', 'is_spawnable': False, 'is_summonable': True,
                        'properties': {'pv:etat': {'type': 'enum', 'values': ['fermee', 'ouverte'], 'default': 'fermee', 'client_sync': True}}},
        'components': {
            'minecraft:type_family': {'family': ['porte_ages', 'inanimate']},
            'minecraft:collision_box': {'width': 0.1, 'height': 0.1},
            'minecraft:custom_hit_test': {'hitboxes': [{'pivot': [-2, 3.3, 0], 'width': 1.1, 'height': 6.6}, {'pivot': [2, 3.3, 0], 'width': 1.1, 'height': 6.6},
                                                       {'pivot': [0, 7, 0], 'width': 5, 'height': 1}]},
            'minecraft:physics': {'has_gravity': False, 'has_collision': False},
            'minecraft:health': {'value': 100, 'max': 100},
            'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]},
            'minecraft:knockback_resistance': {'value': 1.0}, 'minecraft:fire_immune': {}, 'minecraft:persistent': {}},
        'events': {}}})
    lang('entity.pv:porte_ages.name', 'Porte des Âges', 'Gate of Ages')
    item('porte_ages', 'Porte des Âges', 'Gate of Ages', tex_item('porte_ages', P.item('book', 'netherite', 'or', 'ambre')),
         {'pv:porte': {}, 'minecraft:rarity': 'epic', 'minecraft:glint': True}, category='equipment', stack=1)
    item('cle_ages', 'Clé des Âges', 'Key of Ages', tex_item('cle_ages', P.item('lighter', 'or', 'ambre', 'ambre')),
         {'minecraft:rarity': 'rare', 'minecraft:glint': True}, category='equipment', stack=1)


def build_fours():
    """Fours à 2, 3 et 4 cases : cuisent plusieurs objets différents en même temps (script)."""
    trims = {2: ('#b87333', 'Four double', 'Double Furnace'), 3: ('#c8c8c8', 'Four triple', 'Triple Furnace'),
             4: ('#f2c040', 'Four quadruple', 'Quadruple Furnace')}
    for n, (trim, fr, en) in trims.items():
        eid = f'four_{n}'
        r = M.Rig(eid)
        r.bone('body', [0, 0, 0], cubes=[
            M.C([-8, 0, -8], [16, 15, 16], 'base'),
            M.C([-8.2, 14.5, -8.2], [16.4, 1.5, 16.4], 'accent'),
            M.C([-6, 3, -8.6], [12, 6, 1], 'glow'),
            M.C([-7, 10, -8.5], [14, 2, 0.8], 'accent'),
            M.C([-2, 16, -2], [4, 4, 4], 'base')])
        for k in range(n):
            x = -7 + k * (14 / n) + 0.5
            r.bone(f'case{k}', [0, 0, 0], parent='body', cubes=[M.C([x, 12.5, -8.6], [14 / n - 1, 1, 0.6], 'horn')])
        simple_entity_rp(eid, r, {'base': '#5f6064', 'belly': '#4a4b4f', 'accent': trim, 'glow': '#ff8a2a', 'horn': '#2a2a2a', 'head': '#5f6064'},
                         f'{fr} ({n} cases)', f'{en} ({n} slots)')
        wjson(f'{BP}/entities/{eid}.json', {'format_version': '1.21.60', 'minecraft:entity': {
            'description': {'identifier': f'pv:{eid}', 'is_spawnable': False, 'is_summonable': True},
            'components': {
                'minecraft:type_family': {'family': [eid, 'pv_four', 'inanimate']},
                'minecraft:collision_box': {'width': 0.95, 'height': 1.0},
                'minecraft:health': {'value': 10, 'max': 10},
                'minecraft:physics': {'has_gravity': False, 'has_collision': True},
                'minecraft:inventory': {'inventory_size': 2 * n + 1, 'container_type': 'inventory', 'private': False},
                'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]},
                'minecraft:knockback_resistance': {'value': 1.0}, 'minecraft:fire_immune': {}, 'minecraft:persistent': {},
                'minecraft:nameable': {}}, 'events': {}}})
        item(eid, f'{fr} ({n} cases)', f'{en} ({n} slots)', tex_item(eid, P.storage_block('fer' if n < 4 else 'or', eid, 'metal')),
             {'pv:four': {'cases': n}, 'minecraft:rarity': ['common', 'uncommon', 'rare'][n - 2]}, category='items', stack=1)


def build_entities():
    build_door()
    build_fours()
    for eid, m in K.MOBS.items():
        entity_bp(eid, m)
        entity_rp(eid, m)
    build_birds()
    build_sacs()
    # grimoire flottant de l'Autel des Arcanes
    rig = M.Rig('grimoire')
    rig.bone('livre', [0, 4, 0], cubes=[M.C([-3, 3, -4], [6, 1, 8], 'base'), M.C([-2.5, 4, -3.5], [5, 1, 7], 'accent'),
                                        M.C([-3, 5, -4], [6, 0.5, 8], 'base'), M.C([-0.5, 3, -4], [1, 3, 8], 'glow')])
    wjson(f'{BP}/entities/grimoire.json', {'format_version': '1.21.60', 'minecraft:entity': {
        'description': {'identifier': 'pv:grimoire', 'is_spawnable': False, 'is_summonable': True},
        'components': {'minecraft:type_family': {'family': ['pv_grimoire', 'inanimate']}, 'minecraft:collision_box': {'width': 0.01, 'height': 0.01},
                       'minecraft:physics': {'has_gravity': False, 'has_collision': False}, 'minecraft:health': {'value': 1, 'max': 1},
                       'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]}, 'minecraft:persistent': {},
                       'minecraft:pushable_by_entity': {}}, 'events': {}}})
    W, H = M.layout(rig)
    wpng(f'{RP}/textures/entity/grimoire.png', M.paint(rig, {'base': '#6b1f2a', 'accent': '#efe2c8', 'glow': '#f2a33a', 'head': '#6b1f2a'}, 'grim', W, H))
    wjson(f'{RP}/models/entity/grimoire.geo.json', M.geometry(rig, W, H, 'geometry.pv.grimoire'))
    wjson(f'{RP}/animations/grimoire.animation.json', {'format_version': '1.8.0', 'animations': {'animation.pv_grimoire.idle': {'loop': True, 'bones': {
        'livre': {'rotation': [0, 'query.life_time * 45', 'math.sin(query.life_time * 90) * 6'], 'position': [0, 'math.sin(query.life_time * 120) * 1.2', 0]}}}}})
    wjson(f'{RP}/entity/grimoire.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
        'identifier': 'pv:grimoire', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': 'textures/entity/grimoire'},
        'geometry': {'default': 'geometry.pv.grimoire'}, 'animations': {'idle': 'animation.pv_grimoire.idle'}, 'scripts': {'animate': ['idle']},
        'render_controllers': ['controller.render.default']}}})
    lang('entity.pv:grimoire.name', 'Grimoire', 'Grimoire')
    build_sounds()
    # apparitions naturelles dans le monde normal et le Nether
    spawns = [
        ('moussard', 'animal', ['minecraft:moss_block', 'minecraft:grass_block'], 'pv_prairie', 12, 2, 4, None),
        ('cerf_lanterne', 'animal', ['minecraft:grass_block'], 'pv_lanterne', 10, 1, 3, None),
        ('rodeur_cendres', 'monster', ['pv:cendre', 'minecraft:sand', 'minecraft:grass_block'], 'pv_cendrelande', 30, 1, 3, (0, 7)),
        ('braisier', 'monster', ['minecraft:blackstone', 'minecraft:netherrack', 'pv:minerai_brasite'], 'pv_forge', 25, 1, 2, None),
        ('salamandre', 'animal', ['minecraft:netherrack', 'minecraft:blackstone', 'minecraft:basalt', 'minecraft:soul_soil'], ['nether'], 6, 1, 2, None),
        ('spectre_neant', 'monster', ['minecraft:end_stone'], ['the_end'], 4, 1, 1, None),
        ('golem_magma', 'monster', ['minecraft:netherrack', 'minecraft:blackstone', 'minecraft:basalt', 'minecraft:magma'], ['nether'], 8, 1, 1, None),
        ('chauve_souris_cendre', 'ambient', ['minecraft:netherrack', 'minecraft:basalt', 'minecraft:soul_soil'], ['nether'], 10, 2, 4, None),
        ('chouette', 'ambient', ['minecraft:grass_block', 'minecraft:podzol', 'minecraft:oak_leaves', 'minecraft:spruce_leaves'], ['forest', 'taiga'], 5, 1, 1, None),
        ('herisson', 'animal', ['minecraft:grass_block', 'minecraft:podzol'], ['forest', 'plains', 'pv_lanterne'], 8, 1, 2, None),
        ('lynx_pins', 'animal', ['minecraft:grass_block', 'minecraft:podzol', 'minecraft:snow'], ['taiga', 'cold'], 6, 1, 2, None),
        ('crapaud_lune', 'animal', ['minecraft:grass_block', 'minecraft:mud', 'minecraft:mangrove_roots'], ['swamp', 'mangrove_swamp'], 10, 2, 4, None),
        ('scarabee', 'monster', ['minecraft:sand', 'minecraft:red_sand', 'minecraft:terracotta'], ['desert', 'mesa'], 25, 1, 2, (0, 7)),
    ]
    for eid, pop, blocks, tag, wt, mn, mx, bright in spawns:
        cond = {'minecraft:spawns_on_surface': {}, 'minecraft:spawns_on_block_filter': blocks,
                'minecraft:weight': {'default': wt}, 'minecraft:herd': {'min_size': mn, 'max_size': mx},
                'minecraft:biome_filter': {'test': 'has_biome_tag', 'value': tag} if isinstance(tag, str) else
                {'any_of': [{'test': 'has_biome_tag', 'value': t} for t in tag]}}
        if bright:
            cond['minecraft:brightness_filter'] = {'min': bright[0], 'max': bright[1], 'adjust_for_weather': True}
            cond['minecraft:difficulty_filter'] = {'min': 'easy', 'max': 'hard'}
        else:
            cond['minecraft:brightness_filter'] = {'min': 0 if pop == 'monster' else 7, 'max': 15, 'adjust_for_weather': False}
        wjson(f'{BP}/spawn_rules/{eid}.json', {'format_version': '1.8.0', 'minecraft:spawn_rules': {
            'description': {'identifier': f'pv:{eid}', 'population_control': pop}, 'conditions': [cond]}})


# ================================================================== recettes
def shaped(rid, pattern, key, result, count=1):
    k = {}
    for ch, it in key.items():
        k[ch] = {'tag': it[1:]} if it.startswith('#') else {'item': ident(it) if not it.startswith('minecraft:') else it}
    first = next((v['item'] for v in k.values() if 'item' in v), 'minecraft:oak_planks')
    wjson(f'{BP}/recipes/{rid}.json', {'format_version': '1.20.10', 'minecraft:recipe_shaped': {
        'description': {'identifier': f'pv:{rid}'}, 'tags': ['crafting_table'], 'pattern': pattern, 'key': k,
        'unlock': [{'item': first}], 'result': {'item': ident(result) if not result.startswith('minecraft:') else result, 'count': count}}})


def shapeless(rid, ingredients, result, count=1):
    ing = [{'item': ident(i) if not i.startswith('minecraft:') else i} for i in ingredients]
    wjson(f'{BP}/recipes/{rid}.json', {'format_version': '1.20.10', 'minecraft:recipe_shapeless': {
        'description': {'identifier': f'pv:{rid}'}, 'tags': ['crafting_table'], 'ingredients': ing,
        'unlock': [ing[0]], 'result': {'item': ident(result) if not result.startswith('minecraft:') else result, 'count': count}}})


def furnace(rid, inp, out, tags=('furnace', 'blast_furnace')):
    wjson(f'{BP}/recipes/{rid}.json', {'format_version': '1.20.10', 'minecraft:recipe_furnace': {
        'description': {'identifier': f'pv:{rid}'}, 'tags': list(tags), 'input': ident(inp), 'output': ident(out)}})


def build_recipes():
    for raw, ingot in K.SMELT:
        furnace(f'fondre_{raw}', raw, ingot)
    for oid, *_ in K.ORES:
        pass
    for mat, it, kind in K.STORAGE:
        shaped(f'bloc_{mat}', ['XXX', 'XXX', 'XXX'], {'X': it}, f'bloc_{mat}')
        shapeless(f'{it}_depuis_bloc', [f'bloc_{mat}'], it, 9)
    for mat, craft, *_ in K.TOOL_SETS:
        shaped(f'epee_{mat}', ['X', 'X', 'S'], {'X': craft, 'S': 'minecraft:stick'}, f'epee_{mat}')
        shaped(f'pioche_{mat}', ['XXX', ' S ', ' S '], {'X': craft, 'S': 'minecraft:stick'}, f'pioche_{mat}')
        shaped(f'hache_{mat}', ['XX', 'XS', ' S'], {'X': craft, 'S': 'minecraft:stick'}, f'hache_{mat}')
        shaped(f'pelle_{mat}', ['X', 'S', 'S'], {'X': craft, 'S': 'minecraft:stick'}, f'pelle_{mat}')
        shaped(f'houe_{mat}', ['XX', ' S', ' S'], {'X': craft, 'S': 'minecraft:stick'}, f'houe_{mat}')
    for aid, _, _, _, craft, *_ in K.ARMORS:
        for pid, *_r in K.PIECES:
            shaped(f'{pid}_{aid}', _r[-1], {'X': craft}, f'{pid}_{aid}')
    for iid, *_r, (pat, key) in K.WEAPONS:
        shaped(iid, pat, key, iid)
    for mat, fr, en, palette, craft, *_ in K.HAMMERS:
        if craft:
            shaped(f'marteau_{mat}', ['XXX', 'XSX', ' S '], {'X': craft, 'S': 'minecraft:stick'}, f'marteau_{mat}')
    wjson(f'{BP}/recipes/marteau_netherite.json', {'format_version': '1.20.10', 'minecraft:recipe_smithing_transform': {
        'description': {'identifier': 'pv:marteau_netherite'}, 'tags': ['smithing_table'],
        'template': 'minecraft:netherite_upgrade_smithing_template', 'base': 'pv:marteau_diamant',
        'addition': 'minecraft:netherite_ingot', 'result': 'pv:marteau_netherite'}})
    shaped('lingot_eclipsium', ['FOF', 'OAO', 'FOF'], {'F': 'fragment_eclipsium', 'O': 'lingot_ossidrite', 'A': 'ambre'}, 'lingot_eclipsium')
    shaped('rune_vierge', [' D ', 'DOD', ' D '], {'D': 'minecraft:polished_deepslate', 'O': 'eclat_orvane'}, 'rune_vierge', 2)
    for rid, fr, en, accent, mx, ing in K.RUNES:
        shapeless(f'rune_{rid}', ['rune_vierge', ing], f'rune_{rid}')
    shaped('enclume_runique', ['AOA', ' N '], {'A': 'astrite', 'O': 'eclat_orvane', 'N': 'minecraft:anvil'}, 'enclume_runique')
    shaped('bourse_reserve', [' S ', 'LIL', 'LLL'], {'S': 'minecraft:string', 'L': 'minecraft:leather', 'I': 'minecraft:iron_ingot'}, 'bourse_reserve')
    shaped('sac_cuir', ['LSL', 'L L', 'LLL'], {'S': 'minecraft:string', 'L': 'minecraft:leather'}, 'sac_cuir')
    shaped('sac_renforce', ['ILI', 'LSL', 'ILI'], {'I': 'minecraft:iron_ingot', 'L': 'minecraft:leather', 'S': 'sac_cuir'}, 'sac_renforce')
    shaped('sac_primeval', ['FAF', 'FSF', 'FFF'], {'F': 'fourrure', 'A': 'ambre', 'S': 'sac_renforce'}, 'sac_primeval')
    furnace('griller_viande', 'viande_crue', 'viande_cuite', ('furnace', 'smoker', 'campfire', 'soul_campfire'))
    furnace('griller_steak', 'pv:steak_colosse', 'viande_cuite', ('furnace', 'smoker', 'campfire', 'soul_campfire'))
    shapeless('planches_fougere', ['tronc_fougere'], 'planches_fougere', 4)
    shapeless('planches_lanterne', ['tronc_lanterne'], 'minecraft:oak_planks', 4)
    shaped('baton_fougere', ['P', 'P'], {'P': 'planches_fougere'}, 'minecraft:stick', 4)
    shaped('etabli_fougere', ['PP', 'PP'], {'P': 'planches_fougere'}, 'minecraft:crafting_table')
    shaped('coffre_fougere', ['PPP', 'P P', 'PPP'], {'P': 'planches_fougere'}, 'minecraft:chest')
    shaped('pierre_echo', ['DDD', 'DOD', 'DDD'], {'D': 'minecraft:cobbled_deepslate', 'O': 'eclat_orvane'}, 'pierre_echo', 8)
    shaped('pierre_echo_pierre', ['DDD', 'DOD', 'DDD'], {'D': 'minecraft:cobblestone', 'O': 'eclat_orvane'}, 'pierre_echo', 8)
    shaped('pierre_echo_amethyste', ['DDD', 'DOD', 'DDD'], {'D': 'minecraft:cobblestone', 'O': 'minecraft:amethyst_shard'}, 'pierre_echo', 8)
    shaped('pierre_echo_lapis', ['DDD', 'DOD', 'DDD'], {'D': 'minecraft:cobblestone', 'O': 'minecraft:lapis_lazuli'}, 'pierre_echo', 8)
    shaped('porte_ages', ['PGP', 'POP', 'PGP'], {'P': 'pierre_echo', 'G': 'minecraft:gold_block', 'O': 'eclat_orvane'}, 'porte_ages')
    shaped('cle_ages', [' A', 'G ', 'G '], {'A': 'astrite', 'G': 'minecraft:gold_ingot'}, 'cle_ages')
    shapeless('briquet_ambre_simple', ['minecraft:flint_and_steel', 'minecraft:gold_ingot'], 'briquet_ambre')
    shaped('lanterne_garde', [' O ', 'OLO', ' O '], {'O': 'eclat_orvane', 'L': 'minecraft:lantern'}, 'lanterne_garde')
    shaped('lanterne_garde_or', [' G ', 'GLG', ' G '], {'G': 'minecraft:gold_ingot', 'L': 'minecraft:lantern'}, 'lanterne_garde')
    shaped('tourelle_ambre', ['III', 'DAD', 'SSS'], {'I': 'minecraft:iron_ingot', 'D': 'minecraft:dispenser', 'A': 'astrite', 'S': 'minecraft:stone_bricks'}, 'tourelle_ambre')
    shaped('collecteur', [' H ', 'OPO'], {'H': 'minecraft:hopper', 'O': 'eclat_orvane', 'P': 'minecraft:ender_pearl'}, 'collecteur')
    shaped('piege_pics', ['F F', 'III'], {'F': 'minecraft:flint', 'I': 'minecraft:iron_ingot'}, 'piege_pics', 4)
    shaped('autel_arcanes', [' B ', 'DED', 'OOO'], {'B': 'minecraft:book', 'D': 'minecraft:diamond', 'E': 'minecraft:enchanting_table', 'O': 'minecraft:obsidian'}, 'autel_arcanes')
    shaped('perle_rappel', [' N ', 'NEN', ' N '], {'N': 'neantite', 'E': 'minecraft:ender_pearl'}, 'perle_rappel', 2)
    shapeless('debris_meteore', ['fragment_meteore', 'fragment_meteore', 'fragment_meteore', 'fragment_meteore', 'minecraft:gold_ingot'], 'minecraft:netherite_scrap')
    shaped('brique_lierre', ['MMM', 'MOM', 'MMM'], {'M': 'minecraft:mossy_cobblestone', 'O': 'minecraft:bone_meal'}, 'brique_lierre', 8)
    shapeless('engrais_geant', ['pollen_dore', 'minecraft:bone_meal', 'minecraft:bone_meal'], 'engrais_geant', 4)
    shaped('planeur', ['EEE', 'SFS'], {'E': 'elytre_coccinelle', 'S': 'minecraft:stick', 'F': 'minecraft:string'}, 'planeur')
    shapeless('pollen_lumiere', ['pollen_dore', 'pollen_dore', 'minecraft:glass_bottle'], 'minecraft:glowstone_dust', 4)
    shaped('bottes_braise', ['E E', 'B B'], {'E': 'eclat_braise', 'B': 'lingot_brasite'}, 'bottes_braise')
    shaped('ailes_celestes', ['C C', 'CPC'], {'C': 'celestine', 'P': 'planeur'}, 'ailes_celestes')
    shaped('boussole_mondes', [' C ', 'CBC', ' C '], {'C': 'celestine', 'B': 'minecraft:compass'}, 'boussole_mondes')
    shapeless('briquette', ['graisse_animale', 'minecraft:coal'], 'briquette', 2)
    shapeless('briquette_bois', ['graisse_animale', 'minecraft:charcoal'], 'briquette', 2)
    shapeless('charbon_ambre', ['ambre', 'minecraft:coal', 'minecraft:coal'], 'charbon_ambre', 2)
    shapeless('bandage', ['tissu', 'tissu', 'soie'], 'bandage', 2)
    shapeless('bandage_laine', ['minecraft:white_wool', 'soie'], 'bandage', 2)
    shaped('gourde', [' S ', 'L L', ' L '], {'S': 'soie', 'L': 'minecraft:leather'}, 'gourde_vide')
    shapeless('bombe_mineur', ['glande_explosive', 'soie', 'minecraft:gunpowder'], 'bombe_mineur', 2)
    shaped('lanterne_graisse', [' N ', 'NGN', ' N '], {'N': 'minecraft:iron_nugget', 'G': 'graisse_animale'}, 'lanterne_graisse')
    shaped('four_2', ['FIF'], {'F': 'minecraft:furnace', 'I': 'minecraft:iron_ingot'}, 'four_2')
    shaped('four_3', ['FIF', ' B '], {'F': 'pv:four_2', 'I': 'minecraft:furnace', 'B': 'minecraft:iron_block'}, 'four_3')
    shaped('four_4', ['GFG', ' B '], {'F': 'pv:four_3', 'G': 'minecraft:gold_ingot', 'B': 'minecraft:blast_furnace'}, 'four_4')
    shaped('soie_corde', ['SS', 'SS'], {'S': 'soie'}, 'minecraft:string', 6)
    shapeless('os_poli_poudre', ['os_poli'], 'minecraft:bone_meal', 6)
    shaped('broyeur', ['I I', 'SGS', 'SSS'], {'I': 'minecraft:iron_ingot', 'G': 'minecraft:grindstone', 'S': 'minecraft:cobblestone'}, 'broyeur')
    shaped('etabli_reparation', ['III', 'PTP', 'PPP'], {'I': 'minecraft:iron_ingot', 'T': 'minecraft:crafting_table', 'P': '#minecraft:planks'}, 'etabli_reparation')
    shaped('ascenseur', [' I ', 'SES', ' I '], {'I': 'minecraft:iron_ingot', 'S': 'minecraft:stone', 'E': 'minecraft:ender_pearl'}, 'ascenseur', 2)
    shaped('puits', ['S S', 'SCS', 'SSS'], {'S': 'minecraft:stone_bricks', 'C': 'cuve'}, 'puits')
    shaped('poubelle', ['I I', 'ICI', 'III'], {'I': 'minecraft:iron_ingot', 'C': 'minecraft:cactus'}, 'poubelle')
    shaped('marmite', ['I I', 'IBI', 'ICI'], {'I': 'minecraft:iron_ingot', 'B': 'minecraft:bowl', 'C': 'minecraft:campfire'}, 'marmite')
    shaped('arroseur', ['BBB', 'IOI'], {'B': 'minecraft:bone_block', 'I': 'minecraft:iron_ingot', 'O': 'eclat_orvane'}, 'arroseur')
    shaped('trampoline', ['SSS', 'PPP'], {'S': 'minecraft:slime_ball', 'P': '#minecraft:planks'}, 'trampoline', 2)
    shapeless('pave_route', ['minecraft:gravel', 'minecraft:cobblestone', 'minecraft:sugar'], 'pave_route', 4)
    shapeless('elixir_braise', ['minecraft:glass_bottle', 'ecaille_salamandre', 'minecraft:magma_cream'], 'elixir_braise')
    shaped('briquet_ambre', ['A ', ' I'], {'A': 'astrite', 'I': 'minecraft:iron_ingot'}, 'briquet_ambre')
    shaped('codex', ['O', 'B'], {'O': 'eclat_orvane', 'B': 'minecraft:book'}, 'codex')
    shapeless('codex_depart', ['minecraft:book', 'minecraft:stick'], 'codex')
    shaped('cuve', ['S S', 'S S', 'SSS'], {'S': 'minecraft:stone_bricks'}, 'cuve')
    shaped('station_ambre', ['AAA', 'OTO', 'OOO'], {'A': 'ambre', 'O': 'lingot_ossidrite', 'T': 'minecraft:crafting_table'}, 'station_ambre')
    shaped('selle_primitive', ['LLL', 'FSF'], {'L': 'minecraft:leather', 'F': 'fourrure', 'S': 'minecraft:string'}, 'selle_primitive')
    shaped('cor_givre', ['F O', 'FAF', ' F '], {'F': 'fourrure', 'O': 'lingot_ossidrite', 'A': 'ambre'}, 'cor_givre')
    shaped('cor_cendre', ['B C', 'BGB', ' B '], {'B': 'lingot_brasite', 'C': 'coeur_givre', 'G': 'corne'}, 'cor_cendre')
    shaped('fiole_seve_bouteille', ['A', 'G'], {'A': 'ambre', 'G': 'minecraft:glass_bottle'}, 'fiole_seve')
    shaped('seau_seve_craft', ['AAA', ' B '], {'A': 'ambre', 'B': 'minecraft:bucket'}, 'seau_seve')
    shaped('fleur_ambre_graine', [' A ', 'AFA', ' A '], {'A': 'ambre', 'F': 'minecraft:dandelion'}, 'fleur_ambre', 2)
    shapeless('os_depuis_fossile', ['fragment_fossile'], 'minecraft:bone_meal', 6)
    shaped('bloc_cendre', ['CC', 'CC'], {'C': 'minecraft:charcoal'}, 'cendre', 4)


# ================================================================== monde : features, biomes, structures
def nbt_write(root):
    out = bytearray()

    def name(s):
        b = s.encode('utf-8'); out.extend(struct.pack('<H', len(b))); out.extend(b)

    def payload(tag, v):
        if tag == 3: out.extend(struct.pack('<i', v))
        elif tag == 2: out.extend(struct.pack('<h', v))
        elif tag == 1: out.extend(struct.pack('<b', v))
        elif tag == 8: name(v)
        elif tag == 9:
            et, items = v
            out.append(et); out.extend(struct.pack('<i', len(items)))
            for it in items:
                payload(et, it)
        elif tag == 10:
            for k, (t, vv) in v.items():
                out.append(t); name(k); payload(t, vv)
            out.append(0)
    out.append(10); name(''); payload(10, root)
    return bytes(out)


def chest_nbt(items, x, y, z):
    """Contenu d'un coffre : liste de (objet, quantité)."""
    its = [{'Count': (1, n), 'Damage': (2, 0), 'Name': (8, it), 'Slot': (1, slot), 'WasPickedUp': (1, 0)}
           for slot, (it, n) in enumerate(items)]
    return {'block_entity_data': (10, {'id': (8, 'Chest'), 'Findable': (1, 0), 'isMovable': (1, 1),
                                       'Items': (9, (10, its)), 'x': (3, x), 'y': (3, y), 'z': (3, z)})}


def structure(name, size, blocks, chests=None):
    """blocks : dict {(x,y,z): (nom, états)} ; chests : {(x,y,z): [(objet, n), ...]}"""
    sx, sy, sz = size
    palette, pidx, layer0 = [], {}, []
    for x in range(sx):
        for y in range(sy):
            for z in range(sz):
                b = blocks.get((x, y, z))
                if b is None:
                    layer0.append(-1); continue
                key = (b[0], json.dumps(b[1], sort_keys=True))
                if key not in pidx:
                    pidx[key] = len(palette)
                    states = {}
                    for k, v in b[1].items():
                        if isinstance(v, bool): states[k] = (1, int(v))
                        elif isinstance(v, int): states[k] = (3, v)
                        else: states[k] = (8, v)
                    palette.append({'name': (8, b[0]), 'states': (10, states), 'version': (3, 18168865)})
                layer0.append(pidx[key])
    pos_data = {}
    for (cx, cy, cz), items in (chests or {}).items():
        pos_data[str((cx * sy + cy) * sz + cz)] = (10, chest_nbt(items, cx, cy, cz))
    root = {
        'format_version': (3, 1),
        'size': (9, (3, [sx, sy, sz])),
        'structure': (10, {
            'block_indices': (9, (9, [(3, layer0), (3, [-1] * len(layer0))])),
            'entities': (9, (10, [])),
            'palette': (10, {'default': (10, {
                'block_palette': (9, (10, palette)),
                'block_position_data': (10, pos_data)})}),
        }),
        'structure_world_origin': (9, (3, [0, 0, 0])),
    }
    path = f'{BP}/structures/pv/{name}.mcstructure'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(nbt_write(root))


def build_structures():
    import random
    r = random.Random(7)
    LOG = ('pv:tronc_fougere', {'minecraft:block_face': 'up'})
    FROND = ('pv:palmes_fougere', {})
    # arbre-fougère géant (palmier primitif)
    for v, hgt in [(1, 8), (2, 11), (3, 14)]:
        S = 11
        b = {}
        c = S // 2
        for y in range(hgt):
            b[(c, y, c)] = LOG
            if v == 3 and y < 3:
                for dx, dz in [(1, 0), (0, 1), (1, 1)]:
                    b[(c + dx, y, c + dz)] = LOG
        top = hgt
        for dx, dz in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)]:
            for k in range(1, 5 + (v > 1)):
                drop = (k * k) // 7
                x, z, y = c + dx * k, c + dz * k, top - drop
                if 0 <= x < S and 0 <= z < S and y >= 0:
                    b[(x, y, z)] = FROND
        b[(c, top, c)] = FROND
        b[(c, top + 1, c)] = FROND
        structure(f'arbre_fougere_{v}', (S, top + 2, S), b)
    # arbre-lanterne (monde normal)
    S = 9
    for v in (1, 2):
        b = {}
        c = S // 2
        hgt = 6 + v
        for y in range(hgt):
            b[(c, y, c)] = ('pv:tronc_lanterne', {'minecraft:block_face': 'up'})
        for y in range(hgt - 3, hgt + 2):
            rad = 3 if y < hgt else 2 if y == hgt else 1
            for x in range(c - rad, c + rad + 1):
                for z in range(c - rad, c + rad + 1):
                    if (x - c) ** 2 + (z - c) ** 2 <= rad * rad + 1 and (x, y, z) not in b:
                        if r.random() < 0.9:
                            b[(x, y, z)] = ('pv:feuilles_lanterne', {})
        structure(f'arbre_lanterne_{v}', (S, hgt + 2, S), b)
    # pin de givre (toundra)
    b = {}
    S = 7; c = 3
    for y in range(9):
        b[(c, y, c)] = ('minecraft:spruce_log', {'pillar_axis': 'y'})
    for y in range(3, 11):
        rad = max(0, (10 - y) // 3)
        for x in range(c - rad, c + rad + 1):
            for z in range(c - rad, c + rad + 1):
                if abs(x - c) + abs(z - c) <= rad + 1 and (x, y, z) not in b:
                    b[(x, y, z)] = ('minecraft:spruce_leaves', {'persistent_bit': True, 'update_bit': False})
                    if y < 10 and r.random() < 0.4:
                        b.setdefault((x, y + 1, z), ('minecraft:snow_layer', {'height': 0, 'covered_bit': False}))
    structure('pin_givre', (S, 12, S), b)
    # squelette fossile
    b = {}
    for z in range(9):
        b[(2, 0, z)] = ('minecraft:bone_block', {'pillar_axis': 'z', 'deprecated': 0})
        if z % 2 == 0 and 1 < z < 8:
            b[(1, 1, z)] = ('minecraft:bone_block', {'pillar_axis': 'y', 'deprecated': 0})
            b[(3, 1, z)] = ('minecraft:bone_block', {'pillar_axis': 'y', 'deprecated': 0})
            b[(1, 2, z)] = ('minecraft:bone_block', {'pillar_axis': 'x', 'deprecated': 0})
            b[(3, 2, z)] = ('minecraft:bone_block', {'pillar_axis': 'x', 'deprecated': 0})
    b[(2, 1, 0)] = ('minecraft:bone_block', {'pillar_axis': 'y', 'deprecated': 0})
    b[(2, 2, 0)] = ('pv:fossile_primitif', {})
    structure('squelette', (5, 3, 9), b)
    # nid de griffe-vive
    b = {}
    for x in range(5):
        for z in range(5):
            if (x - 2) ** 2 + (z - 2) ** 2 <= 5:
                b[(x, 0, z)] = ('minecraft:hay_block', {'pillar_axis': 'y', 'deprecated': 0}) if (x + z) % 2 else ('minecraft:coarse_dirt' if False else 'minecraft:dirt', {'dirt_type': 'coarse'}) if False else ('minecraft:coarse_dirt', {})
    for p in [(2, 1, 2), (1, 1, 2), (2, 1, 1)]:
        b[p] = ('minecraft:bone_block', {'pillar_axis': 'y', 'deprecated': 0})
    structure('nid', (5, 2, 5), b)
    # autel primitif en ruine (point de repère, ambre au centre)
    b = {}
    for x in range(7):
        for z in range(7):
            b[(x, 0, z)] = ('minecraft:mossy_stone_bricks', {}) if r.random() < 0.5 else ('minecraft:stone_bricks', {})
    for (x, z) in [(0, 0), (6, 0), (0, 6), (6, 6)]:
        for y in range(1, r.randint(2, 5)):
            b[(x, y, z)] = ('minecraft:mossy_stone_bricks', {})
    b[(3, 1, 3)] = ('pv:bloc_ambre', {})
    b[(3, 2, 3)] = ('pv:fleur_ambre', {})
    structure('autel', (7, 5, 7), b)
    # cône volcanique miniature (décor des champs volcaniques)
    b = {}
    S = 13; c = 6
    for y in range(9):
        rad = 6 - y * 0.6
        for x in range(S):
            for z in range(S):
                d = ((x - c) ** 2 + (z - c) ** 2) ** 0.5
                if d <= rad and (d >= rad - 2.2 or y < 2):
                    b[(x, y, z)] = ('minecraft:basalt', {'pillar_axis': 'y'}) if r.random() < 0.6 else ('minecraft:blackstone', {})
                elif d < rad - 2.2 and y >= 2:
                    if y == 6:
                        b[(x, y, z)] = ('minecraft:lava', {'liquid_depth': 0})
    structure('cone', (S, 9, S), b)


def build_sky_islands():
    """Îles volantes du monde normal : 6 variantes avec cascades, arbres, fleurs, célestine et coffre."""
    import random, math
    LOOT = [
        [('pv:celestine', 4), ('minecraft:diamond', 2), ('minecraft:golden_apple', 1), ('pv:rune_plume', 1), ('minecraft:experience_bottle', 8)],
        [('pv:celestine', 6), ('minecraft:emerald', 5), ('pv:rune_vierge', 2), ('minecraft:ender_pearl', 2), ('minecraft:bread', 6)],
        [('pv:celestine', 3), ('pv:ailes_celestes', 1), ('minecraft:iron_ingot', 9), ('minecraft:name_tag', 1)],
        [('pv:celestine', 5), ('minecraft:diamond', 3), ('pv:astrite', 4), ('minecraft:saddle', 1), ('minecraft:cooked_beef', 6)],
        [('pv:celestine', 8), ('pv:boussole_mondes', 1), ('minecraft:gold_ingot', 7), ('pv:rune_foudre', 1)],
        [('pv:celestine', 4), ('minecraft:enchanted_golden_apple', 1), ('pv:eclat_orvane', 6), ('minecraft:experience_bottle', 12)],
    ]
    for v in range(6):
        r = random.Random(500 + v)
        R = 6 + v + (v // 2)                 # rayon du dessus : 6 à 13
        depth = 6 + R                        # profondeur du cône
        S = 2 * R + 5
        H = depth + 14
        c = S // 2
        top = depth
        b, chests = {}, {}
        noise = [[r.random() for _ in range(S)] for _ in range(S)]
        for y in range(depth + 1):
            t = 1 - (top - y) / depth          # 0 en bas, 1 en haut
            rad = R * (t ** 0.65) + 0.5
            for x in range(S):
                for z in range(S):
                    d = math.hypot(x - c, z - c) + (noise[x][z] - 0.5) * 1.6
                    if d > rad:
                        continue
                    if y == top:
                        b[(x, y, z)] = ('minecraft:grass_block', {})
                    elif y >= top - 2:
                        b[(x, y, z)] = ('minecraft:dirt', {'dirt_type': 'normal'})
                    else:
                        roll = r.random()
                        if roll < 0.035:
                            b[(x, y, z)] = ('pv:minerai_celestine', {})
                        elif roll < 0.05:
                            b[(x, y, z)] = ('minecraft:iron_ore', {})
                        elif roll < 0.06:
                            b[(x, y, z)] = ('minecraft:coal_ore', {})
                        elif roll < 0.063 and v >= 3:
                            b[(x, y, z)] = ('minecraft:diamond_ore', {})
                        else:
                            b[(x, y, z)] = ('minecraft:stone', {'stone_type': 'stone'} if False else {}) if r.random() < 0.8 else ('minecraft:andesite', {})
        # célestine visible sous l'île
        for k in range(4 + v):
            x, z = c + r.randint(-2, 2), c + r.randint(-2, 2)
            for y in range(depth):
                if (x, y, z) in b:
                    b[(x, y, z)] = ('pv:minerai_celestine', {})
                    break
        surf = [(x, z) for x in range(S) for z in range(S) if (x, top, z) in b]
        edge = [(x, z) for (x, z) in surf if any((x + dx, top, z + dz) not in b for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
        inner = [p for p in surf if p not in edge]
        # mare + cascade (le long du bord)
        if v % 2 == 0 and edge:
            ex, ez = edge[r.randrange(len(edge))]
            dx, dz = (1 if ex > c else -1 if ex < c else 0), (1 if ez > c else -1 if ez < c else 0)
            x, z = ex - dx * 2, ez - dz * 2
            for k in range(3):
                px, pz = x + dx * k, z + dz * k
                if (px, top, pz) in b:
                    b[(px, top, pz)] = ('minecraft:water', {'liquid_depth': 0})
        # arbres (chêne ou lanternier)
        used = set()
        for k in range(1 + R // 5):
            if not inner:
                break
            tx, tz = inner[r.randrange(len(inner))]
            if (tx, tz) in used:
                continue
            used.add((tx, tz))
            lantern = r.random() < 0.35
            log = ('pv:tronc_lanterne', {'minecraft:block_face': 'up'}) if lantern else ('minecraft:oak_log', {'pillar_axis': 'y'})
            leaf = ('pv:feuilles_lanterne', {}) if lantern else ('minecraft:oak_leaves', {'persistent_bit': True, 'update_bit': False})
            th = r.randint(4, 6)
            for y in range(top + 1, top + 1 + th):
                b[(tx, y, tz)] = log
            for y in range(top + th - 1, top + th + 3):
                lr = 2 if y < top + th + 1 else 1
                for x in range(tx - lr, tx + lr + 1):
                    for z in range(tz - lr, tz + lr + 1):
                        if 0 <= x < S and 0 <= z < S and abs(x - tx) + abs(z - tz) <= lr + 1 and (x, y, z) not in b and y < H:
                            b[(x, y, z)] = leaf
        # fleurs et herbe
        flowers = ['minecraft:poppy', 'minecraft:dandelion', 'minecraft:cornflower', 'minecraft:oxeye_daisy', 'pv:fleur_ambre', 'minecraft:short_grass']
        for (x, z) in inner:
            if (x, top + 1, z) not in b and b.get((x, top, z), ('',))[0] == 'minecraft:grass_block' and r.random() < 0.22:
                b[(x, top + 1, z)] = (r.choice(flowers), {})
        # coffre
        spots = [p for p in inner if (p[0], top + 1, p[1]) not in b]
        if spots:
            x, z = spots[r.randrange(len(spots))]
            b[(x, top + 1, z)] = ('minecraft:chest', {'minecraft:cardinal_direction': 'south'})
            chests[(x, top + 1, z)] = LOOT[v]
        structure(f'ile_{v}', (S, H, S), b, chests)
    names = [f'ile_{v}' for v in range(6)]
    for n in names:
        wjson(f'{BP}/features/ciel_{n}.json', {'format_version': '1.13.0', 'minecraft:structure_template_feature': {
            'description': {'identifier': f'pv:ciel_{n}'}, 'structure_name': f'pv:{n}', 'adjustment_radius': 2,
            'facing_direction': 'random', 'constraints': {'block_intersection': {'block_allowlist': ['minecraft:air']}}}})
    wjson(f'{BP}/features/iles_volantes.json', {'format_version': '1.13.0', 'minecraft:weighted_random_feature': {
        'description': {'identifier': 'pv:iles_volantes'}, 'features': [[f'pv:ciel_{n}', 1] for n in names]}})
    wjson(f'{BP}/feature_rules/iles_volantes.json', {'format_version': '1.13.0', 'minecraft:feature_rules': {
        'description': {'identifier': 'pv:iles_volantes', 'places_feature': 'pv:iles_volantes'},
        'conditions': {'placement_pass': 'surface_pass', 'minecraft:biome_filter': [{'test': 'has_biome_tag', 'value': 'overworld'}]},
        'distribution': {'iterations': 1, 'scatter_chance': {'numerator': 1, 'denominator': 12},
                         'x': {'distribution': 'uniform', 'extent': [0, 15]}, 'y': {'distribution': 'uniform', 'extent': [165, 215]},
                         'z': {'distribution': 'uniform', 'extent': [0, 15]}}}})


def build_nether_and_amber():
    """Ruines de basalte (Nether), cristaux de braise, arbres et temple d'ambre (Primévale)."""
    import random, math
    r = random.Random(77)
    LOOT = [
        [('pv:lingot_brasite', 4), ('pv:eclat_braise', 6), ('minecraft:gold_ingot', 6), ('minecraft:quartz', 12), ('pv:rune_vierge', 1)],
        [('pv:coeur_magma', 1), ('minecraft:netherite_scrap', 1), ('pv:cendrium', 4), ('pv:elixir_braise', 2), ('minecraft:blaze_rod', 4)],
        [('pv:eclat_braise', 10), ('pv:bottes_braise', 1), ('minecraft:gold_block', 1), ('minecraft:magma_cream', 6)],
    ]
    for v in range(3):
        b, ch = {}, {}
        S, H = 11, 9
        for x in range(S):
            for z in range(S):
                b[(x, 0, z)] = ('minecraft:polished_blackstone_bricks', {}) if (x + z) % 3 else ('minecraft:cracked_polished_blackstone_bricks', {})
        for (x, z) in [(1, 1), (9, 1), (1, 9), (9, 9), (5, 1), (1, 5), (9, 5), (5, 9)]:
            for y in range(1, r.randint(3, 8)):
                b[(x, y, z)] = ('minecraft:basalt', {'pillar_axis': 'y'}) if y % 3 else ('minecraft:polished_blackstone_bricks', {})
            b[(x, 1, z)] = ('minecraft:gilded_blackstone', {})
        for x in range(3, 8):
            for z in range(3, 8):
                b[(x, 1, z)] = ('pv:bloc_brasite', {}) if (x, z) == (5, 5) else ('minecraft:polished_blackstone', {})
        for (x, z) in [(3, 3), (7, 3), (3, 7), (7, 7)]:
            b[(x, 2, z)] = ('pv:cristal_braise', {})
        b[(5, 2, 5)] = ('minecraft:chest', {'minecraft:cardinal_direction': 'south'})
        ch[(5, 2, 5)] = LOOT[v]
        structure(f'ruine_basalte_{v}', (S, H, S), b, ch)
    for v in range(3):
        wjson(f'{BP}/features/nether_ruine_{v}.json', {'format_version': '1.13.0', 'minecraft:structure_template_feature': {
            'description': {'identifier': f'pv:nether_ruine_{v}'}, 'structure_name': f'pv:ruine_basalte_{v}', 'adjustment_radius': 6,
            'facing_direction': 'random', 'constraints': {'grounded': {},
                                                           'block_intersection': {'block_allowlist': ['minecraft:air', 'minecraft:fire', 'minecraft:netherrack', 'minecraft:soul_sand', 'minecraft:soul_soil', 'minecraft:crimson_nylium', 'minecraft:warped_nylium', 'minecraft:basalt', 'minecraft:blackstone']}}}})
    wjson(f'{BP}/features/nether_ruines.json', {'format_version': '1.13.0', 'minecraft:weighted_random_feature': {
        'description': {'identifier': 'pv:nether_ruines'}, 'features': [[f'pv:nether_ruine_{v}', 1] for v in range(3)]}})
    wjson(f'{BP}/feature_rules/nether_ruines.json', {'format_version': '1.13.0', 'minecraft:feature_rules': {
        'description': {'identifier': 'pv:nether_ruines', 'places_feature': 'pv:nether_ruines'},
        'conditions': {'placement_pass': 'surface_pass', 'minecraft:biome_filter': [{'test': 'has_biome_tag', 'value': 'nether'}]},
        'distribution': {'iterations': 3, 'scatter_chance': {'numerator': 1, 'denominator': 8},
                         'x': {'distribution': 'uniform', 'extent': [0, 15]}, 'y': {'distribution': 'uniform', 'extent': [31, 90]},
                         'z': {'distribution': 'uniform', 'extent': [0, 15]}}}})
    # cristaux de braise sur le sol du Nether
    wjson(f'{BP}/features/cristaux_braise.json', {'format_version': '1.21.40', 'minecraft:single_block_feature': {
        'description': {'identifier': 'pv:cristaux_braise'}, 'places_block': 'pv:cristal_braise', 'enforce_placement_rules': False,
        'enforce_survivability_rules': False, 'may_attach_to': {'bottom': ['minecraft:netherrack', 'minecraft:blackstone', 'minecraft:basalt', 'minecraft:soul_soil']},
        'may_replace': ['minecraft:air']}})
    wjson(f'{BP}/feature_rules/cristaux_braise.json', {'format_version': '1.13.0', 'minecraft:feature_rules': {
        'description': {'identifier': 'pv:cristaux_braise', 'places_feature': 'pv:cristaux_braise'},
        'conditions': {'placement_pass': 'surface_pass', 'minecraft:biome_filter': [{'test': 'has_biome_tag', 'value': 'nether'}]},
        'distribution': {'iterations': 60, 'x': {'distribution': 'uniform', 'extent': [0, 15]},
                         'y': {'distribution': 'uniform', 'extent': [20, 110]}, 'z': {'distribution': 'uniform', 'extent': [0, 15]}}}})
    # arbres d'ambre (Primévale)
    for v in (1, 2):
        b = {}
        S = 13; c = 6; hgt = 9 + v * 3
        for y in range(hgt):
            b[(c, y, c)] = ('pv:tronc_fougere', {'minecraft:block_face': 'up'})
            if y < 2:
                for dx, dz in ((1, 0), (0, 1), (-1, 0), (0, -1)):
                    b[(c + dx, y, c + dz)] = ('pv:tronc_fougere', {'minecraft:block_face': 'up'})
        for y in range(hgt - 4, hgt + 2):
            rad = 4 + v - abs(y - (hgt - 1)) // 2
            for x in range(S):
                for z in range(S):
                    if math.hypot(x - c, z - c) <= rad and (x, y, z) not in b and r.random() < 0.85:
                        b[(x, y, z)] = ('pv:feuilles_ambre', {})
        for k in range(3 + v):
            x, z = c + r.randint(-3, 3), c + r.randint(-3, 3)
            b[(x, hgt - 5, z)] = ('pv:bloc_ambre', {})
        structure(f'arbre_ambre_{v}', (S, hgt + 3, S), b)
    # temple d'ambre (Primévale) avec coffre
    b, ch = {}, {}
    S = 15
    for x in range(S):
        for z in range(S):
            for y in range(0, 3):
                if y <= max(0, 2 - min(x, z, S - 1 - x, S - 1 - z)):
                    b[(x, y, z)] = ('minecraft:mossy_stone_bricks', {}) if r.random() < 0.5 else ('minecraft:stone_bricks', {})
    for (x, z) in [(3, 3), (11, 3), (3, 11), (11, 11)]:
        for y in range(3, 10):
            b[(x, y, z)] = ('minecraft:stone_bricks', {}) if y % 3 else ('pv:bloc_ambre', {})
    for x in range(3, 12):
        for z in range(3, 12):
            if x in (3, 11) or z in (3, 11):
                b[(x, 10, z)] = ('minecraft:mossy_stone_bricks', {})
    b[(7, 3, 7)] = ('pv:bloc_ambre', {}); b[(7, 4, 7)] = ('minecraft:chest', {'minecraft:cardinal_direction': 'south'})
    ch[(7, 4, 7)] = [('pv:ambre', 8), ('pv:lingot_ossidrite', 3), ('pv:oeuf_cornebrume', 1), ('pv:fragment_eclipsium', 1),
                    ('pv:rune_vampirisme', 1), ('pv:cor_givre', 1), ('minecraft:diamond', 3)]
    for (x, z) in [(6, 6), (8, 6), (6, 8), (8, 8)]:
        b[(x, 3, z)] = ('pv:cristal_ambre', {})
    structure('temple_ambre', (S, 11, S), b, ch)


def build_world():
    # --- minerais (features + règles)
    for fid, rules, size, iters, ymin, ymax, tag in K.ORE_GEN:
        rr = [{'places_block': blk, 'may_replace': rep} for blk, rep in rules]
        wjson(f'{BP}/features/ore_{fid}.json', {'format_version': '1.13.0', 'minecraft:ore_feature': {
            'description': {'identifier': f'pv:ore_{fid}'}, 'count': size, 'replace_rules': rr}})
        wjson(f'{BP}/feature_rules/ore_{fid}.json', {'format_version': '1.13.0', 'minecraft:feature_rules': {
            'description': {'identifier': f'pv:ore_{fid}', 'places_feature': f'pv:ore_{fid}'},
            'conditions': {'placement_pass': 'underground_pass', 'minecraft:biome_filter': [{'test': 'has_biome_tag', 'value': tag}]},
            'distribution': {'iterations': iters, 'coordinate_eval_order': 'zyx',
                             'x': {'distribution': 'uniform', 'extent': [0, 16]},
                             'y': {'distribution': 'uniform', 'extent': [ymin, ymax]},
                             'z': {'distribution': 'uniform', 'extent': [0, 16]}}}})
    # --- décor des biomes du monde normal
    def surface_struct(fid, names, tag, chance, iters=1):
        feats = []
        for n in names:
            wjson(f'{BP}/features/{fid}_{n}.json', {'format_version': '1.13.0', 'minecraft:structure_template_feature': {
                'description': {'identifier': f'pv:{fid}_{n}'}, 'structure_name': f'pv:{n}', 'adjustment_radius': 4,
                'facing_direction': 'random', 'constraints': {'grounded': {}, 'unburied': {},
                                                               'block_intersection': {'block_allowlist': ['minecraft:air', 'minecraft:short_grass', 'minecraft:tall_grass', 'minecraft:fern']}}}})
            feats.append(f'pv:{fid}_{n}')
        wjson(f'{BP}/features/{fid}.json', {'format_version': '1.13.0', 'minecraft:weighted_random_feature': {
            'description': {'identifier': f'pv:{fid}'}, 'features': [[f, 1] for f in feats]}})
        wjson(f'{BP}/feature_rules/{fid}.json', {'format_version': '1.13.0', 'minecraft:feature_rules': {
            'description': {'identifier': f'pv:{fid}', 'places_feature': f'pv:{fid}'},
            'conditions': {'placement_pass': 'surface_pass', 'minecraft:biome_filter': [{'test': 'has_biome_tag', 'value': tag}]},
            'distribution': {'iterations': iters, **({'scatter_chance': {'numerator': 1, 'denominator': chance}} if chance > 1 else {}),
                             'x': {'distribution': 'uniform', 'extent': [0, 15]}, 'y': 'query.heightmap(variable.worldx, variable.worldz)',
                             'z': {'distribution': 'uniform', 'extent': [0, 15]}}}})
    surface_struct('arbres_lanterne', ['arbre_lanterne_1', 'arbre_lanterne_2'], 'pv_lanterne', 1, 3)
    surface_struct('autels', ['autel'], 'pv_prairie', 40)
    surface_struct('squelettes', ['squelette'], 'pv_cendrelande', 12)

    def surface_block(fid, blk, attach, tag, iters):
        wjson(f'{BP}/features/{fid}.json', {'format_version': '1.21.40', 'minecraft:single_block_feature': {
            'description': {'identifier': f'pv:{fid}'}, 'places_block': blk, 'enforce_placement_rules': True,
            'enforce_survivability_rules': True, 'may_attach_to': {'bottom': attach}}})
        wjson(f'{BP}/feature_rules/{fid}.json', {'format_version': '1.13.0', 'minecraft:feature_rules': {
            'description': {'identifier': f'pv:{fid}', 'places_feature': f'pv:{fid}'},
            'conditions': {'placement_pass': 'surface_pass', 'minecraft:biome_filter': [{'test': 'has_biome_tag', 'value': tag}]},
            'distribution': {'iterations': iters, 'x': {'distribution': 'uniform', 'extent': [0, 15]},
                             'y': 'query.heightmap(variable.worldx, variable.worldz)', 'z': {'distribution': 'uniform', 'extent': [0, 15]}}}})
    surface_block('fleurs_ambre_prairie', 'pv:fleur_ambre', ['minecraft:moss_block', 'minecraft:grass_block'], 'pv_prairie', 3)
    surface_block('fleurs_ambre_lanterne', 'pv:fleur_ambre', ['minecraft:grass_block'], 'pv_lanterne', 2)
    surface_block('fougeres_lanterne', 'pv:fougere_geante', ['minecraft:grass_block'], 'pv_lanterne', 4)
    surface_block('herbe_mousse', 'minecraft:short_grass', ['minecraft:moss_block'], 'pv_prairie', 10)
    surface_block('buissons_morts', 'minecraft:deadbush', ['pv:cendre'], 'pv_cendrelande', 3)

    # --- biomes personnalisés (monde normal et Nether)
    for bid, b in K.BIOMES.items():
        comps = {
            'minecraft:climate': {'downfall': b['downfall'], 'snow_accumulation': [0.0, 0.125], 'temperature': b['temp']},
            'minecraft:surface_builder': {'builder': {'type': 'minecraft:overworld', 'sea_floor_depth': 7,
                                                      'sea_floor_material': 'minecraft:gravel' if not b.get('nether') else 'minecraft:netherrack',
                                                      'foundation_material': b['found'], 'mid_material': b['mid'], 'top_material': b['top'],
                                                      'sea_material': 'minecraft:water' if not b.get('nether') else 'minecraft:lava'}},
            'minecraft:replace_biomes': {'replacements': [{'dimension': b['dim'], 'targets': [f'minecraft:{t}' for t in b['targets']], 'amount': b['amount'],
                                                           'noise_frequency_scale': b['freq']}]},
            'minecraft:tags': {'tags': b['tags']},
        }
        if not b.get('nether'):
            comps['minecraft:overworld_height'] = {'noise_type': 'lowlands' if bid != 'foret_lanterne' else 'default'}

        wjson(f'{BP}/biomes/{bid}.biome.json', {'format_version': '1.26.0', 'minecraft:biome': {
            'description': {'identifier': f'pv:{bid}'}, 'components': comps}})
        wjson(f'{RP}/biomes/{bid}.client_biome.json', {'format_version': '1.21.70', 'minecraft:client_biome': {
            'description': {'identifier': f'pv:{bid}'}, 'components': {
                'minecraft:sky_color': {'sky_color': b['sky']},
                'minecraft:fog_appearance': {'fog_identifier': f'pv:fog_{bid}'},
                'minecraft:water_appearance': {'surface_color': b['water']},
                'minecraft:grass_appearance': {'color': b['grass']},
                'minecraft:foliage_appearance': {'color': b['grass']}}}})
        fog(f'fog_{bid}', b['fog'], 0.4 if not b.get('nether') else 0.1, 1.0 if not b.get('nether') else 0.8)
        lang(f'biome.pv:{bid}', b['fr'])
    # biome par défaut de la dimension Primévale
    wjson(f'{BP}/biomes/primevale.biome.json', {'format_version': '1.26.0', 'minecraft:biome': {
        'description': {'identifier': 'pv:primevale'}, 'components': {
            'minecraft:climate': {'downfall': 0.6, 'snow_accumulation': [0.0, 0.125], 'temperature': 1.0},
            'minecraft:tags': {'tags': ['pv_primevale', 'animal']}}}})
    wjson(f'{RP}/biomes/primevale.client_biome.json', {'format_version': '1.21.70', 'minecraft:client_biome': {
        'description': {'identifier': 'pv:primevale'}, 'components': {
            'minecraft:sky_color': {'sky_color': '#e8a04a'}, 'minecraft:biome_music': {'music_definition': 'pv_primevale'},
            'minecraft:fog_appearance': {'fog_identifier': 'pv:fog_jungle'},
            'minecraft:water_appearance': {'surface_color': '#2f9a8a'},
            'minecraft:grass_appearance': {'color': '#6e9b3f'}, 'minecraft:foliage_appearance': {'color': '#4f6b2e'}}}})
    lang('biome.pv:primevale', 'Primévale', 'Primevale')
    wjson(f'{BP}/biomes/jardin_geant.biome.json', {'format_version': '1.26.0', 'minecraft:biome': {
        'description': {'identifier': 'pv:jardin_geant'}, 'components': {
            'minecraft:climate': {'downfall': 0.8, 'snow_accumulation': [0.0, 0.125], 'temperature': 0.8},
            'minecraft:tags': {'tags': ['pv_geant', 'animal']}}}})
    wjson(f'{RP}/biomes/jardin_geant.client_biome.json', {'format_version': '1.21.70', 'minecraft:client_biome': {
        'description': {'identifier': 'pv:jardin_geant'}, 'components': {
            'minecraft:sky_color': {'sky_color': '#9fd8ff'}, 'minecraft:fog_appearance': {'fog_identifier': 'pv:fog_geant'},
            'minecraft:biome_music': {'music_definition': 'pv_geant'},
            'minecraft:water_appearance': {'surface_color': '#5ab8e8'},
            'minecraft:grass_appearance': {'color': '#5fae3a'}, 'minecraft:foliage_appearance': {'color': '#4f9a2e'}}}})
    fog('fog_geant', '#cfe8c0', 0.5, 1.0)
    lang('biome.pv:jardin_geant', 'Jardin des Géants', "Giants' Garden")
    wjson(f'{BP}/dimensions/geant.json', {'format_version': '1.26.50', 'minecraft:dimension': {
        'description': {'identifier': 'pv:geant'}, 'components': {
            'minecraft:dimension_height': {'min_y': -64, 'height_range': 384},
            'minecraft:default_biome': {'biome': 'pv:jardin_geant'},
            'minecraft:clouds': {'height': 250},
            'minecraft:generation': {'generator_type': 'void'}}}})
    for sb, (fr, col) in K.PRIMEVALE_BIOMES.items():
        fog(f'fog_{sb}', col, 0.25 if sb in ('marais', 'volcan') else 0.45, 0.95)
    # dimension (déclaration JSON ; le script la déclare aussi par sécurité)
    wjson(f'{BP}/dimensions/primevale.json', {'format_version': '1.26.50', 'minecraft:dimension': {
        'description': {'identifier': 'pv:primevale'}, 'components': {
            'minecraft:dimension_height': {'min_y': -64, 'height_range': 384},
            'minecraft:default_biome': {'biome': 'pv:primevale'},
            'minecraft:clouds': {'height': 190},
            'minecraft:generation': {'generator_type': 'void'}}}})


def fog(fid, color, start, end):
    wjson(f'{RP}/fogs/{fid}.json', {'format_version': '1.16.100', 'minecraft:fog_settings': {
        'description': {'identifier': f'pv:{fid}'}, 'distance': {
            'air': {'fog_start': start, 'fog_end': end, 'fog_color': color, 'render_distance_type': 'render'},
            'water': {'fog_start': 0.0, 'fog_end': 60.0, 'fog_color': '#2f6a7a', 'render_distance_type': 'fixed'}}}})


# ================================================================== emblème + manifestes
def emblem(size=128):
    """Emblème de Primévale : éclat d'ambre contenant une fougère, sur basalte."""
    from PIL import Image
    g = 32
    img = P.new(g, g)
    px = img.load()
    bas = [P.hexc('#1E2124'), P.hexc('#262a2e'), P.hexc('#2e3338')]
    r = P.rng('emb')
    for y in range(g):
        for x in range(g):
            px[x, y] = bas[(x // 4 + y // 4 + r.randrange(2)) % 3]
    amb = P.pal('ambre')
    cx = 16
    for y in range(4, 29):
        t = (y - 4) / 24
        half = int(11 * (1 - abs(t - 0.4) * 1.6)) if t < 0.4 else int(11 * (1 - (t - 0.4) / 0.6))
        half = max(0, half)
        for x in range(cx - half, cx + half + 1):
            c = amb[2] if x < cx else amb[1]
            if x == cx - half or x == cx + half or y == 4:
                c = amb[0]
            px[x, y] = c
    for y in range(7, 26):
        px[cx, y] = P.hexc('#3a2a12')
        if y % 2 == 0:
            for s in range(1, max(2, 5 - abs(y - 14) // 3)):
                px[cx - s, y - 1] = P.hexc('#4a5a22')
                px[cx + s, y - 1] = P.hexc('#5a6b2e')
    for (x, y) in [(11, 9), (12, 8), (10, 11)]:
        px[x, y] = amb[3]
    orv = P.pal('orvane')
    for (x, y) in [(5, 24), (6, 23), (6, 24), (26, 22), (25, 23), (26, 23)]:
        px[x, y] = orv[2]
    return img.resize((size, size), Image.NEAREST)


def studio_glyphs():
    """Logo du studio en glyphes de police (U+E100…) : seul moyen d'afficher une image dans un titre."""
    from PIL import Image
    src = os.path.join(ROOT, 'assets', 'studio')
    sheet = Image.new('RGBA', (2048, 2048), (0, 0, 0, 0))
    CELLS, CELL = 6, 128
    for row, name in enumerate(['super-essence-mot.png', 'super-essence-logo.png']):
        img = Image.open(os.path.join(src, name)).convert('RGBA')
        full = Image.open(os.path.join(src, 'super-essence-logo.png')).convert('RGBA')
        img = img.crop(full.getbbox())  # même cadrage pour le mot seul et le logo complet
        w = CELLS * CELL
        h = int(img.height * w / img.width)
        img = img.resize((w, h), Image.LANCZOS)
        for i in range(CELLS):
            cell = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
            cell.alpha_composite(img.crop((i * CELL, 0, (i + 1) * CELL, h)), (0, (CELL - h) // 2))
            # pixels presque invisibles aux bords : la largeur du glyphe reste fixe (pas de trou entre les morceaux)
            cell.putpixel((0, CELL // 2), (0, 0, 0, 1))
            cell.putpixel((CELL - 1, CELL // 2), (0, 0, 0, 1))
            sheet.alpha_composite(cell, (i * CELL, row * CELL))
    wpng(f'{RP}/font/glyph_E1.png', sheet)


def manifests():
    bp_uuid, rp_uuid = U('bp'), U('rp')
    wjson(f'{BP}/manifest.json', {
        'format_version': 2,
        'header': {'name': 'Primévale — Le Monde d\'avant (Comportement)', 'description': 'Super Essence Studio · minerais, armures, créatures, biomes et la dimension Primévale',
                   'uuid': bp_uuid, 'version': VERSION, 'min_engine_version': MIN_ENGINE},
        'modules': [{'type': 'data', 'uuid': U('bp-data'), 'version': VERSION},
                    {'type': 'script', 'language': 'javascript', 'uuid': U('bp-script'), 'version': VERSION, 'entry': 'scripts/main.js'}],
        'dependencies': [{'uuid': rp_uuid, 'version': VERSION},
                         {'module_name': '@minecraft/server', 'version': '2.8.0'},
                         {'module_name': '@minecraft/server-ui', 'version': '2.0.0'}],
        'metadata': {'authors': ['Super Essence Studio'], 'product_type': 'addon'}})
    wjson(f'{RP}/manifest.json', {
        'format_version': 2,
        'header': {'name': 'Primévale — Le Monde d\'avant (Ressources)', 'description': 'Super Essence Studio · textures, modèles et sons de Primévale',
                   'uuid': rp_uuid, 'version': VERSION, 'min_engine_version': MIN_ENGINE},
        'modules': [{'type': 'resources', 'uuid': U('rp-res'), 'version': VERSION}],
        'dependencies': [{'uuid': bp_uuid, 'version': VERSION}],
        'subpacks': [{'folder_name': f, 'name': n, 'memory_tier': 0} for f, n, _ in GLINTS],
        'metadata': {'authors': ['Super Essence Studio'], 'product_type': 'addon'}})
    icon = emblem(128)
    wpng(f'{BP}/pack_icon.png', icon)
    wpng(f'{RP}/pack_icon.png', icon)


GLINTS = [  # dossier, nom affiché, couleur (r, g, b)
    ('ambre', 'Reflet ambré (Primévale)', (255, 170, 60)),
    ('rouge', 'Reflet rouge', (255, 70, 60)),
    ('bleu', 'Reflet bleu', (70, 150, 255)),
    ('vert', 'Reflet vert', (80, 240, 110)),
    ('or', 'Reflet doré', (255, 225, 90)),
    ('blanc', 'Reflet blanc', (235, 235, 255)),
    ('violet', 'Reflet violet (classique)', (170, 90, 255)),
]


def glint_texture(color, seed):
    """Motif de reflet dessiné par nous : bandes diagonales douces et étincelles."""
    from PIL import Image
    import math
    S = 128
    img = Image.new('RGB', (S, S))
    px = img.load()
    r = P.rng(seed)
    sparks = [(r.randrange(S), r.randrange(S)) for _ in range(40)]
    for y in range(S):
        for x in range(S):
            t = (x + y) / S * math.pi * 2
            v = 0.35 + 0.3 * math.sin(t * 2) + 0.2 * math.sin(t * 5 + 1.3) + 0.15 * math.sin((x - y) / S * math.pi * 6)
            v = max(0.0, min(1.0, v))
            px[x, y] = tuple(int(c * v) for c in color)
    for (sx, sy) in sparks:
        for d in range(-2, 3):
            for (xx, yy) in ((sx + d, sy), (sx, sy + d)):
                px[xx % S, yy % S] = tuple(min(255, int(c * 1.0 + 60)) for c in color)
    return img


def build_glints():
    for folder, name, col in GLINTS:
        g = glint_texture(col, folder)
        wpng(f'{RP}/subpacks/{folder}/textures/misc/enchanted_item_glint.png', g)
        wpng(f'{RP}/subpacks/{folder}/textures/misc/enchanted_actor_glint.png', g)
        lang(f'pv.subpack.{folder}', name)


def build_sky():
    """Particules du ciel : étoiles filantes, météores (sans impact) et aurores boréales."""
    from PIL import Image
    import math
    # lueur ronde douce
    g = Image.new('RGBA', (32, 32))
    gp = g.load()
    for y in range(32):
        for x in range(32):
            d = math.hypot(x - 15.5, y - 15.5) / 15.5
            a = max(0.0, 1 - d) ** 2
            core = max(0.0, 1 - d * 3)
            gp[x, y] = (255, 255, 255, int(255 * min(1, a + core)))
    wpng(f'{RP}/textures/particle/pv_lueur.png', g)
    # voile d'aurore : bande verticale, brillante en bas, qui s'efface vers le haut
    au = Image.new('RGBA', (16, 64))
    ap = au.load()
    for y in range(64):
        for x in range(16):
            v = (1 - y / 63) ** 1.5 * (0.55 + 0.45 * math.sin(x / 15 * math.pi))
            v *= 0.85 + 0.15 * math.sin(y * 0.7 + x)
            ap[x, y] = (255, 255, 255, int(255 * max(0, min(1, v))))
    wpng(f'{RP}/textures/particle/pv_aurore.png', au)

    def particle(pid, tex, w, h, comps):
        wjson(f'{RP}/particles/{pid}.json', {'format_version': '1.10.0', 'particle_effect': {
            'description': {'identifier': f'pv:{pid}', 'basic_render_parameters': {'material': 'particles_add', 'texture': f'textures/particle/{tex}'}},
            'components': comps}})

    fade = '(1 - v.particle_age / v.particle_lifetime)'
    once = {'minecraft:emitter_rate_instant': {'num_particles': 1}, 'minecraft:emitter_lifetime_once': {'active_time': 0.05},
            'minecraft:emitter_shape_point': {}, 'minecraft:particle_initial_speed': 0, 'minecraft:particle_motion_dynamic': {}}
    # tête d'étoile filante : blanc bleuté
    particle('etoile', 'pv_lueur', 32, 32, {**once,
        'minecraft:particle_lifetime_expression': {'max_lifetime': 1.1},
        'minecraft:particle_appearance_billboard': {'size': [f'0.55 * {fade}', f'0.55 * {fade}'], 'facing_camera_mode': 'rotate_xyz',
                                                    'uv': {'texture_width': 32, 'texture_height': 32, 'uv': [0, 0], 'uv_size': [32, 32]}},
        'minecraft:particle_appearance_tinting': {'color': {'gradient': {'0.0': '#FFFFFFFF', '0.4': '#FFB8E6FF', '1.0': '#007FB8FF'},
                                                            'interpolant': 'v.particle_age / v.particle_lifetime'}}})
    # boule de feu de météore : blanc -> orange -> rouge
    particle('meteore', 'pv_lueur', 32, 32, {**once,
        'minecraft:particle_lifetime_expression': {'max_lifetime': 2.2},
        'minecraft:particle_appearance_billboard': {'size': [f'2.2 * {fade}', f'2.2 * {fade}'], 'facing_camera_mode': 'rotate_xyz',
                                                    'uv': {'texture_width': 32, 'texture_height': 32, 'uv': [0, 0], 'uv_size': [32, 32]}},
        'minecraft:particle_appearance_tinting': {'color': {'gradient': {'0.0': '#FFFFFFFF', '0.15': '#FFFFD27A', '0.5': '#FFFF7A2A', '1.0': '#00B8361A'},
                                                            'interpolant': 'v.particle_age / v.particle_lifetime'}}})
    # étincelles de météore
    particle('etincelle', 'pv_lueur', 32, 32, {
        'minecraft:emitter_rate_instant': {'num_particles': 4}, 'minecraft:emitter_lifetime_once': {'active_time': 0.05},
        'minecraft:emitter_shape_sphere': {'radius': 0.6, 'direction': 'outwards'},
        'minecraft:particle_initial_speed': 2.5, 'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -3, 0], 'linear_drag_coefficient': 1.5},
        'minecraft:particle_lifetime_expression': {'max_lifetime': 'math.random(0.6, 1.4)'},
        'minecraft:particle_appearance_billboard': {'size': [f'0.3 * {fade}', f'0.3 * {fade}'], 'facing_camera_mode': 'rotate_xyz',
                                                    'uv': {'texture_width': 32, 'texture_height': 32, 'uv': [0, 0], 'uv_size': [32, 32]}},
        'minecraft:particle_appearance_tinting': {'color': {'gradient': {'0.0': '#FFFFE6A0', '1.0': '#00FF5A1F'}, 'interpolant': 'v.particle_age / v.particle_lifetime'}}})
    # rideau d'aurore boréale : grands voiles verticaux vert -> cyan -> violet qui ondulent
    particle('aurore', 'pv_aurore', 16, 64, {
        'minecraft:emitter_rate_steady': {'spawn_rate': 1.2, 'max_particles': 12},
        'minecraft:emitter_lifetime_once': {'active_time': 7},
        'minecraft:emitter_shape_box': {'half_dimensions': [3, 1, 0.5], 'direction': [0, 0, 0]},
        'minecraft:particle_initial_speed': 0.3,
        'minecraft:particle_motion_dynamic': {'linear_acceleration': ['math.sin(v.particle_age * 40 + v.particle_random_2 * 360) * 0.3', 0, 0]},
        'minecraft:particle_lifetime_expression': {'max_lifetime': 'math.random(6, 9)'},
        'minecraft:particle_appearance_billboard': {'size': [3.5, 14], 'facing_camera_mode': 'lookat_y',
                                                    'uv': {'texture_width': 16, 'texture_height': 64, 'uv': [0, 0], 'uv_size': [16, 64]}},
        'minecraft:particle_appearance_tinting': {'color': [
            '0.15 + v.particle_random_1 * v.particle_random_1 * 0.65',
            '0.95 - v.particle_random_1 * 0.55',
            '0.45 + v.particle_random_1 * 0.55',
            '0.42 * math.sin(v.particle_age / v.particle_lifetime * 180)']}})


MUSIC = [  # fichier, titre, où
    ('ambre_crepuscule', 'Ambre au crépuscule', ('game', 'primevale')),
    ('fougeres_pluie', 'Fougères sous la pluie', ('game', 'primevale')),
    ('jardin_geants', 'Le Jardin des Géants', ('game', 'geant')),
    ('nuit_aurore', "Nuit d'aurore", ('game', 'primevale', 'geant')),
]


def build_music():
    src = os.path.join(ROOT, 'assets', 'music')
    if not os.path.isdir(src):
        print('(musiques absentes : lancer gen/music.py)')
        return
    os.makedirs(f'{RP}/sounds/music/pv', exist_ok=True)
    entry = lambda f, v=0.35: {'name': f'sounds/music/pv/{f}', 'stream': True, 'volume': v, 'load_on_low_memory': True, 'allow_concurrent_streaming': False}
    for f, *_ in MUSIC:
        shutil.copy(os.path.join(src, f + '.ogg'), f'{RP}/sounds/music/pv/{f}.ogg')
    vanilla = json.load(open(os.path.join(HERE, 'vanilla_music_game.json')))
    game = dict(vanilla)
    game['sounds'] = list(vanilla['sounds']) + [entry(f) for f, _, w in MUSIC if 'game' in w]
    defs = {'music.game': game}
    for where in ('primevale', 'geant'):
        defs[f'pv.music.{where}'] = {'category': 'music', 'sounds': [entry(f, 0.45) for f, _, w in MUSIC if where in w]}
    wjson(f'{RP}/sounds/sound_definitions.json', {'format_version': '1.20.20', 'sound_definitions': defs})
    md = json.load(open(os.path.join(HERE, 'vanilla_music_definitions.json')))
    md['pv_primevale'] = {'event_name': 'pv.music.primevale', 'min_delay': 20, 'max_delay': 80}
    md['pv_geant'] = {'event_name': 'pv.music.geant', 'min_delay': 20, 'max_delay': 80}
    wjson(f'{RP}/sounds/music_definitions.json', md)


def write_rp_indexes():
    wjson(f'{RP}/textures/terrain_texture.json', {'resource_pack_name': 'primevale', 'texture_name': 'atlas.terrain',
                                                  'padding': 8, 'num_mip_levels': 4, 'texture_data': TERRAIN})
    wjson(f'{RP}/textures/item_texture.json', {'resource_pack_name': 'primevale', 'texture_name': 'atlas.items', 'texture_data': ITEMTEX})
    wjson(f'{RP}/textures/flipbook_textures.json', FLIPBOOK)
    BLOCK_SOUNDS['format_version'] = [1, 1, 0]
    wjson(f'{RP}/blocks.json', BLOCK_SOUNDS)
    # langues
    lang('pack.name', 'Primévale', 'Primevale')
    lang('pack.description', "Le Monde d'avant", 'The World Before')
    for d in (BP, RP):
        os.makedirs(f'{d}/texts', exist_ok=True)
        for code, L in (('fr_FR', LANG_FR), ('en_US', LANG_EN)):
            with open(f'{d}/texts/{code}.lang', 'w', encoding='utf-8') as f:
                for k, v in L.items():
                    f.write(f'{k}={v}\n')
        wjson(f'{d}/texts/languages.json', ['fr_FR', 'en_US'])


def compile_scripts():
    src = os.path.join(ROOT, 'scripts')
    nb = len(os.listdir(f'{BP}/blocks')); ni = len(os.listdir(f'{BP}/items')); ne = len(os.listdir(f'{BP}/entities'))
    with open(os.path.join(src, 'src', 'version.ts'), 'w') as f:
        f.write('// Généré par gen/build.py\nexport const VERSION = "%s";\nexport const NB_BLOCS = %d;\nexport const NB_OBJETS = %d;\nexport const NB_ENTITES = %d;\n'
                % ('.'.join(map(str, VERSION)), nb, ni, ne))
    # table de cuisson de l'add-on pour les fours à plusieurs cases
    cuisson = {}
    for fn in sorted(os.listdir(f'{BP}/recipes')):
        r = json.load(open(f'{BP}/recipes/{fn}')).get('minecraft:recipe_furnace')
        if r and 'furnace' in r['tags']:
            cuisson[r['input']] = r['output']
    with open(os.path.join(src, 'src', 'cuisson.ts'), 'w') as f:
        f.write('// Généré par gen/build.py : recettes de four de l\'add-on\nexport const CUISSON_PV: Record<string, string> = %s;\n'
                % json.dumps(cuisson, ensure_ascii=False, indent=1))
        rep = {}
        for mat, craft, *_ in K.TOOL_SETS:
            for t in ('epee', 'pioche', 'hache', 'pelle', 'houe'):
                rep[f'pv:{t}_{mat}'] = craft
        for aid, _, _, _, craft, *_ in K.ARMORS:
            for pid, *_r in K.PIECES:
                rep[f'pv:{pid}_{aid}'] = craft
        for mat, _fr, _en, _pal, craft, *_ in K.HAMMERS:
            if craft:
                rep[f'pv:marteau_{mat}'] = craft
        rep['pv:marteau_netherite'] = 'minecraft:netherite_ingot'
        broy = {ident(oid): ident(drop) for oid, fr, en, mat, base, drop, dim in K.ORES}
        f.write('// minerais de l\'add-on : ce que donne le broyeur\nexport const BROYAGE_PV: Record<string, string> = %s;\n'
                % json.dumps(broy, ensure_ascii=False, indent=1))
        rep = {k: (v if v.startswith('#') else ident(v)) for k, v in rep.items()}
        f.write('// matériau qui répare chaque outil / armure de l\'add-on\nexport const REPARATION_PV: Record<string, string> = %s;\n'
                % json.dumps(rep, ensure_ascii=False, indent=1))
    tsc =os.path.join(src, 'node_modules', '.bin', 'tsc')
    if not os.path.exists(tsc):
        subprocess.check_call(['npm', 'install', '--silent'], cwd=src)
    subprocess.check_call([tsc, '-p', src])
    shutil.copytree(os.path.join(src, 'dist'), f'{BP}/scripts', dirs_exist_ok=True)


def package():
    os.makedirs(DIST, exist_ok=True)
    target = os.path.join(DIST, 'Primevale.mcaddon')
    with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as z:
        for d in (BP, RP):
            for root, _, files in os.walk(d):
                for fn in files:
                    full = os.path.join(root, fn)
                    z.write(full, os.path.relpath(full, OUT))
    return target


def main():
    if os.path.exists(OUT):
        shutil.rmtree(OUT)
    build_blocks()
    block_geometries()
    build_items()
    build_entities()
    build_recipes()
    build_structures()
    build_sky_islands()
    build_nether_and_amber()
    build_world()
    build_glints()
    build_sky()
    build_music()
    manifests()
    studio_glyphs()
    write_rp_indexes()
    if '--no-script' not in sys.argv:
        compile_scripts()
    t = package()
    print('OK ->', t, os.path.getsize(t) // 1024, 'Ko')


if __name__ == '__main__':
    main()
