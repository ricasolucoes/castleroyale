# Release Notes

---

## [Unreleased](https://github.com/ricagames-studio/castleroyale/compare/f754f7f...develop)

### ✨ Novidades

- [ ] **Phase 01 — Engineering Foundation** — Docker stack, CI, migrations contra
      PostgreSQL + PostGIS, seeds de desenvolvimento e Makefile
- [x] **Excluir conta** — no Perfil, com confirmação; apaga a conta, a cidade e o
      progresso no servidor (`DELETE /auth/account`)

### 🎨 Melhorias

- [x] **Entrada** — jogar como convidado é a ação principal, com o formulário de e-mail
      logo abaixo para quem já tem conta
- [x] **Abertura da história** — texto sobre fundo sólido, sem ficar em cima da arte, e
      barra que separa capítulos lidos, atual e seguintes
- [x] **Tema claro** — cores de ação, aviso e recursos mais escuras, legíveis sobre os
      fundos claros
- [x] **Militar** — poder e tropas no alto da tela, números com separador de milhar e aviso
      de que o treinamento ainda não existe
- [x] **Aliança** — membros numa lista só, com o líder no topo e o jogador marcado; o
      formulário de fundação mostra as regras e o que falta preencher
- [x] **Mapa do mundo** — terreno, matas, serras, rio, estrada e castelos em 3D no lugar dos
      símbolos sobre quadrados, com o nome do governador e a sigla da aliança em cada cidade
- [x] **Pontes** — ponte de pedra onde a estrada corta o rio, no lugar da terra sobre a água
- [x] **Atlas do reino** — ilustrações em 3D com os castelos e os terrenos do mapa
- [x] **Cidade** — prédios assentados na grama, sem a moldura de pedra em volta de cada lote,
      trilhas de terra no lugar da malha de calçamento e moradores andando pelas ruas
- [x] **Cidades no mapa** — a folha diz se a cidade é sua ou de outro jogador, e a sua tem
      "Entrar na cidade"
- [x] **Militar e Aliança sem conexão** — os dados continuam na tela, com aviso
- [x] **Perfil e Pesquisa sem conexão** — os dados continuam na tela, com aviso
- [x] **Sair da conta** — quem joga como convidado confirma antes de sair e pode vincular
      e-mail e senha na mesma folha
- [x] **Mensagens de falha** — sem conexão, servidor sem resposta e erro do servidor têm
      textos próprios, iguais em todas as telas
- [x] **Folhas de pesquisa e de lote** — custo, tempo, requisito e recurso que falta com
      rótulo, nome da pesquisa que ocupa a fila e botão de fechar
- [x] **Barra de recursos** — números legíveis nos dois temas e sinal de armazém cheio sem
      corte nem linha extra
- [x] **Cidade** — nome da cidade e fila de construção em faixas próprias, acima e abaixo
      da cena, sem cobrir lotes nem cronômetros
- [x] **Pesquisa** — cards ocupam a largura da tela, com duas colunas de categorias em
      telas largas
- [x] **Melhorias na cidade** — seta nos edifícios que já podem ser melhorados, e a fila
      vazia diz se há melhoria pronta, se faltam recursos ou se tudo está no nível máximo
- [x] **Login** — o destaque passa para a entrada por e-mail quando há texto nos campos, e
      o botão tocado mostra que está carregando
- [x] **Controles do mapa** — "Centralizar cidade" só aparece com o mapa fora do lugar, e o
      Atlas do reino fica no canto oposto
- [x] **Terrenos** — descrições curtas, com o efeito na defesa e na marcha
- [x] **Vincular conta sem conexão** — o botão fica desativado no Perfil e na folha de
      saída, com o motivo escrito acima dele
- [x] **Saída da conta** — o botão tocado mostra o andamento, e a folha diz que a tela de
      entrada vem em seguida
- [x] **Perfil** — mundo e cidade num só cartão, sem o código do mundo nem o selo "Sessão
      ativa", e duas colunas no tablet
- [x] **Militar e Aliança no tablet** — usam a largura da tela, com números e nomes maiores;
      membros em duas colunas, Nome e Sigla lado a lado ao fundar
- [x] **Aliança de um só membro** — diz que ainda não é possível receber outros
- [x] **Pesquisa** — aviso de queda logo abaixo dos recursos e em duas linhas sem conexão, lista
      mais alta; sem a faixa de categorias quando a árvore inteira cabe na tela
- [x] **Militar, Aliança e Perfil no tablet** — o conteúdo ocupa a altura da tela, com a
      Embaixada, o Palácio e o soldado maiores e as ações na metade de baixo
- [x] **Leitor de tela** — falha repetida volta a ser falada, tempos por extenso e estado
      de cada tecnologia no próprio cartão; Escape fecha as folhas na web

### 🐛 Correções

- [x] **Entrar com Google e Apple** — os botões só aparecem quando o login pelo provedor
      está ligado no app; antes enviavam um e-mail no lugar da credencial
- [x] **Campos de texto** — contorno visível nos dois temas e um só destaque de foco,
      também no Firefox
- [x] **Cidade no tema claro** — lote vazio e lote selecionado se destacam do terreno
- [x] **Tentar novamente** — volta a consultar o servidor mesmo com a primeira carga
      parada por falta de conexão, inclusive no mapa do Mundo
- [x] **Troca de conta** — dados e terreno selecionado de uma conta não aparecem na
      seguinte
- [x] **Cidade sem conexão** — a cidade já carregada continua na tela, com aviso e nova
      tentativa, em vez de dar lugar à mensagem de erro
- [x] **Contagens** — pesquisa e fila de construção andam entre as buscas e não voltam ao
      reabrir a folha
- [x] **Selos** — texto legível em todas as variantes, nos temas claro e escuro
- [x] **Pesquisa** — faixa de categorias não encolhe nem estica; nome, pré-requisito e
      selo de estado aparecem inteiros
- [x] **Cidade** — nível do prédio visível, e nome inteiro na legenda do lote
- [x] **Cidade** — a rolagem termina na última fileira de lotes, sem terreno vazio depois
- [x] **Mapa do mundo** — arrastar o mapa não abre mais a folha de um terreno
- [x] **Aviso de queda** — não muda de tamanho nem desloca a tela ao tocar em "Tentar
      novamente"

---

## [v0.1.0 (2026-08-24)](https://github.com/ricagames-studio/castleroyale/commit/f754f7f)

### ✨ Novidades

- [x] **Monorepo** — npm workspaces com `apps/mobile` e `packages/*`, ao lado da API PHP
- [x] **API Laravel 13** — modular monolith no namespace `Game\`, com Sanctum, Horizon
      (seis filas), Reverb, Octane e backoffice Filament
- [x] **Shared kernel** — `Clock` (tempo autoritativo do servidor), `ResourceAmount` e
      `ResourceBundle` (economia inteira com aritmética checada), catálogo `ErrorCode`
      e envelope único de resposta
- [x] **App mobile Expo SDK 57** — React Native 0.86, TypeScript strict, Metro
      ciente do monorepo, Reanimated, Skia, MMKV e SecureStore
- [x] **Plano GSD completo** — 55 fases (00–54) com objetivo, dependências, critérios
      de sucesso observáveis e decisões travadas por fase

### 🎨 Melhorias

- [x] **Health endpoint** — `GET /api/v1/health` reporta dependências e as três
      versões de conteúdo (data, combat, economy)
- [x] **Correlação de requisições** — `X-Request-Id` sanitizado, propagado no contexto
      de log e devolvido na resposta

### 🐛 Correções

- [x] **Boot da aplicação** — removida chamada `Date::use()` inválida que quebrava a
      inicialização
- [x] **Seeder de staff** — `env()` trocado por `config()`; `env()` retorna null com
      config cacheada
- [x] **Gate do Horizon** — referenciava coluna `is_staff` inexistente; migration criada

### 🔧 Técnico

**Qualidade:** Pest com 33 testes e 300 asserções, incluindo testes de arquitetura que
falham o build se a camada de domínio importar o framework ou chamar `now()`. PHPStan
nível 8 com strict rules, zero erros. Pint limpo.

**Decisões:** 17 ADRs registrados — modular monolith, namespace neutro, PostgreSQL +
PostGIS, fronteiras do Redis, autoridade do servidor, eventos de domínio, Reverb,
combate determinístico, economia inteira, rotação de tokens, sharding de mundos,
balanceamento data-driven, observabilidade, versionamento de conteúdo, ULIDs e
contrato OpenAPI.

**Limitações conhecidas:** o host não possui `pdo_pgsql` e o daemon do Docker estava
parado, então migrations contra PostgreSQL/PostGIS **não foram executadas** nesta
máquina — foram validadas apenas contra SQLite. A Phase 01 torna o Docker o ambiente
canônico e adiciona job de CI rodando migrations contra Postgres + PostGIS real.
