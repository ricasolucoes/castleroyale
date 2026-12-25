# city_street_a.png

Rua de pedra entre uma fileira de quatro lotes, em cima, e uma de três, com acesso aos lotes de cima; plana, para esticar na vertical.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `169c11a5b90eaa02`), `CastleRoyale/tools/blender/cidade.py` (SHA-256 começa em `cf7780cd102e3307`)
- **Commit:** `a0c1963` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Data:** 2026-12-25
- **Parâmetros:** `city_street_a --super 1 --amostras 28 --cpu --saida PASTA`
- **Saída:** 1640x410 RGBA, renderizado em 1640x410 e reduzido; sombra no alfa
- **Tempo do render:** 116.6 s
- **Pós-processamento:** `tools/blender/montagem.py` reduz a peça a uma paleta de 256 cores RGBA
