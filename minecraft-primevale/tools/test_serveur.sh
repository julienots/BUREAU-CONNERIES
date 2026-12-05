#!/usr/bin/env bash
# Test de chargement réel avec le serveur Bedrock officiel (Bedrock Dedicated Server pour Linux).
# Usage : tools/test_serveur.sh /chemin/vers/bedrock-server   (dossier décompressé depuis minecraft.net)
# Le serveur n'est pas fourni ici : télécharge-le sur https://www.minecraft.net/download/server/bedrock
set -euo pipefail
SRV="$1"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
python3 "$ROOT/gen/build.py"
rm -rf "$SRV/behavior_packs/Primevale_BP" "$SRV/resource_packs/Primevale_RP" "$SRV/worlds/test/db"
cp -r "$ROOT/build/Primevale_BP" "$SRV/behavior_packs/"
cp -r "$ROOT/build/Primevale_RP" "$SRV/resource_packs/"
mkdir -p "$SRV/worlds/test"
python3 - "$SRV" <<'PY'
import json, re, sys
srv = sys.argv[1]
p = f'{srv}/server.properties'; s = open(p).read()
for k, v in [('content-log-file-enabled', 'true'), ('content-log-console-output-enabled', 'true'), ('level-name', 'test'),
             ('online-mode', 'false'), ('allow-list', 'false')]:
    s = re.sub(rf'^{k}=.*$', f'{k}={v}', s, flags=re.M) if re.search(rf'^{k}=', s, re.M) else s + f'\n{k}={v}\n'
open(p, 'w').write(s)
for kind, folder in (('behavior', 'Primevale_BP'), ('resource', 'Primevale_RP')):
    h = json.load(open(f'{srv}/{kind}_packs/{folder}/manifest.json'))['header']
    json.dump([{'pack_id': h['uuid'], 'version': h['version']}], open(f'{srv}/worlds/test/world_{kind}_packs.json', 'w'))
PY
cd "$SRV"
( sleep 30; echo "tickingarea add 0 0 0 31 0 31 test"; sleep 6
  for c in "setblock 0 120 0 pv:pierre_echo" "setblock 1 120 0 pv:cuve" "setblock 2 120 0 pv:autel_arcanes" \
           "summon pv:gorvath 6 122 4" "summon pv:porte_ages 10 121 4" "setblock 3 120 0 pv:lanterne_graisse" \
           "setblock 14 119 4 stone" "summon pv:four_4 14 120 4" \
           "replaceitem entity @e[type=pv:four_4] slot.inventory 0 raw_iron 3" "replaceitem entity @e[type=pv:four_4] slot.inventory 1 sand 3" \
           "replaceitem entity @e[type=pv:four_4] slot.inventory 2 beef 3" "replaceitem entity @e[type=pv:four_4] slot.inventory 3 pv:viande_crue 3" \
           "replaceitem entity @e[type=pv:four_4] slot.inventory 4 pv:briquette 1" \
           "fill 0 119 10 30 119 20 stone" "fill 0 120 10 30 121 20 air" \
           "setblock 0 120 10 pv:broyeur" "setblock 1 120 10 pv:etabli_reparation" "setblock 2 120 10 pv:ascenseur" "setblock 3 120 10 pv:puits" \
           "setblock 4 120 10 pv:poubelle" "setblock 5 120 10 pv:marmite" "setblock 6 120 10 pv:trampoline" "setblock 7 120 10 pv:pave_route" \
           "fill 22 120 12 26 120 16 farmland" "fill 22 121 12 26 121 16 wheat" "setblock 24 121 14 pv:arroseur"; do echo "$c"; sleep 1; done
  sleep 10
  for k in "5 iron_ingot" "6 glass" "7 cooked_beef" "8 pv:viande_cuite"; do set -- $k
    echo "execute if entity @e[type=pv:four_4,hasitem={item=$2,location=slot.inventory,slot=$1}]"; sleep 1; done
  sleep 15
  for x in 22 23 24 25 26; do for z in 12 14 16; do echo "execute unless block $x 121 $z wheat [\"growth\"=0]"; sleep 0.2; done; done
  sleep 3; echo stop ) | LD_LIBRARY_PATH=. timeout 150 ./bedrock_server > test.log 2>&1 || true
grep -E "Primévale|ERROR|Block placed|summoned|Test passed|Test failed|No targets|Replaced|POUSSE" test.log | sed 's/^\[[^]]*\] *//'
if grep -q "ERROR\] \[" test.log; then echo "=> ÉCHEC : erreurs de contenu ci-dessus"; exit 1; fi
echo "=> OK : aucune erreur de contenu"
