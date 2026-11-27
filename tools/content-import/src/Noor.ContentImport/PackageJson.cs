using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Noor.ContentImport;

internal static class PackageJson
{
    /// <summary>
    /// Strict reading: unknown properties, missing required properties, nulls in non-nullable
    /// properties, comments, trailing commas and numeric enum values are all rejected.
    /// </summary>
    public static readonly JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true,
        AllowTrailingCommas = false,
        ReadCommentHandling = JsonCommentHandling.Disallow,
        Converters = { new JsonStringEnumConverter(namingPolicy: null, allowIntegerValues: false) },
        WriteIndented = true,
        IndentSize = 2,
        NewLine = "\n",
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        // Keeps Arabic text readable in manifests written by `seal`.
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };
}
