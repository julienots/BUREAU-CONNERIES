"""Contrôles automatiques de l'add-on généré (sans lancer Minecraft).

- tous les JSON se lisent
- composants minecraft:* connus (liste tirée des schémas officiels Mojang bedrock-samples 1.26.60)
- textures, géométries, animations, structures et objets référencés existent
- chaque bloc/objet/créature a un nom traduit (fr_FR et en_US)
- chaque composant personnalisé pv:* est enregistré par le script
"""
import glob, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BP = f'{ROOT}/build/Primevale_BP'; RP = f'{ROOT}/build/Primevale_RP'
KNOWN = set(json.load(open(f'{ROOT}/gen/known_components.json')))
errors, warns = [], []

def load(p):
    try:
        return json.load(open(p, encoding='utf-8'))
    except Exception as e:
        errors.append(f'JSON illisible {p}: {e}'); return None

alljson = {p: load(p) for p in glob.glob(f'{BP}/**/*.json', recursive=True) + glob.glob(f'{RP}/**/*.json', recursive=True)}
terrain = alljson[f'{RP}/textures/terrain_texture.json']['texture_data']
itemtex = alljson[f'{RP}/textures/item_texture.json']['texture_data']
for k, v in list(terrain.items()) + list(itemtex.items()):
    if not os.path.exists(f"{RP}/{v['textures']}.png"):
        errors.append(f'texture manquante {k}')

blocks, items, entities = set(), set(), set()
for p in glob.glob(f'{BP}/blocks/*.json'): blocks.add(alljson[p]['minecraft:block']['description']['identifier'])
for p in glob.glob(f'{BP}/items/*.json'): items.add(alljson[p]['minecraft:item']['description']['identifier'])
for p in glob.glob(f'{BP}/entities/*.json'): entities.add(alljson[p]['minecraft:entity']['description']['identifier'])
defined = blocks | items

script = ''.join(open(p).read() for p in glob.glob(f'{ROOT}/scripts/src/*.ts'))
registered = set(re.findall(r'registerCustomComponent\("([a-z:_]+)"', script))

def check_components(comps, where):
    for k, v in comps.items():
        if k.startswith('minecraft:') and k not in KNOWN:
            errors.append(f'{where}: composant inconnu {k}')
        if k.startswith('pv:') and k not in registered:
            errors.append(f'{where}: composant personnalisé non enregistré {k}')

geos = set()
for p in glob.glob(f'{RP}/models/**/*.json', recursive=True):
    for g in alljson[p]['minecraft:geometry']: geos.add(g['description']['identifier'])
anims = set()
for p in glob.glob(f'{RP}/animations/*.json'): anims |= set(alljson[p]['animations'])
for p in glob.glob(f'{RP}/animation_controllers/*.json'): anims |= set(alljson[p]['animation_controllers'])

lang = {}
for code in ('fr_FR', 'en_US'):
    lang[code] = dict(l.rstrip('\n').split('=', 1) for l in open(f'{RP}/texts/{code}.lang', encoding='utf-8') if '=' in l)

for p in glob.glob(f'{BP}/blocks/*.json'):
    b = alljson[p]['minecraft:block']; bid = b['description']['identifier']
    check_components(b['components'], bid)
    for k in b['components']:
        if k.startswith('tag:'): errors.append(f'{bid}: ancienne écriture d\'étiquette {k} (utiliser minecraft:tags)')
    for tg in b['components'].get('minecraft:tags', []):
        if ':' not in tg: errors.append(f'{bid}: étiquette sans espace de noms {tg}')
    for perm in b.get('permutations', []): check_components(perm['components'], bid + ' (perm)')
    mi = b['components'].get('minecraft:material_instances', {})
    for perm in b.get('permutations', []): mi = {**mi, **perm['components'].get('minecraft:material_instances', {})}
    for f, m in mi.items():
        if m['texture'] not in terrain: errors.append(f'{bid}: texture {m["texture"]} absente de terrain_texture')
    g = b['components'].get('minecraft:geometry')
    gid = g if isinstance(g, str) else (g or {}).get('identifier')
    if gid and not gid.startswith('minecraft:') and gid not in geos: errors.append(f'{bid}: géométrie {gid} absente')
    lt = b['components'].get('minecraft:loot')
    if lt and not os.path.exists(f'{BP}/{lt}'): errors.append(f'{bid}: loot {lt} absent')
    for code in lang:
        if f'tile.{bid}.name' not in lang[code]: errors.append(f'{bid}: nom manquant ({code})')

for p in glob.glob(f'{BP}/items/*.json'):
    it = alljson[p]['minecraft:item']; iid = it['description']['identifier']
    check_components(it['components'], iid)
    if it['components']['minecraft:icon'] not in itemtex: errors.append(f'{iid}: icône absente')
    for code in lang:
        if f'item.{iid}.name' not in lang[code]: errors.append(f'{iid}: nom manquant ({code})')
    for r in it['components'].get('minecraft:repairable', {}).get('repair_items', []):
        for x in r['items']:
            if x.startswith('pv:') and x not in defined: errors.append(f'{iid}: réparation avec {x} inconnu')

for p in glob.glob(f'{BP}/entities/*.json'):
    e = alljson[p]['minecraft:entity']; eid = e['description']['identifier']
    check_components(e['components'], eid)
    for g, c in e.get('component_groups', {}).items(): check_components(c, f'{eid}/{g}')
    groups = set(e.get('component_groups', {}))
    for ev, body in e['events'].items():
        for grp in re.findall(r'"(pv:[a-z_]+)"', json.dumps(body)):
            if grp not in groups and not grp.startswith('pv:' + eid.split(':')[1]): errors.append(f'{eid}: événement {ev} -> groupe {grp} inconnu')
    lt = e['components'].get('minecraft:loot', {}).get('table')
    for pool in (alljson[f'{BP}/{lt}']['pools'] if lt else []):
        for en in pool['entries']:
            if en['name'].startswith('pv:') and en['name'] not in defined: errors.append(f'{eid}: butin {en["name"]} inconnu')
    for it in sum([c.get('minecraft:breedable', {}).get('breed_items', []) + c.get('minecraft:tameable', {}).get('tame_items', [])
                   for c in [e['components']] + list(e.get('component_groups', {}).values())], []):
        if it.startswith('pv:') and it not in defined: errors.append(f'{eid}: objet {it} inconnu')
    ce = alljson.get(f'{RP}/entity/{eid.split(":")[1]}.entity.json')
    if not ce: errors.append(f'{eid}: entité client absente'); continue
    d = ce['minecraft:client_entity']['description']
    if d['geometry']['default'] not in geos: errors.append(f'{eid}: géométrie absente')
    for a in d['animations'].values():
        if a not in anims: errors.append(f'{eid}: animation {a} absente')
    if not os.path.exists(f"{RP}/{d['textures']['default']}.png"): errors.append(f'{eid}: texture absente')
    for code in lang:
        if f'entity.{eid}.name' not in lang[code]: errors.append(f'{eid}: nom manquant ({code})')

for p in glob.glob(f'{BP}/feature_rules/*.json'):
    rid = alljson[p]['minecraft:feature_rules']['description']['identifier']
    if rid.split(':')[1] != os.path.basename(p)[:-5]: errors.append(f'règle {os.path.basename(p)} : identifiant {rid} différent du nom de fichier')
for p in glob.glob(f'{BP}/blocks/*.json'):
    if 'minecraft:geometry' not in alljson[p]['minecraft:block']['components']: errors.append(f'{os.path.basename(p)} : forme (minecraft:geometry) manquante')
for p in glob.glob(f'{BP}/biomes/*.json'):
    c = alljson[p]['minecraft:biome']['components']
    if 'minecraft:replace_biomes' in c and 'minecraft:multinoise_generation_rules' in c: errors.append(f'{os.path.basename(p)} : multinoise interdit sur un biome personnalisé')
for p in glob.glob(f'{BP}/recipes/*.json'):
    s = json.dumps(alljson[p])
    for x in set(re.findall(r'"(pv:[a-z_]+)"', s)):
        rid = alljson[p][next(k for k in alljson[p] if k.startswith('minecraft:'))]['description']['identifier']
        if x != rid and x not in defined: errors.append(f'recette {os.path.basename(p)}: {x} inconnu')
for p in glob.glob(f'{BP}/loot_tables/**/*.json', recursive=True):
    for x in set(re.findall(r'"name": "(pv:[a-z_]+)"', json.dumps(alljson[p]))):
        if x not in defined: errors.append(f'butin {p}: {x} inconnu')
for p in glob.glob(f'{BP}/features/*.json'):
    d = alljson[p]; s = json.dumps(d)
    for x in set(re.findall(r'"(pv:[a-z_0-9]+)"', s)):
        if 'minecraft:structure_template_feature' in d and x == d['minecraft:structure_template_feature']['structure_name']:
            if not os.path.exists(f"{BP}/structures/pv/{x.split(':')[1]}.mcstructure"): errors.append(f'{p}: structure {x} absente')
        elif x not in defined and not x.startswith('pv:ore_') and not os.path.exists(f"{BP}/features/{x.split(':')[1]}.json"):
            errors.append(f'feature {os.path.basename(p)}: {x} inconnu')
for x in set(re.findall(r'"(pv:(?:arbre|pin|autel|nid|squelette|cone)[a-z_0-9]*[a-z0-9])"', script)):
    if x in defined: continue
    if not os.path.exists(f"{BP}/structures/pv/{x.split(':')[1]}.mcstructure"): errors.append(f'script : structure {x} absente')
for x in set(re.findall(r'"(pv:[a-z_]+)"', script)):
    pass
# identifiants utilisés par le script
for x in set(re.findall(r'"(pv:[a-z_]+)"', script)):
    if x.startswith(('pv:fog', 'pv:codex')) or x in registered or x in defined or x in entities: continue
    if os.path.exists(f"{BP}/structures/pv/{x.split(':')[1]}.mcstructure") or x.endswith('_'): continue
    if x in ('pv:genere', 'pv:niveau', 'pv:liquide', 'pv:axe', 'pv:retour', 'pv:portails', 'pv:vu', 'pv:intro', 'pv:dresse', 'pv:eclosion', 'pv:primevale'): continue
    warns.append(f'script : identifiant {x} non défini')
for sp in re.findall(r'"(pv:oeuf_[a-z_]+)"', script):
    if sp not in items: errors.append(f'script : œuf {sp} inconnu')

SND = set(json.load(open(f'{ROOT}/gen/vanilla_sounds.json')))
snd = json.load(open(f'{RP}/sounds.json'))['entity_sounds']['entities']
for eid, d in snd.items():
    if eid not in entities: errors.append(f'son pour créature inconnue {eid}')
    for ev, name in d['events'].items():
        if name not in SND: errors.append(f'{eid}: son {name} inexistant dans Minecraft')
for e in entities:
    if 'sac' not in e and 'reserve' not in e and e not in snd: warns.append(f'{e}: aucun son')
sd = alljson.get(f'{RP}/sounds/sound_definitions.json')
if sd:
    for ev, d in sd['sound_definitions'].items():
        for snd in d['sounds']:
            n = snd['name'] if isinstance(snd, dict) else snd
            if n.startswith('sounds/music/pv/') and not os.path.exists(f'{RP}/{n}.ogg'): errors.append(f'musique absente {n}')
    md = alljson[f'{RP}/sounds/music_definitions.json']
    for b in glob.glob(f'{RP}/biomes/*.json'):
        m = alljson[b]['minecraft:client_biome']['components'].get('minecraft:biome_music')
        if m and m['music_definition'] not in md: errors.append(f'{b}: musique {m["music_definition"]} non déclarée')
        if m and md[m['music_definition']]['event_name'] not in sd['sound_definitions']: errors.append(f'{b}: événement musical manquant')
print(f'{len(blocks)} blocs, {len(items)} objets, {len(entities)} créatures, {len(glob.glob(BP + "/recipes/*.json"))} recettes, '
      f'{len(glob.glob(BP + "/biomes/*.json"))} biomes, {len(glob.glob(BP + "/structures/pv/*"))} structures')
for w in warns: print('  avert.', w)
for e in errors: print('  ERREUR', e)
print('OK' if not errors else f'{len(errors)} erreur(s)')
sys.exit(1 if errors else 0)
