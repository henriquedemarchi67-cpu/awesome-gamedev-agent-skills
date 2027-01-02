"""Gera uma montanha inteira: relevo com erosão, pistas, teleféricos, mata, pedras e parque de saltos.

Uso: python3 tools/build_mountain.py            -> escreve web/maps/alva.js
     python3 tools/build_mountain.py previa.png -> também desenha uma prévia

x cresce para leste, z cresce para o sul (para baixo na tela); alturas em metros. Precisa de numpy, scipy, numba e pillow.
"""
import base64, hashlib, heapq, json, pickle, sys, tempfile, zlib
from pathlib import Path
import numpy as np
from numba import njit
from scipy.ndimage import gaussian_filter, map_coordinates, zoom
from scipy.spatial import cKDTree

N, CELL = 1024, 3.0
SIZE = N * CELL
SEED = 11
rng = np.random.default_rng(SEED)
Z, X = np.meshgrid(np.arange(N) * CELL, np.arange(N) * CELL, indexing="ij")


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(wave, seed):
    """Ruído suave de média zero, com detalhes do tamanho `wave` em metros."""
    n = max(int(SIZE / wave) + 4, 5)
    g = np.random.default_rng(seed).normal(size=(n, n))
    c = np.arange(N) * CELL / wave + 1
    return map_coordinates(g, np.meshgrid(c, c, indexing="ij"), order=3)


def fbm(wave, octaves, seed, gain=0.5):
    return sum(noise(wave / 2**k, seed + k) * gain**k for k in range(octaves))


# ---------------------------------------------------------------- forma geral: cristas que descem dos três cumes
RIDGES = [  # pontos (x, z, altura)
    [(1500, 430, 770), (1400, 760, 640), (1130, 1090, 520), (1040, 1500, 380), (900, 1950, 235)],
    [(1500, 430, 770), (1660, 800, 640), (1860, 1180, 500), (1900, 1600, 340), (1800, 2050, 200)],
    [(1500, 430, 770), (1150, 520, 690), (760, 860, 655), (560, 1250, 480), (420, 1800, 290), (400, 2400, 150)],
    [(1500, 430, 770), (1900, 520, 700), (2330, 840, 670), (2560, 1250, 480), (2680, 1800, 300), (2680, 2400, 160)],
    [(760, 860, 655), (340, 640, 600), (0, 560, 560)], [(2330, 840, 670), (2740, 640, 620), (3072, 540, 590)],
    [(1500, 430, 770), (1480, 120, 640), (1380, 0, 600)],
    [(1420, 1480, 408), (1460, 1900, 250), (1530, 2300, 130)],
]
wx, wz = X + 46 * fbm(340, 3, 1), Z + 46 * fbm(340, 3, 5)
floor = 40 + 400 * np.clip((2760 - wz) / 2330, 0, 1.1) ** 1.25
h = floor.copy()
for line in RIDGES:
    best = np.full((N, N), -1e9)
    for (ax, az, ah), (bx, bz, bh) in zip(line, line[1:]):
        dx, dz = bx - ax, bz - az
        t = np.clip(((wx - ax) * dx + (wz - az) * dz) / (dx * dx + dz * dz), 0, 1)
        d = np.hypot(wx - ax - t * dx, wz - az - t * dz)
        best = np.maximum(best, ah + (bh - ah) * t - 0.56 * (np.sqrt(d * d + 900) - 30))
    k = 16.0
    h = k * np.logaddexp(h / k, best / k)
alt = smooth(120, 620, h)
ridged = 1 - np.abs(fbm(260, 4, 20))
h += alt * 34 * (ridged - 0.4) + (0.35 + alt) * 7 * fbm(120, 3, 30) + 9 * fbm(420, 2, 40) * (1 - alt)
vill = np.exp(-(((X - 1540) / 330) ** 2 + ((Z - 2790) / 190) ** 2))
h = h * (1 - vill * 0.9) + 52 * vill * 0.9


@njit(cache=True)
def erode(h, drops, seed):
    """Erosão por gotas: cada uma desce, leva material onde corre e larga onde para."""
    np.random.seed(seed)
    n = h.shape[0]
    for _ in range(drops):
        x, y = np.random.random() * (n - 3) + 1, np.random.random() * (n - 3) + 1
        dx = dy = sed = 0.0
        vel, water = 1.0, 1.0
        for _ in range(70):
            i, j = int(y), int(x)
            fy, fx = y - i, x - j
            a, b, c, d = h[i, j], h[i, j + 1], h[i + 1, j], h[i + 1, j + 1]
            gx, gy = (b - a) * (1 - fy) + (d - c) * fy, (c - a) * (1 - fx) + (d - b) * fx
            dx, dy = dx * 0.25 - gx * 0.75, dy * 0.25 - gy * 0.75
            m = np.sqrt(dx * dx + dy * dy)
            if m < 1e-6:
                break
            dx, dy = dx / m, dy / m
            old = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy
            x, y = x + dx, y + dy
            if x < 1 or y < 1 or x > n - 3 or y > n - 3:
                break
            ii, jj = int(y), int(x)
            gy2, gx2 = y - ii, x - jj
            new = h[ii, jj] * (1 - gx2) * (1 - gy2) + h[ii, jj + 1] * gx2 * (1 - gy2) + h[ii + 1, jj] * (1 - gx2) * gy2 + h[ii + 1, jj + 1] * gx2 * gy2
            dh = new - old
            cap = max(-dh, 0.02) * vel * water * 5
            if sed > cap or dh > 0:
                q = min(dh, sed) if dh > 0 else (sed - cap) * 0.3
                sed -= q
            else:
                q = -min((cap - sed) * 0.25, -dh)
                sed -= q
            h[i, j] += q * (1 - fx) * (1 - fy)
            h[i, j + 1] += q * fx * (1 - fy)
            h[i + 1, j] += q * (1 - fx) * fy
            h[i + 1, j + 1] += q * fx * fy
            vel = np.sqrt(max(vel * vel - dh * 0.6, 0.05))
            water *= 0.975


CACHE = Path(tempfile.gettempdir()) / ("montanha-" + hashlib.md5(Path(__file__).read_text().rsplit("# FIM DA PARTE LENTA", 1)[0].encode()).hexdigest() + ".pkl")
saved = pickle.loads(CACHE.read_bytes()) if CACHE.exists() else None  # só o que este script gravou: relevo e traçado prontos
if not saved:
    rough = h.copy()
    erode(rough, 420_000, SEED)
    h = 0.45 * h + 0.55 * gaussian_filter(rough, 0.8)

    # Faixas de penhasco: em algumas zonas altas a encosta vira degraus de pedra
    zone = smooth(0.75, 1.3, fbm(300, 2, 60) + 0.1) * smooth(210, 330, h)
    step = 62.0
    q = (h + 34 * fbm(150, 2, 70) + 12 * fbm(45, 2, 75)) / step
    f = q - np.floor(q)
    h += zone * step * 0.7 * (smooth(0.34, 0.62, f) - f)
    h = gaussian_filter(h, 0.55)

# ---------------------------------------------------------------- pistas: o caminho procura a inclinação pedida
V, M, P, W, E = (1540, 2740), (1440, 1480), (1500, 450), (770, 880), (2320, 860)
WB, EB = (1060, 2080), (2080, 2060)
RUNS = [  # id, nome, cor, meia largura, inclinação desejada, pontos de passagem
    ("primeira", "Primeira Neve", "verde", 19, 0.16, [M, (1660, 1760), (1420, 2080), (1640, 2400), V]),
    ("vista", "Bela Vista", "azul", 16, 0.22, [P, (1760, 700), (1560, 980), (1740, 1260), M]),
    ("bosque", "Bosque", "azul", 13, 0.20, [M, (1240, 1720), WB, (1290, 2380), V]),
    ("crista", "Crista", "vermelha", 14, 0.30, [P, (1270, 760), (1330, 1120), M]),
    ("garganta", "Garganta", "preta", 11, 0.42, [P, (1490, 800), (1460, 1150), M]),
    ("lobo", "Lobo", "vermelha", 14, 0.30, [W, (880, 1260), (760, 1650), WB]),
    ("pedra", "Pedra Preta", "preta", 11, 0.42, [W, (1000, 1180), (960, 1600), WB]),
    ("cabana", "Cabana", "azul", 15, 0.20, [W, (560, 1340), (640, 1900), (820, 2380), (1200, 2640), V]),
    ("parque", "Parque", "parque", 21, 0.22, [E, (2240, 1240), (2130, 1640), EB]),
    ("alvorada", "Alvorada", "vermelha", 15, 0.28, [E, (2500, 1240), (2400, 1700), EB]),
    ("vale", "Vale do Sol", "verde", 17, 0.15, [EB, (1960, 2380), (1760, 2600), V]),
    ("travessia", "Travessia", "azul", 12, 0.17, [P, (1900, 560), E]),
    ("poente", "Poente", "azul", 12, 0.17, [P, (1130, 560), W]),
]
STEP = 4  # a busca usa uma malha de 12 m


@njit(cache=True)
def neighbours():
    out = []
    for a in range(-3, 4):
        for b in range(-3, 4):
            g = np.gcd(abs(a), abs(b)) if (a or b) else 0
            if g == 1:
                out.append((a, b))
    return out


NB = [(int(a), int(b)) for a, b in neighbours()]


def route(hh, a, b, grade, avoid):
    n, c = hh.shape[0], CELL * STEP
    s, e = (round(a[1] / c), round(a[0] / c)), (round(b[1] / c), round(b[0] / c))
    dist, prev, heap = {s: 0.0}, {}, [(0.0, s)]
    while heap:
        d, u = heapq.heappop(heap)
        if u == e:
            break
        if d > dist[u]:
            continue
        for di, dj in NB:
            v = (u[0] + di, u[1] + dj)
            if not (4 < v[0] < n - 4 and 4 < v[1] < n - 4):
                continue
            L = c * (di * di + dj * dj) ** 0.5
            g = (hh[u] - hh[v]) / L
            cost = L * (1 + 26 * (g - grade) ** 2 + (30 * (0.03 - g) if g < 0.03 else 0) + avoid[v])
            if d + cost < dist.get(v, 1e18):
                dist[v] = d + cost
                prev[v] = u
                heapq.heappush(heap, (d + cost, v))
    path = [e]
    while path[-1] != s:
        path.append(prev[path[-1]])
    return [(j * c, i * c) for i, j in path[::-1]]


def resample(p, d):
    p = np.asarray(p, float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]
    t = np.linspace(0, s[-1], max(int(round(s[-1] / d)), 2) + 1)
    return np.stack([np.interp(t, s, p[:, k]) for k in range(p.shape[1])], 1)


def soften(p, sigma):
    """Suaviza sem mover as pontas."""
    a = np.pad(p, ((60, 60), (0, 0)), mode="reflect", reflect_type="odd")
    return gaussian_filter(a, (sigma, 0))[60:-60]


def at(a, x, z, order=1):
    return map_coordinates(a, [np.asarray(z) / CELL, np.asarray(x) / CELL], order=order, mode="nearest")


if saved:
    h, runs, near = saved
else:
    runs, near = [], np.full((N, N), 1e9)
    for rid, name, colour, half, grade, via in RUNS:
        hh = gaussian_filter(h, 5)[::STEP, ::STEP]
        nd = near[::STEP, ::STEP]
        avoid = 1.6 * np.exp(-((nd / 45) ** 2))
        pts = []
        for a, b in zip(via, via[1:]):
            leg = route(hh, a, b, grade, avoid)
            pts += leg if not pts else leg[1:]
        line = soften(resample(pts, 6.0), 7 if colour != "preta" else 6)
        line = soften(resample(line, 6.0), 3)
        line = resample(line, 6.0)
        d, k = cKDTree(resample(line, 1.0)).query(np.c_[X.ravel(), Z.ravel()], distance_upper_bound=half + 72)
        d = np.where(np.isfinite(d), d, 1e9).reshape(N, N)
        near = np.minimum(near, d - half)
        runs.append(dict(id=rid, name=name, colour=colour, half=half, line=line, d=d, k=k.reshape(N, N)))
    CACHE.write_bytes(pickle.dumps((h, runs, near)))
# FIM DA PARTE LENTA

LIFTS = [("Vila", (1610, 2730), (1490, 1470)), ("Cume", (1400, 1530), (1470, 470)), ("Lobo", (1035, 2110), (800, 870)), ("Parque", (2120, 2085), (2345, 880))]
HOUSES = [(1440, 2800, 0.3, 1.25), (1475, 2835, 0.1, 1.0), (1390, 2770, 0.7, 0.9), (1660, 2800, -0.3, 1.3), (1700, 2765, -0.6, 0.95), (1620, 2840, -0.1, 1.1), (1540, 2850, 0.0, 1.5), (1745, 2815, -0.5, 1.0), (1350, 2815, 0.5, 1.05), (1500, 1440, 0.5, 1.1), (1560, 425, -0.5, 0.8), (1005, 2130, 0.6, 0.9), (2175, 2050, -0.5, 0.9), (1180, 2680, 0.4, 0.8)]


def flatten(h, x, z, a, b):
    w = 1 - smooth(a, b, np.hypot(X - x, Z - z))
    return h * (1 - w) + float(at(gaussian_filter(h, 2), [x], [z])[0]) * w


def ease(y, sigma):
    return gaussian_filter(np.pad(y, 40, mode="reflect", reflect_type="odd"), sigma)[40:-40]


# As pistas são aplainadas todas juntas: onde duas se encontram, a altura é a média, e nenhuma corta a outra
for turn in range(4):
    if turn < 3:
        for _, a, b in LIFTS:
            for x, z in (a, b):
                h = flatten(h, x, z, 12, 34)
        for x, z, _, k in HOUSES:
            h = flatten(h, x, z, 9 * k, 24 * k)
    top, total, wmax = 0, 1e-9, 0
    soft, local = gaussian_filter(h, 2.5 if turn == 0 else 1), gaussian_filter(h, 6)
    for r in runs:
        y = ease(at(soft, *r["line"].T), 6.5 if turn == 0 else 3)
        low = 0.03 if r["colour"] in ("verde", "azul") else 0.06
        for i in range(1, len(y)):
            y[i] = min(y[i], y[i - 1] - 6 * low)  # nunca sobe: dá sempre para deslizar
        fine = resample(np.c_[r["line"], ease(y, 2)], 1.0)
        k = np.minimum(r["k"], len(fine) - 1)
        w = 1 - smooth(r["half"] * 0.9, r["half"] + 62, r["d"])
        bank = np.clip((local - at(local, fine[:, 0], fine[:, 1])[k]) * 0.28, -2.6, 2.6)
        w3 = w**3
        top, total, wmax = top + w3 * (fine[k, 2] + bank), total + w3, np.maximum(wmax, w)
    h = h * (1 - wmax) + np.where(total > 1e-6, top / total, h) * wmax
h = gaussian_filter(h, 0.5)

# ---------------------------------------------------------------- teleféricos
lifts = []
for name, a, b in LIFTS:
    L = np.hypot(b[0] - a[0], b[1] - a[1])
    n = int(round(L / 95))
    t = np.linspace(0, 1, n + 1)
    lx, lz = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
    gy = at(h, lx, lz)
    top = gy + 11.0
    top[0] = gy[0] + 5.0
    top[-1] = gy[-1] + 5.0
    s = np.linspace(0, 1, n * 20 + 1)
    ground = at(h, a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s)
    for _ in range(80):  # o cabo nunca chega perto do chão
        gap = np.interp(s, t, top) - ground
        bad = [i for i in range(1, n) if gap[max(i * 20 - 20, 20): min(i * 20 + 20, n * 20 - 20)].min() < 6.5]
        if not bad:
            break
        for i in bad:
            top[i] += 1.0
    lifts.append(dict(name=name, towers=[[round(float(v), 2) for v in r] for r in zip(lx, lz, top)]))

slope = np.hypot(*np.gradient(h, CELL))


def lift_gap(x, z):
    best = np.full(np.shape(x), 1e9)
    for L in lifts:
        (ax, az, _), (bx, bz, _) = L["towers"][0], L["towers"][-1]
        t = np.clip(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1)
        best = np.minimum(best, np.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)))
    return best


# ---------------------------------------------------------------- saltos: no parque em fila, e soltos na beira das outras pistas
def run(rid):
    return next(r for r in runs if r["id"] == rid)


def place(r, s, off=0.0):
    p = r["line"]
    i = int(round(s / 6))
    a, b = p[max(i - 2, 0)], p[min(i + 2, len(p) - 1)]
    d = (b - a) / np.hypot(*(b - a))
    return p[i][0] - d[1] * off, p[i][1] + d[0] * off, float(np.arctan2(d[0], d[1]))


feats = []


def feat(kind, r, s, off, **o):
    x, z, yaw = place(r, s, off)
    feats.append(dict(kind=kind, x=round(x, 2), z=round(z, 2), yaw=round(yaw, 4), **o))


park = run("parque")
L = (len(park["line"]) - 1) * 6
print("parque", L, "m")
for i, s in enumerate(np.arange(110, L - 120, 128)):
    big = [1.5, 1.9, 2.3, 2.7, 3.1, 2.4, 2.9, 3.4, 2.6, 3.0, 2.2][i % 11]
    feat("jump", park, s, -9 if i % 2 == 0 else 7, h=big, run=round(5 + big * 2.6, 1), table=round(4 + big * 4.2, 1), land=round(12 + big * 7, 1), half=4.2)
    feat("jump", park, s + 6, 8 if i % 2 == 0 else -10, h=round(big * 0.55, 2), run=6.5, table=round(big * 2.2, 1), land=15, half=3)
    feat(["rail", "box", "tube"][i % 3], park, s + 68, 7 if i % 2 == 0 else -6, len=[13, 11, 14][i % 3], h=[0.75, 0.6, 1.1][i % 3])
    feat(["box", "tube", "rail"][i % 3], park, s + 68, -5 if i % 2 == 0 else 6, len=10, h=0.7)
for rid, spots in dict(vista=(260, 620, 980), crista=(240, 560, 900), lobo=(300, 700, 1040), alvorada=(280, 640, 980, 1240), primeira=(330, 800), bosque=(420, 900), cabana=(380, 900, 1500), vale=(300, 640)).items():
    r = run(rid)
    for j, s in enumerate(spots):
        if s < (len(r["line"]) - 20) * 6:
            g = 1.1 + 0.5 * ((j + len(rid)) % 3)
            feat("jump", r, s, (r["half"] - 3.5) * (1 if j % 2 else -1), h=round(g, 2), run=round(4.5 + g * 2.5, 1), table=round(g * 2.4, 1), land=16, half=2.8)

# ---------------------------------------------------------------- mata e pedras
fx, fz = np.array([f["x"] for f in feats]), np.array([f["z"] for f in feats])
ftree = cKDTree(np.c_[fx, fz])
htree = cKDTree([(x, z) for x, z, *_ in HOUSES])
clump = fbm(170, 3, 90)
line_alt = 455 + 55 * fbm(300, 2, 95)


def scatter(n, gap, keep):
    """Espalha pontos com distância mínima entre eles."""
    p = rng.random((n, 2)) * (SIZE - 40) + 20
    p = p[keep(p[:, 0], p[:, 1]) > rng.random(len(p))]
    grid, out = {}, []
    for x, z in p:
        i, j = int(x / gap), int(z / gap)
        if all((x - a) ** 2 + (z - b) ** 2 >= gap * gap for u in (-1, 0, 1) for v in (-1, 0, 1) for a, b in grid.get((i + u, j + v), ())):
            grid.setdefault((i, j), []).append((x, z))
            out.append((x, z))
    return np.array(out)


def wood(x, z):
    a, s, c, d, top = at(h, x, z), at(slope, x, z), at(clump, x, z), at(near, x, z), at(line_alt, x, z)
    k = 0.16 + 0.84 * smooth(-0.35, 0.55, c)
    k = k * (1 - smooth(-90, 20, a - top)) * (1 - smooth(0.62, 0.85, s)) * smooth(3.5, 9, d) * smooth(9, 13, lift_gap(x, z))
    return k * (ftree.query(np.c_[x, z])[0] > 13) * (htree.query(np.c_[x, z])[0] > 22) * (1 - 0.95 * (np.hypot((x - 1540) / 300, (z - 2770) / 110) < 1))


trees = scatter(90_000, 5.2, wood)
size = 0.72 + 0.62 * rng.random(len(trees)) ** 1.4 + 0.12 * at(clump, *trees.T)
size *= 1 - 0.35 * smooth(-160, 0, at(h, *trees.T) - at(line_alt, *trees.T))


def stony(x, z):
    a, s, d = at(h, x, z), at(slope, x, z), at(near, x, z)
    return (0.02 + 0.5 * smooth(0.6, 1.0, s)) * smooth(7, 14, d) * (lift_gap(x, z) > 14) * (htree.query(np.c_[x, z])[0] > 26) * (ftree.query(np.c_[x, z])[0] > 30) * smooth(120, 260, a)


rocks = scatter(26_000, 11, stony)
rsize = 1.0 + 3.4 * rng.random(len(rocks)) ** 3
print("árvores", len(trees), "pedras", len(rocks), "saltos", len(feats), "altura", h.min().round(), h.max().round())
for r in runs:
    y = at(h, *r["line"].T)
    g = -np.diff(y) / 6
    r["len"], r["drop"] = (len(y) - 1) * 6, float(y[0] - y[-1])
    print(f'{r["name"]:14s} {r["colour"]:9s} {r["len"]:5.0f} m, desce {r["drop"]:4.0f} m, média {r["drop"] / r["len"] * 100:3.0f}%, trecho mais forte {np.convolve(g, np.ones(8) / 8, "valid").max() * 100:3.0f}%, sobe no máximo {max(-g.min(), 0) * 100:.0f}%')
for L in lifts:
    print("teleférico", L["name"], len(L["towers"]), "torres, mais alta", round(max(t[2] - float(at(h, [t[0]], [t[1]])[0]) for t in L["towers"]), 1))

# ---------------------------------------------------------------- arquivo do jogo
lo, hi = float(h.min()), float(h.max())
q16 = np.round((h - lo) / (hi - lo) * 65535).astype(np.int64)
d1 = np.diff(q16, axis=1, prepend=0)
d2 = np.diff(d1, axis=0, prepend=0) & 0xFFFF  # diferença nos dois sentidos: comprime muito melhor
pack = lambda b: base64.b64encode(zlib.compress(b, 9)).decode()
planes = (d2 & 255).astype(np.uint8).tobytes() + (d2 >> 8).astype(np.uint8).tobytes()
pts = lambda p, s, k: pack(np.c_[np.round(p * 20), np.round(s * k)].astype("<u2").tobytes())
data = dict(
    name="Serra Alva", n=N, cell=CELL, low=round(lo, 3), high=round(hi, 3), heights=pack(planes),
    trees=pts(trees, size, 1000), rocks=pts(rocks, rsize, 1000),
    runs=[dict(id=r["id"], name=r["name"], colour=r["colour"], half=r["half"], line=[round(float(v), 1) for v in r["line"].ravel()]) for r in runs],
    lifts=lifts, feats=feats, houses=HOUSES, start=dict(x=1500, z=462))
out = Path(__file__).resolve().parent.parent / "web" / "maps" / "alva.js"
out.parent.mkdir(exist_ok=True)
out.write_text("// Gerado por tools/build_mountain.py. Montanha inventada; não editar à mão.\n(globalThis.Mountains ||= {}).alva = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(out, out.stat().st_size // 1024, "KB")

if len(sys.argv) > 1:
    from PIL import Image, ImageDraw
    gz, gx = np.gradient(h, CELL)
    n = np.sqrt(gx**2 + gz**2 + 1)
    l = np.clip((gx * 0.62 + gz * 0.35 + 0.7) / n, 0, 1)[..., None]
    rock = smooth(0.85, 1.1, slope)[..., None]
    img = (np.array([120, 140, 190]) * (1 - l) + np.array([255, 240, 236]) * l) * (1 - rock) + np.array([70, 62, 72]) * rock * (0.5 + l)
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    for x, z in trees / CELL:
        d.point((x, z), (38, 62, 58))
    col = dict(verde=(40, 160, 80), azul=(40, 110, 220), vermelha=(220, 50, 50), preta=(20, 20, 20), parque=(240, 140, 20))
    for r in runs:
        d.line([tuple(p / CELL) for p in r["line"]], fill=col[r["colour"]], width=3)
    for L in lifts:
        d.line([(t[0] / CELL, t[1] / CELL) for t in L["towers"]], fill=(255, 0, 255))
    for f in feats:
        d.ellipse((f["x"] / CELL - 2, f["z"] / CELL - 2, f["x"] / CELL + 2, f["z"] / CELL + 2), fill=(255, 200, 0))
    im.save(sys.argv[1])
