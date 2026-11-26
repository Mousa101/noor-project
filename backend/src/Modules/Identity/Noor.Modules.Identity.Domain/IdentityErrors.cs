using Noor.SharedKernel.Results;

namespace Noor.Modules.Identity.Domain;

/// <summary>Stable error codes of the Identity module (part of the API contract).</summary>
public static class IdentityErrors
{
    /// <summary>Deliberately vague: never reveals whether the email exists or the password was wrong.</summary>
    public static readonly Error InvalidCredentials =
        Error.Unauthorized("auth.invalid_credentials", "The email or password is incorrect.");

    public static readonly Error LockedOut =
        new("auth.locked_out", "Too many failed attempts. Try again later.", ErrorType.TooManyRequests);

    public static readonly Error EmailAlreadyRegistered =
        Error.Conflict("auth.email_taken", "An account with this email already exists.");

    public static readonly Error InvalidRefreshToken =
        Error.Unauthorized("auth.invalid_refresh_token", "The session is no longer valid. Please sign in again.");

    public static readonly Error RefreshTokenReused =
        Error.Unauthorized("auth.refresh_token_reused", "The session was revoked for security reasons. Please sign in again.");

    public static readonly Error AccountDisabled =
        Error.Forbidden("auth.account_disabled", "This account is not active.");

    public static readonly Error InvalidExternalToken =
        Error.Unauthorized("auth.invalid_external_token", "The sign-in provider token is invalid.");

    public static readonly Error ExternalProviderNotConfigured =
        Error.Failure("auth.provider_not_configured", "This sign-in method is not available.");

    public static readonly Error ExternalEmailNotVerified =
        Error.Unauthorized("auth.external_email_unverified", "The provider did not confirm this email address.");

    public static readonly Error InvalidMfaToken =
        Error.Unauthorized("auth.invalid_mfa_token", "The sign-in step expired. Please sign in again.");

    public static readonly Error InvalidMfaCode =
        Error.Unauthorized("auth.invalid_mfa_code", "The verification code is incorrect.");

    public static readonly Error MfaAlreadyEnabled =
        Error.Conflict("auth.mfa_already_enabled", "Two-factor authentication is already set up.");

    public static Error PasswordRejected(IReadOnlyDictionary<string, string[]> details) => Error.Validation(details);
}
