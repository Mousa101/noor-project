using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Noor.BuildingBlocks.Web.Http;
using Noor.SharedKernel.Results;
using Shouldly;

namespace Noor.BuildingBlocks.UnitTests;

public sealed class ResultHttpExtensionsTests
{
    [Theory]
    [InlineData(ErrorType.NotFound, StatusCodes.Status404NotFound)]
    [InlineData(ErrorType.Conflict, StatusCodes.Status409Conflict)]
    [InlineData(ErrorType.Unauthorized, StatusCodes.Status401Unauthorized)]
    [InlineData(ErrorType.Forbidden, StatusCodes.Status403Forbidden)]
    [InlineData(ErrorType.TooManyRequests, StatusCodes.Status429TooManyRequests)]
    [InlineData(ErrorType.Failure, StatusCodes.Status422UnprocessableEntity)]
    public void Error_maps_to_problem_with_status_and_code(ErrorType type, int expectedStatus)
    {
        var problem = new Error("sample.code", "Sample message.", type).ToProblem().ShouldBeOfType<ProblemHttpResult>();

        problem.StatusCode.ShouldBe(expectedStatus);
        problem.ProblemDetails.Extensions[ResultHttpExtensions.CodeExtension].ShouldBe("sample.code");
    }

    [Fact]
    public void Validation_error_maps_to_validation_problem_with_field_errors()
    {
        var error = Error.Validation(new Dictionary<string, string[]> { ["Email"] = ["Email is required."] });

        var problem = error.ToProblem().ShouldBeOfType<ValidationProblem>();

        problem.StatusCode.ShouldBe(StatusCodes.Status400BadRequest);
        problem.ProblemDetails.Errors["Email"].ShouldBe(["Email is required."]);
        problem.ProblemDetails.Extensions[ResultHttpExtensions.CodeExtension].ShouldBe("validation.failed");
    }

    [Fact]
    public void Successful_result_uses_success_projection()
    {
        Result<int> result = 7;

        result.ToOk().ShouldBeOfType<Ok<int>>().Value.ShouldBe(7);
    }
}
