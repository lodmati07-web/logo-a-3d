"""Vectoriza el isologo LRFSF a partir de logo.png → logo_vector.json + pelota_tex.png
- franjas y líneas: polígonos de bordes rectos + degradé de color ajustado (por mínimos cuadrados) a la imagen
- aro de la pelota: círculo perfecto ajustado al borde
- LRF / SF: contornos suavizados calcados a 6x (vectoriales, sin escalones)
- subtítulo: tipografía Bebas Neue (vectorial), cada letra en la posición y alto de la letra del logo
- pelota: textura nítida regenerada a alta resolución (blanco/negro limpio)
"""
import cv2, numpy as np, json
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen

im = cv2.imread('logo.png'); H, W = im.shape[:2]
g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32)
sat = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)[..., 1].astype(np.float32)
ink = np.clip(np.maximum((255 - g) / 255 * 1.15, sat / 255 * 1.6), 0, 1)   # 0 = blanco, 1 = tinta (negra o de color)
K = 6
inkB = cv2.GaussianBlur(cv2.resize(ink, (W * K, H * K), interpolation=cv2.INTER_CUBIC), (0, 0), K * 0.45)

# ---------- aro: ajustar círculo al borde exterior ----------
cx0, cy0 = 398.25, 242.25
pts = []
for ang in np.linspace(0, 2 * np.pi, 720, endpoint=False):
    rs = np.arange(225, 262, 0.25)
    xs = cx0 + rs * np.cos(ang); ys = cy0 - rs * np.sin(ang)
    ok = (xs >= 0) & (xs < W - 1) & (ys >= 0) & (ys < H - 1)
    if ok.sum() < len(rs): continue
    v = cv2.remap(ink, xs.astype(np.float32).reshape(1, -1), ys.astype(np.float32).reshape(1, -1), cv2.INTER_LINEAR)[0]
    idx = np.where(v > 0.5)[0]
    if len(idx): r = rs[idx[-1]]; pts.append((cx0 + r * np.cos(ang), cy0 - r * np.sin(ang)))
P = np.array(pts)
A = np.c_[2 * P[:, 0], 2 * P[:, 1], np.ones(len(P))]; b = (P ** 2).sum(1)
sol = np.linalg.lstsq(A, b, rcond=None)[0]; CX, CY = sol[0], sol[1]; ROUT = np.sqrt(sol[2] + CX ** 2 + CY ** 2)
# grosor del aro: donde por dentro hay blanco (los brillos), medir el borde interior
inner = []
for ang in np.linspace(0, 2 * np.pi, 720, endpoint=False):
    rs = np.arange(ROUT - 25, ROUT, 0.25)
    xs = CX + rs * np.cos(ang); ys = CY - rs * np.sin(ang)
    v = cv2.remap(ink, xs.astype(np.float32).reshape(1, -1), ys.astype(np.float32).reshape(1, -1), cv2.INTER_LINEAR)[0]
    w = np.where(v < 0.4)[0]
    if len(w) and rs[w[-1]] > ROUT - 22: inner.append(rs[w[-1]])
RIN = float(np.median(inner)) + 0.25
print(f'aro: centro ({CX:.2f},{CY:.2f}) r_ext {ROUT:.2f} r_int {RIN:.2f} ({len(inner)} muestras)')

# ---------- contornos suavizados de todo lo demás (fuera de la pelota y por encima del subtítulo) ----------
mask = (inkB > 0.5).astype(np.uint8)
yy, xx = np.mgrid[0:H * K, 0:W * K]
mask[np.hypot(xx / K - CX, yy / K - CY) < ROUT + 2.5] = 0
mask[int(686 * K):] = 0
cs, hier = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE); hier = hier[0]

def suave(c, eps, r=3):
    p = c[:, 0].astype(np.float32)
    if len(p) > 4 * r:
        q = np.zeros_like(p)
        for k in range(-r, r + 1): q += np.roll(p, k, 0)
        p = q / (2 * r + 1)
    a = cv2.approxPolyDP(p.reshape(-1, 1, 2), eps * K, True)[:, 0]
    return [[round(float(x) / K, 3), round(float(y) / K, 3)] for x, y in a]

ys_, xs_ = np.mgrid[0:H, 0:W]
def ajustar_degradado(m_src, usar_y):
    e = cv2.erode(m_src, np.ones((3, 3), np.uint8))
    sel = e > 0
    if sel.sum() < 30: sel = m_src > 0
    X = np.c_[np.ones(sel.sum()), xs_[sel], ys_[sel]] if usar_y else np.c_[np.ones(sel.sum()), xs_[sel]]
    C = im[sel][:, ::-1].astype(np.float64)          # RGB
    coef = np.linalg.lstsq(X, C, rcond=None)[0]       # filas: a, bx, (by)
    return {'a': coef[0].round(3).tolist(), 'bx': coef[1].round(5).tolist(), 'by': (coef[2].round(5).tolist() if usar_y else [0, 0, 0])}

piezas = []
for i, c in enumerate(cs):
    if hier[i][3] != -1 or cv2.contourArea(c) / K / K < 6: continue
    x, y, w, h = cv2.boundingRect(c); bb = [x / K, y / K, w / K, h / K]
    m = np.zeros(mask.shape, np.uint8); cv2.drawContours(m, [c], -1, 1, -1)
    m_src = cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA)
    s = float(sat[m_src > 0].mean()); yc = bb[1] + bb[3] / 2
    if yc < 525: cl = 'barra'
    elif s > 60: cl = 'sf'
    else: cl = 'lrf'
    if cl == 'barra':
        poly = suave(c, 0.9, r=2)
        piezas.append({'c': 'barra', 'pts': poly, 'holes': [], 'bb': bb, 'grad': ajustar_degradado(m_src, False)})
    else:
        holes = []; j = hier[i][2]
        while j != -1:
            if cv2.contourArea(cs[j]) / K / K > 4: holes.append(suave(cs[j], 0.22))
            j = hier[j][0]
        p = {'c': cl, 'pts': suave(c, 0.22), 'holes': holes, 'bb': bb}
        if cl == 'sf': p['grad'] = None
        piezas.append(p)
        if cl == 'lrf':
            for hh in holes: piezas.append({'c': 'relleno', 'pts': hh, 'holes': [], 'bb': bb})
# degradado único para «SF» (como en el logo)
msf = np.zeros((H, W), np.uint8)
for p in piezas:
    if p['c'] == 'sf': cv2.fillPoly(msf, [np.round(np.array(p['pts'])).astype(np.int32)], 1)
gsf = ajustar_degradado(msf, True)
for p in piezas:
    if p['c'] == 'sf': p['grad'] = gsf

# aro: polígono circular perfecto
N = 720
circ = lambda r: [[round(CX + r * np.cos(2 * np.pi * k / N), 3), round(CY - r * np.sin(2 * np.pi * k / N), 3)] for k in range(N)]
piezas.append({'c': 'anillo', 'pts': circ(ROUT), 'holes': [circ(RIN)[::-1]], 'bb': [CX - ROUT, CY - ROUT, 2 * ROUT, 2 * ROUT]})

# ---------- subtítulo en Bebas Neue, letra por letra sobre las letras del logo ----------
reg = (cv2.GaussianBlur(cv2.resize(g[688:745], (W * K, 57 * K), interpolation=cv2.INTER_CUBIC), (0, 0), K * 0.45) < 128).astype(np.uint8)
n, lab, st, cen = cv2.connectedComponentsWithStats(reg, 8)
letras = sorted([st[k] for k in range(1, n) if st[k][4] > 40 * K * K / 4], key=lambda s: s[0])
texto = 'LIGAREGIONALDEFUTBOLSANFRANCISCO'
print('letras del logo:', len(letras), 'esperadas', len(texto))
font = TTFont('fuentes/BebasNeue-Regular.ttf'); gs = font.getGlyphSet(); cmap = font.getBestCmap()
class Plano(BasePen):
    def __init__(s, gs): super().__init__(gs); s.cont = []; s.cur = None
    def _moveTo(s, p): s.cur = [p]
    def _lineTo(s, p): s.cur.append(p)
    def _curveToOne(s, p1, p2, p3):
        p0 = s.cur[-1]
        for t in np.linspace(0, 1, 9)[1:]:
            s.cur.append(tuple((1 - t) ** 3 * np.array(p0) + 3 * (1 - t) ** 2 * t * np.array(p1) + 3 * (1 - t) * t ** 2 * np.array(p2) + t ** 3 * np.array(p3)))
    def _qCurveToOne(s, p1, p2):
        p0 = s.cur[-1]
        for t in np.linspace(0, 1, 7)[1:]:
            s.cur.append(tuple((1 - t) ** 2 * np.array(p0) + 2 * (1 - t) * t * np.array(p1) + t ** 2 * np.array(p2)))
    def _closePath(s):
        if s.cur and len(s.cur) > 2: s.cont.append(np.array(s.cur))
        s.cur = None
    _endPath = _closePath
area = lambda p: 0.5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])
alturas = [s[3] / K for s in letras]; ALTO = float(np.median(alturas))
cap = font['OS/2'].sCapHeight or 1400
esc = ALTO / cap
for ch, s in zip(texto, letras):
    pen = Plano(gs); gs[cmap[ord(ch)]].draw(pen)
    cont = pen.cont
    allp = np.vstack(cont); gx0, gx1 = allp[:, 0].min(), allp[:, 0].max()
    cxl = (s[0] + s[2] / 2) / K; base = (s[1] + s[3]) / K + 688       # centro x y línea de base de la letra del logo
    conv = lambda p: [[round(float(cxl + (x - (gx0 + gx1) / 2) * esc), 3), round(float(base - y * esc), 3)] for x, y in p]
    outs = [p for p in cont if area(p) < 0]; ins = [p for p in cont if area(p) >= 0]
    if not outs: outs, ins = ins, outs
    for o in outs:
        path = cv2.convexHull(o.astype(np.float32))
        holes = [conv(h) for h in ins if cv2.pointPolygonTest(o.astype(np.float32).reshape(-1, 1, 2), (float(h[0][0]), float(h[0][1])), False) > 0]
        piezas.append({'c': 'sub', 'pts': conv(o), 'holes': holes, 'bb': [s[0] / K, s[1] / K + 688, s[2] / K, s[3] / K]})

json.dump({'W': W, 'H': H, 'cx': CX, 'cy': CY, 'R': RIN + 0.5, 'piezas': piezas}, open('logo_vector.json', 'w'))
from collections import Counter
print(Counter(p['c'] for p in piezas))

# ---------- textura nítida de la pelota (dibujo del logo, blanco y negro limpio) ----------
RC = int(ROUT + 6); KT = 6
x0, y0 = int(round(CX - RC)), int(round(CY - RC))
sub = ink[max(0, y0):y0 + 2 * RC, max(0, x0):x0 + 2 * RC]
pad = np.zeros((2 * RC, 2 * RC), np.float32); pad[max(0, -y0):max(0, -y0) + sub.shape[0], max(0, -x0):max(0, -x0) + sub.shape[1]] = sub
bigp = cv2.GaussianBlur(cv2.resize(pad, (2 * RC * KT, 2 * RC * KT), interpolation=cv2.INTER_CUBIC), (0, 0), KT * 0.45)
val = np.clip((bigp - 0.5) * 3.0 + 0.5, 0, 1)
tex = ((1 - val) * 255).astype(np.uint8)
cv2.imwrite('pelota_tex.png', tex)
json.dump({'x0': x0, 'y0': y0, 'lado': 2 * RC}, open('pelota_tex.json', 'w'))
print('textura pelota', tex.shape)
