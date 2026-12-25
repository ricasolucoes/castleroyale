# palace.png

Castelo modesto: torre de pedra com ameias, salão de telhado azul de quatro águas e muro baixo ameado com portão e torreão.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `a167000d45807a26`)
- **Commit:** `018cc72`
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `palace-level-1 --res 1152 --super 2 --amostras 24 --cpu --saida PASTA`
- **Saída:** 1152x1152 RGBA, renderizado em 2304x2304 e reduzido; sombra no alfa
- **Tempo do render:** 164.8 s
- **Pós-processamento:** renomeado e regravado sem perda com Pillow (`optimize=True`); as cores seguem em 8 bits por canal
- **Uso:** ilustração da aba Perfil no tablet; mesmo modelo, câmera e luz de `../buildings/palace-level-1.png`, em resolução maior
