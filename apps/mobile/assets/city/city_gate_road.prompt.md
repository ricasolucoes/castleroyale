# city_gate_road.png

Rua do portão, que se abre em cima para os dois lotes vizinhos; plana, para esticar na vertical.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `a167000d45807a26`), `CastleRoyale/tools/blender/cidade.py` (SHA-256 começa em `8603e5fcf6688003`)
- **Commit:** `791e9e5` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Data:** 2026-12-24
- **Parâmetros:** `city_gate_road --super 2 --amostras 16 --cpu --saida PASTA`
- **Saída:** 410x410 RGBA, renderizado em 820x820 e reduzido; sombra no alfa
- **Tempo do render:** 57.4 s
- **Pós-processamento:** `tools/blender/montagem.py` reduz a peça a uma paleta de 256 cores RGBA
