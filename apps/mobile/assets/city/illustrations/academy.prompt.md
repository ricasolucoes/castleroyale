# academy.png

Observatório térreo: um só corpo baixo e redondo, cúpula pequena com luneta e esfera armilar no jardim.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `a167000d45807a26`), `CastleRoyale/tools/blender/predios/academy.py` (SHA-256 começa em `c51ca8d1bceb3df6`)
- **Commit:** `018cc72`, o mesmo de `palace.png` e `embassy.png`; a partir de `a0c1963`, `castelo.py` troca a guia de pedra por uma beira que se desfaz na grama
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Data:** 2026-12-26
- **Parâmetros:** `academy-level-1 --res 768 --super 2 --amostras 24 --cpu --saida PASTA`
- **Saída:** 768x768 RGBA, renderizado em 1536x1536 e reduzido; sombra no alfa
- **Tempo do render:** 281.5 s
- **Pós-processamento:** renomeado, alfa até 3 de 255 zerado (pontos soltos em volta da sombra) e regravado sem perda com Pillow (`optimize=True`); as cores seguem em 8 bits por canal
- **Uso:** ilustração das telas de carregando, vazio, erro e sem conexão de Pesquisa; mesmo modelo, câmera e luz de `../buildings/academy-level-1.png`, com a guia de pedra em volta
