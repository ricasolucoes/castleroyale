import type { Technology } from '@castleroyale/contracts';

/** What still locks a technology, by the levels in the last server snapshot. */
export function missingPrerequisites(
  technology: Technology,
  technologyByCode: Map<string, Technology>,
): Technology['prerequisites'] {
  return technology.prerequisites.filter(
    ({ code, level }) => (technologyByCode.get(code)?.level ?? 0) < level,
  );
}
