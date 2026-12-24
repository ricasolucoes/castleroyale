# Arte 3D pré-renderizada (piloto)

`castelo.py` modela os prédios e o chão da cidade e renderiza todos com a mesma câmera ortográfica (elevação de 36,87°, prédios e lotes a 45°), o mesmo sol, a mesma escala (10 unidades = 1 lote) e a mesma paleta (`COR`). Não usa textura, malha nem download externo.

```bash
B=/opt/homebrew/bin/blender   # 5.2.1
nice -n 10 $B -b --python-exit-code 1 -P tools/blender/castelo.py -- \
  palace-level-1 palace-level-2 palace-level-3 farm-level-1 \
  --super 2 --amostras 24 --cpu --saida PASTA --glb PASTA/glb
nice -n 10 $B -b --python-exit-code 1 -P tools/blender/castelo.py -- \
  chao --escala-chao 2 --amostras 40 --cpu --saida PASTA --glb PASTA/glb
python3 tools/blender/montagem.py PASTA CAPTURA_DA_CIDADE.jpg 1556   # precisa do Pillow; 1556 = y onde a cena termina na captura de 824x1830
```

- Teste rápido: `--super 1 --amostras 10`.
- Sem `--cpu`, usa a GPU por Metal. A primeira compilação dos shaders passou de 5 minutos na máquina carregada e foi interrompida; esse caminho não foi validado.
- Prédio novo: uma função que devolve `Malha`, registrada em `PREDIOS`. Frente em `-Y` (face esquerda, iluminada), lateral em `+X`. O modelo tem de caber no lote (lado de 6,35) e no quadrado da célula.
- As fileiras de lotes têm passo de 118 pt (célula de 103 pt mais 15 pt para o rótulo). `PASSO_LINHA` muda isso.
- `grade.json` traz o centro de cada lote e a célula do prédio em pontos, para 412 de largura.
- Os `.glb` guardam geometria (Draco) e cor chapada por material. Pedra, madeira, musgo e oclusão são procedurais e só existem no render do Blender.
- Os `.glb` não ficam neste repositório: a malha só entra se a direção 3D for escolhida. `--glb` grava na pasta indicada; sem ele, nada é exportado.
