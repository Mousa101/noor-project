using FluentValidation;
using MediatR;
using Noor.BuildingBlocks.Application.Behaviors;
using Noor.BuildingBlocks.Application.Messaging;
using Noor.SharedKernel.Results;
using Shouldly;

namespace Noor.BuildingBlocks.UnitTests;

public sealed class ValidationBehaviorTests
{
    public sealed record CreateThing(string Name) : ICommand<Guid>;

    public sealed record PlainRequest(string Name) : IRequest<string>;

    private sealed class CreateThingValidator : AbstractValidator<CreateThing>
    {
        public CreateThingValidator() => RuleFor(x => x.Name).NotEmpty().MaximumLength(5);
    }

    private sealed class PlainRequestValidator : AbstractValidator<PlainRequest>
    {
        public PlainRequestValidator() => RuleFor(x => x.Name).NotEmpty();
    }

    [Fact]
    public async Task Invalid_request_returns_validation_failure_without_calling_handler()
    {
        var behavior = new ValidationBehavior<CreateThing, Result<Guid>>([new CreateThingValidator()]);
        var handlerCalled = false;

        var result = await behavior.Handle(new CreateThing(string.Empty), _ =>
        {
            handlerCalled = true;
            return Task.FromResult(Result.Success(Guid.NewGuid()));
        }, CancellationToken.None);

        handlerCalled.ShouldBeFalse();
        result.IsFailure.ShouldBeTrue();
        result.Error.Type.ShouldBe(ErrorType.Validation);
        result.Error.ValidationErrors.ShouldNotBeNull().ShouldContainKey(nameof(CreateThing.Name));
    }

    [Fact]
    public async Task Valid_request_reaches_handler()
    {
        var behavior = new ValidationBehavior<CreateThing, Result<Guid>>([new CreateThingValidator()]);
        var id = Guid.NewGuid();

        var result = await behavior.Handle(new CreateThing("ok"), _ => Task.FromResult(Result.Success(id)), CancellationToken.None);

        result.Value.ShouldBe(id);
    }

    [Fact]
    public async Task Non_result_response_throws_validation_exception()
    {
        var behavior = new ValidationBehavior<PlainRequest, string>([new PlainRequestValidator()]);

        await Should.ThrowAsync<ValidationException>(() =>
            behavior.Handle(new PlainRequest(string.Empty), _ => Task.FromResult("unreachable"), CancellationToken.None));
    }
}
