using MediatR;
using Noor.SharedKernel.Results;

namespace Noor.BuildingBlocks.Application.Messaging;

/// <summary>A state-changing request. Handlers return <see cref="Result"/>; expected failures are not exceptions.</summary>
public interface ICommand : IRequest<Result>;

/// <summary>A state-changing request that returns a value.</summary>
public interface ICommand<TResponse> : IRequest<Result<TResponse>>;

/// <summary>A read-only request. Query handlers must not change state.</summary>
public interface IQuery<TResponse> : IRequest<Result<TResponse>>;

public interface ICommandHandler<in TCommand> : IRequestHandler<TCommand, Result>
    where TCommand : ICommand;

public interface ICommandHandler<in TCommand, TResponse> : IRequestHandler<TCommand, Result<TResponse>>
    where TCommand : ICommand<TResponse>;

public interface IQueryHandler<in TQuery, TResponse> : IRequestHandler<TQuery, Result<TResponse>>
    where TQuery : IQuery<TResponse>;
