import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Image,
  Pressable,
  StyleSheet,
  View,
  type LayoutRectangle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { selectionFeedback } from '@/shared/feedback/haptics';
import { Button } from '@/shared/components/Button';
import { Text } from '@/shared/components/Text';
import { ThemeScope, useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/** A cutout on a transparent canvas, in the file's own pixels. */
type Figure = {
  canvas: { width: number; height: number };
  /** The box around what is drawn, without the empty margin. */
  bounds: { left: number; top: number; width: number; height: number };
};

type StoryChapter = {
  id: number;
  titleKey: string;
  subtitleKey: string;
  bodyKey: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  artwork: any;
  /** Set when the art is an object to show whole, not a scene that fills the screen. */
  figure?: Figure;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  videoSource?: any;
};

const CHAPTERS: StoryChapter[] = [
  {
    id: 1,
    titleKey: 'intro.chapter1_title',
    subtitleKey: 'intro.chapter1_subtitle',
    bodyKey: 'intro.chapter1_body',
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    artwork: require('../../../../assets/game/castle-hero.jpg'),
  },
  {
    id: 2,
    titleKey: 'intro.chapter2_title',
    subtitleKey: 'intro.chapter2_subtitle',
    bodyKey: 'intro.chapter2_body',
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    artwork: require('../../../../assets/game/village-house.jpg'),
  },
  {
    id: 3,
    titleKey: 'intro.chapter3_title',
    subtitleKey: 'intro.chapter3_subtitle',
    bodyKey: 'intro.chapter3_body',
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    artwork: require('../../../../assets/game/royal-guard.png'),
    figure: {
      canvas: { width: 1024, height: 1536 },
      bounds: { left: 98, top: 17, width: 868, height: 1496 },
    },
  },
  {
    id: 4,
    titleKey: 'intro.chapter4_title',
    subtitleKey: 'intro.chapter4_subtitle',
    bodyKey: 'intro.chapter4_body',
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    artwork: require('../../../../assets/game/legendary-sword.png'),
    figure: {
      canvas: { width: 1254, height: 1254 },
      bounds: { left: 91, top: 37, width: 1122, height: 1175 },
    },
  },
];

const ZOOM_END = 1.08;

/** Centres the object in `stage`, as large as it can be and still fit once fully zoomed. */
function fitFigure({ canvas, bounds }: Figure, stage: LayoutRectangle, margin: number) {
  const room = (length: number) => Math.max(0, length - margin * 2) / ZOOM_END;
  const scale = Math.min(room(stage.width) / bounds.width, room(stage.height) / bounds.height);
  const width = bounds.width * scale;
  const height = bounds.height * scale;
  return {
    // The zoom grows from the centre of this box, so it has to be the object's own.
    object: {
      position: 'absolute',
      left: stage.x + (stage.width - width) / 2,
      top: stage.y + (stage.height - height) / 2,
      width,
      height,
    },
    image: {
      position: 'absolute',
      left: -bounds.left * scale,
      top: -bounds.top * scale,
      width: canvas.width * scale,
      height: canvas.height * scale,
    },
  } as const;
}

export type IntroCinematicScreenProps = {
  onComplete?: () => void;
};

/** The backdrop is darkened art in both themes, so the whole screen stays dark. */
export function IntroCinematicScreen(props: IntroCinematicScreenProps) {
  return (
    <ThemeScope value="dark">
      <StatusBar style="light" />
      <IntroChapters {...props} />
    </ThemeScope>
  );
}

function IntroChapters({ onComplete }: IntroCinematicScreenProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [currentChapterIndex, setCurrentChapterIndex] = useState(0);
  // What the header and the text panel leave free, in the screen's coordinates.
  const [stage, setStage] = useState<LayoutRectangle | null>(null);

  // Ken Burns subtle pan/zoom
  const zoomAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const currentChapter = CHAPTERS[currentChapterIndex]!;
  const { figure } = currentChapter;
  const fitted = figure && stage && fitFigure(figure, stage, theme.spacing.sm);
  const isLastChapter = currentChapterIndex === CHAPTERS.length - 1;

  useEffect(() => {
    fadeAnim.setValue(0);
    zoomAnim.setValue(1);

    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: theme.motion.base,
      useNativeDriver: true,
    }).start();

    const zoom = Animated.timing(zoomAnim, {
      toValue: ZOOM_END,
      duration: 8000,
      useNativeDriver: true,
    });
    let isCurrent = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (isCurrent && !reduceMotion) zoom.start();
    });
    return () => {
      isCurrent = false;
      zoom.stop();
    };
  }, [currentChapterIndex, fadeAnim, zoomAnim, theme.motion.base]);

  function handleFinish() {
    selectionFeedback();
    if (onComplete) {
      onComplete();
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/auth/login');
    }
  }

  function handleNext() {
    selectionFeedback();
    if (isLastChapter) {
      handleFinish();
    } else {
      setCurrentChapterIndex((prev) => Math.min(prev + 1, CHAPTERS.length - 1));
    }
  }

  function handlePrevious() {
    if (currentChapterIndex > 0) {
      selectionFeedback();
      setCurrentChapterIndex((prev) => prev - 1);
    }
  }

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.color.bg.base,
    },
    artworkContainer: {
      ...StyleSheet.absoluteFill,
      overflow: 'hidden',
    },
    artwork: {
      width: '100%',
      height: '100%',
    },
    vignetteOverlay: {
      ...StyleSheet.absoluteFill,
      backgroundColor: theme.color.bg.base,
      opacity: 0.45,
    },
    // Text never sits on the art itself: the sky of chapter 1 is nearly white.
    header: {
      paddingHorizontal: theme.spacing.lg,
      paddingTop: theme.spacing.md,
      paddingBottom: theme.spacing.xs,
      gap: theme.spacing.xs,
      backgroundColor: theme.color.bg.base,
    },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      height: theme.spacing.sm,
      gap: theme.spacing.xs,
    },
    // Read: solid. Current: twice as tall. To come: an empty outline.
    segment: {
      flex: 1,
      height: theme.spacing.xs,
      borderRadius: theme.radius.full,
      borderWidth: 1,
      borderColor: theme.color.text.secondary,
    },
    segmentRead: {
      backgroundColor: theme.color.text.secondary,
    },
    segmentCurrent: {
      height: theme.spacing.sm,
      borderColor: theme.color.accent.gold,
      backgroundColor: theme.color.accent.gold,
    },
    headerNav: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    skipButton: {
      flexShrink: 1,
      minWidth: theme.minTouchTarget,
      minHeight: theme.minTouchTarget,
      justifyContent: 'center',
      paddingLeft: theme.spacing.sm,
    },
    touchSteppingArea: {
      flex: 1,
      flexDirection: 'row',
    },
    touchStepLeft: {
      flex: 1,
    },
    touchStepRight: {
      flex: 2,
    },
    // As tall as its text, at any font size, so no line can reach the art.
    contentPanel: {
      paddingHorizontal: theme.spacing.xl,
      paddingVertical: theme.spacing.xl,
      backgroundColor: theme.color.bg.base,
    },
    contentBox: {
      gap: theme.spacing.md,
    },
    bodyText: {
      lineHeight: theme.typography.body.size * 1.5,
    },
    footerControls: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      marginTop: theme.spacing.sm,
    },
    prevButton: {
      minWidth: 100,
    },
    nextButton: {
      flex: 1,
    },
  });

  return (
    <View style={styles.container} testID="intro-cinematic-screen">
      {/* Visual Background with Zoom */}
      <View style={styles.artworkContainer}>
        <Animated.View
          style={[
            figure ? fitted?.object : StyleSheet.absoluteFill,
            {
              transform: [{ scale: zoomAnim }],
              opacity: fadeAnim,
            },
          ]}
        >
          {(!figure || fitted) && (
            <Image
              source={currentChapter.artwork}
              style={fitted ? fitted.image : styles.artwork}
              resizeMode={figure ? 'contain' : 'cover'}
              accessibilityLabel={t(currentChapter.titleKey)}
            />
          )}
        </Animated.View>
        <View style={styles.vignetteOverlay} />
      </View>

      {/* Progress Bar & Skip */}
      <SafeAreaView testID="intro-header" edges={['top', 'left', 'right']} style={styles.header}>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: CHAPTERS.length, now: currentChapterIndex + 1 }}
          style={styles.progressRow}
        >
          {CHAPTERS.map((chapter, index) => (
            <View
              key={chapter.id}
              testID={`intro-segment-${chapter.id}`}
              style={[
                styles.segment,
                index < currentChapterIndex && styles.segmentRead,
                index === currentChapterIndex && styles.segmentCurrent,
              ]}
            />
          ))}
        </View>

        <View style={styles.headerNav}>
          <Text variant="caption">
            {t('intro.chapter_count', {
              current: currentChapterIndex + 1,
              total: CHAPTERS.length,
            })}
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('intro.skip')}
            onPress={handleFinish}
            style={styles.skipButton}
          >
            <Text variant="label">{t('intro.skip')} ✕</Text>
          </Pressable>
        </View>
      </SafeAreaView>

      {/* Tap areas for navigation */}
      <View
        testID="intro-stage"
        style={styles.touchSteppingArea}
        onLayout={(event) => setStage(event.nativeEvent.layout)}
      >
        <Pressable
          style={styles.touchStepLeft}
          onPress={handlePrevious}
          accessibilityLabel={t('intro.previous')}
        />
        <Pressable
          style={styles.touchStepRight}
          onPress={handleNext}
          accessibilityLabel={isLastChapter ? t('intro.start_journey') : t('intro.next')}
        />
      </View>

      {/* Narrative Content */}
      <SafeAreaView
        testID="intro-panel"
        edges={['bottom', 'left', 'right']}
        style={styles.contentPanel}
      >
        <Animated.View style={[styles.contentBox, { opacity: fadeAnim }]}>
          <Text variant="label" color={theme.color.accent.gold}>
            {t(currentChapter.subtitleKey)}
          </Text>

          <Text variant="display">{t(currentChapter.titleKey)}</Text>

          <Text variant="body" color={theme.color.text.secondary} style={styles.bodyText}>
            {t(currentChapter.bodyKey)}
          </Text>

          {/* Action Buttons */}
          <View style={styles.footerControls}>
            {currentChapterIndex > 0 && (
              <Button
                title={t('intro.previous')}
                variant="secondary"
                style={styles.prevButton}
                onPress={handlePrevious}
              />
            )}

            <Button
              title={isLastChapter ? t('intro.start_journey') : t('intro.next')}
              variant="primary"
              style={styles.nextButton}
              onPress={handleNext}
            />
          </View>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}
