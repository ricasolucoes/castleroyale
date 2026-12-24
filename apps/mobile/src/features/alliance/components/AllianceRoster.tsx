import { StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { AllianceData } from '@castleroyale/contracts';

import { RowList } from '@/shared/components/RowList';
import { Text } from '@/shared/components/Text';
import { formatInteger } from '@/shared/utils/formatInteger';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

type AllianceRosterProps = {
  alliance: NonNullable<AllianceData['alliance']>;
  members: AllianceData['members'];
  playerId: string;
};

export function AllianceRoster({ alliance, members, playerId }: AllianceRosterProps) {
  const theme = useTheme();
  const { t, locale } = useTranslation();
  const styles = StyleSheet.create({
    identity: { gap: theme.spacing.xs },
    section: { gap: theme.spacing.sm },
    member: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      minHeight: theme.minTouchTarget,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
    },
    name: { flex: 1 },
    role: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  });

  // Presentation only: everyone else stays in the order the server sent.
  const isLeader = (member: (typeof members)[number]) => member.role === 'leader';
  const ordered = [...members.filter(isLeader), ...members.filter((member) => !isLeader(member))];

  return (
    <>
      <View accessible style={styles.identity}>
        <Text variant="title">
          [{alliance.tag}] {alliance.name}
        </Text>
        <Text color={theme.color.text.secondary}>
          {t('alliance.member_count', {
            count: formatInteger(alliance.member_count, locale),
            max: formatInteger(alliance.max_members, locale),
          })}
        </Text>
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" variant="heading">
          {t('alliance.roster')}
        </Text>
        <RowList label={t('alliance.roster')}>
          {ordered.map((member) => {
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
                <Text style={styles.name}>
                  {member.player_name}
                  {you && <Text color={theme.color.text.secondary}> ({you})</Text>}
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
                    variant="label"
                    color={leads ? theme.color.text.primary : theme.color.text.secondary}
                  >
                    {role}
                  </Text>
                </View>
              </View>
            );
          })}
        </RowList>
      </View>
    </>
  );
}
