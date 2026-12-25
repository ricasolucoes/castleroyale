# world-overview.jpg

O reino inteiro: a serra ao norte, os rios até o mar, as matas e as estradas entre os castelos.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `5e10760e9be34f76`), `CastleRoyale/tools/blender/mapa.py` (SHA-256 começa em `85270099c6431a13`), `CastleRoyale/tools/blender/atlas.py` (SHA-256 começa em `f7bdccf594933436`)
- **Commit:** `8281674` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `atlas.py -- world-overview --super 2 --amostras 32 --saida PASTA`; semente 11, 150 unidades de largura
- **Tempo do render:** 30.2 s
- **Pós-processamento:** `python3 tools/blender/atlas.py fechar PASTA apps/mobile/assets/map`
- **Saída:** 1200x800 JPEG, qualidade 86
