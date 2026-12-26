# tavern-level-1.png

Casa de enxaimel com sobrado baixo em balanço, telha de barro, placa de caneca em braço de ferro, mesa e barris.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `54d88cf64b702b72`), `CastleRoyale/tools/blender/predios/tavern.py` (SHA-256 começa em `3882ea70cd47d5d0`)
- **Também usa:** materiais de `CastleRoyale/tools/blender/predios/barracks.py` (SHA-256 começa em `9a0b5364108ebfc8`) e peças de `CastleRoyale/tools/blender/predios/embassy.py` (SHA-256 começa em `a0b7ca5f6bbb3499`)
- **Commit:** o que adicionou este arquivo
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-26
- **Parâmetros:** `tavern-level-1 --res 512 --super 2 --amostras 24 --saida PASTA`
- **Saída:** 512x512 RGBA, renderizado em 1024x1024 e reduzido; sombra no alfa
- **Tempo do render:** 125.3 s
- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa
