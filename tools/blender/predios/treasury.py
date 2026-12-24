"""Tesouraria: cofre redondo e atarracado, porta de cofre circular com volante e trincos, cobertura baixa de ouro velho e moedas gigantes empilhadas."""
import math

from mathutils import Matrix

from castelo import Malha, capim, lajes

COR = {
    "tes_ouro_velho": (.55, .33, .055),
    "tes_nervura": (.24, .125, .02),
    "tes_moeda": (.95, .58, .09),
    "tes_moeda_borda": (.62, .32, .035),
    "tes_aco": (.085, .092, .105),
    "tes_aco_claro": (.17, .18, .20),
    "tes_moeda_fundo": (.78, .43, .05),
    "tes_latao": (.90, .50, .07),
    "tes_volante": (.62, .64, .66),
    "tes_arca": (.26, .105, .04),
}
TIPO = {"tes_ouro_velho": "metal", "tes_arca": "madeira"}


def circulo(r, cz=0, n=36, cx=0):
    return [(cx + r * math.cos(2 * math.pi * i / n), cz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def moeda(m, x, y, z, r=.42, h=.13):
    """Moeda deitada: serrilha escura, orla e losango em relevo."""
    m.cil("tes_moeda_borda", (x, y, z), r * .97, r * .97, h * .9, 24, tom=.5)
    m.cil("tes_moeda", (x, y, z + h * .3), r, r, h * .7, 24, tom=m.r.uniform(.45, .8))
    m.cil("tes_moeda_fundo", (x, y, z + h), r * .8, r * .8, .008, 24, tom=.5)
    m.cil("tes_moeda", (x, y, z + h), r * .46, r * .42, .03, 4, tom=.8)


def pilha(m, x, y, n, r=.42, h=.135, z=0, solto=.05):
    for i in range(n):
        q = solto if i else 0
        moeda(m, x + m.r.uniform(-q, q), y + m.r.uniform(-q, q), z + i * h, r, h - .012)


def moeda_encostada(m, x, y, r=.42, rot=0, incl=22):
    """Moeda quase em pé: apoia a borda de baixo no chão e inclina para trás (+Y local)."""
    antes = m.M
    m.M = antes @ Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(rot), 4, "Z") @ Matrix.Rotation(math.radians(90 - incl), 4, "X") @ Matrix.Translation((0, r, 0))
    moeda(m, 0, 0, 0, r, .12)
    m.M = antes


def arca(m, x, y, rot=0, w=1.05, d=.66, h=.5):
    """Arca aberta, cheia de moedas, boca para -Y local e tampa erguida atrás."""
    with m.em(x, y, 0, rot):
        m.caixa("tes_arca", (0, 0, 0), (w, d, h), .03, .6)
        for q in (-1, 0, 1):
            m.caixa("tes_latao", (q * (w / 2 - .09), 0, 0), (.1, d + .05, h + .02), .012)
        m.caixa("tes_latao", (0, -d / 2 - .04, h * .5), (.2, .07, .22), .02)
        arco = [(d * .5 * math.cos(math.pi * i / 10), d * .42 * math.sin(math.pi * i / 10)) for i in range(11)]
        antes = m.M                       # tampa em meia-cana, tombada para trás sobre a dobradiça
        m.M = antes @ Matrix.Translation((0, d / 2, h)) @ Matrix.Rotation(math.radians(-78), 4, "X") @ Matrix.Translation((0, -d / 2, 0)) @ Matrix.Rotation(math.radians(90), 4, "Z")
        m.prisma("tes_arca", arco, -w / 2, w / 2, .5)
        for q in (-1, 0, 1):
            c = q * (w / 2 - .09)
            m.prisma("tes_latao", [(a * 1.05, b * 1.07) for a, b in arco], c - .05, c + .05)
        m.M = antes
        for i in range(16):
            a, b = (i % 6 - 2.5) * .15, (i // 6 - 1) * .17
            moeda(m, a + m.r.uniform(-.04, .04), b + m.r.uniform(-.03, .03), h - .02 + .05 * (i % 3) + (.07 if abs(a) < .3 else 0), .15, .06)


def porta_cofre(m, D):
    """Porta redonda de aço no plano y=0: quatro trincos grossos na borda, dobradiças e volante de aro grosso com três raios. Centro em z=0."""
    r = D / 2
    m.prisma("escuro", circulo(r * 1.05), -.02, .03)
    m.prisma("tes_aco", circulo(r), -.2, 0, .55)
    m.prisma("tes_aco", circulo(r * .86), -.25, -.18, .6)
    for i in range(4):                                     # trincos: entram no bloco de pedra
        antes = m.M
        m.M = antes @ Matrix.Rotation(-math.pi / 2 * (i + .5), 4, "Y")
        m.caixa("tes_latao", (r * .99, -.2, -r * .15), (r * .36, .24, r * .30), .03, .6)
        m.M = antes
    for s in (-1, 1):                                      # dobradiças à esquerda
        m.caixa("tes_aco", (-r * 1.1, -.12, s * r * .30 - r * .1), (r * .34, .26, r * .2), .02, .3)
    m.cil("tes_aco", (-r * 1.22, -.16, -r * .5), r * .085, r * .085, r, 12, tom=.2)
    # volante: perto da porta, para o aro não se deslocar do centro na vista de cima
    y, R, e = -.40, r * .47, r * .085
    n, k = 40, 12
    V = [((R + e * math.cos(b)) * math.cos(a), y + e * math.sin(b), (R + e * math.cos(b)) * math.sin(a))
         for a in (2 * math.pi * i / n for i in range(n)) for b in (2 * math.pi * j / k for j in range(k))]
    F = [(i * k + j, i * k + (j + 1) % k, (i + 1) % n * k + (j + 1) % k, (i + 1) % n * k + j) for i in range(n) for j in range(k)]
    m.faces("tes_volante", V, F, tom=.7)
    for i in range(3):
        a = -math.pi / 2 + 2 * math.pi * i / 3
        m.viga("tes_volante", (0, y, 0), (R * math.cos(a), y, R * math.sin(a)), r * .15, .7)
    m.prisma("tes_volante", circulo(r * .16, n=20), y - .08, -.25, .7)


def portal(m, D, prof, folga=.34):
    """Bloco de cantaria encaixado no tambor, frente em y=0, com a porta redonda."""
    W, z0 = D + 2 * folga + .2, .22
    H = z0 + D + folga * 1.5
    m.caixa("bloco_escuro", (0, prof / 2, 0), (W + .2, prof + .16, z0), .05)
    m.caixa("bloco", (0, prof / 2, z0 - .02), (W, prof, H - z0), .05, .75)
    for s in (-1, 1):                                      # cunhais
        for i in range(max(3, round(H / .42))):
            hh = (H - z0) / max(3, round(H / .42))
            m.caixa("bloco", (s * (W / 2 - .06), .07, z0 + i * hh), (.3 if i % 2 else .22, .3, hh - .025), .03)
    m.caixa("bloco", (0, prof / 2 - .02, H - .02), (W + .26, prof + .22, .2), .05, .9)
    with m.em(0, 0, z0 + D / 2 + folga * .55):
        porta_cofre(m, D)
    return W, H


def tambor(m, R, z, h, n, vaos=(), jan=.5, livre=0):
    """Corpo redondo de pedra com pilastras, cintas de aço rebitadas e frestas gradeadas; livre = meia largura do portal, sem pilastras."""
    m.cil("pedra", (0, 0, z), R + .04, R, h, 48)
    for f in ((.16, .80) if h > 1 else (.4,)):
        m.cil("tes_aco_claro", (0, 0, z + h * f), R + .07, R + .07, .16, 48, tom=.5)
    for i in range(n):
        a = 2 * math.pi * (i + .5) / n
        if not (math.cos(a) > 0 and abs(R * math.sin(a)) < livre):
            with m.em(rot=math.degrees(a)):
                m.caixa("bloco", (0, -R - .06, z - .02), (.34, .3, h + .02), .04)
                for f in ((.16, .80) if h > 1 else (.4,)):
                    m.caixa("tes_aco_claro", (0, -R - .1, z + h * f), (.38, .28, .16), .02, .4)
                    m.bola("tes_latao", (0, -R - .25, z + h * f + .08), .06, 8)
        if i in vaos:
            with m.em(rot=360 * i / n):
                with m.em(0, -R - .02, z + h * .36):
                    m.prisma("escuro", [(-.2, 0), (.2, 0), (.2, jan), (-.2, jan)], -.03, .1)
                    for x in (-.11, 0, .11):
                        m.caixa("tes_aco_claro", (x, -.05, 0), (.035, .04, jan), .005)
                    m.caixa("bloco", (0, -.03, -.1), (.6, .2, .11), .02)
                    m.caixa("bloco", (0, -.03, jan), (.6, .2, .13), .02)


def cobertura(m, R0, z0, R1, z1, n=16):
    """Cone baixo e truncado de chapas de ouro velho, com nervuras e beiral de pedra."""
    m.cil("bloco", (0, 0, z0 - .17), R0 - .2, R0 - .04, .17, 48)
    m.cil("tes_nervura", (0, 0, z0), R0, R0, .11, n, tom=.5)
    p = lambda r, i, z: (r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z)
    k = max(2, round((R0 - R1) / .42))
    for i in range(n):
        for j in range(k):
            a, b = j / k, (j + 1) / k
            q = lambda t, i, e=0: p(R0 + (R1 - R0) * t, i, z0 + .11 + (z1 - z0 - .11) * t + e)
            m.faces("tes_ouro_velho", [q(a, i, .045), q(a, i + 1, .045), q(b, i + 1), q(b, i), q(a, i), q(a, i + 1)], [(0, 1, 2, 3), (4, 5, 1, 0)], tom=m.r.uniform(.4, .85))
        m.viga("tes_nervura", q(0, i, .05), q(1, i, .05), .085, .5)
        m.bola("tes_moeda", q(0, i, .03), .085, 8, .6)


def remate(m, z, n, r):
    """Topo chato: moedas gigantes empilhadas, a de baixo maior."""
    m.cil("tes_nervura", (0, 0, z - .06), r * 1.2, r * 1.14, .14, 24, tom=.5)
    for i in range(n):
        moeda(m, .04 * (-1) ** i, .03 * (-1) ** (i // 2), z + .08 + i * .2, r, .185)


def piso(m, vao):
    m.caixa("patio", (0, 0, -.02), (5.9, 5.9, .05), .02)
    m.meio_fio(5.9, vao=vao)


def tesouraria_1():
    """Cofre redondo e baixo, porta circular com volante, cobertura chata de ouro velho e duas pilhas de moedas."""
    m = Malha(801)
    piso(m, (-1.3, .5))
    cx, cy, R = -.4, .75, 1.65
    with m.em(cx, cy):
        m.cil("pedra_escura", (0, 0, 0), R + .22, R + .16, .24, 48)
        tambor(m, R, .22, 2.1, 10, (1, 2, 3), .42, 1.1)
        cobertura(m, R + .2, 2.46, .85, 2.9, 14)
        remate(m, 2.92, 1, .74)
        with m.em(0, -R - .42):
            portal(m, 1.55, 1.1, .2)
    lajes(m, -1.2, .4, -2.98, -1.5)
    lajes(m, 1.0, 2.7, -2.3, -.5)
    pilha(m, 1.75, -1.0, 6, .4)
    pilha(m, 1.55, -1.85, 3, .4)
    moeda(m, 2.3, -1.75, .06, .36)
    m.arbusto(2.2, 1.0, .28)
    m.arbusto(-2.4, -1.9, .26)
    capim(m, 5.5, 170, lambda x, y: math.hypot(x - cx, y - cy) < 2.05 or (-1.4 < x < .6 and y < 0) or (.9 < x and -2.4 < y < -.4))
    return m


def tesouraria_2():
    """Cofre mais alto e largo, porta maior, cobertura em dois lances com coroa de moedas, arca aberta e pilhas altas."""
    m = Malha(802)
    piso(m, (-1.6, .7))
    cx, cy, R = -.6, .65, 1.92
    with m.em(cx, cy):
        m.cil("pedra_escura", (0, 0, 0), R + .24, R + .17, .28, 48)
        tambor(m, R, .26, 2.6, 12, (1, 2, 3, 4), .55, 1.35)
        cobertura(m, R + .2, 3.03, 1.3, 3.42, 16)
        tambor(m, 1.12, 3.34, .62, 8, jan=.3)
        cobertura(m, 1.38, 4.13, .85, 4.36, 12)
        remate(m, 4.38, 2, .74)
        with m.em(0, -R - .42):
            portal(m, 2.05, 1.2, .2)
    lajes(m, -1.5, .6, -2.98, -1.8)
    lajes(m, .95, 2.75, -2.7, -.1)
    pilha(m, 2.1, -.55, 9, .4)
    pilha(m, 1.95, -1.4, 5, .4)
    pilha(m, 2.35, -2.2, 2, .36)
    arca(m, 1.35, -2.1, 45, .95, .6, .45)
    m.arbusto(2.45, 1.0, .26)
    m.arbusto(-2.5, -2.1, .26)
    capim(m, 5.5, 130, lambda x, y: math.hypot(x - cx, y - cy) < 2.4 or (-1.7 < x < .8 and y < 0) or (.8 < x and y < 0))
    return m


def tesouraria_3():
    """Casa-forte imponente: tambor largo e tambor superior com frestas, duas coberturas de ouro velho, porta enorme e um monte de moedas."""
    m = Malha(803)
    piso(m, (-1.9, .8))
    cx, cy, R = -.65, .5, 2.12
    with m.em(cx, cy):
        m.cil("pedra_escura", (0, 0, 0), R + .24, R + .17, .3, 48)
        tambor(m, R, .28, 3.15, 12, (1, 2, 3, 4), .75, 1.7)
        cobertura(m, R + .22, 3.6, 1.7, 3.98, 18)
        tambor(m, 1.5, 3.9, 1.05, 10, (0, 1, 2, 3, 9), .5)
        cobertura(m, 1.76, 5.12, .95, 5.45, 14)
        remate(m, 5.47, 3, .84)
        with m.em(0, -R - .42):
            portal(m, 2.45, 1.35, .28)
    lajes(m, -1.8, .7, -2.98, -2.1)
    lajes(m, 1.0, 2.78, -2.75, .7)
    pilha(m, 2.3, .1, 14, .42)
    pilha(m, 2.38, -1.3, 7, .36)
    arca(m, 1.55, -2.0, 45, 1.05, .66, .5)
    m.arbusto(2.55, 1.6, .24)
    capim(m, 5.5, 70, lambda x, y: math.hypot(x - cx, y - cy) < 2.6 or (-2 < x < .9 and y < 0) or (.8 < x and y < .8))
    return m


PREDIOS = {"treasury-level-1": tesouraria_1, "treasury-level-2": tesouraria_2, "treasury-level-3": tesouraria_3}
