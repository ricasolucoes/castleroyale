# gate.jpg

A entrada: o Palácio do jogo inteiro no começo da noite, com as janelas acesas e braseiros no portão, no fim da estrada, com mata dos lados, a serra ao fundo e o céu azul escuro, limpo, onde ficam o logo e o título.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/historia.py` (SHA-256 começa em `14134404ce4b11d3`), `CastleRoyale/tools/blender/atlas.py` (SHA-256 começa em `1054ab6a664873e6`), `CastleRoyale/tools/blender/mapa.py` (SHA-256 começa em `ad718f240ef836c5`), `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `5e10760e9be34f76`), `CastleRoyale/tools/blender/aliado.py` (SHA-256 começa em `8db34434b311782f`), `CastleRoyale/tools/blender/tecnologias.py` (SHA-256 começa em `5dde03d0f5b6b3ca`), `CastleRoyale/tools/blender/predios/barracks.py` (SHA-256 começa em `34be4ff5da0b6c30`), `CastleRoyale/tools/blender/predios/siege_workshop.py` (SHA-256 começa em `88311daae24e6f45`), `CastleRoyale/tools/blender/predios/watchtower.py` (SHA-256 começa em `3f4a907a212b5846`)
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-26
- **Parâmetros:** `historia.py -- gate --escala 1 --amostras 72 --saida PASTA`; câmera em perspectiva, 34 graus na largura
- **Tempo do render:** 121.1 s
- **Pós-processamento:** `python3 tools/blender/historia.py fechar PASTA apps/mobile/assets/story`
- **Saída:** 1640x2360, JPEG progressivo, qualidade 84
- **Uso:** fundo da entrada, em `cover`; o assunto fica nos 70% do meio
