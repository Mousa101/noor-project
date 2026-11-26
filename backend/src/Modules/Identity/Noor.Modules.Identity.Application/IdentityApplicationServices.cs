using Microsoft.Extensions.DependencyInjection;
using Noor.Modules.Identity.Application.Sessions;

namespace Noor.Modules.Identity.Application;

public static class IdentityApplicationServices
{
    public static IServiceCollection AddIdentityApplication(this IServiceCollection services)
    {
        services.AddScoped<SessionService>();
        return services;
    }
}
