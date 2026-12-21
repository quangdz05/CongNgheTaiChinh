using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FraudDetectionService.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddCardTransactionFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CardHash",
                table: "Transactions",
                type: "TEXT",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Channel",
                table: "Transactions",
                type: "TEXT",
                maxLength: 20,
                nullable: false,
                defaultValue: "CARD_PRESENT");

            migrationBuilder.AddColumn<string>(
                name: "MerchantCountry",
                table: "Transactions",
                type: "TEXT",
                maxLength: 2,
                nullable: false,
                defaultValue: "VN");

            migrationBuilder.AddColumn<bool>(
                name: "ThreeDsVerified",
                table: "Transactions",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "CardEnabled",
                table: "Policies",
                type: "INTEGER",
                nullable: false,
                defaultValue: true);

            // Chính sách đang có nhận giá trị mặc định của nhóm dấu hiệu thẻ (giống RulePolicy).
            migrationBuilder.AddColumn<int>(
                name: "CardTestingCount",
                table: "Policies",
                type: "INTEGER",
                nullable: false,
                defaultValue: 4);

            migrationBuilder.AddColumn<int>(
                name: "CardsPerDevice",
                table: "Policies",
                type: "INTEGER",
                nullable: false,
                defaultValue: 3);

            migrationBuilder.AddColumn<decimal>(
                name: "CnpReviewAmount",
                table: "Policies",
                type: "TEXT",
                nullable: false,
                defaultValue: 5000000m);

            migrationBuilder.CreateIndex(
                name: "IX_Transactions_CardHash_Timestamp",
                table: "Transactions",
                columns: new[] { "CardHash", "Timestamp" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Transactions_CardHash_Timestamp",
                table: "Transactions");

            migrationBuilder.DropColumn(
                name: "CardHash",
                table: "Transactions");

            migrationBuilder.DropColumn(
                name: "Channel",
                table: "Transactions");

            migrationBuilder.DropColumn(
                name: "MerchantCountry",
                table: "Transactions");

            migrationBuilder.DropColumn(
                name: "ThreeDsVerified",
                table: "Transactions");

            migrationBuilder.DropColumn(
                name: "CardEnabled",
                table: "Policies");

            migrationBuilder.DropColumn(
                name: "CardTestingCount",
                table: "Policies");

            migrationBuilder.DropColumn(
                name: "CardsPerDevice",
                table: "Policies");

            migrationBuilder.DropColumn(
                name: "CnpReviewAmount",
                table: "Policies");
        }
    }
}
