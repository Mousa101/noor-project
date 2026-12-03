using Noor.BuildingBlocks.Application.Messaging;
using Noor.Modules.Tafsir.Domain;
using Noor.SharedKernel.Results;

namespace Noor.Modules.Tafsir.Application;

/// <summary>Read side of the module, implemented by Infrastructure.</summary>
public interface ITafsirStore
{
    Task<IReadOnlyList<TafsirSource>> SourcesAsync(CancellationToken cancellationToken);

    Task<TafsirSource?> SourceAsync(string id, CancellationToken cancellationToken);

    /// <summary>The entry whose range contains the verse, if the book has one.</summary>
    Task<TafsirEntry?> EntryForVerseAsync(string sourceId, int verseId, CancellationToken cancellationToken);
}

public sealed record TafsirBookDto(string Id, string NameArabic, string Author, int SortOrder, bool Available, string? Attribution, string? PackageVersion);

public sealed record TafsirEntryDto(string SourceId, int VerseId, int FromVerseId, int ToVerseId, string Text, TafsirBookDto Book);

/// <summary><c>GET /api/v1/tafsir/sources</c>: the catalogue, each book marked available once imported.</summary>
public sealed record GetTafsirSourcesQuery : IQuery<IReadOnlyList<TafsirBookDto>>;

/// <summary><c>GET /api/v1/tafsir/{sourceId}/verses/{verseId}</c>: the commentary that covers one verse.</summary>
public sealed record GetTafsirForVerseQuery(string SourceId, int VerseId) : IQuery<TafsirEntryDto>;

internal static class TafsirMapping
{
    public static TafsirBookDto ToDto(CatalogueBook book, TafsirSource? imported) =>
        new(book.Id, book.NameArabic, book.Author, book.SortOrder, imported is not null, imported?.Attribution, imported?.PackageVersion);
}

internal sealed class GetTafsirSourcesHandler(ITafsirStore store) : IQueryHandler<GetTafsirSourcesQuery, IReadOnlyList<TafsirBookDto>>
{
    public async Task<Result<IReadOnlyList<TafsirBookDto>>> Handle(GetTafsirSourcesQuery request, CancellationToken cancellationToken)
    {
        var imported = (await store.SourcesAsync(cancellationToken)).ToDictionary(s => s.Id);
        return TafsirCatalog.Books.Select(b => TafsirMapping.ToDto(b, imported.GetValueOrDefault(b.Id))).ToList();
    }
}

internal sealed class GetTafsirForVerseHandler(ITafsirStore store) : IQueryHandler<GetTafsirForVerseQuery, TafsirEntryDto>
{
    public async Task<Result<TafsirEntryDto>> Handle(GetTafsirForVerseQuery request, CancellationToken cancellationToken)
    {
        if (request.VerseId is < 1 or > TafsirErrors.VerseCount)
        {
            return TafsirErrors.InvalidVerse;
        }

        var book = TafsirCatalog.Find(request.SourceId);
        if (book is null)
        {
            return TafsirErrors.UnknownSource;
        }

        var source = await store.SourceAsync(book.Id, cancellationToken);
        if (source is null)
        {
            return TafsirErrors.SourceUnavailable;
        }

        var entry = await store.EntryForVerseAsync(book.Id, request.VerseId, cancellationToken);
        if (entry is null)
        {
            return TafsirErrors.NoEntry;
        }

        return new TafsirEntryDto(book.Id, request.VerseId, entry.FromVerseId, entry.ToVerseId, entry.Text, TafsirMapping.ToDto(book, source));
    }
}
