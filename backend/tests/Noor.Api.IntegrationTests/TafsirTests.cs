using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Shouldly;

namespace Noor.Api.IntegrationTests;

/// <summary>Tafsir module (ADR-038): catalogue, verse lookup through ranges, and the unavailable states.</summary>
[Collection(ApiTestGroup.Name)]
public sealed class TafsirTests(ApiFactory factory)
{
    private readonly HttpClient _client = factory.CreateClient();

    private async Task<(HttpStatusCode Status, JsonElement Body)> GetAsync(string path)
    {
        var response = await _client.GetAsync(new Uri(path, UriKind.Relative), TestContext.Current.CancellationToken);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);
        return (response.StatusCode, body);
    }

    [Fact]
    public async Task Sources_list_the_seven_books_and_mark_the_imported_one_available()
    {
        var (status, body) = await GetAsync("/api/v1/tafsir/sources");

        status.ShouldBe(HttpStatusCode.OK);
        var books = body.EnumerateArray().ToList();
        books.Select(b => b.GetProperty("id").GetString()).ShouldBe(["tabari", "ibn-kathir", "baghawi", "qurtubi", "saadi", "shawkani", "shinqiti"]);
        books.Single(b => b.GetProperty("id").GetString() == SyntheticTafsir.BookId).GetProperty("available").GetBoolean().ShouldBeTrue();
        books.Single(b => b.GetProperty("id").GetString() == "tabari").GetProperty("available").GetBoolean().ShouldBeFalse();
    }

    [Fact]
    public async Task A_verse_inside_a_range_returns_the_whole_entry()
    {
        var (status, body) = await GetAsync($"/api/v1/tafsir/{SyntheticTafsir.BookId}/verses/3");

        status.ShouldBe(HttpStatusCode.OK);
        body.GetProperty("verseId").GetInt32().ShouldBe(3);
        body.GetProperty("fromVerseId").GetInt32().ShouldBe(2);
        body.GetProperty("toVerseId").GetInt32().ShouldBe(4);
        body.GetProperty("text").GetString().ShouldBe("synthetic range");
        body.GetProperty("book").GetProperty("attribution").GetString().ShouldBe("Synthetic attribution");
    }

    [Theory]
    [InlineData("saadi", 5, HttpStatusCode.NotFound, "tafsir.no_entry")]
    [InlineData("tabari", 1, HttpStatusCode.NotFound, "tafsir.source_unavailable")]
    [InlineData("unknown", 1, HttpStatusCode.NotFound, "tafsir.unknown_source")]
    [InlineData("saadi", 6237, HttpStatusCode.BadRequest, "validation.failed")]
    public async Task Missing_content_is_reported_with_a_stable_code(string source, int verse, HttpStatusCode expected, string code)
    {
        var (status, body) = await GetAsync($"/api/v1/tafsir/{source}/verses/{verse}");

        status.ShouldBe(expected);
        body.GetProperty("code").GetString().ShouldBe(code);
    }
}
