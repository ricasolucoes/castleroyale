import { Garrison } from '@/features/military/components/Garrison';
import { useMilitaryQuery } from '@/features/military/api/useMilitaryQuery';
import { BARRACKS_ART } from '@/shared/components/buildingArt';
import { TabQueryScreen } from '@/shared/components/TabQueryScreen';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTranslation } from '@/i18n/useTranslation';

export default function MilitaryScreen() {
  const { t } = useTranslation();

  return (
    <TabQueryScreen
      query={useMilitaryQuery()}
      title={t('military.title')}
      loadingMessage={t('military.loading')}
      art={BARRACKS_ART}
      staleMessage={t('military.stale')}
      fillsWidth={useIsTablet()}
    >
      {(military) => <Garrison military={military} />}
    </TabQueryScreen>
  );
}
