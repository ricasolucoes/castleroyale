import React from 'react';
import { StyleSheet, View } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { palette, typography } from '@castleroyale/tooling/design-tokens';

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

  it('puts an action below the message, in the lower half and as wide as the column', () => {
    render(
      <SceneMessage
        tone="problem"
        title="Falhou"
        detail="Causa"
        action={<View testID="action" />}
      />,
    );

    // Equal shares of the free height: the action starts past the middle.
    expect(StyleSheet.flatten(screen.getByLabelText('Falhou').props['style'])).toMatchObject({
      flex: 1,
      justifyContent: 'space-evenly',
    });
    expect(StyleSheet.flatten(screen.getByTestId('action').parent?.parent?.props['style'])).toEqual({
      width: '100%',
      maxWidth: 576,
    });
    expect(StyleSheet.flatten(screen.getByText('Causa').props['style']).fontSize).toBe(
      typography.body.size,
    );
  });

  it('stays centred, with its detail as a caption, when there is nothing to do', () => {
    render(<SceneMessage tone="empty" title="Nada aqui" detail="Volte depois" />);

    expect(StyleSheet.flatten(screen.getByLabelText('Nada aqui').props['style'])).toMatchObject({
      justifyContent: 'center',
      paddingHorizontal: 24,
      paddingVertical: 24,
    });
    expect(StyleSheet.flatten(screen.getByText('Volte depois').props['style']).fontSize).toBe(
      typography.caption.size,
    );
  });
});
