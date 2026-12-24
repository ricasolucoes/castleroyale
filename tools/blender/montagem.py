"""Folha de prova, montagem da tela da cidade e comparação com a arte atual.

uso: python3 montagem.py folha PASTA_DOS_RENDERS [--chao PASTA_DO_CHAO] [--so PREFIXO ...]
     python3 montagem.py PASTA_DOS_RENDERS CAPTURA_ATUAL.jpg [Y_FIM_DA_CENA]
Os dois modos otimizam todos os PASTA/*-level-*.png e gravam folha.png com eles em 512, 206, 64 px
e 64 px em cinza. O segundo, que exige os prédios do piloto, grava também mock-cidade.png e
comparacao.png. O chão são city_ground.png e grade.json; no modo folha, sem eles, o fundo é liso.
"""
import argparse, json, re, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROTULO = {"palace-level-1": ("1", "Palácio"), "palace-level-2": ("2", "Palácio"), "palace-level-3": ("3", "Palácio"), "farm-level-1": ("1", "Fazenda")}


def fonte(t, peso="Regular"):
    f = ImageFont.truetype("/System/Library/Fonts/SFNS.ttf", t)
    f.set_variation_by_name(peso)
    return f


def carregar(pasta, prefixos=()):
    """Otimiza e abre os prédios da pasta. Acima de 240 KB, 6 bits por canal de cor (o alfa fica intacto)."""
    img = {}
    for f in sorted(pasta.glob("*-level-*.png")):
        if not re.fullmatch(r"[a-z_-]+-level-\d+", f.stem) or (prefixos and not f.stem.startswith(tuple(prefixos))):
            continue
        antes = f.stat().st_size
        im = Image.open(f).convert("RGBA")
        if antes > 240 * 1024:
            r, g, b, a = im.split()
            r, g, b = (c.point(lambda v: min(255, (v + 2) // 4 * 4)) for c in (r, g, b))
            im = Image.merge("RGBA", (r, g, b, a))
        tmp = f.with_suffix(".tmp")
        im.save(tmp, format="PNG", optimize=True)
        tmp.replace(f)
        img[f.stem] = im
    if not img:
        sys.exit(f"nenhum *-level-N.png em {pasta}")
    return img


def ler_chao(pasta):
    return Image.open(pasta / "city_ground.png").convert("RGB"), json.loads((pasta / "grade.json").read_text())


def folha(img, chao, grade, destino):
    """Todos os prédios em cada tamanho, cada um sobre um lote do chão na mesma escala."""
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
                k = chao.width / grade["tamanho_pt"][0]
                cx, cy, l = [v * k for v in grade["lotes"][5 + i % 2]["celula_pt"]]
                c = chao.crop((round(cx), round(cy), round(cx + l), round(cy + l))).resize((lado, lado), Image.LANCZOS)
            else:
                c = Image.new("RGB", (lado, lado), (104, 92, 78))
            s = s.resize((lado, lado), Image.LANCZOS)
            c.paste(s, (0, 0), s)
            f.paste(c.convert("L").convert("RGB") if cinza else c, (V + i % col * (lado + V), y0 + i // col * (lado + V)))
    f.save(destino, optimize=True)


def cidade(P, CAP, fim, img, chao, grade):
    # montagem: a captura real com a área da cena trocada
    tela = Image.open(CAP).convert("RGB")
    TOPO, FUNDO = 164, fim   # faixa da cena na captura, em px
    tela.paste(chao.resize((824, 1440), Image.LANCZOS).crop((0, 0, 824, FUNDO - TOPO)), (0, TOPO))
    p3, f1, p1, p2 = "palace-level-3", "farm-level-1", "palace-level-1", "palace-level-2"
    ocupados = {1: p3, 2: f1, 3: p1, 4: p2, 5: f1, 6: p2, 8: p1, 9: p1, 10: f1, 12: p3, 14: p2, 15: f1}
    OBRA = {2: "00:18:50"}            # lote com obra em andamento, como na captura
    PAINEL, TINTA = (18, 23, 31), (236, 230, 218)     # hud.panel e texto do tema escuro
    fonte_nome, fonte_nivel, fonte_tempo = fonte(24, "Regular"), fonte(24, "Bold"), fonte(30, "Semibold")
    d = ImageDraw.Draw(tela)
    celula = {g["lote"]: tuple(round(v * 2) for v in g["celula_pt"]) for g in grade["lotes"]}
    for lote, (x, y, l) in celula.items():
        if lote in ocupados:
            s = img[ocupados[lote]].resize((l, l), Image.LANCZOS)
            tela.paste(s, (x, y + TOPO), s)
    # faixas depois de todos os prédios: opacas, no vão entre o losango e a célula de baixo
    for lote, (x, y, l) in celula.items():
        y += TOPO
        cx, y0, y1 = x + l // 2, y + l - 12, y + l + 26
        nivel, nome = ROTULO[ocupados[lote]] if lote in ocupados else ("", "Vazio")
        wn = d.textlength(nivel, font=fonte_nivel) + 10 if nivel else 0
        w = wn + d.textlength(nome, font=fonte_nome)
        x0 = cx - w / 2
        d.rounded_rectangle((x0 - 12, y0, x0 + w + 12, y1), 6, fill=PAINEL)
        d.text((x0, (y0 + y1) / 2), nivel, font=fonte_nivel, fill=TINTA, anchor="lm")
        d.text((x0 + wn, (y0 + y1) / 2), nome, font=fonte_nome, fill=TINTA, anchor="lm")
        if lote not in ocupados:          # placa com "+", como no CitySlot
            cy = round(grade["lotes"][lote - 1]["centro_pt"][1] * 2) + TOPO
            d.rounded_rectangle((cx - 28, cy - 28, cx + 28, cy + 28), 8, fill=PAINEL)
            d.rectangle((cx - 14, cy - 2, cx + 14, cy + 2), fill=TINTA)
            d.rectangle((cx - 2, cy - 14, cx + 2, cy + 14), fill=TINTA)
        if lote in OBRA:
            w = d.textlength(OBRA[lote], font=fonte_tempo)
            d.rounded_rectangle((x + l - w - 20, y + 4, x + l - 4, y + 44), 8, fill=PAINEL)
            d.text((x + l - 12, y + 24), OBRA[lote], font=fonte_tempo, fill=TINTA, anchor="rm")
    tela.save(P / "mock-cidade.png", optimize=True)

    atual = Image.open(CAP).convert("RGB")
    comp = Image.new("RGB", (824 * 2 + 60, 1830 + 90), (238, 238, 236))
    d = ImageDraw.Draw(comp)
    for i, (im, t) in enumerate(((atual, "Arte atual"), (tela, "Piloto 3D (montagem)"))):
        comp.paste(im, (20 + i * 844, 70))
        d.text((20 + i * 844, 34), t, font=fonte(34, "Semibold"), fill=(25, 28, 34), anchor="lm")
    comp.save(P / "comparacao.png", optimize=True)


def conferir(img, P):
    for n, im in img.items():
        a = im.getchannel("A")
        w, h = a.size
        borda = max(a.crop(c).getextrema()[1] for c in ((0, 0, w, 1), (0, h - 1, w, h), (0, 0, 1, h), (w - 1, 0, w, h)))
        print(n, im.size, "cantos", [a.getpixel(c) for c in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1))], "alfa máx. na borda", borda, "caixa", a.point(lambda v: 255 if v > 128 else 0).getbbox(), round((P / f"{n}.png").stat().st_size / 1024), "KB")


def main():
    if sys.argv[1:2] == ["folha"]:
        p = argparse.ArgumentParser(prog="montagem.py folha")
        p.add_argument("pasta", type=Path)
        p.add_argument("--chao", type=Path, help="pasta com city_ground.png e grade.json (padrão: a própria pasta)")
        p.add_argument("--so", nargs="+", default=(), metavar="PREFIXO", help="só os prédios com estes prefixos")
        a = p.parse_args(sys.argv[2:])
        origem = a.chao or a.pasta
        tem = (origem / "city_ground.png").exists() and (origem / "grade.json").exists()
        if a.chao and not tem:
            sys.exit(f"faltam city_ground.png e grade.json em {a.chao}")
        img = carregar(a.pasta, a.so)
        folha(img, *(ler_chao(origem) if tem else (None, None)), a.pasta / "folha.png")
        return conferir(img, a.pasta)
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    P, CAP = Path(sys.argv[1]), Path(sys.argv[2])
    img, (chao, grade) = carregar(P), ler_chao(P)
    faltam = [n for n in ROTULO if n not in img]
    if faltam:
        sys.exit(f"a montagem da cidade precisa de: {', '.join(faltam)}")
    folha(img, chao, grade, P / "folha.png")
    cidade(P, CAP, int(sys.argv[3]) if len(sys.argv) > 3 else 1556, img, chao, grade)
    conferir(img, P)


if __name__ == "__main__":
    main()
