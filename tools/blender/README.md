# Arte 3D pré-renderizada

`castelo.py` tem o kit de peças e o palácio, e carrega os outros prédios de `predios/*.py` e as peças da cena da cidade de `cidade.py`. Tudo é renderizado com a mesma câmera ortográfica (elevação de 36,87°, prédios e lotes a 45°), o mesmo sol, a mesma escala (10 unidades = 1 lote) e a mesma paleta (`COR`). Não usa textura, malha nem download externo.

```bash
B=/opt/homebrew/bin/blender   # 5.2.1
nice -n 10 $B -b --python-exit-code 1 -P tools/blender/castelo.py -- \
  palace-level-1 palace-level-2 palace-level-3 farm-level-1 \
  --super 2 --amostras 24 --cpu --saida PREDIOS
nice -n 10 $B -b --python-exit-code 1 -P tools/blender/castelo.py -- cidade --super 2 --amostras 24 --cpu --saida PECAS
python3 tools/blender/montagem.py folha PREDIOS --chao PECAS/city_ground_3d.jpg   # otimiza e mostra em 512, 206, 64 px e 64 px em cinza
python3 tools/blender/montagem.py pecas PECAS                                      # otimiza lot_empty, lot_grove e city_wall
python3 tools/blender/montagem.py prova PREDIOS PECAS prova.png --tela 412x700     # cena da cidade em 2x
```

`montagem.py` precisa de Pillow e NumPy.

## Peças do Mundo

`mapa.py` tem o chão, as manchas de terreno, a água, a estrada, o relevo, as matas e os castelos do mapa. Uma casa tem 10 unidades e 256 px.

```bash
nice -n 10 $B -b --python-exit-code 1 -P tools/blender/castelo.py -- mapa --super 2 --amostras 24 --saida MAPA
python3 tools/blender/montagem.py mapa MAPA apps/mobile/assets/map   # map_sprites.png, map_sprites.json e map_ground.jpg
```

- O app põe cada peça na sua casa em `rendering/scenery.ts`. A posição depende só do terreno e das coordenadas.
- O rio é uma curva que passa perto do centro de cada casa, carimbada com `shore` e `water` em tamanhos que variam pouco. O desvio, a largura e o corte dos cantos são as constantes `RIVER_*` de `scenery.ts`.
- A mata usa `forest_*` só na casa cercada de mata. Na beira, cada quarto da casa recebe um arvoredo (`map_grove_*`) ou um grupo de quatro árvores (`map_copse_*`), que avança, recua ou falta. O espaço que as copas ocupam está em `WOODS`, em `scenery.ts`: mudou o tamanho da peça em `mapa.py`, mude lá, senão a árvore cobre água, estrada ou castelo.
- Montanha e colina isoladas usam `map_mountains_*` e `map_hills_*`. Em bloco, `raise`, em `scenery.ts`, monta o maciço com três tamanhos: `map_range_*` e `map_downs_*` (2,5 casas) só por dentro, `map_crag_*` e `map_knoll_*` em cada casa e no encontro de quatro casas, e `map_spur_*` e `map_knoll_*` pequenos na beira. O pé dessas peças some no chão, para uma se emendar com a outra. O espaço de cada uma está em `RELIEF`: mudou a altura ou a largura em `mapa.py`, mude lá.
- A estrada segue uma onda longa por fileira ou coluna (`ROAD_STRAY`), e a virada de uma casa é uma curva só. O ramo de um T abre ao encontrá-la, e a casa sozinha vira um trecho de trilha.
- A margem de lago e de rio largo entra e sai por `LAKE_SHORE` e `LAKE_WAVE`. O chão de colina e de montanha encolhe na beira do bloco e transborda em manchas pequenas (`spread`).
- `map_reeds_*` são os juncos da margem.
- As manchas passam da casa e se desfazem, sem sombra (`plana=True`): a sombra escurecia a beira e mostrava cada carimbo.
- O tamanho no mapa e o ponto do chão ficam em `MAPA`, em `montagem.py`.
- As pontes (`map_bridge_we`, estrada de oeste a leste, e `map_bridge_ns`, de norte a sul) ficam onde a estrada corta o rio. As `_long` têm três casas, e `montagem.py mapa` corta cada uma em `first`, `middle` e `last` para travessias de duas casas ou mais. São 16 tábuas e 10 capas de mureta por casa: mudar esse passo desencontra os cortes.
- A câmera achata a profundidade, então o comprimento da `ns` e a largura da `we` são divididos por `SEN_ELEV`. A `map_bridge_ns_long` usa uma tela larga (768 px) só para o plano que recebe a sombra cobrir a ponte inteira.
- Para refazer só as pontes, renderize os quatro alvos na pasta que já tem as outras peças e rode `montagem.py mapa`.

## Atlas do reino

`atlas.py` faz as quatro ilustrações da folha do Atlas, cada uma numa cena só, com os castelos, as árvores, as pontes e as cores do Mundo.

```bash
nice -n 10 $B -b --python-exit-code 1 -P tools/blender/atlas.py -- tudo --super 2 --amostras 32 --saida ATLAS
python3 tools/blender/atlas.py fechar ATLAS apps/mobile/assets/map   # reduz, comprime e grava os .prompt.md
```

- O desenho de cada lugar está em `MUNDO`, `REGIAO`, `CASTELOS` e `TERRENOS`: pontos da serra, dos rios e das estradas, elipses de mata e de colina, posição dos castelos.
- Onde a estrada corta um rio, a ponte `map_bridge_we` entra sozinha, girada e na medida do rio.
- Os recortes (`borda`) se desfazem na grama e não precisam de cor atrás em nenhum tema.
- O castelo de aliado está em `aliado.py`, e o mapa, a folha da cidade e o Atlas usam o mesmo modelo. A diferença entre os três é a silhueta: ponta no meio (seu), torre quadrada no meio (outro), duas torres com o meio baixo (aliado).
- O mar só existe no mapa-múndi, como limite do reino; o contrato não tem esse terreno.
- Mudou a proporção de uma imagem: basta `px`. O app calcula a altura da fileira pelo arquivo.

## Escolha do mundo

`reino.py` faz a ilustração da tela de escolha do mundo com a cena de `atlas.py` e o palácio de nível 1. O desenho está em `REINO`.

```bash
nice -n 10 $B -b --python-exit-code 1 -P tools/blender/reino.py -- --super 2 --amostras 64 --saida REINO
python3 tools/blender/reino.py fechar REINO apps/mobile/assets/onboarding   # reduz, comprime, grava o .prompt.md e confere a folga
```

- `fechar` termina com erro se a cena tocar a borda ou sobrar mais de 2% em algum lado. Quem encosta em cima é o pico da serra: mudou `neve`, `matas` ou `semente`, o sorteio muda e a altura dele também.
- `montar` tira os tufos de capim perto da água, da estrada e da borda e põe um miolo nos pinheiros, porque o fundo claro aparecia entre as folhas.

## Introdução e entrada

`historia.py` faz as quatro cenas da introdução e a da entrada, em `apps/mobile/assets/story/`, com o terreno de `atlas.py`, o Palácio e as peças dos prédios. A câmera é em perspectiva e baixa; luz, céu, neblina e terreno de cada cena estão em `CENAS`.

```bash
nice -n 10 $B -b --python-exit-code 1 -P tools/blender/historia.py -- tudo --escala 1 --amostras 72 --saida HISTORIA
python3 tools/blender/historia.py fechar HISTORIA apps/mobile/assets/story          # JPEG, .prompt.md e conferência
python3 tools/blender/historia.py cortes apps/mobile/assets/story CORTES.png        # os cortes do app e a miniatura de 128 px
```

- Teste rápido: `--escala .5 --amostras 16`, uns 30 s por cena.
- `fechar` termina com erro se faltar uma cena, se o tamanho ou o peso saírem do limite ou se o céu da entrada passar da luminância 0,08 nos 45% de cima, onde fica o título. A área do castelo não conta: mudou a câmera da entrada, mude a máscara em `conferir`.
- A neblina entra no fim de cada material (`enevoar`), na cor do horizonte, e só a câmera a vê. Material novo com transparência própria precisa de `mat["sem_nevoa"] = 1`.

## Pesquisa

`tecnologias.py` faz um objeto por tecnologia de `technologies.json`, com a cena, os materiais e as peças dos prédios. O giro e o modelo de cada código estão em `OBJETOS`.

```bash
nice -n 10 $B -b --python-exit-code 1 -P tools/blender/tecnologias.py -- tudo --super 3 --amostras 48 --saida TEC
python3 tools/blender/tecnologias.py fechar TEC apps/mobile/assets/technology      # reduz a 384 px e 256 cores, grava os .prompt.md e confere
python3 tools/blender/tecnologias.py folha apps/mobile/assets/technology FOLHA.png   # 128, 96 e 64 px nos dois fundos; --cinza para conferir sem cor
```

- O quadro se ajusta ao objeto (`OCUPA`, 92% do lado maior). Não há lote nem sombra em volta, porque a imagem aparece sobre o fundo do cartão nos dois temas.
- Ferro escuro some no tema escuro e aço claro some no tema claro: use `tec_aco` e `tec_aco_claro`, e ponha peça escura atrás de peça clara.
- `fechar` termina com erro se faltar um código, se o PNG sair do tamanho, do centro ou da ocupação, ou se os 16 passarem de 1,2 MB.

## Base dos prédios

A placa do lote (`caixa` de 4,8 ou mais de lado, na altura do chão) vira terra que se desfaz na grama, e `meio_fio` põe pedras soltas e capim no lugar da guia inteira, que fazia cada prédio parecer uma ficha sobre o gramado. `PRADO` é a cor da grama da Cidade e do Mundo.

## Peças da cidade

A tela monta a cena em camadas, porque a altura das fileiras muda com o aparelho. Cada nome é um alvo de `castelo.py`; `cidade` gera os quatro. Os arquivos ficam em `apps/mobile/assets/city/`, e os prédios em `apps/mobile/assets/city/buildings/`.

| Alvo | Saída | Uso |
|---|---|---|
| `lot_empty` | PNG 512x512 | lote livre, com o losango dos prédios |
| `lot_grove` | PNG 512x512 | arvoredo nas células que sobram na última fileira |
| `city_ground_3d` | JPEG 1024x1536 | calçamento sob toda a cena, em `cover`; a largura equivale a 4 lotes |
| `city_wall` | PNG 1640x424, 256 cores | muralha de borda a borda depois da última fileira; pode ser cortada por baixo |

- Losango do lote no quadrado da célula: centro em (0,500; 0,650), da esquerda e do alto; meia-largura 0,428 e meia-altura 0,258, contando a guia.
- A guia dos prédios varia pouco entre os tipos (`ESCALA` de cada módulo). O lote vazio usa 1,01, entre os dois valores mais comuns, 1,00 e 1,02.
- O calçamento é escuro e frio (`CALCADA`) para as guias e os prédios marrons se destacarem. Não tem lote nem marco, então aceita qualquer corte.

`obra.py` (alvos `scaffold_front` e `scaffold_back`, mesmas opções `--super`, `--amostras` e `--saida`) faz o andaime que o app desenha na frente e atrás de qualquer prédio em obra, no mesmo quadrado.

## Notas

- Teste rápido: `--super 1 --amostras 10`.
- Sem `--cpu`, usa a GPU por Metal. A primeira compilação dos shaders levou 5 minutos em 2026-12-25; depois dela, a peça que levava 6 a 25 s na CPU leva quase o mesmo e deixa a CPU livre.
- Cada imagem sai com um `.prompt.md` ao lado: script, SHA-256, commit, versão do Blender, data e parâmetros.
- `montagem.py` otimiza todos os `*-level-*.png` da pasta; acima de 240 KB, arredonda a cor para 6 bits por canal.
- Prédio novo: módulo em `predios/`, com `PREDIOS` e, se precisar, `ESCALA`, `COR` e `TIPO`. O formato está no cabeçalho de `castelo.py`. Módulo com erro é ignorado com aviso e só impede os prédios dele; nome não encontrado encerra com código 1.
- Frente em `-Y` (face esquerda, iluminada), lateral em `+X`. O modelo tem de caber no lote (lado de 6,35) e no quadrado da célula; há aviso quando encosta na borda.
- Cada nível muda a altura e o contorno. Confira na linha de 64 px em cinza da folha.
- Janelas são de vidro âmbar moderado por padrão. `acesa=True` é bem mais forte e serve só como sinal de atividade.
- Azul só no palácio e em estandartes. Telhado de `palha` sai como colmo.
- Os `.glb` guardam geometria (Draco) e cor chapada por material. Pedra, madeira, musgo e oclusão são procedurais e só existem no render do Blender.
- Os `.glb` não ficam neste repositório. `--glb` grava na pasta indicada; sem ele, nada é exportado.
