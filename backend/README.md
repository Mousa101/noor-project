# NOOR backend

.NET 10 LTS modular monolith (see `docs/ARCHITECTURE.md`). The solution contains two hosts built from the same code:

| Project | Role |
|---|---|
| `src/Hosts/Noor.Api` | HTTP API: `/api/v1` (mobile/public) and `/api/admin/v1` (admin) |
| `src/Hosts/Noor.Worker` | Background jobs (Hangfire on SQL Server): outbox dispatch, later media processing |
| `src/BuildingBlocks/*` | SharedKernel (Result/Error, entities), Contracts (integration events), Application (MediatR pipeline), Infrastructure (module DbContext, outbox), Web (endpoint modules, ProblemDetails, correlation IDs) |
| `src/Modules/<Module>/*` | One module = `Domain`, `Application`, `Infrastructure`, `Contracts`, `Endpoints`; one SQL schema |
| `tests/Noor.ArchitectureTests` | Enforces layer and module boundaries. Do not weaken without a DECISIONS.md entry. |

## Prerequisites
- .NET SDK 10.0.300+ (`global.json`)
- SQL Server: **LocalDB** on Windows (default dev connection string), or `infra/docker-compose.yml`

## Run locally
```bash
sqllocaldb start MSSQLLocalDB
sqlcmd -S "(localdb)\MSSQLLocalDB" -Q "IF DB_ID('NoorDev') IS NULL CREATE DATABASE NoorDev;"

dotnet run --project src/Hosts/Noor.Api      # http://localhost:5080
dotnet run --project src/Hosts/Noor.Worker
```
- Health: `GET /health/live`, `GET /health/ready` (checks SQL)
- OpenAPI (non-production): `GET /openapi/mobile.json`, `GET /openapi/admin.json`

## Build & test
```bash
dotnet build Noor.slnx           # warnings are errors
dotnet test --solution Noor.slnx # Microsoft.Testing.Platform runner (global.json)
```

## Conventions
- Expected failures are `Result`/`Error` values with stable codes (`area.reason`), mapped to RFC 9457 ProblemDetails with a `code` extension. Exceptions are for bugs.
- Commands and queries go through MediatR. The pipeline order is logging, then validation.
- The Application layer does not reference EF Core. Read models that need EF live in the module's Infrastructure layer (ADR-016).
- Integration events are written to the publishing module's outbox (`IOutbox`) in the same transaction, then dispatched by the Worker every 15 s with at-least-once delivery, so consumers must be idempotent.
- Package versions live only in `Directory.Packages.props`. MediatR is pinned to 12.5.0 (last Apache-2.0 release, ADR-015).

## Adding a module
1. Copy the five-project layout of `Modules/Identity`, renaming the namespaces.
2. Implement `IEndpointModule` in the `Endpoints` project; give the module its own schema via `AddModuleDbContext<TContext>(configuration, schema)`.
3. Add the module to **both** `ModuleCatalog` classes (Api and Worker). The architecture tests fail otherwise.
