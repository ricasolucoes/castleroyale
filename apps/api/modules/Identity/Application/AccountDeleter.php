<?php

declare(strict_types=1);

namespace Game\Identity\Application;

use Game\Alliance\Application\AllianceDeparture;
use Game\Identity\Domain\Account;
use Game\Player\Infrastructure\Player;
use Illuminate\Support\Facades\DB;

/**
 * Erases an account and everything that belongs to it.
 *
 * The foreign keys cascade from the account to its players, cities, economy
 * history, research, progression and device sessions. What no foreign key
 * reaches — access tokens and stored idempotency answers — is removed here.
 */
final readonly class AccountDeleter
{
    public function __construct(private AllianceDeparture $alliances) {}

    public function delete(string $accountId): void
    {
        DB::transaction(function () use ($accountId): void {
            $query = Account::query()->whereKey($accountId);
            $query->getQuery()->lockForUpdate();
            $account = $query->firstOrFail();

            // Across every world on purpose: the account leaves all of them.
            foreach (Player::query()->where('account_id', $accountId)->get() as $player) {
                $this->alliances->depart((string) $player->world_id, (string) $player->getKey());
            }

            DB::table('personal_access_tokens')
                ->where('tokenable_type', $account->getMorphClass())
                ->where('tokenable_id', $accountId)
                ->delete();
            DB::table('idempotency_records')
                ->where('actor_key', 'tokenable:'.$account->getMorphClass().':'.$accountId)
                ->delete();
            $account->delete();
        });
    }
}
