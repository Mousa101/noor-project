using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;
using Noor.Modules.Identity.Infrastructure.Persistence;
using Shouldly;

namespace Noor.Api.IntegrationTests.Auth;

internal sealed record MobileSession(string AccessToken, string RefreshToken, Guid UserId);

/// <summary>Helpers for the auth integration tests.</summary>
internal static class AuthTestClient
{
    public const string Password = "correct-horse-battery";

    public static string NewEmail(string prefix = "user") => $"{prefix}-{Guid.NewGuid():N}@noor.test";

    public static async Task<HttpResponseMessage> PostJsonAsync(this HttpClient client, string url, object body, string? bearer = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, url) { Content = JsonContent.Create(body) };
        if (bearer is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer);
        }

        return await client.SendAsync(request, TestContext.Current.CancellationToken);
    }

    public static async Task<HttpResponseMessage> SendAuthorizedAsync(this HttpClient client, HttpMethod method, string url, string bearer)
    {
        using var request = new HttpRequestMessage(method, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer);
        return await client.SendAsync(request, TestContext.Current.CancellationToken);
    }

    public static async Task<JsonElement> JsonAsync(this HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);

    public static async Task<string?> ProblemCodeAsync(this HttpResponseMessage response) =>
        (await response.JsonAsync()).TryGetProperty("code", out var code) ? code.GetString() : null;

    public static async Task<MobileSession> RegisterAsync(this HttpClient client, string email, string password = Password)
    {
        var response = await client.PostJsonAsync("/api/v1/auth/register", new { email, password, displayName = "Test User" });
        response.StatusCode.ShouldBe(System.Net.HttpStatusCode.Created, await response.Content.ReadAsStringAsync());
        return await SessionAsync(response);
    }

    public static async Task<MobileSession> SessionAsync(HttpResponseMessage response)
    {
        var json = await response.JsonAsync();
        return new MobileSession(
            json.GetProperty("accessToken").GetString()!,
            json.GetProperty("refreshToken").GetString()!,
            json.GetProperty("user").GetProperty("id").GetGuid());
    }

    /// <summary>Registers an account and grants it an admin role directly (the admin UI for roles is Phase 6).</summary>
    public static async Task<string> CreateAdminAsync(this ApiFactory factory, HttpClient client, string role)
    {
        var email = NewEmail("admin");
        await client.RegisterAsync(email);

        await using var scope = factory.Services.CreateAsyncScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<NoorUser>>();
        var user = await users.FindByEmailAsync(email);
        (await users.AddToRoleAsync(user!, role)).Succeeded.ShouldBeTrue();
        return email;
    }
}
