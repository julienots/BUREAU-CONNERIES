"""Modèles des créatures : squelettes paramétriques, UV boîte automatiques,
texture peinte à la main par code et animations Molang."""
import numpy as np
from PIL import Image
from pixel import hexc, shade, rng, mix


class Rig:
    def __init__(self, name):
        self.name = name
        self.bones = []   # dict(name, parent, pivot, cubes, rot)

    def bone(self, name, pivot, parent=None, cubes=(), rot=None):
        b = {'name': name, 'pivot': [round(v, 3) for v in pivot], 'cubes': list(cubes), 'parent': parent, 'rot': rot}
        self.bones.append(b)
        return b

    def get(self, name):
        for b in self.bones:
            if b['name'] == name:
                return b
        return self.bones[0]


def C(origin, size, role='base', eyes=False, inflate=0):
    return {'origin': [round(v, 3) for v in origin], 'size': [round(max(0.01, v), 3) for v in size], 'role': role, 'eyes': eyes, 'inflate': inflate}


# --------------------------------------------------------------- squelettes détaillés
def _head(r, parent, hx, hy, hz, hy0, zback, teeth=False, ears=True, pivot_z=None):
    """Tête réaliste : crâne + museau (narines) + mâchoire articulée (dents) + oreilles."""
    zfront = zback - hz
    skull_len = hz * 0.62
    r.bone('head', [0, hy0, pivot_z if pivot_z is not None else zback], parent=parent, cubes=[
        C([-hx / 2, hy0 - hy / 2, zback - skull_len], [hx, hy, skull_len], 'head', eyes=True),
        C([-hx * 0.36, hy0 - hy / 2, zfront], [hx * 0.72, hy * 0.58, hz - skull_len], 'snout'),
    ] + ([C([-hx / 2 + 0.2, hy0 + hy / 2 - 0.4, zback - 1.6], [1.4, 2.4, 1], 'head'),
          C([hx / 2 - 1.6, hy0 + hy / 2 - 0.4, zback - 1.6], [1.4, 2.4, 1], 'head')] if ears else []))
    jaw = [C([-hx * 0.3, hy0 - hy / 2 - 1.1, zfront + 0.3], [hx * 0.6, 1.1, hz * 0.8], 'head')]
    if teeth:
        for k in range(3):
            for sx in (-1, 1):
                jaw.append(C([sx * hx * 0.26 - 0.3, hy0 - hy / 2 - 0.1, zfront + 0.6 + k * 1.3], [0.6, 0.8, 0.6], 'tooth'))
    r.bone('jaw', [0, hy0 - hy / 2, zback - skull_len * 0.4], parent='head', cubes=jaw)


def _tail(r, x_w, y, z, length, segs=3, parent=None, droop=-30):
    prev = parent
    w = x_w
    for k in range(segs):
        name = 'tail' if k == 0 else f'tail{k + 1}'
        ln = length * (0.45 if k == 0 else 0.3 if k == 1 else 0.25)
        r.bone(name, [0, y, z], parent=prev, rot=[droop if k == 0 else 8, 0, 0], cubes=[
            C([-w / 2, y - w / 2, z], [w, w, ln], 'base' if k < segs - 1 else 'accent')])
        prev = name
        z += ln
        w = max(0.8, w * 0.7)


def quadruped(name, bw, bh, bl, leg_h, lw=None, head=(8, 8, 8), neck_up=0, tail=6,
              extras=None, head_fwd=2, teeth=False):
    """Quadrupède réaliste : poitrail + hanches + ventre, cou, tête articulée, pattes en 2 parties, queue segmentée."""
    r = Rig(name)
    lw = lw or max(2, bw // 3)
    y0 = leg_h
    r.bone('body', [0, y0 + bh / 2, 0], cubes=[
        C([-bw / 2, y0, -bl / 2], [bw, bh, bl * 0.56], 'base'),
        C([-bw * 0.45, y0 + bh * 0.06, -bl / 2 + bl * 0.56], [bw * 0.9, bh * 0.9, bl * 0.44], 'base'),
        C([-bw * 0.38, y0 - 0.5, -bl * 0.3], [bw * 0.76, 0.6, bl * 0.62], 'belly'),
    ])
    hx, hy, hz = head
    hy0 = y0 + bh - hy / 2 + neck_up
    zback = -bl / 2 + head_fwd
    nw = max(2, hx * 0.62)
    r.bone('neck', [0, y0 + bh * 0.7, -bl / 2 + 1.5], cubes=[
        C([-nw / 2, y0 + bh * 0.35, -bl / 2 - 1.2], [nw, max(2, hy0 - (y0 + bh * 0.35) + hy * 0.2), 3.4], 'base')])
    _head(r, 'neck', hx, hy, hz, hy0, zback, teeth=teeth)
    lx = bw / 2 - lw / 2 - 0.4
    lz = bl / 2 - lw / 2 - 1
    for i, (sx, sz) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)]):
        x, z = sx * lx, sz * lz
        up = leg_h * 0.55
        r.bone(f'leg{i}', [x, leg_h, z], cubes=[
            C([x - lw * 0.58, leg_h - up, z - lw * 0.58], [lw * 1.16, up + 1.5, lw * 1.16], 'leg')])
        r.bone(f'leg{i}b', [x, leg_h - up, z], parent=f'leg{i}', cubes=[
            C([x - lw * 0.42, 1.1, z - lw * 0.42], [lw * 0.84, leg_h - up - 1.1 + 0.2, lw * 0.84], 'leg'),
            C([x - lw * 0.52, 0, z - lw * 0.62], [lw * 1.04, 1.2, lw * 1.1], 'claw')])
    if tail:
        _tail(r, 2.2, y0 + bh - 1.8, bl / 2, tail * 1.6)
    for e in (extras or []):
        e(r, bw, bh, bl, y0, head, hy0)
    return r


def horns(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    zf = -bl / 2 - hz + 2
    r.get('head')['cubes'] += [
        C([-hx / 2 - 1, hy0 + hy / 2 - 2, zf - 5], [2, 2, 7], 'horn'),
        C([hx / 2 - 1, hy0 + hy / 2 - 2, zf - 5], [2, 2, 7], 'horn'),
        C([-0.8, hy0 - 1, zf - 3], [1.6, 1.6, 3], 'horn'),
        C([-hx / 2 - 2, hy0 + hy / 2 - 1, -bl / 2 - 1], [hx + 4, 6, 1], 'accent'),
    ]


def tusks(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    zf = -bl / 2 - hz + 2
    r.get('head')['cubes'] += [
        C([-hx / 2 + 1, hy0 - hy / 2 - 1, zf - 3], [1, 4, 4], 'horn'),
        C([hx / 2 - 2, hy0 - hy / 2 - 1, zf - 3], [1, 4, 4], 'horn'),
        C([-1.5, hy0 - hy / 2 - 6, zf - 1], [3, 8, 3], 'base'),
    ]


def antlers(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    zc = -bl / 2 - hz / 2
    for s in (-1, 1):
        r.get('head')['cubes'] += [
            C([s * 2 - 0.5, hy0 + hy / 2, zc], [1, 6, 1], 'horn'),
            C([s * 2 + (0 if s > 0 else -3), hy0 + hy / 2 + 4, zc], [3, 1, 1], 'horn'),
            C([s * 2 + (1 if s > 0 else -1) - 0.5, hy0 + hy / 2 + 2, zc - 1.5], [1, 1, 2], 'horn'),
            C([s * 4 - 1, hy0 + hy / 2 + 5, zc - 1], [2, 2, 2], 'glow'),
        ]


def boar_tusks(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    zf = -bl / 2 - hz + 2
    r.get('head')['cubes'] += [
        C([-hx / 2 + 0.5, hy0 - hy / 2 + 1, zf - 1], [1, 3, 1], 'horn'),
        C([hx / 2 - 1.5, hy0 - hy / 2 + 1, zf - 1], [1, 3, 1], 'horn'),
    ]
    r.get('body')['cubes'].append(C([-1.5, y0 + bh, -bl / 2 + 1], [3, 1.5, bl * 0.6], 'accent'))


def spikes(r, bw, bh, bl, y0, head, hy0):
    for i in range(5):
        for j in range(3):
            r.get('body')['cubes'].append(C([-bw / 2 + 0.5 + j * (bw - 1) / 2 - 0.5, y0 + bh, -bl / 2 + 1 + i * (bl - 2) / 5], [1, 2.2 - abs(j - 1) * 0.6, 1], 'horn'))


def ears(r, bw, bh, bl, y0, head, hy0):
    """Oreilles pointues à pinceaux (lynx, rôdeur) : allonge les oreilles de la tête."""
    hx, hy, hz = head
    zback = -bl / 2 + 2
    for x in (-hx / 2 + 0.2, hx / 2 - 1.6):
        r.get('head')['cubes'] += [C([x + 0.2, hy0 + hy / 2 + 1.8, zback - 1.5], [1, 1.6, 0.8], 'head'),
                                   C([x + 0.45, hy0 + hy / 2 + 3.3, zback - 1.4], [0.5, 1.3, 0.5], 'claw')]


def glow_spots(r, bw, bh, bl, y0, head, hy0):
    r.get('body')['cubes'] += [C([-2, y0 + bh, -1], [4, 0.6, 3], 'glow'), C([-1, y0 + bh, -bl / 2 + 0.5], [2, 0.6, 1.5], 'glow')]


def beetle(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    r.get('body')['cubes'].append(C([-bw / 2 - 0.5, y0 + 1, -bl / 2 + 1], [bw + 1, bh, bl - 1], 'accent'))
    r.get('head')['cubes'].append(C([-0.5, hy0, -bl / 2 - hz - 4], [1, 5, 4], 'horn'))


def snout(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    zf = -bl / 2 - hz + 2
    r.get('head')['cubes'].append(C([-hx * 0.3, hy0 - hy / 2, zf - 1.5], [hx * 0.6, hy * 0.45, 1.6], 'snout'))


def plates(r, bw, bh, bl, y0, head, hy0):
    for i in range(5):
        z = -bl / 2 + 1.5 + i * (bl - 3) / 5
        h = 3 + (2.5 if i in (1, 2, 3) else 0)
        for sx in (-1, 1):
            r.get('body')['cubes'].append(C([sx * 1.4 - 0.5, y0 + bh - 0.5, z], [1, h, 2.6], 'horn'))
    r.get('tail' if any(b['name'] == 'tail' for b in r.bones) else 'body')['cubes'].append(
        C([-2.5, y0 + bh - 4, bl / 2 + 5], [5, 3, 3], 'horn'))


def wool(r, bw, bh, bl, y0, head, hy0):
    r.get('body')['cubes'] += [C([-bw / 2 - 1, y0 - 2, -bl / 2 - 1], [bw + 2, bh + 2.5, bl * 0.6], 'fur'),
                               C([-bw / 2 - 0.6, y0 - 1.5, -bl / 2 + bl * 0.55], [bw + 1.2, bh + 1.5, bl * 0.47], 'fur')]


def croc_jaw(r, bw, bh, bl, y0, head, hy0):
    hx, hy, hz = head
    zf = -bl / 2 - hz + 2
    r.get('head')['cubes'].append(C([-hx / 2 + 1, hy0 - hy / 2, zf - 8], [hx - 2, hy - 1.5, 8], 'snout'))
    j = r.get('jaw')
    j['cubes'].append(C([-hx / 2 + 1.2, hy0 - hy / 2 - 1.2, zf - 8], [hx - 2.4, 1.2, 8], 'head'))
    for k in range(5):
        for sx in (-1, 1):
            j['cubes'].append(C([sx * (hx / 2 - 1.6) - 0.3, hy0 - hy / 2 - 0.1, zf - 7.5 + k * 1.6], [0.6, 0.9, 0.6], 'tooth'))
    for k in range(int(bl // 3)):
        r.get('body')['cubes'].append(C([-0.6, y0 + bh, -bl / 2 + 1.5 + k * 3], [1.2, 1, 1.5], 'horn'))


def theropod(name, s=1.0, arms=True, crest=False):
    """Dinosaure bipède réaliste : cuisses puissantes, pattes digitigrades à griffes, cou en S, mâchoire à dents."""
    r = Rig(name)
    L = lambda v: round(v * s, 2)
    leg_h = L(11)
    bw, bh, bl = L(8), L(8.5), L(15)
    y0 = leg_h
    r.bone('body', [0, y0 + bh / 2, 0], rot=[-6, 0, 0], cubes=[
        C([-bw / 2, y0, -bl / 2], [bw, bh, bl * 0.6], 'base'),
        C([-bw * 0.42, y0 + bh * 0.1, -bl / 2 + bl * 0.6], [bw * 0.84, bh * 0.82, bl * 0.4], 'base'),
        C([-bw * 0.36, y0 - 0.5, -bl * 0.35], [bw * 0.72, 0.6, bl * 0.6], 'belly')])
    r.bone('neck', [0, y0 + bh - 1, -bl / 2 + 1], rot=[-18, 0, 0], cubes=[
        C([-L(2.4), y0 + bh - 2.5, -bl / 2 - L(3)], [L(4.8), L(8), L(4.6)], 'base')])
    hx, hy, hz = L(6), L(5.6), L(11)
    hy0 = y0 + bh - 2 + L(8)
    zback = -bl / 2 - L(1)
    _head(r, 'neck', hx, hy, hz, hy0, zback, teeth=True, ears=False)
    if crest:
        r.get('head')['cubes'] += [C([-0.5, hy0 + hy / 2, zback - L(6)], [1, L(3), L(6)], 'accent'),
                                   C([-0.5, hy0 + hy / 2 + L(2), zback - L(3)], [1, L(2), L(3)], 'accent')]
    lw = L(3.2)
    for i, sx in enumerate([-1, 1]):
        x = sx * (bw / 2 - 1)
        r.bone(f'leg{i}', [x, leg_h + 2, L(2)], cubes=[
            C([x - lw * 0.65, leg_h * 0.5, L(2) - lw * 0.7], [lw * 1.3, leg_h * 0.5 + 3, lw * 1.5], 'leg')])
        r.bone(f'leg{i}b', [x, leg_h * 0.5, L(2)], parent=f'leg{i}', cubes=[
            C([x - lw * 0.4, L(1.5), L(2) - lw * 0.1], [lw * 0.8, leg_h * 0.5 - L(1.2), lw * 0.8], 'leg'),
            C([x - lw * 0.55, 0, L(2) - lw * 1.4], [lw * 1.1, L(1.5), lw * 1.9], 'leg'),
            C([x - lw * 0.55, 0, L(2) - lw * 1.9], [lw * 0.35, L(1), L(1)], 'claw'),
            C([x + lw * 0.2, 0, L(2) - lw * 1.9], [lw * 0.35, L(1), L(1)], 'claw')])
    _tail(r, L(4), y0 + bh - L(2.5), bl / 2, L(24), segs=3, droop=-8)
    if arms:
        for i, sx in enumerate([-1, 1]):
            x = sx * (bw / 2)
            r.bone(f'arm{i}', [x, y0 + L(5), -bl / 2 + L(3)], cubes=[
                C([x - (0 if sx > 0 else L(1.5)), y0 + L(1.5), -bl / 2 + L(2)], [L(1.5), L(4), L(1.5)], 'leg'),
                C([x - (0 if sx > 0 else L(1.5)), y0 + L(0.6), -bl / 2 + L(1.2)], [L(1.5), L(1), L(1)], 'claw')])
    return r


def sauropod(name, s=1.0):
    """Sauropode : pattes-colonnes à doigts, long cou en 3 segments, queue en 4 segments."""
    r = Rig(name)
    L = lambda v: round(v * s, 2)
    leg_h = L(16)
    bw, bh, bl = L(16), L(14), L(28)
    y0 = leg_h
    r.bone('body', [0, y0 + bh / 2, 0], cubes=[
        C([-bw / 2, y0, -bl / 2], [bw, bh, bl * 0.55], 'base'),
        C([-bw * 0.47, y0 + bh * 0.04, -bl / 2 + bl * 0.55], [bw * 0.94, bh * 0.94, bl * 0.45], 'base'),
        C([-bw * 0.4, y0 - 0.6, -bl * 0.32], [bw * 0.8, 0.8, bl * 0.64], 'belly'),
        C([-L(5), y0 + bh, -bl / 2 + 3], [L(10), 1, bl - 6], 'accent')])
    nw = L(5)
    ny = y0 + bh - L(4)
    prev = None
    z = -bl / 2 + L(2)
    for k, (ln, rot) in enumerate([(L(12), -55), (L(11), 10), (L(10), 12)]):
        name_k = 'neck' if k == 0 else f'neck{k + 1}'
        r.bone(name_k, [0, ny, z], parent=prev, rot=[rot, 0, 0], cubes=[
            C([-nw / 2, ny - nw / 2, z - ln], [nw, nw, ln], 'base')])
        prev = name_k
        z -= ln
        nw = max(L(3), nw * 0.88)
    hy0 = ny
    _head(r, prev, L(6.5), L(5), L(8), hy0 + L(1), z + L(1), ears=False, pivot_z=z)
    lw = L(6)
    lx, lz = bw / 2 - lw / 2, bl / 2 - lw / 2 - 1
    for i, (sx, sz) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)]):
        x, zz = sx * lx, sz * lz
        r.bone(f'leg{i}', [x, leg_h, zz], cubes=[C([x - lw * 0.55, leg_h * 0.45, zz - lw * 0.55], [lw * 1.1, leg_h * 0.55 + 2, lw * 1.1], 'leg')])
        r.bone(f'leg{i}b', [x, leg_h * 0.45, zz], parent=f'leg{i}', cubes=[
            C([x - lw / 2, 1, zz - lw / 2], [lw, leg_h * 0.45, lw], 'leg'),
            C([x - lw * 0.55, 0, zz - lw * 0.6], [lw * 1.1, 1.3, lw * 0.5], 'claw')])
    _tail(r, L(6), y0 + bh - L(4), bl / 2, L(40), segs=4, droop=-12)
    return r


def flyer(name, s=1.0, beak=True, wing=20):
    """Volant : ailes en 2 parties (membrane), bec en 2 mâchoires, crête, pattes à serres."""
    r = Rig(name)
    L = lambda v: round(v * s, 2)
    y0 = L(4)
    bw, bh, bl = L(6), L(5), L(12)
    r.bone('body', [0, y0 + bh / 2, 0], cubes=[
        C([-bw / 2, y0, -bl / 2], [bw, bh, bl * 0.6], 'base'),
        C([-bw * 0.4, y0 + bh * 0.1, -bl / 2 + bl * 0.6], [bw * 0.8, bh * 0.8, bl * 0.4], 'base'),
        C([-bw * 0.35, y0 - 0.4, -bl * 0.35], [bw * 0.7, 0.5, bl * 0.6], 'belly')])
    hy0 = y0 + bh + L(0.5)
    r.bone('head', [0, hy0, -bl / 2], cubes=[
        C([-L(2.4), hy0 - L(1.5), -bl / 2 - L(4.5)], [L(4.8), L(4), L(5)], 'head', eyes=True)] + (
        [C([-0.5, hy0 + L(2.3), -bl / 2 - L(1)], [1, L(3), L(6)], 'accent')] if beak else []))
    if beak:
        r.bone('jaw', [0, hy0 - L(1), -bl / 2 - L(4)], parent='head', cubes=[
            C([-L(0.9), hy0 - L(0.4), -bl / 2 - L(11)], [L(1.8), L(1.3), L(6.6)], 'horn'),
            C([-L(0.7), hy0 - L(1.4), -bl / 2 - L(10)], [L(1.4), L(1), L(5.6)], 'horn')])
    for i, sx in enumerate([-1, 1]):
        w = L(wing)
        inner = w * 0.45
        x0 = sx * bw / 2
        r.bone(f'wing{i}', [x0, y0 + bh - 1, 0], cubes=[
            C([x0 - (0 if sx > 0 else inner), y0 + bh - 1.5, -L(4)], [inner, 0.8, L(9)], 'wing'),
            C([x0 - (0 if sx > 0 else inner), y0 + bh - 1.4, -L(4.5)], [inner, 0.6, L(0.8)], 'base')])
        x1 = x0 + sx * inner
        r.bone(f'wing{i}b', [x1, y0 + bh - 1, 0], parent=f'wing{i}', cubes=[
            C([x1 - (0 if sx > 0 else w - inner), y0 + bh - 1.4, -L(3.5)], [w - inner, 0.6, L(7)], 'wing'),
            C([x1 - (0 if sx > 0 else w - inner), y0 + bh - 1.3, -L(4)], [w - inner, 0.5, L(0.6)], 'base')])
    for i, sx in enumerate([-1, 1]):
        r.bone(f'leg{i}', [sx * 1.5, y0, L(3)], cubes=[
            C([sx * 1.5 - 0.5, 0.6, L(3) - 0.5], [1, y0 - 0.6, 1], 'leg'),
            C([sx * 1.5 - 0.8, 0, L(3) - 1.3], [1.6, 0.6, 1.8], 'claw')])
    _tail(r, L(2), y0 + bh / 2 + 1, bl / 2, L(10), segs=2, droop=-5)
    return r


def swimmer(name, s=1.0, flippers=True, long=True):
    """Nageur : corps fuselé, mâchoire à dents, aileron dorsal, nageoires, queue en 2 parties."""
    r = Rig(name)
    L = lambda v: round(v * s, 2)
    bw, bh, bl = L(8), L(7), L(18 if long else 10)
    r.bone('body', [0, bh / 2, 0], cubes=[
        C([-bw / 2, 0, -bl / 2], [bw, bh, bl * 0.6], 'base'),
        C([-bw * 0.4, bh * 0.1, -bl / 2 + bl * 0.6], [bw * 0.8, bh * 0.8, bl * 0.4], 'base'),
        C([-bw * 0.38, -0.4, -bl * 0.35], [bw * 0.76, 0.5, bl * 0.7], 'belly'),
        C([-0.5, bh, -L(2)], [1, L(4), L(5)], 'accent')])
    hy0 = bh / 2 + L(1)
    zback = -bl / 2 + 1
    _head(r, None, L(6), L(5), L(9), hy0, zback, teeth=flippers, ears=False)
    r.bone('tail', [0, bh / 2, bl / 2], cubes=[C([-L(2), 1.5, bl / 2], [L(4), L(4), L(8)], 'base')])
    r.bone('tail2', [0, bh / 2, bl / 2 + L(8)], parent='tail', cubes=[
        C([-L(1.2), 2, bl / 2 + L(8)], [L(2.4), L(3), L(4)], 'base'),
        C([-0.5, -L(2), bl / 2 + L(10)], [1, L(10), L(3.5)], 'accent')])
    if flippers:
        for i, sx in enumerate([-1, 1]):
            r.bone(f'fin{i}', [sx * bw / 2, 1, -bl / 4], cubes=[
                C([sx * bw / 2 - (0 if sx > 0 else L(7)), 1, -bl / 4 - 2], [L(7), 0.8, L(4)], 'accent')])
            r.bone(f'fin{i + 2}', [sx * bw * 0.4, 1, bl / 4], cubes=[
                C([sx * bw * 0.4 - (0 if sx > 0 else L(4.5)), 1, bl / 4 - 1.5], [L(4.5), 0.7, L(3)], 'accent')])
    return r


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
    r = quadruped(name, 6, 7, 14, 8, lw=2, head=(6, 6, 7), tail=8, extras=[ears], teeth=True)
    r.get('body')['cubes'].append(C([-4, 13, -7], [8, 3, 5], 'accent'))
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


K = 4  # résolution : 4 pixels par unité de modèle (textures « HD »)


def _rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)], dtype=float)


def _smooth_noise(w, h, scale, rs):
    """Bruit doux (valeurs aléatoires interpolées) de taille (h, w)."""
    gw, gh = max(2, int(w / scale) + 2), max(2, int(h / scale) + 2)
    g = rs.random((gh, gw))
    ys = np.linspace(0, gh - 1.001, h)
    xs = np.linspace(0, gw - 1.001, w)
    x0, y0 = xs.astype(int), ys.astype(int)
    fx, fy = xs - x0, ys - y0
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a = g[np.ix_(y0, x0)]; b = g[np.ix_(y0, x0 + 1)]
    c = g[np.ix_(y0 + 1, x0)]; d = g[np.ix_(y0 + 1, x0 + 1)]
    top = a + (b - a) * fx[None, :]
    bot = c + (d - c) * fx[None, :]
    return top + (bot - top) * fy[:, None]


def paint(rig, colors, seed, W, H, pattern=None):
    """Peinture HD : éclairage, contre-ombrage du ventre, occlusion aux arêtes, bruit organique,
    motifs (rayures, taches, écailles, fourrure), yeux à iris et reflet, narines, bouche, griffes, dents."""
    from pixel import hash_str
    rs = np.random.default_rng(hash_str(str(seed)))
    k = max(1, min(K, 1024 // max(W, H)))  # texture limitée à 1024 px de côté (mémoire des téléphones)
    img = np.zeros((H * k, W * k, 4), dtype=float)
    base = _rgb(colors.get('base', '#888888'))
    roles = {k: _rgb(v) for k, v in colors.items() if isinstance(v, str) and v.startswith('#')}
    belly = roles.get('belly', base * 1.18)
    roles.setdefault('head', base)
    roles.setdefault('snout', roles['head'])
    roles.setdefault('leg', base * 0.85)
    roles.setdefault('claw', np.minimum(roles['leg'] * 0.45, 255) + 20)
    roles.setdefault('tooth', _rgb('#efe6d2'))
    roles.setdefault('horn', _rgb('#d9cdb0'))
    roles.setdefault('accent', base * 0.7)
    roles.setdefault('glow', _rgb('#ffd27a'))
    roles.setdefault('wing', base)
    roles.setdefault('fur', base)
    roles.setdefault('belly', belly)
    pat = roles.get('pattern', base * 0.62)
    eye = roles.get('eye', _rgb('#f2a33a'))
    reptile = pattern in ('scales', 'stripes') or colors.get('pupille') == 'fente'
    shade_face = {'top': 1.13, 'bottom': 0.62, 'east': 0.9, 'west': 0.9, 'north': 1.0, 'south': 0.84}
    for b in rig.bones:
        for c in b['cubes']:
            u0, v0 = c['uv']
            w, h, d = c['_wh']
            role = c['role']
            col = roles.get(role, base)
            organic = role in ('base', 'head', 'snout', 'leg', 'fur', 'belly')
            faces = {'top': (u0 + d, v0, w, d), 'bottom': (u0 + d + w, v0, w, d), 'east': (u0, v0 + d, d, h),
                     'north': (u0 + d, v0 + d, w, h), 'west': (u0 + d + w, v0 + d, d, h), 'south': (u0 + 2 * d + w, v0 + d, w, h)}
            for fname, (fx0, fy0, fw, fh) in faces.items():
                pw, ph = fw * k, fh * k
                if pw <= 0 or ph <= 0 or fx0 * k + pw > W * k or fy0 * k + ph > H * k:
                    continue
                U, V = np.meshgrid((np.arange(pw) + 0.5) / k, (np.arange(ph) + 0.5) / k)
                rgb = np.ones((ph, pw, 3)) * col
                # contre-ombrage : ventre plus clair en bas des flancs
                if organic and role != 'belly' and fname in ('east', 'west', 'north', 'south'):
                    t = np.clip((V / max(fh, 1e-3) - 0.62) / 0.38, 0, 1) ** 1.5
                    rgb = rgb * (1 - t[..., None] * 0.75) + roles['belly'] * (t[..., None] * 0.75)
                if organic and fname == 'bottom':
                    rgb = rgb * 0.35 + roles['belly'] * 0.65
                # éclairage + dégradé vertical
                light = shade_face[fname]
                if fname in ('east', 'west', 'north', 'south'):
                    light = light * (1.08 - 0.16 * V / max(fh, 1e-3))
                light = np.broadcast_to(np.asarray(light, dtype=float), (ph, pw))[..., None]
                rgb = rgb * light
                # motifs
                if organic and role != 'belly':
                    if pattern == 'stripes' and fname != 'bottom':
                        band = np.sin((U * 1.3 + np.sin(V * 0.9 + fx0) * 0.9 + fx0 * 0.37) * np.pi / 2.2)
                        m = np.clip((band - 0.45) * 4, 0, 1)[..., None] * 0.85
                        rgb = rgb * (1 - m) + pat * light * m
                    elif pattern == 'spots':
                        n = max(1, int(fw * fh / 7))
                        for _ in range(n):
                            cx, cy, rad = rs.random() * fw, rs.random() * fh, 0.45 + rs.random() * 0.8
                            dd = np.sqrt((U - cx) ** 2 + ((V - cy) * 1.2) ** 2)
                            m = np.clip((rad - dd) * 3, 0, 1)[..., None] * 0.8
                            rgb = rgb * (1 - m) + pat * light * m
                    elif pattern == 'scales':
                        sc = 1.1
                        su, sv = U / sc, V / sc
                        row = np.floor(sv)
                        su2 = su + (row % 2) * 0.5
                        fu, fv = su2 - np.floor(su2) - 0.5, sv - row
                        rim = np.sqrt(fu ** 2 + (fv - 0.15) ** 2)
                        edge = np.clip((rim - 0.42) * 6, 0, 1) * (fv > 0.35)
                        hi = np.clip(0.45 - rim, 0, 0.45) / 0.45
                        rgb = rgb * (1 - edge[..., None] * 0.18) * (1 + hi[..., None] * 0.12)
                # fourrure : mèches verticales
                if role == 'fur' or (organic and colors.get('fourrure')):
                    streak = _smooth_noise(pw, ph, 1.2, rs) - 0.5
                    grain = np.sin(U * 9 + _smooth_noise(pw, ph, 3, rs) * 6) * 0.5
                    rgb = rgb * (1 + (streak * 0.35 + grain * 0.08)[..., None])
                # bruit organique doux + grain fin
                n1 = _smooth_noise(pw, ph, 2.5 * k / 4 * 4, rs) - 0.5
                n2 = rs.random((ph, pw)) - 0.5
                rgb = rgb * (1 + n1[..., None] * 0.14 + n2[..., None] * (0.07 if organic else 0.04))
                # occlusion douce aux arêtes
                e = np.minimum(np.minimum(U, fw - U), np.minimum(V, fh - V))
                ao = 1 - np.clip(1 - e / 0.55, 0, 1) * 0.22
                rgb = rgb * ao[..., None]
                alpha = np.full((ph, pw), 255.0)
                if role == 'wing':
                    veins = np.abs(np.sin(U * np.pi / 2.4 + V * 0.25)) < 0.12
                    rgb[veins] = rgb[veins] * 0.62
                    alpha[:] = 225
                if role == 'glow':
                    g = 1 + 0.35 * np.clip(1 - np.sqrt((U / max(fw, 1e-3) - 0.5) ** 2 + (V / max(fh, 1e-3) - 0.5) ** 2) * 2, 0, 1)
                    rgb = np.minimum(255, rgb * g[..., None] + 25)
                if role in ('claw', 'horn', 'tooth'):
                    rgb = rgb * (1.12 - 0.3 * (V / max(fh, 1e-3)))[..., None]
                img[fy0 * k: fy0 * k + ph, fx0 * k: fx0 * k + pw, :3] = rgb
                img[fy0 * k: fy0 * k + ph, fx0 * k: fx0 * k + pw, 3] = alpha
            # yeux réalistes (profil : près de l'avant de chaque flanc ; face : en haut)
            if c['eyes']:
                fx0, fy0, fw, fh = faces['east']
                _eye(img, (fx0 + fw - min(1.6, fw * 0.3)) * k, (fy0 + fh * 0.36) * k, min(1.0, fh * 0.2) * k, eye, reptile)
                fx0, fy0, fw, fh = faces['west']
                _eye(img, (fx0 + min(1.6, fw * 0.3)) * k, (fy0 + fh * 0.36) * k, min(1.0, fh * 0.2) * k, eye, reptile)
                fx0, fy0, fw, fh = faces['north']
                has_snout = any(cc['role'] == 'snout' for cc in b['cubes'])
                if fw >= 3 and not has_snout:
                    for ex in (fx0 + fw * 0.22, fx0 + fw * 0.78):
                        _eye(img, ex * k, (fy0 + fh * 0.32) * k, min(0.85, fh * 0.16) * k, eye, reptile)
            if role == 'snout':
                fx0, fy0, fw, fh = faces['north']
                for nx in (fx0 + fw * 0.3, fx0 + fw * 0.7):
                    _dot(img, nx * k, (fy0 + fh * 0.3) * k, max(1.2, k * 0.35), np.array([25, 18, 15]))
                _line(img, (fx0 + 0.3) * k, (fy0 + fh - 0.45) * k, (fx0 + fw - 0.3) * k, np.array([40, 28, 24]))
                for fn in ('east', 'west'):
                    ax, ay, aw, ah = faces[fn]
                    _line(img, ax * k, (ay + ah - 0.45) * k, (ax + aw) * k, np.array([40, 28, 24]))
    out = np.clip(img, 0, 255).astype(np.uint8)
    # palette de 256 couleurs (PNG indexé avec transparence) : 3 à 4 fois plus léger, sans perte visible
    return Image.fromarray(out, 'RGBA').quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)


def _dot(img, x, y, r, col):
    H, W = img.shape[:2]
    for yy in range(int(y - r - 1), int(y + r + 2)):
        for xx in range(int(x - r - 1), int(x + r + 2)):
            if 0 <= xx < W and 0 <= yy < H and (xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2 <= r * r and img[yy, xx, 3] > 0:
                img[yy, xx, :3] = col


def _line(img, x0, y, x1, col):
    H, W = img.shape[:2]
    yy = int(y)
    if 0 <= yy < H:
        for xx in range(int(x0), int(x1)):
            if 0 <= xx < W and img[yy, xx, 3] > 0:
                img[yy, xx, :3] = img[yy, xx, :3] * 0.35 + col * 0.65


def _eye(img, x, y, r, iris, reptile):
    """Œil : contour sombre, iris coloré dégradé, pupille (fente pour les reptiles), reflet."""
    r = max(1.6, r)
    H, W = img.shape[:2]
    for yy in range(int(y - r - 2), int(y + r + 2)):
        for xx in range(int(x - r - 2), int(x + r + 2)):
            if not (0 <= xx < W and 0 <= yy < H) or img[yy, xx, 3] == 0:
                continue
            dx, dy = xx + 0.5 - x, yy + 0.5 - y
            dd = (dx * dx + dy * dy) ** 0.5
            if dd <= r + 0.8:
                if dd > r - 0.2:
                    img[yy, xx, :3] = img[yy, xx, :3] * 0.3
                else:
                    t = dd / r
                    col = iris * (1.15 - 0.45 * t)
                    pupil = (abs(dx) < r * 0.22) if reptile else (dd < r * 0.42)
                    img[yy, xx, :3] = np.array([12, 10, 10]) if pupil else np.minimum(col, 255)
    _dot(img, x - r * 0.35, y - r * 0.35, max(0.7, r * 0.22), np.array([250, 250, 245]))


def geometry(rig, W, H, ident):
    bones = []
    for b in rig.bones:
        jb = {'name': b['name'], 'pivot': b['pivot'], 'cubes': []}
        if b['parent']:
            jb['parent'] = b['parent']
        if b.get('rot'):
            jb['rotation'] = b['rot']
        for c in b['cubes']:
            jc = {'origin': c['origin'], 'size': c['size'], 'uv': c['uv']}
            if c['inflate']:
                jc['inflate'] = c['inflate']
            jb['cubes'].append(jc)
        bones.append(jb)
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
    """Animations articulées : marche (genoux qui plient), cou/queue qui ondulent segment par segment,
    mâchoire, respiration, ailes en 2 temps, nageoires."""
    names = [b['name'] for b in rig.bones]
    legs = [n for n in names if n.startswith('leg') and not n.endswith('b') and n[3:].isdigit()]
    walk = {}
    nl = len(legs)
    for i, n in enumerate(legs):
        if nl == 2:
            ph = 0 if i == 0 else 180
        elif nl == 4:
            ph = 0 if i in (0, 3) else 180
        else:
            ph = (i % 2) * 180 + (i // 2) * 60
        amp = 38 if nl <= 4 else 22
        axis = 0 if nl <= 4 or kind != 'walk' else 1
        rot = [f'math.cos(query.anim_time * 38.17 + {ph}) * {amp}', 0, 0] if axis == 0 else [0, f'math.cos(query.anim_time * 38.17 + {ph}) * {amp}', 0]
        walk[n] = {'rotation': rot}
        if f'{n}b' in names:
            walk[f'{n}b'] = {'rotation': [f'math.max(0, math.sin(query.anim_time * 38.17 + {ph})) * 34', 0, 0]}
    for n in names:
        if n.startswith('arm'):
            walk[n] = {'rotation': ['math.cos(query.anim_time * 38.17) * 18', 0, 0]}
    if 'body' in names and nl:
        walk['body'] = {'position': [0, 'math.abs(math.sin(query.anim_time * 38.17)) * 0.35', 0]}
    out = {'format_version': '1.8.0', 'animations': {}}
    base = f'animation.{ident}'
    out['animations'][f'{base}.walk'] = {'loop': True, 'anim_time_update': 'query.modified_distance_moved', 'bones': walk}
    look = {}
    if 'head' in names:
        look['head'] = {'rotation': ['query.target_x_rotation * 0.55', 'query.target_y_rotation * 0.55', 0]}
    out['animations'][f'{base}.look'] = {'loop': True, 'bones': look}
    idle = {}
    if 'body' in names:
        idle['body'] = {'scale': [1, '1 + math.sin(query.life_time * 100) * 0.012', '1 + math.sin(query.life_time * 100) * 0.008']}
    if 'jaw' in names:
        idle['jaw'] = {'rotation': ['math.max(0, math.sin(query.life_time * 45) - 0.75) * 40', 0, 0]}
    k = 0
    for n in names:
        if n == 'tail' or (n.startswith('tail') and n[4:].isdigit()):
            sway = 14 if kind != 'swim' else 22
            idle[n] = {'rotation': [f'math.sin(query.life_time * 80 - {k * 45}) * 3', f'math.sin(query.life_time * {100 if kind != "swim" else 260} - {k * 50}) * {sway}', 0]}
            k += 1
        if n.startswith('neck'):
            idle[n] = {'rotation': [f'math.sin(query.life_time * 50 - {names.index(n) * 30}) * 3', f'math.sin(query.life_time * 35) * 4', 0]}
    for n in names:
        if n.startswith('wing') and not n.endswith('b'):
            side = -1 if n in ('wing0', 'wing2') else 1
            idle[n] = {'rotation': [0, 0, f'math.sin(query.life_time * 560) * 32 * {side}']}
            if f'{n}b' in names:
                idle[f'{n}b'] = {'rotation': [0, 0, f'math.sin(query.life_time * 560 - 60) * 22 * {side}']}
        if n.startswith('fin'):
            side = -1 if n in ('fin0', 'fin2') else 1
            idle[n] = {'rotation': [0, f'math.sin(query.life_time * 300 + {int(n[3:]) * 40}) * 22 * {side}', f'-18 * {side}']}
        if n.startswith('rod'):
            idle[n] = {'rotation': [0, 'query.life_time * 120', 0],
                       'position': [0, 'math.sin(query.life_time * 200 + ' + n[-1] + ' * 90) * 1.5', 0]}
        if n.startswith('tent'):
            idle[n] = {'rotation': ['math.sin(query.life_time * 300 + ' + n[-1] + ' * 60) * 15', 0, 0]}
    if 'core' in names:
        idle['head'] = {'position': [0, 'math.sin(query.life_time * 150) * 1', 0]}
    out['animations'][f'{base}.idle'] = {'loop': True, 'bones': idle}
    return out
