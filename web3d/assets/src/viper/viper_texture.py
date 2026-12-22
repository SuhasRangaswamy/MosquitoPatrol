"""Paints the AH-1Z skin atlas (colour + height) used by build_viper.py.

    python viper_texture.py OUTDIR      (needs Pillow and numpy)

Real metres are projected straight on to the skin: row 1 is the left side (nose left), row 2 the right
side (nose right), row 3 the view from above. build_viper.py assigns matching UVs.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = sys.argv[1]
PPM = 400                      # pixels per metre
X0, X1 = -9.9, 5.1             # fore-aft range
ZH, YH = 3.9, 2.4              # side height, half width of the top view
W = int((X1 - X0) * PPM)
HS, HT = int(ZH * PPM), int(2 * YH * PPM)
H = 2 * HS + HT
rng = np.random.RandomState(7)

LIGHT, TOPC = (132, 137, 139), (113, 120, 124)
MARK, DARK, LINE = (88, 98, 107), (20, 21, 22), (92, 98, 102)


def noise(w, h, cell):
    a = rng.rand(h // cell + 3, w // cell + 3) * 255
    im = Image.fromarray(a.astype('uint8')).resize((w + 2 * cell, h + 2 * cell), Image.BICUBIC)
    return np.asarray(im.crop((cell, cell, cell + w, cell + h))).astype(float) / 255 - .5


def font(px, name='arialbd.ttf'):
    return ImageFont.truetype('C:/Windows/Fonts/' + name, px)


def rrect(d, b, r, fill, outline=None, width=0):
    def shape(b, r, c):
        x0, y0, x1, y1 = b
        r = min(r, (x1 - x0) / 2, (y1 - y0) / 2)
        d.rectangle([x0 + r, y0, x1 - r, y1], fill=c)
        d.rectangle([x0, y0 + r, x1, y1 - r], fill=c)
        for cx in (x0 + r, x1 - r):
            for cy in (y0 + r, y1 - r):
                d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=c)
    shape(b, r, outline or fill)
    if outline:
        shape([b[0] + width, b[1] + width, b[2] - width, b[3] - width], r - width, fill)


class View:
    def __init__(self, kind):
        self.kind, self.w, self.h = kind, W, HT if kind == 'top' else HS
        base = np.zeros((self.h, W, 3)) + (TOPC if kind == 'top' else LIGHT)
        if kind != 'top':      # darker upper surfaces fade into the light sides
            z = ZH - np.arange(self.h) / PPM
            f = np.clip((z - 2.62) / .25, 0, 1)[:, None, None]
            base = base * (1 - f) + np.array(TOPC) * f
        n = 17 * noise(W, self.h, 330) + 14 * noise(W, self.h, 90) + 9 * noise(W, self.h, 24) + 3 * noise(W, self.h, 5)
        streak = noise(W, self.h // 8, 6)
        streak = np.asarray(Image.fromarray(((streak + .5) * 255).astype('uint8')).resize((W, self.h), Image.BICUBIC)).astype(float) / 255 - .5
        self.col = Image.fromarray(np.clip(base + (n + 5 * streak)[:, :, None], 0, 255).astype('uint8'))
        self.hgt = Image.new('L', (W, self.h), 200)
        self.dc, self.dh = ImageDraw.Draw(self.col), ImageDraw.Draw(self.hgt)

    def p(self, x, v):
        u = (x - X0) if self.kind == 'right' else (X1 - x)
        return u * PPM, (YH - v if self.kind == 'top' else ZH - v) * PPM

    def line(self, pts, rivets=True, w=3):
        q = [self.p(*a) for a in pts]
        self.dc.line(q, fill=LINE, width=w)
        self.dh.line(q, fill=90, width=w + 1)
        if rivets:
            for (ax, ay), (bx, by) in zip(q, q[1:]):
                L = np.hypot(bx - ax, by - ay)
                if L < 30:
                    continue
                nx, ny = -(by - ay) / L * 9, (bx - ax) / L * 9
                for t in np.arange(10, L - 5, 19):
                    cx, cy = ax + (bx - ax) * t / L + nx, ay + (by - ay) * t / L + ny
                    self.dc.ellipse([cx - 2, cy - 2, cx + 2, cy + 2], fill=(108, 114, 118))
                    self.dh.ellipse([cx - 2, cy - 2, cx + 2, cy + 2], fill=250)

    def rect(self, xa, xb, za, zb, **k):
        self.line([(xa, za), (xb, za), (xb, zb), (xa, zb), (xa, za)], **k)

    def fill(self, xa, xb, za, zb, c=DARK, r=10, frame=True):
        (a, b), (d, e) = self.p(xa, za), self.p(xb, zb)
        bx = [min(a, d), min(b, e), max(a, d), max(b, e)]
        if frame:
            f = [bx[0] - 12, bx[1] - 12, bx[2] + 12, bx[3] + 12]
            rrect(self.dc, f, r + 8, fill=(146, 151, 153), outline=LINE, width=3)
            rrect(self.dh, f, r + 8, fill=250)
        rrect(self.dc, bx, r, fill=c)
        rrect(self.dh, bx, r, fill=20)

    def text(self, s, x, z, h, c=MARK, rot=0, name='arialbd.ttf'):
        f = font(int(h * PPM * 1.38), name)
        x0, y0, x1, y1 = f.getbbox(s)
        im = Image.new('L', (x1 - x0 + 8, y1 - y0 + 8), 0)
        ImageDraw.Draw(im).text((4 - x0, 4 - y0), s, font=f, fill=225)
        if rot:
            im = im.rotate(rot if self.kind == 'left' else -rot, expand=True)
        u, v = self.p(x, z)
        self.col.paste(Image.new('RGB', im.size, c), (int(u - im.width / 2), int(v - im.height / 2)), im)

    def star(self, x, z, r):
        u, v = self.p(x, z)
        R = r * PPM
        bg = (150, 157, 161)
        self.dc.rectangle([u - 2 * R, v - .30 * R, u + 2 * R, v + .30 * R], fill=MARK)
        self.dc.rectangle([u - 1.9 * R, v - .17 * R, u + 1.9 * R, v + .17 * R], fill=bg)
        self.dc.rectangle([u - 1.9 * R, v - .05 * R, u + 1.9 * R, v + .05 * R], fill=MARK)
        self.dc.ellipse([u - R * 1.06, v - R * 1.06, u + R * 1.06, v + R * 1.06], fill=bg)
        self.dc.ellipse([u - R, v - R, u + R, v + R], fill=MARK)
        pts = []
        for i in range(10):
            a, q = -np.pi / 2 + i * np.pi / 5, R * (.97 if i % 2 == 0 else .37)
            pts.append((u + q * np.cos(a), v + q * np.sin(a)))
        self.dc.polygon(pts, fill=bg)


def bx(x):                     # the tail boom is 4.8% shorter than the line drawing (see build_viper.py)
    return x if x > -3 else -3 + (x + 3) * .952


def side(kind):
    v = View(kind)
    # nose and forward fuselage
    v.line([(4.5, 1.33), (.95, 1.33)])
    v.line([(4.12, 1.93), (4.05, 1.33), (3.95, .95)])
    v.line([(3.2, 1.33), (3.15, 1.62), (2.55, 1.72)])
    v.line([(3.5, 1.33), (3.3, .9)])
    v.rect(1.80, 3.02, .60, 1.16)
    v.line([(3.04, .5), (3.04, .95)])
    v.fill(2.05, 2.65, 1.215, 1.26, (160, 163, 158), 4, False)
    for x in (2.7, 2.1):
        v.fill(x - .015, x + .015, .98, 1.09, (70, 75, 78), 2, False)
    v.text('40', 1.14, 1.485, .15)
    v.fill(1.27, 1.55, .93, 1.15, DARK, 14)
    for z in (.96, 1.04, 1.12):
        u, w = v.p(1.17, z)
        v.dc.ellipse([u - 8, w - 8, u + 8, w + 8], fill=(40, 42, 44))
    # cabin side behind the canopy
    v.line([(1.12, 1.62), (1.12, 2.15)])
    v.line([(3.8, 1.60), (2.7, 1.80), (1.3, 2.04), (1.0, 2.36), (1.0, 2.70)])
    v.line([(.42, 1.86), (.42, 2.70)])
    v.star(1.30 if kind == 'right' else 1.2, 1.80, .115)
    a = [v.p(x, z) for x, z in ((.9, 2.30), (.2, 2.45), (.2, 2.15))]
    v.dc.polygon(a, fill=(98, 107, 114))
    v.text('JET INTAKE', .42, 2.30, .035, (150, 157, 160))
    v.text('DANGER', .42, 2.37, .035, (150, 157, 160))
    if kind == 'left':
        for x in (.88, .66):
            v.fill(x - .06, x + .06, 2.02, 2.12, DARK, 18)
    # doghouse
    v.line([(-.08, 2.72), (-.08, 3.58)])
    v.line([(-.08, 3.23), (-1.15, 3.21)])
    v.rect(.15, .45, 2.95, 3.2)
    v.rect(-.35, -.72, 2.88, 3.13)
    v.fill(-.98, -1.24, 2.83, 3.10, DARK, 6)
    v.rect(-1.5, -1.95, 2.8, 3.08)
    # engine nacelle
    for x in (-.28, -.93, -2.35):
        v.line([(x, 1.82), (x, 2.73)])
    v.line([(-.93, 1.95), (-2.35, 1.95)])
    v.rect(-.42, -.68, 2.1, 2.55)
    v.rect(-1.7, -1.4, 2.05, 2.2, rivets=False)
    for x in (-1.0, -1.2, -2.0, -2.2):
        v.fill(x - .05, x + .05, 2.52, 2.54, (70, 75, 78), 1, False)
        v.fill(x - .05, x + .05, 2.02, 2.04, (70, 75, 78), 1, False)
    v.fill(-2.72, -2.60, 2.22, 2.36, (72, 78, 82), 2, False)
    # centre fuselage
    v.line([(.95, .72), (-2.6, .74)])
    v.line([(-1.2, .6), (-1.2, 1.80)])
    v.line([(-1.75, .62), (-1.75, 1.78)])
    v.line([(-2.58, .7), (-2.58, 1.75)])
    v.fill(-1.44, -1.57, 1.10, 1.58, DARK, 24)
    if kind == 'right':
        u, w = v.p(-.98, 1.5)
        v.dc.ellipse([u - 36, w - 36, u + 36, w + 36], outline=(110, 74, 70), width=8)
    a, b = v.p(-2.20, 1.19)
    for s in (-1, 1):          # split oval cooling louvres
        c = a + s * 50
        v.dc.ellipse([c - 44, b - 90, c + 44, b + 90], fill=(48, 51, 53), outline=(146, 151, 153), width=7)
        v.dh.ellipse([c - 44, b - 90, c + 44, b + 90], fill=60)
        for k in range(-80, 90, 14):
            hw = 38 * np.sqrt(max(0, 1 - (k / 90) ** 2))
            v.dc.line([c - hw, b + k, c + hw, b + k], fill=(96, 102, 106), width=5)
    v.dc.rectangle([a - 9, b - 95, a + 9, b + 95], fill=LIGHT)
    # tail boom
    v.fill(-2.88, -3.08, 1.24, 1.44, DARK, 8)
    v.rect(-3.3, -3.9, 1.22, 1.54)
    v.line([(-2.6, 1.70), (bx(-8.6), 1.70)])
    for x in (-4.1, -5.9, -7.0):
        v.line([(bx(x), .8), (bx(x), 1.70)])
    v.text('MARINES', -4.95, 1.38, .235)
    v.text('DANGER', -6.3, 1.45, .05)
    v.text('KEEP AWAY', -6.3, 1.37, .05)
    # fin
    v.line([(bx(-7.9), 1.80), (bx(-8.95), 1.52)])
    v.line([(-7.95, 1.87), (-8.75, 2.66)])
    v.text('MV', -8.22, 2.06, .17, rot=-22)
    v.text('168400', -8.16, 1.84, .085, rot=-22)
    for z in (2.25, 2.45):
        v.fill(-8.62 - (z - 2.45) * .5, -8.55 - (z - 2.45) * .5, z, z + .10, (45, 48, 50), 2, False)
    return v


def top():
    v = View('top')
    for s in (1, -1):
        v.line([(.55, s * .9), (.45, s * 2.02)])
        v.line([(-.15, s * .9), (-.08, s * 2.02)])
        v.line([(.95, s * 1.45), (-.35, s * 1.45)])
        v.line([(bx(-7.05), s * .3), (bx(-7.2), s * 1.5)])
        v.line([(bx(-7.6), s * .3), (bx(-7.6), s * 1.5)])
        for x in (-.28, -.93, -2.35):
            v.line([(x, s * .3), (x, s * 1.0)])
        v.line([(4.5, s * .22), (4.1, s * .26)])
    v.line([(4.42, -.4), (4.42, .4)])
    for x in (-3.6, -4.6, -5.6, -6.6):
        v.line([(x, -.1), (x, .1)], rivets=False)
    return v


views = [side('left'), side('right'), top()]
col, hgt = Image.new('RGB', (W, H)), Image.new('L', (W, H))
for v, y in zip(views, (0, HS, 2 * HS)):
    col.paste(v.col, (0, y))
    hgt.paste(v.hgt, (0, y))
col.save(OUT + '/viper_skin.jpg', quality=90)
hgt.filter(ImageFilter.GaussianBlur(1)).save(OUT + '/viper_height.jpg', quality=88)
print(W, H)
