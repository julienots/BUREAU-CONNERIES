"""Icônes de lancement Mine Vive : bonhomme au feutre (t-shirt rouge) sur papier de cahier."""
import sys, os
from PIL import Image, ImageDraw
res = sys.argv[1]
S = 1024
im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
d.rounded_rectangle([0, 0, S - 1, S - 1], radius=230, fill=(245, 236, 215, 255))
for y in range(180, S, 110): d.line([(0, y), (S, y)], fill=(79, 143, 216, 60), width=8)
d.line([(170, 0), (170, S)], fill=(226, 84, 59, 110), width=10)
INK, W = (51, 49, 59, 255), 34
def line(p): d.line(p, fill=INK, width=W, joint='curve'); [d.ellipse([x - W/2, y - W/2, x + W/2, y + W/2], fill=INK) for x, y in (p[0], p[-1])]
cx = 530
d.rectangle([cx - 120, 440, cx + 120, 700], fill=(226, 84, 59, 255), outline=INK, width=W)
d.ellipse([cx - 125, 150, cx + 125, 395], fill=(255, 255, 255, 255), outline=INK, width=W)
d.ellipse([cx - 62, 240, cx - 26, 280], fill=INK); d.ellipse([cx + 26, 240, cx + 62, 280], fill=INK)
d.arc([cx - 65, 260, cx + 65, 350], 20, 160, fill=INK, width=24)
line([(cx, 395), (cx, 440)])
line([(cx - 120, 470), (cx - 230, 560), (cx - 290, 690)])
line([(cx + 120, 470), (cx + 240, 430), (cx + 300, 300)])
line([(cx - 60, 700), (cx - 95, 880)]); line([(cx + 60, 700), (cx + 110, 870)])
line([(cx - 95, 880), (cx - 170, 885)]); line([(cx + 110, 870), (cx + 185, 860)])
for name, px in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
    os.makedirs(f'{res}/mipmap-{name}', exist_ok=True)
    im.resize((px, px), Image.LANCZOS).save(f'{res}/mipmap-{name}/ic_launcher.png')
im.resize((512, 512), Image.LANCZOS).save(os.path.join(os.path.dirname(res.rstrip('/')), '..', '..', '..', 'icon-512.png'))
print('ok')
