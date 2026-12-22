# Fotografía el anillo de metal negro, recortado y con la misma luz que el paisaje, con Blender.
#   python anillo.py lejos.f32 salida ancho muestras nombre:azSol:altSol:azLuz:altLuz …
import math
import sys
import time

import bpy
import bmesh  # después de bpy, que es quien lo trae
import numpy as np

malla, salida, W, muestras = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
horas = [k.split(':') for k in sys.argv[5:]]
LEJOS, RADIO, OJO = 33., 8.7, 1.1        # metros: distancia al anillo, su radio y la altura de la cámara
FOCAL, H = 1422 * W / 1290, round(W * .36)

bpy.ops.wm.read_factory_settings(use_empty=True)
escena = bpy.context.scene


def material(nombre, color, aspereza, metal=0, barniz=0):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF'].inputs
    p['Base Color'].default_value = (*color, 1)
    for clave, valor in (('Roughness', aspereza), ('Metallic', metal), ('Coat Weight', barniz), ('Coat Roughness', .04)):
        p[clave].default_value = valor
    return m


def pon(objeto):
    escena.collection.objects.link(objeto)
    return objeto


# ---------- El anillo: perfil rectangular con cantos redondos y una ranura delante para la luz ----------
ancho, fondo, canto = .28, .475, .05
ranura, hondo = .052, .05


def esquina(x, y, a0, a1, n=5):
    return [(x + canto * math.cos(a0 + (a1 - a0) * i / n), y + canto * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


perfil = [(-ranura, -fondo), (-ranura, -fondo + hondo), (ranura, -fondo + hondo), (ranura, -fondo)]
perfil += esquina(ancho - canto, -fondo + canto, -math.pi / 2, 0) + esquina(ancho - canto, fondo - canto, 0, math.pi / 2)
perfil += esquina(-ancho + canto, fondo - canto, math.pi / 2, math.pi) + esquina(-ancho + canto, -fondo + canto, math.pi, math.pi * 1.5)
P, vueltas, k = np.array(perfil), 720, len(perfil)
puntos = np.concatenate([np.stack([(RADIO + P[:, 0]) * math.cos(a), P[:, 1], (RADIO + P[:, 0]) * math.sin(a)], 1) for a in np.arange(vueltas) * 2 * math.pi / vueltas])
caras = [(i * k + j, i * k + (j + 1) % k, (i + 1) % vueltas * k + (j + 1) % k, (i + 1) % vueltas * k + j) for i in range(vueltas) for j in range(k)]
me = bpy.data.meshes.new('anillo')
me.from_pydata(puntos.tolist(), [], caras)
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(me)
bm.free()
for cara in me.polygons:
    cara.use_smooth = True
anillo = pon(bpy.data.objects.new('anillo', me))
anillo.location = (0, LEJOS, 0)
anillo.modifiers.new('aristas', 'EDGE_SPLIT').split_angle = math.radians(35)
me.materials.append(material('negro', (.012, .012, .014), .17, .9, .6))

# ---------- Lo que solo se ve reflejado en el metal: el agua y las montañas, delante y detrás ----------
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
for giro in (0, math.pi):
    montes = pon(bpy.data.objects.new('montes', me))
    montes.rotation_euler, montes.visible_camera = (0, 0, giro), False

mundo = bpy.data.worlds.new('mundo')
escena.world = mundo
mundo.use_nodes = True
N, L = mundo.node_tree.nodes, mundo.node_tree.links
N.clear()
cielo, luz, fin = N.new('ShaderNodeTexSky'), N.new('ShaderNodeBackground'), N.new('ShaderNodeOutputWorld')
cielo.sky_type, cielo.sun_disc, cielo.altitude, cielo.aerosol_density = 'MULTIPLE_SCATTERING', True, 600, .8
L.new(cielo.outputs[0], luz.inputs[0])
L.new(luz.outputs[0], fin.inputs[0])

# ---------- La cámara: la misma que en montes.py, con 60 px por debajo del horizonte ----------
lente = bpy.data.cameras.new('camara')
camara = pon(bpy.data.objects.new('camara', lente))
escena.camera = camara
camara.location, camara.rotation_euler = (0, 0, OJO), (math.pi / 2, 0, 0)
lente.clip_end, lente.sensor_fit, lente.sensor_width, lente.lens = 1e5, 'HORIZONTAL', 36, 36 * FOCAL / W
lente.shift_y = (H / 2 - 60 * W / 1290) / W
foto, motor = escena.render, escena.cycles
foto.engine, foto.resolution_x, foto.resolution_y, foto.use_persistent_data, foto.film_transparent = 'CYCLES', W, H, True, True
foto.image_settings.file_format, foto.image_settings.color_depth, foto.image_settings.color_mode = 'OPEN_EXR', '32', 'RGBA'
motor.device, motor.samples, motor.use_adaptive_sampling, motor.adaptive_threshold = 'CPU', muestras, True, .02
motor.use_denoising, motor.max_bounces = True, 6
escena.view_settings.view_transform = 'Raw'

for nombre, az, alt, *_ in horas:
    antes = time.time()
    cielo.sun_rotation, cielo.sun_elevation = math.radians(float(az)), math.radians(float(alt))
    foto.filepath = f'{salida}/{nombre}.exr'
    bpy.ops.render.render(write_still=True)
    print('HECHA', nombre, '%.0f s' % (time.time() - antes), flush=True)
