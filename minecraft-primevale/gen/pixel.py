"""Pixel art procédural 16x16 (blocs, objets) et outils de dessin pour Primévale."""
import random
from PIL import Image


def hexc(h, a=255):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def mix(c1, c2, t):
    return tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(4))


def shade(c, f):
    return (max(0, min(255, int(c[0] * f))), max(0, min(255, int(c[1] * f))),
            max(0, min(255, int(c[2] * f))), c[3])


def rng(name):
    return random.Random(hash_str(name))


def hash_str(s):
    h = 2166136261
    for ch in s:
        h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return h


# Palettes de matériaux : sombre, moyen, clair, reflet
MAT = {
    'sanguinite': ['#4a1410', '#8f2e22', '#c84a36', '#f29a7a'],
    'orvane':     ['#0d4640', '#1f8a7f', '#2fb5a3', '#a6f5e8'],
    'astrite':    ['#5e4e18', '#b8952e', '#f2dc6a', '#fffbe0'],
    'brasite':    ['#55190a', '#b0421a', '#e8742a', '#ffc36b'],
    'cendrium':   ['#1b262d', '#3f5866', '#6f97a8', '#c7e6f0'],
    'ambre':      ['#62340a', '#c46d12', '#f2a33a', '#ffe2a0'],
    'ossidrite':  ['#35312b', '#756d60', '#b3a891', '#ede3cf'],
    'ecailles':   ['#25331a', '#4f6b2e', '#6e9b3f', '#b4d67a'],
    'fourrure':   ['#54453a', '#8f7a62', '#c4ad8a', '#efe2c8'],
    'gorvath':    ['#1a1110', '#4a1c12', '#b8361a', '#ff7a2a'],
    'os':         ['#6e6656', '#a89f8a', '#d9d0bb', '#f5efe0'],
    'bois':       ['#3b2612', '#5e3d1c', '#7f5630', '#a37444'],
    'fer':        ['#3c3c3c', '#7a7a7a', '#bdbdbd', '#ffffff'],
    'pierre':     ['#3e3e40', '#5f6064', '#7d7e82', '#9a9ba0'],
    'cuir':       ['#3d2414', '#6b3f22', '#93603a', '#b8845a'],
    'viande':     ['#5a1414', '#a8322e', '#d65a4c', '#f2a08c'],
    'cuit':       ['#3a200e', '#7a4420', '#a86a36', '#d49a5e'],
    'seve':       ['#6b3a08', '#d97c12', '#f5b041', '#ffe6a8'],
    'goudron':    ['#050505', '#141414', '#262626', '#4a4a52'],
    'eau':        ['#1d3f8a', '#2f62c4', '#4a86e8', '#9cc2ff'],
    'givre':      ['#3a5a7a', '#7aa6cc', '#b8dcf2', '#f2fbff'],
    'plume':      ['#3a2a22', '#6b4a3a', '#a8826a', '#e0c8b0'],
    'celeste':    ['#1e4a8a', '#3f86d8', '#8ec8ff', '#f2fbff'],
    'braise':     ['#6b1a08', '#d9481a', '#ff8a2a', '#fff0a0'],
    'neantite':   ['#1a1030', '#3a2a6a', '#7a5ac8', '#d8c8ff'],
    'eclipsium':  ['#120a10', '#4a0f24', '#b8203f', '#ffd27a'],
    'or':         ['#7a5a0a', '#d9a41e', '#f8d64a', '#fffac0'],
    'diamant':    ['#1a6b6b', '#3fc8c0', '#8ef2ea', '#e8fffc'],
    'netherite':  ['#1a1618', '#3a3436', '#5a5254', '#8a7e80'],
}


def pal(name):
    return [hexc(c) for c in MAT[name]]


def new(w=16, h=16):
    return Image.new('RGBA', (w, h), (0, 0, 0, 0))


# ----------------------------------------------------------------- surfaces
def noise_fill(img, colors, seed, weights=None, box=None):
    r = rng(seed)
    x0, y0, x1, y1 = box or (0, 0, img.width, img.height)
    px = img.load()
    for y in range(y0, y1):
        for x in range(x0, x1):
            px[x, y] = r.choices(colors, weights=weights)[0]
    return img


def stone(seed, base='pierre'):
    p = pal(base)
    img = noise_fill(new(), [p[1], p[2], p[1], p[0], p[3]], seed, [5, 5, 3, 1, 1])
    # quelques fissures
    r = rng(seed + 'f')
    px = img.load()
    for _ in range(3):
        x, y = r.randrange(16), r.randrange(16)
        for _ in range(r.randrange(2, 5)):
            px[x % 16, y % 16] = p[0]
            x += r.choice([-1, 0, 1]); y += 1
    return img


BASES = {
    'stone': lambda s: stone(s, 'pierre'),
    'deepslate': lambda s: deepslate(s),
    'netherrack': lambda s: netherrack(s),
    'roche': lambda s: stone(s, 'roche_p'),
}


def deepslate(seed):
    p = [hexc('#2a2a2e'), hexc('#3d3d42'), hexc('#4d4d53'), hexc('#5e5e66')]
    img = new()
    px = img.load()
    r = rng(seed)
    for y in range(16):
        row = r.choice([1, 2, 1, 0])
        for x in range(16):
            px[x, y] = p[max(0, min(3, row + r.choice([0, 0, 1, -1])))]
    return img


def endstone(seed):
    p = [hexc('#c8c48a'), hexc('#dcd8a0'), hexc('#e8e4b0'), hexc('#b0ac78')]
    return noise_fill(new(), p, seed, [3, 5, 3, 2])


def netherrack(seed):
    p = [hexc('#4a1414'), hexc('#6b1f1f'), hexc('#8a2e2a'), hexc('#a8443a')]
    return noise_fill(new(), p, seed, [2, 5, 4, 1])


MAT['roche_p'] = ['#4a3a2e', '#6b5644', '#85705a', '#a08a70']


def ore(base_img, mat, seed, clusters=5, size=3):
    img = base_img.copy()
    px = img.load()
    p = pal(mat)
    r = rng(seed)
    for _ in range(clusters):
        cx, cy = r.randrange(1, 15), r.randrange(1, 15)
        pts = [(cx, cy)]
        for _ in range(size):
            x, y = pts[-1]
            pts.append((max(0, min(15, x + r.choice([-1, 0, 1]))), max(0, min(15, y + r.choice([-1, 0, 1])))))
        for i, (x, y) in enumerate(pts):
            px[x, y] = p[2] if i % 2 == 0 else p[1]
        x, y = pts[0]
        px[x, y] = p[3]
        if y + 1 < 16:
            px[x, min(15, y + 1)] = p[0]
    return img


def storage_block(mat, seed, kind='metal'):
    p = pal(mat)
    img = new()
    px = img.load()
    r = rng(seed)
    for y in range(16):
        for x in range(16):
            c = p[2] if kind == 'gem' else p[1]
            if r.random() < 0.18:
                c = p[1] if kind == 'gem' else p[2]
            px[x, y] = c
    for i in range(16):
        px[i, 0] = p[3]; px[0, i] = p[3]
        px[i, 15] = p[0]; px[15, i] = p[0]
    for i in range(1, 15):
        px[i, 1] = p[2]; px[1, i] = p[2]
        px[i, 14] = p[1]; px[14, i] = p[1]
    if kind == 'gem':
        for d in range(4, 12):
            px[d, d] = p[3]
            px[15 - d, d] = p[1]
    else:
        for x in range(3, 13):
            px[x, 7] = p[0]; px[x, 8] = p[3]
    return img


def bevel(img, light, dark):
    px = img.load()
    for i in range(16):
        px[i, 0] = light; px[0, i] = light
        px[i, 15] = dark; px[15, i] = dark
    return img


def bricks(mat, seed, accent=None):
    p = pal(mat)
    img = noise_fill(new(), [p[1], p[2], p[1]], seed, [4, 3, 2])
    px = img.load()
    for y in (0, 4, 8, 12):
        for x in range(16):
            px[x, y] = p[0]
    for row, y0 in enumerate((0, 4, 8, 12)):
        off = 0 if row % 2 == 0 else 4
        for y in range(y0, y0 + 4):
            px[(off) % 16, y] = p[0]
            px[(off + 8) % 16, y] = p[0]
    if accent:
        a = pal(accent)
        r = rng(seed + 'a')
        for _ in range(6):
            x, y = r.randrange(16), r.randrange(16)
            if px[x, y] != p[0]:
                px[x, y] = a[2]
        px[7, 6] = a[3]; px[8, 6] = a[2]; px[7, 10] = a[2]; px[12, 2] = a[3]
    return img


def liquid(mat, seed, frames=1):
    p = pal(mat)
    img = new(16, 16 * frames)
    px = img.load()
    for f in range(frames):
        r = rng(seed + str(f))
        for y in range(16):
            for x in range(16):
                v = (x + y + f * 2) % 8
                c = p[1] if v < 4 else p[2]
                if r.random() < 0.08:
                    c = p[3]
                if r.random() < 0.1:
                    c = p[0]
                px[x, f * 16 + y] = (c[0], c[1], c[2], 220 if mat != 'goudron' else 245)
    return img


def portal(seed, frames=4):
    img = new(16, 16 * frames)
    px = img.load()
    cols = [hexc('#f2a33a', 190), hexc('#ffc36b', 200), hexc('#c46d12', 180), hexc('#fff0c0', 220)]
    for f in range(frames):
        r = rng(seed + str(f))
        for y in range(16):
            for x in range(16):
                v = (x * 3 + (y + f * 4) * 2) % 11
                c = cols[0] if v < 4 else cols[1] if v < 7 else cols[2]
                if r.random() < 0.06:
                    c = cols[3]
                px[x, f * 16 + y] = c
    return img


def grass_top(seed, mat='ecailles'):
    p = pal(mat)
    return noise_fill(new(), [p[1], p[2], p[1], p[3], p[0]], seed, [5, 4, 3, 1, 1])


def grass_side(seed, soil, mat):
    img = soil.copy()
    px = img.load()
    p = pal(mat)
    r = rng(seed)
    for x in range(16):
        d = r.choice([2, 3, 3, 4, 5])
        for y in range(d):
            px[x, y] = p[2] if (x + y) % 3 else p[1]
    return img


def log_side(seed, bark, ring=None):
    p = pal(bark)
    img = new()
    px = img.load()
    r = rng(seed)
    for x in range(16):
        base = p[1] if x % 4 in (0, 3) else p[2]
        for y in range(16):
            c = base
            if r.random() < 0.15:
                c = p[0]
            px[x, y] = c
    return img


def log_top(seed, bark, core):
    p = pal(bark); c = pal(core)
    img = new()
    px = img.load()
    for y in range(16):
        for x in range(16):
            d = max(abs(x - 7.5), abs(y - 7.5))
            if d > 6.5:
                px[x, y] = p[1]
            else:
                px[x, y] = c[2] if int(d) % 2 == 0 else c[1]
    return img


def leaves(seed, mat, glow=None):
    p = pal(mat)
    img = new()
    px = img.load()
    r = rng(seed)
    for y in range(16):
        for x in range(16):
            v = r.random()
            if v < 0.12:
                continue
            px[x, y] = p[1] if v < 0.5 else p[2] if v < 0.85 else p[3]
    if glow:
        g = pal(glow)
        for _ in range(7):
            x, y = r.randrange(16), r.randrange(16)
            px[x, y] = g[3]
    return img


def fern_cross(seed, mat='ecailles'):
    p = pal(mat)
    img = new()
    px = img.load()
    for y in range(16):
        for x in range(16):
            px[x, y] = (0, 0, 0, 0)
    for y in range(2, 16):
        px[7, y] = p[0]
        span = (y - 2) // 2
        for s in range(1, min(6, span + 2)):
            if y % 2 == 0:
                px[max(0, 7 - s), y - 1] = p[2] if s % 2 else p[1]
                px[min(15, 8 + s), y - 1] = p[2] if s % 2 else p[3]
    return img


def fossil_ore(base_img, seed):
    img = base_img.copy()
    px = img.load()
    o = pal('os')
    # côtes et vertèbre
    for x in range(3, 13):
        px[x, 8] = o[2]
    for x in (4, 7, 10):
        for y in range(4, 13):
            if abs(y - 8) < 4:
                px[x, y] = o[1] if y % 2 else o[2]
    px[12, 7] = o[3]; px[12, 9] = o[3]; px[2, 8] = o[0]
    return img


def ash(seed):
    p = [hexc('#3a3634'), hexc('#57524e'), hexc('#6e6864'), hexc('#8a837c')]
    return noise_fill(new(), p, seed, [2, 5, 4, 2])


def bedrockish(seed):
    p = [hexc('#141210'), hexc('#2a2622'), hexc('#45403a'), hexc('#5e5850')]
    return noise_fill(new(), p, seed, [3, 4, 3, 1])


# ----------------------------------------------------------------- objets (masques)
# Rôles : o contour sombre, a sombre, b moyen, c clair, h reflet, s/t manche, x accent
MASKS = {
'ingot': [
"................",
"................",
"................",
"................",
"................",
".......oooooo...",
".....oohhhccbo..",
"...oohcccccbbo..",
"..ohcccccbbbao..",
"..obbbbbbbaao...",
"..oaaaaaaaao....",
"...oooooooo.....",
"................",
"................",
"................",
"................"],
'gem': [
"................",
"................",
"......oooo......",
".....ohhcbo.....",
"....ohhccbbo....",
"...ohcccbbbao...",
"...occcbbbaao...",
"...obccbbaaao...",
"....obcbbaao....",
".....obbbao.....",
"......obao......",
".......oo.......",
"................",
"................",
"................",
"................"],
'raw': [
"................",
"................",
"................",
"......ooo.......",
"....oochbo......",
"...ochccbbooo...",
"..ochcbbbcbbao..",
"..obccbbaabbao..",
"..obbbbaaaabao..",
"...obbaaooaao...",
"....oaao..oo....",
".....oo.........",
"................",
"................",
"................",
"................"],
'sword': [
"................",
"............ooo.",
"...........ohho.",
"..........ohcco.",
".........ohcbo..",
"........ohcbo...",
".......ohcbo....",
"..oo..ohcbo.....",
"..oxooacbo......",
"...oxxabo.......",
"....oaxo........",
"....tsoxo.......",
"...tso.oxo......",
"..tso...oo......",
".oxo............",
".oo............."],
'pickaxe': [
"................",
"....ooooooo.....",
"...ohhccbbbo....",
"..ohcoooobbao...",
"..oco....tsbao..",
"..oo....tso.oao.",
"........tso..oo.",
".......tso......",
"......tso.......",
".....tso........",
"....tso.........",
"...tso..........",
"..tso...........",
".tso............",
".oo.............",
"................"],
'axe': [
"................",
"......ooo.......",
".....ohcco......",
"....ohccbbo.....",
"....occbtsbo....",
"....obbtsobo....",
".....oatsoo.....",
"......tso.......",
".....tso........",
"....tso.........",
"...tso..........",
"..tso...........",
".tso............",
".oo.............",
"................",
"................"],
'shovel': [
"................",
"..........ooo...",
".........ohhco..",
"........ohccbo..",
"........occbao..",
".........obao...",
"........tsoo....",
".......tso......",
"......tso.......",
".....tso........",
"....tso.........",
"...tso..........",
"..tso...........",
".tso............",
".oo.............",
"................"],
'hoe': [
"................",
"......oooooo....",
".....ohhccbo....",
"......oooobao...",
"........tso.o...",
".......tso......",
"......tso.......",
".....tso........",
"....tso.........",
"...tso..........",
"..tso...........",
".tso............",
".oo.............",
"................",
"................",
"................"],
'helmet': [
"................",
"................",
"................",
"....oooooooo....",
"...ohhccccbbo...",
"..ohccccccbbao..",
"..ocbbbbbbbbao..",
"..obaoooooobao..",
"..obao....obao..",
"..oao......oao..",
"..ooo......ooo..",
"................",
"................",
"................",
"................",
"................"],
'chestplate': [
"................",
"..oooo....oooo..",
"..ohco....obao..",
"..ohcboooobbao..",
"..ohcccccbbbao..",
"...occcccbbao...",
"...ocbbbbbbao...",
"...ocbxxxxbao...",
"...ocbbbbbbao...",
"...obbbbbbaao...",
"...obbbbbbaao...",
"...oaaaaaaaao...",
"...ooooooooo....",
"................",
"................",
"................"],
'leggings': [
"................",
"...oooooooooo...",
"...ohcxxxxbao...",
"...ohcbbbbbao...",
"...occbooobao...",
"...ocbo..obao...",
"...ocbo..obao...",
"...ocbo..obao...",
"...obbo..obao...",
"...obao..obao...",
"...obao..oaao...",
"...oooo..oooo...",
"................",
"................",
"................",
"................"],
'boots': [
"................",
"................",
"................",
"................",
"...oooo..oooo...",
"...ohco..obao...",
"...ocbo..obao...",
"...ocbo..obao...",
"..ohcbo..obbao..",
".ohccbo..obbbao.",
".oaaaao..oaaaao.",
".oooooo..oooooo.",
"................",
"................",
"................",
"................"],
'bucket': [
"................",
"................",
"................",
"....oooooooo....",
"...ohhhhcccco...",
"...oxxxxxxxxo...",
"...ohxxxxxxbo...",
"....ocbbbbao....",
"....ocbbbbao....",
"....ocbbbbao....",
".....ocbbao.....",
".....oooooo.....",
"................",
"................",
"................",
"................"],
'bottle': [
"................",
"................",
".......oo.......",
"......osto......",
".......oo.......",
"......o..o......",
".....o.hh.o.....",
"....o.xxxx.o....",
"....oxhxxxxo....",
"....oxxxxxxo....",
"....oxxxxxxo....",
".....oxxxxo.....",
"......oooo......",
"................",
"................",
"................"],
'egg': [
"................",
"................",
"......oooo......",
".....ohhcco.....",
"....ohccxcbo....",
"....ocxcccbo....",
"...ohcccxcbao...",
"...occcccbbao...",
"...ocxccbbxao...",
"...obccbbbbao...",
"....obbbbaao....",
".....oaaaao.....",
"......oooo......",
"................",
"................",
"................"],
'meat': [
"................",
"................",
"................",
".....ooooo......",
"....ohccbbo.....",
"...ohcbbbbbo....",
"..ohcbbxbbbao...",
"..ocbbbbbbbao...",
"..obbbbbbbaaoo..",
"...obbbbaaooxxo.",
"....oaaaoo.oxxo.",
".....ooo....oo..",
"................",
"................",
"................",
"................"],
'scale': [
"................",
"................",
"................",
"......oooo......",
"....oohhccoo....",
"...ohccccbbbo...",
"...occcbbbbao...",
"...ocbbbbbbao...",
"....obbbbbao....",
".....obbbao.....",
"......obao......",
".......oo.......",
"................",
"................",
"................",
"................"],
'fur': [
"................",
"................",
"...oooo..ooo....",
"..ohhcboocbbo...",
"..ohccbbccbbao..",
"..ocbbbbbbbbao..",
"...obcbbcbbbao..",
"..ocbbbbbbbbbo..",
"..obbcbbbcbbao..",
"..oabbbbbbbaao..",
"...oaaoaaoaao...",
"....oo.oo.oo....",
"................",
"................",
"................",
"................"],
'tooth': [
"................",
"................",
"....oooooooo....",
"....ohhccbbo....",
".....ohccbo.....",
".....occbbo.....",
".....ocbbao.....",
"......ocbo......",
"......ocao......",
"......obao......",
".......oo.......",
".......oo.......",
"................",
"................",
"................",
"................"],
'feather': [
"................",
"............oo..",
"...........ohco.",
"..........ohcbo.",
".........ohcbo..",
"........ohcbo...",
".......ohcbo....",
"......ohcbo.....",
".....ohcbo......",
"....ohcbo.......",
"....ocbo........",
"...osoo.........",
"..oso...........",
".oso............",
".oo.............",
"................"],
'lighter': [
"................",
"................",
"........x.......",
".......xhx......",
".......xhx......",
"......oooo......",
".....ohhcbo.....",
".....occbbo.....",
"....oooooooo....",
"....ottttsso....",
"....otttssso....",
"....ottsssso....",
"....oooooooo....",
"................",
"................",
"................"],
'book': [
"................",
"................",
"...oooooooooo...",
"..ohcccccccbbo..",
"..ocxxxxxxxbbo..",
"..ocxhxxxhxbbo..",
"..ocxxxhxxxbbo..",
"..ocxxxxxxxbbo..",
"..ocxxhxxxxbbo..",
"..ocxxxxxxxbbo..",
"..ocbbbbbbbbbo..",
"..ottttttttttto.",
"..ooooooooooooo.",
"................",
"................",
"................"],
'saddle': [
"................",
"................",
"................",
"................",
"....ooooooo.....",
"...ohhccbbbo....",
"..ohccbbbbbbo...",
"..ocbbbbbbbbbo..",
"..oaobbbbbboao..",
"...oxoaaaaox....",
"...oxo....oxo...",
"...ooo....ooo...",
"................",
"................",
"................",
"................"],
'spear': [
"................",
".............oo.",
"............ohco",
"...........ohcbo",
"..........occbo.",
".........osboo..",
"........osto....",
".......osto.....",
"......osto......",
".....osto.......",
"....osto........",
"...osto.........",
"..osto..........",
".osto...........",
".oo.............",
"................"],
'club': [
"................",
"..........ooo...",
".........ohhco..",
"........ohcccbo.",
"........occcbbo.",
"........obcbbao.",
".......tsobbao..",
"......tso.ooo...",
".....tso........",
"....tso.........",
"...tso..........",
"..tso...........",
".tso............",
".oo.............",
"................",
"................"],
'horn': [
"................",
"................",
"..oo............",
"..oxo...........",
"...oxo..........",
"...ohco.........",
"....ohcoo.......",
"....occcbo......",
".....ocbbbo.....",
"......obbbbo....",
".......obbbao...",
"........oaaaoo..",
".........ooxxo..",
"...........oo...",
"................",
"................"],
'fossil': [
"................",
"................",
"................",
"...oo......oo...",
"..ohco....ohco..",
"..occbooooocbo..",
"...oohccccbbo...",
".....occccbo....",
"...oocbbbbbaoo..",
"..ohcboooooobao.",
"..oao......oao..",
"...o........o...",
"................",
"................",
"................",
"................"],
'hammer': [
"................",
"..oooooooo......",
".ohhccccbbo.....",
".occcccbbbao....",
".ocbbbbbbbao....",
".obbbbbbaaao....",
"..oaaaatsoo.....",
"..ooooootso.....",
".......tso......",
"......tso.......",
".....tso........",
"....tso.........",
"...tso..........",
"..tso...........",
".oxo............",
".oo............."],
'rune': [
"................",
"................",
"....oooooooo....",
"...obbbbbbbbo...",
"...obbbxxbbbo...",
"...obbxbbxbao...",
"...obbbxxbbao...",
"...obbbxbbbao...",
"...obbxxxbbao...",
"...obbbxbbbao...",
"...obbxbxbbao...",
"...oabbbbbaao...",
"....oooooooo....",
"................",
"................",
"................"],
'backpack': [
"................",
".....oooooo.....",
"....o.oooo.o....",
"...oohhccbboo...",
"..ohccccbbbbao..",
"..ocxxxxxxxxao..",
"..ocxhcccbbxao..",
"..ocxccbbbbxao..",
"..ocxxxxxxxxao..",
"..ocbbbsbbbbao..",
"..ocbbbbbbbbao..",
"..obbbbbbbbaao..",
"..oaaaaaaaaaao..",
"...oooooooooo...",
"................",
"................"],
'pouch': [
"................",
"................",
"......o..o......",
".......xx.......",
".....oooooo.....",
"....ohhccbbo....",
"...ohccccbbao...",
"...occcbbbbao...",
"...ocxxxxxxao...",
"...ocbbbbbbao...",
"...obbbbbbaao...",
"....oaaaaaao....",
".....oooooo.....",
"................",
"................",
"................"],
'lock': [
"................",
"................",
"......oooo......",
".....o....o.....",
".....o....o.....",
".....o....o.....",
"...oooooooooo...",
"...ohhcccccbo...",
"...occcaacbbo...",
"...occcaacbbo...",
"...occccacbbo...",
"...obbbbbbbao...",
"...oooooooooo...",
"................",
"................",
"................"],
'cup': [
"................",
"................",
"................",
"................",
"....oooooooo....",
"....oxxxxxxo..o.",
"....ohxxxxbo.oo.",
"....ocbbbbaooo..",
"....ocbbbbao....",
".....obbbao.....",
"......oaao......",
".....oooooo.....",
"................",
"................",
"................",
"................"],
}


def from_mask(mask, mat, handle='bois', accent=None):
    p = pal(mat)
    hnd = pal(handle)
    acc = pal(accent) if accent else p
    roles = {'o': shade(p[0], 0.7), 'a': p[0], 'b': p[1], 'c': p[2], 'h': p[3],
             's': hnd[0], 't': hnd[2], 'x': acc[2]}
    img = new()
    px = img.load()
    for y, row in enumerate(mask):
        for x, ch in enumerate(row[:16]):
            if ch in roles:
                px[x, y] = roles[ch]
    return img


def item(kind, mat, handle='bois', accent=None):
    return from_mask(MASKS[kind], mat, handle, accent)


def spawn_overlay():
    return None


# ----------------------------------------------------------------- armure (couches 64x32)
def armor_layer(mat, layer, seed):
    """Dessine les zones UV du modèle humanoïde d'armure vanilla."""
    p = pal(mat)
    img = new(64, 32)
    px = img.load()
    r = rng(seed)

    def box(u, v, w, h, d):
        regions = [
            (u + d, v, w, d, p[3]), (u + d + w, v, w, d, p[0]),
            (u, v + d, d, h, p[1]), (u + d, v + d, w, h, p[2]),
            (u + d + w, v + d, d, h, p[1]), (u + 2 * d + w, v + d, w, h, p[1]),
        ]
        for (x0, y0, ww, hh, c) in regions:
            for y in range(y0, y0 + hh):
                for x in range(x0, x0 + ww):
                    if 0 <= x < 64 and 0 <= y < 32:
                        cc = c
                        if r.random() < 0.15:
                            cc = shade(c, 0.85)
                        if y == y0 or x == x0:
                            cc = shade(c, 1.12)
                        if y == y0 + hh - 1 or x == x0 + ww - 1:
                            cc = shade(c, 0.7)
                        px[x, y] = cc

    if layer == 1:
        box(0, 0, 8, 8, 8)       # casque
        box(16, 16, 8, 12, 4)    # buste
        box(40, 16, 4, 12, 4)    # bras
        box(0, 16, 4, 12, 4)     # bottes (jambes)
        # visière du casque : on évide le visage
        for y in range(11, 16):
            for x in range(10, 14):
                px[x, y] = (0, 0, 0, 0)
        # bottes : seulement le bas
        for y in range(20, 26):
            for x in range(0, 16):
                if x < 16 and y < 26:
                    px[x, y] = (0, 0, 0, 0)
    else:
        box(16, 16, 8, 12, 4)    # ceinture
        box(0, 16, 4, 12, 4)     # jambes
        for y in range(20, 26):
            for x in range(16, 40):
                px[x, y] = (0, 0, 0, 0)
    return img
