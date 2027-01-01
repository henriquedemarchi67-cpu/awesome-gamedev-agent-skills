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

print({f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in sorted(os.listdir(OUT))})
