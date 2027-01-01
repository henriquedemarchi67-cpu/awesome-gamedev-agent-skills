"""Gera os mapas de uma pista em web/maps/ a partir de dados abertos do lugar real.

Traçado: OpenStreetMap, via Overture Maps (ODbL). Relevo: Terrain Tiles (AWS Open Data).
Foto: Sentinel-2 (dados Copernicus modificados). O relevo fino e a erosão são calculados aqui.

Uso: pip install numpy scipy numba pillow pyarrow rasterio
     python3 tools/build_tracks.py <pista|todas> [pasta-de-cache]
Saída por pista: <id>.js (traçado), <id>-h.png (altura em rg, distância da estrada em b), <id>-f.png (relevo ao longe),
<id>-m.png (mato, água, entulho), <id>.jpg (foto perto), <id>-f.jpg (foto ao longe).
"""
import base64, io, json, math, os, re, struct, sys, time, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates, minimum_filter, distance_transform_edt, zoom
from scipy.spatial import cKDTree
import numba as nb

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'web', 'maps'); os.makedirs(OUT, exist_ok=True)
CACHE = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '.cache'); os.makedirs(CACHE, exist_ok=True)
OVERTURE, RELEASE = 'https://overturemaps-us-west-2.s3.amazonaws.com/', '2026-12-16.0'
COGS = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'

# route: pedaços da estrada no Overture e o sentido (1 normal, -1 ao contrário). cut: trecho usado, em metros.
# drop/wall: (corte logo na beira em metros, inclinação depois dele). fade: onde o corte volta ao relevo real.
# talus: inclinação máxima do entulho. grade: rampa máxima da estrada.
TRACKS = {
    'morte': dict(gain=2.6, route=[('b3cd43ec-12f6-4cdc-bfcd-163267c0d6e9', 1)], box=(-67.86, -16.34, -67.70, -16.18), cell=10.0, margin=2200, radius=7, grade=(-.15, .015), side=1,
                  drop=(26, 1.25), wall=(13, .75), fade=(190, 450), rough=(3, 15), drops=1.0, talus=58, strata=0, seed=3,
                  sat=[('19/L/FC', '20220821 20230816 20230806 20220617 20220612 20220831 20220627 20240611 20220826')]),
    # Campo aberto (open): sem paredão nem precipício. lake: trechos em que a estrada vira um lago congelado inventado, com
    # curvas largas de drift (frações do caminho). forest: mata em manchas. ripple: dunas pequenas em cima das grandes.
    # ridges: dunas gigantes inventadas, as que cruzam a pista, com a altura menor, a maior e a
    # campeã de cada série, a rampa da subida e a da descida. calm: quanto sobra das viradas da estrada real, que segue o vento. weave: curvas largas em S somadas à estrada real, largura e comprimento em metros.
    'neve': dict(route=[('c6d7d73b-e1b0-48fc-9dfb-6bf8a4544c39', 1)], box=(137.40, 36.55, 137.56, 36.60), cut=(0, 10400), cell=8.0, margin=2000, radius=34, grade=(-.07, .05), side=0, open=.34, shift=(0, -430), tint=(3, 3.1, 3.3),
                 lake=[(.0, .27), (.84, 1.0)], forest=True, rough=(1.2, 3), drops=.25, talus=44, strata=0, seed=17, sat=[('53/S/QA', '20210214')]),
    'dunas': dict(route=[('96c412dd-cc89-4ec7-b748-95e5d7fd404c', 1), ('11da49be-8ad2-41ae-a4d4-6d3e18036f9e', 1)], box=(53.73, 22.93, 53.83, 23.00), cut=(600, 10600), cell=8.0, margin=2000, radius=240, grade=(-.03, .03), side=0, open=1.3, weave=(46, 940), calm=.2, ridges=(46, 72, 96, .4, .56),
                  ripple=1.3, rough=(0, 0), drops=0, talus=33, strata=0, seed=23, sat=[('39/Q/YF', '20221117'), ('39/Q/ZF', '20231122')]),
    'curvas': dict(route=[('1615488a-cd6c-4526-bba2-72ee8d67a222', 1), ('a2a750e9-efee-41c5-a960-cde5b174c3fe', 1), ('9e2b5e73-e9d8-459e-b0a6-5b22d560be6c', 1)], box=(40.15, 40.48, 40.32, 40.63), cut=(2600, 14600), cell=8.0, margin=2000, radius=12, grade=(-.105, .0), side=0,
                   drop=(15, .85), wall=(9, .7), fade=(130, 340), rough=(3, 15), drops=1.2, talus=47, strata=0, seed=13,
                   sat=[('37/T/FE', '20220909')]),
}
TX = lambda lon, n: (lon + 180) / 360 * n
TY = lambda lat, n: (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n
ease = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))


def get(url, headers=None):
    for k in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers=headers or {}), timeout=40).read()
        except Exception as e: err = e; time.sleep(.6 + k)
    raise err


# ---------------------------------------------------------------- traçado
def fetch_roads(tid):
    """Só os pedaços pedidos: lê o índice dos arquivos do Overture e baixa os blocos que tocam a caixa."""
    import pyarrow.parquet as pq
    box = TRACKS[tid]['box']; want = {i for i, _ in TRACKS[tid]['route']}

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

    files = re.findall(r'<Key>([^<]+parquet)</Key>.*?<Size>(\d+)', get(f'{OVERTURE}?list-type=2&prefix=release/{RELEASE}/theme=transportation/type=segment/').decode())

    def blocks(a):
        m = pq.ParquetFile(Remote(a[0], int(a[1])), pre_buffer=False).metadata; out = []; at = {m.row_group(0).column(i).path_in_schema: i for i in range(m.num_columns)}
        for g in range(m.num_row_groups):
            s = {c: m.row_group(g).column(at['bbox.' + c]).statistics for c in ('xmin', 'xmax', 'ymin', 'ymax')}
            if s['xmin'].min <= box[2] and s['xmax'].max >= box[0] and s['ymin'].min <= box[3] and s['ymax'].max >= box[1]: out.append((*a, g))
        return out

    def line(b):
        e = '<' if b[0] == 1 else '>'; n = struct.unpack(e + 'II', b[1:9])[1]; return [struct.unpack(e + 'dd', b[9 + 16 * i:25 + 16 * i]) for i in range(n)]

    with cf.ThreadPoolExecutor(24) as ex: hits = sum(ex.map(blocks, files), [])
    got = {}
    for k, n, g in hits:
        for r in pq.ParquetFile(Remote(k, int(n)), pre_buffer=False).read_row_group(g, columns=['id', 'geometry']).to_pylist():
            if r['id'] in want: got[r['id']] = line(r['geometry'])
    return got


def cached(name, make):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p): json.dump(make(), open(p, 'w'))
    return json.load(open(p))


def polyline(tid):
    segs = cached(f'{tid}-roads.json', lambda: fetch_roads(tid)); P = []
    for i, d in TRACKS[tid]['route']:
        g = segs[i][::d]; P += g if not P else g[1:]
    return np.array(P)


# ---------------------------------------------------------------- relevo
def tiles(lon0, lat0, lon1, lat1, z):
    """Mosaico de altitude e uma função (lon, lat) -> altitude."""
    n = 2 ** z; x0, x1, y0, y1 = int(TX(lon0, n)), int(TX(lon1, n)), int(TY(lat1, n)), int(TY(lat0, n)); H = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), 'f4')

    def one(t):
        p = os.path.join(CACHE, f'dem-{z}-{t[0]}-{t[1]}.png')
        if not os.path.exists(p): open(p, 'wb').write(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{t[0]}/{t[1]}.png'))
        a = np.array(Image.open(p).convert('RGB')).astype('f4'); return t, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    with cf.ThreadPoolExecutor(20) as ex:
        for (x, y), a in ex.map(one, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]): H[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a
    bad = H < -100
    if bad.any(): bad = gaussian_filter(bad.astype('f4'), 2) > .02; H = H[tuple(distance_transform_edt(bad, return_distances=False, return_indices=True))]
    return lambda lon, lat, order=1: map_coordinates(H, [(TY(lat, n) - y0) * 256 - .5, (TX(lon, n) - x0) * 256 - .5], order=order, mode='nearest')


def smooth(a, w): return gaussian_filter1d(a, w, mode='nearest')


def relax(X, Y, step, rmin):
    """Abre as curvas mais fechadas que rmin, sem mexer no resto."""
    for it in range(4000):
        dx, dy = np.gradient(X), np.gradient(Y); l = np.hypot(dx, dy); k = np.abs(np.gradient(np.unwrap(np.arctan2(dy, dx)))) / l
        w = np.clip(smooth(np.clip(k * rmin - .92, 0, 1.5), 2) * 3, 0, 1)
        if it > 10 and (k[3:-3] * rmin).max() < 1.06: break
        for A in (X, Y): A[1:-1] += .45 * w[1:-1] * (A[:-2] + A[2:] - 2 * A[1:-1])
        if it % 5 == 4: s = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y)))]; t = np.linspace(0, s[-1], round(s[-1] / step) + 1); X, Y = np.interp(t, s, X), np.interp(t, s, Y)
    return X, Y


@nb.njit(cache=True)
def erode(h, mask, n, life, seed, inertia, cap, dig, drop, evap, grav, R, W, back):
    """Erosão hidráulica: cada gota desce o relevo, cava onde corre depressa e larga o que carrega onde freia."""
    np.random.seed(seed); H, L = h.shape; br = R.shape[0]
    for _ in range(n):
        x = np.random.random() * (L - 3) + 1; y = np.random.random() * (H - 3) + 1; dx = dy = 0.; v = 1.; water = 1.; sed = 0.
        for _ in range(life):
            i, j = int(y), int(x); u, w = x - j, y - i; a, b, c, d = h[i, j], h[i, j + 1], h[i + 1, j], h[i + 1, j + 1]
            gx = (b - a) * (1 - w) + (d - c) * w; gy = (c - a) * (1 - u) + (d - b) * u; here = a * (1 - u) * (1 - w) + b * u * (1 - w) + c * (1 - u) * w + d * u * w
            dx = dx * inertia - gx * (1 - inertia); dy = dy * inertia - gy * (1 - inertia); l = math.sqrt(dx * dx + dy * dy)
            if l < 1e-7: break
            dx /= l; dy /= l; nx, ny = x + dx, y + dy
            if nx < 1 or ny < 1 or nx > L - 3 or ny > H - 3: break
            p, q = int(ny), int(nx); u2, w2 = nx - q, ny - p; new = h[p, q] * (1 - u2) * (1 - w2) + h[p, q + 1] * u2 * (1 - w2) + h[p + 1, q] * (1 - u2) * w2 + h[p + 1, q + 1] * u2 * w2; dh = new - here
            c0 = min(max(-dh, .008) * v * water * cap, .12)
            if sed > c0 or dh > 0:
                m = min(min(dh, sed) if dh > 0 else (sed - c0) * drop, .05); sed -= m
                for (a1, b1, f) in ((i, j, (1 - u) * (1 - w)), (i, j + 1, u * (1 - w)), (i + 1, j, (1 - u) * w), (i + 1, j + 1, u * w)): h[a1, b1] += m * f * mask[a1, b1]; back[a1, b1] += m * f
            else:
                m = min((c0 - sed) * dig, -dh * .5)
                for t in range(br):
                    a1, b1 = i + R[t, 0], j + R[t, 1]
                    if 0 <= a1 < H and 0 <= b1 < L: g = m * W[t] * mask[a1, b1]; h[a1, b1] -= g; back[a1, b1] -= g; sed += g
            v = min(math.sqrt(max(v * v * .9 - dh * grav, .01)), 3.); water *= 1 - evap; x, y = nx, ny


@nb.njit(cache=True)
def slump(h, mask, tan, n):
    """Encosta mais íngreme que o entulho aguenta escorrega para o vizinho mais baixo."""
    H, L = h.shape
    for it in range(n):
        for i in range(1, H - 1):
            for j in range(1, L - 1):
                best = 0.; a = b = 0
                for di in (-1, 0, 1):
                    for dj in (-1, 0, 1):
                        if di or dj:
                            e = (h[i, j] - h[i + di, j + dj]) / math.sqrt(di * di + dj * dj) - tan[i, j]
                            if e > best: best = e; a = di; b = dj
                if best > 0: m = best * .28 * min(mask[i, j], mask[i + a, j + b]); h[i, j] -= m; h[i + a, j + b] += m


@nb.njit(cache=True)
def flow(h, order):
    """Quanta água passa por cada ponto: da mais alta para a mais baixa, dividida pelos vizinhos de baixo."""
    H, L = h.shape; A = np.ones((H, L), np.float64)
    for k in order:
        i, j = k // L, k % L
        if i < 1 or j < 1 or i > H - 2 or j > L - 2: continue
        t = 0.
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                if di or dj:
                    e = (h[i, j] - h[i + di, j + dj]) / math.sqrt(di * di + dj * dj)
                    if e > 0: t += e ** 3
        if t <= 0: continue
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                if di or dj:
                    e = (h[i, j] - h[i + di, j + dj]) / math.sqrt(di * di + dj * dj)
                    if e > 0: A[i + di, j + dj] += A[i, j] * e ** 3 / t
    return A


@nb.njit(cache=True)
def downhill(h, order):
    """Para cada ponto, o vizinho mais íngreme abaixo; e quantos pontos desaguam nele. Assim o rio é uma linha só."""
    H, L = h.shape; to = np.full(H * L, -1, np.int64); A = np.ones(H * L, np.float64)
    for k in order:
        i, j = k // L, k % L
        if i < 1 or j < 1 or i > H - 2 or j > L - 2: continue
        best = 0.
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                if di or dj:
                    e = (h[i, j] - h[i + di, j + dj]) / math.sqrt(di * di + dj * dj)
                    if e > best: best = e; to[k] = (i + di) * L + j + dj
        if to[k] >= 0: A[to[k]] += A[k]
    return to, A


def rivers(F, c, west, north, D, start, say):
    """Traça os rios da nascente à saída do mapa, alisa, dá largura pela água que recebem e cava o leito no relevo.
    Devolve o relevo e um mapa: distância com sinal até o meio do rio (+ à direita de quem desce), meia largura e queda."""
    ny, nx = F.shape; G = fill(gaussian_filter(F, .8), None, 1e-3); to, A = downhill(G, np.argsort(-G, axis=None)); A = A * c * c / 1e6; big = A >= start; up = np.zeros(ny * nx, bool); up[to[big & (to >= 0)]] = True; heads = np.nonzero(big & ~up)[0]
    chains = []
    for k in heads:
        q = [k]
        while to[q[-1]] >= 0: q.append(to[q[-1]])
        chains.append(q)
    chains.sort(key=len, reverse=True); seen = np.zeros(ny * nx, bool); P = []
    for q in chains:
        n = next((i for i, k in enumerate(q) if seen[k]), None); own = q if n is None else q[:n + 1]; seen[own] = True
        if len(own) * c < 260: continue
        q = own if n is None else q[:n + 3]; q = np.array(q); x = west + (q % nx) * c; y = north - (q // nx) * c; z = F.ravel()[q]; a = np.maximum.accumulate(A[q])
        pad = lambda v, r: gaussian_filter1d(np.r_[2 * v[0] - v[r:0:-1], v, 2 * v[-1] - v[-2:-r - 2:-1]], r / 3)[r:-r] if len(v) > r + 2 else v                                          # alisa sem soltar as pontas
        r = 15; x, y = pad(x, r), pad(y, r); l = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]; t = np.arange(0, l[-1], 2.); x, y = np.interp(t, l, x), np.interp(t, l, y)
        if P:                                                                                                                                                                               # o afluente acaba onde encosta no rio maior, em vez de correr trançado com ele
            M = np.concatenate(P); d, i = cKDTree(M[:, :2]).query(np.c_[x, y]); hit = np.nonzero(d < M[i, 3] + 16)[0]
            if len(hit):
                n = hit[0]; j = i[n]; e = min(j + 14, len(M) - 1); e = e if np.hypot(*(M[e, :2] - M[j, :2])) < 60 else j; m = max(int(np.hypot(M[e, 0] - x[n], M[e, 1] - y[n]) / 2), 2); v = np.linspace(0, 1, m); x = np.r_[x[:n], x[n] + (M[e, 0] - x[n]) * v]; y = np.r_[y[:n], y[n] + (M[e, 1] - y[n]) * v]; t = np.arange(len(x)) * 2.
                if len(x) < 110: continue
        z = map_coordinates(F, [(north - y) / c, (x - west) / c], order=1, mode='nearest'); z = np.minimum.accumulate(z); z = gaussian_filter1d(z, 12, mode='nearest'); z = np.minimum.accumulate(z) - .8
        w = np.clip(3.2 * np.interp(t, l, pad(np.log10(a), r)) + 3.4, 2, 13) * np.clip(.35 + t / 260, 0, 1); w *= 1 + .16 * np.sin(t / 37 + len(P)) + .1 * np.sin(t / 17.3)
        fx, fy = np.gradient(x), np.gradient(y); f = np.hypot(fx, fy); g = np.clip(-np.gradient(z) / 2, 0, 1); P.append(np.stack([x, y, z, w, fx / f, fy / f, gaussian_filter1d(g, 8, mode='nearest')], 1))
    P = np.concatenate(P); GX, GY = np.meshgrid(west + np.arange(nx) * c, north - np.arange(ny) * c); d, i = cKDTree(P[:, :2]).query(np.c_[GX.ravel(), GY.ravel()], workers=2, distance_upper_bound=90); ok = i < len(P); q = P[np.minimum(i, len(P) - 1)]
    d = np.where(ok, d, 90).reshape(ny, nx); X, Y, z, w, fx, fy, g = (v.reshape(ny, nx) for v in q.T); side = np.sign((GX - X) * fy - (GY - Y) * fx); side[side == 0] = 1; far = ease((D - 26) / 30)                                         # perto da estrada passa por baixo dela
    bed = z + np.maximum(d - w - .7 * c, 0) * .05; k = (1 - ease((d - w - .7 * c) / (4.2 * c))) * far * ok.reshape(ny, nx); F = F + (bed - F) * k; sd = np.clip(side * d * 2 + 128, 1, 255); half = np.where(ok.reshape(ny, nx), w * far, 0)
    say('rios', len(chains), 'trechos', 'pontos', len(P), 'meia largura %.1f a %.1f m' % (P[:, 3].min(), P[:, 3].max()))
    return F, np.stack([sd, half * 16, np.clip(g, 0, 1) * 255], -1).round().astype('u1'), np.maximum(half - d, -60)


@nb.njit(cache=True)
def fill(h, order, eps):
    """Tapa os buracos sem saída para a água achar o caminho (Priority-Flood simples, por varredura)."""
    H, L = h.shape; w = np.full((H, L), 1e9); w[0] = h[0]; w[-1] = h[-1]; w[:, 0] = h[:, 0]; w[:, -1] = h[:, -1]
    for it in range(60):
        ch = False
        for s in range(4):
            I = range(1, H - 1) if s < 2 else range(H - 2, 0, -1); J = range(1, L - 1) if s % 2 == 0 else range(L - 2, 0, -1)
            for i in I:
                for j in J:
                    if w[i, j] > h[i, j]:
                        m = min(w[i - 1, j], w[i + 1, j], w[i, j - 1], w[i, j + 1], w[i - 1, j - 1], w[i - 1, j + 1], w[i + 1, j - 1], w[i + 1, j + 1]) + eps; q = h[i, j] if h[i, j] >= m else m
                        if q < w[i, j]: w[i, j] = q; ch = True
        if not ch: break
    return w


def noise(shape, cell, lo, hi, beta, rng):
    """Ruído fractal com ondas entre lo e hi metros."""
    fy = np.fft.fftfreq(shape[0], cell)[:, None]; fx = np.fft.rfftfreq(shape[1], cell)[None]; f = np.hypot(fx, fy); a = np.where((f > 1 / hi) & (f < 1 / lo), np.maximum(f, 1e-9) ** -beta, 0)
    n = np.fft.irfft2(a * np.exp(2j * np.pi * rng.random(a.shape)), s=shape); return (n / n.std()).astype('f4')


# ---------------------------------------------------------------- foto
def scene_url(tile, date):
    p = f'{tile}/{date[:4]}/{int(date[4:6])}/'; t = get(f'{COGS[:COGS.index("sentinel-s2")]}?list-type=2&delimiter=/&prefix=sentinel-s2-l2a-cogs/{p}').decode()
    k = [x for x in re.findall(r'<Prefix>([^<]+)</Prefix>', t) if date in x]; return [COGS[:COGS.index('sentinel-s2')] + x for x in k]


def photo(tid, bounds, W, H, tag, nd=False):
    """Mosaico das cenas numa caixa; com várias datas, fica a mais escura de cada ponto (nuvem é clara)."""
    p = os.path.join(CACHE, f'{tid}-{tag}.npz')
    if os.path.exists(p): d = np.load(p); return d['rgb'], d['ndvi'], float(d['el']), float(d['az'])
    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='40', GDAL_HTTP_MAX_RETRY='4', GDAL_HTTP_RETRY_DELAY='1', VSI_CACHE='TRUE', GDAL_CACHEMAX='256')
    import rasterio
    from rasterio.warp import reproject, Resampling
    from rasterio.transform import from_bounds
    jobs = [(u, k) for k, (tile, dates) in enumerate(TRACKS[tid]['sat']) for d in dates.split() for u in scene_url(tile, d)]; T = from_bounds(*bounds, W, H)

    def band(url, file, n, dtype):
        out = np.zeros((n, H, W), dtype)
        with rasterio.open(url + file) as s:
            for i in range(n): reproject(rasterio.band(s, i + 1), out[i], src_nodata=0, dst_transform=T, dst_crs='EPSG:4326', resampling=Resampling.cubic if W < 2500 and tag == 'perto' else Resampling.average)
        return out

    def scene(j):
        u, k = j
        try:
            a = band(u, 'TCI.tif', 3, 'uint8'); v = np.zeros((H, W), 'f4')
            if nd: r, i = band(u, 'B04.tif', 1, 'uint16')[0].astype('f4'), band(u, 'B08.tif', 1, 'uint16')[0].astype('f4'); v = (i - r) / np.maximum(i + r, 1)
            m = json.loads(get(u + u.rstrip('/').split('/')[-1] + '.json'))['properties']; return k, a, v, m.get('view:sun_elevation', 50), m.get('view:sun_azimuth', 150)
        except Exception as e: print('  cena pulada', u[-26:], type(e).__name__); return None
    with cf.ThreadPoolExecutor(6) as ex: S = [x for x in ex.map(scene, jobs) if x]
    rgb = np.zeros((3, H, W), 'uint8'); ndvi = np.zeros((H, W), 'f4')
    for k in range(len(TRACKS[tid]['sat'])):
        g = [x for x in S if x[0] == k]
        if not g: continue
        A = np.stack([x[1] for x in g]); V = np.stack([x[2] for x in g]); lum = A.sum(1).astype('f4'); lum[lum == 0] = 1e9; n = len(g); o = np.argsort(lum, 0)[max((lum < 1e9).sum(0).min() // 3, 0) if n > 2 else 0]
        a = np.take_along_axis(A, o[None, None].repeat(3, 1), 0)[0]; v = np.take_along_axis(V, o[None], 0)[0]; hole = rgb.sum(0) == 0; rgb[:, hole] = a[:, hole]; ndvi[hole] = v[hole]
    hole = rgb.sum(0) == 0
    if hole.any() and not hole.all(): ix = distance_transform_edt(hole, return_distances=False, return_indices=True); rgb = rgb[:, ix[0], ix[1]]; ndvi = ndvi[ix[0], ix[1]]
    el, az = S[0][3], S[0][4]; np.savez_compressed(p, rgb=rgb, ndvi=ndvi, el=el, az=az); return rgb, ndvi, float(el), float(az)


def develop(rgb, hgt, cell, el, az, path, size, gain, q, tint=(1, 1, 1)):
    """Tira a sombra da hora da foto, porque a luz do jogo é outra, e clareia."""
    a = rgb.transpose(1, 2, 0).astype('f4') / 255; h = zoom(hgt, (a.shape[0] / hgt.shape[0], a.shape[1] / hgt.shape[1]), order=1); c = cell * hgt.shape[1] / a.shape[1]; gy, gx = np.gradient(gaussian_filter(h, 15 / c), c)
    z = math.radians(el); A = math.radians(az); sx, sy, sz = math.sin(A) * math.cos(z), -math.cos(A) * math.cos(z), math.sin(z); lit = (-gx * sx - gy * sy + sz) / np.sqrt(gx ** 2 + gy ** 2 + 1)
    a = a ** 1.6 * np.clip((sz + .32) / (np.clip(lit, -.05, 1) + .32), .6, 2.3)[..., None]; L = a @ np.array([.3, .6, .1], 'f4'); g = gain or .2 / max(np.median(L), 1e-3); a = a * g
    if not gain: a = a / (1 + .55 * a); L = a @ np.array([.3, .6, .1], 'f4'); a = L[..., None] + (a - L[..., None]) * .72 # lugar claro: segura o branco e a cor
    a = np.clip(a * np.array(tint, 'f4'), 0, 1) ** (1 / 1.9)
    im = Image.fromarray((a * 255).astype('uint8')).resize(size, Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6, 70, 2)); im.save(path, quality=q); return a


WIND = (.78, -.626)  # para onde o vento empurra a areia: a favor do sol do jogo, e assim a face íngreme fica na sombra
class Dunes:
    """Um campo de dunas só, no mapa todo: o mesmo vento deita todas as cristas, e a pista cruza as que encontra pela frente.
    Cada crista é uma linha de `phase` constante, que serpenteia. rows: [crista, altura, subida, descida, torção, curva] ao longo da pista, em metros."""
    def __init__(self, X, Y, T, rng):
        self.X, self.Y = X, Y; tab = np.random.default_rng(T['seed']).standard_normal((6, 128, 128)); tab = np.stack([gaussian_filter(t, .8, mode='wrap') for t in tab]); self.tab = tab / tab.std((1, 2), keepdims=True)
        self.tree = cKDTree(np.c_[X, Y]); self.s = np.arange(len(X)) * 2.5; p = self.phase(X, Y, np.zeros(len(X))); self.p = np.maximum.accumulate(p + 1e-4 * self.s); say = np.diff(p) < .4; self.slack = say.mean()
        self.rows = self.place(T, rng); tx, ty = np.gradient(X), np.gradient(Y); l = np.hypot(tx, ty); u = np.linspace(-28, 28, 15)
        for r in self.rows:                                                                                                                                                               # por onde a crista passa de um lado ao outro da pista
            i = min(round(r[0] / 2.5), len(X) - 1); ax, ay = tx[i] / l[i], ty[i] / l[i]; at = np.interp(r[0], self.s, self.p); d = np.zeros(len(u))
            for _ in range(12): d += (at - self.phase(X[i] + ax * d + ay * u, Y[i] + ay * d - ax * u, np.abs(u))) * .9
            c, k, _ = np.polyfit(u, d, 2); r += [round(float(np.clip(k, -.6, .6)), 3), round(float(np.clip(c, -.012, .012)), 5)]
        far = np.random.default_rng(T['seed'] + 9); before, after = [], []; s = -30.                                                                                                       # dunas fora da pista, para trás e para a frente
        while s > -30000: h = far.uniform(42, 88); l, l2 = h / far.uniform(.3, .38), h / .56; before.append([s - l2, h, l, l2]); s -= l + l2 + far.uniform(4, 40)
        s = self.s[-1] + 30
        while s < self.s[-1] + 30000: h = far.uniform(42, 88); l, l2 = h / far.uniform(.3, .38), h / .56; after.append([s + l, h, l, l2]); s += l + l2 + far.uniform(4, 40)
        self.all = np.array(before[::-1] + [r[:4] for r in self.rows] + after); self.cut = (self.all[:-1, 0] + self.all[:-1, 3] + self.all[1:, 0] - self.all[1:, 2]) / 2

    def n(self, k, x, y, size): return map_coordinates(self.tab[k], [(y / size) % 128, (x / size) % 128], order=3, mode='grid-wrap')

    def phase(self, x, y, D):                                                                                                                                                             # quanto o vento já andou, com a crista entortando mais longe da pista
        k = ease((D - 30) / 260); return x * WIND[0] + y * WIND[1] + (.45 + .55 * k) * (24 * self.n(0, x, y, 330) + 9 * self.n(1, x, y, 130)) + ease((D - 250) / 900) * 130 * self.n(4, x, y, 900)

    def place(self, T, rng):
        small, big, king, up, down = T['ridges']; rows = []; s = 45.; n = 0; starts = [self.s[-1] * i / 5 for i in range(1, 5)]
        while True:
            h = king * rng.uniform(.9, 1.06) if n % 5 == 4 else small + (big - small) * (((n * 2) % 5) / 4 * .7 + .3 * rng.random()); l, l2 = h / (up * rng.uniform(.88, 1.1)), h / (down * rng.uniform(.94, 1.06)); end = s + l + l2
            if end > self.s[-1] - 90: return rows
            pad = next((p for p in starts if s < p + 12 and end > p - 50), None)
            if pad: s = pad + 12; starts.remove(pad); continue
            rows.append([round(s + l, 1), round(h, 1), round(l, 1), round(l2, 1)]); s = end + 3 + 26 * rng.random() ** 2; n += 1

    def height(self, x, y):
        D = self.tree.query(np.c_[np.ravel(x), np.ravel(y)], workers=2)[0].reshape(np.shape(x)); p = self.phase(x, y, D); s = np.interp(p, self.p, self.s); s = s + np.minimum(p - self.p[0], 0) + np.maximum(p - self.p[-1], 0); r = self.all[np.searchsorted(self.cut, s)]
        k = ease((D - 28) / 170); tall = 1 + k * (-.1 + .2 * np.clip(self.n(2, x, y, 260), -1.6, 1.6) + .16 * np.clip(self.n(3, x, y, 800), -1.5, 1.5)); return duna(s - r[..., 0], r[..., 1], r[..., 2], r[..., 3]) * np.clip(tall, .35, 1.08)


def duna(x, h, l, l2):
    """Corte de uma duna: pé macio, subida que aperta até a crista, um palmo arredondada, e a queda que se deita no fim. A mesma conta está em road.js."""
    d = (np.sqrt(x * x + 4) - 2) / np.where(x < 0, l, l2); return h * np.clip(1 - d, 0, 1) ** 1.35


# ---------------------------------------------------------------- pista
def build(tid):
    t0 = time.time(); T = TRACKS[tid]; rng = np.random.default_rng(T['seed']); say = lambda *a: print(f'[{tid} {time.time() - t0:4.0f}s]', *a, flush=True)
    P = polyline(tid); lon0, lat0 = P[:, 0].mean(), P[:, 1].mean(); mx, my = 111320 * math.cos(math.radians(lat0)), 110574 + 1110 * math.sin(math.radians(lat0)) ** 2
    X, Y = (P[:, 0] - lon0) * mx, (P[:, 1] - lat0) * my; s = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y)))]; t = np.arange(0, s[-1], 2.5); X, Y = np.interp(t, s, X), np.interp(t, s, Y)
    if 'cut' in T: a, b = T['cut']; X, Y = X[int(a / 2.5):b and int(b / 2.5)], Y[int(a / 2.5):b and int(b / 2.5)]
    if 'calm' in T: dx, dy = np.diff(smooth(X, 22)), np.diff(smooth(Y, 22)); w = math.atan2(WIND[1], WIND[0]); h = np.unwrap(np.arctan2(dy, dx)); h = w + (h - w - 2 * math.pi * round((np.median(h) - w) / 2 / math.pi)) * T['calm']; l = np.hypot(dx, dy); X, Y = np.r_[0, np.cumsum(np.cos(h) * l)], np.r_[0, np.cumsum(np.sin(h) * l)]
    if 'weave' in T:
        wide, long = T['weave']; X, Y = smooth(X, 60), smooth(Y, 60); dx, dy = np.gradient(X), np.gradient(Y); l = np.hypot(dx, dy); q = np.cumsum(l); off = wide * np.sin(q / long * 2 * math.pi + 1.3 * np.sin(q / 730)) * (.72 + .28 * np.sin(q / 510)) * ease(q / 120) * ease((q[-1] - q) / 120)
        X, Y = X - dy / l * off, Y + dx / l * off; s = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y)))]; t = np.arange(0, s[-1], 2.5); X, Y = np.interp(t, s, X), np.interp(t, s, Y)
    X, Y = smooth(X, 3.2), smooth(Y, 3.2); X, Y = relax(X, Y, 2.5, T['radius']); s = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y)))]; t = np.arange(0, s[-1], 2.5); X, Y = np.interp(t, s, X), np.interp(t, s, Y); N = len(X)
    X, Y = X + T.get('shift', (0, 0))[0], Y + T.get('shift', (0, 0))[1]; lakes = [(int(a * N), min(int(b * N), N - 1)) for a, b in T.get('lake', [])]
    for a, b in lakes:                                                                                                                                                                    # no gelo a estrada real vira um caminho liso com curvas largas em S
        i = np.arange(N); w = ease((i - a + 30) / 60) * ease((b + 30 - i) / 60) if a else ease((b + 30 - i) / 60); w = w if b < N - 1 else ease((i - a + 30) / 60); SX, SY = smooth(X, 70), smooth(Y, 70); dx, dy = np.gradient(SX), np.gradient(SY); l = np.hypot(dx, dy); q = np.cumsum(l)
        ph = (q - q[a]) / (345 + 45 * np.sin(q / 610)) * 2 * math.pi; off = 62 * np.sin(ph) * ease((i - a) / 40) * ease((b - i) / 40); X, Y = X + (SX - X) * w - dy / l * off, Y + (SY - Y) * w + dx / l * off
    if lakes:
        s = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y)))]; marks = [(s[a], s[b]) for a, b in lakes]; f = s[-1]; t = np.arange(0, s[-1], 2.5); X, Y = np.interp(t, s, X), np.interp(t, s, Y); X, Y = relax(smooth(X, 3), smooth(Y, 3), 2.5, T['radius'])
        s = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y)))]; t = np.arange(0, s[-1], 2.5); X, Y = np.interp(t, s, X), np.interp(t, s, Y); N = len(X); lakes = [(round(a / f * (N - 1)), round(b / f * (N - 1))) for a, b in marks]
    cx, cy = (X.min() + X.max()) / 2, (Y.min() + Y.max()) / 2; X -= cx; Y -= cy; lon0 += cx / mx; lat0 += cy / my; LON = lambda x: lon0 + x / mx; LAT = lambda y: lat0 + y / my
    m = T['margin']; c = T['cell']; nx, ny = int((X.max() - X.min() + 2 * m) / c) // 2 * 2 + 1, int((Y.max() - Y.min() + 2 * m) / c) // 2 * 2 + 1; west, north = -(nx - 1) / 2 * c, (ny - 1) / 2 * c
    gx, gy = west + np.arange(nx) * c, north - np.arange(ny) * c; GX, GY = np.meshgrid(gx, gy); far = 20000.; near = tiles(LON(west) - .01, LAT(-north) - .01, LON(-west) + .01, LAT(north) + .01, 14)
    B = near(LON(GX), LAT(GY), 3).astype('f8'); B = gaussian_filter(B, 20 / c)
    if 'ridges' in T: B = gaussian_filter(B, 90 / c); sand = Dunes(X, Y, T, rng)
    say('estrada', round(N * 2.5), 'm, mapa', nx, 'x', ny, 'relevo', round(B.min()), round(B.max()))

    # Altitude da estrada: a do relevo, sem serrilhado e dentro da rampa máxima
    at = lambda F, x, y: map_coordinates(F, [(north - y) / c, (x - west) / c], order=1, mode='nearest')
    alt = smooth(at(B, X, Y), 24); lo, hi = T['grade'][0] * 2.5, T['grade'][1] * 2.5
    for _ in range(900): d = np.clip(np.diff(alt), lo, hi); f = np.r_[0, np.cumsum(d)]; f += (alt - f).mean(); alt = smooth(alt * .45 + f * .55, 3)
    for a, b in lakes: alt[a:b + 1] = np.median(alt[a:b + 1])
    for _ in range(300 if lakes else 0):                                                                                                                                                  # o gelo é plano; o resto se ajusta a ele
        d = np.clip(np.diff(alt), lo, hi); f = np.r_[0, np.cumsum(d)]; f += (alt - f).mean(); alt = smooth(alt * .5 + f * .5, 3)
        for a, b in lakes: alt[a:b + 1] = np.median(alt[a:b + 1])
    for _ in range(0 if lakes else 3): d = np.clip(np.diff(alt), lo, hi); f = np.r_[0, np.cumsum(d)]; alt = smooth(f + (alt - f).mean(), 4)
    say('altitude', round(alt[0]), 'a', round(alt[-1]), 'rampa %.3f %.3f' % (np.diff(alt).min() / 2.5, np.diff(alt).max() / 2.5))

    rows = sand.rows if 'ridges' in T else []; base = alt
    if rows: v = np.arange(N) * 2.5; alt = alt + np.max([duna(v - r[0], *r[1:4]) for r in rows], 0); say('dunas na pista', len(rows), 'altura', min(r[1] for r in rows), 'a', max(r[1] for r in rows), 'torção até', max(abs(r[4]) for r in rows), 'contra o vento %.3f' % sand.slack)

    # Lado da montanha: +1 à direita de quem desce, -1 à esquerda, perto de 0 no meio das curvas fechadas
    tx, ty = np.gradient(X), np.gradient(Y); l = np.hypot(tx, ty); tx /= l; ty /= l; S = gaussian_filter(B, 50 / c); sy, sx = np.gradient(S, c); ux, uy = at(sx, X, Y), -at(sy, X, Y); g = np.hypot(ux, uy); side = (ux * ty - uy * tx) / np.maximum(g, .02)
    k = np.gradient(smooth(np.unwrap(np.arctan2(ty, tx)), 3)); turn = np.cumsum(k); peak = np.abs(smooth(k, 3)); apex = []                                                                   # curvas de mais de 115 graus em 80 m
    for i in np.argsort(-peak):
        if peak[i] < math.radians(3): break
        v = turn[min(i + 16, N - 1)] - turn[max(i - 16, 0)]
        if abs(v) > math.radians(115) and all(abs(i - j) > 14 for j, _ in apex): apex.append((int(i), v))
    apex.sort()
    if T['side']: side = np.full(N, float(T['side'])); flips = []
    else:                                                                                                                                                                                # entre duas voltas o lado é um só: vale a maioria
        cuts = [0] + [i for i, _ in apex] + [N]; sg = np.zeros(N)
        for a, b in zip(cuts, cuts[1:]):
            q = side[a + 6:b - 6] if b - a > 20 else side[a:b]; sg[a:b] = 1 if q.sum() > 0 else -1
            if b - a > 130: f = np.where(smooth(side[a:b], 22) * sg[a] < -.35, -sg[a], sg[a]); sg[a:b] = np.where(smooth(f, 14) > 0, 1, -1)                                                # vira de lado no meio só se durar
        flips = [i for i, _ in apex if sg[max(i - 3, 0)] * sg[min(i + 3, N - 1)] < 0]; side = np.clip(smooth(sg, 4.5) * 1.1, -1, 1)
    say('curvas fechadas', len(apex), 'com troca de lado', [round(i * 2.5) for i in flips], 'lado esquerdo %.0f%%' % ((side < 0).mean() * 100))

    # Distância até a estrada, e até a segunda perna quando as curvas se empilham
    cuts = [0] + [i for i, _ in apex] + [N - 1]; legs = [(a, b) for a, b in zip(cuts, cuts[1:]) if b > a]; D = np.full((ny, nx), 1e9); I = np.zeros((ny, nx), int); LEG = np.zeros((ny, nx), int); D2 = D.copy(); I2 = I.copy(); pts = np.c_[GX.ravel(), GY.ravel()]
    for q, (a, b) in enumerate(legs):
        d, i = cKDTree(np.c_[X[a:b + 1], Y[a:b + 1]]).query(pts, workers=2); d = d.reshape(ny, nx); i = i.reshape(ny, nx) + a; one = d < D; two = ~one & (d < D2)
        D2 = np.where(one, D, np.where(two, d, D2)); I2 = np.where(one, I, np.where(two, i, I2)); I = np.where(one, i, I); D = np.where(one, d, D)
    u = (GX - X[I]) * ty[I] - (GY - Y[I]) * tx[I]; w = np.sign(u) * side[I]; lev = alt[I]; floor = gaussian_filter(minimum_filter(B, size=int(1100 / c) | 1), 160 / c)

    def carve(F):
        """Abre a encosta: precipício de um lado, paredão do outro, e rampa entre pernas empilhadas."""
        if T.get('open'): e = np.maximum(D - 9, 0) * T['open'] + np.maximum(D - 120, 0) ** 1.5 * .02; return np.clip(F, lev - e, lev + e)
        e = np.maximum(D - 4, 0); dn = lev - (T['drop'][0] * (1 - np.exp(-e / 9)) + T['drop'][1] * e); up = lev + T['wall'][0] * (1 - np.exp(-e / 8)) + T['wall'][1] * e
        a = np.minimum(F, np.maximum(dn, np.minimum(floor + 4, lev - 18))); b = np.maximum(F, up); flat = np.clip(F, lev - e * .5, lev + e * .35)
        one = np.where(w < 0, flat + (a - flat) * np.clip(-w * 1.3, 0, 1), flat + (b - flat) * np.clip(w * 1.3, 0, 1)); f0, f1 = T['fade']; k = np.where(w < 0, ease((D - f0) / (f1 - f0)), ease((D - 40) / (f0 * 1.1 - 40))); one = one + (F - one) * k
        f = np.clip((D - 5) / np.maximum(D + D2 - 10, 1), 0, 1); two = lev + (alt[I2] - lev) * f; return one + (two - one) * ease((210 - D - D2) / 70)
    beyond = ((I == 0) & ((GX - X[0]) * tx[0] + (GY - Y[0]) * ty[0] < -c)) | ((I == N - 1) & ((GX - X[-1]) * tx[-1] + (GY - Y[-1]) * ty[-1] > c)); blue = np.where(beyond, 255, np.clip(np.round(D * 4), 0, 255)).astype('u1')   # depois das pontas não há estrada
    F = B.copy()
    if rows: F = base[I] + (F - base[I]) * ease((D - 25) / 170) + sand.height(GX, GY)
    roughness = np.clip(D / 70 - .25, 0, 1); roughness *= roughness * (3 - 2 * roughness)
    slope = np.hypot(*np.gradient(gaussian_filter(F, 30 / c), c)); ridge = 1 - 2 * np.abs(np.tanh(noise(F.shape, c, 60, 900, 2.1, rng) * .7)); fine = noise(F.shape, c, 2.2 * c, 220, 1.7, rng)
    amp = T['rough'][0] + T['rough'][1] * np.clip(slope, 0, 1.6); F += roughness * amp * (ridge * .9 + fine * .5)
    if T['strata']:                                                                                                                                                                       # camadas: degraus de pedra na encosta
        st = 52.; warp = noise(F.shape, c, 200, 2500, 2.2, rng) * 9; q = (F + warp) / st; i = np.floor(q); f = q - i; f = np.where(f < .5, .5 * (2 * f) ** 3.2, 1 - .5 * (2 - 2 * f) ** 3.2); F += (i * st + f * st - warp - F) * T['strata'] * .85 * np.clip(slope * 2.2 - .3, 0, 1) * roughness
    if T.get('ripple'):                                                                                                                                                                   # dunas menores: subida longa contra o vento, queda curta a favor
        ph = (GX * .93 - GY * .36) / 92 + noise(F.shape, c, 160, 1500, 2, rng) * .55; f = ph % 1; f = np.where(f < .7, ease(f / .7), 1 - ease((f - .7) / .3)); F += T['ripple'] * (f - .5) * np.clip(.7 + .6 * noise(F.shape, c, 200, 1200, 2, rng), .1, 2) * np.clip(D / 50 - .3, 0, 1)
    ice = np.zeros(F.shape)
    if lakes:                                                                                                                                                                             # bacia plana em volta das curvas, com margem irregular
        wob = noise(F.shape, c, 120, 1400, 2, rng) * 34
        for a, b in lakes:
            d = cKDTree(np.c_[X[a:b + 1], Y[a:b + 1]]).query(pts, workers=2)[0].reshape(ny, nx) + wob - 190; d = np.where(D < 30, np.minimum(d, np.where((I >= a) & (I <= b), -60, d)), d); F = F + (alt[a:b + 1].mean() - .1 - F) * (1 - ease((d + 4) / 340)); ice = np.maximum(ice, 1 - ease((d + 34) / 40))
    F = carve(F); start = F.copy(); say('encosta aberta')

    # Erosão em unidades de célula
    hold = np.clip((D - 15) / 45, 0, 1); hold = (hold * hold * (3 - 2 * hold)); edge = np.minimum.reduce([GX - west, -west - GX, north - GY, GY + north]); hold *= ease(edge / 160) * (1 - np.clip(ice * 2, 0, 1)); h = F / c; r = 3; o = [(i, j) for i in range(-r, r + 1) for j in range(-r, r + 1) if i * i + j * j <= r * r]; W = np.array([r + .5 - math.hypot(i, j) for i, j in o]); W /= W.sum(); back = np.zeros_like(h); R = np.array(o)
    n = int(nx * ny * T['drops']); erode(h, hold, n, 90, T['seed'], .06, .09, .34, .25, .012, 2.5, R, W, back); say('erosão', n, 'gotas')
    tan = np.full(h.shape, math.tan(math.radians(T['talus']))); tan *= 1 + .16 * np.clip(noise(h.shape, c, 80, 900, 2, rng), -1, 1); slump(h, hold, tan, 26); erode(h, hold, n // 3, 70, T['seed'] + 1, .04, .06, .25, .3, .016, 2.5, R, W, back)
    F = h * c; F = np.where(D < 15, start, F); wide = tiles(LON(-far) - .05, LAT(-far) - .05, LON(far) + .05, LAT(far) + .05, 11); far_at = (lambda lo, la: wide(lo, la) + sand.height((lo - lon0) * mx, (la - lat0) * my)) if rows else wide; k = ease((edge - 20) / 260); F = far_at(LON(GX), LAT(GY)) * (1 - k) + F * k
    say('mudou em média %.1f m, no máximo %.0f m' % (np.abs(F - start).mean(), np.abs(F - start).max()))
    G = gaussian_filter(F, .8); G = fill(G, None, 1e-3); A = flow(G, np.argsort(-G, axis=None)) * c * c; water = np.clip((np.log10(A) - 3.6) / 3.2, 0, 1); water = ice if T.get('open') else water; dep = np.clip(gaussian_filter(back * c, 1.2) / 6 * .5 + .5, 0, 1); say('fluxo de água, bacia máxima %.1f km²' % (A.max() / 1e6))

    if not T.get('open'):                                                                                                                                                                  # rios de verdade, com leito próprio
        F, river, wet = rivers(F, c, west, north, D, T.get('spring', .55), say); Image.fromarray(river).save(f'{OUT}/{tid}-r.png', optimize=True)

    # Fotos
    bn = (LON(west), LAT(-north), LON(-west), LAT(north)); W1, H1 = round((nx - 1) * c / 9), round((ny - 1) * c / 9); rgb, nd, el, az = photo(tid, bn, W1, H1, 'perto', True); k = 1536 / max(W1, H1); big = (round(W1 * k), round(H1 * k))
    a = develop(rgb, F, c, el, az, f'{OUT}/{tid}.jpg', big, T.get('gain'), 82, T.get('tint', (1, 1, 1))); say('foto perto', rgb.shape, 'sol', round(el), 'verde médio %.2f' % nd.mean())
    nf = 512; fc = 2 * far / (nf - 1); fx = -far + np.arange(nf) * fc; FX, FY = np.meshgrid(fx, -fx); FF = far_at(LON(FX), LAT(FY)); bf = (LON(-far - fc / 2), LAT(-far - fc / 2), LON(far + fc / 2), LAT(far + fc / 2)); rf, _, el, az = photo(tid, bf, 1024, 1024, 'longe'); develop(rf, FF, fc, el, az, f'{OUT}/{tid}-f.jpg', (1024, 1024), T.get('gain'), 80, T.get('tint', (1, 1, 1))); say('foto longe')

    if rows:                                                                                                                                                                              # a foto é de outro pedaço do deserto: fica só a luz das dunas, na cor da areia
        for f, q in ((f'{OUT}/{tid}.jpg', 82), (f'{OUT}/{tid}-f.jpg', 80)): g = np.asarray(Image.open(f).convert('L')).astype('f4'); g = gaussian_filter(g, 1.2); g = np.clip((g - g.mean()) / g.std() * .13 + 1, .55, 1.4); Image.fromarray(np.clip(g[..., None] * np.array([205, 152, 92]), 0, 255).astype('u1')).save(f, quality=q)

    # Arquivos
    def pack(h, path, blue=None):
        lo = math.floor(h.min()) - 1; sc = max((h.max() - lo + 1) / 65535, .125); v = np.round((h - lo) / sc).astype('u2'); b = np.zeros_like(v, 'u1') if blue is None else blue; Image.fromarray(np.stack([(v >> 8).astype('u1'), (v & 255).astype('u1'), b], -1)).save(path, optimize=True); return lo, sc
    lo1, sc1 = pack(F, f'{OUT}/{tid}-h.png', blue); lo2, sc2 = pack(FF, f'{OUT}/{tid}-f.png')
    veg = np.clip((zoom(nd, (ny / nd.shape[0], nx / nd.shape[1]), order=1) - .12) / .68, 0, 1)
    if T.get('forest'): veg = np.clip((noise(F.shape, c, 50, 900, 1.9, rng) - .25) * .9, 0, 1) * (ice < .02) * np.clip(D / 40 - .8, 0, 1)
    M = np.stack([veg, water, dep], -1); M = (M[::2, ::2] * 255).round().astype('u1'); Image.fromarray(M).save(f'{OUT}/{tid}-m.png', optimize=True)
    q = slice(None, None, 4); b64 = lambda a, d: base64.b64encode(np.asarray(a).astype(d).tobytes()).decode(); route = np.stack([X[q] * 4 + 32768, -Y[q] * 4 + 32768, base[q] * 10], 1).round()
    open(f'{OUT}/{tid}.js', 'w').write('// Gerado por tools/build_tracks.py. Traçado: © colaboradores do OpenStreetMap (ODbL). Relevo: Terrain Tiles (AWS).\n'
        f'(globalThis.TrackData ||= {{}}).{tid} = {{ step: 10, route: "{b64(route, "<u2")}", side: "{b64(np.round(side[q] * 100) + 128, "u1")}", turns: {json.dumps([round(i * 2.5) for i in flips])},{' ridges: ' + json.dumps(rows) + ',' if rows else ''} lakes: {json.dumps([[round(a * 2.5), round(b * 2.5)] for a, b in lakes])},\n'
        f'  near: {{ cell: {c:g}, nx: {nx}, ny: {ny}, low: {lo1}, unit: {sc1:.6f} }}, far: {{ cell: {fc:.4f}, nx: {nf}, ny: {nf}, low: {lo2}, unit: {sc2:.6f} }}, photo: {list(big)} }};\n')
    np.savez(os.path.join(CACHE, f'{tid}-out.npz'), F=F, D=D, water=water, dep=dep, veg=veg, X=X, Y=Y, alt=alt, side=side, west=west, north=north, c=c, apex=np.array(flips))
    say({f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in sorted(os.listdir(OUT)) if f.startswith(tid)})


if __name__ == '__main__':
    for tid in (TRACKS if len(sys.argv) < 2 or sys.argv[1] == 'todas' else [sys.argv[1]]): build(tid)
