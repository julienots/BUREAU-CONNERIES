"""Modèles des créatures : squelettes paramétriques, UV boîte automatiques,
texture peinte à la main par code et animations Molang."""
from PIL import Image
from pixel import hexc, shade, rng, mix


class Rig:
    def __init__(self, name):
        self.name = name
        self.bones = []   # dict(name, parent, pivot, cubes:[(origin,size,role,extra)])
        self.eyes = []    # (bone, cube_index)

    def bone(self, name, pivot, parent=None, cubes=(), rot=None):
        b = {'name': name, 'pivot': list(pivot), 'cubes': [], 'parent': parent, 'rot': rot}
        for c in cubes:
            b['cubes'].append(c)
        self.bones.append(b)
        return b


def C(origin, size, role='base', eyes=False, inflate=0):
    return {'origin': list(origin), 'size': list(size), 'role': role, 'eyes': eyes, 'inflate': inflate}


# --------------------------------------------------------------- squelettes
def quadruped(name, bw, bh, bl, leg_h, lw=None, head=(8, 8, 8), neck_up=0, tail=6,
              extras=None, head_fwd=2):
    """Corps horizontal, 4 pattes, tête à l'avant (-Z)."""
    r = Rig(name)
    lw = lw or max(2, bw // 3)
    y0 = leg_h
    r.bone('body', [0, y0 + bh / 2, 0], cubes=[C([-bw / 2, y0, -bl / 2], [bw, bh, bl], 'base')])
    hx, hy, hz = head
    hy0 = y0 + bh - hy / 2 + neck_up
    r.bone('head', [0, hy0, -bl / 2],
           cubes=[C([-hx / 2, hy0 - hy / 2, -bl / 2 - hz + head_fwd], [hx, hy, hz], 'head', eyes=True)])
    lx = bw / 2 - lw / 2 - 0.5
    lz = bl / 2 - lw / 2 - 1
    for i, (sx, sz) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)]):
        r.bone(f'leg{i}', [sx * lx, leg_h, sz * lz],
               cubes=[C([sx * lx - lw / 2, 0, sz * lz - lw / 2], [lw, leg_h, lw], 'leg')])
    if tail:
        r.bone('tail', [0, y0 + bh - 2, bl / 2],
               cubes=[C([-1, y0 + bh - tail - 1, bl / 2], [2, tail, 2], 'accent')])
    for e in (extras or []):
        e(r, bw, bh, bl, y0, head, hy0)
    return r


def horns(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    zf = -bl / 2 - hz + 2
    r.bones[1]['cubes'] += [
        C([-hx / 2 - 1, hy0 + hy / 2 - 2, zf - 5], [2, 2, 7], 'horn'),
        C([hx / 2 - 1, hy0 + hy / 2 - 2, zf - 5], [2, 2, 7], 'horn'),
        C([-1, hy0 - 1, zf - 4], [2, 2, 4], 'horn'),
        C([-hx / 2 - 2, hy0 + hy / 2 - 1, -bl / 2 - 1], [hx + 4, 6, 1], 'accent'),
    ]


def tusks(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    zf = -bl / 2 - hz + 2
    r.bones[1]['cubes'] += [
        C([-hx / 2 + 1, hy0 - hy / 2 - 1, zf - 3], [1, 4, 4], 'horn'),
        C([hx / 2 - 2, hy0 - hy / 2 - 1, zf - 3], [1, 4, 4], 'horn'),
        C([-1.5, hy0 - hy / 2 - 6, zf - 1], [3, 8, 3], 'base'),  # trompe
    ]


def antlers(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    zc = -bl / 2 - hz / 2
    for s in (-1, 1):
        r.bones[1]['cubes'] += [
            C([s * 2 - 0.5, hy0 + hy / 2, zc], [1, 6, 1], 'horn'),
            C([s * 2 + (0 if s > 0 else -3), hy0 + hy / 2 + 4, zc], [3, 1, 1], 'horn'),
            C([s * 4 - 1, hy0 + hy / 2 + 5, zc - 1], [2, 2, 2], 'glow'),
        ]


def boar_tusks(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    zf = -bl / 2 - hz + 2
    r.bones[1]['cubes'] += [
        C([-hx / 2 + 0.5, hy0 - hy / 2 + 1, zf - 3], [1, 3, 1], 'horn'),
        C([hx / 2 - 1.5, hy0 - hy / 2 + 1, zf - 3], [1, 3, 1], 'horn'),
        C([-hx / 2 - 0.5, hy0 - 1, -bl / 2 - hz + 4], [hx + 1, 3, 4], 'accent'),
    ]


def spikes(r, bw, bh, bl, y0, head, hy0):
    for i in range(5):
        for j in range(3):
            r.bones[0]['cubes'].append(C([-bw / 2 + 0.5 + j * (bw - 1) / 2 - 0.5, y0 + bh, -bl / 2 + 1 + i * (bl - 2) / 5], [1, 2, 1], 'horn'))


def ears(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    for s in (-1, 1):
        r.bones[1]['cubes'].append(C([s * (hx / 2 - 1) - 0.5, hy0 + hy / 2, -bl / 2 - hz / 2], [1, 3, 1], 'accent'))


def glow_spots(r, bw, bh, bl, y0, head, hy0):
    r.bones[0]['cubes'].append(C([-2, y0 + bh, -1], [4, 1, 3], 'glow'))


def beetle(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    r.bones[0]['cubes'].append(C([-bw / 2 - 0.5, y0 + 1, -bl / 2 + 1], [bw + 1, bh, bl - 1], 'accent'))
    r.bones[1]['cubes'].append(C([-0.5, hy0, -bl / 2 - hz - 4], [1, 5, 4], 'horn'))


def bug(name, s=1.0, legs=6, segs=((6, 5, 6), (5, 4, 5), (8, 7, 10)), leg_len=8, dome=False, shell=False):
    """Insectes et araignées géants : segments en ligne + pattes latérales."""
    r = Rig(name)
    L = lambda v: round(v * s, 2)
    y0 = L(leg_len * 0.6)
    z = 0
    names = ['head', 'thorax', 'body'] if len(segs) == 3 else ['head', 'body']
    zs = []
    for i, (w, h, d) in enumerate(segs):
        zs.append(z)
        z += d
    total = z
    for i, ((w, h, d), nm) in enumerate(zip(segs, names)):
        zc = -total / 2 + zs[i]
        role = 'head' if nm == 'head' else 'base'
        r.bone(nm, [0, y0 + L(h) / 2, L(zc + d / 2)],
               cubes=[C([-L(w) / 2, y0, L(zc)], [L(w), L(h), L(d)], role, eyes=(nm == 'head'))])
    if dome:
        r.bones[-1]['cubes'].append(C([-L(segs[-1][0]) / 2 - L(1), y0 + L(1), L(-total / 2 + zs[-1]) - L(0.5)],
                                      [L(segs[-1][0] + 2), L(segs[-1][1]), L(segs[-1][2] + 1)], 'accent'))
    if shell:
        r.bones[-1]['cubes'].append(C([-L(4), y0 + L(segs[-1][1]), L(-total / 2 + zs[-1] + 1)], [L(8), L(9), L(9)], 'accent'))
    # antennes / crochets
    hw = segs[0][0]
    r.bones[0]['cubes'] += [C([-L(hw / 2) + L(0.5), y0 + L(segs[0][1]), L(-total / 2) - L(4)], [L(0.6), L(0.6), L(5)], 'horn'),
                            C([L(hw / 2) - L(1.1), y0 + L(segs[0][1]), L(-total / 2) - L(4)], [L(0.6), L(0.6), L(5)], 'horn')]
    mid = segs[1] if len(segs) == 3 else segs[0]
    zc = -total / 2 + (zs[1] if len(segs) == 3 else zs[-1]) + mid[2] / 2
    per = legs // 2
    for i in range(per):
        for side in (-1, 1):
            k = len([b for b in r.bones if b['name'].startswith('leg')])
            lz = L(zc + (i - (per - 1) / 2) * 2.2)
            x0 = side * L(mid[0] / 2)
            r.bone(f'leg{k}', [x0, y0 + L(1), lz],
                   cubes=[C([x0 if side > 0 else x0 - L(leg_len * 0.6), y0 + L(0.5), lz - L(0.5)], [L(leg_len * 0.6), L(0.8), L(1)], 'leg'),
                          C([x0 + side * L(leg_len * 0.6) - (0 if side > 0 else L(0.8)), 0, lz - L(0.5)], [L(0.8), y0 + L(1), L(1)], 'leg')])
    return r


def snail(name, s=1.0):
    r = Rig(name)
    L = lambda v: round(v * s, 2)
    r.bone('body', [0, L(2), 0], cubes=[C([-L(3), 0, -L(10)], [L(6), L(4), L(20)], 'base')])
    r.bone('head', [0, L(4), -L(10)], cubes=[C([-L(2.5), L(1), -L(13)], [L(5), L(5), L(4)], 'head', eyes=True),
                                              C([-L(2), L(6), -L(12)], [L(0.8), L(5), L(0.8)], 'horn'),
                                              C([L(1.2), L(6), -L(12)], [L(0.8), L(5), L(0.8)], 'horn')])
    r.bone('shell', [0, L(4), 0], cubes=[C([-L(4.5), L(4), -L(5)], [L(9), L(11), L(12)], 'accent'),
                                          C([-L(5), L(7), -L(2)], [L(10), L(5), L(6)], 'glow')])
    return r


def golem(name, s=1.0):
    """Golem humanoïde trapu (bras longs)."""
    r = Rig(name)
    L = lambda v: round(v * s, 2)
    r.bone('body', [0, L(14), 0], cubes=[C([-L(6), L(12), -L(4)], [L(12), L(12), L(8)], 'base'),
                                          C([-L(5), L(20), -L(5)], [L(10), L(3), L(10)], 'glow')])
    r.bone('head', [0, L(24), 0], cubes=[C([-L(4), L(24), -L(4)], [L(8), L(8), L(8)], 'head', eyes=True)])
    for i, sx in enumerate([-1, 1]):
        r.bone(f'arm{i}', [sx * L(7), L(23), 0], cubes=[C([sx * L(7) - (0 if sx > 0 else L(4)), L(6), -L(2)], [L(4), L(17), L(4)], 'accent')])
        r.bone(f'leg{i}', [sx * L(3), L(12), 0], cubes=[C([sx * L(3) - L(2.5), 0, -L(2.5)], [L(5), L(12), L(5)], 'leg')])
    return r


def manta(name, s=1.0):
    """Raie volante : corps plat très large, nageoires-ailes, longue queue."""
    r = Rig(name)
    L = lambda v: round(v * s, 2)
    r.bone('body', [0, L(3), 0], cubes=[C([-L(5), L(2), -L(8)], [L(10), L(3), L(16)], 'base'),
                                         C([-L(2), L(4), -L(10)], [L(4), L(2), L(4)], 'head', eyes=True)])
    for i, sx in enumerate([-1, 1]):
        r.bone(f'wing{i}', [sx * L(5), L(3), 0], cubes=[C([sx * L(5) - (0 if sx > 0 else L(14)), L(3), -L(6)], [L(14), L(1), L(12)], 'wing')])
    r.bone('tail', [0, L(3), L(8)], cubes=[C([-L(0.5), L(3), L(8)], [L(1), L(1), L(16)], 'accent')])
    return r


def backpack(name, size=1.0):
    r = Rig(name)
    L = lambda v: round(v * size, 2)
    r.bone('body', [0, 0, 0], cubes=[C([-L(5), 0, -L(3)], [L(10), L(12), L(6)], 'base'),
                                      C([-L(4), L(1), -L(5)], [L(8), L(5), L(2)], 'accent'),
                                      C([-L(5.5), L(9), -L(3.5)], [L(11), L(3), L(7)], 'leg'),
                                      C([-L(3), L(12), -L(1)], [L(6), L(1), L(2)], 'horn')])
    return r


def pouch(name):
    r = Rig(name)
    r.bone('body', [0, 4, 0], cubes=[C([-3, 0, -3], [6, 6, 6], 'base'), C([-2, 6, -2], [4, 2, 4], 'accent'),
                                      C([-1, 8, -1], [2, 1, 2], 'glow')])
    return r


def snout(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    zf = -bl / 2 - hz + 2
    r.bones[1]['cubes'].append(C([-2.5, hy0 - hy / 2, zf - 3], [5, 4, 3], 'accent'))


def plates(r, bw, bh, bl, y0, head, hy0):
    for i in range(4):
        z = -bl / 2 + 2 + i * (bl - 4) / 4
        h = 4 + (2 if i in (1, 2) else 0)
        r.bones[0]['cubes'].append(C([-0.5, y0 + bh, z], [1, h, 3], 'horn'))
    r.bones[-1]['cubes'].append(C([-2, y0 + bh - 9, bl / 2 + 4], [4, 2, 2], 'horn'))


def wool(r, bw, bh, bl, y0, head, hy0):
    r.bones[0]['cubes'].append(C([-bw / 2 - 1, y0 - 2, -bl / 2 - 1], [bw + 2, bh + 2, bl + 2], 'fur'))


def croc_jaw(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    zf = -bl / 2 - hz + 2
    r.bones[1]['cubes'].append(C([-hx / 2 + 1, hy0 - hy / 2, zf - 8], [hx - 2, hy - 1, 8], 'head'))
    r.bones[0]['cubes'].append(C([-1, y0 + bh, -bl / 2 + 2], [2, 1, bl - 4], 'horn'))


def theropod(name, s=1.0, arms=True, crest=False):
    """Dinosaure bipède : pattes arrière, corps penché, longue queue."""
    r = Rig(name)
    L = lambda v: round(v * s, 2)
    leg_h = L(10)
    bw, bh, bl = L(8), L(8), L(14)
    y0 = leg_h
    r.bone('body', [0, y0 + bh / 2, 0], cubes=[C([-bw / 2, y0, -bl / 2], [bw, bh, bl], 'base')])
    nh = L(8)
    r.bone('neck', [0, y0 + bh - 1, -bl / 2 + 1], cubes=[C([-L(2.5), y0 + bh - 2, -bl / 2 - L(3)], [L(5), nh, L(5)], 'base')])
    hx, hy, hz = L(6), L(6), L(10)
    hy0 = y0 + bh - 2 + nh
    r.bone('head', [0, hy0 - 2, -bl / 2 - L(1)], parent='neck',
           cubes=[C([-hx / 2, hy0 - hy + 1, -bl / 2 - L(3) - hz + L(3)], [hx, hy, hz], 'head', eyes=True)])
    if crest:
        r.bones[-1]['cubes'].append(C([-0.5, hy0 + 1, -bl / 2 - L(4)], [1, L(4), L(6)], 'accent'))
    lw = L(3)
    for i, sx in enumerate([-1, 1]):
        r.bone(f'leg{i}', [sx * (bw / 2 - 1), leg_h + 2, L(2)],
               cubes=[C([sx * (bw / 2 - 1) - lw / 2, L(2), L(2) - lw / 2], [lw, leg_h, lw + 1], 'leg'),
                      C([sx * (bw / 2 - 1) - lw / 2 - 0.5, 0, L(2) - lw / 2 - L(2)], [lw + 1, L(2), lw + L(3)], 'leg')])
    r.bone('tail', [0, y0 + bh - 2, bl / 2],
           cubes=[C([-L(2), y0 + bh - L(5), bl / 2], [L(4), L(4), L(10)], 'base'),
                  C([-L(1), y0 + bh - L(4), bl / 2 + L(10)], [L(2), L(2), L(8)], 'accent')])
    if arms:
        for i, sx in enumerate([-1, 1]):
            r.bone(f'arm{i}', [sx * (bw / 2), y0 + L(5), -bl / 2 + L(3)],
                   cubes=[C([sx * (bw / 2) - (0 if sx > 0 else L(1.5)), y0 + 1, -bl / 2 + L(2)], [L(1.5), L(4), L(1.5)], 'leg')])
    return r


def sauropod(name, s=1.0):
    r = Rig(name)
    L = lambda v: round(v * s, 2)
    leg_h = L(16)
    bw, bh, bl = L(16), L(14), L(28)
    y0 = leg_h
    r.bone('body', [0, y0 + bh / 2, 0], cubes=[C([-bw / 2, y0, -bl / 2], [bw, bh, bl], 'base')])
    nw = L(5)
    r.bone('neck', [0, y0 + bh - 2, -bl / 2 + 2],
           cubes=[C([-nw / 2, y0 + bh - 4, -bl / 2 - L(2)], [nw, L(30), nw], 'base')])
    hy0 = y0 + bh - 4 + L(30)
    r.bone('head', [0, hy0, -bl / 2], parent='neck',
           cubes=[C([-L(3.5), hy0 - 1, -bl / 2 - L(8)], [L(7), L(6), L(9)], 'head', eyes=True)])
    lw = L(6)
    lx, lz = bw / 2 - lw / 2, bl / 2 - lw / 2 - 1
    for i, (sx, sz) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)]):
        r.bone(f'leg{i}', [sx * lx, leg_h, sz * lz],
               cubes=[C([sx * lx - lw / 2, 0, sz * lz - lw / 2], [lw, leg_h, lw], 'leg')])
    r.bone('tail', [0, y0 + bh - 3, bl / 2],
           cubes=[C([-L(3), y0 + bh - L(8), bl / 2], [L(6), L(6), L(16)], 'base'),
                  C([-L(1.5), y0 + bh - L(7), bl / 2 + L(16)], [L(3), L(3), L(14)], 'accent')])
    r.bones[0]['cubes'].append(C([-L(6), y0 + bh, -bl / 2 + 3], [L(12), 1, bl - 6], 'accent'))
    return r


def flyer(name, s=1.0, beak=True, wing=20):
    r = Rig(name)
    L = lambda v: round(v * s, 2)
    y0 = L(4)
    bw, bh, bl = L(6), L(5), L(12)
    r.bone('body', [0, y0 + bh / 2, 0], cubes=[C([-bw / 2, y0, -bl / 2], [bw, bh, bl], 'base')])
    r.bone('head', [0, y0 + bh, -bl / 2],
           cubes=[C([-L(2.5), y0 + bh - 1, -bl / 2 - L(5)], [L(5), L(4), L(6)], 'head', eyes=True)] +
                 ([C([-L(1), y0 + bh - 1, -bl / 2 - L(12)], [L(2), L(2), L(7)], 'horn'),
                   C([-0.5, y0 + bh + L(3), -bl / 2 - L(1)], [1, L(3), L(6)], 'accent')] if beak else []))
    for i, sx in enumerate([-1, 1]):
        w = L(wing)
        r.bone(f'wing{i}', [sx * bw / 2, y0 + bh - 1, 0],
               cubes=[C([sx * bw / 2 - (0 if sx > 0 else w), y0 + bh - 1.5, -L(4)], [w, 1, L(9)], 'wing')])
    for i, sx in enumerate([-1, 1]):
        r.bone(f'leg{i}', [sx * 1.5, y0, L(3)],
               cubes=[C([sx * 1.5 - 0.5, 0, L(3) - 0.5], [1, y0, 1], 'leg')])
    r.bone('tail', [0, y0 + bh / 2, bl / 2],
           cubes=[C([-1, y0 + 1, bl / 2], [2, 2, L(6)], 'accent')])
    return r


def swimmer(name, s=1.0, flippers=True, long=True):
    r = Rig(name)
    L = lambda v: round(v * s, 2)
    bw, bh, bl = L(8), L(7), L(18 if long else 10)
    y0 = 0
    r.bone('body', [0, bh / 2, 0], cubes=[C([-bw / 2, 0, -bl / 2], [bw, bh, bl], 'base')])
    r.bone('head', [0, bh / 2, -bl / 2],
           cubes=[C([-L(3), 1, -bl / 2 - L(9)], [L(6), L(5), L(9)], 'head', eyes=True)])
    r.bone('tail', [0, bh / 2, bl / 2],
           cubes=[C([-L(2), 1.5, bl / 2], [L(4), L(4), L(10)], 'base'),
                  C([-0.5, -2, bl / 2 + L(8)], [1, L(9), L(4)], 'accent')])
    if flippers:
        for i, sx in enumerate([-1, 1]):
            r.bone(f'fin{i}', [sx * bw / 2, 1, -bl / 4],
                   cubes=[C([sx * bw / 2 - (0 if sx > 0 else L(7)), 1, -bl / 4 - 2], [L(7), 1, L(4)], 'accent')])
    return r


def ammonite(name):
    r = Rig(name)
    r.bone('body', [0, 4, 0], cubes=[C([-3, 0, -4], [6, 8, 8], 'base'), C([-3.5, 2, -1], [7, 5, 3], 'accent')])
    for i in range(4):
        x = -2.5 + i * 1.5
        r.bone(f'tent{i}', [x, 2, -4], cubes=[C([x - 0.5, 0, -8], [1, 1, 4], 'leg')])
    return r


def insect(name):
    r = Rig(name)
    r.bone('body', [0, 2, 0], cubes=[C([-1, 1, -3], [2, 2, 12], 'base'), C([-1.5, 1, -6], [3, 3, 3], 'head', eyes=True)])
    for i, (sx, z) in enumerate([(-1, -2), (1, -2), (-1, 1), (1, 1)]):
        r.bone(f'wing{i}', [sx, 3, z], cubes=[C([sx - (0 if sx > 0 else 9), 3, z - 1], [9, 0.5, 3], 'wing')])
    return r


def trilobite(name):
    r = Rig(name)
    r.bone('body', [0, 1, 0], cubes=[C([-4, 0, -5], [8, 2, 10], 'base'), C([-1, 2, -5], [2, 1, 10], 'accent'),
                                      C([-3, 0, -7], [6, 2, 2], 'head', eyes=True)])
    for i in range(3):
        r.bone(f'leg{i}', [0, 0, -3 + i * 3], cubes=[C([-5, 0, -3.5 + i * 3], [10, 1, 1], 'leg')])
    return r


def blaze_like(name):
    """Braisier : noyau flottant entouré de braises."""
    r = Rig(name)
    r.bone('head', [0, 16, 0], cubes=[C([-4, 12, -4], [8, 8, 8], 'head', eyes=True)])
    for i in range(4):
        import math
        a = i * math.pi / 2
        x, z = round(math.cos(a) * 6, 2), round(math.sin(a) * 6, 2)
        r.bone(f'rod{i}', [0, 8, 0], cubes=[C([x - 1, 4, z - 1], [2, 7, 2], 'glow')])
    r.bone('core', [0, 8, 0], cubes=[C([-2, 6, -2], [4, 5, 4], 'accent')])
    return r


def prowler(name):
    """Rôdeur des cendres : loup maigre aux épaules saillantes."""
    r = quadruped(name, 6, 7, 14, 8, lw=2, head=(6, 6, 7), tail=8, extras=[snout])
    r.bones[0]['cubes'].append(C([-4, 13, -7], [8, 4, 5], 'accent'))
    return r


# --------------------------------------------------------------- UV + texture
def layout(rig):
    """Rangement en étagères des boîtes UV, retourne la taille de texture."""
    cubes = []
    for b in rig.bones:
        for c in b['cubes']:
            w, h, d = [max(1, int(round(v))) for v in c['size']]
            c['_wh'] = (w, h, d)
            c['_box'] = (2 * (d + w), d + h)
            cubes.append(c)
    W = 64
    while True:
        maxw = max(c['_box'][0] for c in cubes)
        if maxw <= W:
            break
        W *= 2
    order = sorted(cubes, key=lambda c: -c['_box'][1])
    x = y = rowh = 0
    for c in order:
        bw, bh = c['_box']
        if x + bw > W:
            x = 0; y += rowh; rowh = 0
        c['uv'] = [x, y]
        x += bw; rowh = max(rowh, bh)
    H = 32
    while H < y + rowh:
        H *= 2
    if H > W * 2:
        W = H // 2
    return W, H


def paint(rig, colors, seed, W, H, pattern=None):
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    px = img.load()
    r = rng(seed)
    roles = {k: hexc(v) for k, v in colors.items()}
    for b in rig.bones:
        for c in b['cubes']:
            u, v = c['uv']
            w, h, d = c['_wh']
            base = roles.get(c['role'], roles['base'])
            belly = roles.get('belly', shade(base, 1.2))
            faces = {
                'top': (u + d, v, w, d), 'bottom': (u + d + w, v, w, d),
                'east': (u, v + d, d, h), 'north': (u + d, v + d, w, h),
                'west': (u + d + w, v + d, d, h), 'south': (u + 2 * d + w, v + d, w, h),
            }
            for fname, (x0, y0, fw, fh) in faces.items():
                for yy in range(fh):
                    for xx in range(fw):
                        X, Y = x0 + xx, y0 + yy
                        if not (0 <= X < W and 0 <= Y < H):
                            continue
                        col = base
                        if fname == 'top':
                            col = shade(base, 1.1)
                        elif fname == 'bottom':
                            col = belly if c['role'] in ('base', 'head') else shade(base, 0.75)
                        elif fname in ('east', 'west', 'north', 'south') and c['role'] in ('base',):
                            t = yy / max(1, fh - 1)
                            col = mix(shade(base, 1.08), belly if t > 0.7 else base, 0.5 if t > 0.7 else 0)
                        # motif
                        if pattern == 'stripes' and c['role'] == 'base' and (xx + yy) % 5 == 0:
                            col = roles.get('pattern', shade(base, 0.7))
                        elif pattern == 'spots' and c['role'] in ('base', 'head') and r.random() < 0.1:
                            col = roles.get('pattern', shade(base, 0.7))
                        elif pattern == 'scales' and c['role'] in ('base', 'head') and (xx % 3 == 0 and yy % 2 == 0):
                            col = shade(col, 0.8)
                        n = r.random()
                        if n < 0.12:
                            col = shade(col, 0.9)
                        elif n > 0.93:
                            col = shade(col, 1.08)
                        if c['role'] == 'fur' and r.random() < 0.3:
                            col = shade(col, 0.85 if r.random() < 0.5 else 1.1)
                        if c['role'] == 'wing':
                            col = (col[0], col[1], col[2], 230)
                        px[X, Y] = col
            if c['eyes']:
                x0, y0, fw, fh = faces['north']
                ey = y0 + max(0, fh // 2 - 1)
                eye = roles.get('eye', hexc('#f2a33a'))
                for ex in (x0 + max(0, fw // 4 - 1), x0 + fw - 1 - max(0, fw // 4 - 1)):
                    if 0 <= ex < W and 0 <= ey < H:
                        px[ex, ey] = eye
                        if ey + 1 < H:
                            px[ex, ey + 1] = hexc('#111111')
                # yeux aussi sur les côtés (vue de profil)
                for fn in ('east', 'west'):
                    x0, y0, fw, fh = faces[fn]
                    ex = x0 + (fw - 2 if fn == 'east' else 1)
                    ey = y0 + max(0, fh // 3)
                    if 0 <= ex < W and 0 <= ey < H and fw > 2:
                        px[ex, ey] = eye
                # bouche
                x0, y0, fw, fh = faces['north']
                my = y0 + fh - 2
                for mx in range(x0 + 1, x0 + fw - 1):
                    if fh > 4 and 0 <= my < H:
                        px[mx, my] = shade(roles.get('head', base), 0.55)
    return img


def geometry(rig, W, H, ident):
    bones = []
    for b in rig.bones:
        jb = {'name': b['name'], 'pivot': b['pivot'], 'cubes': []}
        if b['parent']:
            jb['parent'] = b['parent']
        for c in b['cubes']:
            jc = {'origin': c['origin'], 'size': c['size'], 'uv': c['uv']}
            if c['inflate']:
                jc['inflate'] = c['inflate']
            jb['cubes'].append(jc)
        bones.append(jb)
    # dimensions visibles
    maxd = 0
    for b in rig.bones:
        for c in b['cubes']:
            for i in range(3):
                maxd = max(maxd, abs(c['origin'][i]), abs(c['origin'][i] + c['size'][i]))
    vis = max(2, int(maxd * 2 / 16) + 2)
    return {
        'format_version': '1.12.0',
        'minecraft:geometry': [{
            'description': {'identifier': ident, 'texture_width': W, 'texture_height': H,
                            'visible_bounds_width': vis, 'visible_bounds_height': vis,
                            'visible_bounds_offset': [0, vis / 2, 0]},
            'bones': bones}]}


def animations(rig, ident, kind):
    names = [b['name'] for b in rig.bones]
    walk = {}
    legs = [n for n in names if n.startswith('leg')]
    for i, n in enumerate(legs):
        sign = 1 if i in (0, 3) else -1
        if len(legs) == 2:
            sign = 1 if i == 0 else -1
        if len(legs) == 3:
            sign = 1 if i % 2 == 0 else -1
            walk[n] = {'rotation': [0, f'math.cos(query.anim_time * 38.17) * 25 * {sign}', 0]}
            continue
        walk[n] = {'rotation': [f'math.cos(query.anim_time * 38.17) * 40 * {sign}', 0, 0]}
    for n in names:
        if n.startswith('arm'):
            walk[n] = {'rotation': ['math.cos(query.anim_time * 38.17) * 20', 0, 0]}
    out = {'format_version': '1.8.0', 'animations': {}}
    base = f'animation.{ident}'
    out['animations'][f'{base}.walk'] = {'loop': True, 'anim_time_update': 'query.modified_distance_moved', 'bones': walk}
    look = {}
    if 'head' in names:
        look['head'] = {'rotation': ['query.target_x_rotation * 0.6', 'query.target_y_rotation * 0.6', 0]}
    out['animations'][f'{base}.look'] = {'loop': True, 'bones': look}
    idle = {}
    if 'tail' in names:
        idle['tail'] = {'rotation': ['math.sin(query.life_time * 120) * 4 - 8', 'math.sin(query.life_time * 90) * 12', 0]}
    if 'neck' in names:
        idle['neck'] = {'rotation': ['math.sin(query.life_time * 50) * 3', 0, 0]}
    for n in names:
        if n.startswith('wing'):
            side = -1 if n in ('wing0', 'wing2') else 1
            idle[n] = {'rotation': [0, 0, f'math.sin(query.life_time * 600) * 30 * {side}']}
        if n.startswith('fin'):
            side = -1 if n == 'fin0' else 1
            idle[n] = {'rotation': [0, f'math.sin(query.life_time * 300) * 20 * {side}', f'-20 * {side}']}
        if n.startswith('rod'):
            idle[n] = {'rotation': [0, 'query.life_time * 120', 0],
                       'position': [0, 'math.sin(query.life_time * 200 + ' + n[-1] + ' * 90) * 1.5', 0]}
        if n.startswith('tent'):
            idle[n] = {'rotation': ['math.sin(query.life_time * 300 + ' + n[-1] + ' * 60) * 15', 0, 0]}
    if 'tail' in names and kind == 'swim':
        idle['tail'] = {'rotation': [0, 'math.sin(query.life_time * 300) * 20', 0]}
    if 'core' in names:
        idle['head'] = {'position': [0, 'math.sin(query.life_time * 150) * 1', 0]}
    out['animations'][f'{base}.idle'] = {'loop': True, 'bones': idle}
    return out
