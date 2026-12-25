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

from castelo import CELULA, PRADO, PREDIOS, SEN_ELEV, TIPO, COR, Malha, Nos, capim, desfazer, esc

COR.update({"mapa_telha": (.30, .062, .022), "mapa_pano": (.42, .03, .018), "mapa_telha_verde": (.03, .15, .085), "mapa_pano_verde": (.02, .20, .10)})
TIPO.update({"mapa_telha": "telha", "mapa_telha_verde": "telha", "mapa_pano": "pano", "mapa_pano_verde": "pano"})

MATA = (.034, .068, .022)
COLINA = (.142, .142, .044)
ROCHA = (.135, .130, .122)
AGUA = (.022, .115, .165)
AREIA = (.30, .235, .13)
ESTRADA = (.27, .195, .11)


def _pintar(nome, cores, escalas, rel=.4, rug=.9, some=None, neve=False):
    """Material de chão: a primeira cor, com manchas das outras. some = (dentro, fora, ondas) do contorno."""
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
        c = N.mistura(N.conta("MULTIPLY", alto, N.faixa(n, .28, .5)), c, (.80, .84, .90))
        c = N.mistura(N.faixa(z, 1.1, .1, 0, .85), c, esc(PRADO, .9))
    b = N.n("BsdfPrincipled", Base_Color=c, Roughness=rug, Normal=N.n("Bump", Strength=rel, Distance=.12, Height=ruido(2.6)).outputs[0])
    N.n("OutputMaterial", i0=b.outputs[0])
    if some:
        desfazer(mat, *some[:2], ondas=some[2], achatado=SEN_ELEV if some[3] else 1., quadrado=False)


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


def castelo(predio, troca, bandeiras, descricao):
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
        for x, y, z, pano in bandeiras:
            with m.em(x, y, z, 0, 1.9):
                m.flamula(1.0, .95, .5, pano)
        return m
    modelo.__doc__ = descricao
    return modelo


VERMELHO = {"ardosia": "mapa_telha", "bloco_ardosia": "mapa_telha", "azul": "mapa_pano", "azul_tinta": "mapa_pano"}
VERDE = {"ardosia": "mapa_telha_verde", "bloco_ardosia": "mapa_telha_verde", "azul": "mapa_pano_verde", "azul_tinta": "mapa_pano_verde"}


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
    "map_hills_a": dict(modelo=colinas(4301, ((-1.3, .5, 3.5, 1.45), (1.7, -.4, 2.5, 1.2), (-.2, -2.2, 1.3, 1.))), **ALTO),
    "map_hills_b": dict(modelo=colinas(4302, ((1.2, 1.1, 3.8, 1.5), (-1.7, -.5, 2.8, 1.25), (.7, -2.1, 1.5, 1.))), **ALTO),
    "map_mountains_a": dict(modelo=montanhas(4401, ((-.5, .5, 7.2, 4.4), (2.2, -.8, 4.3, 2.8), (-2.6, -1.2, 3.6, 2.4))), **ALTO),
    "map_mountains_b": dict(modelo=montanhas(4402, ((1.0, .6, 6.8, 4.2), (-2.0, .1, 5.4, 3.0), (.2, -2.2, 2.8, 2.2))), **ALTO),
    "map_trees": dict(modelo=arvores_soltas, px=(192, 192), larg=7.5, base=2.4),
    "map_rocks": dict(modelo=pedras_do_campo, px=(192, 192), larg=7.5, base=2.4),
    "map_castle_player": dict(modelo=castelo("palace-level-3", {}, (), "Castelo do jogador: o Palácio de telhado azul e ouro."), base=5.6, rot=-45, escala=1.62, **LARGO),
    "map_castle_ally": dict(modelo=castelo("palace-level-2", VERDE, ((-2.1, -2.1, 1.7, "mapa_pano_verde"), (2.1, 2.1, 1.8, "mapa_pano_verde")), "Castelo de aliado: telhado verde e duas bandeiras."), base=5.6, rot=-45, escala=1.62, **LARGO),
    "map_castle_other": dict(modelo=castelo("palace-level-2", VERMELHO, (), "Castelo de outro governador: telhado vermelho."), base=5.6, rot=-45, escala=1.62, **LARGO),
}
