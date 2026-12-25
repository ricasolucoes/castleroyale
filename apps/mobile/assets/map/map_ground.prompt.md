# map_ground.jpg

Campo do Mundo visto de cima; 4 casas de lado, repete sem emenda. Alvo `map_ground` de `castelo.py`.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `b442eddd585482c5`), `CastleRoyale/tools/blender/mapa.py` (SHA-256 começa em `cda169b74cf86cbc`)
- **Commit:** `d50ac48` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Parâmetros:** `map_forest_a --super 1 --amostras 28 --cpu --saida PASTA`
- **Data:** 2026-12-25
- **Pós-processamento:** `tools/blender/montagem.py mapa` funde a quinta casa à primeira
