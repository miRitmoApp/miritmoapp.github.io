# Los momentos del día que se fotografían. El sol recorre el anillo de izquierda (u=0) a derecha (u=1), igual que en la app.
# Cada hora: dónde se ve el sol (acimut y altura) y desde dónde llega la luz a las montañas, que va más de lado para que
# tengan sombras. Uso: python horas.py [nombre …] → los argumentos que piden montes.py y anillo.py
import math
import sys

RADIO, FOCAL = 125., 474.          # el anillo y la lente, en puntos de un teléfono de 393 de ancho
PIE = 1.1 / 33 * FOCAL             # lo que baja el pie del anillo por debajo del horizonte


def sol(u):
    x = -RADIO * math.cos(math.pi * u)
    y = RADIO * math.sin(math.pi * u) - PIE
    return math.degrees(math.atan2(x, FOCAL)), math.degrees(math.atan2(y, math.hypot(FOCAL, x)))


def horas():
    todas = {}
    for u in (0, .045, .10, .18, .30, .5, .70, .82, .90, .955, 1):       # d: de día
        az, alt = sol(u)
        lado, centro = (-1 if u < .5 else 1), min(u, 1 - u) * 2
        luz = (-104, 44) if u == .5 else (lado * (82 - 6 * centro), 4.6 + 30 * centro ** .85)
        todas['d%03d' % round(u * 1000)] = (az, max(alt, .4) if u in (0, 1) else alt, *luz)
    for i, alt in ((1, -2.2), (2, -4.6), (3, -7.5)):                     # a: al amanecer · o: al anochecer
        todas[f'a{i}'] = (-15, alt, -15, alt)
        todas[f'o{i}'] = (15, alt, 15, alt)
    for nombre, u, luz in (('n1', .16, (-70, 18)), ('n2', .5, (-30, 34)), ('n3', .84, (70, 18))):   # n: de noche, con luna
        az, alt = sol(u)
        todas[nombre] = (az, max(alt, 6), *luz)
    return todas


if __name__ == '__main__':
    pedidas = sys.argv[1:] or horas()
    print(' '.join(f'{n}:' + ':'.join('%.2f' % x for x in horas()[n]) for n in pedidas))
