"""Muralhas: muro com ameias ao longo do lote, portão enorme com rastrilho de ferro na face -Y e escada atrás."""

import math

from castelo import Malha, capim

COR = {
    "muro_pedra": ((.43, .375, .30), (.32, .275, .215), (.13, .11, .085)),
    "muro_base": ((.22, .205, .19), (.165, .155, .145), (.08, .075, .07)),
    "muro_bloco": (.58, .51, .405),
    "muro_escuro": (.27, .255, .235),
    "muro_piso": (.33, .295, .245),
    "muro_grade": (.235, .28, .345),
    "muro_rebite": (.42, .47, .54),
    "muro_vao": (.004, .003, .003),
    "muro_tabua": (.30, .155, .07),
    "muro_corrente": (.045, .05, .06),
    "muro_agua": (.035, .12, .15),
}
TIPO = {"muro_pedra": "pedra", "muro_base": "pedra", "muro_bloco": "bloco", "muro_escuro": "bloco", "muro_piso": "bloco",
        "muro_tabua": "madeira", "muro_agua": "agua"}
MEIO = 2.95              # meio lado útil do lote


def fiada_ameias(m, x0, x1, y, z, larg, alt, t):
    """Ameias grandes, com uma em cada ponta, vão igual entre elas e capa saliente."""
    L = x1 - x0
    n = max(2, round((L - larg) / (larg * 1.75)) + 1)
    for i in range(n):
        x = x0 + larg / 2 + i * (L - larg) / (n - 1)
        m.caixa("muro_bloco", (x, y, z - .02), (larg, t, alt), .04)
        m.caixa("muro_bloco", (x, y, z + alt - .02), (larg + .09, t + .09, .1), .035)


def talude(m, x0, x1, y0, y1, h, r):
    """Pé de muro mais largo embaixo, com cordão em cima."""
    V = [(x0 - r * .5, y0 - r, 0), (x1 + r * .5, y0 - r, 0), (x1 + r * .5, y1 + r, 0), (x0 - r * .5, y1 + r, 0),
         (x0, y0 - .03, h), (x1, y0 - .03, h), (x1, y1 + .03, h), (x0, y1 + .03, h)]
    m.faces("muro_base", V, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    m.caixa("muro_escuro", ((x0 + x1) / 2, (y0 + y1) / 2, h - .02), (x1 - x0 + .1, y1 - y0 + .14, .12), .04)


def pano(m, x0, x1, y0, y1, h, am=(.42, .42, .26), pe=.6):
    """Trecho de muro de x0 a x1 e y0 (frente) a y1: talude, mísulas, caminho de ronda e ameias na frente; atrás, só parapeito. am = largura, altura, espessura."""
    L, c, w = x1 - x0, (x0 + x1) / 2, y1 - y0
    m.caixa("muro_pedra", (c, (y0 + y1) / 2, 0), (L, w, h), .03)
    talude(m, x0, x1, y0, y1, pe, .16)
    n = max(2, round(L / .46))
    for s, y in ((-1, y0), (1, y1)):
        for i in range(n):
            m.caixa("muro_bloco", (x0 + (i + .5) * L / n, y + s * .08, h - .3), (.2, .26, .3), .04)
        m.caixa("muro_bloco", (c, y + s * .06, h - .02), (L + .12, .4, .14), .035)
        m.caixa("muro_pedra", (c, y + s * .08, h + .1), (L + .04, am[2], .2), .02)
        if s < 0:
            fiada_ameias(m, x0 - .02, x1 + .02, y - .08, h + .3, *am)
    m.caixa("muro_piso", (c, (y0 + y1) / 2, h + .01), (L, w, .06), .02)


def cunhais(m, x0, x1, y, z0, z1, e=.3):
    """Pedras de canto alternadas nas duas arestas de uma face."""
    n = int((z1 - z0) / .3)
    for i in range(n):
        a = e * (1.35 if i % 2 else .9)
        for x, s in ((x0, 1), (x1, -1)):
            m.caixa("muro_bloco", (x + s * (a / 2 - .035), y + .1, z0 + i * (z1 - z0) / n), (a, .28, (z1 - z0) / n - .02), .03)


def rastrilho(m, w, h, barras, e, sobe=.0, f=.3):
    """Portão em arco no plano y=0, voltado para -Y: moldura grossa, vão preto e grade de ferro com rebites e pontas embaixo."""
    m.prisma("muro_vao", m.arco(w, h, 12), -.02, .02)
    m.moldura(w, h, f, .3, "muro_bloco")
    m.prisma("muro_bloco", [(-f * .62, h - .06), (f * .62, h - .06), (f * .85, h + f * 1.35), (-f * .85, h + f * 1.35)], -.4, .02)
    r, passo = w / 2, w / barras
    topo = lambda x: h - r + math.sqrt(max(0, r * r - x * x))
    xs = [-r + (i + .5) * passo for i in range(barras)]
    zs = []
    z = sobe + e * 2.6
    while z < h - .3:
        zs.append(z)
        z += passo * 1.15
    for z in zs:
        l = r if z + e < h - r else math.sqrt(max(0, r * r - (z + e - h + r) ** 2))
        if l > passo * .5:
            m.caixa("muro_grade", (0, -.1, z), (2 * l + .04, e * .7, e * .85), .02, .6)
    for x in xs:
        z0, y, a, b = sobe + e * 2, -.17, e * .55, e * .4
        m.caixa("muro_grade", (x, y, z0), (e, e * .8, topo(x) - z0 + .04), .025, .75)
        m.faces("muro_grade", [(x - a, y - b, z0), (x + a, y - b, z0), (x + a, y + b, z0), (x - a, y + b, z0), (x, y, sobe)],
                [(0, 4, 1), (1, 4, 2), (2, 4, 3), (3, 4, 0)], tom=.75)
        for z in zs:
            if z + e < topo(x) - .1:
                m.bola("muro_rebite", (x, y - b, z + e * .42), (e * .32, e * .22, e * .32), 8, .7)


def lateral(m, x, y0, y1, h, am):
    """Acabamento da face +X em x: mísulas, cordão, parapeito e ameias."""
    with m.em(rot=90):
        L, c = y1 - y0, (y0 + y1) / 2
        n = max(2, round(L / .46))
        for i in range(n):
            m.caixa("muro_bloco", (y0 + (i + .5) * L / n, -x - .08, h - .3), (.2, .26, .3), .04)
        m.caixa("muro_bloco", (c, -x - .06, h - .025), (L + .1, .4, .14), .035)
        m.caixa("muro_pedra", (c, -x - .07, h + .1), (L, am[2] * .95, .195), .02)
        if L > 1.2:
            k = max(1, round((L - 2 * am[0]) / (am[0] * 1.9)))
            for i in range(k):
                y = c + (i + .5 - k / 2) * (L - am[0]) / (k + 1) * 1.02
                m.caixa("muro_bloco", (y, -x - .07, h + .28), (am[0], am[2], am[1]), .04)
                m.caixa("muro_bloco", (y, -x - .07, h + .28 + am[1]), (am[0] + .09, am[2] + .09, .1), .035)


def corpo(m, x0, x1, y0, y1, h, am, pe):
    """Corpo maciço e baixo do portão."""
    pano(m, x0, x1, y0, y1, h, am, pe)
    cunhais(m, x0, x1, y0 - .06, pe + .1, h - .32, .22)
    fiada_ameias(m, x0 - .02, x1 + .02, y1 + .08, h + .3, *am)
    m.caixa("muro_pedra", (x0 - .04, (y0 + y1) / 2, h + .1), (am[2] * .9, y1 - y0 - am[2] * .5, .2), .02)
    lateral(m, x1, y0, y1, h, am)


def escada(m, x, w, y0, y1, h):
    """Escada maciça de pedra atrás do muro: sobe do chão em y1 até o caminho de ronda em y0."""
    n = round(h / .24)
    p = (y1 - y0) / n
    for i in range(n):
        z = h * (n - i) / n
        y = y0 + (i + .5) * p
        m.caixa("muro_pedra", (x, y, 0), (w - .06, p + .01, z - .1), .01)
        m.caixa("muro_bloco", (x, y + .02, z - .11), (w + .06, p + .05, .12), .025)


def caminho(m, w, y0, y1):
    """Calçada de lajes de y0 até y1, em direção à beira do lote."""
    y = y0 - .19
    while y > y1 + .15:
        n = max(1, round(w / .5))
        for i in range(n):
            m.caixa("muro_piso", (-w / 2 + (i + .5) * w / n + m.r.uniform(-.02, .02), y, 0), (w / n - .04, .35, m.r.uniform(.06, .1)), .03, torto=.04)
        y -= .39


def verde(m, y0, y1, arb):
    """Gramado do lote, capim fora da faixa y0..y1 (muro e fosso) e arbustos (x, y, raio)."""
    m.caixa("patio", (0, 0, -.02), (5.9, 5.9, .05), .02)
    capim(m, 5.6, 230, lambda x, y: y0 < y < y1 or (abs(x) < 1.4 and y < y0), "patio")
    for x, y, r in arb:
        m.arbusto(x, y, r, "folha_escura" if r > .27 else "folha")


def muralha_1():
    """Muro baixo de ponta a ponta do lote, com ameias, portão em arco com rastrilho de ferro e escada de pedra atrás."""
    m = Malha(281)
    verde(m, -1.5, .5, ((-2.45, -1.75, .26), (2.5, -1.8, .24), (2.0, -2.5, .2), (2.55, 1.0, .28), (.9, 2.4, .3), (-2.3, -2.5, .18)))
    am, x = (.5, .36, .28), 2.8
    pano(m, -x, x, -.95, .15, 1.7, am, .5)
    cunhais(m, -x, x, -1.0, .6, 1.4, .24)
    lateral(m, x, -.95, .15, 1.7, am)
    escada(m, 1.75, .95, .2, 2.5, 1.7)
    corpo(m, -1.42, 1.42, -1.35, .2, 2.4, am, .5)
    with m.em(0, -1.35):
        rastrilho(m, 2.05, 2.0, 4, .19, .08, .28)
    caminho(m, 1.9, -1.7, -MEIO)
    return m


def muralha_2():
    """Muro mais alto e grosso, portão maior, fosso por todo o comprimento e ponte de madeira."""
    m = Malha(282)
    verde(m, -2.95, .8, ((2.6, 1.3, .28), (1.0, 2.6, .28)))
    am, x = (.54, .42, .32), 2.82
    pano(m, -x, x, -.9, .5, 2.4, am, .6)
    cunhais(m, -x, x, -.95, .7, 2.05, .24)
    lateral(m, x, -.9, .5, 2.4, am)
    escada(m, 1.8, 1.0, .55, 2.75, 2.4)
    corpo(m, -1.62, 1.62, -1.35, .55, 3.15, am, .65)
    with m.em(0, -1.35):
        rastrilho(m, 2.4, 2.65, 4, .22, .1, .31)
    fosso(m, -1.78, -2.78)
    ponte(m, 2.0, -1.5, -MEIO)
    return m


def muralha_3():
    """Duas ordens de muro ameado, portão enorme, fosso por todo o comprimento e ponte levadiça com correntes."""
    m = Malha(283)
    verde(m, -2.95, 1.2, ((2.65, 1.6, .28),))
    am, x = (.58, .48, .34), 2.84
    pano(m, -x, x, -.55, .85, 3.5, am, .6)                          # ordem de trás, alta
    cunhais(m, -x, x, -.6, .7, 3.15, .24)
    lateral(m, x, -.55, .85, 3.5, am)
    pano(m, -x, x, -1.2, -.8, 1.45, (.44, .36, .24), .45)           # ordem da frente, baixa
    with m.em(rot=90):
        m.caixa("muro_bloco", (-1.0, -x - .02, 1.425), (.55, .2, .14), .03)
    escada(m, 1.85, 1.05, .9, 2.85, 3.5)
    corpo(m, -1.82, 1.82, -1.4, .9, 4.15, am, .75)
    with m.em(0, -1.4):
        rastrilho(m, 2.75, 3.25, 4, .25, .12, .34)
    fosso(m, -1.72, -2.78)
    ponte(m, 2.3, -1.55, -MEIO, True, 3.6, -1.4)
    return m


def fosso(m, y0, y1):
    """Fosso reto de uma beira do lote à outra, com água e guias de pedra."""
    m.faces("muro_agua", [(-MEIO, y0, .07), (-MEIO, y1, .07), (MEIO, y1, .07), (MEIO, y0, .07)], [(0, 1, 2, 3)])
    for y in (y0, y1):
        n = round(2 * MEIO / .5)
        for i in range(n):
            m.caixa("muro_escuro", (-MEIO + (i + .5) * 2 * MEIO / n, y, 0), (2 * MEIO / n - .03, .22, .2 * m.r.uniform(.9, 1.15)), .04, torto=.03)
    for x in (-MEIO + .1, MEIO - .1):
        m.caixa("muro_escuro", (x, (y0 + y1) / 2, 0), (.2, y0 - y1 - .2, .17), .04)


def ponte(m, w, v0, v1, correntes=False, z=0, vc=0):
    """Ponte de pranchas de v0 a v1; com correntes, vira ponte levadiça presa ao portão na altura z."""
    n = round((v0 - v1) / .24)
    for s in (-1, 1):
        m.caixa("muro_tabua", (s * (w / 2 - .15), (v0 + v1) / 2, .1), (.2, v0 - v1, .14), .03, .1)
    for i in range(n):
        m.caixa("muro_tabua", (m.r.uniform(-.03, .03), v0 - (i + .5) * (v0 - v1) / n, .23), (w, (v0 - v1) / n - .025, .1), .02)
    for s in (-1, 1):
        x = s * (w / 2 - .06)
        m.caixa("muro_corrente", (x, (v0 + v1) / 2, .32), (.1, v0 - v1 - .1, .05), .01)
        if correntes:
            a, b = (x, v1 + .2, .36), (s * (w / 2 + .22), vc - .24, z)
            k = 14
            for i in range(k):
                p, q = (tuple(a[c] + (b[c] - a[c]) * t for c in range(3)) for t in ((i + .08) / k, (i + .92) / k))
                m.viga("muro_corrente", p, q, .15 if i % 2 else .09)
            m.caixa("muro_corrente", (b[0], vc - .06, z - .19), (.38, .14, .38), .03)
            m.viga("muro_corrente", (b[0], vc - .02, z), (b[0], vc - .3, z), .16)


PREDIOS = {"walls-level-1": muralha_1, "walls-level-2": muralha_2, "walls-level-3": muralha_3}
ESCALA = {k: 1.05 for k in PREDIOS}
