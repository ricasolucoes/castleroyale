"""A ilustração da escolha do mundo: um pedaço de reino recortado, com as peças, a câmera e a luz do Atlas (atlas.py).

uso: blender -b --python-exit-code 1 -P reino.py -- --saida PASTA [--super 2] [--amostras 48] [--cpu]
     python3 reino.py fechar PASTA DESTINO        (realm.png e realm.prompt.md)

O desenho está em REINO, no formato das cenas de atlas.py. O castelo é o palácio de nível 1, com que o jogador começa.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import atlas

REINO = dict(
    descricao="Um pedaço do reino: o primeiro castelo do jogador, de telhado azul, a estrada que cruza o rio por uma ponte até o portão, a mata e a serra ao fundo.",
    px=(1152, 720), larg=44., centro=1., semente=14, passo=.11, predio=2.45, clareira=3.6, arvore=1.15, copa=2.2, estrada=1.35, neve=5.6,
    borda=[(0, -2.5, 21.2, 17.2)],
    serras=[([(-15, 5.5), (-12.5, 8), (-10.5, 9.5)], 13.5, 6.4, 4), ([(-1.5, 10), (3, 10.5), (8, 10), (12, 8)], 16.3, 7., 4)],
    matas=[(-14.5, -.5, 7, 6), (17, 1, 4.5, 8)],
    rios=[([(-4, 20), (-6.5, 13), (-4.5, 8), (-6.5, 3.5), (-5.5, -1), (-8.5, -6), (-8, -11), (-3, -16), (-1, -26)], .7, 2.2)],
    estradas=[[(-26, -9.5), (-17, -9.5), (-8.7, -7.5), (-3, -8.8), (-.4, -7.3), (1.2, -5.5), (2.2, -4.5)]],
    castelos=[("inicio", 6.5, -2)],
    soltas=10, pedras=10, tufos=260)

ALFA = 4                 # abaixo disto o pixel vira transparente puro
FOLGA = .02              # margem máxima em cada lado, em parte da imagem


PINHOS = (3.4, .95), (4.2, 1.05), (5., 1.1), (3.8, .85)      # altura e raio dos pinheiros de atlas.montar


def montar(c, *resto):
    """A cena de atlas.montar com dois acertos que só aparecem num recorte pequeno, visto de perto."""
    import math
    import numpy as np
    bpy = atlas.bpy
    sc = original(c, *resto)
    # o pinheiro ganha um miolo com o contorno da copa: contra o céu, o fundo claro passava entre as folhas
    perfil = lambda t: .84 * math.sin(min(1, t * 2.6 + .28) * math.pi / 2) * (1 - t) ** .62 * 1.12
    passos = [i / 14 for i in range(15)]
    miolos = [atlas.um(lambda m: [m.cil("folha_escura_miolo", (0, 0, .12 + h * t), max(.02, r * perfil(t)), max(.02, r * perfil(u)), h * (u - t), 12) for t, u in zip(passos, passos[1:])],
                       1, f"miolo{i}") for i, (h, r) in enumerate(PINHOS)]
    tufos = []
    for ob in list(bpy.data.objects):
        nome = ob.data.name if ob.type == "MESH" else ""
        if nome.startswith("pinho"):
            miolos[int(nome[5:])].em(*ob.location, math.degrees(ob.rotation_euler.z), tuple(ob.scale))
        elif nome.startswith("tufo"):
            tufos.append(ob)
    # cada tufo cobre 3 unidades: perto da água, da estrada, do muro ou da borda, sobraria capim no ar
    x, y = np.array([ob.location[:2] for ob in tufos]).T
    g = atlas.Lugar(c).em(x, y)
    fora = (g["beira"] < 3.4) | (g["estrada"] < c["estrada"] + 1.8) | (g["borda"] > -2.6)
    for ob, sai in zip(tufos, fora):
        if sai:
            bpy.data.objects.remove(ob)
    return sc


original, atlas.montar = atlas.montar, montar


def renderizar(a):
    import mapa
    mapa.PECAS["map_castle_inicio"] = dict(modelo=mapa.castelo("palace-level-1", {}, "Castelo inicial"))
    atlas.CENAS["realm"] = REINO
    atlas.renderizar("realm", a)


def fechar(pasta, destino):
    import hashlib, json
    import numpy as np
    from PIL import Image
    from montagem import otimizar
    d, (w, h) = json.loads((pasta / "realm.json").read_text()), REINO["px"]
    v = np.array(Image.open(pasta / "realm.png").convert("RGBA").resize((w, h), Image.LANCZOS))   # o Pillow reduz com a cor pré-multiplicada
    v[v[..., 3] < ALFA] = 0
    im = Image.fromarray(v, "RGBA")
    e, t, r, b = Image.fromarray((v[..., 3] > 40).astype(np.uint8)).getbbox()
    lados = dict(esquerda=e / w, alto=t / h, direita=1 - r / w, baixo=1 - b / h)
    print({k: f"{x:.1%}" for k, x in lados.items()})
    destino.mkdir(parents=True, exist_ok=True)
    f = destino / "realm.png"
    im.save(f, optimize=True)
    otimizar(f)
    print(f.name, (w, h), round(f.stat().st_size / 1024), "KB")
    sha = {**d["sha"], "reino.py": hashlib.sha256(Path(__file__).read_bytes()).hexdigest()[:16]}
    (destino / "realm.prompt.md").write_text("\n".join([
        "# realm.png", "", REINO["descricao"], "",
        "- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros",
        "- **Script:** " + ", ".join(f"`CastleRoyale/tools/blender/{k}` (SHA-256 começa em `{x}`)" for k, x in sha.items()),
        f"- **Blender:** {d['blender']}, Cycles na {d['aparelho']}, denoise OpenImageDenoise", f"- **Data:** {d['data']}",
        f"- **Parâmetros:** `reino.py -- --super {d['super']} --amostras {d['amostras']}{' --cpu' if d['cpu'] else ''} --saida PASTA`; semente {REINO['semente']}, {REINO['larg']:g} unidades de largura",
        f"- **Tempo do render:** {d['segundos']} s", "- **Pós-processamento:** `python3 tools/blender/reino.py fechar PASTA apps/mobile/assets/onboarding`",
        f"- **Saída:** {w}x{h} RGBA, 6 bits por canal de cor e alfa intacto (`montagem.otimizar`)", "- **Uso:** ilustração da escolha do mundo, uma só para todos os mundos"]) + "\n")
    if max(lados.values()) > FOLGA or min(lados.values()) <= 0:
        sys.exit("a cena encosta na borda ou sobra mais que a folga: ajuste larg, centro ou borda")


def main():
    if atlas.bpy is None:
        if len(sys.argv) != 4 or sys.argv[1] != "fechar":
            sys.exit(__doc__)
        return fechar(Path(sys.argv[2]), Path(sys.argv[3]))
    import argparse, os
    p = argparse.ArgumentParser()
    p.add_argument("--saida", required=True)
    p.add_argument("--super", type=int, default=2)
    p.add_argument("--amostras", type=int, default=48)
    p.add_argument("--cpu", action="store_true")
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    a.saida = os.path.abspath(a.saida)
    os.makedirs(a.saida, exist_ok=True)
    renderizar(a)


if __name__ == "__main__":
    main()
