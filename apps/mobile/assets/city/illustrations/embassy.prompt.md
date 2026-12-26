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
- **Sombra:** um script com Pillow e NumPy, a partir do render original e do alfa do objeto (segunda passada de `render_alfa`), refez só o alfa da sombra, sem render novo da imagem. O resíduo abaixo de alfa 8 foi a zero, com transição até 30. A sombra da casa, que `render_alfa` cortava numa faixa vertical, foi desfocada (gaussiano de 10 px) e some até zero numa elipse de centro (885; 705) e raios 240 e 172 px. A sombra de contato da guia some entre x 1050 e 1100. Os pixels opacos são os do render
- **Uso:** ilustração da aba Aliança; mesmo modelo, câmera e luz de `../buildings/embassy-level-1.png`, em resolução maior
