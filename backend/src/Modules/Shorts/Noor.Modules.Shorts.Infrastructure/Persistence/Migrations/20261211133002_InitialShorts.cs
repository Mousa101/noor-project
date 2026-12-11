using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Noor.Modules.Shorts.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialShorts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "shorts");

            migrationBuilder.CreateTable(
                name: "OutboxMessages",
                schema: "shorts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Type = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    Content = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    OccurredAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false),
                    ProcessedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true),
                    Attempts = table.Column<int>(type: "int", nullable: false),
                    Error = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OutboxMessages", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Series",
                schema: "shorts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OwnerUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Title = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    Badge = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    TopicCode = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    IsFeatured = table.Column<bool>(type: "bit", nullable: false),
                    IsPublished = table.Column<bool>(type: "bit", nullable: false),
                    IsTestData = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Series", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Shorts",
                schema: "shorts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatorUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    IsRestricted = table.Column<bool>(type: "bit", nullable: false),
                    PublishedRevisionId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    DurationMs = table.Column<int>(type: "int", nullable: false),
                    Width = table.Column<int>(type: "int", nullable: false),
                    Height = table.Column<int>(type: "int", nullable: false),
                    SubmittedAt = table.Column<DateTimeOffset>(type: "datetimeoffset(3)", precision: 3, nullable: false),
                    PublishedAt = table.Column<DateTimeOffset>(type: "datetimeoffset(3)", precision: 3, nullable: true),
                    RemovedAt = table.Column<DateTimeOffset>(type: "datetimeoffset(3)", precision: 3, nullable: true),
                    PickedAt = table.Column<DateTimeOffset>(type: "datetimeoffset(3)", precision: 3, nullable: true),
                    ViewCount = table.Column<long>(type: "bigint", nullable: false),
                    IsTestData = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Shorts", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "MediaAssets",
                schema: "shorts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ShortId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    StorageKey = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                    ContentType = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MediaAssets", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MediaAssets_Shorts_ShortId",
                        column: x => x.ShortId,
                        principalSchema: "shorts",
                        principalTable: "Shorts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SeriesItems",
                schema: "shorts",
                columns: table => new
                {
                    SeriesId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ShortId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Position = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SeriesItems", x => new { x.SeriesId, x.ShortId });
                    table.ForeignKey(
                        name: "FK_SeriesItems_Series_SeriesId",
                        column: x => x.SeriesId,
                        principalSchema: "shorts",
                        principalTable: "Series",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_SeriesItems_Shorts_ShortId",
                        column: x => x.ShortId,
                        principalSchema: "shorts",
                        principalTable: "Shorts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ShortRevisions",
                schema: "shorts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ShortId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    FromVerseId = table.Column<int>(type: "int", nullable: false),
                    ToVerseId = table.Column<int>(type: "int", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    ReciterName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    Riwayah = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    TopicCode = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ShortRevisions", x => x.Id);
                    table.CheckConstraint("CK_ShortRevisions_VerseRange", "[FromVerseId] >= 1 AND [ToVerseId] >= [FromVerseId] AND [ToVerseId] <= 6236");
                    table.ForeignKey(
                        name: "FK_ShortRevisions_Shorts_ShortId",
                        column: x => x.ShortId,
                        principalSchema: "shorts",
                        principalTable: "Shorts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_MediaAssets_ShortId_Kind",
                schema: "shorts",
                table: "MediaAssets",
                columns: new[] { "ShortId", "Kind" });

            migrationBuilder.CreateIndex(
                name: "IX_OutboxMessages_ProcessedAtUtc_OccurredAtUtc",
                schema: "shorts",
                table: "OutboxMessages",
                columns: new[] { "ProcessedAtUtc", "OccurredAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_SeriesItems_SeriesId_Position",
                schema: "shorts",
                table: "SeriesItems",
                columns: new[] { "SeriesId", "Position" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SeriesItems_ShortId",
                schema: "shorts",
                table: "SeriesItems",
                column: "ShortId");

            migrationBuilder.CreateIndex(
                name: "IX_ShortRevisions_FromVerseId_ToVerseId",
                schema: "shorts",
                table: "ShortRevisions",
                columns: new[] { "FromVerseId", "ToVerseId" });

            migrationBuilder.CreateIndex(
                name: "IX_ShortRevisions_ShortId",
                schema: "shorts",
                table: "ShortRevisions",
                column: "ShortId");

            migrationBuilder.CreateIndex(
                name: "IX_Shorts_CreatorUserId_Status_PublishedAt",
                schema: "shorts",
                table: "Shorts",
                columns: new[] { "CreatorUserId", "Status", "PublishedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_Shorts_PickedAt",
                schema: "shorts",
                table: "Shorts",
                column: "PickedAt",
                filter: "[PickedAt] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Shorts_Status_PublishedAt",
                schema: "shorts",
                table: "Shorts",
                columns: new[] { "Status", "PublishedAt" })
                .Annotation("SqlServer:Include", new[] { "CreatorUserId", "ViewCount" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MediaAssets",
                schema: "shorts");

            migrationBuilder.DropTable(
                name: "OutboxMessages",
                schema: "shorts");

            migrationBuilder.DropTable(
                name: "SeriesItems",
                schema: "shorts");

            migrationBuilder.DropTable(
                name: "ShortRevisions",
                schema: "shorts");

            migrationBuilder.DropTable(
                name: "Series",
                schema: "shorts");

            migrationBuilder.DropTable(
                name: "Shorts",
                schema: "shorts");
        }
    }
}
