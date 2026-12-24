"""Mercado: praça calçada com barracas e pavilhão quadrado de madeira com cobertura listrada, balcões cheios de mercadoria."""
import math

from mathutils import Matrix, Vector

from castelo import Malha

COR = {
    "marketplace_listra": (.34, .010, .012),
    "marketplace_creme": (.90, .80, .60),
    "marketplace_avesso": (.17, .075, .045),
    "marketplace_laje": (.47, .40, .30),
    "marketplace_junta": (.13, .11, .085),
    "marketplace_laranja": (.86, .27, .02),
    "marketplace_maca": (.55, .025, .015),
    "marketplace_limao": (.80, .58, .05),
    "marketplace_couve": (.20, .42, .06),
    "marketplace_uva": (.15, .035, .16),
    "marketplace_barro": (.48, .17, .07),
    "marketplace_barro_escuro": (.24, .075, .035),
    "marketplace_linho": (.78, .66, .44),
    "marketplace_ocre": (.62, .32, .04),
    "marketplace_vinho": (.24, .02, .05),
}
TIPO = {"marketplace_laje": "bloco"}
FRUTAS = ("marketplace_laranja", "marketplace_maca", "marketplace_limao", "marketplace_couve", "marketplace_uva")


def faixa(i):
    return "marketplace_creme" if i % 2 else "marketplace_listra"


def praca(m, lado=5.72):
    """Piso inteiro de lajes, em fiadas desencontradas."""
    m.caixa("marketplace_junta", (0, 0, -.02), (lado, lado, .06), .02)
    m.meio_fio(5.9)
    n, L = 9, lado - .2
    for j in range(n):
        y, x = -L / 2 + (j + .5) * L / n, -L / 2
        while x < L / 2 - .02:
            w = min(m.r.uniform(.5, .85), L / 2 - x)
            if L / 2 - x - w < .3:
                w = L / 2 - x
            m.caixa("marketplace_laje", (x + w / 2, y, 0), (w - .04, L / n - .04, m.r.uniform(.07, .10)), .025)
            x += w


def aba(m, a, b, mat, alt=.34):
    """Aba arredondada pendurada na borda a-b do toldo."""
    a, b = Vector(a), Vector(b)
    k = 8
    baixo = [a.lerp(b, i / k) - Vector((0, 0, alt * (.45 + .55 * math.sin(math.pi * i / k)))) for i in range(k + 1)]
    cima = [a.lerp(b, i / k) for i in range(k + 1)]
    m.faces(mat, baixo + cima, [(i, i + 1, k + 2 + i, k + 1 + i) for i in range(k)], tom=.7)


def toldo(m, w, y0, z0, y1, z1, n=5):
    """Lona listrada inclinada: beiral baixo em y0 (frente), alto em y1."""
    k = 12
    def p(u, v, o=0):
        return (-w / 2 + u * w, y0 + (y1 - y0) * v, z0 + (z1 - z0) * v - .13 * math.sin(math.pi * v) + o)
    for i in range(n):
        V = [p((i + q) / n, j / k) for j in range(k + 1) for q in (0, 1)]
        m.faces(faixa(i), V, [(2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2) for j in range(k)], tom=.7)
        aba(m, p(i / n, 0), p((i + 1) / n, 0), faixa(i))
    V = [p(q, j / k, -.05) for j in range(k + 1) for q in (0, 1)]
    m.faces("marketplace_avesso", V, [(2 * j + 2, 2 * j + 3, 2 * j + 1, 2 * j) for j in range(k)])
    for q in (0, 1):                      # bainha grossa nas laterais
        for j in range(k):
            m.viga(faixa(0), p(q, j / k, -.02), p(q, (j + 1) / k, -.02), .075, .5)


def monte(m, x, y, z, cor, r=.095, a=3, b=3):
    """Pirâmide de frutas numa caixa rasa."""
    m.caixa("madeira", (x, y, z), (a * 2 * r + .1, b * 2 * r + .1, .1), .015)
    for c in range(min(a, b)):
        for i in range(a - c):
            for j in range(b - c):
                m.bola(cor, (x + (2 * i - a + c + 1) * r, y + (2 * j - b + c + 1) * r, z + .13 + c * r * 1.45), r * 1.03, 8)


def pote(m, x, y, z=0, e=1., cor="marketplace_barro"):
    with m.em(x, y, z, 0, e):
        for r1, r2, a, b in ((.11, .2, 0, .16), (.2, .19, .16, .27), (.19, .09, .27, .39), (.09, .13, .39, .46)):
            m.cil(cor, (0, 0, a), r1, r2, b - a, 14, a > .38, .6)
        m.cil("marketplace_barro_escuro", (0, 0, .455), .1, .1, .012, 12)
        m.cil("marketplace_linho", (0, 0, .19), .204, .2, .045, 14, False)


def rolo(m, x, y, z, cor, L=.62, r=.09):
    """Peça de tecido enrolada, deitada ao longo de Y."""
    antes = m.M
    m.M = antes @ Matrix.Translation((x, y + L / 2, z + r)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    m.cil(cor, (0, 0, 0), r, r, L, 12, True, .7)
    m.cil("madeira_clara", (0, 0, -.04), .03, .03, L + .08, 8)
    m.M = antes


def balcao(m, w, d, h=.72, y=0):
    """Mesa fechada na frente, com tampo grosso."""
    m.caixa("tabua", (0, y, .06), (w - .1, d - .1, h - .06), .02)
    m.caixa("madeira_clara", (0, y, h), (w + .08, d + .08, .09), .025)
    for q in (-1, 1):
        m.caixa("madeira", (q * (w / 2 - .06), y - d / 2 + .03, .06), (.12, .08, h - .06), .015)
    m.caixa("madeira", (0, y - d / 2 + .03, .3), (w - .2, .07, .09), .015)
    return h + .09


def barraca(m, w=2.4, d=1.35, h0=1.75, h1=2.55, n=5, carga="fruta"):
    """Barraca de frente para -Y: quatro mastros, toldo de uma água e balcão."""
    for s in (-1, 1):
        x = s * (w / 2 - .1)
        m.caixa("madeira", (x, -d / 2 + .06, .05), (.12, .12, h0 - .2), .02)
        m.caixa("madeira", (x, d / 2 - .06, .05), (.12, .12, h1 - .24), .02)
        m.viga("madeira", (x, d / 2 - .06, h0 - .2), (x, -d / 2 + .06, h0 - .2), .08)
    toldo(m, w + .16, -d / 2 - .06, h0, d / 2 + .08, h1, n)
    m.viga("madeira", (-w / 2 - .1, d / 2 + .02, h1 - .07), (w / 2 + .1, d / 2 + .02, h1 - .07), .1)
    yb = -d / 2 - .06
    z = balcao(m, w - .3, .8, .62, yb)
    k = max(3, round((w - .4) / .62))
    for i in range(k):
        x = (i - (k - 1) / 2) * (w - .45) / k
        if carga == "fruta":
            monte(m, x, yb - .06, z, FRUTAS[i % 5], .098, 3, 3)
        elif carga == "pote":
            pote(m, x, yb - .22, z, .95, "marketplace_barro" if i % 2 else "marketplace_linho")
            if h0 > 1.5:                 # no toldo baixo a fila de trás furaria a lona
                pote(m, x + .1, yb + .12, z, 1.1, "marketplace_barro_escuro" if i % 2 else "marketplace_barro")
        else:
            c = ("marketplace_ocre", "marketplace_vinho", "marketplace_linho", "marketplace_couve")
            for q, a, b in ((-.1, 0, 0), (.1, 0, 1), (0, .16, 2)):
                rolo(m, x + q, yb - .02, z + a, c[(i + b) % 4])


def cobertura(m, r, z0, z1, n=7, saia=.32):
    """Cobertura quadrada de quatro águas; em cada água, listras paralelas como as do toldo das barracas."""
    def p(u, v, o=0):                      # u de -1 a 1 ao longo do beiral; v = 0 no beiral, 1 no alto
        return (u * r, -r * (1 - v), z0 + (z1 - z0) * v - .10 * math.sin(math.pi * v) + o)
    for lado in range(4):
        with m.em(rot=90 * lado):
            for i in range(n):
                a, b = -1 + 2 * i / n, -1 + 2 * (i + 1) / n
                fim = 1. if a < 0 < b else 1 - min(abs(a), abs(b))
                V = sorted({fim * j / 10 for j in range(11)} | {1 - q for q in (abs(a), abs(b)) if 1 - q < fim})
                corta = lambda u, v: max(v - 1, min(1 - v, u))
                for mat, o in ((faixa(i), 0), ("marketplace_avesso", -.05)):
                    pts = [p(corta(u, v), v, o) for v in V for u in (a, b)]
                    F = [(2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2) for j in range(len(V) - 1)]
                    m.faces(mat, pts, F if o == 0 else [f[::-1] for f in F], tom=.7)
                aba(m, p(a, 0), p(b, 0), faixa(i), saia)
            for j in range(10):               # bainha grossa no espigão
                m.viga("marketplace_listra", p(-1 + j / 10, j / 10, .0), p(-1 + (j + 1) / 10, (j + 1) / 10, .0), .085, .5)


def estrutura(m, r, h, e=.15, z=0, mao=.42):
    """Armação quadrada à vista: quatro esteios, frechais e mãos-francesas; h = topo dos frechais."""
    for lado in range(4):
        with m.em(rot=90 * lado):
            m.caixa("madeira", (-r, -r, z + .05), (e, e, h - z - .05), .02)
            if z == 0:
                m.caixa("bloco", (-r, -r, .05), (e + .16, e + .16, .2), .03)
            m.viga("madeira", (-r - .12, -r, h - e / 2), (r + .12, -r, h - e / 2), e)
            for s in (-1, 1):
                m.viga("madeira", (s * r, -r, h - e - mao), (s * (r - mao), -r, h - e), e * .7)


def balcoes(m, r, h=.66, d=.62, k=3):
    """Balcões de fruta nas duas faces visíveis e pilha de caixas no meio."""
    for lado, x in ((0, 0), (90, 0)):
        with m.em(rot=lado):
            z = balcao(m, 2 * r - .3, d, h, -r + d / 2 - .06)
            passo = (2 * r - .4) / k
            for i in range(k):
                monte(m, (i - (k - 1) / 2) * passo, -r + d / 2 - .08, z, FRUTAS[(i + 2 * (lado > 0)) % 5], .083, 3, 3)
    m.caixote(-.1, .1, .05, .55, 0)


def galeria(m, r, z, h=.5):
    """Andar de cima: assoalho em balanço, guarda-corpo e tecidos à venda pendurados nele."""
    q = r + .2
    for lado in range(2):
        with m.em(rot=90 * lado):
            for i in range(5):
                x = -r + i * r / 2
                m.viga("madeira", (x, -q - .08, z - .13), (x, q, z - .13), .12)
    t = 10
    for i in range(t):
        m.caixa("madeira_clara", (-q + (i + .5) * 2 * q / t, 0, z - .06), (2 * q / t - .02, 2 * q, .1), .015)
    for lado in range(4):
        with m.em(rot=90 * lado):
            for i in range(7):
                m.caixa("madeira", (-q + .05 + i * (2 * q - .1) / 6, -q + .05, z), (.08, .08, h), .015)
            m.viga("madeira_clara", (-q, -q + .05, z + h), (q, -q + .05, z + h), .11)
    cores = ("marketplace_ocre", "marketplace_couve", "marketplace_linho", "marketplace_vinho")
    for lado in range(2):
        with m.em(rot=90 * lado):
            for i in range(2):
                x, cor = (i - .5) * 1.25, cores[(i + 2 * lado) % 4]
                m.caixa(cor, (x, -q + .03, z - .28), (.62, .17, h + .36), .03, .7)
                m.caixa("marketplace_creme" if cor != "marketplace_linho" else "marketplace_vinho", (x, -q + .03, z - .17), (.625, .18, .08), .01, .7)


def ponteira(m, z, alt=.6, comp=.75, larg=.3):
    m.cil("ouro", (0, 0, z - .1), .13, .05, .2, 10)
    with m.em(0, 0, z):
        m.flamula(alt, comp, larg, pano="marketplace_listra")


def cesto(m, x, y, cor, r=.24):
    m.cil("palha", (x, y, .08), r * .78, r, .24, 14)
    m.cil("madeira_clara", (x, y, .29), r * 1.05, r * 1.05, .05, 14)
    for i in range(6):
        a = i * math.pi / 3
        m.bola(cor, (x + r * .56 * math.cos(a), y + r * .56 * math.sin(a), .38), r * .36, 8)
    m.bola(cor, (x, y, .47), r * .38, 8)


def saco(m, x, y, cor, e=1.):
    m.bola("marketplace_linho", (x, y, .08 + .2 * e), (.2 * e, .2 * e, .23 * e), 10, .4)
    m.cil("marketplace_linho", (x, y, .08 + .32 * e), .15 * e, .18 * e, .12 * e, 12, tom=.8)
    m.bola(cor, (x, y, .08 + .43 * e), (.15 * e, .15 * e, .07 * e), 10)


def tapete(m, x, y, rot=0, w=1.5, d=.95):
    """Pano no chão com potes em exposição."""
    with m.em(x, y, .1, rot):
        m.caixa("marketplace_vinho", (0, 0, 0), (w, d, .035), .01, .6)
        for q in (-1, 1):
            m.caixa("marketplace_linho", (q * (w / 2 - .1), 0, .005), (.08, d, .035), .008)
        for i, (a, b, e) in enumerate(((-.42, .16, 1.2), (.02, .2, 1.45), (.42, .14, 1.1), (-.2, -.24, .85), (.24, -.24, .9))):
            pote(m, a, b, .035, e, ("marketplace_barro", "marketplace_linho", "marketplace_barro_escuro")[i % 3])


def mercado_1():
    """Praça calçada com um pavilhão quadrado pequeno, de madeira aberta, e uma barraca de fruta, os dois de cobertura listrada."""
    m = Malha(601)
    praca(m)
    with m.em(-.55, .85, 0):
        estrutura(m, .95, 1.78, .12, mao=.3)
        cobertura(m, 1.2, 1.8, 3.15, 5, .26)
        balcoes(m, .95, .56, .55, 2)
        ponteira(m, 3.15, .35, .5, .22)
    with m.em(-1.35, -1.75, 0):
        barraca(m, 2.2, 1.2, 1.35, 1.95, 5, "fruta")
    m.caixote(1.7, 1.2, .08, .42, 12)
    m.caixote(2.2, 1.3, .08, .36, -8)
    m.barril(1.95, .55, .08, .2, .46)
    cesto(m, 1.0, -1.5, "marketplace_laranja")
    cesto(m, 1.55, -1.75, "marketplace_couve")
    saco(m, .45, -2.1, "marketplace_limao")
    return m


def mercado_2():
    """Praça com pavilhão quadrado mais alto no meio e duas barracas, de fruta e de tecido, todos de cobertura listrada."""
    m = Malha(602)
    praca(m)
    with m.em(-.85, .9, 0):
        estrutura(m, 1.15, 2.45, .15)
        cobertura(m, 1.48, 2.48, 4.3, 7, .3)
        balcoes(m, 1.15, .64)
        ponteira(m, 4.3, .45, .62, .27)
    with m.em(-1.4, -1.75, 0):
        barraca(m, 2.4, 1.3, 1.5, 2.2, 5, "fruta")
    with m.em(1.75, 1.45, 0, 90):
        barraca(m, 2.4, 1.3, 1.5, 2.2, 5, "tecido")
    tapete(m, 1.65, -1.75)
    cesto(m, .35, -2.3, "marketplace_laranja")
    saco(m, .4, -1.72, "marketplace_limao")
    m.barril(2.4, -.2, .08, .19, .44)
    return m


def mercado_3():
    """Praça tomada por um pavilhão de feira quadrado, de madeira aberta e dois andares, com cobertura listrada de quatro águas; barracas de fruta e tecido e balcão de potes em volta."""
    m = Malha(603)
    praca(m)
    with m.em(-.95, .95, 0):
        estrutura(m, 1.42, 2.2, .18)
        balcoes(m, 1.42, .7, .66)
        galeria(m, 1.42, 2.33)
        estrutura(m, 1.42, 3.88, .15, 2.33, .34)
        for x, y, cor in ((-.5, -.5, "marketplace_laranja"), (.45, -.55, "marketplace_limao"), (.5, .45, "marketplace_maca")):
            with m.em(0, 0, 2.28):
                cesto(m, x, y, cor, .3)
        cobertura(m, 1.86, 3.9, 5.8, 7, .3)
        ponteira(m, 5.8, .42, .7, .3)
    with m.em(-1.45, -1.8, 0):
        barraca(m, 2.45, 1.3, 1.6, 2.35, 5, "fruta")
    with m.em(1.8, 1.45, 0, 90):
        barraca(m, 2.45, 1.3, 1.6, 2.35, 5, "tecido")
    with m.em(1.6, -1.95, 0):                # balcão baixo e sem toldo: não tapa o pavilhão
        z = balcao(m, 1.6, .75, .5)
        for i, cor in enumerate(("marketplace_barro", "marketplace_linho", "marketplace_barro_escuro")):
            pote(m, (i - 1) * .5, -.08, z, 1.15, cor)
    cesto(m, .3, -2.35, "marketplace_laranja", .22)
    cesto(m, 2.42, -.2, "marketplace_couve", .22)
    return m


PREDIOS = {"marketplace-level-1": mercado_1, "marketplace-level-2": mercado_2, "marketplace-level-3": mercado_3}
ESCALA = {n: 1.02 for n in PREDIOS}
