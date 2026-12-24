import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ResourceBundle, Technology, WorldTile } from '@castleroyale/contracts';
import { SUPPORTED_LOCALES } from '@castleroyale/localization';

import { TechnologyDetailSheet } from '../src/features/technology/components/TechnologyDetailSheet';
import { WorldTileDetailSheet } from '../src/features/world/components/WorldTileDetailSheet';

// The sentences these sheets build, as the player reads them in each language.

let mockLanguageTag = 'pt-BR';
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: mockLanguageTag }] }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    BottomSheetScrollView: View,
  };
});
jest.mock('../src/features/world/components/CastleFigure', () => ({ CastleFigure: () => null }));
jest.mock('../src/features/technology/api/useResearchTechnology', () => ({
  useResearchTechnology: () => ({
    mutate: jest.fn(),
    reset: jest.fn(),
    isPending: false,
    error: null,
    variables: undefined,
    context: undefined,
  }),
}));

describe('distance of a tile from the city', () => {
  function openTile(distance: number) {
    render(
      <WorldTileDetailSheet
        tile={{ id: 't', region_id: 'r', x: 22, y: 17, terrain: 'hills' } as WorldTile}
        status="ready"
        open
        distance={distance}
        onClose={jest.fn()}
        onRetry={jest.fn()}
        onReset={jest.fn()}
        onEnterCity={jest.fn()}
      />,
    );
  }

  it.each([
    ['pt-BR', 1, 'A 1 terreno da sua cidade'],
    ['pt-BR', 2, 'A 2 terrenos da sua cidade'],
    ['en', 1, '1 tile from your city'],
    ['en', 2, '2 tiles from your city'],
    ['es', 1, 'A 1 casilla de tu ciudad'],
    ['es', 2, 'A 2 casillas de tu ciudad'],
  ])('in %s, %i away, reads "%s"', (locale, distance, expected) => {
    mockLanguageTag = locale;
    openTile(distance);
    expect(screen.getByText(expected)).toBeTruthy();
  });

  it.each(SUPPORTED_LOCALES)('is left out on the city tile itself in %s', (locale) => {
    mockLanguageTag = locale;
    openTile(0);
    expect(screen.queryByText(/da sua cidade|from your city|de tu ciudad/)).toBeNull();
  });
});

describe('a city on the map', () => {
  it.each([
    ['pt-BR', 'Sua cidade', 'Cidade de outro jogador', 'Entrar na cidade'],
    ['en', 'Your city', "Another player's city", 'Enter city'],
    ['es', 'Tu ciudad', 'Ciudad de otro jugador', 'Entrar en la ciudad'],
  ])('says whose it is in %s', (locale, own, other, enter) => {
    mockLanguageTag = locale;
    const sheet = (isOwn: boolean) => (
      <WorldTileDetailSheet
        tile={{ id: 't', region_id: 'r', x: 22, y: 17, terrain: 'hills' } as WorldTile}
        city={{ id: 'c', name_key: 'city.starter_name', x: 22, y: 17, is_player_city: isOwn }}
        status="ready"
        open
        onClose={jest.fn()}
        onRetry={jest.fn()}
        onReset={jest.fn()}
        onEnterCity={jest.fn()}
      />
    );
    const { rerender } = render(sheet(true));
    expect(screen.getByRole('header')).toHaveTextContent(own);
    expect(screen.getByText(enter)).toBeTruthy();
    rerender(sheet(false));
    expect(screen.getByRole('header')).toHaveTextContent(other);
    expect(screen.queryByText(enter)).toBeNull();
  });
});

describe('what a research gives and still lacks', () => {
  type Effect = { target: string; operation: 'multiply' | 'add'; value: number };

  function openResearch(effects: Effect[], iron = 0) {
    render(
      <TechnologyDetailSheet
        technology={
          {
            code: 'mining',
            name_key: 'technologies.mining',
            description_key: 'technologies.mining_desc',
            category: 'economy',
            prerequisites: [],
            level: 1,
            max_level: 3,
            next_level: { cost: { iron }, research_time_seconds: 30, effects },
          } as unknown as Technology
        }
        technologyByCode={new Map()}
        activeResearch={null}
        clockSkewMs={0}
        resources={{ iron: 1 } as ResourceBundle}
        open
        onClose={jest.fn()}
      />,
    );
  }

  it.each([
    ['pt-BR', '+20% de produção de ferro', '-10% de ataque das unidades', '+2 de alcance de exploração'],
    ['en', '+20% iron production', '-10% unit attack', '+2 scout range'],
    ['es', '+20% de producción de hierro', '-10% de ataque de las unidades', '+2 de alcance de exploración'],
  ])('writes the effect as one phrase in %s', (locale, ...phrases) => {
    mockLanguageTag = locale;
    openResearch([
      { target: 'production.iron', operation: 'multiply', value: 1200 },
      { target: 'unit.attack', operation: 'multiply', value: 900 },
      { target: 'scout.range', operation: 'add', value: 2 },
    ]);
    for (const phrase of phrases) expect(screen.getByText(phrase)).toBeTruthy();
  });

  it.each(SUPPORTED_LOCALES)('names every effect target of the game data in %s', (locale) => {
    const source = readFileSync(
      join(__dirname, '../../../packages/game-data/data/technologies.json'),
      'utf8',
    );
    const targets = [...new Set([...source.matchAll(/"target":\s*"([^"]+)"/g)].map((m) => m[1]!))];
    expect(targets).toContain('production.iron');

    mockLanguageTag = locale;
    openResearch(targets.map((target) => ({ target, operation: 'multiply', value: 1100 })));
    expect(screen.getAllByText(/^\+10% \p{Ll}[\p{L} ]+$/u)).toHaveLength(targets.length);
  });

  it.each([
    ['pt-BR', 'Pesquisar o nível 2', 'Ferro 1.234.567'],
    ['en', 'Research level 2', 'Iron 1,234,567'],
    ['es', 'Investigar el nivel 2', 'Hierro 1.234.567'],
  ])('titles it with the verb of the button and keeps the exact gap in %s', (locale, title, gap) => {
    mockLanguageTag = locale;
    openResearch([], 1_234_568);
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByText(gap)).toBeTruthy();
  });
});
