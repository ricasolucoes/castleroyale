"""Andaime de obra, em duas imagens que o app põe na frente e atrás de qualquer prédio da cidade.

uso: blender -b --python-exit-code 1 -P obra.py -- scaffold_front scaffold_back --super 2 --amostras 24 --saida PASTA

Câmera, luz, paleta, escala e enquadramento são os de castelo.py: o PNG é o quadrado dos prédios, e basta
sobrepor no mesmo retângulo, na ordem scaffold_back, prédio, scaffold_front. Não há sombra no chão, porque
ela cairia sobre o prédio, que o render não conhece.
"""
import argparse, os, sys, time

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import castelo as c

P = 2.98                 # do centro do lote ao eixo dos postes, por cima da guia
ALTURA = 3.15            # travessa de cima: deixa à vista o telhado dos prédios de nível 1
POSTE, BARRA = .22, .16  # grossos para sobrar mais de 1 px com a imagem em 80 px
c.COR.update({"obra_poste": (.70, .47, .23), "obra_tabua": (.78, .56, .30), "obra_corda": (.50, .36, .19), "obra_balde": (.075, .038, .02)})
c.TIPO.update({"obra_poste": "madeira", "obra_tabua": "tabua", "obra_balde": "madeira"})


def poste(m, x, y, alto):
    m.caixa("bloco", (x, y, 0), (.42, .42, .12), .03)
    m.viga("obra_poste", (x, y, .1), (x, y, alto), POSTE)


def amarra(m, x, y, z):
    """Corda no encontro do poste com a travessa."""
    m.caixa("obra_corda", (x, y, z - .13), (POSTE + .07, POSTE + .07, .26), .03)


def lance(m, postes, zs, sobra=.25):
    """Um lado do andaime ao longo de X, em y = -P: postes em (x, altura) e travessas nas alturas zs."""
    for x, alto in postes:
        poste(m, x, -P, alto)
    x0, x1 = postes[0][0] - sobra, postes[-1][0] + sobra
    for z in zs:
        m.viga("obra_poste", (x0, -P - .1, z), (x1, -P - .1, z), BARRA)
        for x, _ in postes:
            amarra(m, x, -P, z)


def plataforma(m, x0, x1, z, fundo=.62):
    """Tábuas soltas sobre travessões, do lado de dentro dos postes."""
    n = 3
    for i in range(n):
        d = m.r.uniform(-.09, .09)
        m.caixa("obra_tabua", ((x0 + x1) / 2 + d, -P + .16 + fundo * (i + .5) / n, z), (x1 - x0, fundo / n - .025, .09), .015, torto=.008)
    for x in (x0 + .2, x1 - .2):
        m.viga("obra_poste", (x, -P - .15, z - .06), (x, -P + fundo + .22, z - .06), .12)


def escada(m, x, z, larg=.46):
    """Escada de mão encostada por fora."""
    pe, topo = -P - .62, -P - .16
    for s in (-1, 1):
        m.viga("obra_tabua", (x + s * larg / 2, pe, 0), (x + s * larg / 2, topo, z), .1)
    n = round(z / .34)
    for i in range(1, n):
        t = i / n
        m.viga("obra_tabua", (x - larg / 2, pe + (topo - pe) * t, z * t), (x + larg / 2, pe + (topo - pe) * t, z * t), .08)


def frente():
    """Andaime de obra, parte da frente: postes, travessas, plataformas de tábuas, escada e material empilhado."""
    m = c.Malha(31)
    lance(m, [(-P, ALTURA + .5), (0, ALTURA + .3), (P, ALTURA + .45)], (1.55, ALTURA))
    plataforma(m, -P + .1, .15, 1.6)
    m.viga("obra_poste", (.12, -P - .2, ALTURA - .05), (P - .1, -P - .2, 1.65), .12)
    escada(m, -1.5, 2.1)
    with m.em(rot=90):                        # face direita
        lance(m, [(0, ALTURA + .3), (P, ALTURA + .5)], (1.55, ALTURA), .25)
        m.viga("obra_poste", (-P, -P - .1, 1.55), (0, -P - .1, 1.55), BARRA)
        m.viga("obra_poste", (-P, -P - .1, ALTURA), (0, -P - .1, ALTURA), BARRA)
        plataforma(m, -.1, P - .1, 1.6)
        m.viga("obra_poste", (-P + .1, -P - .2, 1.65), (-.12, -P - .2, ALTURA - .05), .12)
        for i, (x, z) in enumerate(((1.75, 0), (2.25, 0), (2.0, .3))):   # pedra no pé
            m.caixa("bloco", (x, -P - .05, z), (.46, .42, .3), .04, torto=.12)
    return m


def fundo():
    """Andaime de obra, parte de trás: postes, travessas e guincho acima do telhado."""
    m = c.Malha(32)
    with m.em(rot=180):                       # face de trás, à direita na tela
        lance(m, [(-P, ALTURA + .5), (0, ALTURA + .3), (P, ALTURA + .5)], (1.55, ALTURA))
        m.viga("obra_poste", (.1, -P - .15, 1.6), (P, -P - .15, ALTURA), .12)
    with m.em(rot=-90):                       # face de trás, à esquerda na tela
        lance(m, [(0, ALTURA + .3)], (), 0)
        for z in (1.55, ALTURA):
            m.viga("obra_poste", (-P - .2, -P - .1, z), (P + .2, -P - .1, z), BARRA)
        m.viga("obra_poste", (.1, -P - .15, ALTURA), (P, -P - .15, 1.6), .12)
    with m.em(-P, P, rot=45):                 # guincho no canto de trás; o braço vai para a direita na tela
        z = ALTURA + .72                      # baixo, para não chegar à plaqueta da fileira de cima
        m.viga("obra_poste", (0, 0, .1), (0, 0, z + .22), POSTE)
        m.viga("obra_poste", (-.45, 0, z), (1.3, 0, z), .19)
        m.viga("obra_poste", (0, 0, z - .6), (.62, 0, z - .05), .13)
        m.viga("obra_balde", (1.02, 0, z - .65), (1.02, 0, z + .12), .13)       # cabo
        m.cil("obra_balde", (1.02, 0, z - 1.2), .3, .38, .6, 16)           # balde: forma cheia e escura
        m.cil("ferro", (1.02, 0, z - .74), .385, .395, .09, 16)
    return m


PECAS = {"scaffold_front": frente, "scaffold_back": fundo}


def render(nome, a):
    k = a.super
    sc = c.cena(a.res * k, a.res * k, c.CELULA, c.CELULA / 2 - c.BASE, a.amostras, True)
    sc.render.threads = a.threads
    objs = c.criar(PECAS[nome](), -45, nome)
    f = os.path.join(a.saida, nome + ".png")
    sc.render.filepath = f
    bpy.ops.render.render(write_still=True)
    q = c.ler(f)
    q[..., :3] *= q[..., 3:]                  # média em cor pré-multiplicada, como em castelo.py
    q = q.reshape(a.res, k, a.res, k, 4).mean((1, 3))
    alfa = q[..., 3:].copy()
    alfa[alfa < 2.5 / 255] = 0
    q[..., :3] = (q[..., :3] / alfa.clip(1e-4)).clip(0, 1) * (alfa > 0)
    q[..., 3:] = alfa
    if max(alfa[0].max(), alfa[-1].max(), alfa[:, 0].max(), alfa[:, -1].max()) > .02:
        sys.exit(f"ERRO {nome} encosta na borda da imagem")
    c.gravar(q, f)
    return sum(len(o.data.polygons) for o in objs)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("alvos", nargs="+", choices=list(PECAS))
    p.add_argument("--saida", required=True)
    p.add_argument("--res", type=int, default=512)
    p.add_argument("--super", type=int, default=2)
    p.add_argument("--amostras", type=int, default=24)
    p.add_argument("--threads", type=int, default=4)
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    a.cpu = True
    os.makedirs(a.saida, exist_ok=True)
    for nome in a.alvos:
        t = time.time()
        n = render(nome, a)
        c.PECAS[nome] = {"px": (a.res, a.res), "modelo": PECAS[nome]}
        c.ORIGEM[nome] = os.path.abspath(__file__)
        c.proveniencia(nome, a, time.time() - t)
        md = os.path.join(a.saida, nome + ".prompt.md")
        s = open(md).read().replace("sombra no alfa", "sem sombra no chão").replace(" --cpu", "").replace("CPU, 4 threads", f"CPU, {a.threads} threads")
        open(md, "w").write(s)
        print(f"PRONTO {nome} faces={n} tempo={time.time() - t:.1f}s", flush=True)


if __name__ == "__main__":
    main()
