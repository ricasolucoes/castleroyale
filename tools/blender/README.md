# Arte 3D pré-renderizada

`castelo.py` tem o kit de peças, o palácio, a Fazenda 1 e o chão da cidade, e carrega os outros prédios de `predios/*.py`. Tudo é renderizado com a mesma câmera ortográfica (elevação de 36,87°, prédios e lotes a 45°), o mesmo sol, a mesma escala (10 unidades = 1 lote) e a mesma paleta (`COR`). Não usa textura, malha nem download externo.

```bash
B=/opt/homebrew/bin/blender   # 5.2.1
nice -n 10 $B -b --python-exit-code 1 -P tools/blender/castelo.py -- \
  palace-level-1 palace-level-2 palace-level-3 farm-level-1 \
  --super 2 --amostras 24 --cpu --saida PASTA --glb PASTA/glb
nice -n 10 $B -b --python-exit-code 1 -P tools/blender/castelo.py -- \
  chao --escala-chao 2 --amostras 40 --cpu --saida PASTA --glb PASTA/glb
python3 tools/blender/montagem.py folha PASTA --chao PASTA_DO_CHAO   # todos os prédios da pasta em 512, 206, 64 px e 64 px em cinza
python3 tools/blender/montagem.py PASTA CAPTURA_DA_CIDADE.jpg 1556   # tela da cidade com os quatro do piloto; precisa do Pillow; 1556 = y onde a cena termina na captura de 824x1830
```

- Teste rápido: `--super 1 --amostras 10`.
- Sem `--cpu`, usa a GPU por Metal. A primeira compilação dos shaders passou de 5 minutos na máquina carregada e foi interrompida; esse caminho não foi validado.
- Cada prédio sai com um `.prompt.md` ao lado: script e SHA-256, versão do Blender, data e parâmetros.
- `montagem.py` otimiza todos os `*-level-*.png` da pasta; acima de 240 KB, arredonda a cor para 6 bits por canal.
- Prédio novo: módulo em `predios/`, com `PREDIOS` e, se precisar, `ESCALA`, `COR` e `TIPO`. O formato está no cabeçalho de `castelo.py`. Módulo com erro é ignorado com aviso e só impede os prédios dele; nome não encontrado encerra com código 1.
- Frente em `-Y` (face esquerda, iluminada), lateral em `+X`. O modelo tem de caber no lote (lado de 6,35) e no quadrado da célula; há aviso quando encosta na borda.
- Cada nível muda a altura e o contorno. Confira na linha de 64 px em cinza da folha.
- Janelas são de vidro âmbar moderado por padrão. `acesa=True` é bem mais forte e serve só como sinal de atividade.
- Azul só no palácio e em estandartes. Telhado de `palha` sai como colmo.
- As fileiras de lotes têm passo de 118 pt (célula de 103 pt mais 15 pt para o rótulo). `PASSO_LINHA` muda isso.
- `grade.json` traz o centro de cada lote e a célula do prédio em pontos, para 412 de largura.
- Os `.glb` guardam geometria (Draco) e cor chapada por material. Pedra, madeira, musgo e oclusão são procedurais e só existem no render do Blender.
- Os `.glb` não ficam neste repositório: a malha só entra se a direção 3D for escolhida. `--glb` grava na pasta indicada; sem ele, nada é exportado.
