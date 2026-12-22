# Revela las fotos del móvil (movil.py) con la misma luz que el paisaje y les pone la captura de la app en la pantalla.
#   OBRA=carpeta python pantallas.py destino foto:pose:hora:captura.webp[:nombre] …
# «hora» es la foto del paisaje que se ve a la vez (d100, n1…): de ahí salen la exposición y el color.
import json
import os
import sys

import numpy as np
from PIL import Image

import revelar as R

DESTINO, pedidas = sys.argv[1], [p.split(':') for p in sys.argv[2:]]
MOVIL, CALIDAD = os.environ.get('MOVIL', f'{R.OBRA}/movil'), int(os.environ.get('CALIDAD', '84'))
FINO = 2                                                # la captura se coloca al doble de tamaño y luego se reduce: letra nítida


def medida(hora):
    """Lo clara que es esa hora, igual que al revelar el paisaje (sin tener que revelarlo entero)."""
    cielo = R.lee(f'{R.OBRA}/cielo/{hora}.exr')[..., :3]
    cielo = np.stack([R.difumina(R.difumina(cielo[..., i].astype(np.float64), 2), 1) for i in range(3)], -1).astype(np.float32)
    cielo = np.maximum(R.agranda(cielo, R.W, round(cielo.shape[0] * R.W / cielo.shape[1]))[:-R.ORILLA][-R.H:], 0)
    return float(np.percentile(R.brillo(cielo[:, R.CENTRO]), 60))


def coloca(captura, esquinas, w, h):
    """La captura vista con la perspectiva del móvil."""
    im = Image.open(captura).convert('RGB')
    a, b = [], []
    for (x, y), (u, v) in zip(esquinas, ((0, 0), (im.width, 0), (im.width, im.height), (0, im.height))):
        x, y = x * FINO, y * FINO
        a += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        b += [u, v]
    lente = np.linalg.solve(np.array(a), np.array(b))
    return np.asarray(im.transform((w * FINO, h * FINO), Image.PERSPECTIVE, tuple(lente), Image.BICUBIC).resize((w, h), Image.LANCZOS)).astype(np.float32) / 255


MEDIDA = {}
os.makedirs(DESTINO, exist_ok=True)
for nombre, pose, hora, captura, *otro in pedidas:
    foto, donde = R.lee(f'{MOVIL}/{nombre}.exr'), json.load(open(f'{MOVIL}/pose{pose}.json'))
    pantalla = np.clip(R.lee(f'{MOVIL}/pose{pose}.exr')[..., :1], 0, 1)
    exposicion, color, luces, *_, contraste = R.RECETA[hora]
    MEDIDA.setdefault(hora, medida(hora))
    alfa, luz = np.clip(foto[..., 3:], 0, 1), np.maximum(foto[..., :3], 0) / MEDIDA[hora] * exposicion
    if hora[0] == 'n':
        luz = (R.brillo(luz) * .7 + luz * .3) * R.NOCHE * .6
    # Los cantos recogen además un filo de luz del color de la hora
    filo = R.brillo(np.maximum(R.lee(f'{MOVIL}/filo{pose}.exr')[..., :3], 0)) * float(os.environ.get('FILO', '3.4'))
    luz = luz + filo * (R.NOCHE * 1.5 if hora[0] == 'n' else np.array(luces)) * exposicion / .36
    movil = R.pelicula(luz / np.maximum(alfa, 1e-3) * np.array(luces), contraste, min(color, 1.25))
    h, w = alfa.shape[:2]
    # La pantalla da su propia luz; encima queda el reflejo del cielo en el cristal, muy suave
    app = coloca(captura, donde['pantalla'], w, h)
    encendida = 1 - (1 - app) * (1 - movil * .14)
    # Los iconos blancos sobre negro necesitan un borde limpio: la máscara manda
    final = movil * (1 - pantalla) + encendida * pantalla
    salida = np.dstack([np.clip(final, 0, 1), alfa[..., 0]])
    Image.fromarray((salida * 255 + .5).astype('uint8'), 'RGBA').save(f'{DESTINO}/{otro[0] if otro else nombre}.webp', quality=CALIDAD, method=6, alpha_quality=90)
