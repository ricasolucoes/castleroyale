import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { AllianceData } from '@castleroyale/contracts';

import { EMBASSY_ART } from '@/shared/components/buildingArt';
import { FittedArt } from '@/shared/components/FittedArt';
import { RowList } from '@/shared/components/RowList';
import { Text } from '@/shared/components/Text';
import { formatInteger } from '@/shared/utils/formatInteger';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/** Rows down a tablet's column up to which each one can be generous without a longer scroll. */
const SHORT_COLUMN = 6;

type AllianceRosterProps = {
  alliance: NonNullable<AllianceData['alliance']>;
  members: AllianceData['members'];
  playerId: string;
};

/**
 * On a tablet the members go down two columns, so a name stays close to its rank
 * and a full alliance takes half the scroll. A single member takes one of them, and
 * the other says why there is nobody else.
 *
 * On an upright phone the embassy has a band of its own while the members leave room for
 * it. Otherwise it stands small beside the name, so the list keeps the first screen.
 */
export function AllianceRoster({ alliance, members, playerId }: AllianceRosterProps) {
  const theme = useTheme();
  const playerAccent = theme.name === 'light' ? theme.color.accent.bronze : theme.color.accent.gold;
  const { t, locale } = useTranslation();
  const isTablet = useIsTablet();
  // One size up on a tablet, but still the weight of running text.
  const textVariant = isTablet ? 'heading' : 'body';
  const textStyle = { fontWeight: theme.typography.body.weight } as const;
  const half = Math.ceil(members.length / 2);
  const isRoomy = isTablet && half <= SHORT_COLUMN;
  const isAlone = isTablet && members.length === 1;
  const { width, height, fontScale } = useWindowDimensions();
  const hasLargeText = fontScale > 1;
  const { display, title, body } = theme.typography;
  // Neither height depends on where the embassy is, so the choice cannot undo itself:
  // the whole column is as tall as the screen leaves it, and the members as their rows.
  const [columnHeight, setColumnHeight] = useState(0);
  const [membersHeight, setMembersHeight] = useState(0);
  const isMeasured = columnHeight > 0 && membersHeight > 0;
  const roomAboveMembers = columnHeight - membersHeight - theme.spacing.lg;
  // A readable drawing over a name and a count of one line each.
  const bandHeight = theme.spacing['3xl'] * 3 + title.lineHeight + theme.spacing.xs + body.lineHeight;
  const hasArtBeside =
    !isTablet &&
    !hasLargeText &&
    height > width &&
    (isMeasured ? roomAboveMembers < bandHeight : members.length * theme.minTouchTarget > height);
  const styles = StyleSheet.create({
    screen: { flexGrow: 1, gap: theme.spacing.lg },
    heading: { flexDirection: 'row', alignItems: 'stretch', gap: theme.spacing.md },
    identityBeside: { flex: 1, justifyContent: 'center' },
    artBeside: { width: theme.spacing['3xl'] * 2, justifyContent: 'center' },
    // The height the embassy cannot use is shared above it, and above and below the name.
    identity: { gap: theme.spacing.xs, ...(isRoomy && { marginVertical: 'auto' }) },
    // The size of the military power, unless the system already enlarges the text.
    allianceName: isRoomy && !hasLargeText
      ? { fontSize: display.size * 1.5, lineHeight: display.lineHeight * 1.5 }
      : {},
    section: { gap: theme.spacing.sm },
    columns: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.lg },
    column: { flex: 1 },
    // The name over the rank, for the one card of the screen.
    loneMember: {
      gap: theme.spacing.xs,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.xl,
    },
    member: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      minHeight: theme.minTouchTarget,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: isRoomy ? theme.spacing.xl : isTablet ? theme.spacing.md : theme.spacing.sm,
    },
    name: { ...textStyle, flex: 1 },
    playerMarker: {
      position: 'absolute',
      start: theme.spacing.xs,
      top: theme.spacing.sm,
      bottom: theme.spacing.sm,
      width: theme.spacing.xs,
      borderRadius: theme.radius.md,
      backgroundColor: playerAccent,
    },
    role: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  });

  // Presentation only: everyone else stays in the order the server sent.
  const isLeader = (member: (typeof members)[number]) => member.role === 'leader';
  const ordered = [...members.filter(isLeader), ...members.filter((member) => !isLeader(member))];

  const columns = isTablet ? [ordered.slice(0, half), ordered.slice(half)] : [ordered];

  const row = (member: (typeof members)[number]) => {
    const leads = isLeader(member);
    const role = t(leads ? 'alliance.leader' : 'alliance.member');
    const you = member.player_id === playerId ? t('alliance.you') : null;

    return (
      <View
        key={member.player_id}
        accessible
        role="listitem"
        aria-label={[member.player_name, you, role].filter(Boolean).join(', ')}
        style={isAlone ? styles.loneMember : styles.member}
      >
        {you && (
          <View
            testID="alliance-player-marker"
            aria-hidden
            pointerEvents="none"
            style={styles.playerMarker}
          />
        )}
        <Text variant={isAlone ? 'title' : textVariant} style={!isAlone && styles.name}>
          {member.player_name}
          {you && (
            <Text variant={isAlone ? 'title' : textVariant} color={playerAccent} style={textStyle}>
              {' '}
              ({you})
            </Text>
          )}
        </Text>
        <View style={styles.role}>
          {leads && (
            <MaterialCommunityIcons
              aria-hidden
              name="crown"
              size={theme.spacing.lg}
              color={theme.color.accent.gold}
            />
          )}
          <Text
            variant={isAlone ? 'heading' : isTablet ? 'body' : 'label'}
            color={leads ? theme.color.text.primary : theme.color.text.secondary}
          >
            {role}
          </Text>
        </View>
      </View>
    );
  };

  const art = (
    <FittedArt
      testID="alliance-art"
      art={EMBASSY_ART}
      isFeatured={isRoomy}
      isCompact={!isTablet}
    />
  );
  const identity = (
    <View accessible style={[styles.identity, hasArtBeside && styles.identityBeside]}>
      <Text variant="title" style={styles.allianceName}>
        [{alliance.tag}] {alliance.name}
      </Text>
      <Text variant={textVariant} color={theme.color.text.secondary} style={textStyle}>
        {t('alliance.member_count', {
          count: formatInteger(alliance.member_count, locale),
          max: formatInteger(alliance.max_members, locale),
        })}
      </Text>
    </View>
  );

  return (
    <View
      testID="alliance-column"
      onLayout={({ nativeEvent }) => setColumnHeight(nativeEvent.layout.height)}
      style={styles.screen}
    >
      {hasArtBeside ? (
        <View testID="alliance-heading" style={styles.heading}>
          {identity}
          <View style={styles.artBeside}>{art}</View>
        </View>
      ) : (
        <>
          {art}
          {identity}
        </>
      )}

      <View
        testID="alliance-members"
        onLayout={({ nativeEvent }) => setMembersHeight(nativeEvent.layout.height)}
        style={styles.section}
      >
        <Text accessibilityRole="header" variant={isTablet ? 'title' : 'heading'}>
          {t('alliance.roster')}
        </Text>
        <View
          testID="alliance-roster"
          style={[styles.columns, isAlone && { alignItems: 'center' }]}
        >
          {columns.map((column, index) => (
            <View key={index} style={styles.column}>
              {column.length > 0 && (
                <RowList label={t('alliance.roster')}>{column.map(row)}</RowList>
              )}
              {isAlone && index === 1 && (
                <Text variant={textVariant} color={theme.color.text.secondary} style={textStyle}>
                  {t('alliance.no_joining')}
                </Text>
              )}
            </View>
          ))}
        </View>
        {alliance.member_count === 1 && !isAlone && (
          <Text variant={isTablet ? 'body' : 'label'} color={theme.color.text.secondary}>
            {t('alliance.no_joining')}
          </Text>
        )}
      </View>
    </View>
  );
}
