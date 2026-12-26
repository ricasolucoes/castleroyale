"""Pedreira: frente de corte em bancadas de calcário, blocos lavrados com marcas de broca e pó, e guindaste de madeira.

Também tem o talhe de rocha (solido, rocha) que a Mina de ferro usa."""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

from castelo import Malha, Nos, capim, esc

COR = {
    "quarry_rocha": (.70, .565, .375),
    "quarry_bloco": (.86, .77, .62),
    "quarry_viga": (.088, .040, .019),
    "quarry_corda": (.62, .47, .27),
    "quarry_corda_escura": (.30, .19, .085),
    "quarry_ferro": (.07, .07, .08),
    "quarry_furo": (.27, .20, .125),
    "quarry_terra": (.16, .095, .045),
    "quarry_calcario": (.44, .36, .25),
    "quarry_talhado": (.62, .54, .41),
    "quarry_relva": (.105, .15, .04),
    "quarry_po": (.33, .255, .165),
    "quarry_lenho": (.062, .034, .019),
    "quarry_lenho_claro": (.115, .064, .034),
}
TIPO = {"quarry_viga": "madeira", "quarry_terra": "terra", "quarry_po": "terra", "quarry_lenho": "madeira", "quarry_lenho_claro": "madeira"}


def _material_rocha(nome):
    """Rocha cortada: veios horizontais, sem o desenho de tijolo da "pedra" do kit."""
    if nome in bpy.data.materials:
        return
    mat = bpy.data.materials.new(nome)
    mat.use_nodes = True
    N, cor = Nos(mat), COR[nome]
    pos = N.n("NewGeometry").outputs["Position"]
    tom = N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"]
    ruido = lambda e, d=3.: N.n("TexNoise", Vector=pos, Scale=e, Detail=d).outputs[0]
    veio = N.n("TexNoise", Vector=N.n("Mapping", i0=pos, Scale=(.9, .9, 6.)).outputs[0], Scale=1.5, Detail=4.).outputs[0]
    c = N.mistura(tom, esc(cor, .78), esc(cor, 1.12))
    c = N.mistura(N.faixa(veio, .45, .70, 0, .30 if nome == "quarry_rocha" else .12), c, (cor[0] * .62, cor[1] * .55, cor[2] * .46))
    c = N.mistura(N.faixa(ruido(8.), .52, .75, 0, .4), c, esc(cor, .55))
    ao = N.n("AmbientOcclusion", {"samples": 6}, Distance=.45).outputs["AO"]
    c = N.mistura(N.faixa(ao, .15, .85, .72, 0.), c, (.045, .03, .025))
    alt = N.conta("ADD", N.conta("MULTIPLY", veio, .8), N.conta("MULTIPLY", ruido(11., 5.), .5))
    b = N.n("BsdfPrincipled", Base_Color=c, Roughness=.9, Normal=N.n("Bump", Strength=.5, Distance=.05, Height=alt).outputs[0])
    N.n("OutputMaterial", i0=b.outputs[0])


def pedregulho(m, x, y, z, r, mat="quarry_rocha", achata=.75):
    """Pedra facetada irregular, meio enterrada."""
    n, k = 7, 4
    V, F = [], []
    for i in range(k + 1):
        t = math.pi * i / k
        for j in range(n):
            a = 2 * math.pi * (j + .5 * (i % 2)) / n
            q = r * (m.r.uniform(.8, 1.15) if 0 < i < k else 1)
            V.append((x + q * math.sin(t) * math.cos(a), y + q * math.sin(t) * math.sin(a), z + q * achata * math.cos(t) + r * achata * .45))
    for i in range(k):
        for j in range(n):
            l = (j + 1) % n
            F.append((i * n + j, (i + 1) * n + j, (i + 1) * n + l, i * n + l))
    m.faces(mat, V, F)


def anel(m, mat, x, y, z, r, e, n=22):
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        m.viga(mat, (x + r * math.cos(a), y, z + r * math.sin(a)), (x + r * math.cos(b), y, z + r * math.sin(b)), e, .5)



def picareta(m, a, b, e=.085, t=1.):
    """Cabo de a (chão) até b (cabeça), cabeça de ferro no plano da tela, de tamanho t."""
    a, b = Vector(a), Vector(b)
    m.viga("madeira_clara", a, b, e)
    l = (b - a).normalized().cross(Vector((1, -1, 0)).normalized()).normalized()
    c = (b - a).normalized()
    for s in (-1, 1):
        m.viga("quarry_ferro", b - c * .06 * t, b + l * s * .27 * t - c * .1 * t, .11 * t)
        m.viga("quarry_ferro", b + l * s * .25 * t - c * .09 * t, b + l * s * .5 * t - c * .24 * t, .07 * t)


# ------------------------------------------------------------------ talhe de rocha
def _hash(i, j, k, s=0):
    """Sorteio fixo de 0 a 1 por célula inteira."""
    n = (i * 73856093 ^ j * 19349663 ^ k * 83492791 ^ (s + 7) * 2654435761) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535


def ruido(P, s=0, oitavas=3):
    """Ruído de valor de 0 a 1 nos pontos P (n, 3)."""
    r, peso, total = 0, 1., 0
    for o in range(oitavas):
        Q = P * 2 ** o + 13.7 * o
        I = np.floor(Q).astype(np.int64)
        f = Q - I
        f = f * f * (3 - 2 * f)
        v = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    w = np.where(a, f[:, 0], 1 - f[:, 0]) * np.where(b, f[:, 1], 1 - f[:, 1]) * np.where(c, f[:, 2], 1 - f[:, 2])
                    v = v + w * _hash(I[:, 0] + a, I[:, 1] + b, I[:, 2] + c, s + o)
        r, total, peso = r + v * peso, total + peso, peso * .5
    return r / total


def celulas(P, s=0):
    """Voronoi em P: distância à divisa com o bloco vizinho, sorteio do bloco e uma rampa que inclina a face dele."""
    I = np.floor(P).astype(np.int64)
    d1 = np.full(len(P), 9.)
    d2, quem, rampa = d1.copy(), np.zeros(len(P)), np.zeros(len(P))
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                J = I + (a, b, c)
                C = J + np.stack([.12 + .76 * _hash(J[:, 0], J[:, 1], J[:, 2], s + q) for q in range(3)], 1)
                d = np.linalg.norm(P - C, axis=1)
                perto = d < d1
                d2 = np.where(perto, d1, np.minimum(d2, d))
                quem = np.where(perto, _hash(J[:, 0], J[:, 1], J[:, 2], s + 9), quem)
                g = np.stack([_hash(J[:, 0], J[:, 1], J[:, 2], s + 20 + q) * 2 - 1 for q in range(3)], 1)
                rampa = np.where(perto, ((P - C) * g).sum(1), rampa)
                d1 = np.where(perto, d, d1)
    return d2 - d1, quem, rampa


def solido(partes, voxel, alisa=0):
    """Une sólidos fechados (vértices, faces) numa malha só, de quadros do tamanho do voxel. Devolve V, F e normais."""
    V, F = [], []
    for v, f in partes:
        F += [tuple(len(V) + i for i in q) for q in f]
        V += [tuple(p) for p in v]
    me = bpy.data.meshes.new("talhe")
    me.from_pydata(V, [], F)
    ob = bpy.data.objects.new("talhe", me)
    bpy.context.collection.objects.link(ob)
    r = ob.modifiers.new("une", "REMESH")
    r.mode, r.voxel_size, r.adaptivity = "VOXEL", voxel, 0
    if alisa:
        a = ob.modifiers.new("alisa", "SMOOTH")
        a.factor, a.iterations = .5, alisa
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    q = ev.to_mesh()
    P, N = np.empty(len(q.vertices) * 3), np.empty(len(q.vertices) * 3)
    q.vertices.foreach_get("co", P)
    q.vertices.foreach_get("normal", N)
    F = [tuple(p.vertices) for p in q.polygons]
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return P.reshape(-1, 3), F, N.reshape(-1, 3)


def por(m, mat, V, F, tons):
    """Põe na Malha uma peça já pronta, com um tom por vértice."""
    v0, fs, uvs, ts = m.g.setdefault(mat, ([], [], [], []))
    base = len(v0)
    M = np.array(m.M)
    v0.extend(map(tuple, V @ M[:3, :3].T + M[:3, 3]))
    for f in F:
        fs.append(tuple(base + i for i in f))
        uvs.extend((V[i][0], V[i][1]) for i in f)
        ts.append(float(sum(tons[i] for i in f) / len(f)))


def cubo(x, y, z, sx, sy, sz, r=None, torto=0., afina=0.):
    """Paralelepípedo para solido(): (x, y, z) = centro da base; torto desloca cada canto, afina estreita o alto."""
    j = (lambda: r.uniform(-torto, torto)) if r else (lambda: 0)
    V = [(x + a * sx / 2 * (1 - afina * c) + j(), y + b * sy / 2 * (1 - afina * c) + j(), z + c * sz + (j() if c else 0))
         for c in (0, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return V, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def rocha(m, mat, partes, voxel=.05, s=1, cam=.36, mergulho=(0., 0.), amp=.06, bloco=(.7, .7, .55), fenda=.06, rugas=.035, broca=0., faceta=0., livre=None):
    """Rocha viva: une as partes e talha estratos (cam = espessura, mergulho = inclinação), blocos entre fendas e rugas.

    broca = fundura das meias-canas de furo nas faces cortadas; livre(V) = pontos a tirar da malha (boca de túnel);
    faceta = quanto a face de cada bloco se inclina."""
    V, F, N = solido(partes, voxel)
    st = V[:, 2] + V[:, 0] * mergulho[0] + V[:, 1] * mergulho[1] + .22 * (ruido(V * .8, s, 2) - .5)
    q = st / cam + .30 * np.sin(st * 2.3 + s)
    k = np.floor(q).astype(np.int64)
    f = q - k
    hk = _hash(k, k * 0, k * 0, s)
    lado = 1 - N[:, 2] ** 2
    junta = np.exp(-(np.minimum(f, 1 - f) * cam / .036) ** 2)
    B = np.stack([V[:, 0] / bloco[0] + hk * 5, V[:, 1] / bloco[1] + hk * 3, st / bloco[2]], 1) + .25 * (ruido(V * 2.1, s + 3, 2) - .5)[:, None]
    div, quem, rampa = celulas(B, s)
    racha = np.exp(-(div * min(bloco) / .035) ** 2)
    corte = np.maximum(junta * .75, racha)
    miudo = ruido(V * 6.5, s + 5, 3) - .5
    d = amp * (hk - .5) * 2 * lado + amp * 1.1 * (quem - .5) * 2 * (.35 + .65 * lado) + rugas * 2 * miudo + faceta * rampa - fenda * corte * (.35 + .65 * lado)
    tom = .5 + .62 * (hk - .5) + .46 * (quem - .5) + .25 * miudo - .42 * corte
    if broca:
        u = np.where(np.abs(N[:, 1]) > np.abs(N[:, 0]), V[:, 0], V[:, 1])
        cana = (1 - np.abs(np.sin(np.pi * u / .15))) ** 1.5 * lado * (quem > .38)
        d -= broca * cana
        tom -= .42 * cana
    V = V + N * d[:, None]
    if livre is not None:
        fora = livre(V)
        F = [t for t in F if not any(fora[i] for i in t)]
    por(m, mat, V, F, np.clip(tom, 0, 1))


def material_rocha_viva(nome, claro, medio, escuro, mancha, forca=.35, poeira=None, verde=0., base=(.05, .036, .024)):
    """Rocha: tom por estrato e bloco, faixas finas, escorridos da cor mancha, pó (ou relva, verde = 0 a 1) no que olha para cima e pé escurecido."""
    if nome in bpy.data.materials:
        return
    mat = bpy.data.materials.new(nome)
    mat.use_nodes = True
    N = Nos(mat)
    geo = N.n("NewGeometry")
    pos = geo.outputs["Position"]
    tom = N.n("Attribute", {"attribute_name": "tom"}).outputs["Fac"]
    rd = lambda e, d=3., sc=(1., 1., 1.): N.n("TexNoise", Vector=N.n("Mapping", i0=pos, Scale=sc).outputs[0], Scale=e, Detail=d, Roughness=.62).outputs[0]
    c = N.mistura(N.faixa(tom, .05, .5), escuro, medio)
    c = N.mistura(N.faixa(tom, .5, .95), c, claro)
    faixa = rd(1.6, 4., (.7, .7, 7.))                      # estratos finos
    c = N.mistura(N.faixa(faixa, .50, .66, 0, .5), c, escuro)
    c = N.mistura(N.faixa(rd(9., 5.), .50, .72, 0, .45), c, esc(medio, .5))
    c = N.mistura(N.faixa(rd(13., 4.), .56, .72, 0, .4), c, claro)
    escorre = N.conta("MULTIPLY", N.faixa(rd(2.4, 4., (1., 1., .22)), .48, .66), N.faixa(rd(.8, 2.), .42, .60))
    c = N.mistura(N.conta("MULTIPLY", escorre, forca), c, mancha)
    sep = N.n("SeparateXYZ", i0=geo.outputs["Normal"]).outputs[2]
    z = N.n("SeparateXYZ", i0=pos).outputs[2]
    if poeira:
        c = N.mistura(N.conta("MULTIPLY", N.faixa(sep, .55, .95), N.faixa(rd(3.2, 4.), .32, .62, .25, .8)), c, poeira)
    if verde:
        g = N.mistura(N.faixa(rd(4., 4.), .35, .65), (.045, .068, .018), (.135, .155, .045))
        c = N.mistura(N.conta("MULTIPLY", N.faixa(sep, .45, .8), N.faixa(rd(1.5, 5.), .46, .56, 0, verde)), c, g)
    c = N.mistura(N.conta("MULTIPLY", N.faixa(z, 0., .55, .7, 0.), N.faixa(rd(3.), .3, .6, .4, 1.)), c, base)
    ao = N.n("AmbientOcclusion", {"samples": 6}, Distance=.4).outputs["AO"]
    c = N.mistura(N.faixa(ao, .2, .85, .85, 0.), c, esc(escuro, .22))
    alt = N.conta("ADD", N.conta("MULTIPLY", faixa, .7), rd(12., 6.))
    b = N.n("BsdfPrincipled", Base_Color=c, Roughness=.93, Specular_IOR_Level=.2, Normal=N.n("Bump", Strength=.55, Distance=.05, Height=alt).outputs[0])
    N.n("OutputMaterial", i0=b.outputs[0])


def material_relva():
    """Torrão: relva em cima, terra com raízes na beira."""
    if "quarry_relva" in bpy.data.materials:
        return
    mat = bpy.data.materials.new("quarry_relva")
    mat.use_nodes = True
    N = Nos(mat)
    geo = N.n("NewGeometry")
    rd = lambda e, d=4.: N.n("TexNoise", Vector=geo.outputs["Position"], Scale=e, Detail=d).outputs[0]
    g = N.mistura(N.faixa(rd(2.2, 5.), .35, .65), (.05, .078, .02), (.14, .175, .05))
    g = N.mistura(N.faixa(rd(9.), .5, .75, 0, .5), g, (.17, .15, .06))
    t = N.mistura(rd(7.), (.075, .045, .024), (.20, .125, .065))
    c = N.mistura(N.faixa(N.n("SeparateXYZ", i0=geo.outputs["Normal"]).outputs[2], .25, .6), t, g)
    b = N.n("BsdfPrincipled", Base_Color=c, Roughness=.95, Specular_IOR_Level=.1, Normal=N.n("Bump", Strength=.8, Distance=.05, Height=rd(13., 6.)).outputs[0])
    N.n("OutputMaterial", i0=b.outputs[0])


# ------------------------------------------------------------------ pedreira
def materiais():
    material_rocha_viva("quarry_calcario", (.56, .475, .345), (.40, .325, .225), (.17, .125, .08), (.30, .155, .055), .6, poeira=(.55, .475, .355))
    material_rocha_viva("quarry_talhado", (.72, .64, .50), (.60, .515, .385), (.34, .27, .185), (.42, .28, .14), .3, poeira=(.74, .67, .54), base=(.20, .145, .09))
    material_relva()


def pedra_lavrada(m, x, y, z, s, rot=0, broca=.03):
    """Bloco tirado da frente: arestas lascadas, meias-canas da broca e face áspera."""
    a, b, c = s
    n = m.r.randrange(999)
    P = [cubo(0, 0, 0, a, b, c, m.r, .02)]
    V, F, N = solido(P, .034)
    lado = 1 - N[:, 2] ** 2
    u = np.where(np.abs(N[:, 1]) > np.abs(N[:, 0]), V[:, 0], V[:, 1])
    cana = (1 - np.abs(np.sin(np.pi * u / .125))) ** 1.5 * lado * (V[:, 2] > c * .35)
    aresta = (np.abs(V[:, 0]) > a / 2 - .09).astype(int) + (np.abs(V[:, 1]) > b / 2 - .09) + (V[:, 2] > c - .09)
    lasca = np.where(aresta >= 2, np.clip(ruido(V * 4.5, n, 2) - .52, 0, 1), 0)
    miudo = ruido(V * 8, n + 3, 3) - .5
    largo = ruido(V * 2.2, n + 5, 2) - .5
    V = V + N * (miudo * .035 + largo * .045 - broca * cana - .15 * lasca)[:, None]
    with m.em(x, y, z, rot):
        por(m, "quarry_talhado", V, F, np.clip(.55 + miudo * .5 + largo * .5 - .45 * cana + m.r.uniform(-.15, .15), 0, 1))


def frente(m, pisos, s, topo=()):
    """Frente de corte. pisos = retângulos (a0, a1, b0, b1, z0, z1), a = distância do lado -X e b = do lado +Y;
    cada um vira blocos de altura desencontrada, com alguns já tirados da beira. topo = torrões de relva (a, b, la, lb, z)."""
    R, P = m.r, []
    for a0, a1, b0, b1, z0, z1 in pisos:
        P.append(cubo((a0 + a1) / 2 - 2.8, 2.8 - (b0 + b1) / 2, z0 - .1 * (z0 > 0), a1 - a0 - .06, b1 - b0 - .06, z1 - z0 - .1, R, .05))
        na, nb = max(1, round((a1 - a0) / .62)), max(1, round((b1 - b0) / .62))
        for i in range(na):
            for j in range(nb):
                h = z1 - z0 + R.choice((0, 0, .05, -.07, .1))
                if (i == na - 1 or j == nb - 1) and R.random() < .28:     # bloco já tirado: fica o degrau
                    h *= R.uniform(.45, .7)
                la, lb = (a1 - a0) / na, (b1 - b0) / nb
                P.append(cubo(a0 + (i + .5) * la - 2.8 + R.uniform(0, .07), 2.8 - b0 - (j + .5) * lb - R.uniform(0, .07), z0 - .05, la + .02, lb + .02, h + .05, R, .025))
    rocha(m, "quarry_calcario", P, .05, s, cam=.42, amp=.045, bloco=(.85, .85, .6), fenda=.055, rugas=.028, broca=.045)
    T = []
    for a, b, la, lb, z in topo:                          # torrões desencontrados: a beira da relva sai recortada
        na, nb = max(1, round(la / .3)), max(1, round(lb / .3))
        for i in range(na):
            for j in range(nb):
                beira = i == na - 1 or j == nb - 1
                if beira and R.random() < .35:
                    continue
                T.append(cubo(a + (i + .5) * la / na - 2.8, 2.8 - b - (j + .5) * lb / nb, z - .14, la / na * 1.25, lb / nb * 1.25, R.uniform(.19, .24) if beira else R.uniform(.24, .34), R, .05, .12))
    if T:
        V, F, N = solido(T, .06, 1)
        onda = ruido(V * 1.7, s + 20, 3) - .5
        por(m, "quarry_relva", V + N * (onda * .22 + (ruido(V * 7, s, 2) - .5) * .09)[:, None], F, np.full(len(V), .5))
        for a, b, la, lb, z in topo:
            for _ in range(int(26 * la * lb) + 4):
                with m.em(a + R.uniform(.05, la - .05) - 2.8, 2.8 - b - R.uniform(.05, lb - .05), z + .17, 0, R.uniform(1., 1.7)):
                    capim(m, .2, 2)


def entulho(m, L, mat="quarry_calcario"):
    """Pedras irregulares caídas (x, y, z, raio)."""
    P = [cubo(x, y, z - r * .3, r * 1.7 * m.r.uniform(.8, 1.2), r * 1.5 * m.r.uniform(.8, 1.2), r * 1.4 * m.r.uniform(.8, 1.2), m.r, r * .35, .25) for x, y, z, r in L]
    V, F, N = solido(P, .04)
    miudo = ruido(V * 5, len(L), 3) - .5
    por(m, mat, V + N * (miudo * .09)[:, None], F, np.clip(.55 + miudo, 0, 1))


def tora(m, mat, a, b, r=.07, tom=None):
    """Pau roliço entre dois pontos, mais fino na ponta."""
    a, b = Vector(a), Vector(b)
    antes = m.M
    m.M = antes @ Matrix.Translation(a) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    m.cil(mat, (0, 0, 0), r, r * .82, (b - a).length, 9, tom=tom)
    m.M = antes


def corda(m, a, b, e=.03):
    tora(m, "quarry_corda", a, b, e)


def lingada(m, x, z, s, topo):
    """Bloco pendurado em (x, z) por duas lingas que se juntam no gancho, e o cabo até topo."""
    a, b, c = s
    pedra_lavrada(m, x, 0, z, s, 8)
    g = z + c + .42
    for q in (-.27, .27):
        m.caixa("quarry_corda_escura", (x + q * a, 0, z - .03), (.05, b + .09, c + .06), .01)
        for y in (-b * .47, b * .47):
            corda(m, (x + q * a, y, z + c), (x, 0, g), .022)
    m.bola("quarry_ferro", (x, 0, g + .02), .07, 8)
    corda(m, (x, 0, g), (x, 0, topo), .028)


def cabrilha(m, h=2.5):
    """Tripé de paus roliços com moitão e sarilho: o guindaste do nível 1."""
    L = "quarry_lenho_claro"
    for x, y in ((-1.05, -.55), (1.05, -.55), (.0, .95)):
        tora(m, L, (x, y, 0), (-x * .07, -y * .07, h + .12), .125)
    for z in (h - .12, h - .04, h + .03):
        m.cil("quarry_corda", (0, 0, z), .13, .13, .055, 10)
    t = .30
    tora(m, "quarry_lenho", (-1.05 * (1 - t) - .16, -.55 * (1 - t), h * t), (1.05 * (1 - t) + .16, -.55 * (1 - t), h * t), .11)
    m.cil("quarry_corda", (0, 0, h - .34), .08, .08, .2, 10)
    for q in (-1, 1):                          # manivelas do sarilho
        x = q * (1.05 * (1 - t) + .13)
        m.viga("quarry_lenho", (x, -.55 * (1 - t) - .24, h * t - .1), (x, -.55 * (1 - t) + .24, h * t + .1), .05)
    corda(m, (0, -.38, h * t), (0, 0, h - .3), .022)
    lingada(m, 0, .5, (.88, .66, .56), h - .3)


def grua(m, alt, alcance, esp, s, zb, roda=0.):
    """Guindaste de lança no plano XZ: soleira em cruz, mastro com escoras, lança inclinada, e sarilho ou roda de tração."""
    v, c = "quarry_lenho", "quarry_lenho_claro"
    for rot in (0, 90):                        # soleira em cruz e escoras
        with m.em(rot=rot):
            m.caixa(v, (0, 0, .02 + .001 * rot), (2.1, esp * .95, esp * .85), .03)
            for q in (-1, 1):
                m.viga(v, (q * .9, 0, esp * .8), (q * esp * .3, 0, alt * .36), esp * .52)
    m.caixa(v, (0, 0, .1), (esp, esp, alt), .03)
    for z in (alt * .36, alt * .70, alt - .05):
        m.caixa("quarry_ferro", (0, 0, z), (esp + .05, esp + .05, .07), .012)
    z0, z1, ca = alt * .74, alt + .30, -.62
    Z = lambda x: z0 + (z1 - z0) * x / alcance
    for y in (-1, 1):
        y *= esp / 2 + .055
        m.viga(c, (ca, y, Z(ca)), (alcance + .16, y, Z(alcance + .16)), esp * .55)
        m.viga(v, (0, y, alt * .46), (alcance * .55, y, Z(alcance * .55)), esp * .42)
    for x in (ca + .08, alcance * .55, alcance * .8):
        m.caixa(v, (x, 0, Z(x) - .05), (.1, esp + .28, .1), .015)
    corda(m, (0, 0, alt + .08), (alcance, 0, z1 + .06), .026)
    corda(m, (0, 0, alt + .08), (ca, 0, Z(ca) + .06), .026)
    anel(m, "quarry_ferro", alcance, 0, z1 - .02, .12, .055, 12)
    lingada(m, alcance, zb, s, z1 - .1)
    if roda:
        x, z = -esp / 2 - roda * .35, roda + .14
        with m.em(0, -.62, 0):
            roda_tracao(m, x, z, roda, .5, v)
        corda(m, (x, -.2, z + .1), (alcance * .5, 0, Z(alcance * .5) + .1), .026)
    else:
        z = .82                                # sarilho preso ao mastro
        tora(m, c, (-.0, -.62, z), (0, .62, z), .10)
        for y in (-.5, .5):
            for a in (.5, 2.07):
                m.viga(c, (-.3 * math.cos(a), y, z - .3 * math.sin(a)), (.3 * math.cos(a), y, z + .3 * math.sin(a)), .045)
        corda(m, (.09, -.25, z), (alcance * .5, 0, Z(alcance * .5) + .1), .022)


def roda_tracao(m, x, z, r, larg=.6, v="quarry_viga"):
    """Roda em que se anda por dentro: dois aros, travessas e raios, entre dois cavaletes."""
    for s in (-1, 1):
        y = s * larg / 2
        anel(m, v, x, y, z, r, .085)
        for i in range(4):
            a = math.pi * i / 4 + .2
            m.viga(v, (x - r * math.cos(a), y, z - r * math.sin(a)), (x + r * math.cos(a), y, z + r * math.sin(a)), .06)
        for q in (-1, 1):
            m.viga(v, (x + q * r * .62, y + s * .17, 0), (x, y + s * .17, z + .1), .10)
    n = 26
    for i in range(n):                   # piso da roda
        a = 2 * math.pi * i / n
        m.viga(v, (x + r * .97 * math.cos(a), -larg / 2, z + r * .97 * math.sin(a)), (x + r * .97 * math.cos(a), larg / 2, z + r * .97 * math.sin(a)), .065)
    m.viga(v, (x, -larg / 2 - .28, z), (x, larg / 2 + .28, z), .13)


def treno(m, x, y, rot, s=(.8, .56, .46)):
    """Trenó de arrasto com um bloco lavrado."""
    with m.em(x, y, 0, rot):
        for q in (-.26, .26):
            m.caixa("quarry_lenho", (0, q, 0), (1.35, .1, .13), .025)
        for q in (-.42, 0, .42):
            m.caixa("quarry_lenho_claro", (q, 0, .13), (.15, .72, .06), .015)
        pedra_lavrada(m, 0, 0, .19, s, 3)
        for q in (-.24, .24):
            corda(m, (.64, q, .1), (1.1, 0, .03), .022)


def escada(m, x, y, z0, d):
    """Escada de mão encostada na face de uma bancada em y, virada para -Y."""
    p = lambda t: (y - .36 + .36 * t, z0 + d * t)
    for q in (-.14, .14):
        tora(m, "quarry_lenho_claro", (x + q, *p(0)), (x + q, *p(1.18)), .034)
    n = max(4, round(d / .2))
    for i in range(n):
        t = (i + .6) / n * 1.1
        tora(m, "quarry_lenho_claro", (x - .18, *p(t)), (x + .18, *p(t)), .024)


def ferramentas(m, x, y):
    """Picareta e alavanca encostadas num bloco em (x, y), do lado -Y."""
    picareta(m, (x - .1, y - .42, .02), (x - .02, y - .02, .74), .045, .55)
    m.viga("quarry_ferro", (x + .22, y - .4, .02), (x + .16, y + .02, .8), .035)


def chao(m, livre, montes=()):
    """Pó de pedra no piso, lascas, montes de cavaco e capim na beira. livre(x, y) = piso sem nada em cima."""
    R = m.r
    m.caixa("quarry_po", (0, 0, -.02), (5.9, 5.9, .05), .02)
    pedra = lambda x, y, z, r: pedregulho(m, x, y, z - r * .3, r, "quarry_talhado", R.uniform(.6, .9))
    for _ in range(150):
        x, y = R.uniform(-2.6, 2.6), R.uniform(-2.6, 2.5)
        if livre(x, y):
            pedra(x, y, 0, R.uniform(.025, .075))
    for x, y, r in montes:
        m.cil("quarry_po", (x, y, 0), r * .95, r * .1, r * .45, 12, tom=.6)
        for _ in range(70):
            t, a = R.random() ** .6, R.uniform(0, 6.28)
            pedra(x + r * 1.1 * t * math.cos(a), y + r * 1.1 * t * math.sin(a), r * .5 * (1 - t), R.uniform(.035, .10))
    capim(m, 5.5, 170, lambda x, y: max(abs(x), abs(y)) < 2.25 or not livre(x, y))
    m.meio_fio(5.9)


def fora_de(pisos, mais=()):
    """livre(x, y) para chao(): fora dos pisos da frente e dos círculos mais (x, y, raio)."""
    return lambda x, y: not any(a0 - .1 < x + 2.8 < a1 + .15 and b0 - .1 < 2.8 - y < b1 + .15 for a0, a1, b0, b1, *_ in pisos) and all(math.hypot(x - p, y - q) > r for p, q, r in mais)


def pedreira_1():
    """Frente baixa de calcário em duas bancadas, tripé de paus roliços com um bloco içado, trenó e cavacos de lavra."""
    m = Malha(71)
    materiais()
    A = [(0, 4.3, 0, 1.3, 0, .95), (0, 1.35, 0, 3.7, 0, .8), (1.3, 2.2, 1.25, 1.95, 0, .85), (0, 2.5, 0, .85, .9, 1.65), (0, .85, 0, 2.0, .75, 1.5)]
    chao(m, fora_de(A), ((-1.9, -1.35, .4),))
    frente(m, A, 11, ((0, 0, 2.1, .6, 1.62), (0, .6, .6, 1.2, 1.48), (2.9, 0, 1.2, .55, .95), (0, 2.6, .6, .9, .8)))
    entulho(m, [(-1.2, 1.35, 0, .2), (-.95, 1.2, 0, .13), (1.55, 1.45, 0, .17), (1.8, 1.35, 0, .1), (-1.3, -.7, 0, .16)])
    with m.em(1.0, -.45, 0, 45):
        cabrilha(m, 3.1)
    treno(m, 1.75, -1.75, 90)
    pedra_lavrada(m, -.55, -1.95, 0, (.74, .58, .46), 6)
    pedra_lavrada(m, .3, -2.15, 0, (.66, .54, .42), -9)
    ferramentas(m, -.55, -2.25)
    escada(m, .15, 1.5, 0, 1.0)
    return m


def pedreira_2():
    """Frente de corte com três bancadas altas, guindaste de lança com sarilho e blocos empilhados."""
    m = Malha(72)
    materiais()
    A = [(0, 4.7, 0, 1.6, 0, 1.1), (0, 1.65, 0, 4.3, 0, 1.0), (1.6, 2.7, 1.55, 2.3, 0, .95), (0, 3.5, 0, 1.1, 1.05, 2.0), (0, 1.15, 0, 3.0, .95, 1.85),
         (1.1, 1.75, 1.05, 1.75, .95, 1.9), (0, 2.2, 0, .7, 1.95, 2.8), (0, .7, 0, 1.75, 1.8, 2.65)]
    chao(m, fora_de(A, ((1.0, -.5, .5),)), ((-1.5, -1.75, .42),))
    frente(m, A, 23, ((0, 0, 1.9, .5, 2.76), (0, .5, .5, 1.0, 2.62), (2.4, 0, .95, .6, 1.98), (0, 2.0, .65, .85, 1.83), (3.8, 0, .85, .8, 1.1), (0, 3.3, .8, .9, 1.0)))
    entulho(m, [(-.9, 1.0, 0, .22), (-.65, .85, 0, .14), (1.95, 1.15, 0, .18), (-1.0, -1.0, 0, .17), (-1.55, 1.6, 1.0, .17)])
    with m.em(.95, -.45, 0, 45):
        grua(m, 4.7, 2.15, .32, (1.0, .74, .64), 1.5)
    for x, y, z, s, r in ((-.75, -2.15, 0, (.76, .58, .46), 5), (.1, -2.2, 0, (.72, .56, .44), -6), (-.35, -2.17, .45, (.7, .54, .42), 8)):
        pedra_lavrada(m, x, y, z, s, r)
    treno(m, 2.1, -1.9, 90)
    ferramentas(m, .1, -2.5)
    escada(m, .2, 1.22, 0, 1.15)
    escada(m, -.3, 1.78, 1.12, 1.0)
    pedra_lavrada(m, 1.35, 1.75, 1.13, (.55, .46, .38), 12)
    return m


def pedreira_3():
    """Paredão de cinco bancadas com relva no alto, guindaste grande movido por roda de tração e pátio de blocos lavrados."""
    m = Malha(73)
    materiais()
    A = [(0, 5.0, 0, 1.75, 0, 1.15), (0, 1.8, 0, 4.7, 0, 1.05), (1.7, 3.0, 1.7, 2.5, 0, 1.0), (0, 4.1, 0, 1.3, 1.1, 2.15), (0, 1.35, 0, 3.7, 1.0, 2.0),
         (1.3, 2.2, 1.25, 1.95, 1.0, 2.05), (0, 3.1, 0, .95, 2.1, 3.05), (0, 1.0, 0, 2.7, 1.95, 2.9), (.95, 1.5, .9, 1.45, 1.95, 2.95), (0, 2.0, 0, .62, 3.0, 3.75), (0, .62, 0, 1.6, 2.85, 3.6)]
    chao(m, fora_de(A, ((1.0, -.6, .6),)), ((-1.0, -2.3, .36),))
    frente(m, A, 37, ((0, 0, 1.75, .48, 3.72), (0, .48, .48, .95, 3.57), (2.15, 0, .85, .55, 3.03), (3.3, 0, .75, .8, 2.13), (0, 1.75, .6, .85, 2.88), (0, 2.9, .85, .75, 1.98), (4.2, 0, .75, 1.0, 1.15), (0, 3.85, 1.0, .8, 1.05)))
    entulho(m, [(-.7, .85, 0, .24), (-.4, .7, 0, .15), (2.2, .9, 0, .2), (-.85, -1.4, 0, .18), (-1.35, 1.35, 1.1, .2), (.9, 1.75, 1.2, .16)])
    with m.em(.95, -.7, 0, 45):
        grua(m, 5.7, 2.15, .36, (1.1, .82, .70), 1.6, roda=1.0)
    for x, y, z, s, r in ((1.0, -2.25, 0, (.76, .6, .46), 4), (1.85, -2.25, 0, (.72, .58, .46), -5), (1.42, -2.24, .45, (.74, .56, .44), 7)):
        pedra_lavrada(m, x, y, z, s, r)
    treno(m, 2.25, -.95, 90, (.78, .52, .44))
    ferramentas(m, 1.0, -2.57)
    escada(m, .5, 1.02, 0, 1.2)
    escada(m, .1, 1.52, 1.18, 1.1)
    return m


PREDIOS = {"quarry-level-1": pedreira_1, "quarry-level-2": pedreira_2, "quarry-level-3": pedreira_3}
ESCALA = {k: 1.07 for k in PREDIOS}
