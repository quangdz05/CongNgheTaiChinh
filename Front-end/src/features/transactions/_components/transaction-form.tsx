import { LoaderCircle, ScanLine, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  FieldError,
  Modal,
  describeFieldErrors,
} from "../../../components/common";
import {
  ApiError,
  api,
  evaluationModes,
  money,
  type Evaluation,
  type Policy,
} from "../../../shared/services/api";
import {
  cardChannels,
  commonCountries,
  demoScenarios,
  emptyDraft,
  looksLikeRealCardNumber,
  merchantCategories,
  realCardMessage,
  transactionConstraints,
  transactionFieldLabels,
  type TransactionDraft,
} from "../_schema/schema";
import { analyzeTransaction } from "../_services/services";

/** Bản nháp giữ trong sessionStorage để khôi phục sau khi phiên đăng nhập hết hạn. */
export const transactionDraftKey = "fs-transaction-draft";
export function hasTransactionDraft() {
  return !!sessionStorage.getItem(transactionDraftKey);
}
export function clearTransactionDraft() {
  sessionStorage.removeItem(transactionDraftKey);
}
function readDraft(canOverride: boolean): TransactionDraft {
  try {
    const raw = sessionStorage.getItem(transactionDraftKey);
    if (raw) {
      const draft = {
        ...emptyDraft(),
        ...(JSON.parse(raw) as Partial<TransactionDraft>),
      };
      // Bản nháp cũ có thể còn chế độ do người dùng chọn; Analyst luôn theo chính sách.
      return canOverride ? draft : { ...draft, mode: "" };
    }
  } catch {
    /* Bản nháp hỏng: bắt đầu lại. */
  }
  return emptyDraft();
}
const pad = (n: number) => String(n).padStart(2, "0");
const localNow = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};
const countryTitle =
  "Mã quốc gia ISO gồm 2 chữ cái in hoa, ví dụ US, GB, VN. Chữ thường được tự chuyển thành chữ hoa.";

export function TransactionForm({
  canOverride,
  aiStatus,
  onClose,
  onSuccess,
  onBusyChange,
}: {
  /** Admin được chỉ định chế độ khác chính sách (ghi nhận là "Admin chỉ định riêng"). */
  canOverride: boolean;
  aiStatus: string;
  onClose: () => void;
  onSuccess: (t: Evaluation) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({}),
    [draft, setDraft] = useState<TransactionDraft>(() =>
      readDraft(canOverride),
    ),
    [restored] = useState(hasTransactionDraft),
    [policyMode, setPolicyMode] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    api<Policy>("/rules", { signal: controller.signal })
      .then((p) => setPolicyMode(p.evaluationMode ?? "RulesOnly"))
      .catch(() => {
        if (!controller.signal.aborted) setPolicyMode("");
      });
    return () => controller.abort();
  }, []);
  const effectiveMode = draft.mode || policyMode || "";
  const policyLabel =
    policyMode === null
      ? "đang tải…"
      : policyMode
        ? (evaluationModes[policyMode] ?? policyMode)
        : "chưa đọc được chính sách";
  const submission = useRef<{ body: string; id: string } | null>(null);
  const maxTime = localNow();
  useEffect(() => {
    const blank = JSON.stringify(emptyDraft(draft.mode));
    if (JSON.stringify(draft) === blank) clearTransactionDraft();
    else sessionStorage.setItem(transactionDraftKey, JSON.stringify(draft));
  }, [draft]);
  const update = <K extends keyof TransactionDraft>(
    key: K,
    value: TransactionDraft[K],
  ) => {
    setDraft((d) => ({ ...d, [key]: value }));
    if (fieldErrors[key])
      setFieldErrors((errors) => {
        const next = { ...errors };
        delete next[key];
        return next;
      });
  };
  const cardIsReal = looksLikeRealCardNumber(draft.cardId);
  const errorsFor = (key: string) =>
    key === "cardId" && cardIsReal ? [realCardMessage] : fieldErrors[key];
  const describedBy = (key: string, ...help: string[]) =>
    [...help, errorsFor(key)?.length ? `tx-${key}-error` : ""]
      .filter(Boolean)
      .join(" ") || undefined;
  const invalid = (key: string) => (errorsFor(key)?.length ? true : undefined);
  const close = () => {
    clearTransactionDraft();
    onClose();
  };
  return (
    <Modal
      title="Tạo giao dịch thẻ mới"
      labelledBy="create-transaction-title"
      busy={busy}
      onClose={close}
    >
      <p className="helper">
        Nhập thông tin giao dịch thẻ tín dụng (USD) để tạo và phân tích.
      </p>
      {restored && (
        <p className="notice" role="status">
          Đã khôi phục bản nháp chưa gửi của bạn.
        </p>
      )}
      <div
        className="demo-fill"
        role="group"
        aria-label="Điền mẫu kịch bản demo"
      >
        <span>
          <Wand2 size={15} aria-hidden="true" /> Điền mẫu:
        </span>
        {demoScenarios.map((s) => (
          <button
            key={s.key}
            type="button"
            className="button chip-button"
            disabled={busy}
            onClick={() => {
              setDraft((d) => ({ ...d, ...s.build(), timestamp: "" }));
              setFieldErrors({});
              setError("");
            }}
          >
            {s.label}
          </button>
        ))}
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          if (cardIsReal) {
            setError(realCardMessage);
            return;
          }
          if (draft.timestamp && new Date(draft.timestamp) > new Date()) {
            setFieldErrors({
              timestamp: ["Thời gian giao dịch không được ở tương lai."],
            });
            setError("Thời gian giao dịch không được ở tương lai.");
            return;
          }
          setBusy(true);
          onBusyChange(true);
          setError("");
          setFieldErrors({});
          const request = {
            userId: draft.userId.trim(),
            amount: Number(draft.amount),
            currency: transactionConstraints.currency,
            merchant: draft.merchant.trim(),
            category: draft.category,
            country: draft.country.trim().toUpperCase(),
            deviceId: draft.deviceId.trim(),
            ipAddress: draft.ipAddress.trim(),
            cardId: draft.cardId.trim(),
            channel: draft.channel,
            threeDsVerified:
              draft.channel === "CARD_NOT_PRESENT" && draft.threeDsVerified,
            merchantCountry: draft.merchantCountry.trim().toUpperCase(),
            ...(draft.mode ? { mode: draft.mode } : {}),
            ...(draft.timestamp
              ? { timestamp: new Date(draft.timestamp).toISOString() }
              : {}),
          };
          const body = JSON.stringify(request);
          if (submission.current?.body !== body)
            submission.current = { body, id: crypto.randomUUID() };
          try {
            const result = await analyzeTransaction({
              ...request,
              id: submission.current.id,
            });
            clearTransactionDraft();
            onSuccess(result);
          } catch (e) {
            if (e instanceof ApiError) {
              setFieldErrors(e.fieldErrors);
              setError(
                describeFieldErrors(
                  e.fieldErrors,
                  transactionFieldLabels,
                  e.message,
                ),
              );
            } else setError((e as Error).message);
          } finally {
            setBusy(false);
            onBusyChange(false);
          }
        }}
      >
        <datalist id="country-codes">
          {commonCountries.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </datalist>
        <fieldset disabled={busy} className="transaction-fields">
          <legend>Thông tin giao dịch</legend>
          <div className="form-grid">
            <label>
              Chủ thẻ (mã người dùng)
              <input
                name="userId"
                placeholder="Nhập mã người dùng"
                maxLength={80}
                required
                value={draft.userId}
                aria-invalid={invalid("userId")}
                aria-describedby={describedBy("userId")}
                onChange={(e) => update("userId", e.target.value)}
              />
              <FieldError id="tx-userId-error" messages={errorsFor("userId")} />
            </label>
            <label>
              Số tiền USD
              <input
                type="number"
                value={draft.amount}
                onChange={(e) => update("amount", e.target.value)}
                placeholder="Nhập số tiền"
                step="0.01"
                min={transactionConstraints.amount.min}
                max={transactionConstraints.amount.max}
                required
                aria-invalid={invalid("amount")}
                aria-describedby={describedBy("amount", "amount-preview")}
              />
              <small id="amount-preview">
                {draft.amount !== "" && Number.isFinite(Number(draft.amount))
                  ? `= ${money(Number(draft.amount))}`
                  : "Nhập số tiền bằng USD, tối đa 2 chữ số thập phân"}
              </small>
              <FieldError id="tx-amount-error" messages={errorsFor("amount")} />
            </label>
            <label>
              Merchant
              <input
                name="merchant"
                placeholder="Nhập tên đơn vị nhận tiền"
                required
                maxLength={80}
                value={draft.merchant}
                aria-invalid={invalid("merchant")}
                aria-describedby={describedBy("merchant")}
                onChange={(e) => update("merchant", e.target.value)}
              />
              <FieldError
                id="tx-merchant-error"
                messages={errorsFor("merchant")}
              />
            </label>
            <label>
              Nhóm merchant (MCC)
              <select
                value={draft.category}
                aria-invalid={invalid("category")}
                aria-describedby={describedBy("category")}
                onChange={(e) => update("category", e.target.value)}
              >
                {merchantCategories.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <FieldError
                id="tx-category-error"
                messages={errorsFor("category")}
              />
            </label>
            <label>
              Quốc gia merchant
              <input
                list="country-codes"
                value={draft.merchantCountry}
                pattern={transactionConstraints.countryPattern}
                maxLength={2}
                title={countryTitle}
                autoCapitalize="characters"
                required
                aria-invalid={invalid("merchantCountry")}
                aria-describedby={describedBy("merchantCountry")}
                onChange={(e) =>
                  update("merchantCountry", e.target.value.toUpperCase())
                }
              />
              <FieldError
                id="tx-merchantCountry-error"
                messages={errorsFor("merchantCountry")}
              />
            </label>
            <label>
              Thời gian giao dịch
              <input
                type="datetime-local"
                step="1"
                max={maxTime}
                value={draft.timestamp}
                aria-invalid={invalid("timestamp")}
                aria-describedby={describedBy("timestamp", "timestamp-help")}
                onChange={(e) => update("timestamp", e.target.value)}
              />
              <small id="timestamp-help">
                Để trống để lấy thời điểm hiện tại; nhập theo giờ máy của bạn,
                không chọn thời điểm tương lai.
              </small>
              <FieldError
                id="tx-timestamp-error"
                messages={errorsFor("timestamp")}
              />
            </label>
          </div>
        </fieldset>
        <fieldset disabled={busy} className="transaction-fields">
          <legend>Thông tin thẻ</legend>
          <div className="form-grid">
            <label>
              Mã thẻ thử nghiệm
              <input
                placeholder="Ví dụ: tok_demo_01"
                minLength={transactionConstraints.cardId.minLength}
                maxLength={transactionConstraints.cardId.maxLength}
                value={draft.cardId}
                aria-invalid={invalid("cardId")}
                aria-describedby={describedBy("cardId", "card-id-help")}
                required
                onChange={(e) => update("cardId", e.target.value)}
              />
              <small id="card-id-help">
                Mã thử nghiệm, không nhập số thẻ thật. Mã được HMAC trước khi
                lưu.
              </small>
              <FieldError id="tx-cardId-error" messages={errorsFor("cardId")} />
            </label>
            <label>
              Kênh thanh toán
              <select
                value={draft.channel}
                aria-invalid={invalid("channel")}
                aria-describedby={describedBy("channel")}
                onChange={(e) => {
                  update("channel", e.target.value);
                  if (e.target.value !== "CARD_NOT_PRESENT")
                    update("threeDsVerified", false);
                }}
              >
                {cardChannels.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <FieldError
                id="tx-channel-error"
                messages={errorsFor("channel")}
              />
            </label>
            {draft.channel === "CARD_NOT_PRESENT" && (
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={draft.threeDsVerified}
                  onChange={(e) => update("threeDsVerified", e.target.checked)}
                />
                Đã xác thực 3-D Secure (OTP/sinh trắc)
              </label>
            )}
          </div>
        </fieldset>
        <fieldset disabled={busy} className="transaction-fields">
          <legend>Thông tin truy cập</legend>
          <div className="form-grid">
            <label>
              Quốc gia truy cập
              <input
                list="country-codes"
                value={draft.country}
                pattern={transactionConstraints.countryPattern}
                maxLength={2}
                title={countryTitle}
                autoCapitalize="characters"
                required
                aria-invalid={invalid("country")}
                aria-describedby={describedBy("country")}
                onChange={(e) =>
                  update("country", e.target.value.toUpperCase())
                }
              />
              <FieldError
                id="tx-country-error"
                messages={errorsFor("country")}
              />
            </label>
            <label>
              Thiết bị
              <input
                placeholder="Nhập mã thiết bị"
                required
                maxLength={100}
                value={draft.deviceId}
                aria-invalid={invalid("deviceId")}
                aria-describedby={describedBy("deviceId")}
                onChange={(e) => update("deviceId", e.target.value)}
              />
              <FieldError
                id="tx-deviceId-error"
                messages={errorsFor("deviceId")}
              />
            </label>
            <label>
              Địa chỉ IP
              <input
                placeholder="Ví dụ: 192.0.2.10"
                required
                maxLength={45}
                value={draft.ipAddress}
                aria-invalid={invalid("ipAddress")}
                aria-describedby={describedBy("ipAddress")}
                onChange={(e) => update("ipAddress", e.target.value)}
              />
              <FieldError
                id="tx-ipAddress-error"
                messages={errorsFor("ipAddress")}
              />
            </label>
          </div>
        </fieldset>
        <fieldset disabled={busy} className="transaction-fields">
          <legend>Chế độ đánh giá</legend>
          {canOverride ? (
            <div className="form-grid">
              <label>
                Chế độ đánh giá
                <select
                  aria-describedby="analysis-mode-note"
                  value={draft.mode}
                  onChange={(e) => update("mode", e.target.value)}
                >
                  <option value="">Theo chính sách ({policyLabel})</option>
                  {Object.entries(evaluationModes).map(([key, label]) => (
                    <option key={key} value={key}>
                      Chỉ định riêng: {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <p className="analysis-mode-policy">
              Theo chính sách hệ thống: <strong>{policyLabel}</strong>. Chỉ
              Admin được chỉ định chế độ khác cho từng giao dịch.
            </p>
          )}
          <p id="analysis-mode-note" className="analysis-mode-note">
            {draft.mode
              ? "Kết quả sẽ ghi nhận là “Admin chỉ định riêng”, tách khỏi số liệu theo chính sách. "
              : ""}
            {effectiveMode === "Shadow"
              ? "Shadow: luật quyết định; AI vẫn chấm điểm để so sánh nhưng không đổi kết quả."
              : effectiveMode === "Hybrid"
                ? aiStatus === "Ready"
                  ? "Hybrid: cần kiểm tra khi luật hoặc điểm AI vượt ngưỡng validation."
                  : "AI chưa sẵn sàng — giao dịch Hybrid sẽ giữ quyết định luật và chuyển “Cho phép” thành “Cần kiểm tra”."
                : effectiveMode === "RulesOnly"
                  ? "Chỉ luật: không gọi AI."
                  : ""}
          </p>
        </fieldset>
        <div aria-live="assertive">
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
        </div>
        <details className="helper">
          <summary>Lưu ý dữ liệu</summary>
          <p>
            Khi lưu, giao dịch được phân tích và thêm vào danh sách. Kết quả cần
            kiểm tra sẽ tạo cảnh báo. Mã thẻ, thiết bị và IP được HMAC trước khi
            lưu. Thiết bị, IP và quốc gia là dữ liệu thử nghiệm bạn cung cấp,
            chưa được xác minh là thông tin truy cập thật. Các giao dịch cùng
            thời điểm không được tính là chuỗi.
          </p>
        </details>
        <div className="actions modal-actions">
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={close}
          >
            Huỷ
          </button>
          <button className="button primary" disabled={busy || cardIsReal}>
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
