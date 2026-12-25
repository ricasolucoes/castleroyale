# city_wall.png

Muralha com portão ao centro, vista de fora, com torres redondas no portão e quadradas nos flancos.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `a167000d45807a26`), `CastleRoyale/tools/blender/cidade.py` (SHA-256 começa em `6d282a4461eaa560`)
- **Commit:** `d523a99` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Data:** 2026-12-24
- **Parâmetros:** `city_wall --super 2 --amostras 24 --cpu --saida PASTA`
- **Saída:** 1640x424 RGBA, renderizado em 3280x848 e reduzido; sombra no alfa
- **Tempo do render:** 1050.9 s
- **Pós-processamento:** `tools/blender/montagem.py` reduz a peça a uma paleta de 256 cores RGBA
