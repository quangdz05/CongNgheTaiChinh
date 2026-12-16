# Triển khai UI/UX FraudShield — Đợt 1–2

## Thiết kế kỹ thuật

- Chỉ triển khai nền/khung và Tổng quan/Giao dịch/modal theo mục 8 thiết kế; áp dụng quyết định BA D-01, D-02. D-03 thuộc Đợt 3.
- `App.tsx`: whitelist hash route, chuẩn hoá query bằng URLSearchParams và replaceState; hashchange cập nhật đồng thời trang/search/decision/page. Search debounce replace URL, filter/pagination tạo history entry. Khi modal gửi dữ liệu, hoãn route đến khi hoàn tất. Request cũ bị abort khi route đổi; recent lấy trang đầu không lọc, tối đa 5 dòng (repository đã xác minh OrderByDescending Timestamp, ThenBy Id).
- `common.tsx`: giữ chữ ký Badge/Empty, thêm DecisionBadge/decisionLabel, RefreshButton, Modal, ConfirmDialog. Modal quản lý Esc/backdrop, focus trap/restore, inert nền và scroll lock; busy chặn đóng. Form giữ nguyên submission ref theo body và payload.
- Tách bảng hiển thị và demo dialog vào tính năng transactions; state demo/request vẫn ở App, lỗi tạo demo trong modal. Form chia fieldset, dịch nhãn option (giữ value), thêm format VND và details bảo toàn disclaimer. Detail dùng Modal, giữ snapshot/ngưỡng AI chưa commit của người dùng, chuyển nút alerts ngay dưới tóm tắt.
- CSS thêm token và style tập trung cho khung, badge, focus, modal, responsive; không thêm dependency hay hex trong TSX.

## Danh sách file thay đổi (thực tế: 8 file)

- `Front-end/src/App.tsx` — routing, shell, loading/toast, overview và transaction controls.
- `Front-end/src/styles.css` — token, focus, shell, responsive, modal và bảng.
- `Front-end/src/components/common.tsx` — component chung.
- `Front-end/src/features/transactions/_components/transaction-table.tsx` — bảng tái sử dụng.
- `Front-end/src/features/transactions/_components/demo-dialog.tsx` — modal demo.
- `Front-end/src/features/transactions/_components/transaction-form.tsx` — nhóm form và Modal.
- `Front-end/src/features/transactions/_components/transaction-detail.tsx` — Modal, quyết định và alerts.
- `docs/team/03-implementation.md` — thiết kế và báo cáo.

## Migration / cấu hình mới

Không đổi schema, API contract, package hay cấu hình. Không sửa api.ts.

## Ánh xạ AC → nơi triển khai (file:hàm)

| AC                 | Nơi triển khai                                                             | Trạng thái trong bước này                                                                                                             |
| ------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01.1            | `App.tsx:readRoute`, `routeHash`, `Workspace.applyRoute`, `navigate`       | Whitelist/quyền/hashchange/F5/Back/Forward; chuẩn hoá query; hoãn đổi route khi mutation busy                                         |
| AC-01.2, 01.4–01.5 | `App.tsx:Workspace` sidebar, `styles.css` compact                          | Nhóm menu có nhãn truy cập, aria-current, user tĩnh/logout riêng, title và badge số còn ở compact                                     |
| AC-01.3, 01.6–01.8 | `App.tsx:Workspace`, `descriptions`, `styles.css`                          | Một chip môi trường; breadcrumb Nhóm › Trang; bỏ khối lặp; mô tả riêng; xoá lỗi và abort response cũ khi đổi trang                    |
| AC-02.1–02.3       | `App.tsx:Workspace`, `exportCsv`; `common.tsx:RefreshButton`               | Heading Giao dịch, CSV busy; thẻ thống kê bấm được; refresh loading theo request thật. Riêng refresh Hàng đợi để Đợt 4                |
| AC-02.4–02.5       | `styles.css` focus-visible/toast-stack; `App.tsx:Workspace` toast          | Focus button/a/summary/row/chart; success/error cùng vị trí, nút đóng                                                                 |
| AC-03.1–03.2       | `App.tsx:Workspace` recent/chart; `transaction-table.tsx:TransactionTable` | Query overview trang đầu size=5 không lọc; link xem tất cả; tooltip/title và aria-label cột, màu khớp legend                          |
| AC-04.1            | `demo-dialog.tsx:DemoDialog`; `App.tsx:demo`, effect tải analyst           | Modal demo, giữ mode Hybrid/ownerUserId, chọn Analyst, lỗi/retry; lỗi mutation trong modal                                            |
| AC-04.2–04.3, 04.6 | `App.tsx:Workspace` toolbar/pagination, `navigate`                         | Nhãn quyết định Việt/value gốc, search debounce replace hash, reset focus về search, khoảng bản ghi và chevron, clamp trang vượt tổng |
| AC-04.4–04.5       | `transaction-table.tsx:TransactionTable`; `styles.css` score               | Row aria-label/Enter/Space; nút cuối stopPropagation; giữ nhánh RiskSignals/LegacyScore; thanh điểm dùng token                        |
| AC-05.1–05.2       | `common.tsx:Modal`, `ConfirmDialog`; ba modal transactions                 | Esc/backdrop, trap/restore focus, inert nền, scroll lock và busy guard; ConfirmDialog có sẵn cho Đợt 3                                |
| AC-05.3            | `transaction-form.tsx:TransactionForm`                                     | Fieldset, format VND, value merchant giữ nguyên, Huỷ, details bảo toàn disclaimer; request và submission ref theo body giữ nguyên     |
| AC-05.4            | `transaction-detail.tsx:Detail`                                            | Primary mở alerts dưới summary, search=id qua hash; đặc trưng/details và snapshot/ngưỡng AI của người dùng giữ nguyên                 |

Các trạng thái trên là kết quả triển khai/đọc code; tương tác trình duyệt vẫn cần Tester nghiệm thu.

## Unit test đã thêm

Không thêm framework hoặc test file. Đã chạy kiểm tra hàm routing trực tiếp từ mã TypeScript được transpile trong bộ nhớ bằng TypeScript hiện có + Node assert/vm: **26 ca đạt**, gồm whitelist bảy trang, quyền audit, query lọc/page sai, bỏ query ngoài hỗ trợ, URL encoding và decode lỗi. Đây không phải kiểm thử tương tác React/DOM. Bàn giao kịch bản tương tác cho Tester.

## Kết quả build/lint/test

- Điều phối đã chạy `npm run build` đầy đủ: XANH (19/11/2026).

- `npm --prefix Front-end run build`: đã chạy trong PowerShell, thử lại qua cmd và PTY. **Chưa xanh toàn bộ**: bước `tsc -b` qua; Vite dừng lúc nạp `vite.config.ts`, esbuild không tạo được child process (`Error: spawn EPERM`, `ensureServiceIsRunning`). Không sửa config/package/node_modules để né lỗi môi trường.
- `node Front-end/node_modules/typescript/bin/tsc -b Front-end --force`: **PASS**, exit 0, không lỗi/warning TypeScript.
- Kiểm tra routing trong bộ nhớ qua `node -`: **PASS 26 ca**. Không mở server, không gọi API, không ghi DB.
- `npx --prefix Front-end prettier --check` với đúng 8 file trong danh sách: lần đầu báo 7 file code cần format; đã chạy `--write` chỉ các file này. **Check cuối PASS (exit 0): All matched files use Prettier code style!**
- `git diff --check` trên các file tracked đã sửa: không có lỗi whitespace (Git có thông báo LF/CRLF theo cấu hình repo). Kiểm tra TSX không có mã màu hex.
- Không chạy backend/Python/integration/regression/train/start script. Không có framework test frontend sẵn có được bổ sung.

## Hướng dẫn chạy & kiểm thử thủ công cho Tester

Trên môi trường do điều phối cung cấp: kiểm tra bảy route/F5/Back/Forward, hash sai và Analyst audit; search debounce/filter/page/reset; recent độc lập; keyboard row Enter/Space; CSV; demo tải analyst/lỗi/retry; modal Tab/Shift+Tab/Esc/backdrop/restore/scroll/busy; form retry cùng body giữ ID, đổi body đổi ID; detail → alerts search=id. Kiểm tra viewport 375/768/1280, zoom và reduced motion. Không chạy server hoặc ghi DB trong bước này.

## Hạn chế / nợ kỹ thuật / vấn đề với đặc tả (lịch sử Đợt 1–2)

- Đợt 3–4 chưa làm: Luật/AI, network chip/audit filter và refresh/pagination queue. AlertInspector ngoài phạm vi theo D-02.
- Giữ nguyên mọi sửa đổi có sẵn của người dùng, đặc biệt snapshot AI trong Detail; không sửa các file ngoài danh sách được giao.
- Chưa có xác minh tương tác trên trình duyệt; chưa đo tương phản thực tế hoặc kiểm chứng focus/scroll ở ba viewport. Strict compile và kiểm tra route không thay thế kiểm thử accessibility/responsive.
- Bị chặn xác minh Vite bundle bởi `spawn EPERM`; điều phối cần chạy lại `npm --prefix Front-end run build` trên môi trường cho phép esbuild tạo tiến trình. Không báo toàn bộ build đã xanh.
- `api.ts`, `rules-form.tsx`, `ai-panel.tsx`, `ai-workspace.tsx` và các thay đổi ngoài phạm vi đã có từ người dùng được giữ nguyên; bước này không ghi các file đó. Trong Detail giữ raw AI score, snapshot ngưỡng, phiên bản và phương pháp của diff hiện có.

## Lịch sử sửa lỗi

### Sửa BUG-03/04/05 · Codex

Ngày 19/11/2026, chỉ sửa `Front-end/src/styles.css` và thêm lịch sử vào tài liệu này.

- BUG-03 — bỏ `h1:focus-visible` khỏi nhóm focus ring; đặt `outline: none` cho `h1[tabindex="-1"]:focus` và `:focus-visible`, bỏ outline-offset. Đã rà CSS: không còn rule khác thêm outline/box-shadow cho H1 nhận focus khi đổi trang; giữ ring button/a/summary/tr[tabindex]/.chart-column.
- BUG-04 — layout viewport mobile mở rộng theo nội dung bảng. Bằng chứng đo của điều phối tại 375px: `#/transactions` và `#/alerts` có `documentElement.scrollWidth = 687`, `visualViewport.width = 375`; `#/rules` đúng 375. Điều phối thử `contain: paint` trên `.table-scroll` thì scrollWidth về 375; `contain: inline-size` và `max-width: 100%` không sửa được. Áp dụng `contain: paint`, giữ overflow auto và cuộn ngang bên trong bảng; ring hàng giữ `outline-offset: -3px`. Không thêm overflow-x hidden lên html/body.
- BUG-05 — `.top-nav-scroll` là phần tử cuộn ngang. Trong media query tablet 769–1150px, ẩn scrollbar bằng `scrollbar-width: none` và `::-webkit-scrollbar { display: none; }`; thêm mask linear-gradient mép phải 32px cùng tiền tố WebKit. Giữ overflow-x auto; không áp mask/ẩn scrollbar này cho desktop >1150px hoặc ngăn mobile ≤768px.
- Từ thư mục `Front-end`: `npx --prefix Front-end tsc -b` — **PASS, exit 0**; `npx prettier --check src/styles.css` — **PASS, exit 0**, đúng định dạng.
- Không mở trình duyệt/Computer Use, không chạy server; điều phối sẽ kiểm tra giao diện, cuộn và focus trên trình duyệt. Không commit/push/xoá file.

### Sửa BUG-01, BUG-02 · Người thực hiện: Codex

Ngày 19/11/2026, tiếp nối Đợt 1–4; chỉ sửa hai file frontend dưới đây và tài liệu này.

- BUG-01 — `Front-end/src/styles.css`: thêm `outline: none` cho `h1[tabindex="-1"]:focus` và `:focus-visible` sau rule focus chung. Giữ hành vi focus H1, không đổi viền focus của button/a/summary/hàng bảng.
- BUG-02 — `Front-end/src/features/ai/_components/ai-workspace.tsx:HybridModelSelector`: tách `loading` của GET khỏi trạng thái dữ liệu và `busy` của POST; xoá lỗi trước tải, kết thúc loading trong `finally`. Khi chưa có dữ liệu, chỉ hiện “Đang tải mô hình…” trong lúc request pending; sau lỗi hiện thông báo và RefreshButton “Thử lại”, không phụ thuộc canManage. Nút retry/refresh có loading và disabled; khoá chọn/áp dụng khi GET đang chạy. Refresh lỗi giữ dữ liệu và lựa chọn cũ. Giữ ConfirmDialog, quyền POST và nội dung giải thích.
- `npx --prefix Front-end tsc -b` chạy từ thư mục `Front-end`: **PASS, exit 0**.
- Từ repo root: `npx --prefix Front-end prettier --check Front-end/src/styles.css Front-end/src/features/ai/_components/ai-workspace.tsx`: **PASS, exit 0**, cả hai file đúng định dạng.
- Kiểm tra hồi quy bằng `node -`, trích component thật qua AST TypeScript và transpile trong bộ nhớ với mock hooks/API: **PASS** cho initial pending/success, lỗi ban đầu, retry pending/lỗi tiếp/thành công ở Admin và Analyst; refresh lỗi giữ dữ liệu/lựa chọn. Kiểm tra selector CSS hẹp và rule focus control còn nguyên: **PASS**. Không thêm file test/dependency, không gọi mạng hay ghi DB.
- Chưa kiểm thử React/DOM trên trình duyệt: Tester cần xác minh H1 vẫn là activeElement nhưng không có viền sau đổi bảy trang, control vẫn có viền; retry disabled/spinner theo GET thực tế. Không chạy build Vite trong lượt sửa này; không commit/push/xoá file.

## Lịch sử thực hiện

- Đợt 1–2 · Người thực hiện: Codex — ghi thiết kế trước khi code, ngày 19/11/2026.

- Đã triển khai 7 file frontend và cập nhật tài liệu này; không commit/push, không tạo branch, không xoá file. Giữ nguyên phạm vi Đợt 1–2.

## Đợt 3–4 · Thiết kế kỹ thuật (trước khi code)

- Đợt 3–4 · Người thực hiện: Codex — 19/11/2026.
- rules-form.tsx: so draft với baseline đã lưu; Hoàn tác local xoá lỗi. Chụp draft trước ConfirmDialog, xác nhận mới savePolicy; thành công dùng response làm baseline, lỗi giữ draft. Gom notice/helper theo D-03, ngưỡng ngoài details; badge trung tính, sticky actions, native checkbox toggle bằng CSS.
- ai-panel.tsx: native mặc định; native/datasets/real có roving tabindex, ARIA, ArrowLeft/Right vòng, Home/End, focus/scroll tab. Nhãn metrics chuẩn và DecisionBadge, giữ snapshot/API.
- ai-workspace.tsx: chụp datasetId/tên/phiên bản trước xác nhận áp dụng Hybrid; giữ canManage/predicate/payload, lỗi giữ lựa chọn; RefreshButton, class thay inline margin. Disclaimer giữ nguyên.
- App.tsx: chip link hash/search encode, audit lọc client action/actor trim không phân biệt hoa thường, details giữ text, thời gian vi-VN/fallback. Giữ refresh Network/Audit; Queue đăng ký handle reload/loading cho heading, không tăng revision đồng thời.
- alert-queue.tsx: chỉ nối refresh và loading GET, bỏ nút nội bộ, phân trang khoảng/tổng/chevron, toolbar responsive; giữ filter/page/generation/abort/polling 10s. Không sửa AlertInspector/timeline/workflow/command.
- styles.css dùng token hiện có. Không cần sửa common.tsx/DTO/API/backend/package/schema. Kiểm tra TypeScript, Vite nếu cho phép, Prettier, diff disclaimer/payload/Inspector; không mở server hoặc ghi DB.

## Đợt 3–4 · Kết quả triển khai

### File đã sửa và ánh xạ AC

| AC                 | File / nơi triển khai                                                                                     | Kết quả                                                                                                                                                               |
| ------------------ | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-06.1–06.6       | `Front-end/src/features/rules/_components/rules-form.tsx:Rules`, `styles.css`                             | Details theo D-03, ngưỡng ngoài; badge trung tính; baseline/draft, Hoàn tác, ConfirmDialog, lỗi giữ draft; sticky và checkbox toggle                                  |
| AC-07.1–07.3       | `Front-end/src/features/ai/_components/ai-panel.tsx:AiPanel`                                              | Mặc định VND; VND → cá nhân → ULB; tablist/tab/tabpanel, roving tabindex, ←/→ vòng, Home/End, focus và scroll; nhãn metrics chuẩn, DecisionBadge                      |
| AC-07.3–07.4       | `Front-end/src/features/ai/_components/ai-workspace.tsx:HybridModelSelector, Metrics`, `styles.css`       | ConfirmDialog chụp lựa chọn, POST chỉ sau xác nhận; lỗi giữ lựa chọn; RefreshButton; class thay marginBottom; PR AUC (AP), thiếu metric hiện —; giải thích giữ nguyên |
| AC-08.1            | `Front-end/src/App.tsx:Workspace`, `styles.css`                                                           | Chip user thành link search đã encode, reset decision/page qua route; giải thích mạng giữ trong details                                                               |
| AC-08.2            | `Front-end/src/App.tsx:Workspace`, `styles.css`                                                           | Lọc client action/actor trim không phân biệt hoa thường; giữ filter khi refresh; details nguyên text, wrap; vi-VN và fallback —; Empty phân biệt không khớp           |
| AC-02.2 (Đợt 4)    | `Front-end/src/App.tsx:Workspace`, `Front-end/src/features/alerts/_components/alert-queue.tsx:AlertQueue` | Heading Network/Audit tái sử dụng RefreshButton; heading Queue gọi handle reload, loading theo GET thật; bỏ Tải lại nội bộ                                            |
| UI Queue theo D-02 | `alert-queue.tsx:AlertQueue`, `styles.css`                                                                | Khoảng/tổng/trang + chevron, disabled khi chưa có trang mới/đang tải; toolbar wrap; giữ filter/page, polling 10 giây và generation/abort                              |

Tổng cộng 7 file: 6 file frontend trong bảng và tài liệu này. Không sửa `common.tsx`, `shared/services/api.ts` hoặc file ngoài danh sách. Không thêm package, API contract, migration hay test framework. Giữ mọi thay đổi có sẵn của người dùng. Đã đối chiếu bằng Python: phần từ `function AlertInspector(` đến hết file bằng nguyên văn HEAD (sau chuẩn hoá newline); không sửa inspector, timeline hoặc command.

### Build / định dạng thực tế

- `npx --prefix Front-end tsc -b` từ repo root: **FAIL TS5083**, vì TypeScript tìm tsconfig ở thư mục hiện hành. Đã chạy đúng câu lệnh này từ thư mục `Front-end`: **PASS, exit 0**. Đồng thời `npx --prefix Front-end tsc -b Front-end` từ root: **PASS, exit 0**.
- `npm --prefix Front-end run build`: **tsc PASS**, Vite **FAIL spawn EPERM** tại esbuild khi load vite.config.ts. Không thay config/package để né sandbox; điều phối cần chạy build đầy đủ cho Đợt 3–4.
- `npx --prefix Front-end prettier --check` trên 7 file sửa: lần đầu cảnh báo ai-workspace và alert-queue. Đã format lại ai-workspace. Check 6 file còn lại (App, styles, rules, hai file AI, tài liệu): **PASS**.
- Check toàn file `alert-queue.tsx` và thử CLI range: **FAIL** do định dạng sẵn có bên trong AlertInspector. Giữ nguyên phần này theo D-02. Đã kiểm tra riêng prefix UI trước AlertInspector bằng `prettier.check(prefix, { filepath })` qua Node API của Prettier đang cài: **PASS**. Không báo toàn bộ Prettier xanh.
- `git diff --check` các file code đã sửa: **PASS**, chỉ có thông báo LF/CRLF của Git. Tìm hex mới trong TSX và marginBottom tại các file Đợt 3–4: không có.
- Thử kiểm chứng Inspector bằng Node gọi git bị sandbox chặn `spawnSync git EPERM`; đối chiếu Python đã chạy thành công như trên.
- Không chạy server, backend/Python tests, integration/regression/train; không gọi API hoặc ghi DB. Không commit/push/branch/xoá file.

### Chưa xác minh và bàn giao Tester

Code đã triển khai toàn bộ AC trong bảng; chưa kiểm thử tương tác React trên trình duyệt vì không chạy server trong bước này. Không thêm unit test cho thay đổi UI thuần; compile và đối chiếu code không thay thế kiểm thử hành vi.

Tester cần kiểm tra Admin/Analyst; luật sạch/dirty/đổi rồi trả về gốc/Hoàn tác; LegacyScore vẫn không lưu; native validation trước confirm; Huỷ/Esc/backdrop không POST; double click một xác nhận một request; lỗi giữ draft/lựa chọn, retry thành công cập nhật baseline. Kiểm tra focus trap/restore/busy của hai ConfirmDialog; tab AI ←/→/Home/End và Tab vào panel; đối chiếu disclaimer từng nhánh và snapshot AI. Kiểm tra chip user có ký tự đặc biệt → đúng search; audit lọc action/actor và refresh giữ lọc; queue heading spinner theo request/lỗi, filter/page không reset, polling 10s, phân trang 0/1/nhiều trang. Kiểm tra 375/768/1280px, sticky không che focus, toggle Space và toolbar xuống dòng.

Không có nhu cầu sửa file ngoài danh sách. Còn giới hạn môi trường: Vite EPERM, Prettier toàn alert-queue còn cảnh báo ở Inspector ngoài phạm vi. Các hạn chế Đợt 1–2 phía trên là lịch sử, phần Luật/AI/Network/Audit/Queue chưa làm ở đó nay đã được triển khai.

## US-09 · Thiết kế kỹ thuật (trước khi code)

- US-09 · Người thực hiện: Codex — 19/11/2026.
- Sửa màu biểu đồ theo review · Codex
- Chuẩn thực hiện: mục 9 của `02-design.md`, US-09/BR-07/BR-08/AC-09.1–09.6 trong mục 14 của `01-requirements.md`.
- `Front-end/src/styles.css`: cập nhật hệ `--c-*` hiện hữu; bổ sung sáu họ màu và alias theo 9.2; radius, shadow, spacing theo 9.3; motion/focus theo 9.4. Chuyển màu hex ngoài root sang token phù hợp ngữ nghĩa, rà cascade đợt trước. Nền trang/sidebar/primary gradient, thẻ pastel theo tone, đồng bộ thành phần theo 9.5.
- `Front-end/src/App.tsx`: chỉ đổi `className="stat-card"` thành `className={"stat-card " + x.tone}` theo 9.6. Giữ phần tử, nội dung, ARIA, logic và payload.
- Hover nâng nút/thẻ khả dụng chỉ trong fine pointer có hover; active trở về 0; hàng giao dịch có tabindex đổi nền, bảng tĩnh không thêm affordance. Keyframes vào cho modal/overlay/toast, trạng thái nền luôn hiện. Reduced-motion cuối file tắt animation/transition và hover transform, giữ checked toggle.
- Giữ breakpoint/grid, spacing 24/16px desktop/mobile, vùng cuộn bảng/tab và focus rõ. Không thêm thư viện/font hoặc đổi backend/API/schema/migration; không chạy server/DB. Giữ nguyên thay đổi có sẵn.
- Xác minh dự kiến: TypeScript, Vite build (ghi kết quả thật nếu EPERM), Prettier chỉ ba file sửa, kiểm tra CSS qua AST và đối chiếu TSX chỉ className. Không thêm unit test cho visual thuần. Responsive/keyboard/computed styles bàn giao Tester nếu không có trình duyệt chạy ứng dụng.

## US-09 · Kết quả triển khai

### File và className đã thay đổi

Chỉ ghi ba file trong lượt US-09, giữ các thay đổi chưa commit của người dùng/US-01–08:

- `Front-end/src/styles.css`: cập nhật một `:root` hiện hữu với sáu họ teal/indigo/sky/amber/rose/mint, alias quyết định/môi trường/chart/toast; radius/shadow/spacing/motion/focus theo 9.2–9.4. Chuyển toàn bộ màu hex ngoài root và màu `white` sang token. Đồng bộ gradient, thẻ, panel, nút, bảng, tab, toggle, chip, input, modal, toast, empty/error/details theo 9.5. Viền control vẫn đậm, viền panel dùng border-soft. Giữ grid/breakpoint, thêm spacing mobile và vùng bấm 44px. Không thêm font hoặc dependency.
- `Front-end/src/App.tsx`: thay đổi TSX duy nhất là `className="stat-card"` → `className={"stat-card " + x.tone}` trong overview. Bốn class được thêm theo dữ liệu hiện có: `blue`, `green`, `amber`, `red`; `stat-icon` giữ nguyên. Không thay chữ, ARIA, cấu trúc, logic/payload. Đã đối chiếu nội dung với bản đọc đầu lượt (bao gồm sửa đổi chưa commit): bằng nhau sau đúng phép thay className này.
- `docs/team/03-implementation.md`: thiết kế trước code, lịch sử người thực hiện, kết quả và bàn giao US-09.

### Ánh xạ AC

| AC      | Nơi triển khai / bằng chứng                                                                                                                                                                                                                                                   | Trạng thái                                                                                    |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| AC-09.1 | `styles.css :root`: sáu họ màu, alias cũ; không màu hex mới trong TSX. Chữ -700/pastel, primary/sidebar gradient, text/muted/control/focus đã kiểm tra bằng tính độ chói sRGB từ token.                                                                                       | Code và kiểm tra tĩnh đạt; cần QA trình duyệt theo BR-08.                                     |
| AC-09.2 | Token radius 10/16/20px và pill; shadow nhiều lớp, space 4–32px; page gradient, panel/thẻ border-soft, padding 24/16px.                                                                                                                                                       | Đã triển khai; ảnh/computed styles chưa kiểm tra.                                             |
| AC-09.3 | Nút/thẻ nâng -2px chỉ fine pointer có hover; disabled/aria-busy không nâng; active 150ms, hover 220ms. Menu/hàng đổi nền 150ms; chỉ hàng có tabindex có affordance. Keyframes overlay/modal/toast; reduced-motion cuối file tắt motion toàn bộ, không reset transform toggle. | AST CSS đạt; cần kiểm thử pointer/keyboard và OS reduce.                                      |
| AC-09.4 | App gắn tone vào thẻ; CSS gradient indigo/mint/amber/rose + icon; chart/legend alias; sidebar gradient và nav active bo tròn.                                                                                                                                                 | Đã triển khai; series có nét phân cách surface vì tương phản trực tiếp hai series chỉ 1,59:1. |
| AC-09.5 | Badge quyết định/ready và metadata, chip, tabs, toggle, input/search/invalid, modal/confirm/toast, empty/error/details theo 9.5; giữ nguyên semantics và hành vi TSX.                                                                                                         | Đã triển khai; cần nghiệm thu các trạng thái trên trình duyệt.                                |
| AC-09.6 | Giữ breakpoint 1/2/4 thẻ và sidebar compact; nút/actions/chip wrap, table/tab cuộn riêng, modal/toast co theo viewport. TypeScript xanh.                                                                                                                                      | Chưa nghiệm thu viewport/zoom; Vite bị EPERM nên chưa đạt build đầy đủ.                       |

### Kiểm tra thực tế

- `npx --prefix Front-end tsc -b` chạy với working directory `Front-end`: **PASS, exit 0**. Chạy từ root không tự chọn tsconfig của Front-end, như ghi nhận ở đợt trước.
- `npm --prefix Front-end run build` từ root: bước **tsc PASS**, bước **Vite FAIL, exit 1**: `Error: spawn EPERM` tại esbuild `ensureServiceIsRunning` khi load `Front-end/vite.config.ts`. Điều phối cần chạy lại build đầy đủ ngoài sandbox; không sửa config/package để né lỗi.
- `npx --prefix Front-end prettier --write Front-end/src/styles.css Front-end/src/App.tsx docs/team/03-implementation.md`: chỉ format ba file trong phạm vi. **Check cuối PASS, exit 0:** `npx --prefix Front-end prettier --check Front-end/src/styles.css Front-end/src/App.tsx docs/team/03-implementation.md` — cả ba file đúng định dạng.
- Kiểm tra bằng Node + PostCSS hiện có, không tạo test file/package: **PASS** cú pháp CSS, mọi biến được khai báo, chỉ một root, không hex/white/RGB ngoài root, không transition all, opacity 0 chỉ trong keyframes, hover nâng chỉ trong media fine pointer, reduced-motion duy nhất cuối file, giữ translateX(16px) checked toggle; bảng tĩnh không có rule `tbody tr:hover`.
- Kiểm tra độ chói sRGB từ token bằng Node: **PASS** chữ -700 trên -50/-100 của cả sáu họ ≥4,5:1; text/muted trên surface/page/page-end/indigo-100 ≥4,5:1; lấy mẫu 101 vị trí gradient: primary chữ trắng tối thiểu **5,04:1**, sidebar chữ sidebar-text tối thiểu **7,55:1**; nav/control/focus đạt ngưỡng kiểm tra. Hai series trực tiếp **1,59:1**, vì vậy có separator surface với tương phản **4,47:1** và **7,09:1**. Đây là tính toán token, chưa phải đo pixel/computed styles thực tế; disabled giữ opacity hiện có.
- Không thêm unit test cho visual thuần. Không chạy server, backend/AI tests, integration/regression/train, không gọi API/ghi DB, không commit/push/branch/xoá file. Không sửa file ngoài ba file được giao.

- `git diff --check -- Front-end/src/styles.css Front-end/src/App.tsx`: **PASS**, chỉ thông báo chuẩn hoá LF/CRLF của Git.

### Bàn giao Tester / phần chưa xác minh

Kiểm tra 375/768/1280px và zoom 200%: không tràn ngang toàn trang, chỉ table/tab cuộn riêng; nhãn dài wrap; 1/2/4 thẻ; focus không bị cắt, sidebar compact và chip đọc được. Chụp Tổng quan/form/modal và đo computed styles/tương phản thực tế, cả primary gradient, chart separator, sidebar/menu/focus. Kiểm tra hover/active bằng chuột, disabled/busy, Tab/Shift+Tab, modal/confirm Esc/trap/restore, toast success/error. Bật reduced-motion: modal/toast luôn hiện đủ, spinner tĩnh, không hover translate, toggle checked giữ vị trí. Luật/AI/form cần kiểm tra default/hover/focus/invalid/disabled; giữ ALLOW/REVIEW/BLOCK và mọi disclaimer. Không kết luận toàn bộ AC đã nghiệm thu khi chưa có kiểm tra trình duyệt và Vite build xanh.

## US-10..14 · Thiết kế kỹ thuật (trước khi code)

US-10..14 · Người thực hiện: Codex — 19/11/2026.

Áp dụng mục 10 của `02-design.md`, mục 15 và BR-07/08/09 của `01-requirements.md`; giữ đa sắc/motion US-09 và các thay đổi chưa commit. Thứ tự triển khai theo 10.5:

1. `styles.css`: thêm blue-50/100/600/700/800, đổi alias thương hiệu/primary/focus và đăng nhập sang blue; primary đặc, hover blue-700. Giữ mint/amber/rose theo quyết định, chart và chip sky. Topbar trắng đặc giúp tương phản ổn định khi cuộn.
2. `App.tsx` và `styles.css`: thay sidebar bằng topbar hai hàng, một DOM nav có nhóm/quyền/badge; user tĩnh và logout riêng. Breadcrumb trên H1. Mobile dùng disclosure, Esc trả focus Menu, chọn mục focus H1, resize không bỏ focus vào phần ẩn. Gỡ CSS sidebar/offset/compact và scope nav; content 1440px, tablet cuộn riêng, mobile ngăn thả, reduced-motion cuối file. Đo chiều cao topbar bằng ResizeObserver phục vụ scroll-margin focus khi chip/user wrap, không theo dõi scroll.
3. N1 trong `App.tsx`: total/allow/review/openAlerts, tone indigo/mint/amber/sky; link BLOCK lịch sử dưới latency và disclaimer luôn hiện.
4. N3 trong `App.tsx`: public fetch /health, checking/connected/disconnected; chỉ HTTP 200 + healthy được connected. Abort khi đổi trang/refresh, guard response cũ, không polling. Nút Làm mới chờ cả health. Không hiển thị featureSchemaVersion tùy chọn.
5. N4: truyền mode theo Ready và aiStatus; form giữ useState(mode), chỉ cập nhật note theo AI, không reset lựa chọn. Giữ nguyên request, submission ref, retry và callback.
6. Compile TypeScript, thử Vite build, format/check Prettier các file sửa và kiểm tĩnh CSS/AC. Không chạy server/DB; tương tác/ảnh/computed style bàn giao Tester nếu không có ứng dụng đang chạy.

Không thêm package/API/schema/migration; không cần sửa shared/services/api.ts hoặc login-form.tsx nếu CSS đủ đồng bộ.

## US-10..14 · Kết quả triển khai

US-10..14 · Người thực hiện: Codex — 19/11/2026.

### File và className

- `Front-end/src/styles.css`: blue-50/100/600/700/800; brand/primary/hover/ring blue, primary đặc ở cả selector gốc và override. Bỏ selector sidebar, nav/header toàn cục và offset main tại mọi breakpoint; giữ alias sidebar chỉ cho nền tối đăng nhập. Topbar trắng sticky, content 1440px/24px/16px, menu cuộn riêng và ngăn ≤768px, grid 4/2/1. Giữ đa sắc, chart, decision, bo/bóng/motion, reduced-motion cuối file. Focus H1 có outline blue; shadow lớn bỏ sắc teal cũ.
- `Front-end/src/App.tsx`: `.app-topbar`, `.topbar-identity`, `.topbar-utilities`, `.topbar-account`, `.topbar-user`, `.top-nav-scroll.is-open`, `.top-nav`, `.top-nav-group`, `.top-nav-link.active`, `.nav-badge`, `.menu-toggle`; giữ brand/avatar/environment/user-info/logout và breadcrumb riêng trên H1. ResizeObserver đo chiều cao topbar vào biến cục bộ `--topbar-height` để scroll-margin theo chiều cao chip/user thực; không có scroll listener. MatchMedia chỉ xử lý chuyển breakpoint và focus, cleanup đầy đủ.
- `App.tsx` overview: tone `.blue/.green/.amber/.sky`; REVIEW lấy `stats.review`, mở bộ lọc REVIEW; `.legacy-block-link` và `.legacy-block-note` dưới latency; `.api-health.is-checking/.is-connected/.is-disconnected` có live status và chấm trang trí. Health public độc lập dashboard/AI, AbortController theo page/revision, không polling; loading nút Làm mới bao gồm health.
- `Front-end/src/features/transactions/_components/transaction-form.tsx`: thêm prop `aiStatus`, nhãn select theo 10.4, `.analysis-mode-note`/ID và aria-describedby điều kiện; giữ `useState(mode)`. App truyền Hybrid chỉ khi Ready; note thay đổi theo AI nhưng không reset lựa chọn.
- `docs/team/03-implementation.md`: thiết kế trước code, lịch sử, ánh xạ và kết quả thật trong lượt này.

Tổng cộng **4 file** được sửa trong lượt US-10..14. `login-form.tsx` không cần sửa vì CSS đã đồng bộ logo/nút/link/login-story. Không sửa shared/services/api.ts, backend/AI/package hoặc các file tính năng khác. Giữ thay đổi chưa commit của người dùng; không commit/push/branch/xóa file. Không thêm migration/cấu hình/dependency/API contract.

### Ánh xạ AC → triển khai

| AC      | File / nơi triển khai                                     | Kết quả                                                                                                         |
| ------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| AC-10.1 | App: overview `.stats-grid`                               | total/allow/review/openAlerts đúng thứ tự; đích transactions/ALLOW/REVIEW/alerts                                |
| AC-10.2 | App: system-panel `.legacy-block-link/.legacy-block-note` | Link BLOCK lịch sử, kể cả 0; pending/lỗi dùng —; disclaimer hiện ngay, giữ giải thích hiện có                   |
| AC-10.3 | App + CSS: stat-card/stat-icon `.blue/.green/.amber/.sky` | Indigo/mint/amber/sky; bỏ Ban/tone red khỏi mảng chính                                                          |
| AC-11.1 | App: health effect `[page, revision]`, `.api-health`      | Pending/200+healthy/lỗi hoặc JSON/status sai; abort/guard response cũ, gọi lại khi Làm mới, không token/polling |
| AC-11.2 | App: system-panel                                         | Chủ ý bỏ field schema tùy chọn theo 10.3                                                                        |
| AC-12.1 | App: TransactionForm props; form: useState(mode)/note     | Ready→Hybrid, còn lại→RulesOnly; copy đúng 10.4 và aria-describedby                                             |
| AC-12.2 | Form: analysisMode/onChange                               | Không effect reset, Hybrid vẫn chọn được; request/submission/retry/busy/callback giữ nguyên                     |
| AC-13.1 | App: header `.app-topbar`                                 | Logo, nhóm menu theo quyền, một chip, user tĩnh, logout riêng                                                   |
| AC-13.2 | App: nav/breadcrumb/applyRoute                            | Giữ hash routing/quyền/aria-current/badge đầy đủ số cho AT; chọn mục đóng ngăn và focus H1; breadcrumb trên H1  |
| AC-13.3 | CSS: `.top-nav-link` thường/hover/active/focus            | Pill blue-100/800, hover blue-50/700, ring blue; không vạch dọc                                                 |
| AC-13.4 | App: menu state/Escape/matchMedia; CSS: ≤768px            | Một DOM nav; đóng không nhận Tab; Esc về Menu; chọn mục về H1; resize xử lý focus đang trong nav/nút bị ẩn      |
| AC-13.5 | CSS: main/content, scroll-margin                          | margin-left 0, max-width 1440px căn giữa; padding 24/16; scroll-margin theo topbar                              |
| AC-14.1 | CSS: :root, `.button.primary/.primary`                    | Blue-600 đặc, hover blue-700; tương phản token trắng 5,17/6,70:1                                                |
| AC-14.2 | CSS: app-topbar/brand/focus                               | Nền trắng đặc để tương phản ổn định; shadow-sm, z-index 20 dưới overlay chứa modal (50); toast 100              |
| AC-14.3 | CSS: token/decision/chart/thẻ/API/chip                    | Giữ ngữ nghĩa BR-07, đa sắc và motion US-09; selector render không dùng teal; các cặp token đã kiểm ≥4,5:1      |
| AC-14.4 | CSS: login-story/brand/login-lock/primary/helper          | Đăng nhập đồng bộ blue qua CSS, giữ validation/loading/nội dung; focus trắng trên story tối                     |

Bảng trên ghi **triển khai code**, chưa thay thế nghiệm thu trình duyệt.

### Build / định dạng / kiểm tra thực tế

- `npx --prefix Front-end tsc -b`, working directory `Front-end`: **PASS, exit 0**. Dùng working directory này để TypeScript tìm đúng tsconfig như các đợt trước.
- `npm --prefix Front-end run build` từ root: **tsc PASS**, **Vite FAIL, exit 1 — spawn EPERM** tại esbuild `ensureServiceIsRunning` khi load vite.config.ts. Điều phối cần build lại ngoài sandbox; không sửa config/package để né lỗi.
- Kiểm tra trong bộ nhớ bằng Node + TypeScript AST/transpile + VM, không thêm test file/package: **PASS 10 trường hợp health**: 200/healthy, 201, 503, status không healthy, JSON null, JSON hỏng, mạng lỗi, abort trước response thành công, abort trước reject, trang khác không gọi fetch. Kiểm URL/options chỉ có signal (không token), cleanup abort và response sau cleanup không ghi state.
- Kiểm tĩnh form: **PASS** useState(mode), không useEffect reset, App mặc định theo Ready. Request/submission ref/retry không được sửa trong lượt này.
- Node + PostCSS: **PASS** parse CSS, biến tham chiếu có khai báo, không transition all, không selector sidebar/nav button/header toàn cục, không teal ngoài token tương thích, reduced-motion cuối file.
- Tính tương phản sRGB từ token: **PASS** white/primary 5,17; white/hover 6,70; blue-700/50 6,16; blue-800/100 7,15; mint-700/50 5,21; rose-700/50 5,72; amber-700/50 6,84; sky-700/100 5,17; chữ login trên hai đầu gradient 8,01/6,16:1. Đây là kiểm token, chưa phải pixel/computed styles.
- `git diff --check -- Front-end/src/App.tsx Front-end/src/styles.css Front-end/src/features/transactions/_components/transaction-form.tsx`: **PASS**, chỉ thông báo chuẩn hóa LF/CRLF.

- `npx --prefix Front-end prettier --write` rồi `--check` trên App.tsx, styles.css, transaction-form.tsx và tài liệu này: **PASS, exit 0**, “All matched files use Prettier code style!”.

### Bàn giao Tester / chưa xác minh

Không chạy server, API thật, ghi DB, backend/AI tests, integration/regression/start/train. Chưa có ảnh hoặc kiểm tương tác trình duyệt/AT và computed styles thực tế. Cần điều phối build Vite và Tester kiểm checklist 10.6: 375/520/768/769/850/1150/1151/1280px, zoom 200%, chip/tên dài và màn hình thấp, nav cuộn/focus, Esc/chọn lại trang hiện tại/resize, F5/Back/Forward/quyền Analyst, badge 0/12/>99, health chuyển trạng thái/rời trang khi đang chờ, mode mỗi lần mở và AI đổi lúc đang nhập, retry/idempotency, reduced-motion và disclaimer. Không kết luận toàn bộ AC đã nghiệm thu khi chưa hoàn thành các bước này.
