"""Vectoriza el casco vikingo con cuernos (dibujo a lápiz/puntillismo) para Illustrator.

Uso: python vectorizar_casco.py imagen.png carpeta_salida

Capas del SVG (grupos con nombre, Illustrator los muestra con ese nombre):
  Silueta   - relleno blanco del casco y los cuernos (lo hace opaco sobre cualquier fondo)
  Tonos     - sombras en 3 grises planos (solo en la versión "tonos")
  Puntillismo - puntos vectoriales regenerados a partir del sombreado (solo en la versión "puntos")
  Lineas    - trazo negro calcado con potrace (curvas Bézier limpias)
Lo que queda fuera del contorno de casco_mascara.json (humo, líneas geométricas, marcas de agua) se descarta.
"""
import sys, json, os, subprocess, tempfile, re
import cv2, numpy as np
from scipy.spatial import cKDTree

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
AQUI = os.path.dirname(os.path.abspath(__file__))
K = 4                                   # sobremuestreo para calcar
im = cv2.imread(SRC, cv2.IMREAD_UNCHANGED)
if im.shape[2] == 4:                    # PNG con alfa: componer sobre blanco
    a = im[..., 3:4] / 255.0; im = (im[..., :3] * a + 255 * (1 - a)).astype(np.uint8)
g0 = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32)
H, W = g0.shape

# ---------- máscara: contorno a mano, refinado con la densidad de tinta ----------
poly = np.array(json.load(open(os.path.join(AQUI, 'casco_mascara.json')))['poligono'], np.float32)
mp = np.zeros((H * K, W * K), np.uint8)
cv2.fillPoly(mp, [np.round(poly * K).astype(np.int32)], 1)
mp = cv2.dilate(mp, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7 * K + 1, 7 * K + 1)))

gK = cv2.resize(g0, (W * K, H * K), interpolation=cv2.INTER_CUBIC)
gK = cv2.GaussianBlur(gK, (0, 0), K * 0.55)
PAPEL = float(np.percentile(g0, 90))

# silueta = zona densa (dentro del contorno) cerrada y sin agujeros
dens = cv2.GaussianBlur((gK < PAPEL - 25).astype(np.float32), (0, 0), K * 2.5)
sil = ((dens > 0.18) & (mp > 0)).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(sil, 8)
sil = (lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
ff = sil.copy(); cv2.floodFill(ff, np.zeros((H * K + 2, W * K + 2), np.uint8), (0, 0), 2)
sil[ff == 0] = 1                                      # rellenar agujeros
sil = cv2.morphologyEx(sil, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5 * K + 1, 5 * K + 1)))
sil = cv2.GaussianBlur(sil.astype(np.float32), (0, 0), K * 0.8) > 0.5
# ajustar al borde exterior del trazo: lo que sobresale de la tinta más de 1 px se recorta
tinta = cv2.dilate((gK < 175).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * K + 1, 2 * K + 1)))
sil = sil & (cv2.morphologyEx(tinta, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (10 * K + 1, 10 * K + 1))) > 0)
n, lab, st, _ = cv2.connectedComponentsWithStats(sil.astype(np.uint8), 8)
sil = lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])
ff = sil.astype(np.uint8); cv2.floodFill(ff, np.zeros((H * K + 2, W * K + 2), np.uint8), (0, 0), 2); sil = ff != 2

# ---------- líneas ----------
T_LINEA = float(os.environ.get('T_LINEA', 92))       # negro sólido (ojos, contornos gruesos)
# trazos finos: detector de crestas oscuras (Sato) + umbral con histéresis → líneas continuas, sin puntos sueltos
from skimage.filters import sato, apply_hysteresis_threshold
yy, xx = np.nonzero(sil); ya, yb, xa, xb = yy.min(), yy.max() + 1, xx.min(), xx.max() + 1
cresta = np.zeros_like(gK)
cresta[ya:yb, xa:xb] = sato(gK[ya:yb, xa:xb] / 255, sigmas=[K * 0.7, K * 1.1, K * 1.6], black_ridges=True)
LO, HI = float(os.environ.get('CRESTA_LO', 0.05)), float(os.environ.get('CRESTA_HI', 0.10))
finos = apply_hysteresis_threshold(cresta, LO, HI) & sil
# trazos tenues = humo y líneas geométricas que cruzan el casco (grises claros): se descartan píxel a píxel
OSCURO = float(os.environ.get('TRAZO_OSCURO', 140))
minloc = cv2.erode(gK, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * K + 1, 2 * K + 1)))
zona = np.zeros_like(mp)       # el filtro solo se aplica al casco; las vetas de los cuernos se conservan todas
cv2.fillPoly(zona, [np.round(np.array(json.load(open(os.path.join(AQUI, 'casco_mascara.json')))['zona_humo'], np.float32) * K).astype(np.int32)], 1)
descartado = finos & (minloc > OSCURO) & (zona > 0)
finos &= ~descartado
n, lab, st, _ = cv2.connectedComponentsWithStats(finos.astype(np.uint8), 8)
en_zona = zona[np.clip(st[:, 1] + st[:, 3] // 2, 0, H * K - 1), np.clip(st[:, 0] + st[:, 2] // 2, 0, W * K - 1)] > 0
chico = st[:, cv2.CC_STAT_AREA] < np.where(en_zona, (9 * K) ** 2, (2.5 * K) ** 2); chico[0] = False
descartado |= chico[lab]; finos &= ~chico[lab]
linea = ((finos & ~descartado) | (gK < T_LINEA)) & sil
# recortar la "pestaña" que queda entre el contorno dibujado y el borde de la máscara
ee = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(2 * r * K) | 1,) * 2)
oscuro = linea | (gK < 150)
banda5 = sil & ~(cv2.erode(sil.astype(np.uint8), ee(5)) > 0)
borde = sil & ~(cv2.erode(sil.astype(np.uint8), ee(0.6)) > 0)
pas = (banda5 & ~oscuro).astype(np.uint8)
n, lab = cv2.connectedComponents(pas, connectivity=4)
toca = np.zeros(n, bool); toca[np.unique(lab[borde & (pas > 0)])] = True; toca[0] = False
sil = sil & ~toca[lab]
sil = cv2.morphologyEx(sil.astype(np.uint8), cv2.MORPH_OPEN, ee(1.0)) > 0
n, lab_, st_, _ = cv2.connectedComponentsWithStats(sil.astype(np.uint8), 8)
sil = lab_ == 1 + np.argmax(st_[1:, cv2.CC_STAT_AREA])
linea &= sil
# borde exterior siempre cerrado: anillo por dentro de la silueta, soldado al contorno dibujado
anillo = sil & ~(cv2.erode(sil.astype(np.uint8), ee(0.7)) > 0)
banda = sil & ~(cv2.erode(sil.astype(np.uint8), ee(2.2)) > 0)
cerrado = cv2.morphologyEx((linea | anillo).astype(np.uint8), cv2.MORPH_CLOSE, ee(1.6)) > 0
linea = (linea | anillo) | (cerrado & banda)
# tapar huequitos blancos sueltos dentro del negro (moteado de los ojos)
n, lab, st, _ = cv2.connectedComponentsWithStats((~linea & sil).astype(np.uint8), 4)
hueco = st[:, cv2.CC_STAT_AREA] < (3 * K) ** 2; hueco[0] = False
linea |= hueco[lab]
if os.environ.get('DEBUG'):
    dbg = cv2.cvtColor(gK.clip(0, 255).astype(np.uint8), cv2.COLOR_GRAY2BGR); dbg[descartado] = (0, 0, 255); dbg[linea] = (0, 160, 0)
    cv2.imwrite(os.path.join(OUT, 'debug_lineas.png'), cv2.resize(dbg, (W * 2, H * 2), interpolation=cv2.INTER_AREA))

def potrace(mask, nombre, turd=40, alpha=1.0, opt=0.25):
    with tempfile.TemporaryDirectory() as td:
        pbm = os.path.join(td, 'm.pbm'); svg = os.path.join(td, 'm.svg')
        cv2.imwrite(pbm, np.where(mask, 0, 255).astype(np.uint8))
        subprocess.run(['potrace', pbm, '-s', '-o', svg, '-t', str(turd), '-a', str(alpha), '-O', str(opt), '-u', '10'], check=True)
        s = open(svg).read()
    tr = re.search(r'<g transform="([^"]+)"', s).group(1)
    paths = re.findall(r'<path d="([^"]+)"', s)
    return tr, ' '.join(p.replace('\n', ' ') for p in paths)

# ---------- sombreado ----------
gs = cv2.GaussianBlur(gK, (0, 0), K * 1.6)
tono = np.clip((PAPEL - 6 - gs) / (PAPEL - 6 - 70), 0, 1)
lin_d = cv2.dilate(linea.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * K + 1, 2 * K + 1))) > 0

# versión TONOS: 3 grises planos
niveles = [(0.16, '#d9d9d9'), (0.34, '#a6a6a6'), (0.55, '#6e6e6e')]
tonos = []
tono_suave = cv2.GaussianBlur(tono, (0, 0), K * 1.0)
for umbral, col in niveles:
    m = (tono_suave > umbral) & sil
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * K + 1, 2 * K + 1))) > 0
    tonos.append((col, potrace(m, col, turd=K * K * 6)))

# versión PUNTOS: puntillismo por Lloyd ponderado (Secord 2002)
rng = np.random.default_rng(3)
S = 2                                           # resolución de trabajo de los puntos (2x)
dS = cv2.resize(tono, (W * S, H * S), interpolation=cv2.INTER_AREA) ** 1.15
silS = cv2.resize(sil.astype(np.uint8), (W * S, H * S), interpolation=cv2.INTER_NEAREST) > 0
linS = cv2.resize(lin_d.astype(np.uint8), (W * S, H * S), interpolation=cv2.INTER_NEAREST) > 0
silS = cv2.erode(silS.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))) > 0
dS[~silS | linS] = 0
ys, xs = np.nonzero(dS > 0.02); w = dS[ys, xs]
N = int(float(os.environ.get('PUNTOS_POR_TONO', 0.32)) * w.sum() / S / S * 4)
idx = rng.choice(len(w), N, replace=False, p=w / w.sum())
P = np.c_[xs[idx], ys[idx]].astype(np.float64) + rng.random((N, 2))
pix = np.c_[xs, ys].astype(np.float64) + 0.5
for it in range(25):
    _, a = cKDTree(P).query(pix, workers=-1)
    sw = np.bincount(a, w, N)
    ok = sw > 0
    P[ok, 0] = np.bincount(a, w * pix[:, 0], N)[ok] / sw[ok]
    P[ok, 1] = np.bincount(a, w * pix[:, 1], N)[ok] / sw[ok]
P /= S
dloc = dS[np.clip((P[:, 1] * S).astype(int), 0, H * S - 1), np.clip((P[:, 0] * S).astype(int), 0, W * S - 1)]
R = 0.42 + 0.22 * np.clip(dloc, 0, 1)            # radio en px de la imagen original
print(f'puntos: {N}')

# ---------- armar SVG ----------
ysil, xsil = np.nonzero(sil)
M = 6
x0, y0 = xsil.min() / K - M, ysil.min() / K - M
x1, y1 = xsil.max() / K + M, ysil.max() / K + M
ESC = 2.0                                       # 1 px original = 2 pt → mesa de trabajo de ~51 x 36 cm
VW, VH = (x1 - x0) * ESC, (y1 - y0) * ESC
base = f'scale({ESC}) translate({-x0:.3f},{-y0:.3f})'
trS, dS_ = potrace(sil, 'sil', turd=K * K * 20)
trL, dL = potrace(linea, 'lin', turd=K * K * 0.6, alpha=1.0, opt=0.2)

def grupo(id_, tr, d, fill):
    return f'<g id="{id_}" transform="{base} scale({1/K})"><g transform="{tr}"><path fill="{fill}" d="{d}"/></g></g>'

def svg(variante):
    partes = [grupo('Silueta', trS, dS_, '#ffffff')]
    if variante == 'tonos':
        partes.append('<g id="Tonos">' + ''.join(grupo(f'Gris_{i+1}', tr, d, col) for i, (col, (tr, d)) in enumerate(tonos)) + '</g>')
    else:
        # todos los puntos en un solo trazado compuesto (Illustrator lo maneja mucho más liviano que 40.000 objetos)
        d = ''.join(f'M{x - r:.2f} {y:.2f}a{r:.2f} {r:.2f} 0 1 0 {2 * r:.2f} 0a{r:.2f} {r:.2f} 0 1 0 {-2 * r:.2f} 0z' for (x, y), r in zip(P, R))
        partes.append(f'<g id="Puntillismo" transform="{base}"><path fill="#000000" d="{d}"/></g>')
    partes.append(grupo('Lineas', trL, dL, '#000000'))
    return (f'<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" version="1.1" '
            f'width="{VW:.1f}pt" height="{VH:.1f}pt" viewBox="0 0 {VW:.1f} {VH:.1f}">\n<title>Casco vikingo</title>\n'
            + '\n'.join(partes) + '\n</svg>\n')

for v in ('puntos', 'tonos'):
    open(os.path.join(OUT, f'casco_{v}.svg'), 'w').write(svg(v))
print('ok', VW, VH)
