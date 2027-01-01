"""Prepara em web/tex as texturas de chão feitas de fotos de domínio público (CC0 1.0) do Poly Haven (polyhaven.com):
rock_face_03 (Dario Barresi e Rico Cilliers), mossy_rock (Rob Tuytel), rocky_trail (Amal Kumar), leafy_grass (Charlotte Baglioni),
brown_mud_leaves_01 (barro), coast_sand_01 (areia) e snow_02 (neve).
Baixe de cada uma *_diff_1k.jpg e *_nor_gl_1k.jpg numa pasta só.
Uso: pip install numpy pillow && python3 tools/build_photos.py <pasta>"""
import os, sys, numpy as np
from PIL import Image
SRC, N = sys.argv[1], 1024
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'tex')
f = np.hypot(*np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N)); LUM = np.array([.3, .6, .1])
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
gam = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
def low(a, r): return np.fft.ifft2(np.fft.fft2(a) * np.exp(-(f / r) ** 2)).real                 # borra e continua sem emenda
def read(n, k): return np.asarray(Image.open(os.path.join(SRC, f'{n}_{k}_1k.jpg')).convert('RGB').resize((N, N), Image.LANCZOS)) / 255.
def load(n): return lin(read(n, 'diff')), read(n, 'nor_gl') * 2 - 1
def height(t):                                                                                  # relevo a partir da inclinação de cada ponto
    fx, fy = np.meshgrid(np.fft.fftfreq(N), np.fft.fftfreq(N)); z = np.maximum(t[..., 2], .2); p, q = -t[..., 0] / z, t[..., 1] / z; d = fx ** 2 + fy ** 2; d[0, 0] = 1
    h = np.fft.ifft2(-1j * (fx * np.fft.fft2(p) + fy * np.fft.fft2(q)) / (2 * np.pi * d) * (f >= 3)).real; a, b = np.percentile(h, [1, 99]); return ((h - a) / (b - a)).clip(0, 1)
def even(c, r, k):                                                                              # tira as manchas grandes, que denunciam a repetição
    l = c @ LUM; return c * (l.mean() / np.maximum(low(l, r), .01))[..., None] ** k
def save(name, c, t, h, mean, size=N, q=82):
    c = c * (np.array(mean) / c.mean((0, 1))); nz = np.stack([t[..., 0] * .5 + .5, t[..., 1] * .5 + .5, h], -1)
    Image.fromarray((gam(c).clip(0, 1) * 255).astype('uint8')).save(f'{OUT}/{name}.jpg', quality=q); Image.fromarray((nz.clip(0, 1) * 255).astype('uint8')).resize((size, size), Image.LANCZOS).save(f'{OUT}/{name}-n.jpg', quality=q)
    print(name, [os.path.getsize(f'{OUT}/{name}{s}.jpg') // 1024 for s in ('', '-n')], 'KB')

c, t = load('rock_face_03'); h = height(t); c = even(c, 5, .75); g = (c @ LUM)[..., None]; cav = (.62 + .5 * (h - low(h, 14) + .35)).clip(.45, 1.15)[..., None]
save('cliff', (g + (c - g) * .55) * cav, t, h, (.239, .204, .164))                                # pedra seca: as fotos puxam para o marrom, cada pista tinge do seu jeito
m, tm = load('mossy_rock'); m = even(m, 5, .8); R = np.random.default_rng(3); amp = np.where((f >= 1) & (f <= 40), np.maximum(f, 1) ** -1.5, 0); w = np.fft.ifft2(amp * np.exp(2j * np.pi * R.random((N, N)))).real; w = (w - w.mean()) / w.std()
w = (1 / (1 + np.exp(-(w - .25 - (h - .5) * 1.5) * 5)))[..., None]; mg = (m @ LUM)[..., None]; rock = (g + (c - g) * .35) / g.mean(); moss = (mg + (m - mg) * .9) / mg.mean() * .92
save('rock', (rock * (1 - w) + moss * w) * cav, t * (1 - w * .45) + tm * w * .45, h, (.187, .161, .106))  # pedra molhada com líquen e musgo
c, t = load('rocky_trail'); save('gravel', even(c, 5, .7), t, height(t), (.218, .165, .108), 1024)
c, t = load('leafy_grass'); c = even(c, 4, .7); g = (c @ LUM)[..., None]; green = np.clip((c[..., 1] - c[..., 0]) / np.maximum(c[..., 1], .01) * 3 + .45, 0, 1)[..., None]
save('green', c * (1 - green) * np.array([.75, .95, .7]) + c * green * np.array([.72, 1.06, .7]), t, height(t), (.105, .176, .034), 512)

# Chão de cada pista: terra de montanha com granito, barro, areia ondulada pelo vento, neve e parede de neve
R = np.random.default_rng(9); X, Y = np.meshgrid(np.arange(N) / N, np.arange(N) / N); st = lambda v, a, b: (lambda q: q * q * (3 - 2 * q))(((v - a) / (b - a)).clip(0, 1))
def noise(k0, k1, p): a = np.where((f >= k0) & (f <= k1), np.maximum(f, 1) ** -p, 0); w = np.fft.ifft2(a * np.exp(2j * np.pi * R.random((N, N)))).real; return (w - w.mean()) / w.std()
def slope(h, k): return np.stack([(np.roll(h, 1, 1) - np.roll(h, -1, 1)) * k, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k, np.ones((N, N))], -1)
def unit(t): t = np.nan_to_num(t) + [0, 0, 1e-6]; return t / np.linalg.norm(t, axis=2, keepdims=True)
c, t = load('rocky_trail'); h = height(t); c = even(c, 5, .8); g = (c @ LUM)[..., None]; hue = c[..., 0] / np.maximum(c[..., 2], .004); stone = st(-hue, -np.percentile(hue, 48), -np.percentile(hue, 18)) * st(h, .35, .6); stone = low(stone, 130).clip(0, 1)[..., None]
speck = np.clip(1 + .2 * noise(150, 500, 0) + .1 * noise(40, 120, .5), .5, 1.7)[..., None]; rock = g / g.mean() * np.array([.285, .27, .25]) * speck; dirt = (c / g) * g ** 1.15 / (g ** 1.15).mean() * .128
pebble, peb_t, peb_h = (rock * stone), t, h; peb = low(st(h - low(h, 40), .1, .28) * stone[..., 0], 200).clip(0, 1)[..., None]
save('soil', (dirt * (1 - stone) + rock * stone) * (.6 + .55 * (h - low(h, 20) + .5)).clip(.45, 1.25)[..., None], unit(t * [1.25, 1.25, 1]), h, (.165, .128, .092))
c, t = load('brown_mud_leaves_01'); g = (c @ LUM)[..., None]; leafy = low(st(c[..., 1] / np.maximum(c[..., 0], .004), .62, .85), 60).clip(0, 1)[..., None]; lump = noise(3, 70, 1.25); lump = st(lump, -2, 2); brown = np.array([1.34, .92, .6]); base = g / low(g[..., 0], 12)[..., None]
m = brown * (.72 + .28 * base.clip(.4, 1.8)) * (1 - leafy) + brown * (.8 + .2 * base.clip(.5, 1.5)) * leafy; tt = unit(t * np.concatenate([1 - leafy * .8] * 2 + [np.ones((N, N, 1))], 2) + slope(lump, 9) * [1, 1, 0]); hh = (lump * .75 + height(t) * .25 * (1 - leafy[..., 0])).clip(0, 1)
m = m * (.62 + .6 * lump)[..., None]; w = peb * st(lump, .2, .6)[..., None]
save('mud', m / m.mean() * .1 * (1 - w) + pebble * .8 * w, unit(tt * [.8, .8, 1] * (1 - w) + peb_t * w), (hh * (1 - w[..., 0]) + peb_h * w[..., 0]), (.128, .084, .052))
c, t = load('coast_sand_01'); c = even(c, 4, .9); g = (c @ LUM)[..., None]; w1, w2 = noise(1, 6, 1.2), noise(2, 14, 1.2); ph = Y * 26 + w1 * .55 + w2 * .22; saw = ph % 1; rip = np.where(saw < .68, st(saw, 0, .68), 1 - st(saw, .68, 1)) * st(noise(1, 5, 1), -1.6, .2); grain = noise(200, 512, 0)
save('sand', (g / g.mean()) ** .55 * np.array([1.22, .96, .66]) * (.86 + .2 * rip + .03 * grain)[..., None], unit(t * [.35, .35, 1] + slope(rip, 2.6) * [1, 1, 0]), rip * .8 + .1, (.47, .315, .175))
c, t = load('snow_02'); c = even(c, 6, 1); g = (c @ LUM)[..., None]; drift = st(noise(2, 30, 1.5), -2, 2); clean = st(g / g.mean(), .5, .95)
save('snow', np.array([.93, .97, 1.05]) * (.9 + .1 * clean) * (.9 + .14 * drift + .025 * noise(180, 512, 0))[..., None], unit(t * [.5, .5, 1] * clean + slope(drift, 5) * [1, 1, 0]), drift, (.76, .8, .86), N, 80)
ph = Y * 17 + noise(1, 5, 1.3) * .3 + noise(5, 60, 1.2) * .1; k = np.floor(ph).astype(int) % 17; q = ph % 1; tone = R.random(17); nxt = tone[(k + 1) % 17]; tone = tone[k] * (1 - st(q, .75, 1)) + nxt * st(q, .75, 1); rough = st(noise(3, 120, 1.15), -2, 2); dirty = st(noise(4, 80, .9), .6, 2.2) * (1 - tone)
save('snowwall', np.array([.9, .97, 1.08]) * ((.8 + .2 * tone) * (.84 + .22 * rough) * (1 - .22 * dirty))[..., None], unit(t * [.9, .9, 1] + slope(tone * .5 + rough * .9, 5) * [1, 1, 0]), (tone * .45 + rough * .5).clip(0, 1), (.66, .72, .8), N, 80)
