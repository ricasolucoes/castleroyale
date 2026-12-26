import React, { useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';

import { NetworkError, UnexpectedResponseError } from '../src/api/client';
import { FailureMessage } from '../src/shared/components/FailureMessage';
import { SpokenAlert } from '../src/shared/components/SpokenAlert';
import { StaleDataNotice } from '../src/shared/components/StaleDataNotice';
import { TextField } from '../src/shared/components/TextField';
import { useIsOutdated } from '../src/shared/utils/useIsOutdated';
import { useQueryRetry } from '../src/shared/utils/useQueryRetry';

// The player tries again and the same failure comes back: the words are the ones already on
// screen, so the answer has to be said for being one. A reread nobody asked for is not said.

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));

const system = Platform.OS;
const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
const queue = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
const said = () => [...announce.mock.calls, ...queue.mock.calls].map(([text]) => text as string);

beforeEach(() => {
  announce.mockClear().mockImplementation(() => undefined);
  queue.mockClear().mockImplementation(() => undefined);
});
afterEach(() => {
  Platform.OS = system;
});

describe('an alert that answers another attempt', () => {
  const mounted = jest.fn();
  const Words = () => {
    useEffect(() => mounted(), []);
    return null;
  };
  const alert = (attempt: number) => (
    <SpokenAlert message="Falhou." attempt={attempt}>
      <Words />
    </SpokenAlert>
  );
  beforeEach(() => mounted.mockClear());

  // Both read a new element, and say nothing of one that stays as it was.
  it.each(['android', 'web'] as const)('is a new element on %s, and the same one otherwise', (os) => {
    Platform.OS = os;
    render(alert(0));
    screen.rerender(alert(0));
    expect(mounted).toHaveBeenCalledTimes(1);
    screen.rerender(alert(1));
    expect(mounted).toHaveBeenCalledTimes(2);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('alert').props['accessibilityLiveRegion']).toBe(
      os === 'android' ? 'assertive' : undefined,
    );
    expect(said()).toEqual([]);
  });

  it('is announced once more on iOS', () => {
    Platform.OS = 'ios';
    render(alert(0));
    screen.rerender(alert(0));
    screen.rerender(alert(1));
    screen.rerender(alert(1));
    expect(said()).toEqual(['Falhou.', 'Falhou.']);
  });
});

it('says a field error again with the next refused form', () => {
  const field = (attempt: number) => (
    <TextField label="E-mail" error="Digite um e-mail válido." attempt={attempt} />
  );
  render(field(1));
  screen.rerender(field(1));
  expect(said()).toHaveLength(1);
  screen.rerender(field(2));
  expect(said()).toHaveLength(2);
});

describe('with a real query', () => {
  const KEY = ['x'];
  const SERVER = new UnexpectedResponseError(502);
  let client: QueryClient;
  let answer: { resolve: (data: string) => void; reject: (error: Error) => void };
  const ask = () => new Promise<string>((resolve, reject) => (answer = { resolve, reject }));

  /** A screen with nothing yet, or with old data, as the app's own. */
  function Screen() {
    const query = useQuery({ queryKey: KEY, queryFn: ask, networkMode: 'offlineFirst' });
    const isOutdated = useIsOutdated(query);
    const retry = useQueryRetry(KEY, query);
    if (!isOutdated) return null;
    if (query.data === undefined) return <FailureMessage error={query.error} onRetry={retry} />;
    return (
      <StaleDataNotice
        error={query.error}
        isPaused={false}
        staleMessage="Dados antigos."
        isRetrying={query.fetchStatus !== 'idle'}
        onRetry={() => void retry()}
      />
    );
  }
  // Flush query notifications after their promise callbacks, independent of host load.
  const settle = () => act(async () => jest.advanceTimersByTimeAsync(20));
  const end = async (error: Error) => {
    answer.reject(error);
    await settle();
  };
  const press = async (name: string) => {
    fireEvent.press(screen.getByRole('button', { name }));
    await settle();
  };
  const rereadAlone = async () => {
    void client.refetchQueries({ queryKey: KEY });
    await settle();
  };

  beforeEach(() => {
    jest.useFakeTimers();
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  });
  afterEach(() => {
    screen.unmount();
    client.clear();
    jest.useRealTimers();
  });
  const open = async () => {
    render(
      <QueryClientProvider client={client}>
        <Screen />
      </QueryClientProvider>,
    );
    await settle();
  };

  describe.each([
    ['a scene with nothing to show', undefined, 'Tentar novamente'],
    ['a notice over old data', 'old', 'Atualizar'],
  ])('%s', (_name, data, button) => {
    beforeEach(async () => {
      if (data !== undefined) client.setQueryData(KEY, data, { updatedAt: 1 });
      await open();
      await end(SERVER);
      expect(said()).toHaveLength(1);
    });

    it('says the same failure once for each time the player tries', async () => {
      const [first] = said();
      for (const times of [2, 3]) {
        await press(button);
        // Not at the press: there is no answer yet.
        expect(said()).toHaveLength(times - 1);
        await end(SERVER);
        expect(said()).toEqual(Array(times).fill(first));
      }
    });

    it('stays quiet when a reread nobody asked for fails the same way', async () => {
      for (let i = 0; i < 2; i++) {
        await rereadAlone();
        await end(SERVER);
      }
      expect(said()).toHaveLength(1);

      // Nor does the player's own attempt make the next ones speak.
      await press(button);
      await end(SERVER);
      expect(said()).toHaveLength(2);
      await rereadAlone();
      await end(SERVER);
      expect(said()).toHaveLength(2);
    });

    it('says another failure once, and nothing of a success', async () => {
      await press(button);
      await end(new NetworkError('x'));
      expect(said()).toHaveLength(2);
      expect(said()[1]).not.toBe(said()[0]);

      await press(button);
      answer.resolve('new');
      await settle();
      expect(said()).toHaveLength(2);
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });
});
