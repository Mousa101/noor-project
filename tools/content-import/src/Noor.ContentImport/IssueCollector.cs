namespace Noor.ContentImport;

/// <summary>Collects issues, capped so a badly broken file cannot produce millions of lines.</summary>
internal sealed class IssueCollector(int maxIssues)
{
    private readonly List<ValidationIssue> _issues = [];
    private bool _truncated;

    public IReadOnlyList<ValidationIssue> Issues => _issues;

    public bool HasErrors => _truncated || _issues.Any(i => i.Severity == IssueSeverity.Error);

    public void Error(string code, string message, string? path = null, long? line = null) =>
        Add(new ValidationIssue(code, IssueSeverity.Error, message, path, line));

    public void Warning(string code, string message, string? path = null, long? line = null) =>
        Add(new ValidationIssue(code, IssueSeverity.Warning, message, path, line));

    private void Add(ValidationIssue issue)
    {
        if (_issues.Count < maxIssues)
        {
            _issues.Add(issue);
            return;
        }

        if (!_truncated)
        {
            _truncated = true;
            _issues.Add(new ValidationIssue(
                IssueCodes.TooManyIssues,
                IssueSeverity.Error,
                $"More than {maxIssues} issues; the rest are not listed."));
        }
    }
}
