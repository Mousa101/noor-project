using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Noor.BuildingBlocks.Infrastructure.Persistence;
using Noor.BuildingBlocks.Infrastructure.Startup;
using Noor.Modules.Identity.Application.Abstractions;
using Noor.Modules.Identity.Infrastructure.Accounts;
using Noor.Modules.Identity.Infrastructure.Persistence;
using Noor.Modules.Identity.Infrastructure.Tokens;

namespace Noor.Modules.Identity.Infrastructure;

public static class IdentityInfrastructureServices
{
    public static IServiceCollection AddIdentityInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<IdentityModuleOptions>().Bind(configuration.GetSection(IdentityModuleOptions.Section));
        services.AddModuleDbContext<IdentityDb>(configuration, IdentityDb.SchemaName);

        services
            .AddIdentityCore<NoorUser>(options =>
            {
                options.User.RequireUniqueEmail = true;
                options.Password.RequiredLength = 10;
                options.Password.RequiredUniqueChars = 4;
                options.Password.RequireDigit = false;
                options.Password.RequireLowercase = false;
                options.Password.RequireUppercase = false;
                options.Password.RequireNonAlphanumeric = false;
                options.Lockout.MaxFailedAccessAttempts = 5;
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
                options.Lockout.AllowedForNewUsers = true;
            })
            .AddRoles<NoorRole>()
            .AddUserManager<NoorUserManager>()
            .AddEntityFrameworkStores<IdentityDb>()
            .AddTokenProvider<AuthenticatorTokenProvider<NoorUser>>(TokenOptions.DefaultAuthenticatorProvider);

        services.AddSingleton<JwtSigningKey>();
        services.AddScoped<ITokenIssuer, JwtTokenIssuer>();
        services.AddScoped<IUserAccounts, UserAccounts>();
        services.AddScoped<IRefreshTokenStore, RefreshTokenStore>();
        services.AddScoped<IExternalTokenValidator, GoogleIdTokenValidator>();
        services.AddScoped<IStartupTask, SuperAdminBootstrapper>();

        return services;
    }
}
