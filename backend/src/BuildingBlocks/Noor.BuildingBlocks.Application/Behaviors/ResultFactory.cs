using System.Reflection;
using Noor.SharedKernel.Results;

namespace Noor.BuildingBlocks.Application.Behaviors;

/// <summary>Creates a failed <typeparamref name="TResult"/>, either <see cref="Result"/> or <see cref="Result{TValue}"/>.</summary>
internal static class ResultFactory<TResult>
{
    private static readonly Func<Error, TResult>? Factory = Create();

    public static bool CanCreate => Factory is not null;

    public static TResult Failure(Error error) =>
        Factory is null
            ? throw new InvalidOperationException($"{typeof(TResult)} is not a Result type.")
            : Factory(error);

    private static Func<Error, TResult>? Create()
    {
        var type = typeof(TResult);
        if (type == typeof(Result))
        {
            return error => (TResult)(object)Result.Failure(error);
        }

        if (type.IsGenericType && type.GetGenericTypeDefinition() == typeof(Result<>))
        {
            var method = type.GetMethod(nameof(Result.Failure), BindingFlags.Public | BindingFlags.Static, [typeof(Error)])!;
            return error => (TResult)method.Invoke(null, [error])!;
        }

        return null;
    }
}
