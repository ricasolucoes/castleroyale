"""Pedreira: cava em degraus de pedra clara e guindaste de madeira com bloco suspenso."""
import math
import random

import bpy
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from castelo import Malha, Nos, capim, esc

COR = {
    "quarry_rocha": (.70, .565, .375),
    "quarry_bloco": (.86, .77, .62),
    "quarry_viga": (.088, .040, .019),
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


def torto(P, r, q=.13):
    """Entorta o contorno de corte: cada canto livre sai um pouco do esquadro."""
    return [(a + r.uniform(-q, q) * (a > 0), b + r.uniform(-q, q) * (b > 0)) for a, b in P]


def alturas(D):
    """Cota do piso de cada bancada, e do alto da última."""
    return [sum(D[:k]) for k in range(len(D) + 1)]


def bancada(m, P, z, d, k):
    """Um piso da cava: face cortada a prumo, juntas soltas e linha de furos rente à borda."""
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
            x, zj = m.r.uniform(.3, .8), d * m.r.uniform(.35, .7)
            while x < L - .2:            # juntas verticais, inteiras ou só acima/abaixo do veio
                b, t = m.r.choice(((.02, d - .04), (.02, zj), (zj, d - .04)))
                m.caixa("quarry_furo", (x, lado * .003, z + b), (.022, .014, t - b), .003)
                x += m.r.uniform(.5, 1.25)
            if m.r.random() < .6:        # veio: nem toda face tem, e nem sempre de ponta a ponta
                w = L * m.r.uniform(.55, 1) - .02
                m.caixa("quarry_furo", (w / 2 if m.r.random() < .5 else L - w / 2, lado * .003, z + zj), (w, .014, .02), .003)
            x = m.r.uniform(.15, .6)     # furos de cunha: grupos curtos, com passo, recuo e tamanho variados
            while x < L - .15:
                y = m.r.uniform(.12, .24)
                for _ in range(m.r.randint(2, 4)):
                    if x < L - .12:
                        q = m.r.uniform(.017, .032)
                        m.cil("quarry_furo", (x, -lado * (y + m.r.uniform(-.025, .025)), z + d - .01), q, q, .014, 7)
                    x += m.r.uniform(.10, .19)
                x += m.r.uniform(.5, 1.3)


def relva(m, P, z, n=3):
    """Terra e capim sobre um trecho de bancada; a relva cobre a borda."""
    with m.em(z=z):
        prisma_planta(m, "quarry_terra", P, 0, .1, .03)
        prisma_planta(m, "grama_chao", [(a * 1.02, b * 1.02) for a, b in P], .07, .24, .07)
        ca, cb = sum(a for a, _ in P) / len(P), sum(b for _, b in P) / len(P)
        for _ in range(n):
            a, b = m.r.choice(P)
            t = m.r.uniform(.2, .7)
            with m.em(ca + (a - ca) * t - 2.8, 2.8 - cb - (b - cb) * t, .22):
                capim(m, .34, 9)


def _passos(P, passo):
    """Contorno fechado P dividido em trechos de até passo."""
    r = []
    for p, q in zip(P, P[1:] + P[:1]):
        p, q = Vector(p), Vector(q)
        n = max(1, math.ceil((q - p).length / passo))
        r += [p + (q - p) * i / n for i in range(n)]
    return r


def capa(m, P, borda, z):
    """Grama baixa sobre o trecho P do bloco de contorno borda: beira irregular na rocha e franjas que escorrem pela face do bloco."""
    R = random.Random(round(sum(a + 7 * b for a, b in P) * 100))      # não mexe no sorteio do resto
    f = [R.uniform(0, 6.28) for _ in range(6)]
    onda = lambda s, k: math.sin(s * 5.1 + f[k]) * .5 + math.sin(s * 11.7 + f[k + 1]) * .3 + math.sin(s * 23. + f[k + 2]) * .2
    c = sum((Vector(p) for p in P), Vector((0, 0))) / len(P)
    A = [p + (p - c).normalized() * .09 * onda(p.x + 1.7 * p.y, 0) for p in _passos(P, .07)]
    B = _passos(borda, .07)
    solto = [Vector((R.uniform(min(p.x for p in A), max(p.x for p in A)), R.uniform(min(p.y for p in A), max(p.y for p in A)))) for _ in range(90)]
    na, nb = len(A), len(B)
    V, _, F, _, _, FO = delaunay_2d_cdt(A + B + solto, [], [list(range(na)), list(range(na, na + nb))], 0, 1e-5)
    F = [t for t, o in zip(F, FO) if 0 in o and 1 in o]
    arestas = {(t[i], t[(i + 1) % 3]) for t in F for i in range(3)}
    fora = [(i, j) for i, j in arestas if (j, i) not in arestas]
    if not fora:
        return
    prox = {i: j for i, j in fora}
    ant = {j: i for i, j in fora}

    def no_corte(p):                      # o ponto está na beira livre do bloco?
        if p.x < .02 or p.y < .02:
            return False
        for a, b in zip(borda, borda[1:] + borda[:1]):
            a, b = Vector(a), Vector(b)
            t = max(0, min(1, (p - a).dot(b - a) / (b - a).length_squared))
            if (p - a - (b - a) * t).length < .012:
                return True
        return False
    mundo = lambda p, h: (p.x - 2.8, 2.8 - p.y, z + h)
    alto = {i: .055 if i in prox else .1 + R.uniform(-.02, .035) for t in F for i in t}
    for t in F:                           # planta espelhada em b: inverte a ordem
        m.faces("grama_chao", [mundo(V[i], alto[i]) for i in reversed(t)], [(0, 1, 2)], tom=R.uniform(.35, .65))
    pe = {}
    for i, j in fora:
        for k in (i, j):
            if k in pe:
                continue
            d = V[prox.get(k, k)] - V[ant.get(k, k)]
            n = Vector((d.y, -d.x)).normalized() if d.length > 1e-6 else Vector((0, 0))
            if no_corte(V[k]):
                q = max(0, onda((V[k].x - V[k].y) * 1.3, 3))
                pe[k] = [(V[k] + n * .05, .01), (V[k] + n * .055, -.09 - .34 * q)]
            else:
                pe[k] = [(V[k] + n * .02, .02), (V[k] + n * .03, -.01)]
        a, b = pe[i], pe[j]
        for (p, hp), (q, hq), (r, hr), (s, hs) in (((V[i], alto[i]), (V[j], alto[j]), b[0], a[0]), (a[0], b[0], b[1], a[1])):
            m.faces("grama_chao", [mundo(p, hp), mundo(q, hq), mundo(r, hr), mundo(s, hs)], [(0, 1, 2, 3)], tom=R.uniform(.25, .6))


def desmonte(m, Z, L):
    """Rocha bruta caída nos cantos dos degraus: (a, b, bancada, raio)."""
    for a, b, k, r in L:
        for q, dx, dy in ((r, 0, 0), (r * .55, r * .95, -r * .3), (r * .4, r * .1, -r * 1.05)):
            pedregulho(m, a - 2.8 + dx, 2.8 - b + dy, Z[k] - .04, q)


def pedreira_1():
    """Cava em degraus de rocha clara, guindaste de madeira com bloco suspenso, blocos cortados e trenó."""
    m = Malha(71)
    for n in ("quarry_rocha", "quarry_bloco"):
        _material_rocha(n)
    m.caixa("terra", (0, 0, -.02), (5.9, 5.9, .05), .02)
    # cava: três bancadas em L contra os lados do fundo, mais baixas nas pontas
    D = (.74, .52, .66)
    Z = alturas(D)
    for k, P in enumerate(BANCADAS):
        bancada(m, torto(P, m.r), Z[k], D[k], k)
    desmonte(m, Z, ((2.0, 1.75, 1, .3), (.95, 3.0, 2, .24)))
    with m.em(z=Z[3]):                  # o morro original: terra e capim por cima da rocha
        prisma_planta(m, "quarry_terra", MORRO, 0, .2, .04)
        prisma_planta(m, "grama_chao", [(a * 1.03, b * 1.03) for a, b in MORRO], .16, .36, .09)
        for a, b in ((.25, 1.7), (.3, .9), (1.2, .25), (1.7, .22), (.6, .35)):
            with m.em(a - 2.8, 2.8 - b, .35):
                capim(m, .5, 12)
        m.arbusto(-2.55, 1.2, .24, "folha_escura", z=.25)
        m.arbusto(-1.2, 2.55, .22, z=.25)
    for a, b, k, s, r in ((1.55, 3.1, 1, (.42, .5, .36), 14), (.75, 4.45, 1, (.62, .46, .36), -9), (2.95, .45, 1, (.46, .42, .34), -14)):
        bloco(m, a - 2.8, 2.8 - b, Z[k], s, r)   # blocos já soltos nas bancadas

    def nivel(x, y):
        return any(dentro(x + 2.8, 2.8 - y, P) for P in BANCADAS[:1])
    # guindaste no plano da tela, com o bloco sobre o canto direito, livre
    with m.em(.3, -.75, 0, 45):
        guindaste(m, 4.4, 2.95, 1.1, 1.95, .38, pe=1.08)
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
    m.meio_fio(5.9)
    return m


def anel(m, mat, x, y, z, r, e, n=22):
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        m.viga(mat, (x + r * math.cos(a), y, z + r * math.sin(a)), (x + r * math.cos(b), y, z + r * math.sin(b)), e, .5)


def roda_tracao(m, x, z, r, larg=.6):
    """Roda em que se anda por dentro: dois aros, travessas e raios, entre dois cavaletes."""
    v = "quarry_viga"
    for s in (-1, 1):
        y = s * larg / 2
        anel(m, v, x, y, z, r, .13)
        for i in range(4):
            a = math.pi * i / 4 + .2
            m.viga(v, (x - r * math.cos(a), y, z - r * math.sin(a)), (x + r * math.cos(a), y, z + r * math.sin(a)), .085)
        for q in (-1, 1):
            m.viga(v, (x + q * r * .62, y + s * .17, 0), (x, y + s * .17, z + .1), .13)
    n = 26
    for i in range(n):                   # piso da roda
        a = 2 * math.pi * i / n
        m.viga(v, (x + r * .97 * math.cos(a), -larg / 2, z + r * .97 * math.sin(a)), (x + r * .97 * math.cos(a), larg / 2, z + r * .97 * math.sin(a)), .1)
    m.viga(v, (x, -larg / 2 - .28, z), (x, larg / 2 + .28, z), .2)


def guindaste(m, alt, alcance, bl, zb, esp, roda=0, pe=1.25):
    """No plano XZ: mastro sobre base clara de pedra de lado pe, lança dupla para +X e bloco suspenso."""
    v = "quarry_viga"
    m.caixa("quarry_bloco", (0, 0, 0), (pe, pe, .3), .05, .7)
    m.caixa("quarry_bloco", (0, 0, .28), (pe - .33, pe - .33, .28), .05, .9)
    m.caixa(v, (0, 0, .5), (esp, esp, alt - .5), .04)
    for z in (.56, alt - 1.75, alt - .66):
        m.caixa("quarry_ferro", (0, 0, z), (esp + .07, esp + .07, .11), .02)
    z0, z1 = alt - .55, alt + .15
    inc, y0 = (z1 - z0) / alcance, esp / 2 + .08
    ca = -1.45                            # cauda da lança
    Z = lambda x: z0 + x * inc
    for y in (-y0, y0):
        m.viga(v, (ca, y, Z(ca)), (alcance + .24, y, Z(alcance + .24)), .32)
        m.viga(v, (0, y, alt - 2.1), (alcance * .56, y, Z(alcance * .56)), .19)
        m.viga(v, (0, y, alt - 1.55), (ca * .7, y, Z(ca * .7)), .17)
    for x in (ca + .12, -.45, alcance * .56, alcance + .1):
        m.caixa(v, (x, 0, Z(x) - .07), (.14, 2 * y0 + .1, .14), .02)
    m.caixa(v, (0, 0, alt - .05), (esp * .8, esp * .8, .62), .04)
    topo = alt + .5
    m.viga("quarry_corda", (0, 0, topo), (alcance, 0, z1 + .08), .09)
    m.viga("quarry_corda", (0, 0, topo), (ca + .12, 0, Z(ca + .12) + .1), .08)
    if roda:                              # corda da roda até a cauda da lança
        roda_tracao(m, ca - .15, roda + .22, roda)
        semente = m.r.getstate()          # o tambor não muda o sorteio do cascalho
        xr, zr, yt = ca - .15, roda + .22, -.80
        disco = lambda r: [(xr + r * math.cos(math.pi * k / 10), zr + r * math.sin(math.pi * k / 10)) for k in range(20)]
        m.prisma(v, disco(.13), yt - .30, -.5)
        for y in (yt - .24, yt + .24):    # abas do tambor
            m.prisma("madeira_clara", disco(.33), y - .035, y + .035, tom=.4)
        for k in range(5):                # voltas da corda
            m.prisma("quarry_corda", disco(.27 if k % 2 else .285), yt - .205 + k * .082, yt - .123 + k * .082, tom=.2 + .6 * (k % 2))
        m.viga("quarry_corda", (xr + .25, yt, zr), (ca + .1, -y0, Z(ca + .1) - .1), .09)
        m.r.setstate(semente)
        m.r.random()                      # o tom que a corda antiga sorteava
    else:                                 # contrapeso: caixa com pedras, pendurada na lança por hastes à vista
        x, zc = ca + .2, Z(ca + .2)
        zt = zc - .6 - .12 * alt                  # borda da caixa: folga bem abaixo da lança
        for y in (-y0, y0):
            for q in (-.3, .3):
                m.viga(v, (x + q * .35, y, zc - .05), (x + q, y * .93, zt - .3), .1)
        m.caixa(v, (x, 0, zt - .6), (.84, .76, .6), .03)
        for q in (-.3, .3):
            m.caixa("quarry_ferro", (x + q, 0, zt - .61), (.08, .8, .62), .01)
        for i in range(6):
            pedregulho(m, x + m.r.uniform(-.24, .24), m.r.uniform(-.2, .2), zt - .1, .2)
    # roldana, corda e bloco
    anel(m, "quarry_ferro", alcance, 0, z1 - .16, .23, .1, 14)
    m.caixa("quarry_ferro", (alcance, 0, z1 - .22), (.12, .36, .12), .02)
    tb = zb + bl * .82
    m.viga("quarry_corda", (alcance, 0, tb + .55), (alcance, 0, z1 - .2), .15)
    m.bola("quarry_ferro", (alcance, 0, tb + .55), .14, 8)
    with m.em(alcance, 0, zb, -30):
        m.caixa("quarry_bloco", (0, 0, 0), (bl, bl * .86, bl * .82), .06, .75)
        for x in (-.3 * bl, .3 * bl):
            m.caixa("quarry_corda_escura", (x, 0, -.025), (.09, bl * .86 + .06, bl * .82 + .05), .01)
            for y in (-.4 * bl, .4 * bl):
                m.viga("quarry_corda", (x, y, bl * .82), (0, 0, bl * .82 + .55), .06)


BANCADAS_2 = [
    [(0, 0), (3.9, 0), (3.85, 1.0), (2.8, 1.04), (2.75, 2.2), (2.05, 2.24), (2.0, 3.6), (1.55, 3.64), (1.5, 4.85), (0, 4.9)],
    [(0, 0), (3.1, 0), (3.05, .74), (2.1, .78), (2.05, 1.62), (1.45, 1.66), (1.4, 3.8), (0, 3.85)],
    [(0, 0), (2.35, 0), (2.3, .68), (1.4, .72), (1.36, 1.3), (.95, 1.34), (.9, 2.85), (0, 2.9)],
    [(0, 0), (1.6, 0), (1.55, .6), (.72, .64), (.68, 1.85), (0, 1.9)],
]
BANCADAS_3 = [
    [(0, 0), (4.3, 0), (4.25, .98), (3.1, 1.02), (3.05, 2.0), (2.3, 2.04), (2.25, 3.0), (1.75, 3.04), (1.7, 4.4), (0, 4.45)],
    [(0, 0), (3.6, 0), (3.55, .8), (2.5, .84), (2.45, 1.55), (1.8, 1.59), (1.75, 2.6), (1.35, 2.64), (1.3, 3.7), (0, 3.75)],
    [(0, 0), (2.95, 0), (2.9, .72), (1.95, .76), (1.9, 1.25), (1.35, 1.29), (1.3, 2.05), (.98, 2.09), (.94, 3.0), (0, 3.05)],
    [(0, 0), (2.25, 0), (2.2, .64), (1.4, .68), (1.35, 1.0), (.8, 1.04), (.76, 2.25), (0, 2.3)],
    [(0, 0), (1.5, 0), (1.45, .52), (.62, .56), (.58, 1.45), (0, 1.5)],
]


def cava(m, bancadas, D, morro, soltos, caidas=(), verdes=(), soltas=()):
    """Chão, bancadas de alturas D, morro no alto, blocos soltos (a, b, bancada, tamanho, giro), rocha caída e verde (bancada, contorno): relva em placa ou, em soltas, capa que escorre pela borda do bloco."""
    Z = alturas(D)
    for n in ("quarry_rocha", "quarry_bloco"):
        _material_rocha(n)
    m.caixa("terra", (0, 0, -.02), (5.9, 5.9, .05), .02)
    cortes = []
    for k, P in enumerate(bancadas):
        cortes.append(torto(P, m.r))
        bancada(m, cortes[k], Z[k], D[k], k)
    desmonte(m, Z, caidas)
    for k, P in verdes:
        relva(m, P, Z[k])
    for k, P in soltas:
        capa(m, P, cortes[k - 1], Z[k])
    ka, kb = morro
    M = [(a * ka, b * kb) for a, b in MORRO]
    with m.em(z=Z[-1]):
        prisma_planta(m, "quarry_terra", M, 0, .2, .04)
        prisma_planta(m, "grama_chao", [(a * 1.03, b * 1.03) for a, b in M], .16, .36, .07)
        for a, b in ((.25, 1.7), (.3, .9), (1.2, .25), (.5, .35)):
            with m.em(a * ka - 2.8, 2.8 - b * kb, .35):
                capim(m, .4, 10)
        m.arbusto(.3 * ka - 2.8, 2.8 - 1.5 * kb, .22, "folha_escura", z=.25)
    for a, b, k, s, r in soltos:
        bloco(m, a - 2.8, 2.8 - b, Z[k], s, r)


def no_chao(m, P, evitar, n=46):
    """Cascalho, pedras e capim no piso livre."""
    livre = lambda x, y: not dentro(x + 2.8, 2.8 - y, P) and not evitar(x, y)
    for _ in range(n):
        x, y = m.r.uniform(-2.6, 2.6), m.r.uniform(-2.6, 2.5)
        if livre(x, y):
            pedregulho(m, x, y, -.02, m.r.uniform(.05, .13))
    capim(m, 5.4, 120, lambda x, y: abs(x) < 2.1 and abs(y) < 2.1 or not livre(x, y))


def escada(m, x, y, z0, d):
    """Escada de mão encostada na face de uma bancada em y, virada para -Y."""
    p = lambda t: (y - .42 + .42 * t, z0 + d * t)
    for q in (-.17, .17):
        m.viga("madeira_clara", (x + q, *p(0)), (x + q, *p(1.35)), .07)
    for i in range(6):
        t = (i + .6) / 6 * 1.3
        m.viga("madeira_clara", (x - .21, *p(t)), (x + .21, *p(t)), .055)


def treno(m, x, y, rot, s=1.):
    with m.em(x, y, 0, rot, s):
        for q in (-.32, .32):
            m.caixa("madeira", (0, q, 0), (1.5, .13, .15), .03)
        for q in (-.5, 0, .5):
            m.caixa("madeira_clara", (q, 0, .15), (.2, .86, .08), .02)
        m.caixa("quarry_bloco", (0, 0, .23), (.98, .66, .6), .05, .7)
        for q in (-.3, .3):
            m.viga("quarry_corda", (.72, q, .1), (1.2, 0, .04), .05)


def pedreira_2():
    """Cava com quatro degraus de rocha clara e guindaste mais alto, de contrapeso, com bloco maior suspenso."""
    m = Malha(72)
    D = (.84, .56, .76, .52)
    cava(m, BANCADAS_2, D, (.84, .74), ((1.78, 3.0, 1, (.42, .5, .36), 5), (.75, 4.35, 1, (.62, .5, .38), -4), (1.15, 3.35, 2, (.36, .5, .32), 6), (2.75, .36, 2, (.42, .4, .32), 14)),
         ((2.3, 1.75, 1, .3), (1.15, 2.7, 2, .24)),
         ((3, [(1.4, 0), (2.36, 0), (2.3, .3), (2.0, .52), (1.4, .56)]), (3, [(0, 1.75), (.6, 1.75), (.72, 2.3), (.5, 2.86), (0, 2.92)])))
    with m.em(.3, -.75, 0, 45):
        guindaste(m, 6.05, 2.95, 1.34, 2.3, .44)
    for x, y, z, s, r in ((-1.0, -2.1, 0, (.78, .62, .54), 4), (-.15, -2.15, 0, (.74, .6, .52), -5), (-.6, -2.12, .53, (.74, .56, .48), 7)):
        bloco(m, x, y, z, s, r)
    treno(m, 1.75, -1.5, 90)
    escada(m, .55, 1.72, 0, D[0])
    picareta(m, (.02, -2.70, .02), (.02, -2.23, 1.2), .1)    # cabo apoiado na aresta do bloco da frente
    no_chao(m, BANCADAS_2[0], lambda x, y: math.hypot(x - .3, y + .75) < .95)
    m.arbusto(1.6, 2.45, .24)
    m.arbusto(-2.5, -2.35, .2)
    m.meio_fio(5.9)
    return m


def pedreira_3():
    """Cava com cinco degraus altos, guindaste grande movido por roda de tração humana e bloco enorme suspenso."""
    m = Malha(73)
    D = (.94, .6, .84, .56, .62)
    cava(m, BANCADAS_3, D, (.82, .6), ((2.05, 2.6, 1, (.42, .5, .36), 5), (.8, 4.08, 1, (.7, .46, .4), -4), (3.25, .38, 2, (.46, .4, .34), 14)),
         ((2.65, 1.45, 1, .34), (1.5, 2.2, 2, .26), (2.2, 1.0, 2, .24)),
         soltas=((4, [(1.3, 0), (2.5, 0), (2.5, .42), (2.2, .5), (1.9, .85), (1.3, .6)]), (4, [(0, 1.35), (.56, 1.35), (1.0, 1.7), (.95, 2.1), (.6, 2.55), (0, 2.55)]),
          (3, [(0, 2.2), (.6, 2.2), (1.2, 2.5), (1.2, 2.8), (.7, 3.3), (0, 3.3)]), (3, [(2.2, 0), (3.2, 0), (3.2, .45), (2.8, .6), (2.6, .98), (2.2, .6)]),
          (5, [(0, 0), (1.7, 0), (1.7, .45), (1.0, .8), (.8, 1.2), (.4, 1.7), (0, 1.7)])))
    with m.em(.3, -.75, 0, 45):
        guindaste(m, 7.2, 2.95, 1.55, 2.35, .52, roda=1.2)
    for x, y, z, s, r in ((1.0, -2.2, 0, (.74, .66, .54), 4), (1.82, -2.25, 0, (.74, .64, .52), -5), (1.42, -2.22, .53, (.74, .58, .48), 7)):
        bloco(m, x, y, z, s, r)
    treno(m, 2.15, -.75, 90, .9)
    escada(m, .85, 1.72, 0, D[0])
    no_chao(m, BANCADAS_3[0], lambda x, y: math.hypot(x - .3, y + .75) < .95 or abs(x - y - 1.05) < .8 and x < .3)
    m.arbusto(1.95, 2.45, .22)
    m.arbusto(-2.5, -2.3, .22)
    m.meio_fio(5.9)
    return m


PREDIOS = {"quarry-level-1": pedreira_1, "quarry-level-2": pedreira_2, "quarry-level-3": pedreira_3}
ESCALA = {k: 1.07 for k in PREDIOS}
