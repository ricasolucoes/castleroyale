# via_alta.png

Via da praça alta, quatro acessos, guias de granito e trechos de terra batida.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `54d88cf64b702b72`), `CastleRoyale/tools/blender/cidade.py` (SHA-256 começa em `4fb453aa4035acb4`)
- **Commit:** `a84ea85`
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-26
- **Parâmetros:** `via_alta --super 1 --amostras 16 --saida PASTA`
- **Saída:** 1280x320 RGBA, renderizado em 1280x320 e reduzido; sombra no alfa
- **Tempo do render:** 265.2 s
- **Pós-processamento:** PNG original do render, sem quantização posterior.
- **Modelo:** geometria procedural Blender 5.2.1, sem prompt de IA.
- **Comando completo:** `cd CastleRoyale && nice -n 10 /opt/homebrew/bin/blender -b --python-exit-code 1 -P tools/blender/castelo.py -- via_alta via_baixa --super 1 --amostras 16 --saida ../Assets/environments/castle-streets`
