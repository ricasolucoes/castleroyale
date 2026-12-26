"""Taverna: casa de enxaimel com andar em balanço, telha de barro, janelas acesas e placa de caneca pendurada em braço de ferro."""
import math

from mathutils import Matrix

from castelo import Malha, capim, lajes
from predios import barracks as velho
from predios.embassy import cunhais, lanterna

COR = {
    "tav_telha": (.150, .040, .026),
    "tav_cume": (.105, .034, .024),
    "tav_viga": (.070, .034, .018),
    "tav_reboco": (.74, .62, .43),
    "tav_estanho": (.42, .40, .36),
    "tav_espuma": (.84, .78, .64),
    "tav_barril": (.27, .125, .055),
    "tav_tampo": (.36, .205, .10),
    "tav_verde": (.055, .095, .052),
    "tav_placa": (.050, .030, .020),
    "tav_janela": (.95, .47, .12),
}
TIPO = {"tav_telha": "telha", "tav_cume": "bloco", "tav_viga": "madeira", "tav_reboco": "reboco", "tav_barril": "madeira", "tav_tampo": "madeira"}


def tinta():
    """Barro de fornadas diferentes, cal manchada, madeira escura e luz de vela."""
    velho.envelhecer()
    velho.telha_velha("tav_telha", ((.062, .022, .018), (.135, .034, .022), (.205, .058, .030), (.165, .034, .026), (.270, .100, .052)), .45)
    velho.bloco_velho("tav_cume", COR["tav_cume"])
    velho.madeira_velha("tav_viga", COR["tav_viga"], (.105, .088, .070))
    velho.madeira_velha("tav_barril", COR["tav_barril"], (.17, .125, .085))
    velho.madeira_velha("tav_tampo", COR["tav_tampo"], (.27, .22, .165))
    velho.madeira_velha("tav_verde", COR["tav_verde"], (.12, .125, .095))
    velho.metal_velho("ferro", (.055, .052, .052), (.095, .050, .028), .4, .6)
    N = velho.novo("tav_reboco")
    if N:
        a = COR["tav_reboco"]
        c = N.mistura(N.faixa(velho.ruido(N, 1.6, 5.), .36, .64), velho.esc(a, .70), velho.esc(a, 1.08))
        c = N.mistura(N.faixa(velho.escorrido(N, 5., .5), .48, .68, 0, .60), c, (.25, .185, .11))
        c = N.mistura(N.faixa(velho.ruido(N, 2.8, 6.), .60, .65, 0, .8), c, (.33, .215, .125))      # cal caída, barro à mostra
        velho.fechar(N, c, .92, velho.ruido(N, 9., 5.), .45, sombra=.88)
    N = velho.novo("tav_janela")                          # vela atrás do vidro: acende por partes
    if N:
        c = N.mistura(N.faixa(velho.ruido(N, 4.5), .34, .66), (.42, .13, .022), (1., .55, .15))
        b = N.n("BsdfPrincipled", Base_Color=c, Roughness=.35, Emission_Color=c, Emission_Strength=1.0)
        N.n("OutputMaterial", i0=b.outputs[0])


def caneca(m, r=.7, h=1.5, alca=225):
    """Caneca de estanho com alça e espuma baixa; base em z=0."""
    m.cil("tav_estanho", (0, 0, 0), r * 1.05, r * .92, h * .9, 14, tom=.6)
    m.cil("ferro", (0, 0, h * .06), r * 1.09, r * 1.08, h * .07, 14, False)
    m.cil("tav_estanho", (0, 0, h * .84), r * .99, r * .99, h * .08, 14, tom=.8)
    m.bola("tav_espuma", (0, 0, h * .92), (r * .86, r * .86, h * .14), 12, .8)
    with m.em(rot=alca):
        P = [(r * .9, 0, h * .74), (r * 1.6, 0, h * .70), (r * 1.6, 0, h * .30), (r * .95, 0, h * .20)]
        for a, b in zip(P, P[1:]):
            m.viga("tav_estanho", a, b, r * .24, .6)


def barril(m, x, y, z=0, r=.2, h=.52):
    P = ((0, .80), (.28, .97), (.5, 1.0), (.72, .97), (1, .80))
    for (a, p), (b, q) in zip(P, P[1:]):
        m.cil("tav_barril", (x, y, z + h * a), r * p, r * q, h * (b - a), 16, b == 1, tom=.6)
    m.cil("tav_tampo", (x, y, z + h - .02), r * .68, r * .68, .03, 16)
    for k, p in ((.10, .90), (.30, 1.0), (.66, 1.0), (.86, .91)):
        m.cil("ferro", (x, y, z + h * k), r * p + .012, r * p + .012, .05, 16, False)


def barril_deitado(m, x, y, z, r=.25, h=.62, rot=0):
    """Barril deitado sobre berço, tampo com torneira para -Y local."""
    with m.em(x, y, z, rot):
        for q in (-.28, .28):
            m.caixa("tav_viga", (0, q * h, 0), (r * 1.7, .12, r * .42), .02)
        antes = m.M
        m.M = antes @ Matrix.Translation((0, h / 2, r * 1.12)) @ Matrix.Rotation(math.radians(90), 4, "X")
        barril(m, 0, 0, 0, r, h)
        m.M = antes
        m.viga("ouro", (0, -h / 2 + .02, r * .75), (0, -h / 2 - .2, r * .75), .07)
        m.caixa("ouro", (0, -h / 2 - .14, r * .75), (.05, .05, .15), .01)


def mesa(m, x, y, rot=0, canecas=3):
    """Mesa de tábuas com dois bancos e canecas pequenas."""
    with m.em(x, y, 0, rot, .80):
        m.caixa("tav_tampo", (0, 0, .5), (1.05, .56, .08), .02, .7)
        for s in (-1, 1):
            m.caixa("tav_viga", (s * .38, 0, 0), (.1, .42, .51), .015)
            m.caixa("tav_tampo", (0, s * .5, .26), (1.0, .2, .06), .02, .4)
            for q in (-1, 1):
                m.caixa("tav_viga", (q * .36, s * .5, 0), (.08, .16, .27), .01)
        for i in range(canecas):
            with m.em(-.36 + .34 * i, .10 * (-1) ** i, .58, 70 * i, .125):
                caneca(m, .7, 1.5)


def janela(m, w, h, acesa=True):
    """Janela de madeira de quatro vidros, veneziana verde e peitoril; acesa = vela dentro."""
    m.prisma("tav_janela" if acesa else "vidro", [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], -.012, .02)
    for x in (-w / 2, 0, w / 2):
        m.caixa("tav_viga", (x, -.03, -.02), (.05 if x else .026, .07, h + .04), .008)
    for z in (-.05, h * .36, h * .70, h):
        m.caixa("tav_viga", (0, -.035, z), (w + .10, .08, .05) if z in (-.05, h) else (w, .05, .022), .008)
    for s in (-1, 1):
        with m.em(s * (w / 2 + .025), -.045, 0, -s * m.r.uniform(4, 16)):
            m.caixa("tav_verde", (s * .075, 0, 0), (.15, .03, h), .008)
            for z in (.14, .72):
                m.caixa("tav_viga", (s * .075, -.02, h * z), (.14, .02, .04), .004)
    m.caixa("tav_viga", (0, -.07, -.09), (w + .16, .14, .05), .012)


def enxaimel(m, L, h, n, vaos=(), diag=(), jan=(.34, .5)):
    """Vigamento aparente no plano y=0 (frente -Y): soleira, frechal, montantes, escoras e janelas."""
    e = .115
    for z in (0, h - e):
        m.caixa("tav_viga", (0, -.03, z), (L + .06, .12, e), .015)
    for i in range(n + 1):
        m.caixa("tav_viga", (-L / 2 + e / 2 + (L - e) * i / n, -.028, e - .02), (e, .11, h - 2 * e + .04), .015)
    p = (L - e) / n
    for i in range(n):
        xc = -L / 2 + e / 2 + p * (i + .5)
        if i in vaos:
            jh = min(jan[1], h - 2 * e - .2)
            with m.em(xc, -.015, (h - jh) / 2 + .02):
                janela(m, min(jan[0], p - .44), jh, (i + n + round(L * 10)) % 3 != 0)
        elif i in diag:
            s = 1 if i < n / 2 else -1
            a, b = p / 2 - e * .7, h / 2 - e * 1.05
            m.viga("tav_viga", (xc - s * a, -.03, h / 2 - b), (xc + s * a, -.03, h / 2 + b), .11)


def balanco(m, W, D, z, j, nx, ny):
    """Pontas de vigota e mãos-francesas que sustentam o andar saliente, na frente e na lateral direita."""
    for L, prof, rot, n in ((W, D, 0, nx), (D, W, 90, ny)):
        with m.em(rot=rot):
            for i in range(n + 1):
                x = -L / 2 + .12 + (L - .24) * i / n
                m.caixa("tav_viga", (x, -prof / 2 - j / 2 + .03, z - .14), (.13, j + .1, .15), .015)
                m.viga("tav_viga", (x, -prof / 2 + .02, z - .14 - j * 1.5), (x, -prof / 2 - j * .85, z - .1), .1)


def telhado_frontao(m, W, D, z, h, rh, o=.22, g=.24, nx=2, ny=2, jan_f=(0, 1), jan_l=(0, 1), diag_f=(), diag_l=()):
    """Último andar de reboco com telhado de duas águas, cumeeira em Y e frontão de enxaimel para -Y."""
    with m.em(rot=-90):
        m.casa(D, W, h, rh, "tav_reboco", "tav_telha", o, g, tw=.155, th=.195, esp=.036, z=z, viga="tav_viga", cume="tav_cume")
    with m.em(0, -D / 2, z):
        enxaimel(m, W, h, nx, jan_f, diag_f)
        with m.em(0, 0, h):                       # frontão
            m.caixa("tav_viga", (0, -.03, 0), (.14, .1, rh - .16), .015)
            for s in (-1, 1):
                m.viga("tav_viga", (s * W * .27, -.03, .02), (s * W * .10, -.03, rh * .58), .1)
    with m.em(W / 2, 0, z, 90):
        enxaimel(m, D, h, ny, jan_l, diag_l)


def terreo(m, W, D, h):
    m.caixa("pedra_escura", (0, 0, 0), (W + .16, D + .16, .26), .05)
    m.caixa("pedra", (0, 0, .2), (W, D, h - .2), .03)
    cunhais(m, W, D, .26, h - .28, ((-1, -1), (1, -1), (1, 1)))


def placa(m, e=1., comp=.98):
    """Placa de tábuas com caneca entalhada, em correntes, num braço de ferro que sai da parede ao longo de -X; face -Y."""
    with m.em(0, 0, 0, 0, e):
        m.M = m.M @ Matrix.Diagonal((-1, 1, 1, 1))       # desenhada para +X; de -X fica recortada contra a grama
        m.caixa("ferro", (.02, 0, -.46), (.05, .11, .62), .01)
        m.viga("ferro", (0, 0, 0), (comp, 0, 0), .050)
        q = [(.03, -.42), (.20, -.36), (.36, -.24), (.46, -.10), (.48, -.01)]
        for a, b in zip(q, q[1:]):                       # mão curva
            m.viga("ferro", (a[0], 0, a[1]), (b[0], 0, b[1]), .038)
        for i in range(9):                               # voluta na ponta
            a, b, r, k = .75 * i, .75 * (i + 1), .085 - .008 * i, .085 - .008 * (i + 1)
            m.viga("ferro", (comp + r * math.sin(a), 0, .075 - r * math.cos(a)), (comp + k * math.sin(b), 0, .075 - k * math.cos(b)), .030)
        x, w, h, z = comp * .60, .66, .62, -.13
        for s in (-1, 1):
            for i in range(3):
                m.caixa("ferro", (x + s * w * .36, 0, z + .035 * i), (.036, .014, .04) if i % 2 else (.014, .036, .04), .004)
        fora = [(x + a * w, z + b * h) for a, b in ((-.5, -.70), (-.34, -.90), (0, -1.), (.34, -.90), (.5, -.70), (.5, 0), (-.5, 0))]
        m.prisma("tav_placa", fora, -.030, .030, tom=.4)
        for a, b in zip(fora, fora[1:] + fora[:1]):      # moldura
            m.viga("tav_tampo", (a[0], 0, a[1]), (b[0], 0, b[1]), .078)
        with m.em(x - .035, -.030, z - h * .80, 0, 1.25):          # caneca em relevo
            m.prisma("ouro_pano", [(-.125, 0), (.125, 0), (.115, .27), (-.115, .27)], -.035, .01, tom=.6)
            for k in (.05, .19):
                m.caixa("tav_placa", (0, -.036, k), (.245, .012, .022), .002)
            for a, r in ((-.085, .060), (0, .072), (.085, .060)):
                m.bola("tav_espuma", (a, -.012, .285), (r, .036, r), 14, .8)
            A = [(.11, .22), (.20, .205), (.215, .13), (.19, .065), (.115, .05)]
            for a, b in zip(A, A[1:]):
                m.viga("ouro_pano", (a[0], -.014, a[1]), (b[0], -.014, b[1]), .036, .6)


def chamine(m, x, y, z0, z1, s=.42):
    m.caixa("pedra", (x, y, z0), (s, s, z1 - z0), .03)
    m.caixa("bloco", (x, y, z1 - .24), (s + .07, s + .07, .06), .02)
    m.caixa("bloco", (x, y, z1 - .02), (s + .12, s + .12, .09), .03)
    for q in (-.09, .09):
        m.cil("tav_barril", (x, y + q, z1 + .06), .075, .060, .20, 10)


def torta(m, kx, ky=0):
    """Inclina tudo que vem depois: x += kx*z. Contínuo, então nada se solta."""
    m.M = m.M @ Matrix(((1, 0, kx, 0), (0, 1, ky, 0), (0, 0, 1, 0), (0, 0, 0, 1)))


def lote(m, vao):
    m.caixa("terra_lote", (0, 0, -.02), (5.9, 5.9, .05), .02)
    m.meio_fio(5.9, vao=vao)


def trapeira(m, w=.62, h=.50, prof=.8):
    """Trapeira de enxaimel com janela acesa; face -Y na origem."""
    with m.em(0, prof / 2):
        with m.em(rot=90):
            m.casa(prof, w, h, .36, "tav_reboco", "tav_telha", .09, .07, tw=.13, th=.15, esp=.03, viga="tav_viga", cume="tav_cume")
    for s in (-1, 1):
        m.caixa("tav_viga", (s * (w / 2 - .03), -.02, 0), (.07, .07, h), .01)
    with m.em(0, -.01, .09):
        m.prisma("tav_janela", [(-w * .27, 0), (w * .27, 0), (w * .27, h - .17), (-w * .27, h - .17)], -.012, .02)
        for x in (-.27, 0, .27):
            m.caixa("tav_viga", (x * w, -.03, -.02), (.035, .05, h - .12), .006)
        m.caixa("tav_viga", (0, -.04, -.07), (w * .8, .10, .05), .01)


def latada(m, w, d, h=1.12):
    """Alpendre de telha sobre esteios, encostado na parede em y = 0, para -Y."""
    for x in (-w / 2 + .06, 0, w / 2 - .06):
        m.caixa("bloco_escuro", (x, -d + .06, 0), (.18, .18, .10), .03)
        m.viga("tav_viga", (x, -d + .06, .08), (x, -d + .06, h), .09)
        for s in (-1, 1):
            if abs(x + s * .26) < w / 2:
                m.viga("tav_viga", (x, -d + .06, h - .30), (x + s * .26, -d + .06, h - .04), .055)
        m.viga("tav_viga", (x, -d, h + .01), (x, .02, h + .40), .07)
    m.caixa("tav_viga", (0, -d + .06, h - .03), (w + .06, .09, .09), .012)
    m.telhas("tav_telha", (-w / 2 - .08, -d - .10, h + .03), (w / 2 + .08, -d - .10, h + .03), (w / 2 + .08, .02, h + .47), (-w / 2 - .08, .02, h + .47), .155, .195, .036, "tav_viga", .02)


def taverna_1():
    """Casa de enxaimel com sobrado baixo em balanço, telha de barro, placa de caneca em braço de ferro, mesa e barris."""
    m = Malha(901)
    tinta()
    lote(m, (-1.6, -.5))
    W, D, j = 2.25, 2.7, .2
    with m.em(-.95, .60):
        torta(m, -.022)
        terreo(m, W, D, 1.15)
        balanco(m, W, D, 1.15, j, 3, 4)
        telhado_frontao(m, W + 2 * j, D + 2 * j, 1.13, .88, 1.35, ny=3, jan_l=(0, 2), diag_l=(1,), jan_f=(0, 1))
        chamine(m, .60, .85, 2.2, 3.45, .40)
        with m.em(0, -D / 2, .08):
            m.porta(.58, .90)
            lanterna(m, -.62, .72)
        with m.em(W / 2, .30, .45, 90):
            janela(m, .34, .40)
        with m.em(-W / 2 - j, -D / 2 - .06, 1.64):
            placa(m, 1.25)
    lajes(m, -1.55, -.45, -2.98, -.75)
    lajes(m, .75, 2.65, -2.35, -.35)
    mesa(m, 1.70, -1.05, 0)
    mesa(m, 1.50, -2.00, 8, 2)
    barril(m, .62, .30)
    barril(m, .62, .82)
    barril(m, 1.02, .58)
    barril(m, .72, .56, .52)
    m.arbusto(2.35, 1.9, .28)
    m.arbusto(1.4, 2.1, .24, "folha_escura")
    m.arbusto(-2.45, -2.0, .24)
    capim(m, 5.5, 170, lambda x, y: (x < .4 and y > -.9) or (-1.7 < x < -.3 and y < 0) or (.5 < x and -2.5 < y < 1.1))
    return m


def taverna_2():
    """Sobrado comprido em balanço com ala baixa, trapeira, chaminé de pedra, placa de caneca e pátio com mesas e barris."""
    m = Malha(902)
    tinta()
    lote(m, (-1.75, -.55))
    W, D, j = 2.3, 3.5, .22
    with m.em(1.15, 1.35):                                   # ala lateral, cumeeira em X
        terreo(m, 2.7, 1.8, .98)
        m.casa(2.7, 1.8, 1.60, 1.05, "tav_reboco", "tav_telha", .2, .2, tw=.155, th=.195, esp=.036, viga="tav_viga", cume="tav_cume")
        m.caixa("pedra", (0, 0, .2), (2.74, 1.84, .76), .03)
        with m.em(0, -.90, .94):
            enxaimel(m, 2.7, .68, 3, (1, 2), (), (.34, .36))
        with m.em(1.35, 0, .94, 90):
            enxaimel(m, 1.8, .68, 2, (0, 1), (), (.30, .36))
            m.caixa("tav_viga", (0, -.03, .68), (.12, .1, .85), .012)
    with m.em(-1.10, .30):
        torta(m, -.022)
        terreo(m, W, D, 1.30)
        balanco(m, W, D, 1.30, j, 4, 5)
        telhado_frontao(m, W + 2 * j, D + 2 * j, 1.28, 1.15, 1.65, ny=4, jan_l=(0, 1), diag_l=(2, 3))
        with m.em(0, -D / 2, .1):
            m.porta(.64, 1.0)
            lanterna(m, -.66, .80)
        with m.em(W / 2, -.95, .50, 90):
            janela(m, .36, .44)
        with m.em(W / 2 + .02, -.35, 2.52, 90):
            trapeira(m)
        chamine(m, .55, 1.35, 3.0, 4.75, .46)
        with m.em(-W / 2 - j, -D / 2 - .06, 1.96):
            placa(m, 1.35)
    lajes(m, -1.7, -.5, -2.98, -1.45)
    lajes(m, .55, 2.75, -2.6, .1)
    mesa(m, 2.05, -.55, 0)
    mesa(m, 2.00, -1.45, 0)
    mesa(m, 1.45, -2.25, 6, 2)
    barril_deitado(m, .62, -.25, 0, .24, .6, 90)
    barril_deitado(m, .62, .15, 0, .24, .6, 90)
    barril(m, .62, -.80)
    m.arbusto(2.6, .15, .20)
    m.arbusto(-2.55, -2.1, .22)
    capim(m, 5.5, 100, lambda x, y: (x < .6 and y > -1.6) or (-1.8 < x < -.4 and y < 0) or (.4 < x))
    return m


def taverna_3():
    """Estalagem de três andares, cada um mais saliente que o de baixo, com ala de frontão, trapeiras, alpendre, duas chaminés e placa de caneca."""
    m = Malha(903)
    tinta()
    lote(m, (-1.8, -.55))
    W, D, j = 2.15, 3.4, .18
    with m.em(1.20, 1.45):                                   # ala de dois andares, frontão para +X
        torta(m, .014)
        terreo(m, 2.5, 1.8, 1.30)
        balanco(m, 2.5, 1.8, 1.30, .14, 4, 3)
        m.casa(2.78, 2.08, 1.05, 1.30, "tav_reboco", "tav_telha", .2, .2, tw=.155, th=.195, esp=.036, z=1.28, viga="tav_viga", cume="tav_cume")
        with m.em(0, -1.04, 1.28):
            enxaimel(m, 2.78, 1.05, 3, (1, 2))
        with m.em(1.39, 0, 1.28, 90):
            enxaimel(m, 2.08, 1.05, 2, (0, 1))
            m.caixa("tav_viga", (0, -.03, 1.05), (.12, .1, 1.12), .012)
        with m.em(1.25, 0, 0, 90):
            with m.em(-.45, 0, .5):
                janela(m, .34, .46)
            with m.em(.45, 0, .5):
                janela(m, .34, .46)
        chamine(m, .75, .45, 2.6, 4.10, .40)
        with m.em(.30, -.90):
            latada(m, 1.75, .80)
    with m.em(-1.18, .38):
        torta(m, -.022)
        terreo(m, W, D, 1.32)
        balanco(m, W, D, 1.32, j, 4, 5)
        W2, D2 = W + 2 * j, D + 2 * j
        m.caixa("tav_reboco", (0, 0, 1.30), (W2, D2, 1.05), .02)
        with m.em(0, -D2 / 2, 1.30):
            enxaimel(m, W2, 1.05, 2, (0, 1))
        with m.em(W2 / 2, 0, 1.30, 90):
            enxaimel(m, D2, 1.05, 4, (0, 1), (2, 3))
        balanco(m, W2, D2, 2.35, .15, 4, 5)
        W3, D3 = W2 + .30, D2 + .30
        telhado_frontao(m, W3, D3, 2.33, .98, 1.75, ny=4, jan_l=(0, 2), diag_l=(1, 3))
        for y in (-1.0, .25):
            with m.em(W3 / 2 - .16, y, 3.42, 90):
                trapeira(m, .60, .48)
        with m.em(0, -D / 2, .1):
            m.porta(.68, 1.02)
            lanterna(m, -.68, .85)
        with m.em(W / 2, -.95, .52, 90):
            janela(m, .36, .46)
        chamine(m, .55, 1.30, 4.0, 5.75, .46)
        with m.em(-W2 / 2, -D2 / 2 - .06, 2.25):
            placa(m, 1.45)
    lajes(m, -1.75, -.5, -2.98, -1.4)
    lajes(m, .5, 2.78, -2.75, .5)
    mesa(m, 1.60, -.02, 0)
    mesa(m, 2.10, -1.10, 0)
    mesa(m, 1.95, -2.05, 5)
    barril_deitado(m, .55, -.30, 0, .24, .6, 90)
    barril(m, .60, -.85)
    barril(m, .62, -1.35)
    barril(m, 1.02, -1.08)
    m.arbusto(-2.6, -2.1, .22)
    capim(m, 5.5, 70, lambda x, y: (x < .7 and y > -1.6) or (-1.9 < x < -.4 and y < 0) or (.4 < x))
    return m


PREDIOS = {"tavern-level-1": taverna_1, "tavern-level-2": taverna_2, "tavern-level-3": taverna_3}
