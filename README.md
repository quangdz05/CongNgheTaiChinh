# FraudShield Clean Architecture

Ứng dụng học phần FinTech: **hệ thống hỗ trợ phát hiện gian lận giao dịch thẻ tín dụng bằng USD**, kết hợp luật nghiệp vụ và học máy. ASP.NET Core 10, React TypeScript và Python AI API độc lập. Mã nguồn nằm trong thư mục mới, không sửa dự án Python cũ.

**Phạm vi:** giao dịch thẻ tín dụng do tổ chức tại Mỹ phát hành, thanh toán bằng USD (khớp bộ dữ liệu thật IEEE-CIS dùng để huấn luyện), gồm cả giao dịch có thẻ tại điểm bán (`CARD_PRESENT`, POS chip/contactless) và không có thẻ (`CARD_NOT_PRESENT`, thanh toán trực tuyến, có/không xác thực 3-D Secure). Dữ liệu được nhập hoặc mô phỏng; hệ thống không xử lý thanh toán thật, không nhận số thẻ thật (chỉ mã thẻ thử nghiệm, được HMAC trước khi lưu). Ngoài phạm vi: chuyển khoản liên ngân hàng, nạp/rút tiền, tín dụng tiêu dùng, tiết kiệm, đầu tư. Hướng phát triển: mở rộng sang chuyển khoản và tích hợp danh sách tài khoản nghi ngờ dùng chung (kiểu SIMO của NHNN).

## Chạy nhanh trên Windows

Yêu cầu: .NET SDK 10, Node.js 20.19 trở lên hoặc Node 22, Python 3.12 cho AI. Giữa kỳ chỉ cần .NET và Node; AI không phải điều kiện để chạy Rules Only.

Mở CMD ở `D:\CongNgheTaiChinh\CongNgheTaiChinh`:

```cmd
dotnet restore FraudShield.Clean.slnx
cd Front-end
npm ci
cd ..
```

Chạy hai file trong hai cửa sổ riêng:

```cmd
scripts\start-api.cmd
scripts\start-web.cmd
```

Mở http://127.0.0.1:5173. Thông tin đăng nhập được cung cấp riêng bởi người quản trị môi trường.

Backend: http://127.0.0.1:5080/health. Web gọi `/api` qua Vite proxy; không cần cấu hình CORS hoặc Supabase. SQLite được tự khởi tạo/migrate dưới thư mục chạy API `data/fraudshield.db`. Đây là database mới, không dùng lại database Python.

## Chạy AI cho cuối kỳ

Nếu chưa có môi trường Python:

```cmd
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r ai-service\requirements.txt
```

Huấn luyện offline, rồi chạy AI:

```cmd
scripts\train-ai.cmd
scripts\start-ai.cmd
```

AI chạy http://127.0.0.1:8001. Sau khi huấn luyện lại phải khởi động lại AI API. Admin chọn chế độ **Shadow** (thu thập so sánh) hoặc **Hybrid** ở trang **Luật nghiệp vụ**, rồi vào **Mô hình AI** để xem metrics thật từ artifact và so sánh trên cùng đặc trưng. Không có bước huấn luyện trong request giao dịch.

Dữ liệu mặc định là **6.000 giao dịch mô phỏng**, seed 42 (bộ sinh trong `ai-service/simulation.py`). Không dùng số liệu này để khẳng định hiệu quả ở ngân hàng hoặc thị trường thật. Thuật toán chọn bằng `--algorithm {nb,lr,dt,rf,et,hgb}`, mặc định `hgb` theo kết quả so sánh ở mục **So sánh thuật toán** bên dưới; thêm `--stability-seeds 5` để đo độ ổn định qua 5 bộ dữ liệu khác seed. Muốn train dữ liệu có nhãn riêng:

```cmd
.venv\Scripts\python.exe ai-service\train.py --csv path\to\transactions.csv
```

CSV cần các cột `userId,cardId,amount,currency,merchant,category,country,deviceId,ipAddress,channel,threeDsVerified,merchantCountry,timestamp,label`. `category` là nhóm merchant kiểu MCC (`grocery, restaurant, fuel, electronics, travel, jewelry, digital_goods, crypto, gambling, other`); `channel` là `CARD_PRESENT` hoặc `CARD_NOT_PRESENT`; `threeDsVerified` chỉ được `true` với `CARD_NOT_PRESENT`; `cardId` là token thử nghiệm 4–64 ký tự, không phải số thẻ thật. Chỉ USD (tối đa 2 chữ số thập phân); timestamp ISO 8601 có múi giờ; label 0/1 được xác minh độc lập. Ví dụ dữ liệu sinh ra tại `ai-service/data/training_transactions.csv`. Không map các cột có ý nghĩa khác thành feature cùng tên. Pipeline tính lịch sử trước giao dịch, chia 60/20/20 theo thời gian, không tách một timestamp sang nhiều tập; chọn ngưỡng trên validation và báo cáo test độc lập.

## Mô hình dữ liệu thực và bộ dữ liệu cá nhân

Trong **Mô hình AI**, tab **Dữ liệu thực ULB** hiển thị mô hình đã train từ ULB Credit Card Fraud Detection và cho chấm thử bằng `Time`, `Amount`, `V1`–`V28`. Đây là schema riêng `ulb-pca-v1`, dùng làm benchmark tham khảo trên giao dịch thẻ châu Âu thật; không thay thế mô hình feature schema 2 dùng cho form giao dịch thẻ. Không thể tạo lại các cột PCA chỉ từ số tiền, thẻ, thiết bị và IP.

Nguồn CSV công khai: https://storage.googleapis.com/download.tensorflow.org/data/creditcard.csv. Tải vào `ai-service/data/creditcard.csv`, rồi chạy `.venv\Scripts\python.exe ai-service\train_ulb.py --csv ai-service\data\creditcard.csv`. Artifact lưu trong `ai-service/artifacts/ulb/`. Pipeline loại các dòng trùng hoàn toàn, chia theo thời gian 60/20/20, giữ cùng timestamp trong một tập và chỉ chọn ngưỡng bằng validation. Ngưỡng ULB dùng cùng cách chọn với mô hình thẻ (F1 tối đa trên validation, lấy trung điểm vùng ngang bằng). Bản train ngày 18/12/2026 còn 283.726 mẫu sau loại trùng; test 56.746 mẫu, ngưỡng 0,777, đạt precision 0,846, recall 0,743, F1 0,791, AP 0,8015. Đây là kết quả benchmark lịch sử, không chứng minh hiệu quả trên giao dịch của hệ thống.

So sánh 5 thuật toán (Naive Bayes, Logistic Regression, Decision Tree, Random Forest, HistGradientBoosting) trên cùng cách chia, chọn ngưỡng trên validation, 5 seed và bootstrap 1.000 lần: `.venv\Scripts\python.exe ai-service\compare_ulb.py` (khoảng 11 phút), kết quả ở `ai-service/artifacts/ulb/comparison.json`. Lần chạy ngày 18/12/2026 (cùng cách chọn ngưỡng với mô hình đang phục vụ): Random Forest PR-AUC test 0,818 / F1 0,811, HistGradientBoosting 0,802 / 0,791, Logistic Regression 0,748 / 0,778, Decision Tree 0,625 / 0,757, Naive Bayes 0,058 / 0,124; khoảng tin cậy của ba mô hình đầu chồng lấn.

### So sánh thuật toán cho mô hình thẻ (feature schema 2)

`.venv\Scripts\python.exe ai-service\compare_card.py` (khoảng 1 phút) so sánh Naive Bayes, Logistic Regression, Decision Tree, Random Forest, Extra Trees và HistGradientBoosting cùng hai mốc so sánh ("Luôn hợp lệ" và "Điểm luật mặc định"). Mỗi thuật toán được chạy trên 5 bộ dữ liệu mô phỏng độc lập (seed 0–4, mỗi bộ 8.000 giao dịch). Mỗi lần dùng cùng cách chia 60/20/20 theo thời gian và cùng cách chọn ngưỡng trên validation; test chỉ đo một lần. Kết quả lưu ở `ai-service/artifacts/card-comparison.json` và hiển thị ở tab **Mô hình AI → So sánh thuật toán**. Có thể dùng `--source ieee` khi đã tải IEEE-CIS.

Tiêu chí "ổn định, đáng tin cậy": điểm ổn định = PR-AUC trung bình − độ lệch chuẩn PR-AUC qua các bộ dữ liệu (cận dưới thận trọng). Nếu chênh lệch ≤ 0,005 thì chọn thuật toán có F1 dao động ít hơn, rồi đến Brier thấp hơn. Không dùng accuracy làm tiêu chí chính: gian lận chỉ khoảng 5%, nên mốc "Luôn hợp lệ" đạt accuracy 0,950 dù không bắt được giao dịch gian lận nào.

Lần chạy ngày 18/12/2026:

| Thuật toán | PR-AUC (TB ± ĐLC) | F1 | Accuracy |
|---|---|---|---|
| **HistGradientBoosting (chọn)** | 0,688 ± 0,066 | 0,621 ± 0,047 | 0,967 |
| Random Forest | 0,672 ± 0,069 | 0,583 ± 0,054 | 0,964 |
| Extra Trees | 0,610 ± 0,058 | 0,544 ± 0,056 | 0,961 |
| Decision Tree | 0,540 ± 0,041 | 0,543 ± 0,050 | 0,960 |
| Logistic Regression | 0,477 ± 0,077 | 0,473 ± 0,064 | 0,949 |
| Naive Bayes | 0,304 ± 0,075 | 0,365 ± 0,073 | 0,947 |
| Điểm luật mặc định | 0,102 ± 0,017 | 0,206 ± 0,043 | 0,894 |
| Luôn hợp lệ | 0,050 ± 0,002 | 0 | 0,950 |

HistGradientBoosting có điểm ổn định cao nhất (0,622, so với 0,603 của Random Forest) nên được dùng làm mặc định của `train.py`. Tuy vậy, khoảng tin cậy bootstrap của hai mô hình đầu chồng lấn nhau (0,633–0,808 so với 0,598–0,780), nên khác biệt chưa có ý nghĩa thống kê. Trên ULB, Random Forest lại nhỉnh hơn. Cần chạy lại so sánh khi đổi dữ liệu.

Mô hình Hybrid hiện tại (`hgb-20261218T034123Z`, test 1.200 giao dịch, 52 gian lận):
- Ngưỡng 0,817.
- Precision 0,683, recall 0,538, F1 0,602, PR-AUC 0,677 (khoảng tin cậy 95%: 0,562–0,789).
- Tỷ lệ cần kiểm tra 3,4%.
- Mốc so sánh "điểm luật mặc định" trên cùng tập test chỉ đạt F1 0,196.

### Dữ liệu thật IEEE-CIS (Vesta)

Bộ dữ liệu IEEE-CIS Fraud Detection gồm khoảng 590.000 giao dịch thẻ thương mại điện tử thật ở Mỹ (USD, 2017–2018, gian lận khoảng 3,5%), do Vesta cung cấp cho cuộc thi Kaggle. Tải `train_transaction.csv` và `train_identity.csv` tại https://www.kaggle.com/competitions/ieee-fraud-detection/data (cần đăng nhập và tự chấp nhận điều lệ cuộc thi), đặt vào `ai-service/data/ieee-cis/` (đã nằm trong `.gitignore`). Có hai chế độ, cùng chia 60/20/20 theo `TransactionDT`, chọn ngưỡng F1 trên validation và báo cáo test độc lập:

```cmd
.venv\Scripts\python.exe ai-service\train_ieee.py --mode raw
.venv\Scripts\python.exe ai-service\train_ieee.py --mode schema2
```

- `raw`: benchmark trên cột gốc của Vesta (schema `ieee-cis-raw-v1`, artifact `ai-service/artifacts/ieee/`). Đây là con số đo trên dữ liệu thật đầy đủ cột; không dùng để chấm form vì form không thu các cột C/D/M/V, `id_*` đã bị ẩn nghĩa.
- `schema2`: ánh xạ từng giao dịch sang feature schema 2 rồi thay mô hình Hybrid mặc định (`ai-service/artifacts/model.joblib`). Mã thẻ/chủ thẻ là đại diện ghép từ `card1|card2|card3|card5|addr1|P_emaildomain`; thiết bị là dấu vân tay `DeviceInfo|id_30|id_31|id_33` (chỉ khoảng 1/4 giao dịch có); thời gian giả định bắt đầu 01/12/2017. IEEE-CIS không có IP, nhóm merchant, 3-D Secure, quốc gia merchant nên các đặc trưng tương ứng là hằng số; metadata ghi `mapping` và `constantFeatures`. Kết quả thấp hơn `raw` là con số trung thực của mô hình khi chỉ dùng thông tin mà form thu được.

Nhãn theo định nghĩa của cuộc thi (dựa trên chargeback; giao dịch sau đó của cùng tài khoản cũng bị gán nhãn). Kết quả không chứng minh hiệu quả với thị trường khác hoặc giao dịch có thẻ tại điểm bán.

Tab **Bộ dữ liệu của tôi** cho Admin và Analyst tạo bộ riêng, nhập giao dịch với nhãn hợp lệ/gian lận/chưa xác định, hoặc sinh 1.000–10.000 giao dịch mô phỏng với seed tự chọn. Có xem 20 dòng gần nhất, tải CSV, xóa bộ, huấn luyện nền và chấm thử bằng mô hình của bộ đó. Mẫu chưa xác định không tham gia train. Cần ít nhất 500 mẫu có nhãn và cả hai lớp ở mỗi tập theo thời gian. Nguồn mô phỏng và nhãn do người dùng nhập được ghi rõ; các bộ riêng không tự thay mô hình Hybrid toàn hệ thống. Mỗi tài khoản tối đa 10 bộ, mỗi bộ tối đa 10.000 dòng, toàn dịch vụ chỉ chạy một job train cùng lúc.

Ở đầu trang **Mô hình AI**, Admin có thể chọn bộ dữ liệu thẻ của mình đã train xong, rồi nhấn **Áp dụng cho Hybrid toàn hệ thống**. Sau khi train, nhấn **Làm mới danh sách** để cập nhật lựa chọn. Analyst chỉ xem mô hình đang áp dụng. Lựa chọn ảnh hưởng đến giao dịch Hybrid mới và chức năng so sánh; RulesOnly không gọi AI, giao dịch cũ hoặc gửi lại cùng ID/nội dung giữ kết quả đã lưu. Ngưỡng AI tự động lấy từ metadata validation của đúng mô hình đang dự đoán; không dùng ngưỡng nhập trong Luật nghiệp vụ. Điểm, ngưỡng, phương pháp chọn và phiên bản được lưu cùng kết quả giao dịch. ULB không tương thích nên không xuất hiện trong danh sách.

Hệ thống lưu bản sao mô hình được áp dụng tại `ai-service/artifacts/hybrid-selection.joblib`, giữ qua lần khởi động lại và không phụ thuộc việc sửa, train lại hoặc xóa bộ nguồn. Phiên bản áp dụng có mã bộ dữ liệu và dấu vân tay artifact để phân biệt các bản; kết quả giao dịch lưu phiên bản này theo luồng hiện có. Chọn **Mô hình thẻ mặc định** rồi áp dụng để quay về mô hình nạp lúc AI service khởi động. Nếu bản đã chọn không nạp được, AI trả lỗi để backend dùng fallback hiện có; Admin có thể chọn lại hoặc quay về mặc định.

Dữ liệu và mô hình riêng lưu dưới `ai-service/artifacts/datasets/`, cùng volume artifacts khi dùng Docker. API yêu cầu token, Python yêu cầu service key và chỉ cho chủ bộ truy cập; đổi mô hình Hybrid yêu cầu quyền Admin do backend xác nhận. Job đang chạy sẽ được đánh dấu gián đoạn nếu AI khởi động lại. Sau khi cập nhật mã Python và train ULB, chạy `scripts/redeploy-share-ai.ps1` rồi `scripts/redeploy-share.ps1` để cập nhật demo public; giữ nguyên DB nghiệp vụ và tunnel hiện tại. Tài liệu Word AI soạn trước thay đổi này mô tả phiên bản cũ; dùng phần này cho trạng thái mới.

## Phân nhóm dấu hiệu rủi ro

Chính sách `RiskSignals` dùng cho giao dịch mới thay vì gộp mọi dấu hiệu thành một phần trăm rủi ro. Một giao dịch có thể có nhiều nhóm: **tần suất**, **giá trị**, **thay đổi truy cập**, **liên kết tài khoản**, **chất lượng dữ liệu** và **tín hiệu mô hình**. Mỗi dấu hiệu lưu mã, nhóm, bằng chứng, nguồn và hành động `REVIEW` / `OBSERVE` / `INFORMATION`. Đây là phân nhóm dấu hiệu quan sát được bằng luật, không phải mô hình AI phân loại các kiểu gian lận. Không suy ra chiếm đoạt tài khoản hay rửa tiền từ nhãn gian lận nhị phân.

Luật chuỗi giao dịch đếm cả giao dịch hiện tại trong cửa sổ cấu hình (khởi tạo **3 giao dịch / 60 giây**). Nếu đủ ít nhất **5** giao dịch tham chiếu (`MinimumHistory`, mặc định môi trường mới) trong hồ sơ 30 ngày của người dùng, số đếm còn phải vượt mức cao nhất của các cửa sổ lịch sử cùng độ dài. Thiếu mẫu tham chiếu vẫn có thể yêu cầu kiểm tra chuỗi nhưng ghi rõ chưa đủ cơ sở kết luận tần suất bất thường. Những số này là tham số thử nghiệm có thể sửa, không phải chuẩn ngân hàng hoặc ngưỡng được chứng minh bằng dữ liệu thực tế.

Luật giá trị so sánh z-score với hồ sơ chi tiêu 30 ngày của người dùng khi có đủ mẫu (mặc định 2,5) và chỉ yêu cầu kiểm tra khi chênh lệch đủ lớn: |số tiền − trung bình| ≥ max(10 USD, 25% trung bình), tránh báo động vì vài USD. Đặc trưng AI `amountZScore` (24 giờ, sàn độ lệch chuẩn 1 USD) không đổi để giữ khớp feature schema 2. Hạn mức tiền cố định bật mặc định ở môi trường mới (5.000 USD); môi trường cũ giữ cấu hình đã lưu. Thay đổi đồng thời thiết bị và quốc gia được ghi nhận nếu người dùng có lịch sử. Liên kết thiết bị/IP đếm người dùng phân biệt trong 24 giờ, gồm người dùng hiện tại; IP chung riêng lẻ chỉ là `OBSERVE` vì có thể là NAT hoặc mạng công cộng. Lịch sử ít được ghi `INFORMATION`, không tự tạo cảnh báo.

### Dấu hiệu riêng của giao dịch thẻ (nhóm `card`)

Bật/tắt bằng `CardEnabled` trong chính sách. Các ngưỡng là giả định demo, có thể sửa ở trang **Luật nghiệp vụ**:

| Mã | Điều kiện (mặc định) | Hành động |
|---|---|---|
| `CARD_TESTING` | Cùng thẻ có ≥ 3 giao dịch nhỏ (≤ 5 USD) trong 1 giờ trước giao dịch hiện tại (`CardTestingCount` = 4, gồm giao dịch hiện tại) | `REVIEW` |
| `MULTI_CARD_DEVICE` | Không có thẻ, ≥ 3 thẻ phân biệt trên cùng thiết bị trong 24 giờ, gồm thẻ hiện tại (`CardsPerDevice`). Giao dịch có thẻ bỏ qua vì thiết bị là máy POS dùng chung; `SHARED_DEVICE` cũng vậy | `REVIEW` |
| `CARD_VELOCITY` | Cùng thẻ có ≥ `CardVelocityCount` (mặc định 6) giao dịch trong 1 giờ, gồm giao dịch hiện tại | `REVIEW` |
| `GEO_MISMATCH` | Không có thẻ, quốc gia truy cập khác quốc gia merchant và khác US | `OBSERVE` |
| `CNP_NO_3DS` | Không có thẻ, chưa 3-D Secure, số tiền ≥ 200 USD (`CnpReviewAmount`) | `REVIEW` |
| `CROSS_BORDER_CNP` | Không có thẻ, merchant ngoài Mỹ (US) | `REVIEW` nếu chưa 3-D Secure, `OBSERVE` nếu đã xác thực |

Feature schema 2 (C# `FeatureBuilder` và Python `features.py`, đối chiếu bằng `contracts/feature-v2-fixture.json`) giữ 10 đặc trưng cũ và thêm 7 đặc trưng thẻ: `cardTxCount1h`, `cardSmallTxCount1h`, `deviceDistinctCards`, `isCardNotPresent`, `threeDsMissing`, `isCrossBorder`, `isNewMerchantForCard`. Mô hình schema 1 cũ không còn được nạp; chạy lại `train.py`. Bộ sinh mô phỏng (`simulation.py`) trải 28 ngày theo nhịp ngày/đêm giờ địa phương, mỗi khách hàng 1–3 thẻ, có merchant quen, khách mới chưa có lịch sử, máy POS dùng chung, khoảng một nửa giao dịch trực tuyến hợp lệ có 3-D Secure, và mua hàng nước ngoài hợp lệ ở nhiều nhóm merchant. Gian lận gồm dò thẻ, thẻ giả tại POS, chiếm đoạt tài khoản (có khi qua 3-D Secure) và một thiết bị dùng nhiều thẻ, với thiết bị mới mỗi vụ hoặc dùng lại từ một nhóm; cơ cấu gian lận đổi từ ngày 18 để mô phỏng drift. Bản cũ có "đường tắt" (ít thiết bị gian lận cố định, 90% giao dịch trực tuyến hợp lệ có 3-D Secure) nên điểm test cũ (F1 0,87) bị thổi phồng; bản mới khó hơn (F1 test khoảng 0,60, PR-AUC 0,68). Kết quả trên dữ liệu mô phỏng không chứng minh hiệu quả thực tế.

Trong `RulesOnly`, chỉ dấu hiệu luật yêu cầu kiểm tra mới đưa về `REVIEW`. Trong `Hybrid`, luôn gọi AI sau khi đánh giá luật, kể cả khi luật đã yêu cầu kiểm tra. Luật **hoặc** điểm AI đạt/vượt ngưỡng validation của chính mô hình sẽ đưa về `REVIEW`; AI không khả dụng hoặc thiếu ngưỡng hợp lệ cũng yêu cầu kiểm tra, với `MlScore=null`. Không cộng điểm luật với AI, không tự `BLOCK` bằng hạn mức, giờ giao dịch hoặc loại merchant. `ALLOW` chỉ có nghĩa chưa có dấu hiệu yêu cầu kiểm tra theo chính sách. Điểm mô hình là mô hình feature schema 2 (17 đặc trưng thẻ), train từ dữ liệu thật IEEE-CIS (`train_ieee.py --mode schema2`) hoặc dữ liệu mô phỏng (`train.py --synthetic`), tách khỏi mô hình ULB; chưa hiệu chuẩn cho vận hành thực tế.

Admin chỉnh tham số, bật/tắt nhóm kiểm tra và lưu phiên bản ở **Luật nghiệp vụ**; Analyst chỉ xem. Các giá trị cần được chọn và đánh giá trên tập validation có nhãn theo nghiệp vụ, đo precision/recall, số cảnh báo và khả năng xử lý; không tự sinh nhãn train từ các luật này. Lịch sử chỉ 24 giờ và dữ liệu do người dùng nhập chưa đủ để phát hiện mọi kiểu gian lận. Không tự train lại hoặc thay mô hình khi tạo giao dịch.

Migration bổ sung dữ liệu có mặc định `LegacyScore` cho bản ghi cũ; không tính lại hoặc thay quyết định cũ. Chính sách trên DB đã có phải chuyển sang `RiskSignals` qua API quản trị để có nhật ký thay đổi. Môi trường mới khởi tạo `RiskSignals`. Kết quả mới lưu bất biến dấu hiệu, đặc trưng và phiên bản chính sách; API trả `ruleScore`/`finalScore` là null ở phương pháp này, điểm AI hiển thị riêng. CSV có thêm phương pháp và JSON dấu hiệu. So sánh AI dùng dấu hiệu/chính sách gốc cùng dự đoán AI mới, không lấy lịch sử tương lai để sửa đánh giá cũ.

### Ngưỡng AI theo mô hình và bằng chứng đánh giá

Luồng mới: kiểm tra dữ liệu/idempotency → lấy lịch sử trước giao dịch và tạo đặc trưng → đánh giá RiskSignals → nếu Hybrid thì gọi AI → ra quyết định luật HOẶC AI → lưu snapshot. RulesOnly không gọi AI. Không có phép trộn điểm 50/50 trong đánh giá mới hay chạy so sánh. Chính sách LegacyScore còn tồn tại trên môi trường cũ phải được Admin chuyển sang RiskSignals qua luồng quản trị trước khi tạo giao dịch mới; gửi lại giao dịch cũ vẫn trả nguyên kết quả đã lưu.

Pipeline schema 2 chọn `t* = argmax F1_validation(t)` tại các điểm số phân biệt trong validation, với so sánh `score >= t`. Điểm số thường phân cực nên nhiều ngưỡng cho cùng F1; artifact mới lấy trung điểm khoảng trống giữa ngưỡng F1 tối đa và điểm validation kế tiếp (`method=midpoint`, `tieBreak=plateau_midpoint`, phương pháp trả về `validation_f1_midpoint`). Cách này giữ nguyên ma trận nhầm lẫn trên validation nhưng không đặt ngưỡng sát ngay một điểm gian lận như cách cũ "chọn ngưỡng cao nhất". Artifact cũ vẫn đọc được với phương pháp `validation_f1_unique_scores`. Báo cáo mới có thêm `bootstrap` (khoảng tin cậy 95%), `rulesBaseline` (điểm luật mặc định trên cùng tập test), `brier` và `featureMedians` dùng để giải thích từng dự đoán (`explanations`: 5 đặc trưng ảnh hưởng nhất, hiển thị trong chi tiết giao dịch). Train/validation/test giữ thứ tự thời gian 60/20/20 và không tách timestamp trùng nhau. Khóa ngưỡng trước khi tính metrics test. Metadata mới có `thresholdSelection` (objective, dataset, method, tieBreak, comparison, threshold), `validationMetrics` và `testMetrics`; thêm tỷ lệ yêu cầu kiểm tra AI `reviewRate`. Đây là tối ưu F1 thực nghiệm, không phải tối ưu chi phí nghiệp vụ hay xác suất đã hiệu chuẩn. Cơ sở phương pháp: [scikit-learn — tuning decision thresholds](https://scikit-learn.org/stable/modules/classification_threshold.html).

AI `/v1/predict` trả `score`, `decisionThreshold`, `thresholdMethod`, `modelVersion` và `featureSchemaVersion` lấy từ cùng bundle, tránh lấy ngưỡng qua một request metrics khác khi đang đổi mô hình. Artifact cũ có `validationMetrics.threshold` hữu hạn trong [0,1] vẫn dùng được và ghi phương pháp `saved_validation_threshold_legacy`; không suy diễn rằng artifact đã tối ưu theo thuật toán mới. Artifact mới ghi `validation_f1_unique_scores`. Thiếu ngưỡng hoặc metadata không nhất quán khiến AI không khả dụng; không tự thay bằng 0,4/0,5 hoặc chính sách luật. ULB và benchmark IEEE-CIS cột gốc không tham gia Hybrid.

Migration `20261113090000_AddAiAssessmentSnapshot` bổ sung `Evaluations.AiAssessmentJson` nullable, không tính lại hay sửa kết quả cũ. API chi tiết trả `aiAssessment` chứa cả điểm AI dưới ngưỡng, ngưỡng thực sự đã dùng, phương pháp, model version và feature schema. Bản ghi cũ không có snapshot hiển thị thiếu thông tin, không lấy ngưỡng hiện tại để điền lịch sử. Chức năng so sánh dùng dấu hiệu luật gốc và AI/ngưỡng hiện tại, không sửa giao dịch; với LegacyScore chỉ đối chiếu kết quả lịch sử và AI riêng, không tính lại điểm trộn.

Trang Luật không còn nhập hoặc sao chép ngưỡng AI vào chính sách. Các trường `MlWeight`, `ReviewThreshold`, `BlockThreshold` cũ giữ để tương thích dữ liệu lịch sử, không tham gia quyết định mới. Khi triển khai cần sao lưu và áp dụng migration theo quy trình môi trường; không khởi động bản mới trên schema cũ. Không cần train lại nếu artifact cũ đã có ngưỡng validation hợp lệ; muốn có thuật toán chọn ngưỡng và metadata mới phải huấn luyện offline trong bước được người điều phối cho phép.

Báo cáo huấn luyện mới chỉ đo mô hình AI, bỏ báo cáo Hybrid 50/50. Chưa có số đo toàn bộ Hybrid RiskSignals trên dữ liệu thật; không coi test mô hình là kiểm định các luật hoặc toàn hệ thống. Các tham số luật vẫn cần backtest riêng. Để đối chiếu luật/AI/Hybrid cần cùng tập test theo thời gian, nhãn độc lập và đúng ngữ nghĩa đặc trưng/backend; đo precision, recall, F1, confusion matrix, tỷ lệ cảnh báo và độ trễ. Không dùng test để chỉnh lại ngưỡng rồi tiếp tục gọi đó là đánh giá độc lập.

### Nguồn tham khảo và trạng thái kiểm định

Trang **Luật nghiệp vụ** và từng dấu hiệu mới hiển thị nguồn kèm phạm vi áp dụng. API `GET /api/rules/references` trả danh mục nguồn; kết quả lưu bản chụp nguồn trong `riskFindings`, cùng `validationStatus=Experimental` và `inputTrust=UserProvidedDemo`. Thiết bị, IP và quốc gia nhập tay hoặc mô phỏng chưa phải thông tin truy cập được xác minh. Không lấy IP của nhân viên đang nhập làm IP người thực hiện giao dịch tài chính.

Nguồn về tần suất: [Federal Reserve](https://www.frbservices.org/resources/resource-centers/fraud-mitigation-resource-center/frfs-fraud-mitigation-products-services/). Nguồn về hồ sơ và kiểm định ngưỡng: [FFIEC Monitoring](https://bsaaml.ffiec.gov/manual/AssessingComplianceWithBSARegulatoryRequirements/04). Ngoại lệ thống kê: [NIST](https://itl.nist.gov/div898/handbook/eda/section3/eda35h.htm). Thiết bị và vị trí: [FFIEC Access 2021](https://www.federalreserve.gov/frrs/guidance/authentication-and-access-to-financial-institution-services-and-systems-interagency-guidance.htm). Liên kết tài khoản: [FinCEN FIN-2020-A005, dấu hiệu 6 trong bối cảnh COVID-19](https://www.fincen.gov/system/files/advisory/2020-07-30/FinCEN%20Advisory%20Covid%20Cybercrime%20508%20FINAL.pdf). Nguồn hỗ trợ nhóm dấu hiệu, không chứng minh 3/60 giây, 20 mẫu, z=2,5 hoặc số người dùng 3/5 là ngưỡng gian lận chuẩn.

Chính sách mới chỉ lưu được `RiskSignals`; `LegacyScore` chỉ giữ cho kết quả lịch sử. RiskSignals không chạy luật ban đêm hoặc merchant của cách cũ. Feature AI `hourOfDay` vẫn là UTC và `merchantRisk` vẫn là giả định của schema đã train; không đổi ngầm định nghĩa feature để tránh lệch giữa train và suy luận. Ngưỡng AI từ validation được hiển thị riêng, quản trị viên có thể chọn áp dụng; benchmark mô hình không phải phép đo hiệu quả Hybrid mới.

Tài liệu cập nhật: [Hướng dẫn AI và luật](docs/Tai_lieu_mo_hinh_AI_FraudShield_Cap_nhat.docx) và [Slide cập nhật](docs/slides/FraudShield_Cap_nhat.pptx). Bản Word cũ có thể đang mở nên bản cập nhật được lưu riêng. Hai bản cũ được giữ để đối chiếu, không dùng làm mô tả chính sách mới.

## Cấu trúc theo tài liệu tham khảo

```text
Back-end/
  src/Services/FraudDetectionService/
    FraudDetectionService.Domain/           Entities, ValueObjects, Repositories
    FraudDetectionService.Application/      Features, Commands, Queries, DTOs, Validators
    FraudDetectionService.Infrastructure/   Persistence, Configurations, Migrations, Repositories, Services
    FraudDetectionService.Api/              Controllers, composition root, authentication
  src/Shared/Shared.Security/Permissions/
  tests/FraudDetectionService.Tests/
Front-end/src/
  features/{auth,transactions,rules,ai}/
    _components/  _services/  _schema/
  components/  shared/services/  App.tsx
ai-service/                                  Offline train + inference
contracts/                                   Golden feature schema fixture
docs/                                        Kiến trúc, API, demo, giới hạn
scripts/                                     Lệnh khởi động và kiểm tra
```

Xem [bản đồ định vị file](docs/ARCHITECTURE_MAP.md) trước khi tìm hoặc sửa tính năng. Giữ .NET 10 và React Vite như phương án đã chọn; áp dụng cách chia lớp và feature của tài liệu BTC-QLTCDT. Không sao chép các nghiệp vụ kế toán, bảng master, SSO hoặc Kafka không thuộc bài toán. CQRS dùng command/query handler tường minh qua DI, không phụ thuộc MediatR. Ánh xạ DTO dùng mã tường minh thay AutoMapper.

## Kiểm tra

```cmd
dotnet test FraudShield.Clean.slnx
.venv\Scripts\python.exe -m pytest ai-service\tests -q
cd Front-end
npm run build
cd ..
.venv\Scripts\python.exe scripts\smoke_test.py
.venv\Scripts\python.exe scripts\regression_check.py
```

Smoke test cần backend và AI đang chạy, tạo dữ liệu giả có mã riêng, ghi một đánh giá và tăng phiên bản luật một lần. Không chạy trên database thật. Test bao gồm quyền Analyst, key/token sai, idempotency, xung đột cấu hình, AI thật qua HTTP và đối chiếu đặc trưng C#/Python.

Để tự khởi động hai dịch vụ kiểm tra ở cổng riêng, dùng database tạm và tự dừng sau kiểm tra: ` .venv\Scripts\python.exe scripts\integration_check.py `. Cần build Debug và huấn luyện trước. Script còn dừng AI để kiểm tra fallback HTTP thật. Quy trình CI trong `.github/workflows/ci.yml` thực hiện build, test, train mô phỏng và tích hợp; chưa được chạy trên GitHub từ phiên làm việc này.

## Cấu hình

Không cần chuỗi nối DB server để demo. `appsettings.json` cấu hình SQLite và URL AI. Biến môi trường ghi đè theo cú pháp .NET:

```cmd
set "ConnectionStrings__FraudShield=Data Source=data/fraudshield.db"
set "Ai__BaseUrl=http://127.0.0.1:8001/"
set "Ai__ApiKey=local-ai-service-key"
set "Ai__TimeoutSeconds=3"
```

Với chính sách `RiskSignals`, chế độ `RulesOnly` hoàn toàn không gọi AI predict; chỉ dấu hiệu luật có hành động `REVIEW` mới yêu cầu kiểm tra. `Hybrid` gọi AI: có dấu hiệu luật yêu cầu kiểm tra hoặc điểm AI ≥ `reviewThreshold` (`MODEL_SIGNAL`) thì quyết định `REVIEW`. Nếu AI không khả dụng, quyết định `REVIEW` với dấu hiệu `AI_UNAVAILABLE` và `MlScore=null`. Chính sách này không cộng hoặc trộn điểm luật với AI, không tự `BLOCK`; cơ chế trộn điểm và BLOCK chỉ còn trong kết quả lịch sử `LegacyScore`. Điểm AI không phải xác suất gian lận đã hiệu chuẩn.

## Docker demo cục bộ

```cmd
docker compose --profile training run --rm train
docker compose up --build
```

Mở http://localhost:8080. Cấu hình compose dành cho **demo Development trên loopback**, có tài khoản mẫu; không dùng nguyên cấu hình này làm public deployment. AI model lưu trong volume riêng. Docker cần được kiểm chứng trên máy có Docker Engine; xem giới hạn kiểm chứng trong `docs/VERIFICATION.md`.

Để người khác truy cập qua tên miền và HTTPS, dùng cấu hình riêng `compose.public.yaml` theo [hướng dẫn triển khai công khai](docs/DEPLOY_PUBLIC.md). Cấu hình này cần máy chủ Linux, tên miền và các bí mật riêng trong `.env`; không dùng mật khẩu Development.

Nếu chỉ cần link tạm cho buổi demo mà chưa có VPS/tên miền, xem [hướng dẫn chia sẻ tạm thời](docs/SHARE_TEMPORARY.md).

## Phạm vi và giới hạn

Prototype một workspace, hai vai trò Admin/Analyst; chưa hỗ trợ cô lập nhiều tổ chức. Các ngưỡng và nhóm merchant là giả định demo. HMAC mã thẻ, thiết bị và IP nhất quán trước khi lưu và tạo lịch sử. Token một giờ nằm trong sessionStorage; không có cơ chế thu hồi/refresh trong phiên bản này. Triển khai thật cần HTTPS, quản lý khóa, chính sách lưu dữ liệu, sao lưu, phân quyền tổ chức và đánh giá rủi ro dữ liệu. Production yêu cầu `Security__JwtSecret`, `Security__PiiSalt` ít nhất 32 ký tự, `Security__AdminPassword` từ 12 ký tự khi khởi tạo và `Ai__ApiKey`; AI đặt `APP_ENV=production` và `AI_SERVICE_KEY` tương ứng.

Mỗi giao dịch lưu snapshot cấu hình luật, phiên bản feature schema (`Evaluations.FeatureSchemaVersion`: "1" cho bản ghi cũ, "2" cho mới), điểm, chế độ và phiên bản mô hình. Giao dịch là bất biến; giao diện giữ ID khi thử lại cùng nội dung, gửi lại cùng ID/nội dung trả kết quả cũ, khác nội dung trả 409. Alert được tạo riêng cho REVIEW/BLOCK và lưu lịch sử điều tra; BLOCK không được tự coi là nhãn thật. Độ trễ hiển thị gồm chờ xử lý, tính điểm và HTTP AI, chưa bao gồm commit DB hay thời gian mạng frontend. Giao dịch dùng chung người dùng, thiết bị, IP hoặc ID được đồng bộ trong một API instance; các giao dịch độc lập có thể xử lý song song. Chạy nhiều API instance cần cơ chế đồng bộ ở cấp cơ sở dữ liệu hoặc hệ thống phân tán cho luồng phân tích giao dịch; nhận việc Alert đã có kiểm tra version ở DB.

## Quản lý cảnh báo (09/11/2026)

Alert có vòng đời `New → Assigned → InProgress → Waiting / Escalated / Closed`, owner, ưu tiên P1/P2/P3 và hạn đóng 15/60/240 phút chạy 24/7. Waiting không dừng SLA. Admin điều phối/chuyển cấp/mở lại; Analyst nhận việc và xử lý việc mình. Đóng phải có căn cứ; `Unknown` và `Disputed` được lưu riêng, không tự coi là hợp lệ hoặc đưa vào huấn luyện AI. Queue cập nhật định kỳ 10 giây, hiển thị trạng thái dữ liệu cũ khi mất mạng/quá 30 giây chưa đồng bộ.

Ưu tiên mặc định P3 chỉ áp dụng khi `REVIEW` hoàn toàn do AI không khả dụng; nếu đồng thời có dấu hiệu luật yêu cầu kiểm tra thì vẫn là P2.

**P1** (hạn 15 phút) khi có một trong các điều kiện:
- Một dấu hiệu luật yêu cầu kiểm tra thuộc nhóm `CARD_TESTING`, `MULTI_CARD_DEVICE` hoặc `CARD_VELOCITY`.
- Giao dịch USD từ 10.000 USD trở lên có dấu hiệu luật yêu cầu kiểm tra.
- Kết quả lịch sử là BLOCK.

**Số liệu Tổng quan:**
- Tổng tiền chỉ cộng giao dịch USD; giao dịch VND cũ được đếm riêng.
- "Cảnh báo chưa đóng" và "gian lận / hợp lệ đã xác nhận" lấy từ Alert, cộng thêm review cũ cho giao dịch chưa có Alert đóng, không đếm trùng.

**Kiểm tra dữ liệu đầu vào:**
- Mã thẻ là chuỗi 12–19 chữ số hợp lệ theo Luhn (giống số thẻ thật) bị từ chối ở API, form và file CSV huấn luyện.
- Quốc gia phải là mã ISO 3166-1 alpha-2.
- Thời gian giao dịch không được ở tương lai và không trước 01/01/2020.
- Lỗi kiểm tra trả về `{error, code: "VALIDATION_FAILED", errors: {trường: [thông báo tiếng Việt]}}`.

**Migration `20261218033208_CardVelocityAndFeatureSchemaVersion`:**
- Thêm `CardVelocityCount` và `FeatureSchemaVersion`.
- Quy đổi các hạn mức chính sách còn sót ở VND, có ghi audit `POLICY_MIGRATED`.
- Không sửa giao dịch cũ.
- Chức năng so sánh AI không chấm lại giao dịch dùng schema cũ hoặc không phải USD, trả `SchemaMismatch`.

API mới: `GET /api/alerts`, `/api/alerts/stats`, `/api/alerts/{id}`, `/api/alerts/{id}/timeline`; các lệnh `POST /api/alerts/{id}/{command}` cần `requestId` và `expectedVersion`. `POST /api/transactions/{id}/reviews` trả 409 `LEGACY_REVIEW_DISABLED`; GET giao dịch/review cũ vẫn giữ. Khi chạy bản mới, migration thêm bảng Alert và startup backfill mọi non-ALLOW thành New/Unknown, giữ review cũ và bắt đầu SLA tại import. Đã deploy lên demo tạm ngày 09/11/2026 sau sao lưu; giữ 36 giao dịch và tạo 9 Alert. Mỗi môi trường mới vẫn cần sao lưu/đối soát backlog trước triển khai.

## Chế độ theo chính sách, case, danh sách chặn và báo cáo gian lận (21/12/2026)

**Chế độ đánh giá là chính sách hệ thống** (`RulePolicy.EvaluationMode`, trang Luật nghiệp vụ): `RulesOnly`, `Shadow` hoặc `Hybrid`. Người gửi giao dịch không còn tự chọn: bỏ trống `mode` thì theo chính sách. Chỉ Admin được gửi `mode` khác chính sách cho từng giao dịch; kết quả ghi `ModeSource=Override`, Analyst gửi sẽ bị từ chối 403 `MODE_OVERRIDE_FORBIDDEN`. Bản ghi trước migration có `ModeSource=Request`. Môi trường mới mặc định `RulesOnly`.
- `Shadow`: luật quyết định. AI vẫn được gọi, điểm và snapshot được lưu, `MODEL_SIGNAL` chỉ ở mức theo dõi. AI lỗi chỉ ghi `AI_SHADOW_UNAVAILABLE`, không tạo cảnh báo. `AiStatus` là `Shadow` hoặc `ShadowUnavailable`. Nên chạy shadow đủ lâu, xem số liệu so sánh rồi mới bật `Hybrid`.
- `Hybrid` và `RulesOnly` giữ nguyên quy tắc cũ.

**Case theo thẻ:** giao dịch cần kiểm tra cùng mã thẻ (HMAC) với một cảnh báo đang mở được gom vào cảnh báo đó (bảng `AlertLinkedTransactions`, sự kiện `TransactionLinked`), không tạo cảnh báo mới. Ưu tiên chỉ được nâng (P2 → P1), hạn xử lí chỉ rút ngắn. Cảnh báo đã đóng không nhận thêm giao dịch. Kết luận khi đóng áp dụng cho cả case.

**Danh sách chặn/tin cậy** (`Watchlist`, trang Danh sách chặn):
- Đóng là **gian lận** → chặn mọi thẻ của case (không hết hạn) và thiết bị của giao dịch trực tuyến (30 ngày; POS được miễn).
- Đóng là **hợp lệ** → tin cậy cặp thẻ + thiết bị 90 ngày: `ACCESS_CHANGE`, `CROSS_BORDER_CNP`, `GEO_MISMATCH` hạ xuống theo dõi và có thêm `TRUSTED_CONTEXT`. Hạn mức, 3-D Secure, dò thẻ vẫn kiểm tra.
- Giao dịch sau trùng mục chặn có dấu hiệu `BLOCKLISTED_CARD` / `BLOCKLISTED_DEVICE` (P1). Không từ chối tiền thật.
- Mở lại cảnh báo thu hồi các mục do kết luận cũ tạo. Admin thêm chặn thủ công (mã thẻ thử nghiệm hoặc mã thiết bị, có lý do) và thu hồi; mọi thay đổi ghi audit.

**Báo cáo gian lận đến sau** (khiếu nại chủ thẻ, chargeback, thông báo của ngân hàng phát hành): `POST /api/transactions/{id}/fraud-reports`, mỗi giao dịch một báo cáo (gửi lại cùng nguồn + mã trả kết quả cũ, khác → 409 `FRAUD_REPORT_EXISTS`). Báo cáo gắn vào cảnh báo hiện có (sự kiện `FraudReportReceived`), vào case đang mở của thẻ, hoặc mở cảnh báo mới nguồn `FraudReport` (P1 từ 10.000 USD, còn lại P2). Báo cáo không tự thành kết luận và không đưa vào huấn luyện.

**Hiệu quả phát hiện** (Tổng quan, `detection` trong `GET /api/dashboard`): nhãn là giao dịch thuộc cảnh báo đã đóng là gian lận. Gồm số bắt được lúc đánh giá, số lọt qua (`ALLOW`), recall ước lượng, số báo cáo, và bảng so sánh shadow (luật/AI gắn cờ, chỉ AI, chỉ luật, gian lận xác nhận mỗi bên bắt được). Recall chỉ là ước lượng vì gian lận chưa bị báo cáo thì không đếm được.

**Hiệu quả theo từng luật** (trang Luật nghiệp vụ, `GET /api/rules/effectiveness?days=90`, `days=0` là toàn bộ): với mỗi dấu hiệu, số lần gắn cờ kiểm tra, số gian lận/hợp lệ/chưa rõ/đang mở theo kết luận cảnh báo (áp dụng cho cả case), precision kèm khoảng tin cậy Wilson 95%, số vụ gian lận chỉ luật đó bắt được ("bắt riêng"), phần gian lận bắt được trên tổng gian lận đã xác nhận (gồm vụ lọt phát hiện nhờ báo cáo), và số lần chỉ theo dõi trùng gian lận. Đánh giá gợi ý chỉ đưa ra khi có từ 30 kết luận gian lận/hợp lệ: cận trên < 10% → báo nhầm nhiều; cận dưới ≥ 30% → hiệu quả; không bắt riêng vụ nào → cân nhắc gộp. Các mốc là quy ước hỗ trợ xem xét; hệ thống không tự sửa luật và không đưa nhãn vào huấn luyện. Hạn chế: chỉ giao dịch có cảnh báo mới có kết luận.

**Cổng áp dụng mô hình cho Hybrid:** mô hình từ "Bộ dữ liệu của tôi" chỉ áp dụng được khi tập test có ít nhất 20 gian lận, PR-AUC test cao hơn mốc điểm luật trên cùng tập và tỷ lệ cần kiểm tra không quá 15%. Mọi lần đổi (kể cả quay về mặc định) cần lý do 10–500 ký tự; backend ghi audit `HYBRID_MODEL_SELECTED`. Chưa có duyệt hai người (maker-checker).

**Migration `20261221115132_CaseWatchlistReportsAndPolicyMode`:** thêm `EvaluationMode` (mặc định `RulesOnly`), `ModeSource` (bản ghi cũ là `Request`), bảng `AlertLinkedTransactions`, `Watchlist`, `FraudReports`. Không sửa giao dịch cũ.

Chi tiết: [đặc tả](docs/team/01-requirements.md), [triển khai và kiểm chứng](docs/team/02-implementation.md). Kiểm tra HTTP với database tạm: `.venv\Scripts\python.exe scripts\alert_check.py`. Kiểm tra UI tùy chọn: đặt `ALERT_UI_CHECK=1` rồi chạy script trên; cần Playwright và Edge, không cài thêm thư viện vào ứng dụng.

Nguồn ý tưởng và các tình huống luật được tham khảo từ dự án FraudShield Python trong thư mục bên cạnh; bản .NET/React được triển khai mới. Xem `THIRD_PARTY_NOTICES.md`.
