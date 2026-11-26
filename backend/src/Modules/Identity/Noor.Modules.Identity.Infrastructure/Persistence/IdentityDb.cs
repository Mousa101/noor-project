using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Noor.BuildingBlocks.Infrastructure.Outbox;
using Noor.BuildingBlocks.Infrastructure.Persistence;
using Noor.Modules.Identity.Contracts;
using Noor.Modules.Identity.Domain.RefreshTokens;
using Noor.Modules.Identity.Domain.Roles;

namespace Noor.Modules.Identity.Infrastructure.Persistence;

/// <summary>The Identity module's DbContext: schema <c>identity</c> (DATABASE_DESIGN §3).</summary>
public sealed class IdentityDb(DbContextOptions<IdentityDb> options)
    : IdentityDbContext<NoorUser, NoorRole, Guid>(options), IModuleDbContext
{
    public const string SchemaName = "identity";

    public string Schema => SchemaName;

    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    public DbSet<PermissionEntity> Permissions => Set<PermissionEntity>();

    public DbSet<RolePermissionGrant> RolePermissions => Set<RolePermissionGrant>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.ApplyModuleConventions(SchemaName);

        builder.Entity<NoorUser>(user =>
        {
            user.ToTable("Users");
            user.Property(u => u.DisplayName).HasMaxLength(50).IsRequired();
            user.Property(u => u.Status).HasConversion<byte>();
        });

        builder.Entity<NoorRole>(role =>
        {
            role.ToTable("Roles");
            role.Property(r => r.DisplayName).HasMaxLength(100).IsRequired();
            role.HasData(AdminRoles.All.Select(r => new NoorRole
            {
                Id = r.Id,
                Name = r.Name,
                NormalizedName = r.Name.ToUpperInvariant(),
                DisplayName = r.DisplayName,
                ConcurrencyStamp = r.Id.ToString("N"),
            }));
        });

        builder.Entity<IdentityUserRole<Guid>>().ToTable("UserRoles");
        builder.Entity<IdentityUserClaim<Guid>>().ToTable("UserClaims");
        builder.Entity<IdentityUserLogin<Guid>>().ToTable("UserLogins");
        builder.Entity<IdentityUserToken<Guid>>().ToTable("UserTokens");
        builder.Entity<IdentityRoleClaim<Guid>>().ToTable("RoleClaims");

        builder.Entity<PermissionEntity>(permission =>
        {
            permission.ToTable("Permissions");
            permission.HasKey(p => p.Code);
            permission.Property(p => p.Code).HasMaxLength(64);
            permission.HasData(Contracts.Permissions.All.Select(code => new PermissionEntity { Code = code }));
        });

        builder.Entity<RolePermissionGrant>(rolePermission =>
        {
            rolePermission.ToTable("RolePermissions");
            rolePermission.HasKey(rp => new { rp.RoleId, rp.PermissionCode });
            rolePermission.Property(rp => rp.PermissionCode).HasMaxLength(64);
            rolePermission.HasOne<NoorRole>().WithMany().HasForeignKey(rp => rp.RoleId).OnDelete(DeleteBehavior.Cascade);
            rolePermission.HasOne<PermissionEntity>().WithMany().HasForeignKey(rp => rp.PermissionCode).OnDelete(DeleteBehavior.Cascade);
            rolePermission.HasData(AdminRoles.All.SelectMany(r => r.Permissions.Select(p => new RolePermissionGrant { RoleId = r.Id, PermissionCode = p })));
        });

        builder.Entity<RefreshToken>(token =>
        {
            token.ToTable("RefreshTokens");
            token.HasKey(t => t.Id);
            token.Property(t => t.Id).ValueGeneratedNever();
            token.Property(t => t.TokenHash).HasMaxLength(64).IsUnicode(false).IsRequired();
            token.Property(t => t.SecurityStampHash).HasMaxLength(64).IsUnicode(false).IsRequired();
            token.Property(t => t.Client).HasConversion<byte>();
            token.Property(t => t.RevokedReason).HasConversion<byte?>();
            token.Property(t => t.CreatedByIp).HasMaxLength(64);
            token.Property(t => t.UserAgent).HasMaxLength(256);
            token.HasIndex(t => t.TokenHash).IsUnique();
            token.HasIndex(t => t.FamilyId);
            token.HasIndex(t => new { t.UserId, t.RevokedAtUtc });
            token.HasOne<NoorUser>().WithMany().HasForeignKey(t => t.UserId).OnDelete(DeleteBehavior.Cascade);
        });
    }

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        configurationBuilder.ApplyModuleConventions();
        base.ConfigureConventions(configurationBuilder);
    }
}

/// <summary>Used only by <c>dotnet ef</c> to create migrations; never at runtime.</summary>
internal sealed class IdentityDbDesignTimeFactory : IDesignTimeDbContextFactory<IdentityDb>
{
    public IdentityDb CreateDbContext(string[] args) =>
        new(new DbContextOptionsBuilder<IdentityDb>()
            .UseSqlServer(
                "Server=(localdb)\\MSSQLLocalDB;Database=NoorDesignTime;Trusted_Connection=True;TrustServerCertificate=True",
                sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", IdentityDb.SchemaName))
            .Options);
}
