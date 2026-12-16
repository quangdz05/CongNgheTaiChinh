# Cập nhật hệ thống sang RiskSignals và ngưỡng F1 — 13/11/2026

## Đã áp dụng

Cập nhật cả local (frontend 5173, API 5080, AI 8001) và demo chia sẻ (API 18080, AI 18001). Backend dùng bản publish tại `test-results/threshold-rollout-20261113/app`; frontend local Vite đọc source mới, demo phục vụ dist mới. Tunnel và URL demo hiện có giữ nguyên.

- Migration: `20261113090000_AddAiAssessmentSnapshot`, được EF áp dụng lúc startup trên cả hai DB đã sao lưu.
- Local chuyển policy LegacyScore v1 → RiskSignals v2 qua PUT /api/rules bằng Admin, giữ nhật ký quản trị. Demo vốn là RiskSignals v3 nên không sửa policy.
- Đã train offline trên cùng 6.000 giao dịch mô phỏng, seed 42; SHA256 dữ liệu trùng mô hình trước. Chia theo thời gian 3600 train / 1200 validation / 1200 test.
- Model: `hgb-20261113T080720Z`.
- Ngưỡng: `0.5917327258753871`, tối đa F1 trên validation, so sánh >=, hòa chọn ngưỡng cao nhất; metadata `validation_f1_unique_scores`.
- Cả AI local và AI demo đã nạp model/ngưỡng này. Không có snapshot chọn model riêng đang ghi đè default. ULB giữ nguyên `ulb-hgb-20261112T022851Z`.

## Kết quả model trên test độc lập

| Chỉ số | Giá trị |
|---|---:|
| Precision | 0.6442307692 |
| Recall | 0.7282608696 |
| F1 | 0.6836734694 |
| Average precision | 0.5560200660 |
| ROC AUC | 0.8779822634 |
| Tỷ lệ yêu cầu kiểm tra của AI | 0.0866666667 |

Confusion matrix [[TN, FP], [FN, TP]] = [[1071, 37], [25, 67]]. Đây là benchmark AI trên dữ liệu mô phỏng, chưa phải kiểm định vận hành hoặc toàn bộ Hybrid.

## Sao lưu và đối soát

Backup tại `test-results/threshold-rollout-20261113/backups/`: hai database trước migration, model.joblib, metrics.json, CSV huấn luyện cũ và runtime demo cũ. Backup SQLite được tạo bằng backup API và kiểm tra integrity. Không xóa backup hoặc dữ liệu lịch sử.

Sau triển khai, SHA256 các cột gốc của toàn bộ 109 evaluation local và 199 evaluation demo vẫn trùng bản trước. Snapshot của bản ghi cũ giữ null. Kiểm tra integrity cả hai DB đạt `ok`.

Đã tạo và giữ lại **2 giao dịch kiểm chứng mỗi môi trường** (1 RulesOnly, 1 Hybrid), có userId tiền tố `ROLLOUT-CHECK-` và merchant `Rollout verification`. Tổng sau kiểm chứng: local 111 giao dịch, demo 201 giao dịch. Không dùng những giao dịch này làm dữ liệu train. Các ID và snapshot kiểm chứng nằm trong `test-results/threshold-rollout-20261113/http-verification.json`.

## Kiểm tra đã chạy

- `python ai-service/train.py --synthetic --samples 6000 --seed 42 --output-dir test-results/threshold-rollout-20261113/model`: thành công; sau đó kiểm tra artifact/schema/ngưỡng và dữ liệu SHA256 trước khi áp dụng. Lượt sandbox ban đầu lỗi quyền pipe sklearn; chạy ngoài sandbox thành công.
- `dotnet publish Back-end/src/Services/FraudDetectionService/FraudDetectionService.Api -c Release -o test-results/threshold-rollout-20261113/app --no-restore --disable-build-servers -m:1 -p:UseSharedCompilation=false`: thành công.
- `npm run build` tại Front-end: thành công.
- `.venv/Scripts/python.exe -m pytest ai-service/tests -q`: 39 passed, 1 skipped (test artifact thật không có trong fixture cô lập). 1 cảnh báo deprecation có sẵn FastAPI/Starlette/httpx.
- Kiểm tra HTTP thực trên cả hai môi trường: policy RiskSignals; AI Ready; metrics đúng phiên bản/phương pháp; RulesOnly Disabled + không có điểm AI; Hybrid Available + snapshot đầy đủ; quyết định đúng luật HOẶC điểm >= ngưỡng; chi tiết trả đúng snapshot; replay giống hệt; xung đột nội dung trả 409.
- Kiểm tra URL demo công khai /health = healthy; index giống dist hiện tại; frontend local /health proxy = healthy.
- Các test .NET của bản triển khai đã đạt 114/114 ở bước triển khai mã nguồn trước; lần rollout không đổi code backend.

## File/artifact thay đổi trong lần rollout

- `ai-service/artifacts/model.joblib`, `ai-service/artifacts/metrics.json`: model và metadata mới.
- `ai-service/data/training_transactions.csv`: bộ mô phỏng có cùng dấu vân tay được giữ đồng bộ với model.
- Hai database ứng dụng: thêm cột snapshot và lịch sử migration; local thêm phiên bản policy/audit qua API; mỗi môi trường thêm 2 giao dịch kiểm chứng.
- `test-results/public-demo/runtime.json`: PID/API path và thời điểm triển khai; giữ tunnel.
- `test-results/threshold-rollout-20261113/`: bản publish, model staging, backup, before.json, after.json, HTTP verification, local-runtime.json và log vận hành.
- `docs/AI_THRESHOLD_DEPLOYMENT.md`: báo cáo này.
- `docs/AI_THRESHOLD_IMPLEMENTATION.md`: thêm liên kết trạng thái rollout.

Không đọc/sửa .env, không thay ULB, không commit/push/tạo branch; không chạy integration_check.py, regression_check.py hoặc start-*.cmd. Không chủ động ngắt AI để thử fallback trên môi trường đang dùng; fallback đã có unit test. Secret chỉ dùng trong bộ nhớ cho khởi động/đăng nhập, không in token/mật khẩu vào báo cáo.
