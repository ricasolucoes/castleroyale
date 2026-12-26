# marketplace-level-3.png

Praça tomada por um pavilhão de feira quadrado, de madeira aberta e dois andares, com cobertura listrada de quatro águas; barracas de fruta e tecido e balcão de potes em volta.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `169c11a5b90eaa02`), `CastleRoyale/tools/blender/predios/marketplace.py` (SHA-256 começa em `096497bade315196`)
- **Commit:** `3baf2b6`
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `marketplace-level-3 --res 512 --super 2 --amostras 24 --saida PASTA`
- **Saída:** 512x512 RGBA, renderizado em 1024x1024 e reduzido; sombra no alfa
- **Tempo do render:** 20.8 s
- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa
- **Sombra:** em 2026-12-26 a sombra projetada passou a se desfazer aos poucos antes da borda, sem render novo: o alfa foi refeito com `esvair` e `suave` de `tools/blender/castelo.py`, sobre a máscara do objeto renderizada com o script indicado acima (1024x1024, 12 amostras, CPU). Os pixels opacos não mudaram
