"""Dá um esqueleto ao modelo do esquiador e grava web/models/skier.js.

    python3 tools/rig_skier.py caminho/skier-character.glb

O modelo chega como uma malha parada, com esquis curtos e bastões colados no corpo. Aqui:
1. esquis e bastões são cortados fora (o jogo desenha os dele, soltos do corpo);
2. cada ponto recebe o peso dos ossos por difusão de calor sobre a malha, como fazem os programas de animação;
3. sai uma versão completa, com textura, e uma leve, com a cor gravada nos pontos, para quem está longe.
Precisa de numpy, scipy, pillow e fast-simplification.
"""
import base64, io, json, os, struct, sys, zlib
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
import fast_simplification

raw = open(sys.argv[1], 'rb').read()
n, = struct.unpack('<I', raw[12:16]); G = json.loads(raw[20:20 + n]); blob = raw[28 + n:]
def view(i): v = G['bufferViews'][i]; o = v.get('byteOffset', 0); return blob[o:o + v['byteLength']]
def acc(i):
    a = G['accessors'][i]; t = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    return np.frombuffer(view(a['bufferView'])[a.get('byteOffset', 0):], t, a['count'] * c).reshape(-1, c)
prim = G['meshes'][0]['primitives'][0]; A = prim['attributes']
P, N, UV, F = acc(A['POSITION']).astype(float), acc(A['NORMAL']).astype(float), acc(A['TEXCOORD_0']).astype(float), acc(prim['indices']).reshape(-1, 3).astype(int)
img = {m['name']: Image.open(io.BytesIO(view(m['bufferView']))).convert('RGB') for m in G['images']}

# ---- corta bastões e esquis
x, y, z = P.T; ax = np.abs(x)
slope = 0.226; top = -0.812 - (z + 0.264) * slope            # face de cima do esqui no modelo
pole = (ax > 0.285) & (y < -0.012) | (ax > 0.30) & (y < -0.0)
ski = (y < top + 0.006) & ~pole
F = F[~((pole | ski)[F].any(1))]
# sobras soltas
key = np.round(P, 5); _, weld = np.unique(key, axis=0, return_inverse=True); weld = weld.ravel()
def islands(F):
    from scipy.sparse.csgraph import connected_components
    J = weld[F]; m = weld.max() + 1; e = np.vstack([J[:, :2], J[:, 1:]]); return connected_components(coo_matrix((np.ones(len(e)), e.T), shape=(m, m)), directed=False)[1]
lab = islands(F); cnt = np.bincount(lab[weld[F[:, 0]]]); F = F[lab[weld[F[:, 0]]] == cnt.argmax()]
used = np.unique(F); back = np.full(len(P), -1); back[used] = np.arange(len(used)); P, N, UV, F = P[used], N[used], UV[used], back[F]
_, first, weld = np.unique(np.round(P, 5), axis=0, return_index=True, return_inverse=True); weld = weld.ravel()
W = P[first]; J = weld[F]; J = J[(J[:, 0] != J[:, 1]) & (J[:, 1] != J[:, 2]) & (J[:, 0] != J[:, 2])]
print('malha', len(P), 'pontos', len(F), 'triângulos; soldada', len(W))

# ---- juntas, medidas nas fatias do modelo (x positivo é a esquerda do esquiador)
Jt = dict(pelvis=(0, 0.02, -0.02), spine=(0, 0.20, -0.02), chest=(0, 0.38, -0.025), neck=(0, 0.655, -0.03), head=(0, 0.95, 0.0),
          shoulder=(0.178, 0.555, -0.035), elbow=(0.262, 0.315, -0.035), wrist=(0.332, 0.135, 0.095), hand=(0.343, 0.05, 0.16),
          hip=(0.095, 0.0, -0.012), knee=(0.146, -0.405, -0.022), ankle=(0.168, -0.755, -0.068), toe=(0.235, -0.865, 0.11))
side = lambda k, s: np.array(Jt[k]) * [s, 1, 1]
BONES = ['pelvis', 'spine', 'chest', 'head'] + [b + e for e in 'LR' for b in ('arm', 'fore', 'hand', 'thigh', 'shin', 'foot')]
SEG = {'pelvis': (Jt['pelvis'], Jt['spine']), 'spine': (Jt['spine'], Jt['chest']), 'chest': (Jt['chest'], (0, 0.60, -0.04)), 'head': ((0, 0.74, 0), (0, 0.88, 0))}
for e, s in (('L', 1), ('R', -1)):
    for b, p, q in (('arm', 'shoulder', 'elbow'), ('fore', 'elbow', 'wrist'), ('hand', 'wrist', 'hand'), ('thigh', 'hip', 'knee'), ('shin', 'knee', 'ankle'), ('foot', 'ankle', 'toe')): SEG[b + e] = (side(p, s), side(q, s))

def dist(Q, a, b):
    a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip(((Q - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(Q - a - t[:, None] * d, axis=1)
x, y, z = W.T; ax = np.abs(x)
edge = np.interp(y, [0, .2, .3, .4, .46, .56], [.22, .212, .20, .187, .185, .15]); isarm = (ax > edge) & (y < 0.66) & (y > -0.1)
D = np.full((len(W), len(BONES)), 1e3)
for k, b in enumerate(BONES):
    d = dist(W, *SEG[b]); s = 1 if b[-1] == 'L' else -1 if b[-1] == 'R' else 0
    if b[:3] in ('arm', 'for', 'han') and s: d = np.where(isarm & (x * s > 0), d, 1e3)
    elif s: d = np.where((x * s > -0.004) & (y < 0.06) & ~isarm, d, 1e3)
    else: d = np.where(isarm, 1e3, np.maximum(d - (0.10 if b in ('pelvis', 'spine', 'chest') else 0.06), 0.02))
    if b == 'pelvis': d = np.where(y < -0.04, 1e3, d)
    D[:, k] = d
near = D.argmin(1)
# partes duras: capacete, luva e bota
hard = np.full(len(W), -1); helmet = (y > 0.752) | (y > 0.695) & (z > 0.0) ; hard[helmet] = 3
for e, s in ((0, 1), (1, -1)):
    wr = side('wrist', s); ax_ = side('hand', s) - wr; ax_ /= np.linalg.norm(ax_)
    hard[isarm & (x * s > 0) & ((W - wr) @ ax_ > 0.012)] = BONES.index('hand' + 'LR'[e]); hard[(x * s > 0) & (y < -0.785)] = BONES.index('foot' + 'LR'[e])
near = np.where(hard >= 0, hard, near)
m = len(W); L = coo_matrix((m, m)).tocsr()
for i in range(3):  # cotangentes
    a, b, c = J[:, i], J[:, (i + 1) % 3], J[:, (i + 2) % 3]; u, v = W[a] - W[c], W[b] - W[c]; cot = np.clip((u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-9), 0.02, 8) / 2
    L = L + coo_matrix((np.r_[cot, cot], (np.r_[a, b], np.r_[b, a])), shape=(m, m)).tocsr()
area = np.zeros(m); ar = np.linalg.norm(np.cross(W[J[:, 1]] - W[J[:, 0]], W[J[:, 2]] - W[J[:, 0]]), axis=1) / 6
for i in range(3): np.add.at(area, J[:, i], ar)
L = diags(np.asarray(L.sum(1)).ravel()) - L
heat = area * 0.55 / np.maximum(D[np.arange(m), near], 0.035) ** 2; heat[hard >= 0] = area[hard >= 0] * 1e6
solve = splu((L + diags(heat)).tocsc()); K = np.stack([solve.solve(heat * (near == k)) for k in range(len(BONES))], 1); K = np.clip(K, 0, 1); K[K < 0.015] = 0
def four(K):
    o = np.argsort(-K, 1)[:, :4]; w = np.take_along_axis(K, o, 1); w /= w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); o[q == 0] = 0; return o.astype(np.uint8), q.astype(np.uint8)
print('pontos por osso', {b: int((K.argmax(1) == k).sum()) for k, b in enumerate(BONES)})

# ---- cor e parte da roupa de cada ponto: 1 jaqueta, 2 calça
T = np.asarray(img['diffuse'], float) / 255; h, w = T.shape[:2]
col = T[np.clip((UV[:, 1] * h).astype(int), 0, h - 1), np.clip((UV[:, 0] * w).astype(int), 0, w - 1)]
acc_ = np.zeros((m, 3)); num = np.bincount(weld, minlength=m)
for c in range(3): acc_[:, c] = np.bincount(weld, col[:, c], m) / num
blue = np.clip((acc_[:, 2] - acc_[:, 0] - 0.16) / 0.22, 0, 1) * (y > -0.06); pants = ((y > -0.768) & (y < 0.06) & ~isarm & (blue < 0.5) & (acc_.max(1) < 0.42)).astype(float)
part = np.stack([blue, pants], 1); ref = [float((acc_[blue > 0.9] @ [.3, .55, .15]).mean()), float((acc_[pants > 0.5] @ [.3, .55, .15]).mean())]; print('claridade média jaqueta e calça', ref)

pack = lambda a: base64.b64encode(zlib.compress(a.tobytes(), 9)).decode()
def normals(V, F):
    f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); o = np.zeros_like(V)
    for i in range(3): np.add.at(o, F[:, i], f)
    return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-12)
i8 = lambda a: np.round(np.clip(a, -1, 1) * 127).astype(np.int8); i16 = lambda a: np.round(a * 32000).astype(np.int16)
sk, we = four(K)
full = dict(v=len(P), t=len(F), pos=pack(i16(P)), nor=pack(i8(N)), uv=pack(np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16)), idx=pack(F.astype(np.uint16)), skin=pack(sk[weld]), weight=pack(we[weld]), part=pack(np.round(part[weld] * 255).astype(np.uint8)))
def light(target):
    V, E = fast_simplification.simplify(W.astype(np.float32), J.astype(np.int32), target_count=target); V = V.astype(float); E = E.astype(int); u = np.unique(E); b = np.full(len(V), -1); b[u] = np.arange(len(u)); V, E = V[u], b[E]
    d, i = cKDTree(W).query(V, k=3); q = 1 / (d + 1e-4); q /= q.sum(1, keepdims=True); k4 = (K[i] * q[..., None]).sum(1); s4, w4 = four(k4); c = (acc_[i] * q[..., None]).sum(1); p2 = (part[i] * q[..., None]).sum(1); print('leve', len(V), 'pontos', len(E), 'triângulos')
    return dict(v=len(V), t=len(E), pos=pack(i16(V)), nor=pack(i8(normals(V, E))), col=pack(np.round(c * 255).astype(np.uint8)), idx=pack(E.astype(np.uint16)), skin=pack(s4), weight=pack(w4), part=pack(np.round(p2 * 255).astype(np.uint8)))
def jpg(im, px, q): o = io.BytesIO(); im.resize((px, px), Image.LANCZOS).save(o, 'JPEG', quality=q, optimize=True); return 'data:image/jpeg;base64,' + base64.b64encode(o.getvalue()).decode()
out = dict(bones=BONES, joints={k: list(map(float, v)) for k, v in Jt.items()}, sole=dict(slope=slope, toe=0.245, y=-0.812, z=-0.264), ref=ref, full=full, low=light(7000), far=light(1500), map=jpg(img['diffuse'], 1024, 86), normal=jpg(img['normal'], 1024, 84))
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../web/models/skier.js'); open(p, 'w').write('// Feito por tools/rig_skier.py a partir do modelo do esquiador. Não edite à mão.\nglobalThis.SkierModel = ' + json.dumps(out, separators=(',', ':')) + ';\n'); print(p, os.path.getsize(p) // 1024, 'KB')
