# city_wall.png

Muralha baixa com portão inteiro ao centro, vista de fora, torres de telhado azul no portão e torres quadradas nos flancos.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `169c11a5b90eaa02`), `CastleRoyale/tools/blender/cidade.py` (SHA-256 começa em `cf7780cd102e3307`)
- **Commit:** `3baf2b6` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `city_wall --super 2 --amostras 24 --saida PASTA`
- **Saída:** 1640x246 RGBA, renderizado em 3280x492 e reduzido; sombra no alfa
- **Tempo do render:** 39.9 s
- **Pós-processamento:** `tools/blender/montagem.py` reduz a peça a uma paleta de 256 cores RGBA
