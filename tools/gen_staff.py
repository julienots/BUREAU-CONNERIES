#!/usr/bin/env python3
"""Generates data/staff.json: the south-wing staff (Compta, Commercial, Informatique) that
Data appends to the coworkers of characters.json. Deterministic (fixed seed)."""
import json, random, pathlib

DATA = pathlib.Path(__file__).resolve().parent.parent / "data"
d = json.loads((DATA / "characters.json").read_text(encoding="utf-8"))
taken = {c["name"] for c in d["coworkers"]}
rng = random.Random(4242)

FEMALE = ["Brigitte", "Odile", "Josiane", "Sandrine", "Karine", "Valérie", "Nathalie", "Mireille", "Agathe", "Léa",
          "Manon", "Yasmine", "Fatou", "Claire", "Margaux", "Solène", "Jacqueline", "Rose", "Emma", "Zoé", "Colette", "Aurélie"]
MALE = ["Patrick", "Thierry", "Didier", "Jean-Claude", "Pascal", "Lionel", "Rachid", "Mehdi", "Yann", "Théo",
        "Lucas", "Hugo", "Gilbert", "Roger", "Fabrice", "Mamadou", "Romain", "Benoît", "Serge", "Éric", "Alain", "Kader"]
LAST = ["Martin", "Bernard", "Petit", "Durand", "Leroy", "Moreau", "Simon", "Laurent", "Lefebvre", "Michel",
        "Garcia", "David", "Bertrand", "Roux", "Vincent", "Fournier", "Morel", "Girard", "André", "Mercier",
        "Blanc", "Guérin", "Boyer", "Garnier", "Chevalier", "François", "Legrand", "Gauthier", "Perrin", "Robin",
        "Clément", "Morin", "Nicolas", "Henry", "Roussel", "Mathieu", "Gautier", "Masson", "Marchand", "Duval"]
SKIN = ["#f2cfb0", "#e8b996", "#d9a37e", "#c68e63", "#a8714a", "#8a5a3b", "#6b4429", "#f5d6c0"]
HAIR_C = ["#2a1c12", "#3b2a1e", "#5a4632", "#8a6a45", "#c9a26a", "#e0c48a", "#9a9a9a", "#d8d8d8", "#a0412a", "#1a1a1a"]
SHIRT = ["#e8e2d4", "#c9d8e8", "#f2c7c7", "#cfe8cf", "#ffffff", "#e8d48a", "#9ab8d8", "#d89a6a", "#b8a0d0", "#7fbfb0",
         "#f0a060", "#6a8fc0", "#e07070", "#88a060"]
PANTS = ["#2b2f3a", "#4b4136", "#3a3a3a", "#2a3a5a", "#5a5040", "#1e1e24", "#6a5a48"]
TIE = ["", "", "", "#7a4b2a", "#2a4a7a", "#8a1e2a", "#2a6a3a", "#c0a020"]
VOICE_F = ["lucie", "sophie", "nadia", "chloe"]
VOICE_M = ["marcel", "gerard", "kevin", "bernard"]
DEPTS = [("compta", ["serious", "snitch", "loyal", "observer", "coward"]),
         ("commercial", ["opportunist", "gossip", "naive", "grudge", "lazy"]),
         ("informatique", ["lazy", "observer", "intern", "naive", "serious"])]

def pick(pool):
    rng.shuffle(pool)
    for n in pool:
        if n not in taken:
            taken.add(n)
            return n
    raise SystemExit("no names left")

out = []
f_left, m_left = len(FEMALE), len(MALE)
desk = 24
for di, (dept, arch) in enumerate(DEPTS):
    for k in range(16):
        if (k + di) % 6 == 5:          # a few empty desks (sick leave, open positions)
            desk += 1
            continue
        fem = rng.random() < 0.5 if f_left and m_left else bool(f_left)
        first = pick(FEMALE if fem else MALE)
        if fem: f_left -= 1
        else: m_left -= 1
        last = rng.choice(LAST)
        hair = rng.choice(["bun", "long", "ponytail", "curly", "short"] if fem else ["short", "messy", "slick", "bald", "curly", "short"])
        look = {"skin": rng.choice(SKIN), "hair": hair, "hair_color": rng.choice(HAIR_C),
                "shirt": rng.choice(SHIRT), "pants": rng.choice(PANTS),
                "tie": "" if fem else rng.choice(TIE), "glasses": rng.random() < 0.35,
                "beard": "" if fem else rng.choice(["", "", "", "beard", "mustache"]),
                "build": round(rng.uniform(0.85, 1.3), 2), "height": round(rng.uniform(0.92, 1.07), 2),
                "skirt": fem and rng.random() < 0.4}
        if dept == "commercial" and not fem and rng.random() < 0.5:
            look["jacket"] = True
        cid = "x_" + "".join(ch for ch in first.lower().replace("é", "e").replace("è", "e").replace("ë", "e").replace("ï", "i") if ch.isalnum())
        out.append({"id": cid, "name": first, "full_name": f"{first} {last}", "archetype": rng.choice(arch),
                    "voice": rng.choice(VOICE_F if fem else VOICE_M), "pitch": round(rng.uniform(0.88, 1.12), 2),
                    "desk": desk, "dept": dept, "look": look})
        desk += 1
lines = ",\n".join("  " + json.dumps(c, ensure_ascii=False) for c in out)
(DATA / "staff.json").write_text('{\n "staff": [\n' + lines + "\n ]\n}\n", encoding="utf-8")
print(len(out), "staff; desks 24 ..", desk - 1)
