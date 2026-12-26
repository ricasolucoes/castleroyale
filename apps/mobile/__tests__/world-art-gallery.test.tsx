import React from 'react';
import { Image, StyleSheet } from 'react-native';
import { CATALOGUES } from '@castleroyale/localization';
import { palette } from '@castleroyale/tooling/design-tokens';
import { configure, fireEvent, render, within } from '@testing-library/react-native';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { WorldArtGallery } from '../src/features/world/components/WorldArtGallery';

// The stand-in BottomSheet carries `accessibilityViewIsModal`: see city-scene.test.tsx.
configure({ defaultIncludeHiddenElements: true });

const PHONE = { width: 360, height: 800, scale: 2, fontScale: 1 };
const TABLET = { width: 820, height: 1180, scale: 2, fontScale: 1 };
let mockWindow = PHONE;
let mockScheme: 'light' | 'dark' = 'dark';
const LOCALES = ['pt-BR', 'en', 'es'] as const;
let mockLocale: (typeof LOCALES)[number] = 'pt-BR';

function mockText(key: string): string {
  const [group, name] = key.split('.') as [string, string];
  const groups = CATALOGUES[mockLocale] as unknown as Record<string, Record<string, string>>;
  const text = groups[group]?.[name];
  if (text === undefined) throw new Error(`${key} is not in ${mockLocale}`);
  return text;
}

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

jest.mock('../src/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => mockText(key) }),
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
  ['art-world', 'world-overview.jpg'],
  ['art-castles', 'marker-atlas-cutout.png'],
  ['art-region', 'region-detail.jpg'],
  ['art-terrains', 'terrain-atlas-cutout.png'],
] as const;

const CAPTIONS = ['world.art_world_overview', 'world.art_region_detail'];
/** From left to right in the picture. */
const CASTLES = ['world.art_ally_city', 'world.your_city', 'world.other_city'];
/** By row of the picture. */
const TERRAINS = ['plains', 'forest', 'hills', 'mountains', 'river', 'road'].map(
  (terrain) => `world.terrain_name_${terrain}`,
);

const renderAtlas = () => render(<WorldArtGallery open onClose={jest.fn()} />);
type Atlas = ReturnType<typeof renderAtlas>;
const imagesOf = (view: Atlas, id: string) =>
  within(view.getByTestId(id)).UNSAFE_getAllByType(Image);
const styleOf = (node: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(node.props['style'] as object) as Record<string, unknown>;

const terrainCells = (view: Atlas) => {
  const cells = view.getAllByTestId('terrain').map(styleOf);
  expect(cells).toHaveLength(6);
  return cells;
};

describe('the atlas', () => {
  beforeEach(() => {
    mockWindow = PHONE;
    mockScheme = 'dark';
    mockLocale = 'pt-BR';
  });

  it.each([
    ['a phone', PHONE],
    ['a tablet', TABLET],
  ])('gives every whole illustration the shape of its own file on %s', (_device, window) => {
    mockWindow = window;
    const view = renderAtlas();

    for (const [id, file] of ART.slice(0, 3)) {
      const { width, height } = mockArt(file);
      const [art] = imagesOf(view, id);
      // Without the explicit height the file's own, over 900pt, wins over the ratio.
      expect(styleOf(art!)).toMatchObject({
        width: '100%',
        height: 'auto',
        aspectRatio: width / height,
      });
    }
    for (const key of CAPTIONS) expect(view.getByText(mockText(key))).toBeTruthy();
  });

  it('leaves the square illustration for third, so a phone cuts it at the bottom edge', () => {
    const ids = renderAtlas()
      .getAllByTestId(/^art-/)
      .map((art) => art.props['testID']);
    expect(ids).toEqual(ART.map(([id]) => id));
  });

  describe.each(LOCALES)('in %s', (locale) => {
    beforeEach(() => {
      mockLocale = locale;
    });

    it('names every castle and every terrain once, in the order of the picture', () => {
      const view = renderAtlas();
      for (const [id, keys] of [
        ['art-castles', CASTLES],
        ['art-terrains', TERRAINS],
      ] as const) {
        const names = within(view.getByTestId(id)).getAllByText(/./);
        expect(names.map((name) => name.props['children'])).toEqual(keys.map(mockText));
      }
    });

    it.each([
      ['360', PHONE],
      ['412', { ...PHONE, width: 412, height: 915 }],
      ['820', TABLET],
    ])('puts each name under its own figure at %s', (_width, window) => {
      mockWindow = window;
      const view = renderAtlas();
      expect(imagesOf(view, 'art-castles')).toHaveLength(1);
      expect(view.getByTestId('castle-names')).toHaveStyle({ flexDirection: 'row' });
      expect(view.getByTestId('atlas-symbol-player')).toHaveStyle({
        backgroundColor: palette.dark.accent.gold,
      });
      for (const marker of ['ally', 'city']) {
        expect(view.getByTestId(`atlas-symbol-${marker}`)).not.toHaveStyle({
          backgroundColor: palette.dark.accent.gold,
        });
      }
      for (const cell of terrainCells(view)) expect(cell['width']).toBe(`${100 / 3}%`);
    });

    it('gives text at 200% fewer columns, and each name in the list a castle', () => {
      mockWindow = { ...PHONE, fontScale: 2 };
      const view = renderAtlas();
      // The picture, and a castle beside each name.
      expect(imagesOf(view, 'art-castles')).toHaveLength(1 + CASTLES.length);
      expect(view.getByTestId('castle-names')).not.toHaveStyle({ flexDirection: 'row' });
      expect(view.queryByTestId('atlas-symbol-player')).toBeNull();
      for (const cell of terrainCells(view)) expect(['50%', '100%']).toContain(cell['width']);
    });
  });

  it('cuts the terrains without squeezing the picture', () => {
    const { width, height } = mockArt('terrain-atlas-cutout.png');
    const images = imagesOf(renderAtlas(), 'art-terrains');

    expect(images).toHaveLength(6);
    expect(images.map((image) => styleOf(image)['left'])).toEqual(
      ['0%', '-100%', '-200%', '0%', '-100%', '-200%'],
    );
    for (const image of images) {
      expect(styleOf(image)).toMatchObject({
        width: '300%',
        height: 'auto',
        aspectRatio: width / height,
      });
    }
  });

  it('reads each text once: no picture has a description of its own', () => {
    const view = renderAtlas();
    for (const [id] of ART) {
      for (const image of imagesOf(view, id)) {
        expect(image.props['accessibilityLabel']).toBeUndefined();
        let node = image.parent;
        while (node && !node.props['aria-hidden']) node = node.parent;
        expect(node).not.toBeNull();
      }
    }
    for (const key of [...CAPTIONS, ...CASTLES, ...TERRAINS]) {
      expect(view.getAllByText(mockText(key))).toHaveLength(1);
      expect(view.queryByLabelText(mockText(key))).toBeNull();
    }
  });

  it.each(['light', 'dark'] as const)('puts no frame or box on a picture, on %s', (scheme) => {
    mockScheme = scheme;
    const view = renderAtlas();

    for (const [id] of ART) {
      for (const node of [view.getByTestId(id), ...imagesOf(view, id)]) {
        for (const key of ['borderWidth', 'padding', 'borderRadius', 'backgroundColor']) {
          expect(styleOf(node)).not.toHaveProperty(key);
        }
      }
    }
  });

  it('keeps every file at 3x of 400pt, and the four within 2 MB', () => {
    const sizes = ART.map(([, file]) => {
      expect(mockArt(file).width).toBe(1200);
      return statSync(join(__dirname, '../assets/map', file)).size;
    });
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(2_000_000);
  });

  it('gives the two of a tablet row one height, by sharing the width by their ratios', () => {
    mockWindow = TABLET;
    const view = renderAtlas();

    for (const [id, file] of ART) {
      const { width, height } = mockArt(file);
      expect(view.getByTestId(id)).toHaveStyle({ flex: width / height });
    }
    // The caption and the label of every tablet sheet.
    expect(view.getByText(mockText(CAPTIONS[0]!))).toHaveStyle({ fontSize: 16 });
    expect(view.getByText(mockText(TERRAINS[0]!))).toHaveStyle({ fontSize: 18 });
  });

  it('keeps the title and the way out off the part that scrolls', () => {
    const onClose = jest.fn();
    const { getByLabelText, getByRole, getByTestId } = render(
      <WorldArtGallery open onClose={onClose} />,
    );

    expect(getByRole('header')).toHaveTextContent(mockText('world.art_title'));
    const scroll = within(getByTestId('scroll'));
    expect(scroll.queryByLabelText(mockText('common.close'))).toBeNull();
    expect(scroll.getByTestId('art-terrains')).toBeTruthy();

    const close = getByLabelText(mockText('common.close'));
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
