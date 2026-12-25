# map_castle_player.png

Castelo do jogador: o Palácio de telhado azul e ouro.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `b442eddd585482c5`), `CastleRoyale/tools/blender/mapa.py` (SHA-256 começa em `cda169b74cf86cbc`)
- **Commit:** `6c38bfb` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `map_castle_player --super 1 --amostras 28 --cpu --saida PASTA`
- **Saída:** 448x448 RGBA, renderizado em 448x448 e reduzido; sombra no alfa
- **Tempo do render:** 25.8 s
- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa
- **Redução:** metade do lado, por `tools/blender/montagem.py mapa`
