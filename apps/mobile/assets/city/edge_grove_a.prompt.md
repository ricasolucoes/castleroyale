# edge_grove_a.png

Beira da vila: duas árvores copadas, moitas floridas e pedras, na metade livre de um lote.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `a167000d45807a26`), `CastleRoyale/tools/blender/cidade.py` (SHA-256 começa em `8603e5fcf6688003`)
- **Commit:** `791e9e5` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Data:** 2026-12-24
- **Parâmetros:** `edge_grove_a --super 2 --amostras 24 --cpu --saida PASTA`
- **Saída:** 256x512 RGBA, renderizado em 512x1024 e reduzido; sombra no alfa
- **Tempo do render:** 20.9 s
- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa
