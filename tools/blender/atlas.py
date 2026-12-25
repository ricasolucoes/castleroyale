"""As quatro ilustrações do Atlas do reino, com os castelos, as árvores e as cores do Mundo (castelo.py e mapa.py).

uso: blender -b --python-exit-code 1 -P atlas.py -- ALVO ... --saida PASTA [--super 2] [--amostras 32] [--cpu]
     python3 atlas.py fechar PASTA DESTINO
ALVO: world-overview, region-detail, marker-atlas-cutout, terrain-atlas-cutout ou tudo.

Cada ilustração é uma cena só, com a câmera e a luz dos prédios: um terreno contínuo em que serra, colina, rio, mar
e estrada são campos sobre o mesmo relevo, e a mata nasce onde o campo dela manda. O desenho de cada lugar está em
MUNDO, REGIAO, CASTELOS e TERRENOS, em unidades de mapa.py (x para a direita, y para o fundo).
fechar reduz, grava o JPEG ou o PNG de 256 cores e escreve o .prompt.md.
"""
import argparse, datetime, hashlib, json, math, os, random, subprocess, sys, time
from pathlib import Path

import numpy as np

AQUI = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(AQUI))
try:
    import bpy
    import castelo
    from castelo import COS_ELEV, PRADO, SEN_ELEV, Malha, Nos, capim, esc
except ImportError:
    bpy = None

NIVEL = -.35             # altura da água; o chão fica em volta de 0

# ------------------------------------------------------------------ os lugares
# rio e estrada: pontos por onde a curva passa e largura no começo e no fim. serra: pontos da crista, altura e base.
# mata e colina: elipses (x, y, raio x, raio y). castelo: (tipo, x, y). ponte: (x, y, ângulo da estrada).
MUNDO = dict(
    descricao="O reino inteiro: a serra ao norte, os rios até o mar, as matas e as estradas entre os castelos.",
    px=(1200, 800), larg=150., semente=11, passo=.34, ilha=(66., 72.), predio=1.5, arvore=.62, copa=1.35, estrada=.62, neve=7.6,
    serras=[([(-47, 26), (-34, 41), (-17, 47), (2, 45), (20, 41), (33, 30), (39, 15)], 17., 9., 19),
            ([(-52, -25), (-43, -33)], 8.5, 6., 3)],
    colinas=[(-30, 27, 15, 9), (8, 33, 22, 7), (50, 16, 10, 16), (-40, -32, 15, 11), (38, -44, 15, 9)],
    matas=[(-52, 6, 11, 17), (-3, 14, 15, 13), (46, 40, 11, 13), (48, -14, 13, 17), (-14, -36, 14, 15), (22, -56, 13, 9), (-29, 60, 17, 7), (24, 21, 6, 7)],
    rios=[([(-20, 40), (-23, 30), (-18, 20), (-24, 8), (-31, -2), (-28, -13), (-36, -20), (-52, -14), (-80, -18)], .5, 2.6),
          ([(17, 36), (13, 25), (17, 14), (12, 2), (15, -10), (6, -22), (9, -38), (2, -52), (6, -90)], .5, 3.4),
          ([(37, 17), (32, 10), (23, 9), (13.6, 5)], .4, 1.2)],
    estradas=[[(-41, 12), (-31, 14), (-20.2, 14), (-10, 4), (0, -3)], [(0, -3), (13.4, -5), (24, -9), (33, -6)], [(33, -6), (37, -20), (31, -32)],
              [(0, -3), (-6, -14), (-26, -20), (-29, -36), (-31, -45)], [(0, -3), (3, 12), (0, 27), (3, 33)], [(31, -32), (20, -36), (8.6, -34), (-3, -39), (-12, -48), (-31, -47)],
              [(33, -6), (40, 6), (51, 27)]],
    castelos=[("player", 0, -3), ("ally", -41, 12), ("ally", 33, -6), ("other", 31, -33), ("other", -31, -46), ("other", 52, 27), ("other", 3, 31)],
    soltas=420, pedras=60, tufos=0)

REGIAO = dict(
    descricao="Uma região de perto: o rio desce da serra e passa sob a estrada que liga os três castelos.",
    px=(1200, 1200), larg=74., semente=5, passo=.24, predio=1.72, arvore=1., copa=2., estrada=1.25, neve=8.8,
    serras=[([(-46, 20), (-37, 29), (-25, 35), (-14, 40)], 21., 13., 5), ([(6, 43), (17, 38), (29, 36), (44, 29)], 17., 12.5, 6)],
    colinas=[(-17, 20, 10, 6), (35, 17, 7, 8), (34, -55, 13, 10)],
    matas=[(-33, 2, 10, 10), (30, -6, 11, 8), (-24, -50, 19, 15), (4, 28, 5, 5), (37, -20, 6, 7)],
    rios=[([(-8, 66), (-4, 52), (-6, 40), (-1, 30), (-5, 18), (2, 7), (2, -6), (-4, -18), (2, -31), (13, -42), (11, -56), (18, -90)], .5, 3.5)],
    estradas=[[(-22, -17), (-12, -11.5), (1.8, -9), (11, -10), (16, -16), (17, -28), (16.5, -34)], [(11, -10), (10, -2), (12, 6), (15, 11)], [(-60, -24), (-36, -25), (-27, -21), (-22, -17)],
              [(16.5, -34), (24, -38), (60, -36)]],
    castelos=[("player", -19, -11), ("ally", 19, 15), ("other", 20, -30)],
    soltas=120, pedras=40, tufos=900)

CASTELOS = dict(
    descricao="Os três castelos do mapa num mesmo campo: o seu, de telhado azul; o de aliado, verde com três bandeiras; o de outro governador, vermelho.",
    px=(1200, 560), larg=54., centro=1.7, semente=8, passo=.2, predio=1.72, arvore=1., copa=2., estrada=1.15, neve=99,
    borda=[(0, 1.5, 25.5, 18.)], estradas=[[(-19.8, -1.5), (-19, -6), (-14.5, -10), (-6, -12.6), (4, -12.6), (10.5, -9.8), (12.6, -6), (12, -1.5)], [(-6, -12.6), (-4, -10.5), (-3.4, -7)]],
    castelos=[("ally", -16, 2), ("player", 0, -1.5), ("other", 16, 2)],
    matas=[(-7.5, 14, 6, 4), (9, 14.5, 7, 3.5)], soltas=14, pedras=12, tufos=420)

_X, _Y = 19., 27.
TERRENOS = dict(
    descricao="Os seis terrenos do Mundo: planície, mata e colinas; montanhas, rio e estrada.",
    px=(1200, 760), larg=57., centro=1.1, semente=21, passo=.16, predio=1.7, arvore=.95, copa=1.75, estrada=1.5, neve=6.2,
    borda=[(x, y, 8.6, 10.6) for y in (_Y / 2, -_Y / 2) for x in (-_X, 0, _X)],
    matas=[(0, _Y / 2, 9.5, 11.5)], colinas=[(_X, _Y / 2, 8.2, 9.6)],
    serras=[([(-_X - 3.4, -_Y / 2 - .5), (-_X, -_Y / 2 + 3), (-_X + 3.2, -_Y / 2 + .5)], 11.5, 6.4, 5)],
    rios=[([(6, -_Y / 2 + 14), (3.2, -_Y / 2 + 6), (.4, -_Y / 2), (-.6, -_Y / 2 - 6), (-4.5, -_Y / 2 - 14)], 1.7, 2.6)],
    estradas=[[(_X - 5, -_Y / 2 + 14), (_X - 3.4, -_Y / 2 + 7), (_X + .6, -_Y / 2), (_X + 1.2, -_Y / 2 - 6), (_X + 5, -_Y / 2 - 14)]],
    castelos=[], soltas=44, pedras=34, tufos=700)

CENAS = {"world-overview": MUNDO, "region-detail": REGIAO, "marker-atlas-cutout": CASTELOS, "terrain-atlas-cutout": TERRENOS}


# ------------------------------------------------------------------ campos
def suave(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ruido(x, y, semente):
    """Ruído de gradiente, perto de -0,7 a 0,7."""
    xi, yi = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    fx, fy = x - xi, y - yi
    u, v = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fy * fy * fy * (fy * (fy * 6 - 15) + 10)

    def canto(i, j):
        h = ((xi + i) * 374761393 ^ (yi + j) * 668265263 ^ semente * 1274126177) & 0xffffffff
        h = ((h ^ (h >> 13)) * 1103515245) & 0xffffffff
        a = (h ^ (h >> 16)) * (2 * math.pi / 4294967296)
        return np.cos(a) * (fx - i) + np.sin(a) * (fy - j)
    return (canto(0, 0) * (1 - u) + canto(1, 0) * u) * (1 - v) + (canto(0, 1) * (1 - u) + canto(1, 1) * u) * v


def fractal(x, y, semente, oitavas=5, ganho=.5):
    return sum(ganho ** i * ruido(x * 2. ** i, y * 2. ** i, semente + i) for i in range(oitavas))


def arestas(x, y, semente, oitavas=6):
    """Ruído de cristas, de 0 a 1."""
    s, peso, total = 0, 1., 0
    for i in range(oitavas):
        n = (1 - np.abs(ruido(x * 2.1 ** i, y * 2.1 ** i, semente + i)) * 1.9).clip(0, 1) ** 2
        s, total = s + n * peso * .5 ** i, total + .5 ** i
        peso = (n * 1.5).clip(0, 1)
    return s / total


def curva(pontos, passo=.4):
    """Catmull-Rom pelos pontos, em passos iguais."""
    P = np.array([pontos[0], *pontos, pontos[-1]], float)
    c = []
    for a, b, d, e in zip(P, P[1:], P[2:], P[3:]):
        t = np.linspace(0, 1, 40, endpoint=False)[:, None]
        c.append(.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t ** 2 + (3 * b - a - 3 * d + e) * t ** 3))
    c = np.vstack([*c, P[-1:]])
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(c, axis=0).T))])
    q = np.linspace(0, s[-1], max(2, int(s[-1] / passo)))
    return np.stack([np.interp(q, s, c[:, 0]), np.interp(q, s, c[:, 1])], 1)


def distancia(x, y, c):
    """Distância de cada ponto à curva e em que parte dela (0 a 1) está o ponto mais próximo."""
    f = x.ravel(), y.ravel()
    d, k = np.empty(x.size), np.empty(x.size)
    for i in range(0, x.size, 20000):
        q = (f[0][i:i + 20000, None] - c[:, 0]) ** 2 + (f[1][i:i + 20000, None] - c[:, 1]) ** 2
        j = q.argmin(1)
        d[i:i + 20000], k[i:i + 20000] = np.sqrt(q[np.arange(len(j)), j]), j / (len(c) - 1)
    return d.reshape(x.shape), k.reshape(x.shape)


class Lugar:
    """Relevo e campos de uma cena, calculados de uma vez para qualquer conjunto de pontos."""

    def __init__(self, c):
        self.c, self.s = c, c["semente"]
        R = random.Random(self.s)
        self.rios = [(curva(p), a, b) for p, a, b in c.get("rios", ())]
        self.estradas = [curva(p) for p in c.get("estradas", ())]
        self.picos = []
        for p, altura, base, n in c.get("serras", ()):
            q = curva(p)
            for i in range(n):
                t = (i + R.uniform(.25, .75)) / n
                x, y = q[int(t * (len(q) - 1))]
                meio = .62 + .38 * math.sin(math.pi * t)
                a = altura * meio * R.uniform(.62, 1.)
                self.picos.append((x + R.gauss(0, base * .2), y + R.gauss(0, base * .24), a, base * (.55 + .45 * a / altura)))

        self.morros = []
        u = c["copa"] / 1.75
        for a, b, r, q in c.get("colinas", ()):
            for i in range(-6, 7):
                for j in range(-6, 7):
                    x, y = a + (i + .5 * (j % 2) + R.uniform(-.3, .3)) * 3.9 * u, b + (j + R.uniform(-.3, .3)) * 4.3 * u
                    if math.hypot((x - a) / r, (y - b) / q) < .8:
                        self.morros.append((x, y, R.uniform(1.7, 4.) * u, R.uniform(1.35, 1.85) * u))

    def elipses(self, lista, x, y, onda=.32):
        """Maior que 0 dentro das manchas, com contorno irregular."""
        k = 1.1 / self.c["copa"]
        n = fractal(x * .13 * k, y * .13 * k * .8, self.s + 40, 4) * onda * 2.2
        return np.max([1 - np.hypot((x - a) / r, (y - b) / q) for a, b, r, q in lista], 0) + n if lista else np.full(x.shape, -1.)

    def em(self, x, y):
        c, s = self.c, self.s
        G = {}
        longe = np.full(x.shape, 1e3)
        G["rio"] = longe.copy()                                    # distância da beira do rio, negativa dentro
        for q, a, b in self.rios:
            d, t = distancia(x, y, q)
            G["rio"] = np.minimum(G["rio"], d - (a + (b - a) * t) * (1 + .5 * ruido(x * .16, y * .16, s + 3)))
        G["estrada"] = np.min([longe] + [distancia(x, y, q)[0] for q in self.estradas], 0)
        G["castelo"] = np.min([longe] + [np.hypot(x - a, (y - b) * .9) for _, a, b in c["castelos"]], 0) / c["predio"]
        if "ilha" in c:                                            # distância da costa, negativa no mar
            a, b = c["ilha"]
            r = (np.abs(x / a) ** 2.7 + np.abs(y / b) ** 2.7) ** (1 / 2.7)
            G["costa"] = (1 - r + .30 * fractal(x * .034, y * .034, s + 9, 5)) * min(a, b)
        else:
            G["costa"] = longe
        n = fractal(x * .09, y * .09, s + 1, 4)
        z = .35 + n * .8
        calma = suave(G["castelo"], 3.6, 6.5) * suave(G["rio"], .4, 5.) * suave(G["estrada"], c["estrada"], c["estrada"] + 3.5) * suave(G["costa"], 1., 9.)
        G["colina"] = self.elipses(c.get("colinas"), x, y)
        lombo = np.zeros(x.shape)
        for a, b, alt, base in self.morros:                        # como as colinas de mapa.py
            lombo = np.maximum(lombo, alt * np.exp(-((x - a) ** 2 + (y - b) ** 2) / (2 * base * base)))
        lombo = lombo * (1 + .22 * fractal(x * .7, y * .7, s + 5, 3))
        z = z + lombo * suave(G["colina"], -.06, .16) * calma
        serra, soma = np.zeros(x.shape), np.zeros(x.shape)
        if self.picos:
            e = 6 / np.mean([p[3] for p in self.picos])
            dx, dy = x + 1.1 / e * fractal(x * .25 * e, y * .25 * e, s + 12, 3), y + 1.1 / e * fractal(x * .25 * e, y * .25 * e, s + 13, 3)
            crista = arestas(x * .17 * e, y * .17 * e, s + 20)
            for a, b, alt, base in self.picos:
                q = np.clip(1 - np.hypot(dx - a, dy - b) / base, 0, 1)
                serra = np.maximum(serra, alt * q ** 1.05)
                soma = np.maximum(soma, q)
            serra = serra * (.42 + .95 * crista) * (.35 + .65 * calma)
            serra = serra + .22 * fractal(x * 1.1, y * 1.1, s + 30, 3) * np.minimum(1, serra)
        if "borda" in c:                                            # o relevo assenta antes de o chão se desfazer
            G["borda"] = np.min([np.hypot((x - a) / r, (y - b) / q) * min(r, q) - min(r, q) for a, b, r, q in c["borda"]], 0)
            assenta = suave(-G["borda"], .2, 3.4)
            z, serra = z * assenta + .2 * (1 - assenta), serra * assenta
        G["serra"] = soma
        z = np.maximum(z, .05) * calma + .12 * (1 - calma) + serra
        beira = np.minimum(G["rio"], G["costa"] * .6)
        z = np.minimum(z, -1.5 + (z + 1.5) * suave(beira + .5 * ruido(x * .5, y * .5, s + 4), -1.6, 1.3))
        G["z"], G["beira"] = z, beira
        G["mata"] = self.elipses(c.get("matas"), x, y)
        return G


# ------------------------------------------------------------------ cena
def pintar_chao(borda):
    """O chão do Mundo: a cor de cada terreno entra pelo seu campo, com a beira quebrada por ruído."""
    from mapa import AREIA, COLINA, ESTRADA, MATA, ROCHA
    mat = bpy.data.materials.new("relevo_atlas")
    mat.use_nodes = True
    N = Nos(mat)
    geo = N.n("NewGeometry")
    pos = geo.outputs["Position"]
    r = lambda e, d=5.: N.n("TexNoise", Vector=pos, Scale=e, Detail=d, Roughness=.62).outputs[0]
    campo = lambda nome, q=.5: N.faixa(N.conta("ADD", N.n("Attribute", {"attribute_name": nome}).outputs["Fac"], N.conta("MULTIPLY", N.conta("SUBTRACT", r(1.6), .5), q)), .38, .62)
    tons = lambda a, b, c_, e: N.mistura(N.faixa(r(e * 2.1), .5, .68, 0, .6), N.mistura(N.faixa(r(e), .35, .65), a, b), c_)
    c = tons(esc(PRADO, .8), esc(PRADO, 1.3), (.15, .15, .05), .33)
    c = N.mistura(campo("colina"), c, tons(COLINA, esc(PRADO, 1.3), (.21, .175, .075), .4))
    c = N.mistura(campo("mata"), c, tons(MATA, esc(MATA, .6), esc(PRADO, .6), .9))
    c = N.mistura(campo("rocha", .7), c, tons(ROCHA, (.24, .235, .235), (.085, .09, .105), .8))
    n = N.n("SeparateXYZ", i0=geo.outputs["Normal"]).outputs[2]
    neve = N.conta("MULTIPLY", campo("neve", .9), N.faixa(n, .30, .52))
    c = N.mistura(neve, c, (.80, .84, .90))
    c = N.mistura(campo("areia", .6), c, tons(AREIA, esc(AREIA, .72), esc(AREIA, 1.15), 1.4))
    c = N.mistura(campo("estrada", .45), c, tons(ESTRADA, esc(ESTRADA, 1.3), esc(ESTRADA, .7), 1.2))
    b = N.n("BsdfPrincipled", Base_Color=c, Roughness=.92, Normal=N.n("Bump", Strength=.55, Distance=.12, Height=r(2.6)).outputs[0])
    saida = N.n("OutputMaterial", i0=b.outputs[0])
    if borda:
        sumir(mat, N, b, saida)


def pintar_agua(borda):
    from mapa import AGUA
    mat = bpy.data.materials.new("agua_atlas")
    mat.use_nodes = True
    N = Nos(mat)
    pos = N.n("NewGeometry").outputs["Position"]
    r = lambda e: N.n("TexNoise", Vector=pos, Scale=e, Detail=4.).outputs[0]
    fundo = N.n("Attribute", {"attribute_name": "fundo"}).outputs["Fac"]
    c = N.mistura(N.faixa(r(.5), .4, .65), esc(AGUA, .92), esc(AGUA, 1.12))
    c = N.mistura(N.faixa(N.conta("ADD", fundo, N.conta("MULTIPLY", N.conta("SUBTRACT", r(.3), .5), .3)), .1, 1.), c, (.012, .062, .105))
    c = N.mistura(N.faixa(N.conta("ADD", fundo, N.conta("MULTIPLY", r(1.8), .05)), .0, .045, .55, 0.), c, (.12, .27, .27))
    b = N.n("BsdfPrincipled", Base_Color=c, Roughness=.32, Normal=N.n("Bump", Strength=.12, Distance=.1, Height=r(2.)).outputs[0])
    saida = N.n("OutputMaterial", i0=b.outputs[0])
    if borda:
        sumir(mat, N, b, saida)


def sumir(mat, N, luz, saida):
    """O chão se desfaz na borda, como as manchas do mapa."""
    pos = N.n("NewGeometry").outputs["Position"]
    d = N.n("Attribute", {"attribute_name": "borda"}).outputs["Fac"]
    for e, f in ((.5, .9), (2.6, .55), (9., .35)):
        d = N.conta("ADD", d, N.conta("MULTIPLY", N.conta("SUBTRACT", N.n("TexNoise", Vector=pos, Scale=e, Detail=2.).outputs[0], .5), f * 2))
    mix = N.n("MixShader", i0=N.faixa(d, -.35, .1))
    mat.node_tree.links.new(luz.outputs[0], mix.inputs[1])
    mat.node_tree.links.new(N.n("BsdfTransparent").outputs[0], mix.inputs[2])
    mat.node_tree.links.new(mix.outputs[0], saida.inputs[0])


def grade(nome, mat, x, y, z, campos):
    h, w = x.shape
    i = np.arange(h * w).reshape(h, w)
    f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new(nome)
    me.from_pydata(np.stack([x, y, z], -1).reshape(-1, 3).tolist(), [], f.tolist())
    for k, v in campos.items():
        me.attributes.new(k, "FLOAT", "POINT").data.foreach_set("value", v.astype(np.float32).ravel())
    me.materials.append(bpy.data.materials[mat])
    me.shade_smooth()
    ob = bpy.data.objects.new(nome, me)
    bpy.context.collection.objects.link(ob)
    return ob


class Carimbo:
    """Um modelo de Malha numa malha só do Blender, repetida como instância."""

    def __init__(self, m, nome):
        me = bpy.data.meshes.new(nome)
        V, F, U, T, K = [], [], [], [], []
        for k, (mat, (v, f, u, t)) in enumerate(m.g.items()):
            b = len(V)
            V += v
            F += [tuple(b + i for i in q) for q in f]
            U += u
            T += t
            K += [k] * len(f)
            me.materials.append(castelo.material(mat))
        me.from_pydata(V, [], F)
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(U, np.float32).ravel())
        me.attributes.new("tom", "FLOAT", "FACE").data.foreach_set("value", np.array(T, np.float32))
        me.polygons.foreach_set("material_index", np.array(K, np.int32))
        self.me = me

    def em(self, x, y, z, rot=0., escala=1.):
        ob = bpy.data.objects.new(self.me.name, self.me)
        ob.location, ob.rotation_euler.z = (x, y, z), math.radians(rot)
        ob.scale = escala if isinstance(escala, tuple) else (escala,) * 3
        bpy.context.collection.objects.link(ob)


def um(faz, semente, nome):
    m = Malha(semente)
    faz(m)
    return Carimbo(m, nome)


def debrum(m, alt=1., comp=.95, larg=.5, aba=.13):
    """Pano claro atrás da flâmula de castelo.py, que sobra em volta dela."""
    V, n = [], 9
    for i in range(n + 1):
        u = i / n
        x, y, meia = .02 + u * (comp + aba), .09 * math.sin(u * 7) * u + .03, larg / 2 * (1 - .75 * u) + aba
        V += [((x - y) * .707, (x + y) * .707, alt - larg / 2 - .05 * u + s * meia) for s in (-1, 1)]
    m.faces("flor", V, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)], tom=1.)


def montar(c, super_, amostras, cpu):
    """Monta a cena e devolve a configuração de render."""
    import mapa
    if not castelo.ORIGEM:
        castelo.carregar_modulos()
    w, h = c["px"]
    alt = c["larg"] * h / w
    sc = castelo.cena(w * super_, h * super_, c["larg"], c.get("centro", 0.), amostras, cpu)
    sc.render.film_transparent = "borda" in c
    L = Lugar(c)
    meio = c["larg"] / 2 + 4
    y0, y1 = (-alt / 2 + c.get("centro", 0)) / SEN_ELEV - 14, (alt / 2 + c.get("centro", 0)) / SEN_ELEV + 4
    x, y = np.meshgrid(np.arange(-meio, meio, c["passo"]), np.arange(y0, y1, c["passo"] * 1.15))
    G = L.em(x, y)
    pintar_chao("borda" in c)
    pintar_agua("borda" in c)
    z, borda = G["z"], {"borda": G["borda"]} if "borda" in c else {}
    e = c["estrada"]
    seco = suave(G["rio"], -.2, .3)
    campos = {"colina": suave(G["colina"], -.06, .14), "mata": suave(G["mata"], -.08, .1), "rocha": suave(G["serra"], .06, .30),
              "neve": suave(z, c["neve"] - 1.6, c["neve"] + 1.6), "areia": 1 - suave(G["beira"], .25, 1.5 if "ilha" in c else 1.9),
              "estrada": (1 - suave(G["estrada"], e * .7, e * 1.3)) * seco, **borda}
    if borda:
        campos["borda"] = G["borda"] + 1.6 * suave(-G["rio"], -.9, .3)
    grade("chao", "relevo_atlas", x, y, z, campos)
    if c.get("rios") or "ilha" in c:
        fundo = 1 - suave(G["costa"], -11, -.5) if "ilha" in c else np.zeros(x.shape)
        if borda:                                      # nos recortes, água só no leito, e o leito some antes dela
            borda = {"borda": np.maximum(borda["borda"], (G["rio"] - 1.4) * 2)}
        grade("agua", "agua_atlas", x, y, np.full(x.shape, NIVEL), {"fundo": fundo + .05 * suave(-G["rio"], .3, 1.4), **borda})
    R = random.Random(c["semente"])

    # castelos: na escala do mapa, sobre o chão aplainado
    feitos = {}
    for tipo, a, b in c["castelos"]:
        if tipo not in feitos:
            m = mapa.PECAS[f"map_castle_{tipo}"]["modelo"]()
            if tipo == "ally":                         # sem o debrum claro, a bandeira verde some na grama em tons de cinza
                for a_, b_, z_ in ((-2.1, -2.1, 1.7), (2.1, 2.1, 1.8)):
                    with m.em(a_, b_, z_, 0, 1.9):
                        debrum(m)
            feitos[tipo] = Carimbo(m, tipo)
        feitos[tipo].em(a, b, .16, -45, c["predio"])

    # pontes onde a estrada corta o rio
    vaos = pontes(c, L, mapa)

    # árvores: pinheiro perto da serra e em manchas, copa redonda no resto
    k = c["arvore"]
    pinhos = [um(lambda m: m.cipreste(0, 0, h_, r_), 50 + i, f"pinho{i}") for i, (h_, r_) in enumerate(((3.4, .95), (4.2, 1.05), (5., 1.1), (3.8, .85)))]
    copas = [um(lambda m: m.arvore(0, 0, h_, r_), 60 + i, f"copa{i}") for i, (h_, r_) in enumerate(((2.6, 1.05), (3., 1.2), (3.5, 1.3), (2.8, 1.25)))]
    moitas = [um(lambda m: m.arbusto(0, 0, .45, q), 70 + i, f"moita{i}") for i, q in enumerate(("folha", "folha_escura", "folha"))]
    p = c["copa"] * .86
    gx, gy = np.meshgrid(np.arange(-meio, meio, p), np.arange(y0, y1, p * 1.08))
    S = np.random.default_rng(c["semente"])
    gx, gy = gx + S.uniform(-.42, .42, gx.shape) * p, gy + S.uniform(-.42, .42, gy.shape) * p
    fora = lambda a, b: np.min([np.full(a.shape, 99.)] + [np.hypot(a - i, b - j) for i, j in vaos], 0) > 5.5 * e
    livre = lambda g: (g["beira"] > .9) & (g["estrada"] > e + .9 * k) & (g["castelo"] > 4.1) & (g["z"] > -.1) & (g.get("borda", np.full(g["z"].shape, -9.)) < -1.2)
    g = L.em(gx, gy)
    pinho = ruido(gx * .09, gy * .09, c["semente"] + 60) + 1.6 * suave(g["serra"], 0, .2) + .006 * gy
    pe = (g["serra"] > .03) & (g["serra"] < .36) & (S.random(gx.shape) < .55)
    cheio = livre(g) & fora(gx, gy) & (((g["mata"] > 0) & (g["serra"] < .3)) | pe)
    n = 0
    for a, b, zz, q in zip(gx[cheio], gy[cheio], g["z"][cheio], pinho[cheio]):
        alto = q + R.gauss(0, .16) > .12
        (R.choice(pinhos) if alto else R.choice(copas)).em(a, b, zz - .12, R.uniform(0, 360), k * R.uniform(.78, 1.16))
        n += 1

    # campo aberto: árvores soltas em grupos, moitas, pedras e capim
    def espalhar(quantos, grupo, onde, faz):
        a, b = S.uniform(-meio, meio, quantos), S.uniform(y0, y1, quantos)
        a, b = np.repeat(a, grupo) + S.normal(0, 1.5 * k, quantos * grupo), np.repeat(b, grupo) + S.normal(0, 1.8 * k, quantos * grupo)
        q = L.em(a, b)
        for i in np.flatnonzero(livre(q) & fora(a, b) & onde(q)):
            faz(a[i], b[i], q["z"][i])
    aberto = lambda q: (q["mata"] < -.02) & (q["serra"] < .02)
    espalhar(c["soltas"] // 2, 2, aberto, lambda a, b, zz: R.choice(copas + copas + pinhos[:1]).em(a, b, zz - .1, R.uniform(0, 360), k * R.uniform(.6, .95)))
    espalhar(c["soltas"], 2, lambda q: q["serra"] < .05, lambda a, b, zz: R.choice(moitas).em(a, b, zz - .05, R.uniform(0, 360), k * R.uniform(.7, 1.3)))
    pedra = [um(lambda m: mapa._pedras(m, 5, .1, 1.1, (.35, .95)), 80 + i, f"pedra{i}") for i in range(3)]
    espalhar(c["pedras"], 1, aberto, lambda a, b, zz: R.choice(pedra).em(a, b, zz, R.uniform(0, 360), k * R.uniform(.6, 1.1)))
    if c["tufos"]:
        tufos = [um(lambda m: capim(m, 1.6, 9), 90 + i, f"tufo{i}") for i in range(4)]
        espalhar(c["tufos"], 1, lambda q: q["serra"] < .1, lambda a, b, zz: R.choice(tufos).em(a, b, zz, R.uniform(0, 360), 1.9))
    print(f"árvores em mata={n} objetos={len(bpy.data.objects)}", flush=True)
    return sc


def pontes(c, L, mapa):
    """A ponte do mapa em cada cruzamento, girada com a estrada e na medida dela e do rio."""
    feita, onde = None, []
    for q in L.estradas:
        for r, a, b in L.rios:
            d, t = distancia(q[:, 0], q[:, 1], r)
            i = int(d.argmin())
            if d[i] > .35 or not 2 < i < len(q) - 3:
                continue
            feita = feita or Carimbo(mapa.PECAS["map_bridge_we"]["modelo"](), "ponte")
            v = q[i + 3] - q[i - 3]
            k = c["estrada"]
            meio = float(np.interp(0, *zip(*sorted((L.em(*(q[i:i + 1] + v / np.hypot(*v) * s)[0][:, None])["rio"][0], s) for s in np.arange(0, 7, .2)))))
            onde.append(q[i])
            feita.em(*q[i], 0, math.degrees(math.atan2(v[1], v[0])), ((meio + 1.3 * k + .5) / 5.95, k * 1.12 / 2.7, k * .5))
    return onde


def renderizar(nome, a):
    t = time.time()
    c = CENAS[nome]
    sc = montar(c, a.super, a.amostras, a.cpu)
    sc.render.filepath = os.path.join(a.saida, nome + ".png")
    bpy.ops.render.render(write_still=True)
    fontes = ["castelo.py", "mapa.py", "atlas.py"]
    dados = {"blender": bpy.app.version_string, "aparelho": "CPU, 4 threads" if a.cpu else "GPU", "data": datetime.date.today().isoformat(), "super": a.super, "amostras": a.amostras,
             "cpu": a.cpu, "segundos": round(time.time() - t, 1), "sha": {f: hashlib.sha256((AQUI / f).read_bytes()).hexdigest()[:16] for f in fontes}}
    Path(a.saida, nome + ".json").write_text(json.dumps(dados, indent=2) + "\n")
    print(f"PRONTO {nome} tempo={time.time() - t:.0f}s", flush=True)


# ------------------------------------------------------------------ arquivo final
def fechar(pasta, destino):
    from PIL import Image
    from montagem import paleta
    commit = subprocess.run(["git", "-C", str(AQUI), "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()
    total = 0
    for nome, c in CENAS.items():
        if not (pasta / f"{nome}.png").exists():
            continue
        im, d = Image.open(pasta / f"{nome}.png"), json.loads((pasta / f"{nome}.json").read_text())
        if "borda" in c:
            im = im.convert("RGBA").resize(c["px"], Image.LANCZOS)      # o Pillow reduz com a cor pré-multiplicada
            v = np.array(im)
            v[v[..., 3] < 4] = 0
            f, modo = destino / f"{nome}.png", "RGBA, reduzido a 256 cores por `montagem.paleta`"
            paleta(Image.fromarray(v, "RGBA")).save(f, optimize=True)
        else:
            f, modo = destino / f"{nome}.jpg", "JPEG, qualidade 86"
            im.convert("RGB").resize(c["px"], Image.LANCZOS).save(f, quality=86, optimize=True, progressive=True)
        total += f.stat().st_size
        sha = ", ".join(f"`CastleRoyale/tools/blender/{k}` (SHA-256 começa em `{v}`)" for k, v in d["sha"].items())
        (destino / f"{nome}.prompt.md").write_text("\n".join([
            f"# {f.name}", "", c["descricao"], "",
            "- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros",
            f"- **Script:** {sha}", f"- **Commit:** `{commit}` mais alterações ainda não commitadas nesses scripts; vale o SHA-256",
            f"- **Blender:** {d['blender']}, Cycles na {d['aparelho']}, denoise OpenImageDenoise", f"- **Data:** {d['data']}",
            f"- **Parâmetros:** `atlas.py -- {nome} --super {d['super']} --amostras {d['amostras']}{' --cpu' if d['cpu'] else ''} --saida PASTA`; semente {c['semente']}, {c['larg']:g} unidades de largura",
            f"- **Tempo do render:** {d['segundos']} s", f"- **Pós-processamento:** `python3 tools/blender/atlas.py fechar PASTA apps/mobile/assets/map`",
            f"- **Saída:** {c['px'][0]}x{c['px'][1]} {modo}"]) + "\n")
        print(f.name, c["px"], round(f.stat().st_size / 1024), "KB")
    print("total", round(total / 1024), "KB")


def main():
    if bpy is None:
        if len(sys.argv) != 4 or sys.argv[1] != "fechar":
            sys.exit(__doc__)
        return fechar(Path(sys.argv[2]), Path(sys.argv[3]))
    p = argparse.ArgumentParser()
    p.add_argument("alvos", nargs="+", choices=[*CENAS, "tudo"])
    p.add_argument("--saida", required=True)
    p.add_argument("--super", type=int, default=2)
    p.add_argument("--amostras", type=int, default=32)
    p.add_argument("--cpu", action="store_true")
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    a.saida = os.path.abspath(a.saida)
    os.makedirs(a.saida, exist_ok=True)
    for nome in CENAS if "tudo" in a.alvos else a.alvos:
        renderizar(nome, a)


if __name__ == "__main__":
    main()
