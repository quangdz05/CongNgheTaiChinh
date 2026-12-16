# Cải thiện UI/UX giao diện FraudShield — đặc tả BA

**Ngày:** 19/11/2026 · **Phiên bản:** 0.1 · **Người lập:** Claude (BA + chuyên gia UI/UX)
> Đặc tả cũ (quản lý cảnh báo) đã lưu tại `docs/team/archive/01-requirements-alerts.md`.

## 1. Bối cảnh & mục tiêu
Frontend React (`Front-end/src`) đã đủ chức năng nhưng giao diện có nhiều điểm gây rối: thông tin môi trường lặp lại 4 lần, nút trùng chức năng, nút đăng xuất dễ bấm nhầm, không có URL theo trang (F5 về Tổng quan, nút Back không hoạt động), modal không đóng bằng Esc, các trang Luật/AI dồn quá nhiều đoạn chữ giải thích lên trước thao tác chính, nhãn kỹ thuật thô (ALLOW/REVIEW, `prAuc`, `grocery`…).

**Mục tiêu:** điều hướng rõ ràng, hành động chính dễ thấy, giảm nhiễu, nhất quán giữa các trang, đạt mức truy cập cơ bản (bàn phím, focus, aria) — **không đổi nghiệp vụ, API hay backend**.

## 2. Phạm vi
**Trong phạm vi** (chỉ frontend):
- Sidebar, header, page heading, footer (`App.tsx`, `styles.css`).
- Trang Tổng quan, Giao dịch, Liên kết thiết bị, Nhật ký (`App.tsx`; được phép tách ra component mới trong `features/*/_components`).
- Modal Tạo giao dịch, Chi tiết giao dịch (`features/transactions/_components/*`).
- Trang Luật (`features/rules/_components/rules-form.tsx`), trang AI (`features/ai/_components/*`).
- Hàng đợi cảnh báo: chỉ phần toolbar/nút làm mới/phân trang cho nhất quán (`features/alerts/_components/alert-queue.tsx`), không đụng logic workflow.
- `components/common.tsx`: được thêm component dùng chung nhỏ (ví dụ `DecisionBadge`, `Modal`/hook Esc) nếu cần.

**Ngoài phạm vi:** backend, AI service, API contract (`shared/services/api.ts` chỉ được thêm hàm định dạng, không đổi DTO), thêm thư viện mới (router, UI kit, icon khác), đổi màu thương hiệu/thiết kế lại toàn bộ, dark mode, đa ngôn ngữ.

## 3. Tác nhân & phân quyền
- **Admin**: thấy mọi trang kể cả Nhật ký hệ thống; sửa luật, đổi mô hình Hybrid.
- **Analyst**: không thấy Nhật ký; Luật ở chế độ chỉ xem.
Phân quyền hiển thị giữ nguyên như hiện tại.

## 4. Quy tắc nghiệp vụ / thiết kế
- **BR-01** Không thay đổi hành vi nghiệp vụ: giá trị gửi lên API, idempotency khi tạo giao dịch (`submission` ref), cơ chế Hybrid/RulesOnly giữ nguyên.
- **BR-02** Không thêm dependency vào `package.json`. Routing dùng `location.hash` thuần.
- **BR-03** Mã quyết định ALLOW/REVIEW/BLOCK vẫn hiển thị (đây là thuật ngữ nghiệp vụ) nhưng kèm nhãn tiếng Việt: Cho phép / Cần kiểm tra / Đề xuất chặn.
- **BR-04** Thông tin "dữ liệu mô phỏng / prototype" chỉ hiển thị **một** lần cố định (một chip môi trường) — các disclaimer pháp lý/nghiệp vụ quan trọng (BLOCK ≠ gian lận xác nhận, điểm AI chưa hiệu chuẩn) **giữ nguyên nội dung**, chỉ được gom/thu gọn vào khối "Giải thích" có thể mở rộng.
- **BR-05** Hành động phá vỡ/ảnh hưởng toàn hệ thống (đăng xuất, lưu phiên bản luật mới, áp dụng mô hình cho Hybrid) phải có nút rõ nghĩa; lưu luật và áp dụng mô hình cần bước xác nhận.
- **BR-06** Màu sắc dùng biến CSS (`:root`), không hardcode hex mới trong TSX.

## 5. User stories & Acceptance criteria

### US-01 Điều hướng & bố cục khung (sidebar/header)
- **AC-01.1** Given đã đăng nhập, When bấm một mục menu, Then URL đổi thành `#/<page>` (overview, transactions, alerts, rules, ai, network, audit); F5 giữ nguyên trang; nút Back/Forward của trình duyệt chuyển trang tương ứng. Hash không hợp lệ hoặc `audit` với Analyst → về `overview`.
- **AC-01.2** Mục menu đang chọn có `aria-current="page"`. Menu chia nhóm có nhãn: **Vận hành** (Tổng quan, Giao dịch, Hàng đợi cảnh báo, Liên kết thiết bị), **Cấu hình** (Luật nghiệp vụ, Mô hình AI), **Quản trị** (Nhật ký hệ thống – chỉ Admin).
- **AC-01.3** Bỏ thẻ "FinTech Workspace", "Prototype học phần" ở sidebar, chip "Local workspace" và avatar trùng ở header, và dòng phụ footer trùng lặp; thay bằng **một** chip môi trường "Môi trường thử nghiệm · Dữ liệu mô phỏng" ở header.
- **AC-01.4** Khối người dùng ở cuối sidebar hiển thị avatar + tên + vai trò (không phải nút); có nút riêng "Đăng xuất" (icon + chữ, `aria-label="Đăng xuất"`). Ở màn hình ≤850px (sidebar thu gọn) nút đăng xuất là icon có `title`/`aria-label`, bấm avatar **không** đăng xuất.
- **AC-01.5** Ở sidebar thu gọn (≤850px), mỗi nút menu có `title` = tên trang; số cảnh báo mở vẫn thấy được (chấm/badge nhỏ trên icon).
- **AC-01.6** Breadcrumb header không lặp tên trang với H1: header hiển thị nhóm menu > tên trang, H1 giữ tên trang; eyebrow "FRAUDSHIELD INTELLIGENCE" bỏ.
- **AC-01.7** Mỗi trang có mô tả ngắn riêng (1 câu) thay cho câu chung "Theo dõi dữ liệu và kiểm soát…".
- **AC-01.8** Đổi trang thì banner lỗi toàn cục được xoá.

### US-02 Nút hành động nhất quán
- **AC-02.1** Mỗi trang có tối đa **một** nút primary ở page heading (Giao dịch: "Tạo giao dịch"; trang khác: không có hoặc theo §US-05/06). Nút "Xuất CSV" chuyển lên page heading của trang Giao dịch, cạnh "Tạo giao dịch" (dạng secondary).
- **AC-02.2** Nút làm mới dữ liệu thống nhất: icon `RefreshCw` + chữ "Làm mới", có mặt ở page heading của Tổng quan, Giao dịch, Hàng đợi cảnh báo, Liên kết thiết bị, Nhật ký; nút "Tải lại" bên trong panel Hàng đợi cảnh báo được bỏ (dùng nút chung, vẫn gọi đúng hàm reload). Khi đang tải: icon quay + disabled.
- **AC-02.3** Bỏ hai nút "Xem giao dịch" / "Xem cảnh báo" ở heading Tổng quan; thay bằng: thẻ thống kê bấm được (Giao dịch đã phân tích → Giao dịch; Cảnh báo đang mở → Hàng đợi cảnh báo; Đề xuất chặn → Giao dịch lọc BLOCK; Đề xuất cho phép → Giao dịch lọc ALLOW). Thẻ là `button`/có role, focus được bằng Tab.
- **AC-02.4** Mọi `button`, `a`, `summary`, hàng bảng bấm được có kiểu `:focus-visible` rõ (viền màu thương hiệu).
- **AC-02.5** Toast có nút đóng; lỗi và thành công dùng cùng vị trí, khác màu.

### US-03 Trang Tổng quan
- **AC-03.1** Bảng "Giao dịch gần đây" ở Tổng quan chỉ hiển thị 5 giao dịch mới nhất, **không** có ô tìm kiếm/bộ lọc/phân trang; có liên kết "Xem tất cả giao dịch →" mở trang Giao dịch.
- **AC-03.2** Biểu đồ hoạt động có tooltip (`title`) mỗi cột: ngày, tổng, số có cảnh báo; chú giải màu khớp màu cột.

### US-04 Trang Giao dịch
- **AC-04.1** Khối "Dữ liệu mô phỏng" không còn nằm trên bảng; thay bằng nút secondary "Dữ liệu mô phỏng" ở page heading, mở một modal chứa đúng nội dung/logic hiện tại (chọn analyst, tạo 18 giao dịch, xử lý lỗi/thử lại). Bỏ dòng helper trùng ý.
- **AC-04.2** Bộ lọc quyết định hiển thị "Tất cả quyết định / Cho phép (ALLOW) / Cần kiểm tra (REVIEW) / Đề xuất chặn (BLOCK)"; giá trị gửi API không đổi.
- **AC-04.3** Phân trang hiển thị "Hiển thị 1–12 / 87 giao dịch · Trang 1/8"; nút Trước/Sau có icon chevron.
- **AC-04.4** Hàng bảng có `aria-label` "Xem chi tiết giao dịch …"; Enter **và** Space mở chi tiết; cột cuối là nút icon "Xem chi tiết" rõ ràng.
- **AC-04.5** Màu thanh điểm (chấm điểm cũ) lấy từ biến CSS, không hardcode hex.
- **AC-04.6** Khi có bộ lọc/tìm kiếm đang áp dụng, có nút "Xoá bộ lọc".

### US-05 Modal (Tạo giao dịch, Chi tiết, Dữ liệu mô phỏng, chi tiết cảnh báo nếu dùng overlay chung)
- **AC-05.1** Nhấn Esc hoặc bấm vùng tối bên ngoài đóng modal (trừ khi đang `busy` gửi dữ liệu). Khi mở, focus vào phần tử đầu tiên; khi đóng, focus trở lại nút đã mở; Tab không thoát ra ngoài modal.
- **AC-05.2** Body không cuộn khi modal mở.
- **AC-05.3** Form tạo giao dịch: chia 2 nhóm có tiêu đề "Thông tin giao dịch" (người dùng, số tiền, merchant, nhóm merchant, thời gian) và "Thông tin truy cập" (quốc gia, thiết bị, IP) + "Cách phân tích". Số tiền hiển thị gợi ý định dạng VND bên dưới ô (vd "= 1.500.000 ₫") khi nhập. Nhóm merchant có nhãn tiếng Việt (Tạp hoá, Điện tử, Du lịch, Trang sức, Tiền mã hoá, Cờ bạc, Khác) nhưng value gửi API giữ nguyên. Đoạn helper dài thu thành 1 câu + `details` "Lưu ý dữ liệu". Có nút "Huỷ" cạnh nút gửi.
- **AC-05.4** Modal Chi tiết: nút "Mở cảnh báo của giao dịch" là **primary** và đặt ngay dưới khối tóm tắt (số tiền + badge) khi quyết định ≠ ALLOW; khối đặc trưng giữ trong `details`.

### US-06 Trang Luật nghiệp vụ
- **AC-06.1** Ba khối `notice` dài gom vào một `details` "Cách chính sách hoạt động" (mặc định đóng), nội dung giữ nguyên. Ngưỡng AI tham khảo hiển thị thành 1 dòng tóm tắt ngoài `details`.
- **AC-06.2** Badge quyền: Admin → "Có quyền chỉnh sửa", Analyst → "Chỉ xem"; không dùng màu xanh "allow" cho trạng thái quyền (dùng badge trung tính).
- **AC-06.3** Theo dõi thay đổi: khi form khác bản đã lưu hiển thị "Có thay đổi chưa lưu"; nút "Lưu phiên bản mới" chỉ bật khi có thay đổi; có nút "Hoàn tác" khôi phục giá trị đã lưu.
- **AC-06.4** Bấm "Lưu phiên bản mới" → hộp xác nhận (dùng `window.confirm` hoặc modal chung) nêu "Phiên bản N+1 sẽ áp dụng cho mọi giao dịch mới". Huỷ → không gọi API.
- **AC-06.5** Thanh nút Lưu/Hoàn tác dính đáy panel (sticky) khi form dài.
- **AC-06.6** Các công tắc luật hiển thị dạng toggle (CSS trên checkbox, vẫn là `input type=checkbox`).

### US-07 Trang Mô hình AI
- **AC-07.1** Tab mặc định là "AI giao dịch VND" (mô hình đang phục vụ Hybrid); thứ tự tab: AI giao dịch VND → Bộ dữ liệu của tôi → Dữ liệu thực ULB.
- **AC-07.2** Tab dùng đúng ARIA: `role="tablist"`, mỗi tab `role="tab"` + `aria-selected`, nội dung `role="tabpanel"`; phím ←/→ chuyển tab.
- **AC-07.3** Nhãn chỉ số hiển thị chuẩn: Precision, Recall, F1, PR AUC (AP), ROC AUC — không hiện key thô `prAuc`/`rocAuc`.
- **AC-07.4** Nút "Áp dụng cho Hybrid toàn hệ thống" có bước xác nhận; bỏ inline style `marginBottom` (dùng class CSS).

### US-08 Liên kết thiết bị & Nhật ký
- **AC-08.1** Chip người dùng trong nhóm thiết bị bấm được → mở trang Giao dịch với ô tìm kiếm = mã người dùng đó.
- **AC-08.2** Nhật ký: có ô lọc theo hành động/người thực hiện (lọc phía client) và `details` thu chi tiết dài; hiển thị thời gian đúng định dạng vi-VN.

## 6. Luồng chính (điều hướng)
```mermaid
flowchart LR
  Hash[location.hash] -->|parse + kiểm quyền| Page
  Nav[Nút menu] -->|set hash| Hash
  Back[Back/Forward] -->|hashchange| Page
  StatCard[Thẻ thống kê] -->|hash + filter| Page
```

## 7. Dữ liệu & ràng buộc
Không đổi dữ liệu/DTO. Bảng ánh xạ hiển thị:
| Giá trị | Nhãn |
|---|---|
| ALLOW / REVIEW / BLOCK | Cho phép / Cần kiểm tra / Đề xuất chặn |
| grocery, electronics, travel, jewelry, crypto, gambling, other | Tạp hoá, Điện tử, Du lịch, Trang sức, Tiền mã hoá, Cờ bạc, Khác |
| precision, recall, f1, prAuc, rocAuc | Precision, Recall, F1, PR AUC (AP), ROC AUC |

## 8. Phân tích tác động
| File | Thay đổi | Ghi chú |
|---|---|---|
| `Front-end/src/App.tsx` | Hash routing, sidebar/header, heading, actions, tổng quan, giao dịch | File layout — bắt buộc sửa |
| `Front-end/src/styles.css` | focus-visible, nhóm menu, chip môi trường, toggle, sticky bar, thẻ bấm được, modal | CSS toàn cục — bắt buộc sửa, chỉ thêm/sửa class liên quan |
| `Front-end/src/components/common.tsx` | Thêm `Modal`/hook đóng Esc + focus trap, nhãn quyết định | Dùng chung — thêm mới, không đổi chữ ký `Badge`/`Empty` |
| `features/transactions/_components/*` | Form, Detail; có thể tạo `transaction-table.tsx`, `demo-dialog.tsx` | Riêng tính năng |
| `features/rules/_components/rules-form.tsx` | US-06 | Riêng |
| `features/ai/_components/ai-panel.tsx`, `ai-workspace.tsx` | US-07 | Riêng |
| `features/alerts/_components/alert-queue.tsx` | Bỏ nút "Tải lại" trong panel → nhận prop/ref reload; phân trang | Chỉ phần UI nhỏ |
Không đổi: backend, AI service, `shared/services/api.ts` (trừ thêm hàm format nếu cần), `package.json`.

## 9. Phi chức năng
- `npm run build` (tsc strict) phải xanh, không warning TS mới; CI giữ xanh.
- Truy cập: thao tác được bằng bàn phím toàn bộ các luồng trên.
- Responsive: không vỡ bố cục ở 375px, 768px, 1280px.

## 10. Giả định
- Frontend chưa có framework test; kiểm thử bằng `npm run build` + kịch bản kiểm thử thủ công/ trình duyệt ghi trong `04-test-report.md`. Không thêm Vitest/Playwright (BR-02).
- Giữ font, bảng màu hiện tại.

## 11. Câu hỏi mở (đã có mặc định)
- Q1: Chuyển khối Dữ liệu mô phỏng thành modal? → Mặc định: **Có** (AC-04.1).
- Q2: Hash routing thay vì router lib? → Mặc định: **hash thuần** (BR-02).
- Q3: Xác nhận khi lưu luật bằng `window.confirm`? → Mặc định: dùng modal chung của `common.tsx` cho đồng bộ.

## 12. Ma trận truy vết
| AC | Module | Kiểm thử dự kiến |
|---|---|---|
| AC-01.x | App.tsx, styles.css | TC điều hướng, F5, Back, Analyst/Admin, mobile 375px |
| AC-02.x | App.tsx, alert-queue, styles.css | TC nút làm mới, thẻ thống kê, Tab focus |
| AC-03.x | App.tsx | TC tổng quan 5 dòng + link |
| AC-04.x | App.tsx / transaction-table, demo-dialog | TC lọc, phân trang, demo modal, bàn phím |
| AC-05.x | common.tsx, transaction-form, transaction-detail | TC Esc, click ngoài, focus trả về, busy không đóng |
| AC-06.x | rules-form | TC dirty, hoàn tác, xác nhận huỷ/đồng ý |
| AC-07.x | ai-panel, ai-workspace | TC tab mặc định, phím mũi tên, nhãn chỉ số, xác nhận |
| AC-08.x | App.tsx | TC chip → tìm kiếm, lọc nhật ký |

## 13. Quyết định BA cho câu hỏi của Design (19/11/2026)
- **D-01 (AC-01.6):** Header hiển thị breadcrumb "Nhóm menu › Tên trang"; H1 giữ tên trang. "Không lặp" nghĩa là không có tiêu đề thứ ba và không có eyebrow. Thiết kế của Design được chấp nhận.
- **D-02 (AC-05):** Đợt này AC-05 áp dụng cho modal Tạo giao dịch, Chi tiết giao dịch, Dữ liệu mô phỏng và hai ConfirmDialog mới. **AlertInspector ngoài phạm vi** — không sửa.
- **D-03 (AC-06.1):** Nghiệm thu theo nội dung và nhánh: mọi notice đang render (theo RiskSignals/LegacyScore) gom vào một `details`, nội dung giữ nguyên; dòng ngưỡng tham khảo nằm ngoài.
- Người dùng đã đồng ý sửa file dùng chung `App.tsx`, `styles.css`, `components/common.tsx` và làm toàn bộ US-01 → US-08.

## 14. Bổ sung 19/11/2026 — US-09 Giao diện mềm mại, đa sắc (yêu cầu người dùng)
Người dùng thấy giao diện "cứng ngắc", muốn mềm mại hơn và tông màu đa dạng hơn. Phạm vi: **chỉ thị giác** (CSS + className/biến), không đổi bố cục thông tin, luồng, chữ nghiệp vụ hay hành vi đã nghiệm thu ở US-01..US-08.

- **BR-07** Màu trạng thái nghiệp vụ giữ ngữ nghĩa: ALLOW = xanh lá, REVIEW = hổ phách, BLOCK = đỏ/coral. Màu trang trí mới không được trùng nghĩa gây hiểu nhầm (vd không dùng đỏ cho thẻ trang trí).
- **BR-08** Tương phản chữ/nền ≥ 4.5:1 (WCAG AA) cho chữ thường; focus-visible vẫn rõ.
- **AC-09.1** Bảng màu mở rộng: ngoài màu thương hiệu teal, có ít nhất 4 màu nhấn (vd indigo/tím, xanh trời, hổ phách, hồng/coral) định nghĩa bằng biến CSS trong `:root`; không hardcode hex trong TSX.
- **AC-09.2** Mềm mại: bo góc lớn hơn (panel/modal ~16px, control ~10px, nút dạng bo tròn), bóng đổ mềm nhiều lớp thay cho viền cứng, nền trang có gradient nhẹ, khoảng cách thoáng hơn.
- **AC-09.3** Chuyển động: hover/active của nút, thẻ, hàng bảng, menu có transition 150–250ms (nâng nhẹ/đổi nền); modal/toast xuất hiện có fade/scale; tôn trọng `prefers-reduced-motion: reduce` (tắt animation).
- **AC-09.4** Thẻ thống kê Tổng quan mỗi thẻ một tông màu riêng (icon + nền gradient nhạt); biểu đồ dùng màu từ biến mới; sidebar dùng gradient tối dịu (không phẳng một màu), mục menu active có nền màu nhấn bo tròn.
- **AC-09.5** Badge quyết định, chip, tab, toggle, input đồng bộ phong cách mới (bo tròn, nền pastel).
- **AC-09.6** Giữ responsive 375/768/1280px, không tràn ngang; build xanh.
File dự kiến: `Front-end/src/styles.css` (chính); chỉ đổi className trong TSX khi thật cần cho màu theo thẻ (vd `stat-card tone-indigo`).

## 15. Bổ sung 19/11/2026 (2) — Nghiệp vụ N1/N3/N4, menu ngang, màu chủ đạo xanh dương
Người dùng yêu cầu sửa N1, N3, N4; đổi menu sang **nằm ngang**; **màu chủ đạo xanh dương**. US-09 (mềm mại, đa sắc) vẫn giữ — chỉ thay màu chủ đạo teal bằng xanh dương. Vòng test US-09 trước đã dừng, sẽ kiểm lại sau thay đổi này. Không sửa backend (N2, N5 để đợt sau).

### US-10 Thẻ thống kê phản ánh đúng phương pháp hiện hành (N1)
Bối cảnh: phương pháp RiskSignals không bao giờ tự BLOCK; `stats.block` chỉ đến từ dữ liệu chấm điểm cũ (LegacyScore). Thẻ "Đề xuất chặn" ở vị trí nổi bật gây hiểu nhầm hệ thống đang chặn.
- **AC-10.1** Tổng quan có 4 thẻ: Giao dịch đã phân tích · Đề xuất cho phép (ALLOW) · **Cần kiểm tra (REVIEW)** dùng `stats.review` (tông hổ phách, bấm → `#/transactions?decision=REVIEW`) · Cảnh báo đang mở (bấm → `#/alerts`).
- **AC-10.2** Số BLOCK không mất: hiển thị thành dòng phụ trong panel "Trạng thái hệ thống" hoặc meta của thẻ REVIEW: "BLOCK (chấm điểm cũ, chỉ lịch sử): N" — bấm được → `#/transactions?decision=BLOCK`. Giữ disclaimer "BLOCK ≠ gian lận xác nhận".
- **AC-10.3** Tông màu thẻ: rose không còn dùng cho thẻ chính (BR-07); REVIEW = amber, cảnh báo mở = một màu nhấn khác (vd violet/sky) để 4 thẻ vẫn 4 tông.

### US-11 Trạng thái API thật (N3)
- **AC-11.1** Dòng "ASP.NET Core API" lấy từ `GET /health` (đã proxy trong Vite; trả `{status:"healthy", ...}`): "Đã kết nối" (xanh) khi 200 + `status==="healthy"`; "Mất kết nối" (đỏ/rose) khi lỗi mạng/khác 200; "Đang kiểm tra…" khi chưa có kết quả. Gọi khi vào Tổng quan và khi bấm Làm mới; hủy request khi rời trang (AbortController như code hiện có).
- **AC-11.2** Có thể hiển thị thêm `featureSchemaVersion` từ /health ở dòng phụ (tùy chọn).
- Gọi qua `fetch("/health")` không cần token (endpoint public) — đặt hàm trong `shared/services/api.ts` hoặc gọi trực tiếp trong App; không đổi `api()`.

### US-12 Mặc định cách phân tích theo trạng thái AI (N4)
- **AC-12.1** Mở form Tạo giao dịch: nếu `aiStatus === "Ready"` → mặc định "Luật kết hợp AI (Hybrid)"; ngược lại mặc định "Chỉ dùng luật (RulesOnly)" và hiện ghi chú ngắn dưới ô: "AI chưa sẵn sàng — giao dịch Hybrid sẽ giữ quyết định luật và chuyển ALLOW thành REVIEW."
- **AC-12.2** Người dùng vẫn đổi được lựa chọn; payload, idempotency (`submission` ref) giữ nguyên. Khi chọn Hybrid lúc AI chưa sẵn sàng, ghi chú trên vẫn hiển thị.
- **BR-09** Không đổi quy tắc Hybrid ở backend (AI lỗi → giữ quyết định luật, ALLOW→REVIEW, MlScore=null).

### US-13 Menu nằm ngang (top navigation)
- **AC-13.1** Bỏ sidebar dọc. Thanh trên cùng (sticky) gồm: logo trái · các mục menu ngang (giữ 3 nhóm: Vận hành | Cấu hình | Quản trị, phân cách bằng vạch/khoảng trống hoặc nhãn nhỏ) · bên phải chip môi trường + avatar/tên/vai trò + nút Đăng xuất riêng.
- **AC-13.2** Giữ nguyên: hash routing, `aria-current="page"`, badge số cảnh báo mở trên mục "Hàng đợi cảnh báo", ẩn Nhật ký với Analyst, H1 nhận focus khi đổi trang, breadcrumb "Nhóm › Trang" (có thể chuyển xuống ngay trên H1).
- **AC-13.3** Mục active: nền xanh dương nhạt bo tròn (pill) + chữ xanh dương đậm, hoặc gạch chân dày; hover có transition.
- **AC-13.4** Responsive: ≤1150px menu ngang cuộn ngang trong thanh hoặc thu gọn chữ; ≤768px thay bằng nút "☰ Menu" (button `aria-expanded`, `aria-controls`) mở danh sách thả xuống/ngăn kéo; Esc đóng; chọn mục thì đóng. Không tràn ngang trang ở 375px. Bấm avatar không đăng xuất.
- **AC-13.5** Nội dung trang dùng toàn bộ chiều rộng (bỏ `margin-left` của sidebar), giữ max-width hợp lý cho khối nội dung (vd 1440px, căn giữa).

### US-14 Màu chủ đạo xanh dương
- **AC-14.1** `--c-brand`/`--c-primary` chuyển sang xanh dương (gợi ý blue-600 `#2563eb`, hover blue-700 `#1d4ed8`, nền nhạt blue-50/100), chữ trắng trên nút primary ≥4.5:1. Nút primary gradient blue-600 → indigo/sky-700 (nếu dùng gradient phải đạt tương phản ở cả hai đầu).
- **AC-14.2** Thanh menu trên: nền trắng/kính mờ hoặc gradient xanh dương đậm (chọn một, nêu lý do); focus ring xanh dương; logo dùng xanh dương.
- **AC-14.3** Giữ đa sắc của US-09 (indigo, sky, amber, mint, rose…) làm màu nhấn; ALLOW xanh lá, REVIEW hổ phách, BLOCK đỏ giữ nguyên ngữ nghĩa (BR-07); tương phản BR-08.
- **AC-14.4** Trang đăng nhập đồng bộ màu xanh dương.

### Tác động
`Front-end/src/App.tsx` (shell/menu, thẻ thống kê, /health, prop mode cho form), `Front-end/src/styles.css`, `features/transactions/_components/transaction-form.tsx` (ghi chú AI), `features/auth/_components/login-form.tsx` chỉ className nếu cần, `shared/services/api.ts` (thêm hàm `checkHealth` nếu cần — không đổi hàm có sẵn). Không sửa backend.
