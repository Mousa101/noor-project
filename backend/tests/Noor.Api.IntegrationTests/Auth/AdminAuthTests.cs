using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;
using Noor.BuildingBlocks.Infrastructure.Startup;
using Noor.Modules.Identity.Contracts;
using Noor.Modules.Identity.Domain.Roles;
using Noor.Modules.Identity.Infrastructure.Persistence;
using OtpNet;
using Shouldly;

namespace Noor.Api.IntegrationTests.Auth;

/// <summary>Admin two-step sign-in with mandatory TOTP MFA, cookie refresh and permissions (ADR-018).</summary>
[Collection(ApiTestGroup.Name)]
public sealed class AdminAuthTests(ApiFactory factory)
{
    private const string CsrfHeader = "X-Noor-Admin";
    private const string RefreshCookie = "noor_admin_rt";

    private readonly HttpClient _client = factory.CreateClient(new() { HandleCookies = false });

    [Fact]
    public async Task Non_admin_cannot_start_an_admin_sign_in()
    {
        var email = AuthTestClient.NewEmail();
        await _client.RegisterAsync(email);

        var response = await _client.PostJsonAsync("/api/admin/v1/auth/login", new { email, password = AuthTestClient.Password });

        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await response.ProblemCodeAsync()).ShouldBe("auth.invalid_credentials");
    }

    [Fact]
    public async Task First_admin_sign_in_requires_authenticator_enrolment_then_issues_a_session()
    {
        var email = await factory.CreateAdminAsync(_client, AdminRoles.ContentModerator);

        var session = await SignInWithMfaAsync(email);

        session.Access.ShouldNotBeNullOrEmpty();
        session.RefreshCookie.ShouldNotBeNullOrEmpty();
        var me = await _client.SendAuthorizedAsync(HttpMethod.Get, "/api/admin/v1/auth/me", session.Access);
        me.StatusCode.ShouldBe(HttpStatusCode.OK);
        var profile = await me.JsonAsync();
        Strings(profile, "roles").ShouldBe([AdminRoles.ContentModerator]);
        Strings(profile, "permissions").ShouldContain(Permissions.ShortsReview);
        Strings(profile, "permissions").ShouldNotContain(Permissions.RolesAssign);
    }

    [Fact]
    public async Task Second_sign_in_goes_straight_to_code_verification_and_rejects_wrong_codes()
    {
        var email = await factory.CreateAdminAsync(_client, AdminRoles.AudioManager);
        var first = await SignInWithMfaAsync(email);

        var login = await (await _client.PostJsonAsync("/api/admin/v1/auth/login", new { email, password = AuthTestClient.Password })).JsonAsync();
        login.GetProperty("stage").GetString().ShouldBe("verify");

        var wrong = await _client.PostJsonAsync("/api/admin/v1/auth/mfa/verify", new { mfaToken = login.GetProperty("mfaToken").GetString(), code = "000000" });
        wrong.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await wrong.ProblemCodeAsync()).ShouldBe("auth.invalid_mfa_code");

        var right = await _client.PostJsonAsync("/api/admin/v1/auth/mfa/verify", new { mfaToken = login.GetProperty("mfaToken").GetString(), code = Totp(first.SharedKey) });
        right.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Refresh_uses_the_cookie_and_requires_the_csrf_header()
    {
        var session = await SignInWithMfaAsync(await factory.CreateAdminAsync(_client, AdminRoles.UserManager));

        using var withoutHeader = new HttpRequestMessage(HttpMethod.Post, "/api/admin/v1/auth/refresh");
        withoutHeader.Headers.Add("Cookie", $"{RefreshCookie}={session.RefreshCookie}");
        (await _client.SendAsync(withoutHeader, TestContext.Current.CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        using var withHeader = new HttpRequestMessage(HttpMethod.Post, "/api/admin/v1/auth/refresh");
        withHeader.Headers.Add("Cookie", $"{RefreshCookie}={session.RefreshCookie}");
        withHeader.Headers.Add(CsrfHeader, "1");
        var refreshed = await _client.SendAsync(withHeader, TestContext.Current.CancellationToken);

        refreshed.StatusCode.ShouldBe(HttpStatusCode.OK);
        ReadRefreshCookie(refreshed).ShouldNotBe(session.RefreshCookie);
        (await refreshed.JsonAsync()).TryGetProperty("refreshToken", out _).ShouldBeFalse("admin refresh tokens never appear in the body");
    }

    [Fact]
    public async Task Admin_and_mobile_tokens_are_not_interchangeable()
    {
        var email = await factory.CreateAdminAsync(_client, AdminRoles.SuperAdmin);
        var admin = await SignInWithMfaAsync(email);
        var mobile = await AuthTestClient.SessionAsync(
            await _client.PostJsonAsync("/api/v1/auth/login", new { email, password = AuthTestClient.Password }));

        (await _client.SendAuthorizedAsync(HttpMethod.Get, "/api/admin/v1/auth/me", mobile.AccessToken)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await _client.SendAuthorizedAsync(HttpMethod.Post, "/api/v1/auth/logout", admin.Access)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Removing_an_admin_role_invalidates_the_admin_token_immediately()
    {
        var email = await factory.CreateAdminAsync(_client, AdminRoles.QuranContentManager);
        var session = await SignInWithMfaAsync(email);
        (await _client.SendAuthorizedAsync(HttpMethod.Get, "/api/admin/v1/auth/me", session.Access)).StatusCode.ShouldBe(HttpStatusCode.OK);

        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var users = scope.ServiceProvider.GetRequiredService<UserManager<NoorUser>>();
            var user = await users.FindByEmailAsync(email);
            (await users.RemoveFromRoleAsync(user!, AdminRoles.QuranContentManager)).Succeeded.ShouldBeTrue();
        }

        (await _client.SendAuthorizedAsync(HttpMethod.Get, "/api/admin/v1/auth/me", session.Access)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Bootstrap_grants_super_admin_to_the_configured_account_once()
    {
        await _client.RegisterAsync(ApiFactory.BootstrapAdminEmail);

        await using var scope = factory.Services.CreateAsyncScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<NoorUser>>();

        // Bootstrap only acts when no Super Admin exists. Other tests in this collection share the database
        // and may have created one, so start from that state explicitly (tests in a collection run serially).
        foreach (var existing in await users.GetUsersInRoleAsync(AdminRoles.SuperAdmin))
        {
            (await users.RemoveFromRoleAsync(existing, AdminRoles.SuperAdmin)).Succeeded.ShouldBeTrue();
        }

        foreach (var task in scope.ServiceProvider.GetServices<IStartupTask>().OrderBy(t => t.Order))
        {
            await task.ExecuteAsync(TestContext.Current.CancellationToken);
        }

        var user = await users.FindByEmailAsync(ApiFactory.BootstrapAdminEmail);
        (await users.IsInRoleAsync(user!, AdminRoles.SuperAdmin)).ShouldBeTrue();
    }

    private sealed record AdminSession(string Access, string RefreshCookie, string SharedKey);

    private async Task<AdminSession> SignInWithMfaAsync(string email)
    {
        var login = await _client.PostJsonAsync("/api/admin/v1/auth/login", new { email, password = AuthTestClient.Password });
        login.StatusCode.ShouldBe(HttpStatusCode.OK);
        var loginJson = await login.JsonAsync();
        loginJson.GetProperty("stage").GetString().ShouldBe("setup");
        var mfaToken = loginJson.GetProperty("mfaToken").GetString()!;

        var setup = await (await _client.PostJsonAsync("/api/admin/v1/auth/mfa/setup", new { mfaToken })).JsonAsync();
        var sharedKey = setup.GetProperty("sharedKey").GetString()!;
        setup.GetProperty("authenticatorUri").GetString().ShouldStartWith("otpauth://totp/");

        var verify = await _client.PostJsonAsync("/api/admin/v1/auth/mfa/verify", new { mfaToken, code = Totp(sharedKey) });
        verify.StatusCode.ShouldBe(HttpStatusCode.OK, await verify.Content.ReadAsStringAsync());

        return new AdminSession((await verify.JsonAsync()).GetProperty("accessToken").GetString()!, ReadRefreshCookie(verify), sharedKey);
    }

    private static string Totp(string sharedKey) =>
        new Totp(Base32Encoding.ToBytes(sharedKey.Replace(" ", string.Empty, StringComparison.Ordinal))).ComputeTotp();

    private static string ReadRefreshCookie(HttpResponseMessage response)
    {
        var header = response.Headers.GetValues("Set-Cookie").Single(c => c.StartsWith(RefreshCookie + "=", StringComparison.Ordinal));
        header.ShouldContain("httponly", Case.Insensitive);
        header.ShouldContain("samesite=strict", Case.Insensitive);
        header.ShouldContain("secure", Case.Insensitive);
        return header.Split(';')[0][(RefreshCookie.Length + 1)..];
    }

    private static string[] Strings(JsonElement element, string property) =>
        [.. element.GetProperty(property).EnumerateArray().Select(e => e.GetString()!)];
}
