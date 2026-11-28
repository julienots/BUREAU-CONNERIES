from PIL import Image, ImageDraw, ImageFont
def font(sz):
    f = ImageFont.truetype('fonts/Nunito.ttf', sz)
    f.set_variation_by_axes([1000])
    return f
F = font(100)
_w = ImageDraw.Draw(Image.new('RGBA', (1, 1))).textlength('SuperEssence.', font=F)
F = font(int(100 * 950 / _w))
WHITE, YEL, SH = (254, 254, 254, 255), (252, 204, 36, 255), (58, 58, 64, 255)
def render(word=True, dot=True):
    W, H = 1021, 216
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    parts = [('Super', WHITE), ('Essence', YEL), ('.', YEL)]
    total = sum(d.textlength(t, font=F) for t, _ in parts)
    bb = d.textbbox((0, 0), 'SuperEssence.', font=F)
    x0 = (W - total - 10) / 2; y = (H - (bb[3] - bb[1]) - 10) / 2 - bb[1]
    for off, shadow in ((10, True), (0, False)):
        x = x0
        for i, (t, c) in enumerate(parts):
            show = (i < 2 and word) or (i == 2 and dot)
            if show:
                d.text((x + off, y + off), t, font=F, fill=SH if shadow else c)
            x += d.textlength(t, font=F)
    return img
render().save('super-essence-logo.png')
render(True, False).save('super-essence-mot.png')
render(False, True).save('super-essence-point.png')
bg = Image.new('RGBA', (1021, 216), (0, 0, 0, 255)); bg.alpha_composite(render()); bg.save('logo-sur-noir.png')
