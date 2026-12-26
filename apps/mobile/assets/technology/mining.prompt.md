# mining.png

Picareta com a ponta cravada numa rocha com pedaços grandes de minério cor de ferrugem.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `5e10760e9be34f76`), `CastleRoyale/tools/blender/tecnologias.py` (SHA-256 começa em `2733525c75418eae`), `CastleRoyale/tools/blender/predios/iron_mine.py` (SHA-256 começa em `2fcf2333322d3c83`), `CastleRoyale/tools/blender/predios/quarry.py` (SHA-256 começa em `f0227fb2fb607c8f`)
- **Commit:** `4ec9881` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-26
- **Parâmetros:** `tecnologias.py -- mining --super 3 --amostras 48 --saida PASTA`; giro 0°, quadro de 5.67 unidades
- **Saída:** 384x384 RGBA, renderizado em 1152x1152, reduzido a 256 cores por `montagem.paleta`; sem chão nem sombra em volta
- **Tempo do render:** 20.5 s
- **Pós-processamento:** `python3 tools/blender/tecnologias.py fechar PASTA apps/mobile/assets/technology`
