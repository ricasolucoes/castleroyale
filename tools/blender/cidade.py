"""Peças da cena da Cidade: lote vazio, arvoredos, chão, ruas, praça do Palácio e muralha.

A tela monta a cena em camadas (chão, ruas, praça, lotes e prédios, muralha), porque a altura das
fileiras muda com o aparelho. As ruas são planas: a tela as estica na vertical para o passo das fileiras. Carregado por castelo.py; cada chave de PECAS é um alvo dele.

Campos: modelo (função que devolve Malha; a docstring vira a descrição), px (tamanho da saída),
larg (unidades na largura; um lote tem 10), base (altura, na imagem, do ponto (0, 0, 0)),
rot e escala do modelo, lados=False para peça que vai de borda a borda, opaca + qualidade para JPEG,
paleta=True para a peça que montagem.py reduz a 256 cores.
"""
import math
import random

import bpy
import numpy as np

from castelo import BASE, CELULA, COR, PRADO, SEN_ELEV, Malha, Nos, capim, esc

LADO = 5.9               # guia dos prédios; eles usam ESCALA de 1,00 a 1,07, quase todos 1,00 ou 1,02
ESC_MURO = 1.5           # a muralha tem a escala das torres do Palácio
RUA = (.235, .215, .180)     # pedra das ruas: gasta e da cor da terra, para a rua não competir com os prédios
GUIA = (.27, .25, .215)
BARRO = (.205, .148, .082)


def lote_vazio():
    """Lote livre: terra batida e nivelada, guia de pedra igual à dos prédios e estacas de demarcação nos cantos."""
    m = Malha(2901)
    R = m.r
    m.caixa("terra_lote", (0, 0, -.02), (LADO, LADO, .05), .02)
    m.meio_fio(LADO)
    for _ in range(34):                      # pedrisco
        a, b, q = R.uniform(-2.6, 2.6), R.uniform(-2.6, 2.6), R.uniform(.05, .13)
        m.caixa("bloco_escuro", (a, b, .02), (q, q * .8, q * .6), .03, torto=3)
    e = 2.35
    cantos = [(-e, -e), (e, -e), (e, e), (-e, e)]
    for x, y in cantos:
        m.caixa("madeira_clara", (x, y, 0), (.15, .15, .62), .03, torto=.3)
    for (x0, y0), (x1, y1) in zip(cantos, cantos[1:] + cantos[:1]):
        n = 8                                # corda com barriga
        p = lambda t: (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, .5 - .22 * 4 * t * (1 - t))
        for i in range(n):
            m.viga("palha", p(i / n), p((i + 1) / n), .045, .5)
    capim(m, LADO - .35, 420, lambda a, b: max(abs(a), abs(b)) < 2.45 + .3 * math.sin(3 * a + 5 * b))
    return m


def arvoredo():
    """Arvoredo baixo, com moitas e pedras, sem guia de lote."""
    m = Malha(2902)
    R = m.r
    for x, y, h, r in ((-1.0, 1.15, 2.7, .95), (.95, .95, 2.35, .85), (-.15, -.35, 2.1, .8), (1.5, -.75, 1.75, .66), (-1.75, -.5, 1.8, .68)):
        m.arvore(x, y, h, r)
    m.cipreste(.15, 2.0, 2.5, .36)
    for x, y, r, c in ((-.9, -1.55, .34, "folha"), (.55, -1.5, .4, "folha_escura"), (2.25, .35, .32, "folha"), (-2.2, .75, .34, "folha_escura"), (1.35, -1.85, .24, "folha")):
        m.arbusto(x, y, r, c, flores=5 if c == "folha" else 0)
    for x, y, q in ((-.2, -1.95, .42), (.12, -2.12, .24), (2.05, -1.35, .34)):
        m.caixa("bloco_escuro", (x, y, -.02), (q, q * .8, q * .6), q * .22, torto=3)
    for _ in range(1500):                    # capim que rareia para fora, sem contorno de lote
        a, d = R.uniform(0, 6.2832), 2.75 * R.random() ** .6
        d *= 1 + .14 * math.sin(3 * a + 1) + .08 * math.sin(7 * a)
        with m.em(d * math.cos(a), d * math.sin(a), 0, 0, 1.5):
            capim(m, .1, 1, mat=R.choice(["grama", "grama", "folha_clara"]))
    return m


def _materiais():
    """Materiais do chão da cidade: sem oclusão, porque a peça é plana, e com pouco contraste interno."""
    def liso(nome, cor, claro, escuro, grao, rel, mancha=None):
        if nome in bpy.data.materials:
            return
        mat = bpy.data.materials.new(nome)
        mat.use_nodes = True
        N = Nos(mat)
        pos = N.n("NewGeometry").outputs["Position"]
        tom = N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"]
        ruido = lambda e, d=3.: N.n("TexNoise", Vector=pos, Scale=e, Detail=d).outputs[0]
        c = N.mistura(tom, esc(cor, escuro), esc(cor, claro))
        c = N.mistura(N.faixa(ruido(grao, 4.), .45, .72, 0, .45), c, esc(cor, .6))
        for escala, a, b, forca, outra in mancha or ():
            c = N.mistura(N.faixa(ruido(escala, 6.), a, b, 0, forca), c, outra)
        b = N.n("BsdfPrincipled", Base_Color=c, Roughness=.9, Normal=N.n("Bump", Strength=rel, Distance=.05, Height=ruido(grao * 1.6, 4.)).outputs[0])
        N.n("OutputMaterial", i0=b.outputs[0])
    liso("rua_pedra", RUA, 1.22, .74, 3.5, .3)
    liso("rua_guia", GUIA, 1.15, .8, 3.5, .3)
    liso("rua_terra", BARRO, 1.1, .9, 2.2, .5, ((6., .55, .7, .4, esc(BARRO, 1.5)),))
    liso("prado", PRADO, 1., 1., 4.5, .9, ((.13, .44, .62, .55, esc(PRADO, .72)), (.21, .54, .70, .75, esc(BARRO, .9)), (1.3, .50, .64, .5, esc(BARRO, .85)),
                                                 (3.2, .50, .60, .5, esc(PRADO, 1.45)), (7., .52, .62, .55, esc(PRADO, .5))))
    liso("prado_tufo", PRADO, 1.7, .75, 3., .1)


def pedra_plana(m, mat, P, gap=.045, z=.07, ch=.07, tom=None):
    """Laje baixa de contorno convexo P (anti-horário), recuada da junta e com a quina quebrada."""
    cx, cy = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)

    def recuo(d):
        s = []
        for x, y in P:
            q = math.hypot(x - cx, y - cy) or 1
            f = max(.2, 1 - d * 1.25 / q)
            s.append((cx + (x - cx) * f, cy + (y - cy) * f))
        return s
    a, b, n = recuo(gap), recuo(gap + ch), len(P)
    V = [(*p, 0) for p in a] + [(*p, z * .7) for p in a] + [(*p, z) for p in b]
    F = [tuple(range(2 * n, 3 * n))] + [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in (0, 1) for i in range(n)]
    m.faces(mat, V, F, tom=tom)


def celulas(R, x0, x1, y0, y1, s):
    """Pedras irregulares: células de Voronoi de uma grade tremida de passo s. Devolve (centro, polígono)."""
    nx, ny = int((x1 - x0) / s) + 3, int((y1 - y0) / s) + 3
    G = [[(x0 + (i - 1 + (.5 if j % 2 else 0) + R.uniform(-.27, .27)) * s, y0 + (j - 1 + R.uniform(-.27, .27)) * s) for i in range(nx)] for j in range(ny)]
    for j in range(ny):
        for i in range(nx):
            c = G[j][i]
            P = [(c[0] - s, c[1] - s), (c[0] + s, c[1] - s), (c[0] + s, c[1] + s), (c[0] - s, c[1] + s)]
            for l in range(max(0, j - 2), min(ny, j + 3)):
                for k in range(max(0, i - 2), min(nx, i + 3)):
                    if (k, l) == (i, j):
                        continue
                    q = G[l][k]
                    nn = (q[0] - c[0], q[1] - c[1])
                    h = (q[0] ** 2 + q[1] ** 2 - c[0] ** 2 - c[1] ** 2) / 2
                    lado = [nn[0] * p[0] + nn[1] * p[1] - h for p in P]
                    if max(lado) <= 0:
                        continue
                    S = []
                    for a in range(len(P)):
                        b = (a + 1) % len(P)
                        if lado[a] <= 0:
                            S.append(P[a])
                        if lado[a] * lado[b] < 0:
                            t = lado[a] / (lado[a] - lado[b])
                            S.append((P[a][0] + (P[b][0] - P[a][0]) * t, P[a][1] + (P[b][1] - P[a][1]) * t))
                    P = S
            if len(P) > 2:
                yield c, P


def _curva(pts, passo=.12):
    """Catmull-Rom pelos pontos (x, y, meia largura)."""
    L = [pts[0], *pts, pts[-1]]
    s = []
    for a, b, c, d in zip(L, L[1:], L[2:], L[3:]):
        n = max(2, int(math.dist(b[:2], c[:2]) / passo))
        for i in range(n):
            t = i / n
            s.append(tuple(.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - u) * t * t + (3 * q - p - 3 * r + u) * t ** 3) for p, q, r, u in zip(a, b, c, d)))
    return s + [pts[-1]]


def rua(semente, caminhos, larg, alt, calcada=False):
    """Trilha de terra com pedras esparsas e capim na beira. Caminhos em (coluna 0..1, linha 0..1 de cima para baixo, meia largura)."""
    m = Malha(semente)
    _materiais()
    R = m.r
    X, Y = larg / 2, alt / SEN_ELEV / 2
    fator = 1.68 if calcada else 1.
    C = np.array([p for c in caminhos for p in _curva([((u - .5) * 2 * X, (.5 - t) * 2 * Y, w * fator) for u, t, w in c])])
    fase = [R.uniform(0, 6.28) for _ in range(4)]

    def dist(x, y):                          # distância à borda da rua, negativa por dentro
        d = np.full(len(x), 9.)
        for b in np.array_split(C, len(C) // 60 + 1):
            d = np.minimum(d, (np.hypot(x[:, None] - b[:, 0], y[:, None] - b[:, 1]) - b[:, 2]).min(1))
        return d
    onda = lambda x, y: .13 * np.sin(1.1 * x + fase[0]) * np.sin(1.3 * y + fase[1]) + .10 * np.sin(2.9 * x + 1.7 * y + fase[2]) + .06 * np.sin(5.3 * y - 4.1 * x + fase[3])
    e = .16                                  # leito de terra: malha cuja beira é puxada para o contorno
    gx, gy = np.meshgrid(np.arange(-X - 2 * e, X + 3 * e, e), np.arange(-Y - 2 * e, Y + 3 * e, e))
    x, y = gx.ravel(), gy.ravel()
    D = dist(x, y).reshape(gx.shape)
    S = np.minimum(D, 2) - .30 - 1.3 * onda(gx, gy)
    dy, dx = np.gradient(S, e)
    q = np.maximum(np.hypot(dx, dy), .3)
    k = np.clip(S / q, 0, .95 * e) / q
    px, py, dentro = gx - dx * k, gy - dy * k, S < 0
    c = dentro[:-1, :-1] | dentro[1:, :-1] | dentro[:-1, 1:] | dentro[1:, 1:]
    w = gx.shape[1]
    m.faces("rua_terra", list(zip(px.ravel(), py.ravel(), [.004] * px.size)), [(int(j * w + i), int(j * w + i + 1), int(j * w + w + i + 1), int(j * w + w + i)) for j, i in zip(*np.nonzero(c))], tom=.5)
    Q = list(celulas(R, -X - .6, X + .6, -Y - .6, Y + .6, .57))
    q = np.array([c for c, _ in Q])
    for (c, P), a in zip(Q, dist(q[:, 0], q[:, 1])):
        # trilha de terra com pedras em grupos, no meio: a rua toda calçada virava uma grade cinza sobre a cidade
        grupo = math.sin(.62 * c[0] + fase[0]) + math.sin(.55 * c[1] + fase[1]) + .6 * math.sin(1.3 * c[0] - 1.1 * c[1] + fase[2])
        if calcada:
            # Guia alta nas duas margens e paralelepípedos assentados em terra.
            # Desgaste em manchas, mantendo a via legível na escala do telefone.
            if a > .08 or (a < -.38 and grupo + R.uniform(-.6, .6) < -1.25):
                continue
            guia = a > -.24
            pedra_plana(m, "rua_guia" if guia else "rua_pedra", P,
                        gap=.025 if guia else .035, z=(.135 if guia else .08) + R.uniform(-.018, .018),
                        ch=.045, tom=R.uniform(.45, .94) if guia else R.uniform(.13, .85))
            continue
        if a > -.22 or grupo + R.uniform(-.7, .7) < .35:
            continue
        pedra_plana(m, "rua_pedra", P, gap=.07, z=.05 + R.uniform(-.015, .015))
    beira = [(gx[j, i], gy[j, i]) for j, i in zip(*np.nonzero((D > .08) & (S < .12)))]
    for px, py in R.sample(beira, int(len(beira) * .5)):                 # capim que invade a beira
        with m.em(px, py, 0, 0, 1.5):
            capim(m, .1, 1, mat="prado_tufo")
    return m


MEIA = .56               # meia largura das ruas; a célula tem 10


def _faixa_de_rua(semente, acima, voltas, calcada=False):
    """O app repete as voltas em rendering/folk.ts, para os moradores andarem na rua.
    acima = colunas dos lotes de cima. voltas = linha da rua a cada meia coluna, de 0 a 4: sobe no
    vão entre os lotes de cima e desce sob eles, cada volta com a sua medida, e sai da tela dos dois lados."""
    R = random.Random(semente)

    def t(u):
        k = min(7.999, max(0, u * 2))
        i = int(k)
        f = (1 - math.cos(math.pi * (k - i))) / 2
        return voltas[i] * (1 - f) + voltas[i + 1] * f
    n = 40
    C = [[(u / 4, t(u), MEIA * (1 + .08 * math.sin(4.3 * u + semente))) for u in (-.3 + 4.6 * i / n for i in range(n + 1))]]
    for u in acima:                          # acesso só pela frente de cada lote, torto e mais estreito: por trás também, vira grade
        v = u + R.choice((-1, 1)) * R.uniform(.06, .16)
        C.append([(u / 4, 0, .34), (u / 4, t(v) * .5, .34), (v / 4, t(v), .44)])
    y = 0 if len(acima) == 4 else 1          # avenida do portão, no vão do meio da fileira de quatro
    C.append([(.5, y, MEIA), (.5, y + (t(2) - y) * .5, MEIA), (.5, t(2), MEIA)])
    return rua(semente, C, 4 * CELULA, CELULA, calcada)


QUATRO, TRES = (.5, 1.5, 2.5, 3.5), (1, 2, 3)


def rua_a():
    """Rua de pedra entre uma fileira de quatro lotes, em cima, e uma de três, com acesso aos lotes de cima; plana, para esticar na vertical."""
    return _faixa_de_rua(3001, QUATRO, (.50, .58, .39, .54, .44, .61, .42, .55, .47))


def rua_b():
    """Rua de pedra entre uma fileira de três lotes, em cima, e uma de quatro, com acesso aos lotes de cima; plana, para esticar na vertical."""
    return _faixa_de_rua(3002, TRES, (.52, .41, .59, .47, .56, .45, .62, .40, .50))


def via_alta():
    """Via da praça alta, quatro acessos, guias de granito e trechos de terra batida."""
    return _faixa_de_rua(3001, QUATRO, (.50, .58, .39, .54, .44, .61, .42, .55, .47), True)


def via_baixa():
    """Via dos mercadores, três acessos, guias de granito e trechos de terra batida."""
    return _faixa_de_rua(3002, TRES, (.52, .41, .59, .47, .56, .45, .62, .40, .50), True)


def rua_do_portao():
    """Rua do portão, que se abre em cima para os dois lotes vizinhos; plana, para esticar na vertical."""
    C = [[(.5, -.05, MEIA), (.5, .4, MEIA), (.5, .7, MEIA), (.5, 1.05, MEIA)]]
    for s in (-1, 1):
        C.append([(.5, .66, MEIA), (.5 + s * .10, .50, .54), (.5 + s * .27, .36, .46), (.5 + s * .42, .16, .4)])
    return rua(3003, C, CELULA, CELULA)


def praca():
    """Praça redonda em torno do lote do Palácio: anéis de lajes, faixas radiais claras e guia; plana."""
    m = Malha(3004)
    _materiais()
    R = m.r
    F = 8.75
    n = 180
    V = [(0, 0, .002)] + [((F + .3 + .10 * math.sin(7 * a) + .07 * math.sin(17 * a + 1)) * math.cos(a), (F + .3 + .10 * math.sin(7 * a) + .07 * math.sin(17 * a + 1)) * math.sin(a), .002) for a in (2 * math.pi * i / n for i in range(n))]
    m.faces("rua_terra", V, [(0, i + 1, (i + 1) % n + 1) for i in range(n)], tom=.45)

    def anel(r0, r1, k, mat, z=.07, raios=False):
        """Anel de k lajes; com raios, os oito setores deixam livre a faixa radial entre eles."""
        setores, q = (8, 3) if raios else (1, 3)
        for g in range(setores):
            def ang(r, t):
                f = math.asin(.39 / r) if raios else 0
                return 2 * math.pi * g / setores + f + (2 * math.pi / setores - 2 * f) * t
            n = round(k / setores)
            for i in range(n):
                T = [(i + j / q) / n for j in range(q + 1)]
                P = [(r1 * math.cos(ang(r1, t)), r1 * math.sin(ang(r1, t))) for t in T] + [(r0 * math.cos(ang(r0, t)), r0 * math.sin(ang(r0, t))) for t in reversed(T)]
                pedra_plana(m, mat, P, gap=.035, z=z)
    anel(8.2, F, 80, "rua_guia", .14)
    for r0, r1, k in ((7.35, 8.2, 72), (6.55, 7.35, 64), (5.4, 6.2, 56), (4.6, 5.4, 48), (3.6, 4.6, 40)):
        anel(r0, r1, k, "rua_pedra", raios=True)
    anel(6.2, 6.55, 60, "rua_guia", .09)
    for i in range(8):                       # faixas radiais
        a = math.pi * i / 4
        r = 3.7
        while r < 8.15:
            if not 6.0 < r < 6.55:
                e = min(.62, 8.2 - r, 6.2 - r if r < 6.2 else 9)
                u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
                pedra_plana(m, "rua_guia", [(u[0] * p + v[0] * q, u[1] * p + v[1] * q) for p, q in ((r, -.38), (r + e, -.38), (r + e, .38), (r, .38))], z=.09)
                r += e
            else:
                r = 6.55
    for _ in range(700):
        a, r = R.uniform(0, 6.283), F + .12 + abs(R.gauss(0, .16))
        with m.em(r * math.cos(a), r * math.sin(a), 0, 0, 1.5):
            capim(m, .1, 1, mat="prado_tufo")
    return m


def prado():
    """Chão da cidade: grama baixa e dessaturada com falhas de terra, tufos e pedrisco, sem calçamento."""
    m = Malha(2903)
    _materiais()
    R = m.r
    m.faces("prado", [(-24, -56, 0), (24, -56, 0), (24, 56, 0), (-24, 56, 0)], [(0, 1, 2, 3)])
    for _ in range(9000):                    # grama rala, em manchas
        x, y = R.uniform(-21, 21), R.uniform(-52, 52)
        if math.sin(.9 * x + 1.3 * math.sin(.35 * y)) + math.sin(.6 * y - .5 * x) > R.uniform(-1.6, .9):
            with m.em(x, y, 0, 0, 1.5):
                capim(m, .1, 1, mat="prado_tufo")
    for _ in range(420):                     # tufos em grupos
        x, y = R.uniform(-21, 21), R.uniform(-52, 52)
        for _ in range(R.randint(2, 8)):
            with m.em(x + R.gauss(0, .5), y + R.gauss(0, .7), 0, 0, 1.7):
                capim(m, .1, 2, mat="prado_tufo")
    for _ in range(420):
        q = R.uniform(.07, .19)
        m.caixa("rua_pedra", (R.uniform(-21, 21), R.uniform(-52, 52), -.03), (q, q * .8, q * .6), .03, torto=3)
    return m


def beira_a():
    """Beira da vila: duas árvores copadas, moitas floridas e pedras, na metade livre de um lote."""
    m = Malha(3005)
    m.arvore(-1.05, 1.3, 2.6, .98)
    m.arvore(.05, -.35, 2.0, .78)
    for x, y, r, c, f in ((-1.5, -.45, .42, "folha_escura", 0), (-.5, -1.35, .38, "folha", 6), (.95, -1.35, .28, "folha", 4), (1.2, .75, .36, "folha_escura", 0)):
        m.arbusto(x, y, r, c, f)
    for x, y, q in ((.35, -1.75, .4), (.72, -1.95, .24), (-1.5, .75, .36)):
        m.caixa("bloco_escuro", (x, y, -.02), (q, q * .8, q * .65), q * .22, torto=3)
    return _capim_solto(m)


def beira_b():
    """Beira da vila: ciprestes, uma árvore baixa e uma carroça, na metade livre de um lote."""
    m = Malha(3006)
    m.cipreste(-1.6, 1.0, 3.2, .48)
    m.cipreste(-.7, 1.6, 3.9, .54)
    m.cipreste(.3, 1.15, 2.7, .43)
    m.arvore(-1.1, -.8, 1.7, .64)
    with m.em(.55, -.75, 0, -28, 1.2):
        m.carroca(0, 0)
    m.arbusto(1.2, .25, .32, "folha", 5)
    m.arbusto(-.15, -1.75, .3, "folha_escura")
    m.arbusto(-1.6, .2, .3, "folha", 3)
    return _capim_solto(m)


def _capim_solto(m):
    _materiais()
    R = m.r
    for _ in range(620):                     # rareia para fora, sem contorno
        a, d = R.uniform(0, 6.2832), 1.9 * R.random() ** .6
        d *= 1 + .12 * math.sin(3 * a + 1) + .08 * math.sin(7 * a)
        with m.em(d * math.cos(a), d * 1.1 * math.sin(a), 0, 0, 1.6):
            capim(m, .1, 1, mat=R.choice(["prado_tufo", "prado_tufo", "folha_clara"]))
    return m


def muralha_da_cidade():
    """Muralha baixa com portão inteiro ao centro, vista de fora, torres de telhado azul no portão e torres quadradas nos flancos."""
    m = Malha(2904)
    _materiais()
    R = m.r
    H, X = 1.45, 20 / ESC_MURO + .3
    for a, b in ((-X, -1.3), (1.3, X)):
        m.muro((a, 0), (b, 0), H, .75, 5)
    with m.em(0, -.1):
        m.caixa("pedra", (0, 0, 0), (2.4, 1.1, 2.15), .03)
        with m.em(0, -.55, .02):
            m.portao(1.35, 1.75)
        m.caixa("bloco", (0, 0, 2.15), (2.4, 1.25, .1), .03)
        m.ameias((-1.1, -.57), (1.1, -.57), 2.25, .22, .3, .3)
    for s in (-1, 1):
        with m.em(s * 1.78, -.2):
            m.torre_r(.66, 2.15)
            m.cil("pedra", (0, 0, 2.15), .56, .56, .42, 24)
            m.agulha(.86, 1.15, 2.5, 14)
            with m.em(0, -.66, 0):
                m.estandarte(.46, 1.0, 1.75)
        for x in (5.4, 9.6):
            with m.em(s * x, -.12):
                m.torre_q(1.3, 1.95)
                with m.em(0, -.65, 0):
                    m.estandarte(.46, .95, 1.6)
        for x in (2.95, 4.1, 6.9, 8.1, 10.9, 12.3):   # moitas no pé do muro
            x += R.uniform(-.25, .25)
            m.arbusto(s * x, -.8, R.uniform(.18, .28), R.choice(["folha", "folha_escura"]), R.choice([0, 5]))
    for c, P in celulas(R, -1.1, 1.1, -1.9, -.4, .4):     # calçada diante do portão
        if abs(c[0]) < .85 - .1 * math.sin(4 * c[1]):
            pedra_plana(m, "rua_guia" if abs(c[0]) > .62 else "rua_pedra", P, gap=.03, ch=.04)
    for _ in range(1100):
        x, y = R.uniform(-X, X), -.45 - .6 * R.random() ** 1.6
        if abs(x) > 1:
            with m.em(x, y):
                capim(m, .1, 1, mat="prado_tufo")
    return m


COR.update({"gente_pele": (.60, .33, .19), "gente_escura": (.17, .085, .045), "gente_cabelo": (.05, .028, .015), "gente_linho": (.66, .56, .40),
            "gente_ocre": (.50, .27, .06), "gente_verde": (.07, .16, .06), "gente_vinho": (.26, .035, .035), "gente_couro": (.13, .065, .03), "gente_azul": (.055, .12, .22)})


def morador(semente, pele, roupa, avental, carga):
    def modelo():
        m = Malha(semente)
        for s, y in ((-1, -.10), (1, .12)):      # pernas em passo, de lado para a rua
            m.viga("gente_couro", (y * 1.2, s * .07, 0), (y * .3, s * .07, .42), .11)
            m.caixa("gente_couro", (y * 1.2 + .03, s * .07, 0), (.2, .12, .08), .02)
        m.cil(roupa, (0, 0, .34), .25, .17, .56, 14)
        m.cil("gente_couro", (0, 0, .60), .213, .208, .06, 14)
        m.bola(roupa, (0, 0, .88), .19, 12)
        if avental:
            m.caixa("gente_linho", (.17, 0, .38), (.07, .24, .42), .02)
        for s, x in ((-1, .16), (1, -.14)):
            m.viga(roupa, (0, s * .19, .90), (x, s * .25, .62), .10)
            m.bola(pele, (x * 1.15, s * .25, .57), .06, 8)
        m.bola(pele, (0, 0, 1.17), .155, 14)
        if carga == "chapeu":
            m.cil("palha", (0, 0, 1.24), .27, .25, .03, 16)
            m.cil("palha", (0, 0, 1.26), .15, .10, .13, 14)
        elif carga == "capuz":
            m.bola(roupa, (-.04, 0, 1.20), .175, 12)
        else:
            m.bola("gente_cabelo", (-.04, 0, 1.22), .158, 12)
        if carga == "feixe":
            for i in range(7):
                m.viga("madeira", (-.24 - .05 * (i % 3), -.36, .82 + .06 * (i // 3)), (-.24 - .05 * (i % 3), .36, .84 + .06 * (i // 3)), .05)
        if carga == "cesto":
            m.cil("palha", (.27, 0, .60), .13, .17, .17, 14)
            for i in range(6):
                m.bola("legume", (.27 + .08 * math.cos(i), .08 * math.sin(i * 1.7), .78), .055, 8)
        return m
    modelo.__doc__ = "Morador da vila andando para a direita da tela."
    return modelo


GENTE = dict(px=(96, 96), larg=2.4, base=.42, rot=-18)
PECAS = {
    "folk_a": dict(modelo=morador(3101, "gente_pele", "gente_ocre", False, "chapeu"), **GENTE),
    "folk_b": dict(modelo=morador(3102, "gente_escura", "gente_vinho", True, "cesto"), **GENTE),
    "folk_c": dict(modelo=morador(3103, "gente_pele", "gente_verde", False, "feixe"), **GENTE),
    "folk_d": dict(modelo=morador(3104, "gente_escura", "gente_azul", False, "capuz"), **GENTE),
    "lot_empty": dict(modelo=lote_vazio, px=(512, 512), larg=CELULA, base=BASE, rot=-45, escala=1.01),
    "lot_grove": dict(modelo=arvoredo, px=(512, 512), larg=CELULA, base=BASE, rot=-45),
    "edge_grove_a": dict(modelo=beira_a, px=(256, 512), larg=CELULA / 2, base=BASE),
    "edge_grove_b": dict(modelo=beira_b, px=(256, 512), larg=CELULA / 2, base=BASE),
    "via_alta": dict(modelo=via_alta, px=(1280, 320), larg=4 * CELULA, base=CELULA / 2, lados=False),
    "via_baixa": dict(modelo=via_baixa, px=(1280, 320), larg=4 * CELULA, base=CELULA / 2, lados=False),
    "city_street_a": dict(modelo=rua_a, px=(1640, 410), larg=4 * CELULA, base=CELULA / 2, lados=False, paleta=True),
    "city_street_b": dict(modelo=rua_b, px=(1640, 410), larg=4 * CELULA, base=CELULA / 2, lados=False, paleta=True),
    "city_gate_road": dict(modelo=rua_do_portao, px=(410, 410), larg=CELULA, base=CELULA / 2, lados=False, paleta=True),
    "city_plaza": dict(modelo=praca, px=(1024, 1024), larg=2 * CELULA, base=CELULA, paleta=True),
    "city_ground_3d": dict(modelo=prado, px=(1024, 1536), larg=4 * CELULA, base=0, opaca=True, qualidade=80),
    "city_wall": dict(modelo=muralha_da_cidade, px=(1640, 246), larg=4 * CELULA, base=1.35, escala=ESC_MURO, lados=False, paleta=True),
}
