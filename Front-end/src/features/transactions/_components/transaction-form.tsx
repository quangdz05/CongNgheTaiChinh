import { LoaderCircle, ScanLine } from "lucide-react";
import { useRef, useState } from "react";
import { Modal } from "../../../components/common";
import { money, type Evaluation } from "../../../shared/services/api";
import { transactionConstraints } from "../_schema/schema";
import { analyzeTransaction } from "../_services/services";
export function TransactionForm({
  mode,
  aiStatus,
  onClose,
  onSuccess,
  onBusyChange,
}: {
  mode: string;
  aiStatus: string;
  onClose: () => void;
  onSuccess: (t: Evaluation) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [amount, setAmount] = useState(""),
    [analysisMode, setAnalysisMode] = useState(mode);
  const submission = useRef<{ body: string; id: string } | null>(null);
  return (
    <Modal
      title="Tạo giao dịch mới"
      labelledBy="create-transaction-title"
      busy={busy}
      onClose={onClose}
    >
      <p className="helper">Nhập thông tin để tạo và phân tích giao dịch.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (busy) return;
          setBusy(true);
          onBusyChange(true);
          setError("");
          const request = {
            userId: f.get("userId"),
            amount: Number(amount),
            currency: "VND",
            merchant: f.get("merchant"),
            category: f.get("category"),
            country: f.get("country"),
            deviceId: f.get("device"),
            ipAddress: f.get("ip"),
            mode: analysisMode,
            ...(f.get("timestamp")
              ? {
                  timestamp: new Date(String(f.get("timestamp"))).toISOString(),
                }
              : {}),
          };
          const body = JSON.stringify(request);
          if (submission.current?.body !== body)
            submission.current = { body, id: crypto.randomUUID() };
          try {
            onSuccess(
              await analyzeTransaction({
                ...request,
                id: submission.current.id,
              }),
            );
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
            onBusyChange(false);
          }
        }}
      >
        <fieldset disabled={busy} className="transaction-fields">
          <legend>Thông tin giao dịch</legend>
          <div className="form-grid">
            <label>
              Người dùng
              <input
                name="userId"
                placeholder="Nhập mã người dùng"
                maxLength={80}
                required
              />
            </label>
            <label>
              Số tiền VND
              <input
                aria-describedby="amount-preview"
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Nhập số tiền"
                step="1"
                min={transactionConstraints.amount.min}
                max={transactionConstraints.amount.max}
                required
              />
              <small id="amount-preview">
                {amount !== "" && Number.isFinite(Number(amount))
                  ? `= ${money(Number(amount))}`
                  : "Nhập số tiền bằng VND"}
              </small>
            </label>
            <label>
              Merchant
              <input
                name="merchant"
                placeholder="Nhập tên đơn vị nhận tiền"
                required
                maxLength={80}
              />
            </label>
            <label>
              Nhóm merchant
              <select name="category">
                {[
                  ["grocery", "Tạp hoá"],
                  ["electronics", "Điện tử"],
                  ["travel", "Du lịch"],
                  ["jewelry", "Trang sức"],
                  ["crypto", "Tiền mã hoá"],
                  ["gambling", "Cờ bạc"],
                  ["other", "Khác"],
                ].map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Thời gian giao dịch
              <input
                aria-describedby="timestamp-help"
                name="timestamp"
                type="datetime-local"
                step="1"
              />
            </label>
          </div>
        </fieldset>
        <fieldset disabled={busy} className="transaction-fields">
          <legend>Thông tin truy cập</legend>
          <div className="form-grid">
            <label>
              Quốc gia
              <input
                name="country"
                defaultValue="VN"
                pattern={transactionConstraints.countryPattern}
                required
              />
            </label>
            <label>
              Thiết bị
              <input
                name="device"
                placeholder="Nhập mã thiết bị"
                required
                maxLength={100}
              />
            </label>
            <label>
              Địa chỉ IP
              <input
                name="ip"
                placeholder="Ví dụ: 192.0.2.10"
                required
                maxLength={45}
              />
            </label>
          </div>
        </fieldset>
        <fieldset disabled={busy} className="transaction-fields">
          <legend>Cách phân tích</legend>
          <div className="form-grid">
            <label>
              Cách phân tích
              <select
                aria-describedby={
                  aiStatus !== "Ready" ? "analysis-mode-note" : undefined
                }
                value={analysisMode}
                onChange={(e) => setAnalysisMode(e.target.value)}
              >
                <option value="RulesOnly">Chỉ dùng luật (RulesOnly)</option>
                <option value="Hybrid">Luật kết hợp AI (Hybrid)</option>
              </select>
            </label>
          </div>
          {aiStatus !== "Ready" && (
            <p id="analysis-mode-note" className="analysis-mode-note">
              AI chưa sẵn sàng — giao dịch Hybrid sẽ giữ quyết định luật và
              chuyển ALLOW thành REVIEW.
            </p>
          )}
        </fieldset>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <details className="helper">
          <summary>Lưu ý dữ liệu</summary>{" "}
          <p id="timestamp-help">
            Để trống để lấy thời gian hiện tại; nhập theo giờ trên máy của bạn.
            Có thể nhập đến giây; các giao dịch cùng thời điểm không được tính
            là chuỗi.
          </p>
          <p>
            Khi lưu, giao dịch được phân tích và thêm vào danh sách. Kết quả
            REVIEW hoặc BLOCK sẽ tạo cảnh báo. Không nhập thông tin tài khoản
            hoặc thẻ thật. Thiết bị và IP được HMAC trước khi lưu. Các trường
            thiết bị, IP và quốc gia là dữ liệu bạn cung cấp để thử nghiệm, chưa
            được hệ thống xác minh là thông tin truy cập thật.
          </p>
        </details>
        <div className="actions modal-actions">
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={onClose}
          >
            Huỷ
          </button>
          <button className="button primary" disabled={busy}>
            {busy ? (
              <LoaderCircle className="spin" size={17} />
            ) : (
              <ScanLine size={17} />
            )}{" "}
            {busy ? "Đang tạo giao dịch…" : "Tạo và phân tích giao dịch"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
