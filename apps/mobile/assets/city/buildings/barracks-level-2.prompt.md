# barracks-level-2.png

Duas alas em L e, no canto, casa de guarda de dois andares com brasão na empena e estandartes ao lado da porta.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `54d88cf64b702b72`), `CastleRoyale/tools/blender/predios/barracks.py` (SHA-256 começa em `9a0b5364108ebfc8`)
- **Também usa:** `CastleRoyale/tools/blender/predios/embassy.py` (SHA-256 começa em `a0b7ca5f6bbb3499`)
- **Commit:** o que adicionou este arquivo
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-26
- **Parâmetros:** `barracks-level-2 --res 512 --super 2 --amostras 24 --saida PASTA`
- **Saída:** 512x512 RGBA, renderizado em 1024x1024 e reduzido; sombra no alfa
- **Tempo do render:** 133.9 s
- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa
