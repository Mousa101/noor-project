using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Shouldly;

namespace Noor.Api.IntegrationTests;

/// <summary>The recitation model download outside production (ADR-040): the one configured file, with ranges.</summary>
[Collection(ApiTestGroup.Name)]
public sealed class RecitationModelTests(ApiFactory factory)
{
    public const string FileName = "ggml-whisper-base-ar-quran-q8_0.bin";
    private static readonly byte[] Content = [.. Enumerable.Range(0, 4096).Select(i => (byte)(i % 251))];

    private readonly HttpClient _client = factory.CreateClient();

    /// <summary>A stand-in model file in a fresh temporary folder.</summary>
    public static string CreateModelFile()
    {
        var dir = Directory.CreateTempSubdirectory("noor-model-");
        var path = Path.Combine(dir.FullName, FileName);
        File.WriteAllBytes(path, Content);
        return path;
    }

    [Fact]
    public async Task The_configured_file_downloads_whole()
    {
        var response = await _client.GetAsync(new Uri($"/api/v1/recitation/models/{FileName}", UriKind.Relative), TestContext.Current.CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        response.Content.Headers.ContentType!.MediaType.ShouldBe("application/octet-stream");
        (await response.Content.ReadAsByteArrayAsync(TestContext.Current.CancellationToken)).ShouldBe(Content);
    }

    [Fact]
    public async Task An_interrupted_download_resumes_with_a_range()
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, new Uri($"/api/v1/recitation/models/{FileName}", UriKind.Relative));
        request.Headers.Range = new RangeHeaderValue(1000, null);

        var response = await _client.SendAsync(request, TestContext.Current.CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.PartialContent);
        (await response.Content.ReadAsByteArrayAsync(TestContext.Current.CancellationToken)).ShouldBe(Content[1000..]);
    }

    [Theory]
    [InlineData("other.bin")]
    [InlineData("..%2Fappsettings.json")]
    public async Task Nothing_else_is_served(string name)
    {
        var response = await _client.GetAsync(new Uri($"/api/v1/recitation/models/{name}", UriKind.Relative), TestContext.Current.CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);
        body.GetProperty("code").GetString().ShouldBe("recitation.model_not_found");
    }
}
