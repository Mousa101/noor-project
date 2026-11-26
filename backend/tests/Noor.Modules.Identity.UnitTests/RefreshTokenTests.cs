using Noor.Modules.Identity.Domain.RefreshTokens;
using Shouldly;

namespace Noor.Modules.Identity.UnitTests;

public sealed class RefreshTokenTests
{
    private static readonly DateTime Now = new(2026, 11, 26, 12, 0, 0, DateTimeKind.Utc);
    private static readonly RefreshTokenLifetime Lifetime = new(Sliding: TimeSpan.FromDays(60), Absolute: TimeSpan.FromDays(180));

    private static RefreshToken Start(DateTime? now = null) =>
        RefreshToken.StartFamily(Guid.NewGuid(), TokenClient.Mobile, "hash-1", "stamp", Lifetime, now ?? Now, "127.0.0.1", "tests");

    [Fact]
    public void New_family_expires_after_the_sliding_window_and_is_capped_by_the_absolute_window()
    {
        var token = Start();

        token.ExpiresAtUtc.ShouldBe(Now.AddDays(60));
        token.AbsoluteExpiresAtUtc.ShouldBe(Now.AddDays(180));
        token.IsUsable(Now).ShouldBeTrue();
    }

    [Fact]
    public void Rotation_keeps_the_family_and_marks_the_old_token_as_replaced()
    {
        var token = Start();

        var successor = token.Rotate("hash-2", Lifetime, Now.AddDays(1), null, null);

        successor.FamilyId.ShouldBe(token.FamilyId);
        successor.UserId.ShouldBe(token.UserId);
        successor.TokenHash.ShouldBe("hash-2");
        token.IsRevoked.ShouldBeTrue();
        token.RevokedReason.ShouldBe(RevocationReason.Rotated);
        token.ReplacedById.ShouldBe(successor.Id);
    }

    [Fact]
    public void Rotation_never_extends_beyond_the_absolute_expiry()
    {
        var token = Start();

        // An active user keeps refreshing: each rotation slides the window by 60 days…
        var second = token.Rotate("hash-2", Lifetime, Now.AddDays(50), null, null);
        var third = second.Rotate("hash-3", Lifetime, Now.AddDays(100), null, null);
        var fourth = third.Rotate("hash-4", Lifetime, Now.AddDays(150), null, null);

        second.ExpiresAtUtc.ShouldBe(Now.AddDays(110));
        third.ExpiresAtUtc.ShouldBe(Now.AddDays(160));

        // …but the session can never outlive the absolute limit fixed at the first sign-in.
        fourth.ExpiresAtUtc.ShouldBe(Now.AddDays(180));
        fourth.AbsoluteExpiresAtUtc.ShouldBe(token.AbsoluteExpiresAtUtc);
    }

    [Fact]
    public void Expired_token_is_not_usable_and_cannot_be_rotated()
    {
        var token = Start();
        var afterExpiry = Now.AddDays(61);

        token.IsUsable(afterExpiry).ShouldBeFalse();
        Should.Throw<InvalidOperationException>(() => token.Rotate("hash-2", Lifetime, afterExpiry, null, null));
    }

    [Fact]
    public void Revoked_token_cannot_be_rotated_and_revocation_is_idempotent()
    {
        var token = Start();
        token.Revoke(RevocationReason.Logout, Now);
        token.Revoke(RevocationReason.LogoutAll, Now.AddMinutes(1));

        token.RevokedReason.ShouldBe(RevocationReason.Logout);
        token.RevokedAtUtc.ShouldBe(Now);
        Should.Throw<InvalidOperationException>(() => token.Rotate("hash-2", Lifetime, Now, null, null));
    }

    [Fact]
    public void Long_client_details_are_truncated()
    {
        var token = RefreshToken.StartFamily(Guid.NewGuid(), TokenClient.Admin, "h", "s", Lifetime, Now, new string('1', 100), new string('a', 500));

        token.CreatedByIp!.Length.ShouldBe(64);
        token.UserAgent!.Length.ShouldBe(256);
    }
}
