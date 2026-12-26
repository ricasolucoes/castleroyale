import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { selectionFeedback } from '@/shared/feedback/haptics';
import { Button } from '@/shared/components/Button';
import { Text } from '@/shared/components/Text';
import { useReduceMotion } from '@/shared/utils/useReduceMotion';
import { ThemeScope, useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

type StoryChapter = {
  id: number;
  titleKey: string;
  subtitleKey: string;
  bodyKey: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  artwork: any;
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
    artwork: require('../../../../assets/story/fallen-empire.jpg'),
  },
  {
    id: 2,
    titleKey: 'intro.chapter2_title',
    subtitleKey: 'intro.chapter2_subtitle',
    bodyKey: 'intro.chapter2_body',
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    artwork: require('../../../../assets/story/misty-citadel.jpg'),
  },
  {
    id: 3,
    titleKey: 'intro.chapter3_title',
    subtitleKey: 'intro.chapter3_subtitle',
    bodyKey: 'intro.chapter3_body',
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    artwork: require('../../../../assets/story/royal-guard.jpg'),
  },
  {
    id: 4,
    titleKey: 'intro.chapter4_title',
    subtitleKey: 'intro.chapter4_subtitle',
    bodyKey: 'intro.chapter4_body',
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    artwork: require('../../../../assets/story/open-realm.jpg'),
  },
];

const ZOOM_END = 1.08;

/** One showing of a chapter's art. Coming back to a chapter is another showing. */
type Showing = {
  id: number;
  chapter: StoryChapter;
  opacity: Animated.Value;
  /** Set once replaced: the height it had, as the next text may leave another. */
  heldHeight?: number;
};

type SceneProps = {
  showing: Showing;
  reduceMotion: boolean | null;
  label?: string;
  onLoadEnd?: () => void;
};

/** Slowly zooms, from the moment it shows until it is gone. */
function Scene({ showing, reduceMotion, label, onLoadEnd }: SceneProps) {
  const zoom = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    zoom.setValue(1);
    if (reduceMotion !== false) return;

    const animation = Animated.timing(zoom, {
      toValue: ZOOM_END,
      duration: 8000,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, zoom]);

  return (
    <Animated.View
      testID={`intro-scene-${showing.chapter.id}`}
      aria-hidden={!label}
      importantForAccessibility={label ? 'auto' : 'no-hide-descendants'}
      style={[
        StyleSheet.absoluteFill,
        showing.heldHeight !== undefined && { bottom: 'auto', height: showing.heldHeight },
        { opacity: showing.opacity, transform: [{ scale: zoom }] },
      ]}
    >
      <Image
        source={showing.chapter.artwork}
        style={{ width: '100%', height: '100%' }}
        resizeMode="cover"
        // Android has its own fade, which would run on top of this one.
        fadeDuration={0}
        onLoadEnd={onLoadEnd}
        accessibilityLabel={label}
      />
    </Animated.View>
  );
}

export type IntroCinematicScreenProps = {
  onComplete?: () => void;
};

/** A film between two dark plates in both themes. */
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
  const reduceMotion = useReduceMotion();
  const [currentChapterIndex, setCurrentChapterIndex] = useState(0);
  // The current one first, under the one it replaces: that one fades away, so where the
  // new scene is taller there is art already, not the bare screen.
  const [[showing, replaced], setShowings] = useState<[Showing, Showing?]>(() => [
    { id: 0, chapter: CHAPTERS[0]!, opacity: new Animated.Value(0) },
  ]);
  const stageHeight = useRef<number | undefined>(undefined);

  const scroll = useRef<ScrollView>(null);
  const reading = useRef({ content: 0, viewport: 0, offset: 0 });
  const [hasMoreText, setHasMoreText] = useState(false);
  const heading = useRef<View>(null);
  const announcedChapter = useRef(0);

  const fadeAnim = useRef(new Animated.Value(0)).current;

  const currentChapter = CHAPTERS[currentChapterIndex]!;
  const isLastChapter = currentChapterIndex === CHAPTERS.length - 1;
  const chapterCount = t('intro.chapter_count', {
    current: currentChapterIndex + 1,
    total: CHAPTERS.length,
  });

  useEffect(() => {
    fadeAnim.setValue(0);
    scroll.current?.scrollTo({ y: 0, animated: false });

    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: theme.motion.base,
      useNativeDriver: true,
    }).start(({ finished }) => {
      // Not before: Android and iOS refuse the focus to what is still transparent.
      if (!finished || !heading.current || announcedChapter.current === currentChapterIndex) return;
      announcedChapter.current = currentChapterIndex;
      if (Platform.OS === 'web') {
        (heading.current as unknown as HTMLElement).focus({ preventScroll: true });
      } else AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
    });
  }, [currentChapterIndex, fadeAnim, theme.motion.base]);

  function updateReading(change: Partial<typeof reading.current>) {
    const { content, viewport, offset } = Object.assign(reading.current, change);
    setHasMoreText(content - viewport - offset > 1);
  }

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

  function goTo(index: number) {
    const heldHeight = stageHeight.current;
    setShowings([
      { id: showing.id + 1, chapter: CHAPTERS[index]!, opacity: new Animated.Value(1) },
      heldHeight === undefined ? showing : { ...showing, heldHeight },
    ]);
    setCurrentChapterIndex(index);
  }

  /** Not before the art is loaded, or an empty frame would show. */
  function revealScene() {
    const [opacity, toValue] = replaced ? [replaced.opacity, 0] : [showing.opacity, 1];
    Animated.timing(opacity, {
      toValue,
      duration: theme.motion.base,
      useNativeDriver: true,
    }).start();
  }

  function handleNext() {
    selectionFeedback();
    if (isLastChapter) {
      handleFinish();
    } else {
      goTo(currentChapterIndex + 1);
    }
  }

  function handlePrevious() {
    if (currentChapterIndex > 0) {
      selectionFeedback();
      goTo(currentChapterIndex - 1);
    }
  }

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.color.bg.base,
    },
    // Text never sits on the art itself, so the art needs no veil.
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
      // In large text the two do not fit side by side.
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      columnGap: theme.spacing.md,
    },
    skipButton: {
      marginLeft: 'auto',
      flexShrink: 1,
      minWidth: theme.minTouchTarget,
      minHeight: theme.minTouchTarget,
      justifyContent: 'center',
      paddingLeft: theme.spacing.sm,
    },
    // What the header and the text panel leave free.
    stage: {
      flex: 1,
      // Large text takes the rest: the art keeps a strip, the buttons all they need.
      minHeight: theme.spacing['3xl'],
      overflow: 'hidden',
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
    // As tall as its text, so no line can reach the art. What does not fit scrolls.
    contentPanel: {
      flexShrink: 1,
      paddingVertical: theme.spacing.xl,
      backgroundColor: theme.color.bg.base,
    },
    contentBox: {
      flexShrink: 1,
    },
    textScroll: {
      flexGrow: 0,
    },
    textContent: {
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.xl,
    },
    bodyText: {
      lineHeight: theme.typography.body.size * 1.5,
    },
    footerControls: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.xl,
      paddingTop: theme.spacing.md + theme.spacing.sm - 1,
      // Seen only while there is text left to scroll to, which goes under it.
      borderTopWidth: 1,
      borderTopColor: hasMoreText ? theme.color.text.secondary : theme.color.bg.base,
    },
    prevButton: {
      flexShrink: 1,
      minWidth: 100,
    },
    nextButton: {
      flexGrow: 1,
      flexShrink: 1,
    },
  });

  return (
    <View style={styles.container} testID="intro-cinematic-screen">
      {/* Progress Bar & Skip */}
      <SafeAreaView testID="intro-header" edges={['top', 'left', 'right']} style={styles.header}>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={chapterCount}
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
          <Text variant="caption">{chapterCount}</Text>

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

      <View
        testID="intro-stage"
        style={styles.stage}
        onLayout={({ nativeEvent }) => {
          stageHeight.current = nativeEvent.layout.height;
        }}
      >
        {[showing, replaced].map(
          (scene) =>
            scene && (
              <Scene
                key={scene.id}
                showing={scene}
                reduceMotion={reduceMotion}
                {...(scene === showing && {
                  label: t(currentChapter.titleKey),
                  onLoadEnd: revealScene,
                })}
              />
            ),
        )}

        {/* Tap areas for navigation: a shortcut to the buttons below, which screen readers use. */}
        <View
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          style={styles.touchSteppingArea}
        >
          <Pressable
            style={styles.touchStepLeft}
            testID="intro-tap-previous"
            tabIndex={-1}
            onPress={handlePrevious}
          />
          <Pressable
            style={styles.touchStepRight}
            testID="intro-tap-next"
            tabIndex={-1}
            onPress={handleNext}
          />
        </View>
      </View>

      {/* Narrative Content */}
      <SafeAreaView
        testID="intro-panel"
        edges={['bottom', 'left', 'right']}
        style={styles.contentPanel}
      >
        <Animated.View style={[styles.contentBox, { opacity: fadeAnim }]}>
          <ScrollView
            ref={scroll}
            testID="intro-text"
            alwaysBounceVertical={false}
            persistentScrollbar
            scrollEventThrottle={16}
            onLayout={({ nativeEvent }) => updateReading({ viewport: nativeEvent.layout.height })}
            onContentSizeChange={(_width, content) => updateReading({ content })}
            onScroll={({ nativeEvent }) => updateReading({ offset: nativeEvent.contentOffset.y })}
            style={styles.textScroll}
            contentContainerStyle={styles.textContent}
          >
            <Text variant="label" color={theme.color.accent.gold}>
              {t(currentChapter.subtitleKey)}
            </Text>

            <View ref={heading} accessible accessibilityRole="header" tabIndex={-1}>
              <Text variant="display">{t(currentChapter.titleKey)}</Text>
            </View>

            <Text variant="body" color={theme.color.text.secondary} style={styles.bodyText}>
              {t(currentChapter.bodyKey)}
            </Text>
          </ScrollView>

          {/* Action Buttons */}
          <View testID="intro-actions" style={styles.footerControls}>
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
