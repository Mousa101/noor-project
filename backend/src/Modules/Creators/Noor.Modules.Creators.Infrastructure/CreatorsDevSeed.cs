using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Noor.BuildingBlocks.Infrastructure.Startup;
using Noor.Modules.Creators.Domain;

namespace Noor.Modules.Creators.Infrastructure;

/// <summary>Configuration section <c>DevSeed</c> (shared with the Shorts module).</summary>
public sealed class CreatorsDevSeedOptions
{
    public const string Section = "DevSeed";

    /// <summary>The <c>manifest.json</c> written by tools/shorts-dev-seed. Empty disables the import.</summary>
    public string? ShortsManifest { get; set; }
}

/// <summary>
/// Development only (ADR-041): imports the test creators of tools/shorts-dev-seed, flagged <c>IsTestData</c>.
/// Idempotent by id. Never runs in Production.
/// </summary>
internal sealed class CreatorsDevSeed(CreatorsDb db, IOptions<CreatorsDevSeedOptions> options, IHostEnvironment environment, TimeProvider clock) : IStartupTask
{
    public int Order => 110;

    public async Task ExecuteAsync(CancellationToken cancellationToken)
    {
        if (environment.IsProduction() || string.IsNullOrWhiteSpace(options.Value.ShortsManifest))
        {
            return;
        }

        var path = Path.GetFullPath(options.Value.ShortsManifest, environment.ContentRootPath);
        if (!File.Exists(path))
        {
            return;
        }

        await using var stream = File.OpenRead(path);
        var manifest = await JsonSerializer.DeserializeAsync<SeedManifest>(stream, JsonOptions, cancellationToken);
        var known = await db.Profiles.Select(p => p.UserId).ToListAsync(cancellationToken);
        foreach (var c in manifest?.Creators ?? [])
        {
            if (known.Contains(c.Id))
            {
                continue;
            }

            db.Profiles.Add(new CreatorProfile
            {
                UserId = c.Id,
                Handle = c.Handle,
                DisplayName = c.DisplayName,
                Headline = c.Headline,
                Bio = c.Bio,
                IsVerified = c.Verified,
                VerifiedAt = c.Verified ? clock.GetUtcNow() : null,
                IsTestData = true,
                CreatedAt = clock.GetUtcNow(),
            });
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private sealed record SeedManifest(List<SeedCreator>? Creators);

    private sealed record SeedCreator(Guid Id, string Handle, string DisplayName, string? Headline, string? Bio, bool Verified);
}
