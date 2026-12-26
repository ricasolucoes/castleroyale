"""Objetos da Pesquisa: uma ilustração por tecnologia, com a câmera, a luz, os materiais e as peças dos prédios.

uso: blender -b --python-exit-code 1 -P tecnologias.py -- tudo --super 3 --amostras 48 --saida PASTA
     python3 tecnologias.py fechar PASTA DESTINO      reduz, comprime, grava os .prompt.md e confere
     python3 tecnologias.py folha DESTINO SAIDA.png [--cinza]

Diferente do prédio, o objeto não tem lote: o quadro se ajusta a ele (OCUPA do lado maior) e não há chão nem sombra em volta.
Cada função monta o objeto em volta da origem, com a frente em -Y; o segundo valor de OBJETOS é o giro em graus
(negativo vira a frente para a esquerda, de onde vem o sol). O tamanho no arquivo não depende da escala usada aqui.
"""
import argparse, datetime, hashlib, json, math, os, subprocess, sys, time
from contextlib import contextmanager
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parents[1]
sys.path.insert(0, str(AQUI))
sys.dont_write_bytecode = True
try:
    import bpy
except ImportError:
    bpy = None               # fechar e folha rodam no Python comum
LADO = 384                   # lado do PNG final
OCUPA = .92                  # quanto o objeto ocupa do lado maior
TETO = 1200 * 1000           # soma dos PNG, em bytes

if bpy:
    from mathutils import Matrix, Vector
    import castelo
    from castelo import Malha
    castelo.carregar_modulos()
    from predios import embassy, iron_mine, quarry, siege_workshop, treasury, warehouse
    castelo.COR.update({
        "tec_aco": (.21, .22, .24),              # ferro que ainda se vê sobre fundo quase preto
        "tec_aco_claro": (.40, .42, .45),
        "tec_pergaminho": (.86, .70, .43),
        "tec_pergaminho_avesso": (.60, .43, .22),
        "tec_tinta": (.10, .05, .025),
        "tec_vermelho": (.50, .022, .016),
        "tec_azul": (.035, .13, .50),
        "tec_ferrugem": (.36, .10, .028),
        "relevo_ferro": (.31, .33, .37),         # o prefixo relevo alisa a malha em castelo.criar
        "tec_ferro_escuro": (.13, .135, .15),
        "tec_ocre": (.80, .40, .03),
        "tec_chifre": (.80, .62, .36),
        "tec_calcario": (.66, .52, .35),
        "tec_corrente": (.42, .22, .05),
        "tec_viga": (.33, .165, .065),
        "tec_viga_clara": (.56, .32, .14),
        "tec_argamassa": (.52, .50, .46),
        "tec_agua": (.05, .24, .42),
        "tec_mata": (.10, .22, .05),
        "tec_campo": (.17, .25, .07),
    })
    castelo.TIPO.update({"tec_viga": "madeira", "tec_viga_clara": "madeira", "tec_ferrugem": "bloco", "tec_calcario": "bloco", "tec_argamassa": "bloco"})
V, VC, ACO = "tec_viga", "tec_viga_clara", "barracks_aco"


# ------------------------------------------------------------------ peças
@contextmanager
def pose(m, x=0, y=0, z=0, rx=0, ry=0, rz=0, esc=1):
    """rz gira em planta; rx negativo deita o topo para trás; ry positivo tomba o topo para +X."""
    antes, R = m.M, lambda g, e: Matrix.Rotation(math.radians(g), 4, e)
    m.M = antes @ Matrix.Translation((x, y, z)) @ R(rz, "Z") @ R(rx, "X") @ R(ry, "Y") @ Matrix.Scale(esc, 4)
    yield m
    m.M = antes


def deitado(m, mat, a, b, r1, r2=None, n=28, tom=.5):
    """Cilindro entre dois pontos, com as duas tampas. O da Oficina desenha o corpo duas vezes, e de perto isso mancha."""
    a, b, r2 = Vector(a), Vector(b), r1 if r2 is None else r2
    antes = m.M
    m.M = antes @ Matrix.Translation(a) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    m.cil(mat, (0, 0, 0), r1, r2, (b - a).length, n, tom=tom)
    m.faces(mat, [(r1 * math.cos(-2 * math.pi * i / n), r1 * math.sin(-2 * math.pi * i / n), 0) for i in range(n)], [tuple(range(n))], tom=tom)
    m.M = antes


def saco(m, x, y, z, r):
    """Saco do Armazém, mais liso e com a boca amarrada."""
    m.bola("ware_saco", (x, y, z + r * .72), (r, r * .85, r * .8), 30, .5)
    m.cil("ware_saco", (x, y, z + r * 1.36), r * .22, r * .36, r * .5, 20, tom=.7)
    m.cil("tec_vermelho", (x, y, z + r * 1.38), r * .33, r * .33, r * .2, 20, tom=.7)


def fita(m, mat, pts, larg, y0, y1, tom=None):
    """Lâmina no plano XZ: linha do meio pts, meia largura larg(t) com t de 0 a 1."""
    n, A, B = len(pts) - 1, [], []
    for i, p in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(n, i + 1)]
        dx, dz = b[0] - a[0], b[1] - a[1]
        q, w = math.hypot(dx, dz), larg(i / n)
        A.append((p[0] + dz / q * w, p[1] - dx / q * w))
        B.append((p[0] - dz / q * w, p[1] + dx / q * w))
    for i in range(n):
        m.prisma(mat, [A[i], A[i + 1], B[i + 1], B[i]], y0, y1, tom)


def disco(m, mat, x, z, r, y0, y1, tom=.6, n=32):
    m.prisma(mat, [(x + r * math.cos(2 * math.pi * i / n), z + r * math.sin(2 * math.pi * i / n)) for i in range(n)], y0, y1, tom)


def espada(m, comp=4., w=.34):
    """Guarda na origem, ponta em +Z, lâmina virada para -Y."""
    for f in (-1, 1):
        for q, tom in ((-1, .95), (1, .45)):
            P = [(q * w, 0, 0), (0, f * .1, 0), (0, f * .1, comp - .6), (q * w, 0, comp - .6), (0, 0, comp)]
            m.faces(ACO, P, [(0, 1, 2, 3), (3, 2, 4)], tom=tom)
    m.caixa("ouro_pano", (0, 0, -.2), (1.75, .3, .28), .06)
    for q in (-1, 1):
        m.bola("ouro_pano", (q * .88, 0, -.06), .2, 12)
    m.viga("tec_vermelho", (0, 0, -1.05), (0, 0, -.15), .24)
    m.bola("ouro_pano", (0, 0, -1.2), .26, 14)


def peao(m, x, y, z, cor, e=1.):
    m.cil(cor, (x, y, z), .36 * e, .32 * e, .16 * e, 20, tom=.5)
    m.cil(cor, (x, y, z + .16 * e), .25 * e, .13 * e, .5 * e, 20, tom=.6)
    m.bola(cor, (x, y, z + .82 * e), .25 * e, 16, .7)


def rolo(m, a, b, r):
    """Ponta enrolada do pergaminho."""
    deitado(m, "tec_pergaminho", a, b, r, n=20, tom=.8)
    a, b = Vector(a), Vector(b)
    u = (b - a).normalized() * .02
    deitado(m, "tec_pergaminho_avesso", a - u, b + u, r * .62, n=16, tom=.4)


# ------------------------------------------------------------------ objetos
def agriculture():
    """Feixe de trigo amarrado com faixa vermelha e, na frente, uma foice de aço."""
    m = Malha(3)
    for i in range(58):
        a, q = i * 2.39996, math.sqrt((i + .5) / 58)
        c, s = math.cos(a) * q, math.sin(a) * q
        P = [Vector((c * .95, s * .95, 0)), Vector((c * .42, s * .42, 1.55)), Vector((c * 1.15, s * 1.0, 3.2 - .35 * q + m.r.uniform(-.15, .15)))]
        m.viga("palha", P[0], P[1], .13)
        m.viga("palha", P[1], P[2], .1)
        d = (P[2] - P[1]).normalized() + Vector((c, s, 0)) * .35
        antes = m.M
        m.M = antes @ Matrix.Translation(P[2]) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        for k in range(3):
            m.bola("farm_trigo", (0, 0, .15 + .24 * k), (.17 - .02 * k, .17 - .02 * k, .2), 8)
        m.M = antes
    m.cil("tec_vermelho", (0, 0, 1.36), .53, .53, .4, 24, tom=.7)
    with pose(m, .95, -1.5, 1.2, rx=-18, ry=8):
        P = [(1.12 * math.cos(t), 1.12 * math.sin(t)) for t in (math.radians(-105 + 235 * i / 26) for i in range(27))]
        fita(m, ACO, P, lambda t: .02 + .24 * (1 - t) ** .7, -.07, .07, .85)
        fita(m, "tec_aco", [(x * (1 + .1 * (1 - i / 26)), z * (1 + .1 * (1 - i / 26))) for i, (x, z) in enumerate(P)], lambda t: .02 + .13 * (1 - t) ** .7, -.11, .05, .5)   # dorso escuro
        m.viga(VC, (-.22, 0, -1.12), (-1.35, 0, -1.12), .3)
        m.viga("tec_aco", (-.18, 0, -1.12), (-.42, 0, -1.12), .35)
    return m


def mining():
    """Picareta com a ponta cravada numa rocha com pedaços grandes de minério cor de ferrugem."""
    m = Malha(8)
    iron_mine._material_rocha()
    for x, y, r, a in ((0, .3, 1.75, .85), (-1.35, .1, 1.15, .75), (1.4, 0, 1.2, .8), (.4, -1.0, .95, .7)):
        iron_mine.pedra(m, x, y, 0, r, "mina_rocha", a)
    for x, y, z, r in ((-.95, -.95, .45, .42), (.05, -1.1, 1.1, .4), (1.5, -1.05, .5, .45), (.75, -1.75, .15, .36), (-1.7, -.8, -.05, .34)):
        quarry.pedregulho(m, x, y, z, r, "tec_ferrugem", .85)
    with pose(m, .75, -.5, 3.0, rx=-12, ry=-52):
        P = [(-1.75 + 3.5 * i / 20, -.42 * (abs(i / 10 - 1)) ** 1.8) for i in range(21)]
        fita(m, "tec_aco_claro", P, lambda t: .05 + .21 * (1 - abs(2 * t - 1) ** 1.6), -.14, .14, .7)
        m.caixa("tec_aco", (0, 0, -.3), (.56, .46, .6), .06)
        m.viga(VC, (0, 0, -.2), (0, 0, .2), .3)
        m.viga(VC, (0, 0, .1), (0, 0, 3.3), .29, .8)
    return m


def weaponsmithing():
    """Espada de guarda dourada deitada sobre uma bigorna, num cepo de madeira."""
    m = Malha(5)
    m.cil(V, (0, 0, .3), 1.3, 1.22, .7, 32, tom=.5)
    m.cil(VC, (0, 0, 1.0), 1.1, 1.1, .02, 32, tom=.7)
    m.cil("tec_aco_claro", (0, 0, .5), 1.32, 1.3, .2, 32, False)
    A = "tec_aco"
    m.caixa(A, (0, 0, 1.0), (2.1, 1.35, .36), .08)
    m.prisma(A, [(-.8, 1.34), (.8, 1.34), (.52, 1.75), (.8, 2.12), (-.8, 2.12), (-.52, 1.75)], -.45, .45)
    m.caixa(A, (-.15, 0, 2.05), (2.7, 1.25, .62), .07)
    m.caixa(A, (-.15, 0, 2.62), (2.6, 1.15, .08), .02, .9)
    deitado(m, A, (1.15, 0, 2.38), (2.75, 0, 2.5), .46, .05, 22)
    with pose(m, .62, -1.35, 2.86, rx=-84, rz=33):
        espada(m, 4.3, .42)
    return m


def tactics():
    """Mesa de campanha com o terreno pintado, peões vermelhos e azuis frente a frente e uma bandeira de cada lado."""
    m = Malha(6)
    W, D, Z = 5.0, 3.5, 1.7
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.caixa(V, (sx * (W / 2 - .35), sy * (D / 2 - .35), 0), (.42, .42, Z), .05)
    m.caixa(V, (0, 0, Z - .3), (W - .4, D - .4, .3), .03)
    m.caixa(VC, (0, 0, Z), (W, D, .28), .06)
    m.caixa("tec_campo", (0, 0, Z + .24), (W - .5, D - .5, .08), .02, .6)
    z = Z + .32
    for i in range(12):                                  # rio que separa os dois lados
        f = lambda k: (.25 * math.sin(k * .9), -D / 2 + .3 + (D - .6) * k / 12)
        a, b = f(i), f(i + 1)
        m.faces("tec_agua", [(a[0] - .2, a[1], z + .01), (a[0] + .2, a[1], z + .01), (b[0] + .2, b[1], z + .01), (b[0] - .2, b[1], z + .01)], [(0, 1, 2, 3)], tom=.6)
    for s, cor in ((-1, "tec_vermelho"), (1, "tec_azul")):
        for x, y in ((.85, -1.05), (.85, .1), (1.7, -.75)):
            peao(m, s * x, y, z, cor, 1.15)
        with m.em(s * 1.75, .75, z):
            m.cil("ouro_pano", (0, 0, 0), .3, .24, .14, 16)
            m.cil(VC, (0, 0, 0), .08, .07, 2.6, 10)
            m.bola("ouro_pano", (0, 0, 2.66), .14, 10)
            m.prisma(cor, [(0, 1.35), (s * 1.35, 1.95), (0, 2.5)][::s], -.04, .04, .7)
    return m


def ironworking():
    """Armadura de ferro num suporte de madeira: elmo fechado, peitoral, ombreiras de lâminas, saia e cinto de couro."""
    m = Malha(4)
    A, E, n = "relevo_ferro", "tec_ferro_escuro", 48

    def casca(mat, S, tom=.7, quina=0.):
        """Seções elípticas (z, raio em X, raio em Y); quina puxa a frente para uma aresta no meio do peito."""
        P = []
        for z, rx, ry in S:
            for i in range(n):
                g = 2 * math.pi * i / n
                c, d = math.cos(g), math.sin(g)
                P.append((rx * c, ry * d - quina * ry * max(0, 1 - abs(c) * 2.2) * (d < 0), z))
        m.faces(mat, P, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(S) - 1) for i in range(n)], tom=tom)
    for g in (0, 90):                                    # suporte
        with m.em(rot=g + 20):
            m.caixa(V, (0, 0, 0), (2.5, .42, .32), .05)
    m.caixa(VC, (0, 0, .25), (.46, .46, 1.8), .04)
    with m.em(0, 0, 1.95):
        for k in range(2, -1, -1):                       # saia de lâminas
            z, r = -.3 * k, 1.03 + .1 * k
            casca(A, [(z - .4, r + .13, r * .8 + .1), (z + .05, r, r * .8)], .6)
            casca(E, [(z - .45, r + .19, r * .8 + .16), (z - .32, r + .16, r * .8 + .13)], .3)
        casca(A, [(0, 1.0, .8), (.35, 1.05, .86), (.8, 1.22, 1.0), (1.3, 1.36, 1.1), (1.8, 1.38, 1.06), (2.25, 1.26, .88), (2.6, .95, .68), (2.8, .6, .5)], .75, .2)
        casca(A, [(0, 1.05, .85), (.35, 1.11, .92), (.8, 1.28, 1.06), (1.12, 1.38, 1.13)], .6, .2)     # placa de baixo, sobre a de cima
        casca(E, [(1.08, 1.4, 1.15), (1.08, 1.45, 1.2), (1.24, 1.47, 1.21), (1.24, 1.34, 1.08)], .3, .2)
        casca(E, [(-.9, 1.27, 1.05), (.1, 1.06, .87)], .3)                              # fundo, para não vazar entre as lâminas
        for k in range(5):                               # rebites
            g = math.radians(-90 + 32 * (k - 2))
            m.bola("ouro_pano", (1.47 * math.cos(g), 1.21 * math.sin(g) * (1.2 if k == 2 else 1.04 if k in (1, 3) else 1), 1.16), .1, 12)
        casca(V, [(-.1, 1.1, .92), (-.1, 1.14, .96), (.26, 1.16, 1.0), (.26, 1.08, .9)], .3, .1)
        m.caixa("ouro_pano", (0, -1.13, -.16), (.5, .18, .5), .05)
        for s in (-1, 1):
            for x, z, r in ((1.68, 1.38, .5), (1.6, 1.72, .57), (1.46, 2.06, .66)):     # ombreira, de baixo para cima
                with pose(m, s * x, -.05, z, ry=s * 24):
                    casca(A, [(r * .85 * math.sin(math.pi * t / 14), r * math.cos(math.pi * t / 14) + .001, r * 1.2 * math.cos(math.pi * t / 14) + .001) for t in range(8)], .7)
                    casca(E, [(-.05, r + .03, r * 1.2 + .03), (-.05, r + .07, r * 1.2 + .07), (.1, r + .05, r * 1.2 + .05), (.1, r - .05, r * 1.2 - .05)], .3)
        casca(E, [(2.68, .74, .62), (2.95, .6, .54)], .4)                               # gola
        with m.em(0, 0, 2.85):                           # elmo fechado: fenda dos olhos entre dois reforços
            casca(A, [(0, .6, .6), (.25, .66, .7), (.75, .7, .76), (1.05, .69, .73), (1.35, .56, .6), (1.55, .34, .37), (1.64, .001, .001)], .75, .22)
            casca("escuro", [(.72, .72, .79), (.9, .72, .78)], .5, .22)
            casca(E, [(.9, .73, .79), (.9, .76, .82), (1.04, .75, .8), (1.04, .69, .73)], .3, .22)
            casca(E, [(.58, .69, .75), (.58, .75, .81), (.72, .76, .82), (.72, .7, .76)], .3, .22)
            m.caixa(E, (0, -.93, .1), (.13, .12, .6), .03)
    return m


def fortress_doctrine():
    """Maquete de torre ameada com dois trechos de muralha, sobre uma prancha de madeira."""
    m = Malha(9)
    m.caixa(V, (0, 0, -.42), (4.5, 4.5, .26), .05)
    m.caixa(VC, (0, 0, -.18), (4.2, 4.2, .18), .05)
    with m.em(0, .3, 0):
        m.torre_q(2.3, 3.7)
        for rot in (0, 90):
            with m.em(rot=rot):
                with m.em(0, -1.15, 2.2):
                    m.janela(.42, .85)
        with m.em(0, -1.15, .02):
            m.portao(.95, 1.45)
        with m.em(0, 0, 3.95):
            m.cil("madeira_clara", (0, 0, 0), .08, .07, 1.0, 8)
            with m.em(z=.75):
                m.flamula(1.1, 1.7, .8)
        with m.em(rot=0):
            m.muro((1.1, -.55), (2.08, -.55), 1.5, .7)
            m.muro((-2.08, -.55), (-1.1, -.55), 1.5, .7)
    return m


def logistics_core():
    """Dois caixotes empilhados, o de cima cintado com corda, um barril e um saco cheio."""
    m = Malha(7)
    warehouse.caixote(m, -.55, .75, 0, 2.0, 0)
    warehouse.caixote(m, -.6, .8, 2.0, 1.5, 9)
    with m.em(-.6, .8, 2.0, 9):                          # só no de cima: no de baixo a corda parecia sair do saco
        m.caixa("ware_corda", (0, 0, -.01), (.17, 1.64, 1.57), .02)
        m.caixa("ware_corda", (0, 0, -.01), (1.64, .17, 1.56), .02)
    warehouse.barril(m, 1.35, .45, 0, .85, 2.1)
    with m.em(.55, -1.05, 0):
        saco(m, 0, 0, 0, .88)
    return m


def supply_lines():
    """Carroça comprida com cobertura de lona sobre arcos, rodas grandes e varal."""
    m = Malha(12)
    L, W = 4.6, 1.9
    m.caixa(V, (0, 0, .95), (L, W, .25), .04)
    for s in (-1, 1):
        for i in range(2):
            m.caixa(VC, (0, s * W / 2, 1.2 + i * .36), (L + .1, .13, .33), .03)
        for x in (-1.45, 1.45):
            with m.em(x, s * (W / 2 + .3), .98, esc=4.1):
                m.roda(0, 0, 0)
            m.caixa(V, (x, s * W / 2, .85), (.2, .5, .22), .03)
    for s in (-1, 1):
        m.caixa(VC, (s * L / 2, 0, 1.2), (.13, W, .7), .03)
    n, k = 20, 40                                        # lona: arco em YZ, com barriga entre as costelas
    def p(i, j, o=0.):
        x = (i / k - .5) * (L + .5)
        r = 1.13 - .07 * abs(math.sin(math.pi * 4 * i / k)) + o
        a = math.pi * j / n
        return (x + .22 * math.sin(a) * (2 * i / k - 1), -r * math.cos(a), 1.8 + r * 1.35 * math.sin(a) ** .85)
    P = [p(i, j) for i in range(k + 1) for j in range(n + 1)]
    F = [(i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1) for i in range(k) for j in range(n)]
    m.faces("siege_lona", P, F, tom=.8)
    for i in range(0, k + 1, 10):
        for j in range(n):
            m.viga("siege_lona_costura" if 0 < i < k else "siege_lona", p(i, j, .02), p(i, j + 1, .02), .1 if 0 < i < k else .17, .6)
    with m.em(L / 2 - .45, 0, 1.35):                     # carga na boca da lona
        saco(m, 0, -.4, 0, .55)
        saco(m, .05, .45, 0, .5)
    m.viga(VC, (L / 2, 0, 1.0), (L / 2 + 1.5, 0, .45), .2)
    m.viga(VC, (L / 2 + 1.4, -.6, .5), (L / 2 + 1.4, .6, .5), .16)
    return m


def masonry():
    """Muro de blocos em degraus, ainda em obra, com argamassa fresca e uma colher de pedreiro grande."""
    m = Malha(14)
    B, H = 1.25, .82
    for c, (a, n) in enumerate(((0, 4), (.5, 3), (0, 2), (.0, 1))):
        for i in range(n):
            x = -2.5 + (a + i + .5) * B
            m.caixa("tec_calcario", (x, 0, c * H), (B - .07, 1.15, H - .08), .07)
        x0 = -2.5 + a * B
        if c < 3:
            m.caixa("tec_argamassa", (x0 + n * B / 2, 0, (c + 1) * H - .1), (n * B - .12, 1.02, .12), .03)
        if a and c:
            m.caixa("tec_calcario", (-2.5 + a * B / 2, 0, c * H), (a * B - .07, 1.15, H - .08), .07)
            m.caixa("tec_argamassa", (-2.5 + a * B / 2, 0, (c + 1) * H - .1), (a * B - .1, 1.02, .12), .03)
    with pose(m, 1.2, -1.15, 1.75, rx=-20, ry=-24, esc=1.12):     # colher: lâmina para baixo, cabo para cima
        m.prisma("tec_aco", [(0, -1.75), (.78, .05), (.55, .3), (-.55, .3), (-.78, .05)], -.07, .07, .9)
        m.prisma("tec_argamassa", [(-.02, -1.5), (.42, -.78), (.12, -.55), (-.2, -.7), (-.46, -.74)], -.2, -.05, 1.)
        m.viga("tec_aco", (0, -.05, .1), (0, -.42, .55), .17)
        m.viga("tec_aco", (0, -.42, .5), (0, -.42, .85), .17)
        deitado(m, "tec_vermelho", (0, -.42, .8), (0, -.42, 2.0), .2, .24, 16)
        m.bola("tec_vermelho", (0, -.42, 2.0), .24, 14)
    return m


def engineering():
    """Guindaste de madeira com roda dentada no pé, corda e um bloco de pedra suspenso."""
    m = Malha(15)
    xm, alt = -.7, 4.9
    m.caixa(V, (-.2, 0, 0), (4.2, .5, .34), .05)
    m.caixa(V, (xm, 0, 0), (.5, 2.4, .34), .05)
    for s in (-1, 1):
        m.viga(V, (xm, s * 1.05, .25), (xm, s * .1, 2.0), .22)
    m.viga(V, (xm + 1.5, 0, .25), (xm, 0, 2.1), .24)
    m.caixa(VC, (xm, 0, .3), (.46, .46, alt - .3), .05)
    ponta = (2.0, 0, 5.2)
    m.viga(VC, (xm - 1.3, 0, alt - .55), (ponta[0] + .25, 0, ponta[2] + .05), .42)
    m.viga(VC, (xm, 0, 2.95), (.85, 0, 4.7), .28)
    m.caixa("tec_aco", (xm, 0, alt - .75), (.62, .62, .62), .05)
    x, z, r, y = xm - .55, 1.55, 1.1, -.5               # roda dentada
    for i in range(12):
        a = math.pi * i / 6
        with pose(m, x + math.cos(a) * r, y, z + math.sin(a) * r, ry=-math.degrees(a)):
            m.caixa(VC, (.12, 0, -.16), (.5, .34, .32), .04, .8)
    quarry.anel(m, V, x, y, z, r - .1, .34, 24)
    for i in range(3):
        a = math.pi * i / 3 + .26
        m.viga(VC, (x - (r - .2) * math.cos(a), y, z - (r - .2) * math.sin(a)), (x + (r - .2) * math.cos(a), y, z + (r - .2) * math.sin(a)), .2, .7)
    deitado(m, "tec_aco", (x, y - .3, z), (x, .3, z), .24, n=18)
    m.viga("siege_corda", (x - .1, -.25, z), (xm - 1.15, -.25, alt - .4), .11)
    disco(m, "tec_aco", ponta[0], ponta[2] - .28, .36, -.32, .32)
    m.viga("siege_corda", (ponta[0], -.05, 3.0), (ponta[0], -.05, ponta[2] - .3), .13)
    with m.em(ponta[0], 0, 1.35, -24):
        m.caixa("quarry_bloco", (0, 0, 0), (1.5, 1.2, 1.1), .08, .8)
        for q in (-.42, .42):
            m.caixa("quarry_corda_escura", (q, 0, -.03), (.14, 1.28, 1.17), .02)
            for s in (-1, 1):
                m.viga("siege_corda", (q, s * .55, 1.12), (0, 0, 1.75), .1)
    return m


def cartography():
    """Mapa de pergaminho aberto, com rio, serra e rota tracejada, e uma bússola de latão sobre o canto."""
    m = Malha(16)
    W, H = 5.2, 3.5
    with pose(m, rx=-58):
        n = 24
        y = lambda x: .10 * math.sin(x * 1.5)
        X = [-W / 2 + W * i / n for i in range(n + 1)]
        for a, b in zip(X, X[1:]):
            m.faces("tec_pergaminho", [(a, y(a), 0), (b, y(b), 0), (b, y(b), H), (a, y(a), H), (a, y(a) + .06, 0), (b, y(b) + .06, 0), (b, y(b) + .06, H), (a, y(a) + .06, H)],
                    [(0, 1, 2, 3), (7, 6, 5, 4), (4, 5, 1, 0), (3, 2, 6, 7)], tom=.75)
        for s in (-1, 1):
            rolo(m, (s * W / 2, y(s * W / 2) - .2, -.12), (s * W / 2, y(s * W / 2) - .2, H + .12), .32)
        def traco(mat, P, w):
            L = []                                       # contínuo: em trechos soltos as curvas abriam fendas
            for i, c in enumerate(P):
                a, b = P[max(0, i - 1)], P[min(len(P) - 1, i + 1)]
                dx, dz = b[0] - a[0], b[1] - a[1]
                q = math.hypot(dx, dz) / w
                L += [(c[0] + f * dz / q, y(c[0] + f * dz / q) - .02, max(.02, min(H - .02, c[1] - f * dx / q))) for f in (1, -1)]
            m.faces(mat, L, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(P) - 1)], tom=.6)
        traco("tec_agua", [(-.75 + .3 * math.sin(i * .55), H * i / 16) for i in range(17)], .17)
        for x, z, e in ((-1.85, 2.2, .55), (-1.3, 2.35, .42), (.45, 2.55, .5), (1.05, 2.4, .62)):
            m.prisma("tec_viga", [(x - e, z), (x + e, z), (x, z + e * 1.4)], y(x) - .12, y(x), .5)
        for x, z in ((-1.9, .7), (-1.5, .5), (-1.65, 1.05)):
            disco(m, "tec_mata", x, z, .26, y(x) - .1, y(x))
        R = [(-1.2 + 2.9 * i / 14, 1.45 + .35 * math.sin(i * .5)) for i in range(15)]
        for i in range(0, 14, 2):
            traco("tec_vermelho", R[i:i + 2], .09)
        xb, zb, r = 1.25, .55, 1.08                      # bússola
        disco(m, "tes_latao", xb, zb, r, -.55, -.05, .6, 40)
        disco(m, "embassy_creme", xb, zb, r * .8, -.57, -.5, .7, 40)
        for i in range(4):
            a = math.pi * i / 2 + .5
            disco(m, "tec_tinta", xb + .62 * math.cos(a), zb + .62 * math.sin(a), .1, -.6, -.55, .5, 12)
        for s, cor in ((1, "tec_vermelho"), (-1, "tec_tinta")):
            c, q = math.cos(1.1), math.sin(1.1)
            m.prisma(cor, [(xb - q * .22, zb + c * .22), (xb + q * .22, zb - c * .22), (xb + s * c * .72, zb + s * q * .72)], -.68, -.6, .7)
        disco(m, "tes_latao", xb, zb, .13, -.74, -.6)
    return m


def pathfinding():
    """Poste de encruzilhada com três placas em seta e uma lanterna acesa pendurada."""
    m = Malha(17)
    m.caixa(V, (0, 0, 0), (.42, .42, 5.3), .06)
    m.cil(V, (0, 0, 5.3), .3, .02, .35, 4, fase=.5)
    for z, s, g, L in ((4.25, 1, -8, 2.5), (3.2, -1, 10, 2.45), (2.15, 1, 6, 2.0)):
        with m.em(0, 0, z, g):
            P = [(-.55, 0), (L - .55, 0), (L, .42), (L - .55, .84), (-.55, .84)]
            m.prisma(VC, P if s > 0 else [(-x, q) for x, q in reversed(P)], -.44, -.24, .75)
            for q in (.2, .64):
                m.bola("tec_aco", (0, -.46, q), .08, 8)
            for a in (.55, 1.25):
                m.caixa(V, (s * a * L / 2.5 + s * .12, -.45, .36), (.42, .04, .12), .01)
    m.viga(V, (0, -.05, 2.75), (-1.45, -.05, 2.75), .2)  # braço e lanterna
    m.viga(V, (0, -.05, 1.9), (-.75, -.05, 2.7), .15)
    x, y, z = -1.3, -.05, 1.05
    m.viga("tec_aco", (x, y, z + 1.3), (x, y, 2.7), .08)
    m.caixa("tec_aco", (x, y, z), (.78, .78, .14), .03)
    m.caixa("vidro", (x, y, z + .12), (.5, .5, .78), .03)
    for a in (-1, 1):
        for b in (-1, 1):
            m.caixa("tec_aco", (x + a * .32, y + b * .32, z + .1), (.1, .1, .8), .01)
    m.cil("tec_aco", (x, y, z + .88), .62, .1, .4, 4, fase=.5)
    for a, r in ((200, .55), (260, .5), (320, .6), (20, .45), (110, .5)):
        quarry.pedregulho(m, .55 * math.cos(math.radians(a)), .5 * math.sin(math.radians(a)), 0, r, "quarry_rocha")
    return m


def diplomatic_relations():
    """Tratado de pergaminho com selo de cera e fita, na frente de duas bandeiras cruzadas."""
    m = Malha(18)
    with pose(m, rx=-16):
        for s, cor in ((-1, "tec_ocre"), (1, "tec_azul")):
            antes = m.M
            m.M = antes @ Matrix.Translation((0, .55 + .12 * s, 0)) @ Matrix.Diagonal((s, 1, 1, 1))
            embassy.bandeira(m, (-1.0, 0, 0), (1.55, 0, 5.1), "cauda", cor, None, 1.9, 1.75, None)
            m.M = antes
        W, H, z0 = 2.7, 3.3, .35
        n = 14
        y = lambda v: -.5 - .16 * math.sin(math.pi * v)
        for i in range(n):
            a, b = i / n, (i + 1) / n
            P = [(q * W / 2, y(t) + o, z0 + H * t) for o in (0, .07) for t in (a, b) for q in (-1, 1)]
            m.faces("tec_pergaminho", P, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 2, 6, 4), (1, 5, 7, 3)], tom=.75)
        rolo(m, (-W / 2 - .15, -.6, z0), (W / 2 + .15, -.6, z0), .27)
        rolo(m, (-W / 2 - .15, -.6, z0 + H), (W / 2 + .15, -.6, z0 + H), .27)
        for i, L in enumerate((1.9, 1.9, 1.9, 1.0)):
            z = z0 + H - .72 - i * .42
            m.caixa("tec_tinta", (-.95 + L / 2, y((z - z0) / H) - .03, z), (L, .05, .14), .01)
        for s in (-1, 1):
            m.prisma("tec_vermelho", [(.6 + s * .02, 1.1), (.6 + s * .42, -.05), (.6 + s * .22, .08), (.6 + s * .06, -.1)][::s], -.93, -.88, .3)
        disco(m, "tec_vermelho", .6, 1.2, .56, -1.02, -.6, .8)
        disco(m, "tec_vermelho", .6, 1.2, .36, -1.1, -.9, .3)
        m.prisma("tec_vermelho", [(.6, .98), (.8, 1.2), (.6, 1.42), (.4, 1.2)], -1.16, -1.05, 1.)
    return m


def trade_agreements():
    """Balança de dois pratos: moedas de ouro de um lado, um saco de mercadoria do outro."""
    m = Malha(19)
    L, G = "tes_latao", "ouro_pano"
    m.cil(V, (0, 0, 0), 1.15, 1.05, .3, 32, tom=.6)
    m.cil(L, (0, 0, .3), .8, .3, .3, 28, tom=.6)
    m.cil(L, (0, 0, .5), .19, .15, 3.9, 20, tom=.6)
    m.bola(L, (0, 0, 2.0), (.32, .32, .24), 18, .7)
    m.bola(L, (0, 0, 4.75), .3, 18, .7)
    g = math.radians(8)
    for s, z in ((-1, 0), (1, 0)):
        x, zt = s * 2.15 * math.cos(g), 4.4 + s * 2.15 * math.sin(g)
        m.viga(L, (0, 0, 4.4), (x, 0, zt), .27, .6)
        m.bola(L, (x, 0, zt), .2, 14, .7)
        zp, r = zt - 2.55, 1.18
        for a in (90, 210, 330):
            t = math.radians(a)
            m.viga("tec_corrente", (x, 0, zt), (x + r * math.cos(t), r * math.sin(t), zp), .09, .5)
        for i in range(5):
            b0, b1 = math.pi / 2 * i / 5, math.pi / 2 * (i + 1) / 5
            m.cil(L, (x, 0, zp - .5 * math.cos(b0)), max(.02, r * math.sin(b0)), r * math.sin(b1), .5 * (math.cos(b0) - math.cos(b1)), 32, False, .5)
        m.cil("tes_ouro_velho", (x, 0, zp - .1), r - .06, r - .06, .02, 32, tom=.2)
        quarry_aro(m, L, x, zp, r)
        if s < 0:
            for a, b, n in ((-.45, .3, 5), (.42, .3, 7), (-.05, -.42, 4)):
                treasury.pilha(m, x + a, b, n, .42, .17, zp - .08, .04)
        else:
            saco(m, x, 0, zp - .1, .78)
    return m


def quarry_aro(m, mat, x, z, r):
    """Beiço horizontal do prato."""
    for i in range(32):
        a, b = 2 * math.pi * i / 32, 2 * math.pi * (i + 1) / 32
        m.viga(mat, (x + r * math.cos(a), r * math.sin(a), z), (x + r * math.cos(b), r * math.sin(b), z), .12, .7)


def siege_engineering():
    """Catapulta de contrapeso da Oficina de cerco, com colher, pedra redonda e quatro rodas."""
    m = Malha(20)
    siege_workshop.catapulta(m, H=2.75, longo=2.75, curto=1.45, ang=45, peso=1.35, larg=1.9, r=.85)
    return m


def fortification_breaking():
    """Aríete sobre rodas: tora com cabeça de carneiro em ferro, pendurada por cordas em dois cavaletes."""
    m = Malha(21)
    for s in (-1, 1):
        m.caixa(V, (.1, s * 1.05, .62), (3.8, .34, .34), .05)
        for x in (-1.2, 1.4):
            with m.em(0, s * .22, 0):
                siege_workshop.roda(m, x, s * 1.05 + (.1 if s < 0 else .12), .62, .62, .24)
        m.viga(VC, (-1.2, s * 1.05, .85), (-1.0, s * .06, 3.9), .27)
        m.viga(VC, (1.4, s * 1.05, .85), (1.2, s * .06, 3.9), .27)
    for x in (-1.6, .1, 1.8):
        m.caixa(V, (x, 0, .64), (.28, 2.1, .26), .04)
    m.viga(V, (-1.45, 0, 3.95), (1.65, 0, 3.95), .34)
    z = 1.95
    deitado(m, VC, (-2.5, 0, z), (2.6, 0, z), .52, n=22, tom=.8)
    for x in (-1.0, 1.2):
        deitado(m, "siege_corda", (x - .16, 0, z), (x + .16, 0, z), .57, n=22)
        for s in (-1, 1):
            m.viga("siege_corda", (x, s * .45, z + .2), (x, 0, 3.85), .12)
    deitado(m, "tec_aco", (-2.7, 0, z), (-1.75, 0, z), .66)
    A, C = "tec_aco", "tec_chifre"                       # cabeça de carneiro: crânio, focinho e chifres
    with m.em(-3.0, 0, z, esc=1.35):
        m.bola(A, (0, 0, .08), (.8, .62, .78), 32, .7)
        deitado(m, A, (-.3, 0, .05), (-1.1, 0, -.42), .56, .4, tom=.7)
        m.bola(A, (-1.1, 0, -.42), .41, 24, .7)
        for s in (-1, 1):
            P = []
            for i in range(27):
                t = i / 26
                g, q = math.radians(75 - 400 * t), (.84 - .5 * t) * min(1, .5 + 3 * t)      # a raiz nasce dentro do crânio
                P.append((.2 + q * math.cos(g), s * min(.45 + .38 * t, .2 + 2.5 * t), .12 + q * math.sin(g)))
            for i, (a, b) in enumerate(zip(P, P[1:])):
                deitado(m, C, a, b, .27 - .008 * i, .262 - .008 * i, 14, .7 if i % 4 else 0)
                m.bola(C, b, .26 - .008 * i, 14, .7)
            m.bola("tec_tinta", (-.62, s * .4, .3), .12, 12)
    return m


OBJETOS = {     # código -> (modelo, giro em graus)
    "agriculture": (agriculture, 0), "mining": (mining, 0), "weaponsmithing": (weaponsmithing, 0), "tactics": (tactics, -14),
    "ironworking": (ironworking, -24), "fortress_doctrine": (fortress_doctrine, -45), "logistics_core": (logistics_core, -38), "supply_lines": (supply_lines, -30),
    "masonry": (masonry, -22), "engineering": (engineering, -12), "cartography": (cartography, -8), "pathfinding": (pathfinding, -8),
    "diplomatic_relations": (diplomatic_relations, -6), "trade_agreements": (trade_agreements, 0), "siege_engineering": (siege_engineering, -28), "fortification_breaking": (fortification_breaking, 32),
}


# ------------------------------------------------------------------ render
def renderizar(nome, a):
    t = time.time()
    modelo, giro = OBJETOS[nome]
    sc = castelo.cena(LADO * a.super, LADO * a.super, 10, 0, a.amostras, a.cpu)
    objs = castelo.criar(modelo(), giro, nome)
    bpy.context.view_layer.update()
    P = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
    X, Y = [p.x for p in P], [p.y * castelo.SEN_ELEV + p.z * castelo.COS_ELEV for p in P]
    larg = max(max(X) - min(X), max(Y) - min(Y)) / OCUPA       # o quadro se ajusta ao objeto
    cam = sc.camera
    cam.data.ortho_scale = larg
    cam.location += Vector(((max(X) + min(X)) / 2, 0, 0)) + Vector((0, castelo.SEN_ELEV, castelo.COS_ELEV)) * (max(Y) + min(Y)) / 2
    sc.render.filepath = os.path.join(a.saida, nome + ".png")
    bpy.ops.render.render(write_still=True)
    import inspect
    fontes = [AQUI / "castelo.py", AQUI / "tecnologias.py"]
    corpo = inspect.getsource(modelo)
    fontes += [AQUI / "predios" / f"{k}.py" for k in ("embassy", "iron_mine", "quarry", "siege_workshop", "treasury", "warehouse")
               if k + "." in corpo]
    dados = {"descricao": modelo.__doc__.strip().splitlines()[0], "commit": castelo.versao(str(RAIZ), [str(f) for f in fontes]), "blender": bpy.app.version_string,
             "aparelho": "CPU, 4 threads" if a.cpu else "GPU", "data": datetime.date.today().isoformat(), "super": a.super, "amostras": a.amostras, "cpu": a.cpu,
             "giro": giro, "larg": round(larg, 2), "segundos": round(time.time() - t, 1),
             "sha": {str(f.relative_to(RAIZ)): hashlib.sha256(f.read_bytes()).hexdigest()[:16] for f in fontes}}
    Path(a.saida, nome + ".json").write_text(json.dumps(dados, indent=2, ensure_ascii=False) + "\n")
    print(f"PRONTO {nome} faces={sum(len(o.data.polygons) for o in objs)} tempo={time.time() - t:.0f}s", flush=True)


# ------------------------------------------------------------------ arquivo final
def codigos():
    return [t["code"] for t in json.loads((RAIZ / "packages/game-data/data/technologies.json").read_text())]


def fechar(pasta, destino):
    import numpy as np
    from PIL import Image
    from montagem import paleta
    destino.mkdir(parents=True, exist_ok=True)
    for f in sorted(pasta.glob("*.json")):
        nome, d = f.stem, json.loads(f.read_text())
        v = np.array(Image.open(pasta / f"{nome}.png").convert("RGBA").resize((LADO, LADO), Image.LANCZOS))
        v[v[..., 3] < 6] = 0
        paleta(Image.fromarray(v, "RGBA")).save(destino / f"{nome}.png", optimize=True)
        sha = ", ".join(f"`CastleRoyale/{k}` (SHA-256 começa em `{s}`)" for k, s in d["sha"].items())
        (destino / f"{nome}.prompt.md").write_text("\n".join([
            f"# {nome}.png", "", d["descricao"], "",
            "- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros",
            f"- **Script:** {sha}", f"- **Commit:** {d['commit']}",
            f"- **Blender:** {d['blender']}, Cycles na {d['aparelho']}, denoise OpenImageDenoise", f"- **Data:** {d['data']}",
            f"- **Parâmetros:** `tecnologias.py -- {nome} --super {d['super']} --amostras {d['amostras']}{' --cpu' if d['cpu'] else ''} --saida PASTA`; giro {d['giro']}°, quadro de {d['larg']:g} unidades",
            f"- **Saída:** {LADO}x{LADO} RGBA, renderizado em {LADO * d['super']}x{LADO * d['super']}, reduzido a 256 cores por `montagem.paleta`; sem chão nem sombra em volta",
            f"- **Tempo do render:** {d['segundos']} s",
            "- **Pós-processamento:** `python3 tools/blender/tecnologias.py fechar PASTA apps/mobile/assets/technology`"]) + "\n")
    conferir(destino)


def conferir(destino):
    """Confere nomes, tamanho, alfa, ocupação, centro e peso total; sai com erro se algo falhar."""
    import numpy as np
    from PIL import Image
    erros, total = [], 0
    for nome in codigos():
        f = destino / f"{nome}.png"
        if not f.exists() or not f.with_suffix(".prompt.md").exists():
            erros.append(f"{nome}: falta o PNG ou o .prompt.md")
            continue
        total += f.stat().st_size
        im = Image.open(f)
        a = np.asarray(im.convert("RGBA"))[..., 3]
        ys, xs = np.nonzero(a > 24)
        w, h = xs.max() - xs.min() + 1, ys.max() - ys.min() + 1
        ocupa, cx, cy = max(w, h) / LADO, (xs.max() + xs.min() + 1) / 2 / LADO, (ys.max() + ys.min() + 1) / 2 / LADO
        ruim = [t for t, r in ((f"tamanho {im.size}", im.size != (LADO, LADO)), ("canto opaco", a[0].any() or a[-1].any() or a[:, 0].any() or a[:, -1].any()),
                               (f"ocupação {ocupa:.0%}", not .88 <= ocupa <= .94), (f"centro {cx:.2f};{cy:.2f}", max(abs(cx - .5), abs(cy - .5)) > .01)) if r]
        erros += [f"{nome}: {t}" for t in ruim]
        print(f"{nome:24s} {im.size[0]}x{im.size[1]} {im.mode} ocupa {w / LADO:.0%} x {h / LADO:.0%} cheio {(a > 127).mean():.0%} {f.stat().st_size / 1000:.0f} KB")
    print(f"total {total / 1000:.0f} KB de {TETO / 1000:.0f} KB")
    if total > TETO:
        erros.append("passou do peso total")
    sobra = {f.stem for f in destino.glob("*.png")} - set(codigos())
    erros += [f"{s}: não é código de tecnologia" for s in sorted(sobra)]
    if erros:
        sys.exit("ERRO " + "; ".join(erros))


def folha(destino, saida, cinza=False):
    """Os 16 em 128, 96 e 64 px, sobre o fundo escuro e o claro, e no fim três prédios da Cidade em cada tamanho."""
    from PIL import Image, ImageDraw
    from montagem import fonte
    img = [Image.open(destino / f"{n}.png").convert("RGBA") for n in codigos()]
    for n in ("siege_workshop-level-3", "palace-level-2", "warehouse-level-2"):
        p = Image.open(RAIZ / f"apps/mobile/assets/city/buildings/{n}.png").convert("RGBA")
        img.append(p.crop(p.getbbox()))
    V, faixas, y = 14, [], 0
    for fundo, letra in (((20, 25, 31), (220, 220, 220)), ((244, 239, 229), (40, 40, 40))):
        for s in (128, 96, 64):
            col = 10 if s > 64 else 19
            alt = 26 + -(-len(img) // col) * (s + V)
            faixas.append((fundo, letra, s, col, y, alt))
            y += alt
    f = Image.new("RGB", (10 * (128 + V) + V, y))
    d = ImageDraw.Draw(f)
    for fundo, letra, s, col, y, alt in faixas:
        d.rectangle((0, y, f.width, y + alt), fill=fundo)
        d.text((V, y + 4), f"{s} px", font=fonte(14), fill=letra)
        for i, im in enumerate(img):
            k = im.copy()
            k.thumbnail((s, s), Image.LANCZOS)
            f.paste(k, (V + i % col * (s + V - (3 if s == 64 else 0)) + (s - k.width) // 2, y + 26 + i // col * (s + V) + (s - k.height) // 2), k)
    (f.convert("L") if cinza else f).save(saida)


def main():
    if bpy is None:
        p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        p.add_argument("acao", choices=["fechar", "conferir", "folha"])
        p.add_argument("pastas", nargs="+", type=Path)
        p.add_argument("--cinza", action="store_true")
        a = p.parse_args()
        return folha(*a.pastas, a.cinza) if a.acao == "folha" else globals()[a.acao](*a.pastas)
    p = argparse.ArgumentParser()
    p.add_argument("alvos", nargs="+", choices=[*OBJETOS, "tudo"])
    p.add_argument("--saida", required=True)
    p.add_argument("--super", type=int, default=3, help="superamostragem por eixo")
    p.add_argument("--amostras", type=int, default=48)
    p.add_argument("--cpu", action="store_true")
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    a.saida = os.path.abspath(a.saida)
    os.makedirs(a.saida, exist_ok=True)
    for nome in OBJETOS if "tudo" in a.alvos else a.alvos:
        renderizar(nome, a)


if __name__ == "__main__":
    main()
