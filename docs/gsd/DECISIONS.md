# Decision log

Decisions made *during execution* that were not already settled in an ADR or a
phase CONTEXT. This is the append-only record of how the plan changed contact
with reality.

**When to add an entry**

- A locked CONTEXT decision turned out to be unworkable (also write an ADR).
- A phase was descoped, extended or reordered.
- Technical debt was accepted.
- An idea was deferred to a later phase.

**When not to add an entry**

- Routine implementation choices already inside Claude's discretion.
- Anything an ADR already answers.

## Format

```
### YYYY-MM-DD — Phase NN — Short title

**Type:** Change | Deferral | Debt | Descope
**What:** ...
**Why:** ...
**Impact:** which phases or documents this affects
**ADR:** ADR-NNN if one was written, otherwise "none needed"
```

---

## Entries

### 2026-08-28 — Phase 05 — Coordenadas de tile permanecem inteiras

**Type:** Change
**What:** A redação do critério da fase 05 menciona geometria PostGIS para
tiles, mas o CONTEXT travado determina coordenadas inteiras `(world_id, x, y)`.
Regiões usarão polígonos PostGIS com GiST; tiles usarão a chave composta e o
índice B-tree correspondentes à grade.
**Why:** Manter a decisão explícita do CONTEXT evita duplicar cada tile como
ponto geométrico e preserva a identidade exata da grade.
**Impact:** A prova espacial da fase 05 cobre o índice GiST de regiões; a prova
de viewport cobre o índice composto de tiles. Uma futura geometria de tile
exigirá nova decisão arquitetural.
**ADR:** ADR-019

### 2026-08-27 — Phase 02.1 — Site institucional dentro do Laravel

**Type:** Change
**What:** O projeto passa a incluir um site institucional público renderizado pelo
Laravel, com páginas localizadas, suporte e conteúdo legal. Isso não cria um
cliente web do jogo: o gameplay continua exclusivo do aplicativo mobile e a API
continua sendo a autoridade.
**Why:** O produto precisa de presença pública, aquisição, suporte e páginas legais
sem duplicar a experiência do jogo nem criar um segundo backend.
**Impact:** A fase 02.1 fica entre a fundação/shell e a autenticação. As fases 03–54
continuam responsáveis pela API, gestão, operação e lançamento; o site não lê nem
altera estado de jogador, mundo ou economia.
**ADR:** ADR-018

### 2026-08-27 — MVP — Command center antes das fases completas

**Type:** Descope
**What:** Os separadores Mundo, Militar e Aliança recebem uma fatia vertical
utilizável: visão territorial limitada pelo servidor, guarnição inicial
persistida e fundação de aliança idempotente. Mapa persistente completo,
treinamento, marchas, combate, convites e território continuam nas fases
05–06, 11–26.
**Why:** Remover telas vazias do MVP sem simular regras de sistemas que ainda
não foram implementados.
**Impact:** As telas podem ser testadas no telefone hoje, mas não representam
as fases completas nem alteram seus critérios de aceite. A fonte de verdade
continua sendo a API; unidades e demais números ficam em `packages/game-data`.
**ADR:** none needed — é uma decisão de escopo e ordem de entrega.

### 2026-08-27 — MVP — Vertical slice jogável antes do restante do roadmap

**Type:** Descope
**What:** Entregar primeiro um MVP utilizável com o fluxo convidado → mundo
iniciante → cidade inicial → produção de recursos → melhoria de edifício. O
MVP não marca as fases 03–09 como concluídas; ele antecipa somente a menor
fatia que permite jogar e validar o loop principal.
**Why:** Validar o produto em execução antes de investir na sequência completa
de mapa multiplayer, tropas, combate, alianças, mercado e LiveOps.
**Impact:** O restante do roadmap continua válido e deve ser retomado após a
validação do MVP. O MVP usa estado autoritativo no servidor, dados de equilíbrio
em packages/game-data, idempotência nas mutações e tipos gerados do contrato.
**ADR:** none needed — é uma decisão de escopo e ordem de entrega.

### 2026-08-24 — Phase 00 — The GSD plan lives in `.planning/`, not `docs/gsd/`

**Type:** Change
**What:** The original brief specified `docs/gsd/` for the phase plan. The
machine-readable plan was written to `.planning/` instead; `docs/gsd/` holds the
human-facing narrative (this file, execution rules, the dependency graph).
**Why:** The installed GSD tooling (`gsd-tools.cjs`, `/gsd:autonomous`) reads
`.planning/ROADMAP.md` and `.planning/STATE.md`. Writing only to `docs/gsd/` would
have produced a plan no tool could execute — the autonomous run would have found
nothing and re-planned from scratch, defeating the purpose of planning ahead.
**Impact:** All phases. `.planning/` is authoritative; keep `docs/gsd/` consistent
with it.
**ADR:** none needed — a tooling-path decision, not an architectural one.

### 2026-08-24 — Phase 00 — DEBT-002: PHPStan analyses first-party code only

**Type:** Debt
**What:** `config/` and `tests/` are excluded from PHPStan analysis.
**Why:** Laravel's stock `config/*.php` files are framework-owned declarative
arrays that trip strict rules with pure noise, and Pest's fluent API
(`$this->getJson()`, `arch()->expect()`) is not statically modelable without a
dedicated plugin. Analysing them produced 30+ errors, none of which indicated a
real defect in our code.
**Impact:** `app/`, `modules/`, `database/` and `routes/` are fully covered at
level 8 with strict rules. Config correctness is covered by `artisan config:show`
and by the suite; test correctness by the suite itself.
**ADR:** none needed.

### 2026-08-24 — Phase 00 — GSD research disabled in config

**Type:** Change
**What:** `.planning/config.json` sets `workflow.research: false`.
**Why:** Every phase ships with a pre-written CONTEXT.md carrying locked decisions
and canonical references. Running `gsd-phase-researcher` would spend tokens
re-deriving settled decisions and risks introducing web-sourced approaches that
contradict the recorded architecture.
**Impact:** All phases plan directly from CONTEXT + roadmap criteria. If a phase
genuinely needs research, enable it for that phase specifically.
**ADR:** none needed.

### 2026-08-24 — Phase 00 — PostGIS migrations unverified on this machine

**Type:** Debt
**What:** PostgreSQL/PostGIS migrations were never executed locally. The host PHP
lacks `pdo_pgsql` and the Docker daemon was stopped; migrations were verified
against SQLite only.
**Why:** Environmental, not a design choice.
**Impact:** Phase 01 makes Docker the canonical development environment and adds a
CI job running migrations against real Postgres + PostGIS. Until that job is green,
no PostGIS-specific behaviour should be described as verified.
**ADR:** none needed — see ADR-004 for the PostGIS decision itself.
### 2026-08-24 — Phase 01 — Seeder idempotency uses firstOrNew + forceFill, not updateOrCreate

**Type:** Change
**What:** `01-CONTEXT.md` § Seeds specifies `updateOrCreate` as the idempotency
mechanism for seeders. `StaffUserSeeder` and `DevelopmentUserSeeder` use
`firstOrNew()` + `forceFill()` + `save()` instead. The requirement itself is
unchanged and still tested: seeding twice produces the same rows with the same
primary keys.
**Why:** `updateOrCreate()` mass-assigns, and `is_staff` is deliberately absent from
`User::$fillable` so no future registration endpoint can escalate a account to staff.
`AppServiceProvider` enables `Model::preventSilentlyDiscardingAttributes()`, so the
attribute is not silently dropped — it throws `MassAssignmentException` and
`php artisan db:seed` fails outright. Adding `is_staff` to `$fillable` would trade a
seeder convenience for a privilege-escalation surface. `forceFill()` bypasses
mass-assignment protection at the one call site that is allowed to, inside a seeder.
**Impact:** Every seeder in every later phase. The idempotency pattern for this
project is `firstOrNew` + `forceFill` + `save`, with `$user->exists ?` guards on any
attribute a re-run must not overwrite. Covered by
`tests/Feature/Database/SeederTest.php`.
**ADR:** none needed — an implementation detail of a seeder, not an architectural
decision. ADR-016 and the mass-assignment posture are unchanged.

### 2026-09-06 — Phase 09 — Database game-data import deferred; JSON stays the runtime source

**Type:** Change
**What:** ADR-013 states the database is the runtime source of truth for game
data, imported by `php artisan game:import-data`. Phase 09 ships
`game:import-data` as a real, load-bearing command — the import-time validator
ADR-013 also calls for — but it validates the versioned JSON bundle in place; it
does not write to a database table, and `GameDataCatalog` keeps reading the JSON
bundle from disk at request time, as it has since Phase 05.
**Why:** Phases 05-08 already ship seven consumers of `GameDataCatalog` reading
JSON at runtime. Making the database authoritative now would mean a new table
and migration, a rewrite of every consumer, and new `RefreshDatabase` seeding
for every feature test touching a building — none of which any Phase 09 success
criterion requires, and none of which is needed until a phase actually wants
content to ship without a deploy.
**Impact:** Content changes still require a deploy until the database path
lands. `config/game.php`'s "Game data source" comment reflects this. The
database becomes the runtime source when Phase 31 (Events & LiveOps) or
Phase 34 (Admin) — whichever lands first — actually needs it.
**ADR:** ADR-020.

### 2026-12-23 — Phase 10 — Technology card size comes from the lane, not from 96x120pt

**Type:** Change
**What:** `10-UI-SPEC.md` fixes the node card at 96x120pt, truncates the
prerequisite caption to one line and hangs the state badge over the card's corner.
The card now takes an equal share of the measured lane (minimum 144pt, a token
expression), its height follows the text, and the state badge sits inside the top
row. Wide screens show the categories in two columns. Still one lane per tier, and
a lane that does not fit still scrolls horizontally.
**Why:** At 96pt most names and prerequisites were cut or spilled out of the card in
pt-BR and es, the lane's ScrollView clipped the badge, and most of the screen width
stayed empty.
**Impact:** Phase 10's Spacing Scale and Layout Strategy §5 (the truncated caption).
State grammar (border style, badge glyph and presence, progress bar) is unchanged.
**ADR:** none needed.

### 2026-12-23 — Phase 02 — Badge status moves from the fill to the outline

**Type:** Change
**What:** Every `Badge` variant uses `text.primary` on `surface.overlay`; the status
colour is the outline.
**Why:** With the status colour as the fill, no text token reaches 4.5:1 on the dark
`danger` (best 4.37:1) and none does on the light `success` (best 4.42:1).
**Impact:** Every screen with a badge. The palette is unchanged.
`apps/mobile/__tests__/badge-contrast.test.tsx` enforces AA per variant and theme.
**ADR:** none needed.

### 2026-12-24 — Phase 10 — The tree marks what can be researched now

**Type:** Change
**What:** `10-UI-SPEC.md` §C kept "can be ordered now" out of the card, one tap deeper
in the sheet, and its Color table excluded `accent.gold`. An available card now carries
the city's upgrade arrow when its sheet would offer "Research", and the band above the
tree says what to do while nothing is under research, or to connect when the device is
known to be offline. One rule, `researchState.ts`,
decides the card, the band and the sheet's button.
**Why:** With the queue free, finding what was affordable meant opening up to 16 sheets.
The city already answers the same question with the same arrow.
**Impact:** Phase 10's §C, §D and Color table, annotated in place. The four states and
their shapes are unchanged. Presentation only: the server still decides every order.
**ADR:** none needed.

### 2026-12-24 — Phase 02 — A button is 8pt wider, so its busy mark has room

**Type:** Change
**What:** `Button` has 20pt of side padding (`lg` + `xs`) instead of 16. While loading,
the mark takes its room from there and leaves 8pt on each side instead of 2.
**Why:** On a button as wide as its label, such as the refresh of the stale-data notice,
the busy label touched the outline. Growing only while busy would move the notice.
**Impact:** Every button sized by its label is 8pt wider. Full-width ones look the same.
**ADR:** none needed.

### 2026-12-26 — Phase 10 — A technology is shown by its picture

**Type:** Change
**What:** `10-UI-SPEC.md` allowed only icons on the research tree. Each technology now has
a rendered picture, on its card and in its sheet (`technologyArt.ts`), and the glyph per
technology is gone: a code the app does not know shows its category's. `logistics`,
`construction` and `siege` have new category glyphs, with no truck, wrench or crosshair.
**Why:** Sixteen equal boxes with system glyphs read as a form, beside a city of 3D buildings.
**Impact:** Phase 10's Assets section and §C's card content. The four states and their shapes
are unchanged; the state badge now sits under the level.
**ADR:** none needed.
