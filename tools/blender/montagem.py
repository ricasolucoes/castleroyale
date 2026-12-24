"""Folha de prova, montagem da tela da cidade e comparação com a arte atual.

uso: python3 montagem.py PASTA_DOS_RENDERS CAPTURA_ATUAL.jpg [Y_FIM_DA_CENA]
Otimiza os PNGs dos prédios, lê o grade.json e grava folha.png, mock-cidade.png e comparacao.png.
"""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

P, CAP = Path(sys.argv[1]), Path(sys.argv[2])
NOMES = ["palace-level-1", "palace-level-2", "palace-level-3", "farm-level-1"]
ROTULO = {"palace-level-1": ("1", "Palácio"), "palace-level-2": ("2", "Palácio"), "palace-level-3": ("3", "Palácio"), "farm-level-1": ("1", "Fazenda")}


def fonte(t, peso="Regular"):
    f = ImageFont.truetype("/System/Library/Fonts/SFNS.ttf", t)
    f.set_variation_by_name(peso)
    return f


# acima do limite, arredonda a cor para 6 bits por canal (o alfa fica intacto)
for n in NOMES:
    f = P / f"{n}.png"
    im = Image.open(f).convert("RGBA")
    if f.stat().st_size > 240 * 1024:
        r, g, b, a = im.split()
        r, g, b = (c.point(lambda v: min(255, (v + 2) // 4 * 4)) for c in (r, g, b))
        im = Image.merge("RGBA", (r, g, b, a))
    im.save(f, optimize=True)

img = {n: Image.open(P / f"{n}.png").convert("RGBA") for n in NOMES}
chao = Image.open(P / "city_ground.png").convert("RGB")
grade = json.loads((P / "grade.json").read_text())
k = chao.width / grade["tamanho_pt"][0]

# folha: 512, 206 e 64 px, cada um sobre um lote do chão novo na mesma escala
folha = Image.new("RGB", (512 * 4 + 50, 512 + 206 + 64 + 104), (32, 36, 44))
d = ImageDraw.Draw(folha)
y = 34
for lado in (512, 206, 64):
    x = 10
    d.text((10, y - 24), f"{lado} px", font=fonte(18), fill=(230, 230, 230))
    for i, n in enumerate(NOMES):
        cx, cy, l = [v * k for v in grade["lotes"][5 + i % 2]["celula_pt"]]
        f = chao.crop((round(cx), round(cy), round(cx + l), round(cy + l))).resize((lado, lado), Image.LANCZOS)
        s = img[n].resize((lado, lado), Image.LANCZOS)
        f.paste(s, (0, 0), s)
        folha.paste(f, (x, y))
        x += lado + 10
    y += lado + 30
folha.save(P / "folha.png", optimize=True)

# montagem: a captura real com a área da cena trocada
tela = Image.open(CAP).convert("RGB")
TOPO, FUNDO = 164, int(sys.argv[3]) if len(sys.argv) > 3 else 1556   # faixa da cena na captura, em px
tela.paste(chao.resize((824, 1440), Image.LANCZOS).crop((0, 0, 824, FUNDO - TOPO)), (0, TOPO))
p3, f1, p1, p2 = "palace-level-3", "farm-level-1", "palace-level-1", "palace-level-2"
cidade = {1: p3, 2: f1, 3: p1, 4: p2, 5: f1, 6: p2, 8: p1, 9: p1, 10: f1, 12: p3, 14: p2, 15: f1}
OBRA = {2: "00:18:50"}            # lote com obra em andamento, como na captura
PAINEL, TINTA = (18, 23, 31), (236, 230, 218)     # hud.panel e texto do tema escuro
fonte_nome, fonte_nivel, fonte_tempo = fonte(24, "Regular"), fonte(24, "Bold"), fonte(30, "Semibold")
d = ImageDraw.Draw(tela)
celula = {g["lote"]: tuple(round(v * 2) for v in g["celula_pt"]) for g in grade["lotes"]}
for lote, (x, y, l) in celula.items():
    if lote in cidade:
        s = img[cidade[lote]].resize((l, l), Image.LANCZOS)
        tela.paste(s, (x, y + TOPO), s)
# faixas depois de todos os prédios: opacas, no vão entre o losango e a célula de baixo
for lote, (x, y, l) in celula.items():
    y += TOPO
    cx, y0, y1 = x + l // 2, y + l - 12, y + l + 26
    nivel, nome = ROTULO[cidade[lote]] if lote in cidade else ("", "Vazio")
    wn = d.textlength(nivel, font=fonte_nivel) + 10 if nivel else 0
    w = wn + d.textlength(nome, font=fonte_nome)
    x0 = cx - w / 2
    d.rounded_rectangle((x0 - 12, y0, x0 + w + 12, y1), 6, fill=PAINEL)
    d.text((x0, (y0 + y1) / 2), nivel, font=fonte_nivel, fill=TINTA, anchor="lm")
    d.text((x0 + wn, (y0 + y1) / 2), nome, font=fonte_nome, fill=TINTA, anchor="lm")
    if lote not in cidade:          # placa com "+", como no CitySlot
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

for n in NOMES:
    a = img[n].getchannel("A")
    w, h = a.size
    borda = max(a.crop(c).getextrema()[1] for c in ((0, 0, w, 1), (0, h - 1, w, h), (0, 0, 1, h), (w - 1, 0, w, h)))
    print(n, a.size, "cantos", [a.getpixel(c) for c in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1))], "alfa máx. na borda", borda, "caixa", a.point(lambda v: 255 if v > 128 else 0).getbbox(), round((P / f"{n}.png").stat().st_size / 1024), "KB")
