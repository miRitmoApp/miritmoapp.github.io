# Fotografía el móvil de pie en el lago, recortado y con la luz de cada hora, para la página de presentación (conoce/).
# La pantalla sale apagada (cristal negro con su reflejo): la captura de la app se pone encima en pantallas.py.
#   python movil.py lejos.f32 salida ancho muestras pose:nombre:azSol:altSol …
# La pose son los grados que gira: 0 de frente, 12 mirando a la izquierda, -12 mirando a la derecha.
# Por cada pose guarda también pose<pose>.exr (rojo: la pantalla), filo<pose>.exr (los cantos con una luz de estudio, para
# que el metal se despegue del fondo) y pose<pose>.json (las esquinas de la pantalla y la línea de flotación).
import json
import math
import sys
import time

import bpy
import bmesh  # después de bpy, que es quien lo trae
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

malla, salida, W, muestras = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
pedidas = [k.split(':') for k in sys.argv[5:]]
OJO, LEJOS = 1.1, 20.                                   # metros: altura de la cámara y distancia al móvil
ANCHO, ALTO, FONDO = 4., 8.34, .46                      # el móvil, del tamaño de un edificio pequeño
ESQUINA, MARCO, BORDE = .66, .088, .034                 # radio de las esquinas, borde negro de la pantalla y canto de metal
HUNDIDO = .02                                           # lo justo para que toque el agua
AIRE = 1.16                                             # aire alrededor en la foto (ancho de la foto / ancho del móvil)
H = round(W / AIRE / ANCHO * ALTO * 1.13)

bpy.ops.wm.read_factory_settings(use_empty=True)
escena = bpy.context.scene


def material(nombre, color, aspereza, metal=0, barniz=0, brillo=.5):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF'].inputs
    p['Base Color'].default_value = (*color, 1)
    for clave, valor in (('Roughness', aspereza), ('Metallic', metal), ('Coat Weight', barniz), ('Coat Roughness', .02), ('Specular IOR Level', brillo)):
        p[clave].default_value = valor
    return m


def pon(objeto):
    escena.collection.objects.link(objeto)
    return objeto


def contorno(dentro, n=22):
    """Rectángulo de esquinas suaves (algo más cuadradas que un círculo), metido «dentro» metros."""
    a, b, r = ANCHO / 2 - dentro, ALTO / 2 - dentro, max(ESQUINA - dentro, .02)
    puntos = []
    for cx, cz, giro in ((a - r, b - r, 0), (-a + r, b - r, 1), (-a + r, -b + r, 2), (a - r, -b + r, 3)):
        for i in range(n + 1):
            t = math.pi / 2 * i / n
            c, s = math.cos(t) ** .86, math.sin(t) ** .86
            x, z = {0: (c, s), 1: (-s, c), 2: (-c, -s), 3: (s, -c)}[giro]
            puntos.append((cx + r * x, cz + r * z))
    return puntos


def cuerpo(perfil, mat, tapa=None):
    """Une contornos (metido, fondo) en una superficie. «tapa» cierra el primero con otro material."""
    me = bpy.data.meshes.new('cuerpo')
    bm = bmesh.new()
    aros = [[bm.verts.new((x, y, z)) for x, z in contorno(d)] for d, y in perfil]
    for p, q in zip(aros, aros[1:]):
        for i in range(len(p)):
            j = (i + 1) % len(p)
            bm.faces.new((p[i], p[j], q[j], q[i])).smooth = True
    if tapa is not None:
        bm.faces.new(aros[0]).material_index = 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    if tapa is not None:
        me.materials.append(tapa)
    return pon(bpy.data.objects.new('cuerpo', me))


titanio = material('titanio', (.50, .49, .475), .27, 1)
pulido = material('pulido', (.86, .85, .84), .10, 1)
cristal = material('cristal', (.0015, .0015, .002), .03, 0, 1)
pantalla = material('pantalla', (.0015, .0015, .002), .03, 0, 1)
D = FONDO / 2
movil = pon(bpy.data.objects.new('movil', None))
partes = [
    # El canto de titanio, un poco abombado, y dos filos pulidos que recogen la luz
    cuerpo([(BORDE, -D), (.012, -D + .018), (0, -D + .060), (-.012, -D * .45), (-.012, D * .45), (0, D - .060), (.012, D - .018), (BORDE, D), (BORDE + .3, D)], titanio),
    cuerpo([(BORDE + .012, -D - .006), (BORDE, -D - .004), (BORDE - .010, -D + .010)], pulido),
    # El cristal: plano, con el filo redondeado
    cuerpo([(BORDE + .040, -D - .022), (BORDE + .024, -D - .019), (BORDE + .012, -D - .006)], cristal, cristal),
]
marco_total = BORDE + MARCO
me = bpy.data.meshes.new('pantalla')
filo = [(x, z) for x, z in contorno(marco_total)]
me.from_pydata([(x, -D - .0235, z) for x, z in filo], [], [list(range(len(filo)))])
me.materials.append(pantalla)
partes.append(pon(bpy.data.objects.new('pantalla', me)))
# Los botones
for lado, z, largo in ((1, 1.35, .98), (-1, 2.28, .34), (-1, 1.52, .62), (-1, .72, .62)):
    bpy.ops.mesh.primitive_cube_add(size=1)
    boton = bpy.context.object
    boton.scale, boton.location = (.075, .155, largo), (lado * (ANCHO / 2 + .012), 0, z)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    canto = boton.modifiers.new('canto', 'BEVEL')
    canto.width, canto.segments = .03, 4
    boton.data.materials.append(titanio)
    partes.append(boton)
for x in partes:
    x.parent = movil
movil.location = (0, LEJOS, ALTO / 2 - HUNDIDO)

# ---------- Lo que se ve reflejado en él: el agua y las montañas, delante y detrás ----------
bpy.ops.mesh.primitive_plane_add(size=60000)
agua = bpy.context.object
agua.visible_camera = False
agua.data.materials.append(material('agua', (.35, .37, .4), .04))
agua.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['IOR'].default_value = 1.8
V = np.fromfile(malla, np.float32)
n = len(V) // 3
idx = np.arange(n, dtype=np.int32).reshape(n // 1500, 1500)
caras = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1)
me = bpy.data.meshes.new('montes')
me.vertices.add(n)
me.vertices.foreach_set('co', V)
me.loops.add(len(caras))
me.loops.foreach_set('vertex_index', caras)
me.polygons.add(len(caras) // 4)
me.polygons.foreach_set('loop_start', np.arange(0, len(caras), 4, dtype=np.int32))
me.update(calc_edges=True)
me.materials.append(material('nieve', (.62, .64, .68), .8))
fondo = []
for giro in (0, math.pi):
    montes = pon(bpy.data.objects.new('montes', me))
    montes.rotation_euler, montes.visible_camera = (0, 0, giro), False
    fondo.append(montes)

# Tres paneles de luz, a los lados y arriba: solo se encienden para la foto de los cantos
focos = material('focos', (0, 0, 0), 1)
focos.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (1, 1, 1, 1)
paneles = []
for sitio, giro, medida in (((-13, LEJOS - 5, 7), (math.pi / 2, 0, -math.radians(66)), (3.2, 19)), ((13, LEJOS - 5, 7), (math.pi / 2, 0, math.radians(66)), (3.2, 19)), ((0, LEJOS - 5, 21), (math.radians(35), 0, 0), (12, 4))):
    bpy.ops.mesh.primitive_plane_add(size=1, location=sitio, rotation=giro)
    panel = bpy.context.object
    panel.scale, panel.visible_camera, panel.hide_render = (*medida, 1), False, True
    panel.data.materials.append(focos)
    paneles.append(panel)

mundo = bpy.data.worlds.new('mundo')
escena.world = mundo
mundo.use_nodes = True
N, L = mundo.node_tree.nodes, mundo.node_tree.links
N.clear()
cielo, luz, fin = N.new('ShaderNodeTexSky'), N.new('ShaderNodeBackground'), N.new('ShaderNodeOutputWorld')
cielo.sky_type, cielo.sun_disc, cielo.altitude, cielo.aerosol_density = 'MULTIPLE_SCATTERING', True, 600, .8
L.new(cielo.outputs[0], luz.inputs[0])
L.new(luz.outputs[0], fin.inputs[0])

# ---------- La cámara: a ras del agua y mirando recto, así los lados del móvil quedan verticales ----------
lente = bpy.data.cameras.new('camara')
camara = pon(bpy.data.objects.new('camara', lente))
escena.camera = camara
camara.location, camara.rotation_euler = (0, 0, OJO), (math.pi / 2, 0, 0)
focal = W / AIRE / ANCHO * LEJOS                        # en píxeles: a esa distancia el móvil ocupa el ancho pedido
lente.clip_end, lente.sensor_fit, lente.sensor_width, lente.lens = 1e5, 'HORIZONTAL', 36, 36 * focal / W
suelo = focal * OJO / LEJOS                             # lo que baja su pie por debajo del horizonte
lente.shift_y = (H / 2 - suelo - H * .035) / W
foto, motor = escena.render, escena.cycles
foto.engine, foto.resolution_x, foto.resolution_y, foto.use_persistent_data, foto.film_transparent = 'CYCLES', W, H, True, True
foto.image_settings.file_format, foto.image_settings.color_depth, foto.image_settings.color_mode = 'OPEN_EXR', '32', 'RGBA'
motor.device, motor.use_adaptive_sampling, motor.adaptive_threshold, motor.use_denoising, motor.max_bounces = 'CPU', True, .015, True, 5
escena.view_settings.view_transform = 'Raw'


def retrata(ruta, m):
    motor.samples = m
    foto.filepath = ruta
    bpy.ops.render.render(write_still=True)


def pixel(p):
    v = world_to_camera_view(escena, camara, movil.matrix_world @ Vector(p))
    return [round(v.x * W, 3), round((1 - v.y) * H, 3)]


hechas = set()
for pose, nombre, az, alt in pedidas:
    antes = time.time()
    movil.rotation_euler = (0, 0, -math.radians(float(pose)))
    bpy.context.view_layer.update()
    if pose not in hechas:
        hechas.add(pose)
        a, b, y = ANCHO / 2 - marco_total, ALTO / 2 - marco_total, -D - .0235
        pie = HUNDIDO - ALTO / 2
        json.dump({'w': W, 'h': H, 'pantalla': [pixel((-a, y, b)), pixel((a, y, b)), pixel((a, y, -b)), pixel((-a, y, -b))],
                   'agua': [pixel((-ANCHO / 2, -D, pie)), pixel((ANCHO / 2, -D, pie))],
                   'cuerpo': [pixel((-ANCHO / 2, -D, ALTO / 2)), pixel((ANCHO / 2, -D, ALTO / 2))]}, open(f'{salida}/pose{pose}.json', 'w'))
        # La máscara de la pantalla: solo ella brilla
        nodos = pantalla.node_tree.nodes['Principled BSDF'].inputs
        nodos['Emission Color'].default_value, nodos['Emission Strength'].default_value, luz.inputs[1].default_value = (1, 0, 0, 1), 1, 0
        motor.use_denoising = False
        retrata(f'{salida}/pose{pose}.exr', 24)
        nodos['Emission Strength'].default_value, motor.use_denoising = 0, True
        focos.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1
        for x in paneles + fondo + [agua]:
            x.hide_render = x not in paneles
        retrata(f'{salida}/filo{pose}.exr', 48)
        for x in paneles + fondo + [agua]:
            x.hide_render = x in paneles
        luz.inputs[1].default_value = 1
    cielo.sun_rotation, cielo.sun_elevation = math.radians(float(az)), math.radians(float(alt))
    retrata(f'{salida}/{nombre}.exr', muestras)
    print('HECHA', nombre, '%.0f s' % (time.time() - antes), flush=True)
