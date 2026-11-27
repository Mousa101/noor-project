using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Noor.ContentImport.Cli;

/// <summary>
/// <c>noor-content</c>: offline tooling for NOOR content packages.
/// Exit codes: 0 success / valid, 1 package invalid or sealing failed, 2 usage error.
/// Approval and activation are not here: they happen on the server, by two different people (ADR-010).
/// </summary>
public static class NoorContentCli
{
    public const int Ok = 0;
    public const int Invalid = 1;
    public const int Usage = 2;

    private const string HelpText = """
        noor-content: NOOR content package tool (format v1, see tools/content-import/FORMAT.md)

        Usage:
          noor-content validate <package-dir> [--json]   Check a package; exit 0 only if it is valid
          noor-content seal <package-dir>                Write bytes and sha256 of every listed file into manifest.json
          noor-content inspect <package-dir>             Print the manifest summary and package SHA-256
          noor-content --help | --version

        Exit codes: 0 valid/ok, 1 invalid/failed, 2 usage error.
        This tool never approves or activates a package; that is a two-person step on the server.
        """;

    private static readonly JsonSerializerOptions ReportJson = new(JsonSerializerDefaults.Web)
    {
        WriteIndented = true,
        Converters = { new JsonStringEnumConverter() },
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    public static int Run(IReadOnlyList<string> args, TextWriter stdout, TextWriter stderr)
    {
        if (args.Count == 0 || args[0] is "-h" or "--help" or "help")
        {
            stdout.WriteLine(HelpText);
            return args.Count == 0 ? Usage : Ok;
        }

        if (args[0] == "--version")
        {
            stdout.WriteLine($"noor-content {typeof(NoorContentCli).Assembly.GetName().Version} (package format v{PackageManifest.CurrentFormatVersion})");
            return Ok;
        }

        var command = args[0];
        var positional = args.Skip(1).Where(a => !a.StartsWith("--", StringComparison.Ordinal)).ToList();
        var flags = args.Skip(1).Where(a => a.StartsWith("--", StringComparison.Ordinal)).ToHashSet(StringComparer.Ordinal);

        var allowedFlags = command == "validate" ? new[] { "--json" } : [];
        var unknownFlag = flags.FirstOrDefault(f => !allowedFlags.Contains(f));
        if (positional.Count != 1 || unknownFlag is not null)
        {
            stderr.WriteLine(unknownFlag is not null ? $"Unknown option {unknownFlag}." : "Expected exactly one package directory.");
            stderr.WriteLine(HelpText);
            return Usage;
        }

        return command switch
        {
            "validate" => Validate(positional[0], flags.Contains("--json"), stdout),
            "seal" => Seal(positional[0], stdout, stderr),
            "inspect" => Inspect(positional[0], stdout),
            _ => UnknownCommand(command, stderr),
        };
    }

    private static int Validate(string directory, bool json, TextWriter stdout)
    {
        var report = PackageValidator.Validate(directory);

        if (json)
        {
            stdout.WriteLine(JsonSerializer.Serialize(
                new { report.IsValid, report.PackageDirectory, report.PackageSha256, report.Manifest, report.Issues },
                ReportJson));
            return report.IsValid ? Ok : Invalid;
        }

        WriteSummary(report, stdout);
        foreach (var issue in report.Issues)
        {
            var where = issue.Path is null ? string.Empty : issue.Line is null ? $" {issue.Path}:" : $" {issue.Path}:{issue.Line}:";
            stdout.WriteLine($"{(issue.Severity == IssueSeverity.Error ? "ERROR" : "WARN ")} {issue.Code}{where} {issue.Message}");
        }

        var errors = report.Issues.Count(i => i.Severity == IssueSeverity.Error);
        var warnings = report.Issues.Count - errors;
        stdout.WriteLine(report.IsValid
            ? $"Result: VALID ({warnings} warning(s))"
            : $"Result: INVALID ({errors} error(s), {warnings} warning(s))");
        return report.IsValid ? Ok : Invalid;
    }

    private static int Seal(string directory, TextWriter stdout, TextWriter stderr)
    {
        var result = PackageSealer.Seal(directory);
        foreach (var message in result.Messages)
        {
            (result.Succeeded ? stdout : stderr).WriteLine(message);
        }

        if (!result.Succeeded)
        {
            return Invalid;
        }

        stdout.WriteLine($"Package SHA-256: {result.PackageSha256}");
        stdout.WriteLine("Sealed. Now run: noor-content validate " + directory);
        return Ok;
    }

    private static int Inspect(string directory, TextWriter stdout)
    {
        var report = PackageValidator.Validate(directory);
        WriteSummary(report, stdout);
        if (report.Manifest is { } m)
        {
            foreach (var file in m.Files)
            {
                stdout.WriteLine($"  {file.Role,-12} {file.Path}  {file.Bytes} bytes  {file.Sha256}");
            }
        }

        stdout.WriteLine(report.IsValid ? "Status: valid" : "Status: INVALID (run validate for details)");
        return report.Manifest is null ? Invalid : Ok;
    }

    private static void WriteSummary(ValidationReport report, TextWriter stdout)
    {
        stdout.WriteLine($"Package:  {report.PackageDirectory}");
        if (report.Manifest is { } m)
        {
            stdout.WriteLine($"Kind:     {m.Kind}  id={m.PackageId}  version={m.Version}{(m.Riwayah is null ? string.Empty : $"  riwayah={m.Riwayah}")}");
            stdout.WriteLine($"Source:   {m.Source.Name} ({m.Source.License}), retrieved {m.Source.RetrievedAt:yyyy-MM-dd}");
        }

        if (report.PackageSha256 is not null)
        {
            stdout.WriteLine($"SHA-256:  {report.PackageSha256}");
        }
    }

    private static int UnknownCommand(string command, TextWriter stderr)
    {
        stderr.WriteLine($"Unknown command \"{command}\".");
        stderr.WriteLine(HelpText);
        return Usage;
    }
}
