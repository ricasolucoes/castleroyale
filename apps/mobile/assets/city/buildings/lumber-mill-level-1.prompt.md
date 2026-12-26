# lumber-mill-level-1.png

Telheiro de tábua clara sobre esteios, roda d'água de pás largas no canal, serra circular e três toras.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `169c11a5b90eaa02`), `CastleRoyale/tools/blender/predios/lumber_mill.py` (SHA-256 começa em `7086ec37b46cb5b8`)
- **Commit:** `a0c1963`
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `lumber-mill-level-1 --res 512 --super 2 --amostras 24 --saida PASTA`
- **Saída:** 512x512 RGBA, renderizado em 1024x1024 e reduzido; sombra no alfa
- **Tempo do render:** 21.5 s
- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa
- **Sombra:** em 2026-12-26 a sombra projetada passou a se desfazer aos poucos antes da borda, sem render novo: o alfa foi refeito com `esvair` e `suave` de `tools/blender/castelo.py`, sobre a máscara do objeto renderizada com o script indicado acima (1024x1024, 12 amostras, CPU). Os pixels opacos não mudaram
