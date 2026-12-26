"""Embaixada: casa de pedra de empenas em degraus, telhado íngreme de telha ameixa e fila de estandartes das casas aliadas."""
import math
from contextlib import contextmanager

from mathutils import Matrix, Vector
from mathutils.geometry import delaunay_2d_cdt

from castelo import Malha, capim, lajes

COR = {
    "embassy_telha": (.088, .042, .092),
    "embassy_telha_parda": (.105, .058, .070),
    "embassy_telha_fria": (.066, .048, .086),
    "embassy_cume": (.060, .032, .058),
    "embassy_pedra": (.58, .52, .43),
    "embassy_carmim": (.30, .012, .016),
    "embassy_ocre": (.70, .37, .048),
    "embassy_verde": (.022, .115, .048),
    "embassy_linho": (.72, .62, .45),
    "embassy_tinta": (.045, .022, .018),
    "embassy_reboco": (.66, .56, .41),
    "embassy_veneziana": (.070, .030, .062),
    "embassy_mastro": (.20, .11, .055),
}
TIPO = {"embassy_telha": "telha", "embassy_telha_parda": "telha", "embassy_telha_fria": "telha", "embassy_cume": "bloco",
        "embassy_pedra": "pedra", "embassy_mastro": "madeira",
        "embassy_reboco": "reboco"}
P = "embassy_pedra"


# ------------------------------------------------------------------ estandartes
def torre():
    """Torre ameada com porta em arco."""
    fora = [(-.30, -.46), (.30, -.46), (.30, -.34), (.22, -.34), (.22, .14), (.32, .14), (.32, .46), (.17, .46), (.17, .32), (.075, .32), (.075, .46),
            (-.075, .46), (-.075, .32), (-.17, .32), (-.17, .46), (-.32, .46), (-.32, .14), (-.22, .14), (-.22, -.34), (-.30, -.34)]
    porta = [(-.085, -.38), (.085, -.38)] + [(.085 * math.cos(a), -.16 + .085 * math.sin(a)) for a in (math.pi * i / 12 for i in range(13))]
    return [(fora, [porta])]


def estrela(n=6, r=.47, q=.52):
    return [([((r if i % 2 == 0 else r * q) * math.sin(math.pi * i / n), (r if i % 2 == 0 else r * q) * math.cos(math.pi * i / n)) for i in range(2 * n)], [])]


def chave():
    """Chave em pé, com argola e dois dentes."""
    c = lambda r, n=36: [(r * math.cos(2 * math.pi * i / n), .26 + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    return [(c(.21), [c(.105)]),
            ([(-.055, -.48), (.055, -.48), (.055, .065), (-.055, .065)], []),
            ([(.05, -.44), (.27, -.44), (.27, -.31), (.05, -.31)], []),
            ([(.05, -.23), (.21, -.23), (.21, -.11), (.05, -.11)], [])]


def asnas():
    """Duas asnas, uma sobre a outra."""
    return [([(-.40, z - .30), (0, z), (.40, z - .30), (.40, z - .12), (0, z + .18), (-.40, z - .12)], []) for z in (.22, -.14)]


CASAS = {   # pano, figura, desenho, barra de baixo
    "torre": ("embassy_carmim", "embassy_linho", torre, "cauda"),
    "chave": ("embassy_ocre", "embassy_tinta", chave, "ponta"),
    "estrela": ("embassy_verde", "embassy_linho", estrela, "ondas"),
    "asnas": ("embassy_linho", "embassy_carmim", asnas, "reta"),
}
BARRA = {
    "cauda": lambda u: 1 - .17 * (1 - abs(2 * u - 1)),
    "ponta": lambda u: 1 - .17 * abs(2 * u - 1),
    "ondas": lambda u: .94 + .06 * abs(math.sin(3 * math.pi * u)) ** .6,
    "reta": lambda u: .97,
}


def recorte(partes, esc, sup, passo=.035):
    """Malha de contorno exato de cada parte (polígono, furos), com pontos de dentro para acompanhar a dobra do pano."""
    V, F = [], []
    for fora, furos in partes:
        pts, arestas = [], []
        for anel in (fora, *furos):
            b = len(pts)
            longo = []
            for a, c in zip(anel, anel[1:] + anel[:1]):
                k = max(1, round(math.dist(a, c) * esc / passo))
                longo += [(a[0] + (c[0] - a[0]) * i / k, a[1] + (c[1] - a[1]) * i / k) for i in range(k)]
            pts += longo
            arestas += [(b + i, b + (i + 1) % len(longo)) for i in range(len(longo))]
        q = passo / esc
        n = int(.5 / q) + 1
        def dentro(x, y, anel):
            r = False
            for a, c in zip(anel, anel[1:] + anel[:1]):
                if (a[1] > y) != (c[1] > y) and x < (c[0] - a[0]) * (y - a[1]) / (c[1] - a[1]) + a[0]:
                    r = not r
            return r
        cheio = lambda x, y: dentro(x, y, fora) and not any(dentro(x, y, h) for h in furos)
        pts += [(i * q, j * q) for i in range(-n, n + 1) for j in range(-n, n + 1) if cheio(i * q, j * q)]
        vs, _, fs, *_ = delaunay_2d_cdt([Vector(p) for p in pts], arestas, [], 0, 1e-6)
        b = len(V)
        V += [sup(v.x * esc, v.y * esc) for v in vs]
        for f in fs:
            c = sum((vs[i] for i in f), Vector((0, 0))) / len(f)
            if cheio(c.x, c.y):
                F.append(tuple(b + i for i in f))
    return V, F


def estandarte(m, casa, w, h, vento=.06, fase=0.):
    """Pano pendurado de uma travessa em y = 0, topo em z = 0, de frente para -Y: franzido entre as argolas, dobras e barra pesada."""
    pano, tinta, desenho, barra = CASAS[casa]
    L = BARRA[barra]

    def sup(x, d, o=0.):
        """x a partir do meio, d para baixo a partir da travessa, o para a frente."""
        u, v = x / w + .5, d / h
        cai = min(1, v * 3.5)
        y = .040 * (.35 + .65 * cai) * math.sin(2 * math.pi * (2.4 * u + .22 * v + fase)) + .015 * cai * math.sin(2 * math.pi * (5.1 * u - .35 * v + 2 * fase))
        y += .035 * math.sin(math.pi * (1.3 * v + fase)) * v
        franzido = .022 * math.sin(math.pi * 5 * u) ** 2 * (1 - cai)
        return (x * (1 - .045 * math.sin(math.pi * min(1, v * 1.1))) + vento * v * v, y - vento * .6 * v * v - o, -d - franzido - .025)

    def grade(u0, u1, d0, d1, mat, o, nx, nz):
        V = []
        for j in range(nz + 1):
            for i in range(nx + 1):
                u = u0 + (u1 - u0) * i / nx
                t = h * L(u)
                a, b = (q if q >= 0 else t + q for q in (d0, d1))
                V.append(sup((u - .5) * w, a + (b - a) * j / nz, o))
        m.faces(mat, V, [(j * (nx + 1) + i, (j + 1) * (nx + 1) + i, (j + 1) * (nx + 1) + i + 1, j * (nx + 1) + i + 1) for j in range(nz) for i in range(nx)], tom=.5)
    D = -1e-9                                         # negativo conta a partir da barra
    grade(0, 1, 0, D, pano, 0, 72, 72)
    b = .045 / w
    for u0, u1 in ((0, b), (1 - b, 1)):
        grade(u0, u1, 0, D, tinta, .004, 3, 72)
    grade(b, 1 - b, 0, .035, tinta, .004, 72, 3)
    grade(b, 1 - b, -.055, D, tinta, .004, 72, 4)
    cz = h * .44
    V, F = recorte(desenho(), w * .92, lambda x, z: sup(x, cz - z, .006))
    m.faces(tinta, V, F, tom=.5)
    # travessa, argolas e pontas
    with m.em():
        antes = m.M
        m.M = antes @ Matrix.Translation((-w / 2 - .08, 0, .012)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
        m.cil("embassy_mastro", (0, 0, 0), .024, .024, w + .16, 12)
        m.M = antes
    for s in (-1, 1):
        m.bola("ouro", (s * (w / 2 + .09), 0, .012), .038, 14)
    for i in range(6):
        m.caixa("embassy_mastro", ((i / 5 - .5) * w * .94, 0, -.045), (.022, .062, .085), .008)


def mastro(m, x, y, casa, alt, w, h, giro=30, fase=0.):
    """Mastro fino de madeira em sapata de pedra, com ponteira dourada e o estandarte preso por cordas."""
    with m.em(x, y, 0, giro):
        m.caixa("bloco_escuro", (0, 0, -.03), (.46, .46, .13), .03)
        m.caixa("bloco", (0, 0, .10), (.30, .30, .16), .03)
        m.cil("embassy_mastro", (0, 0, .2), .044, .030, alt - .2, 14)
        m.cil("ferro", (0, 0, .26), .058, .056, .05, 14)
        m.cil("ouro", (0, 0, alt - .01), .045, .032, .05, 14)
        m.cil("ouro", (0, 0, alt + .03), .018, .050, .08, 14, False)
        m.cil("ouro", (0, 0, alt + .11), .050, .003, .20, 14, False)
        zt = alt - .20
        for s in (-1, 1):
            m.viga("embassy_mastro", (s * w * .40, -.15, zt + .015), (0, -.03, alt - .02), .014)
        m.viga("ferro", (0, 0, zt - .02), (0, -.16, zt - .01), .034)
        with m.em(0, -.15, zt):
            estandarte(m, casa, w, h, fase=fase)


def pendurado(m, casa, w, h, fase=0.):
    """Estandarte na parede (face -Y em y = 0), em dois ganchos de ferro."""
    for s in (-1, 1):
        m.caixa("ferro", (s * w * .36, -.075, -.02), (.028, .17, .035), .005)
    with m.em(0, -.14):
        estandarte(m, casa, w, h, .02, fase)


def escudo(m, w=.62, h=.76):
    """Escudo esquartelado com as cores das quatro casas; centro na origem, face -Y."""
    n = 26
    meia = lambda t: 1. if t < .36 else math.sqrt(max(0, 1 - ((t - .36) / .64) ** 1.9)) ** 1.1
    lado = lambda e: [(meia(i / n) * (w / 2 - e), h / 2 - e - (h - 2.3 * e) * i / n) for i in range(n + 1)]
    q = lado(0)
    m.prisma("ouro_pano", [(-x, z) for x, z in q[:-1]] + [(x, z) for x, z in reversed(q)], -.085, .02, tom=.6)
    q = lado(.05)
    meio = n * 9 // 20
    for s, i0, i1, cor in ((-1, 0, meio, "embassy_carmim"), (1, 0, meio, "embassy_ocre"), (-1, meio, n, "embassy_verde"), (1, meio, n, "embassy_linho")):
        b = q[i0:i1 + 1]
        V = [(s * x, -.092, z) for x, z in b] + [(0, -.115, z) for _, z in b]
        k = len(b)
        F = [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)]
        m.faces(cor, V, F if s < 0 else [tuple(reversed(f)) for f in F], tom=.5)
    m.caixa("ouro_pano", (0, -.108, q[-1][1] + .02), (.028, .03, q[0][1] - q[-1][1] - .02), .006)
    m.caixa("ouro_pano", (0, -.100, q[meio][1] - .014), (2 * q[meio][0], .03, .028), .006)


# ------------------------------------------------------------------ arquitetura
@contextmanager
def telha_mista(m):
    """Mistura três barros na mesma água: cada telha sorteia o seu."""
    original = m.faces

    def faces(mat, *a, **k):
        if mat == "embassy_telha":
            q = m.r.random()
            mat = "embassy_telha_parda" if q < .26 else "embassy_telha_fria" if q < .5 else mat
        return original(mat, *a, **k)
    m.faces = faces
    yield
    del m.faces


def empena(m, W, z, rh, y, t=.28, n=6):
    """Empena em degraus com capeamento; face externa em y, espessura para +Y."""
    e, p = rh / n, W / 2 / n
    for i in range(n + 1):
        hw = W / 2 - i * p + .10 if i < n else .19
        hh = e if i < n else e * .55
        m.caixa(P, (0, y + t / 2, z + i * e - .01), (2 * hw, t, hh + .01), .004)
        if i < n:
            for s in (-1, 1):
                a, b = W / 2 - (i + 1) * p + .10 if i < n - 1 else .19, hw + .045
                m.caixa("bloco", (s * (a + b) / 2, y + t / 2, z + (i + 1) * e - .005), (b - a, t + .10, .06), .018)
        else:
            m.caixa("bloco", (0, y + t / 2, z + i * e + hh - .005), (2 * hw + .08, t + .10, .07), .018)
    return z + rh + e * .55 + .08


def cunhais(m, W, D, z, h, quais):
    n = max(2, round(h / .25))
    for sx, sy in quais:
        for i in range(n):
            e, f = (.36, .24) if i % 2 else (.24, .36)
            m.caixa("bloco", (sx * (W / 2 - e / 2 + .03), sy * (D / 2 - f / 2 + .03), z + i * h / n), (e, f, h / n - .014), .022)


def sala(m, W, D, H, rh, n=6, t=.28, o=.2, quais=((-1, -1), (1, -1), (1, 1)), andar=None):
    """Corpo de pedra com cumeeira em Y, empenas em degraus nas pontas e beiral sobre cachorros de madeira. Devolve o topo da empena."""
    m.caixa("pedra_escura", (0, 0, 0), (W + .18, D + .18, .30), .05)
    m.caixa("bloco_escuro", (0, 0, .30), (W + .11, D + .11, .07), .025)
    m.caixa(P, (0, 0, 0), (W, D, H), .02)
    cunhais(m, W, D, .37, H - .37, quais)
    if andar:
        m.caixa("bloco", (0, 0, andar), (W + .09, D + .09, .09), .025)
    m.caixa("bloco", (0, -D / 2 + t / 2, H - .04), (W + .24, t + .14, .10), .025)
    m.caixa("bloco", (0, D / 2 - t / 2, H - .04), (W + .24, t + .14, .10), .025)
    k = rh / (W / 2)
    ze, zc = H - o * k + .05, H + rh + .05
    L = D / 2 - t + .01
    with m.em(rot=90), telha_mista(m):
        for s in (0, 180):
            with m.em(rot=s):
                m.telhas("embassy_telha", (-L, -W / 2 - o, ze), (L, -W / 2 - o, ze), (L, 0, zc), (-L, 0, zc), .17, .21, .034, solto=.016)
                q = max(3, round(2 * L / .34))
                for i in range(q):
                    m.caixa("madeira", (-L + (i + .5) * 2 * L / q, -W / 2 - .08, H - .02 - .16 * k), (.075, .20, .11), .015)
        m.cumeeira((-L, 0, zc + .035), (L, 0, zc + .035), "embassy_cume", .12)
    empena(m, W, H + .05, rh, D / 2 - t, t, n)
    return empena(m, W, H + .05, rh, -D / 2, t, n)


def portal(m, w=.72, h=1.25):
    """Porta de duas folhas em arco levemente apontado, com ferragens e duas ordens de aduelas."""
    n, pt = 16, .07
    m.prisma("tabua", m.arco(w, h, n, pt), -.02, .02)
    m.caixa("embassy_tinta", (0, -.026, 0), (.018, .02, h - .02), .002)
    for s in (-1, 1):
        for z in (.24, .62):
            m.caixa("ferro", (s * w * .27, -.03, h * z), (w * .42, .025, .05), .008)
        antes = m.M
        m.M = antes @ Matrix.Translation((s * .075, -.045, h * .46)) @ Matrix.Rotation(math.pi / 2, 4, "X")
        m.cil("ouro", (0, 0, 0), .032, .024, .03, 14)
        m.M = antes
    for r0, r1, prof in ((0, .07, .09), (.07, .21, .16)):
        A, Bq = m.arco(w + 2 * r0, h + r0, n, pt)[2:], m.arco(w + 2 * r1, h + r1, n, pt)[2:]
        for i in range(0, n, 2):
            m.prisma("bloco", [A[i], Bq[i], Bq[i + 1], Bq[i + 2], A[i + 2], A[i + 1]], -prof * m.r.uniform(.94, 1.06), .13)
        z1 = h - w / 2
        q = max(3, round(z1 / .24))
        for s in (-1, 1):
            for i in range(q):
                m.caixa("bloco", (s * (w / 2 + (r0 + r1) / 2), (.12 - prof) / 2, i * z1 / q), (r1 - r0, prof + .12 + m.r.uniform(-.006, .006), z1 / q - .008), .012)
    m.caixa("bloco", (0, -.12, h + .02), (.15, .20, .25), .025)


def janelao(m, w=.27, h=.72, n=2):
    """Janela de n lumes apontados, com verga e peitoril comuns."""
    p = w + .15
    for i in range(n):
        with m.em((i - (n - 1) / 2) * p):
            m.janela(w, h, ponta=.07)
    L = n * p + .16
    m.caixa("bloco", (0, -.05, h + .15), (L, .18, .075), .02)
    for s in (-1, 1):
        m.caixa("bloco", (s * (L / 2 - .04), -.05, h + .02), (.08, .16, .15), .02)
    m.caixa("bloco", (0, -.055, -.10), (L, .20, .085), .02)


def varanda(m, w, prof, h=.42):
    """Sacada de madeira sobre consoles de pedra; origem na parede, no nível do piso."""
    for s in (-1, 1):
        x = s * (w / 2 - .12)
        m.caixa("bloco", (x, -prof * .36, -.17), (.13, prof * .72, .13), .025)
        m.caixa("bloco", (x, -prof * .19, -.30), (.13, prof * .38, .14), .025)
    m.caixa("madeira", (0, -prof / 2, -.05), (w, prof, .08), .015)
    q = max(4, round(w / .14))
    for i in range(q + 1):
        x = -w / 2 + .05 + (w - .10) * i / q
        m.caixa("madeira", (x, -prof + .05, .03), (.04, .04, h - .05), .006)
    for s in (-1, 1):
        for i in range(3):
            m.caixa("madeira", (s * (w / 2 - .05), -prof + .05 + (i + 1) * prof / 4, .03), (.04, .04, h - .05), .006)
        m.caixa("madeira", (s * (w / 2 - .05), -prof + .05, .0), (.085, .085, h + .06), .012)
        m.caixa("madeira", (s * (w / 2 - .05), -prof / 2, h - .03), (.07, prof, .06), .012)
    m.caixa("madeira", (0, -prof + .05, h - .03), (w, .075, .06), .012)


def lanterna(m, x, z):
    m.caixa("ferro", (x, -.10, z + .20), (.03, .20, .03), .005)
    m.caixa("ferro", (x, -.17, z + .15), (.12, .12, .03), .01)
    m.caixa("luz", (x, -.17, z + .02), (.07, .07, .13), .01)
    m.caixa("ferro", (x, -.17, z), (.10, .10, .025), .008)


def chamine(m, x, y, z0, z1, s=.40):
    m.caixa(P, (x, y, z0), (s, s, z1 - z0), .02)
    m.caixa("bloco", (x, y, z1 - .02), (s + .12, s + .12, .09), .025)
    m.cil("embassy_cume", (x, y, z1 + .06), .10, .08, .20, 16)


def janela(m, w=.34, h=.5):
    """Janela de madeira com veneziana ameixa, verga e peitoril de pedra."""
    m.janela_q(w, h, veneziana="embassy_veneziana")
    m.caixa("bloco", (0, -.03, h + .045), (w + .50, .13, .11), .02)
    m.caixa("bloco", (0, -.06, -.12), (w + .30, .19, .075), .02)


def quadro(m, L, h, n, jan=()):
    """Enxaimel no plano y = 0 (face -Y): baldrames, montantes e escoras; jan = vãos com janela."""
    e = .11
    for z in (0, h - e):
        m.caixa("madeira", (0, -.025, z), (L + .05, .09, e), .012)
    p = (L - e) / n
    for i in range(n + 1):
        m.caixa("madeira", (-L / 2 + e / 2 + p * i, -.023, e - .02), (e, .085, h - 2 * e + .04), .012)
    for i in range(n):
        x = -L / 2 + e / 2 + p * (i + .5)
        if i in jan:
            with m.em(x, -.01, e + .06):
                m.janela_q(p - e - .06, h - 2 * e - .10, veneziana="madeira")
        else:
            s = 1 if i < n / 2 else -1
            m.viga("madeira", (x - s * (p - e) / 2, -.022, e), (x + s * (p - e) / 2, -.022, h - e), .075)


def lucarna(m, w, h, rh, prof):
    """Trapeira de enxaimel; face -Y na origem, corpo para +Y."""
    with m.em(0, prof / 2), telha_mista(m):
        with m.em(rot=90):
            m.casa(prof, w, h, rh, "embassy_reboco", "embassy_telha", .10, .07, tw=.13, th=.16, esp=.028, cume="embassy_cume")
    for s in (-1, 1):
        m.caixa("madeira", (s * (w / 2 - .035), -.02, 0), (.08, .08, h), .012)
    m.caixa("madeira", (0, -.022, h - .06), (w, .08, .08), .012)
    m.caixa("madeira", (0, -.05, -.05), (w + .10, .16, .08), .015)
    with m.em(0, -.01, .07):
        m.prisma("vidro", [(-w * .3, 0), (w * .3, 0), (w * .3, h - .16), (-w * .3, h - .16)], -.012, .02)
        for x in (-.3, 0, .3):
            m.caixa("madeira", (x * w, -.03, -.02), (.035, .05, h - .12), .006)
        m.caixa("madeira", (0, -.03, (h - .16) * .55), (w * .6, .045, .025), .006)


def torre_alta(m, w, h, rh):
    """Torre quadrada de pedra com câmara de enxaimel em balanço e telhado de quatro águas em ponta."""
    m.caixa("pedra_escura", (0, 0, 0), (w + .18, w + .18, .30), .05)
    m.caixa(P, (0, 0, 0), (w, w, h), .02)
    cunhais(m, w, w, .30, h - .52, ((-1, -1), (1, -1), (1, 1)))
    W, hc = w + .26, .86
    for a in range(4):
        with m.em(rot=90 * a):
            for i in range(4):
                x = -w / 2 + .10 + (w - .20) * i / 3
                m.caixa("bloco", (x, -w / 2 - .05, h - .20), (.13, .14, .20), .025)
                m.caixa("bloco", (x, -w / 2 - .02, h - .32), (.13, .09, .14), .025)
    m.caixa("madeira", (0, 0, h - .01), (W + .06, W + .06, .10), .02)
    m.caixa("embassy_reboco", (0, 0, h + .05), (W, W, hc), .02)
    for a in (0, 90):
        with m.em(rot=a):
            with m.em(0, -W / 2, h + .06):
                quadro(m, W, hc, 3, (1,))
    with telha_mista(m):
        m.agulha((W / 2 + .20) * math.sqrt(2), rh, h + hc + .02, 4, "embassy_telha", False, .5, .15, .18, "embassy_cume")


def jardim(m, vao):
    m.caixa("grama_chao", (0, 0, -.02), (5.8, 5.8, .06), .02)
    m.meio_fio(5.9, vao=vao, mat="bloco")


def fila(m, x, ys, casas, alt, w, h):
    for i, (y, casa) in enumerate(zip(ys, casas)):
        mastro(m, x, y, casa, alt, w, h, fase=.31 * i)


def embaixada_1():
    """Casa de pedra de um andar, empena em degraus, telhado íngreme de telha ameixa e três estandartes em mastros finos."""
    m = Malha(311)
    cx, cy, W, D, H = .85, .55, 2.45, 3.3, 1.55
    jardim(m, (cx - .75, cx + .75))
    lajes(m, cx - .62, cx + .62, -2.95, cy - D / 2 - .32)
    with m.em(cx, cy):
        sala(m, W, D, H, 1.75)
        with m.em(0, -D / 2):
            with m.em(0, -.11, .20):
                portal(m, .66, 1.08)
            with m.em(0, -.20):
                m.degraus(1.15, 2, .17, .10)
            with m.em(0, 0, 1.86):
                janela(m, .36, .44)
            with m.em(0, 0, 2.90):
                escudo(m, .50, .60)
            for s in (-1, 1):
                lanterna(m, s * .66, 1.0)
        with m.em(W / 2, 0, .66, 90):
            for x in (-1.0, 1.0):
                with m.em(x):
                    janela(m, .34, .46)
            with m.em(0, .0, H - .56):
                lucarna(m, .72, .62, .42, .95)
        chamine(m, .55, 1.0, 1.9, 3.45)
    fila(m, -2.05, (-2.2, -.55, 1.1), ("asnas", "torre", "chave"), 3.55, 1.14, 1.86)
    m.arbusto(2.45, -1.75, .27, flores=8)
    m.arbusto(-.75, -2.35, .25, flores=7)
    m.arbusto(-.75, -.75, .22, "folha_escura")
    m.cipreste(2.55, 2.45, 1.25, .24)
    capim(m, 5.4, 150, lambda x, y: x > -.6 and y > -1.4 or abs(x - cx) < .8)
    return m


def embaixada_2():
    """Sobrado de pedra com sacada sobre a porta, ala lateral de empena em degraus e três estandartes altos."""
    m = Malha(312)
    cx, cy, W, D, H = .15, .5, 2.5, 3.5, 2.65
    jardim(m, (cx - .8, cx + .8))
    lajes(m, cx - .66, cx + .66, -2.95, cy - D / 2 - .66)
    with m.em(1.65, 1.15, 0, 90):                     # ala, empena para +X
        sala(m, 1.9, 2.0, 1.55, 1.35, 5, quais=((-1, -1), (1, -1)))
        with m.em(0, -1.0):
            with m.em(0, 0, .72):
                janela(m, .40, .52)
            with m.em(0, 0, 1.88):
                janela(m, .24, .34)
    with m.em(1.95, .20, .72):
        janela(m, .28, .46)
    with m.em(cx, cy):
        sala(m, W, D, H, 1.8, andar=1.66)
        with m.em(0, -D / 2):
            with m.em(0, -.11, .40):
                portal(m, .70, 1.12)
            with m.em(0, -.20):
                m.degraus(1.25, 4, .17, .10)
            with m.em(0, 0, 1.98):
                varanda(m, 1.5, .42)
                m.prisma("vidro", m.arco(.42, .80, 14, .05), -.012, .02)
                m.moldura(.42, .80, .10, .10, "bloco", .05)
                m.caixa("madeira", (0, -.03, 0), (.04, .05, .80), .006)
                m.caixa("madeira", (0, -.03, .46), (.42, .05, .035), .006)
            with m.em(0, 0, 3.55):
                escudo(m, .66, .80)
            for s in (-1, 1):
                lanterna(m, s * .72, 1.12)
                with m.em(s * .86, 0, 2.08):
                    janela(m, .20, .42)
        with m.em(W / 2, 0, 0, 90):
            with m.em(-1.05, 0, 2.50):
                pendurado(m, "estrela", .74, 1.62, .2)
            with m.em(-.18, 0, 1.98):
                janela(m, .30, .46)
        chamine(m, .55, 1.2, 3.0, 4.65)
    fila(m, -2.15, (-2.3, -.8, .7), ("asnas", "torre", "chave"), 4.4, 1.05, 1.98)
    m.arbusto(1.65, -2.25, .27, flores=8)
    m.arbusto(2.45, -1.35, .25, "folha_escura")
    m.arbusto(-1.15, -2.45, .24, flores=7)
    m.cipreste(2.55, -.35, 1.25, .23)
    capim(m, 5.4, 120, lambda x, y: x > -1.2 and y > -1.5 or abs(x - cx) < .85)
    return m


def embaixada_3():
    """Palácio de embaixadores: casa alta com sacada, ala e torre de câmara em enxaimel, com quatro estandartes no jardim e um na torre."""
    m = Malha(313)
    cx, cy, W, D, H = -.15, .6, 2.45, 3.6, 2.95
    jardim(m, (cx - .9, cx + .9))
    lajes(m, cx - .74, cx + .74, -2.95, cy - D / 2 - .82)
    with m.em(1.62, 1.62):
        torre_alta(m, 1.30, 4.25, 1.75)
        with m.em(.10, -.65, 3.92):
            pendurado(m, "torre", .72, 1.22, .1)
        with m.em(.65, 0, 0, 90):
            for z in (.75, 2.0, 3.1):
                with m.em(0, 0, z):
                    janela(m, .26, .46)
    with m.em(1.62, -.05, 0, 90):                     # ala, empena para +X
        sala(m, 1.75, 1.95, 1.55, 1.2, 5, quais=((-1, -1), (1, -1)))
        with m.em(0, -.975):
            with m.em(0, 0, .72):
                janela(m, .40, .52)
            with m.em(0, 0, 1.84):
                janela(m, .24, .32)
    with m.em(1.95, -.925, .72):
        janela(m, .30, .46)
    with m.em(cx, cy):
        sala(m, W, D, H, 1.85, andar=1.86)
        with m.em(0, -D / 2):
            with m.em(0, -.11, .50):
                portal(m, .78, 1.22)
            with m.em(0, -.20):
                m.degraus(1.45, 5, .17, .10)
            with m.em(0, 0, 2.18):
                varanda(m, 1.7, .44)
                m.prisma("vidro", m.arco(.46, .86, 14, .05), -.012, .02)
                m.moldura(.46, .86, .10, .10, "bloco", .05)
                m.caixa("madeira", (0, -.03, 0), (.04, .05, .86), .006)
                m.caixa("madeira", (0, -.03, .50), (.46, .05, .035), .006)
            with m.em(0, 0, 3.88):
                escudo(m, .70, .85)
            for s in (-1, 1):
                lanterna(m, s * .78, 1.25)
                with m.em(s * .86, 0, 2.30):
                    janela(m, .20, .44)
        with m.em(W / 2, 0, 2.20, 90):
            with m.em(-1.25):
                janela(m, .28, .42)
        with m.em(W / 2, -1.0, H + .10, 90):
            lucarna(m, .72, .64, .42, .95)
    fila(m, -2.40, (-2.42, -1.17, .08, 1.33), ("asnas", "torre", "chave", "estrela"), 4.75, .90, 1.8)
    m.arbusto(1.35, -2.35, .27, flores=8)
    m.arbusto(2.45, -1.75, .25, "folha_escura")
    m.arbusto(-1.45, -2.55, .24, flores=7)
    m.cipreste(1.55, -1.55, 1.3, .22)
    capim(m, 5.4, 100, lambda x, y: x > -1.4 and y > -1.6 or abs(x - cx) < .95)
    return m


PREDIOS = {"embassy-level-1": embaixada_1, "embassy-level-2": embaixada_2, "embassy-level-3": embaixada_3}
