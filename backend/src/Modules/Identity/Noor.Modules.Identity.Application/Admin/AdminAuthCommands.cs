using FluentValidation;
using Noor.BuildingBlocks.Application.Messaging;
using Noor.Modules.Identity.Application.Abstractions;
using Noor.Modules.Identity.Application.Sessions;
using Noor.Modules.Identity.Domain;
using Noor.Modules.Identity.Domain.RefreshTokens;
using Noor.SharedKernel.Results;

namespace Noor.Modules.Identity.Application.Admin;

// Admin sign-in is two steps and MFA is mandatory (ADR-018, D-06):
//   1. password  → short-lived MFA token (stage Setup if no authenticator yet, otherwise Verify)
//   2. TOTP code → admin session (access token + refresh token held in an HttpOnly cookie by the endpoint)

public sealed record AdminLoginResult(MfaStage Stage, string MfaToken);

public sealed record AdminLoginCommand(string Email, string Password) : ICommand<AdminLoginResult>;

internal sealed class AdminLoginValidator : AbstractValidator<AdminLoginCommand>
{
    public AdminLoginValidator()
    {
        RuleFor(x => x.Email).NotEmpty().MaximumLength(256);
        RuleFor(x => x.Password).NotEmpty().MaximumLength(128);
    }
}

internal sealed class AdminLoginHandler(IUserAccounts accounts, ITokenIssuer tokens)
    : ICommandHandler<AdminLoginCommand, AdminLoginResult>
{
    public async Task<Result<AdminLoginResult>> Handle(AdminLoginCommand request, CancellationToken cancellationToken)
    {
        var account = await accounts.CheckPasswordAsync(request.Email.Trim(), request.Password, cancellationToken);
        if (account.IsFailure)
        {
            return account.Error;
        }

        // Non-admins get the same answer as a wrong password: the admin surface does not confirm accounts.
        if (!account.Value.IsActive || (await accounts.GetAdminRolesAsync(account.Value.Id, cancellationToken)).Count == 0)
        {
            return IdentityErrors.InvalidCredentials;
        }

        var stage = account.Value.TwoFactorEnabled ? MfaStage.Verify : MfaStage.Setup;
        return new AdminLoginResult(stage, tokens.CreateMfaToken(account.Value.Id, stage));
    }
}

/// <summary>Authenticator enrolment details shown once as a QR code in the admin app.</summary>
public sealed record AdminMfaSetup(string SharedKey, string AuthenticatorUri);

public sealed record AdminMfaSetupCommand(string MfaToken) : ICommand<AdminMfaSetup>;

internal sealed class AdminMfaSetupHandler(IUserAccounts accounts, ITokenIssuer tokens)
    : ICommandHandler<AdminMfaSetupCommand, AdminMfaSetup>
{
    public async Task<Result<AdminMfaSetup>> Handle(AdminMfaSetupCommand request, CancellationToken cancellationToken)
    {
        if (await tokens.ValidateMfaTokenAsync(request.MfaToken, MfaStage.Setup) is not { } userId
            || await accounts.FindByIdAsync(userId, cancellationToken) is not { IsActive: true } account)
        {
            return IdentityErrors.InvalidMfaToken;
        }

        if (account.TwoFactorEnabled)
        {
            return IdentityErrors.MfaAlreadyEnabled;
        }

        var key = await accounts.GetOrCreateAuthenticatorKeyAsync(userId, cancellationToken);
        return new AdminMfaSetup(key, tokens.AuthenticatorUri(account.Email, key));
    }
}

/// <summary>Completes sign-in with a TOTP code. During setup, a correct code also enables two-factor.</summary>
public sealed record AdminMfaVerifyCommand(string MfaToken, string Code) : ICommand<AuthSession>;

internal sealed class AdminMfaVerifyValidator : AbstractValidator<AdminMfaVerifyCommand>
{
    public AdminMfaVerifyValidator()
    {
        RuleFor(x => x.MfaToken).NotEmpty();
        RuleFor(x => x.Code).NotEmpty().Matches("^[0-9]{6}$").WithMessage("Enter the 6-digit code.");
    }
}

internal sealed class AdminMfaVerifyHandler(IUserAccounts accounts, ITokenIssuer tokens, SessionService sessions)
    : ICommandHandler<AdminMfaVerifyCommand, AuthSession>
{
    public async Task<Result<AuthSession>> Handle(AdminMfaVerifyCommand request, CancellationToken cancellationToken)
    {
        var userId = await tokens.ValidateMfaTokenAsync(request.MfaToken, MfaStage.Verify)
            ?? await tokens.ValidateMfaTokenAsync(request.MfaToken, MfaStage.Setup);
        if (userId is null || await accounts.FindByIdAsync(userId.Value, cancellationToken) is not { IsActive: true } account)
        {
            return IdentityErrors.InvalidMfaToken;
        }

        if (!await accounts.VerifyAuthenticatorCodeAsync(account.Id, request.Code, cancellationToken))
        {
            return IdentityErrors.InvalidMfaCode;
        }

        if (!account.TwoFactorEnabled)
        {
            await accounts.EnableTwoFactorAsync(account.Id, cancellationToken);
            account = await accounts.FindByIdAsync(account.Id, cancellationToken) ?? account;
        }

        return await sessions.StartAsync(account, TokenClient.Admin, cancellationToken);
    }
}

public sealed record AdminRefreshCommand(string RefreshToken) : ICommand<AuthSession>;

internal sealed class AdminRefreshHandler(SessionService sessions) : ICommandHandler<AdminRefreshCommand, AuthSession>
{
    public Task<Result<AuthSession>> Handle(AdminRefreshCommand request, CancellationToken cancellationToken) =>
        sessions.RefreshAsync(request.RefreshToken, TokenClient.Admin, cancellationToken);
}

public sealed record AdminProfile(Guid Id, string Email, string DisplayName, IReadOnlyList<string> Roles, IReadOnlyList<string> Permissions);

public sealed record GetAdminProfileQuery(Guid UserId) : IQuery<AdminProfile>;

internal sealed class GetAdminProfileHandler(IUserAccounts accounts) : IQueryHandler<GetAdminProfileQuery, AdminProfile>
{
    public async Task<Result<AdminProfile>> Handle(GetAdminProfileQuery request, CancellationToken cancellationToken)
    {
        if (await accounts.FindByIdAsync(request.UserId, cancellationToken) is not { } account)
        {
            return IdentityErrors.InvalidCredentials;
        }

        return new AdminProfile(
            account.Id,
            account.Email,
            account.DisplayName,
            await accounts.GetAdminRolesAsync(account.Id, cancellationToken),
            await accounts.GetPermissionsAsync(account.Id, cancellationToken));
    }
}
