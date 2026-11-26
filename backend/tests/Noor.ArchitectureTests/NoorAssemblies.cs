using System.Reflection;
using System.Text.RegularExpressions;

namespace Noor.ArchitectureTests;

/// <summary>Loads every NOOR assembly copied to the test output (all are referenced through the hosts).</summary>
internal static partial class NoorAssemblies
{
    private static readonly Lazy<IReadOnlyList<Assembly>> Loaded = new(Load);

    public static IReadOnlyList<Assembly> All => Loaded.Value;

    /// <summary>Distinct module names, derived from <c>Noor.Modules.{Name}.{Layer}</c> assembly names.</summary>
    public static IReadOnlyList<string> ModuleNames =>
        [.. All.Select(a => ModuleName().Match(a.GetName().Name!))
            .Where(m => m.Success)
            .Select(m => m.Groups["module"].Value)
            .Distinct(StringComparer.Ordinal)
            .Order(StringComparer.Ordinal)];

    public static Assembly? Find(string name) =>
        All.FirstOrDefault(a => string.Equals(a.GetName().Name, name, StringComparison.Ordinal));

    private static List<Assembly> Load() =>
        [.. Directory.EnumerateFiles(AppContext.BaseDirectory, "Noor.*.dll")
            .Select(Path.GetFileNameWithoutExtension)
            .Where(name => !name!.EndsWith("Tests", StringComparison.Ordinal))
            .Select(name => Assembly.Load(name!))];

    [GeneratedRegex(@"^Noor\.Modules\.(?<module>[A-Za-z]+)\.[A-Za-z]+$")]
    private static partial Regex ModuleName();
}
