namespace Noor.Modules.Tafsir.Application;

/// <summary>A book the app offers, imported or not (the app shows unavailable books as such).</summary>
public sealed record CatalogueBook(string Id, string NameArabic, string Author, int SortOrder);

/// <summary>
/// The seven books of ADR-038, in the product owner's order. Titles and authors are bibliographic data;
/// the commentary itself only ever comes from an imported package.
/// </summary>
public static class TafsirCatalog
{
    public static IReadOnlyList<CatalogueBook> Books { get; } =
    [
        new("tabari", "جامع البيان عن تأويل آي القرآن", "محمد بن جرير الطبري", 1),
        new("ibn-kathir", "تفسير القرآن العظيم", "إسماعيل بن عمر ابن كثير", 2),
        new("baghawi", "معالم التنزيل", "الحسين بن مسعود البغوي", 3),
        new("qurtubi", "الجامع لأحكام القرآن", "محمد بن أحمد القرطبي", 4),
        new("saadi", "تيسير الكريم الرحمن في تفسير كلام المنان", "عبد الرحمن بن ناصر السعدي", 5),
        new("shawkani", "فتح القدير", "محمد بن علي الشوكاني", 6),
        new("shinqiti", "أضواء البيان في إيضاح القرآن بالقرآن", "محمد الأمين الشنقيطي", 7),
    ];

    public static CatalogueBook? Find(string id) => Books.FirstOrDefault(b => b.Id == id);
}
