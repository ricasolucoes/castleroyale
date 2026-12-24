"""Serraria: roda d'água de pás largas no canal, calha que despeja sobre as pás, galpão de tábua clara, serra circular e toras."""
import math

from mathutils import Matrix, Vector

from castelo import Malha, capim

COR = {
    "lumber_tabua": (.66, .43, .20),
    "lumber_cume": (.50, .29, .12),
    "lumber_parede": (.36, .19, .085),
    "lumber_roda": (.60, .36, .15),
    "lumber_roda_escura": (.17, .080, .034),
    "lumber_casca": (.15, .078, .036),
    "lumber_corte": (.92, .70, .40),
    "lumber_anel": (.62, .38, .17),
    "lumber_agua": (.10, .225, .165),
    "lumber_queda": (.21, .46, .36),
    "lumber_espuma": (.70, .86, .79),
    "lumber_aco": (.62, .63, .62),
    "lumber_serragem": (.62, .45, .24),
}
TIPO = {"lumber_tabua": "telha", "lumber_cume": "madeira", "lumber_parede": "tabua", "lumber_roda": "madeira", "lumber_roda_escura": "madeira",
        "lumber_casca": "madeira", "lumber_agua": "agua", "lumber_queda": "agua", "lumber_serragem": "terra"}
Y_CANAL = -2.12          # eixo do canal, que corre em X pela frente do lote


def tora(m, a, b, r):
    """Tora com casca; a ponta b mostra o corte claro com anéis."""
    a, b = Vector(a), Vector(b)
    L = (b - a).length
    antes = m.M
    m.M = antes @ Matrix.Translation(a) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    m.cil("lumber_casca", (0, 0, 0), r, r * .97, L, 16)
    for k, (cor, q) in enumerate((("lumber_corte", .86), ("lumber_anel", .56), ("lumber_corte", .47), ("lumber_anel", .17))):
        m.cil(cor, (0, 0, L - .01), r * q, r * q, .022 + .008 * k, 16, tom=.6)
    m.M = antes


def pilha(m, x, y0, y1, r, base):
    """Pirâmide de toras deitadas em Y, cortes para a frente; calços nos dois lados."""
    for f in range(base):
        for i in range(base - f):
            j = m.r.uniform(-.09, .09)
            tora(m, (x + (i - (base - f - 1) / 2) * r * 2.02, y1 + j, r + .1 + f * r * 1.74), (x + (i - (base - f - 1) / 2) * r * 2.02, y0 + j, r + .1 + f * r * 1.74), r * m.r.uniform(.95, 1.0))
    for y in (y0 + .3, y1 - .3):
        m.caixa("madeira", (x, y, 0), (base * r * 2 + .1, .14, .12), .02)
        for s in (-1, 1):
            m.caixa("madeira", (x + s * (base * r + .07), y, 0), (.11, .12, r * 1.5), .02)


def canal(m):
    """Água rente à frente do lote, entre a guia e uma mureta baixa de pedra."""
    m.caixa("lumber_agua", (0, Y_CANAL, 0), (5.7, 1.42, .13), .01)
    n = 11
    for i in range(n):
        m.caixa("bloco", (-2.8 + (i + .5) * 5.6 / n, Y_CANAL + .76, 0), (5.6 / n - .03, .24, m.r.uniform(.27, .33)), .04)


def espuma(m, x, y, rx, ry, n, z=.13, q0=.05, q1=.12):
    for _ in range(n):
        a, k = m.r.uniform(0, 6.28), m.r.random() ** .5
        q = m.r.uniform(q0, q1)
        m.bola("lumber_espuma", (x + rx * k * math.cos(a), y + ry * k * math.sin(a), z), (q, q, q * .3), 8, .8)


def roda_dagua(m, x, r, larg, eixo):
    """Roda vertical de pás largas: dois aros de tábua, raios e pás que passam do aro. eixo = y da parede do moinho."""
    y, z, n = Y_CANAL, r * 1.08 + .02, 12
    P = lambda a, q: (x + q * math.cos(a), z + q * math.sin(a))
    for s in (-1, 1):
        ys = y + s * (larg / 2 - .06)
        for i in range(24):
            a, b = 2 * math.pi * i / 24, 2 * math.pi * (i + 1) / 24
            m.prisma("lumber_roda", [P(a, r * .70), P(a, r * .88), P(b, r * .88), P(b, r * .70)], ys - .06, ys + .06, tom=.45 + .25 * (i // 2 % 2))
        for i in range(3):
            a = math.pi * i / 3 + .26
            p, q = P(a, r * .75), P(a + math.pi, r * .75)
            m.viga("lumber_roda", (p[0], ys, p[1]), (q[0], ys, q[1]), .085 * r + .03, .7)
    for i in range(n):
        a = 2 * math.pi * i / n + .13
        t = .035 * r
        c, s = math.cos(a), math.sin(a)
        k = lambda q, d: (x + q * c - d * s, z + q * s + d * c)
        m.prisma("lumber_roda_escura", [k(r * .66, -t), k(r * 1.08, -t), k(r * 1.08, t), k(r * .66, t)], y - larg / 2 - .03, y + larg / 2 + .03, tom=.6)
    m.viga("lumber_roda_escura", (x, y - larg / 2 - .16, z), (x, eixo + .1, z), .15 * r)
    m.viga("ferro", (x, y - larg / 2 - .2, z), (x, y - larg / 2 - .1, z), .09 * r)
    return z


def calha(m, x, r, larg, z):
    """Calha de tábuas que traz a água e a despeja em jato curto sobre as pás do alto; a roda fica livre."""
    y, zc = Y_CANAL, z + r * 1.18 + .10
    x0, x1, w = -2.86, x - .10 * r, larg * .72
    m.caixa("lumber_tabua", ((x0 + x1) / 2, y, zc), (x1 - x0, w, .07), .01, .4)
    for s in (-1, 1):
        m.caixa("lumber_roda", ((x0 + x1) / 2, y + s * w / 2, zc), (x1 - x0, .07, .30), .01, .8)
    m.caixa("lumber_queda", ((x0 + x1) / 2, y, zc + .07), (x1 - x0 - .01, w - .08, .15), .01, .5)
    for q in (x0 + .12, x1 - .16):
        m.caixa("lumber_roda_escura", (q, y, zc - .06), (.1, w + .22, .1), .015)
    for s in (-1, 1):                                  # cavalete na ponta de fora
        m.viga("madeira", (x0 + .12, y + s * (w / 2 + .10), 0), (x0 + .12, y + s * (w / 2), zc), .13)
    m.viga("madeira", (x0 + .12, y - w / 2 - .06, zc * .3), (x0 + .12, y + w / 2 + .06, zc * .75), .08)
    yp = -1.50                                         # poste na mureta, atrás da roda, com a travessa em balanço
    m.caixa("madeira", (x1 - .16, yp, 0), (.14, .13, zc + .02), .02)
    m.viga("madeira", (x1 - .16, yp + .06, zc - .05), (x1 - .16, y - w / 2 - .06, zc - .05), .12)
    # jato: sai na horizontal, curva e bate entre duas pás do alto
    a, b = (x1 - .03, zc + .215), (x + .27 * r, z + .90 * r)
    n, C = 10, []
    for i in range(n + 1):
        t = i / n
        C.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t * t))
    esp, l = .13, w / 2 - .05
    V, F = [], []
    for i, (px, pz) in enumerate(C):
        (ax, az), (bx, bz) = C[max(0, i - 1)], C[min(n, i + 1)]
        d = math.hypot(bx - ax, bz - az)
        nx, nz = (bz - az) / d * esp, -(bx - ax) / d * esp
        V += [(px, y - l, pz), (px, y + l, pz), (px + nx, y + l, pz + nz), (px + nx, y - l, pz + nz)]
    for i in range(n):
        for k in range(4):
            F.append((4 * i + k, 4 * i + 4 + k, 4 * i + 4 + (k + 1) % 4, 4 * i + (k + 1) % 4))
    m.faces("lumber_queda", V, F, tom=.6)
    espuma(m, b[0], y, .13 * r, l, 22, b[1] + .07, .05, .10)
    for i in range(2):                                 # água que as pás do lado de descida levam
        g = 2 * math.pi * i / 12 + .13
        c, s, t = math.cos(g), math.sin(g), .035 * r
        k = lambda q, d: (x + q * c - d * s, z + q * s + d * c)
        m.prisma("lumber_queda", [k(r * .70, t), k(r * 1.03, t), k(r * 1.02, t + .025 * r), k(r * .70, t + .05 * r)], y - larg / 2 + .05, y + larg / 2 - .05, tom=.6)
    # respingo onde as pás entram no tanque
    espuma(m, x + .12 * r, y - larg / 2 - .06, .55 * r, .11, 75)
    espuma(m, x + .62 * r, y, .20 * r, larg * .55, 50)


def serra(m, x, y, r, comp):
    """Bancada com lâmina circular dentada em pé e a tora a meio corte, avançando em Y."""
    h = .52
    for s in (-1, 1):
        m.caixa("lumber_roda", (x + s * .3, y, h - .12), (.13, comp, .13), .02)
        for q in (-.42, 0, .42):
            m.caixa("madeira", (x + s * .3, y + q * comp, 0), (.12, .12, h - .1), .02)
    for q in (-.42, 0, .42):
        m.caixa("madeira", (x, y + q * comp, h - .14), (.7, .1, .1), .02)
    R = .27
    tora(m, (x - .02, y + comp * .58, h + R), (x - .02, y + .06, h + R), R)
    c = (y - r * .30, h + r * .52)
    n, D = 20, []
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + .75) / n
        D += [(c[0] + r * .87 * math.cos(a), c[1] + r * .87 * math.sin(a)), (c[0] + r * math.cos(b), c[1] + r * math.sin(b))]
    with m.em(x + .10, 0, 0, 90):
        m.prisma("lumber_aco", D, -.025, .025, tom=.8)
        m.prisma("ferro", [(c[0] + r * .22 * math.cos(k * .785), c[1] + r * .22 * math.sin(k * .785)) for k in range(8)], -.07, .07)
    for _ in range(3):
        a = m.r.uniform(0, 6)
        m.bola("lumber_serragem", (x + .55 + .15 * math.cos(a), y - .1 + .3 * math.sin(a), .02), (.28, .32, .16), 10)


def telhado(m, W, D, H, RH, o=.26, g=.24):
    """Duas águas de tábua clara, cumeeira em Y."""
    k = RH / (W / 2)
    ze, zc = H - o * k + .05, H + RH + .05
    for s in (0, 180):
        with m.em(rot=90 + s):
            m.telhas("lumber_tabua", (-D / 2 - g, -W / 2 - o, ze), (D / 2 + g, -W / 2 - o, ze), (D / 2 + g, 0, zc), (-D / 2 - g, 0, zc), .23, .62, .06)
    for y in (-D / 2 - g - .02, D / 2 + g + .02):
        for s in (-1, 1):
            m.viga("lumber_cume", (s * (W / 2 + o + .02), y, ze - .02), (0, y, zc + .04), .14)
    m.viga("lumber_cume", (0, -D / 2 - g - .06, zc + .06), (0, D / 2 + g + .06, zc + .06), .17)


def oitao(m, W, y, H, RH):
    m.prisma("lumber_parede", [(-W / 2, H - .02), (W / 2, H - .02), (0, H + RH - .02)], y - .05, y + .05)


def aberto(m, W, D, H, vaos, z=0):
    """Pavimento sem parede: esteios com mãos-francesas, frechal e assoalho."""
    m.caixa("pedra_escura", (0, 0, z), (W + .16, D + .16, .24), .05)
    m.caixa("lumber_parede", (0, 0, z + .2), (W, D, .08), .02)
    t = .19
    for sx in (-1, 1):
        for i in range(vaos + 1):
            y = -D / 2 + t / 2 + i * (D - t) / vaos
            m.caixa("madeira_clara", (sx * (W / 2 - t / 2), y, z + .24), (t, t, H - .24), .025)
            for q in (-1, 1):
                if 0 <= i + q <= vaos:
                    m.viga("madeira_clara", (sx * (W / 2 - t / 2), y, z + H - .52), (sx * (W / 2 - t / 2), y + q * .4, z + H - .1), .09)
        m.caixa("madeira", (sx * (W / 2 - t / 2), 0, z + H - .14), (t + .04, D + .08, .17), .02)
    for y in (-D / 2 + t / 2, D / 2 - t / 2):
        m.caixa("madeira", (0, y, z + H - .15), (W + .08, t, .17), .02)
    m.caixa("lumber_parede", (-W / 2 + .06, 0, z + .24), (.08, D - .1, H - .3), .01)      # fundos fechados
    m.caixa("lumber_parede", (0, D / 2 - .06, z + .24), (W - .1, .08, H - .3), .01)


def lote(m):
    m.caixa("terra", (0, 0, -.02), (5.9, 5.9, .05), .02)
    m.meio_fio(5.9)
    canal(m)


def tabuas(m, x, y, n, comp=1.5, rot=0):
    """Tábuas serradas empilhadas."""
    with m.em(x, y, 0, rot):
        for k in range(n):
            for i in range(3):
                m.caixa("lumber_corte", ((i - 1) * .25, m.r.uniform(-.05, .05), .08 + k * .11), (.23, comp, .075), .01)
            for q in (-.35, .35):
                m.caixa("madeira", (0, q * comp, .035 + k * .11), (.74, .07, .05), .01)


def serraria_1():
    """Telheiro de tábua clara sobre esteios, roda d'água de pás largas no canal, serra circular e três toras."""
    m = Malha(601)
    lote(m)
    W, D, H, RH = 2.1, 2.3, 1.6, .8
    with m.em(-1.15, .05):
        aberto(m, W, D, H, 2)
        oitao(m, W, -D / 2 + .1, H, RH)
        telhado(m, W, D, H, RH)
    z = roda_dagua(m, -.75, 1.05, .72, -1.1)
    calha(m, -.75, 1.05, .72, z)
    serra(m, 1.35, -.15, .52, 1.7)
    pilha(m, 1.7, 1.2, 2.65, .29, 2)
    m.arbusto(-2.4, 2.2, .25)
    capim(m, 5.5, 130, lambda x, y: y < -1.2 or (x < .1 and y < 1.4) or (.8 < x < 2.2 and y < 1))
    return m


def serraria_2():
    """Galpão comprido de esteios, roda d'água maior, calha alta, serra circular e pilha de seis toras."""
    m = Malha(602)
    lote(m)
    W, D, H, RH = 2.6, 3.6, 2.1, 1.15
    with m.em(-1.2, .72):
        aberto(m, W, D, H, 3)
        oitao(m, W, -D / 2 + .1, H, RH)
        telhado(m, W, D, H, RH)
    z = roda_dagua(m, -.8, 1.42, .82, -1.05)
    calha(m, -.8, 1.42, .82, z)
    serra(m, 1.45, -.25, .64, 1.8)
    pilha(m, 1.72, 1.15, 2.7, .30, 3)
    capim(m, 5.5, 90, lambda x, y: y < -1.2 or x < .3 or (.8 < x < 2.4 and y < 1))
    return m


def serraria_3():
    """Moinho de dois pavimentos com lanternim e alpendre, roda d'água enorme, serra circular e pilha alta de toras."""
    m = Malha(603)
    lote(m)
    W, D, H, H2, RH = 2.8, 3.7, 1.7, 3.3, 1.3
    with m.em(-1.2, .75):
        aberto(m, W, D, H, 3)
        m.caixa("lumber_parede", (0, 0, H), (W + .12, D + .12, H2 - H), .02)
        for rot, C, off, k in ((0, W, D / 2, 2), (90, D, W / 2, 3)):
            with m.em(rot=rot):
                for zz in (H - .04, H2 - .14):
                    m.caixa("madeira_clara", (0, -off - .06, zz), (C + .24, .13, .15), .02)
                for i in range(k + 1):
                    m.caixa("madeira_clara", (-C / 2 + i * C / k, -off - .06, H), (.15, .13, H2 - H), .02)
                for i in range(k):
                    if rot:
                        with m.em(-C / 2 + (i + .5) * C / k, -off - .07, H + .62):
                            m.janela_q(.42, .55, veneziana="verde_tinta")
        oitao(m, W, -D / 2 - .01, H2, RH)
        telhado(m, W, D, H2, RH)
        with m.em(0, .25, 0):                               # lanternim sobre a cumeeira
            m.caixa("lumber_parede", (0, 0, H2 + RH - .4), (.95, 1.9, .84), .02)
            for i in range(4):
                m.caixa("escuro", (.47, -.68 + i * .45, H2 + RH + .1), (.04, .3, .24), .01)
            telhado(m, .95, 1.9, H2 + RH + .42, .44, .14, .14)
    z = roda_dagua(m, -.75, 1.78, .92, -1.05)
    calha(m, -.75, 1.78, .92, z)
    serra(m, 1.12, -.45, .74, 1.5)
    pilha(m, 1.68, 1.2, 2.72, .275, 4)
    capim(m, 5.5, 60, lambda x, y: y < -1.2 or x < .4 or (.8 < x < 2.4 and y < 1))
    return m


PREDIOS = {"lumber-mill-level-1": serraria_1, "lumber-mill-level-2": serraria_2, "lumber-mill-level-3": serraria_3}
ESCALA = {"lumber-mill-level-1": 1.02, "lumber-mill-level-2": 1.02, "lumber-mill-level-3": 1.02}
