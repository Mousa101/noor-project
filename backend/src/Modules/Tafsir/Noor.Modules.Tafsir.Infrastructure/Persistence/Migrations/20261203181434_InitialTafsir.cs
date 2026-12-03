using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Noor.Modules.Tafsir.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialTafsir : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "tafsir");

            migrationBuilder.CreateTable(
                name: "OutboxMessages",
                schema: "tafsir",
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
                name: "Sources",
                schema: "tafsir",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    NameArabic = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Author = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Attribution = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    LicenseUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    PackageId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    PackageVersion = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    PackageSha256 = table.Column<string>(type: "nchar(64)", fixedLength: true, maxLength: 64, nullable: false),
                    ImportedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Sources", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Entries",
                schema: "tafsir",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    SourceId = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    FromVerseId = table.Column<int>(type: "int", nullable: false),
                    ToVerseId = table.Column<int>(type: "int", nullable: false),
                    Text = table.Column<string>(type: "nvarchar(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Entries", x => x.Id);
                    table.CheckConstraint("CK_Entries_VerseRange", "[FromVerseId] >= 1 AND [ToVerseId] >= [FromVerseId] AND [ToVerseId] <= 6236");
                    table.ForeignKey(
                        name: "FK_Entries_Sources_SourceId",
                        column: x => x.SourceId,
                        principalSchema: "tafsir",
                        principalTable: "Sources",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Entries_SourceId_FromVerseId",
                schema: "tafsir",
                table: "Entries",
                columns: new[] { "SourceId", "FromVerseId" },
                unique: true)
                .Annotation("SqlServer:Include", new[] { "ToVerseId" });

            migrationBuilder.CreateIndex(
                name: "IX_OutboxMessages_ProcessedAtUtc_OccurredAtUtc",
                schema: "tafsir",
                table: "OutboxMessages",
                columns: new[] { "ProcessedAtUtc", "OccurredAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Entries",
                schema: "tafsir");

            migrationBuilder.DropTable(
                name: "OutboxMessages",
                schema: "tafsir");

            migrationBuilder.DropTable(
                name: "Sources",
                schema: "tafsir");
        }
    }
}
