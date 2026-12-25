# Bản đồ kiến trúc và định vị file FraudShield

Tài liệu định vị theo cách tổ chức service/layer/feature của mẫu BTC-QLTCDT. Mọi đường dẫn dưới đây tính từ thư mục `fraudshield-dotnet`.

## Backend

Gốc service: `Back-end/src/Services/FraudDetectionService/`.

| Công việc | Vị trí |
|---|---|
| Entity giao dịch | `FraudDetectionService.Domain/Entities/Transaction.cs` |
| Kết quả tự động | `FraudDetectionService.Domain/Entities/Evaluation.cs` |
| Cấu hình luật | `FraudDetectionService.Domain/Entities/RulePolicy.cs` |
| Repository contract | `FraudDetectionService.Domain/Repositories/IFraudRepository.cs` |
| Request, response, feature contract | `FraudDetectionService.Application/Features/Transactions/DTOs/Contracts.cs` |
| AI và HMAC port | `FraudDetectionService.Application/Common/Interfaces/IDetectionAdapters.cs` |
| Analyze command và FluentValidation | `FraudDetectionService.Application/Features/Transactions/Commands/AnalyzeTransactionCommand.cs` |
| Truy vấn danh sách | `FraudDetectionService.Application/Features/Transactions/Queries/GetTransactionsQuery.cs` |
| Điều phối chấm điểm | `FraudDetectionService.Application/Features/Transactions/Services/DetectionService.cs` |
| Tạo đặc trưng | `FraudDetectionService.Application/Features/Transactions/Services/FeatureBuilder.cs` |
| Bộ luật | `FraudDetectionService.Application/Features/Rules/Engine/RuleEngine.cs` |
| Ghi nhận kiểm tra | `FraudDetectionService.Application/Features/Alerts/Commands/ReviewTransactionCommand.cs` |
| Alert/owner/SLA/kết luận và sự kiện | `FraudDetectionService.Domain/Entities/Alert.cs` |
| Contract và workflow Alert | `FraudDetectionService.Application/Features/Alerts/{AlertContracts,AlertWorkflowService}.cs` |
| Lưu, lọc, concurrency và receipt Alert | `FraudDetectionService.Infrastructure/Repositories/AlertRepository.cs` |
| Mapping Alert/event/receipt | `FraudDetectionService.Infrastructure/Persistence/Configurations/AlertConfiguration.cs` |
| Backfill Alert legacy | `FraudDetectionService.Infrastructure/Services/Alerts/AlertBackfill.cs` |
| API Alert và worker SLA | `FraudDetectionService.Api/Controllers/AlertsController.cs`, `Services/AlertSlaWorker.cs` |
| Chế độ đánh giá (RulesOnly/Shadow/Hybrid) | `FraudDetectionService.Domain/Entities/EvaluationModes.cs` |
| Danh sách chặn/tin cậy và quy tắc sinh khi đóng | `FraudDetectionService.Domain/Entities/WatchlistEntry.cs`, `Application/Features/Watchlist/WatchlistService.cs`, `Api/Controllers/WatchlistController.cs` |
| Báo cáo gian lận đến sau | `FraudDetectionService.Domain/Entities/FraudReport.cs`, `Application/Features/Transactions/Commands/ReportFraudCommand.cs` |
| Gom case theo thẻ, số liệu hiệu quả phát hiện | `FraudDetectionService.Infrastructure/Repositories/FraudRepository.cs` (`AddAsync`, `AddFraudReportAsync`, `DetectionStatsAsync`) |
| Mapping Watchlist/FraudReport | `FraudDetectionService.Infrastructure/Persistence/Configurations/WatchlistConfiguration.cs` |
| Hiệu quả theo từng luật (precision, Wilson, bắt riêng) | `FraudDetectionService.Application/Features/Rules/Queries/RuleEffectivenessQuery.cs`, dữ liệu `FraudRepository.LabelledEvaluationsAsync`, UI `Front-end/src/features/rules/_components/rule-effectiveness.tsx` |
| Sửa chính sách | `FraudDetectionService.Application/Features/Rules/Commands/UpdateRulePolicyCommand.cs` |
| Sinh demo | `FraudDetectionService.Application/Features/Demo/Commands/RunDemoCommand.cs` |
| So sánh luật và AI | `FraudDetectionService.Application/Features/Ai/Queries/CompareEvaluationQuery.cs` |
| EF DbContext | `FraudDetectionService.Infrastructure/Persistence/FraudDbContext.cs` |
| EF mapping | `FraudDetectionService.Infrastructure/Persistence/Configurations/{Entity}Configuration.cs` |
| Migration | `FraudDetectionService.Infrastructure/Persistence/Migrations/` |
| Repository implementation | `FraudDetectionService.Infrastructure/Repositories/FraudRepository.cs` |
| HTTP AI adapter | `FraudDetectionService.Infrastructure/Services/Ai/AiClient.cs` |
| HMAC và password | `FraudDetectionService.Infrastructure/Services/Security/Security.cs` |
| API auth | `FraudDetectionService.Api/Controllers/AuthController.cs` |
| Login use case | `FraudDetectionService.Application/Features/Auth/Commands/LoginCommand.cs` |
| API giao dịch, export, review | `FraudDetectionService.Api/Controllers/TransactionsController.cs` |
| API dashboard, rules, AI, demo | `FraudDetectionService.Api/Controllers/OperationsController.cs` |
| DI, auth, rate limit, startup | `FraudDetectionService.Api/Program.cs` |
| Định dạng lỗi 400 `VALIDATION_FAILED` | `FraudDetectionService.Api/Services/ValidationErrors.cs` |
| Danh mục mã quốc gia ISO 3166-1 | `FraudDetectionService.Domain/ValueObjects/CountryCodes.cs` |
| Dấu hiệu RiskSignals (luật thẻ, giá trị, tần suất) | `FraudDetectionService.Application/Features/Transactions/Services/RiskSignalAnalyzer.cs` |
| Proxy AI workspace, ULB, so sánh thuật toán | `FraudDetectionService.Api/Controllers/AiWorkspaceController.cs` |
| SQLite và AI URL | `FraudDetectionService.Api/appsettings.json` |

Quyền: `Back-end/src/Shared/Shared.Security/Permissions/FraudPermissions.cs`. Test: `Back-end/tests/FraudDetectionService.Tests/DetectionTests.cs`; case, danh sách chặn, báo cáo gian lận và chế độ shadow: `CaseWatchlistReportTests.cs`. Cổng áp dụng mô hình Hybrid: `ai-service/hybrid_models.py` (`promotion_checks`), `ai-service/workspace.py`.

Dependency: Domain không tham chiếu layer khác. Application chỉ tham chiếu Domain và thư viện validation. Infrastructure tham chiếu Application và triển khai các port. API tham chiếu Infrastructure để đăng ký DI và Application để gọi use case. Không gọi EF hoặc HttpClient từ Domain.

## Frontend React

| Chức năng | Vị trí từ `Front-end/src/` |
|---|---|
| Layout, điều hướng | `App.tsx` |
| Tổng quan, liên kết thiết bị, nhật ký | `features/dashboard/_components/{overview,device-network,audit-log}.tsx` |
| Đăng nhập | `features/auth/_components/login-form.tsx` |
| Tạo giao dịch | `features/transactions/_components/transaction-form.tsx` |
| Chi tiết và đánh giá | `features/transactions/_components/transaction-detail.tsx` |
| Queue Alert | `features/alerts/_components/alert-queue.tsx` |
| Điều tra, timeline, lệnh Alert | `features/alerts/_components/{alert-inspector,alert-helpers}.tsx` |
| API/kiểu dữ liệu Alert | `features/alerts/_services/services.ts` |
| Cấu hình luật, chế độ đánh giá | `features/rules/_components/rules-form.tsx` |
| Danh sách chặn/tin cậy | `features/watchlist/_components/watchlist-page.tsx` |
| Báo cáo gian lận đến sau | `features/transactions/_components/fraud-report.tsx` |
| AI metrics và so sánh luật/AI | `features/ai/_components/{ai-panel,model-report}.tsx` |
| So sánh thuật toán | `features/ai/_components/algorithm-comparison.tsx` |
| Bộ dữ liệu cá nhân | `features/ai/_components/{ai-workspace,personal-datasets}.tsx` |
| Điểm AI, ngưỡng, yếu tố ảnh hưởng | `features/ai/_components/ai-assessment.tsx` |
| API từng feature | `features/{feature}/_services/services.ts` |
| Ràng buộc UI | `features/{feature}/_schema/schema.ts` |
| HTTP client và DTO dùng chung | `shared/services/api.ts` |
| Badge, empty state | `components/common.tsx` |
| Giao diện responsive | `styles.css` |

React Vite dùng entry `main.tsx`, không phải Next App Router. `_schema` là ràng buộc TypeScript và HTML hiện tại; backend FluentValidation mới là cổng kiểm tra cuối cùng. Giao diện và store dùng React state; không thêm Zustand/SWR/Yup khi chưa có nhu cầu.

## AI và luồng dữ liệu

`ai-service/features.py`: đặc trưng schema 2 (giao dịch thẻ) và baseline. `simulation.py`: bộ sinh giao dịch thẻ mô phỏng. `algorithms.py`: danh mục thuật toán dùng chung. `train.py`: đọc CSV hoặc dữ liệu mô phỏng, chia theo thời gian, huấn luyện (`--algorithm`, mặc định HistGradientBoosting), chọn ngưỡng validation, xuất metrics kèm bootstrap/baseline luật. `compare_card.py`: so sánh thuật toán cho mô hình thẻ qua nhiều seed dữ liệu → `artifacts/card-comparison.json`. `explain.py`: yếu tố ảnh hưởng từng dự đoán. `compare_ulb.py`: so sánh 5 thuật toán trên ULB với cùng quy trình đánh giá. `train_ieee.py`: dữ liệu thật IEEE-CIS (USD), chế độ `raw` (benchmark cột gốc, `artifacts/ieee/`) và `schema2` (ánh xạ sang schema 2, thay mô hình Hybrid). `app.py`: chỉ nạp artifact và suy luận, không huấn luyện trong request. `contracts/feature-v2-fixture.json`: fixture đối chiếu hai ngôn ngữ (C# `CardFeatureTests`, Python `test_features.py`).

Frontend → ASP.NET API → command handler → đặc trưng/bộ luật → AI adapter khi Hybrid → quyết định → repository/SQLite. AI API không ghi DB nghiệp vụ. Không chuyển nhãn review sang pipeline huấn luyện tự động. Gateway riêng, message broker, Keycloak, Redis và Elasticsearch không được thêm chỉ để giống số lượng service trong dự án tham khảo.
