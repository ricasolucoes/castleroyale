import React from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

import { NetworkError } from '../src/api/client';
import { ActionError } from '../src/shared/components/ActionError';
import { BehindSheet } from '../src/shared/components/BehindSheet';
import { SceneMessage } from '../src/shared/components/SceneMessage';
import { SpokenAlert } from '../src/shared/components/SpokenAlert';
import { StaleDataNotice } from '../src/shared/components/StaleDataNotice';
import { TextField } from '../src/shared/components/TextField';
import { holdBackground } from '../src/shared/utils/background';
import { ScreenFocusContext } from '../src/shared/utils/screenFocus';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));

const system = Platform.OS;
const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
const queue = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
const said = () => [...announce.mock.calls, ...queue.mock.calls].map(([text]) => text);
const region = () => screen.getByRole('alert').props['accessibilityLiveRegion'] as unknown;

beforeEach(() => {
  announce.mockClear().mockImplementation(() => undefined);
  queue.mockClear().mockImplementation(() => undefined);
});
afterEach(() => {
  Platform.OS = system;
});

const notice = (props: Partial<React.ComponentProps<typeof StaleDataNotice>> = {}) => (
  <StaleDataNotice
    error={new NetworkError('x')}
    isPaused={false}
    staleMessage="A cidade pode ter mudado."
    isRetrying={false}
    onRetry={jest.fn()}
    {...props}
  />
);
const ALERTS: [string, React.ReactElement, string, 'polite' | 'assertive'][] = [
  ['a refused order', <ActionError key="a" message="Falhou." detail="Nada foi gasto." />, 'Falhou. Nada foi gasto.', 'assertive'],
  ['a failed scene', <SceneMessage key="b" tone="problem" title="Erro no servidor" detail="Tente de novo." />, 'Erro no servidor. Tente de novo.', 'assertive'],
  ['a scene without a connection', <SceneMessage key="c" tone="offline" title="Sem conexão" />, 'Sem conexão', 'assertive'],
  ['old data', notice(), 'Não foi possível conectar. A cidade pode ter mudado.', 'polite'],
  ['a field', <TextField key="d" label="E-mail" error="Digite um e-mail válido." />, 'Digite um e-mail válido.', 'polite'],
];

describe.each(ALERTS)('%s', (_name, alert, text, urgency) => {
  it('is only a live region on Android', () => {
    Platform.OS = 'android';
    render(alert);
    expect(screen.getByRole('alert', { name: text })).toBeTruthy();
    expect(region()).toBe(urgency);
    expect(said()).toEqual([]);
  });

  it('is only announced on iOS, and not again with the same words', () => {
    Platform.OS = 'ios';
    render(alert);
    expect(region()).toBeUndefined();
    screen.rerender(React.cloneElement(alert));
    screen.rerender(React.cloneElement(alert));
    expect(said()).toEqual([text]);
    expect(queue).toHaveBeenCalledTimes(urgency === 'polite' ? 1 : 0);
  });

  it('is only its role in the browser', () => {
    Platform.OS = 'web';
    render(alert);
    expect(screen.getByRole('alert', { name: text })).toBeTruthy();
    expect(region()).toBeUndefined();
    expect(said()).toEqual([]);
  });
});

it.each(['working', 'empty'] as const)('does not interrupt for a scene that is %s', async (tone) => {
  render(<SceneMessage tone={tone} title="Título" detail="Detalhe" />);
  await act(async () => {});
  expect(screen.queryByRole('alert')).toBeNull();
  expect(said()).toEqual([]);
});

it('stays quiet while old data is read again, and speaks up for another cause', () => {
  render(notice());
  screen.rerender(notice({ isRetrying: true, error: null }));
  screen.rerender(notice({ error: new NetworkError('again') }));
  expect(said()).toHaveLength(1);

  screen.rerender(notice({ error: null, isPaused: true }));
  expect(said()).toEqual([
    'Não foi possível conectar. A cidade pode ter mudado.',
    'Sem conexão. A cidade pode ter mudado.',
  ]);
});

it('says the same failure again when it happens again', () => {
  render(<ActionError message="Falhou." />);
  screen.rerender(<></>);
  screen.rerender(<ActionError message="Falhou." />);
  expect(said()).toEqual(['Falhou.', 'Falhou.']);
});

it('waits for its screen to come to the front, and says it once', () => {
  const on = (isInFront: boolean) => (
    <ScreenFocusContext value={isInFront}>
      <SpokenAlert message="Sem conexão" />
    </ScreenFocusContext>
  );
  render(on(false));
  expect(said()).toEqual([]);
  for (const isInFront of [true, false, true]) screen.rerender(on(isInFront));
  expect(said()).toEqual(['Sem conexão']);
});

it('becomes a live region on Android once it is on the screen in front, and stays one', () => {
  Platform.OS = 'android';
  const on = (isInFront: boolean) => (
    <ScreenFocusContext value={isInFront}>
      <SpokenAlert message="Sem conexão" />
    </ScreenFocusContext>
  );
  render(on(false));
  expect(region()).toBeUndefined();
  // Turned off and on again, it would be said at each return to the screen.
  for (const isInFront of [true, false, true]) {
    screen.rerender(on(isInFront));
    expect(region()).toBe('assertive');
  }
});

describe('behind a modal sheet', () => {
  let release: (() => void) | null = null;
  const openSheet = () => act(() => void (release = holdBackground()));
  const closeSheet = () =>
    act(() => {
      release?.();
      release = null;
    });
  afterEach(closeSheet);

  const behind = (message: string | null) => (
    <BehindSheet>{message !== null && <SpokenAlert message={message} />}</BehindSheet>
  );
  const hiddenRegion = () =>
    screen.getByRole('alert', { includeHiddenElements: true }).props['accessibilityLiveRegion'];

  it('waits on Android for the sheet to close, and then becomes a live region', () => {
    Platform.OS = 'android';
    render(behind(null));
    openSheet();
    screen.rerender(behind('Sem conexão'));
    expect(hiddenRegion()).toBeUndefined();
    closeSheet();
    expect(region()).toBe('assertive');
  });

  it('stays a live region on Android if it was there before, unless its words change', () => {
    Platform.OS = 'android';
    render(behind('Sem conexão'));
    openSheet();
    // Turned off and on again, it would be said when the sheet closes.
    expect(hiddenRegion()).toBe('assertive');
    closeSheet();
    expect(region()).toBe('assertive');

    openSheet();
    screen.rerender(behind('Erro no servidor'));
    expect(hiddenRegion()).toBeUndefined();
    closeSheet();
    expect(region()).toBe('assertive');
  });

  it('waits on iOS for the sheet to close, and is announced once', () => {
    Platform.OS = 'ios';
    render(behind(null));
    openSheet();
    screen.rerender(behind('Sem conexão'));
    expect(said()).toEqual([]);
    closeSheet();
    expect(said()).toEqual(['Sem conexão']);
    openSheet();
    closeSheet();
    expect(said()).toEqual(['Sem conexão']);
  });

  it('is not announced again on iOS if it was before the sheet opened', () => {
    Platform.OS = 'ios';
    render(behind('Sem conexão'));
    expect(said()).toEqual(['Sem conexão']);
    openSheet();
    closeSheet();
    expect(said()).toEqual(['Sem conexão']);
  });
});
