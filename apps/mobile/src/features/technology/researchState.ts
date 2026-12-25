import type { ActiveResearch, ResourceBundle, Technology } from '@castleroyale/contracts';

import { missingPrerequisites } from '@/features/technology/prerequisites';
import { missingResources } from '@/shared/components/UpgradeDetails';

/** `ready` when the research can be ordered now; otherwise the reason it cannot. */
export type ResearchState =
  | 'max_level'
  | 'under_research'
  | 'locked'
  | 'busy'
  /** The city has not arrived, so there is no telling whether the cost is covered. */
  | 'unknown_resources'
  | 'cannot_afford'
  | 'ready';

export type ResearchConditions = {
  /** Resolves a prerequisite's code to its full record. */
  technologyByCode: Map<string, Technology>;
  activeResearch: ActiveResearch | null;
  /** The last server snapshot, never the ticking resource bar. Null before the first one. */
  resources: ResourceBundle | null;
};

/**
 * The one answer to "can this technology be researched now", as `upgradeState` is for
 * buildings. The sheet's button, the arrow on the card and the band above the tree all
 * read it, so they cannot disagree.
 */
export function researchState(
  technology: Technology,
  { technologyByCode, activeResearch, resources }: ResearchConditions,
): ResearchState {
  if (technology.level >= technology.max_level) return 'max_level';
  if (activeResearch?.technology_code === technology.code) return 'under_research';
  if (missingPrerequisites(technology, technologyByCode).length > 0) return 'locked';
  if (activeResearch !== null) return 'busy';
  if (resources === null) return 'unknown_resources';
  const missing = missingResources(technology.next_level?.cost ?? {}, resources);
  return Object.keys(missing).length > 0 ? 'cannot_afford' : 'ready';
}

/** What the band has to say about the whole tree while nothing is under research. */
export type IdleResearchHint = 'ready' | 'cannot_afford' | 'max_level' | 'free';

export function idleResearchHintFor(states: readonly ResearchState[]): IdleResearchHint {
  if (states.includes('ready')) return 'ready';
  if (states.includes('unknown_resources')) return 'free';
  if (states.includes('cannot_afford')) return 'cannot_afford';
  return states.every((state) => state === 'max_level') ? 'max_level' : 'free';
}
