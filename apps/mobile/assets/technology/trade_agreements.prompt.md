# trade_agreements.png

Balança de dois pratos: moedas de ouro de um lado, um saco de mercadoria do outro.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `5e10760e9be34f76`), `CastleRoyale/tools/blender/tecnologias.py` (SHA-256 começa em `2733525c75418eae`), `CastleRoyale/tools/blender/predios/treasury.py` (SHA-256 começa em `2f6e25077cf1d4cb`)
- **Commit:** `4ec9881` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-26
- **Parâmetros:** `tecnologias.py -- trade_agreements --super 3 --amostras 48 --saida PASTA`; giro 0°, quadro de 7.32 unidades
- **Saída:** 384x384 RGBA, renderizado em 1152x1152, reduzido a 256 cores por `montagem.paleta`; sem chão nem sombra em volta
- **Tempo do render:** 11.8 s
- **Pós-processamento:** `python3 tools/blender/tecnologias.py fechar PASTA apps/mobile/assets/technology`
