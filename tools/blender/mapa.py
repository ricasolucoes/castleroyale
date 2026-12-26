"""Peças do Mundo: chão, manchas de terreno, água, estrada, relevo, árvores e castelos. Carregado por castelo.py.

Uma casa do mapa tem CELULA (10) unidades de largura e 256 px. O chão é plano e visto de cima; o que tem altura
usa a câmera dos prédios, com `base` no ponto em que toca o chão. As manchas não têm contorno de casa: passam
dela e se desfazem, e assim casas vizinhas do mesmo terreno formam uma área só. montagem.py junta tudo em
map_sprites.png e grava as posições. Campos de PECAS: ver cidade.py.
"""
import math
import random

import bpy
import numpy as np
from mathutils import Vector, noise

from aliado import castelo_aliado
from castelo import CELULA, PRADO, PREDIOS, SEN_ELEV, TIPO, COR, Malha, Nos, capim, desfazer, esc

COR.update({"mapa_telha": (.30, .062, .022), "mapa_pano": (.42, .03, .018), "mapa_telha_verde": (.03, .15, .085), "mapa_pano_verde": (.02, .20, .10)})
TIPO.update({"mapa_telha": "telha", "mapa_telha_verde": "telha", "mapa_pano": "pano", "mapa_pano_verde": "pano"})

MATA = (.034, .068, .022)
COLINA = (.142, .142, .044)
ROCHA = (.135, .130, .122)
AGUA = (.022, .115, .165)
AREIA = (.30, .235, .13)
ESTRADA = (.27, .195, .11)


def _pintar(nome, cores, escalas, rel=.4, rug=.9, some=None, neve=False, pe=None, encosta=(.28, .5), chao=None):
    """Material de chão: a primeira cor, com manchas das outras. some = (dentro, fora, ondas, achatado) do contorno.

    neve = altura em que ela começa; pe = alturas entre as quais a rocha vira grama."""
    if nome in bpy.data.materials:
        return
    mat = bpy.data.materials.new(nome)
    mat.use_nodes = True
    N = Nos(mat)
    geo = N.n("NewGeometry")
    pos = geo.outputs["Position"]
    ruido = lambda e, d=5.: N.n("TexNoise", Vector=pos, Scale=e, Detail=d, Roughness=.62).outputs[0]
    c = N.mistura(N.faixa(ruido(.8), .35, .65), esc(cores[0], .8), esc(cores[0], 1.2))
    for cor, e in zip(cores[1:], escalas):
        c = N.mistura(N.faixa(ruido(e), .5, .66, 0, .75), c, cor)
    c = N.mistura(N.faixa(ruido(5.), .52, .72, 0, .5), c, esc(cores[0], .55))
    if neve:                                 # só no alto e onde a encosta não é a pique
        z = N.n("SeparateXYZ", i0=pos).outputs[2]
        n = N.n("SeparateXYZ", i0=geo.outputs["Normal"]).outputs[2]
        alto = N.faixa(N.conta("ADD", z, N.conta("MULTIPLY", ruido(1.1), 2.2)), neve, neve + .5)
        c = N.mistura(N.conta("MULTIPLY", alto, N.faixa(n, *encosta)), c, (.80, .84, .90))
        c = N.mistura(N.faixa(z, *(pe or (1.1, .1)), 0, .85), c, chao or esc(PRADO, .9))
    b = N.n("BsdfPrincipled", Base_Color=c, Roughness=rug, Normal=N.n("Bump", Strength=rel, Distance=.12, Height=ruido(2.6)).outputs[0])
    N.n("OutputMaterial", i0=b.outputs[0])
    if some:
        desfazer(mat, *some[:2], ondas=some[2], achatado=SEN_ELEV if some[3] is True else some[3] or 1., quadrado=False)


def _materiais():
    _pintar("mapa_prado", (PRADO, esc(PRADO, 1.35), (.15, .15, .05), esc(PRADO, .68)), (.35, .55, 1.1), .5)
    _pintar("mapa_mata", (MATA, esc(MATA, .6), esc(PRADO, .7)), (.9, 1.7), .8, some=(4.6, 7.6, 1.5, True))
    _pintar("mapa_colina", (COLINA, esc(PRADO, 1.1), esc(COLINA, 1.25)), (.6, 1.4), .6, some=(4.2, 7.6, 1.6, True))
    _pintar("mapa_rocha", (ROCHA, (.17, .15, .10), esc(PRADO, .75)), (.7, 1.6), 1., some=(4.2, 7.6, 1.6, True))
    _pintar("mapa_areia", (AREIA, esc(AREIA, .7), esc(PRADO, 1.)), (1.4, 2.4), .5, some=(4.5, 5.5, .5, True))
    _pintar("mapa_agua", (AGUA, esc(AGUA, 1.12), esc(AGUA, .92)), (.5, .9), .1, .3, some=(3.7, 4.6, .3, True))
    _pintar("mapa_estrada", (ESTRADA, esc(ESTRADA, 1.3), esc(ESTRADA, .65)), (1.2, 2.2), .5, some=(.9, 1.9, .35, True))
    _pintar("relevo_colina", ((.135, .160, .042), esc(PRADO, 1.2), COLINA, (.24, .19, .085)), (.5, .8, 1.3), .5, some=(3.9, 4.7, .5, False))
    _pintar("relevo_rocha", ((.165, .175, .20), (.24, .245, .26), (.085, .09, .105)), (.6, 1.3), 1., some=(4.1, 4.9, .5, False), neve=3.3)
    cascalho = (.115, .118, .075)              # entre a rocha e a grama, como a mancha do chão
    rocha = ((.165, .175, .20), (.24, .245, .26), (.085, .09, .105))
    _pintar("relevo_serra", rocha, (.42, 1.), 1., some=(7.8, 10.2, 1., .9), neve=5.7, pe=(1.6, 0), encosta=(.2, .4), chao=cascalho)
    _pintar("relevo_penhasco", rocha, (.55, 1.2), 1., some=(5.2, 6.7, .8, .9), neve=6., pe=(1.3, 0), encosta=(.2, .4), chao=cascalho)
    _pintar("relevo_pedreira", rocha, (.7, 1.4), 1., some=(3., 4., .6, .9), neve=9., pe=(.9, 0), chao=cascalho)
    campo = ((.135, .160, .042), esc(PRADO, 1.2), COLINA, (.20, .175, .07))
    _pintar("relevo_lomba", campo, (.35, .6, 1.), .5, some=(8.4, 11., 1.1, 1.25))
    _pintar("relevo_outeiro", campo, (.45, .7, 1.2), .5, some=(4.6, 6.4, .8, 1.1))


def _plano(mat, meia):
    def modelo():
        m = Malha(1)
        _materiais()
        x, y = meia, meia / SEN_ELEV
        m.faces(mat, [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0)], [(0, 1, 2, 3)])
        return m
    return modelo


def mancha(mat, descricao, semente, meia=8.5, tufos=0):
    base = _plano(mat, meia)

    def modelo():
        m = base()
        R = random.Random(semente)
        m.r = R
        # o ruído do material é do mundo: outra mancha do mesmo terreno anda com a malha e o centro fica no objeto
        for _ in range(tufos):
            a, d = R.uniform(0, 6.283), 6.3 * R.random() ** .5
            with m.em(d * math.cos(a), d * math.sin(a) / SEN_ELEV, 0, 0, 1.8):
                capim(m, .1, 2)
        return m
    modelo.__doc__ = descricao
    return modelo


def _relevo(m, mat, altura, n=150, meia=5.):
    q = np.linspace(-meia, meia, n)
    V = [(x, y, altura(x, y)) for y in q for x in q]
    m.faces(mat, V, [(j * n + i, j * n + i + 1, j * n + n + i + 1, j * n + n + i) for j in range(n - 1) for i in range(n - 1)], tom=.5)


def _pedras(m, n, r0, r1, t=(.18, .5)):
    for _ in range(n):
        a, d, q = m.r.uniform(0, 6.283), m.r.uniform(r0, r1), m.r.uniform(*t)
        m.caixa("bloco_escuro", (d * math.cos(a), d * math.sin(a), -.04), (q, q * .8, q * .7), q * .25, torto=3)


def colinas(semente, cumes):
    def modelo():
        """Colinas de grama seca, com pedras e moitas."""
        m = Malha(semente)
        _materiais()

        def h(x, y):
            z = max(a * math.exp(-((x - u) ** 2 + (y - v) ** 2) / (2 * s * s)) for u, v, a, s in cumes)
            z += .28 * noise.fractal(Vector((x * .7, y * .7, semente)), 1., 2., 4) * min(1, z)
            r = math.hypot(x, y)
            return max(0, z * min(1, max(0, (4.9 - r) / 1.6)))
        _relevo(m, "relevo_colina", h)
        for _ in range(9):
            a, d = m.r.uniform(0, 6.283), m.r.uniform(1.2, 3.9)
            x, y = d * math.cos(a), d * math.sin(a)
            m.arbusto(x, y, m.r.uniform(.25, .42), m.r.choice(["folha", "folha_escura"]), z=h(x, y) - .05)
        _pedras(m, 12, 2.6, 4.2)
        return m
    return modelo


def montanhas(semente, picos):
    def modelo():
        """Montanhas de rocha com neve no cume e pinheiros no pé."""
        m = Malha(semente)
        _materiais()

        def h(x, y):
            z = 0
            for u, v, a, s in picos:
                r = math.hypot(x - u, y - v)
                crista = noise.ridged_multi_fractal(Vector((x * .42, y * .42, semente + u)), .8, 2.2, 6, 1., 2.)
                z = max(z, a * max(0, 1 - r / s) ** .92 * (.34 + .46 * crista))
            z += .26 * noise.fractal(Vector((x * 1.5, y * 1.5, semente)), .8, 2.1, 4) * min(1, z)
            return max(0, z * min(1, max(0, (4.95 - math.hypot(x, y)) / 1.1)))
        _relevo(m, "relevo_rocha", h, 210)
        for _ in range(15):
            a = m.r.uniform(math.pi * 1.0, math.pi * 2.0)
            x, y = 4.0 * math.cos(a) + m.r.gauss(0, .3), 4.0 * math.sin(a) + m.r.gauss(0, .3)
            m.cipreste(x, y, m.r.uniform(1.3, 2.1), m.r.uniform(.32, .42), h(x, y) - .1)
        _pedras(m, 14, 3.4, 4.5, (.25, .65))
        return m
    return modelo


def _longe(x, y, a, b):
    """Distância de (x, y) ao trecho a-b, e a que parte dele fica o ponto mais perto."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = min(1, max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy or 1)))
    return math.hypot(x - a[0] - t * dx, y - a[1] - t * dy), t


def serra(mat, semente, cristas, meia, passo, pinheiros=(), blocos=0):
    """cristas = linhas de cumeada, cada uma ((x, y, altura, meia-largura), ...)."""
    def modelo():
        """Trecho de serra: cumeadas de rocha que descem até sumir no chão, para se emendar com as vizinhas."""
        m = Malha(semente)
        _materiais()

        def h(x, y):
            u = x + 1.3 * noise.noise(Vector((x * .22, y * .22, semente + 7.)))
            v = y + 1.3 * noise.noise(Vector((x * .22, y * .22, semente + 19.)))
            sulco = noise.ridged_multi_fractal(Vector((x * passo, y * passo, semente)), .8, 2.2, 6, 1., 2.)
            z = 0
            for linha in cristas:
                for a, b in zip(linha, linha[1:] or linha):
                    d, t = _longe(u, v, a, b)
                    s = a[3] + (b[3] - a[3]) * t
                    if d < s:
                        z = max(z, (a[2] + (b[2] - a[2]) * t) * (1 - d / s) * (.4 + .46 * sulco))
            z += .3 * noise.fractal(Vector((x * 1.2, y * 1.2, semente)), .8, 2.1, 4) * min(1, z)
            r = math.hypot(x, y) + 1.6 * noise.noise(Vector((x * .3, y * .3, semente + 31.)))
            return max(0, z * min(1, max(0, (meia * .97 - r) / (meia * .3))))
        _relevo(m, mat, h, round(24 * meia), meia)
        for x, y, n in pinheiros:                # grupos na encosta, nunca em roda
            for _ in range(n):
                px, py = x + m.r.gauss(0, .8), y + m.r.gauss(0, .8)
                m.cipreste(px, py, m.r.uniform(1.5, 2.6), m.r.uniform(.36, .5), h(px, py) - .15)
        for _ in range(blocos):
            a, d, q = m.r.uniform(0, 6.283), meia * m.r.uniform(.5, .8), m.r.uniform(.3, .8)
            x, y = d * math.cos(a), d * math.sin(a)
            m.caixa("bloco_escuro", (x, y, h(x, y) - .1), (q, q * .8, q * .7), q * .25, torto=3)
        return m
    return modelo


def lombas(mat, semente, dorsos, meia, moitas=6, blocos=4):
    """dorsos = trechos de lomba (x0, y0, x1, y1, altura, meia-largura)."""
    def modelo():
        """Colinas largas e baixas, que somem na grama e se emendam com as vizinhas."""
        m = Malha(semente)
        _materiais()

        def h(x, y):
            soma = 0.
            for x0, y0, x1, y1, a, s in dorsos:
                d, _ = _longe(x, y, (x0, y0), (x1, y1))
                soma += (a * math.exp(-d * d / (2 * s * s))) ** 3
            z = soma ** (1 / 3)
            z += .3 * noise.fractal(Vector((x * .4, y * .4, semente)), 1., 2., 4) * min(1, z)
            return max(0, z * min(1, max(0, (meia - math.hypot(x, y * 1.15)) / (meia * .4))))
        _relevo(m, mat, h, round(17 * meia), meia)
        for _ in range(moitas):
            a, d = m.r.uniform(0, 6.283), meia * .72 * m.r.random() ** .5
            x, y = d * math.cos(a), d * math.sin(a) / 1.15
            for _ in range(m.r.randint(1, 3)):
                u, v = x + m.r.gauss(0, .5), y + m.r.gauss(0, .5)
                m.arbusto(u, v, m.r.uniform(.3, .55), m.r.choice(["folha", "folha_escura"]), z=h(u, v) - .05)
        for _ in range(blocos):
            a, d, q = m.r.uniform(0, 6.283), meia * m.r.uniform(.2, .7), m.r.uniform(.25, .55)
            x, y = d * math.cos(a), d * math.sin(a) / 1.15
            m.caixa("bloco_escuro", (x, y, h(x, y) - .06), (q, q * .8, q * .7), q * .25, torto=3)
        return m
    return modelo


def mata(semente, pinheiros):
    def modelo():
        """Mata fechada, de copas em alturas diferentes."""
        m = Malha(semente)
        R = m.r
        lugares = []
        while len(lugares) < 26:
            x, y = R.uniform(-4.7, 4.7), R.uniform(-6.6, 6.4)
            if all(math.hypot(x - a, y - b) > 1.35 for a, b in lugares):
                lugares.append((x, y))
        for x, y in lugares:
            if R.random() < pinheiros:
                m.cipreste(x, y, R.uniform(3.4, 5.0), R.uniform(.85, 1.1))
            else:
                m.arvore(x, y, R.uniform(2.6, 3.6), R.uniform(1.0, 1.3))
        for _ in range(10):
            m.arbusto(R.uniform(-4.4, 4.4), R.uniform(-5.6, 5.4), R.uniform(.3, .5), R.choice(["folha", "folha_escura"]))
        return m
    return modelo


def bosque(semente, raio, n, pinheiros, alto=1.):
    def modelo():
        """Arvoredo redondo, mais baixo e ralo na beira, para o contorno da mata."""
        m = Malha(semente)
        R = m.r
        lugares = []
        while len(lugares) < n:
            a, d = R.uniform(0, 6.283), raio * R.random() ** .5
            x, y = d * math.cos(a), d * math.sin(a) / SEN_ELEV
            if all(math.hypot(x - u, y - v) > 1.12 for u, v, _ in lugares):
                lugares.append((x, y, alto * (1.06 - .3 * d / raio)))
        for x, y, k in lugares:
            if R.random() < pinheiros:
                m.cipreste(x, y, k * R.uniform(3.4, 4.8), k * R.uniform(.85, 1.1))
            else:
                m.arvore(x, y, k * R.uniform(2.6, 3.5), k * R.uniform(1.0, 1.25))
        for _ in range(3 + n // 2):
            a, d = R.uniform(0, 6.283), raio * R.uniform(.7, 1.25)
            m.arbusto(d * math.cos(a), d * math.sin(a) / SEN_ELEV, R.uniform(.26, .46), R.choice(["folha", "folha_escura"]))
        return m
    return modelo


def juncos(semente):
    def modelo():
        """Juncos e seixos da beira do rio."""
        m = Malha(semente)
        R = m.r
        for _ in range(5):
            x, y, q = R.uniform(-1.3, 1.3), R.uniform(-.9, .5), R.uniform(.28, .62)
            m.caixa("bloco_escuro", (x, y, -.05), (q, q * .85, q * .6), q * .25, torto=3)
        for _ in range(9):
            with m.em(R.uniform(-1.2, 1.2), R.uniform(-.5, .8), 0, 0, R.uniform(4., 6.5)):
                capim(m, .06, 2, mat="folha_escura")
        m.arbusto(R.uniform(-.9, .9), .6, .34, "folha_escura")
        return m
    return modelo


def arvores_soltas():
    """Duas árvores e uma moita no campo."""
    m = Malha(4101)
    m.arvore(-.9, .5, 2.9, 1.1)
    m.arvore(1.1, -.4, 2.2, .85)
    m.arbusto(-.1, -1.2, .4, "folha", 5)
    m.arbusto(2.1, .5, .32, "folha_escura")
    return m


def pedras_do_campo():
    """Pedras e moitas floridas no campo."""
    m = Malha(4102)
    _pedras(m, 7, .1, 1.3, (.4, 1.1))
    m.arbusto(-1.4, -.5, .42, "folha", 7)
    m.arbusto(1.2, .7, .36, "folha_escura", 3)
    return m


def castelo(predio, troca, descricao):
    def modelo():
        m = PREDIOS[predio]()
        for a, b in troca.items():
            if a in m.g:
                V, F, U, T = m.g.pop(a)
                v0, fs, uv, tons = m.g.setdefault(b, ([], [], [], []))
                n = len(v0)
                v0 += V
                fs += [tuple(n + i for i in f) for f in F]
                uv += U
                tons += T
        return m
    modelo.__doc__ = descricao
    return modelo


def ponte(sentido, casas=1):
    """Ponte de pedra com piso de tábuas. A estrada corre em s, no comprimento, e entra no nível do chão nas duas pontas.

    O chão do mapa é visto de cima e a câmera achata a profundidade: de norte a sul o comprimento é dividido por
    SEN_ELEV, e de oeste a leste a largura. Assim a ponte cobre as mesmas casas e a mesma estrada nos dois sentidos."""
    ns = sentido == "ns"
    ao_longo, atraves = (1 / SEN_ELEV, 1) if ns else (1, 1 / SEN_ELEV)
    fim = (casas * 5 + .95) * ao_longo                # .95 além da casa, em cima da estrada do vizinho
    subida, topo = 5.4 * ao_longo, 2.0 if ns else 2.5
    piso, mureta = 1.62 * atraves, .5 * (1.15 if ns else 1.4)
    fora = piso + mureta

    def z(s):
        return .06 + topo * math.sin(math.pi / 2 * min(1, max(0, fim - abs(s)) / subida))

    def modelo():
        m = Malha(4500 + casas + 10 * ns)
        _materiais()
        _pintar("mapa_rampa", (ESTRADA, esc(ESTRADA, 1.3), esc(ESTRADA, .65)), (1.2, 2.2), .5)
        R = m.r

        def trecho(mat, s0, s1, t0, t1, baixo, alto, tom=None):
            """Bloco entre s0 e s1 que acompanha a curva: baixo e alto são funções de s."""
            V = [(s, t, f(s)) for s in (s0, s1) for t, f in ((t0, baixo), (t1, baixo), (t1, alto), (t0, alto))]
            m.faces(mat, V, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (3, 7, 6, 2), (0, 4, 7, 3), (1, 2, 6, 5)], tom=tom)

        meio_vao = 3.45 * ao_longo                     # um arco por casa; o pilar cai na divisa
        centros = [(2 * i + 1 - casas) * 5 * ao_longo for i in range(casas)]

        def vao(s):
            c = min(centros, key=lambda c: abs(c - s))
            u = abs(s - c) / meio_vao
            return max(-.02, (topo - .42) * math.sqrt(max(0, 1 - u * u)) - .02) if u < 1 else -.02
        with m.em(rot=90 if ns else 0):
            n = round(fim * 2 / .3)
            for i in range(n):
                a, b = -fim + 2 * fim * i / n, -fim + 2 * fim * (i + 1) / n
                if vao((a + b) / 2) > 0:               # abóbada e paredes, abertas no arco
                    trecho("pedra", a, b, -fora, fora, lambda s: min(vao(s), z(s) - .3), lambda s: z(s) - .08, .5)
                else:
                    trecho("pedra", a, b, -fora, fora, lambda s: -.05, lambda s: max(-.02, z(s) - .08), .5)
            for c in centros:                          # aduelas do arco nas duas faces
                q = [c + meio_vao * math.cos(math.pi * k / 13) for k in range(14)]
                for a, b in zip(q, q[1:]):
                    for lado in (-1, 1):
                        m.viga("bloco", (a, lado * (fora + .03), max(0, vao(a))), (b, lado * (fora + .03), max(0, vao(b))), .34)
            p = .625 * ao_longo                        # 16 tábuas e 10 capas por casa: os cortes de montagem.py se encaixam
            tabuas = int((fim - 1.5 * ao_longo) / p)
            d = fim - tabuas * p                       # terra da estrada na entrada, tábuas depois dela
            for lado in (-1, 1):
                for k in range(8):
                    a, b = sorted((lado * (fim - d * k / 8), lado * (fim - d * (k + 1) / 8)))
                    trecho("mapa_rampa", a, b, -piso, piso, lambda s: z(s) - .1, lambda s: z(s) + .02, .5)
            for i in range(-tabuas, tabuas):
                a, h, j = i * p, R.uniform(0, .05), R.uniform(0, .12)
                trecho("tabua", a + .05 * ao_longo, a + p - .05 * ao_longo, -piso - j, piso + j, lambda s: z(s) - .1, lambda s: z(s) + .08 + h)
            capas = [i * ao_longo for i in range(-5 * casas, 5 * casas + 1)]
            capas = [.7 * ao_longo - fim, *capas, fim - .7 * ao_longo]
            for lado in (-1, 1):                       # muretas, com capa mais clara e larga
                t0, t1 = sorted((lado * piso, lado * fora))
                for a, b in zip(capas, capas[1:]):
                    trecho("pedra", a, b, t0, t1, lambda s: z(s) - .2, lambda s: z(s) + .5, .5)
                    trecho("bloco", a + .03, b - .03, t0 - .08, t1 + .08, lambda s: z(s) + .5, lambda s: z(s) + .72)
                t = lado * (piso + mureta / 2)
                pilares = [(-fim + .5 * ao_longo, .95), (fim - .5 * ao_longo, .95)]
                pilares += [(c + 5 * ao_longo, .5) for c in centros[:-1]]
                for s, h in pilares:
                    lx, ly = (1.0, 1.0) if ns else (1.0, 1.25)
                    pe = z(s)
                    m.caixa("bloco", (s, t, -.05), (lx, ly, pe + h + .05), .05)
                    m.caixa("bloco", (s, t, pe + h), (lx + .24, ly + .24, .2), .05)
                    m.caixa("pedra_escura", (s, t, pe + h + .2), (lx * .6, ly * .6, .22), .08)
                for c in centros[:-1]:                 # talha-mar do pilar no meio do rio
                    m.cil("pedra_escura", (c + 5 * ao_longo, lado * fora, -.05), .95, .7, topo * .62, 10)
            for sx in (-1, 1):                         # pedras e capim na margem, fora da estrada
                for lado in (-1, 1):
                    for _ in range(3):
                        s, t, q = sx * (fim - R.uniform(.4, 1.9) * ao_longo), lado * (fora + R.uniform(.25, .8) * atraves), R.uniform(.25, .55)
                        m.caixa("bloco_escuro", (s, t, -.04), (q, q * .8, q * .7), q * .25, torto=3)
                    with m.em(sx * (fim - .5 * ao_longo), lado * (fora + .55 * atraves), 0, 0, 1.8):
                        capim(m, .15, 4)
        return m
    modelo.__doc__ = f"Ponte de pedra e tábuas, estrada {'norte-sul' if ns else 'oeste-leste'}, {'uma casa' if casas == 1 else f'{casas} casas, cortada em pontas e meio por montagem.py'}."
    return modelo


VERMELHO = {"ardosia": "mapa_telha", "bloco_ardosia": "mapa_telha", "azul": "mapa_pano", "azul_tinta": "mapa_pano"}


def _chao():
    """Campo do Mundo visto de cima, com tufos, flores e pedrisco."""
    m = Malha(4001)
    _materiais()
    R = m.r
    m.faces("mapa_prado", [(-40, -60, 0), (40, -60, 0), (40, 60, 0), (-40, 60, 0)], [(0, 1, 2, 3)])
    for _ in range(3000):
        x, y = R.uniform(-26, 26), R.uniform(-43, 43)
        if math.sin(.5 * x + 1.3 * math.sin(.25 * y)) + math.sin(.35 * y - .3 * x) > R.uniform(-1.6, .9):
            with m.em(x, y, 0, 0, 2.2):
                capim(m, .1, 2)
    for _ in range(90):
        x, y = R.uniform(-26, 26), R.uniform(-43, 43)
        for _ in range(R.randint(2, 5)):
            m.bola("flor", (x + R.gauss(0, .5), y + R.gauss(0, .7), .1), .075, 5)
    return m


ALTO, LARGO = dict(px=(320, 384), larg=12.5, base=4.3), dict(px=(448, 448), larg=17.5)
SERRA, PENHASCO, ESPORAO = dict(px=(448, 448), larg=25., base=8.4), dict(px=(288, 288), larg=16., base=5.6), dict(px=(192, 160), larg=10., base=3.6)
LOMBA, OUTEIRO = dict(px=(448, 288), larg=25., base=7.4), dict(px=(256, 192), larg=14.5, base=4.6)
PLANO = dict(px=(448, 448), larg=17.5, base=8.75, plana=True)
PECAS = {
    "map_ground": dict(modelo=_chao, px=(1280, 1280), larg=50., base=0, opaca=True, qualidade=95),
    "map_patch_forest": dict(modelo=mancha("mapa_mata", "Chão de mata, de beira irregular.", 1, tufos=160), **PLANO),
    "map_patch_hills": dict(modelo=mancha("mapa_colina", "Chão de colina, de beira irregular.", 2, tufos=110), **PLANO),
    "map_patch_mountains": dict(modelo=mancha("mapa_rocha", "Chão de rocha, de beira irregular.", 3, tufos=40), **PLANO),
    "map_shore": dict(modelo=mancha("mapa_areia", "Margem de areia.", 4, 6.5), plana=True, px=(320, 320), larg=12.5, base=6.25),
    "map_water": dict(modelo=mancha("mapa_agua", "Água do rio.", 5, 6.), plana=True, px=(320, 320), larg=12.5, base=6.25),
    "map_road": dict(modelo=mancha("mapa_estrada", "Terra batida da estrada.", 6, 3.), plana=True, px=(128, 128), larg=5., base=2.5),
    "map_forest_a": dict(modelo=mata(4201, .35), **ALTO),
    "map_forest_b": dict(modelo=mata(4202, .75), **ALTO),
    "map_forest_c": dict(modelo=mata(4203, .1), **ALTO),
    **{f"map_grove_{l}": dict(modelo=bosque(4210 + i, 2.4, 12, p), px=(256, 288), larg=10., base=3.8) for i, (l, p) in enumerate((("a", .3), ("b", .7), ("c", .12)))},
    **{f"map_copse_{l}": dict(modelo=bosque(4220 + i, 1.3, 4, p, .86), px=(192, 192), larg=7.5, base=2.4) for i, (l, p) in enumerate((("a", .35), ("b", .8), ("c", 0.)))},
    **{f"map_reeds_{l}": dict(modelo=juncos(4230 + i), px=(128, 128), larg=5., base=1.8) for i, l in enumerate("ab")},
    "map_hills_a": dict(modelo=colinas(4301, ((-1.3, .5, 3.5, 1.45), (1.7, -.4, 2.5, 1.2), (-.2, -2.2, 1.3, 1.))), **ALTO),
    "map_hills_b": dict(modelo=colinas(4302, ((1.2, 1.1, 3.8, 1.5), (-1.7, -.5, 2.8, 1.25), (.7, -2.1, 1.5, 1.))), **ALTO),
    "map_mountains_a": dict(modelo=montanhas(4401, ((-.5, .5, 7.2, 4.4), (2.2, -.8, 4.3, 2.8), (-2.6, -1.2, 3.6, 2.4))), **ALTO),
    "map_mountains_b": dict(modelo=montanhas(4402, ((1.0, .6, 6.8, 4.2), (-2.0, .1, 5.4, 3.0), (.2, -2.2, 2.8, 2.2))), **ALTO),
    "map_range_a": dict(modelo=serra("relevo_serra", 4411, (((-8, 3.5, 4.7, 4.0), (-3.5, 1.5, 13.3, 6.8), (0, 2.8, 7.0, 4.6), (3.2, 1.6, 10.1, 5.5), (8.5, 3, 3.9, 3.5)), ((-3.5, 1.5, 10.1, 4.4), (-5.5, -6.5, 2.7, 3.3)), ((3.2, 1.6, 7.8, 4.0), (2.4, -3, 5.1, 3.5), (4, -7.5, 2.0, 3.1)), ((-8.5, -1.5, 3.9, 3.3), (-7.5, -3.5, 2.3, 2.9))), 10.8, .24, ((-6.5, -4, 5), (6, -6, 6), (0, -7.5, 4))), **SERRA),
    "map_range_b": dict(modelo=serra("relevo_serra", 4412, (((-8.5, 0.5, 5.5, 4.2), (-4.5, 2.5, 8.6, 5.1), (-1, 3.5, 6.2, 4.4), (3.6, 2.2, 14.0, 7.0), (8.5, 1, 5.5, 4.0)), ((3.6, 2.2, 10.1, 4.4), (5.6, -2.5, 5.5, 3.7), (4.5, -7.5, 2.3, 3.3)), ((-4.5, 2.5, 6.2, 4.0), (-2.5, -3.5, 4.7, 3.5), (-3.5, -7.5, 2.0, 2.9))), 10.8, .24, ((-7, -5.5, 5), (2, -7, 5), (8, -3.5, 4))), **SERRA),
    "map_range_c": dict(modelo=serra("relevo_serra", 4413, (((-6.5, 4, 10.1, 5.5), (-2, 2.8, 7.0, 4.4), (2, 0.6, 12.1, 6.4), (6, 1.8, 6.2, 4.4), (9, 0, 3.9, 3.3)), ((-6.5, 4, 7.8, 4.2), (-7, -2.5, 4.7, 3.7), (-5.5, -7, 2.0, 3.1)), ((2, 0.6, 8.6, 4.2), (-0.5, -4.5, 4.7, 3.5), (0.5, -8, 2.0, 2.9)), ((6, 1.8, 4.7, 3.5), (6.8, -5, 2.7, 3.3))), 10.8, .24, ((-8, -1, 3), (6, -5.5, 7), (-1, -5.5, 3))), **SERRA),
    "map_crag_a": dict(modelo=serra("relevo_penhasco", 4421, (((-4.2, 1.8, 3.9, 3.1), (-1, 0.8, 8.2, 4.6), (3, 0.4, 5.1, 3.5)), ((-1, 0.8, 5.5, 3.1), (-2.4, -4.2, 2.0, 2.4)), ((3, 0.4, 3.9, 2.6), (2.6, -3.8, 1.9, 2.4))), 6.8, .33, ((3, -4, 4),), 5), **PENHASCO),
    "map_crag_b": dict(modelo=serra("relevo_penhasco", 4422, (((-3.8, -0.4, 5.5, 3.5), (-0.6, 1.8, 4.3, 3.3), (2.4, 1.2, 7.8, 4.4)), ((2.4, 1.2, 5.1, 3.1), (1.4, -4.2, 2.0, 2.5)), ((-3.8, -0.4, 3.5, 2.6), (-3.2, -4, 1.6, 2.2))), 6.8, .33, ((-3.8, -4, 4), (4.6, -2.6, 2)), 5), **PENHASCO),
    "map_spur_a": dict(modelo=serra("relevo_pedreira", 4431, (((-2, .4, 2.6, 2.2), (.3, .2, 4.2, 2.7), (2, -.8, 2.2, 1.9)),), 4.2, .5, ((-1.6, -2, 3), (2.4, .4, 2)), 8), **ESPORAO),
    "map_spur_b": dict(modelo=serra("relevo_pedreira", 4432, (((-1.7, -.8, 3.4, 2.4), (.8, .9, 3.2, 2.4)), ((1.8, -1, 2, 1.6), (2.2, -.8, 2, 1.6))), 4.2, .5, ((.4, -2.2, 4), (-2.6, .8, 2)), 8), **ESPORAO),
    "map_downs_a": dict(modelo=lombas("relevo_lomba", 4311, ((-7, 2.6, -3.4, 3.4, 3.6, 1.7), (-.4, 1.2, 3.4, 2.4, 5., 1.9), (6.2, .4, 8, 1.2, 3., 1.5), (-5., -2.6, -1.6, -3.4, 3.2, 1.6), (3., -4., 5.4, -3.4, 2.2, 1.4)), 11.2), **LOMBA),
    "map_downs_b": dict(modelo=lombas("relevo_lomba", 4312, ((-7.2, .4, -4.4, 1.4, 4.8, 1.9), (.4, 3.8, 4.4, 3.2, 3.8, 1.7), (5.6, -.8, 7.4, -.2, 3.4, 1.6), (-1.4, -2.4, 2., -2., 3.4, 1.7), (-6., -4., -4.8, -4.2, 1.8, 1.3)), 11.2), **LOMBA),
    "map_downs_c": dict(modelo=lombas("relevo_lomba", 4313, ((-4.6, 2.8, -.6, 3.6, 4.2, 1.8), (3.4, .6, 6.8, 1.8, 4.6, 1.8), (-7.4, -1.4, -5.6, -1., 2.8, 1.5), (-1.8, -2., 1.4, -2.8, 3.6, 1.7), (5.2, -3.8, 6.2, -3.6, 1.8, 1.3)), 11.2), **LOMBA),
    "map_knoll_a": dict(modelo=lombas("relevo_outeiro", 4321, ((-2.4, .8, -.6, 1.4, 3.5, 1.4), (2.4, .2, 3.4, .4, 2.4, 1.2), (-.2, -2., .8, -2., 1.7, 1.1)), 6.6, 4, 3), **OUTEIRO),
    "map_knoll_b": dict(modelo=lombas("relevo_outeiro", 4322, ((.8, 1., 2.6, .8, 3.8, 1.5), (-3., .4, -2.2, .2, 2.4, 1.2), (-.8, -2., -.2, -2.1, 1.5, 1.)), 6.6, 4, 3), **OUTEIRO),
    "map_trees": dict(modelo=arvores_soltas, px=(192, 192), larg=7.5, base=2.4),
    "map_rocks": dict(modelo=pedras_do_campo, px=(192, 192), larg=7.5, base=2.4),
    "map_bridge_we": dict(modelo=ponte("we"), px=(384, 256), larg=15., base=4.),
    "map_bridge_ns": dict(modelo=ponte("ns"), px=(256, 384), larg=10., base=7.),
    "map_bridge_we_long": dict(modelo=ponte("we", 3), px=(896, 256), larg=35., base=4.),
    "map_bridge_ns_long": dict(modelo=ponte("ns", 3), px=(768, 896), larg=30., base=17.),
    "map_castle_player": dict(modelo=castelo("palace-level-3", {}, "Castelo do jogador: o Palácio de telhado azul e ouro."), base=5.6, rot=-45, escala=1.62, **LARGO),
    "map_castle_ally": dict(modelo=castelo_aliado, base=5.6, rot=-45, escala=1.62, **LARGO),
    "map_castle_other": dict(modelo=castelo("palace-level-2", VERMELHO, "Castelo de outro governador: telhado vermelho."), base=5.6, rot=-45, escala=1.62, **LARGO),
}
