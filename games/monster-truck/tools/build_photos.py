"""Prepara em web/tex as texturas de chão feitas de fotos de domínio público (CC0 1.0) do Poly Haven (polyhaven.com):
rock_face_03 (Dario Barresi e Rico Cilliers), mossy_rock (Rob Tuytel), rocky_trail (Amal Kumar), leafy_grass (Charlotte Baglioni).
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
