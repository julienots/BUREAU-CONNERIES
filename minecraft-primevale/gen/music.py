"""Musiques « chill » originales de Primévale, entièrement synthétisées (aucun échantillon externe).

Usage : python3 gen/music.py      (numpy + ffmpeg avec libvorbis)
Sortie : assets/music/*.ogg  (copiées dans le pack de ressources par build.py)
"""
import os
import subprocess
import tempfile
import wave

import numpy as np

SR = 32000
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'music')

NOTE = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}
QUAL = {'maj7': [0, 4, 7, 11], 'm7': [0, 3, 7, 10], 'm9': [0, 3, 7, 10, 14], '6': [0, 4, 7, 9], '7': [0, 4, 7, 10],
        'maj9': [0, 4, 7, 11, 14], 'add9': [0, 4, 7, 14], 'sus2': [0, 2, 7, 12]}


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def chord(name, octave=4):
    root = name[0] + (name[1] if len(name) > 1 and name[1] in '#b' else '')
    q = name[len(root):] or 'maj7'
    base = 12 * (octave + 1) + NOTE[root]
    return base, [base + i for i in QUAL[q]]


def env(n, a, r, sustain=1.0):
    e = np.ones(n) * sustain
    na, nr = max(1, int(a * SR)), max(1, int(r * SR))
    e[:min(na, n)] = np.linspace(0, sustain, min(na, n))
    if nr < n:
        e[-nr:] *= np.linspace(1, 0, nr)
    return e


def osc_pad(f, n, rng):
    t = np.arange(n) / SR
    s = np.zeros(n)
    for det in (-0.07, 0.0, 0.06):
        ff = f * 2 ** (det / 12)
        ph = rng.uniform(0, 2 * np.pi)
        for h in range(1, 7):
            s += np.sin(2 * np.pi * ff * h * t + ph * h) / h ** 1.6
    return s / 6


def epiano(f, n):
    t = np.arange(n) / SR
    d = np.exp(-t * 1.6)
    s = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 3) + 0.12 * np.sin(2 * np.pi * f * 3.5 * t) * np.exp(-t * 8)
    return s * d * (1 + 0.15 * np.sin(2 * np.pi * 4.5 * t))


def pluck(f, n):
    t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 14)) * np.exp(-t * 5)


def lead(f, n):
    t = np.arange(n) / SR
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5 * t)
    ph = 2 * np.pi * f * np.cumsum(vib) / SR
    tri = 2 / np.pi * np.arcsin(np.sin(ph))
    return (0.7 * np.sin(ph) + 0.3 * tri) * env(n, 0.04, 0.25)


def add(buf, sig, start, gain=1.0, pan=0.0):
    i = int(start * SR)
    if i >= buf.shape[1]:
        return
    sig = sig[: buf.shape[1] - i]
    buf[0, i:i + len(sig)] += sig * gain * (1 - max(0, pan))
    buf[1, i:i + len(sig)] += sig * gain * (1 + min(0, pan))


def echo(x, delay, fb, n=4):
    out = x.copy()
    d = int(delay * SR)
    for k in range(1, n + 1):
        out[..., d * k:] += x[..., : x.shape[-1] - d * k] * fb ** k
    return out


def reverb(x):
    out = x.copy()
    for d, g in ((0.031, 0.5), (0.047, 0.42), (0.071, 0.35), (0.113, 0.28), (0.173, 0.2), (0.251, 0.14)):
        n = int(d * SR)
        out[0, n:] += x[1, :-n] * g
        out[1, n:] += x[0, :-n] * g
    return out


def lowpass(x, k=0.25):
    """Filtre passe-bas doux (moyenne glissante pondérée)."""
    w = int(max(1, 1 / k))
    ker = np.ones(w) / w
    return np.array([np.convolve(ch, ker, mode='same') for ch in x])


def track(seed, prog, bpm, bars, scale, drums=True, inst='epiano', rain=False, swing=0.12):
    rng = np.random.default_rng(seed)
    beat = 60 / bpm
    bar = beat * 4
    total = bars * bar + 6
    N = int(total * SR)
    pad = np.zeros((2, N)); keys = np.zeros((2, N)); bass = np.zeros((2, N)); drum = np.zeros((2, N)); mel = np.zeros((2, N))
    for b in range(bars):
        name = prog[b % len(prog)]
        root, notes = chord(name, 3)
        t0 = b * bar
        # nappe (entre et sort en douceur)
        n = int(bar * 1.15 * SR)
        for k, m in enumerate(notes):
            add(pad, osc_pad(hz(m + 12), n, rng) * env(n, 0.8, 0.9), t0, 0.07, pan=(k - 1.5) * 0.25)
        # accords au piano électrique / pluck (à partir de la mesure 4)
        if b >= 4 and b < bars - 4:
            pattern = [0, 1.5, 2.5] if inst == 'epiano' else [0, 0.75, 1.5, 2.25, 3, 3.5]
            for p in pattern:
                sw = swing * beat if (p % 1) == 0.5 else 0
                for m in notes[:4]:
                    nn = int(beat * 2.2 * SR)
                    s = epiano(hz(m + 12), nn) if inst == 'epiano' else pluck(hz(m + 24), nn)
                    add(keys, s, t0 + p * beat + sw + rng.uniform(0, 0.012), 0.05, pan=rng.uniform(-0.3, 0.3))
        # basse
        if b >= 8 and b < bars - 2:
            for p in (0, 2.5):
                nn = int(beat * 1.6 * SR)
                t = np.arange(nn) / SR
                f = hz(root - 12)
                s = np.sin(2 * np.pi * f * t) * env(nn, 0.01, 0.3) * np.exp(-t * 0.8)
                add(bass, s, t0 + p * beat, 0.32)
        # batterie lo-fi douce
        if drums and 8 <= b < bars - 4:
            for p in range(8):
                tt = t0 + p * beat / 2 + (swing * beat if p % 2 else 0)
                if p in (0, 5):
                    nn = int(0.35 * SR); t = np.arange(nn) / SR
                    f = 110 * np.exp(-t * 18) + 45
                    add(drum, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9), tt, 0.45)
                if p in (2, 6):
                    nn = int(0.2 * SR); t = np.arange(nn) / SR
                    s = rng.uniform(-1, 1, nn) * np.exp(-t * 22) * 0.6 + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * 0.4
                    add(drum, s, tt, 0.11)
                nn = int(0.05 * SR)
                add(drum, rng.uniform(-1, 1, nn) * np.exp(-np.arange(nn) / SR * 90), tt, 0.018 if p % 2 else 0.028, pan=0.3)
        # mélodie (gamme pentatonique, petite marche aléatoire)
        if 12 <= b < bars - 8 and (b // 4) % 2 == 1:
            deg = rng.integers(0, len(scale))
            for p in sorted(rng.choice(np.arange(0, 4, 0.5), size=rng.integers(2, 5), replace=False)):
                deg = int(np.clip(deg + rng.integers(-2, 3), 0, len(scale) - 1))
                nn = int(beat * rng.choice([0.5, 1, 1.5]) * SR)
                add(mel, lead(hz(scale[deg]), nn), t0 + p * beat, 0.07, pan=0.15)
    mix = pad + lowpass(keys, 0.34) + bass + lowpass(lowpass(drum, 0.2), 0.25) + lowpass(echo(mel, beat * 0.75, 0.35), 0.5)
    mix = reverb(mix)
    # vinyle, pluie
    hiss = np.cumsum(rng.uniform(-1, 1, N)) ; hiss = hiss - np.convolve(hiss, np.ones(400) / 400, mode='same')
    mix += hiss / (np.abs(hiss).max() + 1e-9) * 0.006
    clicks = np.zeros(N); idx = rng.integers(0, N, int(total * 3)); clicks[idx] = rng.uniform(-1, 1, len(idx)) * 0.03
    clicks = np.convolve(clicks, np.ones(3) / 3, mode='same')
    mix += clicks
    if rain:
        r = rng.uniform(-1, 1, (2, N)); r = r - np.array([np.convolve(c, np.ones(6) / 6, mode='same') for c in r])
        mix += r * 0.02 * (1 + 0.3 * np.sin(np.arange(N) / SR * 0.2))
    # fondus d'entrée / sortie, normalisation douce
    fade = np.ones(N); fi, fo = int(4 * SR), int(6 * SR)
    fade[:fi] = np.linspace(0, 1, fi); fade[-fo:] = np.linspace(1, 0, fo)
    mix *= fade
    mix = np.tanh(mix / (np.abs(mix).max() + 1e-9) * 1.4) * 0.8
    return mix


def save_ogg(mix, name):
    os.makedirs(OUT, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f:
        tmp = f.name
    data = (np.clip(mix.T, -1, 1) * 32767).astype('<i2')
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(data.tobytes())
    out = os.path.join(OUT, name + '.ogg')
    subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'libvorbis', '-q:a', '3', out])
    os.remove(tmp)
    print(name, round(mix.shape[1] / SR), 's', os.path.getsize(out) // 1024, 'Ko')


def pent(root_midi, mode='maj'):
    steps = [0, 2, 4, 7, 9] if mode == 'maj' else [0, 3, 5, 7, 10]
    return [root_midi + s + 12 * o for o in (0, 1) for s in steps]


TRACKS = [
    # nom du fichier, titre, graine, progression, tempo, mesures, gamme, options
    ('ambre_crepuscule', 'Ambre au crépuscule', 11, ['Dmaj9', 'Bm7', 'Gmaj7', 'A6'], 74, 44, pent(74), dict()),
    ('fougeres_pluie', 'Fougères sous la pluie', 22, ['Am9', 'Fmaj7', 'Cadd9', 'Em7'], 70, 40, pent(69, 'min'), dict(rain=True)),
    ('jardin_geants', 'Le Jardin des Géants', 33, ['Fmaj7', 'Em7', 'Dm7', 'Cmaj7'], 82, 48, pent(72), dict(inst='pluck', swing=0.08)),
    ('nuit_aurore', "Nuit d'aurore", 44, ['Ebmaj7', 'Cm9', 'Abmaj7', 'Bbsus2'], 64, 36, pent(75), dict(drums=False)),
]

if __name__ == '__main__':
    for fid, title, seed, prog, bpm, bars, scale, opt in TRACKS:
        save_ogg(track(seed, prog, bpm, bars, scale, **opt), fid)
