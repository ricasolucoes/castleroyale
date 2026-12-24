"""Embaixada: pórtico de colunas com frontão, cobertura roxa e leque de bandeiras de formas e cores diferentes."""
import math

from mathutils import Matrix, Vector

from castelo import Malha, capim, lajes

COR = {
    "embassy_roxo": (.155, .040, .265),
    "embassy_roxo_claro": (.27, .10, .42),
    "embassy_marmore": (.84, .76, .63),
    "embassy_parede": (.74, .62, .45),
    "embassy_fundo": (.10, .025, .17),
    "embassy_coral": (.94, .29, .16),
    "embassy_verde": (.24, .56, .20),
    "embassy_amarelo": (.92, .56, .06),
    "embassy_creme": (.92, .86, .72),
    "embassy_mastro": (.86, .68, .40),
}
TIPO = {"embassy_roxo": "telha", "embassy_roxo_claro": "bloco", "embassy_marmore": "bloco", "embassy_parede": "reboco", "embassy_mastro": "madeira"}
B = "embassy_marmore"


# ------------------------------------------------------------------ bandeiras
def contorno(forma, C, A):
    """Largura do pano por altura v (0 embaixo, 1 em cima): devolve o fim do pano em fração de C."""
    return {
        "cauda": lambda v: .70 + .30 * abs(2 * v - 1),              # cauda de andorinha
        "quadrada": lambda v: .96,
    }[forma]


def bandeira(m, base, topo, forma, cor, marca, C, A, desenho):
    """Pano preso ao trecho de cima do mastro base-topo, em esquadro com ele, para o lado de +X."""
    base, topo = Vector(base), Vector(topo)
    u = (topo - base).normalized()
    lado = Vector((u.z, 0, -u.x))
    f = contorno(forma, C, A)
    nv, nx = 24, 10
    pe = topo - u * (A + .1)

    def p(s, v, o=0.):
        x = s * C
        return pe + u * (A * v) + lado * x + Vector((0, .10 * math.sin(s * 5.2 + v * .8) * s + o, -.10 * s * s))
    for o, vira in ((-.02, 0), (.02, 1)):
        V, F = [], []
        for j in range(nv + 1):
            for i in range(nx + 1):
                V.append(p(f(j / nv) * i / nx, j / nv, o))
        for j in range(nv):
            for i in range(nx):
                q = (j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i)
                F.append(tuple(reversed(q)) if vira else q)
        m.faces(cor, V, F, tom=.75)

    def area(teste, mat, o=-.035, n=52):
        """Desenho no pano: casas da malha em que teste(s, v) vale."""
        V, F = [], []
        for j in range(n):
            for i in range(n):
                s0, s1, v0, v1 = i / n, (i + 1) / n, j / n, (j + 1) / n
                if s1 <= f((v0 + v1) / 2) + .01 and teste((s0 + s1) / 2, (v0 + v1) / 2):
                    k = len(V)
                    V += [p(s0, v0, o), p(s1, v0, o), p(s1, v1, o), p(s0, v1, o)]
                    F.append((k, k + 1, k + 2, k + 3))
        if F:
            m.faces(mat, V, F, tom=.75)
    raz = C / A
    if desenho == "disco":
        area(lambda s, v: ((s - .46) * raz) ** 2 + (v - .5) ** 2 < .075, marca)
    m.viga("embassy_mastro", base, topo, .2, .8)
    m.bola("ouro_pano", topo + u * .08, .17, 12)


BANDEIRAS = {   # forma, cor, marca, desenho; todas claras: em cinza o chão e o telhado são escuros
    "a": ("cauda", "embassy_coral", None, None),
    "b": ("quadrada", "embassy_creme", "embassy_amarelo", "disco"),
    "c": ("quadrada", "embassy_amarelo", None, None),
    "d": ("cauda", "embassy_verde", None, None),
}


def leque(m, x, y, z, quais, R, C, A, abre, giro=45):
    """Mastros abertos em leque a partir de um pedestal; o plano fica de frente para a câmera."""
    m.caixa(B, (x, y, z - .45), (1.0, 1.0, .7), .04)
    m.caixa(B, (x, y, z + .22), (1.16, 1.16, .14), .03)
    with m.em(x, y, z + .3, giro):
        m.cil("ouro_pano", (0, 0, 0), .46, .36, .32, 16)
        antes = m.M
        m.M = antes @ Matrix.Rotation(math.radians(-18), 4, "X")      # deitado para trás, de frente para a câmera
        n = len(quais)
        for i, q in enumerate(quais):
            t = math.radians(-abre + 2 * abre * i / (n - 1))
            forma, cor, marca, des = BANDEIRAS[q]
            y0 = .05 * (i % 2)
            bandeira(m, (.12 * math.sin(t), y0, .05), (R * math.sin(t), y0, R * math.cos(t)), forma, cor, marca, C, A, des)
        m.M = antes


# ------------------------------------------------------------------ arquitetura
def coluna(m, x, y, z, h, r=.19):
    m.caixa(B, (x, y, z), (r * 2.9, r * 2.9, .1), .02, .6)
    m.cil(B, (x, y, z + .1), r * 1.3, r * 1.12, .09, 20, tom=.7)
    m.cil(B, (x, y, z + .18), r, r * .86, h - .42, 20, tom=.85)
    m.cil(B, (x, y, z + h - .25), r * .9, r * 1.35, .13, 20, tom=.7)
    m.caixa(B, (x, y, z + h - .12), (r * 2.9, r * 2.9, .12), .02, .8)


def janela(m, w, h):
    m.janela(w, h, ponta=.0)
    m.caixa(B, (0, -.07, h + .1), (w + .34, .22, .1), .02)


def telhado(m, w, d, z, rh, o=.2, g=.1):
    """Duas águas roxas com cumeeira em Y, sobre um corpo w x d."""
    k = rh / (w / 2)
    ze, zc = z - o * k + .06, z + rh + .06
    with m.em(rot=90):
        for s in (0, 180):
            with m.em(rot=s):
                m.telhas("embassy_roxo", (-d / 2 - g, -w / 2 - o, ze), (d / 2 + g, -w / 2 - o, ze), (d / 2 + g, 0, zc), (-d / 2 - g, 0, zc), .23, .28)
        m.cumeeira((-d / 2 - g, 0, zc + .05), (d / 2 + g, 0, zc + .05), "embassy_roxo_claro", .16)


def frontao(m, w, y, z, rh, prof=.2):
    """Triângulo de mármore com fundo roxo e coroa dourada, na face -Y em y."""
    m.prisma(B, [(-w / 2, z), (w / 2, z), (0, z + rh)], y, y + prof, tom=.8)
    e = .62
    c = z + rh * .36
    m.prisma("embassy_fundo", [(-w / 2 * e, c - rh * e * .36), (w / 2 * e, c - rh * e * .36), (0, c + rh * e * .64)], y - .02, y + .02)
    r = rh * .19
    n = 16
    m.prisma("ouro_pano", [(r * math.cos(2 * math.pi * i / n), c - .02 + r * math.sin(2 * math.pi * i / n)) for i in range(n)], y - .09, y, tom=.7)
    for s in (-1, 1):
        m.viga(B, (s * (w / 2 + .16), y - .04, z + .04), (0, y - .04, z + rh + .1), .22, .85)


def corpo(m, w, d, z, h):
    m.caixa("embassy_parede", (0, 0, z), (w, d, h), .03)
    m.caixa("pedra_escura", (0, 0, z), (w + .1, d + .1, .28), .04)
    for x in (-1, 1):
        for y in (-1, 1):
            m.caixa(B, (x * (w / 2 - .1), y * (d / 2 - .1), z), (.3, .3, h), .03)


def templo(m, w, d, z, h, rh, prof, ncol, jan, r=.19, porta=(.7, 1.3)):
    """Corpo com pórtico de ncol colunas na frente, arquitrave corrida, frontão e telhado. Centro na origem, base em z."""
    yb = -d / 2 + prof
    with m.em(0, prof / 2):
        corpo(m, w - .3, d - prof, z, h)
    m.caixa(B, (0, 0, z + h), (w, d, .16), .03, .55)
    m.caixa(B, (0, 0, z + h + .16), (w + .14, d + .14, .13), .03, .9)
    zt = z + h + .29
    for i in range(ncol):
        x = -w / 2 + .24 + i * (w - .48) / (ncol - 1)
        coluna(m, x, -d / 2 + .24, z, h, r)
    with m.em(0, yb, z):
        m.porta(*porta)
    frontao(m, w, -d / 2 - .02, zt, rh)
    m.prisma(B, [(-w / 2, zt), (w / 2, zt), (0, zt + rh)], d / 2 - .12, d / 2)
    telhado(m, w, d - .1, zt, rh)
    L = d - prof
    for i in range(jan):
        with m.em(w / 2 - .15, yb + (i + .5) * L / jan, z + h * .34, 90):
            janela(m, .32, h * .42)
    return zt + rh


def podio(m, w, d, h, x=0, y=0):
    m.caixa("pedra_escura", (x, y, 0), (w, d, h - .1), .04)
    m.caixa(B, (x, y, h - .1), (w + .1, d + .1, .1), .03)


def escada(m, w, h, n, y):
    """Lance de n degraus que termina no topo do pódio, com muretas."""
    with m.em(0, y):
        m.degraus(w, n, .2, h / n, B)
        for s in (-1, 1):
            m.caixa(B, (s * (w / 2 + .3), -.1 * n - .02, 0), (.24, .2 * n + .1, h + .05), .03)


def jardim(m, vao):
    m.caixa("grama_chao", (0, 0, -.02), (5.8, 5.8, .06), .02)
    m.meio_fio(5.9, vao=vao, mat="bloco")


def embaixada_1():
    """Casa térrea de quatro colunas com frontão, telhado roxo baixo e leque de três bandeiras."""
    m = Malha(311)
    jardim(m, (-1.0, .9))
    lajes(m, -.75, .75, -2.9, -1.75)
    with m.em(0, .4):
        podio(m, 3.3, 3.5, .3)
        with m.em(0, 0):
            t = templo(m, 2.9, 3.0, .3, 1.1, .6, .8, 4, 2, .15, (.5, .9))
        escada(m, 1.5, .3, 2, -1.8)
        leque(m, 0, -.35, t + .05, "acb", 2.1, 1.12, 1.12, 48)
    m.arbusto(-2.2, -2.1, .3, flores=8)
    m.arbusto(2.2, -2.1, .3, flores=8)
    m.cipreste(2.35, .2, 1.2, .25)
    m.cipreste(2.35, 1.6, 1.2, .25)
    capim(m, 5.4, 150, lambda x, y: abs(x) < 1.8 and y > -1.5 or abs(x) < .9)
    return m


def embaixada_2():
    """Pórtico mais alto sobre pódio, ala lateral com telhado roxo e leque de três bandeiras maiores."""
    m = Malha(312)
    jardim(m, (-1.4, .5))
    lajes(m, -1.2, .3, -2.9, -2.2)
    with m.em(1.75, .85):                             # ala
        podio(m, 2.1, 3.0, .4)
        corpo(m, 1.9, 2.8, .4, 1.3)
        m.caixa(B, (0, 0, 1.7), (2.05, 2.95, .14), .03)
        with m.em(rot=90):                            # cumeeira em X: a água entra por baixo do beiral principal
            telhado(m, 2.85, 1.95, 1.84, .8)
            frontao(m, 2.85, -1.0, 1.84, .8, 1.95)
        for y in (-.75, .55):
            with m.em(.95, y, .85, 90):
                janela(m, .34, .55)
        with m.em(.2, -1.4, .85):
            janela(m, .34, .55)
    with m.em(-.45, .4):
        podio(m, 3.5, 4.0, .5)
        t = templo(m, 3.2, 3.7, .5, 1.75, .72, .95, 4, 3, .18, (.7, 1.35))
        escada(m, 1.7, .5, 3, -2.05)
        leque(m, 0, -.5, t + .05, "acb", 2.4, 1.32, 1.28, 50)
    m.arbusto(-2.5, -2.3, .28, flores=8)
    m.arbusto(1.4, -2.2, .3, flores=8)
    m.arbusto(2.4, -2.2, .28, "folha_escura")
    m.cipreste(2.4, -1.25, 1.3, .25)
    capim(m, 5.4, 130, lambda x, y: y > -1.8 and x < 1.4 or x > .7 and y > -.8 or -1.3 < x < .4)
    return m


def embaixada_3():
    """Palacete de dois andares atravessado no fundo, pórtico de seis colunas na frente e leque de quatro bandeiras no alto."""
    m = Malha(313)
    jardim(m, (-1.5, 1.0))
    lajes(m, -1.25, .85, -2.9, -2.6)
    podio(m, 5.5, 2.5, .55, 0, 1.45)
    W, D, z, h = 5.2, 2.2, .55, 2.2
    with m.em(0, 1.5):                                # bloco de dois andares, cumeeira em X
        corpo(m, W, D, z, h)
        m.caixa(B, (0, 0, z + 1.1), (W + .1, D + .1, .13), .02)
        m.caixa(B, (0, 0, z + h), (W + .2, D + .2, .2), .03, .8)
        zt = z + h + .2
        with m.em(rot=90):
            telhado(m, D + .1, W, zt, .75)
            frontao(m, D + .1, -W / 2 - .04, zt, .75, W)
            for x in (-.6, .6):
                for q in (.36, 1.42):
                    with m.em(x, -W / 2, z + q):
                        janela(m, .34, .5)
        for x in (2.05,):
            for q in (.36, 1.42):
                with m.em(x, -D / 2, z + q):
                    janela(m, .34, .5)
    with m.em(-.2, -.66):
        podio(m, 3.4, 3.0, .6)
        templo(m, 3.1, 2.75, .6, 1.6, .66, 1.0, 6, 2, .165, (.75, 1.2))
        escada(m, 2.0, .6, 3, -1.55)
    leque(m, .1, 1.5, zt + .8, "acdb", 2.3, 1.12, 1.16, 63)
    m.arbusto(-2.4, -2.2, .3, flores=8)
    m.arbusto(2.35, -2.3, .3, flores=8)
    m.arbusto(1.75, -2.45, .24, "folha_escura")
    m.cipreste(2.35, -1.5, 1.4, .26)
    m.cipreste(2.35, -.5, 1.4, .26)
    m.cipreste(-2.4, -.8, 1.4, .26)
    capim(m, 5.4, 110, lambda x, y: y > 0 or -2.0 < x < 1.6)
    return m


PREDIOS = {"embassy-level-1": embaixada_1, "embassy-level-2": embaixada_2, "embassy-level-3": embaixada_3}
