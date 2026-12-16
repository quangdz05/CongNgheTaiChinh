# Báo cáo kiểm thử UI/UX FraudShield — Đợt 1–4

Ngày: 19/11/2026. Người thực hiện: Codex — vai trò Tester.

**Trạng thái mới nhất — Vòng 3:** US-09..US-14 và hồi quy chính: **33 TC — 21 PASS (có giới hạn tĩnh/mock), 0 FAIL, 11 CHƯA KIỂM ĐỦ, 1 N/A**. BUG-03/04/05 **ĐÃ ĐÓNG** theo rà soát code + bằng chứng Điều phối – trình duyệt. TypeScript và 16 cặp tương phản PASS; chưa đủ bằng chứng nghiệm thu toàn bộ AC. Vòng 1–2 bên dưới giữ làm lịch sử; xem mục **Vòng 3 – US-09..US-14** để biết trạng thái hiện tại.

## Vòng 1 — kết quả lịch sử trước khi Dev sửa lỗi

## Tóm tắt (tổng TC / Pass / Fail / Blocked / Chưa chạy)

Thiết kế **60 TC**, bao phủ toàn bộ **37 AC** của US-01..US-08 và D-01..D-03: **38 PASS / 2 FAIL / 20 CHƯA KIỂM ĐƯỢC** (Blocked do môi trường trình duyệt: 20; chưa chạy vì lý do khác: 0). Kết quả chi tiết trong bảng bên dưới; PASS được ghi rõ phạm vi bằng chứng (Node, rà soát tĩnh hoặc trình duyệt của điều phối), không đồng nghĩa đã chạy E2E toàn bộ.

- **CHƯA SẴN SÀNG**: còn BUG-01 (Minor), BUG-02 (Major), cùng các ca tương tác DOM chưa kiểm được.
- TypeScript: PASS. Node: 38 ca route PASS; kiểm tra logic luật/tab/lọc audit PASS; tái hiện BUG-02 thành công bằng mock trong bộ nhớ.
- Prettier: 10 file UI đạt; toàn `alert-queue.tsx` còn cảnh báo định dạng trong `AlertInspector` có sẵn. Không sửa để né cảnh báo.
- Build đầy đủ và một phần kiểm tra trình duyệt: dùng kết quả điều phối cung cấp, không nhận là Tester tự chạy.

## Môi trường & lệnh đã chạy

Windows PowerShell, Node v24.20.0, TypeScript/Prettier có sẵn trong `Front-end/node_modules`. Không có trình duyệt trong sandbox; không chạy Vite/server, API, backend/Python tests, train, integration/regression hoặc lệnh ghi DB. Không thêm framework/dependency, không sửa code sản phẩm, không commit/push/branch/xoá file.

Đã đọc `CLAUDE.md`, `.claude/agents/tester.md`, `docs/ARCHITECTURE_MAP.md`, `docs/team/01-requirements.md`, `02-design.md`, `03-implementation.md` và code trong phạm vi yêu cầu. Theo chỉ định trực tiếp của người giao, đầu ra là `04-test-report.md` (thay đường dẫn mẫu cũ trong tester.md).

### Lệnh và kết quả thực tế

1. Từ thư mục `Front-end`: `npx --prefix Front-end tsc -b` → **PASS, exit 0**, không báo lỗi/warning. Từ root: `npx --prefix Front-end tsc -b Front-end` → **PASS, exit 0**. `--prefix` không thay thư mục tìm tsconfig; vì vậy không dùng bản thiếu đường dẫn project từ root.
2. Từ root, chạy đúng danh sách UI đã sửa:

   ```powershell
   npx --prefix Front-end prettier --check Front-end/src/App.tsx Front-end/src/styles.css Front-end/src/components/common.tsx Front-end/src/features/transactions/_components/transaction-form.tsx Front-end/src/features/transactions/_components/transaction-detail.tsx Front-end/src/features/transactions/_components/transaction-table.tsx Front-end/src/features/transactions/_components/demo-dialog.tsx Front-end/src/features/rules/_components/rules-form.tsx Front-end/src/features/ai/_components/ai-panel.tsx Front-end/src/features/ai/_components/ai-workspace.tsx Front-end/src/features/alerts/_components/alert-queue.tsx
   ```

   **Exit 1**, chỉ cảnh báo `alert-queue.tsx`. Chạy lại cùng danh sách bỏ file queue: **PASS, exit 0**, `All matched files use Prettier code style!`. Kiểm tra Node API `prettier.check(prefix, { filepath, endOfLine: 'lf' })` với prefix trước `function AlertInspector(`, chuẩn hoá CRLF→LF và chỉ một newline cuối: **true**. Suffix Inspector khớp HEAD sau chuẩn hoá newline: cảnh báo thuộc vùng có sẵn ngoài phạm vi D-02. Lần kiểm tra mở rộng bằng wildcard có thêm cảnh báo `risk-findings.tsx`; file này không nằm trong danh sách thay đổi và đối chiếu bằng HEAD nguyên văn, không phải lỗi định dạng mới của đợt UI.
3. `node -`, lấy hàm thực tế bằng AST TypeScript rồi `transpileModule` và `vm`, `node:assert/strict`: **38 ca route PASS**, chạy lại với stdin UTF-8. Bao gồm bảy trang Admin, hash trống/sai/trailing slash/khác hoa thường, Analyst audit, ba decision hợp lệ và XYZ, page âm/0/01/thập phân/chữ/overflow/Infinity/rỗng, 1/2/MAX_SAFE_INTEGER, search rỗng/1000 ký tự/Unicode/`A&B + #?/%=`, roundtrip serialize/parse, escape lỗi `%E0%A4%A`, bỏ query không hỗ trợ, query alerts chỉ giữ search.
4. Node transpile component thật với shim tối thiểu `useState/useRef/useEffect/useCallback` và JSX runtime; không cài thư viện, không DOM/network:
   - Luật: **5 nhóm tình huống PASS** — clean, dirty, Huỷ confirm không gọi savePolicy, Hoàn tác phục hồi baseline, Analyst chỉ xem. Đây là gọi handler thật và render lại với state giả lập; không xác nhận native validation/focus/lifecycle React thật.
   - AI tabs: default/thứ tự PASS; **5 nhánh phím PASS** — Left đầu→cuối, Right cuối→đầu, Right giữa, Home, End. Chưa xác minh focus/scroll trên DOM.
   - Audit: **5 input PASS** với biểu thức filter trích từ App — ` lưu `, `NGUYỄN`, rỗng, `XYZ`, `& +`, trên hai sự kiện giả. Đúng trim/case/Unicode/không khớp.
   - HybridModelSelector: mock `api()` reject `Error('TEST 503')`; chạy effect, chờ microtask rồi render lại. **Tái hiện BUG-02**: có lỗi + có loading + không có retry/RefreshButton. Không gửi request thật.
5. Node AST đối chiếu HEAD: **5 so sánh PASS** cho khai báo request/body/submission, nhánh đổi UUID theo body và lời gọi analyzeTransaction. So sánh cấu trúc AST, bỏ khác biệt định dạng. Suffix từ `function AlertInspector(` tới cuối file: **PASS, bằng HEAD**. `risk-findings.tsx`: **PASS, bằng HEAD**. Đọc `git diff` các vùng payload, quyền, demo và disclaimer.
6. So chuỗi JSX/string literal dài ≥65 ký tự với HEAD sau chuẩn hoá whitespace; đọc tay các khác biệt và nhánh render (chi tiết ở phần bảo toàn nghiệp vụ). Không dùng phép so chuỗi đơn lẻ để kết luận mất nội dung.
7. `git diff --check --` các file UI tracked nêu trên → **PASS**; chỉ thông báo LF/CRLF. Không có diff ở `Front-end/package.json` và các service giao dịch/AI đã kiểm tra bằng `git diff --numstat`.

Harness và mock chỉ ở bộ nhớ; bản HEAD dùng đối chiếu được ghi ngoài repo tại `%TEMP%/FraudShield-tester-a879ae58134a4a38a5edcf38e3dd9245`. Các lần thử harness đầu bị vướng so sánh formatting và encoding stdin; đã sửa cách so sánh sang AST cấu trúc, chuẩn hoá newline và UTF-8, chạy lại thành công. Không ghi nhận chúng là lỗi sản phẩm hay test flaky.

### Quy ước nguồn bằng chứng

- **N**: thực thi Node trên code/hàm/handler thật với dữ liệu giả; giới hạn như trên.
- **S**: rà soát tĩnh thực tế code và diff. PASS (tĩnh) chỉ chứng nhận thuộc tính được đọc/đối chiếu, không chứng nhận tương tác trình duyệt.
- **C**: điều phối báo đã chạy `npm run build` đầy đủ XANH và trình duyệt thật bằng Admin ở desktop 800px/mobile 375px: menu nhóm/aria-current, URL overview→transactions, logout riêng, một chip, bốn nút heading Giao dịch, form chia nhóm/merchant Việt, Esc đóng và trả focus về nút mở, Luật có Hoàn tác/Lưu disabled khi sạch + details, AI mặc định VND, mobile không tràn ngang. Không có screenshot/log kèm theo; chỉ sử dụng đúng phạm vi được báo.
- **CHƯA KIỂM ĐƯỢC**: đã thiết kế và rà soát tĩnh, nhưng chưa có thực thi DOM/API phù hợp; không suy diễn PASS từ code. Tất cả ca này cần điều phối chạy tiếp trên môi trường có trình duyệt; số request phải theo dõi bằng spy/intercept/test API, không ghi DB thật.

Đường dẫn rút gọn trong bảng: `App` = `Front-end/src/App.tsx`; `CSS` = `Front-end/src/styles.css`; `Common` = `Front-end/src/components/common.tsx`; `Form/Detail/Table/Demo` thuộc `features/transactions/_components`; `Rules` = `features/rules/_components/rules-form.tsx`; `AI` = `features/ai/_components/ai-panel.tsx`; `Workspace` = `features/ai/_components/ai-workspace.tsx`; `Queue` = `features/alerts/_components/alert-queue.tsx`. Các feature tính từ `Front-end/src`.

## Danh sách test case

Mỗi dòng có bước, dữ liệu và kỳ vọng riêng. Ca có nhiều tầng được tách để không lấy PASS logic thay cho PASS trình duyệt.

| ID | AC / quy tắc | Loại / bước & dữ liệu | Kỳ vọng | Kết quả | Bằng chứng / cách chạy |
|---|---|---|---|---|---|
| TC-01 | AC-01.1 | Parse bảy hash bằng Admin, serialize lại | Giữ đúng trang whitelist | PASS | N: 7/38 ca route, App:58–101 |
| TC-02 | AC-01.1 | Menu qua nhiều trang; F5, Back, Forward | URL và nội dung tương ứng, không mất trang | CHƯA KIỂM ĐƯỢC | S: initialRoute/hashchange/history; C chỉ bao trùm overview→transactions, chưa bao trùm history/F5 |
| TC-03 | AC-01.1 | Hash trống, sai, `#transactions`, trailing slash, khác hoa thường | Về overview, query ngoài hỗ trợ bị bỏ | PASS | N: readRoute/routeHash, 38 ca |
| TC-04 | AC-01.1 | Analyst parse `#/audit`, kể cả query | Về overview, không giữ filter | PASS | N: readRoute; S: menu/GET/render audit đều kiểm Admin |
| TC-05 | AC-01.2 | Admin chuyển menu, xem nhóm/aria-current | Đúng ba nhóm, chỉ mục hiện tại có aria-current=page | PASS | C; S: App:558–590, nhóm Quản trị có điều kiện |
| TC-06 | AC-01.3 | Kiểm sidebar/header/footer toàn shell | Chỉ một chip môi trường, bỏ các nhãn/avatar lặp | PASS | C; S: App header/footer; không xoá disclaimer riêng |
| TC-07 | AC-01.4 | Xem user/logout, bấm avatar và nút riêng | User là khối tĩnh; logout có icon/chữ/title/aria-label | PASS | C: logout riêng; S: user là div không onClick, nút riêng App:600–617 |
| TC-08 | AC-01.5, AC-01.4 | 800/375px, có cảnh báo >0 và >99, Tab tới logout/menu | Compact có title, badge còn thấy, avatar không logout | CHƯA KIỂM ĐƯỢC | S: title, badge 99+, CSS:2214; C chưa xác nhận riêng badge/keyboard ở compact |
| TC-09 | AC-01.6, D-01 | Đối chiếu header/H1 bảy trang | Nhóm › Trang + H1; không tiêu đề thứ ba/eyebrow | PASS (tĩnh) | S: App:623–639, groupFor; hiểu theo D-01 |
| TC-10 | AC-01.7 | Đọc mô tả bảy trang | Mỗi trang một câu riêng | PASS (tĩnh) | S: descriptions Record, App:109–119 |
| TC-11 | AC-01.8 | Gây lỗi GET trang A, chuyển B trong lúc response cũ về | Lỗi cũ xoá; request cũ không làm hiện lại | CHƯA KIỂM ĐƯỢC | S: applyRoute setError rỗng + abort/currentPage guards; chưa chạy race DOM |
| TC-12 | AC-02.1 | Xem heading Giao dịch và trang khác | CSV secondary cạnh Tạo giao dịch; tối đa một primary | PASS | C; S: App:640–688 |
| TC-13 | AC-02.2, D-02 | Refresh 5 trang; Queue có filter/page; giữ GET pending rồi reject | Icon RefreshCw, loading quay/disabled theo request; Queue gọi reload đúng, không nút nội bộ | CHƯA KIỂM ĐƯỢC | S: Common RefreshButton; App queueRefresh; Queue:182–247; polling 10s/generation/abort còn |
| TC-14 | AC-02.3 | Tab/Enter bốn stat cards Tổng quan | Transactions/all, alerts, BLOCK, ALLOW; không hai nút cũ | CHƯA KIỂM ĐƯỢC | S: button và target hash đúng App:698–758; route đích đã test N, chưa DOM |
| TC-15 | AC-02.4 | Tab qua button/a/summary/row/chart | Viền focus rõ, không bị cắt/che | CHƯA KIỂM ĐƯỢC | S: CSS:1910–1920; cần kiểm viền render thật, sticky/overflow |
| TC-16 | AC-01.1, AC-02.4 / focus chuyển trang | Đổi trang bằng menu sau thao tác bàn phím | H1 nhận focus cho screen reader nhưng không có viền xanh như control | FAIL | BUG-01; C phát hiện, S App:210/635 + CSS:1915–1917 xác nhận |
| TC-17 | AC-02.5 | Gây success/error; đóng từng toast | Cùng vị trí, khác màu, đóng riêng và không cướp focus | CHƯA KIỂM ĐƯỢC | S: App toast-stack/role alert/status/nút đóng; CSS toast-error |
| TC-18 | AC-03.1 | Đọc query/bảng overview sau khi đã lọc giao dịch | size=5/page=1/search và decision rỗng; tối đa 5 hàng, không filter/paging, có link tất cả | PASS (tĩnh) | S: App query giao dịch + rows.slice(0,5), render toolbar/pagination chỉ transactions; độ mới dựa contract API, chưa gọi API |
| TC-19 | AC-03.2 | Đối chiếu cột chart/legend | title có ngày/tổng/flagged; hai màu khớp | PASS (tĩnh) | S: App chart-column/title; CSS:2069–2076 dùng cùng token cho cột/legend |
| TC-20 | AC-04.1 | Mở demo; tải analyst lỗi/rỗng/retry; chọn owner, tạo 18; lỗi mutation rồi thử lại | Nội dung trong modal, không panel trên bảng; giữ owner/Hybrid, lỗi rõ và retry dùng được | CHƯA KIỂM ĐƯỢC | C chỉ xác nhận nút; S Demo + App demo/users effect, retry danh sách và nút tạo còn; không gọi POST |
| TC-21 | AC-04.2 | `decision=XYZ`, ba giá trị hợp lệ, `page=-1`, 0, overflow | XYZ→rỗng, page sai→1; nhãn Việt + code, API giữ ALLOW/REVIEW/BLOCK | PASS | N: route; S: option values và URL request App |
| TC-22 | AC-04.3 | Dữ liệu 0/1/12/13/87; trang 1/8 và vượt tổng | Khoảng đúng, chevron, disabled biên; trang vượt tổng được clamp | CHƯA KIỂM ĐƯỢC | S: App pageCount/pagination + clamp response; cần data fixture/DOM |
| TC-23 | AC-04.4 | Focus row rồi Enter/Space; Tab tới icon và kích hoạt | Đúng chi tiết, mở một lần, aria-label chứa giao dịch | CHƯA KIỂM ĐƯỢC | S: Table onKeyDown target guard, preventDefault, icon stopPropagation; chưa DOM |
| TC-24 | AC-04.5 | Đọc score nhánh LegacyScore và RiskSignals | Màu điểm từ CSS token, không thêm hex TSX, không mất nhánh | PASS (tĩnh) | S: Table class decision, CSS:2060–2067; RiskSignals giữ risk tags |
| TC-25 | AC-04.6 | Search có filter/page; bấm Xoá bộ lọc | Có nút khi search hoặc decision; reset search/decision/page và focus search | CHƯA KIỂM ĐƯỢC | S: App toolbar navigate defaults/searchInput; không có C về thao tác này |
| TC-26 | AC-05.1 | Mở Tạo giao dịch, Esc khi idle | Đóng và focus về nút Tạo giao dịch | PASS | C xác nhận thao tác này; không mở rộng kết quả sang bốn modal khác |
| TC-27 | AC-05.1, D-02 | Ba modal + hai ConfirmDialog; Tab/Shift+Tab, nền, mở/đóng, drag trong ra nền | Focus đầu tiên (confirm ưu tiên Huỷ), trap/restore; click nền đóng idle, drag không đóng nhầm | CHƯA KIỂM ĐƯỢC | S: Common:98–219 inert/focusable/trap/pointer guards; AlertInspector loại trừ theo D-02 |
| TC-28 | AC-05.1, D-02 | Giữ submit form/demo/confirm pending; Esc, click nền, X/Huỷ | Busy không đóng, không gửi trùng; sau hoàn tất có thể đóng | CHƯA KIỂM ĐƯỢC | S: Common state.current.busy, pointer guard, disabled; confirming ref; chưa DOM/concurrency |
| TC-29 | AC-05.2 | Mở từng modal khi trang đã scroll, thử cuộn nền rồi đóng | Body khoá cuộn; khôi phục overflow/padding/scroll | CHƯA KIỂM ĐƯỢC | S: Common body.style overflow hidden và cleanup; chưa trình duyệt |
| TC-30 | AC-05.3 | Xem form tạo: nhóm và merchant, Huỷ/details | Đủ Thông tin giao dịch/Thông tin truy cập/Cách phân tích; merchant Việt/value cũ, có Huỷ/Lưu ý dữ liệu | PASS | C xác nhận nhóm/merchant; S: toàn Form, category explicit value, nút Huỷ/details |
| TC-31 | AC-05.3 | Nhập amount rỗng/1500000, min/max/±1; thời gian rỗng/đến giây | Gợi ý VND khi có số; giữ constraints/native validity/timestamp không đổi | PASS (tĩnh) | S: Form amount-preview/money/constraints/step; phần validation tương tác và time zone cần browser, không tuyên bố đã submit biên |
| TC-32 | AC-05.4 | Đối chiếu Detail với ALLOW/REVIEW/BLOCK | Nút mở cảnh báo primary dưới summary khi khác ALLOW; đặc trưng trong details | PASS (tĩnh) | S: Detail:29–44 và details; App navigate alerts search=id |
| TC-33 | AC-06.1, D-03 | Đọc nhánh RiskSignals/LegacyScore, details đóng mặc định | Mọi notice hiện hành gom một details; ngưỡng ngoài; giữ giải thích/nguồn | PASS (tĩnh) | S: Rules:160–234/290–306; C xác nhận details; so text và giới hạn baseline xem phần bảo toàn |
| TC-34 | AC-06.2 | Render Rules với canEdit true/false | Badge trung tính đúng nhãn, Analyst input disabled và không nút lưu | PASS | N shim hai quyền; S: App canEdit chỉ Admin, Rules badge neutral |
| TC-35 | AC-06.3 | Baseline sạch→đổi burstWindowSeconds 60→61; đổi lại bằng giá trị gốc | Lưu disabled sạch, bật khi dirty; trở về baseline thì hết dirty | PASS | N: sạch/đổi 60→61; N Hoàn tác về baseline; S editableKeys so từng giá trị, không giả định JSON order |
| TC-36 | AC-06.3 | Dirty→Hoàn tác sau có lỗi | Khôi phục toàn bộ baseline, xoá lỗi, Lưu disabled | PASS | N handler setP(saved)/setError rỗng, deepEqual object; Rules:315–318 |
| TC-37 | AC-06.4 | Baseline v3, sửa rồi submit; Huỷ ConfirmDialog | Hiện phiên bản 4 áp dụng giao dịch mới; Huỷ không gọi savePolicy và giữ draft | PASS | N: pending tạo, onClose thật, calls=0, draft 61 còn; S copy saved.version+1; chưa xác nhận focus DOM |
| TC-38 | AC-06.4 | Confirm đồng ý/double click; API lỗi rồi retry thành công; LegacyScore | Một lần confirm một POST; lỗi giữ draft; success cập nhật baseline; legacy không lưu | CHƯA KIỂM ĐƯỢC | S: Common confirming ref; Rules signalMode/busy guards, catch/finally; chưa API/native validation |
| TC-39 | AC-06.5 | Scroll form dài ở desktop/mobile, Tab tới nút đáy | Lưu/Hoàn tác sticky, không che trường/focus | CHƯA KIỂM ĐƯỢC | S: CSS:2339 sticky bottom 0/scroll-margin; cần layout thật |
| TC-40 | AC-06.6 | Tab tới toggle, Space, click label, Analyst | Native checkbox toggle đúng và disabled khi không có quyền | CHƯA KIỂM ĐƯỢC | S: Rules input type checkbox, CSS appearance/checked; chưa DOM keyboard |
| TC-41 | AC-07.1 | Vào AI lần đầu | VND mặc định; thứ tự VND→cá nhân→ULB | PASS | C + N: default/order render component thật trong shim |
| TC-42 | AC-07.2 | Đối chiếu cây tab và panel | tablist/tab/selected/controls/labelledby, roving tabindex; panel ẩn không truy cập | PASS (tĩnh) | S: AI:78–144; đúng ID/role, inactive panel hidden |
| TC-43 | AC-07.2 | Gọi handler ←/→ tại đầu/cuối/giữa, Home/End | Chọn tab đúng và vòng qua ba tab | PASS | N: 5 nhánh phím; S có focus()/scrollIntoView(); focus/scroll thực tế còn thuộc TC-60 |
| TC-44 | AC-07.3 | Đọc metrics VND/personal/ULB, metric thiếu | Precision/Recall/F1/PR AUC (AP)/ROC AUC, không key thô; thiếu→— | PASS (tĩnh) | S: AI metric map và Workspace Metrics; không đổi phép tính |
| TC-45 | AC-07.4 | Admin chọn model→confirm→Huỷ/Esc/nền; Analyst; đồng ý/lỗi/retry | Huỷ không POST, giữ lựa chọn; xác nhận mới POST datasetId; class thay marginBottom | CHƯA KIỂM ĐƯỢC | S: Workspace pending snapshot/onConfirm/canManage và không marginBottom; chưa chạy confirm Hybrid trong DOM/API |
| TC-46 | AC-07.4 / trạng thái lỗi, yêu cầu (b) | GET hybrid-model reject khi chưa có state | Hiện lỗi và Thử lại, không loading vô thời hạn | FAIL | BUG-02; N mock reject tái hiện đúng; S Workspace:78–84/104–118/172–193 |
| TC-47 | AC-08.1 | Chip user `A&B + #?/%=` hoặc `Nguyễn Đặng 漢字` → hash/search | Search giải mã bằng đúng ID; reset decision/page, không hỏng query | PASS | N route roundtrip đặc biệt/Unicode; S App:1028 encodeURIComponent(u), link chỉ có search; click DOM chưa chạy |
| TC-48 | AC-08.2 | Filter ` lưu `, `NGUYỄN`, rỗng, `XYZ`, `& +` trên 2 log giả | OR action/actor, trim và không phân biệt hoa thường, đúng empty | PASS | N: 5 input trên biểu thức thực App:347–352 |
| TC-49 | AC-08.2 | Đọc render log dài và thời gian hợp lệ/sai/rỗng | Details chứa nguyên text; vi-VN; sai/rỗng→— | PASS (tĩnh) | S: App:1062–1076, CSS audit-row code pre-wrap; chưa layout với text dài |
| TC-50 | AC-08.2 | Nhập audit filter, refresh trong lúc đang tải/lỗi | Giữ filter, cập nhật log, empty phân biệt không khớp | CHƯA KIỂM ĐƯỢC | S: auditSearch độc lập revision, filteredAudit và error/loading guards; chưa DOM |
| TC-51 | BR-01 | So HEAD và working tree payload analyzeTransaction | userId/amount/VND/merchant/category/country/device/ip/mode/timestamp/id không đổi | PASS | N: AST request và call bằng nhau; S diff Form và services không đổi |
| TC-52 | BR-01 | Đối chiếu submission ref/body/UUID và retry guard | Cùng body giữ ID, đổi body tạo ID khác, không reset ref khi lỗi | PASS (tĩnh) | N: AST submission/body/if bằng HEAD; S catch không xoá ref; chưa POST idempotency/409 thật |
| TC-53 | BR-01, AC-04.1 | Đọc demo request so diff | Vẫn `{ mode: "Hybrid", ownerUserId: Number(demoOwner) }` | PASS (tĩnh) | S: App demo(), kiểm Analyst hợp lệ trước POST; không gửi request |
| TC-54 | BR-01, phân quyền | Đọc route/menu/GET/render audit; Rules canEdit; unauthenticated App | Audit chỉ Admin; Analyst không sửa Rules; chưa login chỉ render Login | PASS (tĩnh) | N Analyst audit/Rules readonly; S App auth gate và các guard; không đánh giá lại backend auth |
| TC-55 | D-02 | So suffix AlertInspector với HEAD | Không đổi inspector/timeline/command | PASS | N so nguyên văn suffix chuẩn hoá newline; diff Queue chỉ vùng trước Inspector |
| TC-56 | BR-04, D-03 | So chuỗi/diff và đọc nhánh disclaimer Form/Detail/Rules/AI/network | Các cảnh báo nghiệp vụ còn truy cập được, không mất vì chip môi trường | PASS (tĩnh) | S+N so text; các khác biệt do snapshot AI có sẵn được ghi riêng bên dưới, không quy kết từ diff chung |
| TC-57 | §9, BR-02 | Compile strict, kiểm package | tsc xanh, không package/framework mới | PASS | Hai lệnh tsc exit 0; package.json không diff; C full build xanh |
| TC-58 | §9 / formatting | Prettier các file sửa và prefix Queue; so baseline | Phần sửa đạt; báo riêng cảnh báo cũ | PASS (phần sửa) | 10 file exit 0 + prefix LF true; toàn Queue exit 1 ở suffix cũ; không tuyên bố toàn check xanh |
| TC-59 | §9 responsive | Xem mobile 375px, thao tác cơ bản được điều phối mô tả | Trang không tràn ngang | PASS | C: mobile 375px không tràn; không chứng nhận mọi nội dung/modal ở mọi dữ liệu |
| TC-60 | §9, AC-02.4, AC-05, AC-07.2 | 768/1280px, zoom 200%, reduced-motion; Tab/focus scroll AI/modal/sticky | Không vỡ layout/che focus, motion giảm và bàn phím dùng được toàn luồng | CHƯA KIỂM ĐƯỢC | S media queries/tokens; C chỉ 800/375px, không thay cho 768/1280/zoom/reduced-motion |

## Lỗi phát hiện

### BUG-01 — Minor — H1 nhận viền focus xanh sau chuyển trang

- Liên quan: AC-01.1, AC-02.4, yêu cầu xác minh (a). Đây là lỗi trình bày focus của heading, không phải yêu cầu bỏ focus cho control.
- Vị trí: `Front-end/src/App.tsx:210` gọi `heading.current?.focus()`; H1 có `tabIndex={-1}` tại `App.tsx:635`. `Front-end/src/styles.css:1915` gộp `h1:focus-visible` vào rule viền thương hiệu tại dòng 1916–1917; không có override cho H1 tabindex -1.
- Tái hiện: đăng nhập Admin; dùng bàn phím chọn mục Giao dịch từ Tổng quan (hoặc đổi trang sau khi thao tác bàn phím); quan sát H1 mới. Điều phối đã quan sát viền xanh; code xác nhận đường focus và CSS tương ứng. Việc `:focus-visible` khớp phụ thuộc phương thức tương tác/browser, không khẳng định mọi click chuột đều hiện viền.
- Kỳ vọng: focus H1 hỗ trợ trình đọc màn hình, heading không có viền xanh gây cảm giác đang chọn một control.
- Thực tế: viền thương hiệu bao quanh H1 sau đổi trang ở tình huống điều phối phát hiện.
- Log: không có exception; bằng chứng là quan sát điều phối + selector và lời gọi focus trong code.
- Đề xuất: thêm rule hẹp `h1[tabindex="-1"]:focus { outline: none; }` sau rule chung, giữ nguyên focus-visible của button/a/summary/row và việc focus H1.
- Re-test: đổi đủ bảy trang bằng chuột/bàn phím; H1 vẫn là activeElement nhưng không viền, các control còn viền rõ.

### BUG-02 — Major — Lỗi tải mô hình Hybrid vẫn hiện loading và không có Thử lại

- Liên quan: US-07/AC-07.4, trạng thái lỗi của thiết kế và yêu cầu xác minh (b). Không quy kết rằng riêng AC-07.4 đã đặc tả chi tiết retry.
- Vị trí: `Front-end/src/features/ai/_components/ai-workspace.tsx:78–84`, `:104–118`, `:172–193` trong `HybridModelSelector`.
- Tái hiện: vào AI khi chưa tải selector; cho GET `/ai/workspace/hybrid-model` trả lỗi 503/lỗi mạng; chờ request kết thúc. Node đã thực thi component transpile với mock api reject `Error('TEST 503')`, chạy effect rồi render lại.
- Kỳ vọng: có thông báo lỗi; không còn “Đang tải mô hình…” khi đã lỗi/chưa có dữ liệu; có nút “Thử lại” gọi GET lại, loading theo request và không cho gọi trùng.
- Thực tế đã tái hiện: lỗi được set, `state` còn null, nhánh cuối vẫn render “Đang tải mô hình…”. Không có nút Thử lại; RefreshButton chỉ nằm trong nhánh `state?.canManage`, không truy cập được khi tải ban đầu thất bại. Người dùng bị kẹt tại selector cho đến khi rời trang/tải lại.
- Log/bằng chứng: mock message `TEST 503` xuất hiện; assert xác nhận đồng thời có loading, không có chuỗi Thử lại và không có node RefreshButton. Không có stack trace sản phẩm vì catch đã xử lý promise; không gọi API thật.
- Đề xuất: tách loading/error/data; chỉ render loading khi request pending; nhánh `error && !state` hiện lỗi + nút Thử lại ngoài canManage (GET không phải quyền thay mô hình). Retry clear lỗi trước tải, finally kết thúc loading; giữ kiểm quyền cho POST và confirm.
- Re-test: initial pending→success, pending→503, retry→success/lỗi tiếp, Analyst GET lỗi, có dữ liệu cũ rồi refresh lỗi; không xuất hiện loading giả và không mất lựa chọn/active model hợp lệ.

Hai lỗi chưa sửa trong nhiệm vụ Tester; không có test flaky đã biết. Cảnh báo Prettier ở Inspector/risk-findings là baseline, không tạo BUG mới của UI.

## Bảo toàn nghiệp vụ và nội dung

Working tree có nhiều sửa đổi chưa commit của người dùng, gồm backend/API/AI snapshot. HEAD không phải baseline riêng ngay trước Đợt 1–4. Vì vậy phân biệt kiểm chứng nội dung hiện tại với việc quy trách nhiệm thay đổi; không kết luận mọi dòng diff là do đợt UI.

| Hạng mục | Kết quả và giới hạn |
|---|---|
| analyzeTransaction | PASS đối chiếu cấu trúc AST: object request, serialize body và call không đổi HEAD. Category explicit value giữ các mã cũ; mode và timestamp không đổi. Service giao dịch không có diff. |
| Idempotency submission | PASS đối chiếu: `useRef<{body,id}>`, chỉ sinh UUID khi body đổi, gửi ID từ ref và giữ sau lỗi. Chưa kiểm roundtrip API/409 hoặc retry thật; không thay kết luận bằng test backend. |
| Demo | Payload vẫn Hybrid + ownerUserId số, validate owner thuộc Analyst, tạo qua endpoint cũ; không gọi POST trong sandbox. |
| Quyền | Audit được chặn ở parse, menu group, GET và render; Rules `canEdit={user.role === "Admin"}` và guard handler. Hybrid giữ canManage. Auth gate trước Workspace còn. |
| AlertInspector | Suffix từ hàm Inspector đến EOF bằng HEAD (bỏ khác newline), gồm timeline/command. Không thay workflow. Refresh/paging Queue ở vùng UI; polling/generation/abort còn, hiệu ứng refresh/filter/page thực tế chưa chạy. |
| Disclaimer Form | 3/3 chuỗi dài gốc còn nguyên sau chuẩn hoá whitespace, gồm HMAC/dữ liệu nhập chưa xác minh, REVIEW/BLOCK tạo cảnh báo và thời gian. Chuyển vào Lưu ý dữ liệu. |
| Disclaimer Detail/RiskFindings | Detail 4/4 và RiskFindings 2/2 chuỗi dài gốc còn; các câu chưa hiệu chuẩn, không kết luận gian lận/an toàn, nhánh lịch sử còn. Snapshot ngưỡng/model/phương pháp là thay đổi sẵn có: hiện vẫn được render, không xoá vì gom details. |
| App / demo / network | 3/6 chuỗi dài HEAD ở nguyên App; hai chuỗi demo đã chuyển sang DemoDialog và còn đủ, một mô tả chung được thay theo AC-01.7. Câu BLOCK ≠ gian lận xác nhận, giới hạn latency/nhãn sau kiểm tra, network 10.000/tín hiệu xác minh đều còn. |
| Rules theo D-03 | 14/16 chuỗi dài HEAD giữ nguyên; hai câu về ngưỡng cấu hình/đánh giá vận hành đã có cách diễn đạt khác trong working tree liên quan snapshot/ngưỡng mô hình. Hiện vẫn có cảnh báo tham số thử nghiệm/chưa kiểm định, input chưa xác minh, Hybrid không trộn điểm, validation F1/artifact cũ/chưa xác nhận hiệu quả thực tế hoặc toàn Hybrid, giới hạn 24 giờ/z-score/so đỉnh và nguồn. Threshold summary ngoài details; notices theo đúng signal/legacy. Không báo mất disclaimer chỉ vì so chữ với HEAD không trùng. Không có baseline riêng để chứng nhận mọi chữ trước đợt UI bằng nguyên văn. |
| AI | AI panel 3/4 chuỗi dài HEAD và Workspace 16/17 giữ nguyên. Câu cũ “ngưỡng quyết định vẫn theo Luật nghiệp vụ” đã được thay theo ngưỡng đi cùng mô hình trong sửa đổi sẵn có; lời giải thích validation/Hybrid hiện vẫn còn. Cảnh báo mô phỏng không đại diện hiệu quả, nhãn tay chưa xác minh, train lại không đổi model áp dụng, PCA/ULB không tạo giao dịch VND, 20 mẫu không đại diện tỷ lệ/nhãn không gửi model, chưa hiệu chuẩn, mẫu chưa xác định không train và điều kiện đủ hai lớp/chia theo thời gian đều còn truy cập qua details/helper. |

Không xác nhận lại tính đúng của thay đổi backend/ngưỡng AI ngoài nhiệm vụ. Chuỗi disclaimer quan trọng hiện còn, không dùng chip môi trường thay cho các cảnh báo nghiệp vụ này.

## Độ phủ AC

Không AC nào thiếu TC thiết kế. Tổng cộng 37 AC có ít nhất một dòng truy vết trong bảng:

| Nhóm | TC |
|---|---|
| AC-01.1..01.8 | TC-01..11, TC-16; D-01 ở TC-09 |
| AC-02.1..02.5 | TC-12..17, TC-60 |
| AC-03.1..03.2 | TC-18..19 |
| AC-04.1..04.6 | TC-20..25, TC-53 |
| AC-05.1..05.4 | TC-26..32, TC-60; D-02 giới hạn năm modal, TC-55 bảo vệ Inspector |
| AC-06.1..06.6 | TC-33..40; D-03 kiểm từng nhánh, thêm TC-56 |
| AC-07.1..07.4 | TC-41..46, TC-60 |
| AC-08.1..08.2 | TC-47..50 |
| BR / phi chức năng | TC-51..60 |

Độ phủ thiết kế không phải độ phủ E2E. Các phần cần chạy tiếp: F5/Back/Forward, race lỗi khi đổi trang, refresh thật, CSV download, demo lỗi/thử lại, pagination với tổng khác nhau, row keyboard, trap/restore/busy/scroll năm modal, native validation và một-confirm-một-POST, sticky/toggle, confirm Hybrid, audit refresh, focus AI, viewport 768/1280, zoom/reduced-motion. Admin 800/375px của điều phối không bao trùm Analyst, ba viewport yêu cầu và mọi ngoại lệ.

Quan sát ngoài AC trực tiếp: form nhập dataset cá nhân vẫn hiển thị mã merchant tiếng Anh (`Workspace`), trong khi bảng mapping ở Design §6.3 mong nhãn Việt cả nhánh này. AC-05.3 chỉ quy định rõ form Tạo giao dịch; ghi để điều phối/BA chốt phạm vi, không tự mở rộng code hoặc biến thành lỗi AC đã xác nhận.

## Kết quả re-test các vòng trước

Đây là vòng Tester đầu cho UI/UX Đợt 1–4. Chưa có bản sửa sau BUG-01/02, chưa đóng lỗi. Kết quả build và browser của điều phối là bằng chứng đầu vào, không phải re-test hai lỗi này.

## Kết luận: CHƯA SẴN SÀNG

Chưa sẵn sàng bàn giao: cần sửa BUG-02 về lỗi/loading/retry và BUG-01 về focus H1; sau đó chạy re-test đã mô tả và hoàn tất các ca DOM/API chưa kiểm được trên môi trường phù hợp. TypeScript và logic đã kiểm xanh không thay thế các kiểm tra tương tác còn thiếu. Không có sửa đổi sản phẩm nào trong nhiệm vụ này; file duy nhất ghi trong repo là báo cáo này.

## Lịch sử thực hiện

- 19/11/2026 — Người thực hiện: Codex — thiết kế TC theo AC, kiểm tra Node/TypeScript/Prettier, rà soát diff và ghi báo cáo; không sửa sản phẩm.

## Vòng 2 – Re-test

**Ngày:** 19/11/2026 · **Vòng 2 · Người thực hiện: Codex** · Vai trò: Tester.

Phạm vi: re-test BUG-01/02 bằng rà soát code và mock Node trong bộ nhớ; cập nhật bằng chứng trình duyệt thật do điều phối cung cấp. Chỉ ghi báo cáo này, không sửa code sản phẩm hoặc thêm file test. Không chạy server, gọi API thật, ghi DB, commit/push hay xoá file.

### Môi trường, nguồn và lệnh thực thi

- Đã đọc lại hướng dẫn tester, CLAUDE.md, bản đồ kiến trúc, đặc tả BA, báo cáo Vòng 1 và mục sửa BUG-01/02 trong `03-implementation.md`.
- **Codex – TypeScript:** chạy `npx --prefix Front-end tsc -b` với working directory `Front-end` → **PASS, exit 0**, không có thông báo lỗi/warning. Thư mục chạy được chỉ rõ vì `--prefix` không chuyển vị trí tìm tsconfig.
- **Codex – Node:** chạy `node -` từ root; trích `HybridModelSelector` và `RefreshButton` thật bằng AST TypeScript, transpile trong bộ nhớ, chạy bằng `vm` và `node:assert/strict`. Mock hooks, JSX và API promise; không network/DOM. **PASS 10 nhóm tình huống BUG-02**, cùng kiểm tra CSS/focus BUG-01. Không thêm dependency/file test. Lần đầu stdin PowerShell làm mất dấu trong chuỗi kỳ vọng nên assert thất bại; đổi chuỗi kiểm tra sang Unicode escape và chạy lại PASS. Đây là lỗi harness encoding, không phải lỗi sản phẩm hay flaky.
- **Điều phối – trình duyệt:** ngày 19/11/2026, API Development + Vite, Chrome pane, tài khoản Admin và Analyst; AI service tắt khi kiểm AI. Kết quả được người giao cung cấp, Codex không tự chạy trình duyệt trong vòng này. Không có screenshot/network trace đính kèm; chỉ ghi đúng quan sát được báo.
- **Điều phối – build:** `npm run build` đầy đủ (tsc + vite) **XANH**, chạy 3 lần sau mỗi đợt theo thông tin bàn giao. Codex không chạy lại Vite; lỗi EPERM trong lịch sử không còn là blocker build theo nguồn này. Không suy diễn Prettier/CI đã được chạy lại.

### Kết quả re-test và đóng lỗi

| Lỗi | Rà soát / thực thi lại | Bằng chứng trình duyệt | Trạng thái |
|---|---|---|---|
| BUG-01 · Minor | `styles.css:1919–1922` có override `h1[tabindex="-1"]:focus` và `:focus-visible`, `outline: none`, đứng sau rule chung. Node assert selector/thứ tự cascade PASS; rule focus ring của button/a/summary/row/chart vẫn còn. `App.tsx:210/635` vẫn focus H1 và giữ tabindex -1. | **Điều phối – trình duyệt:** sau đổi trang H1 không hiện viền focus. | **ĐÃ ĐÓNG** — TC-16 PASS. Chưa chứng nhận activeElement trên đủ bảy trang hoặc viền mọi control qua DOM. |
| BUG-02 · Major | GET có loading riêng, xoá lỗi trước tải, `finally` kết thúc loading; retry ngoài canManage. Node PASS 10 nhóm: initial pending, initial reject, retry pending→reject, retry→success cho cả dữ liệu Admin/Analyst (8 nhóm); Admin đổi lựa chọn rồi refresh reject giữ model/lựa chọn (1); initial success trực tiếp (1). Kiểm `RefreshButton` thật: disabled/aria-busy/spin theo loading; select/apply disabled khi GET pending; mock POST=0. | **Điều phối – trình duyệt:** Hybrid hiện lỗi “Dịch vụ AI chưa kết nối được…” và nút “Thử lại”, không còn “Đang tải mô hình…”. | **ĐÃ ĐÓNG** — TC-46 PASS. Retry với request thật chưa được báo; đã kiểm handler bằng mock. |

Không phát hiện lỗi sản phẩm mới trong phạm vi re-test. Số lỗi còn mở: **Critical 0 / Major 0 / Minor 0 / Trivial 0**. Đóng lỗi không đồng nghĩa đã hoàn tất các TC độc lập về focus, modal, POST hoặc responsive.

### Bảng TC cập nhật

Bảng này thay thế kết quả/bằng chứng của các TC tương ứng ở Vòng 1. Các TC không liệt kê giữ nguyên kết quả và nguồn Vòng 1, không được hiểu là đã chạy lại. Không đổi PASS logic/tĩnh thành PASS E2E. Với TC nhiều bước, chỉ đánh dấu PASS toàn ca khi đủ bằng chứng; phần mới đạt được ghi riêng.

| TC | Kết quả Vòng 2 | Bằng chứng cập nhật và giới hạn |
|---|---|---|
| TC-02 | CHƯA KIỂM ĐƯỢC đầy đủ; Back đạt | **Điều phối – trình duyệt:** `#/transactions?decision=BLOCK` → `#/rules` → Back trở về hash BLOCK, select BLOCK, 12 hàng. Chưa có kết quả F5/Forward và toàn bộ route. |
| TC-03 | PASS | **Điều phối – trình duyệt:** `#/foo` được thay bằng `#/overview`; bổ sung cho 38 ca route Node Vòng 1. |
| TC-04 | PASS | **Điều phối – trình duyệt:** Analyst mở `#/audit` chuyển `#/overview`; không thấy menu Nhật ký. |
| TC-05 | PASS | **Điều phối – trình duyệt:** sau chuẩn hoá hash giao dịch sai query, menu Giao dịch có `aria-current`; giữ bằng chứng nhóm menu Vòng 1. |
| TC-06 | PASS | **Điều phối – trình duyệt:** chỉ một chip môi trường ở header. |
| TC-07 | PASS | **Điều phối – trình duyệt:** nút “Đăng xuất” riêng hoạt động; đăng nhập lại bằng Analyst. Không suy diễn đã bấm avatar ở mọi viewport. |
| TC-08 | CHƯA KIỂM ĐƯỢC đầy đủ; badge compact đạt | **Điều phối – trình duyệt:** 375px sidebar thu gọn icon, badge **81** trên icon cảnh báo. Chưa có dữ liệu >99 và thao tác Tab/logout/menu compact. |
| TC-09 | PASS (tĩnh; bổ sung browser một trang) | **Điều phối – trình duyệt:** breadcrumb “Vận hành › Tổng quan”. Bảy trang vẫn theo rà soát tĩnh Vòng 1. |
| TC-14 | CHƯA KIỂM ĐƯỢC đầy đủ | **Điều phối – trình duyệt:** Tổng quan có 4 thẻ thống kê kèm mũi tên và biểu đồ. Chưa xác nhận Tab/Enter và đích điều hướng của cả bốn thẻ. |
| TC-16 | **PASS — BUG-01 ĐÃ ĐÓNG** | Codex – Node/rà soát CSS và **Điều phối – trình duyệt:** H1 không còn viền sau đổi trang; xem bảng đóng lỗi. |
| TC-21 | PASS | **Điều phối – trình duyệt:** `#/transactions?decision=XYZ&page=-1` chuẩn hoá `#/transactions`, select rỗng, menu hiện tại Giao dịch; Back khôi phục select BLOCK. Những giá trị biên khác giữ bằng chứng Node Vòng 1. |
| TC-22 | CHƯA KIỂM ĐƯỢC đầy đủ | **Điều phối – trình duyệt:** Back về bộ lọc BLOCK có 12 hàng. Chưa bao trùm 0/1/13/87, trạng thái disabled và clamp vượt tổng. |
| TC-26 | PASS | **Điều phối – trình duyệt:** Esc đóng modal Tạo giao dịch, focus trở về nút “Tạo giao dịch”. |
| TC-30 | PASS | **Điều phối – trình duyệt:** đủ nhóm “Thông tin giao dịch”/“Thông tin truy cập”/“Cách phân tích”, nhãn merchant tiếng Việt. Value API và details vẫn theo rà soát Vòng 1; chưa submit thật. |
| TC-33 | PASS (tĩnh; bổ sung browser) | **Điều phối – trình duyệt:** details “Cách chính sách hoạt động” đóng mặc định. Nội dung từng nhánh giữ kết quả rà soát Vòng 1. |
| TC-34 | PASS | **Điều phối – trình duyệt:** badge Admin “Có quyền chỉnh sửa” trung tính. Analyst readonly vẫn theo mock/rà soát Vòng 1, chưa được báo kiểm form thật. |
| TC-35 | PASS | **Điều phối – trình duyệt:** trường đầu 60→90 hiện “Có thay đổi chưa lưu”, nút Lưu bật. Trả baseline bằng Hoàn tác đạt; đổi tay về giá trị gốc vẫn theo bằng chứng logic Vòng 1. |
| TC-36 | PASS | **Điều phối – trình duyệt:** Hoàn tác trả 90→60, mất nhãn dirty, nút Lưu disabled. Nhánh xoá lỗi vẫn theo mock Vòng 1. |
| TC-37 | PASS | **Điều phối – trình duyệt:** Lưu mở ConfirmDialog “Xác nhận lưu luật – Phiên bản 3 sẽ áp dụng cho mọi giao dịch mới.”; Huỷ không có request ghi tới `/api/rules` (chỉ GET). Phiên bản 4 trong mock Vòng 1 dùng baseline v3, khác dữ liệu dev vòng này; đều đúng N+1. |
| TC-41 | PASS | **Điều phối – trình duyệt:** mặc định “AI giao dịch VND”, thứ tự VND/Bộ dữ liệu/ULB. |
| TC-43 | PASS (logic Node Vòng 1) | Không nâng thành PASS bàn phím trình duyệt: điều phối **chưa kiểm ←/→**. Focus/scroll DOM vẫn thuộc TC-60. |
| TC-45 | CHƯA KIỂM ĐƯỢC | Chưa thử áp dụng mô hình trên browser, cố ý không ghi DB dev; không suy diễn từ nút retry GET. |
| TC-46 | **PASS — BUG-02 ĐÃ ĐÓNG** | Codex – Node PASS; **Điều phối – trình duyệt:** AI service tắt → lỗi + Thử lại, không loading giả; xem bảng đóng lỗi. |
| TC-47 | PASS (logic Node/rà soát Vòng 1) | Chip thiết bị chưa được bấm trên browser; không nâng thành PASS E2E. |
| TC-48 | PASS (logic Node Vòng 1) | Lọc nhật ký chưa được thử trên browser; không nâng thành PASS E2E. |
| TC-50 | CHƯA KIỂM ĐƯỢC | Chưa nhập filter/refresh nhật ký trên browser. |
| TC-54 | PASS (tĩnh/Node; bổ sung browser audit) | **Điều phối – trình duyệt:** Analyst không có menu Nhật ký, mở audit bị chuyển overview. Các guard khác giữ bằng chứng Vòng 1. |
| TC-57 | PASS | Codex chạy lại tsc exit 0; **Điều phối – build:** đầy đủ tsc + vite XANH, 3 lần sau mỗi đợt theo bàn giao. |
| TC-59 | PASS (375px trong phạm vi quan sát) | **Điều phối – trình duyệt:** `scrollWidth = innerWidth`, trang không tràn ngang; bảng cuộn ngang trong khung, sidebar compact/badge 81. Không chứng nhận mọi modal/dữ liệu. |
| TC-60 | CHƯA KIỂM ĐƯỢC | Chưa có kết quả 768/1280px, zoom/reduced-motion, bàn phím/focus/scroll AI/modal/sticky đầy đủ. 375px không thay thế các kiểm tra này. |

Tổng giữ nguyên **60 TC**: **40 PASS / 0 FAIL / 20 CHƯA KIỂM ĐƯỢC đầy đủ**. Tăng 2 PASS do TC-16/46 đóng lỗi; không nâng cả TC-02/08/14/22 chỉ từ bằng chứng đạt một phần. PASS bao gồm phạm vi tĩnh/logic đã ghi, không phải 40 ca E2E.

### Các ca vẫn chưa kiểm được và lý do

| TC | Phần còn thiếu | Lý do / phạm vi chứng cứ |
|---|---|---|
| TC-02 | F5/Forward và history toàn route | Mới có Back rules→transactions BLOCK. |
| TC-08 | Badge >99, bàn phím menu/logout compact | Browser mới có badge 81 ở 375px. |
| TC-11 | Race lỗi GET khi đổi trang | Chưa có kịch bản response trễ trên browser/mock tương ứng vòng này. |
| TC-13 | Refresh 5 trang/Queue pending, lỗi và giữ filter/page | Chưa có quan sát request/spinner tương ứng. |
| TC-14 | Tab/Enter bốn thẻ và đúng route đích | Mới xác nhận thẻ/mũi tên/biểu đồ hiển thị. |
| TC-15 | Viền focus mọi control và không bị che/cắt | H1 hết viền không chứng minh focus ring control qua DOM. |
| TC-17 | Toast success/error và đóng riêng | Chưa có quan sát tương tác. |
| TC-20 | Demo chọn analyst/tạo 18/lỗi/retry | Điều phối cố ý không tạo demo, không ghi DB dev. |
| TC-22 | Phân trang biên và clamp | Mới thấy một danh sách 12 hàng với BLOCK. |
| TC-23 | Row Enter/Space/icon mở một lần | Chưa có thao tác bàn phím browser. |
| TC-25 | Xoá bộ lọc và trả focus search | Chuẩn hoá query sai không phải bấm Xoá bộ lọc. |
| TC-27 | Trap/restore/backdrop/drag của đủ năm modal | Chỉ có Esc/restore Tạo giao dịch và Huỷ confirm Luật. |
| TC-28 | Busy modal, chặn đóng/gửi trùng | Chưa thực thi luồng mutation pending; không ghi DB dev. |
| TC-29 | Khoá cuộn nền/khôi phục từng modal | Chưa có quan sát scroll tương ứng. |
| TC-38 | Lưu luật thật, double click, lỗi/retry/baseline | Điều phối chỉ Huỷ, cố ý không ghi DB dev. |
| TC-39 | Sticky desktop/mobile không che focus | Chưa có scroll/focus thực tế. |
| TC-40 | Toggle bằng Space/label và Analyst | Chưa có thao tác tương ứng. |
| TC-45 | Confirm/áp dụng Hybrid, Huỷ/Esc/nền/quyền/lỗi/retry | AI service tắt; chưa kiểm áp dụng, cố ý không ghi DB dev. |
| TC-50 | Audit filter + refresh/loading/lỗi/empty | Điều phối chưa kiểm lọc nhật ký. |
| TC-60 | 768/1280, zoom, reduced-motion, AI keyboard/focus | Chưa có bằng chứng browser; ←/→ AI được nêu rõ chưa thử. |

Ngoài 20 TC trên, vẫn chưa thực hiện **tạo giao dịch thật** và roundtrip idempotency/409 (TC-31/51/52 chỉ có bằng chứng tĩnh/đối chiếu), **chip thiết bị** (TC-47 chỉ logic/tĩnh) và **lọc nhật ký** (TC-48 chỉ Node). Không đổi các trạng thái PASS có giới hạn này thành tuyên bố đã ghi dữ liệu hoặc đã chạy browser. Không có yêu cầu mở rộng sang backend/Python hoặc chạy server trong lượt này.

### Kết luận cuối: CHƯA SẴN SÀNG

**BUG-01/02 đã đóng**, TypeScript PASS và build đầy đủ XANH theo điều phối; có thể chuyển kết quả re-test cho điều phối/QA review. Tuy nhiên chưa đủ bằng chứng để nghiệm thu toàn bộ 37 AC: còn 20 TC chưa kiểm đầy đủ, gồm bàn phím, modal, refresh, history và viewport yêu cầu. Các luồng ghi dữ liệu được chủ động hoãn để tránh ghi DB dev; cần môi trường dữ liệu kiểm thử phù hợp cho những ca đó. Không ghi nhận chúng là FAIL sản phẩm, cũng không đánh dấu PASS khi chưa chạy.

### Lịch sử thực hiện Vòng 2

- **19/11/2026 — Vòng 2 · Người thực hiện: Codex** — rà soát hai bản sửa, chạy tsc và mock Node trong bộ nhớ, đóng BUG-01/02, cập nhật bằng chứng **Điều phối – trình duyệt** và build, giữ rõ các ca chưa kiểm đủ. File duy nhất chủ động ghi: `docs/team/04-test-report.md`.

## Vòng 3 – US-09..US-14

**Ngày:** 19/11/2026 · **Vòng 3 · Người thực hiện: Codex** · Vai trò: Tester FraudShield.

### Tóm tắt và phạm vi

Thiết kế **33 TC: 21 PASS / 0 FAIL / 11 CHƯA KIỂM ĐỦ / 1 N/A**. PASS có thể chỉ là tĩnh hoặc mock theo cột bằng chứng, không có nghĩa đã chạy E2E. Bao phủ thiết kế đủ **22 AC của US-09..US-14** (AC-11.2 tùy chọn, N/A), hồi quy chính US-01..08 và re-test BUG-03/04/05. Không cộng 33 TC này với 60 TC lịch sử thành một tổng nghiệm thu; những ca cũ không có bằng chứng mới giữ nguyên giới hạn Vòng 2.

Không phát hiện lỗi sản phẩm mới trong phần đã kiểm. BUG-03/04/05 **ĐÃ ĐÓNG** trong phạm vi tái hiện điều phối cung cấp. BUG-01/02 giữ trạng thái đã đóng của Vòng 2, không tuyên bố đã chạy lại toàn bộ selector Hybrid ở vòng này. Còn mở mới: **Critical 0 / Major 0 / Minor 0 / Trivial 0**; các ca thiếu bằng chứng không bị tính thành lỗi sản phẩm.

Đã đọc `.claude/agents/tester.md`, `CLAUDE.md`, `docs/ARCHITECTURE_MAP.md`, Requirements §14–15, Design §9–10, implementation và báo cáo Vòng 1–2; rà App, CSS, Form, Common cùng phần luật/hồi quy liên quan. Áp dụng yêu cầu mới §15/Design §10 thay sidebar/teal/thẻ BLOCK chính trong chỉ dẫn cũ. Việc ẩn scrollbar tablet theo yêu cầu trực tiếp và BUG-05 của điều phối thay chỉ dẫn cũ “Không ẩn scrollbar cưỡng bức” ở Design §10.2; không ghi thành lỗi mới.

Chỉ chủ động ghi `docs/team/04-test-report.md`. Script/baseline tạm nằm ngoài repo trong `%TEMP%`. Không sửa code sản phẩm, mở trình duyệt/Computer Use, chạy server, gọi API thật, ghi DB, chạy train/integration/regression/start, thêm package, commit/push/branch hay xoá file. Working tree có nhiều thay đổi sẵn có; HEAD không phải baseline riêng của US-09..14.

### Môi trường, lệnh và nguồn bằng chứng

- **N — Codex – Node**, Node v24.20.0, TypeScript AST/transpile + VM, PostCSS và `node:assert/strict` có sẵn. Mock hooks/JSX/promise chỉ mô phỏng phần handler/biểu thức, không DOM, native validation hay lifecycle React đầy đủ. Tính tương phản theo sRGB từ giá trị `:root`, resolve alias đệ quy; assert FAIL và exit khác 0 nếu bất kỳ cặp chữ thường nào <4,5:1.
- **S — Codex – rà tĩnh**, code/diff thực tế và selector CSS hiện tại. Không dùng lời bàn giao Dev làm kết quả test.
- **C — Điều phối – trình duyệt**, ngày **19/11/2026**: nguồn do người giao cung cấp, Codex không tự thao tác browser. Không có screenshot/network trace đính kèm. Chỉ dùng đúng những quan sát được nêu dưới đây.
- **B — Điều phối – build**, `npm run build` đầy đủ **XANH** theo bàn giao ngày 19/11/2026; không gán kết quả Vite này cho Codex.

Lệnh đã thực thi:

```powershell
# Working directory: D:\CongNgheTaiChinh\CongNgheTaiChinh\Front-end
npx --prefix Front-end tsc -b
# Working directory: gốc repo; script nằm ngoài repo
node "$env:TEMP\fraudshield-round3-test.cjs"
node "$env:TEMP\fraudshield-round3-components.cjs"
git diff -- Front-end/src/features/transactions/_components/transaction-form.tsx
```

- **tsc PASS, exit 0**, không có thông báo lỗi/warning. `--prefix` không đổi thư mục tìm tsconfig nên chạy tại `Front-end`.
- **Script test.cjs PASS, exit 0:** 16 cặp tương phản; kiểm tĩnh CSS/hex TSX; 10 nhánh health; 7 đầu vào chọn mode; 14 tổ hợp route/role và chuẩn hoá roundtrip; 5 đối chiếu payload/submission với HEAD bằng AST in chuẩn hoá whitespace/trailing comma.
- **Script components.cjs PASS, exit 0:** render component thật với hook/JSX giả lập; kiểm copy/aria/đổi mode và giữ lựa chọn khi AI thay đổi; 4 lần submit giả (retry, đổi body, timestamp); luật dirty→confirm→Huỷ và mở lại→xác nhận. `analyzeTransaction`/`savePolicy` đều là hàm mock trong bộ nhớ; không request/DB thật.
- `git diff` đã đọc vùng onSubmit: request/body/UUID/call giữ nguyên; thêm `if (busy) return`, `onBusyChange(true/false)` và định dạng. Không mô tả toàn handler là nguyên văn không đổi.
- Các lần thử harness ban đầu gặp Node spawn git EPERM, so sánh trailing comma, lỗi escape PowerShell và children JSX là string thay vì mảng. Đã sửa harness, đọc baseline bằng PowerShell ra `%TEMP%`, chạy lại cả hai script PASS. Đây là lỗi công cụ/harness, không phải lỗi sản phẩm hay test flaky. Không che các lần chạy lỗi; kết quả cuối đã xác nhận độc lập.

### Bằng chứng trình duyệt được tiếp nhận

**Nguồn: Điều phối – trình duyệt, 19/11/2026.**

- Desktop **1366px**: menu ngang một hàng, ba nhóm **Vận hành / Cấu hình / Quản trị**, active pill xanh nhạt, badge **81**, chip môi trường + user + Đăng xuất bên phải, thương hiệu xanh dương. Tổng quan có **129 giao dịch / 48 cho phép / 62 Cần kiểm tra (REVIEW) / 81 cảnh báo mở**. Panel báo **“ASP.NET Core API · Đã kết nối”** màu xanh; dòng **“BLOCK (chấm điểm cũ, chỉ lịch sử): 19”** và **“BLOCK ≠ gian lận xác nhận”** hiện diện.
- Mobile **375px**: Menu mở ngăn dọc đủ **7 mục + badge**; Esc đóng và `aria-expanded=false`. Ba route `#/transactions`, `#/alerts`, `#/rules` có **scrollWidth = innerWidth = 375** sau sửa BUG-04; trước sửa scrollWidth **687**. H1 sau đổi trang có outline none sau sửa BUG-03.
- Tablet **820px**: menu cuộn ngang **không scrollbar**, mép phải mờ sau sửa BUG-05.
- **Chưa có kiểm browser mới** cho ghi chú/default AI trong Form khi AI tắt, API tắt để thấy Mất kết nối, và tạo giao dịch thật. Mock bên dưới chỉ bổ sung tầng logic, không thay các kiểm tra này. Bằng chứng modal Esc/restore, Analyst/audit và Huỷ confirm luật của Vòng 2 giữ nguyên nguồn lịch sử, không tự coi là đã chạy lại sau thay shell.

### Tương phản WCAG từ token thực tế

Script lấy màu từ `Front-end/src/styles.css :root` hiện tại; đối chiếu selector đang dùng, không lấy hex từ bảng thiết kế. Mọi cặp dưới đây là chữ thường, ngưỡng **4,5:1**. Mẫu số dùng nền đục; chưa đo pixel/computed style, opacity disabled hoặc lớp phủ thực tế.

| Vị trí / cặp token | Chữ / nền đã resolve | Tỉ lệ | Kết quả |
|---|---|---|---|
| Primary: surface / blue-600 | #ffffff / #2563eb | 5,17:1 | PASS |
| Primary hover: surface / blue-700 | #ffffff / #1d4ed8 | 6,70:1 | PASS |
| Nav active: nav-active-text / nav-active-bg | #1e40af / #dbeafe | 7,15:1 | PASS |
| Nav hover: blue-700 / nav-hover | #1d4ed8 / #eff6ff | 6,16:1 | PASS |
| Nav thường: nav-text / nav-bg | #1d2939 / #ffffff | 14,70:1 | PASS |
| ALLOW: allow-text / allow-bg | #047857 / #ecfdf5 | 5,21:1 | PASS |
| REVIEW: review-text / review-bg | #92400e / #fffbeb | 6,84:1 | PASS |
| BLOCK: block-text / block-bg | #be123c / #fff1f2 | 5,72:1 | PASS |
| Chip môi trường: env-text / env-bg | #0369a1 / #f0f9ff | 5,57:1 | PASS |
| Muted / page | #49576a / #f6f8ff | 6,93:1 | PASS |
| Muted / page-end | #49576a / #eff6ff | 6,76:1 | PASS |
| Muted / surface | #49576a / #ffffff | 7,36:1 | PASS |
| Muted / indigo-50 (helper) | #49576a / #eef2ff | 6,58:1 | PASS |
| .analysis-mode-note: amber-700 / amber-50 | #92400e / #fffbeb | 6,84:1 | PASS |
| Link BLOCK lịch sử: blue-700 / surface | #1d4ed8 / #ffffff | 6,70:1 | PASS |
| Badge nav: amber-700 / amber-100 | #92400e / #fef3c7 | 6,37:1 | PASS |

Đo thêm hai đầu nền trang cho muted vì trang dùng gradient. Chip môi trường thực dùng **sky-50**, không lấy nhầm sky-100; bởi vậy số đo **5,57** khác số 5,17 ghi cho sky-100 ở tài liệu cũ. Primary hiện là màu đặc. Tương phản API connected/disconnected dùng cùng cặp mint/rose như badge, checking dùng muted/page. Không tuyên bố đã kiểm đủ mọi màu/trạng thái của ứng dụng chỉ từ 16 cặp này.

### Bảng test case Vòng 3

“CHƯA KIỂM ĐỦ” có nghĩa đã rà tĩnh/đạt một phần nhưng còn thiếu bước nghiệm thu được ghi rõ; không có TC FAIL sản phẩm đã xác nhận. Đường dẫn rút gọn App/CSS/Form/Common/Rules như các vòng trước, số dòng dưới đây thuộc working tree hiện tại.

| TC | AC / hồi quy | Bước, dữ liệu và kỳ vọng | Kết quả | Bằng chứng / giới hạn |
|---|---|---|---|---|
| V3-01 | AC-09.1, BR-06/08 | Parse root/alias; ≥4 họ nhấn, không hex TSX; đo 16 cặp ≥4,5 | PASS (N/S) | Có indigo/sky/amber/mint/rose và blue; quét toàn src/**/*.tsx không hex; không tham chiếu teal ngoài root |
| V3-02 | AC-09.2 | Panel/control/modal/pill: 16/10/20/999px, bóng nhiều lớp, nền gradient; xem padding và độ mềm trên modal/form | CHƯA KIỂM ĐỦ | S: CSS:71–88, panel/modal/space; C tổng quan có màu mới; chưa quan sát modal/form/computed spacing |
| V3-03 | AC-09.3 | Hover/active 150–250ms, disabled/busy không nâng; modal/toast hiện đủ; bật reduce rồi kiểm spinner/toggle | CHƯA KIỂM ĐỦ | S: 150/220ms, fine pointer hover, không transition all, animation và reduce cuối file PASS; chưa bật reduced-motion trên browser |
| V3-04 | AC-09.4, AC-10.3 | Kiểm bốn tone indigo/mint/amber/sky và chart token; menu active bo tròn theo thiết kế mới | PASS (S/C) | App tone + CSS stat-card/icon, chart aliases; C bốn thẻ/menu pill; sidebar gradient cũ đã được US-13 thay thế |
| V3-05 | AC-09.5 | Badge/chip/tab/toggle/input bo tròn pastel, default/focus/invalid/disabled | CHƯA KIỂM ĐỦ | S selector/alias còn đủ; N badge/chip contrast PASS; chưa kiểm đủ trạng thái control trong browser |
| V3-06 | AC-09.6 | 375/768/1280px, zoom 200%, bảng/modal không tràn; build xanh | CHƯA KIỂM ĐỦ | C 375px ba route đạt; B build xanh; N tsc đạt; 768/1280/zoom/modal chưa có chứng cứ |
| V3-07 | AC-10.1 | Đọc nguồn bốn thẻ và target; mẫu 129/48/62/81; REVIEW dùng stats.review | PASS (S/C) | App:795/803/811/819; targets all/ALLOW/REVIEW/alerts đúng, C số/nhãn đúng; click/Tab/Enter thật chưa chạy lại |
| V3-08 | AC-10.2 | BLOCK link lịch sử `decision=BLOCK`, số 19; rà 0/pending/lỗi và disclaimer luôn hiện | PASS (S/C) | App:960–968 dùng stats.block, 0 không bị ẩn, pending/error là —; C thấy 19/disclaimer; click và data biên chỉ rà tĩnh |
| V3-09 | AC-10.3, BR-07 | Không rose ở bốn thẻ chính; REVIEW amber, openAlerts sky; BLOCK badge vẫn rose | PASS (S/C) | Mảng tone blue/green/amber/sky; CSS decision aliases; C bốn thẻ mới |
| V3-10 | AC-11.1 | Gọi health khi overview/refresh; pending→200 healthy; unhealthy/500/network/JSON hỏng→disconnected; rời trang abort, không polling/token | PASS (N/S/C một trạng thái) | 10 ca effect thật: healthy, unhealthy, 500, 201, network, null, JSON hỏng, abort success/reject, trang khác; C chỉ connected. Không có browser API tắt |
| V3-11 | AC-11.2 | Kiểm featureSchemaVersion có bắt buộc không | N/A | AC tùy chọn; Design §10.3 chủ ý không render; không phải lỗi |
| V3-12 | AC-12.1 | Mở mới Ready→Hybrid; Offline/Failed/rỗng/ready/null/undefined→RulesOnly; copy và aria-describedby đúng | PASS (N/S) | 7 input trên biểu thức App:1266; Form mock kiểm đúng copy Unicode/note/aria; chưa xem form AI tắt trên browser |
| V3-13 | AC-12.2, BR-01/09 | Offline đổi Hybrid vẫn có note; AI Ready/Offline không reset lựa chọn; retry payload/id giữ nguyên | PASS (N/S) | Component thật với hooks mock PASS; không effect reset. AST 5 đối chiếu HEAD + 4 submit giả; không chứng nhận backend fallback/409 thật |
| V3-14 | AC-13.1 | Admin ba nhóm/bảy mục, một chip + user/logout; Analyst chỉ hai nhóm/sáu mục; bỏ sidebar | PASS (S/C) | C desktop/mobile Admin đủ mục; S Quản trị chỉ Admin, user div tĩnh; sticky chỉ có bằng chứng CSS, chưa test cuộn |
| V3-15 | AC-13.2 | Hash/F5/Back/Forward; aria-current duy nhất; Analyst audit; badge 0/12/100 đọc đủ số; chọn trang focus H1 | CHƯA KIỂM ĐỦ | N 14 route/role roundtrip, S aria/permission/badge, C badge 81/H1; F5/Forward, badge biên và activeElement toàn route chưa thực thi |
| V3-16 | AC-13.3 | Default/hover/active/focus/active+focus, pill xanh, giảm motion | CHƯA KIỂM ĐỦ | C active pill đúng; S transition/tokens; N active contrast 7,15; chưa nhìn hover/focus ring khi nav cuộn |
| V3-17 | AC-13.4 | Menu ≤768 expanded/controls; Esc về nút; chọn mục đóng; Tab không vào ngăn đóng; resize; 375..1151 và zoom | CHƯA KIỂM ĐỦ | C 375 mở 7 mục, Esc expanded=false, 820 cuộn; S đúng ID, display:none, Esc.focus và matchMedia cleanup; thiếu Tab/resize/zoom/các biên |
| V3-18 | AC-13.5 | Rà main margin-left=0, width 100%, content max 1440 căn giữa; bảng cuộn riêng | PASS (S/C giới hạn) | CSS:2533–2542, mobile padding16; C ba route 375 không tràn; không tuyên bố mọi đích focus không bị sticky che |
| V3-19 | AC-14.1 | Brand/primary blue-600, hover blue-700; rà các override; đo chữ trắng | PASS (N/S/C) | CSS:28/29/45 và 2196–2203; 5,17/6,70; C thương hiệu blue |
| V3-20 | AC-14.2 | Topbar trắng, logo/ring blue, shadow, sticky, modal trên topbar khi mở | CHƯA KIỂM ĐỦ | S nền trắng để tương phản ổn định, z-index20 dưới overlay50, ring blue; C thanh trắng; chưa kiểm cuộn/modal/focus thực tế |
| V3-21 | AC-14.3, BR-07/08 | Giữ đa sắc/decision/disclaimer; rà teal render, transition/reduce; đo badge/chip/helper/link | PASS (N/S) | 16 cặp đạt; ALLOW mint/REVIEW amber/BLOCK rose, teal chỉ còn khai báo root; chưa phải đo pixel/opacity mọi trạng thái |
| V3-22 | AC-14.4 | Đăng nhập desktop/mobile: logo/nút/link blue, story blue đậm; validation/loading/focus | CHƯA KIỂM ĐỦ | S login-story/sidebar alias đã blue, login focus trắng và primary blue; chưa có browser đăng nhập mới |
| V3-23 | US-01/04 routing | Hai role × bảy hash: valid/all, BLOCK page2, alerts special search, audit, foo, query sai, Unicode/overflow; serialize roundtrip | PASS (N) | 14 trường hợp trên readRoute/routeHash thật, Analyst audit→overview, query sai→rỗng/page1; không thay F5/history DOM |
| V3-24 | US-01 aria/quyền/logout | Rà aria-current theo page; audit menu/GET/render Admin; user không handler; logout button riêng | PASS (S) | App:645/660/705 và guards; C nút riêng hiện diện; chưa click avatar/logout sau đổi shell, không nâng thành PASS tương tác |
| V3-25 | US-05 modal Esc/focus | Idle Esc/backdrop đóng, busy chặn; Tab trap/restore; body lock; Confirm ưu tiên Huỷ | CHƯA KIỂM ĐỦ | Common:98–188/206/268 còn inert/trap/restore/busy; C Vòng 2 Esc+restore Form đạt, chưa chạy lại đủ modal sau shell mới |
| V3-26 | US-05/BR-01 payload, submission | So HEAD request/body/ref/if/call; retry cùng body, đổi merchant, timestamp rỗng/có, finally busy | PASS (N/S) | 5 so sánh AST khớp; mock 4 submit: cùng UUID khi retry, UUID mới khi body đổi, VND/amount/mode/timestamp đúng; không POST thật/409 |
| V3-27 | US-06 ConfirmDialog luật | Sửa burstWindowSeconds 60→90 từ v2; submit chỉ mở; Huỷ=0 lưu; mở lại xác nhận=1 mock save | PASS (N/S) | Handler Rules thật PASS; copy phiên bản N+1, canEdit/dirty/signal/busy; Common confirming ref còn; chưa DOM/doubleclick/POST thật |
| V3-28 | US-02/03/04 hồi quy trạng thái | Heading Refresh/CSV/Tạo; lỗi đổi trang; refresh giữ filter, pending và lỗi; row keyboard/pagination biên | CHƯA KIỂM ĐỦ | S nút/handlers/hash/reset error/abort còn; C 375 bảng không tràn; chưa chạy lại race GET, CSV download, row keyboard và biên dữ liệu |
| V3-29 | US-07/08 hồi quy tĩnh | Rà tabs VND/cá nhân/ULB, chip user→transactions search, audit action/actor và quyền | PASS (S) | Logic liên quan còn trong code; các Node/browser cũ giữ nguồn Vòng 1–2; không nhận đã chạy lại keyboard AI, chip click hoặc audit filter ở Vòng 3 |
| V3-30 | US-03/05..08 disclaimer | Đọc BLOCK≠fraud, giới hạn latency, dữ liệu nhập/HMAC, timestamp; không đổi payload backend trong nhiệm vụ | PASS (S) | App/Form/Common/Rules và đối chiếu lịch sử; disclaimer BLOCK hiện trực tiếp; backend Hybrid/AI ngoài phạm vi test vòng này |
| V3-31 | BUG-03 | Đổi trang sau thao tác bàn phím, H1 vẫn nhận focus nhưng outline none; control giữ ring | PASS (S/C) | CSS:1713–1715 override hẹp; C H1 outline none sau đổi trang; ĐÃ ĐÓNG |
| V3-32 | BUG-04 | 375px mở transactions/alerts/rules, so scrollWidth và innerWidth | PASS (N/S/C) | CSS:564–566 contain:paint; C trước687, sau 375=375 cả ba route; ĐÃ ĐÓNG |
| V3-33 | BUG-05 | 820px nav cuộn riêng không scrollbar, mép phải mờ; bảo toàn menu | PASS (N/S/C) | CSS:2786–2798 scrollbar-width:none, webkit scrollbar display:none, mask; C thấy đúng; ĐÃ ĐÓNG |

### Kết quả logic và rà tĩnh chi tiết

- `/health` tại `App.tsx:391–415`: effect phụ thuộc `[page, revision]`, overview mới fetch, `setApiHealth("checking")` trước request, chỉ HTTP **200 + object status healthy** kết nối; null/status khác/JSON lỗi/non-200/network đều mất kết nối. Fetch chỉ có `signal`, không token; cleanup abort, guard signal/currentPage ngăn response cũ. Không timer/polling trong effect này (polling AlertQueue là nghiệp vụ cũ riêng). `load` tăng revision và loading Refresh bao gồm health (`App.tsx:605`). UI `role=status`, live polite và đủ ba copy tại `App.tsx:927–936`. Mock kiểm cleanup trước resolve/reject không thêm disconnected. Chưa giả lập React StrictMode hoặc browser API tắt.
- N4: biểu thức App chỉ so chính xác `Ready`; Form `useState(mode)` (`:23`), không useEffect reset. Ghi chú `:193–198` được kiểm đúng cả dấu/Unicode và nối select qua `aria-describedby`; Offline→chọn Hybrid vẫn có note; AI đổi Ready rồi Offline giữ lựa chọn Hybrid. Không có disabled Hybrid giả.
- Payload `Form:41–66`: userId, amount số, currency VND, merchant/category/country, deviceId/ipAddress, mode và timestamp có điều kiện không đổi so HEAD. `submission` ref giữ body/id, lỗi không xoá; cùng body dùng ID cũ, đổi merchant/timestamp sinh ID mới. Busy callback về false sau lỗi mock. Không kiểm roundtrip idempotency/409, native constraints/timezone browser hoặc ghi giao dịch thật.
- CSS: chỉ token teal tương thích ở root; không selector/declaration ngoài root tham chiếu teal, không `transition: all`, không hex hardcode trong TSX. Cuối AST stylesheet là duy nhất khối reduced-motion liên quan cuối file, tắt animation/transition và hover transform nhưng không reset transform toggle toàn cục. Màu BR-07 dùng alias mint/amber/rose. Đây là kiểm code/tokens, chưa phải chứng nhận motion/focus/cascade trên mọi trạng thái render.
- N1: App:795–825 đúng total/allow/review/openAlerts; target REVIEW và ALLOW theo decision tương ứng, cảnh báo mở→alerts; tone chính không rose. Link lịch sử App:960 có href `#/transactions?decision=BLOCK`; stats.block 0 vẫn hiển thị và loading/error dùng —, không cộng BLOCK vào REVIEW. Disclaimer ngoài details luôn hiện.
- Menu: expanded/controls trỏ đúng nav; một DOM nav, group Quản trị phụ thuộc Admin. Esc trong nav mở gọi đóng + `menuButton.focus()` (`App.tsx:674–679`); chọn mục đóng + focus heading. MatchMedia cleanup khi resize; mobile ngăn đóng display:none. Chỉ rà tĩnh phần trả focus/resize, bằng chứng Esc mới xác nhận đóng và expanded=false, không tự suy ra activeElement.
- Modal/Common giữ xử lý Escape có busy guard, capture event, focus trap/inert/body lock và cleanup restore opener/H1; ConfirmDialog initialFocus=cancel và ref chống xác nhận trùng. Node luật chỉ kiểm bước xác nhận/Huỷ và số mock call, không chứng minh focus/native validation hoặc chống doubleclick trên DOM.

### Re-test BUG-03/04/05 và lỗi mới

| Lỗi | Mức độ / vị trí hiện tại | Tái hiện cũ / kỳ vọng / xác minh | Trạng thái và đề xuất |
|---|---|---|---|
| BUG-03 — H1 có viền focus sau đổi trang | Minor · `Front-end/src/styles.css:1713`, đường focus `Front-end/src/App.tsx:248/714` | Chọn trang bằng bàn phím, H1 có viền như control; kỳ vọng vẫn nhận focus nhưng không outline. S/N kiểm selector :focus và :focus-visible outline:none; C thấy H1 outline none sau chuyển trang | **ĐÃ ĐÓNG**. Override hẹp đã có; giữ focus H1 và ring control, không cần sửa thêm trong nhiệm vụ này. Liên quan hiện tượng BUG-01 lịch sử, không đếm hai lỗi mở |
| BUG-04 — Bảng đẩy rộng viewport mobile | Major · `Front-end/src/styles.css:564` | 375px, vào transactions/alerts/rules: trước sửa scrollWidth687; kỳ vọng chỉ khung bảng cuộn. CSS hiện `overflow:auto; contain:paint`; C cả ba route sau sửa scrollWidth=innerWidth=375 | **ĐÃ ĐÓNG**. Giữ containment; cần bổ sung keyboard ring/zoom ở bảng trong checklist còn thiếu, không suy từ hết tràn sang đủ accessibility |
| BUG-05 — Scrollbar tablet lộ, thiếu mép mờ | Minor · `Front-end/src/styles.css:2786` | 820px xem menu ngang; kỳ vọng cuộn riêng, không scrollbar, mép phải mờ theo yêu cầu điều phối. CSS có cả standard/webkit scrollbar và mask; C xác nhận đúng ở 820px | **ĐÃ ĐÓNG**. Giữ mask ở 769–1150; còn kiểm Tab tới mục cuối/focus không bị mask cắt trong TC V3-17 |

BUG-03/04/05 là định danh do điều phối giao để re-test; mức độ ở đây là phân loại Tester theo tác động đã mô tả. Không có log exception; bằng chứng là selector + số đo/quan sát browser do điều phối báo. **Không có BUG mới đã xác nhận**, nên không tạo mã lỗi từ các phần chưa chạy.

### Độ phủ, phần chưa kiểm và kết luận

Tất cả AC-09.1..09.6, AC-10.1..10.3, AC-11.1..11.2, AC-12.1..12.2, AC-13.1..13.5, AC-14.1..14.4 đều có TC truy vết trong V3-01..22. AC-11.2 N/A đúng tính tùy chọn. Các ca V3-23..30 bảo vệ luồng cũ; V3-31..33 xác nhận sửa lỗi. Độ phủ thiết kế không đồng nghĩa hoàn thành nghiệm thu.

Cần điều phối/QA kiểm tiếp các phần chưa có bằng chứng:

1. **Browser Form AI tắt:** mở mới mặc định RulesOnly + note đúng vị trí/copy, đổi Hybrid note còn; AI đổi khi form mở không reset. Logic mock đã đạt, hiển thị/focus thực chưa xác nhận.
2. **Browser API tắt:** overview hiển thị Mất kết nối; refresh pending rồi recovery; rời trang khi health pending không cập nhật sai. Mock đã đạt các nhánh lỗi nhưng không thay quan sát render/network.
3. **Giao dịch thật/luật thật:** payload roundtrip, retry/idempotency/409, busy/doubleclick và confirm POST trong môi trường dữ liệu kiểm thử do điều phối chọn. Vòng này cố ý không ghi DB dev, không đánh dấu FAIL vì chưa chạy.
4. Viewport biên 520/768/769/850/1150/1151/1280, zoom 200%, tên/chip dài/màn hình thấp; modal/table/tab không tràn/cắt focus; sticky không che heading/control. Hiện chỉ có 375/820/1366 trong phạm vi C đã nêu.
5. F5/Forward/history đầy đủ, badge0/12/>99 và AT đọc đủ số; Menu Tab/Shift+Tab/resize/return-focus thực; các control hover/active/focus/disabled/invalid và reduced-motion OS; đăng nhập đồng bộ trên browser.
6. Modal trap/restore/body-lock/busy đủ năm modal, Confirm luật/Hybrid, CSV/row keyboard/pagination biên, refresh race và AI tabs/network/audit tương tác. Các thiếu sót Vòng 2 không tự biến mất chỉ vì đổi visual hoặc tsc xanh.

**Kết luận: CHƯA ĐỦ BẰNG CHỨNG NGHIỆM THU TOÀN BỘ US-09..US-14 VÀ HỒI QUY US-01..08.** Có thể chuyển kết quả kiểm tĩnh/mock và ba lỗi đã đóng cho QA; chưa có lỗi sản phẩm mới cản trở trong phần đã kiểm. TypeScript PASS, build đầy đủ XANH theo điều phối và các số đo tương phản đạt không thay thế các ca trình duyệt/API chưa thực thi. Không mở rộng sang backend/Python hay tự chạy server để lấp phần thiếu.

### Lịch sử thực hiện Vòng 3

- **19/11/2026 — Vòng 3 · Người thực hiện: Codex** — thiết kế 33 TC, đọc code/diff và báo cáo lịch sử, chạy tsc/Node từ script ngoài repo, đo 16 cặp tương phản, mock health/mode/form/confirm và route, tiếp nhận bằng chứng **Điều phối – trình duyệt**, đóng BUG-03/04/05, ghi rõ giới hạn/chưa chạy. File duy nhất chủ động sửa trong repo: `docs/team/04-test-report.md`.
