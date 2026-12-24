"""Taverna: casa de enxaimel com andar em balanço, telhado bordô e uma caneca enorme de cerveja, com alça e espuma, sobre o frontão."""
import math

from mathutils import Matrix

from castelo import Malha, capim, lajes

COR = {
    "tav_telha": (.215, .018, .036),
    "tav_cume": (.12, .012, .022),
    "tav_viga": (.105, .045, .018),
    "tav_reboco": (.80, .67, .47),
    "tav_cerveja": (.78, .30, .022),
    "tav_cerveja_clara": (.98, .50, .06),
    "tav_vidro": (.90, .80, .58),
    "tav_espuma": (.98, .95, .86),
    "tav_barril": (.40, .18, .07),
    "tav_tampo": (.56, .32, .14),
    "tav_verde": (.08, .15, .07),
}
TIPO = {"tav_telha": "telha", "tav_cume": "bloco", "tav_viga": "madeira", "tav_reboco": "reboco", "tav_barril": "madeira", "tav_tampo": "madeira"}


def caneca(m, r=.7, h=1.5, alca=225):
    """Canecão de vidro facetado com cerveja, alça grossa em D e espuma transbordando; base em z=0."""
    m.cil("tav_vidro", (0, 0, 0), r * 1.1, r * 1.06, h * .11, 28, tom=.7)
    m.cil("tav_cerveja", (0, 0, h * .1), r, r, h * .84, 28, tom=.5)
    n = 14
    for i in range(n):
        a = 2 * math.pi * (i + .5) / n
        with m.em(r * .985 * math.cos(a), r * .985 * math.sin(a), h * .15, math.degrees(a)):
            m.caixa("tav_cerveja_clara", (0, 0, 0), (r * .1, r * .2, h * .7), .03, .6)
    m.cil("tav_vidro", (0, 0, h * .9), r * 1.07, r * 1.1, h * .1, 28, tom=.7)
    # alça: D grosso, no plano vertical que contém o eixo
    with m.em(rot=alca):
        e, P = r * .30, [(.9, .78), (1.45, .80), (1.76, .70), (1.86, .52), (1.76, .34), (1.45, .22), (.9, .20)]
        Q = [(x * r, 0, z * h) for x, z in P]
        for a, b in zip(Q, Q[1:]):
            m.viga("tav_vidro", a, b, e, .7)
        for q in Q[1:-1]:
            m.bola("tav_vidro", q, e * .56, 10, .7)
    # espuma: colchão, bolhas na borda e dois escorridos do lado da câmera
    m.cil("tav_espuma", (0, 0, h * .98), r * 1.06, r * 1.0, h * .1, 24, tom=.8)
    for i in range(9):
        a = 2 * math.pi * i / 9
        q = r * m.r.uniform(.36, .46)
        m.bola("tav_espuma", (r * .78 * math.cos(a), r * .78 * math.sin(a), h * 1.07), (q, q, q * .85), 14, .8)
    m.bola("tav_espuma", (0, 0, h * 1.13), (r * .72, r * .72, r * .5), 16, .85)
    for g, q in ((-78, .30), (-52, .46), (-20, .24)):
        a = math.radians(g)
        x, y = r * 1.02 * math.cos(a), r * 1.02 * math.sin(a)
        m.cil("tav_espuma", (x, y, h * (1.0 - q)), r * .17, r * .2, h * q, 12, tom=.8)
        m.bola("tav_espuma", (x, y, h * (1.0 - q)), r * .19, 10, .8)


def barril(m, x, y, z=0, r=.3, h=.76):
    P = ((0, .80), (.28, .97), (.5, 1.0), (.72, .97), (1, .80))
    for (a, p), (b, q) in zip(P, P[1:]):
        m.cil("tav_barril", (x, y, z + h * a), r * p, r * q, h * (b - a), 16, b == 1, tom=.6)
    m.cil("tav_tampo", (x, y, z + h - .02), r * .68, r * .68, .03, 16)
    for k, p in ((.10, .90), (.30, 1.0), (.66, 1.0), (.86, .91)):
        m.cil("ferro", (x, y, z + h * k), r * p + .012, r * p + .012, .05, 16, False)


def barril_deitado(m, x, y, z, r=.36, h=.9, rot=0):
    """Barril deitado sobre berço, tampo com torneira para -Y local."""
    with m.em(x, y, z, rot):
        for q in (-.28, .28):
            m.caixa("tav_viga", (0, q * h, 0), (r * 1.7, .12, r * .42), .02)
        antes = m.M
        m.M = antes @ Matrix.Translation((0, h / 2, r * 1.12)) @ Matrix.Rotation(math.radians(90), 4, "X")
        barril(m, 0, 0, 0, r, h)
        m.M = antes
        m.viga("ouro", (0, -h / 2 + .02, r * .75), (0, -h / 2 - .2, r * .75), .07)
        m.caixa("ouro", (0, -h / 2 - .14, r * .75), (.05, .05, .15), .01)


def mesa(m, x, y, rot=0, canecas=2):
    """Mesa de tábuas com dois bancos e canecas pequenas."""
    with m.em(x, y, 0, rot):
        m.caixa("tav_tampo", (0, 0, .5), (1.05, .56, .08), .02, .7)
        for s in (-1, 1):
            m.caixa("tav_viga", (s * .38, 0, 0), (.1, .42, .51), .015)
            m.caixa("tav_tampo", (0, s * .5, .26), (1.0, .2, .06), .02, .4)
            for q in (-1, 1):
                m.caixa("tav_viga", (q * .36, s * .5, 0), (.08, .16, .27), .01)
        for i in range(canecas):
            with m.em(-.25 + .48 * i, .06 * (-1) ** i, .58, 0, .22):
                caneca(m, .7, 1.4)


def enxaimel(m, L, h, n, vaos=(), diag=(), jan=(.34, .5)):
    """Vigamento aparente no plano y=0 (frente -Y): soleira, frechal, montantes, escoras e janelas."""
    e = .15
    for z in (0, h - e):
        m.caixa("tav_viga", (0, -.03, z), (L + .06, .12, e), .015)
    for i in range(n + 1):
        m.caixa("tav_viga", (-L / 2 + e / 2 + (L - e) * i / n, -.028, e - .02), (e, .11, h - 2 * e + .04), .015)
    p = (L - e) / n
    for i in range(n):
        xc = -L / 2 + e / 2 + p * (i + .5)
        if i in vaos:
            jh = min(jan[1], h - 2 * e - .2)
            with m.em(xc, -.015, (h - jh) / 2 + .02):
                m.janela_q(min(jan[0], p - .52), jh, veneziana="tav_verde")
        elif i in diag:
            s = 1 if i < n / 2 else -1
            a, b = p / 2 - e * .7, h / 2 - e * 1.05
            m.viga("tav_viga", (xc - s * a, -.03, h / 2 - b), (xc + s * a, -.03, h / 2 + b), .11)


def balanco(m, W, D, z, j, nx, ny):
    """Pontas de vigota e mãos-francesas que sustentam o andar saliente, na frente e na lateral direita."""
    for L, prof, rot, n in ((W, D, 0, nx), (D, W, 90, ny)):
        with m.em(rot=rot):
            for i in range(n + 1):
                x = -L / 2 + .12 + (L - .24) * i / n
                m.caixa("tav_viga", (x, -prof / 2 - j / 2 + .03, z - .14), (.13, j + .1, .15), .015)
                m.viga("tav_viga", (x, -prof / 2 + .02, z - .14 - j * 1.5), (x, -prof / 2 - j * .85, z - .1), .1)


def telhado_frontao(m, W, D, z, h, rh, o=.22, g=.24, nx=2, ny=2, jan_f=(0, 1), jan_l=(0, 1), diag_f=(), diag_l=()):
    """Último andar de reboco com telhado de duas águas, cumeeira em Y e frontão de enxaimel para -Y."""
    with m.em(rot=-90):
        m.casa(D, W, h, rh, "tav_reboco", "tav_telha", o, g, tw=.2, th=.26, z=z, viga="tav_viga", cume="tav_cume")
    with m.em(0, -D / 2, z):
        enxaimel(m, W, h, nx, jan_f, diag_f)
        with m.em(0, 0, h):                       # frontão
            m.caixa("tav_viga", (0, -.03, 0), (.14, .1, rh - .16), .015)
            for s in (-1, 1):
                m.viga("tav_viga", (s * W * .27, -.03, .02), (s * W * .10, -.03, rh * .58), .1)
    with m.em(W / 2, 0, z, 90):
        enxaimel(m, D, h, ny, jan_l, diag_l)


def terreo(m, W, D, h):
    m.caixa("pedra_escura", (0, 0, 0), (W + .16, D + .16, .24), .05)
    m.caixa("pedra", (0, 0, .2), (W, D, h - .2), .03)
    for sx, sy in ((-1, -1), (1, -1), (1, 1)):
        for i in range(max(2, round(h / .36))):
            hh = (h - .22) / max(2, round(h / .36))
            m.caixa("bloco", (sx * (W / 2 - .1), sy * (D / 2 - .1), .22 + i * hh), (.34 - .08 * (i % 2), .26 + .08 * (i % 2), hh - .02), .03)


def suporte(m, D, z, r, h):
    """Caneca de pé sobre um estrado cavalgado na cumeeira, com escoras presas ao frontão. z = altura da cumeeira."""
    y0 = -D / 2
    t = r * 1.3
    zt = z + .2
    m.caixa("tav_viga", (0, y0 + .06 + t / 2, z - .62), (t * 1.15, t * .95, .84), .03, .5)
    m.caixa("tav_tampo", (0, y0 - .02, zt), (t * 2, t * 2, .14), .03, .6)
    for s in (-1, 1):
        m.caixa("tav_viga", (s * t * .62, y0 - .02, zt - .12), (.14, t * 1.96, .14), .015)
        m.viga("tav_viga", (s * .2, y0 + .01, z - 1.0), (s * t * .62, y0 - t * .86, zt - .04), .14)
    with m.em(0, y0 - .02, zt + .14):
        caneca(m, r, h)


def chamine(m, x, y, z0, z1, s=.5):
    m.caixa("pedra", (x, y, z0), (s, s, z1 - z0), .03)
    m.caixa("bloco", (x, y, z1 - .02), (s + .16, s + .16, .13), .03)
    m.cil("tav_barril", (x, y, z1 + .1), .13, .1, .24, 10)


def torta(m, kx, ky=0):
    """Inclina tudo que vem depois: x += kx*z. Contínuo, então nada se solta."""
    m.M = m.M @ Matrix(((1, 0, kx, 0), (0, 1, ky, 0), (0, 0, 1, 0), (0, 0, 0, 1)))


def lote(m, vao):
    m.caixa("terra_lote", (0, 0, -.02), (5.9, 5.9, .05), .02)
    m.meio_fio(5.9, vao=vao)


def taverna_1():
    """Casinha de enxaimel com sobrado baixo em balanço, telhado bordô, caneca sobre o frontão, mesa e barris."""
    m = Malha(901)
    lote(m, (-1.6, -.5))
    W, D, j = 2.1, 2.3, .2
    with m.em(-1.0, .55):
        torta(m, -.03)
        terreo(m, W, D, 1.15)
        balanco(m, W, D, 1.15, j, 3, 3)
        telhado_frontao(m, W + 2 * j, D + 2 * j, 1.13, .85, 1.05, jan_l=(0, 1), jan_f=(0, 1))
        with m.em(0, -D / 2, .08):
            m.porta(.6, .92)
        suporte(m, D + 2 * j, 3.03, .56, 1.2)
    lajes(m, -1.55, -.45, -2.98, -.75)
    lajes(m, .6, 2.7, -2.4, -.2)
    mesa(m, 1.6, -1.45, 0)
    barril(m, .75, .45)
    barril(m, .75, 1.15)
    barril(m, 1.4, .8)
    m.arbusto(2.35, 1.9, .28)
    m.arbusto(-2.45, -2.0, .24)
    capim(m, 5.5, 150, lambda x, y: (x < .4 and y > -.9) or (-1.7 < x < -.3 and y < 0) or (.5 < x and -2.5 < y < 1.4))
    return m


def taverna_2():
    """Sobrado maior em balanço com ala lateral mais baixa, chaminé, caneca maior e pátio com mesas e barris."""
    m = Malha(902)
    lote(m, (-1.75, -.55))
    W, D, j = 2.4, 3.2, .24
    with m.em(1.0, 1.25):                                    # ala lateral, cumeeira em X
        terreo(m, 2.6, 1.9, 1.2)
        m.casa(2.6, 1.9, 1.75, 1.0, "tav_reboco", "tav_telha", .2, .2, tw=.2, th=.26, viga="tav_viga", cume="tav_cume")
        m.caixa("pedra", (0, 0, .2), (2.64, 1.94, .8), .03)
        with m.em(0, -.95, 1.0):
            enxaimel(m, 2.6, .75, 3, (1, 2), (), (.34, .36))
        with m.em(1.3, 0, 1.0, 90):
            enxaimel(m, 1.9, .75, 2, (0, 1), (), (.3, .36))
    with m.em(-1.1, .35):
        torta(m, -.035)
        terreo(m, W, D, 1.35)
        balanco(m, W, D, 1.35, j, 4, 5)
        telhado_frontao(m, W + 2 * j, D + 2 * j, 1.33, 1.2, 1.4, ny=4, jan_l=(1, 2), diag_l=(0, 3))
        with m.em(0, -D / 2, .1):
            m.porta(.68, 1.05)
        chamine(m, .75, 1.0, 2.9, 4.35, .46)
        suporte(m, D + 2 * j, 3.93, .66, 1.42)
    lajes(m, -1.7, -.5, -2.98, -1.35)
    lajes(m, .5, 2.75, -2.6, .1)
    mesa(m, 1.88, -.75, 0)
    mesa(m, 1.88, -2.05, 0)
    barril_deitado(m, .72, -.55, 0, .33, .8, 90)
    barril(m, .72, -1.4, 0, .27, .68)
    m.arbusto(2.55, .15, .22)
    capim(m, 5.5, 100, lambda x, y: (x < .6 and y > -1.6) or (-1.8 < x < -.4 and y < 0) or (.4 < x))
    return m


def taverna_3():
    """Casarão torto de três andares, cada um mais saliente que o de baixo, com ala de dois andares, chaminés, caneca gigante e pátio cheio."""
    m = Malha(903)
    lote(m, (-1.8, -.55))
    W, D, j = 2.3, 3.3, .2
    with m.em(1.15, 1.4):                                    # ala de dois andares, frontão para +X
        torta(m, .02)
        terreo(m, 2.5, 1.9, 1.35)
        balanco(m, 2.5, 1.9, 1.35, .16, 4, 3)
        m.casa(2.82, 2.22, 1.15, 1.15, "tav_reboco", "tav_telha", .2, .2, tw=.2, th=.26, z=1.33, viga="tav_viga", cume="tav_cume")
        with m.em(0, -1.11, 1.33):
            enxaimel(m, 2.82, 1.15, 3, (1, 2))
        with m.em(1.41, 0, 1.33, 90):
            enxaimel(m, 2.22, 1.15, 2, (0, 1))
            m.caixa("tav_viga", (0, -.03, 1.15), (.14, .1, .98), .015)
        with m.em(1.25, 0, .08, 90):
            m.porta(.62, 1.0)
    with m.em(-1.15, .4):
        torta(m, -.035)
        terreo(m, W, D, 1.4)
        balanco(m, W, D, 1.4, j, 4, 5)
        W2, D2 = W + 2 * j, D + 2 * j
        m.caixa("tav_reboco", (0, 0, 1.38), (W2, D2, 1.1), .02)
        with m.em(0, -D2 / 2, 1.38):
            enxaimel(m, W2, 1.1, 2, (0, 1))
        with m.em(W2 / 2, 0, 1.38, 90):
            enxaimel(m, D2, 1.1, 4, (0, 1), (2, 3))
        balanco(m, W2, D2, 2.5, .17, 4, 5)
        W3, D3 = W2 + .34, D2 + .34
        telhado_frontao(m, W3, D3, 2.48, 1.05, 1.35, ny=4, jan_l=(1, 2), diag_l=(0, 3))
        with m.em(0, -D / 2, .1):
            m.porta(.72, 1.08)
        chamine(m, .8, 1.15, 3.9, 5.25, .5)
        suporte(m, D3, 4.88, .75, 1.55)
    lajes(m, -1.75, -.5, -2.98, -1.4)
    lajes(m, .5, 2.78, -2.75, .1)
    mesa(m, 1.95, -.75, 0)
    mesa(m, 1.95, -2.05, 0)
    barril_deitado(m, .72, -.5, 0, .34, .8, 90)
    barril(m, .75, -1.3, 0, .28, .7)
    barril(m, .75, -1.95, 0, .28, .7)
    capim(m, 5.5, 60, lambda x, y: (x < .7 and y > -1.6) or (-1.9 < x < -.4 and y < 0) or (.4 < x))
    return m


PREDIOS = {"tavern-level-1": taverna_1, "tavern-level-2": taverna_2, "tavern-level-3": taverna_3}
