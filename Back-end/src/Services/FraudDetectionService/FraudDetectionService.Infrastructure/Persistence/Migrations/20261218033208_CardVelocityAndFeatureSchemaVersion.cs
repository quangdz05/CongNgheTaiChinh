using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FraudDetectionService.Infrastructure.Persistence.Migrations
{
    /// <summary>
    /// Thêm luật CARD_VELOCITY và phiên bản feature schema của từng đánh giá; sửa hạn mức chính sách còn sót ở VND.
    /// Không sửa AddCardTransactionFields/SwitchToUsd vì có thể đã áp dụng trên database demo.
    /// </summary>
    public partial class CardVelocityAndFeatureSchemaVersion : Migration
    {
        /// <summary>Hạn mức USD hợp lý của đề tài không vượt mức này; giá trị lớn hơn là VND chưa quy đổi.</summary>
        private const string VndThreshold = "100000";
        private const string MigrationActor = "migration:CardVelocityAndFeatureSchemaVersion";
        // DateTimeOffset được lưu bằng UtcTicks (UtcTicksConverter).
        private const string NowTicks = "(CAST(strftime('%s','now') AS INTEGER) * 10000000 + 621355968000000000)";

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "CardVelocityCount",
                table: "Policies",
                type: "INTEGER",
                nullable: false,
                defaultValue: 6);

            // Bản ghi cũ mặc định schema "1"; FeaturesJson có đặc trưng thẻ (cardTxCount1h) là schema "2".
            migrationBuilder.AddColumn<string>(
                name: "FeatureSchemaVersion",
                table: "Evaluations",
                type: "TEXT",
                maxLength: 16,
                nullable: false,
                defaultValue: "1");
            migrationBuilder.Sql("UPDATE Evaluations SET FeatureSchemaVersion = '2' WHERE instr(FeaturesJson, '\"cardTxCount1h\"') > 0;");

            // SwitchToUsd chỉ quy đổi khi HighAmount >= 1.000.000, nên CnpReviewAmount (mặc định 5.000.000 VND) và CriticalAmount
            // có thể còn ở VND. Quy đổi từng cột độc lập theo 25.000 VND/USD. HighAmount chỉ quy đổi khi CnpReviewAmount cũng còn VND
            // (cả dòng chưa từng được quy đổi), tránh chia nhầm hạn mức USD lớn do quản trị viên đặt.
            var cnpVnd = $"CAST(CnpReviewAmount AS REAL) > {VndThreshold}";
            var criticalVnd = $"CAST(CriticalAmount AS REAL) > {VndThreshold}";
            var highVnd = $"CAST(HighAmount AS REAL) > {VndThreshold} AND {cnpVnd}";
            static string Usd(string column) => $"printf('%.2f', CAST({column} AS REAL) / 25000.0)";
            migrationBuilder.Sql($"""
                INSERT INTO Audits (Actor, Action, Details, At)
                SELECT '{MigrationActor}', 'POLICY_MIGRATED',
                    'Tự động quy đổi hạn mức chính sách còn ở VND sang USD (25.000 VND/USD), phiên bản ' || Version || ' -> ' || (Version + 1)
                    || ': HighAmount ' || HighAmount || CASE WHEN {highVnd} THEN ' -> ' || {Usd("HighAmount")} ELSE ' (giữ nguyên)' END
                    || '; CriticalAmount ' || CriticalAmount || CASE WHEN {criticalVnd} THEN ' -> ' || {Usd("CriticalAmount")} ELSE ' (giữ nguyên)' END
                    || '; CnpReviewAmount ' || CnpReviewAmount || CASE WHEN {cnpVnd} THEN ' -> ' || {Usd("CnpReviewAmount")} ELSE ' (giữ nguyên)' END
                    || '. Giao dịch và snapshot đánh giá cũ không đổi.',
                    {NowTicks}
                FROM Policies WHERE {cnpVnd} OR {criticalVnd};
                """);
            migrationBuilder.Sql($"""
                UPDATE Policies SET
                    HighAmount = CASE WHEN {highVnd} THEN {Usd("HighAmount")} ELSE HighAmount END,
                    CriticalAmount = CASE WHEN {criticalVnd} THEN {Usd("CriticalAmount")} ELSE CriticalAmount END,
                    CnpReviewAmount = CASE WHEN {cnpVnd} THEN {Usd("CnpReviewAmount")} ELSE CnpReviewAmount END,
                    Version = Version + 1,
                    UpdatedBy = '{MigrationActor}'
                WHERE {cnpVnd} OR {criticalVnd};
                """);
            // Giao dịch cũ không phải USD (VND) được giữ nguyên, kể cả MerchantCountry thời VND: giao dịch là bất biến.
            // Cờ xuyên biên giới chỉ được tính cho giao dịch USD mới (FeatureBuilder/RiskSignalAnalyzer chạy trên giao dịch hiện tại).
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Việc quy đổi VND -> USD và dòng Audit POLICY_MIGRATED được giữ lại khi rollback: chính sách đã tăng phiên bản,
            // các đánh giá sau đó lưu snapshot theo USD, và audit là nhật ký chỉ ghi thêm.
            migrationBuilder.DropColumn(
                name: "CardVelocityCount",
                table: "Policies");

            migrationBuilder.DropColumn(
                name: "FeatureSchemaVersion",
                table: "Evaluations");
        }
    }
}
