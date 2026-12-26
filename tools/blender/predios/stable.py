"""Estábulo: baias de madeira com telhado de tabuinha gasta, cercado e cavalos de pelagem castanha, baia e tordilha."""
import math

import bpy
import numpy as np
from mathutils import Vector

from castelo import Malha, Nos, capim, esc, lajes
from predios.quarry import por, ruido, solido

COR = {
    "stable_tabuinha": (.135, .062, .034),
    "stable_cumeeira": (.085, .042, .026),
    "stable_areia": (.30, .21, .12),
    "stable_casco": (.045, .035, .028),
    "stable_couro": (.12, .040, .016),
    "stable_chao": (.17, .105, .055),
    "stable_tabua": (.215, .122, .062),
    "stable_viga": (.115, .060, .030),
    "stable_viga_clara": (.27, .165, .085),
    "stable_aco": (.42, .42, .43),
    "stable_vao": (.012, .009, .007),
    "stable_pedra": (.50, .43, .34),
}
TIPO = {"stable_tabuinha": "telha", "stable_cumeeira": "telha", "stable_areia": "terra", "stable_chao": "terra", "stable_tabua": "tabua",
        "stable_viga": "madeira", "stable_viga_clara": "madeira", "stable_pedra": "pedra"}
# pelagem: (corpo, sombra do corpo, extremidades, crina clara, crina escura, rodado do tordilho)
PELO = {
    "castanho": ((.175, .060, .023), (.070, .022, .009), (.055, .020, .010), (.10, .030, .012), (.030, .011, .006), 0),
    "baio": ((.46, .275, .110), (.27, .145, .052), (.022, .015, .012), (.035, .023, .017), (.010, .008, .007), 0),
    "tordilho": ((.50, .485, .465), (.21, .205, .21), (.055, .053, .056), (.42, .40, .38), (.12, .115, .115), 1),
}


def materiais():
    """Pelagens, crinas e a tabuinha gasta com musgo."""
    for nome, (corpo, sombra, ponta, clara, escura, rodado) in PELO.items():
        mat = bpy.data.materials.new("relevo_" + nome)
        mat.use_nodes = True
        N = Nos(mat)
        geo = N.n("NewGeometry")
        tom = N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"]
        rd = lambda e, d=3.: N.n("TexNoise", Vector=geo.outputs["Position"], Scale=e, Detail=d).outputs[0]
        c = N.mistura(N.faixa(rd(3.2), .35, .65), sombra, corpo)
        c = N.mistura(.8, corpo, c)
        c = N.mistura(N.faixa(N.n("AmbientOcclusion", {"samples": 6}, Distance=.22).outputs["AO"], .35, .95, .8, 0.), c, esc(sombra, .7))    # sulcos entre os músculos
        if rodado:                                        # manchas claras redondas sobre fundo cinza
            v = N.n("TexVoronoi", Vector=geo.outputs["Position"], Scale=8.5, Randomness=.8).outputs[0]
            c = N.mistura(N.faixa(v, .30, .62, 0., .75), c, sombra)
        ventre = N.n("SeparateXYZ", i0=geo.outputs["Normal"]).outputs[2]
        c = N.mistura(N.faixa(ventre, -.9, .1, .6, 0.), c, sombra)
        c = N.mistura(N.faixa(tom, .05, .62), ponta, c)
        c = N.mistura(N.faixa(tom, 1.2, 1.7), c, (.66, .62, .56))      # tom 2 = malha branca
        b = N.n("BsdfPrincipled", Base_Color=c, Roughness=.60, Specular_IOR_Level=.28, Normal=N.n("Bump", Strength=.12, Distance=.02, Height=rd(30.)).outputs[0])
        N.n("OutputMaterial", i0=b.outputs[0])
        mat = bpy.data.materials.new("stable_crina_" + nome)
        mat.use_nodes = True
        N = Nos(mat)
        tom = N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"]
        b = N.n("BsdfPrincipled", Base_Color=N.mistura(tom, escura, clara), Roughness=.6)
        N.n("OutputMaterial", i0=b.outputs[0])
    mat = bpy.data.materials.new("stable_tabuinha")
    mat.use_nodes = True
    N, cor = Nos(mat), COR["stable_tabuinha"]
    geo = N.n("NewGeometry")
    pos = geo.outputs["Position"]
    tom = N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"]
    rd = lambda e, d=4.: N.n("TexNoise", Vector=pos, Scale=e, Detail=d, Roughness=.6).outputs[0]
    c = N.mistura(tom, esc(cor, .5), esc(cor, 1.55))
    c = N.mistura(N.faixa(rd(1.3), .42, .66, 0, .75), c, N.mistura(tom, (.075, .064, .054), (.215, .185, .15)))     # tábua velha, cinza
    c = N.mistura(N.conta("MULTIPLY", N.faixa(rd(1.9, 6.), .55, .66), N.faixa(rd(8.), .35, .55)), c, (.065, .080, .022))      # musgo
    ao = N.n("AmbientOcclusion", {"samples": 6}, Distance=.3).outputs["AO"]
    c = N.mistura(N.faixa(ao, .2, .85, .75, 0.), c, (.02, .013, .01))
    veio = N.n("TexNoise", Vector=N.n("UVMap").outputs[0], Scale=22., Detail=3.).outputs[0]
    b = N.n("BsdfPrincipled", Base_Color=c, Roughness=.88, Specular_IOR_Level=.2, Normal=N.n("Bump", Strength=.4, Distance=.03, Height=veio).outputs[0])
    N.n("OutputMaterial", i0=b.outputs[0])


# ------------------------------------------------------------------ cavalos
def suave(P, k=5):
    """Catmull-Rom sobre as seções."""
    S = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for j in range(k):
            t = j / k
            S.append([.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
                      for a, b, c, d in zip(p0, p1, p2, p3)])
    return S + [list(P[-1])]


def musculo(P, n=14, k=5):
    """Sólido por seções elípticas (x, y, z, meia largura em Y, meia altura no plano XZ), para solido()."""
    S = suave(P, k)
    V, F = [], []
    for i, s in enumerate(S):
        a, b = S[max(0, i - 1)], S[min(len(S) - 1, i + 1)]
        tx, tz = b[0] - a[0], b[2] - a[2]
        q = math.hypot(tx, tz) or 1
        for j in range(n):
            t = 2 * math.pi * j / n
            c, d = max(.006, s[3]) * math.cos(t), max(.006, s[4]) * math.sin(t)
            V.append((s[0] - tz / q * d, s[1] + c, s[2] + tx / q * d))
    for i in range(len(S) - 1):
        for j in range(n):
            u = (j + 1) % n
            F.append((i * n + j, i * n + u, (i + 1) * n + u, (i + 1) * n + j))
    return V, F + [tuple(range(n - 1, -1, -1)), tuple(range((len(S) - 1) * n, len(S) * n))]


# pescoço e cabeça por pose: seções do pescoço, da cabeça, base das orelhas (x, z) e a sua direção
ALTO = ([(.34, 1.26, .15, .30), (.55, 1.42, .125, .265), (.74, 1.63, .10, .205), (.89, 1.83, .082, .155), (.99, 1.97, .07, .11)],
        [(.93, 1.99, .055, .07), (1.01, 1.955, .092, .125), (1.11, 1.85, .10, .145), (1.21, 1.72, .078, .108), (1.31, 1.59, .062, .08), (1.39, 1.49, .064, .078), (1.44, 1.43, .04, .045)],
        (.965, 2.05), (-.10, 1.))
PASTO = ([(.36, 1.22, .15, .29), (.62, 1.16, .12, .25), (.84, .98, .10, .20), (1.00, .76, .082, .155), (1.09, .60, .07, .11)],
         [(1.09, .66, .055, .07), (1.12, .57, .092, .125), (1.13, .44, .10, .145), (1.15, .30, .078, .108), (1.18, .17, .062, .08), (1.21, .08, .064, .072), (1.22, .03, .04, .04)],
         (1.13, .68), (.75, .65))


def frente_do_cavalo(pose):
    """Pescoço, cabeça e orelhas."""
    pes, cab, (ox, oz), (dx, dz) = pose
    P = [musculo([(x, 0, z, a, b) for x, z, a, b in pes]), musculo([(x, 0, z, a, b) for x, z, a, b in cab])]
    for s in (-1, 1):
        P.append(musculo([(ox, s * .055, oz - .05, .035, .035), (ox + dx * .07, s * .068, oz + dz * .06, .034, .036), (ox + dx * .17, s * .072, oz + dz * .17, .010, .012)], 8, 3))
    return P


def fios(m, mat, L, e=.012):
    """Mechas: cada uma é uma fita de pontos que afina na ponta, virada para a câmera."""
    for P, tom in L:
        V, F = [], []
        for i, p in enumerate(P):
            k = e * (1 - .75 * i / (len(P) - 1))
            V += [(p[0] - k, p[1] - k * .4, p[2]), (p[0] + k, p[1] + k * .4, p[2])]
        F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(P) - 1)]
        m.faces(mat, V, F, tom=tom)


def crina(m, pelo, pose):
    """Mechas que nascem na crista do pescoço e caem dos dois lados, mais o topete."""
    R, mat = m.r, "stable_crina_" + pelo
    S = suave([(x, 0, z, a, b) for x, z, a, b in pose[0]], 8)[6:]
    L = []
    for i, s in enumerate(S[:-1]):
        t = S[i + 1]
        q = math.hypot(t[0] - s[0], t[2] - s[2]) or 1
        nx, nz = -(t[2] - s[2]) / q, (t[0] - s[0]) / q
        for _ in range(13):
            lado = -1 if R.random() < .72 else 1
            cai, y = R.uniform(.55, 1.15), s[3] * 1.12 + .02
            x0, z0 = s[0] + nx * s[4] * 1.02 + R.uniform(-.03, .03), s[2] + nz * s[4] * 1.02 + .02
            c = s[4] * 1.35 * cai
            L.append(([(x0, 0, z0 + .015), (x0 - .01 + nx * .02, lado * y * .75, z0 - c * .18), (x0 - .03, lado * y * 1.05, z0 - c * .55), (x0 - .05 + R.uniform(-.03, .03), lado * y * 1.08, z0 - c)], R.random()))
    ox, oz = pose[2]
    c = pose[1][3]
    for _ in range(16):                                   # topete
        y = R.uniform(-.05, .05)
        L.append(([(ox, y, oz + .02), (ox + (c[0] - ox) * .30 + .05, y * 1.2, oz + (c[1] - oz) * .25), (ox + (c[0] - ox) * .62 + .07, y * 1.3, oz + (c[1] - oz) * .55)], R.random()))
    fios(m, mat, L, .016)


def tom_do_pelo(V, pose, meias, estrela):
    """1 no corpo, 0 nas pernas e no focinho; 2 onde o pelo é branco."""
    t = np.clip((V[:, 2] - .42) / .35, 0, 1)
    fx, fz = pose[1][-1][:2]
    nx, nz = pose[1][1][:2]
    d = np.hypot(V[:, 0] - fx, V[:, 2] - fz)
    cabeca = V[:, 0] > min(fx, nx) - .16
    if pose is PASTO:
        t = np.where(cabeca, 1, t)
    t = np.where(cabeca, np.minimum(t, np.clip((d - .06) / .16, .15, 1)), t)
    if meias:
        t = np.where((V[:, 2] < .34) & ~cabeca & ((V[:, 0] < 0) | (V[:, 1] < 0)), 2., t)
    if estrela:                                           # lista branca na frente da cara
        ux, uz = fx - nx, fz - nz
        L = math.hypot(ux, uz)
        alt = ((V[:, 0] - nx) * -uz + (V[:, 2] - nz) * ux) / L
        ao_longo = ((V[:, 0] - nx) * ux + (V[:, 2] - nz) * uz) / L
        t = np.where(cabeca & (np.abs(V[:, 1]) < .036) & (alt > .02) & (ao_longo > .05) & (ao_longo < L * .85), 2., t)
    return t


def cavalo(m, x, y, rot=0, e=.86, pelo="castanho", pose="alto", passo=0., meias=False, estrela=False, cabresto=True):
    """Cavalo olhando para +X, cernelha a 1,55. pose = alto ou pasto; passo = 0 parado, 1 andando."""
    cab = PASTO if pose == "pasto" else ALTO
    P = [musculo([(-.86, 0, 1.24, .05, .07), (-.80, 0, 1.23, .17, .19), (-.62, 0, 1.235, .265, .285), (-.38, 0, 1.225, .275, .285), (-.08, 0, 1.165, .275, .295),
                  (.20, 0, 1.15, .27, .315), (.40, 0, 1.18, .235, .33), (.58, 0, 1.17, .18, .26), (.70, 0, 1.15, .07, .12)], 18),
         musculo([(.12, 0, 1.42, .05, .06), (.30, 0, 1.47, .07, .09), (.46, 0, 1.49, .06, .08)], 10)] + frente_do_cavalo(cab)      # cernelha
    cascos = []
    for s in (-1, 1):
        q = s * .15
        f = passo * (.16 if s < 0 else -.12)               # mão e pé do mesmo lado em tempos opostos
        ergue = .10 * passo if s < 0 else 0
        a = [(.42, q * .8, 1.16, .11, .20), (.45, q, .96, .095, .14), (.46 + f * .5, q, .76, .068, .085), (.47 + f * .9, q, .56 + ergue, .054, .060), (.475 + f, q, .49 + ergue, .058, .064),
             (.465 + f * .8, q, .38 + ergue, .041, .046), (.455 + f * .6, q, .21 + ergue, .040, .045), (.46 + f * .6, q, .155 + ergue, .050, .056), (.50 + f * .6, q, .07 + ergue, .046, .052)]
        g = -f * .9
        b = [(-.56, q * .85, 1.17, .14, .25), (-.52 + g * .2, q, .98, .125, .205), (-.55 + g * .5, q, .80, .085, .135), (-.66 + g * .8, q, .63, .058, .080), (-.715 + g, q, .54, .054, .074),
             (-.70 + g, q, .42, .043, .050), (-.69 + g, q, .22, .041, .047), (-.685 + g, q, .155, .052, .058), (-.64 + g, q, .07, .047, .053)]
        for S in (a, b):
            P.append(musculo(S, 10, 4))
            cascos.append(S[-1])
    V, F, _ = solido(P, .021, 3)
    with m.em(x, y, .05, rot, e):
        por(m, "relevo_" + pelo, V, F, tom_do_pelo(V, cab, meias, estrela))
        for cx, cy, cz, *_ in cascos:
            m.cil("stable_casco", (cx + .02, cy, cz - .075), .074, .054, .085, 12)
        olhos(m, cab, cabresto)
        crina(m, pelo, cab)
        R, L = m.r, []                                    # cauda
        for _ in range(120):
            a, y1 = R.gauss(0, 1), R.gauss(0, .035)
            c = R.uniform(.62, .95)
            L.append(([(-.84, y1 * .5, 1.34 + a * .015), (-.95 + a * .018, y1, 1.27), (-1.00 + a * .035, y1 * 1.7, 1.27 - c * .4), (-.98 + a * .045, y1 * 2, 1.27 - c * .75), (-.94 + a * .035, y1 * 1.6, 1.27 - c)], R.random()))
        fios(m, "stable_crina_" + pelo, L, .017)


def olhos(m, pose, cabresto):
    _, cab, *_ = pose
    ox, oz = [(cab[1][i] * .35 + cab[2][i] * .65) for i in (0, 1)]
    ux, uz = cab[4][0] - cab[1][0], cab[4][1] - cab[1][1]
    L = math.hypot(ux, uz)
    nx, nz = -uz / L, ux / L
    for s in (-1, 1):
        m.bola("escuro", (ox + nx * .055, s * .090, oz + nz * .055), .021, 8)
        c = cab[5]
        m.bola("escuro", (c[0] + nx * .03, s * .058, c[1] + nz * .03), .015, 6)
    if cabresto:                                          # focinheira e cachaço de couro
        for x, z, a, b in (cab[4], [(p + q) / 2 for p, q in zip(cab[1], cab[2])]):
            P = [(x + nx * (b + .012) * math.sin(t), (a + .012) * math.cos(t), z + nz * (b + .012) * math.sin(t)) for t in (math.pi * i / 7 for i in range(14))]
            for p, q in zip(P, P[1:] + P[:1]):
                m.viga("stable_couro", p, q, .022)
        for s in (-1, 1):
            m.viga("stable_couro", (cab[4][0], s * .076, cab[4][1]), (cab[1][0] * .5 + cab[2][0] * .5, s * .104, cab[1][1] * .5 + cab[2][1] * .5), .02)


def cabeca_na_baia(m, pelo, estrela=False):
    """Pescoço e cabeça de quem espia por cima da meia-porta; olha para +X."""
    V, F, _ = solido(frente_do_cavalo(ALTO), .021, 3)
    por(m, "relevo_" + pelo, V, F, tom_do_pelo(V, ALTO, False, estrela))
    olhos(m, ALTO, True)
    crina(m, pelo, ALTO)


# ------------------------------------------------------------------ peças do prédio
def telhado(m, L, D, z, RH, o=.22, g=.18, tw=.15, th=.21):
    """Duas águas de tabuinha, cumeeira em X; z = topo da parede."""
    k = RH / (D / 2)
    ze, zc = z - o * k + .04, z + RH + .04
    for s in (0, 180):
        with m.em(rot=s):
            m.telhas("stable_tabuinha", (-L / 2 - g, -D / 2 - o, ze), (L / 2 + g, -D / 2 - o, ze), (L / 2 + g, 0, zc), (-L / 2 - g, 0, zc), tw, th, esp=.035, solto=.04)
    for s in (-90, 90):
        with m.em(rot=s):
            for q in (-1, 1):
                m.viga("stable_viga", (q * (D / 2 + o + .02), -L / 2 - g - .02, ze - .03), (0, -L / 2 - g - .02, zc + .03), .12)
    m.cumeeira((-L / 2 - g - .05, 0, zc + .05), (L / 2 + g + .05, 0, zc + .05), "stable_cumeeira", .13)


def baias(m, L, D, H, RH, n, cavalos=(), feno=()):
    """Galpão de n baias abertas para -Y, cumeeira em X; cavalos = pelagem ou None por baia; feno = baias com fardos à vista."""
    m.caixa("pedra_escura", (0, 0, 0), (L + .1, D + .1, .16), .04)
    m.caixa("stable_tabua", (0, D / 2 - .06, .1), (L, .12, H - .1), .02)
    m.caixa("stable_vao", (0, D / 2 - .14, .16), (L - .2, .04, H - .2), .005)
    for s in (-1, 1):
        m.caixa("stable_pedra", (s * (L / 2 - .07), 0, .1), (.16, D + .02, .5), .02)
        m.caixa("stable_tabua", (s * (L / 2 - .06), 0, .6), (.12, D, H - .6), .02)
    with m.em(rot=90):
        m.prisma("stable_tabua", [(-D / 2, H - .01), (D / 2, H - .01), (0, H + RH)], -L / 2, -L / 2 + .12)
    for i in range(n + 1):
        x = -L / 2 + .08 + i * (L - .16) / n
        m.caixa("stable_viga_clara", (x, -D / 2, .1), (.13, .13, H - .1), .025)
        for q in (-1, 1):                                 # mãos-francesas
            if 0 < i + (q - 1) // 2 + 1 <= n and -L / 2 < x + q * .3 < L / 2:
                m.viga("stable_viga", (x, -D / 2, H - .5), (x + q * .3, -D / 2, H - .13), .075)
        if 0 < i < n:
            m.caixa("stable_tabua", (x, 0, .1), (.08, D - .1, 1.0), .02)
    m.caixa("stable_viga_clara", (0, -D / 2, H - .14), (L + .1, .14, .16), .03)
    for i in range(n):
        x = -L / 2 + .08 + (i + .5) * (L - .16) / n
        v = (L - .16) / n - .15
        m.caixa("stable_tabua", (x, -D / 2, .14), (v, .06, .60), .015)
        m.viga("stable_viga", (x - v / 2 + .05, -D / 2 - .045, .2), (x + v / 2 - .05, -D / 2 - .045, .68), .05)
        for zz in (.15, .68):
            m.caixa("stable_viga", (x, -D / 2 - .025, zz), (v, .07, .06), .012)
        if i in feno:
            for z in (.16, .46):
                m.fardo(x, -D / 2 + .45, z, 3 if z > .2 else -4)
        if i < len(cavalos) and cavalos[i]:
            with m.em(x, -D / 2 + .30, -.30, -90 + m.r.uniform(-14, 14), .84):
                cabeca_na_baia(m, cavalos[i], i % 2 == 0)
    telhado(m, L, D, H, RH)


def oitao(m, W, H, RH, base, cor):
    """Fachada da frente (-Y, em y = 0) de um galpão com a cumeeira em Y: rodapé de pedra, parede e oitão."""
    m.caixa("pedra_escura", (0, .06, 0), (W + .12, .24, .3), .04)
    if base > .3:
        m.caixa("stable_pedra", (0, .06, .3), (W + .04, .2, base - .3), .03)
    m.prisma(cor, [(-W / 2, base), (W / 2, base), (W / 2, H), (0, H + RH - .02), (-W / 2, H)], -.02, .12)
    m.caixa("stable_viga", (0, -.04, H - .1), (W + .04, .1, .12), .02)
    for s in (-1, 1):
        m.caixa("stable_viga", (s * (W / 2 - .06), -.04, base), (.13, .1, H - base - .1), .02)


def ferradura(m, r=.24, mat="stable_aco"):
    """Ferradura no plano XZ, de pontas para cima, centro na origem e face em -Y."""
    ang = [math.radians(-235 + 290 * i / 16) for i in range(17)]
    pt = lambda a, k: (r * k * math.cos(a) * .90, r * k * math.sin(a) * 1.08)
    P = [pt(a, 1.) for a in ang] + [pt(a, .60) for a in reversed(ang)]
    for i in range(16):
        m.prisma(mat, [P[i], P[i + 1], P[32 - i], P[33 - i]], -.05, 0, tom=.8)
    for i in (2, 4, 6, 10, 12, 14):
        x, z = pt(ang[i], .80)
        m.caixa("escuro", (x, -.05, z - .015), (.03, .015, .03), .003)


def placa(m, z, w=.74, h=.72):
    """Placa pendurada num braço que sai do oitão (y = 0), com a ferradura."""
    m.viga("stable_viga", (0, .05, z + h + .16), (0, -.42, z + h + .16), .08)
    m.viga("stable_viga", (0, .02, z + h - .16), (0, -.30, z + h + .13), .05)
    m.viga("stable_viga", (-w / 2, -.36, z + h + .13), (w / 2, -.36, z + h + .13), .06)
    for q in (-1, 1):
        m.viga("ferro", (q * w * .36, -.36, z + h - .02), (q * w * .36, -.36, z + h + .13), .025)
    m.caixa("stable_viga", (0, -.36, z), (w, .06, h), .02, .3)
    m.caixa("stable_couro", (0, -.385, z + .05), (w - .1, .04, h - .1), .015)
    with m.em(0, -.405, z + h * .49):
        ferradura(m, .25)


def cocho(m, x, y, rot, feno=True):
    """Manjedoura de tábuas."""
    with m.em(x, y, 0, rot):
        for q in (-.4, .4):
            m.viga("stable_viga", (q, -.14, 0), (q, .16, .42), .06)
            m.viga("stable_viga", (q, .14, 0), (q, -.16, .42), .06)
        for s in (-1, 1):
            m.viga("stable_tabua", (-.52, s * .15, .36), (.52, s * .15, .36), .12)
        m.caixa("stable_tabua", (0, 0, .22), (1.0, .2, .06), .01)
        if feno:
            m.folhas((0, 0, .38), (.46, .15, .13), 110, .16, "palha")


def cerca(m, a, b, h=.55):
    """Mourões rachados e duas varas roliças, fora de prumo."""
    a, b, R = Vector((*a, 0)), Vector((*b, 0)), m.r
    n = max(1, round((b - a).length / .78))
    for i in range(n + 1):
        p = a.lerp(b, i / n)
        m.viga("stable_viga", (p.x, p.y, -.05), (p.x + R.uniform(-.03, .03), p.y + R.uniform(-.03, .03), h * R.uniform(.95, 1.18)), .10)
    for z in (.42, .82):
        for i in range(n):
            p, q = a.lerp(b, i / n), a.lerp(b, (i + 1) / n)
            m.viga("stable_viga_clara", (p.x, p.y, h * z + R.uniform(-.03, .03)), (q.x, q.y, h * z + R.uniform(-.03, .03)), .058)


def pisado(m, x0, x1, y0, y1, n=60):
    """Palha solta e marcas de casco no chão do cercado."""
    R = m.r
    for _ in range(n):
        x, y, a, l = R.uniform(x0, x1), R.uniform(y0, y1), R.uniform(0, 6.28), R.uniform(.05, .13)
        m.viga("palha", (x, y, .05), (x + l * math.cos(a), y + l * math.sin(a), .055), .012)
    for _ in range(n // 2):
        m.cil("stable_vao", (R.uniform(x0, x1), R.uniform(y0, y1), .036), .035, .03, .004, 7)


def estabulo_1():
    """Baia única de tábuas com telhado gasto, ferradura na placa e um cavalo castanho no cercado."""
    m = Malha(402)
    materiais()
    m.caixa("stable_chao", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9, vao=(-1.9, -.7))
    W, D, H, RH = 2.0, 2.3, 1.45, .85
    with m.em(-1.35, 1.0):
        with m.em(rot=90):
            baias(m, D, W, H, RH, 1, feno=(0,))
        with m.em(0, -D / 2, 0):
            oitao(m, W, H, RH, .45, "stable_tabua")
            m.prisma("stable_vao", [(-.36, .06), (.36, .06), (.36, 1.18), (-.36, 1.18)], -.035, .02)
            m.caixa("stable_tabua", (0, -.06, .06), (.70, .06, .60), .015)       # meia-porta
            for z in (.12, .54):
                m.caixa("stable_viga", (0, -.10, z), (.70, .04, .07), .01)
            for q in (-.42, .42):
                m.caixa("stable_viga", (q, -.05, .05), (.11, .1, 1.18), .015)
            m.caixa("stable_viga", (0, -.05, 1.2), (.98, .11, .11), .015)
            with m.em(.0, 0, 0):
                placa(m, 1.38, .66, .64)
    cavalo(m, 1.25, -1.05, 38, .90, "castanho", passo=.35, meias=True, estrela=True)
    s = 2.72
    cerca(m, (-.45, -s), (s, -s))
    cerca(m, (s, -s), (s, 1.1))
    cocho(m, 1.55, 1.05, 0)
    m.barril(-2.6, -.75, 0, .17, .40)
    lajes(m, -1.8, -.9, -2.9, -.4)
    pisado(m, -.3, 2.5, -2.5, .6)
    capim(m, 5.6, 60, lambda x, y: (x > -.6 and y < 1.4) or (-1.9 < x < -.7 and y < 0) or (x < -.2 and y > -.3))
    return m


def estabulo_2():
    """Galpão comprido de três baias, oitão de reboco com ferradura, um tordilho e um baio pastando no cercado."""
    m = Malha(403)
    materiais()
    m.caixa("stable_chao", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9, vao=(-2.2, -.9))
    m.caixa("stable_areia", (1.1, -.1, 0), (3.2, 5.0, .04), .02)
    W, D, H, RH = 2.2, 4.1, 1.7, 1.15
    with m.em(-1.5, .72):
        with m.em(rot=90):
            baias(m, D, W, H, RH, 3, (None, "castanho", None), feno=(2,))
        with m.em(0, -D / 2, 0):
            oitao(m, W, H, RH, .8, "reboco")
            portal(m, .95, 1.42)
            placa(m, 1.72)
    cavalo(m, 1.05, -1.55, 42, .92, "tordilho", passo=.8)
    cavalo(m, 1.35, 1.0, 20, .88, "baio", "pasto")
    s = 2.72
    cerca(m, (-.6, -s), (s, -s))
    cerca(m, (s, -s), (s, 2.2))
    cocho(m, 2.2, -.35, 90)
    m.barril(-2.6, -1.75, 0, .17, .40)
    lajes(m, -2.1, -1.0, -2.9, -1.35)
    pisado(m, -.2, 2.5, -2.4, 2.2, 90)
    capim(m, 5.6, 130, lambda x, y: x > -.8 or (-2.2 < x < -.9 and y < 0) or (x < -.3 and y > -1.4))
    return m


def portal(m, w, h):
    """Porta larga em arco com as duas folhas de tábuas abertas, em y = 0."""
    with m.em(0, -.05, .05):
        m.prisma("stable_vao", m.arco(w, h), -.06, .02)
        m.moldura(w, h, .13, .14)
    for s in (-1, 1):
        with m.em(s * (w / 2 + .02), -.12, .05, s * 58):
            m.caixa("stable_tabua", (s * w * .24, 0, 0), (w * .48, .06, h * .80), .015)
            for z in (.18, h * .62):
                m.caixa("ferro", (s * w * .24, -.04, z), (w * .46, .025, .05), .008)


def lanternim(m, z, s=.62):
    """Respiro de madeira na cumeeira, com telhadinho e catavento."""
    m.caixa("stable_viga", (0, 0, z - .30), (s, s, .42), .02)
    for x in (-1, 1):
        for y in (-1, 1):
            m.caixa("stable_viga_clara", (x * s * .42, y * s * .42, z + .1), (.09, .09, .42), .012)
    m.caixa("stable_vao", (0, 0, z + .1), (s * .7, s * .7, .4), .01)
    for i in range(4):
        for rot in (0, 90, 180, 270):
            with m.em(rot=rot):
                m.viga("stable_viga", (-s * .38, -s * .42, z + .16 + i * .09), (s * .38, -s * .42, z + .16 + i * .09), .035)
    e = s * .74
    for rot in (0, 90, 180, 270):
        with m.em(rot=rot):
            m.telhas("stable_tabuinha", (-e, -e, z + .47), (e, -e, z + .47), (0, 0, z + .98), (0, 0, z + .98), .13, .17, .03)
    m.viga("ferro", (0, 0, z + .9), (0, 0, z + 1.42), .035)
    m.viga("ferro", (-.2, -.2, z + 1.26), (.22, .22, z + 1.26), .03)
    m.faces("ferro", [(.12, .12, z + 1.16), (.32, .32, z + 1.26), (.12, .12, z + 1.36)], [(0, 1, 2)])


def estabulo_3():
    """Pavilhão com sobrado de feno e lanternim, ala de baias abertas e três cavalos, um deles selado."""
    m = Malha(404)
    materiais()
    m.caixa("stable_chao", (0, 0, -.02), (6.0, 6.0, .05), .02)
    m.meio_fio(5.9, vao=(-2.5, -1.1))
    m.caixa("stable_areia", (.75, -.95, 0), (4.0, 3.5, .04), .02)
    with m.em(1.0, 1.95):
        baias(m, 3.7, 1.7, 1.7, 1.0, 3, ("baio", None, "castanho"), feno=(1,))
    with m.em(-1.75, .85):
        W, D, H = 2.1, 3.7, 2.7
        m.caixa("pedra_escura", (0, 0, 0), (W + .16, D + .16, .34), .06)
        m.caixa("stable_pedra", (0, 0, .3), (W, D, 1.2), .03)
        m.caixa("stable_tabua", (0, 0, 1.5), (W - .04, D - .04, H - 1.5), .02)
        for s in (-1, 1):
            m.prisma("stable_tabua", [(-W / 2 + .03, H - .01), (W / 2 - .03, H - .01), (0, H + 1.33)], s * (D / 2 - .09) - .06, s * (D / 2 - .09) + .06)
        for rot, C, off, k in ((0, W, D / 2, 2), (90, D, W / 2, 4)):
            with m.em(rot=rot):
                for z in (1.46, H - .1):
                    m.caixa("stable_viga", (0, -off, z), (C + .06, .10, .12), .02)
                for i in range(k + 1):
                    if rot or i != 1:
                        m.caixa("stable_viga", (-C / 2 + i * C / k, -off, 1.5), (.12, .10, H - 1.5), .02)
                if rot:
                    for i in (0, 1):
                        with m.em(-C / 2 + (i + .5) * C / k, -off + .02, 1.80):
                            m.janela_q(.30, .42, veneziana="stable_viga")
        with m.em(rot=90):
            telhado(m, D, W, H, 1.35, .24, .26)
        with m.em(0, .55, H + 1.35):
            lanternim(m, .05)
        with m.em(0, -D / 2, 0):
            portal(m, 1.05, 1.42)
            with m.em(0, 0, H - .42):                     # porta do feno, com pau de carga
                m.prisma("stable_vao", [(-.34, 0), (.34, 0), (.34, .82), (-.34, .82)], -.05, .02)
                for q in (-1, 1):
                    m.caixa("stable_viga", (q * .38, -.05, -.04), (.09, .1, .92), .012)
                    with m.em(q * .42, -.08, 0, q * 40):
                        m.caixa("stable_tabua", (q * .17, 0, .02), (.34, .05, .78), .012)
                m.caixa("stable_viga", (0, -.05, .84), (.86, .11, .09), .012)
                m.fardo(0, .02, .0, 90)
                m.viga("stable_viga_clara", (0, .2, 1.18), (0, -.72, 1.18), .10)
                m.viga("palha", (0, -.62, .55), (0, -.62, 1.16), .025)
            with m.em(-.66, 0, 0):
                placa(m, 1.52, .60, .60)
    cavalo(m, .35, -1.75, 40, .94, "tordilho", passo=.8)
    cavalo(m, 1.95, -.65, 62, .90, "castanho", passo=.3, meias=True, estrela=True)
    s = 2.72
    cerca(m, (-1.0, -s), (s, -s))
    cerca(m, (s, -s), (s, 1.0))
    m.fardo(2.35, -2.2, 0, 75)
    m.fardo(2.35, -2.2, .3, 60)
    m.barril(-2.55, -1.5, 0, .17, .40)
    lajes(m, -2.3, -1.2, -2.9, -1.05)
    pisado(m, -.8, 2.5, -2.4, .6, 80)
    capim(m, 5.6, 120, lambda x, y: x > -1.4 and y < .9)
    return m


PREDIOS = {"stable-level-1": estabulo_1, "stable-level-2": estabulo_2, "stable-level-3": estabulo_3}
ESCALA = {"stable-level-1": 1.02, "stable-level-2": 1.02, "stable-level-3": 1.02}
