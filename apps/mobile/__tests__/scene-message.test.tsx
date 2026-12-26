import React from 'react';
import { Dimensions, Image, StyleSheet, View } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { palette, spacing, typography } from '@castleroyale/tooling/design-tokens';

import { SceneMessage } from '../src/shared/components/SceneMessage';
import { PALACE_ART } from '../src/shared/components/buildingArt';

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
      gap: spacing.lg,
      paddingHorizontal: spacing.lg,
    });
    expect(scene.props['alwaysBounceVertical']).toBe(false);
  });

  it('fills the margins of a phone with the action, at the phone sizes', () => {
    render(failure);

    expect(actionStyle()).toEqual({ width: '100%', maxWidth: 576, marginTop: spacing.lg });
    expect(iconSize()).toBe(spacing['2xl']);
    expect(styleOf('Falhou').fontSize).toBe(typography.heading.size);
    expect(styleOf('Causa').fontSize).toBe(typography.body.size);
  });

  it('goes up one token on a tablet and holds the action to the group', () => {
    showOn(TABLET);
    render(failure);

    expect(actionStyle()).toEqual({ width: '100%', maxWidth: 384, marginTop: spacing.lg });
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

  it('stays centred, with its detail the same size, when there is nothing to do', () => {
    render(<SceneMessage tone="empty" title="Nada aqui" detail="Volte depois" />);

    expect(
      StyleSheet.flatten(screen.getByTestId('scene-message').props['contentContainerStyle']),
    ).toMatchObject({ flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.xl });
    expect(StyleSheet.flatten(screen.getByText('Volte depois').props['style']).fontSize).toBe(
      typography.body.size,
    );
  });

  describe('with an illustration', () => {
    const art = () => screen.getByTestId('scene-art', { includeHiddenElements: true });
    const give = (width: number, height: number) =>
      fireEvent(art(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height } } });
    const { drawing } = PALACE_ART;
    const drawnHeight = () => {
      const { height } = StyleSheet.flatten(screen.UNSAFE_getByType(Image).props['style']);
      return ((drawing.bottom - drawing.top) * height) / PALACE_ART.height;
    };

    it.each(['working', 'problem', 'offline', 'empty'] as const)(
      'shows it for the eye only over a scene that is %s',
      (tone) => {
        render(<SceneMessage tone={tone} title="Título" art={PALACE_ART} />);
        expect(screen.queryByTestId('scene-art')).toBeNull();
        expect(art()).toBeTruthy();
      },
    );

    it('takes the width of a phone and no more height than that, so the group stays together', () => {
      render(<SceneMessage tone="working" title="Carregando" art={PALACE_ART} />);
      give(312, 900);
      const { maxHeight } = StyleSheet.flatten(art().props['style']);
      const height = (312 * (drawing.bottom - drawing.top)) / (drawing.right - drawing.left);
      expect(maxHeight).toBeCloseTo(height + spacing.lg);
      give(312, maxHeight);
      expect(drawnHeight()).toBeCloseTo(height);
    });

    it('shrinks and then goes when the message needs the room', () => {
      render(<SceneMessage tone="problem" title="Falhou" art={PALACE_ART} action={<View />} />);
      give(312, 120);
      expect(drawnHeight()).toBeCloseTo(120 - spacing.lg);
      give(312, 40);
      expect(screen.UNSAFE_queryByType(Image)).toBeNull();
      expect(screen.getByText('Falhou')).toBeTruthy();
    });
  });
});
