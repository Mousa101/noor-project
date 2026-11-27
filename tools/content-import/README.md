# tools/content-import

`noor-content`: offline tool to **seal** and **validate** NOOR content packages. Format and rules: [FORMAT.md](FORMAT.md).

**No Quran data lives in this repository.** Real packages wait on D-02 (text source and licence). Tests use synthetic placeholder fixtures that only satisfy the structural totals (114 / 6236). Local working packages go in `tools/content-import/packages/`, which git ignores.

## Layout
```
tools/content-import/
├── Noor.ContentImport.slnx
├── src/Noor.ContentImport/        # library: manifest model, hashing, validator, kind rules (no dependencies;
│                                  # the backend will reference it for server-side validation in Phase 2)
├── src/Noor.ContentImport.Cli/    # noor-content command line
└── tests/Noor.ContentImport.Tests/
```
Standalone .NET 10 solution with the same build settings as `backend/` (warnings are errors, central package versions, xUnit v3 on Microsoft.Testing.Platform).

## Use
```bash
cd tools/content-import
dotnet build Noor.ContentImport.slnx -c Release
dotnet test --solution Noor.ContentImport.slnx -c Release

dotnet run --project src/Noor.ContentImport.Cli -- seal     packages/<dir>
dotnet run --project src/Noor.ContentImport.Cli -- validate packages/<dir>          # exit 0 = valid
dotnet run --project src/Noor.ContentImport.Cli -- validate packages/<dir> --json   # machine-readable report
dotnet run --project src/Noor.ContentImport.Cli -- inspect  packages/<dir>
```
Exit codes: `0` valid/ok, `1` invalid/failed, `2` usage error.

## Adding rules for a kind
1. Write the rules in FORMAT.md §4 and new codes in §5 (never reuse a code). Get them reviewed.
2. Implement an `IKindValidator` and register it in `PackageValidator.KindValidators`.
3. Add tests with synthetic data only.

Until then the kind is rejected (`PKG009`).
