"""Oficina de cerco: catapulta de contrapeso com colher e pedra redonda num pátio de terra, e galpão aberto coberto de lona crua."""
import math

from mathutils import Matrix, Vector

from castelo import Malha, capim

COR = {
    "siege_lona": (.70, .53, .31),
    "siege_lona_costura": (.36, .235, .115),
    "siege_lona_avesso": (.22, .145, .075),
    "siege_viga": (.15, .066, .028),
    "siege_braco": (.50, .275, .115),
    "siege_corda": (.66, .50, .29),
    "siege_ferro": (.085, .085, .095),
    "siege_pedra": (.60, .585, .55),
    "siege_areia": (.36, .245, .125),
}
TIPO = {"siege_lona": "reboco", "siege_viga": "madeira", "siege_braco": "madeira", "siege_pedra": "bloco", "siege_areia": "terra"}
V = "siege_viga"


# ------------------------------------------------------------------ peças
def deitado(m, mat, a, b, r1, r2=None, n=20, tom=.5):
    """Cilindro entre dois pontos, com tampa nas duas pontas."""
    a, b, r2 = Vector(a), Vector(b), r1 if r2 is None else r2
    antes = m.M
    for p, q, ra, rb in ((a, b, r1, r2), (b, a, r2, r1)):
        m.M = antes @ Matrix.Translation(p) @ (q - p).to_track_quat("Z", "Y").to_matrix().to_4x4()
        m.cil(mat, (0, 0, 0), ra, rb, (q - p).length, n, tom=tom)
    m.M = antes


def roda(m, x, y, z, r, e=.2):
    """Roda maciça de pranchas com aro de ferro e cubo, no plano XZ."""
    deitado(m, "siege_ferro", (x, y - e / 2, z), (x, y + e / 2, z), r, n=28)
    deitado(m, "siege_braco", (x, y - e / 2 - .03, z), (x, y, z), r * .84, n=28, tom=.45)
    for q in (-.3, .3):
        m.caixa(V, (x + q * r, y - e / 2 - .045, z - r * .7), (.05, .03, r * 1.4), .008)
    m.caixa(V, (x, y - e / 2 - .06, z - .07), (r * 1.4, .05, .14), .015)
    deitado(m, "siege_ferro", (x, y - e / 2 - .16, z), (x, y, z), r * .24, n=14)


def pedra(m, x, y, z, r):
    m.bola("siege_pedra", (x, y, z + r), r, 18, m.r.uniform(.45, .8))


def pilha(m, x, y, r, n=3, rot=0):
    """Pirâmide de pedras redondas, em calços de madeira."""
    with m.em(x, y, 0, rot):
        for q in (-1, 1):
            m.caixa(V, (0, q * (n * r + .03), 0), (2 * n * r + .2, .1, .16), .02)
            m.caixa(V, (q * (n * r + .03), 0, 0), (.1, 2 * n * r + .2, .16), .02)
        for c in range(n):
            for i in range(n - c):
                for j in range(n - c):
                    pedra(m, (2 * i - n + c + 1) * r, (2 * j - n + c + 1) * r, .03 + c * r * 1.42, r)


def lona(m, p0, p1, p2, p3, barriga=.14, panos=4, aba=.22):
    """Água de lona: beiral p0-p1, alto p3-p2. Cede entre as vigas, com costuras e barra caída no beiral."""
    p0, p1, p2, p3 = map(Vector, (p0, p1, p2, p3))
    k, q = 6 * panos, 8
    n = (p1 - p0).cross(p3 - p0).normalized()

    def p(u, v, o=0.):
        funda = barriga * math.sin(math.pi * v) * (.45 + .55 * abs(math.sin(math.pi * u * panos)))
        return p0.lerp(p1, u).lerp(p3.lerp(p2, u), v) - n * (funda - o)
    P = [p(i / k, j / q) for j in range(q + 1) for i in range(k + 1)]
    F = [(j * (k + 1) + i, j * (k + 1) + i + 1, (j + 1) * (k + 1) + i + 1, (j + 1) * (k + 1) + i) for j in range(q) for i in range(k)]
    m.faces("siege_lona", P, F, tom=.6)
    m.faces("siege_lona_avesso", [v - n * .04 for v in P], [tuple(reversed(f)) for f in F])
    B = [p(i / k, 0) - Vector((0, 0, aba * (.72 + .28 * math.cos(2 * math.pi * panos * i / k)))) for i in range(k + 1)]
    T = [p(i / k, 0) for i in range(k + 1)]
    m.faces("siege_lona", B + T, [(i, i + 1, k + 2 + i, k + 1 + i) for i in range(k)], tom=.3)
    for i in range(panos + 1):                       # costura entre os panos
        for j in range(q):
            m.viga("siege_lona_costura", p(i / panos, j / q, .005), p(i / panos, (j + 1) / q, .005), .04 if 0 < i < panos else .06, .5)
    for i in range(k):
        m.viga("siege_lona_costura", p(i / k, 0, .005), p((i + 1) / k, 0, .005), .045, .5)


def poste(m, x, y, h, e=.17):
    m.caixa("bloco_escuro", (x, y, 0), (e + .16, e + .16, .14), .03)
    m.caixa(V, (x, y, .1), (e, e, h - .1), .025)


def telheiro(m, w, d, h, rh, panos=4, z=0, o=.26):
    """Cobertura de lona em duas águas, cumeeira em X, sobre seis postes."""
    for x in (-w / 2, 0, w / 2):
        for y in (-d / 2, d / 2):
            if z:
                m.caixa(V, (x, y, z), (.16, .16, h), .025)
            else:
                poste(m, x, y, h)
        m.viga(V, (x, -d / 2 - .1, z + h), (x, d / 2 + .1, z + h), .15)
        m.viga(V, (x, 0, z + h), (x, 0, z + h + rh), .13)
        for s in (-1, 1):
            m.viga(V, (x, s * (d / 2 + o), z + h - rh * o / (d / 2)), (x, 0, z + h + rh), .12)
    for s in (-1, 1):
        m.viga(V, (-w / 2 - .15, s * d / 2, z + h - .02), (w / 2 + .15, s * d / 2, z + h - .02), .15)
        for x in (-w / 2, w / 2):                    # mãos-francesas
            t = -1 if x > 0 else 1
            m.viga(V, (x, s * d / 2, z + h - .5), (x + t * .42, s * d / 2, z + h - .05), .1)
    g, ze, zc = .22, z + h - rh * o / (d / 2) + .2, z + h + rh + .16
    for s in (0, 180):
        with m.em(rot=s):
            lona(m, (-w / 2 - g, -d / 2 - o, ze), (w / 2 + g, -d / 2 - o, ze), (w / 2 + g, 0, zc), (-w / 2 - g, 0, zc), .06, panos)
    m.viga("siege_corda", (-w / 2 - g - .1, 0, zc + .02), (w / 2 + g + .1, 0, zc + .02), .11)
    for x in (-w / 2 - g - .08, w / 2 + g + .08):
        m.bola(V, (x, 0, zc + .02), .11, 10)


def bancada(m, x, y, rot=0, w=1.3):
    """Mesa de carpinteiro com viga sendo trabalhada e martelo."""
    with m.em(x, y, 0, rot):
        for a in (-1, 1):
            for b in (-1, 1):
                m.caixa(V, (a * (w / 2 - .1), b * .2, 0), (.11, .11, .62), .015)
        m.caixa("siege_braco", (0, 0, .6), (w, .58, .1), .02)
        m.caixa("madeira_clara", (-.05, .06, .7), (w * .8, .17, .15), .02)
        m.viga(V, (.1, -.2, .74), (.45, -.14, .74), .05)
        m.caixa("siege_ferro", (.45, -.14, .69), (.12, .22, .12), .015)


def viga_solta(m, x, y, z, L, rot=0, e=.2, cor="siege_braco"):
    with m.em(x, y, z, rot):
        m.caixa(cor, (0, 0, 0), (L, e, e), .025)


# ------------------------------------------------------------------ máquina
def catapulta(m, H=3.35, longo=4.3, curto=1.75, ang=42, peso=1.15, base=(-2.45, 2.2), xp=.55, larg=1.5, r=.62):
    """Ao longo de X, disparo para +X: dois cavaletes em A, braço diagonal com colher e pedra em -X, caixa de contrapeso em +X."""
    a = math.radians(ang)
    d, n = Vector((-math.cos(a), 0, math.sin(a))), Vector((math.sin(a), 0, math.cos(a)))
    o = Vector((xp, 0, H))
    x0, x1 = base
    zb = .42
    for s in (-1, 1):                                # chassi, rodas e cavaletes
        y = s * larg / 2
        m.caixa(V, ((x0 + x1) / 2, y, zb), (x1 - x0, .28, .3), .035)
        for x in (x0 + .5, x1 - .5):
            roda(m, x, y + s * .3 if s < 0 else y + .34, .46, .46)
        for q in (-1, 1):
            m.viga(V, (xp + q * 1.12, y, zb + .2), (xp + q * .08, y, H + .22), .24)
            m.caixa("siege_ferro", (xp + q * 1.1, y, zb + .02), (.34, .34, .32), .02)
        zt = zb + (H - zb) * .47
        m.viga("siege_braco", (xp - .66, y - .02, zt), (xp + .66, y - .02, zt), .17)
        m.caixa("siege_ferro", (xp, y, H - .22), (.44, .32, .42), .04)
    for x in (x0 + .12, xp, x1 - .12):
        m.caixa(V, (x, 0, zb + .03), (.24, larg, .22), .03)
    deitado(m, "siege_ferro", (xp, -larg / 2 - .3, H), (xp, larg / 2 + .3, H), .15, n=16)
    # guincho no chassi e corda que segura o braço
    xg = x0 + .5
    for s in (-1, 1):
        m.caixa(V, (xg, s * .5, zb + .28), (.24, .16, .5), .02)
    deitado(m, "siege_braco", (xg, -.62, zb + .62), (xg, .62, zb + .62), .13, n=14)
    deitado(m, "siege_corda", (xg, -.24, zb + .62), (xg, .24, zb + .62), .19, n=16)
    m.viga("siege_corda", (xg, 0, zb + .7), o + d * (longo * .60) - n * .1, .085)
    # braço: viga dupla que afina, com cintas
    m.viga("siege_braco", o - d * (curto + .15), o + d * (longo * .52), .42, .75)
    m.viga("siege_braco", o + d * (longo * .3), o + d * longo, .31, .75)
    for t in (-curto * .5, longo * .16, longo * .32, longo * .48):
        m.viga("siege_ferro" if t < longo * .3 else "siege_corda", o + d * t, o + d * (t + .17), .49)
    # colher: meia esfera funda com a pedra dentro
    n = Vector((-.10, 0, 1)).normalized()            # boca quase para cima: a pedra se apoia no fundo
    c = o + d * (longo + r * 1.12) + n * r * .25
    antes = m.M
    m.M = antes @ Matrix.Translation(c) @ n.to_track_quat("Z", "Y").to_matrix().to_4x4()
    k, R = 6, r * 1.52
    for q in range(k):
        b0, b1 = math.pi / 2 * q / k, math.pi / 2 * (q + 1) / k
        z0, z1 = -R * math.cos(b0), -R * math.cos(b1)
        m.cil(V, (0, 0, z0), max(.02, R * math.sin(b0)), R * math.sin(b1), z1 - z0, 24, False, .75)
    m.cil("escuro", (0, 0, -.1), R - .1, R - .1, .1, 24, True)
    for q in range(24):                              # beiço da colher
        t0, t1 = 2 * math.pi * q / 24, 2 * math.pi * (q + 1) / 24
        m.viga("siege_braco", (R * math.cos(t0), R * math.sin(t0), 0), (R * math.cos(t1), R * math.sin(t1), 0), .17, .9)
    m.M = antes
    m.bola("siege_pedra", c + n * r * .40, r, 40, .8)
    # contrapeso: caixa cintada cheia de pedra, pendurada no braço curto
    p = o - d * curto
    deitado(m, "siege_ferro", (p.x, -larg * .36, p.z), (p.x, larg * .36, p.z), .11, n=12)
    lx, ly, zt = peso, larg * .70, p.z - .52
    for s in (-1, 1):
        for q in (-1, 1):
            m.viga("siege_ferro", (p.x, s * ly * .44, p.z), (p.x + q * lx * .38, s * ly * .47, zt - .1), .1)
    m.caixa(V, (p.x, 0, zt - peso), (lx, ly, peso), .04, .9)
    for q in (-1, 1):
        m.caixa("siege_ferro", (p.x + q * lx * .33, 0, zt - peso - .02), (.13, ly + .07, peso + .04), .015)
    m.caixa("siege_ferro", (p.x, 0, zt - .14), (lx + .08, ly + .08, .13), .015)
    for i in range(7):
        m.bola("siege_pedra", (p.x + m.r.uniform(-.34, .34) * lx, m.r.uniform(-.34, .34) * ly, zt), .22, 9)


# ------------------------------------------------------------------ lote
def patio(m):
    m.caixa("siege_areia", (0, 0, -.02), (5.75, 5.75, .06), .02)
    m.meio_fio(5.9)


def pontas(m, a, b, h=.95, e=.2):
    """Paliçada de toras apontadas de a até b."""
    a, b = Vector((*a, 0)), Vector((*b, 0))
    n = round((b - a).length / (e * 1.12))
    for i in range(n + 1):
        p, q = a.lerp(b, i / n), h * m.r.uniform(.92, 1.08)
        m.cil("madeira", (p.x, p.y, 0), e / 2, e / 2, q, 8, tom=m.r.random())
        m.cil("madeira_clara", (p.x, p.y, q), e / 2, .012, e * 1.1, 8, tom=.6)
    s = (b - a).normalized().cross(Vector((0, 0, 1))) * e * .55
    s = s if s.x - s.y > 0 else -s
    m.viga(V, a + s + Vector((0, 0, h * .62)), b + s + Vector((0, 0, h * .62)), .09)


def oficina_1():
    """Catapulta pequena sobre rodas, telheiro baixo de lona crua e pedras empilhadas."""
    m = Malha(301)
    patio(m)
    with m.em(-.15, -1.0, 0, 0, .65):
        catapulta(m, 2.5, 3.3, 1.3, 36, .95, (-2.4, 2.0), .5, 1.45, .5)
    with m.em(1.0, 1.7):
        telheiro(m, 2.4, 1.5, 1.1, .55, 3)
        bancada(m, -.1, -.1)
    pilha(m, 2.05, -1.9, .27, 2)
    viga_solta(m, -1.6, 1.6, 0, 1.6, 84)
    viga_solta(m, -1.28, 1.6, 0, 1.5, 92)
    capim(m, 5.4, 90, lambda x, y: max(abs(x), abs(y)) < 2.3)
    m.arbusto(-2.4, 2.4, .24)
    return m


def oficina_2():
    """Catapulta maior, galpão de lona em duas águas sobre postes altos e paliçada ao fundo."""
    m = Malha(302)
    patio(m)
    with m.em(-.35, -1.0, 0, 0, .80):
        catapulta(m, 2.8, 3.8, 1.5, 38, 1.05, (-2.4, 2.1), .5, 1.45, .54)
    with m.em(1.0, 1.55):
        telheiro(m, 2.9, 1.9, 1.8, .9, 4)
        bancada(m, .3, -.35, 0, 1.6)
        for i in range(3):
            viga_solta(m, -.2, .55 + (i % 2) * .1, .02 + .2 * i, 2.2, 0, .19)
    pontas(m, (-2.7, 2.65), (-.75, 2.65))
    pontas(m, (-2.7, .3), (-2.7, 2.65))
    pilha(m, 2.02, -2.02, .3, 2)
    capim(m, 5.4, 70, lambda x, y: max(abs(x), abs(y)) < 2.3)
    return m


def oficina_3():
    """Catapulta enorme, oficina de dois andares com lona crua dupla, paliçada e munição empilhada."""
    m = Malha(303)
    patio(m)
    with m.em(-.32, -1.35):
        catapulta(m, 3.0, 3.6, 1.45, 37, 1.02, (-2.4, 1.85), r=.54)
    with m.em(1.08, 1.7):
        w, d, h = 2.6, 1.8, 2.1
        for x in (-w / 2, 0, w / 2):
            for y in (-d / 2, d / 2):
                poste(m, x, y, h, .2)
        m.caixa("tabua", (0, 0, h), (w + .5, d + .5, .16), .02)
        for y in (-d / 2 - .22, d / 2 + .22):
            m.viga(V, (-w / 2 - .25, y, h + .08), (w / 2 + .25, y, h + .08), .2)
        for x in (-w / 2 - .22, w / 2 + .22):
            m.viga(V, (x, -d / 2 - .25, h + .08), (x, d / 2 + .25, h + .08), .2)
        with m.em(0, 0, h + .16):
            m.caixa("tabua", (0, .1, 0), (w - .1, d - .2, .75), .02)
        telheiro(m, w, d, 1.73, .85, 4, h + .16)
        bancada(m, .3, -.4, 0, 1.7)
        m.caixa("tabua", (0, d / 2, .1), (w, .1, h - .1), .02)
    pontas(m, (-2.7, 2.65), (-.8, 2.65), 1.3)
    pontas(m, (-2.7, .3), (-2.7, 2.65), 1.3)
    pilha(m, 2.2, .0, .29, 2)
    capim(m, 5.4, 60, lambda x, y: max(abs(x), abs(y)) < 2.3)
    return m


PREDIOS = {"siege_workshop-level-1": oficina_1, "siege_workshop-level-2": oficina_2, "siege_workshop-level-3": oficina_3}
