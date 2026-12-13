using FluentValidation;
using Noor.BuildingBlocks.Application.Abstractions;
using Noor.BuildingBlocks.Application.Messaging;
using Noor.Modules.Moderation.Domain;
using Noor.Modules.Shorts.Contracts;
using Noor.SharedKernel.Results;

namespace Noor.Modules.Moderation.Application;

public interface IReportStore
{
    /// <summary>
    /// Adds the report to the target's open case, opening one if needed. A second report by the same user replaces the
    /// first, so repeating a request has no further effect. Returns the report's id.
    /// </summary>
    Task<Guid> SubmitAsync(string targetType, Guid targetId, Report report, CancellationToken cancellationToken);
}

public sealed record ReportReceiptDto(Guid Id);

/// <summary><c>POST /api/v1/reports</c> (screen 22). Registered users only (D-17, ADR-041).</summary>
public sealed record SubmitReportCommand(string TargetType, Guid TargetId, string Reason, string? Details, string? LinkUrl, int? PositionSec)
    : ICommand<ReportReceiptDto>;

internal sealed class SubmitReportValidator : AbstractValidator<SubmitReportCommand>
{
    private const int MaxPositionSec = 60 * 60;

    public SubmitReportValidator()
    {
        RuleFor(x => x.TargetType).Equal(ReportTargets.QuranShort);
        RuleFor(x => x.TargetId).NotEmpty();
        RuleFor(x => x.Reason).Must(r => ReportReasons.All.Contains(r)).WithMessage("Unknown reason.");
        RuleFor(x => x.Details).MaximumLength(Report.DetailsLength);
        RuleFor(x => x.LinkUrl).MaximumLength(Report.LinkLength).Must(BeWebLink).WithMessage("The link must be an http or https address.");
        RuleFor(x => x.PositionSec).InclusiveBetween(0, MaxPositionSec);
    }

    private static bool BeWebLink(string? link) =>
        string.IsNullOrWhiteSpace(link)
        || (Uri.TryCreate(link.Trim(), UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp));
}

internal sealed class SubmitReportHandler(IReportStore store, IShortDirectory shorts, ICurrentUser user, TimeProvider clock)
    : ICommandHandler<SubmitReportCommand, ReportReceiptDto>
{
    public async Task<Result<ReportReceiptDto>> Handle(SubmitReportCommand request, CancellationToken cancellationToken)
    {
        if (!await shorts.IsPublishedAsync(request.TargetId, cancellationToken))
        {
            return ModerationErrors.TargetNotFound;
        }

        var now = clock.GetUtcNow();
        var id = await store.SubmitAsync(
            request.TargetType,
            request.TargetId,
            new Report
            {
                Id = Guid.CreateVersion7(now),
                ReporterUserId = user.UserId!.Value,
                Reason = request.Reason,
                Details = Clean(request.Details),
                LinkUrl = Clean(request.LinkUrl),
                PositionSec = request.PositionSec,
                CreatedAt = now,
                UpdatedAt = now,
            },
            cancellationToken);
        return new ReportReceiptDto(id);
    }

    private static string? Clean(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();
}
