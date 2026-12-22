# Fotografía las montañas (o solo el cielo) desde la orilla, a cada hora, con Blender.
#   python montes.py malla.f32 salida ancho alto muestras [pos] nombre:azSol:altSol:azLuz:altLuz …
# «pos» guarda además dónde está cada píxel (hace falta para la bruma). Con CIELO=1 se esconden las montañas.
import math
import os
import sys
import time

import bpy
import numpy as np

malla, salida, W, H, muestras = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
horas = [k.split(':') for k in sys.argv[6:]]
FOCAL = 1422 * float(os.environ.get('ESCALA', '1'))   # la lente en píxeles; con fotos más pequeñas, ESCALA=ancho/2758
OJO = 1.1                                             # altura de la cámara sobre el agua, en metros

bpy.ops.wm.read_factory_settings(use_empty=True)
escena = bpy.context.scene


def nodos(arbol):
    N, L = arbol.nodes, arbol.links
    N.clear()

    def nuevo(tipo, **ajustes):
        x = N.new(tipo)
        for clave, valor in ajustes.items():
            setattr(x, clave, valor)
        return x
    return nuevo, L.new


# ---------- La malla ----------
V = np.fromfile(malla, np.float32)
n = len(V) // 3
C = 3400 if n > 4e6 else 1500
idx = np.arange(n, dtype=np.int32).reshape(n // C, C)
caras = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1)
me = bpy.data.meshes.new('montes')
me.vertices.add(n)
me.vertices.foreach_set('co', V)
me.loops.add(len(caras))
me.loops.foreach_set('vertex_index', caras)
me.polygons.add(len(caras) // 4)
me.polygons.foreach_set('loop_start', np.arange(0, len(caras), 4, dtype=np.int32))
me.polygons.foreach_set('use_smooth', np.ones(len(caras) // 4, dtype=bool))
me.update(calc_edges=True)
montes = bpy.data.objects.new('montes', me)
montes.hide_render = bool(os.environ.get('CIELO'))
escena.collection.objects.link(montes)

# ---------- Roca y nieve: la nieve se queda donde la pendiente es suave, y más cuanto más arriba ----------
mat = bpy.data.materials.new('roca')
mat.use_nodes = True
nuevo, une = nodos(mat.node_tree)
fin, piel = nuevo('ShaderNodeOutputMaterial'), nuevo('ShaderNodeBsdfPrincipled')
une(piel.outputs[0], fin.inputs[0])
geo = nuevo('ShaderNodeNewGeometry')
normal, lugar = nuevo('ShaderNodeSeparateXYZ'), nuevo('ShaderNodeSeparateXYZ')
une(geo.outputs['Normal'], normal.inputs[0])
une(geo.outputs['Position'], lugar.inputs[0])


def ruido(escala, detalle, aspereza):
    t = nuevo('ShaderNodeTexNoise')
    for clave, valor in (('Scale', escala), ('Detail', detalle), ('Roughness', aspereza)):
        t.inputs[clave].default_value = valor
    une(geo.outputs['Position'], t.inputs['Vector'])
    return t.outputs[0]


def cuenta(operacion, *valores):
    t = nuevo('ShaderNodeMath', operation=operacion)
    for i, v in enumerate(valores):
        if isinstance(v, (int, float)):
            t.inputs[i].default_value = v
        else:
            une(v, t.inputs[i])
    return t.outputs[0]


def rampa(v, a, b):
    t = nuevo('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
    une(v, t.inputs['Value'])
    t.inputs['From Min'].default_value, t.inputs['From Max'].default_value = a, b
    return t.outputs[0]


grueso, fino = ruido(.0035, 8, .65), ruido(.022, 6, .7)
suave = normal.outputs[2]
suave = cuenta('ADD', suave, cuenta('MULTIPLY', cuenta('SUBTRACT', grueso, .5), .55))
suave = cuenta('ADD', suave, cuenta('MULTIPLY', cuenta('SUBTRACT', fino, .5), .15))
suave = cuenta('ADD', suave, cuenta('MULTIPLY', rampa(lugar.outputs[2], 150, 1500), .16))
roca = nuevo('ShaderNodeValToRGB')
une(fino, roca.inputs[0])
for punta, sitio, color in zip(roca.color_ramp.elements, (.3, .75), ((.022, .023, .026, 1), (.115, .112, .108, 1))):
    punta.position, punta.color = sitio, color
mezcla = nuevo('ShaderNodeMix', data_type='RGBA')
une(rampa(suave, .60, .76), mezcla.inputs[0])
une(roca.outputs[0], mezcla.inputs[6])
mezcla.inputs[7].default_value = (.80, .83, .87, 1)
une(mezcla.outputs[2], piel.inputs['Base Color'])
piel.inputs['Roughness'].default_value = .75
piel.inputs['Specular IOR Level'].default_value = .25
relieve = nuevo('ShaderNodeBump')
relieve.inputs['Strength'].default_value, relieve.inputs['Distance'].default_value = .42, 22
une(fino, relieve.inputs['Height'])
une(relieve.outputs[0], piel.inputs['Normal'])
me.materials.append(mat)

# ---------- El cielo: la cámara no ve el disco del sol (lo dibuja la app), pero su luz sí llega ----------
mundo = bpy.data.worlds.new('mundo')
escena.world = mundo
mundo.use_nodes = True
nuevo, une = nodos(mundo.node_tree)


def cielo(disco):
    c = nuevo('ShaderNodeTexSky', sky_type='MULTIPLE_SCATTERING', sun_disc=disco, altitude=600, aerosol_density=.8, ozone_density=1.)
    fondo = nuevo('ShaderNodeBackground')
    une(c.outputs[0], fondo.inputs[0])
    return c, fondo


visto, fondo_visto = cielo(False)
luz, fondo_luz = cielo(True)
rayo, junta, fin = nuevo('ShaderNodeLightPath'), nuevo('ShaderNodeMixShader'), nuevo('ShaderNodeOutputWorld')
une(rayo.outputs['Is Camera Ray'], junta.inputs[0])
une(fondo_luz.outputs[0], junta.inputs[1])
une(fondo_visto.outputs[0], junta.inputs[2])
une(junta.outputs[0], fin.inputs[0])

# ---------- La cámara: el horizonte queda 24 px por encima del borde de abajo ----------
lente = bpy.data.cameras.new('camara')
camara = bpy.data.objects.new('camara', lente)
escena.collection.objects.link(camara)
escena.camera = camara
camara.location, camara.rotation_euler = (0, 0, OJO), (math.pi / 2, 0, 0)
lente.clip_start, lente.clip_end = .1, 1e5
lente.sensor_fit, lente.sensor_width, lente.lens = 'HORIZONTAL', 36, 36 * FOCAL / W
lente.shift_y = (H / 2 - 24 * FOCAL / 1422) / W

foto, motor, capa = escena.render, escena.cycles, escena.view_layers[0]
foto.engine, foto.resolution_x, foto.resolution_y, foto.resolution_percentage, foto.use_persistent_data = 'CYCLES', W, H, 100, True
foto.image_settings.file_format, foto.image_settings.color_depth, foto.image_settings.color_mode = 'OPEN_EXR', '32', 'RGBA'
motor.device, motor.samples, motor.use_adaptive_sampling, motor.adaptive_threshold = 'CPU', muestras, True, .02
motor.use_denoising, motor.max_bounces, motor.diffuse_bounces = True, 4, 3
escena.view_settings.view_transform = 'Raw'


def dispara(nombre):
    antes = time.time()
    foto.filepath = f'{salida}/{nombre}.exr'
    bpy.ops.render.render(write_still=True)
    print('HECHA', nombre, '%.0f s' % (time.time() - antes), flush=True)


if ['pos'] in horas:
    m = bpy.data.materials.new('pos')
    m.use_nodes = True
    nuevo, une = nodos(m.node_tree)
    fin, brillo, geo = nuevo('ShaderNodeOutputMaterial'), nuevo('ShaderNodeEmission'), nuevo('ShaderNodeNewGeometry')
    une(geo.outputs['Position'], brillo.inputs[0])
    une(brillo.outputs[0], fin.inputs[0])
    capa.material_override, foto.film_transparent, motor.use_denoising, motor.samples = m, True, False, 16
    dispara('pos')
    capa.material_override, foto.film_transparent, motor.use_denoising, motor.samples = None, False, True, muestras

for nombre, *angulos in (k for k in horas if len(k) == 5):
    az, alt, az_luz, alt_luz = (math.radians(float(x)) for x in angulos)
    visto.sun_rotation, visto.sun_elevation, luz.sun_rotation, luz.sun_elevation = az, alt, az_luz, alt_luz
    dispara(nombre)
