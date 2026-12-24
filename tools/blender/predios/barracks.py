"""Quartel: alas baixas em U, pátio de treino aberto na frente e brasão enorme com espadas cruzadas."""
import math
from contextlib import contextmanager

from mathutils import Matrix, Vector

from castelo import Malha, capim

COR = {
    "barracks_grafite": (.062, .062, .068),
    "barracks_grafite_claro": (.13, .13, .14),
    "barracks_vermelho": (.40, .014, .012),
    "barracks_vinho": (.17, .008, .010),
    "barracks_creme": (.86, .74, .52),
    "barracks_aco": (.62, .64, .66),
    "barracks_aco_escuro": (.27, .28, .30),
    "barracks_sulco": (.075, .08, .09),
    "barracks_areia": (.40, .285, .155),
}
TIPO = {"barracks_grafite": "telha", "barracks_grafite_claro": "bloco", "barracks_areia": "terra"}


@contextmanager
def inclinado(m, graus):
    """Gira em torno do X local: positivo deita o topo para trás."""
    antes = m.M
    m.M = antes @ Matrix.Rotation(math.radians(-graus), 4, "X")
    yield m
    m.M = antes


def ala(m, L, D, H, RH, o=.2, g=.14):
    """Ala comprida em X: embasamento, pedra e telhado de grafite."""
    m.caixa("pedra_escura", (0, 0, 0), (L + .14, D + .14, .36), .05)
    m.caixa("pedra", (0, 0, .3), (L, D, H - .3), .03)
    k = RH / (D / 2)
    ze, zc = H - o * k + .04, H + RH + .04
    for s in (0, 180):
        with m.em(rot=s):
            m.telhas("barracks_grafite", (-L / 2 - g, -D / 2 - o, ze), (L / 2 + g, -D / 2 - o, ze), (L / 2 + g, 0, zc), (-L / 2 - g, 0, zc), .22, .27)
            n = max(2, round(L / .42))
            for i in range(n):
                m.caixa("madeira", (-L / 2 + (i + .5) * L / n, -D / 2 - .07, H - .36), (.1, .2, .12), .02)
    for s in (-90, 90):
        with m.em(rot=s):
            m.prisma("pedra", [(-D / 2, H - .01), (D / 2, H - .01), (0, H + RH)], -L / 2, -L / 2 + .12)
            for q in (-1, 1):
                m.viga("madeira", (q * (D / 2 + o + .02), -L / 2 - g - .02, ze - .03), (0, -L / 2 - g - .02, zc + .03), .13)
    m.cumeeira((-L / 2 - g - .05, 0, zc + .05), (L / 2 + g + .05, 0, zc + .05), "barracks_grafite_claro", .15)


def pano(m, w=.62, h=1.05, z=0):
    """Estandarte vermelho com barra creme, na face -Y."""
    m.viga("madeira", (-w / 2 - .1, -.13, z), (w / 2 + .1, -.13, z), .06)
    nx, nz = 6, 8

    def faixa(u0, u1, mat, ex):
        V = []
        for j in range(nz + 1):
            for i in range(nx + 1):
                u, v = u0 + (u1 - u0) * i / nx, j / nz
                V.append((-w / 2 + u * w, -.13 - .03 * math.sin(u * 9 + v * 2.5) - .04 * v - ex, z - v * h * (1 - .22 * abs(2 * u - 1))))
        F = [(j * (nx + 1) + i, (j + 1) * (nx + 1) + i, (j + 1) * (nx + 1) + i + 1, j * (nx + 1) + i + 1) for j in range(nz) for i in range(nx)]
        m.faces(mat, V, F, tom=.6)
    faixa(0, 1, "barracks_vermelho", 0)
    faixa(.36, .64, "barracks_creme", .014)


def meia_largura(t):
    """Contorno do escudo: t = 0 no topo, 1 na ponta."""
    return 1. if t < .38 else math.sqrt(max(0, 1 - ((t - .38) / .62) ** 1.9)) ** 1.15


def brasao(m, w=2.1, h=2.45, comp=6.9, guarda=-1.9, aro="barracks_aco_escuro", campo="barracks_vermelho"):
    """Escudo esquartelado com aro de aço e duas espadas atrás; centro na origem, face -Y.

    guarda = posição do guarda-mão ao longo da espada; comp / 2 = posição da ponta."""
    for s in (-1, 1):                                    # espadas, pontas para cima
        antes = m.M
        m.M = antes @ Matrix.Rotation(math.radians(s * 46), 4, "Y")
        y = .02 + .09 * s
        a, b, L = guarda, comp / 2, .27
        for q, tom in ((-1, .95), (1, .35)):             # dois chanfros por lâmina
            x = q * L
            V = [(x, y, a), (0, y - .09, a), (0, y - .09, b - .5), (x, y, b - .5), (0, y, b)]
            F = [(0, 1, 2, 3), (3, 2, 4)]
            m.faces("barracks_aco", V, F if q < 0 else [tuple(reversed(f)) for f in F], tom=tom)
        m.faces("barracks_sulco", [(-.075, y - .11, a), (.075, y - .11, a), (.06, y - .11, b - .85), (0, y - .11, b - .6), (-.06, y - .11, b - .85)], [(0, 1, 2, 3, 4)], tom=.2)
        m.caixa("barracks_aco_escuro", (0, y, a + .06), (.44, .22, .2), .03)      # guarda-mão
        for q in (-1, 1):
            m.bola("ouro_pano", (q * .58, y, a), .13, 10)
        for i in range(3):                               # arame do punho
            m.caixa("ouro_pano", (0, y, a - .66 + .19 * i), (.215, .215, .05), .01)
        m.faces("barracks_aco_escuro", [(-L, y, a), (L, y, a), (L, y, b - .5), (0, y, b), (-L, y, b - .5)], [(4, 3, 2, 1, 0)])
        m.caixa("ouro_pano", (0, y, a - .1), (1.15, .2, .2), .05)
        m.viga("madeira", (0, y, a - .75), (0, y, a - .05), .19)
        m.bola("ouro_pano", (0, y, a - .85), .19, 12)
        m.M = antes
    z0, n = h / 2, 18
    P = [(meia_largura(i / n) * w / 2, z0 - h * i / n) for i in range(n + 1)]
    yf = -.34
    m.prisma(aro, [(-x, z) for x, z in P[:-1]] + [(x, z) for x, z in reversed(P)], -.26, -.1)
    corte = 8
    for lado in (-1, 1):
        for i0, i1, mat in ((0, corte, campo if lado < 0 else "barracks_creme"),
                            (corte, n, "barracks_creme" if lado < 0 else campo)):
            borda = [(lado * x, yf + .1 * (x / (w / 2)) ** 2, z) for x, z in P[i0:i1 + 1]]
            meio = [(0, yf, z) for _, z in P[i0:i1 + 1]]
            k = len(borda)
            F = [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)]
            m.faces(mat, borda + meio, F if lado < 0 else [tuple(reversed(f)) for f in F], tom=.75)
    C = [(x, z) for x, z in P] + [(-x, z) for x, z in reversed(P[:-1])]
    for a, b in zip(C, C[1:] + C[:1]):
        m.viga(aro, (a[0], -.3, a[1]), (b[0], -.3, b[1]), .2, .3)
    zc = P[corte][1]
    m.bola("ouro_pano", (0, yf, zc), (.34, .2, .34), 18)


def suporte(m, zb, zt, x=1.13, topo=4.86):
    """Cavalete de vigas preso à parede (y = 0): prateleira sob a ponta do escudo, montantes, travessa e correntes."""
    for s in (-1, 1):
        m.caixa("madeira", (s * x, -.13, zb - .55), (.24, .24, zt - zb + .75), .03)
        m.viga("madeira", (s * .55, -.02, zb - .65), (s * .55, -.62, zb - .1), .17)      # consoles
        for z in (zb - .42, zb + .32):
            m.caixa("barracks_aco_escuro", (s * x, -.13, z), (.3, .3, .1), .015)
        for i in range(5):                               # elos, alternando a face
            z = topo + (zt - topo) * i / 5
            m.caixa("barracks_aco_escuro", (s * .55, -.36, z), ((.12, .05, .11) if i % 2 else (.05, .12, .11)), .012)
        m.viga("barracks_aco_escuro", (s * .55, -.12, zt + .1), (s * .55, -.44, zt + .1), .09)
    m.caixa("madeira", (0, -.36, zb - .14), (1.6, .66, .2), .03)
    m.caixa("madeira", (0, -.13, zt), (2.7, .3, .24), .035)
    for s in (-1, 1):
        m.caixa("barracks_aco_escuro", (s * 1.24, -.13, zt - .02), (.12, .36, .28), .015)


def boneco(m, x, y, rot=0, e=1.):
    """Alvo de treino: poste, travessa, tronco de palha e elmo."""
    with m.em(x, y, 0, rot, e):
        m.viga("madeira", (0, 0, 0), (0, 0, 1.5), .13)
        for a in (0, 90):
            with m.em(rot=a):
                m.viga("madeira", (-.32, 0, .05), (.32, 0, .05), .1)
        m.viga("madeira", (-.58, 0, 1.12), (.58, 0, 1.12), .11)
        m.cil("palha", (0, 0, .62), .2, .27, .62, 12)
        for z in (.72, 1.05):
            m.cil("madeira", (0, 0, z), .265, .275, .06, 12, False)
        for s in (-1, 1):
            m.cil("palha", (s * .5, 0, 1.03), .1, .1, .18, 8)
        m.bola("barracks_aco_escuro", (0, 0, 1.52), (.2, .2, .23), 12)
        m.cil("barracks_aco", (0, 0, 1.46), .23, .22, .06, 12)


def cavalete(m, x, y, rot):
    """Cavalete com lanças e escudos redondos."""
    with m.em(x, y, 0, rot):
        for s in (-.6, .6):
            m.viga("madeira", (s, -.2, 0), (s, .06, .85), .1)
            m.viga("madeira", (s, .25, 0), (s, .0, .85), .1)
        m.viga("madeira", (-.72, 0, .82), (.72, 0, .82), .1)
        for i in range(5):
            q = -.5 + i * .25
            m.viga("madeira_clara", (q, -.3, 0), (q, .06, 1.35), .055)
            m.viga("barracks_aco", (q, .06, 1.35), (q, .12, 1.62), .1)


def escudo_redondo(m, x, y, z, r=.3):
    with m.em(x, y, z):
        antes = m.M
        m.M = antes @ Matrix.Rotation(math.pi / 2, 4, "X")
        m.cil("barracks_aco", (0, 0, 0), r, r, .08, 20)
        m.cil("barracks_vermelho", (0, 0, .06), r * .8, r * .8, .05, 20)
        m.cil("ouro_pano", (0, 0, .1), r * .28, r * .2, .06, 12)
        m.M = antes


def quartel_3():
    """Alas baixas em U com telhado de grafite, pátio com bonecos de treino e brasão gigante com espadas cruzadas."""
    m = Malha(303)
    m.caixa("terra", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9, vao=(-.55, 1.15))
    m.caixa("barracks_areia", (.55, -.65, 0), (3.5, 3.6, .06), .03)
    # três alas; a da direita é curta para não esconder o pátio
    with m.em(.25, 1.95):
        ala(m, 4.9, 1.45, 1.45, .85)
        for x in (-.2, .55, 1.3):
            with m.em(x, -.725, .62):
                m.janela(.26, .5)
    with m.em(-1.95, -.2, 0, 90):
        ala(m, 4.9, 1.45, 1.45, .85)
        for x in (-1.95, -1.05, -.15):
            with m.em(x, -.725, .62):
                m.janela(.26, .5)
        for x in (-1.5, -.6):
            with m.em(x, -.725, 1.28):
                pano(m, .5, .85)
    with m.em(-1.95, -2.65, 0):
        with m.em(0, 0, .3):
            m.porta(.6, .98)
        m.degraus(.9, 3, .1, .1)
        escudo_redondo(m, 0, -.02, 1.68, .27)
    with m.em(2.05, .95, 0, 90):
        ala(m, 1.7, 1.35, 1.45, .8)
    with m.em(2.05, .1, 0):
        with m.em(0, 0, 1.36):
            pano(m, .66, 1.0)
    with m.em(2.725, .95, 0, 90):
        with m.em(0, 0, .62):
            m.janela(.26, .5)
    # pavilhão do canto, virado para a câmera, com o brasão
    with m.em(-1.27, 1.27, 0, 45):
        W, D, H, RH = 2.95, 1.6, 3.2, .95
        m.caixa("pedra_escura", (0, 0, 0), (W + .16, D + .16, .4), .06)
        m.caixa("pedra", (0, 0, .3), (W, D, H - .3), .03)
        with m.em(rot=90):
            k = RH / (W / 2)
            for s in (0, 180):
                with m.em(rot=s):
                    m.telhas("barracks_grafite", (-D / 2 - .15, -W / 2 - .2, H - .2 * k + .04), (D / 2 + .15, -W / 2 - .2, H - .2 * k + .04),
                             (D / 2 + .15, 0, H + RH + .04), (-D / 2 - .15, 0, H + RH + .04), .22, .27)
            m.cumeeira((-D / 2 - .2, 0, H + RH + .09), (D / 2 + .2, 0, H + RH + .09), "barracks_grafite_claro", .16)
        m.prisma("pedra", [(-W / 2, H - .01), (W / 2, H - .01), (0, H + RH)], -D / 2, D / 2)
        m.caixa("bloco", (0, -D / 2 - .02, 1.98), (W + .08, .12, .12), .03)       # cordão do andar de cima
        for x in (-.95, 0, .95):
            with m.em(x, -D / 2, 2.26):
                m.janela(.3, .58)
        with m.em(0, -D / 2, .3):
            m.porta(.72, 1.2)
        with m.em(0, -D / 2 - .1, 0):
            m.degraus(1.1, 3, .17, .1)
        with m.em(0, -D / 2, 0):
            suporte(m, 3.72, 5.88, 1.02, 5.72)
            with m.em(0, -.42, 4.72, 0, .79):
                with inclinado(m, 4):
                    brasao(m)
    # pátio
    boneco(m, .15, -1.25, 35, 1.1)
    boneco(m, 1.75, -.75, 55, 1.1)
    m.barril(-.85, -1.9, 0, .18, .42)
    m.barril(-.95, -1.5, 0, .18, .42)
    m.caixote(2.3, -.35, 0, .36, 20)
    # mureta da frente
    for a, b in (((-1.15, -2.7), (-.5, -2.7)), ((1.2, -2.7), (2.7, -2.7)), ((2.7, -2.7), (2.7, .1))):
        L = math.dist(a, b)
        with m.em(a[0], a[1], 0, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))):
            n = max(1, round(L / .5))
            for i in range(n):
                m.caixa("bloco_escuro", ((i + .5) * L / n, 0, 0), (L / n - .02, .3, .34), .05, torto=.03)
                m.caixa("bloco", ((i + .5) * L / n, 0, .34), (L / n - .03, .36, .09), .03, torto=.03)
    for x, y in ((-.42, -2.7), (1.12, -2.7), (2.7, -2.7)):
        m.caixa("bloco", (x, y, 0), (.42, .42, .75), .04)
        m.caixa("bloco", (x, y, .75), (.54, .54, .1), .04)
    capim(m, 5.6, 110, lambda x, y: -1.3 < x < 2.4 and -2.5 < y < 1.3)
    return m


def armacao(m, zc, e, pes, **escudo):
    """Armação de madeira que ergue o brasão: dois montantes, travessas e prateleira sob a ponta do escudo.

    Plano do escudo em y = 0; pes = altura onde os montantes nascem; o resto vai para brasao().
    """
    x, topo, base = 1.3 * e, zc + 1.42 * e, zc - 1.24 * e
    for s in (-1, 1):
        m.caixa("madeira", (s * x, .2, pes), (.2, .2, topo - pes + .12), .03)
        m.caixa("barracks_aco_escuro", (s * x, .2, topo - .3), (.25, .25, .08), .015)
    m.caixa("madeira", (0, .2, topo - .02), (2 * x + .5, .24, .2), .03)
    m.caixa("madeira", (0, .2, base - .16), (2 * x + .3, .2, .16), .03)
    m.caixa("madeira", (0, 0, base - .1), (.9 * e, .5, .12), .025)
    for s in (-1, 1):
        m.viga("barracks_aco_escuro", (s * .55 * e, .14, topo), (s * .55 * e, -.16 * e, zc + 1.2 * e), .07)
    with m.em(0, 0, zc, 0, e):
        brasao(m, **escudo)


def mureta(m, trechos, pilares, h=.34):
    for a, b in trechos:
        L = math.dist(a, b)
        with m.em(a[0], a[1], 0, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))):
            n = max(1, round(L / .5))
            for i in range(n):
                m.caixa("bloco_escuro", ((i + .5) * L / n, 0, 0), (L / n - .02, .3, h), .05, torto=.03)
                m.caixa("bloco", ((i + .5) * L / n, 0, h), (L / n - .03, .36, .09), .03, torto=.03)
    for x, y in pilares:
        m.caixa("bloco", (x, y, 0), (.42, .42, h + .3), .04)
        m.caixa("bloco", (x, y, h + .3), (.52, .52, .1), .04)


def quartel_1():
    """Uma casa baixa com telhado de grafite, brasão com espadas sobre a cumeeira e pátio com um boneco de treino."""
    m = Malha(301)
    m.caixa("terra", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9, vao=(-.55, .65))
    m.caixa("barracks_areia", (.35, -1.35, 0), (3.6, 2.3, .06), .03)
    H, RH, D = .98, .6, 1.7
    with m.em(-.1, 1.05):
        ala(m, 3.9, D, H, RH)
        with m.em(0, -D / 2, .1):
            m.porta(.54, .72)
        with m.em(0, -D / 2 - .05, 0):
            m.degraus(.85, 1, .16, .1)
        for x in (-1.25, 1.25):
            with m.em(x, -D / 2, .42):
                m.janela(.26, .36)
        with m.em(1.95, 0, .42, 90):
            m.janela(.26, .4)
        with m.em(0, 0, 0, 45):                          # montantes atravessam o telhado, um de cada lado da cumeeira
            armacao(m, 2.65, .64, .9, comp=5.5, guarda=-1.6, aro="barracks_aco", campo="barracks_vinho")
    boneco(m, .3, -1.6, 40, 1.1)
    cavalete(m, -1.95, -1.35, 90)
    m.barril(2.45, .1, 0, .18, .42)
    m.caixote(-2.45, -.35, 0, .34, 15)
    m.cerca((-2.7, -2.7), (-.6, -2.7), .5)
    m.cerca((.7, -2.7), (2.7, -2.7), .5)
    m.cerca((2.7, -2.7), (2.7, -.3), .5)
    capim(m, 5.6, 150, lambda x, y: (-1.4 < x < 2.1 and -2.5 < y < 0) or (abs(x + .1) < 2.1 and 0 < y < 2))
    return m


def quartel_2():
    """Duas alas baixas em L, brasão maior em armação de madeira no canto do pátio e dois bonecos de treino."""
    m = Malha(302)
    m.caixa("terra", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9, vao=(-.55, 1.15))
    m.caixa("barracks_areia", (.65, -.75, 0), (3.9, 3.7, .06), .03)
    H, RH, D = 1.3, .8, 1.5
    with m.em(.1, 1.95):
        ala(m, 4.8, D, H, RH)
        for x in (.3, 1.1, 1.9):
            with m.em(x, -D / 2, .55):
                m.janela(.26, .46)
    with m.em(2.5, 1.95, .55, 90):
        m.janela(.26, .46)
    with m.em(-1.95, .45, 0, 90):
        ala(m, 3.6, D, H, RH)
        for x in (-1.3, -.5):
            with m.em(x, -D / 2, .55):
                m.janela(.26, .46)
        with m.em(-.9, -D / 2, 1.2):
            pano(m, .46, .8)
    with m.em(-1.95, -1.35, 0):
        with m.em(0, 0, .2):
            m.porta(.58, .95)
        m.degraus(.9, 2, .12, .1)
    with m.em(-.62, .62, 0, 45):                         # um montante sai do telhado de cada ala
        armacao(m, 3.0, .67, .9)
    boneco(m, .35, -1.55, 35, 1.1)
    boneco(m, 1.95, -.75, 55, 1.1)
    cavalete(m, 1.55, .75, 0)
    m.barril(-2.35, -2.1, 0, .18, .42)
    m.barril(-1.95, -2.25, 0, .18, .42)
    mureta(m, (((-2.7, -2.7), (-.5, -2.7)), ((1.2, -2.7), (2.7, -2.7)), ((2.7, -2.7), (2.7, .9))), ((-.42, -2.7), (1.12, -2.7), (2.7, -2.7)), .28)
    capim(m, 5.6, 110, lambda x, y: -1.3 < x < 2.6 and -2.6 < y < 1.2)
    return m


PREDIOS = {"barracks-level-1": quartel_1, "barracks-level-2": quartel_2, "barracks-level-3": quartel_3}
ESCALA = {"barracks-level-1": 1.02, "barracks-level-2": 1.02, "barracks-level-3": 1.02}
