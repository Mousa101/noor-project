using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Noor.Modules.Identity.Contracts;
using Noor.Modules.Identity.Infrastructure.Persistence;
using Shouldly;

namespace Noor.Api.IntegrationTests.Auth;

/// <summary>Mobile registration, login and session lifecycle (AUTHENTICATION §3–4).</summary>
[Collection(ApiTestGroup.Name)]
public sealed class MobileAuthTests(ApiFactory factory)
{
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task Register_returns_a_session_and_stages_UserRegistered_in_the_outbox()
    {
        var email = AuthTestClient.NewEmail();

        var session = await _client.RegisterAsync(email);

        session.AccessToken.ShouldNotBeNullOrEmpty();
        session.RefreshToken.ShouldNotBeNullOrEmpty();

        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IdentityDb>();
        var messages = await db.OutboxMessages
            .Where(m => m.Type.StartsWith(typeof(UserRegistered).FullName!))
            .Select(m => m.Content)
            .ToListAsync(TestContext.Current.CancellationToken);
        messages.ShouldContain(content => content.Contains(session.UserId.ToString()));
    }

    [Fact]
    public async Task Register_rejects_a_duplicate_email()
    {
        var email = AuthTestClient.NewEmail();
        await _client.RegisterAsync(email);

        var response = await _client.PostJsonAsync("/api/v1/auth/register", new { email, password = AuthTestClient.Password, displayName = "Again" });

        response.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await response.ProblemCodeAsync()).ShouldBe("auth.email_taken");
    }

    [Fact]
    public async Task Register_validates_input()
    {
        var response = await _client.PostJsonAsync("/api/v1/auth/register", new { email = "not-an-email", password = "short", displayName = "" });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var errors = (await response.JsonAsync()).GetProperty("errors");
        errors.TryGetProperty("Email", out _).ShouldBeTrue();
        errors.TryGetProperty("Password", out _).ShouldBeTrue();
        errors.TryGetProperty("DisplayName", out _).ShouldBeTrue();
    }

    [Fact]
    public async Task Login_with_wrong_password_or_unknown_email_gives_the_same_error()
    {
        var email = AuthTestClient.NewEmail();
        await _client.RegisterAsync(email);

        var wrongPassword = await _client.PostJsonAsync("/api/v1/auth/login", new { email, password = "wrong-password-123" });
        var unknownEmail = await _client.PostJsonAsync("/api/v1/auth/login", new { email = AuthTestClient.NewEmail(), password = "wrong-password-123" });

        wrongPassword.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        unknownEmail.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await wrongPassword.ProblemCodeAsync()).ShouldBe("auth.invalid_credentials");
        (await unknownEmail.ProblemCodeAsync()).ShouldBe("auth.invalid_credentials");
    }

    [Fact]
    public async Task Login_locks_the_account_after_five_failures()
    {
        var email = AuthTestClient.NewEmail();
        await _client.RegisterAsync(email);

        for (var i = 0; i < 4; i++)
        {
            (await _client.PostJsonAsync("/api/v1/auth/login", new { email, password = "wrong-password-123" })).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        }

        var fifth = await _client.PostJsonAsync("/api/v1/auth/login", new { email, password = "wrong-password-123" });
        var correctWhileLocked = await _client.PostJsonAsync("/api/v1/auth/login", new { email, password = AuthTestClient.Password });

        fifth.StatusCode.ShouldBe(HttpStatusCode.TooManyRequests);
        (await correctWhileLocked.ProblemCodeAsync()).ShouldBe("auth.locked_out");
    }

    [Fact]
    public async Task Login_with_correct_password_starts_a_session()
    {
        var email = AuthTestClient.NewEmail();
        await _client.RegisterAsync(email);

        var response = await _client.PostJsonAsync("/api/v1/auth/login", new { email = email.ToUpperInvariant(), password = AuthTestClient.Password });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Refresh_rotates_the_token()
    {
        var session = await _client.RegisterAsync(AuthTestClient.NewEmail());

        var response = await _client.PostJsonAsync("/api/v1/auth/refresh", new { refreshToken = session.RefreshToken });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var rotated = await AuthTestClient.SessionAsync(response);
        rotated.RefreshToken.ShouldNotBe(session.RefreshToken);
        rotated.UserId.ShouldBe(session.UserId);
    }

    [Fact]
    public async Task Reusing_a_rotated_refresh_token_revokes_the_whole_session()
    {
        var session = await _client.RegisterAsync(AuthTestClient.NewEmail());
        var rotated = await AuthTestClient.SessionAsync(
            await _client.PostJsonAsync("/api/v1/auth/refresh", new { refreshToken = session.RefreshToken }));

        var replay = await _client.PostJsonAsync("/api/v1/auth/refresh", new { refreshToken = session.RefreshToken });
        var legitimateAfterReplay = await _client.PostJsonAsync("/api/v1/auth/refresh", new { refreshToken = rotated.RefreshToken });

        replay.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await replay.ProblemCodeAsync()).ShouldBe("auth.refresh_token_reused");
        legitimateAfterReplay.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Unknown_refresh_token_is_rejected()
    {
        var response = await _client.PostJsonAsync("/api/v1/auth/refresh", new { refreshToken = "not-a-real-token" });

        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await response.ProblemCodeAsync()).ShouldBe("auth.invalid_refresh_token");
    }

    [Fact]
    public async Task Logout_ends_the_current_session_only()
    {
        var email = AuthTestClient.NewEmail();
        var phone = await _client.RegisterAsync(email);
        var tablet = await AuthTestClient.SessionAsync(
            await _client.PostJsonAsync("/api/v1/auth/login", new { email, password = AuthTestClient.Password }));

        var logout = await _client.SendAuthorizedAsync(HttpMethod.Post, "/api/v1/auth/logout", phone.AccessToken);

        logout.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await _client.PostJsonAsync("/api/v1/auth/refresh", new { refreshToken = phone.RefreshToken })).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await _client.PostJsonAsync("/api/v1/auth/refresh", new { refreshToken = tablet.RefreshToken })).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Logout_all_ends_every_session()
    {
        var email = AuthTestClient.NewEmail();
        var phone = await _client.RegisterAsync(email);
        var tablet = await AuthTestClient.SessionAsync(
            await _client.PostJsonAsync("/api/v1/auth/login", new { email, password = AuthTestClient.Password }));

        (await _client.SendAuthorizedAsync(HttpMethod.Post, "/api/v1/auth/logout-all", phone.AccessToken)).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        (await _client.PostJsonAsync("/api/v1/auth/refresh", new { refreshToken = phone.RefreshToken })).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await _client.PostJsonAsync("/api/v1/auth/refresh", new { refreshToken = tablet.RefreshToken })).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Registered_endpoints_reject_guests_and_invalid_tokens()
    {
        (await _client.PostJsonAsync("/api/v1/auth/logout", new { })).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await _client.SendAuthorizedAsync(HttpMethod.Post, "/api/v1/auth/logout", "not.a.jwt")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Google_sign_in_reports_when_not_configured()
    {
        var response = await _client.PostJsonAsync("/api/v1/auth/external/google", new { idToken = "anything" });

        (await response.ProblemCodeAsync()).ShouldBe("auth.provider_not_configured");
    }
}
