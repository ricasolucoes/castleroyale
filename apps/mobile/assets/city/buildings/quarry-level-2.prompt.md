# quarry-level-2.png

Cava com quatro degraus de rocha clara e guindaste mais alto, de contrapeso, com bloco maior suspenso.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `169c11a5b90eaa02`), `CastleRoyale/tools/blender/predios/quarry.py` (SHA-256 começa em `f0227fb2fb607c8f`)
- **Commit:** `3baf2b6`
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `quarry-level-2 --res 512 --super 2 --amostras 24 --saida PASTA`
- **Saída:** 512x512 RGBA, renderizado em 1024x1024 e reduzido; sombra no alfa
- **Tempo do render:** 26.1 s
- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa
