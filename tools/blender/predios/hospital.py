"""Hospital: casa caiada em L, tendas brancas e cruz verde em volume no alto do frontão."""
import math

from castelo import Malha, capim, lajes

COR = {
    "hospital_cal": (.82, .78, .69),
    "hospital_lona": (.90, .87, .79),
    "hospital_lona_sombra": (.30, .26, .21),
    "hospital_cruz": (.003, .080, .022),
    "hospital_telha": (.50, .125, .042),
    "hospital_lencol": (.80, .82, .80),
}
TIPO = {"hospital_cal": "reboco", "hospital_telha": "telha"}


def cruz(m, z, s, e=.34, y=0, prof=.16):
    """Cruz grega no plano XZ, frente em -Y; s = lado, e = largura do braço / lado."""
    b = s * e
    m.caixa("hospital_cruz", (0, y - prof / 2, z - s / 2), (b, prof, s), .03, .5)
    for q in (-1, 1):
        m.caixa("hospital_cruz", (q * (s + b) / 4, y - prof / 2, z - b / 2), ((s - b) / 2 + .01, prof, b), .03, .5)


def cruz_alta(m, h, s=2.0, e=.44, aro=.17, y=-.15):
    """Cruz de pedra clara com cruz verde em relevo na frente, de pé num plinto encaixado no topo do frontão (z = h)."""
    b, p = s * e, .4
    m.caixa("bloco", (0, y, h - .3), (b + .5, p + .16, .36), .04)
    m.caixa("bloco", (0, y, h + .04), (b + .24, p + .1, .14), .03)
    z = h + .16 + s / 2
    m.caixa("hospital_cal", (0, y, z - s / 2), (b, p, s), .04, .95)
    for q in (-1, 1):
        m.caixa("hospital_cal", (q * (s + b) / 4, y, z - b / 2), ((s - b) / 2 + .01, p, b), .04, .95)
    cruz(m, z, s - 2 * aro, (b - 2 * aro) / (s - 2 * aro), y - p / 2 + .02, .07)


def tenda(m, w=1.35, d=1.9, h=1.55, hp=.62, simbolo=.62):
    """Tenda de duas águas, boca em -Y, cumeeira ao longo de Y, com lona cedendo."""
    n, k = 6, 6

    def p(s, i, j):                      # s = lado, i = da cumeeira ao beiral, j = ao longo de Y
        t, v = i / n, j / k
        x = s * (w / 2 + .1) * t
        z = h - (h - hp) * t - .10 * math.sin(math.pi * t) - .05 * math.sin(math.pi * v) * (1 - t * .4)
        return (x, -d / 2 - .08 + v * (d + .16), z)
    for s in (-1, 1):
        V = [p(s, i, j) for i in range(n + 1) for j in range(k + 1)]
        q = k + 1
        F = [(i * q + j, (i + 1) * q + j, (i + 1) * q + j + 1, i * q + j + 1) for i in range(n) for j in range(k)]
        m.faces("hospital_lona", V, F if s > 0 else [tuple(reversed(f)) for f in F], tom=.75)
        # parede lateral e bainha da lona
        m.caixa("hospital_lona", (s * w / 2, 0, 0), (.05, d, hp + .02), .01, .55)
        m.caixa("hospital_lona", (s * (w / 2 + .11), 0, hp - .13), (.035, d + .16, .17), .008, .5)
        for y in (-d / 2, d / 2):        # estacas e cordas
            m.viga("palha", (s * (w / 2 + .08), y, hp), (s * (w / 2 + .34), y * 1.12, .02), .03)
            m.caixa("madeira", (s * (w / 2 + .34), y * 1.12, 0), (.06, .06, .14), .01)
    m.prisma("hospital_lona", [(-w / 2, 0), (w / 2, 0), (w / 2, hp), (0, h - .06), (-w / 2, hp)], d / 2 - .04, d / 2, .5)
    m.caixa("hospital_lona_sombra", (0, 0, 0), (w - .05, d - .1, .03), .01)
    for y in (-d / 2 - .04, d / 2 + .02):
        m.caixa("madeira", (0, y, 0), (.08, .08, h + .06), .015)
        m.bola("ouro", (0, y, h + .12), .06, 8)
    for s in (-1, 1):                    # abas da boca, presas dos lados
        m.prisma("hospital_lona", [(s * w / 2, 0), (s * w / 2, hp), (0, h - .05), (s * w * .24, hp * .7), (s * w * .36, 0)][::s], -d / 2 - .02, -d / 2 + .02, .85)
    # cama
    m.caixa("madeira_clara", (.05, -d * .16, .16), (.5, 1.15, .08), .02)
    m.caixa("hospital_lencol", (.05, -d * .16, .24), (.46, 1.1, .1), .04)
    m.caixa("hospital_cruz", (.05, -d * .05, .33), (.48, .55, .04), .01)
    # cruz na água +X, assentada na lona
    if simbolo:
        t0 = .47
        incl = math.atan2(h - hp, w / 2 + .1)
        cx, cz = (w / 2 + .1) * t0, h - (h - hp) * t0 - .13
        nx, nz = math.sin(incl), math.cos(incl)
        b, q = simbolo * .36, simbolo
        for u0, u1, v0, v1 in ((-b, b, -q, q), (-q, -b, -b, b), (b, q, -b, b)):
            V = []
            for o in (.035, .10):
                for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1)):
                    # u ao longo de Y, v ao longo da descida
                    V.append((cx + nz * v / 2 + nx * o, u / 2, cz - nx * v / 2 + nz * o))
            m.faces("hospital_cruz", V, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], tom=.5)


def frontao(m, w, h, y):
    """Fachada mais alta que o telhado, de perfil curvo, com capeamento de telha."""
    e = .3
    ombro = h - 1.15
    P = [(-w / 2, 0), (w / 2, 0), (w / 2, ombro)]
    C = [(w / 2, ombro)]
    for i in range(1, 9):                # voluta côncava e topo arredondado
        a = math.pi / 2 * i / 8
        C.append((w / 2 - .42 * math.sin(a) * 1.0, ombro + .42 * (1 - math.cos(a))))
    r = w / 2 - .42
    for i in range(1, 12):
        a = math.pi * i / 12
        C.append((r * math.cos(a), ombro + .42 + (h - ombro - .42) * math.sin(a)))
    C += [(-x, z) for x, z in reversed(C[:9])]
    P = [(-w / 2, 0), (w / 2, 0)] + C
    m.prisma("hospital_cal", P, y - e, y, .8)
    for (x0, z0), (x1, z1) in zip(C, C[1:]):
        if math.dist((x0, z0), (x1, z1)) > .02:
            with m.em(y=y - e / 2):
                # capeamento: fatia larga acompanhando a curva
                dx, dz = x1 - x0, z1 - z0
                L = math.hypot(dx, dz)
                nx, nz = dz / L, -dx / L
                q = [(x0, z0), (x0 + nx * .1, z0 + nz * .1), (x1 + nx * .1, z1 + nz * .1), (x1, z1)]
                m.prisma("hospital_telha", q, -e / 2 - .08, e / 2 + .08)
    for s in (-1, 1):
        m.caixa("bloco", (s * (w / 2 - .1), y - e / 2, 0), (.34, e + .1, ombro - .02), .03)
        m.caixa("bloco", (s * (w / 2 - .06), y - e / 2, ombro - .02), (.46, e + .2, .12), .03)
        m.bola("bloco", (s * (w / 2 - .06), y - e / 2, ombro + .24), .16, 10)


def hospital_2():
    """Casa caiada em L com telha de barro, frontão alto com cruz verde de pedra no topo e duas tendas brancas de enfermaria."""
    m = Malha(73)
    m.caixa("grama_chao", (0, 0, -.02), (5.6, 5.6, .06), .02)
    m.meio_fio(5.6, vao=(-1.75, -.65), mat="bloco", alt=.32, larg=.22)
    # ala do fundo, cumeeira ao longo de X
    A = dict(w=4.7, d=1.8, h=1.75, y=1.65)
    with m.em(.1, A["y"], 0):
        m.caixa("pedra_escura", (0, 0, 0), (A["w"] + .16, A["d"] + .16, .3), .05)
        m.casa(A["w"], A["d"], A["h"], 1.3, "hospital_cal", "hospital_telha", .2, .16, tw=.19, th=.25)
        for x in (.55, 1.65):
            with m.em(x, -A["d"] / 2, .8):
                m.janela_q(.3, .5, True, veneziana="hospital_cruz")
        with m.em(rot=90):
            for x in (-.42, .42):
                with m.em(x, -A["w"] / 2, .8):
                    m.janela_q(.28, .5, veneziana="hospital_cruz")
        m.caixa("hospital_cal", (1.55, .5, 2.2), (.42, .42, 1.15), .03)
        m.caixa("bloco", (1.55, .5, 3.35), (.56, .56, .1), .03)
        m.cil("hospital_telha", (1.55, .5, 3.45), .13, .1, .18, 10)
    # ala da frente, com o frontão da cruz
    W, H, xf = 2.5, 2.0, -1.2
    yf = -1.55                            # face da fachada
    with m.em(xf, yf + 1.55, 0, -90):
        m.caixa("pedra_escura", (0, 0, 0), (3.1, W - .1, .3), .05)
        m.casa(3.1, W - .25, H, .95, "hospital_cal", "hospital_telha", .2, .0, tw=.19, th=.25)
    with m.em(xf, yf, 0):
        frontao(m, W + .1, 3.55, 0)
        cruz_alta(m, 3.55)
        with m.em(0, -.3, .2):
            m.porta(.68, 1.18)
        with m.em(0, -.42, 0):
            m.degraus(1.15, 2, .2, .1)
        for s in (-1, 1):
            with m.em(s * .78, -.3, .82):
                m.janela_q(.2, .42, veneziana="hospital_cruz")
    with m.em(xf + (W - .25) / 2, 0, 0, 90):
        for x in (-.75, .1):
            with m.em(x, 0, .9):
                m.janela_q(.3, .5, True, veneziana="hospital_cruz")
    lajes(m, xf - .45, xf + .5, -2.7, -2.25)
    lajes(m, .15, .62, -2.7, .55)
    # tendas
    with m.em(1.18, -1.72, 0):
        tenda(m, 1.35, 1.65, 1.6, .62, .8)
    with m.em(1.86, -.02, 0):
        tenda(m, 1.1, 1.05, 1.4, .55, .64)
    # horta de ervas, maca e baldes
    with m.em(-2.2, -2.3, 0):
        m.caixa("horta", (0, 0, 0), (.8, .55, .12), .03)
        for i in range(6):
            m.folhas((-.28 + .28 * (i % 3), -.13 + .26 * (i // 3), .2), (.1, .1, .1), 14, .13, "folha")
    m.barril(.35, .45)
    m.arbusto(2.45, 2.62, .2)
    m.arbusto(.42, -2.45, .2, flores=6)
    m.arbusto(2.55, .5, .24, flores=7)
    capim(m, 5.4, 170, lambda x, y: x < .7 and y > -2.2 or y > .6)
    return m


def hospital_1():
    """Casa caiada pequena de um cômodo, com telha de barro, cruz verde sobre o frontão e uma tenda branca."""
    m = Malha(71)
    m.caixa("grama_chao", (0, 0, -.02), (5.6, 5.6, .06), .02)
    m.meio_fio(5.6, vao=(-1.45, -.35), mat="bloco", alt=.32, larg=.22)
    W, D, H, xf, yf = 2.1, 2.3, 1.25, -.9, -.95
    with m.em(xf, yf + D / 2, 0, -90):
        m.caixa("pedra_escura", (0, 0, 0), (D, W - .1, .25), .05)
        m.casa(D, W - .25, H, .8, "hospital_cal", "hospital_telha", .2, .0, tw=.19, th=.25)
    with m.em(xf, yf, 0):
        frontao(m, W + .1, 2.2, 0)
        cruz_alta(m, 2.2, 1.65, aro=.14)
        with m.em(0, -.3, .1):
            m.porta(.6, 1.0)
        with m.em(0, -.42, 0):
            m.degraus(1.0, 1, .22, .1)
    with m.em(xf + (W - .25) / 2, yf + D / 2, 0, 90):
        for x in (-.45, .55):
            with m.em(x, 0, .58):
                m.janela_q(.28, .42, x > 0, veneziana="hospital_cruz")
    lajes(m, xf - .42, xf + .45, -2.7, -1.6)
    with m.em(1.35, -.95, 0):
        tenda(m, 1.35, 1.6, 1.45, .58, .72)
    # canteiros de ervas e varal de lençóis
    for x, y in ((-2.1, -2.1), (1.9, 1.3)):
        with m.em(x, y, 0):
            m.caixa("horta", (0, 0, 0), (.8, .55, .12), .03)
            for i in range(6):
                m.folhas((-.28 + .28 * (i % 3), -.13 + .26 * (i // 3), .2), (.1, .1, .1), 14, .13, "folha")
    for x in (.55, 1.95):
        m.caixa("madeira", (x, 2.1, 0), (.09, .09, 1.1), .02)
    m.viga("palha", (.55, 2.1, 1.04), (1.95, 2.1, 1.04), .03)
    for x in (.92, 1.55):
        m.caixa("hospital_lencol", (x, 2.1, .38), (.5, .04, .68), .01, .7)
    m.barril(.42, -.35)
    m.arbusto(2.35, -2.3, .22, flores=6)
    m.arbusto(-.1, 1.9, .3)
    capim(m, 5.4, 190, lambda x, y: x < .3 and -1.6 < y < 1.5 or abs(x - xf) < .5 and y < 0)
    return m


def hospital_3():
    """Hospital caiado de dois andares em U, telha de barro, frontão alto com cruz verde no topo e três tendas brancas."""
    m = Malha(75)
    m.caixa("grama_chao", (0, 0, -.02), (5.6, 5.6, .06), .02)
    m.meio_fio(5.6, vao=(-1.85, -.65), mat="bloco", alt=.32, larg=.22)

    def cordao(w, d, z):                 # faixa que separa os andares
        m.caixa("bloco", (0, 0, z), (w + .1, d + .1, .11), .025)
    # ala do fundo, dois andares
    w, d, h, y0 = 4.9, 1.9, 3.0, 1.62
    with m.em(.05, y0, 0):
        m.caixa("pedra_escura", (0, 0, 0), (w + .16, d + .16, .3), .05)
        m.casa(w, d, h, 1.35, "hospital_cal", "hospital_telha", .2, .16, tw=.19, th=.25)
        cordao(w, d, 1.6)
        with m.em(rot=90):
            for x in (-.45, .45):
                for z in (.75, 2.0):
                    with m.em(x, -w / 2, z):
                        m.janela_q(.28, .5, veneziana="hospital_cruz")
        for z in (.75, 2.0):
            with m.em(.55, -d / 2, z):
                m.janela_q(.3, .5, z > 1, veneziana="hospital_cruz")
        m.caixa("hospital_cal", (-.1, .5, 3.4), (.42, .42, 1.25), .03)
        m.caixa("bloco", (-.1, .5, 4.65), (.56, .56, .1), .03)
        m.cil("hospital_telha", (-.1, .5, 4.75), .13, .1, .18, 10)
    # ala da direita, mais baixa, de frente para o pátio
    w, x0, yd, yt, h = 1.5, 1.7, -.02, .6, 2.2
    with m.em(x0, (yd + yt) / 2, 0, -90):
        m.caixa("pedra_escura", (0, 0, 0), (yt - yd + .1, w + .1, .3), .05)
        m.casa(yt - yd, w, h, .85, "hospital_cal", "hospital_telha", .2, .14, tw=.19, th=.25)
        cordao(yt - yd, w, 1.6)
    with m.em(x0, yd, 0):
        for z in (.75, 1.8):
            with m.em(0, 0, z):
                m.janela_q(.34, .46, z > 1, veneziana="hospital_cruz")
    with m.em(x0 + w / 2, .25, .75, 90):
        m.janela_q(.28, .46, veneziana="hospital_cruz")
    # ala da frente, com o frontão da cruz
    W, H, xf, yf = 2.6, 3.2, -1.25, -1.55
    with m.em(xf, yf + 1.55, 0, -90):
        m.caixa("pedra_escura", (0, 0, 0), (3.1, W - .1, .3), .05)
        m.casa(3.1, W - .25, H, 1.0, "hospital_cal", "hospital_telha", .2, .0, tw=.19, th=.25)
        cordao(3.0, W - .25, 1.6)
    with m.em(xf, yf, 0):
        frontao(m, W + .1, 4.75, 0)
        cruz_alta(m, 4.75, 2.05)
        m.caixa("bloco", (0, -.3, 1.72), (W - .45, .12, .11), .02)
        with m.em(0, -.3, .2):
            m.porta(.7, 1.2)
        with m.em(0, -.42, 0):
            m.degraus(1.2, 2, .2, .1)
        for s in (-1, 1):
            with m.em(s * .8, -.3, .82):
                m.janela_q(.2, .42, veneziana="hospital_cruz")
        for s in (-1, 1):
            with m.em(s * .5, -.3, 2.25):
                m.janela_q(.28, .6, True, veneziana="hospital_cruz")
    with m.em(xf + (W - .25) / 2, 0, 0, 90):
        for x in (-.85, .05):
            for z in (.8, 2.1):
                with m.em(x, 0, z):
                    m.janela_q(.3, .5, z > 1, veneziana="hospital_cruz")
    lajes(m, xf - .5, xf + .5, -2.7, -2.25)
    # tendas
    for x, y, a in ((.76, -1.8, (1.0, 1.5, 1.5, .6, .74)), (1.95, -1.98, (.95, 1.1, 1.3, .55, .62)), (1.95, -.64, (.95, .75, 1.3, .55, .56))):
        with m.em(x, y, 0):
            tenda(m, *a)
    with m.em(-2.25, -2.3, 0):
        m.caixa("horta", (0, 0, 0), (.7, .55, .12), .03)
        for i in range(6):
            m.folhas((-.24 + .24 * (i % 3), -.13 + .26 * (i // 3), .2), (.1, .1, .1), 14, .13, "folha")
    m.barril(.3, .35)
    m.arbusto(.05, -2.45, .18, flores=5)
    capim(m, 5.4, 150, lambda x, y: x < .1 and y > -2.2 or y > -.1)
    return m


PREDIOS = {"hospital-level-1": hospital_1, "hospital-level-2": hospital_2, "hospital-level-3": hospital_3}
ESCALA = {n: 1.05 for n in PREDIOS}
