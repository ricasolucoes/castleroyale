import React from 'react';
import { AccessibilityInfo, Dimensions, Image, ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AllianceData, ErrorCode } from '@castleroyale/contracts';

import { ApiError, apiRequest } from '../src/api/client';
import AllianceScreen from '../app/(tabs)/alliance';

let mockFocus: () => void = () => undefined;

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require('react');
  return {
    useFocusEffect: (effect: () => void) => {
      mockFocus = effect;
      useEffect(effect, [effect]);
    },
  };
});
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: jest.fn(),
}));
jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    MaterialCommunityIcons: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;

// Icons are hidden from assistive technology.
const HIDDEN = { includeHiddenElements: true };
const base = { player: { id: 'p1', name: 'Aureliano' } };
const NONE = { ...base, alliance: null, members: [], can_create: true } as unknown as AllianceData;
const JOINED = {
  ...base,
  alliance: { id: 'a1', name: 'Guardiões', tag: 'AUR', role: 'member', member_count: 3, max_members: 50 },
  members: [
    { player_id: 'p1', player_name: 'Aureliano', role: 'member' },
    { player_id: 'p2', player_name: 'Ysolda', role: 'member' },
    { player_id: 'p3', player_name: 'Beatriz', role: 'leader' },
  ],
  can_create: false,
} as unknown as AllianceData;

const apiError = (code: ErrorCode, details?: Record<string, unknown>) =>
  new ApiError(409, { error: { code, message: 'x', retryable: false, ...(details && { details }) } });

let client: QueryClient;
function open() {
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: 30_000 },
      mutations: { gcTime: Infinity },
    },
  });
  render(
    <QueryClientProvider client={client}>
      <AllianceScreen />
    </QueryClientProvider>,
  );
}
const founding = () => request.mock.calls.filter(([, init]) => init?.method === 'POST');
const cta = () => screen.getByRole('button', { name: 'Fundar aliança' });
const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);
/** Whether the name and the tag, in this order, are marked as wrong for a screen reader. */
const invalid = () =>
  ['Nome', 'Sigla'].map((label) => screen.getByLabelText(label).props['aria-invalid'] as boolean);
async function openFilled() {
  request.mockResolvedValueOnce(NONE);
  open();
  await screen.findByText('Fundar uma aliança');
  type('Nome', ' Guardiões ');
  type('Sigla', 'aur');
}

beforeEach(() => request.mockReset());
afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

describe('typing the tag', () => {
  it.each([
    [false, true],
    [true, false],
  ])('with reduced motion %s, goes to the button with animated %s', async (isReduced, animated) => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(isReduced);
    request.mockResolvedValueOnce(NONE);
    open();
    await screen.findByText('Fundar uma aliança');
    const scrollToEnd = jest.spyOn(
      screen.UNSAFE_getByType(ScrollView).instance as ScrollView,
      'scrollToEnd',
    );

    fireEvent(screen.getByLabelText('Sigla'), 'focus');
    expect(scrollToEnd).toHaveBeenCalledWith({ animated });
    scrollToEnd.mockClear();
    type('Nome', 'Guardiões');
    type('Sigla', 'AUR');
    request.mockRejectedValueOnce(apiError('ALLIANCE_NAME_TAKEN'));
    fireEvent.press(cta());
    const refusal = await screen.findByText('Nome ou sigla já em uso. Troque um deles.');
    fireEvent(refusal, 'layout', { nativeEvent: { layout: { width: 288, height: 40, x: 0, y: 0 } } });
    expect(scrollToEnd).toHaveBeenCalledWith({ animated });
  });
});

describe('alliance roster', () => {
  it('puts the leader first, keeps the rest in order and marks the player', async () => {
    request.mockResolvedValue(JOINED);
    open();

    expect(await screen.findByText('[AUR] Guardiões')).toBeTruthy();
    expect(screen.getByText('3 de 50 membros')).toBeTruthy();
    const rows = screen.UNSAFE_getAllByProps({ role: 'listitem', accessible: true });
    const labels = [...new Set(rows.map((row) => row.props['aria-label'] as string))];
    expect(labels).toEqual(['Beatriz, Líder', 'Aureliano, você, Membro', 'Ysolda, Membro']);
    const marker = screen.getByTestId('alliance-player-marker', HIDDEN);
    const playerRow = rows.find((row) => row.props['aria-label'] === 'Aureliano, você, Membro')!;
    expect(within(playerRow).getByTestId('alliance-player-marker', HIDDEN)).toBe(marker);
    expect(StyleSheet.flatten(marker.props['style']).position).toBe('absolute');
    expect(screen.getAllByTestId('icon-crown', HIDDEN)).toHaveLength(1);
    expect(screen.getAllByText('Líder')).toHaveLength(1);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('says that nobody else can join only while there is a single member', async () => {
    const [player] = JOINED.members;
    request.mockResolvedValueOnce({
      ...JOINED,
      alliance: { ...JOINED.alliance!, role: 'leader', member_count: 1 },
      members: [{ ...player!, role: 'leader' }],
    });
    open();
    expect(await screen.findByText('Ainda não é possível receber outros membros.')).toBeTruthy();
    expect(screen.getByTestId('alliance-player-marker', HIDDEN)).toBeTruthy();

    request.mockResolvedValueOnce(JOINED);
    await act(() => client.refetchQueries({ queryKey: ['game', 'alliance'] }));
    expect(await screen.findByText('3 de 50 membros')).toBeTruthy();
    expect(screen.queryByText('Ainda não é possível receber outros membros.')).toBeNull();
  });

  it('stays on screen when a refresh fails', async () => {
    request.mockResolvedValueOnce(JOINED);
    open();
    await screen.findByText('[AUR] Guardiões');

    request.mockRejectedValueOnce(new TypeError('Network request failed'));
    await act(() => client.refetchQueries({ queryKey: ['game', 'alliance'] }));

    expect(await screen.findByText('Não foi possível conectar')).toBeTruthy();
    expect(screen.getByText('A aliança pode ter mudado.')).toBeTruthy();
    expect(screen.getByText('[AUR] Guardiões')).toBeTruthy();
  });

  it('asks again on focus once the data is stale', async () => {
    request.mockResolvedValue(JOINED);
    open();
    await screen.findByText('[AUR] Guardiões');
    await act(async () => mockFocus());
    expect(request).toHaveBeenCalledTimes(1);

    const later = Date.now() + 31_000;
    jest.spyOn(Date, 'now').mockReturnValue(later);
    await act(async () => mockFocus());
    expect(request).toHaveBeenCalledTimes(2);
  });
});

describe('founding an alliance', () => {
  it('says what is missing while the button is disabled', async () => {
    request.mockResolvedValue(NONE);
    open();
    await screen.findByText('Fundar uma aliança');

    const expectReason = (reason: string) => {
      expect(screen.getByText(reason)).toBeTruthy();
      expect(cta()).toBeDisabled();
      expect(cta()).not.toBeBusy();
      expect(cta().props['accessibilityHint']).toBe(reason);
    };
    expectReason('Digite o nome e a sigla.');
    type('Nome', '  Ab  ');
    expect(screen.getByText('6/32')).toBeTruthy();
    expectReason('O nome precisa ter pelo menos 3 caracteres.');
    type('Nome', 'Abc');
    type('Sigla', 'a');
    expectReason('A sigla precisa ter pelo menos 2 letras ou números.');
    type('Sigla', 'a-b');
    expectReason('A sigla só aceita letras e números.');
    type('Sigla', 'ção1');
    expect(screen.getByText('4/5')).toBeTruthy();
    expect(screen.getByText('3/32')).toBeTruthy();
    type('Sigla', 'ção12');
    expect(screen.getByText('5/5')).toBeTruthy();
    expect(screen.queryByText('4/5')).toBeNull();
    expect(cta()).toBeEnabled();
  });

  it('does not offer the form when the server says the player cannot found', async () => {
    request.mockResolvedValue({ ...NONE, can_create: false });
    open();

    expect(
      await screen.findByText('Você não está em uma aliança e não pode fundar uma agora.'),
    ).toBeTruthy();
    expect(screen.queryByText('Fundar uma aliança')).toBeNull();
  });

  it('sends once, shows it is working and opens the alliance from the answer', async () => {
    await openFilled();
    let answer: (data: AllianceData) => void = () => undefined;
    request.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));

    const button = cta();
    fireEvent.press(button);
    fireEvent.press(button);
    const working = await screen.findByRole('button', { name: 'Fundando...' });
    expect(working).toBeDisabled();
    expect(working).toBeBusy();
    expect(founding()).toHaveLength(1);
    expect(JSON.parse(founding()[0]?.[1]?.body as string)).toEqual({ name: 'Guardiões', tag: 'AUR' });

    await act(async () => answer(JOINED));
    expect(await screen.findByText('[AUR] Guardiões')).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a conflict', apiError('CONFLICT'), 'Não foi possível fundar a aliança agora. Tente novamente.'],
    ['a server error', apiError('SERVER_ERROR'), 'Erro no servidor. Tente novamente em instantes.'],
    ['no connection', new TypeError('x'), 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.'],
  ])('keeps what was typed after %s, and drops the message on edit', async (_case, error, message) => {
    await openFilled();
    request.mockRejectedValueOnce(error);
    fireEvent.press(cta());

    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByLabelText('Sigla').props['value']).toBe('AUR');
    expect(cta()).toBeEnabled();
    // Not about what was typed, so no field is marked.
    expect(screen.queryByTestId('icon-alert-circle-outline', HIDDEN)).toBeNull();
    expect(invalid()).toEqual([false, false]);
    type('Nome', 'Guardiões II');
    expect(screen.queryByText(message)).toBeNull();
  });

  it.each([
    ['Nome', 'Guardiões II'],
    ['Sigla', 'AUR2'],
  ])('marks both fields when one is taken, until %s is edited', async (field, value) => {
    await openFilled();
    request.mockRejectedValueOnce(apiError('ALLIANCE_NAME_TAKEN'));
    fireEvent.press(cta());

    // The server does not say which of the two it is, and neither does the form.
    expect(await screen.findByText('Nome ou sigla já em uso. Troque um deles.')).toBeTruthy();
    expect(screen.getByText('Nome talvez em uso.')).toBeTruthy();
    expect(screen.getByText('Sigla talvez em uso.')).toBeTruthy();
    expect(invalid()).toEqual([true, true]);
    expect(screen.getByLabelText('Nome')).toHaveProp('value', ' Guardiões ');
    expect(screen.getByLabelText('Sigla')).toHaveProp('value', 'AUR');
    expect(cta()).toBeEnabled();

    type(field, value);
    expect(screen.queryByText(/em uso/)).toBeNull();
    expect(invalid()).toEqual([false, false]);
  });

  it('puts a refused field next to the field', async () => {
    await openFilled();
    request.mockRejectedValueOnce(apiError('VALIDATION_FAILED', { fields: { tag: ['x'] } }));
    fireEvent.press(cta());

    expect(await screen.findAllByTestId('icon-alert-circle-outline', HIDDEN)).toHaveLength(1);
    expect(screen.getByText('De 2 a 5 letras ou números.')).toBeTruthy();
    // Editing the other field does not answer this one.
    type('Nome', 'Guardiões II');
    expect(screen.queryByTestId('icon-alert-circle-outline', HIDDEN)).toBeTruthy();
    type('Sigla', 'AU');
    expect(screen.queryByTestId('icon-alert-circle-outline', HIDDEN)).toBeNull();
  });

  it('reads the alliance that exists when an earlier attempt had gone through', async () => {
    await openFilled();
    request.mockRejectedValueOnce(apiError('ALREADY_IN_ALLIANCE'));
    request.mockResolvedValueOnce(JOINED);
    fireEvent.press(cta());

    expect(await screen.findByText('[AUR] Guardiões')).toBeTruthy();
  });
});

describe('the alliance on a tablet', () => {
  const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  const showOn = (width: number, height: number) => {
    const size = { width, height, scale: 1, fontScale: 1 };
    Dimensions.set({ window: size, screen: size });
  };
  const withMembers = (count: number) =>
    ({
      ...JOINED,
      alliance: { ...JOINED.alliance!, member_count: count },
      members: Array.from({ length: count }, (_, index) => ({
        player_id: `p${index + 1}`,
        player_name: `Jogador ${index + 1}`,
        role: index === 0 ? 'leader' : 'member',
      })),
    }) as unknown as AllianceData;
  /** The names in each frame, in reading order. */
  const lists = () =>
    screen
      .getAllByLabelText('Membros')
      .map((list) => within(list).getAllByText(/^Jogador \d+/).length);
  afterEach(() => act(() => Dimensions.set(initial)));

  it.each([
    [1, [1]],
    [7, [4, 3]],
    [50, [25, 25]],
  ])('splits %i members in two columns', async (count, expected) => {
    showOn(820, 1180);
    request.mockResolvedValue(withMembers(count));
    open();
    await screen.findByText('Membros');

    expect(lists()).toEqual(expected);
    const content = screen.UNSAFE_getByType(ScrollView).props['contentContainerStyle'];
    expect(StyleSheet.flatten(content).maxWidth).toBeUndefined();
  });

  it.each([
    ['a phone', 360, 800],
    ['a phone on its side', 915, 412],
  ])('is one list on %s', async (_name, width, height) => {
    showOn(width, height);
    request.mockResolvedValue(withMembers(7));
    open();
    await screen.findByText('Membros');
    expect(lists()).toEqual([7]);
  });

  it.each([
    ['side by side on a tablet', 820, 1180, 'row'],
    ['one above the other on a phone', 360, 800, undefined],
  ])('puts the name and the tag %s, in that order', async (_name, width, height, direction) => {
    showOn(width, height);
    request.mockResolvedValue(NONE);
    open();
    await screen.findByText('Fundar uma aliança');

    const fields = screen.getByTestId('alliance-fields');
    expect(StyleSheet.flatten(fields.props['style']).flexDirection).toBe(direction);
    const labels = within(fields)
      .getAllByLabelText(/./)
      .map((input) => input.props['accessibilityLabel'] as string);
    expect(labels).toEqual(['Nome', 'Sigla']);
  });

  it('fills a tablet with the founding form but keeps its text at a reading width', async () => {
    showOn(820, 1180);
    request.mockResolvedValue(NONE);
    open();
    const intro = await screen.findByText(/^Você não está em uma aliança/);
    expect(StyleSheet.flatten(intro.props['style']).maxWidth).toBe(576);
    const content = screen.UNSAFE_getByType(ScrollView).props['contentContainerStyle'];
    expect(StyleSheet.flatten(content).maxWidth).toBeUndefined();
  });

  const HIDDEN_ART = { includeHiddenElements: true };
  it.each([
    ['the roster', JOINED, 'Membros'],
    ['the founding form', NONE, 'Fundar uma aliança'],
  ])('draws the embassy above %s, for the eye only, and closer to the text on a phone', async (_name, data, title) => {
    showOn(820, 1180);
    request.mockResolvedValue(data);
    open();
    await screen.findByText(title);
    expect(screen.queryByTestId('alliance-art')).toBeNull();
    fireEvent(screen.getByTestId('alliance-art', HIDDEN_ART), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 788, height: 554 } },
    });
    // As tall as the room, less the air above and below the drawing.
    const { height, top } = StyleSheet.flatten(screen.UNSAFE_getByType(Image).props['style']);
    const scale = height / 1152;
    expect((1039 - 240) * scale).toBeCloseTo(554 - 32 * 2);
    expect(top + 240 * scale).toBeCloseTo(32);

    act(() => showOn(360, 800));
    expect(screen.queryByTestId('alliance-art')).toBeNull();
    fireEvent(screen.getByTestId('alliance-art', HIDDEN_ART), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 328, height: 160 } },
    });
    // Only half the gap of the column above and below, and never wider than the column.
    const phone = StyleSheet.flatten(screen.UNSAFE_getByType(Image).props['style']);
    expect((1039 - 240) * (phone.height / 1152)).toBeCloseTo(160 - 8 * 2);
    const box = StyleSheet.flatten(screen.getByTestId('alliance-art', HIDDEN_ART).props['style']);
    expect(box.maxHeight).toBeCloseTo((328 * (1039 - 240)) / (1062 - 90) + 8 * 2);
  });

  /** What the column of the tab and the members in it measure. */
  const measure = (column: number, members: number) => {
    for (const [id, height] of [['alliance-column', column], ['alliance-members', members]] as const)
      fireEvent(screen.getByTestId(id), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 328, height } },
      });
  };
  const isBeside = () => {
    // One embassy, wherever it is, and only for the eye.
    expect(screen.queryByTestId('alliance-art')).toBeNull();
    expect(screen.getAllByTestId('alliance-art', HIDDEN_ART)).toHaveLength(1);
    const heading = screen.queryByTestId('alliance-heading');
    if (heading) within(heading).getByTestId('alliance-art', HIDDEN_ART);
    return heading !== null;
  };

  it('puts the embassy beside the name only while the members leave no band for it', async () => {
    showOn(360, 800);
    request.mockResolvedValue(withMembers(7));
    open();
    await screen.findByText('Membros');
    expect(isBeside()).toBe(false);

    // The band of 144 over the 60 of the name and the count, and the gap of 16.
    measure(348 + 16 + 204, 348);
    expect(isBeside()).toBe(false);
    // The notice of a lost connection takes its height from the column.
    measure(348 + 16 + 203, 348);
    expect(isBeside()).toBe(true);
    expect(screen.getByText('[AUR] Guardiões')).toBeTruthy();
    // The name on two lines changes neither height, nor the choice.
    measure(348 + 16 + 203, 348);
    expect(isBeside()).toBe(true);
    measure(348 + 16 + 204, 348);
    expect(isBeside()).toBe(false);
  });

  it.each([
    ['an upright phone', 360, 800, 1, true],
    ['a phone with larger text', 360, 800, 2, false],
    ['a phone on its side', 800, 360, 1, false],
    ['a tablet', 820, 1180, 1, false],
  ])('over a full roster, on %s, places the embassy where it fits', async (_name, width, height, fontScale, beside) => {
    const size = { width, height, scale: 1, fontScale };
    Dimensions.set({ window: size, screen: size });
    request.mockResolvedValue(withMembers(50));
    open();
    await screen.findByText('Membros');
    // From the first frame, and still once the list that scrolls is measured.
    expect(isBeside()).toBe(beside);
    measure(2400 + 16 + 92, 2400);
    expect(isBeside()).toBe(beside);
    expect(screen.getByText('[AUR] Guardiões').props['numberOfLines']).toBeUndefined();
  });

  it('gives a lone member half the width and says in the other why nobody else is there', async () => {
    showOn(820, 1180);
    request.mockResolvedValue(withMembers(1));
    open();
    const roster = within(await screen.findByTestId('alliance-roster'));
    expect(roster.getByLabelText('Jogador 1, você, Líder')).toBeTruthy();
    expect(roster.getByText('Ainda não é possível receber outros membros.')).toBeTruthy();
    expect(screen.getAllByText('Ainda não é possível receber outros membros.')).toHaveLength(1);
  });

  it.each([
    [1, 1, 48],
    [7, 1, 48],
    [50, 1, 24],
    [1, 2, 24],
  ])('with %i members and text at %i, writes the name at %i', async (count, fontScale, size) => {
    const tablet = { width: 820, height: 1180, scale: 1, fontScale };
    Dimensions.set({ window: tablet, screen: tablet });
    request.mockResolvedValue(withMembers(count));
    open();
    const name = await screen.findByText('[AUR] Guardiões');
    expect(StyleSheet.flatten(name.props['style']).fontSize).toBe(size);
  });

  it('takes no more height for the embassy than its own pixels fill', async () => {
    const size = { width: 744, height: 1133, scale: 2, fontScale: 1 };
    Dimensions.set({ window: size, screen: size });
    request.mockResolvedValue(withMembers(1));
    open();
    await screen.findByText('Membros');
    const art = StyleSheet.flatten(screen.getByTestId('alliance-art', HIDDEN_ART).props['style']);
    expect(art.maxHeight).toBe((1039 - 240) / 2 + 32 * 2);
  });

  it('starts a full roster right after the name, with no room kept for the embassy', async () => {
    showOn(820, 1180);
    request.mockResolvedValue(withMembers(50));
    open();
    await screen.findByText('Membros');
    // Its margins take back one of the two gaps around it, with or without a drawing.
    const art = StyleSheet.flatten(screen.getByTestId('alliance-art', HIDDEN_ART).props['style']);
    const { gap } = StyleSheet.flatten(
      screen.UNSAFE_getByType(ScrollView).props['contentContainerStyle'],
    );
    expect(art.marginVertical * 2).toBe(-gap);
    expect(screen.UNSAFE_queryByType(Image)).toBeNull();
  });

  it.each([
    ['a tablet', 820, 1180, 18],
    ['a phone', 360, 800, 14],
  ])('writes a refusal no smaller than the hints on %s', async (_name, width, height, size) => {
    showOn(width, height);
    await openFilled();
    request.mockRejectedValueOnce(apiError('ALLIANCE_NAME_TAKEN'));
    fireEvent.press(cta());
    const refusal = await screen.findByText('Nome ou sigla já em uso. Troque um deles.');
    expect(StyleSheet.flatten(refusal.props['style']).fontSize).toBe(size);
  });
});
