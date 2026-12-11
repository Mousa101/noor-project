using Noor.BuildingBlocks.Web.Http;
using Noor.SharedKernel.Results;

namespace Noor.Api;

/// <summary>
/// Serves the on-device recitation model for Tasmee' voice reveal (ADR-040) outside production: the app downloads
/// it once and checks its SHA-256. Production hosting follows D-01 (object storage behind a CDN), so this is never
/// mapped in Production. Only the one configured file is served, with range requests so an interrupted download
/// can resume.
/// <para>Setting: <c>RecitationModel:File</c>, a path to <c>ggml-whisper-base-ar-quran-q8_0.bin</c> built by
/// <c>tools/recitation-model</c>.</para>
/// </summary>
public static class RecitationModelEndpoint
{
    public const string Route = "/api/v1/recitation/models/{name}";

    public static WebApplication MapRecitationModel(this WebApplication app)
    {
        var configured = app.Configuration["RecitationModel:File"];
        if (app.Environment.IsProduction() || string.IsNullOrWhiteSpace(configured))
        {
            return app;
        }

        var path = Path.GetFullPath(configured, app.Environment.ContentRootPath);
        var fileName = Path.GetFileName(path);
        app.MapGet(Route, (string name) =>
                string.Equals(name, fileName, StringComparison.Ordinal) && File.Exists(path)
                    ? Results.File(path, "application/octet-stream", fileName, enableRangeProcessing: true)
                    : new Error("recitation.model_not_found", "The recitation model is not available.", ErrorType.NotFound).ToProblem())
            .AllowAnonymous()
            .ExcludeFromDescription();
        return app;
    }
}
