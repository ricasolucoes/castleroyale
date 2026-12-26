"""Mina de ferro: penhasco de estratos inclinados com fendas e ferrugem, boca escorada escura, trilho e vagonete de minério."""
import math

import bpy
import numpy as np
from mathutils import Vector

from castelo import Malha, Nos, capim, esc
from predios.quarry import entulho, material_rocha_viva, rocha, ruido

COR = {
    "mina_rocha": (.112, .114, .122),
    "mina_viga": (.50, .27, .115),
    "mina_escora": (.105, .062, .035),
    "mina_minerio": (.105, .029, .013),
    "mina_metal": (.085, .092, .108),
    "mina_trilho": (.27, .235, .215),
    "mina_ferro": (.075, .072, .08),
    "mina_vao": (.004, .003, .003),
    "mina_chao": (.115, .075, .045),
    "mina_penha": (.15, .14, .13),
    "mina_lasca": (.15, .06, .035),
    "mina_lenho": (.135, .080, .045),
    "mina_lenho_claro": (.27, .175, .098),
}
TIPO = {"mina_viga": "madeira", "mina_escora": "madeira", "mina_chao": "terra", "mina_lenho": "madeira", "mina_lenho_claro": "madeira"}
LADO = 2.72              # meio lado útil do lote, por dentro do meio-fio


def _material_rocha():
    """Rocha opaca cinza-escura: um tom cheio por faceta e veios de ferro estreitos e irregulares, de borda firme."""
    if "mina_rocha" in bpy.data.materials:
        return
    mat = bpy.data.materials.new("mina_rocha")
    mat.use_nodes = True
    N, cor = Nos(mat), COR["mina_rocha"]
    pos = N.n("NewGeometry").outputs["Position"]
    tom = N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"]
    ruido = lambda e, d=3.: N.n("TexNoise", Vector=pos, Scale=e, Detail=d).outputs[0]
    c = N.mistura(tom, esc(cor, .72), esc(cor, 1.38))
    c = N.mistura(N.faixa(ruido(9.), .52, .7, 0, .22), c, esc(cor, .6))
    # veio: linha onde um ruído alongado cruza o valor médio; a espessura varia e some em trechos
    v = N.n("Mapping", i0=pos, Rotation=(.55, .5, 0.), Scale=(.55, .55, 1.25)).outputs[0]
    n = N.n("TexNoise", Vector=v, Scale=.62, Detail=2.5, Roughness=.62).outputs[0]
    dist = N.conta("ABSOLUTE", N.conta("SUBTRACT", n, .5))
    larg = N.faixa(ruido(1.1, 1.), .40, .62, .0, .0085)
    folga = N.conta("SUBTRACT", larg, dist)
    c = N.mistura(N.faixa(folga, -.006, -.003), c, (.062, .034, .027))     # borda escura do veio
    ferro = N.mistura(N.faixa(ruido(5.), .4, .6), (.155, .052, .024), (.235, .086, .036))
    c = N.mistura(N.faixa(folga, -.001, .001), c, ferro)
    ao = N.n("AmbientOcclusion", {"samples": 6}, Distance=.35).outputs["AO"]
    c = N.mistura(N.faixa(ao, .1, .7, .6, 0.), c, esc(cor, .25))
    alt = ruido(14., 5.)
    b = N.n("BsdfPrincipled", Base_Color=c, Roughness=.95, Specular_IOR_Level=.2, Normal=N.n("Bump", Strength=.35, Distance=.04, Height=alt).outputs[0])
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


def materiais():
    """Penhasco e lascas de minério; os nomes antigos ficam para as peças da Pesquisa."""
    material_rocha_viva("mina_penha", (.215, .198, .182), (.118, .108, .102), (.036, .032, .032), (.205, .062, .020), .95, poeira=(.20, .165, .13), verde=.8, base=(.05, .032, .02))
    material_rocha_viva("mina_lasca", (.23, .10, .055), (.115, .046, .026), (.040, .022, .018), (.26, .075, .02), .8, base=(.04, .02, .012))


def morro(m, s, picos, frente, tunel, **talhe):
    """Penhasco: soma dos picos (x, y, altura, raio, dureza) sobre uma grade, cortado a prumo em y = frente e nos lados do lote,
    e talhado por quarry.rocha. tunel = (x0, x1, y1, h), vão que fica livre."""
    n = 46
    e = 2 * LADO / n
    G = np.array([(-LADO + i * e, -LADO + j * e, 0.) for j in range(n + 1) for i in range(n + 1)])
    x, y = G[:, 0], G[:, 1]
    onda = ruido(G * .9 + s, s, 3) - .5
    z = np.zeros(len(G))
    for px, py, h, r, q in picos:
        d = np.hypot(x - px, y - py) / r * (1 + .55 * onda)
        z = np.maximum(z, h * (1 - np.clip(d, 0, 1) ** q))
    beira = np.minimum(np.minimum(LADO - .12 - np.abs(x), LADO - .12 - y), y - frente) + .30 * (ruido(G * 1.6, s + 4, 2) - .5)
    z = np.minimum(z, np.clip(beira, 0, 9) * 9)
    z = np.where(z > .12, z + .5 * onda, 0)
    cheio = z > .08
    k = lambda i, j: j * (n + 1) + i
    P = []
    # uma coluna por quadro cheio: o voxel une tudo num sólido só
    for j in range(n):
        for i in range(n):
            q = [k(i, j), k(i + 1, j), k(i + 1, j + 1), k(i, j + 1)]
            if sum(cheio[a] for a in q) < 3:
                continue
            f = .01
            c = [(x[a] + (f if b in (1, 2) else -f), y[a] + (f if b > 1 else -f)) for b, a in enumerate(q)]
            P.append(([(*p, -.12) for p in c] + [(*p, max(.1, float(z[a]))) for p, a in zip(c, q)],
                      [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]))
    x0, x1, y1, h = tunel
    livre = lambda V: (V[:, 0] > x0) & (V[:, 0] < x1) & (V[:, 1] < y1) & (V[:, 2] < h)
    a = dict(voxel=.055, cam=.40, mergulho=(.30, -.10), amp=.12, bloco=(.62, .62, .85), fenda=.085, rugas=.05)
    a.update(talhe)
    rocha(m, "mina_penha", P, s=s, livre=livre, **a)


def boca(m, w, h, e, prof):
    """Boca voltada para -Y em y = 0: quadros de escoras que entram no escuro, forro e lados de pranchas."""
    v, c = "mina_lenho", "mina_lenho_claro"
    m.caixa("mina_vao", (0, prof + .05, 0), (w + 2 * e, .06, h + e), .01)
    m.caixa("mina_vao", (0, prof / 2 + .1, h + e * .9), (w + 2.2 * e, prof, .05), .01)
    for s in (-1, 1):
        m.caixa("mina_vao", (s * (w / 2 + e * 1.1), prof / 2 + .1, 0), (.05, prof, h + e), .01)
        n = round(h / .24)
        for i in range(n):                       # pranchas dos lados, com folgas
            m.caixa("mina_escora", (s * (w / 2 + e * .85), prof / 2 + .1, i * h / n), (.06, prof, h / n - .03), .01, torto=.015)
    for i in range(5):                           # forro
        m.caixa("mina_escora", (0, .14 + i * .2, h + e * .72), (w + 2 * e, .17, .06), .01)
    for q, y in enumerate((0, prof * .42, prof * .8)):
        k = 1 - .06 * q
        cor = c if q == 0 else v if q == 1 else "mina_escora"
        for s in (-1, 1):                        # pés abertos embaixo
            m.viga(cor, (s * (w / 2 + e * .55 + .07), y, -.05), (s * (w / 2 + e * .40), y, h * k), e * k)
        m.caixa(cor, (0, y, h * k - .02), (w + 2 * e + (.34 if q == 0 else 0), e * 1.05, e * k), .035)
        if q == 0:
            d = w * .24
            for s in (-1, 1):                    # mãos-francesas, cintas e cunhas
                m.viga(v, (s * (w / 2 + .02), -.01, h - d * 1.15), (s * (w / 2 - d), -.01, h + .02), e * .55)
                m.caixa("mina_ferro", (s * (w / 2 + e * .43), 0, h - .15), (e + .05, e + .05, .07), .01)
                m.caixa("mina_ferro", (s * (w / 2 + e * .43), -e * .55, h + e * .3), (.07, .05, .07), .015)
                m.caixa("mina_lenho", (s * (w / 2 + e * .5), 0, h + e * .96), (.3, e, .07), .015)


def trilho(m, P, bitola=.62, e=.055):
    """Dormentes e dois trilhos ao longo dos pontos P; devolve função t -> (ponto, giro em graus)."""
    def tg(i):
        return (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
    for i, p in enumerate(P):
        d = tg(i)
        with m.em(p.x, p.y, .02, math.degrees(math.atan2(d.y, d.x))):
            m.caixa("mina_escora", (0, 0, 0), (.14, bitola + .42, .07), .02, torto=.09)
    for s in (-1, 1):
        L = [p + Vector((-tg(i).y, tg(i).x)) * s * bitola / 2 for i, p in enumerate(P)]
        for a, b in zip(L, L[1:]):
            u = (b - a).normalized() * .02
            m.viga("mina_trilho", (*(a - u), .12), (*(b + u), .12), e, .6)

    def em(t):
        x = t * (len(P) - 1)
        i = min(int(x), len(P) - 2)
        d = P[i + 1] - P[i]
        p = P[i] + d * (x - i)
        return p.x, p.y, math.degrees(math.atan2(d.y, d.x))
    return em


def monte(m, x, y, z, r, h, n, tam=.17):
    """Monte cônico de minério."""
    L = [(x, y, z, r * .55)]
    for i in range(n):
        a, t = m.r.uniform(0, 6.283), m.r.random() ** .6
        L.append((x + r * t * math.cos(a), y + r * t * math.sin(a), z + h * (1 - t) * .85, tam * m.r.uniform(.45, .85)))
    entulho(m, L, "mina_lasca")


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
        m.faces("mina_lenho", V, [(3, 2, 1, 0)] + [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)], tom=.35)
        for i in range(4):
            m.viga("mina_ferro", V[i], V[i + 4], .075)
            m.viga("mina_ferro", V[i + 4], V[(i + 1) % 4 + 4], .08)
            m.viga("mina_ferro", V[i], V[(i + 1) % 4], .06)
        for t in (-.33, .33):
            for sy in (-1, 1):
                m.viga("mina_ferro", (t * .72, sy * (b0 + .01), z0), (t, sy * (b1 + .01), z1), .05)
        L = [(0, 0, z1 - .22, .36), (-.3, 0, z1 - .2, .3), (.3, 0, z1 - .2, .3)]
        for i in range(30):
            u, v = m.r.uniform(-1, 1), m.r.uniform(-1, 1)
            L.append((u * .52, v * .36, z1 - .04 + .26 * (1 - max(abs(u), abs(v)) ** 1.5), m.r.uniform(.07, .13)))
        entulho(m, L, "mina_lasca")
        for q in (-1, 1):
            m.viga("mina_ferro", (q * .6, 0, .26), (q * .8, 0, .26), .1)


def lanterna(m, x, y, h=1.25):
    m.viga("mina_escora", (x, y, 0), (x, y, h), .12)
    m.viga("mina_escora", (x, y, h - .05), (x + .3, y, h - .05), .08)
    m.caixa("mina_ferro", (x + .27, y, h - .36), (.2, .2, .05), .01)
    m.caixa("vidro", (x + .27, y, h - .32), (.15, .15, .18), .01)
    m.caixa("mina_ferro", (x + .27, y, h - .15), (.22, .22, .06), .02)


def terreno(m, w, vb):
    """Chão de terra com lascas de rocha e de minério; capim só na beira."""
    m.caixa("mina_chao", (0, 0, -.02), (5.9, 5.9, .05), .02)
    m.meio_fio(5.9)
    capim(m, 5.4, 170, lambda x, y: max(abs(x), abs(y)) < 2.3)
    A, B = [], []
    for _ in range(130):
        x, y = m.r.uniform(-2.6, 2.6), m.r.uniform(-2.6, vb + .2)
        (B if m.r.random() < .35 else A).append((x, y, 0, m.r.uniform(.03, .08)))
    entulho(m, A, "mina_penha")
    entulho(m, B, "mina_lasca")


def roldana(m, x, y, z, r):
    """Roda de ferro no plano XZ, com raios e cubo."""
    n = 18
    P = [(x + r * math.cos(2 * math.pi * i / n), z + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    for a, b in zip(P, P[1:] + P[:1]):
        m.viga("mina_ferro", (a[0], y, a[1]), (b[0], y, b[1]), .075, .7)
    for i in range(3):
        a = math.pi * i / 3 + .3
        m.viga("mina_ferro", (x - r * math.cos(a), y, z - r * math.sin(a)), (x + r * math.cos(a), y, z + r * math.sin(a)), .04)
    m.viga("mina_ferro", (x, y - .26, z), (x, y + .26, z), .07)


def poco(m, x, y, z, s=1.):
    """Boca de poço: estrado de pranchas com vão escuro, sobre calços que descem até a rocha."""
    with m.em(x, y, z, 0, s):
        for a in (-1, 1):
            for b in (-1, 1):
                m.caixa("mina_lenho", (a * .5, b * .5, -.9), (.13, .13, .95), .02)
            m.caixa("mina_lenho", (0, a * .43, 0), (1.2, .28, .1), .02)
            m.caixa("mina_lenho", (a * .45, 0, 0), (.28, .62, .1), .02)
        m.caixa("mina_vao", (0, 0, 0), (.66, .66, .06), .005)


def torre_poco(m, x, y, z, h):
    """Cavalete do poço: quatro pernas abertas com travessas em X, roldana no alto e escora traseira."""
    poco(m, x, y, z, .95)
    v, c = "mina_lenho", "mina_lenho_claro"
    with m.em(x, y, z):
        pe = lambda sx, sy, t: (sx * (.52 - .32 * t), sy * (.46 - .24 * t), h * t)
        for sy in (-1, 1):
            for sx in (-1, 1):
                m.viga(c, pe(sx, sy, 0), pe(sx, sy, 1), .11)
            for t0, t1 in ((.05, .42), (.42, .78)):
                m.viga(v, pe(-1, sy, t0), pe(1, sy, t1), .06)
                m.viga(v, pe(1, sy, t0), pe(-1, sy, t1), .06)
                m.viga(v, pe(-1, sy, t1), pe(1, sy, t1), .08)
        for sx in (-1, 1):
            for t0, t1 in ((.05, .42), (.42, .78)):
                m.viga(v, pe(sx, -1, t0), pe(sx, 1, t1), .06)
                m.viga(v, pe(sx, -1, t1), pe(sx, 1, t1), .08)
        for sy in (-1, 1):
            m.caixa(c, (0, sy * .22, h - .03), (.72, .11, .12), .015)
        roldana(m, 0, 0, h + .18, .34)
        m.viga(c, (-1.15, 0, -.2), (-.16, 0, h * .9), .10)
        m.viga("mina_ferro", (.32, 0, .1), (.32, 0, h + .12), .03)
        m.viga("mina_ferro", (-.30, 0, h + .25), (-1.05, 0, .1), .03)


def sarilho(m, x, y, z):
    """Sarilho de mão sobre o poço, com telhadinho de pranchas."""
    poco(m, x, y, z, .95)
    v, c = "mina_lenho", "mina_lenho_claro"
    with m.em(x, y, z):
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.viga(v, (sx * .5, sy * .44, 0), (sx * .5, sy * .03, 1.42), .085)
            m.viga(v, (sx * .5, -.30, .55), (sx * .5, .30, .55), .07)
            for i in range(5):                   # duas águas de pranchas desiguais
                a = -.62 + i * .31
                m.viga(c, (a, sx * .56, 1.02 + m.r.uniform(-.03, .03)), (a, -sx * .02, 1.52), .15, m.r.random())
                m.viga(c, (a + .11, sx * .58, 1.0 + m.r.uniform(-.03, .03)), (a + .11, -sx * .02, 1.51), .13, m.r.random())
        m.viga(c, (-.72, 0, .68), (.72, 0, .68), .10)
        m.caixa("quarry_corda", (0, 0, .60), (.42, .19, .19), .05, .5)
        m.viga("mina_ferro", (-.72, 0, .68), (-.72, -.22, .52), .045)
        m.viga("mina_ferro", (-.72, -.22, .52), (-.94, -.22, .52), .045)
        m.viga("quarry_corda", (0, 0, .1), (0, 0, .6), .035)


def mina(semente, picos, w, h, e, vb, vag, mt, lan, **talhe):
    """Penhasco com a boca na face -Y; trilho que sai da boca e curva para a esquerda, vagonete e monte de minério à direita."""
    m = Malha(semente)
    materiais()
    terreno(m, w, vb)
    prof = 1.25
    morro(m, semente % 97, picos, vb + .12, (MX - w / 2 - e * .95, MX + w / 2 + e * .95, vb + 1.0, h + e * .8), **talhe)
    with m.em(MX):
        with m.em(0, vb):
            boca(m, w, h, e, prof)
        r, yc = .95, -2.12                   # raio da curva e eixo do trecho junto à beira
        reto, arco = vb + .7 - (yc + r), r * math.pi / 2
        total = reto + arco + 2.72 + MX - r

        def ponto(s):
            if s < reto:
                return Vector((0, vb + .7 - s))
            if s < reto + arco:
                a = (s - reto) / r
                return Vector((-r + r * math.cos(a), yc + r - r * math.sin(a)))
            return Vector((-r - (s - reto - arco), yc))
        n = round(total / .25)
        trilho(m, [ponto(total * i / n) for i in range(n + 1)], .56)
        vagonete(m, -2.0, yc, 180, vag)
    for s in (-1, 1):                        # rocha caída ao pé dos umbrais
        entulho(m, [(MX + s * (w / 2 + e * 1.6 + m.r.uniform(0, .5)), vb - m.r.uniform(-.02, .35), 0, m.r.uniform(.08, .2)) for _ in range(7)], "mina_penha")
    monte(m, 1.95, -1.85, 0, *mt)
    for k in range(4):                       # escoras de reserva
        m.viga("mina_lenho_claro", (1.0 + k * .02, -2.35 - .13 * (k % 3), .05 + .11 * (k == 3)), (2.2 + k * .03, -2.45 - .13 * (k % 3), .05 + .11 * (k == 3)), .10)
    lanterna(m, -2.45, vb - .1, lan)
    return m


MX = .1                  # eixo da boca


def mina_1():
    """Afloramento baixo de estratos inclinados, boca escorada escura, trilho e vagonete de minério cor de ferrugem."""
    return mina(271, ((.9, 1.3, 2.75, 2.7, 2.6), (-1.5, 1.2, 2.2, 1.7, 2.8), (.1, .3, 2.05, 1.7, 5.)), 1.35, 1.35, .20, -.55, .72, (.5, .42, 34, .15), 1.15)


def mina_2():
    """Penhasco mais alto com ombro à esquerda, boca escorada e sarilho coberto sobre o poço, à direita."""
    m = mina(272, ((-.4, 1.5, 4.3, 2.3, 2.2), (-1.7, .9, 3.2, 1.5, 3.), (.2, .4, 2.5, 1.9, 5.), (1.7, 1.0, 2.35, 1.35, 6.)), 1.55, 1.6, .22, -.65, .78, (.55, .6, 44, .16), 1.25)
    sarilho(m, 1.62, .75, 2.5)
    return m


def mina_3():
    """Maciço de três cumes com a boca escorada larga e a torre do poço com roldana num terraço à direita."""
    m = mina(273, ((-.6, 1.7, 5.5, 2.2, 2.0), (-1.8, .8, 4.2, 1.5, 2.8), (.6, 1.9, 4.5, 1.6, 2.6), (.2, .4, 2.9, 1.9, 5.), (1.75, .9, 2.55, 1.35, 6.)), 1.75, 1.85, .24, -.65, .84, (.6, .8, 54, .17), 1.35)
    torre_poco(m, 1.62, .55, 2.7, 2.1)
    return m


PREDIOS = {"iron_mine-level-1": mina_1, "iron_mine-level-2": mina_2, "iron_mine-level-3": mina_3}
ESCALA = {k: 1.05 for k in PREDIOS}
