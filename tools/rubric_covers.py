# Генерує фірмові обкладинки рубрик: public/img/rubric/<key>.jpg (1200x675).
import math, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

S = 2  # суперсемплінг
W, H = 1200 * S, 675 * S
RED = (227, 6, 19); BLACK = (11, 11, 11); WHITE = (255, 255, 255)
MONT = '/usr/share/fonts/truetype/google-fonts/ofl/montserrat/Montserrat-Italic[wght].ttf'
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'img', 'rubric')
os.makedirs(OUT, exist_ok=True)

def font(size, w=900):
    f = ImageFont.truetype(MONT, size * S)
    try: f.set_variation_by_axes([w])
    except Exception: pass
    return f

def base():
    im = Image.new('RGB', (W, H), BLACK)
    glow = Image.new('L', (W, H), 0)
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W * 0.25, -H * 0.4, W * 1.05, H * 0.9], fill=110)
    glow = glow.filter(ImageFilter.GaussianBlur(160 * S))
    im.paste(Image.new('RGB', (W, H), (120, 0, 8)), (0, 0), glow)
    d = ImageDraw.Draw(im)
    for i in range(-4, 14):  # тонкі діагональні лінії
        x = i * 130 * S
        d.line([(x, H), (x + H * 0.6, 0)], fill=(28, 28, 28), width=2 * S)
    d.rectangle([0, H - 14 * S, W, H], fill=RED)
    return im, d

def c(x, y): return (x * S, y * S)

def icon(d, key, cx, cy):
    r = 120
    if key == 'tryvogy':  # трикутник-попередження
        pts = [c(cx, cy - r), c(cx + r * 1.1, cy + r * 0.85), c(cx - r * 1.1, cy + r * 0.85)]
        d.polygon(pts, fill=RED)
        d.rounded_rectangle([*c(cx - 13, cy - 50), *c(cx + 13, cy + 35)], radius=10 * S, fill=WHITE)
        d.ellipse([*c(cx - 15, cy + 50), *c(cx + 15, cy + 80)], fill=WHITE)
    elif key == 'dtp':  # дорога в перспективі
        d.polygon([c(cx - 40, cy - r), c(cx + 40, cy - r), c(cx + 150, cy + r), c(cx - 150, cy + r)], fill=(50, 50, 50))
        for t in [(-110, -80), (-50, -5), (20, 80)]:
            y0, y1 = cy + t[0], cy + t[1]
            w0, w1 = 6 + (y0 - cy + r) * 0.05, 6 + (y1 - cy + r) * 0.05
            d.polygon([c(cx - w0, y0), c(cx + w0, y0), c(cx + w1, y1), c(cx - w1, y1)], fill=WHITE)
        d.polygon([c(cx - 160, cy + r), c(cx - 150, cy + r), c(cx - 40, cy - r), c(cx - 44, cy - r)], fill=RED)
        d.polygon([c(cx + 160, cy + r), c(cx + 150, cy + r), c(cx + 40, cy - r), c(cx + 44, cy - r)], fill=RED)
    elif key == 'kryminal':  # поліцейська мигалка
        d.rounded_rectangle([*c(cx - 120, cy + 70), *c(cx + 120, cy + 115)], radius=10 * S, fill=(70, 70, 70))
        d.pieslice([*c(cx - 85, cy - 75), *c(cx + 85, cy + 165)], 180, 360, fill=RED)
        d.rectangle([*c(cx - 85, cy + 44), *c(cx + 85, cy + 72)], fill=RED)
        d.ellipse([*c(cx - 45, cy - 30), *c(cx - 10, cy + 5)], fill=(255, 120, 120))
        for ang in (-150, -120, -90, -60, -30):
            a = math.radians(ang)
            x0, y0 = cx + math.cos(a) * 112, cy + 45 + math.sin(a) * 112
            x1, y1 = cx + math.cos(a) * 160, cy + 45 + math.sin(a) * 160
            d.line([c(x0, y0), c(x1, y1)], fill=WHITE, width=12 * S)
    elif key == 'vidkliuchennia':  # блискавка
        pts = [(30, -130), (-70, 15), (-5, 15), (-35, 135), (75, -20), (8, -20), (45, -130)]
        d.polygon([c(cx + x, cy + y) for x, y in pts], fill=RED)
    elif key == 'misto':  # силует міста
        blds = [(-150, 40, -95), (-95, -20, -45), (-45, -95, 15), (15, -40, 70), (70, 10, 150)]
        for x0, top, x1 in blds:
            d.rectangle([*c(cx + x0, cy + top), *c(cx + x1 - 6, cy + r)], fill=(60, 60, 60) if x0 != -45 else RED)
        for x0, top, x1 in blds:
            for wx in range(x0 + 12, x1 - 18, 22):
                for wy in range(top + 15, r - 10, 30):
                    d.rectangle([*c(cx + wx, cy + wy), *c(cx + wx + 9, cy + wy + 13)], fill=(255, 214, 120) if (wx + wy) % 3 else (90, 90, 90))
    elif key == 'podii':  # календар
        d.rounded_rectangle([*c(cx - 125, cy - 95), *c(cx + 125, cy + 120)], radius=18 * S, fill=WHITE)
        d.rounded_rectangle([*c(cx - 125, cy - 95), *c(cx + 125, cy - 35)], radius=18 * S, fill=RED)
        d.rectangle([*c(cx - 125, cy - 55), *c(cx + 125, cy - 35)], fill=RED)
        for x in (-70, 70):
            d.rounded_rectangle([*c(cx + x - 9, cy - 125), *c(cx + x + 9, cy - 70)], radius=8 * S, fill=(60, 60, 60))
        for row in range(3):
            for col in range(5):
                x0 = cx - 100 + col * 42; y0 = cy - 20 + row * 44
                fill = RED if (row, col) == (1, 3) else (210, 210, 210)
                d.rounded_rectangle([*c(x0, y0), *c(x0 + 30, y0 + 30)], radius=5 * S, fill=fill)
    elif key == 'sport':  # м'яч і кубок
        d.ellipse([*c(cx - 150, cy - 110), *c(cx + 30, cy + 70)], fill=WHITE)
        d.ellipse([*c(cx - 150, cy - 110), *c(cx + 30, cy + 70)], outline=(40, 40, 40), width=6)
        d.polygon([c(cx - 60, cy - 55), c(cx - 25, cy - 30), c(cx - 38, cy + 10), c(cx - 82, cy + 10), c(cx - 95, cy - 30)], fill=(40, 40, 40))
        for a, b2 in [((cx - 60, cy - 55), (cx - 60, cy - 108)), ((cx - 25, cy - 30), (cx + 25, cy - 45)), ((cx - 38, cy + 10), (cx - 8, cy + 55)), ((cx - 82, cy + 10), (cx - 112, cy + 55)), ((cx - 95, cy - 30), (cx - 145, cy - 45))]:
            d.line([c(*a), c(*b2)], fill=(40, 40, 40), width=6)
        d.rectangle([*c(cx + 95, cy - 100), *c(cx + 205, cy - 20)], fill=RED)
        d.pieslice([*c(cx + 95, cy - 80), *c(cx + 205, cy + 10)], 0, 180, fill=RED)
        d.rectangle([*c(cx + 140, cy + 5), *c(cx + 160, cy + 45)], fill=RED)
        d.rectangle([*c(cx + 115, cy + 45), *c(cx + 185, cy + 65)], fill=RED)
    elif key == 'oblast':  # пагорби й мітка на мапі
        d.pieslice([*c(cx - 260, cy + 40), *c(cx + 20, cy + 260)], 180, 360, fill=(45, 45, 45))
        d.pieslice([*c(cx - 40, cy + 20), *c(cx + 260, cy + 280)], 180, 360, fill=(60, 60, 60))
        for tx in (-170, -120, 150, 195):  # ялинки
            ty = cy + 60 if tx < 0 else cy + 70
            d.polygon([c(cx + tx, ty - 55), c(cx + tx + 22, ty), c(cx + tx - 22, ty)], fill=(80, 80, 80))
        d.ellipse([*c(cx - 62, cy - 120), *c(cx + 62, cy + 4)], fill=RED)
        d.polygon([c(cx - 52, cy - 25), c(cx + 52, cy - 25), c(cx, cy + 95)], fill=RED)
        d.ellipse([*c(cx - 25, cy - 83), *c(cx + 25, cy - 33)], fill=WHITE)
    elif key == 'ukraina':  # прапор
        d.rounded_rectangle([*c(cx - 150, cy - 100), *c(cx + 150, cy)], radius=0, fill=(0, 87, 183))
        d.rounded_rectangle([*c(cx - 150, cy), *c(cx + 150, cy + 100)], radius=0, fill=(255, 215, 0))

def make(key, name):
    im, d = base()
    icon(d, key, 600, 255)
    f = font(78 if len(name) < 10 else 66)
    tw = d.textlength(name.upper(), font=f)
    d.text(((W - tw) / 2, 430 * S), name.upper(), font=f, fill=WHITE)
    fs = font(26, 800)
    brand = 'РІВНЯНИН · НОВИНИ РІВНОГО'
    bw = d.textlength(brand, font=fs)
    d.text(((W - bw) / 2, 545 * S), brand, font=fs, fill=RED)
    im = im.resize((1200, 675), Image.LANCZOS)
    im.save(os.path.join(OUT, key + '.jpg'), quality=86)

ALL = [('tryvogy', 'Тривоги'), ('kryminal', 'Кримінал'), ('vidkliuchennia', 'Відключення'), ('misto', 'Місто'), ('oblast', 'Область'), ('podii', 'Події'), ('sport', 'Спорт'), ('ukraina', 'Україна')]
only = __import__('sys').argv[1:]
for k, n in [x for x in ALL if not only or x[0] in only]:
    make(k, n)
print('ok')
