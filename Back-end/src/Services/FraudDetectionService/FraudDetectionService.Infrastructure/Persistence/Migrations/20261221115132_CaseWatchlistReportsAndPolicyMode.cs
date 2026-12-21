using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FraudDetectionService.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CaseWatchlistReportsAndPolicyMode : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "EvaluationMode",
                table: "Policies",
                type: "TEXT",
                maxLength: 16,
                nullable: false,
                defaultValue: "RulesOnly");

            // Bản ghi cũ: chế độ do người gửi giao dịch chọn. Không tính lại hay sửa quyết định cũ.
            migrationBuilder.AddColumn<string>(
                name: "ModeSource",
                table: "Evaluations",
                type: "TEXT",
                maxLength: 16,
                nullable: false,
                defaultValue: "Request");

            migrationBuilder.CreateTable(
                name: "AlertLinkedTransactions",
                columns: table => new
                {
                    AlertId = table.Column<Guid>(type: "TEXT", nullable: false),
                    TransactionId = table.Column<Guid>(type: "TEXT", nullable: false),
                    LinkedAt = table.Column<long>(type: "INTEGER", nullable: false),
                    Reason = table.Column<string>(type: "TEXT", maxLength: 32, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AlertLinkedTransactions", x => new { x.AlertId, x.TransactionId });
                    table.ForeignKey(
                        name: "FK_AlertLinkedTransactions_Alerts_AlertId",
                        column: x => x.AlertId,
                        principalTable: "Alerts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_AlertLinkedTransactions_Transactions_TransactionId",
                        column: x => x.TransactionId,
                        principalTable: "Transactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "FraudReports",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    TransactionId = table.Column<Guid>(type: "TEXT", nullable: false),
                    Source = table.Column<string>(type: "TEXT", maxLength: 32, nullable: false),
                    Reference = table.Column<string>(type: "TEXT", maxLength: 100, nullable: false),
                    Notes = table.Column<string>(type: "TEXT", maxLength: 1000, nullable: false),
                    ReportedAt = table.Column<long>(type: "INTEGER", nullable: false),
                    CreatedAt = table.Column<long>(type: "INTEGER", nullable: false),
                    CreatedByUserId = table.Column<int>(type: "INTEGER", nullable: false),
                    AlertId = table.Column<Guid>(type: "TEXT", nullable: false),
                    DecisionAtReport = table.Column<string>(type: "TEXT", maxLength: 16, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FraudReports", x => x.Id);
                    table.ForeignKey(
                        name: "FK_FraudReports_Alerts_AlertId",
                        column: x => x.AlertId,
                        principalTable: "Alerts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_FraudReports_Transactions_TransactionId",
                        column: x => x.TransactionId,
                        principalTable: "Transactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_FraudReports_Users_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Watchlist",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    Kind = table.Column<string>(type: "TEXT", maxLength: 16, nullable: false),
                    ValueHash = table.Column<string>(type: "TEXT", maxLength: 160, nullable: false),
                    ListType = table.Column<string>(type: "TEXT", maxLength: 16, nullable: false),
                    Reason = table.Column<string>(type: "TEXT", maxLength: 500, nullable: false),
                    SourceAlertId = table.Column<Guid>(type: "TEXT", nullable: true),
                    CreatedByUserId = table.Column<int>(type: "INTEGER", nullable: true),
                    CreatedAt = table.Column<long>(type: "INTEGER", nullable: false),
                    ExpiresAt = table.Column<long>(type: "INTEGER", nullable: true),
                    RevokedAt = table.Column<long>(type: "INTEGER", nullable: true),
                    RevokedByUserId = table.Column<int>(type: "INTEGER", nullable: true),
                    RevokeReason = table.Column<string>(type: "TEXT", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Watchlist", x => x.Id);
                    table.CheckConstraint("CK_Watchlist_Kind", "Kind IN ('Card','Device','CardDevice')");
                    table.CheckConstraint("CK_Watchlist_List", "ListType IN ('Block','Trust')");
                    table.ForeignKey(
                        name: "FK_Watchlist_Alerts_SourceAlertId",
                        column: x => x.SourceAlertId,
                        principalTable: "Alerts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Watchlist_Users_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Watchlist_Users_RevokedByUserId",
                        column: x => x.RevokedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AlertLinkedTransactions_TransactionId",
                table: "AlertLinkedTransactions",
                column: "TransactionId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_FraudReports_AlertId",
                table: "FraudReports",
                column: "AlertId");

            migrationBuilder.CreateIndex(
                name: "IX_FraudReports_CreatedByUserId",
                table: "FraudReports",
                column: "CreatedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_FraudReports_TransactionId",
                table: "FraudReports",
                column: "TransactionId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Watchlist_CreatedByUserId",
                table: "Watchlist",
                column: "CreatedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_Watchlist_Kind_ValueHash_RevokedAt",
                table: "Watchlist",
                columns: new[] { "Kind", "ValueHash", "RevokedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_Watchlist_RevokedByUserId",
                table: "Watchlist",
                column: "RevokedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_Watchlist_SourceAlertId",
                table: "Watchlist",
                column: "SourceAlertId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AlertLinkedTransactions");

            migrationBuilder.DropTable(
                name: "FraudReports");

            migrationBuilder.DropTable(
                name: "Watchlist");

            migrationBuilder.DropColumn(
                name: "EvaluationMode",
                table: "Policies");

            migrationBuilder.DropColumn(
                name: "ModeSource",
                table: "Evaluations");
        }
    }
}
