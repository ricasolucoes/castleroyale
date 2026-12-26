"""As cinco cenas da introdução e da entrada, com o kit, os materiais e a paleta da Cidade e do Mundo.

uso: blender -b --python-exit-code 1 -P historia.py -- ALVO ... --saida PASTA [--escala 1] [--amostras 96] [--cpu]
     python3 historia.py fechar PASTA DESTINO     (JPEG, .prompt.md e conferência de tamanho e peso)
     python3 historia.py cortes DESTINO SAIDA     (folha com os cortes do app, para conferir)
ALVO: fallen-empire, misty-citadel, royal-guard, open-realm, gate ou tudo.

O terreno é o de atlas.py (relevo, serra, rio, estrada e mata por campos). A câmera é própria: em perspectiva e baixa,
para haver horizonte. A profundidade vem de neblina no material, por distância e por altura, da cor do horizonte.
"""
import argparse, datetime, hashlib, json, math, os, random, sys, time
from pathlib import Path

import numpy as np

AQUI = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(AQUI))
import atlas
from atlas import Carimbo, Lugar, ruido, suave, um

bpy = atlas.bpy
if bpy:
    from mathutils import Matrix, Vector, noise
    import castelo
    import mapa
    import tecnologias as tec              # também carrega os módulos de predios/
    from castelo import Malha, Nos, capim, esc
    from predios import barracks, siege_workshop, watchtower
    castelo.COR.update({
        "hist_pedra": (.50, .42, .315), "hist_fuligem": (.135, .118, .105), "hist_carvao": (.030, .024, .021),
        "hist_telha": (.030, .050, .095), "hist_cinza": (.125, .115, .110), "hist_lona": (.60, .47, .29),
        "hist_tora": (.27, .145, .068), "hist_chamusco": (.29, .245, .195),
        "hist_lamina": (.60, .65, .72), "hist_sulco": (.13, .15, .19), "hist_fio": (.86, .90, .96), "hist_couro": (.17, .070, .030), "hist_cordao": (.42, .24, .10),
    })
    castelo.TIPO.update({"hist_pedra": "bloco", "hist_fuligem": "bloco", "hist_carvao": "madeira", "hist_telha": "telha", "hist_cinza": "bloco",
                         "hist_lona": "pano", "hist_tora": "madeira", "hist_chamusco": "bloco", "hist_lamina": "metal", "hist_fio": "metal", "hist_couro": "bloco", "hist_cordao": "pano"})

INTRO, ENTRADA = (1640, 1720), (1640, 2360)
TETO, TETO_TOTAL = 350_000, 1_600_000        # bytes, por arquivo e na soma
ALVO = 316_000                               # o JPEG procura a maior qualidade abaixo disto
FONTES = ("historia.py", "atlas.py", "mapa.py", "castelo.py", "aliado.py", "tecnologias.py", "predios/barracks.py", "predios/siege_workshop.py", "predios/watchtower.py")


# ------------------------------------------------------------------ céu, neblina e fumaça
def horizonte(N, d, c):
    """Cor do horizonte na direção d: a da neblina, puxada para o brilho do lado do sol."""
    s = Vector(c["brilho_em"]).normalized()
    g = N.conta("POWER", N.conta("MAXIMUM", N.n("VectorMath", {"operation": "DOT_PRODUCT"}, i0=d, i1=tuple(s)).outputs["Value"], 0.), c.get("brilho_foco", 9.))
    return N.mistura(N.conta("MULTIPLY", g, c.get("brilho_forca", .9)), c["horizonte"], c["brilho"])


def ceu(sc, c):
    sc.world = w = bpy.data.worlds.new("ceu_historia")
    w.use_nodes = True
    N = Nos(w)
    d = N.n("TexCoord").outputs["Generated"]
    p = N.n("SeparateXYZ", i0=d)
    z = p.outputs[2]
    base = N.mistura(N.faixa(z, 0., c.get("topo_em", .42)), horizonte(N, d, c), c["topo"])
    if "disco" in c:
        perto = N.n("VectorMath", {"operation": "DOT_PRODUCT"}, i0=d, i1=tuple(Vector(c["brilho_em"]).normalized())).outputs["Value"]
        base = N.mistura(N.faixa(perto, .99940, .99972), base, c["disco"])
    k = N.conta("ADD", N.conta("MAXIMUM", z, 0.), .16)
    q = N.n("CombineXYZ", i0=N.conta("DIVIDE", p.outputs[0], k), i1=N.conta("DIVIDE", p.outputs[1], k), i2=c.get("ceu_semente", 3.)).outputs[0]
    r = lambda e, dt, v=q: N.n("TexNoise", Vector=v, Scale=e, Detail=dt, Roughness=.56, Distortion=.35).outputs[0]
    a, b = c["nuvens"]
    corpo = r(c.get("nuvem_escala", .9), 8.)
    lado = N.n("VectorMath", {"operation": "ADD"}, i0=q, i1=tuple(Vector((c["brilho_em"][0], c["brilho_em"][1], 0)).normalized() * .22)).outputs[0]
    luz = N.faixa(N.conta("SUBTRACT", corpo, r(c.get("nuvem_escala", .9), 5., lado)), -.10, .12)        # borda acesa do lado do sol
    nuvem = N.mistura(luz, c["nuvem_sombra"], c["nuvem_luz"])
    forca = N.conta("MULTIPLY", N.faixa(corpo, a, b), N.faixa(z, .0, .10, .0, c.get("nuvem_forca", .85)))
    visto = N.n("Background", Color=N.mistura(forca, base, nuvem), Strength=1.)
    luzes = N.n("Background", Color=N.mistura(N.faixa(z, -.1, .7), c["luz_baixa"], c["luz_alta"]), Strength=c["luz"])
    mix = N.n("MixShader", i0=N.n("LightPath").outputs["Is Camera Ray"])
    N.t.links.new(luzes.outputs[0], mix.inputs[1])
    N.t.links.new(visto.outputs[0], mix.inputs[2])
    N.n("OutputWorld", i0=mix.outputs[0])


def enevoar(c):
    """Neblina no fim de cada material: cresce com a distância e é mais densa perto do chão. Só a câmera a vê."""
    longe, baixo, alto, inicio = c["nevoa"]         # densidade geral, densidade rente ao chão, altura em que ela cai a 1/e, distância livre
    for mat in bpy.data.materials:
        if not mat.use_nodes or mat.get("sem_nevoa"):
            continue
        mat.cycles.emission_sampling = "NONE"       # o fogo ilumina pelas lâmpadas da cena
        t = mat.node_tree
        saida = next((n for n in t.nodes if n.type == "OUTPUT_MATERIAL"), None)
        if saida is None or not saida.inputs[0].links:
            continue
        N = Nos.__new__(Nos)
        N.t = t
        alvo = saida.inputs[0]
        if alvo.links[0].from_node.type == "MIX_SHADER":     # base que se desfaz na grama: a neblina entra só na parte opaca
            alvo = alvo.links[0].from_node.inputs[1]
        luz = alvo.links[0].from_socket
        geo = N.n("NewGeometry")
        d = N.conta("MAXIMUM", N.conta("SUBTRACT", N.n("CameraData").outputs["View Distance"], inicio), 0.)
        z = N.conta("MAXIMUM", N.n("SeparateXYZ", i0=geo.outputs["Position"]).outputs[2], 0.)
        r = N.faixa(N.n("TexNoise", Vector=geo.outputs["Position"], Scale=c.get("nevoa_escala", .05), Detail=3.).outputs[0], .32, .68, .45, 1.5)
        dens = N.conta("ADD", longe, N.conta("MULTIPLY", N.conta("MULTIPLY", N.conta("EXPONENT", N.conta("MULTIPLY", z, -1 / alto)), baixo), r))
        f = N.conta("SUBTRACT", 1., N.conta("EXPONENT", N.conta("MULTIPLY", N.conta("MULTIPLY", d, dens), -1.)))
        f = N.conta("MULTIPLY", f, N.n("LightPath").outputs["Is Camera Ray"])
        dir_ = N.n("VectorMath", {"operation": "SCALE"}, i0=geo.outputs["Incoming"], Scale=-1.).outputs[0]
        mix = N.n("MixShader", i0=f)
        t.links.new(luz, mix.inputs[1])
        t.links.new(N.n("Emission", Color=horizonte(N, dir_, c), Strength=1.).outputs[0], mix.inputs[2])
        t.links.new(mix.outputs[0], alvo)


def fumaca(sc, x, y, z, larg, alt, cor, forca, semente, vento=.25, base=.10, faixa=False, escala=3.4):
    """Plano virado para a câmera. Coluna que sobe, abre e se inclina com o vento; faixa=True é um banco de névoa deitado."""
    mat = bpy.data.materials.new(f"fumaca{semente}")
    mat.use_nodes = True
    mat["sem_nevoa"] = 1
    mat.cycles.emission_sampling = "NONE"
    N = Nos(mat)
    s = N.n("SeparateXYZ", i0=N.n("UVMap").outputs[0])
    u, v = s.outputs[0], s.outputs[1]
    p = N.n("CombineXYZ", i0=N.conta("MULTIPLY", u, escala * larg / alt), i1=N.conta("MULTIPLY", v, escala * (1. if faixa else .8)), i2=float(semente)).outputs[0]
    r = N.n("TexNoise", Vector=p, Scale=1., Detail=7., Roughness=.58, Distortion=.7).outputs[0]
    if faixa:
        lado = N.conta("MULTIPLY", N.faixa(N.conta("ABSOLUTE", N.conta("SUBTRACT", u, .5)), .5, .2), N.faixa(N.conta("ABSOLUTE", N.conta("SUBTRACT", v, .5)), .5, .05))
        a = N.conta("MULTIPLY", N.faixa(r, .30, .72), lado)
    else:
        ginga = N.conta("MULTIPLY", N.conta("SUBTRACT", N.n("TexNoise", Vector=N.n("CombineXYZ", i0=float(semente), i1=N.conta("MULTIPLY", v, 4.)).outputs[0], Scale=1., Detail=2.).outputs[0], .5), .22)
        eixo = N.conta("ADD", N.conta("ADD", .32 if vento > 0 else .68, ginga), N.conta("MULTIPLY", N.conta("POWER", v, 1.4), vento * 1.5))
        abre = N.conta("ADD", base, N.conta("MULTIPLY", v, .30))
        lado = N.faixa(N.conta("DIVIDE", N.conta("ABSOLUTE", N.conta("SUBTRACT", u, eixo)), abre), 1.15, .0)
        a = N.conta("MULTIPLY", N.faixa(N.conta("ADD", r, N.conta("MULTIPLY", lado, .62)), .66, .96), N.conta("MULTIPLY", N.faixa(lado, 0., .3), N.faixa(v, 1., .35)))
        a = N.conta("MULTIPLY", a, N.faixa(v, 0., .07))
    claro = N.mistura(N.faixa(r, .35, .70), cor[0], cor[1])
    if len(cor) > 2:                                 # o pé da coluna recebe a luz do fogo
        claro = N.mistura(N.faixa(v, .20, .02), claro, cor[2])
    mix = N.n("MixShader", i0=N.conta("MULTIPLY", a, forca))
    N.t.links.new(N.n("BsdfTransparent").outputs[0], mix.inputs[1])
    N.t.links.new(N.n("Emission", Color=claro, Strength=1.).outputs[0], mix.inputs[2])
    N.n("OutputMaterial", i0=mix.outputs[0])
    me = bpy.data.meshes.new(mat.name)
    b = 0 if not faixa else -alt / 2
    me.from_pydata([(-larg / 2, 0, b), (larg / 2, 0, b), (larg / 2, 0, b + alt), (-larg / 2, 0, b + alt)], [], [(0, 1, 2, 3)])
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", [0, 0, 1, 0, 1, 1, 0, 1])
    me.materials.append(mat)
    ob = bpy.data.objects.new(mat.name, me)
    ob.location = (x, y, z)
    d = Vector((x, y, 0)) - Vector((*sc.camera.location.xy, 0))
    ob.rotation_euler.z = math.atan2(d.y, d.x) - math.pi / 2
    ob.visible_shadow = ob.visible_diffuse = ob.visible_glossy = False
    sc.collection.objects.link(ob)


def chao(c, x, y):
    return float(c["lugar"].em(np.array([float(x)]), np.array([float(y)]))["z"][0])


def lampada(sc, x, y, z, watts, cor=(1., .38, .09), raio=.5):
    ob = bpy.data.objects.new("lampada", bpy.data.lights.new("lampada", "POINT"))
    ob.data.energy, ob.data.color, ob.data.shadow_soft_size, ob.location = watts, cor, raio, (x, y, z)
    sc.collection.objects.link(ob)


# ------------------------------------------------------------------ cena
def montar(c, escala, amostras, cpu):
    w, h = (round(q * escala) for q in c["px"])
    sc = castelo.cena(w, h, 10., 0., amostras, cpu)
    sc.render.film_transparent = False
    sc.render.image_settings.color_mode = "RGB"
    sc.cycles.transparent_max_bounces = 16
    sc.view_settings.exposure = c.get("exposicao", .12)
    cam, sol = sc.camera, bpy.data.objects["sol"]
    cam.data.type, cam.data.angle = "PERSP", math.radians(c["fov"])
    cam.data.clip_end = 3000
    cam.location = c["camera"]
    cam.rotation_euler = (Vector(c["alvo"]) - Vector(c["camera"])).to_track_quat("-Z", "Y").to_euler()
    sol.rotation_euler = (-Vector(c["sol"])).to_track_quat("-Z", "Y").to_euler()
    sol.data.energy, sol.data.color, sol.data.angle = c["sol_forca"], c["sol_cor"], math.radians(c.get("sol_mole", 2.5))
    ceu(sc, c)
    if "terreno" in c:
        paisagem(c)
    c["faz"](sc, c)
    enevoar(c)
    return sc


def manchar(x, y, raio, cor, forca=1., solto=.5):
    """Mancha irregular no chão: cinza do incêndio ou terra pisada."""
    mat = bpy.data.materials["relevo_atlas"]
    N = Nos.__new__(Nos)
    N.t = mat.node_tree
    alvo = next(n for n in N.t.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"]
    pos = N.n("NewGeometry").outputs["Position"]
    r = lambda e: N.n("TexNoise", Vector=pos, Scale=e, Detail=5., Roughness=.62).outputs[0]
    d = N.n("VectorMath", {"operation": "DISTANCE"}, i0=N.n("VectorMath", {"operation": "MULTIPLY"}, i0=pos, i1=(1., 1., 0.)).outputs[0], i1=(x, y, 0.)).outputs["Value"]
    f = N.conta("ADD", N.conta("DIVIDE", d, raio), N.conta("MULTIPLY", N.conta("SUBTRACT", N.conta("ADD", r(.16), N.conta("MULTIPLY", r(1.1), .5)), .75), solto * 2))
    tom = N.mistura(N.faixa(r(.9), .35, .65), esc(cor, .65), esc(cor, 1.3))
    N.t.links.new(N.mistura(N.faixa(f, 1.12, .82, 0., forca), alvo.links[0].from_socket, tom), alvo)


def paisagem(c):
    """Terreno, água, castelos, mata e capim no campo de visão, com a malha mais fina perto da câmera."""
    L0 = dict(copa=2., predio=1., estrada=1.2, neve=99, castelos=[], semente=5) | c["terreno"]
    L, (cx, cy, _) = Lugar(L0), c["camera"]
    abre = math.tan(math.radians(c["fov"] / 2)) * 1.25
    perto, longe = c["alcance"]
    d = np.geomspace(perto, longe, 760)[:, None]
    u = np.linspace(-1, 1, 640)[None]
    x, y = cx + u * (d * abre + 5), cy + d + 0 * u
    G = L.em(x, y)
    atlas.pintar_chao(False)
    atlas.pintar_agua(False)
    e = L0["estrada"]
    campos = {"colina": suave(G["colina"], -.06, .14), "mata": suave(G["mata"], -.08, .1), "rocha": suave(G["serra"], .06, .30),
              "neve": suave(G["z"] + 46 * atlas.fractal(x * .016, y * .016, 77, 5) + 14 * ruido(x * .11, y * .11, 78), L0["neve"] - 6, L0["neve"] + 10) * suave(G["z"], L0["neve"] * .28, L0["neve"] * .62), "areia": 1 - suave(G["beira"], .25, 1.9),
              "estrada": (1 - suave(G["estrada"], e * .7, e * 1.3)) * suave(G["rio"], -.2, .3)}
    for q in L0.get("manchas", ()):
        manchar(*q)
    atlas.grade("chao", "relevo_atlas", x, y, G["z"], campos)
    if L0.get("rios"):
        atlas.grade("agua", "agua_atlas", x, y, np.full(x.shape, atlas.NIVEL), {"fundo": .05 * suave(-G["rio"], .3, 1.4)})
    feitos = {}
    for (tipo, a, b), giro in zip(L0["castelos"], L0.get("giros", [-45] * 9)):
        if tipo in ("clareira",):
            continue
        if tipo not in feitos:
            feitos[tipo] = Carimbo(mapa.PECAS[f"map_castle_{tipo}"]["modelo"](), tipo)
        feitos[tipo].em(a, b, .16, giro, L0["predio"])
    vaos = atlas.pontes(L0, L, mapa)

    # mata: o miolo da copa evita que o céu claro passe entre as folhas, como em reino.py
    k, S, R = L0.get("arvore", 1.), np.random.default_rng(L0["semente"]), random.Random(L0["semente"])
    perfil = lambda t: .84 * math.sin(min(1, t * 2.6 + .28) * math.pi / 2) * (1 - t) ** .62 * 1.12
    T = [i / 14 for i in range(15)]

    def pinho(m, h_, r_):
        m.cipreste(0, 0, h_, r_)
        for t, q in zip(T, T[1:]):
            m.cil("folha_escura_miolo", (0, 0, .12 + h_ * t), max(.02, r_ * perfil(t)), max(.02, r_ * perfil(q)), h_ * (q - t), 12)
    pinhos = [um(lambda m: pinho(m, h_, r_), 50 + i, f"pinho{i}") for i, (h_, r_) in enumerate(((3.4, .95), (4.2, 1.05), (5., 1.1), (3.8, .85)))]
    copas = [um(lambda m: m.arvore(0, 0, h_, r_), 60 + i, f"copa{i}") for i, (h_, r_) in enumerate(((2.6, 1.05), (3., 1.2), (3.5, 1.3), (2.8, 1.25)))]
    moitas = [um(lambda m: m.arbusto(0, 0, .45, q), 70 + i, f"moita{i}") for i, q in enumerate(("folha", "folha_escura", "folha"))]
    pedra = [um(lambda m: mapa._pedras(m, 5, .1, 1.1, (.35, .95)), 80 + i, f"pedra{i}") for i in range(3)]
    tufos = [um(lambda m: capim(m, 1.6, 9), 90 + i, f"tufo{i}") for i in range(4)]
    fundo = L0.get("mata_ate", 220)
    p = L0["copa"] * .86
    meia = abre * fundo + 8
    gx, gy = np.meshgrid(np.arange(cx - meia, cx + meia, p), np.arange(cy + perto, cy + fundo, p * 1.08))
    gx, gy = (gx + S.uniform(-.42, .42, gx.shape) * p).ravel(), (gy + S.uniform(-.42, .42, gy.shape) * p).ravel()
    ve = np.abs(gx - cx) < (gy - cy) * abre + 6
    gx, gy = gx[ve], gy[ve]
    fora = lambda a, b: np.min([np.full(a.shape, 99.)] + [np.hypot(a - i, b - j) for i, j in vaos], 0) > 5.5 * e
    livre = lambda g: (g["beira"] > .9) & (g["estrada"] > e + .9 * k) & (g["castelo"] > L0.get("clareira", 4.1)) & (g["z"] > -.1)
    g = L.em(gx, gy)
    tipo = ruido(gx * .09, gy * .09, L0["semente"] + 60) + 1.6 * suave(g["serra"], 0, .2) + L0.get("pinhal", 0.)
    pe = (g["serra"] > .03) & (g["serra"] < L0.get("subida", .36)) & (S.random(gx.shape) < .6)
    cheio = livre(g) & fora(gx, gy) & (((g["mata"] > 0) & (g["serra"] < .3)) | pe)
    for a, b, zz, q in zip(gx[cheio], gy[cheio], g["z"][cheio] - 1.1 * suave(g["serra"][cheio], .05, .3), tipo[cheio]):      # na encosta o tronco entra na rocha
        (R.choice(pinhos) if q + R.gauss(0, .16) > .12 else R.choice(copas)).em(a, b, zz - .15, R.uniform(0, 360), k * R.uniform(.78, 1.2))

    def espalhar(n, ate, grupo, onde, faz, solto=1.5):
        b = cy + perto + (ate - perto) * S.uniform(0, 1, n) ** .6
        a = cx + S.uniform(-1, 1, n) * ((b - cy) * abre + 3)
        a, b = np.repeat(a, grupo) + S.normal(0, solto, n * grupo), np.repeat(b, grupo) + S.normal(0, solto, n * grupo)
        q = L.em(a, b)
        for i in np.flatnonzero(livre(q) & fora(a, b) & onde(q)):
            faz(a[i], b[i], q["z"][i])
    aberto = lambda q: (q["mata"] < -.02) & (q["serra"] < .02)
    espalhar(L0.get("soltas", 60), fundo, 2, aberto, lambda a, b, zz: R.choice(pinhos if L0.get("pinhal", 0) > .3 else copas + copas + pinhos[:1]).em(a, b, zz - .1, R.uniform(0, 360), k * R.uniform(.6, .95)))
    espalhar(L0.get("moitas", 70), fundo * .6, 2, lambda q: q["serra"] < .05, lambda a, b, zz: R.choice(moitas).em(a, b, zz - .05, R.uniform(0, 360), k * R.uniform(.6, 1.2)))
    espalhar(L0.get("pedras", 50), fundo * .5, 1, lambda q: q["serra"] < .3, lambda a, b, zz: R.choice(pedra).em(a, b, zz - .05, R.uniform(0, 360), k * R.uniform(.5, 1.1)))
    ate = L0.get("capim_ate", 70)
    espalhar(L0.get("tufos", 2600), ate, 1, lambda q: (q["serra"] < .1) & (q["beira"] > 1.8) & (q["estrada"] > e + .7), lambda a, b, zz: R.choice(tufos).em(a, b, zz, R.uniform(0, 360), R.uniform(1.3, 1.9)), .3)
    c["lugar"] = L
    print(f"arvores={int(cheio.sum())} objetos={len(bpy.data.objects)}", flush=True)


# ------------------------------------------------------------------ 1. o império em ruínas
def alvenaria(m, L, t, altura, vaos=(), dz=.24, bw=.44, queima=.0):
    """Parede de blocos soltos em X, de 0 a L, até a linha altura(x). vaos = (x, largura, z0, z1), com verga em arco."""
    R, abaixo = m.r, []
    alto = max(altura(L * i / 40) for i in range(41))
    for i in range(int(alto / dz) + 1):
        z, x, fiada = i * dz, -bw * (.5 if i % 2 else 0), []
        while x < L - .01:
            a, b = max(0, x), min(L, x + bw)
            x += bw
            if b - a < .05:
                continue
            meio = (a + b) / 2
            topo = altura(meio)
            if z + dz * .7 > topo + R.uniform(-.09, .09):
                continue
            cortado = False
            for vx, vw, z0, z1 in vaos:
                ar = max(0., (z + dz * .5 - (z1 - vw / 2)) / (vw / 2))
                meia = vw / 2 * math.sqrt(max(0, 1 - ar * ar))
                if z + dz * .5 > z0 and meia > 0 and b > vx - meia and a < vx + meia:
                    a, b = (a, vx - meia) if meio < vx else (vx + meia, b)
                    cortado = b - a < .06
            if cortado:
                continue
            meio = (a + b) / 2
            verga = any(abs(meio - vx) < vw / 2 + .3 and z1 - vw / 2 - .1 < z < z1 + .3 for vx, vw, z0, z1 in vaos)
            if i and not verga and not any(p - .02 <= meio <= q + .02 for p, q in abaixo):       # nada fica no ar
                continue
            fiada.append((a, b))
            m.caixa(chamuscada(m, ((a + b) / 2, 0, z), queima + .32 * max(0, 1 - (topo - z) / 1.2)), ((a + b) / 2, R.uniform(-.012, .012), z), (b - a, t, dz), .026, torto=.3)
        abaixo = fiada


def chamuscada(m, p, queima):
    """Cor do bloco: a fuligem vem em manchas, não salteada."""
    q = noise.noise(m.M @ Vector(p) * .55) + m.r.uniform(-.06, .06)
    return "hist_fuligem" if q > .52 - queima else "hist_chamusco" if q > .28 - queima else "hist_pedra" if m.r.random() < .75 else "bloco"


def alvenaria_r(m, r, t, altura, dz=.24, queima=0.):
    n = max(8, round(2 * math.pi * r / .42))
    for i in range(int(max(altura(q * 10) for q in range(36)) / dz) + 1):
        for j in range(n):
            g = 360 * (j + (.5 if i % 2 else 0)) / n
            topo = altura(g % 360)
            if i * dz + dz * .7 > topo + m.r.uniform(-.12, .12):
                continue
            with m.em(rot=g):
                m.caixa(chamuscada(m, (r, 0, i * dz), queima + .32 * max(0, 1 - (topo - i * dz) / 1.)), (r - t / 2, 0, i * dz), (t, 2 * math.pi * r / n * 1.03, dz), .028)


def entulho(m, x, y, raio, n, alto=.5, telha=.15):
    """Monte de blocos, telhas e vigas queimadas."""
    R = m.r
    for _ in range(n):
        d, a = raio * abs(R.gauss(0, .5)), R.uniform(0, 6.283)
        q = R.uniform(.14, .42)
        z = max(0, alto * (1 - d / raio)) * R.uniform(.3, 1.)
        mat = R.choice(("bloco", "hist_pedra", "hist_fuligem", "hist_fuligem")) if R.random() > telha else R.choice(("ardosia", "hist_telha"))
        with tec.pose(m, x + d * math.cos(a), y + d * math.sin(a), z - .05, R.uniform(-28, 28), R.uniform(-28, 28), R.uniform(0, 360)):
            m.caixa(mat, (0, 0, 0), (q, q * R.uniform(.6, 1.), q * R.uniform(.5, .8) if mat[0] in "bh" and mat != "hist_telha" else .05), .03)
    # a base do monte é maciça, para os blocos de cima não ficarem no ar
    m.bola("hist_cinza", (x, y, -.05), (raio * .62, raio * .62, alto * .75), 14, .4)


def rasgado(m, w, h, z, cor="azul"):
    """Estandarte rasgado: o pano do jogo, sem as pontas de baixo e com furos."""
    q = Malha(m.r.randrange(999))
    q.estandarte(w, h, z, cor)
    for mat, (V, F, U, T) in q.g.items():
        pos = 0
        v, f, u, t = m.g.setdefault(mat, ([], [], [], []))
        base = len(v)
        v += [tuple(m.M @ Vector(p)) for p in V]
        for i, face in enumerate(F):
            c = sum((Vector(V[j]) for j in face), Vector()) / len(face)
            uv = U[pos:pos + len(face)]
            pos += len(face)
            fim = z - h * (.60 + .26 * math.sin(c.x * 9 / w + 1.) + .12 * math.sin(c.x * 23 / w))
            furo = math.hypot((c.x + .18 * w) / w, (c.z - z + h * .40) / h) < .10
            if mat in ("azul", "ouro_pano") and c.z < z - .1 and (c.z < fim or furo):
                continue
            f.append(tuple(base + j for j in face))
            u += uv
            t.append(T[i])


def flamula_queimada(m):
    """O que restou da bandeira: haste torta e tiras de pano com a ponta em carvão."""
    with tec.pose(m, ry=11):
        m.cil("hist_carvao", (0, 0, -.1), .035, .028, 1.15, 8)
        for i, (comp, cai) in enumerate(((.62, .30), (.34, .16), (.78, .52), (.22, .14))):
            z, n = .98 - i * .135, 6
            for k in range(n):
                P = []
                for u in (k / n, (k + 1) / n):
                    x, y, d = u * comp, .07 * math.sin(u * 6 + i * 2), cai * u ** 1.6
                    meia = .062 * (1 - .75 * u ** 2)
                    P += [(x, y, z - d - meia), (x, y, z - d + meia)]
                m.faces("azul" if k < n - 2 else "hist_telha" if k < n - 1 else "hist_carvao", P, [(0, 2, 3, 1)], tom=.5)


def trono(m):
    """Trono de pedra e ouro, rachado, com o pano azul queimado."""
    m.caixa("bloco_escuro", (0, 0, 0), (1.9, 1.7, .22), .04)
    m.caixa("hist_pedra", (0, .05, .22), (1.3, 1.15, .62), .05)
    for s in (-1, 1):
        m.caixa("hist_pedra" if s < 0 else "hist_chamusco", (s * .72, 0, .22), (.24, 1.2, 1.05), .04)
        m.bola("ouro", (s * .72, -.55, 1.34), .15, 12)
    m.prisma("hist_pedra", [(-.84, .22), (.84, .22), (.84, 1.95), (.55, 2.2), (.44, 2.62), (.2, 2.72), (0, 3.25), (-.36, 2.95), (-.84, 2.5)], .45, .72, .6)
    m.prisma("azul", [(-.52, .9), (.52, .9), (.44, 1.5), (.52, 1.9), (.30, 2.3), (.1, 2.2), (-.1, 2.42), (-.52, 2.35)], .40, .46, .5)
    m.caixa("azul", (0, -.06, .84), (1.12, .95, .13), .05)
    m.caixa("hist_fuligem", (.45, -.35, 0), (1.2, 1.1, .235), .04)
    m.prisma("ouro_pano", [(0, 1.3), (.24, 1.68), (0, 2.06), (-.24, 1.68)], .36, .41, .7)
    m.bola("ouro", (-.84, .58, 2.62), .12, 10)


def caido(m, faz, rx, ry):
    with tec.pose(m, rx=rx, ry=ry):
        faz(m)


def ruina():
    """O Palácio depois do incêndio: torre do meio partida, nave sem telhado, muro aberto e a agulha azul caída no chão."""
    m, s = Malha(404), 2.3
    onda = lambda x, k: .16 * math.sin(x * 7.3 + k) + .11 * math.sin(x * 15.1 + 2 * k)
    # muro: esquerda de pé, direita caindo
    with m.em(-s, -s):
        alvenaria(m, 2 * s, .5, lambda x: (1.45 if 1.5 < x < 2.8 else .95 if x < 1.5 else .85 - .5 * (x - 2.8)) + .6 * onda(x, 1), ((2.15, .95, -.1, 1.25),), queima=.12)
    with m.em(s, -s, 0, 90):
        alvenaria(m, 2 * s, .5, lambda x: .35 + .5 * abs(math.sin(x * 1.3 + .4)) + onda(x, 2), queima=.2)
    with m.em(-s, s, 0, -90):
        alvenaria(m, 2 * s, .5, lambda x: 1.0 + onda(x, 4) * .8, queima=.08)
    # torre inteira do canto da frente, com o telhado azul chamuscado
    with m.em(-s, -s):
        m.torre_r(.58, 1.75)
        m.cil("pedra", (0, 0, 1.75), .52, .52, .55, 24)
        m.agulha(.78, 1.35, 2.25, 12, bandeira=False)
        with m.em(0, -.58, .9):
            m.seteira(.36)
    with m.em(s, -s):
        alvenaria_r(m, .62, .26, lambda g: 1.0 + .75 * math.cos(math.radians(g - 120)), queima=.2)
        entulho(m, 0, 0, .5, 16, .4)
    with m.em(-s, s):                        # torre alta de trás: só o vigamento do telhado
        m.torre_r(.62, 3.3, ameia=False)
        m.cil("hist_fuligem", (0, 0, 3.3), .7, .68, .14, 24)
        for i in range(8):
            a = math.pi * i / 4
            if i not in (1, 6):
                m.viga("hist_carvao", (.66 * math.cos(a), .66 * math.sin(a), 3.4), (.04 * math.cos(a), .04 * math.sin(a), 4.9), .085)
        m.cil("hist_carvao", (0, 0, 3.98), .40, .40, .06, 8, False)
    with m.em(s, s):
        alvenaria_r(m, .62, .26, lambda g: 2.0 + .8 * math.cos(math.radians(g - 200)), queima=.25)
    # nave: paredes com vãos, empena de pé e cumeeira queimada
    W, D, H, RH = 4.1, 2.4, 2.45, 1.45
    with m.em(-.15, .55):
        with m.em(-W / 2, -D / 2):
            alvenaria(m, W, .3, lambda x: (H if x < 2.6 else H - 1.05 * (x - 2.6)) + onda(x, 5), ((.62, .5, .9, 2.0), (3.35, .5, .9, 2.3)), queima=.22)
        with m.em(-W / 2, D / 2):
            alvenaria(m, W, .3, lambda x: H + onda(x, 6), queima=.3)
        emp = lambda x: H + RH * (1 - abs(x - D / 2) / (D / 2))
        with m.em(-W / 2, D / 2, 0, -90):
            alvenaria(m, D, .3, lambda x: emp(x), ((D / 2, .7, 1.0, 2.6),), queima=.2)
        with m.em(W / 2, -D / 2, 0, 90):
            alvenaria(m, D, .3, lambda x: min(emp(x), 1.5 + 1.05 * x) + onda(x, 7), ((D / 2, .7, .9, 2.4),), queima=.3)
        zc = H + RH
        m.viga("hist_carvao", (-W / 2 - .1, 0, zc), (-.9, 0, zc - .02), .16)
        for i, x in enumerate((-1.95, -1.55, -1.15)):
            for q in (-1, 1):
                m.viga("hist_carvao", (x, q * (D / 2 + .2), H - .2), (x, 0, zc), .11)
        for q, a, b, f in ((-1, -W / 2 - .12, -1.2, .56), (-1, -W / 2 - .12, -1.66, .98), (1, -W / 2 - .12, -1.3, .9)):       # o que restou do telhado
            y0, y1 = q * (D / 2 + .2), q * (D / 2 + .2) * (1 - f)
            z0, z1 = H - .22 + .1, H - .22 + .1 + (RH + .26) * f
            P = [(a, y0, z0), (b, y0, z0), (b, y1, z1), (a, y1, z1)]
            m.telhas("ardosia" if f < .95 else "hist_telha", *(P if q < 0 else [P[1], P[0], P[3], P[2]]), .19, .25, forro="hist_carvao")
        for x0, x1, z1 in ((.7, 1.5, 2.1), (1.4, 1.0, 1.6)):                       # vigas caídas dentro da nave
            m.viga("hist_carvao", (x0, -.9, .3), (x1, .5, z1), .14)
    # ala da frente: a empena com o vitral vazio, o fogo dentro e meio telhado
    with m.em(-.15, -1.25):
        Wf, Df, Hf, Rf = 2.5, 1.4, 2.35, 1.6
        emf = lambda x: Hf + Rf * (1 - abs(x - Wf / 2) / (Wf / 2))
        with m.em(-Wf / 2, -Df / 2):
            alvenaria(m, Wf, .3, lambda x: min(emf(x), 9 if x < 1.75 else 3.3 - 2.0 * (x - 1.75)) + .5 * onda(x, 3), ((Wf / 2, 1.05, 1.25, 2.95), (Wf / 2, .7, -.1, 1.02)), queima=.10)
        with m.em(-Wf / 2, Df / 2, 0, -90):
            alvenaria(m, Df, .3, lambda x: Hf, queima=.1)
        with m.em(Wf / 2, -Df / 2, 0, 90):
            alvenaria(m, Df, .3, lambda x: 1.1 + .9 * x, queima=.35)
        for s_ in (-1, 1):
            m.caixa("bloco", (s_ * Wf / 2, -Df / 2 - .08, 0), (.3, .32, 2.7 if s_ < 0 else 1.5), .04)
        with m.em(-Wf / 2, -Df / 2 - .08):
            m.agulha(.24, .9, 2.7, 4, bandeira=False, fase=.5, tw=.13, th=.17)
        with m.em(rot=-90):
            z0 = Hf - .2
            m.telhas("ardosia", (-Df / 2 - .5, -Wf / 2 - .2, z0), (Df / 2 + .12, -Wf / 2 - .2, z0), (Df / 2 + .12, -.42, z0 + 1.32), (-Df / 2 - .5, -.42, z0 + 1.32), .19, .25, forro="hist_carvao")
            for x in (-.75, -.25, .25, .68):
                m.viga("hist_carvao", (x, -Wf / 2 - .2, z0 - .02), (x, 0, z0 + 1.80), .10)
                if x < .5:
                    m.viga("hist_carvao", (x, Wf / 2 * (.15 + .5 * (x < 0)), z0 + 1.80 - (Wf / 2 * (.15 + .5 * (x < 0))) * 1.24), (x, 0, z0 + 1.80), .10)
            m.viga("hist_carvao", (-.9, 0, z0 + 1.84), (.78, 0, z0 + 1.84), .14)
    # torre do meio: rasgada da ponta esquerda à direita
    T, x0, y0 = 2.5, .05, .95
    alto = lambda x, y: 6.9 - 1.05 * (x + T / 2) - .28 * (T / 2 - y) + .30 * math.sin(x * 6 + y * 3) + .20 * math.sin(x * 13 + y * 7)
    jan = ((1.55, .46, 3.55, 4.45), (1.95, .40, 2.3, 3.0))
    with m.em(x0, y0):
        for rot in range(0, 360, 90):
            with m.em(rot=rot):
                g = math.radians(rot)
                f = lambda x, c=math.cos(g), s_=math.sin(g): alto((x - T / 2) * c + T / 2 * s_, (x - T / 2) * s_ - T / 2 * c)
                with m.em(-T / 2, -T / 2 + .17):
                    alvenaria(m, T, .34, f, jan if rot in (0, 90) else (), queima=.14)
        for z in (1.2, 3.1):                                                         # pisos queimados
            for i in range(5):
                m.viga("hist_carvao", (-T / 2 + .3 + i * .45, -T / 2 + .2, z), (-T / 2 + .3 + i * .45, T / 2 - .2, z + (.0 if i < 3 else -.5)), .13)
        with m.em(-.62, -T / 2 - .04):
            rasgado(m, .60, 1.9, 5.95)
        with tec.pose(m, -T / 2 + .2, -T / 2 + .2, 6.5, ry=9):                       # mastro partido
            m.cil("madeira", (0, 0, 0), .05, .04, 1.0, 8)
        with m.em(-T / 2 + .2, -T / 2 + .2, 6.5):
            flamula_queimada(m)
    # agulha azul caída na frente, à direita
    with tec.pose(m, 1.75, -3.35, .62, rx=0, ry=97, rz=-20, esc=.86):
        m.agulha(1.0, 2.1, 0, 8, fase=.5, bandeira=False)
        for i in range(6):
            a = math.pi * i / 3
            m.viga("hist_carvao", (.85 * math.cos(a), .85 * math.sin(a), .1), (.7 * math.cos(a + .3), .7 * math.sin(a + .3), -.45 - .2 * (i % 2)), .08)
    for x, y, r, n, a in ((1.0, -2.75, .95, 60, .55), (2.6, -1.2, .8, 46, .5), (2.9, .9, .8, 40, .5), (.9, .5, 1., 50, .9), (2.2, -2.9, .9, 40, .45), (-1.4, -2.9, .55, 22, .22), (-.9, -3.3, .5, 14, .14), (.1, -3.9, .6, 12, .12), (3.3, -3.4, .6, 14, .2), (-2.9, -3.2, .5, 12, .15)):
        entulho(m, x, y, r, n, a)
    R = m.r
    for _ in range(90):                       # brasas no meio do entulho
        x, y = R.choice(((1.0, -2.75), (2.6, -1.2), (.9, .5), (2.2, -2.9), (2.9, .9)))
        q = R.uniform(.03, .08)
        m.caixa("watchtower_brasa", (x + R.gauss(0, .38), y + R.gauss(0, .38), R.uniform(.05, .40)), (q, q, q * .6), .01, torto=40)
    for x, y, z, r, h in ((-.15, -1.45, 1.0, .30, 1.35), (.15, -1.3, 1.0, .2, .9), (1.75, -.75, 1.0, .2, .8), (2.55, -1.2, .35, .18, .7), (2.35, -2.75, .3, .15, .6), (-1.7, .3, 3.0, .16, .6), (1.15, .75, 3.3, .24, 1.0)):
        for i in range(3):
            watchtower.lingua(m, x + (i - 1) * r * .9, y, z, r * (1 if i == 1 else .7), h * (1 if i == 1 else .62), .2 * (-1) ** i, i)
    return m


def tronco_queimado(m):
    """Árvore que restou do incêndio: tronco e galhos de carvão."""
    R = m.r
    m.cil("hist_carvao", (0, 0, -.1), .20, .07, 3.6, 9)
    for i in range(9):
        a, z = i * 2.4 + R.uniform(-.4, .4), 1.1 + i * .27
        L = R.uniform(.5, 1.05) * (1.25 - i * .08)
        p = (L * math.cos(a), L * math.sin(a), z + L * .45)
        m.viga("hist_carvao", (0, 0, z), p, .075)
        m.viga("hist_carvao", tuple(q * .6 if k < 2 else z + L * .27 for k, q in enumerate(p)), (p[0] * .8 - p[1] * .3, p[1] * .8 + p[0] * .3, z + L * .75), .05)


def faz_ruina(sc, c):
    watchtower._materiais()
    k = c["terreno"]["predio"]
    Carimbo(ruina(), "ruina").em(0, 0, .10, -14, k)
    cinza = um(lambda m: [m.caixa("hist_fuligem", (m.r.gauss(0, .5), m.r.gauss(0, .5), -.04), (m.r.uniform(.08, .3),) * 3, .03, torto=40) for _ in range(9)], 3, "cinzas")
    R = random.Random(8)
    for _ in range(60):
        a, d = R.uniform(0, 6.28), R.uniform(3.4, 6.5) * k
        x, y = d * math.cos(a), d * math.sin(a) * .8 - 2
        cinza.em(x, y, chao(c, x, y), R.uniform(0, 360), R.uniform(.7, 1.6))
    um(lambda m: caido(m, trono, 7, -6), 21, "trono").em(-4.4, -13.4, -.12, 26, 1.08)
    monte = um(lambda m: entulho(m, 0, 0, .9, 26, .22, .1), 22, "monte")
    monte.em(-3.2, -14.6, .05, 40, 1.)
    monte.em(-5.8, -12.6, .05, 160, 1.2)
    seca = [um(lambda m: tronco_queimado(m), 30 + i, f"tronco{i}") for i in range(3)]
    for i, (x, y, e_) in enumerate(((13.5, -9, 1.5), (-15, -4, 1.7), (17.5, 4, 1.9), (-19, 9, 1.8), (11.5, 12, 1.6), (-12.5, 16, 1.7), (22, 15, 2.), (-9.5, -17.5, 1.1), (24, -3, 1.8), (-25, 0, 1.9))):
        seca[i % 3].em(x, y, chao(c, x, y) - .05, i * 67, e_)
    for x, y, z, w in ((.8, 1., 3.5, 1500), (2.6, -3., 2.5, 700), (5.2, -5.6, 1.6, 420), (.3, 2, 9, 900), (-.4, -2.6, 4.0, 700)):
        lampada(sc, x, y, z, w)
    lampada(sc, -6.5, -17, 4.5, 190, (1., .55, .25), 1.2)
    F = ((.030, .032, .040), (.115, .110, .118), (.20, .085, .045))
    fumaca(sc, 6.5, 2.6, 6.5, 26, 34, F, .93, 11, .30)
    fumaca(sc, -2.0, 5.5, 8.6, 20, 26, F, .72, 12, .26)
    fumaca(sc, 9., -3.8, 1.2, 9, 14, F, .62, 13, .28)


def _malha(faz, semente):
    m = Malha(semente)
    faz(m)
    return m


# ------------------------------------------------------------------ 2. a paliçada na névoa
def cabana(m, L, D, H, RH, porta=0, janelas=(), luz=True):
    """Cabana de toras com telhado de colmo; a porta fica na frente (-Y)."""
    n = round(H / .24)
    for i in range(n):
        z = .12 + i * .24
        for s in (-1, 1):
            tec.deitado(m, "hist_tora", (-L / 2 - .16, s * D / 2, z), (L / 2 + .16, s * D / 2, z), .13, n=10, tom=m.r.random())
            tec.deitado(m, "hist_tora", (s * L / 2, -D / 2 - .16, z + .06), (s * L / 2, D / 2 + .16, z + .06), .12, n=10, tom=m.r.random())
    m.casa(L - .1, D - .1, H - .05, RH, "madeira", "palha", .34, .3, oitao="tabua")
    with m.em(porta, -D / 2 - .12):
        m.caixa("madeira", (0, 0, 0), (.72, .1, 1.12), .02)
        m.caixa("tabua", (0, -.05, .03), (.54, .06, 1.0), .015)
    for x in janelas:
        with m.em(x, -D / 2 - .12, .55):
            m.janela_q(.36, .38, veneziana="madeira", acesa=luz)


def barraca(m, L=1.7, W=1.5, H=1.25):
    """Tenda de lona de duas águas: abrigo dos que chegaram."""
    for s in (-1, 1):
        P = [(-L / 2, s * W / 2, 0), (L / 2, s * W / 2, 0), (L / 2, 0, H), (0, 0, H - .07), (-L / 2, 0, H)]
        m.faces("hist_lona", P if s < 0 else P[::-1], [(0, 1, 2, 3, 4)], tom=.6)
    for x in (-L / 2, L / 2):
        m.viga("madeira", (x, -W * .56, -.05), (x, .06, H + .16), .07)
        m.viga("madeira", (x, W * .56, -.05), (x, -.06, H + .16), .07)
    m.faces("escuro", [(-L / 2 + .25, -W / 2 + .1, 0), (-L / 2 + .25, W / 2 - .1, 0), (-L / 2 + .25, 0, H - .15)], [(0, 1, 2)])


def torre_de_toras(m, h=4.2, l=.75):
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.viga("madeira", (sx * l, sy * l, -.1), (sx * l * .84, sy * l * .84, h + 1.35), .17)
    for z in (.9, 2.3):
        for s in (-1, 1):
            m.viga("madeira_clara", (-l, s * l * .95, z), (l, s * l * .95, z + 1.2), .09)
            m.viga("madeira_clara", (s * l * .95, -l, z), (s * l * .95, l, z + 1.2), .09)
    m.caixa("tabua", (0, 0, h), (2.0, 2.0, .12), .02)
    for rot in range(0, 360, 90):
        with m.em(rot=rot):
            for i in range(9):
                m.caixa("tabua", (-.88 + i * .22, -.95, h + .1), (.2, .07, .62), .015)
    with m.em(z=h + 1.35):
        m.casa(1.5, 1.5, .02, .95, "madeira", "palha", .42, .3, oitao="tabua")
        with m.em(z=1.15):
            m.flamula(.95, 1.35, .55)


def palicada():
    """Primeira paliçada: roda de toras apontadas, portão entre duas torres de tora, cabanas de colmo e a fogueira."""
    m, R0, n = Malha(808), 5.6, 14
    P = [(R0 * math.cos(math.radians(-90 + 360 * (i + .5) / n)), R0 * .86 * math.sin(math.radians(-90 + 360 * (i + .5) / n))) for i in range(n)]
    for a, b in zip(P, P[1:]):
        siege_workshop.pontas(m, a, b, 1.75, .30)
    for q in (P[0], P[-1]):                                            # pilares do portão
        with m.em(*q):
            m.cil("madeira", (0, 0, 0), .26, .23, 3.0, 12)
            m.cil("madeira_clara", (0, 0, 3.0), .25, .02, .34, 12)
    y = P[0][1]
    m.viga("madeira", (P[-1][0] - .4, y, 2.55), (P[0][0] + .4, y, 2.55), .26)
    m.viga("madeira", (P[-1][0] - .3, y, 2.1), (P[0][0] + .3, y, 2.1), .16)
    with m.em(0, y - .02, 0):
        m.estandarte(.46, 1.0, 2.5)
    for q, rot in ((P[0], -62), (P[-1], 242)):                          # folhas abertas
        with m.em(*q, 0, rot):
            for i in range(4):
                m.cil("hist_tora", (.2 + i * .25, 0, .05), .115, .115, 1.8, 8, tom=m.r.random())
            m.viga("madeira", (.1, -.14, .5), (1.05, -.14, .5), .1)
            m.viga("madeira", (.1, -.14, 1.4), (1.05, -.14, 1.4), .1)
    with m.em(-3.3, 2.0, 0, 38):
        torre_de_toras(m)
    with m.em(-2.55, -1.2, 0, 32):
        cabana(m, 2.3, 1.8, 1.25, 1.15, .45, (-.5,))
    with m.em(2.65, -.7, 0, -30):
        cabana(m, 2.4, 1.8, 1.25, 1.15, -.45, (.5,))
    with m.em(.55, 2.3, 0, -6):                                        # casa comum, a maior
        cabana(m, 3.6, 2.3, 1.7, 1.6, 0, (-1.1, 1.1))
    m.carroca(-1.2, -3.0, 160)
    watchtower.lenha(m, 2.4, -2.9, 20)
    m.barril(1.3, 1.0, 0, .2, .5)
    m.barril(-1.3, .95, 0, .2, .5)
    m.fardo(3.2, 1.4, 0, 20)
    return m


def fogueira(m, e=1.):
    for i in range(10):
        a = 6.283 * i / 10
        m.caixa("bloco_escuro", (.62 * e * math.cos(a), .62 * e * math.sin(a), -.05), (.26 * e, .24 * e, .24 * e), .06, torto=30)
    for i in range(6):
        a = 6.283 * i / 6
        m.viga("watchtower_lenha", (.42 * e * math.cos(a), .42 * e * math.sin(a), .02), (-.05 * math.cos(a), -.05 * math.sin(a), .62 * e), .11 * e)
    m.cil("watchtower_brasa", (0, 0, .02), .4 * e, .3 * e, .08, 12)
    for x, y, r, h, v in ((0, 0, .26, 1.25, .2), (.18, -.05, .17, .8, -.2), (-.18, .02, .18, .7, .15), (.02, -.18, .15, .6, .1)):
        watchtower.lingua(m, x * e, y * e, .12, r * e, h * e, v, x * 9)


def faz_citadela(sc, c):
    watchtower._materiais()
    k = c["terreno"]["predio"]
    Carimbo(palicada(), "palicada").em(0, 0, .08, 0, k)
    fogo = um(fogueira, 4, "fogueira")
    fogo.em(0, -.4 * k, .1, 0, 1.35)
    lampada(sc, 0, -1.4, 2.0, 520, raio=.4)
    tenda = um(barraca, 6, "barraca")
    for x, y, g in ((-7.8, -13.2, 60), (8.4, -13.4, 118), (11.4, -10.4, 130)):
        tenda.em(x, y, chao(c, x, y) - .03, g, 1.75)
    fogo.em(5.0, -15.2, chao(c, 5, -15.2), 0, .95)
    lampada(sc, 5.0, -15.5, 1.5, 170, raio=.3)
    um(lambda m: m.carroca(0, 0, 0), 7, "carroca").em(-3.7, -15.2, chao(c, -3.7, -15.2), 205, 1.7)
    toco = um(lambda m: (m.cil("madeira", (0, 0, -.1), .30, .25, .45, 12), m.cil("watchtower_lenha", (0, 0, .35), .24, .24, .01, 12)), 8, "toco")
    import cidade
    gente = [Carimbo(cidade.PECAS[f"folk_{q}"]["modelo"](), "gente" + q) for q in "abcd"]
    for i, x, y, g in ((2, .5, -12.8, 95), (3, -.7, -14.6, 84), (0, .9, -16.3, 92), (1, 3.4, -14.6, -25), (0, 6.6, -14.6, 200), (1, -.5, -19.2, 88)):
        gente[i].em(x, y, chao(c, x, y), g, 1.45)
    for x, y in ((-10.2, -17.5), (-13, -11), (12.8, -16.5), (3.2, -20), (-6.2, -20.5), (15, -9.5)):
        toco.em(x, y, chao(c, x, y), x * 31, 1.5)
    B = ((.50, .55, .60), (.80, .82, .83))
    for i, (x, y, z, w, h, f) in enumerate(((-24, 20, 3.2, 62, 9, .65), (26, 26, 4.2, 66, 11, .7), (0, 46, 6, 120, 16, .75), (-10, 74, 11, 170, 24, .7), (31, -5, 1.4, 30, 5, .4), (-30, -6, 1.4, 30, 5, .4))):
        fumaca(sc, x, y, z, w, h, B, f, 30 + i, faixa=True, escala=2.2)
    fumaca(sc, .5, 1.0, 2.6, 7, 13, ((.42, .44, .47), (.66, .67, .69)), .55, 41, .2, escala=2.6)


# ------------------------------------------------------------------ 3. a forja
def forja(m):
    """Forja de pedra: boca alta em arco e chaminé baixa na ponta, fora da silhueta da espada."""
    W, alto, topo = 3.7, 4.55, 5.44                         # boca, com o fecho do arco e o alto da parede
    for s_ in (-1, 1):
        m.caixa("pedra", (3.0 + s_ * (W / 2 + .575), 0, 0), (1.15, 1.5, topo), .002)     # quase sem chanfro: a emenda com o arco aparecia
        for i in range(12):
            m.caixa("bloco", (3.0 + s_ * (W / 2 + 1.15 - (.28 if i % 2 else .2)), -.72, i * .45), (.56 if i % 2 else .40, .2, .43), .03)
    arco = [(3.0 + W / 2 * math.cos(math.pi * i / 16), alto - W / 2 + W / 2 * math.sin(math.pi * i / 16)) for i in range(17)]
    for (xa, za), (xb, zb) in zip(arco, arco[1:]):
        m.prisma("pedra", [(xb, zb), (xa, za), (xa, topo), (xb, topo)], -.75, .75, .5)
    with m.em(3.0, -.75):
        m.moldura(W, alto, .36, .14)
    m.caixa("bloco", (3.0, 0, 5.44), (6.5, 2.0, .28), .05)
    m.caixa("hist_fuligem", (3.0, .95, 0), (6.0, .4, 5.4), .04)
    m.caixa("bloco_escuro", (3.0, -.15, 0), (3.9, 1.9, 1.15), .06)
    for i in range(2):
        m.caixa("pedra_escura", (3.0, .1, 5.72 + i * .3), (5.4 - i * .7, 1.7 - i * .1, .3), .05)
    m.caixa("pedra_escura", (.42, .3, 5.6), (1.0, 1.1, 1.0), .04)
    m.caixa("bloco_escuro", (.42, .3, 6.6), (1.25, 1.35, .18), .05)
    for _ in range(110):
        q = m.r.uniform(.12, .32)
        m.caixa(m.r.choice(("watchtower_brasa", "watchtower_brasa", "hist_carvao")), (3.0 + max(-1.5, min(1.5, m.r.gauss(0, .75))), -.2 + m.r.gauss(0, .25), 1.1 + m.r.uniform(0, .2)), (q, q, q * .7), .03, torto=45)
    for x, r, h in ((3.0, .62, 3.1), (2.3, .48, 2.3), (3.75, .5, 2.5), (1.8, .32, 1.4), (4.25, .32, 1.5)):
        watchtower.lingua(m, x, 0, 1.2, r, h, .2 if x < 3 else -.2, x)


def lamina(m, comp=4.1):
    """A lâmina ancestral: guarda na origem, ponta em +Z, com fio, mesa e sulco, guarda curva, punho de couro com cordão e pomo dourado."""
    L = [(0, .235), (.10, .235), (.16, .255), (comp * .3, .235), (comp * .6, .205), (comp * .86, .175), (comp, .02)]
    sulco = comp * .66
    for f in (-1, 1):
        for q in (-1, 1):
            for (z0, w0), (z1, w1) in zip(L, L[1:]):
                p = lambda w, z: [(q * w, 0, z), (q * w * .68, f * .046, z), (q * .058, f * .064, z)]
                A, B = p(w0, z0), p(w1, z1)
                m.faces("hist_fio", [A[0], A[1], B[1], B[0]], [(0, 1, 2, 3)], tom=.9)              # chanfro do fio
                m.faces("hist_lamina", [A[1], A[2], B[2], B[1]], [(0, 1, 2, 3)], tom=.7)
            m.faces("hist_sulco", [(q * .058, f * .064, 0), (0, f * .030, 0), (0, f * .030, sulco - .3), (0, f * .064, sulco), (q * .058, f * .064, sulco - .3)], [(0, 1, 2, 3, 4)], tom=.4)
            m.faces("hist_lamina", [(q * .058, f * .064, sulco - .3), (0, f * .064, sulco), (0, f * .064, comp), (q * .058, f * .064, comp)], [(0, 1, 2, 3)], tom=.7)
        for k in range(3):                                   # losangos de ouro no sulco, a marca do reino
            z, e = .42 + k * .34, .052
            m.faces("ouro", [(0, f * .070, z - 2.1 * e), (e, f * .070, z), (0, f * .070, z + 2.1 * e), (-e, f * .070, z)], [(0, 1, 2, 3)], tom=.7)
    m.caixa("ouro", (0, 0, -.18), (.60, .27, .25), .07)
    m.prisma("ouro", [(-.20, .04), (.20, .04), (0, .30)], -.085, .085, .7)
    for q in (-1, 1):
        A = [(q * (.26 + .30 * i), 0, -.05 + .021 * i ** 2) for i in range(5)]
        for i, (a, b) in enumerate(zip(A, A[1:])):
            tec.deitado(m, "ouro", a, b, .115 - .012 * i, .103 - .012 * i, 20)
            m.bola("ouro", b, .104 - .012 * i, 20)
        m.bola("ouro", (A[-1][0] + q * .05, 0, A[-1][2] + .02), .125, 24)
        tec.deitado(m, "ouro", (q * .33, 0, -.05), (q * .39, 0, -.045), .135, .135, 20)
    m.bola("azul", (0, -.125, -.055), (.105, .06, .105), 20, .9)
    m.cil("hist_couro", (0, 0, -1.16), .098, .122, 1.0, 24, tom=.5)
    voltas, n = 9, 150
    H = [(.118 * math.cos(6.283 * voltas * i / n), .118 * math.sin(6.283 * voltas * i / n), -1.12 + .92 * i / n) for i in range(n + 1)]
    for i, (a, b) in enumerate(zip(H, H[1:])):               # cordão enrolado no couro
        r = .92 + .10 * i / n
        m.viga("hist_cordao", (a[0] * r, a[1] * r, a[2]), (b[0] * r, b[1] * r, b[2]), .026, .5)
    for z in (-.21, -1.19):
        m.cil("ouro", (0, 0, z), .145, .145, .055, 24)
    m.bola("ouro", (0, 0, -1.38), (.215, .15, .215), 28)
    m.cil("ouro", (0, 0, -1.66), .05, .07, .10, 16)
    m.bola("azul", (0, -.13, -1.38), (.105, .055, .105), 20, .9)


def _ferro():
    """Ferro de oficina: manchas de carepa e de ferrugem, brilho desigual, riscos, mossas e a quina clara de tanto uso."""
    for nome, cor, gasto in (("hist_ferro", (.185, .195, .215), .0), ("hist_ferro_gasto", (.36, .37, .40), .35)):
        if nome in bpy.data.materials:
            continue
        mat = bpy.data.materials.new(nome)
        mat.use_nodes = True
        N = Nos(mat)
        pos = N.n("TexCoord").outputs["Object"]
        r = lambda e, d=5., v=pos: N.n("TexNoise", Vector=v, Scale=e, Detail=d, Roughness=.62).outputs[0]
        risco = lambda s, giro: N.faixa(r(1., 2., N.n("Mapping", i0=pos, Rotation=(0., giro, .3), Scale=s).outputs[0]), .655, .70)
        c = N.mistura(N.faixa(r(2.1), .36, .66), esc(cor, .55), esc(cor, 1.5))
        c = N.mistura(N.faixa(r(3.7, 6.), .56, .72, 0., .55 - gasto), c, (.115, .050, .022))
        riscos = N.conta("MAXIMUM", risco((2.2, 2.2, 48.), .62), risco((2.6, 2.6, 60.), .25))
        c = N.mistura(N.conta("MULTIPLY", riscos, .28), c, (.42, .43, .45))
        geo = N.n("NewGeometry").outputs["Normal"]
        viva = N.n("VectorMath", {"operation": "DOT_PRODUCT"}, i0=N.n("Bevel", {"samples": 8}, Radius=.055).outputs[0], i1=geo).outputs["Value"]
        quina = N.conta("MULTIPLY", N.faixa(viva, .985, .90), N.faixa(r(5.), .34, .58, .25, 1.))
        c = N.mistura(quina, c, (.66, .67, .70))
        mossa = N.faixa(N.n("TexVoronoi", Vector=pos, Scale=4.6, Randomness=1.).outputs[0], .0, .30)
        alto = N.conta("ADD", N.conta("MULTIPLY", mossa, .5), N.conta("SUBTRACT", N.conta("MULTIPLY", r(9.), .8), N.conta("MULTIPLY", riscos, .15)))
        rug = N.conta("SUBTRACT", N.faixa(r(4.4), .34, .66, .34, .74), N.conta("MULTIPLY", quina, .14))
        b = N.n("BsdfPrincipled", Base_Color=c, Metallic=.55, Roughness=rug, Normal=N.n("Bump", Strength=.45, Distance=.05, Height=alto).outputs[0])
        N.n("OutputMaterial", i0=b.outputs[0])


def bigorna(m):
    """Bigorna sobre cepo, com a espada de pé, a ponta cravada no aço."""
    m.cil(tec.V, (0, 0, 0), 1.36, 1.22, 1.0, 32, tom=.5)
    A = "hist_ferro"
    for z, r0, r1, h in ((.28, 1.365, 1.335, .2), (.72, 1.305, 1.275, .16)):             # aros, com a emenda rebitada
        m.cil(A, (0, 0, z), r0, r1, h, 48, False)
        for g in (-101, -95, -62, -20, 25, 160, 205):
            r = math.radians(g)
            m.bola(A, (r1 * 1.012 * math.cos(r), r1 * 1.012 * math.sin(r), z + h / 2), .036, 10)
    m.caixa(A, (0, 0, 1.0), (2.1, 1.35, .36), .08)
    m.prisma(A, [(-.8, 1.34), (.8, 1.34), (.62, 1.48), (.52, 1.75), (.62, 1.98), (.8, 2.12), (-.8, 2.12), (-.62, 1.98), (-.52, 1.75), (-.62, 1.48)], -.45, .45)
    m.caixa(A, (-.15, 0, 2.05), (2.7, 1.25, .58), .07)
    m.caixa("hist_ferro_gasto", (-.15, 0, 2.60), (2.64, 1.19, .10), .03)                 # a mesa, polida pelo martelo
    C = ((1.12, 2.33, .43), (1.35, 2.35, .40), (1.58, 2.39, .32), (1.80, 2.45, .21), (1.96, 2.51, .10), (2.02, 2.535, .035))
    n = 40                                                                               # chifre curto, numa malha só: não alcança o escudo
    P = [(x, r * math.cos(6.28318 * i / n), z + r * math.sin(6.28318 * i / n)) for x, z, r in C for i in range(n)]
    m.faces(A, P, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(C) - 1) for i in range(n)] + [tuple((len(C) - 1) * n + i for i in range(n))], tom=.5)
    m.caixa("hist_carvao", (-.1, 0, 2.66), (.62, .24, .05), .01)     # a fenda que a lâmina abriu
    antes = m.M
    m.M = antes @ Matrix.Translation((-.1, 0, 6.75)) @ Matrix.Rotation(math.pi, 4, "Y") @ Matrix.Scale(1.16, 4)
    lamina(m, 4.0)
    m.M = antes


def liso(k, graus=34):
    """Alisa o que é redondo e mantém viva a quina."""
    k.me.shade_smooth()
    k.me.set_sharp_from_angle(angle=math.radians(graus))
    return k


def escudo_no_cavalete(m):
    for s_ in (-1, 1):
        m.viga("tec_viga", (s_ * .95, -.32, 0), (s_ * .42, .30, 3.35), .17)
    m.viga("tec_viga", (0, 1.25, 0), (0, .34, 3.3), .17)
    m.viga("tec_viga", (-.62, .30, 3.2), (.62, .30, 3.2), .17)
    m.caixa("tec_viga_clara", (0, -.36, .62), (2.0, .42, .16), .03)
    m.viga("tec_viga", (0, -.2, .66), (0, 1.0, .66), .12)
    with m.em(0, -.18, .78):
        escudo_liso(m)


def faz_guarda(sc, c):
    watchtower._materiais()
    chao = Malha(2)
    chao.faces("calcada", [(-40, -30, 0), (40, -30, 0), (40, 14, 0), (-40, 14, 0)], [(0, 1, 2, 3)])
    castelo.criar(chao)
    _ferro()
    liso(um(bigorna, 5, "bigorna")).em(0, 0, 0, -10, 1.)
    um(forja, 6, "forja").em(-3.0, 5.6, 0)

    def muralha(m):
        for x in (-14, -9.2, -4.4, .4, 5.2, 10):
            m.muro((x, 0), (x + 4.8, 0), 2.55, .8)
        for x in (-5.2, 5.2):
            with m.em(x, -.1):
                m.torre_q(1.9, 4.7)
                with m.em(0, -.95, 3.4):
                    m.janela(.34, .7, acesa=True)
        for x in (-2.75, 2.75):
            with m.em(x, -.42):
                m.estandarte(.72, 1.55, 2.38)
    um(muralha, 7, "muralha").em(0, 9.5, 0, 0, 2.05)
    for x, y, z, w, cor, lado in ((-11, -9, 6.5, 420, (.60, .74, 1.), 5.), (10, -10, 5, 200, (1., .50, .22), 4.)):      # o aço precisa do que refletir
        ob = bpy.data.objects.new("painel", bpy.data.lights.new("painel", "AREA"))
        ob.data.energy, ob.data.color, ob.data.size, ob.location = w, cor, lado, (x, y, z)
        ob.rotation_euler = (Vector((0, 0, 4.4)) - ob.location).to_track_quat("-Z", "Y").to_euler()
        ob.visible_camera = False
        sc.collection.objects.link(ob)
    esc_ = liso(um(escudo_no_cavalete, 9, "escudo"))
    esc_.em(-3.35, .7, 0, 17, .94)
    esc_.em(3.85, .9, 0, -17, .94)
    fogo = um(lambda m: watchtower.braseiro(m, .8, 1.75), 10, "braseiro")
    pe = um(lambda m: (m.caixa("bloco_escuro", (0, 0, 0), (1.5, 1.5, .3), .06), m.caixa("pedra", (0, 0, .3), (1.05, 1.05, 1.5), .05), m.caixa("bloco", (0, 0, 1.8), (1.35, 1.35, .22), .05)), 11, "pe")
    for x in (-5.6, 5.6):
        pe.em(x, 3.3, 0, 0, 1.)
        fogo.em(x, 3.3, 2.0, 0, 1.15)
        lampada(sc, x, 2.9, 4.5, 700, raio=.5)
    lampada(sc, 0, 4.3, 3.2, 1500, raio=.7)
    fumaca(sc, -1.4, 6.0, 6.6, 9, 10, ((.020, .022, .035), (.075, .065, .080)), .8, 61, .25, escala=2.8)
    lampada(sc, -4.5, -7, 8.5, 300, (.50, .66, 1.), 1.8)
    faisca = um(lambda m: [m.caixa("watchtower_brasa", (m.r.gauss(0, 1.5), m.r.gauss(0, .5), m.r.uniform(1.6, 6.8)), (.035,) * 3, .004) for _ in range(46)], 12, "faiscas")
    faisca.em(0, 3.6, 0)


def escudo_liso(m):
    """O brasão do Quartel em azul, sem as espadas, encostado para trás."""
    q = Malha(4)
    barracks.brasao(q, 2.1, 2.7, aro="tec_aco_claro", campo="azul")
    antes = m.M
    m.M = antes @ Matrix.Translation((0, 0, 1.36)) @ Matrix.Rotation(math.radians(-13), 4, "X")
    # as espadas são as faces atrás de y = -.1 ou fora do contorno do escudo
    for mat, (V, F, U, T) in q.g.items():
        pos = 0
        v, f, u, t = m.g.setdefault(mat, ([], [], [], []))
        base = len(v)
        v += [tuple(m.M @ Vector(p)) for p in V]
        for i, face in enumerate(F):
            uv, pos = U[pos:pos + len(face)], pos + len(face)
            if mat in ("barracks_aco", "barracks_sulco", "barracks_aco_escuro", "madeira") or (mat == "ouro_pano" and max(abs(V[j][0]) for j in face) > .5):
                continue
            f.append(tuple(base + j for j in face))
            u += uv
            t.append(T[i])
    m.M = antes


# ------------------------------------------------------------------ 4 e 5. o reino aberto e o Palácio
def faz_reino(sc, c):
    B = ((.78, .54, .40), (1.0, .76, .54))
    for i, (x, y, z, w, h, f) in enumerate(((-50, 135, 4, 170, 13, .42), (60, 185, 7, 240, 22, .5))):
        fumaca(sc, x, y, z, w, h, B, f, 50 + i, faixa=True, escala=1.8)


def faz_entrada(sc, c):
    """Janelas acesas, braseiros no portão e o último claro do dia só sobre o castelo: a serra e o céu ficam escuros."""
    watchtower._materiais()
    for nome, forca in (("vidro", 1.15),):
        mat = bpy.data.materials.get(nome)
        if mat:
            no = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            for elo in list(no.inputs["Emission Color"].links):
                mat.node_tree.links.remove(elo)
            no.inputs["Emission Color"].default_value, no.inputs["Emission Strength"].default_value = (1., .30, .022, 1), forca
    k, g = c["terreno"]["predio"], math.radians(c["terreno"]["giros"][0])
    lugar = lambda x, y: (k * (x * math.cos(g) - y * math.sin(g)), k * (x * math.sin(g) + y * math.cos(g)))
    fogo = um(lambda m: watchtower.braseiro(m, .8, 1.7), 10, "braseiro")
    for s_ in (-1, 1):
        x, y = lugar(s_ * 1.05, -3.75)
        fogo.em(x, y, chao(c, x, y), 0, 1.15)
        lampada(sc, x, y - .2, 3.2, 900, (1., .46, .14), .5)
    for (x, y, z, w) in ((*lugar(0, -4.6), 9, 900), (*lugar(4.6, 0), 7, 700)):
        lampada(sc, x, y, z, w, (1., .62, .30), 1.5)
    for (x, y, z), w, cor in (((-46, -58, 30), 84000, (1., .72, .46)), ((52, -50, 34), 30000, (.46, .62, 1.))):
        ob = bpy.data.objects.new("claro", bpy.data.lights.new("claro", "SPOT"))
        ob.data.energy, ob.data.color, ob.data.shadow_soft_size = w, cor, 2.
        ob.data.spot_size, ob.data.spot_blend, ob.location = math.radians(34), 1., (x, y, z)
        ob.rotation_euler = (Vector((0, 0, 8.5)) - ob.location).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(ob)


CENAS = {
    "fallen-empire": dict(
        descricao="O ocaso do velho império: o Palácio em ruína depois do incêndio, com a torre partida, o telhado queimado, o estandarte rasgado, a agulha azul no chão e o trono entre cinzas, sob a tempestade.",
        px=INTRO, camera=(0, -40, 7.5), alvo=(.6, 0, 6.6), fov=44, alcance=(9, 420), faz=faz_ruina, exposicao=.35,
        sol=(-.75, -.42, .50), sol_forca=2.3, sol_cor=(.86, .84, .92), sol_mole=9,
        horizonte=(.27, .235, .235), brilho=(.72, .35, .15), brilho_em=(.35, 1, .02), brilho_foco=14, topo=(.050, .062, .088), topo_em=.36,
        nuvens=(.36, .60), nuvem_sombra=(.035, .042, .060), nuvem_luz=(.25, .235, .255), nuvem_escala=1.0, nuvem_forca=.95,
        luz_baixa=(.42, .36, .36), luz_alta=(.42, .52, .72), luz=.55, nevoa=(.0042, .006, 5., 30),
        terreno=dict(semente=7, predio=2.25, castelos=[("clareira", 0, 0)], clareira=4.6, estrada=1.6, neve=99, mata_ate=170, soltas=0, moitas=0, pedras=60, tufos=500,
                     serras=[([(-110, 130), (-60, 150), (-20, 165)], 42, 36, 7), ([(30, 170), (75, 150), (120, 130)], 46, 38, 7)],
                     matas=[(-44, 38, 20, 14), (48, 44, 20, 16)], pinhal=.6, manchas=[(0, 0, 60, (.095, .088, .066), .62, .5), (0, -3, 19, (.060, .054, .050), .93, .55)])),
    "misty-citadel": dict(
        descricao="A cidadela na névoa: a primeira paliçada de toras num desfiladeiro, com cabanas de colmo, torre de vigia, fogueira e as tendas dos refugiados, entre pinheiros e montanhas, de manhã cedo.",
        px=INTRO, camera=(0, -44, 15.5), alvo=(0, 4, 5.2), fov=44, alcance=(12, 420), faz=faz_citadela, exposicao=.2,
        sol=(-.80, .10, .48), sol_forca=4.6, sol_cor=(1., .78, .52), sol_mole=6,
        horizonte=(.58, .63, .67), brilho=(1.0, .82, .60), brilho_em=(-.55, 1, .15), brilho_foco=7, topo=(.30, .42, .56), topo_em=.5,
        nuvens=(.50, .74), nuvem_sombra=(.48, .54, .60), nuvem_luz=(.92, .86, .78), nuvem_forca=.6,
        luz_baixa=(.62, .62, .62), luz_alta=(.55, .68, .90), luz=.62, nevoa=(.0044, .0125, 5., 36),
        terreno=dict(semente=12, predio=1.75, castelos=[("clareira", 0, 0)], clareira=5.6, estrada=1.4, neve=30, mata_ate=190, soltas=50, moitas=60, pedras=70, tufos=2200, copa=2.2, arvore=1.25,
                     serras=[([(-70, 20), (-52, 55), (-38, 95), (-30, 135)], 50, 30, 9), ([(74, 26), (56, 60), (42, 100), (34, 140)], 54, 30, 9), ([(-50, 215), (0, 235), (50, 215)], 70, 50, 5)],
                     matas=[(-30, 10, 15, 26), (31, 12, 15, 26), (0, 42, 34, 20), (-27, -20, 10, 9), (28, -22, 10, 9)], estradas=[[(1.5, -46), (.6, -30), (0, -18), (0, -9), (0, 2)]], pinhal=1.2, subida=.55, manchas=[(0, -1, 9.5, (.20, .150, .088), .9, .3), (4.5, -14, 4.5, (.20, .150, .088), .7, .6), (-6, -14, 3.6, (.20, .150, .088), .6, .6)])),
    "royal-guard": dict(
        descricao="A guarda e a lâmina ancestral: noite no pátio da forja, a espada de guarda dourada cravada na bigorna diante do fogo, entre escudos azuis em cavaletes e braseiros, com a muralha e os estandartes atrás.",
        px=INTRO, camera=(0, -16.4, 4.6), alvo=(0, 0, 4.5), fov=42, alcance=(9, 100), faz=faz_guarda, exposicao=.1,
        sol=(-.62, -.55, .56), sol_forca=.32, sol_cor=(.66, .74, 1.), sol_mole=8,
        horizonte=(.075, .050, .085), brilho=(.34, .115, .055), brilho_em=(.35, 1, .04), brilho_foco=9, topo=(.007, .014, .046), topo_em=.42,
        nuvens=(.46, .70), nuvem_sombra=(.012, .016, .040), nuvem_luz=(.13, .060, .075), nuvem_forca=.8,
        luz_baixa=(.42, .34, .36), luz_alta=(.24, .36, .74), luz=.13, nevoa=(.002, .006, 3., 18)),
    "open-realm": dict(
        descricao="A conquista do mundo: o castelo azul em primeiro plano ao nascer do sol, com o rio, as estradas, as matas e os castelos rivais, verde e vermelho, até a serra no horizonte.",
        px=INTRO, camera=(2, -60, 26), alvo=(2, 8, 9.2), fov=46, alcance=(18, 620), faz=faz_reino, exposicao=.18, disco=(5.5, 3.6, 1.9),
        sol=(-.82, .20, .40), sol_forca=5.0, sol_cor=(1., .72, .42), sol_mole=2,
        horizonte=(.80, .52, .40), brilho=(1.8, .92, .36), brilho_em=(-.157, 1, .020), brilho_foco=22, topo=(.13, .29, .60), topo_em=.30,
        nuvens=(.50, .72), nuvem_sombra=(.52, .44, .50), nuvem_luz=(1.15, .80, .58), nuvem_forca=.75,
        luz_baixa=(.74, .58, .48), luz_alta=(.42, .58, .92), luz=.66, nevoa=(.0021, .0014, 9., 70), nevoa_escala=.02,
        terreno=dict(semente=9, predio=2.35, castelos=[("player", 0, 0), ("other", 34, 52), ("ally", -31, 74)], giros=[-32, -50, -20], clareira=4.2, estrada=1.5, neve=24, mata_ate=330, soltas=260, moitas=130, pedras=60, tufos=2400, copa=2.3, arvore=1.1, capim_ate=95,
                     serras=[([(-190, 210), (-130, 250), (-70, 275), (-20, 300)], 62, 52, 9), ([(30, 300), (90, 270), (150, 235), (200, 200)], 68, 56, 9)],
                     colinas=[(-62, 40, 18, 14), (70, 110, 22, 18)],
                     matas=[(-34, 12, 13, 17), (-2, 112, 20, 13), (58, 34, 13, 17), (-78, 92, 24, 26), (70, 150, 34, 22), (30, -16, 9, 9), (-20, 160, 36, 16)],
                     rios=[([(40, 300), (22, 190), (4, 140), (-14, 92), (11, 60), (15, 34), (27, 12), (22, -14), (32, -40), (30, -80)], 2.4, 3.4)],
                     estradas=[[(-60, -26), (-34, -22), (-14, -17), (-6.4, -10.5), (-4, -6.5)], [(-14, -17), (-18, 2), (-17, 24), (-21, 42), (-29, 58), (-31, 67)], [(-17, 24), (0, 30), (17, 35), (28, 41), (32, 46)]])),
    "gate": dict(
        descricao="A entrada: o Palácio do jogo inteiro no começo da noite, com as janelas acesas e braseiros no portão, no fim da estrada, com mata dos lados, a serra ao fundo e o céu azul escuro, limpo, onde ficam o logo e o título.",
        px=ENTRADA, camera=(0, -74, 10.5), alvo=(0, 0, 5.6), fov=34, alcance=(14, 520), faz=faz_entrada, exposicao=.12, ceu_escuro=(.45, .08),
        sol=(-.70, -.50, .60), sol_forca=.24, sol_cor=(.56, .70, 1.), sol_mole=4,
        horizonte=(.016, .032, .085), brilho=(.18, .070, .031), brilho_em=(.12, 1, -.02), brilho_foco=30, brilho_forca=.8, topo=(.0040, .011, .040), topo_em=.26,
        nuvens=(.50, .76), nuvem_sombra=(.006, .012, .034), nuvem_luz=(.012, .020, .046), nuvem_forca=.3, nuvem_escala=.8,
        luz_baixa=(.30, .30, .42), luz_alta=(.22, .34, .72), luz=.20, nevoa=(.0060, .004, 7., 84),
        terreno=dict(semente=15, predio=2.45, castelos=[("player", 0, 0)], giros=[-24], clareira=5.4, estrada=1.7, neve=26, mata_ate=230, soltas=0, moitas=90, pedras=40, tufos=3000, copa=2.3, arvore=1.35,
                     serras=[([(-120, 150), (-75, 175), (-30, 200)], 50, 42, 7), ([(20, 205), (60, 180), (110, 150)], 56, 46, 7)],
                     matas=[(-27, 8, 12, 26), (28, 10, 12, 26), (0, 46, 44, 18), (-22, -30, 8, 12), (23, -28, 8, 12)],
                     estradas=[[(9, -84), (6, -62), (3, -44), (-3.5, -26), (-4.6, -14), (-2.7, -6.2)]])),
}


def renderizar(nome, a):
    t = time.time()
    c = dict(CENAS[nome])
    sc = montar(c, a.escala, a.amostras, a.cpu)
    sc.render.filepath = os.path.join(a.saida, nome + ".png")
    bpy.ops.render.render(write_still=True)
    dados = {"blender": bpy.app.version_string, "aparelho": "CPU, 4 threads" if a.cpu else "GPU", "data": datetime.date.today().isoformat(), "escala": a.escala, "amostras": a.amostras,
             "cpu": a.cpu, "segundos": round(time.time() - t, 1), "sha": {f: hashlib.sha256((AQUI / f).read_bytes()).hexdigest()[:16] for f in FONTES}}
    Path(a.saida, nome + ".json").write_text(json.dumps(dados, indent=2) + "\n")
    print(f"PRONTO {nome} tempo={time.time() - t:.0f}s", flush=True)


# ------------------------------------------------------------------ arquivo final
def fechar(pasta, destino):
    import io
    from PIL import Image
    destino.mkdir(parents=True, exist_ok=True)
    for nome, c in CENAS.items():
        if not (pasta / f"{nome}.png").exists():
            continue
        im, d = Image.open(pasta / f"{nome}.png").convert("RGB"), json.loads((pasta / f"{nome}.json").read_text())
        if im.size != c["px"]:
            im = im.resize(c["px"], Image.LANCZOS)
        for q in range(92, 59, -2):
            b = io.BytesIO()
            im.save(b, "JPEG", quality=q, optimize=True, progressive=True)
            if b.tell() <= ALVO:
                break
        (destino / f"{nome}.jpg").write_bytes(b.getvalue())
        sha = ", ".join(f"`CastleRoyale/tools/blender/{k}` (SHA-256 começa em `{v}`)" for k, v in d["sha"].items())
        (destino / f"{nome}.prompt.md").write_text("\n".join([
            f"# {nome}.jpg", "", c["descricao"], "",
            "- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros",
            f"- **Script:** {sha}", f"- **Blender:** {d['blender']}, Cycles na {d['aparelho']}, denoise OpenImageDenoise", f"- **Data:** {d['data']}",
            f"- **Parâmetros:** `historia.py -- {nome} --escala {d['escala']:g} --amostras {d['amostras']}{' --cpu' if d['cpu'] else ''} --saida PASTA`; câmera em perspectiva, {c['fov']} graus na largura",
            f"- **Tempo do render:** {d['segundos']} s", "- **Pós-processamento:** `python3 tools/blender/historia.py fechar PASTA apps/mobile/assets/story`",
            f"- **Saída:** {c['px'][0]}x{c['px'][1]}, JPEG progressivo, qualidade {q}",
            f"- **Uso:** {'fundo da entrada' if nome == 'gate' else 'introdução'}, em `cover`; o assunto fica nos 70% do meio"]) + "\n")
        print(f"{nome}.jpg", c["px"], f"q{q}", round(b.tell() / 1000), "KB")
    conferir(destino)


def conferir(destino):
    from PIL import Image
    erros, total = [], 0
    for nome, c in CENAS.items():
        f = destino / f"{nome}.jpg"
        if not f.exists() or not f.with_suffix(".prompt.md").exists():
            erros.append(f"{nome}: falta o .jpg ou o .prompt.md")
            continue
        n = f.stat().st_size
        total += n
        if Image.open(f).size != c["px"]:
            erros.append(f"{nome}: tamanho {Image.open(f).size}, esperado {c['px']}")
        if "ceu_escuro" in c:                # o título claro fica direto sobre o céu
            parte, limite = c["ceu_escuro"]
            v = np.asarray(Image.open(f).convert("RGB"), float) / 255
            v = np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4) @ (.2126, .7152, .0722)
            h, w = v.shape
            ceu_ = v[:int(h * parte)].copy()
            ceu_[int(h * .27):, int(w * .37):int(w * .63)] = 0      # a torre e a bandeira
            ceu_[int(h * .42):, int(w * .32):int(w * .67)] = 0      # os remates das torres dos lados
            print(f"{nome}: luminância do céu até {ceu_.max():.3f}, p99,9 {np.quantile(ceu_, .999):.3f}")
            if ceu_.max() > limite:
                erros.append(f"{nome}: céu com luminância {ceu_.max():.3f}, limite {limite}")
        if n > TETO:
            erros.append(f"{nome}: {n} bytes, limite {TETO}")
    if total > TETO_TOTAL:
        erros.append(f"soma de {total} bytes, limite {TETO_TOTAL}")
    print("total", round(total / 1000), "KB")
    if erros:
        sys.exit("\n".join(erros))


def cortes(destino, saida):
    """Uma linha por cena: a imagem, os cortes de tela do app e a miniatura de 128 px."""
    from PIL import Image, ImageOps
    linhas = []
    for nome, c in CENAS.items():
        im = Image.open(destino / f"{nome}.jpg")
        telas = ((360, 800), (820, 1180)) if nome == "gate" else ((360, 345), (820, 860), (800, 360))
        P = [ImageOps.fit(im, t, Image.LANCZOS) for t in telas]
        P = [p if p.height <= 480 else p.resize((round(p.width * 480 / p.height), 480), Image.LANCZOS) for p in P]
        mini = im.copy()
        mini.thumbnail((128, 128), Image.LANCZOS)
        linhas.append([*P, mini])
    L = max(sum(p.width + 12 for p in l) for l in linhas)
    A = [max(p.height for p in l) + 12 for l in linhas]
    folha, y = Image.new("RGB", (L, sum(A)), (110, 110, 110)), 0
    for l, a in zip(linhas, A):
        x = 0
        for p in l:
            folha.paste(p, (x, y))
            x += p.width + 12
        y += a
    folha.save(saida)


def main():
    if bpy is None:
        if len(sys.argv) != 4 or sys.argv[1] not in ("fechar", "cortes"):
            sys.exit(__doc__)
        return {"fechar": fechar, "cortes": cortes}[sys.argv[1]](Path(sys.argv[2]), Path(sys.argv[3]))
    p = argparse.ArgumentParser()
    p.add_argument("alvos", nargs="+", choices=[*CENAS, "tudo"])
    p.add_argument("--saida", required=True)
    p.add_argument("--escala", type=float, default=1.)
    p.add_argument("--amostras", type=int, default=96)
    p.add_argument("--cpu", action="store_true")
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    a.saida = os.path.abspath(a.saida)
    os.makedirs(a.saida, exist_ok=True)
    for nome in CENAS if "tudo" in a.alvos else a.alvos:
        renderizar(nome, a)


if __name__ == "__main__":
    main()
