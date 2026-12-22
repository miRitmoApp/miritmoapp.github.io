# Revelado: junta montañas, cielo, nubes y bruma, y da a cada hora su color, como se haría con un negativo.
# Para ver una muestra de varias horas: OBRA=carpeta python revelar.py muestra.png d000 d500 n2 …
import os
import sys

import bpy
import numpy as np
from PIL import Image

OBRA = os.environ.get('OBRA', '.')                      # donde montes.py y anillo.py dejaron sus fotos: montes/, cielo/ y anillo/
W, H, ORILLA, FOCAL = 2758, 1180, 24, 1422.             # ORILLA: píxeles por debajo del horizonte, que se quitan
CENTRO = slice(W // 2 - 645, W // 2 + 645)              # lo que se ve en un teléfono
LUZ = np.array([.2126, .7152, .0722])
rng = np.random.default_rng(4)


def lee(ruta):
    im = bpy.data.images.load(ruta, check_existing=False)
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1].copy()


def agranda(a, w, h):
    return np.stack([np.asarray(Image.fromarray(a[..., i]).resize((w, h), Image.BICUBIC)) for i in range(a.shape[2])], -1)


def difumina(a, r):
    n = 2 * r + 1
    c = np.pad(np.cumsum(np.cumsum(np.pad(a, r, mode='edge'), 0), 1), ((1, 0), (1, 0)))
    return (c[n:, n:] - c[:-n, n:] - c[n:, :-n] + c[:-n, :-n]) / (n * n)


def suave(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def brillo(a):
    return (a * LUZ).sum(-1, keepdims=True)


# Curva de película AgX (la de Blender): las luces fuertes se van a blanco sin quemarse
ENTRA = np.array([[.842479062253094, .0423282422610123, .0423756549057051], [.0784335999999992, .878468636469772, .0784336], [.0792237451477643, .0791661274605434, .879142973793104]])
SALE = np.linalg.inv(ENTRA)


def pelicula(x, contraste, color):
    v = (np.clip(np.log2(np.maximum(x @ ENTRA, 1e-10)), -12.47393, 4.026069) + 12.47393) / 16.5
    v2 = v * v
    v4 = v2 * v2
    v = 15.5 * v4 * v2 - 40.14 * v4 * v + 31.96 * v4 - 6.868 * v2 * v + .4298 * v2 + .1191 * v - .00232
    v = np.clip(v, 0, 1) ** contraste
    gris = brillo(v)
    return np.clip((gris + color * (v - gris)) @ SALE, 0, 1)


# ---------- Nubes altas: una textura a 9 km de altura, vista en perspectiva ----------
def ruido(alto, ancho, capas, sx, sy):
    suma, total, peso = np.zeros((alto, ancho), np.float32), 0, 1
    for o in range(capas):
        h, w = max(2, int(alto / sy * 2 ** o)), max(2, int(ancho / sx * 2 ** o))
        g = rng.random((min(h, alto) + 3, min(w, ancho) + 3)).astype(np.float32)
        suma += np.asarray(Image.fromarray(g).resize((int(ancho * 1.15), int(alto * 1.15)), Image.BICUBIC))[:alto, :ancho] * peso
        total, peso = total + peso, peso * .52
    return suma / total


T = 2048
torcido, hebras = ruido(T, T, 4, 900, 900), ruido(T, T, 8, 1500, 190)
fila, columna = np.mgrid[0:T, 0:T]
mueve = ((torcido - .5) * 520).astype(int)
cirros = np.clip((hebras[(fila + mueve) % T, (columna + mueve // 2) % T] - .47) * 4.2, 0, 1) * np.clip((ruido(T, T, 4, 1100, 700) - .43) * 4.5, 0, 1)
X, Y = np.meshgrid((np.arange(W) + .5 - W / 2) / FOCAL, (np.arange(H)[::-1] + .5) / FOCAL)
lejos = 9. / np.maximum(Y, .012)
NUBES = cirros[(lejos / 120 * T).astype(int) % T, ((X * lejos / 62 + .5) * T).astype(int) % T] * np.clip((Y - .03) / .10, 0, 1)
NUBES = difumina(NUBES.astype(np.float64), 1).astype(np.float32)

# ---------- Dónde está cada píxel de montaña: distancia (km) y altura (m) ----------
sitio = lee(f'{OBRA}/montes/pos.exr')
cubre = np.clip(sitio[..., 3], 0, 1)
hay, alto_foto = cubre > .01, cubre.shape[0] - ORILLA


def entera(a, vacio=0):
    o = np.full((H, W) + a.shape[2:], vacio, np.float32)
    o[H - alto_foto:] = a[:alto_foto]
    return o


MONTES = entera(cubre)
DISTANCIA = entera(np.where(hay, sitio[..., 1] / np.maximum(cubre, 1e-3), 4e4) / 1000, 40)
ALTURA = entera(np.where(hay, sitio[..., 2] / np.maximum(cubre, 1e-3), 0))

# hora: exposición, color, tinte de las luces, tinte de las sombras, bruma (km), niebla baja, nubes, contraste
RECETA = {
    'd000': (.27, 1.66, (1.12, .95, .88), (.93, .96, 1.09), 64, .26, .95, 1.36),
    'd045': (.32, 1.60, (1.09, .96, .90), (.93, .97, 1.08), 66, .24, .95, 1.36),
    'd100': (.36, 1.44, (1.06, .98, .93), (.93, .98, 1.07), 70, .20, .8, 1.34),
    'd180': (.35, 1.38, (1.05, .99, .94), (.93, .98, 1.07), 80, .14, .65, 1.33),
    'd300': (.36, 1.40, (1.03, 1.0, .96), (.91, .97, 1.09), 90, .10, .5, 1.33),
    'd500': (.38, 1.40, (1.01, 1.0, .98), (.91, .97, 1.09), 90, .08, .40, 1.33),
    'a1': (.19, 1.24, (1.10, .95, .93), (.93, .96, 1.08), 56, .28, .95, 1.38),
    'a2': (.11, .95, (1.07, .96, .98), (.90, .96, 1.10), 50, .28, .7, 1.38),
    'a3': (.050, .70, (1.0, .97, 1.04), (.88, .96, 1.11), 44, .28, .4, 1.38),
    'n2': (.050, 1.05, (.80, .93, 1.22), (.82, .92, 1.16), 40, .32, .35, 1.32),
}
MENOS_BEIS = {'d500': .35, 'd300': .5, 'd180': .85}     # al mediodía, la bruma cerca del sol es blanca y no beis
for tarde, manana in (('d700', 'd300'), ('d820', 'd180'), ('d900', 'd100'), ('d955', 'd045'), ('d1000', 'd000'), ('o1', 'a1'), ('o2', 'a2'), ('o3', 'a3'), ('n1', 'n2'), ('n3', 'n2')):
    RECETA[tarde] = RECETA[manana]
    if manana in MENOS_BEIS:
        MENOS_BEIS[tarde] = MENOS_BEIS[manana]
MEDIDA = {}                                             # la luz de cada foto, para revelar el anillo igual (exportar.py)
NOCHE = np.array([.62, .80, 1.15])


def revela(hora):
    exposicion, color, luces, sombras, bruma, niebla, nubes, contraste = RECETA[hora]
    foto = entera(lee(f'{OBRA}/montes/{hora}.exr')[..., :3])
    cielo = lee(f'{OBRA}/cielo/{hora}.exr')[..., :3]
    cielo = np.stack([difumina(difumina(cielo[..., i].astype(np.float64), 2), 1) for i in range(3)], -1).astype(np.float32)
    cielo = agranda(cielo, W, round(cielo.shape[0] * W / cielo.shape[1]))[:-ORILLA]
    cielo = np.maximum(cielo[-H:] if cielo.shape[0] >= H else np.pad(cielo, ((H - cielo.shape[0], 0), (0, 0), (0, 0)), mode='edge'), 0)
    orilla = np.stack([np.convolve(np.pad(cielo[-60:-6].mean(0)[:, i], 80, mode='edge'), np.ones(161) / 161, 'valid') for i in range(3)], -1)[None]
    # Las nubes toman el color del horizonte, más cálido con el sol bajo
    peso = (NUBES * nubes)[..., None] * .62
    fondo = cielo * (1 - peso) + (cielo * .9 + orilla * np.array([1.25, .98, .86] if hora[0] != 'n' else [1, 1, 1]) * .75) * peso
    # Las montañas se aclaran con la distancia y tienen niebla baja junto al lago
    aire, limpio = (orilla * .80 + cielo * .20) * .62, np.exp(-np.maximum(DISTANCIA - 5, 0) / bruma)[..., None]
    baja = (np.exp(-np.maximum(ALTURA, 0) / 105) * niebla)[..., None]
    montes = (foto * limpio + aire * (1 - limpio)) * (1 - baja) + aire * baja
    a = MONTES[..., None]
    x = montes * a + fondo * (1 - a)
    altura = np.arange(H)[::-1][:, None, None] / FOCAL
    franja = np.exp(-(altura / .018) ** 1.2) * niebla * .9
    x = x * (1 - franja) + aire * franja
    MEDIDA[hora] = float(np.percentile(brillo(cielo[:, CENTRO]), 60))
    x = x / MEDIDA[hora] * exposicion
    if hora[0] == 'n':
        x = (brillo(x) * .7 + x * .3) * NOCHE * (1 - .55 * suave(altura, .02, .75))
    x = pelicula(np.maximum(x, 0) * np.array(luces), contraste, color)
    if hora in MENOS_BEIS:
        gris = brillo(x)
        x = gris + (x - gris) * (1 - np.clip((x[..., :1] - x[..., 2:]) * 9, 0, 1) * (1 - MENOS_BEIS[hora]))
    return np.clip(x * (1 - (1 - suave(brillo(x), .05, .6)) * (1 - np.array(sombras))), 0, 1)


if __name__ == '__main__':
    fotos = [np.asarray(Image.fromarray((revela(h) * 255).astype('uint8')).resize((690, 295), Image.LANCZOS)) for h in sys.argv[2:]]
    Image.fromarray(np.vstack(fotos)).save(sys.argv[1])
