import cv2, numpy as np, json
im = cv2.imread('logo.png'); H, W = im.shape[:2]
CX, CY, RD = 398.25, 242.25, 231.0       # centro de la pelota y radio del «domo» (dentro del aro negro)
K = 3                                      # calco a 3x para contornos suaves
big = cv2.resize(im, (W * K, H * K), interpolation=cv2.INTER_CUBIC)
cv2.imwrite('logo_tex.png', cv2.resize(im, (W * 2, H * 2), interpolation=cv2.INTER_CUBIC))
hsv = cv2.cvtColor(big, cv2.COLOR_BGR2HSV); g = cv2.cvtColor(big, cv2.COLOR_BGR2GRAY)
ink = ((g < 215) | (hsv[..., 1] > 50)).astype(np.uint8)
yy, xx = np.mgrid[0:H * K, 0:W * K]
ink[np.hypot(xx / K - CX, yy / K - CY) < RD] = 0
ink = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
cs, hier = cv2.findContours(ink, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
hier = hier[0]
sat = hsv[..., 1]
piezas = []
def pts(c):
    a = cv2.approxPolyDP(c, 1.2, True)[:, 0].astype(float) / K
    return [[round(x, 2), round(y, 2)] for x, y in a]
for i, c in enumerate(cs):
    if hier[i][3] != -1: continue
    area = cv2.contourArea(c) / K / K
    if area < 6: continue
    x, y, w, h = cv2.boundingRect(c); bb = [x / K, y / K, w / K, h / K]
    m = np.zeros(ink.shape, np.uint8); cv2.drawContours(m, [c], -1, 1, -1); m &= ink
    s = float(sat[m > 0].mean())
    holes = []; j = hier[i][2]
    while j != -1:
        if cv2.contourArea(cs[j]) / K / K > 4: holes.append(pts(cs[j]))
        j = hier[j][0]
    yc = bb[1] + bb[3] / 2; xc = bb[0] + bb[2] / 2
    if bb[2] > 400 and bb[3] > 400: cl = 'anillo'
    elif yc < 525: cl = 'barra' if s > 60 else 'linea'
    elif yc < 690: cl = 'sf' if s > 60 else 'lrf'
    else: cl = 'sub'
    piezas.append({'c': cl, 'pts': pts(c), 'holes': holes, 'bb': [round(v, 1) for v in bb], 's': round(s)})
    if cl == 'lrf':
        for hpts in holes: piezas.append({'c': 'relleno', 'pts': hpts, 'holes': [], 'bb': [round(v, 1) for v in bb], 's': 0})
json.dump({'W': W, 'H': H, 'cx': CX, 'cy': CY, 'R': RD, 'piezas': piezas}, open('logo_formas.json', 'w'))
from collections import Counter
print(Counter(p['c'] for p in piezas), 'puntos', sum(len(p['pts']) for p in piezas))
for p in piezas:
    if p['c'] in ('barra', 'linea', 'anillo', 'sf', 'lrf'): print(p['c'], p['bb'], p['s'], len(p['pts']), len(p['holes']))
# decal for the hexagon print: wordmark crop with alpha from ink
crop = im[540:735, :]
gc = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY).astype(np.float32); sc = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)[..., 1].astype(np.float32)
a = np.clip(np.maximum((255 - gc) / 160, sc / 120), 0, 1)
rgba = np.dstack([crop, (a * 255).astype(np.uint8)])
cv2.imwrite('logo_marca.png', cv2.resize(rgba, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC))
