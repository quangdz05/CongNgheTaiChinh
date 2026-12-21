import { useState } from "react";
import { FieldError } from "../../../components/common";
import {
  ApiError,
  fraudReportSources,
  localDateTime,
  type FraudReport,
} from "../../../shared/services/api";
import { reportFraud } from "../_services/services";

const pad = (n: number) => String(n).padStart(2, "0");
const localNow = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Báo cáo gian lận đến sau (khiếu nại chủ thẻ, chargeback…): mở hoặc gắn vào cảnh báo để điều tra.
 * Báo cáo không tự thành kết luận và không đưa vào huấn luyện; nhãn chỉ dùng để ước lượng recall. */
export function FraudReportSection({
  transactionId,
  decision,
  report,
  onReported,
}: {
  transactionId: string;
  decision: string;
  report: FraudReport | null | undefined;
  onReported: (report: FraudReport) => void;
}) {
  const [source, setSource] = useState("CardholderDispute"),
    [reference, setReference] = useState(""),
    [reportedAt, setReportedAt] = useState(localNow),
    [notes, setNotes] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  if (report)
    return (
      <section className="fraud-report" aria-labelledby="fraud-report-title">
        <h3 id="fraud-report-title">Báo cáo gian lận đến sau</h3>
        <p>
          <strong>{fraudReportSources[report.source] ?? report.source}</strong>{" "}
          · {report.reference} · ngày {localDateTime(report.reportedAt)}
        </p>
        <p>{report.notes}</p>
        <p className="helper">
          Quyết định tự động khi báo cáo:{" "}
          {report.decisionAtReport === "ALLOW"
            ? "Cho phép — gian lận đã lọt qua luật/AI"
            : report.decisionAtReport}
          . Kết luận cuối cùng do cảnh báo được đóng.
        </p>
      </section>
    );
  const errorsFor = (key: string) => fieldErrors[key];
  return (
    <details className="fraud-report">
      <summary>Ghi nhận báo cáo gian lận đến sau</summary>
      <p className="helper">
        Dùng khi chủ thẻ khiếu nại hoặc có chargeback
        {decision === "ALLOW" ? " cho giao dịch đã được cho phép" : ""}. Hệ
        thống mở hoặc gắn vào cảnh báo để điều tra; báo cáo không tự thành kết
        luận.
      </p>
      <form
        className="form-grid"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setBusy(true);
          setError("");
          setFieldErrors({});
          try {
            onReported(
              await reportFraud(transactionId, {
                source,
                reference: reference.trim(),
                notes: notes.trim(),
                reportedAt: new Date(reportedAt).toISOString(),
              }),
            );
          } catch (e) {
            setError((e as Error).message);
            if (e instanceof ApiError) setFieldErrors(e.fieldErrors);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Nguồn báo cáo
          <select
            value={source}
            disabled={busy}
            onChange={(e) => setSource(e.target.value)}
          >
            {Object.entries(fraudReportSources).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Mã hồ sơ / chargeback
          <input
            required
            maxLength={100}
            value={reference}
            disabled={busy}
            aria-describedby="fraud-reference-error"
            onChange={(e) => setReference(e.target.value)}
          />
          <FieldError
            id="fraud-reference-error"
            messages={errorsFor("reference")}
          />
        </label>
        <label>
          Ngày báo cáo
          <input
            type="datetime-local"
            required
            max={localNow()}
            value={reportedAt}
            disabled={busy}
            aria-describedby="fraud-reported-error"
            onChange={(e) => setReportedAt(e.target.value)}
          />
          <FieldError
            id="fraud-reported-error"
            messages={errorsFor("reportedAt")}
          />
        </label>
        <label className="span-2">
          Ghi chú
          <textarea
            required
            minLength={5}
            maxLength={1000}
            value={notes}
            disabled={busy}
            aria-describedby="fraud-notes-error"
            onChange={(e) => setNotes(e.target.value)}
          />
          <FieldError id="fraud-notes-error" messages={errorsFor("notes")} />
        </label>
        {error && (
          <div className="error span-2" role="alert">
            {error}
          </div>
        )}
        <button type="submit" className="button primary" disabled={busy}>
          {busy ? "Đang ghi nhận…" : "Ghi nhận và mở cảnh báo"}
        </button>
      </form>
    </details>
  );
}
