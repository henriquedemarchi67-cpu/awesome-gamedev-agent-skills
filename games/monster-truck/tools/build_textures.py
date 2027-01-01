"""Desenha as texturas do jogo (pedra, cascalho, mato e folhas) em web/tex. Tudo gerado por código.
Uso: pip install numpy pillow && python3 tools/build_textures.py"""
import os, math, numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'tex'); os.makedirs(OUT, exist_ok=True)
R = np.random.default_rng(7); N = 512


def fbm(beta=2.0, lo=1, hi=256, ax=1.0, ay=1.0, n=N):       # ruído que se repete sem emenda
    fx, fy = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n); f = np.hypot(fx * ax, fy * ay)
    amp = np.where((f >= lo) & (f <= hi), np.maximum(f, 1e-6) ** (-beta / 2 - .5), 0)
    a = np.fft.ifft2(amp * np.exp(2j * np.pi * R.random((n, n)))).real; a -= a.min(); return a / a.max()


def cells(k, n=N):                                          # distância às duas sementes mais próximas
    p = R.random((k, 2)) * n; yy, xx = np.mgrid[0:n, 0:n]; d1 = np.full((n, n), 1e9); d2 = d1.copy(); own = np.zeros((n, n), int)
    for i, (x, y) in enumerate(p):
        dx = np.abs(xx - x); dy = np.abs(yy - y); d = np.hypot(np.minimum(dx, n - dx), np.minimum(dy, n - dy))
        m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); own = np.where(m, i, own); d1 = np.where(m, d, d1)
    return d1, d2, own


def mix(a, b, t): return a * (1 - t[..., None]) + b * t[..., None]
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.
def st(a, lo, hi): t = np.clip((a - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
def save(name, c, h, k):                                    # cor + relevo (normal em rg, altura em b)
    if name in ('rock', 'gravel', 'green', 'cliff'): return  # estas vêm de fotos: tools/build_photos.py
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; l = np.sqrt(gx ** 2 + gy ** 2 + 1)
    Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')).save(f'{OUT}/{name}.jpg', quality=84)
    Image.fromarray((np.stack([-gx / l * .5 + .5, gy / l * .5 + .5, h], -1).clip(0, 1) * 255).astype('uint8')).save(f'{OUT}/{name}-n.jpg', quality=86)


# Pedra: faces quebradas em três tamanhos, com camadas inclinadas, musgo e manchas ocres
def facets(k, wob):                                         # cada pedaço é um plano com inclinação própria
    p = R.random((k, 2)) * N; yy, xx = np.mgrid[0:N, 0:N].astype(float); xx = xx + (fbm(1.8, 2, 40) - .5) * wob; yy = (yy + (fbm(1.8, 2, 40) - .5) * wob); best = np.full((N, N), 1e9); out = np.zeros((N, N)); t = R.normal(size=(k, 2)) * .5; lv = R.random(k)
    for i, (x, y) in enumerate(p):
        dx = (xx - x + N / 2) % N - N / 2; dy = (yy - y + N / 2) % N - N / 2; d = np.hypot(dx * .75, dy * 1.5); m = d < best; best = np.where(m, d, best); out = np.where(m, lv[i] + (dx * t[i, 0] + dy * t[i, 1]) / math.sqrt(N * N / k), out)
    return out
yy, xx = np.mgrid[0:N, 0:N] / N; warp = fbm(2.4, 1, 24); strata = .5 + .5 * np.sin(2 * np.pi * (yy * 5 + xx + warp * 1.6))
h = .46 * facets(26, 60) + .30 * facets(120, 34) + .14 * facets(520, 16) + .22 * strata + .22 * fbm(1.3, 6); h = (h - np.percentile(h, 1)) / (np.percentile(h, 99) - np.percentile(h, 1)); h = h.clip(0, 1)
soft = np.asarray(Image.fromarray((h * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(9))) / 255.; cav = st(h - soft, -.28, .12)
c = mix(rgb('#675f52'), rgb('#aaa08c'), st(h * .6 + fbm(1.6, 2, 90) * .4, .2, .8)); c = mix(c, rgb('#b38d5c'), st(fbm(2.6, 1, 16), .5, .85) * .5)
c = mix(c, rgb('#4f5f34'), st(fbm(1.8, 2, 90) + (1 - cav) * .12, .6, .8) * .7) * (.5 + .5 * cav)[..., None] * (.86 + .28 * fbm(.8, 20))[..., None]
save('rock', c, h, 6)

# Cascalho: terra batida com pedrinhas
base = fbm(1.9, 2, 128); h = base * .35; c = mix(rgb('#6a5843'), rgb('#9a8467'), base)
for k, size in ((420, .8), (1500, 1), (3400, 1)):
    d1, d2, own = cells(k); r = N / math.sqrt(k); keep = R.random(k)[own] < (.16 if k < 500 else .5); dome = np.clip(1 - (d1 / (r * .42)) ** 2, 0, 1) * keep
    tone = R.random(k)[own]; stone = mix(rgb('#70675b'), rgb('#b5a790'), tone); m = st(dome, .05, .35); c = mix(c, stone * (.75 + .3 * dome[..., None]), m); h = np.maximum(h, h * .6 + np.sqrt(dome) * (.5 if k < 500 else .3 if k < 2000 else .18))
    c = mix(c, c * .6, st(1 - d1 / (r * .55), 0, .4) * keep * (1 - m))
save('gravel', c * (.9 + .2 * fbm(1, 30))[..., None], h / h.max(), 5)

# Mato rasteiro: folhinhas em camadas
im = Image.new('RGB', (N * 2, N * 2), '#1d2b12'); hm = Image.new('L', (N * 2, N * 2), 10); d = ImageDraw.Draw(im); dh = ImageDraw.Draw(hm)
greens = ['#24380f', '#33501a', '#456a22', '#5b8230', '#77993f', '#8fa84c']
for layer in range(6):
    for _ in range(1500):
        x, y = R.random(2) * N * 2; a = R.random() * 6.28; l = R.uniform(14, 34); w = l * R.uniform(.16, .3); g = rgb(greens[layer]) * R.uniform(.78, 1.18) * 255
        pts = [(math.cos(a) * u * l - math.sin(a) * v * w, math.sin(a) * u * l + math.cos(a) * v * w) for u, v in ((0, 0), (.35, 1), (1, 0), (.35, -1))]
        for ox in (-N * 2, 0, N * 2):
            for oy in (-N * 2, 0, N * 2):
                if -40 < x + ox < N * 2 + 40 and -40 < y + oy < N * 2 + 40:
                    q = [(x + ox + i, y + oy + j) for i, j in pts]; d.polygon(q, fill=tuple(int(min(v, 255)) for v in g)); dh.polygon(q, fill=40 + layer * 38)
save('green', np.asarray(im.resize((N, N), Image.LANCZOS)) / 255., np.asarray(hm.filter(ImageFilter.GaussianBlur(2)).resize((N, N), Image.LANCZOS)) / 255., 4)

# Copa das árvores vista de cima, para a mata ao longe
d1, d2, own = cells(260); dome = np.sqrt(np.clip(1 - (d1 / 25) ** 2, 0, 1)); det = fbm(1, 16); tone = R.random(260)[own]
c = np.repeat(((.34 + .62 * dome * (.72 + .5 * tone)) * (.72 + .5 * det))[..., None], 3, 2); save('canopy', c, dome * .8 + det * .2, 7)

# Folhagem em cartões: capim, samambaia, arbusto / copa, trepadeira, bananeira
S = 4; C = 384; A = Image.new('RGBA', (C * 3, C * 2), (52, 78, 30, 0))
def blank(): return Image.new('RGBA', (C * 2, C * 2), (58, 84, 32, 0))
def col(g, k=1.): return tuple(int(min(255, v * 255 * k)) for v in g) + (255,)
def leaf(d, x, y, a, l, w, c, k=1.):
    n = 7; up, dn = [], []
    for i in range(n + 1):
        u = i / n; v = math.sin(math.pi * u ** .75) * w; cx = x + math.cos(a) * l * u; cy = y + math.sin(a) * l * u + l * .18 * u * u; up.append((cx - math.sin(a) * v, cy + math.cos(a) * v)); dn.append((cx + math.sin(a) * v, cy - math.cos(a) * v))
    mid = [(x + math.cos(a) * l * i / n, y + math.sin(a) * l * i / n + l * .18 * (i / n) ** 2) for i in range(n + 1)]
    d.polygon(up + mid[::-1], fill=col(c, k)); d.polygon(dn + mid[::-1], fill=col(c, k * .8)); return mid[-1]
def put(im, i): A.paste(im.resize((C, C), Image.LANCZOS), (i % 3 * C, i // 3 * C))
T = C * 2
im = blank(); d = ImageDraw.Draw(im)                                                       # 0 capim
for i in range(190):
    x = T * .5 + R.normal() * T * .17; tip = x + R.normal() * T * .2; hgt = T * R.uniform(.35, .93); g = rgb(R.choice(['#3f5a1e', '#5a7a2b', '#7c9a3e', '#a3a851', '#4b6b22'])); w = R.uniform(2.5, 6)
    p = [(x + (tip - x) * (u / 9) ** 2, T - 4 - hgt * (u / 9) * (1 - .12 * (u / 9) ** 3)) for u in range(10)]
    d.polygon([(a - w * (1 - u / 9.5), b) for u, (a, b) in enumerate(p)] + [(a + w * (1 - u / 9.5), b) for u, (a, b) in reversed(list(enumerate(p)))], fill=col(g, .55 + .55 * i / 190))
put(im, 0)
im = blank(); d = ImageDraw.Draw(im)                                                       # 1 samambaia
for i in range(17):
    a = -math.pi * (.08 + .84 * ((i * 7) % 17) / 16); L = T * R.uniform(.42, .56) * (1 if abs(a + math.pi / 2) < 1 else .88); k = .5 + .55 * i / 17; g = rgb(R.choice(['#3e6a22', '#55862c', '#74a03a']))
    for j in range(26):
        u = j / 26; x = T / 2 + math.cos(a) * L * u; y = T * .96 + math.sin(a) * L * u * 1.55 + L * .42 * u * u
        for sgn in (-1, 1): leaf(d, x, y, a + sgn * 1.15 + .1 * sgn * u, L * .2 * (1 - u) ** .7 + 5, 4.2, g, k * (.85 + .2 * u))
put(im, 1)
def crown(seed, n, cols, lw, ll):
    im = blank(); d = ImageDraw.Draw(im); pts = []
    for i in range(n):
        a = R.random() * 6.28; r = math.sqrt(R.random()) * (.80 + .13 * math.sin(a * 5 + seed)); pts.append((T * .5 + math.cos(a) * r * T * .44, T * .5 + math.sin(a) * r * T * .44, a))
    for i, (x, y, a) in enumerate(pts):
        lit = .42 + .36 * i / n + .34 * (1 - y / T); g = rgb(cols[int(R.integers(len(cols)))]); leaf(d, x, y, a + R.normal() * .9, R.uniform(.6, 1.1) * ll, lw * R.uniform(.7, 1.1), g, lit)
    return im
put(crown(1, 1500, ['#3c5f22', '#4f7a2a', '#6a9136', '#2f4c1c'], 8, 42), 2)                # 2 arbusto
put(crown(4, 2600, ['#35551f', '#466e28', '#5d8432', '#7b9a44'], 5.5, 27), 3)              # 3 copa de árvore
im = blank(); d = ImageDraw.Draw(im)                                                       # 4 trepadeira que pende
for i in range(40):
    x = T * (.5 + np.clip(R.normal() * .17, -.38, .38)); L = T * R.uniform(.35, .98) * (1 - 1.5 * abs(x / T - .5)); sway = R.normal() * 30; g = rgb(R.choice(['#3a5c20', '#4f7628', '#6b8f38', '#2e4a1b']))
    for j in range(int(L / 15)):
        u = j * 15 / L; X = x + sway * u * u + math.sin(j * .7 + i) * 5; leaf(d, X, j * 15, math.pi / 2 + R.normal() * .8, R.uniform(22, 38), 8, g, .5 + .55 * i / 46)
put(im, 4)
im = blank(); d = ImageDraw.Draw(im)                                                       # 5 folha larga
for i in range(15):
    a = -math.pi * (.1 + .8 * ((i * 4) % 15) / 14); g = rgb(R.choice(['#4c7a2a', '#639336', '#86ab48'])); ex = leaf(d, T / 2, T * .97, a, T * R.uniform(.5, .78), T * .062, g, .55 + .5 * i / 15)
put(im, 5)
# Névoa, poeira e respingo: bolota macia de ruído
n = fbm(2.3, 1, 60, n=256); yy, xx = np.mgrid[-1:1:256j, -1:1:256j]; r = np.hypot(xx, yy); al = st(1 - r, 0, .75) * st(n + (1 - r) * .45, .38, .95)
Image.fromarray((np.stack([np.ones_like(n) * 255] * 3 + [al * 255], -1)).astype('uint8')).save(f'{OUT}/puff.webp', quality=80)

# Paredão seco: camadas quase deitadas, com degraus, trincas de pé e lascas. Cor neutra: cada pista tinge do seu jeito
yy, xx = np.mgrid[0:N, 0:N] / N; w1, w2 = fbm(2.6, 1, 10), fbm(2., 2, 60); y = (yy * 9 + (w1 - .5) * .9 + (w2 - .5) * .45); edge = np.array([0, .07, .19, .25, .42, .5, .66, .71, .88]); lv = R.random((9, 9)); bed = np.floor(y).astype(int); f = y - bed
band = np.searchsorted(edge, f.ravel(), side='right').reshape(f.shape) - 1; tone = lv[bed % 9, band]; lo = edge[band]; hi = np.append(edge, 1)[band + 1]; t = (f - lo) / (hi - lo); shelf = (tone * .8 + .2) * (1 - .35 * t) - st(1 - t, .82, 1) * .5
crack = np.ones((N, N))
for _ in range(150):                                         # trincas: cortam uma camada ou duas
    cx, cy, L = R.random() * N, R.random() * N, R.uniform(18, 90); bend = R.normal() * .25; yy2 = np.arange(int(L)); px = (cx + bend * yy2 + np.cumsum(R.normal(size=len(yy2)) * .7)) % N; py = (cy + yy2) % N
    for o, v in ((0, .15), (1, .5), (-1, .6)): a = crack[py.astype(int), ((px + o) % N).astype(int)]; crack[py.astype(int), ((px + o) % N).astype(int)] = np.minimum(a, v)
h = .5 * shelf + .34 * facets(150, 22) + .16 * facets(700, 10) + .16 * fbm(1.3, 8); h = (h - np.percentile(h, 1)) / (np.percentile(h, 99) - np.percentile(h, 1)); h = h.clip(0, 1) * (.35 + .65 * crack)
soft = np.asarray(Image.fromarray((h * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(8))) / 255.; cav = st(h - soft, -.3, .14)
c = mix(rgb('#7d756b'), rgb('#b9b0a2'), st(tone * .55 + fbm(1.7, 2, 90) * .45, .2, .8)); c = mix(c, rgb('#a5805c'), st(lv[(bed + 3) % 9, band], .68, .9) * .5); c = mix(c, rgb('#5f5b58'), st(lv[(bed + 5) % 9, band], .74, .95) * .5)
save('cliff', c * (.48 + .52 * cav)[..., None] * (.86 + .28 * fbm(.8, 20))[..., None], h, 6)

# Mais plantas: capim seco, espinheiro, arbusto de outono / pinheiro, pinheiro fino, flores do campo
B = Image.new('RGBA', (C * 3, C * 4), (52, 60, 34, 0)); B.paste(A, (0, 0)); A = B
im = blank(); d = ImageDraw.Draw(im)                                                       # 6 capim seco
for i in range(170):
    x = T * .5 + R.normal() * T * .13; tip = x + R.normal() * T * .2; hgt = T * R.uniform(.25, .8); g = rgb(R.choice(['#9a8a55', '#b8a56a', '#857a48', '#c9b97f', '#6f6c3c'])); w = R.uniform(2, 5)
    q = [(x + (tip - x) * (u / 9) ** 2, T - 4 - hgt * (u / 9) * (1 - .15 * (u / 9) ** 3)) for u in range(10)]
    d.polygon([(a - w * (1 - u / 9.5), b) for u, (a, b) in enumerate(q)] + [(a + w * (1 - u / 9.5), b) for u, (a, b) in reversed(list(enumerate(q)))], fill=col(g, .55 + .5 * i / 170))
put(im, 6)
im = blank(); d = ImageDraw.Draw(im)                                                       # 7 espinheiro: galhos e pouca folha
def twig(x, y, a, l, w, n):
    X, Y = x + math.cos(a) * l, y + math.sin(a) * l; d.line((x, y, X, Y), fill=col(rgb('#5b4c3a'), R.uniform(.7, 1.2)), width=max(1, round(w)))
    if n:
        for _ in range(3): twig(X, Y, a + R.normal() * .55, l * R.uniform(.6, .85), w * .62, n - 1)
    else:
        for _ in range(5): leaf(d, X + R.normal() * 14, Y + R.normal() * 14, R.random() * 6.28, R.uniform(14, 24), 4.5, rgb(R.choice(['#6d7044', '#8a8a58', '#56603a'])), R.uniform(.6, 1.1))
for k in range(8): twig(T * .5 + R.normal() * 14, T - 6, -math.pi * (.14 + .72 * k / 7), T * .165, 9, 4)
put(im, 7); put(crown(2, 1500, ['#a8451c', '#c96a1f', '#d99a2e', '#8a3a1c', '#b8872c'], 8, 40), 8)                                # 8 outono
def fir(wide, cols):
    global d; im = blank(); d = ImageDraw.Draw(im); d.polygon([(T * .5 - 9, T), (T * .5 + 9, T), (T * .5 + 2, T * .05), (T * .5 - 2, T * .05)], fill=col(rgb('#4a3a2b')))
    rows = 30
    for i in range(rows):                                    # de cima para baixo não: os de baixo primeiro, para os de cima cobrirem
        v = 1 - i / rows; y0 = T * (.04 + .88 * v); half = T * wide * (v ** .85) * R.uniform(.82, 1.08) + 8
        for s in (-1, 1):
            for m in range(4):
                L = half * R.uniform(.55, 1); g = rgb(cols[int(R.integers(len(cols)))]); lit = (.55 + .5 * (1 - v)) * R.uniform(.75, 1.15); yb = y0 + R.normal() * T * .012
                for q in range(int(L / 9)):
                    u = q * 9 / L; X = T * .5 + s * L * u; Y = yb + L * (.16 + .34 * u) * u + 4
                    for a in (.5, 1.25, 2.1): ang = (a if s > 0 else math.pi - a); leaf(d, X, Y, ang, R.uniform(17, 30) * (1.15 - .5 * u), 3.1, g, lit * (.75 + .4 * u))
    return im
put(fir(.30, ['#23402a', '#2d4f33', '#3a6140', '#1d3524']), 9); put(fir(.2, ['#2c4a2c', '#3f6338', '#567845', '#223c25']), 10)   # 9 e 10 pinheiros
im = blank(); d = ImageDraw.Draw(im)                                                       # 11 flores
for i in range(120):
    x = T * .5 + R.normal() * T * .17; tip = x + R.normal() * T * .1; hgt = T * R.uniform(.25, .72); q = [(x + (tip - x) * (u / 7) ** 2, T - 4 - hgt * u / 7) for u in range(8)]; d.line(q, fill=col(rgb(R.choice(['#4d6b2a', '#6d8a3a', '#3e5a24'])), R.uniform(.7, 1.1)), width=4)
    if i % 2:
        g = rgb(R.choice(['#efe9dc', '#e8c93c', '#a86fb5', '#d9dbe8'])); r = R.uniform(7, 13); X, Y = q[-1]
        for m in range(6): a = m * 1.047; d.ellipse((X + math.cos(a) * r - r * .6, Y + math.sin(a) * r * .8 - r * .6, X + math.cos(a) * r + r * .6, Y + math.sin(a) * r * .8 + r * .6), fill=col(g, R.uniform(.85, 1.05)))
        d.ellipse((X - r * .5, Y - r * .5, X + r * .5, Y + r * .5), fill=col(rgb('#d8a52a')))
put(im, 11); A.save(f'{OUT}/leaves.webp', quality=80, exact=True)
print({f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in sorted(os.listdir(OUT))})
