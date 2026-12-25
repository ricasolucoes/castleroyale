# folk_b.png

Morador da vila andando para a direita da tela.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `169c11a5b90eaa02`), `CastleRoyale/tools/blender/cidade.py` (SHA-256 começa em `9b00bd704823d384`)
- **Commit:** `a0c1963` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `folk_b --super 1 --amostras 28 --cpu --saida PASTA`
- **Saída:** 96x96 RGBA, renderizado em 96x96 e reduzido; sombra no alfa
- **Tempo do render:** 1.8 s
- **Pós-processamento:** `tools/blender/montagem.py` regrava o PNG otimizado; acima de 240 KB arredonda a cor para 6 bits por canal, sem mexer no alfa
