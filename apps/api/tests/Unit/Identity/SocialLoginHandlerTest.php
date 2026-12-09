<?php

declare(strict_types=1);

namespace Tests\Unit\Identity;

use Game\Identity\Application\SocialLoginHandler;
use Game\Identity\Application\TokenIssuer;
use Game\Identity\Domain\SocialIdentityVerifier;
use Game\Shared\Application\Error\ErrorCode;
use Game\Shared\Application\Error\GameException;
use Game\Shared\Domain\Time\FrozenClock;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Mockery;
use RuntimeException;
use Tests\TestCase;
use Throwable;

/**
 * Os três caminhos do login social, sem banco: o DB::transaction é falso e só
 * prova se o handler chegou a gravar a conta.
 */
final class SocialLoginHandlerTest extends TestCase
{
    private const TOKEN = 'player@example.test';

    /** @var object{calls: int} */
    private object $verifier;

    protected function setUp(): void
    {
        parent::setUp();

        Log::spy();
    }

    public function test_provider_without_client_ids_is_disabled_even_with_the_fallback_flag(): void
    {
        $this->app['env'] = 'production';
        config([
            'services.google.client_ids' => [],
            'game.auth.social_unverified_fallback' => true,
        ]);
        DB::shouldReceive('transaction')->never();

        $error = $this->attempt($this->handler(throwing: null));

        $this->assertSame(ErrorCode::FeatureDisabled, $error->errorCode);
        $this->assertSame(0, $this->verifier->calls);
    }

    public function test_verification_failure_is_rejected_as_invalid_credentials_and_logged(): void
    {
        $this->app['env'] = 'production';
        config([
            'services.google.client_ids' => ['google-client'],
            'game.auth.social_unverified_fallback' => true,
        ]);
        DB::shouldReceive('transaction')->never();
        $cause = new RuntimeException('jwks unreachable');

        $error = $this->attempt($this->handler(throwing: $cause));

        $this->assertSame(ErrorCode::InvalidCredentials, $error->errorCode);
        $this->assertSame($cause, $error->getPrevious());
        $this->assertSame(1, $this->verifier->calls);
        Log::shouldHaveReceived('warning')->once()->with(
            'Social login rejected: identity token verification failed.',
            Mockery::on(fn (array $context): bool => $context['provider'] === 'google'
                && $context['exception'] === RuntimeException::class
                && ! in_array(self::TOKEN, $context, true)),
        );
    }

    public function test_rejected_token_from_the_verifier_stays_invalid_credentials(): void
    {
        $this->app['env'] = 'testing';
        config([
            'services.apple.client_ids' => ['apple-client'],
            'game.auth.social_unverified_fallback' => false,
        ]);
        DB::shouldReceive('transaction')->never();

        $error = $this->attempt(
            $this->handler(throwing: GameException::of(ErrorCode::InvalidCredentials, 'bad signature')),
            provider: 'apple',
        );

        $this->assertSame(ErrorCode::InvalidCredentials, $error->errorCode);
    }

    public function test_fallback_stays_off_in_testing_without_the_explicit_flag(): void
    {
        $this->app['env'] = 'testing';
        config([
            'services.google.client_ids' => [],
            'game.auth.social_unverified_fallback' => false,
        ]);
        DB::shouldReceive('transaction')->never();

        $error = $this->attempt($this->handler(throwing: null));

        $this->assertSame(ErrorCode::FeatureDisabled, $error->errorCode);
    }

    public function test_fallback_accepts_the_token_in_testing_with_the_flag_and_no_client_ids(): void
    {
        $this->app['env'] = 'testing';
        config([
            'services.google.client_ids' => [],
            'game.auth.social_unverified_fallback' => true,
        ]);
        DB::shouldReceive('transaction')->once()->andReturn(['access_token' => 'a', 'refresh_token' => 'r']);

        $tokens = $this->handler(throwing: null)->handle('google', self::TOKEN);

        $this->assertSame(['access_token' => 'a', 'refresh_token' => 'r'], $tokens);
        $this->assertSame(0, $this->verifier->calls);
    }

    public function test_fallback_covers_a_failed_verification_in_local_with_the_flag(): void
    {
        $this->app['env'] = 'local';
        config([
            'services.google.client_ids' => ['google-client'],
            'game.auth.social_unverified_fallback' => true,
        ]);
        DB::shouldReceive('transaction')->once()->andReturn(['access_token' => 'a', 'refresh_token' => 'r']);

        $tokens = $this->handler(throwing: new RuntimeException('fake token'))->handle('google', self::TOKEN);

        $this->assertSame('a', $tokens['access_token']);
        $this->assertSame(1, $this->verifier->calls);
        Log::shouldNotHaveReceived('warning');
    }

    private function handler(?Throwable $throwing): SocialLoginHandler
    {
        $this->verifier = new class($throwing) implements SocialIdentityVerifier
        {
            public int $calls = 0;

            public function __construct(private readonly ?Throwable $throwing) {}

            public function verify(string $provider, string $identityToken): array
            {
                $this->calls++;
                if ($this->throwing !== null) {
                    throw $this->throwing;
                }

                return ['provider_id' => 'verified-subject', 'email' => null];
            }
        };

        $clock = FrozenClock::at('2026-01-01T00:00:00+00:00');

        return new SocialLoginHandler($clock, $this->verifier, new TokenIssuer($clock));
    }

    private function attempt(SocialLoginHandler $handler, string $provider = 'google'): GameException
    {
        try {
            $handler->handle($provider, self::TOKEN);
        } catch (GameException $error) {
            return $error;
        }

        $this->fail('The social login was accepted.');
    }
}
