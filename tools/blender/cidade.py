"""Peças da cena da Cidade: lote vazio, arvoredo, calçamento e muralha.

A tela monta a cena em camadas (chão, lotes e prédios, muralha), porque a altura das
fileiras muda com o aparelho. Carregado por castelo.py; cada chave de PECAS é um alvo dele.

Campos: modelo (função que devolve Malha; a docstring vira a descrição), px (tamanho da saída),
larg (unidades na largura; um lote tem 10), base (altura, na imagem, do ponto (0, 0, 0)),
rot e escala do modelo, lados=False para peça que vai de borda a borda, opaca + qualidade para JPEG,
paleta=True para a peça que montagem.py reduz a 256 cores.
"""
import math

from castelo import BASE, CELULA, Malha, capim, lajes

LADO = 5.9               # guia dos prédios; eles usam ESCALA de 1,00 a 1,07, quase todos 1,00 ou 1,02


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


def calcamento():
    """Calçamento contínuo com tufos de grama nas juntas, sem lote, muro nem marco."""
    m = Malha(2903)
    R = m.r
    m.faces("calcada", [(-24, -56, 0), (24, -56, 0), (24, 56, 0), (-24, 56, 0)], [(0, 1, 2, 3)])
    for _ in range(190):                     # tufos em grupos pequenos
        x, y = R.uniform(-21, 21), R.uniform(-52, 52)
        for _ in range(R.randint(2, 9)):
            with m.em(x + R.gauss(0, .35), y + R.gauss(0, .5), 0, 0, 1.6):
                capim(m, .1, 2, mat=R.choice(["grama", "folha_clara", "folha_clara"]))
    return m


def muralha_da_cidade():
    """Muralha com portão ao centro, vista de fora, com torres redondas no portão e quadradas nos flancos."""
    m = Malha(2904)
    R = m.r
    H = 1.75                                 # altura do pano; torres baixas para as ameias aparecerem cedo
    X = 10.2
    for a, b in ((-X, -1.2), (1.2, X)):
        m.muro((a, 0), (b, 0), H, .75, 4)
    with m.em(0, -.05):
        m.caixa("pedra", (0, 0, 0), (2.2, 1.0, 2.05), .03)
        with m.em(0, -.5, .02):
            m.portao(1.15, 1.6)
        m.caixa("bloco", (0, 0, 2.05), (2.2, 1.15, .1), .03)
        m.ameias((-1, -.52), (1, -.52), 2.15, .2, .27, .27)
    for s in (-1, 1):
        with m.em(s * 1.5, -.1):
            m.torre_r(.62, 2.2)
            m.cil("pedra", (0, 0, 2.2), .56, .56, .42, 24)
            m.agulha(.84, 1.05, 2.56, 14)
            with m.em(0, -.62, 0):
                m.estandarte(.46, 1.1, 1.85)
        with m.em(s * 5.3, -.1):
            m.torre_q(1.25, 2.3)
            with m.em(0, -.625, 0):
                m.estandarte(.46, 1.05, 1.9)
        with m.em(s * 9.35, -.1):
            m.torre_r(.72, 2.3)
    lajes(m, -.7, .7, -1.5, -.6, .34)
    for s in (-1, 1):                        # moitas no pé do muro
        for x in (2.6, 3.9, 6.6, 7.9):
            x += R.uniform(-.25, .25)
            m.arbusto(s * x, -.85, R.uniform(.2, .32), R.choice(["folha", "folha_escura"]), R.choice([0, 6]))
    for _ in range(900):
        x, y = R.uniform(-9.6, 9.6), -.5 - .75 * R.random() ** 1.6
        if abs(x) > .8:
            with m.em(x, y):
                capim(m, .1, 1, mat=R.choice(["grama", "folha_clara"]))
    return m


PECAS = {
    "lot_empty": dict(modelo=lote_vazio, px=(512, 512), larg=CELULA, base=BASE, rot=-45, escala=1.01),
    "lot_grove": dict(modelo=arvoredo, px=(512, 512), larg=CELULA, base=BASE, rot=-45),
    "city_ground_3d": dict(modelo=calcamento, px=(1024, 1536), larg=4 * CELULA, base=0, opaca=True, qualidade=82),
    "city_wall": dict(modelo=muralha_da_cidade, px=(1640, 424), larg=4 * CELULA, base=2.3, escala=2.1, lados=False, paleta=True),
}
