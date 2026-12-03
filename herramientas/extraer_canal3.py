"""Extrae los isologotipos de Canal 3 Arroyito del PDF original (vectorial, Illustrator) a SVG limpios.
Uso: python3 herramientas/extraer_canal3.py ejemplos/canal3/original_canal3_logo.pdf ejemplos/canal3/logos
Necesita pdftocairo (poppler). Toma la página 2 (versiones planas) y separa las piezas por posición."""
import re, subprocess, sys, json, pathlib, tempfile
pdf, out = sys.argv[1], pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
tmp = pathlib.Path(tempfile.mkdtemp()) / 'p2.svg'
subprocess.run(['pdftocairo', '-svg', '-f', '2', '-l', '2', pdf, str(tmp)], check=True)
paths = re.findall(r'<path[^>]*fill="rgb\(0%, 35[^"]*"[^>]*d="([^"]+)"', tmp.read_text())
assert len(paths) == 22, len(paths)
# piezas de la versión azul (orden del PDF)
P = {'tv_canal3': paths[0:8], 'arroyito': paths[8:16], 'tres': [paths[16]], 'hd': paths[17:19],
     'ala_abajo': [paths[19]], 'ala_medio': [paths[20]], 'ala_arriba': [paths[21]]}
X0, Y0 = 721, 420  # esquina del logo en la página
COL = {'azul': '#005AFF', 'rojo': '#FF0613', 'amarillo': '#FFF000', 'blanco': '#FFFFFF'}
TRI = {'ala_arriba': COL['azul'], 'ala_medio': COL['amarillo'], 'ala_abajo': COL['rojo']}  # como la versión de la esfera
def g(nombre, fill, trazo=''):
    return f'<g id="{nombre}" fill="{fill}"{trazo}>' + ''.join(f'<path d="{d}"/>' for d in P[nombre]) + '</g>'
def svg(nombres, w, h, fills, trazos=lambda n: ''):
    cuerpo = ''.join(g(n, fills(n), trazos(n)) for n in nombres)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w*4}" height="{h*4}">'
            f'<g transform="translate({-X0+2} {-Y0+2})">{cuerpo}</g></svg>\n')
ISO = ['ala_abajo', 'ala_medio', 'ala_arriba', 'tres', 'hd']
TODO = ISO + ['tv_canal3', 'arroyito']
for c, hexa in COL.items():
    (out / f'canal3_isologotipo_{c}.svg').write_text(svg(TODO, 224, 273, lambda n: hexa))
    (out / f'canal3_isotipo_{c}.svg').write_text(svg(ISO, 216, 184, lambda n: hexa))
for fondo, tres in (('fondo_oscuro', COL['blanco']), ('fondo_claro', COL['azul'])):
    f = lambda n: TRI.get(n, tres)
    (out / f'canal3_isotipo_tricolor_{fondo}.svg').write_text(svg(ISO, 216, 184, f))
    (out / f'canal3_isologotipo_tricolor_{fondo}.svg').write_text(svg(TODO, 224, 273, f))
# sobre fondo azul: alas con filete blanco (como la versión de la esfera del PDF) para que el ala azul se despegue
filete = lambda n: ' stroke="#FFFFFF" stroke-width="2.4" stroke-linejoin="round" paint-order="stroke"' if n.startswith('ala') else ''
f = lambda n: TRI.get(n, COL['blanco'])
(out / 'canal3_isotipo_tricolor_sobre_azul.svg').write_text(svg(ISO, 216, 184, f, filete))
(out / 'canal3_isologotipo_tricolor_sobre_azul.svg').write_text(svg(TODO, 224, 273, f, filete))
# piezas sueltas para animar (coordenadas en unidades del logo, origen arriba-izquierda)
(out / 'piezas.json').write_text(json.dumps({'x0': X0 - 2, 'y0': Y0 - 2, 'w': 224, 'h': 273, 'colores': COL, 'tricolor': TRI,
                                             'piezas': P}, indent=1))
print('listo:', sorted(p.name for p in out.iterdir()))
