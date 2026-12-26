"""Quartel: alas baixas de pedra e telha grafite, pátio de treino, brasão e estandartes na escala da fachada.

Tem também os materiais envelhecidos (pedra, telha, madeira, metal) que a Taverna e a Academia usam."""
import math
from contextlib import contextmanager

import bpy
from mathutils import Matrix, Vector, noise

from castelo import COR as PALETA, Malha, Nos, capim, esc
from predios.embassy import cunhais, lanterna, recorte

COR = {
    "barracks_grafite": (.062, .062, .068),
    "barracks_grafite_claro": (.13, .13, .14),
    "barracks_vermelho": (.40, .014, .012),
    "barracks_vinho": (.17, .008, .010),
    "barracks_creme": (.86, .74, .52),
    "barracks_aco": (.62, .64, .66),
    "barracks_aco_escuro": (.27, .28, .30),
    "barracks_sulco": (.075, .08, .09),
    "barracks_areia": (.33, .235, .135),
    "barracks_estopa": (.42, .30, .16),
    "barracks_couro": (.13, .055, .024),
    "barracks_aco_velho": (.36, .36, .35),
}
TIPO = {"barracks_grafite": "telha", "barracks_grafite_claro": "bloco", "barracks_areia": "terra"}

# ------------------------------------------------------------------ materiais envelhecidos
# Um material criado aqui antes de castelo.criar() vale no lugar do padrão de mesmo nome, só nesta cena.
def novo(nome):
    """Nós de um material vazio, ou None se ele já existe na cena."""
    if nome in bpy.data.materials:
        return None
    mat = bpy.data.materials.new(nome)
    mat.use_nodes = True
    return Nos(mat)


def ruido(N, e, d=4., v=None, r=.6):
    return N.n("TexNoise", Vector=v or N.n("NewGeometry").outputs["Position"], Scale=e, Detail=d, Roughness=r).outputs[0]


def escorrido(N, fino=7., longo=.55, v=None):
    """Ruído esticado na vertical: a marca da água que desce."""
    v = v or N.n("NewGeometry").outputs["Position"]
    return ruido(N, 1., 4., N.n("Mapping", i0=v, Scale=(fino, fino, longo)).outputs[0])


def fechar(N, c, rug=.85, bump=None, forca=.35, metal=0., sombra=.8):
    ao = N.n("AmbientOcclusion", {"samples": 8}, Distance=.5).outputs["AO"]
    c = N.mistura(N.faixa(ao, .2, .92, sombra, 0.), c, (.040, .028, .022))
    k = {"Normal": N.n("Bump", Strength=forca, Distance=.05, Height=bump).outputs[0]} if bump is not None else {}
    N.n("OutputMaterial", i0=N.n("BsdfPrincipled", Base_Color=c, Roughness=rug, Metallic=metal, **k).outputs[0])


def altura(N):
    return N.n("SeparateXYZ", i0=N.n("NewGeometry").outputs["Position"]).outputs[2]


def telha_velha(nome, cores, musgo=.5, liquen=(.30, .28, .19)):
    """Telhas de fornadas diferentes: cada uma sorteia a cor; fuligem, líquen e musgo passam por cima, em manchas."""
    N = novo(nome)
    if not N:
        return
    r = N.n("ValToRGB", i0=N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"])
    q = r.color_ramp
    q.elements[0].color, q.elements[1].color = (*cores[0], 1), (*cores[-1], 1)
    for i, x in enumerate(cores[1:-1]):
        q.elements.new((i + 1) / (len(cores) - 1)).color = (*x, 1)
    c = N.mistura(N.faixa(ruido(N, .9), .40, .66, 0, .55), r.outputs[0], esc(cores[len(cores) // 2], .42))
    c = N.mistura(N.faixa(ruido(N, 6.5), .57, .68, 0, .6), c, liquen)
    m = N.conta("MULTIPLY", N.faixa(ruido(N, .8, 5.), .50, .62), N.faixa(ruido(N, 4.5, 5.), .42, .58, 0, musgo))
    c = N.mistura(m, c, N.mistura(ruido(N, 9.), (.045, .060, .014), (.13, .15, .035)))
    fechar(N, c, .8, ruido(N, 16.), .4)


def pedra_velha(nome="pedra", c1=(.60, .51, .385), c2=(.36, .295, .215), junta=(.115, .09, .066), larg=.40, alt=.185):
    """Alvenaria com fiadas tortas, pedra de tons diferentes, água escorrida e pé escurecido."""
    N = novo(nome)
    if not N:
        return
    pos, uv = N.n("NewGeometry").outputs["Position"], N.n("UVMap").outputs[0]
    torto = N.n("VectorMath", {"operation": "SCALE"}, i0=N.n("TexNoise", Vector=pos, Scale=2.6).outputs[1], Scale=.075).outputs[0]
    t = N.n("TexBrick", {"offset": .5}, Vector=N.n("VectorMath", {"operation": "ADD"}, i0=uv, i1=torto).outputs[0],
            Color1=c1, Color2=c2, Mortar=junta, Scale=1., Mortar_Size=.017, Mortar_Smooth=.3, Brick_Width=larg, Row_Height=alt)
    c = N.mistura(N.faixa(ruido(N, 1.1), .38, .66, 0, .45), t.outputs[0], esc(c2, .80), "MIX")
    c = N.mistura(N.faixa(ruido(N, 11.), .50, .72, 0, .55), c, esc(c2, .55))
    c = N.mistura(N.faixa(escorrido(N), .50, .70, 0, .50), c, (.15, .125, .09))
    pe = N.conta("MULTIPLY", N.faixa(altura(N), 0., 1.05, .92, 0.), N.faixa(ruido(N, 2.6), .30, .56))
    c = N.mistura(pe, c, (.105, .098, .050))
    fechar(N, c, .9, N.conta("SUBTRACT", N.conta("MULTIPLY", ruido(N, 14.), .5), t.outputs[1]), .7)


def bloco_velho(nome="bloco", cor=(.56, .475, .355)):
    """Cantaria com lascas, poeira e o pé sujo de terra."""
    N = novo(nome)
    if not N:
        return
    c = N.mistura(N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"], esc(cor, .60), esc(cor, 1.18))
    c = N.mistura(N.faixa(ruido(N, 7., 6.), .47, .68, 0, .65), c, esc(cor, .45))
    c = N.mistura(N.faixa(escorrido(N), .52, .70, 0, .45), c, (.14, .12, .085))
    c = N.mistura(N.conta("MULTIPLY", N.faixa(altura(N), 0., .7, .8, 0.), N.faixa(ruido(N, 3.), .32, .58)), c, (.105, .098, .050))
    fechar(N, c, .9, ruido(N, 13., 6.), .55)


def madeira_velha(nome="madeira", cor=(.165, .082, .038), cinza=(.17, .145, .115)):
    """Madeira com veio fundo, tábuas de tons diferentes e cinza de chuva."""
    N = novo(nome)
    if not N:
        return
    c = N.mistura(N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"], esc(cor, .55), esc(cor, 1.4))
    veio = ruido(N, 2.2, 4., N.n("Mapping", i0=N.n("NewGeometry").outputs["Position"], Scale=(11., 11., 1.7)).outputs[0])
    c = N.mistura(N.faixa(ruido(N, 1.7), .42, .66, 0, .55), c, cinza)
    c = N.mistura(N.faixa(veio, .44, .62, 0, .75), c, esc(cor, .32))
    fechar(N, c, .82, veio, .55)


def metal_velho(nome, cor, sujo, metal=.55, rug=.5):
    """Metal batido com manchas de oxidação."""
    N = novo(nome)
    if not N:
        return
    c = N.mistura(N.faixa(ruido(N, 5., 5.), .40, .64, 0, .8), cor, sujo)
    fechar(N, c, rug, ruido(N, 12.), .3, metal)


def pano_velho(nome, cor):
    """Pano desbotado, com a barra suja."""
    N = novo(nome)
    if not N:
        return
    c = N.mistura(N.faixa(ruido(N, 3.), .36, .64), esc(cor, .62), esc(cor, 1.25))
    fechar(N, N.mistura(N.faixa(escorrido(N), .52, .70, 0, .45), c, esc(cor, .35)), .95, ruido(N, 40., 2.), .2)


def envelhecer():
    """Pedra, cantaria e madeira gastas no lugar das padrão."""
    pedra_velha()
    pedra_velha("pedra_escura", (.27, .245, .215), (.165, .150, .130), (.06, .052, .045), .46, .2)
    bloco_velho()
    bloco_velho("bloco_escuro", (.25, .232, .205))
    madeira_velha()
    madeira_velha("madeira_clara", (.30, .175, .085), (.27, .235, .185))


def tinta():
    envelhecer()
    telha_velha("barracks_grafite", ((.020, .021, .024), (.052, .052, .056), (.088, .084, .082), (.060, .050, .046), (.135, .130, .122)), .5)
    bloco_velho("barracks_grafite_claro", (.115, .112, .110))
    pano_velho("barracks_vermelho", (.34, .016, .013))
    pano_velho("barracks_creme", (.66, .55, .37))
    metal_velho("barracks_aco", (.50, .51, .52), (.27, .24, .21))
    metal_velho("barracks_aco_velho", (.36, .36, .35), (.17, .125, .09))
    metal_velho("barracks_aco_escuro", (.20, .20, .21), (.11, .080, .060))
    N = novo("barracks_areia")
    if N:
        a = PALETA["barracks_areia"]
        c = N.mistura(N.faixa(ruido(N, .8, 5.), .36, .64), esc(a, .62), esc(a, 1.12))
        c = N.mistura(N.faixa(ruido(N, 6., 6.), .46, .66, 0, .6), c, esc(a, .48))
        fechar(N, c, .95, ruido(N, 6., 6.), .7)


# ------------------------------------------------------------------ peças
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
            m.telhas("barracks_grafite", (-L / 2 - g, -D / 2 - o, ze), (L / 2 + g, -D / 2 - o, ze), (L / 2 + g, 0, zc), (-L / 2 - g, 0, zc), .165, .205, .036, solto=.02)
            n = max(2, round(L / .42))
            for i in range(n):
                m.caixa("madeira", (-L / 2 + (i + .5) * L / n, -D / 2 - .07, H - .36), (.1, .2, .12), .02)
    for s in (-90, 90):
        with m.em(rot=s):
            m.prisma("pedra", [(-D / 2, H - .01), (D / 2, H - .01), (0, H + RH)], -L / 2, -L / 2 + .12)
            for q in (-1, 1):
                m.viga("madeira", (q * (D / 2 + o + .02), -L / 2 - g - .02, ze - .03), (0, -L / 2 - g - .02, zc + .03), .13)
    m.cumeeira((-L / 2 - g - .05, 0, zc + .05), (L / 2 + g + .05, 0, zc + .05), "barracks_grafite_claro", .13)
    cunhais(m, L, D, .36, H - .40, ((-1, -1), (1, -1), (1, 1)))


def espada():
    """Espada de ponta para baixo, contorno para o bordado do estandarte."""
    return [([(-.045, .30), (-.20, .30), (-.20, .20), (-.05, .20), (-.05, -.34), (0, -.47), (.05, -.34), (.05, .20), (.20, .20), (.20, .30), (.045, .30), (.045, .44), (-.045, .44)], [])]


def pano(m, w=.62, h=1.05, z=0, fase=0.):
    """Estandarte vermelho de duas pontas com espada bordada, pendurado de uma travessa na parede (face -Y)."""
    for s in (-1, 1):
        m.caixa("barracks_aco_escuro", (s * w * .40, -.08, z - .02), (.035, .18, .04), .006)
        m.bola("barracks_aco_velho", (s * (w / 2 + .08), -.15, z), .036, 10)
    m.viga("madeira", (-w / 2 - .07, -.15, z), (w / 2 + .07, -.15, z), .042)

    def sup(x, d, o=0.):
        u, v = x / w + .5, d / h
        y = .030 * min(1, .3 + 2 * v) * math.sin(2 * math.pi * (2.3 * u + .25 * v + fase)) + .03 * v * math.sin(3 * v + 5 * fase)
        return (x * (1 - .05 * math.sin(math.pi * v)), -.17 - y - o, z - d - .02 * math.sin(5 * math.pi * u) ** 2 * (1 - min(1, 3 * v)))

    def grade(u0, u1, v0, v1, mat, o, nx, nz):
        V = [sup((u0 + (u1 - u0) * i / nx - .5) * w, (v0 + (v1 - v0) * j / nz) * h * (1 - .20 * (1 - abs(2 * (u0 + (u1 - u0) * i / nx) - 1))), o) for j in range(nz + 1) for i in range(nx + 1)]
        m.faces(mat, V, [(j * (nx + 1) + i, (j + 1) * (nx + 1) + i, (j + 1) * (nx + 1) + i + 1, j * (nx + 1) + i + 1) for j in range(nz) for i in range(nx)], tom=.5)
    grade(0, 1, 0, 1, "barracks_vermelho", 0, 28, 36)
    b = .035 / w
    for u0, u1 in ((0, b), (1 - b, 1)):
        grade(u0, u1, 0, 1, "barracks_creme", .006, 1, 36)
    grade(0, 1, .95, 1, "barracks_creme", .006, 28, 1)
    V, F = recorte(espada(), min(w * 1.25, h * .74), lambda x, q: sup(x, h * .42 - q, .008))
    m.faces("barracks_creme", V, F, tom=.6)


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


def patio(m, x, y, rx, ry):
    """Chão batido de treino, de contorno irregular."""
    n = 72
    V = []
    for i in range(n):
        a = 2 * math.pi * i / n
        k = 1 + .16 * noise.noise(Vector((math.cos(a) * 1.8, math.sin(a) * 1.8, x + y)))
        c, s = math.cos(a), math.sin(a)
        q = (abs(c) ** 4 + abs(s) ** 4) ** -.25          # quadrado arredondado
        V.append((x + rx * k * q * c, y + ry * k * q * s, .037))
    m.faces("barracks_areia", V, [tuple(range(n))], tom=.5)


def boneco(m, x, y, rot=0, e=1., escudo=False):
    """Alvo de treino do tamanho de um homem: poste fincado, tronco de estopa recheado, túnica com cinto e elmo amassado."""
    with m.em(x, y, 0, rot, e):
        m.cil("bloco_escuro", (0, 0, 0), .15, .11, .07, 9)
        m.viga("madeira", (0, 0, 0), (0, 0, 1.0), .075)
        for a in (35, 155, 275):
            with m.em(rot=a):
                m.viga("madeira", (.30, 0, .01), (0, 0, .34), .05)
        m.viga("madeira", (-.40, 0, .80), (.40, .03, .83), .055)
        P = ((.44, .105), (.52, .155), (.66, .165), (.80, .180), (.89, .12), (.93, .06))
        for (a, r), (b, q) in zip(P, P[1:]):
            m.cil("barracks_estopa", (0, 0, a), r, q, b - a, 14, tom=.5)
        for a, r, b, q in ((.42, .215, .58, .172), (.58, .172, .68, .180), (.68, .180, .80, .196), (.80, .196, .89, .125)):
            m.cil("barracks_vermelho", (0, 0, a), r, q, b - a, 20, False, tom=.4)
        m.cil("barracks_couro", (0, 0, .56), .182, .182, .045, 20, False)
        for s in (-1, 1):                                # mangas de estopa amarradas na travessa
            with m.em(s * .20, 0, .815):
                m.bola("barracks_estopa", (0, 0, 0), (.13, .075, .075), 12, .5)
            m.caixa("barracks_couro", (s * .30, .01, .77), (.03, .10, .10), .01)
            for i in range(5):
                m.viga("palha", (s * .31, .01, .815), (s * m.r.uniform(.40, .46), m.r.uniform(-.05, .06), .815 + m.r.uniform(-.06, .06)), .013)
        for i in range(14):                              # palha que escapa por baixo
            a = m.r.uniform(0, 6.28)
            m.viga("palha", (.09 * math.cos(a), .09 * math.sin(a), .48), (.15 * math.cos(a), .15 * math.sin(a), m.r.uniform(.33, .40)), .014)
        m.bola("barracks_estopa", (0, 0, 1.02), (.092, .098, .115), 14, .6)
        m.cil("barracks_aco_velho", (0, 0, 1.045), .125, .112, .06, 16, False)
        m.bola("barracks_aco_velho", (0, 0, 1.10), (.112, .112, .10), 16, .5)
        m.cil("barracks_aco_velho", (0, 0, 1.03), .165, .118, .025, 16)
        if escudo:
            with m.em(-.25, -.15, .74):
                redondo(m, .20)


def redondo(m, r=.2):
    """Escudo redondo de tábuas com aro e umbo de ferro; face -Y."""
    antes = m.M
    m.M = antes @ Matrix.Rotation(math.pi / 2, 4, "X")
    m.cil("barracks_aco_velho", (0, 0, 0), r, r, .035, 22)
    m.cil("barracks_vermelho", (0, 0, .02), r * .87, r * .87, .025, 22)
    m.caixa("barracks_creme", (0, 0, .025), (r * .30, r * 1.70, .026), .003)
    m.cil("barracks_aco_velho", (0, 0, .045), r * .28, r * .14, .05, 14)
    m.M = antes


def lancas(m, x, y, rot=0, n=7, e=1.):
    """Suporte de lanças: dois pés em A, travessa furada e soleira; as hastes ficam quase a prumo. Frente em -Y."""
    with m.em(x, y, 0, rot, e):
        L = .19 * n + .12
        for s in (-1, 1):
            q = s * L / 2
            m.viga("madeira", (q, -.24, 0), (q, .03, .84), .07)
            m.viga("madeira", (q, .24, 0), (q, -.03, .84), .07)
            m.viga("madeira", (q, -.17, .24), (q, .17, .24), .05)
        for z, yy in ((.74, -.075), (.74, .075), (.20, -.15)):
            m.viga("madeira_clara", (-L / 2 - .07, yy, z), (L / 2 + .07, yy, z), .055)
        for i in range(n):
            q = (i - (n - 1) / 2) * .19
            k = m.r.uniform(-.045, .045)
            z = 1.34 + m.r.uniform(-.05, .05)
            a, b = Vector((q, -.11, .03)), Vector((q + k, .03, z))
            d = (b - a).normalized()
            m.viga("madeira_clara", a, b, .036)
            m.viga("barracks_aco_escuro", b - d * .10, b, .050)
            u = Vector((1, 0, 0))                        # folha da lança
            A = [b - d * .01, b + d * .09 + u * .052, b + d * .27, b + d * .09 - u * .052]
            f = Vector((0, -.022, 0))
            m.faces("barracks_aco", [*A, b + d * .10 + f, b + d * .10 - f], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)], tom=.7)


def armas(m, e):
    """Brasão de fachada: escudo com duas espadas, preso à parede; e = escala."""
    with m.em(0, -.06, 0, 0, e):
        brasao(m, comp=4.3, guarda=-1.75, aro="barracks_aco_escuro", campo="barracks_vermelho")


def corpo(m, W, prof, H, RH, o=.16, g=.12):
    """Corpo de pedra de empena para -Y, telhado grafite. Centro na origem."""
    m.caixa("pedra_escura", (0, 0, 0), (W + .14, prof + .14, .36), .05)
    m.caixa("bloco_escuro", (0, 0, .36), (W + .08, prof + .08, .07), .02)
    with m.em(rot=90):
        m.casa(prof, W, H, RH, "pedra", "barracks_grafite", o, g, tw=.165, th=.205, esp=.036, cume="barracks_grafite_claro")
    cunhais(m, W, prof, .43, H - .46, ((-1, -1), (1, -1), (1, 1)))


def entrada(m, w, h, degraus):
    """Porta em arco com degraus na face -Y."""
    with m.em(0, 0, .10 * degraus):
        m.porta(w, h)
    m.degraus(w + .45, degraus, .16, .10)


def bandeira(m, z, alt=.95, comp=.78, larg=.34):
    """Haste com flâmula vermelha na cumeeira."""
    m.cil("madeira", (0, 0, z - .1), .034, .026, alt + .1, 8)
    with m.em(0, 0, z + alt - .62):
        m.flamula(.62, comp, larg, "barracks_vermelho")


def mureta(m, trechos, pilares, h=.34):
    for a, b in trechos:
        L = math.dist(a, b)
        with m.em(a[0], a[1], 0, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))):
            n = max(1, round(L / .42))
            for i in range(n):
                x, d = (i + .5) * L / n, m.r.uniform(-.03, .03)
                m.caixa("bloco_escuro", (x, d, -.03), (L / n - .012, .30, h * .55 + .03), .045, torto=.05)
                m.caixa("bloco_escuro", (x + .12, d, h * .55), (L / n - .012, .26, h * .45), .045, torto=.05)
                m.caixa("bloco", (x, d, h), (L / n - .02, .34, .08), .03, torto=.04)
    for x, y in pilares:
        m.caixa("bloco", (x, y, 0), (.38, .38, h + .26), .04)
        m.caixa("bloco", (x, y, h + .26), (.47, .47, .09), .035)


def quartel_1():
    """Casa baixa de pedra com telha grafite, corpo de entrada com brasão, estandartes na fachada, bonecos de treino e lanças no pátio."""
    m = Malha(301)
    tinta()
    m.caixa("terra", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9, vao=(-.75, .65))
    patio(m, .25, -1.40, 2.25, 1.15)
    H, RH, D = 1.22, .92, 1.75
    with m.em(-.05, 1.25):
        ala(m, 4.5, D, H, RH)
        for x in (-1.90, 1.90):
            with m.em(x, -D / 2, .50):
                m.janela(.24, .42)
        for x in (-1.28, 1.28):
            with m.em(x, -D / 2 - .08, 1.10):
                pano(m, .52, .86, fase=x)
        with m.em(2.25, 0, 0, 90):
            with m.em(0, 0, .52):
                m.janela(.28, .46)
        with m.em(0, -.62):                              # corpo de entrada
            corpo(m, 1.42, 1.35, 1.62, .84)
            with m.em(0, -.675):
                entrada(m, .56, .86, 2)
                with m.em(0, 0, 1.70):
                    armas(m, .29)
                for s in (-1, 1):
                    lanterna(m, s * .50, .88)
            with m.em(0, -.25):
                bandeira(m, 2.50)
        chamine(m, -1.70, .30, 1.7, 2.65)
    boneco(m, .55, -1.35, 40, 1.05, True)
    boneco(m, 1.60, -.95, 60, 1.05)
    lancas(m, -1.85, -1.35, 90, 7)
    m.barril(2.45, -.25, 0, .15, .36)
    m.barril(2.12, -.10, 0, .15, .36)
    m.caixote(-2.45, -.05, 0, .30, 15)
    m.cerca((-2.7, -2.7), (-.8, -2.7), .42)
    m.cerca((.7, -2.7), (2.7, -2.7), .42)
    m.cerca((2.7, -2.7), (2.7, -.6), .42)
    capim(m, 5.6, 170, lambda x, y: (-2.2 < x < 2.4 and -2.5 < y < 0) or (abs(x) < 2.4 and 0 < y < 2.2))
    return m


def chamine(m, x, y, z0, z1, s=.36):
    m.caixa("pedra", (x, y, z0), (s, s, z1 - z0), .02)
    m.caixa("bloco", (x, y, z1 - .02), (s + .10, s + .10, .09), .025)
    m.cil("barracks_aco_escuro", (x, y, z1 + .06), .08, .07, .14, 12)


def quartel_2():
    """Duas alas em L e, no canto, casa de guarda de dois andares com brasão na empena e estandartes ao lado da porta."""
    m = Malha(302)
    tinta()
    m.caixa("terra", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9, vao=(-.55, 1.15))
    patio(m, .75, -.85, 1.95, 1.85)
    H, RH, D = 1.25, .82, 1.45
    with m.em(.35, 1.98):
        ala(m, 4.5, D, H, RH)
        for x in (.55, 1.65):
            with m.em(x, -D / 2, .52):
                m.janela(.26, .44)
        with m.em(1.10, -D / 2 - .08, 1.12):
            pano(m, .46, .80)
        with m.em(2.25, 0, .52, 90):
            m.janela(.26, .46)
    with m.em(-1.98, -.05, 0, 90):
        ala(m, 4.3, D, H, RH)
        for x in (-1.55, -.45):
            with m.em(x, -D / 2, .52):
                m.janela(.26, .44)
        with m.em(-1.0, -D / 2 - .08, 1.12):
            pano(m, .46, .80, fase=.4)
    with m.em(-1.98, -2.20):
        entrada(m, .54, .84, 2)
        with m.em(0, -.03, 1.46):
            redondo(m, .20)
    with m.em(-1.22, 1.22, 0, 45):                       # casa de guarda
        W, P, h = 2.05, 2.0, 2.45
        corpo(m, W, P, h, 1.15)
        m.caixa("bloco", (0, 0, 1.52), (W + .10, P + .10, .10), .025)
        with m.em(0, -P / 2):
            entrada(m, .64, 1.02, 2)
            for s in (-1, 1):
                with m.em(s * .70, 0, 2.32):
                    pano(m, .46, 1.25, fase=.3 * s)
            with m.em(0, 0, 1.76):
                m.janela(.32, .52)
            with m.em(0, 0, 2.78):
                armas(m, .33)
        with m.em(0, .88):
            bandeira(m, 3.62, 1.05)
    boneco(m, .35, -1.50, 35, 1.05, True)
    boneco(m, 1.55, -1.30, 55, 1.05)
    lancas(m, 1.45, .55, 0, 8)
    m.barril(-1.05, -2.25, 0, .15, .36)
    m.barril(-.80, -1.95, 0, .15, .36)
    m.caixote(2.35, .15, 0, .30, 20)
    mureta(m, (((-1.1, -2.7), (-.55, -2.7)), ((1.2, -2.7), (2.7, -2.7)), ((2.7, -2.7), (2.7, .9))), ((-.45, -2.7), (1.12, -2.7), (2.7, -2.7)), .28)
    capim(m, 5.6, 120, lambda x, y: -1.3 < x < 2.6 and -2.6 < y < 1.2)
    return m


def quartel_3():
    """Três alas em U e, no canto, torre de menagem com ameias, telhado grafite de quatro águas, brasão e dois estandartes longos."""
    m = Malha(303)
    tinta()
    m.caixa("terra", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9, vao=(-.55, 1.15))
    patio(m, .55, -1.00, 1.75, 1.75)
    H, RH, D = 1.45, .88, 1.45
    with m.em(.25, 1.95):
        ala(m, 4.9, D, H, RH)
        for x in (.55, 1.15):
            with m.em(x, -D / 2, .60):
                m.janela(.24, .48)
    with m.em(-1.95, -.2, 0, 90):
        ala(m, 4.9, D, H, RH)
        for x in (-2.0, -1.25, -.5):
            with m.em(x, -D / 2, .60):
                m.janela(.24, .48)
        for x in (-1.62, -.87):
            with m.em(x, -D / 2 - .08, 1.30):
                pano(m, .40, .84, fase=x)
    with m.em(-1.95, -2.65):
        entrada(m, .58, .95, 3)
        with m.em(0, -.03, 1.72):
            redondo(m, .24)
    with m.em(2.05, .85, 0, 90):
        ala(m, 1.9, 1.35, H, .8)
        with m.em(0, 0, 0, 0):
            with m.em(0, -.675, .60):
                m.janela(.26, .48)
    with m.em(2.05, -.10):
        with m.em(0, -.06, 1.42):
            pano(m, .56, 1.02)
    with m.em(-1.15, 1.15, 0, 45):                       # torre de menagem
        W, h = 2.15, 3.75
        m.torre_q(W, h)
        for a in range(4):
            with m.em(rot=90 * a):
                m.caixa("bloco", (0, -W / 2, 1.72), (W + .06, .10, .10), .025)
        with m.em(rot=45):
            m.agulha(W / 2 * 1.16, 1.25, h + .28, 4, "barracks_grafite", False, 0, .165, .205, "barracks_grafite_claro")
        with m.em(0, -W / 2):
            entrada(m, .70, 1.12, 3)
            for s in (-1, 1):
                with m.em(s * .70, 0, 3.36):
                    pano(m, .50, 1.55, fase=.3 * s)
                with m.em(s * .70, 0, .75):
                    m.seteira(.42)
            with m.em(0, 0, 1.92):
                m.janela(.30, .52)
            with m.em(0, 0, 2.98):
                armas(m, .29)
        bandeira(m, h + 1.45, .95, .85, .38)
    boneco(m, .15, -1.65, 35, 1.05, True)
    boneco(m, 1.20, -1.45, 55, 1.05)
    boneco(m, .25, -.55, 45, 1.05)
    lancas(m, 1.95, -1.05, 0, 5)
    m.barril(-1.00, -2.10, 0, .15, .36)
    m.barril(-.95, -1.75, 0, .15, .36)
    m.caixote(2.35, -2.2, 0, .30, 20)
    mureta(m, (((-1.15, -2.7), (-.5, -2.7)), ((1.2, -2.7), (2.7, -2.7)), ((2.7, -2.7), (2.7, -.2))), ((-.42, -2.7), (1.12, -2.7), (2.7, -2.7)))
    capim(m, 5.6, 110, lambda x, y: -1.3 < x < 2.4 and -2.5 < y < 1.3)
    return m


PREDIOS = {"barracks-level-1": quartel_1, "barracks-level-2": quartel_2, "barracks-level-3": quartel_3}
ESCALA = {"barracks-level-1": 1.02, "barracks-level-2": 1.02, "barracks-level-3": 1.02}
