using FluentValidation;
using Noor.BuildingBlocks.Application.Messaging;
using Noor.Modules.Identity.Application.Abstractions;
using Noor.Modules.Identity.Application.Sessions;
using Noor.Modules.Identity.Domain;
using Noor.Modules.Identity.Domain.RefreshTokens;
using Noor.SharedKernel.Results;

namespace Noor.Modules.Identity.Application.Mobile;

// ---- Register -------------------------------------------------------------------------------------------

/// <summary>Email registration from the mobile app (screen 31). The account is usable immediately; email
/// confirmation is required later only for publishing and reporting (AUTHENTICATION §3).</summary>
public sealed record RegisterCommand(string Email, string Password, string DisplayName) : ICommand<AuthSession>;

internal sealed class RegisterValidator : AbstractValidator<RegisterCommand>
{
    public RegisterValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(256);
        RuleFor(x => x.Password).NotEmpty().MinimumLength(10).MaximumLength(128);
        RuleFor(x => x.DisplayName).NotEmpty().MinimumLength(2).MaximumLength(50);
    }
}

internal sealed class RegisterHandler(IUserAccounts accounts, SessionService sessions)
    : ICommandHandler<RegisterCommand, AuthSession>
{
    public async Task<Result<AuthSession>> Handle(RegisterCommand request, CancellationToken cancellationToken)
    {
        var account = await accounts.RegisterAsync(request.Email.Trim(), request.Password, request.DisplayName.Trim(), cancellationToken);
        if (account.IsFailure)
        {
            return account.Error;
        }

        return await sessions.StartAsync(account.Value, TokenClient.Mobile, cancellationToken);
    }
}

// ---- Login ----------------------------------------------------------------------------------------------

public sealed record LoginCommand(string Email, string Password) : ICommand<AuthSession>;

internal sealed class LoginValidator : AbstractValidator<LoginCommand>
{
    public LoginValidator()
    {
        RuleFor(x => x.Email).NotEmpty().MaximumLength(256);
        RuleFor(x => x.Password).NotEmpty().MaximumLength(128);
    }
}

internal sealed class LoginHandler(IUserAccounts accounts, SessionService sessions)
    : ICommandHandler<LoginCommand, AuthSession>
{
    public async Task<Result<AuthSession>> Handle(LoginCommand request, CancellationToken cancellationToken)
    {
        var account = await accounts.CheckPasswordAsync(request.Email.Trim(), request.Password, cancellationToken);
        if (account.IsFailure)
        {
            return account.Error;
        }

        if (!account.Value.IsActive)
        {
            return IdentityErrors.AccountDisabled;
        }

        return await sessions.StartAsync(account.Value, TokenClient.Mobile, cancellationToken);
    }
}

// ---- Google ---------------------------------------------------------------------------------------------

public sealed record LoginWithGoogleCommand(string IdToken) : ICommand<AuthSession>;

internal sealed class LoginWithGoogleValidator : AbstractValidator<LoginWithGoogleCommand>
{
    public LoginWithGoogleValidator() => RuleFor(x => x.IdToken).NotEmpty().MaximumLength(4096);
}

internal sealed class LoginWithGoogleHandler(IExternalTokenValidator google, IUserAccounts accounts, SessionService sessions)
    : ICommandHandler<LoginWithGoogleCommand, AuthSession>
{
    public async Task<Result<AuthSession>> Handle(LoginWithGoogleCommand request, CancellationToken cancellationToken)
    {
        if (!google.IsConfigured)
        {
            return IdentityErrors.ExternalProviderNotConfigured;
        }

        var identity = await google.ValidateAsync(request.IdToken, cancellationToken);
        if (identity is null)
        {
            return IdentityErrors.InvalidExternalToken;
        }

        var account = await accounts.SignInExternalAsync(identity, cancellationToken);
        if (account.IsFailure)
        {
            return account.Error;
        }

        if (!account.Value.IsActive)
        {
            return IdentityErrors.AccountDisabled;
        }

        return await sessions.StartAsync(account.Value, TokenClient.Mobile, cancellationToken);
    }
}

// ---- Refresh / logout -----------------------------------------------------------------------------------

public sealed record RefreshCommand(string RefreshToken) : ICommand<AuthSession>;

internal sealed class RefreshValidator : AbstractValidator<RefreshCommand>
{
    public RefreshValidator() => RuleFor(x => x.RefreshToken).NotEmpty().MaximumLength(512);
}

internal sealed class RefreshHandler(SessionService sessions) : ICommandHandler<RefreshCommand, AuthSession>
{
    public Task<Result<AuthSession>> Handle(RefreshCommand request, CancellationToken cancellationToken) =>
        sessions.RefreshAsync(request.RefreshToken, TokenClient.Mobile, cancellationToken);
}

/// <summary>Ends the caller's current session (mobile or admin).</summary>
public sealed record LogoutCommand(Guid SessionId) : ICommand;

internal sealed class LogoutHandler(SessionService sessions) : ICommandHandler<LogoutCommand>
{
    public async Task<Result> Handle(LogoutCommand request, CancellationToken cancellationToken)
    {
        await sessions.EndSessionAsync(request.SessionId, cancellationToken);
        return Result.Success();
    }
}

/// <summary>Ends every session of the caller on every device.</summary>
public sealed record LogoutAllCommand(Guid UserId) : ICommand;

internal sealed class LogoutAllHandler(SessionService sessions) : ICommandHandler<LogoutAllCommand>
{
    public async Task<Result> Handle(LogoutAllCommand request, CancellationToken cancellationToken)
    {
        await sessions.EndAllSessionsAsync(request.UserId, cancellationToken);
        return Result.Success();
    }
}
