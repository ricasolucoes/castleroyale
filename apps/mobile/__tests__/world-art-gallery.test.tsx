import React from 'react';
import { StyleSheet } from 'react-native';
import { configure, fireEvent, render, within } from '@testing-library/react-native';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { palette } from '@castleroyale/tooling/design-tokens';
import { WorldArtGallery } from '../src/features/world/components/WorldArtGallery';

// The stand-in BottomSheet carries `accessibilityViewIsModal`: see city-scene.test.tsx.
configure({ defaultIncludeHiddenElements: true });

const PHONE = { width: 360, height: 800, scale: 2, fontScale: 1 };
const TABLET = { width: 820, height: 1180, scale: 2, fontScale: 1 };
let mockWindow = PHONE;
let mockScheme: 'light' | 'dark' = 'dark';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

jest.mock('../src/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { MaterialCommunityIcons: View };
});

// Closing the library's sheet ends in its `onClose`, so the stand-in's does too.
jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createContext, useContext } = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  const Sheet = createContext(null);
  return {
    __esModule: true,
    default: ({
      children,
      handleComponent: Handle,
      backdropComponent: Backdrop,
      ...props
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    }: any) => (
      <Sheet.Provider value={{ close: props.onClose }}>
        <Backdrop />
        <View testID="sheet" {...props}>
          <Handle />
          {children}
        </View>
      </Sheet.Provider>
    ),
    BottomSheetBackdrop: (props: object) => <View testID="backdrop" {...props} />,
    BottomSheetHandle: View,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    BottomSheetScrollView: (props: any) => <View testID="scroll" {...props} />,
    useBottomSheet: () => useContext(Sheet),
  };
});

// Jest replaces an image by a stub with no size. These carry the size in the file's own header.
function mockArt(name: string) {
  const file = readFileSync(join(__dirname, '../assets/map', name));
  if (name.endsWith('.png')) {
    return { uri: name, width: file.readUInt32BE(16), height: file.readUInt32BE(20) };
  }
  // A JPEG is a run of segments, each with its length; a frame header (C0 to C2) has the size.
  let at = 2;
  while (file[at + 1]! < 0xc0 || file[at + 1]! > 0xc2) at += 2 + file.readUInt16BE(at + 2);
  return { uri: name, width: file.readUInt16BE(at + 7), height: file.readUInt16BE(at + 5) };
}
jest.mock('../assets/map/world-overview.jpg', () => mockArt('world-overview.jpg'));
jest.mock('../assets/map/region-detail.jpg', () => mockArt('region-detail.jpg'));
jest.mock('../assets/map/marker-atlas-cutout.png', () => mockArt('marker-atlas-cutout.png'));
jest.mock('../assets/map/terrain-atlas-cutout.png', () => mockArt('terrain-atlas-cutout.png'));

const ART = [
  ['world.art_world_overview', 'world-overview.jpg'],
  ['world.art_marker_atlas', 'marker-atlas-cutout.png'],
  ['world.art_region_detail', 'region-detail.jpg'],
  ['world.art_terrain_atlas', 'terrain-atlas-cutout.png'],
] as const;
const CUTOUTS = ['world.art_marker_atlas', 'world.art_terrain_atlas'];

describe('the atlas', () => {
  beforeEach(() => {
    mockWindow = PHONE;
    mockScheme = 'dark';
  });

  it.each([
    ['a phone', PHONE],
    ['a tablet', TABLET],
  ])('gives every illustration the shape of its own file on %s', (_device, window) => {
    mockWindow = window;
    const { getByLabelText, getByText } = render(<WorldArtGallery open onClose={jest.fn()} />);

    for (const [label, file] of ART) {
      const { width, height } = mockArt(file);
      // Without the explicit height the file's own, over 900pt, wins over the ratio.
      expect(getByLabelText(label)).toHaveStyle({
        width: '100%',
        height: 'auto',
        aspectRatio: width / height,
      });
      expect(getByText(label)).toBeTruthy();
    }
  });

  it('leaves the square illustration for third, so a phone cuts it at the bottom edge', () => {
    const { getAllByLabelText } = render(<WorldArtGallery open onClose={jest.fn()} />);

    const labels = getAllByLabelText(/^world\.art_/).map((art) => art.props['accessibilityLabel']);
    expect(labels).toEqual(ART.map(([label]) => label));
  });

  it('puts no frame around an illustration', () => {
    const { getByLabelText } = render(<WorldArtGallery open onClose={jest.fn()} />);

    for (const [label] of ART) {
      const art = getByLabelText(label);
      for (const node of [art, art.parent!.parent!]) {
        const style = StyleSheet.flatten(node.props['style']);
        for (const key of ['borderWidth', 'padding', 'borderRadius']) {
          expect(style).not.toHaveProperty(key);
        }
      }
    }
  });

  it.each([
    ['light', palette.light.border.strong],
    ['dark', palette.dark.surface.raised],
  ] as const)('puts a colour of the %s theme behind the cutouts only', (scheme, color) => {
    mockScheme = scheme;
    const { getByLabelText } = render(<WorldArtGallery open onClose={jest.fn()} />);

    for (const [label] of ART) {
      const { backgroundColor } = StyleSheet.flatten(getByLabelText(label).props['style']);
      expect(backgroundColor).toBe(CUTOUTS.includes(label) ? color : undefined);
    }
  });

  it('keeps every file at 3x of 400pt, and the four within 3 MB', () => {
    const sizes = ART.map(([, file]) => {
      expect(mockArt(file).width).toBe(1200);
      return statSync(join(__dirname, '../assets/map', file)).size;
    });
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(3_000_000);
  });

  it('gives the two of a tablet row one height, by sharing the width by their ratios', () => {
    mockWindow = TABLET;
    const { getByLabelText, getByText } = render(<WorldArtGallery open onClose={jest.fn()} />);

    for (const [label, file] of ART) {
      const { width, height } = mockArt(file);
      expect(getByLabelText(label).parent!.parent!).toHaveStyle({ flex: width / height });
      // The caption of every tablet sheet.
      expect(getByText(label)).toHaveStyle({ fontSize: 16 });
    }
  });

  it('keeps the title and the way out off the part that scrolls', () => {
    const onClose = jest.fn();
    const { getByLabelText, getByRole, getByTestId } = render(
      <WorldArtGallery open onClose={onClose} />,
    );

    expect(getByRole('header')).toHaveTextContent('world.art_title');
    const scroll = within(getByTestId('scroll'));
    expect(scroll.queryByLabelText('common.close')).toBeNull();
    expect(scroll.getByLabelText('world.art_terrain_atlas')).toBeTruthy();

    const close = getByLabelText('common.close');
    expect(close).toHaveStyle({ width: 44, height: 44 });
    fireEvent.press(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes by a drag or a tap outside, and covers the map until then', () => {
    const { getByTestId } = render(<WorldArtGallery open onClose={jest.fn()} />);

    expect(getByTestId('sheet').props['enablePanDownToClose']).toBe(true);
    const backdrop = getByTestId('backdrop').props;
    expect(backdrop['pressBehavior']).toBe('close');
    expect(backdrop['enableTouchThrough']).toBeUndefined();
    expect(backdrop['appearsOnIndex']).toBe(0);
  });

  it('mounts nothing over the map while closed', () => {
    expect(render(<WorldArtGallery open={false} onClose={jest.fn()} />).toJSON()).toBeNull();
  });
});
