"""Mina de ferro: morro pontudo de rocha escura, boca de mina com arco de madeira, trilho e vagonete de minério."""
import math

import bpy
from mathutils import Vector

from castelo import Malha, Nos, capim, esc

COR = {
    "mina_rocha": (.050, .043, .045),
    "mina_viga": (.50, .27, .115),
    "mina_escora": (.27, .135, .06),
    "mina_minerio": (.105, .029, .013),
    "mina_metal": (.085, .092, .108),
    "mina_trilho": (.30, .29, .29),
    "mina_ferro": (.075, .072, .08),
    "mina_vao": (.004, .003, .003),
    "mina_chao": (.15, .10, .06),
}
TIPO = {"mina_viga": "madeira", "mina_escora": "madeira", "mina_chao": "terra"}
MEIO = 3.93              # meia diagonal útil do lote: |u| + |v| <= MEIO


def _material_rocha():
    """Rocha bruta escura, com manchas de ferrugem e sem junta de alvenaria."""
    if "mina_rocha" in bpy.data.materials:
        return
    mat = bpy.data.materials.new("mina_rocha")
    mat.use_nodes = True
    N, cor = Nos(mat), COR["mina_rocha"]
    pos = N.n("NewGeometry").outputs["Position"]
    tom = N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"]
    ruido = lambda e, d=3.: N.n("TexNoise", Vector=pos, Scale=e, Detail=d).outputs[0]
    veio = N.n("TexNoise", Vector=N.n("Mapping", i0=pos, Rotation=(.5, .3, 0.), Scale=(.8, .8, 3.2)).outputs[0], Scale=1.1, Detail=4.).outputs[0]
    c = N.mistura(tom, esc(cor, .68), esc(cor, 1.4))
    c = N.mistura(N.faixa(ruido(7.), .5, .75, 0, .45), c, esc(cor, .5))
    c = N.mistura(N.faixa(veio, .57, .66, 0, .6), c, (.17, .042, .014))
    ao = N.n("AmbientOcclusion", {"samples": 6}, Distance=.45).outputs["AO"]
    c = N.mistura(N.faixa(ao, .15, .85, .72, 0.), c, (.02, .015, .014))
    alt = N.conta("ADD", N.conta("MULTIPLY", ruido(3.5, 4.), .9), N.conta("MULTIPLY", ruido(12., 5.), .4))
    b = N.n("BsdfPrincipled", Base_Color=c, Roughness=.88, Normal=N.n("Bump", Strength=.5, Distance=.06, Height=alt).outputs[0])
    N.n("OutputMaterial", i0=b.outputs[0])


def pedra(m, x, y, z, r, mat="mina_rocha", achata=.8):
    """Pedra facetada, meio enterrada. No minério, metade dos blocos é cinza-metálico e metade é ferrugem."""
    if mat == "mina_minerio" and int(abs(x * 977 + y * 613 + z * 331)) % 2:
        mat = "mina_metal"
    n, k, V, F = 6, 3, [], []
    for i in range(k + 1):
        t = math.pi * i / k
        for j in range(n):
            a = 2 * math.pi * (j + .5 * (i % 2)) / n
            q = r * (m.r.uniform(.75, 1.2) if 0 < i < k else 1)
            V.append((x + q * math.sin(t) * math.cos(a), y + q * math.sin(t) * math.sin(a), z + q * achata * math.cos(t) + r * achata * .4))
    for i in range(k):
        for j in range(n):
            l = (j + 1) % n
            F.append((i * n + j, (i + 1) * n + j, (i + 1) * n + l, i * n + l))
    m.faces(mat, V, F)


def alcance(cu, cv, a, vf, rmax):
    """Distância de (cu, cv) até a borda do lote, a frente v = vf ou rmax, na direção a."""
    c, s = math.cos(a), math.sin(a)
    r = rmax
    for su in (-1, 1):
        for sv in (-1, 1):
            d = su * c + sv * s
            if d > 1e-6:
                r = min(r, (MEIO - su * cu - sv * cv) / d)
    if s < -1e-6:
        r = min(r, (vf - cv) / s)
    return r


def pico(m, cu, cv, h, vf=-9, rmax=9, topo=(0, 0), n=15, k=7, q=.8):
    """Morro facetado: paredão na base, arestas irregulares e ponta fora do centro."""
    R = [alcance(cu, cv, 2 * math.pi * j / n, vf, rmax) for j in range(n)]
    ar = [m.r.uniform(-.10, .10) + (.06 if j % 2 else -.06) for j in range(n)]
    P = []
    for i in range(k):
        t = i / k
        f = t * q + (1 - q) * (1 - (1 - t) ** 3)
        L = []
        for j in range(n):
            a = 2 * math.pi * (j + (.0 if i == 0 else m.r.uniform(-.22, .22))) / n
            r = R[j] * (1 - t) ** .85 * (1 if i == 0 else 1 + ar[j] * math.sin(math.pi * t) + m.r.uniform(-.06, .06))
            z = -.05 if i == 0 else h * f * (1 + ar[j] * .55 * (1 - t) + m.r.uniform(-.05, .05))
            L.append(Vector((cu + topo[0] * t + r * math.cos(a), cv + topo[1] * t + r * math.sin(a), z)))
        P.append(L)
    p = Vector((cu + topo[0], cv + topo[1], h))
    for i in range(k):
        for j in range(n):
            l = (j + 1) % n
            if i == k - 1:
                m.faces("mina_rocha", [P[i][j], P[i][l], p], [(0, 1, 2)])
                continue
            a, b, c, d = P[i][j], P[i][l], P[i + 1][l], P[i + 1][j]
            t = m.r.random()
            for T in (((a, b, c), (a, c, d)) if (i + j) % 2 else ((a, b, d), (b, c, d))):
                m.faces("mina_rocha", list(T), [(0, 1, 2)], tom=min(1, max(0, t + m.r.uniform(-.2, .2))))


def penhasco(m, cu, cv, h, vf=-9, rmax=9, topo=(0, 0), n=10, k=5, cume=.42, gordo=.68):
    """Morro de planos largos: cada anel tem menos pontos que o de baixo e o cume é um bloco inclinado, sem dobras convergindo."""
    aneis = []
    for i in range(k + 1):
        t = i / k
        c = max(4, round(n * (1 - .6 * t)))
        fase = m.r.uniform(-.2, .2) + (i % 2) * .5
        L = []
        for j in range(c):
            a = 2 * math.pi * (j + fase + (m.r.uniform(-.16, .16) if i else 0)) / c
            r = alcance(cu, cv, a, vf, rmax)
            r = r * (1 - t) ** gordo * (m.r.uniform(.98, 1.12) if (i + j) % 2 else m.r.uniform(.84, .96)) if 0 < i < k else (r if i == 0 else cume * m.r.uniform(.8, 1.2))
            z = -.05 if i == 0 else h * t * (1 + m.r.uniform(-.07, .05)) if i < k else h * (1 - .055 * (1 + math.cos(a - .6)))
            L.append((a, Vector((cu + topo[0] * t + r * math.cos(a), cv + topo[1] * t + r * math.sin(a), z))))
        aneis.append(L)
    for A, B in zip(aneis, aneis[1:]):          # costura anéis com contagens diferentes, pelo ângulo
        na, nb, i, j = len(A), len(B), 0, 0
        ang = lambda L, q: L[q % len(L)][0] + 2 * math.pi * (q // len(L))
        j0 = min(range(-nb, nb), key=lambda q: abs(ang(B, q) - A[0][0]))
        while i < na or j < nb:
            a, b = A[i % na][1], B[(j0 + j) % nb][1]
            if j >= nb or (i < na and ang(A, i + 1) + ang(A, i) <= ang(B, j0 + j + 1) + ang(B, j0 + j)):
                m.faces("mina_rocha", [a, A[(i + 1) % na][1], b], [(0, 1, 2)])
                i += 1
            else:
                m.faces("mina_rocha", [a, B[(j0 + j + 1) % nb][1], b], [(0, 1, 2)])
                j += 1
    T = [p for _, p in aneis[-1]]
    m.faces("mina_rocha", T, [tuple(range(len(T)))], tom=.8)


def boca(m, w, h, e, prof, telhado=True):
    """Boca voltada para -Y em y=0: vão preto, arco grosso de madeira com mãos-francesas e túnel escorado para trás."""
    v = "mina_viga"
    m.caixa("mina_vao", (0, prof / 2 + .22, 0), (w + e, prof, h + .05), .01)
    for y, k in ((0, 1.), (prof * .62, .92)):
        for s in (-1, 1):                    # pés um pouco abertos
            m.viga(v if y == 0 else "mina_escora", (s * (w / 2 + e * .5 + .10), y, 0), (s * (w / 2 + e * .5 - .02), y, h * k + .02), e * k)
        m.caixa(v if y == 0 else "mina_escora", (0, y, h * k), (w + 2 * e + (.5 if y == 0 else .1), e * 1.12 * k, e * 1.1 * k), .05)
    c = min(w * .36, h * .3)
    for s in (-1, 1):                        # mãos-francesas: fecham o vão em arco
        m.viga(v, (s * (w / 2 + .05), .0, h - c * 1.1), (s * (w / 2 - c), .0, h + .06), e * .72)
        for z in (h * .3, h + e * .3):       # cintas de ferro
            m.caixa("mina_ferro", (s * (w / 2 + e * .5 + (.06 if z < h else .02)), -.01, z), (e + .07, e + (.07 if z < h else .2), .1), .015)
        m.caixa("mina_ferro", (s * (w / 2 + e * .5 + .1), 0, 0), (e + .2, e + .2, .14), .03)
    if telhado:                              # pranchas sobre o túnel
        n = max(3, round((prof + .1) / .22))
        for i in range(n):
            m.caixa("mina_escora", (m.r.uniform(-.05, .05), .3 + i * .22, h + e * .95), (w + (2 * e + m.r.uniform(.1, .4) if i < 3 else -.3), .2, .1), .02)


def bezier(P, n):
    a, b, c, d = map(Vector, P)
    return [a * (1 - t) ** 3 + b * 3 * t * (1 - t) ** 2 + c * 3 * t * t * (1 - t) + d * t ** 3 for t in (i / n for i in range(n + 1))]


def trilho(m, P, bitola=.62, e=.09):
    """Dormentes e dois trilhos ao longo dos pontos P; devolve função t -> (ponto, giro em graus)."""
    def tg(i):
        return (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
    for i, p in enumerate(P):
        d = tg(i)
        with m.em(p.x, p.y, .02, math.degrees(math.atan2(d.y, d.x))):
            m.caixa("mina_escora", (0, 0, 0), (.17, bitola + .5, .09), .02, torto=.06)
    for s in (-1, 1):
        L = [p + Vector((-tg(i).y, tg(i).x)) * s * bitola / 2 for i, p in enumerate(P)]
        for a, b in zip(L, L[1:]):
            u = (b - a).normalized() * .02
            m.viga("mina_trilho", (*(a - u), .15), (*(b + u), .15), e, .6)

    def em(t):
        x = t * (len(P) - 1)
        i = min(int(x), len(P) - 2)
        d = P[i + 1] - P[i]
        p = P[i] + d * (x - i)
        return p.x, p.y, math.degrees(math.atan2(d.y, d.x))
    return em


def monte(m, x, y, z, r, h, n, tam=.17):
    """Monte cônico de minério."""
    m.cil("mina_minerio", (x, y, z), r * .74, r * .1, h * .72, 9, tom=.25)
    for i in range(n):
        a, t = m.r.uniform(0, 6.283), m.r.random() ** .7
        pedra(m, x + r * t * math.cos(a), y + r * t * math.sin(a), z + h * (1 - t) * .88 - tam * .25, tam * m.r.uniform(.7, 1.25), "mina_minerio")


def vagonete(m, x, y, rot, s=1.):
    """Caçamba de tábuas com cintas de ferro sobre quatro rodas, cheia de minério; anda em X."""
    with m.em(x, y, .19, rot, s):
        for sx in (-.36, .36):
            for sy in (-1, 1):
                with m.em(sx, sy * .33, .17):
                    n = 12
                    V = [(.18 * math.cos(2 * math.pi * i / n), q * .05, .18 * math.sin(2 * math.pi * i / n)) for q in (-1, 1) for i in range(n)]
                    m.faces("mina_ferro", V, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)])
                    m.caixa("mina_trilho", (0, sy * .06, -.05), (.1, .04, .1), .02)
        m.caixa("mina_ferro", (0, 0, .2), (1.2, .5, .12), .03)
        z0, z1, a0, a1, b0, b1 = .3, .92, .5, .7, .36, .52     # caçamba mais larga em cima
        V = [(sx * a, sy * b, z) for a, b, z in ((a0, b0, z0), (a1, b1, z1)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        m.faces("mina_viga", V, [(3, 2, 1, 0)] + [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)], tom=.35)
        for i in range(4):
            m.viga("mina_ferro", V[i], V[i + 4], .11)
            m.viga("mina_ferro", V[i + 4], V[(i + 1) % 4 + 4], .12)
            m.viga("mina_ferro", V[i], V[(i + 1) % 4], .09)
        for t in (-.33, .33):
            for sy in (-1, 1):
                m.viga("mina_ferro", (t * .72, sy * (b0 + .01), z0), (t, sy * (b1 + .01), z1), .07)
        m.caixa("mina_minerio", (0, 0, z1 - .12), (1.26, .9, .1), .02, .3)
        m.bola("mina_metal", (0, 0, z1 - .04), (.52, .36, .34), 8, .3)
        for i in range(34):
            u, v = m.r.uniform(-1, 1), m.r.uniform(-1, 1)
            pedra(m, u * .55, v * .38, z1 - .08 + .42 * (1 - max(abs(u), abs(v)) ** 1.5), m.r.uniform(.13, .21), "mina_minerio")
        for q in (-1, 1):
            m.viga("mina_ferro", (q * .6, 0, .26), (q * .8, 0, .26), .1)


def lanterna(m, x, y, h=1.25):
    m.viga("mina_escora", (x, y, 0), (x, y, h), .12)
    m.viga("mina_escora", (x, y, h - .05), (x + .3, y, h - .05), .08)
    m.caixa("mina_ferro", (x + .27, y, h - .36), (.2, .2, .05), .01)
    m.caixa("vidro", (x + .27, y, h - .32), (.15, .15, .18), .01)
    m.caixa("mina_ferro", (x + .27, y, h - .15), (.22, .22, .06), .02)


def terreno(m, livre, n=60):
    """Chão de terra, cascalho escuro e lascas de minério no piso livre; capim só na beira."""
    m.caixa("mina_chao", (0, 0, -.02), (5.6, 5.6, .05), .02)
    capim(m, 5.4, 110, lambda x, y: max(abs(x), abs(y)) < 2.35)
    with m.em(rot=45):
        for _ in range(n):
            u, v = m.r.uniform(-3.4, 3.4), m.r.uniform(-3.4, .2)
            if abs(u) + abs(v) < 3.6 and livre(u, v):
                pedra(m, u, v, 0, m.r.uniform(.05, .13), "mina_minerio" if m.r.random() < .25 else "mina_rocha")


def cercar(m, w, e, vb, prof, h, r):
    """Rochas que calçam a boca dos dois lados e por cima do túnel."""
    for s in (-1, 1):
        for dv, k, z in ((.35, 1., 0), (.75, 1.15, .25), (.55, .8, .8), (.95, 1., 1.15)):
            pedra(m, s * (w / 2 + e + r * .55 + m.r.uniform(0, .12)), vb + dv, z * h / 2, r * k)
    for u in (-.36, .0, .36):
        pedra(m, u * (w + e), vb + prof * .85, h + e * .95, r * m.r.uniform(.75, 1.))


def mina_1():
    """Morro baixo e pontudo de rocha escura com boca de mina de arco de madeira, trilho e vagonete de minério cor de ferrugem."""
    m = Malha(271)
    _material_rocha()
    w, h, e, vb = 1.6, 1.8, .34, -.5
    terreno(m, lambda u, v: v < -.9)
    with m.em(rot=45):
        pico(m, .1, .95, 3.6, vf=vb + .35, rmax=2.75, topo=(.25, -.1))
        pico(m, -1.75, .6, 1.75, vf=-.3, rmax=1.35, n=11, k=5)
        pico(m, 1.85, .5, 1.35, vf=-.4, rmax=1.3, n=11, k=5)
        cercar(m, w, e, vb, 1.0, h, .4)
        with m.em(0, vb):
            boca(m, w, h, e, 1.0)
        em = trilho(m, bezier(((0, vb + .1), (0, -1.9), (-.35, -2.35), (-1.45, -2.35)), 12))
        x, y, r = em(.8)
        vagonete(m, x, y, r, .86)
        monte(m, 1.35, -1.75, 0, .5, .5, 26, .15)
        lanterna(m, 1.45, -.95)
    return m


def mina_2():
    """Morro de dois picos, mais alto, com boca larga, vagonete maior e monte de minério."""
    m = Malha(272)
    _material_rocha()
    w, h, e, vb = 1.95, 2.3, .4, -.55
    terreno(m, lambda u, v: v < -1.)
    with m.em(rot=45):
        penhasco(m, .35, 1.0, 4.95, vf=vb + .35, rmax=2.9, topo=(.35, .0), n=12, k=5)
        penhasco(m, 1.35, .95, 3.5, vf=vb + .6, rmax=1.6, topo=(.1, 0), n=9, k=3, cume=.5)
        penhasco(m, -1.7, .7, 3.2, vf=-.4, rmax=1.6, topo=(-.1, 0), n=9, k=3, cume=.38)
        penhasco(m, 2.2, .4, 1.9, vf=-.5, rmax=1.3, n=8, k=2, cume=.4)
        cercar(m, w, e, vb, 1.1, h, .48)
        with m.em(0, vb):
            boca(m, w, h, e, 1.1)
        em = trilho(m, bezier(((0, vb + .1), (.45, -1.5), (.35, -2.1), (-.6, -2.8)), 12), .68)
        x, y, r = em(.74)
        vagonete(m, x, y, r, .98)
        monte(m, 2.2, -.9, 0, .5, .75, 36, .17)
        lanterna(m, -2.15, -.95, 1.4)
    return m


def mina_3():
    """Montanha de três picos com boca enorme, vagonete grande e monte alto de minério."""
    m = Malha(273)
    _material_rocha()
    w, h, e, vb = 2.25, 2.75, .46, -.6
    terreno(m, lambda u, v: v < -1.1)
    with m.em(rot=45):
        penhasco(m, .3, 1.0, 6.45, vf=vb + .35, rmax=2.8, topo=(.35, .0), n=12, k=6, cume=.46)
        penhasco(m, 1.45, 1.0, 4.9, vf=vb + .6, rmax=1.6, topo=(.0, 0), n=9, k=4, cume=.5)
        penhasco(m, -1.75, .75, 4.7, vf=-.4, rmax=1.7, topo=(-.05, .1), n=9, k=4, cume=.44)
        penhasco(m, 2.2, .5, 3.4, vf=-.5, rmax=1.5, topo=(.05, 0), n=9, k=3, cume=.42)
        cercar(m, w, e, vb, 1.2, h, .54)
        with m.em(0, vb):
            boca(m, w, h, e, 1.2)
        em = trilho(m, bezier(((0, vb + .1), (.45, -1.5), (.35, -2.1), (-.6, -2.8)), 12), .72)
        x, y, r = em(.74)
        vagonete(m, x, y, r, 1.08)
        monte(m, 2.4, -.75, 0, .5, 1.0, 46, .18)
        lanterna(m, -2.35, -.95, 1.5)
    return m


PREDIOS = {"iron_mine-level-1": mina_1, "iron_mine-level-2": mina_2, "iron_mine-level-3": mina_3}
ESCALA = {k: 1.05 for k in PREDIOS}
