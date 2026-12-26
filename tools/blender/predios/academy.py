"""Academia: observatório redondo de pedra, cúpula de cobre com pátina, luneta na abertura e esfera armilar em pedestal."""
import math

from mathutils import Matrix, Vector

from castelo import Malha, capim, esc, lajes
from predios import barracks as velho
from predios.embassy import cunhais, lanterna

COR = {
    "academy_cobre": (.17, .33, .255),
    "academy_cobre_escuro": (.075, .155, .120),
    "academy_latao": (.50, .27, .055),
    "academy_latao_escuro": (.17, .085, .028),
    "academy_esmalte": (.115, .060, .030),
    "academy_lente": (.22, .33, .36),
}
TIPO = {"academy_cobre": "telha", "academy_latao_escuro": "metal"}


def cobre(nome, verde, k=1.):
    """Cobre velho: azinhavre claro, verde fundo onde a água para e pardo onde o metal ainda aparece, tudo escorrido."""
    N = velho.novo(nome)
    if not N:
        return
    uv = N.n("UVMap").outputs[0]
    chapa = N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"]
    c = N.mistura(chapa, esc(verde, .62 * k), esc(verde, 1.22 * k))
    c = N.mistura(N.faixa(velho.ruido(N, 1.0, 5.), .40, .64, 0, .70), c, esc((.055, .135, .110), k))
    agua = velho.ruido(N, 1., 5., N.n("Mapping", i0=uv, Scale=(5.5, .75, 1.)).outputs[0])
    c = N.mistura(N.faixa(agua, .50, .66, 0, .75), c, esc((.34, .50, .395), k))
    pardo = N.conta("MULTIPLY", N.faixa(velho.ruido(N, .85, 5.), .49, .60), N.faixa(velho.ruido(N, 5., 6.), .36, .58, .25, 1.))
    c = N.mistura(pardo, c, N.mistura(velho.ruido(N, 7.), esc((.065, .036, .022), k), esc((.235, .115, .055), k)))
    velho.fechar(N, c, .62, velho.ruido(N, 6., 6.), .45, .25)


def tinta():
    velho.envelhecer()
    cobre("academy_cobre", COR["academy_cobre"])
    cobre("academy_cobre_escuro", COR["academy_cobre_escuro"], .62)
    velho.metal_velho("academy_latao", COR["academy_latao"], (.20, .125, .050), .6, .45)
    velho.metal_velho("academy_latao_escuro", COR["academy_latao_escuro"], (.070, .075, .050), .5, .6)
    velho.metal_velho("academy_esmalte", COR["academy_esmalte"], (.055, .030, .018), 0., .5)


def anel(m, mat, c, R, normal, e=.09, n=36):
    """Aro de seção quadrada, com o plano dado pela normal."""
    c, nn = Vector(c), Vector(normal).normalized()
    u = nn.orthogonal().normalized()
    v = nn.cross(u)
    V, F = [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        d = u * math.cos(a) + v * math.sin(a)
        V += [c + d * (R - e / 2) - nn * e / 2, c + d * (R + e / 2) - nn * e / 2,
              c + d * (R + e / 2) + nn * e / 2, c + d * (R - e / 2) + nn * e / 2]
    for i in range(n):
        j = (i + 1) % n
        for k in range(4):
            q = (k + 1) % 4
            F.append((4 * i + k, 4 * j + k, 4 * j + q, 4 * i + q))
    m.faces(mat, V, F, tom=.6)


def tubo(m, mat, a, b, r1, r2, n=24, tom=.5):
    """Cilindro entre dois pontos, com tampa na ponta b."""
    a, b = Vector(a), Vector(b)
    antes = m.M
    m.M = antes @ Matrix.Translation(a) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    m.cil(mat, (0, 0, 0), r1, r2, (b - a).length, n, tom=tom)
    m.M = antes


def saia(m, r0, z0, r1, z1, n):
    """Cobertura cônica de chapas de cobre com junta em pé."""
    p = lambda r, i, z: (r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z)
    L = math.hypot(r0 - r1, z1 - z0)
    for i in range(n):
        u = 2 * math.pi * r0 / n * i
        q = 2 * math.pi * r0 / n
        m.faces("academy_cobre", [p(r0, i, z0), p(r0, i + 1, z0), p(r1, i + 1, z1), p(r1, i, z1)], [(0, 1, 2, 3)], [[(u, 0), (u + q, 0), (u + q, L), (u, L)]], tom=m.r.random())
        m.viga("academy_cobre_escuro", p(r0, i, z0 + .01), p(r1, i, z1 + .01), .036)
    m.cil("academy_cobre_escuro", (0, 0, z0 - .07), r0, r0 + .02, .08, n * 2, False)


def cupula(m, R, z, gomos=24, fiadas=6, fenda=.26, k=4):
    """Cúpula de chapas de cobre com juntas em pé e emendas desencontradas.

    fenda = meia largura da abertura, virada para +X, cortada na casca, com o vão escuro atrás; 0 = fechada."""
    n = gomos * k
    linhas = fiadas * k
    v = lambda i, j, e=1.: (e * R * math.cos(j) * math.cos(i), e * R * math.cos(j) * math.sin(i), z + e * R * math.sin(j))
    ate = math.radians(100)                              # a abertura passa um pouco do topo
    def aberto(a, b):
        x, y = math.cos(b) * math.cos(a) * R, math.cos(b) * math.sin(a) * R
        return fenda and abs(y) < fenda and x > R * math.cos(ate) and b > math.radians(9)
    tons = {}
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        for j in range(linhas):
            b0, b1 = math.pi / 2 * j / linhas, math.pi / 2 * (j + 1) / linhas
            if aberto((a0 + a1) / 2, (b0 + b1) / 2):
                continue
            g = i // k
            t = tons.setdefault((g, (j + g % 2 * k // 2) // k), m.r.uniform(.05, .95))
            uv = [(R * a0, R * b0), (R * a1, R * b0), (R * a1, R * b1), (R * a0, R * b1)]
            m.faces("academy_cobre", [v(a0, b0), v(a1, b0), v(a1, b1), v(a0, b1)], [(0, 1, 2, 3)], [uv], tom=t)
    for g in range(gomos):
        a = 2 * math.pi * g / gomos
        fim = linhas - (k if g % 2 else 1)
        for j in range(fim):
            b0, b1 = math.pi / 2 * j / linhas, math.pi / 2 * (j + 1) / linhas
            if not aberto(a, b0) and not aberto(a, b1):
                m.viga("academy_cobre_escuro", v(a, b0, 1.004), v(a, b1, 1.004), .034, .5)
    m.cil("academy_cobre_escuro", (0, 0, z - .05), R + .06, R + .04, .10, 48)
    if not fenda:
        m.cil("bloco", (0, 0, z + R * .96), R * .24, R * .22, R * .22, 12)
        for i in range(6):
            with m.em(rot=60 * i + 9):
                m.caixa("escuro", (R * .225, 0, z + R * 1.0), (.03, R * .12, R * .13), .003)
        m.cil("academy_cobre_escuro", (0, 0, z + R * 1.18), R * .30, R * .05, R * .20, 12)
        m.cil("academy_latao_escuro", (0, 0, z + R * 1.36), .022, .010, .26, 8)
        m.bola("academy_latao", (0, 0, z + R * 1.40), .055, 12)
        return
    # vão: casca escura por dentro e batentes de cobre nas quatro bordas
    m.bola("escuro", (0, 0, z), (R * .90, R * .90, R * .90), 40)
    L, q = fenda + .02, 22
    arco = lambda t, y, e: (e * math.sqrt(R * R - y * y) * math.cos(t), y, z + e * math.sqrt(R * R - y * y) * math.sin(t))
    ts = [math.radians(7) + (ate - math.radians(7)) * i / q for i in range(q + 1)]
    for t0, t1 in zip(ts, ts[1:]):
        for s in (-1, 1):
            m.viga("academy_cobre_escuro", arco(t0, s * L, 1.0), arco(t1, s * L, 1.0), .105, .9)
            m.viga("academy_latao_escuro", arco(t0, s * (L + .27), 1.015), arco(t1, s * (L + .27), 1.015), .040, .7)   # trilho da folha
    for t in (ts[0], ts[-1]):
        m.viga("academy_cobre_escuro", arco(t, -L, 1.0), arco(t, L, 1.0), .11, .9)
    # folha corrediça, recolhida para trás do topo
    ts = [math.radians(96 + 34 * i / 8) for i in range(9)]
    for t0, t1 in zip(ts, ts[1:]):
        m.faces("academy_cobre", [arco(t0, -L - .2, 1.045), arco(t0, L + .2, 1.045), arco(t1, L + .2, 1.045), arco(t1, -L - .2, 1.045)], [(0, 1, 2, 3)], tom=.35)
        for s in (-1, 1):
            m.viga("academy_cobre_escuro", arco(t0, s * (L + .2), 1.03), arco(t1, s * (L + .2), 1.03), .05)


def luneta(m, R, z, e=1., elev=43):
    """Luneta de couro e latão em três lances, apoiada numa forquilha dentro da abertura, para +X."""
    g = math.radians(elev)
    d, nn = Vector((math.cos(g), 0, math.sin(g))), Vector((-math.sin(g), 0, math.cos(g)))
    o = Vector((0, 0, z + .10))
    s1, s2, s3 = R * .55, R + .42 * e, R + 1.02 * e
    tubo(m, "academy_esmalte", o + d * s1, o + d * s2, .150 * e, .150 * e)
    tubo(m, "academy_latao", o + d * (s2 - .05), o + d * s3, .180 * e, .195 * e)
    tubo(m, "academy_latao", o + d * s3, o + d * (s3 + .13 * e), .235 * e, .245 * e)
    tubo(m, "academy_lente", o + d * (s3 + .13 * e), o + d * (s3 + .14 * e), .195 * e, .195 * e)
    for s, r in ((R + .10 * e, .172), (s2 - .07, .205), (s3 - .10 * e, .215)):
        tubo(m, "academy_latao_escuro", o + d * s, o + d * (s + .07 * e), r * e, r * e)
    c = o + d * (R + .16 * e)
    for s in (-1, 1):                                    # forquilha nos batentes
        m.viga("academy_latao_escuro", (R * .93, s * .24, z + R * .28), c + Vector((0, s * .21 * e, 0)), .055)
        m.bola("academy_latao", c + Vector((0, s * .20 * e, 0)), .055 * e, 10)
    m.viga("academy_latao", o + d * (R + .02) + nn * .21 * e, o + d * (R + .62 * e) + nn * .24 * e, .045 * e)      # buscadora


def armilar(m, x, y, R=.38):
    """Esfera armilar de latão num pedestal da altura de um homem."""
    m.cil("bloco_escuro", (x, y, 0), .36, .34, .09, 8, fase=.5)
    m.cil("bloco", (x, y, .09), .27, .25, .10, 8, fase=.5)
    m.cil("bloco", (x, y, .19), .17, .15, .40, 8, fase=.5)
    m.cil("bloco", (x, y, .59), .23, .25, .07, 8, fase=.5)
    c = Vector((x, y, .74 + R))
    for q in range(4):
        a = math.pi / 2 * q
        p = [(x + r * math.cos(a), y + r * math.sin(a), h) for r, h in ((.08, .66), (R * .62, .74 + R * .22), (R * .98, .74 + R * .98))]
        m.viga("academy_latao_escuro", p[0], p[1], .038)
        m.viga("academy_latao_escuro", p[1], p[2], .034)
    anel(m, "academy_latao", c, R, (0, 0, 1), .060)
    anel(m, "academy_latao", c, R * .95, (.707, -.707, .12), .055)
    anel(m, "academy_latao", c, R * .90, (-.42, -.42, .80), .055)
    anel(m, "academy_latao_escuro", c, R * .84, (.55, .55, .35), .035)
    eixo = Vector((-.35, -.35, .87)).normalized()
    m.viga("academy_latao_escuro", c - eixo * R * 1.10, c + eixo * R * 1.10, .028)
    m.bola("academy_cobre_escuro", c, R * .27, 16, .8)


def portal(m):
    """Pórtico de duas colunas com frontão de cobre, porta e degraus, virado para -Y."""
    m.caixa("pedra", (0, .2, .1), (1.3, .75, 1.55), .03)
    for s in (-1, 1):
        m.cil("bloco", (s * .56, -.36, .3), .11, .095, 1.15, 14)
        m.caixa("bloco", (s * .56, -.36, .2), (.3, .3, .12), .02)
        m.caixa("bloco", (s * .56, -.36, 1.45), (.3, .3, .1), .02)
    m.caixa("bloco", (0, -.05, 1.55), (1.5, 1.0, .13), .03)
    m.prisma("bloco", [(-.75, 1.68), (.75, 1.68), (0, 2.2)], -.5, .5)
    m.prisma("academy_cobre_escuro", [(-.12, 1.76), (.12, 1.76), (.12, 1.98), (-.12, 1.98)], -.53, -.4)
    for s in (-1, 1):
        a, b = (s * .85, 1.68), (0, 2.28)
        f = [(a[0], -.6, a[1]), (a[0], .6, a[1]), (b[0], .6, b[1]), (b[0], -.6, b[1])]
        m.faces("academy_cobre", f, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], tom=.35 + .2 * s)
        for t in (0, .25, .5, .75, 1):
            y = -.6 + 1.2 * t
            m.viga("academy_cobre_escuro", (a[0], y, a[1] + .01), (b[0], y, b[1] + .01), .045)
    with m.em(0, -.18, .2):
        m.porta(.62, 1.12)
    with m.em(0, -.5, 0):
        m.degraus(1.35, 3, .18, .08)


def andar(m, r, z, h, n, vaos, jan=(.32, .6), sob=.29, pil=.24):
    """Andar redondo de pedra com pilastras, janelas nos vãos indicados e cornija."""
    m.cil("pedra", (0, 0, z), r, r, h, 40)
    for i in range(n):
        with m.em(rot=360 * (i + .5) / n):
            m.caixa("bloco", (0, -r - .03, z), (pil, .2, h - .1), .03)
            m.caixa("bloco", (0, -r - .03, z + h - .12), (pil + .08, .28, .1), .02)
        if i in vaos:
            with m.em(rot=360 * i / n):
                with m.em(0, -r + .01, z + sob):
                    m.janela(*jan, ponta=.03)
    m.cil("bloco", (0, 0, z + h), r + .14, r + .2, .12, 40)


def telhado(m, w, d, h, rh, o=.16, g=.14, chapa=.30):
    """Duas águas de cobre com juntas em pé, cumeeira ao longo de X; empenas de pedra com capeamento."""
    k = rh / (d / 2)
    L, ze, zc = w / 2 + g, h - o * k + .05, h + rh + .05
    n = max(3, round(2 * L / chapa))
    comp = math.hypot(d / 2 + o, zc - ze)
    for r in (0, 180):
        with m.em(rot=r):
            m.faces("madeira", [(-L, -d / 2 - o, ze - .07), (L, -d / 2 - o, ze - .07), (L, 0, zc - .07), (-L, 0, zc - .07)], [(3, 2, 1, 0)])
            for i in range(n):
                x0, x1 = -L + 2 * L * i / n, -L + 2 * L * (i + 1) / n
                corte = m.r.uniform(.35, .65)
                for t0, t1 in ((0, corte), (corte, 1)):
                    P = lambda x, t: (x, (-d / 2 - o) * (1 - t), ze + (zc - ze) * t)
                    m.faces("academy_cobre", [P(x0, t0), P(x1, t0), P(x1, t1), P(x0, t1)], [(0, 1, 2, 3)],
                            [[(x0 + r, t0 * comp), (x1 + r, t0 * comp), (x1 + r, t1 * comp), (x0 + r, t1 * comp)]], tom=m.r.random())
            for i in range(n + 1):
                x = -L + 2 * L * i / n
                m.viga("academy_cobre_escuro", (x, -d / 2 - o, ze + .012), (x, 0, zc + .012), .036)
            m.viga("academy_cobre_escuro", (-L, -d / 2 - o, ze - .03), (L, -d / 2 - o, ze - .03), .075)
    for r in (-90, 90):
        with m.em(rot=r):
            m.prisma("pedra", [(-d / 2, h - .01), (d / 2, h - .01), (0, h + rh)], -w / 2, -w / 2 + .12)
    m.viga("academy_cobre_escuro", (-L - .03, 0, zc + .03), (L + .03, 0, zc + .03), .11)


def biblioteca(m, w, d, h, rh, vaos=3, jan=(.30, .78)):
    """Ala retangular de pedra com janelas altas em arco nas faces -Y e +X e telhado de cobre."""
    m.caixa("pedra_escura", (0, 0, 0), (w + .18, d + .18, .28), .05)
    m.caixa("bloco", (0, 0, .28), (w + .11, d + .11, .08), .025)
    m.caixa("pedra", (0, 0, 0), (w, d, h), .03)
    cunhais(m, w, d, .36, h - .46, ((-1, -1), (1, -1), (1, 1)))
    m.caixa("bloco", (0, 0, h - .10), (w + .12, d + .12, .10), .025)
    for L, prof, rot, n in ((w, d, 0, vaos), (d, w, 90, 2)):
        with m.em(rot=rot):
            for i in range(n):
                with m.em((i - (n - 1) / 2) * L / (n + .35), -prof / 2, .50):
                    m.janela(*jan, ponta=.03)
    telhado(m, w, d, h, rh)
    with m.em(w / 2, 0, h + rh * .34, 90):               # óculo da empena
        m.prisma("bloco", [(.15 * math.cos(math.pi * i / 9), .15 * math.sin(math.pi * i / 9)) for i in range(18)], -.07, .02)
        m.prisma("vidro", [(.10 * math.cos(math.pi * i / 9), .10 * math.sin(math.pi * i / 9)) for i in range(18)], -.08, .02)


def rotunda(m, r):
    m.cil("pedra_escura", (0, 0, 0), r + .24, r + .18, .24, 44)
    m.cil("bloco", (0, 0, .24), r + .20, r + .20, .08, 44)


def jardim(m, vao):
    m.caixa("grama_chao", (0, 0, -.02), (5.9, 5.9, .06), .02)
    m.meio_fio(5.85, vao=vao, mat="bloco")


GIRO = 250           # para onde a abertura da cúpula aponta


def academia_1():
    """Observatório térreo de pedra: cúpula de cobre com pátina, luneta na abertura, pórtico e esfera armilar no jardim."""
    m = Malha(201)
    tinta()
    jardim(m, (-1.0, .2))
    cx, cy = -.40, .50
    lajes(m, -.90, .10, -2.95, -1.75)
    with m.em(cx, cy):
        rotunda(m, 1.72)
        andar(m, 1.72, .32, .98, 14, (1, 2, 3, 4, 12, 13), (.27, .50), .22, .17)
        m.cil("academy_cobre_escuro", (0, 0, 1.42), 1.90, 1.66, .13, 48)
        with m.em(0, 0, 1.55, GIRO):
            cupula(m, 1.62, .02)
            luneta(m, 1.62, .02, 1.05)
        with m.em(0, -1.92, 0, 0, .74):
            portal(m)
            for s in (-1, 1):
                with m.em(s * .56, -.24):
                    lanterna(m, 0, .78)
    armilar(m, 1.75, -1.65, .36)
    m.arbusto(-2.3, -1.9, .28, flores=8)
    m.arbusto(-2.35, -.9, .24, "folha_escura")
    m.arbusto(2.3, .1, .28, flores=8)
    m.arbusto(.65, -2.35, .20, flores=5)
    m.cipreste(2.2, 1.6, 1.2, .23)
    m.cipreste(1.75, 2.3, 1.0, .21)
    capim(m, 5.5, 210, lambda x, y: math.hypot(x - cx, y - cy) < 2.0 or (-1.05 < x < .25 and y < 0) or math.hypot(x - 1.75, y + 1.65) < .45)
    return m


def academia_2():
    """Observatório de dois andares com biblioteca ao lado: cúpula e telhado de cobre com pátina, luneta e esfera armilar."""
    m = Malha(202)
    tinta()
    jardim(m, (-1.5, -.2))
    cx, cy = -.80, .45
    lajes(m, -1.40, -.25, -2.95, -1.75)
    lajes(m, 1.15, 2.45, -2.35, -1.05)
    with m.em(1.50, .95):
        biblioteca(m, 2.35, 1.95, 1.62, 1.05)
    with m.em(cx, cy):
        rotunda(m, 1.78)
        andar(m, 1.78, .32, 1.25, 14, (1, 2, 3, 12, 13), (.29, .66), .28, .19)
        saia(m, 2.04, 1.66, 1.56, 1.98, 28)
        andar(m, 1.55, 1.92, .98, 12, range(12), (.25, .52), .22, .16)
        m.cil("academy_cobre_escuro", (0, 0, 3.02), 1.74, 1.55, .13, 48)
        with m.em(0, 0, 3.15, GIRO):
            cupula(m, 1.50, .02)
            luneta(m, 1.50, .02, 1.12)
        with m.em(0, -2.02, 0, 0, .86):
            portal(m)
            for s in (-1, 1):
                with m.em(s * .56, -.24):
                    lanterna(m, 0, .78)
    armilar(m, 1.80, -1.70, .42)
    m.arbusto(-2.5, -2.0, .28, flores=9)
    m.arbusto(-2.6, -1.3, .22, "folha_escura")
    m.arbusto(.80, -.75, .24, flores=6)
    m.arbusto(2.55, -.60, .22, flores=6)
    m.arbusto(.25, -2.45, .20, flores=5)
    m.cipreste(.60, -1.15, 1.0, .19)
    capim(m, 5.5, 170, lambda x, y: math.hypot(x - cx, y - cy) < 2.1 or (x > .2 and y > -.1) or (x > 1.0 and -2.5 < y < -.9) or (-1.5 < x < -.1 and y < 0))
    return m


def academia_3():
    """Observatório de três andares com biblioteca e torre esguia de lanternim: cúpula grande de cobre com pátina, luneta e esfera armilar."""
    m = Malha(203)
    tinta()
    jardim(m, (-1.5, -.2))
    cx, cy = -.80, .45
    lajes(m, -1.45, -.20, -2.95, -1.85)
    lajes(m, 1.15, 2.60, -2.5, -1.05)
    with m.em(1.75, 2.05):                               # torre da escada
        m.cil("pedra_escura", (0, 0, 0), .82, .78, .3, 32)
        andar(m, .62, .3, 4.05, 6, (), pil=.13)
        for i, zz in enumerate((1.9, 2.6, 3.3)):
            with m.em(rot=20 + 22 * i):
                with m.em(0, -.61, zz):
                    m.janela(.17, .40, ponta=.03)
        for zz in (1.75, 3.05):
            m.cil("bloco", (0, 0, zz), .69, .69, .09, 32)
        m.cil("academy_cobre_escuro", (0, 0, 4.47), .84, .68, .10, 32)
        cupula(m, .64, 4.60, 14, 4, 0, 3)
    with m.em(1.55, .85):
        biblioteca(m, 2.35, 1.95, 1.95, 1.10, jan=(.32, 1.02))
    with m.em(cx, cy):
        rotunda(m, 1.88)
        andar(m, 1.88, .32, 1.30, 14, (1, 2, 3, 12, 13), (.30, .70), .28, .19)
        saia(m, 2.14, 1.71, 1.72, 1.99, 28)
        andar(m, 1.70, 1.95, 1.10, 12, range(12), (.27, .62), .24, .17)
        andar(m, 1.62, 3.17, .62, 12, (), pil=.14)
        for i in range(12):                              # óculos do último andar
            with m.em(rot=30 * i):
                tubo(m, "bloco", (0, -1.58, 3.46), (0, -1.67, 3.46), .165, .165)
                tubo(m, "escuro", (0, -1.58, 3.46), (0, -1.68, 3.46), .10, .10)
        m.cil("academy_cobre_escuro", (0, 0, 3.90), 1.92, 1.72, .14, 48)
        with m.em(0, 0, 4.04, GIRO):
            cupula(m, 1.68, .02)
            luneta(m, 1.68, .02, 1.20)
        with m.em(0, -2.14, 0, 0, .92):
            portal(m)
            for s in (-1, 1):
                with m.em(s * .56, -.24):
                    lanterna(m, 0, .78)
    armilar(m, 1.90, -1.75, .46)
    m.arbusto(-2.55, -2.05, .28, flores=9)
    m.arbusto(-2.65, -1.4, .22, "folha_escura")
    m.arbusto(.85, -.90, .22, flores=6)
    m.arbusto(2.62, -.70, .20, flores=6)
    m.arbusto(.25, -2.5, .20, flores=5)
    m.cipreste(.62, -1.35, 1.1, .19)
    capim(m, 5.5, 150, lambda x, y: math.hypot(x - cx, y - cy) < 2.2 or (x > .2 and y > -.2) or (x > 1.0 and -2.6 < y < -.9) or (-1.55 < x < -.1 and y < 0))
    return m


PREDIOS = {"academy-level-1": academia_1, "academy-level-2": academia_2, "academy-level-3": academia_3}
ESCALA = {"academy-level-1": 1.03, "academy-level-2": 1.03, "academy-level-3": 1.03}
