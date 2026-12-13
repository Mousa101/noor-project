using Microsoft.EntityFrameworkCore;
using Noor.Modules.Moderation.Application;
using Noor.Modules.Moderation.Domain;

namespace Noor.Modules.Moderation.Infrastructure;

internal sealed class ReportStore(ModerationDb db) : IReportStore
{
    /// <summary>Two first reports at the same moment collide on a unique index; the loser finds the row on its retry.</summary>
    private const int Attempts = 3;

    public async Task<Guid> SubmitAsync(string targetType, Guid targetId, Report report, CancellationToken cancellationToken)
    {
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                return await db.Database.CreateExecutionStrategy().ExecuteAsync(ct => TrySubmitAsync(targetType, targetId, report, ct), cancellationToken);
            }
            catch (DbUpdateException) when (attempt < Attempts)
            {
                // Retry with the other request's rows in place.
            }
        }
    }

    private async Task<Guid> TrySubmitAsync(string targetType, Guid targetId, Report report, CancellationToken cancellationToken)
    {
        db.ChangeTracker.Clear();
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var priority = ReportReasons.PriorityOf(report.Reason);

        var caseId = await db.Cases
            .Where(c => c.TargetType == targetType && c.TargetId == targetId && c.ResolvedAt == null)
            .Select(c => (Guid?)c.Id)
            .FirstOrDefaultAsync(cancellationToken);
        if (caseId is null)
        {
            caseId = Guid.CreateVersion7(report.CreatedAt);
            db.Cases.Add(new ReportCase { Id = caseId.Value, TargetType = targetType, TargetId = targetId, HighestPriority = priority, OpenedAt = report.CreatedAt });
            await db.SaveChangesAsync(cancellationToken);
        }

        var id = report.Id;
        var existing = await db.Reports.FirstOrDefaultAsync(r => r.CaseId == caseId && r.ReporterUserId == report.ReporterUserId, cancellationToken);
        if (existing is null)
        {
            report.CaseId = caseId.Value;
            db.Reports.Add(report);
            await db.SaveChangesAsync(cancellationToken);
            await db.Cases.Where(c => c.Id == caseId)
                .ExecuteUpdateAsync(u => u.SetProperty(c => c.ReporterCount, c => c.ReporterCount + 1), cancellationToken);
        }
        else
        {
            id = existing.Id;
            existing.Reason = report.Reason;
            existing.Details = report.Details;
            existing.LinkUrl = report.LinkUrl;
            existing.PositionSec = report.PositionSec;
            existing.UpdatedAt = report.UpdatedAt;
            await db.SaveChangesAsync(cancellationToken);
        }

        // A case never becomes less urgent because someone changed their report.
        await db.Cases.Where(c => c.Id == caseId && c.HighestPriority < priority)
            .ExecuteUpdateAsync(u => u.SetProperty(c => c.HighestPriority, priority), cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return id;
    }
}
