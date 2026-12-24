"""Arte 3D pré-renderizada do Castle Royale (piloto).

Um script, uma câmera, uma luz, uma escala e uma paleta para todos os prédios
e para o chão. Uso no README.md desta pasta.

Escala: 10 unidades = largura de um lote na tela (1/4 da largura da cidade).
Eixos locais de um prédio: frente = -Y (face esquerda na tela, iluminada),
lateral = +X (face direita na tela), chão em z = 0.

Módulos: cada predios/*.py faz `from castelo import Malha, ...` e define
    PREDIOS = {"quarry-level-1": funcao}   a função devolve Malha; a docstring vira a descrição
    ESCALA  = {"quarry-level-1": 1.05}     opcional
    COR     = {"ped_rocha": (.6, .5, .4)}  opcional, com prefixo próprio
    TIPO    = {"ped_rocha": "pedra"}       opcional: acabamento da cor nova
Acabamentos de TIPO: pedra (alvenaria com juntas), bloco, telha, madeira, tabua,
palha, reboco, folha, pano, metal, terra, grama, agua, vidro, luz. Sem TIPO, a cor
sai lisa, com variação de tom por peça. Módulo com erro é ignorado com aviso, e só
impede os prédios dele.
"""
import argparse, datetime, glob, hashlib, importlib.util, json, math, os, random, sys, time, traceback, types
from contextlib import contextmanager

import bpy
import numpy as np
from mathutils import Matrix, Vector

# ------------------------------------------------------------------ constantes
CELULA = 10.0            # unidades por lote na tela
SEN_ELEV = 0.6           # seno da elevação da câmera (36,87 graus)
COS_ELEV = 0.8
BASE = 3.5               # altura, na tela, do centro do lote acima da borda de baixo da célula
LADO_LOTE = 6.35         # lado do lote no chão
SOL = Vector((-0.62, -0.34, 0.86)).normalized()   # direção de onde vem o sol
CHAO_PT = (412, 720)     # chão da cidade em pontos
COLUNAS, LINHAS = 4, 5
PASSO_LINHA = CELULA * 118 / 103   # célula + 15 pt livres para o rótulo sob o lote
LOTES = 18                # o resto da última linha vira pomar

COR = {                  # paleta única (linear aproximada, fator de base)
    "pedra": ((.70, .59, .44), (.53, .43, .305), (.23, .18, .13)),
    "pedra_escura": ((.33, .31, .29), (.24, .225, .21), (.12, .11, .10)),
    "bloco": (.74, .64, .49),
    "bloco_escuro": (.31, .295, .27),
    "ardosia": (.022, .088, .26),
    "madeira": (.22, .105, .045),
    "madeira_clara": (.40, .22, .10),
    "tabua": (.30, .155, .07),
    "reboco": (.78, .66, .47),
    "palha": (.72, .45, .11),
    "colmo": (.47, .325, .135),
    "azul": (.02, .075, .36),
    "ouro": (.90, .56, .13),
    "folha": (.075, .17, .03),
    "folha_escura": (.03, .095, .035),
    "terra": (.215, .145, .07),
    "horta": (.13, .07, .035),
    "grama": (.105, .155, .035),
    "patio": (.25, .32, .085),
    "ferro": (.07, .07, .08),
    "luz": (1.0, .52, .14),
    "vidro": (.54, .30, .065),
    "escuro": (.02, .015, .012),
    "calca": (.20, .185, .165),
    "flor": (.85, .80, .70),
    "verde_tinta": (.075, .16, .085),
    "flor_azul": (.13, .20, .62),
    "legume": (.70, .22, .04),
}
TIPO = {"patio": "grama"}   # cor nova -> acabamento; preenchido pelos módulos de predios/


def cume_de(telha):
    return "bloco_ardosia" if telha == "ardosia" else telha


# ------------------------------------------------------------------ malha
class Malha:
    """Acumula faces por material; cada face leva UV em unidades e um tom aleatório."""

    def __init__(self, semente=1):
        self.g = {}
        self.M = Matrix.Identity(4)
        self.r = random.Random(semente)

    @contextmanager
    def em(self, x=0, y=0, z=0, rot=0, esc=1):
        antes = self.M
        self.M = antes @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rot), 4, "Z") @ Matrix.Scale(esc, 4)
        yield self
        self.M = antes

    def faces(self, mat, verts, faces, uv=None, tom=None):
        v0, fs, uvs, tons = self.g.setdefault(mat, ([], [], [], []))
        base = len(v0)
        vs = [Vector(v) for v in verts]
        v0.extend(tuple(self.M @ v) for v in vs)
        t = self.r.random() if tom is None else tom
        for k, f in enumerate(faces):
            fs.append(tuple(base + i for i in f))
            tons.append(t)
            if uv is not None:
                uvs.extend(uv[k])
                continue
            p = [vs[i] for i in f]
            n = (p[1] - p[0]).cross(p[2] - p[0])
            if len(p) > 3 and n.length < 1e-9:
                n = (p[2] - p[0]).cross(p[3] - p[0])
            n = n.normalized() if n.length > 1e-9 else Vector((0, 0, 1))
            if abs(n.z) > .75:
                uvs.extend((q.x, q.y) for q in p)
            else:
                tx = Vector((-n.y, n.x, 0)).normalized()
                uvs.extend((q.dot(tx), q.z) for q in p)

    def caixa(self, mat, c, s, ch=.025, tom=None, torto=0):
        """Caixa com arestas chanfradas de verdade. c = centro da base."""
        hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
        ch = min(ch, hx * .6, hy * .6, hz * .6)
        V, idx = [], {}
        rot = Matrix.Rotation(self.r.uniform(-torto, torto), 3, "Z") if torto else None
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    for a in range(3):
                        p = Vector((sx * (hx - (a != 0) * ch), sy * (hy - (a != 1) * ch), sz * (hz - (a != 2) * ch)))
                        idx[sx, sy, sz, a] = len(V)
                        if rot:
                            p = rot @ p
                        V.append(p + Vector((c[0], c[1], c[2] + hz)))
        F = []
        cen = Vector((c[0], c[1], c[2] + hz))

        def ad(f):
            p = [V[i] for i in f]
            n = (p[1] - p[0]).cross(p[2] - p[0])
            m = sum(p, Vector()) / len(p) - cen
            F.append(tuple(f) if n.dot(m) > 0 else tuple(reversed(f)))
        for a in range(3):
            o = [i for i in range(3) if i != a]
            for s1 in (-1, 1):
                q = []
                for u, w in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    k = [0, 0, 0]
                    k[a], k[o[0]], k[o[1]] = s1, u, w
                    q.append(idx[k[0], k[1], k[2], a])
                ad(q)
            for s1 in (-1, 1):
                for s2 in (-1, 1):
                    k = [0, 0, 0]
                    k[o[0]], k[o[1]] = s1, s2
                    k[a] = -1
                    A = tuple(k)
                    k[a] = 1
                    Bk = tuple(k)
                    ad([idx[(*A, o[0])], idx[(*Bk, o[0])], idx[(*Bk, o[1])], idx[(*A, o[1])]])
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    ad([idx[sx, sy, sz, a] for a in range(3)])
        self.faces(mat, V, F, tom=tom)

    def viga(self, mat, a, b, e=.1, tom=None):
        """Barra quadrada entre dois pontos."""
        a, b = Vector(a), Vector(b)
        d = b - a
        L = d.length
        antes = self.M
        q = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        self.M = antes @ Matrix.Translation(a) @ q
        self.caixa(mat, (0, 0, 0), (e, e, L), .015, tom)
        self.M = antes

    def cil(self, mat, c, r1, r2, h, n=24, topo=True, tom=None, fase=0):
        V, F, U = [], [], []
        for i in range(n):
            a = 2 * math.pi * (i + fase) / n
            V += [(c[0] + r1 * math.cos(a), c[1] + r1 * math.sin(a), c[2]),
                  (c[0] + r2 * math.cos(a), c[1] + r2 * math.sin(a), c[2] + h)]
        rm = max(r1, r2)
        for i in range(n):
            j = (i + 1) % n
            F.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
            u0, u1 = 2 * math.pi * rm * i / n, 2 * math.pi * rm * (i + 1) / n
            U.append([(u0, c[2]), (u1, c[2]), (u1, c[2] + h), (u0, c[2] + h)])
        if topo and r2 > .001:
            f = tuple(2 * i + 1 for i in range(n))
            F.append(f)
            U.append([(V[i][0], V[i][1]) for i in f])
        self.faces(mat, V, F, U, tom)

    def bola(self, mat, c, r, n=10, tom=None):
        r = (r, r, r) if not isinstance(r, tuple) else r
        V, F = [], []
        for i in range(n // 2 + 1):
            t = math.pi * i / (n // 2)
            for j in range(n):
                a = 2 * math.pi * j / n
                V.append((c[0] + r[0] * math.sin(t) * math.cos(a), c[1] + r[1] * math.sin(t) * math.sin(a), c[2] + r[2] * math.cos(t)))
        for i in range(n // 2):
            for j in range(n):
                k = (j + 1) % n
                F.append((i * n + j, (i + 1) * n + j, (i + 1) * n + k, i * n + k))
        self.faces(mat, V, F, tom=tom)

    def prisma(self, mat, pts, y0, y1, tom=None):
        """Polígono no plano XZ (anti-horário visto de -Y) extrudado de y0 (frente) a y1."""
        n = len(pts)
        V = [(p[0], y0, p[1]) for p in pts] + [(p[0], y1, p[1]) for p in pts]
        F = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
        F += [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
        self.faces(mat, V, F, tom=tom)

    # -------------------------------------------------------------- telhado
    def telhas(self, mat, p0, p1, p2, p3, tw=.2, th=.26, esp=.045, forro="madeira", solto=.012):
        """Fiadas de telhas individuais sobre o quadrilátero beiral p0-p1, cumeeira p3-p2."""
        p0, p1, p2, p3 = map(Vector, (p0, p1, p2, p3))
        ref = p3 if (p3 - p0).length > 1e-6 else p2
        n = (p1 - p0).cross(((p2 + p3) / 2) - p0).normalized()
        self.faces(forro, [p0 - n * .05, p1 - n * .05, p2 - n * .05, p3 - n * .05,
                           p0, p1, p2, p3],
                   [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7)])
        alt = (((p2 + p3) - (p0 + p1)) / 2).length
        nl = max(2, round(alt / th))
        for i in range(nl):
            t0, t1 = i / nl, min(1, (i + 1.25) / nl)
            a0, b0 = p0.lerp(p3, t0), p1.lerp(p2, t0)
            a1, b1 = p0.lerp(p3, t1), p1.lerp(p2, t1)
            w = (b0 - a0).length
            m = max(1, round(w / tw))
            cortes = [0] + [(k + (.5 if i % 2 else 0)) / m for k in range(0 if i % 2 else 1, m)] + [1]
            for u, v in zip(cortes, cortes[1:]):
                if v - u < 1e-4:
                    continue
                f = .012 / max(w, .05)
                u2, v2 = u + f, v - f
                j = self.r.uniform(-solto, solto)
                e = esp * self.r.uniform(.8, 1.25)
                q = [a0.lerp(b0, u2), a0.lerp(b0, v2), a1.lerp(b1, v2), a1.lerp(b1, u2)]
                d = (q[0] - q[3]).normalized() * j if (q[0] - q[3]).length > 1e-5 else Vector()
                q[0] = q[0] + d
                q[1] = q[1] + d
                V = [q[0] + n * .02, q[1] + n * .02, q[2], q[3],
                     q[0] + n * (.02 + e), q[1] + n * (.02 + e), q[2] + n * .012, q[3] + n * .012]
                self.faces(mat, V, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7)])

    def colmo(self, p0, p1, p2, p3, esp=.2, mat="colmo", dens=150):
        """Água de colmo: manta grossa, três camadas de feixes desencontrados e beiral desfiado."""
        p0, p1, p2, p3 = map(Vector, (p0, p1, p2, p3))
        R = self.r
        n = (p1 - p0).cross(p3 - p0).normalized()
        larg, alt = (p1 - p0).length, (p3 - p0).length
        ex, ey = (p1 - p0) / larg, (p3 - p0) / alt
        P = lambda x, y, z: p0 + ex * x + ey * y + n * z
        self.faces("madeira", [P(0, 0, -.05), P(larg, 0, -.05), P(larg, alt, -.05), P(0, alt, -.05)], [(3, 2, 1, 0)])
        ncam = max(2, round(alt / .62))
        for c in range(ncam):                 # cada camada desce sobre a de baixo e engrossa na ponta
            y0, y1 = alt * c / ncam - .06, alt * (c + 1) / ncam + (.04 if c < ncam - 1 else 0)
            m = max(4, round(larg / .16))
            ondas = [R.uniform(-.035, .035) for _ in range(m + 1)]
            V, F = [], []
            for i in range(m + 1):
                x, o, h = larg * i / m, ondas[i], R.uniform(-.015, .015)
                V += [P(x, y0 + o + .03, 0), P(x, y0 + o, esp * .55 + h), P(x, y0 + o + .07, esp + h), P(x, y1, esp * .62)]
            for i in range(m):
                a, b = 4 * i, 4 * i + 4
                F += [(a + k, b + k, b + k + 1, a + k + 1) for k in range(3)]
            F += [(3, 2, 1, 0), (4 * m, 4 * m + 1, 4 * m + 2, 4 * m + 3)]
            self.faces(mat, V, F, tom=R.uniform(.3, .5))
            for k in range(int(larg * (y1 - y0) * dens)):
                ponta = k % 4 == 0             # um quarto dos fios desfia a borda da camada
                y = y0 + (R.uniform(-.09, .06) if ponta else R.uniform(0, y1 - y0) * .85)
                L = R.uniform(.22, .5)
                x = R.uniform(.01, larg - .01)
                g, e = R.gauss(0, .10), R.uniform(.010, .021)
                f = min(1, max(0, (y - y0) / (y1 - y0)))
                z = esp * (1 - .38 * f) + R.uniform(.0, .022)
                z2 = esp * (1 - .38 * min(1, f + L / (y1 - y0))) + .004
                if ponta:
                    z = esp * R.uniform(.35, 1.02)
                x2 = min(larg, max(0, x + g * L))
                self.faces(mat, [P(x - e, y, z), P(x + e, y, z), P(x2 + e, y + L, max(z2, z - .05)), P(x2 - e, y + L, max(z2, z - .05)), P(x, y + L * .4, z + e)],
                           [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], tom=min(1, max(0, R.gauss(.5, .27))))

    def cume_colmo(self, a, b, r=.2, mat="colmo", queda=.46, incl=1.0):
        """Rolo de palha dobrado sobre a cumeeira (ao longo de X), preso por varas cruzadas. incl = altura/meia largura do telhado."""
        a, b = Vector(a), Vector(b)
        L, R = (b - a).length, self.r
        cs = 1 / math.sqrt(1 + incl * incl)
        with self.em(a.x, a.y, a.z):
            perfil = [(-queda * cs, -queda * cs * incl + r * .55), (-r * .5, r * .62), (0, r), (r * .5, r * .62), (queda * cs, -queda * cs * incl + r * .55)]
            m = max(4, round(L / .15))
            V, F = [], []
            for i in range(m + 1):
                j, w = R.uniform(-.03, .03), R.uniform(-.012, .012)
                for k, (y, z) in enumerate(perfil):
                    q = 1 + (j / queda if k in (0, 4) else 0)
                    V.append((L * i / m, y * q, z * (q if k in (0, 4) else 1) + w))
            for i in range(m):
                F += [(5 * i + k, 5 * i + 5 + k, 5 * i + 6 + k, 5 * i + 1 + k) for k in range(4)]
            F += [(4, 3, 2, 1, 0), tuple(5 * m + k for k in range(5))]
            self.faces(mat, V, F, tom=.62)
            for s in (-1, 1):
                pt = lambda x, d, e=.02: (x, s * (r * .4 + d * cs), r * .74 - d * cs * incl + e)
                for _ in range(int(L * 95)):
                    x, d, l, e = R.uniform(.01, L - .01), R.uniform(-.02, queda * .55), R.uniform(.16, .3), R.uniform(.010, .019)
                    A, B, x2 = pt(x, d), pt(x, d + l, .012), x + R.gauss(0, .025)
                    f = [(0, 1, 2, 3)] if s < 0 else [(3, 2, 1, 0)]
                    self.faces(mat, [(x2 - e, *B[1:]), (x2 + e, *B[1:]), (x + e, *A[1:]), (x - e, *A[1:])], f, tom=min(1, max(0, R.gauss(.62, .22))))
                k = max(2, round(L / .5))
                for d in (.06, queda * .72):
                    self.viga("madeira_clara", pt(0, d, .03), pt(L, d, .03), .035)
                for i in range(k):             # varas em X
                    x0, x1 = L * i / k, L * (i + 1) / k
                    self.viga("madeira_clara", pt(x0, .06, .035), pt(x1, queda * .72, .035), .028)
                    self.viga("madeira_clara", pt(x1, .06, .035), pt(x0, queda * .72, .035), .028)

    def cumeeira(self, a, b, mat="bloco_ardosia", e=.13):
        a, b = Vector(a), Vector(b)
        n = max(1, round((b - a).length / .32))
        for i in range(n):
            self.viga(mat, a.lerp(b, i / n + .01), a.lerp(b, (i + 1) / n - .01), e * self.r.uniform(.93, 1.07))

    def casa(self, w, d, h, rh, parede="pedra", telha="ardosia", o=.22, g=.18, oitao=None, tw=.2, th=.26, z=0, viga="madeira", esp=.045, cume=None):
        """Corpo retangular com telhado de duas águas; cumeeira ao longo de X. cume = cor da cumeeira."""
        self.caixa(parede, (0, 0, z), (w, d, h), .03)
        k = rh / (d / 2)
        ze, zc = z + h - o * k + .04, z + h + rh + .04
        colmo = telha in ("palha", "colmo") or TIPO.get(telha) == "palha"
        palha = "colmo" if telha == "palha" else telha
        for s in (0, 180):
            with self.em(rot=s):
                if colmo:
                    self.colmo((-w / 2 - g, -d / 2 - o, ze), (w / 2 + g, -d / 2 - o, ze), (w / 2 + g, 0, zc), (-w / 2 - g, 0, zc), mat=palha)
                    continue
                self.telhas(telha, (-w / 2 - g, -d / 2 - o, ze), (w / 2 + g, -d / 2 - o, ze),
                            (w / 2 + g, 0, zc), (-w / 2 - g, 0, zc), tw, th, esp)
        for s in (-90, 90):
            with self.em(rot=s):
                self.prisma(oitao or parede, [(-d / 2, z + h - .01), (d / 2, z + h - .01), (0, z + h + rh)], -w / 2, -w / 2 + .12)
                y = -w / 2 - g - .02
                for q in (-1, 1):
                    self.viga(viga, (q * (d / 2 + o + .02), y, ze - .03), (0, y, zc + .03), .13)
        if colmo:
            self.cume_colmo((-w / 2 - g - .05, 0, zc + .1), (w / 2 + g + .05, 0, zc + .1), mat=palha, incl=k)
        else:
            self.cumeeira((-w / 2 - g - .06, 0, zc + .05), (w / 2 + g + .06, 0, zc + .05), cume or cume_de(telha))

    def agulha(self, r, h, z, n=12, telha="ardosia", bandeira=True, fase=0, tw=.17, th=.21, cume=None):
        """Telhado cônico com saia e remate dourado."""
        def pt(rr, i, zz):
            a = 2 * math.pi * (i + fase) / n
            return (rr * math.cos(a), rr * math.sin(a), zz)
        z1, r1 = z + h * .17, r * .70
        for i in range(n):
            self.telhas(telha, pt(r, i, z), pt(r, i + 1, z), pt(r1, i + 1, z1), pt(r1, i, z1), tw, th)
            self.telhas(telha, pt(r1, i, z1), pt(r1, i + 1, z1), (0, 0, z + h), (0, 0, z + h), tw, th)
            if n <= 8:
                self.viga(cume or cume_de(telha), pt(r1 * 1.02, i, z1), (0, 0, z + h), .06)
                self.viga(cume or cume_de(telha), pt(r * 1.01, i, z), pt(r1 * 1.02, i, z1), .06)
        self.cil("ouro", (0, 0, z + h - .16), .10, .035, .2, 10)
        self.bola("ouro", (0, 0, z + h + .09), .085)
        self.cil("ouro", (0, 0, z + h + .12), .035, .006, .32, 8)
        if bandeira:
            with self.em(z=z + h + .3):
                self.flamula()

    def flamula(self, alt=.62, comp=.85, larg=.36, pano="azul"):
        self.cil("ouro", (0, 0, 0), .025, .02, alt, 6)
        self.bola("ouro", (0, 0, alt + .03), .05, 8)
        V, F, n = [], [], 9
        for i in range(n + 1):
            u = i / n
            y = .09 * math.sin(u * 7) * u
            m = larg / 2 * (1 - .75 * u)
            # a flâmula corre na direção +X da tela
            x = .02 + u * comp
            for s in (-1, 1):
                V.append((x * .707 - y * .707, x * .707 + y * .707, alt - larg / 2 - .05 * u + s * m))
        for i in range(n):
            F.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
        self.faces(pano, V, F, tom=.6)

    # -------------------------------------------------------------- alvenaria
    def ameias(self, a, b, z, t=.34, alt=.3, larg=.32, mat="bloco"):
        a, b = Vector((*a, 0)), Vector((*b, 0))
        d = b - a
        L = d.length
        n = max(1, round(L / (larg * 1.75)))
        with self.em(a.x, a.y, 0, math.degrees(math.atan2(d.y, d.x))):
            for i in range(n):
                x = (i + .5) * L / n
                self.caixa(mat, (x, 0, z), (larg, t, alt), .03)
                self.caixa(mat, (x, 0, z + alt), (larg + .07, t + .07, .07), .025)

    def muro(self, a, b, h, t=.5, contrafortes=0, ameia=True):
        a, b = Vector((*a, 0)), Vector((*b, 0))
        d = b - a
        L = d.length
        with self.em(a.x, a.y, 0, math.degrees(math.atan2(d.y, d.x))):
            self.caixa("pedra", (L / 2, 0, 0), (L, t, h), .02)
            self.caixa("pedra_escura", (L / 2, -.03, 0), (L, t + .12, .42), .05)
            n = max(2, round(L / .3))
            for i in range(n):          # mísulas sob o parapeito
                self.caixa("bloco", ((i + .5) * L / n, -t / 2 - .05, h - .2), (.13, .16, .18), .03)
            self.caixa("bloco", (L / 2, -.06, h), (L, t + .18, .1), .03)
            if ameia:
                self.caixa("pedra", (L / 2, -t / 2 - .02, h + .1), (L, .2, .16), .02)
                self.ameias((0, -t / 2 - .02), (L, -t / 2 - .02), h + .26, .22, .25, .27)
            for i in range(contrafortes):
                x = (i + 1) * L / (contrafortes + 1)
                self.caixa("bloco", (x, -t / 2 - .1, 0), (.3, .34, h * .5), .04)
                self.prisma_lado(x, .3, -t / 2 - .27, -t / 2, h * .5, h * .5 + .32)

    def prisma_lado(self, x, w, y0, y1, z0, z1, mat="bloco"):
        self.faces(mat, [(x - w / 2, y0, z0), (x + w / 2, y0, z0), (x + w / 2, y1, z1), (x - w / 2, y1, z1), (x - w / 2, y1, z0), (x + w / 2, y1, z0)],
                   [(0, 1, 2, 3), (0, 3, 4), (1, 5, 2)])

    def torre_q(self, w, h, ameia=True, base=.55):
        """Torre quadrada: base em talude, cunhais, cordão, mísulas e ameias."""
        self.caixa("pedra", (0, 0, 0), (w, w, h), .03)
        self.caixa("pedra_escura", (0, 0, 0), (w + .2, w + .2, base * .7), .06)
        self.caixa("bloco_escuro", (0, 0, base * .7), (w + .12, w + .12, .1), .04)
        n = int((h - base) / .24)
        for i in range(n):               # cunhais alternados
            e = .3 if i % 2 else .2
            f = .2 if i % 2 else .3
            for sx in (-1, 1):
                for sy in (-1, 1):
                    if (sx, sy) == (-1, 1):
                        continue
                    self.caixa("bloco", (sx * (w / 2 - e / 2 + .025), sy * (w / 2 - f / 2 + .025), base + i * .24), (e, f, .225), .022)
        if ameia:
            k = max(3, round(w / .28))
            for s in range(4):
                with self.em(rot=90 * s):
                    for i in range(k):
                        self.caixa("bloco", (-w / 2 + (i + .5) * w / k, -w / 2 - .07, h - .22), (.13, .18, .22), .03)
            self.caixa("bloco", (0, 0, h), (w + .32, w + .32, .11), .03)
            self.caixa("pedra", (0, 0, h + .11), (w + .26, w + .26, .14), .02)
            self.caixa("calca", (0, 0, h + .2), (w - .1, w - .1, .07), .02)
            W = w / 2 + .03
            for p, q in (((-W, -W), (W, -W)), ((W, -W), (W, W)), ((W, W), (-W, W)), ((-W, W), (-W, -W))):
                self.ameias(p, q, h + .25, .2, .27, .27)

    def torre_r(self, r, h, ameia=True, talude=.6, topo_r=None):
        self.cil("pedra", (0, 0, 0), r, r, h, 28)
        self.cil("pedra_escura", (0, 0, 0), r + .17, r + .05, talude, 28)
        self.cil("bloco_escuro", (0, 0, talude), r + .08, r + .08, .1, 28)
        self.cil("bloco", (0, 0, h * .62), r + .05, r + .05, .09, 28)
        if ameia:
            R = topo_r or r + .17
            n = max(8, round(2 * math.pi * R / .3))
            for i in range(n):
                with self.em(rot=360 * i / n):
                    self.caixa("bloco", (r + .05, 0, h - .22), (.2, .13, .22), .03)
            self.cil("bloco", (0, 0, h), R + .03, R + .03, .11, 28)
            self.cil("pedra", (0, 0, h + .11), R, R, .14, 28)
            m = max(6, round(2 * math.pi * R / .47))
            for i in range(m):
                with self.em(rot=360 * (i + .5) / m):
                    self.caixa("bloco", (R - .09, 0, h + .25), (.2, .27, .27), .03)
                    self.caixa("bloco", (R - .09, 0, h + .52), (.26, .33, .06), .02)

    # -------------------------------------------------------------- vãos (face -Y em y=0)
    def arco(self, w, h, n=7, ponta=.0):
        pts = [(-w / 2, 0), (w / 2, 0)]
        for i in range(n + 1):
            a = math.pi * i / n
            pts.append((w / 2 * math.cos(a), h - w / 2 + (w / 2 + ponta) * math.sin(a)))
        return pts

    def moldura(self, w, h, f=.09, prof=.09, mat="bloco", ponta=0):
        P, Q = self.arco(w, h, 7, ponta)[1:], self.arco(w + 2 * f, h + f, 7, ponta)[1:]
        P, Q = P + [(-w / 2, 0)], Q + [(-w / 2 - f, 0)]
        segs = []
        for i in range(len(P) - 1):
            k = max(1, round(math.dist(P[i], P[i + 1]) / .2)) if i in (0, len(P) - 2) else 1
            for j in range(k):
                l = lambda A: tuple(A[i][c] + (A[i + 1][c] - A[i][c]) * j / k for c in (0, 1))
                m = lambda A: tuple(A[i][c] + (A[i + 1][c] - A[i][c]) * (j + 1) / k for c in (0, 1))
                segs.append((l(P), l(Q), m(Q), m(P)))
        for s in segs:
            self.prisma(mat, s, -prof * self.r.uniform(.85, 1.15), .02)

    def janela(self, w=.26, h=.55, acesa=False, ponta=.08):
        """Vidro âmbar moderado; acesa=True, bem mais forte, só como sinal de atividade."""
        self.prisma("luz" if acesa else "vidro", self.arco(w, h, 7, ponta), -.012, .02)
        self.moldura(w, h, .075, .08, "bloco", ponta)
        grande = w > .6                  # vitral: malha de chumbo mais fechada
        for x in ((-.25, 0, .25) if grande else (0,)):
            self.caixa("ferro", (x * w, -.025, 0), (.025, .03, h - (w * .07 if x else 0)), .005)
        for z in ((.16, .33, .48, .62, .77) if grande else (.33, .62)):
            self.caixa("ferro", (0, -.025, h * z), (w, .03, .02), .005)
        self.caixa("bloco", (0, -.06, -.09), (w + .26, .2, .09), .025)

    def seteira(self, h=.42):
        self.prisma("escuro", [(-.035, 0), (.035, 0), (.035, h), (-.035, h)], -.02, .02)
        for s in (-1, 1):
            self.caixa("bloco", (s * .085, -.02, -.03), (.09, .06, h + .06), .02)

    def janela_q(self, w=.34, h=.38, floreira=False, veneziana="azul_tinta", acesa=False):
        """Janela de madeira com veneziana."""
        self.prisma("luz" if acesa else "vidro", [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], -.012, .02)
        for x in (-w / 2, 0, w / 2):
            self.caixa("madeira", (x, -.03, -.02), (.055 if x else .03, .07, h + .04), .01)
        for z in (-.05, h * .5, h):
            self.caixa("madeira", (0, -.035, z), (w + .12, .08, .055 if z != h * .5 else .025), .01)
        for s in (-1, 1):
            self.caixa(veneziana, (s * (w / 2 + .13), -.035, 0), (.17, .04, h), .012)
        if floreira:
            self.caixa("madeira_clara", (0, -.12, -.17), (w + .1, .17, .12), .02)
            self.folhas((0, -.12, -.03), (w / 2, .09, .08), 26, .07, "folha")
            for i in range(7):
                self.bola(self.r.choice(["flor", "flor_azul"]), (self.r.uniform(-w / 2, w / 2), -.17 + self.r.uniform(-.03, .05), self.r.uniform(0, .07)), .032, 6)

    def porta(self, w=.6, h=.95):
        self.prisma("tabua", self.arco(w, h), -.03, .02)
        self.moldura(w, h, .14, .16)
        for z in (.2, .55):
            self.caixa("ferro", (0, -.045, h * z), (w, .03, .05), .01)
        self.bola("ouro", (w * .28, -.07, h * .42), .035, 6)

    def portao(self, w=.95, h=1.35):
        self.prisma("escuro", self.arco(w, h), -.012, .02)
        for s in (-1, 1):               # folhas de madeira entreabertas
            self.caixa("tabua", (s * (w / 2 - .11), -.05, 0), (.2, .06, h - w / 2), .015)
        n = 5
        for i in range(n):              # rastrilho
            self.caixa("ferro", (-w / 2 + (i + .5) * w / n, -.04, h * .5), (.035, .035, h * .4), .005)
        for z in (.6, .75):
            self.caixa("ferro", (0, -.04, h * z), (w * .95, .03, .03), .005)
        self.moldura(w, h, .2, .2)
        self.caixa("ouro", (0, -.24, h + .02), (.16, .06, .2), .03)

    def estandarte(self, w=.42, h=1.15, z=0, cor="azul", borda="ouro_pano"):
        """Pano com borda e losango dourados, preso a uma vara."""
        w *= 1.5
        self.viga("madeira", (-w / 2 - .09, -.13, z), (w / 2 + .09, -.13, z), .05)
        for s in (-1, 1):
            self.bola("ouro", (s * (w / 2 + .1), -.13, z), .05, 8)
        nx, nz = 8, 10

        def p(u, v, extra=0):
            cauda = 1 - .2 * abs(2 * u - 1)
            return (-w / 2 + u * w, -.13 - .03 * math.sin(u * 9 + v * 2.5) - .04 * v - extra, z - v * h * cauda)

        def pano(u0, u1, v0, v1, mat, ex, kx, kz):
            V = [p(u0 + (u1 - u0) * i / kx, v0 + (v1 - v0) * j / kz, ex) for j in range(kz + 1) for i in range(kx + 1)]
            F = [(j * (kx + 1) + i, (j + 1) * (kx + 1) + i, (j + 1) * (kx + 1) + i + 1, j * (kx + 1) + i + 1) for j in range(kz) for i in range(kx)]
            self.faces(mat, V, F, tom=.5)
        pano(0, 1, 0, 1, cor, 0, nx, nz)
        b = .055 / w
        pano(0, b * 1.6, 0, 1, borda, .012, 1, nz)
        pano(1 - b * 1.6, 1, 0, 1, borda, .012, 1, nz)
        pano(0, 1, 0, .05, borda, .012, nx, 1)
        pano(0, 1, .93, 1, borda, .012, nx, 1)
        # losango cheio: a flor-de-lis fina sumia abaixo de 206 px
        e, cz, y = w * .30, z - h * .46, -.21
        self.prisma(borda, [(0, cz - 1.5 * e), (e, cz), (0, cz + 1.5 * e), (-e, cz)], y, y + .05)

    # -------------------------------------------------------------- vegetação e objetos
    def folhas(self, c, r, n, tam=.13, mat="folha", perfil=None):
        R = self.r
        self.bola(mat + "_miolo", c, tuple(x * .72 for x in r), 10) if perfil is None else None
        for _ in range(n):
            d = Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1))).normalized()
            if perfil:
                t = R.random() ** .8
                rr = perfil(t)
                a = R.uniform(0, 2 * math.pi)
                p = Vector((c[0] + r[0] * rr * math.cos(a), c[1] + r[1] * rr * math.sin(a), c[2] + r[2] * t))
                d = Vector((math.cos(a), math.sin(a), .5)).normalized()
            else:
                k = R.uniform(.8, 1.04)
                p = Vector((c[0] + d.x * r[0] * k, c[1] + d.y * r[1] * k, c[2] + d.z * r[2] * k))
            nn = (d + Vector((R.gauss(0, .45), R.gauss(0, .45), R.gauss(0, .45)))).normalized()
            u = nn.orthogonal().normalized()
            u = Matrix.Rotation(R.uniform(0, 6.28), 3, nn) @ u
            v = nn.cross(u)
            s = tam * R.uniform(.7, 1.3)
            self.faces(mat, [p - u * s * .5, p + v * s * .32, p + u * s * .6, p - v * s * .32], [(3, 2, 1, 0)], tom=min(1, max(0, .45 + .35 * d.z + R.uniform(-.25, .25))))

    def arbusto(self, x, y, r=.28, mat="folha", flores=0, z=0):
        for i in range(3):
            a = self.r.uniform(0, 6.28)
            q = r * self.r.uniform(.65, .85)
            self.folhas((x + math.cos(a) * r * .45, y + math.sin(a) * r * .45, z + q * .75), (q, q, q * .85), int(70 * max(.6, r / .28)), .12 + r * .1, mat)
        for i in range(flores):
            a, k = self.r.uniform(0, 6.28), self.r.uniform(.4, 1.15)
            self.bola(self.r.choice(["flor", "flor_azul", "flor_azul"]), (x + math.cos(a) * r * k, y + math.sin(a) * r * k, z + r * (1.45 - .7 * k)), .045, 6)

    def cipreste(self, x, y, h=1.5, r=.24, z=0):
        self.cil("madeira", (x, y, z), .05, .04, .25, 7)
        pf = lambda t: max(.04, math.sin(min(1, t * 2.6 + .28) * math.pi / 2) * (1 - t) ** .62 * 1.12)
        self.cil("folha_escura_miolo", (x, y, z + .15), r * .75, .03, h * .82, 9, False)
        self.folhas((x, y, z + .12), (r, r, h), int(330 * h * r / .36), .15, "folha_escura", pf)

    def arvore(self, x, y, h=2.2, r=.8):
        self.cil("madeira", (x, y, 0), .13, .08, h * .6, 8)
        for i in range(6):
            a = i * 2.4
            k = r * (.55 if i else 0)
            q = r * self.r.uniform(.5, .68)
            self.folhas((x + math.cos(a) * k, y + math.sin(a) * k, h * .68 + self.r.uniform(-.1, .35) * r + (.35 * r if i == 0 else 0)), (q, q, q * .85), 170, .2, "folha")

    def barril(self, x, y, z=0, r=.15, h=.36):
        self.cil("madeira_clara", (x, y, z), r * .82, r, h / 2, 12, False)
        self.cil("madeira_clara", (x, y, z + h / 2), r, r * .82, h / 2, 12)
        for k in (.18, .72):
            self.cil("ferro", (x, y, z + h * k), r * .96, r * .96, .035, 12, False)

    def caixote(self, x, y, z=0, s=.32, rot=10):
        with self.em(x, y, z, rot):
            self.caixa("madeira_clara", (0, 0, 0), (s * .94, s * .94, s * .96), .01)
            for a in range(4):
                with self.em(rot=90 * a):
                    for q in (-1, 1):
                        self.caixa("madeira", (q * s * .44, -s * .47, 0), (.05, .04, s), .01)
                    for zz in (0, s - .05):
                        self.caixa("madeira", (0, -s * .47, zz), (s, .045, .05), .01)

    def fardo(self, x, y, z=0, rot=0):
        with self.em(x, y, z, rot):
            self.caixa("palha", (0, 0, 0), (.56, .36, .3), .05)
            for q in (-.14, .14):
                self.caixa("madeira", (q, 0, -.005), (.03, .375, .315), .01)

    def cerca(self, a, b, h=.5, n=None):
        a, b = Vector((*a, 0)), Vector((*b, 0))
        n = n or max(1, round((b - a).length / .62))
        for i in range(n + 1):
            p = a.lerp(b, i / n)
            self.caixa("madeira", (p.x, p.y, 0), (.11, .11, h * self.r.uniform(.95, 1.1)), .025, torto=.2)
        for z in (.38, .75):
            for i in range(n):
                p, q = a.lerp(b, i / n), a.lerp(b, (i + 1) / n)
                j = lambda: self.r.uniform(-.02, .02)
                self.viga("madeira_clara", (p.x, p.y, h * z + j()), (q.x, q.y, h * z + j()), .07)

    def roda(self, x, y, z, r=.24):
        """Roda no plano XZ."""
        n = 14
        for i in range(n):
            a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            self.viga("madeira", (x + r * math.cos(a), y, z + r * math.sin(a)), (x + r * math.cos(b), y, z + r * math.sin(b)), .055, .5)
        for i in range(4):
            a = math.pi * i / 4
            self.viga("madeira_clara", (x - r * math.cos(a), y, z - r * math.sin(a)), (x + r * math.cos(a), y, z + r * math.sin(a)), .035)
        self.bola("ferro", (x, y, z), .06, 8)

    def carroca(self, x, y, rot=0):
        with self.em(x, y, 0, rot):
            self.caixa("madeira_clara", (0, 0, .3), (1.0, .56, .06), .015)
            for s in (-1, 1):
                for k in range(2):
                    self.caixa("madeira_clara", (0, s * .29, .37 + k * .11), (1.02, .04, .095), .012)
                self.roda(.05, s * .37, .27, .26)
                self.viga("madeira", (-.45, s * .2, .33), (-1.05, s * .16, .12), .055)
            self.caixa("madeira_clara", (.5, 0, .36), (.04, .56, .2), .012)
            self.folhas((0.05, 0, .52), (.42, .24, .2), 130, .17, "palha")

    def meio_fio(self, lado, y=None, mat="bloco_escuro", alt=.16, larg=.24, vao=None, passo=.52):
        """Quadrado de pedras de guia; vao = (início, fim) sem pedra no lado da frente."""
        L = lado / 2
        for s in range(4):
            with self.em(rot=90 * s):
                n = max(2, round(lado / passo))
                for i in range(n):
                    x = -L + (i + .5) * lado / n
                    if s == 0 and vao and vao[0] < x < vao[1]:
                        continue
                    self.caixa(mat, (x, -L, 0), (lado / n - .03, larg * self.r.uniform(.9, 1.1), alt * self.r.uniform(.8, 1.15)), .035, torto=.03)

    def degraus(self, w, n=3, p=.18, a=.1, mat="bloco"):
        for i in range(n):
            self.caixa(mat, (0, -p * (n - i) + p / 2, 0), (w + (n - i - 1) * .1, p + .02, a * (i + 1)), .025)


# ------------------------------------------------------------------ prédios
def capim(m, lado, n, evitar=lambda x, y: False, mat="grama"):
    R = m.r
    for _ in range(n):
        x, y = R.uniform(-lado / 2, lado / 2), R.uniform(-lado / 2, lado / 2)
        if evitar(x, y):
            continue
        for _ in range(4):
            a, h = R.uniform(0, 6.28), R.uniform(.07, .17)
            dx, dy = math.cos(a), math.sin(a)
            bx, by = x + R.gauss(0, .05), y + R.gauss(0, .05)
            m.faces(mat, [(bx - dy * .018, by + dx * .018, 0), (bx + dy * .018, by - dx * .018, 0), (bx + dx * h * .5, by + dy * h * .5, h)], [(0, 1, 2)])


def lajes(m, x0, x1, y0, y1, passo=.34):
    y = y0
    while y < y1 - .1:
        x = x0 + m.r.uniform(-.1, 0)
        while x < x1 - .08:
            w = m.r.uniform(.26, .46)
            m.caixa("calca", (x + w / 2, y + passo / 2, 0), (w - .035, passo - .035, m.r.uniform(.05, .085)), .025)
            x += w
        y += passo


def palacio_1():
    """Casa-forte modesta: térreo de pedra, sobrado de enxaimel, mirante de madeira."""
    m = Malha(11)
    m.caixa("patio", (0, 0, -.02), (4.9, 4.9, .06), .02)
    lajes(m, -.95, -.05, -2.4, -1.0)
    # corpo: oitão (+X local) virado para a frente iluminada, beiral (+Y local) para a direita
    with m.em(-.35, -.05, 0, -90):
        W, D = 2.7, 2.1
        m.caixa("pedra_escura", (0, 0, 0), (W + .22, D + .22, .32), .06)
        m.caixa("pedra", (0, 0, .3), (W, D, 1.2), .03)
        for i in range(5):
            for sx, sy in ((1, 1), (1, -1), (-1, 1)):
                e, f = (.34, .22) if i % 2 else (.22, .34)
                m.caixa("bloco", (sx * (W / 2 - e / 2 + .03), sy * (D / 2 - f / 2 + .03), .32 + i * .24), (e, f, .225), .025)
        n = 9
        for i in range(n):
            m.caixa("madeira", (-W / 2 + (i + .5) * W / n, D / 2 + .1, 1.36), (.11, .34, .13), .02)
            m.caixa("madeira", (W / 2 + .1, -D / 2 + (i + .5) * D / n, 1.36), (.34, .11, .13), .02)
        w, d, z, h = W + .34, D + .34, 1.49, 1.05
        m.casa(w, d, h, 1.5, "reboco", "ardosia", .16, .24, z=z)
        for rot, L, off in ((180, w, d / 2), (90, d, w / 2)):   # enxaimel
            with m.em(rot=rot):
                for zz in (z, z + h - .09):
                    m.caixa("madeira", (0, -off - .015, zz), (L + .07, .1, .13), .02)
                k = 5 if rot == 180 else 4
                for i in range(k + 1):
                    m.caixa("madeira", (-L / 2 + i * L / k, -off - .012, z), (.12, .09, h), .02)
                for i in (0, k - 1):
                    x0, x1 = -L / 2 + i * L / k, -L / 2 + (i + 1) * L / k
                    if i:
                        x0, x1 = x1, x0
                    m.viga("madeira", (x0, -off - .01, z + .08), (x1, -off - .01, z + h - .1), .085)
                for i in ((1, 3) if rot == 180 else (1, 2)):
                    with m.em(-L / 2 + (i + .5) * L / k, -off, z + .32):
                        m.janela_q(.26, .42, floreira=rot == 90)
        with m.em(rot=90):                                  # oitão
            m.viga("madeira", (0, -w / 2 - .02, z + h), (0, -w / 2 - .02, z + h + 1.35), .11)
            m.viga("madeira", (-.62, -w / 2 - .02, z + h + .6), (.62, -w / 2 - .02, z + h + .6), .1)
            for q in (-1, 1):
                m.viga("madeira", (q * .7, -w / 2 - .02, z + h + .05), (0, -w / 2 - .02, z + h + .6), .08)
            with m.em(-.1, -W / 2, 0):
                with m.em(z=.3):
                    m.porta(.62, .98)
                with m.em(0, -.1, 0):
                    m.degraus(.95, 3, .19, .1)
            for x in (-.78, .72):
                with m.em(x, -W / 2, .74):
                    m.janela(.22, .46)
        with m.em(rot=180):
            for x in (.2, .95):
                with m.em(x, -D / 2, .74):
                    m.janela(.24, .48)
        # chaminé
        m.caixa("pedra", (-.75, -.45, 2.4), (.46, .46, 1.75), .03)
        m.caixa("bloco", (-.75, -.45, 4.15), (.6, .6, .12), .03)
        for q in (-.12, .12):
            m.cil("bloco_escuro", (-.75 + q, -.45, 4.27), .085, .07, .2, 10)
    # mirante de madeira no canto direito
    with m.em(1.55, 1.45, 0):
        m.caixa("pedra_escura", (0, 0, 0), (1.15, 1.15, .3), .05)
        m.caixa("pedra", (0, 0, .3), (.98, .98, 1.75), .03)
        for i in range(7):
            for sx, sy in ((-1, -1), (1, -1), (1, 1)):
                m.caixa("bloco", (sx * .4, sy * .4, .32 + i * .245), (.24 if i % 2 else .17, .17 if i % 2 else .24, .22), .02)
        m.caixa("madeira", (0, 0, 2.05), (1.4, 1.4, .13), .03)
        for s in range(4):
            with m.em(rot=90 * s):
                m.caixa("madeira", (-.6, -.6, 2.15), (.13, .13, 1.15), .02)
                for i in range(7):
                    m.caixa("madeira_clara", (-.48 + i * .16, -.6, 2.15), (.14, .06, .46 + m.r.uniform(-.02, .03)), .012)
                m.caixa("madeira", (0, -.61, 2.56), (1.3, .1, .08), .02)
                m.caixa("madeira", (0, -.6, 3.2), (1.35, .13, .12), .02)
        m.agulha(1.12, 1.35, 3.25, 4, fase=.5, tw=.19, th=.23)
        with m.em(0, -.49, .9):
            m.seteira()
        with m.em(.49, 0, .9, 90):
            m.seteira()
    with m.em(1.02, -.98, 2.5):
        pass
    # estandarte na fachada e muro baixo
    with m.em(1.55, .96, 0):
        m.estandarte(.42, .95, 1.75)
    lado = 4.75
    for s in range(4):
        with m.em(rot=90 * s):
            n = 9
            for i in range(n):
                x = -lado / 2 + (i + .5) * lado / n
                if s == 0 and -1.0 < x < .1:
                    continue
                m.caixa("bloco_escuro", (x, -lado / 2, 0), (lado / n - .02, .27, .27), .05, torto=.03)
                m.caixa("bloco", (x, -lado / 2, .27), (lado / n - .03, .33, .08), .03, torto=.03)
            m.caixa("bloco", (-lado / 2, -lado / 2, 0), (.38, .38, .46), .04)
            m.caixa("bloco", (-lado / 2, -lado / 2, .46), (.5, .5, .1), .04)
    for x in (-1.12, .18):
        m.caixa("bloco", (x, -lado / 2, 0), (.34, .4, .7), .04)
        m.caixa("bloco", (x, -lado / 2, .7), (.42, .48, .09), .03)
        m.bola("bloco", (x, -lado / 2, .87), .13, 10)
    m.cipreste(1.75, -1.75, 1.35, .24)
    m.cipreste(2.0, -.1, 1.0, .18)
    m.arbusto(1.05, -1.75, .27, flores=9)
    m.arbusto(-1.75, -1.75, .3, flores=8)
    m.arbusto(-2.0, -.9, .26, "folha_escura")
    m.arbusto(1.9, -.95, .22, flores=6)
    m.barril(.75, -1.12)
    m.barril(1.02, -1.0)
    capim(m, 4.4, 170, mat="patio")
    return m


def muralha(m, s, h, vao_portao=True, contra=2):
    m.muro((-s, -s), (s, -s), h, .5, 0)
    m.muro((s, -s), (s, s), h, .5, contra)
    m.muro((s, s), (-s, s), h, .5, 0)
    m.muro((-s, s), (-s, -s), h, .5, 0)


def casa_portao(m, y, w=1.7, h=2.2, alt_portao=1.3):
    with m.em(0, y, 0):
        m.caixa("pedra", (0, 0, 0), (w, .95, h), .03)
        for s in (-1, 1):
            with m.em(s * w / 2, -.2):
                m.torre_q(.62, h + .25)
        with m.em(0, -.475, .04):
            m.portao(.86, alt_portao)
        m.caixa("bloco", (0, 0, h), (w, 1.1, .1), .03)
        m.ameias((-w / 2 + .35, -.5), (w / 2 - .35, -.5), h + .1, .2, .27, .25)
        for s in (-1, 1):
            with m.em(s * w / 2, -.51, 0):
                m.estandarte(.36, 1.1, h - .12)
        with m.em(0, -.6, 0):
            m.caixa("calca", (0, -.12, 0), (1.05, .5, .07), .03)


def palacio_2():
    """Castelo com torre de menagem ameada saindo de um grande telhado azul de quatro águas, muro e torres de canto de topo plano."""
    m = Malha(22)
    s = 2.25
    m.caixa("terra", (0, 0, -.02), (5.95, 5.95, .05), .02)
    m.meio_fio(5.88, vao=(-.8, .8))
    muralha(m, s, .72)
    q = s - .06                              # torres um pouco para dentro: a sombra não passa do meio-fio
    for x, y, h in ((-q, -q, 1.62), (q - .13, .13 - q, 1.32), (q, q, 1.7), (-q, q, 1.7)):
        with m.em(x, y):
            m.torre_q(.94, h, base=.45)
            for rot in (0, 90):
                with m.em(rot=rot):
                    with m.em(0, -.47, h * .52):
                        m.seteira(.36)
    casa_portao(m, -s - .1, 1.5, 1.25, .98)
    with m.em(-.36, .36, 0):
        L, H, T, HT = 3.5, 1.5, 2.2, 4.5     # corpo, parede, torre de menagem
        zt, o = 2.95, .2                     # encontro do telhado com a torre e beiral
        k = (zt - H) / ((L - T) / 2)
        m.caixa("pedra", (0, 0, 0), (L, L, H), .03)
        m.caixa("pedra_escura", (0, 0, 0), (L + .16, L + .16, .32), .05)
        m.caixa("bloco", (0, 0, H - .16), (L + .1, L + .1, .12), .03)
        a, b, ze = L / 2 + o, T / 2 - .03, H - o * k + .08
        for rot in (0, 90, 180, 270):
            with m.em(rot=rot):
                m.telhas("ardosia", (-a, -a, ze), (a, -a, ze), (b, -b, zt + .08), (-b, -b, zt + .08), .2, .25)
                m.cumeeira((a, -a, ze + .04), (b, -b, zt + .12), e=.12)
        for rot in (0, 90):
            with m.em(rot=rot):
                for x in (-1.2, -.4, .4, 1.2):
                    with m.em(x, -L / 2, .55):
                        m.janela(.27, .54)
                for x in (-1.66, -.8, 0, .8, 1.66):
                    m.caixa("bloco", (x, -L / 2 - .08, 0), (.17, .24, .95), .03)
                    m.prisma_lado(x, .17, -L / 2 - .2, -L / 2, .95, 1.13)
                for x in (-.72, .72):        # lucarnas: o fundo entra na água do telhado
                    prof = .62
                    with m.em(x, -L / 2 + .02 + prof / 2, H + .24):
                        with m.em(rot=90):
                            m.casa(prof, .5, .4, .3, "pedra", "ardosia", .09, .08, tw=.13, th=.14, viga="bloco_ardosia")
                        with m.em(0, -prof / 2, .1):
                            m.janela(.17, .3, ponta=.03)
        m.torre_q(T, HT)
        for rot in (0, 90):
            with m.em(rot=rot):
                for x in (-.6, 0, .6):
                    with m.em(x, -T / 2, 3.6):
                        m.janela(.24, .5)
                m.caixa("bloco", (0, -T / 2 - .03, 3.4), (T + .1, .13, .11), .03)
        m.caixa("madeira", (.45, -.45, HT + .25), (.3, .3, .2), .03)
        with m.em(0, 0, HT + .25):
            m.cil("madeira", (0, 0, 0), .05, .04, .95, 8)
            with m.em(z=.9):
                m.flamula(.7, 1.15, .5)
    for x, y in ((-.95, -2.62), (.95, -2.62)):
        m.arbusto(x + (.35 if x > 0 else -.35), y, .18, flores=6)
    m.cipreste(2.68, -.85, 1.0, .17)
    m.cipreste(2.68, .95, 1.0, .17)
    m.arbusto(2.68, .1, .18, flores=5)
    return m


def palacio_3():
    """Palácio: torre central alta, naves cruzadas, torres de agulha e pináculos."""
    m = Malha(33)
    s = 2.2
    m.caixa("terra", (0, 0, -.02), (6.1, 6.1, .05), .02)
    m.meio_fio(5.95, vao=(-.9, .9), mat="bloco")
    lajes(m, -.55, .55, -3.0, -1.0)
    muralha(m, s, .95, contra=2)
    for x, y, r, h, a in ((-s, -s, .5, 1.55, 1.15), (s - .1, .1 - s, .56, 1.2, 0), (s, s, .5, 1.7, 1.2), (-s, s, .5, 1.7, 1.2)):
        with m.em(x, y):
            m.torre_r(r, h, topo_r=None if a else r + .05)   # a da frente é estreita: a sombra fica dentro do meio-fio
            if a:
                m.cil("pedra", (0, 0, h), r - .04, r - .04, .5, 24)
                m.agulha(r + .2, a, h + .48, 12, bandeira=False)
                m.cil("ouro", (0, 0, h + .39), r + .03, r + .03, .08, 24)
            else:
                m.cil("calca", (0, 0, h + .1), r, r, .08, 24)
            for g in (-45, 0, 90, 45):
                with m.em(rot=g):
                    with m.em(0, -r - .0, h * .5):
                        m.seteira(.36)
    casa_portao(m, -s - .15, 1.5, 1.5, 1.1)
    with m.em(s, 0, 0, 90):
        for x in (-1.15, 1.15):
            with m.em(x, -.25):
                m.estandarte(.38, .8, .93)
    # corpo do palácio: nave longa e transepto
    D = 2.35                                 # corpo largo: é o que separa o nível 3 do 2
    with m.em(-.2, .4, 0):
        for rot, W, D, H, RH in ((0, 4.0, D, 2.75, 1.45), (90, 3.7, D, 2.75, 1.45)):
            with m.em(rot=rot):
                m.casa(W, D, H, RH, "pedra", "ardosia", .18, .12, tw=.18, th=.23, viga="bloco")
                m.caixa("bloco", (0, 0, H - .14), (W + .1, D + .1, .11), .03)
        # oitões nobres: frente (-Y) e lado (+X)
        for rot, L in ((0, 1.85), (90, 2.0)):
            with m.em(rot=rot):
                with m.em(0, -L):
                    with m.em(0, 0, 1.3):
                        m.janela(.95, 1.5, ponta=.14)
                    with m.em(0, 0, 3.2):
                        m.janela(.26, .42, ponta=.04)
                    for q in (-1, 1):
                        m.caixa("bloco", (q * D / 2, -.06, 0), (.28, .3, 3.0), .035)
                        m.caixa("bloco", (q * D / 2, -.06, 3.0), (.34, .36, .1), .03)
                        with m.em(q * D / 2, -.06, 0):
                            m.agulha(.21, .8, 3.1, 4, bandeira=False, fase=.5, tw=.13, th=.17)
                    if rot == 0:
                        with m.em(0, 0, 0):
                            m.porta(.6, 1.05)
        for x in (-1.66, 1.66):
            with m.em(x, -D / 2, 1.6):
                m.janela(.22, .62)
        with m.em(rot=90):
            for x in (-1.56, 1.56):
                with m.em(x, -D / 2, 1.6):
                    m.janela(.18, .62)
        # torre central
        T = 2.55
        with m.em(z=0):
            m.torre_q(T, 4.6)
            for rot in (0, 90):
                with m.em(rot=rot):
                    for x in (-.72, 0, .72):
                        with m.em(x, -T / 2, 3.68):
                            m.janela(.3, .66)
                    m.caixa("bloco", (0, -T / 2 - .03, 3.5), (T + .08, .12, .1), .03)
            for sx in (-1, 1):
                for sy in (-1, 1):
                    with m.em(sx * (T / 2 + .06), sy * (T / 2 + .06), 0):
                        m.cil("pedra", (0, 0, 4.25), .13, .2, .3, 12)
                        m.cil("pedra", (0, 0, 4.55), .2, .2, .62, 12)
                        m.agulha(.3, .78, 5.15, 8, bandeira=False, tw=.12, th=.15)
            m.cil("pedra", (0, 0, 4.6), 1.2, 1.2, .62, 8, fase=.5)
            m.agulha(1.6, 2.15, 5.17, 8, fase=.5, bandeira=False)
            with m.em(z=7.57):
                m.flamula(.42, 1.0, .4)
            m.cil("ouro", (0, 0, 5.1), 1.27, 1.27, .09, 8, fase=.5)
            for g in (0, 45, 90, -45):
                with m.em(rot=g):
                    with m.em(0, -1.11, 4.84):
                        m.janela(.2, .24, ponta=.03)
    for x, y in ((-1.35, -1.45), (1.3, -1.45)):
        m.cipreste(x, y, 1.45, .22)
    m.cipreste(1.45, .0 - .9, 1.2, .2)
    for x in (-1.3, 1.3):
        m.arbusto(x, -2.85, .2, flores=7)
    for y in (-1.45, -.45, .45, 1.45):
        m.arbusto(2.78, y, .17, flores=5)
    return m


def fazenda_1():
    """Casa de enxaimel com colmo, canteiros, feno, carroça e cerca."""
    m = Malha(44)
    m.caixa("terra", (0, 0, -.02), (5.5, 5.5, .05), .02)
    with m.em(-.8, .8, 0, -90):              # oitão para a frente iluminada
        W, D, H = 2.7, 2.15, 1.5
        m.caixa("pedra_escura", (0, 0, 0), (W + .2, D + .2, .4), .06)
        for i in range(12):
            m.caixa("bloco_escuro", (-W / 2 + (i + .5) * W / 12, D / 2 + .1, .02), (W / 12 - .03, .14, .2 + .16 * (i % 2)), .04)
        for i in range(9):
            m.caixa("bloco_escuro", (W / 2 + .1, -D / 2 + (i + .5) * D / 9, .02), (.14, D / 9 - .03, .2 + .16 * (i % 2)), .04)
        m.casa(W, D, H, 1.6, "reboco", "palha", .2, .28, z=.2, tw=.085, th=.34, esp=.1)
        z0, h = .4, H - .2
        for rot, L, off in ((180, W, D / 2), (90, D, W / 2)):
            with m.em(rot=rot):
                for z in (z0, z0 + h - .1):
                    m.caixa("madeira", (0, -off - .01, z), (L + .06, .1, .12), .02)
                k = 5 if rot == 180 else 4
                for i in range(k + 1):
                    m.caixa("madeira", (-L / 2 + i * L / k, -off - .01, z0), (.13, .1, h), .02)
                for i, inv in ((0, 0), (k - 1, 1)):
                    x0, x1 = -L / 2 + i * L / k, -L / 2 + (i + 1) * L / k
                    if rot == 180:
                        m.viga("madeira", (x1 if inv else x0, -off, z0 + .1), (x0 if inv else x1, -off, z0 + h - .1), .09)
        with m.em(rot=180):
            for x in (-.55, .55):
                with m.em(x, -D / 2, .85):
                    m.janela_q(.3, .42, True, "verde_tinta")
        with m.em(0, 0, 0, 90):
            with m.em(0, -W / 2, 0):
                with m.em(0, 0, .3):
                    m.porta(.52, .98)
                with m.em(0, -.08, 0):
                    m.degraus(.8, 3, .16, .1)
                for x in (-.8, .8):
                    with m.em(x, 0, .85):
                        m.janela_q(.2, .4, veneziana="verde_tinta")
                z = .2 + H
                for q in (-1, 1):
                    m.viga("madeira", (q * .6, -.02, z), (0, -.02, z + .9), .09)
                m.viga("madeira", (0, -.02, z), (0, -.02, z + 1.35), .1)
                m.caixa("madeira", (0, -.02, z - .02), (D, .1, .12), .02)
                with m.em(0, -.03, z + .24):
                    m.janela_q(.24, .3, True, "verde_tinta")
        m.caixa("pedra", (-.6, -.5, 0), (.55, .55, 3.6), .03)
        m.caixa("bloco", (-.6, -.5, 3.6), (.7, .7, .13), .03)
        m.cil("bloco_escuro", (-.6, -.5, 3.73), .15, .12, .2, 10)
    # canteiros
    def canteiro(x, y, w, d, tipo, nl):
        with m.em(x, y, 0):
            m.caixa("horta", (0, 0, 0), (w, d, .1), .04)
            for sx in (-1, 1):
                m.caixa("madeira_clara", (sx * w / 2, 0, 0), (.08, d + .08, .17), .02)
                m.caixa("madeira_clara", (0, sx * d / 2, 0), (w + .08, .08, .17), .02)
            for i in range(nl):
                yy = -d / 2 + (i + .5) * d / nl
                for k in range(5):
                    m.caixa("horta", (-w / 2 + (k + .5) * w / 5, yy, .06), (w / 5 + .02, d / nl * .62, .12), .05)
                q = round(w / .3)
                for j in range(q):
                    xx = -w / 2 + (j + .5) * w / q + m.r.uniform(-.02, .02)
                    if tipo == "couve":
                        m.folhas((xx, yy, .24), (.125, .125, .1), 16, .17, "folha")
                        m.bola("folha_clara", (xx, yy, .26), .075, 7)
                    elif tipo == "trigo":
                        for _ in range(9):
                            a, b = m.r.gauss(0, .06), m.r.gauss(0, .06)
                            t = m.r.uniform(.5, .72)
                            m.viga("palha", (xx + a, yy + b, .1), (xx + a * 1.8, yy + b * 1.8, t), .022)
                            m.bola("palha", (xx + a * 1.9, yy + b * 1.9, t + .05), (.035, .035, .085), 6)
                    else:
                        m.folhas((xx, yy, .24), (.09, .09, .13), 14, .15, "folha")
                        m.bola("legume", (xx + .05, yy - .07, .2), .065, 8)
    canteiro(-1.55, -1.45, 1.75, 1.35, "couve", 4)
    canteiro(1.0, -1.65, 1.9, 1.0, "abobora", 3)
    canteiro(1.85, 1.35, 1.0, 1.75, "trigo", 6)
    # pátio
    m.fardo(2.1, -.15, 0, 80)
    m.fardo(1.72, .05, 0, 70)
    m.fardo(1.92, -.05, .3, 84)
    m.carroca(1.05, -.55, 14)
    m.barril(.62, .75)
    m.barril(.62, 1.1)
    m.caixote(-2.35, -.35, 0, .3, 15)
    L = 2.65
    m.cerca((-L, -L), (-.62, -L))
    m.cerca((.0, -L), (L, -L))
    m.cerca((L, -L), (L, L))
    m.cerca((L, L), (.9, L))
    m.cerca((-L, -L), (-L, L))
    with m.em(-.62, -L, 0):
        m.cil("madeira", (0, 0, 0), .05, .04, 1.35, 8)
        with m.em(z=1.1):
            m.flamula(.42, .6, .3)
    m.arbusto(-2.35, 2.2, .3)
    m.arbusto(.95, 2.3, .34)
    capim(m, 5.3, 230, lambda x, y: (-2.1 < x < .5 and y > -.8))
    return m


PREDIOS = {"palace-level-1": palacio_1, "palace-level-2": palacio_2, "palace-level-3": palacio_3, "farm-level-1": fazenda_1}

ESCALA = {"palace-level-1": 1.07, "palace-level-2": .98, "palace-level-3": .93, "farm-level-1": 1.07}


# ------------------------------------------------------------------ chão
def centro_lote(col, lin):
    """Centro do lote em unidades de mundo (x, y) com a câmera do chão."""
    alt = CHAO_PT[1] / CHAO_PT[0] * COLUNAS * CELULA
    sx = (col + .5) * CELULA - COLUNAS * CELULA / 2
    sy = alt / 2 - (lin * PASSO_LINHA + CELULA - BASE)
    return sx, sy / SEN_ELEV


def chao():
    m = Malha(55)
    m.faces("calcada", [(-26, -75, 0), (26, -75, 0), (26, 75, 0), (-26, 75, 0)], [(0, 1, 2, 3)])
    R = m.r
    for l in range(LINHAS):
        for c in range(COLUNAS):
            x, y = centro_lote(c, l)
            if l * COLUNAS + c >= LOTES:
                with m.em(x, y, 0, -45):
                    for i in range(3):
                        for j in range(3):
                            a, b = (i - 1) * 2 + R.uniform(-.25, .25), (j - 1) * 2 + R.uniform(-.25, .25)
                            m.arvore(a, b, R.uniform(1.8, 2.3), R.uniform(.7, .9))
                    capim(m, 6.4, 260)
                continue
            with m.em(x, y, 0, -45):
                m.caixa("terra_lote", (0, 0, -.05), (LADO_LOTE, LADO_LOTE, .1), .02)
                m.meio_fio(LADO_LOTE, alt=.22, larg=.3, passo=.62)
                for sx in (-1, 1):
                    for sy in (-1, 1):
                        m.caixa("bloco_escuro", (sx * LADO_LOTE / 2, sy * LADO_LOTE / 2, 0), (.5, .5, .32), .06)
                for _ in range(26):
                    a, b = R.uniform(-2.9, 2.9), R.uniform(-2.9, 2.9)
                    q = R.uniform(.05, .14)
                    m.caixa("bloco_escuro", (a, b, .03), (q, q * .8, q * .6), .03, torto=3)
                capim(m, LADO_LOTE - .5, 60, lambda a, b: max(abs(a), abs(b)) < 2.35)
    passo = PASSO_LINHA / SEN_ELEV
    # poucos canteiros, só nos cruzamentos: sob o lote o espaço é do rótulo
    # (linha, coluna do cruzamento): 0 árvore, 1 ciprestes, 2 chafariz, 3 moitas
    canteiros = {(-1, 1): 1, (-1, 4): 0, (0, 0): 0, (1, 2): 2, (1, 4): 3, (2, 0): 1, (3, 2): 2, (3, 4): 0}

    def cruzamento(l, c):
        x, y = centro_lote(c, l)
        return x - CELULA / 2, y - passo / 2

    for (l, c), k in canteiros.items():
        with m.em(*cruzamento(l, c), 0, -45):
            m.caixa("grama_chao", (0, 0, -.05), (2.7, 2.7, .16), .03)
            m.meio_fio(2.7, alt=.16, larg=.2, passo=.5, mat="bloco_escuro")
            if k == 0:
                m.arvore(0, 0, 2.5, .95)
                for q in ((.85, -.85), (-.8, -.8), (.8, .8)):
                    m.arbusto(*q, .28, flores=8, z=.1)
            elif k == 1:
                m.cipreste(-.55, .55, 2.3, .34, .1)
                m.cipreste(.6, .75, 1.7, .28, .1)
                m.arbusto(.45, -.5, .42, flores=14, z=.1)
                m.arbusto(-.75, -.6, .3, "folha_escura", z=.1)
            elif k == 2:
                for a in range(6):
                    t = a * 1.047
                    m.arbusto(math.cos(t) * .8, math.sin(t) * .8, .3, flores=12, z=.1)
                m.cil("bloco", (0, 0, .1), .45, .38, .4, 14)
                m.cil("bloco", (0, 0, .5), .16, .13, .7, 12)
                m.cil("bloco", (0, 0, 1.2), .2, .46, .22, 14)
                m.arbusto(0, 0, .26, flores=10, z=1.35)
            else:
                m.arbusto(-.5, .4, .5, "folha", 8, z=.1)
                m.arbusto(.6, -.3, .36, "folha_escura", 0, z=.1)
                m.arbusto(.2, .85, .3, flores=8, z=.1)
                m.cipreste(.75, .6, 1.9, .3, .1)
            capim(m, 2.5, 90)
    def poco(x, y):
        for i in range(12):
            with m.em(x, y, 0, 30 * i):
                m.caixa("bloco", (.62, 0, 0), (.26, .34, .55), .05)
        m.cil("escuro", (x, y, .3), .55, .55, .02, 16)
        for q in (-1, 1):
            m.caixa("madeira", (x + q * .62, y, .3), (.14, .14, 1.3), .02)
        m.viga("madeira", (x - .62, y, 1.25), (x + .62, y, 1.25), .1)
        with m.em(x, y, 0):
            for g in (0, 180):
                with m.em(rot=g):
                    m.telhas("ardosia", (-.9, -.7, 1.45), (.9, -.7, 1.45), (.9, 0, 2.05), (-.9, 0, 2.05))

    def banca(x, y, rot):
        with m.em(x, y, 0, rot):
            m.caixa("madeira_clara", (0, 0, .5), (1.7, .8, .08), .02)
            for a in (-.75, .75):
                for b in (-.4, .4):
                    m.caixa("madeira", (a, b, 0), (.1, .1, 1.5 if b < 0 else 1.8), .02)
            for i in range(6):
                q = -.9 + i * .3
                m.faces("azul" if i % 2 else "flor", [(q, -.65, 1.42), (q + .3, -.65, 1.42), (q + .3, .5, 1.85), (q, .5, 1.85)], [(0, 1, 2, 3)], tom=.5)
            for i in range(16):
                m.bola(R.choice(["legume", "folha_clara", "palha"]), (R.uniform(-.7, .7), R.uniform(-.3, .25), .63), .09, 7)

    poco(*cruzamento(2, 3))
    x, y = cruzamento(0, 3)
    banca(x, y, -45)
    m.barril(x + 1.3, y - .6, 0, .2, .5)
    x, y = cruzamento(3, 1)
    with m.em(x, y):
        m.carroca(0, 0, 25)
    for l in range(LINHAS):                      # moitas nas quinas do lote
        for c in range(COLUNAS):
            x, y = centro_lote(c, l)
            for q in (-1, 1):
                if R.random() < .4:
                    m.arbusto(x + q * R.uniform(2.8, 3.4), y - R.uniform(2.3, 2.8), R.uniform(.24, .4), R.choice(["folha", "folha_escura"]))
    # capim solto entre as pedras
    with m.em():
        for _ in range(1800):
            x, y = R.uniform(-20, 20), R.uniform(-60, 60)
            for _ in range(3):
                a, h = R.uniform(0, 6.28), R.uniform(.08, .2)
                dx, dy = math.cos(a), math.sin(a)
                bx, by = x + R.gauss(0, .09), y + R.gauss(0, .09)
                m.faces("grama", [(bx - dy * .025, by + dx * .025, 0), (bx + dy * .025, by - dx * .025, 0), (bx + dx * h * .6, by + dy * h * .6, h)], [(0, 1, 2)])
    # muralha com portão, embaixo
    alt = CHAO_PT[1] / CHAO_PT[0] * COLUNAS * CELULA
    yw = (alt / 2 - 66.0) / SEN_ELEV
    esc = 2.1
    with m.em(0, yw, 0, 0, esc):
        L = 21 / esc
        for a, b in ((-L, -1.2), (1.2, L)):
            m.muro((a, 0), (b, 0), 1.7, .75, 3)
        with m.em(0, -.05):
            m.caixa("pedra", (0, 0, 0), (2.2, 1.0, 2.15), .03)
            with m.em(0, -.5, .02):
                m.portao(1.15, 1.6)
            m.caixa("bloco", (0, 0, 2.15), (2.2, 1.15, .1), .03)
            m.ameias((-1, -.52), (1, -.52), 2.25, .2, .27, .27)
        for s in (-1, 1):
            with m.em(s * 1.5, -.1):
                m.torre_r(.62, 2.55)
                m.cil("pedra", (0, 0, 2.55), .56, .56, .5, 24)
                m.agulha(.86, 1.35, 3.0, 14)
                with m.em(0, -.62, 0):
                    m.estandarte(.5, 1.25, 2.1)
            with m.em(s * 5.4, -.1):
                m.torre_q(1.25, 2.15)
                with m.em(0, -.625, 0):
                    m.estandarte(.46, 1.05, 1.95)
            with m.em(s * 9.3, -.1):
                m.torre_r(.8, 2.6)
                m.cil("pedra", (0, 0, 2.6), .7, .7, .4, 24)
                m.agulha(1.05, 1.35, 2.95, 14)
        lajes(m, -.75, .75, -9, -.6, .4)
    for i in range(14):
        x = -18.5 + i * 2.85
        if abs(x) > 3.2:
            q = yw + 5.6 + R.uniform(-.3, .3)
            if i % 3:
                m.cipreste(x, q, R.uniform(2.2, 3.0), .42)
            else:
                m.arbusto(x, q, .55, flores=12)
    # mata do lado de fora
    m.faces("grama_chao", [(-26, -75, .02), (26, -75, .02), (26, yw - .8, .02), (-26, yw - .8, .02)], [(0, 1, 2, 3)])
    for _ in range(2600):
        x, y = R.uniform(-20, 20), yw - R.uniform(1.5, 17)
        if abs(x) > 1.9:
            with m.em(x, y, .02, 0, 2.0):
                capim(m, .1, 1)
    for _ in range(125):
        x, y = R.uniform(-20, 20), yw - 2.2 - 14 * R.random() ** .75
        if abs(x) < 2.6:
            continue
        k = R.random()
        if k < .3:
            m.arvore(x, y - 1.5, R.uniform(2.1, 3.1), R.uniform(1.0, 1.5))
        elif k < .45:
            m.cipreste(x, y, R.uniform(1.9, 2.9), R.uniform(.35, .45))
        elif k < .6:
            for _ in range(3):
                q = R.uniform(.4, .9)
                m.caixa("bloco_escuro", (x + R.uniform(-.6, .6), y + R.uniform(-.4, .4), 0), (q, q * .8, q * .6), q * .22, torto=3)
        else:
            m.arbusto(x, y, R.uniform(.4, .75), R.choice(["folha", "folha_escura"]), R.choice([0, 0, 10]))
    return m


# ------------------------------------------------------------------ materiais
class Nos:
    def __init__(self, mat):
        self.t = mat.node_tree
        self.t.nodes.clear()

    def n(self, tipo, _props=None, **ent):
        o = self.t.nodes.new("ShaderNode" + tipo)
        for k, v in (_props or {}).items():
            setattr(o, k, v)
        for k, v in ent.items():
            alvo = o.inputs[int(k[1:])] if k[0] == "i" and k[1:].isdigit() else o.inputs[k.replace("_", " ")]
            if isinstance(v, bpy.types.NodeSocket):
                self.t.links.new(v, alvo)
            else:
                alvo.default_value = (*v, 1) if isinstance(v, tuple) and len(v) == 3 and alvo.type == "RGBA" else v
        return o

    def mistura(self, f, a, b, modo="MIX"):
        o = self.n("Mix", {"data_type": "RGBA", "blend_type": modo})
        for i, v in ((0, f), (6, a), (7, b)):
            if isinstance(v, bpy.types.NodeSocket):
                self.t.links.new(v, o.inputs[i])
            else:
                o.inputs[i].default_value = (*v, 1) if isinstance(v, tuple) else v
        return o.outputs[2]

    def faixa(self, v, a, b, c=0., d=1.):
        return self.n("MapRange", i0=v, i1=a, i2=b, i3=c, i4=d).outputs[0]

    def conta(self, op, a, b=0.):
        return self.n("Math", {"operation": op}, i0=a, i1=b).outputs[0]


def esc(c, k):
    return tuple(min(1, x * k) for x in c)


def material(nome, simples=False):
    chave = nome + ("_glb" if simples else "")
    if chave in bpy.data.materials:
        return bpy.data.materials[chave]
    mat = bpy.data.materials.new(chave)
    mat.use_nodes = True
    N = Nos(mat)
    apelido = {"bloco_ardosia": "ardosia", "azul_tinta": "azul", "ouro_pano": "ouro", "calcada": "calca", "terra_lote": "terra",
               "grama_chao": "grama", "folha_miolo": "folha", "folha_escura_miolo": "folha_escura", "folha_clara": "folha", "palha_miolo": "palha"}
    base = nome[:-6] if nome.endswith("_miolo") else nome
    novo = base in TIPO
    if apelido.get(nome, base) not in COR:
        raise KeyError(f"cor '{nome}' não existe em COR (nem nos módulos de predios/)")
    cor = COR[apelido.get(nome, base)]
    if novo:                 # daqui em diante só o acabamento importa; a cor já foi lida
        nome = {"telha": "ardosia", "pano": "azul", "metal": "ouro", "grama": "grama_chao"}.get(TIPO[base], TIPO[base]) + ("_miolo" if nome.endswith("_miolo") else "")
        if nome == "pedra" and not isinstance(cor[0], tuple):
            cor = (cor, esc(cor, .74), esc(cor, .33))
    if simples:
        c = cor[0] if isinstance(cor[0], tuple) else cor
        b = N.n("BsdfPrincipled", Base_Color=c, Roughness=.8, Metallic=.8 if nome == "ouro" else 0.)
        N.n("OutputMaterial", i0=b.outputs[0])
        return mat

    pos = N.n("NewGeometry").outputs["Position"]
    uv = N.n("UVMap").outputs[0]
    tom = N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"]
    ruido = lambda e, d=3., v=pos, r=.55: N.n("TexNoise", Vector=v, Scale=e, Detail=d, Roughness=r).outputs[0]
    rug, metal, bump, forca, extra = .85, 0., None, .3, {}

    if nome.startswith("pedra"):
        c1, c2, arg = cor
        t = N.n("TexBrick", {"offset": .5}, Vector=N.n("VectorMath", {"operation": "ADD"}, i0=uv, i1=N.n("VectorMath", {"operation": "SCALE"}, i0=N.n("TexNoise", Vector=pos, Scale=3.).outputs[1], Scale=.05).outputs[0]).outputs[0],
                Color1=c1, Color2=c2, Mortar=arg, Scale=1., Mortar_Size=.016, Mortar_Smooth=.35, Brick_Width=.44, Row_Height=.205)
        c = N.mistura(N.faixa(ruido(1.3), .35, .7), t.outputs[0], esc(c1, 1.12), "MIX")
        c = N.mistura(.65, t.outputs[0], c)
        c = N.mistura(N.faixa(ruido(9.), .5, .75, 0, .4), c, esc(c2, .72))
        z = N.n("SeparateXYZ", i0=pos).outputs[2]
        suj = N.conta("MULTIPLY", N.faixa(z, 0., .9, .75, 0.), N.faixa(ruido(3.), .35, .6))
        c = N.mistura(suj, c, (.16, .15, .07))
        bump = N.conta("SUBTRACT", N.conta("MULTIPLY", ruido(14.), .35), t.outputs[1])
        forca = .55
    elif nome in ("bloco", "bloco_escuro", "calca"):
        c = N.mistura(tom, esc(cor, .72), esc(cor, 1.2))
        c = N.mistura(N.faixa(ruido(8.), .5, .75, 0, .5), c, esc(cor, .55))
        bump, forca = ruido(16.), .35
    elif nome in ("ardosia", "bloco_ardosia"):
        c = N.n("ValToRGB", i0=tom)
        r = c.color_ramp
        r.elements[0].color = (*esc(cor, .55), 1)
        r.elements[1].color = (*(esc(cor, 1.6) if novo else (.065, .165, .38)), 1)
        e = r.elements.new(.6)
        e.color = (*cor, 1)
        c = N.mistura(N.faixa(ruido(5.), .52, .75, 0, .5), c.outputs[0], esc(cor, .8) if novo else (.10, .14, .17))
        rug, bump, forca = .55, ruido(18.), .25
    elif nome in ("madeira", "madeira_clara", "tabua"):
        if nome == "tabua":
            sx = N.n("SeparateXYZ", i0=uv)
            v = N.n("CombineXYZ", i0=sx.outputs[1], i1=sx.outputs[0]).outputs[0]
            t = N.n("TexBrick", Vector=v, Color1=esc(cor, 1.25), Color2=esc(cor, .75), Mortar=esc(cor, .2), Scale=1., Mortar_Size=.01, Brick_Width=5., Row_Height=.12)
            c, bump = t.outputs[0], N.conta("SUBTRACT", 1., t.outputs[1])
        else:
            c = N.mistura(tom, esc(cor, .65), esc(cor, 1.35))
            veio = N.n("TexNoise", Vector=N.n("Mapping", i0=pos, Scale=(9., 9., 1.6)).outputs[0], Scale=2.2, Detail=3.).outputs[0]
            c = N.mistura(N.faixa(veio, .45, .65, 0, .55), c, esc(cor, .45))
            bump = veio
        rug = .75
    elif nome in ("palha", "colmo"):
        fio = N.n("TexNoise", Vector=N.n("Mapping", i0=uv, Scale=(26., 2.5, 1.)).outputs[0], Scale=1.6, Detail=3.).outputs[0]
        c = N.mistura(tom, esc(cor, .6), esc(cor, 1.25))
        c = N.mistura(N.faixa(fio, .45, .65, 0, .6), c, esc(cor, .42))
        if nome == "colmo":          # manchas de palha velha, acinzentada, e de palha nova
            c = N.mistura(N.faixa(ruido(1.5, 4.), .48, .72, 0, .55), c, (.27, .215, .135))
            c = N.mistura(N.faixa(ruido(2.3, 3.), .55, .75, 0, .4), c, (.66, .47, .20))
        bump, forca = fio, .5
    elif nome == "reboco":
        c = N.mistura(N.faixa(ruido(2.5, 5.), .35, .7), esc(cor, .78), esc(cor, 1.1))
        bump, forca = ruido(12.), .25
    elif nome.startswith("folha"):
        k = {"folha_miolo": .4, "folha_escura_miolo": .4, "folha_clara": 2.1}.get(nome, 1)
        c = N.mistura(tom, esc(cor, .38 * k), (min(1, cor[0] * 2.3 * k), min(1, cor[1] * 1.75 * k), cor[2] * 1.3 * k))
        rug = .6
        extra = {"Subsurface_Weight": 0.}
    elif nome in ("ouro", "ouro_pano"):
        c = N.mistura(0., cor, cor)
        rug, metal = (.32, .85) if nome == "ouro" else (.6, .15)
    elif nome in ("azul", "azul_tinta"):
        c = N.mistura(N.faixa(ruido(6.), .3, .7), esc(cor, .75), esc(cor, 1.45))
        rug = .8
    elif nome in ("terra", "terra_lote", "horta"):
        c = N.mistura(N.faixa(ruido(.55, 5.), .35, .65), esc(cor, .68), esc(cor, 1.25))
        c = N.mistura(N.faixa(ruido(5., 6., r=.7), .46, .68, 0, .7), c, esc(cor, .48))
        c = N.mistura(N.faixa(ruido(14.), .6, .7, 0, .5), c, (.42, .33, .22))
        if nome == "terra_lote":
            c = N.mistura(N.faixa(ruido(1.0, 6., r=.7), .55, .68, 0, .6), c, COR["grama"])
        bump, forca = ruido(7., 6., r=.7), .5
    elif nome in ("grama", "grama_chao"):
        c = N.mistura(tom if nome == "grama" else N.faixa(ruido(2.2, 5.), .35, .65), esc(cor, .55), esc(cor, 1.35))
        if nome == "grama_chao":
            c = N.mistura(N.faixa(ruido(1.2, 4.), .55, .7, 0, .7), c, esc(COR["terra"], .8))
            bump, forca = ruido(12., 6., r=.8), .8
    elif nome == "calcada":
        d = N.n("VectorMath", {"operation": "ADD"}, i0=pos, i1=N.n("VectorMath", {"operation": "SCALE"}, i0=N.n("TexNoise", Vector=pos, Scale=1.4).outputs[1], Scale=.25).outputs[0]).outputs[0]
        d = N.n("Mapping", i0=d, Rotation=(0., 0., math.radians(45))).outputs[0]
        cor = esc(cor, .48)                       # mais escura que a pedra dos prédios
        borda = N.n("TexVoronoi", {"feature": "DISTANCE_TO_EDGE"}, Vector=d, Scale=1.6, Randomness=.6).outputs[0]
        cel = N.n("TexVoronoi", Vector=d, Scale=1.6, Randomness=.6).outputs["Color"]
        r = N.n("SeparateColor", i0=cel).outputs[0]
        c = N.mistura(r, esc(cor, .86), esc(cor, 1.12))
        c = N.mistura(N.faixa(r, .8, .82, 0, .3), c, (.113, .095, .07))
        c = N.mistura(N.faixa(ruido(9.), .5, .75, 0, .3), c, esc(cor, .65))
        junta = N.faixa(borda, .03, .12)
        c = N.mistura(junta, (.062, .056, .044), c)
        # distância (em losango) até o lote mais próximo decide rua ou grama
        x0, y0 = centro_lote(0, 0)
        sx = N.n("SeparateXYZ", i0=pos)
        eixo = lambda v, o, q: N.conta("ABSOLUTE", N.conta("MULTIPLY", N.conta("SUBTRACT", N.conta("FLOORED_MODULO", N.conta("ADD", N.conta("DIVIDE", N.conta("SUBTRACT", v, o), q), .5), 1.), .5), q))
        dist = N.conta("ADD", eixo(sx.outputs[0], x0, CELULA), eixo(sx.outputs[1], y0, PASSO_LINHA / SEN_ELEV))
        dist = N.conta("ADD", dist, N.conta("MULTIPLY", N.conta("SUBTRACT", ruido(1.1, 5., r=.65), .5), 3.4))
        yf = centro_lote(0, LINHAS - 1)[1] - PASSO_LINHA / SEN_ELEV / 2
        dist = N.conta("ADD", dist, N.conta("MULTIPLY", N.conta("LESS_THAN", sx.outputs[1], yf), 9.))
        gasto = N.conta("MAXIMUM", N.faixa(dist, 7.0, 6.4), N.conta("MULTIPLY", N.faixa(ruido(.42, 5.), .56, .66), N.faixa(ruido(3., 5.), .35, .6)))
        g = N.mistura(N.faixa(ruido(2.4, 6., r=.7), .32, .68), esc(COR["grama"], .5), esc(COR["grama"], 1.05))
        g = N.mistura(N.faixa(ruido(.8, 5.), .47, .60), g, esc(COR["terra"], .6))
        c = N.mistura(gasto, c, g)
        bump = N.conta("ADD", N.conta("MULTIPLY", N.faixa(borda, .02, .2), N.conta("SUBTRACT", 1., gasto)), N.conta("MULTIPLY", ruido(12.), .25))
        forca = .35
    elif nome == "vidro":            # âmbar de dia: luz interna fraca, com manchas; cor de módulo não emite
        c = N.mistura(N.faixa(ruido(2.2), .35, .65), esc(cor, .5), esc(cor, 1.25))
        rug = .3
        if not novo:
            extra = {"Emission_Color": c, "Emission_Strength": .5}
    elif nome == "agua":
        c = N.mistura(N.faixa(ruido(1.6, 4.), .4, .65), esc(cor, .7), esc(cor, 1.5))
        rug, bump, forca = .12, ruido(5., 3.), .3
    elif nome == "luz":
        e = N.n("Emission", Color=cor, Strength=1.7)
        N.n("OutputMaterial", i0=e.outputs[0])
        return mat
    else:
        c = N.mistura(tom, esc(cor, .7), esc(cor, 1.2))
        rug = .6

    # oclusão: escurece encontros e frestas, com tom quente
    ao = N.n("AmbientOcclusion", {"samples": 6}, Distance=.45).outputs["AO"]
    if not nome.startswith("folha"):
        c = N.mistura(N.faixa(ao, .15, .85, .72, 0.), c, (.045, .03, .025), "MIX")
    norm = {}
    if bump is not None:
        norm = {"Normal": N.n("Bump", Strength=forca, Distance=.05, Height=bump).outputs[0]}
    b = N.n("BsdfPrincipled", Base_Color=c, Roughness=rug, Metallic=metal, **norm, **extra)
    N.n("OutputMaterial", i0=b.outputs[0])
    return mat


def criar(m, rot=0, nome="modelo"):
    objs = []
    for mat, (V, F, U, T) in m.g.items():
        me = bpy.data.meshes.new(f"{nome}_{mat}")
        me.from_pydata(V, [], F)
        uvl = me.uv_layers.new(name="UVMap")
        uvl.data.foreach_set("uv", np.array(U, dtype=np.float32).ravel())
        at = me.attributes.new("tom", "FLOAT", "FACE")
        at.data.foreach_set("value", np.array(T, dtype=np.float32))
        me.materials.append(material(mat))
        ob = bpy.data.objects.new(me.name, me)
        ob["mat"] = mat
        ob.rotation_euler.z = math.radians(rot)
        bpy.context.collection.objects.link(ob)
        objs.append(ob)
    return objs


# ------------------------------------------------------------------ cena única
def cena(largura, altura, unidades_larg, desloc, amostras, cpu=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.render.threads_mode, sc.render.threads = "FIXED", 4
    cy = sc.cycles
    if not cpu:
        p = bpy.context.preferences.addons["cycles"].preferences
        p.compute_device_type = "METAL"
        p.get_devices()
        for d in p.devices:
            d.use = d.type == "METAL"
        cy.device = "GPU"
    cy.samples, cy.use_adaptive_sampling, cy.adaptive_threshold = amostras, True, .02
    cy.use_denoising, cy.denoiser = True, "OPENIMAGEDENOISE"
    cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces = 4, 3, 2
    cy.sample_clamp_indirect, cy.seed = 4, 9
    sc.render.resolution_x, sc.render.resolution_y = largura, altura
    sc.render.film_transparent = True
    sc.render.image_settings.file_format, sc.render.image_settings.color_mode = "PNG", "RGBA"
    sc.view_settings.view_transform, sc.view_settings.look = "AgX", "AgX - Medium High Contrast"
    sc.view_settings.exposure = .12

    cam = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    cam.data.type, cam.data.sensor_fit, cam.data.ortho_scale = "ORTHO", "HORIZONTAL", unidades_larg
    olhar = Vector((0, COS_ELEV, -SEN_ELEV))
    cima = Vector((0, SEN_ELEV, COS_ELEV))
    cam.location = -olhar * 120 + cima * desloc
    cam.rotation_euler = olhar.to_track_quat("-Z", "Y").to_euler()
    cam.data.clip_end = 400
    sc.collection.objects.link(cam)
    sc.camera = cam

    sol = bpy.data.objects.new("sol", bpy.data.lights.new("sol", "SUN"))
    sol.data.energy, sol.data.color, sol.data.angle = 5.2, (1, .76, .48), math.radians(4)
    sol.rotation_euler = (-SOL).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(sol)
    w = sc.world = bpy.data.worlds.new("ceu")
    w.use_nodes = True
    N = Nos(w)
    z = N.n("SeparateXYZ", i0=N.n("TexCoord").outputs["Generated"]).outputs[2]
    c = N.mistura(N.faixa(z, -.1, .7), (.75, .60, .48), (.46, .60, .92))
    N.n("OutputWorld", i0=N.n("Background", Color=c, Strength=.52).outputs[0])
    return sc


def ler(caminho):
    im = bpy.data.images.load(caminho, check_existing=False)
    im.alpha_mode = "STRAIGHT"
    im.colorspace_settings.name = "Non-Color"
    a = np.empty(im.size[0] * im.size[1] * 4, dtype=np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(im.size[1], im.size[0], 4)
    bpy.data.images.remove(im)
    return a


def gravar(a, caminho):
    h, w = a.shape[:2]
    im = bpy.data.images.new("saida", w, h, alpha=True)
    im.colorspace_settings.name = "Non-Color"
    im.alpha_mode = "STRAIGHT"
    im.pixels.foreach_set(a.astype(np.float32).ravel())
    im.filepath_raw, im.file_format = caminho, "PNG"
    im.save()


def render_predio(nome, a):
    k = a.super
    sc = cena(a.res * k, a.res * k, CELULA, CELULA / 2 - BASE, a.amostras, a.cpu)
    m = PREDIOS[nome]()
    objs = criar(m, -45, nome)
    for o in objs:
        o.scale = [ESCALA.get(nome, 1)] * 3
    tmp = os.path.join(a.saida, f".{nome}")
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -.03))
    pl = bpy.context.object
    pl.is_shadow_catcher = True
    sc.render.filepath = tmp + "-t.png"
    bpy.ops.render.render(write_still=True)
    # segunda passada só para o alfa do objeto: a sombra é atenuada antes da borda
    pl.hide_render = True
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = 12, False, 0
    sc.render.filepath = tmp + "-o.png"
    bpy.ops.render.render(write_still=True)
    T, O = ler(tmp + "-t.png"), ler(tmp + "-o.png")
    os.remove(tmp + "-t.png")
    os.remove(tmp + "-o.png")
    h, w = T.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    x, y = (xx + .5) / w * CELULA - CELULA / 2, (yy + .5) / h * CELULA - BASE
    d = np.minimum.reduce([CELULA / 2 - np.abs(x), y + BASE, CELULA - BASE - y])
    f = np.clip((d - .15) / 1.2, 0, 1)
    f = f * f * (3 - 2 * f)
    ao = O[..., 3]
    alfa = np.maximum(ao, ao + (np.maximum(T[..., 3], ao) - ao) * f * .82)
    P = T[..., :3] * T[..., 3:4]                     # pré-multiplicado
    if k > 1:
        r = lambda q: q.reshape(h // k, k, w // k, k, -1).mean((1, 3))
        P, alfa = r(P), r(alfa)[..., 0]
    alfa[alfa < 2.5 / 255] = 0
    s = np.zeros((*alfa.shape, 4), np.float32)
    s[..., :3] = np.clip(P / np.maximum(alfa, 1e-4)[..., None], 0, 1) * (alfa > 0)[..., None]
    s[..., 3] = alfa
    borda = max(ao[:k].max(), ao[-k:].max(), ao[:, :k].max(), ao[:, -k:].max())
    if borda > .02:
        print(f"AVISO {nome} encosta na borda da imagem: reduza a ESCALA ou o modelo", file=sys.stderr, flush=True)
    gravar(s, os.path.join(a.saida, nome + ".png"))
    if a.glb:
        bpy.data.objects.remove(pl)
        exportar(objs, os.path.join(a.glb, nome + ".glb"))
    return sum(len(o.data.polygons) for o in objs)


def exportar(objs, caminho):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.data.materials[0] = material(o["mat"], True)
        o.rotation_euler.z, o.scale = 0, (1, 1, 1)
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=caminho, export_format="GLB", use_selection=True, export_apply=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                              export_draco_position_quantization=12, export_draco_normal_quantization=8, export_draco_texcoord_quantization=10,
                              export_texcoords=False, export_animations=False, export_cameras=False, export_lights=False)


def render_chao(a):
    W, H = CHAO_PT[0] * a.escala_chao, CHAO_PT[1] * a.escala_chao
    sc = cena(round(W), round(H), COLUNAS * CELULA, 0, a.amostras, a.cpu)
    sc.render.film_transparent = False
    sc.render.image_settings.color_mode = "RGB"
    objs = criar(chao(), 0, "city_ground")
    sc.render.filepath = os.path.join(a.saida, "city_ground.png")
    bpy.ops.render.render(write_still=True)
    pt = CHAO_PT[0] / COLUNAS
    grade = {"imagem": "city_ground.png", "tamanho_pt": CHAO_PT, "tamanho_px": [round(W), round(H)], "lote_pt": pt, "colunas": COLUNAS, "linhas": LINHAS,
             "nota": "centro = ponto do chão no centro do losango; celula = quadrado do prédio (canto superior esquerdo e lado), em pt a 412 de largura",
             "lotes": [{"lote": l * COLUNAS + c + 1, "coluna": c, "linha": l, "centro_pt": [round((c + .5) * pt, 2), round((l * PASSO_LINHA / CELULA + 1 - BASE / CELULA) * pt, 2)],
                        "celula_pt": [round(c * pt, 2), round(l * PASSO_LINHA / CELULA * pt, 2), pt]} for l in range(LINHAS) for c in range(COLUNAS) if l * COLUNAS + c < LOTES]}
    json.dump(grade, open(os.path.join(a.saida, "grade.json"), "w"), ensure_ascii=False, indent=1)
    if a.glb:
        exportar(objs, os.path.join(a.glb, "city_ground.glb"))
    return sum(len(o.data.polygons) for o in objs)


TIPOS = {"pedra", "bloco", "telha", "madeira", "tabua", "palha", "reboco", "folha", "pano", "metal", "terra", "grama", "agua", "vidro", "luz"}
FALHAS = {}              # módulo -> erro resumido
ORIGEM = {}              # prédio -> arquivo do módulo


def carregar_modulos():
    """Lê predios/*.py. O erro de um módulo não afeta os outros nem os prédios deste arquivo."""
    sys.dont_write_bytecode = True
    aqui = os.path.dirname(os.path.abspath(__file__))
    if aqui not in sys.path:
        sys.path.insert(0, aqui)          # um módulo pode importar outro como predios.nome
    if "castelo" not in sys.modules:      # o Blender executa este arquivo como __main__
        eu = types.ModuleType("castelo")
        eu.__dict__.update({k: v for k, v in globals().items() if k != "__name__"})   # mesmas classes e dicionários
        sys.modules["castelo"] = eu
    for f in sorted(glob.glob(os.path.join(aqui, "predios", "*.py"))):
        nome = os.path.basename(f)[:-3]
        if nome.startswith("_"):
            continue
        try:
            esp = importlib.util.spec_from_file_location("predios." + nome, f)
            mod = importlib.util.module_from_spec(esp)
            esp.loader.exec_module(mod)
            pr, co, ti = dict(mod.PREDIOS), dict(getattr(mod, "COR", {})), dict(getattr(mod, "TIPO", {}))
            if mod.__dict__.get("COR") is COR:
                co = {}                   # o módulo só importou a paleta
            if mod.__dict__.get("TIPO") is TIPO:
                ti = {}
            if mod.PREDIOS is PREDIOS:
                raise ValueError("o módulo não define o próprio PREDIOS")
            rep = [k for k in pr if k in PREDIOS] + [k for k in co if k in COR and COR[k] != co[k]]
            if rep:
                raise ValueError(f"nome já usado: {', '.join(rep)}")
            ruim = [f"{k}={v}" for k, v in ti.items() if v not in TIPOS or (k not in co and k not in COR)]
            if ruim:
                raise ValueError(f"TIPO inválido ou sem cor: {', '.join(ruim)}")
        except (Exception, SystemExit) as e:
            FALHAS[nome] = f"{type(e).__name__}: {e}"
            print(f"AVISO módulo predios/{nome}.py ignorado: {FALHAS[nome]}", file=sys.stderr, flush=True)
            continue
        PREDIOS.update(pr)
        COR.update(co)
        TIPO.update(ti)
        if getattr(mod, "ESCALA", None) is not ESCALA:
            ESCALA.update(getattr(mod, "ESCALA", {}))
        ORIGEM.update({k: f for k in pr})


def proveniencia(nome, a, seg):
    """nome.prompt.md ao lado do PNG."""
    sha = lambda f: hashlib.sha256(open(f, "rb").read()).hexdigest()[:16]
    aqui = os.path.abspath(__file__)
    fontes = [aqui] + ([ORIGEM[nome]] if nome in ORIGEM else [])
    raiz = os.path.dirname(os.path.dirname(os.path.dirname(aqui)))
    desc = (PREDIOS[nome].__doc__ or "Prédio do Castle Royale.").strip().splitlines()[0]
    linhas = [f"# {nome}.png", "", desc, "",
              "- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros",
              "- **Script:** " + ", ".join(f"`CastleRoyale/{os.path.relpath(f, raiz)}` (SHA-256 começa em `{sha(f)}`)" for f in fontes),
              f"- **Blender:** {bpy.app.version_string}, Cycles na {'CPU, 4 threads' if a.cpu else 'GPU'}, denoise OpenImageDenoise",
              f"- **Data:** {datetime.date.today().isoformat()}",
              f"- **Parâmetros:** `{nome} --res {a.res} --super {a.super} --amostras {a.amostras}{' --cpu' if a.cpu else ''} --saida PASTA`",
              f"- **Saída:** {a.res}x{a.res} RGBA, renderizado em {a.res * a.super} e reduzido; sombra no alfa",
              f"- **Tempo do render:** {seg:.1f} s",
              "- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa", ""]
    open(os.path.join(a.saida, nome + ".prompt.md"), "w").write("\n".join(linhas))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("alvos", nargs="+", help="nomes dos prédios (deste arquivo ou de predios/), chao ou tudo")
    p.add_argument("--saida", required=True)
    p.add_argument("--res", type=int, default=512)
    p.add_argument("--super", type=int, default=2, help="superamostragem por eixo")
    p.add_argument("--amostras", type=int, default=48)
    p.add_argument("--escala-chao", type=float, default=2)
    p.add_argument("--glb", help="pasta para exportar os .glb")
    p.add_argument("--cpu", action="store_true")
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    os.makedirs(a.saida, exist_ok=True)
    if a.glb:
        os.makedirs(a.glb, exist_ok=True)
    carregar_modulos()
    alvos = [*PREDIOS, "chao"] if a.alvos == ["tudo"] else a.alvos
    faltam = [x for x in alvos if x != "chao" and x not in PREDIOS]
    if faltam:
        quebrados = "".join(f"\n  predios/{k}.py não carregou: {v}" for k, v in FALHAS.items())
        sys.exit(f"ERRO prédio não encontrado: {', '.join(faltam)}\n  disponíveis: {', '.join(PREDIOS)}, chao{quebrados}")
    erros = []
    for alvo in alvos:
        t = time.time()
        try:
            n = render_chao(a) if alvo == "chao" else render_predio(alvo, a)
        except Exception:
            traceback.print_exc()
            erros.append(alvo)
            continue
        if alvo != "chao":
            proveniencia(alvo, a, time.time() - t)
        print(f"PRONTO {alvo} faces={n} tempo={time.time() - t:.1f}s", flush=True)
    if erros or (a.alvos == ["tudo"] and FALHAS):
        sys.exit(f"ERRO sem render: {', '.join(erros) or 'módulos ' + ', '.join(FALHAS)}")


if __name__ == "__main__":
    main()
