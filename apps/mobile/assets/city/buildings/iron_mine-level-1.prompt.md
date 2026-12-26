# iron_mine-level-1.png

Afloramento baixo de estratos inclinados, boca escorada escura, trilho e vagonete de minério cor de ferrugem.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `54d88cf64b702b72`), `CastleRoyale/tools/blender/predios/iron_mine.py` (SHA-256 começa em `b62c640e3393a3dd`), `CastleRoyale/tools/blender/predios/quarry.py` (SHA-256 começa em `e58bc05fb2bba47c`; depois só mudaram o guindaste e a madeira da Pedreira)
- **Commit:** `c872615` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-26
- **Parâmetros:** `iron_mine-level-1 --res 512 --super 2 --amostras 24 --saida PASTA`
- **Saída:** 512x512 RGBA, renderizado em 1024x1024 e reduzido; sombra no alfa
- **Tempo do render:** 45.0 s
- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa
