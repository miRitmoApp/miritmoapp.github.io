# Guarda las fotos ya reveladas para la app: f-<hora> (teléfono), w-<hora> (pantallas anchas), a-<hora> (el anillo), las
# máscaras de montes y anillo, y escena.json con las medidas. Después hay que pasar tonos.cjs.
#   OBRA=carpeta python exportar.py scene d000 d045 …      (unos 12 s por hora; se puede repartir en varios a la vez con
#                                                         carpetas distintas y juntarlas con --junta scene parte1 parte2 …)
import json
import os
import shutil
import sys

import numpy as np
from PIL import Image


def junta(destino, partes):
    os.makedirs(destino, exist_ok=True)
    todo = None
    for parte in partes:
        for f in os.listdir(parte):
            if f.endswith('.webp'):
                shutil.copy(f'{parte}/{f}', destino)
        datos = json.load(open(f'{parte}/escena.json'))
        if todo:
            todo['keys'].update(datos['keys'])
        else:
            todo = datos
    json.dump(todo, open(f'{destino}/escena.json', 'w'), separators=(',', ':'))


if sys.argv[1] == '--junta':
    junta(sys.argv[2], sys.argv[3:])
    sys.exit()

import revelar as R

DESTINO, horas = sys.argv[1], sys.argv[2:]
TELEFONO, ANCHA = 80, 74                                # calidad de las fotos
CORTE = 380                                             # las anchas no necesitan tanto cielo
os.makedirs(DESTINO, exist_ok=True)


def imagen(x):
    return Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype('uint8'))


def guarda(im, nombre, calidad):
    im.save(f'{DESTINO}/{nombre}.webp', quality=calidad, method=5)


def montes(mascara, nombre):
    """La silueta de los montes a media resolución, y su altura por columnas para que el sol salga de detrás."""
    guarda(imagen(mascara).resize((mascara.shape[1] // 2, mascara.shape[0] // 2), Image.LANCZOS).convert('RGB'), nombre, 80)
    altura = []
    for i in range(0, mascara.shape[1], 6):
        monte = np.where(mascara[:, i] > .5)[0]
        altura.append(round(float((mascara.shape[0] - monte[0]) / R.FOCAL), 4) if len(monte) else 0)
    return {'w': round(mascara.shape[1] / R.FOCAL, 5), 'h': round(mascara.shape[0] / R.FOCAL, 5), 'skyline': altura}


ESTRELLAS = {'a3': .55, 'o3': .55, 'a2': .12, 'o2': .12, 'n1': 1., 'n2': 1., 'n3': 1.}
claves = {}
for hora in horas:
    foto = R.revela(hora)
    guarda(imagen(foto[:, R.CENTRO]), f'f-{hora}', TELEFONO)
    guarda(imagen(foto[CORTE:]), f'w-{hora}', ANCHA)
    # El anillo se revela con la misma luz. Va sin fondo: el color, aquí, y la transparencia, en forma.webp
    exposicion, color, luces, *_, contraste = R.RECETA[hora]
    metal = R.lee(f'{R.OBRA}/anillo/{hora}.exr')
    alfa, luz = np.clip(metal[..., 3:], 0, 1), np.maximum(metal[..., :3], 0) / R.MEDIDA[hora] * exposicion
    if hora[0] == 'n':
        luz = (R.brillo(luz) * .7 + luz * .3) * R.NOCHE * .6
    metal = R.pelicula(luz / np.maximum(alfa, 1e-3) * np.array(luces), contraste, min(color, 1.25)) * alfa
    medio, alto = metal.shape[1] // 2, metal.shape[0]
    recorte = slice(medio - 450, medio + 450)
    guarda(imagen(metal[:, recorte]), f'a-{hora}', 84)
    # tone: lo clara que es la foto detrás de la hora (baja la luz del anillo de día) · deep: color del fondo del agua
    centro = foto[R.H - 1080:R.H - 500, R.CENTRO][:, 150:900].reshape(-1, 3).mean(0)
    agua = foto[:250, R.CENTRO].reshape(-1, 3).mean(0) * (.60 if hora[0] == 'd' else .40)
    claves[hora] = {'t': [0, 0, 0, 0], 'tone': round(float(np.clip((centro @ R.LUZ - .30) / .16, 0, 1)), 3), 'deep': [round(float(v), 4) for v in agua], 'stars': ESTRELLAS.get(hora, 0.)}

guarda(imagen(alfa[:, recorte, 0]).convert('RGB'), 'forma', 92)
json.dump({
    'focal': 474 / 125, 'eye': 1.1, 'dist': 33,
    'sets': {'f': montes(R.MONTES[:, R.CENTRO], 'montes'), 'w': montes(R.MONTES[CORTE:], 'montes-w')},
    'fg': {'x': round(-450 / R.FOCAL, 5), 'top': round((alto - 60) / R.FOCAL, 5), 'w': round(900 / R.FOCAL, 5), 'h': round(alto / R.FOCAL, 5)},
    'keys': claves,
}, open(f'{DESTINO}/escena.json', 'w'), separators=(',', ':'))
