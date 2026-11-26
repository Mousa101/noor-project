using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Noor.SharedKernel.Results;

namespace Noor.BuildingBlocks.Web.Http;

/// <summary>
/// Maps <see cref="Result"/> failures to RFC 9457 ProblemDetails. The stable error code goes in the
/// <c>code</c> extension (API_CONTRACTS §1); validation errors go in <c>errors</c>.
/// </summary>
public static class ResultHttpExtensions
{
    public const string CodeExtension = "code";

    public static IResult ToProblem(this Error error)
    {
        ArgumentNullException.ThrowIfNull(error);

        var status = StatusCodeFor(error.Type);
        var extensions = new Dictionary<string, object?>(StringComparer.Ordinal) { [CodeExtension] = error.Code };

        if (error.ValidationErrors is { Count: > 0 } validationErrors)
        {
            return TypedResults.ValidationProblem(
                validationErrors,
                detail: error.Message,
                title: "Validation failed",
                extensions: extensions);
        }

        return TypedResults.Problem(
            detail: error.Message,
            statusCode: status,
            title: TitleFor(error.Type),
            extensions: extensions);
    }

    /// <summary>Returns <paramref name="onSuccess"/> for a successful result, otherwise a ProblemDetails response.</summary>
    public static IResult Match<TValue>(this Result<TValue> result, Func<TValue, IResult> onSuccess)
    {
        ArgumentNullException.ThrowIfNull(result);
        ArgumentNullException.ThrowIfNull(onSuccess);
        return result.IsSuccess ? onSuccess(result.Value) : result.Error.ToProblem();
    }

    public static IResult Match(this Result result, Func<IResult> onSuccess)
    {
        ArgumentNullException.ThrowIfNull(result);
        ArgumentNullException.ThrowIfNull(onSuccess);
        return result.IsSuccess ? onSuccess() : result.Error.ToProblem();
    }

    public static IResult ToNoContent(this Result result) => result.Match(() => TypedResults.NoContent());

    public static IResult ToOk<TValue>(this Result<TValue> result) => result.Match(value => TypedResults.Ok(value));

    internal static int StatusCodeFor(ErrorType type) => type switch
    {
        ErrorType.Validation => StatusCodes.Status400BadRequest,
        ErrorType.Unauthorized => StatusCodes.Status401Unauthorized,
        ErrorType.Forbidden => StatusCodes.Status403Forbidden,
        ErrorType.NotFound => StatusCodes.Status404NotFound,
        ErrorType.Conflict => StatusCodes.Status409Conflict,
        ErrorType.TooManyRequests => StatusCodes.Status429TooManyRequests,
        _ => StatusCodes.Status422UnprocessableEntity,
    };

    private static string TitleFor(ErrorType type) => type switch
    {
        ErrorType.Unauthorized => "Unauthorized",
        ErrorType.Forbidden => "Forbidden",
        ErrorType.NotFound => "Not found",
        ErrorType.Conflict => "Conflict",
        ErrorType.TooManyRequests => "Too many requests",
        _ => "Request could not be processed",
    };
}
