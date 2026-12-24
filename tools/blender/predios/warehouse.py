"""Armazém: galpão largo de telhado em arco (abóbada de berço em ardósia clara), portas duplas, caixotes e barris."""
import math

from castelo import Malha, capim, lajes

COR = {
    "ware_ardosia": (.36, .335, .285),
    "ware_nervura": (.66, .63, .57),
    "ware_parede": ((.66, .52, .37), (.50, .38, .26), (.21, .16, .11)),
    "ware_arco": (.80, .72, .59),
    "ware_porta": (.33, .135, .048),
    "ware_porta_viga": (.62, .36, .15),
    "ware_caixa": (.62, .38, .16),
    "ware_caixa_viga": (.36, .185, .075),
    "ware_barril": (.40, .18, .07),
    "ware_saco": (.70, .56, .36),
    "ware_corda": (.93, .82, .58),
}
TIPO = {"ware_ardosia": "telha", "ware_nervura": "bloco", "ware_parede": "pedra", "ware_arco": "bloco", "ware_porta": "tabua", "ware_porta_viga": "madeira",
        "ware_caixa": "madeira", "ware_caixa_viga": "madeira", "ware_barril": "madeira"}


def meia_lua(R, z, n=20):
    return [(R * math.cos(math.pi * i / n), z + R * math.sin(math.pi * i / n)) for i in range(n + 1)]


def aduelas(m, R0, R1, z, y0, y1, n, mat="ware_arco"):
    """Arco de pedras aparentes no plano XZ."""
    for i in range(n):
        a, b = math.pi * (i + .02) / n, math.pi * (i + .98) / n
        e = .03 if i % 2 else 0
        P = lambda q, r: (r * math.cos(q), z + r * math.sin(q))
        c = (a + b) / 2
        m.prisma(mat, [P(a, R0), P(a, R1 + e), P(c, R1 + e), P(b, R1 + e), P(b, R0), P(c, R0)], y0, y1)


def abobada(m, W, D, H, nerv=2, janelas=0, oculo=True):
    """Galpão com cumeeira em Y: paredes até H, abóbada de raio W/2 e oitões redondos."""
    R = W / 2 + .1
    m.caixa("pedra_escura", (0, 0, 0), (W + .2, D + .2, .34), .06)
    m.caixa("ware_parede", (0, 0, .3), (W, D, H - .3), .02)
    for s in (-1, 1):
        m.caixa("ware_arco", (s * W / 2, 0, H - .12), (.3, D + .1, .15), .03)
    m.prisma("ware_parede", meia_lua(W / 2, H - .02), -D / 2, -D / 2 + .15)
    m.prisma("ware_parede", meia_lua(W / 2, H - .02), D / 2 - .15, D / 2)
    n = 7
    for i in range(n):
        a, b = math.pi / 2 * i / n, math.pi / 2 * (i + 1) / n
        for s in (1, -1):
            p = lambda q, y: (s * R * math.cos(q), y, H + R * math.sin(q))
            y0, y1 = -s * D / 2, s * D / 2
            m.telhas("ware_ardosia", p(a, y0), p(a, y1), p(b, y1), p(b, y0), .26, .22, .05)
    aduelas(m, W / 2 - .12, R + .17, H, -D / 2 - .12, -D / 2 + .16, 2 * round(W * 2.6) + 1)
    for k in range(nerv):                                  # nervuras de pedra que marcam a curva
        y = -D / 2 + (k + 1) * D / nerv - (.1 if k == nerv - 1 else 0)
        aduelas(m, R - .05, R + .11, H, y - .09, y + .09, 13, "ware_nervura")
    with m.em(rot=90):                                     # lateral à vista: pilastras e janelas baixas
        for k in range(nerv + 1):
            y = -D / 2 + k * D / nerv
            m.caixa("ware_arco", (min(D / 2 - .13, max(-D / 2 + .13, y)), -W / 2 - .06, 0), (.26, .2, H - .05), .03)
        for k in range(janelas):
            with m.em(-D / 2 + (k + .5) * D / janelas, -W / 2, H * .5):
                m.janela(.3, min(.6, H * .36))
    for s in (-1, 1):
        m.caixa("ware_arco", (s * (W / 2 + .05), -D / 2 - .04, 0), (.36, .22, H - .14), .03)
        m.caixa("ware_arco", (s * (W / 2 + .06), -D / 2 - .02, H - .15), (.50, .34, .16), .03)


def lanternim(m, W, D, zb, zn):
    """Lanternim em arco a cavalo na cumeeira: soco de pedra de zb para cima, nascença do arco em zn."""
    R, z0 = W / 2 + .1, zn - .27
    m.caixa("ware_nervura", (0, 0, zb), (W + .34, D + .34, z0 - zb), .04)
    m.caixa("ware_parede", (0, 0, z0 - .02), (W, D, zn - z0 + .02), .02)
    for y in (-D / 2, D / 2 - .15):
        m.prisma("ware_parede", meia_lua(W / 2, zn - .02), y, y + .15)
    n = 4                                                  # mesma fiada (~.19) da abóbada grande
    for i in range(n):
        a, b = math.pi / 2 * i / n, math.pi / 2 * (i + 1) / n
        for s in (1, -1):
            p = lambda q, y: (s * R * math.cos(q), y, zn + R * math.sin(q))
            y0, y1 = -s * D / 2, s * D / 2
            m.telhas("ware_ardosia", p(a, y0), p(a, y1), p(b, y1), p(b, y0), .26, .22, .05)
    aduelas(m, W / 2 - .12, R + .12, zn, -D / 2 - .1, -D / 2 + .14, 9)
    aduelas(m, R - .05, R + .1, zn, D / 2 - .16, D / 2 + .04, 9, "ware_nervura")
    for sx in (-1, 1):
        for sy in (-1, 1):                                 # pilar inteiro, do soco à nascença
            m.caixa("ware_arco", (sx * (W / 2 + .01), sy * (D / 2 - .02), z0 - .02), (.27, .25, zn - z0 + .03), .025)
    with m.em(0, -D / 2, zn - .06):
        m.prisma("escuro", m.arco(.5, .52, 8), -.03, .02)
        m.moldura(.5, .52, .1, .1, "ware_arco")


def portas(m, w, h):
    """Portas duplas de arco no plano y=0, com travessas em X e ferragens."""
    m.prisma("ware_porta", m.arco(w, h, 12), -.07, .02)
    m.moldura(w, h, .19, .2, "ware_arco")
    t = .075 + w * .025
    hz = h - w / 2                                         # nascença do arco
    for s in (-1, 1):
        x0, x1 = s * t * .55, s * (w / 2 - t * .5)
        for x in (x0, x1):
            m.caixa("ware_porta_viga", (x, -.1, .03), (t, .08, hz), .012)
        for z in (.03, hz - t * .4):
            m.caixa("ware_porta_viga", ((x0 + x1) / 2, -.105, z), (abs(x1 - x0) + t, .08, t), .012)
        m.viga("ware_porta_viga", (x0, -.1, .1), (x1, -.1, hz), t * .85)
        m.viga("ware_porta_viga", (x1, -.1, .1), (x0, -.1, hz), t * .85)
        m.bola("ferro", (s * t * 1.5, -.17, h * .42), .05, 8)
    m.caixa("ferro", (0, -.09, hz), (.035, .05, w * .46), .005)


def alcapao(m, w, h):
    """Porta de carga no alto do oitão, com viga e caixote içado por corda clara."""
    m.prisma("escuro", m.arco(w, h, 8), -.03, .02)
    m.moldura(w, h, .12, .14, "ware_arco")
    m.caixa("ware_porta_viga", (0, -.37, h + .2), (.15, 1.04, .15), .02)
    m.viga("ware_porta_viga", (0, -.05, h - .12), (0, -.6, h + .17), .09)
    s, zc = .42, .0                                       # caixote pendurado, com a corda passando por baixo
    caixote(m, 0, -.74, zc, s, 0)
    with m.em(0, -.74, zc, 90):
        m.caixa("ware_corda", (0, 0, -.02), (.07, s + .09, s + .04), .01)
        for y in (-s * .45, s * .45):
            m.viga("ware_corda", (0, y, s), (0, 0, s + .12), .05)
    m.viga("ware_corda", (0, -.74, zc + s + .09), (0, -.74, h + .3), .075)
    m.caixa("ware_corda", (0, -.74, h + .18), (.19, .11, .19), .01)


def caixote(m, x, y, z=0, s=.5, rot=0):
    """Caixote de tábuas com moldura e diagonal nas faces."""
    with m.em(x, y, z, rot):
        m.caixa("ware_caixa", (0, 0, .01), (s * .94, s * .94, s * .97), .012)
        e = s * .13
        for a in range(4):
            with m.em(rot=90 * a):
                for q in (-1, 1):
                    m.caixa("ware_caixa_viga", (q * (s - e) / 2, -s * .475, 0), (e, .05, s), .01)
                for zz in (0, s - e):
                    m.caixa("ware_caixa_viga", (0, -s * .475, zz), (s, .05, e), .01)
                m.viga("ware_caixa_viga", (-s * .4, -s * .475, e * .6), (s * .4, -s * .475, s - e * .6), e * .7)


def barril(m, x, y, z=0, r=.24, h=.62):
    P = ((0, .80), (.28, .97), (.5, 1.0), (.72, .97), (1, .80))
    for (a, p), (b, q) in zip(P, P[1:]):
        m.cil("ware_barril", (x, y, z + h * a), r * p, r * q, h * (b - a), 16, b == 1, tom=.6)
    m.cil("ware_caixa", (x, y, z + h - .02), r * .68, r * .68, .03, 16)
    for k, p in ((.10, .90), (.30, 1.0), (.66, 1.0), (.86, .91)):
        m.cil("ferro", (x, y, z + h * k), r * p + .012, r * p + .012, .045, 16, False)


def saco(m, x, y, z=0, r=.24):
    m.bola("ware_saco", (x, y, z + r * .72), (r, r * .85, r * .8), 14)
    m.cil("ware_saco", (x, y, z + r * 1.38), r * .2, r * .36, r * .35, 8)


def lote(m, vao):
    m.caixa("patio", (0, 0, -.02), (5.9, 5.9, .05), .02)
    m.meio_fio(5.9, vao=vao)


def armazem_1():
    """Galpão baixo de uma abóbada de ardósia clara, portas duplas no oitão redondo, caixotes e barris."""
    m = Malha(701)
    lote(m, (-1.8, -.2))
    W, D, H = 2.7, 3.1, .9
    with m.em(-1.0, .75):
        abobada(m, W, D, H, 2)
        with m.em(0, -D / 2, .02):
            portas(m, 1.25, 1.6)
    lajes(m, -1.75, -.2, -2.9, -1.05)
    lajes(m, .75, 2.6, -1.9, .9)
    caixote(m, 1.25, -.62, 0, .84, 4)
    caixote(m, 1.22, .32, 0, .84, -4)
    caixote(m, 1.25, -.16, .84, .7, 12)
    barril(m, 2.06, -.95, 0, .32, .84)
    barril(m, 2.12, -.2, 0, .32, .84)
    barril(m, 1.5, -1.5, 0, .32, .84)
    m.arbusto(2.3, 2.3, .27)
    capim(m, 5.6, 150, lambda x, y: (-2.5 < x < .6 and y > -1.1) or (-1.8 < x < -.1 and y < 0) or (.6 < x < 2.7 and -2 < y < 1))
    return m


def armazem_2():
    """Galpão mais alto e comprido com porta de carga no oitão, anexo menor também em arco e pilhas de caixotes e barris."""
    m = Malha(702)
    lote(m, (-2.1, -.3))
    W, D, H = 3.2, 4.2, 1.6
    with m.em(-1.1, .6):
        abobada(m, W, D, H, 3)
        with m.em(0, -D / 2, .02):
            portas(m, 1.5, 1.95)
        with m.em(0, -D / 2, H + .62):
            alcapao(m, .56, .62)
    with m.em(1.6, 1.35):
        abobada(m, 1.9, 2.5, .9, 2)
        with m.em(0, -1.25, .02):
            portas(m, .95, 1.25)
    lajes(m, -2.0, -.3, -2.9, -1.6)
    lajes(m, .7, 2.7, -2.3, 0)
    caixote(m, 1.15, -1.15, 0, .66, 4)
    caixote(m, 1.2, -1.95, 0, .62, -6)
    caixote(m, 1.15, -1.5, .66, .54, 12)
    barril(m, 1.95, -1.7)
    barril(m, 2.45, -1.35)
    barril(m, 2.4, -2.0)
    saco(m, 1.95, -1.0)
    capim(m, 5.6, 90, lambda x, y: (x < .6 and y > -1.7) or (-2.1 < x < -.2 and y < 0) or (.6 < x and y > -2.4))
    return m


def armazem_3():
    """Armazém alto com duas abóbadas cruzadas e lanternim em arco, portas nas duas fachadas e carga até o meio da parede."""
    m = Malha(703)
    lote(m, (-2.1, -.3))
    W, D, H = 3.4, 5.0, 2.35
    with m.em(-1.05, .3):
        abobada(m, W, D, H, 3)
        with m.em(0, -D / 2, .02):
            portas(m, 1.75, 2.4)
        with m.em(0, -D / 2, H + .72):
            alcapao(m, .62, .7)
        with m.em(0, .1):
            lanternim(m, 1.6, 2.6, H + W / 2 - .3, H + W / 2 + .37)
    with m.em(.65, 1.3, 0, 90):                             # nave cruzada, oitão para a direita, com piso livre até a guia
        abobada(m, 2.7, 2.6, 1.6, 2)
        with m.em(0, -1.3, .02):
            portas(m, 1.35, 1.8)
    lajes(m, -2.0, -.3, -2.9, -2.3)
    lajes(m, .75, 2.75, -2.6, -.15)
    lajes(m, 2.1, 2.78, -.1, 2.7)
    caixote(m, 1.2, -.75, 0, .7, 3)
    caixote(m, 1.2, -1.5, 0, .7, -5)
    caixote(m, 1.95, -.8, 0, .64, 8)
    caixote(m, 1.2, -1.12, .7, .6, 10)
    barril(m, 1.95, -1.55, 0, .26, .68)
    barril(m, 2.45, -1.3, 0, .26, .68)
    barril(m, 2.2, -2.1, 0, .26, .68)
    saco(m, 1.4, -2.2, 0, .27)
    capim(m, 5.6, 60, lambda x, y: x < .7 or y > -2.6)
    return m


PREDIOS = {"warehouse-level-1": armazem_1, "warehouse-level-2": armazem_2, "warehouse-level-3": armazem_3}
