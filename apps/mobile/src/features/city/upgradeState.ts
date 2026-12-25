import type { CitySlot, ResourceBundle } from '@castleroyale/contracts';

import { missingResources } from '@/shared/components/UpgradeDetails';

type Building = NonNullable<CitySlot['building']>;

/** `ready` when the upgrade can be ordered now; otherwise the reason it cannot. */
export type UpgradeState =
  | 'under_construction'
  | 'max_level'
  | 'queue_full'
  | 'cannot_afford'
  | 'ready';

export type UpgradeConditions = {
  isUnderConstruction: boolean;
  /** The last server snapshot, never the ticking resource bar. */
  resources: ResourceBundle;
  activeConstructions: number;
  queueLimit: number;
};

/**
 * The one answer to "can this building be upgraded now". The sheet's button, the
 * arrow on the plot and the queue's hint all read it, so they cannot disagree.
 */
export function upgradeState(
  building: Pick<Building, 'level' | 'max_level' | 'next_level_cost'>,
  { isUnderConstruction, resources, activeConstructions, queueLimit }: UpgradeConditions,
): UpgradeState {
  if (isUnderConstruction) return 'under_construction';
  if (building.level >= building.max_level) return 'max_level';
  if (activeConstructions >= queueLimit) return 'queue_full';
  const missing = missingResources(building.next_level_cost, resources);
  return Object.keys(missing).length > 0 ? 'cannot_afford' : 'ready';
}

/** What an idle queue has to say about the whole city. */
export type IdleHint = 'ready' | 'cannot_afford' | 'max_level' | 'no_buildings';

export function idleHintFor(states: readonly UpgradeState[]): IdleHint {
  if (states.length === 0) return 'no_buildings';
  if (states.includes('ready')) return 'ready';
  return states.includes('cannot_afford') ? 'cannot_afford' : 'max_level';
}

/**
 * The band of the queue invites the player to upgrade, or says that it takes a connection.
 * With work in the queue it shows the work.
 */
export function isUpgradeInvited(hint: IdleHint, activeConstructions: number): boolean {
  return activeConstructions === 0 && hint === 'ready';
}

/**
 * The notice of a lost connection has to say that upgrading takes one: only the connection
 * is in the way of an upgrade, and the band of the queue shows the work instead of saying it.
 */
export function needsUpgradeNotice(
  states: readonly UpgradeState[],
  activeConstructions: number,
): boolean {
  return activeConstructions > 0 && states.includes('ready');
}
