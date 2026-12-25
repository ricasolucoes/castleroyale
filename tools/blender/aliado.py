"""Castelo de aliado do Mundo e do Atlas: duas torres altas nas pontas e o salão baixo entre elas.

A silhueta é a diferença: o Palácio do jogador tem uma ponta no meio, o castelo de outro governador tem uma torre
quadrada no meio, e este tem o meio baixo. As cores de telha e de pano são de mapa.py.
"""
import math

from castelo import COR, TIPO, Malha, capim

COR["aliado_telha"] = (.018, .105, .058)     # a das torres é mais escura: sobre a grama, em cinza, a do salão some
TIPO["aliado_telha"] = "telha"
TELHA, PANO = "mapa_telha_verde", "mapa_pano_verde"


def castelo_aliado():
    """Castelo de aliado: duas torres redondas de telhado verde, com o salão baixo entre elas."""
    m = Malha(29)
    m.caixa("terra", (0, 0, -.02), (5.95, 5.95, .05), .02)
    a = 2.6                                  # muro de oito lados: distância do centro a cada lado
    R = a / math.cos(math.pi / 8)
    P = [(R * math.cos(math.radians(45 * i - 112.5)), R * math.sin(math.radians(45 * i - 112.5))) for i in range(8)]
    for i in range(8):
        m.muro(P[i], P[(i + 1) % 8], .8, .45)
    for i in range(4):                       # torreões baixos nas quinas da frente
        with m.em(*P[i]):
            m.torre_r(.32, .95, talude=.3)
    portao(m, -a)
    with m.em(a, 0, 0, 90):
        for x in (-.55, .55):
            with m.em(x, -.22):
                m.estandarte(.3, .62, .8, cor=PANO)

    # salão de través, da torre esquerda à direita da tela
    with m.em(0, 0, 0, 45):
        L, D, H = 3.5, 2.2, 1.5
        m.casa(L, D, H, 1.1, "pedra", TELHA, .2, 0, tw=.2, th=.25, viga="bloco")
        m.caixa("bloco", (0, 0, H - .16), (L, D + .1, .12), .03)
        for x in (-.8, 0, .8):
            with m.em(x, -D / 2, .5):
                m.janela(.32, .72)

    r, h, e = .92, 3.75, 2.2                 # torres: raio, altura da pedra, distância do centro
    for lado in (-1, 1):
        with m.em(lado * e * math.sqrt(.5), lado * e * math.sqrt(.5)):
            m.torre_r(r, h, ameia=False)
            m.cil("bloco", (0, 0, h - .3), r, r + .2, .3, 28)
            m.cil("bloco", (0, 0, h), r + .2, r + .2, .16, 28)
            m.cil("pedra", (0, 0, h + .16), r, r, .42, 28)
            for g in range(-90, 181, 45):
                with m.em(rot=g):
                    with m.em(0, -r, h - 1.05):
                        m.janela(.22, .5)
            m.agulha(r + .3, 1.9, h + .5, 12, "aliado_telha", bandeira=False)
            with m.em(z=h + 2.65, esc=1.5):
                m.flamula(.55, .8, .42, PANO)

    # pé do muro: pedras, moitas e capim, como nos outros castelos
    for i in range(8):
        (x0, y0), (x1, y1) = P[i], P[(i + 1) % 8]
        for _ in range(5):
            t, k = m.r.random(), m.r.uniform(1.1, 1.2)
            x, y = (x0 + (x1 - x0) * t) * k, (y0 + (y1 - y0) * t) * k
            if y < -a and abs(x) < .9:       # entrada livre
                continue
            with m.em(x, y):
                capim(m, .25, 5)
            if m.r.random() < .5:
                q = m.r.uniform(.12, .26)
                m.caixa("bloco_escuro", (x, y, -.03), (q, q * .8, q * .7), q * .25, torto=3)
    for x, y, f in ((-1.35, -2.95, 6), (1.3, -2.95, 6), (2.95, -.95, 5), (2.95, 1.0, 0)):
        m.arbusto(x, y, .2, flores=f)
    return m


def portao(m, y):
    """Portão baixo de telhado verde, com um estandarte de cada lado."""
    with m.em(0, y, 0):
        m.casa(1.6, .95, 1.4, .6, "pedra", TELHA, .1, .08, tw=.16, th=.2, viga="bloco")
        with m.em(0, -.475, .04):
            m.portao(.82, 1.08)
        for s in (-1, 1):
            with m.em(s * .64, -.4, 0):
                m.estandarte(.24, .8, 1.2, cor=PANO)
        m.caixa("calca", (0, -.75, 0), (1.05, .5, .07), .03)
