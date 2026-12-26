# barracks.png

Uma casa baixa com telhado de grafite, brasão com espadas sobre a cumeeira e pátio com um boneco de treino.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `a167000d45807a26`), `CastleRoyale/tools/blender/predios/barracks.py` (SHA-256 começa em `34be4ff5da0b6c30`)
- **Commit:** `018cc72`, o mesmo de `palace.png` e `embassy.png`; a partir de `a0c1963`, `castelo.py` troca a guia de pedra por uma beira que se desfaz na grama
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Data:** 2026-12-26
- **Parâmetros:** `barracks-level-1 --res 768 --super 2 --amostras 24 --cpu --saida PASTA`
- **Saída:** 768x768 RGBA, renderizado em 1536x1536 e reduzido; sombra no alfa
- **Tempo do render:** 174.8 s
- **Pós-processamento:** renomeado, alfa até 3 de 255 zerado (pontos soltos em volta da sombra) e regravado sem perda com Pillow (`optimize=True`); as cores seguem em 8 bits por canal
- **Uso:** ilustração das telas de carregando, vazio, erro e sem conexão de Militar; mesmo modelo, câmera e luz de `../buildings/barracks-level-1.png`, com a guia de pedra em volta
