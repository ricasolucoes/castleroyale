<?php

declare(strict_types=1);

use Game\Alliance\Infrastructure\Alliance;
use Game\Alliance\Infrastructure\AllianceMember;
use Game\City\Infrastructure\City;
use Game\City\Infrastructure\CityBuilding;
use Game\Economy\Infrastructure\EconomyLedger;
use Game\Identity\Domain\Account;
use Game\Identity\Domain\DeviceSession;
use Game\Player\Infrastructure\Player;
use Game\Shared\Application\Error\ErrorCode;
use Illuminate\Support\Facades\DB;

/** @return array{token: string, refresh: string, world: string, player: string} */
function enterAsGuest(string $name): array
{
    app('auth')->forgetGuards();

    $guest = test()->withHeader('Idempotency-Key', 'guest-'.$name)
        ->withHeader('X-Device-Id', 'device-'.$name)
        ->postJson('/api/v1/auth/guest')
        ->assertStatus(201);
    $token = (string) $guest->json('data.access_token');

    $bootstrap = test()->withToken($token)
        ->withHeader('Idempotency-Key', 'bootstrap-'.$name)
        ->postJson('/api/v1/game/bootstrap')
        ->assertStatus(201);

    return [
        'token' => $token,
        'refresh' => (string) $guest->json('data.refresh_token'),
        'world' => (string) $bootstrap->json('data.world.id'),
        'player' => (string) $bootstrap->json('data.player.id'),
    ];
}

function deleteAccount(string $token, string $key = 'delete-1'): Illuminate\Testing\TestResponse
{
    app('auth')->forgetGuards();

    return test()->withToken($token)
        ->withHeader('Idempotency-Key', $key)
        ->deleteJson('/api/v1/auth/account');
}

function foundAlliance(string $token, string $name, string $tag): void
{
    app('auth')->forgetGuards();

    test()->withToken($token)
        ->withHeader('Idempotency-Key', 'alliance-'.$tag)
        ->postJson('/api/v1/game/alliance', ['name' => $name, 'tag' => $tag])
        ->assertSuccessful();
}

/** There is no join endpoint yet, so a second member is written directly. */
function addMember(string $playerId, string $role = 'member'): void
{
    $alliance = Alliance::query()->firstOrFail();
    AllianceMember::create([
        'world_id' => $alliance->world_id,
        'alliance_id' => $alliance->getKey(),
        'player_id' => $playerId,
        'role' => $role,
    ]);
    $alliance->increment('member_count');
}

it('erases the account and everything it owns, and ends its sessions', function (): void {
    freezeClock('2026-08-27T18:00:00+00:00');
    $leaving = enterAsGuest('leaving');
    $staying = enterAsGuest('staying');
    app('auth')->forgetGuards();
    $this->withToken($leaving['token'])
        ->withHeader('Idempotency-Key', 'upgrade-farm')
        ->postJson('/api/v1/game/city/buildings/farm/upgrade')
        ->assertStatus(201);
    $leavingAccount = (string) Player::query()->findOrFail($leaving['player'])->account_id;

    expect(deleteAccount($leaving['token']))->toBeApiSuccess();

    expect(Account::query()->whereKey($leavingAccount)->exists())->toBeFalse()
        ->and(Player::query()->whereKey($leaving['player'])->exists())->toBeFalse()
        ->and(City::query()->where('player_id', $leaving['player'])->exists())->toBeFalse()
        ->and(City::query()->count())->toBe(1)
        ->and(CityBuilding::query()->count())->toBe(5)
        ->and(EconomyLedger::query()->whereNotIn('city_id', City::query()->select('id'))->exists())->toBeFalse()
        ->and(DeviceSession::query()->where('account_id', $leavingAccount)->exists())->toBeFalse()
        ->and(DB::table('personal_access_tokens')->where('tokenable_id', $leavingAccount)->exists())->toBeFalse()
        ->and(DB::table('idempotency_records')->where('actor_key', 'like', '%'.$leavingAccount)->exists())->toBeFalse()
        ->and(Player::query()->whereKey($staying['player'])->exists())->toBeTrue();

    app('auth')->forgetGuards();
    expect($this->withToken($leaving['token'])->getJson('/api/v1/game/city'))
        ->toBeApiError(ErrorCode::Unauthenticated);
    // The app treats this as the end of the session and goes back to the sign-in screen.
    expect($this->withHeader('Idempotency-Key', 'refresh-after')->postJson('/api/v1/auth/refresh', [
        'refresh_token' => $leaving['refresh'],
    ]))->toBeApiError(ErrorCode::TokenExpired);

    app('auth')->forgetGuards();
    $this->withToken($staying['token'])->getJson('/api/v1/game/city')->assertOk();
});

it('frees the email for a new account', function (): void {
    $account = Account::factory()->create(['email' => 'player@example.test', 'password' => 'password']);
    $token = (string) $this->withHeader('Idempotency-Key', 'login-1')
        ->postJson('/api/v1/auth/login', ['email' => 'player@example.test', 'password' => 'password'])
        ->json('data.access_token');

    expect(deleteAccount($token))->toBeApiSuccess();

    expect($account->fresh())->toBeNull()
        ->and(Account::query()->where('email', 'player@example.test')->exists())->toBeFalse();
    expect($this->withHeader('Idempotency-Key', 'login-2')
        ->postJson('/api/v1/auth/login', ['email' => 'player@example.test', 'password' => 'password']))
        ->toBeApiError(ErrorCode::InvalidCredentials);
});

it('hands the alliance to the oldest member instead of dissolving it', function (): void {
    $clock = freezeClock('2026-08-27T18:00:00+00:00');
    $leader = enterAsGuest('leader');
    foundAlliance($leader['token'], 'Guardiões da Aurora', 'AUR');
    $clock->advanceSeconds(60);
    $second = enterAsGuest('second');
    addMember($second['player']);
    $clock->advanceSeconds(60);
    $third = enterAsGuest('third');
    addMember($third['player']);

    expect(deleteAccount($leader['token']))->toBeApiSuccess();

    $alliance = Alliance::query()->firstOrFail();
    expect($alliance->leader_player_id)->toBe($second['player'])
        ->and($alliance->member_count)->toBe(2)
        ->and(AllianceMember::query()->count())->toBe(2)
        ->and(AllianceMember::query()->where('player_id', $second['player'])->value('role'))->toBe('leader')
        ->and(AllianceMember::query()->where('player_id', $third['player'])->value('role'))->toBe('member');
});

it('takes a member out without touching the leader, and removes an alliance left empty', function (): void {
    freezeClock('2026-08-27T18:00:00+00:00');
    $leader = enterAsGuest('leader');
    foundAlliance($leader['token'], 'Guardiões da Aurora', 'AUR');
    $member = enterAsGuest('member');
    addMember($member['player']);

    expect(deleteAccount($member['token'], 'delete-member'))->toBeApiSuccess();

    $alliance = Alliance::query()->firstOrFail();
    expect($alliance->leader_player_id)->toBe($leader['player'])
        ->and($alliance->member_count)->toBe(1)
        ->and(AllianceMember::query()->count())->toBe(1);

    expect(deleteAccount($leader['token'], 'delete-leader'))->toBeApiSuccess();

    expect(Alliance::query()->count())->toBe(0)
        ->and(AllianceMember::query()->count())->toBe(0);
});

it('requires a signed in account and an idempotency key', function (): void {
    expect($this->withHeader('Idempotency-Key', 'anonymous')->deleteJson('/api/v1/auth/account'))
        ->toBeApiError(ErrorCode::Unauthenticated);

    $guest = enterAsGuest('guest');
    app('auth')->forgetGuards();
    $this->withToken($guest['token'])
        ->withHeader('Idempotency-Key', '')
        ->deleteJson('/api/v1/auth/account')
        ->assertJsonPath('error.code', 'IDEMPOTENCY_KEY_REQUIRED');

    expect(Player::query()->whereKey($guest['player'])->exists())->toBeTrue();
});
