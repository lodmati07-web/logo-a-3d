"""Separador de verano 7 · Blender (Eevee, sin grano).
Playa con sol, mar turquesa, sombrilla y pelota; el logo 3D del Canal 3 cae del cielo
y golpea la arena a los 6,1 s. 1920x1080, 25 fps, 8 s (frames 0-199, t = frame/25).

Uso:
  blender -b -P escena.py -- previa   -> unas imágenes sueltas a 960x540 en salida/previa_####.png
  blender -b -P escena.py -- final    -> PNG 1920x1080 de los 200 frames en salida/frames/
  (además guarda separador.blend al lado de este archivo)
"""
import bpy, json, math, re, sys, pathlib
from mathutils import Vector

AQUI = pathlib.Path(__file__).resolve().parent
COMUN = AQUI.parent / 'comun'
MODO = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'previa'
FPS, ULTIMO = 25, 199
T_GOLPE = 6.10                       # segundo del golpe (coincide con golpe.wav)

PAL = json.loads((COMUN / 'paleta.json').read_text(encoding='utf-8'))['colores']

def srgb(hexa):
    hexa = hexa.lstrip('#')
    def lin(c):
        c = int(c, 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(hexa[0:2]), lin(hexa[2:4]), lin(hexa[4:6]), 1.0)

# ---------------------------------------------------------------- escena limpia
bpy.ops.wm.read_factory_settings(use_empty=True)
esc = bpy.context.scene
esc.frame_start, esc.frame_end = 0, ULTIMO
esc.render.fps = FPS
esc.render.resolution_x, esc.render.resolution_y = 1920, 1080
for motor in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
        esc.render.engine = motor
        break
    except TypeError:
        pass
ee = esc.eevee
for attr, val in (('taa_render_samples', 64), ('use_shadows', True), ('use_raytracing', False),
                  ('shadow_ray_count', 2), ('shadow_step_count', 8)):
    if hasattr(ee, attr):
        setattr(ee, attr, val)
esc.render.use_motion_blur = True
esc.render.motion_blur_shutter = 0.5
esc.view_settings.view_transform = 'Standard'     # que los colores de la paleta queden fieles
esc.view_settings.look = 'None'
esc.render.film_transparent = False

def mat(nombre, color, rough=0.5, emision=0.0, spec=0.3):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = srgb(color)
    b.inputs['Roughness'].default_value = rough
    for k in ('Specular IOR Level', 'Specular'):
        if k in b.inputs:
            b.inputs[k].default_value = spec
            break
    if emision:
        b.inputs['Emission Color'].default_value = srgb(color)
        b.inputs['Emission Strength'].default_value = emision
    return m

M = {
    'arena': mat('arena', '#F7D9A0', 0.9, emision=0.12, spec=0.05),
    'arena_humeda': mat('arena_humeda', '#E2C28E', 0.6),
    'mar': mat('mar', PAL['turquesa'], 0.35, emision=0.25, spec=0.25),
    'sol': mat('sol', PAL['sol'], 1, emision=1.6),
    'nube': mat('nube', PAL['blanco'], 1, emision=0.55, spec=0),
    'blanco': mat('blanco', PAL['blanco'], 0.35),
    'azul': mat('azul', PAL['azul3'], 0.3),
    'amarillo': mat('amarillo', PAL['amarillo3'], 0.3),
    'rojo': mat('rojo', PAL['rojo3'], 0.3),
    'coral': mat('coral', PAL['coral'], 0.45),
    'naranja': mat('naranja', PAL['naranja'], 0.45),
    'turquesa': mat('turquesa', PAL['turquesa'], 0.5),
    'madera': mat('madera', '#C98B4E', 0.7),
}

# ---------------------------------------------------------------- cielo (degradé del canal)
mundo = bpy.data.worlds.new('cielo'); esc.world = mundo; mundo.use_nodes = True
nt = mundo.node_tree; nt.nodes.clear()
tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ')
rampa = nt.nodes.new('ShaderNodeValToRGB'); fondo = nt.nodes.new('ShaderNodeBackground')
salida = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(tc.outputs['Generated'], sep.inputs[0])
nt.links.new(sep.outputs['Z'], rampa.inputs['Fac'])
nt.links.new(rampa.outputs['Color'], fondo.inputs['Color'])
nt.links.new(fondo.outputs[0], salida.inputs[0])
el = rampa.color_ramp.elements
el[0].position, el[0].color = 0.0, srgb('#CDEBFF')
el[1].position, el[1].color = 0.55, srgb(PAL['azul3'])
e = el.new(0.12); e.color = srgb('#8CCBFF')
fondo.inputs['Strength'].default_value = 1.0
# la cámara ve el cielo tal cual; la luz ambiente es más tenue y cálida (que la arena no quede gris)
amb = nt.nodes.new('ShaderNodeBackground'); amb.inputs['Color'].default_value = srgb('#BFDFFF')
amb.inputs['Strength'].default_value = 0.45
lp = nt.nodes.new('ShaderNodeLightPath'); mez = nt.nodes.new('ShaderNodeMixShader')
nt.links.new(lp.outputs['Is Camera Ray'], mez.inputs[0])
nt.links.new(amb.outputs[0], mez.inputs[1]); nt.links.new(fondo.outputs[0], mez.inputs[2])
nt.links.new(mez.outputs[0], salida.inputs[0])

# ---------------------------------------------------------------- suelo, mar, sol, nubes
def plano(nombre, tam, loc, material, subdiv=0):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    o = bpy.context.object; o.name = nombre; o.scale = (tam[0], tam[1], 1)
    o.data.materials.append(material)
    if subdiv:
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.subdivide(number_cuts=subdiv)
        bpy.ops.object.mode_set(mode='OBJECT')
    return o

plano('arena', (60, 22), (0, -4, 0), M['arena'])
plano('orilla', (60, 1.4), (0, 7.4, 0.005), M['arena_humeda'])
mar = plano('mar', (400, 200), (0, 107.5, -0.02), M['mar'], subdiv=60)
ola = mar.modifiers.new('olas', 'WAVE')
ola.height, ola.width, ola.narrowness, ola.speed = 0.05, 1.6, 1.5, 0.04


bpy.ops.mesh.primitive_uv_sphere_add(radius=9, location=(-55, 160, 42), segments=48, ring_count=24)
sol = bpy.context.object; sol.name = 'sol'; sol.data.materials.append(M['sol'])
bpy.ops.object.shade_smooth()

def nube(x, y, z, s):
    for dx, dz, r in ((0, 0, 1.0), (1.3, -0.2, 0.8), (-1.2, -0.3, 0.75), (0.5, 0.5, 0.7)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r * s, location=(x + dx * s, y, z + dz * s))
        o = bpy.context.object; o.scale.y = 0.5; o.data.materials.append(M['nube'])
        bpy.ops.object.shade_smooth(); o.name = 'nube'
for n in ((30, 150, 30, 5), (-20, 170, 55, 6), (70, 180, 62, 7), (-90, 190, 28, 6)):
    nube(*n)

bpy.ops.object.light_add(type='SUN', location=(0, 0, 10))
luz = bpy.context.object; luz.name = 'luz_sol'
luz.data.energy = 4.0; luz.data.color = (1.0, 0.96, 0.88); luz.data.angle = math.radians(3)
luz.rotation_euler = (math.radians(38), 0, math.radians(-28))   # sombra hacia atrás a la derecha

# ---------------------------------------------------------------- logo 3D desde piezas.json
P = json.loads((COMUN / 'logos' / 'piezas.json').read_text(encoding='utf-8'))
CX, CY, ESC = P['x0'] + P['w'] / 2, P['y0'] + P['h'], 0.01   # base del logo = origen

def a_xy(x, y):
    return Vector(((float(x) - CX) * ESC, -(float(y) - CY) * ESC, 0))

def curva_desde_paths(nombre, paths, extru, material, bisel=0.006):
    cu = bpy.data.curves.new(nombre, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    cu.extrude, cu.bevel_depth, cu.bevel_resolution = extru, bisel, 2
    cu.resolution_u = 14
    for d in paths:
        toks = re.findall(r'[MLCZ]|-?[\d.]+', d)
        i, subs, act = 0, [], None
        while i < len(toks):
            t = toks[i]
            if t == 'M':
                act = [{'co': a_xy(toks[i+1], toks[i+2])}]; subs.append(act); i += 3
                act[0]['hl'] = act[0]['co'].copy(); act[0]['hr'] = act[0]['co'].copy()
            elif t == 'L':
                p = a_xy(toks[i+1], toks[i+2]); act[-1]['hr'] = act[-1]['co'].copy()
                act.append({'co': p, 'hl': p.copy(), 'hr': p.copy()}); i += 3
            elif t == 'C':
                c1, c2, p = a_xy(toks[i+1], toks[i+2]), a_xy(toks[i+3], toks[i+4]), a_xy(toks[i+5], toks[i+6])
                act[-1]['hr'] = c1; act.append({'co': p, 'hl': c2, 'hr': p.copy()}); i += 7
            elif t == 'Z':
                if len(act) > 1 and (act[-1]['co'] - act[0]['co']).length < 1e-4:
                    act[0]['hl'] = act[-1]['hl']; act.pop()
                i += 1
            else:
                i += 1
        for s in subs:
            sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(s) - 1); sp.use_cyclic_u = True
            for bp, n in zip(sp.bezier_points, s):
                bp.co, bp.handle_left, bp.handle_right = n['co'], n['hl'], n['hr']
                bp.handle_left_type = bp.handle_right_type = 'FREE'
    o = bpy.data.objects.new(nombre, cu); bpy.context.collection.objects.link(o)
    cu.materials.append(material)
    return o

logo = bpy.data.objects.new('logo', None); bpy.context.collection.objects.link(logo)
piezas = {
    'ala_arriba': (0.10, M['azul'], 0.02), 'ala_medio': (0.10, M['amarillo'], 0.0),
    'ala_abajo': (0.10, M['rojo'], -0.02), 'tres': (0.16, M['azul'], 0.0),
    'hd': (0.06, M['azul'], 0.0), 'tv_canal3': (0.06, M['azul'], 0.0),
    'arroyito': (0.05, M['azul'], 0.0),
}
for nombre, (extru, material, dz) in piezas.items():
    o = curva_desde_paths(nombre, P['piezas'][nombre], extru, material)
    # convertir a malla y dar canto blanco a las alas (como el filete blanco del SVG)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target='MESH'); o = bpy.context.object; o.select_set(False)
    if material is not M['blanco']:
        o.data.materials.append(M['blanco'])
        for f in o.data.polygons:
            if abs(f.normal.z) < 0.7:
                f.material_index = 1
    for f in o.data.polygons:
        f.use_smooth = False
    o.location.z = dz
    o.parent = logo
# de pie, mirando a cámara (-Y), apenas inclinado hacia atrás
logo.rotation_euler = (math.radians(90 - 4), 0, 0)
logo.scale = (1.15, 1.15, 1.15)

# ---------------------------------------------------------------- utilería de playa
def sombrilla(x, y, rot):
    raiz = bpy.data.objects.new('sombrilla', None); bpy.context.collection.objects.link(raiz)
    raiz.location = (x, y, 0); raiz.rotation_euler = (math.radians(rot[0]), math.radians(rot[1]), 0)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.035, depth=2.3, location=(0, 0, 1.15))
    palo = bpy.context.object; palo.data.materials.append(M['blanco']); palo.parent = raiz
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=1.5, radius2=0.03, depth=0.55, location=(0, 0, 2.25))
    tela = bpy.context.object; tela.parent = raiz
    tela.data.materials.append(M['coral']); tela.data.materials.append(M['blanco'])
    for f in tela.data.polygons:
        ang = math.atan2(f.center.y, f.center.x)
        f.material_index = int((ang + math.pi) / (2 * math.pi) * 16) % 2
    bpy.ops.object.shade_smooth()
    return raiz

def pelota(r):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=36, ring_count=18)
    o = bpy.context.object; o.name = 'pelota'
    for k in ('blanco', 'rojo', 'blanco', 'azul', 'blanco', 'amarillo'):
        o.data.materials.append(M[k])
    for f in o.data.polygons:
        ang = math.atan2(f.center.y, f.center.x)
        f.material_index = int((ang + math.pi) / (2 * math.pi) * 6) % 6
    bpy.ops.object.shade_smooth()
    return o

somb = sombrilla(-4.3, 1.8, (4, -6))
somb2 = sombrilla(5.0, 4.0, (-3, 5))
for o in [somb2] + list(somb2.children):
    pass
tela2 = [c for c in somb2.children if len(c.data.materials) == 2][0]
tela2.data.materials[0] = M['turquesa']

bpy.ops.mesh.primitive_plane_add(size=1, location=(3.4, 1.6, 0.01))
toalla = bpy.context.object; toalla.scale = (1.0, 1.9, 1); toalla.rotation_euler.z = math.radians(18)
toalla.data.materials.append(M['naranja'])

R = 0.38
bola = pelota(R)

# baldecito
bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.22, radius2=0.28, depth=0.4, location=(-2.4, -2.0, 0.2))
balde = bpy.context.object; balde.data.materials.append(M['azul']); bpy.ops.object.shade_smooth()

# ---------------------------------------------------------------- cámara
bpy.ops.object.camera_add(); cam = bpy.context.object; esc.camera = cam
cam.data.lens = 38
cam.data.dof.use_dof = False
mira = bpy.data.objects.new('mira', None); bpy.context.collection.objects.link(mira)
tr = cam.constraints.new('TRACK_TO'); tr.target = mira
tr.track_axis, tr.up_axis = 'TRACK_NEGATIVE_Z', 'UP_Y'

def clave(obj, attr, frame, valor, interp='BEZIER'):
    setattr(obj, attr, valor); obj.keyframe_insert(attr, frame=frame)

def suavizar(obj, interp='BEZIER', easing='AUTO'):
    ad = obj.animation_data
    if not ad or not ad.action:
        return
    fcs = getattr(ad.action, 'fcurves', None)
    if fcs is None:   # acciones en capas (Blender 4.4+)
        fcs = [fc for layer in ad.action.layers for strip in layer.strips
               for cb in strip.channelbags for fc in cb.fcurves]
    for fc in fcs:
        for k in fc.keyframe_points:
            k.interpolation = interp; k.easing = easing

# grúa: arranca mirando el cielo y el sol, baja a la playa, después un empuje lento
clave(cam, 'location', 0, (1.5, -15.0, 7.5))
clave(mira, 'location', 0, (-6.0, 20.0, 12.0))
clave(cam, 'location', 75, (0.6, -10.5, 1.5))
clave(mira, 'location', 75, (0.2, 0.0, 1.7))
clave(cam, 'location', 150, (0.15, -9.4, 1.15))
clave(mira, 'location', 150, (0.0, 0.0, 1.8))
clave(cam, 'location', ULTIMO, (0.0, -8.4, 1.05))
clave(mira, 'location', ULTIMO, (0.0, 0.0, 1.8))
suavizar(cam); suavizar(mira)

def kf_por_frame(obj, attr, fn, f0, f1):
    for f in range(f0, f1 + 1):
        setattr(obj, attr, fn(f)); obj.keyframe_insert(attr, frame=f)
    suavizar(obj, 'LINEAR')

# pelota: entra rodando desde la izquierda con dos piques, frena a la derecha del logo
X0, X1, F0, F1 = -9.0, 2.7, 35, 120
def pos_bola(f):
    if f <= F0: u = 0
    elif f >= F1: u = 1
    else: u = (f - F0) / (F1 - F0)
    e = 1 - (1 - u) ** 2.2                     # frena
    x = X0 + (X1 - X0) * e
    salto = 0.0
    for a, b, h in ((F0, 62, 0.9), (62, 84, 0.35), (84, 98, 0.1)):
        if a <= f <= b:
            s = (f - a) / (b - a); salto = 4 * h * s * (1 - s)
    return (x, -1.3, R + salto)
kf_por_frame(bola, 'location', pos_bola, 0, ULTIMO)
kf_por_frame(bola, 'rotation_euler', lambda f: (0, (pos_bola(f)[0] - X0) / R, 0), 0, ULTIMO)

# sombrillas: se abren con un pop (3,0 s y 3,4 s)
def pop(obj, f0):
    def s(f):
        if f < f0: return (0.001,) * 3
        u = (f - f0) / 9
        if u >= 1: return (1, 1, 1)
        k = 1 + 0.18 * math.sin(u * math.pi * 1.5) * (1 - u) if u > 0.45 else u / 0.45 * 1.12
        return (k, k, k)
    kf_por_frame(obj, 'scale', s, 0, ULTIMO)
pop(somb, 75); pop(somb2, 85)

# logo: cae del cielo con gravedad, toca la arena a T_GOLPE, se aplasta y se asienta
F_GOLPE = T_GOLPE * FPS                        # 152.5
F_CAE = F_GOLPE - 17                           # 0,68 s de caída
Z0 = 16.0
def z_logo(f):
    if f < F_CAE: return Z0
    if f < F_GOLPE:
        u = (f - F_CAE) / (F_GOLPE - F_CAE); return Z0 * (1 - u * u)
    d = f - F_GOLPE                            # rebotecito de 6 cm
    return 0.06 * math.sin(min(d / 6, 1) * math.pi) if d < 6 else 0.0
def esc_logo(f):
    b = 1.15
    # el alto del logo es su eje Y local (está parado con rotación en X)
    if f < F_GOLPE: return (b * 0.96, b * 1.06, b * 0.96) if f > F_CAE + 8 else (b, b, b)
    d = f - F_GOLPE
    k = math.exp(-d / 4.5) * math.cos(d / 2.6)  # aplaste amortiguado, quieto antes de 7 s
    return (b * (1 + 0.10 * k), b * (1 - 0.14 * k), b * (1 + 0.10 * k))
kf_por_frame(logo, 'location', lambda f: (0, 0, z_logo(f)), 0, ULTIMO)
kf_por_frame(logo, 'scale', esc_logo, 0, ULTIMO)

# polvareda de arena al golpe: granos que saltan y desaparecen antes de los 7,2 s
import random
random.seed(3)
for i in range(26):
    bpy.ops.mesh.primitive_ico_sphere_add(radius=random.uniform(0.05, 0.11), subdivisions=1)
    g = bpy.context.object; g.name = 'grano'; g.data.materials.append(M['arena_humeda'])
    ang = random.uniform(-math.pi, 0) if i % 3 else random.uniform(0, math.pi)
    v = random.uniform(1.6, 3.2); vz = random.uniform(1.5, 3.4)
    x0 = random.uniform(-1.2, 1.2)
    vida = random.uniform(12, 18)
    def p(f, ang=ang, v=v, vz=vz, x0=x0, vida=vida):
        d = max(0.0, f - F_GOLPE) / FPS
        z = max(0.0, vz * d - 4.9 * d * d)
        return (x0 + math.cos(ang) * v * d, -0.1 + math.sin(ang) * v * d * 0.6, 0.05 + z)
    def s(f, vida=vida):
        d = f - F_GOLPE
        if d < 0 or d > vida: return (0.0001,) * 3
        k = 1 - d / vida; return (k, k, k)
    kf_por_frame(g, 'location', p, 140, 185)
    kf_por_frame(g, 'scale', s, 140, 185)

# ---------------------------------------------------------------- salida
bpy.ops.wm.save_as_mainfile(filepath=str(AQUI / 'separador.blend'))
sal = AQUI / 'salida'
if MODO == 'previa':
    esc.render.resolution_percentage = 50
    for att in ('taa_render_samples',):
        if hasattr(ee, att): setattr(ee, att, 16)
    for f in (0, 40, 75, 100, 140, 150, 153, 158, 175, 199):
        esc.frame_set(f); esc.render.filepath = str(sal / f'previa_{f:04d}.png')
        bpy.ops.render.render(write_still=True)
else:
    esc.render.image_settings.file_format = 'PNG'
    esc.render.filepath = str(sal / 'frames' / 'f_')
    bpy.ops.render.render(animation=True)
print('LISTO', MODO, esc.render.engine)
