# archery_range-level-1.png

Pista curta com um alvo grande e um menor, e abrigo baixo de couro verde-escuro.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `5f43296dd3d13de3`), `CastleRoyale/tools/blender/predios/archery_range.py` (SHA-256 começa em `5dfd9bdb8bb22571`)
- **Commit:** `d523a99`
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Data:** 2026-12-24
- **Parâmetros:** `archery_range-level-1 --res 512 --super 2 --amostras 24 --cpu --saida PASTA`
- **Saída:** 512x512 RGBA, renderizado em 1024 e reduzido; sombra no alfa
- **Tempo do render:** 187.3 s
- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa
