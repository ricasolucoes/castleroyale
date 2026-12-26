# farm-level-2.png

Celeiro grande de colmo, silo de madeira com telhado redondo, meda de feno e lavoura em fileiras.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `169c11a5b90eaa02`), `CastleRoyale/tools/blender/predios/farm.py` (SHA-256 começa em `fdf6ff9dae309939`)
- **Commit:** `a0c1963`
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `farm-level-2 --res 512 --super 2 --amostras 24 --saida PASTA`
- **Saída:** 512x512 RGBA, renderizado em 1024x1024 e reduzido; sombra no alfa
- **Tempo do render:** 32.6 s
- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa
- **Sombra:** em 2026-12-26 a sombra projetada passou a se desfazer aos poucos antes da borda, sem render novo: o alfa foi refeito com `esvair` e `suave` de `tools/blender/castelo.py`, sobre a máscara do objeto renderizada com `castelo.py` de SHA-256 `5e10760e9be34f76`, que dá a mesma forma (1024x1024, 12 amostras, CPU). Os pixels opacos não mudaram
