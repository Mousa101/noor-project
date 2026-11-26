using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Shouldly;

namespace Noor.Api.IntegrationTests;

/// <summary>Cross-cutting platform behaviour of the API host (P1-T1).</summary>
[Collection(ApiTestGroup.Name)]
public sealed class PlatformTests(ApiFactory factory)
{
    private const string CorrelationHeader = "X-Correlation-Id";
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task Liveness_probe_is_healthy()
    {
        var response = await _client.GetAsync(new Uri("/health/live", UriKind.Relative), TestContext.Current.CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Readiness_probe_is_healthy_when_no_database_is_configured()
    {
        var response = await _client.GetAsync(new Uri("/health/ready", UriKind.Relative), TestContext.Current.CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Response_echoes_a_valid_client_correlation_id()
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/health/live");
        request.Headers.Add(CorrelationHeader, "mobile-abc_123");

        var response = await _client.SendAsync(request, TestContext.Current.CancellationToken);

        response.Headers.GetValues(CorrelationHeader).ShouldHaveSingleItem().ShouldBe("mobile-abc_123");
    }

    [Fact]
    public async Task Malformed_correlation_id_is_replaced()
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/health/live");
        request.Headers.TryAddWithoutValidation(CorrelationHeader, "bad value\r\ninjected");

        var response = await _client.SendAsync(request, TestContext.Current.CancellationToken);

        var echoed = response.Headers.GetValues(CorrelationHeader).ShouldHaveSingleItem();
        echoed.ShouldNotContain(" ");
        echoed.Length.ShouldBe(32);
    }

    [Fact]
    public async Task Unknown_route_returns_problem_details()
    {
        var response = await _client.GetAsync(new Uri("/api/v1/does-not-exist", UriKind.Relative), TestContext.Current.CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        response.Content.Headers.ContentType?.MediaType.ShouldBe("application/problem+json");

        var problem = await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);
        problem.GetProperty("status").GetInt32().ShouldBe(404);
        problem.TryGetProperty("traceId", out _).ShouldBeTrue();
    }

    [Theory]
    [InlineData("mobile")]
    [InlineData("admin")]
    public async Task OpenApi_documents_are_published_outside_production(string document)
    {
        var response = await _client.GetAsync(new Uri($"/openapi/{document}.json", UriKind.Relative), TestContext.Current.CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);
        json.GetProperty("openapi").GetString().ShouldNotBeNullOrEmpty();
    }
}
