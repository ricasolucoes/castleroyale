# terrain-atlas-cutout.png

Os seis terrenos do Mundo: planície, mata e colinas; montanhas, rio e estrada.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `5e10760e9be34f76`), `CastleRoyale/tools/blender/mapa.py` (SHA-256 começa em `0bf22dd1b57959a9`), `CastleRoyale/tools/blender/aliado.py` (SHA-256 começa em `8db34434b311782f`), `CastleRoyale/tools/blender/atlas.py` (SHA-256 começa em `1054ab6a664873e6`)
- **Commit:** `50bc7cb` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `atlas.py -- terrain-atlas-cutout --super 2 --amostras 32 --saida PASTA`; semente 21, 57 unidades de largura
- **Tempo do render:** 37.7 s
- **Pós-processamento:** `python3 tools/blender/atlas.py fechar PASTA apps/mobile/assets/map`
- **Saída:** 1200x760 RGBA, reduzido a 256 cores por `montagem.paleta`
