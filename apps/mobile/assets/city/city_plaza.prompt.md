# city_plaza.png

Praça redonda em torno do lote do Palácio: anéis de lajes, faixas radiais claras e guia; plana.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `a167000d45807a26`), `CastleRoyale/tools/blender/cidade.py` (SHA-256 começa em `8603e5fcf6688003`)
- **Commit:** `791e9e5` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Data:** 2026-12-24
- **Parâmetros:** `city_plaza --super 1 --amostras 48 --cpu --saida PASTA`
- **Saída:** 1024x1024 RGBA, renderizado em 1024x1024 e reduzido; sombra no alfa
- **Tempo do render:** 86.0 s
- **Pós-processamento:** `tools/blender/montagem.py` reduz a peça a uma paleta de 256 cores RGBA
