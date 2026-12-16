# FraudShield — đặc tả thiết kế UI/UX

Ngày: 19/11/2026 · Phiên bản: 0.1 · Bàn giao cho Dev theo `01-requirements.md` phiên bản 0.1.

Đây là tài liệu thiết kế, không phải thay đổi sản phẩm. Đã đối chiếu `CLAUDE.md`, `AGENTS.md`, `docs/ARCHITECTURE_MAP.md` và các file giao diện được giao, theo nội dung hiện có trong workspace. Chỉ đề xuất React state, API trình duyệt và icon từ `lucide-react` đang có; giữ API/DTO, quyền, validation, dữ liệu gửi và nghiệp vụ hiện tại. Không cài thư viện, không thiết kế lại thương hiệu. Các AC dưới đây tham chiếu đặc tả BA, không tạo AC mới.

## 1. Nguyên tắc và design token

### 1.1. Nguyên tắc

- Thứ tự đọc: tên trang và mục đích → hành động → dữ liệu → giải thích có thể mở rộng. Mỗi page heading tối đa một primary; hành động lưu luật ở đáy panel, hành động AI trong panel tương ứng.
- Giữ font Be Vietnam Pro và bảng màu xanh hiện tại. Chỉ dùng màu quyết định cho quyết định; quyền dùng màu trung tính. Màu luôn đi kèm chữ, không dùng màu làm tín hiệu duy nhất.
- Chỉ một chip môi trường cố định ở header. Tên chức năng “Dữ liệu mô phỏng”, nguồn của bộ dữ liệu và disclaimer về giới hạn đánh giá vẫn phải tồn tại vì có ý nghĩa nghiệp vụ riêng (BR-04).
- Giữ nguyên nội dung disclaimer, kể cả nội dung có điều kiện theo `RiskSignals`/`LegacyScore`, nguồn dữ liệu hoặc tình trạng mô hình; chỉ chuyển vào `details` phù hợp. Không viết lại logic chấm điểm theo mô tả thiết kế.
- Loading là đang tải, không phải dữ liệu rỗng hay số 0. Lỗi có hành động đóng/thử lại phù hợp; form lỗi giữ dữ liệu đã nhập. Không đổi snapshot lịch sử, không suy diễn BLOCK là gian lận xác nhận.

### 1.2. Hiện trạng `:root` trong `Front-end/src/styles.css`

**Không có CSS custom property nào trong `:root` hiện tại**, kể cả màu và bo góc. Không có biến `--…` hiện hữu để liệt kê. Các khai báo thực tế là:

| Thuộc tính hiện có | Giá trị |
|---|---|
| `font-family` | `"Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` |
| `color` | `#1d2939` |
| `background` | `#f5f7fa` |
| `font-synthesis` | `none` |
| `font-size` | `13px` |

Màu và bo góc đang hardcode trong các selector: focus input `#249781`; primary `#147d68`, hover `#106a59`; sidebar `#111e2e`; input/button radius `7px`, panel `10px`, modal `12px`, badge `5px`. Đây là **giá trị hiện có**, không phải biến hiện có.

### 1.3. Biến mới đề xuất trong `:root`

Chỉ chuyển các class liên quan đợt UI/UX này sang token; không yêu cầu chuẩn hoá toàn bộ CSS ngoài phạm vi. Hex chỉ khai báo trong CSS, không thêm hex trong TSX. Kích thước động như độ dài thanh điểm vẫn có thể tính từ dữ liệu.

| Biến mới | Giá trị đề xuất | Nguồn / sử dụng |
|---|---|---|
| `--c-brand` | `#249781` | Xanh thương hiệu hiện tại, điểm nhấn/focus |
| `--c-primary` / `--c-primary-hover` | `#147d68` / `#106a59` | Primary và hover hiện tại; giữ nền nút đậm để chữ trắng dễ đọc |
| `--c-text` / `--c-muted` | `#1d2939` / `#49576a` | Chữ chính / chữ phụ cần đọc; đều có sẵn trong CSS |
| `--c-page` / `--c-surface` | `#f5f7fa` / `#ffffff` | Nền trang / panel |
| `--c-border` / `--c-surface-hover` | `#dce2e9` / `#f3f6f8` | Viền input / hover secondary |
| `--c-sidebar` / `--c-nav-hover` | `#111e2e` / `#1d2e43` | Sidebar / hover menu |
| `--c-nav-active-bg` / `--c-nav-active-text` | `#1b3e40` / `#78d8bc` | Menu đang chọn |
| `--c-sidebar-text` | `#c1ccda` | Chữ và nhãn nhóm sidebar |
| `--c-allow` / `--c-review` / `--c-block` | `#36a88a` / `#d7a03d` / `#db6464` | Màu thanh điểm cũ hiện có; không dùng làm chữ nhỏ trên nền trắng |
| `--c-allow-bg` / `--c-allow-text` / `--c-allow-border` | `#edf7f2` / `#147d68` / `#d7ede2` | Badge ALLOW; chữ đậm hơn màu badge cũ |
| `--c-review-bg` / `--c-review-text` / `--c-review-border` | `#fff8e9` / `#a16207` / `#f3e8cb` | Badge REVIEW; tông hổ phách đang có trong CSS |
| `--c-block-bg` / `--c-block-text` / `--c-block-border` | `#fff0ef` / `#b84444` / `#f2ddda` | Badge BLOCK; đỏ đậm lấy từ nút danger hiện có |
| `--c-neutral-bg` / `--c-neutral-text` / `--c-neutral-border` | `#f4f6f8` / `#49576a` / `#dce2e7` | Badge quyền, không kế thừa `.allow` |
| `--c-env-bg` / `--c-env-text` / `--c-env-border` | `#edf5f2` / `#2a5c51` / `#d5e7e0` | Chip môi trường; tái dùng màu mode bar |
| `--c-chart-total` / `--c-chart-flagged` | `#d5e9e2` / `#309d82` | Cột biểu đồ và chú giải dùng chung token |
| `--c-overlay` | `#101d2d88` | Backdrop hiện tại |
| `--c-toast-success-bg` / `--c-toast-success-text` | `#153e35` / `#e0f7ed` | Toast thành công hiện tại |
| `--c-toast-error-bg` / `--c-toast-error-text` | `var(--c-block-bg)` / `var(--c-block-text)` | Toast lỗi |
| `--focus-ring` / `--focus-offset` | `2px solid var(--c-brand)` / `3px` | Viền focus-visible thống nhất |
| `--radius-badge` / `--radius-control` | `5px` / `7px` | Badge / input, select, button |
| `--radius-panel` / `--radius-modal` / `--radius-pill` | `10px` / `12px` / `999px` | Panel / modal / chip |
| `--sidebar-width` / `--sidebar-compact-width` | `248px` / `70px` | Desktop / ≤850px; giữ mức `215px` ở 851–1150px hiện có |

Khoảng cách dùng nhịp 4/8/12/16/24px; vùng bấm tối thiểu 44×44px ở thiết bị cảm ứng. Không giảm cỡ chữ để ép vừa nhãn. Dev/QA đo tương phản ở trạng thái thực tế (chữ thường ≥4,5:1, focus/control ≥3:1 với nền liền kề); chưa coi bảng token là bằng chứng đã kiểm thử trình duyệt.

## 2. Khung giao diện

Ký hiệu wireframe: `[P: …]` primary, `[S: …]` secondary, `[R: Làm mới]` secondary có `RefreshCw`, `>` phần thu gọn, `v` phần mở. Wireframe minh hoạ cấu trúc; số liệu là ví dụ, không phải dữ liệu thật.

### 2.1. Sidebar mở rộng và thu gọn

```text
>850px (248px; 215px ở 851–1150)     <=850px (70px)
+--------------------------------+  +--------+
| [logo] fraudshield              |  | [logo] |
|        RISK OPERATIONS          |  |        |
| Vận hành                       |  | --*--  |
| [icon] Tổng quan                |  | [TQ]   |
| [icon] Giao dịch                |  | [GD]   |
| [icon] Hàng đợi cảnh báo    [12] |  | [CB]12 |
| [icon] Liên kết thiết bị        |  | [LK]   |
| Cấu hình                       |  | --*--  |
| [icon] Luật nghiệp vụ           |  | [L]    |
| [icon] Mô hình AI               |  | [AI]   |
| Quản trị (chỉ Admin)            |  | --*--  |
| [icon] Nhật ký hệ thống         |  | [NK]   |
|          vùng co giãn          |  |        |
|--------------------------------|  |--------|
| [avatar] ten.nguoi.dung         |  | [AV]   |
|          Admin / Analyst        |  | [DX]   |
| [LogOut] Đăng xuất              |  +--------+
+--------------------------------+
* Nhãn nhóm ẩn thị giác nhưng còn tên truy cập của nhóm.
TQ/GD/CB/... chỉ minh hoạ icon, không phải chữ mới trong sản phẩm.
```

Khối user là nội dung tĩnh, không có onClick/tabIndex; chỉ nút Đăng xuất thực hiện logout. Ở bản gọn, tên/vai trò vẫn có text dành cho trình đọc màn hình; avatar có title tên/vai trò, không có tương tác. Mỗi menu có `title` và tên truy cập bằng tên trang. Badge cảnh báo là số nhỏ (trên 99 có thể ghi `99+`), tên truy cập đọc số đầy đủ; 0 không hiện badge. Không giữ rule CSS cũ ẩn toàn bộ `nav button b` ở ≤850px. Sidebar có vùng menu cuộn riêng khi thấp, user/logout vẫn tiếp cận được.

### 2.2. Header và page heading

```text
+--------------------------------------------------------------------------+
| Vận hành > Giao dịch   [Môi trường thử nghiệm · Dữ liệu mô phỏng]          |
+--------------------------------------------------------------------------+
| Giao dịch                                                                |
| Tra cứu giao dịch và xem căn cứ của từng quyết định phân tích.             |
| [R: Làm mới] [S: Dữ liệu mô phỏng] [S: Xuất CSV] [P: Tạo giao dịch]       |
+--------------------------------------------------------------------------+
| vùng dữ liệu / nội dung trang                                            |
+--------------------------------------------------------------------------+
| FraudShield                                                              |
+--------------------------------------------------------------------------+
```

Ở màn hình đủ chỗ, H1/mô tả bên trái, nhóm nút bên phải; khi thiếu chỗ, toàn bộ nhóm nút xuống hàng. Thứ tự DOM cũng là thứ tự đọc và Tab ở wireframe. Primary ở cuối nhóm, cạnh secondary Xuất CSV. Header không có avatar thứ hai, không “Local workspace”; không eyebrow; footer chỉ giữ tên sản phẩm, bỏ thông tin môi trường lặp.

| Thành phần | Hành vi | Trạng thái | AC |
|---|---|---|---|
| Nhóm menu và mục trang | Thứ tự Vận hành → Cấu hình → Quản trị; Analyst ẩn cả nhóm Quản trị | Mặc định chữ/icon; hover nền nav-hover; focus viền; active nền/nav-text và `aria-current="page"`; không disable vì tải dữ liệu | 01.1–01.2, 01.5, 02.4 |
| User / Đăng xuất | User tĩnh; nút riêng gọi đúng logout hiện tại, `aria-label="Đăng xuất"`; compact thêm title | User không hover dạng nút; logout hover/focus rõ; loading không thêm nếu logout đồng bộ hiện tại | 01.4 |
| Header, H1, chip | Breadcrumb nhóm > trang; chip luôn thấy, có thể xuống hai dòng; H1 một lần trong main | Nội dung tĩnh, không hover/focus giả | 01.3, 01.6–01.7 |
| RefreshButton | Tải dữ liệu của đúng trang, không đổi bộ lọc | Mặc định icon + chữ; hover secondary; focus ring; loading icon quay + disabled | 02.2, 02.4 |
| Thông báo | Lỗi/thành công cùng một vùng toast dưới phải, có nút Đóng thông báo | Success `role=status`; lỗi `role=alert`; có focus cho nút đóng; lỗi toàn cục xoá khi đổi trang | 01.8, 02.5 |

Lỗi validation/form hoặc lỗi đồng bộ cục bộ vẫn ở ngữ cảnh cần xử lý, không ép di chuyển toàn bộ lỗi vào toast. Nếu một lỗi toàn cục có banner và toast, dùng cùng nguồn state để tránh đọc lặp. Đổi trang huỷ/bỏ qua response cũ để lỗi trang trước không xuất hiện trở lại.

## 3. Thiết kế từng trang và modal

### 3.1. Tổng quan

```text
[H1 Tổng quan + mô tả]                                      [R: Làm mới]
+-------------------+-------------------+-------------------+------------------+
| Giao dịch đã      | Đề xuất cho phép  | Cảnh báo đang mở   | Đề xuất chặn    |
| phân tích: 87  -> | ALLOW: 60      -> | 12              -> | BLOCK: 4     -> |
+-------------------+-------------------+-------------------+------------------+
+------------------------------------------+---------------------------------+
| Hoạt động giao dịch                      | Trạng thái hệ thống             |
| Ngày UTC · Tối đa 10.000 bản ghi gần nhất | API / Luật vN / AI / Độ trễ     |
|        | |    | |    | |                 | > Giải thích                    |
| [Tổng giao dịch] [Có cảnh báo]            |                                 |
+------------------------------------------+---------------------------------+
| > Giải thích quyết định (giữ disclaimer BLOCK)                               |
+----------------------------------------------------------------------------+
| Giao dịch gần đây                       Xem tất cả giao dịch ->             |
| [cột giao dịch như bảng trang Giao dịch; tối đa 5 dòng mới nhất]              |
+----------------------------------------------------------------------------+
```

| Thành phần | Hành vi | Trạng thái | AC |
|---|---|---|---|
| Bốn thẻ thống kê | Là button; lần lượt sang transactions, transactions?decision=ALLOW, alerts, transactions?decision=BLOCK | Mặc định có mũi tên gợi tương tác; hover nền; focus ring; loading số `—`/Đang tải, vẫn có thể điều hướng; 0 là số hợp lệ sau tải | 02.3–02.4 |
| Heading | Chỉ Làm mới; bỏ hai nút Xem giao dịch/Xem cảnh báo | Theo RefreshButton | 02.1–02.2 |
| Biểu đồ | Mỗi cột có title `Ngày {ngày UTC}: tổng {n} giao dịch, {k} có cảnh báo`; hai màu khớp chú giải | Loading có status; rỗng có Empty; mỗi cột focus được và có aria-label cùng nội dung title cho bàn phím/đọc màn hình; không giả là button | 03.2 |
| Bảng gần đây | Dùng nguồn trang đầu, bỏ search/decision cũ, chỉ lấy tối đa 5 bản ghi mới nhất; không toolbar/phân trang | Row hover/focus như bảng Giao dịch; loading riêng, Empty khi tải xong; lỗi không hiện thành Empty | 03.1, 04.4 |
| Xem tất cả giao dịch → | Link `#/transactions`, xoá bộ lọc từ lần tra cứu trước | Hover gạch chân, focus ring; luôn có kể cả bảng rỗng | 03.1 |
| Giải thích / trạng thái hệ thống | Giữ nội dung độ trễ và nhãn sau kiểm tra; không giấu hẳn system-panel trên mobile | Details mặc định đóng, summary hover/focus; dữ liệu chưa tải hiện `—` | BR-04, 02.4 |

Không dùng trangNo/search/filter đang ở trang Giao dịch để lấy bảng Tổng quan. Không tự sort lại một trang phân trang rồi tuyên bố đó là 5 bản ghi mới nhất toàn hệ thống; dùng thứ tự mới nhất của truy vấn danh sách hiện có và xác minh khi triển khai, không thêm tham số sort/API mới nếu chưa được BA giao.

### 3.2. Giao dịch

```text
[H1 Giao dịch + mô tả]
      [R: Làm mới] [S: Dữ liệu mô phỏng] [S: Xuất CSV] [P: Tạo giao dịch]
+----------------------------------------------------------------------------+
| Danh sách giao dịch                                                        |
| [Tìm người dùng hoặc merchant........] [Tất cả quyết định v] [Xoá bộ lọc]   |
| Giao dịch/người dùng | Số tiền | Dấu hiệu/đánh giá | Quyết định | Giờ | [↗] |
| ...                  ...       ...               REVIEW · Cần kiểm tra     |
| Hiển thị 1–12 / 87 giao dịch · Trang 1/8           [< Trước] [Sau >]         |
+----------------------------------------------------------------------------+
```

| Thành phần | Hành vi | Trạng thái | AC |
|---|---|---|---|
| Các nút heading | Mở demo/form; Xuất CSV gọi chức năng hiện tại (xuất hiện có, không ngụ ý xuất đúng bộ lọc) | Một primary; hover/focus chung; export loading `Đang xuất…` và disabled để tránh bấm lặp; Refresh không xoá filter | 02.1–02.2, 04.1 |
| Tìm kiếm / quyết định | Giữ debounce và query hiện tại; đổi filter/search về trang 1; nhãn tiếng Việt + mã, API vẫn ALLOW/REVIEW/BLOCK | Label truy cập riêng; focus ring; không khoá nhập trong khi đang tải danh sách | 04.2 |
| Xoá bộ lọc | Chỉ hiện khi search hoặc decision có giá trị; reset cả hai và trang 1 | Secondary; hover/focus; focus sau xoá về ô tìm kiếm vì nút sẽ biến mất | 04.6 |
| Row và nút cuối | Row có `tabIndex=0`, aria-label `Xem chi tiết giao dịch {id}, người dùng {userId}`; Enter/Space mở Detail; nút icon cuối có title/aria-label Xem chi tiết | Hover nền nhẹ; focus viền quanh row; loading detail chống gửi lặp theo giao dịch; Space preventDefault; icon click không kích hoạt row lần hai | 04.4, 02.4 |
| Dấu hiệu / thanh điểm lịch sử | Giữ nhánh RiskSignals và LegacyScore; nhóm dấu hiệu/thiếu lịch sử không bị thay bằng điểm | Màu thanh lấy class theo decision và `--c-allow/review/block`; giá trị vẫn có chữ; không gọi là xác suất | 04.5, BR-01, BR-04 |
| Phân trang | `start=(page−1)*12+1`, `end=min(page*12,total)`, pages=ceil(total/12) | Chevron + chữ; Trước disabled ở đầu, Sau ở cuối; cả hai disabled khi tải; rỗng `Hiển thị 0–0 / 0 giao dịch · Trang 0/0` | 04.3 |
| Empty / lỗi | Phân biệt không có kết quả và lỗi; giữ filter khi thử lại | Loading status trước Empty; Empty chỉ sau response thành công; lỗi có đóng và Làm mới để thử lại | 02.2, 02.5, 04.6 |

Khi tổng giảm làm trang hiện tại vượt giới hạn sau Làm mới, đưa về trang cuối hợp lệ rồi tải lại bằng query hiện tại; không hiển thị khoảng số ngược. Trên Tổng quan không dùng footer phân trang này.

### 3.3. Modal Dữ liệu mô phỏng

```text
                 nền tối; body bên dưới không cuộn
+------------------------------------------------------------------+
| Dữ liệu mô phỏng                                            [Đóng] |
| LUẬT KẾT HỢP AI · HYBRID                                           |
| Gồm giao dịch thông thường, giá trị cao, chuỗi liên tiếp và        |
| nhiều tài khoản dùng chung thiết bị.                              |
| Mỗi lần tạo thêm 18 giao dịch. Kết quả REVIEW hoặc BLOCK sẽ        |
| tạo cảnh báo.                                                     |
| Analyst phụ trách [Chọn analyst phụ trách......................v] |
| Cảnh báo mới sẽ được phân công cho analyst đã chọn.               |
| [Lỗi tải analyst nếu có]                              [Thử lại]  |
| [Lỗi tạo nếu có]                                                  |
|                            [S: Huỷ] [P: Tạo 18 giao dịch mẫu]    |
+------------------------------------------------------------------+
```

| Thành phần | Hành vi | Trạng thái | AC |
|---|---|---|---|
| Modal | Mở từ heading, đóng theo Modal chung | Focus phần tử khả dụng đầu tiên; Esc/backdrop/Đóng/Huỷ chỉ khi không busy; trả focus về nút Dữ liệu mô phỏng | 04.1, 05.1–05.2 |
| Chọn analyst | Chỉ dùng danh sách Analyst hiện tại; giữ id/string→number và kiểm tra lựa chọn hợp lệ như cũ | Đang tải analyst… + select disabled; không có tài khoản: `Chưa có tài khoản Analyst để phân công.`; lỗi kèm Thử lại; hover/focus chuẩn | 04.1 |
| Thử lại | Nạp lại danh sách, không tự tạo giao dịch | Secondary; disabled khi đang tải; lỗi và lựa chọn không bị che bởi toast bên ngoài modal | 04.1, 02.4 |
| Tạo 18 giao dịch mẫu | Giữ POST `/demo` với Hybrid và ownerUserId hiện tại; không thêm form/API mới | Disabled nếu chưa chọn hợp lệ, loading danh sách, lỗi danh sách hoặc busy; gửi: `Đang tạo…`, spinner, khoá thao tác tạo/đóng | 04.1, BR-01 |
| Kết quả | Thành công đóng modal, refresh danh sách/counter bằng luồng hiện tại và toast tên analyst + số thực trả về; lỗi giữ modal và lựa chọn để thử lại | Success status có Đóng; lỗi inline role=alert, busy trả false sau thất bại; không tuyên bố retry demo là idempotent | 04.1, 02.5 |

Bỏ helper quảng bá trùng “Chuẩn bị các tình huống mẫu…” khi chuyển panel thành modal; giữ mô tả tình huống, số lượng, hệ quả tạo cảnh báo và hướng phân công. Nhãn chức năng không tạo thêm chip môi trường.

### 3.4. Modal Tạo giao dịch

```text
+------------------------------------------------------------------+
| Tạo giao dịch mới                                          [Đóng] |
| Nhập thông tin để tạo và phân tích giao dịch.                      |
| Thông tin giao dịch                                              |
| Người dùng [.............]   Số tiền VND [1500000...............]  |
|                             = 1.500.000 ₫                        |
| Merchant [...............]   Nhóm merchant [Tạp hoá............v] |
| Thời gian giao dịch [datetime-local............................]  |
| Thông tin truy cập                                               |
| Quốc gia [VN]   Thiết bị [...........]  Địa chỉ IP [.............] |
| Cách phân tích [Chỉ dùng luật / Luật kết hợp AI giao dịch VND v]  |
| > Lưu ý dữ liệu                                                  |
| [Lỗi form nếu có]                                                |
|                       [S: Huỷ] [P: Tạo và phân tích giao dịch]     |
+------------------------------------------------------------------+
```

| Thành phần | Hành vi | Trạng thái | AC |
|---|---|---|---|
| Hai nhóm và Cách phân tích | Fieldset/legend hoặc heading liên kết nhóm; giữ toàn bộ input/name, required, min/max/step, default quốc gia và mode hiện tại | Input label rõ; hover viền; focus ring; khoá sửa khi busy để nội dung hiển thị khớp request đang gửi | 05.3, BR-01 |
| Số tiền | Number input giữ số thuần; dòng dưới format vi-VN/VND, gắn aria-describedby | Trống không hiện số 0 giả; hợp lệ hiện `= 1.500.000 ₫`; sai giới hạn dùng validation hiện tại; không đổi số để hiển thị | 05.3 |
| Nhóm merchant | Nhãn tiếng Việt từ bảng mục 6; option có value tiếng Anh tường minh | Default grocery như cũ; hover/focus chuẩn; disabled busy | 05.3 |
| Thời gian | Giữ datetime-local, step giây và chuyển ISO như cũ; trống không tự thêm timestamp vào request | Helper múi giờ/cùng thời điểm giữ nguyên, có thể nằm trong Lưu ý dữ liệu, liên kết mô tả từ input | 05.3, BR-01 |
| Lưu ý dữ liệu | Details mặc định đóng; chứa nguyên văn helper nghiệp vụ hiện có (mục 6.4) | Summary hover/focus, Enter/Space native; không xoá cảnh báo dữ liệu chưa xác minh | 05.3, BR-04 |
| Huỷ / Đóng / gửi | Huỷ type=button; submit giữ `submission` ref qua retry; cùng body tái dùng ID, đổi body tạo ID mới | Gửi `Đang tạo giao dịch…` + spinner; tất cả cách đóng disabled khi busy; lỗi giữ trường và ref; không remount form chỉ vì báo lỗi | 05.1–05.3, BR-01 |
| Sau thành công | Giữ luồng hiện tại: đóng form → danh sách giao dịch bỏ filter → mở Detail của kết quả, refresh và toast | Chuyển focus vào Detail mới; chỉ trả về nút Tạo giao dịch sau khi đóng Detail nếu opener form đã mất | 05.1, BR-01 |

### 3.5. Modal Chi tiết giao dịch

```text
+----------------------------------------------------------------------+
| Chi tiết giao dịch                                            [Đóng] |
| {id đầy đủ, có thể xuống dòng}                                        |
| {userId} · {merchant}                                                |
| 1.500.000 ₫                 [REVIEW · Cần kiểm tra]                   |
| [P: Mở cảnh báo của giao dịch]       (chỉ decision khác ALLOW)        |
| [Điểm/nhóm/AI/ngưỡng đúng theo nhánh dữ liệu hiện có]                 |
| Căn cứ / các nhóm dấu hiệu                                            |
| > Giải thích                                                         |
| > Đặc trưng đã dùng để đánh giá                                      |
| Kết luận cũ — chưa xác minh theo quy trình Alert (nếu có)             |
+----------------------------------------------------------------------+
```

| Thành phần | Hành vi | Trạng thái | AC |
|---|---|---|---|
| Tóm tắt và quyết định | Dùng DecisionBadge; giữ số tiền và mã giao dịch, snapshot luật/mô hình/ngưỡng | Text tĩnh; không gắn hành động vào badge; null điểm là Chưa đánh giá/Không khả dụng như nhánh hiện tại, không thành 0 | 05.4, BR-03–BR-04 |
| Mở cảnh báo của giao dịch | Primary ngay dưới tóm tắt nếu decision ≠ ALLOW; đóng Detail, sang alerts với initialSearch=id hiện có | Hover/focus primary; ALLOW không render; không gọi API nhận việc/đóng cảnh báo từ Detail | 05.4, BR-01 |
| Giải thích / đặc trưng | Giữ riêng details đặc trưng; gom helper về điểm, phương pháp, cảnh báo kết luận vào Giải thích | Đặc trưng và Giải thích mặc định đóng; summary có focus; nguyên văn giữ theo từng điều kiện | 05.4, BR-04 |
| Căn cứ / review cũ | Giữ RiskFindings, source/reference, evidence và nhãn “chưa xác minh”; không thay review lịch sử thành workflow Alert mới | Tham chiếu có focus; phần dài xuống dòng; nhãn cảnh báo vẫn đi kèm nội dung | BR-01, BR-04 |
| Đóng modal | Modal chung, không mutation nên busy=false | Esc/backdrop/Đóng; trả focus về row/nút đã mở nếu còn; chuyển route thì focus H1 trang đích | 05.1–05.2 |

### 3.6. Luật nghiệp vụ và xác nhận lưu

```text
[H1 Luật nghiệp vụ + mô tả]                   (không primary tại heading)
+------------------------------------------------------------------------+
| Cấu hình chính sách · Phiên bản N             [Có quyền chỉnh sửa]      |
| Ngưỡng AI tham khảo: {ngưỡng} · Mô hình {phiên bản} · Nguồn {nguồn}      |
| > Cách chính sách hoạt động                                             |
| Phương pháp đánh giá [.................................v]              |
| [Các trường theo RiskSignals hoặc LegacyScore hiện tại]                |
| [toggle] Kiểm tra hạn mức  [toggle] Phát hiện chuỗi giao dịch           |
| [toggle] Kiểm tra truy cập [toggle] So sánh lịch sử cá nhân             |
| > Nguồn tham khảo và đối chiếu luật                                     |
|------------------------------------------------------------------------|
| Có thay đổi chưa lưu        [S: Hoàn tác] [P: Lưu phiên bản mới]        | <- sticky
+------------------------------------------------------------------------+

+-------------------------------------------------------------+
| Xác nhận lưu luật                                    [Đóng] |
| Phiên bản {N+1} sẽ áp dụng cho mọi giao dịch mới.             |
|                             [S: Huỷ] [P: Lưu phiên bản mới] |
+-------------------------------------------------------------+
```

| Thành phần | Hành vi | Trạng thái | AC |
|---|---|---|---|
| Quyền | Admin: Có quyền chỉnh sửa; Analyst: Chỉ xem | Badge trung tính; Analyst input disabled theo hiện tại, không có hành động lưu; chữ Chỉ xem giải thích hạn chế | 06.2 |
| Giải thích chính sách | Gom các notice đang render (theo signal/legacy) vào một details, giữ nguyên mọi đoạn và helper dài; nguồn tham khảo vẫn là details riêng | Mặc định đóng; summary hover/focus; không render lẫn nội dung của hai chiến lược | 06.1, BR-04 |
| Ngưỡng tham khảo | Một dòng ngoài details, lấy activeModelMetrics hiện tại; không thêm ô sửa ngưỡng AI | Chưa tải: `Ngưỡng AI tham khảo: chưa có dữ liệu.`; giữ nguyên giải thích fallback trong details; không lấy ngưỡng này thay snapshot lịch sử | 06.1 |
| Dirty / Hoàn tác | So giá trị các trường chỉnh sửa với bản lưu gần nhất, gồm strategy/toggle; Hoàn tác phục hồi bản lưu và xoá lỗi cục bộ | Chỉ dirty hiện Có thay đổi chưa lưu; Hoàn tác disabled khi sạch/busy; lỗi lưu giữ dirty; thành công dùng policy trả về làm baseline | 06.3 |
| Lưu | Enabled khi Admin + dirty + không busy + signalMode hợp lệ như hiện tại; native validation trước xác nhận | Mặc định disabled khi sạch; focus/hover primary khi bật; không cho lưu LegacyScore hiện chỉ đọc | 06.3–06.4, BR-01 |
| ConfirmDialog | Chụp draft cần lưu; xác nhận một lần mới gọi savePolicy; Huỷ/Esc/backdrop không gọi API | Focus đầu vào Huỷ; đang lưu busy chặn mọi cách đóng, xác nhận `Đang lưu…`; lỗi giữ draft, mở lại thao tác thử sau khi báo lỗi | 06.4, 05.1 |
| Thanh nút | Sticky bottom=0 trong panel, nền đặc, viền trên, chừa khoảng cuối form | Không che field/focus hoặc nguồn tham khảo; mobile nút xuống dòng; Analyst không có nút lưu giả | 06.5 |
| Toggle | CSS trên input type=checkbox có label gắn đúng; giữ checked và key hiện tại | Bật/tắt có vị trí thumb và chữ, không chỉ màu; Space native; focus ở input/thể hiện trên track; disabled theo canEdit/busy | 06.6, 02.4 |

Không thêm cảnh báo rời trang/auto-save vì BA chưa yêu cầu. Hoàn tác là thao tác local, không gọi API.

### 3.7. Mô hình AI và xác nhận áp dụng

```text
[H1 Mô hình AI + mô tả]
+------------------------------------------------------------------------+
| Mô hình áp dụng cho Hybrid                                              |
| Đang áp dụng: {tên} · {phiên bản}                                       |
| Chọn mô hình đã huấn luyện [......................................v]  |
| [P: Áp dụng cho Hybrid toàn hệ thống] [S: Làm mới danh sách]             |
| > Giải thích                                                           |
+------------------------------------------------------------------------+
| [AI giao dịch VND*] [Bộ dữ liệu của tôi] [Dữ liệu thực ULB]               |
+----------------------------------------+-------------------------------+
| Mô hình giao dịch VND [READY/OFFLINE]   | So sánh trên cùng giao dịch    |
| Phiên bản / nguồn / ngày               | [Chọn giao dịch v]             |
| Precision | Recall | F1 | PR AUC (AP)  | [P: So sánh luật và AI]        |
| ROC AUC                                | Kết quả và snapshot ngưỡng     |
| Ma trận TN / FP / FN / TP              | > Giải thích                  |
| > Giải thích                           |                               |
+----------------------------------------+-------------------------------+

Tab Bộ dữ liệu của tôi:
| [Tên bộ dữ liệu.....] [Tạo bộ dữ liệu] | [Chọn bộ dữ liệu v]           |
| Trạng thái / số bản ghi / số có nhãn / nguồn                            |
| Sinh dữ liệu: [số mẫu] [seed] [Sinh giao dịch vào bộ này]                |
| Nhập một giao dịch: [các trường + nhãn hiện tại]                        |
| [Thêm giao dịch] [Chấm thử với mô hình của bộ này (khi sẵn sàng)]        |
| [Huấn luyện bộ dữ liệu này] [Tải bộ dữ liệu CSV] [Xóa bộ dữ liệu]        |
| > Giải thích | Metrics | 20 giao dịch được thêm gần nhất               |

Tab Dữ liệu thực ULB:
| Mô hình / nguồn / số gốc và dòng trùng / Metrics                         |
| Chấm thử giao dịch ULB: [Mẫu từ tập test v] [JSON đặc trưng........]     |
| [Chấm bằng mô hình dữ liệu thực] | kết quả | > Giải thích                |

+-----------------------------------------------------------------------+
| Xác nhận áp dụng mô hình                                       [Đóng] |
| Áp dụng mô hình “{tên}” ({phiên bản}) cho Hybrid toàn hệ thống?          |
| Phạm vi: giao dịch Hybrid mới và chức năng so sánh.                     |
|                    [S: Huỷ] [P: Áp dụng cho Hybrid toàn hệ thống]       |
+-----------------------------------------------------------------------+
```

| Thành phần | Hành vi | Trạng thái | AC |
|---|---|---|---|
| Tabs | Default `native`; thứ tự native → datasets → real; ARIA và phím mục 7 | Selected rõ bằng nền/viền; hover/focus; chỉ selected có tabIndex=0; tải nội dung không khoá tab khác | 07.1–07.2 |
| Selector Hybrid | Giữ `canManage`, options, bản đang áp dụng không còn trong options và payload datasetId/null hiện có | Analyst chỉ xem trạng thái; Admin chọn; busy disabled select/nút; giữ predicate chặn bản active thiếu option như cũ; không tự thêm quy tắc eligibility | 07.4, BR-01 |
| Áp dụng / xác nhận | Chọn mô hình chưa gọi API; nhấn Áp dụng mở ConfirmDialog có tên/phiên bản đã chọn; Huỷ không gọi POST | Xác nhận mới POST; busy `Đang áp dụng…`; lỗi giữ lựa chọn để thử lại; thành công cập nhật active, modelRevision và toast | 07.4, 02.5 |
| Làm mới danh sách | Tải lại đúng danh sách selector, khác Làm mới dữ liệu trang | Secondary, `RefreshCw`; busy disabled; giữ hành vi load hiện tại, không tự áp dụng sau tải | 07.4, 02.4 |
| Metrics cả ba tab | Ánh xạ key bằng bảng mục 6, gồm AP đổi nhãn thành PR AUC (AP) | Null/thiếu hiển thị `—`; không tự suy ra 0; loading/status/Empty phân biệt; không đổi dữ liệu hay cách tính | 07.3 |
| So sánh VND | Giữ API/features snapshot hiện có và nhánh RiskSignals/LegacyScore | Chưa chọn hoặc busy disabled; `Đang so sánh…`; chọn giao dịch khác xoá kết quả cũ; quyết định có mã + nhãn | 07.3, BR-01, BR-03 |
| Bộ dữ liệu cá nhân | Giữ mọi form/action, giới hạn, quyền và polling hiện tại; chỉ sắp xếp, đổi nhãn chung, thu giải thích | Không có dataset: hướng dẫn tạo; draft/training/ready/failed có nhãn hiện tại; train disabled khi busy/training hoặc <500 nhãn như cũ; download disabled khi busy/rỗng; xoá giữ xác nhận hiện tại | BR-01, BR-04, 02.4 |
| Chấm ULB | Giữ chọn mẫu, JSON, POST và kết quả riêng ULB | Chưa nhập/busy disabled; Đang chấm…; lỗi JSON inline; không tạo giao dịch/cảnh báo VND | BR-01, BR-04 |
| Các khối Giải thích | Giữ nội dung giới hạn dữ liệu, calibration, ngưỡng, nguồn nhãn và train lại; không biến warning thành một badge nguồn đơn thuần | Details mặc định đóng, summary focus; lỗi API/JSON không bị thu gọn vào đây | BR-04 |

Primary trong panel AI giữ theo tác vụ của từng panel; page heading không có primary. Dùng class `.hybrid-model-panel` với margin dưới thay inline `style={{ marginBottom: 18 }}`. Giữ chức năng huấn luyện nền sẵn có trong giao diện; bước thiết kế này không chạy huấn luyện và không thêm luồng huấn luyện trong request.

### 3.8. Liên kết thiết bị

```text
[H1 Liên kết thiết bị + mô tả]                              [R: Làm mới]
+------------------------------------------------------------------------+
| Thiết bị có liên kết                                                    |
| > Giải thích                                                           |
| [Network] Device {mã rút gọn}… · {n} giao dịch                           |
|           [user-001 ->] [user-002 ->] [user-003 ->]                     |
+------------------------------------------------------------------------+
```

| Thành phần | Hành vi | Trạng thái | AC |
|---|---|---|---|
| Chip người dùng | Link `#/transactions?search={encodeURIComponent(userId)}`; bỏ decision cũ, trang 1, ô tìm kiếm đúng mã | Hover nền/gạch chân; focus ring; tên truy cập `Xem giao dịch của {userId}`; không vô hiệu khi có 0 kết quả | 08.1, 02.4 |
| Nhóm thiết bị | Giữ số giao dịch và mã rút gọn hiện tại; không diễn giải liên kết là gian lận | Chữ dài wrap; loading status; Empty sau tải; không dùng user chip như tag tĩnh | 08.1, BR-04 |
| Giải thích | Giữ câu `Quan hệ trong tối đa 10.000 giao dịch gần nhất. Cùng thiết bị là tín hiệu cần xác minh.` | Details mặc định đóng, summary có focus | BR-04 |
| Làm mới | Tải dữ liệu dashboard/network hiện tại | Loading icon quay + disabled; lỗi có đóng và có thể thử bằng Làm mới | 02.2, 02.5 |

### 3.9. Nhật ký hệ thống

```text
[H1 Nhật ký hệ thống + mô tả]                               [R: Làm mới]
+------------------------------------------------------------------------+
| Lịch sử thay đổi và kiểm tra                                            |
| Lọc hành động hoặc người thực hiện [.................................] |
| {hành động}                                                            |
| {người thực hiện} · 19/11/2026 14:30:00                                 |
| > Chi tiết sự kiện                                                     |
| {hành động tiếp theo ...}                                              |
+------------------------------------------------------------------------+
```

| Thành phần | Hành vi | Trạng thái | AC |
|---|---|---|---|
| Quyền trang | Chỉ Admin thấy menu/nội dung và tải audit; Analyst hash audit về overview | Không flash nội dung hoặc gọi audit trước kiểm quyền | 01.1–01.2 |
| Ô lọc | Lọc client trên tập audit đã tải: chuỗi trim, không phân biệt hoa/thường, match action HOẶC actor; không thêm API | Focus ring; không khoá khi tải lại; không có kết quả ghi Không có sự kiện phù hợp; không ngụ ý lọc toàn bộ DB | 08.2 |
| Thời gian | `new Date(at).toLocaleString("vi-VN")`, giờ theo máy người xem như hiện tại | Dữ liệu lỗi/thiếu hiện `—`; không đổi mốc thời gian gốc | 08.2 |
| Chi tiết | Nội dung dài đặt trong details Chi tiết sự kiện; giữ nguyên text, không render HTML từ dữ liệu | Mặc định đóng; summary hover/focus; code/pre wrap, không đẩy rộng viewport | 08.2, 02.4 |
| Làm mới / Empty | Refresh audit, giữ nội dung ô lọc; phân biệt chưa có sự kiện với không khớp lọc | Loading status, nút disabled; lỗi không hiển thị thành danh sách rỗng thành công | 02.2, 02.5, 08.2 |

### 3.10. Hàng đợi cảnh báo — chỉ toolbar và nút/phân trang

```text
[H1 Hàng đợi cảnh báo + mô tả]                              [R: Làm mới]
+------------------------------------------------------------------------+
| Công việc điều tra · [các số liệu hiện tại]                              |
| Đồng bộ / dữ liệu có thể đã cũ (giữ nguyên)                             |
| [Tìm cảnh báo...] [Trạng thái v] [Ưu tiên v] [Phụ trách v] [ ] Quá hạn  |
| [Bảng và workflow hiện tại — không thiết kế lại]                         |
| Hiển thị 1–20 / 87 cảnh báo · Trang 1/5          [< Trước] [Sau >]       |
+------------------------------------------------------------------------+
```

| Thành phần | Hành vi | Trạng thái | AC |
|---|---|---|---|
| Làm mới heading | Gọi đúng `reload` của AlertQueue; bỏ nút Tải lại trong panel | Icon/chữ chung; phản ánh tải thật của queue, disabled trong request thủ công; không dựa vào việc callback setState đã resolve | 02.2 |
| Bộ lọc toolbar | Giữ mọi field/default/value, filterChanged về trang 1, polling/sync hiện tại | Wrap khi hẹp; focus rõ; label checkbox không mất khi xuống dòng; không đổi workflow | 02.4, phạm vi BA §2 |
| Phân trang queue | Giữ size=20; dùng công thức như giao dịch nhưng đơn vị cảnh báo | Chevron + chữ; đầu/cuối disabled; cả hai disabled khi request chưa có dữ liệu trang mới; loading dùng `—` chứ không giả 0 | 02.2, phạm vi BA §2 |
| Trạng thái rỗng/lỗi | Giữ nội dung sync/error hiện tại và quyền hiện tại | Không sửa SLA, nhận việc, kết luận, timeline hoặc command | BR-01 |

Đề xuất cầu nối UI nhỏ, không đưa workflow vào App: AlertQueue nhận callback đăng ký `{ reload, loading }` ổn định (ví dụ `onRefreshControlChange`); App lưu handle và render RefreshButton tại heading, gọi chính reload đã có. Queue báo loading từ request GET danh sách và dọn handle khi unmount; không đổi debounce, polling, generation/AbortController hoặc onChanged. Tránh vừa tăng revision vừa gọi reload dẫn đến hai lần tải. Việc bổ sung trạng thái tải chỉ phục vụ nút, không thay xử lý dữ liệu.

Không chuyển AlertInspector sang Modal chung trong đợt này; xem vấn đề phạm vi ở cuối tài liệu. Giữ nguyên tất cả nút workflow và phân trang timeline bên trong inspector.

## 4. Đặc tả component dùng chung trong `components/common.tsx`

### 4.1. Giữ tương thích

Giữ nguyên `Badge({ value }: { value: string })` và `Empty({ text, detail }: { text: string; detail: string })`, không thêm prop bắt buộc/đổi ý nghĩa. Badge vẫn dùng cho READY/OFFLINE hoặc trạng thái khác. Không tự dịch mọi value của Badge. Component quyết định mới chỉ thay các chỗ hiển thị decision trong phạm vi được giao; không sửa bảng/nội dung Alert chỉ để thay badge.

### 4.2. Modal

Hợp đồng props đề xuất (thiết kế TypeScript, chưa phải code triển khai):

```ts
type ModalProps = {
  title: string;
  labelledBy: string; // id duy nhất của h2 do Modal render
  onClose: () => void;
  busy: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string; // detail / confirm, không chứa style màu inline
};
```

Chủ sở hữu conditionally render để mở/đóng; Modal không giữ thêm state open riêng. Header luôn có nút type=button, aria-label Đóng; footer không bắt buộc vì form có thể tự chứa footer để giữ submit native. Nếu footer nằm ngoài form, submit dùng `form={formId}` và id ổn định.

| Khía cạnh | Hành vi bắt buộc |
|---|---|
| Semantics | Khung `role="dialog"`, `aria-modal="true"`, `aria-labelledby={labelledBy}`; h2 id tương ứng; `aria-busy` theo busy. Không gán aria-label thay title đã liên kết. |
| Focus vào | Lưu `document.activeElement` trước mở; sau mount focus phần tử tương tác khả dụng đầu tiên theo DOM. Header Đóng là đầu tiên ở modal thông thường; ConfirmDialog ưu tiên Huỷ bằng thứ tự DOM footer/header phù hợp. Không có phần tử khả dụng thì focus khung `tabIndex=-1`. |
| Trap | Tab ở cuối về đầu, Shift+Tab ở đầu về cuối; tính lại danh sách khi children/loading/details thay đổi; loại disabled/hidden. focusin ngoài modal được đưa lại vào modal. Nội dung nền được inert trong lúc mở và khôi phục khi đóng. |
| Esc | Chặn và gọi onClose một lần khi !busy; busy không đóng. Cleanup key listener, không đăng ký lại liên tục theo render. |
| Backdrop | Chỉ đóng khi pointer bắt đầu và kết thúc trên chính backdrop; click hoặc kéo từ nội dung ra ngoài không đóng. Không để event click bên trong nổi lên thành đóng. Busy luôn chặn. |
| Busy | Chặn Esc/backdrop/Đóng/Huỷ; form/action tự disabled thao tác mutation. Giữ focus hiện tại nếu còn khả dụng, nếu mất thì focus khung; thông báo Đang xử lý… qua status. |
| Trả focus | Khi đóng về opener còn tồn tại/khả dụng (row cũng là opener hợp lệ). Nếu opener đã mất: nút mở tương ứng trong trang; nếu đã đổi route: H1/main trang đích. Không đưa focus vào vùng nền đang inert. |
| Scroll | Lưu inline overflow và scroll hiện tại của body, khoá cuộn; scrollbar compensation nếu cần để tránh giật layout; restore chính xác trong cleanup. Modal cuộn nội dung riêng, `max-height` theo dvh có fallback vh. |
| Lifecycle | Effect có cleanup đầy đủ, hoạt động trong React StrictMode. Không mở hai modal cùng lúc: form→detail là thay thế tuần tự; confirm chỉ mở từ trang/panel. |

Chiều rộng tham chiếu: demo/form 650px, detail 720px, confirm tối đa 480px; tất cả giới hạn theo viewport trừ padding. Không đặt chiều cao cố định gây cắt nội dung. Phần tử cuối/focus phải cuộn vào vùng nhìn thấy.

### 4.3. ConfirmDialog

Props đề xuất: `title`, `labelledBy`, `children` (nội dung xác nhận), `confirmLabel`, `onConfirm: () => void | Promise<void>`, `onClose`, `busy`. Dùng Modal làm nền tảng; footer gồm Huỷ (secondary) và xác nhận (primary). Focus đầu vào Huỷ; có thể bố trí Đóng ở cuối thứ tự DOM nhưng định vị ở header để bảo đảm quy tắc phần tử đầu tiên. Escape/backdrop tương đương Huỷ khi không busy. Không dùng `window.confirm` cho hai xác nhận mới.

Cha sở hữu busy/request/error để không có hai state mutation cạnh tranh. Guard xác nhận lặp ngay trước gọi request. Nội dung có tên mô hình/phiên bản hoặc số phiên bản luật đúng với draft tại thời điểm mở. Lỗi không bỏ dữ liệu; thông báo trong ngữ cảnh và cho thử lại. Không tự bắt đầu request trong effect khi mở dialog.

### 4.4. DecisionBadge và nhãn quyết định

`decisionLabel(value: string): string` trả nhãn tiếng Việt theo mục 6; `DecisionBadge({ value }: { value: string })` hiển thị **mã và nhãn**: `ALLOW · Cho phép`, `REVIEW · Cần kiểm tra`, `BLOCK · Đề xuất chặn`. Giá trị lạ dùng badge trung tính và text `Chưa có nhãn quyết định ({value})`; null/thiếu được caller xử lý thành `—`, không ép sang ALLOW.

Badge không tương tác, không tabindex, không đọc mã/nhãn hai lần qua aria-label trùng nội dung. Chấm màu trang trí aria-hidden. Hàm nhãn tái dùng cho option, so sánh và text; không dùng chuỗi đã dịch làm value API. Nhóm dấu hiệu OBSERVE/INFO và trạng thái quyền không đi qua DecisionBadge.

### 4.5. RefreshButton

Props đề xuất: `onClick: () => void | Promise<void>`, `loading: boolean`, `disabled?: boolean`, `label?: string` (mặc định Làm mới). Button type=button, secondary, icon RefreshCw aria-hidden, text luôn có; `disabled={loading || disabled}`, `aria-busy={loading}`. Loading quay icon, status đọc `Đang làm mới…`, vẫn giữ chữ Làm mới để tránh giật kích thước. Hover/focus theo token. Reduced motion bỏ quay, vẫn có status/busy.

Parent quản lý loading bằng **toàn bộ request liên quan của trang**, kết thúc cả lỗi/abort; không xem `load()` tăng revision là xong tải. Với queue dùng handle ở mục 3.10; với selector AI truyền label Làm mới danh sách, không thay nút heading thành hai nút refresh trùng nhau.

## 5. Hash routing và truyền bộ lọc

Chọn **query trong hash**, dùng `location.hash`, `hashchange`, `URLSearchParams`; không cài router. Lý do: điều hướng từ thẻ thống kê/chip có thể F5, chia sẻ URL và Back/Forward mà không mất điều kiện. Hash không chứa token, nội dung form hoặc dữ liệu nhạy cảm bổ sung; userId chỉ là mã tra cứu đã hiện trong UI.

| Hash | Trang | Nhóm / quyền |
|---|---|---|
| `#/overview` | Tổng quan | Vận hành / Admin, Analyst |
| `#/transactions` | Giao dịch | Vận hành / Admin, Analyst |
| `#/alerts` | Hàng đợi cảnh báo | Vận hành / Admin, Analyst |
| `#/network` | Liên kết thiết bị | Vận hành / Admin, Analyst |
| `#/rules` | Luật nghiệp vụ | Cấu hình / Admin sửa, Analyst xem |
| `#/ai` | Mô hình AI | Cấu hình / quyền hành động giữ như hiện tại |
| `#/audit` | Nhật ký hệ thống | Quản trị / chỉ Admin |

| Điểm đi | Hash đích / kết quả |
|---|---|
| Giao dịch đã phân tích / Xem tất cả | `#/transactions` → search rỗng, decision rỗng, trang 1 |
| Đề xuất cho phép | `#/transactions?decision=ALLOW` |
| Đề xuất chặn | `#/transactions?decision=BLOCK` |
| Cảnh báo đang mở | `#/alerts` → trạng thái mặc định Đang mở như queue hiện tại |
| Chip user ở thiết bị | `#/transactions?search={mã đã URL-encode}` |
| Detail → Mở cảnh báo của giao dịch | `#/alerts?search={id}` → truyền vào initialSearch hiện tại; không deep-link workflow mới |

Quy tắc đồng bộ:

1. Sau xác thực, parse hash khi Workspace khởi tạo và mỗi hashchange. Không có hash, page sai, đường dẫn thừa/sai định dạng hoặc audit khi Analyst → thay URL hiện tại bằng `#/overview` (replace, không thêm entry sai vào history). Kiểm quyền trước fetch/render.
2. Page lấy từ whitelist bảy tên; query transactions nhận `decision` thuộc ALLOW/REVIEW/BLOCK, `search`, `page` là số nguyên dương. Alerts chỉ nhận query search để phục vụ luồng Detail. Query không hỗ trợ bị bỏ qua và chuẩn hoá bằng replace; decision/page sai về rỗng/trang 1, không làm hỏng trang hợp lệ. Decode lỗi không gây crash. Không thêm query alerts cho status/owner trong đợt này.
3. Menu/stat/chip đổi hash tạo history entry; menu đến transactions không kế thừa search/filter cũ. Đổi decision hoặc bấm phân trang tạo entry với query mới; nhập search dùng state nhập tức thời, debounce hiện tại rồi replace query để không sinh một entry cho mỗi ký tự. Search/decision đổi luôn reset page=1. Xoá bộ lọc tạo URL `#/transactions`.
4. Back/Forward/hashchange là nguồn cập nhật đồng thời page/search/filter/pageNo. Không có effect hai chiều ghi URL lặp. Khi nhận route mới, hủy debounce/response cũ hoặc dùng generation để không ghi đè filter/kết quả mới. Tổng quan luôn có truy vấn recent riêng không nhận query transactions.
5. Đổi **trang** xoá banner lỗi toàn cục, đóng overlay chỉ đọc và đưa focus vào H1 `tabIndex=-1` sau render; chỉ đổi filter/pageNo cùng trang giữ focus ở control đang dùng. Với form đang gửi, khoá tương tác nền; nếu trình duyệt Back/Forward vẫn đổi hash, chờ request kết thúc rồi xử lý route mới, không unmount form làm mất submission ref. Không thêm hộp xác nhận rời trang.
6. Hash được giữ qua F5, sau login parse lại theo quyền tài khoản hiện tại. Không thêm route login hoặc thay cơ chế session/logout. Hash audit lưu từ phiên Admin không được làm Analyst tải audit.

Modal không có route riêng. Không lưu form vào hash/localStorage. Cầu nối Detail→alerts vẫn là tìm kiếm ID theo hành vi hiện tại, không thêm endpoint tìm alert hay thay điều kiện workflow.

## 6. Copywriting

### 6.1. Mô tả trang (một câu mỗi trang)

| Trang | Mô tả |
|---|---|
| Tổng quan | Quan sát hoạt động giao dịch và các quyết định cần theo dõi. |
| Giao dịch | Tra cứu giao dịch và xem căn cứ của từng quyết định phân tích. |
| Hàng đợi cảnh báo | Theo dõi cảnh báo, người phụ trách và tiến độ xử lý. |
| Luật nghiệp vụ | Xem và cấu hình chính sách áp dụng cho các giao dịch mới. |
| Mô hình AI | Xem mô hình, chỉ số đánh giá và dữ liệu dùng cho phân tích AI. |
| Liên kết thiết bị | Khám phá các nhóm người dùng có giao dịch dùng chung thiết bị. |
| Nhật ký hệ thống | Tra cứu các sự kiện thay đổi và hoạt động kiểm tra đã ghi nhận. |

### 6.2. Nhãn và trạng thái hành động

| Vị trí | Chữ hiển thị |
|---|---|
| Nhóm menu | Vận hành / Cấu hình / Quản trị |
| Header duy nhất | Môi trường thử nghiệm · Dữ liệu mô phỏng |
| Refresh năm trang | Làm mới; status Đang làm mới… |
| Giao dịch heading | Dữ liệu mô phỏng / Xuất CSV / Tạo giao dịch |
| Export loading | Đang xuất… |
| Tổng quan link | Xem tất cả giao dịch → |
| Bộ lọc quyết định | Tất cả quyết định / Cho phép (ALLOW) / Cần kiểm tra (REVIEW) / Đề xuất chặn (BLOCK) |
| Xoá điều kiện | Xoá bộ lọc |
| Phân trang | Trước / Sau; Hiển thị {đầu}–{cuối} / {tổng} giao dịch · Trang {trang}/{số trang} |
| Demo | Analyst phụ trách / Chọn analyst phụ trách / Tạo 18 giao dịch mẫu / Đang tạo… / Thử lại |
| Tạo giao dịch | Thông tin giao dịch / Thông tin truy cập / Cách phân tích / Lưu ý dữ liệu |
| Submit giao dịch | Tạo và phân tích giao dịch / Đang tạo giao dịch… |
| Detail | Xem chi tiết / Mở cảnh báo của giao dịch / Đặc trưng đã dùng để đánh giá |
| Luật | Có quyền chỉnh sửa / Chỉ xem / Có thay đổi chưa lưu / Hoàn tác / Lưu phiên bản mới / Đang lưu… |
| Luật details | Cách chính sách hoạt động / Nguồn tham khảo và đối chiếu luật |
| AI | AI giao dịch VND / Bộ dữ liệu của tôi / Dữ liệu thực ULB |
| AI selector | Áp dụng cho Hybrid toàn hệ thống / Đang áp dụng… / Làm mới danh sách |
| AI compare | So sánh luật và AI / Đang so sánh… |
| Thao tác khác AI | Giữ nhãn action hiện có ở từng tab; không đổi nhãn dự đoán ULB thành quyết định VND |
| Dùng chung | Huỷ / Đóng / Đóng thông báo / Giải thích |
| Sidebar logout | Đăng xuất; aria-label Đăng xuất; compact title Đăng xuất |
| Nhật ký | Lọc hành động hoặc người thực hiện / Chi tiết sự kiện / Không có sự kiện phù hợp |

### 6.3. Bảng ánh xạ dữ liệu hiển thị

| Loại | Giá trị gốc giữ nguyên | Nhãn |
|---|---|---|
| Quyết định | ALLOW | Cho phép; badge: ALLOW · Cho phép |
| Quyết định | REVIEW | Cần kiểm tra; badge: REVIEW · Cần kiểm tra |
| Quyết định | BLOCK | Đề xuất chặn; badge: BLOCK · Đề xuất chặn |
| Nhóm merchant | grocery | Tạp hoá |
| Nhóm merchant | electronics | Điện tử |
| Nhóm merchant | travel | Du lịch |
| Nhóm merchant | jewelry | Trang sức |
| Nhóm merchant | crypto | Tiền mã hoá |
| Nhóm merchant | gambling | Cờ bạc |
| Nhóm merchant | other | Khác |
| Chỉ số AI | precision | Precision |
| Chỉ số AI | recall | Recall |
| Chỉ số AI | f1 | F1 |
| Chỉ số AI | prAuc | PR AUC (AP) |
| Chỉ số AI | rocAuc | ROC AUC |

Không dịch tên metric chuẩn sang một thuật ngữ khác. Giữ số lẻ/đơn vị hiện tại; AP là average precision như giải thích có sẵn, không đổi cách tính. Áp dụng bảng merchant cả form tạo giao dịch và form dataset cá nhân trong phạm vi AI. Thẻ thống kê có thể giữ tên “Đề xuất cho phép” theo AC-02.3; nhãn quyết định chuẩn vẫn là “Cho phép”.

### 6.4. Nội dung xác nhận và bảo toàn disclaimer

| Hộp xác nhận | Tiêu đề / nội dung / nút |
|---|---|
| Lưu luật | **Xác nhận lưu luật** — “Phiên bản {N+1} sẽ áp dụng cho mọi giao dịch mới.” Hiện thêm “Các kết quả đã lưu giữ nguyên phiên bản chính sách đã dùng.” Nút Huỷ / Lưu phiên bản mới. |
| Áp dụng mô hình | **Xác nhận áp dụng mô hình** — “Áp dụng mô hình ‘{tên}’ ({phiên bản}) cho Hybrid toàn hệ thống?” Tiếp: “Thay đổi áp dụng cho các giao dịch Hybrid mới và chức năng so sánh. Kết quả giao dịch cũ giữ nguyên. RulesOnly không dùng AI.” Nút Huỷ / Áp dụng cho Hybrid toàn hệ thống. Nếu không có modelVersion, dùng “chưa có thông tin phiên bản”, không bịa phiên bản. |

Các đoạn dưới đây là nội dung hiện có cần giữ nguyên, không phải copy thay thế mới. Danh sách là checklist theo nguồn: Dev phải di chuyển **toàn bộ** nội dung đang render, không chỉ các câu trích ví dụ.

| Nguồn | Đích trình bày | Nội dung phải giữ |
|---|---|---|
| App, thẻ BLOCK | Giải thích quyết định ở Tổng quan (ngoài button thống kê) | `BLOCK ≠ gian lận xác nhận`. Không thay bằng “Gian lận”. |
| App, system-panel | Giải thích trong panel hệ thống | `Độ trễ gồm chờ xử lý, chưa gồm lưu DB và mạng. Nhãn gian lận chỉ ghi nhận sau kiểm tra.` |
| Form giao dịch | Lưu ý dữ liệu | `Khi lưu, giao dịch được phân tích và thêm vào danh sách. Kết quả REVIEW hoặc BLOCK sẽ tạo cảnh báo. Không nhập thông tin tài khoản hoặc thẻ thật. Thiết bị và IP được HMAC trước khi lưu. Các trường thiết bị, IP và quốc gia là dữ liệu bạn cung cấp để thử nghiệm, chưa được hệ thống xác minh là thông tin truy cập thật.` |
| Form, thời gian | Helper liên kết input hoặc Lưu ý dữ liệu | `Để trống để lấy thời gian hiện tại; nhập theo giờ trên máy của bạn. Có thể nhập đến giây; các giao dịch cùng thời điểm không được tính là chuỗi.` |
| Detail | Giải thích, theo đúng nhánh | `Phân nhóm dấu hiệu · Hybrid dùng luật HOẶC AI để yêu cầu kiểm tra, không cộng điểm. Điểm AI không phải kết luận loại gian lận.`; nhánh cũ: `Kết quả lịch sử theo cách chấm điểm cũ. Điểm rủi ro không phải xác suất gian lận đã hiệu chuẩn.`; giữ toàn bộ đoạn snapshot/ngưỡng/phương pháp và `Điểm AI chưa được hiệu chuẩn thành xác suất.` |
| Detail/RiskFindings | Cạnh căn cứ hoặc details liên quan, giữ điều kiện | `Không có luật kích hoạt. Điều này không đảm bảo giao dịch an toàn tuyệt đối.`; `Chưa có dấu hiệu yêu cầu kiểm tra theo chính sách này. Không có nghĩa đã xác nhận giao dịch an toàn.`; validationStatus, nguồn tham khảo/scope và nhãn kết luận cũ giữ nguyên. Không cần sửa risk-findings.tsx để chỉ đạt bố cục modal. |
| Rules | Cách chính sách hoạt động | Mọi notice theo signal/legacy, helper về tham số thử nghiệm, input thiết bị/IP/quốc gia chưa xác minh, Hybrid/ngưỡng/phương pháp chọn, hạn chế 24 giờ/z-score/so đỉnh lịch sử. Field description vẫn liên kết đúng trường. Nguồn tham khảo quốc tế và pháp luật Việt Nam giữ nguyên trong details nguồn. |
| AI VND | Giải thích của mô hình | `Dữ liệu mô phỏng. Các số liệu không đại diện cho hiệu quả phát hiện gian lận thực tế.` và phần train/validation/test, ngưỡng, Hybrid không trộn điểm. Không xoá cả đoạn chỉ vì đã có chip môi trường. |
| HybridModelSelector | Giải thích ở selector | Toàn bộ phạm vi áp dụng, RulesOnly, ngưỡng đi cùng mô hình; giới hạn danh sách cá nhân, ULB không thể áp dụng, mô phỏng/nhãn tay chưa chứng minh hiệu quả thực tế. |
| Metrics / ULB | Giải thích tại tab tương ứng | Phương pháp chia theo thời gian, calibration; PCA không có trên form VND; 20 mẫu không đại diện tỷ lệ gian lận, nhãn không gửi vào mô hình; phân loại ULB không tạo giao dịch/cảnh báo VND. |
| PersonalDatasets | Giải thích và helper gần hành động | Nhãn nhập tay chưa xác minh, train lại không tự đổi bản áp dụng, dữ liệu tách khỏi lịch sử, mô phỏng không chứng minh hiệu quả thực tế; nhãn chưa xác định không dùng train; giới hạn mẫu/seed và yêu cầu hai lớp/chia theo thời gian giữ nguyên. |
| Network | Giải thích | Giữ nguyên giới hạn 10.000 giao dịch và ý nghĩa tín hiệu cần xác minh. |

Không xoá số liệu nguồn, lỗi hoặc điều kiện eligibility dưới danh nghĩa thu gọn disclaimer. Không thay nội dung `comparison.note`, evidence hoặc scope từ API bằng copy mới. Các details cụ thể như “Lưu ý dữ liệu”, “Cách chính sách hoạt động” là khối giải thích theo tên bắt buộc của AC, không thêm một lớp details Giải thích lồng ngoài gây khó tìm.

## 7. Responsive và truy cập

### 7.1. Ba kích thước nghiệm thu

| Kích thước | Khung và nội dung | Form, modal, bảng |
|---|---|---|
| 1280px | Sidebar 248px; header breadcrumb trái/chip phải; content theo max-width hiện có; heading nút cùng hàng nếu đủ, tự wrap; thống kê 4 cột; AI 2 panel cạnh nhau khi đủ | Form 2 cột; modal 650/720/480px theo loại; bảng giữ cột hiện tại; sticky luật trong panel |
| 768px | Sidebar 70px, nhãn nhóm ẩn thị giác; badge cảnh báo còn; header cho chip xuống hàng nếu cần; heading nút wrap; thống kê 2 cột; overview/AI panel xếp dọc | Form 2 cột nếu mỗi cột còn đủ chỗ; toolbar wrap; bảng cuộn ngang trong panel; không ẩn trạng thái hệ thống; tablist một hàng cuộn ngang |
| 375px | Sidebar 70px, còn 305px main trước padding; content padding 12px; header tự cao, breadcrumb và chip thành hai dòng/khối; **không `display:none` chip môi trường**; heading nút xuống hàng, đủ chữ; thống kê 1 cột để nhãn không bị bóp | Form 1 cột; modal padding ngoài 10px, nội dung 16px, max-height calc(100dvh - 20px); footer form/confirm có thể xếp dọc; phân trang summary trên/nút dưới; metrics 1–2 cột tuỳ chiều rộng thực; details score/feature 1 cột khi thiếu chỗ |

Không để trang cuộn ngang toàn viewport; dùng `min-width:0`, wrap ID/chữ dài, scroll container cho bảng/tablist. Giữ các cột nghiệp vụ trong bảng, không bỏ cột quyết định hoặc thao tác chi tiết để vừa màn hình. Có thể đặt table min-width hiện tại trong vùng cuộn có label và focus nếu cần. Sidebar dùng chiều cao viewport động; không để logout ra ngoài vùng truy cập ở màn hình thấp.

### 7.2. Focus, ARIA và bàn phím

- Áp dụng `:focus-visible { outline: var(--focus-ring); outline-offset: var(--focus-offset); }` cho button, a, summary, input/select/textarea, row có tabindex và cột biểu đồ focus được. Với row dùng outline inset hoặc viền cell liên tục để không bị table-collapse/overflow cắt. Không bỏ outline toàn cục. Chỗ sticky/scroll có scroll-margin để focus không bị che.
- Sidebar là `nav aria-label="Điều hướng chính"`, mỗi nhóm có heading/id và nhóm liên kết `aria-labelledby`. Không dùng `role="menu"/menuitem` cho navigation trang thông thường; mỗi link/button đang chọn có `aria-current="page"`. Tên/icon thu gọn vẫn có aria-label/title đúng tên trang; icon trang trí aria-hidden.
- Breadcrumb dùng `nav aria-label="Đường dẫn"` (selector CSS cần giới hạn để không kế thừa nav sidebar). Tên nhóm không cần giả làm link vì không có trang nhóm. H1 riêng ở main và mô tả liên kết theo ngữ cảnh.
- Tablist AI có `role="tablist"`, `aria-label="Mô hình và dữ liệu AI"`; tab có id, role=tab, aria-selected, aria-controls; panel có id, role=tabpanel, aria-labelledby. Roving tabindex; ←/→ vòng qua ba tab và kích hoạt tab tương ứng, Home/End đến đầu/cuối. Chỉ panel đang chọn hiển thị/truy cập; Tab đi từ tab hiện tại vào nội dung. Khi đổi bằng mũi tên giữ focus ở tab; scrollIntoView nếu tab nằm ngoài vùng cuộn.
- Bảng giữ table/thead/tbody/tr/td, th scope=col và caption truy cập. Không thay role row thành button làm mất semantics bảng. Row transactions có aria-label/tabIndex và xử lý Enter/Space theo AC; không xử lý key nổi lên từ button/link con. Nút chi tiết cuối row là button native, có tên riêng chứa id nếu cần phân biệt; stopPropagation để chỉ mở một lần. Giữ cả row và nút cuối focus được theo AC; kiểm tra không kích hoạt hai lần qua bàn phím.
- Native checkbox cho toggle luật: Space đổi checked; label mở rộng vùng bấm. Không dùng div click thay checkbox. Form input có label; gợi ý/lỗi gắn aria-describedby, lỗi xác định được gắn aria-invalid. Không đổi ràng buộc nghiệp vụ khi bổ sung liên kết truy cập.
- Modal theo mục 4, không focus nền, restore focus theo nguồn mở. Toast có nút Đóng thông báo, không cướp focus khi xuất hiện. Success aria-live polite/status, lỗi alert; không đọc lại toàn bảng khi polling.
- Khi `prefers-reduced-motion: reduce`, bỏ animation quay/chuyển động thừa; trạng thái loading vẫn bằng chữ/busy. Kiểm tra zoom 200%, Tab/Shift+Tab, Enter/Space/Esc, mũi tên tab và focus trong vùng cuộn ở cả ba kích thước.

## 8. File Dev sửa/tạo và thứ tự triển khai

Các đường dẫn dưới đây là **kế hoạch cho bước Dev**, không phải file đã sửa ở bước thiết kế này. Không sửa `shared/services/api.ts`, schema, service API, backend hoặc package để đạt UI. Không cần thêm component cho network/audit nếu vẫn giữ gọn trong App.

| File tính từ gốc repo | Dự kiến | Phần việc |
|---|---|---|
| `Front-end/src/styles.css` | Sửa | Token/class liên quan, khung, focus, responsive, sticky, toggle, modal, loading |
| `Front-end/src/components/common.tsx` | Sửa bổ sung | Modal, ConfirmDialog, DecisionBadge/decisionLabel, RefreshButton; giữ Badge/Empty |
| `Front-end/src/App.tsx` | Sửa | Hash routing, shell, heading/toast, recent riêng, filter/phân trang, modal demo, network/audit, cầu nối refresh queue |
| `Front-end/src/features/transactions/_components/transaction-table.tsx` | Tạo | Bảng dùng chung overview/full, kích hoạt row, score CSS, phân trang chỉ full |
| `Front-end/src/features/transactions/_components/demo-dialog.tsx` | Tạo | Giao diện demo dùng Modal; state/API ở App hoặc chuyển nguyên trạng có kiểm soát, không đổi request |
| `Front-end/src/features/transactions/_components/transaction-form.tsx` | Sửa | Modal chung, nhóm trường, tiền định dạng, nhãn merchant, helper, Huỷ; bảo toàn submission ref |
| `Front-end/src/features/transactions/_components/transaction-detail.tsx` | Sửa | Modal chung, primary gần summary, decision có nhãn, details giải thích, giữ nhánh lịch sử |
| `Front-end/src/features/rules/_components/rules-form.tsx` | Sửa | Notice/details, neutral quyền, dirty/baseline, hoàn tác, confirm, sticky, toggle |
| `Front-end/src/features/ai/_components/ai-panel.tsx` | Sửa | Default/thứ tự tabs, ARIA/phím, metrics/copy/decision, bố cục giải thích |
| `Front-end/src/features/ai/_components/ai-workspace.tsx` | Sửa | Confirm áp dụng, class thay inline marginBottom, metrics thống nhất, nhãn merchant và giải thích; giữ action hiện có |
| `Front-end/src/features/alerts/_components/alert-queue.tsx` | Sửa giới hạn | Bỏ Tải lại, đăng ký reload/loading cho heading, toolbar responsive, phân trang queue; không sửa inspector/workflow |

Đề xuất bốn đợt nhỏ, mỗi đợt giữ ứng dụng chạy/build được, không để import component chưa tạo:

| Đợt | Phạm vi và thứ tự | Kiểm tra hoàn thành |
|---|---|---|
| 1. Nền dùng chung và khung | Thêm token + component chung trước; App hash/menu/header/heading, mô tả trang, toast/focus; chưa chuyển các form sang Modal mới | Build frontend; điều hướng bảy hash, sai hash, F5/Back/Forward, Analyst audit, logout riêng, chip ở 375/768/1280, nút focus |
| 2. Tổng quan và Giao dịch | Tạo transaction-table và demo-dialog rồi nối App; chuyển form/detail sang Modal; lọc/hash/stat link, recent 5 dòng, biểu đồ, CSV heading | Build frontend; keyboard row; filter/reset/paging; mở/đóng/trap/restore/body-lock/busy; submission retry giữ ID theo body, demo analyst/lỗi/thử lại, chi tiết→alerts không đổi workflow |
| 3. Luật và AI | Dirty/hoàn tác/sticky/toggle và ConfirmDialog lưu; AI tabs, metrics, confirm áp dụng, class CSS, bảo toàn disclaimer | Build frontend; Admin/Analyst; xác nhận Huỷ không request; một xác nhận một request; lỗi giữ draft/lựa chọn; mũi tên tabs; đối chiếu toàn bộ nội dung disclaimer trước/sau |
| 4. Network, audit, queue và hoàn thiện | Chip search, lọc audit/details/vi-VN; nối đúng reload/loading queue và thống nhất pagination/toolbar; QA responsive toàn luồng | Build frontend; queue refresh đúng filter/page/polling; workflow không đổi; không sửa timeline/inspector; kiểm tra focus/reduced motion/zoom 200% và ba viewport |

Lệnh mỗi đợt từ gốc: `npm --prefix Front-end run build` (tương đương vào Front-end rồi `npm run build`). Không thêm framework test; kiểm thử tương tác thủ công trên môi trường người điều phối cung cấp, ghi kết quả ở bước Tester. Không chạy start script, integration/regression script, huấn luyện hoặc lệnh ghi database thật trong bước thiết kế.

Đối chiếu AC khi bàn giao: US-01 ở mục 2/5/7; US-02 ở mục 2/3/4; US-03 ở 3.1; US-04 ở 3.2–3.3; US-05 ở 3.3–3.5/4.2; US-06 ở 3.6; US-07 ở 3.7/7.2; US-08 ở 3.8–3.9. Các bảng trạng thái kế thừa focus/hover/loading chung; nội dung tĩnh có ghi rõ không tạo tương tác giả.

## Vấn đề cần BA quyết định

1. **AC-01.6 có hai ý diễn đạt khác nhau:** “Breadcrumb header không lặp tên trang với H1” nhưng ngay sau đó yêu cầu “header hiển thị nhóm menu > tên trang, H1 giữ tên trang”. Wireframe áp dụng đúng cấu trúc cụ thể nhóm > trang + H1 theo yêu cầu người giao, chỉ bỏ eyebrow và tiêu đề header độc lập; BA cần xác nhận “không lặp” nghĩa là không có thêm tiêu đề header thứ ba. Không tự bỏ tên trang khỏi breadcrumb hay H1.
2. **AC-05 và giới hạn Hàng đợi cảnh báo:** US-05 nhắc chi tiết cảnh báo “nếu dùng overlay chung”, trong khi phạm vi chỉ cho sửa toolbar/phân trang. Hiện AlertInspector là dialog riêng. Thiết kế không di chuyển/sửa inspector để tránh vượt phạm vi; BA cần xác nhận AC-05 của đợt này áp dụng ba modal giao dịch/demo và hai confirm mới. Nếu yêu cầu áp dụng cho AlertInspector, cần giao thêm phạm vi riêng, không sửa ngầm workflow.
3. **“Ba khối notice” ở AC-06.1 so với code hiện tại:** code có các notice render theo điều kiện RiskSignals/LegacyScore, không phải ba khối luôn đồng thời. Thiết kế gom mọi notice đang render vào một details, giữ đúng nhánh và đưa dòng ngưỡng tham khảo ra ngoài; BA cần xác nhận nghiệm thu theo nội dung/nhánh thay vì số lượng DOM cứng. Không bổ sung hay xoá nội dung để đủ số ba.

Các điểm trên không được dùng để tự đổi AC hoặc backend. Chưa có kết quả build/kiểm thử sản phẩm cho tài liệu này; bước hiện tại chỉ ghi `docs/team/02-design.md`.

## 9. US-09 — Visual refresh: mềm mại, đa sắc

### 9.1. Phạm vi và hướng thị giác

Đặc tả bổ sung theo mục 14 của `01-requirements.md`: US-09, BR-07, BR-08, AC-09.1–09.6. Mục 1–8 ghi lại thiết kế đợt trước; khi triển khai US-09, áp dụng token/thị giác trong mục 9 này cho những điểm được cập nhật. Đối chiếu workspace ngày 19/11/2026: `styles.css` **đã có** `--c-*`, `--radius-*`, focus, modal và reduced-motion; cập nhật các token đó, không tạo hệ token song song. Bước này chỉ bổ sung tài liệu.

Giữ teal thương hiệu, font “Be Vietnam Pro”/system hiện có, cấu trúc thông tin, nội dung, quyền, luồng và hành vi US-01–US-08. Hướng nhìn: nền sáng pha màu rất nhẹ, bề mặt trắng nổi mềm, icon pastel, sidebar chuyển sắc tối dịu. Indigo/sky dùng cho trang trí và điều hướng; mint gắn với cho phép/hoạt động tốt; amber gắn với cần chú ý/cảnh báo; rose/coral chỉ gắn với BLOCK, lỗi hoặc hành động nguy hiểm. Không dùng rose làm màu trang trí tuỳ ý (BR-07). Thẻ “Đề xuất chặn” có nhãn BLOCK nên được dùng rose; không hàm ý gian lận đã xác nhận.

### 9.2. Bảng màu và quy tắc tương phản

Các tên dưới đây là CSS custom property trong `:root`. Tỉ lệ ước tính được tính bằng độ chói tương đối sRGB, làm tròn hai chữ số; là chỉ dẫn thiết kế, chưa phải kết quả QA trên trình duyệt. Cột pastel ghi tỉ lệ **chữ `-700` trên nền tương ứng**; cột `-500` ghi màu đó so với trắng để chỉ rõ giới hạn sử dụng. Chữ thường luôn ≥4,5:1 theo BR-08; icon/control truyền tải thông tin và vòng focus ≥3:1 với nền liền kề. Không dùng màu làm tín hiệu duy nhất.

| Tên biến | Hex | Dùng cho | Tương phản ước tính với nền dùng kèm |
|---|---|---|---|
| `--c-teal-500` (= `--c-brand`) | `#249781` | Thương hiệu, chi tiết không phải chữ | 3,61:1 trên trắng; không dùng làm chữ nhỏ |
| `--c-teal-100` / `--c-teal-50` | `#ccfbf1` / `#f0fdfa` | Nền chip/hover teal | Chữ teal-700 trên teal-100: 6,73:1; trên teal-50 cao hơn |
| `--c-teal-700` | `#115e59` | Chữ/icon teal trên pastel | 6,73:1 trên teal-100 |
| `--c-indigo-500` | `#6366f1` | Điểm nhấn Tổng quan/AI, nét biểu đồ | 4,47:1 trên trắng; không dùng làm chữ nhỏ |
| `--c-indigo-100` / `--c-indigo-50` | `#e0e7ff` / `#eef2ff` | Icon và nền thẻ giao dịch, tab AI | Chữ indigo-700 trên indigo-100: 6,41:1; trên indigo-50 cao hơn |
| `--c-indigo-700` | `#4338ca` | Chữ/icon indigo, focus trên nền sáng | 6,41:1 trên indigo-100; 7,90:1 trên trắng |
| `--c-sky-500` | `#0ea5e9` | Điểm trang trí xanh trời | 2,77:1 trên trắng; không dùng riêng cho icon mang nghĩa/chữ |
| `--c-sky-100` / `--c-sky-50` | `#e0f2fe` / `#f0f9ff` | Chip môi trường, nền hover trung tính theo chức năng | Chữ sky-700 trên sky-100: 5,17:1; trên sky-50 cao hơn |
| `--c-sky-700` | `#0369a1` | Chữ/icon sky, điểm cuối gradient primary | 5,17:1 trên sky-100; chữ trắng trên sky-700: 5,93:1 |
| `--c-amber-500` | `#f59e0b` | Điểm nhấn cảnh báo/REVIEW | 2,15:1 trên trắng; dùng cùng nhãn/icon đậm |
| `--c-amber-100` / `--c-amber-50` | `#fef3c7` / `#fffbeb` | Nền REVIEW, thẻ cảnh báo | Chữ amber-700 trên amber-100: 6,37:1; trên amber-50 cao hơn |
| `--c-amber-700` | `#92400e` | Chữ/icon cảnh báo | 6,37:1 trên amber-100 |
| `--c-rose-500` | `#f43f5e` | Điểm nhấn BLOCK/lỗi, không trang trí chung | 3,67:1 trên trắng; không dùng làm chữ nhỏ |
| `--c-rose-100` / `--c-rose-50` | `#ffe4e6` / `#fff1f2` | Nền BLOCK/lỗi, thẻ đề xuất chặn | Chữ rose-700: 5,24:1 trên rose-100; 5,72:1 trên rose-50 |
| `--c-rose-700` | `#be123c` | Chữ/icon BLOCK/lỗi | 5,24:1 trên rose-100 |
| `--c-mint-500` | `#10b981` | Điểm nhấn ALLOW/success | 2,54:1 trên trắng; dùng cùng nhãn/icon đậm |
| `--c-mint-100` / `--c-mint-50` | `#d1fae5` / `#ecfdf5` | Nền ALLOW/success, thẻ cho phép | Chữ mint-700: 4,84:1 trên mint-100; 5,21:1 trên mint-50 |
| `--c-mint-700` | `#047857` | Chữ/icon cho phép/success | 4,84:1 trên mint-100 |
| `--c-text` / `--c-muted` | `#1d2939` / `#49576a` | Chữ chính / chữ phụ, helper, nhãn bảng | Text trên page: 13,85:1; muted trên page-end: 6,99:1; cả hai cao hơn trên trắng |
| `--c-page` / `--c-page-end` | `#f6f8ff` / `#f3fbf8` | Hai đầu nền trang | Dùng chữ text/muted như trên; không đặt chữ nhạt hơn |
| `--c-surface` | `#ffffff` | Panel, modal, input, header, chữ trên nút đậm | Chữ trắng trên primary: 5,04:1; trên sky-700: 5,93:1 |
| `--c-border` | `#64748b` | Viền control cần nhận diện khi không focus | Trên trắng khoảng 4,76:1; không dùng viền này bao quanh panel |
| `--c-border-soft` / `--c-grid` | `#e8edf5` / `#edf1f7` | Viền trang trí panel, phân cách và lưới biểu đồ | Không mang thông tin độc lập, không dùng thay viền/focus của control |
| `--c-sidebar` / `--c-sidebar-end` | `#252b50` / `#134e4a` | Hai đầu gradient sidebar | Chữ sidebar-text: 10,87:1 / 7,55:1 |
| `--c-sidebar-text` | `#dbe7f3` | Menu thường, nhãn nhóm, user và chữ phụ sidebar | ≥7,55:1 trên hai đầu nền sidebar |
| `--c-nav-active-bg` / `--c-nav-active-text` | `#373f77` / `#e0e7ff` | Menu đang chọn | 7,97:1 |
| `--c-nav-hover` | `#30395f` | Hover menu/logout | Chữ dùng sidebar-text; mục tiêu ≥4,5:1, đo cả focus khi QA |
| `--c-primary` / `--c-primary-hover` | `#147d68` / `#106a59` | Đầu teal của gradient primary / trạng thái hover đậm hơn | Trắng trên primary: 5,04:1; trên hover cao hơn |
| `--c-overlay` | `#101d2d88` | Backdrop modal, giữ token đang có | Lớp phủ không chứa chữ; nội dung nằm trên surface trắng |

Alias các token đang có để selector cũ đồng bộ: `--c-allow/text/bg/border` lần lượt trỏ mint-700/mint-700/mint-50/mint-100; `--c-review/text/bg/border` trỏ amber-700/amber-700/amber-50/amber-100; `--c-block/text/bg/border` trỏ rose-700/rose-700/rose-50/rose-100. Ở đây `/text/bg/border` là viết gọn cho `--c-allow-text`, `--c-allow-bg`, v.v., không phải tên biến mới. Thanh điểm dùng màu đậm `-700` để vẫn thấy trên track sáng; badge luôn có chữ quyết định.

Các alias còn lại: `--c-env-bg/text/border` → sky-50/sky-700/sky-100; `--c-neutral-bg/text/border` → page/muted/border-soft; `--c-surface-hover` → indigo-50; `--c-chart-total` → indigo-500; `--c-chart-flagged` → amber-700; `--c-toast-success-bg/text` → mint-50/mint-700; `--c-toast-error-bg/text` → rose-50/rose-700. Neutral dùng cho quyền, ID, metadata; không gán màu ALLOW cho Admin/Analyst. Với primary gradient dùng `linear-gradient(115deg, var(--c-primary), var(--c-sky-700))`, không lấy sky-500 làm nền chữ trắng; kiểm tra tương phản cả vùng chuyển giữa hai đầu. Nền trang `linear-gradient(135deg, var(--c-page), var(--c-page-end))`; sidebar `linear-gradient(165deg, var(--c-sidebar), var(--c-sidebar-end))`, không animate gradient.

### 9.3. Hình khối, chiều sâu và khoảng cách

| Token | Giá trị mới | Áp dụng |
|---|---|---|
| `--radius-control` | `10px` | Input/select/textarea, nút icon vuông |
| `--radius-panel` | `16px` | Panel, thẻ thống kê, khối nội dung |
| `--radius-modal` | `20px` | Modal chung và ConfirmDialog |
| `--radius-badge` / `--radius-pill` | `999px` / `999px` | Badge/chip, nút có chữ, tab |
| `--shadow-sm` | `0 1px 2px rgb(37 43 80 / 3%), 0 4px 12px rgb(37 43 80 / 4%)` | Thẻ/nút nổi nhẹ |
| `--shadow-md` | `0 2px 6px rgb(37 43 80 / 4%), 0 10px 28px rgb(37 43 80 / 7%)` | Panel, hover thẻ/nút, toast |
| `--shadow-lg` | `0 8px 24px rgb(37 43 80 / 8%), 0 24px 64px rgb(19 78 74 / 12%)` | Modal/ConfirmDialog |
| `--space-1/2/3/4/5/6/8` | `4/8/12/16/20/24/32px` | Khai báo lần lượt từng biến, nhịp khoảng cách chung |

Panel/thẻ dùng surface trắng, bóng sm/md và tối đa viền trang trí 1px border-soft; không để viền xám cũ chi phối. Viền control vẫn rõ để nhận diện nhập liệu. Padding panel 24px desktop, 16px mobile; padding thẻ 20px; khoảng cách grid 16px (12px mobile); cách nhóm nội dung 24px, nhãn–control 8px. Giữ grid/breakpoint hiện có, không ép chiều cao thẻ hoặc chiều rộng control. Nội dung dài xuống dòng; không giảm chữ để lấy chỗ. Nút chữ padding 10px 16px, bo pill; vùng bấm cảm ứng tối thiểu 44×44px. Bóng/transform không được cắt focus hay gây tràn ngang.

### 9.4. Chuyển động và focus

Định nghĩa `--ease: cubic-bezier(0.2, 0.8, 0.2, 1)`, `--dur-fast: 150ms`, `--dur: 220ms`. Chỉ transition `transform`, `box-shadow`, `background-color`, `border-color`, `color`, `opacity`; tránh `transition: all`, không animate kích thước bảng/layout. Gradient primary giữ nguyên khi hover; đổi shadow/transform và màu fallback nếu cần, tránh chuyển gradient giật.

- Thẻ thống kê và nút khả dụng: hover `translateY(-2px)` + shadow-md trong 220ms; active trở về `translateY(0)` với shadow-sm trong 150ms. Chỉ nâng trên thiết bị có `(hover: hover) and (pointer: fine)`. Nút disabled/busy không nâng; giữ hành vi disabled hiện có.
- Hàng bảng tương tác: nền indigo-50 trong 150ms, focus-within cùng nền. Ưu tiên đổi nền cho `tr`; không translate/shadow hàng native để tránh lệch đường kẻ, cắt focus và sai bố cục bảng. Đây là phương án đổi nền được AC-09.3 cho phép. Chỉ hàng đã có hành vi mở chi tiết mới có affordance tương tác.
- Menu: đổi nền/chữ trong 150ms, active nền indigo tối bo 12px, icon và chữ cùng màu sáng; không nâng toàn bộ menu. Giữ `aria-current`, không phụ thuộc riêng thanh chỉ báo ở mép sidebar.
- Modal: overlay fade opacity 0→1, nội dung opacity 0→1 + scale(0.97)→scale(1), 220ms; transform-origin center. ConfirmDialog dùng cùng hiệu ứng. Không thêm trì hoãn đóng/unmount hay sửa lifecycle/focus trap để tạo exit animation.
- Toast: opacity 0→1 + translateY(12px)→0 và scale(0.98)→1, 220ms; giữ role/live region, nút đóng và thời gian hiển thị đang có. Không tự lấy focus.
- `.spin` đang có: giữ quay đều khi loading bình thường; giữ chữ/busy khi giảm chuyển động. Không bổ sung skeleton DOM ở đợt visual này. Nếu tái sử dụng skeleton có sẵn sau này, shimmer tối thiểu 1,2 giây, không nhấp nháy, bản reduced-motion là khối tĩnh có trạng thái bằng chữ.
- `:focus-visible`: `--focus-ring: 2px solid var(--c-indigo-700)` và `--focus-offset: 3px` trên nền sáng; sidebar dùng outline 2px nav-active-text, offset 3px. Không dùng bóng làm dấu focus duy nhất. Focus không phụ thuộc hover. Đảm bảo vùng cuộn tab/bảng có padding đủ cho ring; checked toggle là vị trí cuối ngay cả khi tắt motion.

Khối CSS bắt buộc, đặt **sau mọi khai báo motion và media query liên quan**; đây là mẫu cho Dev, chưa sửa CSS sản phẩm:

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
  .stat-card:hover,
  .stat-card:active,
  .button:hover,
  .button:active {
    transform: none !important;
  }
}
```

Keyframe chỉ chạy khi xuất hiện và trả về trạng thái tĩnh bình thường (opacity 1, modal scale 1). Không đặt opacity 0 trong style nền, tránh modal/toast biến mất khi animation bị tắt. Không reset `transform` toàn cục trong reduced-motion: toggle cần giữ `translateX(16px)` của trạng thái checked.

### 9.5. Áp dụng theo thành phần

Mọi ô focus trong bảng kế thừa quy tắc 9.4; nội dung tĩnh không thêm hover/cursor/focus giả. Chỉ thay thị giác, giữ semantics và nội dung đã triển khai.

| Thành phần / className hiện có hoặc đề xuất | Màu, bo, bóng | Hover / active / focus |
|---|---|---|
| `aside`, `.brand-mark`, `.nav-label`, `.user`, `.logout`, `nav button` | Sidebar gradient tối; toàn bộ chữ phụ sidebar-text; logo teal đậm với chữ sáng; menu bo 12px, không viền cứng | Hover nav-hover; active nav-active-bg/text, chỉ báo sáng bo pill; focus sáng; logout cùng phong cách, user tĩnh |
| `header`, `.breadcrumb`, `.environment` | Header surface trắng, phân cách border-soft + shadow-sm; breadcrumb muted/text. Chip môi trường sky-50/700, bo pill | Tĩnh, không nâng; chip luôn đọc được ở mobile, không nowrap cưỡng bức |
| `.page-heading`, `.page-heading p` | H1 text; mô tả muted; khoảng cách 8px, dưới heading 24px | Không hiệu ứng tương tác; nhóm actions wrap theo CSS hiện có |
| `.button.primary`, `.primary` | Gradient primary→sky-700, chữ surface, bo pill, shadow-sm | Nâng -2px/shadow-md; active hạ về 0; focus indigo, disabled không nâng. Đồng bộ cả hai selector để rule cuối file không ghi đè gradient |
| `.button` secondary, RefreshButton, `.icon-button` | Surface, chữ muted, viền control rõ, bóng sm; nút chữ pill, icon-only radius-control | Hover indigo-50; active về 0; focus chung. Refresh quay icon khi tải, chữ/disabled giữ nguyên |
| `.stat-card.blue`, `.stat-icon.blue` — Giao dịch đã phân tích | Nền gradient indigo-50→surface; icon indigo-700 trên indigo-100; radius-panel, shadow-sm | Hover nâng/bóng md; focus chung, nhãn/số dùng text/muted |
| `.stat-card.green`, `.stat-icon.green` — Đề xuất cho phép | Nền gradient mint-50→surface; icon mint-700 trên mint-100; bo/bóng như trên | Cùng tương tác thẻ; giữ nhãn ALLOW |
| `.stat-card.amber`, `.stat-icon.amber` — Cảnh báo đang mở | Nền gradient amber-50→surface; icon amber-700 trên amber-100 | Cùng tương tác thẻ; không đổi ý nghĩa số cảnh báo |
| `.stat-card.red`, `.stat-icon.red` — Đề xuất chặn | Nền gradient rose-50→surface; icon rose-700 trên rose-100 | Cùng tương tác thẻ; giữ nhãn BLOCK và disclaimer |
| `.panel`, `.system-panel`, `.metric-grid`, `.matrix > div` | Surface, radius-panel, shadow-sm/md; ô metric dùng indigo-50, chữ text/muted | Panel tĩnh không nâng; không gây hiểu nhầm metric là nút |
| `.chart`, `.bar-stack`, `.bar-stack > div`, `.legend`, `.chart-column` | Tổng giao dịch chart-total indigo-500, phần có cảnh báo chart-flagged amber-700; đỉnh cột bo 8px; lưới grid, nhãn muted | Focus cột rõ, hover nền indigo-50; không animate chiều cao, giữ title/aria-label và hai mục chú giải. Đo cặp hai series ≥3:1, thêm nét phân cách surface nếu cần |
| `table`, `thead`, `th`, `td`, `tbody tr`, `.table-scroll` | Header page, chữ muted/text, đường phân cách border-soft; bo nằm ở panel/vùng bao, không đổi display của table | Hàng tương tác đổi nền, focus row hiện có giữ nguyên; không translate `tr`; chỉ vùng bảng cuộn ngang khi cần |
| `.badge.allow`, `.badge.ready`, `.badge.review`, `.badge.block`, `.score-track i.*` | Badge alias ALLOW mint / REVIEW amber / BLOCK rose; nền -50, chữ -700, viền -100, bo pill; score-track page, thanh -700 | Badge tĩnh không nâng; nhãn nghiệp vụ luôn có chữ; không đổi decision vì màu |
| `.badge.neutral`, `.subtle`, `.risk-tags`, `.user-chips a`, `nav b` | Quyền/metadata trung tính; link chip indigo-50/700; badge số cảnh báo amber-100/700; bo pill | Link chip hover indigo-100 + gạch chân/focus; neutral tĩnh. `.risk-tags .badge.review` vẫn giữ nghĩa cảnh báo |
| `.workspace-tabs`, `.workspace-tabs button.active` | Vùng tab indigo-50 bo pill; tab thường muted, active indigo-100/700 + shadow-sm, bo pill | Hover indigo-100, focus chung; không thay ARIA/phím mũi tên; cuộn trong vùng tabs, không tràn trang |
| `.rule-toggles input[type="checkbox"]` và `::before` | Track off surface với viền control, núm muted; checked primary, núm surface; radius-pill, shadow-sm ở núm | Transition núm 150ms, giữ vị trí checked; focus vòng ngoài. Disabled giữ tín hiệu khoá; không đổi native checkbox/label |
| `input`, `select`, `textarea`, `.search`, `.workspace-panel` control | Nền surface, chữ text, radius-control, viền border; placeholder muted; search dùng một khung bao rõ | Hover viền indigo-700; focus ring indigo, không chỉ halo nhạt. Invalid dùng rose-700 + chữ lỗi; disabled không dùng hover nâng |
| `.overlay`, `.modal`, `.modal.confirm`, `.modal-heading`, `.modal-actions` | Overlay giữ token; modal surface, radius-modal 20px, shadow-lg; header phân cách mềm, padding 24/16px; nút đóng bo 10px | Fade/scale chung; focus trap/restore/Esc/body-lock/busy như hiện tại; focus không bị clip. Confirm không tự chuyển đỏ nếu chỉ là xác nhận thường |
| `.toast-stack .toast`, `.toast-stack .toast-error` | Success mint-50/700; error rose-50/700; bo 16px, shadow-md, border pastel | Slide-up/fade/scale; nút đóng focus rõ; stack co theo viewport, không nâng toast khi hover |
| `.empty`, `.empty svg`, `.empty strong` | Icon indigo-700 trên indigo-100; chữ text/muted, khoảng thở 24px | Tĩnh; giữ phân biệt loading/rỗng/lỗi; không thêm lời gọi hành động hoặc DOM mới |
| `.error`, `.error button` | Banner rose-50, chữ/icon rose-700, viền rose-100, radius-control; giữ nội dung lỗi | Nút đóng/thử lại focus rõ, hover rose-100; không chỉ báo lỗi bằng màu |
| `details`, `.decision-explanation`, `.system-explanation`, `.policy-explanation`, `.ai-explanation`, `.risk-references`, `.notice` | Khối giải thích trung tính indigo-50 hoặc page, chữ text/muted, radius-control/panel theo khung; notice cảnh báo thực sự amber-50/700 | Summary hover indigo-100, focus ring; `[open]` nền ổn định, không animate height; giữ dấu mở/đóng và mọi disclaimer/nhánh điều kiện |

### 9.6. Bàn giao thay đổi cho Dev

**File chính: `Front-end/src/styles.css`.** Cập nhật `:root` hiện có theo 9.2–9.4; tái dùng alias màu quyết định/chip/chart. Thay các hardcode trong selector liên quan bằng token; rà cả các rule gốc và override cuối file (UI/UX đợt 1–4) để tránh màu/bo cũ thắng cascade. Đặt reduced-motion cuối cùng. Không thêm thư viện, font mạng, hình nền tải ngoài hay JavaScript phục vụ hiệu ứng.

**Thay đổi TSX duy nhất cần thiết:** `Front-end/src/App.tsx`, nút thống kê `<button className="stat-card">` trong `.stats-grid` của trang overview, đổi riêng className thành `className={"stat-card " + x.tone}`. Dữ liệu tone đang có là `blue`, `green`, `amber`, `red`; giữ nguyên `.stat-icon` với `x.tone`, nhãn, giá trị, thứ tự, target và onClick. Kết quả là bốn cặp `.stat-card.blue/.stat-icon.blue`, `.green`, `.amber`, `.red`. Không thêm `tone-*`, không dùng nth-child phụ thuộc thứ tự; không cần `:has()`. Đây là đề xuất bàn giao, chưa sửa App.tsx trong bước thiết kế.

Các thành phần còn lại dùng selector hiện có, **không cần thêm className** trong `components/common.tsx`, `features/ai/_components/ai-panel.tsx`, `ai-workspace.tsx`, `features/rules/_components/rules-form.tsx` hay `features/transactions/_components/transaction-table.tsx`. ConfirmDialog đã nhận class `confirm` trên `.modal`; RefreshButton đã dùng `.button`. Không mở rộng vào DOM/logic AlertInspector hoặc workflow cảnh báo.

Các nhóm hardcode đang có cần chuyển sang biến trong phạm vi visual:

| Selector / hardcode hiện có | Token đích / việc Dev làm |
|---|---|
| `input/select/textarea` chữ `#273446`, nền `white`, focus `#24978122`; workspace control `#cbd7e0`, `#1e3447` | text/surface/border + focus-ring; đổi radius 7/8px sang control |
| `.brand small #8496ab`, `.nav-label #73869e`, `nav button #9bacc0`, `.user small #8196ae`, active indicator `#4cc4a1` | sidebar-text/nav-active-text; logo `#1f766a/#a8f1db` dùng primary/teal-100; không giảm opacity chữ phụ |
| `nav b #3f3640/#eac4a1`, `.avatar #dcece7/#296e5c` | Badge cảnh báo amber-100/700; avatar indigo-100/700 để không mang nghĩa ALLOW |
| `header #fff/#e5eaf0`, breadcrumb `#8c98a6/#4b586a`, environment `#6d7c8c`, page heading `#7a899b` | surface/border-soft/muted/text; environment dùng env aliases; bỏ chấm xanh mang nghĩa “đã kết nối” nếu chỉ là màu trang trí bằng cách đổi CSS sang sky-700 |
| `.button #dce3eb/#fff`, `.button.primary` shadow `#137c681a`, `.button.danger #b84444/#edc8c8/#fff8f8` | border/surface/shadow-sm; danger dùng block-text/border/bg; gradient ở cả `.button.primary` và `.primary` override |
| `.stat-card`, `.panel #e2e7ed`, shadow `#18233a02`; stat-icon blue `#4b7aa2/#edf3f9`, green `#218b71/#eaf5ef`, amber `#c69839/#fbf5e8`, red `#c56569/#fbefee` | border-soft/shadow mới; bốn bộ indigo/mint/amber/rose; số/nhãn/meta chuyển text/muted thay `#728094/#8995a5` |
| `.panel-heading p #8c97a6`, chart grid `#f2f5f7`, legend `#8593a3`, chart label `#8998a8/#738799` | muted/grid; bar-stack và legend tiếp tục dùng chart aliases, không đổi height tính từ dữ liệu |
| `thead #f8fafc/#e9edf2`, `th #8594a4`, `td #607084/#eff2f5`, row hover `#f9fcfb`, `td small #99a5b1`, `.score-track #edf0f4` | page/border-soft/muted/text/surface-hover; track page |
| Badge gốc `#329475/#b58a30/#c26460`, `.muted #8996a6`, `.helper #8795a6`, empty `#a0aebb/#6d7d8f` | Quyết định dùng alias -700; chữ phụ dùng muted. Rà rule cuối file đã ghi đè badge trước khi thay |
| `.workspace-tabs button #d5dfe7/#31485b`, active `#127d6a`, `.notice #fff8e9/#a78647`, `.matrix small #8c9ba9`, `.model-meta #8a98a8` | Tab indigo; notice cảnh báo amber-50/700; chữ metric/metadata muted. Details giải thích thường dùng nền trung tính |
| `.error #b04645/#f0d7d5/#fff3f1`, `.toast` shadow `#12251f22`, `.modal` shadow `#0a1a3233`, heading phụ modal `#8d99a9` | block aliases, shadow-md/lg, muted; radius mới; giữ overlay alias |
| `.detail-summary #f5f8f7`, `.detail-scores #e7ecef`, `.detail summary #718497`, `.compare-result p/small #708293/#92a0ae`, `.user-chips span #eff5f2`, `.audit-row #8b9aac` | page/border-soft/muted; chip trung tính hoặc indigo, không thêm màu nghiệp vụ cho metadata |

Các token nhạt chỉ dùng phân cách/trang trí; việc làm mềm panel không được khiến viền input hoặc focus mất nhận diện. Các selector cũ không còn được render không phải lý do để sửa/xoá component hoặc mở rộng phạm vi. Rà `#...`, `white`, màu RGB và radius literal trong các selector đang render; không hardcode hex trong TSX. Các giá trị động thuần dữ liệu (chiều cao cột, chiều dài thanh) giữ nguyên.

### 9.7. Checklist nghiệm thu theo AC-09.1–09.6

Checklist dưới đây dành cho Dev/Tester sau triển khai; chưa đánh dấu đạt sản phẩm trong bước thiết kế.

| AC | Kiểm tra nghiệm thu | Bằng chứng cần ghi |
|---|---|---|
| AC-09.1 | `:root` giữ teal và có ≥4 họ nhấn; đặc tả có indigo, sky, amber, rose, mint với -500/-100/-50/-700. Không thêm hex TSX; màu quyết định đúng BR-07 | Diff token/className; kiểm tra chữ `-700`/pastel ≥4,5:1 theo BR-08, cả helper, badge, sidebar và từng vùng gradient primary |
| AC-09.2 | Control 10px, panel/thẻ 16px, modal 20px, nút pill; panel/thẻ có bóng nhiều lớp và viền rất nhạt; nền trang gradient; spacing theo 9.3 | Ảnh Tổng quan/form/modal, computed styles; control và focus vẫn rõ, không giảm cỡ chữ |
| AC-09.3 | Hover/active 150–220ms cho nút/thẻ/menu/hàng; row đổi nền, thẻ/nút nâng -2px; modal fade/scale, toast fade/scale/slide-up | Kiểm tra pointer + keyboard, disabled/busy, mở/đóng modal/toast; bật OS/emulation reduce: toàn bộ animation/transition dừng, không hover translate, spinner tĩnh, modal/toast hiện đủ, toggle checked đúng vị trí |
| AC-09.4 | Bốn thẻ indigo/mint/amber/rose rõ tông ở icon và gradient nhạt; nhãn/số vẫn đọc rõ; chart lấy token với legend khớp; sidebar gradient tối và active bo tròn | Ảnh Tổng quan ở desktop/mobile, computed token trên thẻ/series/nav; xác minh BR-07 và tương phản series/focus |
| AC-09.5 | Badge/chip/tab/toggle/input cùng hệ bo/pastel; trạng thái default/hover/active/focus/invalid/disabled rõ; nhãn ALLOW/REVIEW/BLOCK còn nguyên | Kiểm tra Luật, AI, form, bảng, toast success/error, details đóng/mở và ConfirmDialog; giữ ARIA/phím/focus trap/restore/validation như trước |
| AC-09.6 | 375/768/1280px, zoom 200%, không tràn ngang toàn trang; chip/actions wrap, sidebar compact, thẻ 1/2/4 cột theo breakpoint hiện có; table/tab cuộn trong vùng riêng; bóng/focus không bị cắt; modal/toast vừa viewport | Ảnh và kiểm tra keyboard tại ba viewport; sau bước Dev chạy `npm --prefix Front-end run build`, ghi kết quả build xanh. Không chạy start/integration/regression/train trong bước này |

Bàn giao này chỉ là đặc tả visual; không đổi nghiệp vụ/DTO/API, không triển khai hiệu ứng hoặc chạy build sản phẩm. Bước Dev cần xác minh tương phản thực tế, responsive và build theo checklist trước khi kết luận US-09 đạt.

## 10. US-10..US-14 — Menu ngang, xanh dương, chỉnh nghiệp vụ hiển thị

### 10.1. Phạm vi và bảng màu xanh dương

Bổ sung theo mục 15 của `01-requirements.md` (N1/N3/N4). Đây là bàn giao thiết kế, chưa sửa code. Mục 10 thay thế chỉ dẫn sidebar, thương hiệu teal, thẻ BLOCK chính và mặc định form trong các mục cũ ở những điểm được nêu dưới đây. Giữ hash routing, phân quyền, đa sắc, bo góc, bóng mềm, chuyển động và reduced-motion của US-09. Không đổi backend, API contract hoặc quy tắc Hybrid (BR-09).

Dùng tiếp hệ biến `:root`, không tạo theme song song. Tỉ lệ dưới đây ước tính bằng độ chói tương đối sRGB, làm tròn hai chữ số; cần đo lại trên nền render thực tế. Chữ thường ≥4,5:1 theo BR-08; focus/control mang thông tin ≥3:1 với nền liền kề. Luôn dùng chữ/icon ngoài màu.

| Token mới/đổi | Giá trị đích | Vai trò / tương phản ước tính |
|---|---|---|
| `--c-blue-50` / `--c-blue-100` (mới) | `#eff6ff` / `#dbeafe` | Nền hover/active; chữ blue-700 trên hai nền lần lượt 6,16:1 / 5,49:1 |
| `--c-blue-600` (mới) | `#2563eb` | Thương hiệu, nền nút chính; chữ trắng 5,17:1 |
| `--c-blue-700` (mới) | `#1d4ed8` | Hover primary, link, focus; trắng trên màu này 6,70:1 |
| `--c-blue-800` (mới) | `#1e40af` | Chữ/icon active; trên blue-100 7,15:1 |
| `--c-brand` / `--c-primary` | Cùng alias blue-600 | Thay brand teal-500 và primary `#147d68`; logo, primary, toggle checked cùng xanh dương |
| `--c-primary-hover` | blue-700 | Thay `#106a59`; chữ trắng 6,70:1 |
| `--c-nav-bg` / `--c-nav-text` (mới) | surface / text | Thanh trắng đặc; text `#1d2939` trên trắng khoảng 14,8:1 |
| `--c-nav-hover` | blue-50 | Thay nền tối `#30395f`; chữ hover blue-700, 6,16:1 |
| `--c-nav-active-bg` / `--c-nav-active-text` | blue-100 / blue-800 | Thay `#373f77` / `#e0e7ff`; active pill 7,15:1 |
| `--focus-ring` / `--focus-offset` | `2px solid var(--c-blue-700)` / `3px` | Thay ring indigo; trên trắng 6,70:1, trên active blue-100 5,49:1 |
| `--c-page-end` | blue-50 | Thay `#f3fbf8`; giữ page `#f6f8ff`, nền gradient nhẹ thiên xanh; muted trên blue-50 6,76:1 |
| `--c-sidebar` / `--c-sidebar-end` | blue-800 / blue-700 | Chỉ giữ làm alias tương thích cho `.login-story` hiện dùng hai token này; không còn sidebar trong shell. Chữ trắng ≥6,70:1 ở hai đầu |
| `--c-sidebar-text` | blue-50 | Chỉ dành cho vùng tối đăng nhập; không dùng cho nav trắng hoặc user mới |

Trong bảng, tên màu viết gọn như blue-600 nghĩa là `var(--c-blue-600)`; surface/text/muted cũng trỏ token hiện có. Chọn primary **màu đặc blue-600**, hover blue-700 để tương phản đồng nhất trên toàn nút. Thay cả override `.button.primary`, `.primary` và các hover cuối file đang ép gradient teal→sky; không để gradient cũ thắng cascade. `.brand-mark` nền blue-600, icon trắng; chữ logo trên thanh trắng blue-800. Focus trên vùng tối đăng nhập dùng outline trắng, offset 3px; trên form trắng dùng blue-700.

Ánh xạ teal cũ: brand teal-500 → blue-600; primary/hover teal đậm → blue-600/700; icon logo teal-100 → surface; nền phụ thương hiệu teal-50/100 → blue-50/100; chữ thương hiệu teal-700 → blue-700. **Bỏ teal khỏi giao diện thương hiệu và màu nhấn phụ của đợt này**. Có thể giữ khai báo `--c-teal-*` để tương thích nhưng selector đang render không còn sử dụng chúng. Mint không đổi sang blue: vẫn dành cho ALLOW/success.

Giữ indigo, sky, amber, mint, rose và alias quyết định hiện có: ALLOW = mint, REVIEW = amber, BLOCK/lỗi = rose (BR-07). Giữ biểu đồ/chú giải đang triển khai (`--c-chart-total: indigo-300`, `--c-chart-flagged: amber-600` trong CSS thực tế), không đổi series hay cách tính. Giữ chip môi trường sky-50/700/100; chip không biểu thị sức khỏe API. Giữ control 10px, panel 16px, modal 20px, pill và motion 150–220ms; reduced-motion vẫn ở cuối CSS. Không hardcode hex mới trong TSX.

### 10.2. Top navigation và responsive

**Chọn nền trắng đặc**, thuộc phương án thanh trắng của AC-14.2, để chữ/active/badge luôn có tương phản ổn định khi nội dung cuộn phía sau. Nền sáng đồng bộ panel và giúp active xanh nhạt, badge amber dễ phân biệt. Thanh trên có hai hàng: logo/tiện ích và menu; giữ nguyên nhãn tiếng Việt, không giảm cỡ chữ để ép tất cả vào một hàng.

Desktop ≥1150px (đúng 1150px cho phép menu cuộn như tablet nếu thiếu chỗ):

```text
+------------------------------------------------------------------------------------------+
| [Shield] FraudShield   [Môi trường thử nghiệm · Dữ liệu mô phỏng] [AV] tên/vai trò [Đăng xuất] |
| Vận hành                                           | Cấu hình               | Quản trị   |
| [Tổng quan] [Giao dịch] [Hàng đợi cảnh báo 12] [Liên kết thiết bị] | [Luật nghiệp vụ] [Mô hình AI] | [Nhật ký hệ thống] |
+------------------------------------------------------------------------------------------+
|                    Nội dung căn giữa, max-width 1440px                                    |
| Vận hành › Tổng quan                                                                     |
| Tổng quan                                                               [Làm mới]        |
| Mô tả trang hiện có                                                                      |
+------------------------------------------------------------------------------------------+
```

Các dòng menu trong sơ đồ thuộc một nav: nhãn nhóm nhỏ trên các mục cùng nhóm, phân cách nhóm bằng vạch/khoảng trống. Admin thấy 7 mục; Analyst ẩn cả Quản trị và Nhật ký. Nếu thiếu chỗ vì tên dài/zoom, nav được cuộn riêng thay vì tràn trang.

Tablet 768–1150px (quy tắc mobile ưu tiên tại đúng 768px):

```text
+-----------------------------------------------------------------------+
| [Shield] FraudShield                    [AV] tên/vai trò [Đăng xuất]   |
| [Môi trường thử nghiệm · Dữ liệu mô phỏng]                              |
| < [Vận hành: Tổng quan ... Cảnh báo 12 ...] | [Cấu hình ...] | [...] >  |
+-----------------------------------------------------------------------+
| Vận hành › Tổng quan                                                  |
| Tổng quan                                      [Làm mới]              |
| Nội dung: thẻ 2 cột, bảng cuộn trong vùng riêng                         |
+-----------------------------------------------------------------------+
```

Chip chỉ xuống hàng khi cần, không tạo chip thứ hai. `.top-nav-scroll` có `min-width:0; max-width:100%; overflow-x:auto`; nhóm/mục không co chữ; padding ít nhất 5px để không cắt focus. Dấu `< >` chỉ minh họa khả năng cuộn, không phải nút mới. Không ẩn scrollbar cưỡng bức; Tab tới mục khuất phải đưa mục vào vùng nhìn thấy.

Mobile ≤768px:

```text
+-----------------------------------------+
| [Shield] FraudShield          [☰ Menu]   |
| [Môi trường thử nghiệm ·               ] |
| [Dữ liệu mô phỏng                     ] |
| [AV] tên · Analyst          [Đăng xuất]  |
+-----------------------------------------+
| Ngăn chỉ hiện khi mở:                   |
| Vận hành                                |
| [Tổng quan]                             |
| [Giao dịch]                             |
| [Hàng đợi cảnh báo                 12]  |
| [Liên kết thiết bị]                     |
| Cấu hình                                |
| [Luật nghiệp vụ]                        |
| [Mô hình AI]                            |
| Quản trị / [Nhật ký hệ thống] (Admin)    |
+-----------------------------------------+
| Vận hành › Tổng quan                    |
| Tổng quan                               |
| [Làm mới]                               |
| Các thẻ / panel                         |
+-----------------------------------------+
```

Giữ user, vai trò, nút Đăng xuất riêng và một chip môi trường ngay cả khi menu đóng. Tên dài xuống dòng (`overflow-wrap:anywhere`), chip wrap, không ellipsis mất nội dung. Ngăn thả xuống trong luồng dưới cụm tiện ích của thanh sticky, nền trắng, border-soft + shadow-md; menu cuộn dọc. Khi mở, giới hạn toàn cụm sticky ở `100dvh`, phần nav co/cuộn (`min-height:0`); user/chip vẫn tiếp cận được trên màn hình thấp/zoom 200%. Không tạo modal, focus trap hoặc khóa body. Dùng một DOM nav cho mọi kích thước để tránh trùng ID/landmark; menu đóng trên mobile phải `hidden`/`display:none`, không nhận Tab.

| Thành phần / trạng thái | Thiết kế và hành vi |
|---|---|
| Mục thường | Text/icon nav-text trên trắng, vùng bấm ≥44px, giữ nhãn đầy đủ và title hiện có |
| Hover | Nền blue-50, chữ/icon blue-700; transition màu/nền 150ms, không nâng thanh menu |
| Active | Pill blue-100, chữ/icon blue-800 semibold; `aria-current="page"`. Bỏ vạch dọc `::before` sidebar; active giữ nguyên khi hover |
| Focus | Outline focus-ring, offset 3px; active+focus vẫn thấy cả hai, không dùng bóng làm dấu duy nhất |
| Badge cảnh báo | Ngay sau chữ Hàng đợi cảnh báo, amber-100/700 (6,37:1), pill; 0 ẩn, >99 ghi `99+`; tên truy cập đọc số đầy đủ từ `alertStats.openAlerts`. Không tô amber cả mục |
| User / logout | User tĩnh, không onClick/tabIndex; avatar blue-100/800, tên text, vai trò muted. Nút Đăng xuất icon+chữ riêng, giữ `aria-label="Đăng xuất"`, không chỉ icon kể cả mobile |
| Breadcrumb | Ra khỏi header cũ, xuống đầu `.content`, ngay trên page heading/H1: `Nhóm › Trang`; giữ `nav aria-label="Đường dẫn"`, không nhận CSS menu chính |

ARIA/bàn phím: nav chính `aria-label="Điều hướng chính"`; nhóm giữ `role="group"`/`aria-labelledby`, ID nhãn duy nhất. Giữ button gọi `navigate` hiện có; không thêm `role="menu"/"menuitem"` hoặc ép phím mũi tên. Nút `☰ Menu` là button, icon ẩn với AT, chữ Menu nhìn thấy, tên truy cập “Menu”; `aria-expanded` đúng state, `aria-controls="primary-navigation"` trỏ nav thật. Tab/Shift+Tab theo DOM; Enter/Space mở/đóng. Esc khi focus trong ngăn đóng ngăn và trả focus về ☰; đóng bằng nút cũng giữ focus ở nút. Chọn mục đóng ngăn, hash đổi và **H1 trang mới nhận focus** theo hành vi hiện có, không trả focus về ☰ trong trường hợp này. F5/Back/Forward, hash sai và quyền Analyst giữ đúng mục 5. Khi thu sang mobile lúc focus đang trong nav, đóng ngăn và chuyển focus về ☰; mở rộng desktop hiện nav, bỏ state mở mobile cũ, không để focus ở phần tử bị ẩn.

Sticky bằng CSS: `.app` thành khối dọc; `.app-topbar { position:sticky; top:0; z-index:20; background:var(--c-nav-bg); box-shadow:var(--shadow-sm); }`. Giữ shadow-sm cả lúc đầu trang và khi cuộn để phân cách ổn định, **không cần JS theo dõi cuộn**. Modal/overlay phải trên thanh; tránh tổ tiên overflow làm mất sticky. Main rộng 100%, min-width 0, margin-left 0; content max-width 1440px, width 100%, margin-inline auto, padding 24px desktop/16px mobile (box-sizing border-box). Breadcrumb/H1 và đích focus có scroll-margin-top đủ chiều cao thực của cụm sticky kể cả chip wrap; kiểm tra không bị che.

### 10.3. Tổng quan sau N1 và trạng thái API sau N3

Wireframe desktop; N là dữ liệu thật, không mặc định 0 khi chưa tải:

```text
[Giao dịch đã phân tích] [Đề xuất cho phép] [Cần kiểm tra (REVIEW)] [Cảnh báo đang mở]
[ N · indigo         →] [ N · mint     →] [ N · amber          →] [ N · sky         →]
+-----------------------------------+ +-------------------------------------------+
| Hoạt động giao dịch (giữ hiện có) | | Trạng thái hệ thống                       |
| Biểu đồ + chú giải hiện hành      | | ASP.NET Core API          ● Đang kiểm tra… |
|                                   | | Bộ luật nghiệp vụ                      vN |
|                                   | | AI inference service        trạng thái AI |
|                                   | | Độ trễ lõi trung bình                 N ms |
|                                   | | BLOCK (chấm điểm cũ, chỉ lịch sử): N  →    |
|                                   | | BLOCK ≠ gian lận xác nhận                  |
|                                   | | > Giải thích (giữ nội dung hiện có)        |
+-----------------------------------+ +-------------------------------------------+
```

| Thẻ theo thứ tự DOM | Dữ liệu / đích điều hướng | Tông và className |
|---|---|---|
| Giao dịch đã phân tích | `stats.total` → `#/transactions` | Giữ `.stat-card.blue` / `.stat-icon.blue` dùng indigo-50→surface, icon indigo-100/700 |
| Đề xuất cho phép | `stats.allow`, meta có ALLOW → `#/transactions?decision=ALLOW` | Giữ `.green`: mint-50→surface, icon mint-100/700 |
| Cần kiểm tra (REVIEW) | `stats.review` → `#/transactions?decision=REVIEW` | `.amber`: amber-50→surface, icon amber-100/700 |
| Cảnh báo đang mở | `alertStats.openAlerts` → `#/alerts`; giữ meta số quá hạn, Waiting/Escalated | Thêm `.sky`: sky-50→surface, icon sky-100/700 |

Giữ số/nhãn text, meta muted, icon đậm; không dùng -500 làm chữ. Bỏ tone red và icon Ban khỏi mảng bốn thẻ; không bỏ rose ở badge BLOCK/lỗi. Thẻ vẫn là button, giữ hover/focus US-09. Grid 4 cột >1150px, 2 cột 521–1150px, 1 cột ≤520px. Panel hai cột khi đủ chỗ, một cột ≤850px. Giữ thứ tự đọc khi xếp dọc.

Dòng lịch sử ở **panel Trạng thái hệ thống, dưới độ trễ, trước Giải thích**. Toàn câu `BLOCK (chấm điểm cũ, chỉ lịch sử): N` là link gạch chân tới `#/transactions?decision=BLOCK`, dùng `stats.block`, kể cả 0. Chữ blue-700, focus-ring; ngay dưới luôn nhìn thấy `BLOCK ≠ gian lận xác nhận`, chữ muted, không chỉ giấu trong details. Đang tải/không có số dùng `—`; không cộng BLOCK vào REVIEW hay số cảnh báo mở.

| API `/health` | Copy chính xác | Màu / trình bày |
|---|---|---|
| Chưa có kết quả hoặc đang kiểm tra lại | `Đang kiểm tra…` | Chữ muted, chấm trung tính; không hiện chấm xanh mặc định |
| HTTP 200 và JSON `status === "healthy"` | `Đã kết nối` | Mint-700 trên mint-50: 5,21:1, chấm xanh |
| Lỗi mạng / HTTP khác 200 | `Mất kết nối` | Rose-700 trên rose-50: 5,72:1, chấm đỏ |

JSON hỏng/status không healthy cũng hiển thị `Mất kết nối` vì không đủ bằng chứng báo xanh. Một vùng giá trị API `role="status"`/live polite, chấm aria-hidden; lỗi API không xóa số dashboard đã tải thành công. Public `fetch("/health")` khi vào Tổng quan và mỗi lần Làm mới, chuyển pending khi kiểm tra lại. Hủy bằng AbortController khi rời trang, bỏ qua response cũ/abort, không báo mất kết nối vì chính thao tác rời trang. Không suy ra API khỏe từ đăng nhập/stats/AI, không thêm polling; giữ trạng thái AI độc lập. **Không thêm dòng featureSchemaVersion trong đợt này** (AC-11.2 tùy chọn) để panel gọn.

### 10.4. Form tạo giao dịch sau N4

Giữ cấu trúc modal, fieldset, validation, nút và focus hiện có. Cách phân tích vẫn là select native: nhãn `Chỉ dùng luật (RulesOnly)` và `Luật kết hợp AI (Hybrid)`; value vẫn `RulesOnly`/`Hybrid`.

| AI khi mở form | Mặc định | Ghi chú dưới select |
|---|---|---|
| `aiStatus === "Ready"` | `Hybrid` | Không hiện ghi chú AI chưa sẵn sàng |
| Mọi giá trị khác (đang kiểm tra, lỗi, chưa có dữ liệu…) | `RulesOnly` | Hiện đúng câu bên dưới, kể cả khi chọn RulesOnly hoặc đổi sang Hybrid |

**Copy chính xác:** “AI chưa sẵn sàng — giao dịch Hybrid sẽ giữ quyết định luật và chuyển ALLOW thành REVIEW.”

```text
Cách phân tích
[ Chỉ dùng luật (RulesOnly)                                      v ]
AI chưa sẵn sàng — giao dịch Hybrid sẽ giữ quyết định luật
và chuyển ALLOW thành REVIEW.
```

Ghi chú `.analysis-mode-note` nền amber-50, chữ amber-700 (6,84:1), bo control 10px, cách select 8px; nối select bằng `aria-describedby="analysis-mode-note"` khi ghi chú có mặt. Không dùng toast/tự lấy focus, không disable Hybrid. Mode chỉ khởi tạo theo AI **khi mở**; AI cập nhật trong khi form mở có thể cập nhật ghi chú nhưng không ghi đè lựa chọn người dùng. Đóng rồi mở lại mới tính mặc định mới. Giữ payload, `submission` ref, retry, busy, onSuccess; không đổi fallback backend: AI lỗi giữ quyết định luật, ALLOW→REVIEW, MlScore=null.

### 10.5. Danh sách thay đổi cho Dev và thứ tự triển khai

Đây là **đề xuất cho bước Dev tiếp theo**, không phải file đã sửa trong bước thiết kế. Chỉ triển khai khi bước được giao cho phép file tương ứng; không thêm thư viện.

| File | Phần tử / className / selector cần thay |
|---|---|
| `Front-end/src/App.tsx` — shell | Thay aside bằng header `.app-topbar` ngoài main; thêm `.topbar-identity` (logo), `.topbar-utilities` (chip/user/logout), `.top-nav-scroll`, nav `id="primary-navigation" className="top-nav"`, `.top-nav-group`, `.top-nav-link`, `.nav-badge`, `.menu-toggle`. Giữ `.nav-label`, `.nav-text`, `.brand`, `.brand-mark`, `.environment`, `.user-info`; đổi `.sidebar-bottom` thành `.topbar-account`, `.user` thành `.topbar-user`; giữ `.avatar`/`.logout` nhưng scope topbar. React state/ref tối thiểu cho menu/Esc/focus, không thêm router. Chuyển breadcrumb vào đầu content, bỏ wrapper header cũ trong main |
| `Front-end/src/App.tsx` — overview | Mảng 4 thẻ theo 10.3, giữ `stat-card + x.tone`, thêm sky, REVIEW lấy stats.review; thêm `.legacy-block-link`/`.legacy-block-note` trong system-panel. API row thêm `.api-health` với modifier `.is-checking`/`.is-connected`/`.is-disconnected`, thay `.status-dot` xanh cố định tại dòng này. Thêm health state và lifecycle gọi/hủy khi vào/rời trang, Làm mới |
| `Front-end/src/App.tsx` — form | Chỗ render TransactionForm hiện `mode="RulesOnly"`: truyền `mode={aiStatus === "Ready" ? "Hybrid" : "RulesOnly"}` và prop trạng thái AI để hiện ghi chú; giữ callback |
| `Front-end/src/features/transactions/_components/transaction-form.tsx` | Giữ `useState(mode)` khởi tạo, không effect reset lựa chọn; thêm prop AI, `.analysis-mode-note`/ID, aria-describedby; nhãn option theo 10.4. Không sửa request/submission |
| `Front-end/src/styles.css` — màu | Token 10.1, rà khai báo gốc và override US-09 cuối file. Đổi logo/primary/hover, focus input/select/search sang blue (giữ indigo trang trí), màu đăng nhập. Thêm `.stat-card.sky`/`.stat-icon.sky`; giữ alias decision và chart thực tế |
| `Front-end/src/styles.css` — khung | `.app` từ flex ngang thành khối dọc. Bỏ rule aside fixed/width/inset/padding và sidebar-width/compact-width nếu hết dùng. Bỏ selector toàn cục `nav`, `nav button`, `nav button.active:before`, `nav b`; chuyển sang `.top-nav`, `.top-nav-link`, `.nav-badge`. Bỏ `.sidebar-bottom`, rule `.user`/`.user:hover`/`.user small` của shell, thay `.topbar-account`/`.topbar-user`; không tác động `.user-chips`. Logout bỏ width 100%/margin-top/palette tối. Bỏ mọi `main { margin-left:248px/215px/70px }`, thay 0 mọi breakpoint. Scope `header` thành `.app-topbar`; breadcrumb riêng, không nhận grid/overflow của menu |
| `Front-end/src/styles.css` — responsive/cascade | Thay phần shell ≤1150 và 851–1150; bỏ nhánh compact sidebar ≤850: font-size 0, ẩn brand/nav-text/user-info, badge absolute, group border, margin-left 70px. Breakpoint nav mới ≤1150 cuộn, ≤768 ngăn; giữ menu có chữ mọi kích thước. Tại ≤520 thay rule header/environment thành topbar wrap, không ẩn chip/logout; giữ content/modal/toolbar/toast hợp lệ. ≤850 vẫn có thể giữ panel/login/metric nhưng không compact nav; stats grid 4/2/1 theo 10.3, bỏ nhãn thẻ 9px cũ. Rà mọi block đợt 1–4 và US-09, nhất là `aside, .login-story`, `nav button:focus-visible`, `aside .logout:focus-visible`, `.brand small, .user small` đang dùng chữ sáng; không chỉ nối override lên cascade cũ |
| `Front-end/src/features/auth/_components/login-form.tsx` | Ưu tiên CSS, chỉ className nếu cần scope; logo/nút/link và login-story đồng bộ blue, giữ đăng nhập/validation/nội dung |

Chọn gọi `/health` trực tiếp trong App theo AC-11.1 để giữ phạm vi gọn; không cần sửa `shared/services/api.ts` hoặc `api()` đang có. Các className/ID mới là hợp đồng bàn giao, chưa tồn tại trong sản phẩm.

Thứ tự triển khai:

1. Token blue và đăng nhập; đo primary/logo/focus, chip, badge quyết định.
2. Shell topbar, scope CSS/gỡ offset và compact sidebar, breadcrumb, dropdown bàn phím/focus/responsive; kiểm hash/quyền/logout.
3. N1: 4 thẻ, sky, link BLOCK/disclaimer; kiểm dữ liệu và đích bộ lọc.
4. N3: health state, gọi/hủy khi vào/rời trang và Làm mới; ba trạng thái độc lập AI/dashboard.
5. N4: prop mode/AI và ghi chú form; kiểm lựa chọn không bị reset, payload/idempotency giữ nguyên.
6. Nghiệm thu checklist dưới đây; bước Dev chạy `npm --prefix Front-end run build`, không chạy start/integration/regression/train.

### 10.6. Checklist nghiệm thu AC-10.x..AC-14.x

Checklist cho Dev/Tester sau triển khai; bước thiết kế chưa đánh dấu sản phẩm đạt.

| AC | Kiểm tra / bằng chứng cần ghi |
|---|---|
| AC-10.1 | Đúng thứ tự 4 thẻ, dữ liệu total/allow/review/openAlerts. REVIEW dùng stats.review, không lấy block/flagged. Click kiểm hash/bộ lọc ALLOW/REVIEW; cảnh báo mở tới alerts |
| AC-10.2 | BLOCK chỉ là link lịch sử trong panel, có N kể cả 0; chưa tải/lỗi dùng —; link tới decision=BLOCK; disclaimer `BLOCK ≠ gian lận xác nhận` nhìn thấy ngay |
| AC-10.3 | Ảnh thẻ indigo/mint/amber/sky, không rose ở thẻ chính; BLOCK/lỗi vẫn rose, REVIEW amber |
| AC-11.1 | Giả lập pending, 200+healthy, lỗi mạng/non-200 và JSON hỏng/status khác: chữ/màu đúng 10.3. Vào Tổng quan/Làm mới đều gọi health không token; rời trang abort không báo lỗi, response cũ không ghi đè |
| AC-11.2 | Tùy chọn bỏ có chủ ý: không hiển thị featureSchemaVersion, không chặn nghiệm thu |
| AC-12.1 | Mỗi lần mở mới: Ready→Hybrid, mọi trạng thái AI khác→RulesOnly; ghi chú đúng từng chữ/dấu, ngay dưới select, nối aria-describedby |
| AC-12.2 | Đổi RulesOnly/Hybrid được khi AI chưa sẵn sàng, ghi chú vẫn hiện. AI đổi trạng thái khi nhập không reset mode; payload/submission/retry/busy giữ nguyên, không đổi fallback backend |
| AC-13.1 | Không sidebar; topbar sticky có logo, 3 nhóm, một chip, avatar/tên/vai trò và Đăng xuất riêng; Analyst chỉ 2 nhóm, avatar không logout |
| AC-13.2 | Click/F5/Back/Forward/hash sai/Analyst audit đúng hành vi cũ; aria-current đúng một mục; badge 0/12/>99, AT đọc đủ số; chọn trang đóng ngăn và focus H1; breadcrumb `Nhóm › Trang` trên H1 |
| AC-13.3 | Default/hover/active/focus, active+focus đúng token/pill; bỏ vạch dọc; reduced-motion tắt transition |
| AC-13.4 | Kiểm 375/520/768/769/850/1150/1151/1280px và zoom 200%. Tablet cuộn riêng, mobile Menu có expanded/controls đúng; Esc trả focus nút, chọn mục focus H1; Tab không vào ngăn đóng, resize không mất focus; không tràn trang/cắt ring; chip/user/logout tiếp cận được |
| AC-13.5 | Computed main margin-left=0 mọi breakpoint, không trống 248/215/70px; content max-width 1440px căn giữa; table/tab cuộn riêng, focus/H1 không bị sticky che |
| AC-14.1 | Brand/primary blue-600, hover blue-700; cả `.button.primary`/`.primary` không bị gradient cũ ghi đè; chữ trắng ≥4,5:1 (dự kiến 5,17/6,70:1) |
| AC-14.2 | Thanh trắng đặc, logo/ring blue trên nền sáng; chữ/icon nav đủ tương phản; shadow thấy khi cuộn, modal trên topbar, không listener JS cuộn |
| AC-14.3 | Đo BR-07/08 tại badge/thẻ/API/chip/tab/helper/các trạng thái: chữ ≥4,5:1, focus/control ≥3:1. Giữ indigo/sky/amber/mint/rose, bo/bóng/motion/reduced-motion US-09, không mất disclaimer |
| AC-14.4 | Ảnh đăng nhập desktop/mobile: logo/nút/link blue, login-story xanh đậm; focus sáng trên nền tối, xanh trên form trắng; validation/loading/đăng nhập giữ nguyên |

Bằng chứng sau bước Dev: ảnh desktop/tablet/mobile, các trạng thái health/form; kiểm keyboard và trình đọc màn hình cơ bản; computed token/tương phản thực tế; kết quả build frontend. Bước hiện tại chỉ nối thêm mục 10 vào tài liệu, không sửa code, không chạy build/test sản phẩm.
