using Microsoft.EntityFrameworkCore;
using Noor.Modules.Tafsir.Application;
using Noor.Modules.Tafsir.Domain;

namespace Noor.Modules.Tafsir.Infrastructure;

internal sealed class TafsirStore(TafsirDb db) : ITafsirStore
{
    public async Task<IReadOnlyList<TafsirSource>> SourcesAsync(CancellationToken cancellationToken) =>
        await db.Sources.AsNoTracking().ToListAsync(cancellationToken);

    public Task<TafsirSource?> SourceAsync(string id, CancellationToken cancellationToken) =>
        db.Sources.AsNoTracking().FirstOrDefaultAsync(s => s.Id == id, cancellationToken);

    public async Task<TafsirEntry?> EntryForVerseAsync(string sourceId, int verseId, CancellationToken cancellationToken)
    {
        var entry = await db.Entries.AsNoTracking()
            .Where(e => e.SourceId == sourceId && e.FromVerseId <= verseId)
            .OrderByDescending(e => e.FromVerseId)
            .FirstOrDefaultAsync(cancellationToken);
        return entry is not null && entry.ToVerseId >= verseId ? entry : null;
    }
}
