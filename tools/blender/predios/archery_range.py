"""Campo de arqueiros: pista aberta com alvos redondos enormes, flechas cravadas e abrigo de tiro com couro verde-escuro."""
import math
from contextlib import contextmanager

from mathutils import Matrix, Vector

from castelo import Malha, capim

COR = {
    "archery_couro": (.022, .068, .030),
    "archery_couro_claro": (.040, .105, .045),
    "archery_costura": (.52, .40, .20),
    "archery_claro": (.90, .82, .63),
    "archery_escuro": (.035, .026, .022),
    "archery_mosca": (.50, .018, .012),
    "archery_palha": (.60, .37, .10),
    "archery_areia": (.44, .32, .175),
    "archery_pena": (.86, .80, .68),
    "archery_aco": (.42, .43, .45),
    "archery_arco": (.36, .15, .045),
}
TIPO = {"archery_areia": "terra", "archery_palha": "palha"}
VIRA = 36                 # graus que os alvos giram para a câmera


@contextmanager
def deitado(m, graus):
    """Gira em torno do X local; 90 leva o eixo Z para -Y."""
    antes = m.M
    m.M = antes @ Matrix.Rotation(math.radians(graus), 4, "X")
    yield m
    m.M = antes


def flecha(m, a, d, L=1., e=.05, ponta=False):
    """Flecha com a ponta em a e o corpo saindo na direção d; penas no fim."""
    a, d = Vector(a), Vector(d).normalized()
    b = a + d * L
    m.viga("madeira_clara", a, b, e, .8)
    u = d.orthogonal().normalized()
    f = L * .27
    for i in range(3):
        v = Matrix.Rotation(2 * math.pi * i / 3 + .5, 3, d) @ u
        w = d.cross(v) * .012
        q = [b - d * f, b - d * f * .75 + v * e * 2.6, b + d * .04 + v * e * 2.6, b - d * .03]
        cor = "archery_mosca" if i == 0 else "archery_pena"
        m.faces(cor, [p + w for p in q] + [p - w for p in q], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3)], tom=.8)
    if ponta:
        antes = m.M
        m.M = antes @ Matrix.Translation(a) @ (-d).to_track_quat("Z", "Y").to_matrix().to_4x4()
        m.cil("archery_aco", (0, 0, -.04), e * 2.6, 0, e * 6, 4, False)
        m.M = antes


def disco(m, r, flechas=(), incl=8):
    """Alvo com centro na origem, virado para -Y: fardo de palha trançada e quatro anéis."""
    with deitado(m, 90 - incl):
        m.cil("archery_palha", (0, 0, -.3), r * .97, r * 1.04, .17, 40)
        m.cil("archery_palha", (0, 0, -.13), r * 1.04, r * .97, .15, 40)
        for z in (-.22, -.07):
            m.cil("madeira", (0, 0, z), r * 1.05, r * 1.05, .035, 40, False)
        for i, (k, cor) in enumerate(((.96, "archery_claro"), (.75, "archery_escuro"), (.52, "archery_claro"), (.28, "archery_mosca"))):
            m.cil(cor, (0, 0, .02 + .018 * i), r * k, r * k, .018, 40, tom=.75)
        for x, y, dx, dy in flechas:         # x, y em raios; inclinação leve
            flecha(m, (x * r, y * r, .02), (dx, dy, 1), .55 + .32 * r, .035 + .016 * r)


def alvo(m, x, y, r, zc, flechas=(), rot=VIRA):
    """Alvo num cavalete de três pés."""
    with m.em(x, y, 0, rot):
        e = .1 + .05 * r
        topo = zc + r * 1.12
        for s in (-1, 1):
            m.viga("madeira", (s * r * .82, -.12, 0), (s * .1, .36, topo), e)
        m.viga("madeira", (0, .95, 0), (0, .36, topo - .06), e)
        zb = zc - r * 1.06                    # apoio sob o disco
        m.viga("madeira", (-r * .92, .02, zb - e / 2), (r * .92, .02, zb - e / 2), e * 1.1)
        for s in (-1, 1):
            m.viga("madeira", (s * r * .55, .3, zb - e / 2), (s * r * .55, -.3, zb - e / 2), e)
        with m.em(0, 0, zc):
            disco(m, r, flechas)


def portico(m, x, y, r, zc, flechas=(), rot=VIRA, xis=True):
    """Alvo gigante pendurado num pórtico de vigas com mãos-francesas."""
    with m.em(x, y, 0, rot):
        X, topo = r + .26, zc + r + .28
        for s in (-1, 1):
            m.caixa("bloco", (s * X, .1, 0), (.5, .5, .24), .05)
            m.caixa("madeira", (s * X, .1, .2), (.26, .26, topo - .1), .03)
            m.viga("madeira", (s * X, .1, zc * .55), (s * X, .85, .02), .17)
            m.viga("madeira", (s * X, .1, topo - .62), (s * (X - .55), .1, topo - .04), .14)
            m.viga("archery_costura", (s * r * .5, .06, topo), (s * r * .5, .02, zc + r * .82), .06)
        m.viga("madeira", (-X - .32, .1, topo), (X + .32, .1, topo), .24)
        zb = zc - r * 1.08
        m.viga("madeira", (-X, .1, zb - .09), (X, .1, zb - .09), .2)
        if xis:
            m.viga("madeira", (-X, .16, zb - .2), (X, .16, .45), .13)
            m.viga("madeira", (X, .2, zb - .2), (-X, .2, .45), .13)
        with m.em(0, 0, zc):
            disco(m, r, flechas, 4)


def anteparo(m, x0, x1, y, h):
    """Paliçada de tábuas atrás dos alvos, com topo desigual."""
    n = round((x1 - x0) / .27)
    for i in range(n):
        x = x0 + (i + .5) * (x1 - x0) / n
        a = h * m.r.uniform(.92, 1.06)
        w = (x1 - x0) / n - .025
        m.prisma("madeira", [(x - w / 2, 0), (x + w / 2, 0), (x + w / 2, a - .12), (x, a), (x - w / 2, a - .12)], y - .05, y + .05)
    for z in (h * .3, h * .72):
        m.viga("madeira_clara", (x0, y - .09, z), (x1, y - .09, z), .1)


def pista(m, x0, x1, y0, y1, raias):
    """Areia batida com raias marcadas a cal."""
    m.caixa("archery_areia", ((x0 + x1) / 2, (y0 + y1) / 2, 0), (x1 - x0, y1 - y0, .06), .02)
    for i in range(raias + 1):
        x = x0 + .06 + (x1 - x0 - .12) * i / raias
        m.caixa("archery_claro", (x, (y0 + y1) / 2, .03), (.075, y1 - y0 - .1, .045), .01, .7)
    m.caixa("archery_claro", ((x0 + x1) / 2, y0 + .5, .03), (x1 - x0 - .1, .1, .046), .01, .7)


def couro(m, w, p0, p1, n):
    """Água de couro cru costurado; p0 = (y, z) do beiral e p1 = (y, z) do alto."""
    k = 12
    def p(u, v, o=0):
        barriga = .10 * math.sin(math.pi * v) + .05 * abs(math.sin(math.pi * u * n)) * (1 - v)
        return (-w / 2 + u * w, p0[0] + (p1[0] - p0[0]) * v, p0[1] + (p1[1] - p0[1]) * v - barriga + o)
    s = 8
    for i in range(n):
        V = [p((i + a / s) / n, j / k) for j in range(k + 1) for a in range(s + 1)]
        q = s + 1
        F = [(j * q + a, j * q + a + 1, (j + 1) * q + a + 1, (j + 1) * q + a) for j in range(k) for a in range(s)]
        if p1[0] < p0[0]:
            F = [tuple(reversed(f)) for f in F]
        m.faces("archery_couro_claro" if i % 2 else "archery_couro", V, F, tom=m.r.uniform(.35, .75))
        V2 = [(a, b, c - .05) for a, b, c in V]
        m.faces("archery_escuro", V2, [tuple(reversed(f)) for f in F])
        # franja: pontas do couro abaixo do beiral
        a, b = Vector(p(i / n, 0)), Vector(p((i + 1) / n, 0))
        c = (a + b) / 2
        m.faces("archery_couro", [a, b, b - Vector((0, 0, .14)), c - Vector((0, 0, .34)), a - Vector((0, 0, .14))], [(4, 3, 2, 1, 0)], tom=.6)
    for i in range(n + 1):
        for j in range(k):
            m.viga("archery_costura" if 0 < i < n else "archery_couro_claro", p(i / n, j / k, .015), p(i / n, (j + 1) / k, .015), .04 if 0 < i < n else .08)


def abrigo(m, w, d, piso, h, rh, n=4):
    """Abrigo de tiro aberto sobre estrado; cumeeira em X. piso = altura do estrado."""
    if piso > .3:
        for x in (-w / 2 + .12, 0, w / 2 - .12):
            for y in (-d / 2 + .12, d / 2 - .12):
                m.caixa("madeira", (x, y, 0), (.2, .2, piso), .02)
        m.caixa("tabua", (0, 0, .05), (w - .3, d - .3, piso - .1), .02)
        for q in (-1, 1):
            m.viga("madeira", (q * (w / 2 - .12), -d / 2 + .1, .1), (0, -d / 2 + .1, piso - .1), .11)
            m.viga("madeira", (w / 2 - .1, q * (d / 2 - .12), .1), (w / 2 - .1, 0, piso - .1), .11)
    t = max(4, round(w / .3))
    for i in range(t):
        m.caixa("madeira_clara", (-w / 2 + (i + .5) * w / t, 0, piso - .1), (w / t - .02, d, .12), .015)
    for x in (-w / 2 + .1, w / 2 - .1):
        for y in (-d / 2 + .1, d / 2 - .1):
            m.caixa("madeira", (x, y, piso), (.14, .14, h - .06), .02)
        m.viga("madeira", (x, 0, piso + h - .12), (x, 0, piso + h + rh - .06), .12)
        m.viga("madeira", (x, -d / 2, piso + h - .12), (x, d / 2, piso + h - .12), .12)
    zc, zb, o = piso + h + rh, piso + h - .1, .28
    couro(m, w + .3, (-d / 2 - o, zb), (0, zc), n)
    couro(m, w + .3, (d / 2 + o, zb), (0, zc), n)
    m.viga("madeira", (-w / 2 - .3, 0, zc + .05), (w / 2 + .3, 0, zc + .05), .13)


def corrimao(m, a, b, z, h=.42):
    a, b = Vector((*a, z)), Vector((*b, z))
    n = max(1, round((b - a).length / .6))
    for i in range(n + 1):
        p = a.lerp(b, i / n)
        m.caixa("madeira", tuple(p), (.09, .09, h), .015)
    m.viga("madeira_clara", a + Vector((0, 0, h)), b + Vector((0, 0, h)), .09)


def aljava(m, x, y, z=0, e=1.):
    """Barrica de flechas em pé."""
    with m.em(x, y, z, 0, e):
        m.cil("archery_couro_claro", (0, 0, 0), .17, .2, .5, 12)
        m.cil("archery_costura", (0, 0, .42), .21, .21, .05, 12, False)
        for i in range(7):
            a = i * .9
            flecha(m, (.1 * math.cos(a), .1 * math.sin(a), .1), (.16 * math.cos(a), .16 * math.sin(a), 1), .86, .035)


def arco(m, h, e=.25):
    """Arco armado com flecha no plano XZ, centro na empunhadura, flecha apontando para +X."""
    n = 22
    P = []
    for i in range(n + 1):
        t = 2 * i / n - 1
        a = abs(t)
        x = .06 * h - .34 * h * a ** 1.9 + (.09 * h * max(0, (a - .8) / .2) ** 2)
        P.append(Vector((x, 0, t * h / 2)))
    for i, (a, b) in enumerate(zip(P, P[1:])):
        k = 1 - .55 * abs((i + .5) / n * 2 - 1)
        m.viga("archery_arco", a, b + (b - a) * .12, e * k * 1.5, .75)
    m.viga("archery_couro", P[n // 2 - 2] + Vector((.0, 0, 0)), P[n // 2 + 2], e * 1.9)
    for q in (P[1], P[-2]):
        m.bola("ouro_pano", q, e * .55, 8)
    fim = Vector((-.52 * h, 0, 0))            # corda puxada
    m.viga("archery_claro", P[1], fim, .09, .8)
    m.viga("archery_claro", P[-2], fim, .09, .8)
    flecha(m, (.24 * h, -e * .6, 0), (-1, 0, 0), .80 * h, e * .46, True)


def chao(m, *zonas):
    m.caixa("grama_chao", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9)
    fora = lambda x, y: any(a - .1 < x < b + .1 and c - .1 < y < d + .1 for a, b, c, d in zonas)
    capim(m, 5.5, 200, fora)


def arqueiros_1():
    """Pista curta com um alvo grande e um menor, e abrigo baixo de couro verde-escuro."""
    m = Malha(701)
    chao(m, (-.75, 2.5, -2.6, 2.5), (-2.7, -1, -2.5, -.4))
    pista(m, -.75, 2.5, -2.6, 2.6, 2)
    anteparo(m, -1.0, 2.7, 2.68, 1.0)
    alvo(m, .1, 1.75, 1.15, 1.72, ((-.35, .3, -.12, .1), (.2, -.12, .1, .14), (.05, .55, .15, .05)))
    alvo(m, 1.95, 1.85, .68, 1.0, ((-.2, .25, -.1, .1), (.25, -.2, .15, .1)))
    with m.em(-1.8, -1.45, 0, 0):
        abrigo(m, 1.5, 1.7, .12, 1.2, .55, 3)
    aljava(m, -.55, -1.95, .06, 1.0)
    m.fardo(-2.2, .3, 0, 20)
    m.arbusto(-2.4, 1.4, .26)
    return m


def arqueiros_2():
    """Pista com três alvos grandes de alturas diferentes, e abrigo de couro sobre estrado."""
    m = Malha(702)
    chao(m, (-.75, 2.6, -2.6, 2.5), (-2.7, -.8, -2.6, .1))
    pista(m, -.75, 2.6, -2.6, 2.6, 3)
    anteparo(m, -2.2, 2.7, 2.68, 1.3)
    portico(m, -.9, 1.85, 1.2, 2.42, ((-.35, .3, -.12, .1), (.2, -.12, .1, .14), (.05, .55, .15, .05)))
    alvo(m, .95, 1.8, .85, 1.45, ((-.2, .25, -.1, .1), (-.3, -.35, -.1, .1)))
    alvo(m, 2.4, .65, .6, .92, ((.1, .25, -.1, .1),))
    with m.em(-1.8, -1.35, 0):
        abrigo(m, 1.75, 2.1, .6, 1.3, .65, 4)
        corrimao(m, (.8, -.95), (.8, .95), .6)
        with m.em(0, -1.05, 0):
            m.degraus(.8, 3, .17, .2, "madeira_clara")
    aljava(m, -.5, -1.7, .06, 1.05)
    m.arbusto(-2.5, 1.0, .26)
    return m


def arqueiros_3():
    """Pista com alvo gigante num pórtico, dois alvos menores separados à frente, plataforma de tiro alta com couro verde-escuro e um arco enorme."""
    m = Malha(703)
    chao(m, (-.75, 2.6, -2.6, 2.5), (-2.7, -.6, -2.6, .3))
    pista(m, -.75, 2.6, -2.6, 2.6, 3)
    anteparo(m, -2.2, 2.7, 2.68, 1.5)
    portico(m, -.75, 1.95, 1.42, 3.72, ((-.35, .3, -.12, .1), (.2, -.12, .1, .14), (.05, .55, .15, .05), (.5, .3, .05, .1)), xis=False)
    alvo(m, .4, 1.9, .92, 1.5, ((-.2, .25, -.1, .1), (-.25, -.4, -.1, .1), (.3, .35, .05, .15)))
    alvo(m, 2.35, 1.1, .66, 1.0, ((.1, .25, -.1, .1), (-.3, -.1, -.1, .1)))
    with m.em(-1.75, -1.3, 0):
        abrigo(m, 1.95, 2.2, 1.2, 1.35, .75, 4)
        corrimao(m, (.9, -1.0), (.9, 1.0), 1.2)
        with m.em(0, -1.1, 0):
            for s in (-1, 1):                # escada de mão
                m.viga("madeira", (s * .3, -.5, 0), (s * .3, -.04, 1.5), .09)
            for i in range(5):
                m.viga("madeira_clara", (-.34, -.43 + .073 * i, .22 + .24 * i), (.34, -.43 + .073 * i, .22 + .24 * i), .07)
        m.viga("madeira", (-.45, 0, 3.25), (-.45, 0, 4.6), .16)
        with m.em(-.52, -.24, 4.72, 45):
            arco(m, 2.35)
    aljava(m, -.45, -1.7, .06, 1.1)
    aljava(m, -.45, -2.15, .06, .95)
    return m


PREDIOS = {"archery_range-level-1": arqueiros_1, "archery_range-level-2": arqueiros_2, "archery_range-level-3": arqueiros_3}
ESCALA = {n: 1.02 for n in PREDIOS}
