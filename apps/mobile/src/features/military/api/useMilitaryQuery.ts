import type { MilitaryData } from '@castleroyale/contracts';

import { apiRequest } from '@/api/client';
import { useTabQuery } from '@/shared/utils/useTabQuery';

const MILITARY_QUERY = {
  queryKey: ['game', 'military'],
  queryFn: () => apiRequest<MilitaryData>('/game/military', {}, { authenticated: true }),
};

export function useMilitaryQuery() {
  return useTabQuery(MILITARY_QUERY);
}
