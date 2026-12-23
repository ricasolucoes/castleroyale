import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { palette } from '@castleroyale/tooling/design-tokens';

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

describe('SceneMessage', () => {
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
});
