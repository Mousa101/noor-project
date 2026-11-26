using System.Reflection;
using NetArchTest.Rules;
using Shouldly;

namespace Noor.ArchitectureTests;

/// <summary>
/// Enforces the module boundaries of the modular monolith (ARCHITECTURE §2, ADR-007). These rules are the
/// reason modules can later be extracted; do not weaken them without a DECISIONS.md entry.
/// </summary>
public sealed class ModuleBoundaryTests
{
    private static readonly string[] Layers = ["Domain", "Application", "Infrastructure", "Contracts", "Endpoints"];

    public static TheoryData<string> Modules => [.. NoorAssemblies.ModuleNames];

    [Fact]
    public void Solution_contains_at_least_one_module() =>
        NoorAssemblies.ModuleNames.ShouldNotBeEmpty();

    [Theory]
    [MemberData(nameof(Modules))]
    public void Every_module_has_all_five_layers(string module)
    {
        foreach (var layer in Layers)
        {
            NoorAssemblies.Find($"Noor.Modules.{module}.{layer}").ShouldNotBeNull($"Module {module} is missing its {layer} project.");
        }
    }

    [Theory]
    [MemberData(nameof(Modules))]
    public void Domain_depends_on_nothing_but_the_shared_kernel(string module)
    {
        var result = Types.InAssembly(Layer(module, "Domain"))
            .ShouldNot()
            .HaveDependencyOnAny(
                $"Noor.Modules.{module}.Application",
                $"Noor.Modules.{module}.Infrastructure",
                $"Noor.Modules.{module}.Endpoints",
                "Noor.BuildingBlocks",
                "MediatR",
                "FluentValidation",
                "Microsoft.EntityFrameworkCore",
                "Microsoft.AspNetCore")
            .GetResult();

        result.IsSuccessful.ShouldBeTrue(Describe(result));
    }

    [Theory]
    [MemberData(nameof(Modules))]
    public void Application_does_not_depend_on_infrastructure_persistence_or_http(string module)
    {
        var result = Types.InAssembly(Layer(module, "Application"))
            .ShouldNot()
            .HaveDependencyOnAny(
                $"Noor.Modules.{module}.Infrastructure",
                $"Noor.Modules.{module}.Endpoints",
                "Noor.BuildingBlocks.Infrastructure",
                "Noor.BuildingBlocks.Web",
                "Microsoft.EntityFrameworkCore",
                "Microsoft.AspNetCore.Http",
                "Microsoft.AspNetCore.Mvc",
                "Microsoft.AspNetCore.Routing")
            .GetResult();

        result.IsSuccessful.ShouldBeTrue(Describe(result));
    }

    [Theory]
    [MemberData(nameof(Modules))]
    public void Infrastructure_does_not_depend_on_endpoints_or_http(string module)
    {
        var result = Types.InAssembly(Layer(module, "Infrastructure"))
            .ShouldNot()
            .HaveDependencyOnAny(
                $"Noor.Modules.{module}.Endpoints",
                "Noor.BuildingBlocks.Web",
                "Microsoft.AspNetCore.Http",
                "Microsoft.AspNetCore.Mvc",
                "Microsoft.AspNetCore.Routing")
            .GetResult();

        result.IsSuccessful.ShouldBeTrue(Describe(result));
    }

    [Theory]
    [MemberData(nameof(Modules))]
    public void Contracts_depend_only_on_building_block_contracts(string module)
    {
        var forbidden = NoorAssemblies.All
            .Select(a => a.GetName().Name!)
            .Where(n => n != $"Noor.Modules.{module}.Contracts" && n != "Noor.BuildingBlocks.Contracts")
            .Append("Microsoft.EntityFrameworkCore")
            .Append("Microsoft.AspNetCore")
            .ToArray();

        var result = Types.InAssembly(Layer(module, "Contracts"))
            .ShouldNot()
            .HaveDependencyOnAny(forbidden)
            .GetResult();

        result.IsSuccessful.ShouldBeTrue(Describe(result));
    }

    [Theory]
    [MemberData(nameof(Modules))]
    public void Module_reaches_other_modules_only_through_their_contracts(string module)
    {
        var otherModulesInternals = NoorAssemblies.ModuleNames
            .Where(other => other != module)
            .SelectMany(other => Layers.Where(l => l != "Contracts").Select(l => $"Noor.Modules.{other}.{l}"))
            .ToArray();

        if (otherModulesInternals.Length == 0)
        {
            return; // Only one module so far; the rule becomes active as soon as a second module is added.
        }

        foreach (var layer in Layers)
        {
            var result = Types.InAssembly(Layer(module, layer))
                .ShouldNot()
                .HaveDependencyOnAny(otherModulesInternals)
                .GetResult();

            result.IsSuccessful.ShouldBeTrue(Describe(result));
        }
    }

    [Fact]
    public void Shared_kernel_has_no_framework_dependencies()
    {
        var result = Types.InAssembly(NoorAssemblies.Find("Noor.SharedKernel")!)
            .ShouldNot()
            .HaveDependencyOnAny("Noor.BuildingBlocks", "Noor.Modules", "MediatR", "Microsoft.EntityFrameworkCore", "Microsoft.AspNetCore")
            .GetResult();

        result.IsSuccessful.ShouldBeTrue(Describe(result));
    }

    [Fact]
    public void Api_and_worker_host_the_same_modules()
    {
        var api = Api.ModuleCatalog.All.Select(m => m.GetType().FullName).Order(StringComparer.Ordinal);
        var worker = Worker.ModuleCatalog.All.Select(m => m.GetType().FullName).Order(StringComparer.Ordinal);

        worker.ShouldBe(api);
    }

    [Fact]
    public void Every_module_in_the_solution_is_hosted()
    {
        var hosted = Api.ModuleCatalog.All.Select(m => m.Name).ToHashSet(StringComparer.OrdinalIgnoreCase);

        NoorAssemblies.ModuleNames.ShouldAllBe(name => hosted.Contains(name));
    }

    private static Assembly Layer(string module, string layer) =>
        NoorAssemblies.Find($"Noor.Modules.{module}.{layer}")
        ?? throw new InvalidOperationException($"Assembly Noor.Modules.{module}.{layer} not found.");

    private static string Describe(NetArchTest.Rules.TestResult result) =>
        result.IsSuccessful
            ? string.Empty
            : "Forbidden dependencies in: " + string.Join(", ", result.FailingTypeNames ?? []);
}
