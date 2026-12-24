import type { AllianceData } from '@castleroyale/contracts';

import { apiRequest } from '@/api/client';
import { useTabQuery } from '@/shared/utils/useTabQuery';

export const ALLIANCE_QUERY = {
  queryKey: ['game', 'alliance'],
  queryFn: () => apiRequest<AllianceData>('/game/alliance', {}, { authenticated: true }),
};

export function useAllianceQuery() {
  return useTabQuery(ALLIANCE_QUERY);
}
