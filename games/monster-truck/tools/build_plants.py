"""Junta as fotos do build_plants.cjs em web/tex/leaves.webp. Uso: python3 tools/build_plants.py <pasta das fotos>"""
import os, sys, numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
SRC, C = sys.argv[1], 512; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'tex', 'leaves.webp')
NAMES = ['grass', 'fern', 'bush', 'tree', 'vine', 'broad', 'dry', 'thorn', 'fall', 'fir', 'pine', 'flower', 'snowfir', 'snowpine', 'palm', 'bare']
GAIN = dict(grass=1.1, fern=1.15, bush=1.1, tree=1.1, vine=1.1, broad=1.05, fir=1.15, pine=1.15)
S = np.zeros((C * 4, C * 4, 4))
for i, n in enumerate(NAMES):
    a = np.asarray(Image.open(f'{SRC}/{n}-a.png').convert('RGBA')) / 255.
    if os.path.exists(f'{SRC}/{n}-b.png'):                       # neve onde a luz de cima chega
        b = gaussian_filter(np.asarray(Image.open(f'{SRC}/{n}-b.png').convert('RGB')).mean(2) / 255., 2.2); k = np.clip((b - .22) / .3, 0, 1)[..., None] * (.55 if n == 'bare' else .95)
        a = np.concatenate([a[..., :3] * (1 - k) + np.array([.9, .94, 1.]) * (.62 + .38 * b[..., None]) * k, a[..., 3:]], -1)
    p = a.copy(); p[..., :3] *= p[..., 3:]; p = np.asarray([p[y::2, x::2] for y in (0, 1) for x in (0, 1)]).mean(0); al = p[..., 3]; c = p[..., :3] / np.maximum(al, 1e-4)[..., None]
    _, (iy, ix) = distance_transform_edt(al < .35, return_indices=True); c = c[iy, ix]              # a cor da folha continua além do recorte: a borda não escurece nem clareia
    al[:3] = 0; al[:, :3] = 0; al[:, -3:] = 0; y, x = i // 4 * C, i % 4 * C; S[y:y + C, x:x + C, :3] = c * GAIN.get(n, 1); S[y:y + C, x:x + C, 3] = np.clip(al * 1.25, 0, 1)
Image.fromarray((S.clip(0, 1) * 255).astype('uint8')).save(OUT, quality=78, alpha_quality=80, exact=True, method=6); print(os.path.getsize(OUT) // 1024, 'KB')
