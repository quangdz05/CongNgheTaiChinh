# Triển khai RiskSignals và ngưỡng AI theo mô hình

> Báo cáo dưới đây ghi trạng thái lúc sửa mã nguồn. Sau đó người dùng đã cho phép áp dụng migration, train và cập nhật cả hai môi trường; xem [báo cáo triển khai thực tế](AI_THRESHOLD_DEPLOYMENT.md).

## Kết quả

Giao dịch mới: kiểm tra dữ liệu/idempotency → tạo đặc trưng từ lịch sử trước giao dịch → đánh giá RiskSignals → Hybrid luôn gọi AI, kể cả khi luật yêu cầu kiểm tra → quyết định REVIEW nếu luật yêu cầu, AI đạt/vượt ngưỡng validation hoặc AI không khả dụng; còn lại ALLOW → lưu snapshot bất biến. RulesOnly không gọi AI. Không trộn điểm và không tự BLOCK trong luồng mới.

Ngưỡng, điểm và phiên bản lấy từ cùng bundle mô hình. Snapshot AI được lưu kể cả khi điểm dưới ngưỡng và không có MODEL_SIGNAL. Thiếu ngưỡng hợp lệ dẫn tới fallback REVIEW với MlScore=null. Ngưỡng trong RulePolicy không còn quyết định kết quả mới.

Pipeline huấn luyện VND mới chọn ngưỡng tối đa F1 trên validation tại các điểm số phân biệt, hòa chọn ngưỡng cao nhất, khóa trước khi đo test. Báo cáo ghi rõ phương pháp và tỷ lệ yêu cầu kiểm tra AI, bỏ báo cáo trộn 50/50. Chưa chạy huấn luyện hoặc tạo artifact mới.

## File đã sửa/thêm

Đường dẫn sau tính từ thư mục gốc repository.

### Python AI

- `ai-service/thresholds.py` (mới): chọn ngưỡng F1 và đọc/kiểm tra metadata ngưỡng.
- `ai-service/train.py`: sử dụng ngưỡng F1 mới, lưu provenance và reviewRate, bỏ metrics trộn điểm.
- `ai-service/app.py`: trả điểm/ngưỡng/phương pháp/phiên bản từ cùng bundle; health/predict báo không khả dụng khi ngưỡng sai.
- `ai-service/hybrid_models.py`: kiểm tra ngưỡng khi áp dụng hoặc nạp mô hình đã chọn.
- `ai-service/tests/test_thresholds.py` (mới): tối ưu F1, hòa, validation không hợp lệ và provenance.
- `ai-service/tests/test_hybrid_models.py`: mock bundle có ngưỡng, đổi mô hình và ngưỡng, reload, thiếu ngưỡng và kích hoạt thất bại.

### Backend

Tiền tố service: `Back-end/src/Services/FraudDetectionService/`.

- `FraudDetectionService.Application/Features/Transactions/DTOs/Contracts.cs`: AiPrediction chứa ngưỡng/phương pháp và kiểm tra tính hợp lệ; EvaluationView trả snapshot.
- `FraudDetectionService.Application/Features/Transactions/Services/DetectionService.cs`: RiskSignals cho giao dịch mới, gọi AI đầy đủ trong Hybrid, lưu snapshot, giữ idempotency.
- `FraudDetectionService.Application/Features/Transactions/Services/RiskSignalAnalyzer.cs`: dùng ngưỡng mô hình và ghi bằng chứng tương ứng.
- `FraudDetectionService.Application/Features/Ai/Queries/CompareEvaluationQuery.cs`: so sánh bằng AI/ngưỡng hiện tại và luật gốc; LegacyScore chỉ đọc lịch sử, không trộn lại.
- `FraudDetectionService.Application/Features/Rules/Commands/UpdateRulePolicyCommand.cs`: ngưỡng điểm chính sách chỉ còn thuộc dữ liệu LegacyScore.
- `FraudDetectionService.Domain/Entities/Evaluation.cs`: AiAssessmentJson nullable.
- `FraudDetectionService.Infrastructure/Services/Ai/AiClient.cs`: loại phản hồi AI thiếu/sai ngưỡng hoặc provenance.
- `FraudDetectionService.Infrastructure/Persistence/Migrations/20261113090000_AddAiAssessmentSnapshot.cs` (mới): bổ sung cột snapshot nullable, không sửa dữ liệu cũ.
- `FraudDetectionService.Infrastructure/Persistence/Migrations/20261113090000_AddAiAssessmentSnapshot.Designer.cs` (mới): target model migration.
- `FraudDetectionService.Infrastructure/Persistence/Migrations/FraudDbContextModelSnapshot.cs`: đồng bộ schema mới.

### Test backend

Tiền tố: `Back-end/tests/FraudDetectionService.Tests/`.

- `ModelThresholdTests.cs` (mới): biên ngưỡng, fallback, adapter HTTP, policy threshold bị bỏ qua, snapshot/replay/compare và LegacyScore.
- `DetectionTests.cs`: dùng chính sách RiskSignals cho đánh giá mới, xác nhận luật REVIEW vẫn gọi AI.
- `RiskSignalTests.cs`: contract ngưỡng mới.
- `ReviewRegressionTests.cs`: xác nhận so sánh LegacyScore không tính lại điểm lịch sử.
- `DemoTests.cs`: seed chính sách RiskSignals.
- `AlertWorkflowTests.cs`: seed chính sách mới; xác nhận migration giữ snapshot lịch sử là null.

### Frontend và tài liệu

- `Front-end/src/shared/services/api.ts`: chỉ mở rộng DTO AiAssessment/Evaluation.
- `Front-end/src/features/rules/_components/rules-form.tsx`: bỏ nhập/copy ngưỡng AI; giải thích ngưỡng đi cùng mô hình.
- `Front-end/src/features/transactions/_components/transaction-detail.tsx`: hiện điểm và ngưỡng snapshot, phiên bản, phương pháp; lịch sử thiếu snapshot không tự điền.
- `Front-end/src/features/ai/_components/ai-panel.tsx`: hiển thị ngưỡng lần so sánh, phân biệt LegacyScore đã lưu.
- `Front-end/src/features/ai/_components/ai-workspace.tsx`: mô tả ngưỡng tự đi cùng mô hình.
- `README.md`: cập nhật hành vi, phương pháp, tương thích artifact và lưu ý triển khai.
- `docs/AI_THRESHOLD_IMPLEMENTATION.md` (mới): báo cáo này.

## Build/test

Các lệnh chạy từ gốc repo, trừ npm chạy tại Front-end.

1. `dotnet build FraudShield.Clean.slnx`: lượt thông thường không hoàn tất do hạn chế môi trường; lượt chẩn đoán xác nhận DLL output API đang bị tiến trình chạy khóa. Không dừng API của người dùng.
2. Build dùng output tạm riêng, tắt compiler server và MSBuild song song:

```powershell
dotnet build FraudShield.Clean.slnx --no-restore -m:1 /nodeReuse:false -p:UseSharedCompilation=false "-p:BaseOutputPath=$env:TEMP\fraudshield-threshold-build\"
```

Kết quả: thành công, 0 warning, 0 error.

3. Test bằng output đã build:

```powershell
dotnet test FraudShield.Clean.slnx --no-build --no-restore -m:1 "-p:BaseOutputPath=$env:TEMP\fraudshield-threshold-build\"
```

Kết quả: 114 passed, 0 failed, 0 skipped. Bao gồm migration trên database tạm, kiểm tra model không còn pending schema changes và dữ liệu lịch sử không đổi.

4. Python:

```powershell
.venv\Scripts\python.exe -m pytest ai-service\tests -q -k "not personal_dataset_training_and_prediction_are_isolated"
```

Kết quả: 38 passed, 1 skipped, 1 deselected. Skip: test cần artifact thật; test được cô lập khỏi artifact thật. Deselected: test gọi train.py qua subprocess, không chạy theo AGENTS.md. Có 1 cảnh báo thư viện FastAPI/Starlette về httpx đã deprecated; không thêm hoặc đổi package. Lượt sandbox lỗi quyền thư mục tạm; lượt ngoài sandbox thành công với các fixture cô lập artifact.

5. `npm run build` tại Front-end: thành công cả TypeScript và Vite. Lượt sandbox bị spawn EPERM của esbuild; lượt ngoài sandbox thành công.
6. `git diff --check`: không có lỗi whitespace.

## Chưa thực hiện và lưu ý triển khai

- Chưa áp dụng migration trên database thật, chưa deploy/restart API hoặc AI, chưa chạy train.py, không mở cổng hay chạy script integration/regression/start.
- Khi triển khai phải có schema của migration mới. Chính sách môi trường còn LegacyScore phải được Admin chuyển qua RiskSignals bằng luồng quản trị; không tự sửa DB. Giao dịch cũ/replay vẫn đọc được.
- Artifact cũ có validationMetrics.threshold hợp lệ vẫn được dùng, ghi saved_validation_threshold_legacy để không bịa thông tin chọn ngưỡng. Muốn có thuật toán chọn ngưỡng và metadata mới cần train offline trong bước được cho phép. Artifact thiếu ngưỡng khiến AI không khả dụng, Hybrid REVIEW.
- Điểm chưa hiệu chuẩn thành xác suất gian lận; chưa có kiểm định dữ liệu thật hoặc metrics toàn bộ Hybrid. Các tham số luật vẫn cần backtest riêng. F1 là mục tiêu thực nghiệm của đồ án, không phải chuẩn kinh doanh phổ quát.
- Không đọc/sửa .env, database thật, ai-service/artifacts hoặc ai-service/data; không thay đặc trưng/fixture, package, shared backend, Program.cs hay DbContext; không commit/push/tạo branch.
