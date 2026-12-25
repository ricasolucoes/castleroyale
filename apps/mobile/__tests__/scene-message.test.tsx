import React from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { palette, spacing, typography } from '@castleroyale/tooling/design-tokens';

import { SceneMessage } from '../src/shared/components/SceneMessage';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => 'dark',
}));
jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { MaterialCommunityIcons: (props: object) => <View testID="icon" {...props} /> };
});

const PHONE = { width: 412, height: 915, scale: 1, fontScale: 1 };
const TABLET = { ...PHONE, width: 820, height: 1180 };
const showOn = (window: typeof PHONE) => Dimensions.set({ window, screen: window });
const styleOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props['style']);
const iconSize = () => screen.getByTestId('icon', { includeHiddenElements: true }).props['size'];
const actionStyle = () =>
  StyleSheet.flatten(screen.getByTestId('action').parent?.parent?.props['style']);
const failure = (
  <SceneMessage tone="problem" title="Falhou" detail="Causa" action={<View testID="action" />} />
);

describe('SceneMessage', () => {
  const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  beforeEach(() => showOn(PHONE));
  afterAll(() => Dimensions.set(initial));

  it('marks a problem with an icon hidden from screen readers, keeping the title readable', () => {
    render(<SceneMessage tone="problem" title="Falhou" />);

    expect(StyleSheet.flatten(screen.getByText('Falhou').props['style']).color).toBe(
      palette.dark.text.primary,
    );
    expect(screen.queryByTestId('icon')).toBeNull();
    expect(screen.getByTestId('icon', { includeHiddenElements: true }).props['color']).toBe(
      palette.dark.danger,
    );
  });

  it('marks an empty state with a neutral icon', () => {
    render(<SceneMessage tone="empty" title="Nada aqui" />);

    const icon = screen.getByTestId('icon', { includeHiddenElements: true });
    expect(icon.props['name']).toBe('information-outline');
    expect(icon.props['color']).toBe(palette.dark.text.secondary);
  });

  it('shows no problem icon while working', () => {
    render(<SceneMessage tone="working" title="Carregando" />);
    expect(screen.queryByTestId('icon', { includeHiddenElements: true })).toBeNull();
  });

  it('keeps message and action as one centred group that scrolls when it does not fit', () => {
    render(failure);

    const scene = screen.getByTestId('scene-message');
    expect(StyleSheet.flatten(scene.props['contentContainerStyle'])).toMatchObject({
      flexGrow: 1,
      justifyContent: 'center',
      gap: spacing['2xl'],
      paddingHorizontal: spacing.lg,
    });
    expect(scene.props['alwaysBounceVertical']).toBe(false);
  });

  it('fills the margins of a phone with the action, at the phone sizes', () => {
    render(failure);

    expect(actionStyle()).toEqual({ width: '100%', maxWidth: 576 });
    expect(iconSize()).toBe(spacing['2xl']);
    expect(styleOf('Falhou').fontSize).toBe(typography.heading.size);
    expect(styleOf('Causa').fontSize).toBe(typography.body.size);
  });

  it('goes up one token on a tablet and holds the action to the group', () => {
    showOn(TABLET);
    render(failure);

    expect(actionStyle()).toEqual({ width: '100%', maxWidth: 384 });
    expect(iconSize()).toBe(spacing['3xl']);
    expect(styleOf('Falhou').fontSize).toBe(typography.title.size);
    expect(styleOf('Causa')).toMatchObject({
      fontSize: typography.heading.size,
      fontWeight: typography.body.weight,
    });
  });

  it('keeps the phone sizes on a phone held sideways', () => {
    showOn({ ...PHONE, width: 915, height: 412 });
    render(failure);

    expect(iconSize()).toBe(spacing['2xl']);
  });

  it('stays centred, with its detail as a caption, when there is nothing to do', () => {
    render(<SceneMessage tone="empty" title="Nada aqui" detail="Volte depois" />);

    expect(StyleSheet.flatten(screen.getByTestId('scene-message').props['style'])).toMatchObject({
      justifyContent: 'center',
      paddingHorizontal: 24,
      paddingVertical: 24,
    });
    expect(StyleSheet.flatten(screen.getByText('Volte depois').props['style']).fontSize).toBe(
      typography.caption.size,
    );
  });
});
