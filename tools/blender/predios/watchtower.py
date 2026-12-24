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


PREDIOS = {"watchtower-level-2": torre_2}
ESCALA = {"watchtower-level-2": 1.0}
