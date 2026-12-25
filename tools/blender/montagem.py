"""Otimização dos PNG, folha de prova dos prédios e prova da cena da cidade.

uso: python3 montagem.py folha PASTA_DOS_PREDIOS [--chao city_ground_3d.jpg] [--so PREFIXO ...]
     python3 montagem.py pecas PASTA_DAS_PECAS
     python3 montagem.py prova PASTA_DOS_PREDIOS PASTA_DAS_PECAS SAIDA.png [--tela 412x700]
folha otimiza todos os PASTA/*-level-*.png e grava folha.png com eles em 512, 206, 64 px e 64 px em cinza;
sem --chao, o fundo é liso. pecas otimiza os PNG de peças da cidade que houver na pasta. prova monta a cena antiga, em grade e sem
ruas, em 2x e sem alterar os arquivos: chão em cover, 4 colunas, 15 tipos de prédio e 3 lotes vazios, arvoredo e muralha.
"""
import argparse, re, sys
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
    else:
        prova(a.predios, a.pecas, a.saida, *map(int, a.tela.split("x")))


if __name__ == "__main__":
    main()
