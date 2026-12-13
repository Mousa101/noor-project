using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Noor.Api.IntegrationTests.Auth;
using Noor.Modules.Moderation.Domain;
using Noor.Modules.Moderation.Infrastructure;
using Shouldly;
using static Noor.Api.IntegrationTests.SyntheticShorts;

namespace Noor.Api.IntegrationTests;

/// <summary>Reporting a short (screen 22, ADR-044).</summary>
[Collection(ApiTestGroup.Name)]
public sealed class ReportsTests(ApiFactory factory)
{
    private const string Url = "/api/v1/reports";

    private readonly HttpClient _client = factory.CreateClient();

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static object Body(Guid target, string reason = ReportReasons.Other, string? details = null, string? linkUrl = null, int? positionSec = null, string targetType = "short") =>
        new { targetType, targetId = target, reason, details, linkUrl, positionSec };

    private async Task<(ReportCase Case, List<Report> Reports)> StoredAsync(Guid target)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ModerationDb>();
        var stored = await db.Cases.AsNoTracking().SingleAsync(c => c.TargetId == target, Ct);
        return (stored, await db.Reports.AsNoTracking().Where(r => r.CaseId == stored.Id).ToListAsync(Ct));
    }

    [Fact]
    public async Task Reports_on_one_short_share_a_case_and_a_second_report_replaces_the_first()
    {
        var one = await _client.RegisterAsync(AuthTestClient.NewEmail("reporter"));
        var two = await _client.RegisterAsync(AuthTestClient.NewEmail("reporter"));

        var first = await _client.PostJsonAsync(Url, Body(B1, ReportReasons.QuranTextError, "  at 0:24 ", "https://example.org/page", 24), one.AccessToken);
        first.StatusCode.ShouldBe(HttpStatusCode.OK, await first.Content.ReadAsStringAsync(Ct));
        var again = await _client.PostJsonAsync(Url, Body(B1, ReportReasons.Other, "changed"), one.AccessToken);
        (await again.JsonAsync()).GetProperty("id").GetGuid().ShouldBe((await first.JsonAsync()).GetProperty("id").GetGuid());
        (await _client.PostJsonAsync(Url, Body(B1, ReportReasons.Inappropriate), two.AccessToken)).StatusCode.ShouldBe(HttpStatusCode.OK);

        var (stored, reports) = await StoredAsync(B1);
        stored.ReporterCount.ShouldBe(2);
        stored.HighestPriority.ShouldBe(ReportPriority.High);
        reports.Count.ShouldBe(2);
        reports.Single(r => r.ReporterUserId == one.UserId).Details.ShouldBe("changed");
    }

    [Fact]
    public async Task Simultaneous_first_reports_end_in_one_case()
    {
        var users = new List<MobileSession>();
        for (var i = 0; i < 4; i++)
        {
            users.Add(await _client.RegisterAsync(AuthTestClient.NewEmail("parallel")));
        }

        var responses = await Task.WhenAll(users.Select(u => _client.PostJsonAsync(Url, Body(A3), u.AccessToken)));

        responses.ShouldAllBe(r => r.StatusCode == HttpStatusCode.OK);
        var (stored, reports) = await StoredAsync(A3);
        stored.ReporterCount.ShouldBe(4);
        reports.Count.ShouldBe(4);
    }

    [Fact]
    public async Task Guests_cannot_report_and_unpublished_shorts_cannot_be_reported()
    {
        (await _client.PostJsonAsync(Url, Body(A1))).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        var me = await _client.RegisterAsync(AuthTestClient.NewEmail("reporter"));
        foreach (var target in new[] { Pending, Removed, Guid.NewGuid() })
        {
            var response = await _client.PostJsonAsync(Url, Body(target), me.AccessToken);
            response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
            (await response.ProblemCodeAsync()).ShouldBe("moderation.target_not_found");
        }
    }

    [Fact]
    public async Task Bad_reports_are_refused()
    {
        var me = await _client.RegisterAsync(AuthTestClient.NewEmail("reporter"));
        object[] bad =
        [
            Body(A1, "because"),
            Body(A1, details: new string('x', 401)),
            Body(A1, linkUrl: "javascript:alert(1)"),
            Body(A1, positionSec: -1),
            Body(A1, targetType: "user"),
        ];
        foreach (var body in bad)
        {
            var response = await _client.PostJsonAsync(Url, body, me.AccessToken);
            response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
            (await response.ProblemCodeAsync()).ShouldBe("validation.failed");
        }
    }
}
