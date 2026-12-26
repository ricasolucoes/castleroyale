<?php

declare(strict_types=1);

use Game\Alliance\Infrastructure\Alliance;
use Game\Alliance\Infrastructure\AllianceMember;
use Game\City\Infrastructure\City;
use Game\Identity\Application\AccountDeleter;
use Game\Identity\Application\TokenIssuer;
use Game\Identity\Domain\Account;
use Game\Player\Application\GameBootstrapService;
use Game\Player\Infrastructure\Player;
use Game\World\Infrastructure\World;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

/** @return array{token: string, account: string, world: string, player: string} */
function mapViewer(): array
{
    $account = Account::factory()->create();
    $tokens = app(TokenIssuer::class)->issue($account, [
        'device_id' => 'map-viewer',
        'device_name' => 'Map test device',
        'platform' => 'test',
        'ip' => '127.0.0.1',
    ]);
    $state = app(GameBootstrapService::class)->handle($account);

    return [
        'token' => $tokens['access_token'],
        'account' => (string) $account->getKey(),
        'world' => $state['world']['id'],
        'player' => $state['player']['id'],
    ];
}

function mapPlayer(string $worldId, string $name): Player
{
    return Player::create([
        'world_id' => $worldId,
        'account_id' => Account::factory()->create()->getKey(),
        'name' => $name,
    ]);
}

function mapCity(string $worldId, Player $player, int $x, int $y): City
{
    return City::create([
        'world_id' => $worldId,
        'player_id' => $player->getKey(),
        'name_key' => 'city.starter_name',
        'x' => $x,
        'y' => $y,
        'last_accrued_at' => now(),
    ]);
}

function mapAlliance(Player $leader, string $name, string $tag): Alliance
{
    $alliance = Alliance::create([
        'world_id' => $leader->world_id,
        'leader_player_id' => $leader->getKey(),
        'name' => $name,
        'tag' => $tag,
        'member_count' => 1,
        'max_members' => 10,
    ]);
    mapMember($alliance, $leader, 'leader');

    return $alliance;
}

function mapMember(Alliance $alliance, Player $player, string $role = 'member'): void
{
    AllianceMember::create([
        'world_id' => $alliance->world_id,
        'alliance_id' => $alliance->getKey(),
        'player_id' => $player->getKey(),
        'role' => $role,
    ]);
}

function readMap(string $token): TestResponse
{
    app('auth')->forgetGuards();

    return test()->withToken($token)->getJson('/api/v1/game/world')->assertOk();
}

/** @return array<string, mixed> */
function mapCityAt(TestResponse $response, int $x, int $y): array
{
    $found = collect($response->json('data.cities'))
        ->filter(fn (array $city): bool => $city['x'] === $x && $city['y'] === $y);
    expect($found)->toHaveCount(1);

    return $found->first();
}

it('names the governor and the alliance tag of each city, once per city', function (): void {
    $viewer = mapViewer();
    $leader = mapPlayer($viewer['world'], 'Dona Aurora');
    $member = mapPlayer($viewer['world'], 'Barão Ícaro');
    $loner = mapPlayer($viewer['world'], 'Sem Aliança');
    mapCity($viewer['world'], $leader, 1, 1);
    mapCity($viewer['world'], $member, 2, 1);
    mapCity($viewer['world'], $loner, 3, 1);
    mapMember(mapAlliance($leader, 'Guardiões da Aurora', 'AUR'), $member);

    $response = readMap($viewer['token']);

    expect($response->json('data.cities'))->toHaveCount(4)
        ->and(mapCityAt($response, 1, 1))->toMatchArray(['player_name' => 'Dona Aurora', 'alliance_tag' => 'AUR'])
        ->and(mapCityAt($response, 2, 1))->toMatchArray(['player_name' => 'Barão Ícaro', 'alliance_tag' => 'AUR'])
        ->and(mapCityAt($response, 3, 1))->toMatchArray(['player_name' => 'Sem Aliança', 'alliance_tag' => null])
        ->and(mapCityAt($response, 0, 0))->toMatchArray([
            'is_player_city' => true,
            'player_name' => $response->json('data.player.name'),
            'alliance_tag' => null,
        ]);
});

it('exposes nothing about another governor beyond name and tag', function (): void {
    $viewer = mapViewer();
    $rival = mapPlayer($viewer['world'], 'Dona Aurora');
    mapCity($viewer['world'], $rival, 1, 1);
    $alliance = mapAlliance($rival, 'Guardiões da Aurora', 'AUR');

    $response = readMap($viewer['token']);

    expect(array_keys(mapCityAt($response, 1, 1)))
        ->toBe(['id', 'name_key', 'x', 'y', 'is_player_city', 'player_name', 'alliance_tag'])
        ->and($response->getContent())
        ->not->toContain((string) $rival->getKey())
        ->not->toContain((string) $rival->account_id)
        ->not->toContain((string) $alliance->getKey())
        ->not->toContain((string) Account::query()->findOrFail($rival->account_id)->email);
});

it('never crosses worlds, and keeps a city whose owner is not in its world', function (): void {
    $viewer = mapViewer();
    $other = World::create(['code' => 'boreal', 'name' => 'Boreal', 'capacity' => 10, 'is_open' => true]);
    $foreigner = mapPlayer((string) $other->getKey(), 'Forasteiro');
    mapCity((string) $other->getKey(), $foreigner, 1, 1);
    mapAlliance($foreigner, 'Lobos do Norte', 'LOB');
    // Inconsistent on purpose: the row lives in the viewer's world, its owner in another.
    mapCity($viewer['world'], $foreigner, 2, 2);

    // Same viewer, whose membership row belongs to the other world.
    AllianceMember::create([
        'world_id' => $other->getKey(),
        'alliance_id' => Alliance::query()->where('world_id', $other->getKey())->firstOrFail()->getKey(),
        'player_id' => $viewer['player'],
        'role' => 'member',
    ]);

    $response = readMap($viewer['token']);

    expect($response->json('data.cities'))->toHaveCount(2)
        ->and(mapCityAt($response, 2, 2))->toMatchArray(['player_name' => null, 'alliance_tag' => null])
        ->and(mapCityAt($response, 0, 0)['alliance_tag'])->toBeNull()
        ->and($response->getContent())->not->toContain('Forasteiro')->not->toContain('LOB');
});

it('shows neither the city nor the name of a deleted account', function (): void {
    $viewer = mapViewer();
    $leaving = mapPlayer($viewer['world'], 'Dona Aurora');
    $staying = mapPlayer($viewer['world'], 'Barão Ícaro');
    mapCity($viewer['world'], $leaving, 1, 1);
    mapCity($viewer['world'], $staying, 2, 1);
    mapMember(mapAlliance($leaving, 'Guardiões da Aurora', 'AUR'), $staying);

    app(AccountDeleter::class)->delete((string) $leaving->account_id);
    $response = readMap($viewer['token']);

    expect($response->json('data.cities'))->toHaveCount(2)
        ->and(mapCityAt($response, 2, 1))->toMatchArray(['player_name' => 'Barão Ícaro', 'alliance_tag' => 'AUR'])
        ->and($response->getContent())->not->toContain('Dona Aurora');
});

it('reads the map in the same number of queries however many cities it shows', function (): void {
    // Keep Sanctum from updating last_used_at when the two reads cross a second boundary.
    $this->freezeSecond();
    $viewer = mapViewer();
    $count = function () use ($viewer): int {
        DB::flushQueryLog();
        DB::enableQueryLog();
        readMap($viewer['token']);
        DB::disableQueryLog();

        return count(DB::getQueryLog());
    };

    mapCity($viewer['world'], mapPlayer($viewer['world'], 'Vizinho 0'), 1, 0);
    $count(); // The first request also stamps the access token's last use.
    $withOne = $count();

    foreach (range(1, 8) as $index) {
        $player = mapPlayer($viewer['world'], 'Vizinho '.$index);
        mapCity($viewer['world'], $player, $index, 1);
        mapAlliance($player, 'Casa '.$index, 'C'.$index);
    }

    expect($withOne)->toBeGreaterThan(0)
        ->and($count())->toBe($withOne)
        ->and(readMap($viewer['token'])->json('data.cities'))->toHaveCount(10);
});
