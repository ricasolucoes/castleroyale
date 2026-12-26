# embassy.png

Casa de pedra de um andar, empena em degraus, telhado íngreme de telha ameixa e três estandartes em mastros finos.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `a167000d45807a26`), `CastleRoyale/tools/blender/predios/embassy.py` (SHA-256 começa em `a0b7ca5f6bbb3499`)
- **Commit:** o que adicionou este arquivo; `castelo.py` é a versão de `018cc72`, que ainda desenha a guia de pedra inteira em volta do lote, como nas outras ilustrações
- **Blender:** 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise
- **Data:** 2026-12-26
- **Parâmetros:** `embassy-level-1 --res 1152 --super 2 --amostras 24 --saida PASTA`
- **Saída:** 1152x1152 RGBA, renderizado em 2304x2304 e reduzido; sombra no alfa
- **Tempo do render:** 332.2 s
- **Pós-processamento:** renomeado e regravado sem perda com Pillow (`optimize=True`); as cores seguem em 8 bits por canal
- **Sombra:** `render_alfa` apagava a sombra da casa numa faixa vertical perto da borda direita. Um script com Pillow e NumPy, sem render novo, desfez essa atenuação e a trocou por outra em elipse, de centro (900; 655) e raios 215 e 190 px, que volta à original entre y 685 e 735. Só mudou o alfa de pixels de sombra
- **Uso:** ilustração da aba Aliança; mesmo modelo, câmera e luz de `../buildings/embassy-level-1.png`, em resolução maior
