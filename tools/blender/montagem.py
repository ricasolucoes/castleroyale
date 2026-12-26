"""Otimização dos PNG, folha de prova dos prédios e prova da cena da cidade.

uso: python3 montagem.py folha PASTA_DOS_PREDIOS [--chao city_ground_3d.jpg] [--so PREFIXO ...]
     python3 montagem.py pecas PASTA_DAS_PECAS
     python3 montagem.py mapa PASTA_DAS_PECAS DESTINO
     python3 montagem.py prova PASTA_DOS_PREDIOS PASTA_DAS_PECAS SAIDA.png [--tela 412x700]
folha otimiza todos os PASTA/*-level-*.png e grava folha.png com eles em 512, 206, 64 px e 64 px em cinza;
sem --chao, o fundo é liso. pecas otimiza os PNG de peças da cidade que houver na pasta. mapa junta as peças map_* em DESTINO/map_sprites.png, grava
as posições em map_sprites.json e fecha a emenda de map_ground.jpg. prova monta a cena antiga, em grade e sem
ruas, em 2x e sem alterar os arquivos: chão em cover, 4 colunas, 15 tipos de prédio e 3 lotes vazios, arvoredo e muralha.
"""
import argparse, datetime, json, re, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont


def fonte(t, peso="Regular"):
    f = ImageFont.truetype("/System/Library/Fonts/SFNS.ttf", t)
    f.set_variation_by_name(peso)
    return f


def paleta(im, n=256, voltas=12):
    """Reduz a n cores RGBA por k-means em cor pré-multiplicada, sem pontilhado; a sombra suave fica no alfa."""
    q = np.asarray(im).astype(np.float32)
    q[..., :3] *= q[..., 3:] / 255
    q = q.reshape(-1, 4)
    cor, inv, peso = np.unique(np.round(q / 4).astype(np.int64) @ (1, 100, 10000, 1000000), return_inverse=True, return_counts=True)
    p = np.stack([np.bincount(inv, q[:, i]) / peso for i in range(4)], 1)
    w = np.sqrt(peso)                        # cor rara (ouro, azul) também ganha lugar na paleta
    c = np.zeros((1, 4))
    d = ((p - c[0]) ** 2).sum(1)
    for _ in range(n - 1):                   # começa sempre pela cor mais mal representada
        c = np.vstack([c, p[np.argmax(d * w)]])
        d = np.minimum(d, ((p - c[-1]) ** 2).sum(1))
    perto = lambda: np.concatenate([((b[:, None] - c) ** 2).sum(2).argmin(1) for b in np.array_split(p, len(p) // 4000 + 1)])
    for _ in range(voltas):
        k = perto()
        t = np.bincount(k, w, n)
        for i in range(4):
            c[:, i] = np.where(t > 0, np.bincount(k, w * p[:, i], n) / np.maximum(t, 1e-9), c[:, i])
        c[0] = 0                             # transparente puro
    k = perto()[inv].reshape(im.height, im.width).astype(np.uint8)
    rgb = np.clip(c[:, :3] * 255 / np.maximum(c[:, 3:], 1), 0, 255)
    s = Image.fromarray(k, "P")
    s.putpalette(np.round(np.hstack([rgb, c[:, 3:]])).astype(np.uint8).tobytes(), "RGBA")
    return s


def otimizar(f):
    """Regrava o PNG otimizado. Acima de 240 KB, 6 bits por canal de cor; o alfa fica intacto."""
    im = Image.open(f).convert("RGBA")
    if f.stat().st_size > 240 * 1024:
        r, g, b, a = im.split()
        r, g, b = (c.point(lambda v: min(255, (v + 2) // 4 * 4)) for c in (r, g, b))
        im = Image.merge("RGBA", (r, g, b, a))
    tmp = f.with_suffix(".tmp")
    im.save(tmp, format="PNG", optimize=True)
    tmp.replace(f)
    return im


def carregar(pasta, prefixos=()):
    """Otimiza e abre os prédios da pasta."""
    img = {}
    for f in sorted(pasta.glob("*-level-*.png")):
        if not re.fullmatch(r"[a-z_-]+-level-\d+", f.stem) or (prefixos and not f.stem.startswith(tuple(prefixos))):
            continue
        img[f.stem] = otimizar(f)
    if not img:
        sys.exit(f"nenhum *-level-N.png em {pasta}")
    return img


def folha(img, chao, destino):
    """Todos os prédios em cada tamanho, cada um sobre um trecho do chão na mesma escala."""
    V, LARG = 10, 512 * 4 + 50
    blocos, y = [], 0
    for lado, cinza in ((512, False), (206, False), (64, False), (64, True)):
        col = (LARG - V) // (lado + V)
        blocos.append((lado, cinza, col, y + 34))
        y += 34 + -(-len(img) // col) * (lado + V)
    f = Image.new("RGB", (LARG, y + 6), (32, 36, 44))
    d = ImageDraw.Draw(f)
    for lado, cinza, col, y0 in blocos:
        d.text((V, y0 - 24), f"{lado} px" + (", cinza" if cinza else ""), font=fonte(18), fill=(230, 230, 230))
        for i, s in enumerate(img.values()):
            if chao:
                l = chao.width // 4      # o chão tem a largura de 4 lotes
                x, y = i % 3 * l, i % 5 * l
                c = chao.crop((x, y, x + l, y + l)).resize((lado, lado), Image.LANCZOS)
            else:
                c = Image.new("RGB", (lado, lado), (104, 92, 78))
            s = s.resize((lado, lado), Image.LANCZOS)
            c.paste(s, (0, 0), s)
            f.paste(c.convert("L").convert("RGB") if cinza else c, (V + i % col * (lado + V), y0 + i // col * (lado + V)))
    f.save(destino, optimize=True)


def prova(P, pecas, destino, larg, alt):
    """Cena em 2x, na ordem de camadas da tela."""
    TIPOS = ["palace-level-3", "farm-level-2", "lumber-mill-level-1", "quarry-level-2",
             "warehouse-level-1", "barracks-level-2", None, "academy-level-3",
             "iron_mine-level-1", "stable-level-1", "marketplace-level-2", None,
             "walls-level-1", "watchtower-level-2", "tavern-level-3", "hospital-level-1",
             "treasury-level-2", None]
    LINHA = 118 / 103                        # célula mais a faixa do rótulo
    W, H = larg * 2, alt * 2
    chao = Image.open(pecas / "city_ground_3d.jpg").convert("RGB")
    k = max(W / chao.width, H / chao.height)
    w, h = round(chao.width * k), round(chao.height * k)
    x, y = (w - W) // 2, (h - H) // 2
    tela = chao.resize((w, h), Image.LANCZOS).crop((x, y, x + W, y + H))
    l = W // 4
    abrir = lambda f: Image.open(f).convert("RGBA").resize((l, l), Image.LANCZOS)
    for i in range(20):
        n = TIPOS[i] if i < len(TIPOS) else "arvoredo"
        s = abrir(pecas / "lot_grove.png" if n == "arvoredo" else P / f"{n}.png" if n else pecas / "lot_empty.png")
        tela.paste(s, (i % 4 * l, round(i // 4 * l * LINHA)), s)
    m = Image.open(pecas / "city_wall.png").convert("RGBA")
    m = m.resize((W, round(m.height * W / m.width)), Image.LANCZOS)
    tela.paste(m, (0, round(5 * l * LINHA)), m)
    tela.save(destino, optimize=True)


# nome -> (casas de largura, altura do chão na imagem a partir do alto, em partes); larg e base de mapa.py
# o relevo aparece maior que a casa: assim vizinhos do mesmo terreno se encostam e a grade some
MATA, COLINA, MONTANHA = ((t, 1 - 4.3 / 15) for t in (1.5, 1.7, 1.8))
MAPA = {"patch_forest": (1.75, .5), "patch_hills": (1.75, .5), "patch_mountains": (1.75, .5), "shore": (1.25, .5), "water": (1.25, .5), "road": (.5, .5),
        "forest_a": MATA, "forest_b": MATA, "forest_c": MATA, **{f"grove_{l}": (1.2, 1 - 3.8 / 11.25) for l in "abc"}, **{f"copse_{l}": (.9, 1 - 2.4 / 7.5) for l in "abc"},
        **{f"reeds_{l}": (.8, 1 - 1.8 / 5) for l in "ab"}, "hills_a": COLINA, "hills_b": COLINA, "mountains_a": MONTANHA, "mountains_b": MONTANHA,
        **{f"range_{l}": (2.5, 1 - 8.4 / 25) for l in "abc"}, **{f"crag_{l}": (1.6, 1 - 5.6 / 16) for l in "ab"}, **{f"spur_{l}": (1., 1 - 3.6 / (10 * 160 / 192)) for l in "ab"},
        **{f"downs_{l}": (2.5, 1 - 7.4 / (25 * 288 / 448)) for l in "abc"}, **{f"knoll_{l}": (1.45, 1 - 4.6 / (14.5 * 192 / 256)) for l in "ab"},
        "trees": (.75, 1 - 2.4 / 7.5), "rocks": (.75, 1 - 2.4 / 7.5),
        "bridge_we": (1.5, 1 - 4 / 10), "bridge_we_first": (1.5, 1 - 4 / 10), "bridge_we_middle": (1.5, 1 - 4 / 10), "bridge_we_last": (1.5, 1 - 4 / 10),
        "bridge_ns": (1., 1 - 7 / 15), "bridge_ns_first": (1., 1 - 7 / 15), "bridge_ns_middle": (1., 1 - 7 / 15), "bridge_ns_last": (1., 1 - 7 / 15),
        "castle_player": (1.75, 1 - 5.6 / 17.5), "castle_ally": (1.75, 1 - 5.6 / 17.5), "castle_other": (1.75, 1 - 5.6 / 17.5)}


def cortar_ponte(P, sentido, casa=256, folga=3):
    """Corta a ponte de três casas em ponta, meio e ponta, cada uma na tela da ponte de uma casa.

    As partes se sobrepõem em `folga` pixels de cada lado da divisa. O que é sólido se repete igual ali; a sombra
    passa de uma parte à outra em rampa, para não escurecer em dobro."""
    im = Image.open(P / f"map_bridge_{sentido}_long.png").convert("RGBA")
    w, h = Image.open(P / f"map_bridge_{sentido}.png").size
    a = np.asarray(im).astype(np.float32)
    ns = sentido == "ns"
    if ns:                                   # sempre ao longo da horizontal
        a, w, h = a.transpose(1, 0, 2), h, w
    comp = a.shape[1]
    lado = (a.shape[0] - h) // 2
    a = a[lado:lado + h]
    margem = (comp - 3 * casa) // 2           # as duas telas têm a mesma margem em volta da casa
    partes = {}
    for i, nome in enumerate(("first", "middle", "last")):
        x0 = margem + i * casa
        x = np.arange(comp) + .5
        peso = np.ones(comp, np.float32)
        if i > 0:
            peso = np.minimum(peso, np.clip((x - (x0 - folga)) / (2 * folga), 0, 1))
        if i < 2:
            peso = np.minimum(peso, np.clip((x0 + casa + folga - x) / (2 * folga), 0, 1))
        b = a.copy()
        solido = b[..., 3] >= 250
        b[..., 3] = np.where(solido, b[..., 3] * (peso > 0), b[..., 3] * peso)
        b = b[:, x0 - margem:x0 - margem + w]
        partes[f"bridge_{sentido}_{nome}"] = Image.fromarray(np.round(b.transpose(1, 0, 2) if ns else b).astype(np.uint8), "RGBA")
    return partes


def suavizar_serra(im):
    """A sombra das montanhas some antes da lateral da imagem, onde o corte reto aparecia de perto, e a neve à sombra fica menos azul."""
    a = np.asarray(im).astype(np.float32)
    w = a.shape[1]
    x = np.arange(w) + .5
    f = np.clip(np.minimum(x, w - x) / (w * .16), 0, 1)
    a[..., 3] = np.where(a[..., 3] < 215, a[..., 3] * f * f * (3 - 2 * f), a[..., 3])
    luz = a[..., :3].mean(2, keepdims=True)
    azul = np.clip((a[..., 2:3] - a[..., :1] - 12) / 40, 0, 1) * .55
    a[..., :3] += (luz - a[..., :3]) * azul
    return Image.fromarray(np.round(a).astype(np.uint8), "RGBA")


def mapa(P, destino, margem=16, larg=2048):
    """Folha única de sprites, com margem para os níveis de redução não misturarem vizinhos, e chão sem emenda."""
    pontes = {**cortar_ponte(P, "we"), **cortar_ponte(P, "ns")}
    ims = sorted(((n, pontes.get(n) or Image.open(P / f"map_{n}.png").convert("RGBA")) for n in MAPA), key=lambda i: -i[1].height)
    ims = [(n, suavizar_serra(im) if n.startswith(("range_", "crag_")) else im) for n, im in ims]
    pos, x, y, linha = {}, margem, margem, 0
    for n, im in ims:
        if x + im.width + margem > larg:
            x, y, linha = margem, y + linha + margem, 0
        pos[n] = (x, y)
        x, linha = x + im.width + margem, max(linha, im.height)
    f = Image.new("RGBA", (larg, y + linha + margem))
    for n, im in ims:
        f.paste(im, pos[n])
    f = Image.fromarray(np.where(np.asarray(f)[..., 3:] == 0, 0, np.asarray(f)).astype(np.uint8), "RGBA")
    paleta(f).save(destino / "map_sprites.png", optimize=True)
    tam = dict(ims)
    for n in ("castle_player", "castle_ally", "castle_other"):    # soltos, para a folha da cidade e a espera do mapa
        tam[n].resize((tam[n].width // 2, tam[n].height // 2), Image.LANCZOS).save(destino / f"map_{n}.png", optimize=True)
        (destino / f"map_{n}.prompt.md").write_text((P / f"map_{n}.prompt.md").read_text().rstrip() + "\n- **Redução:** metade do lado, por `tools/blender/montagem.py mapa`\n")
    dados = {n: {"x": pos[n][0], "y": pos[n][1], "width": tam[n].width, "height": tam[n].height, "tiles": MAPA[n][0], "foot": round(MAPA[n][1], 4)} for n in MAPA}
    (destino / "map_sprites.json").write_text(json.dumps(dados, indent=2) + "\n")
    g = np.asarray(Image.open(P / "map_ground.jpg").convert("RGB")).astype(np.float32)
    n = g.shape[0] * 4 // 5                  # 5 casas renderizadas, 4 usadas: a quinta se funde à primeira
    e = g.shape[0] - n
    t = np.linspace(0, 1, e)
    t = (t * t * (3 - 2 * t))[:, None, None]
    for _ in range(2):
        a = g[:n].copy()
        a[:e] = g[:e] * t + g[n:] * (1 - t)
        g = a.transpose(1, 0, 2)
    Image.fromarray(np.clip(g, 0, 255).astype(np.uint8)).save(destino / "map_ground.jpg", quality=84, optimize=True)
    fonte_de = lambda n: re.sub("_(first|middle|last)$", "_long", n)
    desc = [f"- `{n}`: {(P / f'map_{fonte_de(n)}.prompt.md').read_text().splitlines()[2]}" for n in MAPA]
    origem = [l for l in (P / "map_forest_a.prompt.md").read_text().splitlines() if l.startswith(("- **Origem", "- **Script", "- **Commit", "- **Blender", "- **Par"))]
    pe = [*origem, f"- **Data:** {datetime.date.today().isoformat()}"]
    a_parte = lambda nome, n: f"- **{nome}, à parte:** " + "; ".join(l.split("** ", 1)[1] for l in (P / f"map_{n}.prompt.md").read_text().splitlines() if l.startswith(("- **Script", "- **Commit", "- **Blender", "- **Par")))
    pontes_pe = [a_parte("Pontes", "bridge_we"), a_parte("Beira da mata e do rio", "grove_a"), a_parte("Serra e colinas em bloco", "range_a")]
    (destino / "map_sprites.prompt.md").write_text("\n".join(["# map_sprites.png", "", "Peças do Mundo numa folha só; posições em `map_sprites.json`. Alvos `mapa` de `castelo.py`.", "", *desc, "", *pe, *pontes_pe, "- **Pós-processamento:** `tools/blender/montagem.py mapa`, paleta de 256 cores RGBA"]) + "\n")
    (destino / "map_ground.prompt.md").write_text("\n".join(["# map_ground.jpg", "", "Campo do Mundo visto de cima; 4 casas de lado, repete sem emenda. Alvo `map_ground` de `castelo.py`.", "", *pe, "- **Pós-processamento:** `tools/blender/montagem.py mapa` funde a quinta casa à primeira"]) + "\n")
    for n in ("map_sprites.png", "map_ground.jpg"):
        print(n, Image.open(destino / n).size, round((destino / n).stat().st_size / 1024), "KB")


def conferir(img, P):
    for n, im in img.items():
        a = im.getchannel("A")
        w, h = a.size
        borda = max(a.crop(c).getextrema()[1] for c in ((0, 0, w, 1), (0, h - 1, w, h), (0, 0, 1, h), (w - 1, 0, w, h)))
        print(n, im.size, "cantos", [a.getpixel(c) for c in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1))], "alfa máx. na borda", borda, "caixa", a.point(lambda v: 255 if v > 128 else 0).getbbox(), round((P / f"{n}.png").stat().st_size / 1024), "KB")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="modo", required=True)
    f = sub.add_parser("folha")
    f.add_argument("pasta", type=Path)
    f.add_argument("--chao", type=Path, help="city_ground_3d.jpg")
    f.add_argument("--so", nargs="+", default=(), metavar="PREFIXO", help="só os prédios com estes prefixos")
    f = sub.add_parser("pecas")
    f.add_argument("pasta", type=Path)
    f = sub.add_parser("mapa")
    f.add_argument("pasta", type=Path)
    f.add_argument("destino", type=Path)
    f = sub.add_parser("prova")
    f.add_argument("predios", type=Path)
    f.add_argument("pecas", type=Path)
    f.add_argument("saida", type=Path)
    f.add_argument("--tela", default="412x700", help="largura x altura em pontos")
    a = p.parse_args()
    if a.modo == "folha":
        img = carregar(a.pasta, a.so)
        folha(img, Image.open(a.chao).convert("RGB") if a.chao else None, a.pasta / "folha.png")
        conferir(img, a.pasta)
    elif a.modo == "pecas":
        cheias = [n for n in ("lot_empty", "lot_grove", "edge_grove_a", "edge_grove_b") if (a.pasta / f"{n}.png").exists()]
        planas = [n for n in ("city_street_a", "city_street_b", "city_gate_road", "city_plaza", "city_wall") if (a.pasta / f"{n}.png").exists()]
        for n in cheias:
            otimizar(a.pasta / f"{n}.png")
        for n in planas:                     # grandes demais para cor cheia: 256 cores RGBA
            f = a.pasta / f"{n}.png"
            if Image.open(f).mode != "P":
                paleta(Image.open(f).convert("RGBA")).save(f, optimize=True)
        conferir({n: Image.open(a.pasta / f"{n}.png").convert("RGBA") for n in cheias + planas}, a.pasta)
    elif a.modo == "mapa":
        mapa(a.pasta, a.destino)
    else:
        prova(a.predios, a.pecas, a.saida, *map(int, a.tela.split("x")))


if __name__ == "__main__":
    main()
