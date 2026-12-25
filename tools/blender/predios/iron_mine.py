"""Mina de ferro: morro pontudo de rocha escura, boca de mina com arco de madeira, trilho e vagonete de minério."""
import math

import bpy
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from castelo import Malha, Nos, capim, esc

COR = {
    "mina_rocha": (.112, .114, .122),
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


def morro(m, picos, frente, tunel, passo=.5, degrau=.8, ressalto=0, margem=0, platos=(), prumo=5.5):
    """Um morro só: malha irregular de facetas sobre a soma suave dos picos (x, y, altura, raio), sem passar do lote nem de y = frente e livre na entrada do túnel (x0, x1, y1). ressalto = 0 a 1, quanto a encosta vira degrau; margem = recuo da guia nos lados; platos = terraços planos (x, y, z, raio); prumo = inclinação do paredão."""
    R = m.r
    ang = [(R.uniform(0, 6.28), R.uniform(-1, 1)) for _ in range(3)]

    def altura(x, y):
        if tunel[0] < x < tunel[1] and y < tunel[2]:
            return 0
        s = 0
        for px, py, h, r in picos:
            a = math.atan2(y - py, x - px)
            q = r * (1 + sum(.075 * k * math.sin((i + 2) * a + f) for i, (f, k) in enumerate(ang)))
            s += max(0, h * (1 - (math.hypot(x - px, y - py) / q) ** 1.45)) ** 5
        z = s ** .2
        borda = min(LADO - margem - abs(x), LADO - margem - y, y - frente)      # paredão rente ao limite
        z = max(0, min(z, borda * prumo))
        if ressalto:                                          # degraus: parede a prumo e piso quase plano
            t = z / degrau + .18 * math.sin(1.7 * x + 1.1 * y)
            q = t - math.floor(t)
            z += ressalto * degrau * (min(1, max(0, (q - .45) / .4)) - q) * min(1, z)
        for px, py, pz, pr in platos:
            d = math.hypot(x - px, y - py) - pr
            if d < .4:
                k = min(1, max(0, d / .4))
                z = pz * (1 - k) + z * k
                if d > .01:
                    z = max(0, min(z, borda * 14))
        if ressalto:
            return z
        t = z / degrau                                        # patamares de rocha, meio apagados
        return z + degrau * .13 * math.sin(2 * math.pi * t + 1.3 * x) if z > .3 else z

    pts, n = [], round(2 * LADO / passo) + 1
    for i in range(n + 1):
        for j in range(n + 1):
            x = -LADO + (i + .5 * (j % 2)) * passo + R.uniform(-.3, .3) * passo
            y = -LADO + j * passo + R.uniform(-.3, .3) * passo
            x, y = max(-LADO, min(LADO, x)), max(-LADO, min(LADO, y))
            if all(math.hypot(x - p[0], y - p[1]) > passo * .6 for p in picos):
                pts.append((x, y))
    if margem:                                                # beira fechada: sem ela a malha acaba no ar
        k = [-LADO + i * passo * .7 for i in range(int(2 * LADO / passo / .7) + 1)] + [LADO]
        pts = [p for p in pts if max(abs(p[0]), abs(p[1])) < LADO - .06]
        pts += [(LADO, q) for q in k] + [(-LADO, q) for q in k] + [(q, LADO) for q in k[1:-1]] + [(q, -LADO) for q in k[1:-1]]
    for px, py, _, pr in platos:
        pts = [p for p in pts if math.hypot(p[0] - px, p[1] - py) > pr + .12]
        pts += [(px, py)] + [(px + pr * math.cos(a * math.pi / 5), py + pr * math.sin(a * math.pi / 5)) for a in range(10)]
    pts += [(p[0], p[1]) for p in picos]
    V, _, F, *_ = delaunay_2d_cdt([Vector(p) for p in pts], [], [], 0, 1e-5)
    calmo = lambda p: any(math.hypot(p[0] - q[0], p[1] - q[1]) < q[3] + .05 for q in platos)
    Z = [max(-.01, altura(*p) + (R.uniform(-.14, .14) if altura(*p) > .5 and not calmo(p) else 0)) for p in V]
    for f in F:
        if max(Z[i] for i in f) > .02:
            p = [Vector((*V[i], Z[i])) for i in f]
            c = sum(p, Vector()) / 3
            m.faces("mina_rocha", p, [(0, 1, 2)], tom=min(1, max(0, .5 + .3 * math.sin(c.z * 2.1 + c.x) + R.uniform(-.25, .25))))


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
    for s in (-1, 1):                        # paredes de prancha do túnel
        for i in range(max(2, round(h / .36))):
            q = h / max(2, round(h / .36))
            m.caixa("mina_escora", (s * (w / 2 + e * .5), prof / 2 + .22, i * q), (.12, prof, q - .02), .02)
    if telhado:                              # pranchas sobre o túnel
        n = max(3, round((prof + .1) / .22))
        for i in range(n):
            m.caixa("mina_escora", (m.r.uniform(-.05, .05), .3 + i * .22, h + e * .95), (w + (2 * e + m.r.uniform(.1, .4) if i < 3 else -.3), .2, .1), .02)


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


def terreno(m, w, n=60):
    """Chão de terra com meio-fio, cascalho escuro e lascas de minério no piso livre; capim só na beira."""
    m.caixa("mina_chao", (0, 0, -.02), (5.9, 5.9, .05), .02)
    m.meio_fio(5.9)
    capim(m, 5.3, 110, lambda x, y: max(abs(x), abs(y)) < 2.35)
    for _ in range(n):
        x, y = m.r.uniform(-2.6, 2.6), m.r.uniform(-2.6, -.4)
        if abs(x) > .75 and not (x < 0 and -2.75 < y < -1.4) and not (y > -1.2 and abs(x) < w / 2 + .5):
            pedra(m, x, y, 0, m.r.uniform(.05, .13), "mina_minerio" if m.r.random() < .25 else "mina_rocha")


def cercar(m, w, e, vb, prof, h, r):
    """Rochas que calçam a boca dos dois lados e por cima do túnel."""
    for s in (-1, 1):
        for dv, k, z in ((.5, 1., 0), (.85, 1.1, .5), (1.0, .9, 1.1)):
            pedra(m, s * (w / 2 + e + r * .6 + m.r.uniform(0, .1)), vb + dv, z * h / 2, r * k)
    for u in (-.36, .0, .36):
        pedra(m, u * (w + e), vb + prof * .9, h + e * .95, r * m.r.uniform(.75, 1.))


def roldana(m, x, y, z, r):
    """Roda de ferro e madeira no plano XZ, com raios e cubo."""
    n = 16
    P = [(x + r * math.cos(2 * math.pi * i / n), z + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    for a, b in zip(P, P[1:] + P[:1]):
        m.viga("mina_trilho", (a[0], y, a[1]), (b[0], y, b[1]), .15, .6)
    for i in range(3):
        a = math.pi * i / 3 + .3
        m.viga("mina_viga", (x - r * math.cos(a), y, z - r * math.sin(a)), (x + r * math.cos(a), y, z + r * math.sin(a)), .09)
    m.viga("mina_ferro", (x, y - .34, z), (x, y + .34, z), .13)


def poco(m, x, y, z, s=1.):
    """Boca de poço: estrado de pranchas com vão escuro no meio, assentado no terraço."""
    with m.em(x, y, z - .06, 0, s):
        for q in (-1, 1):
            m.caixa("mina_escora", (0, q * .43, 0), (1.12, .26, .16), .02)
            m.caixa("mina_escora", (q * .43, 0, 0), (.26, .62, .16), .02)
        m.caixa("mina_vao", (0, 0, 0), (.64, .64, .1), .005)


def torre_poco(m, x, y, z, h):
    """Torre de poço baixa: quatro pernas abertas, travessas e roldana grande no alto."""
    poco(m, x, y, z, .82)
    with m.em(x, y, z - .15):
        for sy in (-1, 1):
            for sx in (-1, 1):
                m.viga("mina_viga", (sx * .52, sy * .42, 0), (sx * .2, sy * .27, h), .16)
            for t in (.38, .72):
                a = .52 - .32 * t
                m.viga("mina_viga", (-a - .06, sy * (.42 - .15 * t), h * t), (a + .06, sy * (.42 - .15 * t), h * t), .11)
            m.caixa("mina_viga", (0, sy * .27, h - .04), (.7, .15, .17), .02)
        for sx in (-1, 1):
            m.viga("mina_viga", (sx * .4, -.36, h * .38), (sx * .4, .36, h * .38), .1)
        roldana(m, 0, 0, h + .12, .5)
        m.viga("mina_trilho", (-.04, 0, .1), (-.04, 0, h - .3), .06)


def sarilho(m, x, y, z):
    """Sarilho de mão sobre o poço: duas forquilhas, tambor com corda e manivela."""
    poco(m, x, y, z, .85)
    with m.em(x, y, z - .1):
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.viga("mina_viga", (sx * .55, sy * .36, 0), (sx * .55, -sy * .07, 1.12), .13)
        m.viga("mina_viga", (-.8, 0, .92), (.72, 0, .92), .2)
        m.caixa("mina_escora", (0, 0, .78), (.5, .3, .3), .06, .9)
        m.viga("mina_ferro", (-.8, 0, .92), (-.8, -.3, .72), .08)
        m.viga("mina_ferro", (-.76, -.3, .72), (-1.02, -.3, .72), .08)
        m.viga("mina_trilho", (0, 0, .1), (0, 0, .8), .06)


def mina(semente, picos, w, h, e, vb, vag, mt, lan, **rocha):
    """Morro com a boca na face -Y; trilho que sai da boca e curva para a esquerda, vagonete ao lado do vão e monte de minério à direita."""
    m = Malha(semente)
    _material_rocha()
    terreno(m, w)
    prof = 1.3
    with m.em(MX):
        cercar(m, w, e, vb, prof, h, .24 * h ** .5 + .06)
        with m.em(0, vb):
            boca(m, w, h, e, prof)
        r, yc = .95, -2.12                   # raio da curva e eixo do trecho junto à guia
        reto, arco = vb + .3 - (yc + r), r * math.pi / 2
        total = reto + arco + 2.72 + MX - r

        def ponto(s):
            if s < reto:
                return Vector((0, vb + .3 - s))
            if s < reto + arco:
                a = (s - reto) / r
                return Vector((-r + r * math.cos(a), yc + r - r * math.sin(a)))
            return Vector((-r - (s - reto - arco), yc))
        n = round(total / .27)
        trilho(m, [ponto(total * i / n) for i in range(n + 1)], .68)
        vagonete(m, -2.0, yc, 180, vag)
    morro(m, picos, vb + .3, (MX - w / 2 - .2, MX + w / 2 + .2, vb + .95), **rocha)
    monte(m, 2.1, -2.05, 0, *mt)
    lanterna(m, -2.45, vb + .1, lan)
    return m


MX = .1                  # eixo da boca


def mina_1():
    """Morro baixo de rocha escura com boca de mina de arco de madeira na face da frente, trilho e vagonete de minério cor de ferrugem."""
    return mina(271, ((.3, 1.05, 3.6, 2.7), (-1.75, .75, 2.1, 1.7)), 2.1, 1.75, .36, -.75, .85, (.5, .5, 26, .15), 1.25)


def mina_2():
    """Morro mais alto, com ombro à esquerda, boca larga e sarilho de mão num terraço à direita."""
    P = (1.62, .95, 2.35, .7)
    m = mina(272, ((.1, 1.3, 4.5, 2.5), (-.7, 1.4, 3.9, 2.0), (-1.85, .7, 3.2, 1.7), (1.75, 1.0, 3.0, 1.7)), 2.45, 2.2, .42, -.75, .9, (.55, .75, 36, .17), 1.4,
             margem=.1, platos=(P,))
    sarilho(m, *P[:3])
    return m


def mina_3():
    """Maciço largo de três cumes, com ressaltos em degrau, boca enorme e torre de poço com roldana num terraço à direita."""
    P = (1.6, .86, 2.9, .74)
    m = mina(273, ((-.5, 1.75, 6.2, 2.2), (-1.75, .6, 5.2, 1.7), (1.05, 1.85, 5.3, 1.9), (1.7, .8, 3.6, 1.6)), 2.6, 2.6, .46, -.75, .95, (.6, 1.0, 46, .18), 1.5,
             passo=.36, degrau=1.15, ressalto=.8, margem=.2, prumo=9.5,
             platos=(P, (-.6, .75, 4.35, .42), (1.9, 1.85, 3.3, .36)))
    torre_poco(m, *P[:3], 1.9)
    for x, y, r in ((2.4, .1, .3), (2.36, .72, .42), (2.42, 1.3, .27), (2.3, 1.85, .46), (2.45, 2.4, .26), (1.7, 2.42, .36)):
        pedra(m, x, y, 0, r, achata=1.05)      # rocha caída: quebra o pé do paredão
    return m


PREDIOS = {"iron_mine-level-1": mina_1, "iron_mine-level-2": mina_2, "iron_mine-level-3": mina_3}
ESCALA = {k: 1.05 for k in PREDIOS}
