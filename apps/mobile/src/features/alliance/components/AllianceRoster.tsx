import { StyleSheet, View } from 'react-native';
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
 * and a full alliance takes half the scroll. A single member takes one of them.
 */
export function AllianceRoster({ alliance, members, playerId }: AllianceRosterProps) {
  const theme = useTheme();
  const { t, locale } = useTranslation();
  const isTablet = useIsTablet();
  // One size up on a tablet, but still the weight of running text.
  const textVariant = isTablet ? 'heading' : 'body';
  const textStyle = { fontWeight: theme.typography.body.weight } as const;
  const half = Math.ceil(members.length / 2);
  const isRoomy = isTablet && half <= SHORT_COLUMN;
  const styles = StyleSheet.create({
    identity: { gap: theme.spacing.xs },
    section: { gap: theme.spacing.sm },
    columns: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.lg },
    column: { flex: 1 },
    member: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      minHeight: theme.minTouchTarget,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: isRoomy ? theme.spacing.xl : isTablet ? theme.spacing.md : theme.spacing.sm,
    },
    name: { ...textStyle, flex: 1 },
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
        style={styles.member}
      >
        <Text variant={textVariant} style={styles.name}>
          {member.player_name}
          {you && (
            <Text variant={textVariant} color={theme.color.text.secondary} style={textStyle}>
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
            variant={isTablet ? 'body' : 'label'}
            color={leads ? theme.color.text.primary : theme.color.text.secondary}
          >
            {role}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <>
      <View accessible style={styles.identity}>
        <Text variant="title">
          [{alliance.tag}] {alliance.name}
        </Text>
        <Text variant={textVariant} color={theme.color.text.secondary} style={textStyle}>
          {t('alliance.member_count', {
            count: formatInteger(alliance.member_count, locale),
            max: formatInteger(alliance.max_members, locale),
          })}
        </Text>
      </View>

      {isTablet && <FittedArt testID="alliance-art" art={EMBASSY_ART} />}

      <View style={styles.section}>
        <Text accessibilityRole="header" variant={isTablet ? 'title' : 'heading'}>
          {t('alliance.roster')}
        </Text>
        <View testID="alliance-roster" style={styles.columns}>
          {columns.map((column, index) => (
            <View key={index} style={styles.column}>
              {column.length > 0 && (
                <RowList label={t('alliance.roster')}>{column.map(row)}</RowList>
              )}
            </View>
          ))}
        </View>
        {alliance.member_count === 1 && (
          <Text
            variant={isTablet ? 'body' : 'label'}
            color={theme.color.text.secondary}
          >
            {t('alliance.no_joining')}
          </Text>
        )}
      </View>
    </>
  );
}
