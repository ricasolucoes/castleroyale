<?php

declare(strict_types=1);

namespace Game\World\Application;

use Game\Identity\Domain\Account;
use Game\Player\Application\GameBootstrapService;
use Game\Shared\Domain\Time\Clock;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Facades\DB;

final readonly class WorldStateService
{
    public function __construct(private Clock $clock, private GameBootstrapService $bootstrap) {}

    /** @return array<string, mixed> */
    public function handle(Account $account): array
    {
        $bootstrap = $this->bootstrap->handle($account);
        $worldId = $bootstrap['world']['id'];
        $playerId = $bootstrap['player']['id'];
        $centerX = $bootstrap['city']['x'];
        $centerY = $bootstrap['city']['y'];
        $radius = max(0, (int) config('game.limits.world_view_radius'));

        // Left joins, so a city never drops off the map for lack of an owner row.
        // None can duplicate a city: alliance_members is unique on (world_id, player_id)
        // and the other two match on the primary key.
        $cities = DB::table('cities')
            ->leftJoin('players', static function (JoinClause $join): void {
                $join->on('players.id', '=', 'cities.player_id')
                    ->on('players.world_id', '=', 'cities.world_id');
            })
            ->leftJoin('alliance_members', static function (JoinClause $join): void {
                $join->on('alliance_members.player_id', '=', 'players.id')
                    ->on('alliance_members.world_id', '=', 'players.world_id');
            })
            ->leftJoin('alliances', static function (JoinClause $join): void {
                $join->on('alliances.id', '=', 'alliance_members.alliance_id')
                    ->on('alliances.world_id', '=', 'alliance_members.world_id');
            })
            ->where('cities.world_id', $worldId)
            ->whereBetween('cities.x', [$centerX - $radius, $centerX + $radius])
            ->whereBetween('cities.y', [$centerY - $radius, $centerY + $radius])
            ->orderBy('cities.x')
            ->orderBy('cities.y')
            ->get([
                'cities.id',
                'cities.name_key',
                'cities.x',
                'cities.y',
                'cities.player_id',
                'players.name as player_name',
                'alliances.tag as alliance_tag',
            ])
            ->map(static fn (object $city): array => [
                'id' => (string) $city->id,
                'name_key' => (string) $city->name_key,
                'x' => (int) $city->x,
                'y' => (int) $city->y,
                'is_player_city' => (string) $city->player_id === $playerId,
                'player_name' => $city->player_name === null ? null : (string) $city->player_name,
                'alliance_tag' => $city->alliance_tag === null ? null : (string) $city->alliance_tag,
            ])
            ->values()
            ->all();

        return [
            'player' => $bootstrap['player'],
            'world' => $bootstrap['world'],
            'center' => ['x' => $centerX, 'y' => $centerY],
            'radius' => $radius,
            'cities' => $cities,
            'server_time' => $this->clock->now()->format(DATE_ATOM),
        ];
    }
}
