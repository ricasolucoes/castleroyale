"""Fazenda: celeiro de colmo, lavoura em fileiras largas e, no lote do fundo, o que cresce com o nível:
meda de feno (1), silo de madeira (2) e moinho de vento (3).
"""
import math

from castelo import Malha, capim

COR = {
    "farm_vela": (.86, .76, .56),
    "farm_cal": (.84, .74, .56),
    "farm_tabua": (.36, .19, .085),
    "farm_couve": (.10, .23, .035),
    "farm_trigo": (1., .60, .11),
    "farm_feno": (.74, .50, .15),
}
TIPO = {"farm_vela": "pano", "farm_tabua": "tabua", "farm_couve": "folha", "farm_feno": "palha"}


def palha_redonda(m, perfil, mat="farm_feno", fios=420, n=22):
    """Volume de palha de revolução. perfil = [(raio, z), ...] de baixo para cima; fios caem pela superfície."""
    R = m.r
    V, F = [], []
    for r, z in perfil:
        for i in range(n):
            a = 2 * math.pi * i / n
            q = r * R.uniform(.97, 1.03)
            V.append((q * math.cos(a), q * math.sin(a), z))
    for k in range(len(perfil) - 1):
        F += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)]
    F.append(tuple(range(n - 1, -1, -1)))
    m.faces(mat, V, F, tom=.42)
    cs = [0]
    for (r0, z0), (r1, z1) in zip(perfil, perfil[1:]):
        cs.append(cs[-1] + math.hypot(r1 - r0, z1 - z0) * (r0 + r1 + .1))

    def em(s):
        for k in range(len(perfil) - 1):
            if s <= cs[k + 1] or k == len(perfil) - 2:
                t = (s - cs[k]) / (cs[k + 1] - cs[k])
                (r0, z0), (r1, z1) = perfil[k], perfil[k + 1]
                L = math.hypot(r1 - r0, z1 - z0)
                return r0 + (r1 - r0) * t, z0 + (z1 - z0) * t, (r0 - r1) / L, (z0 - z1) / L
    for _ in range(fios):
        r, z, dr, dz = em(R.uniform(0, cs[-1]))
        a, L, e = R.uniform(0, 2 * math.pi), R.uniform(.16, .36), R.uniform(.010, .021)
        b = a + R.gauss(0, .12) * L / max(.2, r)
        c, s, c2, s2 = math.cos(a), math.sin(a), math.cos(b), math.sin(b)
        r1, r2 = r + .012, r + dr * L + .035
        z2 = max(.02, z + dz * L + .02)
        m.faces(mat, [(r1 * c + s * e, r1 * s - c * e, z), (r1 * c - s * e, r1 * s + c * e, z),
                      (r2 * c2 - s2 * e, r2 * s2 + c2 * e, z2), (r2 * c2 + s2 * e, r2 * s2 - c2 * e, z2)],
                [(0, 1, 2, 3)], tom=min(1, max(0, R.gauss(.55, .27))))


def meda(m, r, h, fios=520):
    """Meda de feno em volta de um mastro, com cinta de corda."""
    palha_redonda(m, [(r * .86, 0), (r, h * .16), (r * 1.02, h * .34), (r * .84, h * .56), (r * .52, h * .78), (r * .16, h * .95), (.04, h)], fios=fios)
    m.cil("madeira", (0, 0, h * .9), .055, .04, h * .1 + .38, 7)
    n = 20
    for z, q in ((h * .56, .87), (h * .78, .56)):
        for i in range(n):
            a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            m.viga("madeira", (r * q * math.cos(a), r * q * math.sin(a), z), (r * q * math.cos(b), r * q * math.sin(b), z), .04)


def cone_colmo(m, r, h, z, mat="colmo"):
    """Telhado redondo de colmo em três camadas."""
    with m.em(z=z):
        for k, (q0, z0, q1, z1) in enumerate(((1, 0, .62, .44), (.70, .36, .33, .76), (.40, .68, .05, 1.))):
            palha_redonda(m, [(r * q0 * .9, h * z0 - .02), (r * q0, h * z0 + .05), (r * q0 * .98, h * z0 + .13), (r * q1, h * z1 + .04)], mat, int(520 * r * (q0 + .15)), 24)
        m.cil("madeira", (0, 0, h - .05), .06, .03, .32, 7)


def lavoura(m, x0, x1, y0, y1, n):
    """n fileiras ao longo de Y, alternando trigo alto e claro com couve baixa e escura."""
    R, p = m.r, (x1 - x0) / n
    m.caixa("horta", ((x0 + x1) / 2, (y0 + y1) / 2, 0), (x1 - x0, y1 - y0, .07), .03)
    L = y1 - y0 - .16
    yc = (y0 + y1) / 2
    for i in range(n):
        x = x0 + (i + .5) * p
        if i % 2 == 0:                       # trigo
            m.caixa("farm_trigo", (x, yc, .05), (p * .58, L - .1, .36), .05, .2)
            for _ in range(int(L * 135)):
                a, y = R.uniform(-.36, .36) * p, yc + R.uniform(-L / 2, L / 2)
                t = R.uniform(.50, .68) - abs(a) * .25
                b, d = a * 1.2, y + R.gauss(0, .04)
                m.viga("farm_trigo", (x + a, y, .05 if abs(y - yc) > L / 2 - .12 or abs(a) > .3 * p else .28), (x + b, d, t), .026)
                m.bola("farm_trigo", (x + b, d, t + .04), (.042, .042, .085), 6)
        else:                                # couve
            for k in range(2):
                m.caixa("horta", (x, yc, .05), (p * .62, L, .07), .03)
            q = round(L / .34)
            for j in range(q):
                y = yc - L / 2 + (j + .5) * L / q
                m.folhas((x, y, .21), (.17, .17, .13), 26, .2, "farm_couve")
                m.bola("folha_clara", (x, y, .27), .085, 8)


def celeiro(m, W, D, H, rh, z=.3):
    """Celeiro caiado com colmo; oitão para -Y com portão de duas folhas em X. W = fundo (em Y), D = frente (em X)."""
    with m.em(rot=-90):
        m.caixa("pedra_escura", (0, 0, 0), (W + .16, D + .16, z), .05)
        k = round(W / .27)
        for i in range(k):
            m.caixa("bloco_escuro", (-W / 2 + (i + .5) * W / k, D / 2 + .08, .02), (W / k - .03, .12, z * (.6 + .3 * (i % 2))), .035)
        m.casa(W, D, H, rh, "reboco", "palha", .24, .26, z=z)
        with m.em(rot=180):                  # lateral direita na tela
            for zz in (z, z + H - .13):
                m.caixa("madeira", (0, -D / 2 - .01, zz), (W + .06, .1, .13), .02)
            q = 4
            for i in range(q + 1):
                m.caixa("madeira", (-W / 2 + i * W / q, -D / 2 - .01, z), (.13, .1, H), .02)
            for i, inv in ((0, 0), (q - 1, 1)):
                a, b = -W / 2 + i * W / q, -W / 2 + (i + 1) * W / q
                m.viga("madeira", (b if inv else a, -D / 2, z + .1), (a if inv else b, -D / 2, z + H - .1), .09)
            for x in (-W / 8, W / 8):
                with m.em(x, -D / 2, z + H * .42):
                    m.janela_q(.26, .36, veneziana="verde_tinta")
    y = -W / 2
    for s in (-1, 1):
        m.caixa("madeira", (s * D / 2, y - .01, z), (.14, .1, H), .02)
    m.caixa("madeira", (0, y - .02, z + H - .05), (D + .04, .11, .14), .02)
    # portão: folhas de tábua com moldura e X caiados
    w, h = D * .27, H * .86
    m.caixa("madeira", (0, y - .02, z), (2 * w + .26, .1, h + .12), .02)
    for s in (-1, 1):
        with m.em(s * w / 2, y - .08, 0):
            m.caixa("farm_tabua", (0, 0, z * .5), (w - .03, .08, h + z * .5), .01)
            for x in (-1, 1):
                m.caixa("farm_cal", (x * (w / 2 - .065), -.05, z * .5), (.10, .05, h + z * .5), .01)
            for zz in (z * .5, z + h - .1):
                m.caixa("farm_cal", (0, -.055, zz), (w - .04, .05, .1), .01)
            for q in (-1, 1):
                m.viga("farm_cal", (-q * (w / 2 - .09), -.05, z * .5 + .08), (q * (w / 2 - .09), -.05, z + h - .08), .085)
    m.prisma_lado(0, 2 * w + .1, y - .75, y - .1, 0, z * .5, "terra")
    # vão do feno no oitão, com viga de içar
    with m.em(0, y - .03, z + H + rh * .20):
        a, b = D * .20, rh * .36
        m.caixa("farm_cal", (0, 0, -.06), (a + .18, .08, b + .15), .015)
        m.caixa("escuro", (0, -.03, 0), (a, .06, b), .01)
        m.folhas((0, -.05, .08), (a * .5, .10, .13), 60, .17, "farm_feno")
    m.viga("madeira", (0, y + .1, z + H + rh * .76), (0, y - .62, z + H + rh * .76), .11)


def silo(m, r=.98, h=2.75):
    m.cil("pedra_escura", (0, 0, 0), r + .12, r + .08, .35, 20)
    m.cil("farm_tabua", (0, 0, .3), r * .95, r, h, 20)
    for z in (.42, 1.25, 2.1, h + .12):
        m.cil("madeira_clara", (0, 0, z), r + .035, r + .035, .12, 20)
    cone_colmo(m, r * 1.32, 1.55, h + .22)
    with m.em(rot=18):                       # porta de descarga e boca alta
        with m.em(0, -r + .01, 0):
            m.caixa("farm_cal", (0, 0, .42), (.62, .12, .86), .02)
            m.caixa("tabua", (0, -.05, .44), (.44, .08, .74), .01)
            m.caixa("farm_cal", (0, 0, 1.55), (.5, .12, .5), .02)
            m.caixa("escuro", (0, -.05, 1.62), (.32, .06, .36), .01)
    with m.em(rot=62):                       # escada
        for q in (-.15, .15):
            m.viga("madeira_clara", (q, -r - .32, 0), (q, -r - .08, h + .1), .06)
        for i in range(9):
            t = (i + .6) / 9.4
            m.viga("madeira_clara", (-.17, -r - .32 + .24 * t, (h + .1) * t), (.17, -r - .32 + .24 * t, (h + .1) * t), .05)


def moinho(m, giro=25, fase=20, L=2.35, hub=4.4):
    """Moinho de torre oitavada, capelo de colmo e quatro pás de pano."""
    f = 1 / 16
    m.cil("pedra", (0, 0, 0), 1.24, 1.16, .95, 8, fase=.5)
    m.cil("bloco", (0, 0, .93), 1.24, 1.24, .12, 8, fase=.5)
    m.cil("farm_tabua", (0, 0, 1.0), 1.10, .80, 2.98, 8, fase=.5)
    for i in range(8):
        a = 2 * math.pi * (i + .5) / 8
        m.viga("madeira", (1.11 * math.cos(a), 1.11 * math.sin(a), 1.02), (.81 * math.cos(a), .81 * math.sin(a), 3.98), .11)
    m.cil("madeira_clara", (0, 0, 2.45), .985, .975, .12, 8, fase=.5)
    m.cil("madeira", (0, 0, 3.88), .92, .92, .14, 16)
    cone_colmo(m, 1.10, 1.35, 3.98)
    # porta para a frente e janelas
    with m.em(rot=45):
        with m.em(0, -1.24 * math.cos(math.pi / 8) + .02, 0):
            m.porta(.46, .84)
    for rot, z in ((0, 1.5),):
        q = (1.10 - .30 * (z - 1.0) / 2.98) * math.cos(math.pi / 8)
        with m.em(rot=rot):
            with m.em(0, -q + .03, z):
                m.janela_q(.26, .36, veneziana="verde_tinta")
    with m.em(z=hub, rot=giro):
        y = -1.36
        m.viga("madeira", (0, -.2, 0), (0, y - .12, 0), .26)
        m.caixa("madeira", (0, -.86, -.22), (.5, .34, .44), .04)
        m.caixa("ferro", (0, y - .02, -.17), (.34, .2, .34), .05)
        for k in range(4):
            a = math.radians(fase + 90 * k)
            c, s = math.cos(a), math.sin(a)
            P = lambda r, t, d=0: (r * c - t * s, y + d, r * s + t * c)
            m.viga("madeira", P(.05, 0, -.09), P(L, 0, -.09), .11)
            i0, i1, w0, w1 = .46, L - .03, .36, .52
            # pano levemente torcido, preso atrás do gradeado
            N, V, F = 6, [], []
            for i in range(N + 1):
                t = i / N
                r, w = i0 + (i1 - i0) * t, w0 + (w1 - w0) * t
                V += [P(r, -w, -.05 - .05 * (1 - t)), P(r, 0, -.075), P(r, w, -.05 + .05 * (1 - t))]
            for i in range(N):
                F += [(3 * i, 3 * i + 1, 3 * i + 4, 3 * i + 3), (3 * i + 1, 3 * i + 2, 3 * i + 5, 3 * i + 4)]
            m.faces("farm_vela", V, F, tom=.7)
            for q in (-1, 1):
                m.viga("madeira_clara", P(i0, q * w0, q * .06), P(i1, q * w1, 0), .06)
            for i in range(5):           # travessas atrás do pano; na frente, só os cabos finos
                t = i / 4
                r, w = i0 + (i1 - i0) * t, w0 + (w1 - w0) * t
                m.viga("madeira_clara", P(r, -w - .05, -.05 * (1 - t) + .03), P(r, w + .05, .05 * (1 - t) + .03), .06)
                if 0 < i < 4:
                    m.viga("madeira", P(r, -w, -.07 - .05 * (1 - t)), P(r, w, -.07 + .05 * (1 - t)), .022)


def base(m):
    m.caixa("terra", (0, 0, -.02), (5.5, 5.5, .05), .02)
    L = 2.65
    m.cerca((-L, -L), (L, -L), .38)
    m.cerca((L, -L), (L, L), .38)
    m.cerca((-L, -L), (-L, L))
    lavoura(m, -2.45, 2.45, -2.5, -.72, 7)
    capim(m, 5.3, 190, lambda x, y: y < -.7 or (x > -.1 and y > -.2) or y < .1)


def fazenda_1():
    """Celeiro pequeno de colmo, meda de feno e lavoura em fileiras claras e escuras."""
    m = Malha(441)
    base(m)
    with m.em(1.3, 1.3):
        celeiro(m, 2.1, 2.05, 1.25, 1.45, .22)
    with m.em(-1.35, 1.1):
        meda(m, .92, 2.05)
    m.fardo(-.35, .1, 0, 20)
    m.carroca(-1.35, -.25, 8)
    m.barril(2.2, -.18)
    m.arbusto(-2.3, 2.3, .28)
    return m


def fazenda_2():
    """Celeiro grande de colmo, silo de madeira com telhado redondo, meda de feno e lavoura em fileiras."""
    m = Malha(442)
    base(m)
    with m.em(1.25, 1.2):
        celeiro(m, 2.55, 2.45, 1.7, 1.85)
    with m.em(-1.35, 1.55):
        silo(m)
    with m.em(-2.0, .02):
        meda(m, .56, 1.45, 330)
    m.fardo(-.72, -.2, 0, 10)
    m.fardo(-.72, .18, 0, 4)
    m.fardo(-.72, -.02, .3, 8)
    m.barril(.12, -.35)
    return m


def fazenda_3():
    """Moinho de vento de quatro pás, celeiro grande de colmo, meda de feno e lavoura em fileiras."""
    m = Malha(443)
    base(m)
    with m.em(1.4, 1.25):
        celeiro(m, 2.45, 2.3, 1.5, 1.65)
    with m.em(-1.4, 1.4):
        moinho(m)
    with m.em(-2.05, -.12):
        meda(m, .52, 1.3, 300)
    m.fardo(.12, -.42, 0, 5)
    m.fardo(.12, -.42, .3, 12)
    m.barril(2.25, -.4)
    return m


PREDIOS = {"farm-level-1": fazenda_1, "farm-level-2": fazenda_2, "farm-level-3": fazenda_3}
ESCALA = {k: 1.07 for k in PREDIOS}
