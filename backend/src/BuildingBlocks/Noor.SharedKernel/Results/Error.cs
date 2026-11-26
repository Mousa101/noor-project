namespace Noor.SharedKernel.Results;

public enum ErrorType
{
    Failure = 0,
    Validation = 1,
    NotFound = 2,
    Conflict = 3,
    Unauthorized = 4,
    Forbidden = 5,
    TooManyRequests = 6,
}

/// <summary>
/// A business error with a stable, machine-readable <see cref="Code"/> (for example
/// <c>auth.invalid_credentials</c>). Codes are part of the API contract; messages are not.
/// </summary>
public sealed record Error(string Code, string Message, ErrorType Type = ErrorType.Failure)
{
    public static readonly Error None = new(string.Empty, string.Empty);

    /// <summary>Field-level validation failures, keyed by property name.</summary>
    public IReadOnlyDictionary<string, string[]>? ValidationErrors { get; init; }

    public static Error Failure(string code, string message) => new(code, message);

    public static Error NotFound(string code, string message) => new(code, message, ErrorType.NotFound);

    public static Error Conflict(string code, string message) => new(code, message, ErrorType.Conflict);

    public static Error Unauthorized(string code, string message) => new(code, message, ErrorType.Unauthorized);

    public static Error Forbidden(string code, string message) => new(code, message, ErrorType.Forbidden);

    public static Error Validation(IReadOnlyDictionary<string, string[]> errors) =>
        new("validation.failed", "One or more validation errors occurred.", ErrorType.Validation)
        {
            ValidationErrors = errors,
        };
}
