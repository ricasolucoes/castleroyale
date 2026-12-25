# warehouse-level-1.png

Galpão baixo de uma abóbada de ardósia clara, portas duplas no oitão redondo, caixotes e barris.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `5f43296dd3d13de3`), `CastleRoyale/tools/blender/predios/warehouse.py` (SHA-256 começa em `16589c1d1e880fc0`)
- **Commit:** `d523a99`
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Data:** 2026-12-24
- **Parâmetros:** `warehouse-level-1 --res 512 --super 2 --amostras 24 --cpu --saida PASTA`
- **Saída:** 512x512 RGBA, renderizado em 1024 e reduzido; sombra no alfa
- **Tempo do render:** 46.8 s
- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa
