using Noor.SharedKernel.Results;
using Shouldly;

namespace Noor.BuildingBlocks.UnitTests;

public sealed class ResultTests
{
    private static readonly Error SampleError = Error.NotFound("thing.not_found", "Thing was not found.");

    [Fact]
    public void Success_has_no_error()
    {
        var result = Result.Success();

        result.IsSuccess.ShouldBeTrue();
        result.Error.ShouldBe(Error.None);
    }

    [Fact]
    public void Failure_carries_the_error()
    {
        var result = Result.Failure(SampleError);

        result.IsFailure.ShouldBeTrue();
        result.Error.ShouldBe(SampleError);
    }

    [Fact]
    public void Failure_without_an_error_is_rejected() =>
        Should.Throw<ArgumentException>(() => Result.Failure(Error.None));

    [Fact]
    public void Generic_success_exposes_value()
    {
        Result<int> result = 42;

        result.IsSuccess.ShouldBeTrue();
        result.Value.ShouldBe(42);
    }

    [Fact]
    public void Reading_value_of_failed_result_throws()
    {
        Result<int> result = SampleError;

        Should.Throw<InvalidOperationException>(() => result.Value).Message.ShouldContain("thing.not_found");
    }
}
