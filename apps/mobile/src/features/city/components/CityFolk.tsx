import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform } from 'react-native';

import { walksOf, walkTables, type StreetKind, type Walk } from '@/features/city/rendering/folk';
import type { Rect } from '@/features/city/rendering/grid';
import { useReduceMotion } from '@/shared/utils/useReduceMotion';

/* eslint-disable @typescript-eslint/no-require-imports */
const PEOPLE = [
  require('../../../../assets/city/folk_a.png'),
  require('../../../../assets/city/folk_b.png'),
  require('../../../../assets/city/folk_c.png'),
  require('../../../../assets/city/folk_d.png'),
];
/* eslint-enable @typescript-eslint/no-require-imports */

/** Side of a person's picture over a building's. */
const PERSON = 0.32;

/** From the top of the picture to the feet, as a share of it: `base` of `GENTE` in cidade.py. */
const FEET = 1 - 0.42 / 2.4;

/** Of one step, in milliseconds: a stroll. */
const STEP_TIME = 420;

type WalkerProps = {
  walk: Walk;
  kind: StreetKind;
  street: Rect;
  person: number;
  isMoving: boolean;
};

function Walker({ walk, kind, street, person, isMoving }: WalkerProps) {
  const [time] = useState(() => new Animated.Value(0));
  const { width, top, height } = street;
  const way = useMemo(
    () => walkTables({ walk, kind, street: { width, top, height }, person }),
    [walk, kind, width, top, height, person],
  );

  useEffect(() => {
    if (!isMoving) return;
    const stroll = Animated.loop(
      Animated.timing(time, {
        toValue: 1,
        duration: way.steps * STEP_TIME,
        easing: Easing.linear,
        // Off the JS thread, which has a countdown to keep. The browser has no other thread.
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    stroll.start();
    return () => {
      stroll.stop();
    };
  }, [isMoving, time, way]);

  const follow = (outputRange: number[]) =>
    time.interpolate({ inputRange: way.input, outputRange });

  return (
    <Animated.Image
      testID="city-folk"
      source={PEOPLE[walk.who % PEOPLE.length]!}
      style={{
        position: 'absolute',
        left: -person / 2,
        top: -person * FEET,
        width: person,
        height: person,
        transform: [
          { translateX: follow(way.x) },
          { translateY: follow(way.y) },
          { scaleX: follow(way.facing) },
        ],
      }}
    />
  );
}

/** The people on one street. They stand still for who asked the system for less motion. */
export function CityFolk({
  street,
  row,
  picture,
  isInView,
}: {
  street: { kind: StreetKind; rect: Rect };
  row: number;
  /** Side of a building's picture. */
  picture: number;
  isInView: boolean;
}) {
  const reduceMotion = useReduceMotion();

  return walksOf(row).map((walk) => (
    <Walker
      key={`${walk.who}:${walk.from}`}
      walk={walk}
      kind={street.kind}
      street={street.rect}
      person={Math.round(picture * PERSON)}
      isMoving={isInView && reduceMotion === false}
    />
  ));
}
