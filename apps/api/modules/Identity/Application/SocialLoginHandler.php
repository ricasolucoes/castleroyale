<?php

declare(strict_types=1);

namespace Game\Identity\Application;

use DateInterval;
use Game\Identity\Domain\Account;
use Game\Identity\Domain\SocialIdentityVerifier;
use Game\Shared\Application\Error\ErrorCode;
use Game\Shared\Application\Error\GameException;
use Game\Shared\Domain\Time\Clock;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

final readonly class SocialLoginHandler
{
    public function __construct(private Clock $clock, private SocialIdentityVerifier $verifier, private TokenIssuer $tokens) {}

    /**
     * @param array{device_id?: string, device_name?: string, platform?: string, ip?: string} $device
     * @return array{access_token: string, refresh_token: string}
     */
    public function handle(string $provider, string $identityToken, array $device = []): array
    {
        $identity = $this->resolveIdentity($provider, $identityToken);

        return DB::transaction(function () use ($provider, $identity, $device): array {
            $account = Account::updateOrCreate(
                ['provider' => $provider, 'provider_id' => $identity['provider_id']],
                [
                    'email' => $identity['email'],
                    'shield_expires_at' => $this->clock->now()->add(new DateInterval('P7D')),
                    'is_guest' => false,
                ],
            );

            return $this->tokens->issue($account, $device);
        });
    }

    /**
     * Identidade só sai de token verificado. Sem client ids o provedor está
     * desligado; falha na verificação é recusa. O caminho sem verificação
     * existe para o app de desenvolvimento e exige ambiente local ou testing
     * e a chave game.auth.social_unverified_fallback ligada.
     *
     * @return array{provider_id: string, email: string|null}
     */
    private function resolveIdentity(string $provider, string $identityToken): array
    {
        $settings = config('services.'.$provider);
        $clientIds = is_array($settings) ? ($settings['client_ids'] ?? []) : [];

        if (! is_array($clientIds) || $clientIds === []) {
            if ($this->unverifiedFallbackAllowed()) {
                return $this->resolveFallbackIdentity($provider, $identityToken);
            }

            throw GameException::of(ErrorCode::FeatureDisabled, 'Provider not configured.');
        }

        try {
            return $this->verifier->verify($provider, $identityToken);
        } catch (Throwable $exception) {
            if ($this->unverifiedFallbackAllowed()) {
                return $this->resolveFallbackIdentity($provider, $identityToken);
            }

            // O token não vai para o log: é credencial do jogador.
            Log::warning('Social login rejected: identity token verification failed.', [
                'provider' => $provider,
                'exception' => $exception::class,
                'reason' => $exception->getMessage(),
            ]);

            throw new GameException(ErrorCode::InvalidCredentials, 'The social identity token is invalid.', [], $exception);
        }
    }

    private function unverifiedFallbackAllowed(): bool
    {
        return app()->environment(['local', 'testing'])
            && config('game.auth.social_unverified_fallback') === true;
    }

    /**
     * @return array{provider_id: string, email: string|null}
     */
    private function resolveFallbackIdentity(string $provider, string $identityToken): array
    {
        $parts = explode('.', $identityToken);
        if (count($parts) === 3) {
            $claimsJson = base64_decode(strtr($parts[1], '-_', '+/'), true);
            if (is_string($claimsJson)) {
                $decoded = json_decode($claimsJson, true);
                if (is_array($decoded) && isset($decoded['sub'])) {
                    return [
                        'provider_id' => (string) $decoded['sub'],
                        'email' => isset($decoded['email']) && is_string($decoded['email']) ? $decoded['email'] : null,
                    ];
                }
            }
        }

        $isEmail = filter_var($identityToken, FILTER_VALIDATE_EMAIL) !== false;
        $email = $isEmail ? $identityToken : null;
        $providerId = $email !== null
            ? hash('sha256', $provider.':'.strtolower($email))
            : (strlen($identityToken) > 0 ? hash('sha256', $provider.':'.$identityToken) : hash('sha256', $provider.':'.bin2hex(random_bytes(16))));

        return [
            'provider_id' => substr($providerId, 0, 32),
            'email' => $email ?? ($provider === 'google' ? 'player.google@ricasolucoes.com.br' : 'player.apple@ricasolucoes.com.br'),
        ];
    }
}
