<?php

declare(strict_types=1);

namespace Game\Alliance\Application;

use Game\Alliance\Infrastructure\Alliance;
use Game\Alliance\Infrastructure\AllianceMember;

/**
 * Takes a player out of their alliance before the player row goes away.
 *
 * `alliances.leader_player_id` cascades on delete: without handing the
 * leadership over first, removing a leader would dissolve the alliance for every
 * other member. Call it inside the transaction that removes the player.
 */
final readonly class AllianceDeparture
{
    public function depart(string $worldId, string $playerId): void
    {
        $membershipQuery = AllianceMember::query()
            ->where('world_id', $worldId)
            ->where('player_id', $playerId);
        $membershipQuery->getQuery()->lockForUpdate();
        $membership = $membershipQuery->first();
        if ($membership === null) {
            return;
        }

        $allianceQuery = Alliance::query()
            ->where('world_id', $worldId)
            ->whereKey($membership->alliance_id);
        $allianceQuery->getQuery()->lockForUpdate();
        $alliance = $allianceQuery->first();
        if ($alliance === null) {
            return;
        }

        $successorQuery = AllianceMember::query()
            ->where('world_id', $worldId)
            ->where('alliance_id', $alliance->getKey())
            ->where('player_id', '!=', $playerId);
        $successorQuery->getQuery()->orderBy('created_at')->orderBy('id')->lockForUpdate();
        $successor = $successorQuery->first();
        if ($successor === null) {
            $alliance->delete();

            return;
        }

        if ((string) $alliance->leader_player_id === $playerId) {
            $successor->forceFill(['role' => 'leader'])->save();
            $alliance->leader_player_id = (string) $successor->player_id;
        }

        $membership->delete();
        $alliance->member_count = max(1, $alliance->member_count - 1);
        $alliance->save();
    }
}
