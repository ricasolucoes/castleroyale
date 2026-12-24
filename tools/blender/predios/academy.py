"""Academia: corpo redondo em dois andares, cúpula de observatório em cobre, telescópio e esfera armilar."""
import math

from mathutils import Matrix, Vector

from castelo import Malha, capim, lajes

COR = {
    "academy_cobre": (.13, .40, .29),
    "academy_cobre_escuro": (.05, .19, .14),
    "academy_latao": (.80, .41, .055),
    "academy_latao_escuro": (.30, .13, .03),
    "academy_esmalte": (.84, .74, .55),
    "academy_lente": (.55, .78, .80),
}
TIPO = {"academy_cobre": "telha", "academy_latao_escuro": "metal"}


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
    for i in range(n):
        m.faces("academy_cobre", [p(r0, i, z0), p(r0, i + 1, z0), p(r1, i + 1, z1), p(r1, i, z1)], [(0, 1, 2, 3)], tom=m.r.uniform(.4, .75))
        m.viga("academy_cobre_escuro", p(r0, i, z0 + .02), p(r1, i, z1 + .02), .055)
    m.cil("academy_cobre_escuro", (0, 0, z0 - .08), r0, r0 + .02, .09, n * 2, False)


def cupula(m, R, z, n=24, linhas=7, fenda=True):
    """Cúpula de chapas; a fenda fica virada para +X. Sem fenda, leva lanternim e globo de latão."""
    p = lambda i, j, k=1.: (k * R * math.cos(j) * math.cos(i), k * R * math.cos(j) * math.sin(i), z + k * R * math.sin(j))
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        for j in range(linhas):
            b0, b1 = math.pi / 2 * j / linhas, math.pi / 2 * (j + 1) / linhas
            m.faces("academy_cobre", [p(a0, b0, 1.012), p(a1, b0, 1.012), p(a1, b1), p(a0, b1)], [(0, 1, 2, 3)], tom=m.r.uniform(.42, .72))
            if i % 2 == 0 and j < linhas - 1:
                m.viga("academy_cobre_escuro", p(a0, b0, 1.012), p(a0, b1, 1.012), .075)
    if not fenda:
        m.cil("bloco", (0, 0, z + R * .97), R * .24, R * .22, R * .16, 12)
        m.cil("academy_cobre_escuro", (0, 0, z + R * 1.13), R * .28, R * .06, R * .16, 12)
        m.bola("academy_latao", (0, 0, z + R * 1.4), R * .16, 14)
        return
    # fenda: faixa escura entre dois trilhos, do beiral até passar do topo
    L, k = .52, 16
    arco = lambda t, y, q: (q * math.sqrt(R * R - y * y) * math.cos(t), y, z + q * math.sqrt(R * R - y * y) * math.sin(t))
    ts = [math.radians(4 + 104 * i / k) for i in range(k + 1)]
    for t0, t1 in zip(ts, ts[1:]):
        for i in range(4):
            y0, y1 = -L + i * L / 2, -L + (i + 1) * L / 2
            m.faces("escuro", [arco(t0, y0, 1.05), arco(t0, y1, 1.05), arco(t1, y1, 1.05), arco(t1, y0, 1.05)], [(0, 1, 2, 3)])
        for s in (-1, 1):
            m.viga("bloco", arco(t0, s * L, 1.06), arco(t1, s * L, 1.06), .15, .7)
            # folhas da fenda, recolhidas para os lados
            m.faces("academy_cobre", [arco(t0, s * (L + .06), 1.06), arco(t0, s * (L + .42), 1.06), arco(t1, s * (L + .42), 1.06), arco(t1, s * (L + .06), 1.06)],
                    [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], tom=.85)
    m.viga("bloco", arco(ts[-1], -L, 1.06), arco(ts[-1], L, 1.06), .15, .7)


def telescopio(m, z, elev=44):
    """Luneta esmaltada com aros de latão, em três lances, para +X, com a boca larga para fora."""
    e = math.radians(elev)
    d = Vector((math.cos(e), 0, math.sin(e)))
    o = Vector((0, 0, z))
    for s0, s1, r in ((.9, 2.55, .37), (2.45, 3.45, .46), (3.35, 4.2, .55)):
        tubo(m, "academy_esmalte", o + d * s0, o + d * s1, r, r)
        for s in (s0, s1 - .12):
            tubo(m, "academy_latao", o + d * s, o + d * (s + .16), r + .06, r + .06)
    # berço: dois cavaletes nos trilhos da fenda, eixo, meia-cana e escora sob a boca
    q, R = .56, 1.92
    trilho = lambda graus, y: Vector((R * math.cos(math.radians(graus)), y, z - .1 + R * math.sin(math.radians(graus))))
    c = o + d * 2.62
    nn = Vector((-math.sin(e), 0, math.cos(e)))
    for s in (-1, 1):
        eixo = c + Vector((0, s * q, 0))
        for g in (14, 66):
            m.viga("academy_latao_escuro", trilho(g, s * q), eixo, .17)
            m.caixa("bloco", trilho(g, s * q) - Vector((0, 0, .1)), (.3, .26, .24), .03)
        m.bola("academy_latao", c + Vector((0, s * (q + .08), 0)), (.17, .09, .17), 14)
    m.viga("academy_latao_escuro", trilho(14, -q), trilho(14, q), .15)
    for i in range(12):
        a, b = math.pi * i / 12, math.pi * (i + 1) / 12
        P = [c + Vector((0, .5 * math.cos(t), 0)) - nn * .5 * math.sin(t) for t in (a, b)]
        m.viga("academy_latao_escuro", P[0], P[1], .2)
    m.viga("academy_latao_escuro", trilho(14, 0), o + d * 3.3 - nn * .5, .16)
    tubo(m, "academy_latao", o + d * 4.18, o + d * 4.32, .66, .66)
    tubo(m, "academy_lente", o + d * 4.3, o + d * 4.335, .47, .47)


def armilar(m, x, y, R=1.0):
    m.cil("bloco_escuro", (x, y, 0), .62, .58, .16, 8, fase=.5)
    m.cil("bloco", (x, y, .16), .44, .32, .5, 8, fase=.5)
    m.cil("bloco", (x, y, .66), .46, .46, .1, 8, fase=.5)
    z = .8 + R
    c = Vector((x, y, z))
    for q in range(4):
        a = math.pi / 2 * q
        m.viga("academy_latao_escuro", (x + .3 * math.cos(a), y + .3 * math.sin(a), .74), (x + .5 * math.cos(a), y + .5 * math.sin(a), z - R * .8), .07)
    # aros: o meridiano fica de frente para a câmera
    anel(m, "academy_latao", c, R, (.707, -.707, .25), .16)
    anel(m, "academy_latao", c, R * .97, (.25, .3, 1), .15)
    anel(m, "academy_latao", c, R * .9, (-.75, -.35, .75), .1)
    eixo = Vector((-.35, -.35, .87)).normalized()
    m.viga("academy_latao_escuro", c - eixo * R * 1.16, c + eixo * R * 1.16, .06)
    m.bola("academy_cobre", c, .36, 16, .8)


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
        m.faces("academy_cobre", f, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)])
        m.viga("academy_cobre_escuro", f[0], f[3], .09)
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


def academia_2():
    """Observatório redondo de dois andares: cúpula de cobre com fenda, telescópio e esfera armilar no jardim."""
    m = Malha(202)
    m.caixa("grama_chao", (0, 0, -.02), (5.9, 5.9, .06), .02)
    m.meio_fio(5.85, vao=(-1.2, .1), mat="bloco")
    cx, cy = -.55, .55
    lajes(m, -1.1, .02, -2.95, -1.4)
    lajes(m, .75, 2.6, -2.6, -.85)
    with m.em(cx, cy):
        m.cil("pedra_escura", (0, 0, 0), 2.38, 2.3, .3, 40)
        m.cil("bloco", (0, 0, .3), 2.32, 2.32, .09, 40)
        m.cil("pedra", (0, 0, .39), 2.08, 2.08, 1.15, 40)
        n = 16
        for i in range(n):
            with m.em(rot=360 * (i + .5) / n):
                m.caixa("bloco", (0, -2.12, .39), (.24, .22, 1.02), .03)
                m.caixa("bloco", (0, -2.12, 1.4), (.32, .3, .1), .02)
            if i in (0, 1, 2, 3, 4, 5, 14, 15) and i != 0:
                with m.em(rot=360 * i / n):
                    with m.em(0, -2.07, .68):
                        m.janela(.32, .6)
        m.cil("bloco", (0, 0, 1.5), 2.22, 2.28, .12, 40)
        saia(m, 2.42, 1.62, 1.72, 2.05, 24)
        # tambor
        m.cil("pedra", (0, 0, 1.9), 1.72, 1.72, .85, 40)
        for i in range(12):
            with m.em(rot=30 * i):
                with m.em(0, -1.71, 2.14):
                    m.janela(.24, .4, ponta=.03)
            with m.em(rot=30 * i + 15):
                m.caixa("bloco", (0, -1.74, 2.0), (.18, .16, .72), .025)
        m.cil("bloco", (0, 0, 2.68), 1.84, 1.98, .14, 40)
        m.cil("academy_cobre_escuro", (0, 0, 2.82), 1.95, 1.95, .1, 40)
        with m.em(rot=254):
            cupula(m, 1.88, 2.9)
            telescopio(m, 3.0)
        with m.em(0, -2.35, 0):
            portal(m)
    armilar(m, 2.0, -1.85, .8)
    m.arbusto(-2.35, -2.0, .32, flores=9)
    m.arbusto(-2.45, -1.2, .26, "folha_escura")
    m.arbusto(2.35, .35, .3, flores=8)
    m.cipreste(2.35, 1.4, 1.6, .27)
    m.cipreste(2.0, 2.3, 1.4, .25)
    m.arbusto(.35, -2.45, .22, flores=6)
    m.arbusto(2.5, -.5, .22, flores=6)
    capim(m, 5.5, 170, lambda x, y: math.hypot(x - cx, y - cy) < 2.4 or (x > .7 and y < -.8) or (-1.2 < x < .1 and y < 0))
    return m


def academia_1():
    """Observatório térreo: um só corpo baixo e redondo, cúpula pequena com luneta e esfera armilar no jardim."""
    m = Malha(201)
    m.caixa("grama_chao", (0, 0, -.02), (5.9, 5.9, .06), .02)
    m.meio_fio(5.85, vao=(-.95, .15), mat="bloco")
    cx, cy = -.4, .5
    lajes(m, -.85, .05, -2.95, -1.75)
    with m.em(cx, cy):
        m.cil("pedra_escura", (0, 0, 0), 1.88, 1.8, .24, 40)
        m.cil("bloco", (0, 0, .24), 1.82, 1.82, .08, 40)
        andar(m, 1.6, .32, .86, 12, (1, 2, 3, 4, 11), (.28, .44), .2, .2)
        m.cil("academy_cobre_escuro", (0, 0, 1.3), 1.78, 1.7, .09, 40)
        with m.em(0, 0, 1.38, 254, .8):
            cupula(m, 1.88, 0)
            telescopio(m, .1)
        with m.em(0, -1.8, 0, 0, .7):
            portal(m)
    armilar(m, 1.85, -1.7, .55)
    m.arbusto(-2.3, -1.9, .3, flores=8)
    m.arbusto(-2.35, -.9, .24, "folha_escura")
    m.arbusto(2.3, .1, .3, flores=8)
    m.arbusto(.5, -2.4, .22, flores=6)
    m.cipreste(2.2, 1.5, 1.1, .24)
    capim(m, 5.5, 200, lambda x, y: math.hypot(x - cx, y - cy) < 1.95 or (-1.0 < x < .2 and y < 0) or math.hypot(x - 1.85, y + 1.7) < .6)
    return m


def academia_3():
    """Observatório alto: três andares redondos, cúpula grande com luneta, ala lateral com cúpula menor e esfera armilar."""
    m = Malha(203)
    m.caixa("grama_chao", (0, 0, -.02), (5.9, 5.9, .06), .02)
    m.meio_fio(5.85, vao=(-1.1, .2), mat="bloco")
    cx, cy = -.45, .45
    lajes(m, -1.0, .1, -2.95, -1.5)
    lajes(m, .7, 2.65, -2.65, -.8)
    # ala lateral: torreão redondo com cúpula lisa
    with m.em(1.78, .95):
        m.cil("pedra_escura", (0, 0, 0), 1.0, .96, .3, 32)
        m.cil("bloco", (0, 0, .3), .98, .98, .09, 32)
        andar(m, .84, .39, 1.75, 8, (0, 1, 2, 3), (.3, .85), .4, .2)
        m.cil("academy_cobre_escuro", (0, 0, 2.26), 1.03, .98, .1, 32)
        cupula(m, .95, 2.34, 16, 5, fenda=False)
    with m.em(cx, cy):
        m.cil("pedra_escura", (0, 0, 0), 2.42, 2.34, .3, 40)
        m.cil("bloco", (0, 0, .3), 2.36, 2.36, .09, 40)
        andar(m, 2.12, .39, 1.12, 16, (1, 2, 3, 4, 5, 14, 15))
        saia(m, 2.46, 1.62, 1.86, 2.0, 24)
        andar(m, 1.8, 1.9, 1.3, 12, range(12), (.32, .74), .36, .2)
        m.cil("academy_cobre_escuro", (0, 0, 3.3), 2.1, 1.84, .16, 40)
        andar(m, 1.74, 3.42, .52, 12, (), pil=.18)
        for i in range(12):                              # óculos do último andar
            with m.em(rot=30 * i):
                tubo(m, "bloco", (0, -1.7, 3.68), (0, -1.79, 3.68), .19, .19)
                tubo(m, "escuro", (0, -1.7, 3.68), (0, -1.8, 3.68), .12, .12)
        m.cil("academy_cobre_escuro", (0, 0, 4.06), 2.0, 2.0, .1, 40)
        with m.em(0, 0, 4.14, 254, 1.03):
            cupula(m, 1.88, 0)
            telescopio(m, .1)
        with m.em(0, -2.39, 0):
            portal(m)
    armilar(m, 1.95, -1.85, .85)
    m.arbusto(-2.4, -2.1, .32, flores=9)
    m.arbusto(-2.5, -1.4, .24, "folha_escura")
    m.arbusto(.3, -2.5, .22, flores=6)
    m.cipreste(2.45, 2.35, 1.5, .25)
    m.arbusto(2.6, -.45, .22, flores=6)
    capim(m, 5.5, 150, lambda x, y: math.hypot(x - cx, y - cy) < 2.5 or (x > .65 and y < -.75) or (-1.2 < x < .2 and y < 0) or math.hypot(x - 1.78, y - .95) < 1.05)
    return m


PREDIOS = {"academy-level-1": academia_1, "academy-level-2": academia_2, "academy-level-3": academia_3}
ESCALA = {"academy-level-1": 1.03, "academy-level-2": 1.03, "academy-level-3": 1.03}
