<?php

declare(strict_types=1);

use Game\City\Application\CityStateService;
use Game\City\Infrastructure\CityBuilding;
use Game\Identity\Domain\Account;
use Game\Player\Application\GameBootstrapService;
use Game\Shared\Infrastructure\GameData\GameDataCatalog;

/** @return array<string, mixed> */
function cityBuildingState(Account $account, string $code): array
{
    $slots = app(CityStateService::class)->handle($account)['slots'];

    return collect($slots)->pluck('building')->filter()->firstWhere('code', $code);
}

it('sends the effects authored for the next level of each building', function (): void {
    $account = Account::factory()->create();
    app(GameBootstrapService::class)->handle($account);
    $farm = cityBuildingState($account, 'farm');
    $authored = app(GameDataCatalog::class)->buildingLevel('farm', $farm['level'] + 1)['effects'];

    expect($authored)->not->toBeEmpty()
        ->and($farm['next_level_effects'])->toBe($authored)
        ->and(array_keys($farm['next_level_effects'][0]))->toBe(['target', 'operation', 'value']);
});

it('follows the next level, not the current one', function (): void {
    // Own bundle: the shipped data may repeat a value across levels.
    $source = config('game.data_path').'/data';
    $path = sys_get_temp_dir().'/castleroyale-effects-'.bin2hex(random_bytes(6));
    mkdir($path.'/data', 0700, true);
    foreach (glob($source.'/*.json') ?: [] as $file) {
        copy($file, $path.'/data/'.basename($file));
    }
    $buildings = json_decode((string) file_get_contents($path.'/data/buildings.json'), true, 512, JSON_THROW_ON_ERROR);
    foreach ($buildings as &$building) {
        foreach ($building['levels'] as &$level) {
            $level['effects'] = [['target' => 'production.food', 'operation' => 'add', 'value' => $level['level'] * 10]];
        }
        unset($level);
    }
    unset($building);
    file_put_contents($path.'/data/buildings.json', json_encode($buildings, JSON_THROW_ON_ERROR));
    config()->set('game.data_path', $path);

    try {
        $account = Account::factory()->create();
        app(GameBootstrapService::class)->handle($account);
        $farm = cityBuildingState($account, 'farm');

        expect($farm['next_level_effects'])
            ->toBe([['target' => 'production.food', 'operation' => 'add', 'value' => ($farm['level'] + 1) * 10]]);
    } finally {
        array_map(unlink(...), glob($path.'/data/*.json') ?: []);
        rmdir($path.'/data');
        rmdir($path);
    }
});

it('sends an empty list at max level', function (): void {
    $account = Account::factory()->create();
    $state = app(GameBootstrapService::class)->handle($account);
    CityBuilding::query()
        ->where('world_id', $state['world']['id'])
        ->where('city_id', $state['city']['id'])
        ->where('building_code', 'farm')
        ->update(['level' => app(GameDataCatalog::class)->building('farm')['max_level']]);

    expect(cityBuildingState($account, 'farm')['next_level_effects'])->toBe([]);
});
