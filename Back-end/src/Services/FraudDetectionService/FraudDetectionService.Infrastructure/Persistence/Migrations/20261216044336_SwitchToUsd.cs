using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FraudDetectionService.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class SwitchToUsd : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "MerchantCountry",
                table: "Transactions",
                type: "TEXT",
                maxLength: 2,
                nullable: false,
                defaultValue: "US",
                oldClrType: typeof(string),
                oldType: "TEXT",
                oldMaxLength: 2,
                oldDefaultValue: "VN");

            // Hệ thống chuyển từ VND sang USD (khớp dữ liệu IEEE-CIS). Hạn mức tiền của chính sách đang dùng được quy đổi
            // một lần theo tỷ giá cố định 25.000 VND/USD và tăng phiên bản; giao dịch và snapshot đánh giá cũ giữ nguyên (bất biến).
            migrationBuilder.Sql("""
                UPDATE Policies SET
                    HighAmount = printf('%.2f', CAST(HighAmount AS REAL) / 25000.0),
                    CriticalAmount = printf('%.2f', CAST(CriticalAmount AS REAL) / 25000.0),
                    CnpReviewAmount = printf('%.2f', CAST(CnpReviewAmount AS REAL) / 25000.0),
                    Version = Version + 1,
                    UpdatedBy = 'migration:SwitchToUsd'
                WHERE CAST(HighAmount AS REAL) >= 1000000;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "MerchantCountry",
                table: "Transactions",
                type: "TEXT",
                maxLength: 2,
                nullable: false,
                defaultValue: "VN",
                oldClrType: typeof(string),
                oldType: "TEXT",
                oldMaxLength: 2,
                oldDefaultValue: "US");
        }
    }
}
