import React from 'react';
import { StyleSheet, View } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { palette, type ThemeName } from '@castleroyale/tooling/design-tokens';

import { PasswordField } from '../src/shared/components/PasswordField';
import { TextField } from '../src/shared/components/TextField';

let mockScheme: ThemeName = 'dark';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

/** WCAG 2.x relative luminance of a `#RRGGBB` colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

type Frame = { borderWidth: number; margin: number; borderColor: string; backgroundColor: string };

function frame(): Frame {
  const box = screen
    .UNSAFE_getAllByType(View)
    .map((view) => StyleSheet.flatten(view.props['style']) as Partial<Frame> | undefined)
    .find((style) => style?.borderColor !== undefined);
  return box as Frame;
}

describe.each(['light', 'dark'] as const)('TextField in the %s theme', (theme) => {
  beforeEach(() => {
    mockScheme = theme;
  });

  it.each([
    ['at rest', undefined],
    ['with an error', 'Digite um e-mail válido.'],
  ])('outlines the field at 3:1 against itself, a card and the screen, %s', (_, error) => {
    render(<TextField label="E-mail" error={error} />);
    const { borderColor, backgroundColor } = frame();
    for (const surface of [
      backgroundColor,
      palette[theme].surface.raised,
      palette[theme].bg.base,
    ]) {
      expect(contrast(borderColor, surface)).toBeGreaterThanOrEqual(3);
    }
  });

  it('shows the focus without moving what is around it', () => {
    const onFocus = jest.fn();
    render(<TextField label="E-mail" onFocus={onFocus} />);
    const rest = frame();
    fireEvent(screen.getByLabelText('E-mail'), 'focus');
    const focused = frame();

    expect(onFocus).toHaveBeenCalled();
    expect(focused.borderColor).not.toBe(rest.borderColor);
    expect(focused.borderWidth).toBeGreaterThan(rest.borderWidth);
    expect(focused.borderWidth + focused.margin).toBe(rest.borderWidth + rest.margin);

    fireEvent(screen.getByLabelText('E-mail'), 'blur');
    expect(frame()).toEqual(rest);
  });
});

it('leaves no room for the browser to draw its own focus ring', () => {
  render(<TextField label="E-mail" />);
  // Width alone is not enough: Firefox ignores it while the style is `auto`.
  expect(StyleSheet.flatten(screen.getByLabelText('E-mail').props['style'])).toMatchObject({
    outlineStyle: 'solid',
    outlineWidth: 0,
  });
});

it('gives the show-password button a full touch target', () => {
  render(<PasswordField label="Senha" />);
  const { width, height } = StyleSheet.flatten(
    screen.getByRole('button', { name: 'Mostrar senha' }).props['style'],
  );
  expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
});
