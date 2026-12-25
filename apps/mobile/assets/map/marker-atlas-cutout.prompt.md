# marker-atlas-cutout.png

Os três castelos do mapa num mesmo campo: o seu, de telhado azul; o de aliado, com duas torres altas de telhado verde; o de outro governador, vermelho, com uma torre quadrada.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `5e10760e9be34f76`), `CastleRoyale/tools/blender/mapa.py` (SHA-256 começa em `0bf22dd1b57959a9`), `CastleRoyale/tools/blender/aliado.py` (SHA-256 começa em `8db34434b311782f`), `CastleRoyale/tools/blender/atlas.py` (SHA-256 começa em `1054ab6a664873e6`)
- **Commit:** `50bc7cb` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `atlas.py -- marker-atlas-cutout --super 2 --amostras 32 --saida PASTA`; semente 8, 54 unidades de largura
- **Tempo do render:** 24.5 s
- **Pós-processamento:** `python3 tools/blender/atlas.py fechar PASTA apps/mobile/assets/map`
- **Saída:** 1200x560 RGBA, reduzido a 256 cores por `montagem.paleta`
