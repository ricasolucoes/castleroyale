import { Garrison } from '@/features/military/components/Garrison';
import { useMilitaryQuery } from '@/features/military/api/useMilitaryQuery';
import { TabQueryScreen } from '@/shared/components/TabQueryScreen';
import { useTranslation } from '@/i18n/useTranslation';

export default function MilitaryScreen() {
  const { t } = useTranslation();

  return (
    <TabQueryScreen
      query={useMilitaryQuery()}
      title={t('military.title')}
      loadingMessage={t('military.loading')}
      staleMessage={t('military.stale')}
    >
      {(military) => <Garrison military={military} />}
    </TabQueryScreen>
  );
}
