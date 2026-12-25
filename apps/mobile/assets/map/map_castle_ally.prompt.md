# map_castle_ally.png

Castelo de aliado: duas torres redondas de telhado verde, com o salão baixo entre elas.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `5e10760e9be34f76`), `CastleRoyale/tools/blender/mapa.py` (SHA-256 começa em `0bf22dd1b57959a9`), `CastleRoyale/tools/blender/aliado.py` (SHA-256 começa em `8db34434b311782f`)
- **Commit:** `50bc7cb` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `map_castle_ally --super 2 --amostras 24 --saida PASTA`
- **Saída:** 448x448 RGBA, renderizado em 896x896 e reduzido; sombra no alfa
- **Tempo do render:** 8.8 s
- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa
- **Redução:** metade do lado, por `tools/blender/montagem.py mapa`
