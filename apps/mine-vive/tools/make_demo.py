"""Génère img/demo-taillou.jpg : photo simulée d'un bonhomme dessiné au feutre sur une feuille (lumière inégale, grain)."""
import random, math, sys
from PIL import Image, ImageDraw, ImageFilter
random.seed(7)
W, H = 1200, 1600
out = sys.argv[1]
paper = Image.new('RGB', (W, H), (238, 232, 218))
px = paper.load()
for y in range(0, H, 2):
    for x in range(0, W, 2):
        l = 1.0 - 0.18 * ((x / W) * 0.7 + (y / H) * 0.5) + random.uniform(-0.02, 0.02)
        c = tuple(int(v * l) for v in (240, 234, 220))
        for dy in (0, 1):
            for dx in (0, 1):
                if x + dx < W and y + dy < H: px[x + dx, y + dy] = c
d = ImageDraw.Draw(paper)
for y in range(140, H, 64):
    d.line([(0, y), (W, y)], fill=(196, 210, 228), width=2)
ink = Image.new('L', (W, H), 0); di = ImageDraw.Draw(ink)
col = Image.new('RGBA', (W, H), (0, 0, 0, 0)); dc = ImageDraw.Draw(col)
def wob(pts, n=3):
    return [(x + random.uniform(-n, n), y + random.uniform(-n, n)) for x, y in pts]
def stroke(pts, w=13):
    pts = wob(pts)
    di.line(pts, fill=255, width=w, joint='curve')
    for p in (pts[0], pts[-1]): di.ellipse([p[0]-w/2, p[1]-w/2, p[0]+w/2, p[1]+w/2], fill=255)
def ellipse(cx, cy, rx, ry, w=13):
    stroke([(cx + rx * math.cos(a / 40 * 2 * math.pi), cy + ry * math.sin(a / 40 * 2 * math.pi)) for a in range(41)], w)
cx = 600
# coloriage (crayon) : t-shirt rouge, short bleu, cheveux
def scribble(box, color):
    x0, y0, x1, y1 = box
    for i in range(int((y1 - y0) / 7)):
        y = y0 + i * 7
        dc.line([(x0 + random.uniform(0, 8), y), (x1 - random.uniform(0, 8), y + random.uniform(-4, 4))], fill=color, width=9)
scribble((cx - 120, 600, cx + 120, 900), (220, 70, 50, 200))
scribble((cx - 118, 900, cx + 118, 990), (60, 110, 200, 200))
# tête
ellipse(cx, 420, 150, 140)
di.ellipse([cx - 62, 380, cx - 36, 410], fill=255); di.ellipse([cx + 36, 380, cx + 62, 410], fill=255)
stroke([(cx - 60 + i * 6, 470 + 28 * math.sin(i / 20 * math.pi)) for i in range(21)], 10)
for i in range(9):
    a = math.pi * (1.1 + i * 0.1)
    stroke([(cx + 150 * math.cos(a), 420 + 140 * math.sin(a)), (cx + 185 * math.cos(a), 420 + 175 * math.sin(a))], 10)
# corps
stroke([(cx - 120, 600), (cx + 120, 600), (cx + 120, 990), (cx - 120, 990), (cx - 120, 600)])
stroke([(cx - 30, 560), (cx - 30, 600)]); stroke([(cx + 30, 560), (cx + 30, 600)])
# bras
stroke([(cx - 120, 630), (cx - 260, 720), (cx - 330, 860)], 15)
stroke([(cx + 120, 630), (cx + 260, 700), (cx + 360, 610)], 15)
ellipse(cx - 340, 890, 34, 34); ellipse(cx + 380, 585, 34, 34)
# jambes
stroke([(cx - 70, 990), (cx - 110, 1160), (cx - 120, 1320)], 15)
stroke([(cx + 70, 990), (cx + 115, 1160), (cx + 130, 1320)], 15)
stroke([(cx - 120, 1320), (cx - 200, 1330), (cx - 190, 1360), (cx - 110, 1355)], 13)
stroke([(cx + 130, 1320), (cx + 210, 1330), (cx + 200, 1362), (cx + 120, 1355)], 13)
ink = ink.filter(ImageFilter.GaussianBlur(1.2))
paper.paste(Image.alpha_composite(paper.convert('RGBA'), col).convert('RGB'))
dark = Image.new('RGB', (W, H), (34, 32, 44))
paper = Image.composite(dark, paper, ink)
# ombre douce de la main du photographe
sh = Image.new('L', (W, H), 0); ImageDraw.Draw(sh).ellipse([-300, 1100, 500, 1900], fill=70)
paper = Image.composite(Image.new('RGB', (W, H), (90, 85, 75)), paper, sh.filter(ImageFilter.GaussianBlur(120)))
paper = paper.filter(ImageFilter.GaussianBlur(0.8))
paper.save(out, quality=86)
print('ok', out)
