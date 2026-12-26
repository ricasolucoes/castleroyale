# realm.png

Um pedaço do reino: o primeiro castelo do jogador, de telhado azul, a estrada que cruza o rio por uma ponte até o portão, a mata e a serra ao fundo.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `5e10760e9be34f76`), `CastleRoyale/tools/blender/mapa.py` (SHA-256 começa em `ad718f240ef836c5`), `CastleRoyale/tools/blender/aliado.py` (SHA-256 começa em `8db34434b311782f`), `CastleRoyale/tools/blender/atlas.py` (SHA-256 começa em `1054ab6a664873e6`), `CastleRoyale/tools/blender/reino.py` (SHA-256 começa em `beb871dec3eea19d`)
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-26
- **Parâmetros:** `reino.py -- --super 2 --amostras 64 --saida PASTA`; semente 14, 44 unidades de largura
- **Tempo do render:** 87.4 s
- **Pós-processamento:** `python3 tools/blender/reino.py fechar PASTA apps/mobile/assets/onboarding`
- **Saída:** 1152x720 RGBA, 6 bits por canal de cor e alfa intacto (`montagem.otimizar`)
- **Uso:** ilustração da escolha do mundo, uma só para todos os mundos
