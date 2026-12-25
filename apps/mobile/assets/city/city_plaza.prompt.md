# city_plaza.png

Praça redonda em torno do lote do Palácio: anéis de lajes, faixas radiais claras e guia; plana.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `169c11a5b90eaa02`), `CastleRoyale/tools/blender/cidade.py` (SHA-256 começa em `58ec15438afb977b`)
- **Commit:** `6c38bfb` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `city_plaza --super 2 --amostras 24 --saida PASTA`
- **Saída:** 1024x1024 RGBA, renderizado em 2048x2048 e reduzido; sombra no alfa
- **Tempo do render:** 76.4 s
- **Pós-processamento:** `tools/blender/montagem.py` reduz a peça a uma paleta de 256 cores RGBA
