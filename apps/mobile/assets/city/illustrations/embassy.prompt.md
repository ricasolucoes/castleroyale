# embassy.png

Casa térrea de quatro colunas com frontão, telhado roxo baixo e leque de três bandeiras.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `a167000d45807a26`), `CastleRoyale/tools/blender/predios/embassy.py` (SHA-256 começa em `fa0f149ca45197b3`)
- **Commit:** `018cc72`
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `embassy-level-1 --res 1152 --super 2 --amostras 24 --cpu --saida PASTA`
- **Saída:** 1152x1152 RGBA, renderizado em 2304x2304 e reduzido; sombra no alfa
- **Tempo do render:** 130.6 s
- **Pós-processamento:** renomeado e regravado sem perda com Pillow (`optimize=True`); as cores seguem em 8 bits por canal
- **Uso:** ilustração da aba Aliança no tablet; mesmo modelo, câmera e luz de `../buildings/embassy-level-1.png`, em resolução maior
