"""Gera web/road-data.js e web/sat.jpg a partir de dados abertos da Estrada da Morte (Bolívia).

Traçado: OpenStreetMap, via Overture Maps (ODbL). Relevo: Terrain Tiles (AWS Open Data).
Foto: Sentinel-2, várias datas juntas para tirar as nuvens (dados Copernicus modificados).
Uso: pip install pyarrow rasterio numpy pillow && python3 tools/build_road.py [pasta-de-cache]
"""
import base64, io, json, math, os, re, struct, sys, time, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__)); WEB = os.path.join(HERE, '..', 'web')
CACHE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '.cache'); os.makedirs(CACHE, exist_ok=True)
BOX = (-67.86, -16.34, -67.70, -16.18)            # oeste, sul, leste, norte
OVERTURE, RELEASE = 'https://overturemaps-us-west-2.s3.amazonaws.com/', '2026-12-16.0'
SCENES = ['20220821', '20230816', '20230806', '20220617', '20220612', '20220831', '20220627', '20240611', '20220826']
MX, MY = 106870.0, 110650.0                       # metros por grau nesta latitude
Z, N = 14, 2 ** 14


def get(url, headers=None):
    for k in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers=headers or {}), timeout=50).read()
        except Exception as e: err = e; time.sleep(1 + k)
    raise err


def cached(name, make):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p): make(p)
    return p


def fetch_roads(path):
    import pyarrow.parquet as pq
    listing = get(f'{OVERTURE}?list-type=2&prefix=release/{RELEASE}/theme=transportation/type=segment/').decode()
    files = re.findall(r'<Key>([^<]+parquet)</Key>.*?<Size>(\d+)', listing)

    class Remote(io.RawIOBase):
        def __init__(s, k, n): s.k, s.n, s.p = k, n, 0
        def readable(s): return True
        def seekable(s): return True
        def tell(s): return s.p
        def seek(s, o, w=0): s.p = o if w == 0 else s.p + o if w == 1 else s.n + o; return s.p
        def read(s, n=-1):
            n = s.n - s.p if n < 0 else n
            if not n: return b''
            d = get(OVERTURE + s.k, {'Range': f'bytes={s.p}-{s.p + n - 1}'}); s.p += len(d); return d

    def blocks(a):
        m = pq.ParquetFile(Remote(a[0], int(a[1])), pre_buffer=False).metadata; out = []
        at = {m.row_group(0).column(i).path_in_schema: i for i in range(m.num_columns)}
        for g in range(m.num_row_groups):
            s = {c: m.row_group(g).column(at['bbox.' + c]).statistics for c in ('xmin', 'xmax', 'ymin', 'ymax')}
            if s['xmin'].min <= BOX[2] and s['xmax'].max >= BOX[0] and s['ymin'].min <= BOX[3] and s['ymax'].max >= BOX[1]: out.append((*a, g))
        return out

    def line(b):
        e = '<' if b[0] == 1 else '>'; n = struct.unpack(e + 'II', b[1:9])[1]
        return [struct.unpack(e + 'dd', b[9 + 16 * i:25 + 16 * i]) for i in range(n)]

    with cf.ThreadPoolExecutor(16) as ex: hits = sum(ex.map(blocks, files), [])
    roads = []
    for k, n, g in hits:
        for r in pq.ParquetFile(Remote(k, int(n)), pre_buffer=False).read_row_group(g, columns=['geometry', 'bbox', 'subtype', 'names']).to_pylist():
            b = r['bbox']
            if r['subtype'] == 'road' and b['xmin'] <= BOX[2] and b['xmax'] >= BOX[0] and b['ymin'] <= BOX[3] and b['ymax'] >= BOX[1]:
                roads.append(dict(name=(r['names'] or {}).get('primary'), g=line(r['geometry'])))
    json.dump(roads, open(path, 'w'))


TX = lambda lon: (lon + 180) / 360 * N
TY = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N


def fetch_dem(path):
    x0, x1, y0, y1 = int(TX(BOX[0])), int(TX(BOX[2])), int(TY(BOX[3])), int(TY(BOX[1]))
    H = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))
    def tile(t):
        a = np.array(Image.open(io.BytesIO(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{t[0]}/{t[1]}.png'))).convert('RGB')).astype(float)
        return t, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    with cf.ThreadPoolExecutor(12) as ex:
        for (x, y), a in ex.map(tile, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]): H[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a
    np.savez(path, H=H, x0=x0, y0=y0, z=Z)


def fetch_sat(path):
    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='50')
    import rasterio
    from rasterio.warp import reproject, Resampling
    from rasterio.transform import from_bounds
    W, H = 1710, 1770; base = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
    def scene(d):
        p = f'sentinel-s2-l2a-cogs/19/L/FC/{d[:4]}/{int(d[4:6])}/'
        k = next(x for x in re.findall(r'<Prefix>([^<]+)</Prefix>', get(f'{base}?list-type=2&delimiter=/&prefix={p}').decode()) if d in x)
        out = np.zeros((3, H, W), 'uint8')
        with rasterio.open(base + k + 'TCI.tif') as s:
            for i in range(3): reproject(rasterio.band(s, i + 1), out[i], dst_transform=from_bounds(*BOX, W, H), dst_crs='EPSG:4326', resampling=Resampling.cubic)
        return out
    with cf.ThreadPoolExecutor(5) as ex: a = np.stack(list(ex.map(scene, SCENES)))
    Image.fromarray(np.sort(a, 0)[len(a) // 3].transpose(1, 2, 0)).save(path)  # nuvem é clara: fica o terço mais escuro


def smooth(a, w):
    k = np.hanning(w + 2)[1:-1]; k /= k.sum(); return np.convolve(np.pad(a, w // 2, mode='edge'), k, 'valid')


roads = json.load(open(cached('roads.json', fetch_roads)))
dem = np.load(cached('dem.npz', fetch_dem)); DEM = dem['H']
sat = Image.open(cached('sat_clean.png', fetch_sat)).convert('RGB')


def ground(x, y):                                  # metros a partir do canto sudoeste -> altitude
    X = (TX(x / MX + BOX[0]) - dem['x0']) * 256 - .5; Y = (TY(y / MY + BOX[1]) - dem['y0']) * 256 - .5
    i, j = int(Y), int(X); u, v = Y - i, X - j
    return (DEM[i, j] * (1 - v) + DEM[i, j + 1] * v) * (1 - u) + (DEM[i + 1, j] * (1 - v) + DEM[i + 1, j + 1] * v) * u


line = max((r['g'] for r in roads if r['name'] == 'Camino de la Muerte'), key=len)
P = np.array([((x - BOX[0]) * MX, (y - BOX[1]) * MY) for x, y in line]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
t = np.arange(0, s[-1], 5.0); X, Y = (smooth(np.interp(t, s, P[:, i]), 15) for i in (0, 1))      # tira o serrilhado do GPS
s = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y)))]; t = np.arange(0, s[-1], 10.0); X, Y = np.interp(t, s, X), np.interp(t, s, Y)
alt = smooth(np.array([ground(x, y) for x, y in zip(X, Y)]), 41)
for _ in range(400):                               # a estrada só desce, com rampa de no máximo 15%
    d = np.clip(np.diff(alt), -1.5, .15); alt = smooth(np.r_[alt[0], alt[0] + np.cumsum(d)] * .5 + alt * .5, 5)

M = 3000; CELL = 45.0
x0, x1, y0, y1 = X.min() - M, X.max() + M, Y.min() - M, Y.max() + M
cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; nx, ny = int((x1 - x0) / CELL) + 1, int((y1 - y0) / CELL) + 1
G = np.array([[ground(x0 + i * CELL, y1 - j * CELL) for i in range(nx)] for j in range(ny)])        # linha 0 = norte
b64 = lambda a: base64.b64encode(a.astype('<u2').tobytes()).decode()
route = np.stack([(X - cx) * 4 + 32768, (cy - Y) * 4 + 32768, alt * 10], 1).round()
open(os.path.join(WEB, 'road-data.js'), 'w').write(
    '// Gerado por tools/build_road.py. Traçado: © colaboradores do OpenStreetMap (ODbL). Relevo: Terrain Tiles (AWS).\n'
    f'const RoadData = {{ step: 10, cell: {CELL:g}, nx: {nx}, ny: {ny}, west: {x0 - cx:.1f}, north: {cy - y1:.1f},\n  route: "{b64(route)}",\n  relief: "{b64(G * 10)}" }};\n'
    "if (typeof module !== 'undefined') module.exports = RoadData;\n")
W, H = sat.size; px = lambda x: x / MX / (BOX[2] - BOX[0]) * W; py = lambda y: H - y / MY / (BOX[3] - BOX[1]) * H
w, h = CELL * (nx - 1), CELL * (ny - 1)
im = sat.crop(tuple(round(v) for v in (px(x0), py(y1), px(x0 + w), py(y1 - h)))).resize((1280, round(1280 * h / w)), Image.LANCZOS)
a = np.asarray(im).astype(float) / 255
lum = Image.fromarray(((a.min(2) > .27) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(4)); m = np.asarray(lum)[..., None] / 255.   # nuvem que sobrou
w8 = np.clip(1 - m, 0, 1); bl = lambda q: np.asarray(Image.fromarray((q.clip(0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(34))).astype(float) / 255
fill = bl(a * w8) / np.maximum(bl(np.repeat(w8, 3, 2)), .04); tex = np.roll(a, 190, 0); tex = tex / np.maximum(bl(tex), .02); a = a * (1 - m) + fill * tex.clip(.5, 1.6) * m
a = (a * 1.9) ** .82; im = Image.fromarray((a.clip(0, 1) * 255).astype('uint8'))
im.save(os.path.join(WEB, 'sat.jpg'), quality=82)
print('estrada', len(t) * 10, 'm, de', round(alt[0]), 'a', round(alt[-1]), 'm; grade', nx, ny, 'rampa', np.diff(alt).min() / 10, np.diff(alt).max() / 10, im.size)
