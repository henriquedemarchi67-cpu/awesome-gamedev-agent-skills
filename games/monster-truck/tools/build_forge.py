"""Prepara em web/tex o gelo, a neve, a areia e a pedra feitos com IA no ForgeGUI: recorta, tira a emenda e calcula o relevo.
Uso: pip install numpy pillow && python3 tools/build_forge.py <pasta com gelo.png, neve.png, areia.png e pedra.png>"""
import os, sys, numpy as np
from PIL import Image
SRC, N = sys.argv[1], 1024; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'tex')
f = np.hypot(*np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N)); LUM = np.array([.3, .6, .1])
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
gam = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
low = lambda a, r: np.fft.ifft2(np.fft.fft2(a) * np.exp(-(f / r) ** 2)).real
st = lambda v, a, b: (lambda q: q * q * (3 - 2 * q))(((v - a) / (b - a)).clip(0, 1))
def tile(name):
    """Um eixo de cada vez, a imagem deslocada pela metade cobre a emenda, com transição quebrada pelo claro e escuro."""
    im = Image.open(os.path.join(SRC, name)).convert('RGB'); w, h = im.size; a = lin(np.asarray(im.crop(((w - h) // 2, 0, (w + h) // 2, h)).resize((N, N), Image.LANCZOS)) / 255.); x = np.abs(np.arange(N) / (N - 1) * 2 - 1)
    for ax, e in ((1, x[None]), (0, x[:, None])): l = a @ LUM; a = a + (np.roll(a, N // 2 + 97, ax) - a) * st(e + (l / l.mean() - 1).clip(-.5, .5) * .18 * (e < .9), .6, .88)[..., None]
    return a
def save(name, c, h, k, mean, q):
    c = c * (np.array(mean) / c.mean((0, 1))); n = np.stack([(np.roll(h, 1, 1) - np.roll(h, -1, 1)) * k, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k, np.ones((N, N))], -1); n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray((gam(c).clip(0, 1) * 255).astype('uint8')).save(f'{OUT}/{name}.jpg', quality=q); Image.fromarray((np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, h], -1).clip(0, 1) * 255).astype('uint8')).save(f'{OUT}/{name}-n.jpg', quality=q)
    print(name, [os.path.getsize(f'{OUT}/{name}{s}.jpg') // 1024 for s in ('', '-n')], 'KB')
for name, out, flat, k, mean in (('gelo.png', 'ice', .55, 2.2, (.30, .47, .60)), ('neve.png', 'snow', 1.15, 5, (.72, .78, .86)), ('areia.png', 'dune', 1, 4, (.55, .27, .105)), ('pedra.png', 'strata', .8, 3.2, (.205, .185, .155))):
    c = tile(name); l = c @ LUM; c = c * (l.mean() / np.maximum(low(l, 6), .01))[..., None] ** flat; l = low(c @ LUM, 220); a, b = np.percentile(l, [2, 98]); save(out, c, ((l - a) / (b - a)).clip(0, 1), k, mean, 82)
