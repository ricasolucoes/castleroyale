"""Torre de Vigia: torre única e estreita com braseiro enorme aceso no topo."""
import math

import bpy

from castelo import Malha, Nos, capim, lajes

COR = {
    "watchtower_tabua": (.085, .048, .030),
    "watchtower_fogo": (1.0, .34, .03),
    "watchtower_brasa": (1.0, .16, .02),
    "watchtower_ferro": (.045, .045, .052),
    "watchtower_lenha": (.50, .30, .14),
    "watchtower_escuro": (.03, .022, .018),
    "watchtower_parede": (.34, .18, .08),
}
TIPO = {"watchtower_tabua": "madeira", "watchtower_parede": "madeira"}


def _materiais():
    """Fogo emissivo: miolo amarelo, bordas e pontas laranja. UV.y = altura da língua (0 a 1)."""
    if "watchtower_fogo" in bpy.data.materials:
        return
    mat = bpy.data.materials.new("watchtower_fogo")
    mat.use_nodes = True
    N = Nos(mat)
    v = N.n("SeparateXYZ", i0=N.n("UVMap").outputs[0]).outputs[1]
    borda = N.n("LayerWeight", Blend=.35).outputs["Facing"]
    f = N.conta("ADD", N.conta("MULTIPLY", v, .62), N.conta("MULTIPLY", borda, .75))
    r = N.n("ValToRGB", i0=f)
    e = r.color_ramp.elements
    e[0].position, e[0].color = .12, (1., .70, .13, 1)
    e[1].position, e[1].color = .95, (.62, .025, .0, 1)
    x = e.new(.42)
    x.color = (1., .25, .008, 1)
    N.n("OutputMaterial", i0=N.n("Emission", Color=r.outputs[0], Strength=1.3).outputs[0])
    mat = bpy.data.materials.new("watchtower_brasa")
    mat.use_nodes = True
    N = Nos(mat)
    N.n("OutputMaterial", i0=N.n("Emission", Color=COR["watchtower_brasa"], Strength=1.3).outputs[0])


def lingua(m, x, y, z, r, h, vira=.25, fase=0.):
    """Língua de fogo: gota de seção redonda que serpenteia até a ponta, no plano da tela."""
    n, k = 14, 16
    V, F, U = [], [], []
    for i in range(k + 1):
        t = i / k
        q = r * (math.sin(math.pi * min(1, t * 1.55 + .22) ** .9) if t < .30 else 1.0 * (1 - (t - .30) / .70) ** 1.15) if t else r * .55
        q = max(q, .004)
        s = vira * math.sin(t * 4.4 + fase) * t
        for j in range(n):
            a = 2 * math.pi * j / n
            V.append((x + s * .707 + q * math.cos(a), y + s * .707 + q * math.sin(a), z + h * t))
    for i in range(k):
        for j in range(n):
            l = (j + 1) % n
            F.append((i * n + j, i * n + l, (i + 1) * n + l, (i + 1) * n + j))
            U.append([(j / n, i / k), ((j + 1) / n, i / k), ((j + 1) / n, (i + 1) / k), (j / n, (i + 1) / k)])
    m.faces("watchtower_fogo", V, F, U)


def braseiro(m, r=.8, fogo=1.75):
    """Cesto de ferro sobre pé de pedra; z = 0 no topo do telhado."""
    m.caixa("bloco", (0, 0, 0), (.86, .86, .16), .03)
    m.cil("bloco", (0, 0, .16), .3, .26, .16, 12)
    m.cil("watchtower_ferro", (0, 0, .30), .26, r * .86, .26, 16, False)
    m.cil("watchtower_brasa", (0, 0, .50), r * .8, r * .8, .06, 16)
    m.cil("watchtower_ferro", (0, 0, .54), r * .9, r * .9, .09, 16, False)
    n = 12
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        p = lambda t, q, z: (q * math.cos(t), q * math.sin(t), z)
        m.viga("watchtower_ferro", p(a, r * .86, .5), p(a, r * 1.03, .98), .075)
        m.viga("watchtower_ferro", p(a, r * 1.02, .90), p(b, r * 1.02, .90), .09)
        m.viga("watchtower_ferro", p(a, r * 1.03, .98), p(a, r * 1.10, 1.14), .06)
    for i in range(7):                    # lenha saindo do cesto
        a = i * 2.4
        m.viga("watchtower_lenha", (-.35 * math.cos(a), -.35 * math.sin(a), .6), (.55 * math.cos(a), .55 * math.sin(a), 1.02), .14)
    z = .62
    lingua(m, 0, 0, z, r * .58, fogo, .34, .3)
    # línguas menores em volta, abertas para fora, com alturas diferentes
    for g, d, q, h, v, f in ((45, .50, .34, .74, .26, .2), (225, .50, .34, .62, -.30, .2), (-45, .46, .36, .50, .12, 1), (0, .52, .30, .52, .2, .6),
                             (-90, .52, .30, .46, -.2, .4), (135, .45, .34, .7, -.15, .5), (90, .5, .28, .55, .16, 0), (180, .5, .28, .5, -.2, 0)):
        a = math.radians(g)
        lingua(m, r * d * math.cos(a), r * d * math.sin(a), z, q * r, fogo * h, v, f)


def lenha(m, x, y, rot, nl=4, comp=.85, r=.115):
    with m.em(x, y, 0, rot):
        for k in range(nl):
            for i in range(nl + 1 - k):
                yy, z = (i - (nl - k) / 2) * r * 2.05, r + k * r * 1.78
                c = comp * m.r.uniform(.93, 1.05)
                V, F, U, n = [], [], [], 9
                for s in (-1, 1):
                    V += [(s * c / 2, yy + r * math.cos(6.2832 * j / n), z + r * math.sin(6.2832 * j / n)) for j in range(n)]
                F = [(j, (j + 1) % n, (j + 1) % n + n, j + n) for j in range(n)]
                m.faces("madeira", V, F)
                m.faces("watchtower_lenha", V, [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))])
        for s in (-1, 1):
            m.caixa("madeira", (0, s * (nl / 2 + .62) * r * 2.05, 0), (.1, .09, nl * r * 1.9), .02)


def torre_2():
    """Torre única e estreita de pedra, guarita de madeira, telhado de tábua escura e braseiro enorme aceso no topo."""
    m = Malha(72)
    _materiais()
    m.caixa("grama_chao", (0, 0, -.02), (5.3, 5.3, .06), .02)
    lajes(m, -.42, .5, -2.65, -1.2)
    W, H = 1.42, 3.45
    # fuste: sapata em dois degraus, corpo do kit, contrafortes nos cantos visíveis
    m.caixa("pedra_escura", (0, 0, 0), (2.2, 2.2, .2), .06)
    m.caixa("bloco_escuro", (0, 0, .22), (1.95, 1.95, .16), .05)
    with m.em(z=.3):
        m.torre_q(W, H - .3, ameia=False)
    for s in range(4):
        with m.em(rot=90 * s):
            for q in (-.46, .46):
                m.caixa("bloco", (q, -W / 2 - .13, .3), (.3, .32, .85), .04)
                m.prisma_lado(q, .3, -W / 2 - .29, -W / 2, 1.15, 1.6)
            m.caixa("bloco", (0, -W / 2 - .01, 2.02), (W + .1, .1, .1), .02)
    with m.em(0, -W / 2 - .115, .38):      # à frente da sapata do kit, que cobriria a folha
        m.prisma("bloco", m.arco(.74, 1.06), .0, .13)
        m.porta(.5, .95)
        with m.em(0, -.17, -.38):
            m.degraus(.9, 4, .19, .095)
    with m.em(0, -W / 2, 2.2):
        m.seteira(.45)
    with m.em(W / 2, 0, 0, 90):
        m.estandarte(.42, 1.0, 2.78)
    # guarita de madeira em balanço
    G, z = 1.95, H
    for s in range(4):
        with m.em(rot=90 * s):
            for q in (-.52, 0, .52):
                m.viga("madeira", (q, -W / 2 + .02, z - .62), (q, -G / 2 + .06, z + .02), .13)
    m.caixa("madeira", (0, 0, z), (G + .12, G + .12, .15), .03)
    m.caixa("watchtower_escuro", (0, 0, z + .14), (G - .42, G - .42, .84), .02)
    for s in range(4):
        with m.em(rot=90 * s):
            n = 11
            for i in range(n):
                m.caixa("watchtower_parede", (-G / 2 + (i + .5) * G / n, -G / 2 + .04, z + .15), (G / n - .015, .07, .5 + m.r.uniform(-.015, .02)), .012)
            m.caixa("madeira", (0, -G / 2 + .02, z + .64), (G + .1, .14, .1), .02)
            for x in (-G / 2 + .06, 0):
                m.caixa("madeira", (x, -G / 2 + .06, z + .15), (.15, .15, .8), .02)
            m.caixa("madeira", (0, -G / 2 + .06, z + .88), (G + .1, .17, .13), .02)
    # telhado íngreme de tábua escura, truncado: serve de pedestal ao braseiro
    zb, zt, R, r = z + .9, z + 1.75, G / 2 + .24, .42
    for s in range(4):
        with m.em(rot=90 * s):
            m.telhas("watchtower_tabua", (-R, -R, zb), (R, -R, zb), (r, -r, zt), (-r, -r, zt), .2, .5, .06)
            m.viga("watchtower_tabua", (-R - .02, -R - .02, zb + .02), (-r, -r, zt + .03), .13)
    with m.em(z=zt - .02):
        braseiro(m, .86, 1.72)
    # pátio: lenha para o fogo, barril e cerca baixa no fundo
    lenha(m, 1.75, -1.85, 0, 3, 1.0)
    lenha(m, 1.95, .7, 90, 3, .9)
    m.barril(1.3, 1.6)
    m.barril(-1.1, -2.05, 0, .17, .4)
    # cepo com machado e achas rachadas
    m.cil("watchtower_lenha", (-1.75, -.75, 0), .27, .25, .34, 10)
    m.viga("madeira_clara", (-1.75, -.75, .42), (-2.1, -1.15, .8), .06)
    m.caixa("ferro", (-1.75, -.75, .3), (.09, .26, .2), .01)
    for x, y, r in ((-1.25, -1.2, 20), (-1.6, -1.45, 75), (-1.95, -1.6, 130)):
        with m.em(x, y, 0, r):
            m.caixa("watchtower_lenha", (0, 0, 0), (.5, .15, .13), .03)
    L = 2.55
    m.cerca((-L, -L), (-.65, -L), .48)
    m.cerca((.7, -L), (L, -L), .48)
    m.cerca((L, -L), (L, L), .48)
    m.cerca((-L, L), (L, L), .48)
    m.cerca((-L, -L), (-L, L), .48)
    m.arbusto(2.05, 2.05, .3)
    m.arbusto(-2.1, .3, .28, "folha_escura")
    m.arbusto(2.15, -.6, .2)
    capim(m, 5.0, 170, lambda x, y: abs(x) < 1.3 and abs(y) < 1.3 or (abs(x) < .55 and y < 0))
    return m


def patio(m):
    """Cerca do lote, igual à do nível 2."""
    L = 2.55
    m.cerca((-L, -L), (-.65, -L), .48)
    m.cerca((.7, -L), (L, -L), .48)
    m.cerca((L, -L), (L, L), .48)
    m.cerca((-L, L), (L, L), .48)
    m.cerca((-L, -L), (-L, L), .48)


def telhadinho(m, R, r, zb, zt):
    """Telhado truncado de tábua escura, pedestal do braseiro."""
    for s in range(4):
        with m.em(rot=90 * s):
            m.telhas("watchtower_tabua", (-R, -R, zb), (R, -R, zb), (r, -r, zt), (-r, -r, zt), .2, .5, .06)
            m.viga("watchtower_tabua", (-R - .02, -R - .02, zb + .02), (-r, -r, zt + .03), .13)


def torre_1():
    """Torre baixa e aberta de madeira, com escada de mão, telhado de tábua escura e braseiro aceso no topo."""
    m = Malha(71)
    _materiais()
    m.caixa("grama_chao", (0, 0, -.02), (5.3, 5.3, .06), .02)
    lajes(m, -.42, .5, -2.65, -1.3)
    A, B, z = .98, .68, 1.45              # meia largura no chão e na plataforma
    q = lambda t: A + (B - A) * t / z
    for s in range(4):
        with m.em(rot=90 * s):
            m.caixa("bloco", (-A, -A, 0), (.42, .42, .16), .04)
            m.viga("madeira", (-A, -A, .1), (-B, -B, z), .2)
            for t in (.42, z - .12):
                m.viga("madeira", (-q(t), -q(t), t), (q(t), -q(t), t), .12)
            if s:                         # travas em X; a face da escada fica livre
                m.viga("madeira_clara", (-q(.42), -q(.42) - .03, .42), (q(1.3), -q(1.3) - .03, 1.3), .09)
                m.viga("madeira_clara", (q(.42), -q(.42) + .05, .42), (-q(1.3), -q(1.3) + .05, 1.3), .09)
    G = 1.72
    m.caixa("madeira", (0, 0, z), (G, G, .13), .03)
    zp = z + .13
    for s in range(4):                    # parapeito de tábuas e esteios do telhado
        with m.em(rot=90 * s):
            m.caixa("madeira", (-G / 2 + .09, -G / 2 + .09, zp), (.15, .15, .92), .02)
            vao = s == 0
            for i in range(8):
                x = -G / 2 + .2 + (i + .5) * (G - .4) / 8
                if not (vao and abs(x) < .34):
                    m.caixa("watchtower_parede", (x, -G / 2 + .07, zp), ((G - .4) / 8 - .015, .06, .34 + m.r.uniform(-.015, .02)), .012)
            if not vao:
                m.caixa("madeira", (0, -G / 2 + .07, zp + .33), (G - .1, .11, .08), .02)
            m.caixa("madeira", (0, -G / 2 + .09, zp + .84), (G + .06, .15, .12), .02)
    # escada de mão, do chão à abertura do parapeito
    y0, y1, zt = -1.5, -G / 2 - .02, zp + .32
    for x in (-.22, .22):
        m.viga("madeira_clara", (x, y0, 0), (x, y1, zt), .08)
    for i in range(1, 8):
        t = i / 8
        m.viga("madeira_clara", (-.22, y0 + (y1 - y0) * t, zt * t), (.22, y0 + (y1 - y0) * t, zt * t), .06)
    telhadinho(m, G / 2 + .2, .36, zp + .92, zp + 1.42)
    with m.em(z=zp + 1.4, esc=.8):
        braseiro(m, .86, 1.6)
    m.barril(1.55, -.9)
    m.barril(1.85, -.6, 0, .13, .3)
    for x, y, r in ((-1.55, -1.3, 20), (-1.75, -1.62, 70)):
        with m.em(x, y, 0, r):
            m.caixa("watchtower_lenha", (0, 0, 0), (.5, .15, .13), .03)
    patio(m)
    m.arbusto(2.05, 1.95, .3)
    m.arbusto(-2.1, .3, .28, "folha_escura")
    m.arbusto(1.9, -2.0, .2)
    capim(m, 5.0, 190, lambda x, y: abs(x) < 1.1 and abs(y) < 1.1 or (abs(x) < .55 and y < 0))
    return m


def torre_3():
    """Torre única e alta de pedra, com base alargada em talude, galeria de pilares em balanço, telhado de tábua escura e braseiro aceso no topo."""
    m = Malha(73)
    _materiais()
    m.caixa("grama_chao", (0, 0, -.02), (5.3, 5.3, .06), .02)
    lajes(m, -.5, .55, -2.65, -2.0)
    W, H, Bw, Bh = 1.62, 4.0, 2.4, 1.2
    m.caixa("pedra_escura", (0, 0, 0), (Bw + .55, Bw + .55, .2), .06)
    m.caixa("bloco_escuro", (0, 0, .2), (Bw + .28, Bw + .28, .14), .05)
    with m.em(z=.3):                      # base alargada
        m.torre_q(Bw, Bh - .3, ameia=False, base=.3)
    m.caixa("bloco", (0, 0, Bh), (Bw + .16, Bw + .16, .12), .03)
    a, b, z0, z1 = Bw / 2, W / 2, Bh + .12, Bh + .75
    for s in range(4):
        with m.em(rot=90 * s):            # talude até o fuste
            m.faces("pedra", [(-a, -a, z0), (a, -a, z0), (b, -b, z1), (-b, -b, z1)], [(0, 1, 2, 3)])
            m.viga("bloco", (-a + .04, -a + .04, z0), (-b, -b, z1 + .02), .15)
    with m.em(z=Bh):
        m.torre_q(W, H - Bh, ameia=False, base=.75)
    m.caixa("bloco", (0, 0, 2.95), (W + .12, W + .12, .11), .025)
    with m.em(0, -Bw / 2 - .115, .34):
        m.prisma("bloco", m.arco(.76, 1.02), .0, .13)
        m.porta(.52, .9)
        with m.em(0, -.17, -.34):
            m.degraus(1.0, 3, .19, .113)
    with m.em(0, -W / 2, 2.3):
        m.seteira(.42)
    with m.em(0, -W / 2, 3.25):
        m.seteira(.42)
    with m.em(W / 2, 0, 0, 90):
        m.estandarte(.46, 1.15, 3.5)
    # galeria em balanço: mísulas em dois degraus, parapeito e pilares de pedra
    G, z = 2.4, H
    for s in range(4):
        with m.em(rot=90 * s):
            for i in range(5):
                x = (i - 2) * W * .235
                m.caixa("bloco", (x, -W / 2 - .09, z - .5), (.2, .22, .27), .03)
                m.caixa("bloco", (x, -W / 2 - .18, z - .25), (.2, .4, .27), .03)
    m.caixa("bloco", (0, 0, z), (G + .1, G + .1, .14), .03)
    m.caixa("watchtower_escuro", (0, 0, z + .13), (G - .85, G - .85, 1.0), .02)
    for s in range(4):
        with m.em(rot=90 * s):
            m.caixa("pedra", (0, -G / 2 + .1, z + .14), (G - .1, .18, .32), .02)
            m.caixa("bloco", (0, -G / 2 + .1, z + .45), (G + .04, .26, .09), .025)
            m.caixa("bloco", (-G / 2 + .13, -G / 2 + .13, z + .14), (.28, .28, .98), .03)
            for x in (-.4, .4):
                m.caixa("bloco", (x, -G / 2 + .12, z + .5), (.17, .19, .6), .025)
            m.caixa("madeira", (0, -G / 2 + .1, z + 1.08), (G + .1, .2, .12), .02)
    zb, zt = z + 1.2, z + 1.82
    telhadinho(m, G / 2 + .13, .44, zb, zt)
    with m.em(z=zt - .02):
        braseiro(m, .95, 1.55)
    patio(m)
    lenha(m, 2.12, 1.1, 90, 2, .8)
    m.barril(2.1, -.75)
    m.barril(2.15, -1.15, 0, .13, .3)
    m.arbusto(2.1, 2.1, .28)
    m.arbusto(-2.1, .1, .26, "folha_escura")
    m.arbusto(1.95, -2.05, .24)
    m.arbusto(-1.9, -2.0, .2)
    capim(m, 5.0, 150, lambda x, y: abs(x) < 1.7 and abs(y) < 1.7 or (abs(x) < .6 and y < 0))
    return m


PREDIOS = {"watchtower-level-1": torre_1, "watchtower-level-2": torre_2, "watchtower-level-3": torre_3}
ESCALA = {n: 1.0 for n in PREDIOS}
