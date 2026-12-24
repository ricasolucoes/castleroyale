"""Estábulo: baias abertas, picadeiro com cavalos e cabeça de cavalo no alto do frontão."""
import math

from castelo import Malha, capim, lajes

COR = {
    "stable_tabuinha": (.20, .068, .026),
    "stable_cumeeira": (.15, .05, .022),
    "stable_areia": (.55, .41, .24),
    "stable_baio": (.17, .052, .018),
    "stable_branco": (.80, .74, .64),
    "stable_preto": (.022, .017, .016),
    "stable_crina_clara": (.50, .42, .32),
    "stable_crina_escura": (.075, .026, .012),
    "stable_casco": (.05, .035, .025),
    "stable_couro": (.36, .03, .02),
    "stable_dourado": (.86, .50, .10),
    "stable_marfim": (.88, .74, .50),
}
TIPO = {"stable_tabuinha": "telha", "stable_cumeeira": "telha", "stable_areia": "terra"}


def suave(P, k=8):
    """Catmull-Rom sobre as seções, para o corpo não ficar facetado."""
    S = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for j in range(k):
            t = j / k
            S.append([.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
                      for a, b, c, d in zip(p0, p1, p2, p3)])
    return S + [list(P[-1])]


def tubo(m, mat, P, n=16, k=8, tom=.6):
    """Volume por seções elípticas (x, y, z, meia largura em Y, meia altura no plano XZ)."""
    S = suave(P, k)
    n = max(n, 14) * 2                                   # as faces saem planas: seção fina para não facetar
    V, F = [], []
    for i, s in enumerate(S):
        a, b = S[max(0, i - 1)], S[min(len(S) - 1, i + 1)]
        tx, tz = b[0] - a[0], b[2] - a[2]
        q = math.hypot(tx, tz) or 1
        nx, nz = -tz / q, tx / q
        for j in range(n):
            t = 2 * math.pi * j / n
            c, d = max(.004, s[3]) * math.cos(t), max(.004, s[4]) * math.sin(t)
            V.append((s[0] + nx * d, s[1] + c, s[2] + nz * d))
    for i in range(len(S) - 1):
        for j in range(n):
            u = (j + 1) % n
            F.append((i * n + j, i * n + u, (i + 1) * n + u, (i + 1) * n + j))
    F += [tuple(range(n - 1, -1, -1)), tuple(range((len(S) - 1) * n, len(S) * n))]
    m.faces(mat, V, F, tom=tom)


def cabeca(m, pelo, crina, y=0, olho="stable_preto", busto=False):
    """Pescoço, cabeça, orelhas e crina; encaixa no corpo de cavalo(). busto = pescoço largo, para o emblema."""
    if busto:
        tubo(m, pelo, [(.46, y, .72, .29, .44), (.47, y, .94, .285, .45), (.50, y, 1.16, .27, .44), (.58, y, 1.36, .23, .35), (.76, y, 1.76, .175, .28), (.97, y, 2.08, .14, .23), (1.05, y, 2.2, .09, .14)], 22)
        for x, z, t in ((1.43, 1.84, .13), (1.14, 2.10, .19)):       # cabresto
            tubo(m, "stable_couro", [(x - .025, y, z + .02, .155 if t > .15 else .112, t + .012), (x + .035, y, z - .035, .155 if t > .15 else .112, t + .012)], 16, 1)
    else:
        tubo(m, pelo, [(.42, y, 1.22, .20, .36), (.66, y, 1.48, .19, .31), (.86, y, 1.80, .145, .235), (1.0, y, 2.08, .12, .19), (1.05, y, 2.2, .09, .13)])
    tubo(m, pelo, [(.93, y, 2.22, .07, .10), (1.03, y, 2.18, .135, .18), (1.2, y, 2.06, .145, .185), (1.4, y, 1.87, .10, .125), (1.56, y, 1.70, .10, .115), (1.64, y, 1.62, .06, .07)])
    for s in (-1, 1):
        tubo(m, pelo, [(.99, y + s * .075, 2.28, .05, .055), (1.0, y + s * .09, 2.40, .05, .055), (1.03, y + s * .09, 2.55, .008, .01)], 8)
        m.bola(olho, (1.19, y + s * .135, 2.12), .035, 8)
    if busto:
        for s in (-1, 1):                                # narina, boca e tira da cabeçada
            m.bola("stable_cumeeira", (1.585, y + s * .085, 1.72), .028, 8)
            m.viga("stable_cumeeira", (1.60, y + s * .068, 1.605), (1.45, y + s * .098, 1.70), .022)
            m.viga("stable_couro", (1.16, y + s * .158, 2.02), (1.42, y + s * .118, 1.80), .045)
            m.cil("stable_dourado", (1.40, y + s * .125, 1.79), .05, .05, .05, 10)
        # crina em mechas: crista curta e pontas caindo para os dois lados, em dois tons
        tubo(m, crina, [(.24, y, 1.52, .05, .06), (.42, y, 1.80, .07, .10), (.62, y, 2.08, .07, .11), (.84, y, 2.34, .065, .10), (1.0, y, 2.44, .05, .07)], 12)
        C = [(.96, 2.42), (.84, 2.32), (.73, 2.20), (.62, 2.06), (.51, 1.92), (.41, 1.77), (.32, 1.62)]
        for i, (x, z) in enumerate(C):
            c = .27 + .04 * (i % 3)
            for s in (-1, 1):
                a = .13 + .018 * i
                tubo(m, crina if i % 2 else "stable_crina_escura",
                     [(x, y, z + .06, .04, .05), (x + .02, y + s * a, z - .02, .04, .085), (x + .09, y + s * (a + .07), z - c * .5, .035, .085), (x + .07, y + s * (a + .10), z - c * .85, .028, .06), (x + .13, y + s * (a + .10), z - c * 1.1, .006, .008)], 8, 4)
        for q in (-.04, .04):                            # topete
            tubo(m, crina, [(.98, y + q, 2.44, .04, .05), (1.13, y + q * 1.6, 2.30, .04, .05), (1.26, y + q * 2, 2.10, .008, .01)], 8, 4)
        return
    tubo(m, crina, [(.42, y, 1.60, .05, .07), (.55, y, 1.76, .075, .13), (.74, y, 2.02, .075, .14), (.90, y, 2.28, .07, .12), (1.02, y, 2.39, .06, .09), (1.15, y, 2.24, .03, .04)], 10)


def perna(m, pelo, P, canela=None):
    tubo(m, pelo, P, 10, 3)
    x, y, z = P[-1][:3]
    m.cil("stable_casco", (x + .02, y, z - .03), .105, .085, .13, 10)


def cavalo(m, x, y, rot=0, e=1., pelo="stable_baio", crina="stable_preto", passo=True, sela=False):
    """Cavalo em pé olhando para +X; cernelha a 1,55 e pernas afastadas para ler em miniatura."""
    with m.em(x, y, .05, rot, e):
        tubo(m, pelo, [(-.93, 0, 1.22, .08, .10), (-.84, 0, 1.24, .24, .27), (-.56, 0, 1.25, .33, .36), (-.15, 0, 1.17, .315, .32),
                       (.25, 0, 1.16, .315, .345), (.56, 0, 1.22, .27, .35), (.76, 0, 1.25, .15, .2)])
        cabeca(m, pelo, crina)
        for s in (-1, 1):
            q = s * .17
            if passo and s < 0:                          # mão erguida, do lado da câmera
                perna(m, pelo, [(.5, q, 1.12, .13, .19), (.72, q, .84, .09, .11), (.92, q, .72, .075, .085), (.86, q, .46, .05, .055), (.80, q, .32, .06, .065)])
            else:
                perna(m, pelo, [(.48, q, 1.12, .13, .19), (.50, q, .80, .095, .11), (.49, q, .58, .075, .085), (.47, q, .26, .05, .055), (.50, q, .08, .07, .075)])
            f = -.12 if s < 0 else .14
            perna(m, pelo, [(-.60, q, 1.15, .15, .27), (-.56 + f * .4, q, .86, .125, .17), (-.74 + f, q, .60, .075, .095), (-.72 + f, q, .28, .05, .055), (-.66 + f, q, .08, .07, .075)])
        tubo(m, crina, [(-.86, 0, 1.40, .05, .06), (-1.06, 0, 1.36, .08, .09), (-1.20, 0, 1.08, .10, .12), (-1.24, 0, .74, .09, .11), (-1.18, 0, .46, .02, .02)], 10)
        if sela:
            tubo(m, "stable_couro", [(-.36, 0, 1.21, .35, .37), (-.15, 0, 1.172, .34, .35), (0, 0, 1.162, .34, .355), (.16, 0, 1.158, .34, .37)], 18)
            tubo(m, "stable_dourado", [(-.41, 0, 1.22, .36, .38), (-.35, 0, 1.21, .355, .375)], 18, 1)
            tubo(m, "stable_dourado", [(.14, 0, 1.158, .35, .378), (.20, 0, 1.158, .35, .378)], 18, 1)


def telhado(m, L, D, z, RH, o=.22, g=.18, tw=.17, th=.24):
    """Duas águas de tabuinha, cumeeira em X; z = topo da parede."""
    k = RH / (D / 2)
    ze, zc = z - o * k + .04, z + RH + .04
    for s in (0, 180):
        with m.em(rot=s):
            m.telhas("stable_tabuinha", (-L / 2 - g, -D / 2 - o, ze), (L / 2 + g, -D / 2 - o, ze), (L / 2 + g, 0, zc), (-L / 2 - g, 0, zc), tw, th, solto=.025)
    for s in (-90, 90):
        with m.em(rot=s):
            for q in (-1, 1):
                m.viga("madeira_clara", (q * (D / 2 + o + .02), -L / 2 - g - .02, ze - .03), (0, -L / 2 - g - .02, zc + .03), .14)
    m.cumeeira((-L / 2 - g - .05, 0, zc + .05), (L / 2 + g + .05, 0, zc + .05), "stable_cumeeira", .15)


def estabulo_3():
    """Pavilhão com cabeça de cavalo no frontão, galpão de baias abertas e picadeiro com cavalos."""
    m = Malha(404)
    m.caixa("terra", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9, vao=(-2.5, -1.1))
    m.caixa("stable_areia", (.62, -.95, 0), (4.3, 3.7, .06), .03)
    # galpão das baias, aberto para o picadeiro
    with m.em(.95, 1.95):
        L, D, H = 3.7, 1.6, 1.65
        m.caixa("pedra_escura", (0, 0, 0), (L + .1, D + .1, .16), .04)
        m.caixa("tabua", (0, D / 2 - .06, .1), (L, .12, H - .1), .02)
        for s in (-1, 1):
            m.caixa("tabua", (s * (L / 2 - .06), 0, .1), (.12, D, H - .1), .02)
        with m.em(rot=90):
            m.prisma("tabua", [(-D / 2, H - .01), (D / 2, H - .01), (0, H + 1.0)], -L / 2, -L / 2 + .12)
        n = 3
        for i in range(n + 1):
            x = -L / 2 + .08 + i * (L - .16) / n
            m.caixa("madeira_clara", (x, -D / 2, .1), (.17, .17, H - .1), .03)
            if 0 < i < n:
                m.caixa("tabua", (x, 0, .1), (.08, D - .1, 1.0), .02)
        m.caixa("madeira_clara", (0, -D / 2, H - .16), (L + .1, .16, .18), .03)
        for i in range(n):
            x = -L / 2 + .08 + (i + .5) * (L - .16) / n
            v = (L - .16) / n - .2
            m.caixa("madeira_clara", (x, -D / 2, .14), (v, .07, .62), .015)
            m.viga("madeira", (x - v / 2 + .05, -D / 2 - .05, .2), (x + v / 2 - .05, -D / 2 - .05, .7), .07)
            for zz in (.16, .7):
                m.caixa("madeira", (x, -D / 2 - .03, zz), (v, .08, .07), .015)
            if i == 2:                                   # atrás do cavalo branco: só confundiria o contorno
                continue
            with m.em(x, -D / 2 + .5, -.78, -90, .92):   # cabeças para fora das baias
                cabeca(m, *(("stable_baio", "stable_preto"), ("stable_branco", "stable_crina_clara"), ("stable_baio", "stable_preto"))[i])
        telhado(m, L, D, H, 1.0)
    # pavilhão de entrada, oitão para a frente
    with m.em(-1.75, .85):
        W, D, H = 2.0, 3.6, 2.3
        m.caixa("pedra_escura", (0, 0, 0), (W + .16, D + .16, .4), .06)
        m.caixa("pedra", (0, 0, .3), (W, D, .75), .03)
        m.caixa("reboco", (0, 0, 1.05), (W - .06, D - .06, H - 1.05), .02)
        for s in (-1, 1):
            m.prisma("reboco", [(-W / 2 + .03, H - .01), (W / 2 - .03, H - .01), (0, H + 1.33)], s * (D / 2 - .09) - .06, s * (D / 2 - .09) + .06)
        for rot, C, off, k in ((0, W, D / 2, 2), (90, D, W / 2, 4)):
            with m.em(rot=rot):
                for z in (1.03, H - .1):
                    m.caixa("madeira", (0, -off - .0, z), (C + .06, .11, .13), .02)
                for i in range(k + 1):
                    m.caixa("madeira", (-C / 2 + i * C / k, -off, 1.05), (.14, .11, H - 1.05), .02)
                if rot:
                    for i in (0, 1):
                        with m.em(-C / 2 + (i + .5) * C / k, -off + .03, 1.4):
                            m.janela(.26, .45)
        with m.em(rot=90):
            telhado(m, D, W, H, 1.35, .24, .26)
        with m.em(0, -D / 2, 0):
            with m.em(0, 0, .05):
                m.prisma("escuro", m.arco(1.05, 1.75), -.09, .02)
                m.moldura(1.05, 1.75, .17, .2)
            for s in (-1, 1):                            # folhas da porta abertas
                with m.em(s * .56, -.12, .05, s * 62):
                    m.caixa("tabua", (s * .26, 0, 0), (.52, .08, 1.4), .02)
                    for z in (.2, 1.05):
                        m.caixa("ferro", (s * .26, -.05, z), (.5, .03, .07), .01)
        # painel de tábuas no alto do oitão; o pescoço sai dele, apoiado numa mísula presa à parede
        with m.em(0, -D / 2 - .30, 0):
            w, z0, z1, zp = 1.5, H + .42, H + 1.75, H + 2.3
            m.prisma("tabua", [(-w / 2, z0), (w / 2, z0), (w / 2, z1), (0, zp), (-w / 2, z1)], 0, .16)
            for i in range(1, 7):
                x = -w / 2 + i * w / 7
                m.caixa("madeira", (x, 0, z0), (.025, .03, z1 - z0 + (zp - z1) * (1 - abs(x) / (w / 2)) - .05), .004)
            B = [(-w / 2, z0), (w / 2, z0), (w / 2, z1), (0, zp), (-w / 2, z1)]
            for a, b in zip(B, B[1:] + B[:1]):
                m.viga("madeira_clara", (a[0], .05, a[1]), (b[0], .05, b[1]), .17)
            for l, f, z, h, cor in ((1.12, .98, z0 + .02, .13, "madeira_clara"), (1.0, .88, z0 + .15, .07, "stable_cumeeira"), (.84, .72, z0 - .16, .18, "madeira"), (.58, .5, z0 - .36, .2, "madeira"), (.34, .32, z0 - .56, .2, "madeira_clara")):
                m.caixa(cor, (0, .12 - f / 2, z), (l, f, h), .035)
            with m.em(.08, .05, z0 - 1.06, 250, 1.6):
                with m.em(-.40, 0, 0):
                    cabeca(m, "stable_marfim", "stable_cumeeira", busto=True)
    # picadeiro
    cavalo(m, 1.5, -1.55, 45, 1.1, "stable_branco", "stable_crina_clara", sela=True)
    cavalo(m, -1.85, -2.2, 45, .95)
    s = 2.72
    m.cerca((-1.0, -s), (s, -s), .55)
    m.cerca((s, -s), (s, 1.0), .55)
    m.fardo(2.35, .35, 0, 85)
    m.barril(-2.55, -1.45, 0, .19, .44)
    lajes(m, -2.3, -1.2, -2.9, -1.0)
    capim(m, 5.6, 120, lambda x, y: x > -1.4 and y < .9)
    return m


PREDIOS = {"stable-level-3": estabulo_3}
ESCALA = {"stable-level-3": 1.02}
