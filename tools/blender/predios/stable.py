"""Estábulo: baias abertas, picadeiro com cavalos e cabeça de cavalo talhada em madeira no alto do frontão."""
import math

from mathutils import Matrix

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
    "stable_talha": (.95, .55, .21),
    "stable_talha_escura": (.30, .135, .05),
    "stable_talha_clara": (1.0, .80, .52),
    "stable_chao_escuro": (.095, .058, .032),
    "stable_areia_batida": (.22, .14, .075),
    "stable_alazao": (.40, .135, .04),
}
TIPO = {"stable_tabuinha": "telha", "stable_cumeeira": "telha", "stable_areia": "terra", "stable_talha": "madeira", "stable_talha_escura": "madeira", "stable_talha_clara": "madeira", "stable_chao_escuro": "terra", "stable_areia_batida": "terra"}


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


def cabeca(m, pelo, crina, y=0):
    """Pescoço, cabeça, orelhas e crina do cavalo vivo; encaixa no corpo de cavalo()."""
    tubo(m, pelo, [(.42, y, 1.22, .20, .36), (.66, y, 1.48, .19, .31), (.86, y, 1.80, .145, .235), (1.0, y, 2.08, .12, .19), (1.05, y, 2.2, .09, .13)])
    tubo(m, pelo, [(.93, y, 2.22, .07, .10), (1.03, y, 2.18, .135, .18), (1.2, y, 2.06, .145, .185), (1.4, y, 1.87, .10, .125), (1.56, y, 1.70, .10, .115), (1.64, y, 1.62, .06, .07)])
    for s in (-1, 1):
        tubo(m, pelo, [(.99, y + s * .075, 2.28, .05, .055), (1.0, y + s * .09, 2.40, .05, .055), (1.03, y + s * .09, 2.55, .008, .01)], 8)
        m.bola("stable_preto", (1.19, y + s * .135, 2.12), .035, 8)
    tubo(m, crina, [(.42, y, 1.60, .05, .07), (.55, y, 1.76, .075, .13), (.74, y, 2.02, .075, .14), (.90, y, 2.28, .07, .12), (1.02, y, 2.39, .06, .09), (1.15, y, 2.24, .03, .04)], 10)


def talho(m, mat, P, n=8, tom=.6):
    """Volume de seções (x, y, z, meia largura, meia altura) em facetas largas, como madeira desbastada."""
    V, F = [], []
    for i, s in enumerate(P):
        a, b = P[max(0, i - 1)], P[min(len(P) - 1, i + 1)]
        tx, tz = b[0] - a[0], b[2] - a[2]
        q = math.hypot(tx, tz) or 1
        for j in range(n):
            t = 2 * math.pi * (j + .5) / n
            c, d = s[3] * math.cos(t) * 1.06, s[4] * math.sin(t) * 1.06
            V.append((s[0] - tz / q * d, s[1] + c, s[2] + tx / q * d))
    for i in range(len(P) - 1):
        for j in range(n):
            u = (j + 1) % n
            F.append((i * n + j, i * n + u, (i + 1) * n + u, (i + 1) * n + j))
    F += [tuple(range(n - 1, -1, -1)), tuple(range((len(P) - 1) * n, len(P) * n))]
    m.faces(mat, V, F, tom=tom)


def cabeca_talhada(m, c="stable_talha"):
    """Busto de carvalho em facetas, com crina em degraus e sulcos: escultura, não cavalo vivo."""
    e = "stable_talha_escura"
    talho(m, c, [(.46, 0, .72, .30, .46), (.48, 0, 1.0, .29, .46), (.56, 0, 1.34, .24, .37), (.76, 0, 1.76, .18, .29), (.97, 0, 2.08, .145, .23), (1.05, 0, 2.2, .09, .14)])
    talho(m, c, [(.93, 0, 2.24, .08, .11), (1.05, 0, 2.17, .15, .19), (1.2, 0, 2.06, .155, .195), (1.4, 0, 1.87, .11, .135), (1.56, 0, 1.70, .11, .125), (1.65, 0, 1.61, .07, .08)])
    talho(m, "ferro", [(.462, 0, .84, .325, .49), (.47, 0, .94, .325, .49)])       # cinta que prende o busto à mísula
    for s in (-1, 1):
        talho(m, c, [(.98, s * .08, 2.26, .055, .07), (1.0, s * .10, 2.42, .055, .065), (1.04, s * .10, 2.60, .008, .01)], 4)
        m.bola("stable_crina_escura", (1.21, s * .155, 2.06), .06, 6)
        m.viga(e, (1.12, s * .15, 2.16), (1.30, s * .15, 2.07), .035)          # sobrancelha
        m.bola("stable_crina_escura", (1.59, s * .10, 1.72), .036, 6)
        m.viga(e, (1.62, s * .075, 1.60), (1.44, s * .11, 1.70), .026)          # boca
    # crina: blocos sobrepostos, um degrau por mecha
    C = [(.95, 2.41), (.85, 2.29), (.74, 2.14), (.63, 1.97), (.53, 1.79), (.43, 1.60), (.34, 1.40)]
    for i, (x, z) in enumerate(C):
        a = .07 + .032 * i
        talho(m, e, [(x - .10, 0, z + .06, a * .7, .06), (x + .0, 0, z - .02, a + .05, .10), (x + .10, 0, z - .15, a + .075, .085), (x + .15, 0, z - .25, a + .05, .03)], 6, .45 + .3 * (i % 2))
    talho(m, e, [(1.0, 0, 2.42, .05, .06), (1.13, 0, 2.32, .05, .05), (1.24, 0, 2.21, .015, .015)], 6)


def perna(m, pelo, P, canela=None):
    tubo(m, pelo, P, 10, 3)
    x, y, z = P[-1][:3]
    m.cil("stable_casco", (x + .02, y, z - .03), .105, .085, .13, 10)


def cavalo(m, x, y, rot=0, e=1., pelo="stable_baio", crina="stable_preto", passo=True, sela=False, firme=False):
    """Cavalo em pé olhando para +X; cernelha a 1,55 e pernas afastadas para ler em miniatura.
    firme = quatro cascos no chão, pernas mais longas, grossas e abertas, pescoço erguido (nível 1)."""
    if firme:
        return cavalo_firme(m, x, y, rot, e, pelo, crina)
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


def cavalo_firme(m, x, y, rot, e, pelo, crina):
    """Pose parada de cavalo(): vãos largos entre as quatro pernas, para sobrarem em 64 px."""
    a = .12                                              # tronco mais alto: mais perna à vista
    with m.em(x, y, .05, rot, e):
        tubo(m, pelo, [(-.95, 0, 1.24 + a, .08, .10), (-.86, 0, 1.25 + a, .25, .27), (-.58, 0, 1.25 + a, .34, .36), (-.15, 0, 1.19 + a, .32, .31),
                       (.25, 0, 1.18 + a, .32, .33), (.56, 0, 1.23 + a, .28, .35), (.76, 0, 1.25 + a, .15, .2)])
        antes = m.M                                      # pescoço girado para cima em torno da cernelha
        m.M = antes @ Matrix.Translation((.48, 0, 1.28 + a)) @ Matrix.Rotation(math.radians(-3), 4, "Y") @ Matrix.Scale(1.14, 4) @ Matrix.Translation((-.48, 0, -1.28))
        cabeca(m, pelo, crina)
        m.M = antes
        for s in (-1, 1):
            q, f = s * .19, s * .17                      # par da câmera recuado, par de trás adiantado
            perna(m, pelo, [(.50, q, 1.14 + a, .13, .20), (.52 + f, q, .86 + a, .10, .13), (.52 + f * 1.5, q, .62, .085, .095), (.52 + f * 1.8, q, .30, .07, .075), (.55 + f * 1.9, q, .08, .08, .085)])
            perna(m, pelo, [(-.62, q, 1.17 + a, .15, .26), (-.62 + f * .6, q, .90 + a, .12, .17), (-.78 + f * 1.4, q, .64, .085, .10), (-.76 + f * 1.8, q, .30, .07, .075), (-.70 + f * 1.9, q, .08, .08, .085)])
        tubo(m, crina, [(-.86, 0, 1.40 + a, .05, .06), (-1.08, 0, 1.36 + a, .08, .09), (-1.26, 0, 1.08 + a, .10, .12), (-1.34, 0, .74 + a, .09, .11), (-1.32, 0, .46 + a, .02, .02)], 10)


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


def baias(m, L, D, H, RH, n, cavalos=()):
    """Galpão de n baias abertas para -Y, cumeeira em X; cavalos = (pelo, crina) ou None por baia."""
    m.caixa("pedra_escura", (0, 0, 0), (L + .1, D + .1, .16), .04)
    m.caixa("tabua", (0, D / 2 - .06, .1), (L, .12, H - .1), .02)
    for s in (-1, 1):
        m.caixa("tabua", (s * (L / 2 - .06), 0, .1), (.12, D, H - .1), .02)
    with m.em(rot=90):
        m.prisma("tabua", [(-D / 2, H - .01), (D / 2, H - .01), (0, H + RH)], -L / 2, -L / 2 + .12)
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
        if i >= len(cavalos) or not cavalos[i]:
            continue
        with m.em(x, -D / 2 + .5, -.78, -90, .92):   # cabeças para fora das baias
            cabeca(m, *cavalos[i])
    telhado(m, L, D, H, RH)


def emblema(m, H, talha="stable_talha"):
    """Painel de tábuas no alto do oitão; a cabeça talhada sai dele, apoiada numa mísula presa à parede."""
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
            cabeca_talhada(m, talha)


def estabulo_3():
    """Pavilhão com cabeça de cavalo talhada no frontão, galpão de baias abertas e picadeiro com cavalos."""
    m = Malha(404)
    m.caixa("terra", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9, vao=(-2.5, -1.1))
    m.caixa("stable_areia_batida", (.62, -.95, 0), (4.3, 3.7, .06), .03)
    # galpão das baias, aberto para o picadeiro
    with m.em(.95, 1.95):
        baias(m, 3.7, 1.6, 1.65, 1.0, 3)
        # só a baia da direita tem cavalo: nas outras, a cabeça ficaria atrás do cavalo branco
        with m.em(1.20, -.24, -.30, -84, .92):
            cabeca(m, "stable_alazao", "stable_preto")
        for x in (-1.18, 0):                             # feno nas baias vazias
            for z in (.16, .46):
                m.fardo(x, -.42, z, 4 if z == .46 else -3)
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
        with m.em(0, -D / 2 - .30, 0):
            emblema(m, H)
    # picadeiro
    cavalo(m, 1.27, -1.78, 45, 1.03, "stable_branco", "stable_crina_clara", sela=True)
    s = 2.72
    m.cerca((-1.0, -s), (s, -s), .55)
    m.cerca((s, -s), (s, 1.0), .55)
    m.fardo(2.4, -.75, 0, 85)
    m.barril(-2.55, -1.45, 0, .19, .44)
    lajes(m, -2.3, -1.2, -2.9, -1.0)
    capim(m, 5.6, 120, lambda x, y: x > -1.4 and y < .9)
    return m


def oitao(m, W, H, RH, base, cor):
    """Fachada da frente (-Y, em y = 0) de um galpão com a cumeeira em Y: rodapé de pedra, parede e oitão."""
    m.caixa("pedra_escura", (0, .06, 0), (W + .12, .24, .3), .04)
    if base > .3:
        m.caixa("pedra", (0, .06, .3), (W + .04, .2, base - .3), .03)
    m.prisma(cor, [(-W / 2, base), (W / 2, base), (W / 2, H), (0, H + RH - .02), (-W / 2, H)], -.02, .12)
    m.caixa("madeira", (0, -.04, H - .1), (W + .04, .1, .12), .02)
    for s in (-1, 1):
        m.caixa("madeira", (s * (W / 2 - .06), -.04, base), (.13, .1, H - base - .1), .02)


def estabulo_1():
    """Uma baia de tábuas com a cabeça de cavalo talhada no oitão e um cavalo no cercado."""
    m = Malha(402)
    m.caixa("stable_chao_escuro", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9, vao=(-1.9, -.7))
    W, D, H, RH = 1.9, 2.1, 1.25, .78
    with m.em(-1.3, .95):
        with m.em(rot=90):
            baias(m, D, W, H, RH, 1)
        with m.em(0, -D / 2, 0):
            oitao(m, W, H, RH, .3, "tabua")
            with m.em(0, -.04, .05):
                m.porta(.55, .9)
            with m.em(0, -.25, .15, 0, .76):
                emblema(m, 1.25, "stable_talha_clara")
    cavalo(m, 1.6, -.95, 45, .97, "stable_branco", "stable_crina_escura", firme=True)
    s = 2.72
    m.cerca((-.45, -s), (s, -s), .5)
    m.cerca((s, -s), (s, .9), .5)
    m.barril(-2.6, -.75, 0, .18, .42)
    lajes(m, -1.8, -.8, -2.9, -.4)
    capim(m, 5.6, 45, lambda x, y: (x > -.9 and y < 1.6) or (-1.9 < x < -.7 and y < 0) or (x < -.2 and y > -.3))
    return m


def estabulo_2():
    """Galpão comprido com três baias abertas para o picadeiro, cabeça de cavalo talhada no oitão e dois cavalos."""
    m = Malha(403)
    m.caixa("terra", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9, vao=(-2.2, -.9))
    m.caixa("stable_areia", (1.05, -.1, 0), (3.4, 5.2, .06), .03)
    W, D, H, RH = 2.1, 3.9, 1.7, 1.15
    with m.em(-1.5, .75):
        with m.em(rot=90):
            baias(m, D, W, H, RH, 3)
        with m.em(0, -D / 2, 0):
            oitao(m, W, H, RH, .8, "reboco")
            with m.em(0, -.05, .05):
                m.prisma("escuro", m.arco(.85, 1.35), -.06, .02)
                m.moldura(.85, 1.35, .14, .16)
            with m.em(0, -.28, .33, 0, .82):
                emblema(m, 1.67)
    cavalo(m, 1.25, -1.6, 45, 1.05, "stable_branco", "stable_crina_clara", sela=True)
    s = 2.72
    m.cerca((-.6, -s), (s, -s), .55)
    m.cerca((s, -s), (s, 1.6), .55)
    cavalo(m, 1.15, 1.6, 45, .95)
    m.fardo(2.25, .1, 0, 85)
    m.barril(-2.6, -1.6, 0, .19, .44)
    lajes(m, -2.1, -1.0, -2.9, -1.25)
    capim(m, 5.6, 130, lambda x, y: x > -.8 or (-2.2 < x < -.9 and y < 0) or (x < -.3 and y > -1.4))
    return m


PREDIOS = {"stable-level-1": estabulo_1, "stable-level-2": estabulo_2, "stable-level-3": estabulo_3}
ESCALA = {"stable-level-1": 1.02, "stable-level-2": 1.02, "stable-level-3": 1.02}
