# map_sprites.png

Peças do Mundo numa folha só; posições em `map_sprites.json`. Alvos `mapa` de `castelo.py`.

- `patch_forest`: Chão de mata, de beira irregular.
- `patch_hills`: Chão de colina, de beira irregular.
- `patch_mountains`: Chão de rocha, de beira irregular.
- `shore`: Margem de areia.
- `water`: Água do rio.
- `road`: Terra batida da estrada.
- `forest_a`: Mata fechada, de copas em alturas diferentes.
- `forest_b`: Mata fechada, de copas em alturas diferentes.
- `forest_c`: Mata fechada, de copas em alturas diferentes.
- `grove_a`: Arvoredo redondo, mais baixo e ralo na beira, para o contorno da mata.
- `grove_b`: Arvoredo redondo, mais baixo e ralo na beira, para o contorno da mata.
- `grove_c`: Arvoredo redondo, mais baixo e ralo na beira, para o contorno da mata.
- `copse_a`: Arvoredo redondo, mais baixo e ralo na beira, para o contorno da mata.
- `copse_b`: Arvoredo redondo, mais baixo e ralo na beira, para o contorno da mata.
- `copse_c`: Arvoredo redondo, mais baixo e ralo na beira, para o contorno da mata.
- `reeds_a`: Juncos e seixos da beira do rio.
- `reeds_b`: Juncos e seixos da beira do rio.
- `hills_a`: Colinas de grama seca, com pedras e moitas.
- `hills_b`: Colinas de grama seca, com pedras e moitas.
- `mountains_a`: Montanhas de rocha com neve no cume e pinheiros no pé.
- `mountains_b`: Montanhas de rocha com neve no cume e pinheiros no pé.
- `trees`: Duas árvores e uma moita no campo.
- `rocks`: Pedras e moitas floridas no campo.
- `bridge_we`: Ponte de pedra e tábuas, estrada oeste-leste, uma casa.
- `bridge_we_first`: Ponte de pedra e tábuas, estrada oeste-leste, 3 casas, cortada em pontas e meio por montagem.py.
- `bridge_we_middle`: Ponte de pedra e tábuas, estrada oeste-leste, 3 casas, cortada em pontas e meio por montagem.py.
- `bridge_we_last`: Ponte de pedra e tábuas, estrada oeste-leste, 3 casas, cortada em pontas e meio por montagem.py.
- `bridge_ns`: Ponte de pedra e tábuas, estrada norte-sul, uma casa.
- `bridge_ns_first`: Ponte de pedra e tábuas, estrada norte-sul, 3 casas, cortada em pontas e meio por montagem.py.
- `bridge_ns_middle`: Ponte de pedra e tábuas, estrada norte-sul, 3 casas, cortada em pontas e meio por montagem.py.
- `bridge_ns_last`: Ponte de pedra e tábuas, estrada norte-sul, 3 casas, cortada em pontas e meio por montagem.py.
- `castle_player`: Castelo do jogador: o Palácio de telhado azul e ouro.
- `castle_ally`: Castelo de aliado: duas torres redondas de telhado verde, com o salão baixo entre elas.
- `castle_other`: Castelo de outro governador: telhado vermelho.

- **Origem:** modelo e materiais procedurais, sem imagem gerada por IA, sem malha nem textura de terceiros
- **Script:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `b442eddd585482c5`), `CastleRoyale/tools/blender/mapa.py` (SHA-256 começa em `cda169b74cf86cbc`)
- **Commit:** `d50ac48` mais alterações ainda não commitadas nesses scripts; vale o SHA-256
- **Blender:** 5.2.1 LTS, Cycles na CPU, 4 threads, denoise OpenImageDenoise
- **Parâmetros:** `map_forest_a --super 1 --amostras 28 --cpu --saida PASTA`
- **Data:** 2026-12-25
- **Pontes, à parte:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `5e10760e9be34f76`), `CastleRoyale/tools/blender/mapa.py` (SHA-256 começa em `85270099c6431a13`); `8281674` mais alterações ainda não commitadas nesses scripts; vale o SHA-256; 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise; `map_bridge_we --super 2 --amostras 24 --saida PASTA`
- **Beira da mata e do rio, à parte:** `CastleRoyale/tools/blender/castelo.py` (SHA-256 começa em `5e10760e9be34f76`), `CastleRoyale/tools/blender/mapa.py` (SHA-256 começa em `b8cd9c3699c5fce4`); `50bc7cb` mais alterações ainda não commitadas nesses scripts; vale o SHA-256; 5.2.1 LTS, Cycles na GPU, denoise OpenImageDenoise; `map_grove_a --super 2 --amostras 24 --saida PASTA`
- **Pós-processamento:** `tools/blender/montagem.py mapa`, paleta de 256 cores RGBA
