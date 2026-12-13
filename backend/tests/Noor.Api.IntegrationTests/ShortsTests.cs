using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Noor.Api.IntegrationTests.Auth;
using Shouldly;
using static Noor.Api.IntegrationTests.SyntheticShorts;

namespace Noor.Api.IntegrationTests;

/// <summary>Shorts and Creators, the viewing side (ADR-041): published-only reads, signed media, follows.</summary>
[Collection(ApiTestGroup.Name)]
public sealed class ShortsTests(ApiFactory factory)
{
    private readonly HttpClient _client = factory.CreateClient();

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private async Task<JsonElement> GetJsonAsync(string path, HttpStatusCode expected = HttpStatusCode.OK, string? bearer = null)
    {
        var response = bearer is null
            ? await _client.GetAsync(new Uri(path, UriKind.Relative), Ct)
            : await _client.SendAuthorizedAsync(HttpMethod.Get, path, bearer);
        response.StatusCode.ShouldBe(expected, await response.Content.ReadAsStringAsync(Ct));
        return await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
    }

    private static List<Guid> Ids(JsonElement items) => items.EnumerateArray().Select(i => i.GetProperty("id").GetGuid()).ToList();

    [Fact]
    public async Task Picks_list_only_published_picked_shorts_with_their_creator()
    {
        var feed = await GetJsonAsync("/api/v1/shorts/feed?tab=picks");

        Ids(feed.GetProperty("items")).ShouldBe([B1, A2, A1]);
        feed.GetProperty("nextCursor").ValueKind.ShouldBe(JsonValueKind.Null);
        var first = feed.GetProperty("items")[0];
        first.GetProperty("creator").GetProperty("handle").GetString().ShouldBe("creator-b");
        first.GetProperty("creator").GetProperty("isFollowing").GetBoolean().ShouldBeFalse();
        first.GetProperty("posterUrl").GetString()!.ShouldStartWith("http://localhost/api/v1/media/s/");
        first.GetProperty("isTestData").GetBoolean().ShouldBeTrue();
    }

    [Theory]
    [InlineData("/api/v1/shorts/feed?tab=everything", HttpStatusCode.BadRequest, "validation.failed")]
    [InlineData("/api/v1/shorts/feed?tab=picks&cursor=garbage", HttpStatusCode.BadRequest, "validation.failed")]
    [InlineData("/api/v1/shorts/feed?tab=following", HttpStatusCode.Unauthorized, "shorts.following_requires_sign_in")]
    public async Task Bad_feed_requests_are_refused_with_a_stable_code(string path, HttpStatusCode status, string code)
    {
        var response = await _client.GetAsync(new Uri(path, UriKind.Relative), Ct);

        response.StatusCode.ShouldBe(status);
        if (status != HttpStatusCode.Unauthorized || response.Content.Headers.ContentLength > 0)
        {
            (await response.ProblemCodeAsync()).ShouldBe(code);
        }
    }

    [Fact]
    public async Task Unpublished_shorts_are_invisible_everywhere()
    {
        foreach (var hidden in new[] { Pending, Removed })
        {
            (await _client.GetAsync(new Uri($"/api/v1/shorts/{hidden}", UriKind.Relative), Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
            (await _client.GetAsync(new Uri($"/api/v1/shorts/{hidden}/playback", UriKind.Relative), Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
            (await _client.GetAsync(new Uri($"/api/v1/shorts/{hidden}/related", UriKind.Relative), Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        }

        Ids((await GetJsonAsync($"/api/v1/creators/{CreatorA}/shorts")).GetProperty("items")).ShouldBe([A3, A2, A1]);
        var series = await GetJsonAsync($"/api/v1/series/{FeaturedSeries}");
        Ids(series.GetProperty("shorts")).ShouldBe([A2, A1]);
        series.GetProperty("series").GetProperty("shortCount").GetInt32().ShouldBe(2);
        series.GetProperty("series").GetProperty("durationMs").GetInt32().ShouldBe(20_000);
        var topics = (await GetJsonAsync("/api/v1/shorts/topics")).EnumerateArray().ToDictionary(t => t.GetProperty("code").GetString()!, t => t.GetProperty("count").GetInt32());
        topics["tranquility"].ShouldBe(1);
        topics["stories"].ShouldBe(2);
        Ids(await GetJsonAsync($"/api/v1/shorts/{A1}/related")).ShouldNotContain(Pending);
    }

    [Fact]
    public async Task Playback_links_serve_the_playlist_and_its_segments_until_tampered_with()
    {
        var playback = await GetJsonAsync($"/api/v1/shorts/{A1}/playback");
        var hls = new Uri(playback.GetProperty("hlsUrl").GetString()!);
        playback.GetProperty("expiresAt").GetDateTimeOffset().ShouldBeLessThanOrEqualTo(DateTimeOffset.UtcNow.AddMinutes(10).AddSeconds(5));

        var master = await _client.GetAsync(new Uri(hls.PathAndQuery, UriKind.Relative), Ct);
        master.StatusCode.ShouldBe(HttpStatusCode.OK);
        master.Content.Headers.ContentType!.MediaType.ShouldBe("application/vnd.apple.mpegurl");

        // Segments sit next to the playlist and share its token (relative URLs in HLS).
        var segmentPath = hls.AbsolutePath.Replace("master.m3u8", "seg_000.ts", StringComparison.Ordinal);
        var segment = await _client.GetAsync(new Uri(segmentPath, UriKind.Relative), Ct);
        segment.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await segment.Content.ReadAsStringAsync(Ct)).ShouldBe(SegmentBytes);

        // Another short's folder, a changed signature, or an expired link: nothing.
        var otherShort = hls.AbsolutePath.Replace(A1.ToString(), B1.ToString(), StringComparison.Ordinal);
        (await _client.GetAsync(new Uri(otherShort, UriKind.Relative), Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        var parts = hls.AbsolutePath.Split('/');
        parts[6] = "AAAA" + parts[6][4..];
        (await _client.GetAsync(new Uri(string.Join('/', parts), UriKind.Relative), Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        var expired = hls.AbsolutePath.Split('/');
        expired[5] = "1000";
        (await _client.GetAsync(new Uri(string.Join('/', expired), UriKind.Relative), Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Following_a_creator_fills_the_following_feed_and_counts_once()
    {
        var me = await _client.RegisterAsync(AuthTestClient.NewEmail("follower"));
        var before = (await GetJsonAsync($"/api/v1/creators/{CreatorB}")).GetProperty("followerCount").GetInt32();

        Ids((await GetJsonAsync("/api/v1/shorts/feed?tab=following", bearer: me.AccessToken)).GetProperty("items")).ShouldBeEmpty();

        var follow = await _client.SendAuthorizedAsync(HttpMethod.Post, $"/api/v1/creators/{CreatorB}/follow", me.AccessToken);
        follow.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await follow.JsonAsync()).GetProperty("followerCount").GetInt32().ShouldBe(before + 1);
        (await _client.SendAuthorizedAsync(HttpMethod.Post, $"/api/v1/creators/{CreatorB}/follow", me.AccessToken)).StatusCode.ShouldBe(HttpStatusCode.OK);

        var profile = await GetJsonAsync($"/api/v1/creators/{CreatorB}", bearer: me.AccessToken);
        profile.GetProperty("followerCount").GetInt32().ShouldBe(before + 1);
        profile.GetProperty("isFollowing").GetBoolean().ShouldBeTrue();
        Ids((await GetJsonAsync("/api/v1/shorts/feed?tab=following", bearer: me.AccessToken)).GetProperty("items")).ShouldBe([B1, B2]);
        var following = await GetJsonAsync("/api/v1/me/following", bearer: me.AccessToken);
        following.EnumerateArray().Single().GetProperty("handle").GetString().ShouldBe("creator-b");

        var bell = await _client.SendAsync(new HttpRequestMessage(HttpMethod.Put, $"/api/v1/creators/{CreatorB}/notifications")
        {
            Content = JsonContent.Create(new { notifyOnPublish = true }),
            Headers = { Authorization = new("Bearer", me.AccessToken) },
        }, Ct);
        (await bell.JsonAsync()).GetProperty("notifyOnPublish").GetBoolean().ShouldBeTrue();

        var unfollow = await _client.SendAuthorizedAsync(HttpMethod.Delete, $"/api/v1/creators/{CreatorB}/follow", me.AccessToken);
        (await unfollow.JsonAsync()).GetProperty("isFollowing").GetBoolean().ShouldBeFalse();
        (await GetJsonAsync($"/api/v1/creators/{CreatorB}")).GetProperty("followerCount").GetInt32().ShouldBe(before);
    }

    [Fact]
    public async Task Following_needs_an_account_and_a_real_creator()
    {
        (await _client.PostAsync(new Uri($"/api/v1/creators/{CreatorA}/follow", UriKind.Relative), null, Ct)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        var me = await _client.RegisterAsync(AuthTestClient.NewEmail("nobody"));
        var unknown = await _client.SendAuthorizedAsync(HttpMethod.Post, $"/api/v1/creators/{Guid.NewGuid()}/follow", me.AccessToken);
        unknown.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await unknown.ProblemCodeAsync()).ShouldBe("creators.not_found");
        var self = await _client.SendAuthorizedAsync(HttpMethod.Post, $"/api/v1/creators/{me.UserId}/follow", me.AccessToken);
        self.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await self.ProblemCodeAsync()).ShouldBe("creators.follow_self");
    }

    [Fact]
    public async Task A_creators_shorts_sort_filter_and_search()
    {
        Ids((await GetJsonAsync($"/api/v1/creators/{CreatorA}/shorts?sort=popular")).GetProperty("items")).ShouldBe([A2, A1, A3]);
        Ids((await GetJsonAsync($"/api/v1/creators/{CreatorA}/shorts?fromVerse=6222&toVerse=6225")).GetProperty("items")).ShouldBe([A3]);
        Ids((await GetJsonAsync($"/api/v1/creators/{CreatorA}/shorts?q=بحث")).GetProperty("items")).ShouldBe([A3]);
        (await _client.GetAsync(new Uri($"/api/v1/creators/{CreatorA}/shorts?fromVerse=9&toVerse=3", UriKind.Relative), Ct)).StatusCode.ShouldBe(HttpStatusCode.BadRequest);

        var profile = await GetJsonAsync($"/api/v1/creators/{CreatorA}");
        profile.GetProperty("shortCount").GetInt32().ShouldBe(3);
        profile.GetProperty("seriesCount").GetInt32().ShouldBe(1);
        profile.GetProperty("isVerified").GetBoolean().ShouldBeTrue();
    }

    [Fact]
    public async Task A_creators_verse_ranges_count_only_published_shorts()
    {
        var ranges = (await GetJsonAsync($"/api/v1/creators/{CreatorA}/shorts/verses")).EnumerateArray().ToList();
        ranges.Sum(r => r.GetProperty("count").GetInt32()).ShouldBe(3);
        ranges.ShouldContain(r => r.GetProperty("fromVerseId").GetInt32() == 6222 && r.GetProperty("toVerseId").GetInt32() == 6225);
        (await GetJsonAsync($"/api/v1/creators/{Guid.NewGuid()}/shorts/verses")).GetArrayLength().ShouldBe(0);
    }

    [Fact]
    public async Task Lookup_returns_the_published_ones_in_the_order_asked()
    {
        static string Url(params Guid[] ids) => "/api/v1/shorts/lookup?" + string.Join('&', ids.Select(i => $"ids={i}"));

        Ids(await GetJsonAsync(Url(B1, Removed, A1, Pending, Guid.NewGuid(), B1))).ShouldBe([B1, A1]);
        await GetJsonAsync("/api/v1/shorts/lookup", HttpStatusCode.BadRequest);
        await GetJsonAsync(Url([.. Enumerable.Range(0, 51).Select(_ => Guid.NewGuid())]), HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task A_view_counts_once_per_viewer_and_day()
    {
        var before = (await GetJsonAsync($"/api/v1/shorts/{B2}")).GetProperty("viewCount").GetInt64();
        for (var i = 0; i < 3; i++)
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/shorts/{B2}/views");
            request.Headers.Add("X-Install-Id", "install-under-test");
            (await _client.SendAsync(request, Ct)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        }

        (await GetJsonAsync($"/api/v1/shorts/{B2}")).GetProperty("viewCount").GetInt64().ShouldBe(before + 1);
        (await _client.PostAsync(new Uri($"/api/v1/shorts/{Pending}/views", UriKind.Relative), null, Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }
}
