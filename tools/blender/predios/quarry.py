"""Pedreira: cava em degraus de pedra clara e guindaste de madeira com bloco suspenso."""
import math

import bpy
from mathutils import Vector

from castelo import Malha, Nos, capim, esc

COR = {
    "quarry_rocha": (.70, .565, .375),
    "quarry_bloco": (.86, .77, .62),
    "quarry_viga": (.075, .032, .013),
    "quarry_corda": (.62, .47, .27),
    "quarry_corda_escura": (.30, .19, .085),
    "quarry_ferro": (.07, .07, .08),
    "quarry_furo": (.27, .20, .125),
    "quarry_terra": (.16, .095, .045),
}
TIPO = {"quarry_viga": "madeira", "quarry_terra": "terra"}


def _material_rocha(nome):
    """Rocha cortada: veios horizontais, sem o desenho de tijolo da "pedra" do kit."""
    if nome in bpy.data.materials:
        return
    mat = bpy.data.materials.new(nome)
    mat.use_nodes = True
    N, cor = Nos(mat), COR[nome]
    pos = N.n("NewGeometry").outputs["Position"]
    tom = N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"]
    ruido = lambda e, d=3.: N.n("TexNoise", Vector=pos, Scale=e, Detail=d).outputs[0]
    veio = N.n("TexNoise", Vector=N.n("Mapping", i0=pos, Scale=(.9, .9, 6.)).outputs[0], Scale=1.5, Detail=4.).outputs[0]
    c = N.mistura(tom, esc(cor, .78), esc(cor, 1.12))
    c = N.mistura(N.faixa(veio, .45, .70, 0, .30 if nome == "quarry_rocha" else .12), c, (cor[0] * .62, cor[1] * .55, cor[2] * .46))
    c = N.mistura(N.faixa(ruido(8.), .52, .75, 0, .4), c, esc(cor, .55))
    ao = N.n("AmbientOcclusion", {"samples": 6}, Distance=.45).outputs["AO"]
    c = N.mistura(N.faixa(ao, .15, .85, .72, 0.), c, (.045, .03, .025))
    alt = N.conta("ADD", N.conta("MULTIPLY", veio, .8), N.conta("MULTIPLY", ruido(11., 5.), .5))
    b = N.n("BsdfPrincipled", Base_Color=c, Roughness=.9, Normal=N.n("Bump", Strength=.5, Distance=.05, Height=alt).outputs[0])
    N.n("OutputMaterial", i0=b.outputs[0])


def pedregulho(m, x, y, z, r, mat="quarry_rocha", achata=.75):
    """Pedra facetada irregular, meio enterrada."""
    n, k = 7, 4
    V, F = [], []
    for i in range(k + 1):
        t = math.pi * i / k
        for j in range(n):
            a = 2 * math.pi * (j + .5 * (i % 2)) / n
            q = r * (m.r.uniform(.8, 1.15) if 0 < i < k else 1)
            V.append((x + q * math.sin(t) * math.cos(a), y + q * math.sin(t) * math.sin(a), z + q * achata * math.cos(t) + r * achata * .45))
    for i in range(k):
        for j in range(n):
            l = (j + 1) % n
            F.append((i * n + j, (i + 1) * n + j, (i + 1) * n + l, i * n + l))
    m.faces(mat, V, F)


def bloco(m, x, y, z, s, rot=0, mat="quarry_bloco"):
    with m.em(x, y, z, rot):
        m.caixa(mat, (0, 0, 0), s, .045)


def picareta(m, a, b, e=.085):
    """Cabo de a (chão) até b (cabeça), cabeça de ferro no plano da tela."""
    a, b = Vector(a), Vector(b)
    m.viga("madeira_clara", a, b, e)
    l = (b - a).normalized().cross(Vector((1, -1, 0)).normalized()).normalized()
    c = (b - a).normalized()
    for s in (-1, 1):
        m.viga("quarry_ferro", b - c * .06, b + l * s * .27 - c * .1, .11)
        m.viga("quarry_ferro", b + l * s * .25 - c * .09, b + l * s * .5 - c * .24, .07)


def guindaste(m, alt=5.0, alcance=3.05, bl=1.18):
    """Plano XZ local: mastro em x = 0, lança para +X, bloco pendurado na ponta."""
    v = "quarry_viga"
    # sapata em cruz e mãos-francesas
    m.caixa(v, (0, 0, .02), (2.3, .3, .2), .03)
    m.caixa(v, (0, 0, .03), (.3, 2.0, .2), .03)
    for dx, dy in ((-1, 0), (1, 0), (0, -.86), (0, .86)):
        m.viga(v, (dx, dy, .2), (0, 0, 1.45), .17)
    m.caixa(v, (0, 0, .1), (.42, .42, alt - .1), .035)
    for z in (1.4, alt - 1.5, alt - .62):
        m.caixa("quarry_ferro", (0, 0, z), (.48, .48, .12), .02)
    # lança dupla, inclinada para cima
    z0, z1 = alt - .52, alt + .12
    inc = (z1 - z0) / alcance
    for y in (-.24, .24):
        m.viga(v, (-1.35, y, z0 - 1.35 * inc), (alcance + .22, y, z1 + .22 * inc), .32)
        m.viga(v, (0, y, alt - 1.75), (alcance * .56, y, z0 + alcance * .56 * inc), .2)
    for x in (-1.2, -.35, alcance * .56, alcance + .1):
        m.caixa(v, (x, 0, z0 + x * inc - .07), (.14, .56, .14), .02)
    # tirante do topo do mastro
    m.caixa(v, (0, 0, alt - .05), (.3, .3, .55), .03)
    m.viga("quarry_corda", (0, 0, alt + .42), (alcance, 0, z1 + .08), .08)
    m.viga("quarry_corda", (0, 0, alt + .42), (-1.25, 0, z0 - 1.25 * inc + .08), .065)
    # contrapeso: caixa com pedras
    zc = z0 - 1.2 * inc
    for y in (-.2, .2):
        m.viga("quarry_corda", (-1.2, y, zc), (-1.2, y, zc - .5), .06)
    m.caixa("madeira_clara", (-1.2, 0, zc - 1.05), (.72, .66, .58), .03)
    for q in (-1, 1):
        m.caixa("quarry_ferro", (-1.2 + q * .24, 0, zc - 1.06), (.08, .7, .6), .01)
    for i in range(5):
        pedregulho(m, -1.2 + m.r.uniform(-.2, .2), m.r.uniform(-.18, .18), zc - .53, .17)
    # roldana, corda e bloco
    with m.em(alcance, 0, z1 - .13):
        n = 14
        for i in range(n):
            a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            m.viga("quarry_ferro", (.21 * math.cos(a), 0, .21 * math.sin(a)), (.21 * math.cos(b), 0, .21 * math.sin(b)), .1)
        m.caixa("quarry_ferro", (0, 0, -.06), (.12, .34, .12), .02)
    zb = 2.25
    topo = zb + bl * .82
    m.viga("quarry_corda", (alcance, 0, topo + .5), (alcance, 0, z1 - .2), .14)
    m.bola("quarry_ferro", (alcance, 0, topo + .5), .12, 8)
    with m.em(alcance, 0, zb, -30):
        m.caixa("quarry_bloco", (0, 0, 0), (bl, bl * .86, bl * .82), .06, .75)
        for x in (-.3 * bl, .3 * bl):        # cintas de corda
            m.caixa("quarry_corda_escura", (x, 0, -.025), (.085, bl * .86 + .06, bl * .82 + .05), .01)
            for y in (-.4 * bl, .4 * bl):
                m.viga("quarry_corda", (x, y, bl * .82), (0, 0, bl * .82 + .5), .055)
    # sarilho no mastro
    m.caixa(v, (-.42, 0, .2), (.14, .75, .95), .02)
    with m.em(-.42, -.32, .98):
        for i in range(4):
            a = math.pi * i / 4 + .3
            m.viga("madeira_clara", (-.42 * math.cos(a), -.12, -.42 * math.sin(a)), (.42 * math.cos(a), -.12, .42 * math.sin(a)), .07)
        m.bola("quarry_ferro", (0, -.15, 0), .09, 8)


# contornos em planta: a = distância do lado -X, b = distância do lado +Y; cantos retos de corte
BANCADAS = [
    [(0, 0), (3.6, 0), (3.55, 1.0), (2.62, 1.04), (2.58, 2.3), (1.95, 2.34), (1.92, 3.75), (1.5, 3.78), (1.46, 5.05), (0, 5.1)],
    [(0, 0), (2.75, 0), (2.7, .72), (1.85, .76), (1.82, 1.6), (1.28, 1.64), (1.24, 3.85), (0, 3.9)],
    [(0, 0), (1.95, 0), (1.9, .8), (.78, .84), (.74, 2.75), (0, 2.8)],
]
MORRO = [(0, 0), (1.8, 0), (1.7, .42), (1.1, .5), (.62, .55), (.5, 1.2), (.52, 1.9), (.34, 2.4), (0, 2.45)]


def dentro(a, b, P):
    r = False
    for (x0, y0), (x1, y1) in zip(P, P[1:] + P[:1]):
        if (y0 > b) != (y1 > b) and a < (x1 - x0) * (b - y0) / (y1 - y0) + x0:
            r = not r
    return r


def prisma_planta(m, mat, P, z0, z1, ch=.05, tom=None):
    """Contorno em planta extrudado na vertical, com a aresta de cima chanfrada."""
    Q = [Vector((a - 2.8, 2.8 - b)) for a, b in P]
    if sum(p.x * q.y - q.x * p.y for p, q in zip(Q, Q[1:] + Q[:1])) < 0:
        Q.reverse()
    n, I = len(Q), []
    for i in range(n):
        u, v = (Q[i] - Q[i - 1]).normalized(), (Q[(i + 1) % n] - Q[i]).normalized()
        w = Vector((-u.y - v.y, u.x + v.x))
        I.append(Q[i] + w * ch / max(.35, 1 + u.dot(v)))
    V = [(*p, z0) for p in Q] + [(*p, z1 - ch) for p in Q] + [(*p, z1) for p in I]
    F = [tuple(range(2 * n, 3 * n))]
    for i in range(n):
        l = (i + 1) % n
        F += [(i, l, l + n, i + n), (i + n, l + n, l + 2 * n, i + 2 * n)]
    m.faces(mat, V, F, tom=tom)


def bancada(m, P, z, d, k):
    """Um piso da cava: face cortada a prumo, juntas finas e linha de furos rente à borda."""
    prisma_planta(m, "quarry_rocha", P, z, z + d, .045, .45 + .15 * k)
    for (a0, b0), (a1, b1) in zip(P, P[1:]):
        p, q = Vector((a0 - 2.8, 2.8 - b0)), Vector((a1 - 2.8, 2.8 - b1))
        L = (q - p).length
        if L < .4 or a0 == a1 == 0 or b0 == b1 == 0:
            continue
        u = (q - p) / L
        fora = Vector((u.y, -u.x))
        if dentro((p.x + q.x) / 2 + fora.x * .05 + 2.8, 2.8 - (p.y + q.y) / 2 - fora.y * .05, P):
            fora = -fora
        with m.em(p.x, p.y, 0, math.degrees(math.atan2(u.y, u.x))):
            lado = 1 if fora.dot(Vector((-u.y, u.x))) > 0 else -1
            x = m.r.uniform(.3, .55)
            while x < L - .2:            # juntas verticais
                m.caixa("quarry_furo", (x, lado * .003, z + .02), (.022, .014, d - .06), .003)
                x += m.r.uniform(.45, .8)
            m.caixa("quarry_furo", (L / 2, lado * .003, z + d * m.r.uniform(.42, .6)), (L - .02, .014, .02), .003)
            x = m.r.uniform(.15, .6)     # furos de cunha: grupos curtos, com passo, recuo e tamanho variados
            while x < L - .15:
                y = m.r.uniform(.12, .24)
                for _ in range(m.r.randint(2, 4)):
                    if x < L - .12:
                        q = m.r.uniform(.017, .032)
                        m.cil("quarry_furo", (x, -lado * (y + m.r.uniform(-.025, .025)), z + d - .01), q, q, .014, 7)
                    x += m.r.uniform(.10, .19)
                x += m.r.uniform(.5, 1.3)


def pedreira_1():
    """Cava em degraus de rocha clara, guindaste de madeira com bloco suspenso, blocos cortados e trenó."""
    m = Malha(71)
    for n in ("quarry_rocha", "quarry_bloco"):
        _material_rocha(n)
    m.caixa("terra", (0, 0, -.02), (5.6, 5.6, .05), .02)
    # cava: três bancadas em L contra os lados do fundo, mais baixas nas pontas
    d = .64
    for k, P in enumerate(BANCADAS):
        bancada(m, P, k * d, d, k)
    with m.em(z=3 * d):                  # o morro original: terra e capim por cima da rocha
        prisma_planta(m, "quarry_terra", MORRO, 0, .2, .04)
        prisma_planta(m, "grama_chao", [(a * 1.03, b * 1.03) for a, b in MORRO], .16, .36, .09)
        for a, b in ((.25, 1.7), (.3, .9), (1.2, .25), (1.7, .22), (.6, .35)):
            with m.em(a - 2.8, 2.8 - b, .35):
                capim(m, .5, 12)
        m.arbusto(-2.55, 1.2, .24, "folha_escura", z=.25)
        m.arbusto(-1.2, 2.55, .22, z=.25)
    for a, b, k, s, r in ((1.6, 3.1, 1, (.42, .5, .36), 5), (.75, 4.5, 1, (.62, .46, .36), -4), (.95, 3.2, 2, (.4, .5, .3), 8), (2.22, 1.25, 1, (.46, .42, .34), -6)):
        bloco(m, a - 2.8, 2.8 - b, k * d, s, r)   # blocos já soltos nas bancadas

    def nivel(x, y):
        return any(dentro(x + 2.8, 2.8 - y, P) for P in BANCADAS[:1])
    # guindaste no plano da tela, com o bloco sobre o canto direito, livre
    with m.em(.5, -.65, 0, 45):
        guindaste(m)
    # blocos prontos e trenó
    bloco(m, -.9, -1.95, 0, (.76, .62, .52), 4)
    bloco(m, -.1, -2.05, 0, (.7, .6, .5), -6)
    bloco(m, -.55, -2.0, .51, (.7, .54, .46), 9)
    with m.em(1.65, -1.55, 0, 90):
        for y in (-.32, .32):
            m.caixa("madeira", (0, y, 0), (1.5, .13, .15), .03)
        for x in (-.5, 0, .5):
            m.caixa("madeira_clara", (x, 0, .15), (.2, .86, .08), .02)
        m.caixa("quarry_bloco", (0, 0, .23), (.98, .66, .6), .05, .7)
        m.viga("quarry_corda", (.72, -.3, .1), (1.2, 0, .04), .05)
        m.viga("quarry_corda", (.72, .3, .1), (1.2, 0, .04), .05)
    picareta(m, (.1, -2.62, .02), (.12, -2.0, 1.22), .1)
    # escada de mão até o segundo degrau
    for y in (-.17, .17):
        m.viga("madeira_clara", (.32 + y, 1.3, 0), (.32 + y, 1.73, .98), .07)
    for i in range(5):
        t = (i + .6) / 5.2
        m.viga("madeira_clara", (.11, 1.3 + .43 * t, .98 * t), (.53, 1.3 + .43 * t, .98 * t), .055)
    for _ in range(46):                  # cascalho
        x, y = m.r.uniform(-2.6, 2.6), m.r.uniform(-2.6, 2.5)
        if not nivel(x, y):
            pedregulho(m, x, y, -.02, m.r.uniform(.05, .13))
    for x, y, r in ((1.75, 2.55, .2), (2.5, .1, .2), (-2.45, -2.45, .3), (2.45, -2.45, .26)):
        pedregulho(m, x, y, -.05, r)
    m.arbusto(1.1, 2.45, .24)
    m.arbusto(-2.5, -1.9, .2)
    capim(m, 5.4, 120, lambda x, y: abs(x) < 2.1 and abs(y) < 2.1 or nivel(x, y))
    return m


PREDIOS = {"quarry-level-1": pedreira_1}
ESCALA = {"quarry-level-1": 1.07}
